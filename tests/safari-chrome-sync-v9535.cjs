'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm');
const app=fs.readFileSync('app9240.html','utf8');
const recovery=fs.readFileSync('release-sync-recovery-v9301.js','utf8');
function grab(start,end){
 const a=app.indexOf(start);
 if(a<0)throw Error('Missing '+start);
 const b=app.indexOf(end,a+start.length);
 if(b<a)throw Error('Missing end '+end);
 return app.slice(a,b);
}
const moduleNames=[...grab('const HLGB_RECORD_MODULES=[','const HLGB_RECORD_RPC_OMITTED_9535=').matchAll(/"([^"]+)"/g)]
 .map(m=>m[1]);
const gapNames=[...grab('const HLGB_RECORD_RPC_OMITTED_9535=[','const HLGB_RECORD_PENDING_KEY=').matchAll(/"([^"]+)"/g)]
 .map(m=>m[1]);
const pendingImpl=grab('function hlgbRecordPendingIdentitySet9535(){','function hlgbRecordPendingClear()');
const loadImpl=grab('async function hlgbRecordLoadDirect(since=null){','async function hlgbRecordLoadBundle(');
const bundleImpl=grab('async function hlgbRecordLoadBundle(','async function hlgbLoadNormalizedCore(');
const incomingImpl=grab('function hlgbApplyRecordRow(row){','function hlgbRenderIncomingRecord(');
function runtime(){
 const ls=new Map();
 const ctx={
  window:{},moduleNames:moduleNames.slice(),Date,JSON,URLSearchParams,
  HLGB_RECORD_MODULES:moduleNames,HLGB_RECORD_RPC_OMITTED_9535:gapNames,
  HLGB_OWNER_EMAIL:'owner@test.invalid',cloudUser:{email:'owner@test.invalid'},
  cloudAccessToken:'synthetic-auth-token',
  db:{orders:[],routePlans:[],labelTemplates:[],operationalWriteoffs:[]},
  hlgbRecordSnapshots:{orders:new Map(),routePlans:new Map(),labelTemplates:new Map(),operationalWriteoffs:new Map()},
  hlgbRecordLastSeen:{},hlgbRecordGlobalLastSeen:'',
  hlgbRecordReadable:new Set(),
  localStorage:{
   getItem:k=>ls.has(k)?ls.get(k):null,
   setItem:(k,v)=>ls.set(k,String(v)),
   removeItem:k=>ls.delete(k)
  },
  console:{warn(){},error(){},info(){}},
  hlgbRecordPendingRead(){try{return JSON.parse(ls.get('hlgb_records_pending_v91')||'null')}catch(_){return null}},
  hlgbRecordPendingAuthoritativeRows917:async()=>[],
  hlgbRecordHydrateData:(module,row)=>({...row.data}),
  hlgbRecordRowValue:(row)=>({...row.data}),
  hlgbRecordClone:x=>JSON.parse(JSON.stringify(x)),
  normEmail:x=>String(x||'').trim().toLowerCase(),
  hlgbRecordId:(module,row)=>String(row?.id??row?.__hlgbId??''),
  hlgbRecordDataEqual:(a,b)=>JSON.stringify(a)===JSON.stringify(b),
  hlgbRecordLocalMap:function(module){return new Map((ctx.db[module]||[]).map(x=>[String(x.id),x]))},
  hlgbPendingExplicitRestore917:()=>false,
  hlgbRecordSnapshotRows:function(module,rows){
   ctx.hlgbRecordSnapshots[module]=new Map(rows.map(r=>[String(r.entity_id),
    {data:r.data,deleted_at:r.deleted_at,revision:r.revision,updated_at:r.updated_at}]));
  },
  hlgbApplyRecordRow:()=>false,
  document:{hidden:false,visibilityState:'visible'},
  navigator:{onLine:true}
 };
 ctx.window=ctx;vm.createContext(ctx);
 vm.runInContext(pendingImpl+loadImpl+bundleImpl+incomingImpl,ctx);
 ctx.__storage=ls;
 return ctx;
}
function record(module,id,rev,data,at='2026-11-10T17:13:20.000Z'){
 return {module,entity_id:String(id),revision:rev,updated_at:at,deleted_at:null,data};
}
test('backend paginated whitelist omissions covered by complementary REST read',async()=>{
 const ctx=runtime(),query=[];
 const route=record('routePlans','route-xyz',1,{id:'route-xyz',driver:'Bruno',stops:[{name:'Roseli'}]});
 const label=record('labelTemplates','label-2',2,{id:'label-2',name:'Etiqueta'});
 ctx.cloudRequest=async(path,opts)=>{
  query.push([path,opts.method]);
  if(path==='rpc/hlgb_load_records_page')return {rows:[record('orders','order1',1,{id:'order1'})],has_more:false,server_time:'2026-11-10T17:30:00Z'};
  if(path.includes('module=in.('))return [route,label];
  throw Error('Unexpected '+path);
 };
 const data=await ctx.hlgbRecordLoadDirect(null);
 assert.deepEqual(Array.from(data.rows,r=>r.module).sort(),['labelTemplates','orders','routePlans']);
 assert.equal(query.filter(x=>x[1]==='GET').length,1,'One batched authenticated query, not 10 serial calls');
 assert.match(query[1][0],/routePlans/);
 assert.match(query[1][0],/deleted_at=is.null/);
 assert.equal(data.modules.includes('routePlans'),true);
 assert.equal(data.modules.includes('operationalWriteoffs'),true);
 assert.equal(ctx.__storage.size,0);
});
test('incremental catchup also retrieves updates from omitted modules',async()=>{
 const ctx=runtime();const q=[];
 ctx.cloudRequest=async(path,opts)=>{
  q.push(path);
  if(path==='rpc/hlgb_load_records_page')return {rows:[],has_more:false};
  if(path.includes('module=in.('))return [record('routePlans','r2',3,{id:'r2',stops:[]})];
  throw Error('Unexpected '+path);
 };
 const rows=(await ctx.hlgbRecordLoadDirect('2026-11-10T15:00:00.000Z')).rows;
 assert.equal(rows.length,1);
 assert.match(q[1],/updated_at=gte/);
 assert.equal(rows[0].entity_id,'r2');
});
test('REST supplement failure is never silently interpreted as no routes',async()=>{
 const ctx=runtime();
 ctx.cloudRequest=async(path)=>{
  if(path==='rpc/hlgb_load_records_page')return {rows:[record('orders','o1',1,{id:'o1'})],has_more:false};
  throw Error('Network failure on missing module');
 };
 await assert.rejects(()=>ctx.hlgbRecordLoadDirect(null),/Network failure/);
});
test('full load never overwrites a locally pending route while loading new remote route',async()=>{
 const ctx=runtime();
 const local={id:'route-pending',driver:'Operador Safari',stops:[{name:'Roseli'}]};
 ctx.db.routePlans=[local];
 ctx.__storage.set('hlgb_durable_wal_v1',JSON.stringify({entries:{
  'routePlans|route-pending':{module:'routePlans',id:'route-pending',opId:'op1',data:local}
 }}));
 const remote=[
 record('routePlans','route-pending',4,{id:'route-pending',driver:'Chrome anterior',stops:[]}),
 record('routePlans','route-other',2,{id:'route-other',driver:'Outro computador',stops:[]})];
 ctx.hlgbRecordLoadDirect=async()=>({modules:ctx.HLGB_RECORD_MODULES.slice(),rows:remote,server_time:''});
 await ctx.hlgbRecordLoadBundle({preserveLocal:false,since:null});
 assert.equal(ctx.db.routePlans.find(x=>x.id==='route-pending').driver,'Operador Safari');
 assert.equal(ctx.db.routePlans.find(x=>x.id==='route-other').driver,'Outro computador');
 assert.equal(JSON.parse(ctx.__storage.get('hlgb_durable_wal_v1')).entries['routePlans|route-pending'].opId,'op1');
});
test('realtime/incremental cannot replace a different local edit that is queued',()=>{
 const ctx=runtime();
 const local={id:'route-edit',driver:'Safari',stops:[{name:'Luana'}]};
 ctx.db.routePlans=[local];
 ctx.hlgbRecordSnapshots.routePlans.set('route-edit',{revision:1,updated_at:'2026-11-10T15:00:00Z'});
 ctx.__storage.set('hlgb_records_pending_v91',JSON.stringify({modules:{routePlans:[{id:'route-edit',deleted:false,data:local}]}}));
 assert.equal(ctx.hlgbApplyRecordRow(record('routePlans','route-edit',2,{id:'route-edit',driver:'Chrome'})),false);
 assert.equal(ctx.db.routePlans[0].driver,'Safari');
 assert.equal(ctx.window.__HLGB_SYNC_PROTECTED_INCOMING_9535,1);
 ctx.__storage.delete('hlgb_records_pending_v91');
 assert.equal(ctx.hlgbApplyRecordRow(record('routePlans','route-edit',2,{id:'route-edit',driver:'Chrome'})),true);
 assert.equal(ctx.db.routePlans[0].driver,'Chrome');
});
test('server tombstone still wins against unsafe local resurrecting copy',()=>{
 const ctx=runtime();
 ctx.db.orders=[{id:'old',model:'Archived'}];
 ctx.__storage.set('hlgb_durable_wal_v1',JSON.stringify({entries:{
  'orders|old':{module:'orders',id:'old',opId:'old-op'}
 }}));
 const tomb={...record('orders','old',12,{id:'old'}),deleted_at:'2026-11-10T15:00:00Z'};
 assert.equal(ctx.hlgbApplyRecordRow(tomb),true);
 assert.equal(ctx.db.orders.length,0);
 assert.ok(ctx.__storage.get('hlgb_durable_wal_v1'),'WAL still preserved for remote-proof reconciliation');
});
test('runtime includes routing, operational writeoffs and all documented gap modules',()=>{
 for(const m of [...gapNames,'operationalWriteoffs'])assert.ok(moduleNames.includes(m),m+' missing in browser module list');
 assert.equal(gapNames.length,10);
 assert.match(app,/table:'hlgb_records'/);
});
function syncRecoveryRuntime(editing=false){
 const store=new Map(),call=[];
 store.set('hlgb_records_pending_v91',JSON.stringify({modules:{orders:[{id:'1',data:{id:'1',name:'pending'}}]}}));
 const win={};const appShell={};const activeInput={tagName:'INPUT',id:'otherSearch',closest(selector){return selector==='#appShell'?appShell:null}};
 const doc={
  hidden:false,visibilityState:'visible',activeElement:editing?activeInput:null,
  documentElement:{dataset:{}},
  getElementById:id=>id==='appShell'?appShell:null,
  querySelector:sel=>sel==='#appShell .page.active'?{id:'pedidos'}:null,
  addEventListener(){}
 };
 const ctx={window:win,document:doc,navigator:{onLine:true},
  hlgbRecordReady:true,hlgbRealtimeState:'SUBSCRIBED',cloudAccessToken:'fake',
  hlgbRecordGlobalLastSeen:'2026-11-10T17:00:00Z',
  hlgbRecordLastSeen:{orders:'2026-11-10T17:00:00Z'},
  hlgbRecordSnapshots:{orders:new Map([['1',{revision:1,updated_at:'2026-11-10T17:00:00Z'}]])},
  localStorage:{getItem:k=>store.get(k)||null,setItem:(k,v)=>store.set(k,v),removeItem:k=>store.delete(k)},
  cloudEnsureFreshSession:async()=>true,hlgbRecordPendingStore(){},
  hlgbNormalizedSyncNow:async()=>false,
  hlgbRecordLoadBundle:async(opts)=>{call.push({load:opts});return {rows:[record('orders','new',2,{id:'new'},'2026-11-10T17:05:00Z')]};},
  setCloudStatus(){},renderOrders(){call.push('render')},
  console:{info(){},warn(){},error(){}},
  setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){},addEventListener(){},
  getComputedStyle:()=>({display:'none'})
 };
 Object.assign(win,ctx);ctx.window=ctx;
 ctx.hlgbRenderIncomingRecord=()=>{call.push('defer-render')};
 vm.createContext(ctx);
 vm.runInContext(recovery,ctx);
 return {ctx,call};
}
test('incremental pull occurs EVEN while normalized local pending queue exists',async()=>{
 const {ctx,call}=syncRecoveryRuntime(false);
 await ctx.hlgbSyncRecovery9301.incrementalSync(true);
 assert.ok(call.some(x=>x.load),'Previously returned flush-only without reading remote data');
 assert.equal(ctx.hlgbSyncRecovery9301.status().lastResult.kind,'incremental');
});
test('while an input is focused, pull still occurs but redraw is deferred',async()=>{
 const {ctx,call}=syncRecoveryRuntime(true);
 await ctx.hlgbSyncRecovery9301.incrementalSync(true);
 assert.ok(call.some(x=>x.load),'Focused filter must not block cloud read');
 assert.ok(call.includes('defer-render'),'Focused input must prevent screen jumping');
 assert.ok(!call.includes('render'));
});


