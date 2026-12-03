/* HLGB v95.104 — destino do acerto e registro de pagamento já efetuado.
 * Em pagamento normal, grava somente a linha de factionPayments com ACK e
 * releitura na nuvem. Nunca cria um segundo lançamento no Hub Financeiro.
 * A alocação de produção (factions) e a entrega original permanecem intactas.
 */
(function(root){
'use strict';
if(!root||root.hlgbFactionPayeeSettlement95104)return;
const V='95.104',WAL_DB='hlgb_durable_wal',state={busy:false,lastError:'',lastResult:null};
const sid=v=>String(v??'').trim(),norm=v=>sid(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ');
const esc=v=>sid(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const money=n=>(Number(n)||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const cents=v=>Math.round((Number(v)||0)*100);
function dbRef(){try{return typeof db!=='undefined'&&db?db:root.db||{}}catch(_){return root.db||{}}}
function arr(k){const x=dbRef()[k];return Array.isArray(x)?x:[]}
function payment(id){const rows=arr('factionPayments').filter(x=>sid(x?.id)===sid(id));return rows.length===1?rows[0]:null}
function master(id){return arr('factionMasters').find(x=>sid(x?.id)===sid(id))||null}
function statusPaid(row){return norm(row?.status)==='pago'}
function active(row){return row&&!row.manual&&!row.manualCanceledV9590&&!row.deleted&&!row._deleted&&!row.tombstone&&!row.deletedAt&&!row.deleted_at&&['pendente','parcial','pago'].includes(norm(row.status))}
function canWrite(){
 if(root.__HLGB_AUTH_READY!==true||typeof root.cloudRequest!=='function'||typeof root.hlgbRecordSaveWithRetry!=='function')
  throw Error('Sessão autenticada ou gravação confirmada indisponível. Nenhum lançamento alterado.');
 if(typeof navigator!=='undefined'&&navigator.onLine===false)throw Error('Sem internet. Nenhum lançamento alterado.');
}
function walMatch(entry,id){
 const parts=sid(entry?.key).split(/\||::/),m=sid(entry?.module||parts[0]),key=sid(entry?.id||entry?.entity_id||parts[1]);
 const fid=sid(payment(id)?.factionServiceId);
 return (m==='factionPayments'&&key===sid(id))||
  (m==='factions'&&!!fid&&(key===fid||sid(entry?.data?.id)===fid));
}
function indexedWal(){
 return new Promise((resolve,reject)=>{
  if(typeof indexedDB==='undefined')return reject(Error('Não é possível conferir a fila IndexedDB.'));
  let request,aborted=false;
  try{request=indexedDB.open(WAL_DB)}catch(e){reject(e);return}
  request.onupgradeneeded=()=>{aborted=true;try{request.transaction.abort()}catch(_){}};
  request.onerror=()=>aborted?resolve([]):reject(request.error||Error('Erro de leitura da fila durável'));
  request.onsuccess=()=>{
   const base=request.result;
   if(!base.objectStoreNames.contains('entries')){base.close();reject(Error('Fila durável incompleta'));return}
   const tx=base.transaction('entries','readonly'),get=tx.objectStore('entries').getAll();
   get.onsuccess=()=>resolve(get.result);
   get.onerror=()=>reject(get.error||Error('Erro de leitura dos lançamentos pendentes'));
   tx.oncomplete=()=>base.close();
  };
 });
}
async function cleanWal(id){
 if(typeof localStorage==='undefined')throw Error('Fila local indisponível neste navegador.');
 let durable,legacy;
 try{
  durable=JSON.parse(localStorage.getItem('hlgb_durable_wal_v1')||'null');
  legacy=JSON.parse(localStorage.getItem('hlgb_records_pending_v91')||'null');
 }catch(_){throw Error('Fila local ilegível. Não sobrescrever pagamentos.')}
 if(durable&&(!durable.entries||typeof durable.entries!=='object'||Array.isArray(durable.entries)))
  throw Error('Fila WAL incompleta. Nenhuma alteração enviada.');
 if(Object.entries(durable?.entries||{}).some(([key,e])=>walMatch({...e,key:e?.key||key},id)))
  throw Error('Pagamento com alteração local ainda pendente; sincronize antes.');
 if(legacy?.modules&&Object.entries(legacy.modules).some(([module,entries])=>{
  if(!Array.isArray(entries))throw Error('Fila de sincronização inválida.');
  return entries.some(e=>walMatch({module,id:e.id,data:e.data||e.value||e.record},id));
 }))throw Error('Pagamento ainda não sincronizado neste computador.');
 const rows=await indexedWal();
 if(!Array.isArray(rows))throw Error('IndexedDB não confirmou a leitura da WAL.');
 if(rows.some(e=>walMatch(e,id)))throw Error('Pagamento aguardando sincronização no IndexedDB.');
}
async function remote(module,id){
 const key=sid(id);
 if(!key.trim())throw Error('Identidade do registro indisponível.');
 const rows=await root.cloudRequest('hlgb_records?select=module,entity_id,data,revision,deleted_at,updated_at'+
  '&module=eq.'+encodeURIComponent(module)+'&entity_id=eq.'+encodeURIComponent(key)+'&limit=2',{method:'GET'});
 if(!Array.isArray(rows)||rows.length!==1)throw Error('A leitura da nuvem não foi confirmada ou é ambígua.');
 const r=rows[0];
 if(!r||sid(r.module)!==module||sid(r.entity_id)!==key||r.deleted_at!==null||
  !Number.isSafeInteger(Number(r.revision))||Number(r.revision)<1||
  !r.data||typeof r.data!=='object'||Array.isArray(r.data)||sid(r.data.id)!==key)
  throw Error('Registro inexistente, excluído ou não confirmado na nuvem.');
 return r;
}
function compare(current,cloud){
 const fields=['id','status','paidAmount','discountAmount','value','quantity','factionName',
  'factionMasterId','factionServiceId','manualGroupId','description','paymentDate','paymentMethod','source','deliveryId','serviceModeV9577','noteQueueId'];
 return fields.every(f=>sid(current?.[f])===sid(cloud?.[f]));
}
async function verifyPayment(id){
 canWrite();await cleanWal(id);
 const local=payment(id);
 if(!active(local))throw Error('Somente pagamentos normais identificados podem ser corrigidos aqui.');
 const row=await remote('factionPayments',id);
 if(!active(row.data)||sid(row.data?.id)!==sid(id)||!equal9901(local,row.data))throw Error('O pagamento mudou na nuvem. Recarregue a página antes de alterar.');
 if(row.data.weeklySettlementV9883||row.data.lastGroupSettlementId)throw Error('Pagamento vinculado a acerto coletivo. Confira o histórico original.');
 return row;
}
// Same delivery limit as the normal Acertos guard, with the current server rows.
async function verifyDeliveryBalance9739(p){
 const fid=sid(p.factionServiceId),local=arr('factions').find(f=>sid(f.id)===fid);
 const explicit=!p.manual&&(!p.serviceModeV9577||p.serviceModeV9577==='faccao')&&(/^faction_delivery(?:_|$)/.test(norm(p.source))||!!sid(p.deliveryId));
 if(!explicit&&local?.paymentByDeliveryV9135!==true)return;
 if(!fid||typeof root.hlgbFactionPaymentOverAccounted!=='function')throw Error('Proteção de entrega indisponível; não registre a baixa.');
 if(!local||root.hlgbFactionPaymentOverAccounted(local))throw Error('Saldo de entregas local inconsistente; confira os pagamentos antes da baixa.');
 const fr=await remote('factions',fid),f=fr.data;
 if(!f||sid(f.id)!==fid||sid(f.done)!==sid(local.done)||sid(f.sent)!==sid(local.sent))
  throw Error('Saldo da entrega mudou na nuvem. Atualize antes da baixa.');
 const records=await pagedRows9903('factionPayments','&data->>factionServiceId=eq.'+encodeURIComponent(fid)+'&deleted_at=is.null');
 const rows=[],ids=new Set();
 for(const r of records){
  const x=r?.data,id=sid(r?.entity_id);
  if(!id||ids.has(id)||r.module!=='factionPayments'||r.deleted_at||sid(x?.id)!==id||sid(x?.factionServiceId)!==fid||!Number.isInteger(Number(r.revision))||Number(r.revision)<1)throw Error('Vínculos de pagamento inconsistentes na nuvem.');
  ids.add(id);rows.push(x);
 }
 const own=rows.find(x=>sid(x.id)===sid(p.id));
 if(!own||!compare(own,p)||root.hlgbFactionPaymentOverAccounted(f,rows))
  throw Error('Saldo de entregas ou pagamento duplicado na nuvem. Confira antes da baixa.');
}
// A short nonempty page is not proof of completion (PostgREST may cap rows).
async function pagedRows9903(module,filter=''){
 const seen=new Set(),out=[];let offset=0;
 for(let page=0;page<250;page++){
  const rows=await root.cloudRequest('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.'+encodeURIComponent(module)+filter+'&order=entity_id.asc&limit=200&offset='+offset,{method:'GET'});
  if(!Array.isArray(rows)||rows.length>200)throw Error('Não foi possível conferir integralmente '+module+'.');
  if(!rows.length)return out;
  for(const r of rows){const id=sid(r?.entity_id);if(!id||seen.has(id)||r.module!==module||!Number.isSafeInteger(Number(r.revision))||Number(r.revision)<1||!r.data||typeof r.data!=='object')throw Error('Paginação ou identidade divergente em '+module+'.');seen.add(id);out.push(r)}
  offset+=rows.length;
 }
 throw Error('Limite de conferência atingido em '+module+'. Nenhuma baixa autorizada.');
}
const linkedHub9903=(rows,ids)=>rows.filter(x=>!x.deleted_at&&[
 x.data?.sourceId,x.data?.sourcePaymentId,x.data?.factionPaymentId,x.data?.originalPaymentId,
 ...(Array.isArray(x.data?.paymentIds)?x.data.paymentIds:[])
].some(id=>ids.has(sid(id))));
async function hubCheck(paymentId){return linkedHub9903(await pagedRows9903('hubFinanceEntries'),new Set([sid(paymentId)]))}

async function readMaster(id,role){
 const row=await remote('factionMasters',id),m=row.data;
 const local=master(id);
 if(!local||norm(local.name)!==norm(m.name)||m.active===false)
  throw Error('Cadastro da facção de destino mudou ou está inativo. Atualize a tela.');
 const expectedRole=sid(role||'faccao');
 const r=sid(m.factionRoleV9577||'faccao');
 if(expectedRole==='faccao'&&r!=='faccao')
  throw Error('O destino deve ser uma facção de costura cadastrada.');
 return m;
}
function memoText(current,addition){
 const base=sid(current),suffix=sid(addition);
 return (base?base+'\n':'')+suffix;
}
async function saveAndRead(id,next,checks,old,actor){
 const ensure=()=>{if(!actor||actor9901()!==actor||root.__HLGB_AUTH_READY!==true||typeof root.hlgbRecordRpcSave!=='function'||typeof root.hlgbRecordCanWrite!=='function'||root.hlgbRecordCanWrite('factionPayments')!==true||typeof root.hlgbApplyRecordRow!=='function'||typeof canOpenPage!=='function'||!canOpenPage('faccoes')||!canOpenPage('pagamentosFaccoes'))throw Error('Sessão ou gravação por revisão indisponível. Nenhuma alteração enviada.');};
 ensure();await cleanWal(id);if((await hubCheck(id)).length)throw Error('Já existe vínculo no Hub. Confira antes de salvar.');
 const fresh=await remote('factionPayments',id);ensure();
 if(!equal9901(fresh.data,old.data)||Number(fresh.revision)!==Number(old.revision)||!equal9901(payment(id),old.data))throw Error('O pagamento mudou na nuvem ou neste computador. Atualize antes de alterar.');
 let out;try{out=await root.hlgbRecordRpcSave('factionPayments',sid(id),JSON.parse(JSON.stringify(next)),Number(old.revision),false)}catch(e){throw Error('Gravação sem confirmação. NÃO repita antes de conferir na nuvem. '+sid(e?.message||e))}
 if(out?.applied!==true)throw Error('O servidor não confirmou a gravação; atualize e confira.');
 if(out.module!=='factionPayments'||sid(out.entity_id)!==sid(id)||out.deleted_at||Number(out.revision)!==Number(old.revision)+1||!equal9901(out.data,next))throw Error('Resposta divergente. NÃO repita antes de conferir na nuvem.');
 let proof;
 try{proof=await remote('factionPayments',id)}
 catch(e){throw Error('A gravação pode ter sido recebida, mas a releitura falhou. NÃO repita antes de conferir na nuvem. '+sid(e?.message))}
 if(!checks(proof.data)||Number(proof.revision)!==Number(out.revision)||!equal9901(proof.data,next))throw Error('A alteração não foi comprovada na releitura. NÃO repita antes de conferir na nuvem.');
 if(actor9901()!==actor||root.__HLGB_AUTH_READY!==true||!root.hlgbRecordCanWrite('factionPayments')||(!equal9901(payment(id),old.data)&&!equal9901(payment(id),proof.data)))throw Error('Alteração recebida, mas sessão ou cópia local mudou. NÃO repita antes de conferir na nuvem.');
 root.hlgbApplyRecordRow(proof);if(!equal9901(payment(id),proof.data))throw Error('Cópia local não confirmou. NÃO repita antes de conferir na nuvem.');
 try{root.localSaveOnly?.()}catch(e){console.warn('[HLGB '+V+'] cópia local',e)}
 return proof.data;
}
async function changePayee(id,targetId,note){
 if(state.busy)throw Error('Outra alteração está em andamento.');
 state.busy=true;state.lastError='';
 try{
  if(root.__HLGB_PAYEE_SYNC_PATCH_95104!==true)
   throw Error('Proteção da rotina antiga de sincronização indisponível. Troca de facção bloqueada.');
  const reason=sid(note);
  if(reason.length<6||reason.length>700)throw Error('Informe o motivo da troca de facção (6 a 700 caracteres).');
  const actor=actor9901(),old=await verifyPayment(id),p=old.data;
  if(norm(p.status)!=='pendente'||cents(p.paidAmount)!==0||
     (Array.isArray(p.paymentHistory)&&p.paymentHistory.length))
   throw Error('Só é permitido trocar o destinatário de um pagamento integralmente pendente.');
  if((await hubCheck(id)).length)throw Error('Há saída vinculada no Hub. Concilie o financeiro antes de trocar o recebedor.');
  const from=sid(p.factionName),to=await readMaster(targetId,'faccao');
  if(norm(from)===norm(to.name))throw Error('A facção de destino deve ser diferente da atual.');
  const now=new Date().toISOString();
  const history=Array.isArray(p.payeeTransferHistoryV95104)?p.payeeTransferHistoryV95104.slice():[];
  const event={id:'payee-change-'+sid(id)+'-'+sid(old.revision+1),at:now,
   fromName:from,toName:sid(to.name),fromMasterId:sid(p.factionMasterId)||null,
   toMasterId:sid(targetId),reason};
  if(history.some(x=>sid(x.id)===event.id))throw Error('Esta transferência já foi registrada. Atualize a tela.');
  const next={...p,factionName:sid(to.name),factionMasterId:to.id,
    pix:sid(to.pix||''),payeeTransferV95104:{toName:sid(to.name),toMasterId:sid(targetId),
       toPix:sid(to.pix||''),fromName:history[0]?.fromName||from,updatedAt:now},
    payeeTransferHistoryV95104:[...history,event],updatedAt:now};
  const saved=await saveAndRead(id,next,v=>
   sid(v.factionName)===sid(to.name)&&sid(v.factionMasterId)===sid(targetId)&&
   cents(v.value)===cents(p.value)&&sid(v.status)==='Pendente'&&
   Array.isArray(v.payeeTransferHistoryV95104)&&
   v.payeeTransferHistoryV95104.some(e=>sid(e.id)===event.id),old,actor);
  state.lastResult={kind:'transfer',paymentId:sid(id),from,to:sid(to.name),total:Number(saved.value)};
  refresh();return state.lastResult;
 }catch(e){state.lastError=sid(e?.message||e);throw e}
 finally{state.busy=false}
}
async function markPreviouslyPaid(id,date,method,note,reference=''){
 if(state.busy)throw Error('Outra alteração está em andamento.');
 state.busy=true;state.lastError='';
 try{
  if(!/^\d{4}-\d{2}-\d{2}$/.test(sid(date))||date>new Date().toISOString().slice(0,10))
   throw Error('Informe a data real do pagamento, sem data futura.');
  if(!sid(method))throw Error('Informe a forma de pagamento anterior.');
  const observation=sid(note);
  if(observation.length<6||observation.length>700)
   throw Error('Explique onde e por que essa peça já foi paga (6 a 700 caracteres).');
  if(sid(reference).length>120)throw Error('Referência do pagamento muito longa.');
  const actor=actor9901(),old=await verifyPayment(id),p=old.data;
  if(norm(p.status)!=='pendente'||cents(p.paidAmount)!==0)
   throw Error('Somente pagamento integralmente pendente e sem baixa anterior pode ser marcado.');
  if(Array.isArray(p.paymentHistory)&&p.paymentHistory.length)
   throw Error('Já existe histórico de pagamento. Concilie antes de registrar novamente.');
  if((await hubCheck(id)).length)
   throw Error('Já existe uma saída vinculada a este pagamento no Hub. Concilie a saída anterior antes.');
  await verifyDeliveryBalance9739(p);
  const netCents=cents(p.value)-cents(p.discountAmount);
  if(netCents<=0||netCents>cents(p.value))
   throw Error('Valor líquido incoerente; confira abatimentos antes de marcar como pago.');
  const at=new Date().toISOString();
  const event={id:'already-paid-'+sid(id),date,paid:netCents/100,discount:0,method,
    observation:'Já pago anteriormente: '+observation,reference:sid(reference),
    source:'hlgb-existing-payment-v95104',at};
  const reconciliation={status:'pendente_conciliacao_bancaria',source:'ja_pago_fora_do_fluxo',
    amount:netCents/100,date,method,reference:sid(reference),note:observation,at};
  const next={...p,status:'Pago',paidAmount:netCents/100,
   paymentDate:date,paymentMethod:sid(method),
   paymentHistory:[event],previouslyPaidV95104:reconciliation,
   observation:memoText(p.observation,'Já pago em '+date+' via '+sid(method)+
    '. '+observation+(reference?' · Ref.: '+sid(reference):'')),updatedAt:at};
  const saved=await saveAndRead(id,next,v=>
   norm(v.status)==='pago'&&cents(v.paidAmount)===netCents&&
   v.previouslyPaidV95104?.status==='pendente_conciliacao_bancaria'&&
   Array.isArray(v.paymentHistory)&&v.paymentHistory.some(e=>sid(e.id)===event.id),old,actor);
  state.lastResult={kind:'already-paid',paymentId:sid(id),value:Number(saved.paidAmount),
   reconciliation:'pendente_conciliacao_bancaria'};
  refresh();return state.lastResult;
 }catch(e){state.lastError=sid(e?.message||e);throw e}
 finally{state.busy=false}
}
// Commercial single-record correction. No multi-record settlement and no
// three-way merge retry. A concurrent payment must win/lose by revision.
const canonical9901=v=>Array.isArray(v)?v.map(canonical9901):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical9901(v[k])])):v;
const equal9901=(a,b)=>JSON.stringify(canonical9901(a))===JSON.stringify(canonical9901(b));
const actor9901=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:typeof currentUser==='function'?currentUser()?.id:root.currentUser?.()?.id)}catch(_){return ''}};
function adjustmentAvailable9901(){
 try{return root.__HLGB_AUTH_READY===true&&!!actor9901()&&root.__HLGB_PAYEE_SYNC_PATCH_95104===true&&typeof root.hlgbRecordRpcSave==='function'&&typeof root.hlgbApplyRecordRow==='function'&&typeof root.hlgbRecordCanWrite==='function'&&root.hlgbRecordCanWrite('factionPayments')===true&&typeof canOpenPage==='function'&&canOpenPage('pagamentosFaccoes')===true&&canOpenPage('faccoes')===true&&typeof root.hlgbFactionAcertoUnified95102?.normalAdjustmentPreview==='function'&&typeof root.hlgbFactionAcertoUnified95102?.currentData==='function'}catch(_){return false}
}
async function adjustNormal9901(groupKey,id,input,expected){
 if(state.busy)throw Error('Outra alteração está em andamento.');
 state.busy=true;state.lastError='';
 const actor=actor9901(),ensure=()=>{if(!adjustmentAvailable9901()||actor9901()!==actor)throw Error('Sessão ou autorização alterada. Reabra o acerto.');if(root.hlgbWalConfirmedReplay9333?.state?.busy||root.hlgbWalSingleAuthority9339?.status?.()?.scanBusy)throw Error('Sincronização em andamento. Confira antes de alterar.')};
 let sent=false;
 try{
  ensure();canWrite();
  const api=root.hlgbFactionAcertoUnified95102,initial=api.normalAdjustmentPreview(api.currentData(),groupKey,id,input,true);
  if(initial.state!=='preview-only'||!equal9901(initial,expected))throw Error('Acerto mudou. Calcule novamente antes de salvar.');
  await cleanWal(id);ensure();
  const old=await remote('factionPayments',id),local=payment(id),v=old.data;
  if(!active(local)||!equal9901(v,local)||v.manual||v.previouslyPaidV95104||v.payeeTransferV95104||v.lastGroupSettlementId||v.weeklySettlementV9883)throw Error('Registro ou histórico divergente. Atualize a consulta.');
  const service=await remote('factions',initial.factionServiceId),localService=arr('factions').find(x=>sid(x.id)===initial.factionServiceId);
  if(!equal9901(service.data,localService))throw Error('Entrega mudou na nuvem. Atualize a consulta.');
  const owner=await readMaster(v.factionMasterId,'faccao');
  if(!sid(owner.id)||norm(owner.name)!==norm(v.factionName))throw Error('Identidade da facção mudou.');
  await verifyDeliveryBalance9739(v);
  if((await hubCheck(id)).length)throw Error('Há lançamento vinculado no Hub. Concilie antes de corrigir.');
  const prior=v.settlementAdjustmentV9879,history=v.settlementAdjustmentHistoryV9901??[];
  if(!Array.isArray(history)||history.length>=100||prior&&(!history.length||!equal9901(history[history.length-1],prior))||!prior&&history.length)throw Error('Histórico de correção a conferir.');
  const fresh=api.normalAdjustmentPreview(api.currentData(),groupKey,id,input,true);
  if(!equal9901(initial,fresh))throw Error('Acerto mudou durante a consulta.');
  await cleanWal(id);ensure();
  if(!equal9901(payment(id),v))throw Error('Registro local alterado durante a consulta.');
  const before=await remote('factionPayments',id);
  if(before.revision!==old.revision||!equal9901(before.data,v))throw Error('Revisão mudou. Calcule novamente.');
  const reference=typeof root.crypto?.randomUUID==='function'?root.crypto.randomUUID():'';
  if(!reference)throw Error('Referência segura indisponível.');
  const adjustment={reference,deliveredQuantity:initial.deliveredQuantity,payableQuantity:initial.payableQuantity,deliveryDate:initial.deliveryDate,previousPayableQuantity:initial.previousPayableQuantity,previousUnitCents:initial.previousUnitCents,unitCents:initial.proposedUnitCents,previousCents:initial.previousCents,totalCents:initial.proposedCents,reason:initial.reason,actor};
  const next={...v,unitPrice:initial.proposedUnitCents/100,value:initial.proposedCents/100,settlementAdjustmentV9879:adjustment,settlementAdjustmentHistoryV9901:[...history,adjustment],updatedAt:new Date().toISOString()};
  // CAS against the confirmed server revision, not the generic auto-merge path.
  ensure();sent=true;
  const ack=await root.hlgbRecordRpcSave('factionPayments',sid(id),next,Number(old.revision),false);
  if(ack?.applied!==true||sid(ack.module)!=='factionPayments'||sid(ack.entity_id)!==sid(id)||Number(ack.revision)!==Number(old.revision)+1||ack.deleted_at||!equal9901(ack.data,next))throw Error('Servidor não confirmou exatamente a revisão.');
  const read=await remote('factionPayments',id),sourceAfter=await remote('factions',initial.factionServiceId);
  if(Number(read.revision)!==Number(ack.revision)||!equal9901(read.data,next)||sourceAfter.revision!==service.revision||!equal9901(sourceAfter.data,service.data))throw Error('Registro ou entrega mudou durante a confirmação.');
  await cleanWal(id);ensure();
  if(!equal9901(payment(id),v)&&!equal9901(payment(id),read.data))throw Error('Há alteração local concorrente.');
  root.hlgbApplyRecordRow(read);
  if(!equal9901(payment(id),read.data))throw Error('Cópia local ainda não confirmou o registro remoto.');
  try{root.localSaveOnly?.()}catch(_){}
  state.lastResult={kind:'normal-adjustment',paymentId:sid(id),reference,physicalQuantity:initial.deliveredQuantity,payableQuantity:initial.payableQuantity,total:next.value};
  refresh();return state.lastResult;
 }catch(e){state.lastError=sid(e?.message||e);if(sent)throw Error('Correção sem confirmação integral nesta sessão. NÃO repita antes de atualizar e conferir o registro: '+state.lastError);throw e}
 finally{state.busy=false}
}
async function verifyWeekly9903(groupKey,scopeKey,expected){
 if(state.busy)throw Error('Outra conferência está em andamento.');
 state.busy=true;
 const actor=actor9901(),api=root.hlgbFactionAcertoUnified95102;
 const ensure=()=>{if(!actor||actor9901()!==actor||root.__HLGB_AUTH_READY!==true||typeof root.cloudRequest!=='function'||typeof canOpenPage!=='function'||!['faccoes','pagamentosFaccoes','hubFinanceiro'].every(p=>canOpenPage(p)===true)||typeof api?.weeklyPaymentPreview!=='function')throw Error('Sessão ou acesso à conferência do Hub indisponível.');if(root.hlgbWalConfirmedReplay9333?.state?.busy||root.hlgbWalSingleAuthority9339?.status?.()?.scanBusy)throw Error('Sincronização em andamento.')};
 const snapshot=()=>api.weeklyPaymentPreview(api.currentData(),groupKey,scopeKey,true);
 try{
  ensure();const p=snapshot();
  if(p.state!=='local-conference-only'||!equal9901(p,expected))throw Error('Acerto mudou. Reabra a conferência.');
  const owner=await remote('factionMasters',p.masterId);
  if(!equal9901(owner.data,master(p.masterId))||owner.data.active===false)throw Error('Cadastro da facção mudou.');
  const filter='&data->>factionMasterId=eq.'+encodeURIComponent(p.masterId)+'&deleted_at=is.null';
  const ownerRows=await pagedRows9903('factionPayments',filter);
  const localOwner=arr('factionPayments').filter(r=>sid(r?.factionMasterId)===p.masterId&&!r.deleted&&!r._deleted&&!r.tombstone&&!r.deleted_at&&!r.deletedAt);
  const byId=new Map(localOwner.map(r=>[sid(r.id),r]));
  if(byId.size!==localOwner.length||ownerRows.length!==localOwner.length||ownerRows.some(r=>r.deleted_at||!equal9901(r.data,byId.get(sid(r.entity_id)))))throw Error('Carteira da facção diverge da nuvem. Atualize antes de conferir.');
  const ids=new Set(),sources=new Map();
  for(const item of p.items){
   ensure();await cleanWal(item.id);
   const r=ownerRows.find(r=>sid(r.entity_id)===item.id);
   if(!r||!equal9901(r.data,payment(item.id)))throw Error('Item do acerto diverge da nuvem.');
   ids.add(item.id);if(item.groupId)ids.add(sid(item.groupId));
   if(item.kind==='normal'){
    const fid=sid(r.data.factionServiceId);if(!fid)throw Error('Entrega sem vínculo.');
    if(!sources.has(fid)){
     const source=await remote('factions',fid);
     if(!equal9901(source.data,arr('factions').find(f=>sid(f.id)===fid)))throw Error('Entrega mudou na nuvem.');
     await verifyDeliveryBalance9739(r.data);sources.set(fid,source);
    }
   }
  }
  if(linkedHub9903(await pagedRows9903('hubFinanceEntries'),ids).length)throw Error('Já existe vínculo no Hub. Concilie antes de pagar.');
  const again=await pagedRows9903('factionPayments',filter);
  if(!equal9901(ownerRows,again))throw Error('Carteira alterada durante a conferência.');
  for(const [id,source] of sources){if(!equal9901(source,await remote('factions',id)))throw Error('Entrega alterada durante a conferência.')}
  if(!equal9901(owner,await remote('factionMasters',p.masterId)))throw Error('Cadastro alterado durante a conferência.');
  for(const item of p.items)await cleanWal(item.id);
  if(linkedHub9903(await pagedRows9903('hubFinanceEntries'),ids).length)throw Error('Vínculo no Hub surgiu durante a conferência. Concilie antes de pagar.');
  ensure();if(!equal9901(p,snapshot()))throw Error('Acerto local alterado durante a conferência.');
  return {state:'observed-remote-lines',count:p.items.length,totalCents:p.totalCents,canWrite:false,atomic:false};
 }finally{state.busy=false}
}
async function settleWeekly(groupKey,scopeKey,preview,day,method,reference,stillOpen){
 const actor=actor9901();
 const ensure=()=>{
  if(!stillOpen()||!scopeAllowed9973()||actor9901()!==actor||root.hlgbRecordCanWrite('hubFinanceEntries')!==true)throw Error('Sessão ou permissão alterada.');
 };
 ensure();
 await verifyWeekly9903(groupKey,scopeKey,preview);
 if(state.busy)throw Error('Outra operação em andamento.');
 state.busy=true;
 try{
  const keys=[['factionMasters',preview.masterId],['hubFinanceEntries','faction-week-'+reference]],items=[],before=[];
  for(const item of preview.items){
   const row=await remote('factionPayments',item.id);
   if(!equal9901(row.data,payment(item.id)))throw Error('Atualize o acerto antes de registrar.');
   keys.push(['factionPayments',item.id]);
   if(item.kind==='normal')keys.push(['factions',sid(row.data.factionServiceId)]);
   before.push(row);items.push({id:item.id,revision:Number(row.revision),amountCents:item.amountCents});
  }
  await scopeGuard9973(keys,ensure);ensure();
  const api=root.hlgbFactionAcertoUnified95102;
  if(!equal9901(api.weeklyPaymentPreview(api.currentData(),groupKey,scopeKey,true),preview))throw Error('O acerto mudou. Reabra a conferência.');
  const req={p_owner:preview.masterId,p_week:preview.weekStart,p_ref:reference,p_date:day,p_method:method,p_expected:items,p_amount:preview.totalCents};
  const ack=await root.cloudRequest('rpc/hlgb_settle_faction_week',{method:'POST',body:JSON.stringify(req)});
  ensure();
  if(ack?.reference!==reference||ack.hubId!=='faction-week-'+reference||Number(ack.amountCents)!==preview.totalCents)throw Error('Retorno da baixa inconclusivo.');
  const hub=await remote('hubFinanceEntries',ack.hubId),rows=[];
  if(!equal9901(hub.data.paymentIds,items.map(i=>i.id))||hub.data.sourceId!==reference||Math.round(hub.data.value*100)!==preview.totalCents||hub.data.realizedAt!==day||hub.data.paymentMethod!==method)throw Error('Confira o recibo no Hub.');
  for(const item of items){
   const row=await remote('factionPayments',item.id);
   if(Number(row.revision)!==item.revision+1||row.data.status!=='Pago'||row.data.weeklySettlementV9883?.hubId!==ack.hubId||Math.round(row.data.paidAmount*100)!==item.amountCents)throw Error('Confira o histórico do acerto.');
   rows.push(row);
  }
  await scopeGuard9973(keys,ensure);ensure();
  if(rows.some((row,i)=>!equal9901(payment(items[i].id),before[i].data)&&!equal9901(payment(items[i].id),row.data)))throw Error('Alteração local concorrente.');
  for(const row of [hub,...rows])root.hlgbApplyRecordRow(row);
  try{root.localSaveOnly?.()}catch(_){}
  return ack;
 }finally{state.busy=false}
}
// Confirm existing payee identity and delivery scope, without payment or price changes.
function scopePlan9973(d,mid,group=null){
 const live=x=>x&&!x.deleted&&!x.deletedAt&&!x.deleted_at&&!x._deleted&&!x.tombstone&&!x.manualCanceledV9590, name=x=>sid(x).toLowerCase();
 const all=(d.factionPayments||[]).filter(live),masters=(d.factionMasters||[]).filter(live),fs=(d.factions||[]).filter(live),m=masters.find(x=>sid(x.id)===sid(mid)&&x.active!==false);
 const fail=()=>({ok:false,items:[],blocked:[]});
 if(!m||!sid(m.name)||sid(m.factionRoleV9577||'faccao')!=='faccao'||masters.filter(x=>x.active!==false&&name(x.name)===name(m.name)).length!==1)return fail();
 const rows=all.filter(p=>group===null?!p.manual&&!sid(p.factionMasterId)&&name(p.factionName)===name(m.name):sid(p.manualGroupId)===group),items=[],blocked=[];
 for(const p of rows){
  const k=sid(p.id);let day=null;
  let ok=k&&all.filter(x=>sid(x.id)===k).length===1&&p.status==='Pendente'&&name(p.factionName)===name(m.name)&&(!sid(p.factionMasterId)||sid(p.factionMasterId)===sid(mid))&&Number(p.paidAmount??0)===0&&Number(p.discountAmount??0)===0&&Array.isArray(p.paymentHistory??[])&&!(p.paymentHistory??[]).length&&!p.weeklySettlementV9883&&!p.lastGroupSettlementId&&!p.previouslyPaidV95104&&sid(p.serviceModeV9577||'faccao')==='faccao';
  if(group===null){const matches=fs.filter(f=>sid(f.id)===sid(p.factionServiceId)&&name(f.name)===name(m.name)),f=matches[0],hist=Array.isArray(f?.deliveryHistory)?f.deliveryHistory.filter(x=>sid(x.id)===sid(p.deliveryId)&&x.deleted!==true&&!['cancelado','excluido'].includes(norm(x.status))):[];ok=ok&&matches.length===1&&hist.length===1&&Number(hist[0]?.qty)===Number(p.quantity)&&Number(f?.done)>=Number(p.quantity)&&all.filter(x=>sid(x.factionServiceId)===sid(p.factionServiceId)&&sid(x.deliveryId)===sid(p.deliveryId)&&!['cancelado','excluido'].includes(norm(x.status))).length===1;day=sid(hist[0]?.date);ok=ok&&/^\d{4}-\d{2}-\d{2}$/.test(day)}
  else{day=sid(p.manualDeliveryDateV9875)||null;ok=ok&&p.manual===true&&(!sid(p.manualDeliveryOwnerV9875)||sid(p.manualDeliveryOwnerV9875)===sid(mid))}
  if(ok)items.push({id:k,description:sid(p.description)||k,quantity:p.quantity,value:p.value,date:day});else blocked.push(k);
 }
 return {ok:items.length>0&&(group===null||!blocked.length&&new Set(items.map(x=>x.date).filter(Boolean)).size<=1),name:sid(m.name),items,blocked,masterId:sid(mid),group};
}
const scopePending9973=new Map();
const scopeAllowed9973=()=>{try{return root.__HLGB_AUTH_READY===true&&!!actor9901()&&typeof root.cloudRequest==='function'&&root.hlgbRecordCanWrite?.('factionPayments')===true&&typeof root.hlgbApplyRecordRow==='function'&&['faccoes','pagamentosFaccoes','hubFinanceiro'].every(k=>canOpenPage(k)===true)}catch(_){return false}};
async function scopeGuard9973(keys,ensure){
 const g=root.hlgbWalIdbGuard9536;if(!g?.probe||!g?.ids||typeof root.hlgbRecordPendingIdentitySet9535!=='function')throw Error('Proteção da fila indisponível.');
 await g.probe();ensure();const s=g.status?.(),a=g.ids(),b=root.hlgbRecordPendingIdentitySet9535();
 if(!s||s.readFailed!==false||s.localReadFailed===true||s.unsupported===true||!a||s.entryCount!==a.size||!b)throw Error('Fila não confirmada.');
 const ids=new Set([...a,...b].map(String));for(const [m,k] of keys)if(ids.has(m+'::'+k)||ids.has(m+'|'+k))throw Error('Alteração local pendente.');
 for(const [key,field] of [['hlgb_durable_wal_v1','entries'],['hlgb_records_pending_v91','modules']]){
  const raw=localStorage.getItem(key);if(raw===null)continue;const rows=JSON.parse(raw)?.[field];if(!rows||typeof rows!=='object'||Array.isArray(rows))throw Error('Fila inválida.');
  if(field==='entries'){for(const [k,x] of Object.entries(rows)){if(!x||typeof x!=='object')throw Error('Fila inválida.');if(keys.some(([m,id])=>k===m+'::'+id||k===m+'|'+id||x.module===m&&sid(x.id)===id))throw Error('Alteração local pendente.')}}
  else for(const [m,list] of Object.entries(rows)){if(!Array.isArray(list))throw Error('Fila inválida.');for(const x of list){if(x?.id==null)throw Error('Fila inválida.');if(keys.some(([mod,k])=>mod===m&&sid(x.id)===k))throw Error('Alteração local pendente.')}}
 }
}
function scopeProof9973(r,old,p,actor,day){
 const ev=r?.data?.scopeConfirmationV9973;
 if(!r||r.module!=='factionPayments'||sid(r.entity_id)!==sid(old.entity_id)||r.deleted_at!==null||Number(r.revision)!==Number(old.revision)+1||ev?.operationId!==p.p_operation||ev.masterId!==p.p_master||ev.actor!==actor||ev.reason!==p.p_reason||ev.date!==day||!Number.isFinite(Date.parse(ev.at))||sid(r.data.factionMasterId)!==p.p_master)return false;
 if(p.p_group!==null&&(r.data.manualDeliveryOwnerV9875!==p.p_master||r.data.manualDeliveryDateV9875!==day))return false;
 const a={...r.data},b={...old.data};for(const k of ['factionMasterId','scopeConfirmationV9973',...(p.p_group!==null?['manualDeliveryOwnerV9875','manualDeliveryDateV9875']:[])]){delete a[k];delete b[k]}return equal9901(a,b);
}
async function verifyScope9973(item,ensure){
 const rows=[];for(const old of item.old){ensure();const r=await remote('factionPayments',old.entity_id);if(!scopeProof9973(r,old,item.p,item.actor,item.days.get(sid(old.entity_id))))throw Error('Gravação não confirmada. Não reenvie; atualize e confira.');rows.push(r)}
 await scopeGuard9973(item.keys,ensure);ensure();
 if(rows.some((r,i)=>!equal9901(payment(r.entity_id),item.old[i].data)&&!equal9901(payment(r.entity_id),r.data)))throw Error('Cópia local mudou. Atualize.');
 for(const r of rows)root.hlgbApplyRecordRow(r);if(rows.some(r=>!equal9901(payment(r.entity_id),r.data)))throw Error('Atualize a cópia local.');
 try{root.localSaveOnly?.()}catch(_){}scopePending9973.delete(item.actor);refresh();return rows.length;
}
async function confirmScope9973(mid,group,ids,day,reason,expected){
 const actor=actor9901(),ensure=()=>{if(!scopeAllowed9973()||actor9901()!==actor)throw Error('Sessão alterada.')};ensure();
 if(state.busy||scopePending9973.has(actor))throw Error('Outra operação em andamento ou pendente de conferência.');
 state.busy=true;try{
  const plan=scopePlan9973(dbRef(),mid,group),chosen=plan.items.filter(x=>ids.includes(x.id));
  if(!plan.ok||!equal9901(plan,expected)||!ids.length||ids.length>50||new Set(ids).size!==ids.length||chosen.length!==ids.length||group!==null&&chosen.length!==plan.items.length||sid(reason).length<6||sid(reason).length>500)throw Error('Confira seleção e justificativa.');
  if(group!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||chosen.some(x=>x.date&&x.date!==day)))throw Error('Confira data real da entrega.');
  const old=[],days=new Map(),keys=[['factionMasters',sid(mid)]];
  for(const x of chosen){keys.push(['factionPayments',x.id]);if(group===null)keys.push(['factions',sid(payment(x.id)?.factionServiceId)])}
  await scopeGuard9973(keys,ensure);const owner=await remote('factionMasters',mid);
  if(!equal9901(owner.data,master(mid)))throw Error('Cadastro alterado.');
  for(const x of chosen){ensure();const r=await remote('factionPayments',x.id);if(!equal9901(r.data,payment(x.id)))throw Error('Acerto alterado.');if(group===null){const f=await remote('factions',r.data.factionServiceId);if(!equal9901(f.data,arr('factions').find(z=>sid(z.id)===sid(r.data.factionServiceId))))throw Error('Entrega alterada.');await verifyDeliveryBalance9739(r.data)}old.push(r);days.set(x.id,group===null?x.date:day)}
  if(group!==null){const a=await pagedRows9903('factionPayments','&data->>manualGroupId=eq.'+encodeURIComponent(group)+'&deleted_at=is.null');if(a.length!==old.length||a.some(r=>!old.some(x=>x.entity_id===r.entity_id&&x.revision===r.revision&&equal9901(x.data,r.data))))throw Error('Grupo incompleto.')}
  if(linkedHub9903(await pagedRows9903('hubFinanceEntries'),new Set([...ids,...(group===null?[]:[group])])).length)throw Error('Já existe vínculo no Hub.');
  await scopeGuard9973(keys,ensure);ensure();if(!equal9901(scopePlan9973(dbRef(),mid,group),plan))throw Error('Acerto alterado.');
  const p={p_master:sid(mid),p_master_revision:Number(owner.revision),p_items:old.map(r=>({id:sid(r.entity_id),revision:Number(r.revision)})),p_group:group,p_delivery_day:group===null?null:day,p_operation:root.crypto.randomUUID(),p_reason:sid(reason),p_confirmed:true},item={actor,p,old,days,keys};scopePending9973.set(actor,item);
  try{await root.cloudRequest('rpc/hlgb_confirm_faction_scope',{method:'POST',body:JSON.stringify(p)})}catch(_){}
  return await verifyScope9973(item,ensure);
 }finally{state.busy=false}
}
function openScope9973(mid,group=null){
 if(!scopeAllowed9973())throw Error('Acesso a Facções, Pagamentos e Hub necessário.');
 const actor=actor9901(),p=scopePlan9973(dbRef(),mid,group),pending=scopePending9973.get(actor);if(!p.ok&&!pending)throw Error('Nenhum vínculo elegível. Confira entrega e cadastro.');
 const html='<section id="scope9973"><p><b>'+esc(p.name||'Conferir vínculo')+'</b> · Sem alterar valores ou dar baixa.</p><p>'+p.blocked.length+' itens não elegíveis; conferir individualmente.</p>'+p.items.map((x,i)=>'<label style="display:block"><input type="checkbox" data-scope9973-index="'+i+'" '+(group!==null?'checked disabled':'')+'> '+esc(x.description)+' · '+esc(x.quantity)+' peças · '+esc(money(x.value))+' · '+esc(x.date||'Data a conferir')+'</label>').join('')+(group!==null?'<label>Data real de entrega<input type="date" id="scope9973-day" value="'+esc(p.items.find(x=>x.date)?.date||'')+'"></label>':'')+'<label>Justificativa<textarea id="scope9973-reason" maxlength="500"></textarea></label><label><input type="checkbox" id="scope9973-confirm"> Conferi o recebedor e a entrega.</label><p id="scope9973-feedback" role="status"></p><button type="button" id="scope9973-save">Confirmar vínculo</button><button type="button" id="scope9973-check">Conferir na nuvem</button></section>';
 openModalSafe('Confirmar vínculo e entrega',html);const host=document.getElementById('scope9973'),save=document.getElementById('scope9973-save'),check=document.getElementById('scope9973-check'),out=document.getElementById('scope9973-feedback');
 const active=()=>host?.isConnected&&scopeAllowed9973()&&actor9901()===actor,controls=()=>{if(active()){save.disabled=state.busy||scopePending9973.has(actor)||!p.ok;check.disabled=state.busy||!scopePending9973.has(actor)}};
 if(pending)out.textContent='Operação sem confirmação; confira na nuvem, sem reenviar.';
 save.onclick=async()=>{if(!active()||save.disabled||!document.getElementById('scope9973-confirm')?.checked)return;const ids=[...host.querySelectorAll('[data-scope9973-index]')].filter(x=>x.checked).map(x=>p.items[Number(x.dataset.scope9973Index)].id);if(!ids.length)return;save.disabled=true;try{const n=await confirmScope9973(mid,group,ids,document.getElementById('scope9973-day')?.value||'',document.getElementById('scope9973-reason')?.value,p);if(active())out.textContent=n+' vínculos confirmados; nenhuma baixa.'}catch(e){if(active())out.textContent=sid(e.message||e)}finally{controls()}};
 check.onclick=async()=>{if(!active()||state.busy||!scopePending9973.has(actor))return;state.busy=true;controls();try{const n=await verifyScope9973(scopePending9973.get(actor),()=>{if(!active())throw Error('Sessão alterada.')});if(active())out.textContent=n+' vínculos confirmados.'}catch(e){if(active())out.textContent=sid(e.message||e)}finally{state.busy=false;controls()}};controls();
}
function openModalSafe(title,html){
 if(typeof root.openModal!=='function')throw Error('Janela do HLGB indisponível.');
 root.openModal(title,html,()=>false);
}
function choices(row){
 const role=sid(row?.serviceModeV9577||'faccao');
 return arr('factionMasters').filter(x=>x?.active!==false&&sid(x.name)&&
    (role!=='faccao'||sid(x.factionRoleV9577||'faccao')==='faccao')&&
    norm(x.name)!==norm(row.factionName))
   .sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR'));
}
function openTransfer(id){
 const p=payment(id);
 if(!active(p)||norm(p.status)!=='pendente')throw Error('Abra um pagamento pendente para trocar a facção.');
 const list=choices(p);
 if(!list.length)throw Error('Não existe outra facção cadastrada disponível.');
 const html='<section id="hlgb-payee-v95104" class="panel" style="padding:12px">'+
  '<p><b>'+esc(p.description||'Serviço')+'</b> · '+esc(p.quantity)+' peças · '+money(p.value)+'</p>'+
  '<p>Recebedor atual: <b>'+esc(p.factionName)+'</b></p>'+
  '<div class="field"><label>Quem deve receber este acerto?</label><select id="payee104-target">'+
   '<option value="">Selecione a facção</option>'+
   list.map(m=>'<option value="'+esc(m.id)+'">'+esc(m.name)+'</option>').join('')+'</select></div>'+
  '<div class="field"><label>Motivo da transferência (obrigatório)</label>'+
   '<textarea id="payee104-note" rows="3" maxlength="700" placeholder="Ex.: Robe Gabrielle foi transferido da Vanessa para a Roseli."></textarea></div>'+
  '<p class="sub">Troca somente quem recebe este pagamento pendente. O envio de produção original, a entrega, o valor e o histórico permanecem. Nenhum pagamento será criado.</p>'+
  '<div id="payee104-feedback" role="status" class="sub"></div>'+
  '<button type="button" class="primary" id="payee104-submit">☁️ Salvar nova facção</button></section>';
 openModalSafe('Trocar facção do acerto',html);
 const b=document.getElementById('payee104-submit');
 b?.addEventListener('click',async()=>{
  const feedback=document.getElementById('payee104-feedback'),to=document.getElementById('payee104-target')?.value,
   reason=document.getElementById('payee104-note')?.value;
  if(b)b.disabled=true;
  if(feedback)feedback.textContent='Conferindo a nuvem antes de salvar…';
  try{const done=await changePayee(id,to,reason);
   if(feedback)feedback.textContent='✓ Destino confirmado na nuvem: '+done.to+'.';
   root.closeModal?.();
  }catch(e){if(feedback)feedback.textContent='⚠ '+sid(e.message||e);if(b)b.disabled=false}
 });
}
function openPriorPaid(id){
 const p=payment(id);
 if(!active(p)||norm(p.status)!=='pendente')throw Error('Este pagamento não está integralmente pendente.');
 const html='<section id="hlgb-paid-v95104" class="panel" style="padding:12px">'+
  '<p><b>'+esc(p.factionName)+'</b> · '+esc(p.description||'Serviço')+' · saldo '+money(Number(p.value)-Number(p.paidAmount||0)-Number(p.discountAmount||0))+'</p>'+
  '<div class="grid">'+
   '<div class="field"><label>Data em que já foi pago</label><input id="paid104-date" type="date"></div>'+
   '<div class="field"><label>Forma usada</label><select id="paid104-method"><option value="">Selecione</option>'+
    '<option>PIX</option><option>Transferência</option><option>Dinheiro</option><option>Cheque</option><option>Outro</option></select></div></div>'+
  '<div class="field"><label>Observação obrigatória</label><textarea id="paid104-note" rows="3" maxlength="700" placeholder="Ex.: pago no Pix anterior, não incluir no próximo acerto"></textarea></div>'+
  '<div class="field"><label>Identificação do comprovante / lançamento no banco (opcional)</label><input id="paid104-ref" maxlength="120" placeholder="Ex.: comprovante de 12/11"></div>'+
  '<p class="sub"><b>Não cria saída financeira:</b> marca este serviço como já pago e o retira do saldo pendente. O vínculo com o banco fica sinalizado como pendente de conciliação; nunca registra um segundo Pix ou pagamento no Hub.</p>'+
  '<div id="paid104-feedback" role="status" class="sub"></div>'+
  '<button id="paid104-submit" type="button" class="primary">☁️ Confirmar pagamento anterior</button></section>';
 openModalSafe('Marcar peça já paga',html);
 const b=document.getElementById('paid104-submit');
 b?.addEventListener('click',async()=>{
  const f=document.getElementById('paid104-feedback'),date=document.getElementById('paid104-date')?.value,
   method=document.getElementById('paid104-method')?.value,note=document.getElementById('paid104-note')?.value,
   ref=document.getElementById('paid104-ref')?.value;
  if(typeof root.confirm==='function'&&!root.confirm('Confirma que o valor já saiu do banco anteriormente? Não será criada nova saída financeira.'))return;
  if(b)b.disabled=true;if(f)f.textContent='Conferindo pagamentos anteriores e a nuvem…';
  try{await markPreviouslyPaid(id,date,method,note,ref);
   if(f)f.textContent='✓ Pagamento anterior confirmado; conciliação bancária sinalizada.';
   root.closeModal?.();
  }catch(e){if(f)f.textContent='⚠ '+sid(e.message||e);if(b)b.disabled=false}
 });
}
function refresh(){
 try{root.renderFactionPayments?.()}catch(e){console.warn('[HLGB '+V+'] render',e)}
 try{root.hlgbFactionAcertoUnified95102?.render?.()}catch(e){console.warn('[HLGB '+V+'] acerto',e)}
 setTimeout(decorate,30);
}
function decorate(){
 const host=document.getElementById('factionPaymentTable');
 if(!host)return false;
 host.querySelectorAll('button[onclick*="editFactionPayment("]').forEach(edit=>{
  const onclick=sid(edit.getAttribute('onclick')),match=onclick.match(/editFactionPayment\((\d+)\)/);
  if(!match)return;
  const p=payment(match[1]),tr=edit.closest('tr'),cell=edit.parentElement;
  if(!p||!tr||!cell||p.manual)return;
  if(norm(p.status)==='pendente'&&!cell.querySelector('[data-payee104-id="'+esc(match[1])+'"]')){
   const transfer=document.createElement('button');transfer.type='button';transfer.className='secondary';
   transfer.textContent='↔ Trocar facção do acerto';transfer.setAttribute('data-payee104-id',match[1]);cell.appendChild(transfer);
   const paid=document.createElement('button');paid.type='button';paid.className='secondary';
   paid.textContent='✓ Já estava pago';paid.setAttribute('data-already-paid104-id',match[1]);cell.appendChild(paid);
  }
  if(p.previouslyPaidV95104&&!cell.querySelector('[data-reconcile104]')){
   const tip=document.createElement('span');tip.className='sub';tip.setAttribute('data-reconcile104','1');
   tip.textContent='Pago anteriormente · conciliação bancária pendente';cell.appendChild(tip);
  }
  if(p.payeeTransferV95104&&!cell.querySelector('[data-payee-history104]')){
   const tip=document.createElement('span');tip.className='sub';tip.setAttribute('data-payee-history104','1');
   tip.textContent='Original: '+sid(p.payeeTransferV95104.fromName);cell.appendChild(tip);
  }
 });
 return true;
}
function delegate(e){
 const b=e.target?.closest?.('[data-payee104-id], [data-already-paid104-id], [data-manual-payee104-group], [data-scope9973-master]');
 if(!b)return;
 e.preventDefault();e.stopPropagation();
 try{
  if(b.hasAttribute('data-scope9973-master'))openScope9973(b.getAttribute('data-scope9973-master'),b.getAttribute('data-scope9973-group'));
  else if(b.hasAttribute('data-payee104-id'))openTransfer(b.getAttribute('data-payee104-id'));
  else if(b.hasAttribute('data-already-paid104-id'))openPriorPaid(b.getAttribute('data-already-paid104-id'));
  else {
   const group=b.getAttribute('data-manual-payee104-group');
   if(typeof root.hlgbFactionManual9566?.openForm!=='function')throw Error('Editor de facções avulsas indisponível.');
   root.hlgbFactionManual9566.openForm(group);
  }
 }catch(err){alert('Não foi possível abrir a ação: '+sid(err?.message||err))}
}
function protectLegacyActions(){
 for(const name of ['reopenFactionPayment','deleteFactionPayment','editFactionPayment','saveFactionPaymentAndPay']){
  const previous=root[name];if(typeof previous!=='function'||previous.__hlgbPayeeGuard95104)continue;
  const wrapped=function(id){
   const p=payment(id);
   if(p&&(p.weeklySettlementV9883||p.lastGroupSettlementId||p.settlementAdjustmentV9879||(['reopenFactionPayment','deleteFactionPayment'].includes(name)&&(p.previouslyPaidV95104||p.payeeTransferV95104)))){
    alert('Este pagamento contém histórico protegido. Para editar a remuneração, use o editor do acerto consolidado. Para reabrir ou excluir, confira o histórico antes de qualquer alteração.');
    return false;
   }
   return previous.apply(this,arguments);
  };
  wrapped.__hlgbPayeeGuard95104=true;wrapped.__original=previous;root[name]=wrapped;
 }
}
function install(){
 if(typeof document==='undefined')return false;
 protectLegacyActions();
 if(!document.__hlgbPayeeClick95104){document.addEventListener('click',delegate);document.__hlgbPayeeClick95104=true}
 const old=root.renderFactionPayments;
 if(typeof old==='function'&&!old.__hlgbPayeeDecorate95104){
  const wrapper=function(){const out=old.apply(this,arguments);setTimeout(decorate,0);return out};
  wrapper.__hlgbPayeeDecorate95104=true;wrapper.__original=old;root.renderFactionPayments=wrapper;
 }
 setTimeout(decorate,0);return true;
}
root.hlgbFactionPayeeSettlement95104={version:V,changePayee,markPreviouslyPaid,openTransfer,openPriorPaid,
 install,decorate,adjustNormal9901,adjustmentAvailable9901,verifyWeekly9903,settleWeekly,scopePlan9973,openScope9973,status:()=>({...state}),_test:{active,compare,hubCheck,scopeProof9973}};
if(typeof document!=='undefined'){
 install();
 try{root.hlgbAfterLogin?.(()=>setTimeout(install,350),0)}catch(_){}
 root.addEventListener?.('hlgb:authenticated',()=>{scopePending9973.clear();setTimeout(install,250)});
 root.addEventListener?.('hlgb:logout',()=>scopePending9973.clear());
}
console.info('[HLGB] v'+V+' troca de recebedor + já pago com comprovacao sem segunda saida no Hub');
})(typeof window!=='undefined'?window:null);
