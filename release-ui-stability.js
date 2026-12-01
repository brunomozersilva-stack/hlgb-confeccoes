/* HLGB audit — estabilidade visual global: agrupa redraws remotos sem atrasar acoes locais */
(function(){
'use strict';
const V='v8-screen-stability-20261022';
const QUIET_MS=420;
const MAX_WAIT_MS=1200;
const REMOTE_WINDOW_MS=1600;
let remoteUntil=0;
let remoteInteractionVersion=0;
let executingBatch=false;
let interactionVersion=0;
let sessionEpoch9938=0, navigationEpoch9938=0;
let lastInteractionAt=0;
let localCommitUntil=0;
const USER_ACTION_WINDOW_MS=180;
const LOCAL_COMMIT_WINDOW_MS=2400;
const queues=new Map();

const rendererPages={
 renderDash:['dashboard'],
 renderOrders:['pedidos'],
 renderProduction:['producao'],
 renderProductionHub:['producao'],
 renderCuts:['corte'],
 renderCutAssignmentQueue:['corte'],
 renderProjection:['projecao'],
 renderCapacityPlanning:['capacidadeProducao'],
 renderClients:['clientes'],
 renderClientPotentialReport:['clientes'],
 renderProducts:['produtos'],
 renderMaterials:['materiais'],
 renderStock:['estoque'],
 renderFactions:['faccoes','cadFaccoes','cadLocaisProducao','cadMaquinas','cadTiposServico'],
 renderFactionPayments:['pagamentosFaccoes'],
 renderFactionPaymentPlanner:['pagamentosFaccoes'],
 renderCutters:['cortadores'],
 drawCutterChart:['cortadores'],
 renderCutterProductCosts:['cortadores'],
 renderFinance:['financeiro'],
 renderHubFinance:['hubFinanceiro'],
 renderSuppliers:['fornecedores'],
 renderPurchases:['compras'],
 renderEmployees:['funcionarios'],
 renderFormerEmployees:['exFuncionarios'],
 renderPayroll:['folhaPagamento'],
 renderMissingPieces:['faltas'],
 renderDefectReturns:['devolucoesDefeitos'],
 renderAssets:['inventarioBens'],
 renderOrderTrash:['lixeiraPedidos'],
 renderGoals:['metas'],
 renderReports:['relatorios'],
 renderUsers:['usuarios','config'],
 renderCatalogs:['cadastros'],
 renderAuditLog:['config'],
 renderFinishedPieces:['pecasProntas'],
 renderSeparation:['separacao'],
 renderSeparationList:['separacao'],
 renderOrderNotes:['notas','pedidos'],
 renderEmployeeAdvances:['folhaPagamento'],
 renderReady934:['corte'],
 renderFactionDelivery935:['faccoes'],
 renderTracking9173:['corte','producao'],
 renderFactionChecklists9176:['faccoes'],
 renderFactionChecklists9198:['faccoes']
};

function activePage(){
  try{return document.querySelector('.page.active')?.id||''}catch(e){return ''}
}
function isEditing(){
  try{
    if(document.querySelector('#modal.show'))return true;
    const a=document.activeElement;
    if(a?.closest?.('#appShell')&&['productSearchName','productPriceMin','productPriceMax','factionChecklistSearch9198'].includes(a.id))return false;
    return typeof cloudUserIsEditing==='function'&&cloudUserIsEditing();
  }catch(e){return false}
}
function isRemote(){return Date.now()<remoteUntil}
function isUserDriven(){return lastInteractionAt>0&&(Date.now()-lastInteractionAt)<USER_ACTION_WINDOW_MS}
function localCommitActive(){return Date.now()<localCommitUntil}
function isRemoteRender(){return isRemote()&&!localCommitActive()&&interactionVersion===remoteInteractionVersion}
function markRemote(){
  remoteUntil=Math.max(remoteUntil,Date.now()+REMOTE_WINDOW_MS);
  // O eco da nuvem do próprio clique em Salvar não pode transformar o redraw local
  // em redraw remoto. Só uma origem remota fora da janela do commit local assume a tela.
  if(!localCommitActive())remoteInteractionVersion=interactionVersion;
}
function noteInteraction(){interactionVersion++;lastInteractionAt=Date.now()}
function markLocalCommit(){
  noteInteraction();
  localCommitUntil=Math.max(localCommitUntil,Date.now()+LOCAL_COMMIT_WINDOW_MS);
  const pg=activePage();
  for(const [name,pages] of Object.entries(rendererPages)){
    if(!pg||pages.includes(pg))cancelQueued(name);
  }
}
function relevant(name){
  const pages=rendererPages[name];
  if(!pages)return true;
  const pg=activePage();
  return !pg||pages.includes(pg);
}
function pathOf(root,el){
  const p=[];let n=el;
  while(n&&n!==root){
    const par=n.parentElement;if(!par)return null;
    p.push(Array.prototype.indexOf.call(par.children,n));n=par;
  }
  return n===root?p.reverse():null;
}
function byPath(root,path){
  let n=root;
  for(const i of path||[]){if(!n?.children||!n.children[i])return null;n=n.children[i]}
  return n;
}
function snapshotUi(){
  const root=document.querySelector('.page.active');
  const focus=document.activeElement;
  const snap={page:root?.id||'',x:window.scrollX||0,y:window.scrollY||0,rootTop:root?.scrollTop||0,rootLeft:root?.scrollLeft||0,focusId:'',focusName:'',selectionStart:null,selectionEnd:null,scrolls:[],interaction:interactionVersion,sessionEpoch:sessionEpoch9938,navigationEpoch:navigationEpoch9938,root};
  if(focus&&['INPUT','TEXTAREA','SELECT'].includes(focus.tagName)){
    snap.focusId=focus.id||'';snap.focusName=focus.getAttribute?.('name')||'';
    if(typeof focus.selectionStart==='number'){snap.selectionStart=focus.selectionStart;snap.selectionEnd=focus.selectionEnd}
  }
  if(root?.querySelectorAll){
    let n=0;
    for(const el of root.querySelectorAll('*')){
      if(n>=24)break;
      if((el.scrollTop||0)>0||(el.scrollLeft||0)>0){
        const path=pathOf(root,el);if(path){snap.scrolls.push({path,top:el.scrollTop||0,left:el.scrollLeft||0});n++}
      }
    }
  }
  return snap;
}
let restoring=false;
function restoreUi(snap){
  if(!snap||snap.interaction!==interactionVersion||snap.sessionEpoch!==sessionEpoch9938||snap.navigationEpoch!==navigationEpoch9938||document.visibilityState==='hidden')return;
  const root=document.querySelector('.page.active');
  if(snap.page&&(root?.id!==snap.page||root!==snap.root))return;
  restoring=true;
  try{
    if((window.scrollX||0)!==snap.x||(window.scrollY||0)!==snap.y)window.scrollTo(snap.x,snap.y);
    if(root){if(root.scrollTop!==snap.rootTop)root.scrollTop=snap.rootTop;if(root.scrollLeft!==snap.rootLeft)root.scrollLeft=snap.rootLeft}
    for(const s of snap.scrolls||[]){const el=byPath(root,s.path);if(el){el.scrollTop=s.top;el.scrollLeft=s.left}}
    let f=snap.focusId?document.getElementById(snap.focusId):null;
    if(!f&&snap.focusName&&root){try{f=root.querySelector('[name="'+String(snap.focusName).replace(/"/g,'\\\"')+'"]')}catch(e){}}
    if(f&&document.contains(f)){
      try{f.focus({preventScroll:true});if(snap.selectionStart!==null&&typeof f.setSelectionRange==='function')f.setSelectionRange(snap.selectionStart,snap.selectionEnd)}catch(e){}
    }
  }finally{restoring=false}
}
function stableCall(fn,ctx,args){
  const snap=snapshotUi();
  let out;
  const beforeBatch=executingBatch;executingBatch=true;
  try{out=fn.apply(ctx,args||[])}
  finally{executingBatch=beforeBatch}
  const v=snap.interaction;
  // Restaura imediatamente depois do redraw para evitar o salto visual.
  if(v===interactionVersion)restoreUi(snap);
  // Um único ajuste no próximo frame cobre mudanças tardias de layout sem criar efeito vai-e-volta.
  requestAnimationFrame(()=>{if(v===interactionVersion)restoreUi(snap)});
  return out;
}
function runQueued(name){
  const q=queues.get(name);if(!q)return;
  q.timer=null;
  if(q.epoch!==sessionEpoch9938||window.__HLGB_AUTH_READY===false||!relevant(name)){queues.delete(name);return}
  if(document.visibilityState==='hidden')return; // retain latest redraw; resume only when visible
  if(isEditing()){
    try{cloudRemoteUpdatePending=true}catch(e){}
    q.timer=setTimeout(()=>runQueued(name),QUIET_MS);return;
  }
  queues.delete(name);
  if(!relevant(name))return;
  stableCall(q.fn,q.ctx,q.args);
}
function queueRender(name,fn,ctx,args){
  let q=queues.get(name);
  const now=Date.now();
  if(!q)q={fn,ctx,args,first:now,timer:null,epoch:sessionEpoch9938};
  q.fn=fn;q.ctx=ctx;q.args=args;
  if(q.timer)clearTimeout(q.timer);
  const elapsed=now-q.first;
  const delay=Math.max(0,Math.min(QUIET_MS,MAX_WAIT_MS-elapsed));
  q.timer=document.visibilityState==='hidden'?null:setTimeout(()=>runQueued(name),delay);
  queues.set(name,q);
  return undefined;
}
function cancelQueued(name){
  const q=queues.get(name);if(!q)return false;
  if(q.timer)clearTimeout(q.timer);
  queues.delete(name);
  return true;
}
function chainHasMarker(fn,marker){
 const seen=new Set(),todo=[fn],pointers=['__original','__hlgb9307Original','__hlgb9320Original','__hlgb955Original','__hlgbReliableOriginal','__hlgb9312Original','__hlgb9313Original','__hlgb9306Original','__hlgbRecordIntegrityOriginal','__hlgb9339Original','__originalGradeLink'];
 while(todo.length){const cur=todo.pop();if(typeof cur!=='function'||seen.has(cur))continue;seen.add(cur);if(cur[marker])return true;
  for(const key of pointers){try{if(typeof cur[key]==='function')todo.push(cur[key])}catch(_){}}
 }
 return false;
}
function wrapRenderer(name){
  const fn=window[name];
  if(typeof fn!=='function'||chainHasMarker(fn,'__hlgbUiStabilityV2'))return false;
  const wrapped=function(){
    if(executingBatch)return fn.apply(this,arguments);
    // Só é remoto enquanto nenhuma interação local ocorreu depois da origem remota.
    // Assim, um salvar iniciado pelo usuário nunca fica preso na fila anti-pulo.
    const background=isRemoteRender();
    if(!background){cancelQueued(name);renderStamp.set(name,Date.now());return fn.apply(this,arguments)}
    if(!relevant(name))return undefined;
    if(isEditing())return queueRender(name,fn,this,Array.from(arguments));
    // A cada revisão remota, manter o último redraw pendente. O cooldown antigo
    // descartava silenciosamente o segundo evento por 5 segundos, deixando a tela desatualizada.
    return queueRender(name,fn,this,Array.from(arguments));
  };
  wrapped.__hlgbUiStabilityV2=true;wrapped.__original=fn;window[name]=wrapped;return true;
}
function installRenderers(){Object.keys(rendererPages).forEach(wrapRenderer)}

const RENDER_COOLDOWN_MS=5000;
const renderStamp=new Map();
function allowGovernedRender(name){
  const now=Date.now(),last=renderStamp.get(name)||0;
  if(isUserDriven()){renderStamp.set(name,now);return true}
  if(last>0&&now-last<RENDER_COOLDOWN_MS)return false;
  renderStamp.set(name,now);return true;
}


function wrapRemoteSource(name){
  const fn=window[name];
  if(typeof fn!=='function'||chainHasMarker(fn,'__hlgbRemoteStabilityV2'))return false;
  const wrapped=function(){const epoch=sessionEpoch9938;markRemote();let out;try{out=fn.apply(this,arguments)}catch(e){throw e}
    if(out&&typeof out.then==='function')return out.finally(()=>{if(epoch===sessionEpoch9938&&window.__HLGB_AUTH_READY!==false)markRemote()});
    markRemote();return out;
  };
  wrapped.__hlgbRemoteStabilityV2=true;wrapped.__original=fn;window[name]=wrapped;return true;
}

function installIncoming9938(){
const incoming=window.hlgbRenderIncomingRecord;
if(typeof incoming==='function'&&!chainHasMarker(incoming,'__hlgbUiStabilityV2')){
  const wrapped=function(){markRemote();installRenderers();return incoming.apply(this,arguments)};
  wrapped.__hlgbUiStabilityV2=true;wrapped.__original=incoming;window.hlgbRenderIncomingRecord=wrapped;
}
}
installIncoming9938();

['hlgbHandleNormalizedRealtime','hlgbPullNormalizedCoreChanges','cloudPullRemoteIfNewer','hlgb948AuthoritativeRefresh'].forEach(wrapRemoteSource);
installRenderers();

// Reinstala por poucos segundos porque alguns módulos antigos ainda substituem renderizadores no boot.
let tries=0;
const installTimer=setInterval(()=>{
  tries++;installRenderers();installIncoming9938();
  ['hlgbHandleNormalizedRealtime','hlgbPullNormalizedCoreChanges','cloudPullRemoteIfNewer','hlgb948AuthoritativeRefresh'].forEach(wrapRemoteSource);
  if(tries>=40)clearInterval(installTimer);
},250);

for(const ev of ['pointerdown','keydown','wheel','touchstart']){
  document.addEventListener(ev,()=>{if(!restoring)noteInteraction()},{capture:true,passive:true});
}
// O clique de confirmação é um commit local explícito. O listener em captura roda antes
// do submitModal legado e protege inclusive cliques de teclado que não geram pointerdown.
document.addEventListener('click',e=>{
  if(restoring)return;
  const t=e?.target;
  if(t?.closest?.('.modalSave'))markLocalCommit();
},{capture:true,passive:true});
window.addEventListener('scroll',()=>{if(!restoring)noteInteraction()},{passive:true});


/* Navegação estável: telas pesadas só aparecem depois que os adornos atrasados terminam. */
const HEAVY_PAGES=new Set(['pedidos','corte','producao','projecao','capacidadeProducao','clientes','produtos','estoque','faccoes','pagamentosFaccoes','financeiro','hubFinanceiro','notas']);
let settleToken=0,settleObserver=null,settleTimer=null,settleMaxTimer=null,settleTarget=null,settleStartTimer=null;
function ensureSettleStyle(){
  if(document.getElementById('hlgbPageSettleStyle'))return;
  const s=document.createElement('style');s.id='hlgbPageSettleStyle';
  s.textContent='.page.hlgb-page-settling{visibility:hidden!important;overflow-anchor:none!important}.hlgb-page-settle-overlay{position:fixed;left:50%;top:110px;transform:translateX(-50%);z-index:99998;background:#fff;border:1px solid #ead6df;border-radius:12px;padding:10px 16px;box-shadow:0 8px 26px rgba(0,0,0,.12);font-weight:700;color:#6b4256}.hlgb-page-settle-overlay[hidden]{display:none!important}';
  document.head.appendChild(s);
}
function settleOverlay(show){
  let el=document.getElementById('hlgbPageSettleOverlay');
  if(!el&&!show)return;
  if(!el){el=document.createElement('div');el.id='hlgbPageSettleOverlay';el.className='hlgb-page-settle-overlay';el.textContent='Carregando tela…';el.hidden=true;document.body.appendChild(el)}
  el.hidden=!show;
}
function finishPageSettle(token,target){
  if(token!==settleToken)return;
  if(settleStartTimer!==null){clearTimeout(settleStartTimer);settleStartTimer=null}
  if(settleObserver){try{settleObserver.disconnect()}catch(e){}settleObserver=null}
  if(settleTimer){clearTimeout(settleTimer);settleTimer=null}
  if(settleMaxTimer){clearTimeout(settleMaxTimer);settleMaxTimer=null}
  target?.classList?.remove('hlgb-page-settling');settleTarget=null;settleOverlay(false);
}
function cancelPageSettle(){
  const old=settleTarget;finishPageSettle(settleToken,old);settleToken++;
}
function beginPageSettle(id,expectedToken){
  if(expectedToken!==undefined&&expectedToken!==settleToken)return;
  if(expectedToken===undefined)cancelPageSettle();
  ensureSettleStyle();
  const target=document.getElementById(id);if(!target||!HEAVY_PAGES.has(id)||activePage()!==id){finishPageSettle(settleToken,settleTarget);return}
  settleTarget=target;
  const token=settleToken,started=Date.now(),MIN_MS=260,QUIET_MS=140,MAX_MS=700;
  if(settleObserver){try{settleObserver.disconnect()}catch(e){}}
  if(settleTimer)clearTimeout(settleTimer);if(settleMaxTimer)clearTimeout(settleMaxTimer);
  target.classList.add('hlgb-page-settling');settleOverlay(true);
  try{window.scrollTo(0,0);target.scrollTop=0}catch(e){}
  const schedule=()=>{
    if(token!==settleToken)return;
    if(settleTimer)clearTimeout(settleTimer);
    const elapsed=Date.now()-started,delay=Math.max(QUIET_MS,MIN_MS-elapsed);
    settleTimer=setTimeout(()=>finishPageSettle(token,target),delay);
  };
  if(typeof MutationObserver==='function'){
    settleObserver=new MutationObserver(records=>{
      if(token!==settleToken)return;
      if(activePage()!==id){finishPageSettle(token,target);return}
      if(records?.some(m=>m.type==='childList'||m.type==='attributes'))schedule();
    });
    try{settleObserver.observe(target,{childList:true,subtree:true,attributes:true,attributeFilter:['class','style','hidden']})}catch(e){}
  }
  schedule();
  settleMaxTimer=setTimeout(()=>finishPageSettle(token,target),MAX_MS);
}
function installStablePageRouter(){
  const fn=window.page;if(typeof fn!=='function'||chainHasMarker(fn,'__hlgbStablePageV3'))return false;
  const wrapped=function(id,btn){
    const alreadyActive=activePage()===id;
    navigationEpoch9938++;noteInteraction();cancelPageSettle();const token=settleToken;
    const target=document.getElementById(id),heavy=HEAVY_PAGES.has(id)&&!alreadyActive&&document.visibilityState!=='hidden';
    if(heavy&&target){ensureSettleStyle();settleTarget=target;target.classList.add('hlgb-page-settling');settleOverlay(true)}
    let out,completed=false;
    try{
      out=fn.apply(this,arguments);completed=true;
      const now=Date.now();
      for(const [name,pages] of Object.entries(rendererPages))if(pages.includes(id))renderStamp.set(name,now);
    }finally{
      if(token===settleToken){
        if(completed&&heavy&&target&&activePage()===id)settleStartTimer=setTimeout(()=>{settleStartTimer=null;beginPageSettle(id,token)},0);
        else finishPageSettle(token,target);
      }
    }
    return out;
  };
  wrapped.__hlgbStablePageV3=true;wrapped.__original=fn;window.page=wrapped;return true;
}
installStablePageRouter();
window.addEventListener('hlgb:logout',()=>{sessionEpoch9938++;navigationEpoch9938++;noteInteraction();remoteUntil=0;localCommitUntil=0;for(const name of [...queues.keys()])cancelQueued(name);cancelPageSettle()});
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'){navigationEpoch9938++;cancelPageSettle();for(const q of queues.values()){if(q.timer!==null)clearTimeout(q.timer);q.timer=null}}else{for(const [name,q] of queues){if(q.timer===null)q.timer=setTimeout(()=>runQueued(name),QUIET_MS)}}});
let pageWrapTries=0;const pageWrapTimer=setInterval(()=>{pageWrapTries++;installStablePageRouter();if(pageWrapTries>=20)clearInterval(pageWrapTimer)},250);
window.hlgbUiStabilityMarkRemote=markRemote;
window.hlgbUiStabilityNoteInteraction=noteInteraction;
window.hlgbUiStabilityPending=()=>[...queues.keys()];
window.hlgbUiStability9938={install:()=>{installRenderers();installIncoming9938();installStablePageRouter()},status:()=>({queued:queues.size,sessionEpoch:sessionEpoch9938,navigationEpoch:navigationEpoch9938,settling:!!settleTarget})};
window.hlgbUiStabilityBeginPageSettle=beginPageSettle;
window.hlgbUiStabilityCancelPageSettle=cancelPageSettle;
window.hlgbUiStabilityRenderAllowed=allowGovernedRender;
window.hlgbUiStabilityRenderCooldown=RENDER_COOLDOWN_MS;
window.hlgbUiStabilityRemoteState=()=>({remote:isRemote(),remoteInteractionVersion,interactionVersion,localCommit:localCommitActive(),localCommitUntil});
window.HLGB_WORK_STABILITY_MODE=true;
window.hlgbManualRefreshCurrentPage=function(){
  const pg=activePage(),now=Date.now();
  noteInteraction();
  for(const [name,pages] of Object.entries(rendererPages)){
    if(!pages.includes(pg))continue;
    renderStamp.delete(name);
    const fn=window[name];
    if(typeof fn==='function'){try{fn()}catch(e){console.warn('[HLGB manual refresh]',name,e)}}
  }
  lastInteractionAt=now;
};
window.HLGB_UI_STABILITY_GUARD=V;
console.info('[HLGB] estabilidade visual global '+V+' ativa — redraw remoto agrupado e interação local preservada');
})();
