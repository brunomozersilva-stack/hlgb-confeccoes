'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('release-auditor-autocorrect-v9447.js','utf8');
const sample={key:'routePlans|route-1',module:'routePlans',id:'route-1',opId:'op-abc',
 data:{id:'route-1',driver:'Entregas',stops:[{id:'a'},{id:'b'}],updatedAt:'2026-11-04T10:00:00Z'}};
async function scenario(remote,available=true,idbRows=[sample],reviewAll=false,changeAfterFull=false){
 const transactionModes=[],requests=[],writes=[],events=[];let active=0,peak=0,fullSnapshotCaptured=false;
 const indexedDB={
  open(name){
   assert.equal(name,'hlgb_durable_wal');
   const req={};
   queueMicrotask(()=>{
    req.result={
     objectStoreNames:{contains:x=>x==='entries'},
     transaction(store,mode){
      assert.equal(store,'entries');transactionModes.push(mode);
      return {objectStore(){return {getAll(){const g={};queueMicrotask(()=>{g.result=structuredClone(idbRows);if(changeAfterFull&&fullSnapshotCaptured){if(changeAfterFull==='retry'){g.result[0].attempts=17;g.result[0].lastAttemptAt='new-time';g.result[0].lastError='retry';g.result[0].state='conflict';g.result[0].updatedAt='new-envelope-time'}else if(changeAfterFull==='payload'){g.result[0].data.updatedAt='new-business-time'}else if(changeAfterFull==='base'){g.result[0].baseData={driver:'different base'}}else {g.result[0].opId='new-op';g.result[0].data.driver='changed local'}}g.onsuccess?.()});return g}}}}
     },
     close(){}
    };
    req.onsuccess?.();
   });
   return req;
  }
 };
 const audit={main:{checks:[{code:'fixture:ready',status:'pass'}],summary:{total:1,pass:1,warn:0,fail:0,result:'OK'}},
 operations:{pending:{unique:0,records:0,wal:0},delivery:{status:'pass'},savingUi:{status:'pass'},runtime:{status:'pass'}}};
 const win={__HLGB_AUTH_READY:true,HLGB_AUDITOR_AUTOCORRECT_9446:'94.46',HLGB_RELEASE_VERSION:'94.82',
  hlgbAuditorAutoCorrect9446:{prepare:async()=>({ok:true,ready:true}),run:async()=>{throw new Error('No unrelated repair recipes')}},
  hlgbAuditorAutoCorrect9441:{silentAudit:async()=>audit,repairEvents:()=>[]},
  hlgbProductionReconcile9439:{candidates:async()=>[]},
  hlgbAuditorIntelligence9396:{currentMetrics:()=>({metrics:{pendingUnique:0,scriptDuplicates:0,saveDuplicateResponsibilities:0}})},
  hlgbDiagnosticsCenter:{getIssues:()=>[]},
  hlgbNotesReceivables9564:{archiveStatus9710:()=>({observed:true,legacyPaid:2,projectionPaid:1,private:'NO_EXPORT'})},
  hlgbCutOrganization:{status:()=>({observed:true,at:'2026-11-25T22:00:00Z',legacyRows:2,modelRows:4,shown:3,unresolved:1,private:'NO_EXPORT'})},
  hlgbCutStepQueues9528:{status:()=>({observed:false,waiting:0,missingProduction:0}),selectorStatus9713:()=>({observed:true,classification:'no-compatible',compatible:0,services:2,private:'NO_EXPORT'})},
  addEventListener:()=>{}
 };
 if(available)win.cloudRequest=async(query,opts)=>{
  requests.push({query,method:opts?.method});active++;peak=Math.max(peak,active);await new Promise(resolve=>queueMicrotask(resolve));active--;
  if(typeof remote==='function')return remote(query);
  return remote===null||!query.includes('entity_id=eq.route-1&')?[]:[{module:'routePlans',entity_id:'route-1',data:structuredClone(remote),deleted_at:null,revision:1}];
 };
 const store={};const context={window:win,indexedDB,document:{querySelector:()=>null,getElementById:()=>null},
  localStorage:{getItem:k=>store[k]||null,setItem:(k,v)=>{writes.push(k);store[k]=v}},
  navigator:{userAgent:'test',onLine:true},console,Date,JSON,Promise,Map,Object,Array,Set,String,Number,encodeURIComponent,
  structuredClone,setTimeout:()=>1,clearTimeout:()=>{},queueMicrotask};
 vm.createContext(context);vm.runInContext(source,context);
 const out=await win.hlgbAuditorAutoCorrect9447.run({render:false,download:false});
 const writesBeforeReview=writes.length,progress=[];let snapshotCount=0,snapshotIds=[];
 const full=reviewAll?await win.hlgbAuditorAutoCorrect9447.verifyWalReadOnly9593(60,
  p=>progress.push({done:p.done,total:p.total}),rows=>{snapshotCount++;snapshotIds=rows.map(x=>x.opId);fullSnapshotCaptured=true}):null;
 return {out,full,progress,fullReviewWrites:writes.length-writesBeforeReview,transactionModes,requests,writes,peak,snapshotCount,snapshotIds};
}
(async()=>{
 const equal=await scenario({...sample.data,updatedAt:'2026-11-04T11:00:00Z'});
 const noteEvidence=equal.out.report.notesUiEvidence9710;
 assert.equal(noteEvidence.legacyVisualRows,2);assert.equal(noteEvidence.projectionNotes,1);assert.equal(noteEvidence.remoteConfirmed,false);assert(!JSON.stringify(noteEvidence).includes('NO_EXPORT'));
 const selector=equal.out.report.destinationSelectorEvidence9713;assert.equal(selector.classification,'no-compatible');assert.equal(selector.compatible,0);assert.equal(selector.remoteConfirmed,false);assert(!JSON.stringify(selector).includes('NO_EXPORT'));
 const cutEvidence=equal.out.report.cutUiEvidence9709;
 assert.equal(cutEvidence.search.modelRows,4);assert.equal(cutEvidence.search.unresolved,1);assert.equal(cutEvidence.search.remoteConfirmed,false);
 assert.equal(cutEvidence.destination.observed,false);assert.equal(cutEvidence.destination.waiting,undefined);
 assert(!JSON.stringify(cutEvidence).includes('NO_EXPORT'));
 assert.equal(equal.out.walProof.mode,'read-only');
 assert.equal(equal.out.walProof.status,'all-content-matched');
 assert.equal(equal.out.walProof.attempted,true);
 assert.equal(equal.out.walProof.matched,1);
 assert.equal(equal.out.walProof.removed,0,'matching content is not a deletion ACK');
 assert(equal.out.needsCode.some(x=>x.id==='sync:indexeddb-wal'));
 assert(equal.out.cleanTechnical===false);
 assert(equal.transactionModes.every(x=>x==='readonly'));
 assert.equal(equal.requests.length,1);
 assert.equal(equal.requests[0].method,'GET');assert.match(equal.requests[0].query,/&limit=2$/);
 assert.equal(equal.out.walProof.items[0].opId,'op-abc');
 const different=await scenario({...sample.data,driver:'Different driver'});
 assert.equal(different.out.walProof.status,'not-confirmed');
 assert.equal(different.out.walProof.different,1);
 assert.equal(different.out.walProof.removed,0);
 assert.deepEqual(Array.from(different.out.walProof.items[0].differentFields),['driver']);
 assert.equal(different.out.walProof.items[0].revision,1);
 assert(!JSON.stringify(different.out.walProof.items).includes('Different driver'),
  'WAL proof must include field paths but never sensitive values');
 const nested=await scenario({...sample.data,stops:[{id:'other'},{id:'b'}]});
 assert(Array.from(nested.out.walProof.items[0].differentFields).includes('stops[0].id'),
  'nested differences must be named without leaking payload');
 assert(nested.transactionModes.every(x=>x==='readonly'));
 assert.equal(nested.out.walProof.removed,0);
 const missing=await scenario(null);
 assert.equal(missing.out.walProof.missing,1);
 assert.equal(missing.out.walProof.status,'not-confirmed');
 for(const bad of [()=>[{module:'routePlans',entity_id:'wrong-id',data:sample.data,deleted_at:null,revision:1}],()=>[{module:'routePlans',entity_id:'route-1',data:null,deleted_at:null,revision:1}],()=>[{module:'routePlans',entity_id:'route-1',data:sample.data,deleted_at:null,revision:0}],()=>{throw Error('403 permission denied')}]){
  const invalid=await scenario(bad);
  assert.equal(invalid.out.walProof.unverified,1,'invalid or denied remote response cannot prove absence');
  assert.equal(invalid.out.walProof.missing,0);
  assert.equal(invalid.out.walProof.removed,0);
  assert.equal(invalid.out.walProof.status,'partially-unverified');
 }
 const extraRows=Array.from({length:10},(_,i)=>({
  ...sample,key:'routePlans|route-'+i,id:'route-'+i,opId:'op-'+i,
  data:{...sample.data,id:'route-'+i}
 }));
 // Remote returns only route-1, so this run still tests that records beyond the 8-item limit
 // cannot silently be counted as verified.
 const extra=await scenario(sample.data,true,extraRows);
 assert.equal(extra.out.walProof.checked,8);
 assert.equal(extra.out.walProof.unverified>=2,true);
 assert.equal(extra.out.walProof.status,'partially-unverified');
 const all22=Array.from({length:22},(_,i)=>({
  ...sample,key:'routePlans|route-'+i,id:'route-'+i,opId:'op-'+i,
  data:{...sample.data,id:'route-'+i}
 }));
 const complete=await scenario(sample.data,true,all22,true);
 assert.equal(complete.out.walProof.checked,8,'routine audit remains limited');
 assert.equal(complete.out.walProof.unverified,14,'routine audit must show unverified remainder');
 assert.equal(complete.full.total,22);
 assert.equal(complete.snapshotCount,1);assert.deepEqual(Array.from(complete.snapshotIds),all22.map(x=>x.opId));
 assert.equal(complete.full.checked,22,'explicit review checks all WAL operations');
 assert.equal(complete.out.walProof.parallelism,1,'routine audit stays serial');
 assert.equal(complete.full.parallelism,3);assert.equal(complete.peak,3,'bounded concurrent GETs');
 assert(Number.isFinite(complete.full.remoteDurationMs));
 assert.deepEqual(Array.from(complete.full.items,x=>x.opId),all22.map(x=>x.opId),'stable original operation order');
 assert.equal(complete.full.missing,21,'21 route IDs are absent remotely');
 assert.equal(complete.full.matched,1,'one matching route is NOT an acknowledged WAL operation');
 assert.equal(complete.full.unverified,0,'all operations covered by read-only query');
 assert.equal(complete.full.snapshotStable,true);assert.equal(complete.full.currentTotal,22);
 assert.equal(complete.full.removed,0);
 assert.equal(complete.progress.length,22);
 assert.equal(complete.progress.at(-1).done,22);
 assert.equal(complete.fullReviewWrites,0,'read-only review never writes localStorage');
 assert(complete.transactionModes.every(mode=>mode==='readonly'));
 assert.equal(complete.requests.length,30,'eight automatic plus twenty-two explicitly requested GETs');
 assert(complete.requests.every(x=>x.method==='GET'));
 const changed=await scenario(sample.data,true,[sample],true,true);
 assert.equal(changed.full.status,'snapshot-changed');assert.equal(changed.full.snapshotStable,false);assert.equal(changed.full.matched,0);assert.equal(changed.full.unverified,1);assert.equal(changed.full.items[0].status,'snapshot-changed');assert.equal(changed.full.removed,0);assert.equal(changed.fullReviewWrites,0);assert.equal(changed.full.currentTotal,1);assert(!JSON.stringify(changed.full).includes('changed local'));
 const retry=await scenario(sample.data,true,[sample],true,'retry');
 assert.equal(retry.full.snapshotStable,true,'retry bookkeeping must not invalidate unchanged intent');
 assert.equal(retry.full.status,'all-content-matched');assert.equal(retry.full.matched,1);assert.equal(retry.full.removed,0);assert.equal(retry.fullReviewWrites,0);
 for(const change of ['payload','base']){
  const modified=await scenario(sample.data,true,[sample],true,change);
  assert.equal(modified.full.snapshotStable,false,'every payload/base change must invalidate proof');
  assert.equal(modified.full.status,'snapshot-changed');assert.equal(modified.full.matched,0);assert.equal(modified.full.unverified,1);assert.equal(modified.full.removed,0);assert.equal(modified.fullReviewWrites,0);
 }
 const duplicate=await scenario(()=>Array.from({length:2},()=>({module:'routePlans',entity_id:'route-1',revision:1,deleted_at:null,data:sample.data})));assert.equal(duplicate.out.walProof.status,'partially-unverified');assert.equal(duplicate.out.walProof.matched,0);assert.equal(duplicate.out.walProof.unverified,1);assert.equal(duplicate.out.walProof.removed,0);
 const reused=await scenario(sample.data,true,[sample,{...sample,key:'alternate',opId:'op-two',data:{...sample.data,driver:'Other intent'}},{...sample,key:'alternate2',opId:'op-three'}],true);
 assert.equal(reused.full.checked,3);assert.equal(reused.full.remoteRequests,1);assert.equal(reused.full.reusedRemoteReads,2);assert.equal(reused.full.matched,2);assert.equal(reused.full.different,1);assert.equal(reused.full.removed,0);
 const collision=await scenario(sample.data,true,[sample,{...sample,key:'alternate'}],true);
 assert.equal(collision.full.matched,0);assert.equal(collision.full.unverified,2);assert.equal(collision.full.remoteRequests,0);assert(collision.full.items.every(x=>x.status==='duplicate-local-opid'));
 const malformed=await scenario(sample.data,true,[{...sample,data:null},{...sample,opId:'op-other',data:{...sample.data,id:'wrong'}}],true);
 assert.equal(malformed.full.unverified,2);assert.equal(malformed.full.remoteRequests,0);assert(malformed.full.items.every(x=>x.status==='invalid-local-payload'));
 const beyond=await scenario(sample.data,true,[sample,...Array.from({length:8},(_,i)=>({...sample,key:'k'+i,id:'id-'+i,opId:'distinct-'+i,data:{id:'id-'+i}})),{...sample,key:'duplicate-outside'}]);
 assert.equal(beyond.out.walProof.items[0].status,'duplicate-local-opid','duplicate outside routine limit must invalidate identity');
 assert.equal(beyond.out.walProof.removed,0);
 const disconnected=await scenario(sample.data,false);
 assert.equal(disconnected.out.walProof.status,'cloud-api-unavailable');
 assert.equal(disconnected.out.walProof.attempted,false);
 assert.equal(disconnected.out.walProof.removed,0);
 assert.equal(disconnected.out.walProof.remaining,1);
 console.log('PASS v94.82: WAL read-only remote proof handles matching, conflict, missing and unavailable API without deleting the operation');
})().catch(err=>{console.error(err);process.exitCode=1});