test('full bundle indexes rows once and hydrates only records needed by the merge',async()=>{
 const ctx=runtime();let maps=0,hydrated=0;
 const originalMap=ctx.hlgbRecordLocalMap,originalValue=ctx.hlgbRecordRowValue;
 ctx.hlgbRecordLocalMap=m=>{maps++;return originalMap(m)};
 ctx.hlgbRecordRowValue=(row,module)=>{hydrated++;return originalValue(row,module)};
 ctx.db.orders=[{id:'pending',name:'local draft'},{id:'local-only',name:'new'}];
 ctx.__storage.set('hlgb_records_pending_v91',JSON.stringify({modules:{orders:[{id:'pending',data:ctx.db.orders[0]}]}}));
 const rows=[record('products','p',1,{id:'p'}),record('orders','pending',2,{id:'pending',name:'remote'}),
  record('orders','new',1,{id:'new'}),{...record('orders','deleted',3,{id:'deleted'}),deleted_at:'2026-11-12T00:00:00Z'}];
 ctx.hlgbRecordLoadDirect=async()=>({modules:['orders','products'],rows,server_time:''});
 const result=await ctx.hlgbRecordLoadBundle({preserveLocal:true});
 assert.equal(maps,2,'one local map per readable module');
 assert.equal(hydrated,2,'do not clone pending remote data or tombstones for UI');
 assert.deepEqual(Array.from(ctx.db.orders,x=>x.id),['pending','local-only','new']);
 assert.equal(ctx.db.orders[0].name,'local draft');
 assert.equal(ctx.hlgbRecordSnapshots.orders.get('pending').data.name,'remote');
 assert.equal(ctx.hlgbRecordSnapshots.orders.get('deleted').deleted_at,'2026-11-12T00:00:00Z');
 assert.equal(result.rows.length,4);
 assert.equal(ctx.db.products[0].id,'p');
 assert.ok(ctx.__storage.has('hlgb_records_pending_v91'));
});

