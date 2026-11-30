'use strict';
const {webkit,chromium}=require('playwright'),assert=require('node:assert/strict');
(async()=>{const browser=await(process.env.HLGB_BROWSER==='chromium'?chromium:webkit).launch();try{
 const page=await browser.newPage();await page.route('https://hlgb-quota.test/**',r=>r.fulfill({body:'<!doctype html><html><body></body></html>',contentType:'text/html'}));await page.goto('https://hlgb-quota.test/');
 await page.evaluate(()=>{window.__HLGB_AUTH_READY=false;window.cloudUser={id:'fixture-admin'};window.hlgbProductionReconcile9439={candidates:async()=>[{id:'new-production'}]};});
 await page.addScriptTag({path:'release-auditor-autocorrect-v9446.js'});
 const r=await page.evaluate(async()=>{
  window.__HLGB_AUTH_READY=true;
  const api=window.hlgbAuditorAutoCorrect9446,learning='hlgb_auditor_repair_learning_v9441',report='hlgb_auditor_autocorrect_latest_report_v9448',other='hlgb_auditor_autocorrect_latest_report_v9447',legacy='hlgb_auditor_autocorrect_latest_report_v9441',wal='hlgb_durable_wal_v1';
  const original=JSON.stringify({kind:'hlgb_autocorrect_report',run:{runId:'fixture-run'}}),learningRaw=JSON.stringify({'production-reconcile|general':{recipeId:'production-reconcile',confidence:.67}});
  localStorage.setItem(learning,learningRaw);localStorage.setItem(report,original);localStorage.setItem(legacy,original);localStorage.setItem(other,'not-json');localStorage.setItem(wal,'preserve-exactly');
  const set=Storage.prototype.setItem;Storage.prototype.setItem=function(k,v){if(k===learning&&(localStorage.getItem(report)!==null||localStorage.getItem(legacy)!==null))throw new DOMException('quota','QuotaExceededError');return set.call(this,k,v)};
  const nativeOpen=indexedDB.open;indexedDB.open=function(){throw Error('simulated archive failure')};
  const failed=await api.isolateProductionRecordLearning(),unchanged=localStorage.getItem(report)===original&&localStorage.getItem(learning)===learningRaw;indexedDB.open=nativeOpen;
  const recovered=await api.isolateProductionRecordLearning(),archives=await api.archivedReports9917();
  Storage.prototype.setItem=set;
  const preserved=localStorage.getItem(other)==='not-json'&&localStorage.getItem(wal)==='preserve-exactly'&&JSON.parse(localStorage.getItem(learning))['production-reconcile|general'].confidence===.67;
  const removed=localStorage.getItem(report)===null&&localStorage.getItem(legacy)===null;
  window.cloudUser={id:'another-user'};const cross=(await api.archivedReports9917()).length;
  return {failed,unchanged,recovered,archives:archives.map(x=>x.raw),preserved,removed,cross,original};
 });
 assert.equal(r.failed.saved,false);assert.equal(r.unchanged,true);assert.equal(r.recovered.saved,true);assert.equal(r.recovered.archiveRecovery.moved,2);assert.deepEqual(r.archives,[r.original,r.original]);assert.ok(r.recovered.storageCapacity9922.proposedCharacters>r.recovered.storageCapacity9922.existingCharacters);assert.equal(r.preserved,true);assert.equal(r.removed,true);assert.equal(r.cross,0);
 console.log('PASS quota archive exact readback, fail-closed, protected WAL and learning');
}finally{await browser.close()}})().catch(e=>{console.error(e);process.exit(1)});
