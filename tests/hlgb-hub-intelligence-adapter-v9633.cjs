const assert=require('node:assert/strict');const api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js');(function tests(api,ok){
 const rows=[{id:1,flow:'Saída',status:'Previsto',date:'2026-11-30',category:'Matéria-prima',value:30000},{id:2,flow:'Entrada',status:'Previsto',date:'2026-11-30',category:'Vendas',value:12000},{id:3,flow:'Saída',status:'Realizado',date:'2026-11-10',realizedAt:'2026-11-23',category:'Funcionários',value:1000,sourceType:'payroll_paid_date_view',sourceId:'2026-10'}];
 const ctx={authenticated:true,financeAllowed:true,payrollAggregateAllowed:true,db:{hubFinanceEntries:rows,payroll:[]},paidDateApi:{rows:a=>a}},o={asOf:'2026-11-23',targetDate:'2026-11-30',historyWeeks:8},before=JSON.stringify(ctx.db),p=(x={},opt=o)=>api.inspect({...ctx,...x},opt);
 ok(p().observations.find(x=>x.category==='Matéria-prima').plannedCents===3000000,'real hub fields');
 ok(p().observations.find(x=>x.category==='Vendas').plannedCents===1200000,'income');
 ok(p().state==='local-observation-only'&&p().comparison.categories.every(x=>x.medianCents===null),'never promote local');
 ok(p().cash.base.every(x=>x.closingCents===null&&x.shortfall===null),'no invented balance');
 ok(p({authenticated:false}).state==='unavailable','auth');
 ok(p({financeAllowed:false}).state==='unavailable','finance permission');
 ok(p({payrollAggregateAllowed:false}).state==='unavailable','payroll permission');
 ok(p({paidDateApi:null}).state==='unavailable','missing source');
 ok(p({paidDateApi:{rows(){throw Error('x')}}}).state==='unavailable','source error');
 ok(p({paidDateApi:{rows(a){a[0].value=999;return a}}}).state==='local-observation-only'&&JSON.stringify(ctx.db)===before,'source receives copy');
 ok(p({db:{...ctx.db,hubFinanceEntries:[...rows,rows[0]]}}).omitted===2,'duplicate excluded');
 ok(p({db:{...ctx.db,hubFinanceEntries:[...rows,{...rows[0],id:4,pendingSync:true}]}}).omitted===1,'pending row');
 ok(p({db:{...ctx.db,hubFinanceEntries:[...rows,{...rows[2],id:4,sourceType:'payroll_month'}]}}).omitted===1,'legacy payroll excluded');
 ok(p({}, {...o,targetDate:'2026-11-23'}).observations.find(x=>x.category==='Funcionários').paidCents===100000,'paid date not due');
 ok(!JSON.stringify(p()).includes('payroll_paid_date_view'),'no individual payroll data');
 ok(JSON.stringify(ctx.db)===before,'immutable');

 const histRows=[...rows,{id:10,flow:'Saída',status:'Realizado',date:'2026-10-01',realizedAt:'2026-11-16',category:'Matéria-prima',value:10000},{id:11,flow:'Saída',status:'Realizado',date:'2026-11-02',realizedAt:'2026-11-09',category:'Matéria-prima',value:5000},{id:12,flow:'Saída',status:'Previsto',date:'2026-11-16',category:'Matéria-prima',value:2000},{id:13,flow:'Entrada',status:'Previsto',date:'2026-11-20',category:'Vendas',value:3000},{id:14,flow:'Saída',status:'Realizado',date:'2026-11-16',realizedAt:'2026-11-16',category:'Frete',value:0},{id:15,flow:'Entrada',status:'Realizado',date:'2026-11-02',realizedAt:'2026-11-09',category:'Vendas',value:6000}];
 const h=p({db:{...ctx.db,hubFinanceEntries:histRows}}),mh=h.recordedHistory.categories.find(x=>x.category==='Matéria-prima');
 ok(h.recordedHistory.state==='observed-incomplete'&&h.recordedHistory.officialBaseline===null,'history no official diagnosis');
 ok(h.recordedHistory.weeks.length===8&&h.recordedHistory.observedWeeks===2,'8 closed weeks local coverage');
 ok(mh.history.find(x=>x.week==='2026-11-16').paidCents===1000000&&mh.history.find(x=>x.week==='2026-11-09').paidCents===500000,'paid-date history');
 ok(mh.history.find(x=>x.week==='2026-11-16').plannedCents===200000,'old planned separate');
 ok(mh.history.find(x=>x.week==='2026-11-02').paidCents===null,'missing week not zero');
 ok(h.recordedHistory.categories.find(x=>x.category==='Frete').history.find(x=>x.week==='2026-11-16').paidCents===0,'explicit zero observed');
 ok(mh.targetPlannedCents===3000000&&mh.targetPaidCents===null&&mh.recordedWeeks===2,'target vs recorded weeks');
 ok(h.recordedHistory.weeks.find(x=>x.week==='2026-11-09').paidInCents===600000,'history income separately');
 ok(h.recordedHistory.overdue.in.amountCents===300000&&h.recordedHistory.overdue.out.amountCents===200000,'past planned obligations');
 ok(h.recordedHistory.actions.some(x=>x.code==='review-history-gaps'&&x.count===6),'history gap review');
 ok(h.recordedHistory.actions.some(x=>x.code==='review-overdue-receipts'),'overdue action');
 ok(h.cash.conservative.length===13&&h.cash.receiptDelayDays===14&&h.cash.conservative.every(x=>x.closingCents===null),'delayed scenario no balance');
 ok(h.cash.base[1].incomingCents===1200000&&h.cash.conservative[3].incomingCents===1200000,'receipts shift');
 ok(p({}, {...o,receiptDelayDays:7}).cash.conservative[2].incomingCents===1200000,'seven day scenario');
 ok(p({}, {...o,receiptDelayDays:99}).state==='unavailable','invalid delay');
 ok(!JSON.stringify(h.recordedHistory).includes('sourceId'),'aggregate no raw origin');
 ok(h.comparison.categories.every(x=>x.medianCents===null),'old official gate preserved');
 ok(mh.observedComparison.medianRecordedCents===null&&mh.observedComparison.signal==='insufficient-observations','two weeks do not establish reference');
 const extended=[...histRows,{id:21,flow:'Saída',status:'Realizado',date:'2026-11-02',realizedAt:'2026-11-02',category:'Matéria-prima',value:8000},{id:22,flow:'Saída',status:'Realizado',date:'2026-10-26',realizedAt:'2026-10-26',category:'Matéria-prima',value:12000}];
 const e=p({db:{...ctx.db,hubFinanceEntries:extended}}),c=e.recordedHistory.categories.find(x=>x.category==='Matéria-prima').observedComparison;
 ok(c.medianRecordedCents===900000&&c.minRecordedCents===500000&&c.maxRecordedCents===1200000&&c.recordedWeeks===4&&c.totalWeeks===8,'partial median, missing weeks not zero');
 ok(c.observedTotalCents===3000000&&c.differenceCents===2100000&&c.signal==='above-recorded-range'&&!c.official,'descriptive comparison, not official baseline');
 ok(e.recordedHistory.officialBaseline===null&&e.comparison.categories.every(x=>x.medianCents===null),'verified gate unchanged');
 const plan=h.cash.commitmentReview,base14=plan.base[1],delay14=plan.delayed[1];
 ok(plan.base.map(x=>x.horizon).join(',')==='7,14,30,91'&&plan.delayed.length===4,'planning horizons');
 ok(plan.overdueReceiptsExcluded===1&&plan.overduePaymentsIncluded===1,'overdue classification');
 ok(base14.incomingCents===1200000&&base14.outgoingCents===3200000&&base14.netObservedCents===-2000000,'observed flow only');
 ok(base14.hypotheticalPeakGapCents===3200000&&delay14.incomingCents===0&&delay14.hypotheticalPeakGapCents===3200000,'payments first, delay stress');
 ok(plan.base.every(x=>x.actualFundingNeedCents===null)&&!plan.canPublish&&!plan.openingBalanceVerified,'no real funding need inferred');
 const priorities=e.weeklyActions,alert=priorities.actions.find(x=>x.code==='review-above-range');
 ok(priorities.state==='partial-local'&&!priorities.canPublish&&priorities.officialDiagnosis===null,'weekly priorities not official health');
 ok(alert.evidence.category==='Matéria-prima'&&alert.evidence.differenceCents===2100000&&alert.evidence.recordedWeeks===4,'action includes observed comparison evidence');
 ok(priorities.actions.some(x=>x.code==='review-overdue-in'&&x.evidence.amountCents===300000),'late receipt evidence');
 ok(priorities.actions.some(x=>x.code==='review-concentration'&&x.evidence.sevenDayTotalCents>0),'due concentration based on scheduled outflows');
 ok(!p().weeklyActions.actions.some(x=>x.code==='review-above-range'),'no anomaly with insufficient historical data');
 const pending=p({pendingEvidence:{state:'observed',ids:['hubFinanceEntries::1']}});
 ok(!pending.observations.some(x=>x.category==='Matéria-prima')&&pending.pendingEvidence.excludedCount===1&&pending.pendingEvidence.remoteConfirmed===false,'known WAL expense excluded, not remote proof');
 const mixed=p({db:{...ctx.db,hubFinanceEntries:[...rows,{...rows[0],value:'invalid'}]}});
 ok(!mixed.observations.some(x=>x.category==='Matéria-prima')&&mixed.omitted===2,'both duplicate IDs excluded even if one invalid');
 const payRows=[{id:'p1',month:'2026-10',paid:true,paidAt:'2026-11-23',paidValue:100},{id:'p2',month:'2026-10',paid:true,paidAt:'2026-11-23',paidValue:200}];
 const legacy={id:'l1',sourceType:'payroll_month',sourceId:'2026-10',flow:'Saída',status:'Realizado',date:'2026-11-23',realizedAt:'2026-11-23',value:300,category:'Funcionários'};
 const pd={rows:(h,p)=>{ok(p.length===0&&!h.some(x=>x.id==='l1'),'no partial month passed to transformer');return h}};
 const blocked=p({db:{hubFinanceEntries:[legacy,rows[0]],payroll:payRows},paidDateApi:pd,pendingEvidence:{state:'observed',ids:['payroll::p1']}});
 ok(blocked.pendingEvidence.blockedPayrollMonths===1&&!blocked.observations.some(x=>x.category==='Funcionários'),'pending payroll excludes entire competence');
 ok(p().pendingEvidence.state==='incomplete','missing pending snapshot not clean');

 const ph=h.plannerObligations;
 ok(ph.state==='partial-local'&&!ph.remoteConfirmed&&!ph.coverageVerified&&!ph.canWrite,'planner source remains partial');
 ok(ph.entries.length===3&&ph.entries.find(x=>x.reference==='hub:12').date==='2026-11-23'&&ph.entries.find(x=>x.reference==='hub:12').originalDate==='2026-11-16','overdue outflow simulated today only');
 ok(ph.overdueReceipts.length===1&&ph.overdueReceipts[0].reference==='hub:13'&&!ph.entries.some(x=>x.reference==='hub:13'),'overdue receipt excluded until confirmed date');
 ok(!ph.entries.some(x=>x.reference==='hub:3')&&ph.entries.every(x=>!Object.hasOwn(x,'origin')),'settled rows and internal origins excluded');
 ok(pending.plannerObligations.pendingState==='observed'&&!pending.plannerObligations.entries.some(x=>x.reference==='hub:1'),'pending rows excluded from planner');
 ok(mixed.plannerObligations.omitted===2&&!mixed.plannerObligations.entries.some(x=>x.reference==='hub:1'),'duplicates excluded from planner');
 ok(!p({financeAllowed:false}).plannerObligations,'no planner records without permission');
 const empty=p({db:{hubFinanceEntries:[],payroll:[]}}).cash.commitmentReview;
 ok(empty.base.every(x=>x.hypotheticalPeakGapCents===null&&x.activeDays===0),'missing obligations not proof of no gap');

})(api,(v,m)=>{assert.ok(v,m);console.log('PASS',m)});

