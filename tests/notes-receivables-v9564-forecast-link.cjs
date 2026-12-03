'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm');
const context={window:{db:{},addEventListener(){}},document:{readyState:'complete',getElementById(){return null},addEventListener(){}},setTimeout(){},console,Date};
vm.createContext(context);vm.runInContext(fs.readFileSync('release-notes-receivables-v9564.js','utf8'),context);
const api=context.window.hlgbNotesReceivables9564;
const rec=(module,id,data,revision=1)=>({module,entity_id:id,revision,deleted_at:null,data:{id,...data}});
const n=rec('projectionInvoices','n',{clientId:'c',value:100,paid:20,remaining:80,status:'Parcial',issueDate:'2026-11-01',dueDate:'2026-12-01',items:[],paymentHistory:[{id:'old',value:20}]},3);
const t=rec('finance','t',{clientId:'c',projectionInvoiceId:'n',value:100,paid:20,remaining:80,status:'Parcial',dueDate:'2026-12-01'},4);
const h=rec('hubFinanceEntries','h',{flow:'Entrada',status:'Previsto',value:80,date:'2026-12-01'},2);
const input={clientId:'c',noteId:'n',hubId:'h',reason:'Origem conferida',evidence:'Documento 123',confirmed:true,pendingObserved:true,pendingIds:[],records:[n,t,h],hubRows:[h.data]};
const before=JSON.stringify(input),v=api.forecastLinkReview9815(input,true);
assert.equal(v.state,'link-review-only');assert.equal(v.candidate.amountCents,8000);assert.equal(v.candidate.hubRevision,2);assert.equal(v.canWrite,false);assert.equal(v.hubReconciled,false);assert.equal(JSON.stringify(input),before);
assert.equal(api.forecastLinkReview9815(input,false).reason,'permission');assert.equal(api.forecastLinkReview9815({...input,confirmed:false},true).reason,'input');assert.equal(api.forecastLinkReview9815({...input,pendingIds:['finance::t']},true).reason,'records-or-sync');
for(const changes of [{value:70},{status:'Realizado'},{date:'2026-12-02'},{realizedAt:'2026-11-20'}])assert.equal(api.forecastLinkReview9815({...input,records:[n,t,{...h,data:{...h.data,...changes}}]},true).reason,'forecast-shape');
assert.equal(api.forecastLinkReview9815({...input,hubRows:[h.data,{id:'other',sourceId:'t'}]},true).reason,'competing-link');
assert.equal(api.forecastLinkReview9815({...input,records:[n,t,{...h,data:{...h.data,sourceId:'t'}}]},true).reason,'already-marked');
(async()=>{const deps={allowed:()=>true,pending:async()=>[],canonical:()=>[n.data],read:async(m)=>m==='projectionInvoices'?[n]:m==='finance'?[t]:[h],hubs:async()=>[h]};assert.equal((await api.forecastLinkCloud9815(input,deps)).state,'link-review-only');assert.equal((await api.forecastLinkCloud9815(input,{...deps,hubs:async()=>[{...h,revision:3}]})).reason,'hub-changed');console.log('PASS explicit forecast review, no guessed links, no writes')})().catch(e=>{console.error(e);process.exitCode=1});

const alloc=[{noteId:'n',titleId:'t',titleRevision:4,beforeCents:8000}];
const coverage=(hs=[h],ps=[],ts=[t])=>api.forecastCoverage9974(alloc,ts,hs,ps);
assert.equal(coverage().rows[0].state,'one-candidate-review');
assert.equal(coverage([]).rows[0].state,'no-exact-candidate');
assert.equal(coverage([h,rec('hubFinanceEntries','j',{flow:'Entrada',status:'Previsto',value:80,date:'2026-12-01'})]).rows[0].state,'multiple-candidates-review');
assert.equal(coverage([h],['hubFinanceEntries::h']).rows[0].state,'no-exact-candidate');
assert.equal(coverage([h],['finance::t']).state,'unavailable');
assert.equal(coverage([{...h,data:{...h.data,sourceId:'t'}}]).rows[0].state,'existing-link-review');
assert.equal(coverage([h],[],[{...t,revision:5}]).state,'unavailable');
assert.equal(coverage([{...h,data:{...h.data,value:81}}]).rows[0].state,'no-exact-candidate');
assert.equal(coverage().canWrite,false);

