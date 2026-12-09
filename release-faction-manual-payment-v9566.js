/* HLGB v95.66 — Pagamento avulso de facções, busca real, preço da ficha,
   travetada e comprovante PDF. Plugin isolado; não altera registros existentes. */
(function(){
'use strict';
if(window.hlgbFactionManual9566)return;
const V='95.66',MAX_PDF=750*1024,STATUS={idle:'idle',saving:'saving'};
const state={status:STATUS.idle,lastError:'',lastResult:null,opened:0},sid=x=>String(x??'');
const norm=x=>sid(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim().replace(/\s+/g,' ');
const esc=x=>sid(x).replace(/[&<>"']/g,k=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[k]));
const number=x=>Number(sid(x).replace(',','.')),money=n=>(Number(n)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const stamp=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const dbRef=()=>{try{return typeof db!=='undefined'&&db?db:window.db||{}}catch(_){return window.db||{}}};
const arr=name=>Array.isArray(dbRef()[name])?dbRef()[name]:[];
const makeId=prefix=>prefix+'-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
let draft=null;
function factionDirectory(){
 const map=new Map(),add=(name,id,source,role='faccao')=>{
  const text=sid(name).trim(),key=norm(text);
  if(!text||!key)return;
  const existing=map.get(key);
  if(!existing||source==='Cadastro')map.set(key,{name:text,id:sid(id||''),source,role});
 };
 arr('factionMasters').filter(x=>x?.active!==false).forEach(f=>add(f.name,f.id,'Cadastro',sid(f.factionRoleV9577||'faccao')));
 arr('factions').forEach(f=>add(f.name||f.factionName,f.factionMasterId||'','Produção'));
 arr('factionPayments').forEach(f=>add(f.factionName,'','Histórico'));
 return [...map.values()].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
function productDirectory(){
 return arr('products').filter(p=>p&&p.id!=null&&p.active!==false)
  .slice().sort((a,b)=>sid(a.name||'').localeCompare(sid(b.name||''),'pt-BR'));
}
// v95.92 — a ficha do modelo guarda travetadas POR PEÇA; tarifa por ponto.
function pointsPerPieceV9592(p){const n=Number(p?.travetadas);return Number.isInteger(n)&&n>=0&&n<=100? n:0}
function travetaUnitV9592(master){
 const rate=window.hlgbFactionRates9577?.traveta?.(master);
 return rate==null||!Number.isFinite(Number(rate))||Number(rate)<0?null:Number(rate);
}
function autoTravetaV9592(p,master){
 const points=pointsPerPieceV9592(p),rate=travetaUnitV9592(master);
 return {points,rate,perPiece:points>0&&rate!=null?Math.round(points*rate*100)/100:null,
  applies:master?.doesTraveta===false,known:typeof master?.doesTraveta==='boolean'};
}
async function saveTravetaPointsV9592(p,points){
 if(!p||!p.id)throw Error('Selecione um modelo cadastrado para gravar as travetadas na ficha técnica.');
 if(!Number.isInteger(points)||points<=0||points>100)throw Error('Informe de 1 a 100 travetadas por peça.');
 await assertRecordNotPending('products',p.id);
 const current=await remoteRecord('products',p.id);
 if(!current||sid(current.id)!==sid(p.id))throw Error('Modelo não encontrado na nuvem. Ficha não alterada.');
 if(sid(current.updatedAt||'')!==sid(p.updatedAt||'')||pointsPerPieceV9592(current)!==pointsPerPieceV9592(p))
  throw Error('A ficha técnica mudou em outro computador. Atualize antes de mudar travetadas.');
 if(pointsPerPieceV9592(current)===points)return {changed:false,points};
 const next={...current,travetadas:points,updatedAt:new Date().toISOString(),
  travetaPointsUpdatedV9592:true};
 await saveRecord('products',next);
 const check=await remoteRecord('products',p.id);
 if(!check||pointsPerPieceV9592(check)!==points||sid(check.updatedAt)!==sid(next.updatedAt))
  throw Error('A ficha foi enviada, mas não confirmada na nuvem. Não repita antes de conferir.');
 return {changed:true,points};
}
async function syncPointsFromPaymentV9592(lines){
 const changes=new Map();
 for(const line of lines){
  if(line.kind!=='travetada'||!line.productId||!line.updateProductPointsV9592)continue;
  const p=productDirectory().find(x=>sid(x.id)===sid(line.productId));
  if(!p)throw Error('Modelo não encontrado ao salvar travetadas na ficha técnica.');
  const points=Number(line.pointsPerPieceV9592);
  if(changes.has(sid(p.id))&&changes.get(sid(p.id))!==points)
   throw Error('O mesmo modelo recebeu quantidades diferentes de travetadas no mesmo pagamento.');
  changes.set(sid(p.id),points);
 }
 for(const [id,points] of changes){
  const p=productDirectory().find(x=>sid(x.id)===id);
  await saveTravetaPointsV9592(p,points);
 }
 return changes.size;
}

function productPrice(p){
 const n=Number(p?.factionCost);
 return Number.isFinite(n)&&n>0?+n.toFixed(2):null;
}
function searchRows(items,q,formatter,limit=35){
 const terms=norm(q).split(' ').filter(Boolean);
 return items.filter(x=>terms.every(t=>norm(formatter(x)).includes(t))).slice(0,limit);
}
function searchFactions(q,mode='faccao'){
 const role=mode==='embalagem'?'embaladeira':mode==='travetada'?'travetador':'faccao';
 return searchRows(factionDirectory().filter(x=>x.role===role),q,x=>x.name,60);
}
function searchProducts(q){return searchRows(productDirectory(),q,x=>[x.name,x.code,x.sku,x.category,x.reference].join(' '),50)}
function grandTotal(lines){return +(lines.reduce((s,r)=>s+(r.value!=null?r.value:r.quantity*r.unitPrice),0)).toFixed(2)}
function validDate(text){const s=sid(text);if(!/^\d{4}-\d{2}-\d{2}$/.test(s))return false;const d=new Date(s+'T12:00:00');return !Number.isNaN(d.getTime())&&d.getFullYear()===+s.slice(0,4)&&d.getMonth()===+s.slice(5,7)-1&&d.getDate()===+s.slice(8,10)}
function validate(input){
 const mode=sid(input.serviceMode||'faccao'),choices=factionDirectory(),f=choices.find(x=>norm(x.name)===norm(input.factionName));
 if(!['faccao','embalagem','travetada'].includes(mode))throw Error('Atividade inválida.');
 if(!f)throw Error('Selecione uma pessoa cadastrada em Cadastros → Facções.');
 if(mode==='embalagem'&&f.role!=='embaladeira')throw Error('Selecione uma embaladeira cadastrada, não uma facção de costura.');
 if(mode==='travetada'&&f.role!=='travetador')throw Error('Selecione uma pessoa cadastrada com atividade principal Travetada.');
 if(mode==='faccao'&&f.role!=='faccao')throw Error('Escolha uma facção de costura; para embaladeira ou travetador use a atividade correspondente.');
 if(!validDate(input.date))throw Error('Informe uma data válida.');
 if(!['Pago','Pendente'].includes(input.status))throw Error('Selecione o status.');
 if(!Array.isArray(input.lines)||(!input.lines.length&&!input.allowEmptyV9590))throw Error('Adicione pelo menos um produto ou serviço.');
 const details=input.lines.map((x,i)=>{
  const qty=number(x.quantity),unit=number(x.unitPrice),kind=sid(x.kind||'product'),discount=number(x.travetaDiscountUnit||0);
  if(!Number.isInteger(qty)||qty<=0||qty>1000000)throw Error('Quantidade inválida na linha '+(i+1)+'.');
  if(!Number.isFinite(unit)||unit<=0||unit>1000000)throw Error('Informe valor unitário maior que zero na linha '+(i+1)+'.');
  if(!Number.isFinite(discount)||discount<0||discount>unit)throw Error('Desconto da travetada não pode ultrapassar o valor da peça na linha '+(i+1)+'.');
  const p=productDirectory().find(p=>sid(p.id)===sid(x.productId));
  const manual=!!x.unregistered,manualName=sid(x.manualProductName).trim(),
   manualCategory=sid(x.manualProductCategory||'outros');
  if(kind==='product'&&!p&&(!manual||manualName.length<2))
   throw Error('Escolha um produto cadastrado ou marque Modelo não cadastrado e informe o nome da peça na linha '+(i+1)+'.');
  if(kind==='embalagem'&&!p&&(!manual||manualName.length<2))throw Error('Para embalagem de produto não cadastrado, marque “Modelo não cadastrado” e informe o nome do modelo na linha '+(i+1)+'.');
  if(manual&&kind==='embalagem'&&!['camisola','doll','calcinha','outros'].includes(manualCategory))
   throw Error('Selecione uma categoria válida para o modelo avulso na linha '+(i+1)+'.');
  if(kind==='embalagem'&&mode!=='embalagem')throw Error('Embalagem só pode ser paga para uma embaladeira.');
  if(mode==='embalagem'&&kind!=='embalagem')throw Error('Na atividade Embalagem, inclua apenas linhas de embalagem.');
  if(mode==='travetada'&&kind!=='travetada')throw Error('Na atividade Travetada, inclua apenas serviços de travetada.');
  if(mode==='travetada'&&discount!==0)throw Error('O pagamento exclusivo de travetada não deve ter desconto de travetada.');
  if(!['product','travetada','service','embalagem'].includes(kind))throw Error('Tipo de serviço inválido.');
  const points=kind==='travetada'?number(x.pointsPerPieceV9592??(p?pointsPerPieceV9592(p):1)):0;
  if(kind==='travetada'&&(!Number.isInteger(points)||points<=0||points>100))
   throw Error('Informe quantas travetadas existem por peça na linha '+(i+1)+'.');
  const updateProductPointsV9592=kind==='travetada'&&!!p&&points!==pointsPerPieceV9592(p);
  if(kind==='travetada'&&updateProductPointsV9592&&!x.confirmProductPointsV9592)
   throw Error('Confirme a atualização das travetadas na ficha técnica do modelo '+sid(p.name)+'.');
  const realPerPiece=kind==='travetada'?Math.round(points*unit*100)/100:unit;
  const maxDiscount=kind==='travetada'?0:realPerPiece;
  if(discount>maxDiscount)throw Error('Desconto superior ao valor da peça.');
  const displayName=p?.name||(manual?manualName:'');
  const description=kind==='product'?sid(p?.name||manualName):kind==='embalagem'?'Embalagem — '+displayName:
   kind==='travetada'?'Travetada'+(displayName?' — '+displayName:''):sid(x.description).trim();
  if(!description)throw Error('Descreva o serviço na linha '+(i+1)+'.');
  return {id:sid(x.id),kind,productId:p?.id??null,productName:displayName.slice(0,180),
    manualProductName:manual&&!p?manualName.slice(0,180):'',
    manualProductCategory:manual&&!p?manualCategory:'',
    description:description.slice(0,220),quantity:qty,unitPrice:+unit.toFixed(2),
    pointsPerPieceV9592:points,updateProductPointsV9592,confirmProductPointsV9592:!!x.confirmProductPointsV9592,
    grossValue:+(qty*realPerPiece).toFixed(2),travetaDiscountUnit:+discount.toFixed(2),
    travetaDiscountTotal:+(qty*discount).toFixed(2),value:+(qty*(realPerPiece-discount)).toFixed(2),
    note:sid(x.note).slice(0,700),priceOrigin:sid(x.priceOrigin)};
 });
 return {factionName:f.name,factionMasterId:f.id||null,serviceMode:mode,date:input.date,status:input.status,
  method:sid(input.method).trim().slice(0,120),note:sid(input.note).trim().slice(0,1500),
  lines:details,total:grandTotal(details)};
}
function pdfIsValid(file,bytes){
 const b=new Uint8Array(bytes);
 return file&&file.size>0&&file.size<=MAX_PDF&&b.length>=5&&b[0]===37&&b[1]===80&&b[2]===68&&b[3]===70&&b[4]===45;
}
function bytesToBase64(bytes){
 let text='';const a=new Uint8Array(bytes);
 for(let i=0;i<a.length;i+=16384)text+=String.fromCharCode.apply(null,a.subarray(i,i+16384));
 return btoa(text);
}
async function readReceipt(file){
 if(!file)return null;
 if(file.size>MAX_PDF)throw Error('O PDF deve ter no máximo 750 KB para não comprometer a sincronização do HLGB.');
 const buffer=await file.arrayBuffer();
 if(!pdfIsValid(file,buffer))throw Error('Selecione um PDF válido (o arquivo precisa começar com %PDF-).');
 return {name:sid(file.name||'comprovante.pdf').replace(/[\\/]/g,'_').slice(0,150),
  mime:'application/pdf',size:file.size,base64:bytesToBase64(buffer),addedAt:new Date().toISOString()};
}
function pdfDownload(receipt){
 if(!receipt?.base64)throw Error('Comprovante indisponível neste registro.');
 const binary=atob(receipt.base64),bytes=new Uint8Array(binary.length);
 for(let i=0;i<binary.length;i++)bytes[i]=binary.charCodeAt(i);
 const blob=new Blob([bytes],{type:'application/pdf'}),url=URL.createObjectURL(blob),a=document.createElement('a');
 a.href=url;a.download=receipt.name||'comprovante.pdf';a.style.display='none';document.body.appendChild(a);a.click();a.remove();
 setTimeout(()=>URL.revokeObjectURL(url),15000);
}
async function pendingPaymentIdentities(){
 const guard=window.hlgbWalIdbGuard9536;
 if(!guard?.probe||!guard?.ids)throw Error('Proteção de sincronização IndexedDB indisponível. Nenhum dado será substituído.');
 if(guard?.probe){
  try{await guard.probe()}catch(e){throw Error('Não foi possível conferir a fila local: '+sid(e.message||e))}
  if(guard.status?.()?.readFailed)throw Error('A fila local não pôde ser lida. Salvar bloqueado para proteger os dados.');
 }
 const identities=new Set();
 try{
  for(const x of guard?.ids?.()||[])identities.add(sid(x));
  for(const x of window.hlgbRecordPendingIdentitySet9535?.()||[])identities.add(sid(x));
 }catch(e){throw Error('Erro ao consultar pendências: '+sid(e.message||e))}
 return identities;
}
const pendingIdentity=(ids,module,id)=>ids.has(module+'::'+sid(id))||ids.has(module+'|'+sid(id));
async function assertRecordNotPending(module,id){
 const ids=await pendingPaymentIdentities();
 if(pendingIdentity(ids,module,id))throw Error('Este pagamento ainda possui alteração local pendente. Não reenvie até sincronizar. Use Conferir sincronização deste acerto.');
}
async function paymentSyncAuthority(){
 const existing=window.hlgbWalSingleAuthority9339;
 if(typeof existing?.pruneConfirmedFor==='function')return existing;
 if(typeof window.hlgbPaymentWalCheck?.pruneConfirmedFor==='function')return window.hlgbPaymentWalCheck;
 await new Promise((resolve,reject)=>{
  const script=document.createElement('script');
  script.dataset.hlgbPaymentCheck='1';
  script.src='./release-wal-single-authority-v9339.js?paymentCheck=1';
  script.onload=()=>{script.remove();resolve()};
  script.onerror=()=>{script.remove();reject(Error('Falha ao carregar a conferência. Confira a conexão e tente novamente.'))};
  document.head.appendChild(script);
 });
 return window.hlgbPaymentWalCheck;
}
async function checkPaymentSync(groupId){
 if(window.__HLGB_AUTH_READY!==true)throw Error('Sessão não autenticada.');
 if(state.status===STATUS.saving)throw Error('Existe uma operação de pagamento em andamento.');
 state.status=STATUS.saving;
 try{
  const rows=assertGroup(groupId),targets=[...rows.map(r=>({module:'factionPayments',id:sid(r.id),label:sid(r.description||'Serviço')})),{module:'hubFinanceEntries',id:sid(hubId(groupId)),label:'Saída no Hub Financeiro'}];
  const before=await pendingPaymentIdentities(),blocked=targets.filter(t=>pendingIdentity(before,t.module,t.id));
  let checked={removed:0};
  if(blocked.length){const authority=await paymentSyncAuthority();if(typeof authority?.pruneConfirmedFor!=='function')throw Error('Conferência específica indisponível. Nenhuma alteração foi removida.');checked=await authority.pruneConfirmedFor(blocked.map(({module,id})=>({module,id})));}
  const after=await pendingPaymentIdentities(),remaining=targets.filter(t=>pendingIdentity(after,t.module,t.id));
  return {state:remaining.length?'pending':'clear',before:blocked.length,removed:checked.removed||0,remaining:remaining.map(t=>t.label),skipped:!!checked.skipped};
 }finally{state.status=STATUS.idle}
}
async function saveRecord(module,record){
 if(!record?.id)throw Error('Lançamento sem ID.');
 const before=arr(module).find(x=>sid(x?.id)===sid(record.id));
 if(before&&module==='factionPayments'&&before.manualGroupId!==record.manualGroupId)
  throw Error('Existe outro registro com a mesma identificação. Gravação bloqueada.');
 await assertRecordNotPending(module,record.id);
 const save=window.hlgbRecordSaveWithRetry;
 if(typeof save!=='function')throw Error('Gravação confirmada na nuvem indisponível.');
 if(typeof window.cloudEnsureFreshSession==='function')await window.cloudEnsureFreshSession(false);
 const out=await save(module,sid(record.id),JSON.parse(JSON.stringify(record)),false);
 if(!out||out.applied!==true)throw Error(out?.reason||'A nuvem não confirmou a gravação.');
 const next=out.data||record,database=dbRef();if(!Array.isArray(database[module]))database[module]=[];
 const collection=database[module],i=collection.findIndex(x=>sid(x?.id)===sid(record.id));
 if(i>=0)collection[i]=next;else collection.push(next);
 try{window.localSaveOnly?.()}catch(_){}
 return next;
}
function hubId(groupId){
 let n=0;for(const ch of sid(groupId))n=(n*31+ch.charCodeAt(0))%9999999999999;
 return 300000000000000+n;
}
// Explicit manual delivery evidence, distinct from the scheduled payment date.
function deliveryWeek9875(day){if(!validDate(day))return '';const t=Date.parse(day+'T00:00:00Z'),m=t-((new Date(t).getUTCDay()+6)%7)*86400000;return new Date(m).toISOString().slice(0,10)}
function deliveryMetadata9875(parsed,input,stored=[]){
 const old=stored.filter(x=>!isCanceledV9590(x)),links=old.map(x=>[sid(x.manualDeliveryDateV9875),sid(x.manualDeliveryOwnerV9875)]);
 const linked=links.some(x=>x[0]||x[1]),context=draft?.deliveryScope9875;
 if(!linked&&!context)return {};
 if(linked&&(links.some(x=>!x[0]||!x[1]||x[0]!==links[0][0]||x[1]!==links[0][1])||links[0][1]!==sid(parsed.factionMasterId)))throw Error('Origem de entrega avulsa divergente. Confira o cadastro original.');
 const date=sid(input.manualDeliveryDateV9875),owner=sid(parsed.factionMasterId),week=deliveryWeek9875(date);
 if(!week||date>stamp()||input.manualDeliveryConfirmedV9875!==true||!owner||parsed.status!=='Pendente'||parsed.serviceMode!=='faccao')throw Error('Informe a data real da entrega de todas as peças avulsas e confirme que foram recebidas.');
 if(context&&(owner!==context.masterId||week!==context.weekStart)||linked&&date!==links[0][0])throw Error('A entrega precisa pertencer à pessoa e à semana selecionadas. Para outra data, crie um novo avulso.');
 return {manualDeliveryDateV9875:date,manualDeliveryOwnerV9875:owner};
}
async function persistDraft(input,receipt){
 if(state.status===STATUS.saving)throw Error('Salvamento em andamento.');
 state.status=STATUS.saving;state.lastError='';state.lastResult=null;
 let saved=0;
 try{
  const parsed=validate(input),date=parsed.date,paid=parsed.status==='Pago',
   id=draft?.groupId||makeId('faction-manual'),ts=new Date().toISOString();
  if(paid&&(!parsed.method||date>stamp()))throw Error('Informe forma e data real do pagamento.');
  const deliveryMeta=deliveryMetadata9875(parsed,input,groupRows(id));
  const priorAdjustments=directAdjustmentsV9591(groupRows(id));
  const inputAdjustments=validateDirectInputV9591(input.directAdjustmentsV9591||[],[]);
  for(const entry of inputAdjustments){
   const old=priorAdjustments.find(x=>sid(x.id)===sid(entry.id));
   if(old&&(old.kind!==entry.kind||cents(old.amount)!==cents(entry.amount)||sid(old.reason)!==sid(entry.reason)))
    throw Error('Ajuste já salvo com outros dados. Reabra o lançamento.');
  }
  const adjustments=[...priorAdjustments,...inputAdjustments.filter(x=>!priorAdjustments.some(y=>sid(y.id)===sid(x.id)))];
  const net=validateNetV9591((cents(parsed.total)+sumDirectCentsV9591(adjustments))/100);
  const allocations=paid?paidAllocationsV9590(parsed.lines,net):[];
  if(!draft)draft={groupId:id,createdAt:ts,receipt:null};
  if(receipt)draft.receipt=receipt;
  if(!parsed.lines.every(x=>x.id))throw Error('Uma linha perdeu sua identificação. Reabra o formulário antes de salvar.');
  await syncPointsFromPaymentV9592(parsed.lines);
  for(let i=0;i<parsed.lines.length;i++){
   const row=parsed.lines[i],existing=arr('factionPayments').find(x=>sid(x.id)===sid(row.id));
   const obj={...existing,...deliveryMeta,id:row.id,source:'faction_manual_payment_v1',manual:true,
    manualGroupId:id,manualKindV9566:row.kind,serviceModeV9577:parsed.serviceMode,factionMasterId:parsed.factionMasterId,
    status:parsed.status,factionName:parsed.factionName,productId:row.productId,
    description:row.description,manualProductNameV9589:row.manualProductName,manualProductCategoryV9589:row.manualProductCategory,
    travetaPointsPerPieceV9592:row.kind==='travetada'?row.pointsPerPieceV9592:null,
    quantity:row.quantity,unitPrice:row.unitPrice,
    value:row.value,grossValueV9577:row.grossValue,travetaDiscountUnitV9577:row.travetaDiscountUnit,
    travetaDiscountTotalV9577:row.travetaDiscountTotal,paidAmount:paid?allocations[i]:0,paymentDate:paid?date:'',
    scheduledPaymentDate:date,paymentMethod:parsed.method,
    paymentHistory:existing?.paymentHistory||[],discountAmount:row.travetaDiscountTotal,
    observation:(row.note||parsed.note||'Pagamento avulso de facção'),manualLineNoteV9566:row.note,
    priceOriginV9566:row.priceOrigin,updatedAt:ts,createdAt:existing?.createdAt||draft.createdAt};
   if(i===0){obj.manualDirectAdjustmentsV9591=adjustments;if(draft.receipt)obj.receiptPdfV9566=draft.receipt}
   else if(existing?.receiptPdfV9566)obj.receiptPdfV9566=existing.receiptPdfV9566;
   const ack=await saveRecord('factionPayments',obj);if(deliveryMeta.manualDeliveryDateV9875)await confirmEditReadbackV95101(obj,ack);saved++;
  }
  // One financial entry for a paid group, with a stable ID across retries.
  if(paid&&date>='2026-10-05'){
   const hub={id:hubId(id),flow:'Saída',
    description:'Pagamento avulso de facção — '+parsed.factionName,
    value:net,date,category:'Facções',subcategory:'Pagamento avulso',
    person:parsed.factionName,status:'Realizado',acceptedMethods:parsed.method?[parsed.method]:[],
    paymentMethod:parsed.method,realizedAt:date,
    note:((parsed.note?parsed.note+' · ':'')+parsed.lines.map(x=>x.description+' '+x.quantity+'x').join(', ')+
     (adjustments.length?' · AJUSTES: '+adjustments.map(x=>(x.kind==='abater'?'-':'+')+
      money(x.amount)+' ('+x.reason+')').join('; '):'')).slice(0,1500),
    sourceType:'faction_manual_payment',sourceId:id,createdAt:draft.createdAt,updatedAt:ts};
   const previous=arr('hubFinanceEntries').find(x=>sid(x?.id)===sid(hub.id));
   if(previous&&sid(previous.sourceId)!==id)throw Error('Conflito de identificação do financeiro; registro anterior preservado.');
   await saveRecord('hubFinanceEntries',hub);
  }
  state.lastResult={groupId:id,total:net,lines:saved,paid,receipt:!!draft.receipt,adjustments:adjustments.length};
  return state.lastResult;
 }catch(e){state.lastError=(saved?'Foram confirmadas '+saved+' linha(s). Reabra o salvamento neste formulário para concluir sem duplicar. ':'')+sid(e?.message||e);throw Error(state.lastError)}
 finally{state.status=STATUS.idle}
}

/* v95.88 — administração de pagamentos avulsos já registrados.
 * As linhas e seus IDs são preservados. Na baixa, primeiro confirma o Hub
 * Financeiro (ID determinístico), depois cada linha, com readback remoto.
 * Nenhuma ação é disparada pela renderização ou por mudanças de filtros. */
async function remoteRecord(module,id){
 if(window.__HLGB_AUTH_READY!==true)throw Error('É necessário estar autenticado para conferir o pagamento na nuvem.');
 if(typeof window.cloudRequest!=='function')throw Error('Consulta autenticada da nuvem indisponível. Nenhuma alteração foi realizada.');
 const path='hlgb_records?select=entity_id,data,deleted_at&module=eq.'+encodeURIComponent(module)+'&entity_id=eq.'+encodeURIComponent(sid(id))+'&limit=1';
 const rows=await window.cloudRequest(path,{method:'GET'});
 if(!Array.isArray(rows))throw Error('A nuvem não confirmou o registro '+module+'.');
 return rows[0]&&!rows[0].deleted_at?rows[0].data||null:null;
}
const cents=v=>Math.round((Number(v)||0)*100);
function groupRows(groupId){
 return arr('factionPayments').filter(x=>x?.manual===true&&sid(x.manualGroupId)===sid(groupId));
}
function isCanceledV9590(row){return !!row?.manualCanceledV9590||norm(row?.status)==='cancelado'}
function activeGroupRowsV9590(rows){return rows.filter(x=>!isCanceledV9590(x))}
function groupState(rows){
 const active=activeGroupRowsV9590(rows),statuses=new Set(active.map(x=>norm(x.status)));
 if(rows.length&&!active.length)return 'Cancelado';
 return active.length&&statuses.size===1&&statuses.has('pago')?'Pago':
  active.length&&statuses.size===1&&statuses.has('pendente')?'Pendente':'Revisar';
}
function assertGroup(groupId){
 const rows=groupRows(groupId);
 if(!groupId||!rows.length)throw Error('Lançamento avulso não encontrado neste computador. Atualize a tela sem limpar dados.');
 if(new Set(rows.map(x=>sid(x.id))).size!==rows.length)throw Error('Lançamento com linhas duplicadas. Revisão necessária.');
 if(rows.some(x=>!x.id||!x.manual||sid(x.manualGroupId)!==sid(groupId)))throw Error('Grupo inconsistente. Alteração bloqueada.');
 return rows;
}
function remotelySame(local,remote){
 return !!remote&&sid(remote.id)===sid(local.id)&&
  sid(remote.manualGroupId)===sid(local.manualGroupId)&&norm(remote.status)===norm(local.status)&&
  cents(remote.value)===cents(local.value)&&cents(remote.paidAmount)===cents(local.paidAmount)&&
  sid(remote.paymentDate)===sid(local.paymentDate)&&sid(remote.updatedAt)===sid(local.updatedAt)&&
  Number(remote.quantity)===Number(local.quantity)&&sid(remote.manualDeliveryDateV9875)===sid(local.manualDeliveryDateV9875)&&sid(remote.manualDeliveryOwnerV9875)===sid(local.manualDeliveryOwnerV9875);
}
/* v95.101 — prova de salvamento do acerto. O ACK da escrita NÃO é a prova
 * da releitura. Evita reescrever linhas iguais e evita falsos alarmes por
 * updatedAt normalizado ou leitura antiga. Nunca faz segundo POST automático. */
const factionEditEvidenceV95101={checks:0,confirmed:0,delayed:0,unverified:0,conflicts:0,last:null,recent:[]};
function registerEditEvidenceV95101(kind,module,id,description,attempts=0){
 const event={kind,module,id:sid(id),description:sid(description).slice(0,160),attempts,at:new Date().toISOString()};
 factionEditEvidenceV95101.checks++;
 if(kind==='confirmed')factionEditEvidenceV95101.confirmed++;
 if(kind==='delayed')factionEditEvidenceV95101.delayed++;
 if(kind==='unverified')factionEditEvidenceV95101.unverified++;
 if(kind==='conflict')factionEditEvidenceV95101.conflicts++;
 factionEditEvidenceV95101.last=event;
 const evidenceLabel=document.getElementById('fm101-save-proof');
 if(evidenceLabel)evidenceLabel.textContent=kind==='confirmed'||kind==='delayed'?
  '✓ Última linha editada confirmada na nuvem: '+sid(description).slice(0,95)+
   (kind==='delayed'?' (a releitura precisou de '+attempts+' consultas).':''):
  '⚠ Última edição exige conferência na nuvem: '+sid(description).slice(0,95)+
   '. Nenhum reenvio automático foi feito.';
 factionEditEvidenceV95101.recent.push(event);
 if(factionEditEvidenceV95101.recent.length>20)factionEditEvidenceV95101.recent.shift();
 try{window.dispatchEvent?.(new CustomEvent('hlgb:faction-edit-evidence',{detail:{...event}}))}catch(_){}
}
function editEvidenceStatusV95101(){return {...factionEditEvidenceV95101,recent:factionEditEvidenceV95101.recent.slice()}}
function editHistorySignature9810(row){
 const raw=row?.manualEditHistoryV9588;
 if(raw!=null&&!Array.isArray(raw))return null;
 const canonical=v=>Array.isArray(v)?v.map(canonical):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])])):v;
 try{return JSON.stringify(canonical(raw||[]))}catch(_){return null}
}
function compareEditBusinessV95101(a,b){
 if(!a||!b)return false;
 const historyA=editHistorySignature9810(a),historyB=editHistorySignature9810(b);
 if(historyA===null||historyB===null||historyA!==historyB)return false;
 const labels=['id','manualGroupId','manualKindV9566','serviceModeV9577','factionMasterId',
 'factionName','status','productId','description','manualProductNameV9589','manualProductCategoryV9589',
 'scheduledPaymentDate','paymentMethod','observation','manualLineNoteV9566','priceOriginV9566','paymentDate','manualDeliveryDateV9875','manualDeliveryOwnerV9875'];
 for(const k of labels)if(sid(a[k])!==sid(b[k]))return false;
 const values=['quantity','unitPrice','value','grossValueV9577','travetaDiscountUnitV9577',
  'travetaDiscountTotalV9577','discountAmount','paidAmount','travetaPointsPerPieceV9592'];
 for(const k of values)if(cents(a[k])!==cents(b[k]))return false;
 if(!!a.manualCanceledV9590!==!!b.manualCanceledV9590)return false;
 if(sid(a.manualCanceledReasonV9590)!==sid(b.manualCanceledReasonV9590))return false;
 const proof=r=>[sid(r?.receiptPdfV9566?.name),Number(r?.receiptPdfV9566?.size)||0,sid(r?.receiptPdfV9566?.base64)];
 if(JSON.stringify(proof(a))!==JSON.stringify(proof(b)))return false;
 const eventList=(record,key)=>JSON.stringify((Array.isArray(record[key])?record[key]:[]).map(e=>[
  sid(e.id),sid(e.kind),cents(e.amount),sid(e.reason),sid(e.sourceGroupId),sid(e.targetGroupId),
  sid(e.fromName),sid(e.toName),sid(e.fromMasterId),sid(e.toMasterId)
 ]).sort((x,y)=>sid(x[0]).localeCompare(sid(y[0]))));
 for(const key of ['manualDirectAdjustmentsV9591','manualCorrectionsV9590','manualApplicationsV9590','payeeTransferHistoryV95104'])
  if(eventList(a,key)!==eventList(b,key))return false;
 return true;
}
async function confirmEditReadbackV95101(desired,ack){
 const id=sid(desired.id),name=sid(desired.description||'Serviço');
 // The save API may merge a conflicting version. Never treat a different
 // business payload as success even when it reports applied:true.
 if(!compareEditBusinessV95101(desired,ack)){
  registerEditEvidenceV95101('conflict','factionPayments',id,name,0);
  throw Error('A nuvem devolveu valores diferentes para '+name+'. A operação foi interrompida para não substituir outra edição. Confira a nuvem; não reenvie automaticamente.');
 }
 let last=null;
 for(let attempt=1;attempt<=4;attempt++){
  if(attempt>1)await new Promise(resolve=>setTimeout(resolve,[0,100,250,550][attempt-1]));
  try{
   last=await remoteRecord('factionPayments',id);
   if(compareEditBusinessV95101(desired,last)){
    registerEditEvidenceV95101(attempt===1?'confirmed':'delayed','factionPayments',id,name,attempt);
    return last;
   }
  }catch(e){
   if(attempt===4){
    registerEditEvidenceV95101('unverified','factionPayments',id,name,attempt);
    throw Error('A nuvem recebeu a alteração de '+name+', mas a consulta de confirmação falhou. Não clique em Salvar novamente antes de conferir o registro na nuvem. '+sid(e.message||e));
   }
  }
 }
 registerEditEvidenceV95101('unverified','factionPayments',id,name,4);
 throw Error('A nuvem recebeu a alteração de '+name+', mas após quatro consultas os valores não coincidiram. Não repita o salvamento; confira o registro na nuvem e a fila local de sincronização.');
}
window.hlgbFactionSaveEvidence95101={status:editEvidenceStatusV95101};
async function preflightGroup(groupId,rows){
 for(const row of rows){
  await assertRecordNotPending('factionPayments',row.id);
  const remote=await remoteRecord('factionPayments',row.id);
  if(!remotelySame(row,remote))throw Error('Outra sessão alterou ou não confirmou a linha '+sid(row.id)+'. Atualize o pagamento antes de editar ou pagar.');
 }
 await assertRecordNotPending('hubFinanceEntries',hubId(groupId));
 const hub=await remoteRecord('hubFinanceEntries',hubId(groupId));
 const localHub=arr('hubFinanceEntries').find(x=>sid(x.id)===sid(hubId(groupId)));
 if(localHub&&!hub)throw Error('O Hub local e a nuvem divergem; não criar pagamento duplicado.');
 if(hub&&sid(hub.sourceId)!==sid(groupId))throw Error('Registro financeiro vinculado a outro lançamento. Operação bloqueada.');
 return hub;
}
async function saveGroupEdits(groupId,input,receipt,removalReasons=[]){
 if(state.status===STATUS.saving)throw Error('Já existe salvamento em andamento.');
 state.status=STATUS.saving;state.lastError='';let saved=0,canceled=0,accepted=0;
 try{
  const rows=assertGroup(groupId),active=activeGroupRowsV9590(rows);
  if(rows.some(x=>editHistorySignature9810(x)===null))throw Error('Histórico de edição inválido. Confira o lançamento antes de salvar.');
  if(groupState(rows)!=='Pendente')throw Error('Apenas lançamentos pendentes podem ter valores corrigidos ou removidos.');
  const removing=new Map();
  for(const entry of removalReasons||[]){
   const id=sid(entry?.id),reason=sid(entry?.reason).trim();
   if(!id||removing.has(id)||reason.length<5||reason.length>700)
    throw Error('Informe um motivo de 5 a 700 caracteres para cada produto removido.');
   removing.set(id,reason);
  }
  const parsed=validate({...input,allowEmptyV9590:true});
  if(parsed.status!=='Pendente')throw Error('Para dar baixa, utilize o botão Marcar pago.');
  const deliveryMeta=deliveryMetadata9875(parsed,input,rows);
  const ids=new Set(parsed.lines.map(x=>sid(x.id)));
  if(ids.size!==parsed.lines.length)throw Error('Linhas duplicadas na edição.');
  const omitted=active.filter(x=>!ids.has(sid(x.id)));
  if(omitted.some(x=>!removing.has(sid(x.id)))||
     [...removing.keys()].some(id=>!omitted.some(x=>sid(x.id)===id)))
   throw Error('Produto removido sem motivo ou identificação. Reabra a edição para conferir.');
  if(parsed.lines.length===0&&!omitted.length)throw Error('Nenhum serviço ou produto informado.');
  if(parsed.lines.length===0&&groupApplicationsV9590(rows).length)
   throw Error('Este pagamento já recebeu um acerto de outro grupo. Não cancele todas as linhas sem conciliar o acerto.');
  const appliedDelta=groupApplicationsV9590(rows).reduce((sum,x)=>sum+cents(signedApplicationV9590(x)),0);
  if(parsed.lines.length&&cents(parsed.total)+appliedDelta+
     sumDirectCentsV9591(directAdjustmentsV9591(rows))+
     sumDirectCentsV9591(validateDirectInputV9591(input.directAdjustmentsV9591||[],directAdjustmentsV9591(rows)))<=0)
   throw Error('O crédito a compensar é maior ou igual ao valor restante. Corrija o acerto antes de reduzir os produtos.');
  for(const x of parsed.lines){
   const any=arr('factionPayments').find(y=>sid(y.id)===sid(x.id));
   if(any&&(sid(any.manualGroupId)!==sid(groupId)||isCanceledV9590(any)))
    throw Error('Linha já cancelada ou pertencente a outro lançamento.');
  }
  if(receipt&&rows.some(x=>x.receiptPdfV9566?.base64))
   throw Error('Já existe PDF no lançamento. O comprovante anterior não será sobrescrito.');
  const newAdjustments=validateDirectInputV9591(input.directAdjustmentsV9591||[],directAdjustmentsV9591(rows));
  const oldHub=await preflightGroup(groupId,rows);
  if(oldHub)throw Error('O Hub já possui uma saída deste grupo. Só é permitido alterar pagamentos ainda pendentes.');
  const existingById=new Map(rows.map(x=>[sid(x.id),x]));
  const payeeChangedRows=parsed.lines.filter(x=>{const old=existingById.get(sid(x.id));return !!old&&norm(old.factionName)!==norm(parsed.factionName)});
  if(payeeChangedRows.length&&(
     sid(parsed.note).trim().length<6||payeeChangedRows.some(x=>{
      const prior=existingById.get(sid(x.id));
      return norm(parsed.note)===norm(prior?.observation);
     })))
   throw Error('Para trocar a facção do acerto avulso, escreva uma observação NOVA explicando a transferência (mínimo 6 caracteres).');
  await syncPointsFromPaymentV9592(parsed.lines);
  const ts=new Date().toISOString();
  const editId=draft?.editAttemptId||makeId('faction-edit');
  if(draft)draft.editAttemptId=editId;
  for(let i=0;i<parsed.lines.length;i++){
   const x=parsed.lines[i],old=existingById.get(sid(x.id)),oldProof=old?.receiptPdfV9566||null;
   const history=Array.isArray(old?.manualEditHistoryV9588)?old.manualEditHistoryV9588.slice():[];
   const altered=!old||cents(old.value)!==cents(x.value)||Number(old.quantity)!==x.quantity||
    cents(old.unitPrice)!==cents(x.unitPrice)||cents(old.travetaDiscountUnitV9577)!==cents(x.travetaDiscountUnit)||
    sid(old.productId)!==sid(x.productId)||sid(old.description)!==sid(x.description);
   if(altered&&!history.some(h=>sid(h.id)===editId))
    history.push({id:editId,at:ts,from:old?Number(old.value)||0:null,to:x.value,reason:'Edição manual do pagamento pendente'});
   const payeeChanged=!!old&&norm(old.factionName)!==norm(parsed.factionName);
   const previousPayeeHistory=Array.isArray(old?.payeeTransferHistoryV95104)?old.payeeTransferHistoryV95104:[];
   const payeeEventId='payee-manual-'+sid(editId)+'-'+sid(x.id);
   const payeeHistory=payeeChanged&&!previousPayeeHistory.some(h=>sid(h.id)===payeeEventId)?
    [...previousPayeeHistory,{id:payeeEventId,at:ts,fromName:sid(old.factionName),
      toName:parsed.factionName,fromMasterId:sid(old.factionMasterId)||null,
      toMasterId:sid(parsed.factionMasterId)||null,reason:sid(parsed.note).trim()}]:previousPayeeHistory;
   const next={...old,...deliveryMeta,id:x.id,source:'faction_manual_payment_v1',manual:true,manualGroupId:groupId,
    payeeTransferHistoryV95104:payeeHistory,
    manualKindV9566:x.kind,serviceModeV9577:parsed.serviceMode,factionMasterId:parsed.factionMasterId,
    factionName:parsed.factionName,status:'Pendente',productId:x.productId,description:x.description,
    manualProductNameV9589:x.manualProductName,manualProductCategoryV9589:x.manualProductCategory,
    travetaPointsPerPieceV9592:x.kind==='travetada'?x.pointsPerPieceV9592:null,
    quantity:x.quantity,unitPrice:x.unitPrice,value:x.value,grossValueV9577:x.grossValue,
    travetaDiscountUnitV9577:x.travetaDiscountUnit,travetaDiscountTotalV9577:x.travetaDiscountTotal,
    discountAmount:x.travetaDiscountTotal,paidAmount:0,paymentDate:'',
    scheduledPaymentDate:parsed.date,paymentMethod:parsed.method,
    observation:x.note||parsed.note||'Pagamento avulso de facção',manualLineNoteV9566:x.note,
    priceOriginV9566:x.priceOrigin,paymentHistory:old?.paymentHistory||[],
    manualEditHistoryV9588:history,createdAt:old?.createdAt||rows[0].createdAt||ts,updatedAt:ts};
   if(oldProof)next.receiptPdfV9566=oldProof;
   else if(i===0&&receipt)next.receiptPdfV9566=receipt;
   // An unchanged line must never generate another revision or need another ACK.
   if(old&&compareEditBusinessV95101(old,next))continue;
   const acknowledged=await saveRecord('factionPayments',next);accepted++;
   await confirmEditReadbackV95101(next,acknowledged);saved++;
  }
  // Remoção é CANCELAMENTO lógico: identificação, valor original, comprovantes
  // e dados para auditoria continuam registrados na nuvem e no histórico.
  for(const old of omitted){
   const reason=removing.get(sid(old.id));
   const history=Array.isArray(old.manualEditHistoryV9588)?old.manualEditHistoryV9588.slice():[];
   if(!history.some(x=>sid(x.id)===editId))
    history.push({id:editId,at:ts,from:Number(old.value)||0,to:0,reason:'Produto cancelado: '+reason});
   const next={...old,status:'Cancelado',manualCanceledV9590:true,
    manualCanceledAtV9590:ts,manualCanceledReasonV9590:reason,manualEditHistoryV9588:history,
    updatedAt:ts,paidAmount:0,paymentDate:''};
   const acknowledged=await saveRecord('factionPayments',next);accepted++;
   const remote=await confirmEditReadbackV95101(next,acknowledged);
   if(!isCanceledV9590(remote)||sid(remote.manualCanceledReasonV9590)!==reason)
    throw Error('Cancelamento de '+sid(old.description)+' não confirmado na nuvem.');
   canceled++;
  }
  if(newAdjustments.length){
   const stableId=sid(rows[0]?.id);
   await assertRecordNotPending('factionPayments',stableId);
   const base=arr('factionPayments').find(x=>sid(x.id)===stableId);
   if(!base)throw Error('Registro principal não encontrado para armazenar ajustes.');
   const current=directAdjustmentsV9591(groupRows(groupId));
   const next={...base,manualDirectAdjustmentsV9591:[...current,...newAdjustments],updatedAt:new Date().toISOString()};
   const acknowledged=await saveRecord('factionPayments',next);accepted++;
   const check=await confirmEditReadbackV95101(next,acknowledged);
   if(!newAdjustments.every(x=>directAdjustmentsV9591([check]).some(y=>sid(y.id)===sid(x.id))))
    throw Error('O ajuste foi recebido, mas o motivo ainda não foi confirmado. Confira na nuvem antes de reenviar.');
   saved++;
  }
  const result={groupId,total:netGroupV9590(groupRows(groupId)),lines:saved,canceled,adjustments:newAdjustments.length,edited:true};
  state.lastResult=result;renderReceipts();return result;
 }catch(e){
  state.lastError=(accepted>saved+canceled?
   'A nuvem recebeu '+accepted+' alteração(ões), mas apenas '+(saved+canceled)+' foram comprovadas na releitura. NÃO reenvie automaticamente. ':
   saved||canceled?'Edição interrompida após '+(saved+canceled)+' alteração(ões) confirmada(s). Confira antes de continuar. ':'')+
   sid(e.message||e);
  throw Error(state.lastError);
 }finally{state.status=STATUS.idle}
}

/* v95.90 — reconciliação de diferença paga a mais/a menos.
 * Nunca modifica o valor já registrado de um pagamento Pago.
 * Eventos de acerto são salvos em um registro da própria facção, com
 * identificador estável e confirmação via leitura remota.
 * A compensação em outro pagamento pendente é registrada uma só vez no
 * destino (a escrita de origem é apenas vinculação/auditoria). */
function groupCorrectionsV9590(rows){
 return rows.flatMap(r=>Array.isArray(r.manualCorrectionsV9590)?r.manualCorrectionsV9590:[]);
}
function groupApplicationsV9590(rows){
 const found=new Map();
 for(const r of rows)for(const app of Array.isArray(r.manualApplicationsV9590)?r.manualApplicationsV9590:[])
  if(app?.id&&!found.has(sid(app.id)))found.set(sid(app.id),app);
 return [...found.values()];
}
function signedApplicationV9590(app){return app.kind==='a_mais'?-Math.abs(Number(app.amount)||0):Math.abs(Number(app.amount)||0)}
function signedCorrectionV9590(c){return c.kind==='a_mais'?-Math.abs(Number(c.amount)||0):Math.abs(Number(c.amount)||0)}
function nominalGroupV9590(rows){
 return Math.round(activeGroupRowsV9590(rows).reduce((s,r)=>s+cents(r.value),0))/100;
}
/* v95.91: ajustes diretos na cobrança avulsa antes de pagar.
 * Cada evento mantém ID, valor, tipo e observação. Não é um estorno
 * retroativo do Hub nem um acerto de transferência já realizada. */
function directAdjustmentsV9591(rows){
 const map=new Map();
 for(const row of rows)for(const item of Array.isArray(row?.manualDirectAdjustmentsV9591)?row.manualDirectAdjustmentsV9591:[])
  if(item?.id&&!map.has(sid(item.id)))map.set(sid(item.id),item);
 return [...map.values()];
}
function signedDirectV9591(item){return item.kind==='abater'?-Math.abs(Number(item.amount)||0):Math.abs(Number(item.amount)||0)}
function sumDirectCentsV9591(items){return items.reduce((s,x)=>s+cents(signedDirectV9591(x)),0)}
function validateDirectInputV9591(items,previous=[]){
 if(!Array.isArray(items))throw Error('Ajustes do pagamento inválidos.');
 if(items.length>25)throw Error('No máximo 25 ajustes por edição.');
 const old=new Map(previous.map(x=>[sid(x.id),x])),seen=new Set();
 return items.map((x,i)=>{
  const id=sid(x.id),kind=sid(x.kind),reason=sid(x.reason).trim(),
   amount=cents(number(x.amount))/100;
  if(!id||seen.has(id))throw Error('Identificador duplicado no ajuste '+(i+1)+'.');
  seen.add(id);
  if(!['abater','acrescentar'].includes(kind))throw Error('Escolha Abater ou Acrescentar no ajuste '+(i+1)+'.');
  if(!Number.isFinite(amount)||amount<=0||amount>1000000)throw Error('Informe valor maior que zero no ajuste '+(i+1)+'.');
  if(reason.length<5||reason.length>700)throw Error('Informe motivo obrigatório (5 a 700 caracteres) no ajuste '+(i+1)+'.');
  if(old.has(id))throw Error('Ajuste já salvo. Para corrigir, registre contrapartida com observação.');
  return {id,kind,amount,reason,createdAt:new Date().toISOString(),source:'inline-payment-v9591'};
 });
}
function validateNetV9591(total){
 if(!Number.isFinite(total)||cents(total)<=0)throw Error('O total líquido deve ser maior que R$ 0,00 após os ajustes.');
 if(cents(total)>100000000)throw Error('O total do pagamento excede o limite permitido.');
 return total;
}

function netGroupV9590(rows){
 return Math.round((cents(nominalGroupV9590(rows))+
  groupApplicationsV9590(rows).reduce((s,x)=>s+cents(signedApplicationV9590(x)),0)+
   sumDirectCentsV9591(directAdjustmentsV9591(rows))))/100;
}
function appliedCorrectionCentsV9590(correctionId){
 const seen=new Set();let sum=0;
 for(const row of arr('factionPayments'))for(const x of Array.isArray(row.manualApplicationsV9590)?row.manualApplicationsV9590:[]){
  if(sid(x.correctionId)!==sid(correctionId)||seen.has(sid(x.id)))continue;
  seen.add(sid(x.id));sum+=cents(x.amount);
 }
 return sum;
}
function correctionRemainingV9590(correction){return Math.max(0,
 (cents(correction.amount)-appliedCorrectionCentsV9590(correction.id))/100)}
function paidAllocationsV9590(rows,total){
 const allocations=rows.map(x=>cents(x.value)),difference=cents(total)-allocations.reduce((s,x)=>s+x,0);
 if(!allocations.length)return [];
 if(difference>=0)allocations[0]+=difference;
 else{
  let credit=-difference;
  for(let i=0;i<allocations.length&&credit;i++){
   const reduction=Math.min(allocations[i],credit);allocations[i]-=reduction;credit-=reduction;
  }
  if(credit)throw Error('O crédito de acerto supera o valor dos serviços. Corrija o abatimento.');
 }
 return allocations.map(x=>x/100);
}
async function registerCorrectionV9590(groupId,kind,amount,reason,correctionId=''){
 if(state.status===STATUS.saving)throw Error('Outro salvamento de pagamento está em andamento.');
 state.status=STATUS.saving;state.lastError='';
 try{
  const rows=assertGroup(groupId),active=activeGroupRowsV9590(rows),current=groupState(rows);
  if(current!=='Pago')throw Error('Acertos de valores pagos a mais ou a menos exigem pagamento já concluído.');
  if(!['a_mais','a_menos'].includes(kind))throw Error('Escolha se foi pago a mais ou a menos.');
  const value=cents(number(amount))/100,why=sid(reason).trim();
  if(!Number.isFinite(value)||value<=0||value>1000000)throw Error('Informe a diferença em reais (maior que zero).');
  if(why.length<5||why.length>700)throw Error('Escreva o motivo do acerto (mínimo de 5 caracteres, máximo de 700).');
  const id=sid(correctionId||makeId('fm90-acerto'));
  const currentEvent=groupCorrectionsV9590(rows).find(x=>sid(x.id)===id);
  if(currentEvent){
   if(currentEvent.kind===kind&&cents(currentEvent.amount)===cents(value)&&sid(currentEvent.reason)===why)
    return currentEvent;
   throw Error('Já existe outro acerto com essa identificação.');
  }
  const hub=await preflightGroup(groupId,rows);
  if(!hub||sid(hub.status)!=='Realizado'||sid(hub.sourceId)!==sid(groupId))
   throw Error('O Hub Financeiro não confirmou este pagamento original. Acerto bloqueado.');
  const anchor=active[0],ts=new Date().toISOString(),event={
   id,sourceGroupId:sid(groupId),kind,amount:value,reason:why,
   registeredAt:ts,registeredDate:stamp(),by:'ajuste-manual-v9590',
   applications:[]};
  const next={...anchor,manualCorrectionsV9590:[...(anchor.manualCorrectionsV9590||[]),event],updatedAt:ts};
  await saveRecord('factionPayments',next);
  const check=await remoteRecord('factionPayments',anchor.id);
  if(!remotelySame(next,check)||!groupCorrectionsV9590([check]).some(x=>sid(x.id)===id))
   throw Error('Acerto enviado, mas não confirmado na releitura. Não registre novamente antes de conferir.');
  state.lastResult={groupId,correction:event};renderReceipts();return event;
 }catch(e){state.lastError=sid(e.message||e);throw e}
 finally{state.status=STATUS.idle}
}
function matchingPendingGroupsV9590(sourceGroupId){
 const source=assertGroup(sourceGroupId),first=activeGroupRowsV9590(source)[0];
 return receiptGroups().filter(g=>g.id!==sid(sourceGroupId)&&g.status==='Pendente'&&
  norm(g.factionName)===norm(first.factionName)&&
  (first.factionMasterId==null||g.rows[0]?.factionMasterId==null||
   sid(first.factionMasterId)===sid(g.rows[0].factionMasterId)));
}
// Local link proof is not a cross-session lock. Preserve incomplete links for
// exact recovery only; never spend the same correction in a different target.
function compensationProof9811(rows,sourceGroupId,correctionId,targetGroupId,amountCents){
 const blocked=reason=>({ok:false,reason,canWrite:false});
 const src=sid(sourceGroupId),cid=sid(correctionId),dst=sid(targetGroupId);
 if(!Array.isArray(rows)||!src||!cid||!dst||src===dst||!Number.isSafeInteger(amountCents)||amountCents<=0)return blocked('Identificação inválida');
 const exact=v=>{if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v)))return null;const n=Number(v),c=Math.round(n*100);return Number.isSafeInteger(c)&&c>0&&Math.abs(n*100-c)<.00001?c:null};
 const all=rows.filter(r=>r?.manual===true),groups=key=>all.filter(r=>sid(r.manualGroupId)===key),identity=key=>{
  const g=groups(key).filter(r=>!isCanceledV9590(r));const ids=new Set(g.map(r=>sid(r.factionMasterId))),names=new Set(g.map(r=>norm(r.factionName)));
  return g.length&&ids.size===1&&!ids.has('')&&names.size===1&&!names.has('')?JSON.stringify([[...ids][0],[...names][0]]):null;
 };
 const owner=identity(src);if(!owner||identity(dst)!==owner)return blocked('Identidade da mesma facção não confirmada');
 const corrections=[];
 for(const r of all)for(const c of Array.isArray(r.manualCorrectionsV9590)?r.manualCorrectionsV9590:[])if(sid(c?.id)===cid)corrections.push({row:r,event:c});
 if(corrections.length!==1||sid(corrections[0].row.manualGroupId)!==src)return blocked('Identificação de acerto duplicada ou ausente');
 const event=corrections[0].event,limit=exact(event.amount);
 if(sid(event.sourceGroupId)!==src||!['a_mais','a_menos'].includes(event.kind)||limit===null||!Array.isArray(event.applications))return blocked('Acerto de origem inconsistente');
 const links=new Map(),applications=new Map();
 for(const l of event.applications){
  const key=sid(l?.id),target=sid(l?.targetGroupId),value=exact(l?.amount);
  if(!key||!target||target===src||key!=='fm90-app-'+cid+'-'+target||links.has(key)||value===null)return blocked('Vínculo de origem inconsistente');
  links.set(key,{target,value});
 }
 for(const r of all)for(const a of Array.isArray(r.manualApplicationsV9590)?r.manualApplicationsV9590:[]){
  if(sid(a?.correctionId)!==cid)continue;
  const key=sid(a.id),target=sid(a.targetGroupId),value=exact(a.amount);
  if(!target||target===src||key!=='fm90-app-'+cid+'-'+target||sid(r.manualGroupId)!==target||sid(a.sourceGroupId)!==src||a.kind!==event.kind||value===null||applications.has(key)||identity(target)!==owner)return blocked('Compensação de destino inconsistente ou duplicada');
  applications.set(key,{target,value});
 }
 for(const [key,l] of links){const a=applications.get(key);if(!a||a.target!==l.target||a.value!==l.value)return blocked('Vínculo de origem sem destino confirmado; conferir antes de compensar');}
 const wanted='fm90-app-'+cid+'-'+dst,old=applications.get(wanted);
 let spent=0;
 for(const [key,a] of applications){
  spent+=a.value;
  if(!links.has(key)&&(key!==wanted||a.value!==amountCents))return blocked('Compensação anterior sem vínculo confirmado; conclua a conferência no destino original');
 }
 if(!Number.isSafeInteger(spent)||spent>limit)return blocked('Compensações ultrapassam o saldo do acerto');
 if(old&&old.value!==amountCents)return blocked('Este acerto já foi aplicado ao pagamento escolhido com outro valor.');
 if(!old&&amountCents>limit-spent)return blocked('A compensação ultrapassa o saldo do acerto.');
 return {ok:true,remainingCents:limit-spent,recoveryOnly:!!old&&!links.has(wanted),canWrite:false};
}
async function applyCorrectionV9590(sourceGroupId,correctionId,targetGroupId,amount){
 if(state.status===STATUS.saving)throw Error('Outra gravação de pagamento está em andamento.');
 state.status=STATUS.saving;state.lastError='';let targetSaved=false;
 try{
  const source=assertGroup(sourceGroupId),target=assertGroup(targetGroupId);
  if(groupState(source)!=='Pago'||groupState(target)!=='Pendente')
   throw Error('A compensação exige um pagamento original pago e outro pagamento pendente.');
  if(!matchingPendingGroupsV9590(sourceGroupId).some(x=>x.id===sid(targetGroupId)))
   throw Error('Compense apenas em lançamento pendente da mesma facção ou embaladeira.');
  const event=groupCorrectionsV9590(source).find(x=>sid(x.id)===sid(correctionId));
  if(!event)throw Error('Acerto de origem não encontrado.');
  const appliedId='fm90-app-'+sid(event.id)+'-'+sid(targetGroupId),oldApp=groupApplicationsV9590(target).find(x=>sid(x.id)===appliedId);
  const value=cents(number(amount))/100;
  if(!Number.isFinite(value)||value<=0)throw Error('Informe um valor de compensação maior que zero.');
  if(oldApp&&cents(oldApp.amount)!==cents(value))
   throw Error('Este acerto já foi aplicado ao pagamento escolhido com outro valor.');
  const remaining=correctionRemainingV9590(event);
  if(!oldApp&&cents(value)>cents(remaining))throw Error('A compensação ultrapassa o saldo do acerto.');
  if(event.kind==='a_mais'&&!oldApp&&cents(value)>cents(netGroupV9590(target)))
   throw Error('Crédito maior que o valor a pagar. Utilize compensação parcial ou outro lançamento.');
  const proof=compensationProof9811(arr('factionPayments'),sourceGroupId,correctionId,targetGroupId,cents(value));
  if(!proof.ok)throw Error(proof.reason);
  // Readback+WAL guard before any write. Target first: idempotent retries see
  // the same applicationId and cannot multiply the effect.
  const sourceHub=await preflightGroup(sourceGroupId,source),targetHub=await preflightGroup(targetGroupId,target);
  if(!sourceHub||sid(sourceHub.status)!=='Realizado'||targetHub)throw Error('Confirme o pagamento original e a ausência de saída no destino antes de compensar.');
  const refreshed=compensationProof9811(arr('factionPayments'),sourceGroupId,correctionId,targetGroupId,cents(value));if(!refreshed.ok)throw Error(refreshed.reason);
  const ts=new Date().toISOString();
  if(!oldApp){
   const anchor=activeGroupRowsV9590(target)[0],
    app={id:appliedId,correctionId:sid(event.id),sourceGroupId:sid(sourceGroupId),
     targetGroupId:sid(targetGroupId),kind:event.kind,amount:value,reason:event.reason,appliedAt:ts};
   const next={...anchor,manualApplicationsV9590:[...(anchor.manualApplicationsV9590||[]),app],updatedAt:ts};
   await saveRecord('factionPayments',next);targetSaved=true;
   const check=await remoteRecord('factionPayments',anchor.id);
   if(!remotelySame(next,check)||!groupApplicationsV9590([check]).some(x=>sid(x.id)===appliedId))
    throw Error('O destino não confirmou a compensação. Confira antes de tentar novamente.');
  }
  const currentSource=groupRows(sourceGroupId),sourceAnchor=currentSource.find(x=>
   (x.manualCorrectionsV9590||[]).some(y=>sid(y.id)===sid(event.id)));
  if(!sourceAnchor)throw Error('Origem do acerto não encontrada para vincular compensação.');
  const events=(sourceAnchor.manualCorrectionsV9590||[]).map(x=>{
   if(sid(x.id)!==sid(event.id))return x;
   const links=Array.isArray(x.applications)?x.applications:[];
   if(links.some(y=>sid(y.id)===appliedId))return x;
   return {...x,applications:[...links,{id:appliedId,targetGroupId:sid(targetGroupId),amount:value,at:ts}]};
  });
  if(!events.find(x=>sid(x.id)===sid(event.id))?.applications.some(x=>sid(x.id)===appliedId))
   throw Error('Não foi possível estabelecer o vínculo do acerto.');
  if(!(sourceAnchor.manualCorrectionsV9590||[]).some(x=>sid(x.id)===sid(event.id)&&
       Array.isArray(x.applications)&&x.applications.some(y=>sid(y.id)===appliedId))){
   await assertRecordNotPending('factionPayments',sourceAnchor.id);
   const remoteSource=await remoteRecord('factionPayments',sourceAnchor.id);
   if(!remotelySame(sourceAnchor,remoteSource))throw Error('A origem foi alterada por outra sessão. Compensação no destino preservada para revisão.');
   const next={...sourceAnchor,manualCorrectionsV9590:events,updatedAt:ts};
   await saveRecord('factionPayments',next);
   const recheck=await remoteRecord('factionPayments',sourceAnchor.id);
   if(!remotelySame(next,recheck)||!groupCorrectionsV9590([recheck]).some(x=>sid(x.id)===sid(event.id)&&
      x.applications?.some(y=>sid(y.id)===appliedId)))
    throw Error('Compensação no destino registrada, mas vínculo da origem não confirmado.');
  }
  const result={sourceGroupId,targetGroupId,correctionId:event.id,applied:value,
   remaining:correctionRemainingV9590(event)};
  state.lastResult=result;renderReceipts();return result;
 }catch(e){
  state.lastError=(targetSaved?'O valor foi registrado no pagamento pendente, mas a confirmação da origem não terminou. Não aplique em outro grupo antes de conferir. ':'')+sid(e.message||e);
  throw Error(state.lastError);
 }finally{state.status=STATUS.idle}
}

