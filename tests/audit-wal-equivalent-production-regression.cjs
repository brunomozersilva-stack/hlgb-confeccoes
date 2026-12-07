'use strict';
const fs=require('fs');
const vm=require('vm');
const assert=require('assert');

const src=fs.readFileSync('release-wal-single-authority-v9339.js','utf8');
new vm.Script(src,{filename:'release-wal-single-authority-v9339.js'});

const store=new Map();
const localStorage={getItem:k=>store.has(k)?store.get(k):null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)};
const pending={id:1793032272043,cutId:1793031962977,orderId:1793031962976,productId:1788434159326,op:'PED-1793031962976',product:'Conjunto Gigi',client:'Dell',color:'',size:'',planned:372,done:0,stage:'Aguardando atribuição',productionLocationId:null,factionId:null,date:'2026-10-26',assignmentSource:true,cutProductKey:'1793031962977:1788434159326',cutEffectiveQtyV9240:true};
const remote={...pending,id:1793032752538,cutEffectiveQtyV9246:true,cutQuantityLinkedV9246:true};

const events={};
const window={__HLGB_AUTH_READY:true,cloudUser:{id:'actor-a'},HLGB_RELEASE_VERSION:'93.48',addEventListener(name,fn){events[name]=fn},hlgb955FlushSilent:async()=>true,hlgbWalConfirmedReplay9333:{version:'93.38',state:{busy:false},run:async()=>true},cloudRequest:async q=>{
  if(q.includes('entity_id=eq.1793032272043'))return [];
  if(q.includes('data->>cutProductKey=eq.'))return [{module:'production',entity_id:'1793032752538',data:remote,deleted_at:null,revision:5,updated_at:'2026-10-26T16:26:22Z'}];
  return [];
}};
// An empty readable database is evidence; an unavailable one is not.
let idbUnavailable=false;
const indexedDB={open(){
 const request={};
 Promise.resolve().then(()=>{
  if(idbUnavailable){request.onerror?.();return}
  request.result={objectStoreNames:{contains:name=>name==='entries'},close(){},
   transaction(store,mode){
    assert.strictEqual(store,'entries');assert.strictEqual(mode,'readonly');
    return {objectStore(){return {getAll(){const get={};Promise.resolve().then(()=>{get.result=[];get.onsuccess?.()});return get}}}};
   }};
  request.onsuccess?.();
 });
 return request;
}};
const context={window,localStorage,indexedDB,navigator:{onLine:true},document:{getElementById:id=>id==='appShell'?{}:null,querySelector:()=>null},getComputedStyle:()=>({display:'block'}),console,structuredClone:global.structuredClone,URL,Promise,Date,JSON,Object,Array,String,Number,Math,encodeURIComponent,setTimeout:()=>1,clearTimeout(){},setInterval:()=>1,clearInterval(){}};
vm.createContext(context);
vm.runInContext(src,context,{filename:'release-wal-single-authority-v9339.js'});

const api=window.hlgbWalSingleAuthority9339;
assert(api,'Autoridade WAL não exposta');
assert.strictEqual(api.sameProductionReplacement(remote,pending),true,'Versão canônica equivalente deveria ser reconhecida');
assert.strictEqual(api.sameProductionReplacement({...remote,done:1},pending),false,'Mudança em quantidade feita deve preservar WAL');
assert.strictEqual(api.sameProductionReplacement({...remote,stage:'Em produção'},pending),false,'Mudança de etapa deve preservar WAL');
assert.strictEqual(api.sameProductionReplacement({...remote,cutProductKey:'outro'},pending),false,'Identidade diferente deve preservar WAL');