(function timingEvidence(){
 const rows=[{id:'a',flow:'Entrada',status:'Realizado',date:'2026-11-09',realizedAt:'2026-11-10',category:'Vendas',value:100},{id:'b',flow:'Entrada',status:'Realizado',date:'2026-11-08',realizedAt:'2026-11-10',category:'Vendas',value:200},{id:'c',flow:'Entrada',status:'Realizado',date:'2026-11-07',realizedAt:'2026-11-10',category:'Vendas',value:300},{id:'d',flow:'Entrada',status:'Realizado',date:'2026-11-06',realizedAt:'2026-11-10',category:'Vendas',value:400},{id:'e',flow:'Entrada',status:'Realizado',date:'2026-11-10',realizedAt:'2026-11-10',category:'Vendas',value:500},{id:'f',flow:'Saída',status:'Realizado',date:'2026-11-12',realizedAt:'2026-11-10',category:'Frete',value:600},{id:'g',flow:'Saída',status:'Realizado',realizedAt:'2026-11-10',category:'Frete',value:700},{id:'h',flow:'Saída',status:'Realizado',date:'2026-11-09',realizedAt:'2026-11-10',category:'Folha',value:800,sourceType:'payroll_paid_date_view',sourceId:'2026-10'},{id:'i',flow:'Entrada',status:'Previsto',date:'2026-11-10',category:'Vendas',value:999},{id:'j',flow:'Entrada',status:'Realizado',date:'2026-11-23',realizedAt:'2026-11-23',category:'Vendas',value:999}];
 const db={hubFinanceEntries:rows,payroll:[]},before=JSON.stringify(db),ctx={authenticated:true,financeAllowed:true,payrollAggregateAllowed:true,db,paidDateApi:{rows:a=>a}},opts={asOf:'2026-11-23',targetDate:'2026-11-23'};
 const r=api.inspect(ctx,opts).settlementTiming,income=r.overall.find(x=>x.flow==='Entrada'),out=r.overall.find(x=>x.flow==='Saída');
 assert.equal(income.count,5);assert.equal(income.lateCount,4);assert.equal(income.onTimeCount,1);assert.equal(income.lateAmountCents,100000);assert.equal(income.latePercent,80);assert.equal(income.medianLateDays,2.5);assert.equal(income.maxLateDays,4);assert.equal(out.earlyCount,1);assert.equal(out.medianLateDays,null);assert.deepEqual(r.excluded,{noDueDate:1,payroll:1});assert.equal(r.officialForecastAccuracy,null);assert.equal(r.canPublish,false);assert.equal(JSON.stringify(db),before);
 const pending=api.inspect({...ctx,pendingEvidence:{state:'observed',ids:['hubFinanceEntries::a']}},opts).settlementTiming;assert.equal(pending.overall.find(x=>x.flow==='Entrada').medianLateDays,null);assert.equal(pending.omitted,1);
 console.log('PASS observed settlement timing, missing dates, pending exclusion and no forecast accuracy claim');
})();

