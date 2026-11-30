/* HLGB — Modo Auditor/Testador interno
   Auditoria de leitura: estrutura, visual atual, funções, sincronização e integridade.
   Não cria pedidos, não altera produção e não executa ações operacionais. */
(function(){
'use strict';

const AUDIT_MODULE='systemAuditRuns';
const VERSION='2026.10.03-internal-auditor-v5';
const PENDING_KEY='hlgb_records_pending_v91';
const WAL_KEY='hlgb_durable_wal_v1';
let auditRunsCache=[];
const runtimeErrors=[];
const MAX_RUNTIME_ERRORS=80;
function keepRuntimeError(type,message,stack='',context={}){
  const row={at:new Date().toISOString(),type:String(type||'error'),message:String(message||'').slice(0,1200),stack:String(stack||'').slice(0,2500),...context};
  runtimeErrors.push(row);if(runtimeErrors.length>MAX_RUNTIME_ERRORS)runtimeErrors.splice(0,runtimeErrors.length-MAX_RUNTIME_ERRORS);
}
if(typeof window.addEventListener==='function'){
 window.addEventListener('error',e=>{try{
  const target=e?.target,resource=target&&target!==window&&target.tagName;
  const raw=resource?(target.currentSrc||target.src||target.href||''):(e?.filename||'');
  let source='';try{const u=new URL(raw,location.href);source=u.origin+u.pathname}catch(_){}
  keepRuntimeError(resource?'resource-error':'error',resource?'Falha ao carregar recurso '+target.tagName:(e?.message||e?.error?.message||'Erro JavaScript sem detalhe'),e?.error?.stack||'',{source,line:+e?.lineno||0,column:+e?.colno||0,resourceTag:resource?target.tagName:'',appVersion:String(window.HLGB_RELEASE_VERSION||''),page:document.querySelector('.page.active')?.id||''});
 }catch(_){ }},true);
 window.addEventListener('unhandledrejection',e=>{try{keepRuntimeError('unhandledrejection',e?.reason?.message||String(e?.reason||'Promise rejeitada'),e?.reason?.stack||'')}catch(_){ }},true);
}
const REQUIRED_PAGES=['dashboard','pedidos','corte','producao','projecao','faltas','hubFinanceiro','config','printer3dHome9400','printer3dProducts9400','printer3dSales9400','printer3dCatalog9400'];
const REQUIRED_FUNCTIONS=[
  'renderOrders','renderProjection','renderHubFinance','renderPayrollProvisions',
  'abateMissingPiece','toggleHubFinanceEntry','editOrder','hlgbRecordSaveWithRetry'
];
const sid=v=>String(v??'');
const q=v=>Math.max(0,Number(v)||0);
const now=()=>new Date().toISOString();
const escSafe=v=>typeof esc==='function'?esc(v):String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const norm=v=>String(v??'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
const clone=v=>{try{return JSON.parse(JSON.stringify(v))}catch(e){return v}};
function redactDiagnostic(value,key=''){
  const k=String(key||'').toLowerCase();
  if(/^(access_token|refresh_token|token|password|senha|secret|service_role|apikey|api_key|authorization|jwt|session)$/.test(k))return '[REMOVIDO]';
  if(typeof value==='string'){
    let out=value;
    out=out.replace(/Bearer\s+[A-Za-z0-9._~-]+/gi,'Bearer [REMOVIDO]');
    out=out.replace(/eyJ[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}\.[a-zA-Z0-9_-]{12,}/g,'[TOKEN REMOVIDO]');
    return out;
  }
  if(Array.isArray(value))return value.map(v=>redactDiagnostic(v,''));
  if(value&&typeof value==='object'){
    const o={};
    for(const [kk,v] of Object.entries(value)){
      if(String(kk).toLowerCase()==='email')continue;
      o[kk]=redactDiagnostic(v,kk);
    }
    return o;
  }
  return value;
}
function arr(n){try{return Array.isArray(db?.[n])?db[n]:[]}catch(e){return []}}
function userLabel(){
  try{const u=typeof currentUser==='function'?currentUser():null;return String(u?.name||u?.login||cloudUser?.email||'Usuário')}catch(e){return 'Usuário'}
}
function browserLabel(){
  const ua=String(navigator?.userAgent||'');
  if(/Safari/i.test(ua)&&!/Chrome|Chromium|CriOS/i.test(ua))return 'Safari';
  if(/Chrome|Chromium|CriOS/i.test(ua))return 'Chrome';
  if(/Firefox/i.test(ua))return 'Firefox';
  return ua.slice(0,120)||'Navegador não identificado';
}
function appVersion(){
  try{return String(window.HLGB_RELEASE_VERSION||document.querySelector('#appShell .logo small')?.textContent||'').replace(/^v/i,'')||'desconhecida'}catch(e){return 'desconhecida'}
}
function id(){return 'audit-'+Date.now()+'-'+Math.floor(Math.random()*900000+100000)}
function detachTechnicalModule(){
  try{
    if(typeof HLGB_RECORD_MODULES!=='undefined'&&Array.isArray(HLGB_RECORD_MODULES)){
      let i;while((i=HLGB_RECORD_MODULES.indexOf(AUDIT_MODULE))>=0)HLGB_RECORD_MODULES.splice(i,1);
    }
    if(typeof HLGB_RECORD_WRITE_AREA!=='undefined')delete HLGB_RECORD_WRITE_AREA[AUDIT_MODULE];
    if(typeof hlgbRecordSnapshots!=='undefined')delete hlgbRecordSnapshots[AUDIT_MODULE];
    if(typeof hlgbRecordLastSeen!=='undefined')delete hlgbRecordLastSeen[AUDIT_MODULE];
    if(typeof db!=='undefined'&&Object.prototype.hasOwnProperty.call(db,AUDIT_MODULE)){
      delete db[AUDIT_MODULE];
      try{localSaveOnly?.()}catch(e){}
    }
  }catch(e){console.warn('[HLGB Auditor] separação do módulo técnico',e)}
}
async function cleanupTechnicalPending(){
  try{
    const raw=localStorage.getItem(PENDING_KEY);
    if(raw){
      const p=JSON.parse(raw);
      if(p?.modules&&Object.prototype.hasOwnProperty.call(p.modules,AUDIT_MODULE)){
        delete p.modules[AUDIT_MODULE];
        if(Object.keys(p.modules).length)localStorage.setItem(PENDING_KEY,JSON.stringify(p));
        else localStorage.removeItem(PENDING_KEY);
      }
    }
  }catch(e){console.warn('[HLGB Auditor] limpeza da fila normalizada',e)}
  try{
    const raw=localStorage.getItem(WAL_KEY);
    if(raw){
      const w=JSON.parse(raw),entries=w?.entries||{};
      let changed=false;
      for(const [k,e] of Object.entries(entries)){
        if(e?.module===AUDIT_MODULE||String(k).startsWith(AUDIT_MODULE+'|')){delete entries[k];changed=true}
      }
      if(changed){w.entries=entries;localStorage.setItem(WAL_KEY,JSON.stringify(w))}
    }
  }catch(e){console.warn('[HLGB Auditor] limpeza do WAL técnico',e)}
  try{
    if(typeof indexedDB!=='undefined'){
      await new Promise(resolve=>{
        let req;
        try{req=indexedDB.open('hlgb_durable_wal')}catch(e){resolve();return}
        req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(e){};resolve()};
        req.onerror=()=>resolve();
        req.onsuccess=()=>{
          const d=req.result;
          try{
            if(!d.objectStoreNames.contains('entries')){d.close();resolve();return}
            const tx=d.transaction('entries','readwrite'),store=tx.objectStore('entries'),cur=store.openCursor();
            cur.onsuccess=()=>{
              const c=cur.result;if(!c)return;
              const v=c.value;if(v?.module===AUDIT_MODULE||String(v?.key||c.key).startsWith(AUDIT_MODULE+'|'))c.delete();
              c.continue();
            };
            tx.oncomplete=()=>{d.close();resolve()};
            tx.onerror=()=>{d.close();resolve()};
            tx.onabort=()=>{d.close();resolve()};
          }catch(e){try{d.close()}catch(_){ }resolve()}
        };
      });
    }
  }catch(e){console.warn('[HLGB Auditor] limpeza IndexedDB técnica',e)}
}
function readJsonStorage(key){
  try{
    const raw=localStorage.getItem(key);
    if(!raw)return null;
    return JSON.parse(raw);
  }catch(e){return {__readError:String(e?.message||e)}}
}
function normalizedPendingDiagnostic(){
  const src=readJsonStorage(PENDING_KEY);
  if(!src)return {present:false,count:0,modules:{}};
  const modules={};let count=0;
  for(const [module,ops] of Object.entries(src?.modules||{})){
    if(module===AUDIT_MODULE)continue;
    const list=Array.isArray(ops)?ops:[];
    modules[module]=list.map(op=>redactDiagnostic(clone(op)));
    count+=list.length;
  }
  return {present:true,at:src?.at||null,count,modules};
}
function localWalDiagnostic(){
  const src=readJsonStorage(WAL_KEY);
  const entries=[];
  for(const [key,e] of Object.entries(src?.entries||{})){
    if(e?.module===AUDIT_MODULE||String(key).startsWith(AUDIT_MODULE+'|'))continue;
    entries.push(redactDiagnostic({...clone(e),__storageKey:key}));
  }
  return {present:!!src,count:entries.length,entries};
}
async function indexedDbWalDiagnostic(){
  if(typeof indexedDB==='undefined')return {available:false,count:0,entries:[]};
  return await new Promise(resolve=>{
    let req,settled=false;
    const done=v=>{if(settled)return;settled=true;resolve(v)};
    try{req=indexedDB.open('hlgb_durable_wal')}catch(e){done({available:false,count:0,entries:[],error:String(e?.message||e)});return}
    req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(e){};done({available:true,count:0,entries:[],note:'Banco ainda não existente neste navegador.'})};
    req.onerror=()=>done({available:false,count:0,entries:[],error:String(req.error?.message||'Falha ao abrir IndexedDB')});
    req.onsuccess=()=>{
      const d=req.result;
      try{
        if(!d.objectStoreNames.contains('entries')){d.close();done({available:true,count:0,entries:[]});return}
        const tx=d.transaction('entries','readonly'),store=tx.objectStore('entries'),entries=[],cur=store.openCursor();
        cur.onsuccess=()=>{
          const c=cur.result;
          if(!c)return;
          const v=c.value||{};
          if(v?.module!==AUDIT_MODULE&&!String(v?.key||c.key).startsWith(AUDIT_MODULE+'|'))entries.push(redactDiagnostic({...clone(v),__storageKey:String(c.key)}));
          c.continue();
        };
        tx.oncomplete=()=>{d.close();done({available:true,count:entries.length,entries})};
        tx.onerror=()=>{const err=String(tx.error?.message||'Falha ao ler IndexedDB');d.close();done({available:true,count:entries.length,entries,error:err})};
        tx.onabort=()=>{d.close();done({available:true,count:entries.length,entries,error:'Leitura abortada'})};
      }catch(e){try{d.close()}catch(_){ }done({available:true,count:0,entries:[],error:String(e?.message||e)})}
    };
  });
}
async function buildSyncDiagnostic(){
  const normalized=normalizedPendingDiagnostic(),localWal=localWalDiagnostic(),indexedWal=await indexedDbWalDiagnostic();
  const modules={};
  const add=(source,list)=>{
    (list||[]).forEach(e=>{
      const m=String(e?.module||e?.__module||'desconhecido');
      const id=sid(e?.id??e?.entity_id??e?.entityId??e?.__hlgbId??'');
      if(!modules[m])modules[m]={normalized:0,walLocalStorage:0,walIndexedDb:0,ids:[]};
      modules[m][source]++;
      if(id&&!modules[m].ids.includes(id))modules[m].ids.push(id);
    });
  };
  for(const [m,ops] of Object.entries(normalized.modules||{})){
    if(!modules[m])modules[m]={normalized:0,walLocalStorage:0,walIndexedDb:0,ids:[]};
    modules[m].normalized+=(ops||[]).length;
    (ops||[]).forEach(e=>{const id=sid(e?.id??e?.entity_id??e?.entityId??'');if(id&&!modules[m].ids.includes(id))modules[m].ids.push(id)});
  }
  add('walLocalStorage',localWal.entries);
  add('walIndexedDb',indexedWal.entries);
  return redactDiagnostic({
    kind:'hlgb_sync_diagnostic',
    diagnosticVersion:'2026.09.30-sync-export-v1',
    generatedAt:now(),
    appVersion:appVersion(),
    browser:browserLabel(),
    activePage:document.querySelector('.page.active')?.id||'',
    readOnly:true,
    credentialsIncluded:false,
    summary:{
      normalizedPending:normalized.count,
      walLocalStorage:localWal.count,
      walIndexedDb:indexedWal.count
    },
    modules,
    normalizedPending:normalized,
    durableWalLocalStorage:localWal,
    durableWalIndexedDb:indexedWal
  });
}
async function downloadSyncDiagnostic(){
  const data=await buildSyncDiagnostic();
  const text=JSON.stringify(data,null,2);
  const blob=new Blob([text],{type:'application/json;charset=utf-8'});
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);
  const stamp=new Date().toISOString().replace(/[:.]/g,'-');
  a.download='HLGB-DIAGNOSTICO-SINCRONIZACAO-'+stamp+'.json';
  document.body.appendChild(a);a.click();
  setTimeout(()=>{try{URL.revokeObjectURL(a.href)}catch(e){};a.remove()},1000);
  return data;
}
function stripFactionDerived(v){
  const x=clone(v);if(x&&typeof x==='object'&&!Array.isArray(x))delete x.description;return x;
}
function stripOrderDerived(v){
  const x=clone(v);
  if(x?.projectionItems&&typeof x.projectionItems==='object'){
    for(const item of Object.values(x.projectionItems)){
      if(item&&typeof item==='object'&&!Array.isArray(item))delete item.noteQueuedQty;
    }
  }
  return x;
}
async function classifiedDerivedPending(){
  const pending=readJsonStorage(PENDING_KEY),out=[];
  if(!pending?.modules)return out;
  const localWal=localWalDiagnostic(),idbWal=await indexedDbWalDiagnostic(),walKeys=new Set();
  for(const e of [...(localWal.entries||[]),...(idbWal.entries||[])]){
    const m=String(e?.module||''),id=sid(e?.id??e?.entity_id??e?.entityId??'');
    if(m&&id)walKeys.add(m+'|'+id);
  }
  for(const [module,ops] of Object.entries(pending.modules)){
    for(const op of (Array.isArray(ops)?ops:[])){
      const id=sid(op?.id);if(!id||walKeys.has(module+'|'+id))continue;
      const snap=hlgbRecordSnapshots?.[module]?.get?.(id);
      if(!snap||snap.deleted_at||!snap.data||!op?.data)continue;
      if(stableJson(op.data)===stableJson(snap.data)){
        out.push({module,id,reason:'Já é idêntico ao snapshot da nuvem.'});continue;
      }
      if(module==='factions'&&stableJson(stripFactionDerived(op.data))===stableJson(stripFactionDerived(snap.data))){
        let canonical='';
        try{canonical=String(window.hlgbFactionCanonicalDescription?.(op.data)||'')}catch(e){}
        if(canonical&&String(op.data.description||'')===canonical){
          out.push({module,id,reason:'Somente descrição derivada do modelo difere do snapshot.'});
        }
        continue;
      }
      if(module==='orders'&&stableJson(stripOrderDerived(op.data))===stableJson(stripOrderDerived(snap.data))){
        out.push({module,id,reason:'Somente noteQueuedQty derivado difere do snapshot.'});
      }
    }
  }
  return out;
}
async function cleanClassifiedDerivedPending(){
  const classified=await classifiedDerivedPending();
  if(!classified.length)return {removed:0,items:[],remaining:normalizedPendingDiagnostic().count};
  const keys=new Set(classified.map(x=>x.module+'|'+x.id));
  const pending=readJsonStorage(PENDING_KEY);
  if(!pending?.modules)return {removed:0,items:[],remaining:0};
  let removed=0;
  for(const [module,ops] of Object.entries(pending.modules)){
    if(!Array.isArray(ops))continue;
    const keep=[];
    for(const op of ops){
      const id=sid(op?.id),key=module+'|'+id;
      if(!keys.has(key)){keep.push(op);continue}
      const snap=hlgbRecordSnapshots?.[module]?.get?.(id);
      if(!snap||snap.deleted_at||!snap.data){keep.push(op);continue}
      removed++;
      const list=Array.isArray(db?.[module])?db[module]:null;
      if(list){
        const ix=list.findIndex(x=>sid(x?.id??x?.__hlgbId)===id);
        if(ix>=0)list[ix]=clone(snap.data);
      }
    }
    if(keep.length)pending.modules[module]=keep;else delete pending.modules[module];
  }
  if(Object.keys(pending.modules).length)localStorage.setItem(PENDING_KEY,JSON.stringify(pending));
  else localStorage.removeItem(PENDING_KEY);
  try{localSaveOnly?.()}catch(e){}
  try{if(typeof update955==='function')update955()}catch(e){}
  return {removed,items:classified,remaining:normalizedPendingDiagnostic().count};
}

