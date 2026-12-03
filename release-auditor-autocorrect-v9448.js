/* HLGB v94.48 — Auditor com prova residual de Produção.
   Antes de chamar um registro de "precisa de código", relê o servidor, limpa cópias
   técnicas já satisfeitas e só então separa prova incompleta de diferença de negócio. */
(function(){
'use strict';
const V='94.48',RESIDUAL_V='94.84',BASE_V='94.47',BASE_SRC='./release-auditor-autocorrect-v9447.js',RESIDUAL_SRC='./release-production-residual-v9448.js';
const REPORT_KEY='hlgb_auditor_autocorrect_latest_report_v9448',CARD_ID='hlgbAuditorAutoCorrect9448Card';
if(window.HLGB_AUDITOR_AUTOCORRECT_9448===V)return;
window.HLGB_AUDITOR_AUTOCORRECT_9448=V;
const state={version:V,running:false,runs:0,preflightReconciles:0,lastAt:'',lastError:'',lastSummary:null,lastReport:null,lastResidual:null};
const sid=v=>String(v??'');
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
const nowIso=()=>new Date().toISOString();
function authReady(){return window.__HLGB_AUTH_READY===true}
function stamp(){try{if((parseFloat(sid(window.HLGB_RELEASE_VERSION))||0)<94.48)window.HLGB_RELEASE_VERSION=V;const el=document.querySelector?.('#appShell .logo small');if(el&&(parseFloat(sid(el.textContent).replace(/^v/i,''))||0)<94.48)el.textContent='v'+V}catch(e){}}
function baseReady(){return window.HLGB_AUDITOR_AUTOCORRECT_9447===BASE_V&&typeof window.hlgbAuditorAutoCorrect9447?.run==='function'}
function residualReady(){return window.HLGB_PRODUCTION_RESIDUAL_9448===RESIDUAL_V&&typeof window.hlgbProductionResidual9448?.reconcileAndInspect==='function'}
function loadScript(src,attr,readyFn){if(readyFn())return Promise.resolve(true);let s=document.querySelector('script['+attr+']');if(s?.__hlgbPromise)return s.__hlgbPromise;if(!s){s=document.createElement('script');s.src=src+'?fresh='+Date.now();s.async=false;s.setAttribute(attr.split('=')[0].replace(/[\[\]]/g,''),'1');(document.head||document.documentElement).appendChild(s)}const p=new Promise(resolve=>{if(readyFn())return resolve(true);let done=false;const finish=()=>{if(done)return;done=true;resolve(readyFn())};s.addEventListener('load',finish,{once:true});s.addEventListener('error',()=>{try{s.remove()}catch(_){}finish()},{once:true});setTimeout(finish,12000)});s.__hlgbPromise=p;return p}
async function ensureBase(){return baseReady()?true:loadScript(BASE_SRC,'data-hlgb-auditor-autocorrect-9447-for-9448',baseReady)}
async function ensureResidual(){return residualReady()?true:loadScript(RESIDUAL_SRC,'data-hlgb-production-residual-9448',residualReady)}
async function prepare(reason='auditor-v9448'){
 if(!authReady())return {ok:false,ready:false,reason,error:'Autenticação ainda não está pronta',missing:['auth']};
 if(!(await ensureBase()))return {ok:false,ready:false,reason,error:'Autocorretor v94.47 indisponível',missing:['autocorrect-9447']};
 const bp=await window.hlgbAuditorAutoCorrect9447.prepare(reason+'-base');
 if(bp?.ok!==true||bp?.ready===false)return {ok:false,ready:false,reason,error:bp?.error||'Preparação v94.47 falhou: causa não informada pela dependência',missing:Array.isArray(bp?.missing)&&bp.missing.length?clone(bp.missing):['base-prepare-9447'],basePreparation:clone(bp)};
 if(!(await ensureResidual()))return {ok:false,ready:false,reason,error:'Diagnóstico residual v94.84 indisponível',missing:['production-residual-9448'],basePreparation:clone(bp)};
 return {ok:true,ready:true,reason,baseVersion:BASE_V,basePreparation:clone(bp),productionResidual:{ready:true,version:V},at:nowIso()};
}
function reasonFor(item){if(!item)return '';if(item.classification==='business-blocked')return 'business-difference';if(item.safeCopies>0)return 'Prova remota incompleta: cópia técnica satisfeita permaneceu após reconciliação';if(item.classification==='needs-code')return item.detail||'Prova remota incompleta';if(item.classification==='mixed-residual')return 'Prova remota incompleta: resíduo misto permaneceu após reconciliação';return item.detail||''}
async function withResidualCandidateReasons(diag,fn){const prod=window.hlgbProductionReconcile9439,orig=prod?.candidates;if(typeof orig!=='function')return fn();const map=new Map((diag?.after?.items||[]).map(x=>[sid(x.id),x]));prod.candidates=async function(){const rows=await orig.apply(this,arguments);return (Array.isArray(rows)?rows:[]).map(c=>{const item=map.get(sid(c?.id));return item?{...c,reason:reasonFor(item),residual9448:clone(item)}:c})};try{return await fn()}finally{prod.candidates=orig}}
function cutMaterialsEvidence9711(){
 try{if(!authReady())return {observed:false};const x=window.hlgbCutOrganization?.materialsStatus9711?.();if(x?.observed!==true)return {observed:false};
 const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
 return {observed:true,inline:count(x.inline),fallback:count(x.fallback),ambiguous:count(x.ambiguous),at:sid(x.at||''),source:'local-observation',remoteConfirmed:false};
 }catch(_){return {observed:false}}
}
function separationDockEvidence9715(){
 try{if(!authReady())return {observed:false};const x=window.hlgbCutOrganization?.separationDockStatus9715?.();if(x?.observed!==true)return {observed:false};
 return {observed:true,moved:x.moved===true,modelOpened:x.modelOpened===true,at:sid(x.at||''),source:'local-observation',remoteConfirmed:false};
 }catch(_){return {observed:false}}
}
// Cached observation only: reporting must not trigger another IndexedDB scan or queue write.
function walGuardEvidence9719(){
 if(!authReady())return {observed:false,state:'not-authenticated',remoteConfirmed:false};
 try{
  const guard=window.hlgbWalIdbGuard9536,x=guard?.status?.();
  if(!x)return {observed:false,state:'unavailable',remoteConfirmed:false};
  const count=v=>Number.isSafeInteger(v)&&v>=0?v:null;
  const state=x.unsupported===true?'unsupported':x.readFailed===true?'read-failed':x.localReadFailed===true?'local-read-failed':!(x.probes>0)?'not-probed':'observed';
  const valid=state==='observed',identities=valid&&typeof guard.ids==='function'?guard.ids():null;
  const pendingRoutes=identities instanceof Set?[...identities].filter(k=>typeof k==='string'&&k.startsWith('routePlans::')).length:null;
  return {observed:valid,state,probes:count(x.probes),entryCount:valid?count(x.entryCount):null,indexedDbOnly:valid?count(x.indexedDbOnly):null,pendingRouteIdentities:pendingRoutes,loadBlocked:count(x.loadBlocked),protectedIncoming:count(x.protectedIncoming),source:'cached-local-observation',remoteConfirmed:false};
 }catch(_){return {observed:false,state:'unavailable',remoteConfirmed:false}}
}
function upgradeReport(raw,out,diag,prep){const src=clone(raw||{})||{};const report={...src,kind:'hlgb_autocorrect_report',version:V,appVersion:sid(window.HLGB_RELEASE_VERSION||V),generatedAt:nowIso(),run:clone(out),productionResidual:clone(diag),cutMaterialsEvidence9711:cutMaterialsEvidence9711(),separationDockEvidence9715:separationDockEvidence9715(),walGuardEvidence9719:walGuardEvidence9719(),dependencyPreparation:clone(prep)};try{localStorage.setItem(REPORT_KEY,JSON.stringify(report))}catch(e){}state.lastReport=clone(report);reportOwner9982=contingencyActor9915();return report}

let unifiedBusy9982=false,reportOwner9982='';
async function unifiedReport9982(progress=()=>{}){
 const owner=contingencyActor9915(),active=()=>authReady()&&!!owner&&owner===contingencyActor9915();
 if(!active()||unifiedBusy9982)throw Error('Entre no HLGB ou aguarde a coleta atual.');
 unifiedBusy9982=true;
 try{
  const sections={};const capture=async(name,fn)=>{if(!active())throw Error('Sessão alterada.');progress(name);try{const data=await fn();if(!active())throw Error('Sessão alterada.');sections[name]={state:data==null||data.unavailable===true?'unavailable':data.auditCompleted===false||data.executionFailed===true?'incomplete':'collected',collectedAt:nowIso(),data:data??null}}catch(e){if(!active())throw Error('Sessão alterada.');sections[name]={state:'unavailable',collectedAt:nowIso(),error:sid(e?.message||e).slice(0,240)}}};
  await capture('auditorAutocorretor',()=>reportOwner9982===owner&&state.lastReport?clone(state.lastReport):null);
  await capture('pacoteDiario',()=>window.hlgbDailySafety?.buildSupportPackage?.({download:false,readOnly:true}));
  await capture('walConferencia',async()=>{const v=await reviewWalAll9593();return {kind:'hlgb_wal_read_only_remote_review',version:'95.93',...v,removed:0,explanation:'Comparação não é ACK. Nenhuma operação removida.'}});
  await capture('higieneCodigo',()=>window.hlgbAuditorAuthority9374?.hygiene?.({render:false}));
  await capture('bootCargas',()=>window.hlgbAuditorBootAnalysis9381?.analyze?.());
  await capture('arquiteturaAutoridades',()=>window.hlgbAuditorAuthority9374?.scan?.());
  await capture('aprendizadoAuditor',()=>window.hlgbAuditorLearningAssistant9556?.pack?.());
  await capture('aprendizadoHub',()=>window.hlgbHubLearning9568?.status?.().authorized===true?window.hlgbHubLearning9568.packageJson():null);
  await capture('saudeBot',async()=>{const api=window.hlgbHourlyHealthPanel9541;if(!api)return null;await api.refresh?.();return api.report?.()||null});
  await capture('integridadeFinanceira',()=>financeIntegrity9981());
  await capture('vinculosFinanceiroNotas',()=>financeReview9919(sections.pacoteDiario?.data?.audit));
  await capture('centralErrosMelhorias',()=>window.hlgbDiagnosticsCenter?.makeReport?.()||null);
  if(!active())throw Error('Sessão alterada.');
  const states=Object.values(sections);return {kind:'hlgb_unified_diagnostic_report',version:'99.83',generatedAt:nowIso(),appVersion:sid(window.HLGB_RELEASE_VERSION||''),readOnlyCollection:true,sections,summary:{sources:states.length,collected:states.filter(x=>x.state==='collected').length,unavailable:states.filter(x=>x.state!=='collected').length},limitations:['Coleta não equivale a teste operacional nem executa correções.','Relatório anterior do autocorretor identificado pela sessão.','WAL pode conter dados comerciais; compartilhe somente em canal privado.','Ausência de evidência não significa sucesso.']};
 }finally{unifiedBusy9982=false}
}
async function downloadUnified9982(progress){
 const owner=contingencyActor9915(),data=await unifiedReport9982(progress);if(!authReady()||owner!==contingencyActor9915())throw Error('Sessão alterada.');
 const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='HLGB-DIAGNOSTICO-COMPLETO-'+nowIso().replace(/[:.]/g,'-')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),15000);return data;
}
function unifiedClick9982(){return downloadUnified9982().catch(e=>{if(authReady())alert('Diagnóstico não concluído: '+sid(e?.message||e));return false})}
function mountUnified9982(host){if(!authReady()||!contingencyActor9915()||!host||typeof host.appendChild!=='function'||document.getElementById('hlgbAuditorUnifiedRun9434A')||host.querySelector?.('#hlgbUnifiedReport9982'))return;
 const box=document.createElement('section'),b=document.createElement('button'),status=document.createElement('p');box.className='panel';b.id='hlgbUnifiedReport9982';b.type='button';b.className='primary';b.textContent='Baixar diagnóstico completo (JSON)';status.setAttribute('role','status');status.textContent='Um único arquivo com Auditor, WAL, higiene, aprendizado, saúde, pacote diário e finanças. Não altera dados comerciais.';box.appendChild(b);box.appendChild(status);host.appendChild(box);
 b.onclick=async()=>{if(b.disabled)return;b.disabled=true;try{const d=await downloadUnified9982(name=>{status.textContent='Coletando '+name+'…'});status.textContent='Arquivo gerado: '+d.summary.collected+' fontes coletadas de '+d.summary.sources+'. '+d.summary.unavailable+' incompletas ou indisponíveis.'}catch(e){status.textContent='Coleta não concluída: '+sid(e?.message||e)}finally{b.disabled=false}};
}
window.hlgbUnifiedDiagnostics9982={build:unifiedReport9982,download:downloadUnified9982,click:unifiedClick9982,mount:mountUnified9982};

