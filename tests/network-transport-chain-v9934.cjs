'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs');
const transport=fs.readFileSync('release-save-transport-v9320.js','utf8'),auth=fs.readFileSync('hlgb-modules/autenticacao/rede-segura-v9613.js','utf8');
function fixture(order){
 const calls={get:0,post:0},timers=[],state={abortDuringDelay:null};
 const win={cloudSignIn:async()=>({ok:true}),cloudRequest:async(_path,options)=>{const m=options?.method||'GET';if(m==='GET')calls.get++;else calls.post++;throw new TypeError('Load failed')},addEventListener(){},AbortController,HLGB_SAVE_TRANSPORT_TIMEOUT_MS:5000};
 const context={window:win,AbortController,navigator:{onLine:true},document:{readyState:'complete',querySelector:()=>null,addEventListener(){}},localStorage:{getItem:()=>null},sessionStorage:{setItem(){}},setInterval:fn=>{timers.push(fn);return 1},setTimeout:(fn,ms)=>{if(ms===650){state.abortDuringDelay?.();fn()}else if(ms<2500)timers.push(fn);return 1},clearTimeout(){},console};
 vm.createContext(context);for(const src of order)vm.runInContext(src,context);
 const install=()=>{win.hlgbSaveTransport9320.install();win.hlgbAuthNetwork9613.install()};
 return {win,calls,state,install};
}
for(const [label,order] of [['transport first',[transport,auth]],['auth first',[auth,transport]]]){
 test(label+' keeps exactly one watchdog and one retry through repeated installation',async()=>{
  const x=fixture(order),initial=x.win.cloudRequest;
  for(let i=0;i<20;i++)x.install();
  assert.equal(x.win.cloudRequest,initial);assert.equal(x.win.hlgbSaveTransport9320.status().installs,1);
  assert.equal(x.win.hlgbSaveTransport9320.status().installed,true);assert.equal(x.win.hlgbAuthNetwork9613.status().installed,true);
  await assert.rejects(x.win.cloudRequest('records',{method:'GET'}),/Load failed/);assert.equal(x.calls.get,2);assert.equal(x.win.hlgbAuthNetwork9613.status().readRetries,1);
  await assert.rejects(x.win.cloudRequest('records',{method:'POST'}),/Load failed/);assert.equal(x.calls.post,1);
  const original=x.win.cloudRequest,outer=function(){return original.apply(this,arguments)};outer.__original=original;x.win.cloudRequest=outer;
  x.install();assert.equal(x.win.cloudRequest,outer);
  const signal=new AbortController();x.state.abortDuringDelay=()=>signal.abort();
  await assert.rejects(x.win.cloudRequest('records',{method:'GET',signal:signal.signal}),/Load failed/);
  assert.equal(x.calls.get,3);assert.equal(x.win.hlgbAuthNetwork9613.status().readRetries,1);
 });
}
test('real replacement receives both protections again',()=>{
 const x=fixture([transport,auth]);x.win.cloudRequest=async()=>({ok:true});x.install();const saved=x.win.cloudRequest;x.install();assert.equal(x.win.cloudRequest,saved);assert.equal(x.win.hlgbSaveTransport9320.status().installs,2);
});
