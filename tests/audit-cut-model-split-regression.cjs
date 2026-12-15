const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','release-cut-model-split.js'),'utf8');
const loader=fs.readFileSync(path.join(__dirname,'..','app-stable3.html'),'utf8');
assert(loader.includes("'release-cut-model-split.js'"));
let saved=[];
const context={console,setTimeout(){return 0},db:{
 orders:[{id:'o1',orderNumber:122,client:'Click Sophia',status:'Aguardando corte',grade:[
  {productId:'p1',color:'Preto',size:'P',qty:100},
  {productId:'p1',color:'Preto',size:'M',qty:200},
  {productId:'p2',color:'Rubi',size:'P',qty:90},
  {productId:'p2',color:'Rubi',size:'M',qty:100}
 ]}],
 products:[{id:'p1',name:'Tanga Nakamura'},{id:'p2',name:'Calcinha Canelada Manu'}],
 cuts:[{id:'parent1',orderId:'o1',client:'Click Sophia',op:'PED-o1',product:'Tanga Nakamura, Calcinha Canelada Manu',pieces:490,status:'Planejado',autoOrderCutV9199:true,plannedCutDate:'2026-10-01'}],
 production:[],cutters:[{id:'ct1',name:'João',active:true}]
},window:{__HLGB_AUTH_READY:false,renderCuts(){},renderDailyCuts(){},addEventListener(){}},document:{getElementById(){return null}},displayOrderNumber:o=>o.orderNumber,
hlgbRecordSaveWithRetry:async(module,id,row)=>{saved.push({module,id,row:JSON.parse(JSON.stringify(row))});return {applied:true,data:JSON.parse(JSON.stringify(row))}},
localSaveOnly(){},alert(){},confirm(){return true},hlgbAfterLogin:null};
context.window.hlgbRecordSaveWithRetry=context.hlgbRecordSaveWithRetry;
context.window.hlgbRecordPendingIdentitySet9535=()=>new Set();
let confirmed=false;
context.window.cloudRequest=async(path,opt)=>{assert.equal(opt.method,'GET');return confirmed?[{module:'orders',entity_id:'o1',data:JSON.parse(JSON.stringify(context.db.orders[0]))},{module:'cuts',entity_id:'parent1',data:JSON.parse(JSON.stringify(context.db.cuts[0]))}]:[]};
context.Set=Set;
vm.createContext(context);vm.runInContext(src,context);
const api=context.window.hlgbCutModelSplit;assert(api);
(async()=>{
 await assert.rejects(api.splitOrder('o1'),/Sessão online/);assert.equal(saved.length,0);
 context.window.__HLGB_AUTH_READY=true;
 await assert.rejects(api.splitOrder('o1'),/não confirmado/);assert.equal(saved.length,0);
 confirmed=true;
 const out=await api.splitOrder('o1');
 assert.equal(out.length,2,'one child cut must be created per product');
 assert.equal(api.splitChildren('o1').length,2);
 const p1=api.splitChildren('o1').find(x=>String(x.productId)==='p1');
 const p2=api.splitChildren('o1').find(x=>String(x.productId)==='p2');
 assert.equal(p1.product,'Tanga Nakamura');assert.equal(p1.pieces,300);assert.equal(p1.originalGrade.length,2);
 assert.equal(p2.product,'Calcinha Canelada Manu');assert.equal(p2.pieces,190);assert.equal(p2.originalGrade.length,2);
 assert.equal(p1.productionLocationId,null);assert.equal(p1.factionId,null,'new model cuts must not inherit destination');
 const parent=context.db.cuts.find(x=>x.id==='parent1');
 assert.equal(parent.modelSplitParentV1,true);assert.equal(parent.hiddenByModelSplitV1,true);
 assert.equal(context.db.orders[0].cutSplitByModelV1,true);
 assert.equal(api.hasCompleteSplit(context.db.orders[0]),true);
 assert(saved.some(x=>x.module==='orders'),'order split flag must be persisted');
 const row=(actions,first='1º')=>({children:[{textContent:first}],dataset:{},style:{display:''},querySelectorAll:()=>actions.map(a=>({getAttribute:()=>a}))});
 const aggregate=row(["editCut('parent1')","finishCut('parent1')"]),child=row(["editCut('"+p1.id+"')"],'PED-o1'),ambiguous=row(["editCut('parent1')","finishCut('"+p1.id+"')"]);
 const root={querySelectorAll:()=>[aggregate,child,ambiguous]};context.document.getElementById=id=>id==='cutTable'?root:null;
 api.hideAggregateRows();assert.equal(aggregate.style.display,'none');assert.equal(child.style.display,'');assert.equal(ambiguous.style.display,'');
 context.db.cuts=context.db.cuts.filter(c=>c.id!==p2.id);api.hideAggregateRows();assert.equal(aggregate.style.display,'','incomplete split restores original row');
 assert.equal(context.window.HLGB_CUT_MODEL_SPLIT_GUARD,'94.12');
 console.log('PASS cut model split v94.12: independent product cuts persist with isolated destinations and complete grades.');
})().catch(e=>{console.error(e);process.exit(1)});
