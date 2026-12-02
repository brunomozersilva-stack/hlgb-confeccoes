/* HLGB v93.07 — reconciliação imediata após sincronização corte → produção */
(function(){
'use strict';
const V='93.07';
if(window.HLGB_PRODUCTION_CUT_RECONCILE_9307)return;
window.HLGB_PRODUCTION_CUT_RECONCILE_9307=V;
let installs=0,runs=0,lastRun='',lastReason='',settleTimer=null,settleQueued='',skippedNotReady=0,skippedNoWork=0;

function guard(){return window.hlgbSyncGuard9306||null}
function appReady(){
 try{
  if(window.__HLGB_AUTH_READY!==true)return false;
  const app=document.getElementById('appShell'),login=document.getElementById('loginScreen');
  if(!app)return false;
  if(login&&getComputedStyle(login).display!=='none')return false;
  const st=getComputedStyle(app);
  return document.visibilityState!=='hidden'&&st.display!=='none'&&st.visibility!=='hidden'&&st.opacity!=='0'&&app.getClientRects().length>0;
 }catch(e){return false}
}
function needsCutSync(){
 try{
  const d=window.db||{},cuts=Array.isArray(d.cuts)?d.cuts:[],prod=Array.isArray(d.production)?d.production:[];
  return cuts.some(c=>{
   if(String(c?.status||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()!=='finalizado')return false;
   const x=prod.find(p=>String(p?.cutId??'')===String(c?.id??''));
   return !x||(!x.productId&&c?.productId);
  });
 }catch(e){return true}
}
async function reconcile(reason){
 const g=guard();if(!g)return false;
 runs++;lastRun=new Date().toISOString();lastReason=reason||'post-cut-sync';
 try{if(typeof g.repair==='function')await g.repair(reason||'post-cut-sync')}catch(e){console.warn('[HLGB '+V+'] reparo local',e)}
 try{if(typeof g.refreshAuthority==='function')await g.refreshAuthority((reason||'post-cut-sync')+'-cloud')}catch(e){console.warn('[HLGB '+V+'] atualização da autoridade',e)}
 try{if(typeof g.repair==='function')await g.repair((reason||'post-cut-sync')+'-confirmed')}catch(e){console.warn('[HLGB '+V+'] reparo confirmado',e)}
 return true;
}
function settle(reason,delay=140){
 settleQueued=reason||'post-cut-sync';
 clearTimeout(settleTimer);
 settleTimer=setTimeout(()=>{
  settleTimer=null;
  if(!appReady())return;
  const why=settleQueued;settleQueued='';
  reconcile(why).catch(()=>{});
 },Math.max(80,+delay||140));
}
function chainHas9935(fn,marker){
 const seen=new Set(),todo=[fn];
 while(todo.length){const cur=todo.pop();if(typeof cur!=='function'||seen.has(cur))continue;seen.add(cur);
  if(cur[marker]===true)return true;
  for(const k of ['__original','__hlgb9307Original','__hlgb9312Original','__hlgb9313Original','__hlgb9306Original','__hlgb9320Original','__hlgb955Original','__hlgbRecordIntegrityOriginal','__hlgbReliableOriginal','__hlgb9339Original','__originalGradeLink']){try{if(typeof cur[k]==='function')todo.push(cur[k])}catch(_){}}
 }
 return false;
}
function install(){
 const f=window.syncFinalizedCutsToProduction;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9307'))return false;
 const wrapped=function(){
  if(!appReady()){skippedNotReady++;return false}
  if(!needsCutSync()){skippedNoWork++;return false}
  let out;
  try{out=f.apply(this,arguments)}catch(e){settle('cut-sync-error',220);throw e}
  if(out&&typeof out.then==='function'){
   return Promise.resolve(out).then(
    value=>{settle('post-cut-sync');return value},
    err=>{settle('cut-sync-rejected',220);throw err}
   );
  }
  settle('post-cut-sync');
  return out;
 };
 wrapped.__hlgb9307=true;
 wrapped.__hlgb9307Original=f;
 window.syncFinalizedCutsToProduction=wrapped;
 installs++;
 console.info('[HLGB] v'+V+' proteção corte→produção instalada');
 return true;
}
function stamp(){
 try{
  const cur=Number(window.HLGB_RELEASE_VERSION)||0;
  if(cur<93.07){window.HLGB_RELEASE_VERSION=V;const l=document.querySelector('#appShell .logo small');if(l)l.textContent='v'+V}
 }catch(e){}
}
function status(){return {version:V,installs,runs,lastRun,lastReason,wrapped:chainHas9935(window.syncFinalizedCutsToProduction,'__hlgb9307'),appReady:appReady(),needsCutSync:needsCutSync(),skippedNotReady,skippedNoWork,guard:window.hlgbSyncGuard9306?.status?.()||null}}
function boot(){
 install();stamp();
 [250,800,1800,3500].forEach(ms=>setTimeout(install,ms));
 setTimeout(()=>{if(appReady()&&needsCutSync())window.syncFinalizedCutsToProduction?.()},500);
 window.hlgbProductionCutReconcile9307={version:V,status,reconcile,install,appReady,needsCutSync};
}
if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>setTimeout(boot,250),0);else setTimeout(()=>{if(window.__HLGB_AUTH_READY===true)boot()},1200);
})();

