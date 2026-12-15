/* HLGB — gravação de novos pedidos com diário local e confirmação remota.
 * Nenhum rascunho entra em db.orders ou libera corte antes de leitura confirmada.
 * Recuperação manual, por usuário, sem exclusão ou replay automático. */
(function(){
'use strict';
if(window.hlgbNewOrderProof10022)return;
const PREFIX='hlgb_order_draft_v10022:',running=new Set(),sid=v=>String(v??''),clone=v=>JSON.parse(JSON.stringify(v));
const owner=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id)}catch(_){return ''}};
const allowed=()=>{try{return !!owner()&&typeof canOpenPage==='function'&&canOpenPage('pedidos')===true&&typeof hlgbRecordCanWrite==='function'&&hlgbRecordCanWrite('orders')===true}catch(_){return false}};
const online=()=>allowed()&&window.__HLGB_AUTH_READY===true;
const key=(uid,id)=>PREFIX+uid+':'+id;
const gradeKey=o=>JSON.stringify((Array.isArray(o?.grade)?o.grade:[]).map(g=>JSON.stringify([sid(g.productId),sid(g.color),sid(g.size),Number(g.qty),g.unitPrice==null?null:Number(g.unitPrice),!!g.noGrade])).sort());
function same(a,b){return !!a&&!!b&&sid(a.id)===sid(b.id)&&sid(a.orderNumber)===sid(b.orderNumber)&&sid(a.clientId)===sid(b.clientId)&&sid(a.client)===sid(b.client)&&sid(a.date)===sid(b.date)&&sid(a.priority||'Padrão')===sid(b.priority||'Padrão')&&Number(a.qty)===Number(b.qty)&&Math.round(Number(a.total)*100)===Math.round(Number(b.total)*100)&&gradeKey(a)===gradeKey(b)}
function validate(o){if(!/^\d+$/.test(sid(o?.id))||!Number.isSafeInteger(Number(o.orderNumber))||Number(o.orderNumber)<=0||!Array.isArray(o.grade)||!o.grade.length||!o.grade.every(g=>g.productId!=null&&Number.isSafeInteger(Number(g.qty))&&Number(g.qty)>0)||o.grade.reduce((n,g)=>n+Number(g.qty),0)!==Number(o.qty)||!Number.isFinite(Number(o.total))||Number(o.total)<0)throw Error('Confira o número, as quantidades e a grade do pedido.')}
function read(k){const raw=localStorage.getItem(k);return raw?JSON.parse(raw):null}
function write(k,record){const raw=JSON.stringify(record);localStorage.setItem(k,raw);if(localStorage.getItem(k)!==raw)throw Error('A cópia local não pôde ser conferida.')}
function list(){if(!allowed())return [];const prefix=PREFIX+owner()+':',out=[];for(let i=0;i<localStorage.length;i++){const k=localStorage.key(i);if(!k?.startsWith(prefix))continue;try{const d=read(k);if(d?.owner===owner()&&d.state==='pending'&&d.order)out.push(d)}catch(_){}}return out}
async function confirmOrder(o){
 if(!allowed())throw Error('Identidade ou permissão de pedidos indisponível. Mantenha o formulário aberto.');
 validate(o);const uid=owner(),id=sid(o.id),k=key(uid,id);
 if(running.has(k))throw Error('Este pedido já está sendo conferido. Não clique novamente.');
 running.add(k);
 try{
  let draft=read(k);
  if(draft&&!same(draft.order,o))throw Error('Há uma cópia anterior deste cadastro. Recupere o pedido original antes de alterar a grade.');
  if(!draft){draft={owner:uid,order:clone(o),state:'pending',createdAt:new Date().toISOString()};write(k,draft)}
  const guard=()=>{if(!online()||owner()!==uid)throw Error('Sessão online não confirmada. A cópia local do pedido foi preservada.')}
  guard();
  const renew=typeof cloudEnsureFreshSession==='function'?cloudEnsureFreshSession:window.cloudEnsureFreshSession;
  if(typeof renew!=='function'||!await renew(false))throw Error('Conexão indisponível. A cópia local do pedido foi preservada.');
  guard();
  const cloud=window.cloudRequest;
  if(typeof cloud!=='function'||typeof window.hlgbRecordRpcSave!=='function')throw Error('Rotina de gravação indisponível. O rascunho permanece salvo.');
  const path='hlgb_records?select=module,entity_id,data,deleted_at,revision,updated_at,updated_by&module=eq.orders&entity_id=eq.'+encodeURIComponent(id);
  async function lookup(){guard();const rows=await cloud(path,{method:'GET'});guard();if(!Array.isArray(rows)||rows.length>1)throw Error('Resposta de conferência inválida.');return rows[0]||null}
  let row=await lookup();
  if(row&&(row.deleted_at||!same(row.data,o)))throw Error('O código interno já existe com dados diferentes. Confira o cadastro; nenhum dado foi sobrescrito.');
  if(!row){
   const used=await cloud('hlgb_records?select=entity_id&module=eq.orders&deleted_at=is.null&data->>orderNumber=eq.'+encodeURIComponent(sid(o.orderNumber)),{method:'GET'});guard();
   if(!Array.isArray(used)||used.some(x=>sid(x.entity_id)!==id))throw Error('Número do pedido ocupado ou não conferido na nuvem. Preserve o rascunho e confira a numeração.');
   // Expected revision zero is create-only; never use the legacy conflict merge for a new order.
   const ack=await window.hlgbRecordRpcSave('orders',id,clone(o),0,false);guard();
   if(ack?.applied!==true||ack.deleted_at)throw Error('Gravação ainda não confirmada pela nuvem. O rascunho permanece salvo.');
   row=await lookup();
  }
  if(!row||row.module!=='orders'||row.deleted_at||sid(row.entity_id)!==id||!same(row.data,o))throw Error('A releitura não confirmou a grade e o valor. O rascunho permanece salvo.');
  guard();
  const current=(db.orders||[]).find(x=>sid(x.id)===id);
  if(current&&!same(current,row.data))throw Error('O pedido local mudou durante a confirmação. Confira antes de liberar o corte.');
  window.hlgbApplyRecordRow?.(row);
  if(!(db.orders||[]).some(x=>sid(x.id)===id))db.orders.push(clone(row.data));
  if(!db.config)db.config={};db.config.nextOrderNumber=Math.max(+db.config.nextOrderNumber||1,Number(o.orderNumber)+1);
  try{localSaveOnly()}catch(e){console.warn('[HLGB] pedido confirmado; cache local:',e)}
  try{write(k,{...draft,state:'confirmed',confirmedAt:new Date().toISOString(),revision:row.revision});localStorage.removeItem(k)}catch(e){console.warn('[HLGB] cópia mantida após confirmação',e)}
  return clone(row.data);
 }finally{running.delete(k)}
}
function refresh(){
 if(!allowed()||!document.getElementById('pedidos')?.classList.contains('active'))return;
 const target=document.getElementById('orderFilterSummary');if(!target)return;
 let panel=document.getElementById('hlgbOrderDraftPanel10022');
 let drafts;try{drafts=list()}catch(e){console.warn('[HLGB] rascunhos indisponíveis',e);return}
 if(!drafts.length){panel?.remove();return}
 if(!panel){panel=document.createElement('div');panel.id='hlgbOrderDraftPanel10022';panel.className='panel';target.after(panel)}
 const sig=JSON.stringify(drafts.map(d=>[d.order.id,d.order.orderNumber,d.order.qty,d.createdAt]));
 if(panel.dataset.signature===sig)return;panel.dataset.signature=sig;panel.replaceChildren();
 const title=document.createElement('strong');title.textContent='Pedidos aguardando confirmação na nuvem';panel.appendChild(title);
 for(const d of drafts){
  const row=document.createElement('div');row.className='toolbar';row.style.cssText='flex-wrap:wrap;gap:8px;margin:8px 0';
  const label=document.createElement('span');label.textContent='Pedido '+sid(d.order.orderNumber)+' · '+sid(d.order.client)+' · '+d.order.qty+' peças';row.appendChild(label);
  const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent='Confirmar este pedido';row.appendChild(b);
  b.onclick=async()=>{if(!allowed()||owner()!==d.owner)return;b.disabled=true;try{await confirmOrder(d.order);try{save()}catch(e){console.warn(e)}alert('Pedido confirmado na nuvem. Confira a etapa de corte.');refresh()}catch(e){alert(String(e?.message||e));b.disabled=false}};
  const download=document.createElement('button');download.type='button';download.className='secondary';download.textContent='Salvar cópia da grade';row.appendChild(download);
  download.onclick=()=>{if(!allowed()||owner()!==d.owner)return;const url=URL.createObjectURL(new Blob([JSON.stringify(d.order,null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='HLGB-pedido-'+d.order.id+'.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)};
  panel.appendChild(row);
 }
}
function schedule(){try{refresh()}catch(e){console.warn('[HLGB] rascunhos de pedido',e)}}
window.hlgbNewOrderProof10022={confirmOrder,list,refresh:schedule,same};
document.addEventListener('click',e=>{if(e.target?.closest?.('nav, #pedidos, #modal'))setTimeout(schedule,300)});
window.addEventListener('hlgb:authenticated',schedule);
window.addEventListener('hlgb:logout',()=>document.getElementById('hlgbOrderDraftPanel10022')?.remove());
window.addEventListener('pageshow',schedule);setInterval(schedule,4000);
})();