function downloadReport(report){if(authReady()&&contingencyActor9915()){unifiedClick9982();return true}try{const data=report||state.lastReport;if(!data)return false;const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hlgb-auditor-autocorretor-'+sid(data?.run?.runId||Date.now()).replace(/[^a-z0-9_-]/gi,'_')+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200);return true}catch(e){state.lastError=sid(e?.message||e);return false}}
const esc=v=>sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
/* v94.83: diagnósticos observados, nunca declarar testes operacionais executados só
   porque o usuário abriu o Hub; clique, RPC, ACK e releitura são etapas distintas. */
function hubEvidence9483(summary){
 const h=summary?.hubSaveTrace||window.hlgbHubSaveTrace9483?.status?.()||null;
 const escPhase=v=>esc(sid(v||'não executado').slice(0,96));
 if(!h||!(Number(h.attempts)>0))
  return '<details><summary><b>Salvamento do Hub Financeiro</b> — não executado nesta sessão</summary><p>Não foi capturada uma tentativa de salvar. Abertura do Hub não equivale a clique no botão.</p></details>';
 const history=Array.isArray(h.history)?h.history:[],last=history[history.length-1]||{};
 const check=(at,label)=>'<div>'+label+': <b>'+(at?escPhase(at):'não executado')+'</b></div>';
 const result=h.outcome==='confirmed'?'nova gravação confirmada por RPC e releitura':h.outcome==='already-saved'?'já constava salvo na nuvem (sem nova RPC)':h.outcome==='failed'?'falhou sem confirmação':escPhase(h.outcome);
 return '<details open><summary><b>Salvamento do Hub Financeiro</b> — '+result+'</summary>'+
  '<p>Motor de salvamento: '+escPhase(h.build)+' · Etapa final: '+escPhase(h.phase)+
  (h.errorCode?' · Falha: '+escPhase(h.errorCode):'')+'</p>'+
  '<div>Clique real observado: <b>'+(h.clickObserved===true?'sim':'não')+'</b></div>'+
  check(h.clickAt,'Horário do clique')+
   '<div>Esta tentativa: '+(h.confirmation==='readback-only'?'somente releitura, sem nova gravação':h.confirmation==='rpc-ack-and-readback'?'RPC aplicada e relida':'sem conclusão comprovada')+'</div>'+check(h.rpcAt,'Envio RPC')+
  check(h.ackAt,'ACK aplicado')+check(h.readbackAt,'Revisão relida')+
  check(h.modelAt,'Modelo local atualizado')+
  '<div>Revisão: '+(Number.isSafeInteger(Number(h.revision))?escPhase(h.revision):'não comprovada')+'</div>'+
  '<div>Atualização visível na outra sessão: não testada</div>'+
  (last.stage?'<div>Etapa onde parou: '+escPhase(last.stage)+'</div>':'')+
  '</details>';
}
function pendingEvidence9479(summary){
 if(summary?.auditCompleted===false||summary?.executionFailed===true){return '<details open><summary>Conferir pendências mesmo com autocorretor bloqueado</summary><button type="button" class="secondary" id="hlgbWalEvidenceExport9494">Exportar cópia local da WAL (sem apagar)</button> <button type="button" class="secondary" id="hlgbWalReview9593">Comparar TODAS as pendências com a nuvem (somente leitura)</button><div id="hlgbWalEvidenceExportStatus9494" role="status"></div><div id="hlgbWalReviewStatus9593" role="status"></div><div id="hlgbWalReviewDetail9593"></div><p>Nenhum envio, baixa ou remoção de operações.</p></details>';}
 const needs=Array.isArray(summary?.needsCode)?summary.needsCode:[];
 const wal=summary?.triage?.signal?.indexedDbWal||{};
 const proof=summary?.walProof||{};
 const candidates=Array.isArray(summary?.productionResidual?.after?.items)?summary.productionResidual.after.items:[];
 const fmt=v=>esc(sid(v).slice(0,450));
 const row=(label,detail)=>'<li><b>'+fmt(label)+'</b> — '+fmt(detail||'Sem detalhe capturado')+'</li>';
 const findings=needs.length?'<p><b>Problemas que exigem código/prova ('+needs.length+')</b></p><ul>'+needs.slice(0,20).map(x=>row(x.id||x.action||'pendência',x.detail||x.requires)).join('')+'</ul>':'';
 const walCount=wal.count!==null&&wal.count!==undefined&&Number.isFinite(Number(wal.count))?Number(wal.count):null;
 const walItems=Array.isArray(wal.items)?wal.items:[];
 const proofDetail=proof.mode==='read-only'?' · conferência remota '+(proof.attempted?'executada (somente leitura)':'indisponível')+' · conteúdo igual: '+fmt(proof.matched||0)+' · diferente/ausente: '+fmt((proof.different||0)+(proof.missing||0))+' · não verificados: '+fmt(proof.unverified||0)+' · situação: '+fmt(proof.status||'desconhecida'):'';
 const proofItems=Array.isArray(proof.items)?proof.items:[];
 const walInfo=walCount!==null?'<p><b>WAL IndexedDB ('+walCount+')</b> · prova remota '+(proof.attempted?'tentada':'não executada — '+fmt(walCount)+' operações pendentes')+' · cópias comprovadas removidas: '+fmt(proof.removed||0)+proofDetail+'</p>'+(walItems.length?'<ul>'+walItems.slice(0,20).map(x=>{const p=proofItems.find(y=>sid(y.module)===sid(x.module)&&sid(y.id)===sid(x.id)&&sid(y.opId)===sid(x.opId));const diffs=Array.isArray(p?.differentFields)?p.differentFields.filter(Boolean).slice(0,16):[];
  const additional=p?(p.revision!=null?' · revisão remota '+sid(p.revision):'')+
   (p.remoteDeleted?' · registro excluído no servidor':'')+
   (diffs.length?' · campos diferentes: '+diffs.join(', '):''):'';
  return row([x.module,x.id].filter(Boolean).join(' / ')||x.key||'registro',(x.opId?'Operação '+x.opId:'Sem opId informado')+(p?' · verificação '+sid(p.status):'')+additional)}).join('')+'</ul>':''):'';
 const unstable=summary?.productionResidual?.opIdUnstable===true?'<p><b>Alerta: opId de Produção mudou entre leituras — limpeza bloqueada por segurança.</b></p>':'';
  const residual=candidates.length?'<p><b>Resíduos de Produção ('+candidates.length+')</b></p><ul>'+candidates.slice(0,20).map(x=>row(x.id||'registro',x.detail||x.classification||x.requires||'Sem classificação')).join('')+'</ul>':'';
 if(!findings&&!walInfo&&!residual&&!unstable)return '';
 return '<details style="margin-top:8px" open><summary><b>Detalhes das pendências e por que não foram corrigidas</b></summary>' +findings+walInfo+(walCount>0?'<div style="margin:8px 0"><button type="button" class="secondary" id="hlgbWalEvidenceExport9494">📦 Exportar cópia local da WAL (sem apagar)</button>'+
 '<button type="button" class="secondary" id="hlgbWalReview9593" style="margin-left:6px">🔎 Comparar TODAS as pendências com a nuvem (somente leitura)</button>'+
 '<div id="hlgbWalEvidenceExportStatus9494" class="sub" role="status">Cópia somente leitura. Contém dados da empresa; compartilhe apenas de forma privada.</div>'+
 '<div id="hlgbWalReviewStatus9593" class="sub" role="status" aria-live="polite">A comparação é opcional e não envia, não apaga nem dá baixa nas pendências.</div>'+
 '<div id="hlgbWalReviewDetail9593"></div></div>':'')+unstable+residual+'<p class="sub">Não exclua WAL ou registros sem prova remota. O relatório JSON contém mais informações.</p></details>';
}
/* v94.94 — Safe local evidence export for unresolved WAL records.
   READ ONLY: no IndexedDB readwrite transactions, no WAL deletion, no RPC.
   The download only occurs after a user clicks the explicit Auditor button. */
async function readWalIndexedDb9494(){
 if(typeof indexedDB==='undefined')throw new Error('IndexedDB não disponível neste navegador.');
 return new Promise((resolve,reject)=>{
  let req;try{req=indexedDB.open('hlgb_durable_wal')}catch(e){reject(e);return}
  req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(_){}reject(new Error('A base WAL não existia: exportação cancelada, sem criar uma base nova.'))};
  req.onerror=()=>reject(req.error||new Error('Não foi possível abrir o IndexedDB.'));
  req.onsuccess=()=>{
   const db=req.result;
   if(!db.objectStoreNames.contains('entries')){db.close();reject(new Error('A lista de operações WAL não foi encontrada.'));return}
   try{
    const tx=db.transaction('entries','readonly'),get=tx.objectStore('entries').getAll();
    let data=null;
    get.onsuccess=()=>{data=Array.isArray(get.result)?get.result:null};
    tx.oncomplete=()=>{db.close();data?resolve(data):reject(new Error('IndexedDB não retornou uma lista de operações.'))};
    tx.onerror=tx.onabort=()=>{db.close();reject(tx.error||new Error('Erro lendo IndexedDB em modo somente leitura.'))}
   }catch(e){db.close();reject(e)}
  }
 })
}
async function exportWalPayload9494(){
 if(!authReady())throw new Error('Entre no sistema antes de exportar as pendências.');
 const indexedDbEntries=await readWalIndexedDb9494();
 let stored;
 try{
  const raw=localStorage.getItem('hlgb_durable_wal_v1');
  stored=raw?JSON.parse(raw):{entries:{}};
  if(!stored||typeof stored!=='object')throw new Error('Formato de WAL inválido')
 }catch(e){throw new Error('Não foi possível conferir a segunda cópia local da WAL: '+sid(e?.message||e))}
 const payload={
  kind:'hlgb_wal_local_evidence_backup',formatVersion:'94.94',capturedAt:nowIso(),
  appVersion:sid(window.HLGB_RELEASE_VERSION||''),
  source:'Somente leitura: IndexedDB hlgb_durable_wal/entries e localStorage hlgb_durable_wal_v1',
  warning:'Arquivo pode conter dados da empresa. Não publicar nem alterar manualmente; não confirma sincronização remota.',
  indexedDbEntries:clone(indexedDbEntries),localStorageWal:clone(stored)
 };
 const contents=JSON.stringify(payload,null,2);
 if(!contents)throw new Error('Backup da WAL não pôde ser serializado.');
 const file='HLGB-WAL-COPIA-SEGURA-'+nowIso().replace(/[:.]/g,'-')+'.json';
 const blob=new Blob([contents],{type:'application/json;charset=utf-8'});
 const url=URL.createObjectURL(blob);
 try{
  const a=document.createElement('a');a.href=url;a.download=file;
  document.body.appendChild(a);a.click();a.remove()
 }finally{setTimeout(()=>URL.revokeObjectURL(url),20000)}
 return {ok:true,file,indexedDbCount:indexedDbEntries.length,localStorageCount:Object.keys(stored.entries||{}).length}
}
/* v95.95: evidencia rotas equivalentes da WAL local, sem alterar operações. */
function summarizeRouteDuplicates9595(entries){
 const signatures=new Map();let total=0;
 const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
 for(const e of Array.isArray(entries)?entries:[]){
  if(e?.module!=='routePlans'||e.deleted===true||!e.data||typeof e.data!=='object'||Array.isArray(e.data))continue;
  const data={...e.data};delete data.id;delete data.createdAt;delete data.updatedAt;
  const signature=JSON.stringify(stable(data)),id=sid(e.id||e.data.id);
  if(!signature||!id)continue;
  total++;
  if(!signatures.has(signature))signatures.set(signature,[]);
  signatures.get(signature).push({id,opId:sid(e.opId||'')});
 }
 const groups=[...signatures.values()].filter(g=>g.length>1).map(g=>({count:g.length,
  additionalCopies:g.length-1,records:g.map(v=>({id:v.id,opId:v.opId}))})).sort((a,b)=>b.count-a.count);
 return {status:'read-only',totalRouteOperations:total,distinctRouteContents:signatures.size,
  duplicateCopies:groups.reduce((n,g)=>n+g.additionalCopies,0),groups,
  warning:'Conteúdo equivalente não é ACK por opId e não autoriza remover a WAL. Conferir a rota canônica antes de qualquer reconciliação.'};
}
/* v97.08 — triagem por módulo usando a mesma fotografia local da prova. */
function summarizeWalModules9708(result,entries){
 const known=new Set(['routePlans','systemIssues','diagnosticsIssues','issues','projectionInvoices','orders','cuts','materialChecklists','payroll','hubFinanceEntries','factionPayments','production','factions']);
 const key=x=>JSON.stringify([sid(x?.module),sid(x?.id),sid(x?.opId)]);
 const proofs=new Map(),groups=new Map(),counts={matched:0,different:0,missing:0,unverified:0};
 for(const p of Array.isArray(result?.items)?result.items:[]){const k=key(p);if(!proofs.has(k))proofs.set(k,[]);proofs.get(k).push(p)}
 const shared=Array.isArray(entries),rows=shared?entries:(Array.isArray(result?.items)?result.items:[]);
 const seen=new Set();
 for(const row of rows){
  const module=known.has(sid(row?.module))?sid(row.module):'outros',k=key(row);
  if(!groups.has(module))groups.set(module,{module,total:0,matched:0,different:0,missing:0,unverified:0});
  const g=groups.get(module);g.total++;
  const matches=proofs.get(k)||[],valid=!!(sid(row?.module)&&sid(row?.id)&&sid(row?.opId));
  const status=valid&&!seen.has(k)&&matches.length===1?matches[0].status:'unverified';seen.add(k);
  const bucket=['content-match','delete-confirmed'].includes(status)?'matched':status==='different'?'different':['missing','delete-absent'].includes(status)?'missing':'unverified';
  g[bucket]++;counts[bucket]++;
 }
 const total=Number.isSafeInteger(result?.total)&&result.total>=0?result.total:null,accounted=rows.length;
 const coherent=total!==null&&accounted===total&&Object.keys(counts).every(k=>counts[k]===result?.[k]);
 return {status:shared&&coherent?'consistent-snapshot':'partial-evidence',total,accounted,unassigned:total===null?null:Math.max(0,total-accounted),
  groups:[...groups.values()].sort((a,b)=>b.total-a.total||a.module.localeCompare(b.module)),snapshotShared:shared,
  canReplayAutomatically:false,canClearAutomatically:false,warning:'Igualdade de conteúdo não comprova ACK; ausência exige conferência de identidade e histórico.'};
}
function renderWalModules9708(r){
 const x=r?.moduleReview9708;if(!x)return '';
 return '<details open><summary><b>Pendências por módulo</b> — '+esc(x.status==='consistent-snapshot'?'fotografia consistente':'evidência parcial')+'</summary>'+
 '<p class="sub">'+esc(x.accounted)+' operações classificadas'+(x.unassigned?' · '+esc(x.unassigned)+' sem módulo comprovado':'')+'. Nenhuma operação removida.</p>'+
 '<ul>'+x.groups.map(g=>'<li><b>'+esc(g.module)+'</b> · '+esc(g.total)+' total · '+esc(g.missing)+' ausentes · '+esc(g.different)+' divergentes · '+esc(g.matched)+' iguais · '+esc(g.unverified)+' sem prova</li>').join('')+'</ul></details>';
}
/* v95.93: consulta ampliada SOMENTE leitura: nenhuma escrita nem ACK.
   Não exporta dados de negócio; somente opId, status e nomes de campos. */
async function reviewWalAll9593(onProgress){
 const owner=contingencyActor9915();
 if(!authReady())throw new Error('Entre no HLGB antes de conferir a WAL.');
 state.lastWalReview9593=null;state.lastWalReviewOwner9918=null;
 const verify=window.hlgbAuditorAutoCorrect9447?.verifyWalReadOnly9593;
 if(typeof verify!=='function')throw new Error('Verificador ampliado indisponível.');
 let snapshot=null;
 const result=await verify(60,p=>{if(authReady()&&contingencyActor9915()===owner)onProgress?.(p)},rows=>{snapshot=rows});
 if(!authReady()||contingencyActor9915()!==owner||result.status==='session-changed')throw new Error('Sessão alterada durante a conferência.');
 if(result.snapshotStable===false)snapshot=null;
 result.moduleReview9708=summarizeWalModules9708(result,snapshot);
 result.routeDuplicateReview9595=Array.isArray(snapshot)?summarizeRouteDuplicates9595(snapshot):{status:'unavailable',error:'Fotografia local compartilhada indisponível',duplicateCopies:null,groups:[]};
 snapshot=null;
 state.lastWalReview9593=clone(result);state.lastWalReviewOwner9918=owner;
 return result;
}
function walReviewText9593(r){
 if(!Number.isSafeInteger(r?.total)||r.total<0)return 'Quantidade de operações desconhecida: não foi possível confirmar a leitura da WAL. Removidas: 0. Status: '+sid(r?.status||'desconhecido')+'.';
 return 'Conferidas '+Number(r?.checked||0)+' de '+r.total+
  ' · Conteúdo igual (não é ACK): '+Number(r?.matched||0)+
  ' · Diferentes: '+Number(r?.different||0)+' · Ausentes: '+Number(r?.missing||0)+
  ' · Sem prova: '+Number(r?.unverified||0)+' · Removidas: 0. Status: '+sid(r?.status||'desconhecido')+'.'+
   (r?.snapshotStable===false?' A fila mudou ou não foi relida; refaça a conferência.':'')+
   ((r?.items||[]).some(x=>x.status==='duplicate-local-opid'||x.status==='invalid-local-payload')?' Existem operações com identificação duplicada ou conteúdo local inválido. Preserve-as e confira a origem; não reenviar automaticamente.':'')+
   (Number(r?.routeDuplicateReview9595?.duplicateCopies)>0?' ATENÇÃO: '+Number(r.routeDuplicateReview9595.duplicateCopies)+' cópias adicionais de rotas equivalentes na WAL; não reenviar tudo sem conciliação.':'');
}
function downloadWalReview9593(result=state.lastWalReview9593){
 if(!result||!authReady()||state.lastWalReviewOwner9918!==contingencyActor9915())throw new Error('Faça a conferência nesta sessão antes de baixar o resultado.');
 const payload={kind:'hlgb_wal_read_only_remote_review',version:'95.93',at:nowIso(),
  explanation:'Comparação de conteúdo não constitui ACK de opId. Nenhuma operação removida.',
  total:result.total,checked:result.checked,matched:result.matched,different:result.different,
  missing:result.missing,unverified:result.unverified,removed:0,status:result.status,
  snapshotStable:result.snapshotStable??null,currentTotal:result.currentTotal??null,
  remoteDurationMs:Number.isFinite(result?.remoteDurationMs)?result.remoteDurationMs:null,parallelism:result?.parallelism??null,
  remoteRequests:Number.isSafeInteger(result?.remoteRequests)?result.remoteRequests:null,reusedRemoteReads:Number.isSafeInteger(result?.reusedRemoteReads)?result.reusedRemoteReads:null,
  items:(result.items||[]).map(x=>({module:x.module,id:x.id,opId:x.opId,status:x.status,
   revision:x.revision,remoteDeleted:x.remoteDeleted,
   differentFields:Array.isArray(x.differentFields)?x.differentFields:[]})),
  remoteReadErrorCount:Array.isArray(result.errors)?result.errors.length:0,routeDuplicateReview9595:clone(result.routeDuplicateReview9595||null),moduleReview9708:clone(result.moduleReview9708||null)};
 const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob);
 try{
  const a=document.createElement('a');a.href=url;a.download='HLGB-WAL-CONFERENCIA-SEM-ALTERAR-'+nowIso().replace(/[:.]/g,'-')+'.json';
  document.body.appendChild(a);a.click();a.remove();
 }finally{setTimeout(()=>URL.revokeObjectURL(url),15000)}
 return true;
}
function contingencyActor9915(){try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??(typeof currentUser==='function'?currentUser()?.id:''))}catch(_){return ''}}
async function readOnlyContingency9915(prep){
 const missing=Array.isArray(prep?.missing)?prep.missing:[];
 if(!authReady()||!missing.length||!missing.every(x=>x==='record-learning-storage'||x==='learning-migration-storage'))return null;
 const actor=contingencyActor9915(),api=window.hlgbInternalAuditor;
 if(typeof api?.run!=='function')return {state:'unavailable',reason:'Auditor interno indisponível'};
 try{const x=await api.run('full',false);if(!authReady()||contingencyActor9915()!==actor)return null;
  if(x?.kind!=='system_audit'||x.readOnly!==true||!Array.isArray(x.checks)||!x.checks.length||x.checks.length>5000||x.checks.some(c=>!['pass','warn','fail'].includes(c?.status)))return {state:'unavailable',reason:'Resposta de auditoria inválida ou incompleta'};
  const checks=x.checks.map(c=>({code:sid(c.code).slice(0,160),category:sid(c.category).slice(0,120),status:c.status,title:sid(c.title).slice(0,240),detail:sid(c.detail).slice(0,600)}));const counts={total:checks.length,pass:checks.filter(c=>c.status==='pass').length,warn:checks.filter(c=>c.status==='warn').length,fail:checks.filter(c=>c.status==='fail').length};
  return {state:'read-only-observed',readOnly:true,repairAllowed:false,counts,checks,at:nowIso()};
 }catch(_){return {state:'unavailable',reason:'Auditoria de contingência não concluiu'}}
}
function contingencyHtml9915(summary){const v=summary.readOnlyContingency;if(!v)return '';if(v.state!=='read-only-observed')return '<p>Auditoria de contingência indisponível: '+esc(v.reason)+'</p>';const c=v.counts;return '<section><h4>Auditoria de contingência — somente leitura</h4><p>'+esc(c.total)+' verificações: '+esc(c.pass)+' aprovadas · '+esc(c.fail)+' falhas · '+esc(c.warn)+' alertas. Reparos automáticos e aprendizado não confirmados; o autocorretor continua bloqueado.</p><details open><summary>Falhas e alertas observados</summary>'+v.checks.filter(x=>x.status!=='pass').map(x=>'<p><b>'+esc(x.status)+' · '+esc(x.code)+' · '+esc(x.title)+'</b> — '+esc(x.detail)+'</p>').join('')+'</details></section>'}
async function financeReview9919(existingAudit){
 const owner=contingencyActor9915(),audit=window.hlgbInternalAuditor,verify=window.hlgbAuditorAutoCorrect9447?.financeLinkEvidence9720;
 if(!authReady()||typeof audit?.run!=='function'||typeof verify!=='function')throw Error('Conferência financeira indisponível');
 const current=existingAudit?.kind==='system_audit'&&existingAudit.readOnly===true?existingAudit:await audit.run('full',false);if(!authReady()||contingencyActor9915()!==owner||current?.kind!=='system_audit'||current.readOnly!==true||!Array.isArray(current.checks))throw Error('Auditoria atual não confirmada');
 const result=await verify({main:current});if(!authReady()||contingencyActor9915()!==owner||result?.state==='session-changed')throw Error('Sessão alterada; refaça a conferência');return result;
}
function integritySummary9981(v){const labels={'duplicate-receipt-reference':'Referências de recebimento duplicadas','forecast-group-balance':'Previsões agrupadas com saldo divergente','missing-realized-date':'Lançamentos realizados sem data efetiva','receipt-hub-value':'Recebimentos com valor/status divergente no Hub','receipt-note-title-balance':'Divergências entre notas e títulos vinculados','receipt-refund-history':'Estornos com histórico divergente','refund-without-original':'Estornos sem recebimento original'};if(!v||v.state!=='remote-observed'||!Number.isFinite(Date.parse(v.checkedAt))||!['receiptCount','refundCount','forecastCount'].every(k=>Number.isSafeInteger(v[k])&&v[k]>=0)||!Array.isArray(v.checks)||v.checks.length!==Object.keys(labels).length||new Set(v.checks.map(x=>x.code)).size!==Object.keys(labels).length||v.checks.some(x=>!Object.hasOwn(labels,x.code)||!Number.isSafeInteger(x.count)||x.count<0))return null;return {checkedAt:v.checkedAt,receiptCount:v.receiptCount,refundCount:v.refundCount,forecastCount:v.forecastCount,checks:v.checks.map(x=>({...x,label:labels[x.code]}))}}
async function financeIntegrity9981(){
 const actor=contingencyActor9915(),active=()=>authReady()&&!!actor&&actor===contingencyActor9915()&&typeof canOpenPage==='function'&&['clientes','notas','financeiro','hubFinanceiro'].every(x=>canOpenPage(x)===true);
 if(!active())return null;const request=typeof cloudRequest==='function'?cloudRequest:window.cloudRequest;if(typeof request!=='function')return null;
 const v=await request('rpc/hlgb_financial_integrity_summary_v9981',{method:'POST',body:'{}'});return active()?integritySummary9981(v):null;
}
function render(summary){const host=document.getElementById('hlgbAuditorResult');if(!host||!summary)return false;let c=document.getElementById(CARD_ID);if(!c){c=document.createElement('div');c.id=CARD_ID;c.className='panel';host.prepend(c)}const d=summary.productionResidual||{},after=d.after||{},cleared=+d.technicalCopiesCleared||0,failed=summary.auditCompleted===false||summary.executionFailed===true; c.setAttribute('data-audit-completed',failed?'false':'true');c.innerHTML='<b>⚡ Auditor v94.48 · prova residual</b><div>'+esc(summary.passes||0)+' rodada(s) · '+esc(summary.stopReason||'')+'</div>'+(failed?'<div role="alert" style="font-weight:700;color:#ae2537;margin:7px 0">⛔ Auditor NÃO concluiu. A quantidade de bugs é desconhecida. Não é um resultado sem erros.</div><div>Motivo: '+esc(summary.failure?.message||state.lastError||'Falha técnica não identificada')+'</div><div>Etapa: '+esc(summary.failure?.phase||'execução')+'</div>'+(summary.failure?.storageError?'<div>Armazenamento do aprendizado: '+esc(summary.failure.storageError)+'</div>':'')+''+(summary.failure?.missing?.length?'<div>Dependências pendentes: '+esc(summary.failure.missing.join(', '))+'</div>':''):'<div class="sub">Cópias técnicas limpas: '+esc(cleared)+' · Precisa de código: '+esc(summary.needsCode?.length||0)+' · Decisão humana: '+esc(summary.businessBlocked?.length||0)+' · Resíduos atuais: '+esc(after.candidateCount||0)+'</div>')+(summary.knownGaps?.length?'<div class="sub">Cobertura incompleta: '+summary.knownGaps.map(esc).join(' · ')+'</div>':'')+contingencyHtml9915(summary)+pendingEvidence9479(summary)+hubEvidence9483(summary);
 if(summary.failure?.storageError==='quota-exceeded'&&typeof document.createElement==='function'){
  const p=document.createElement('div'),archive=document.createElement('button'),download=document.createElement('button'),status=document.createElement('p');
  archive.type=download.type='button';archive.textContent='Recuperar espaço de relatórios técnicos';download.textContent='Exportar relatórios técnicos arquivados';status.setAttribute('role','status');const recovery=summary.failure?.archiveRecovery,capacity=summary.failure?.storageCapacity9922;status.textContent=(recovery?'Última recuperação: '+sid(recovery.state)+' · '+sid(recovery.moved)+' relatórios · '+sid(recovery.characters)+' caracteres. ':'')+(capacity?'Aprendizado atual: '+sid(capacity.existingCharacters)+' caracteres; necessário: '+sid(capacity.proposedCharacters)+'.':'');p.append(archive,download,status);c.appendChild(p);
  archive.onclick=async()=>{archive.disabled=true;try{const r=await window.hlgbAuditorAutoCorrect9446?.archiveReportCaches9917?.();status.textContent=r?.moved?'Arquivo confirmado: '+r.moved+' relatório(s). Execute o Auditor novamente.':'Nenhum relatório liberado; o aprendizado e a WAL continuam preservados.'}catch(_){status.textContent='Não foi possível confirmar o arquivo. Nenhum dado comercial alterado.'}finally{archive.disabled=false}};
  download.onclick=async()=>{download.disabled=true;try{const rows=await window.hlgbAuditorAutoCorrect9446?.archivedReports9917?.();if(!rows?.length){status.textContent='Nenhum relatório arquivado nesta sessão de usuário.';return}const blob=new Blob([JSON.stringify({kind:'hlgb_auditor_archived_reports',reports:rows},null,2)],{type:'application/json'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hlgb-auditor-relatorios-arquivados.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1200)}catch(_){status.textContent='Arquivo técnico indisponível.'}finally{download.disabled=false}};
 }
 if(authReady()&&typeof c.appendChild==='function'&&typeof document.createElement==='function'){const section=document.createElement('section'),b=document.createElement('button'),out=document.createElement('div');b.type='button';b.textContent='Conferir integridade dos recebimentos e estornos na nuvem';out.setAttribute('role','status');section.appendChild(b);section.appendChild(out);c.appendChild(section);b.onclick=async()=>{b.disabled=true;out.textContent='Conferindo dados financeiros sem gravação…';try{const v=await financeIntegrity9981();if(!out.isConnected)return;if(!v){out.textContent='Consulta indisponível ou sem permissão. Nenhuma conclusão sobre integridade.';return}out.textContent='Consulta em '+new Date(v.checkedAt).toLocaleString('pt-BR')+' · '+v.receiptCount+' recebimentos integrados · '+v.refundCount+' estornos com saída · '+v.forecastCount+' previsões agrupadas. Zero registros integrados não comprova validação de operações comerciais.';for(const x of v.checks){const row=document.createElement('p');row.textContent=x.label+': '+x.count;out.appendChild(row)}}catch(_){out.textContent='Consulta não confirmada. Nenhum registro alterado.'}finally{b.disabled=false}};}
 const financeFindings=summary.readOnlyContingency?.checks?.some(x=>x.code==='data:finance-projection-orphan'&&x.status==='fail')||summary.financeLinkEvidence9720?.findings>0||summary.businessBlocked?.some(x=>sid(x.id).startsWith('business:finance-projection-orphan:'));
 if(financeFindings&&typeof document.createElement==='function'){
  const section=document.createElement('section'),button=document.createElement('button'),out=document.createElement('p');button.type='button';button.textContent='Conferir vínculos Financeiro → Projeção (somente leitura)';out.setAttribute('role','status');out.textContent='Consulta os identificadores e revisões sem restaurar notas nem alterar pagamentos.';section.append(button,out);c.appendChild(section);
  button.onclick=async()=>{button.disabled=true;out.textContent='Consultando vínculos atuais…';try{const r=await financeReview9919();out.textContent='Situação: '+sid(r.state)+' · '+sid(r.checked)+' conferidos · '+sid(r.unverified)+' sem prova suficiente. Nenhum pagamento alterado.';const labels={'projection-logically-deleted':'Nota excluída logicamente','projection-not-returned':'Nota não retornada (não prova exclusão)','projection-active':'Nota ativa na nuvem','finance-deleted':'Financeiro excluído logicamente','finance-not-returned':'Financeiro não retornado','link-unverified':'Vínculo sem identidade comprovada','projection-identity-unverified':'Identidade da nota não comprovada'};for(const x of r.items||[]){const row=document.createElement('p');row.textContent='Financeiro '+sid(x.financeId)+(x.projectionId?' → nota '+sid(x.projectionId):'')+' · '+(labels[x.state]||'Sem classificação')+(x.paid?' · pago':'')+(x.projectionRevision?' · revisão '+sid(x.projectionRevision):'');out.appendChild(row)}}catch(_){out.textContent='Conferência não concluída. Nenhum pagamento alterado.'}finally{button.disabled=false}};
 }
 mountUnified9982(c);
 const b=c.querySelector?.('#hlgbWalEvidenceExport9494')||null;
 if(b)b.addEventListener('click',async()=>{
  const output=c.querySelector('#hlgbWalEvidenceExportStatus9494');b.disabled=true;
  if(output)output.textContent='Lendo IndexedDB sem alterar as operações…';
  try{
   const x=await exportWalPayload9494();
   if(output)output.textContent='✅ Arquivo '+x.file+' exportado ('+x.indexedDbCount+' operação(ões) em IndexedDB). Nenhuma operação foi removida.';
  }catch(e){
   if(output)output.textContent='❌ '+sid(e?.message||e)+'. Nenhuma operação foi removida.';
  }finally{b.disabled=false}
 });
 const review=c.querySelector?.('#hlgbWalReview9593')||null;
 if(review)review.addEventListener('click',async()=>{
  const label=c.querySelector('#hlgbWalReviewStatus9593'),
   detail=c.querySelector('#hlgbWalReviewDetail9593');
  review.disabled=true;
  try{
   if(label)label.textContent='Consultando os registros da nuvem em modo somente leitura…';
   const result=await reviewWalAll9593(p=>{
    if(label)label.textContent='Conferindo '+p.done+' de '+p.total+' operações — nenhuma alteração realizada…';
   });
   if(label)label.textContent=walReviewText9593(result);
   if(detail){
    detail.innerHTML=renderWalModules9708(result)+'<details><summary>Ver resultado por operação ('+esc(result.items?.length||0)+')</summary>'+
     '<ul>'+((result.items||[]).map(x=>'<li>'+esc(x.module)+' / '+esc(x.id)+
       ' · opId '+esc(x.opId)+' · <b>'+esc(x.status)+'</b>'+
       (x.revision!=null?' · revisão '+esc(x.revision):'')+
       (x.differentFields?.length?' · Campos: '+x.differentFields.map(esc).join(', '):'')+'</li>').join(''))+
     '</ul></details><button type="button" id="hlgbWalReviewDownload9593" class="secondary">'+
     '📄 Baixar relatório da comparação (sem dados de negócio)</button>';
    detail.querySelector('#hlgbWalReviewDownload9593')?.addEventListener('click',()=>{
     try{if(authReady()&&contingencyActor9915())unifiedClick9982();else downloadWalReview9593(result)}
     catch(e){if(label)label.textContent='❌ '+sid(e.message||e)}
    });
   }
  }catch(e){if(label)label.textContent='❌ '+sid(e?.message||e)+' · Nenhuma operação removida.'}
  finally{review.disabled=false}
 });
 return true}
// v95.71: uma operação confirmada não significa registro corrigido se houve outro opId pendente.
function flagUnstableProduction9571(out){
 const findings=[...(out?.stillFailing||[]),...(out?.unverified||[]),...(out?.needsCode||[])];
 const unresolved=new Set(findings.filter(x=>sid(x?.action)==='production-reconcile').map(x=>sid(x.id)));
 if(!unresolved.size||!Array.isArray(out?.corrected))return out;
 const partial=out.corrected.filter(x=>sid(x?.module)==='production'&&unresolved.has(sid(x?.id)));
 if(!partial.length)return out;
 out.corrected=out.corrected.filter(x=>!partial.includes(x));
 out.partialCorrections=partial.map(x=>({...x,overallStatus:'record-still-pending',detail:'Operação remota confirmada; o registro continuou pendente no reteste.'}));
 out.fixed=Math.max(0,(Number(out.fixed)||0)-partial.length);
 out.recordConvergenceVerified=false;
 return out;
}
async function run(opts={}){
 if(state.running||!authReady())return false;state.running=true;state.runs++;state.lastAt=nowIso();state.lastError='';stamp();
 let phase='preparação v94.48',prep=null;const actor9915=contingencyActor9915();
 try{
  prep=await prepare(opts.reason||'auditor-run-v9448');if(!prep.ok)throw new Error(prep.error||'Preparação v94.48 incompleta');
  phase='diagnóstico residual de Produção';
  const diag=await window.hlgbProductionResidual9448.reconcileAndInspect(opts.reason||'manual-button');state.lastResidual=clone(diag);
  // A API residual captura erros e devolve {error,before:null,after:null}; isso NÃO é diagnóstico válido.
  if(!diag||diag.error||diag.before?.ready!==true||diag.after?.ready!==true||!Number.isFinite(Number(diag.after.candidateCount)))throw new Error('Diagnóstico residual de Produção incompleto: '+sid(diag?.error||diag?.before?.error||diag?.after?.error||'não foi possível comprovar leitura antes/depois'));
  if(diag.before.safeCopies>0)state.preflightReconciles++;
  phase='execução da cadeia v94.47';
  const raw=await withResidualCandidateReasons(diag,()=>window.hlgbAuditorAutoCorrect9447.run({...opts,render:false,download:false,reason:(opts.reason||'v9448')+'-residual-proof'}));if(raw===false)throw new Error('Autocorretor v94.47 retornou false');
  // Uma falha da cadeia v94.47 vinha como objeto e era tratada como sucesso de 0 rodadas.
  if(raw?.executionFailed===true||/^Execução interrompida|^Execução não iniciada/i.test(sid(raw?.stopReason)))throw new Error('Etapa v94.47 falhou: '+sid(raw?.unverified?.[0]?.detail||raw?.failure?.message||window.hlgbAuditorAutoCorrect9447?.state?.lastError||raw?.stopReason));
  const baseReport=clone(raw?.report||window.hlgbAuditorAutoCorrect9447.exportReport?.()||{});const out=clone(raw||{});delete out.report;out.version=V;out.runtimeVersion=V;out.productionResidual=clone(diag);out.dependencyPreparation=clone(prep);out.residualProof=true;out.productionOpIdChanges=clone(diag.opIdChanges||[]);out.hubSaveTrace=clone(window.hlgbHubSaveTrace9483?.status?.()||null);flagUnstableProduction9571(out);
  if((+diag?.technicalCopiesCleared||0)>0&&!(out.needsCode||[]).length){out.stopReason='Convergência rápida: '+diag.technicalCopiesCleared+' cópia(s) técnica(s) antiga(s) reconciliada(s); restam apenas decisões de negócio/histórico.'}
  const report=upgradeReport(baseReport,out,diag,prep);out.report=report;state.lastSummary=clone(out);if(opts.render!==false)render(out);if(opts.download===true){if(authReady()&&contingencyActor9915())await unifiedClick9982();else downloadReport(report);}return out;
 }catch(e){state.lastError=sid(e?.message||e);const failure={phase,message:state.lastError||'Erro desconhecido',missing:Array.isArray(prep?.missing)?clone(prep.missing):[]};const out={version:V,runtimeVersion:V,runId:'autocorrect-9448-blocked-'+Date.now(),at:nowIso(),silent:true,nonNavigating:true,passes:0,repairSkipped:true,residualProof:true,auditCompleted:false,executionFailed:true,stopReason:'EXECUÇÃO INTERROMPIDA — não auditado',failure,fixed:null,corrected:[],stillFailing:null,needsCode:null,businessBlocked:null,blocked:[],unverified:[{code:'auditor:interrupted',status:'fail',title:'Auditor não concluiu',detail:failure.message}],rounds:[],knownGaps:['Sincronização entre computadores não é comprovada por pendingSync: 0','Tela pulando requer medição visual em navegador real']};if(phase==='preparação v94.48'){
  let p=prep?.basePreparation,depth=0;while(p&&depth++<8){if(p.recordLearningIsolation?.storageError){const iso=p.recordLearningIsolation;failure.storageError=iso.storageError;failure.archiveRecovery=clone(iso.archiveRecovery||null);failure.storageCapacity9922=clone(iso.storageCapacity9922||null);break}p=p.basePreparation}
  out.readOnlyContingency=await readOnlyContingency9915(prep);
 }if(!authReady()||contingencyActor9915()!==actor9915)return false;
 const report={kind:'hlgb_autocorrect_report',version:V,generatedAt:nowIso(),auditCompleted:false,executionFailed:true,run:clone(out),failure,readOnlyContingency:clone(out.readOnlyContingency||null)};state.lastReport=clone(report);reportOwner9982=contingencyActor9915();if(failure.storageError!=='quota-exceeded'){try{localStorage.setItem(REPORT_KEY,JSON.stringify(report))}catch(_){}}state.lastSummary=clone(out);if(opts.render!==false)render(out);if(opts.download===true){if(authReady()&&contingencyActor9915())await unifiedClick9982();else downloadReport(report);}return out}
 finally{state.running=false}
}
async function activate(reason='post-auth'){if(!authReady())return false;stamp();const p=await prepare(reason);return !!p.ok}
window.addEventListener?.('hlgb:authenticated',()=>{state.lastWalReview9593=null;state.lastWalReviewOwner9918=null;setTimeout(()=>activate('authenticated-event'),0)});
window.addEventListener?.('hlgb:logout',()=>{reportOwner9982='';state.lastWalReview9593=null;state.lastWalReviewOwner9918=null});
window.hlgbAuditorAutoCorrect9448={version:V,state,run,prepare,ensureBase,ensureResidual,render,downloadReport,exportWalPayload:exportWalPayload9494,readWalIndexedDb:readWalIndexedDb9494,
 financeReview9919,financeIntegrity9981,integritySummary9981,reviewWalAll9593,downloadWalReview9593,summarizeRouteDuplicates9595,summarizeWalModules9708,cutMaterialsEvidence9711,separationDockEvidence9715,walGuardEvidence9719,reportStamp:()=>authReady()&&state.lastReport?.run?.runId?JSON.stringify([state.lastReport.run.runId,state.lastReport.generatedAt||'',state.lastReport.auditCompleted,state.lastReport.run.executionFailed]):null,exportReport:()=>clone(state.lastReport),status:()=>({...state,authReady:authReady(),baseReady:baseReady(),residualReady:residualReady()})};
stamp();if(authReady())setTimeout(()=>activate('loaded-after-auth'),0);console.info('[HLGB] v'+V+' Auditor pronto · prova residual de Produção antes da classificação');
/* Optional v95.56 learning assistant. Loaded after login; a failure here must
   never delay or interrupt the existing Auditor or any business operation. */
function loadLearningAssistant9556(){
 try{
  if(!authReady()||window.HLGB_AUDITOR_LEARNING_ASSISTANT_9556==='95.56')return false;
  if(document.querySelector?.('script[data-hlgb-learning-assistant-9556]'))return false;
  const script=document.createElement('script');
  script.src='./release-auditor-learning-assistant-v9556.js?fresh='+Date.now();
  script.async=true;script.setAttribute('data-hlgb-learning-assistant-9556','1');
  script.onerror=()=>console.warn('[HLGB] Assistente de aprendizado indisponível; Auditor principal preservado');
  (document.head||document.documentElement).appendChild(script);
  return true;
 }catch(e){console.warn('[HLGB] Assistente de aprendizado opcional',e);return false}
}
if(!window.__HLGB_TEST__){
 window.addEventListener?.('hlgb:authenticated',()=>setTimeout(loadLearningAssistant9556,1200));
 if(authReady())setTimeout(loadLearningAssistant9556,1200);
}

})();