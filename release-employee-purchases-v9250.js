/* HLGB v92.50 — compras de funcionários com desconto em folha e baixa de estoque */
(function(){
'use strict';
const V='2026.10.03-employee-purchases-v9250';
const sid=v=>String(v??''),q=v=>Math.max(0,Number(v)||0),today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const escSafe=v=>typeof esc==='function'?esc(v):sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const moneySafe=v=>typeof money==='function'?money(v):Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const clone=v=>{try{return structuredClone(v)}catch(e){return JSON.parse(JSON.stringify(v))}};
function arr(n){try{db[n]=Array.isArray(db[n])?db[n]:[];return db[n]}catch(e){return []}}
function upsert(module,row){const a=arr(module),i=a.findIndex(x=>sid(x.id)===sid(row.id));if(i>=0)a[i]=clone(row);else a.push(clone(row));try{localSaveOnly()}catch(e){}}
async function saveRow(module,row,deleted=false){
 if(typeof cloudEnsureFreshSession==='function')await cloudEnsureFreshSession(false);
 if(typeof window.hlgbRecordSaveWithRetry!=='function')throw new Error('Gravação multiusuário indisponível.');
 const r=await window.hlgbRecordSaveWithRetry(module,sid(row.id),clone(row),!!deleted);
 if(!r||r.applied!==true)throw new Error(r?.reason||'A nuvem não confirmou a alteração.');
 if(deleted){const a=arr(module),i=a.findIndex(x=>sid(x.id)===sid(row.id));if(i>=0)a.splice(i,1);return true}
 const v=r.data||row;upsert(module,v);return v;
}
function productStock(product){
 const n=sid(product?.name).trim().toLowerCase(),rows=arr('stock').filter(s=>sid(s.item).trim().toLowerCase()===n&&/pronto|acabado/i.test(s.cat||''));return {rows,qty:rows.reduce((a,s)=>a+q(s.qty),0)};
}
function ensure(){
 const page=document.getElementById('folhaPagamento');if(!page||document.getElementById('employeePurchases9250'))return;
 const p=document.createElement('div');p.id='employeePurchases9250';p.className='panel';
 p.innerHTML='<h2>🛍️ Compras dos funcionários / desconto em folha</h2><div class="sub">Registre as peças retiradas. O estoque é baixado e a compra é lançada automaticamente como desconto na folha escolhida.</div><div class="toolbar" style="margin-top:10px"><button class="primary" onclick="newEmployeePurchase9250()">+ Registrar compra</button></div><div id="employeePurchaseCards9250" class="cards"></div><div id="employeePurchaseTable9250"></div>';
 const advance=document.getElementById('advanceSummaryCards')?.closest('.panel');if(advance)advance.insertAdjacentElement('afterend',p);else page.insertBefore(p,page.children[2]||null);render();
}
window.newEmployeePurchase9250=function(){
 let saving=false,attempted=false;
 const purchaseId='empbuy-'+Date.now()+'-'+Math.random().toString(36).slice(2,10);
 const emps=arr('employees').filter(x=>x.active!==false),products=arr('products').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR'));
 openModal('Compra de funcionário','<div class="grid"><div class="field"><label>Funcionário</label><select id="empBuyEmp9250"><option value="">Selecione</option>'+emps.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name)+'</option>').join('')+'</select></div><div class="field"><label>Produto</label><select id="empBuyProd9250" onchange="updateEmployeePurchasePreview9250()"><option value="">Selecione</option>'+products.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name)+'</option>').join('')+'</select></div><div class="field"><label>Tamanho</label><input id="empBuySize9250" placeholder="P, M, G..."></div><div class="field"><label>Cor</label><input id="empBuyColor9250"></div><div class="field"><label>Quantidade</label><input id="empBuyQty9250" type="number" min="1" step="1" value="1" oninput="updateEmployeePurchasePreview9250()"></div><div class="field"><label>Preço normal por peça</label><input id="empBuyPrice9250" type="number" min="0" step=".01" oninput="updateEmployeePurchasePreview9250()"></div><div class="field"><label>Desconto concedido no total</label><input id="empBuyDiscount9250" type="number" min="0" step=".01" value="0" oninput="updateEmployeePurchasePreview9250()"></div><div class="field"><label>Valor final manual (opcional)</label><input id="empBuyFinal9250" type="number" min="0" step=".01" oninput="updateEmployeePurchasePreview9250()"></div><div class="field"><label>Folha para desconto</label><input id="empBuyMonth9250" type="month" value="'+today().slice(0,7)+'"></div></div><div id="empBuyPreview9250" class="panel"></div><div class="field"><label>Observação</label><input id="empBuyNote9250"></div><button class="primary modalSave">Confirmar compra, baixar estoque e lançar na folha</button>',async()=>{
   if(saving||attempted)return;
   const emp=emps.find(x=>sid(x.id)===sid(document.getElementById('empBuyEmp9250')?.value)),prod=products.find(x=>sid(x.id)===sid(document.getElementById('empBuyProd9250')?.value)),qtyv=Math.floor(q(document.getElementById('empBuyQty9250')?.value));if(!emp||!prod||qtyv<=0)return alert('Escolha funcionário, produto e quantidade.');
   const stock=productStock(prod);if(stock.qty<qtyv&&!confirm('O estoque cadastrado deste produto é '+stock.qty+' peça(s), menor que a retirada de '+qtyv+'. Continuar?'))return;
   const unit=q(document.getElementById('empBuyPrice9250')?.value),discount=q(document.getElementById('empBuyDiscount9250')?.value),manual=document.getElementById('empBuyFinal9250')?.value,final=manual!==''?q(manual):Math.max(0,unit*qtyv-discount);
   const row={id:purchaseId,employeeId:emp.id,employeeName:emp.name,productId:prod.id,productName:prod.name,size:document.getElementById('empBuySize9250')?.value?.trim()||'',color:document.getElementById('empBuyColor9250')?.value?.trim()||'',qty:qtyv,unitPrice:unit,discount,finalValue:final,remaining:final,payrollMonth:document.getElementById('empBuyMonth9250')?.value||today().slice(0,7),date:today(),status:'Pendente',note:document.getElementById('empBuyNote9250')?.value?.trim()||'',createdAt:new Date().toISOString()};
   if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(row.payrollMonth))return alert('Selecione uma competência válida.');
   if(final>0){try{checkPurchasePayroll9993(emp,row.payrollMonth)}catch(e){return alert(e.message)}}
   saving=true;attempted=true;let stage='compra';
   try{
     await saveRow('employeePurchases',row);stage='estoque';let left=qtyv;
     for(const st of stock.rows){if(left<=0)break;const take=Math.min(left,q(st.qty));await saveRow('stock',{...clone(st),qty:q(st.qty)-take,updatedAt:new Date().toISOString()});left-=take}
     stage='folha';if(final>0)await postPurchase9993(row.id);else await saveRow('employeePurchases',{...row,status:'Quitado',remaining:0});
     closeModal();render();try{renderStock?.()}catch(e){};try{renderPayroll?.()}catch(e){}
     alert(final>0?'Compra registrada e desconto lançado na folha '+row.payrollMonth+'.':'Compra sem valor a descontar registrada.');
   }catch(e){closeModal();render();try{renderStock?.()}catch(_){};try{renderPayroll?.()}catch(_){};alert('Não repita a compra. '+(stage==='folha'?'A compra e a baixa de estoque já foram registradas. Confira o lançamento na folha pela compra existente.':stage==='estoque'?'A compra foi registrada; confira a baixa do estoque antes de qualquer novo lançamento.':'Não foi possível confirmar o registro da compra. Confira a lista antes de tentar novamente.')+' '+(e?.message||e))}finally{saving=false}
 });
 setTimeout(()=>window.updateEmployeePurchasePreview9250(),30);
};
window.updateEmployeePurchasePreview9250=function(){
 const prod=arr('products').find(x=>sid(x.id)===sid(document.getElementById('empBuyProd9250')?.value)),qtyv=Math.floor(q(document.getElementById('empBuyQty9250')?.value)||1),price=document.getElementById('empBuyPrice9250'),box=document.getElementById('empBuyPreview9250');
 if(prod&&price&&price.value==='')price.value=q(prod.price).toFixed(2);
 const unit=q(price?.value),disc=q(document.getElementById('empBuyDiscount9250')?.value),manual=document.getElementById('empBuyFinal9250')?.value,final=manual!==''?q(manual):Math.max(0,unit*qtyv-disc),stock=prod?productStock(prod):{qty:0};
 if(box)box.innerHTML='<b>Estoque disponível:</b> '+stock.qty.toLocaleString('pt-BR')+' peça(s) · <b>Valor normal:</b> '+moneySafe(unit*qtyv)+' · <b>Valor a descontar:</b> '+moneySafe(final);
};

