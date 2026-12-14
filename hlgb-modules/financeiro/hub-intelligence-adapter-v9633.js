(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./weekly-intelligence-core-v9627.js'),require('./cash-projection-v9631.js'));else root.HLGBHubIntelligenceAdapter9633=factory(root.HLGBWeeklyFinance9627,root.HLGBCashProjection9631);})(typeof globalThis==='object'?globalThis:this,function factory(weekly,cash){
 const id=x=>typeof x==='string'||(typeof x==='number'&&Number.isSafeInteger(x))?String(x).trim():'';
 const cents=x=>{if(typeof x!=='number'&&!(typeof x==='string'&&/^\d+(\.\d{1,2})?$/.test(x)))return null;const v=Number(x),n=Math.round(v*100);return Number.isSafeInteger(n)&&n>=0&&n<=Math.floor(Number.MAX_SAFE_INTEGER/100000)&&Math.abs(v*100-n)<0.00001?n:null};
 const date=x=>typeof x==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(x)&&weekly.monday(x)!==null?x:null;
 const deleted=x=>!!(x?.deleted===true||x?.deleted_at||x?.deletedAt||x?._deleted===true||x?.tombstone===true);
 const unavailable=reason=>({state:'unavailable',reason,comparison:null,cash:null,observations:[]});

 // Monthly management view uses the same accepted, deduplicated Hub records as the weekly analysis.
 function monthlyOverview(records,month,asOf,reservePercent=0){
  if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month||'')||!date(asOf)||!Number.isInteger(reservePercent)||reservePercent<0||reservePercent>100)return null;
  const start=month+'-01',last=new Date(Date.UTC(Number(month.slice(0,4)),Number(month.slice(5,7)),0)).toISOString().slice(0,10);
  const dayMs=86400000,ms=d=>Date.parse(d+'T00:00:00Z'),iso=n=>new Date(n).toISOString().slice(0,10);
  const blank=()=>({received:0,paid:0,expected:0,open:0,count:0});
  const total=blank(),weeks=[],categories=new Map();let overdueIn=0,overdueOut=0,priorOverdueOut=0,priorOverdueIn=0;
  for(let n=ms(start);n<=ms(last);){const first=iso(n),end=Math.min(ms(last),ms(weekly.monday(first))+6*dayMs);weeks.push({start:first,end:iso(end),...blank(),remainingDays:Math.max(0,Math.floor((end-Math.max(n,ms(asOf)))/dayMs)+1),remainingTarget:0});n=end+dayMs}
  for(const x of records){
   const pending=x.status==='Previsto',incoming=x.flow==='Entrada',key=incoming?(pending?'expected':'received'):(pending?'open':'paid');
   if(pending&&x.day<start&&x.day<asOf){if(incoming)priorOverdueIn+=x.cents;else priorOverdueOut+=x.cents}
   if(x.day<start||x.day>last)continue;
   total[key]+=x.cents;total.count++;const w=weeks.find(w=>x.day>=w.start&&x.day<=w.end);w[key]+=x.cents;w.count++;
   if(pending&&x.day<asOf){if(incoming)overdueIn+=x.cents;else overdueOut+=x.cents}
   if(!incoming){const c=categories.get(x.category)||{category:x.category,paid:0,open:0};c[key]+=x.cents;categories.set(x.category,c)}
  }
  const expenses=total.paid+total.open,reserve=Math.round(expenses*reservePercent/100),target=expenses+reserve,remaining=Math.max(0,target-total.received);
  const days=weeks.reduce((n,w)=>n+w.remainingDays,0);let assigned=0,cumulative=0;
  for(const w of weeks){cumulative+=w.remainingDays;const next=days?Math.round(remaining*cumulative/days):0;w.remainingTarget=next-assigned;assigned=next;w.expenses=w.paid+w.open;}
  return {state:'partial-local',month,start,end:last,...total,expenses,reservePercent,reserve,target,remaining,progressPercent:target?Math.round(total.received/target*1000)/10:null,remainingDays:days,dailyTarget:days?Math.ceil(remaining/days):null,expectedNotOverdue:total.expected-overdueIn,gapAfterExpected:Math.max(0,remaining-(total.expected-overdueIn)),overdueIn,overdueOut,priorOverdueOut,priorOverdueIn,weeks,categories:[...categories.values()].map(c=>({...c,total:c.paid+c.open})).sort((a,b)=>b.total-a.total),canPublish:false};
 }
 // Purchase grouping is a simulation only: no debt, note, payment or accounting mutation.
 function registeredDebt(context,supplierId){
  const key=id(supplierId),rows=(context?.debts||[]).filter(d=>!deleted(d)&&d.active!==false&&id(d.supplierId)===key);
  if(rows.length!==1)return null;const d=rows[0];if(d.supplierAgreementV10003||d.kind||!id(d.id)||d.pendingSync||d.walPending||d.unverified)return null;
  const original=cents(d.originalValue);if(original===null||original<=0)return null;
  const pending=new Set((context.pendingEvidence?.ids||[]).map(x=>String(x).replace('|','::')));
  if(pending.has('supplierDebts::'+id(d.id)))return null;
  let balance=original;const history=[],seen=new Set();
  for(const tx of (context.transactions||[]).filter(x=>!deleted(x)&&id(x.debtId)===id(d.id))){
   const k=id(tx.id);if(!k||seen.has(k)||pending.has('supplierDebtTransactions::'+k)||tx.pendingSync||tx.walPending||tx.unverified)return null;seen.add(k);
   if(tx.status==='Cancelado')continue;
   const amount=cents(tx.value);if(amount===null||amount<=0||!['Pagamento','Abatimento','Juros','Acréscimo'].includes(tx.type))return null;
   balance+=['Pagamento','Abatimento'].includes(tx.type)?-amount:amount;history.push({id:k,type:tx.type,amount});
  }
  if(!Number.isSafeInteger(balance)||balance<=0)return null;
  return {id:id(d.id),original,balance,history:history.sort((a,b)=>a.id.localeCompare(b.id))};
 }
 function supplierPlan(context,input){
  if(context?.allowed!==true)return {state:'unavailable',reason:'permission'};
  const {purchases,suppliers,debts,transactions,pendingEvidence}=context, {supplierId,frequency,installments,firstDate,manualTotal,manualReason,useRegisteredDebt,installmentValue}=input||{};
  const key=id(supplierId);let count=Number(installments);const byValue=installmentValue!==undefined&&installmentValue!==null,cap=byValue?cents(installmentValue):null;if(byValue){if(cap===null||cap<=0)return {state:'unavailable',reason:'installment-value'};count=1}
  if(!key||!Array.isArray(purchases)||!Array.isArray(suppliers)||!Array.isArray(debts)||!Array.isArray(transactions)||!['weekly','fortnightly','monthly'].includes(frequency)||!Number.isInteger(count)||count<1||count>120||!date(firstDate))return {state:'unavailable',reason:'invalid-input'};
  const matches=suppliers.filter(x=>!deleted(x)&&id(x.id)===key);if(matches.length!==1)return {state:'unavailable',reason:'supplier-identity'};
  const pending=new Set((pendingEvidence?.ids||[]).map(x=>String(x).replace('|','::'))),seen=new Map(),notes=[],issues=[];
  const source=purchases.filter(x=>!deleted(x)&&id(x.supplierId)===key);
  for(const p of source){const k=id(p.id);seen.set(k,(seen.get(k)||0)+1)}
  const invoiceCounts=new Map();for(const p of source){const k=id(p.invoiceNumber);if(k)invoiceCounts.set(k,(invoiceCounts.get(k)||0)+1)}
  for(const p of source){
   const k=id(p.id),invoice=id(p.invoiceNumber),total=cents(p.total);
   const paidA=p.paid==null?null:cents(p.paid),paidB=p.paidAmount==null?null:cents(p.paidAmount);
   if(!k||seen.get(k)!==1||!invoice||invoiceCounts.get(invoice)!==1||total===null||p.pendingSync===true||p.walPending===true||p.unverified===true||pending.has('purchases::'+k)||p.paid!=null&&paidA===null||p.paidAmount!=null&&paidB===null||paidA!==null&&paidB!==null&&paidA!==paidB){issues.push('Nota com identidade, valor ou sincronização em revisão.');continue}
   if(p.status==='Pago'||p.status==='Renegociada'&&p.supplierAgreementV10003?.role==='purchase')continue;
   if(!['Pendente','Parcial','Em aberto','Vencido','Aberto','A pagar'].includes(p.status)){issues.push('Situação da nota não reconhecida.');continue}
   if(p.status==='Parcial'&&paidA===null&&paidB===null){issues.push('Nota parcial sem valor de pagamento comprovado.');continue}
   const paid=paidA??paidB??0;if(paid>total){issues.push('Pagamento acima do valor da nota.');continue}if(total===paid)continue;
   notes.push({id:k,invoice,date:date(p.date),dueDate:date(p.dueDate),gross:total,paid,balance:total-paid});
  }
  const registered=useRegisteredDebt===true?registeredDebt(context,key):null;if(useRegisteredDebt===true&&!registered)return {state:'unavailable',reason:'registered-debt-review'};
  const existingDebt=debts.some(d=>!deleted(d)&&d.active!==false&&id(d.supplierId)===key&&id(d.id)!==registered?.id);
  const gross=notes.reduce((n,p)=>n+p.gross,0),paid=notes.reduce((n,p)=>n+p.paid,0),notesBalance=gross-paid;
  const manual=!!registered||manualTotal!==undefined&&manualTotal!==null;
  const reason=registered?'Saldo da dívida cadastrada '+registered.id:manual?String(manualReason||'').trim():'';
  const balance=registered?registered.balance:manual?cents(manualTotal):notesBalance;
  if(manual&&(balance===null||balance<=0||reason.length<3||reason.length>500))return {state:'unavailable',reason:'manual-total'};
  if(!Number.isSafeInteger(balance)||balance<0)return {state:'unavailable',reason:'invalid-balance'};
  const step=frequency==='weekly'?7:15,origin=Date.parse(firstDate+'T00:00:00Z'),[y,m,d]=firstDate.split('-').map(Number),schedule=[];
  if(byValue){count=Math.ceil(balance/cap);if(count>120)return {state:'unavailable',reason:'too-many-installments'}}
  const actualCount=Math.min(count,balance);
  for(let i=0;i<actualCount;i++){let due;if(frequency==='monthly'){const monthStart=new Date(Date.UTC(y,m-1+i,1)),yy=monthStart.getUTCFullYear(),mm=monthStart.getUTCMonth(),last=new Date(Date.UTC(yy,mm+1,0)).getUTCDate();due=new Date(Date.UTC(yy,mm,Math.min(d,last))).toISOString().slice(0,10)}else due=new Date(origin+i*step*86400000).toISOString().slice(0,10);schedule.push({number:i+1,date:due,amount:byValue?Math.min(cap,balance-i*cap):Math.floor(balance/actualCount)+(i<balance%actualCount?1:0)})}
  return {state:'simulation-only',supplierName:String(matches[0].name||''),notes,gross,paid,balance,...(manual?{manualTotalV10013:true,notesBalanceCents:notesBalance,manualReason:reason}:{}),...(registered?{registeredDebt:registered}:{}),schedule,issues,existingDebt,pendingObserved:pendingEvidence?.state==='observed',canPublish:false};
 }

 function inspect(context,options){
  if(!context||context.authenticated!==true||context.financeAllowed!==true||context.payrollAggregateAllowed!==true)return unavailable('permission');
  const {db,paidDateApi}=context;
  if(!db||!Array.isArray(db.hubFinanceEntries)||!Array.isArray(db.payroll)||typeof paidDateApi?.rows!=='function')return unavailable('source-unavailable');
  const {asOf,targetDate,historyWeeks=8,receiptDelayDays=14}=options||{};
  if(!date(asOf)||!date(targetDate)||![8,12,26].includes(historyWeeks)||![0,7,14,21,28].includes(receiptDelayDays)||weekly.monday(targetDate)<weekly.monday(asOf))return unavailable('invalid-period');
  // Pending identities are evidence of uncertainty, not evidence of cloud confirmation.
  const evidence=context.pendingEvidence,rawIds=Array.isArray(evidence?.ids)?evidence.ids:[],pending=new Set();let malformed=0;
  for(const raw of rawIds){const m=typeof raw==='string'?raw.match(/^([A-Za-z][A-Za-z0-9_]*)(?:::|\|)([^|]+)$/):null;if(!m||!m[2].trim()||m[2]!==m[2].trim()||m[2].includes('::')){malformed++;continue}pending.add(m[1]+'::'+m[2])}
  const pendingState=evidence?.state==='observed'&&Array.isArray(evidence.ids)&&malformed===0?'observed':'incomplete';
  const records=[],issues=[],ids=new Map(),originCounts=new Map(),rawCounts=new Map(),payrollCounts=new Map(),blockedMonths=new Set();
  const addCount=(m,k)=>{if(k)m.set(k,(m.get(k)||0)+1)};
  const isPayroll=e=>['payroll','payroll_month','payroll_paid_date_view'].includes(id(e?.sourceType));
  const monthOf=e=>{const m=id(e?.sourceId);return /^\d{4}-(0[1-9]|1[0-2])$/.test(m)?m:id(e?.description).split('— ').pop()};
  const clean=e=>e&&typeof e==='object'&&!Array.isArray(e)&&!deleted(e)&&!String(e.kind||'').startsWith('hub_settings');
  for(const e of db.hubFinanceEntries.filter(clean))addCount(rawCounts,id(e.id));
  for(const p of db.payroll.filter(clean))addCount(payrollCounts,id(p.id));
  let allPayrollBlocked=false,pendingOmitted=0;
  const blockMonth=m=>{if(/^\d{4}-(0[1-9]|1[0-2])$/.test(m))blockedMonths.add(m);else allPayrollBlocked=true};
  for(const key of pending){if(key.startsWith('payroll::')&&!payrollCounts.has(key.slice('payroll::'.length)))allPayrollBlocked=true;
   if(key.startsWith('hubFinanceEntries::')&&!rawCounts.has(key.slice('hubFinanceEntries::'.length))){issues.push({reason:'pending-source-not-loaded'});pendingOmitted++}}
  if(malformed)issues.push({reason:'pending-identity-unreadable'});
  for(const p of db.payroll.filter(clean)){
   if(pending.has('payroll::'+id(p.id))||p.pendingSync===true||p.walPending===true||p.unverified===true){blockMonth(id(p.month));pendingOmitted++}
   else if(payrollCounts.get(id(p.id))>1||p.paid===true&&(!id(p.id)||!date(typeof p.paidAt==='string'?p.paidAt.slice(0,10):null)||cents(p.paidValue)===null)){blockMonth(id(p.month));issues.push({reason:'payroll-source-review'})}
  }
  const rawHub=db.hubFinanceEntries.filter(clean).filter(e=>{
   const pendingRow=pending.has('hubFinanceEntries::'+id(e.id))||e.pendingSync===true||e.walPending===true||e.unverified===true;
   if(pendingRow||rawCounts.get(id(e.id))>1){
    if(isPayroll(e))blockMonth(monthOf(e));
    issues.push({reason:pendingRow?'pending-sync':'duplicate-id-or-origin'});
    if(pendingRow)pendingOmitted++;return false;
   }return true;
  });
  // Never synthesize a partial paid payroll month from the remaining employees.
  const allowedHub=rawHub.filter(e=>!isPayroll(e)||!(allPayrollBlocked||blockedMonths.has(monthOf(e))));
  const allowedPayroll=db.payroll.filter(clean).filter(p=>!allPayrollBlocked&&!blockedMonths.has(id(p.month)));
  if(blockedMonths.size||allPayrollBlocked)issues.push({reason:'payroll-month-excluded'});
  let effective;
  try{effective=paidDateApi.rows(JSON.parse(JSON.stringify(allowedHub)),JSON.parse(JSON.stringify(allowedPayroll)));if(!Array.isArray(effective))throw Error('invalid')}catch(_){return unavailable('payroll-view-failed')}
  const effectiveIds=new Map(),effectiveOrigins=new Map();
  const originOf=e=>{const type=id(e?.sourceType),src=id(e?.sourceId);return type&&src?JSON.stringify([type,src,type==='payroll_paid_date_view'?(typeof e.realizedAt==='string'?e.realizedAt.slice(0,10):''):'']):null};
  for(const e of effective.filter(clean)){addCount(effectiveIds,id(e.id));addCount(effectiveOrigins,originOf(e))}
  for(const e of effective){
   if(!clean(e))continue;
   const originKey=originOf(e);if(effectiveIds.get(id(e.id))>1||originKey&&effectiveOrigins.get(originKey)>1){issues.push({reason:'duplicate-id-or-origin'});continue}
   if(e.status==='Encerrado'&&(e.clientForecastGroupV9975||e.voidedReceiptV9981===true||e.supplierAgreementV10003?.role==='replaced')&&Number(e.value)===0)continue;
   const k=id(e.id),cat=typeof e.category==='string'?e.category.trim():'',value=cents(e.value),realized=e.status==='Realizado',planned=e.status==='Previsto',day=realized?date(typeof e.realizedAt==='string'?e.realizedAt.slice(0,10):null):date(e.date),type=id(e.sourceType),src=id(e.sourceId);
   if(!k||!cat||value===null||!day||(!realized&&!planned)||!['Entrada','Saída'].includes(e.flow)||Boolean(type)!==Boolean(src)||e.pendingSync===true||e.walPending===true||e.unverified===true||(realized&&day>asOf)){
    issues.push({id:k||null,reason:'invalid-or-unverified'});continue
   }
   // Legacy monthly payroll entries are not proof of the effective paid date.
   if(realized&&['payroll','payroll_month'].includes(type)){issues.push({id:k,reason:'legacy-payroll-date'});continue}
   const origin=type?JSON.stringify([type,src,type==='payroll_paid_date_view'?day:'']):null;
   ids.set(k,(ids.get(k)||0)+1);if(origin)originCounts.set(origin,(originCounts.get(origin)||0)+1);
   records.push({id:k,category:cat,value:value/100,flow:e.flow,status:e.status,date:planned?day:date(e.date)||day,realizedAt:realized?day:'',sourceType:type,sourceId:src,originalDueDate:date(e.date),day,origin,cents:value});
  }
  const accepted=records.filter(x=>{if(ids.get(x.id)>1||(x.origin&&originCounts.get(x.origin)>1)){issues.push({id:x.id,reason:'duplicate-id-or-origin'});return false}return true});
  const target=weekly.monday(targetDate),groups=new Map();
  for(const x of accepted){
   if(weekly.monday(x.day)!==target)continue;
   const k=JSON.stringify([x.flow,x.category]),g=groups.get(k)||{flow:x.flow,category:x.category,paidCents:0,plannedCents:0,count:0};
   g[x.status==='Realizado'?'paidCents':'plannedCents']+=x.cents;g.count++;groups.set(k,g)
  }
  // A local application snapshot cannot establish coverage, remote ACK, or bank opening balance.
  // No caller flag is accepted to promote this path to verified-input.
  const comparison=weekly.compare(accepted,{asOf,targetDate,historyWeeks,snapshotVerified:false,targetVerified:false,verifiedWeeks:[]});
  const obligations=accepted.filter(x=>x.status==='Previsto'&&x.cents>0).map(x=>({id:x.id,origin:x.origin||'hub:'+x.id,dueDate:x.day,direction:x.flow==='Entrada'?'in':'out',amountCents:x.cents,status:'open',verified:true}));
  // verified is only the normalized local row's shape, not cloud evidence. Never expose a balance.
  const projection=cash.project({startDate:asOf,openingBalanceCents:null,openingVerified:false,coverageVerified:false,entries:obligations,receiptDelayDays});

  // Reuse the same normalized obligations for the production planner. This is not
  // a bank reconciliation. Keep overdue receipts separate and overdue payments due now.
  const plannerObligations={state:'partial-local',asOf,remoteConfirmed:false,coverageVerified:false,canWrite:false,pendingState,
   entries:obligations.filter(e=>e.dueDate>=asOf||e.direction==='out').map(e=>({reference:'hub:'+e.id,date:e.dueDate<asOf?asOf:e.dueDate,originalDate:e.dueDate,direction:e.direction,amountCents:e.amountCents})),
   overdueReceipts:obligations.filter(e=>e.dueDate<asOf&&e.direction==='in').map(e=>({reference:'hub:'+e.id,date:e.dueDate,amountCents:e.amountCents})),
   omitted:issues.length};
  // Historical observation does not establish complete weeks; a missing record is null, not zero.
  const historical=recordedHistory(accepted,comparison.history,target,asOf,issues.length);
  const weeklyCash=rows=>rows.map(x=>({start:x.start,end:x.end,incomingCents:x.incomingCents,outgoingCents:x.outgoingCents,closingCents:null,shortfall:null}));
  return {state:'local-observation-only',monthly:options?.month?monthlyOverview(accepted,options.month,asOf,options.reservePercent??0):null,plannerObligations,reason:'Consulta local; saldo bancário, cobertura histórica e confirmação na nuvem não comprovados.',pendingEvidence:{state:pendingState,excludedCount:pendingOmitted,blockedPayrollMonths:blockedMonths.size,allPayrollBlocked,remoteConfirmed:false},observations:[...groups.values()].sort((a,b)=>b.plannedCents+b.paidCents-a.plannedCents-a.paidCents),comparison:{quality:comparison.quality,history:comparison.history,categories:comparison.categories.map(x=>({category:x.category,medianCents:null,signal:'insufficient-evidence'}))},recordedHistory:historical,settlementTiming:settlementTiming(accepted,comparison.history,issues.length),weeklyActions:weeklyActions(historical,projection,asOf,target,issues.length),cash:{quality:projection.quality,base:weeklyCash(projection.base.weeks),conservative:weeklyCash(projection.conservative.weeks),receiptDelayDays,commitmentReview:commitmentReview(projection),issues:projection.issues.map(x=>({reason:x.reason}))},issues:issues.map(x=>({reason:x.reason})),omitted:issues.length};
 }

 // Descriptive priorities, not an automated diagnosis or payment instruction.
 function weeklyActions(history,projection,asOf,target,omitted){
  const actions=[],add=(code,evidence,suggestion)=>actions.push({code,evidence,suggestion,confidence:'partial-local'});
  if(omitted)add('review-source-quality',{count:omitted},'Conferir os registros excluídos antes de tomar decisões com estes valores.');
  if(history.overdue.in.count)add('review-overdue-in',{count:history.overdue.in.count,amountCents:history.overdue.in.amountCents},'Conferir recebimentos vencidos e atualizar datas somente quando confirmadas.');
  if(history.overdue.out.count)add('review-overdue-out',{count:history.overdue.out.count,amountCents:history.overdue.out.amountCents},'Conferir pagamentos vencidos e separar os já pagos dos ainda devidos.');
  const unusual=history.categories.filter(g=>g.observedComparison.signal==='above-recorded-range').sort((a,b)=>b.observedComparison.differenceCents-a.observedComparison.differenceCents||a.category.localeCompare(b.category,'pt-BR'));
  for(const g of unusual.slice(0,3)){
   const c=g.observedComparison;
   add('review-above-range',{category:g.category,targetWeek:target,observedTotalCents:c.observedTotalCents,medianCents:c.medianRecordedCents,maxCents:c.maxRecordedCents,differenceCents:c.differenceCents,recordedWeeks:c.recordedWeeks,totalWeeks:c.totalWeeks},'Conferir compras extraordinárias, volume de pedidos e vencimentos; comparar antes de ajustar o planejamento.');
  }
  const days=projection.base.days.slice(0,7),due=days.filter(d=>d.outgoingCents>0).sort((a,b)=>b.outgoingCents-a.outgoingCents||a.date.localeCompare(b.date)),total=due.reduce((n,d)=>n+d.outgoingCents,0);
  if(due.length&&Number.isSafeInteger(total)&&total>0&&due[0].outgoingCents>=total/2)add('review-concentration',{date:due[0].date,amountCents:due[0].outgoingCents,sevenDayTotalCents:total,sharePercent:Math.round(100*due[0].outgoingCents/total)},'Conferir concentração de vencimentos e disponibilidade real de caixa antes de comprometer novos gastos.');
  const missing=history.weeks.length-history.observedWeeks;
  if(missing)add('review-coverage',{missingWeeks:missing,totalWeeks:history.weeks.length},'Conferir semanas sem registros; ausência de lançamento não comprova gasto zero.');
  return {state:'partial-local',asOf,targetWeek:target,actions,aboveRangeCount:unusual.length,officialDiagnosis:null,canPublish:false};
 }
 // User-supplied balance is a scenario input, never a verified bank balance.
 function reserveScenario(source,input,allowed){
  const no=state=>({state,canPublish:false,bankConfirmed:false,officialFundingCents:null});
  if(allowed!==true)return no('permission');
  if(source?.state!=='partial-local'||source.asOf!==input?.asOf||!date(input.asOf)||!Array.isArray(source.entries)||!Array.isArray(source.overdueReceipts)||source.entries.length>100000||source.overdueReceipts.length>100000)return no('source-unavailable');
  const limit=Math.floor(Number.MAX_SAFE_INTEGER/100000),valid=n=>Number.isSafeInteger(n)&&Math.abs(n)<=limit;
  const opening=input.openingCents,reserve=input.reserveCents,delay=input.delayDays;
  if(input.reviewed!==true||!valid(opening)||!valid(reserve)||reserve<0||!Number.isInteger(delay)||delay<0||delay>91)return no('parameters-unreviewed');
  const seen=new Set(),entries=[];
  for(const e of source.entries){
   if(typeof e.reference!=='string'||!e.reference.startsWith('hub:')||seen.has(e.reference)||!date(e.date)||e.date<input.asOf||!['in','out'].includes(e.direction)||!valid(e.amountCents)||e.amountCents<=0)return no('invalid-obligation');
   seen.add(e.reference);entries.push({...e});
  }
  let overdueExcludedCents=0;for(const e of source.overdueReceipts){if(typeof e.reference!=='string'||!e.reference.startsWith('hub:')||seen.has(e.reference)||!date(e.date)||e.date>=input.asOf||!valid(e.amountCents)||e.amountCents<=0)return no('invalid-overdue');seen.add(e.reference);overdueExcludedCents+=e.amountCents}
  if(!Number.isSafeInteger(overdueExcludedCents))return no('amount-limit');
  const start=Date.parse(input.asOf+'T00:00:00Z'),DAY=86400000;
  const scenario=lag=>{
   const days=Array.from({length:91},(_,i)=>({date:new Date(start+i*DAY).toISOString().slice(0,10),incomingCents:0,outgoingCents:0}));
   let outsideIncomingCents=0,outsideOutgoingCents=0;
   for(const e of entries){const i=(Date.parse(e.date+'T00:00:00Z')-start)/DAY+(e.direction==='in'?lag:0);
    if(i>=91){if(e.direction==='in')outsideIncomingCents+=e.amountCents;else outsideOutgoingCents+=e.amountCents;continue}
    days[i][e.direction==='in'?'incomingCents':'outgoingCents']+=e.amountCents;
   }
   let balance=opening,peak=Math.max(0,reserve-opening),first=opening<reserve?input.asOf:null;
   for(const d of days){d.beforeReceiptsCents=balance-d.outgoingCents;balance=d.beforeReceiptsCents+d.incomingCents;d.closingCents=balance;d.lowestCents=Math.min(d.beforeReceiptsCents,balance);d.reserveGapCents=Math.max(0,reserve-d.lowestCents);peak=Math.max(peak,d.reserveGapCents);if(d.reserveGapCents>0&&!first)first=d.date;
    if(![d.incomingCents,d.outgoingCents,d.beforeReceiptsCents,balance,peak].every(Number.isSafeInteger))throw Error('overflow');
   }
   const weeks=Array.from({length:13},(_,i)=>{const w=days.slice(i*7,i*7+7);return {start:w[0].date,end:w[6].date,incomingCents:w.reduce((s,d)=>s+d.incomingCents,0),outgoingCents:w.reduce((s,d)=>s+d.outgoingCents,0),closingCents:w[6].closingCents,lowestCents:Math.min(i===0?opening:days[i*7-1].closingCents,...w.map(d=>d.lowestCents)),reserveGapCents:Math.max(i===0?Math.max(0,reserve-opening):0,...w.map(d=>d.reserveGapCents))}});
   return {weeks,firstReserveBreach:first,peakReserveGapCents:peak,outsideIncomingCents,outsideOutgoingCents};
  };
  try{return {...no('scenario-only'),openingCents:opening,reserveCents:reserve,delayDays:delay,base:scenario(0),delayed:scenario(delay),overdueExcludedCents,overdueExcludedCount:source.overdueReceipts.length,omitted:source.omitted??null,pendingState:source.pendingState,coverageVerified:false}}catch(_){return no('amount-limit')}
 }
 function commitmentReview(projection){
  const horizons=[7,14,30,91];
  function scenario(days){
   if(!Array.isArray(days)||days.length!==91)throw Error('invalid-projection');
   return horizons.map(horizon=>{
    let incoming=0,outgoing=0,net=0,peak=0,first=null,activeDays=0;
    const slice=days.slice(0,horizon);
    for(const d of slice){
     if(!Number.isSafeInteger(d.incomingCents)||d.incomingCents<0||!Number.isSafeInteger(d.outgoingCents)||d.outgoingCents<0)throw Error('invalid-projection-value');
     if(d.incomingCents||d.outgoingCents)activeDays++;
     incoming+=d.incomingCents;outgoing+=d.outgoingCents;
     // Payments first: timing stress from a hypothetical zero opening amount.
     net-=d.outgoingCents;
     if(net<0&&!first)first=d.date;
     peak=Math.max(peak,-net);
     net+=d.incomingCents;
     if(![incoming,outgoing,net,peak].every(Number.isSafeInteger))throw Error('projection-overflow');
    }
    return {horizon,start:slice[0].date,end:slice[slice.length-1].date,activeDays,incomingCents:incoming,outgoingCents:outgoing,netObservedCents:net,hypotheticalPeakGapCents:activeDays?peak:null,firstHypotheticalGapDate:first,actualFundingNeedCents:null};
   });
  }
  return {state:'partial-simulation',base:scenario(projection.base.days),delayed:scenario(projection.conservative.days),overdueReceiptsExcluded:projection.overdue.filter(x=>x.direction==='in').length,overduePaymentsIncluded:projection.overdue.filter(x=>x.direction==='out').length,openingBalanceVerified:false,coverageVerified:false,canPublish:false};
 }
 // Observed settlement timing from the due date still recorded on a paid title.
 // Not forecast accuracy: the original forecast may have been edited.
 function settlementTiming(rows,weeks,omitted){
  const scope=new Set(weeks),groups=new Map(),overall=new Map(),excluded={noDueDate:0,payroll:0},DAY=86400000;
  const add=(map,key,flow,category,x,delta)=>{
   const g=map.get(key)||{flow,category,count:0,earlyCount:0,onTimeCount:0,lateCount:0,amountCents:0,lateAmountCents:0,delays:[],maxLateDays:null};
   g.count++;g.amountCents+=x.cents;
   if(delta<0)g.earlyCount++;else if(delta===0)g.onTimeCount++;else{g.lateCount++;g.lateAmountCents+=x.cents;g.delays.push(delta);g.maxLateDays=Math.max(g.maxLateDays??0,delta)}
   map.set(key,g);
  };
  for(const x of rows){
   if(x.status!=='Realizado'||!scope.has(weekly.monday(x.day)))continue;
   if(['payroll','payroll_month','payroll_paid_date_view'].includes(x.sourceType)){excluded.payroll++;continue}
   if(!x.originalDueDate){excluded.noDueDate++;continue}
   const delta=(Date.parse(x.day+'T00:00:00Z')-Date.parse(x.originalDueDate+'T00:00:00Z'))/DAY;
   add(overall,x.flow,x.flow,null,x,delta);
   add(groups,JSON.stringify([x.flow,x.category]),x.flow,x.category,x,delta);
  }
  const output=g=>{const {delays,...rest}=g;const s=delays.sort((a,b)=>a-b),i=Math.floor(s.length/2);return {...rest,latePercent:Math.round(g.lateCount*100/g.count),medianLateDays:s.length>=4?(s.length%2?s[i]:(s[i-1]+s[i])/2):null}};
  const categories=groups.size<=500?[...groups.values()].map(output).sort((a,b)=>b.lateAmountCents-a.lateAmountCents||a.category.localeCompare(b.category,'pt-BR')):[];
  return {state:'partial-local',weeks:weeks.length,overall:[...overall.values()].map(output),categories,categoryLimitExceeded:groups.size>500,excluded,omitted,officialForecastAccuracy:null,canPublish:false};
 }
 function recordedHistory(rows,weeks,target,asOf,omitted){
  const scope=new Set(weeks),byWeek=new Map(),byCategory=new Map(),targetGroups=new Map(),overdue={in:{amountCents:0,count:0},out:{amountCents:0,count:0}},categories=new Set();
  const tally=(map,key,field,x)=>{const g=map.get(key)||{paidInCents:null,paidOutCents:null,plannedInCents:null,plannedOutCents:null,paidInCount:0,paidOutCount:0,plannedInCount:0,plannedOutCount:0};const count=field.replace('Cents','Count');g[field]=(g[field]??0)+x.cents;g[count]++;map.set(key,g)};
  const blank=()=>({paidInCents:null,paidOutCents:null,plannedInCents:null,plannedOutCents:null,paidInCount:0,paidOutCount:0,plannedInCount:0,plannedOutCount:0});
  for(const x of rows){
   const w=weekly.monday(x.day),field=(x.status==='Realizado'?'paid':'planned')+(x.flow==='Entrada'?'In':'Out')+'Cents';
   if(x.status==='Previsto'&&x.day<asOf){const o=overdue[x.flow==='Entrada'?'in':'out'];o.amountCents+=x.cents;o.count++}
   if(!scope.has(w)&&w!==target)continue;
   if(scope.has(w))tally(byWeek,w,field,x);
   if(x.flow!=='Saída')continue;
   categories.add(x.category);
   if(scope.has(w))tally(byCategory,JSON.stringify([w,x.category]),field,x);
   if(w===target)tally(targetGroups,x.category,field,x);
  }
  const allWeeks=weeks.map(week=>({week,...(byWeek.get(week)||blank())}));
  const observedWeeks=allWeeks.filter(x=>x.paidInCount+x.paidOutCount>0).length;
  const actions=[];
  if(overdue.in.count)actions.push({code:'review-overdue-receipts',count:overdue.in.count,amountCents:overdue.in.amountCents});
  if(overdue.out.count)actions.push({code:'review-overdue-payments',count:overdue.out.count,amountCents:overdue.out.amountCents});
  if(omitted)actions.push({code:'review-omitted',count:omitted});
  if(observedWeeks<weeks.length)actions.push({code:'review-history-gaps',count:weeks.length-observedWeeks});
  const maxCategories=500,categoryRows=categories.size>maxCategories?[]:[...categories].sort((a,b)=>a.localeCompare(b,'pt-BR')).map(category=>{
   const targetRow=targetGroups.get(category)||blank();
   const historical=weeks.map(week=>{const r=byCategory.get(JSON.stringify([week,category]))||blank();return {week,paidCents:r.paidOutCents,plannedCents:r.plannedOutCents,paidCount:r.paidOutCount,plannedCount:r.plannedOutCount}});
   const samples=historical.filter(x=>x.paidCount>0&&Number.isSafeInteger(x.paidCents)).map(x=>x.paidCents).sort((a,b)=>a-b);
   const targetKnown=targetRow.paidOutCount+targetRow.plannedOutCount>0;
   const observedTotal=targetKnown?(targetRow.paidOutCents??0)+(targetRow.plannedOutCents??0):null;
   // A descriptive reference only, based on nonempty weeks. Never a complete
   // historical baseline, never fill absent weeks with zero or claim overspend.
   const i=Math.floor(samples.length/2),enough=samples.length>=4;
   const reference=enough?(samples.length%2?samples[i]:Math.round(samples[i-1]/2+samples[i]/2)):null;
   const difference=reference!==null&&observedTotal!==null?observedTotal-reference:null;
   const signal=!enough||!targetKnown?'insufficient-observations':observedTotal>samples[samples.length-1]?'above-recorded-range':observedTotal<samples[0]?'below-recorded-range':'within-recorded-range';
   return {category,targetPaidCents:targetRow.paidOutCents,targetPlannedCents:targetRow.plannedOutCents,recordedWeeks:samples.length,history:historical,observedComparison:{state:'partial-reference',observedTotalCents:observedTotal,medianRecordedCents:reference,minRecordedCents:enough?samples[0]:null,maxRecordedCents:enough?samples[samples.length-1]:null,differenceCents:difference,signal,recordedWeeks:samples.length,totalWeeks:weeks.length,official:false}};
  });
  if(categories.size>maxCategories)actions.push({code:'review-category-count',count:categories.size});
  return {state:'observed-incomplete',weeks:allWeeks,categories:categoryRows,categoryCount:categories.size,observedWeeks,overdue,actions,officialBaseline:null,canPublish:false};
 }

 // Drafts are explicitly excluded from the accounting ledger. Exact source identities and revisions are mandatory.
 function payrollWeek10015(day,holidays,calendar){
  if(!date(day)||!Array.isArray(holidays)||holidays.some(h=>!date(h))||typeof calendar?.due!=='function')return null;
  const [y,m]=day.split('-').map(Number),weeks=[];
  for(const offset of [-1,0,1]){const month=new Date(Date.UTC(y,m-1+offset,1)),year=month.getUTCFullYear(),competence=new Date(Date.UTC(year,month.getUTCMonth()-1,1)).toISOString().slice(0,7);
   const fixed=['01-01','04-21','05-01','09-07','10-12','11-02','11-15','11-20','12-25'].map(x=>year+'-'+x);
   try{const c=calendar.due({competence,asOf:day,holidays:[...new Set([...holidays,...fixed])]});for(const d of [c.fifthDay,c.candidateOperationalDate])if(date(d))weeks.push({week:weekly.monday(d),fifthDay:c.fifthDay})}catch(_){return null}
  }
  const match=weeks.find(x=>x.week===weekly.monday(day));return {protected:!!match,fifthDay:match?.fifthDay||null};
 }
 function customizeSupplierSchedule10015(plan,{policy,holidays=[],asOf,dates}={},calendar){
  if(plan?.state!=='simulation-only'||!['allow','avoid'].includes(policy)||!date(asOf)||!Array.isArray(holidays)||holidays.length>500||holidays.some(h=>!date(h))||!Array.isArray(plan.schedule))return null;
  if(dates!==undefined&&(!Array.isArray(dates)||dates.length!==plan.schedule.length))return null;
  const schedule=[],warnings=[];let prior='';
  for(let i=0;i<plan.schedule.length;i++){
   const original=plan.schedule[i];let due=dates===undefined?original.date:dates[i];if(!date(due)||due<asOf)return null;
   if(dates===undefined&&policy==='avoid'){
    let attempts=0;while(attempts++<520){const w=payrollWeek10015(due,holidays,calendar);if(!w)return null;if(!w.protected&&(!prior||weekly.monday(due)>weekly.monday(prior)))break;due=new Date(Date.parse(due+'T00:00:00Z')+7*86400000).toISOString().slice(0,10)}
    if(attempts>520)return null;
   }
   if(prior&&due<=prior)return null;const w=payrollWeek10015(due,holidays,calendar);if(!w||policy==='avoid'&&w.protected)return null;
   if(w.protected)warnings.push({number:original.number,date:due,fifthDay:w.fifthDay});
   schedule.push({...original,date:due});prior=due;
  }
  return {...plan,schedule,customDatesV10015:true,payrollPolicyV10015:policy,payrollHolidaysV10015:[...new Set(holidays)].sort(),payrollWarningsV10015:warnings};
 }
 // A successful fresh WAL observation may change only the evidence flag, not the negotiated data.
 function sameSupplierPlan10016(before,after){
  if(before?.state!=='simulation-only'||after?.state!=='simulation-only'||after.pendingObserved!==true||after.issues?.length||after.existingDebt)return false;
  const comparable=x=>{const {pendingObserved,...business}=x;return JSON.stringify(business)};
  return comparable(before)===comparable(after);
 }
 function supplierDraft(plan,remote,options){
  const {reference,supplierId,frequency,firstDate,createdAt,hubIds,confirmed}=options||{};
  if(!plan||plan.state!=='simulation-only'||plan.existingDebt||plan.issues.length||!plan.pendingObserved||(!plan.notes.length&&plan.manualTotalV10013!==true)||!confirmed||!/^[-a-f0-9]{36}$/i.test(reference||'')||!Array.isArray(remote?.purchases)||!Array.isArray(remote?.hub)||!Array.isArray(hubIds)||new Set(hubIds).size!==hubIds.length)return null;
  const active=r=>r&&r.deleted_at==null&&Number.isSafeInteger(Number(r.revision))&&Number(r.revision)>0&&r.data&&id(r.data.id)===id(r.entity_id);
  const chosen=[];let sourceDebt=null;
  if(plan.registeredDebt){const r=remote.sourceDebt,p=plan.registeredDebt;if(!active(r)||id(r.entity_id)!==p.id||id(r.data.supplierId)!==id(supplierId)||r.data.active===false||r.data.supplierAgreementV10003||r.data.kind||cents(r.data.originalValue)!==p.original||p.balance!==plan.balance)return null;sourceDebt={...p,revision:Number(r.revision)}}
  for(const n of plan.notes){const rr=remote.purchases.filter(r=>id(r.entity_id)===n.id);if(rr.length!==1||!active(rr[0]))return null;const r=rr[0],p=r.data;
   if(id(p.supplierId)!==id(supplierId)||id(p.invoiceNumber)!==n.invoice||!['Pendente','Parcial','Em aberto','Vencido','Aberto','A pagar'].includes(p.status)||cents(p.total)!==n.gross||cents(p.paid??p.paidAmount??0)!==n.paid||date(p.date)!==n.date||date(p.dueDate)!==n.dueDate||p.supplierDebtId)return null;
   chosen.push({...n,revision:Number(r.revision)});
  }
  if(remote.purchases.length!==chosen.length)return null;
  const hub=[];
  for(const key of hubIds){const rr=remote.hub.filter(r=>id(r.entity_id)===key);if(rr.length!==1||!active(rr[0]))return null;const r=rr[0],p=r.data,v=cents(p.value);
   if(p.flow!=='Saída'||p.status!=='Previsto'||!date(p.date)||v===null||v<=0||p.sourceType||p.sourceId||p.kind?.startsWith?.('hub_settings'))return null;
   hub.push({id:key,revision:Number(r.revision),date:p.date,amount:v,description:String(p.description||p.category||'')});
  }
  const hubTotal=hub.reduce((n,x)=>n+x.amount,0);
  if(hubTotal>plan.balance||plan.schedule.reduce((n,x)=>n+x.amount,0)!==plan.balance)return null;
  if(plan.manualTotalV10013===true&&(!Number.isSafeInteger(plan.balance)||plan.balance<=0||plan.notesBalanceCents!==chosen.reduce((n,x)=>n+x.balance,0)||typeof plan.manualReason!=='string'||plan.manualReason.trim().length<3||plan.manualReason.length>500))return null;
  return {id:'supplier-draft-'+reference,active:false,status:'Rascunho',kind:'supplier_negotiation_draft_v10002',supplierId:id(supplierId),supplierName:plan.supplierName,originalValue:plan.balance/100,grossCents:plan.gross,paidCents:plan.paid,balanceCents:plan.balance,...(plan.manualTotalV10013===true?{manualTotalV10013:true,notesBalanceCents:plan.notesBalanceCents,manualReason:plan.manualReason}:{}),...(sourceDebt?{sourceDebtV10014:sourceDebt}:{}),...(plan.customDatesV10015===true?{customDatesV10015:true,payrollPolicyV10015:plan.payrollPolicyV10015,payrollHolidaysV10015:plan.payrollHolidaysV10015}:{}),frequency,firstDate,notesSnapshot:chosen,hubSnapshot:hub,hubMatchedCents:hubTotal,unmatchedCents:plan.balance-hubTotal,schedule:plan.schedule,createdAt,canPublish:false};
 }
 return {inspect,reserveScenario,supplierPlan,supplierDraft,registeredDebt,payrollWeek10015,customizeSupplierSchedule10015,sameSupplierPlan10016};
});
