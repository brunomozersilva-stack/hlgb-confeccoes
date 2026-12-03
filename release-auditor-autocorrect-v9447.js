/* HLGB v94.47 — Auditor Autocorretor em convergência rápida.
   Separa fila técnica viva, pendências de negócio e histórico antigo antes de reparar.
   Evita rodadas repetitivas quando a fila operacional real está zerada e entrega
   uma triagem compacta do que precisa de código versus decisão humana. */
(function(){
'use strict';
const V='94.47',BASE_V='94.46',BASE_SRC='./release-auditor-autocorrect-v9446.js';
const REPORT_KEY='hlgb_auditor_autocorrect_latest_report_v9447';
const CARD_ID='hlgbAuditorAutoCorrect9447Card';
const RECENT_MS=15*60*1000;
if(window.HLGB_AUDITOR_AUTOCORRECT_9447===V)return;
window.HLGB_AUDITOR_AUTOCORRECT_9447=V;
const state={version:V,running:false,runs:0,fastRuns:0,legacyRuns:0,baseLoads:0,lastAt:'',lastError:'',lastSummary:null,lastReport:null,lastTriage:null};
const sid=v=>String(v??'');
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
const nowIso=()=>new Date().toISOString();
const ts=v=>{const n=Date.parse(sid(v));return Number.isFinite(n)?n:NaN};
const writeJson=(k,v)=>{try{localStorage.setItem(k,JSON.stringify(v));return true}catch(e){return false}};
function authReady(){return window.__HLGB_AUTH_READY===true}
function stamp(){try{if((parseFloat(sid(window.HLGB_RELEASE_VERSION))||0)<94.47)window.HLGB_RELEASE_VERSION=V;const el=document.querySelector?.('#appShell .logo small');if(el&&(parseFloat(sid(el.textContent).replace(/^v/i,''))||0)<94.47)el.textContent='v'+V}catch(e){}}
function baseReady(){return window.HLGB_AUDITOR_AUTOCORRECT_9446===BASE_V&&typeof window.hlgbAuditorAutoCorrect9446?.run==='function'}
function loadBase(){
 if(baseReady())return Promise.resolve(true);if(typeof document==='undefined'||typeof document.createElement!=='function')return Promise.resolve(false);
 let s=document.querySelector('script[data-hlgb-auditor-autocorrect-9446-for-9447]');if(s?.__hlgbPromise)return s.__hlgbPromise;
 if(!s){s=document.createElement('script');s.src=BASE_SRC+'?fresh='+Date.now();s.async=false;s.setAttribute('data-hlgb-auditor-autocorrect-9446-for-9447','1');(document.head||document.documentElement).appendChild(s);state.baseLoads++}
 const p=new Promise(resolve=>{if(baseReady())return resolve(true);let done=false;const finish=()=>{if(done)return;done=true;resolve(baseReady())};s.addEventListener('load',finish,{once:true});s.addEventListener('error',()=>{try{s.remove()}catch(_){}finish()},{once:true});setTimeout(finish,12000)});s.__hlgbPromise=p;return p;
}
async function ensureBase(){return baseReady()?true:loadBase()}
/* v95.09: isolated remote-confirmed tombstone pruning, only on Auditor action. */
function ensureTombstonePruner9509(){
 if(typeof window.hlgbWalTombstonePruner9509?.prune==='function')return Promise.resolve(true);
 if(!authReady()||typeof document==='undefined')return Promise.resolve(false);
 let script=document.querySelector('script[data-hlgb-wal-tombstone-pruner-v9509]');
 if(script?.__hlgbPromise)return script.__hlgbPromise;
 if(!script){
  script=document.createElement('script');
  script.src='./release-wal-tombstone-pruner-v9509.js';
  script.async=false;script.setAttribute('data-hlgb-wal-tombstone-pruner-v9509','1');
  (document.head||document.documentElement).appendChild(script);
 }
 const task=new Promise(resolve=>{
  let done=false;
  const finish=()=>{if(done)return;done=true;resolve(typeof window.hlgbWalTombstonePruner9509?.prune==='function')};
  script.addEventListener('load',finish,{once:true});
  script.addEventListener('error',()=>{try{script.remove()}catch(_){}finish()},{once:true});
  setTimeout(finish,8000);
 });
 script.__hlgbPromise=task;return task;
}
/* v94.68: uma fila durável exclusiva do IndexedDB não aparece em pendingSync:0.
   Inventário SOMENTE leitura; não abre uma store nova nem presume que os dados foram enviados. */
function indexedWalInventory9468(){
 if(typeof indexedDB==='undefined')return Promise.resolve({status:'unsupported',count:null,items:[]});
 return new Promise(resolve=>{
  let req,done=false,db=null;
  const finish=(result)=>{if(done)return;done=true;clearTimeout(timer);try{db?.close?.()}catch(_){}resolve(result)};
  const timer=setTimeout(()=>finish({status:'timeout',count:null,items:[]}),6500);
  try{
   req=indexedDB.open('hlgb_durable_wal');
   req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(_){}finish({status:'no-store',count:0,items:[]})};
   req.onerror=()=>finish({status:'error',count:null,items:[]});
   req.onsuccess=()=>{
    db=req.result;
    if(!db.objectStoreNames.contains('entries'))return finish({status:'no-store',count:0,items:[]});
    try{
     const tx=db.transaction('entries','readonly'),get=tx.objectStore('entries').getAll();
     get.onsuccess=()=>{
      const rows=Array.isArray(get.result)?get.result:[];
      finish({status:'ok',count:rows.length,items:rows.slice(0,30).map(x=>({module:sid(x?.module),id:sid(x?.id),opId:sid(x?.opId),key:sid(x?.key)}))});
     };
     get.onerror=()=>finish({status:'error',count:null,items:[]});
     tx.onabort=()=>finish({status:'error',count:null,items:[]});
    }catch(e){finish({status:'error',count:null,items:[]})}
   };
  }catch(e){finish({status:'error',count:null,items:[]})}
 });
}

/* v94.82: comprovação de WAL SOMENTE leitura quando a autoridade de poda v93.39 não foi carregada.
   Nunca apaga a WAL nem escreve no Supabase: igual conteúdo não equivale a ACK gravado.
   O resultado distingue operação presente, conteúdo igual e prova realmente executada. */
function canonicalWalProof9482(v){
 if(Array.isArray(v))return v.map(canonicalWalProof9482);
 if(!v||typeof v!=='object')return v;
 const out={};
 for(const k of Object.keys(v).sort()){
  if(k==='updatedAt'||k==='updated_at'||k==='revision'||k.startsWith('__'))continue;
  out[k]=canonicalWalProof9482(v[k]);
 }
 return out;
}
function sameWalBusiness9482(a,b){
 try{return JSON.stringify(canonicalWalProof9482(a))===JSON.stringify(canonicalWalProof9482(b))}
 catch(_){return false}
}
/* v94.98: names of differing fields ONLY; never include private payloads or
   mutate IndexedDB, server records or localStorage. Canonicalization is the
   same as the existing content-match proof, to avoid contradictory results. */
function walFieldDifferences9498(remote,local,max=16){
 const a=canonicalWalProof9482(remote),b=canonicalWalProof9482(local),fields=[];
 let visited=0;
 const walk=(x,y,path)=>{
  if(fields.length>=max||++visited>900)return;
  if(JSON.stringify(x)===JSON.stringify(y))return;
  const xo=x!==null&&typeof x==='object',yo=y!==null&&typeof y==='object';
  if(!xo||!yo||Array.isArray(x)!==Array.isArray(y)){fields.push(path||'(raiz)');return}
  if(Array.isArray(x)){
   if(x.length!==y.length){fields.push((path||'(raiz)')+'.length');if(fields.length>=max)return}
   for(let i=0;i<Math.max(x.length,y.length)&&fields.length<max;i++)walk(x[i],y[i],(path||'')+'['+i+']');
  }else{
   const keys=[...new Set([...Object.keys(x),...Object.keys(y)])].sort();
   for(const k of keys){if(fields.length>=max)break;walk(x[k],y[k],(path?path+'.':'')+k.slice(0,90))}
  }
 };
 try{walk(a,b,'')}catch(_){return ['(comparação indisponível)']}
 return fields.map(x=>x.slice(0,160));
}
function walRowsReadOnly9482(){
 if(typeof indexedDB==='undefined')return Promise.resolve({status:'unsupported',rows:[]});
 return new Promise(resolve=>{
  let done=false,db=null,req;
  const finish=x=>{if(done)return;done=true;clearTimeout(timer);try{db?.close?.()}catch(_){}resolve(x)};
  const timer=setTimeout(()=>finish({status:'timeout',rows:[]}),6500);
  try{
   req=indexedDB.open('hlgb_durable_wal');
   req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(_){}finish({status:'no-store',rows:[]})};
   req.onerror=()=>finish({status:'error',rows:[]});
   req.onsuccess=()=>{
    db=req.result;
    if(done){try{db.close()}catch(_){}return}
    if(!db.objectStoreNames.contains('entries'))return finish({status:'no-store',rows:[]});
    try{
     const tx=db.transaction('entries','readonly'),get=tx.objectStore('entries').getAll();
     get.onsuccess=()=>finish(Array.isArray(get.result)?{status:'ok',rows:get.result}:{status:'error',rows:[]});
     get.onerror=()=>finish({status:'error',rows:[]});
     tx.onabort=()=>finish({status:'error',rows:[]});
    }catch(_){finish({status:'error',rows:[]})}
   };
  }catch(_){finish({status:'error',rows:[]})}
 });
}
// The routine scan stays bounded, but repeated runs must not starve
// later modules. Manual full review always starts at the first entry.
let walSampleActor9966=null,walSampleCursor9966=0;
function walSample9966(rows,limit,owner,rotate){
 if(!rotate)return {ops:rows.slice(0,limit),start:0};
 if(walSampleActor9966!==owner){walSampleActor9966=owner;walSampleCursor9966=0}
 const start=rows.length?walSampleCursor9966%rows.length:0;
 const count=Math.min(limit,rows.length);
 return {ops:Array.from({length:count},(_,i)=>rows[(start+i)%rows.length]),start};
}
async function walRemoteReadOnlyProof9482(max=8,notify,localEvidence,rotate=false){
 const actor=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??(typeof currentUser==='function'?currentUser()?.id:''))}catch(_){return ''}};
 const owner=actor(),sameSession=()=>authReady()&&actor()===owner;
 const idb=await walRowsReadOnly9482();
 if(!sameSession())return {mode:'read-only',attempted:false,status:'session-changed',checked:0,total:null,matched:0,different:0,missing:0,unverified:0,removed:0,items:[],errors:[],snapshotStable:false};
 if(idb.status==='ok'&&typeof localEvidence==='function')localEvidence(idb.rows);
 const result={mode:'read-only',attempted:false,status:idb.status,checked:0,matched:0,different:0,missing:0,unverified:0,removed:0,items:[],errors:[],
  total:idb.status==='ok'&&Array.isArray(idb.rows)?idb.rows.length:null,checkedLimit:Math.min(60,Math.max(1,Number(max)||8))};
 const onProgress=typeof notify==='function'?notify:null;
 const progress=()=>{try{onProgress?.({done:result.checked,total:result.total,matched:result.matched,
  different:result.different,missing:result.missing,unverified:result.unverified})}catch(_){}};
 if(idb.status!=='ok')return result;
 const sample=walSample9966(idb.rows,result.checkedLimit,owner,rotate);
 const ops=sample.ops;
 result.sampleStart=sample.start;result.sampleRotating=rotate===true;
 if(!ops.length){result.status='empty';return result}
 result.unverified=Math.max(0,idb.rows.length-ops.length); // Restante não consultado também exige prova.
 if(!sameSession()||navigator?.onLine===false||typeof window.cloudRequest!=='function'){result.status='cloud-api-unavailable';result.unverified=idb.rows.length;return result}
 result.attempted=true;result.status='checked';
 // Count operation identities across the entire local snapshot, not just the
 // bounded review window. A reused opId cannot prove an individual intent.
 const opCounts=new Map(),remoteReads=new Map();
 for(const op of idb.rows){const k=sid(op?.opId);if(k)opCounts.set(k,(opCounts.get(k)||0)+1)}
 result.remoteRequests=0;result.reusedRemoteReads=0;
 async function readRemote(module,id){
  const query='hlgb_records?select=module,entity_id,data,deleted_at,revision,updated_at&module=eq.'+encodeURIComponent(module)+'&entity_id=eq.'+encodeURIComponent(id)+'&limit=2';
  let timer;const controller=typeof AbortController==='function'?new AbortController():null;
  try{return await Promise.race([Promise.resolve(window.cloudRequest(query,{method:'GET',...(controller?{signal:controller.signal}:{})})),new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(new Error('Timeout da prova remota'))},12000)})])}finally{clearTimeout(timer)}
 }
 async function inspect(op){
  const module=sid(op?.module),id=sid(op?.id),opId=sid(op?.opId);
  const row={module,id,opId,status:'unverified'};
  if(!module||!id||!opId){row.status='invalid-local-operation';return row}
  if(opCounts.get(opId)!==1){row.status='duplicate-local-opid';return row}
  // Invalid local payload is not a business comparison, even if remote is absent.
  if(op?.deleted!==true&&(!op?.data||typeof op.data!=='object'||Array.isArray(op.data))){row.status='invalid-local-payload';return row}
  if(op?.data?.id!=null&&sid(op.data.id)!==id){row.status='invalid-local-payload';return row}
  try{
   if(!sameSession()||navigator?.onLine===false)throw new Error('Sessão ou conexão indisponível durante conferência');
   // Reuse only a read in this bounded batch, not a previous audit or a
   // later batch. Each distinct op retains its own content comparison.
   const key=JSON.stringify([module,id]);
   if(!remoteReads.has(key)){result.remoteRequests++;remoteReads.set(key,readRemote(module,id))}
   else result.reusedRemoteReads++;
   const response=await remoteReads.get(key);
   if(!sameSession())throw new Error('Sessão alterada durante a conferência');
   if(!Array.isArray(response)||response.length>1)throw new Error('Resposta remota inválida');
   const found=response[0]||null;
   if(response.length&&(!found||sid(found.module)!==module||sid(found.entity_id)!==id||!Number.isSafeInteger(Number(found.revision))||Number(found.revision)<1||!Object.prototype.hasOwnProperty.call(found,'deleted_at')||(!found.deleted_at&&(!found.data||typeof found.data!=='object'||Array.isArray(found.data)))))throw new Error('Resposta remota sem identidade ou revisão comprovada');
   if(found){row.revision=found.revision;row.remoteDeleted=!!found.deleted_at}
   if(!found){row.status=op?.deleted===true?'delete-absent':'missing';}
   else if(op?.deleted===true){row.status=found.deleted_at?'delete-confirmed':'different';}
   else if(!found.deleted_at&&sameWalBusiness9482(found.data,op.data)){row.status='content-match';row.revision=found.revision;}
   else{
    row.status='different';
    if(!found.deleted_at&&op?.deleted!==true)row.differentFields=walFieldDifferences9498(found.data,op.data);
    else row.differentFields=['(exclusão ou restauração pendente)'];
   }
  }catch(e){row.status='error';row.error=sid(e?.message||e).slice(0,220)}
  return row;
 }
 // Full review: three independent GETs per batch; routine scan stays serial.
 // Count only settled results, in original order, never mutate WAL.
 const began=Date.now(),parallelism=result.checkedLimit>8?3:1;
 result.parallelism=parallelism;
 for(let i=0;i<ops.length;i+=parallelism){
  if(!sameSession())break;
  remoteReads.clear();
  const rows=await Promise.all(ops.slice(i,i+parallelism).map(inspect));
  if(!sameSession())break;
  for(const row of rows){
   if(['missing','delete-absent'].includes(row.status))result.missing++;
   else if(['content-match','delete-confirmed'].includes(row.status))result.matched++;
   else if(row.status==='different')result.different++;
   else{result.unverified++;if(row.error){result.errors.push({module:row.module,id:row.id,opId:row.opId,error:row.error});delete row.error}}
   result.checked++;result.items.push(row);progress();
  }
 }
 result.remoteDurationMs=Math.max(0,Date.now()-began);
 if(rotate&&sameSession()&&walSampleActor9966===owner&&result.checked===ops.length){
  walSampleCursor9966=(sample.start+ops.length)%idb.rows.length;
 }
 if(!sameSession()){return {...result,status:'session-changed',snapshotStable:false,total:null,checked:0,matched:0,different:0,missing:0,unverified:0,items:[],errors:[]}}
 // A full review can take minutes. Re-read the exact operations before treating the initial snapshot as current.
 if(result.checkedLimit>8){
  const again=await walRowsReadOnly9482();
  // Retry bookkeeping changes even when the operation's identity, base and
  // complete payload are unchanged. Compare everything except the five fields
  // mutated by fail955; do NOT normalize or strip anything inside data/baseData.
  const volatile=new Set(['attempts','lastAttemptAt','lastError','state','updatedAt']);
  const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
  const signature=rows=>JSON.stringify(rows.map(x=>JSON.stringify(canonical(Object.fromEntries(Object.entries(x).filter(([k])=>!volatile.has(k)))))).sort());
  let stable=false;try{stable=sameSession()&&again.status==='ok'&&Array.isArray(again.rows)&&signature(again.rows)===signature(idb.rows)}catch(_){}
  if(!sameSession())return {...result,status:'session-changed',snapshotStable:false,total:null,checked:0,matched:0,different:0,missing:0,unverified:0,items:[],errors:[]};
  result.snapshotStable=stable;result.currentTotal=again.status==='ok'?again.rows.length:null;
  if(!stable){
   result.matched=0;result.different=0;result.missing=0;result.unverified=result.total;
   result.items=result.items.map(({module,id,opId})=>({module,id,opId,status:'snapshot-changed'}));
   result.status='snapshot-changed';return result;
  }
 }
 if(result.unverified)result.status='partially-unverified';
 else if(result.different||result.missing)result.status='not-confirmed';
 else result.status='all-content-matched';
 return result;
}
function metrics(){try{return clone(window.hlgbAuditorIntelligence9396?.currentMetrics?.()?.metrics||{})}catch(e){return {}}}
function structureEvidence9471(){try{const x=window.hlgbAuditorIntelligence9396?.currentMetrics?.()||{};return {duplicateScripts:(x.duplicateScripts||[]).slice(0,20).map(z=>({file:sid(z.file),dom:+z.dom||0,resource:+z.resource||0})),saveDuplicateResponsibilities:(x.saveChain?.duplicateResponsibilities||[]).slice(0,20).map(z=>({id:sid(z.id),count:+z.count||0,final:+z.final||0,legacy:+z.legacy||0})),saveDepth:+x.saveChain?.depth||0,payrollMarkedNodes:(x.saveChain?.responsibilities?.payrollFinal?.nodes||[]).slice(0,16).map(n=>({name:sid(n.name),depth:Number(n.depth)||0,markers:clone(n.markers||[])})),saveCycle:x.saveChain?.cycle===true}}catch(e){return {duplicateScripts:[],saveDuplicateResponsibilities:[],saveDepth:0,error:sid(e?.message||e)}}}
function allIssues(){try{const x=window.hlgbDiagnosticsCenter?.getIssues?.();return Array.isArray(x)?x:[]}catch(e){return []}}
function openIssue(x){return !/resolvid|closed|fechad/i.test(sid(x?.status))}
function issueAt(x){return ts(x?.lastSeenAt||x?.lastSeen||x?.updatedAt||x?.updated_at||x?.createdAt||x?.firstSeen)}
function protectedBusinessText(v){return /financeiro sem projeção|finance-projection-orphan|valor financeiro|preço|preco|quantidade|observaç|nota fiscal|associaç|vínculo|vinculo|decisão de negócio|decisao de negocio|business-difference/i.test(sid(v))}
function technicalText(v){return /falha ao salvar|conflito protegido|sincron|\bsync\b|\bwal\b|\back\b|load failed|failed to fetch|network|timeout|fila|pending|duplicad|render|listener|cache|snapshot|tombstone|erro javascript|falha assíncrona|falha assincrona/i.test(sid(v))}
function technicalIssue(x){const t=[x?.title,x?.detail,x?.description,x?.source,x?.sourceType,x?.category,x?.kind,x?.technical].map(sid).join(' ');return !protectedBusinessText(t)&&technicalText(t)}
// v95.70: data futura não pode ser tratada como falha recente; tolerar apenas pequeno desvio de relógio.
function recentIssueTime9570(x,at){const seen=issueAt(x);return Number.isFinite(seen)&&seen>=at-RECENT_MS&&seen<=at+30000}
function recentTechnicalIssues(list=allIssues(),at=Date.now()){return list.filter(x=>openIssue(x)&&technicalIssue(x)&&recentIssueTime9570(x,at))}
function historicalIssues(list=allIssues(),at=Date.now()){return list.filter(x=>openIssue(x)&&!recentIssueTime9570(x,at))}
function operationPending(audit){const p=audit?.operations?.pending||audit?.main?.operational?.pending||{};return {unique:+p.unique||0,records:+p.records||0,wal:+p.wal||0,totalCopies:+p.totalCopies||0}}
function opStatus(audit,key){return sid(audit?.operations?.[key]?.status||'')}
function operationalCoverage9474(audit){
 const fields=['delivery','savingUi','runtime'];
 const checks=Object.fromEntries(fields.map(k=>[k,opStatus(audit,k)||'not-tested']));
 const missing=fields.filter(k=>!['pass','success','ok','warn','fail','error'].includes(checks[k]));
 return {checks,missing,verifiedAll:missing.length===0,liveCrossDeviceProof:false,visualJumpProof:false};
}
function unresolvedChecks(audit){const x=audit?.main?.checks||audit?.audit?.checks||[];return Array.isArray(x)?x.filter(r=>r?.status==='fail'||r?.status==='warn'):[]}
function liveTechnicalChecks(audit){return unresolvedChecks(audit).filter(x=>!['sync:pending','issues:open','data:finance-projection-orphan','finance-projection-orphan'].includes(sid(x?.code))&&!protectedBusinessText([x?.code,x?.title,x?.detail,x?.category].map(sid).join(' '))&&technicalText([x?.code,x?.title,x?.detail,x?.category].map(sid).join(' ')))}
function liveSignal(audit,m=metrics(),issues=allIssues()){
 const p=operationPending(audit),recent=recentTechnicalIssues(issues),checks=liveTechnicalChecks(audit);
 const operationalFail=['delivery','savingUi','runtime'].some(k=>['fail','error'].includes(opStatus(audit,k)));
 const live=(p.unique+p.records+p.wal)>0||(+m.pendingTechnicalRecent||0)>0||(+m.scriptDuplicates||0)>0||(+m.saveDuplicateResponsibilities||0)>0||recent.length>0||checks.length>0||operationalFail;
 return {live,operationalQueue:p,pendingTechnicalRecent:+m.pendingTechnicalRecent||0,pendingTechnicalHistorical:+m.pendingTechnicalHistorical||0,pendingBusiness:+m.pendingBusiness||0,reportedPendingUnique:+m.pendingUnique||0,scriptDuplicates:+m.scriptDuplicates||0,saveDuplicateResponsibilities:+m.saveDuplicateResponsibilities||0,recentTechnicalIssues:recent.map(compactIssue),liveChecks:checks.map(compactFinding),operationalFail};
}
function compactIssue(x){return {id:sid(x?.id),title:sid(x?.title),detail:sid(x?.detail),status:sid(x?.status),lastSeenAt:sid(x?.lastSeenAt||x?.lastSeen)}}
function compactFinding(x){return {code:sid(x?.code),title:sid(x?.title),detail:sid(x?.detail),status:sid(x?.status),refs:clone(x?.refs||[])}}
async function silentAudit(reason='v9447-triage'){
 const api=window.hlgbAuditorAutoCorrect9441;if(typeof api?.silentAudit!=='function')throw new Error('Auditoria silenciosa v94.41 indisponível');return api.silentAudit(reason)
}
async function candidates(){
 const api=window.hlgbProductionReconcile9439;
 if(typeof api?.candidates!=='function')throw new Error('Diagnóstico de Produção indisponível: função candidates ausente');
 try{
  const x=await api.candidates();
  if(!Array.isArray(x))throw new Error('Diagnóstico de Produção devolveu resposta inválida');
  return x;
 }catch(e){state.lastError=sid(e?.message||e);throw new Error('Falha ao consultar candidatos de Produção: '+state.lastError)}
}
function repairEvents(){try{const x=window.hlgbAuditorAutoCorrect9441?.repairEvents?.();return Array.isArray(x)?x:[]}catch(e){return []}}
function latestEventFor(id,events){return events.filter(e=>sid(e?.recipeId)==='production-reconcile'&&sid(e?.recordId)===sid(id)).sort((a,b)=>(ts(b?.at)||0)-(ts(a?.at)||0))[0]||null}
function classifyCandidate(c,event){
 const id=sid(c?.id),reason=sid(c?.reason||c?.error||event?.detail),status=sid(event?.status),text=(reason+' '+status).toLowerCase();
 const base={id,module:'production',action:'production-reconcile',detail:reason||'Pendência de Produção ainda sem classificação',eventStatus:status||'',lastEventAt:sid(event?.at),candidateReason:sid(c?.reason||c?.error)};
 if(/business-difference|diferença de negócio|diferenca de negocio/.test(text))return {...base,classification:'business-blocked',requires:'human-decision'};
 if(/reteste da fila|prova remota incompleta|readback|unverified|sem confirmação|sem confirmacao/.test(text))return {...base,classification:'needs-code',requires:'code'};
 return {...base,classification:'needs-code',requires:'code',detail:reason||'Pendência de Produção sem prova suficiente; requer diagnóstico de código'};
}
/* v95.07: when a newer operation with a different opId remains, distinguish
   business conflict from a failed cleanup using a fresh READ-ONLY cloud proof.
   Never classify by a stale repair event if the current payload is proven. */
