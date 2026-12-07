/* HLGB v93.48 — sincronização confirmada com verificação anti-evento perdido.
   Realtime continua principal, mas a nuvem é confirmada periodicamente e ao abrir Pedidos. */
(function(){
'use strict';
const V='95.36';
if(window.hlgbSyncRecovery9301?.version===V)return;

const PENDING_KEY='hlgb_records_pending_v91';
const WAL_KEY='hlgb_durable_wal_v1';
const QUAR_KEY='hlgb_sync_quarantine_v9305';
const STATE_KEY='hlgb_sync_recovery_9301';
const FULL_EVERY_MS=600000;
const INCREMENTAL_EVERY_MS=30000;
const MAINTENANCE_EVERY_MS=30000;
const MIN_INCREMENTAL_MS=12000;
const REALTIME_VERIFY_EVERY_MS=45000;
const ORDERS_FULL_VERIFY_MIN_MS=5000;
const OVERLAP_MS=600000;
let busy=false,lastFull=0,lastIncremental=0,lastReason='',lastResult=null;
let fullTimer=null,incrementalTimer=null,retryTimer=null,maintenanceTimer=null;
let scheduledFullTimer=null,scheduledFull=null,scheduledFullCoalesced=0,catchupCoveredByFull=0;
let skippedRealtime=0,flushOnlyRuns=0,lastCloudVerify=0,lastOrdersVerify=0;
let verifiedAutoToken='',verifiedAutoAt=0,autoCatchupSkipped=0,bootIncremental10004=0,bootFullFallback10004=0;
function recentAutomaticVerification(now,at,currentToken,verifiedToken,ready,online,visible){return !!(currentToken&&currentToken===verifiedToken&&ready&&online&&visible&&at>0&&now>=at&&now-at<MIN_INCREMENTAL_MS)}
function rememberAutomaticVerification(out,requestToken){if(Array.isArray(out?.rows)&&requestToken&&token()===requestToken){verifiedAutoToken=requestToken;verifiedAutoAt=Date.now()}}
function skipRecentAutomatic(){if(!recentAutomaticVerification(Date.now(),verifiedAutoAt,token(),verifiedAutoToken,ready()&&loggedIn(),navigator.onLine,document.visibilityState==='visible'))return false;autoCatchupSkipped++;snapshotState();return true}

const wait=ms=>new Promise(r=>setTimeout(r,ms));
const sid=v=>String(v??'');
function read(k,f=null){try{const v=JSON.parse(localStorage.getItem(k)||'null');return v??f}catch(e){return f}}
function token(){try{if(typeof cloudAccessToken!=='undefined'&&cloudAccessToken)return cloudAccessToken}catch(e){}return window.cloudAccessToken||''}
function ready(){try{return !!hlgbRecordReady}catch(e){return !!window.hlgbRecordReady}}
function realtimeState(){try{return sid(hlgbRealtimeState)}catch(e){return sid(window.hlgbRealtimeState)}}
function loadBundleFn(){try{if(typeof hlgbRecordLoadBundle==='function')return hlgbRecordLoadBundle}catch(e){}return window.hlgbRecordLoadBundle}
function sessionFn(){try{if(typeof cloudEnsureFreshSession==='function')return cloudEnsureFreshSession}catch(e){}return window.cloudEnsureFreshSession}
function startRealtimeFn(){try{if(typeof hlgbStartRealtime==='function')return hlgbStartRealtime}catch(e){}return window.hlgbStartRealtime}
function localSaveFn(){try{if(typeof localSaveOnly==='function')return localSaveOnly}catch(e){}return window.localSaveOnly}
function statusFn(){try{if(typeof setCloudStatus==='function')return setCloudStatus}catch(e){}return window.setCloudStatus}
function pendingStoreFn(){try{if(typeof hlgbRecordPendingStore==='function')return hlgbRecordPendingStore}catch(e){}return window.hlgbRecordPendingStore}
function normalizedSyncFn(){try{if(typeof hlgbNormalizedSyncNow==='function')return hlgbNormalizedSyncNow}catch(e){}return window.hlgbNormalizedSyncNow}
function loggedIn(){const login=document.getElementById('loginScreen'),app=document.getElementById('appShell');if(!app)return false;if(login){try{if(getComputedStyle(login).display!=='none')return false}catch(e){}}return true}
function userEditing(){const modal=document.querySelector('#modal.show');if(modal)return true;const a=document.activeElement;if(a?.closest?.('#appShell')&&['productSearchName','productPriceMin','productPriceMax','factionChecklistSearch9198'].includes(a.id))return false;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/i.test(a.tagName)&&a.closest?.('#appShell'))}
function recordPendingCount(){const p=read(PENDING_KEY,null);return Object.values(p?.modules||{}).reduce((n,x)=>n+(Array.isArray(x)?x.length:0),0)}
function walPendingCount(){
 // O Safari pode manter 14 operações só no IndexedDB enquanto a cópia
 // localStorage e a fila normalizada mostram zero. Contar a união por chave.
 const w=read(WAL_KEY,null),keys=new Set(
  w?.entries&&typeof w.entries==='object'?Object.keys(w.entries):[]);
 try{for(const key of window.hlgbWalIdbGuard9536?.keys?.()||[])keys.add(String(key))}
 catch(e){console.warn('[HLGB sync '+V+'] leitura do estado IndexedDB',e)}
 return keys.size;
}
function pendingCounts(){
 let observed=null;try{observed=window.hlgbWalIdbGuard9536?.status?.()||null}catch(_){}
 const verified=!!observed&&Number.isSafeInteger(observed.probes)&&observed.probes>0&&observed.readFailed===false&&observed.unsupported!==true&&observed.localReadFailed!==true;
 return {records:recordPendingCount(),wal:walPendingCount(),
  indexedDbOnly:verified?Number(observed.indexedDbOnly)||0:null,
  indexedDbVerified:verified};
}
function totalPending(){const p=pendingCounts();return p.records+p.wal}
function pendingConfirmed(p){return p.indexedDbVerified===true&&p.records+p.wal===0}
function pendingStatus(p){if(!p.indexedDbVerified)setStatus('⚠️ Confirmação incompleta · fila local ainda não verificada','warn');else if(p.records+p.wal)setStatus('⚠️ '+(p.records+p.wal)+' alteração(ões) aguardando confirmação','warn');else setStatus('✅ Online · tudo confirmado na nuvem','ok')}
function snapshotState(extra={}){const s={version:V,at:new Date().toISOString(),busy,lastFull,lastIncremental,lastReason,lastResult,realtime:realtimeState(),recordReady:ready(),online:navigator.onLine,pending:pendingCounts(),ioPolicy:{fullEveryMs:FULL_EVERY_MS,incrementalEveryMs:INCREMENTAL_EVERY_MS,maintenanceEveryMs:MAINTENANCE_EVERY_MS,minIncrementalMs:MIN_INCREMENTAL_MS,realtimeVerifyEveryMs:REALTIME_VERIFY_EVERY_MS,ordersFullVerifyMinMs:ORDERS_FULL_VERIFY_MIN_MS,overlapMs:OVERLAP_MS,skippedRealtime,flushOnlyRuns,lastCloudVerify,lastOrdersVerify,autoCatchupSkipped,bootIncremental10004,bootFullFallback10004,scheduledFullPending:!!scheduledFull,scheduledFullCoalesced,catchupCoveredByFull},...extra};try{localStorage.setItem(STATE_KEY,JSON.stringify(s))}catch(e){}return s}
function quarantineHistory(){const x=read(QUAR_KEY,[]);return Array.isArray(x)?x:[]}

/* Filas não confirmadas nunca são removidas por idade. */
function quarantineStaleLocal(){return {removedPending:0,removedWal:0,preservedPending:recordPendingCount(),preservedWal:walPendingCount()}}
async function quarantineIndexedDb(){return 0}

function resetCursorFromSnapshots(){
 try{
  let max='';const seen=(typeof hlgbRecordLastSeen!=='undefined'?hlgbRecordLastSeen:window.hlgbRecordLastSeen)||{};
  for(const v of Object.values(seen))if(String(v||'')>max)max=String(v||'');
  if(typeof hlgbRecordGlobalLastSeen!=='undefined')hlgbRecordGlobalLastSeen=max;else window.hlgbRecordGlobalLastSeen=max;
  if(typeof hlgbRecordLastPullAt!=='undefined')hlgbRecordLastPullAt=0;else window.hlgbRecordLastPullAt=0;
  return max;
 }catch(e){return ''}
}
function currentCursor(){try{return sid(typeof hlgbRecordGlobalLastSeen!=='undefined'?hlgbRecordGlobalLastSeen:window.hlgbRecordGlobalLastSeen)}catch(e){return sid(window.hlgbRecordGlobalLastSeen)}}
function markReady(){try{hlgbRecordReady=true}catch(e){window.hlgbRecordReady=true}try{hlgbNormalizedReady=true}catch(e){window.hlgbNormalizedReady=true}}
function saveLocal(){try{const f=localSaveFn();if(typeof f==='function')f()}catch(e){console.warn('[HLGB sync '+V+'] local save',e)}}
function setStatus(text,type=''){try{const f=statusFn();if(typeof f==='function')f(text,type)}catch(e){}}
function activePage(){return document.querySelector('#appShell .page.active')?.id||''}
function redrawCurrent(){
 if(document.visibilityState==='hidden'||!loggedIn())return false;
 const p=activePage();
 const map={dashboard:'renderDash',pedidos:'renderOrders',producao:'renderProduction',corte:'renderCuts',projecao:'renderProjection',capacidadeProducao:'renderCapacityPlanning',produtos:'renderProducts',hubFinanceiro:'renderHubFinance',folhaPagamento:'renderPayroll',funcionarios:'renderEmployees',clientes:'renderClients',fornecedores:'renderSuppliers',materiais:'renderMaterials',faccoes:'renderFactions',relatorios:'renderReports'};
 try{if(typeof window.hlgbManualRefreshCurrentPage==='function'){window.hlgbManualRefreshCurrentPage();return true}}catch(e){}
 const fn=window[map[p]];if(typeof fn==='function'){try{fn();return true}catch(e){console.warn('[HLGB sync '+V+'] redraw',p,e)}}
 return false;
}
// Usa a mesma proteção de formulário da leitura incremental. A sincronização
// continua imediatamente; somente a atualização visual é encaminhada ao guard.
function redrawAfterFullSync(){
 if(document.visibilityState==='hidden'||!loggedIn())return false;
 if(userEditing()){
  try{
   if(typeof window.hlgbRenderIncomingRecord==='function'){
    window.hlgbRenderIncomingRecord('');return false;
   }
   // No runtime legado, o focusout consome este sinal; não redesenhar a ficha.
   if(typeof cloudRemoteUpdatePending!=='undefined')cloudRemoteUpdatePending=true;
  }catch(e){console.warn('[HLGB sync '+V+'] defer full redraw',e)}
  return false;
 }
 return redrawCurrent();
}
async function ensureSession(){
 if(!navigator.onLine)return false;
 const f=sessionFn();if(typeof f==='function'){try{await Promise.race([Promise.resolve(f(false)),wait(10000)])}catch(e){console.warn('[HLGB sync '+V+'] sessão',e)}}
 return !!token();
}
function restartRealtimeIfNeeded(force=false){
 if(!token())return false;
 if(!force&&realtimeState()==='SUBSCRIBED')return true;
 const f=startRealtimeFn();if(typeof f!=='function')return false;
 try{f();return true}catch(e){console.warn('[HLGB sync '+V+'] realtime restart',e);return false}
}
async function primeRecordLayer(){
 const load=loadBundleFn();if(typeof load!=='function')throw new Error('Leitura por registro indisponível');
 const out=await load({preserveLocal:true,since:null});
 markReady();saveLocal();return out;
}
async function timed(promise,ms,label){let timer;try{return await Promise.race([Promise.resolve(promise),new Promise((_,rej)=>{timer=setTimeout(()=>rej(new Error(label||'Tempo esgotado')),ms)})])}finally{clearTimeout(timer)}}
// Coalesce transport calls across the recovery scheduler and save-confirmation
// wrappers. A timeout ends the wait, not the underlying network operation.
const outgoingTasks=new Map();
function outgoingTask(kind,invoke){
 const existing=outgoingTasks.get(kind);
 if(existing)return existing;
 const task=Promise.resolve().then(invoke);
 outgoingTasks.set(kind,task);
 const release=()=>{if(outgoingTasks.get(kind)===task)outgoingTasks.delete(kind)};
 task.then(release,release);
 return task;
}
async function flushOutgoing(reason='sync'){
 let recordSyncAttempted=false,walFlushAttempted=false,lastError='';
 try{const store=pendingStoreFn();if(typeof store==='function')store()}catch(e){lastError=sid(e?.message||e)}
 try{
  const sync=normalizedSyncFn();
  if(recordPendingCount()>0&&typeof sync==='function'){
   recordSyncAttempted=true;await timed(outgoingTask('normalized',()=>sync(false)),20000,'Tempo esgotado ao enviar pendências por registro');
  }
 }catch(e){lastError=sid(e?.message||e);console.warn('[HLGB sync '+V+'] pending records',reason,e)}
 try{
  const flush=window.hlgb955FlushSilent;
  if(walPendingCount()>0&&typeof flush==='function'){
   walFlushAttempted=true;await timed(outgoingTask('wal',()=>flush()),20000,'Tempo esgotado ao reenviar diário local');
  }
 }catch(e){lastError=sid(e?.message||e);console.warn('[HLGB sync '+V+'] WAL flush',reason,e)}
 try{const store=pendingStoreFn();if(typeof store==='function')store()}catch(e){}
 return {recordSyncAttempted,walFlushAttempted,lastError,...pendingCounts()};
}
async function fullSync(reason='manual',force=false){
 // An earlier successful run is not evidence of an in-flight run.
 if(busy)return false;
 if(!navigator.onLine||document.visibilityState==='hidden'||!loggedIn())return false;
 if(userEditing()&&!force){clearTimeout(retryTimer);retryTimer=setTimeout(()=>fullSync(reason+'-after-edit',false),1500);return false}
 const now=Date.now();if(!force&&now-lastFull<120000)return lastResult?.ok===true&&pendingConfirmed(pendingCounts());
 busy=true;lastReason=reason;snapshotState();
 try{
   setStatus('☁️ Conferindo alterações pendentes…');
   if(!await ensureSession())throw new Error('Sessão da nuvem indisponível');
   const requestToken=token();
   const needPrime=!ready()||!currentCursor();
   let out=null;
   if(needPrime)out=await primeRecordLayer();
   const flush=await flushOutgoing(reason);
   const remaining=totalPending();
   /* Uma única carga ampla por ciclo. Se o prime inicializou a camada, ele já
      trouxe a nuvem preservando o local. */
   if(!needPrime){
     const load=loadBundleFn();if(typeof load!=='function')throw new Error('Leitura por registro indisponível');
     out=await load({preserveLocal:remaining>0||!pendingCounts().indexedDbVerified,since:null});markReady();saveLocal();
   }
   lastCloudVerify=Date.now();rememberAutomaticVerification(out,requestToken);
   const cursor=resetCursorFromSnapshots();
   restartRealtimeIfNeeded(realtimeState()!=='SUBSCRIBED');
   redrawAfterFullSync();
   lastFull=Date.now();lastIncremental=lastFull;
   const p=pendingCounts();
   lastResult={ok:pendingConfirmed(p),kind:'full',reason,at:new Date().toISOString(),cursor,rows:Array.isArray(out?.rows)?out.rows.length:null,flush,pending:p,realtime:realtimeState(),needPrime};
   pendingStatus(p);
   snapshotState();return lastResult.ok;
 }catch(e){
   lastResult={ok:false,kind:'full',reason,at:new Date().toISOString(),error:sid(e?.message||e),pending:pendingCounts()};
   console.error('[HLGB sync '+V+'] full',reason,e);setStatus('☁️ Alterações protegidas · reconectando','bad');snapshotState();return false;
 }finally{busy=false;resumeScheduledFull();snapshotState()}
}
// A leitura incremental traz uma janela com sobreposição. Linhas retornadas não
// significam mudanças; só uma revisão/estado diferente justifica redesenhar a tela.
function snapshotRevisionIndex(since){
 let snapshots;
 try{snapshots=typeof hlgbRecordSnapshots!=='undefined'?hlgbRecordSnapshots:window.hlgbRecordSnapshots}catch(e){snapshots=null}
 if(!snapshots||typeof snapshots!=='object')return null;
 const out=new Map(),threshold=Date.parse(since||'')||0;
 for(const [module,items] of Object.entries(snapshots)){
  if(!(items instanceof Map))continue;
  for(const [id,row] of items){
   if(!row||Date.parse(row.updated_at||'')<threshold)continue;
   out.set(JSON.stringify([module,String(id)]),[Number(row.revision)||0,String(row.updated_at||''),String(row.deleted_at||'')]);
  }
 }
 return out;
}
function changedRecordRows(rows,before){
 if(!Array.isArray(rows))return [];
 if(!before)return rows; // Conservador se o snapshot ainda não está disponível.
 return rows.filter(row=>{
  if(!row||row.module==null||row.entity_id==null)return false;
  const old=before.get(JSON.stringify([String(row.module),String(row.entity_id)]));
  if(!old)return true;
  return old[0]!== (Number(row.revision)||0)||old[1]!==String(row.updated_at||'')||old[2]!==String(row.deleted_at||'');
 });
}
async function incrementalSync(force=false){
 // Consultar registros remotos mesmo com campo de busca ou modal aberto.
 // O desenho da tela (não a atualização dos dados em memória) aguarda a edição terminar.
 if(busy||!navigator.onLine||document.visibilityState==='hidden'||!loggedIn())return false;
 if(!ready()||!token())return fullSync('incremental-not-ready',true);
 const now=Date.now();if(!force&&now-lastIncremental<MIN_INCREMENTAL_MS)return lastResult?.ok===true&&pendingConfirmed(pendingCounts());
 const hadPending=totalPending()>0;
 /* Realtime é a via principal, mas SUBSCRIBED sozinho não prova que nenhum evento
    foi perdido. A cada dois minutos fazemos uma confirmação curta no banco. */
 if(!force&&!hadPending&&lastResult?.ok===true&&pendingConfirmed(pendingCounts())&&realtimeState()==='SUBSCRIBED'&&now-lastCloudVerify<REALTIME_VERIFY_EVERY_MS){
   skippedRealtime++;lastIncremental=now;lastReason='realtime-skip';snapshotState();return true;
 }
 busy=true;lastReason='incremental';snapshotState();
 try{
   if(!await ensureSession())throw new Error('Sessão indisponível');
   const flush=await flushOutgoing('incremental');
   const remaining=totalPending();
   // Antes, qualquer pendência no Safari causava retorno antecipado "flush-only":
   // isso IMPEDIA o Chrome de receber atualizações enquanto houvesse uma WAL local.
   // A partir de agora a leitura remota continua, mas a aplicação protegerá
   // cada identidade que ainda tiver gravação local não confirmada.
   if(hadPending)flushOnlyRuns++;
   let cursor=currentCursor();
   if(!cursor){busy=false;snapshotState();return fullSync('incremental-no-cursor',true)}
   const t=Date.parse(cursor);const since=Number.isFinite(t)?new Date(Math.max(0,t-OVERLAP_MS)).toISOString():null;
   if(!since){busy=false;snapshotState();return fullSync('incremental-bad-cursor',true)}
   const load=loadBundleFn();if(typeof load!=='function')throw new Error('Leitura por registro indisponível');
   const before=snapshotRevisionIndex(since),requestToken=token();
   const out=await load({preserveLocal:true,since});markReady();saveLocal();
   lastCloudVerify=Date.now();rememberAutomaticVerification(out,requestToken);
   const rows=Array.isArray(out?.rows)?out.rows:[],changes=changedRecordRows(rows,before);
   if(changes.length){
    if(userEditing()){
     // As rotinas existentes de render já preservam modais/foco.
     try{window.hlgbRenderIncomingRecord?.(changes[0].module)}catch(e){}
    }else redrawCurrent();
   }
   restartRealtimeIfNeeded(false);lastIncremental=Date.now();
   const p=pendingCounts();lastResult={ok:pendingConfirmed(p),kind:'incremental',at:new Date().toISOString(),since,rows:rows.length,changedRows:changes.length,changedModules:[...new Set(changes.map(x=>String(x?.module||'')))],flush,pending:p,realtime:realtimeState()};
   pendingStatus(p);
   snapshotState();return lastResult.ok;
 }catch(e){console.warn('[HLGB sync '+V+'] incremental',e);lastResult={ok:false,kind:'incremental',at:new Date().toISOString(),error:sid(e?.message||e),pending:pendingCounts()};snapshotState();return false}
 finally{busy=false;resumeScheduledFull();snapshotState()}
}
function ordersPageCatchup(reason='open'){
 if(['open','visible','focus','pageshow'].includes(reason)&&skipRecentAutomatic())return Promise.resolve(lastResult?.ok===true&&pendingConfirmed(pendingCounts()));
 const now=Date.now();
 if(now-lastOrdersVerify<ORDERS_FULL_VERIFY_MIN_MS)return incrementalSync(true);
 lastOrdersVerify=now;
 return fullSync('orders-'+reason,true);
}
// Um evento de foco não pode cancelar a conferência completa do login/online.
// Aguarda o ciclo em andamento sem lançar outra carga simultânea.
function canUseBootIncremental10004(task,readyState,cursor,online,visible,pending,realtime){
 return task?.reason==='login'&&task.coalesced!==true&&readyState===true&&Number.isFinite(Date.parse(cursor||''))&&online===true&&visible===true&&pending?.indexedDbVerified===true&&pending.records===0&&pending.wal===0&&realtime==='SUBSCRIBED';
}
async function runScheduledFull10004(task){
 const identity=token();
 if(canUseBootIncremental10004(task,ready(),currentCursor(),navigator.onLine,document.visibilityState==='visible',pendingCounts(),realtimeState())&&typeof window.hlgbConsumeBootstrapProof10004==='function'&&window.hlgbConsumeBootstrapProof10004()===true){
  bootIncremental10004++;
  if(await incrementalSync(true))return true;
  // Failure, newly pending data or loss of confirmation must still trigger full recovery.
  if(!identity||token()!==identity||!loggedIn())return false;
  bootFullFallback10004++;
  if(busy){scheduleFull('login-incremental-fallback',0,true);return false}
 }
 return fullSync(task.reason,task.force);
}
function resumeScheduledFull(delay=0){
 if(!scheduledFull||scheduledFullTimer!==null||busy)return;
 scheduledFullTimer=setTimeout(()=>{
  scheduledFullTimer=null;
  if(busy||!scheduledFull)return;
  if(!loggedIn()){scheduledFull=null;return}
  // Uma aba suspensa não confirma a carga. Retoma no próximo foco/online.
  if(!navigator.onLine||document.visibilityState==='hidden')return;
  const task=scheduledFull;scheduledFull=null;
  runScheduledFull10004(task).catch(()=>{});
 },delay);
}
function scheduleFull(reason,delay=80,force=true){
 clearTimeout(retryTimer);retryTimer=null;
 if(scheduledFull){scheduledFullCoalesced++;scheduledFull.force=scheduledFull.force||force;scheduledFull.coalesced=true;if(reason!=='login')scheduledFull.reason=reason}
 else scheduledFull={reason,force:!!force};
 resumeScheduledFull(delay);
}
// Entrada única para recuperações solicitadas por módulos de gravação.
// A aceitação indica somente agendamento, nunca confirmação na nuvem.
function requestRecovery(reason='module',delay=80){
 if(!loggedIn()||!token())return false;
 scheduleFull('recovery-'+sid(reason).slice(0,80),delay,true);
 return true;
}
function scheduleCatchup(reason,delay=180){
 if(scheduledFull){catchupCoveredByFull++;resumeScheduledFull();return}
 clearTimeout(retryTimer);retryTimer=setTimeout(()=>{
  retryTimer=null;
  if(scheduledFull){catchupCoveredByFull++;return}
  lastReason=reason;const p=activePage();if(p==='pedidos')ordersPageCatchup(reason).catch(()=>{});else if(!skipRecentAutomatic())incrementalSync(true).catch(()=>{})
 },delay);
}
function installOrdersOpenCatchup(){
 if(document.documentElement.dataset.hlgbOrdersCatchup9348==='1')return;
 document.documentElement.dataset.hlgbOrdersCatchup9348='1';
 document.addEventListener('click',e=>{
  const t=e.target?.closest?.('[data-page],button,a');if(!t)return;
  const page=sid(t.dataset?.page||t.getAttribute?.('data-target')||'').toLowerCase();
  const text=sid(t.textContent).replace(/\s+/g,' ').trim().toLowerCase();
  if(page!=='pedidos'&&text!=='pedidos')return;
  setTimeout(()=>{if(activePage()==='pedidos')ordersPageCatchup('open').catch(()=>{})},180);
 },true);
}
function stamp(){try{const cur=Number(window.HLGB_RELEASE_VERSION)||0;if(cur<93.48){window.HLGB_RELEASE_VERSION=V;const l=document.querySelector('#appShell .logo small');if(l)l.textContent='v'+V}}catch(e){}}
function installOverrides(){
 window.hlgb942FullCloudRefresh=(reason='manual',force=false)=>fullSync('v9348-'+reason,!!force);
 try{hlgbPullNormalizedCoreChanges=(force=false)=>incrementalSync(!!force)}catch(e){window.hlgbPullNormalizedCoreChanges=(force=false)=>incrementalSync(!!force)}
 window.hlgbSyncRecovery9301={version:V,run:()=>fullSync('manual',true),fullSync,incrementalSync,ordersPageCatchup,flushOutgoing,requestRecovery,status:()=>snapshotState(),quarantine:quarantineHistory,restartRealtime:()=>restartRealtimeIfNeeded(true),pending:pendingCounts};
 window.HLGB_SYNC_RECOVERY_9301=V;window.HLGB_SYNC_AUTHORITY='realtime-primary-cloud-verified-after-confirmation';
}
function boot(){
 installOverrides();installOrdersOpenCatchup();stamp();
 if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>scheduleFull('login',250,true),0);else scheduleFull('boot',900,true);
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')scheduleCatchup('visible',250)},true);
 window.addEventListener('focus',()=>scheduleCatchup('focus',250),true);
 window.addEventListener('online',()=>scheduleFull('online',250,true),true);
 window.addEventListener('pageshow',()=>scheduleCatchup('pageshow',300),true);
 window.addEventListener('hlgb:logout',()=>{verifiedAutoToken='';verifiedAutoAt=0;lastOrdersVerify=0;clearTimeout(retryTimer);retryTimer=null;if(scheduledFullTimer!==null)clearTimeout(scheduledFullTimer);scheduledFullTimer=null;scheduledFull=null});
 incrementalTimer=setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)incrementalSync(false).catch(()=>{})},INCREMENTAL_EVERY_MS);
 fullTimer=setInterval(()=>{if(document.visibilityState==='visible'&&navigator.onLine)fullSync('periodic-watchdog',false).catch(()=>{})},FULL_EVERY_MS);
 maintenanceTimer=setInterval(()=>{installOverrides();installOrdersOpenCatchup();stamp();if(totalPending()>0&&loggedIn()&&navigator.onLine&&!userEditing())incrementalSync(false).catch(()=>{})},MAINTENANCE_EVERY_MS);
 setTimeout(()=>{installOverrides();installOrdersOpenCatchup();stamp();if(loggedIn()&&(!ready()||!currentCursor()))scheduleFull('late-boot',100,true)},1800);
 snapshotState({booted:true});
 console.info('[HLGB] v'+V+' Realtime principal + verificação de nuvem e recuperação de Pedidos ativa');
}
boot();
})();
