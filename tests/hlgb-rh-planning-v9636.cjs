const assert=require('node:assert/strict');const api=require('../hlgb-modules/financeiro/rh-planning-v9636.js');(function tests(api,ok){
 const periods=[{start:'2026-12-21',end:'2027-01-09'},{start:'2027-02-08',end:'2027-02-17'}],e={id:'1',baseCents:300000,availableDays:30,entitlement:'acquired',entitlementVerified:true},x={periods,employees:[e],priorPeriodsByYear:{2026:0,2027:0}},before=JSON.stringify(x),p=api.vacations(x);
 ok(p.totals[0].days===20&&p.totals[1].days===10,'20+10');ok(p.people[0].periods[1].remainingDays===0,'no double use');ok(p.observedGrossCents===400000,'gross plus third');ok(p.totals[0].paymentCandidate==='2026-12-19','payment date');ok(p.officialTotalCents===null&&!p.canPublish,'not actual');
 ok(api.vacations({...x,employees:[{...e,availableDays:15}]}).issues.includes('insufficient-balance'),'insufficient balance');
 ok(api.vacations({...x,employees:[{...e,availableDays:10,entitlement:'proportional',paidLeaveApproved:true}]}).issues.includes('proportional-cycle-recalculation'),'new employee');
 ok(api.vacations({...x,employees:[e,e]}).people.length===0,'duplicate person');ok(JSON.stringify(x)===before,'immutable');
 let err=false;try{api.vacations({...x,periods:[periods[0],periods[0]]})}catch(_){err=true}ok(err,'overlap');
 const p0={id:'a',acquisitionEnd:'2026-01-01',concessionEnd:'2027-01-01',remainingDays:20,provisionCents:10000,verified:true};
 const g=api.provisions([p0,{...p0,id:'b',concessionEnd:'2026-11-01'},{...p0,id:'c',acquisitionEnd:'2027-01-01',concessionEnd:'2028-01-01'},{...p0,id:'d',verified:false}], '2026-11-23');
 ok(g.groups.acquired.length===1&&g.groups.overdue.length===1&&g.groups.proportional.length===1&&g.groups.unknown.length===1,'rights distinction');
 ok(g.observedTotalCents===30000&&g.officialTotalCents===null,'filtered total');
 const a={hireDate:'2021-11-23',noticeDate:'2026-11-23',type:'employer-no-cause',mode:'indemnified',salaryCents:300000};
 ok(api.notice(a).referenceDays===45&&api.notice(a).referenceIndemnityCents===450000,'5 years');ok(api.notice({...a,hireDate:'2000-01-01'}).referenceDays===90,'cap');ok(api.notice({...a,hireDate:'2026-11-01'}).referenceDays===30,'recent');
 ok(api.notice({...a,type:'resignation'}).referenceIndemnityCents===null,'resignation not employer benefit');
 ok(api.notice({...a,mode:'worked'}).projectedEnd===null,'worked review');
 ok(api.notice({...a,type:'mutual'}).referenceDays===null,'agreement review');
 const v=api.notice({...a,approvedItems:[{id:'x',amountCents:1000,status:'paid',kind:'credit',verified:true},{id:'y',amountCents:2000,status:'open',kind:'credit',verified:true}]});ok(v.observedCreditsCents===2000&&!v.canPublish&&v.officialNetCents===null,'paid excluded');

 const raw=[{id:1,name:'Ágata',companyName:'A',hireDate:'2020-01-01',salary:3000,secret:'not needed'},{id:2,name:'Bruna',companyName:'B',hireDate:'2026-06-01',salary:2000},{id:3,name:'Inativa',active:false},{id:4,name:'Duplicada'},{id:4,name:'Duplicada 2'},{id:5,name:'Apagada',deleted:true}],rb=JSON.stringify(raw);let calls=0,allowed=true;
 const deps={auth:()=>allowed,can:()=>true,read:k=>{calls++;return raw}};
 const roster=api.roster(deps);ok(roster.rows.length===2&&roster.issues.includes('duplicate-employee-id'),'roster active unique');ok(!JSON.stringify(roster).includes('not needed'),'minimal personal fields');ok(roster.rows[0].baseCents===300000,'observed salary');ok(api.selectRoster(roster,'agata','A').length===1&&api.selectRoster(roster,'','B').length===1,'name and company filters');
 calls=0;ok(api.roster({...deps,can:p=>p!=='funcionarios'}).state==='forbidden'&&calls===0,'dual permissions before roster');
 ok(api.roster({...deps,read:()=>{allowed=false;return raw}}).state==='forbidden','revoked while reading');allowed=true;
 const r1={employeeId:'1',signature:roster.rows[0].signature,reviewed:true,baseCents:300000,availableDays:30,entitlement:'acquired'},r2={employeeId:'2',signature:roster.rows[1].signature,reviewed:false,baseCents:200000,availableDays:15,entitlement:'proportional'};
 const review={periods,reviews:[r1,r2]},sim=api.reviewedVacations(roster,review);
 ok(sim.selectedCount===2&&sim.reviewedCount===1&&sim.observedGrossCents===400000&&sim.coverage==='partial-review','partial vacation explicitly marked');ok(sim.reviewIssues[0].employeeId==='2'&&sim.officialTotalCents===null,'unreviewed employee excluded');ok(api.reviewedVacations(roster,{...review,reviews:[r2]}).observedGrossCents===null,'unknown not zero');
 ok(api.reviewedVacations(roster,{...review,reviews:[{...r1,signature:'old'}]}).reviewIssues[0].reason==='roster-changed','stale employee snapshot');
 let dup=false;try{api.reviewedVacations(roster,{...review,reviews:[r1,r1]})}catch(_){dup=true}ok(dup,'duplicate employee review rejected');
 const c1={employeeId:'1',signature:r1.signature,cycleId:'c1',reviewed:true,acquisitionStart:'2023-01-01',acquisitionEnd:'2023-12-31',concessionEnd:'2024-12-31',remainingDays:10,provisionCents:100000},c2={...c1,cycleId:'c2',acquisitionStart:'2025-01-01',acquisitionEnd:'2025-12-31',concessionEnd:'2026-12-31',remainingDays:20,provisionCents:200000};
 const result=api.provisionCycles(roster,[c1,c2],'2026-11-23','acquired');
 ok(result.employeeCount===1&&result.reviewedCount===2&&result.groups.overdue.length===1&&result.groups.acquired.length===1,'multiple cycles one person');
 ok(result.observedTotalCents===300000&&result.filteredTotalCents===200000&&result.rows.length===1,'filtered separate from all');
 ok(result.officialTotalCents===null&&!result.canPublish,'provisions planning only');
 ok(api.provisionCycles(roster,[c1,{...c2,acquisitionStart:'2023-06-01'}],'2026-11-23').unknownCount===2,'overlapping cycles excluded');
 ok(api.provisionCycles(roster,[c1,{...c2,cycleId:'c1'}],'2026-11-23').observedTotalCents===null,'duplicate cycle excluded');
 ok(api.provisionCycles(roster,[{...c1,reviewed:false}],'2026-11-23').unknownCount===1,'unreviewed cycle');
 ok(api.provisionCycles(roster,[{...c1,signature:'changed'}],'2026-11-23').unknownCount===1,'stale employee cycle');
 const n1={employeeId:'1',signature:r1.signature,reviewed:true,hireDate:'2020-01-01',noticeDate:'2026-11-23',type:'employer-no-cause',mode:'indemnified',salaryCents:300000};
 const notice=api.reviewedNotice(roster,n1);ok(notice.referenceDays===48&&notice.name==='Ágata'&&notice.observedItemsDifferenceCents===null,'notice actual roster reference');
 const n2=api.reviewedNotice(roster,{...n1,approvedItems:[{id:'credit1',kind:'credit',status:'open',amountCents:200000,verified:true},{id:'discount1',kind:'discount',status:'open',amountCents:10000,verified:true},{id:'paid1',kind:'credit',status:'paid',amountCents:50000,verified:true}]});
 ok(n2.observedItemsDifferenceCents===190000&&n2.officialNetCents===null&&!n2.canPublish,'reviewed items only no double paid');
 let stale=false;try{api.reviewedNotice(roster,{...n1,reviewed:false})}catch(_){stale=true}ok(stale,'notice review required');ok(JSON.stringify(raw)===rb,'roster immutable');

 const prop=api.reviewedVacations(roster,{...review,reviews:[{...r2,reviewed:true,paidLeaveApproved:true}]});ok(prop.totals[0].grossCount===1&&prop.totals[1].grossVacationCents===null&&prop.totals[1].partial,'second proportional cycle unknown not zero');ok(api.reviewedVacations(roster,{...review,reviews:[r2]}).totals.every(t=>t.grossVacationCents===null),'unreviewed periods unknown');
})(api,(v,m)=>{assert.ok(v,m);console.log('PASS',m)});

