'use strict';
const assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const fs=require('node:fs');
(async()=>{
 const kind=process.env.HLGB_BROWSER||'chromium';
 const browser=await ({chromium,webkit})[kind].launch({headless:true});
 try{
  const page=await browser.newPage();
  await page.route('http://hlgb.test/**',route=>route.fulfill({status:200,contentType:'text/html',body:'<!doctype html><html><body>Sync test</body></html>'}));
  await page.goto('http://hlgb.test/');
  await page.evaluate(async()=>{
   const request=indexedDB.open('hlgb_durable_wal',1);
   await new Promise((resolve,reject)=>{
    request.onupgradeneeded=()=>request.result.createObjectStore('entries',{keyPath:'key'});
    request.onsuccess=resolve;request.onerror=()=>reject(request.error);
   });
   const db=request.result;
   await new Promise((resolve,reject)=>{
    const tx=db.transaction('entries','readwrite');
    const store=tx.objectStore('entries');
    store.put({key:'orders|safari-only',module:'orders',id:'safari-only',opId:'only-idb-op',
      data:{id:'safari-only',qty:100,client:'Teste local'},createdAt:'2026-11-11T10:00:00Z'});
    store.put({key:'cuts|cut-safari',module:'cuts',id:'cut-safari',opId:'cut-idb-op',
      data:{id:'cut-safari',planned:100},createdAt:'2026-11-11T10:00:00Z'});
    tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error);
   });
   db.close();
   localStorage.removeItem('hlgb_durable_wal_v1');
   window.db={orders:[{id:'safari-only',qty:100,client:'Teste local'}],cuts:[{id:'cut-safari'}]};
   window.__syncReads=0;
   window.hlgbRecordPendingIdentitySet9535=()=>new Set();
   window.hlgbRecordLoadBundle=async()=>{
    window.__syncReads++;
    if(!window.hlgbRecordPendingIdentitySet9535().has('orders::safari-only'))db.orders=[{id:'safari-only',qty:0,client:'Servidor mais antigo'}];
    return {rows:[],modules:['orders']};
   };
   window.hlgbApplyRecordRow=row=>{
    if(row.deleted_at)return true; // Legacy Realtime code would remove a local row.
    return !window.hlgbRecordPendingIdentitySet9535().has(row.module+'::'+row.entity_id);
   };
  });
  await page.addScriptTag({path:'release-wal-idb-convergence-v9536.js'});
  let proof=await page.evaluate(async()=>{
   const api=window.hlgbWalIdbGuard9536;
   const probe=await api.probe();
   const ids=api.ids(),keys=api.keys();
   await window.hlgbRecordLoadBundle({preserveLocal:false,since:null});
   return {probe,ids:[...ids],keys:[...keys],orders:window.db.orders,
    incomingAllowed:window.hlgbApplyRecordRow({module:'orders',entity_id:'safari-only'}),
    deletionAllowed:window.hlgbApplyRecordRow({module:'orders',entity_id:'safari-only',deleted_at:'2026-11-11T10:05:00Z'}),
    readCount:window.__syncReads,status:api.status()};
  });
  assert.equal(proof.probe.count,2);
  assert.equal(proof.probe.indexedDbOnly,2);
  assert.ok(proof.ids.includes('orders::safari-only'));
  assert.ok(proof.ids.includes('cuts::cut-safari'));
  assert.deepEqual(proof.orders,[{id:'safari-only',qty:100,client:'Teste local'}]);
  assert.equal(proof.incomingAllowed,false);
  assert.equal(proof.deletionAllowed,false,'Unconfirmed Safari edit must not be removed by a remote tombstone');
  assert.equal(proof.readCount,1);
  // Confirm that the probe never deleted, modified, or acknowledged the test's WAL entries.
  const still=await page.evaluate(async()=>{
   const req=indexedDB.open('hlgb_durable_wal');
   const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   const rows=await new Promise((resolve,reject)=>{
    const tx=db.transaction('entries','readonly');
    const r=tx.objectStore('entries').getAll();
    r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error);
   });db.close();return rows;
  });
  assert.equal(still.length,2);
  assert.equal(still.find(x=>x.key==='orders|safari-only')?.data?.qty,100);
  // An unreadable local queue is not equivalent to an empty local queue.
  const malformed=await page.evaluate(async()=>{localStorage.setItem('hlgb_durable_wal_v1','{broken');const api=window.hlgbWalIdbGuard9536;const probe=await api.probe();return {probe,status:api.status(),ids:[...api.ids()]}});
  assert.equal(malformed.status.localReadFailed,true);assert.equal(malformed.probe.indexedDbOnly,null);assert.equal(malformed.ids.length,2);
  const blockedLocal=await page.evaluate(async()=>{let blocked=false;const before=window.__syncReads;try{await window.hlgbRecordLoadBundle({preserveLocal:false})}catch(e){blocked=/indisponível ou ilegível/.test(e.message)}return {blocked,before,after:window.__syncReads}});assert.equal(blockedLocal.blocked,true);assert.equal(blockedLocal.before,blockedLocal.after);
  const chain=await page.evaluate(()=>{const old=window.hlgbRecordLoadBundle;const next=function(...args){return old.apply(this,args)};next.__original=old;window.hlgbRecordLoadBundle=next;window.hlgbWalIdbGuard9536.install();return next===window.hlgbRecordLoadBundle});assert.equal(chain,true,'do not nest the same probe again');
  const restored=await page.evaluate(async()=>{localStorage.removeItem('hlgb_durable_wal_v1');const api=window.hlgbWalIdbGuard9536;await api.probe();return api.status()});assert.equal(restored.localReadFailed,false);assert.equal(restored.indexedDbOnly,2);
  // Contradictory key/record identity is not an empty or safe queue.
  const invalid=await page.evaluate(async()=>{
   const request=indexedDB.open('hlgb_durable_wal');const base=await new Promise((resolve,reject)=>{request.onsuccess=()=>resolve(request.result);request.onerror=()=>reject(request.error)});
   const change=(mode,fn)=>new Promise((resolve,reject)=>{const tx=base.transaction('entries',mode);fn(tx.objectStore('entries'));tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});
   await change('readwrite',store=>store.put({key:'orders|conflicting',module:'cuts',id:'conflicting',opId:'bad-id',data:{id:'conflicting',qty:77}}));
   const api=window.hlgbWalIdbGuard9536;let blocked=false,error='';const previous=window.__syncReads;
   try{await window.hlgbRecordLoadBundle({preserveLocal:false,since:null})}catch(e){blocked=true;error=e.message}
   const status=api.status(),ids=[...api.ids()];
   const saved=await new Promise((resolve,reject)=>{const tx=base.transaction('entries','readonly'),req=tx.objectStore('entries').get('orders|conflicting');req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   await change('readwrite',store=>store.delete('orders|conflicting'));base.close();await api.probe();
   return {blocked,error,status,ids,saved,previous,after:window.__syncReads};
  });
  assert.equal(invalid.blocked,true);assert.match(invalid.error,/identidade inválida ou conflitante/);assert.equal(invalid.status.readFailed,true);assert.equal(invalid.previous,invalid.after);assert.equal(invalid.ids.length,2);assert.equal(invalid.saved.data.qty,77);assert.equal(invalid.saved.opId,'bad-id');
  // A confirmed cleanup done by OTHER code must be observed on next probe,
  // without the guard itself writing anything.
  await page.evaluate(async()=>{
   const req=indexedDB.open('hlgb_durable_wal');
   const db=await new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
   await new Promise((resolve,reject)=>{const tx=db.transaction('entries','readwrite');tx.objectStore('entries').clear();tx.oncomplete=resolve;tx.onerror=()=>reject(tx.error)});db.close();
  });
  const after=await page.evaluate(async()=>({probe:await window.hlgbWalIdbGuard9536.probe(),ids:[...window.hlgbRecordPendingIdentitySet9535()]}));
  assert.equal(after.probe.count,0);
  assert.equal(after.ids.length,0);
  // Regression: the recovery layer must include only-IDB WAL in the visible total.
  const recovery=fs.readFileSync('release-sync-recovery-v9301.js','utf8');
  const loader=fs.readFileSync('app-stable3.html','utf8');
  assert.match(recovery,/hlgbWalIdbGuard9536\?\.keys/);
  assert.match(recovery,/indexedDbOnly:/);
  assert.match(loader,/release-save-transport-v9320\.js','release-wal-idb-convergence-v9536\.js','release-pricing/);
  assert.match(loader,/critical=\[[^\]]*release-wal-idb-convergence-v9536/);
  console.log('PASS '+kind+' — localStorage zero / IndexedDB two; cloud and realtime guarded; no WAL writes');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