async function markGroupPaid(groupId,date,method,receipt,options={}){
 if(state.status===STATUS.saving)throw Error('Outra alteração de pagamento está em andamento.');
 state.status=STATUS.saving;state.lastError='';let confirmed=0,hubConfirmed=false;
 try{
  if(!validDate(date)||date>stamp())throw Error('Informe a data real do pagamento, sem data futura.');
  method=sid(method).trim();
  if(!method)throw Error('Informe a forma de pagamento utilizada.');
  const allRows=assertGroup(groupId),rows=activeGroupRowsV9590(allRows),condition=groupState(allRows);
  if(condition==='Pago')throw Error('Este lançamento já consta como pago. Não é permitido pagar duas vezes.');
  if(!['Pendente','Revisar'].includes(condition))throw Error('Situação inconsistente; confira o pagamento antes da baixa.');
  if(rows.some(x=>!['pago','pendente'].includes(norm(x.status))))throw Error('Há uma linha em situação desconhecida; não registrar pagamento.');
  const total=validateNetV9591(netGroupV9590(allRows));
  const allocations=paidAllocationsV9590(rows,total);
  const alreadyPaid=rows.filter(x=>norm(x.status)==='pago');
  if(alreadyPaid.some(x=>sid(x.paymentDate)!==date||sid(x.paymentMethod)!==method||
    cents(x.paidAmount)!==cents(allocations[rows.indexOf(x)])))
   throw Error('Parte deste pagamento já foi registrada com outros dados. Não duplicar; revisar histórico.');
  const linkedLocal=arr('hubFinanceEntries').filter(x=>x&&!x.deleted&&!x.deleted_at&&!x.deletedAt&&!['cancelado','cancelada','excluido','excluida'].includes(norm(x.status))&&sid(x.sourceId)===sid(groupId));
  if(linkedLocal.length>1||linkedLocal.some(x=>sid(x.id)!==sid(hubId(groupId))||x.sourceType!=='faction_manual_payment'))throw Error('Existe lançamento financeiro vinculado fora do ID esperado. Confira o Hub antes de registrar outra saída.');
  const oldHub=await preflightGroup(groupId,allRows);
  if(options.requireExistingHub===true&&(!oldHub||oldHub.sourceType!=='faction_manual_payment'||sid(oldHub.id)!==sid(hubId(groupId))))throw Error('Pagamento anterior sem saída vinculada confirmada na nuvem. Nenhuma baixa ou saída nova será criada.');
  if(oldHub&&(cents(oldHub.value)!==cents(total)||sid(oldHub.date)!==date||sid(oldHub.paymentMethod)!==method||sid(oldHub.status)!=='Realizado'))
   throw Error('Existe lançamento financeiro diferente para este grupo. Corrija a divergência antes de dar baixa.');
  if(!oldHub&&alreadyPaid.length)throw Error('Há linhas pagas sem confirmação do Hub. Baixa bloqueada.');
  if(receipt&&rows.some(x=>x.receiptPdfV9566?.base64))throw Error('Comprovante já registrado. O PDF anterior será preservado.');
  // Primeiro armazena o PDF em uma linha ainda pendente; isso NÃO confirma o pagamento.
  if(receipt){
   const target=rows.find(x=>norm(x.status)==='pendente');
   if(!target)throw Error('Nenhuma linha pendente disponível para anexar o comprovante.');
   const next={...target,receiptPdfV9566:receipt,updatedAt:new Date().toISOString()};
   await saveRecord('factionPayments',next);
   const proof=await remoteRecord('factionPayments',target.id);
   if(!proof||proof.receiptPdfV9566?.base64!==receipt.base64)throw Error('PDF enviado sem confirmação remota. Nenhuma baixa financeira realizada.');
   const i=rows.findIndex(x=>sid(x.id)===sid(target.id));rows[i]=next;
  }
  const ts=new Date().toISOString(),first=rows[0];
  const finance={...(oldHub||{}),id:hubId(groupId),flow:'Saída',
   description:'Pagamento avulso de facção — '+sid(first.factionName),
   value:total,date,category:'Facções',subcategory:'Pagamento avulso',person:first.factionName,
   status:'Realizado',acceptedMethods:[method],paymentMethod:method,realizedAt:date,
   note:(rows.map(x=>sid(x.description)+' '+Number(x.quantity)+'x').join(', ')+
     (directAdjustmentsV9591(allRows).length?' · AJUSTES DIRETOS: '+
      directAdjustmentsV9591(allRows).map(x=>(x.kind==='abater'?'-':'+')+money(x.amount)+
      ' ('+sid(x.reason)+')').join('; '):'')+
     (groupApplicationsV9590(allRows).length?' · ACERTOS: '+
      groupApplicationsV9590(allRows).map(a=>(a.kind==='a_mais'?'-':'+')+money(a.amount)+
      ' ('+sid(a.reason)+')').join('; '):'')).slice(0,1500),
   sourceType:'faction_manual_payment',sourceId:groupId,
   createdAt:oldHub?.createdAt||first.createdAt||ts,updatedAt:oldHub?.updatedAt||ts};
  if(!oldHub)await saveRecord('hubFinanceEntries',finance);
  const verifiedHub=await remoteRecord('hubFinanceEntries',finance.id);
  if(!verifiedHub||sid(verifiedHub.sourceId)!==sid(groupId)||cents(verifiedHub.value)!==cents(total)||
   sid(verifiedHub.status)!=='Realizado'||sid(verifiedHub.date)!==date||sid(verifiedHub.paymentMethod)!==method)
   throw Error('O Hub Financeiro não confirmou a saída. As linhas não foram marcadas como pagas.');
  hubConfirmed=true;
  for(const row of rows){
   if(norm(row.status)==='pago')continue;
   const history=Array.isArray(row.paymentHistory)?row.paymentHistory.slice():[];
   const paidForRow=allocations[rows.indexOf(row)];
   const transitionId='manual-paid-'+groupId;
   if(!history.some(x=>sid(x.id)===transitionId))
    history.push({id:transitionId,date,amount:paidForRow,method,at:ts,source:'manual-payment-v9588'});
   const next={...row,status:'Pago',paidAmount:paidForRow,paymentDate:date,
    paymentMethod:method,paymentHistory:history,manualPaidAtV9588:ts,updatedAt:ts};
   await saveRecord('factionPayments',next);
   const remote=await remoteRecord('factionPayments',row.id);
   if(!remotelySame(next,remote))throw Error('Baixa da linha '+sid(row.id)+' não comprovada na releitura.');
   confirmed++;
  }
  const result={groupId,paid:true,date,method,total,hubConfirmed:true,lines:rows.length,confirmed};
  state.lastResult=result;renderReceipts();return result;
 }catch(e){
  state.lastError=(hubConfirmed?'Hub confirmado, mas a baixa das linhas está incompleta. Verifique antes de reenviar. ':'')+
   (confirmed?'Linhas confirmadas: '+confirmed+'. ':'')+sid(e.message||e);
  throw Error(state.lastError);
 }finally{state.status=STATUS.idle}
}