async function loadRuns(){
  detachTechnicalModule();
  await cleanupTechnicalPending();
  if(typeof cloudRequest!=='function'||!cloudAccessToken)return false;
  try{
    const rows=await cloudRequest('hlgb_records?select=module,entity_id,data,deleted_at,revision,updated_at,updated_by&module=eq.'+encodeURIComponent(AUDIT_MODULE)+'&entity_id=not.like.learnv9573-*&order=updated_at.desc&limit=100',{method:'GET'});
    if(!Array.isArray(rows))return false;
    auditRunsCache=rows.filter(r=>!r.deleted_at&&!sid(r.entity_id).startsWith('learnv9573-')).map(r=>clone(r.data)).filter(Boolean);
    return true;
  }catch(e){console.warn('[HLGB Auditor] carga',e);return false}
}
function stableJson(v){
  const walk=x=>{
    if(Array.isArray(x))return x.map(walk);
    if(x&&typeof x==='object'){
      const o={};Object.keys(x).sort().forEach(k=>o[k]=walk(x[k]));return o;
    }
    return x;
  };
  try{return JSON.stringify(walk(v))}catch(e){return JSON.stringify(v)}
}
async function exactAuditRow(id){
  if(typeof cloudRequest!=='function')return null;
  const rows=await cloudRequest('hlgb_records?select=module,entity_id,data,deleted_at,revision,updated_at,updated_by&module=eq.'+encodeURIComponent(AUDIT_MODULE)+'&entity_id=eq.'+encodeURIComponent(sid(id))+'&limit=1',{method:'GET'});
  return Array.isArray(rows)?(rows[0]||null):null;
}
function applySavedRun(out,row){
  const saved=clone(out?.data||row),i=auditRunsCache.findIndex(x=>sid(x?.id)===sid(saved.id));
  if(i>=0)auditRunsCache[i]=saved;else auditRunsCache.unshift(saved);
  auditRunsCache=auditRunsCache.slice(0,100);
  return saved;
}
async function saveRun(row){
  detachTechnicalModule();
  await cleanupTechnicalPending();
  if(typeof cloudRequest!=='function')throw new Error('A conexão com a nuvem não está disponível.');
  if(typeof cloudEnsureFreshSession==='function'){
    const ok=await cloudEnsureFreshSession(false);
    if(ok===false)throw new Error('Sessão da nuvem indisponível.');
  }
  let out=await cloudRequest('rpc/hlgb_save_record',{
    method:'POST',
    headers:{Prefer:'return=representation'},
    body:JSON.stringify({
      p_module:AUDIT_MODULE,
      p_entity_id:sid(row.id),
      p_data:clone(row),
      p_expected_revision:0,
      p_deleted:false
    })
  });
  if(Array.isArray(out))out=out[0];
  if(out?.applied===false){
    const remote=out?.data?out:await exactAuditRow(row.id);
    if(remote&&!remote.deleted_at&&stableJson(remote.data)===stableJson(row)){
      out={...remote,applied:true,hlgbAuditIdempotent:true};
    }else throw new Error('Conflito ao salvar o histórico técnico da auditoria.');
  }
  if(!out?.applied)throw new Error('O Supabase não confirmou a auditoria.');
  return applySavedRun(out,row);
}
function check(code,category,status,title,detail='',severity='info',meta={}){
  return {code,category,status,title,detail,severity,...meta};
}
function statusFor(ok,warn=false){return ok?'pass':warn?'warn':'fail'}
function functionExists(name){
  try{return typeof window?.[name]==='function'||typeof globalThis?.[name]==='function'}catch(e){return false}
}
function auditFunctions(){
  return REQUIRED_FUNCTIONS.map(name=>{
    const ok=functionExists(name);
    return check('fn:'+name,'Funções essenciais',statusFor(ok),ok?'Função disponível: '+name:'Função ausente: '+name,ok?'':'A interface pode abrir, mas a ação correspondente pode falhar.','error',{functionName:name});
  });
}
function auditModules(){
  const checks=[];
  checks.push(check('module:diagnostics','Módulos',statusFor(!!window.hlgbDiagnosticsCenter),'Central de Erros e Melhorias',window.hlgbDiagnosticsCenter?'Carregada':'Não carregada','error'));
  return checks;
}
function auditDomStructure(){
  const checks=[];
  const shell=document.getElementById('appShell'),nav=document.getElementById('nav');
  checks.push(check('dom:shell','Estrutura',statusFor(!!shell),'Estrutura principal do sistema',shell?'Encontrada':'#appShell não encontrado','error'));
  checks.push(check('dom:nav','Estrutura',statusFor(!!nav),'Menu principal',nav?'Encontrado':'#nav não encontrado','error'));
  REQUIRED_PAGES.forEach(pid=>{
    const el=document.getElementById(pid);
    checks.push(check('page:'+pid,'Telas',statusFor(!!el),pid,el?'Tela presente no DOM':'Tela ausente no DOM','error',{page:pid}));
  });
  // v95.16: uma tela existente nao significa acesso pelo menu. O Auditor deve falhar se a Impressora 3D desaparecer.
  const nav3d=document.getElementById('printer3dNav9400');
  const required3dNav=['p3HomeNav9400','p3ProductsNav9400','p3SalesNav9400','p3CatalogNav9400'];
  const missing3dNav=required3dNav.filter(x=>!nav3d?.querySelector('#'+x));
  checks.push(check('nav:printer3d','Navegação',statusFor(!!nav3d&&!missing3dNav.length),'Menu Impressora 3D',nav3d&&!missing3dNav.length?'Grupo e quatro atalhos 3D presentes':'Menu 3D ausente ou incompleto: '+(!nav3d?'grupo printer3dNav9400; ':'')+missing3dNav.join(', '),'error'));
  checks.push(check('guard:printer3d-nav','Navegação',statusFor(typeof window.hlgbPrinter3dNavGuard9516?.verify==='function'),'Reparo seguro do menu 3D',typeof window.hlgbPrinter3dNavGuard9516?.verify==='function'?'Monitor de navegação carregado':'Monitor 3D v95.16 ausente; não é possível reparar o menu automaticamente','error'));
  checks.push(check('module:printer3d','Módulos',statusFor(typeof window.hlgbBusinessExpansion9400?.install==='function'),'Módulo Impressora 3D',typeof window.hlgbBusinessExpansion9400?.install==='function'?'Instalador 3D disponível':'Script release-business-expansion-v9400.js não carregou','error'));
  // v95.17: tela presente não comprova dados 3D presentes. Checar leitura remota e preços.
  const c3d=window.hlgbPrinter3dCloud9517?.status?.()||null;
  const c3dStatus=c3d?.status==='pass'?'pass':c3d?.status==='fail'?'fail':'warn';
  const c3dCloud=c3d?.remoteCounts||{},c3dLocal=c3d?.localCounts||{};
  const c3dDetail=c3d?'Produtos '+(c3dCloud.printer3dProducts?.cloud??'?')+' nuvem / '+(c3dLocal.printer3dProducts??'?')+' tela; vendas '+(c3dCloud.printer3dSales?.cloud??'?')+' nuvem / '+(c3dLocal.printer3dSales??'?')+' tela; configurações '+(c3dCloud.printer3dSettings?.cloud??'?')+' nuvem / '+(c3dLocal.printer3dSettings??'?')+' tela; filamento R$ '+(c3d.filamentPriceKg??'?')+'/kg. '+(c3d.lastError||''):'Recuperação 3D v95.17 não carregada; produtos e custos não foram conferidos.';
  checks.push(check('data:printer3d-cloud','Integridade dos dados',c3dStatus,'Produtos e preço de filamento 3D na nuvem',c3dDetail,c3dStatus==='pass'?'info':'error',{cloudVerified:!!c3d?.verified,remoteCounts:c3dCloud,localCounts:c3dLocal,settingsMismatch:!!c3d?.settingsMismatch}));
  const entryPath=String(typeof location!=='undefined'?(location.pathname||''):(window.location?.pathname||''));
  const canonical=entryPath.toLowerCase().endsWith('/app-stable3.html');
  checks.push(check('route:canonical-entry','Navegação',canonical?'pass':'fail','Entrada canônica atualizada',canonical?'Roteador atualizado':'Entrada não canônica ('+entryPath+'): abra ./abrir.html','error'));
  const ids=[...document.querySelectorAll('[id]')].map(x=>x.id).filter(Boolean),counts={};
  ids.forEach(x=>counts[x]=(counts[x]||0)+1);
  const dup=Object.entries(counts).filter(([,n])=>n>1).map(([x,n])=>x+' ('+n+'x)');
  checks.push(check('dom:duplicate-ids','Estrutura',dup.length?'warn':'pass','IDs duplicados no DOM',dup.length?dup.slice(0,20).join(', '):'Nenhum ID duplicado encontrado.',dup.length?'warn':'info'));
  return checks;
}
function isVisible(el){
  try{
    if(!el)return false;
    const st=window.getComputedStyle?getComputedStyle(el):null;
    if(st&&(st.display==='none'||st.visibility==='hidden'||Number(st.opacity)===0))return false;
    const r=el.getBoundingClientRect?.();
    return !!r&&r.width>0&&r.height>0;
  }catch(e){return false}
}
function auditVisualCurrent(){
  const checks=[],active=document.querySelector('.page.active'),vw=Number(window.innerWidth||document.documentElement?.clientWidth||0),vh=Number(window.innerHeight||document.documentElement?.clientHeight||0);
  checks.push(check('visual:active-page','Visual',statusFor(!!active),'Tela ativa',active?'#'+active.id:'Nenhuma .page.active encontrada','error',{page:active?.id||''}));
  if(!active)return checks;
  const docW=Number(document.documentElement?.scrollWidth||0);
  const overflow=vw>0&&docW>vw+12;
  checks.push(check('visual:horizontal-overflow','Visual',overflow?'warn':'pass','Rolagem horizontal geral',overflow?'Documento '+docW+'px para viewport '+vw+'px.':'Sem overflow horizontal geral detectado.',overflow?'warn':'info',{page:active.id}));
  const panels=[...active.querySelectorAll('.panel')].filter(isVisible);
  const clipped=[];
  panels.forEach((el,i)=>{
    try{
      const r=el.getBoundingClientRect();
      if(vw&&r.right>vw+16)clipped.push('painel '+(i+1)+' ultrapassa '+Math.round(r.right-vw)+'px à direita');
      if(r.left<-16)clipped.push('painel '+(i+1)+' ultrapassa '+Math.round(Math.abs(r.left))+'px à esquerda');
    }catch(e){}
  });
  checks.push(check('visual:clipped-panels','Visual',clipped.length?'warn':'pass','Painéis fora da largura visível',clipped.length?clipped.slice(0,10).join('; '):'Nenhum painel visível ultrapassando a viewport.',clipped.length?'warn':'info',{page:active.id}));
  const visibleControls=[...active.querySelectorAll('button,input,select,textarea')].filter(isVisible);
  const tiny=visibleControls.filter(el=>{
    try{const r=el.getBoundingClientRect();return r.width<22||r.height<20}catch(e){return false}
  });
  checks.push(check('visual:tiny-controls','Visual',tiny.length?'warn':'pass','Controles muito pequenos',tiny.length?tiny.slice(0,10).map(x=>x.id||x.textContent?.trim()?.slice(0,30)||x.tagName).join(', '):'Nenhum controle visível abaixo do limite mínimo estrutural.',tiny.length?'warn':'info',{page:active.id}));
  const modal=[...document.querySelectorAll('.modal,.modalbox')].find(isVisible);
  if(modal){
    const r=modal.getBoundingClientRect?.(),bad=r&&vw&&vh&&(r.right>vw+12||r.bottom>vh+12||r.left<-12||r.top<-12);
    checks.push(check('visual:modal-fit','Visual',bad?'warn':'pass','Modal dentro da tela',bad?'Modal ultrapassa a área visível.':'Modal atual cabe na viewport.',bad?'warn':'info',{page:active.id}));
  }
  return checks;
}