async function classifyCandidateCurrent9507(c,event){
 const fallback=classifyCandidate(c,event);
 const copies=[...(c?.normalized||[]),...(c?.walLocal||[]),...(c?.walIdb||[])];
 const ids=copies.map(x=>sid(x?.opId||x?.operationId));
 const api=window.hlgbProductionResidual9448;
 if(!copies.length||ids.some(x=>!x)||typeof api?.inspectCandidate!=='function')return fallback;
 try{
  const proof=await api.inspectCandidate(c);
  if(proof?.error||proof?.classification!=='business-blocked'||Number(proof.businessCopies)<1||Number(proof.incompleteCopies)>0||Number(proof.safeCopies)>0)return fallback;
  const inspected=(proof.proofs||[]).map(x=>sid(x?.opId));
  if(JSON.stringify([...ids].sort())!==JSON.stringify(inspected.sort()))return fallback;
  const fields=[...new Set((proof.proofs||[]).flatMap(x=>Array.isArray(x?.diff)?x.diff:[])
   .map(x=>typeof x==='string'?x:sid(x?.field||x?.key||'')).filter(x=>/^[A-Za-z][\w]*$/.test(x)))].slice(0,8);
  return {...fallback,classification:'business-blocked',requires:'human-decision',
   detail:'Operação WAL atual de Produção difere do servidor'+(fields.length?' nos campos '+fields.join(', '):'')+'. Preservar a alteração local até decisão humana; nenhuma escrita automática.',
   currentOpIds:[...new Set(ids)],remoteRevision:Number(proof.serverRevision)||null,
   diagnosticSource:'current-operation-readonly-proof'};
 }catch(_){return fallback}
}
async function triage(audit){
 const at=Date.now(),m=metrics(),structure=structureEvidence9471(),issues=allIssues(),signal=liveSignal(audit,m,issues),idbWal=await indexedWalInventory9468(),cs=await candidates(),events=repairEvents(),classified=[];
 for(let i=0;i<cs.length;i++){
  const c=cs[i],event=latestEventFor(c?.id,events);
  classified.push(i<8?await classifyCandidateCurrent9507(c,event):classifyCandidate(c,event));
 }
 const needsCode=classified.filter(x=>x.classification==='needs-code'),businessBlocked=classified.filter(x=>x.classification==='business-blocked'),historical=historicalIssues(issues,at);
 const financeOrphans=(Array.isArray(audit?.main?.checks)?audit.main.checks:[]).filter(x=>x?.status==='fail'&&sid(x?.code)==='data:finance-projection-orphan');
 // V94.81: findings of finance links to inactive invoices remain protected business exceptions.
 // They must not disappear from the repair summary or trigger automatic recreation/deletion.
 financeOrphans.forEach((finding,i)=>{
  const ref=(Array.isArray(finding?.refs)?finding.refs:[]).find(x=>sid(x?.module)==='finance');
  const financeId=sid(ref?.id||('unknown-'+i));
  const id='business:finance-projection-orphan:'+financeId;
  if(!businessBlocked.some(x=>x.id===id))businessBlocked.push({
   id,module:'finance',action:'review-finance-projection-link',classification:'business-blocked',
   requires:'human-decision',refs:clone(finding?.refs||[]),
   detail:sid(finding?.detail)+' Conciliar com a projeção excluída antes de qualquer restauração ou exclusão. Nenhuma alteração financeira automática.'
  });
 });
 const coverage=operationalCoverage9474(audit);
 // Métricas estruturais NÃO são candidatas de Produção e não justificam executar quatro receitas genéricas.
 // A triagem preserva o sinal como tarefa de código, sem fingir que uma reconciliação sem alvo o corrigiu.
 if(signal.saveDuplicateResponsibilities>0)needsCode.push({id:'structure:save-responsibilities',module:'runtime',action:'review-save-chain',classification:'needs-code',requires:'code',detail:signal.saveDuplicateResponsibilities+' responsabilidade(s) repetida(s) no grafo de salvamento: '+(structure.saveDuplicateResponsibilities.map(x=>x.id+' ('+x.count+' camadas)').join(', ')||'identidade não capturada')+'. Camadas marcadas não comprovam múltiplas gravações; confirmar cada fase e a contagem de escritas antes de retirar proteção.'});
 if((idbWal.count===null||idbWal.count===undefined)&&!['unsupported','no-store'].includes(idbWal.status))needsCode.push({id:'sync:indexeddb-unverified',module:'sync',action:'investigate-indexeddb-inventory',classification:'needs-code',requires:'read-proof',detail:'Não foi possível verificar IndexedDB ('+sid(idbWal.status)+'). Não declarar fila vazia nem limpar pendências.'});
 if(idbWal.count>0)needsCode.push({id:'sync:indexeddb-wal',module:'sync',action:'review-indexeddb-pending',classification:'needs-code',requires:'remote-proof',detail:idbWal.count+' operação(ões) ainda no IndexedDB, mesmo que pendingSync indique 0. Não eliminar sem confirmação remota por opId e conteúdo.'});
 if(signal.scriptDuplicates>0)needsCode.push({id:'structure:duplicate-scripts',module:'runtime',action:'review-script-loader',classification:'needs-code',requires:'code',detail:signal.scriptDuplicates+' script(s) duplicado(s) detectado(s): '+(structure.duplicateScripts.map(x=>x.file+' (DOM '+x.dom+', requests '+x.resource+')').join(', ')||'arquivo não identificado')+'. Revisar origem e inicialização antes de corrigir.'});
 signal.indexedDbWal={status:idbWal.status,count:idbWal.count,items:idbWal.items};
 signal.operationalCoverage=clone(coverage);
 const out={version:V,at:nowIso(),signal,structureEvidence:structure,coverage,needsCode,businessBlocked,historicalBacklog:{count:historical.length,openTotal:issues.filter(openIssue).length,recentTechnicalCount:signal.recentTechnicalIssues.length,detail:historical.length?historical.length+' ocorrência(s) antiga(s) resumida(s); não entram no ciclo de reparo.':'Sem histórico antigo aberto.'},candidateCount:cs.length};state.lastTriage=clone(out);return out;
}
function compactUnknown(items){return (items||[]).filter(x=>!/^Sem verificação específica que comprove resolução$/i.test(sid(x?.detail))).slice(0,40)}
function mergeUnique(items,key){const out=[],seen=new Set();for(const x of items||[]){const k=key(x);if(seen.has(k))continue;seen.add(k);out.push(x)}return out}
function knownGaps9474(t){const c=t?.coverage||{};const gaps=(c.missing||[]).map(k=>'Verificação operacional '+k+' não executada');gaps.push('Entrega A→B/B→A sem refresh não comprovada em duas sessões','Estabilidade visual Chrome/Safari não comprovada em navegador real');return gaps}
function buildFastSummary(audit,t,reason){
 const needs=t.needsCode.map(x=>({id:x.id,action:x.action,detail:x.detail,classification:x.classification}));
 const blocked=t.businessBlocked.map(x=>({id:x.id,action:x.action,detail:x.detail,safetyLevel:'C',classification:x.classification}));
 const idbPending=+(t.signal?.indexedDbWal?.count||0);const stop=idbPending?'Triagem rápida: '+idbPending+' pendência(s) WAL no IndexedDB ainda sem prova de conclusão; não executar receitas sem alvo.':t.needsCode.length?'Triagem rápida: sem fila técnica reparável; '+t.needsCode.length+' item(ns) precisam de código. Reparos repetitivos foram evitados.':'Triagem rápida: sem fila técnica viva; restam apenas pendências de negócio/histórico.';
 return {version:V,runtimeVersion:V,runId:'autocorrect-fast-'+Date.now(),at:nowIso(),silent:true,nonNavigating:true,passes:0,repairSkipped:true,fastConvergence:true,reason,stopReason:stop,fixed:0,corrected:[],stillFailing:needs,unverified:needs,blocked,rounds:[],resolvedDiagnostics:[],cleanTechnical:needs.length===0&&blocked.length===0&&t.coverage?.verifiedAll===true,remainingOpenIssues:t.historicalBacklog.openTotal,needsCode:clone(t.needsCode),businessBlocked:clone(t.businessBlocked),knownGaps:knownGaps9474(t),operationalCoverage:clone(t.coverage),historicalBacklog:clone(t.historicalBacklog),triage:clone(t),ui:{pageBefore:'',pageAfter:'',stable:null,verified:false},result:audit};
}
async function withLiveScope(fn){
 const intel=window.hlgbAuditorIntelligence9396,diag=window.hlgbDiagnosticsCenter,origMetrics=intel?.currentMetrics,origIssues=diag?.getIssues;
 try{
  if(intel&&typeof origMetrics==='function')intel.currentMetrics=function(){const raw=origMetrics.apply(this,arguments),x=clone(raw||{}),m=x?.metrics||{};m.pendingUnique=+m.pendingTechnicalRecent||0;m.pendingBusiness=0;m.pendingTechnicalHistorical=0;if(x&&typeof x==='object')x.metrics=m;return x};
  if(diag&&typeof origIssues==='function')diag.getIssues=function(){const all=origIssues.apply(this,arguments);return recentTechnicalIssues(Array.isArray(all)?all:[])};
  return await fn();
 }finally{if(intel&&typeof origMetrics==='function')intel.currentMetrics=origMetrics;if(diag&&typeof origIssues==='function')diag.getIssues=origIssues}
}
function upgradeLegacy(raw,audit,t){
 const out=clone(raw||{});out.version=V;out.runtimeVersion=V;out.fastConvergence=true;out.repairSkipped=false;out.needsCode=clone(t.needsCode);out.businessBlocked=clone(t.businessBlocked);out.historicalBacklog=clone(t.historicalBacklog);out.triage=clone(t);
 const op=operationPending(out?.result||audit);
 const businessProduction=new Set((t.businessBlocked||[]).filter(x=>x.module==='production'&&x.diagnosticSource==='current-operation-readonly-proof').map(x=>sid(x.id)));
 const isOldProdWarning=x=>sid(x?.action)==='production-reconcile'&&businessProduction.has(sid(x?.id));
 let still=(out.stillFailing||[]).filter(x=>!isOldProdWarning(x)&&!(sid(x?.code)==='sync:pending'&&op.unique===0&&op.records===0&&op.wal===0));
 still.push(...t.needsCode.map(x=>({id:x.id,action:x.action,detail:x.detail,classification:x.classification})));
 out.stillFailing=mergeUnique(still,x=>sid(x?.id)||sid(x?.code)+'|'+sid(x?.detail));
 out.unverified=mergeUnique([...compactUnknown(out.unverified).filter(x=>!isOldProdWarning(x)),...t.needsCode.map(x=>({id:x.id,action:x.action,detail:x.detail,classification:x.classification}))],x=>sid(x?.id)+'|'+sid(x?.action)+'|'+sid(x?.detail));
 out.blocked=mergeUnique([...(out.blocked||[]),...t.businessBlocked.map(x=>({id:x.id,action:x.action,detail:x.detail,safetyLevel:'C',classification:x.classification}))],x=>sid(x?.id)||sid(x?.detail));
 out.remainingOpenIssues=t.historicalBacklog.openTotal;return out;
}
function assertAuditCompleted(audit){
 const main=audit?.main,s=main?.summary;
 if(!s||!Array.isArray(main.checks)||!main.checks.length||!['total','pass','warn','fail'].every(k=>Number.isSafeInteger(s[k])&&s[k]>=0)||s.total<=0||s.total!==s.pass+s.warn+s.fail||!sid(s.result))throw new Error('Auditoria final sem evidência de conclusão');
 return true;
}
function cutUiEvidence9709(){
 // Consume only previously observed counts; never run another render or infer remote ACK.
 const read=(api,fields)=>{try{const x=api?.status?.();if(x?.observed!==true)return {observed:false};const result={observed:true,at:sid(x.at||''),source:'local-observation',remoteConfirmed:false};for(const k of fields)result[k]=Number.isSafeInteger(x[k])&&x[k]>=0?x[k]:null;return result}catch(_){return {observed:false}}};
 if(!authReady())return {search:{observed:false},destination:{observed:false}};
 return {search:read(window.hlgbCutOrganization,['legacyRows','modelRows','shown','unresolved','unknownValue','visiblePieces','visibleUnknownValue']),destination:read(window.hlgbCutStepQueues9528,['waiting','missingProduction'])};
}
function notesUiEvidence9710(){
 try{if(!authReady())return {observed:false};const x=window.hlgbNotesReceivables9564?.archiveStatus9710?.();
 if(x?.observed!==true)return {observed:false};
 const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 return {observed:true,at:sid(x.at||''),legacyVisualRows:count(x.legacyPaid),projectionNotes:count(x.projectionPaid),source:'local-observation',remoteConfirmed:false};
 }catch(_){return {observed:false}}
}
function destinationSelectorEvidence9713(){
 try{if(!authReady())return {observed:false};const x=window.hlgbCutStepQueues9528?.selectorStatus9713?.();if(x?.observed!==true)return {observed:false};const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 const known=['compatible','no-compatible','service-required','stale-production','catalog-unavailable'];
 return {observed:true,classification:known.includes(x.classification)?x.classification:'unknown',compatible:count(x.compatible),services:count(x.services),at:sid(x.at||''),remoteConfirmed:false};
 }catch(_){return {observed:false}}
}
// Read-only inventory of checklists that must not be mistaken for a completed material list.
function factionChecklistEvidence9729(){
 const empty=state=>({state,observed:false,remoteConfirmed:false,canRepair:false,checked:null,emptyWithSheet:null,missingOrInvalid:null,items:[]});
 try{
  if(!authReady())return empty('not-authenticated');
  const d=typeof db!=='undefined'?db:window.db,api=window.hlgbFactionMaterialRefresh9522;
  if(!Array.isArray(d?.materialChecklists)||!Array.isArray(d?.products)||!Array.isArray(d?.materials)||typeof api?.analyze!=='function')return empty('unavailable');
  const live=x=>x&&!x.deleted_at&&!x.deletedAt&&x.deleted!==true&&!x._deleted;
  const checks=d.materialChecklists.filter(live),ids=new Map(),products=new Map(),items=[];
  for(const c of checks){const k=sid(c.id);ids.set(k,(ids.get(k)||0)+1)}
  for(const p of d.products.filter(live)){const k=sid(p.id);products.set(k,products.has(k)?null:p)}
  let emptyWithSheet=0,missingOrInvalid=0,checked=0,locked=0;
  for(const c of checks){
   if(sid(c.destinationType)!=='F')continue;
   checked++;
   const cid=sid(c.id),pid=sid(c.productId),p=products.get(pid);
   let issue='',lines=null,expected=null,requiresManual=false;
   if(!cid||ids.get(cid)!==1||!pid||!p||p.active===false||!Array.isArray(c.materials)||!Array.isArray(p.materials)){issue='identity-or-sheet-unverified';missingOrInvalid++}
   else{
    lines=c.materials.length;
    const result=api.analyze(c);
    requiresManual=result?.locked===true;
    if(!result||['unavailable','error'].includes(result.status)||!Array.isArray(result.materials)){issue='calculation-unverified';missingOrInvalid++}
    else{expected=result.materials.length;if(lines===0&&expected>0){issue='empty-with-sheet';emptyWithSheet++}}
   }
   if(issue){if(requiresManual)locked++;if(items.length<50)items.push({checklistId:cid,productId:pid,issue,lines,expected,requiresManual})}
  }
  return {...empty('local-observation'),observed:true,checked,emptyWithSheet,missingOrInvalid,locked,items,truncated:emptyWithSheet+missingOrInvalid>items.length};
 }catch(_){return empty('unavailable')}
}
function jointWorkspaceEvidence9714(){
 try{if(!authReady())return {observed:false};const x=window.hlgbJointWorkspaceEvidence9714;if(x?.observed!==true)return {observed:false};const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 return {observed:true,materials:count(x.materials),pairs:count(x.pairs),products:count(x.products),orders:count(x.orders),ambiguous:count(x.ambiguous),adjustedRows:count(x.adjustedRows),duplicatePlannedPairs:count(x.duplicatePlannedPairs),blockedActivityPairs:count(x.blockedActivityPairs),at:sid(x.at||''),remoteConfirmed:false,geometryVerified:false};
 }catch(_){return {observed:false}}
}
// Read-only finance/projection evidence: never infer deletion from an empty result.
async function financeLinkEvidence9720(audit){
 const actor=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??(typeof currentUser==='function'?currentUser()?.id:''))}catch(_){return ''}};const owner=actor(),sameSession=()=>authReady()&&actor()===owner;
 const findings=(Array.isArray(audit?.main?.checks)?audit.main.checks:[]).filter(x=>x?.status==='fail'&&sid(x?.code)==='data:finance-projection-orphan');
 const validId=x=>/^[A-Za-z0-9_-]{1,100}$/.test(sid(x));
 const ids=[...new Set(findings.flatMap(x=>(Array.isArray(x.refs)?x.refs:[]).filter(y=>y?.module==='finance'&&validId(y.id)).map(y=>sid(y.id))))];
 const selected=ids.slice(0,20),base={mode:'read-only',findings:findings.length,distinctFinanceIds:ids.length,checked:0,unverified:findings.length,canRepair:false,items:[]};
 if(!findings.length)return {...base,state:'no-findings'};
 if(!selected.length||!sameSession()||navigator?.onLine===false||typeof window.cloudRequest!=='function')return {...base,state:'unavailable'};
 async function read(module,keys){
  if(!keys.length)return new Map();
  if(!sameSession())throw Error('session');
  const query='hlgb_records?select=module,entity_id,data,deleted_at,revision&module=eq.'+module+'&entity_id=in.('+keys.map(encodeURIComponent).join(',') +')&limit='+(keys.length+1);
  let timer;const controller=typeof AbortController==='function'?new AbortController():null;
  let rows;try{rows=await Promise.race([Promise.resolve(window.cloudRequest(query,{method:'GET',...(controller?{signal:controller.signal}:{})})),new Promise((_,reject)=>{timer=setTimeout(()=>{controller?.abort();reject(Error('timeout'))},12000)})])}finally{clearTimeout(timer)}
  if(!sameSession()||!Array.isArray(rows)||rows.length>keys.length)throw Error('invalid-response');
  const out=new Map();
  for(const row of rows){
   const id=sid(row?.entity_id);
   if(row?.module!==module||!keys.includes(id)||out.has(id)||!Number.isSafeInteger(Number(row.revision))||Number(row.revision)<1||!Object.prototype.hasOwnProperty.call(row,'deleted_at'))throw Error('invalid-identity');
   // Only a real tombstone timestamp proves logical deletion.
   if(row.deleted_at!==null&&(typeof row.deleted_at!=='string'||!Number.isFinite(Date.parse(row.deleted_at))))throw Error('invalid-deletion-marker');
   if(row.deleted_at===null&&(!row.data||typeof row.data!=='object'||Array.isArray(row.data)))throw Error('invalid-active-payload');
   out.set(id,row);
  }
  return out;
 }
 try{
  const finance=await read('finance',selected);
  const projectionIds=[...new Set([...finance.values()].filter(x=>!x.deleted_at&&validId(x.data?.projectionInvoiceId)&&sid(x.data?.id)===sid(x.entity_id)).map(x=>sid(x.data.projectionInvoiceId)))];
  const projections=await read('projectionInvoices',projectionIds);
  if(!sameSession())return {...base,state:'session-changed'};
  const items=selected.map(financeId=>{
   const f=finance.get(financeId);if(!f)return {financeId,state:'finance-not-returned'};
   if(f.deleted_at)return {financeId,state:'finance-deleted',financeRevision:Number(f.revision)};
   if(sid(f.data?.id)!==financeId||!validId(f.data?.projectionInvoiceId))return {financeId,state:'link-unverified'};
   const projectionId=sid(f.data.projectionInvoiceId),p=projections.get(projectionId);
   const row={financeId,projectionId,financeRevision:Number(f.revision),paid:f.data?.status==='Pago'};
   if(!p)return {...row,state:'projection-not-returned'};
   if(p.deleted_at)return {...row,state:'projection-logically-deleted',projectionRevision:Number(p.revision)};
   if(sid(p.data?.id)!==projectionId)return {...row,state:'projection-identity-unverified'};
   return {...row,state:'projection-active',projectionRevision:Number(p.revision)};
  });
  const checked=items.filter(x=>['finance-deleted','projection-logically-deleted','projection-active'].includes(x.state)).length;
  return {...base,state:'read-completed',checked,unverified:Math.max(0,findings.length-checked),items};
 }catch(_){return {...base,state:sameSession()?'read-failed':'session-changed'}}
}
function makeReport(summary,audit,t){
 const report={kind:'hlgb_autocorrect_report',version:V,auditCompleted:summary.auditCompleted===true,generatedAt:nowIso(),appVersion:V,browser:sid(navigator?.userAgent||''),operationalCoverage:clone(t.coverage),cutUiEvidence9709:cutUiEvidence9709(),jointWorkspaceEvidence9714:jointWorkspaceEvidence9714(),factionChecklistEvidence9729:factionChecklistEvidence9729(),destinationSelectorEvidence9713:destinationSelectorEvidence9713(),notesUiEvidence9710:notesUiEvidence9710(),knownGaps:knownGaps9474(t),run:clone(summary),fastConvergence:{repairSkipped:!!summary.repairSkipped,operationalQueue:clone(t.signal.operationalQueue),pendingBusiness:t.signal.pendingBusiness,pendingTechnicalRecent:t.signal.pendingTechnicalRecent,structureEvidence:clone(t.structureEvidence||{}),needsCode:clone(t.needsCode),businessBlocked:clone(t.businessBlocked),historicalBacklog:clone(t.historicalBacklog)},finalAudit:{summary:audit?.main?.summary||null,checks:unresolvedChecks(audit).map(compactFinding),metrics:metrics(),operations:clone(audit?.operations||{})},rules:{repairTrigger:'Somente sinal técnico vivo',historical:'Resumido, não reparado',business:'Bloqueado para decisão humana',neverInvent:['valores','quantidades','observações','vínculos sem fonte']}};
 writeJson(REPORT_KEY,report);state.lastReport=clone(report);return report;
}
function downloadReport(report){try{const data=report||state.lastReport;if(!data)return false;const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hlgb-auditor-autocorretor-'+sid(data?.run?.runId||Date.now()).replace(/[^a-z0-9_-]/gi,'_')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);return true}catch(e){state.lastError=sid(e?.message||e);return false}}
const esc=v=>sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
/* HLGB v96.15 — consulta integral e EXPLICITAMENTE solicitada da WAL do Safari.
 * Somente IndexedDB readonly e GET autenticado. Não gera ACK, replay, exclusões ou baixas.
 * O relatório exporta identificação/status/campos diferentes, jamais dados comerciais. */
let walReviewBusy9615=false,walReviewLast9615=null,walReviewOwner9615=null;
function reviewActor9615(){try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??(typeof currentUser==='function'?currentUser()?.id:''))}catch(_){return ''}}
function reviewOwnerValid9615(owner){return authReady()&&!!owner&&reviewActor9615()===owner}
function safeWalReview9615(result){
 const sidSafe=(v,max=100)=>sid(v).replace(/[^a-zA-Z0-9_.|\[\]-]/g,'').slice(0,max);
 const allowed=new Set(['content-match','delete-confirmed','delete-absent','missing','different','error','unverified','invalid-local-operation','invalid-local-payload','duplicate-local-opid','snapshot-changed']);
 return {kind:'hlgb_wal_review_readonly',version:'96.15',generatedAt:new Date().toISOString(),
  readOnly:true,noCleanupPerformed:true,status:sidSafe(result?.status,48),total:Number.isSafeInteger(result?.total)&&result.total>=0?result.total:null,
  checked:Number(result?.checked)||0,matched:Number(result?.matched)||0,different:Number(result?.different)||0,
  missing:Number(result?.missing)||0,unverified:Number(result?.unverified)||0,
  remoteDurationMs:Number.isFinite(result?.remoteDurationMs)?result.remoteDurationMs:null,parallelism:result?.parallelism??null,
  snapshotStable:result?.snapshotStable??null,currentTotal:Number.isSafeInteger(result?.currentTotal)?result.currentTotal:null,
  items:(Array.isArray(result?.items)?result.items:[]).slice(0,60).map(x=>({
   module:sidSafe(x?.module),id:sidSafe(x?.id),opId:sidSafe(x?.opId,80),
   status:allowed.has(x?.status)?x.status:'unverified',
   revision:Number(x?.revision)||null,
   differentFields:(Array.isArray(x?.differentFields)?x.differentFields:[]).slice(0,16).map(v=>sidSafe(v,160))
  })),
  remoteReadErrorCount:Array.isArray(result?.errors)?result.errors.length:0};
}
function downloadWalReview9615(){
 if(!walReviewLast9615||!reviewOwnerValid9615(walReviewOwner9615))return false;
 try{
  const blob=new Blob([JSON.stringify(walReviewLast9615,null,2)],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='hlgb-wal-revisao-somente-leitura.json';document.body.appendChild(a);a.click();a.remove();
  setTimeout(()=>URL.revokeObjectURL(url),2000);return true;
 }catch(e){return false}
}
function renderWalReview9615(card){
 if(!card||typeof document?.createElement!=='function')return;
 const wrapper=document.createElement('div'),button=document.createElement('button'),exportBtn=document.createElement('button'),status=document.createElement('p');
 wrapper.className='sub';wrapper.style.marginTop='12px';
 button.type='button';button.textContent='Conferir todas as pendências WAL (somente leitura)';
 exportBtn.type='button';exportBtn.textContent='Baixar relatório WAL';exportBtn.style.marginLeft='8px';
 exportBtn.disabled=!walReviewLast9615||!reviewOwnerValid9615(walReviewOwner9615);
 status.textContent='A auditoria rápida examina até 8 operações. Esta consulta verifica até 60, sem enviar, apagar ou alterar lançamentos.';
 button.disabled=walReviewBusy9615||!reviewOwnerValid9615(reviewActor9615());
 exportBtn.addEventListener('click',()=>downloadWalReview9615());
 button.addEventListener('click',async()=>{
  if(walReviewBusy9615||!authReady())return;
  const owner=reviewActor9615();if(!reviewOwnerValid9615(owner)){status.textContent='Identidade da sessão não confirmada. Entre novamente para conferir.';return}
  walReviewLast9615=null;walReviewOwner9615=null;
  walReviewBusy9615=true;button.disabled=true;exportBtn.disabled=true;
  status.textContent='Lendo pendências sem alterar os registros...';
  try{
   const result=await walRemoteReadOnlyProof9482(60,p=>{
    status.textContent='Verificados '+p.done+' de '+p.total+' registros · diferentes '+p.different+' · ausentes '+p.missing+' · sem prova '+p.unverified;
   });
   if(!reviewOwnerValid9615(owner)||result.status==='session-changed'){status.textContent='Sessão alterada. Conferência descartada; nenhuma operação removida.';return}
   walReviewLast9615=safeWalReview9615(result);walReviewOwner9615=owner;
   const v=walReviewLast9615;
   status.textContent=v.total===null?'Não foi possível determinar a quantidade de operações. Nenhuma operação foi removida. Status: '+v.status+'.':'Conclusão: '+v.checked+'/'+v.total+' conferidos · conteúdo igual (não comprova ACK) '+v.matched+' · diferentes '+v.different+' · ausentes '+v.missing+' · não verificados '+v.unverified+'. Nenhuma operação foi removida.';
   if(v.snapshotStable===false)status.textContent+=' A fila mudou ou não pôde ser relida durante a consulta. Os resultados anteriores não confirmam a fila atual. Refaça a conferência.';
   exportBtn.disabled=false;
  }catch(e){
   status.textContent='Não foi possível concluir a conferência. Nenhuma operação foi apagada ou reenviada.';
  }finally{walReviewBusy9615=false;button.disabled=!reviewOwnerValid9615(reviewActor9615())}
 });
 wrapper.append(button,exportBtn,status);card.appendChild(wrapper);
}
window.addEventListener?.('hlgb:logout',()=>{walReviewLast9615=null;walReviewOwner9615=null});
function render(summary){
 const host=document.getElementById('hlgbAuditorResult');if(!host||!summary)return false;let c=document.getElementById(CARD_ID);if(!c){c=document.createElement('div');c.id=CARD_ID;c.className='panel';host.prepend(c)}
 c.innerHTML='<b>⚡ Auditor v94.47 · convergência rápida</b><div>'+esc(summary.passes||0)+' rodada(s) de reparo · '+esc(summary.stopReason||'')+'</div><div class="sub">Fila técnica viva: '+esc(summary.triage?.signal?.operationalQueue?.unique||0)+' · Precisa de código: '+esc(summary.needsCode?.length||0)+' · Decisão humana: '+esc(summary.businessBlocked?.length||0)+' · Histórico resumido: '+esc(summary.historicalBacklog?.count||0)+'</div>';renderWalReview9615(c);return true;
}
/* v95.84: conservar a causa real das dependências antigas, sem acessar dados de negócio. */
function preparationFailure9584(base){
 let p=base,detail='',depth=0;const missing=[];
 while(p&&typeof p==='object'&&depth++<8){
  if(!detail&&p.error)detail=sid(p.error).slice(0,320);
  if(Array.isArray(p.missing))for(const item of p.missing)if(item)missing.push(sid(item).slice(0,90));
  if(p.recordLearningIsolation?.saved===false)missing.push('record-learning-storage');
  if(p.learningMigration?.saved===false)missing.push('learning-migration-storage');
  p=p.basePreparation;
 }
 const unique=[...new Set(missing)];
 return {missing:unique,error:detail||('Preparação v94.46 não confirmada'+(unique.length?': '+unique.join(', '):'; sem causa detalhada'))};
}
async function prepare(reason='auditor-v9447'){
 if(!authReady())return {ok:false,ready:false,reason,error:'Autenticação ainda não está pronta',missing:['auth']};
 if(!(await ensureBase()))return {ok:false,ready:false,reason,error:'Autocorretor v94.46 indisponível',missing:['autocorrect-9446']};
 try{
  const p=await window.hlgbAuditorAutoCorrect9446?.prepare?.(reason+'-base');
  if(p?.ok!==true||p?.ready===false){
   const failure=preparationFailure9584(p);
   state.lastError=failure.error;
   return {ok:false,ready:false,reason,baseVersion:BASE_V,basePreparation:clone(p),...failure,fastConvergence:true,at:nowIso()};
  }
  return {ok:true,ready:true,reason,baseVersion:BASE_V,basePreparation:clone(p),missing:[],fastConvergence:true,at:nowIso()};
 }catch(e){state.lastError=sid(e?.message||e);return {ok:false,ready:false,reason,error:state.lastError,missing:['base-prepare']}}
}
async function run(opts={}){
 if(state.running||!authReady())return false;state.running=true;state.runs++;state.lastAt=nowIso();state.lastError='';stamp();
 try{
  const prep=await prepare(opts.reason||'auditor-run-v9447');if(!prep.ok)throw new Error(prep.error||'Preparação v94.47 incompleta');
  // Apenas prova remota de WAL: poda exige conteúdo igual e mesmo opId.
  // Não tenta reenviar alterações conflitantes ou reescrever registros de negócio.
  const idbBefore=await indexedWalInventory9468();let walProof={attempted:false,removed:0,remaining:idbBefore.count,status:idbBefore.status};
  // v95.09: confirm only remote-deleted finance tombstones and remove
  // only the identical opId/payload from IndexedDB in a guarded transaction.
  // Production, route and invoice business operations remain untouched.
  if(idbBefore.count>0&&typeof window.hlgbWalSingleAuthority9339?.pruneConfirmed!=='function'){
   let safePrune=null,available=false;
   try{
    available=await ensureTombstonePruner9509();
    if(available)safePrune=await window.hlgbWalTombstonePruner9509.prune({max:8});
   }catch(e){safePrune={attempted:false,removed:0,errors:[{error:sid(e?.message||e)}]}}
   const fallback=await walRemoteReadOnlyProof9482(8,undefined,undefined,true);
   walProof={...walProof,...fallback,removed:Number(safePrune?.removed)||0,
    removedLocal:Number(safePrune?.removedLocal)||0,
    pruneChecked:Number(safePrune?.checked)||0,remaining:idbBefore.count,
    authorityAvailable:available,safePruneVersion:available?'95.09':null,
    pruneErrors:clone(safePrune?.errors||[]),pruneProof:clone((safePrune?.rows||[]).map(x=>({
     module:x.module,id:x.id,opId:x.opId,status:x.status
    })))};
  }
  if(idbBefore.count>0&&typeof window.hlgbWalSingleAuthority9339?.pruneConfirmed==='function'){
   walProof.attempted=true;
   try{const outcome=await window.hlgbWalSingleAuthority9339.pruneConfirmed(true,8);
    walProof={...walProof,removed:Number(outcome?.removed)||0,checked:Number(outcome?.checked)||0,errors:clone(outcome?.errors||[])};
   }catch(e){walProof.error=sid(e?.message||e)}
  }
  const before=await silentAudit('v9447-preflight'),pre=await triage(before);let out,audit=before,t=pre;
  const signal=pre.signal||{},queue=signal.operationalQueue||{},actionable=(+queue.unique||0)+(+queue.records||0)+(+queue.wal||0)+(+signal.pendingTechnicalRecent||0)+((signal.recentTechnicalIssues||[]).length)+((signal.liveChecks||[]).length)+(signal.operationalFail?1:0);
  // Candidatos sem pendência operacional podem exigir classificação humana/código, não reconciliação.
  // Estrutura sem evidência de fila viva não aciona ACK, Produção ou rapid-heal.
  if(!signal.live||!actionable){state.fastRuns++;out=buildFastSummary(before,pre,opts.reason||'v9447-no-repair-target')}
  else{
   state.legacyRuns++;const legacy=window.hlgbAuditorAutoCorrect9446;if(typeof legacy?.run!=='function')throw new Error('Autocorretor v94.46 indisponível');
   const raw=await withLiveScope(()=>legacy.run({...opts,render:false,download:false,reason:(opts.reason||'v9447')+'-live-scope'}));if(raw===false)throw new Error('Autocorretor v94.46 retornou false');audit=await silentAudit('v9447-post-repair');t=await triage(audit);out=upgradeLegacy(raw,audit,t);
  }
  out.version=V;out.runtimeVersion=V;out.fastConvergence=true;out.cleanTechnical=out.cleanTechnical===true&&t.coverage?.verifiedAll===true&&t.needsCode.length===0;out.knownGaps=knownGaps9474(t);out.operationalCoverage=clone(t.coverage);out.dependencyPreparation=clone(prep);out.walProof=clone({...walProof,remaining:t.signal?.indexedDbWal?.count});out.triage=clone(t);out.auditCompleted=assertAuditCompleted(audit);out.financeLinkEvidence9720=await financeLinkEvidence9720(audit);const report=makeReport(out,audit,t);out.report=report;state.lastSummary=clone(out);if(opts.render!==false)render(out);if(opts.download===true)downloadReport(report);return out;
 }catch(e){state.lastError=sid(e?.message||e);const out={version:V,runId:'autocorrect-9447-blocked-'+Date.now(),at:nowIso(),silent:true,nonNavigating:true,passes:0,repairSkipped:true,fastConvergence:true,stopReason:'Execução interrompida',fixed:0,corrected:[],stillFailing:[],blocked:[],unverified:[{detail:state.lastError}],rounds:[]};state.lastSummary=clone(out);if(opts.render!==false)render(out);return out}
 finally{state.running=false}
}
async function activate(reason='post-auth'){if(!authReady())return false;stamp();const p=await prepare(reason);return !!p.ok}
window.addEventListener?.('hlgb:authenticated',()=>setTimeout(()=>activate('authenticated-event'),0));
window.hlgbAuditorAutoCorrect9447={version:V,state,run,prepare,triage,liveSignal,ensureBase,render,downloadReport,
 verifyWalReadOnly9593:(max=30,onProgress,localEvidence)=>walRemoteReadOnlyProof9482(max,onProgress,localEvidence),financeLinkEvidence9720,
 exportReport:()=>clone(state.lastReport),status:()=>({...state,authReady:authReady(),baseReady:baseReady(),lastTriage:clone(state.lastTriage)})};
stamp();if(authReady())setTimeout(()=>activate('loaded-after-auth'),0);console.info('[HLGB] v'+V+' Auditor pronto · convergência rápida · histórico e negócio fora do ciclo técnico');
})();
