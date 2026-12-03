/* ByHagatha v94.06 — leitura operacional da Central de Erros.
   Não altera dados, não cria autoridade de save e não marca erro como resolvido automaticamente.
   Separa ocorrências desta abertura do histórico e agrupa duplicidades visuais do mesmo problema/registro. */
(function(){
'use strict';
const V='94.06',SESSION_STARTED_AT=Date.now();
if(window.HLGB_DIAGNOSTICS_MAINTENANCE_9406===V)return;
window.HLGB_DIAGNOSTICS_MAINTENANCE_9406=V;
const sid=v=>String(v??'');
const norm=v=>sid(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase().replace(/\s+/g,' ');
function data(){try{if(typeof db!=='undefined'&&db)return db}catch(e){}return window.db||null}
function issues(){const d=data();return Array.isArray(d?.systemIssues)?d.systemIssues:[]}
function unresolved(x){return norm(x?.status)!=='resolvido'}
function seenMs(x){const n=Date.parse(String(x?.lastSeenAt||x?.firstSeenAt||''));return Number.isFinite(n)?n:0}
function currentSession(x){
 const central=window.hlgbDiagnosticsCenter;
 if(typeof central?.isIssueRecent9511==='function')return central.isIssueRecent9511(x);
 return unresolved(x)&&seenMs(x)>=Math.max(SESSION_STARTED_AT-30000,Date.now()-15*60*1000);
}
function refsKey(x){return (Array.isArray(x?.recordRefs)?x.recordRefs:[]).map(r=>sid(r?.module||r?.label)+':'+sid(r?.id)).sort().join('|')}
function logicalKey(x){const refs=refsKey(x),fp=sid(x?.fingerprint);return JSON.stringify([norm(x?.sourceType),norm(x?.title),refs,fp,norm(x?.status),refs&&fp?'':sid(x?.id)])}
const categories9406={save:'Falha de salvamento','protected-conflict':'Conflito protegido','network-save':'Falha de conexão',javascript:'JavaScript',promise:'Falha assíncrona',other:'Outros / revisar'};
function classify9406(x){const source=norm(x?.sourceType);return Object.prototype.hasOwnProperty.call(categories9406,source)?source:'other'}
function classifyIssues9406(rows){const counts=Object.fromEntries(Object.keys(categories9406).map(k=>[k,{open:0,resolved:0,recent:0,occurrences:0}]));for(const x of rows){if(!x||typeof x!=='object')continue;const group=counts[classify9406(x)];if(!unresolved(x)){group.resolved++;continue}group.open++;if(currentSession(x))group.recent++;const n=Number(x.occurrences);group.occurrences+=Number.isSafeInteger(n)&&n>0?n:1}return counts}
const filter9406={category:'',state:'open',query:'',grouped:true};
function matches9406(x,filter=filter9406){if(filter.category&&classify9406(x)!==filter.category)return false;if(filter.state==='open'&&!unresolved(x)||filter.state==='resolved'&&unresolved(x)||filter.state==='recent'&&(!unresolved(x)||!currentSession(x))||filter.state==='history'&&(!unresolved(x)||currentSession(x)))return false;return !norm(filter.query)||norm([x.title,x.page,x.sourceType,refsKey(x)].join(' ')).includes(norm(filter.query))}
function filters9406(all){const root=document.getElementById('hlgbDgErrorTable');if(!root)return;let host=document.getElementById('hlgbDgFilters9406');if(!host){host=document.createElement('div');host.id='hlgbDgFilters9406';host.className='panel';const make=(tag,parent,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;parent.appendChild(el);return el};const bar=make('div',host);bar.className='toolbar';const select=(label,key,opts)=>{const wrap=make('label',bar,label+' '),el=make('select',wrap);for(const [value,title] of opts){const o=make('option',el,title);o.value=value}el.value=filter9406[key];el.onchange=()=>{filter9406[key]=el.value;decorate()}};select('Classificação','category',[['','Todas'],...Object.entries(categories9406)]);select('Situação','state',[['open','Em aberto'],['recent','Recentes'],['history','Histórico aberto'],['resolved','Resolvidos'],['all','Todos']]);const wrap=make('label',bar,'Buscar registro '),input=make('input',wrap);input.type='search';input.value=filter9406.query;input.placeholder='Módulo, erro ou ID';input.oninput=()=>{filter9406.query=input.value;decorate()};const label=make('label',bar),check=make('input',label);check.type='checkbox';check.checked=filter9406.grouped;label.append(' Agrupar equivalentes');check.onchange=()=>{filter9406.grouped=check.checked;decorate()};const summary=make('div',host);summary.id='hlgbDgClassSummary9406';summary.className='sub';const note=make('div',host,'Filtros apenas visuais; nenhum registro é arquivado. Desative o agrupamento para consultar cada ocorrência.');note.className='sub';root.parentNode.insertBefore(host,root)}
 const counts=classifyIssues9406(all),summary=document.getElementById('hlgbDgClassSummary9406');const message=Object.entries(counts).map(([k,v])=>categories9406[k]+': '+v.open+' aberto(s)').join(' · ');if(summary&&summary.textContent!==message)summary.textContent=message;
}
function pendingRefs(){
 const out=new Set();
 try{const p=JSON.parse(localStorage.getItem('hlgb_records_pending_v91')||'null');for(const [m,a] of Object.entries(p?.modules||{}))for(const op of (Array.isArray(a)?a:[]))if(op?.id!=null)out.add(sid(m)+':'+sid(op.id))}catch(e){}
 try{const w=JSON.parse(localStorage.getItem('hlgb_durable_wal_v1')||'null');for(const op of Object.values(w?.entries||{}))if(op?.module&&op?.id!=null)out.add(sid(op.module)+':'+sid(op.id))}catch(e){}
 return out;
}
function hasPending(x,set){return (Array.isArray(x?.recordRefs)?x.recordRefs:[]).some(r=>r?.module&&r?.id!=null&&set.has(sid(r.module)+':'+sid(r.id)))}
function esc(v){return sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]))}
function style(){if(document.getElementById('hlgbDiagnosticsMaintenance9406Style'))return;const st=document.createElement('style');st.id='hlgbDiagnosticsMaintenance9406Style';st.textContent='.hlgb-dg-state9406{display:inline-flex;align-items:center;gap:5px;margin-top:5px;padding:3px 7px;border-radius:999px;font-size:10px;font-weight:800;background:#f1edf0;color:#725363}.hlgb-dg-state9406.current{background:#fff0cb;color:#7c5400}.hlgb-dg-state9406.new{background:#e8f6ee;color:#27643d}.hlgb-dg-state9406.pending{box-shadow:inset 0 0 0 1px #b27300}.hlgb-dg-history-card9406 small{display:block}.hlgb-dg-info9406{margin:8px 0 12px;padding:9px 11px;border-radius:10px;background:#fff8ed;border:1px solid #f0dfbe;font-size:12px;color:#665438}';(document.head||document.documentElement).appendChild(st)}
function formatLast(x){try{return new Date(x).toLocaleString('pt-BR')}catch(e){return sid(x)}}
function decorateRows(all,pending){
 const openIssues=all.filter(x=>matches9406(x));const groups=new Map();
 for(const x of openIssues){const k=logicalKey(x),a=groups.get(k)||[];a.push(x);groups.set(k,a)}
 for(const a of groups.values())a.sort((x,y)=>seenMs(y)-seenMs(x));
 const byId=new Map(all.map(x=>[sid(x.id),x]));
 document.querySelectorAll('#hlgbDgErrorTable input[data-dg-select="issue"]').forEach(check=>{
  const x=byId.get(sid(check.value)),tr=check.closest('tr');if(!x||!tr)return;
  if(!matches9406(x)){tr.style.display='none';return}
  const group=filter9406.grouped?(groups.get(logicalKey(x))||[x]):[x],leader=group[0];
  if(sid(leader.id)!==sid(x.id)){tr.style.display='none';tr.dataset.hlgbGrouped9406='1';return}
  tr.style.display='';delete tr.dataset.hlgbGrouped9406;
  const cells=tr.querySelectorAll('td'),titleCell=cells[1],occCell=cells[4];
  if(occCell){const total=group.reduce((n,r)=>n+(Number(r?.occurrences)||1),0);occCell.textContent=String(total);if(group.length>1)occCell.title=group.length+' registros equivalentes agrupados visualmente'}
  if(!titleCell)return;
  const isCurrent=group.some(currentSession),total=group.reduce((n,r)=>n+(Number(r?.occurrences)||1),0),isPending=group.some(r=>hasPending(r,pending));
  let label='',cls='';
  if(!unresolved(x)){label='Resolvido';cls=''}
  else if(isCurrent&&total<=1){label='Novo nesta abertura';cls='new'}
  else if(isCurrent){label='Continua ocorrendo · '+total+' ocorrências';cls='current'}
  else{label='Histórico · última '+formatLast(leader.lastSeenAt||leader.firstSeenAt||'');cls=''}
  if(isPending){label+=' · pendência local';cls+=' pending'}
  let badge=titleCell.querySelector('.hlgb-dg-state9406');if(!badge){badge=document.createElement('div');titleCell.appendChild(badge)}const klass='hlgb-dg-state9406 '+cls.trim();if(badge.className!==klass)badge.className=klass;if(badge.textContent!==label)badge.textContent=label;
 })
}
function decorateCards(openIssues){
 const cards=document.getElementById('hlgbDgCards');if(!cards)return;
 const current=openIssues.filter(currentSession),high=current.filter(x=>['critica','alta'].includes(norm(x.priority))),history=openIssues.filter(x=>!currentSession(x));
 const all=cards.querySelectorAll('.card');
 if(all[0]){const s=all[0].querySelector('small'),b=all[0].querySelector('strong');if(s)s.textContent='Erros nesta abertura';if(b)b.textContent=String(current.length)}
 if(all[1]){const s=all[1].querySelector('small'),b=all[1].querySelector('strong');if(s)s.textContent='Alta prioridade nesta abertura';if(b)b.textContent=String(high.length)}
 let hc=cards.querySelector('.hlgb-dg-history-card9406');if(!hc){hc=document.createElement('div');hc.className='card hlgb-dg-history-card9406';cards.appendChild(hc)}hc.innerHTML='<small>Histórico ainda aberto</small><strong>'+history.length+'</strong>';
}
function decorateInfo(){const body=document.getElementById('hlgbDgBody');if(!body||document.getElementById('hlgbDgInfo9406'))return;const info=document.createElement('div');info.id='hlgbDgInfo9406';info.className='hlgb-dg-info9406';info.innerHTML='<b>Como a Central conta:</b> ocorrências recentes são as registradas nesta sessão e nos últimos 15 minutos; histórico ainda aberto significa registros antigos sem baixa formal, não falhas ocorrendo agora. A atualização da nuvem é identificada como confirmada ou não confirmada. Repetições equivalentes aparecem agrupadas; nenhum registro é apagado.';body.insertBefore(info,body.firstChild)}
function renameResolve(){document.querySelectorAll('#hlgbDgErrorTable button').forEach(b=>{if(norm(b.textContent)==='resolver')b.textContent='Arquivar como resolvido'})}
function decorate(){
 const center=document.getElementById('hlgbDiagnosticsCenter');if(!center||document.hidden||!center.classList.contains('active'))return false;
 style();const all=issues(),openIssues=all.filter(unresolved),pending=pendingRefs();decorateCards(openIssues);filters9406(all);decorateRows(all,pending);decorateInfo();renameResolve();return true
}
function installRefreshHook(){const f=window.hlgbDiagnosticsRefresh;if(typeof f!=='function'||f.__hlgbMaintenance9406)return false;const w=async function(){const out=await f.apply(this,arguments);setTimeout(decorate,0);setTimeout(decorate,150);return out};w.__hlgbMaintenance9406=true;w.__original=f;window.hlgbDiagnosticsRefresh=w;return true}
function install(){style();installRefreshHook();setTimeout(decorate,0);return true}
document.addEventListener('click',e=>{if(e.target?.closest?.('#hlgbDiagnosticsNav')||e.target?.closest?.('#hlgbDiagnosticsCenter button')){setTimeout(()=>{installRefreshHook();decorate()},80);setTimeout(decorate,500)}},true);
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});else install();
[250,800,1800,3500].forEach(ms=>setTimeout(()=>{installRefreshHook();decorate()},ms));
window.addEventListener('hlgb:logout',()=>Object.assign(filter9406,{category:'',state:'open',query:'',grouped:true}));
const timer=setInterval(()=>{const c=document.getElementById('hlgbDiagnosticsCenter');if(!document.hidden&&c?.classList.contains('active'))decorate()},2500);
window.hlgbDiagnosticsMaintenance9406={version:V,sessionStartedAt:SESSION_STARTED_AT,decorate,installRefreshHook,logicalKey,currentSession,pendingRefs,classify9406,classifyIssues9406,matches9406,status:()=>{const a=issues().filter(unresolved);return{version:V,current:a.filter(currentSession).length,history:a.filter(x=>!currentSession(x)).length,open:a.length}}};
console.info('[HLGB] Central de Erros v'+V+' — atual x histórico + agrupamento visual ativo');
})();