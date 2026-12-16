/* HLGB v95.80 — rastreabilidade e checklist universal de produtos.
   Timeline usa registros operacionais existentes (nunca inventa pagamentos ou
   tratativas anteriores). Novos eventos de checklist são imutáveis e
   confirmados no registro de produto na nuvem. Independente da destinação. */
(function(){
'use strict';
const V='95.80',PAGES={history:'productHistory9580',checklist:'productChecklist9580'};
if(window.hlgbProductTraceability9580)return;
const sid=x=>String(x??''),num=x=>Math.max(0,Number(x)||0),stamp=()=>new Date().toISOString();
const esc=x=>sid(x).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[c]));
const money=x=>Number(x||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const clone=x=>JSON.parse(JSON.stringify(x));
const database=()=>{try{return typeof db!=='undefined'&&db&&typeof db==='object'?db:(window.db||{})}catch(_){return window.db||{}}};
const arr=k=>{try{const model=database();return Array.isArray(model?.[k])?model[k]:[]}catch(_){return []}};
const one=(module,id)=>arr(module).find(x=>sid(x?.id)===sid(id))||null;
const auth=()=>window.__HLGB_AUTH_READY===true;
const LIMIT=1000;
const state={historyProduct:'',checkProduct:'',checkRound:'',actor:'',lastError:'',lastSave:'',working:false,historyRenders:0,checkRenders:0};
const STEPS=[
 {id:'ficha',label:'Ficha técnica conferida'},
 {id:'materiais',label:'Materiais separados e conferidos'},
 {id:'corte',label:'Corte executado e grade conferida'},
 {id:'envio',label:'Enviado para produção / facção'},
 {id:'producao',label:'Produção concluída'},
 {id:'recebimento',label:'Recebimento e quantidade conferidos'},
 {id:'embalagem',label:'Embalagem conferida'},
 {id:'entrega',label:'Pronto para entrega'}
];
function recordProductId(x){return sid(x?.productId||x?.product_id||'')}
function gradeFor(c){
 const a=Array.isArray(c?.actualCutGrade)&&c.actualCutGrade.length?c.actualCutGrade:
  Array.isArray(c?.cutGrade)&&c.cutGrade.length?c.cutGrade:
  Array.isArray(c?.originalGrade)?c.originalGrade:[];
 return a.map(g=>{const size=sid(g?.size||g?.sizeName||g?.tam||g?.label),color=sid(g?.color||g?.colorName||'');
  return [color,size].filter(Boolean).join(' ')+' '+num(g?.qty||g?.quantity||g?.pieces)+' pç';}).filter(s=>!s.startsWith(' 0')).join(' · ');
}
function asEvent(kind,source,record,date,label,details={},orderId=''){
 return {eventId:source+':'+sid(record?.id),kind,source,sourceId:sid(record?.id),date:sid(date||record?.createdAt||record?.date||''),
  orderId:sid(orderId||record?.orderId||''),label,details};
}
function normalizeDate(v){const s=sid(v);return /^\d{4}-\d\d-\d\d/.test(s)?s:''}
function timeline(productId,options={}){
 const pid=sid(productId),filterOrder=sid(options.orderId||''),result=[],seen=new Set();
 if(!pid)return [];
 const add=(e)=>{const k=e.eventId;if(seen.has(k))return;seen.add(k);if(filterOrder&&e.orderId!==filterOrder)return;result.push(e)};
 const orders=arr('orders').filter(o=>Array.isArray(o.grade)?o.grade.some(g=>sid(g.productId)===pid):
  Array.isArray(o.items)&&o.items.some(g=>sid(g.productId)===pid));
 for(const o of orders){
  const original=Array.isArray(o.grade)&&o.grade.some(g=>sid(g.productId)===pid)?o.grade:Array.isArray(o.items)?o.items:[];
  const items=original.filter(x=>sid(x.productId)===pid);
  const qty=items.reduce((sum,x)=>sum+num(x.qty||x.quantity||x.pieces),0);
  add(asEvent('pedido','orders',o,o.date||o.createdAt,'Pedido registrado',{
   client:sid(o.client||''),quantity:qty,orderNumber:sid(o.orderNumber||o.number||o.id),
   grade:items.map(x=>[x.color,x.size,num(x.qty||x.quantity)].filter(Boolean).join(' / ')).join(' · ')
  },sid(o.id)));
 }
 for(const c of arr('cuts').filter(x=>recordProductId(x)===pid&&!x.hiddenByModelSplitV1)){
  const cutter=one('cutters',c.cutterId),grade=gradeFor(c);
  const people=[cutter?.name,c.cutterName,c.cutter2Name,c.infestadorName].filter(Boolean).map(sid);
  const date=c.finishedAt||c.date||c.createdAt||'';
  add(asEvent('corte','cuts',c,date,'Corte '+sid(c.status||'registrado'),{
   cutId:sid(c.id),quantity:num(c.pieces||c.done),grade,
   cutters:[...new Set(people)],cutStatus:sid(c.status),weight:c.cutWeightV9579||null,
   weightHistoryCount:(c.cutWeightEventsV9579||[]).length
  }));
  for(const w of (Array.isArray(c.cutWeightEventsV9579)?c.cutWeightEventsV9579:[])){
   add({eventId:'cut-weight:'+sid(w.id),kind:'pesagem',source:'cuts',sourceId:sid(c.id),
    date:sid(w.at),orderId:sid(c.orderId||''),label:'Peso do corte registrado',
    details:{before:w.before||null,after:w.after||null,cutterId:sid(w.cutterId||c.cutterId)}});
  }
 }
 for(const p of arr('production').filter(x=>recordProductId(x)===pid)){
  const place=one('productionLocations',p.productionLocationId);
  add(asEvent('producao','production',p,p.assignedAt||p.date||p.createdAt,'Produção / etapa '+sid(p.stage||'registrada'),{
   location:sid(place?.name||p.productionLocationName||''),quantityPlanned:num(p.planned),
   quantityProduced:num(p.done),color:sid(p.color),size:sid(p.size),cutId:sid(p.cutId),
   destinationType:p.factionId?'Facção':place?.name?'Unidade de produção':'Não informada'}));
 }
 for(const f of arr('factions').filter(x=>recordProductId(x)===pid)){
  const qty=num(f.sent||f.quantity),unit=num(f.payableUnitPrice??f.price),gross=num(f.baseUnitPrice??f.price);
  add(asEvent('faccao','factions',f,f.sentAt||f.date||f.createdAt,'Enviado à facção / prestador',{
   person:sid(f.name||f.factionName),quantitySent:qty,quantityDone:num(f.done),
   quantityReturned:num(f.returned),pricePerPiece:unit,grossPricePerPiece:gross,
   estimatedCost:qty*unit,amountIsEstimate:true,travetaDiscountUnit:num(f.travetaDeductionUnit),
   finishedAt:sid(f.finishedAt),productionId:sid(f.productionId),status:sid(f.status),
   receivedBy:sid(f.receivedBy||'')
  }));
 }
 for(const p of arr('factionPayments').filter(x=>recordProductId(x)===pid)){
  add(asEvent('pagamento','factionPayments',p,p.paymentDate||p.date||p.createdAt,'Pagamento / lançamento de facção',{
   person:sid(p.factionName||p.name),quantity:num(p.quantity||p.pieces),
   amountBilled:num(p.value||p.total),amountPaid:num(p.paidAmount),
   paymentDate:sid(p.paymentDate),status:sid(p.status),
   unitPrice:num(p.unitPrice||p.price),travetaDiscount:num(p.travetaDiscountTotalV9577||p.discountAmount),
   receiptPdfAttached:!!p.receiptPdfV9566,sourceKind:sid(p.manualKindV9566||'facção')
  }));
 }
 for(const c of arr('materialChecklists').filter(x=>recordProductId(x)===pid)){
  add(asEvent('checklist-material','materialChecklists',c,c.receivedAt||c.createdAt,'Checklist de materiais / destino',{
   destination:sid(c.destinationName),destinationType:sid(c.destinationType),receivedBy:sid(c.receivedBy),
   quantity:num(c.qty),grade:gradeFor({actualCutGrade:c.gradeV9198}),
   status:sid(c.status),receivedAt:sid(c.receivedAt)
  }));
 }
 const product=one('products',pid),rounds=Array.isArray(product?.productChecklistsV9580)?product.productChecklistsV9580:[];
 for(const round of rounds){
  for(const event of round.events||[]){
   add({eventId:'checklist:'+sid(event.id),kind:event.kind==='work'?'execucao':'checklist-produto',source:'products',sourceId:pid,
    date:sid(event.at),orderId:sid(round.orderId),label:sid(event.label||event.kind),
    details:{roundId:round.id,roundName:round.name,actor:sid(event.actor),checked:event.checked,
     stepId:sid(event.stepId),stage:sid(event.stage),quantity:event.quantity??null,grade:sid(event.grade),
     destination:sid(event.destination),note:sid(event.note)}});
  }
 }
 return result.sort((a,b)=>normalizeDate(b.date).localeCompare(normalizeDate(a.date))||
  b.date.localeCompare(a.date)||a.eventId.localeCompare(b.eventId)).slice(0,LIMIT);
}
function roundState(round){
 const result={};for(const s of STEPS)result[s.id]=false;
 for(const e of round?.events||[])if(e.kind==='step'&&Object.prototype.hasOwnProperty.call(result,e.stepId))result[e.stepId]=e.checked===true;
 return result;
}
function roundsFor(pid){const p=one('products',pid);return Array.isArray(p?.productChecklistsV9580)?p.productChecklistsV9580:[]}
function validatedName(name){const s=sid(name).trim();if(!s||s.length>140)throw Error('Informe uma identificação do lote (até 140 caracteres).');return s}
function inputActor(actor){const s=sid(actor).trim();if(!s||s.length>100)throw Error('Informe o responsável pela alteração (até 100 caracteres).');return s}
async function ensureWritable(pid){
 if(!auth())throw Error('Entre no HLGB para marcar o checklist.');
 const guard=window.hlgbWalIdbGuard9536;
 if(typeof guard?.probe!=='function'||typeof guard?.ids!=='function')throw Error('Proteção local de sincronização indisponível. Não apagar dados.');
 await guard.probe();
 if(guard.status?.()?.readFailed)throw Error('Não foi possível consultar a fila WAL do navegador.');
 const ids=new Set([...(guard.ids()||[]),...(window.hlgbRecordPendingIdentitySet9535?.()||[])].map(sid));
 if(ids.has('products::'+pid)||ids.has('products|'+pid))throw Error('Há alteração pendente para este produto neste computador.');
 if(typeof window.cloudEnsureFreshSession==='function')await window.cloudEnsureFreshSession(false);
 if(typeof window.hlgbRecordSaveWithRetry!=='function'||typeof window.cloudRequest!=='function')
  throw Error('Gravação e confirmação da nuvem não estão disponíveis.');
}
async function remoteProduct(pid){
 const rows=await window.cloudRequest('hlgb_records?select=module,entity_id,data,deleted_at&module=eq.products&entity_id=eq.'+
  encodeURIComponent(pid)+'&limit=1',{method:'GET'});
 return Array.isArray(rows)&&rows[0]&&!rows[0].deleted_at&&sid(rows[0].entity_id)===pid?rows[0].data:null;
}
async function mutate(pid,task){
 if(state.working)throw Error('Outro salvamento do checklist já está em andamento.');
 const p=one('products',pid);if(!p)throw Error('Produto não encontrado.');
 state.working=true;state.lastError='';
 try{
  await ensureWritable(pid);
  // The canonical record's current version is read back before changing, not
  // merged with stale local summaries; an outstanding WAL write blocks changes.
  const latest=await remoteProduct(pid);if(!latest)throw Error('Produto não encontrado na nuvem. Nenhum checklist foi salvo.');
  const next=clone(latest),rounds=Array.isArray(next.productChecklistsV9580)?next.productChecklistsV9580:[];
  const event=task(rounds);
  if(!event?.id)throw Error('Evento inválido. Nada foi salvo.');
  next.productChecklistsV9580=rounds;
  next.updatedAt=stamp();
  const out=await window.hlgbRecordSaveWithRetry('products',pid,next,false);
  if(!out?.applied)throw Error(out?.reason||'A nuvem não confirmou o checklist.');
  const verified=await remoteProduct(pid);
  if(!verified)throw Error('Não foi possível reler o checklist após o envio. Não reenviar sem conferir.');
  const events=(verified.productChecklistsV9580||[]).flatMap(r=>[...(r.events||[]),...(r.id===event.id?[{id:r.id}]:[])]);
  if(!events.some(x=>sid(x.id)===sid(event.id)))
   throw Error('O evento do checklist não apareceu na releitura remota. Confira antes de reenviar.');
  const current=database(),products=Array.isArray(current.products)?current.products:[];
  const idx=products.findIndex(x=>sid(x?.id)===pid);if(idx>=0)products[idx]=verified;
  try{window.localSaveOnly?.()}catch(_){}
  state.lastSave=stamp();return {ok:true,event,product:verified};
 }catch(e){state.lastError=sid(e?.message||e);throw e}
 finally{state.working=false}
}
const makeId=prefix=>prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11);
async function createRound(pid,input={}){
 const name=validatedName(input.name),actor=inputActor(input.actor),orderId=sid(input.orderId||'');
 const linkedOrder=orderId?one('orders',orderId):null;
 if(orderId&&(!linkedOrder||!linkedOrder.grade?.some(g=>sid(g.productId)===sid(pid))))
  throw Error('O pedido escolhido não contém este produto.');
 return mutate(sid(pid),rounds=>{
  const now=stamp(),id=makeId('product-round');
  const round={id,name,orderId,createdAt:now,createdBy:actor,events:[{id:makeId('product-event'),kind:'created',
    label:'Checklist do lote criado',actor,at:now,note:''}]};
  rounds.push(round);return {id,kind:'round'};
 });
}
async function toggleStep(pid,roundId,stepId,checked,input={}){
 const actor=inputActor(input.actor),step=STEPS.find(x=>x.id===sid(stepId));
 if(!step||typeof checked!=='boolean')throw Error('Etapa ou estado inválido.');
 const note=sid(input.note).trim();if(note.length>500)throw Error('Observação com até 500 caracteres.');
 return mutate(sid(pid),rounds=>{
  const round=rounds.find(x=>sid(x.id)===sid(roundId));if(!round)throw Error('Lote do checklist não encontrado.');
  const before=roundState(round)[step.id],event={id:makeId('product-event'),kind:'step',stepId:step.id,
   label:step.label,checked,previous:before,actor,note,at:stamp()};
  if(before===checked)throw Error('Esta etapa já está '+(checked?'marcada':'desmarcada')+'.');
  if(!Array.isArray(round.events))round.events=[];
  round.events.push(event);return event;
 });
}