(function vacationCompanyCoverage(){const periods=[{start:'2026-12-21',end:'2027-01-09'},{start:'2027-02-08',end:'2027-02-17'}],source={state:'local-roster',rows:[{id:'a',company:'A',signature:'a',hireDate:'2020-01-01'},{id:'b',company:'A',signature:'b',hireDate:'2020-01-01'},{id:'c',company:'B',signature:'c',hireDate:'2026-06-01'},{id:'d',company:'B',signature:'d',hireDate:'2027-01-01'}]},review=(id,days,kind='acquired')=>({employeeId:id,signature:id,baseCents:300000,availableDays:days,entitlement:kind,reviewed:true,paidLeaveApproved:true}),reviews=[review('a',30),{...review('b',30),reviewed:false},review('c',10,'proportional'),review('d',30)];const input={periods,reviews},before=JSON.stringify({source,input}),r=api.reviewedVacations(source,input),a=r.companyTotals.find(g=>g.company==='A'),b=r.companyTotals.find(g=>g.company==='B');assert.equal(a.selectedCount,2);assert.equal(a.periods[0].completeCount,1);assert.equal(a.periods[0].reviewCount,1);assert.equal(a.periods[0].grossVacationCents,266667);assert.equal(a.partial,true);assert.equal(b.periods[0].paidLeaveCents,100000);assert.equal(b.periods[1].observedGrossCents,null);assert.equal(b.periods[1].reviewCount,2);assert.ok(r.reviewIssues.some(x=>x.reason==='period-before-admission'));assert.equal(r.officialTotalCents,null);assert.equal(JSON.stringify({source,input}),before);console.log('PASS company vacation totals and partial coverage');})();

