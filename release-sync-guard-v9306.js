/* HLGB v93.06 — guarda de convergência contra mutação automática de Produção
   Patch 2026-10-15: evita concorrência de leitura com a autoridade principal de sync.
   Patch 2026-10-23: restauração autenticada pode carregar registros; corte→produção só após autenticação da interface.
   Patch 2026-10-24: mantém a trava de corte ativa durante todo o login, mesmo se outro módulo substituir a função depois do boot inicial. */
(function(){
'use strict';
const V='93.06';
const PATCH='2026-10-24-session-restore-persistent-cut-gate';
const AUTHORITY_MIN_MS=60000;
if(window.HLGB_SYNC_GUARD_9306)return;
window.HLGB_SYNC_GUARD_9306=V;
const PENDING_KEY='hlgb_records_pending_v91';
const WAL_KEY='hlgb_durable_wal_v1';
const LEGACY_KEY='hlgb_core_pending_v1';
const QUAR_KEY='hlgb_sync_quarantine_v9306';
const IDB='hlgb_durable_wal',STORE='entries';
let authority=new Map(),refreshing=false,guarded=0,lastRefresh='',lastRepair='',lastIds=[];
let lastAuthorityAttempt=0,skippedPrimaryBusy=0,skippedThrottle=0;
let earlyGuardInstalls=0,blockedPreAuthLoads=0,blockedPreAuthCutSync=0,lastEarlyGuard='';
let earlyGuardWatchTimer=null,earlyGuardWatchTicks=0,earlyGuardWatchStartedAt='';
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
const sid=v=>String(v??'');
const num=v=>{const n=Number(v);return Number.isFinite(n)?n:0};
function nextOriginal(f){return f?.__original||f?.__hlgb9306Original||f?.__originalGradeLink||f?.__hlgb9313Original||f?.__hlgb9312Original||f?.__hlgb9320Original||f?.__hlgbRecordIntegrityOriginal||f?.__hlgb955Original||f?.__hlgb9339Original||null}
function chainHasMarker(fn,marker){let f=fn,n=0,seen=new Set();while(typeof f==='function'&&n++<64&&!seen.has(f)){seen.add(f);if(f?.[marker])return true;f=nextOriginal(f)}return false}
function read(k,f=null){try{const x=JSON.parse(localStorage.getItem(k)||'null');return x??f}catch(e){return f}}
function write(k,v){try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}}
function dbRef(){try{if(typeof db!=='undefined'&&db)return db}catch(e){}return window.db||null}
function cloudReq(){try{if(typeof cloudRequest==='function')return cloudRequest}catch(e){}return window.cloudRequest}
function localSave(){try{const f=typeof localSaveOnly==='function'?localSaveOnly:window.localSaveOnly;if(typeof f==='function')f()}catch(e){}}
function recId(row,i){try{const f=typeof hlgbRecordId==='function'?hlgbRecordId:window.hlgbRecordId;if(typeof f==='function')return sid(f('production',row,i))}catch(e){}return sid(row?.id??row?.__hlgbId)}
function editing(){if(document.querySelector('#modal.show'))return true;const a=document.activeElement;return !!(a&&/^(INPUT|TEXTAREA|SELECT)$/i.test(a.tagName)&&a.closest?.('#appShell'))}
function authReady(){return window.__HLGB_AUTH_READY===true}
function installEarlyGuard(name,kind){
 const f=window[name];
 if(typeof f!=='function'||chainHasMarker(f,'__hlgb9306EarlyBoot'))return false;
 const w=function(){
  if(!authReady()){
   if(kind==='load')blockedPreAuthLoads++;else blockedPreAuthCutSync++;
   return kind==='load'?Promise.resolve(false):false;
  }
  return f.apply(this,arguments);
 };
 w.__hlgb9306EarlyBoot=true;w.__hlgb9306EarlyKind=kind;w.__original=f;
 window[name]=w;earlyGuardInstalls++;lastEarlyGuard=new Date().toISOString();return true;
}
/* v99.27: share only in-flight record initialization for the same session.
   No cached success, no interception of explicit refresh or writes. */
let bootstrapFlight9927=null;
function bootstrapIdentity9927(){
 try{const user=typeof cloudUser!=='undefined'?cloudUser:window.cloudUser;
  const token=typeof cloudAccessToken!=='undefined'?cloudAccessToken:window.cloudAccessToken;
  const owner=sid(user?.id);return owner&&token?{owner,token}:null;
 }catch(_){return null}
}
function installBootstrapSingleFlight9927(){
 const f=window.hlgbEnsureRecordsOnlineAfterLogin;
 if(typeof f!=='function'||chainHasMarker(f,'__hlgbBootstrapSingleFlight9927'))return false;
 const wrapped=function(){
  const identity=bootstrapIdentity9927();
  if(!identity)return f.apply(this,arguments);
  const active=bootstrapFlight9927;
  if(active&&active.owner===identity.owner&&active.token===identity.token&&active.source===f)return active.promise;
  const flight={...identity,source:f,promise:null};
  const self=this,args=arguments;
  flight.promise=Promise.resolve().then(()=>f.apply(self,args)).finally(()=>{if(bootstrapFlight9927===flight)bootstrapFlight9927=null});
  bootstrapFlight9927=flight;return flight.promise;
 };
 wrapped.__hlgbBootstrapSingleFlight9927=true;wrapped.__original=f;
 window.hlgbEnsureRecordsOnlineAfterLogin=wrapped;return true;
}
/* Coalesce only identical, overlapping pre-interface core loads. A completed
   promise is never cached; different preservation modes and sessions stay separate. */
const coreFlightsBoot=new Map();
let coreProof10004=null,coreProofGeneration10004=0;
function consumeBootstrapProof10004(){
 const proof=coreProof10004;coreProof10004=null;const now=Date.now(),identity=bootstrapIdentity9927();
 return !!(proof&&identity&&proof.owner===identity.owner&&proof.token===identity.token&&now>=proof.at&&now-proof.at<15000&&coreFlightsBoot.size===0&&authReady());
}
window.hlgbConsumeBootstrapProof10004=consumeBootstrapProof10004;
window.addEventListener?.('hlgb:logout',()=>{coreProof10004=null;coreProofGeneration10004++});
const coreBootStats={joined:0,started:0};
function installCoreBootstrapSingleFlight(){
 const f=window.hlgbLoadNormalizedCore;
 if(typeof f!=='function'||chainHasMarker(f,'__hlgbCoreBootstrapSingleFlight'))return false;
 const wrapped=function(opts){
  const identity=bootstrapIdentity9927();
  if(authReady()||!identity||arguments.length>1||opts===null||opts!==undefined&&(typeof opts!=='object'||Array.isArray(opts)||Object.getPrototypeOf(opts)!==Object.prototype||Object.keys(opts).some(k=>k!=='preserveLocal')||Object.getOwnPropertyDescriptor(opts,'preserveLocal')?.get)){coreProof10004=null;coreProofGeneration10004++;return f.apply(this,arguments)}
  const mode=!!opts?.preserveLocal,key=mode?'preserve':'replace';
  const active=coreFlightsBoot.get(key);
  if(active&&active.owner===identity.owner&&active.token===identity.token&&active.source===f){coreBootStats.joined++;return active.promise}
  const flight={...identity,source:f,promise:null},self=this,args=arguments;
  const generation=++coreProofGeneration10004;coreProof10004=null;
  coreBootStats.started++;
  // Call the existing authority without changing its load/merge options.
  flight.promise=Promise.resolve().then(()=>f.apply(self,args)).then(ok=>{
   const now=bootstrapIdentity9927();if(ok===true&&generation===coreProofGeneration10004&&now?.owner===identity.owner&&now?.token===identity.token&&coreFlightsBoot.size===1&&coreFlightsBoot.get(key)===flight)coreProof10004={...identity,at:Date.now()};return ok;
  }).finally(()=>{if(coreFlightsBoot.get(key)===flight)coreFlightsBoot.delete(key)});
  coreFlightsBoot.set(key,flight);return flight.promise;
 };
 wrapped.__hlgbCoreBootstrapSingleFlight=true;wrapped.__original=f;
 window.hlgbLoadNormalizedCore=wrapped;return true;
}
function installEarlyBootGuards(){
 /* Leituras de registros são permitidas durante cloudRestoreStoredAuth -> cloudRefreshSession -> cloudLoad.
    __HLGB_AUTH_READY só é marcado depois que esses dados foram carregados e a interface pode ser exibida.
    Portanto, bloquear hlgbLoadNormalizedCore/hlgbRecordLoadBundle aqui quebraria a restauração e o login manual. */
 installEarlyGuard('syncFinalizedCutsToProduction','cut-sync');
 installBootstrapSingleFlight9927();
 installCoreBootstrapSingleFlight();
 return true;
}
function maintainEarlyBootGuard(){
 earlyGuardWatchTicks++;
 installEarlyBootGuards();
 if(authReady()||earlyGuardWatchTicks>=160){
  if(earlyGuardWatchTimer){clearInterval(earlyGuardWatchTimer);earlyGuardWatchTimer=null}
 }
 return true;
}
function startEarlyBootGuardWatch(){
 if(authReady()||earlyGuardWatchTimer)return false;
 earlyGuardWatchTicks=0;earlyGuardWatchStartedAt=new Date().toISOString();
 earlyGuardWatchTimer=setInterval(maintainEarlyBootGuard,250);
 return true;
}
function primarySyncBusy(){
 try{
  const api=window.hlgbSyncRecovery9301;
  if(!api||typeof api.status!=='function')return false;
  return !!api.status()?.busy;
 }catch(e){return false}
}
function linked(d){return !!(d&&(d.cutQuantityLinkedV9246===true||d.cutEffectiveQtyV9246===true||d.cutEffectiveQtyV9240===true||String(d.cutQuantityLinkedV9246).toLowerCase()==='true'||String(d.cutEffectiveQtyV9246).toLowerCase()==='true'||String(d.cutEffectiveQtyV9240).toLowerCase()==='true'))}
function explicitZero(d){return !!(d&&['true','1','yes'].includes(String(d.__hlgb_allow_planned_zero??'').toLowerCase()))}
function suspicious(id,d){const g=authority.get(sid(id));return !!(g&&g.data&&num(g.data.planned)>0&&num(d?.planned)===0&&linked(d)&&!explicitZero(d))}
function archive(kind,payload,reason){if(payload==null)return;let a=read(QUAR_KEY,[]);if(!Array.isArray(a))a=[];a.push({at:new Date().toISOString(),kind,reason,payload:clone(payload)});if(a.length>20)a=a.slice(-20);write(QUAR_KEY,a)}
function purgePending(ids,reason){
 const set=new Set([...ids].map(sid));let n=0;
 const p=read(PENDING_KEY,null);if(p?.modules&&Array.isArray(p.modules.production)){
   const removed=p.modules.production.filter(x=>set.has(sid(x?.id))&&suspicious(x?.id,x?.data));
   if(removed.length){archive('normalized-production',removed,reason);p.modules.production=p.modules.production.filter(x=>!removed.includes(x));n+=removed.length;if(!p.modules.production.length)delete p.modules.production;const any=Object.values(p.modules).some(x=>Array.isArray(x)&&x.length);try{if(any)localStorage.setItem(PENDING_KEY,JSON.stringify(p));else localStorage.removeItem(PENDING_KEY)}catch(e){}}
 }
 const w=read(WAL_KEY,null);if(w?.entries&&typeof w.entries==='object'){
   const removed={};for(const [k,e] of Object.entries(w.entries))if(set.has(sid(e?.id))&&e?.module==='production'&&suspicious(e.id,e.data)){removed[k]=e;delete w.entries[k];n++}
   if(Object.keys(removed).length){archive('wal-production',removed,reason);try{if(Object.keys(w.entries).length)localStorage.setItem(WAL_KEY,JSON.stringify(w));else localStorage.removeItem(WAL_KEY)}catch(e){}}
 }
 const c=read(LEGACY_KEY,null);if(c&&typeof c==='object'){
   let changed=false,removed=[];
   if(c.modules&&Array.isArray(c.modules.production)){const before=c.modules.production;c.modules.production=before.filter(x=>{const hit=set.has(sid(x?.id))&&suspicious(x?.id,x?.data||x);if(hit)removed.push(x);return !hit});if(c.modules.production.length!==before.length){changed=true;if(!c.modules.production.length)delete c.modules.production}}
   if(c.entries&&typeof c.entries==='object'){for(const [k,e] of Object.entries(c.entries))if((k.startsWith('production|')||e?.module==='production')&&set.has(sid(e?.id??k.split('|')[1]))&&suspicious(e?.id??k.split('|')[1],e?.data||e)){removed.push(e);delete c.entries[k];changed=true}}
   if(changed){archive('legacy-core-production',removed,reason);try{localStorage.setItem(LEGACY_KEY,JSON.stringify(c))}catch(e){}n+=removed.length}
 }
 return n;
}
function purgeIdb(ids,reason){
 if(!('indexedDB' in window)||!ids.size)return Promise.resolve(0);const set=new Set([...ids].map(sid));
 return new Promise(resolve=>{let req;try{req=indexedDB.open(IDB)}catch(e){resolve(0);return}req.onerror=()=>resolve(0);req.onupgradeneeded=()=>{};req.onsuccess=()=>{const x=req.result;if(!x.objectStoreNames.contains(STORE)){x.close();resolve(0);return}let tx;try{tx=x.transaction(STORE,'readwrite')}catch(e){x.close();resolve(0);return}const st=tx.objectStore(STORE),removed=[];const cur=st.openCursor();cur.onsuccess=()=>{const c=cur.result;if(!c)return;const e=c.value;if(e?.module==='production'&&set.has(sid(e.id))&&suspicious(e.id,e.data)){removed.push(clone(e));try{c.delete()}catch(_){}}c.continue()};tx.oncomplete=()=>{if(removed.length)archive('indexeddb-production',removed,reason);x.close();resolve(removed.length)};tx.onerror=()=>{x.close();resolve(removed.length)}}});
}
async function repair(reason='guard'){
 if(!authority.size)return 0;const d=dbRef();if(!d||!Array.isArray(d.production))return 0;const ids=new Set();let changed=0;
 for(let i=0;i<d.production.length;i++){const row=d.production[i],id=recId(row,i);if(suspicious(id,row)){const good=authority.get(id);d.production[i]=clone(good.data);ids.add(id);changed++}}
 if(ids.size){guarded+=changed;lastRepair=new Date().toISOString();lastIds=[...ids];purgePending(ids,reason);await purgeIdb(ids,reason);localSave();try{if(document.querySelector('#producao.page.active')&&typeof window.renderProduction==='function')window.renderProduction()}catch(e){};try{if(document.querySelector('#capacidadeProducao.page.active')&&typeof window.renderCapacityPlanning==='function')window.renderCapacityPlanning()}catch(e){}}
 return changed;
}
async function refreshAuthority(reason='periodic',force=false){
 if(refreshing||!navigator.onLine||editing())return false;
 if(primarySyncBusy()){skippedPrimaryBusy++;return false}
 const now=Date.now();
 if(!force&&lastAuthorityAttempt&&now-lastAuthorityAttempt<AUTHORITY_MIN_MS){skippedThrottle++;return false}
 const f=cloudReq();if(typeof f!=='function')return false;
 refreshing=true;lastAuthorityAttempt=now;
 try{const rows=await f('hlgb_records?select=entity_id,data,revision,updated_at,deleted_at,updated_by&module=eq.production&deleted_at=is.null&limit=1000',{method:'GET'});if(!Array.isArray(rows))return false;const next=new Map();for(const r of rows){if(!r||r.entity_id==null||!r.data||typeof r.data!=='object')continue;next.set(sid(r.entity_id),{data:clone(r.data),revision:num(r.revision)||1,updated_at:r.updated_at||'',deleted_at:r.deleted_at||null,updated_by:r.updated_by||null})}if(next.size){authority=next;lastRefresh=new Date().toISOString();await repair('authority-'+reason);return true}return false}catch(e){console.warn('[HLGB sync guard '+V+'] autoridade',e);return false}finally{refreshing=false}}
function faux(id){const g=authority.get(sid(id));return g?{applied:true,hlgbNoop:true,data:clone(g.data),revision:g.revision,updated_at:g.updated_at,deleted_at:g.deleted_at,updated_by:g.updated_by}:null}
function installSaveGuard(){
 const f=window.hlgbRecordSaveWithRetry;if(typeof f==='function'&&!chainHasMarker(f,'__hlgb9306')){const had955=chainHasMarker(f,'__hlgb955Wrapped');const w=async function(m,id,data,deleted=false){if(!deleted&&m==='production'&&suspicious(id,data)){await repair('save-block');return faux(id)}const out=await f.apply(this,arguments);if(m==='production'&&out?.applied===true&&out?.data&&num(out.data.planned)>0){authority.set(sid(id),{data:clone(out.data),revision:num(out.revision)||1,updated_at:out.updated_at||'',deleted_at:out.deleted_at||null,updated_by:out.updated_by||null})}return out};w.__hlgb9306=true;w.__hlgb9306Original=f;w.__original=f;if(had955)w.__hlgb955Wrapped=true;window.hlgbRecordSaveWithRetry=w}
 const r=window.hlgb955ReliableSave;if(typeof r==='function'&&!chainHasMarker(r,'__hlgb9306')){const w=async function(m,id,data,deleted=false){if(!deleted&&m==='production'&&suspicious(id,data)){await repair('reliable-save-block');return faux(id)}return r.apply(this,arguments)};w.__hlgb9306=true;w.__hlgb9306Original=r;w.__original=r;window.hlgb955ReliableSave=w}
}
function status(){
 const cutViewBlocked=Number(window.__HLGB_PREAUTH_CUT_BLOCKED_9397||0);
 return {version:V,patch:PATCH,authority:authority.size,guarded,lastRefresh,lastRepair,lastIds,online:navigator.onLine,earlyBoot:{installs:earlyGuardInstalls,blockedPreAuthLoads,blockedPreAuthCutSync:cutViewBlocked+blockedPreAuthCutSync,lastInstall:lastEarlyGuard,loadCoreGuarded:false,coreSingleFlight:chainHasMarker(window.hlgbLoadNormalizedCore,'__hlgbCoreBootstrapSingleFlight'),coreSingleFlightStats:{...coreBootStats},loadBundleGuarded:false,cutSyncGuarded:chainHasMarker(window.syncFinalizedCutsToProduction,'__hlgb9306EarlyBoot'),sessionRestoreLoadsAllowed:true,watchActive:!!earlyGuardWatchTimer,watchTicks:earlyGuardWatchTicks,watchStartedAt:earlyGuardWatchStartedAt},cloudPolicy:{authorityMinMs:AUTHORITY_MIN_MS,lastAuthorityAttempt,skippedPrimaryBusy,skippedThrottle,refreshing}}
}
function scheduleAuthority(reason,delay=2500,force=false){setTimeout(()=>refreshAuthority(reason,force).catch(()=>{}),delay)}
async function boot(){
 installEarlyBootGuards();
 installSaveGuard();
 await repair('boot');
 scheduleAuthority('boot',3500,true);
 let fast=0;const iv=setInterval(async()=>{installSaveGuard();await repair('settle');if(++fast>=40)clearInterval(iv)},300);
 setInterval(()=>{installSaveGuard();repair('watch').catch(()=>{})},1800);
 setInterval(()=>refreshAuthority('periodic',false).catch(()=>{}),AUTHORITY_MIN_MS);
 window.addEventListener('focus',()=>scheduleAuthority('focus',2500,false));
 window.addEventListener('online',()=>scheduleAuthority('online',3000,false));
 document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')scheduleAuthority('visible',2500,false)});
 try{const n=Number(window.HLGB_RELEASE_VERSION)||0;if(n<93.06){window.HLGB_RELEASE_VERSION=V;const l=document.querySelector('#appShell .logo small');if(l)l.textContent='v'+V}}catch(e){}
 window.hlgbSyncGuard9306={version:V,patch:PATCH,status,refreshAuthority,repair,installEarlyBootGuards,startEarlyBootGuardWatch};
 console.info('[HLGB] v'+V+' guarda de convergência ativa · '+PATCH);
}
installEarlyBootGuards();
[25,75,150,300,600,1000,1800,3000].forEach(ms=>setTimeout(installEarlyBootGuards,ms));
startEarlyBootGuardWatch();
if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>setTimeout(boot,250),0);else setTimeout(boot,900);
})();