function rowHtml(kind='product',id=makeId('fmpli')){
 const prod=kind==='product'||kind==='embalagem',trav=kind==='travetada',label=kind==='embalagem'?'Embalagem':trav?'Travetada':prod?'Produto':'Serviço extra';
 return '<div class="fm66-line panel" data-id="'+esc(id)+'" data-kind="'+esc(kind)+'" style="margin:10px 0;padding:12px;border:1px solid #e2d4de">'+
  '<div style="display:flex;justify-content:space-between;align-items:center"><b>'+label+'</b><button type="button" class="secondary fm66-remove">Remover</button></div>'+
  '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:10px;margin:10px 0">'+
  '<div class="field" style="grid-column:1/-1;min-width:0"><label>'+(prod?'Buscar produto (nome, código ou SKU)':'Vincular produto (opcional)')+'</label>'+
   '<input class="fm66-search" autocomplete="off" placeholder="Digite para localizar um modelo" aria-label="Pesquisar produto" aria-autocomplete="list" role="combobox">'+
   '<input class="fm66-product-id" type="hidden"><div class="fm66-suggestions" role="listbox" style="display:none;max-height:195px;overflow:auto;border:1px solid #ddd;border-radius:7px;background:#fff"></div>'+
   '<div class="fm66-hint sub">'+(prod?'Selecione um produto cadastrado ou marque Modelo não cadastrado.':'Vincule um modelo, informe um modelo avulso ou registre apenas travetada.')+'</div></div>'+
   ((kind==='product'||kind==='embalagem'||kind==='travetada')?'<div class="field" style="grid-column:1/-1">'+
    '<label style="display:flex;gap:6px;align-items:center"><input class="fm66-unregistered" type="checkbox" style="width:auto"> Modelo não cadastrado (informar manualmente)</label>'+
    '<div class="fm66-manual-fields" style="display:none;margin-top:6px">'+
    '<label>Nome do modelo'+(kind==='product'||kind==='embalagem'?' (obrigatório)':' (opcional)')+'</label>'+
    '<input class="fm66-manual-name" maxlength="180" placeholder="Ex.: Camisola especial, Doll de amostra">'+
    (kind==='embalagem'?'<label>Categoria para sugerir o preço de embalagem</label><select class="fm66-manual-category">'+
     '<option value="outros">Outro / valor manual</option><option value="camisola">Camisola</option>'+
     '<option value="doll">Short doll</option><option value="calcinha">Calcinha</option></select>':'')+
    '</div></div>':'')+
  (kind==='service'?'<div class="field"><label>Descrição do serviço</label><input class="fm66-desc" maxlength="220" placeholder="Retrabalho, extra..."></div>':'')+
  '<div class="field"><label>'+(trav?'Peças travetadas':'Qtd. peças')+'</label><input type="number" min="1" step="1" class="fm66-qty" value="1"></div>'+
  (trav?'<div class="field"><label>Travetadas por peça (ficha técnica)</label>'+
  '<input type="number" min="1" max="100" step="1" class="fm92-points" value="1">'+
  '<label style="display:flex;gap:5px;margin-top:5px"><input type="checkbox" class="fm92-save-points" style="width:auto">'+
  'Confirmo atualizar a ficha técnica se o número for diferente do cadastro</label>'+
  '<div class="sub fm92-point-hint">Vincule um modelo para consultar as travetadas cadastradas.</div></div>':'')+
  '<div class="field"><label>'+(trav?'Valor por travetada (R$)':'Valor unit. (R$)')+'</label><input type="number" min="0.01" step="0.01" class="fm66-unit" placeholder="Informe o valor"></div>'+
  (trav?'':'<div class="field"><label>Desconto travetada/peça (R$)</label><input type="number" min="0" step="0.01" class="fm66-discount" value="0.00" aria-label="Descontar travetada"></div>')+ 
  '<div class="field"><label>'+(trav?'Total: peças × travetadas/peça × tarifa':'Total após desconto')+'</label><input class="fm66-total" value="R$ 0,00" disabled></div></div>'+
  '<div class="field"><label>Observação desta linha (opcional)</label><input class="fm66-line-note" maxlength="700" placeholder="Ex.: travetada de 300 peças"></div>'+
  '</div>';
}
function renderProductsFor(row,query){
 const host=row.querySelector('.fm66-suggestions'),rs=searchProducts(query);
 if(!host)return;
 host.style.display='block';
 host.innerHTML=rs.map(p=>'<button type="button" class="fm66-product-option" data-product-id="'+esc(p.id)+
  '" role="option" style="display:block;width:100%;text-align:left;border:0;border-bottom:1px solid #eee;padding:8px;background:#fff;cursor:pointer">'+
  '<b>'+esc(p.name||'Produto')+'</b> <small>'+esc(p.code||p.sku||p.category||'')+'</small>'+
   (row.dataset.kind==='travetada'?'<span class="sub" style="display:block">Ficha: '+pointsPerPieceV9592(p)+' travetada(s) por peça</span>':'')+
  '<span class="sub" style="display:block">'+(row.dataset.kind==='embalagem'?(window.hlgbFactionRates9577?.embalagem?.(p)!=null?'Embalagem: '+money(window.hlgbFactionRates9577.embalagem(p)):'Sem tarifa de embalagem; informar manualmente'):(productPrice(p)!=null?'Facção cadastrada: '+money(productPrice(p)):'Sem preço de facção cadastrado'))+'</span></button>').join('')+
  (!rs.length?'<div class="sub" style="padding:8px">Nenhum produto cadastrado encontrado para esta busca.</div>':'');
}
function lineFromDom(row){
 const id=row.dataset.id,kind=row.dataset.kind,productId=row.querySelector('.fm66-product-id')?.value||'',
  quantity=row.querySelector('.fm66-qty')?.value,
  unitPrice=row.querySelector('.fm66-unit')?.value;
 return {id,kind,productId,quantity,unitPrice,description:row.querySelector('.fm66-desc')?.value||'',
  unregistered:!!row.querySelector('.fm66-unregistered')?.checked,
  manualProductName:row.querySelector('.fm66-manual-name')?.value||'',
  manualProductCategory:row.querySelector('.fm66-manual-category')?.value||'outros',
  note:row.querySelector('.fm66-line-note')?.value||'',priceOrigin:row.dataset.priceOrigin||'',
  travetaDiscountUnit:row.querySelector('.fm66-discount')?.value||'0',
   pointsPerPieceV9592:row.querySelector('.fm92-points')?.value,
   confirmProductPointsV9592:!!row.querySelector('.fm92-save-points')?.checked};
}
function recalc(){
 const root=document.getElementById('fm66-root');if(!root)return;
 let total=0;
 root.querySelectorAll('.fm66-line').forEach(row=>{
  const x=lineFromDom(row),qty=number(x.quantity),unit=number(x.unitPrice),discount=number(x.travetaDiscountUnit),
   points=row.dataset.kind==='travetada'?number(x.pointsPerPieceV9592):1,
   sum=Number.isFinite(qty)&&Number.isFinite(unit)&&Number.isFinite(discount)&&
     Number.isInteger(points)&&points>0&&qty>0&&points*unit>=discount&&discount>=0?qty*(points*unit-discount):0;
  total+=sum;row.querySelector('.fm66-total').value=money(sum);
 });
 const stored=draft?.editing?directAdjustmentsV9591(groupRows(draft.groupId)):[];
 const planned=[...root.querySelectorAll('.fm91-adjustment')].map(el=>({
  kind:el.querySelector('.fm91-kind')?.value,amount:el.querySelector('.fm91-value')?.value||0
 }));
 const oldApps=draft?.editing?groupApplicationsV9590(groupRows(draft.groupId)):[];
 const signedExisting=sumDirectCentsV9591(stored),signedNew=sumDirectCentsV9591(planned);
 const other=oldApps.reduce((x,item)=>x+cents(signedApplicationV9590(item)),0);
 const net=(cents(total)+signedExisting+signedNew+other)/100;
 const subtotal=root.querySelector('#fm91-subtotal'),minus=root.querySelector('#fm91-minus'),
  plus=root.querySelector('#fm91-plus'),cross=root.querySelector('#fm91-previous'),warning=root.querySelector('#fm91-warning');
 if(subtotal)subtotal.textContent=money(total);
 if(minus)minus.textContent='− '+money([...stored,...planned].filter(x=>x.kind==='abater').reduce((t,x)=>t+Number(x.amount||0),0));
 if(plus)plus.textContent='+ '+money([...stored,...planned].filter(x=>x.kind==='acrescentar').reduce((t,x)=>t+Number(x.amount||0),0));
 if(cross)cross.textContent=money(other/100);
 if(warning)warning.textContent=net<=0?'⚠ O total a pagar precisa ser maior que zero. Confira os abatimentos.':'';
 root.querySelector('#fm66-grand').textContent=money(net);
}
function addDirectAdjustmentRowV9591(kind='abater'){
 const host=document.getElementById('fm91-new-adjustments');if(!host)return;
 const id=makeId('fm91-ajuste');
 host.insertAdjacentHTML('beforeend','<div class="fm91-adjustment panel" data-id="'+esc(id)+'" style="padding:10px;margin:8px 0;border:1px solid #ddd;border-radius:8px">'+
  '<div style="display:flex;justify-content:space-between;align-items:center;gap:6px"><b>Ajuste de valor</b>'+
  '<button type="button" class="secondary fm91-remove">Remover ajuste não salvo</button></div>'+
  '<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">'+
  '<div class="field"><label>Tipo</label><select class="fm91-kind">'+
  '<option value="abater"'+(kind==='abater'?' selected':'')+'>➖ Abater do pagamento</option>'+
  '<option value="acrescentar"'+(kind==='acrescentar'?' selected':'')+'>➕ Acrescentar ao pagamento</option>'+
  '</select></div><div class="field"><label>Valor em R$</label>'+
  '<input class="fm91-value" type="number" min="0.01" step="0.01" placeholder="0,00"></div></div>'+
  '<div class="field"><label>Motivo / observação (obrigatório)</label>'+
  '<textarea class="fm91-reason" rows="2" maxlength="700" placeholder="Ex.: valor adiantado anteriormente, diferença da semana ou pagamento complementar"></textarea></div></div>');
 const el=host.lastElementChild;
 el.querySelector('.fm91-remove').addEventListener('click',()=>{el.remove();recalc()});
 el.querySelectorAll('input,select,textarea').forEach(input=>input.addEventListener('input',recalc));
 recalc();
}
function renderExistingDirectV9591(rows){
 const host=document.getElementById('fm91-saved-adjustments');if(!host)return;
 const entries=directAdjustmentsV9591(rows);
 host.innerHTML=entries.length?'<div class="sub" style="margin:9px 0 4px"><b>Ajustes já salvos (histórico protegido)</b></div>'+
  entries.map(x=>'<div class="sub" style="border-bottom:1px solid #ddd;padding:5px 0">'+
   (x.kind==='abater'?'➖ Abatimento ':'➕ Acréscimo ')+
   '<b>'+money(x.amount)+'</b> · '+esc(x.reason)+' · '+esc(sid(x.createdAt).slice(0,10))+'</div>').join(''):'';
 recalc();
}
function syncPointHintV9592(row,p){
 if(row.dataset.kind!=='travetada')return;
 const field=row.querySelector('.fm92-points'),hint=row.querySelector('.fm92-point-hint'),check=row.querySelector('.fm92-save-points');
 if(!field||!hint)return;
 if(!p){hint.textContent='Sem modelo: cálculo avulso. Nenhuma ficha será alterada.';if(check)check.checked=false;return}
 const stored=pointsPerPieceV9592(p),entered=number(field.value);
 hint.textContent=stored===entered&&stored>0?'✓ Ficha: '+stored+' travetada(s) por peça.':
  'Ficha atual: '+stored+' por peça. Informe a quantidade correta e confirme a atualização para este modelo.';
}
function refreshFactionDiscountV9592(row,force=false){
 if(row?.dataset?.kind!=='product')return;
 const p=productDirectory().find(x=>sid(x.id)===sid(row.querySelector('.fm66-product-id')?.value));
 const picked=factionDirectory().find(x=>norm(x.name)===norm(document.getElementById('fm66-faction')?.value));
 const master=arr('factionMasters').find(x=>sid(x.id)===sid(picked?.id));
 const discount=row.querySelector('.fm66-discount'),unit=number(row.querySelector('.fm66-unit')?.value),hint=row.querySelector('.fm66-hint');
 if(!p||!discount||(!force&&row.dataset.discountOriginV9592==='manual'))return;
 const calc=autoTravetaV9592(p,master);
 if(calc.applies&&calc.perPiece!=null&&calc.points>0&&calc.perPiece<=unit){
  discount.value=calc.perPiece.toFixed(2);row.dataset.discountOriginV9592='automatic';
  if(hint)hint.textContent='✓ NÃO traveta: '+calc.points+' × '+money(calc.rate)+' = '+
    money(calc.perPiece)+' de desconto por peça.';
 }else{
  discount.value='0.00';row.dataset.discountOriginV9592='automatic';
  if(hint)hint.textContent=master?.doesTraveta===false?
   (!calc.points?'⚠ Ficha sem travetadas: cadastre antes do desconto.':
    calc.rate==null?'⚠ Preço da travetada não cadastrado.':
    '⚠ Desconto superior à mão de obra: confira preço/tarifa.'):
   master?.doesTraveta===true?'Facção faz travetada: sem desconto.':
    'Informe no cadastro da facção se faz travetada para desconto automático.';
 }
 recalc();
}

