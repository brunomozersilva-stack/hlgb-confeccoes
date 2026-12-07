/* node --test tests/hub-payroll-paid-date-v9515.cjs */
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),path=require('node:path');
function load(){
 const context={window:{},db:{hubFinanceEntries:[],payroll:[]}};
 context.window.hlgb916HubWeekEntries=()=>[];
 context.window.hlgb9163SyncAllPayrollMonths=async()=>{throw Error('monthly legacy routine should be disabled')};
 vm.runInNewContext(fs.readFileSync(path.join(__dirname,'../release-hub-payroll-paid-date-v9515.js'),'utf8'),context);
 return context;
}
const old={id:'payroll-month-2026-11',sourceType:'payroll_month',sourceId:'2026-11',date:'2026-11-05',value:39637.93,status:'Realizado',category:'Funcionários',flow:'Saída'};
const paid=[
 {id:'1',month:'2026-11',paid:true,paidAt:'2026-11-05',paidValue:1876.24},
 {id:'2',month:'2026-11',paid:true,paidAt:'2026-11-06',paidValue:37761.69},
 {id:'3',month:'2026-11',paid:true,paidAt:'2026-11-09',paidValue:16324.43},
 {id:'4',month:'2026-11',paid:false,paidAt:'',paidValue:0},
];
function val(rows){return Math.round(rows.reduce((s,x)=>s+(Number(x.value)||0),0)*100)/100}
test('pagamento de 9/11 não muda valor pago entre 2 e 8/11',()=>{
 const c=load(),hub=[old,{id:88,date:'2026-11-06',flow:'Saída',value:100,category:'Transporte'}];
 c.db={hubFinanceEntries:hub,payroll:paid};
 const last=c.window.hlgb916HubWeekEntries({start:'2026-11-02',end:'2026-11-08'});
 const now=c.window.hlgb916HubWeekEntries({start:'2026-11-09',end:'2026-11-15'});
 assert.equal(val(last.filter(x=>x.category==='Funcionários')),39637.93);
 assert.equal(val(now.filter(x=>x.category==='Funcionários')),16324.43);
 assert.equal(val(last),39737.93);
 assert.equal(hub[0].value,39637.93); // no mutation
 assert.equal(hub.length,2);
 assert.equal(now.find(x=>x.sourceType==='payroll_paid_date_view').date,'2026-11-09');
});
test('sem pagamento em outra semana, não replica o consolidado',()=>{
 const c=load(),rows=c.window.hlgbHubPayrollPaidDate9515.rows([old],paid);
 assert.equal(rows.filter(x=>x.sourceType==='payroll_month').length,0);
 assert.equal(rows.filter(x=>x.sourceType==='payroll_paid_date_view').length,3);
 assert.equal(val(rows),55962.36);
});
test('sem data ou valor comprovado, preserva lançamento antigo e não inventa nova data',()=>{
 const c=load();
 for (const invalid of [{...paid[0],paidAt:''},{...paid[0],paidValue:null},{...paid[0],id:''}]){
  const r=c.window.hlgbHubPayrollPaidDate9515.rows([old],[invalid]);
  assert.equal(r.length,1);
  assert.equal(r[0].id,old.id);
 }
});
test('marcar como pago não grava no banco nem executa sincronização mensal antiga',async()=>{
 const c=load();
 let result=await c.window.hlgb9163SyncAllPayrollMonths();
 assert.equal(result.skipped,true);
 assert.equal(c.window.hlgbHubPayrollPaidDate9515.status().automaticMonthlyResyncDisabled,true);
});
test('pagamento de mês anterior feito hoje segue a data real',()=>{
 const c=load(),r=c.window.hlgbHubPayrollPaidDate9515.rows([],[
  {id:'out',month:'2026-10',paid:true,paidAt:'2026-11-09',paidValue:500}
 ]);
 assert.equal(r.length,1);
 assert.equal(r[0].date,'2026-11-09');
 assert.equal(r[0].sourceId,'2026-10');
});

test('dezembro: 28.758,92 na primeira semana e 23.032,31 na segunda, sem duplicar consolidado',()=>{const c=load(),legacy={...old,id:'payroll-month-2026-12',sourceId:'2026-12',date:'2026-12-04',value:28758.92},rows=[{id:'a',month:'2026-12',paid:true,paidAt:'2026-12-04',paidValue:13654.79},{id:'b',month:'2026-12',paid:true,paidAt:'2026-12-05',paidValue:15104.13},{id:'c',month:'2026-12',paid:true,paidAt:'2026-12-07',paidValue:23032.31},{id:'gone',month:'2026-12',paid:true,paidAt:'2026-12-07',paidValue:999,tombstone:true}];c.db={hubFinanceEntries:[legacy],payroll:rows};assert.equal(val(c.window.hlgbHubPayrollPaidDate9515.effectiveRows()),51791.23);assert.equal(val(c.window.hlgb916HubWeekEntries({start:'2026-11-30',end:'2026-12-06'})),28758.92);assert.equal(val(c.window.hlgb916HubWeekEntries({start:'2026-12-07',end:'2026-12-13'})),23032.31);assert.equal(legacy.value,28758.92);});

test('formas realizadas: separa Pix, dinheiro e forma desconhecida sem duplicar o consolidado nem inferir formas aceitas',()=>{const c=load(),api=c.window.hlgbHubPayrollPaidDate9515,rs=api.rows([old,{id:'manual',status:'Realizado',flow:'Saída',date:'2026-11-05',value:40,acceptedMethods:['Cheque','Pix']},{id:'income',status:'Realizado',flow:'Entrada',value:50,paymentMethod:'PIX'},{id:'future',status:'Previsto',flow:'Saída',value:100,paymentMethod:'Pix'}],[{...paid[0],paidValue:100,paymentMethod:'PIX'},{...paid[1],paidAt:paid[0].paidAt,paidValue:200,paymentMethod:'Dinheiro'},{...paid[2],paidAt:paid[0].paidAt,paidValue:300}]);const groups=Object.fromEntries(Array.from(api.actualMethods(rs),x=>[x.method,{in:x.inCents,out:x.outCents}]));assert.equal(rs.filter(x=>x.sourceType==='payroll_paid_date_view').length,1);assert.deepEqual(groups.Pix,{in:5000,out:10000});assert.deepEqual(groups.Dinheiro,{in:0,out:20000});assert.deepEqual(groups['Não informada'],{in:0,out:34000});assert.equal(Object.values(groups).reduce((n,g)=>n+g.out,0),64000);});

test('folha histórica sem meio comprovado não aparece como Pix na visão semanal',()=>{const c=load(),api=c.window.hlgbHubPayrollPaidDate9515;const out=api.rows([old],[paid[0]]);assert.deepEqual(Array.from(out[0].acceptedMethods),['Não informada']);assert.equal(api.actualMethods(out)[0].outCents,187624);assert.equal(api.actualMethods([{status:'Realizado',flow:'Saída',value:1,paymentMethod:'constructor'}])[0].method,'Não informada');});