const purchasePosting9993=new Set();
function checkPurchasePayroll9993(emp,month){
 if(emp?.terminationDate&&String(month)>=String(emp.terminationDate).slice(0,7))throw Error('Funcionário desligado nesta competência.');
 const rows=arr('payroll').filter(x=>sid(x.employeeId)===sid(emp.id)&&x.month===month);
 if(rows.length>1)throw Error('Mais de uma folha para o funcionário. Confira antes de lançar a compra.');
 if(rows[0]?.paid)throw Error('Esta folha já foi paga. Escolha uma competência em aberto.');
 return rows[0]||null;
}
async function postPurchase9993(id){
 const r=arr('employeePurchases').find(x=>sid(x.id)===sid(id));if(!r)throw Error('Compra não encontrada.');
 if(r.status==='Cancelado')throw Error('Compra cancelada.');
 if(r.postedToPayroll===true||r.status==='Quitado')return false;
 const emp=arr('employees').find(x=>sid(x.id)===sid(r.employeeId));if(!emp)throw Error('Funcionário não encontrado.');
 const month=r.payrollMonth||today().slice(0,7),value=Math.round(q(r.remaining??r.finalValue)*100)/100,key=sid(emp.id)+'|'+month;
 if(value<=0)return false;
 if(purchasePosting9993.has(key))throw Error('Já existe um lançamento em andamento para esta folha.');
 purchasePosting9993.add(key);
 try{
   if(typeof ensureEmployeePayrollForMonth!=='function')throw Error('Função da folha não disponível.');
   let payroll=checkPurchasePayroll9993(emp,month)||ensureEmployeePayrollForMonth(emp,month);
   if(!payroll)throw Error('Não foi possível criar/localizar a folha '+month+'.');
   if(payroll.paid)throw Error('Esta folha já foi paga.');
   payroll=clone(payroll);payroll.purchaseIds=Array.isArray(payroll.purchaseIds)?payroll.purchaseIds.map(String):[];
   if(payroll.purchaseIds.includes(sid(r.id)))throw Error('Compra já vinculada à folha. Confira o saldo; não lance novamente.');
   payroll.purchase=Math.round((q(payroll.purchase)+value)*100)/100;payroll.purchaseIds.push(sid(r.id));payroll.updatedAt=new Date().toISOString();
   const confirmed=await saveRow('payroll',payroll);
   if(!Array.isArray(confirmed.purchaseIds)||!confirmed.purchaseIds.map(String).includes(sid(r.id)))throw Error('Vínculo da compra não confirmado pela folha.');
   await saveRow('employeePurchases',{...clone(r),remaining:0,discountedValue:Math.round((q(r.discountedValue)+value)*100)/100,status:'Quitado',postedToPayroll:true,payrollRowId:confirmed.id,payrollMonth:month,postedAt:new Date().toISOString()});
   return true;
 }finally{purchasePosting9993.delete(key)}
}
window.postEmployeePurchaseToPayroll9250=async function(id){
 try{const changed=await postPurchase9993(id);render();try{renderPayroll?.()}catch(e){};alert(changed?'Compra lançada na folha como desconto.':'Compra já lançada ou sem saldo a descontar.')}catch(e){alert('Não foi possível lançar na folha: '+(e?.message||e))}
};