function visualTargetPages(){
  return [...document.querySelectorAll('#appShell .page')].filter(el=>el?.id&&el.id!=='loginScreen').map(el=>el.id);
}
function visualNodeKey9249(root,node,index){
  if(node?.id)return 'id:'+node.id;
  const name=node?.getAttribute?.('name');if(name)return 'name:'+name;
  const parts=[];let n=node,guard=0;
  while(n&&n!==root&&guard++<8){
    const p=n.parentElement;if(!p)break;
    const pos=[...p.children].indexOf(n);
    parts.push(n.tagName.toLowerCase()+':'+pos);n=p;
  }
  return 'path:'+parts.reverse().join('/')+'#'+index;
}
function visualMetricsForPage(el){
  const vw=Number(window.innerWidth||document.documentElement?.clientWidth||0),vh=Number(window.innerHeight||document.documentElement?.clientHeight||0);
  const rect=el.getBoundingClientRect();
  const controls=[...el.querySelectorAll('button,input,select,textarea,a')].filter(isVisible);
  const panels=[...el.querySelectorAll('.panel,.card,table,[role="dialog"]')].filter(isVisible);
  const clipped=[];
  for(const node of [...controls,...panels]){
    try{
      const r=node.getBoundingClientRect();
      if(r.right>vw+16||r.left<-16)clipped.push(node.id||node.textContent?.trim()?.slice(0,40)||node.tagName);
    }catch(_){}
  }
  const candidates=[...el.querySelectorAll('h1,h2,.panel,.card,table,button,input,select,textarea')].filter(isVisible).slice(0,60);
  const anchors=candidates.map((node,i)=>{
    const r=node.getBoundingClientRect();
    return {k:visualNodeKey9249(el,node,i),label:node.id||node.getAttribute('name')||node.textContent?.trim()?.slice(0,32)||node.tagName,x:Math.round(r.x*10)/10,y:Math.round(r.y*10)/10,w:Math.round(r.width*10)/10,h:Math.round(r.height*10)/10};
  });
  return {
    width:Math.round(rect.width),height:Math.round(rect.height),
    scrollWidth:Math.round(el.scrollWidth||0),scrollHeight:Math.round(el.scrollHeight||0),
    viewport:{width:vw,height:vh},controls:controls.length,panels:panels.length,
    clipped:[...new Set(clipped)].slice(0,20),anchors
  };
}
function compareAnchorShift(a,b){
  const bm=new Map((b?.anchors||[]).map(x=>[x.k,x])),moved=[];
  for(const x of (a?.anchors||[])){
    const y=bm.get(x.k);if(!y)continue;
    const dx=Math.abs(x.x-y.x),dy=Math.abs(x.y-y.y),dw=Math.abs(x.w-y.w),dh=Math.abs(x.h-y.h);
    if(dx>2||dy>2||dw>2||dh>2)moved.push({element:x.label||x.k,key:x.k,dx:+dx.toFixed(1),dy:+dy.toFixed(1),dw:+dw.toFixed(1),dh:+dh.toFixed(1)});
  }
  return moved;
}

