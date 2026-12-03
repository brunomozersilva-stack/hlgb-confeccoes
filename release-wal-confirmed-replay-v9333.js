/* HLGB v94.38 — reenvio confirmado do WAL durável, com agendador único.
   Usa hlgbRecordSaveWithRetry e remove do WAL somente após applied:true.
   Quando a ponte v94.33 está ativa, ela é a única autoridade de timer/eventos;
   este módulo mantém apenas a execução de replay para evitar retries duplicados. */
(function(){
'use strict';
const V='94.38', WAL_KEY='hlgb_durable_wal_v1', DB='hlgb_durable_wal', STORE='entries', SAVE_TIMEOUT_MS=22000;
if(window.HLGB_WAL_CONFIRMED_REPLAY_9333)return;
window.HLGB_WAL_CONFIRMED_REPLAY_9333=V;
const delegatedScheduler=!!window.hlgbWalReplayBridge9332;
const state={busy:false,booted:false,runs:0,confirmed:0,failed:0,lastRunAt:'',lastError:'',lastResult:null,currentKey:'',currentSince:'',postReplayFullSyncSuppressed:0,scheduler:delegatedScheduler?'bridge':'standalone',intervalSuppressed:delegatedScheduler,eventsSuppressed:delegatedScheduler};
const sid=v=>String(v??'');
function clone(v){try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}}
function loggedIn(){try{const l=document.getElementById('loginScreen'),a=document.getElementById('appShell');if(!a)return false;if(l&&getComputedStyle(l).display!=='none')return false;return getComputedStyle(a).display!=='none'}catch(e){return false}}
function editing(){try{if(document.querySelector('#modal.show'))return true;const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/i.test(a.tagName)&&a.closest?.('#appShell'))}catch(e){return false}}
function readWal(strict=false){try{
 const raw=localStorage.getItem(WAL_KEY);
 if(raw===null)return {version:1,entries:{}};
 const w=JSON.parse(raw);
 if(!w||typeof w!=='object'||!w.entries||typeof w.entries!=='object'||Array.isArray(w.entries))throw Error('WAL local inválida');
 return w;
}catch(e){if(strict)throw e;return {version:1,entries:{}}}}
function writeWal(w){try{localStorage.setItem(WAL_KEY,JSON.stringify(w));return true}catch(e){state.lastError=sid(e?.message||e);return false}}
function idbPut(entry,key){return new Promise(resolve=>{if(typeof indexedDB==='undefined'){resolve(false);return}let r;try{r=indexedDB.open(DB)}catch(e){resolve(false);return}r.onupgradeneeded=()=>{try{const d=r.result;if(!d.objectStoreNames.contains(STORE))d.createObjectStore(STORE,{keyPath:'key'})}catch(e){}};r.onerror=()=>resolve(false);r.onsuccess=()=>{const d=r.result;try{const tx=d.transaction(STORE,'readwrite'),s=tx.objectStore(STORE),v={...clone(entry),key:key||entry?.key};s.put(v);tx.oncomplete=()=>{d.close();resolve(true)};tx.onerror=tx.onabort=()=>{d.close();resolve(false)}}catch(e){try{d.close()}catch(_){}resolve(false)}}})}
function idbAll(strict=false){return new Promise(resolve=>{const fail=()=>resolve(strict?null:[]);if(typeof indexedDB==='undefined'){fail();return}let r;try{r=indexedDB.open(DB)}catch(e){fail();return}r.onupgradeneeded=()=>{try{r.transaction.abort()}catch(e){};fail()};r.onerror=fail;r.onblocked=fail;r.onsuccess=()=>{const d=r.result;try{if(!d.objectStoreNames.contains(STORE)){d.close();fail();return}const tx=d.transaction(STORE,'readonly'),s=tx.objectStore(STORE),g=s.getAll();g.onsuccess=()=>{const out=Array.isArray(g.result)?g.result:null;try{d.close()}catch(_){}if(out)resolve(out);else fail()};g.onerror=()=>{try{d.close()}catch(_){}fail()};tx.onabort=()=>{try{d.close()}catch(_){}fail()}}catch(e){try{d.close()}catch(_){}fail()}}})}
function newerWal(a,b){const ta=Date.parse(a?.updatedAt||a?.createdAt||'')||0,tb=Date.parse(b?.updatedAt||b?.createdAt||'')||0;return tb>ta?b:a}
async function combinedEntries(){
 const w=readWal(true),out={...(w.entries||{})},rows=await idbAll(true);
 if(!Array.isArray(rows))throw Error('IndexedDB não verificado; WAL preservada');
 for(const e of rows){const key=sid(e?.key);if(!key)throw Error('Operação IndexedDB sem identidade');out[key]=out[key]?newerWal(out[key],e):e}
 return out;
}
/* v94.86: an ACK from a save only authorizes the EXACT operation sent.
   A newer edit with same opId is never deleted in the IndexedDB transaction. */