function addLine(kind='product',existingRow=null){
 const host=document.getElementById('fm66-lines');if(!host)return;
 host.insertAdjacentHTML('beforeend',rowHtml(kind,existingRow?.id||makeId('fmpli')));
 const row=host.lastElementChild;
 row.querySelector('.fm66-search').addEventListener('focus',()=>renderProductsFor(row,row.querySelector('.fm66-search').value));
 row.querySelector('.fm66-search').addEventListener('click',()=>renderProductsFor(row,row.querySelector('.fm66-search').value));
 row.querySelector('.fm66-search').addEventListener('keydown',e=>{
  if(e.key==='Escape'){row.querySelector('.fm66-suggestions').style.display='none';return}
  if(e.key==='Enter'){
   const first=row.querySelector('.fm66-product-option');
   if(first){e.preventDefault();first.click()}
  }
 });
 row.querySelector('.fm66-search').addEventListener('input',e=>{
  row.querySelector('.fm66-product-id').value='';
  row.querySelector('.fm66-hint').textContent='Selecione o modelo cadastrado ou marque Modelo não cadastrado.';
  renderProductsFor(row,e.target.value);
 });
 row.querySelector('.fm66-suggestions').addEventListener('click',e=>{
  const option=e.target.closest('button[data-product-id]');if(!option)return;
  const p=productDirectory().find(x=>sid(x.id)===sid(option.dataset.productId));if(!p)return;
  row.querySelector('.fm66-product-id').value=sid(p.id);
  if(row.dataset.kind==='travetada'){
   const points=row.querySelector('.fm92-points'),stored=pointsPerPieceV9592(p);
   if(points)points.value=stored>0?String(stored):'1';
   const check=row.querySelector('.fm92-save-points');if(check)check.checked=false;
   syncPointHintV9592(row,p);
  }
  const manualCheck=row.querySelector('.fm66-unregistered');
  if(manualCheck){manualCheck.checked=false;row.querySelector('.fm66-manual-fields').style.display='none'}
  row.querySelector('.fm66-search').disabled=false;
  row.querySelector('.fm66-search').value=p.name||'';
  row.querySelector('.fm66-suggestions').style.display='none';
  const packing=row.dataset.kind==='embalagem',traveta=row.dataset.kind==='travetada',
   picked=factionDirectory().find(x=>norm(x.name)===norm(document.getElementById('fm66-faction')?.value)),
   master=arr('factionMasters').find(x=>sid(x.id)===sid(picked?.id)),
   price=packing?window.hlgbFactionRates9577?.embalagem?.(p):traveta?travetaUnitV9592(master):productPrice(p),
   unit=row.querySelector('.fm66-unit');
  row.dataset.priceOrigin=price!=null?(packing?'tabela-embalagem':traveta?'tabela-travetada':'ficha-tecnica'):'manual';
  if(price!=null){unit.value=Number(price).toFixed(2);
   row.querySelector('.fm66-hint').textContent=packing?'Tarifa de embalagem sugerida.':
    traveta?'Tarifa por ponto de travetada sugerida. Peças × pontos/peça × tarifa.':
    'Valor da facção preenchido pela ficha. Você pode alterar.'}
  else{unit.value='';row.querySelector('.fm66-hint').textContent=packing?'Sem tarifa de embalagem. Informe manualmente.':
   traveta?'Sem tarifa de travetada. Configure a tabela ou informe um valor por ponto.':
   'Sem valor de facção cadastrado. Informe manualmente.'}
  const d=row.querySelector('.fm66-discount');
  if(d)refreshFactionDiscountV9592(row,true);
  recalc();
 });
 const manualCheck=row.querySelector('.fm66-unregistered');
 if(manualCheck){
  const area=row.querySelector('.fm66-manual-fields'),name=row.querySelector('.fm66-manual-name'),
   category=row.querySelector('.fm66-manual-category'),lookup=row.querySelector('.fm66-search'),unit=row.querySelector('.fm66-unit');
  manualCheck.addEventListener('change',()=>{
   area.style.display=manualCheck.checked?'block':'none';
   lookup.disabled=manualCheck.checked;
   if(manualCheck.checked){
    row.querySelector('.fm66-product-id').value='';lookup.value='';
    row.querySelector('.fm66-suggestions').style.display='none';
    if(row.dataset.kind==='travetada'){
     const points=row.querySelector('.fm92-points');if(points)points.value='1';
     syncPointHintV9592(row,null);
    }
    if(row.dataset.kind==='embalagem'){
     unit.value='';
     row.querySelector('.fm66-hint').textContent='Modelo avulso: informe nome, categoria e valor. Não será cadastrado no estoque.';
    }else if(row.dataset.kind==='product'){
     unit.value='';
     row.querySelector('.fm66-hint').textContent='Modelo avulso para pagamento da facção: informe o nome da peça e o valor da mão de obra. Não exige preço de venda ao cliente e não cadastra estoque ou nota.';
    }else row.querySelector('.fm66-hint').textContent='Travetada: informe o modelo se desejar (opcional).';
    row.dataset.priceOrigin='manual-avulso';
   }
   recalc();
  });
  name?.addEventListener('input',recalc);
  category?.addEventListener('change',()=>{
   if(!manualCheck.checked)return;
   const price=category.value==='outros'?null:window.hlgbFactionRates9577?.embalagem?.({name:category.value});
   unit.value=price==null?'':Number(price).toFixed(2);
   row.dataset.priceOrigin=price==null?'manual-avulso':'tabela-embalagem-avulso';
   recalc();
  });
 }
 row.querySelector('.fm66-remove').addEventListener('click',()=>{
  if(existingRow){
   const reason=window.prompt?.('Motivo para retirar este produto do pagamento (obrigatório):','');
   if(reason==null)return;
   if(sid(reason).trim().length<5){window.alert?.('Informe um motivo de pelo menos 5 caracteres.');return}
   if(!draft||!Array.isArray(draft.removals)){window.alert?.('Reabra a edição antes de remover.');return}
   draft.removals.push({id:sid(existingRow.id),reason:sid(reason).trim(),description:sid(existingRow.description)});
   row.remove();renderRemovedLinesV9590();recalc();
  }else{row.remove();recalc()}
 });
 row.querySelectorAll('.fm66-qty,.fm66-unit,.fm66-discount,.fm92-points').forEach(inp=>inp.addEventListener('input',()=>{
  if(inp.classList.contains('fm66-unit'))row.dataset.priceOrigin='manual';
  if(inp.classList.contains('fm66-discount'))row.dataset.discountOriginV9592='manual';
  if(inp.classList.contains('fm92-points')){
   const p=productDirectory().find(x=>sid(x.id)===sid(row.querySelector('.fm66-product-id')?.value));
   syncPointHintV9592(row,p);
  }
  recalc();
 }));

 if(existingRow){
  row.dataset.priceOrigin=sid(existingRow.priceOriginV9566||'manual');
  const p=productDirectory().find(x=>sid(x.id)===sid(existingRow.productId));
  row.querySelector('.fm66-product-id').value=sid(existingRow.productId||'');
  row.querySelector('.fm66-search').value=p?.name||(!existingRow.manualProductNameV9589?sid(existingRow.description||''):'');
  if(kind==='service'&&row.querySelector('.fm66-desc'))row.querySelector('.fm66-desc').value=sid(existingRow.description);
  row.querySelector('.fm66-qty').value=sid(existingRow.quantity||1);
  row.querySelector('.fm66-unit').value=Number(existingRow.unitPrice||0).toFixed(2);
  const discount=row.querySelector('.fm66-discount');
  if(discount)discount.value=Number(existingRow.travetaDiscountUnitV9577||0).toFixed(2);
  if(kind==='travetada'){
   const points=row.querySelector('.fm92-points');
   if(points)points.value=String(existingRow.travetaPointsPerPieceV9592||
     (p&&pointsPerPieceV9592(p))||1);
   syncPointHintV9592(row,p);
  }else if(kind==='product')row.dataset.discountOriginV9592='manual';
  row.querySelector('.fm66-line-note').value=sid(existingRow.manualLineNoteV9566||'');
  if(existingRow.manualProductNameV9589&&row.querySelector('.fm66-unregistered')){
   const check=row.querySelector('.fm66-unregistered'),area=row.querySelector('.fm66-manual-fields');
   check.checked=true;area.style.display='block';
   row.querySelector('.fm66-search').disabled=true;row.querySelector('.fm66-search').value='';
   row.querySelector('.fm66-product-id').value='';
   row.querySelector('.fm66-manual-name').value=sid(existingRow.manualProductNameV9589);
   const cat=row.querySelector('.fm66-manual-category');
   if(cat)cat.value=sid(existingRow.manualProductCategoryV9589||'outros');
  }
  const remove=row.querySelector('.fm66-remove');
  if(remove)remove.title='Remover este produto da cobrança, com motivo e preservação no histórico.';
 }else if(kind==='travetada'){
  const picked=factionDirectory().find(x=>norm(x.name)===norm(document.getElementById('fm66-faction')?.value));
  const master=arr('factionMasters').find(x=>sid(x.id)===sid(picked?.id));
  const rate=window.hlgbFactionRates9577?.traveta?.(master);
  if(rate!=null&&Number(rate)>0){
   row.querySelector('.fm66-unit').value=Number(rate).toFixed(2);
   row.dataset.priceOrigin='tabela-travetada';
  }
  syncPointHintV9592(row,null);
 }
 recalc();
}
function renderRemovedLinesV9590(){
 const host=document.getElementById('fm90-removed-lines');if(!host)return;
 const removed=draft?.removals||[];
 host.innerHTML=removed.length?'<div class="sub" style="margin:5px 0"><b>Produtos retirados nesta edição</b> — serão cancelados quando salvar:</div>'+
  removed.map((r,i)=>'<div class="panel" style="margin:4px 0;padding:8px"><b>'+esc(r.description)+'</b> · '+esc(r.reason)+
   ' <button type="button" class="secondary fm90-undo" data-index="'+i+'">Desfazer</button></div>').join(''):'';
 host.querySelectorAll('.fm90-undo').forEach(btn=>btn.addEventListener('click',()=>{
  const i=Number(btn.dataset.index),item=draft?.removals?.splice(i,1)?.[0];
  if(item){const original=groupRows(draft.groupId).find(x=>sid(x.id)===sid(item.id));
   if(original)addLine(sid(original.manualKindV9566||'product'),original);
   renderRemovedLinesV9590();
  }
 }));
}
function renderFactionList(q){
 const host=document.getElementById('fm66-faction-suggestions');if(!host)return;
 const mode=document.getElementById('fm66-mode')?.value||'faccao',rows=searchFactions(q,mode);
 host.style.display='block';
 host.innerHTML=rows.map(f=>'<button type="button" role="option" class="fm66-faction-option" data-faction="'+esc(f.name)+
  '" style="display:block;width:100%;text-align:left;background:white;border:0;border-bottom:1px solid #eee;padding:9px;cursor:pointer">'+
  '<b>'+esc(f.name)+'</b> <small>'+esc(f.source)+'</small></button>').join('')+
  (!rows.length?'<div class="sub" style="padding:8px">'+(mode==='embalagem'?
   'Nenhuma embaladeira cadastrada. Escolha Embaladeira no cadastro de facções.':
   mode==='travetada'?'Nenhum travetador cadastrado. Em Cadastros → Facções, selecione a atividade Travetada para essa pessoa.':
   'Nenhuma facção de costura encontrada. Cadastre em Cadastros → Facções.')+'</div>':'');
}
function formData(){
 const root=document.getElementById('fm66-root');if(!root)throw Error('Formulário não carregado.');
 const get=id=>root.querySelector('#'+id)?.value||'';
 return {factionName:get('fm66-faction'),serviceMode:get('fm66-mode')||'faccao',date:get('fm66-date'),status:get('fm66-status'),
  method:get('fm66-method'),note:get('fm66-note'),manualDeliveryDateV9875:get('fm9875-delivery'),manualDeliveryConfirmedV9875:root.querySelector('#fm9875-confirm')?.checked===true,lines:[...root.querySelectorAll('.fm66-line')].map(lineFromDom),
   directAdjustmentsV9591:[...root.querySelectorAll('.fm91-adjustment')].map(el=>({
    id:sid(el.dataset.id),kind:el.querySelector('.fm91-kind')?.value||'',
    amount:el.querySelector('.fm91-value')?.value||'',reason:el.querySelector('.fm91-reason')?.value||''
   }))};
}
function receiptSummary(){
 const host=document.getElementById('fm66-pdf-summary'),file=document.getElementById('fm66-pdf')?.files?.[0];if(!host)return;
 host.textContent=file?'Selecionado: '+file.name+' ('+Math.ceil(file.size/1024)+' KB). Será armazenado com o pagamento.':'PDF opcional, até 750 KB. Não altera o status automaticamente.';
}
function modalHtml(){
 const today=stamp(),tariffs=window.hlgbFactionRates9577?.rates?.()||{embalagem:{camisola:.25,doll:.25,calcinha:.15},travetaUnit:null};
 return '<div id="fm66-root" style="max-width:100%;overflow-x:hidden">'+
  '<div class="sub">Escolha Facção, Embalagem ou Travetada. Para pagar mão de obra de uma peça ainda não cadastrada, clique + Produto e marque Modelo não cadastrado; informe nome, quantidade e valor da facção, sem exigir preço de venda ao cliente. A peça avulsa não cria nota nem entra no catálogo/estoque.</div>'+
  '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin-top:12px">'+
  '<div class="field" style="grid-column:1/-1"><label for="fm66-mode">Atividade do pagamento</label><div id="fm66-mode-shortcuts" style="display:flex;flex-wrap:wrap;gap:6px;margin:4px 0 8px"><button type="button" class="secondary" data-fm66-mode="faccao">Facção / Costura</button><button type="button" class="secondary" data-fm66-mode="embalagem">Embalagem</button><button type="button" class="secondary" data-fm66-mode="travetada">Travetada</button></div><select id="fm66-mode"><option value="faccao">Facção / Costura</option><option value="embalagem">Embalagem</option><option value="travetada">Travetada (serviço exclusivo)</option></select></div>'+ 
  '<div class="field"><label>Facção, embaladeira ou travetador</label><input id="fm66-faction" role="combobox" aria-label="Buscar facção ou embaladeira" autocomplete="off" aria-autocomplete="list" placeholder="Busque a pessoa cadastrada">'+
  '<div id="fm66-faction-suggestions" role="listbox" style="display:none;max-height:180px;overflow-y:auto;border:1px solid #ddd;border-radius:7px;background:white"></div></div>'+
  '<div class="field"><label>Data</label><input type="date" id="fm66-date" value="'+today+'"></div>'+
  '<div class="field"><label>Status</label><select id="fm66-status"><option>Pendente</option><option>Pago</option></select></div>'+
  '<div class="field"><label>Forma de pagamento</label><input id="fm66-method" placeholder="Pix, dinheiro, transferência"></div></div>'+
  '<div style="display:flex;justify-content:space-between;align-items:center;flex-wrap:wrap;gap:10px;margin:16px 0 6px"><b>Produtos / serviços</b>'+
  '<div class="toolbar" style="display:flex;flex-wrap:wrap;gap:6px"><button class="secondary" id="fm66-add-product" type="button">+ Produto</button>'+ 
  '<button class="secondary" id="fm66-add-embalagem" type="button" style="display:none">+ Embalagem</button>'+
  '<button class="secondary" id="fm66-add-traveta" type="button">+ Travetada</button>'+
  '<button class="secondary" id="fm66-add-service" type="button">+ Outro serviço</button>'+ 
  '<button class="secondary" id="fm66-price-table" type="button">⚙️ Preços embalagem/travetada</button></div></div>'+
  '<div id="fm66-lines"></div><div id="fm90-removed-lines" aria-live="polite"></div>'+
   '<div id="fm91-direct-panel" class="panel" style="margin:12px 0;padding:12px;border:1px solid #d6b8cb;border-radius:10px">'+
   '<b>➖ Abater / ➕ Acrescentar valor neste pagamento</b>'+
   '<p class="sub" style="margin:6px 0">Ajuste manual direto no total do avulso, antes de pagar. Use para adiantamento, desconto, valor faltante ou diferença combinada. Cada ajuste precisa de motivo.</p>'+
   '<div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0">'+
   '<button class="secondary" id="fm91-add-minus" type="button">➖ Abater valor</button>'+
   '<button class="secondary" id="fm91-add-plus" type="button">➕ Acrescentar valor</button></div>'+
   '<div id="fm91-saved-adjustments"></div><div id="fm91-new-adjustments"></div>'+
   '<div class="sub" style="margin-top:8px">Produtos/serviços: <b id="fm91-subtotal">R$ 0,00</b> · Abatimentos: <b id="fm91-minus">R$ 0,00</b> · Acréscimos: <b id="fm91-plus">R$ 0,00</b></div>'+
   '<div class="sub">Acertos anteriores já aplicados: <b id="fm91-previous">R$ 0,00</b></div>'+
   '<div class="sub" id="fm91-warning" role="status"></div></div>'+
  '<div id="fm66-rates-inline" class="panel" style="padding:12px;margin:12px 0;display:none"><b>⚙️ Tabela de serviços</b>'+
  '<p class="sub">Valores aplicados nos próximos lançamentos. A travetada tem uma taxa própria; nenhuma nota antiga será modificada.</p>'+
  '<div class="grid" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:7px">'+
  [['packCamisolaV9577','Camisola (R$/peça)',tariffs.embalagem.camisola],['packDollV9577','Doll (R$/peça)',tariffs.embalagem.doll],['packCalcinhaV9577','Calcinha (R$/peça)',tariffs.embalagem.calcinha],['travetaUnitValue','Travetada (R$/ponto)',tariffs.travetaUnit]].map(([k,label,value])=>
  '<div class="field"><label>'+esc(label)+'</label><input class="fm77-rate" data-rate="'+k+'" type="number" min="0" step="0.01" value="'+(value==null?'':Number(value).toFixed(2))+'"></div>').join('')+
  '</div><button class="secondary" id="fm66-save-rates" type="button">☁️ Salvar tabela de preços</button><div id="fm66-rates-message" role="status" class="sub"></div></div>'+
  '<div class="field" style="margin-top:12px"><label>Observação geral</label><textarea id="fm66-note" rows="2" maxlength="1500" placeholder="Ex.: serviço extra ou acerto combinado"></textarea></div>'+
  '<div class="panel" style="margin-top:12px;padding:10px"><label for="fm66-pdf"><b>📎 Comprovante de pagamento (PDF)</b></label>'+
  '<input id="fm66-pdf" type="file" accept=".pdf,application/pdf">'+
  '<div id="fm66-pdf-summary" class="sub">PDF opcional, até 750 KB. Salvo com o lançamento e disponível depois para baixar.</div></div>'+
  '<div style="margin:12px 0;font-size:18px;font-weight:700">Total: <span id="fm66-grand">R$ 0,00</span></div>'+
  '<div id="fm66-feedback" role="status" class="sub"></div><button type="button" class="primary modalSave">☁️ Salvar pagamento avulso</button></div>';
}
function openForm(groupId='',options={}){
 if(typeof window.openModal!=='function'&&typeof openModal!=='function')return false;
 const editing=!!sid(groupId),stored=editing?assertGroup(groupId):[];
 if(editing&&groupState(stored)!=='Pendente')throw Error('Apenas lançamentos pendentes podem ter valores editados. Pagamentos já baixados exigem conferência contábil.');
 draft=editing?{groupId:sid(groupId),editing:true,createdAt:stored[0].createdAt||new Date().toISOString(),receipt:stored.find(x=>x.receiptPdfV9566)?.receiptPdfV9566||null,
  removals:[],editAttemptId:makeId('faction-edit')}:
  {groupId:makeId('faction-manual'),createdAt:new Date().toISOString(),receipt:null};
 const scope=options.deliveryScope9875;
 if(scope){if(editing||window.__HLGB_AUTH_READY!==true||typeof window.hlgbFactionAcertoUnified95102?.validateDeliveryScope!=='function'||!window.hlgbFactionAcertoUnified95102.validateDeliveryScope(scope))throw Error('Acerto semanal mudou. Reabra a conferência.');draft.deliveryScope9875={masterId:sid(scope.masterId),weekStart:sid(scope.weekStart),name:sid(scope.name)};}
 state.opened++;
 const open=window.openModal||openModal;
 open(editing?'Editar pagamento avulso pendente':'Pagamento avulso — facção, embalagem ou travetada',modalHtml(),async()=>{
  const btn=document.querySelector('#fm66-root .modalSave'),feedback=document.getElementById('fm66-feedback');
  if(btn){btn.disabled=true;btn.textContent='☁️ Salvando…'}
  if(feedback)feedback.textContent='Confirmando os registros na nuvem...';
  try{
   const input=formData(),file=document.getElementById('fm66-pdf')?.files?.[0],receipt=await readReceipt(file);
   if(draft?.deliveryScope9875&&!window.hlgbFactionAcertoUnified95102?.validateDeliveryScope(draft.deliveryScope9875))throw Error('Acerto semanal mudou. Nenhuma inclusão enviada. Reabra a conferência.');
   if(editing)await saveGroupEdits(groupId,input,receipt,draft?.removals||[]);else await persistDraft(input,receipt);
   if(typeof window.closeModal==='function')window.closeModal();else if(typeof closeModal==='function')closeModal();
   try{window.renderFactionPayments?.()}catch(_){}
   try{window.renderHubFinance?.()}catch(_){}
   renderReceipts();
   return true;
  }catch(e){
   const message=sid(e.message||e);
   if(feedback)feedback.textContent='⚠ '+message;
   // ACK inconclusivo ou conflito real: bloquear novo clique no MESMO envio.
   // A pessoa pode conferir o registro na nuvem e reabrir uma nova edição.
   const needsReview=(editing||!!draft?.deliveryScope9875)&&/nuvem recebeu|nuvem devolveu valores diferentes|releitura ainda não confirmou|não coincidiram/i.test(message);
   if(btn){
    btn.disabled=needsReview;
    btn.textContent=needsReview?'⚠ Confira na nuvem antes de tentar novamente':
     editing?'☁️ Salvar alterações':'☁️ Salvar pagamento avulso';
   }
   return false;
  }
 });
 const faction=document.getElementById('fm66-faction');
 if(faction){
  faction.addEventListener('focus',()=>{if(!faction.readOnly)renderFactionList(faction.value)});
  faction.addEventListener('click',()=>{if(!faction.readOnly)renderFactionList(faction.value)});
  faction.addEventListener('input',()=>renderFactionList(faction.value));
  faction.addEventListener('keydown',e=>{
   if(e.key==='Escape'){document.getElementById('fm66-faction-suggestions').style.display='none';return}
   if(e.key==='Enter'){
    const first=document.querySelector('#fm66-faction-suggestions [data-faction]');
    if(first){e.preventDefault();first.click()}
   }
  });
  document.getElementById('fm66-faction-suggestions')?.addEventListener('click',e=>{
   const b=e.target.closest('button[data-faction]');if(!b)return;faction.value=b.dataset.faction;
   document.getElementById('fm66-faction-suggestions').style.display='none';
   if(document.getElementById('fm66-mode')?.value==='faccao')
    document.querySelectorAll('#fm66-lines .fm66-line[data-kind="product"]').forEach(row=>refreshFactionDiscountV9592(row,true));
   if(document.getElementById('fm66-mode')?.value==='travetada'){
    const person=factionDirectory().find(x=>norm(x.name)===norm(faction.value));
    const master=arr('factionMasters').find(x=>sid(x.id)===sid(person?.id));
    const rate=window.hlgbFactionRates9577?.traveta?.(master);
    if(rate!=null&&Number(rate)>0){
     document.querySelectorAll('#fm66-lines .fm66-line[data-kind="travetada"]').forEach(row=>{
      const unit=row.querySelector('.fm66-unit');
      if(unit&&(!unit.value||row.dataset.priceOrigin==='tabela-travetada')){
       unit.value=Number(rate).toFixed(2);row.dataset.priceOrigin='tabela-travetada';
      }
     });
     recalc();
    }
   }
  });
 }
 document.getElementById('fm66-add-product')?.addEventListener('click',()=>addLine('product'));
 document.getElementById('fm66-add-traveta')?.addEventListener('click',()=>addLine('travetada'));
 document.getElementById('fm66-add-embalagem')?.addEventListener('click',()=>addLine('embalagem'));
 document.getElementById('fm66-price-table')?.addEventListener('click',()=>{
  const el=document.getElementById('fm66-rates-inline');if(el)el.style.display=el.style.display==='none'?'block':'none';
 });
 document.getElementById('fm66-save-rates')?.addEventListener('click',async()=>{
  const host=document.getElementById('fm66-rates-inline'),btn=host?.querySelector('#fm66-save-rates'),feedback=host?.querySelector('#fm66-rates-message');
  if(!btn)return;btn.disabled=true;if(feedback)feedback.textContent='Salvando tabela no servidor…';
  const data={};host.querySelectorAll('[data-rate]').forEach(x=>data[x.dataset.rate]=x.value);
  try{
   if(typeof window.hlgbFactionRates9577?.save!=='function')throw Error('Módulo de preços ainda não carregou.');
   await window.hlgbFactionRates9577.save(data);
   if(feedback)feedback.textContent='✓ Tabela de embalagem e travetada salva na nuvem.';
  }catch(err){if(feedback)feedback.textContent='⚠ '+sid(err?.message||err)}
  finally{btn.disabled=false}
 });
 const activity=document.getElementById('fm66-mode');let previousMode='faccao';
 const modeButtons=()=>document.querySelectorAll('#fm66-mode-shortcuts [data-fm66-mode]');
 const syncModes=()=>{for(const b of modeButtons()){b.disabled=!!activity?.disabled;b.setAttribute('aria-pressed',String(b.dataset.fm66Mode===activity?.value));b.className=b.dataset.fm66Mode===activity?.value?'primary':'secondary'}};
 for(const b of modeButtons())b.addEventListener('click',()=>{if(!activity||activity.disabled||activity.value===b.dataset.fm66Mode)return;activity.value=b.dataset.fm66Mode;activity.dispatchEvent(new Event('change',{bubbles:true}))});
 activity?.addEventListener('change',e=>{
  const mode=e.target.value,host=document.getElementById('fm66-lines');
  if(e.target.disabled||!['faccao','embalagem','travetada'].includes(mode)){e.target.value=previousMode;syncModes();return}
  if(mode===previousMode)return;
  const filled=!!faction?.value.trim()||Array.from(host?.querySelectorAll('.fm66-line')||[]).some(row=>{const v=lineFromDom(row);return !!(v.productId||v.manualProductName||v.description||v.note||Number(v.quantity)!==1||v.unregistered||row.dataset.priceOrigin==='manual'||Number(v.travetaDiscountUnit)>0)});
  if(filled&&!window.confirm('Trocar a atividade limpa a pessoa e os itens ainda não salvos deste formulário. Continuar?')){e.target.value=previousMode;syncModes();return}
  previousMode=mode;
  if(host)host.replaceChildren();
  if(faction)faction.value='';
  const suggestions=document.getElementById('fm66-faction-suggestions');if(suggestions){suggestions.style.display='none';suggestions.replaceChildren()}
  syncModes();
  document.getElementById('fm66-add-product').style.display=mode==='faccao'?'':'none';
  document.getElementById('fm66-add-traveta').style.display=mode==='embalagem'?'none':'';
  document.getElementById('fm66-add-service').style.display=mode==='faccao'?'':'none';
  document.getElementById('fm66-add-embalagem').style.display=mode==='embalagem'?'':'none';
  addLine(mode==='embalagem'?'embalagem':mode==='travetada'?'travetada':'product');
 });
 document.getElementById('fm66-add-service')?.addEventListener('click',()=>addLine('service'));
 document.getElementById('fm66-pdf')?.addEventListener('change',receiptSummary);
 document.getElementById('fm91-add-minus')?.addEventListener('click',()=>addDirectAdjustmentRowV9591('abater'));
 document.getElementById('fm91-add-plus')?.addEventListener('click',()=>addDirectAdjustmentRowV9591('acrescentar'));
 if(editing){
  const first=stored[0],mode=sid(first.serviceModeV9577||'faccao');
  document.getElementById('fm66-mode').value=mode;
  document.getElementById('fm66-mode').disabled=true;
  document.getElementById('fm66-faction').value=sid(first.factionName);
  document.getElementById('fm66-date').value=sid(first.scheduledPaymentDate||stamp());
  document.getElementById('fm66-status').value='Pendente';
  document.getElementById('fm66-status').disabled=true;
  document.getElementById('fm66-method').value=sid(first.paymentMethod||'');
  document.getElementById('fm66-note').value=sid(first.observation||'');
  const packaging=mode==='embalagem';
  document.getElementById('fm66-add-product').style.display=mode==='faccao'?'':'none';
  document.getElementById('fm66-add-traveta').style.display=packaging?'none':'';
  document.getElementById('fm66-add-service').style.display=mode==='faccao'?'':'none';
  document.getElementById('fm66-add-embalagem').style.display=packaging?'':'none';
  for(const row of activeGroupRowsV9590(stored))addLine(sid(row.manualKindV9566||'product'),row);
   renderExistingDirectV9591(stored);
  if(draft.receipt){
   const summary=document.getElementById('fm66-pdf-summary');
   if(summary)summary.textContent='Comprovante existente: '+sid(draft.receipt.name)+'. Será preservado. Não envie outro PDF.';
   const file=document.getElementById('fm66-pdf');if(file)file.disabled=true;
  }
  const btn=document.querySelector('#fm66-root .modalSave');if(btn)btn.textContent='☁️ Salvar alterações';
  const info=document.getElementById('fm66-feedback');if(info)info.textContent='Para retirar um produto lançado por engano, clique em Remover e informe o motivo. O registro será cancelado (não apagado) quando salvar. Você também pode desfazer a retirada antes de salvar.';
 }else addLine('product');
 const linked=editing?activeGroupRowsV9590(stored).find(r=>r.manualDeliveryDateV9875):null;
 if(scope||linked){
  const root=document.getElementById('fm66-root'),box=document.createElement('div');box.className='panel';
  box.innerHTML='<b>Entrega avulsa registrada no acerto semanal</b><p class="sub">Confirme a data real de recebimento de todas as peças deste avulso. A data de pagamento acima é independente. Não altera estoque nem o histórico físico de pedidos.</p><label>Data real da entrega avulsa <input type="date" id="fm9875-delivery" aria-label="Data real da entrega avulsa" value="'+esc(linked?.manualDeliveryDateV9875||'')+'"></label><label style="display:block"><input type="checkbox" id="fm9875-confirm" style="width:auto"> Confirmei que todas as peças deste avulso foram entregues nessa data</label>';
  root.prepend(box);
  if(linked)document.getElementById('fm9875-delivery').disabled=true;
  if(scope){const d=document.getElementById('fm9875-delivery');d.min=scope.weekStart;d.max=new Date(Date.parse(scope.weekStart+'T00:00:00Z')+6*86400000).toISOString().slice(0,10);document.getElementById('fm66-faction').value=scope.name;document.getElementById('fm66-status').value='Pendente';document.getElementById('fm66-status').disabled=true;document.getElementById('fm66-mode').disabled=true;}
  document.getElementById('fm66-faction').readOnly=true;
 }
 previousMode=activity?.value||'faccao';syncModes();
 return true;
}
function receiptGroups(){
 const groups=new Map();
 for(const r of arr('factionPayments')){
  if(!r?.manualGroupId||!r?.manual)continue;
  const id=sid(r.manualGroupId),cur=groups.get(id)||{id,factionName:r.factionName,
   date:r.scheduledPaymentDate||'',paidDate:'',status:'Pendente',serviceMode:r.serviceModeV9577||'faccao',
   receipt:null,recordId:sid(r.id),total:0,items:0,rows:[],updatedAt:''};
  if(!isCanceledV9590(r)){cur.total+=Number(r.value)||0;cur.items++}
  cur.rows.push(r);
  if(r.receiptPdfV9566?.base64){cur.receipt=r.receiptPdfV9566;cur.recordId=sid(r.id)}
  if(sid(r.updatedAt)>cur.updatedAt)cur.updatedAt=sid(r.updatedAt);
  groups.set(id,cur);
 }
 for(const group of groups.values()){
  group.status=groupState(group.rows);
  const active=activeGroupRowsV9590(group.rows),first=active[0];
  // A cancelled line is retained for audit but must not decide the active payee or date.
  if(first){group.factionName=first.factionName;group.serviceMode=first.serviceModeV9577||'faccao';}
  const dates=new Set(active.map(x=>sid(group.status==='Pago'?x.paymentDate:x.scheduledPaymentDate)));
  const date=dates.size===1?[...dates][0]:'';
  group.dateEvidence=active.length&&validDate(date)?'consistent':active.length?'review':'cancelled';
  group.paidDate=group.status==='Pago'&&group.dateEvidence==='consistent'?date:'';
  group.date=active.length?(group.dateEvidence==='consistent'?date:''):sid(group.rows[0]?.scheduledPaymentDate);
  group.nominal=Math.round(group.total*100)/100;
  group.applications=groupApplicationsV9590(group.rows);
  group.corrections=groupCorrectionsV9590(group.rows);
  group.directAdjustments=directAdjustmentsV9591(group.rows);
  group.total=netGroupV9590(group.rows);
  group.adjustmentBalance=group.corrections.reduce((sum,x)=>sum+
   cents(x.kind==='a_mais'?-correctionRemainingV9590(x):correctionRemainingV9590(x)),0)/100;
 }
 return [...groups.values()].sort((a,b)=>sid(b.date).localeCompare(sid(a.date))||
  sid(b.updatedAt).localeCompare(sid(a.updatedAt)));
}