const WORK_STAGES=[
 {id:'corte',label:'Corte executado'},
 {id:'producao',label:'Produção executada'},
 {id:'travetada',label:'Travetada executada'},
 {id:'embalagem',label:'Embalagem executada'},
 {id:'entrega',label:'Entrega / retirada'}
];
async function addWorkEvent(pid,roundId,input={}){
 const actor=inputActor(input.actor),stage=sid(input.stage),item=WORK_STAGES.find(x=>x.id===stage);
 if(!item)throw Error('Selecione uma etapa válida de execução.');
 const quantity=Number(input.quantity);
 if(!Number.isInteger(quantity)||quantity<=0||quantity>1000000)throw Error('Informe a quantidade de peças executadas (inteiro positivo).');
 const grade=sid(input.grade).trim(),destination=sid(input.destination).trim(),note=sid(input.note).trim();
 if(grade.length>1200||destination.length>140||note.length>500)throw Error('Descrição de execução excede o limite de caracteres.');
 return mutate(sid(pid),rounds=>{
  const round=rounds.find(x=>sid(x.id)===sid(roundId));if(!round)throw Error('Lote do checklist não encontrado.');
  const ev={id:makeId('product-work'),kind:'work',stage,actor,quantity,grade,destination,note,
   label:item.label,at:stamp()};
  if(!Array.isArray(round.events))round.events=[];
  round.events.push(ev);
  return ev;
 });
}