function exactData(v){
 if(Array.isArray(v))return v.map(exactData);
 if(!v||typeof v!=='object')return v;
 const out={};for(const k of Object.keys(v).sort())out[k]=exactData(v[k]);return out
}
function sameOperation(current,expected,key){
 return !!(current&&expected&&sid(current.key)===sid(key)&&sid(expected.key)===sid(key)&&
  sid(current.module)===sid(expected.module)&&sid(current.id)===sid(expected.id)&&
  sid(current.opId)===sid(expected.opId)&&(current.deleted===true)===(expected.deleted===true)&&
  JSON.stringify(exactData(current.data))===JSON.stringify(exactData(expected.data))&&
  JSON.stringify(exactData(current.baseData??null))===JSON.stringify(exactData(expected.baseData??null))&&sid(current.baseUpdatedAt)===sid(expected.baseUpdatedAt))
}
function idbDeleteIfSame(key,expected){
 return new Promise(resolve=>{
  if(typeof indexedDB==='undefined'){resolve(false);return}
  let req;try{req=indexedDB.open(DB)}catch(_){resolve(false);return}
  req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(_){}resolve(false)};
  req.onerror=()=>resolve(false);
  req.onsuccess=()=>{
   const db=req.result;
   try{
    if(!db.objectStoreNames.contains(STORE)){db.close();resolve(false);return}
    const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),get=store.get(key);
    let removed=false;
    get.onsuccess=()=>{if(sameOperation(get.result,expected,key)){store.delete(key);removed=true}};
    tx.oncomplete=()=>{db.close();resolve(removed)};
    tx.onerror=tx.onabort=()=>{db.close();resolve(false)}
   }catch(_){try{db.close()}catch(_){}resolve(false)}
  }
 })
}
// Replay bookkeeping is diagnostic only. Do not rewrite a queue copy from
// an earlier asynchronous read, even if another edit reused its opId.
async function markAttempt(key,op){
 const rows=await idbAll(true);if(!rows)return null;
 const idb=rows.find(x=>sid(x?.key)===sid(key))||null;
 let local;try{local=readWal(true).entries?.[key]||null}catch(_){return null}
 if(!op?.opId||(!local&&!idb))return null;
 if(local&&!sameOperation(local,op,key)||idb&&!sameOperation(idb,op,key))return null;
 return clone(op);
}
function markFailure(key,expected,err){
 // The existing durable payload stays exactly as it was. Run status carries
 // this attempt's failure; neither localStorage nor IDB is overwritten.
 state.lastError=sid(err?.message||err).slice(0,1200);
 return false;
}
async function confirmRemove(key,expected){
 if(!expected?.opId||!expected?.module||expected.id==null)return false;
 let wal;try{wal=readWal(true)}catch(_){return false}const local=wal?.entries?.[key]||null;
 const rows=await idbAll(true);if(!rows)return false;
 const idb=rows.find(x=>sid(x?.key)===sid(key))||null;
 if(local&&!sameOperation(local,expected,key))return false;
 if(idb&&!sameOperation(idb,expected,key))return false;
 if(!local&&!idb)return false;
 let removed=false;
 if(idb){if(!await idbDeleteIfSame(key,expected))return false;removed=true}
 let fresh;try{fresh=readWal(true)}catch(_){return false}const cur=fresh?.entries?.[key]||null;
 if(cur&&!sameOperation(cur,expected,key))return false;
 if(cur&&sameOperation(cur,expected,key)){
  delete fresh.entries[key];
  if(writeWal(fresh))removed=true;
 }
 return removed;
}
// Timeout does not abort the underlying request. Keep its identity locked
// until the original promise settles; a later cycle must not send it again.
const savesInFlight=new Map();
function saveWithTimeout(save,args,key){
 if(savesInFlight.has(key))return Promise.reject(new Error('Gravação anterior ainda em andamento; WAL preservada'));
 let timer=null;
 const task=Promise.resolve().then(()=>save.apply(window,args));
 savesInFlight.set(key,task);
 const release=()=>{if(savesInFlight.get(key)===task)savesInFlight.delete(key)};
 task.then(release,release);
 return new Promise((resolve,reject)=>{
  timer=setTimeout(()=>reject(new Error('Timeout v94.38 aguardando confirmação de '+key+' após '+SAVE_TIMEOUT_MS+'ms')),SAVE_TIMEOUT_MS);
  task.then(v=>{clearTimeout(timer);resolve(v)},e=>{clearTimeout(timer);reject(e)});
 });
}
async function protectCutReplay(op){
 if(String(op?.module||'')!=='cuts')return '';
 try{
  if(typeof window.cloudRequest!=='function')return 'cut-proof-unavailable';
  const q='hlgb_records?select=module,entity_id,data,deleted_at,revision&module=eq.cuts&entity_id=eq.'+encodeURIComponent(String(op.id))+'&limit=1';
  const rows=await window.cloudRequest(q,{method:'GET'});
  if(!Array.isArray(rows))return 'cut-proof-invalid';
  const remote=rows.find(x=>String(x?.module)==='cuts'&&String(x?.entity_id)===String(op.id));
  if(!remote)return op.deleted===true?'cut-delete-not-proven':'';
  if(remote.deleted_at)return 'cut-deleted-on-server';
  if(remote.data?.hiddenByModelSplitV1===true||remote.data?.status==='Desmembrado por modelo')return 'cut-already-split-by-model';
  if(JSON.stringify(remote.data)!==JSON.stringify(op.data))return 'cut-remote-difference';
  return 'cut-content-already-on-server';
 }catch(_){return 'cut-remote-proof-failed'}
}
async function protectProductionReplay9982(op){
 if(op?.module!=='production'||op.deleted===true||op.data?.stage!=='Aguardando atribuição'||!op.data?.cutProductKey)return '';
 try{
  const api=window.hlgbProductionResidual9448;if(typeof api?.findReplacement9982!=='function')return '';
  return await api.findReplacement9982(op)?'production-replacement-advanced-review':'';
 }catch(_){return 'production-replacement-proof-unavailable'}
}
async function replayOne(key,op){if(savesInFlight.has(key))return {key,ok:false,blocked:true,reason:'previous-save-in-flight'};const cutBlock=await protectCutReplay(op);if(cutBlock)return {key,ok:false,blocked:true,reason:cutBlock};const prodBlock=await protectProductionReplay9982(op);if(prodBlock)return {key,ok:false,blocked:true,reason:prodBlock};const marked=await markAttempt(key,op);if(!marked)return {key,ok:false,reason:'replaced-before-send'};state.currentKey=key;state.currentSince=new Date().toISOString();try{const save=window.hlgbRecordSaveWithRetry;if(typeof save!=='function')throw new Error('hlgbRecordSaveWithRetry indisponível');const out=await saveWithTimeout(save,[marked.module,sid(marked.id),clone(marked.data),marked.deleted===true],key);if(out?.applied===true&&!out.hlgbLogicalDuplicate&&!out.hlgbTombstonePruned&&!out.hlgbStalePendingQuarantined){const removed=await confirmRemove(key,marked);if(!removed){state.failed++;return {key,ok:false,applied:true,reason:'Gravação confirmada, mas operação WAL mudou antes de concluir a limpeza; manter pendência para inspeção'}}state.confirmed++;return {key,ok:true,applied:true,verifiedBy:out?.verifiedBy||''}}const msg=out?.reason||'Nuvem não confirmou applied:true';markFailure(key,marked,msg);state.failed++;return {key,ok:false,reason:msg}}catch(e){markFailure(key,marked,e);state.failed++;return {key,ok:false,reason:sid(e?.message||e)}}finally{state.currentKey='';state.currentSince=''}}
// Multiple different route identities with identical business content are
// ambiguous save attempts, not independent deliveries. Retain every entry.
function duplicateRouteReplayKeys9966(items){
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 const groups=new Map(),blocked=new Set();
 for(const [key,op] of items){
  const d=op?.data;
  if(op?.module!=='routePlans'||op.deleted===true||!d||sid(d.id)!==sid(op.id)||!/^\d{4}-\d{2}-\d{2}$/.test(sid(d.date))||!Array.isArray(d.stops)||!d.stops.length)continue;
  const fingerprint=JSON.stringify(canonical({date:d.date,driver:d.driver||'',status:d.status||'',notes:d.notes||'',stops:d.stops}));
  const group=groups.get(fingerprint)||[];
  group.push({key,id:sid(op.id)});groups.set(fingerprint,group);
 }
 for(const group of groups.values())if(new Set(group.map(x=>x.id)).size>1)for(const x of group)blocked.add(x.key);
 return blocked;
}
// Shared with the legacy transport, which remains the active scheduler's
// fallback. Require the exact queued intent from a fresh two-store read.
async function routeReplayAllowed9966(op){
 if(op?.module!=='routePlans'||op.deleted===true)return false;
 try{
  const entries=await combinedEntries(),key=sid(op.key);
  return !!key&&sameOperation(entries[key],op,key)&&!duplicateRouteReplayKeys9966(Object.entries(entries)).has(key);
 }catch(_){return false}
}
async function run(reason='manual',force=false){if(state.busy||navigator.onLine===false||!loggedIn()||(!force&&editing()))return false;state.busy=true;const results=[];try{const items=Object.entries(await combinedEntries());if(!items.length)return true;state.runs++;state.lastRunAt=new Date().toISOString();state.lastError='';const duplicateRoutes=duplicateRouteReplayKeys9966(items);for(const [key,op] of items){if(duplicateRoutes.has(key)){results.push({key,ok:false,blocked:true,reason:'route-duplicate-intent-review'});continue}if(!op?.module||op?.id==null){results.push({key,ok:false,reason:'entrada-invalida'});continue}results.push(await replayOne(key,op))}const left=await combinedEntries();const remainingKeys=Object.keys(left);
 state.lastResult={reason,at:new Date().toISOString(),results,remaining:remainingKeys.length,remainingKeys:remainingKeys.slice(0,30)};
 state.postReplayFullSyncSuppressed++;return state.lastResult.remaining===0&&results.every(r=>r.ok===true)}catch(e){state.lastError=sid(e?.message||e);return false}finally{state.busy=false;state.currentKey='';state.currentSince=''}}
