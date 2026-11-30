'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('app9240.html','utf8');
const a=s.indexOf('let hlgbRecordBootstrapFlight9927=null;'),b=s.indexOf('/* ===== fim v91.16 ===== */',a);assert(a>=0&&b>a);
function fixture(){
 let calls=0,starts=0;const jobs=[];
 const ctx={cloudAccessToken:'token-a',cloudUser:{id:'a'},cloudReady:true,hlgbRecordReady:false,console:{error(){},warn(){}},
 setCloudStatus(){},hlgbLoadNormalizedCore(opts){assert.equal(opts.preserveLocal,false);calls++;return new Promise(resolve=>jobs.push(resolve))},
 hlgb928EnsureCloudCoverage(){return 0},localSaveOnly(){},hlgbRecordPendingStore(){},hlgbStartRealtime(){starts++},hlgbRecordPendingRead(){return false}};
 vm.createContext(ctx);vm.runInContext(s.slice(a,b)+';globalThis.ensure=hlgbEnsureRecordsOnlineAfterLogin;',ctx);
 return {ctx,jobs,get calls(){return calls},get starts(){return starts}};
}
(async()=>{
 const f=fixture();const p=f.ctx.ensure(),q=f.ctx.ensure();await Promise.resolve();assert.equal(f.calls,1);
 f.ctx.hlgbRecordReady=true;const r=f.ctx.ensure();f.jobs[0](true);assert.deepEqual(await Promise.all([p,q,r]),[true,true,true]);assert.equal(f.starts,1);
 f.ctx.hlgbRecordReady=false;const retry=f.ctx.ensure();await Promise.resolve();assert.equal(f.calls,2);f.jobs[1](false);assert.equal(await retry,false);
 const again=f.ctx.ensure();await Promise.resolve();assert.equal(f.calls,3);f.jobs[2](true);assert.equal(await again,true);
 const g=fixture();const old=g.ctx.ensure();await Promise.resolve();g.ctx.cloudUser={id:'b'};g.ctx.cloudAccessToken='token-b';const newer=g.ctx.ensure();await Promise.resolve();assert.equal(g.calls,2);g.jobs[0](false);assert.equal(await old,false);const joined=g.ctx.ensure();assert.equal(g.calls,2);g.jobs[1](true);assert.deepEqual(await Promise.all([newer,joined]),[true,true]);
 console.log('PASS bootstrap single-flight: same authenticated session shares pending load, failure retries, different session does not join');
})().catch(e=>{console.error(e);process.exitCode=1});