/* HLGB v93.13 — salvamento sem tempestade + separação sem espera infinita */
(function(){
'use strict';
const V='93.13';
if(window.hlgbSaveIntegrity9312?.version===V)return;
const sid=v=>String(v??'');
const wait=ms=>new Promise(r=>setTimeout(r,ms));
async function timed(promise,ms,label){let timer;try{return await Promise.race([Promise.resolve(promise),new Promise((_,rej)=>{timer=setTimeout(()=>rej(new Error(label||'Tempo esgotado')),ms)})])}finally{clearTimeout(timer)}}
let confirmTimer=null,confirmBusy=false,confirmAgain=false,lastConfirm='',lastConfirmReason='',lastConfirmError='',confirmRuns=0;
let sepBusy=false,sepRefreshTimer=null,sepTimeouts=0;
let hubRenderTimer=null,hubRenderBusy=false,hubRenderQueued=false,hubRenderRuns=0,hubRenderSkipped=0,lastHubRender=0;
let masterRenderTimer=null,masterRenderBusy=false,masterRenderQueued=false,masterRenderRuns=0,lastMasterRender=0;

function isOnline(){return typeof navigator==='undefined'||navigator.onLine!==false}
function loggedIn(){try{const login=document.getElementById('loginScreen'),app=document.getElementById('appShell');if(!app)return false;if(login&&getComputedStyle(login).display!=='none')return false;return true}catch(e){return true}}
function userEditing(){try{if(document.querySelector('#modal.show'))return true;const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/i.test(a.tagName)&&a.closest?.('#appShell'))}catch(e){return false}}
function token(){try{return sid(typeof cloudAccessToken!=='undefined'?cloudAccessToken:window.cloudAccessToken)}catch(e){return sid(window.cloudAccessToken)}}
function recordReady(){try{return !!(typeof hlgbRecordReady!=='undefined'?hlgbRecordReady:window.hlgbRecordReady)}catch(e){return !!window.hlgbRecordReady}}
function setStatus(text,type=''){try{const f=typeof setCloudStatus==='function'?setCloudStatus:window.setCloudStatus;if(typeof f==='function')f(text,type)}catch(e){}}
function recovery(){return window.hlgbSyncRecovery9301||null}
function pending(){try{return recovery()?.pending?.()||{records:0,wal:0}}catch(e){return {records:0,wal:0}}}
function totalPending(){const p=pending();return (+p.records||0)+(+p.wal||0)}
function recoveryBusy(){try{return !!recovery()?.status?.()?.busy}catch(e){return false}}
async function waitRecoveryIdle(maxMs=6000){const start=Date.now();while(recoveryBusy()&&Date.now()-start<maxMs)await wait(120);return !recoveryBusy()}
async function ensureCloudReady(){
 if(!isOnline())throw new Error('Sem internet para confirmar a alteração.');
 try{const f=typeof cloudEnsureFreshSession==='function'?cloudEnsureFreshSession:window.cloudEnsureFreshSession;if(typeof f==='function')await timed(f(false),12000,'Tempo esgotado ao validar a sessão da nuvem')}catch(e){throw new Error('Sessão da nuvem indisponível. '+sid(e?.message||e))}
 if(!token())throw new Error('Sessão da nuvem indisponível.');
 if(!recordReady()){
  const f=window.hlgbEnsureRecordsOnlineAfterLogin;
  if(typeof f!=='function'||!(await timed(f(),12000,'Tempo esgotado ao preparar a camada multiusuário')))throw new Error('A camada multiusuário ainda não está pronta.');
 }
 if(typeof window.hlgbRecordSaveWithRetry!=='function')throw new Error('Gravação por registro indisponível.');
 return true;
}
async function flushConfirmed(reason='save',force=false){
 if(confirmBusy){confirmAgain=true;return false}
 if(!isOnline()||!loggedIn())return false;
 if(userEditing()&&!force){scheduleConfirmation(reason+'-after-edit',650,false);return false}
 confirmBusy=true;confirmRuns++;lastConfirmReason=reason;lastConfirmError='';
 try{
  try{const f=window.hlgbRecordPendingStore;if(typeof f==='function')f()}catch(e){}
  if(!recordReady()){
   try{const f=window.hlgbEnsureRecordsOnlineAfterLogin;if(typeof f==='function')await timed(f(),12000,'Tempo esgotado ao preparar registros')}catch(e){lastConfirmError=sid(e?.message||e)}
  }
  const rec=recovery();
  if(rec?.flushOutgoing){
   if(recoveryBusy()&&reason!=='separation'){scheduleConfirmation(reason+'-recovery-busy',700,force);return false}
   if(reason==='separation')await waitRecoveryIdle(5000);
   try{const out=await timed(rec.flushOutgoing('v9313-'+reason),30000,'Tempo esgotado ao confirmar alterações');if(out?.lastError)lastConfirmError=sid(out.lastError)}catch(e){lastConfirmError=sid(e?.message||e)}
  }else if(recordReady()&&token()&&typeof window.hlgbNormalizedSyncNow==='function'){
   try{await timed(window.hlgbNormalizedSyncNow(false),20000,'Tempo esgotado ao sincronizar alterações')}catch(e){lastConfirmError=sid(e?.message||e)}
   if(typeof window.hlgb955FlushSilent==='function'){try{await timed(window.hlgb955FlushSilent(),20000,'Tempo esgotado ao reenviar diário local')}catch(e){lastConfirmError=sid(e?.message||e)}}
  }
  lastConfirm=new Date().toISOString();
  // The recovery module already distinguishes a verified empty durable queue.
  // Do not turn a missing/unverified probe into a successful save in this wrapper.
  const p=pending(),n=(+p.records||0)+(+p.wal||0);
  if(p.indexedDbVerified!==true)setStatus('⚠️ Confirmação incompleta · fila local ainda não verificada','warn');
  else if(n>0)setStatus('⚠️ '+n+' alteração(ões) protegida(s), aguardando confirmação','warn');
  else if(lastConfirmError)setStatus('☁️ Alterações protegidas · tentando confirmar novamente','warn');
  else setStatus('✅ Online · alterações confirmadas na nuvem','ok');
  return p.indexedDbVerified===true&&n===0&&!lastConfirmError;
 }finally{
  confirmBusy=false;
  if(confirmAgain){confirmAgain=false;scheduleConfirmation(reason+'-queued',240,force)}
 }
}
function scheduleConfirmation(reason='save',delay=320,force=false){
 clearTimeout(confirmTimer);
 confirmTimer=setTimeout(()=>{confirmTimer=null;flushConfirmed(reason,force).catch(e=>{lastConfirmError=sid(e?.message||e);setStatus('☁️ Alteração protegida · confirmação pendente','warn')})},Math.max(80,+delay||320));
 return true;
}
function chainHas9935(fn,marker){
 const seen=new Set(),todo=[fn];
 while(todo.length){const cur=todo.pop();if(typeof cur!=='function'||seen.has(cur))continue;seen.add(cur);
  if(cur[marker]===true)return true;
  for(const k of ['__original','__hlgb9307Original','__hlgb9312Original','__hlgb9313Original','__hlgb9306Original','__hlgb9320Original','__hlgb955Original','__hlgbRecordIntegrityOriginal','__hlgbReliableOriginal','__hlgb9339Original','__originalGradeLink']){try{if(typeof cur[k]==='function')todo.push(cur[k])}catch(_){}}
 }
 return false;
}
function installPersistGuard(){
 const f=window.persistDb;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9312'))return false;
 const w=function(){const out=f.apply(this,arguments);scheduleConfirmation('persistDb',450,false);return out};
 w.__hlgb9312=true;w.__hlgb9312Original=f;window.persistDb=w;return true;
}
function installPermissionGuard(){
 const f=window.hlgbRecordCanWrite;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9312'))return false;
 const w=function(module){
  const base=!!f.apply(this,arguments);if(base)return true;
  if(module==='separations'){try{if(typeof window.hasAccess==='function'&&window.hasAccess('pedidos'))return true}catch(e){}}
  return false;
 };
 w.__hlgb9312=true;w.__hlgb9312Original=f;window.hlgbRecordCanWrite=w;return true;
}
function refreshSeparationSoon(reason='incoming'){
 clearTimeout(sepRefreshTimer);
 sepRefreshTimer=setTimeout(()=>{
  sepRefreshTimer=null;
  try{
   const page=document.getElementById('pedidos');if(!page?.classList?.contains('active'))return;
   const sel=document.getElementById('separationOrder'),keep=sel?.value||'';
   if(typeof window.fillSeparationOrders==='function')window.fillSeparationOrders();
   const next=document.getElementById('separationOrder');if(next&&keep)next.value=keep;
   if(keep&&typeof window.renderSeparation==='function')window.renderSeparation();
  }catch(e){console.warn('[HLGB '+V+'] refresh separação',reason,e)}
 },100);
}
function installIncomingGuard(){
 const f=window.hlgbRenderIncomingRecord;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9312'))return false;
 const w=function(module){const out=f.apply(this,arguments);if(module==='separations'||module==='orders')refreshSeparationSoon(module);return out};
 w.__hlgb9312=true;w.__hlgb9312Original=f;window.hlgbRenderIncomingRecord=w;return true;
}
function resetSeparationUi(pid){
 try{const b=document.getElementById('sepBtn938_'+sid(pid));if(b){b.disabled=false;if(/salvando/i.test(b.textContent||''))b.textContent='Baixar parcial'}}catch(e){}
}
function installSeparationGuard(){
 const f=window.applySeparationProgress938;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9312'))return false;
 const w=async function(orderId,pid,finish=false){
  if(sepBusy){setStatus('☁️ Separação já está sendo salva…','warn');return false}
  sepBusy=true;
  try{
   try{document.activeElement?.blur?.()}catch(e){}
   await ensureCloudReady();
   setStatus('☁️ Salvando separação na nuvem…');
   let out;
   try{out=await timed(f.apply(this,arguments),35000,'A gravação da separação demorou demais')}catch(e){if(/demorou demais|Tempo esgotado/i.test(sid(e?.message||e)))sepTimeouts++;throw e}
   await flushConfirmed('separation',true);
   refreshSeparationSoon('save');
   const n=totalPending();if(n>0)setStatus('⚠️ Separação protegida · '+n+' alteração(ões) aguardando confirmação','warn');
   return out;
  }catch(e){
   console.error('[HLGB '+V+'] separação não confirmada',e);
   resetSeparationUi(pid);
   scheduleConfirmation('separation-recovery',500,true);
   setStatus('☁️ Separação não confirmada · tentando recuperar','bad');
   alert('Não foi possível confirmar a separação na nuvem. A alteração ficou protegida para nova tentativa.\n\n'+sid(e?.message||e));
   return false;
  }finally{sepBusy=false}
 };
 w.__hlgb9312=true;w.__hlgb9312Original=f;window.applySeparationProgress938=w;return true;
}
function installHubRendererGuard(){
 const f=window.renderHubFinance;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9312'))return false;
 const w=function(){
  const args=arguments,ctx=this,now=Date.now();
  if(hubRenderBusy){hubRenderQueued=true;hubRenderSkipped++;return false}
  if(now-lastHubRender<90){hubRenderQueued=true;hubRenderSkipped++;if(!hubRenderTimer)hubRenderTimer=setTimeout(()=>{hubRenderTimer=null;hubRenderQueued=false;w.apply(ctx,args)},95);return false}
  hubRenderBusy=true;hubRenderRuns++;
  try{return f.apply(ctx,args)}finally{hubRenderBusy=false;lastHubRender=Date.now();if(hubRenderQueued&&!hubRenderTimer){hubRenderQueued=false;hubRenderTimer=setTimeout(()=>{hubRenderTimer=null;w.apply(ctx,args)},95)}}
 };
 w.__hlgb9312=true;w.__hlgb9312Original=f;window.renderHubFinance=w;return true;
}
function installHubMasterGuard(){
 const master=window.hlgbHubMaster9258,f=master?.renderAll;
 if(typeof f!=='function'||chainHas9935(f,'__hlgb9312'))return false;
 const w=function(){
  const args=arguments,ctx=this,now=Date.now();
  if(masterRenderBusy){masterRenderQueued=true;return false}
  if(now-lastMasterRender<90){masterRenderQueued=true;if(!masterRenderTimer)masterRenderTimer=setTimeout(()=>{masterRenderTimer=null;masterRenderQueued=false;w.apply(ctx,args)},95);return false}
  masterRenderBusy=true;masterRenderRuns++;
  try{return f.apply(ctx,args)}finally{masterRenderBusy=false;lastMasterRender=Date.now();if(masterRenderQueued&&!masterRenderTimer){masterRenderQueued=false;masterRenderTimer=setTimeout(()=>{masterRenderTimer=null;w.apply(ctx,args)},95)}}
 };
 w.__hlgb9312=true;w.__hlgb9312Original=f;master.renderAll=w;return true;
}
function stamp(){try{const cur=Number(window.HLGB_RELEASE_VERSION)||0;if(cur<93.13){window.HLGB_RELEASE_VERSION=V;const l=document.querySelector('#appShell .logo small');if(l)l.textContent='v'+V}}catch(e){}}
function status(){return {version:V,persistGuard:chainHas9935(window.persistDb,'__hlgb9312'),separationGuard:chainHas9935(window.applySeparationProgress938,'__hlgb9312'),incomingGuard:chainHas9935(window.hlgbRenderIncomingRecord,'__hlgb9312'),permissionGuard:chainHas9935(window.hlgbRecordCanWrite,'__hlgb9312'),hubRendererGuard:chainHas9935(window.renderHubFinance,'__hlgb9312'),hubMasterGuard:chainHas9935(window.hlgbHubMaster9258?.renderAll,'__hlgb9312'),pending:pending(),confirmBusy,confirmRuns,lastConfirm,lastConfirmReason,lastConfirmError,sepTimeouts,recoveryBusy:recoveryBusy(),hubRenderRuns,hubRenderSkipped,masterRenderRuns}}
function install(){installPersistGuard();installPermissionGuard();installIncomingGuard();installSeparationGuard();installHubMasterGuard();installHubRendererGuard();stamp();return status()}
function boot(){install();setTimeout(install,350);setTimeout(install,1400);window.addEventListener('online',()=>scheduleConfirmation('online',180,true));window.addEventListener('focus',()=>{install();if(totalPending()>0)scheduleConfirmation('focus',220,false)});window.hlgbSaveIntegrity9312={version:V,status,install,flush:()=>flushConfirmed('manual',true),refreshSeparation:refreshSeparationSoon};console.info('[HLGB] v'+V+' salvamento estável ativo — confirmação serializada e separação com timeout')}
if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>setTimeout(boot,250),0);else setTimeout(boot,700);
})();
