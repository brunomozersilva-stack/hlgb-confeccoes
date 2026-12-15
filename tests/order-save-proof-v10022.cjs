'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict'),test=require('node:test');
const src=fs.readFileSync('release-order-save-proof-v10022.js','utf8');
const order={id:1797353834999,orderNumber:81,client:'Cliente teste',clientId:123,date:'2026-12-15',priority:'Padrão',qty:3920,total:32990,grade:[{productId:1,color:'Preto',size:'P',qty:420},{productId:2,color:'Rubi',size:'M',qty:3500}]};
const clone=o=>JSON.parse(JSON.stringify(o));
function fixture(){
 const mem=new Map(),remote=new Map(),db={orders:[],config:{}},calls={writes:0,reads:0};
 const controls={offline:false,failAfterWrite:false,wrongGrade:false,occupied:false,quota:false};
 const localStorage={get length(){return mem.size},key:i=>[...mem.keys()][i],getItem:k=>mem.get(k)||null,setItem:(k,v)=>{if(controls.quota)throw Error('quota');mem.set(k,v)},removeItem:k=>mem.delete(k)};
 const window={__HLGB_AUTH_READY:true,cloudUser:{id:'u1'},addEventListener(){},cloudEnsureFreshSession:async()=>!controls.offline,
 cloudRequest:async(path,opt)=>{assert.equal(opt.method,'GET');calls.reads++;if(path.includes('data->>orderNumber'))return controls.occupied?[{entity_id:'other'}]:[];const row=remote.get(String(order.id));return row?[clone(row)]:[]},
 hlgbRecordRpcSave:async(module,id,payload,rev,deleted)=>{assert.equal(module,'orders');assert.equal(rev,0);assert.equal(deleted,false);calls.writes++;assert.equal(mem.size,1,'copy exists before sending');assert.equal(db.orders.length,0,'no local order/cut before remote confirmation');const data=clone(payload);if(controls.wrongGrade)data.grade[0].color='Branco';remote.set(id,{module,entity_id:id,data,revision:1,deleted_at:null});if(controls.failAfterWrite)throw Error('connection lost after server committed');return {applied:true}},
 hlgbApplyRecordRow:row=>{db.orders.push(clone(row.data));return true}};
 const ctx={window,document:{addEventListener(){},getElementById(){return null}},db,localStorage,canOpenPage:()=>true,hlgbRecordCanWrite:()=>true,localSaveOnly(){},setTimeout(){},setInterval(){},console};
 vm.runInNewContext(src,ctx);
 return {api:window.hlgbNewOrderProof10022,window,db,mem,remote,calls,controls};
}
test('order with all models is confirmed and exposed only after readback',async()=>{const x=fixture();await x.api.confirmOrder(order);assert.equal(x.db.orders[0].qty,3920);assert.equal(x.calls.writes,1);assert.equal(x.mem.size,0);assert.equal(x.db.config.nextOrderNumber,82)});
test('offline leaves an exact draft outside active orders; retry same identity',async()=>{const x=fixture();x.controls.offline=true;await assert.rejects(x.api.confirmOrder(order),/Conexão indisponível/);assert.equal(x.api.list()[0].order.qty,3920);assert.equal(x.calls.writes,0);assert.equal(x.db.orders.length,0);x.controls.offline=false;await x.api.confirmOrder(order);assert.equal(x.calls.writes,1)});
test('ACK lost after commit: readback of the same identity prevents a second write',async()=>{const x=fixture();x.controls.failAfterWrite=true;await assert.rejects(x.api.confirmOrder(order),/connection lost/);assert.equal(x.mem.size,1);assert.equal(x.db.orders.length,0);x.controls.failAfterWrite=false;await x.api.confirmOrder(order);assert.equal(x.calls.writes,1);assert.equal(x.db.orders.length,1)});
test('wrong readback, occupied number and storage failure never confirm',async()=>{let x=fixture();x.controls.wrongGrade=true;await assert.rejects(x.api.confirmOrder(order),/releitura/);assert.equal(x.mem.size,1);assert.equal(x.db.orders.length,0);x=fixture();x.controls.occupied=true;await assert.rejects(x.api.confirmOrder(order),/ocupado/);assert.equal(x.calls.writes,0);assert.equal(x.mem.size,1);x=fixture();x.controls.quota=true;await assert.rejects(x.api.confirmOrder(order),/quota/);assert.equal(x.calls.writes,0)});
test('draft cannot be altered on retry or read from a different user',async()=>{const x=fixture();x.controls.offline=true;await assert.rejects(x.api.confirmOrder(order));const changed=clone(order);changed.total=1;await assert.rejects(x.api.confirmOrder(changed),/cópia anterior/);x.window.cloudUser={id:'u2'};assert.equal(x.api.list().length,0);assert.equal(x.calls.writes,0)});
test('canonical loader and both original creation forms call the same protection',()=>{const loader=fs.readFileSync('app-stable3.html','utf8'),app=fs.readFileSync('app9240.html','utf8');assert(loader.includes("'release-order-save-proof-v10022.js'"));assert(app.includes('await window.hlgbNewOrderProof10022.confirmOrder(draft)'));assert(app.includes('await window.hlgbNewOrderProof10022.confirmOrder(o)'))});
