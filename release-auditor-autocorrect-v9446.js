/* HLGB v94.46 — Auditor Autocorretor com confiança global separada da evidência por registro.
   Preserva toda a cadeia v94.44 e mantém a trava B >= 0,60 para a receita.
   Divergências específicas de um registro continuam registradas, mas não derrubam
   a confiança da receita inteira nem impedem a terceira rodada de outros registros. */
(function(){
'use strict';
const V='94.46',BASE_V='94.44',BASE_SRC='./release-auditor-autocorrect-v9444.js';
const CARD_ID='hlgbAuditorAutoCorrect9446Card';
const LEARNING_KEY='hlgb_auditor_repair_learning_v9441';
if(window.HLGB_AUDITOR_AUTOCORRECT_9446===V)return;
window.HLGB_AUDITOR_AUTOCORRECT_9446=V;
const state={version:V,running:false,runs:0,preparations:0,baseLoads:0,isolations:0,seeded:0,lastAt:'',lastError:'',lastPreparation:null,lastIsolation:null,lastSummary:null};
const sid=v=>String(v??'');
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
const readJson=(k,f)=>{try{const x=JSON.parse(localStorage.getItem(k)||'null');return x??f}catch(e){return f}};
function storageError9915(e){const name=sid(e?.name||'');return name==='QuotaExceededError'||name==='NS_ERROR_DOM_QUOTA_REACHED'?'quota-exceeded':name==='SecurityError'?'storage-denied':name==='SyntaxError'?'invalid-json':'storage-unavailable'}
function readLearning9915(){try{const raw=localStorage.getItem(LEARNING_KEY),all=raw===null?{}:JSON.parse(raw);if(!all||typeof all!=='object'||Array.isArray(all))return {ok:false,error:'invalid-learning-shape'};return {ok:true,raw,all}}catch(e){return {ok:false,error:storageError9915(e)}}}
function saveLearning9915(snapshot,all){try{if(localStorage.getItem(LEARNING_KEY)!==snapshot.raw)return {ok:false,error:'concurrent-learning-change'};const text=JSON.stringify(all);localStorage.setItem(LEARNING_KEY,text);return localStorage.getItem(LEARNING_KEY)===text?{ok:true}:{ok:false,error:'readback-mismatch'}}catch(e){return {ok:false,error:storageError9915(e)}}}
const REPORT_CACHE_KEYS9917=['hlgb_auditor_autocorrect_latest_report_v9448','hlgb_auditor_autocorrect_latest_report_v9447','hlgb_auditor_autocorrect_latest_report_v9441'];
const archiveName9917='hlgb_auditor_report_archive_v9917',archiveStore9917='reports';
function storageArchive9917(mode,value){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined'){reject(Error('Arquivo técnico indisponível'));return}
  let db=null,done=false;const timer=setTimeout(()=>finish(false,Error('Tempo excedido no arquivo técnico')),5000);
  function finish(ok,v){if(done)return;done=true;clearTimeout(timer);try{db?.close()}catch(_){}ok?resolve(v):reject(v)}
  try{const open=indexedDB.open(archiveName9917,1);open.onupgradeneeded=()=>{if(!open.result.objectStoreNames.contains(archiveStore9917))open.result.createObjectStore(archiveStore9917,{autoIncrement:true})};open.onerror=()=>finish(false,Error('Não foi possível abrir arquivo técnico'));open.onblocked=()=>finish(false,Error('Arquivo técnico bloqueado'));
   open.onsuccess=()=>{db=open.result;if(done){db.close();return}try{const tx=db.transaction(archiveStore9917,mode==='add'?'readwrite':'readonly'),store=tx.objectStore(archiveStore9917),req=mode==='add'?store.add(value):mode==='get'?store.get(value):store.getAll();let result;req.onsuccess=()=>{result=req.result};tx.oncomplete=()=>finish(true,result);tx.onabort=tx.onerror=()=>finish(false,Error('Arquivo técnico não confirmado'))}catch(e){finish(false,e)}};
  }catch(e){finish(false,e)}
 });
}
let archiveFlight9917=null;
const archiveActor9917=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??(typeof currentUser==='function'?currentUser()?.id:''))}catch(_){return ''}};
async function archiveReportCaches9917(){
 if(!authReady())return {state:'not-authenticated',moved:0,characters:0};
 if(archiveFlight9917)return archiveFlight9917;
 const actor=archiveActor9917();
 archiveFlight9917=(async()=>{let moved=0,characters=0;
  try{
   if(!actor||typeof navigator==='undefined'||!navigator.locks?.request)return {state:'session-lock-unavailable',moved,characters};
   return await navigator.locks.request('hlgb-auditor-report-archive-v9917',{ifAvailable:true},async lock=>{
    if(!lock)return {state:'busy',moved,characters};
    for(const key of REPORT_CACHE_KEYS9917){
     if(!authReady()||archiveActor9917()!==actor)break;
     const raw=localStorage.getItem(key);if(!raw)continue;let report;try{report=JSON.parse(raw)}catch(_){continue}
     if(report?.kind!=='hlgb_autocorrect_report'||typeof report.run?.runId!=='string')continue;
     const entry={key,raw,actor,archivedAt:new Date().toISOString()};const id=await storageArchive9917('add',entry),proof=await storageArchive9917('get',id);
     if(proof?.raw!==raw||proof?.key!==key||proof?.actor!==actor)continue;
     if(!authReady()||archiveActor9917()!==actor||localStorage.getItem(key)!==raw)continue;
     localStorage.removeItem(key);if(localStorage.getItem(key)===null){moved++;characters+=raw.length}
    }
    return {state:moved?'archived':'nothing-moved',moved,characters};
   });
  }catch(_){return {state:'archive-unavailable',moved,characters}}
 })().finally(()=>{archiveFlight9917=null});
 return archiveFlight9917;
}
async function archivedReports9917(){const actor=archiveActor9917();if(!authReady()||!actor)return [];const rows=await storageArchive9917('list');if(!authReady()||archiveActor9917()!==actor)return [];return rows.filter(x=>x.actor===actor&&REPORT_CACHE_KEYS9917.includes(x.key));}
const nowIso=()=>new Date().toISOString();
function authReady(){return window.__HLGB_AUTH_READY===true}
function stamp(){try{if((parseFloat(sid(window.HLGB_RELEASE_VERSION))||0)<94.46)window.HLGB_RELEASE_VERSION=V;const el=document.querySelector?.('#appShell .logo small');if(el&&(parseFloat(sid(el.textContent).replace(/^v/i,''))||0)<94.46)el.textContent='v'+V}catch(e){}}
function learningStore(){const x=readJson(LEARNING_KEY,{});return x&&typeof x==='object'&&!Array.isArray(x)?x:{}}
function baseReady(){return window.HLGB_AUDITOR_AUTOCORRECT_9444===BASE_V&&typeof window.hlgbAuditorAutoCorrect9444?.run==='function'}
function loadScript(){
 if(baseReady())return Promise.resolve(true);
 let s=document.querySelector('script[data-hlgb-auditor-autocorrect-9444-for-9446]');
 if(s?.__hlgbPromise)return s.__hlgbPromise;
 if(!s){s=document.createElement('script');s.src=BASE_SRC+'?fresh='+Date.now();s.async=false;s.setAttribute('data-hlgb-auditor-autocorrect-9444-for-9446','1');(document.head||document.documentElement).appendChild(s);state.baseLoads++}
 const p=new Promise(resolve=>{if(baseReady())return resolve(true);let done=false;const finish=()=>{if(done)return;done=true;resolve(baseReady())};s.addEventListener('load',finish,{once:true});s.addEventListener('error',()=>{try{s.remove()}catch(_){}finish()},{once:true});setTimeout(finish,12000)});s.__hlgbPromise=p;return p;
}
async function ensureBase(){return baseReady()?true:loadScript()}
function recordKey(id){return 'production-reconcile|production|'+sid(id)}
function isProductionRecordRow(key,row){return key.startsWith('production-reconcile|production|')||sid(row?.fingerprint).startsWith('production|')}
async function isolateProductionRecordLearning(reason='v9446'){
 const changes=[],seeded=[];let dirty=false;
 let candidates=[];
 try{const x=await window.hlgbProductionReconcile9439?.candidates?.();if(Array.isArray(x))candidates=x}catch(e){state.lastError=sid(e?.message||e)}
 // Read after asynchronous candidate discovery; never overwrite an unreadable store.
 const snapshot=readLearning9915();if(!snapshot.ok){const out={version:V,reason,saved:false,changed:false,storageError:snapshot.error,changes:[],seeded:[],recordRows:null,at:nowIso()};state.lastIsolation=clone(out);return out}
 const all=snapshot.all;
 for(const [key,raw] of Object.entries(all)){
  if(!raw||typeof raw!=='object'||!isProductionRecordRow(key,raw))continue;
  if(sid(raw.recipeId)==='production-reconcile-record'&&sid(raw.parentRecipeId)==='production-reconcile'&&sid(raw.scope)==='record')continue;
  const row={...raw,recipeId:'production-reconcile-record',parentRecipeId:'production-reconcile',scope:'record',isolatedBy:'94.46-record-learning-scope',isolatedAt:nowIso()};
  all[key]=row;dirty=true;changes.push({key,confidence:Number(raw.confidence)||0,failures:+raw.failures||0,fromRecipeId:sid(raw.recipeId),toRecipeId:row.recipeId});
 }
 for(const c of candidates){
  const id=sid(c?.id);if(!id)continue;const key=recordKey(id),existing=all[key];
  if(existing){
   if(sid(existing.recipeId)!=='production-reconcile-record'||sid(existing.scope)!=='record'){
    all[key]={...existing,recipeId:'production-reconcile-record',parentRecipeId:'production-reconcile',scope:'record',isolatedBy:'94.46-record-learning-scope',isolatedAt:nowIso()};dirty=true;changes.push({key,confidence:Number(existing.confidence)||0,failures:+existing.failures||0,fromRecipeId:sid(existing.recipeId),toRecipeId:'production-reconcile-record'});
   }
   continue;
  }
  const at=nowIso();all[key]={recipeId:'production-reconcile-record',parentRecipeId:'production-reconcile',fingerprint:'production|'+id,scope:'record',level:'B',observations:0,attempts:0,verifiedSuccesses:0,failures:0,recurrences:0,confidence:0.85,firstSeenAt:at,firstSeenVersion:V,lastSeenAt:at,lastSeenVersion:V,proofType:'',seededBy:'94.46-record-learning-scope'};dirty=true;seeded.push({key,id,confidence:0.85});
 }
 let storage=dirty?saveLearning9915(snapshot,all):{ok:true};let archive=null;
 if(!storage.ok&&storage.error==='quota-exceeded'){const actor=archiveActor9917();archive=await archiveReportCaches9917();if(archive.moved>0&&authReady()&&actor&&archiveActor9917()===actor)storage=saveLearning9915(snapshot,all)}const saved=storage.ok;
 if(saved){state.isolations+=changes.length;state.seeded+=seeded.length}
 const general=all['production-reconcile|general'];
 const out={version:V,reason,changed:saved&&dirty,saved,storageError:storage.error||null,archiveRecovery:archive,storageCapacity9922:{existingCharacters:snapshot.raw?.length||0,proposedCharacters:JSON.stringify(all).length,existingRows:Object.keys(all).length-seeded.length,newRows:seeded.length,reportCacheCount:REPORT_CACHE_KEYS9917.length},changes,seeded,general:general?{recipeId:sid(general.recipeId),confidence:Number(general.confidence)||0,failures:+general.failures||0,attempts:+general.attempts||0}:null,recordRows:Object.entries(all).filter(([k,r])=>isProductionRecordRow(k,r)).length,at:nowIso()};state.lastIsolation=clone(out);return out;
}
async function prepare(reason='auditor-v9446'){
 state.preparations++;
 if(!authReady()){const out={ok:false,ready:false,reason,error:'Autenticação ainda não está pronta',missing:['auth']};state.lastPreparation=out;return out}
 if(!(await ensureBase())){const out={ok:false,ready:false,reason,error:'Autocorretor v94.44 indisponível',missing:['autocorrect-9444']};state.lastPreparation=out;return out}
 let basePrep=null;try{basePrep=await window.hlgbAuditorAutoCorrect9444.prepare(reason)}catch(e){basePrep={ok:false,ready:false,error:sid(e?.message||e)}}
 const isolation=await isolateProductionRecordLearning(reason+'-prepare');
 const out={...(basePrep||{}),ok:basePrep?.ok!==false&&isolation.saved!==false,ready:basePrep?.ready!==false&&isolation.saved!==false,reason,baseAutocorrect:{ready:true,version:BASE_V},recordLearningIsolation:clone(isolation),at:nowIso(),authReady:true};state.lastPreparation=clone(out);return out;
}
function upgrade(raw,prep,preIsolation,postIsolation){
 const x=clone(raw||{});x.version=V;x.runtimeVersion=V;x.dependencyPreparation=clone(prep);x.recordLearningIsolation={beforeRun:clone(preIsolation),afterRun:clone(postIsolation)};
 if(x.report&&typeof x.report==='object'){
  x.report.version=V;x.report.generatedWithAppVersion=V;x.report.appVersion=V;x.report.dependencyPreparation=clone(prep);x.report.recordLearningIsolation=clone(x.recordLearningIsolation);x.report.learning=clone(learningStore());
  if(x.report.run){x.report.run.version=V;x.report.run.recordLearningIsolation=clone(x.recordLearningIsolation)}
 }
 return x;
}
function failure(prep,detail){return {version:V,runId:'autocorrect-9446-blocked-'+Date.now(),at:nowIso(),silent:true,nonNavigating:true,passes:0,stopReason:'Execução não iniciada: preparação v94.46 incompleta',fixed:0,corrected:[],stillFailing:[],blocked:[],unverified:[{detail:detail||'Não foi possível preparar o Auditor v94.46.'}],rounds:[],dependencyPreparation:clone(prep||null)}}
const esc=v=>sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
function render(summary){
 const host=document.getElementById('hlgbAuditorResult');if(!host||!summary)return false;let c=document.getElementById(CARD_ID);if(!c){c=document.createElement('div');c.id=CARD_ID;c.className='panel';host.prepend(c)}
 const iso=summary.recordLearningIsolation?.afterRun||summary.recordLearningIsolation||summary.dependencyPreparation?.recordLearningIsolation||{};
 c.innerHTML='<b>🧠 Auditor Autocorretor v94.46</b><div>'+esc(summary.passes||0)+' rodada(s) · '+esc(summary.stopReason||'')+'</div><div class="sub">Confiança global da receita separada da evidência por registro · '+esc(iso.recordRows||0)+' registro(s) isolado(s).</div><div>Corrigido e validado: '+esc(summary.corrected?.length||0)+' · Ainda com falha: '+esc(summary.stillFailing?.length||0)+' · Decisão humana: '+esc(summary.blocked?.length||0)+' · Não verificado: '+esc(summary.unverified?.length||0)+'</div>';return true;
}
async function run(opts={}){
 if(state.running||!authReady())return false;state.running=true;state.runs++;state.lastAt=nowIso();state.lastError='';stamp();
 try{
  const prep=await prepare(opts.reason||'auditor-run-v9446');if(!prep.ok){const out=failure(prep,prep.error);state.lastSummary=clone(out);if(opts.render!==false)render(out);return out}
  const preIsolation=await isolateProductionRecordLearning((opts.reason||'v9446')+'-before-run');if(!preIsolation.saved){const out=failure({...prep,ok:false,ready:false,recordLearningIsolation:preIsolation},'Armazenamento do aprendizado indisponível: '+preIsolation.storageError);state.lastSummary=clone(out);if(opts.render!==false)render(out);return out}
  const raw=await window.hlgbAuditorAutoCorrect9444.run({...opts,render:false,download:false,reason:opts.reason||'v9446'});if(raw===false)throw new Error('Autocorretor v94.44 retornou false');
  const postIsolation=await isolateProductionRecordLearning((opts.reason||'v9446')+'-after-run');
  const out=upgrade(raw,prep,preIsolation,postIsolation);state.lastSummary=clone(out);if(opts.render!==false)render(out);if(opts.download===true){try{window.hlgbAuditorAutoCorrect9441?.downloadReport?.(out.report)}catch(e){state.lastError=sid(e?.message||e)}}return out;
 }catch(e){state.lastError=sid(e?.message||e);const out=failure(state.lastPreparation,state.lastError);state.lastSummary=clone(out);if(opts.render!==false)render(out);return out}
 finally{state.running=false}
}
async function activate(reason='post-auth'){if(!authReady())return false;stamp();const p=await prepare(reason);return !!p.ok}
window.addEventListener?.('hlgb:authenticated',()=>setTimeout(()=>activate('authenticated-event'),0));
window.hlgbAuditorAutoCorrect9446={version:V,state,run,prepare,ensureBase,isolateProductionRecordLearning,archiveReportCaches9917,archivedReports9917,learning:()=>clone(learningStore()),render,activate,status:()=>({...state,authReady:authReady(),baseReady:baseReady(),preparation:clone(state.lastPreparation),isolation:clone(state.lastIsolation)})};
stamp();if(authReady())setTimeout(()=>activate('loaded-after-auth'),0);console.info('[HLGB] v'+V+' Auditor ativo · confiança global separada da evidência por registro');
})();