const groupReport={"state":"preflight-only","clientId":"c","amountCents":3000,"allocations":[{"noteId":"n1","titleId":"t1","noteRevision":1,"titleRevision":2,"beforeCents":1000,"amountCents":1000,"afterCents":0},{"noteId":"n2","titleId":"t2","noteRevision":1,"titleRevision":2,"beforeCents":2000,"amountCents":2000,"afterCents":0}]},groupHub={"module":"hubFinanceEntries","entity_id":"h","revision":2,"deleted_at":null,"data":{"id":"h","flow":"Entrada","status":"Previsto","value":30}};
const group=(h=groupHub,r=groupReport,p=[],yes=true)=>api.groupedForecastRequest9975('c',h,r,p,'12345678-1234-4234-8234-123456789012','Doc 123','Conferido manualmente',yes);
assert.equal(group().ok,true);assert.equal(group().params.p_selected.length,2);assert.equal(group({...groupHub,data:{...groupHub.data,value:31}}).ok,false);assert.equal(group({...groupHub,data:{...groupHub.data,status:'Realizado'}}).ok,false);assert.equal(group({...groupHub,data:{...groupHub.data,clientForecastGroupV9975:{}}}).ok,false);assert.equal(group(groupHub,groupReport,['finance::t1']).ok,false);assert.equal(group(groupHub,groupReport,[],false).ok,false);assert.equal(group(groupHub,{...groupReport,allocations:[{...groupReport.allocations[0],afterCents:100}]}).ok,false);assert.equal(group(groupHub,{...groupReport,allocations:[groupReport.allocations[0],groupReport.allocations[0]]}).ok,false);

const receiptSample={"state":"allocated-notes-compared-only","receivedCents":1500,"allocatedCents":1500,"residualCents":0,"allocations":[{"noteId":"n1","titleId":"t1","noteRevision":1,"titleRevision":1,"amountCents":1000,"beforeCents":1000,"afterCents":0},{"noteId":"n2","titleId":"t2","noteRevision":1,"titleRevision":1,"amountCents":500,"beforeCents":2000,"afterCents":1500}]},receiptForecast={"module":"hubFinanceEntries","entity_id":"f","revision":1,"deleted_at":null,"data":{"id":"f","status":"Previsto","clientForecastGroupV9975":{"request":{"clientId":"c"},"noteIds":["n1","n2"]}}},receiptExisting={"module":"hubFinanceEntries","entity_id":"h","revision":1,"deleted_at":null,"data":{"id":"h","flow":"Entrada","status":"Realizado","value":15,"realizedAt":"2026-11-28"}},receiptRef='12345678-1234-4234-8234-123456789012';
const receipt=(s=receiptSample,f=receiptForecast,h=receiptExisting,yes=true)=>api.receiptRequest9976('c',s,'2026-11-28','PIX','Doc 123',receiptRef,f,h,yes);
assert.equal(receipt().ok,true);assert.equal(receipt().hubId,'h');assert.equal(receipt(receiptSample,null,null).hubId,'client-receipt-'+receiptRef);assert.equal(receipt({...receiptSample,residualCents:10}).ok,false);assert.equal(receipt(receiptSample,receiptForecast,receiptExisting,false).ok,false);assert.equal(receipt(receiptSample,{...receiptForecast,data:{...receiptForecast.data,clientForecastGroupV9975:{request:{clientId:'c'},noteIds:['n1']}}}).ok,false);assert.equal(receipt(receiptSample,receiptForecast,{...receiptExisting,data:{...receiptExisting.data,value:16}}).ok,false);assert.equal(receipt(receiptSample,receiptForecast,{...receiptExisting,data:{...receiptExisting.data,sourceType:'existing'}}).ok,false);

const residualReport={...receiptSample,receivedCents:1500,allocatedCents:1000,residualCents:500,independentAfterCents:-300,notesAfterCents:0,allocations:[receiptSample.allocations[0]]};
const residualAccount={client_id:'c',revision:1,independent_cents:200};
const residualRequest=(r=residualReport,a=residualAccount)=>api.receiptRequest9976('c',r,'2026-11-28','PIX','Doc 123',receiptRef,null,null,true,a);
assert.equal(residualRequest().ok,true);assert.equal(residualRequest().params.p_amount,1500);assert.equal(residualRequest().params.p_account_before,200);assert.equal(residualRequest().params.p_account_revision,1);assert.equal(residualRequest(residualReport,null).ok,false);assert.equal(residualRequest({...residualReport,notesAfterCents:1}).ok,false);assert.equal(residualRequest(residualReport,{...residualAccount,independent_cents:201}).ok,false);assert.equal(residualRequest({state:'independent-scenario-only',receivedCents:500,residualCents:500,notesAfterCents:0,independentAfterCents:-300}).ok,true);

const mf=(id,noteIds)=>({module:'hubFinanceEntries',entity_id:id,revision:1,deleted_at:null,data:{id,flow:'Entrada',status:'Previsto',clientForecastGroupV9975:{request:{clientId:'c'},noteIds}}});
const chosen=[{noteId:'a'},{noteId:'b'}];assert.equal(api.multiForecasts9977([mf('x',['a']),mf('y',['b'])],'c',chosen).ok,true);assert.equal(api.multiForecasts9977([mf('x',['a']),mf('y',['a','b'])],'c',chosen).ok,false);assert.equal(api.multiForecasts9977([mf('x',['z'])],'c',chosen).ok,false);