(function legacyPendingIdentity9960(){const rows=[{id:1,flow:'Saída',status:'Previsto',date:'2026-11-30',category:'Matéria-prima',value:100},{id:2,flow:'Entrada',status:'Previsto',date:'2026-11-30',category:'Vendas',value:200},{id:3,flow:'Saída',status:'Previsto',date:'2026-11-30',category:'Frete',value:300,tombstone:true}],ctx={authenticated:true,financeAllowed:true,payrollAggregateAllowed:true,db:{hubFinanceEntries:rows,payroll:[]},paidDateApi:{rows:a=>a}},o={asOf:'2026-11-23',targetDate:'2026-11-30'};const x=api.inspect({...ctx,pendingEvidence:{state:'observed',ids:['hubFinanceEntries|1','hubFinanceEntries::1','hubFinanceEntries|missing']}},o);assert.equal(x.pendingEvidence.state,'observed');assert.equal(x.pendingEvidence.excludedCount,2);assert.equal(x.observations.length,1);assert.equal(x.observations[0].category,'Vendas');assert.ok(x.issues.some(x=>x.reason==='pending-source-not-loaded'));assert.equal(x.plannerObligations.entries.length,1);const y=api.inspect({...ctx,pendingEvidence:{state:'observed',ids:['bad']}},o);assert.equal(y.pendingEvidence.state,'incomplete');assert.ok(y.issues.some(x=>x.reason==='pending-identity-unreadable'));})();

