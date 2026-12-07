const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('release-sync-recovery-v9301.js','utf8');
const begin=s.indexOf('function snapshotRevisionIndex(since){'),end=s.indexOf('async function incrementalSync(force=false){',begin);
assert(begin>=0&&end>begin,'incremental snapshot functions exist');
const snapshot={products:new Map([['1',{revision:4,updated_at:'2026-11-03T19:10:00Z',deleted_at:null}],['2',{revision:1,updated_at:'2026-11-03T19:09:00Z',deleted_at:null}]]),payroll:new Map([['p',{revision:2,updated_at:'2026-11-03T19:11:00Z',deleted_at:null}]])};
const ctx={hlgbRecordSnapshots:snapshot,window:{},Map,Object,Array,Date,JSON,Number,String};
vm.createContext(ctx);vm.runInContext(s.slice(begin,end),ctx);
const baseline=ctx.snapshotRevisionIndex('2026-11-03T19:00:00Z');
const same=[{module:'products',entity_id:'1',revision:4,updated_at:'2026-11-03T19:10:00Z',deleted_at:null},{module:'payroll',entity_id:'p',revision:2,updated_at:'2026-11-03T19:11:00Z',deleted_at:null}];
assert.equal(ctx.changedRecordRows(same,baseline).length,0,'overlapping rows should not trigger redraw');
const changed=[same[0],{...same[1],revision:3,updated_at:'2026-11-03T19:12:00Z'}];
assert.equal(ctx.changedRecordRows(changed,baseline).length,1,'changed revision should trigger one redraw');
assert.equal(ctx.changedRecordRows([{module:'products',entity_id:'3',revision:1,updated_at:'2026-11-03T19:13:00Z'}],baseline).length,1,'new remote row must not be lost');
assert.equal(ctx.changedRecordRows([{...same[0],deleted_at:'2026-11-03T19:15:00Z',revision:5}],baseline).length,1,'deletion should trigger redraw');
assert.equal(ctx.changedRecordRows(same,null).length,2,'unknown snapshot should fall back to safe redraw');
console.log('PASS incremental sync: duplicate overlap zero redraw, new/change/tombstone trigger render, unknown baseline fallback');

const autoStart=s.indexOf('function recentAutomaticVerification('),autoEnd=s.indexOf('\nfunction rememberAutomaticVerification',autoStart);assert(autoStart>=0&&autoEnd>autoStart);const recent=vm.runInNewContext(s.slice(autoStart,autoEnd)+';recentAutomaticVerification',{MIN_INCREMENTAL_MS:12000});assert.equal(recent(15000,10000,'A','A',true,true,true),true);assert.equal(recent(22000,10000,'A','A',true,true,true),false);assert.equal(recent(15000,10000,'B','A',true,true,true),false);assert.equal(recent(15000,10000,'','',true,true,true),false);assert.equal(recent(15000,10000,'A','A',true,true,false),false);assert.equal(recent(15000,10000,'A','A',false,true,true),false);assert.match(s,/else if\(!skipRecentAutomatic\(\)\)incrementalSync\(true\)/);console.log('PASS recent verified automatic catchup only; no cross-session or hidden-tab shortcut');

const pStart=s.indexOf('function canUseBootIncremental10004'),pEnd=s.indexOf('function resumeScheduledFull',pStart);assert(pStart>=0&&pEnd>pStart);
const calls=[];let pending={indexedDbVerified:true,records:0,wal:0},proof=true,inc=true,session='a',rs='SUBSCRIBED';
const ctx2={Date,Number,window:{hlgbConsumeBootstrapProof10004:()=>{calls.push('proof');return proof}},token:()=>session,ready:()=>true,currentCursor:()=>'2026-12-07T12:00:00Z',navigator:{onLine:true},document:{visibilityState:'visible'},pendingCounts:()=>pending,realtimeState:()=>rs,incrementalSync:async()=>{calls.push('incremental');return inc},fullSync:async(r)=>{calls.push('full:'+r);return true},loggedIn:()=>true,busy:false,bootIncremental10004:0,bootFullFallback10004:0};
vm.createContext(ctx2);vm.runInContext(s.slice(pStart,pEnd),ctx2);
(async()=>{
 const task={reason:'login',force:true};await ctx2.runScheduledFull10004(task);assert.deepEqual(calls.splice(0),['proof','incremental']);
 pending={...pending,wal:1};await ctx2.runScheduledFull10004(task);assert.deepEqual(calls.splice(0),['full:login']);
 pending={...pending,wal:0,indexedDbVerified:false};await ctx2.runScheduledFull10004(task);assert.deepEqual(calls.splice(0),['full:login']);
 pending={...pending,indexedDbVerified:true};await ctx2.runScheduledFull10004({...task,coalesced:true});assert.deepEqual(calls.splice(0),['full:login']);
 await ctx2.runScheduledFull10004({reason:'online',force:true});assert.deepEqual(calls.splice(0),['full:online']);
 rs='CONNECTING';await ctx2.runScheduledFull10004(task);assert.deepEqual(calls.splice(0),['full:login']);rs='SUBSCRIBED';
 proof=false;await ctx2.runScheduledFull10004(task);assert.deepEqual(calls.splice(0),['proof','full:login']);proof=true;inc=false;
 await ctx2.runScheduledFull10004(task);assert.deepEqual(calls.splice(0),['proof','incremental','full:login']);
 console.log('PASS login catchup optimization only with same-session proof, verified empty queue, subscribed realtime and successful incremental');
})().catch(e=>{console.error(e);process.exitCode=1});
