/* HLGB v95.98 — mantém as funções financeiras de facções visíveis após atualizações.
 * Somente DOM: nenhuma consulta, salvamento, exclusão ou replay de WAL automático. */
(function(){
'use strict';
if(window.hlgbFactionFeatureGuard9598)return;
const PAGE='pagamentosFaccoes', BAR='hlgbFactionTools9598', LIST='fm66-receipts';
const CONSOLIDATED='hlgb-unified-acertos-v95102',HISTORY='hlgb-settlement-history-9654-faccao';
const status={checks:0,ready:false,panelVisible:false,consolidatedVisible:false,historyVisible:false,lastError:''};
function permitted10012(){try{return window.__HLGB_AUTH_READY===true&&typeof canOpenPage==='function'&&canOpenPage('pagamentosFaccoes')===true&&canOpenPage('faccoes')===true}catch(_){return false}}
const api=()=>window.hlgbFactionManual9566;
const modules10020=[
 ['release-faction-service-rates-v9577.js',()=>!!window.hlgbFactionRates9577],
 ['release-faction-manual-payment-v9566.js',()=>typeof api()?.openForm==='function'&&typeof api()?.renderReceipts==='function'],
 ['release-faction-acerto-consolidated-v95102.js',()=>typeof window.hlgbFactionAcertoUnified95102?.render==='function'],
 ['release-faction-payee-settlement-v95104.js',()=>!!window.hlgbFactionPayeeSettlement95104],
 ['hlgb-modules/financeiro/settlement-history-v9653.js',()=>!!window.HLGBSettlementHistory9653],
 ['hlgb-modules/financeiro/settlement-history-view-v9654.js',()=>!!window.HLGBSettlementHistoryView9654]
];
let recovering10020=false,attempted10020=false,legacyOpen10020=false;
const active10020=()=>permitted10012()&&root()?.classList?.contains('active')===true;
async function recover10020(manual=false){
 if(recovering10020||!active10020()||(!manual&&attempted10020))return;
 if(!modules10020.some(([,ready])=>!ready())){check();return}
 recovering10020=true;attempted10020=true;
 const button=byId('hlgbFactionReload9598');if(button)button.disabled=true;
 report('Recuperando módulos de pagamentos e acertos, sem alterar lançamentos.');
 try{
  for(const [file,ready] of modules10020){
   if(!active10020())break;if(ready())continue;
   await new Promise(resolve=>{
    const script=document.createElement('script'),rev=window.HLGB_RUNTIME_RELEASE_9994?.assetRevision||'';
    script.src='./'+file+'?fresh='+encodeURIComponent(rev)+'&recover10020='+Date.now();
    let finished=false,timer;const finish=()=>{if(finished)return;finished=true;clearTimeout(timer);script.onload=script.onerror=null;if(!ready())script.remove();resolve()};
    script.onload=finish;script.onerror=finish;timer=setTimeout(finish,12000);document.head.appendChild(script);
   });
  }
 }finally{recovering10020=false;if(button)button.disabled=false;check()}
}
function organizeLegacy10020(page,ready){
 const targets=new Set();
 for(const id of ['fpPeriodStart','factionPaymentCards','factionPaymentWeeklySummary','factionPaymentSummary','factionPaymentTable']){
  const n=byId(id);if(!n)continue;
  const p=id==='factionPaymentCards'?n:n.closest?.('.panel');
  if(p&&p.parentElement===page&&!p.contains(byId(CONSOLIDATED))&&!p.contains(byId(LIST)))targets.add(p);
 }
 for(const p of targets){
  if(!Object.prototype.hasOwnProperty.call(p.dataset,'hlgbLegacyDisplay10020'))p.dataset.hlgbLegacyDisplay10020=p.style.display||'';
  const display=ready&&!legacyOpen10020?'none':p.dataset.hlgbLegacyDisplay10020;
  if(p.style.display!==display)p.style.display=display;
 }
 const button=byId('hlgbLegacyPaymentToggle10020');
 if(button){button.style.display=ready?'':'none';button.textContent=legacyOpen10020?'Ocultar consulta antiga':'Exibir consulta antiga / serviços individuais';button.setAttribute('aria-expanded',String(legacyOpen10020))}
}
const root=()=>document.getElementById(PAGE);
const byId=id=>document.getElementById(id);
function createBar(page){
 let bar=byId(BAR);
 if(bar)return bar;
 bar=document.createElement('div');
 bar.id=BAR;bar.className='panel';
 bar.style.cssText='margin:12px 0;padding:12px;border:1px solid #d7c9e7';
 const heading=document.createElement('strong');
 heading.textContent='Central de pagamentos e acertos de facções';
 const actions=document.createElement('div');
 actions.style.cssText='display:flex;gap:8px;flex-wrap:wrap;margin:10px 0';
 const newButton=document.createElement('button');
 newButton.type='button';newButton.className='primary';
 newButton.textContent='＋ Novo pagamento avulso';
 newButton.addEventListener('click',()=>{
  const feature=api();
  if(!feature||typeof feature.openForm!=='function'){report('Módulo não carregado. Use Reativar ferramentas sem apagar os dados.');return}
  try{feature.openForm()}catch(e){report(String(e?.message||e))}
 });
 const details=document.createElement('button');
 details.type='button';details.className='secondary';
 details.textContent='Ver/editar pagamentos, comprovantes e abatimentos';
 details.addEventListener('click',()=>{
  check();
  const panel=byId(LIST);
  if(panel){panel.scrollIntoView?.({block:'start'});return}
  report('Painel detalhado indisponível. Não refaça pagamentos; confira os lançamentos na nuvem.');
 });
 const reload=document.createElement('button');
 reload.type='button';reload.className='secondary';reload.id='hlgbFactionReload9598';
 reload.textContent='Reativar ferramentas de pagamento';
 reload.addEventListener('click',()=>{
  recover10020(true);
 });
 const info=document.createElement('div');
 info.id='hlgbFactionToolsStatus9598';info.className='sub';
 info.setAttribute('role','status');
 const shortcut=(label,id)=>{const button=document.createElement('button');button.type='button';button.className='secondary';button.textContent=label;button.id='hlgbGo'+id;button.addEventListener('click',()=>{
  if(!permitted10012())return;
  check();
  const node=byId(id);if(node&&root()?.contains(node)){node.scrollIntoView?.({block:'start'});return}
  report('Painel ainda indisponível nesta sessão. Não refaça pagamentos; confira as ferramentas e o diagnóstico.');
 });return button};
 const legacy=document.createElement('button');legacy.id='hlgbLegacyPaymentToggle10020';legacy.type='button';legacy.className='secondary';legacy.textContent='Exibir consulta antiga / serviços individuais';legacy.style.display='none';legacy.addEventListener('click',()=>{if(!permitted10012())return;legacyOpen10020=!legacyOpen10020;check()});
 actions.append(newButton,details,reload,shortcut('Acerto consolidado / semanal',CONSOLIDATED),shortcut('Histórico individual de acertos',HISTORY),legacy);
 bar.append(heading,actions,info);
 page.insertBefore(bar,page.firstChild);
 return bar;
}
function report(message){
 status.lastError=message;
 const node=byId('hlgbFactionToolsStatus9598');
 if(node)node.textContent=message;
}
let busy=false;
function check(){
 if(busy)return false;
 const page=root();if(!page)return false;
 busy=true;
 try{
  const bar=createBar(page);
  if(bar.parentElement!==page)page.insertBefore(bar,page.firstChild);
  const feature=api(),reload=byId('hlgbFactionReload9598');
  if(!feature||typeof feature.renderReceipts!=='function'||typeof feature.openForm!=='function'){
   status.ready=false;status.panelVisible=false;
   organizeLegacy10020(page,false);
   if(reload)reload.style.display='';
   report('⚠ Ferramentas avançadas não carregaram: edição, comprovante, PDF e acertos não estão disponíveis nesta sessão. Não recrie lançamentos.');
   if(active10020()&&!attempted10020&&!recovering10020)setTimeout(()=>recover10020(),0);
   return false;
  }
  // Reutiliza o módulo v95.66/v95.88–v95.92. Nunca recria nem modifica pagamento.
  feature.install?.();
  feature.renderReceipts();
  const panel=byId(LIST);
  // Keep the consolidated working view ABOVE the long list of individual receipts.
  // Move existing nodes only; never rebuild inputs, alter values or grant access.
  if(permitted10012())window.hlgbFactionAcertoUnified95102?.render?.();
  if(active10020()&&!byId(HISTORY))window.hlgbRefreshSettlementHistory9654?.();
  const consolidated=permitted10012()?byId(CONSOLIDATED):null,history=permitted10012()?byId(HISTORY):null;
  let after=bar;
  for(const section of [consolidated,panel].filter(n=>n&&page.contains(n))){
   if(after.nextElementSibling!==section)page.insertBefore(section,after.nextSibling);
   after=section;
  }
  status.consolidatedVisible=!!consolidated&&page.contains(consolidated);
  status.historyVisible=!!history&&page.contains(history);
  for(const id of [CONSOLIDATED,HISTORY]){const button=byId('hlgbGo'+id);if(button)button.style.display=permitted10012()?'':'none';}
  status.checks++;
  status.ready=true;status.panelVisible=!!panel&&page.contains(panel);
  const missing=active10020()&&modules10020.some(([,ready])=>!ready());
  organizeLegacy10020(page,permitted10012()&&status.consolidatedVisible&&status.panelVisible&&status.historyVisible&&!missing);
  if(reload)reload.style.display=missing||permitted10012()&&(!status.consolidatedVisible||!status.historyVisible)?'':'none';
  if(missing&&!attempted10020&&!recovering10020)setTimeout(()=>recover10020(),0);
  const cloud=window.hlgbFactionLedgerPreservation9597?.status?.();
  if(cloud&&cloud.cloudPayments>cloud.localPayments){
   report('⚠ A nuvem possui mais registros que esta sessão ('+cloud.cloudPayments+' na nuvem / '+cloud.localPayments+' locais). Não refaça pagamentos. Faça a conferência segura antes de editar.');
  }else if(status.panelVisible){
   report(permitted10012()&&(!status.consolidatedVisible||!status.historyVisible||missing)?'⚠ Central incompleta nesta sessão. Use Reativar ferramentas de pagamento; não refaça pagamentos.':'Ferramentas carregadas. Use os atalhos de acerto semanal, pagamentos avulsos e histórico. Os valores e permissões originais foram preservados.');
  }else report('⚠ Módulo carregado, mas a lista não foi montada. Confira a tela e não refaça pagamentos.');
  return status.panelVisible;
 }catch(e){
  status.ready=false;status.panelVisible=false;
  report('⚠ Falha ao apresentar ferramentas: '+String(e?.message||e)+'. Nenhum pagamento foi alterado.');
  return false;
 }finally{busy=false}
}
function schedule(){
 [0,500,1600,3500].forEach(ms=>setTimeout(watch10020,ms));
}
let observer10020=null,watched10020=null,scheduled10020=false;
function watch10020(){
 const page=root();
 if(page&&page!==watched10020&&typeof MutationObserver==='function'){
  observer10020?.disconnect();watched10020=page;
  observer10020=new MutationObserver(records=>{
   if(!active10020()||scheduled10020||!records.some(r=>r.type==='attributes'||r.type==='childList'&&(!byId(BAR)||!byId(CONSOLIDATED)||!byId(LIST)||!byId(HISTORY))))return;
   scheduled10020=true;setTimeout(()=>{scheduled10020=false;check()},100);
  });
  observer10020.observe(page,{attributes:true,attributeFilter:['class'],childList:true});
 }
 check();
}
window.hlgbFactionFeatureGuard9598={version:'100.20',check,recover:()=>recover10020(true),status:()=>({...status})};
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',schedule,{once:true});else schedule();
try{window.hlgbAfterLogin?.(()=>setTimeout(check,350),0)}catch(_){}
window.addEventListener?.('hlgb:authenticated',()=>{attempted10020=false;legacyOpen10020=false;setTimeout(watch10020,400)});
window.addEventListener?.('hlgb:logout',()=>{attempted10020=false;legacyOpen10020=false;const page=root();if(page)organizeLegacy10020(page,false)});
window.addEventListener?.('pageshow',()=>setTimeout(check,200));
document.addEventListener('click',e=>{
 const element=e.target?.closest?.('a,button,[data-page],[onclick]');
 if(!element)return;
 const hint=String(element.textContent||'')+' '+String(element.getAttribute?.('onclick')||'')+' '+String(element.dataset?.page||'');
 if(/pagamentosFaccoes|pagamentos de fac|pagamento avulso/i.test(hint))setTimeout(check,150);
});
})();