let hlgbVisualSweepCancel9249=false;
function visualSweepOverlay9249(show){
 let el=document.getElementById('hlgbVisualSweepOverlay9249');
 if(show){
   if(!el){el=document.createElement('div');el.id='hlgbVisualSweepOverlay9249';document.body.appendChild(el)}
   el.style.cssText='position:fixed;inset:0;z-index:2147483000;background:rgba(255,255,255,.98);display:flex;align-items:center;justify-content:center;text-align:center;padding:24px;color:#222';
   el.innerHTML='<div style="width:min(640px,94vw)"><div style="font-size:40px">🧪</div><h2 style="margin:8px 0">Testando as telas do HLGB</h2><div id="hlgbVisualSweepPct9249" style="font-size:38px;font-weight:900">0%</div><div style="height:18px;background:#eadde4;border-radius:999px;overflow:hidden;margin:12px 0"><div id="hlgbVisualSweepBar9249" style="height:100%;width:0%;background:#6f3f59;transition:width .15s ease"></div></div><div id="hlgbVisualSweepPage9249" style="font-weight:800;font-size:16px">Preparando…</div><div id="hlgbVisualSweepCount9249" style="margin-top:5px">0 de 0 telas · faltam 0</div><div id="hlgbVisualSweepPhase9249" class="sub" style="margin-top:6px">Iniciando teste</div><div id="hlgbVisualSweepTime9249" class="sub" style="margin-top:5px">Tempo: 0s</div><button type="button" id="hlgbVisualSweepCancelBtn9249" class="secondary" style="margin-top:14px;min-width:170px">Cancelar teste</button><p class="sub" style="margin-top:12px">O teste agora é leve e não observa todas as alterações internas da página. Se uma tela falhar, ela é registrada e a varredura continua.</p></div>';
   hlgbVisualSweepCancel9249=false;
   const b=document.getElementById('hlgbVisualSweepCancelBtn9249');if(b)b.onclick=()=>{hlgbVisualSweepCancel9249=true;b.disabled=true;b.textContent='Cancelando…'};
 }else if(el)el.style.display='none';
}
let visualSweepStarted9249=0,visualSweepTimer9249=null;
function visualSweepProgress9249(done,total,pid='',phase=''){
 const pct=total?Math.max(0,Math.min(100,Math.round(done/total*100))):0,remaining=Math.max(0,total-done);
 const p=document.getElementById('hlgbVisualSweepPct9249'),bar=document.getElementById('hlgbVisualSweepBar9249'),page=document.getElementById('hlgbVisualSweepPage9249'),count=document.getElementById('hlgbVisualSweepCount9249'),ph=document.getElementById('hlgbVisualSweepPhase9249'),tm=document.getElementById('hlgbVisualSweepTime9249');
 if(p)p.textContent=pct+'%';if(bar)bar.style.width=pct+'%';if(page)page.textContent=pid?('Tela: '+pid):'Preparando…';if(count)count.textContent=done+' de '+total+' telas · faltam '+remaining;if(ph)ph.textContent=phase||'Testando…';
 if(tm&&visualSweepStarted9249)tm.textContent='Tempo: '+Math.max(0,Math.round((Date.now()-visualSweepStarted9249)/1000))+'s';
}
function visualDelay9249(ms){return new Promise(r=>setTimeout(r,ms))}
async function auditVisualSweep(){
  const prior=document.querySelector('#appShell .page.active'),priorId=prior?.id||'',priorScroll={x:window.scrollX||0,y:window.scrollY||0},priorFocus=document.activeElement;
  const pages=visualTargetPages(),results=[],started=Date.now();
  visualSweepStarted9249=started;
  try{
    visualSweepOverlay9249(true);
    visualSweepProgress9249(0,pages.length,'','Iniciando varredura…');
    clearInterval(visualSweepTimer9249);visualSweepTimer9249=setInterval(()=>visualSweepProgress9249(results.length,pages.length,pages[results.length]||'','Teste em andamento…'),1000);
    for(let index=0;index<pages.length;index++){
      if(hlgbVisualSweepCancel9249)break;
      const pid=pages[index],el=document.getElementById(pid),pageStarted=Date.now();
      if(!el){results.push({page:pid,status:'warn',testError:'Tela não encontrada.',maxShiftPx:0,layoutShiftElements:[],horizontalOverflow:false,clipped:[],metrics:{}});visualSweepProgress9249(index+1,pages.length,pid,'Tela não encontrada; seguindo…');await visualDelay9249(40);continue}
      try{
        visualSweepProgress9249(index,pages.length,pid,'Abrindo tela…');
        document.querySelectorAll('#appShell .page').forEach(x=>x.classList.remove('active'));el.classList.add('active');
        try{window.scrollTo(0,0)}catch(_){}
        await visualDelay9249(160);
        if(hlgbVisualSweepCancel9249)break;
        visualSweepProgress9249(index,pages.length,pid,'Medindo estabilidade 1/3');
        const s1=visualMetricsForPage(el);
        await visualDelay9249(220);
        visualSweepProgress9249(index,pages.length,pid,'Medindo estabilidade 2/3');
        const s2=visualMetricsForPage(el);
        await visualDelay9249(220);
        visualSweepProgress9249(index,pages.length,pid,'Medindo estabilidade 3/3');
        const s3=visualMetricsForPage(el);
        const shift=[...compareAnchorShift(s1,s2),...compareAnchorShift(s2,s3)],maxShift=shift.reduce((m,x)=>Math.max(m,x.dx,x.dy,x.dw,x.dh),0),overflow=s3.viewport.width>0&&s3.scrollWidth>s3.viewport.width+16;
        results.push({page:pid,status:maxShift>8||overflow||s3.clipped.length?'warn':'pass',maxShiftPx:+maxShift.toFixed(1),layoutShiftElements:shift.slice(0,15),mutationsAfterSettle:0,initialMutations:0,horizontalOverflow:overflow,clipped:s3.clipped,durationMs:Date.now()-pageStarted,metrics:{width:s3.width,height:s3.height,scrollWidth:s3.scrollWidth,scrollHeight:s3.scrollHeight,controls:s3.controls,panels:s3.panels}});
      }catch(e){
        console.warn('[HLGB Auditor] falha na tela '+pid,e);
        results.push({page:pid,status:'warn',testError:String(e?.message||e),maxShiftPx:0,layoutShiftElements:[],mutationsAfterSettle:0,initialMutations:0,horizontalOverflow:false,clipped:[],durationMs:Date.now()-pageStarted,metrics:{}});
      }
      visualSweepProgress9249(index+1,pages.length,pid,'Concluída; seguindo…');
      await visualDelay9249(60);
    }
    visualSweepProgress9249(results.length,pages.length,'',hlgbVisualSweepCancel9249?'Teste cancelado pelo usuário.':'Finalizando diagnóstico…');
  }finally{
    clearInterval(visualSweepTimer9249);visualSweepTimer9249=null;
    await visualDelay9249(120);
    visualSweepOverlay9249(false);
    document.querySelectorAll('#appShell .page').forEach(x=>x.classList.remove('active'));
    if(priorId&&document.getElementById(priorId))document.getElementById(priorId).classList.add('active');
    try{window.scrollTo(priorScroll.x,priorScroll.y)}catch(_){}
    try{if(priorFocus&&document.contains(priorFocus)&&typeof priorFocus.focus==='function')priorFocus.focus({preventScroll:true})}catch(_){}
  }
  const checks=results.map(r=>check('visual-sweep:'+r.page,'Varredura visual',r.status,r.page,
    (r.testError?'Teste encontrou erro e continuou: '+r.testError+'. ':'')+
    (r.maxShiftPx>3?'Movimento detectado: '+r.maxShiftPx+'px. ':'')+
    (r.horizontalOverflow?'Overflow horizontal. ':'')+
    ((r.clipped||[]).length?'Elementos fora da largura: '+r.clipped.slice(0,5).join(', ')+'. ':'')+
    ((!r.testError&&!r.maxShiftPx&&!r.horizontalOverflow&&!(r.clipped||[]).length)?'Tela estável no teste interno.':''),
    r.status==='warn'?'warn':'info',{page:r.page,visualSweep:r}));
  if(hlgbVisualSweepCancel9249)checks.push(check('visual-sweep:cancelled','Varredura visual','warn','Teste cancelado','O teste foi interrompido pelo usuário e o sistema foi restaurado.','warn'));
  return {pages:results,checks,durationMs:Date.now()-started,cancelled:hlgbVisualSweepCancel9249,runtimeErrors:clone(runtimeErrors.slice(-30))};
}
async function runVisualSweep(save=true){
  const startedAt=now(),sweep=await auditVisualSweep();
  const baseChecks=[...auditFunctions(),...auditModules(),...auditDomStructure(),...auditSync(),...auditDataIntegrity(),...auditRuntimeErrors(),...sweep.checks];
  const recentRuntime=sweep.runtimeErrors||[];
  if(recentRuntime.length){
    baseChecks.push(check('runtime:captured','Erros JavaScript','warn','Erros JavaScript capturados nesta sessão',recentRuntime.slice(-10).map(x=>x.type+': '+x.message).join(' | '),'warn',{runtimeErrors:recentRuntime}));
  }else baseChecks.push(check('runtime:captured','Erros JavaScript','pass','Erros JavaScript capturados nesta sessão','Nenhum erro global capturado pelo Auditor.','info'));
  const row={id:id(),kind:'system_audit_visual_sweep',auditorVersion:VERSION,mode:'visual-sweep',readOnly:true,startedAt,completedAt:now(),appVersion:appVersion(),browser:browserLabel(),user:userLabel(),viewport:{width:Number(window.innerWidth||0),height:Number(window.innerHeight||0),devicePixelRatio:Number(window.devicePixelRatio||1)},activePage:document.querySelector('.page.active')?.id||'',summary:summarize(baseChecks),checks:baseChecks,visualSweep:sweep.pages,visualSweepDurationMs:sweep.durationMs,runtimeErrors:recentRuntime};
  await enrichWalAudit9506(row);
  if(save){try{return await saveRun(row)}catch(e){row.saveError=String(e?.message||e);return row}}
  return row;
}
async function downloadVisualDiagnostic(){
  const row=await runVisualSweep(true),sync=await buildSyncDiagnostic();
  const data=redactDiagnostic({kind:'hlgb_full_visual_diagnostic',diagnosticVersion:'2026.10.02-visual-v1',generatedAt:now(),appVersion:appVersion(),browser:browserLabel(),readOnly:true,credentialsIncluded:false,audit:row,sync});
  const blob=new Blob([JSON.stringify(data,null,2)],{type:'application/json;charset=utf-8'}),a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download='HLGB-DIAGNOSTICO-VISUAL-'+new Date().toISOString().replace(/[:.]/g,'-')+'.json';document.body.appendChild(a);a.click();setTimeout(()=>{try{URL.revokeObjectURL(a.href)}catch(_){ }a.remove()},1000);
  return data;
}

