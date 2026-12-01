'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const files=['release-production-save-confirm-v9438.js','release-production-postsave-v9439.js'];
function fixture(order){
 let writes=0;const timers=[],reasons=[];const id='prod-test',data={id,planned:12};
 const window={__HLGB_AUTH_READY:true,addEventListener(){},hlgbRecordSaveWithRetry:async function(module,record,payload){writes++;if(payload.fail)throw Error('save failed');return {applied:payload.ok===true,data:payload}},cloudRequest:async()=>[],hlgbProductionReconcile9439:{reconcile:reason=>reasons.push(reason)}};
 const ctx={window,navigator:{onLine:true},localStorage:{getItem:()=>null,setItem(){}},console:{info(){}},setTimeout(fn,ms){timers.push({fn,ms});return timers.length},clearTimeout(){}};
 vm.createContext(ctx);for(const name of order){vm.runInContext(fs.readFileSync(files[name],'utf8'),ctx);if(name===0)window.hlgbProductionSaveConfirm9438.install();else window.hlgbProductionPostSave9439.install()}
 timers.length=0;return {window,id,data,timers,reasons,get writes(){return writes}};
}
(async()=>{
 const f=fixture([0,1]),post=f.window.hlgbProductionPostSave9439,confirm=f.window.hlgbProductionSaveConfirm9438;
 const current=f.window.hlgbRecordSaveWithRetry;assert.equal(current.__hlgbProductionPostSaveDelegated9928,true);assert.equal(current.__hlgbProductionConfirm9438,true);assert.equal(post.status().delegated,true);assert.equal(post.status().installs,0);post.install();confirm.install();assert.equal(f.window.hlgbRecordSaveWithRetry,current);
 assert.equal((await current('production',f.id,{...f.data,ok:true})).applied,true);
 assert.equal((await current('production',f.id,f.data)).applied,false);
 await assert.rejects(current('production',f.id,{...f.data,fail:true}),/save failed/);
 await current('employees','e',{ok:true});assert.equal(f.writes,4);assert.equal(post.status().calls,3);assert.equal(post.status().scheduled,3);
 f.timers.filter(x=>[0,180,650].includes(x.ms)).forEach(x=>x.fn());assert.deepEqual(f.reasons,['post-save-applied','post-save-applied','post-save-applied','post-save-unconfirmed','post-save-unconfirmed','post-save-unconfirmed','post-save-error','post-save-error','post-save-error']);
 const g=fixture([1,0]);await g.window.hlgbRecordSaveWithRetry('production',g.id,g.data);assert.equal(g.window.hlgbProductionPostSave9439.status().scheduled,1);assert.equal(g.writes,1);assert.equal(g.window.hlgbRecordSaveWithRetry.__hlgbProductionPostSaveDelegated9928,undefined);
 const h=fixture([1]);await h.window.hlgbRecordSaveWithRetry('production',h.id,h.data);assert.equal(h.window.hlgbProductionPostSave9439.status().scheduled,1);assert.equal(h.writes,1);
 console.log('PASS one production wrapper with confirmation and post-save delegation; fallback and inverted loading retain notification');
})().catch(e=>{console.error(e);process.exitCode=1});