function selectProducts(current){
 return arr('products').filter(x=>x&&x.id!=null&&x.active!==false).slice()
  .sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR'))
  .map(x=>'<option value="'+esc(x.id)+'"'+(sid(x.id)===sid(current)?' selected':'')+'>'+
    esc(x.name||x.code||x.id)+'</option>').join('');
}
function productPicker(current,id){
 return '<div class="field"><label>Modelo</label><select id="'+id+'">'+selectProducts(current)+'</select></div>';
}
function detail(d){
 const lines=[];
 const add=(label,value)=>{if(value!=null&&value!==''&&value!==false)lines.push(esc(label)+': '+esc(value))};
 for(const k of ['client','orderNumber','person','destination','location','sourceKind','status','cutStatus','receivedBy','finishedAt','paymentDate'])
  add(({orderNumber:'Pedido',client:'Cliente',person:'Facção/Prestador',destination:'Destino',location:'Produção',sourceKind:'Serviço',cutStatus:'Status do corte',receivedBy:'Recebido por',finishedAt:'Finalizado em',paymentDate:'Pagamento em'})[k]||k,d[k]);
 for(const [key,label] of [['quantity','Quantidade'],['quantitySent','Peças enviadas'],['quantityDone','Peças feitas'],
  ['quantityReturned','Peças devolvidas'],['quantityPlanned','Peças previstas'],['quantityProduced','Peças produzidas']])
  if(d[key]!=null)add(label,num(d[key])+' pç');
 if(d.grade)add('Grade',d.grade);
 if(Array.isArray(d.cutters)&&d.cutters.length)add('Cortadores',d.cutters.join(', '));
 if(d.pricePerPiece!=null)add('Preço da facção/pç',money(d.pricePerPiece));
 if(d.estimatedCost!=null)add('Valor previsto da alocação (não é pagamento)',money(d.estimatedCost));
 if(d.amountBilled!=null)add('Valor do lançamento',money(d.amountBilled));
 if(d.amountPaid!=null)add('Valor pago registrado',money(d.amountPaid));
 if(d.travetaDiscount)add('Travetada abatida',money(d.travetaDiscount));
 if(d.actor)add('Responsável',d.actor);
 if(d.roundName)add('Lote',d.roundName);
 if(d.stepId)add('Etapa',d.stepId);
 if(d.stage)add('Execução',d.stage);
 if(d.checked!=null)add('Situação',d.checked?'Marcado':'Desmarcado');
 if(d.note)add('Observação',d.note);
 for(const [w,prefix] of [[d.weight,'Peso'],[d.after,'Pesagem']])if(w){
  for(const [k,l] of [['totalKg','total'],['usedKg','usado'],['wasteKg','refugo']])if(w[k]!=null)add(prefix+' '+l,w[k]+' kg');
  if(w.note)add('Observação da pesagem',w.note);
 }
 return lines.join(' · ');
}