function auditSync(){
  const checks=[];
  const authenticated=!!(typeof cloudAccessToken!=='undefined'&&cloudAccessToken);
  checks.push(check('sync:authenticated','Sincronização',statusFor(authenticated),'Sessão autenticada',authenticated?'Sessão presente.':'Sem sessão autenticada detectada.','error'));
  const ready=!!(typeof hlgbRecordReady!=='undefined'&&hlgbRecordReady);
  checks.push(check('sync:records-ready','Sincronização',statusFor(ready,!ready&&authenticated),'Registros normalizados prontos',ready?'Prontos para sincronização.':'hlgbRecordReady não está ativo.',ready?'info':'warn'));
  const pending=(()=>{
    try{
      const p=typeof hlgbRecordPendingRead==='function'?hlgbRecordPendingRead():null;
      if(!p?.modules)return 0;
      return Object.entries(p.modules).reduce((n,[m,a])=>n+(m===AUDIT_MODULE?0:(Array.isArray(a)?a.length:0)),0);
    }catch(e){return 0}
  })();
  checks.push(check('sync:pending','Sincronização',pending?'warn':'pass','Pendências na fila normalizada',pending?pending+' registro(s) nesta fila. WAL durável verificado separadamente.':'Fila normalizada vazia; este resultado não verifica o WAL durável do IndexedDB.',pending?'warn':'info'));
  return checks;
}
function auditDataIntegrity(){
  const checks=[];
  try{
    const findings=window.hlgbDiagnosticsCenter?.scanSystem?.()||[];
    if(!findings.length)checks.push(check('data:scan','Integridade dos dados','pass','Varredura de integridade','Nenhuma inconsistência das regras atuais foi encontrada.','info'));
    else findings.forEach((f,i)=>checks.push(check('data:'+String(f.code||i),'Integridade dos dados',f.severity==='Crítica'||f.severity==='Alta'?'fail':'warn',f.title||'Inconsistência',f.description||'',f.severity==='Crítica'||f.severity==='Alta'?'error':'warn',{refs:f.refs||[]})));
  }catch(e){
    checks.push(check('data:scan-error','Integridade dos dados','fail','Falha ao executar varredura',String(e?.message||e),'error'));
  }
  const ended=arr('employees').filter(e=>e?.active===false&&e?.terminationDate);
  checks.push(check('data:terminated-employees','RH','pass','Funcionários desligados identificados',ended.length+' registro(s) com active=false e data de desligamento.','info'));
  return checks;
}
function auditRuntimeErrors(){
  const issues=arr('systemIssues');
  const api=window.hlgbDiagnosticsCenter;
  const byStatus=issues.filter(x=>String(x?.status||'').toLowerCase()!=='resolvido');
  const lastSession=Number(api?.sessionStartedAt9511)||Date.now();
  const now=Date.now(),cutoff=Math.max(lastSession-30000,now-15*60*1000);
  const isRecent=x=>{
   if(typeof api?.isIssueRecent9511==='function')return api.isIssueRecent9511(x);
   const seen=Date.parse(String(x?.lastSeenAt||x?.firstSeenAt||x?.createdAt||''));
   return Number.isFinite(seen)&&seen>=cutoff&&seen<=now+30000;
  };
  const recent=byStatus.filter(isRecent),historical=byStatus.length-recent.length;
  const high=recent.filter(x=>/^(alta|cr[ií]tica)$/i.test(String(x?.priority||'')));
  const detail=recent.length+' ocorrência(s) recente(s) nesta sessão (últimos 15 min); '+
   historical+' ocorrência(s) históricas ainda sem baixa; '+
   high.length+' recente(s) de prioridade alta/crítica. Histórico não significa falha atual.';
  return [
    check('issues:open','Erros registrados',recent.length?'warn':'pass',
     'Ocorrências recentes e histórico da Central',detail,recent.length?'warn':'info',
     {recentIssues:recent.length,historicalIssues:historical,recentHighPriority:high.length})
  ];
}
function summarize(checks){
  const fail=checks.filter(x=>x.status==='fail').length,warn=checks.filter(x=>x.status==='warn').length,pass=checks.filter(x=>x.status==='pass').length;
  return {total:checks.length,pass,warn,fail,result:fail?'Falhou':warn?'Atenção':'Aprovado'};
}
/* v95.06: Do not call the system clean when the durable IndexedDB queue
   still contains work. The normalized pending queue and the WAL are separate. */
