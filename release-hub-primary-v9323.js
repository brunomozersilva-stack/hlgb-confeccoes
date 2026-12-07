/* HLGB v93.25 — Hub operacional no topo + layout estável sem salto tardio */
(function(){
'use strict';
const V='93.25';
const sid=v=>String(v??'');
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
let installs=0,creates=0,toggles=0,localFirst=0,lastError='',lastAt='';
let observer=null,observedPage=null,organizing=false,organizeQueued=false;
// Proteção por lançamento: impedir que dois acionamentos rápidos revertam um pagamento confirmado.
const statusSavingIds=new Set(),statusRecentlyConfirmed=new Map(),STATUS_REPEAT_GUARD_MS=8000;
let statusRepeatBlocked=0;
function pruneStatusGuard(now){for(const [id,last] of statusRecentlyConfirmed){if(now-last.at>30000)statusRecentlyConfirmed.delete(id)}}
function paymentToday(){const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());const f=k=>p.find(x=>x.type===k).value;return f('year')+'-'+f('month')+'-'+f('day')}
function paymentDateValid(s){return /^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s&&s<=paymentToday()}
function data(){try{return typeof db!=='undefined'?db:window.db}catch(e){return window.db}}
function hub(){const d=data();if(!d)return[];d.hubFinanceEntries=Array.isArray(d.hubFinanceEntries)?d.hubFinanceEntries:[];return d.hubFinanceEntries}
function idOf(row){const v=row?.id??row?.__hlgbId;return v==null?'':sid(v)}
function upsert(row){const a=hub(),id=idOf(row);if(!id)return false;const next=clone(row),i=a.findIndex(x=>idOf(x)===id);if(i>=0)a[i]=next;else a.push(next);try{if(typeof localSaveOnly==='function')localSaveOnly()}catch(e){}return true}
function status(text,type=''){try{if(typeof setCloudStatus==='function')setCloudStatus(text,type);else window.setCloudStatus?.(text,type)}catch(e){}}
function recover(){try{window.hlgbSaveTransport9320?.retry?.()}catch(e){}try{window.hlgb955FlushSilent?.()}catch(e){}try{setTimeout(()=>window.hlgbSyncRecovery9301?.fullSync?.('hub-primary-9325',true),350)}catch(e){}}
async function saveLocalFirst(row,original=null){
 if(!row||!idOf(row))throw new Error('Lançamento sem identificação.');
 // v94.83: nunca substituir falha de confirmação por "sucesso" local.
 const confirmed=window.hlgbHubDelivery9324?.save;
 if(typeof confirmed!=='function')throw new Error('A confirmação remota do Hub não carregou. Os dados do formulário foram preservados.');
 const out=await confirmed(clone(row),false,{source:original?'status-button':'create-button',original:original?clone(original):null});
 if(out?.applied!==true||out?.remoteVerified!==true||!Number.isSafeInteger(Number(out?.revision)))
  throw new Error('O servidor não confirmou o lançamento e sua revisão.');
 localFirst++;lastAt=new Date().toISOString();lastError='';return out;
}
function refresh(date){
 try{const el=document.getElementById('hubFinanceWeek');if(el&&date)el.value=sid(date).slice(0,10)}catch(e){}
 try{if(date&&window.hlgbHubMaster9258?.setDate)window.hlgbHubMaster9258.setDate(sid(date).slice(0,10));else window.renderHubFinance?.()}catch(e){try{window.renderHubFinance?.()}catch(_){}}
 try{window.renderHubDue9185?.()}catch(e){}
 try{window.hlgbHubPeriodSummary?.render?.()}catch(e){}
 scheduleOrganize();
}
function makeId(){return Date.now()*1000+Math.floor(Math.random()*900+100)}
function newEntry(flow){
 const pendingId=makeId(),pendingCreatedAt=new Date().toISOString(); // Mesmo ID e data de criação após timeout.
 const kind=flow==='Entrada'?'Entrada':'Saída';
 try{if(typeof window.hlgb916EnsureData==='function')window.hlgb916EnsureData();else if(typeof hlgb916EnsureData==='function')hlgb916EnsureData()}catch(e){}
 const formFn=window.hlgb916HubForm||((typeof hlgb916HubForm==='function')?hlgb916HubForm:null),readFn=window.hlgb916ReadHubForm||((typeof hlgb916ReadHubForm==='function')?hlgb916ReadHubForm:null),toggleDate=window.hlgb916ToggleHubChequeDate||((typeof hlgb916ToggleHubChequeDate==='function')?hlgb916ToggleHubChequeDate:null);
 if(typeof openModal!=='function'||typeof formFn!=='function'||typeof readFn!=='function'){alert('O formulário do Hub não terminou de carregar. Atualize a página e tente novamente.');return false}
 openModal(`Nova ${kind.toLowerCase()} prevista`,formFn({flow:kind})+`<button type="button" class="primary modalSave">Salvar lançamento</button>`,async()=>{
   window.hlgbHubSaveTrace9483?.recordClick?.('create-button');
  const d=readFn(kind);if(!d)return false;
  const row={id:pendingId,...d,createdAt:pendingCreatedAt,updatedAt:new Date().toISOString()};
  const btn=document.querySelector('#modal .modalSave'),old=btn?.textContent||'Salvar lançamento';if(btn){btn.disabled=true;btn.textContent='💾 Salvando…'}
  try{const out=await saveLocalFirst(row);creates++;if(typeof closeModal==='function')closeModal();refresh(row.date);status('✅ Salvo na nuvem','ok');return true}catch(err){lastError=sid(err?.message||err);console.error('[HLGB Hub '+V+'] nova entrada/saída',err);if(btn){btn.disabled=false;btn.textContent=old}alert('Não consegui confirmar o lançamento na nuvem. A janela e os dados foram preservados.\n\n'+lastError);return false}
 });
 setTimeout(()=>{try{toggleDate?.()}catch(e){}},20);return true
}
async function toggleEntry(id){
 const key=sid(id);if(!key)return false;
 const now=Date.now();pruneStatusGuard(now);
 // In-flight: uma segunda chamada nunca pode iniciar outra RPC sobre o mesmo lançamento.
 if(statusSavingIds.has(key)){
  statusRepeatBlocked++;status('⏳ A alteração de status ainda está sendo confirmada. Não clique novamente.','warn');return false;
 }
 // Após ACK+releitura, um toque repetido em segundos inverteria Realizado para Previsto.
 // Para desfazer deliberadamente, é possível acionar novamente após a janela de segurança.
 const recent=statusRecentlyConfirmed.get(key);
 if(recent&&now-recent.at<STATUS_REPEAT_GUARD_MS){
  statusRepeatBlocked++;
  const seconds=Math.ceil((STATUS_REPEAT_GUARD_MS-(now-recent.at))/1000);
  status('✅ '+recent.status+' confirmado na nuvem. Para inverter o status, aguarde '+seconds+' s.','warn');
  return false;
 }
 const e=hub().find(x=>idOf(x)===key);if(!e)return false;
 if(e.supplierAgreementV10003){alert('Use o Hub Geral para registrar pagamentos do acordo.');return false;}
 const next={...clone(e),status:e.status==='Realizado'?'Previsto':'Realizado',updatedAt:new Date().toISOString()};
 next.realizedAt=next.status==='Realizado'?paymentToday():'';next.paymentMethod='';
 statusSavingIds.add(key);
 try{
  const out=await saveLocalFirst(next,e);
  statusRecentlyConfirmed.set(key,{at:Date.now(),status:next.status,revision:Number(out.revision)});
  toggles++;refresh(next.date);return out;
 }catch(err){
  lastError=sid(err?.message||err);console.error('[HLGB Hub '+V+'] status',err);
  alert('Não consegui confirmar esta mudança no servidor. O lançamento original foi mantido.\n\n'+lastError);return false;
 }finally{statusSavingIds.delete(key)}
}
function quickEdit(id){
 if(window.hlgbHubEditor9270?.open)return window.hlgbHubEditor9270.open(id,{quick:true});
 if(typeof window.editHubFinanceEntry==='function'&&window.editHubFinanceEntry!==quickEdit)return window.editHubFinanceEntry(id);
 alert('O editor do Hub ainda não terminou de carregar.');return false
}
function ensureCss(){if(document.getElementById('hlgbHubPrimary9323Css'))return;const s=document.createElement('style');s.id='hlgbHubPrimary9323Css';s.textContent=`
#hubFinanceiro{overflow-anchor:none}
#hlgbHubPrimary9323{margin-top:10px;padding:14px;border:2px solid #eadde4;border-radius:16px;background:#fffafd;display:flex;flex-direction:column;gap:10px}
#hlgbHubPrimary9323>.hlgb-hub-primary-head{display:flex;justify-content:space-between;align-items:flex-end;gap:10px;flex-wrap:wrap;margin:0 2px;order:0}
#hlgbHubPrimary9323>.hlgb-hub-primary-head h2{margin:0;color:#5f354d}
#hlgbHubPrimary9323>.hlgb-hub-primary-head .sub{max-width:760px}
#hlgbHubPrimary9323>.panel{margin-top:0}
#hlgbHubPrimary9323 .hlgb-hub-week-panel9325{order:1}
#hlgbHubPrimary9323 #hubDue9166{order:2}
#hlgbHubPrimary9323 .hlgb-hub-entry-panel9323{order:3}
#hlgbHubSummary9323{margin-top:15px;padding:12px 14px;border:1px solid #eadde4;border-radius:15px;background:#fff}
#hlgbHubSummary9323>h2{margin:0 0 8px}
#hlgbHubSummary9323 #hubFinanceCards{margin-top:8px}
#hlgbHubSecondaryLabel9323{margin:22px 0 4px;padding-top:14px;border-top:2px solid #eadde4;color:#5f354d}
@media(max-width:760px){#hlgbHubPrimary9323{padding:9px}#hlgbHubSummary9323{padding:9px}}
`;document.head.appendChild(s)}
function directSubtitle(page){return [...page.children].find(x=>x.classList?.contains('sub'))||null}
function setPrimaryTitle(primary){const h=primary?.querySelector('.hlgb-hub-primary-head h2');if(h&&h.textContent!=='📌 Entradas e saídas por vencimento')h.textContent='📌 Entradas e saídas por vencimento'}
function connectObserver(page){
 if(typeof MutationObserver!=='function'||!page)return;
 if(observer&&observedPage===page)return;
 try{observer?.disconnect()}catch(e){}
 observer=new MutationObserver(()=>scheduleOrganize());observedPage=page;
 observer.observe(page,{childList:true,subtree:true});
}
function organize(){
 const page=document.getElementById('hubFinanceiro');if(!page||organizing)return !!page;
 organizing=true;organizeQueued=false;
 try{
  if(observer&&observedPage===page)observer.disconnect();
  ensureCss();
  let primary=document.getElementById('hlgbHubPrimary9323');
  if(!primary){
   primary=document.createElement('div');primary.id='hlgbHubPrimary9323';
   primary.innerHTML='<div class="hlgb-hub-primary-head"><div><h2>📌 Entradas e saídas por vencimento</h2><div class="sub">Vencimentos, entradas e saídas previstas ficam primeiro. O restante do financeiro fica organizado abaixo.</div></div></div>';
   const sub=directSubtitle(page),h1=page.querySelector(':scope > h1');(sub||h1)?.insertAdjacentElement('afterend',primary);if(!primary.parentElement)page.insertBefore(primary,page.firstChild)
  }
  setPrimaryTitle(primary);
  const controls=document.getElementById('hubFinanceWeek')?.closest('.panel');
  if(controls){controls.classList.add('hlgb-hub-week-panel9325');if(controls.parentElement!==primary)primary.appendChild(controls)}
  const due=document.getElementById('hubDue9166');if(due&&due.parentElement!==primary)primary.appendChild(due);
  const entries=document.getElementById('hubFinanceEntriesTable')?.closest('.panel');
  if(entries){entries.classList.add('hlgb-hub-entry-panel9323');const h=entries.querySelector('h2');if(h&&h.textContent!=='Entradas e saídas previstas')h.textContent='Entradas e saídas previstas';if(entries.parentElement!==primary)primary.appendChild(entries)}
  let summary=document.getElementById('hlgbHubSummary9323');if(!summary){summary=document.createElement('div');summary.id='hlgbHubSummary9323';summary.innerHTML='<h2>Resumo da semana</h2>'}
  if(primary.nextElementSibling!==summary)primary.insertAdjacentElement('afterend',summary);
  const cards=document.getElementById('hubFinanceCards'),alertBox=document.getElementById('hubFinanceLiquidityAlert');if(cards&&cards.parentElement!==summary)summary.appendChild(cards);if(alertBox&&alertBox.parentElement!==summary)summary.appendChild(alertBox);
  let label=document.getElementById('hlgbHubSecondaryLabel9323');if(!label){label=document.createElement('h2');label.id='hlgbHubSecondaryLabel9323';label.textContent='Indicadores e análises complementares'}
  if(summary.nextElementSibling!==label)summary.insertAdjacentElement('afterend',label);
  return true
 }finally{
  organizing=false;
  connectObserver(page);
 }
}
function scheduleOrganize(){
 if(organizeQueued)return;organizeQueued=true;
 const run=()=>{organizeQueued=false;organize()};
 if(typeof queueMicrotask==='function')queueMicrotask(run);else Promise.resolve().then(run);
}
function install(){
 window.newHubFinanceEntry=newEntry;
 window.quickEditHub9185=quickEdit;
 window.toggleHubQuick9185=toggleEntry;
 window.toggleHubFinanceEntry=toggleEntry;
 if(window.hlgbHubEditor9270?.open)window.editHubFinanceEntry=window.hlgbHubEditor9270.open;
 installs++;organize();connectObserver(document.getElementById('hubFinanceiro'));
 try{const cur=Number(window.HLGB_RELEASE_VERSION)||0;if(cur<93.25){window.HLGB_RELEASE_VERSION=V;const l=document.querySelector('#appShell .logo small');if(l)l.textContent='v'+V;const b=document.querySelector('#loginScreen b');if(b&&/Versão/i.test(b.textContent||''))b.textContent='Versão v'+V}}catch(e){}
 return true
}
function state(){return {version:V,installs,creates,toggles,localFirst,lastError,lastAt,newEntryAuthoritative:window.newHubFinanceEntry===newEntry,quickEditAuthoritative:window.quickEditHub9185===quickEdit,toggleAuthoritative:window.toggleHubFinanceEntry===toggleEntry,organized:!!document.getElementById('hlgbHubPrimary9323'),observer:!!observer}}
install();
try{if(typeof hlgbAfterLogin==='function')hlgbAfterLogin(()=>scheduleOrganize(),0)}catch(e){}
window.addEventListener('pageshow',scheduleOrganize);window.addEventListener('focus',scheduleOrganize);
window.hlgbHubPrimary9323={version:V,install,state,saveLocalFirst,newEntry,toggleEntry,quickEdit,organize,scheduleOrganize,
 statusGuard:()=>({inFlight:statusSavingIds.size,recentConfirmed:statusRecentlyConfirmed.size,repeatBlocked:statusRepeatBlocked,windowMs:STATUS_REPEAT_GUARD_MS})};
console.info('[HLGB] v'+V+' Hub operacional ativo — vencimentos no topo e layout estabilizado sem reorganização tardia');
})();
