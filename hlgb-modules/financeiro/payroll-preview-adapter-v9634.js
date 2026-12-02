'use strict';
(function(root,api){if(typeof module==='object'&&module.exports)module.exports=api;else root.HLGBPayrollPreview9634=api;})(typeof globalThis==='object'?globalThis:this,(function factory(calendar){
 const id=v=>typeof v==='string'||(typeof v==='number'&&Number.isSafeInteger(v))?String(v).trim():'';
 const deleted=x=>!!(x?.deleted===true||x?.deleted_at||x?.deletedAt||x?._deleted===true||x?.tombstone===true);
 const cents=v=>{if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(\.\d{1,2})?$/.test(v)))return null;const x=Number(v),c=Math.round(x*100);return Number.isSafeInteger(c)&&c>=0&&c<=1000000000&&Math.abs(x*100-c)<.00001?c:null};
 const validDate=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 function employment(p,month){
  const [y,m]=month.split('-').map(Number),start=month+'-01',end=new Date(Date.UTC(y,m,0)).toISOString().slice(0,10);
  if(!p||p.hireDate&&!validDate(p.hireDate)||p.terminationDate&&!validDate(p.terminationDate)||p.hireDate&&p.terminationDate&&p.terminationDate<p.hireDate)return 'invalid';
  if(p.hireDate>end||p.terminationDate&&p.terminationDate<start)return 'outside';
  if(!validDate(p.hireDate)||p.active===false&&!p.terminationDate)return 'unknown';
  return 'inside';
 }
 function pendingInfo9961(pending){const ids=new Set();let invalid=0;for(const raw of Array.isArray(pending?.ids)?pending.ids:[]){const m=typeof raw==='string'?raw.match(/^([A-Za-z][A-Za-z0-9_]*)(?:::|\|)([^|]+)$/):null;if(!m||!m[2].trim()||m[2]!==m[2].trim()||m[2].includes('::')){invalid++;continue}ids.add(m[1]+'::'+m[2])}return {ids,observed:pending?.state==='observed'&&Array.isArray(pending.ids)&&!invalid,invalid};}
 function coverage(employees,rows,month,pending,accepted=null){
  const out={state:'local-coverage',expectedCount:0,validCount:0,missingCount:0,reviewCount:0,unexpectedCount:0,pendingObserved:false,pendingUnloadedCount:0,canPublish:false};
  const persons=new Map(),counts=new Map(),rowCounts=new Map(),byEmployee=new Map(),info=pendingInfo9961(pending),pendingIds=info.ids;out.pendingObserved=info.observed;
  const liveRows=(Array.isArray(rows)?rows:[]).filter(r=>r&&!deleted(r)&&r.month===month);
  const isPending=(mod,k)=>pendingIds.has(mod+'::'+k)||pendingIds.has(mod+'|'+k);
  for(const p of employees){if(!p||deleted(p))continue;const k=id(p.id);if(!k){out.reviewCount++;continue}persons.set(k,persons.has(k)?null:p)}
  for(const r of liveRows){const k=id(r.employeeId),rid=id(r.id);counts.set(k,(counts.get(k)||0)+1);rowCounts.set(rid,(rowCounts.get(rid)||0)+1);byEmployee.set(k,r)}
  const allPayrollIds=new Set(liveRows.map(r=>id(r.id)));for(const key of pendingIds){if(key.startsWith('payroll::')&&!allPayrollIds.has(key.slice('payroll::'.length))||key.startsWith('employees::')&&!persons.has(key.slice('employees::'.length)))out.pendingUnloadedCount++;}
  const expected=new Set(),review=new Set();
  for(const [k,p] of persons){
   const status=employment(p,month);
   if(isPending('employees',k)||status==='unknown'||status==='invalid'){review.add(k);continue}
   if(status==='inside')expected.add(k);
  }
  out.expectedCount=expected.size;out.reviewCount+=review.size;
  for(const k of expected){const n=counts.get(k)||0,r=byEmployee.get(k),rid=id(r?.id);if(n===0)out.missingCount++;else if(n===1&&rid&&rowCounts.get(rid)===1&&!isPending('payroll',rid)&&r.pendingSync!==true&&r.walPending!==true&&r.unverified!==true&&typeof r.paid==='boolean'&&(!accepted||accepted.has(k)))out.validCount++;else out.reviewCount++}
  for(const k of counts.keys())if(!expected.has(k)&&!review.has(k))out.unexpectedCount++;
  out.complete=out.pendingObserved&&out.pendingUnloadedCount===0&&out.missingCount===0&&out.reviewCount===0&&out.unexpectedCount===0;
  return out;
 }
 function inspect(ctx,opt){
  const empty=reason=>({state:'unavailable',reason,amount:null});
  if(ctx?.authenticated!==true||ctx?.payrollAllowed!==true)return empty('permission');
  if(!Array.isArray(ctx.db?.payroll)||!Array.isArray(ctx.db?.employees)||typeof ctx.payrollCalc!=='function')return empty('source-unavailable');
  let date;try{date=calendar.due({...opt,holidayCoverageVerified:false,agreementVerified:false,bankCoverageVerified:false})}catch(_){return empty('calendar-unavailable')}
  const month=date.competence,rows=ctx.db.payroll.filter(x=>x&&!deleted(x)&&x.month===month),people=new Map(),seen=new Set(),rowCounts=new Map(),employeeCounts=new Map(),issues=[],local=[];
  for(const p of ctx.db.employees){const k=id(p?.id);if(k&&!deleted(p))people.set(k,people.has(k)?null:p)}
  for(const row of rows){const k=id(row.id),e=id(row.employeeId);rowCounts.set(k,(rowCounts.get(k)||0)+1);employeeCounts.set(e,(employeeCounts.get(e)||0)+1)}
  const pending=ctx.pendingEvidence||{state:'incomplete',ids:[]},pendingIds=pendingInfo9961(pending).ids,isPending=(mod,k)=>pendingIds.has(mod+'::'+k);
  for(const row of rows){
   const key=id(row.id),emp=id(row.employeeId),person=people.get(emp);
   if(!key||!emp||!person||rowCounts.get(key)!==1||employeeCounts.get(emp)!==1||seen.has(emp)||isPending('payroll',key)||isPending('employees',emp)||row.pendingSync===true||row.walPending===true||row.unverified===true||typeof row.paid!=='boolean'){issues.push('invalid-or-unverified-row');continue}
   const status=employment(person,month);
   if(status==='outside'||status==='invalid'){issues.push(status==='outside'?'employee-outside-competence':'invalid-employment-dates');continue}
   if(status==='unknown')issues.push('employment-period-unconfirmed');
   seen.add(emp);
   let v=null,paid=row.paid;
   if(paid){const day=typeof row.paidAt==='string'?row.paidAt.slice(0,10):'';const d=Date.parse(day+'T00:00:00Z');if(/^\d{4}-\d{2}-\d{2}$/.test(day)&&Number.isFinite(d)&&new Date(d).toISOString().slice(0,10)===day&&day<=opt.asOf)v=cents(row.paidValue);}
   else {try{const clone=x=>JSON.parse(JSON.stringify(x));v=cents(ctx.payrollCalc(clone(row),clone(person))?.net)}catch(_){}}
   if(v===null){issues.push(paid?'paid-without-evidence':'official-calc-unavailable');continue}
   local.push({employeeId:emp,netCents:v,status:paid?'paid':'open',competence:month,verified:false});
  }
  const open=local.reduce((s,x)=>s+(x.status==='open'?x.netCents:0),0),paid=local.reduce((s,x)=>s+(x.status==='paid'?x.netCents:0),0);if(!Number.isSafeInteger(open)||!Number.isSafeInteger(paid))return empty('amount-limit');
  return {state:'local-preview-only',calendar:date,coverage:coverage(ctx.db.employees,rows,month,pending,new Set(local.map(x=>x.employeeId))),observedEmployeeCount:local.length,localOpenCents:open,localPaidCents:paid,officialAmountCents:null,amountQuality:'incomplete',issues,canPublish:false,reason:'Prévia local não conciliada; calendário, cobertura de funcionários e cálculos precisam de confirmação.'};
 }
 return {inspect,coverage};
})((typeof module==='object'&&module.exports?require('./payroll-fifth-day-v9632.js'):globalThis.HLGBPayrollCalendar9632)));
