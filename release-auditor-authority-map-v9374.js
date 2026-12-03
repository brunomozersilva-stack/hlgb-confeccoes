/* HLGB Auditor v93.98 — mapa de versões e autoridades, somente leitura.
   Responsabilidade é mais importante que profundidade ou número de arquivos carregados. */
(function(){
'use strict';
if(window.HLGB_AUDITOR_AUTHORITY_9374)return;
const V='93.98',BUILD='HLGB-AUDITOR-AUTHORITY-93.98';
const sid=v=>String(v??'');
const esc=v=>sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const POINTERS=['__original','__hlgb955Original','__hlgb9306Original','__hlgb9320Original','__hlgbBase','__hlgbReliableOriginal','__hlgbWalOriginal','__wrapped','__base','original','wrapped','previous','__originalGradeLink','__hlgbRecordIntegrityOriginal'];
const FAMILIES=[
 {id:'hub',label:'Hub Financeiro',re:/release-(hub-|finance-)/i,functions:['renderHubFinance','changeHubFinanceWeek','toggleHubFinanceEntry','editHubFinanceEntry','hlgbHubSaveConfirmed']},
 {id:'production',label:'Produção / Baixa',re:/release-(production-|separation-)/i,functions:['hlgbWriteoffSelected9385','hlgbWriteoffSelected9384','hlgbWriteoffSelected9378','applySeparationProgress938','markSeparation','syncFinalizedCutsToProduction']},
 {id:'sync',label:'Sincronização / WAL',re:/release-(save-|wal-|sync-|runtime-recovery|payroll-(month-wal|snapshot-watch|reliable-save-guard|wal-race))/i,functions:['hlgbRecordSaveWithRetry','hlgb955ReliableSave','cloudRequest','flush955']},
 {id:'projection',label:'Projeção',re:/release-projection-/i,functions:['renderProjection']},
 {id:'payroll',label:'RH / Folha',re:/release-payroll-/i,functions:['renderPayrollProvisions']},
 {id:'assistant',label:'Assistente',re:/release-assistant-/i,functions:['hlgbAssistantAsk']},
 {id:'auditor',label:'Auditor',re:/release-auditor-/i,functions:['openHlgbAuditor','hlgbAuditorRunFull','hlgbAuditorRunVisualSweep']}
];
const RESPONSIBILITIES=[
 {id:'hub-save',family:'hub',label:'Confirmação de salvamento do Hub',fn:'hlgbHubSaveConfirmed',files:['release-save-actions-v9322.js','release-hub-delivery-v9324.js'],authority:'release-hub-delivery-v9324.js',authorityFile:'release-hub-delivery-v9324.js',runtimeKey:'HLGB_HUB_SAVE_AUTHORITY',runtimeValue:'93.24',supersedes:['release-save-actions-v9322.js']},
 {id:'writeoff',family:'production',label:'Baixa operacional',fn:'hlgbWriteoffSelected9385',files:['release-production-operations-v9378-preview.js','release-production-operations-v9380-preview-patch.js','release-production-operations-v9386-finalize.js','release-production-writeoff-integrity-v9391.js'],authority:'release-production-writeoff-integrity-v9391.js',authorityFile:'release-production-writeoff-integrity-v9391.js',runtimeKey:'HLGB_OPERATIONAL_WRITEOFF_AUTHORITY',runtimeValue:'93.91',supersedes:['release-production-operations-v9378-preview.js','release-production-operations-v9380-preview-patch.js','release-production-operations-v9386-finalize.js']},
 {id:'record-transport',family:'sync',label:'Transporte base de nuvem',fn:'cloudRequest',files:['release-save-transport-v9320.js'],authority:'release-save-transport-v9320.js',authorityFile:'release-save-transport-v9320.js',runtimeFunctions:['cloudRequest'],runtimeMarker:'__hlgb9320',supersedes:[]},
 {id:'production-save-guard',family:'sync',label:'Proteção de Produção no save',fn:'hlgbRecordSaveWithRetry',files:['release-sync-guard-v9306.js'],authority:'release-sync-guard-v9306.js',authorityFile:'release-sync-guard-v9306.js',runtimeKey:'HLGB_SYNC_GUARD_9306',runtimeValue:'93.06',runtimeFunctions:['hlgbRecordSaveWithRetry','hlgb955ReliableSave'],runtimeMarker:'__hlgb9306',supersedes:[]},
 {id:'payroll-save',family:'sync',label:'No-op técnico da folha mensal',fn:'hlgbRecordSaveWithRetry',files:['release-payroll-month-wal-v9334.js','release-payroll-snapshot-watch-v9354.js','release-payroll-reliable-save-guard-v9344.js','release-payroll-wal-race-v9346.js'],authority:'release-payroll-wal-race-v9346.js',authorityFile:'release-payroll-wal-race-v9346.js',runtimeKey:'HLGB_PAYROLL_WAL_RACE_9346',runtimeValue:'94.51',legacyRuntimeValues:['93.56'],runtimeFunctions:['hlgbRecordSaveWithRetry','hlgb955ReliableSave'],runtimeMarker:'__hlgbPayrollWalRace9346',supersedes:['release-payroll-month-wal-v9334.js','release-payroll-snapshot-watch-v9354.js','release-payroll-reliable-save-guard-v9344.js']}
];
function fileName(src){try{return decodeURIComponent(new URL(src,location.href).pathname.split('/').pop()||'')}catch(e){return sid(src).split(/[/?#]/).pop()||''}}
function isAuditProbe(src){try{return new URL(src,location.href).searchParams.has('hlgb_audit_fresh')}catch(e){return /(?:[?&])hlgb_audit_fresh=/.test(sid(src))}}
function loadedScriptInventory(){
 const occurrences=[];
 try{document.querySelectorAll('script[src]').forEach((s,index)=>{const file=fileName(s.src);if(file)occurrences.push({file,source:'dom',index,src:s.src})})}catch(e){}
 try{performance.getEntriesByType('resource').forEach((e,index)=>{if(isAuditProbe(e.name))return;const file=fileName(e.name);if(/\.js$/i.test(file))occurrences.push({file,source:'resource',index,startTime:Number(e.startTime||0),duration:Number(e.duration||0),src:e.name})})}catch(e){}
 const byFile=new Map();for(const row of occurrences){const cur=byFile.get(row.file)||{file:row.file,dom:0,resource:0,total:0};cur[row.source]=(cur[row.source]||0)+1;cur.total++;byFile.set(row.file,cur)}
 const counts=[...byFile.values()].sort((a,b)=>b.total-a.total||a.file.localeCompare(b.file));
 return {occurrences,counts,duplicates:counts.filter(x=>x.dom>1||x.resource>1),uniqueFiles:counts.map(x=>x.file).sort()};
}
function loadedScripts(){return loadedScriptInventory().uniqueFiles}
function filenameVersionHint(name){let m=sid(name).match(/(?:^|[-_])v(\d{4})(?:\D|$)/i);if(m){const n=m[1];return n.slice(0,2)+'.'+n.slice(2)}m=sid(name).match(/(?:^|[-_])v(\d+(?:\.\d+)?)/i);return m?m[1]:''}
function chain(fn){
 if(typeof fn!=='function')return {depth:0,cycle:false,truncated:false,nodes:[],edges:[]};
 const ids=new Map(),nodes=[],edges=[],queue=[{fn,depth:1}],expanded=new Set();let cycle=false,truncated=false,nextId=1,maxDepth=0;
 const idFor=f=>{if(!ids.has(f))ids.set(f,nextId++);return ids.get(f)};
 while(queue.length){const cur=queue.shift();if(typeof cur.fn!=='function')continue;const id=idFor(cur.fn);maxDepth=Math.max(maxDepth,cur.depth);if(expanded.has(cur.fn))continue;if(nodes.length>=96){truncated=true;break}expanded.add(cur.fn);const pointers=[];for(const p of POINTERS){let target=null;try{target=cur.fn[p]}catch(e){}if(typeof target!=='function')continue;const to=idFor(target);pointers.push(p);edges.push({from:id,to,via:p});if(!expanded.has(target)&&!queue.some(x=>x.fn===target))queue.push({fn:target,depth:cur.depth+1})}nodes.push({id,name:cur.fn.name||'anon',depth:cur.depth,markers:Object.keys(cur.fn).filter(k=>/^__hlgb/i.test(k)&&typeof cur.fn[k]!=='function').slice(0,24),pointers})}
 // Aliases may point to the same predecessor. Only a back edge on the active path is a cycle.
 const adjacency=new Map();for(const e of edges){if(!adjacency.has(e.from))adjacency.set(e.from,new Set());adjacency.get(e.from).add(e.to)}
 const visiting=new Set(),memo=new Map();function depthFrom(id){if(visiting.has(id)){cycle=true;return 0}if(memo.has(id))return memo.get(id);visiting.add(id);let d=1;for(const target of adjacency.get(id)||[])d=Math.max(d,1+depthFrom(target));visiting.delete(id);memo.set(id,d);return d}
 if(nodes.length)maxDepth=Math.max(maxDepth,depthFrom(nodes[0].id));
 return {depth:maxDepth,cycle,truncated,nodes,edges};
}
function fnInfo(name){const fn=window[name];return {name,exists:typeof fn==='function',chain:typeof fn==='function'?chain(fn):null}}
function runtimeVersionEvidence(){const rows=[];for(const k of Object.keys(window)){if(!/^HLGB_|^hlgb/i.test(k))continue;let v;try{v=window[k]}catch(e){continue}if(typeof v==='string'&&/\d{2}\.\d{1,3}|\d{4}/.test(v))rows.push({key:k,value:v,source:'runtime-marker'});else if(v&&typeof v==='object'&&typeof v.version==='string')rows.push({key:k,value:v.version,source:'runtime-object'})}return rows.slice(0,220)}
function responsibilityState(id,inventory){
 const r=RESPONSIBILITIES.find(x=>x.id===id);if(!r)return null;
 const present=r.files.filter(f=>inventory.uniqueFiles.includes(f)),authorityPresent=!r.authorityFile||present.includes(r.authorityFile);
 let runtimeObserved='',runtimeConfirmed=!r.runtimeKey,markerEvidence=[];if(r.runtimeKey){try{runtimeObserved=sid(window[r.runtimeKey]);runtimeConfirmed=[r.runtimeValue,...(r.legacyRuntimeValues||[])].includes(runtimeObserved)}catch(e){runtimeConfirmed=false}}
 if(r.runtimeMarker){const fns=(r.runtimeFunctions?.length?r.runtimeFunctions:[r.fn]).filter(Boolean);markerEvidence=fns.map(name=>{try{const c=chain(window[name]);return {name,count:c.nodes.filter(n=>n.markers.includes(r.runtimeMarker)).length,ownerCount:c.nodes.filter(n=>n.markers.includes('__hlgbPayrollGuardOwner9493')).length,cycle:c.cycle,truncated:c.truncated}}catch(e){return {name,count:0,ownerCount:0,cycle:false,truncated:true}}});runtimeConfirmed=runtimeConfirmed&&!!fns.length&&markerEvidence.every(e=>!e.cycle&&!e.truncated&&(r.id==='payroll-save'?e.count===1&&(runtimeObserved!=='94.51'||e.ownerCount===1):e.count>0))}
 const supersededPresent=(r.supersedes||[]).filter(f=>present.includes(f)),authorityConfirmed=!!r.authorityFile&&authorityPresent&&runtimeConfirmed;
 // Camadas delegadas podem continuar carregadas para outras responsabilidades. Só existe conflito se a autoridade final não estiver confirmada.
 const conflict=present.length>1&&!authorityConfirmed;
 return {...r,present,authorityPresent,runtimeObserved,markerEvidence,runtimeConfirmed,authorityConfirmed,supersededPresent,conflict,status:conflict?'warn':authorityConfirmed?'pass':present.length?'info':'unknown'};
}
function familyScan(f,inventory){
 const files=inventory.uniqueFiles.filter(x=>f.re.test(x)),occurrences=inventory.occurrences.filter(x=>f.re.test(x.file)),functions=f.functions.map(fnInfo),cycles=functions.filter(x=>x.chain?.cycle),deep=functions.filter(x=>(x.chain?.depth||0)>12),declared=RESPONSIBILITIES.filter(x=>x.family===f.id).map(x=>responsibilityState(x.id,inventory)),authorityConflicts=declared.filter(x=>x?.conflict);
 const status=cycles.length?'fail':authorityConflicts.length?'warn':'pass';
 return {id:f.id,label:f.label,status,files,occurrenceCount:occurrences.length,filenameVersionHints:[...new Set(files.map(filenameVersionHint).filter(Boolean))],functions,cycles:cycles.map(x=>x.name),deep:deep.map(x=>({name:x.name,depth:x.chain.depth})),responsibilities:declared};
}
function scan(){
 const inventory=loadedScriptInventory(),families=FAMILIES.map(f=>familyScan(f,inventory)),fail=families.filter(x=>x.status==='fail').length,warn=families.filter(x=>x.status==='warn').length;
 const consolidationPlan=RESPONSIBILITIES.map(r=>responsibilityState(r.id,inventory)).filter(Boolean).map(r=>({id:r.id,label:r.label,authority:r.authority,present:r.present,conflict:r.conflict,supersedes:r.supersedes,authorityConfirmed:r.authorityConfirmed,runtimeKey:r.runtimeKey||'',runtimeValue:r.runtimeValue||'',runtimeObserved:r.runtimeObserved||'',markerEvidence:r.markerEvidence||[],runtimeFunctions:r.runtimeFunctions||[],runtimeMarker:r.runtimeMarker||'',recommendation:r.conflict?'Autoridade final desta responsabilidade não foi confirmada; revisar instaladores.':r.authorityConfirmed&&r.supersededPresent.length?'Autoridade final confirmada; arquivos anteriores permanecem carregados apenas em responsabilidades delegadas.':r.authorityConfirmed?'Autoridade final confirmada.':r.present.length?'Responsabilidade observada, mas sem prova de autoridade final.':'Não medido nesta sessão.'}));
 return {kind:'hlgb_authority_map',version:V,build:BUILD,at:new Date().toISOString(),appVersion:sid(window.HLGB_RELEASE_VERSION||''),measurement:'runtime-current-session',scriptInventory:inventory,scriptsCount:inventory.uniqueFiles.length,scripts:inventory.uniqueFiles,families,runtimeVersions:runtimeVersionEvidence(),consolidationPlan,retirementPlan:[],summary:{fail,warn,pass:families.length-fail-warn,result:fail?'Falhou':warn?'Atenção':'Aprovado'}};
}
function fileStamp(){return new Date().toISOString().replace(/[:.]/g,'-')}
function download(report){try{const r=report||scan(),payload={exportedAt:new Date().toISOString(),source:'HLGB Auditor Arquitetura/Versões/Autoridades',report:r},blob=new Blob([JSON.stringify(payload,null,2)],{type:'application/json;charset=utf-8'}),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download='hlgb-arquitetura-autoridades-'+fileStamp()+'.json';document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);return true}catch(e){console.warn('[HLGB] não foi possível baixar relatório de arquitetura',e);return false}}
function panel(report){
 const old=document.getElementById('hlgbAuthorityMap9374');if(old)old.remove();const host=document.getElementById('hlgbAuditorResult');if(!host)return false;
 const el=document.createElement('div');el.id='hlgbAuthorityMap9374';el.className='panel';el.style.cssText='border:1px solid #c9bfd0;background:#fcf9ff;margin:10px 0';
 const rows=report.families.map(f=>{const icon=f.status==='fail'?'🔴':f.status==='warn'?'🟡':'✅',issues=[];if(f.cycles.length)issues.push('ciclo em '+f.cycles.join(', '));if(f.deep.length)issues.push('cadeia extensa (informativa): '+f.deep.map(x=>x.name+'('+x.depth+')').join(', '));for(const r of f.responsibilities.filter(x=>x?.conflict))issues.push(r.label+': '+r.present.join(' + '));return '<div style="padding:8px 0;border-top:1px solid #eee"><b>'+icon+' '+esc(f.label)+'</b><div class="sub">Arquivos únicos: '+f.files.length+' · ocorrências observadas: '+f.occurrenceCount+'</div>'+(issues.length?'<div class="sub"><b>Conflito comprovável:</b> '+esc(issues.join(' | '))+'</div>':'')+'</div>'}).join('');
 const resp=report.consolidationPlan.map(r=>'<div class="sub">'+(r.conflict?'🟡':'✅')+' '+esc(r.label)+': '+esc(r.authority)+(r.supersedes.length?' · delegadas '+esc(r.supersedes.join(', ')):'')+'</div>').join('');
 const dup=report.scriptInventory.duplicates.length?'<div class="sub"><b>Scripts com multiplicidade:</b> '+esc(report.scriptInventory.duplicates.map(x=>x.file+' [DOM '+x.dom+', recurso '+x.resource+']').join(' | '))+'</div>':'<div class="sub">Nenhuma multiplicidade de script observada nesta sessão.</div>';
 el.innerHTML='<h3 style="margin-top:0">🧭 Arquitetura / Versões / Autoridades</h3><div class="sub">Somente leitura · '+V+' · arquivos diferentes podem coexistir quando têm responsabilidades diferentes.</div><div style="margin:8px 0"><b>Resultado:</b> '+esc(report.summary.result)+' · '+report.summary.fail+' falha(s) · '+report.summary.warn+' atenção(ões)</div>'+dup+'<div style="margin:8px 0"><b>Autoridades por responsabilidade</b>'+resp+'</div><div style="margin:10px 0"><button id="hlgbAuthorityDownload9374" class="secondary" type="button">⬇️ Baixar relatório completo</button> <button id="hlgbAuthorityHygieneBtn9504" class="secondary" type="button">🧹 Higiene do código</button></div>'+rows;
 el.querySelector('#hlgbAuthorityDownload9374')?.addEventListener('click',()=>download(report));
 el.querySelector('#hlgbAuthorityHygieneBtn9504')?.addEventListener('click',()=>hygieneRun9503().catch(err=>console.error('[HLGB hygiene] analysis failed',err)));
 host.prepend(el);return true;
}

/* v95.03: revisão de código sem executar scripts novamente nem alterar dados.
   CacheStorage: limpeza manual EXCLUSIVAMENTE de recursos JS/CSS deste aplicativo. */
const HYGIENE_SOURCES_9503=[
 'release-record-integrity.js','release-sync-guard-v9306.js',
 'release-save-transport-v9320.js','release-wal-single-authority-v9339.js',
 'release-wal-confirmed-replay-v9333.js','release-payroll-month-wal-v9334.js',
 'release-payroll-wal-race-v9346.js','release-payroll-save-stability-v9296.js',
 'release-hub-primary-v9323.js','release-hub-delivery-v9324.js',
 'release-auditor-autocorrect-v9447.js','release-auditor-autocorrect-v9448.js'
];
async function hygieneSources9503(){
 const result=[];
 for(let i=0;i<HYGIENE_SOURCES_9503.length;i+=4){
  const group=HYGIENE_SOURCES_9503.slice(i,i+4);
  const rows=await Promise.all(group.map(async file=>{
   const controller=typeof AbortController==='function'?new AbortController():null;
   const timer=controller?setTimeout(()=>controller.abort(),7000):null;
   try{
    const response=await fetch('./'+file+'?hlgb_audit_fresh='+Date.now(),{
     cache:'no-store',credentials:'same-origin',...(controller?{signal:controller.signal}:{})
    });
    if(!response.ok)throw new Error('HTTP '+response.status);
    const source=await response.text();
    if(source.length>180000)throw new Error('Arquivo excedeu limite de leitura');
    return {file,source};
   }catch(error){return {file,error:sid(error?.message||error).slice(0,160)}}
   finally{if(timer!==null)clearTimeout(timer)}
  }));
  result.push(...rows);
 }
 return result;
}
function hygieneCodeFindings9503(rows){
 const assignments=new Map(),blocks=new Map();
 for(const row of rows){
  if(typeof row.source!=='string')continue;
  const ls=row.source.split('\n');
  ls.forEach((line,index)=>{
   const match=line.match(/^\s*window\.([A-Za-z_$][\w$]*)\s*=/);
   if(match){
    const name=match[1],list=assignments.get(name)||[];
    list.push({file:row.file,line:index+1});assignments.set(name,list);
   }
  });
  const normalized=ls.map(x=>x.trim().replace(/\s+/g,' '));
  for(let i=0;i+5<normalized.length;i++){
   const six=normalized.slice(i,i+6);
   if(six.some(x=>!x||/^(?:\/\/|\/\*|\*|\*\/)/.test(x)))continue;
   const key=six.join('\n');
   if(key.length<175||key.length>1800)continue;
   const hits=blocks.get(key)||[];
   hits.push({file:row.file,line:i+1});blocks.set(key,hits);
  }
 }
 const overlaps=[...assignments].filter(([,hits])=>new Set(hits.map(h=>h.file)).size>1)
  .map(([name,hits])=>({name,files:[...new Set(hits.map(h=>h.file))],locations:hits}))
  .sort((a,b)=>b.files.length-a.files.length||a.name.localeCompare(b.name)).slice(0,50);
 // Six-line scan windows may overlap in exactly the same code region.
 // Collapse adjacent windows across the SAME file pair to avoid inflated counts.
 const groups=new Map();
 for(const hits of blocks.values()){
  const files=[...new Set(hits.map(x=>x.file))].sort();if(files.length<2)continue;
  const locations=files.map(file=>hits.find(x=>x.file===file)).filter(Boolean);
  const signature=files.join('|'),list=groups.get(signature)||[],prev=list[list.length-1];
  const nearby=prev&&locations.every(hit=>{
   const before=prev.lastLocations.find(x=>x.file===hit.file);
   return before&&hit.line>=before.line&&hit.line-before.line<=5;
  });
  if(nearby){
   prev.lastLocations=locations;
   prev.approximateLines=Math.max(prev.approximateLines,6+Math.max(...locations.map((x,i)=>x.line-prev.locations[i].line)));
  }else list.push({locations,lastLocations:locations,approximateLines:6});
  groups.set(signature,list);
 }
 const identicalBlocks=[...groups.values()].flat().map(({locations,approximateLines})=>({locations,approximateLines})).slice(0,30);
 return {overlaps,identicalBlocks,checked:rows.filter(x=>x.source).length,errors:rows.filter(x=>x.error).map(x=>({file:x.file,error:x.error}))};
}
async function hygieneCacheCandidates9503(){
 const out=[],scope=new URL('./',location.href);
 if(typeof caches==='undefined'||typeof caches.keys!=='function')return {supported:false,entries:out,error:''};
 try{
  for(const name of await caches.keys()){
   const cache=await caches.open(name);
   for(const request of await cache.keys()){
    let url;try{url=new URL(request.url)}catch(e){continue}
    if(url.origin!==scope.origin||!url.pathname.startsWith(scope.pathname)||
       !/\.(?:js|css)$/i.test(url.pathname))continue;
    out.push({name,request,file:url.pathname.split('/').pop()});
   }
  }
  return {supported:true,entries:out,error:''};
 }catch(e){return {supported:true,entries:out,error:sid(e?.message||e)}}
}
async function hygieneCachePreview9503(){
 const result=await hygieneCacheCandidates9503();
 return {supported:result.supported,eligible:result.entries.length,
  files:result.entries.slice(0,30).map(x=>x.file),error:result.error,
  note:'Somente CacheStorage JS/CSS do HLGB; não inclui cache HTTP do Safari, WAL, IndexedDB, localStorage nem sessão.'};
}
let hygieneLast9503=null;
function hygieneEvidencePlan9505(report){
 const recommendations=[];
 const add=(priority,code,title,why)=>recommendations.push({priority,code,title,why,automatic:false});
 if(report.authorityConflicts?.length)add('high','authority-ownership','Revisar autoridades do salvamento','Há '+report.authorityConflicts.length+' responsabilidade(s) sem autoridade final comprovada. Não retirar camadas antes dos testes de ACK e gravação.');
 const save=(report.deepChains||[]).find(x=>x.fn==='hlgbRecordSaveWithRetry');
 if(save&&save.depth>=12)add('high','save-wrapper-depth','Reduzir camadas de salvamento com teste de regressão','Cadeia com '+save.depth+' funções; profundidade, sozinha, não prova gravações duplicadas.');
 if(report.boot?.hiddenRenders>0)add('medium','boot-hidden-renders','Evitar renderizações antes de a tela estar visível',report.boot.hiddenRenders+' renderizações ocultas observadas. Investigar a origem antes de retirar chamadas.');
 if(report.code?.identicalBlocks?.length)add('medium','duplicate-source-blocks','Consolidar trechos de código repetidos após testes',report.code.identicalBlocks.length+' região(ões) de código compartilhado entre arquivos, sem prova de execução duplicada.');
 if(report.scriptDuplicateExecutions?.length)add('high','duplicate-script-elements','Investigar scripts duplicados no DOM',report.scriptDuplicateExecutions.length+' arquivo(s) com múltiplos elementos <script> nesta sessão.');
 if(report.code?.errors?.length)add('medium','unscanned-sources','Repetir análise de arquivos indisponíveis',report.code.errors.length+' fonte(s) não puderam ser inspecionadas.');
 if(report.cache?.supported&&report.cache.eligible===0)add('info','no-cache-clean-needed','Não é necessária limpeza de CacheStorage','Nenhum JS/CSS elegível foi encontrado. Isso não mede o cache HTTP do Safari.');
 return recommendations.sort((a,b)=>({high:0,medium:1,info:2}[a.priority]-{high:0,medium:1,info:2}[b.priority]));
}
function hygieneBootEvidence9505(){
 try{
  const b=window.hlgbAuditorBootAnalysis9381?.analyze?.();
  const summary=b?.summary;
  if(!summary||typeof summary!=='object')return null;
  return {hiddenRenders:Number(summary.hiddenRenders)||0,duplicateLoadGroups:Number(summary.duplicateLoadGroups)||0,
   slowSyncCalls:Number(summary.slowSyncCalls)||0,slowAsyncCalls:Number(summary.slowAsyncCalls)||0,failedCalls:Number(summary.failedCalls)||0,preInstrumentationGapMs:Number(b?.timeline?.coverage?.preInstrumentationGapMs)||0};
 }catch(e){return null}
}
function hygieneRender9503(report){
 const host=document.getElementById('hlgbAuditorResult');if(!host)return false;
 document.getElementById('hlgbHygienePanel9503')?.remove();
 const panel=document.createElement('div');panel.id='hlgbHygienePanel9503';panel.className='panel';
 panel.style.cssText='margin:10px 0;border:1px solid #c9bfd0;padding:12px';
 const dup=report.scriptDuplicateExecutions.length;
 const overlap=report.code.overlaps.slice(0,12).map(x=>'<div class="sub">⚠️ '+esc(x.name)+' · '+esc(x.files.join(' / '))+'</div>').join('');
 const deep=report.deepChains.slice(0,12).map(x=>'<div class="sub">'+esc(x.fn)+' · '+x.depth+' camadas ('+esc(x.family)+')</div>').join('');
 const repeated=report.code.identicalBlocks.slice(0,8).map(x=>'<div class="sub">🔁 '+esc(x.locations.map(a=>a.file+':'+a.line).join(' / '))+' ('+Number(x.approximateLines||6)+' linhas aproximadas)</div>').join('');
 const plan=(report.reviewPriorities||[]).map(x=>'<div class="sub"><b>'+esc(x.priority==='high'?'Prioridade alta':x.priority==='medium'?'Acompanhar':'Informação')+': '+esc(x.title)+'</b> — '+esc(x.why)+'</div>').join('');
 panel.innerHTML='<h3 style="margin-top:0">🧹 Higiene do código · v95.05</h3>'+
  '<div class="sub">Diagnóstico somente leitura. Camadas e sobrescritas podem ser intencionais; nenhum código é removido automaticamente.</div>'+
  (plan?'<div style="margin:10px 0"><b>Plano de revisão com evidências (sem correção automática):</b>'+plan+'</div>':'')+
  '<p><b>Scripts executados em duplicidade:</b> '+dup+' · <b>Funções atribuídas por arquivos diferentes:</b> '+report.code.overlaps.length+
  ' · <b>Blocos idênticos entre arquivos:</b> '+report.code.identicalBlocks.length+
  ' · <b>Fontes analisadas:</b> '+report.code.checked+'/'+HYGIENE_SOURCES_9503.length+'</p>'+
  (dup?'<div class="sub"><b>Scripts repetidos:</b> '+esc(report.scriptDuplicateExecutions.map(x=>x.file).join(', '))+'</div>':'')+
  (overlap?'<b>Possíveis funções sobrepostas (revisão humana):</b>'+overlap:'')+
  (deep?'<b>Encadeamento de funções / wrappers:</b>'+deep:'')+
  (repeated?'<b>Trechos idênticos entre arquivos (revisar antes de consolidar):</b>'+repeated:'')+
  (report.code.errors.length?'<div class="sub">Arquivos não verificados: '+esc(report.code.errors.map(x=>x.file).join(', '))+'</div>':'')+
  '<p><b>CacheStorage do HLGB:</b> '+(report.cache.supported?report.cache.eligible+' recurso(s) JS/CSS elegíveis':'indisponível')+
  (report.cache.error?' · '+esc(report.cache.error):'')+'</p>'+
  '<div class="sub">A limpeza de cache é manual e nunca remove dados de empresa. Não é limpeza geral de cache do navegador.</div>'+
  '<button type="button" class="secondary" id="hlgbHygieneCacheClean9503">🧹 Limpar somente cache JS/CSS</button> '+
  '<button type="button" class="secondary" id="hlgbHygieneDownload9503">⬇️ Baixar diagnóstico</button>'+
  '<div class="sub" id="hlgbHygieneStatus9503" role="status"></div>';
 host.prepend(panel);
 panel.querySelector('#hlgbHygieneCacheClean9503')?.addEventListener('click',async()=>{
  const status=panel.querySelector('#hlgbHygieneStatus9503');
  const preview=await hygieneCachePreview9503();
  if(preview.error){status.textContent='Não foi possível concluir a inspeção: '+preview.error;return}
  if(!preview.eligible){status.textContent='Nenhum recurso JS/CSS em CacheStorage para limpar. Dados preservados.';return}
  if(!window.confirm('Excluir '+preview.eligible+' cópia(s) de arquivos JS/CSS do CacheStorage deste HLGB? WAL, dados locais e sessão não serão tocados.'))return;
  const result=await hygieneCacheCandidates9503();
  if(result.error){status.textContent='Leitura incompleta; nada excluído: '+result.error;return}
  let removed=0,failed=0;
  for(const item of result.entries){
   try{const cache=await caches.open(item.name);if(await cache.delete(item.request))removed++;else failed++}
   catch(e){failed++}
  }
  status.textContent=removed+' recurso(s) de CacheStorage removido(s). '+failed+' falha(s). Não limpa cache HTTP nem dados locais. Não atualize uma aba com WAL pendente.';
 });
 panel.querySelector('#hlgbHygieneDownload9503')?.addEventListener('click',()=>{
  if(window.hlgbUnifiedDiagnostics9982)return window.hlgbUnifiedDiagnostics9982.click();
  const json=JSON.stringify(report,null,2),blob=new Blob([json],{type:'application/json;charset=utf-8'});
  const url=URL.createObjectURL(blob),a=document.createElement('a');
  a.href=url;a.download='HLGB-HIGIENE-CODIGO-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';
  document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),1000);
 });
 return true;
}
async function hygieneRun9503(options={}){
 const authority=scan(),sourceRows=await hygieneSources9503(),code=hygieneCodeFindings9503(sourceRows);
 const m=window.hlgbAuditorScriptMultiplicity9438?.snapshot?.();
 const duplicates=m?.executionDuplicates||authority.scriptInventory.counts.filter(x=>x.dom>1);
 const deep=[];
 for(const f of authority.families||[])for(const item of f.functions||[])
  if(item.chain?.depth>8||item.chain?.cycle)deep.push({family:f.label,fn:item.name,depth:item.chain.depth,cycle:item.chain.cycle});
 const report={kind:'hlgb_code_hygiene',version:'95.05',at:new Date().toISOString(),
  readOnly:true,code,scriptDuplicateExecutions:duplicates.map(x=>({file:x.file,dom:x.dom,resource:x.resource})),
  deepChains:deep,authorityConflicts:(authority.consolidationPlan||[]).filter(x=>x.conflict).map(x=>({id:x.id,present:x.present,runtimeExpected:x.runtimeValue,runtimeObserved:x.runtimeObserved,markerEvidence:x.markerEvidence})),
  boot:hygieneBootEvidence9505(),cache:await hygieneCachePreview9503()};
 report.reviewPriorities=hygieneEvidencePlan9505(report);
 hygieneLast9503=report;if(options.render!==false)hygieneRender9503(report);return report;
}

window.hlgbAuditorAuthorityScan9374=function(){const r=scan();panel(r);window.hlgbAuditorAuthority9374.last=r;return r};
function decorate(){
 const host=document.getElementById('hlgbAuditorResult');
 if(!host||!host.parentElement)return false;
 const parent=host.parentElement;
 // v95.04: the official Auditor deliberately hides every extra toolbar action
 // to keep a single 'Auditar e corrigir' button. Maintenance must live outside
 // .hlgb-auditor-actions, or the official Auditor can hide the extra control again.
 let launcher=parent.querySelector('#hlgbHygieneLauncher9504');
 if(!launcher){
  launcher=document.createElement('div');
  launcher.id='hlgbHygieneLauncher9504';
  launcher.className='panel';
  launcher.style.cssText='margin:8px 0;padding:8px 12px;border:1px solid #d7c9d0';
  const btn=document.createElement('button');
  btn.id='hlgbHygieneLauncherBtn9504';btn.type='button';btn.className='secondary';
  btn.textContent='🧹 Higiene do código';
  launcher.appendChild(btn);
  const note=document.createElement('span');note.className='sub';
  note.textContent=' Verificar códigos repetidos e cache de arquivos (sem apagar dados).';
  launcher.appendChild(note);
  parent.insertBefore(launcher,host);
 }
 const btn=launcher.querySelector('#hlgbHygieneLauncherBtn9504');
 if(btn){
  btn.onclick=()=>hygieneRun9503().catch(err=>{
   console.error('[HLGB hygiene] analysis failed',err);
   const target=document.getElementById('hlgbAuditorResult');
   if(target){const p=document.createElement('p');p.textContent='Falha ao abrir Higiene do código: '+sid(err?.message||err);target.prepend(p)}
  });
  btn.hidden=false;btn.removeAttribute('aria-hidden');
  btn.style.setProperty('display','inline-block','important');
  btn.style.setProperty('visibility','visible','important');
  btn.style.setProperty('opacity','1','important');
  btn.style.setProperty('pointer-events','auto','important');
 }
 return true;
}
document.addEventListener?.('click',e=>{if(e.target?.closest?.('#hlgbAuditorNavBtn,#hlgbAuditorOpenBtn'))[80,250,700,1500].forEach(ms=>setTimeout(decorate,ms))},true);
window.HLGB_AUDITOR_AUTHORITY_9374=BUILD;
window.hlgbAuditorAuthority9374={version:V,build:BUILD,scan,panel,decorate,download,last:null,chain,loadedScripts,loadedScriptInventory,filenameVersionHint,RESPONSIBILITIES,FAMILIES,responsibilityState,hygiene:hygieneRun9503,hygieneCachePreview:hygieneCachePreview9503,hygieneCodeFindings:hygieneCodeFindings9503,hygieneEvidencePlan:hygieneEvidencePlan9505};
if(window.hlgbAuditorDeep9373)window.hlgbAuditorDeep9373.authorityScan=scan;
setTimeout(decorate,500);
console.info('[HLGB] Auditor mapa de autoridades v'+V+' ativo');
})();