/* PDF detalhado: gerador local, sem CDN, sem baixar comprovantes dentro
 * do resumo e sem qualquer mutação de dados. Fonte Courier/WinAnsi permite
 * copiar o texto no PDF; suporta múltiplas páginas e observações extensas. */
function pdfEncode1252V9590(str){
 const fixes={'€':128,'‚':130,'ƒ':131,'„':132,'…':133,'†':134,'‡':135,'ˆ':136,'‰':137,
  'Š':138,'‹':139,'Œ':140,'Ž':142,'‘':145,'’':146,'“':147,'”':148,'•':149,'–':150,
  '—':151,'˜':152,'™':153,'š':154,'›':155,'œ':156,'ž':158,'Ÿ':159};
 let out='';
 for(const c of sid(str).replace(/[\r\n\t]/g,' ')){
  const k=c.charCodeAt(0);out+=k<=255?c:(fixes[c]!=null?String.fromCharCode(fixes[c]):'?');
 }
 return out;
}
function pdfEscapeV9590(value){
 return pdfEncode1252V9590(value).replace(/[\\()]/g,c=>'\\'+c);
}
function pdfWrapV9590(value,max=93){
 const result=[];
 for(const paragraph of sid(value).split(/\r?\n/)){
  let words=paragraph.trim().split(/\s+/).filter(Boolean);
  if(!words.length){result.push('');continue}
  let line='';
  for(let word of words){
   while(word.length>max){if(line){result.push(line);line=''}result.push(word.slice(0,max));word=word.slice(max)}
   if(line&&line.length+1+word.length>max){result.push(line);line=word}
   else line+=(line?' ':'')+word;
  }
  if(line)result.push(line);
 }
 return result;
}
/* v95.99: PDF de acerto claro. A apresentação consulta dados existentes, não grava valores.
 * Ajustes após pagamento (a mais / a menos) NÃO são somados outra vez à cobrança original. */
