/* HLGB v95.76 — comprovantes PDF por nota e por recebimento.
 * Armazena PDFs como registros separados no módulo receipts, não infla
 * projectionInvoices, não marca como pago nem modifica WAL empresarial.
 * Sem confirmação remota, preserva seleção na janela e não anuncia sucesso. */
(function(){
'use strict';
const V='95.76',MODULE='receipts',MAX=750*1024,cache=new Map(),busy=new Set(),attempts=new Map();
if(window.hlgbNoteReceipts9576)return;
const sid=x=>String(x??''),esc=x=>sid(x).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;','\'':'&#39;'}[m]));
const fmt=x=>new Date(x).toLocaleString('pt-BR'),key=x=>sid(x);
const state={lastError:'',lastSuccess:'',lastReadback:'',lastNote:'',lastQuery:''};
const dbRef=()=>{try{return typeof db!=='undefined'?db:window.db}catch(_){return window.db||{}}};
const invoice=id=>(dbRef()?.projectionInvoices||[]).find(n=>sid(n?.id)===sid(id))||null;
async function assertSafe(id){
 if(window.__HLGB_AUTH_READY!==true)throw Error('Acesse o HLGB com login para anexar comprovantes.');
 const g=window.hlgbWalIdbGuard9536;
 if(typeof g?.probe!=='function'||typeof g?.ids!=='function')throw Error('Proteção de gravação não carregada. Atualize somente a página sem apagar dados.');
 await g.probe();
 if(g.status?.()?.readFailed)throw Error('A fila de sincronização não pôde ser lida.');
 const ids=new Set([...g.ids()||[],...window.hlgbRecordPendingIdentitySet9535?.()||[]].map(sid));
 if(ids.has(MODULE+'::'+id)||ids.has(MODULE+'|'+id))throw Error('Esse comprovante ainda possui envio pendente. Não duplicar.');
 if(typeof window.cloudEnsureFreshSession==='function')await window.cloudEnsureFreshSession(false);
}
function fileMime10003(bytes){
 if(bytes.length>=5&&[37,80,68,70,45].every((v,i)=>bytes[i]===v))return 'application/pdf';
 if(bytes.length>=5&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255&&bytes[bytes.length-2]===255&&bytes[bytes.length-1]===217)return 'image/jpeg';
 return '';
}
async function readFile(file){
 if(!file)throw Error('Selecione um comprovante PDF ou JPEG.');
 if(file.size<5||file.size>MAX)throw Error('Arquivo inválido ou maior que 750 KB. Reduza o tamanho para anexar.');
 const bytes=new Uint8Array(await file.arrayBuffer()),mime=fileMime10003(bytes);
 if(bytes.length!==file.size||bytes.length>MAX||!mime)throw Error('O arquivo escolhido não é um PDF ou JPEG válido.');
 const extension=mime==='image/jpeg'?'jpg':'pdf';
 let name=sid(file.name||'comprovante').replace(/[\\/]/g,'_').slice(0,125);
 if(!(mime==='image/jpeg'?/\.jpe?g$/i:/\.pdf$/i).test(name))name=name.replace(/\.[^.]+$/,'')+'.'+extension;
 let text='';for(let i=0;i<bytes.length;i+=16000)text+=String.fromCharCode.apply(null,bytes.slice(i,i+16000));
 return {name,mime,size:bytes.length,base64:btoa(text)};
}
function receiptBlob10003(rec){
 if(window.__HLGB_AUTH_READY!==true)throw Error('Sessão autenticada necessária.');
 const file=rec?.file;if(!file?.base64||file.base64.length>Math.ceil(MAX/3)*4)throw Error('Comprovante não localizado ou inválido.');
 const binary=atob(file.base64),bytes=new Uint8Array(binary.length);
 for(let i=0;i<bytes.length;i++)bytes[i]=binary.charCodeAt(i);
 const mime=fileMime10003(bytes);
 if(!mime||mime!==(file.mime||'application/pdf')||bytes.length>MAX)throw Error('Formato de comprovante inválido.');
 return new Blob([bytes],{type:mime});
}
function download(rec){
 const blob=receiptBlob10003(rec),url=URL.createObjectURL(blob),link=document.createElement('a');
 link.href=url;link.download=rec.file.name||('comprovante.'+(blob.type==='image/jpeg'?'jpg':'pdf'));document.body.appendChild(link);link.click();link.remove();
 setTimeout(()=>URL.revokeObjectURL(url),12000);
}
function preview(rec){
 const url=URL.createObjectURL(receiptBlob10003(rec)),tab=window.open(url,'_blank');
 if(!tab){URL.revokeObjectURL(url);throw Error('Permita abrir o comprovante em nova aba ou use Baixar arquivo.')}
 setTimeout(()=>URL.revokeObjectURL(url),300000);
 return true;
}
async function readRemote(id){
 if(typeof window.cloudRequest!=='function')throw Error('Consulta autenticada da nuvem indisponível.');
 const path='hlgb_records?select=entity_id,data,deleted_at&module=eq.'+MODULE+'&entity_id=eq.'+encodeURIComponent(sid(id))+'&limit=1';
 const rows=await window.cloudRequest(path,{method:'GET'});
 return Array.isArray(rows)&&rows[0]&&!rows[0].deleted_at?rows[0].data:null;
}
async function list(noteId){
 if(window.__HLGB_AUTH_READY!==true)throw Error('Sessão autenticada não disponível.');
 if(typeof window.cloudRequest!=='function')throw Error('Consulta de comprovantes não disponível nesta sessão.');
 const q='hlgb_records?select=entity_id,data,deleted_at&module=eq.'+MODULE+'&deleted_at=is.null&data->>projectionInvoiceId=eq.'+encodeURIComponent(sid(noteId))+'&data->>kind=eq.hlgb_note_payment_receipt&order=updated_at.desc&limit=1000';
 state.lastQuery=q;const rows=await window.cloudRequest(q,{method:'GET'});
 if(!Array.isArray(rows))throw Error('A lista de comprovantes não foi confirmada pela nuvem.');
 const a=rows.filter(r=>!r.deleted_at&&r.data?.kind==='hlgb_note_payment_receipt'&&sid(r.data?.projectionInvoiceId)===sid(noteId)).map(r=>r.data);
 cache.set(key(noteId),a);state.lastError='';
 return a;
}
async function receiptId9996(noteId,paymentId,pdf){
 const raw=JSON.stringify([sid(noteId),sid(paymentId),pdf.base64]);
 const cryptoApi=window.crypto;
 if(cryptoApi?.subtle&&typeof TextEncoder==='function'){
  const hash=await cryptoApi.subtle.digest('SHA-256',new TextEncoder().encode(raw));
  return 'notepdf-sha256-'+Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
 }
 // Legacy environments still keep a stable ID for the selected file during this session.
 const k=key(noteId),old=attempts.get(k);
 if(old&&old.raw===raw)return old.id;
 return 'notepdf-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,12);
}
function sameReceipt9996(remote,noteId,paymentId,pdf){
 return remote?.kind==='hlgb_note_payment_receipt'&&sid(remote.projectionInvoiceId)===sid(noteId)&&sid(remote.paymentId)===sid(paymentId)&&remote.file?.base64===pdf.base64&&(remote.file?.mime||'application/pdf')===pdf.mime;
}
function confirmed9996(noteId,remote){
 state.lastReadback=new Date().toISOString();state.lastSuccess='Comprovante confirmado na nuvem.';state.lastError='';
 cache.set(key(noteId),[remote,...(cache.get(key(noteId))||[]).filter(x=>sid(x.id)!==sid(remote.id))]);
 attempts.delete(key(noteId));return remote;
}
async function save(noteId,file,paymentId,onStage=()=>{}){
 if(busy.has(key(noteId)))throw Error('Um comprovante já está sendo enviado.');
 busy.add(key(noteId));state.lastError='';state.lastSuccess='';
 let id,pdf;
 try{
  const note=invoice(noteId);if(!note)throw Error('Nota não encontrada na sessão. Nenhum arquivo foi enviado.');
  if(window.__HLGB_AUTH_READY!==true)throw Error('Acesse o HLGB com login para anexar comprovantes.');
  onStage('Lendo o comprovante…');pdf=await readFile(file);
  const history=Array.isArray(note.paymentHistory)?note.paymentHistory:[];
  if(paymentId&&!history.some(p=>sid(p.id)===sid(paymentId)))throw Error('Recebimento escolhido não consta no histórico da nota.');
  id=await receiptId9996(noteId,paymentId,pdf);
  onStage('Conferindo se este comprovante já está salvo…');
  // Older random IDs are also matched by exact file content and receiving record.
  const existing=(await list(noteId)).find(r=>sameReceipt9996(r,noteId,paymentId,pdf));
  if(existing)return confirmed9996(noteId,existing);
  const remoteBefore=await readRemote(id);
  if(remoteBefore){if(sameReceipt9996(remoteBefore,noteId,paymentId,pdf))return confirmed9996(noteId,remoteBefore);throw Error('Identificador em conflito. Nenhum arquivo foi sobrescrito.')}
  attempts.set(key(noteId),{id,raw:JSON.stringify([sid(noteId),sid(paymentId),pdf.base64])});
  await assertSafe(id);
  const row={id,kind:'hlgb_note_payment_receipt',projectionInvoiceId:sid(noteId),paymentId:sid(paymentId),file:pdf,at:new Date().toISOString()};
  const fn=window.hlgbRecordSaveWithRetry;
  if(typeof fn!=='function')throw Error('O salvamento autenticado não está disponível.');
  onStage('Enviando comprovante…');
  let failure=null;
  try{const out=await fn(MODULE,id,row,false);if(!out||out.applied!==true)failure=Error(out?.reason||'O servidor não confirmou o anexo.')}catch(e){failure=e}
  onStage('Conferindo o arquivo gravado no servidor…');
  const remote=await readRemote(id);
  if(sameReceipt9996(remote,noteId,paymentId,pdf))return confirmed9996(noteId,remote);
  if(remote)throw Error('O conteúdo gravado difere do arquivo selecionado. Não reenvie.');
  throw Error(failure?'Envio ainda sem confirmação. Use Conferir comprovantes salvos antes de tentar novamente.':'O servidor ainda não confirmou o arquivo. Use Conferir comprovantes salvos.');
 }catch(e){state.lastError=sid(e?.message||e);throw e}
 finally{busy.delete(key(noteId))}
}
function show(noteId,host){
 if(!host||!invoice(noteId))return false;
 const mounted=host.querySelector('#hlgbNotePdf9576');if(mounted?.dataset.noteId===sid(noteId))return true;mounted?.remove();
 const note=invoice(noteId),payments=Array.isArray(note.paymentHistory)?note.paymentHistory:[];
 const sec=document.createElement('section');sec.id='hlgbNotePdf9576';sec.dataset.noteId=sid(noteId);sec.className='panel';sec.style.cssText='padding:12px;margin:12px 0';
 const opts=payments.map((p,i)=>'<option value="'+esc(p.id)+'">Recebimento '+(i+1)+' · '+esc(p.date||'sem data')+' · R$ '+Number(p.value||0).toFixed(2).replace('.',',')+'</option>').join('');
 sec.innerHTML='<h3 style="margin:0 0 8px">📎 Comprovantes dos pagamentos — PDF ou JPEG</h3>'+
 '<p class="sub">Anexe o PDF ou a foto JPEG/JPG do recebimento. Isso não altera o saldo nem confirma um pagamento por si só. Até 750 KB por arquivo.</p>'+
 '<div class="field"><label>Vincular ao recebimento (opcional)</label><select id="np76-payment"><option value="">Comprovante geral da nota</option>'+opts+'</select></div>'+
 '<div class="field"><label>Selecionar arquivo</label><input id="np76-file" type="file" accept=".pdf,.jpg,.jpeg,application/pdf,image/jpeg"></div>'+
 '<div class="toolbar"><button type="button" class="primary" id="np76-save">Salvar comprovante</button><button type="button" class="secondary" id="np76-check">Conferir comprovantes salvos</button></div>'+
 '<div id="np76-message" class="sub" role="status"></div><div id="np76-list" class="sub">Conferindo comprovantes na nuvem…</div>';
 const ref=host.querySelector('#ar65-feedback')||null;
 if(ref)ref.insertAdjacentElement('beforebegin',sec);else host.appendChild(sec);
 const feedback=sec.querySelector('#np76-message'),listNode=sec.querySelector('#np76-list');
 const paint=items=>{
  listNode.innerHTML=items.length?items.map(r=>'<div style="display:flex;gap:8px;align-items:center;margin:5px 0"><span>'+esc(r.file?.name||'Comprovante')+' · '+esc(fmt(r.at))+'</span><button type="button" class="primary" data-preview-pdf="'+esc(r.id)+'">Visualizar / ampliar</button> <button type="button" class="secondary" data-note-pdf="'+esc(r.id)+'">Baixar arquivo</button></div>').join(''):'Nenhum comprovante vinculado a esta nota.';
  listNode.querySelectorAll('[data-preview-pdf]').forEach(btn=>btn.addEventListener('click',()=>{try{const item=(cache.get(key(noteId))||[]).find(x=>sid(x.id)===sid(btn.dataset.previewPdf));if(item)preview(item)}catch(e){feedback.textContent='⚠ '+sid(e?.message||e)}}));
  listNode.querySelectorAll('[data-note-pdf]').forEach(btn=>btn.addEventListener('click',()=>{
   const item=(cache.get(key(noteId))||[]).find(x=>sid(x.id)===sid(btn.dataset.notePdf));if(item)download(item);
  }));
 };
 const checkBtn=sec.querySelector('#np76-check');let querySequence=0;
 async function refresh(){const seq=++querySequence;checkBtn.disabled=true;listNode.textContent='Conferindo comprovantes da nota…';try{const items=await list(noteId);if(seq!==querySequence)return;paint(items);const input=sec.querySelector('#np76-file'),file=input?.files?.[0],paymentId=sec.querySelector('#np76-payment')?.value||'';if(file){const pdf=await readFile(file);if(seq!==querySequence)return;const found=items.find(r=>sameReceipt9996(r,noteId,paymentId,pdf));if(found){confirmed9996(noteId,found);feedback.textContent='✓ O arquivo selecionado já está salvo e confirmado na nuvem.';input.value=''}else feedback.textContent='O arquivo selecionado ainda não aparece no servidor. Se houver envio pendente, aguarde a confirmação antes de reenviar.'}}catch(e){if(seq===querySequence)listNode.textContent='Não foi possível confirmar os comprovantes salvos. '+sid(e?.message||e)}finally{if(seq===querySequence)checkBtn.disabled=false}}
 checkBtn.addEventListener('click',refresh);refresh();
 sec.querySelector('#np76-save').addEventListener('click',async()=>{
  const btn=sec.querySelector('#np76-save'),file=sec.querySelector('#np76-file')?.files?.[0],paymentId=sec.querySelector('#np76-payment')?.value||'';
  if(!file){feedback.textContent='Selecione o arquivo antes de salvar.';return}++querySequence;btn.disabled=true;checkBtn.disabled=true;feedback.textContent='Preparando envio…';
  try{await save(noteId,file,paymentId,stage=>{feedback.textContent=stage});feedback.textContent='✓ Comprovante salvo e confirmado na nuvem. Para registrar o pagamento, use Salvar recebimento abaixo.';paint(cache.get(key(noteId))||[]);sec.querySelector('#np76-file').value=''}
  catch(e){feedback.textContent='⚠ '+sid(e?.message||e)}
  finally{btn.disabled=false;checkBtn.disabled=false}
 });
 state.lastNote=sid(noteId);return true;
}
window.hlgbNoteReceipts9576={version:V,save,readFile,readRemote,list,show,download,preview,fileMime10003,isSaving:noteId=>busy.has(key(noteId)),status:()=>({...state,loading:busy.size})};
console.info('[HLGB] v'+V+' comprovantes PDF/JPEG de notas isolados e confirmados no servidor');
})();