test('pending authoritative reads use at most four parallel GETs, preserve order and reject partial batches',async()=>{
 const ctx=runtime();
 vm.runInContext(grab('async function hlgbRecordPendingAuthoritativeRows917(){','async function hlgbRecordLoadDirect('),ctx);
 ctx.__storage.set('hlgb_records_pending_v91',JSON.stringify({modules:{
  orders:[...Array.from({length:9},(_,i)=>({id:String(i)})),{id:'0'},{id:'deleted-local',deleted:true}],
  finance:[{id:'a,b'},{id:'missing'}],unknown:[{id:'excluded'}]
 }}));
 let running=0,peak=0,reads=[];
 ctx.cloudRequest=async(path,options)=>{
  assert.equal(options.method,'GET');reads.push(path);running++;peak=Math.max(peak,running);
  await Promise.resolve();running--;
  const id=decodeURIComponent(path.match(/entity_id=eq\.([^&]+)/)[1]);
  return id==='missing'?[]:[{entity_id:id,deleted_at:id==='0'?'2026-11-12':null}];
 };
 const rows=await ctx.hlgbRecordPendingAuthoritativeRows917();
 assert.equal(peak,4);assert.equal(reads.length,11);
 assert.deepEqual(Array.from(rows,x=>x.entity_id),['0','1','2','3','4','5','6','7','8','a,b']);
 assert.equal(rows[0].deleted_at,'2026-11-12');
 assert.ok(reads.some(x=>x.includes('entity_id=eq.a%2Cb')));
 let attempted=0,settled=0;
 ctx.cloudRequest=async path=>{attempted++;await Promise.resolve();settled++;if(path.includes('entity_id=eq.1&'))throw Error('Network failure');return []};
 await assert.rejects(()=>ctx.hlgbRecordPendingAuthoritativeRows917(),/Network failure/);
 assert.equal(attempted,4);assert.equal(settled,4);
 assert.ok(ctx.__storage.has('hlgb_records_pending_v91'));
 ctx.__storage.delete('hlgb_records_pending_v91');
 assert.equal((await ctx.hlgbRecordPendingAuthoritativeRows917()).length,0);
 assert.equal(attempted,4);
});