store.set('hlgb_durable_wal_v1',JSON.stringify({version:1,entries:{'production|1793032272043':{key:'production|1793032272043',opId:'op-1',module:'production',id:'1793032272043',deleted:false,data:pending}}}));
(async()=>{
  idbUnavailable=true;
  const blocked=await api.pruneConfirmed(true,8);
  assert.strictEqual(blocked.removed,0,'Falha de leitura não autoriza poda');
  assert.strictEqual(blocked.reason,'indexeddb-unavailable');
  assert.strictEqual(store.has('hlgb_durable_wal_v1'),true,'WAL deve permanecer após falha de leitura');
  idbUnavailable=false;
  const result=await api.pruneConfirmed(true,8);
  assert.strictEqual(result.removed,1,'WAL equivalente confirmado deveria ser podado');
  assert.strictEqual(result.equivalent.length,1,'Poda deve registrar substituição equivalente');
  assert.strictEqual(store.has('hlgb_durable_wal_v1'),false,'WAL local deve ficar vazio após confirmação equivalente');
  window.__HLGB_AUTH_READY=true;
  const payment={id:'p1',status:'Pendente',value:155},entry=(id,data)=>({key:'factionPayments|'+id,opId:'op-'+id,module:'factionPayments',id,data,deleted:false});
  const a=entry('p1',payment),b=entry('p2',{id:'p2',status:'Pendente',value:10}),other=entry('p3',{id:'p3',value:9});
  store.set('hlgb_durable_wal_v1',JSON.stringify({entries:{[a.key]:a,[b.key]:b,[other.key]:other}}));
  let queries=0;window.cloudRequest=async(q,o)=>{queries++;assert.equal(o.method,'GET');const id=q.includes('entity_id=eq.p1')?'p1':'p2';return [{module:'factionPayments',entity_id:id,deleted_at:null,revision:1,data:id==='p1'?payment:{...b.data,value:99}}]};
  const target=await api.pruneConfirmedFor([{module:'factionPayments',id:'p1'},{module:'factionPayments',id:'p2'}]);
  assert.equal(target.removed,1);assert.equal(queries,2);assert.deepEqual(Object.keys(JSON.parse(store.get('hlgb_durable_wal_v1')).entries).sort(),[b.key,other.key].sort());
  window.__HLGB_AUTH_READY=false;assert.equal((await api.pruneConfirmedFor([{module:'factionPayments',id:'p2'}])).skipped,true);assert.equal(queries,2);
  window.__HLGB_AUTH_READY=true;
  const original={...a,baseData:{id:'p1',value:10},baseUpdatedAt:'2026-11-01'};
  store.set('hlgb_durable_wal_v1',JSON.stringify({entries:{[a.key]:original}}));
  window.cloudRequest=async()=>{const changed={...original,baseData:{id:'p1',value:20}};store.set('hlgb_durable_wal_v1',JSON.stringify({entries:{[a.key]:changed}}));return [{module:'factionPayments',entity_id:'p1',deleted_at:null,revision:2,data:payment}]};
  assert.equal((await api.pruneConfirmedFor([{module:'factionPayments',id:'p1'}])).removed,0);
  assert.equal(JSON.parse(store.get('hlgb_durable_wal_v1')).entries[a.key].baseData.value,20);
  window.cloudRequest=async()=>{window.cloudUser={id:'actor-b'};return [{module:'factionPayments',entity_id:'p1',deleted_at:null,revision:2,data:payment}]};
  assert.equal((await api.pruneConfirmedFor([{module:'factionPayments',id:'p1'}])).removed,0);
  assert(store.has('hlgb_durable_wal_v1'));
  store.set('hlgb_durable_wal_v1','{broken');let unexpectedReads=0;window.cloudRequest=async()=>{unexpectedReads++;return []};
  assert.equal((await api.pruneConfirmed(true,8)).removed,0);assert.equal(unexpectedReads,0);assert.equal(store.get('hlgb_durable_wal_v1'),'{broken');
  // A persistent conflict in the first eight rows must not starve the rest.
  window.cloudUser={id:'rotation-actor'};
  const batchEntries=Object.fromEntries(Array.from({length:33},(_,i)=>{
   const id='rotation-'+String(i).padStart(2,'0'),e=entry(id,{id,value:i});return [e.key,e];
  }));
  store.set('hlgb_durable_wal_v1',JSON.stringify({entries:batchEntries}));
  const visited=new Set();let readCount=0;
  window.cloudRequest=async(q,o)=>{
   assert.equal(o.method,'GET');readCount++;
   const id=decodeURIComponent(q.match(/entity_id=eq\.([^&]+)/)[1]);
   visited.add(id);return [];
  };
  for(let i=0;i<5;i++){
   const result=await api.pruneConfirmed(true,8);
   assert.equal(result.checked,8);assert.equal(result.removed,0);
  }
  assert.equal(readCount,40);assert.equal(visited.size,33);
  assert.equal(Object.keys(JSON.parse(store.get('hlgb_durable_wal_v1')).entries).length,33);
  window.cloudUser={id:'next-actor'};
  visited.clear();await api.pruneConfirmed(true,8);
  assert(visited.has('rotation-00'),'new actor must begin independent scan');
  console.log('PASS rotation: all 33 pending records reviewed in five bounded scans, none removed without remote proof.');
  // Mesmo usuário após sair e entrar novamente: a prova da sessão anterior expira.
  window.cloudUser={id:'same-actor'};
  store.set('hlgb_durable_wal_v1',JSON.stringify({entries:{[a.key]:a}}));
  window.cloudRequest=async()=>{
   window.__HLGB_AUTH_READY=false;events['hlgb:logout']();
   window.__HLGB_AUTH_READY=true;
   return [{module:'factionPayments',entity_id:'p1',deleted_at:null,revision:1,data:payment}];
  };
  assert.equal((await api.pruneConfirmedFor([{module:'factionPayments',id:'p1'}])).removed,0);
  assert(store.has('hlgb_durable_wal_v1'));
  assert.equal((await api.pruneConfirmed(true,8)).removed,0);
  assert(store.has('hlgb_durable_wal_v1'));
  console.log('OK wal equivalent production and targeted payment proof regression');
})().catch(err=>{console.error(err);process.exitCode=1});