function summaryLinesV9590(groupId){
 const all=assertGroup(groupId),group=receiptGroups().find(g=>g.id===sid(groupId));
 if(!group)throw Error('Pagamento avulso não encontrado para o PDF.');
 const active=activeGroupRowsV9590(all),canceled=all.filter(isCanceledV9590);
 const apps=groupApplicationsV9590(all),direct=directAdjustmentsV9591(all);
 const corrections=groupCorrectionsV9590(all),f=money;
 const val=x=>sid(x??'').trim()||'-';
 const displayDate=x=>{
  const s=val(x),m=s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m?m[3]+'/'+m[2]+'/'+m[1]:s;
 };
 const centsGross=x=>cents(x.grossValueV9577!=null?Number(x.grossValueV9577):
  (Number(x.value)||0)+(Number(x.travetaDiscountTotalV9577)||0));
 const gross=active.reduce((s,x)=>s+centsGross(x),0)/100;
 const traveta=active.reduce((s,x)=>s+cents(x.travetaDiscountTotalV9577),0)/100;
 const nominal=nominalGroupV9590(all),net=netGroupV9590(all);
 const lessDirect=direct.filter(x=>x.kind==='abater').reduce((s,x)=>s+cents(x.amount),0)/100;
 const moreDirect=direct.filter(x=>x.kind==='acrescentar').reduce((s,x)=>s+cents(x.amount),0)/100;
 const credit=apps.filter(x=>x.kind==='a_mais').reduce((s,x)=>s+cents(x.amount),0)/100;
 const extra=apps.filter(x=>x.kind==='a_menos').reduce((s,x)=>s+cents(x.amount),0)/100;
 const paid=active.reduce((s,x)=>s+cents(x.paidAmount),0)/100;
 const service=group.serviceMode==='embalagem'?'Embalagem':
  group.serviceMode==='travetada'?'Travetada':'Costura / facção';
 const out=[
  '§ IDENTIFICAÇÃO',
  'Profissional / facção: '+val(group.factionName),
  'Serviço: '+service+'    Situação: '+val(group.status),
  'Data do lançamento: '+displayDate(all[0]?.scheduledPaymentDate||group.date),
  ...(group.paidDate?['Pagamento registrado em: '+displayDate(group.paidDate)]:[]),
  '§ RESUMO FINANCEIRO',
  'Valor bruto dos serviços: '+f(gross),
  '(-) Travetada descontada: '+f(traveta),
  'Subtotal dos serviços: '+f(nominal),
  '(-) Outros abatimentos: '+f(lessDirect),
  '(+) Outros acréscimos: '+f(moreDirect),
  '(-) Crédito de pagamento anterior: '+f(credit),
  '(+) Diferença de pagamento anterior: '+f(extra),
  'TOTAL LÍQUIDO DESTE ACERTO: '+f(net),
  'Valor registrado como pago: '+f(paid),
  'SALDO DESTE ACERTO: '+f(net-paid)
 ];
 if(Math.abs(cents(gross-traveta-nominal))>1)
  out.push('ATENÇÃO: valores bruto, travetada e subtotal divergem. Conferir lançamentos.');
 if(Math.abs(cents(net-(nominal-lessDirect+moreDirect-credit+extra)))>1)
  out.push('ATENÇÃO: ajustes e total líquido não conferem. Não efetuar baixa sem revisar.');
 if(group.status==='Revisar'||(group.status==='Pago'&&Math.abs(cents(net-paid))>1))
  out.push('ATENÇÃO: situação e valor registrado como pago precisam de conferência no Hub.');
 out.push('§ PRODUTOS E SERVIÇOS');
 if(!active.length)out.push('Não há itens ativos neste acerto.');
 for(let i=0;i<active.length;i++){
  const x=active[i],qty=Number(x.quantity)||0;
  out.push((i+1)+'. '+val(x.description||x.manualProductNameV9589||'Serviço'));
  out.push('   '+qty.toLocaleString('pt-BR')+' peça(s) x '+f(x.unitPrice)+
   ' | Bruto: '+f(centsGross(x)/100)+' | Travetada: -'+f(x.travetaDiscountTotalV9577)+
   ' | Total: '+f(x.value));
  if(x.manualKindV9566==='travetada'){
   const points=Number(x.travetaPointsPerPieceV9592)||1;
   out.push('   '+points+' travetadas por peça | Total de travetadas: '+(qty*points).toLocaleString('pt-BR'));
  }
  if(val(x.manualLineNoteV9566)!=='-')out.push('   Observação: '+val(x.manualLineNoteV9566));
 }
 if(direct.length||apps.length){
  out.push('§ ABATIMENTOS, ACRÉSCIMOS E COMPENSAÇÕES');
  for(const x of direct)
   out.push((x.kind==='abater'?'(-) Abatimento ':'(+) Acréscimo ')+f(x.amount)+' | Motivo: '+val(x.reason));
  for(const x of apps)
   out.push((x.kind==='a_mais'?'(-) Crédito anterior ':'(+) Diferença anterior ')+f(x.amount)+
    ' | Motivo: '+val(x.reason));
 }
 if(corrections.length){
  out.push('§ DIFERENÇAS REGISTRADAS APÓS O PAGAMENTO');
  out.push('Estes acertos NÃO alteram novamente o valor original já pago.');
  for(const x of corrections){
   out.push((x.kind==='a_mais'?'Pago a mais - crédito: ':'Pago a menos - diferença: ')+f(x.amount));
   out.push('   Ainda a compensar: '+f(correctionRemainingV9590(x))+
    ' | Motivo: '+val(x.reason));
  }
 }
 if(canceled.length){
  out.push('§ ITENS CANCELADOS - NÃO COBRAR');
  for(const x of canceled){
   out.push(val(x.description)+' | '+Number(x.quantity||0)+' peça(s) | Valor original: '+f(x.value));
   out.push('   Motivo do cancelamento: '+val(x.manualCanceledReasonV9590));
  }
 }
 out.push('§ COMPROVANTE E CONFERÊNCIA');
 const proofs=[...new Set(all.map(x=>x.receiptPdfV9566?.name).filter(Boolean))];
 out.push(proofs.length?'Comprovante bancário anexado: '+proofs.join(' | '):
  'Comprovante bancário: nenhum PDF anexado.');
 out.push('O PDF do acerto NÃO é comprovante de transferência bancária.');
 out.push('Resumo gerado dos registros desta sessão. Conferir com a nuvem e o Hub Financeiro.');
 return out.flatMap(line=>line.startsWith('§ ')?[line]:pdfWrapV9590(line,88));
}
/* v95.100: layout do acerto inspirado no demonstrativo entregue à Ana Lucia:
 * cabeçalho limpo, grade Modelo / Qtd. / Unid. / Valor, resumo com motivo
 * abaixo da grade, cancelamentos separados e paginação. Somente leitura.
 * PDF puro, offline, sem fontes externas nem migrações de lançamentos. */
