/* HLGB v94.34a — restaura a interface de ação única do Auditor sem alterar sincronização.
   Patch v94.48: carrega o motor com prova residual de Produção antes da classificação,
   mantendo convergência rápida e o botão único mesmo após recriação do contêiner. */
(function(){
'use strict';
const V='94.34a',APP_BASE='94.49';
if(window.HLGB_AUDITOR_SINGLE_UI_RECLAIM_9434A===V)return;
window.HLGB_AUDITOR_SINGLE_UI_RECLAIM_9434A=V;
const BUTTON_ID='hlgbAuditorUnifiedRun9434A';
const STYLE_ID='hlgbAuditorSingleUiReclaim9434A';
const REPAIR_SRC='./release-auditor-autocorrect-v9448.js';
const LEGACY_REPAIR_SRC='./release-auditor-repair-v9440.js';
const LEGACY_IDS=[
 'hlgbAuditorUnifiedRun9426','hlgbAuditorUnifiedRun9427','hlgbAuditorUnifiedRun9429','hlgbMultiuserOpen','hlgbSmartTest','hlgbSmartProblem','hlgbSmartHistoryBtn',
 'hlgbAuthorityBtn9374','hlgbBootAnalysisBtn9381','hlgbAuditorIntelligenceBtn9396','hlgbAuditorBusinessBtn9401','hlgbDailyReport9368',
 'hlgbAuditorMaxDebug9292','hlgbAuditorBlackbox9299','hlgbAuditFull9315','hlgbAuditCritical9315','hlgbAuditDownloadFull9315',
 'hlgbAuditDownloadCritical9315','hlgbAuditorHubDeep9315'
];
const TOOL_IDS=['hlgbBootTools9381'];
const OLD_EXPORTS9983=['hlgbUnifiedReport9982','hlgbBootDownload9381','hlgbAuthorityDownload9374','hlgbHygieneDownload9503','hlgbLearningExport9556','hlgbHubLearningExport9568','hlgbWalReviewDownload9593','hlgbAuditorIntelligenceDownload9396','hlgbAuditorBusinessDownload9401','hlgbSafariDownload9368','hlgbSafariTestDownload9368','hlgbSafariDailyDownload9368','hlgbProblemDownload9399'];
const state={version:V,appBase:APP_BASE,heals:0,created:0,runs:0,errors:0,running:false,repairLoads:0,observerBinds:0,hostRebinds:0,buttonRestores:0,lastAt:'',lastReason:'',lastError:'',lastPreparation:null};
let actionObserver=null,actionObserverHost=null,actionObserverRoot=null,observerQueued=false;
const sid=v=>String(v??'');
function stamp(){
 try{if((parseFloat(sid(window.HLGB_RELEASE_VERSION))||0)<Number(APP_BASE))window.HLGB_RELEASE_VERSION=APP_BASE}catch(e){}
 try{const el=document.querySelector('#appShell .logo small');if(el&&((parseFloat(sid(el.textContent).replace(/^v/i,''))||0)<Number(APP_BASE)))el.textContent='v'+APP_BASE}catch(e){}
}
const HOST_SELECTOR='.hlgb-auditor-actions:not(.hlgb-health-download-controls):not(#hlgbMonitorStandaloneActions9543):not(.hlgb-health-standalone-actions):not(#hlgbMonitorStandaloneActions9543 *)';
function isBot(el){return !!el?.closest?.('#hlgbMonitorStandaloneActions9543,.hlgb-health-download-controls,.hlgb-health-standalone-actions')}
function validHost(el){return !!el&&!isBot(el)}
function root(){
 const s=document.getElementById('hlgbSmartStatus');
 return s?.closest?.('[role="dialog"],.modal,.modal-content,.modalCard,.modal-card,.dialog')||s?.parentElement?.parentElement||document.querySelector(HOST_SELECTOR)?.parentElement||null;
}
function host(){
 const r=root();
 return [r?.querySelector?.(HOST_SELECTOR),document.querySelector(HOST_SELECTOR),document.getElementById('hlgbSmartTest')?.parentElement,document.getElementById('hlgbSmartProblem')?.parentElement].find(validHost)||null;
}
function ensureStyle(){
 let st=document.getElementById(STYLE_ID);
 if(!st){st=document.createElement('style');st.id=STYLE_ID;(document.head||document.documentElement).appendChild(st)}
 const css=[
  HOST_SELECTOR+'>button:not(#'+BUTTON_ID+'){display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}',
  ...LEGACY_IDS.map(id=>'#'+id+'{display:none!important;visibility:hidden!important;opacity:0!important;pointer-events:none!important}'),
  ...TOOL_IDS.map(id=>'#'+id+'{display:none!important;visibility:hidden!important}'),
  ...OLD_EXPORTS9983.map(id=>'#modalContent #'+id+'{display:none!important;visibility:hidden!important;pointer-events:none!important}'),
  '#'+BUTTON_ID+'{display:inline-flex!important;visibility:visible!important;opacity:1!important;pointer-events:auto!important;align-items:center!important}'
 ].join('');
 if(st.textContent!==css)st.textContent=css;
 return st;
}
function setImportant(el,name,value){try{if(el.style.getPropertyValue(name)!==value||el.style.getPropertyPriority(name)!=='important')el.style.setProperty(name,value,'important')}catch(e){}}
function hideElement(el){if(!el||el.id===BUTTON_ID||isBot(el))return;try{if(!el.hidden)el.hidden=true;if(el.getAttribute('aria-hidden')!=='true')el.setAttribute('aria-hidden','true');setImportant(el,'display','none');setImportant(el,'visibility','hidden');setImportant(el,'opacity','0');setImportant(el,'pointer-events','none')}catch(e){}}
function showButton(btn){if(!btn)return;try{if(btn.hidden)btn.hidden=false;if(btn.hasAttribute('aria-hidden'))btn.removeAttribute('aria-hidden');setImportant(btn,'display','inline-flex');setImportant(btn,'visibility','visible');setImportant(btn,'opacity','1');setImportant(btn,'pointer-events','auto');setImportant(btn,'align-items','center')}catch(e){}}
function hideLegacy(){host()?.querySelectorAll(':scope > button').forEach(hideElement);for(const id of LEGACY_IDS)hideElement(document.getElementById(id));for(const id of TOOL_IDS){const el=document.getElementById(id);if(el){try{if(!el.hidden)el.hidden=true;if(el.getAttribute('aria-hidden')!=='true')el.setAttribute('aria-hidden','true');setImportant(el,'display','none');setImportant(el,'visibility','hidden')}catch(e){}}}}
function enforceActions(h=host()){if(!h)return false;try{h.querySelectorAll(':scope > button').forEach(el=>el.id===BUTTON_ID?showButton(el):hideElement(el))}catch(e){Array.from(h.children||[]).filter(el=>el.tagName==='BUTTON').forEach(el=>el.id===BUTTON_ID?showButton(el):hideElement(el))}return true}
function ensureActionObserver(){
 const h=host(),r=root()||h;if(!h||!r||typeof MutationObserver!=='function')return false;
 if(actionObserver&&actionObserverRoot===r){if(actionObserverHost!==h){actionObserverHost=h;state.hostRebinds++}enforceActions(h);return true}
 try{actionObserver?.disconnect?.()}catch(e){}actionObserverRoot=r;actionObserverHost=h;
 actionObserver=new MutationObserver(mutations=>{
  const relevant=mutations.some(m=>m.type==='childList'||(m.type==='attributes'&&m.target?.tagName==='BUTTON'));if(!relevant||observerQueued)return;
  observerQueued=true;
  const run=()=>{
   observerQueued=false;
   const currentRoot=root(),currentHost=host();
   if(currentRoot&&currentRoot!==actionObserverRoot){ensureActionObserver();ensureButton();enforceActions();return}
   if(currentHost&&currentHost!==actionObserverHost){actionObserverHost=currentHost;state.hostRebinds++}
   const currentButton=document.getElementById(BUTTON_ID);
   if(currentHost&&(!currentButton||currentButton.parentElement!==currentHost)){state.buttonRestores++;ensureButton()}
   enforceActions(currentHost||actionObserverHost);
  };
  if(typeof queueMicrotask==='function')queueMicrotask(run);else setTimeout(run,0)
 });
 try{actionObserver.observe(r,{childList:true,subtree:true,attributes:true,attributeFilter:['style','hidden','class','aria-hidden']});state.observerBinds++;enforceActions(h);return true}catch(e){actionObserver=null;actionObserverHost=null;actionObserverRoot=null;return false}
}
async function prepareRepairs(reason='single-ui'){
 const gate=window.hlgbLoginConfirmGate9407;
 if(typeof gate?.prepareAuditorRepairs9442==='function'){
  const out=await gate.prepareAuditorRepairs9442(reason,12000);state.lastPreparation=out;return out;
 }
 const deps=[
  ['ack-reconcile',typeof window.hlgbAckReconcile9436?.install==='function'],
  ['production-reconcile',typeof window.hlgbProductionReconcile9439?.reconcile==='function'],
  ['rapid-heal',typeof window.hlgbAuditorRapid9437?.heal==='function'],
  ['auditor-finalizer',typeof window.hlgbAuditorFinalize9439?.install==='function']
 ];
 const out={ok:deps.every(x=>x[1]),ready:deps.every(x=>x[1]),missing:deps.filter(x=>!x[1]).map(x=>x[0]),dependencies:deps.map(([id,ready])=>({id,ready}))};state.lastPreparation=out;return out;
}
async function ensureRepair(){
 if(window.HLGB_AUDITOR_AUTOCORRECT_9448==='94.48'&&typeof window.hlgbAuditorAutoCorrect9448?.run==='function')return true;
 if(window.__HLGB_AUTH_READY!==true)return false;
 const prep=await prepareRepairs('single-ui-ensure');if(!prep?.ok){state.lastError='Reparadores reais indisponíveis: '+(prep?.missing||[]).join(', ');return false}
 let existing=document.querySelector('script[data-hlgb-auditor-autocorrect-9448]');
 if(existing?.__hlgbPromise)return existing.__hlgbPromise;
 const s=existing||document.createElement('script');
 if(!existing){s.src=REPAIR_SRC+'?fresh='+Date.now();s.async=false;s.setAttribute('data-hlgb-auditor-autocorrect-9448','1');(document.head||document.documentElement).appendChild(s);state.repairLoads++}
 const p=new Promise(resolve=>{if(window.HLGB_AUDITOR_AUTOCORRECT_9448==='94.48')return resolve(true);let done=false;const finish=()=>{if(done)return;done=true;resolve(window.HLGB_AUDITOR_AUTOCORRECT_9448==='94.48'&&typeof window.hlgbAuditorAutoCorrect9448?.run==='function')};s.addEventListener('load',finish,{once:true});s.addEventListener('error',()=>{try{s.remove()}catch(_){}finish()},{once:true});setTimeout(finish,10000)});s.__hlgbPromise=p;return p;
}
function ensureButton(){
 const api=window.hlgbAuditorSingleAction9429,h=host();if(typeof api?.run!=='function'||!h)return false;
 let btn=document.getElementById(BUTTON_ID);if(!btn){btn=document.createElement('button');btn.id=BUTTON_ID;btn.type='button';btn.className='primary';state.created++}if(btn.parentElement!==h)h.prepend(btn);
 const text=state.running?'⚡ Auditando o que realmente precisa…':'🧪 Auditar e corrigir';if(btn.textContent!==text)btn.textContent=text;if(btn.title!=='Executa o Auditor e gera um único diagnóstico completo (JSON)')btn.title='Executa o Auditor e gera um único diagnóstico completo (JSON)';if(btn.disabled!==state.running)btn.disabled=state.running;showButton(btn);
 btn.onclick=async()=>{
  if(state.running||window.__HLGB_AUTH_READY!==true)return;state.running=true;state.runs++;ensureButton();hideLegacy();ensureActionObserver();
  try{const loaded=await ensureRepair();if(loaded&&typeof window.hlgbAuditorAutoCorrect9448?.run==='function')await window.hlgbAuditorAutoCorrect9448.run({reason:'manual-button',download:true,render:true});else throw new Error(state.lastError||'Não foi possível preparar o autocorretor v94.48. Tente novamente.');}
  catch(e){state.errors++;state.lastError=sid(e?.message||e);console.error('[HLGB Auditor '+V+'] ação única autocorretora',e)}finally{state.running=false;setTimeout(()=>heal('after-run'),0)}
 };
 hideLegacy();showButton(btn);ensureActionObserver();enforceActions(h);return true;
}
function heal(reason='manual'){
 stamp();ensureStyle();hideLegacy();const ok=ensureButton();hideLegacy();ensureActionObserver();enforceActions();showButton(document.getElementById(BUTTON_ID));
 if(window.hlgbAuditorAutoCorrect9448?.state?.lastSummary)window.hlgbAuditorAutoCorrect9448.render?.(window.hlgbAuditorAutoCorrect9448.state.lastSummary);
 state.heals++;state.lastAt=new Date().toISOString();state.lastReason=reason;return ok;
}
let burstTimers=[],burstGeneration=0;
function cancelBurst(){burstGeneration++;for(const id of burstTimers)clearTimeout(id);burstTimers=[]}
function burst(reason){
 cancelBurst();const generation=burstGeneration;
 for(const ms of [0,40,120,300,700,1400,3000,7000,15000])burstTimers.push(setTimeout(()=>{if(generation!==burstGeneration)return;heal(reason+'-'+ms)},ms));
 if(window.__HLGB_AUTH_READY===true)burstTimers.push(setTimeout(()=>{if(generation===burstGeneration&&window.__HLGB_AUTH_READY===true)ensureRepair().catch(()=>{})},20))
}
window.addEventListener?.('hlgb:logout',()=>{cancelBurst();actionObserver?.disconnect?.();actionObserver=null;actionObserverRoot=null;actionObserverHost=null;observerQueued=false});
document.addEventListener('click',e=>{if(e.target?.closest?.('#hlgbAuditorNavBtn,#hlgbAuditorOpenBtn'))burst('open-click')},true);
window.addEventListener?.('hlgb:auditor:open',()=>burst('auditor-open'));
window.addEventListener?.('hlgb:authenticated',()=>burst('auth'));
window.addEventListener?.('pageshow',()=>burst('pageshow'));
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',()=>burst('dom-ready'),{once:true});else burst('boot');
window.hlgbAuditorSingleUiReclaim9434A={version:V,state,heal,burst,ensureRepair,prepareRepairs,enforceActions,status:()=>({...state,buttonPresent:!!document.getElementById(BUTTON_ID),apiReady:typeof window.hlgbAuditorSingleAction9429?.run==='function',repairReady:window.HLGB_AUDITOR_AUTOCORRECT_9448==='94.48',repairDependenciesReady:window.hlgbLoginConfirmGate9407?.repairReadiness?.()?.ready===true,productionConcurrencyReady:window.hlgbProductionReconcile9439?.concurrencyPatch==='94.43-await-busy',learningAccountingReady:window.HLGB_AUDITOR_AUTOCORRECT_9444==='94.44',recordLearningScopeReady:window.HLGB_AUDITOR_AUTOCORRECT_9446==='94.46',fastConvergenceReady:window.HLGB_AUDITOR_AUTOCORRECT_9447==='94.47',residualProofReady:window.HLGB_PRODUCTION_RESIDUAL_9448==='94.84',observerActive:!!actionObserver,observerRootConnected:actionObserverRoot?.isConnected!==false,appVersion:sid(window.HLGB_RELEASE_VERSION),legacyRepairSrc:LEGACY_REPAIR_SRC})};
console.info('[HLGB] Auditor '+V+' interface de ação única restaurada · v94.48 com prova residual');
})();