window.settleEmployeePurchase9250=async function(id){
 const r=arr('employeePurchases').find(x=>sid(x.id)===sid(id));if(!r)return;if(r.postedToPayroll===true||r.status==='Quitado'||r.status==='Cancelado')return alert('Esta compra não tem saldo disponível para abatimento.');const v=prompt('Valor descontado agora:',String(r.remaining??r.finalValue));if(v===null)return;const paid=q(String(v).replace(',','.'));if(paid<=0)return;
 const next={...clone(r),remaining:Math.max(0,q(r.remaining??r.finalValue)-paid),discountedValue:q(r.discountedValue)+paid,updatedAt:new Date().toISOString()};next.status=next.remaining<=0?'Quitado':'Parcial';
 try{await saveRow('employeePurchases',next);render();try{renderPayroll?.()}catch(e){}}catch(e){alert('Falha ao registrar desconto: '+(e?.message||e))}
};
window.cancelEmployeePurchase9250=async function(id){
 const r=arr('employeePurchases').find(x=>sid(x.id)===sid(id));if(!r||r.status==='Cancelado')return;
 if(r.postedToPayroll===true||arr('payroll').some(p=>Array.isArray(p.purchaseIds)&&p.purchaseIds.map(String).includes(sid(r.id))))return alert('Compra vinculada à folha. Confira e estorne o desconto na folha antes de cancelar; nenhum estoque foi alterado.');
 if(!confirm('Cancelar esta compra e devolver as peças ao estoque?'))return;
 const prod=arr('products').find(x=>sid(x.id)===sid(r.productId)),stock=prod?productStock(prod):{rows:[]};
 try{
   await saveRow('employeePurchases',{...clone(r),status:'Cancelado',remaining:0,cancelledAt:new Date().toISOString()});
   if(stock.rows.length){const st=stock.rows[0];await saveRow('stock',{...clone(st),qty:q(st.qty)+q(r.qty),updatedAt:new Date().toISOString()})}
   else if(prod)await saveRow('stock',{id:'stock-'+Date.now(),item:prod.name,cat:'Peças prontas — Pronto para venda',qty:q(r.qty),unit:'un.',min:0,createdAt:new Date().toISOString()});
   render();try{renderStock?.()}catch(e){}
 }catch(e){alert('Falha ao cancelar: '+(e?.message||e))}
};
function render(){
 const c=document.getElementById('employeePurchaseCards9250'),t=document.getElementById('employeePurchaseTable9250');if(!c||!t)return;
 const a=arr('employeePurchases').filter(x=>x.status!=='Cancelado'),pending=a.reduce((s,x)=>s+q(x.remaining??x.finalValue),0),month=today().slice(0,7),monthValue=a.filter(x=>sid(x.payrollMonth)===month).reduce((s,x)=>s+q(x.remaining??x.finalValue),0);
 c.innerHTML='<div class="card"><small>Pendente total</small><strong>'+moneySafe(pending)+'</strong></div><div class="card"><small>Para a folha atual</small><strong>'+moneySafe(monthValue)+'</strong></div><div class="card"><small>Lançamentos</small><strong>'+a.length+'</strong></div>';
 const rs=a.slice().sort((x,y)=>sid(y.date).localeCompare(sid(x.date))).map(x=>[escSafe(x.employeeName),escSafe(x.productName)+(x.size?' · '+escSafe(x.size):'')+(x.color?' · '+escSafe(x.color):''),q(x.qty).toLocaleString('pt-BR'),moneySafe(x.unitPrice),moneySafe(x.discount),moneySafe(x.finalValue),moneySafe(x.remaining??x.finalValue),escSafe(x.payrollMonth||'-'),escSafe(x.postedToPayroll===true?'Lançada na folha':x.status==='Pendente'?'Retirada — aguardando lançamento na folha':x.status),'<button class="primary" onclick="postEmployeePurchaseToPayroll9250(\''+escSafe(x.id)+'\')">Lançar na folha</button> <button class="secondary" onclick="settleEmployeePurchase9250(\''+escSafe(x.id)+'\')">Abater parcial</button> <button class="danger" onclick="cancelEmployeePurchase9250(\''+escSafe(x.id)+'\')">Cancelar/estornar</button>']);
 t.innerHTML=rs.length?table(['Funcionário','Produto','Qtd.','Preço','Desconto','Valor final','Saldo','Folha','Status','Ações'],rs):'<div class="empty">Nenhuma compra de funcionário cadastrada.</div>';
}

