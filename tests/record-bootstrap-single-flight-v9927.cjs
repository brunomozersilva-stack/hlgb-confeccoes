'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const s=fs.readFileSync('release-sync-guard-v9306.js','utf8');
const a=s.indexOf('let bootstrapFlight9927=null;'),b=s.indexOf('function installEarlyBootGuards()',a);assert(a>=0&&b>a);
function fixture(){
 let calls=0,starts=0;const jobs=[];
 const window={cloudAccessToken:'token-a',cloudUser:{id:'a'},hlgbEnsureRecordsOnlineAfterLogin(){calls++;return new Promise(resolve=>jobs.push(v=>{if(v)starts++;resolve(v)}))}};
 const ctx={window,sid:v=>String(v??''),chainHasMarker:(f,m)=>{const seen=new Set();while(typeof f==='function'&&!seen.has(f)){if(f[m])return true;seen.add(f);f=f.__original}return false}};
 vm.createContext(ctx);vm.runInContext(s.slice(a,b)+';globalThis.install=installBootstrapSingleFlight9927;',ctx);
 assert.equal(ctx.install(),true);return {ctx,window,jobs,get calls(){return calls},get starts(){return starts}};
}
(async()=>{
 const f=fixture(),fn=f.window.hlgbEnsureRecordsOnlineAfterLogin;const p=fn(),q=fn();assert.equal(p,q);await Promise.resolve();assert.equal(f.calls,1);
 f.jobs[0](true);assert.deepEqual(await Promise.all([p,q]),[true,true]);assert.equal(f.starts,1);
 assert.equal(f.ctx.install(),false);const retry=fn();await Promise.resolve();assert.equal(f.calls,2);f.jobs[1](false);assert.equal(await retry,false);
 const again=fn();await Promise.resolve();assert.equal(f.calls,3);f.jobs[2](true);assert.equal(await again,true);
 const g=fixture();const old=g.window.hlgbEnsureRecordsOnlineAfterLogin();await Promise.resolve();g.window.cloudUser={id:'b'};g.window.cloudAccessToken='token-b';const newer=g.window.hlgbEnsureRecordsOnlineAfterLogin();await Promise.resolve();assert.equal(g.calls,2);g.jobs[0](false);assert.equal(await old,false);const joined=g.window.hlgbEnsureRecordsOnlineAfterLogin();assert.equal(joined,newer);g.jobs[1](true);assert.deepEqual(await Promise.all([newer,joined]),[true,true]);
 const h=fixture();h.window.cloudUser=null;const x=h.window.hlgbEnsureRecordsOnlineAfterLogin(),y=h.window.hlgbEnsureRecordsOnlineAfterLogin();assert.notEqual(x,y);assert.equal(h.calls,2);h.jobs[0](false);h.jobs[1](false);await Promise.all([x,y]);
 assert.match(s,/function installEarlyBootGuards\(\)[\s\S]*?installBootstrapSingleFlight9927\(\);/);
 const c=fixture();let coreCalls=0;const coreJobs=[];
 c.window.hlgbLoadNormalizedCore=opts=>{coreCalls++;return new Promise((resolve,reject)=>coreJobs.push({resolve,reject,opts}))};
 c.ctx.authReady=()=>c.window.__HLGB_AUTH_READY===true;
 vm.runInContext('globalThis.installCore=installCoreBootstrapSingleFlight;globalThis.loadCore=(preserveLocal)=>window.hlgbLoadNormalizedCore({preserveLocal});',c.ctx);
 assert.equal(c.ctx.installCore(),true);
 const cp=c.ctx.loadCore(false),cq=c.ctx.loadCore(false);assert.equal(cp,cq);await Promise.resolve();assert.equal(coreCalls,1);
 const preserve=c.ctx.loadCore(true);await Promise.resolve();assert.notEqual(preserve,cp);assert.equal(coreCalls,2);
 coreJobs[0].resolve(true);coreJobs[1].resolve(true);await Promise.all([cp,cq,preserve]);
 const fail=c.ctx.loadCore(false);await Promise.resolve();coreJobs[2].reject(Error('network'));await assert.rejects(fail,/network/);
 const retryCore=c.ctx.loadCore(false);await Promise.resolve();assert.equal(coreCalls,4);
 c.window.cloudUser={id:'b'};c.window.cloudAccessToken='token-b';const newCore=c.ctx.loadCore(false);await Promise.resolve();assert.notEqual(retryCore,newCore);assert.equal(coreCalls,5);
 coreJobs[3].resolve(false);await retryCore;assert.equal(c.ctx.loadCore(false),newCore);coreJobs[4].resolve(true);await newCore;
 c.window.__HLGB_AUTH_READY=true;const post1=c.ctx.loadCore(false),post2=c.ctx.loadCore(false);assert.notEqual(post1,post2);assert.equal(coreCalls,7);coreJobs[5].resolve(true);coreJobs[6].resolve(true);await Promise.all([post1,post2]);
 c.window.__HLGB_AUTH_READY=false;const unknown1=c.window.hlgbLoadNormalizedCore(null),unknown2=c.window.hlgbLoadNormalizedCore(null);assert.notEqual(unknown1,unknown2);assert.equal(coreCalls,9);coreJobs[7].resolve(false);coreJobs[8].resolve(false);await Promise.all([unknown1,unknown2]);
 assert.match(s,/function installEarlyBootGuards\(\)[\s\S]*?installCoreBootstrapSingleFlight\(\);/);
 console.log('PASS core bootstrap: overlapping identical options, failure retry, session isolation, post-auth and unsupported options remain separate');
 console.log('PASS bootstrap single-flight: same identity joins, retry allowed, different/unknown identity not joined');
})().catch(e=>{console.error(e);process.exitCode=1});
