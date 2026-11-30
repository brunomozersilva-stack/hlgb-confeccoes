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
 console.log('PASS bootstrap single-flight: same identity joins, retry allowed, different/unknown identity not joined');
})().catch(e=>{console.error(e);process.exitCode=1});