/* Relatório contábil: consulta somente leitura, uma competência, sem somar
   novamente os lançamentos vinculados aos descontos já existentes na folha. */
function accountingReport9991(data,month,companyOf=()=> ''){
 if(!/^\d{4}-(0[1-9]|1[0-2])$/.test(month))throw Error('Competência inválida.');
 const read=k=>{if(!Array.isArray(data?.[k]))throw Error('Fonte indisponível: '+k);return data[k]};
 const cents=v=>{if(v==null||v==='')return 0;const n=Number(v),c=Math.round(n*100);if(!Number.isFinite(n)||n<0||!Number.isSafeInteger(c))throw Error('Valor inválido no relatório.');return c};
 const live=x=>x&&!x.deleted_at&&!x.deletedAt&&!x.deleted&&!x._deleted&&!/cancelad|estornad|exclu[ií]d/i.test(sid(x.status));
 const employees=new Map(),groups=new Map(),warnings=[];
 for(const e of read('employees').filter(live)){const id=sid(e.id);if(id)employees.set(id,employees.has(id)?null:e)}
 function group(x){
  const id=sid(x.employeeId);if(!id)throw Error('Lançamento sem funcionário identificado. Confira antes de exportar.');
  if(!groups.has(id)){const e=employees.get(id);groups.set(id,{id,name:sid(x.employeeName||e?.name||'Funcionário '+id),company:sid(x.companyName||companyOf(e)||''),advance:0,purchase:0,paidAdvance:0,pendingAdvance:0,pendingPurchase:0,purchaseValue:0,advanceCount:0,purchaseCount:0,hasPayroll:false})}
  const g=groups.get(id);if(x.companyName)g.company=sid(x.companyName);if(x.employeeName)g.name=sid(x.employeeName);return g;
 }
 function unique(rows,label){const seen=new Set();for(const x of rows){const id=sid(x.id);if(!id||seen.has(id))throw Error(label+': registro sem ID ou duplicado. Confira antes de exportar.');seen.add(id)}return rows}
 for(const x of unique(read('payroll').filter(x=>live(x)&&x.month===month),'Folha')){
  const g=group(x);if(g.hasPayroll)throw Error('Mais de uma folha para '+g.name+' nesta competência. Confira antes de exportar.');
  g.hasPayroll=true;g.advance=cents(x.advance);g.purchase=cents(x.purchase);
 }
 for(const x of unique(read('employeeAdvances').filter(x=>live(x)&&x.month===month),'Vales')){
  const g=group(x),v=cents(x.value);if(sid(x.status).toLowerCase()==='pago'){g.paidAdvance+=v;g.advanceCount++}else g.pendingAdvance+=v;
 }
 for(const x of unique(read('employeePurchases').filter(x=>live(x)&&x.payrollMonth===month),'Compras')){
  const g=group(x);g.purchaseCount++;g.purchaseValue+=cents(x.finalValue);if(sid(x.status).toLowerCase()!=='quitado')g.pendingPurchase+=cents(x.remaining??x.finalValue);
 }
 const rows=[...groups.values()].filter(g=>g.advance||g.purchase||g.paidAdvance||g.pendingAdvance||g.pendingPurchase||g.purchaseCount).map(g=>({...g,total:g.advance+g.purchase,review:!g.hasPayroll?'Sem folha registrada':g.paidAdvance!==g.advance?'Vale pago e desconto da folha divergem':'',})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')||a.id.localeCompare(b.id));
 for(const g of rows){if(g.review)warnings.push(g.name+': '+g.review);if(g.pendingPurchase||g.pendingAdvance)warnings.push(g.name+': há valores pendentes, não incluídos no total da folha.')}
 return {month,rows,warnings};
}
const accountingHeaders9991=['Funcionário','Confecção','Vale na folha (R$)','Compra na folha (R$)','Total na folha (R$)','Vales pagos registrados (R$)','Vales aguardando pagamento (R$)','Compras registradas (R$)','Compras com saldo pendente (R$)','Conferência'];
const accountingMoney9991=c=>(c/100).toFixed(2).replace('.',',');
function accountingCells9991(g){return [g.name,g.company,accountingMoney9991(g.advance),accountingMoney9991(g.purchase),accountingMoney9991(g.total),accountingMoney9991(g.paidAdvance),accountingMoney9991(g.pendingAdvance),accountingMoney9991(g.purchaseValue),accountingMoney9991(g.pendingPurchase),g.review]}
function accountingCsv9991(report){
 const cell=v=>{let t=sid(v);if(/^[=+\-@\t\r\n]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
 return '\uFEFF'+[['Competência',report.month],accountingHeaders9991,...report.rows.map(accountingCells9991)].map(row=>row.map(cell).join(';')).join('\r\n');
}
const accountingSummaryHeaders9992=['Funcionário','Confecção','Vales na folha (R$)','Compras na folha (R$)','Total na folha (R$)','Compras pendentes (R$)','Vales não pagos (R$)'];
function accountingSummary9992(report){
 const rows=report.rows.slice();
 const totals=rows.reduce((t,g)=>({advance:t.advance+g.advance,purchase:t.purchase+g.purchase,total:t.total+g.total,pendingPurchase:t.pendingPurchase+g.pendingPurchase,pendingAdvance:t.pendingAdvance+g.pendingAdvance}),{advance:0,purchase:0,total:0,pendingPurchase:0,pendingAdvance:0});
 const cells=g=>[g.name,g.company,accountingMoney9991(g.advance),accountingMoney9991(g.purchase),accountingMoney9991(g.total),accountingMoney9991(g.pendingPurchase),accountingMoney9991(g.pendingAdvance)];
 return {rows,cells:rows.map(cells),totals,footer:cells({...totals,name:'TOTAL GERAL',company:''})};
}
function accountingSummaryCsv9992(report){
 const s=accountingSummary9992(report),cell=v=>{let t=sid(v);if(/^[=+\-@\t\r\n]/.test(t))t="'"+t;return '"'+t.replace(/"/g,'""')+'"'};
 return '\uFEFF'+[['Competência',report.month],accountingSummaryHeaders9992,...s.cells,s.footer].map(row=>row.map(cell).join(';')).join('\r\n');
}
function accountingAllowed9991(){try{return window.__HLGB_AUTH_READY===true&&typeof canOpenPage==='function'&&canOpenPage('folhaPagamento')===true}catch(_){return false}}
function openAccounting9991(){
 if(!accountingAllowed9991())return false;
 const selected=document.getElementById('payrollMonth')?.value||today().slice(0,7);
 openModal('Vales e compras — contabilidade','<div class="sub">Todos os funcionários com vales ou compras da competência aparecem aqui, mesmo antes do lançamento na folha. Valores pendentes são exibidos separadamente e não somados ao total da folha.</div><div class="toolbar" style="align-items:flex-end;flex-wrap:wrap;margin:12px 0"><div class="field"><label>Competência da folha</label><input id="hlgbAccountingMonth9991" type="month" value="'+escSafe(selected)+'"></div><button type="button" class="primary" id="hlgbAccountingCsv9991">Baixar resumo para contabilidade</button><button type="button" class="secondary" id="hlgbAccountingRefresh9991">Atualizar</button></div><div id="hlgbAccountingReport9991"></div><details id="hlgbAccountingDetails9992" style="margin-top:16px"><summary style="cursor:pointer;font-weight:700">Conferência detalhada e pendências</summary><div class="sub" style="margin:8px 0">Consulta interna: valores pendentes não fazem parte do desconto da folha.</div><button type="button" class="secondary" id="hlgbAccountingFull9992">Baixar conferência completa (CSV)</button><div id="hlgbAccountingReview9992"></div></details>');
 const month=document.getElementById('hlgbAccountingMonth9991'),out=document.getElementById('hlgbAccountingReport9991'),download=document.getElementById('hlgbAccountingCsv9991'),refresh=document.getElementById('hlgbAccountingRefresh9991'),detail=document.getElementById('hlgbAccountingReview9992'),full=document.getElementById('hlgbAccountingFull9992'),details=document.getElementById('hlgbAccountingDetails9992');
 if(!month||!out||!download||!refresh||!detail||!full||!details)return false;
 function collect(){if(!accountingAllowed9991())throw Error('Acesso à folha não confirmado.');return accountingReport9991(db,month.value,e=>e&&typeof employeeCompanyName==='function'?employeeCompanyName(e):'')}
 function show(){try{
  const report=collect(),summary=accountingSummary9992(report),money=c=>'R$ '+accountingMoney9991(c),totals=summary.totals;
  const cards=[['Vales',totals.advance],['Compras',totals.purchase],['Total na folha',totals.total],['Compras pendentes',totals.pendingPurchase],['Vales não pagos',totals.pendingAdvance]].map(([label,c])=>'<div class="card"><small>'+label+'</small><strong>'+money(c)+'</strong></div>').join('');
  const head=accountingSummaryHeaders9992.map(x=>'<th scope="col">'+escSafe(x)+'</th>').join('');
  const row=(cells,tag='td')=>'<tr>'+cells.map((v,i)=>'<'+tag+(i>=2?' style="text-align:right;white-space:nowrap'+(i>=5?';color:#875600':i===4?';font-weight:700':'')+'"':'')+'>'+escSafe(v)+'</'+tag+'>').join('')+'</tr>';
  const summaryTable=summary.rows.length?'<div style="overflow-x:auto"><table style="width:100%"><thead><tr>'+head+'</tr></thead><tbody>'+summary.cells.map(c=>row(c)).join('')+'</tbody><tfoot style="font-weight:bold;background:#f5f1f4">'+row(summary.footer)+'</tfoot></table></div>':'<div class="empty">Nenhum vale ou compra registrado para esta competência.</div>';
  out.innerHTML='<div class="cards" style="margin:10px 0">'+cards+'</div><h3 style="margin:12px 0">Funcionários com vales ou compras ('+summary.rows.length+')</h3>'+summaryTable+(report.warnings.length?'<p role="status" style="color:#875600">Há '+report.warnings.length+' aviso(s). Compras pendentes e vales não pagos não são descontos confirmados. Confira os detalhes antes de enviar à contabilidade.</p>':'');
  detail.innerHTML=(report.warnings.length?'<div style="margin:10px 0">'+report.warnings.map(x=>'<p class="sub">'+escSafe(x)+'</p>').join('')+'</div>':'')+'<div style="overflow-x:auto">'+(report.rows.length?table(accountingHeaders9991,report.rows.map(g=>accountingCells9991(g).map(escSafe))):'<div class="empty">Nenhum lançamento para esta competência.</div>')+'</div>';
  download.disabled=!summary.rows.length;full.disabled=!report.rows.length;return report;
 }catch(e){out.textContent=String(e.message||e);detail.textContent='';download.disabled=true;full.disabled=true;return null}}
 function save(report,complete){const csv=complete?accountingCsv9991(report):accountingSummaryCsv9992(report),blob=new Blob([csv],{type:'text/csv;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='HLGB-vales-compras-'+report.month+(complete?'-conferencia':'')+'.csv';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000)}
 refresh.onclick=show;month.onchange=show;download.onclick=()=>{const report=show();if(report&&accountingSummary9992(report).rows.length)save(report,false)};full.onclick=()=>{const report=show();if(report&&report.rows.length)save(report,true)};
 show();return true;
}
function ensureAccounting9991(){
 const page=document.getElementById('folhaPagamento');if(!page)return;
 const toolbar=page.querySelector('.panel .toolbar');if(!toolbar||document.getElementById('hlgbAccountingButton9991'))return;
 const b=document.createElement('button');b.id='hlgbAccountingButton9991';b.type='button';b.className='secondary';b.textContent='📄 Vales e compras — contabilidade';b.onclick=openAccounting9991;toolbar.appendChild(b);
}
function install(){ensure();ensureAccounting9991();const r=window.renderPayroll;if(typeof r==='function'&&!r.__empbuy9250){window.renderPayroll=function(){const x=r.apply(this,arguments);setTimeout(render,0);return x};window.renderPayroll.__empbuy9250=true}}
setTimeout(install,1800);setInterval(()=>{ensure();ensureAccounting9991()},4000);
window.renderEmployeePurchases9250=render;
window.hlgbEmployeePurchases9250={productStock,render,accountingReport9991,accountingCsv9991,accountingSummary9992,accountingSummaryCsv9992,openAccounting9991,postPurchase9993,checkPurchasePayroll9993};
console.info('[HLGB] '+V+' ativo');
})();