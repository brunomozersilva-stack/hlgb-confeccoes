'use strict';
(function(root,api){if(typeof module==='object'&&module.exports){module.exports=api;return}if(!root||root.HLGBLivePersonnelFinance9656)return;root.HLGBLivePersonnelFinance9656=api;
const auth=()=>root.__HLGB_AUTH_READY===true,can=p=>{try{return typeof canOpenPage==='function'&&canOpenPage(p)===true}catch(_){return false}};
const pendingEvidence=()=>{
 const guard=root.hlgbWalIdbGuard9536,status=guard?.status?.(),ids=new Set();
 try{for(const key of guard?.ids?.()||[])ids.add(String(key));for(const key of root.hlgbRecordPendingIdentitySet9535?.()||[])ids.add(String(key))}catch(_){return {state:'incomplete',ids:[...ids]}}
 const age=Date.now()-Date.parse(status?.lastProbeAt||'');
 const observed=!!status&&status.probes>0&&status.readFailed===false&&status.localReadFailed===false&&status.unsupported===false&&typeof root.hlgbRecordPendingIdentitySet9535==='function'&&Number.isFinite(age)&&age>=0&&age<=120000;
 return {state:observed?'observed':'incomplete',ids:[...ids]};
};
const deps={auth,can,pendingEvidence,read:k=>{const d=typeof db!=='undefined'?db:root.db;return Array.isArray(d?.[k])?d[k]:null},calc:(r,e)=>{if(typeof root.payrollCalc!=='function')throw Error('official-calc-unavailable');return root.payrollCalc(r,e)},payrollApi:()=>root.HLGBPayrollPreview9634,calendarApi:()=>root.HLGBPayrollPlanning9645,reconcileApi:()=>root.HLGBHubPersonnelForecast9650,financeApi:()=>root.HLGBHubIntelligenceAdapter9633,paidDateApi:()=>root.hlgbHubPayrollPaidDate9515};
const el=(tag,t,parent)=>{const x=document.createElement(tag);x.textContent=t;parent.appendChild(x);return x},money=c=>c==null?'Não confirmado':(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const today=()=>{const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const v=k=>parts.find(p=>p.type===k)?.value;return v('year')+'-'+v('month')+'-'+v('day')};
const previousMonth=day=>{const [y,m]=day.split('-').map(Number);return new Date(Date.UTC(y,m-2,1)).toISOString().slice(0,7)};
const actor9913=()=>{try{return String(typeof cloudUser!=='undefined'?cloudUser?.id||'':typeof currentUser==='function'?currentUser()?.id||'':'')}catch(_){return ''}};
const drafts9913=new Map();let owner9913='';
function resetOwner9913(){const actor=actor9913();if(!auth()||!can('folhaPagamento')||actor!==owner9913){drafts9913.clear();owner9913=auth()&&can('folhaPagamento')?actor:''}return owner9913}
const dateProofPending9980=new Map();
function mountDateProof9980(host,actor,active){
 if(!actor||!active())return;const panel=el('details','',host);panel.className='panel';el('summary','Conferir datas efetivas ausentes no Hub',panel);
 el('p','Consulta de lançamentos realizados sem data efetiva. Informe a data do comprovante de cada movimento. Não altera valor, vencimento, categoria ou status. Folha consolidada e recebimentos integrados ficam protegidos.',panel);
 const writable=()=>active()&&typeof hlgbRecordCanWrite==='function'&&hlgbRecordCanWrite('hubFinanceEntries')===true;
 const request=(p,o)=>{if(!active())throw Error('session');const fn=typeof cloudRequest==='function'?cloudRequest:root.cloudRequest;if(typeof fn!=='function')throw Error('connection');return fn(p,o)};
 const list=el('div','',panel),status=el('p','',panel);status.setAttribute('role','status');const refresh=el('button','Consultar pendências na nuvem',panel),save=el('button','Confirmar datas selecionadas',panel),back=el('button','Página anterior',panel),next=el('button','Próxima página',panel);
 for(const x of [refresh,save,back,next])x.type='button';
 let busy=false,rows=[],offset=0,more=false,fields=[];
 const say=t=>{if(active())status.textContent=t};
 const excluded=x=>['clientGlobalReceiptV9976','clientGlobalRefundV9978','clientForecastGroupV9975','clientForecastLinkV9815','realizedDateProof9980'].some(k=>Object.hasOwn(x,k))||['client_note_forecast_v9815','client_global_receipt_v9815','client_global_refund_v9978','payroll','payroll_month','payroll_paid_date_view'].includes(x.sourceType);
 const pending=()=>dateProofPending9980.get(actor);
 function controls(){const p=!!pending();refresh.disabled=busy||p||!active();save.disabled=busy||!writable();save.textContent=p?'Conferir / repetir lote original':'Confirmar datas selecionadas';back.disabled=busy||p||offset===0;next.disabled=busy||p||!more;for(const x of fields)for(const t of [x.day,x.evidence])t.disabled=busy||p||!writable()}
 async function load(){
  const data=await request('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.hubFinanceEntries&data->>status=eq.Realizado&deleted_at=is.null&order=entity_id.asc&limit=101&offset='+offset,{method:'GET'});if(!active())return;
  if(!Array.isArray(data)||data.length>101)throw Error('read');more=data.length>100;rows=data.slice(0,100).filter(x=>x.module==='hubFinanceEntries'&&x.deleted_at==null&&String(x.data?.id)===x.entity_id&&['Entrada','Saída'].includes(x.data?.flow)&&!String(x.data?.realizedAt??'').trim()&&!excluded(x.data)&&Number.isSafeInteger(x.revision)&&x.revision>0);list.replaceChildren();fields=[];
  el('p','Página '+(Math.floor(offset/100)+1)+' · '+rows.length+' lançamento(s) elegíveis entre '+Math.min(100,data.length)+' realizados consultados. Datas já preenchidas e registros protegidos não aparecem.',list);
  for(const row of rows){const x=row.data,d=el('div','',list);d.className='panel';el('strong',String(x.description||x.category||row.entity_id)+' · '+x.flow+' · '+money(Math.round(Number(x.value)*100)),d);el('p','Data original: '+String(x.date||'não informada')+' · ID '+row.entity_id,d);
   const day=el('input','',el('label','Data do comprovante ',d));day.type='date';day.max=today();const evidence=el('input','',el('label','Referência do comprovante ',d));evidence.maxLength=200;fields.push({row,day,evidence});}
  say('Preencha somente as linhas que deseja corrigir. Até 50 datas por confirmação.');
 }
 async function run(fn){if(busy||!active())return;busy=true;controls();try{await fn()}catch(_){say('Operação não confirmada. Confira a conexão e preserve a referência original.')}finally{busy=false;controls()}}
 refresh.onclick=()=>{offset=0;run(load)};back.onclick=()=>{offset=Math.max(0,offset-100);run(load)};next.onclick=()=>{offset+=100;run(load)};
 async function finish(p){
  if(!writable())return;const guard=root.hlgbWalIdbGuard9536;if(typeof guard?.probe!=='function')return say('Fila de sincronização indisponível.');await guard.probe();if(!writable())return;
  const pe=pendingEvidence(),ids=new Set(pe.ids);if(pe.state!=='observed'||p.p_rows.some(x=>ids.has('hubFinanceEntries::'+x.id)||ids.has('hubFinanceEntries|'+x.id)))return say('Existe alteração pendente ou fila indisponível. Confira a sincronização.');
  let response;try{response=await request('rpc/hlgb_confirm_hub_realized_dates',{method:'POST',body:JSON.stringify(p)})}catch(_){}
  if(!writable())return;
  const read=async x=>{const a=await request('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.hubFinanceEntries&entity_id=eq.'+encodeURIComponent(x.id)+'&deleted_at=is.null&limit=2',{method:'GET'});return Array.isArray(a)&&a.length===1?a[0]:null};
  // Bound simultaneous requests; no unverified success based on RPC alone.
  for(let i=0;i<p.p_rows.length;i+=5){const items=p.p_rows.slice(i,i+5),actual=await Promise.all(items.map(read));if(!active())return;if(items.some((x,j)=>{const a=actual[j],m=a?.data?.realizedDateProof9980;return a?.entity_id!==x.id||a?.data?.realizedAt!==x.day||m?.reference!==p.p_ref||m?.request?.actor!==actor||m?.request?.evidence!==x.evidence||m?.request?.previousRevision!==x.revision}))return say('Lote não confirmado. Repita apenas a referência '+p.p_ref+'.');}
  dateProofPending9980.delete(actor);say(p.p_rows.length+' data(s) confirmada(s) na nuvem. Valores originais preservados. Atualize a consulta de inteligência financeira.');await load();
 }
 save.onclick=()=>run(async()=>{if(!writable())return;let p=pending();if(!p){const selected=fields.filter(x=>x.day.value||x.evidence.value.trim());if(!selected.length||selected.length>50||selected.some(x=>!x.day.value||x.day.value>today()||x.evidence.value.trim().length<3))return say('Informe data válida e comprovante de cada linha selecionada (1 a 50).');if(!root.confirm('Confirmar '+selected.length+' data(s) com base nos comprovantes? Nenhum valor será alterado.'))return;if(!writable())return;p={p_ref:root.crypto.randomUUID(),p_rows:selected.map(x=>({id:x.row.entity_id,revision:x.row.revision,day:x.day.value,evidence:x.evidence.value.trim()})),p_confirmed:true};dateProofPending9980.set(actor,p)}await finish(p)});
 if(pending())say('Existe lote sem confirmação. Confira a tentativa original.');controls();
}

function mountHubGeneral10001(host,active){
 document.getElementById('hlgbHubGeralEntry10001')?.remove();
 const area=host.closest('.page');if(!area)return;const entry=el('section','',host);entry.className='panel';entry.dataset.liveFinance9656='1';entry.dataset.financeOwner9913=host.dataset.financeOwner9913;entry.id='hlgbHubGeralEntry10001';area.insertBefore(entry,area.firstChild);
 const nav=el('div','',entry);nav.className='toolbar';const btn=el('button','Hub Geral — visão do mês',nav);btn.type='button';btn.className='primary';btn.setAttribute('aria-expanded','false');
 const panel=el('section','',entry);panel.className='panel';panel.hidden=true;panel.id='hlgbHubGeral10001';el('h3','Hub Geral — metas e compromissos do mês',panel);
 const fields=el('div','',panel);fields.className='toolbar';
 const input=(label,type,value,parent=fields)=>{const l=el('label',label,parent);l.style.cssText='display:flex;flex-direction:column;min-width:0;max-width:100%';const x=el('input','',l);x.type=type;x.value=value;return x};
 const month=input('Mês','month',today().slice(0,7)),reserve=input('Reserva adicional (%)','number','0');reserve.min='0';reserve.max='100';reserve.step='1';
 const refresh=el('button','Atualizar mês',fields);refresh.type='button';refresh.className='secondary';const out=el('div','',panel);out.setAttribute('aria-live','polite');
 const labelDate=d=>d.split('-').reverse().join('/');
 let epoch=0;async function draw(){const token=++epoch;out.replaceChildren();if(!active()||panel.hidden)return;el('p','Conferindo registros locais e sincronização…',out);try{await root.hlgbWalIdbGuard9536?.probe?.()}catch(_){}if(token!==epoch||!active()||panel.hidden)return;out.replaceChildren();
  const x=api.finance(deps,{asOf:today(),targetDate:today(),historyWeeks:8,receiptDelayDays:14,month:month.value,reservePercent:Number(reserve.value)}),m=x.monthly;
  if(x.state!=='local-observation-only'||!m){el('p','Consulta indisponível. Confira mês, reserva e permissões.',out);return}
  el('p','Base local parcial · '+x.omitted+' registros em revisão na base · '+(x.pendingEvidence?.state==='observed'?'fila local consultada':'fila não confirmada')+'. Valores observados, não conciliação bancária.',out);
  if(!m.count){el('p','Nenhum lançamento válido observado neste mês. Não significa despesas ou recebimentos iguais a zero.',out);return}
  const cards=el('div','',out);cards.className='cards';
  for(const [name,value] of [['Despesas do mês (pagas + previstas)',money(m.expenses)],['Despesas pagas',money(m.paid)],['Ainda a pagar',money(m.open)],['Meta mínima + reserva',money(m.target)],['Já recebido no mês',money(m.received)],['Falta receber para meta',money(m.remaining)],['Recebimentos previstos (não recebidos)',money(m.expected)],['Meta restante após previstos não vencidos',money(m.gapAfterExpected)]]){const card=el('div','',cards);card.className='card';el('small',name,card);el('strong',value,card)}
  if(m.progressPercent!=null){el('h4','Meta alcançada: '+m.progressPercent.toLocaleString('pt-BR')+'%',out);const progress=el('progress','',out);progress.max=100;progress.value=Math.min(100,m.progressPercent);progress.style.width='100%';progress.setAttribute('aria-label','Progresso da meta mensal')}
  el('p','Reserva adicional: '+money(m.reserve)+' · '+(m.remainingDays?m.remainingDays+' dias corridos restantes; média diária '+money(m.dailyTarget):'Mês encerrado; não há dias restantes para distribuir a meta.'),out);
  el('p','Vencidos no mês: receber '+money(m.overdueIn)+' / pagar '+money(m.overdueOut)+'. Vencidos anteriores ao mês (fora da meta acima): receber '+money(m.priorOverdueIn)+' / pagar '+money(m.priorOverdueOut)+'.',out);
  el('h4','Planejamento por semana do mês',out);
  const table=(headers,rows,parent)=>{const scroll=el('div','',parent);scroll.style.cssText='overflow-x:auto;max-width:100%;min-width:0';const t=el('table','',scroll),head=el('thead','',t),tr=el('tr','',head);for(const h of headers)el('th',h,tr);const body=el('tbody','',t);for(const line of rows){const r=el('tr','',body);for(const cell of line)el('td',String(cell),r)}};
  table(['Período','Despesas','Pagas','A pagar','Recebido','Previsto receber','Meta restante'],m.weeks.map(w=>[labelDate(w.start)+' a '+labelDate(w.end),money(w.expenses),money(w.paid),money(w.open),money(w.received),money(w.expected),w.remainingDays?money(w.remainingTarget):'—']),out);
  el('p','Meta restante distribuída proporcionalmente aos dias corridos do mês, incluindo hoje. Compare com vencimentos; não é uma previsão de vendas nem um saldo de caixa.',out);
  el('h4','Despesas por categoria',out);table(['Categoria','Pago','A pagar','Total','%'],m.categories.map(c=>[c.category,money(c.paid),money(c.open),money(c.total),m.expenses?(c.total/m.expenses*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%':'—']),out);
 }
 btn.onclick=()=>{if(!active())return;panel.hidden=!panel.hidden;btn.setAttribute('aria-expanded',String(!panel.hidden));if(!panel.hidden)void draw();else{epoch++;out.replaceChildren()}};
 refresh.onclick=()=>void draw();month.onchange=reserve.onchange=()=>void draw();
 const debt=el('details','',panel);debt.className='panel';el('summary','Dívidas de fornecedores — cadastrar saldo total e planejar pagamento',debt);
 const debtControls=el('div','',debt);debtControls.className='toolbar';const supplier=el('select','',debtControls);supplier.setAttribute('aria-label','Fornecedor para planejar dívida');
 const debtMode=el('select','',debtControls);debtMode.setAttribute('aria-label','Origem do valor da dívida');for(const [value,label] of [['registered','Usar dívida já cadastrada'],['manual','Informar valor total da dívida'],['notes','Calcular pelas notas em aberto']])el('option',label,debtMode).value=value;
 const manualAmount=input('Valor total devido (R$)','number','',debtControls);manualAmount.min='0.01';manualAmount.step='0.01';manualAmount.setAttribute('aria-label','Valor total da dívida');
 const manualReason=input('Referência do saldo / observação','text','',debtControls);manualReason.maxLength=500;manualReason.placeholder='Ex.: saldo confirmado pelo fornecedor';manualReason.setAttribute('aria-label','Referência do saldo total');
 debtMode.value='manual';
 const manualFields=()=>debtMode.value==='registered'?{useRegisteredDebt:true}:debtMode.value==='manual'?{manualTotal:manualAmount.value,manualReason:manualReason.value}:{};
 const freq=el('select','',debtControls);freq.setAttribute('aria-label','Periodicidade de pagamento');for(const [value,label] of [['weekly','Semanal'],['fortnightly','Quinzenal (15 dias)'],['monthly','Mensal']]){const o=el('option',label,freq);o.value=value}
 const count=input('Parcelas','number','6',debtControls);count.min='1';count.max='120';const budget=input('Ou quanto consegue pagar por período (R$)','number','',debtControls);budget.min='0.01';budget.step='0.01';const countMode=el('p','',debtControls);const updateCountMode=()=>{countMode.textContent=budget.value?'Modo valor por período: a quantidade será calculada automaticamente. Limpe o valor ou altere a quantidade para voltar ao número de parcelas.':'Modo quantidade: serão geradas as '+count.value+' parcelas solicitadas.'};const planFields=()=>({...manualFields(),...(budget.value?{installmentValue:budget.value}:{})});updateCountMode();const first=input('Primeiro pagamento','date',today(),debtControls);
 const payrollPolicy=el('select','',el('label','Incluir parcelas na semana do quinto dia útil?',debtControls));payrollPolicy.setAttribute('aria-label','Incluir parcelas na semana do quinto dia útil?');for(const [key,label] of [['','Escolha sim ou não'],['avoid','Não — evitar semana da folha'],['allow','Sim — permitir, com alerta']])el('option',label,payrollPolicy).value=key;
 const debtHolidays=input('Feriados adicionais (AAAA-MM-DD, separados por vírgula)','text','',debtControls);
 const holidaysForDebt=()=>[...new Set([...(drafts9913.get('hubFinanceiro')?.holidays||'').split(/[,;\s]+/),...debtHolidays.value.split(/[,;\s]+/)].filter(Boolean))];
 el('p','A semana da folha é de segunda a domingo. Calendário estimado: feriados nacionais fixos e feriados adicionais informados; confirme feriados locais, móveis e convenção.',debtControls);
 const simulate=el('button','Simular planejamento de pagamento',debtControls);simulate.type='button';simulate.className='secondary';const debtOut=el('div','',debt);debtOut.setAttribute('aria-live','polite');let debtEpoch=0;
 const debtShortcut=el('button','Dívidas de fornecedores',nav);debtShortcut.type='button';debtShortcut.className='secondary';debtShortcut.onclick=()=>{if(!active())return;if(panel.hidden)btn.click();debt.open=true;debt.scrollIntoView?.({block:'start'})};
 const allowed=()=>active()&&can('financeiro')&&can('compras')&&can('fornecedores');
 const debtContext=()=>({allowed:allowed(),purchases:deps.read('purchases'),suppliers:deps.read('suppliers'),debts:deps.read('supplierDebts'),transactions:deps.read('supplierDebtTransactions'),pendingEvidence:pendingEvidence()});
 const balanceInfo=el('p','',debtControls);const updateBalance=()=>{const x=allowed()?root.HLGBHubIntelligenceAdapter9633?.registeredDebt(debtContext(),supplier.value):null;balanceInfo.textContent=x?'Dívida já cadastrada: '+money(x.balance)+' em aberto. O planejamento usa esse saldo.':'';manualAmount.parentElement.hidden=manualReason.parentElement.hidden=debtMode.value!=='manual';return x};
 const writable=()=>allowed()&&typeof hlgbRecordCanWrite==='function'&&hlgbRecordCanWrite('supplierDebts')===true;
 const request=(path,opts)=>{if(!allowed())throw Error('permission');const fn=typeof cloudRequest==='function'?cloudRequest:root.cloudRequest;if(typeof fn!=='function')throw Error('connection');return fn(path,opts)};
 const history=el('details','',debt);el('summary','Planos de renegociação salvos',history);const histOut=el('div','',history);

 let histEpoch=0;
 const exact=async(module,key)=>{const rows=await request('hlgb_records?select=entity_id,data,revision,deleted_at&module=eq.'+module+'&entity_id=eq.'+encodeURIComponent(key)+'&deleted_at=is.null&limit=2',{method:'GET'});if(!Array.isArray(rows)||rows.length!==1)throw Error('source');return rows[0]};
 const guard=async(refs)=>{await root.hlgbWalIdbGuard9536?.probe?.();const pe=pendingEvidence(),ids=new Set(pe.ids.map(x=>String(x).replace('|','::')));if(pe.state!=='observed'||refs.some(x=>ids.has(x)))throw Error('pending');if(!writable())throw Error('permission')};
 const afterAgreement=async()=>{try{await root.hlgb942FullCloudRefresh?.('supplier-agreement',true)}catch(_){}if(allowed()&&history.open)void loadHistory();if(active()&&!panel.hidden)void draw()};
 async function loadHistory(){
  const token=++histEpoch;histOut.replaceChildren();if(!allowed()||!history.open)return;
  const valid=()=>allowed()&&token===histEpoch&&history.open&&debt.open&&!panel.hidden;
  try{
   const rows=await request('hlgb_records?select=entity_id,data,revision&module=eq.supplierDebts&data->>kind=eq.supplier_negotiation_draft_v10002&deleted_at=is.null&order=updated_at.desc,entity_id.asc&limit=100',{method:'GET'});
   if(!valid())return;if(!Array.isArray(rows))throw Error('source');if(!rows.length)el('p','Nenhum plano salvo.',histOut);
   for(const r of rows){
    const p=r.data;if(p?.kind!=='supplier_negotiation_draft_v10002'||!Array.isArray(p.notesSnapshot)||!Array.isArray(p.schedule))continue;
    const status=p.status,managed=p.supplierAgreementV10003?.role==='agreement',item=el('details','',histOut);
    el('summary',p.supplierName+' · '+money(managed?p.remainingCents:p.balanceCents)+' · '+status,item);
    el('p','Valor negociado '+money(p.balanceCents)+' · Notas '+p.notesSnapshot.length+' · Previsões conferidas '+money(p.hubMatchedCents)+' · Saldo originalmente sem vínculo '+money(p.unmatchedCents),item);
    if(p.manualTotalV10013===true)el('p','Dívida total informada: '+money(p.balanceCents)+' · Saldo das notas originais: '+money(p.notesBalanceCents)+' · Referência: '+String(p.manualReason||''),item);
    const noteDetails=el('details','',item);el('summary','Notas originais preservadas',noteDetails);for(const n of p.notesSnapshot)el('p','Nota '+n.invoice+' · '+money(n.balance),noteDetails);
    const feedback=el('p','',item);feedback.setAttribute('role','status');
    if(!managed&&status==='Rascunho'){
     for(const x of p.schedule)el('p',x.number+'ª · '+labelDate(x.date)+' · '+money(x.amount),item);
     if(p.customDatesV10015)el('p','Datas personalizadas · Semana da folha: '+(p.payrollPolicyV10015==='avoid'?'evitar':'permitir')+' · Calendário estimado.',item);
     if(p.sourceDebtV10014)el('p','Este plano reaproveita uma dívida já cadastrada. O registro original fica no histórico e deixa de contar como dívida separada.',item);
     el('p','Ao efetivar, as notas passam a Renegociada, as previsões selecionadas são encerradas sem perder o valor original e as parcelas entram no Hub. Nenhum pagamento é efetuado.',item);
     const chk=el('input','',el('label','Conferi o saldo total, as notas incluídas e TODAS as previsões existentes. Confirmo que este é o total devido, sem dupla contagem.',item));chk.type='checkbox';
     let unmatched=null;if(p.unmatchedCents>0){unmatched=el('input','',el('label','Confirmo que '+money(p.unmatchedCents)+' não está lançado em outras previsões ou títulos financeiros.',item));unmatched.type='checkbox'}
     const activate=el('button','Efetivar dívida e lançar parcelas',item);activate.type='button';activate.className='primary';
     const update=()=>activate.disabled=!valid()||!writable()||!chk.checked||!!unmatched&&!unmatched.checked;chk.onchange=update;if(unmatched)unmatched.onchange=update;update();
     activate.onclick=async()=>{if(!valid()||!writable()||!chk.checked||unmatched&&!unmatched.checked)return;if(!root.confirm('Efetivar acordo de '+money(p.balanceCents)+' com '+p.supplierName+'? As previsões selecionadas serão substituídas.'))return;activate.disabled=true;try{
      await guard(['supplierDebts::'+r.entity_id,...(p.sourceDebtV10014?['supplierDebts::'+p.sourceDebtV10014.id,...p.sourceDebtV10014.history.map(t=>'supplierDebtTransactions::'+t.id)]:[]),...p.notesSnapshot.map(n=>'purchases::'+n.id),...(p.hubSnapshot||[]).map(h=>'hubFinanceEntries::'+h.id)]);
      if(!valid())return;await request('rpc/hlgb_activate_supplier_agreement_v10003',{method:'POST',body:JSON.stringify({p_id:r.entity_id,p_revision:Number(r.revision),p_confirmed:true,p_unmatched_confirmed:!!unmatched?.checked})});
      const proof=await exact('supplierDebts',r.entity_id);if(!valid())return;if(proof.data?.supplierAgreementV10003?.role!=='agreement'||!['Ativa','Quitada'].includes(proof.data.status))throw Error('proof');
      feedback.textContent='Acordo confirmado na nuvem. Parcelas integradas ao Hub.';await afterAgreement();
     }catch(_){if(valid())feedback.textContent='Não foi possível confirmar a ativação. Confira alterações, vínculos, datas e sincronização. Reabra o histórico antes de repetir.'}finally{update()}};
    }else if(managed){
     el('p','Saldo devedor '+money(p.remainingCents)+' · Pago '+money(p.balanceCents-p.remainingCents)+'.',item);
     const installments=el('div','',item);let parcelEpoch=0;
     async function loadParcels(){const pe=++parcelEpoch;installments.replaceChildren();if(!valid()||!item.open)return;
      try{const data=await request('hlgb_records?select=entity_id,data,revision&module=eq.hubFinanceEntries&data->supplierAgreementV10003->>agreementId=eq.'+encodeURIComponent(r.entity_id)+'&data->supplierAgreementV10003->>role=eq.installment&deleted_at=is.null&limit=121',{method:'GET'});
       if(!valid()||pe!==parcelEpoch||!item.open)return;if(!Array.isArray(data)||data.length!==p.schedule.length)throw Error('coverage');
       for(const x of p.schedule){const rr=data.filter(v=>v.entity_id===r.entity_id+'-parcel-'+x.number);if(rr.length!==1||Math.round(Number(rr[0].data.value)*100)!==x.amount)throw Error('parcel');const h=rr[0],rec=h.data;
        const box=el('div','',installments);box.className='panel';el('strong',x.number+'ª · '+labelDate(x.date)+' · '+money(x.amount)+' · '+(rec.status==='Realizado'?'Paga':'Em aberto'),box);
        if(rec.status==='Realizado'){el('p','Pagamento registrado em '+labelDate(rec.realizedAt)+' · '+String(rec.paymentMethod||''),box);continue}
        if(rec.status!=='Previsto'||status!=='Ativa'||!writable())continue;
        const dateField=input('Data efetiva do pagamento','date',today(),box);dateField.max=today();const method=el('select','',box);method.setAttribute('aria-label','Forma de pagamento da parcela '+x.number);for(const v of ['PIX','Transferência','Boleto','Dinheiro','Cheque','Outro'])el('option',v,method).value=v;
        const evidence=input('Referência do comprovante','text','',box);evidence.maxLength=500;
        const pay=el('button','Registrar pagamento integral da parcela '+x.number,box);pay.type='button';pay.className='secondary';pay.onclick=async()=>{
         if(!valid()||!writable()||!dateField.value||evidence.value.trim().length<3)return alert('Informe a data real e a referência do comprovante.');if(!root.confirm('Confirmar que a parcela de '+money(x.amount)+' já foi paga?'))return;pay.disabled=true;
         try{await guard(['supplierDebts::'+r.entity_id,'hubFinanceEntries::'+h.entity_id,'supplierDebtTransactions::'+h.entity_id+'-payment']);if(!valid())return;
          await request('rpc/hlgb_pay_supplier_agreement_v10003',{method:'POST',body:JSON.stringify({p_id:r.entity_id,p_number:x.number,p_revision:Number(h.revision),p_day:dateField.value,p_method:method.value,p_evidence:evidence.value.trim()})});
          const proof=await exact('hubFinanceEntries',h.entity_id);if(!valid())return;if(proof.data.status!=='Realizado'||proof.data.realizedAt!==dateField.value||proof.data.paymentMethod!==method.value)throw Error('proof');
          feedback.textContent='Pagamento confirmado na nuvem, saldo atualizado.';await afterAgreement();
         }catch(_){if(valid())feedback.textContent='Pagamento não confirmado. Confira o histórico antes de repetir.'}finally{pay.disabled=false}
        };
       }
      }catch(_){if(valid()&&pe===parcelEpoch){installments.replaceChildren();el('p','Parcelas não confirmadas. Confira a conexão e atualize o histórico.',installments)}}
     }
     item.ontoggle=()=>{if(item.open)void loadParcels();else{parcelEpoch++;installments.replaceChildren()}};
    }
   }
  }catch(_){if(valid())el('p','Histórico não confirmado na nuvem.',histOut)}
 }
 history.ontoggle=()=>{if(history.open)void loadHistory();else{histEpoch++;histOut.replaceChildren()}};

 const resetSuppliers=()=>{const previous=supplier.value;supplier.replaceChildren();debtOut.replaceChildren();debtEpoch++;if(!allowed())return;const p=el('option','Selecione o fornecedor',supplier);p.value='';for(const row of (deps.read('suppliers')||[]).filter(x=>x&&x.id!=null&&x.name&&!x.deleted_at&&!x.deletedAt&&!x.deleted&&!x._deleted).slice().sort((a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR'))){const o=el('option',String(row.name),supplier);o.value=String(row.id)}if(Array.from(supplier.options).some(o=>o.value===previous))supplier.value=previous};
 debt.ontoggle=()=>{if(debt.open){resetSuppliers();updateBalance()}};
 root.hlgbOpenSupplierDebtPlan10014=(supplierId)=>{if(!allowed())return false;if(panel.hidden)btn.click();debt.open=true;resetSuppliers();supplier.value=String(supplierId);debtMode.value=updateBalance()?'registered':'manual';updateBalance();debt.scrollIntoView?.({block:'start'});return true};
 for(const x of [supplier,freq,count,first,debtMode,manualAmount,manualReason,budget,payrollPolicy,debtHolidays])x.onchange=()=>{debtEpoch++;debtOut.replaceChildren();if(x===supplier){debtMode.value=updateBalance()?'registered':'manual';payrollPolicy.value=''}updateBalance()};
 for(const x of [manualAmount,manualReason])x.oninput=()=>{debtEpoch++;debtOut.replaceChildren()};count.oninput=()=>{budget.value='';updateCountMode();debtEpoch++;debtOut.replaceChildren()};budget.oninput=()=>{updateCountMode();debtEpoch++;debtOut.replaceChildren()};
 simulate.onclick=async()=>{const token=++debtEpoch;debtOut.replaceChildren();if(!allowed()){el('p','Acesso às compras e ao financeiro necessário.',debtOut);return}if(!payrollPolicy.value){el('p','Escolha se deseja incluir pagamentos na semana do quinto dia útil.',debtOut);payrollPolicy.focus();return}try{await root.hlgbWalIdbGuard9536?.probe?.()}catch(_){}if(!allowed()||token!==debtEpoch||!debt.open)return;
  const p=root.HLGBHubIntelligenceAdapter9633?.supplierPlan({allowed:true,purchases:deps.read('purchases'),suppliers:deps.read('suppliers'),debts:deps.read('supplierDebts'),transactions:deps.read('supplierDebtTransactions'),pendingEvidence:pendingEvidence()},{supplierId:supplier.value,frequency:freq.value,installments:Number(count.value),firstDate:first.value,...planFields()});
  if(p?.state!=='simulation-only'){el('p',p?.reason==='registered-debt-review'?'Não há uma dívida avulsa única com saldo confirmado para este fornecedor. Confira se já existe acordo ativo ou movimentação pendente.':p?.reason==='too-many-installments'?'O valor por período gera mais de 120 parcelas. Aumente o valor.':'Confira fornecedor, valor total, referência do saldo, quantidade de parcelas e data.',debtOut);return}
  el('h4',p.supplierName+' — '+money(p.balance)+' de dívida',debtOut);el('p','Notas em aberto: '+p.notes.length+' · Valor bruto '+money(p.gross)+' · Já pago nas notas '+money(p.paid)+' · Saldo total a negociar '+money(p.balance),debtOut);
  if(p.registeredDebt)el('p','Saldo recuperado da dívida cadastrada: '+money(p.registeredDebt.balance)+' · Valor inicial '+money(p.registeredDebt.original)+'. O cadastro original será preservado no histórico ao efetivar.',debtOut);
  if(p.manualTotalV10013)el('p','Saldo informado: '+money(p.balance)+' · Saldo das notas: '+money(p.notesBalanceCents)+' · Diferença informada: '+money(p.balance-p.notesBalanceCents)+' · Referência: '+p.manualReason+'. O total informado substitui o saldo das notas incluídas, não é somado a ele.',debtOut);
  if(p.existingDebt)el('p','Já existe dívida cadastrada para este fornecedor. Conferir vínculo antes de consolidar para não duplicar valores.',debtOut);
  if(p.issues.length||!p.pendingObserved)el('p',p.issues.length+' nota(s) em revisão · '+(p.pendingObserved?'fila local consultada':'fila local não confirmada')+'. Total parcial.',debtOut);
  const detail=el('details','',debtOut);el('summary','Notas originais incluídas na simulação',detail);for(const n of p.notes)el('p','Nota '+n.invoice+' · '+(n.dueDate?labelDate(n.dueDate):'sem vencimento')+' · Bruto '+money(n.gross)+' · Em aberto '+money(n.balance),detail);
  const scheduleApi=root.HLGBHubIntelligenceAdapter9633,cal=root.HLGBPayrollCalendar9632;
  const scheduleOptions={policy:payrollPolicy.value,holidays:holidaysForDebt(),asOf:today()};
  const initial=scheduleApi.customizeSupplierSchedule10015(p,scheduleOptions,cal);if(!initial){el('p','Confira as datas, os feriados e o calendário da folha. Nenhuma parcela foi lançada.',debtOut);return}
  let editedPlan=initial;const dateInputs=[],warnings=[];
  el('h4','1. Novas parcelas do planejamento — ajuste todas as datas',debtOut);el('p','As '+initial.schedule.length+' parcelas abaixo serão incluídas juntas no Hub ao confirmar. Não é preciso selecionar cada parcela. Total: '+money(p.balance)+'.',debtOut);
  const calendarStatus=el('p','',debtOut);calendarStatus.setAttribute('role','status');
  for(const x of initial.schedule){const row=el('div','',debtOut);row.className='toolbar';el('strong',x.number+'ª · '+money(x.amount),row);const field=input('Data da parcela '+x.number,'date',x.date,row);field.min=today();field.setAttribute('aria-label','Data da parcela '+x.number);dateInputs.push(field);warnings.push(el('span','',row))}
  const restore=el('button','Restaurar datas sugeridas',debtOut);restore.type='button';restore.className='secondary';
  function checkDates(){editedPlan=scheduleApi.customizeSupplierSchedule10015(p,{...scheduleOptions,dates:dateInputs.map(x=>x.value)},cal);
   let count=0;dateInputs.forEach((f,i)=>{const w=scheduleApi.payrollWeek10015(f.value,scheduleOptions.holidays,cal);warnings[i].textContent=w?.protected?'⚠ Semana do quinto dia útil ('+labelDate(w.fifthDay)+')':'';if(w?.protected)count++});
   calendarStatus.textContent=editedPlan?(count?count+' parcela(s) na semana da folha — conforme sua escolha.':'Nenhuma parcela na semana estimada da folha.'):'Datas inválidas: mantenha parcelas em ordem, a partir de hoje, e fora da semana da folha se escolheu evitá-la.';
   return editedPlan;
  }
  checkDates();
  el('p','Simulação: nenhuma nota foi baixada, movida ou modificada. A consolidação definitiva exige vínculo transacional com as notas e os lançamentos financeiros.',debtOut);
  if((!p.notes.length&&!p.manualTotalV10013)||p.existingDebt||p.issues.length)return;
  const reconcile=el('details','',debtOut);el('summary','2. Previsões antigas já existentes no Hub (não são as novas parcelas)',reconcile);reconcile.open=true;
  el('p','Esta lista contém somente previsões antigas, já lançadas antes do acordo. Marque as que já fazem parte da dívida; serão substituídas pelas novas parcelas. Não procure aqui as datas do planejamento: elas serão lançadas juntas na etapa 3.',reconcile);
  const search=input('Buscar previsão por descrição, categoria ou data','search',p.supplierName,reconcile),list=el('div','',reconcile),summary=el('p','',reconcile),selected=new Map();
  const safeRow=x=>x&&x.id!=null&&x.flow==='Saída'&&x.status==='Previsto'&&!x.sourceType&&!x.sourceId&&!x.deleted&&!x.deletedAt&&!x.deleted_at&&!x._deleted&&!x.tombstone&&!x.pendingSync&&!x.walPending&&!x.unverified&&Number.isFinite(Number(x.value))&&Number(x.value)>0;
  const finishBox=el('section','',debtOut);finishBox.className='panel';el('h4','3. Confirmar todas as novas parcelas',finishBox);const finalCount=el('p','',finishBox);const finalDates=el('div','',finishBox);finalDates.setAttribute('aria-label','Todas as novas parcelas que serão lançadas');const status=el('p','',finishBox);status.setAttribute('role','status');status.textContent='Confira o total e as datas; todas as parcelas serão lançadas juntas.';const confirmation=el('label','Conferi o saldo total, as notas e as previsões selecionadas. Confirmo a conferência para salvar ou efetivar o planejamento.',finishBox),confirmed=el('input','',confirmation);confirmed.type='checkbox';
  const save=el('button','Salvar apenas planejamento',finishBox);save.type='button';save.className='secondary';const launch=el('button','Confirmar planejamento e lançar parcelas no Hub',finishBox);launch.type='button';launch.className='primary';let offset=0,busy=false,payload=null;
  const eligible=()=>allowed()&&token===debtEpoch&&debt.open&&finishBox.isConnected;
  const fmt=x=>String(x.description||x.category||'')+' · '+String(x.date||'')+' · '+money(Math.round(Number(x.value)*100));
  const norm=x=>String(x||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  const knownForecasts=()=> (deps.read('hubFinanceEntries')||[]).filter(safeRow).filter(x=>[x.description,x.person].some(z=>norm(z).trim()===norm(p.supplierName).trim()));
  const forecastReview=el('div','',reconcile);reconcile.insertBefore(forecastReview,list);const reviewIncluded=el('button','Incluir previsões existentes no saldo negociado',forecastReview);reviewIncluded.type='button';reviewIncluded.className='secondary';const reviewText=el('p','',forecastReview);const separate=el('input','',el('label','As previsões não selecionadas são despesas distintas, fora deste saldo negociado.',forecastReview));separate.type='checkbox';separate.setAttribute('aria-label','Previsões não selecionadas são despesas distintas');let separateSignature='';
  const missingForecasts=()=>knownForecasts().filter(x=>!selected.has(String(x.id)));const signature=rows=>JSON.stringify(rows.map(x=>[String(x.id),x.date,Number(x.value)]).sort());
  const reviewed=()=>!missingForecasts().length||separate.checked&&separateSignature===signature(missingForecasts());
  separate.onchange=()=>{separateSignature=separate.checked?signature(missingForecasts()):'';confirmed.checked=false;sum()};
  reviewIncluded.onclick=()=>{if(!eligible()||busy||payload)return;const rows=missingForecasts();if(!rows.length)return;const value=rows.reduce((n,x)=>n+Math.round(Number(x.value)*100),0);if(!root.confirm('Confirma que '+money(value)+' de previsões antigas de '+p.supplierName+' já estão incluídas nos '+money(p.balance)+' da dívida? Elas serão substituídas pelas parcelas apenas quando efetivar.'))return;for(const x of rows)selected.set(String(x.id),x);separate.checked=false;separateSignature='';confirmed.checked=false;redraw()};
  function sum(){const v=[...selected.values()].reduce((a,x)=>a+Math.round(Number(x.value)*100),0),missing=knownForecasts().filter(x=>!selected.has(String(x.id)));summary.textContent=selected.size+' previsão(ões) antiga(s) selecionada(s) para substituir · '+money(v)+(missing.length?' · Confira '+missing.length+' previsão(ões) antiga(s) antes de lançar.':'');finalCount.textContent=editedPlan?editedPlan.schedule.length+' novas parcelas serão lançadas · Total '+money(p.balance):'Confira as datas antes de lançar.';finalDates.replaceChildren();if(editedPlan)for(const x of editedPlan.schedule)el('p',x.number+'ª · '+labelDate(x.date)+' · '+money(x.amount),finalDates);save.disabled=busy;launch.disabled=busy||!!payload&&launch.hidden;forecastReview.hidden=!missing.length;reviewText.textContent=missing.map(fmt).join(' | ');reviewIncluded.disabled=busy||!!payload;separate.disabled=busy||!!payload;for(const x of dateInputs)x.disabled=busy||!!payload;restore.disabled=busy||!!payload;return v}
  function redraw(){list.replaceChildren();if(!eligible())return;const q=norm(search.value),all=(deps.read('hubFinanceEntries')||[]).filter(safeRow).filter(x=>norm([x.description,x.category,x.person,x.date,x.subcategory].join(' ')).includes(q));for(const x of all.slice(offset,offset+20)){const l=el('label','',list);l.style.display='block';const c=el('input','',l);c.type='checkbox';c.checked=selected.has(String(x.id));c.disabled=busy||!!payload;c.onchange=()=>{if(c.checked)selected.set(String(x.id),x);else selected.delete(String(x.id));confirmed.checked=false;separate.checked=false;separateSignature='';sum()};el('span',fmt(x),l)}for(const [label,delta,ok] of [['Anteriores',-20,offset>0],['Mais previsões',20,offset+20<all.length]])if(ok){const b=el('button',label,list);b.type='button';b.onclick=()=>{offset+=delta;redraw()}}sum()}
  reconcile.ontoggle=()=>{if(reconcile.open)redraw()};search.oninput=()=>{offset=0;redraw()};confirmed.onchange=sum;for(const x of dateInputs)x.oninput=x.onchange=()=>{if(busy||payload)return;checkDates();confirmed.checked=false;sum()};restore.onclick=()=>{if(busy||payload)return;dateInputs.forEach((f,i)=>f.value=initial.schedule[i].date);checkDates();confirmed.checked=false;sum()};sum();
  async function savePlan(activateNow){if(!eligible()||busy)return;if(!writable()){status.textContent='Sem permissão para gravar dívidas nesta sessão.';return}if(!editedPlan){status.textContent='Confira as datas das parcelas antes de salvar.';return}if(sum()>p.balance){status.textContent='O valor das previsões selecionadas ultrapassa o saldo da dívida.';return}if(activateNow&&!reviewed()){status.textContent='Há previsões antigas deste fornecedor. Clique em Incluir previsões existentes no saldo negociado ou marque que são despesas distintas.';forecastReview.scrollIntoView?.({block:'center'});return}if(!confirmed.checked){status.textContent='Marque a confirmação do saldo e das previsões antes de salvar.';confirmed.focus();return}if(activateNow&&!root.confirm('Confirmar o saldo total de '+money(p.balance)+' e lançar '+p.schedule.length+' parcelas previstas no Hub? As notas incluídas serão vinculadas e as previsões selecionadas substituídas. Confirme que o saldo restante não está em outros títulos ou previsões. Nenhum pagamento será efetuado.'))return;busy=true;sum();try{
   status.textContent='Conferindo dados e sincronização antes de gravar…';if(!payload){await root.hlgbWalIdbGuard9536?.probe?.();if(!eligible()||!writable())throw Error('permission');const pe=pendingEvidence();if(pe.state!=='observed')throw Error('pending');
    const fresh=root.HLGBHubIntelligenceAdapter9633.supplierPlan({allowed:true,purchases:deps.read('purchases'),suppliers:deps.read('suppliers'),debts:deps.read('supplierDebts'),transactions:deps.read('supplierDebtTransactions'),pendingEvidence:pe},{supplierId:supplier.value,frequency:freq.value,installments:Number(count.value),firstDate:first.value,...planFields()});
    if(!scheduleApi.sameSupplierPlan10016(p,fresh))throw Error('changed');
    const ids=new Set(pe.ids.map(x=>String(x).replace('|','::')));if([...selected.keys()].some(k=>ids.has('hubFinanceEntries::'+k)))throw Error('pending');
    const read=async(module,key)=>{const rows=await request('hlgb_records?select=entity_id,data,revision,deleted_at&module=eq.'+module+'&entity_id=eq.'+encodeURIComponent(key)+'&deleted_at=is.null&limit=2',{method:'GET'});if(!eligible()||!Array.isArray(rows)||rows.length!==1)throw Error('source');return rows[0]};
    const purchases=[],hub=[];const sourceDebt=p.registeredDebt?await read('supplierDebts',p.registeredDebt.id):null;if(sourceDebt&&ids.has('supplierDebts::'+p.registeredDebt.id))throw Error('pending');for(const n of p.notes)purchases.push(await read('purchases',n.id));for(const [key,x] of selected){const r=await read('hubFinanceEntries',key);if(r.data.status!==x.status||r.data.date!==x.date||Number(r.data.value)!==Number(x.value)||String(r.data.description||'')!==String(x.description||''))throw Error('changed');hub.push(r)}
    if(!eligible()||!writable())throw Error('permission');const finalPlan=scheduleApi.customizeSupplierSchedule10015(fresh,{...scheduleOptions,asOf:today(),dates:dateInputs.map(x=>x.value)},cal);if(!finalPlan||!scheduleApi.sameSupplierPlan10016(editedPlan,finalPlan))throw Error('schedule-changed');payload=root.HLGBHubIntelligenceAdapter9633.supplierDraft(finalPlan,{purchases,hub,sourceDebt},{reference:root.crypto.randomUUID(),supplierId:supplier.value,frequency:freq.value,firstDate:first.value,createdAt:new Date().toISOString(),hubIds:[...selected.keys()],confirmed:true});if(!payload)throw Error('review');
   }
   if(!eligible()||!writable())throw Error('permission');status.textContent='Salvando planejamento na nuvem…';const path='hlgb_records?select=entity_id,data,revision,deleted_at&module=eq.supplierDebts&entity_id=eq.'+encodeURIComponent(payload.id)+'&limit=2';let rows=await request(path,{method:'GET'});if(!eligible()||!writable()||!Array.isArray(rows))throw Error('source');
   if(!rows.length){await request('rpc/hlgb_save_record',{method:'POST',body:JSON.stringify({p_module:'supplierDebts',p_entity_id:payload.id,p_data:payload,p_expected_revision:0,p_deleted:false})});if(!eligible())return;rows=await request(path,{method:'GET'})}
   const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
   if(!eligible()||!Array.isArray(rows)||rows.length!==1||rows[0].deleted_at)throw Error('proof');
   const already=rows[0].data?.supplierAgreementV10003?.role==='agreement'&&rows[0].data?.balanceCents===payload.balanceCents&&String(rows[0].data?.supplierId)===String(payload.supplierId)&&JSON.stringify(stable(rows[0].data?.schedule))===JSON.stringify(stable(payload.schedule));
   if(!already&&JSON.stringify(stable(rows[0].data))!==JSON.stringify(stable(payload)))throw Error('proof');
   if(activateNow&&!already){status.textContent='Efetivando o acordo e lançando parcelas previstas no Hub…';await guard(['supplierDebts::'+payload.id,...(payload.sourceDebtV10014?['supplierDebts::'+payload.sourceDebtV10014.id,...payload.sourceDebtV10014.history.map(t=>'supplierDebtTransactions::'+t.id)]:[]),...payload.notesSnapshot.map(n=>'purchases::'+n.id),...payload.hubSnapshot.map(h=>'hubFinanceEntries::'+h.id)]);if(!eligible()||!writable())return;if(!reviewed())throw Error('forecast-review');await request('rpc/hlgb_activate_supplier_agreement_v10003',{method:'POST',body:JSON.stringify({p_id:payload.id,p_revision:Number(rows[0].revision),p_confirmed:true,p_unmatched_confirmed:true})});const proof=await exact('supplierDebts',payload.id);if(!eligible()||proof.data?.supplierAgreementV10003?.role!=='agreement'||proof.data?.balanceCents!==payload.balanceCents)throw Error('activation-proof');}
   if(activateNow||already){const proofRows=await request('hlgb_records?select=entity_id,data&module=eq.hubFinanceEntries&data->supplierAgreementV10003->>agreementId=eq.'+encodeURIComponent(payload.id)+'&deleted_at=is.null&limit=121',{method:'GET'});if(!eligible()||!Array.isArray(proofRows)||proofRows.length!==payload.schedule.length||payload.schedule.some(x=>!proofRows.some(r=>r.entity_id===payload.id+'-parcel-'+x.number&&r.data?.supplierAgreementV10003?.role==='installment'&&r.data?.date===x.date&&Math.round(Number(r.data?.value)*100)===x.amount&&['Previsto','Realizado'].includes(r.data?.status))))throw Error('parcels-proof');}
   status.textContent=activateNow||already?'Parcelas confirmadas no Hub. Nenhum pagamento realizado.':'Plano salvo e confirmado na nuvem. Nenhuma nota ou lançamento financeiro foi alterado.';confirmed.checked=false;save.hidden=launch.hidden=true;history.open=true;if(activateNow||already)await afterAgreement();else void loadHistory();
  }catch(e){if(eligible()){const reason=String(e?.message||'');const messages={'parcels-proof':'A efetivação foi solicitada, mas ainda não foi possível conferir todas as parcelas na nuvem. Repita a conferência deste mesmo protocolo, sem criar outro plano.','forecast-review':'Uma previsão do fornecedor mudou. Confira novamente antes de efetivar.',permission:'A sessão ou permissão de gravação mudou. Confira o acesso ao Hub.',pending:'A fila de sincronização ainda não foi confirmada ou há registro pendente. Tente salvar novamente sem apagar os dados.',changed:'O saldo, as notas ou as previsões mudaram desde a simulação. Confira e simule novamente.',source:'Não foi possível consultar um registro original na nuvem. Confira a conexão e tente novamente.',review:'Os registros originais não conferem com o planejamento. Confira os valores e notas.', 'schedule-changed':'As datas precisam ser conferidas novamente.',proof:'A nuvem não confirmou o conteúdo do rascunho.', 'activation-proof':'A nuvem ainda não confirmou a efetivação.'};let remote='';try{const e=JSON.parse(reason);const code=String(e?.message||'');const codes={'existing-debt':'Já existe outra dívida ativa para este fornecedor.','source-debt-changed':'O registro original da dívida mudou.','source-debt-balance':'O saldo original da dívida mudou.','new-purchase-review':'Há novas notas em aberto para conferir.','finance-link-review':'Há títulos financeiros vinculados a conferir.','existing-linked-forecast-review':'Há previsão vinculada a uma nota para conferir.','hub-changed':'Uma previsão selecionada mudou.','note-changed':'Uma nota original mudou.','schedule-date':'Confira a primeira data do planejamento.','schedule':'Confira a ordem e as datas das parcelas.','unmatched-balance':'Confira as previsões e o saldo sem vínculo.'};remote=codes[code]||''}catch(_){}status.textContent=(messages[reason]||remote||(payload?'Gravação não confirmada. Repita a mesma tentativa para conferir o protocolo, sem duplicar.':'Não foi possível conferir a conexão ou os registros. Tente salvar novamente.'))+(payload?' Protocolo: '+payload.id:'');console.warn('[HLGB fornecedor planejamento]',reason.slice(0,300))}}finally{busy=false;sum();redraw()}}
  save.onclick=()=>savePlan(false);launch.onclick=()=>savePlan(true);redraw();

 };
}

function mount(pageId){const area=document.getElementById(pageId),id='hlgb-live-finance-9656-'+pageId,hub=pageId==='hubFinanceiro';if(!area||!area.classList.contains('active')||!auth()||!can('folhaPagamento')||hub&&!can(pageId)||document.getElementById(id))return;
 const actor=resetOwner9913(),draft=drafts9913.get(pageId)||{};const host=el('section','',area);host.dataset.financeOwner9913=actor;host.id=id;host.className='panel';host.dataset.liveFinance9656='1';el('h3',hub?'Inteligência financeira e prévia de pessoal':'Prévia salarial e calendário',host);el('p','Consulta dos registros locais. Não lança valores, não confirma pagamentos, nem altera a Folha. Feriados e convenção precisam de confirmação.',host);
 const controls=el('div','',host);controls.className='toolbar';const field=(label,type,value)=>{const l=el('label',label,controls);l.style.cssText='display:flex;flex-direction:column;min-width:0;max-width:100%';const x=el('input','',l);x.type=type;x.value=value;x.style.cssText='min-width:0;max-width:100%';return x};
 const month=field('Competência','month',hub?previousMonth(today()):(document.getElementById('payrollMonth')?.value||previousMonth(today()))),holidays=field('Feriados informados (AAAA-MM-DD, separados por vírgula)','text','');
 const companyClosed=field('Outros dias sem expediente (AAAA-MM-DD)','text',''),bankClosed=field('Dias sem operação bancária (AAAA-MM-DD)','text','');
 for(const [k,x] of Object.entries({month,holidays,companyClosed,bankClosed}))if(typeof draft[k]==='string')x.value=draft[k];
 const b=el('button','Atualizar prévia salarial',controls);b.type='button';b.className='secondary';
 const salaryOut=el('div','',host);salaryOut.dataset.salaryOutput='1';salaryOut.setAttribute('aria-live','polite');
 const out=el('div','',host);out.dataset.financeOutput='1';out.setAttribute('aria-live','polite');
 const active=()=>!document.hidden&&host.isConnected&&area.classList.contains('active')&&auth()&&actor9913()===actor&&can('folhaPagamento')&&(!hub||can(pageId));
 if(hub){mountHubGeneral10001(host,active);mountDateProof9980(host,actor,active);const box=el('details','',host);el('summary','Cobertura financeira na nuvem',box);const check=el('button','Consultar integridade financeira',box);check.type='button';const report=el('div','',box);report.setAttribute('role','status');check.onclick=async()=>{if(!active()||check.disabled)return;check.disabled=true;report.textContent='Consultando dados financeiros…';try{const fn=typeof cloudRequest==='function'?cloudRequest:root.cloudRequest;if(typeof fn!=='function')throw Error('connection');const v=await fn('rpc/hlgb_financial_integrity_summary_v9981',{method:'POST',body:'{}'});if(!active())return;const proof=(function integritySummary9981(v){const labels={'duplicate-receipt-reference':'Referências de recebimento duplicadas','forecast-group-balance':'Previsões agrupadas com saldo divergente','missing-realized-date':'Lançamentos realizados sem data efetiva','receipt-hub-value':'Recebimentos com valor/status divergente no Hub','receipt-note-title-balance':'Divergências entre notas e títulos vinculados','receipt-refund-history':'Estornos com histórico divergente','refund-without-original':'Estornos sem recebimento original'};if(!v||v.state!=='remote-observed'||!Number.isFinite(Date.parse(v.checkedAt))||!['receiptCount','refundCount','forecastCount'].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0)||!Array.isArray(v.checks)||v.checks.length!==Object.keys(labels).length||new Set(v.checks.map(x=>x.code)).size!==Object.keys(labels).length||v.checks.some(x=>!Object.hasOwn(labels,x.code)||!Number.isSafeInteger(x.count)||x.count<0))return null;return {checkedAt:v.checkedAt,receiptCount:v.receiptCount,refundCount:v.refundCount,forecastCount:v.forecastCount,checks:v.checks.map(x=>({...x,label:labels[x.code]}))}})(v);if(!proof)throw Error('proof');report.textContent='Dados remotos consultados em '+new Date(proof.checkedAt).toLocaleString('pt-BR')+'. Não comprova conciliação bancária nem cobertura integral.';for(const x of proof.checks)el('p',x.label+': '+x.count,report);el('p',proof.receiptCount+' recebimentos integrados · '+proof.refundCount+' devoluções com saída · '+proof.forecastCount+' previsões agrupadas.',report)}catch(_){if(active())report.textContent='Consulta não confirmada; confira acesso aos módulos financeiros.'}finally{check.disabled=false}};}
 const saveDraft=()=>{if(active()&&actor){drafts9913.set(pageId,{...draft,month:month.value,holidays:holidays.value,companyClosed:companyClosed.value,bankClosed:bankClosed.value})}};
 const list=x=>x.value.split(',').map(s=>s.trim()).filter(Boolean);
 function salaryDraw(){salaryOut.replaceChildren();if(!active())return;const asOf=today(),opt={competence:month.value,asOf,holidays:list(holidays),companyClosed:list(companyClosed),bankClosed:list(bankClosed)};const signal=api.salarySignal(deps,opt,hub);
 if(signal.state!=='provisional'){el('p','Calendário indisponível. Confira competência, feriados e acesso.',salaryOut);return}
 const dateLabel=d=>d.split('-').reverse().join('/');
 const heading=el('h4',signal.schedule==='today'?'Hoje é a data candidata para programar o pagamento':signal.fifth==='today'?'Hoje é o quinto dia útil candidato':signal.company==='today'?'Hoje é o quinto dia de expediente candidato da empresa':signal.schedule==='upcoming'?'Próxima programação salarial':'Data candidata já passou: confira a folha',salaryOut);
 heading.setAttribute('role','status');el('p','Competência '+month.value+' · 5º dia útil salarial: '+dateLabel(signal.fifthDay)+' · 5º dia de expediente: '+dateLabel(signal.companyFifthDay)+' · Programação da empresa: '+dateLabel(signal.scheduledDay),salaryOut);
 el('p','Calendário provisório. Sábado conta para o prazo salarial, mas não para o expediente da empresa. Feriados, convenção e banco precisam de confirmação.',salaryOut);
 const x=api.payroll(deps,opt,hub);if(!active()){salaryOut.replaceChildren();return}if(x.state!=='local-preview-only'){el('p','Prévia indisponível. Confira acesso, competência e fontes.',salaryOut);return}
 el('p','Funcionários considerados: '+x.observedEmployeeCount+' · '+x.issueCount+' registro(s) exigem revisão.',salaryOut);
 el('p',x.observedEmployeeCount?'Em aberto observado: '+money(x.localOpenCents)+' · Pago informado: '+money(x.localPaidCents):'Nenhum registro salarial válido carregado. Valor desconhecido, não zero.',salaryOut);
 if(x.coverage){const v=x.coverage;el('p','Cobertura da competência: '+v.expectedCount+' funcionários com vínculo no mês · '+v.missingCount+' sem linha de folha · '+v.reviewCount+' cadastros/linhas a revisar · '+v.unexpectedCount+' vínculos fora do período.',salaryOut);el('p',v.pendingObserved?'Fila local de sincronização consultada; valores pendentes excluídos.':'Fila de sincronização não confirmada; total observado pode estar incompleto.',salaryOut);}
 el('p','Consulta local, não é previsão oficial gravada nem confirmação de pagamento.',salaryOut);
 if(x.reconciliation)el('p','Conferência Hub: '+({'local-preview-only':'Sem prova suficiente para lançamento','legacy-or-unlinked-review':'Conciliar lançamento anterior','already-paid-review':'Pagamento registrado: revisar','duplicate-review':'Duplicidade: revisar','existing-conflict':'Conflito em lançamento','source-unavailable':'Fonte indisponível'}[x.reconciliation.state]||x.reconciliation.state),salaryOut);
 }
 b.onclick=salaryDraw;
 for(const x of [month,holidays,companyClosed,bankClosed]){x.addEventListener('input',saveDraft);x.addEventListener('change',()=>{saveDraft();salaryDraw()})}
 salaryDraw();
 if(hub){const target=field('Semana a consultar','date',today()),select=el('select','',controls);select.setAttribute('aria-label','Semanas de histórico');for(const n of [8,12,26]){const o=el('option',n+' semanas',select);o.value=String(n)}const delay=el('select','',controls);delay.setAttribute('aria-label','Simulação de atraso de recebimentos');for(const n of [0,7,14,21,28]){const o=el('option',n+' dias de atraso de recebimentos',delay);o.value=String(n)}delay.value='14';if(typeof draft.target==='string')target.value=draft.target;if(['8','12','26'].includes(draft.history))select.value=draft.history;if(['0','7','14','21','28'].includes(draft.delay))delay.value=draft.delay;const remember=()=>{if(active()&&actor){Object.assign(draft,{target:target.value,history:select.value,delay:delay.value});saveDraft()}};let epoch9913=0;for(const x of [target,select,delay,month,holidays,companyClosed,bankClosed]){x.addEventListener('input',()=>{epoch9913++;out.replaceChildren();remember()});x.addEventListener('change',()=>{epoch9913++;out.replaceChildren();remember()})}const f=el('button','Consultar inteligência financeira',controls);f.type='button';f.className='secondary';f.onclick=async()=>{if(!active()||f.disabled)return;out.replaceChildren();remember();const epoch=++epoch9913;f.disabled=true;el('p','Conferindo pendências locais antes da análise...',out);try{await root.hlgbWalIdbGuard9536?.probe?.()}catch(_){}finally{f.disabled=false}if(!active()||epoch!==epoch9913)return;out.replaceChildren();const x=api.finance(deps,{asOf:today(),targetDate:target.value,historyWeeks:Number(select.value),receiptDelayDays:Number(delay.value)});if(x.state!=='local-observation-only'){el('p','Consulta indisponível. Confira período e fontes.',out);return}el('p',x.reason,out);if(x.pendingEvidence){const p=x.pendingEvidence;el('p','Pendências de sincronização: '+(p.state==='observed'?'fila local consultada':'leitura incompleta ou antiga')+' · '+p.excludedCount+' registro(s) pendente(s) excluído(s) · '+(p.allPayrollBlocked?'Folha inteira em revisão':p.blockedPayrollMonths+' competência(s) da folha em revisão')+'. Não é confirmação na nuvem.',out)}const sum=api.weeklySummary(x);if(sum.state==='observed'){el('h4','Resumo da semana selecionada',out);el('p','Entradas previstas '+money(sum.plannedInCents)+' · Saídas previstas '+money(sum.plannedOutCents)+' · Diferença prevista '+money(sum.plannedDifferenceCents),out);el('p','Entradas realizadas informadas '+money(sum.paidInCents)+' · Saídas realizadas informadas '+money(sum.paidOutCents),out);if(sum.topExpense)el('p','Maior categoria de saída observada: '+sum.topExpense.category+' · '+money(sum.topExpense.totalCents),out)}else el('p','Sem registros válidos na semana selecionada. Não significa ausência de compromissos.',out);for(const g of x.observations)el('p',g.flow+' · '+g.category+' · Previsto '+money(g.plannedCents)+' · Realizado informado '+money(g.paidCents),out);const h=x.recordedHistory;
 const timing=x.settlementTiming;
 if(timing?.state==='partial-local'){
  const section=el('details','',out);section.className='panel';el('summary','Prazos reais observados — recebimentos e pagamentos',section);
  el('p','Comparação entre vencimento ainda registrado e data realizada nas '+timing.weeks+' semanas anteriores. Não comprova a previsão original nem representa todos os títulos.',section);
  const line=(g,host)=>el('p',g.flow+(g.category?' · '+g.category:'')+' · '+g.count+' títulos · '+g.earlyCount+' antecipados · '+g.onTimeCount+' no dia · '+g.lateCount+' atrasados ('+g.latePercent+'%) · Valor em atraso '+money(g.lateAmountCents)+(g.medianLateDays==null?'':' · Mediana entre atrasados '+g.medianLateDays+' dias')+(g.maxLateDays==null?'':' · Maior atraso '+g.maxLateDays+' dias'),host);
  for(const g of timing.overall)line(g,section);
  if(!timing.overall.length)el('p','Nenhum título com vencimento e realização comparáveis. Não significa ausência de atraso.',section);
  el('p',timing.excluded.noDueDate+' sem vencimento válido · '+timing.excluded.payroll+' consolidados de folha excluídos · '+timing.omitted+' registros em revisão na consulta geral. Mediana exige quatro atrasos observados.',section);
  if(timing.categoryLimitExceeded)el('p','Categorias em excesso; confira o cadastro antes de detalhar.',section);
  else if(timing.categories.length){const chooser=el('select','',section);chooser.setAttribute('aria-label','Tipo de prazo observado');for(const g of ['Entrada','Saída']){const o=el('option',g,chooser);o.value=g}const detail=el('div','',section);const draw=()=>{detail.replaceChildren();if(!active())return;const selected=timing.categories.filter(g=>g.flow===chooser.value);for(const g of selected)line(g,detail);if(!selected.length)el('p','Sem títulos comparáveis nesta direção.',detail)};chooser.onchange=draw;draw()}
 }
 const priorities=x.weeklyActions;
 if(priorities?.state==='partial-local'){
  const block=el('section','',out);block.className='panel';el('h4','Prioridades de revisão financeira',block);
  el('p','Sugestões baseadas nos registros locais observados. Não são diagnóstico de saúde, confirmação bancária ou autorização de pagamento.',block);
  const labels={'review-source-quality':'Qualidade dos dados','review-overdue-in':'Recebimentos vencidos','review-overdue-out':'Pagamentos vencidos','review-above-range':'Despesa acima da faixa registrada','review-concentration':'Concentração de pagamentos nos próximos 7 dias','review-coverage':'Cobertura do histórico'};
  if(!priorities.actions.length)el('p','Nenhuma prioridade identificada nesta consulta parcial. Isso não comprova ausência de riscos.',block);
  for(const a of priorities.actions){const item=el('article','',block),e=a.evidence;el('h4',labels[a.code]||a.code,item);
   if(e.category)el('p',e.category+' · Semana '+e.targetWeek+' · Observado '+money(e.observedTotalCents)+' · Mediana parcial '+money(e.medianCents)+' · Maior valor histórico '+money(e.maxCents)+' · Diferença '+money(e.differenceCents)+' · '+e.recordedWeeks+'/'+e.totalWeeks+' semanas registradas.',item);
   else if(e.date)el('p',e.date+' · '+money(e.amountCents)+' de '+money(e.sevenDayTotalCents)+' previstos em 7 dias ('+e.sharePercent+'%).',item);
   else if(e.missingWeeks!=null)el('p',e.missingWeeks+' de '+e.totalWeeks+' semanas sem realizados observados.',item);
   else el('p',e.count+' registro(s)'+(e.amountCents==null?'':' · '+money(e.amountCents)),item);
   el('p',a.suggestion,item);
  }
  if(priorities.aboveRangeCount>3)el('p','Mostrando as três maiores diferenças entre '+priorities.aboveRangeCount+' categorias acima da faixa; consulte o comparativo por categoria.',block);
 }
 if(h){el('h4','Conferência financeira e ações de revisão',out);
 el('p',h.observedWeeks+' de '+h.weeks.length+' semanas anteriores possuem registros realizados locais. Cobertura incompleta: ausência de linha não significa zero.',out);
 const actions={'review-overdue-receipts':'Conferir recebimentos com data prevista anterior a hoje','review-overdue-payments':'Conferir pagamentos com data prevista anterior a hoje','review-omitted':'Revisar registros omitidos ou conflitantes','review-history-gaps':'Conferir semanas sem registros realizados locais','review-category-count':'Conferir cadastro de categorias'};
 for(const a of h.actions)el('p',(actions[a.code]||a.code)+' · '+a.count+' registro(s) / semana(s)'+(a.amountCents===undefined?'':' · '+money(a.amountCents)),out);
 const history=el('details','',out);el('summary','Histórico por semana — entradas e saídas observadas',history);
 for(const w of h.weeks)el('p',w.week+' · Entradas realizadas '+money(w.paidInCents)+' · Saídas realizadas '+money(w.paidOutCents)+' · Resultado de caixa observado '+money(w.paidInCents-w.paidOutCents)+' · Saídas ainda previstas '+money(w.plannedOutCents),history);el('p','Resultado observado = entradas menos saídas registradas. Não representa lucro ou saldo bancário; semanas incompletas não são prova de cobertura.',history);
 const byCat=el('details','',out);el('summary','Comparar despesas por categoria com semanas anteriores',byCat);const picker=el('select','',byCat);picker.setAttribute('aria-label','Categoria para conferir histórico');for(const g of h.categories){const o=el('option',g.category,picker);o.value=g.category}const historyOut=el('div','',byCat);
 const draw=()=>{historyOut.replaceChildren();if(!active())return;const g=h.categories.find(z=>z.category===picker.value);if(!g)return;el('p','Semana selecionada: realizado '+money(g.targetPaidCents)+' · previsto '+money(g.targetPlannedCents)+' · '+g.recordedWeeks+' semanas anteriores com registros realizados.',historyOut);const c=g.observedComparison;if(c?.medianRecordedCents!=null){el('p','Referência parcial: mediana '+money(c.medianRecordedCents)+' · intervalo registrado '+money(c.minRecordedCents)+' a '+money(c.maxRecordedCents)+' · '+c.recordedWeeks+'/'+c.totalWeeks+' semanas observadas.',historyOut);el('p','Semana selecionada (realizado + previsto observados): '+money(c.observedTotalCents)+' · '+({'above-recorded-range':'Acima do intervalo registrado — conferir compromissos e compras extraordinárias','below-recorded-range':'Abaixo do intervalo registrado — conferir lançamentos faltantes','within-recorded-range':'Dentro do intervalo registrado, sem diagnóstico de saúde','insufficient-observations':'Sem registros suficientes na semana selecionada'}[c.signal]||'Conferir registros'),historyOut);el('p','Comparação descritiva, não é orçamento aprovado nem prova de excesso ou economia. Semanas sem registro excluídas.',historyOut)}else el('p','São necessárias pelo menos 4 semanas com pagamentos registrados nesta categoria para uma referência parcial.',historyOut);for(const r of g.history)el('p',r.week+' · Realizado '+money(r.paidCents)+' · Ainda previsto '+money(r.plannedCents),historyOut)};
 picker.onchange=draw;draw();
 }
 const review=x.cash.commitmentReview;
 if(review?.state==='partial-simulation'){
  el('h4','Planejamento de compromissos — próximos 7, 14, 30 e 91 dias',out);
  el('p','Simulação apenas dos lançamentos previstos carregados: não é saldo bancário, necessidade real de capital de giro ou autorização de pagamento. Pagamentos considerados antes dos recebimentos no mesmo dia.',out);
  el('p','Recebimentos vencidos sem nova data excluídos: '+review.overdueReceiptsExcluded+' · Pagamentos vencidos considerados no início: '+review.overduePaymentsIncluded+'.',out);
  for(const [i,w] of review.base.entries()){
   const z=review.delayed[i],item=el('div','',out);item.className='panel';
   el('h4',w.horizon+' dias · '+w.start+' a '+w.end,item);
   if(!w.activeDays&&!z.activeDays){el('p','Sem compromissos observados nesse intervalo; cobertura não confirmada.',item);continue}
   el('p','Entradas previstas '+money(w.incomingCents)+' · Saídas previstas '+money(w.outgoingCents)+' · Diferença de fluxos '+money(w.netObservedCents),item);
   el('p','Pico de diferença a cobrir partindo de zero: '+money(w.hypotheticalPeakGapCents)+' · Com atraso de '+x.cash.receiptDelayDays+' dias: '+money(z.hypotheticalPeakGapCents),item);
   if(z.firstHypotheticalGapDate)el('p','Primeira data de atenção na simulação de atraso: '+z.firstHypotheticalGapDate,item);
  }
 }
 const reservePanel=el('details','',out);el('summary','Simular saldo inicial e reserva mínima de caixa',reservePanel);
 el('p','Informe o saldo inicial disponível para esta simulação, já descontados pagamentos realizados, e a reserva que deseja manter. Dados locais não conciliados, sem gravação.',reservePanel);
 const scenarioInput=(label)=>{const l=el('label',label,reservePanel);l.style.display='block';const z=el('input','',l);z.type='text';z.inputMode='decimal';z.style.cssText='display:block;max-width:100%;box-sizing:border-box';return z};
 const opening=scenarioInput('Saldo inicial hipotético (R$; admite negativo)'),reserve=scenarioInput('Reserva mínima (R$)'),scenarioOut=el('div','',reservePanel);
 const cbLabel=el('label','Conferi o saldo inicial e reconheço que os compromissos podem estar incompletos',reservePanel),cb=el('input','',cbLabel);cb.type='checkbox';
 const calc=el('button','Simular caixa com reserva',reservePanel);calc.type='button';calc.className='secondary';
 const parse=v=>/^-?\d{1,9}(?:[.,]\d{1,2})?$/.test(v.trim())?Math.round(Number(v.replace(',','.'))*100):null;
 for(const z of [opening,reserve])z.oninput=()=>{cb.checked=false;scenarioOut.replaceChildren()};cb.onchange=()=>scenarioOut.replaceChildren();
 calc.onclick=()=>{scenarioOut.replaceChildren();if(!active()||!reservePanel.isConnected||!cb.checked)return;
  const fresh=api.finance(deps,{asOf:today(),targetDate:target.value,historyWeeks:Number(select.value),receiptDelayDays:Number(delay.value)});
  if(!active()||!reservePanel.isConnected)return;
  if(fresh.state!=='local-observation-only'||JSON.stringify(fresh.plannerObligations)!==JSON.stringify(x.plannerObligations)){el('p','Compromissos alterados. Atualize a consulta financeira antes de simular novamente.',scenarioOut);return}
  const v=root.HLGBHubIntelligenceAdapter9633.reserveScenario(fresh.plannerObligations,{asOf:today(),openingCents:parse(opening.value),reserveCents:parse(reserve.value),delayDays:Number(delay.value),reviewed:cb.checked},true);
  if(v.state!=='scenario-only'){el('p','Confira saldo, reserva e qualidade dos dados.',scenarioOut);return}
  el('p','Maior diferença para manter a reserva: '+money(v.base.peakReserveGapCents)+' · Com atraso de '+v.delayDays+' dias: '+money(v.delayed.peakReserveGapCents),scenarioOut);
  el('p','Primeira data abaixo da reserva: '+(v.base.firstReserveBreach||'Não observada')+' · Com atraso: '+(v.delayed.firstReserveBreach||'Não observada'),scenarioOut);
  el('p','Recebimentos vencidos excluídos: '+v.overdueExcludedCount+' · '+money(v.overdueExcludedCents)+' · Omissões: '+v.omitted+' · Fila: '+v.pendingState+'. Simulação parcial, não representa necessidade real de financiamento.',scenarioOut);
  for(const [i,w] of v.base.weeks.entries()){const z=v.delayed.weeks[i];el('p',w.start+' a '+w.end+' · Fechamento simulado '+money(w.closingCents)+' · Menor saldo '+money(w.lowestCents)+' · Com atraso '+money(z.closingCents)+' · Diferença máxima para reserva '+money(z.reserveGapCents),scenarioOut)}
  el('p','Valores fora dos 91 dias: entradas '+money(v.base.outsideIncomingCents)+' / saídas '+money(v.base.outsideOutgoingCents)+' · Entradas fora do prazo no cenário de atraso '+money(v.delayed.outsideIncomingCents),scenarioOut);
 };
 el('h4','Compromissos previstos — 13 semanas',out);
 for(const [i,w] of x.cash.base.entries()){const z=x.cash.conservative?.[i];el('p',w.start+' a '+w.end+' · Entradas '+money(w.incomingCents)+' · Saídas '+money(w.outgoingCents)+(z?' · Entradas com atraso de '+x.cash.receiptDelayDays+' dias '+money(z.incomingCents):''),out)}
 el('p','Saldo bancário, diagnóstico de saúde e margens não confirmados. Registros omitidos: '+x.omitted,out)}}
 for(const x of controls.querySelectorAll('input,select'))x.addEventListener('change',()=>out.replaceChildren());
}
function refresh(){const owner=resetOwner9913();if(!can('hubFinanceiro'))drafts9913.delete('hubFinanceiro');for(const host of document.querySelectorAll('[data-live-finance9656]')){const page=host.closest('.page');if(!auth()||!can('folhaPagamento')||host.dataset.financeOwner9913!==owner||!page?.classList.contains('active')||page.id==='hubFinanceiro'&&!can(page.id))host.remove()}if(!document.hidden){mount('folhaPagamento');mount('hubFinanceiro')}watch9913()}
let observer9913=null;const watched9913=new WeakSet();
function watch9913(){if(typeof MutationObserver!=='function')return;if(!observer9913)observer9913=new MutationObserver(records=>{if(records.some(r=>r.target.classList.contains('active')!==String(r.oldValue||'').split(/\s+/).includes('active')))scheduleOperational9845()});for(const id of ['folhaPagamento','hubFinanceiro']){const p=document.getElementById(id);if(p&&!watched9913.has(p)){watched9913.add(p);observer9913.observe(p,{attributes:true,attributeFilter:['class'],attributeOldValue:true})}}}
function clear(){drafts9913.clear();owner9913='';for(const x of document.querySelectorAll('[data-live-finance9656]'))x.remove()}
let operationalPending9845=false;
function scheduleOperational9845(){
 if(operationalPending9845)return;
 operationalPending9845=true;
 setTimeout(()=>{operationalPending9845=false;refresh()},0);
}
if(typeof document!=='undefined'){document.addEventListener('click',scheduleOperational9845,true);document.addEventListener('visibilitychange',()=>{if(document.hidden){for(const x of document.querySelectorAll('[data-live-finance9656]'))x.remove()}else refresh()});root.addEventListener?.('hlgb:authenticated',()=>{clear();refresh()});root.addEventListener?.('hlgb:logout',clear);setTimeout(refresh,600)}
})(typeof window!=='undefined'?window:null,(function bridge(){
 const invalid=(reason)=>({state:'unavailable',reason,canPublish:false});
 const safe=(f)=>{try{return f()}catch(_){return false}};
 const allowed=(d,...areas)=>safe(()=>d.auth()===true&&areas.every(p=>d.can(p)===true))===true;
 const copy=x=>JSON.parse(JSON.stringify(x));
 const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
 function payroll(deps,opt,fromHub=false){
  const areas=fromHub?['folhaPagamento','hubFinanceiro']:['folhaPagamento'];
  if(!allowed(deps,...areas))return invalid('permission');
  try{
   const p=deps.payrollApi(),c=deps.calendarApi();if(typeof p?.inspect!=='function'||typeof c?.salaryDate!=='function'||typeof deps.calc!=='function')return invalid('source-unavailable');
   const rows=deps.read('payroll');if(!allowed(deps,...areas))return invalid('permission');const employees=deps.read('employees');if(!allowed(deps,...areas))return invalid('permission');if(!Array.isArray(rows)||!Array.isArray(employees))return invalid('source-unavailable');
   const opts={competence:opt.competence,asOf:opt.asOf,holidays:opt.holidays||[],companyClosed:opt.companyClosed||[],bankClosed:opt.bankClosed||[]};
   const pending=typeof deps.pendingEvidence==='function'?deps.pendingEvidence():{state:'incomplete',ids:[]};if(!allowed(deps,...areas))return invalid('permission');
   const calendar=c.salaryDate(opts),v=p.inspect({authenticated:true,payrollAllowed:true,pendingEvidence:copy(pending),db:{payroll:copy(rows),employees:copy(employees)},payrollCalc:(row,e)=>deps.calc(row,e)},opts);
   if(!allowed(deps,...areas))return invalid('permission');
   if(v.state!=='local-preview-only')return invalid(v.reason||'payroll-review');
   const out={state:'local-preview-only',competence:opts.competence,calendar,coverage:v.coverage,observedEmployeeCount:v.observedEmployeeCount,localOpenCents:v.localOpenCents,localPaidCents:v.localPaidCents,issueCount:v.issues.length,officialAmountCents:null,canPublish:false};
   if(fromHub){
    const raw=deps.read('hubFinanceEntries');if(!allowed(deps,...areas))return invalid('permission');const a=deps.reconcileApi();if(!allowed(deps,...areas))return invalid('permission');
    if(!Array.isArray(raw)||typeof a?.inspect!=='function')return {...out,reconciliation:{state:'source-unavailable',canPublish:false}};
    const res=a.inspect({authenticated:true,payrollAllowed:true,financeAllowed:true,rows:copy(raw),pendingOrigins:(pending?.ids||[]).includes('payroll_forecast_v1|'+opts.competence)?['payroll_forecast_v1|'+opts.competence]:[],snapshotVerified:false,coverageVerified:false,pendingVerified:false},{kind:'salary',competence:opts.competence,dueDate:calendar.scheduledCandidate,amountCents:v.localOpenCents,sourceVerified:false,calendarVerified:false});
    if(!allowed(deps,...areas))return invalid('permission');
    out.reconciliation={state:res.state,existingCount:res.existingCount??null,paidViewCount:res.paidViewCount??null,canPublish:false};
   }
   return out;
  }catch(_){return invalid('source-review')}
 }
 function finance(deps,opt){
  if(!allowed(deps,'hubFinanceiro','folhaPagamento'))return invalid('permission');
  try{
   if(!date(opt.asOf)||!date(opt.targetDate))return invalid('invalid-period');
   const api=deps.financeApi(),pd=deps.paidDateApi();if(!allowed(deps,'hubFinanceiro','folhaPagamento'))return invalid('permission');const rows=deps.read('hubFinanceEntries');if(!allowed(deps,'hubFinanceiro','folhaPagamento'))return invalid('permission');const payroll=deps.read('payroll');if(!allowed(deps,'hubFinanceiro','folhaPagamento'))return invalid('permission');
   if(typeof api?.inspect!=='function'||typeof pd?.rows!=='function'||!Array.isArray(rows)||!Array.isArray(payroll))return invalid('source-unavailable');
   const pending=typeof deps.pendingEvidence==='function'?deps.pendingEvidence():{state:'incomplete',ids:[]};if(!allowed(deps,'hubFinanceiro','folhaPagamento'))return invalid('permission');
   const x=api.inspect({authenticated:true,financeAllowed:true,payrollAggregateAllowed:true,db:{hubFinanceEntries:copy(rows),payroll:copy(payroll)},paidDateApi:pd,pendingEvidence:copy(pending)},{asOf:opt.asOf,targetDate:opt.targetDate,historyWeeks:opt.historyWeeks,receiptDelayDays:opt.receiptDelayDays,month:opt.month,reservePercent:opt.reservePercent});
   if(!allowed(deps,'hubFinanceiro','folhaPagamento'))return invalid('permission');
   if(x.state!=='local-observation-only')return invalid(x.reason||'source-review');
   return {...x,canPublish:false};
  }catch(_){return invalid('source-review')}
 }
 function salarySignal(deps,opt,fromHub=false){
  const areas=fromHub?['folhaPagamento','hubFinanceiro']:['folhaPagamento'];
  if(!allowed(deps,...areas))return invalid('permission');
  try{
   if(!date(opt.asOf))return invalid('invalid-period');
   const calendar=deps.calendarApi();if(typeof calendar?.salaryDate!=='function'||!allowed(deps,...areas))return invalid('source-unavailable');
   const c=calendar.salaryDate({competence:opt.competence,asOf:opt.asOf,holidays:opt.holidays||[],companyClosed:opt.companyClosed||[],bankClosed:opt.bankClosed||[]});
   if(!allowed(deps,...areas))return invalid('permission');
   if(![c.fifthDay,c.companyFifthCandidate,c.scheduledCandidate].every(date))return invalid('calendar-review');
   const relation=d=>opt.asOf<d?'upcoming':opt.asOf===d?'today':'passed';
   return {state:'provisional',fifthDay:c.fifthDay,companyFifthDay:c.companyFifthCandidate,scheduledDay:c.scheduledCandidate,fifth:relation(c.fifthDay),company:relation(c.companyFifthCandidate),schedule:relation(c.scheduledCandidate),paymentStatus:'not-determined',canPublish:false};
  }catch(_){return invalid('calendar-review')}
 }
 function weeklySummary(x){
  const empty=()=>({state:'unavailable',plannedInCents:null,plannedOutCents:null,plannedDifferenceCents:null,paidInCents:null,paidOutCents:null,topExpense:null,canPublish:false});
  if(x?.state!=='local-observation-only'||!Array.isArray(x.observations)||!x.observations.length)return empty();
  let plannedInCents=0,plannedOutCents=0,paidInCents=0,paidOutCents=0,topExpense=null;const seen=new Set();
  for(const g of x.observations){
   if(!['Entrada','Saída'].includes(g?.flow)||typeof g.category!=='string'||!g.category.trim()||![g.plannedCents,g.paidCents].every(n=>Number.isSafeInteger(n)&&n>=0))return empty();
   const key=JSON.stringify([g.flow,g.category]);if(seen.has(key))return empty();seen.add(key);
   if(g.flow==='Entrada'){plannedInCents+=g.plannedCents;paidInCents+=g.paidCents}else{plannedOutCents+=g.plannedCents;paidOutCents+=g.paidCents;const totalCents=g.plannedCents+g.paidCents;if(!Number.isSafeInteger(totalCents))return empty();if(!topExpense||totalCents>topExpense.totalCents||totalCents===topExpense.totalCents&&g.category<topExpense.category)topExpense={category:g.category,totalCents}}
  }
  if(![plannedInCents,plannedOutCents,paidInCents,paidOutCents].every(Number.isSafeInteger))return empty();
  return {state:'observed',plannedInCents,plannedOutCents,plannedDifferenceCents:plannedInCents-plannedOutCents,paidInCents,paidOutCents,topExpense,coverage:'local-incomplete',canPublish:false};
 }
 return {payroll,finance,salarySignal,weeklySummary};
})());