test('full recovery continues cloud reads without replacing an active form',async()=>{
 const {ctx,call}=syncRecoveryRuntime(true);
 await ctx.hlgbSyncRecovery9301.fullSync('manual',true);
 assert.ok(call.some(x=>x.load),'full read must still happen');
 assert.ok(call.includes('defer-render'),'full refresh must use existing incoming render guard');
 assert.ok(!call.includes('render'));
 assert.equal(ctx.hlgbSyncRecovery9301.status().lastResult.kind,'full');
});
test('a form focused during a full cloud read is also protected',async()=>{
 const {ctx,call}=syncRecoveryRuntime(false);
 const original=ctx.hlgbRecordLoadBundle;
 ctx.hlgbRecordLoadBundle=async opts=>{
  const out=await original(opts);
  ctx.document.activeElement={tagName:'TEXTAREA',id:'draft',closest:()=>ctx.document.getElementById('appShell')};
  return out;
 };
 await ctx.hlgbSyncRecovery9301.fullSync('login',true);
 assert.ok(call.includes('defer-render'));
 assert.ok(!call.includes('render'));
});
test('full recovery still redraws the active page when no form is being edited',async()=>{
 const {ctx,call}=syncRecoveryRuntime(false);
 await ctx.hlgbSyncRecovery9301.fullSync('manual',true);
 assert.ok(call.some(x=>x.load));
 assert.ok(call.includes('render'));
 assert.ok(!call.includes('defer-render'));
});

