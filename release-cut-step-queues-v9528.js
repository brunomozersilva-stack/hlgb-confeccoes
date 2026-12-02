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
 const actual=Number(cut.pieces||0);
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
function deferQueue9940(){
 if(scheduled9940)return;
 scheduled9940=true;const epoch=epoch9940;
 Promise.resolve().then(()=>{
  if(epoch!==epoch9940)return;scheduled9940=false;
  if(window.__HLGB_AUTH_READY!==true||(window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942))return;
  try{window.renderCutAssignmentQueue?.();window.renderCutTracking9173?.()}catch(e){console.warn('[HLGB fila]',e)}
 });
}
const stable9940=x=>Array.isArray(x)?x.map(stable9940):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable9940(x[k])])):x;
function signature9940(rows,mode,search){
 return JSON.stringify(stable9940([mode,search,rows.map(r=>({c:r.c,o:r.o?{id:r.o.id,orderNumber:r.o.orderNumber,client:r.o.client}:null,p:r.p})),arr('products').map(p=>[p.id,p.name,p.serviceType,p.serviceTypeId]),arr('productionLocations'),arr('factionMasters'),arr('serviceTypes')]));
}
function trackingSignature9940(rows){
 const box=document.getElementById('cutTrackRows9173');
 const search=document.getElementById('cutTrackSearch9173');
 if(!box||!search||typeof box.querySelectorAll!=='function')return null;
 return {box,key:signature9940(rows,showAlreadyAssigned,search.value||'')};
}
function rememberPaint9943(element,key){if(!element)return;element.__hlgbDestinationPaint9940=key;element.__hlgbDestinationNodes9943=Array.from(element.childNodes||[])}
function samePaint9940(element,key){const nodes=element?.__hlgbDestinationNodes9943;return !!element&&element.__hlgbDestinationPaint9940===key&&!!nodes?.length&&nodes.length===element.childNodes?.length&&nodes.every((n,i)=>element.childNodes[i]===n)}
function decorateDestinationPrint9940(){
 const api=window.hlgbCutOrganization;
 if((window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942)||window.__HLGB_AUTH_READY!==true||typeof api?.cutActionProof9820!=='function'||typeof api?.openFullCutChecklist9820!=='function')return;
 const idx=api.cutIndex9709(),productionIndex=queueIndex9713().prodById;
 const roots=[document.getElementById('cutTrackRows9173'),document.getElementById('cutAssignmentQueue')].filter(Boolean);
 for(const root of roots){
  for(const action of root.querySelectorAll?.('button[onclick]')||[]){
   const match=sid(action.getAttribute('onclick')).match(/^\s*openCutAssignment\(\s*['"]?(\d+)['"]?\s*\)\s*;?\s*$/);
   if(!match)continue;
   const p=productionIndex.get(match[1]);
   if(!p||!isAwaiting(p))continue;
   const cut=idx.cuts.get(sid(p.cutId));if(!cut)continue;
   const host=action.parentElement;if(!host||host.querySelector('[data-hlgb-print-destination9940]'))continue;
   const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent='Checklist / imprimir';button.dataset.hlgbPrintDestination9940='1';
   button.onclick=()=>{
    const fresh=arr('production').filter(x=>sid(x.id)===match[1]);if(fresh.length!==1||!isAwaiting(fresh[0])||sid(fresh[0].cutId)!==sid(cut.id))return alert('A produção mudou. Confira a fila atual.');
    api.openFullCutChecklist9820(cut.id);
   };
   host.appendChild(button);
  }
 }
}

const oldPending=window.hlgb916UnassignedProduction;
window.hlgb916UnassignedProduction=pendingProductionRows;
const oldFilter=window.filterCutTracking9173;
if(typeof oldFilter==='function'&&!oldFilter.__hlgbStepQueue9528){
 const wrapped=function(){
  // A fresh local projection on each interaction avoids restoring an obsolete queue.
  if((window.__hlgbFilteredProductionRender9940||window.__hlgbFilteredOrdersRender9942)){deferQueue9940();return}
  window.__cutTrackRows9173=showAlreadyAssigned?trackingSources():waitingTrackingRows();
  const paint=trackingSignature9940(window.__cutTrackRows9173);
  if(paint&&samePaint9940(paint.box,paint.key)){updateTrackingTitle();decorateDestinationPrint9940();return}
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
}
const oldRender=window.renderCutTracking9173;
if(typeof oldRender==='function'&&!oldRender.__hlgbStepQueue9528){
 const wrapped=function(){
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
function refreshSelector9713(ctx){
 const current=assignmentModal9713();
 if(!ctx||!current||current.id!==ctx.id||current.dest!==ctx.dest)return false;
 const {id,service,dest,modal}=current;
 const rows=arr('production').filter(p=>sid(p?.id)===sid(id.value));
 const status=modal.querySelector('[data-hlgb-destination-status9713]');
 const report=(classification,compatible=null,services=null)=>{selectorEvidence9713={observed:true,classification,compatible,services,source:'local-observation',remoteConfirmed:false,at:new Date().toISOString()};if(status){const message=classification==='compatible'?(compatible+' destino(s) compatível(is) na consulta local.'):classification==='no-compatible'?'Nenhum destino compatível no cadastro carregado. Confira o tipo de serviço e os cadastros.':classification==='service-required'?'Selecione o tipo de serviço. As opções não serão preenchidas por suposição.':classification==='stale-production'?'Produção mudou ou não está mais disponível. Confira a fila antes de confirmar.':'Não foi possível verificar os cadastros nesta sessão.';if(status.textContent!==message)status.textContent=message}return classification==='compatible'};
 if(rows.length!==1||!isAwaiting(rows[0])||pendingAssignedByCut(rows[0])){const changed=options9846(dest,[['','Selecione']]);if(changed)try{window.updateCutAssignmentPreview?.()}catch(_){}return report('stale-production')}
 const unavailable=(services=null)=>{const changed=options9846(dest,[['','Selecione']]);if(changed)try{window.updateCutAssignmentPreview?.()}catch(_){}return report('catalog-unavailable',null,services)};
 if(!['serviceTypes','productionLocations','factionMasters'].every(k=>Array.isArray(db?.[k]))||typeof window.hlgb916EligibleDestinations!=='function')return unavailable();
 const names=[...new Set(arr('serviceTypes').map(x=>sid(x?.name).trim()).filter(Boolean))],chosen=service.value,oldDest=dest.value;
 const known=names.some(n=>norm(n)===norm(chosen));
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
 const retry=document.createElement('button');retry.type='button';retry.className='secondary';retry.textContent='Atualizar opções de destino';retry.onclick=()=>refreshSelector9713(ctx);
 host.appendChild(retry);host.appendChild(status);
 ctx.service.addEventListener('change',()=>refreshSelector9713(ctx));
 refreshSelector9713(ctx);stopDestinationWatch9846();watchDestination9846(ctx);return true;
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
window.hlgbCutStepQueues9528={version:V,hasDestination,assigned,isAwaiting,
 pendingTrackingRow,trackingSources,waitingTrackingRows,pendingAssignedByCut,pendingProductionRows,updateTrackingTitle,
 status:()=>({...queueEvidence9709}),selectorStatus9713:()=>({...selectorEvidence9713}),decorateSelector9713,refreshOpenDestination9846,
 showAssigned:()=>showAlreadyAssigned,originalPending:oldPending,signature9940,samePaint9940,rememberPaint9943};
try{if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>{
 try{window.renderCutAssignmentQueue?.();window.renderCutTracking9173?.()}catch(_){}
},0)}catch(_){}
window.addEventListener?.('focus',refreshOpenDestination9846);document.addEventListener?.('visibilitychange',refreshOpenDestination9846);
window.addEventListener?.('hlgb:logout',()=>{epoch9940++;scheduled9940=false;stopDestinationWatch9846();for(const id of ['cutTrackRows9173','cutAssignmentQueue','cutAssignmentCards']){const el=document.getElementById(id);if(el){delete el.__hlgbDestinationPaint9940;delete el.__hlgbDestinationNodes9943}}queueEvidence9709={observed:false,waiting:null,missingProduction:null,source:'local-observation',remoteConfirmed:false};showAlreadyAssigned=false;selectorEvidence9713={observed:false,compatible:null,services:null,classification:'not-observed'}});
console.info('[HLGB] '+V+' avanço automático das filas ativo (histórico preservado)');
})();