function stamp(){try{const cur=parseFloat(String(window.HLGB_RELEASE_VERSION||'0'))||0;if(cur<94.38){window.HLGB_RELEASE_VERSION=V;const el=document.querySelector('#appShell .logo small');if(el)el.textContent='v'+V}}catch(e){}}
let intervalId=null;
function bridgeActive(){return !!window.hlgbWalReplayBridge9332}
function boot(){
 if(state.booted)return true;state.booted=true;stamp();
 if(bridgeActive()){
  state.scheduler='bridge';state.intervalSuppressed=true;state.eventsSuppressed=true;
  /* A ponte v94.33 executa recover() no boot e a cada 30s. Não criamos um
     segundo relógio aqui. O método run permanece disponível para o fallback. */
  return true;
 }
 state.scheduler='standalone';state.intervalSuppressed=false;state.eventsSuppressed=false;
 setTimeout(()=>run('boot',true).catch(()=>{}),650);
 intervalId=setInterval(()=>{run('interval',false).catch(()=>{})},30000);return true;
}
function tryBoot(){if(state.booted)return true;if(loggedIn())return boot();return false}
function payrollMonthGuardReady(){return !!window.HLGB_PAYROLL_MONTH_WAL_9334}
window.hlgbWalConfirmedReplay9333={version:V,state,run,boot,tryBoot,routeReplayAllowed9966,pending:()=>Object.keys(readWal().entries||{}).length,timeoutMs:SAVE_TIMEOUT_MS,payrollMonthGuardReady};
if(!delegatedScheduler){
 window.addEventListener('online',()=>{tryBoot();run('online',true).catch(()=>{})});
 window.addEventListener('focus',()=>{tryBoot();run('focus',false).catch(()=>{})});
}
if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>setTimeout(boot,180),0);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>setTimeout(tryBoot,120),{once:true});
[120,700,1800,4000].forEach(ms=>setTimeout(tryBoot,ms));
console.info('[HLGB] v'+V+' replay WAL confirmado · agendador '+(delegatedScheduler?'delegado à ponte':'standalone'));
})();