test('malformed RPC pages fall back rather than replacing local data with an incomplete snapshot',async()=>{
 const scenarios=[{error:'invalid response'},{rows:[]},{rows:[record('orders','partial',1,{id:'partial'})],has_more:true,server_time:'stale'}];
 for(const packet of scenarios){
  const ctx=runtime(),requests=[];
  ctx.cloudRequest=async path=>{requests.push(path);return path==='rpc/hlgb_load_records_page'?packet:[record('orders','remote',1,{id:'remote'})]};
  const out=await ctx.hlgbRecordLoadDirect(null);
  assert.deepEqual(Array.from(out.rows,r=>r.entity_id),['remote']);
  assert.equal(requests.length,2);
  assert.match(requests[1],/order=updated_at\.asc,module\.asc,entity_id\.asc/);
  assert.notEqual(out.server_time,'stale');
 }
});
test('valid RPC pages include the entire result and valid empty page is not an error',async()=>{
 const ctx=runtime(),requests=[];
 ctx.HLGB_RECORD_RPC_OMITTED_9535=[];
 ctx.cloudRequest=async(path,opts)=>{
  assert.equal(path,'rpc/hlgb_load_records_page');
  const {p_offset}=JSON.parse(opts.body);requests.push(p_offset);
  const count=p_offset===0?500:1;
  return {rows:Array.from({length:count},(_,i)=>record('orders',String(p_offset+i),1,{id:String(p_offset+i)})),has_more:p_offset===0};
 };
 const out=await ctx.hlgbRecordLoadDirect(null);
 assert.equal(out.rows.length,501);assert.deepEqual(requests,[0,500]);
 ctx.cloudRequest=async()=>({rows:[],has_more:false});
 assert.equal((await ctx.hlgbRecordLoadDirect(null)).rows.length,0);
});
test('malformed RPC and REST cannot replace the local module with an empty list',async()=>{
 const ctx=runtime();
 ctx.db.orders=[{id:'local'}];
 ctx.cloudRequest=async()=>({error:'bad payload'});
 await assert.rejects(()=>ctx.hlgbRecordLoadBundle({preserveLocal:false}),/lista válida/);
 assert.equal(ctx.db.orders[0].id,'local');
});