function buildSummaryPdfV9590(groupId){
 const all=assertGroup(groupId),group=receiptGroups().find(g=>g.id===sid(groupId));
 if(!group)throw Error('Acerto avulso não encontrado para gerar PDF.');
 const active=activeGroupRowsV9590(all),canceled=all.filter(isCanceledV9590);
 const direct=directAdjustmentsV9591(all),apps=groupApplicationsV9590(all);
 const corrections=groupCorrectionsV9590(all);
 const nominal=nominalGroupV9590(all),net=netGroupV9590(all);
 const paid=active.reduce((s,x)=>s+cents(x.paidAmount),0)/100;
 const traveta=active.reduce((s,x)=>s+cents(x.travetaDiscountTotalV9577),0)/100;
 const gross=active.reduce((s,x)=>s+cents(x.grossValueV9577!=null?
   Number(x.grossValueV9577):Number(x.value)+Number(x.travetaDiscountTotalV9577||0)),0)/100;
 const fmtDate=x=>{
  const d=sid(x||'').match(/^(\d{4})-(\d{2})-(\d{2})/);
  return d?d[3]+'/'+d[2]+'/'+d[1]:sid(x||'-');
 };
 const normal=x=>sid(x??'').trim()||'-';
 const service=group.serviceMode==='embalagem'?'Embalagem':group.serviceMode==='travetada'?
  'Travetada':'Costura / facção';
 const subtitle=group.serviceMode==='embalagem'?'DEMONSTRATIVO DE ACERTO AVULSO DE EMBALAGEM':
  group.serviceMode==='travetada'?'DEMONSTRATIVO DE ACERTO AVULSO DE TRAVETADA':
  'DEMONSTRATIVO DE ACERTO AVULSO DE FACÇÃO';
 const formatQty=n=>Number(n||0).toLocaleString('pt-BR');
 const palette={
  purple:'0.35 0.21 0.37', pale:'0.96 0.95 0.97', dark:'0.16 0.15 0.18',
  muted:'0.39 0.38 0.42', white:'1 1 1', zebra:'0.99 0.98 0.99',
  line:'0.87 0.85 0.88', alert:'0.65 0.18 0.10'
 };
 const left=50,right=545,width=right-left,bottom=77;
 const pages=[];
 let stream='',y=0,first=true;
 const color=(c,stroke=false)=>{stream+=palette[c]+(stroke?' RG\n':' rg\n')};
 function rect(x,top,w,h,shade){
  color(shade);stream+=x+' '+(top-h)+' '+w+' '+h+' re f\n';
 }
 function rule(x1,y1,x2,y2,shade='line',weight=.5){
  color(shade,true);stream+=weight+' w '+x1+' '+y1+' m '+x2+' '+y2+' l S\n';
 }
 function textWidth(s,size){
  let n=0;
  for(const c of normal(s)){
   if(/[il.,:;!|'\s]/.test(c))n+=.27;
   else if(/[MW@#%]/.test(c))n+=.84;
   else if(/[0-9]/.test(c))n+=.56;
   else if(/[A-ZÁÀÂÃÉÊÍÓÔÕÚÇ]/.test(c))n+=.66;
   else n+=.51;
  }
  return n*size;
 }
 function draw(s,x,baseline,size=9,weight='FR',shade='dark',align='left'){
  const val=normal(s),px=align==='right'?x-textWidth(val,size):x;
  color(shade);stream+='BT /'+weight+' '+size+' Tf 1 0 0 1 '+Math.round(px*100)/100+
   ' '+Math.round(baseline*100)/100+' Tm ('+pdfEscapeV9590(val)+') Tj ET\n';
 }
 function wrap(s,maxWidth,fontSize=8.7){
  const value=normal(s).replace(/\s+/g,' '),words=value.split(' '),lines=[];
  let line='';
  for(let word of words){
   if(!word)continue;
   if(line&&textWidth(line+' '+word,fontSize)>maxWidth){lines.push(line);line=''}
   while(textWidth(word,fontSize)>maxWidth&&word.length>1){
    let i=1;
    while(i<word.length&&textWidth(word.slice(0,i+1),fontSize)<=maxWidth)i++;
    if(line){lines.push(line);line=''}
    lines.push(word.slice(0,i));word=word.slice(i);
   }
   if(word)line+=(line?' ':'')+word;
  }
  if(line)lines.push(line);
  return lines.length?lines:['-'];
 }
 function nextPage(){
  if(stream)pages.push(stream);
  stream='';first=false;
  draw('HLGB CONFECÇÕES',left,808,16,'FB','purple');
  draw('ACERTO AVULSO - CONTINUAÇÃO',left,787,9,'FB','dark');
  y=762;
 }
 function ensure(space,table=false){
  if(y-space<bottom){
   nextPage();
   if(table)tableHead(true);
  }
 }
 function title(s){
  ensure(35);
  draw(s,left+6,y,9.4,'FB','dark');
  y-=22;
 }
 function tableHead(repeat=false){
  if(repeat)draw('PRODUTOS E SERVIÇOS (continuação)',left+6,y,9.4,'FB','dark'),y-=22;
  rect(left,y,width,23,'purple');
  draw('Modelo',left+8,y-15,8.8,'FB','white');
  draw('Qtd.',375,y-15,8.8,'FB','white','right');
  draw('Unid.',452,y-15,8.8,'FB','white','right');
  draw('Valor',537,y-15,8.8,'FB','white','right');
  y-=23;
 }
 function paragraph(label,body,muted=false){
  const prefix=label?label+': ':'',lines=wrap(prefix+normal(body),width-17,8.7);
  ensure(lines.length*13+8);
  for(const ln of lines){
   draw(ln,left+8,y-10,8.7,'FR',muted?'muted':'dark');
   y-=13;
  }
  y-=4;
 }
 function summaryRow(label,value,strong=false,fill=false){
  ensure(26);
  if(fill)rect(left,y,width,25,'pale');
  else if(strong)rule(left,y,right,y,'purple',1.15);
  draw(label,left+9,y-17,strong?9.9:9.1,strong?'FB':'FR','dark');
  draw(value,right-9,y-17,strong?10.8:9.3,'FB',strong?'purple':'dark','right');
  y-=25;
 }
 function multiNote(s,muted=false){
  const lines=wrap(s,width-18,8.1);
  ensure(lines.length*12+5);
  for(const t of lines){
   draw(t,left+8,y-9,8.1,'FR',muted?'muted':'dark');y-=12;
  }
  y-=5;
 }
 // Primeira página: mesma hierarquia visual do PDF Ana Lucia.
 draw('HLGB CONFECÇÕES',left,807,16,'FB','purple');
 draw(subtitle,left,787,9.5,'FB','dark');
 rect(left,769,width,56,'pale');
 draw('Profissional: '+normal(group.factionName),left+10,750,9.2,'FR','dark');
 draw('Data do acerto: '+fmtDate(all[0]?.scheduledPaymentDate||group.date),
  left+277,750,9.2,'FR','dark');
 draw('Serviço: '+service,left+10,729,9.2,'FR','dark');
 draw('Situação: '+normal(group.status),left+277,729,9.2,'FR','dark');
 y=693;
 title(group.serviceMode==='embalagem'?'PRODUTOS EMBALADOS':'PRODUTOS E SERVIÇOS');
 tableHead();
 let qtyTotal=0;
 for(let i=0;i<active.length;i++){
  const r=active[i],q=Number(r.quantity)||0,isPoints=r.manualKindV9566==='travetada';
  const points=isPoints?(Number(r.travetaPointsPerPieceV9592)||1):1;
  const displayQty=isPoints?q*points:q;
  qtyTotal+=displayQty;
  let model=normal(r.description||r.manualProductNameV9589||r.productName||'Serviço');
  model=model.replace(/^Embalagem\s*[—–-]\s*/i,'');
  const names=wrap(model,262,8.65);
  const extra=isPoints?' '+points+' travetadas por peça | Total de travetadas: '+formatQty(q*points):'';
  const note=r.manualLineNoteV9566?'Observação: '+sid(r.manualLineNoteV9566):'';
  const sublines=(extra?wrap(extra,256,7.6):[]).concat(note?wrap(note,256,7.6):[]);
  const height=Math.max(20,names.length*11+8+sublines.length*10);
  ensure(height,true);
  if(i%2===1)rect(left,y,width,height,'zebra');
  rule(left,y-height,right,y-height,'line',.3);
  for(let k=0;k<names.length;k++)
   draw(names[k],left+8,y-14-k*11,8.65,'FR','dark');
  for(let k=0;k<sublines.length;k++)
   draw(sublines[k],left+12,y-14-names.length*11-k*10,7.6,'FR','muted');
  draw(formatQty(displayQty),375,y-14,8.7,'FR','dark','right');
  draw(money(r.unitPrice),452,y-14,8.7,'FR','dark','right');
  draw(money(r.value),537,y-14,8.7,'FR','dark','right');
  y-=height;
 }
 ensure(26,true);
 rect(left,y,width,26,'pale');
 draw('TOTAL DOS SERVIÇOS',left+8,y-17,8.9,'FB','dark');
 draw(formatQty(qtyTotal),375,y-17,8.8,'FB','dark','right');
 draw(money(nominal),537,y-17,9.2,'FB','purple','right');
 y-=32;
 title('RESUMO DO ACERTO');
 if(cents(traveta)>0){
  summaryRow('Valor bruto dos serviços',money(gross));
  summaryRow('(-) Desconto de travetada','- '+money(traveta));
 }
 summaryRow('Total dos serviços',money(nominal));
 for(const x of direct){
  const previous=x.kind==='abater'&&/acerto.*(pago a mais|anterior)|ultimo acerto|último acerto/i.test(normal(x.reason));
  const label=x.kind==='abater'?(previous?'(-) Abatimento do acerto anterior':'(-) Abatimento registrado'):'(+) Acréscimo registrado';
  summaryRow(label,(x.kind==='abater'?'- ':'+ ')+money(x.amount));
 }
 for(const x of apps)
  summaryRow(x.kind==='a_mais'?'(-) Crédito de pagamento anterior':'(+) COMPLEMENTO de pagamento anterior',
   (x.kind==='a_mais'?'- ':'+ ')+money(x.amount));
 summaryRow(group.status==='Pago'?'TOTAL LÍQUIDO DO ACERTO':'TOTAL LÍQUIDO A PAGAR',money(net),true,true);
 if(group.status==='Pago'||cents(paid)>0){
  summaryRow('Valor registrado como pago',money(paid));
  summaryRow('Saldo deste acerto',money(net-paid));
 }
 if(Math.abs(cents(gross-traveta-nominal))>1||Math.abs(cents(net-(
  nominal+direct.reduce((s,x)=>s+(x.kind==='abater'?-1:1)*Number(x.amount),0)+
  apps.reduce((s,x)=>s+(x.kind==='a_mais'?-1:1)*Number(x.amount),0)
  )))>1||group.status==='Revisar'){
  multiNote('ATENÇÃO: valores ou situação em revisão. Confira o acerto no sistema antes de efetuar pagamento.');
 }
 if(direct.length||apps.length){
  if(direct.length+apps.length>1)title('ABATIMENTOS, ACRÉSCIMOS E COMPENSAÇÕES');
  for(const x of direct)
   multiNote((x.kind==='abater'?'Motivo do abatimento: ':'Motivo do acréscimo: ')+normal(x.reason));
  for(const x of apps)
   multiNote((x.kind==='a_mais'?'Motivo do crédito anterior: ':'Motivo do complemento: ')+normal(x.reason));
 }
 const notes=[...new Set(all.map(x=>sid(x.observation||'').trim()).filter(Boolean))];
 for(const x of notes)multiNote('Observação registrada: '+x);
 if(canceled.length){
  if(canceled.length>1)title('ITENS CANCELADOS - NÃO COBRAR');
  for(const x of canceled)
   multiNote((canceled.length===1?'ITENS CANCELADOS - NÃO COBRAR: ':'')+
    normal(x.description)+' - '+formatQty(x.quantity)+' peça(s) - '+
    money(x.value)+'. Motivo: '+normal(x.manualCanceledReasonV9590),true);
 }
 if(corrections.length){
  title('DIFERENÇAS REGISTRADAS APÓS O PAGAMENTO');
  multiNote('Estes acertos NÃO alteram novamente o valor original já pago.',true);
  for(const x of corrections)
   multiNote((x.kind==='a_mais'?'Pago a mais - crédito':'Pago a menos - diferença')+
    ': '+money(x.amount)+'. Ainda a compensar: '+money(correctionRemainingV9590(x))+
    '. Motivo: '+normal(x.reason));
 }
 const proofs=[...new Set(all.map(x=>x.receiptPdfV9566?.name).filter(Boolean))];
 if(proofs.length)multiNote('Comprovante bancário anexado: '+proofs.join(', '),true);
 multiNote('Este documento é um demonstrativo do acerto e não substitui o comprovante de transferência bancária.',true);
 if(stream)pages.push(stream);
 const N=pages.length,objs=[],fontReg=3+2*N,fontBold=fontReg+1;
 objs[1]='<< /Type /Catalog /Pages 2 0 R >>';
 objs[2]='<< /Type /Pages /Kids [ '+pages.map((_,i)=>(3+i*2)+' 0 R').join(' ')+' ] /Count '+N+' >>';
 pages.forEach((body,i)=>{
  let pdf=body;
  pdf+='0.87 0.85 0.88 RG 0.5 w 50 61 m 545 61 l S\n';
  pdf+='0.39 0.38 0.42 rg BT /FR 7.5 Tf 1 0 0 1 50 44 Tm ('+
   pdfEscapeV9590('HLGB Confecções | Documento informativo | Página '+(i+1)+'/'+N)+') Tj ET\n';
  const p=3+i*2,content=p+1,bytes=pdfEncode1252V9590(pdf);
  objs[p]='<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /FR '+
   fontReg+' 0 R /FB '+fontBold+' 0 R >> >> /Contents '+content+' 0 R >>';
  objs[content]='<< /Length '+bytes.length+' >>\nstream\n'+bytes+'\nendstream';
 });
 objs[fontReg]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>';
 objs[fontBold]='<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>';
 let pdf='%PDF-1.4\n';const offsets=[0];
 for(let i=1;i<objs.length;i++){offsets[i]=pdf.length;pdf+=i+' 0 obj\n'+objs[i]+'\nendobj\n'}
 const xref=pdf.length;pdf+='xref\n0 '+objs.length+'\n0000000000 65535 f \n';
 for(let i=1;i<objs.length;i++)pdf+=String(offsets[i]).padStart(10,'0')+' 00000 n \n';
 pdf+='trailer\n<< /Size '+objs.length+' /Root 1 0 R >>\nstartxref\n'+xref+'\n%%EOF';
 const bytes=new Uint8Array(pdf.length);for(let i=0;i<pdf.length;i++)bytes[i]=pdf.charCodeAt(i)&255;
 return new Blob([bytes],{type:'application/pdf'});
}
function downloadSummaryPdfV9590(groupId){
 const pdf=buildSummaryPdfV9590(groupId),url=URL.createObjectURL(pdf),link=document.createElement('a');
 link.href=url;link.download='HLGB-Acerto-Faccao-Avulso-'+sid(groupId).replace(/[^a-zA-Z0-9_-]/g,'_')+'.pdf';
 link.style.display='none';document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),15000);
 return {name:link.download,size:pdf.size,pages:null};
}

function openPayModal(groupId,options={}){
 const existingOnly=options.requireExistingHub===true;
 const rows=assertGroup(groupId),status=groupState(rows);
 if(status==='Pago')throw Error('Este lançamento já está pago.');
 const total=netGroupV9590(rows);
 const priorHub=arr('hubFinanceEntries').find(x=>sid(x?.sourceId)===sid(groupId))||null;
 const paidLine=rows.find(x=>norm(x.status)==='pago')||null;
 const suggestedDate=paidLine?.paymentDate||priorHub?.date||stamp();
 const suggestedMethod=paidLine?.paymentMethod||priorHub?.paymentMethod||rows[0]?.paymentMethod||'';
 const group=receiptGroups().find(x=>x.id===sid(groupId));
 if(!group)throw Error('Pagamento avulso não encontrado.');
 const open=window.openModal||((typeof openModal==='function')?openModal:null);
 if(!open)throw Error('Janela de pagamento indisponível.');
 const html='<div id="fm88-pay-modal" class="panel" style="padding:12px">'+
  '<p><b>'+esc(group.factionName)+'</b> · '+group.items+' serviço(s) · <b>'+money(total)+'</b></p>'+
  (existingOnly?'<p class="sub"><b>Pagamento anterior:</b> só conclui a baixa quando a saída deste grupo já existe e coincide com data, valor e forma na nuvem. Não cria saída financeira.</p>':'<p class="sub">Use somente após realizar o pagamento de verdade. Este formulário registra a saída no Hub e marca os serviços como pagos; não realiza Pix ou transferência. Se já registrou a saída em outro lugar, confira o vínculo antes de confirmar. Para abater ou acrescentar, use o botão abaixo.</p>')+
   '<p class="sub">Serviços: '+money(group.nominal)+' · Ajustes diretos: '+money(sumDirectCentsV9591(group.directAdjustments||[])/100)+
   ' · Total líquido: <b>'+money(total)+'</b></p>'+
   (existingOnly?'':'<button type="button" class="secondary" id="fm91-pay-adjust">➖ Abater / ➕ Acrescentar antes de pagar</button>')+
  (status==='Revisar'?'<p style="color:#934">⚠ Algumas linhas possuem situação divergente. Confirme os dados da baixa anterior antes de continuar.</p>':'')+
  '<div class="grid" style="grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:8px">'+
  '<div class="field"><label>Data em que foi pago</label><input type="date" id="fm88-paid-date" value="'+esc(suggestedDate)+'"></div>'+
  '<div class="field"><label>Forma de pagamento</label><input id="fm88-paid-method" placeholder="Pix, dinheiro, transferência" value="'+esc(suggestedMethod)+'"></div></div>'+
  (group.receipt?'<p class="sub">PDF existente: '+esc(group.receipt.name)+' — será preservado.</p>':
   '<div class="field"><label>Comprovante PDF (opcional, máximo 750 KB)</label><input type="file" id="fm88-paid-pdf" accept=".pdf,application/pdf"></div>')+
  '<button type="button" class="secondary" id="fm9871-check-sync">Conferir sincronização deste acerto</button>'+
  '<div id="fm88-paid-feedback" role="status" class="sub"></div>'+
  '<button type="button" class="primary modalSave">✅ Confirmar como pago</button></div>';
 open('Dar baixa no pagamento avulso',html,async()=>{
  const btn=document.querySelector('#fm88-pay-modal .modalSave'),feedback=document.getElementById('fm88-paid-feedback');
  if(btn){btn.disabled=true;btn.textContent='☁️ Confirmando no Hub e nas facções…'}
  if(feedback)feedback.textContent='Verificando a nuvem e as operações pendentes antes de confirmar…';
  try{
   const date=document.getElementById('fm88-paid-date')?.value||'',
    method=document.getElementById('fm88-paid-method')?.value||'',
    pdf=await readReceipt(document.getElementById('fm88-paid-pdf')?.files?.[0]);
   await markGroupPaid(groupId,date,method,pdf,{requireExistingHub:existingOnly});
   window.closeModal?.();window.renderFactionPayments?.();window.renderHubFinance?.();
   renderReceipts();return true;
  }catch(e){
   if(feedback)feedback.textContent='⚠ '+sid(e?.message||e);
   if(btn){btn.disabled=false;btn.textContent='✅ Confirmar como pago'}
   return false;
  }
 });
 document.getElementById('fm9871-check-sync')?.addEventListener('click',async()=>{
  const check=document.getElementById('fm9871-check-sync'),pay=document.querySelector('#fm88-pay-modal .modalSave'),feedback=document.getElementById('fm88-paid-feedback');if(!check||check.disabled||pay?.disabled)return;
  check.disabled=true;if(pay)pay.disabled=true;if(feedback)feedback.textContent='Conferindo apenas as pendências deste acerto com a nuvem…';
  try{const x=await checkPaymentSync(groupId);if(feedback)feedback.textContent=x.state==='clear'?'✓ Nenhuma pendência deste acerto na fila consultada. Confira data e valor antes de confirmar; nenhuma baixa foi feita.':'⚠ Ainda pendente: '+x.remaining.join('; ')+'. '+(x.skipped?'Outra sincronização está em andamento. ':'')+'Nenhuma pendência divergente foi removida. Aguarde a sincronização normal; não repita a baixa.'}
  catch(e){if(feedback)feedback.textContent='⚠ '+sid(e?.message||e)}finally{check.disabled=false;if(pay)pay.disabled=false}
 });
 document.getElementById('fm91-pay-adjust')?.addEventListener('click',()=>{
  openForm(groupId);
  document.getElementById('fm91-direct-panel')?.scrollIntoView?.({block:'center'});
 });
 return true;
}
async function attachReceiptToGroup(groupId,file){
 const group=receiptGroups().find(x=>x.id===sid(groupId));
 if(!group)throw Error('Pagamento avulso não encontrado.');
 if(group.receipt)throw Error('Este grupo já possui comprovante. O arquivo anterior foi preservado.');
 const original=arr('factionPayments').find(x=>sid(x.id)===group.recordId);
 if(!original)throw Error('Lançamento vinculado não encontrado.');
 const receipt=await readReceipt(file);
 if(!receipt)throw Error('Escolha um comprovante PDF.');
 const next={...original,receiptPdfV9566:receipt,updatedAt:new Date().toISOString()};
 await saveRecord('factionPayments',next);
 renderReceipts();
 return receipt;
}

function openCorrectionModalV9590(groupId){
 const group=receiptGroups().find(g=>g.id===sid(groupId));
 if(!group||group.status!=='Pago')throw Error('Acertos são registrados em pagamentos marcados como Pago.');
 const open=window.openModal||((typeof openModal==='function')?openModal:null);
 if(!open)throw Error('Janela de acerto indisponível.');
 const attempt=makeId('fm90-acerto'),html='<div id="fm90-correction" class="panel" style="padding:12px">'+
  '<p><b>'+esc(group.factionName)+'</b> · Pagamento original '+money(group.nominal)+'</p>'+
  '<p class="sub">Um acerto não altera o pagamento realizado nem cria automaticamente uma transferência. O crédito ou diferença fica em aberto para compensar em outro pagamento pendente da mesma pessoa.</p>'+
  '<div class="field"><label>Qual foi o erro?</label><select id="fm90-kind">'+
  '<option value="a_mais">Paguei a mais — desconto no próximo pagamento</option>'+
  '<option value="a_menos">Paguei a menos — acrescentar ao próximo pagamento</option></select></div>'+
  '<div class="field"><label>Diferença em reais (R$)</label><input id="fm90-amount" type="number" step="0.01" min="0.01"></div>'+
  '<div class="field"><label>Motivo / observação obrigatória</label><textarea id="fm90-reason" rows="3" maxlength="700" placeholder="Ex.: transferi R$ 20,00 a mais no Pix de 12/11"></textarea></div>'+
  '<div id="fm90-feedback" role="status" class="sub"></div>'+
  '<button class="primary modalSave" type="button">☁️ Registrar acerto na nuvem</button></div>';
 open('Corrigir diferença de pagamento',html,async()=>{
  const host=document.getElementById('fm90-correction'),btn=host?.querySelector('.modalSave'),
   feedback=host?.querySelector('#fm90-feedback');
  if(btn)btn.disabled=true;if(feedback)feedback.textContent='Conferindo pagamento original e registrando diferença…';
  try{
   await registerCorrectionV9590(groupId,host.querySelector('#fm90-kind')?.value,
    host.querySelector('#fm90-amount')?.value,host.querySelector('#fm90-reason')?.value,attempt);
   window.closeModal?.();renderReceipts();return true;
  }catch(e){if(feedback)feedback.textContent='⚠ '+sid(e.message||e);if(btn)btn.disabled=false;return false}
 });
 return true;
}
function openApplyCorrectionModalV9590(groupId,correctionId){
 const group=receiptGroups().find(g=>g.id===sid(groupId)),event=groupCorrectionsV9590(group?.rows||[]).find(x=>sid(x.id)===sid(correctionId));
 if(!event)throw Error('Acerto não encontrado.');
 const available=correctionRemainingV9590(event);
 if(available<=0)throw Error('Este acerto já foi integralmente compensado.');
 const targets=matchingPendingGroupsV9590(groupId);
 if(!targets.length)throw Error('Não existe pagamento pendente da mesma pessoa. O crédito/diferença ficará em aberto para compensar depois.');
 const open=window.openModal||((typeof openModal==='function')?openModal:null);
 if(!open)throw Error('Janela de compensação indisponível.');
 const choices=targets.map(g=>'<option value="'+esc(g.id)+'">'+esc(g.date||'Sem data')+' · '+
  esc(g.factionName)+' · A pagar '+money(g.total)+'</option>').join('');
 const html='<div id="fm90-apply" class="panel" style="padding:12px">'+
  '<p><b>'+esc(event.kind==='a_mais'?'Abater crédito pago a mais':'Acrescentar diferença paga a menos')+'</b></p>'+
  '<p>Saldo em aberto: <b>'+money(available)+'</b></p>'+
  '<div class="field"><label>Pagamento pendente da mesma pessoa</label><select id="fm90-target">'+choices+'</select></div>'+
  '<div class="field"><label>Quanto deseja compensar (R$)</label><input type="number" step="0.01" min="0.01" id="fm90-apply-amount" value="'+available.toFixed(2)+'"></div>'+
  '<p class="sub">Você pode aplicar parte do valor. O restante continuará em aberto. Se for desconto, o valor a pagar não pode ficar negativo.</p>'+
  '<div id="fm90-apply-feedback" role="status" class="sub"></div>'+
  '<button class="primary modalSave" type="button">☁️ Confirmar compensação</button></div>';
 open('Compensar acerto em pagamento pendente',html,async()=>{
  const host=document.getElementById('fm90-apply'),btn=host?.querySelector('.modalSave'),
   feedback=host?.querySelector('#fm90-apply-feedback');
  if(btn)btn.disabled=true;if(feedback)feedback.textContent='Confirmando a compensação na nuvem…';
  try{
   await applyCorrectionV9590(groupId,correctionId,host.querySelector('#fm90-target')?.value,
    host.querySelector('#fm90-apply-amount')?.value);
   window.closeModal?.();renderReceipts();return true;
  }catch(e){if(feedback)feedback.textContent='⚠ '+sid(e.message||e);if(btn)btn.disabled=false;return false}
 });
 return true;
}

function renderReceipts(){
 const anchor=document.getElementById('factionPaymentTable');if(!anchor)return false;
 let host=document.getElementById('fm66-receipts');
 if(!host){host=document.createElement('div');host.id='fm66-receipts';host.className='panel';
  host.style.cssText='margin-top:14px;padding:12px';anchor.insertAdjacentElement('afterend',host)}
 const groups=receiptGroups(),pending=groups.filter(g=>g.status==='Pendente'),
  paid=groups.filter(g=>g.status==='Pago'),review=groups.filter(g=>g.status==='Revisar');
 const signature=JSON.stringify(groups.map(g=>[g.id,g.factionName,g.date,g.status,g.total,g.items,g.updatedAt,
  g.corrections?.map(x=>[x.id,x.amount,x.kind,x.reason,correctionRemainingV9590(x)]),g.applications?.map(x=>[x.id,x.amount]),
  g.directAdjustments?.map(x=>[x.id,x.kind,x.amount,x.reason]),
  g.receipt?.name||'',g.receipt?.size||0]));
 // Preserve file selection and focused filters when periodic refresh has not changed data.
 if(host.dataset.fm66Signature===signature){try{window.hlgbFactionAcertoUnified95102?.render?.()}catch(e){console.warn('[HLGB acerto visual]',e)}return true}
 const previousFilter=host.querySelector('#fm88-filter-name')?.value||'',
  previousStatus=host.querySelector('#fm88-filter-status')?.value||'todos';
 host.dataset.fm66Signature=signature;
 const sum=rows=>money(rows.reduce((total,x)=>total+x.total,0));
 host.innerHTML='<h3 style="margin:0 0 5px">Pagamentos avulsos — facções e embaladeiras</h3>'+
  '<p class="sub">Edite e remova produtos pendentes com motivo, registre acertos pagos a mais/a menos e baixe o PDF detalhado com histórico.</p>'+ 
  '<p class="sub" role="status" id="fm101-save-proof">'+(factionEditEvidenceV95101.last?
   esc(factionEditEvidenceV95101.last.kind==='confirmed'||factionEditEvidenceV95101.last.kind==='delayed'?
    '✓ Última linha editada confirmada na nuvem: '+factionEditEvidenceV95101.last.description:
    '⚠ Edição necessita conferência na nuvem; nenhum reenvio automático foi feito.'):
   'Edições pendentes são confirmadas pela releitura dos valores na nuvem. Nenhum reenvio automático.')+'</p>'+
  '<div class="cards" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(155px,1fr));gap:8px;margin:12px 0">'+
  '<div class="card"><small>A pagar · '+pending.length+' lançamento(s)</small><strong>'+sum(pending)+'</strong></div>'+
  '<div class="card"><small>Pagos · '+paid.length+' lançamento(s)</small><strong>'+sum(paid)+'</strong></div>'+
  (review.length?'<div class="card"><small>Revisar · '+review.length+'</small><strong>'+sum(review)+'</strong></div>':'')+'</div>'+
  '<div class="toolbar" style="display:flex;flex-wrap:wrap;gap:8px;align-items:end;margin:10px 0">'+
  '<div class="field"><label>Buscar facção, produto ou serviço</label><input id="fm88-filter-name" autocomplete="off" placeholder="Pesquisar lançamento"></div>'+
  '<div class="field"><label>Situação</label><select id="fm88-filter-status"><option value="todos">Todos</option>'+
  '<option>Pendente</option><option>Pago</option><option>Revisar</option><option>Cancelado</option></select></div></div>'+
  (groups.length?'<div style="overflow-x:auto"><table style="width:100%"><thead><tr><th>Facção / serviço</th>'+
   '<th>Data</th><th>Situação</th><th>Valor</th><th>Itens</th><th>Comprovante</th><th>Ações</th></tr></thead><tbody>'+
   groups.map(g=>{
    const descriptions=g.rows.map(r=>sid(r.description||'')+' '+Number(r.quantity||0)+'x').join(' ');
    const corrections=(g.corrections||[]).length?'<div style="margin-top:8px"><b>Acertos de pagamento</b>'+
     g.corrections.map(x=>{
      const remaining=correctionRemainingV9590(x);
      return '<div style="border-top:1px solid #ddd;padding:7px 0">'+
       '<b>'+esc(x.kind==='a_mais'?'Pago a mais / crédito':'Pago a menos / complemento')+'</b>'+
       ' · '+money(x.amount)+' · <b>Em aberto: '+money(remaining)+'</b>'+
       '<div class="sub">Motivo: '+esc(x.reason)+'</div>'+
       (remaining>0&&g.status==='Pago'?'<button type="button" class="secondary fm90-apply" data-group-id="'+esc(g.id)+
       '" data-event-id="'+esc(x.id)+'">↔ Compensar em pagamento pendente</button>':'')+
       '</div>'
     }).join('')+'</div>':'';
    const apps=(g.applications||[]).length?'<div style="margin-top:7px"><b>Compensações neste pagamento</b>'+
     g.applications.map(x=>'<div class="sub">'+esc(x.kind==='a_mais'?'Abatimento':'Complemento')+
      ' '+money(x.amount)+' · Origem '+esc(x.sourceGroupId)+' · '+esc(x.reason)+'</div>').join('')+'</div>':'';
    const items='<details><summary>'+g.items+' item(ns) · Ver detalhes</summary>'+
     '<div style="min-width:180px">'+g.rows.map(r=>'<div style="border-bottom:1px solid #eee;padding:5px">'+
      '<b>'+(isCanceledV9590(r)?'❌ [Cancelado] ':'')+esc(r.description||'Serviço')+'</b>'+
      (isCanceledV9590(r)?'<div class="sub">Motivo: '+esc(r.manualCanceledReasonV9590||'Não informado')+'</div>':'')+
      '<div class="sub">'+Number(r.quantity||0).toLocaleString('pt-BR')+
      ' × '+money(r.unitPrice)+
      (r.manualKindV9566==='travetada'?' × '+(r.travetaPointsPerPieceV9592||1)+' travetadas/peça':'')+
      ' · desconto '+money(r.travetaDiscountTotalV9577)+'</div><b>'+
      money(r.value)+'</b></div>').join('')+
      corrections+apps+'</div></details>';
    const proof=g.receipt?'<button type="button" class="secondary fm66-download" data-group-id="'+esc(g.id)+'">'+esc(g.receipt.name)+'</button>':
     '<div class="field" style="min-width:170px"><input type="file" class="fm66-attach-input" data-group-id="'+esc(g.id)+'" accept=".pdf,application/pdf">'+
     '<button type="button" class="secondary fm66-attach" data-group-id="'+esc(g.id)+'">☁️ Salvar PDF</button></div>';
    const actions=g.status==='Pendente'?
     '<div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="secondary fm88-edit" data-group-id="'+esc(g.id)+'">✏️ Editar</button>'+
     '<button type="button" class="secondary fm91-quick-adjust" data-group-id="'+esc(g.id)+'">➖ Abater / ➕ Acrescentar</button>'+
     '<button type="button" class="primary fm88-pay" data-group-id="'+esc(g.id)+'">✅ Marcar pago</button></div>':
     g.status==='Pago'?'<button type="button" class="secondary fm90-correct" data-group-id="'+esc(g.id)+'">⚖️ Acerto a mais / a menos</button>':
     g.status==='Cancelado'?'<span class="sub">Cancelado · histórico preservado</span>':
     '<button type="button" class="secondary fm88-pay" data-group-id="'+esc(g.id)+'" title="Somente concluir uma baixa previamente iniciada após conferir o financeiro">⚠ Revisar / concluir baixa</button>';
    return '<tr data-fm88-row="1" data-status="'+esc(g.status)+'" data-search="'+esc(norm(g.factionName+' '+descriptions+' '+g.serviceMode))+'">'+
     '<td><b>'+esc(g.factionName)+'</b><div class="sub">'+esc(g.serviceMode==='embalagem'?'Embalagem':g.serviceMode==='travetada'?'Travetada':'Facção / Costura')+'</div></td>'+
     '<td>'+esc(g.date||'Sem data')+'</td><td><b>'+esc(g.status)+'</b></td>'+
     '<td><b>'+money(g.total)+'</b>'+
     (g.directAdjustments?.length?'<div class="sub">Ajustes diretos: '+money(sumDirectCentsV9591(g.directAdjustments)/100)+'</div>':'')+
     (g.applications?.length?'<div class="sub">Serviços: '+money(g.nominal)+'<br>Acertos: '+
       money(g.total-g.nominal)+'</div>':'')+
     (g.adjustmentBalance?'<div class="sub">'+(g.adjustmentBalance<0?'Crédito a abater: ':'Diferença a pagar: ')+
      money(Math.abs(g.adjustmentBalance))+'</div>':'')+'</td>'+
     '<td>'+items+'</td><td>'+proof+'</td><td>'+actions+
     '<button type="button" class="secondary fm90-summary-pdf" data-group-id="'+esc(g.id)+
     '" style="display:block;margin-top:6px">📄 PDF do acerto</button></td></tr>';
   }).join('')+'</tbody></table></div>':'<div class="empty">Ainda não há pagamentos avulsos.</div>')+
  '<div id="fm66-receipt-feedback" role="status" class="sub" style="margin-top:8px"></div>';
 const input=host.querySelector('#fm88-filter-name'),filterStatus=host.querySelector('#fm88-filter-status');
 if(input)input.value=previousFilter;if(filterStatus)filterStatus.value=previousStatus;
 function filter(){
  const term=norm(input?.value),status=filterStatus?.value||'todos';
  host.querySelectorAll('[data-fm88-row]').forEach(row=>{
   row.style.display=(!term||sid(row.dataset.search).includes(term))&&(status==='todos'||sid(row.dataset.status)===status)?'':'none';
  });
 }
 input?.addEventListener('input',filter);filterStatus?.addEventListener('change',filter);filter();
 const feedback=()=>host.querySelector('#fm66-receipt-feedback');
 host.querySelectorAll('.fm88-edit').forEach(b=>b.addEventListener('click',()=>{
  try{openForm(b.dataset.groupId)}catch(e){const x=feedback();if(x)x.textContent='⚠ '+sid(e.message||e)}
 }));
 host.querySelectorAll('.fm91-quick-adjust').forEach(b=>b.addEventListener('click',()=>{
  try{openForm(b.dataset.groupId);document.getElementById('fm91-direct-panel')?.scrollIntoView?.({block:'center'})}
  catch(e){const x=feedback();if(x)x.textContent='⚠ '+sid(e.message||e)}
 }));
 host.querySelectorAll('.fm88-pay').forEach(b=>b.addEventListener('click',()=>{
  try{openPayModal(b.dataset.groupId)}catch(e){const x=feedback();if(x)x.textContent='⚠ '+sid(e.message||e)}
 }));
 host.querySelectorAll('.fm90-correct').forEach(b=>b.addEventListener('click',()=>{
  try{openCorrectionModalV9590(b.dataset.groupId)}catch(e){const x=feedback();if(x)x.textContent='⚠ '+sid(e.message||e)}
 }));
 host.querySelectorAll('.fm90-apply').forEach(b=>b.addEventListener('click',()=>{
  try{openApplyCorrectionModalV9590(b.dataset.groupId,b.dataset.eventId)}
  catch(e){const x=feedback();if(x)x.textContent='⚠ '+sid(e.message||e)}
 }));
 host.querySelectorAll('.fm90-summary-pdf').forEach(b=>b.addEventListener('click',()=>{
  try{downloadSummaryPdfV9590(b.dataset.groupId)}
  catch(e){const x=feedback();if(x)x.textContent='⚠ Não foi possível gerar PDF: '+sid(e.message||e)}
 }));
 host.querySelectorAll('.fm66-download').forEach(b=>b.addEventListener('click',()=>{
  const group=receiptGroups().find(g=>g.id===b.dataset.groupId);if(group?.receipt)pdfDownload(group.receipt);
 }));
 host.querySelectorAll('.fm66-attach').forEach(b=>b.addEventListener('click',async()=>{
  const file=[...host.querySelectorAll('.fm66-attach-input')].find(x=>x.dataset.groupId===b.dataset.groupId)?.files?.[0];
  b.disabled=true;const status=feedback();if(status)status.textContent='Enviando comprovante e confirmando na nuvem…';
  try{const pdf=await attachReceiptToGroup(b.dataset.groupId,file);
   const next=document.getElementById('fm66-receipt-feedback');
   if(next)next.textContent='✓ PDF '+pdf.name+' confirmado na nuvem.';
  }catch(e){b.disabled=false;if(status)status.textContent='⚠ '+sid(e.message||e)}
 }));
 try{window.hlgbFactionAcertoUnified95102?.render?.()}catch(e){console.warn('[HLGB acerto visual]',e)}
 return true;
}
function hasWrapper(fn){let f=fn;const seen=new Set();while(typeof f==='function'&&!seen.has(f)){
 if(f.__fm66Wrapped)return true;seen.add(f);f=f.__original;
 }return false}
function install(){
 window.openHlgbFactionManualPayment=openForm;
 const old=window.renderFactionPayments;
 if(typeof old==='function'&&!hasWrapper(old)){
  const wrap=function(){const r=old.apply(this,arguments);setTimeout(renderReceipts,0);return r};
  wrap.__fm66Wrapped=true;wrap.__original=old;window.renderFactionPayments=wrap;
 }
 renderReceipts();
}
document.addEventListener('click',e=>{
 const button=e.target?.closest?.('#hlgbFactionManualPaymentBtn');if(!button)return;
 e.preventDefault();e.stopImmediatePropagation();openForm();
},true);
window.hlgbFactionManual9566={version:V,openForm,searchFactions,searchProducts,factionDirectory,productDirectory,
 productPrice,pointsPerPieceV9592,autoTravetaV9592,travetaUnitV9592,saveTravetaPointsV9592,
  validate,grandTotal,readReceipt,pdfIsValid,persistDraft,receiptGroups,groupRows,groupState,saveGroupEdits,markGroupPaid,openPayModal,checkPaymentSync,remoteRecord,attachReceiptToGroup,renderReceipts,download:pdfDownload,install,
 registerCorrectionV9590,applyCorrectionV9590,compensationProof9811,matchingPendingGroupsV9590,groupCorrectionsV9590,groupApplicationsV9590,
 correctionRemainingV9590,netGroupV9590,directAdjustmentsV9591,validateDirectInputV9591,buildSummaryPdfV9590,summaryLinesV9590,downloadSummaryPdfV9590,
 status:()=>({...state}),editEvidenceStatusV95101,maxPdfBytes:MAX_PDF};
install();
[500,1700,3800].forEach(ms=>setTimeout(install,ms));
try{window.hlgbAfterLogin?.(()=>setTimeout(install,500),0)}catch(_){}
window.addEventListener?.('hlgb:authenticated',()=>setTimeout(install,500));
console.info('[HLGB] v'+V+' pagamento avulso facções com cadastro, busca, travetada e PDF');
})();