async function enrichWalAudit9506(row){
 if(!row||!Array.isArray(row.checks))return row;
 let evidence;
 try{
  evidence=await Promise.race([
   indexedDbWalDiagnostic(),
   new Promise(resolve=>setTimeout(()=>resolve({available:false,count:0,error:'Tempo excedido ao conferir WAL IndexedDB (5 segundos)'}),5000))
  ]);
 }catch(e){evidence={available:false,count:0,error:String(e?.message||e)}}
 const count=Number.isSafeInteger(Number(evidence?.count))&&Number(evidence.count)>=0?Number(evidence.count):0;
 const error=String(evidence?.error||'');
 const verified=evidence?.available===true&&!error;
 const status=!verified||count>0?'warn':'pass';
 const detail=!verified
  ?'Não foi possível verificar a fila WAL do IndexedDB: '+(error||'armazenamento indisponível')+'. Não afirmar ausência de pendências.'
  :count?count+' operação(ões) no WAL durável IndexedDB; verificar provas remotas antes de remover qualquer operação.'
  :'WAL durável IndexedDB consultado: nenhuma operação pendente nesta sessão.';
 const rowCheck=check('sync:indexeddb-wal','Sincronização',status,'Pendências no WAL durável (IndexedDB)',detail,status==='warn'?'warn':'info');
 const old=row.checks.findIndex(c=>c?.code==='sync:indexeddb-wal');
 if(old>=0)row.checks.splice(old,1,rowCheck);else row.checks.push(rowCheck);
 row.walEvidence={version:'95.06',available:verified,count:verified?count:null,verified,readOnly:true,error:error||null};
 row.summary=summarize(row.checks);row.completedAt=now();
 return row;
}
function buildRun(mode='full'){
  const startedAt=now(),checks=[];
  checks.push(...auditFunctions(),...auditModules(),...auditDomStructure(),...auditSync(),...auditDataIntegrity(),...auditRuntimeErrors());
  if(mode==='full'||mode==='visual')checks.push(...auditVisualCurrent());
  const summary=summarize(checks);
  return {
    id:id(),kind:'system_audit',auditorVersion:VERSION,mode,readOnly:true,
    startedAt,completedAt:now(),appVersion:appVersion(),browser:browserLabel(),user:userLabel(),
    viewport:{width:Number(window.innerWidth||0),height:Number(window.innerHeight||0),devicePixelRatio:Number(window.devicePixelRatio||1)},
    activePage:document.querySelector('.page.active')?.id||'',
    summary,checks
  };
}
async function run(mode='full',save=true){
  const row=buildRun(mode);
  await enrichWalAudit9506(row);
  if(save){
    try{return await saveRun(row)}
    catch(e){
      row.saveError=String(e?.message||e);
      console.error('[HLGB Auditor] auditoria executada, mas não salva',e);
      return row;
    }
  }
  return row;
}
function latest(){
  return auditRunsCache.slice().sort((a,b)=>String(b?.completedAt||b?.startedAt||'').localeCompare(String(a?.completedAt||a?.startedAt||'')))[0]||null;
}
// Compare only explicit, comparable checks. A missing check is never a fix.
function compareAuditRegression9789(current,history){
  const empty=reason=>({state:reason,rows:[],counts:null,canRepair:false});
  const time=x=>typeof x==='string'&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
  const valid=r=>r?.kind==='system_audit'&&r.readOnly===true&&typeof r.id!=='undefined'&&time(r.completedAt)!==null&&typeof r.auditorVersion==='string'&&r.auditorVersion.length>0&&typeof r.appVersion==='string'&&r.appVersion.length>0&&typeof r.user==='string'&&r.user.length>0&&typeof r.browser==='string'&&r.browser.length>0&&typeof r.mode==='string'&&typeof r.activePage==='string'&&Number.isFinite(r.viewport?.width)&&Number.isFinite(r.viewport?.height)&&Number.isFinite(r.viewport?.devicePixelRatio)&&Array.isArray(r.checks)&&r.checks.length<=5000;
  if(!valid(current)||!Array.isArray(history)||history.length>100)return empty('invalid-current');
  const scope=r=>JSON.stringify([r.auditorVersion,r.user,r.browser,r.mode,r.activePage,r.viewport.width,r.viewport.height,r.viewport.devicePixelRatio]);
  const eligible=history.filter(r=>valid(r)&&String(r.id)!==String(current.id)&&time(r.completedAt)<time(current.completedAt)&&scope(r)===scope(current)).sort((a,b)=>time(b.completedAt)-time(a.completedAt));
  const prior=eligible[0];if(!prior)return empty('no-comparable-baseline');
  if(eligible.filter(r=>time(r.completedAt)===time(prior.completedAt)).length!==1||eligible.filter(r=>String(r.id)===String(prior.id)).length!==1)return empty('ambiguous-baseline');
  const index=r=>{const m=new Map();for(const c of r.checks){
   if(typeof c?.code!=='string'||!/^[A-Za-z0-9_:.\/-]{1,160}$/.test(c.code)||typeof c.category!=='string'||c.category.length>100)continue;
   // Page-scoped checks must refer to the same page. Repeated identities are ambiguous.
   const k=JSON.stringify([c.code,c.category,typeof c.page==='string'?c.page:'']);m.set(k,m.has(k)?null:['pass','warn','fail'].includes(c.status)?c:null);
  }return m};
  const before=index(prior),after=index(current),keys=new Set([...before.keys(),...after.keys()]),rows=[],counts={regressed:0,improved:0,persistent:0,stablePass:0,missing:0,newCheck:0,ambiguous:0};
  const rank={pass:0,warn:1,fail:2};
  for(const k of keys){
   const a=before.get(k),b=after.get(k);let change;
   if(before.has(k)&&!a||after.has(k)&&!b)change='ambiguous';
   else if(!after.has(k))change='missing';
   else if(!before.has(k))change='newCheck';
   else if(rank[b.status]>rank[a.status])change='regressed';
   else if(rank[b.status]<rank[a.status])change='improved';
   else change=b.status==='pass'?'stablePass':'persistent';
   counts[change]++;const [code,category,page]=JSON.parse(k);
   if(change!=='stablePass')rows.push({code,category,page,before:a?.status??null,after:b?.status??null,change});
  }
  const priority={regressed:0,persistent:1,ambiguous:2,missing:3,newCheck:4,improved:5};
  rows.sort((a,b)=>priority[a.change]-priority[b.change]||a.category.localeCompare(b.category)||a.code.localeCompare(b.code));
  const timeCounts=new Map(),idCounts=new Map();
  for(const r of eligible){const t=time(r.completedAt),id=String(r.id);timeCounts.set(t,(timeCounts.get(t)||0)+1);idCounts.set(id,(idCounts.get(id)||0)+1)}
  const chain=eligible.slice(0,12).map(r=>timeCounts.get(time(r.completedAt))===1&&idCounts.get(String(r.id))===1?{at:r.completedAt,index:index(r)}:null);
  const recurring=[];
  for(const [key,cur] of after){
   if(!cur||cur.status==='pass')continue;
   let streak=1,observed=1,failures=cur.status==='fail'?1:0,first=current.completedAt,priorPass=false,returned=false,continuous=true;
   for(const item of chain){
    const c=item?.index.get(key);if(!c)break;
    observed++;
    if(c.status==='pass'){priorPass=true;continuous=false}
    else{if(continuous){streak++;first=item.at}if(c.status==='fail')failures++;if(priorPass)returned=true}
   }
   if(streak>1||returned){const [code,category,page]=JSON.parse(key);recurring.push({code,category,page,currentStatus:cur.status,consecutiveNonPass:streak,firstConsecutiveAt:first,observedRuns:observed,failureRuns:failures,returnedAfterPass:returned})}
  }
  recurring.sort((a,b)=>Number(b.returnedAfterPass)-Number(a.returnedAfterPass)||b.consecutiveNonPass-a.consecutiveNonPass||a.code.localeCompare(b.code));
  return {state:'local-comparison',baselineAt:prior.completedAt,currentAt:current.completedAt,baselineVersion:prior.appVersion,currentVersion:current.appVersion,counts,rows,recurrence:{priorRunsExamined:chain.length,persistent:recurring.filter(r=>r.consecutiveNonPass>1).length,returned:recurring.filter(r=>r.returnedAfterPass).length,rows:recurring},canRepair:false,rootCauseConfirmed:false,coverageVerified:false};
}
function auditRegression9789(run){return compareAuditRegression9789(run,auditRunsCache)}
function regressionText9789(run){
 const r=auditRegression9789(run);if(r.state!=='local-comparison')return '\nComparação de regressões: '+(r.state==='ambiguous-baseline'?'histórico anterior ambíguo; nenhuma comparação segura.':'sem auditoria anterior comparável.')+'\n';
 const c=r.counts;let s='\nCOMPARAÇÃO DE REGRESSÕES (mesmo contexto local; não confirma causa)\nAnterior: '+r.baselineAt+' · '+r.baselineVersion+'\nRegrediram: '+c.regressed+' | Melhoraram: '+c.improved+' | Persistem: '+c.persistent+' | Ausentes: '+c.missing+' | Novas: '+c.newCheck+' | Ambíguas: '+c.ambiguous+'\n';
 for(const x of r.rows.slice(0,100))s+=x.change+' · '+x.category+' · '+x.code+' · '+(x.before??'—')+' → '+(x.after??'—')+'\n';
 if(r.rows.length>100)s+='Mais '+(r.rows.length-100)+' ocorrências na comparação JSON.\n';
 const h=r.recurrence;if(h){s+='\nRECORRÊNCIA LOCAL — '+h.persistent+' persistentes; '+h.returned+' voltaram após aprovação; '+h.priorRunsExamined+' auditorias anteriores examinadas.\n';for(const x of h.rows.slice(0,100))s+=x.code+' · '+x.category+' · '+x.consecutiveNonPass+' ocorrências consecutivas · '+(x.returnedAfterPass?'voltou após aprovação':'persistente')+'\n'}
 return s;
}
function regressionHtml9789(run){
 const r=auditRegression9789(run);if(r.state!=='local-comparison')return '<p class="sub">Sem auditoria anterior comparável (mesma versão do auditor, navegador, tela, modo e dimensões).</p>';
 const c=r.counts,labels={regressed:'Regrediu',persistent:'Persiste',improved:'Melhorou',missing:'Não executado nesta comparação',newCheck:'Novo teste',ambiguous:'Identidade ambígua'};
 return '<details class="panel"><summary>Comparação de regressões — '+c.regressed+' pioraram · '+c.improved+' melhoraram</summary><p class="sub">Anterior '+escSafe(r.baselineAt)+' · '+escSafe(r.baselineVersion)+'; '+c.persistent+' persistentes, '+c.missing+' ausentes, '+c.newCheck+' novos, '+c.ambiguous+' ambíguos. Ausência não comprova correção. Comparação local, não identifica a causa.</p>'+r.rows.slice(0,50).map(x=>'<p class="sub">'+escSafe(labels[x.change]+' · '+x.category+' · '+x.code+' · '+(x.before??'—')+' → '+(x.after??'—'))+'</p>').join('')+(r.rows.length>50?'<p>Mais ocorrências no relatório TXT/JSON.</p>':'')+'</details>'+
 (r.recurrence?'<details class="panel"><summary>Falhas recorrentes — '+r.recurrence.persistent+' persistentes · '+r.recurrence.returned+' voltaram após aprovação</summary><p class="sub">Até 12 auditorias comparáveis anteriores. Teste ausente ou ambíguo interrompe a sequência; não comprova reparo ou causa.</p>'+r.recurrence.rows.slice(0,50).map(x=>'<p>'+escSafe(x.category+' · '+x.code+' · '+x.consecutiveNonPass+' ocorrências consecutivas'+(x.returnedAfterPass?' · voltou após aprovação':''))+'</p>').join('')+'</details>':'');
}
function resultBadge(run){
  const r=run?.summary?.result||'-',cls=r==='Aprovado'?'ok':r==='Atenção'?'warn':'bad';
  return '<span class="badge '+cls+'">'+escSafe(r)+'</span>';
}
function renderRun(run){
  if(!run)return '<div class="empty">Nenhuma auditoria salva ainda.</div>';
  const s=run.summary||{};
  const bad=(run.checks||[]).filter(x=>x.status!=='pass');
  return '<div class="cards"><div class="card"><small>Resultado</small><strong>'+resultBadge(run)+'</strong></div><div class="card"><small>Passou</small><strong>'+q(s.pass)+'</strong></div><div class="card"><small>Atenções</small><strong>'+q(s.warn)+'</strong></div><div class="card"><small>Falhas</small><strong>'+q(s.fail)+'</strong></div></div>'+
    '<div class="sub" style="margin:10px 0">Executada em '+escSafe(String(run.completedAt||'').replace('T',' ').slice(0,19))+' · '+escSafe(run.browser||'-')+' · tela '+escSafe(run.activePage||'-')+' · somente leitura.</div>'+
    regressionHtml9789(run)+
    (bad.length?'<div class="panel"><h3 style="margin-top:0">Pontos encontrados</h3>'+bad.map(x=>'<div style="padding:8px 0;border-bottom:1px solid #eee"><b>'+escSafe(x.status==='fail'?'🔴':'🟡')+' '+escSafe(x.title)+'</b><div class="sub">'+escSafe(x.category)+' · '+escSafe(x.detail||'-')+'</div></div>').join('')+'</div>':'<div class="panel"><b>✅ Nenhuma falha ou atenção nas verificações atuais.</b></div>');
}
function report(run){
  if(!run)return 'Nenhuma auditoria disponível.';
  const s=run.summary||{};
  let out='HLGB CONFECÇÕES — AUDITORIA INTERNA\n';
  out+='ID: '+run.id+'\n';
  out+='Executada em: '+run.completedAt+'\n';
  out+='Versão: '+run.appVersion+'\n';
  out+='Navegador: '+run.browser+'\n';
  out+='Tela ativa: '+run.activePage+'\n';
  out+='Modo: somente leitura\n';
  out+='Resultado: '+s.result+' | passou '+q(s.pass)+' | atenção '+q(s.warn)+' | falhas '+q(s.fail)+'\n\n';
  (run.checks||[]).forEach(x=>{
    out+=(x.status==='pass'?'OK':x.status==='warn'?'ATENÇÃO':'FALHA')+' — '+x.category+' — '+x.title+'\n';
    if(x.detail)out+='  '+x.detail+'\n';
  });
  return out+regressionText9789(run);
}
function inject(){
  if(document.getElementById('hlgbAuditorStyle')==null){
    const st=document.createElement('style');st.id='hlgbAuditorStyle';
    st.textContent='.hlgb-auditor-actions{display:flex;gap:8px;flex-wrap:wrap;margin:12px 0}.hlgb-auditor-history{max-height:260px;overflow:auto}.hlgb-auditor-history button{width:100%;text-align:left;margin:4px 0}';
    document.head.appendChild(st);
  }
  const center=document.getElementById('hlgbDiagnosticsCenter');
  if(center&&!document.getElementById('hlgbAuditorOpenBtn')){
    const tabs=center.querySelector('.hlgb-dg-tabs');
    const b=document.createElement('button');b.id='hlgbAuditorOpenBtn';b.type='button';b.className='secondary';b.textContent='🧪 Auditor interno';b.onclick=()=>openAuditor();
    tabs?.appendChild(b);
  }
  const nav=document.getElementById('nav');
  if(nav&&!document.getElementById('hlgbAuditorNavBtn')){
    const diag=document.getElementById('hlgbDiagnosticsNav');
    if(diag?.parentElement){
      const b=document.createElement('button');b.id='hlgbAuditorNavBtn';b.type='button';b.innerHTML='🧪 Auditor / Testes';b.onclick=()=>openAuditor();diag.insertAdjacentElement('afterend',b);
    }
  }
  // Acesso direto, visível no mesmo submenu do Auditor (sem abrir o
  // Auditor Reparador e sem percorrer centenas de linhas do histórico).
  if(nav&&!document.getElementById('hlgbBotReportNav9543')){
    const anchor=document.getElementById('hlgbAuditorNavBtn')||document.getElementById('hlgbDiagnosticsNav');
    if(anchor?.parentElement){
      const b=document.createElement('button');b.id='hlgbBotReportNav9543';b.type='button';
      b.textContent='📥 Relatório do Bot';b.onclick=()=>window.hlgbAuditorOpenBot9543();
      anchor.insertAdjacentElement('afterend',b);
    }
  }
  if(center&&!document.getElementById('hlgbBotReportTab9543')){
    const tabs=center.querySelector('.hlgb-dg-tabs');
    if(tabs){
      const b=document.createElement('button');b.id='hlgbBotReportTab9543';b.type='button';
      b.className='secondary';b.textContent='📥 Relatório do Bot';
      b.onclick=()=>window.hlgbAuditorOpenBot9543();tabs.appendChild(b);
    }
  }
}