(function monthlyAndDebt(){
 const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js');
 const row=(id,flow,status,day,value,extra={})=>({id,flow,status,date:day,realizedAt:status==='Realizado'?day:'',value,category:'Teste',...extra});
 const rows=[row('a','Saída','Realizado','2026-12-02',100),row('b','Saída','Previsto','2026-12-20',200),row('c','Entrada','Realizado','2026-12-05',150),row('d','Entrada','Previsto','2026-12-25',50),row('e','Entrada','Previsto','2026-12-03',10),row('f','Saída','Previsto','2026-11-30',40),row('g','Saída','Previsto','2026-12-10',999,{pendingSync:true}),row('h','Saída','Realizado','2026-11-20',75)];
 const before=JSON.stringify(rows);
 const out=api.inspect({authenticated:true,financeAllowed:true,payrollAggregateAllowed:true,db:{hubFinanceEntries:rows,payroll:[]},paidDateApi:{rows:a=>a}},{asOf:'2026-12-07',targetDate:'2026-12-07',month:'2026-12',reservePercent:10});
 const m=out.monthly;assert.equal(m.expenses,30000);assert.equal(m.target,33000);assert.equal(m.received,15000);assert.equal(m.remaining,18000);assert.equal(m.gapAfterExpected,13000);assert.equal(m.overdueIn,1000);assert.equal(m.priorOverdueOut,4000);assert.equal(m.remainingDays,25);assert.equal(m.weeks.reduce((n,w)=>n+w.remainingTarget,0),m.remaining);assert.equal(m.weeks.reduce((n,w)=>n+w.expenses,0),m.expenses);assert.equal(JSON.stringify(rows),before);
 const c={allowed:true,suppliers:[{id:'s',name:'Fornecedor teste'}],purchases:[{id:'p1',supplierId:'s',invoiceNumber:'1',total:100.01,status:'Pendente'},{id:'p2',supplierId:'s',invoiceNumber:'2',total:100,paid:20,status:'Parcial'},{id:'p3',supplierId:'s',invoiceNumber:'3',total:100,status:'Pago'},{id:'p4',supplierId:'other',invoiceNumber:'4',total:100,status:'Pendente'}],debts:[],transactions:[],pendingEvidence:{state:'observed',ids:[]}};
 const old=JSON.stringify(c),i={supplierId:'s',frequency:'monthly',installments:3,firstDate:'2027-01-31'},p=api.supplierPlan(c,i);
 assert.equal(p.balance,18001);assert.equal(p.gross,20001);assert.equal(p.paid,2000);assert.equal(p.notes.length,2);assert.deepEqual(p.schedule.map(x=>x.date),['2027-01-31','2027-02-28','2027-03-31']);assert.equal(p.schedule.reduce((n,x)=>n+x.amount,0),p.balance);assert.equal(p.canPublish,false);assert.equal(JSON.stringify(c),old);
 assert.equal(api.supplierPlan({...c,allowed:false},i).state,'unavailable');
 assert.equal(api.supplierPlan({...c,pendingEvidence:{state:'observed',ids:['purchases::p1']}},i).balance,8000);
 assert.equal(api.supplierPlan({...c,debts:[{id:'d',supplierId:'s'}]},i).existingDebt,true);
 assert.equal(api.supplierPlan(c,{...i,frequency:'fortnightly'}).schedule[1].date,'2027-02-15');
 console.log('PASS Hub Geral: monthly coverage, reserve, calendar weeks, overdue and supplier schedule without writes');
})();