/* v96.52 — independent read-only search of the loaded catalog and records. */
function historySearchPermissions9652(){
 const can=p=>{try{return auth()&&typeof canOpenPage==='function'&&canOpenPage(p)===true}catch(_){return false}};
 const modules=[];if(can('pedidos'))modules.push('orders');if(can('corte'))modules.push('cuts');if(can('producao'))modules.push('production');if(can('devolucoesDefeitos'))modules.push('defectReturns');if(can('faccoes'))modules.push('factions','materialChecklists');const financialAllowed=can('pagamentosFaccoes')&&can('financeiro');if(financialAllowed)modules.push('factionPayments');
 return {allowed:can('produtos'),ordersAllowed:modules.includes('orders'),factionsAllowed:modules.includes('factions'),financialAllowed,materialsAllowed:can('materiais'),modules};
}
function mountHistorySearch9652(host,options={}){
 const api=window.HLGBProductHistory9652;if(!api)return;
 const el=(tag,txt,parent)=>{const e=document.createElement(tag);e.textContent=txt;parent.appendChild(e);return e};
 const box=el('section','',host);box.className='panel';el('h3','Localizar modelo',box);el('p','Consulta dos registros locais autorizados. Não prova cobertura integral da nuvem.',box);
 const label=el('label','Pesquisar modelo, código, pedido, corte, facção, cor ou material',box);label.style.display='block';const input=el('input','',label);input.type='search';input.placeholder='Digite o nome ou código do modelo…';input.autocomplete='off';input.style.cssText='width:100%;min-width:0;box-sizing:border-box';
 const choices=el('div','',box),filters=el('div','',box),results=el('div','',box);
 filters.style.cssText='display:flex;gap:8px;flex-wrap:wrap';
 function filterField(title,type){const l=el('label',title+' ',filters),x=el('input','',l);x.type=type;x.setAttribute('aria-label',title);x.style.maxWidth='100%';return x}
 const from=filterField('Histórico de','date'),to=filterField('Histórico até','date'),order=filterField('Número ou ID do pedido','text');
 const originLabel=el('label','Origem ',filters),origin=el('select','',originLabel);for(const [k,name] of [['','Todas'],['orders','Pedidos'],['cuts','Corte'],['production','Produção'],['factions','Facções'],['materialChecklists','Checklists'],['defectReturns','Defeitos e retrabalho'],['factionPayments','Pagamentos']]){const o=el('option',name,origin);o.value=k}
 const refresh=el('button','Atualizar histórico',filters);refresh.type='button';let offset=0,selected=sid(options.selected||''),selectedName=sid(one('products',selected)?.name||''),eventOffset=0,cutOffset=0;if(selectedName)input.value=selectedName;
 function drawEvents(openEvents=false){results.replaceChildren();if(!selected)return;const p=historySearchPermissions9652();if(!p.allowed){el('p','Acesso indisponível.',results);return}if(from.value&&to.value&&from.value>to.value){el('p','A data inicial deve ser anterior à final.',results);return}const scope={...p,from:from.value,to:to.value,orderId:order.value.trim()},x=api.timeline(database(),selected,{...scope,source:origin.value,offset:eventOffset,limit:30});
 const sheet=el('section','',results);sheet.className='panel';el('h3',selectedName,sheet);const patternPid=selected;if(!options.checklist)mountPatternArchive9979(sheet,patternPid,()=>selected===patternPid&&sheet.isConnected);
 if(typeof api.remittances==='function'){
  const z=api.remittances(database(),selected,{...scope,offset:cutOffset,limit:20});
  if(z.state==='local-observation'){
   el('h4','Remessas de corte · '+z.total,sheet);
   const fmt=(v,u='')=>v==null?'Não registrado':Number(v).toLocaleString('pt-BR',{maximumFractionDigits:3})+(u?' '+u:'');
   const line=(parent,label,value)=>{const row=el('p','',parent);row.style.margin='4px 0';el('strong',label+': ',row);el('span',value,row)};
   for(const g of z.rows){
    const d=el('details','',sheet);d.className='panel';d.style.cssText='margin:8px 0;overflow-wrap:anywhere;min-width:0';
    el('summary',[g.date||'Sem data',g.orderNumber?'Pedido '+g.orderNumber:'Corte '+g.cutId,g.client,g.status,fmt(g.cutQuantity,'pç')].filter(Boolean).join(' · '),d).style.cursor='pointer';
    line(d,'Pedido',g.orderNumber||g.orderId||'Sem vínculo');line(d,'Cliente',g.client||'Não registrado');line(d,'Responsáveis',g.people.join(' · ')||'Não registrado');
    line(d,'Planejado',fmt(g.planned,'pç'));line(d,'Cortado',fmt(g.cutQuantity,'pç'));
    if(g.grade.length){const matrix=el('div','',d);matrix.style.cssText='overflow-x:auto;max-width:100%;min-width:0';const api=window.hlgbCutterSheetV9523;if(typeof api?.gradeMatrix==='function')matrix.innerHTML=api.gradeMatrix(g.grade);else line(d,'Grade',g.grade.map(v=>[v.color,v.size,fmt(v.qty,'pç')].filter(Boolean).join(' ')).join(' · '));}
    el('h4','Pesagem e materiais',d);
    if(g.sharedMeasurement)el('p','Corte com grade de múltiplos modelos: peso e quantidade total não atribuídos individualmente. Consulte o registro de origem.',d);
    if(g.weights){line(d,'Peso total',fmt(g.weights.totalKg,'kg'));line(d,'Peso usado',fmt(g.weights.usedKg,'kg'));line(d,'Refugo',fmt(g.weights.wasteKg,'kg'));if(g.weights.note)line(d,'Observação',g.weights.note);
     if(g.weights.totalKg>0&&g.weights.usedKg!=null&&g.weights.usedKg<=g.weights.totalKg)line(d,'Aproveitamento informado',fmt(100*g.weights.usedKg/g.weights.totalKg,'%'));}
    else if(!g.sharedMeasurement)el('p','Pesagem total não registrada.',d);
    for(const m of g.materials)line(d,m.name||'Material',fmt(m.weight,m.unit));
    if(!g.materials.length&&!g.sharedMeasurement)el('p','Consumo por material não registrado.',d);
    el('h4','Movimentações vinculadas por identificação',d);
    for(const e of g.events){
     const labels={production:'Produção',factions:'Facção',materialChecklists:'Checklist',factionPayments:'Pagamento',defectReturns:'Defeito / retrabalho'};
     const desc=e.source==='production'?'Planejado '+fmt(e.planned,'pç')+' / produzido '+fmt(e.quantity,'pç'):e.source==='factions'?'Enviado '+fmt(e.quantity,'pç')+' / feito '+fmt(e.done,'pç')+' / devolvido '+fmt(e.returned,'pç'):e.source==='defectReturns'?'Defeitos '+fmt(e.quantity,'pç')+' / corrigidas '+fmt(e.corrected,'pç')+' / pendentes '+fmt(e.pending,'pç')+' · '+[e.reason,e.action].filter(Boolean).join(' · '):e.source==='factionPayments'?'Lançado '+(e.estimatedAmount==null?'não informado':money(e.estimatedAmount))+' / pago '+(e.paidAmount==null?'não informado':money(e.paidAmount)):fmt(e.quantity,'pç');
     line(d,e.date||'Sem data',[labels[e.source],e.sourceId,e.destination,e.status,desc].filter(Boolean).join(' · '));
    }
    if(!g.events.length)el('p','Sem movimentações vinculadas por ID de corte.',d);
    if(scope.modules.includes('cuts')){
     const actions=el('div','',d);actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:8px 0';
     const modelId=selected,cutId=sid(g.cutId),orderId=sid(g.orderId);
     const resolve=()=>{const p=historySearchPermissions9652();if(!p.allowed||!p.ordersAllowed||!p.modules.includes('cuts'))return null;const found=arr('cuts').filter(c=>sid(c.id)===cutId&&!c.hiddenByModelSplitV1),orders=arr('orders').filter(o=>sid(o.id)===orderId);return found.length===1&&orders.length===1?{cut:found[0],order:orders[0]}:null};
     const sheetButton=el('button','Imprimir folha de corte',actions);sheetButton.type='button';sheetButton.className='secondary';
     sheetButton.onclick=()=>{const x=resolve(),api=window.hlgbCutterSheetV9523;if(!x||typeof api?.printModelSheet!=='function'){alert('Folha de corte indisponível. Confira a identificação do modelo.');return}api.printModelSheet(x.order,x.cut,modelId)};
     const checkButton=el('button','Imprimir checklist de materiais',actions);checkButton.type='button';checkButton.className='primary';
     checkButton.onclick=()=>{if(!resolve()||typeof window.hlgbPrintModelMaterialChecklist10023!=='function'){alert('Checklist indisponível nesta sessão.');return}window.hlgbPrintModelMaterialChecklist10023(cutId,modelId)};

    }
    if(scope.modules.includes('materialChecklists')){
     const checks=g.events.filter(e=>e.source==='materialChecklists');el('h4','Checklists registrados nesta remessa · '+checks.length,d);
     for(const e of checks){const found=arr('materialChecklists').filter(c=>sid(c.id)===sid(e.sourceId));if(found.length!==1)continue;const c=found[0],card=el('details','',d);el('summary',[c.destinationName||e.destination||'Checklist',c.status||''].filter(Boolean).join(' · '),card);const printCheck=el('button','Imprimir checklist de envio / recebimento',card);printCheck.type='button';printCheck.className='secondary';printCheck.onclick=()=>{const perm=historySearchPermissions9652();if(!perm.allowed||!perm.modules.includes('materialChecklists')||arr('materialChecklists').filter(x=>sid(x.id)===sid(c.id)).length!==1||typeof window.printMaterialChecklist!=='function')return;window.printMaterialChecklist(c.id)};line(card,'Conferido por',c.receivedBy||'Não registrado');line(card,'Recebimento',c.receivedAt||'Não registrado');for(const m of (Array.isArray(c.materials)?c.materials:[]))line(card,(m.checked?'✓ ':'○ ')+(m.name||'Material'),fmt(m.qty,m.unit));if(!Array.isArray(c.materials)||!c.materials.length)el('p','Materiais não registrados nesta folha.',card)}
     if(!checks.length)el('p','Nenhum checklist de destino com vínculo comprovado neste corte.',d);
    }
   }
   if(!z.total)el('p','Nenhuma remessa de corte encontrada nos registros autorizados.',sheet);
   if(z.unlinked)el('p',z.unlinked+' movimentação(ões) sem vínculo comprovado com as remessas listadas. Consulte os eventos por origem.',sheet);
   if(cutOffset>0){const b=el('button','Remessas anteriores',sheet);b.type='button';b.onclick=()=>{cutOffset=Math.max(0,cutOffset-20);drawEvents()}}
   if(cutOffset+20<z.total){const b=el('button','Mais remessas',sheet);b.type='button';b.onclick=()=>{cutOffset+=20;drawEvents()}}
  }
 }
 const eventPanel=el('details','',results);eventPanel.open=openEvents;eventPanel.className='panel';el('summary','Todos os eventos por origem · '+x.total,eventPanel);const eventHost=el('div','',eventPanel);if(x.state!=='local-observation'){el('p','Consulta indisponível.',eventHost);return}
 for(const r of x.rows){const item=el('article','',eventHost);item.className='panel';el('strong',(r.source==='defectReturns'?'Defeito / retrabalho':r.source)+' · '+r.sourceId,item);el('p',(r.date||'Data não registrada')+' · Pedido '+(r.orderId||'sem vínculo')+' · '+(r.quantity===null?'Quantidade não informada':r.quantity+' peças'),item);if(r.destination||r.actor||r.status)el('p',[r.destination,r.actor,r.status].filter(Boolean).join(' · '),item);if(r.grade.length)el('p',r.grade.map(g=>[g.color,g.size,g.qty===null?'?':g.qty].join(' ')).join(' · '),item);if(r.source==='defectReturns')el('p',['Motivo: '+(r.reason||'Não informado'),'Destino: '+(r.action||'Não informado'),'Corrigidas: '+(r.corrected??'Não registrado'),'Pendentes: '+(r.pending??'Não registrado')].join(' · '),item);if(r.source==='factionPayments')el('p','Valor do lançamento: '+(r.estimatedAmount===null?'Não informado':money(r.estimatedAmount))+' · Pago registrado: '+(r.paidAmount===null?'Não informado':money(r.paidAmount))+(r.document?' · Comprovante registrado':''),item)}
 if(x.issues.length)el('p','Lacunas para revisar: '+x.issues.join(' · '),eventHost);if(eventOffset>0){const b=el('button','Eventos anteriores',eventHost);b.type='button';b.onclick=()=>{eventOffset=Math.max(0,eventOffset-30);drawEvents(true)}}if(eventOffset+30<x.total){const b=el('button','Mais eventos',eventHost);b.type='button';b.onclick=()=>{eventOffset+=30;drawEvents(true)}}}
 function draw(){choices.replaceChildren();if(!input.value.trim()){el('p','Digite para ver sugestões de modelos.',choices);return}const p=historySearchPermissions9652(),x=api.search(database(),input.value,{...p,offset,limit:12});el('p',x.state==='local-observation'?x.total+' modelos encontrados nos dados locais.':'Consulta indisponível.',choices);for(const r of x.rows){const b=el('button',r.name+' · '+(r.code||r.id)+' · ID '+r.id+(r.active?'':' · Inativo'),choices);b.type='button';b.className='secondary';b.style.cssText='display:block;max-width:100%;white-space:normal;margin:4px 0';b.onclick=()=>{if(options.onSelect){options.onSelect(r);return}selected=r.id;selectedName=r.name;state.historyProduct=r.id;input.value=r.name;choices.replaceChildren();eventOffset=0;cutOffset=0;drawEvents()}}if(offset>0){const b=el('button','Modelos anteriores',choices);b.type='button';b.onclick=()=>{offset=Math.max(0,offset-12);draw()}}if(offset+12<x.total){const b=el('button','Mais modelos',choices);b.type='button';b.onclick=()=>{offset+=12;draw()}}}
 const reload=()=>{eventOffset=0;cutOffset=0;drawEvents(true)};for(const x of [from,to,order,origin])x.addEventListener('change',reload);refresh.onclick=reload;
 let searchTimer;input.addEventListener('input',()=>{offset=0;selected='';results.replaceChildren();choices.replaceChildren();clearTimeout(searchTimer);if(!input.value.trim()){draw();return}searchTimer=setTimeout(()=>{if(box.isConnected&&input.isConnected)draw()},160)});if(selected)drawEvents();else draw();
}