function actionableFindings9249(run){
  const list=(run?.checks||[]).filter(x=>x.status==='fail'||x.status==='warn');
  return list.filter(x=>{
    const c=String(x.code||''),cat=String(x.category||'');
    if(c==='sync:pending')return false;
    if(c==='issues:open')return false;
    if(cat==='RH')return false;
    return true;
  });
}
function issueSeverity9249(run){
  const a=actionableFindings9249(run),fails=a.filter(x=>x.status==='fail').length,visual=a.filter(x=>String(x.code||'').startsWith('visual-sweep:')||x.category==='Visual').length,runtime=a.filter(x=>String(x.code||'').startsWith('runtime:')).length;
  if(fails>0)return {level:'error',label:'Erro provável',count:a.length};
  if(visual>0||runtime>0)return {level:'warn',label:'Problema visual/comportamental detectado',count:a.length};
  if(a.length)return {level:'warn',label:'Atenção encontrada',count:a.length};
  return {level:'ok',label:'Nenhum problema relevante detectado',count:0};
}
function alertHtml9249(run){
  if(!run)return '';
  const sev=issueSeverity9249(run),a=actionableFindings9249(run);
  if(sev.level==='ok')return '<div class="panel" style="background:#eefaf1;border:1px solid #bfe6c8"><b>✅ Nenhum problema relevante detectado</b><div class="sub">O Auditor não encontrou falha visual/comportamental que exija envio para análise.</div></div>';
  const lines=a.slice(0,6).map(x=>'• '+escSafe(x.title)+(x.detail?' — '+escSafe(x.detail):'')).join('<br>');
  return '<div class="panel" style="background:#fff4e5;border:1px solid #f0c36d"><b>⚠️ '+escSafe(sev.label)+'</b><div class="sub" style="margin-top:6px">'+lines+'</div><div class="hlgb-auditor-actions"><button type="button" class="primary" onclick="hlgbAuditorPrepareForChat()">📦 Preparar arquivo para enviar ao ChatGPT</button><button type="button" class="secondary" onclick="hlgbAuditorCopyIssueSummary()">📋 Copiar resumo do erro</button></div></div>';
}
function issueSummaryText9249(run){
  const sev=issueSeverity9249(run),a=actionableFindings9249(run),lines=[];
  lines.push('HLGB — '+sev.label);
  lines.push('Versão: '+String(run?.appVersion||appVersion())+' | Navegador: '+String(run?.browser||browserLabel()));
  lines.push('Tela ativa: '+String(run?.activePage||document.querySelector('.page.active')?.id||'-'));
  a.slice(0,12).forEach(x=>lines.push((x.status==='fail'?'FALHA':'ATENÇÃO')+' | '+String(x.category||'')+' | '+String(x.title||'')+(x.detail?' | '+String(x.detail):'')));
  return lines.join('\n');
}
function historyHtml(){
  const runs=auditRunsCache.slice().sort((a,b)=>String(b?.completedAt||'').localeCompare(String(a?.completedAt||''))).slice(0,12);
  return runs.length?runs.map(x=>'<button type="button" class="secondary" onclick="hlgbAuditorShowRun(\''+escSafe(x.id)+'\')">'+resultBadge(x)+' '+escSafe(String(x.completedAt||'').replace('T',' ').slice(0,16))+' · '+escSafe(x.browser||'-')+' · '+escSafe(x.activePage||'-')+'</button>').join(''):'<div class="empty">Nenhuma auditoria salva.</div>';
}
function openAuditor(){
  inject();
  const last=latest();
  openModal('🧪 Auditor / Testador HLGB','<div class="sub">Executa conferência interna <b>somente de leitura</b>. Não cria pedidos, não dá baixa e não altera produção ou financeiro.</div><div class="hlgb-auditor-actions"><button type="button" class="primary" onclick="hlgbAuditorOpenBot9543()">📥 Relatório do bot</button> <button type="button" class="primary" onclick="hlgbAuditorRunVisualSweep()">👁️ Teste visual completo</button><button type="button" class="secondary" onclick="hlgbAuditorRunFull()">🧪 Testar sistema</button><button type="button" class="secondary" onclick="hlgbAuditorRunVisual()">Tela atual</button><button type="button" class="secondary" onclick="hlgbAuditorExportVisual()">📦 Exportar diagnóstico visual</button><button type="button" class="secondary" onclick="hlgbAuditorCopyLatest()">📋 Copiar última auditoria</button><button type="button" class="secondary" onclick="hlgbAuditorExportSync()">Sincronização</button><button type="button" class="secondary" onclick="hlgbAuditorCleanDerivedSync()">🧹 Limpar falsos positivos confirmados</button></div><div id="hlgbAuditorResult">'+renderRun(last)+'</div><div class="panel"><h3 style="margin-top:0">Histórico</h3><div id="hlgbAuditorHistory" class="hlgb-auditor-history">'+historyHtml()+'</div></div><button type="button" class="secondary modalSave">Fechar</button>',()=>closeModal());
  try{window.hlgbHourlyHealthPanel9541?.onOpen?.()}catch(e){console.warn('[HLGB monitor horário] abertura',e)}
  loadRuns().then(()=>{const h=document.getElementById('hlgbAuditorHistory');if(h)h.innerHTML=historyHtml();const r=document.getElementById('hlgbAuditorResult');if(r){const row=latest();r.innerHTML=alertHtml9249(row)+renderRun(row)}}).catch(()=>{});
}
// v95.46: os links de download NUNCA dependem de o módulo opcional
// estar carregado. Tenta recuperar o módulo com URL nova; se não conseguir,
// consulta a API pública somente para leitura e oferece JSON local.
let hlgbMonitorRecoveryPromise9546=null;
window.hlgbAuditorOpenBot9543=async function(){
 const ready=window.hlgbHourlyHealthPanel9541;
 if(ready&&typeof ready.openStandalone==='function')return ready.openStandalone();
 if(typeof window.openModal!=='function'){
  alert('Não foi possível abrir a janela do relatório do bot. O sistema permanece intacto.');
  return false;
 }
 const rootId='hlgbBotRecovery9546',reportId='hlgbBotRecoveryDownload9546',statusId='hlgbBotRecoveryStatus9546';
 window.openModal('📊 Relatório do Bot HLGB',
  '<section id="'+rootId+'" style="display:block!important;padding:12px;border:2px solid #602e80;border-radius:10px;background:#fff;">'+
  '<div style="font-weight:800;color:#501b74;font-size:16px;">Baixar relatório do bot</div>'+
  '<a id="'+reportId+'" href="#" download="HLGB-MONITOR-SAUDE-DIAGNOSTICO.json" '+
  'style="display:block!important;background:#602e80;color:#fff!important;padding:12px;margin:10px 0;'+
  'border-radius:8px;font-weight:800;text-decoration:none;">⬇️ Baixar diagnóstico (JSON)</a>'+
  '<p id="'+statusId+'" style="font-size:13px;">Verificando carregamento do monitor…</p>'+
  '</section><button type="button" class="secondary modalSave">Fechar</button>',()=>window.closeModal?.());
 const root=document.getElementById(rootId);
 if(!root)return false;
 const status=root.querySelector('#'+statusId);
 const link=root.querySelector('#'+reportId);
 const failed=Array.isArray(window.__HLGB_BOOT_FAILED_FILES_9477)?
  window.__HLGB_BOOT_FAILED_FILES_9477.filter(x=>String(x).includes('health-monitor')):[];
 const now=()=>new Date().toISOString();
 const errorReport=(message)=>({
  kind:'hlgb-hourly-health-access-diagnostic',version:'95.46',
  generatedAt:now(),repository:'brunomozersilva-stack/hlgb-confeccoes',
  status:'not_verified',error:String(message||'Módulo não carregado'),
  failedBootFiles:failed,liveCrossBrowserProof:false,
  note:'Relatório local de diagnóstico. Não confirma a sincronização Safari ↔ Chrome.'
 });
 let previousURL=null;
 function fillReport(data){
  if(!link||!link.isConnected)return;
  const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)+'\n'],{type:'application/json;charset=utf-8'}));
  link.href=url;
  link.download='HLGB-MONITOR-SAUDE-'+now().replace(/[:.]/g,'-')+'.json';
  if(previousURL)URL.revokeObjectURL(previousURL);
  previousURL=url;
 }
 function statusText(message){if(status&&status.isConnected)status.textContent=message}
 fillReport(errorReport('Arquivo do monitor não estava carregado quando o menu foi aberto.'));
 try{
  if(!hlgbMonitorRecoveryPromise9546){
   hlgbMonitorRecoveryPromise9546=new Promise((resolve,reject)=>{
    const script=document.createElement('script');
    script.src='./release-health-monitor-panel-v9541.js?hlgb_recovery=95.46&ts='+Date.now();
    script.async=true;
    let settled=false;
    const timer=setTimeout(()=>finish(Error('Tempo esgotado ao recuperar o módulo de relatório.')),12000);
    function finish(err){
     if(settled)return;settled=true;clearTimeout(timer);
     script.onload=null;script.onerror=null;
     if(err)reject(err);else resolve(true);
    }
    script.onload=()=>{
     if(typeof window.hlgbHourlyHealthPanel9541?.openStandalone==='function')finish(null);
     else finish(Error('O arquivo chegou, mas não ativou o Monitor de Saúde.'));
    };
    script.onerror=()=>finish(Error('Falha ao baixar o arquivo do Monitor de Saúde.'));
    document.head.appendChild(script);
   }).finally(()=>{hlgbMonitorRecoveryPromise9546=null});
  }
  await hlgbMonitorRecoveryPromise9546;
  if(typeof window.hlgbHourlyHealthPanel9541?.openStandalone==='function'){
   // Se a usuária já fechou a janela, não abrir uma janela tardia.
   if(!root.isConnected)return false;
   return window.hlgbHourlyHealthPanel9541.openStandalone();
  }
 }catch(e){
  statusText('Recuperação não concluída. Consultando o relatório público de forma independente…');
  const reason=String(e?.message||e);
  try{
   const repo='https://api.github.com/repos/brunomozersilva-stack/hlgb-confeccoes';
   async function read(path){
    const controller=typeof AbortController==='function'?new AbortController():null;
    const timeout=setTimeout(()=>controller?.abort(),11000);
    try{
     const res=await fetch(repo+path,{method:'GET',cache:'no-store',credentials:'omit',
      headers:{Accept:'application/vnd.github+json'},...(controller?{signal:controller.signal}:{})});
     if(!res.ok)throw Error('GitHub API HTTP '+res.status);
     return res.json();
    }finally{clearTimeout(timeout)}
   }
   const [branch,actions]=await Promise.all([
    read('/branches/main'),read('/actions/runs?branch=main&per_page=100')]);
   const commit=String(branch?.commit?.sha||'');
   const runs=Array.isArray(actions?.workflow_runs)?actions.workflow_runs:[];
   const same=runs.filter(x=>x?.head_sha===commit);
   const bots=runs.filter(x=>x?.name==='HLGB Hourly Health Monitor v95.38')
     .sort((a,b)=>String(b.created_at).localeCompare(String(a.created_at)));
   const latest= bots[0]||null;
   const failedChecks=same.filter(x=>x.conclusion==='failure').map(x=>({
    name:x.name,runId:x.id,status:x.status,conclusion:x.conclusion}));
   const report={
    kind:'hlgb-hourly-health-fallback-report',version:'95.46',
    generatedAt:now(),repository:'brunomozersilva-stack/hlgb-confeccoes',
    source:'GitHub Actions API pública, carregamento de contingência',
    moduleError:reason,currentCommit:commit,
    lastHourlyRun:latest?{
     id:latest.id,createdAt:latest.created_at,conclusion:latest.conclusion,
     commit:latest.head_sha,currentCommit:latest.head_sha===commit}:null,
    ci:{failed:failedChecks.length,pending:same.filter(x=>x.status!=='completed').length,
     failingWorkflows:failedChecks},
    synchronization:{provedAcrossRealTwoSessions:false},
    failedBootFiles:failed,
    note:'Resumo público de contingência; não é o artefato bruto do bot.'
   };
   fillReport(report);
   statusText('Resumo gerado. Clique no link roxo para salvar o JSON no computador, sem abrir o GitHub.');
   return false;
  }catch(networkError){
   fillReport(errorReport(reason+' | '+String(networkError?.message||networkError)));
   statusText('O GitHub não respondeu. Baixe o diagnóstico do erro pelo link roxo, sem sair desta página.');
   return false;
  }
 }
 return false;
};
window.openHlgbAuditor=openAuditor;
async function runUi(mode){
  const out=document.getElementById('hlgbAuditorResult');
  if(out)out.innerHTML='<div class="panel"><b>🧪 Executando auditoria interna…</b><div class="sub">Nenhum dado operacional será alterado.</div></div>';
  const row=await run(mode,true);
  if(out)out.innerHTML=alertHtml9249(row)+renderRun(row)+(row.saveError?'<div class="panel"><span class="badge warn">Executou, mas não conseguiu salvar na nuvem</span><div class="sub">'+escSafe(row.saveError)+'</div></div>':'');
  const h=document.getElementById('hlgbAuditorHistory');if(h)h.innerHTML=historyHtml();
  try{auditAction?.('Executou Auditor HLGB',row.summary?.result+' · '+mode)}catch(e){}
  return row;
}
window.hlgbAuditorRunFull=()=>runUi('full');
window.hlgbAuditorRunVisual=()=>runUi('visual');
window.hlgbAuditorRunVisualSweep=async function(){const out=document.getElementById('hlgbAuditorResult');if(out)out.innerHTML='<div class="panel"><b>👁️ Testando todas as telas…</b><div class="sub">A tela pode alternar rapidamente durante o teste. Nenhum dado será alterado.</div></div>';const row=await runVisualSweep(true);if(out)out.innerHTML=alertHtml9249(row)+renderRun(row)+(row.saveError?'<div class="panel"><span class="badge warn">Executou, mas não conseguiu salvar na nuvem</span><div class="sub">'+escSafe(row.saveError)+'</div></div>':'');const h=document.getElementById('hlgbAuditorHistory');if(h)h.innerHTML=historyHtml();return row;};
window.hlgbAuditorExportVisual=async function(){try{const data=await downloadVisualDiagnostic();alert('Diagnóstico visual exportado.\n\nTelas verificadas: '+q(data?.audit?.visualSweep?.length)+'\nAtenções: '+q(data?.audit?.summary?.warn)+'\nFalhas: '+q(data?.audit?.summary?.fail)+'\n\nO arquivo não inclui senhas nem tokens.');}catch(e){alert('Não foi possível exportar o diagnóstico visual.\n\n'+String(e?.message||e))}};
window.hlgbAuditorShowRun=function(runId){
  const row=auditRunsCache.find(x=>sid(x?.id)===sid(runId)),out=document.getElementById('hlgbAuditorResult');
  if(out)out.innerHTML=alertHtml9249(row)+renderRun(row);
};
window.hlgbAuditorPrepareForChat=async function(){
  try{
    const data=await downloadVisualDiagnostic();
    const summary=issueSummaryText9249(data?.audit||latest());
    try{await navigator.clipboard.writeText(summary)}catch(_){}
    alert('Arquivo preparado para enviar ao ChatGPT.\n\nO resumo do problema também foi copiado para a área de transferência quando permitido pelo navegador.');
  }catch(e){alert('Não foi possível preparar o diagnóstico.\n\n'+String(e?.message||e))}
};
window.hlgbAuditorCopyIssueSummary=async function(){
  const text=issueSummaryText9249(latest());
  try{await navigator.clipboard.writeText(text);alert('Resumo do erro copiado.')}catch(e){alert(text)}
};
window.hlgbAuditorCopyLatest=async function(){
  const text=report(latest());
  try{await navigator.clipboard.writeText(text);alert('Última auditoria copiada.')}catch(e){alert(text)}
};
window.hlgbAuditorExportSync=async function(){
  try{
    const data=await downloadSyncDiagnostic();
    alert('Diagnóstico exportado.\n\nPendências normalizadas: '+q(data?.summary?.normalizedPending)+'\nWAL local: '+q(data?.summary?.walLocalStorage)+'\nIndexedDB: '+q(data?.summary?.walIndexedDb)+'\n\nO arquivo não inclui senhas nem tokens.');
  }catch(e){
    alert('Não foi possível exportar o diagnóstico de sincronização.\n\n'+String(e?.message||e));
  }
};
window.hlgbAuditorCleanDerivedSync=async function(){
  try{
    const items=await classifiedDerivedPending();
    if(!items.length)return alert('Nenhum falso positivo classificado com segurança foi encontrado.');
    const byModule=items.reduce((a,x)=>(a[x.module]=(a[x.module]||0)+1,a),{});
    const resumo=Object.entries(byModule).map(([m,n])=>m+': '+n).join('\n');
    if(!confirm('Foram identificadas '+items.length+' pendência(s) automáticas que diferem da nuvem somente em campos derivados.\n\n'+resumo+'\n\nNenhum WAL será apagado e nenhum dado da nuvem será alterado. Deseja limpar somente essas pendências locais?'))return;
    const out=await cleanClassifiedDerivedPending();
    alert('Limpeza concluída.\n\nRemovidas: '+out.removed+'\nPendências normalizadas restantes: '+out.remaining+'\n\nNenhum dado da nuvem foi alterado.');
    try{if(typeof window.hlgbAuditorRunFull==='function')await window.hlgbAuditorRunFull()}catch(e){}
  }catch(e){
    alert('Não foi possível concluir a limpeza segura.\n\n'+String(e?.message||e));
  }
};
window.hlgbInternalAuditor={VERSION,module:AUDIT_MODULE,buildRun,run,runVisualSweep,auditVisualSweep,downloadVisualDiagnostic,latest,report,auditRegression9789,compareAuditRegression9789,auditFunctions,auditModules,auditDomStructure,auditVisualCurrent,auditSync,auditDataIntegrity,enrichWalAudit9506,loadRuns,saveRun,stableJson,cleanupTechnicalPending,redactDiagnostic,normalizedPendingDiagnostic,localWalDiagnostic,indexedDbWalDiagnostic,buildSyncDiagnostic,downloadSyncDiagnostic,classifiedDerivedPending,cleanClassifiedDerivedPending,runtimeErrors};
function boot(){
  detachTechnicalModule();cleanupTechnicalPending();inject();
  try{if(typeof hlgbAfterLogin==='function')hlgbAfterLogin(()=>{setTimeout(()=>{inject();loadRuns()},500)},0)}catch(e){}
  if(document.getElementById('appShell')?.style.display==='block')setTimeout(()=>loadRuns(),500);
}
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
console.info('[HLGB] Auditor/Testador interno '+VERSION+' carregado');
})();