(function draftTests(){
 const a=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js'),p={id:'n1',supplierId:'s',invoiceNumber:'100',status:'Pendente',total:100,date:'2026-12-01',dueDate:'2026-12-15'};
 const c={allowed:true,purchases:[p],suppliers:[{id:'s',name:'Fornecedor'}],debts:[],transactions:[],pendingEvidence:{state:'observed',ids:[]}},i={supplierId:'s',frequency:'weekly',installments:2,firstDate:'2026-12-15'},plan=api.supplierPlan(c,i);
 const h={id:'h1',flow:'Saída',status:'Previsto',date:'2026-12-15',value:70,description:'Fornecedor'},remote={purchases:[{entity_id:'n1',data:p,revision:3}],hub:[{entity_id:'h1',data:h,revision:4}]},o={reference:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',supplierId:'s',frequency:'weekly',firstDate:i.firstDate,createdAt:'2026-12-07T12:00:00Z',hubIds:['h1'],confirmed:true};
 const before=JSON.stringify(remote),draft=api.supplierDraft(plan,remote,o);a.equal(draft.active,false);a.equal(draft.status,'Rascunho');a.equal(draft.hubMatchedCents,7000);a.equal(draft.unmatchedCents,3000);a.equal(draft.notesSnapshot[0].revision,3);a.equal(draft.schedule.reduce((n,x)=>n+x.amount,0),10000);a.equal(JSON.stringify(remote),before);
 a.equal(api.supplierDraft(plan,{...remote,hub:[{...remote.hub[0],data:{...h,status:'Realizado'}}]},o),null);
 a.equal(api.supplierDraft(plan,{...remote,purchases:[{...remote.purchases[0],data:{...p,total:101}}]},o),null);
 a.equal(api.supplierDraft(plan,remote,{...o,hubIds:['h1','h1']}),null);
 a.equal(api.supplierDraft({...plan,pendingObserved:false},remote,o),null);
 console.log('PASS draft identity, revision, exact totals and no accounting changes');
})();

(function managedDebtTests(){const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js');const p={id:'1',supplierId:'s',invoiceNumber:'101',total:100,status:'Renegociada',supplierAgreementV10003:{role:'purchase'}};const c={allowed:true,suppliers:[{id:'s',name:'Teste'}],purchases:[p,{id:'2',supplierId:'s',invoiceNumber:'102',total:50,status:'Pendente'}],debts:[],transactions:[],pendingEvidence:{state:'observed',ids:[]}};const plan=api.supplierPlan(c,{supplierId:'s',frequency:'weekly',installments:1,firstDate:'2026-12-07'});assert.equal(plan.balance,5000);assert.equal(plan.issues.length,0);const rows=[{id:'old',status:'Encerrado',flow:'Saída',value:0,date:'2026-12-07',category:'Matéria-prima',supplierAgreementV10003:{role:'replaced'}},{id:'new',status:'Previsto',flow:'Saída',value:100,date:'2026-12-07',category:'Dívidas fornecedores',sourceType:'supplier_agreement_installment',sourceId:'new'}];const m=api.inspect({authenticated:true,financeAllowed:true,payrollAggregateAllowed:true,db:{hubFinanceEntries:rows,payroll:[]},paidDateApi:{rows:x=>x}},{asOf:'2026-12-07',targetDate:'2026-12-07',month:'2026-12'});assert.equal(m.monthly.expenses,10000);assert.equal(m.omitted,0);console.log('PASS managed purchase and Hub replacement not counted twice');})();

(function manualSupplierTotal(){const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js');const c={allowed:true,suppliers:[{id:'s',name:'Fornecedor'}],purchases:[],debts:[],transactions:[],pendingEvidence:{state:'observed',ids:[]}},i={supplierId:'s',frequency:'weekly',installments:6,firstDate:'2026-12-21',manualTotal:'50000.01',manualReason:'Saldo confirmado com fornecedor'};const p=api.supplierPlan(c,i);assert.equal(p.balance,5000001);assert.equal(p.notesBalanceCents,0);assert.equal(p.schedule.length,6);assert.equal(p.schedule.reduce((a,b)=>a+b.amount,0),5000001);assert.equal(api.supplierPlan(c,{...i,manualTotal:'0'}).state,'unavailable');assert.equal(api.supplierPlan(c,{...i,manualReason:''}).state,'unavailable');const o={reference:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',supplierId:'s',frequency:i.frequency,firstDate:i.firstDate,createdAt:'2026-12-14T12:00:00Z',hubIds:[],confirmed:true},d=api.supplierDraft(p,{purchases:[],hub:[]},o);assert.equal(d.active,false);assert.equal(d.manualTotalV10013,true);assert.equal(d.originalValue,50000.01);assert.equal(d.notesSnapshot.length,0);assert.equal(d.unmatchedCents,5000001);const note={id:'n',supplierId:'s',invoiceNumber:'1',status:'Pendente',total:200,date:'2026-12-01',dueDate:'2026-12-15'};const p2=api.supplierPlan({...c,purchases:[note]},i);assert.equal(p2.balance,5000001);assert.equal(p2.notesBalanceCents,20000);const d2=api.supplierDraft(p2,{purchases:[{entity_id:'n',revision:1,data:note}],hub:[]},o);assert.equal(d2.notesBalanceCents,20000);assert.equal(d2.balanceCents,5000001);assert.equal(api.supplierDraft({...p2,notesBalanceCents:1},{purchases:[{entity_id:'n',revision:1,data:note}],hub:[]},o),null);console.log('PASS manual supplier balance with or without notes, exact cents, no double count');})();

(function registeredDebtPlanning(){const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js');const d={id:'debt-1',supplierId:'s',active:true,originalValue:8800},c={allowed:true,suppliers:[{id:'s',name:'Serra teste'}],purchases:[],debts:[d],transactions:[],pendingEvidence:{state:'observed',ids:[]}},i={supplierId:'s',frequency:'weekly',installments:6,firstDate:'2026-12-21',useRegisteredDebt:true,installmentValue:'1000'};const p=api.supplierPlan(c,i);assert.equal(p.balance,880000);assert.equal(p.existingDebt,false);assert.equal(p.schedule.length,9);assert.equal(p.schedule.at(-1).amount,80000);assert.equal(p.schedule.reduce((a,b)=>a+b.amount,0),880000);assert.equal(api.supplierPlan({...c,debts:[d,{...d,id:'other'}]},i).state,'unavailable');const tx={id:'tx',debtId:'debt-1',type:'Pagamento',value:800};const p2=api.supplierPlan({...c,transactions:[tx]},i);assert.equal(p2.balance,800000);assert.equal(p2.registeredDebt.history.length,1);const o={reference:'aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa',supplierId:'s',frequency:i.frequency,firstDate:i.firstDate,createdAt:'2026-12-14T12:00:00Z',hubIds:[],confirmed:true};const draft=api.supplierDraft(p,{purchases:[],hub:[],sourceDebt:{entity_id:d.id,revision:1,data:d}},o);assert.equal(draft.sourceDebtV10014.id,d.id);assert.equal(draft.balanceCents,880000);assert.equal(draft.active,false);assert.equal(api.supplierDraft(p,{purchases:[],hub:[]},o),null);console.log('PASS registered debt balance, history and budget-based payment plan');})();

(function flexibleDates(){const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js'),calendar=require('../hlgb-modules/financeiro/payroll-fifth-day-v9632.js');const plan={state:'simulation-only',schedule:[{number:1,date:'2027-01-04',amount:100000},{number:2,date:'2027-01-11',amount:100000},{number:3,date:'2027-01-18',amount:80000}]};const opt={policy:'avoid',asOf:'2026-12-14',holidays:[]};const next=api.customizeSupplierSchedule10015(plan,opt,calendar);assert.deepEqual(next.schedule.map(x=>x.date),['2027-01-11','2027-01-18','2027-01-25']);assert.equal(next.schedule.reduce((n,x)=>n+x.amount,0),280000);assert.equal(api.customizeSupplierSchedule10015(plan,{...opt,dates:['2027-01-04','2027-01-18','2027-01-25']},calendar),null);const manual=api.customizeSupplierSchedule10015(plan,{...opt,policy:'allow',dates:['2027-01-04','2027-01-12','2027-01-25']},calendar);assert.equal(manual.schedule[1].date,'2027-01-12');assert.equal(manual.payrollWarningsV10015.length,1);assert.equal(api.customizeSupplierSchedule10015(plan,{...opt,policy:'allow',dates:['2027-01-04','2027-01-04','2027-01-25']},calendar),null);assert.equal(api.customizeSupplierSchedule10015(plan,{...opt,policy:'allow',dates:['2026-12-01','2027-01-12','2027-01-25']},calendar),null);console.log('PASS flexible supplier dates and payroll week, unchanged amounts');})();

(function freshEvidenceSupplier(){const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/hub-intelligence-adapter-v9633.js');const before={state:'simulation-only',balance:880000,notes:[{id:'1',balance:178132},{id:'2',balance:103759}],schedule:[{number:1,date:'2026-12-21',amount:880000}],existingDebt:false,issues:[],pendingObserved:false};const after={...before,pendingObserved:true};assert.equal(api.sameSupplierPlan10016(before,after),true);assert.equal(api.sameSupplierPlan10016(before,{...after,balance:880001}),false);assert.equal(api.sameSupplierPlan10016(before,{...after,pendingObserved:false}),false);assert.equal(api.sameSupplierPlan10016(before,{...after,issues:['pending']}),false);console.log('PASS supplier planning accepts fresh WAL proof without changing financial values');})();