function inspectDxf9980(text){
 const fail=reason=>({ok:false,reason});if(typeof text!=='string'||text.length>8000000||text.includes('\0')||text.startsWith('AutoCAD Binary DXF'))return fail('Formato binário ou arquivo muito grande para prévia.');
 const lines=text.replace(/^\uFEFF/,'').split(/\r\n|\n|\r/);if(lines.at(-1)==='')lines.pop();if(lines.length%2||lines.length>500000)return fail('Pares DXF inválidos.');
 const pairs=[];for(let i=0;i<lines.length;i+=2){if(!/^\s*\d{1,4}\s*$/.test(lines[i]))return fail('Código DXF inválido.');pairs.push([Number(lines[i]),lines[i+1].trim()]);}
 const units={1:25.4,2:304.8,4:1,5:10,6:1000};let section='',unit=0,hasEntities=false,eof=false;const entities=[];let current=null;
 for(let i=0;i<pairs.length;i++){const [k,v]=pairs[i];if(k===0&&v==='SECTION'){if(pairs[i+1]?.[0]!==2)return fail('Seção inválida.');section=pairs[++i][1];if(section==='ENTITIES')hasEntities=true;current=null;continue}if(k===0&&v==='ENDSEC'){section='';current=null;continue}if(k===0&&v==='EOF'){eof=true;break}if(section==='HEADER'&&k===9&&v==='$INSUNITS'&&pairs[i+1]?.[0]===70)unit=Number(pairs[i+1][1]);if(section!=='ENTITIES')continue;if(k===0){current={type:v,p:[]};entities.push(current);if(entities.length>10000)return fail('Entidades demais.')}else if(current)current.p.push([k,v])}
 if(!hasEntities||!eof)return fail('Seção ENTITIES ou EOF ausente.');
 const paths=[],skipped=Object.create(null);let pointCount=0,layer='0';const omit=t=>{skipped[t]=(skipped[t]||0)+1};
 const num=s=>s!==undefined&&s!==''&&Number.isFinite(Number(s))&&Math.abs(Number(s))<=1e9?Number(s):null;
 const get=(e,k,d=null)=>{const a=e.p.find(x=>x[0]===k);return a?num(a[1]):d};
 const standard=e=>get(e,210,0)===0&&get(e,220,0)===0&&get(e,230,1)===1&&get(e,67,0)===0&&get(e,38,0)===0&&get(e,39,0)===0;
 const point=(e,x=10,y=20,z=30)=>{const a=get(e,x),b=get(e,y);return a===null||b===null||get(e,z,0)!==0?null:[a,b]};
 const add=(points,closed,type)=>{if(!points||points.length<2||points.some(p=>!p||!p.every(Number.isFinite))){omit(type);return}pointCount+=points.length;if(pointCount>100000)throw Error('Limite de pontos.');paths.push({points,closed,type,layer})};
 const poly=(verts,closed,type)=>{if(verts.length<(closed?3:2)||verts.some(v=>v.x===null||v.y===null||v.b===null||v.x===undefined||v.y===undefined)){omit(type);return}const p=[[verts[0].x,verts[0].y]];const count=closed?verts.length:verts.length-1;for(let j=0;j<count;j++){const a=verts[j],b=verts[(j+1)%verts.length],dx=b.x-a.x,dy=b.y-a.y,L=Math.hypot(dx,dy);if(!a.b||L===0){p.push([b.x,b.y]);continue}const angle=4*Math.atan(a.b),offset=L*(1-a.b*a.b)/(4*a.b),cx=(a.x+b.x)/2-dy/L*offset,cy=(a.y+b.y)/2+dx/L*offset,r=Math.hypot(a.x-cx,a.y-cy),start=Math.atan2(a.y-cy,a.x-cx),steps=Math.min(128,Math.max(4,Math.ceil(Math.abs(angle)*24)));for(let k=1;k<steps;k++)p.push([cx+r*Math.cos(start+angle*k/steps),cy+r*Math.sin(start+angle*k/steps)]);p.push([b.x,b.y]);if(p.length>100000)throw Error('Limite de pontos.')}add(p,closed,type)};
 try{for(let i=0;i<entities.length;i++){const e=entities[i],t=e.type;layer=e.p.find(x=>x[0]===8)?.[1]||'0';if(layer.length>255){omit(t);continue}if(t==='POLYLINE'){let vs=[],j=i+1;while(j<entities.length&&entities[j].type==='VERTEX'){const v=entities[j++],p=point(v);vs.push({x:p?.[0],y:p?.[1],b:get(v,42,0),flag:get(v,70,0)})}const seq=entities[j]?.type==='SEQEND';i=seq?j:j-1;const flag=get(e,70,0);if(!seq||!standard(e)||flag===null||(flag&~129)!==0||vs.some(v=>v.flag!==0)){omit(t);continue}poly(vs,!!(flag&1),t);continue}
 if(!standard(e)){omit(t);continue}
 if(t==='LWPOLYLINE'){let vs=[],v=null;for(const [k,s] of e.p){if(k===10){v={x:num(s),y:undefined,b:0};vs.push(v)}else if(k===20&&v)v.y=num(s);else if(k===42&&v)v.b=num(s)}const f=get(e,70,0),n=get(e,90);if(f===null||(f&~129)!==0||n!==vs.length){omit(t);continue}poly(vs,!!(f&1),t)}
 else if(t==='LINE')add([point(e),point(e,11,21,31)],false,t);
 else if(t==='CIRCLE'||t==='ARC'){const p=point(e),r=get(e,40),a=t==='CIRCLE'?0:get(e,50),b=t==='CIRCLE'?360:get(e,51);if(!p||r===null||r<=0||a===null||b===null||Math.abs(a)>3600||Math.abs(b)>3600){omit(t);continue}const sweep=t==='CIRCLE'?360:((b-a)%360+360)%360;if(!sweep){omit(t);continue}const steps=Math.max(8,Math.ceil(sweep/3)),ps=Array.from({length:steps+1},(_,i)=>{const v=(a+sweep*i/steps)*Math.PI/180;return [p[0]+r*Math.cos(v),p[1]+r*Math.sin(v)]});add(ps,t==='CIRCLE',t)}
 else omit(t);
 }}catch(e){return fail(e.message)}
 if(!paths.length)return fail('Nenhuma geometria 2D compatível encontrada.');
 const bounds=dxfBounds10006(paths);if(!bounds)return fail('Geometria inválida.');
 const layers=new Map();for(const p of paths){const g=layers.get(p.layer)||{name:p.layer,paths:0,closed:0};g.paths++;g.closed+=Number(p.closed);layers.set(p.layer,g)}
 return {ok:true,paths,skipped,unitCode:unit,mmPerUnit:Object.hasOwn(units,unit)?units[unit]:null,bounds,layers:[...layers.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR')),closed:paths.filter(x=>x.closed).length,pointCount,approximate:true};
}
function dxfBounds10006(paths){
 if(!Array.isArray(paths)||!paths.length)return null;let minX=Infinity,minY=Infinity,maxX=-Infinity,maxY=-Infinity;
 for(const p of paths)for(const [x,y] of p.points){if(!Number.isFinite(x)||!Number.isFinite(y))return null;minX=Math.min(minX,x);minY=Math.min(minY,y);maxX=Math.max(maxX,x);maxY=Math.max(maxY,y)}
 return [minX,minY,maxX,maxY].every(Number.isFinite)?{minX,minY,maxX,maxY,width:maxX-minX,height:maxY-minY}:null
}
function renderDxf9980(host,data){
 host.replaceChildren();const el=(t,s,p)=>{const n=document.createElement(t);n.textContent=s;p.appendChild(n);return n};
 if(!data.ok){el('p',data.reason,host);return}
 el('p',data.paths.length+' traçado(s) · '+data.closed+' fechado(s) · '+data.pointCount+' pontos de prévia.',host);
 const omitted=Object.entries(data.skipped);el('p',omitted.length?'Prévia incompleta: '+omitted.map(([k,n])=>k+' × '+n).join(', ')+'.':'Geometria 2D reconhecida; curvas desenhadas por amostragem.',host);
 const unit=el('select','',el('label','Unidade confirmada na exportação: ',host));for(const [v,t] of [['','Não confirmada'],['1','mm'],['10','cm'],['1000','m'],['25.4','polegada']])el('option',t,unit).value=v;
 const width=el('input','',el('label','Largura útil do tecido (mm): ',host));width.type='number';width.min='1';width.max='10000';const info=el('p','',host);
 let b=data.bounds;const fmt=x=>x.toLocaleString('pt-BR',{maximumFractionDigits:2});
 const update=()=>{const scale=Number(unit.value),w=Number(width.value);info.textContent=unit.value?'Dimensões aproximadas da geometria exibida: '+fmt(b.width*scale)+' × '+fmt(b.height*scale)+' mm.'+(w>0?' Comparação horizontal com largura útil: '+(b.width*scale>w?'excede a largura':'dentro da largura')+'. Não comprova encaixe.':''):'Dimensões sem escala confirmada: '+fmt(b.width)+' × '+fmt(b.height)+' unidades do desenho.'+(data.mmPerUnit?' Cabeçalho sugere '+data.mmPerUnit+' mm/unidade; confirme antes de medir.':' Cabeçalho sem unidade suportada.');};unit.onchange=width.oninput=update;update();
 const layerControl=el('select','',el('label','Camada da geometria: ',host));el('option','Todas as camadas',layerControl).value='';
 const layers=data.layers||[];layers.forEach((l,i)=>{el('option',l.name+' · '+l.paths+' traçado(s) · '+l.closed+' fechado(s)',layerControl).value=String(i+1)});
 const selectionInfo=el('p','',host);
 const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('role','img');svg.setAttribute('aria-label','Prévia geométrica DXF');svg.style.cssText='display:block;width:100%;height:360px;max-height:55dvh;background:#fff;border:1px solid #ccc';host.appendChild(svg);
 const draw=()=>{const layer=layerControl.value?layers[Number(layerControl.value)-1]?.name:null,visible=layer===null?data.paths:data.paths.filter(p=>p.layer===layer);b=dxfBounds10006(visible);svg.replaceChildren();if(!b){info.textContent='Nenhuma geometria visível.';return}const pad=Math.max(b.width,b.height,1)*.04,ww=Math.max(b.width,1),hh=Math.max(b.height,1);
  svg.setAttribute('viewBox',[b.minX-pad,-b.maxY-pad,ww+2*pad,hh+2*pad].join(' '));selectionInfo.textContent=visible.length+' traçado(s) visíveis · '+visible.filter(p=>p.closed).length+' fechado(s). Camadas não identificam automaticamente peças, tamanhos ou sobras.';
  for(const p of visible){const n=document.createElementNS(svg.namespaceURI,'polyline');n.setAttribute('points',p.points.map(([x,y])=>x+','+(-y)).join(' '));n.setAttribute('fill','none');n.setAttribute('stroke',p.closed?'#147d61':'#54606d');n.setAttribute('stroke-width','1');n.setAttribute('vector-effect','non-scaling-stroke');svg.appendChild(n)}update();
 };layerControl.onchange=draw;draw();
 el('p','Não é arquivo de corte, encaixe automático, área útil nem prova de espaço livre. Confira camadas, medidas, margens, sentido do fio e moldes no Audaces.',host);
}
function patternFileName9979(name,hash){if(typeof name!=='string'||!/^[a-f0-9]{64}$/.test(hash))return null;const m=name.match(/^(.*)\.(dxf|pdf|zip)$/i);if(!m)return null;const stem=m[1].normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/[^A-Za-z0-9_-]+/g,'_').replace(/^_+|_+$/g,'').slice(0,90)||'molde';return hash+'__'+stem+'.'+m[2].toLowerCase()}
function mountPatternArchive9979(host,productId,selectionActive=()=>state.historyProduct===String(productId||'')){
 const pid=String(productId||''),actor=()=>{try{return String(typeof cloudUser!=='undefined'?cloudUser?.id||'':'')}catch(_){return ''}},owner=actor();
 const allowed=()=>host.isConnected&&selectionActive()&&!!owner&&actor()===owner&&window.__HLGB_AUTH_READY===true&&typeof canOpenPage==='function'&&canOpenPage('produtos')===true;
 if(!/^[A-Za-z0-9_-]{1,128}$/.test(pid)||!allowed())return;
 const writable=()=>allowed()&&typeof hlgbRecordCanWrite==='function'&&hlgbRecordCanWrite('products')===true;
 const bucket='hlgb-product-patterns',limit=26214400,validName=s=>typeof s==='string'&&/^[a-f0-9]{64}__[A-Za-z0-9_-]{1,90}[.](dxf|pdf|zip)$/.test(s),mime={dxf:'application/octet-stream',pdf:'application/pdf',zip:'application/zip'};
 const el=(tag,t,p)=>{const x=document.createElement(tag);x.textContent=t;p.appendChild(x);return x},panel=el('details','',host);panel.className='panel';el('summary','Moldes e arquivos Audaces do produto',panel);
 el('p','Arquivos originais preservados por conteúdo e vinculados ao produto. Anexe DXF, PDF ou ZIP de até 25 MiB. Para formatos proprietários Audaces, guarde o original em ZIP. DXF ASCII 2D compatível pode ser visualizado; o encaixe automático ainda não é calculado.',panel);
 const input=el('input','',panel);input.type='file';input.accept='.dxf,.pdf,.zip';const save=el('button','Anexar versão',panel),refresh=el('button','Consultar arquivos',panel);save.type=refresh.type='button';const status=el('p','',panel),list=el('div','',panel),preview=el('div','',panel);status.setAttribute('role','status');let busy=false,offset=0;
 const say=t=>{if(allowed())status.textContent=t},path=n=>bucket+'/'+pid+'/'+n;
 const digest=async bytes=>Array.from(new Uint8Array(await window.crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join('');
 async function request(p,opts){if(!allowed()||typeof cloudEnsureFreshSession!=='function')throw Error('session');await cloudEnsureFreshSession(false);if(!allowed()||typeof cloudAccessToken!=='string'||!cloudAccessToken)throw Error('session');return fetch(HLGB_SUPABASE_URL+'/storage/v1/'+p,{...opts,cache:'no-store',headers:{apikey:HLGB_SUPABASE_KEY,Authorization:'Bearer '+cloudAccessToken,...opts.headers}})}
 async function get(n){if(!validName(n))throw Error('name');const r=await request('object/authenticated/'+path(n),{method:'GET'});if(!allowed()||!r.ok)throw Error('read');const bytes=new Uint8Array(await r.arrayBuffer());if(!allowed()||!bytes.length||bytes.length>limit||await digest(bytes)!==n.split('__')[0])throw Error('hash');return bytes}
 async function show(){const r=await request('object/list/'+bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:pid,limit:21,offset,sortBy:{column:'created_at',order:'desc'}})});const rows=await r.json();if(!allowed()||!r.ok||!Array.isArray(rows)||rows.length>21||rows.some(x=>!validName(x.name)))throw Error('list');list.replaceChildren();preview.replaceChildren();for(const x of rows.slice(0,20)){const line=el('div','',list);el('span',x.name.slice(66)+' · SHA-256 '+x.name.slice(0,12)+'… · '+String(x.created_at||'').slice(0,10),line);const b=el('button','Baixar original verificado',line);b.type='button';b.onclick=async()=>{if(busy||!allowed())return;busy=true;controls();try{const bytes=await get(x.name);if(!allowed())return;const url=URL.createObjectURL(new Blob([bytes],{type:'application/octet-stream'})),a=document.createElement('a');a.href=url;a.download=x.name.slice(66);a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);say('Arquivo original conferido por SHA-256.')}catch(_){say('Arquivo não confirmado.')}finally{busy=false;controls()}};if(x.name.endsWith('.dxf')){const inspect=el('button','Visualizar DXF',line);inspect.type='button';inspect.onclick=()=>run(async()=>{const bytes=await get(x.name);if(!allowed())return;const data=inspectDxf9980(new TextDecoder().decode(bytes));renderDxf9980(preview,data);say('Prévia do arquivo verificado: '+x.name.slice(66));});}}if(!rows.length)el('p','Nenhum arquivo nesta página.',list);for(const [t,d,yes] of [['Anteriores',-20,offset>0],['Mais arquivos',20,rows.length>20]])if(yes){const b=el('button',t,list);b.type='button';b.onclick=()=>{if(!busy){offset+=d;run(show)}}}}
 function controls(){save.disabled=busy||!writable();input.disabled=busy||!writable();refresh.disabled=busy||!allowed()}
 async function run(fn){if(busy||!allowed())return;busy=true;controls();try{await fn()}catch(_){say('Operação não confirmada. Confira conexão e permissões.')}finally{busy=false;controls()}}
 refresh.onclick=()=>{offset=0;run(show)};
 save.onclick=()=>run(async()=>{if(!writable())return;const file=input.files?.[0];if(!file||!file.size||file.size>limit)return say('Escolha arquivo DXF, PDF ou ZIP de até 25 MiB.');const bytes=new Uint8Array(await file.arrayBuffer());if(!writable()||bytes.length!==file.size)return;const hash=await digest(bytes),n=patternFileName9979(file.name,hash);if(!n)return say('Formato não aceito.');const ext=n.split('.').pop();if(ext==='pdf'&&String.fromCharCode(...bytes.slice(0,5))!=='%PDF-'||ext==='zip'&&(bytes[0]!==80||bytes[1]!==75))return say('Arquivo não corresponde ao formato declarado.');if(!writable())return;try{await request('object/'+path(n),{method:'POST',headers:{'Content-Type':mime[ext],'x-upsert':'false','cache-control':'0'},body:new Blob([bytes],{type:mime[ext]})})}catch(_){}const check=await get(n);if(!writable()||check.length!==bytes.length)return;say('Versão anexada e confirmada por SHA-256.');input.value='';offset=0;await show()});
 controls();
}
function renderHistory(){
 const host=document.getElementById(PAGES.history+'Host');if(!host)return false;
 // Wait for explicit model selection; do not construct the first product history on opening.
 const permission=historySearchPermissions9652();
 if(!permission.allowed){host.textContent='Acesso ao histórico indisponível.';return false}
 const scope=window.HLGBProductHistory9652?.scopeLegacy;
 if(typeof scope!=='function'){host.textContent='Histórico em atualização. Reabra o programa para carregar a consulta segura.';return false}
 const events=scope(timeline(state.historyProduct),permission);
 const name=one('products',state.historyProduct)?.name||'';
 host.innerHTML='<div class="panel"><h2 style="margin-top:0">📚 Histórico completo de produtos</h2>'+
 '<p class="sub">Eventos reunidos por ID de produto das etapas de pedido, corte, produção, facção, pagamentos e checklists. Valor previsto é separado de valor efetivamente pago.</p>'+
 '<details id="ptr80-legacy"><summary>Consulta anterior (tabela de conferência)</summary>'+productPicker(state.historyProduct,'ptr80-product')+
 '<div class="sub">'+events.length+' evento(s) associados ao produto selecionado. Dados não registrados originalmente não podem ser reconstruídos.</div>'+
 (events.length?'<div style="overflow-x:auto"><table><thead><tr><th>Data</th><th>Etapa</th><th>Pedido</th><th>Detalhes registrados</th></tr></thead><tbody>'+
 events.map(e=>'<tr><td>'+esc(e.date||'-')+'</td><td>'+esc(e.label)+'</td><td>'+esc(e.orderId||'-')+'</td>'+
 '<td>'+detail(e.details)+'</td></tr>').join('')+'</tbody></table></div>':
 '<div class="empty">Não há eventos vinculados a este produto nos registros carregados.</div>')+
 '<p class="sub">Atenção: esta linha do tempo é reconstruída das informações operacionais atuais e dos novos eventos de checklist. Não substitui o histórico de revisões anteriores do banco.</p></details></div>';
 host.querySelector('#ptr80-product')?.addEventListener('change',e=>{state.historyProduct=e.target.value;renderHistory()});
 mountHistorySearch9652(host,{selected:state.historyProduct});
 state.historyRenders++;return {count:events.length,productId:state.historyProduct,name};
}
function orderOptions(pid){
 const orders=arr('orders').filter(o=>Array.isArray(o.grade)&&o.grade.some(g=>sid(g.productId)===sid(pid)));
 return '<option value="">Checklist geral / lote sem pedido</option>'+orders.map(o=>'<option value="'+esc(o.id)+'">Pedido '+esc(o.orderNumber||o.id)+' · '+esc(o.client)+'</option>').join('');
}
function renderChecklist(){
 const host=document.getElementById(PAGES.checklist+'Host');if(!host)return false;
 if(!historySearchPermissions9652().allowed){host.textContent='Acesso ao checklist indisponível.';return false}
 if(!state.checkProduct){host.replaceChildren();mountHistorySearch9652(host,{checklist:true,onSelect:r=>{if(state.working)return;state.checkProduct=sid(r.id);state.checkRound='';renderChecklist()}});return true}
 const rounds=roundsFor(state.checkProduct);
 if(!state.checkRound||!rounds.some(x=>sid(x.id)===sid(state.checkRound)))
  state.checkRound=sid(rounds.at(-1)?.id||'');
 const round=rounds.find(x=>sid(x.id)===sid(state.checkRound)),status=roundState(round);
 const done=STEPS.filter(x=>status[x.id]).length;
 const rows=round?STEPS.map(step=>
  '<label style="display:flex;align-items:flex-start;gap:9px;padding:8px;border-bottom:1px solid #ddd">'+
  '<input type="checkbox" data-ptr80-step="'+step.id+'"'+(status[step.id]?' checked':'')+
  '><span>'+esc(step.label)+'</span></label>').join(''):'<div class="empty">Crie uma rodada para começar o checklist deste modelo.</div>';
 const history=round?.events?.slice(-15).reverse().map(e=>'<div class="sub">'+esc(e.at)+' · '+esc(e.actor)+
  ' · '+esc(e.label)+(e.kind==='step'?' · '+(e.checked?'Marcado':'Desmarcado'):'')+
  (e.quantity!=null?' · '+Number(e.quantity)+' peças':'')+(e.grade?' · Grade: '+esc(e.grade):'')+
  (e.destination?' · Destino: '+esc(e.destination):'')+(e.note?' · '+esc(e.note):'')+'</div>').join('')||'Nenhuma alteração registrada.';
 host.innerHTML='<div class="panel"><h2 style="margin-top:0">✅ Checklist de produtos</h2>'+
 '<p class="sub">Por modelo e por lote ou pedido. Funciona para produção interna, facção, embalagem ou outro destino, com responsável e evento de cada marcação.</p>'+
 '<div id="ptr80-check-search"></div><details><summary>Seleção anterior de modelo</summary>'+productPicker(state.checkProduct,'ptr80-check-product')+'</details>'+
 '<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(180px,1fr));gap:8px;margin:10px 0">'+
 '<div class="field"><label>Rodada / lote</label><select id="ptr80-round"><option value="">Selecione</option>'+
 rounds.map(r=>'<option value="'+esc(r.id)+'"'+(sid(r.id)===state.checkRound?' selected':'')+'>'+esc(r.name)+' ('+esc(r.orderId||'Geral')+')</option>').join('')+'</select></div>'+
 '<div class="field"><label>Responsável por esta alteração</label><input id="ptr80-actor" maxlength="100" value="'+esc(state.actor)+'" placeholder="Nome de quem conferiu"></div>'+
 '</div><details class="panel" style="padding:10px;margin:10px 0"><summary><b>+ Criar checklist para novo lote</b></summary>'+
 '<div class="grid"><div class="field"><label>Nome do lote</label><input id="ptr80-new-name" maxlength="140" placeholder="Ex.: Pedido de 500 peças"></div>'+
 '<div class="field"><label>Associar a um pedido (opcional)</label><select id="ptr80-new-order">'+orderOptions(state.checkProduct)+'</select></div></div>'+
 '<button id="ptr80-new" type="button" class="secondary">☁️ Criar rodada na nuvem</button></details>'+
 (round?'<h3>'+esc(round.name)+' · '+done+'/'+STEPS.length+' etapas concluídas</h3>':'')+
 '<div id="ptr80-steps">'+rows+'</div>'+
 (round?'<details class="panel" id="ptr81-work" style="padding:12px;margin:12px 0"><summary><b>🧵 Registrar responsável e quantidade executada</b></summary>'+
 '<p class="sub">Registra a execução real no histórico deste lote; não lança pagamentos nem altera a grade, o estoque ou o status da produção.</p>'+
 '<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(165px,1fr));gap:8px">'+
 '<div class="field"><label>Etapa executada</label><select id="ptr81-stage">'+WORK_STAGES.map(x=>'<option value="'+x.id+'">'+esc(x.label)+'</option>').join('')+'</select></div>'+
 '<div class="field"><label>Quantidade feita (peças)</label><input type="number" min="1" step="1" id="ptr81-quantity" placeholder="Ex.: 600"></div>'+
 '<div class="field"><label>Grade realizada</label><input id="ptr81-grade" maxlength="1200" placeholder="Ex.: Preto P 200 · M 400"></div>'+
 '<div class="field"><label>Destinado / entregue a</label><input id="ptr81-destination" maxlength="140" placeholder="Ex.: Roseli ou estoque interno"></div></div>'+
 '<div class="field"><label>Observações da execução</label><input id="ptr81-note" maxlength="500" placeholder="Ex.: corte conferido no setor"></div>'+
 '<button id="ptr81-save" type="button" class="secondary">☁️ Registrar execução com responsável</button></details>':'')+
 '<div class="field"><label>Observação da alteração (opcional)</label><input id="ptr80-note" maxlength="500" placeholder="Ex.: 30 peças conferidas novamente"></div>'+
 '<div id="ptr80-feedback" class="sub" role="status"></div>'+
 '<details style="margin-top:10px"><summary><b>📚 Histórico de alterações deste checklist</b></summary>'+history+'</details></div>';
 const searchHost=host.querySelector('#ptr80-check-search');if(searchHost)mountHistorySearch9652(searchHost,{checklist:true,selected:state.checkProduct,onSelect:r=>{if(state.working)return;state.checkProduct=sid(r.id);state.checkRound='';renderChecklist()}});
 const get=id=>host.querySelector('#'+id)?.value||'';
 const feedback=host.querySelector('#ptr80-feedback');
 host.querySelector('#ptr80-actor')?.addEventListener('input',e=>{state.actor=e.target.value});
 host.querySelector('#ptr80-check-product')?.addEventListener('change',e=>{state.checkProduct=e.target.value;state.checkRound='';renderChecklist()});
 host.querySelector('#ptr80-round')?.addEventListener('change',e=>{state.checkRound=e.target.value;renderChecklist()});
 host.querySelector('#ptr80-new')?.addEventListener('click',async e=>{
  e.target.disabled=true;if(feedback)feedback.textContent='Criando rodada na nuvem…';
  try{state.actor=get('ptr80-actor');const result=await createRound(state.checkProduct,{name:get('ptr80-new-name'),orderId:get('ptr80-new-order'),actor:state.actor});
   state.checkRound=sid(result.event.id);renderChecklist()}
  catch(err){if(feedback)feedback.textContent='⚠ '+sid(err?.message||err);e.target.disabled=false}
 });
 host.querySelector('#ptr81-save')?.addEventListener('click',async e=>{
  e.target.disabled=true;if(feedback)feedback.textContent='Registrando a execução no servidor…';
  try{
   state.actor=get('ptr80-actor');
   await addWorkEvent(state.checkProduct,state.checkRound,{
    actor:state.actor,stage:get('ptr81-stage'),quantity:get('ptr81-quantity'),
    grade:get('ptr81-grade'),destination:get('ptr81-destination'),note:get('ptr81-note')});
   renderChecklist();
  }catch(err){if(feedback)feedback.textContent='⚠ '+sid(err?.message||err);e.target.disabled=false}
 });
 host.querySelectorAll('[data-ptr80-step]').forEach(input=>input.addEventListener('change',async e=>{
  const checked=e.target.checked;e.target.disabled=true;if(feedback)feedback.textContent='Confirmando etapa no servidor…';
  try{state.actor=get('ptr80-actor');await toggleStep(state.checkProduct,state.checkRound,e.target.dataset.ptr80Step,checked,
    {actor:state.actor,note:get('ptr80-note')});renderChecklist()}
  catch(err){e.target.checked=!checked;e.target.disabled=false;if(feedback)feedback.textContent='⚠ '+sid(err?.message||err)}
 }));
 state.checkRenders++;return {count:rounds.length,roundId:state.checkRound,done};
}
function activate(page,button){
 document.querySelectorAll('#appShell .page').forEach(x=>x.classList.remove('active'));
 const section=document.getElementById(PAGES[page]);if(!section)return false;
 section.classList.add('active');
 document.querySelectorAll('#nav button').forEach(x=>x.classList.remove('active'));
 button?.classList.add('active');
 try{window.openParentNavGroup?.(button)}catch(_){}
 if(page==='history')renderHistory();else renderChecklist();return true;
}
function install(){
 const main=document.querySelector('#appShell main')||document.querySelector('main'),nav=document.getElementById('nav');
 if(!main||!nav)return false;
 for(const [kind,label] of [['history','Histórico de produtos'],['checklist','Checklist de produtos']]){
  if(!document.getElementById(PAGES[kind])){
   const section=document.createElement('section');section.className='page';section.id=PAGES[kind];
   section.innerHTML='<h1>'+label+'</h1><div id="'+PAGES[kind]+'Host"></div>';main.appendChild(section);
  }
 }
 if(!document.getElementById('productTraceNav9580')){
  const group=document.createElement('div');group.className='nav-group';group.id='productTraceNav9580';
  group.innerHTML='<button type="button" class="nav-group-title" onclick="toggleNavGroup(this)">📦 <span>Rastreamento de produtos</span><b>⌄</b></button>'+
   '<div class="nav-submenu"><button id="ptr80-historyNav">📚 Histórico de produtos</button>'+
   '<button id="ptr80-checkNav">✅ Checklist de produtos</button></div>';
  const system=[...nav.querySelectorAll('.nav-group')].find(x=>/sistema/i.test(x.querySelector('.nav-group-title')?.textContent||''));
  if(system)nav.insertBefore(group,system);else nav.appendChild(group);
  group.querySelector('#ptr80-historyNav').addEventListener('click',e=>activate('history',e.currentTarget));
  group.querySelector('#ptr80-checkNav').addEventListener('click',e=>activate('checklist',e.currentTarget));
 }
 return true;
}
window.hlgbProductTraceability9580={version:V,inspectDxf9980,dxfBounds10006,STEPS,WORK_STAGES,timeline,roundState,roundsFor,createRound,toggleStep,addWorkEvent,
 remoteProduct,renderHistory,renderChecklist,install,status:()=>({...state})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
[500,1600,3300].forEach(ms=>setTimeout(install,ms));
function clearHistory9657(){document.getElementById(PAGES.history+'Host')?.replaceChildren();document.getElementById(PAGES.checklist+'Host')?.replaceChildren();state.historyProduct='';state.checkProduct='';state.checkRound='';state.actor=''}
window.addEventListener?.('hlgb:logout',clearHistory9657);
window.addEventListener?.('hlgb:authenticated',()=>{clearHistory9657();setTimeout(()=>{install();if(document.getElementById(PAGES.history)?.classList.contains('active'))renderHistory()},500)});
console.info('[HLGB] v'+V+' timeline de produção e checklist universal com eventos imutáveis');
})();