test('full merge reads the normalized queue once per module and preserves explicit restore and WAL identities',async()=>{
 const ctx=runtime();let reads=0;
 const original=ctx.hlgbRecordPendingRead;
 ctx.hlgbRecordPendingRead=()=>{reads++;return original()};
 ctx.db.orders=[{id:'pending',name:'local'},{id:'restore',name:'local restore'}];
 ctx.__storage.set('hlgb_records_pending_v91',JSON.stringify({modules:{orders:[
  {id:'pending',data:{id:'pending'}},{id:'restore',data:{restore:true}}
 ]}}));
 ctx.__storage.set('hlgb_durable_wal_v1',JSON.stringify({entries:{'products|p':{module:'products',id:'p'}}}));
 ctx.hlgbPendingExplicitRestore917=d=>d?.restore===true;
 assert.ok(ctx.hlgbRecordPendingIdentitySet9535().has('products::p'));
 assert.equal(reads,1);
 ctx.hlgbRecordLoadDirect=async()=>({modules:['orders','products'],rows:[
  record('orders','pending',2,{id:'pending',name:'remote'}),
  {...record('orders','restore',2,{id:'restore'}),deleted_at:'2026-12-04'},
  record('orders','new',1,{id:'new'})
 ],server_time:''});
 reads=0;
 await ctx.hlgbRecordLoadBundle({preserveLocal:true});
 assert.equal(reads,2,'normalized queue read once per module');
 assert.deepEqual(Array.from(ctx.db.orders,x=>x.id),['pending','restore','new']);
 assert.equal(ctx.db.orders[0].name,'local');
 assert.ok(ctx.__storage.has('hlgb_records_pending_v91'));
});

function schedulerRuntime(){
 const start=recovery.indexOf('function canUseBootIncremental10004('),end=recovery.indexOf('function installOrdersOpenCatchup(',start);
 assert.ok(start>=0&&end>start);
 const tasks=new Map(),calls=[];let id=0;
 const ctx={scheduledFullTimer:null,scheduledFull:null,scheduledFullCoalesced:0,catchupCoveredByFull:0,retryTimer:null,busy:false,lastReason:'',
  navigator:{onLine:true},document:{visibilityState:'visible'},loggedIn:()=>true,token:()=> 'synthetic-token',ready:()=>true,currentCursor:()=>'2026-12-07T12:00:00Z',pendingCounts:()=>({indexedDbVerified:false,records:0,wal:0}),realtimeState:()=> 'SUBSCRIBED',window:{},
  setTimeout(fn){tasks.set(++id,fn);return id},clearTimeout(i){tasks.delete(i)},
  fullSync:async(reason,force)=>calls.push([reason,force]),activePage:()=>'',skipRecentAutomatic:()=>false,
  incrementalSync:async()=>calls.push(['incremental'])};
 vm.createContext(ctx);vm.runInContext(recovery.slice(start,end),ctx);
 const drain=()=>{for(const [i,fn] of [...tasks])if(tasks.delete(i))fn()};
 return {ctx,calls,tasks,drain};
}
test('login and online full verification cannot be canceled by focus events',()=>{
 const {ctx,calls,drain}=schedulerRuntime();
 ctx.scheduleCatchup('pageshow');ctx.scheduleFull('login',250,true);ctx.scheduleCatchup('focus');ctx.scheduleFull('online',250,true);drain();
 assert.deepEqual(calls,[['login',true]]);
 assert.equal(ctx.scheduledFullCoalesced,1);assert.equal(ctx.catchupCoveredByFull,1);
});
test('scheduled full verification waits for active synchronization rather than overlapping',()=>{
 const {ctx,calls,tasks,drain}=schedulerRuntime();
 ctx.busy=true;ctx.scheduleFull('login');ctx.scheduleCatchup('visible');drain();
 assert.equal(calls.length,0);assert.equal(tasks.size,0);assert.ok(ctx.scheduledFull);
 ctx.busy=false;ctx.resumeScheduledFull();drain();
 assert.deepEqual(calls,[['login',true]]);
 assert.match(recovery,/finally\{busy=false;resumeScheduledFull\(\);snapshotState\(\)\}/);
});
test('hidden or offline session retains one scheduled full read until visibility or reconnect',()=>{
 for(const mode of ['hidden','offline']){
  const {ctx,calls,tasks,drain}=schedulerRuntime();
  ctx.scheduleFull('login');
  if(mode==='hidden')ctx.document.visibilityState='hidden';else ctx.navigator.onLine=false;
  drain();assert.ok(ctx.scheduledFull);assert.equal(calls.length,0);assert.equal(tasks.size,0);
  ctx.document.visibilityState='visible';ctx.navigator.onLine=true;ctx.scheduleCatchup('visible');drain();
  assert.deepEqual(calls,[['login',true]]);assert.equal(ctx.scheduledFull,null);
 }
});
test('logged out session cannot run a scheduled full verification',()=>{
 const {ctx,calls,drain}=schedulerRuntime();
 ctx.scheduleFull('login');ctx.loggedIn=()=>false;drain();
 assert.equal(calls.length,0);assert.equal(ctx.scheduledFull,null);
 assert.match(recovery,/hlgb:logout[^\n]+scheduledFull=null/);
});

