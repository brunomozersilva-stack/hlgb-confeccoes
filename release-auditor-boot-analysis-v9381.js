/* HLGB v94.45 — análise do boot/cargas/renders com duplicidade pós-login por chamador real. */
(function(){
'use strict';
if(window.HLGB_AUDITOR_BOOT_ANALYSIS_9381)return;
const V='94.45',sid=v=>String(v??'');
const esc=v=>sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot',"'":'&#39;'}[m]));
const INTERNAL_CALLER_FRAMES=[/release-auditor-call-trace-v9380/i,/release-record-integrity\.js/i,/release-auditor-boot-analysis-v9381\.js/i];
function stackFrames(stack){return sid(stack).split('\n').map(x=>x.trim()).filter(x=>x&&!/^Error\b/i.test(x))}
function topFrame(stack){
 const frames=stackFrames(stack);
 return frames.find(frame=>!INTERNAL_CALLER_FRAMES.some(re=>re.test(frame))&&
  !(/\bhlgbPrinter3dLoadThrough\b/.test(frame)&&/release-printer3d-persistence-v9431\.js/.test(frame)))||'';
}
function safeEarlyBoot(){
 try{
  const x=window.hlgbSyncGuard9306?.status?.()?.earlyBoot||{},cut=window.hlgbCutViewGuard?.status?.()||{};
  const cutBlocked=Math.max(Number(x.blockedPreAuthCutSync||0),Number(cut.blockedPreAuthCutSync||window.__HLGB_PREAUTH_CUT_BLOCKED_9397||0));
  return {installs:Number(x.installs||0)+Number(cut.cutGateInstalls||0),blockedPreAuthLoads:Number(x.blockedPreAuthLoads||0),blockedPreAuthCutSync:cutBlocked,loadCoreGuarded:!!x.loadCoreGuarded,loadBundleGuarded:!!x.loadBundleGuarded,cutSyncGuarded:!!(x.cutSyncGuarded||cut.guarded),sessionRestoreLoadsAllowed:x.sessionRestoreLoadsAllowed!==false,lastInstall:sid(x.lastInstall||'')};
 }catch(e){return {installs:0,blockedPreAuthLoads:0,blockedPreAuthCutSync:Number(window.__HLGB_PREAUTH_CUT_BLOCKED_9397||0),loadCoreGuarded:false,loadBundleGuarded:false,cutSyncGuarded:false,sessionRestoreLoadsAllowed:true,lastInstall:''}}
}
// Export only fixed technical categories; raw error messages may contain business data or tokens.
function failureKind9916(value){
 const s=sid(value).slice(0,1000);
 if(/not a function|is not callable/i.test(s))return 'non-callable';
 if(/cannot (read|set) propert|undefined is not an object|null is not an object/i.test(s))return 'missing-object';
 if(/can't find variable|is not defined|cannot access .* before initialization/i.test(s))return 'missing-variable';
 if(/quota|storage.*(denied|unavailable)/i.test(s))return 'storage';
 if(/load failed|failed to fetch|networkerror|network request failed/i.test(s))return 'network';
 if(/timeout|timed out|tempo excedido/i.test(s))return 'timeout';
 if(/aborterror|operation was aborted/i.test(s))return 'aborted';
 return s?'other-error':'message-unavailable';
}
function missingSymbol9922(value){const s=sid(value).slice(0,300),m=s.match(/(?:can't find variable:\s*|cannot access\s+['\"]?)([A-Za-z_$][\w$]{0,63})/i)||s.match(/^([A-Za-z_$][\w$]{0,63}) is not defined/i);const k=m?.[1]||'';return ['db','esc','table','getOrderByProduction','orderProductSummary','productionDestinationName','fmtDate','priorityBadge','hlgbProductionDone9196','renderProduction','localSaveOnly','window','document'].includes(k)?k:null}
// Distinguish measured loader time from the later commercial session restoration.
function loaderPhases10003(raw=window.hlgbBootPhases9844){
 if(!raw||typeof raw!=='object')return null;
 const duration=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 const out={scope:'loader-only',bootReady:raw.bootReady===true};
 for(const k of ['revisionLookupMs','baseFetchMs','patchMs','scriptsAndDocumentMs','totalMs'])out[k]=duration(raw[k]);
 out.baseRequests=(Array.isArray(raw.baseRequests)?raw.baseRequests:[]).filter(x=>Number.isInteger(x?.attempt)&&x.attempt>=1&&x.attempt<=3&&duration(x.durationMs)!==null).slice(0,3).map(x=>({attempt:x.attempt,durationMs:x.durationMs}));
 return out;
}
function analyze(){
 const timeline=window.hlgbBootTimeline9379?.snapshot?.()||null,trace=window.hlgbAuditorCallTrace9380?.snapshot?.()||null;
 if(!timeline||!trace)return {kind:'hlgb_boot_analysis',version:V,status:'unavailable',reason:'Linha do tempo ou rastreamento de chamadas indisponível.',timeline:!!timeline,trace:!!trace};
 const events=Array.isArray(trace.events)?trace.events:[],starts=events.filter(e=>/:start$/.test(e.type)),terminal=new Map(),asyncTerminal=new Map(),legacyOpen=new Map(),legacyPairs=new Map();
 const identity=e=>Number.isSafeInteger(e.data?.callId)&&e.data.callId>0?JSON.stringify([e.name,e.type.split(':')[0],e.data.callId]):null;
 const unique=(map,key,e)=>{if(key)map.set(key,map.has(key)?null:e)};
 for(const e of events){const k=identity(e),type=e.type.split(':')[1],group=JSON.stringify([e.name,e.type.split(':')[0]]);
  if(type==='start'&&!k){const q=legacyOpen.get(group)||[];q.push(e);legacyOpen.set(group,q)}
  if(type==='return'||type==='throw'){if(k)unique(terminal,k,e);else {const s=legacyOpen.get(group)?.pop();if(s)legacyPairs.set(s.seq,e)}}
  if(type==='resolve'||type==='reject')unique(asyncTerminal,k,e);
 }
 const duration=v=>typeof v==='number'&&Number.isFinite(v)&&v>=0?v:null;
 const calls=[];for(const s of starts){const k=identity(s),r=k?terminal.get(k):legacyPairs.get(s.seq),end=r&&r.seq>s.seq?r:null,asyncEnd=k?asyncTerminal.get(k):null,asyncDone=end&&asyncEnd&&asyncEnd.seq>end.seq?asyncEnd:null;
  const syncDurationMs=duration(end?.data?.syncDurationMs??end?.data?.durationMs),asyncDurationMs=duration(asyncDone?.data?.totalDurationMs);
  calls.push({name:s.name,kind:s.type.split(':')[0],atMs:s.monoMs,authReady:s.authReady,sessionRestoring:!!s.sessionRestoring,activePage:s.activePage,appVisible:s.appVisible,blockedByEarlyGate:!!(s.data?.blockedByEarlyGate||end?.data?.blockedByEarlyGate),caller:topFrame(s.data?.stack),syncDurationMs,asyncDurationMs,outcome:!end?'unpaired':end.type.endsWith(':throw')?'throw':end.data?.promise===true?(asyncDone?asyncDone.type.endsWith(':reject')?'reject':'resolved':'async-unobserved'):'returned',correlation:k?'id':'legacy-stack',failureKind:end?.type.endsWith(':throw')?failureKind9916(end.data?.error):asyncDone?.type.endsWith(':reject')?failureKind9916(asyncDone.data?.error):null,missingSymbol:end?.type.endsWith(':throw')?missingSymbol9922(end.data?.error):asyncDone?.type.endsWith(':reject')?missingSymbol9922(asyncDone.data?.error):null});
 }
 const missing=calls.filter(x=>x.syncDurationMs===null).length,dropped=Number(trace.coverage?.droppedEvents||0),asyncMeasured=calls.filter(x=>x.asyncDurationMs!==null),asyncPending=calls.filter(x=>x.outcome==='async-unobserved').length;
 const loads=calls.filter(x=>x.kind==='load'||x.kind==='boot'),renders=calls.filter(x=>x.kind==='render');
 const group=list=>{const m=new Map();for(const x of list){const k=x.name;const a=m.get(k)||{name:k,count:0,preAuth:0,restoring:0,unsafePreAuth:0,hidden:0,blocked:0,totalSyncMs:0,maxSyncMs:0,callers:new Set()};a.count++;if(!x.authReady)a.preAuth++;if(!x.authReady&&x.sessionRestoring)a.restoring++;if(!x.authReady&&!x.sessionRestoring)a.unsafePreAuth++;if(!x.appVisible&&!x.blockedByEarlyGate)a.hidden++;if(x.blockedByEarlyGate)a.blocked++;a.totalSyncMs+=x.syncDurationMs??0;a.maxSyncMs=Math.max(a.maxSyncMs,x.syncDurationMs??0);if(x.caller)a.callers.add(x.caller);m.set(k,a)}return [...m.values()].map(x=>({...x,totalSyncMs:+x.totalSyncMs.toFixed(2),maxSyncMs:+x.maxSyncMs.toFixed(2),callers:[...x.callers].slice(0,6)})).sort((a,b)=>b.totalSyncMs-a.totalSyncMs||b.count-a.count)};
 const duplicateGroups=(()=>{
  const m=new Map(),eligible=loads.filter(x=>x.authReady&&!x.sessionRestoring&&x.caller);
  for(const x of eligible){const k=x.name+'\n'+x.caller,a=m.get(k)||{name:x.name,caller:x.caller,count:0,totalSyncMs:0,maxSyncMs:0,firstAtMs:x.atMs,lastAtMs:x.atMs,observedOverlapPairs:0,unknownDurationCalls:0,priorEnds:[]};a.count++;a.totalSyncMs+=x.syncDurationMs??0;a.maxSyncMs=Math.max(a.maxSyncMs,x.syncDurationMs??0);a.firstAtMs=Math.min(a.firstAtMs,x.atMs);a.lastAtMs=Math.max(a.lastAtMs,x.atMs);const d=x.asyncDurationMs??(x.outcome==='returned'||x.outcome==='throw'?x.syncDurationMs:null);a.observedOverlapPairs+=a.priorEnds.filter(t=>t>x.atMs).length;if(d===null)a.unknownDurationCalls++;else a.priorEnds.push(x.atMs+d);m.set(k,a)}
  return [...m.values()].filter(x=>x.count>=2).map(({priorEnds,...x})=>({...x,totalSyncMs:+x.totalSyncMs.toFixed(2),maxSyncMs:+x.maxSyncMs.toFixed(2)})).sort((a,b)=>b.count-a.count||b.totalSyncMs-a.totalSyncMs);
 })();
 const loaderPhases=loaderPhases10003(),overlapGroups=duplicateGroups.filter(x=>x.observedOverlapPairs>0),unverifiedRepeatGroups=duplicateGroups.filter(x=>!x.observedOverlapPairs&&x.unknownDurationCalls>0),sequentialGroups=duplicateGroups.filter(x=>!x.observedOverlapPairs&&!x.unknownDurationCalls);
 const loadGroups=group(loads),renderGroups=group(renders),unsafePreAuth=loads.filter(x=>!x.authReady&&!x.sessionRestoring),restoringLoads=loads.filter(x=>!x.authReady&&x.sessionRestoring),hiddenRenders=renders.filter(x=>!x.appVisible&&!x.blockedByEarlyGate),blockedCutCalls=renders.filter(x=>x.blockedByEarlyGate),slow=calls.filter(x=>x.syncDurationMs>=80),protectedEarly=safeEarlyBoot();
 const failedCalls=calls.filter(x=>x.outcome==='throw'||x.outcome==='reject'),slowAsync=asyncMeasured.filter(x=>x.asyncDurationMs>=4000);
 const preGap=Number(timeline.coverage?.preInstrumentationGapMs||0),measured=timeline.coverage?.preInstrumentationMeasured!==false;
 let status='pass';const reasons=[],notes=[];
 if(preGap>0&&!measured){status='warn';reasons.push('Existe trecho inicial conhecido, mas não instrumentado ('+preGap+' ms).')}
 if(unsafePreAuth.length){status='fail';reasons.push(unsafePreAuth.length+' carga(s) ocorreram sem autenticação nem restauração de sessão validada.')}
 if(restoringLoads.length)notes.push(restoringLoads.length+' carga(s) ocorreram durante restauração autenticada da sessão; são necessárias para abrir os dados antes de exibir o sistema e não contam como duplicidade pós-login.')
 if(hiddenRenders.length){if(status==='pass')status='warn';reasons.push(hiddenRenders.length+' renderização(ões) executaram com o aplicativo oculto.')}
 if(blockedCutCalls.length)notes.push(blockedCutCalls.length+' tentativa(s) de corte→produção foram bloqueadas com segurança antes da interface autenticada.')
 if(duplicateGroups.length){if(status==='pass')status='warn';reasons.push(duplicateGroups.length+' grupo(s) de carga pós-login repetiram a mesma função pelo mesmo chamador; revisar retry/paginação desse chamador.');notes.push(overlapGroups.length+' grupo(s) com sobreposição medida · '+sequentialGroups.length+' sequencial(is) · '+unverifiedRepeatGroups.length+' com duração incompleta e sem sobreposição comprovada. Repetição sequencial não comprova carga redundante.');}
 if(slow.length){if(status==='pass')status='warn';reasons.push(slow.length+' chamada(s) síncrona(s) >=80 ms.')}
 if(missing||dropped){if(status==='pass')status='warn';reasons.push('Cobertura parcial: '+missing+' chamada(s) sem duração confirmada e '+dropped+' evento(s) descartado(s) pelo limite do rastreamento.');}
 if(asyncPending){if(status==='pass')status='warn';notes.push(asyncPending+' operação(ões) assíncrona(s) sem desfecho observado; não interpretar como duração zero.')}
 if(slowAsync.length){if(status==='pass')status='warn';reasons.push(slowAsync.length+' chamada(s) assíncrona(s) >=4 segundos; duração observada inclui espera, não apenas processamento.')}
 if(failedCalls.length){status='fail';reasons.push(failedCalls.length+' chamada(s) terminaram com exceção ou rejeição; não interpretar como abertura saudável.')}
 const normalizedRaw=calls.slice(-120).map(x=>({...x,observedAuthReady:x.authReady,observedAppVisible:x.appVisible,authReady:x.authReady||x.sessionRestoring,appVisible:x.appVisible||x.blockedByEarlyGate}));
 return {kind:'hlgb_boot_analysis',version:V,status,reasons,notes,loaderPhases,timeline:{session:timeline.session,startedWall:timeline.startedWall,installedWall:timeline.installedWall,coverage:timeline.coverage,authReady:timeline.authReady,resourceCount:timeline.resourceCount},trace:{wrapped:trace.wrapped,eventCount:trace.eventCount,droppedEvents:dropped,unpairedDurations:missing,asyncMeasured:asyncMeasured.length,asyncUnobserved:asyncPending},protectedEarly,summary:{calls:calls.length,loads:loads.length,renders:renders.length,preAuthLoads:unsafePreAuth.length,sessionRestoreLoads:restoringLoads.length,hiddenRenders:hiddenRenders.length,blockedPreAuthLoads:protectedEarly.blockedPreAuthLoads,blockedPreAuthCutSync:Math.max(protectedEarly.blockedPreAuthCutSync,blockedCutCalls.length),duplicateLoadGroups:duplicateGroups.length,overlappingLoadGroups:overlapGroups.length,sequentialLoadGroups:sequentialGroups.length,unverifiedRepeatGroups:unverifiedRepeatGroups.length,slowSyncCalls:slow.length,slowAsyncCalls:slowAsync.length,failedCalls:failedCalls.length},failedCalls:failedCalls.slice(-30),duplicateGroups,loads:loadGroups,renders:renderGroups,asyncSlow:asyncMeasured.filter(x=>x.asyncDurationMs>=250).sort((a,b)=>b.asyncDurationMs-a.asyncDurationMs).slice(0,30),slow:calls.filter(x=>x.syncDurationMs>=80).slice(0,30),unsafePreAuthCalls:unsafePreAuth.slice(0,30),sessionRestoreCalls:restoringLoads.slice(0,30),blockedCalls:blockedCutCalls.slice(0,30),rawCalls:normalizedRaw}
}
function fileStamp(){return new Date().toISOString().replace(/[:.]/g,'-')}
function download(report){
 if(window.hlgbUnifiedDiagnostics9982)return window.hlgbUnifiedDiagnostics9982.click();
 try{
  const r=report||analyze(),payload={exportedAt:new Date().toISOString(),source:'HLGB Auditor Boot/Cargas',report:r};
  const blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='hlgb-boot-cargas-'+sid(r?.timeline?.session||'sessao')+'-'+fileStamp()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true;
 }catch(e){console.warn('[HLGB] não foi possível baixar relatório de boot/cargas',e);return false}
}
function render(){
 const report=analyze(),host=document.getElementById('hlgbAuditorResult');if(!host)return report;
 document.getElementById('hlgbBootAnalysis9381')?.remove();
 const el=document.createElement('div');el.id='hlgbBootAnalysis9381';el.className='panel';el.style.cssText='border:1px solid #c9bfd0;background:#fbfcff;margin:10px 0';
 if(report.status==='unavailable'){el.innerHTML='<h3 style="margin-top:0">🚦 Boot / cargas / renders</h3><div class="sub">⚪ Não medido: '+esc(report.reason)+'</div>';host.prepend(el);return report}
 const icon=report.status==='fail'?'🔴':report.status==='warn'?'🟡':'✅';
 const loadRows=(report.loads||[]).slice(0,10).map(x=>'<div style="padding:6px 0;border-top:1px solid #eee"><b>'+esc(x.name)+'</b> · '+x.count+' chamada(s) · '+x.totalSyncMs+' ms sync<div class="sub">pré-login inseguro: '+x.unsafePreAuth+' · restauração autenticada: '+x.restoring+' · app oculto: '+x.hidden+' · pico: '+x.maxSyncMs+' ms</div><div class="sub">origens reais: '+esc((x.callers||[]).join(' | ')||'não identificada')+'</div></div>').join('');
 const duplicateRows=(report.duplicateGroups||[]).slice(0,10).map(x=>'<div style="padding:6px 0;border-top:1px solid #eee"><b>'+esc(x.name)+'</b> · '+x.count+' chamada(s) pós-login pelo mesmo chamador · '+x.observedOverlapPairs+' sobreposição(ões) observada(s) · '+x.unknownDurationCalls+' sem duração confirmada<div class="sub">origem real: '+esc(x.caller)+' · pico: '+x.maxSyncMs+' ms</div></div>').join('');
 const renderRows=(report.renders||[]).slice(0,10).map(x=>'<div style="padding:6px 0;border-top:1px solid #eee"><b>'+esc(x.name)+'</b> · '+x.count+' chamada(s) · executadas ocultas: '+x.hidden+' · bloqueadas: '+x.blocked+' · '+x.totalSyncMs+' ms sync<div class="sub">origem: '+esc(x.callers[0]||'não identificada')+'</div></div>').join('');
 const failureRows=(report.failedCalls||[]).map(x=>'<div style="padding:6px 0;border-top:1px solid #eee"><b>'+esc(x.name)+'</b> · '+esc(x.outcome)+' · '+esc(x.failureKind)+'<div class="sub">origem: '+esc(x.caller||'não identificada')+'</div></div>').join('');
 const phases=report.loaderPhases,ms=v=>v===null?'não medido':Math.round(v).toLocaleString('pt-BR')+' ms';
 const phaseText=phases?'<h4>Tempo do carregador (não inclui login comercial)</h4><div class="sub">Consulta da versão: '+ms(phases.revisionLookupMs)+' · Arquivo principal: '+ms(phases.baseFetchMs)+' · Preparação: '+ms(phases.patchMs)+' · Scripts e documento: '+ms(phases.scriptsAndDocumentMs)+' · Total: '+ms(phases.totalMs)+'</div>'+phases.baseRequests.map(x=>'<div class="sub">Tentativa '+x.attempt+': '+ms(x.durationMs)+'</div>').join(''):'';
 const protectedText=(report.summary.blockedPreAuthLoads||report.summary.blockedPreAuthCutSync)?'<div class="sub" style="margin-top:6px">🛡️ Bloqueadas com segurança: '+report.summary.blockedPreAuthLoads+' carga(s) · '+report.summary.blockedPreAuthCutSync+' corte→produção.</div>':'';
 el.innerHTML='<h3 style="margin-top:0">'+icon+' Boot / cargas / renders</h3><div class="sub">v'+V+' · sessão '+esc(report.timeline.session)+'</div><div style="margin:8px 0"><b>Resumo:</b> '+report.summary.loads+' cargas · '+report.summary.renders+' renders · '+report.summary.preAuthLoads+' cargas inseguras · '+report.summary.sessionRestoreLoads+' cargas de restauração autenticada · '+report.summary.duplicateLoadGroups+' grupo(s) repetido(s) pós-login · '+report.summary.hiddenRenders+' renders ocultos executados</div>'+phaseText+protectedText+(report.reasons||[]).map(x=>'<div class="sub">• '+esc(x)+'</div>').join('')+(report.notes||[]).map(x=>'<div class="sub">ℹ️ '+esc(x)+'</div>').join('')+'<div style="margin:10px 0"><button id="hlgbBootDownload9381" class="secondary" type="button">⬇️ Baixar relatório completo</button></div>'+(duplicateRows?'<h4>Duplicidades pós-login pelo mesmo chamador</h4>'+duplicateRows:'')+ (failureRows?'<h4>Falhas de execução observadas</h4>'+failureRows:'')+'<h4>Cargas por origem</h4>'+loadRows+'<h4>Renderizações</h4>'+renderRows;
 el.querySelector('#hlgbBootDownload9381')?.addEventListener('click',()=>download(report));
 host.prepend(el);return report;
}
function decorate(){
 const actions=document.querySelector('.hlgb-auditor-actions');if(!actions)return false;
 let tools=document.getElementById('hlgbBootTools9381');if(!tools){tools=document.createElement('div');tools.id='hlgbBootTools9381';tools.style.cssText='margin-top:8px';actions.insertAdjacentElement('afterend',tools)}
 let b=document.getElementById('hlgbBootAnalysisBtn9381');if(!b){b=document.createElement('button');b.id='hlgbBootAnalysisBtn9381';b.type='button';b.className='secondary';b.textContent='🚦 Boot / cargas';b.onclick=()=>{window.hlgbAuditorBootAnalysis9381.last=render()};tools.appendChild(b)}
 tools.hidden=false;tools.removeAttribute('data-hlgb-auditor-hidden');b.hidden=false;b.removeAttribute('data-hlgb-auditor-hidden');return true;
}
function expose(){if(window.hlgbAuditorDeep9373)window.hlgbAuditorDeep9373.bootAnalysis=analyze;if(window.hlgbAuditorAuthority9374)window.hlgbAuditorAuthority9374.bootAnalysis=analyze;decorate()}
function loadCurrentShell(){
 if(window.HLGB_AUDITOR_SHELL_9382||document.querySelector('script[data-hlgb-auditor-shell="9382"]'))return;
 const s=document.createElement('script');s.src='./release-auditor-shell-v9382.js?fresh='+Date.now();s.async=false;s.dataset.hlgbAuditorShell='9382';s.onerror=()=>console.warn('[HLGB] shell do Auditor v93.82 não carregou');(document.head||document.documentElement).appendChild(s);
}
document.addEventListener?.('click',e=>{if(e.target?.closest?.('#hlgbAuditorNavBtn,#hlgbAuditorOpenBtn'))[100,300,800,1500].forEach(ms=>setTimeout(()=>{decorate();if(ms===800)render()},ms))},true);
window.HLGB_AUDITOR_BOOT_ANALYSIS_9381=V;window.hlgbAuditorBootAnalysis9381={version:V,analyze,render,decorate,download,last:null};
[0,300,900,1800,3500].forEach(ms=>setTimeout(expose,ms));
loadCurrentShell();
console.info('[HLGB] análise de boot/cargas/renders v'+V+' ativa · restauração separada de duplicidade pós-login por chamador real');
})();