(function rhIdentityAndDuplicateEvidence(){
 const raw=[{id:1,name:'Ativa',hireDate:'2020-01-01',salary:3000},{id:2,name:'Excluída',tombstone:true},{id:1,name:'Registro excluído',tombstone:true},{id:3,name:'Admissão não informada',salary:3000}];
 const source=api.roster({auth:()=>true,can:()=>true,read:()=>raw});assert.deepEqual(source.rows.map(x=>x.id).sort(),['1','3']);assert.ok(!source.issues.includes('duplicate-employee-id'));
 const person=source.rows.find(x=>x.id==='3');const v=api.reviewedVacations(source,{periods:[{start:'2026-12-21',end:'2027-01-09'}],reviews:[{employeeId:'3',signature:person.signature,reviewed:true,baseCents:300000,availableDays:30,entitlement:'acquired'}]});assert.equal(v.observedGrossCents,null);assert.equal(v.reviewIssues[0].reason,'admission-date-unconfirmed');assert.equal(v.coverage,'partial-review');
 const item=(id,amountCents,status='open')=>({id,amountCents,status,kind:'credit',verified:true});const n=api.notice({hireDate:'2020-01-01',noticeDate:'2026-12-07',type:'employer-no-cause',mode:'indemnified',salaryCents:300000,approvedItems:[item('dup',10000),item('dup',20000,'paid'),item('unique',3000)]});assert.equal(n.observedCreditsCents,3000);assert.deepEqual(n.items.map(x=>x.id),['unique']);assert.ok(n.issues.includes('invalid-verba'));assert.equal(n.canPublish,false);console.log('PASS RH tombstones, admission evidence and conflicting termination items');
})();