test('module recovery requests join the scheduled full synchronization',()=>{
 const {ctx,calls,drain}=schedulerRuntime();
 ctx.token=()=> 'synthetic-token';ctx.sid=String;
 assert.equal(ctx.requestRecovery('hub',500),true);
 assert.equal(ctx.requestRecovery('transport',80),true);
 ctx.scheduleCatchup('focus');drain();
 assert.deepEqual(calls,[['recovery-hub',true]]);
 ctx.token=()=>'';assert.equal(ctx.requestRecovery('no-auth'),false);
});

test('clean full load skips old local indexing, but pending or preserve mode retains it',async()=>{
 const ctx=runtime();let maps=0;const orig=ctx.hlgbRecordLocalMap;ctx.hlgbRecordLocalMap=m=>{maps++;return orig(m)};
 ctx.db.orders=[{id:'old'}];ctx.hlgbRecordLoadDirect=async()=>({modules:['orders'],rows:[record('orders','new',1,{id:'new'})]});
 await ctx.hlgbRecordLoadBundle({preserveLocal:false,since:null});assert.equal(maps,0);assert.deepEqual(Array.from(ctx.db.orders,r=>r.id),['new']);
 ctx.__storage.set('hlgb_records_pending_v91',JSON.stringify({modules:{orders:[{id:'new',data:{id:'new',name:'local edit'}}]}}));ctx.db.orders=[{id:'new',name:'local edit'}];
 await ctx.hlgbRecordLoadBundle({preserveLocal:false,since:null});assert.equal(maps,1);assert.equal(ctx.db.orders[0].name,'local edit');
 ctx.__storage.clear();await ctx.hlgbRecordLoadBundle({preserveLocal:true,since:null});assert.equal(maps,2);
});
test('duplicate and older revisions skip all local identity scans',()=>{
 const ctx=runtime();const at='2026-11-10T17:13:20.000Z';ctx.db.orders=Array.from({length:2000},(_,i)=>({id:String(i)}));ctx.hlgbRecordSnapshots.orders.set('1999',{revision:4,updated_at:at,deleted_at:null});let scans=0;const old=ctx.hlgbRecordId;ctx.hlgbRecordId=(...args)=>{scans++;return old(...args)};
 assert.equal(ctx.hlgbApplyRecordRow(record('orders','1999',4,{id:'1999'},at)),false);assert.equal(ctx.hlgbApplyRecordRow(record('orders','1999',3,{id:'1999'},at)),false);assert.equal(scans,0);
 assert.equal(ctx.hlgbApplyRecordRow(record('orders','1999',5,{id:'1999',name:'updated'},'2026-11-10T17:14:20.000Z')),true);assert.equal(scans,2000);assert.equal(ctx.db.orders[1999].name,'updated');
});
