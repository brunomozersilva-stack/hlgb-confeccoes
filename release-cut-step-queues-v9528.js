/* HLGB v95.28 — avanço automático das FILAS por modelo (sem excluir dados).
   Corte finalizado deixa fila de Corte; facção/local confirmado deixa fila Aguardando.
   Histórico permanece consultável em Produção e no botão Mostrar já atribuídos. */
(function(){
'use strict';
if(window.hlgbCutStepQueues9528)return;
const V='95.28',sid=v=>String(v==null?'':v);
const norm=v=>sid(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const arr=k=>{try{return Array.isArray(db&&db[k])?db[k]:[]}catch(_){return []}};
const hasDestination=p=>!!(p&&(sid(p.productionLocationId).trim()||sid(p.factionId).trim()));
const activeRow9709=p=>!!p&&!p.deleted_at&&!p.deletedAt&&p.deleted!==true&&p._deleted!==true&&!['cancelado','cancelada','consolidado'].includes(norm(p.stage||p.status));
// A etapa só foi concluída para esta lista se há destino concreto gravado.
// Stage/assignedAt isolados sem local apontam inconsistência, não podem esconder pendência.
const assigned=p=>hasDestination(p);
const isAwaiting=p=>{
 if(!activeRow9709(p)||!p.cutId||p.finishedAt||!Number.isFinite(Number(p.planned))||Number(p.planned)<=0||assigned(p))return false;
 return !['cancelado','cancelada','pronto','finalizado','concluido','consolidado'].includes(norm(p.stage));
};
function currentProduction(p){
 if(!p)return null;
 const rows=arr('production').filter(x=>sid(x?.id)===sid(p.id));return rows.length===1?rows[0]:null;
}
function pendingTrackingRow(r){
 const p=currentProduction(r?.p);
 // Sem produção materializada, permanece visível para investigação do corte.
 return !r?.p||(!!p&&isAwaiting(p)&&!pendingAssignedByCut(p));
}
function trackingSources(index=queueIndex9713()){
 const rows=[];
 for(const c of arr('cuts')){
  if(!activeRow9709(c)||norm(c.status)!=='finalizado'||c.hiddenByModelSplitV1===true||c.modelSplitParentV1===true)continue;
  const o=index.orders.get(sid(c.orderId))||null;
  const ps=(index.prodByCut.get(sid(c.id))||[]).filter(p=>activeRow9709(p)&&Number(p.planned)>0);
  if(ps.length)ps.forEach(p=>rows.push({c,o,p}));
  else rows.push({c,o,p:null});
 }
 return rows.sort((a,b)=>sid(b.c.finishedAtTime||b.c.finishedAt||b.c.date)
   .localeCompare(sid(a.c.finishedAtTime||a.c.finishedAt||a.c.date)));
}
const assignmentKey9943=p=>JSON.stringify([sid(p.cutId),sid(p.orderId),sid(p.productId)]);
function queueIndex9713(){
 const cuts=new Map(),prodByCut=new Map(),orders=new Map(),prodById=new Map(),assignedTotals=new Map();
 for(const c of arr('cuts')){const id=sid(c?.id);if(id)cuts.set(id,cuts.has(id)?null:c)}
 for(const o of arr('orders')){const id=sid(o?.id);if(id)orders.set(id,orders.has(id)?null:o)}
 const production=arr('production');
 for(const p of production){const pid=sid(p?.id);if(pid)prodById.set(pid,prodById.has(pid)?null:p);const id=sid(p?.cutId);if(!id)continue;if(!prodByCut.has(id))prodByCut.set(id,[]);prodByCut.get(id).push(p)}
 for(const p of production){if(!activeRow9709(p)||!assigned(p)||!p.cutId||!p.orderId||!p.productId)continue;
  const key=assignmentKey9943(p),total=assignedTotals.get(key)||{qty:0,valid:true},qty=Number(p.planned),pid=sid(p.id);
  if(!pid||prodById.get(pid)!==p||!Number.isSafeInteger(qty)||qty<=0||!Number.isSafeInteger(total.qty+qty))total.valid=false;else total.qty+=qty;
  assignedTotals.set(key,total);
 }
 return {cuts,orders,prodByCut,prodById,assignedTotals};
}
function pendingAssignedByCut(c,index=queueIndex9713()){
 // Nunca esconder o saldo de uma atribuição parcial. Só suprimir linhas antigas
 // quando a quantidade total cortada já tiver destino em registros confirmados.
 if(!c||!c.cutId||!c.orderId||!c.productId)return false;
 const cut=index.cuts.get(sid(c.cutId));
 if(!activeRow9709(cut)||norm(cut.status)!=='finalizado'||(cut.productId&&sid(cut.productId)!==sid(c.productId)))return false;
 const grade=Array.isArray(cut.actualCutGrade)?cut.actualCutGrade:[];
 const modelRows=grade.filter(g=>sid(g?.productId)===sid(c.productId));
 const modelTotal=modelRows.reduce((n,g)=>n+Number(g.qty),0);
 const actual=cut.productId?Number(cut.pieces||0):grade.length&&grade.every(g=>sid(g?.productId)&&Number.isSafeInteger(Number(g.qty))&&Number(g.qty)>=0)&&grade.reduce((n,g)=>n+Number(g.qty),0)===Number(cut.pieces)?modelTotal:0;
 if(!(actual>0))return false;
 const total=index.assignedTotals.get(assignmentKey9943(c));
 return Number.isSafeInteger(actual)&&!!total&&total.valid&&total.qty===actual; // over-allocation or ambiguous ID never proves completion
}
function pendingProductionRows(index=queueIndex9713()){
 return arr('production').filter(p=>isAwaiting(p)&&!pendingAssignedByCut(p,index));
}
// Read-only: build waiting UI from genuine unassigned production, not the
// finalized-cut history. Preserves old pending items even when history grows.
let queueEvidence9709={observed:false,waiting:null,missingProduction:null,source:'local-observation',remoteConfirmed:false};
function waitingTrackingRows(){
 const index=queueIndex9713();
 const pending=pendingProductionRows(index).map(p=>{
  const c=index.cuts.get(sid(p.cutId))||
   {id:p.cutId,orderId:p.orderId,productId:p.productId,pieces:p.planned,status:'Planejado'};
  const o=index.orders.get(sid(p.orderId))||null;
  return {c,o,p};
 });
 // Waiting mode only needs cuts without any active production, not a sorted full history.
 const empty=[];
 for(const c of arr('cuts')){
  if(!activeRow9709(c)||norm(c.status)!=='finalizado'||c.hiddenByModelSplitV1===true||c.modelSplitParentV1===true)continue;
  if((index.prodByCut.get(sid(c.id))||[]).some(p=>activeRow9709(p)&&Number(p.planned)>0))continue;
  empty.push({c,o:index.orders.get(sid(c.orderId))||null,p:null});
 }
 empty.sort((a,b)=>sid(b.c.finishedAtTime||b.c.finishedAt||b.c.date).localeCompare(sid(a.c.finishedAtTime||a.c.finishedAt||a.c.date)));
 queueEvidence9709={observed:true,waiting:pending.length,missingProduction:empty.length,source:'local-observation',remoteConfirmed:false,at:new Date().toISOString()};
 return [...pending,...empty];
}
let showAlreadyAssigned=false;
/* v99.40 — do not paint destination rows from a temporary projection.
   Identical DOM output stays mounted; selection, focus and scroll survive. */
let scheduled9940=false,epoch9940=0;
const temporaryProjection9940=()=>!!(window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942);
function queueVisible9940(){const page=document.getElementById('corte');return !document.hidden&&window.__HLGB_AUTH_READY===true&&(!page?.classList||page.classList.contains('active'))}
function deferQueue9940(){
 if(scheduled9940)return;
 scheduled9940=true;const epoch=epoch9940;
 let retries=0;
 const resume=()=>{
  if(epoch!==epoch9940)return;
  if(!queueVisible9940()){scheduled9940=false;return}
  // An asynchronous filtered renderer can outlive the first microtask.
  // Coalesce requests and wait briefly for the canonical data to return.
  if(temporaryProjection9940()){
   if(retries++<8){setTimeout(resume,50);return}
   scheduled9940=false;return;
  }
  scheduled9940=false;
  try{window.renderCutAssignmentQueue?.();window.renderCutTracking9173?.()}catch(e){console.warn('[HLGB fila]',e)}
 };
 Promise.resolve().then(resume);
}
const stable9940=x=>Array.isArray(x)?x.map(stable9940):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable9940(x[k])])):x;
function signature9940(rows,mode,search){
 return JSON.stringify(stable9940([mode,search,rows.map(r=>({c:r.c,o:r.o?{id:r.o.id,orderNumber:r.o.orderNumber,client:r.o.client}:null,p:r.p})),arr('products').map(p=>[p.id,p.name,p.category,p.serviceType,p.serviceTypeId]),arr('productionLocations'),arr('factionMasters'),arr('serviceTypes')]));
}
function trackingSignature9940(rows){
 const box=document.getElementById('cutTrackRows9173');
 const search=document.getElementById('cutTrackSearch9173');
 if(!box||!search||typeof box.querySelectorAll!=='function')return null;
 return {box,key:signature9940(rows,showAlreadyAssigned,search.value||'')};
}
function rememberPaint9943(element,key){if(!element)return;element.__hlgbDestinationPaint9940=key;element.__hlgbDestinationNodes9943=Array.from(element.childNodes||[])}
function samePaint9940(element,key){const nodes=element?.__hlgbDestinationNodes9943;return !!element&&element.__hlgbDestinationPaint9940===key&&!!nodes?.length&&nodes.length===element.childNodes?.length&&nodes.every((n,i)=>element.childNodes[i]===n)}
// Exact model and cut identity; never use a sibling's cut or an arbitrary first match.
function productionCut9954(p,index=queueIndex9713()){
 if(!activeRow9709(p)||!sid(p.id)||index.prodById.get(sid(p.id))!==p)return null;
 const c=index.cuts.get(sid(p.cutId));
 if(!activeRow9709(c)||norm(c.status)!=='finalizado'||c.modelSplitParentV1||c.hiddenByModelSplitV1||!sid(p.productId)||!sid(c.orderId)||sid(c.orderId)!==sid(p.orderId))return null;
 if(c.productId){if(sid(c.productId)!==sid(p.productId))return null}
 else if(!window.hlgbCutterSheetV9523?.modelCutForPrint?.(index.orders.get(sid(c.orderId)),c,p.productId))return null;
 return c;
}
function allowPostCut9954(){return window.__HLGB_AUTH_READY===true&&typeof canOpenPage==='function'&&canOpenPage('corte')===true}
function addPostCutActions9954(host,productionId,cutId){
 if(!host?.querySelector||!allowPostCut9954())return false;
 const p=currentProduction({id:productionId}),c=productionCut9954(p);
 if(!c||sid(c.id)!==sid(cutId))return false;
 const api=window.hlgbCutOrganization;
 const shared=!c.productId;
 const defs=shared?[['model-check','Checklist de materiais',()=>window.hlgbPrintModelMaterialChecklist10023?.(c.id,p.productId)],['model-sheet','Folha de corte',()=>{const idx=queueIndex9713(),fresh=idx.cuts.get(sid(c.id));return window.hlgbCutterSheetV9523?.printModelSheet?.(idx.orders.get(sid(c.orderId)),fresh,p.productId)}]]:[['check','Checklist completo',api?.openFullCutChecklist9820],['print','Imprimir checklist do corte',api?.printCutChecklist9824],['weight','Registrar / consultar pesagem',window.hlgbCutWeight9579?.show]];
 for(const [key,label,fn] of defs){
  if(typeof fn!=='function')continue;
  const existing=host.querySelector('[data-hlgb-post-cut9954="'+key+'"]');
  if(existing&&existing.dataset.productionId===sid(productionId)&&existing.dataset.cutId===sid(cutId))continue;
  existing?.remove();
  const b=document.createElement('button');b.type='button';b.className='secondary';b.textContent=label;b.dataset.hlgbPostCut9954=key;b.dataset.productionId=sid(productionId);b.dataset.cutId=sid(cutId);
  b.title='Ficha do corte completo; não representa apenas uma atribuição parcial';
  b.onclick=()=>{
   const fresh=currentProduction({id:productionId}),cut=productionCut9954(fresh);
   if(!host.isConnected||!allowPostCut9954()||!cut||sid(cut.id)!==sid(cutId)){alert('A produção ou corte mudou. Confira a lista atual.');return}
   if(cut.modelSplitChildV1&&window.hlgbCutModelSplit?.competingModelCuts?.(cut)?.length>1){alert('Corte duplicado: confira a identidade antes de continuar.');return}
   return fn(cut.id);
  };
  host.appendChild(b);
 }
 if(!shared&&typeof api?.addMaterialAction9937==='function'){
  api.addMaterialAction9937(host,c.id,()=>{const fresh=productionCut9954(currentProduction({id:productionId}));return host.isConnected&&allowPostCut9954()&&!!fresh&&sid(fresh.id)===sid(cutId)});
  const material=host.querySelector('[data-hlgb-material-action9937]');
  if(material)material.textContent='Pesagem por matéria-prima';
 }
 return true;
}
// Parse only known, single-argument action calls. Never execute inline code.
function productionActionId9966(handler){
 const match=sid(handler).match(/^\s*(?:openCutAssignment|openProductionDestination|advanceProd|splitProduction)\(\s*(.*?)\s*\)\s*;?\s*$/);
 if(!match)return '';
 const arg=match[1];
 if(/^\d+$/.test(arg))return arg;
 if(arg.startsWith('"')){try{const v=JSON.parse(arg);return typeof v==='string'&&v.trim()?v:''}catch(_){return ''}}
 const single=arg.match(/^'([A-Za-z0-9_.:|~-]+)'$/);
 return single?single[1]:'';
}
function decorateDestinationPrint9940(){
 if(window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942||!allowPostCut9954())return;
 const index=queueIndex9713();
 const roots=['cutTrackRows9173','cutAssignmentQueue','productionTable','productionHubTable'].map(id=>document.getElementById(id)).filter(Boolean);
 for(const root of roots){
  for(const action of root.querySelectorAll?.('button[onclick]')||[]){
   const id=productionActionId9966(action.getAttribute('onclick'));
   if(!id)continue;
   const p=index.prodById.get(id),cut=productionCut9954(p,index);
   if(!cut)continue;
   addPostCutActions9954(action.parentElement,p.id,cut.id);
  }
 }
}
function trackingView9954(box,rows,search){
 // Use one stable, exact-ID view rather than rebuilding from the legacy filtered lists.
 if(!box||typeof box.replaceChildren!=='function'||typeof document.createElement!=='function')return false;
 const products=new Map(arr('products').map(p=>[sid(p.id),p]));
 const locations=new Map(arr('productionLocations').map(p=>[sid(p.id),p]));
 const factions=new Map(arr('factionMasters').map(p=>[sid(p.id),p]));
 const q=norm(search).replace(/#/g,'');
 const view=rows.map(({c,o,p})=>{
  const model=products.get(sid(p?.productId||c.productId))?.name||p?.product||c.product||'Modelo a conferir';
  const order=sid(o?.orderNumber||o?.number||c.orderId||'—'),client=o?.client||p?.client||c.client||'—';
  const dest=p?.factionId?(factions.get(sid(p.factionId))?.name||'Facção a conferir'):p?.productionLocationId?(locations.get(sid(p.productionLocationId))?.name||'Local a conferir'):p?'Aguardando destino':'Produção não localizada';
  return {c,o,p,model,order,client,dest};
 }).filter(r=>!q||norm([r.model,r.order,r.client,r.dest,r.c.id,r.p?.id].join(' ')).includes(q));
 const key=JSON.stringify(view.map(r=>[sid(r.c.id),sid(r.p?.id),r.model,r.order,r.client,r.dest,r.p?.planned??r.c.pieces,r.c.finishedAt||r.c.date,sid(r.p?.factionId),sid(r.p?.productionLocationId),r.p?.stage,r.c.status,r.p?.productId,r.c.productId]));
 if(samePaint9940(box,key)){for(const row of box.querySelectorAll?.('[data-hlgb-tracking-production9954]')||[])addPostCutActions9954(row.querySelector('[data-hlgb-tracking-actions9954]'),row.dataset.hlgbTrackingProduction9954,row.dataset.cutId);return true}
 const nodes=[],el=(tag,text,parent)=>{const n=document.createElement(tag);n.textContent=text;if(parent)parent.appendChild(n);return n};
 const index=queueIndex9713();
 for(const r of view){
  const row=el('div','');row.className='cut-track9173';row.dataset.cutId=sid(r.c.id);
  if(r.p)row.dataset.hlgbTrackingProduction9954=sid(r.p.id);
  const orderCell=el('div','#'+r.order,row);if(r.c.finishedAt||r.c.date)el('small',sid(r.c.finishedAt||r.c.date).slice(0,10).split('-').reverse().join('/'),orderCell);const m=el('div',r.model,row);m.className='cut-track9173-model';el('small',r.client,m);el('div',Number(r.p?.planned??r.c.pieces??0).toLocaleString('pt-BR')+' pç',row);el('div',r.dest,row);
  const actions=el('div','',row);actions.dataset.hlgbTrackingActions9954='1';
  if(r.p&&isAwaiting(r.p)){
   const b=el('button','Escolher local / facção',actions);b.type='button';b.className='primary';
   b.onclick=()=>{const fresh=currentProduction({id:r.p.id});if(!fresh||!isAwaiting(fresh)||pendingAssignedByCut(fresh)){alert('A produção mudou. Confira a fila atual.');return}window.openCutAssignment?.(fresh.id)};
  }else{const b=el('button','Ver em Produção',actions);b.type='button';b.className='secondary';b.onclick=()=>window.openProduction9173?.(encodeURIComponent(r.model))}
  nodes.push(row);
 }
 if(!nodes.length){const empty=el('div','Nenhum corte corresponde à busca.');empty.className='empty';nodes.push(empty)}
 box.replaceChildren(...nodes);
 for(const row of box.querySelectorAll?.('[data-hlgb-tracking-production9954]')||[])addPostCutActions9954(row.querySelector('[data-hlgb-tracking-actions9954]'),row.dataset.hlgbTrackingProduction9954,row.dataset.cutId);
 rememberPaint9943(box,key);return true;
}

const oldPending=window.hlgb916UnassignedProduction;
window.hlgb916UnassignedProduction=pendingProductionRows;
const oldFilter=window.filterCutTracking9173;
if(typeof oldFilter==='function'&&!oldFilter.__hlgbStepQueue9528){
 const wrapped=function(){
  if(!queueVisible9940())return;
  // A fresh local projection on each interaction avoids restoring an obsolete queue.
  if((window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942)){deferQueue9940();return}
  window.__cutTrackRows9173=showAlreadyAssigned?trackingSources():waitingTrackingRows();
  const paint=trackingSignature9940(window.__cutTrackRows9173);
  if(paint&&samePaint9940(paint.box,paint.key)){updateTrackingTitle();decorateDestinationPrint9940();return}
  if(paint&&trackingView9954(paint.box,window.__cutTrackRows9173,document.getElementById('cutTrackSearch9173')?.value||'')){updateTrackingTitle();return}
  const out=oldFilter.apply(this,arguments);
  decorateDestinationPrint9940();
  if(paint)rememberPaint9943(paint.box,paint.key);
  // Legacy renderTracking9173 can invoke its own renderer without going through
  // the exported render wrapper. Always restore the active mode here as well.
  updateTrackingTitle();
  return out;
 };
 wrapped.__hlgbStepQueue9528=true;wrapped.__original=oldFilter;window.filterCutTracking9173=wrapped;
}
function updateTrackingTitle(){
 const panel=document.getElementById('cutTracking9173');if(!panel)return;
 const title=panel.querySelector('h2'),heading=showAlreadyAssigned?'🔎 Cortes finalizados — histórico':'📍 Produção aguardando destino';if(title&&title.textContent!==heading)title.textContent=heading;
 const caption=panel.querySelector('.toolbar .sub');
 if(caption){const count=Array.isArray(window.__cutTrackRows9173)?window.__cutTrackRows9173.length:0;
  const message=(showAlreadyAssigned?
  'Histórico de cortes finalizados, incluindo os que já têm local ou facção.':
  'Produção sem destino confirmado, inclusive cortes pendentes.')+' '+count+' registro(s) neste modo, antes da busca. Use a opção ao lado para alternar.';
  if(caption.textContent!==message)caption.textContent=message;
 }
 let button=panel.querySelector('#hlgbStepQueueShowAssigned9528');
 if(!button){
  button=document.createElement('button');button.type='button';
  button.className='secondary';button.id='hlgbStepQueueShowAssigned9528';
  const toolbar=panel.querySelector('.toolbar');
  if(toolbar)toolbar.appendChild(button);
  button.onclick=()=>{
   showAlreadyAssigned=!showAlreadyAssigned;
   button.textContent=showAlreadyAssigned?'Ver somente pendências':'Mostrar já atribuídos — histórico completo';
   // Filter the existing panel: no rebuild, no lost input focus.
   try{window.filterCutTracking9173?.()}catch(e){console.warn('[HLGB '+V+'] filtro',e)}
   updateTrackingTitle();
  };
 }
 button.textContent=showAlreadyAssigned?'Ver somente pendências':'Mostrar já atribuídos — histórico completo';
 button.setAttribute('aria-pressed',String(showAlreadyAssigned));
 window.hlgbCutOrganization?.applyExtraState?.();
}
const oldRender=window.renderCutTracking9173;
if(typeof oldRender==='function'&&!oldRender.__hlgbStepQueue9528){
 const wrapped=function(){
  if(!queueVisible9940()){refreshOpenDestination9846();return}
  if((window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942)){deferQueue9940();return}
  const panel=document.getElementById('cutTracking9173'),search=document.getElementById('cutTrackSearch9173'),box=document.getElementById('cutTrackRows9173');
  if(panel&&search&&box&&typeof window.filterCutTracking9173==='function')return window.filterCutTracking9173();
  const out=oldRender.apply(this,arguments);
  // A rotina antiga limitava a 60 ANTES de filtrar atribuídos, fazendo
  // pendências antigas sumirem. Filtrar primeiro e limitar depois.
  // The filter wrapper builds the current projection once.
  if(!window.filterCutTracking9173?.__hlgbStepQueue9528){
   window.__cutTrackRows9173=showAlreadyAssigned?trackingSources():waitingTrackingRows();
   try{window.filterCutTracking9173?.()}catch(e){console.warn('[HLGB '+V+'] atualizar cortes',e)}
  }
  updateTrackingTitle();
  return out;
 };
 wrapped.__hlgbStepQueue9528=true;wrapped.__original=oldRender;
 window.renderCutTracking9173=wrapped;
}
const oldQueue=window.renderCutAssignmentQueue;
if(typeof oldQueue==='function'&&!oldQueue.__hlgbStepQueue9528){
 const wrapped=function(){
  if(!queueVisible9940()){refreshOpenDestination9846();return}
  if((window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942)){deferQueue9940();return}
  const box=document.getElementById('cutAssignmentQueue'),cards=document.getElementById('cutAssignmentCards');
  const index=queueIndex9713(),pending=pendingProductionRows(index),key=signature9940(pending.map(p=>({p,c:index.cuts.get(sid(p.cutId)),o:index.orders.get(sid(p.orderId))})),false,'');
  let out;const repaint=!samePaint9940(box,key)||cards&&!samePaint9940(cards,key);
  if(repaint)out=oldQueue.apply(this,arguments);
  decorateDestinationPrint9940();
  if(repaint){rememberPaint9943(document.getElementById('cutAssignmentQueue'),key);rememberPaint9943(document.getElementById('cutAssignmentCards'),key)}
  // Atualiza a segunda lista após atribuição salva, sem alterar o estado de produção.
  try{if(document.getElementById('cutTracking9173')&&
    typeof window.filterCutTracking9173==='function')
    window.filterCutTracking9173();refreshOpenDestination9846()}catch(e){console.warn('[HLGB '+V+'] atualizar lista',e)}
  return out;
 };
 wrapped.__hlgbStepQueue9528=true;wrapped.__original=oldQueue;
 window.renderCutAssignmentQueue=wrapped;
}
/* v97.13: refresh choices in the already-open assignment modal, no new write path.
 * Never silently select a service or destination. Current authority decides compatibility.
 */
let selectorEvidence9713={observed:false,compatible:null,services:null,classification:'not-observed'};
function assignmentModal9713(){
 if(window.__HLGB_AUTH_READY!==true)return null;
 const modal=document.getElementById('modal'),id=document.getElementById('assignProductionId'),service=document.getElementById('assignService'),dest=document.getElementById('assignDestination');
 if(!modal?.classList?.contains('show')||!id||!service||!dest||![id,service,dest].every(x=>modal.contains(x)))return null;
 return {modal,id,service,dest};
}
// Compare current options before touching the selects; do not steal focus or reset a valid choice.
function options9846(select,rows){
 const current=Array.from(select.options||select.children||[]);
 if(current.length===rows.length&&current.every((x,i)=>sid(x.value)===rows[i][0]&&sid(x.textContent)===rows[i][1]))return false;
 const old=select.value,option=(value,label)=>{const e=document.createElement('option');e.value=value;e.textContent=label;return e};
 select.replaceChildren(...rows.map(([value,label])=>option(value,label)));
 select.value=rows.some(([value])=>value===old)?old:'';
 return true;
}
function refreshSelector9713(ctx,interactive=false){
 // Never clear a valid selection from a temporary filtered data projection.
 if(temporaryProjection9940()){deferQueue9940();return false}
 const current=assignmentModal9713();
 if(!ctx||!current||current.id!==ctx.id||current.dest!==ctx.dest)return false;
 const {id,service,dest,modal}=current;
 const existing=Array.from(dest.options||dest.children||[]).filter(x=>sid(x.value));
 const priorService=sid(service.value);
 const hold=()=>{selectorEvidence9713={observed:true,classification:'catalog-refresh-pending',compatible:null,services:null,source:'local-observation',remoteConfirmed:false,at:new Date().toISOString()};const note=modal.querySelector('[data-hlgb-destination-status9713]');if(note)note.textContent='Catálogo em atualização. Opções preservadas; use Atualizar opções de destino se necessário. A confirmação ainda valida o cadastro atual.';return false};
 const rows=arr('production').filter(p=>sid(p?.id)===sid(id.value));
 const status=modal.querySelector('[data-hlgb-destination-status9713]');
 const report=(classification,compatible=null,services=null)=>{selectorEvidence9713={observed:true,classification,compatible,services,source:'local-observation',remoteConfirmed:false,at:new Date().toISOString()};if(status){const message=classification==='compatible'?(compatible+' destino(s) compatível(is) na consulta local.'):classification==='no-compatible'?'Nenhum destino compatível no cadastro carregado. Confira o tipo de serviço e os cadastros.':classification==='service-required'?'Selecione o tipo de serviço. As opções não serão preenchidas por suposição.':classification==='stale-production'?'Produção mudou ou não está mais disponível. Confira a fila antes de confirmar.':'Não foi possível verificar os cadastros nesta sessão.';if(status.textContent!==message)status.textContent=message}return classification==='compatible'};
 if(rows.length!==1||!isAwaiting(rows[0])||pendingAssignedByCut(rows[0])){const changed=options9846(dest,[['','Selecione']]);if(changed)try{window.updateCutAssignmentPreview?.()}catch(_){}return report('stale-production')}
 const unavailable=(services=null)=>{if(existing.length)return hold();const changed=options9846(dest,[['','Selecione']]);if(changed)try{window.updateCutAssignmentPreview?.()}catch(_){}return report('catalog-unavailable',null,services)};
 if(!['serviceTypes','productionLocations','factionMasters'].every(k=>Array.isArray(db?.[k]))||typeof window.hlgb916EligibleDestinations!=='function')return unavailable();
 const names=[...new Set(arr('serviceTypes').map(x=>sid(x?.name).trim()).filter(Boolean))],chosen=service.value,oldDest=dest.value;
 const known=names.some(n=>norm(n)===norm(chosen));
 if(existing.length&&(!names.length||chosen&&!known))return hold();
 // Native menus may not expose their expanded state. Background updates must not rebuild
 // a populated destination list while the operator is choosing. Explicit refresh is allowed.
 if(!interactive&&existing.length){
  let fresh;try{fresh=window.hlgb916EligibleDestinations(priorService)}catch(_){return hold()}
  if(!Array.isArray(fresh)||existing.some(x=>!fresh.some(d=>d&&d.type+':'+d.id===sid(x.value))))return hold();
  return report('compatible',existing.length,names.length);
 }
 // Preserve chosen service; if absent from refreshed catalogue do not substitute another.
 const serviceChanged=options9846(service,[['','Selecione'],...names.map(n=>[n,n])]);
 service.value=names.includes(chosen)?chosen:known?names.find(n=>norm(n)===norm(chosen)):'';
 // Unrestricted internal locations are valid even if the service is not yet selected.
 if(chosen&&!known){options9846(dest,[['','Selecione']]);return report('service-required',0,names.length)}
 let eligible;try{eligible=window.hlgb916EligibleDestinations(service.value)}catch(_){return unavailable(names.length)}
 if(!Array.isArray(eligible))return unavailable(names.length);
 const keyed=new Map();for(const d of eligible){if(!d||!['F','L'].includes(d.type)||!sid(d.id)||!Number.isSafeInteger(Number(d.id))||Number(d.id)<=0)continue;const k=d.type+':'+d.id;keyed.set(k,keyed.has(k)?null:d)}
 const options=[...keyed].filter(([,d])=>d);
 const destChanged=options9846(dest,[['','Selecione'],...options.map(([k,d])=>[k,(d.type==='F'?'Facção':'Local')+' — '+sid(d.name)])]);
 dest.value=options.some(([k])=>k===oldDest)?oldDest:'';
 if(serviceChanged||destChanged||dest.value!==oldDest)try{window.updateCutAssignmentPreview?.()}catch(_){}
 return report(options.length?'compatible':service.value?'no-compatible':'service-required',options.length,names.length);
}
let destinationWatch9846=null,destinationWatched9846=null;
function refreshOpenDestination9846(){
 if(document.hidden)return false;
 const ctx=assignmentModal9713();return ctx&&ctx.modal.querySelector('[data-hlgb-destination-status9713]')?refreshSelector9713(ctx):false;
}
function stopDestinationWatch9846(){if(destinationWatch9846!==null&&typeof clearInterval==='function')clearInterval(destinationWatch9846);destinationWatch9846=null;destinationWatched9846=null}
function watchDestination9846(ctx){
 if(destinationWatch9846!==null&&destinationWatched9846?.id===ctx.id&&destinationWatched9846?.dest===ctx.dest)return;
 stopDestinationWatch9846();if(typeof setInterval!=='function')return;destinationWatched9846=ctx;
 destinationWatch9846=setInterval(()=>{
  const current=assignmentModal9713();
  if(!current||current.id!==ctx.id||current.dest!==ctx.dest){stopDestinationWatch9846();return}
  refreshOpenDestination9846();
 },1500);
}
function decorateSelector9713(){
 const ctx=assignmentModal9713();if(!ctx)return false;
 if(ctx.modal.querySelector('[data-hlgb-destination-status9713]')){watchDestination9846(ctx);return true}
 const host=ctx.dest.parentElement;if(!host)return false;
 const status=document.createElement('div');status.className='sub';status.dataset.hlgbDestinationStatus9713='1';status.setAttribute('role','status');
 const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='Atualizar opções de destino';retry.onclick=()=>refreshSelector9713(ctx,true);
 host.appendChild(retry);host.appendChild(status);
 ctx.service.addEventListener('change',()=>refreshSelector9713(ctx,true));
 refreshSelector9713(ctx,true);stopDestinationWatch9846();watchDestination9846(ctx);return true;
}
// Infer only from this production's exact model, never another item in a mixed order.
function modelService9966(p){
 const names=arr('serviceTypes').map(s=>sid(s?.name).trim()).filter(Boolean);
 const products=arr('products'),pid=sid(p?.productId);
 const matches=pid?products.filter(x=>sid(x?.id)===pid):products.filter(x=>norm(x?.name)===norm(p?.product)&&norm(p?.product));
 if(matches.length>1)return '';
 const product=matches[0];
 const unique=values=>[...new Map(values.map(v=>[norm(v),v])).values()];
 const explicit=unique(names.filter(n=>[product?.category,product?.serviceType].some(v=>norm(v)&&norm(v)===norm(n))));
 const byId=product?.serviceTypeId?arr('serviceTypes').filter(x=>sid(x?.id)===sid(product.serviceTypeId)).map(x=>sid(x.name).trim()).filter(Boolean):[];
 const configured=unique([...explicit,...byId]);
 if(configured.length)return configured.length===1?configured[0]:'';
 // Exact catalog category takes priority; unknown category needs human choice.
 if(norm(product?.category)||norm(product?.serviceType)||product?.serviceTypeId)return '';
 const model=norm(product?.name||p?.product);
 if(!model)return '';
 const words=v=>' '+norm(v).replace(/[^a-z0-9]+/g,' ').trim()+' ';
 const inferred=unique(names.filter(n=>words(model).includes(words(n))));
 return inferred.length===1?inferred[0]:'';
}
const oldService9966=window.hlgb916ServiceNameForProduction;
if(typeof oldService9966==='function'){
 const wrapped=function(p){return modelService9966(p)};
 wrapped.__original=oldService9966;window.hlgb916ServiceNameForProduction=wrapped;
}
const oldOpen9713=window.openCutAssignment;
if(typeof oldOpen9713==='function'&&!oldOpen9713.__hlgbDestination9713){
 const wrapped=function(productionId){
  const p=currentProduction({id:productionId});
  if(window.__HLGB_AUTH_READY!==true||!p||!isAwaiting(p)||pendingAssignedByCut(p)){if(typeof alert==='function')alert('Esta produção não está mais disponível para atribuição. Confira a fila atual.');return false}
  const out=oldOpen9713.apply(this,arguments);decorateSelector9713();return out
 };
 wrapped.__hlgbDestination9713=true;wrapped.__original=oldOpen9713;window.openCutAssignment=wrapped;
}
// Production table/hub may be rebuilt independently of the cut queue.
for(const name of ['renderProduction','renderProductionHub']){
 const original=window[name];if(typeof original!=='function')continue;
 const wrapped=function(){const out=original.apply(this,arguments);decorateDestinationPrint9940();return out};
 wrapped.__original=original;window[name]=wrapped;
}
function openPending10010(){showAlreadyAssigned=false;const input=document.getElementById('cutTrackSearch9173');if(input)input.value='';window.renderCutTracking9173?.()}
window.hlgbCutStepQueues9528={version:V,openPending10010,productionCut9954,addPostCutActions9954,trackingView9954,hasDestination,assigned,isAwaiting,
 pendingTrackingRow,trackingSources,waitingTrackingRows,pendingAssignedByCut,pendingProductionRows,updateTrackingTitle,
 status:()=>({...queueEvidence9709}),selectorStatus9713:()=>({...selectorEvidence9713}),decorateSelector9713,refreshOpenDestination9846,
 showAssigned:()=>showAlreadyAssigned,originalPending:oldPending,signature9940,samePaint9940,rememberPaint9943,queueVisible9940};
try{if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>{
 try{window.renderCutAssignmentQueue?.();window.renderCutTracking9173?.()}catch(_){}
},0)}catch(_){}
window.addEventListener?.('focus',refreshOpenDestination9846);document.addEventListener?.('visibilitychange',refreshOpenDestination9846);
window.addEventListener?.('hlgb:logout',()=>{epoch9940++;scheduled9940=false;stopDestinationWatch9846();for(const id of ['cutTrackRows9173','cutAssignmentQueue','cutAssignmentCards']){const el=document.getElementById(id);if(el){delete el.__hlgbDestinationPaint9940;delete el.__hlgbDestinationNodes9943}}queueEvidence9709={observed:false,waiting:null,missingProduction:null,source:'local-observation',remoteConfirmed:false};showAlreadyAssigned=false;selectorEvidence9713={observed:false,compatible:null,services:null,classification:'not-observed'}});
console.info('[HLGB] '+V+' avanço automático das filas ativo (histórico preservado)');
})();