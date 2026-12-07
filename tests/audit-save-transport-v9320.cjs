const fs=require('fs'),vm=require('vm'),assert=require('assert');
const src=fs.readFileSync('release-save-transport-v9320.js','utf8');
const loader=fs.readFileSync('app-stable3.html','utf8');
const manifest=JSON.parse(fs.readFileSync('release.json','utf8'));
new vm.Script(src,{filename:'release-save-transport-v9320.js'});
assert(src.includes("const V='93.20'"),'v93.20 save transport missing');
assert(src.includes("e.code='HLGB_CLOUD_TIMEOUT'"),'timeout must have a diagnostic code');
assert(src.includes('controller.abort()'),'stalled transport must be actively aborted');
assert(src.includes('signal:controller.signal'),'AbortSignal must reach the original cloudRequest');
assert(loader.includes("'release-save-transport-v9320.js'"),'loader does not include v93.20');
assert(loader.indexOf('release-save-transport-v9320.js')<loader.indexOf('release-record-integrity.js'),'transport watchdog must load before record save wrappers');
assert(Number(manifest.version)>=93.20,'canonical manifest must publish v93.20 or newer');

(async()=>{
  let sawSignal=false;
  const nativeSetTimeout=setTimeout,nativeClearTimeout=clearTimeout;
  const context={
    console,Promise,Date,AbortController,
    navigator:{onLine:true},
    localStorage:{getItem:()=>null,setItem:()=>{},removeItem:()=>{}},
    document:{visibilityState:'visible',activeElement:null,querySelector:()=>null,addEventListener:()=>{}},
    setInterval:()=>0,clearInterval:()=>{},
    setTimeout:(fn,ms)=>ms<=100?nativeSetTimeout(fn,ms):0,
    clearTimeout:nativeClearTimeout,
    addEventListener:()=>{},
    HLGB_SAVE_TRANSPORT_TIMEOUT_MS:30,
    cloudRequest:async(path,opts={})=>{
      sawSignal=!!opts.signal;
      if(path==='fast')return {ok:true};
      return new Promise((resolve,reject)=>{
        opts.signal?.addEventListener('abort',()=>{const e=new Error('aborted');e.name='AbortError';reject(e)},{once:true});
      });
    }
  };
  context.window=context;
  vm.createContext(context);
  vm.runInContext(src,context,{filename:'release-save-transport-v9320.js'});
  assert(context.cloudRequest.__hlgb9320,'cloudRequest wrapper was not installed');
  assert.deepEqual(await context.cloudRequest('fast',{method:'GET'}),{ok:true},'fast cloud requests must still pass through');
  const start=Date.now();let err=null;
  try{await context.cloudRequest('hang',{method:'POST'})}catch(e){err=e}
  assert(err&&err.code==='HLGB_CLOUD_TIMEOUT','stalled request must fail with HLGB_CLOUD_TIMEOUT');
  assert(Date.now()-start<500,'stalled request was not aborted promptly in the regression test');
  assert(sawSignal,'original cloudRequest did not receive an AbortSignal');
  assert.equal(context.hlgbSaveTransport9320.status().transportTimeouts,1,'timeout counter not updated');
  console.log('PASS save transport v93.20: stalled cloud request is aborted, lock can unwind, fast requests still work.');
})().catch(e=>{console.error(e);process.exit(1)});

(async()=>{
 const start=src.indexOf('let retryTimer=null,'),end=src.indexOf('function status()',start);
 assert(start>=0&&end>start);
 const tasks=new Map(),calls=[];let seq=0;
 const ctx={window:{},navigator:{onLine:true},setTimeout(fn){tasks.set(++seq,fn);return seq},clearTimeout:id=>tasks.delete(id),
  installCloudTransport(){},installRealtimeSingleton(){},pendingCounts:()=>({total:1}),userEditing:()=>false,
  sid:String,console,V:'test',lastError:''};
 vm.createContext(ctx);vm.runInContext(src.slice(start,end),ctx);
 const drain=async()=>{for(const [id,fn] of [...tasks])if(tasks.delete(id))await fn()};
 ctx.window.hlgbSyncRecovery9301={requestRecovery:(...a)=>{calls.push(a);return true},fullSync:()=>{throw Error('duplicate full sync')}};
 for(const reason of ['login','boot','late-boot','focus','visible','online'])ctx.scheduleRecovery(reason);
 assert.equal(tasks.size,0);assert.equal(calls.length,0);
 ctx.scheduleRecovery('manual');ctx.scheduleRecovery('focus');await drain();
 assert.deepEqual(calls,[['v9320-manual',80]]);
 ctx.window.hlgbSyncRecovery9301={status:()=>({busy:false}),fullSync:async(...a)=>calls.push(a)};
 ctx.scheduleRecovery('online');await drain();
 assert.deepEqual(calls[1],['v9320-online',true]);
 delete ctx.window.hlgbSyncRecovery9301;ctx.window.hlgb955FlushSilent=async()=>calls.push('legacy');
 ctx.scheduleRecovery('focus');await drain();assert.equal(calls[2],'legacy');
 console.log('PASS central recovery scheduling: automatic events do not duplicate or cancel manual retry; legacy fallback retained.');
})().catch(e=>{console.error(e);process.exit(1)});
