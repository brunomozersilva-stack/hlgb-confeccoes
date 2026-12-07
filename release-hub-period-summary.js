/* HLGB — visão financeira semanal, mensal e anual */
(function(){
'use strict';
const V='2026.10.01-hub-period-summary-v2';
const sid=v=>String(v??'');
const q=v=>Math.max(0,Number(v)||0);
const escSafe=v=>typeof esc==='function'?esc(v):sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const moneySafe=v=>typeof money==='function'?money(v):Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function rows(){try{
 if(typeof window.hlgbHubVisibleRows9955==='function')return window.hlgbHubVisibleRows9955();
 const live=(raw,m)=>(Array.isArray(raw)?raw:[]).filter(e=>{if(!e||typeof e!=='object'||Array.isArray(e)||e.deleted_at||e.deletedAt||e.deleted===true||e._deleted===true||e.tombstone===true||sid(e.kind).startsWith('hub_settings'))return false;const id=sid(e.id??e.__hlgbId),snap=id?m?.get?.(id):null;return !(snap?.deleted_at||snap?.deletedAt||snap?.deleted===true||snap?.tombstone===true)});
 const m=window.hlgbRecordSnapshots?.hubFinanceEntries,raw=live(db?.hubFinanceEntries,m),payroll=live(db?.payroll,window.hlgbRecordSnapshots?.payroll);
 return live(typeof window.hlgbHubPayrollPaidDate9515?.rows==='function'?window.hlgbHubPayrollPaidDate9515.rows(raw,payroll):raw,m);
 }catch(e){return []}}
function today(){const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')}
function isoWeek(iso){
  const d=new Date((iso||today())+'T12:00:00'),tmp=new Date(d);tmp.setHours(0,0,0,0);tmp.setDate(tmp.getDate()+3-((tmp.getDay()+6)%7));
  const w1=new Date(tmp.getFullYear(),0,4),wk=1+Math.round(((tmp-w1)/86400000-3+((w1.getDay()+6)%7))/7);
  return tmp.getFullYear()+'-W'+String(wk).padStart(2,'0');
}
function weekRange(v){
  const m=String(v||'').match(/^(\d{4})-W(\d{2})$/);if(!m)return null;
  const y=+m[1],w=+m[2];if(w<1||w>53||isoWeek(y+'-12-28')<v)return null;const jan4=new Date(y,0,4,12),day=jan4.getDay()||7,mon=new Date(jan4);mon.setDate(jan4.getDate()-day+1+(w-1)*7);
  const sun=new Date(mon);sun.setDate(mon.getDate()+6);
  return {start:mon.toISOString().slice(0,10),end:sun.toISOString().slice(0,10),label:'Semana '+w+'/'+y};
}
function monthRange(v){
  const m=String(v||'').match(/^(\d{4})-(\d{2})$/);if(!m)return null;
  const y=+m[1],mo=+m[2];if(mo<1||mo>12)return null;const last=new Date(y,mo,0).getDate();
  return {start:v+'-01',end:v+'-'+String(last).padStart(2,'0'),label:new Date(y,mo-1,1,12).toLocaleDateString('pt-BR',{month:'long',year:'numeric'})};
}
function yearRange(v){const y=String(v||'').match(/^\d{4}$/)?.[0];return y?{start:y+'-01-01',end:y+'-12-31',label:'Ano '+y}:null}
function selectedRange(){
  const mode=document.getElementById('hlgbHubPeriodMode')?.value||'month';
  if(mode==='week')return weekRange(document.getElementById('hlgbHubPeriodWeek')?.value);
  if(mode==='year')return yearRange(document.getElementById('hlgbHubPeriodYear')?.value);
  return monthRange(document.getElementById('hlgbHubPeriodMonth')?.value);
}
function settlementDate(entry){
  const date = sid(entry.realizedAt);
  if(!/^\d{4}-\d{2}-\d{2}$/.test(date))return '';
  const parsed = new Date(date+'T12:00:00Z');
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0,10)===date ? date : '';
}
// Realized transactions without evidence of their actual date are not assigned to a period.
function missingSettlementDates(source=rows()){
 const entries=(Array.isArray(source)?source:[]).filter(e=>e&&e.status==='Realizado'&&['Entrada','Saída'].includes(e.flow)&&!sid(e.kind).startsWith('hub_settings')&&!e.deleted_at&&!e.deletedAt&&e.deleted!==true&&e._deleted!==true&&!settlementDate(e));
 return {entries:entries.slice().sort((a,b)=>sid(b.date).localeCompare(sid(a.date))||sid(a.id).localeCompare(sid(b.id))),count:entries.length,income:entries.filter(e=>e.flow==='Entrada').reduce((n,e)=>n+q(e.value),0),expense:entries.filter(e=>e.flow==='Saída').reduce((n,e)=>n+q(e.value),0)};
}
let missingOffset=0,missingSearch='',missingScope='all';
function renderMissingDates(source,range,basis){
 const host=document.getElementById('hlgbHubMissingDates');if(!host)return;
 if(basis!=='settlement'){host.hidden=true;return}host.hidden=false;
 const all=missingSettlementDates(source),selected=missingScope==='period'&&range?missingSettlementDates(rangeRows(range,'entry',source)):all;
 const count=host.querySelector('[data-missing-count]');if(count)count.textContent=all.count+' realizado(s) sem data válida em toda a base visível — excluídos da visão por data de realização.';
 const results=host.querySelector('[data-missing-results]');if(!results)return;
 const normalized=sid(missingSearch).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const filtered=selected.entries.filter(e=>sid([e.id,e.description,e.category,e.person,e.date,e.flow].join(' ')).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(normalized));
 missingOffset=Math.min(missingOffset,Math.max(0,Math.floor((filtered.length-1)/25)*25));
 const lines=filtered.slice(missingOffset,missingOffset+25).map(e=>'<tr><td>'+escSafe(e.date||'Não registrada')+'</td><td>'+escSafe(e.flow)+'</td><td>'+escSafe(e.description||e.category||'Sem descrição')+'<div class="sub">ID '+escSafe(e.id??e.__hlgbId??'não registrado')+'</div></td><td>'+moneySafe(q(e.value))+'</td></tr>').join('');
 results.innerHTML='<p class="sub">Escopo: '+selected.count+' registros · Entradas '+moneySafe(selected.income)+' · Saídas '+moneySafe(selected.expense)+'. Data do lançamento não comprova a realização.</p><p class="sub">'+filtered.length+' correspondência(s)</p><div style="overflow:auto"><table><thead><tr><th>Data do lançamento</th><th>Movimento</th><th>Lançamento</th><th>Valor</th></tr></thead><tbody>'+(lines||'<tr><td colspan="4">Nenhum registro neste filtro.</td></tr>')+'</tbody></table></div>';
 const prev=host.querySelector('[data-missing-prev]'),next=host.querySelector('[data-missing-next]');if(prev)prev.disabled=missingOffset===0;if(next)next.disabled=missingOffset+25>=filtered.length;
}
function rangeRows(range, basis='entry', source=rows()){
  if(!range)return [];
  return source.filter(entry=>{
    if(!entry || sid(entry.kind).startsWith('hub_settings'))return false;
    const date = basis==='settlement' ? (entry.status==='Realizado' ? settlementDate(entry) : '') : sid(entry.date).slice(0,10);
    return date>=range.start && date<=range.end;
  });
}
function expenseRows(range){return rangeRows(range).filter(e=>e.flow==='Saída')}
function incomeRows(range){return rangeRows(range).filter(e=>e.flow==='Entrada')}
function detailLabel(e){
  const cat=String(e?.category||'');
  if(cat==='Gasto pessoal')return String(e.person||e.description||e.subcategory||e.origin||'Sem detalhe').trim()||'Sem detalhe';
  if(cat==='Matéria-prima')return String(e.description||e.subcategory||e.origin||e.person||'Sem detalhe').trim()||'Sem detalhe';
  return String(e.subcategory||e.description||e.person||e.origin||e.sourceType||'Sem detalhe').trim()||'Sem detalhe';
}
function detailGroups(list,category){
  const groups=Object.create(null);
  for(const e of list.filter(x=>String(x.category||'Sem categoria')===category)){
    const label=detailLabel(e),v=q(e.value),g=groups[label]||(groups[label]={label,total:0,realized:0,pending:0,count:0});
    g.total+=v;g.count++;if(String(e.status||'Previsto')==='Realizado')g.realized+=v;else g.pending+=v;
  }
  return Object.values(groups).sort((a,b)=>b.total-a.total||a.label.localeCompare(b.label,'pt-BR'));
}
function cashSummary(range,all=rangeRows(range)){let inTotal=0,outTotal=0,inReal=0,outReal=0;
  for(const e of all){const v=q(e.value),real=String(e.status||'Previsto')==='Realizado';if(e.flow==='Entrada'){inTotal+=v;if(real)inReal+=v}else if(e.flow==='Saída'){outTotal+=v;if(real)outReal+=v}}
  return {inTotal,outTotal,inReal,outReal,projected:inTotal-outTotal,realized:inReal-outReal};
}
function summarize(list){
  const groups=Object.create(null);let total=0,realized=0,pending=0;
  for(const e of list){const v=q(e.value),cat=String(e.category||'Sem categoria').trim()||'Sem categoria';total+=v;if(String(e.status||'Previsto')==='Realizado')realized+=v;else pending+=v;const g=groups[cat]||(groups[cat]={category:cat,total:0,realized:0,pending:0,count:0});g.total+=v;g.count++;if(String(e.status||'Previsto')==='Realizado')g.realized+=v;else g.pending+=v}
  return {total,realized,pending,count:list.length,categories:Object.values(groups).sort((a,b)=>b.total-a.total||a.category.localeCompare(b.category,'pt-BR'))};
}
function ensurePanel(){
  const page=document.getElementById('hubFinanceiro');if(!page)return null;
  let panel=document.getElementById('hlgbHubPeriodSummary');if(panel)return panel;
  panel=document.createElement('div');panel.id='hlgbHubPeriodSummary';panel.className='panel';
  const now=today(),month=now.slice(0,7),year=now.slice(0,4),week=isoWeek(now);
  panel.innerHTML='<h2>📊 Visão de despesas por período</h2><div class="sub">Veja matéria-prima, funcionários e qualquer outra categoria no curto ou longo prazo.</div>'+
    '<div class="toolbar" style="align-items:flex-end;flex-wrap:wrap;margin-top:10px">'+
    '<div class="field"><label>Visão</label><select id="hlgbHubPeriodMode" onchange="hlgbHubPeriodModeChange()"><option value="week">Semanal</option><option value="month" selected>Mensal</option><option value="year">Anual</option></select></div>'+
    '<div class="field"><label for="hlgbHubPeriodBasis">Agrupar por</label><select id="hlgbHubPeriodBasis" onchange="hlgbHubPeriodRender()"><option value="entry">Data do lançamento</option><option value="settlement">Data da realização</option></select></div>'+ 
    '<div class="field" id="hlgbHubPeriodWeekWrap" style="display:none"><label>Semana</label><input id="hlgbHubPeriodWeek" type="week" value="'+week+'" onchange="hlgbHubPeriodRender()"></div>'+
    '<div class="field" id="hlgbHubPeriodMonthWrap"><label>Mês</label><input id="hlgbHubPeriodMonth" type="month" value="'+month+'" onchange="hlgbHubPeriodRender()"></div>'+
    '<div class="field" id="hlgbHubPeriodYearWrap" style="display:none"><label>Ano</label><input id="hlgbHubPeriodYear" type="number" min="2020" max="2100" value="'+year+'" onchange="hlgbHubPeriodRender()"></div>'+
    '</div><div id="hlgbHubPeriodLabel" class="sub"></div><details id="hlgbHubMissingDates" class="panel" hidden><summary>Conferir lançamentos sem data de realização</summary><p data-missing-count class="sub"></p><div class="toolbar"><label>Escopo <select id="hlgbHubMissingScope"><option value="all">Toda a base visível</option><option value="period">Lançados no período selecionado</option></select></label><label>Buscar <input id="hlgbHubMissingSearch" type="search" placeholder="Descrição, ID, categoria..."></label></div><div data-missing-results></div><div class="toolbar"><button type="button" data-missing-prev class="secondary">Anteriores</button><button type="button" data-missing-next class="secondary">Próximos</button></div></details><div id="hlgbHubPeriodCards" class="cards" style="margin-top:10px"></div><div id="hlgbHubActualMethods10005" style="margin-top:10px"></div><div id="hlgbHubPeriodPie" style="margin-top:14px"></div><div id="hlgbHubPeriodTable" style="margin-top:10px"></div><div id="hlgbHubPeriodDetail" style="margin-top:14px"></div>';
  const missing=panel.querySelector('#hlgbHubMissingDates'),scope=missing.querySelector('#hlgbHubMissingScope'),searchBox=missing.querySelector('#hlgbHubMissingSearch');
  const refreshMissing=()=>renderMissingDates(rows(),selectedRange(),document.getElementById('hlgbHubPeriodBasis')?.value||'entry');
  scope.value=missingScope;searchBox.value=missingSearch;scope.onchange=()=>{missingScope=scope.value;missingOffset=0;refreshMissing()};searchBox.oninput=()=>{missingSearch=searchBox.value;missingOffset=0;refreshMissing()};missing.querySelector('[data-missing-prev]').onclick=()=>{missingOffset=Math.max(0,missingOffset-25);refreshMissing()};missing.querySelector('[data-missing-next]').onclick=()=>{missingOffset+=25;refreshMissing()};
  const search=document.getElementById('hubSearchPanel9248');if(search?.parentNode)search.parentNode.insertBefore(panel,search.nextSibling);else page.appendChild(panel);
  return panel;
}
function modeChange(){
  const mode=document.getElementById('hlgbHubPeriodMode')?.value||'month';
  const show=(id,on)=>{const e=document.getElementById(id);if(e)e.style.display=on?'':'none'};
  show('hlgbHubPeriodWeekWrap',mode==='week');show('hlgbHubPeriodMonthWrap',mode==='month');show('hlgbHubPeriodYearWrap',mode==='year');render();
}
function render(){
  if(!ensurePanel())return;
  const range=selectedRange(),source=rows(),basis=document.getElementById('hlgbHubPeriodBasis')?.value||'entry';
  const all=rangeRows(range,basis,source),list=all.filter(e=>e.flow==='Saída'),s=summarize(list),cash=cashSummary(range,all);
  const label=document.getElementById('hlgbHubPeriodLabel');if(label)label.textContent=range?range.label+' · '+range.start+' até '+range.end:'Selecione um período válido.';
  if(label && range && basis==='settlement'){
    const missing=rangeRows(range,'entry',source).filter(entry=>entry.status==='Realizado' && !settlementDate(entry) && (entry.flow==='Entrada'||entry.flow==='Saída')).length;
    label.textContent+=' · Entradas e saídas com data de realização confirmada.';
    if(missing)label.textContent+=' Lançamentos realizados com data de lançamento neste período e sem data de realização válida: '+missing+'.';
  }
  renderMissingDates(source,range,basis);
  const cards=document.getElementById('hlgbHubPeriodCards');
  if(cards)cards.innerHTML=
    '<div class="card"><small>Total de despesas</small><strong>'+moneySafe(s.total)+'</strong></div>'+
    '<div class="card"><small>Entradas</small><strong>'+moneySafe(cash.inTotal)+'</strong></div>'+
    '<div class="card"><small>Resultado realizado</small><strong>'+(cash.realized>=0?'+ ':'- ')+moneySafe(Math.abs(cash.realized))+'</strong><div class="sub">'+(cash.realized>=0?'Lucro/sobra':'Déficit')+'</div></div>'+
    (basis==='settlement'?'':'<div class="card"><small>Resultado previsto</small><strong>'+(cash.projected>=0?'+ ':'- ')+moneySafe(Math.abs(cash.projected))+'</strong><div class="sub">'+(cash.projected>=0?'Lucro/sobra':'Déficit')+'</div></div>')+
    '<div class="card"><small>Lançamentos de saída</small><strong>'+s.count.toLocaleString('pt-BR')+'</strong></div>'+
    '<div class="card"><small>Categorias</small><strong>'+s.categories.length.toLocaleString('pt-BR')+'</strong></div>';
  const methodBox=document.getElementById('hlgbHubActualMethods10005'),methodApi=window.hlgbHubPayrollPaidDate9515;
  if(methodBox){const groups=typeof methodApi?.actualMethods==='function'?methodApi.actualMethods(rangeRows(range,'settlement',source)):[];methodBox.innerHTML=groups.length?'<div class="panel"><h3>Formas efetivas de pagamento e recebimento</h3><div class="sub">Somente realizados pela data efetiva. Formas aceitas ou previstas não comprovam o meio utilizado.</div><div style="overflow:auto"><table><thead><tr><th>Forma</th><th>Recebido</th><th>Pago</th></tr></thead><tbody>'+groups.map(g=>'<tr><td>'+escSafe(g.method)+'</td><td>'+moneySafe(g.inCents/100)+'</td><td>'+moneySafe(g.outCents/100)+'</td></tr>').join('')+'</tbody></table></div></div>':''}
  const pie=document.getElementById('hlgbHubPeriodPie');
  if(pie){
    if(!s.total)pie.innerHTML='';
    else{
      let acc=0;const stops=[];
      s.categories.forEach((g,i)=>{const pct=g.total/s.total*100,start=acc,end=acc+pct,shade='hsl('+(i*47%360)+' 65% 55%)';stops.push(shade+' '+start.toFixed(2)+'% '+end.toFixed(2)+'%');g.pct=pct;g.shade=shade;acc=end});
      pie.innerHTML='<div class="panel" style="background:#fff"><h3 style="margin-top:0">Distribuição das despesas</h3><div style="display:flex;gap:24px;align-items:center;flex-wrap:wrap"><div style="width:220px;height:220px;border-radius:50%;background:conic-gradient('+stops.join(',')+');box-shadow:inset 0 0 0 1px #0001"></div><div style="min-width:280px;flex:1">'+s.categories.map(g=>'<div style="display:flex;justify-content:space-between;gap:12px;margin:5px 0"><span><i style="display:inline-block;width:12px;height:12px;border-radius:3px;background:'+g.shade+';margin-right:6px"></i>'+escSafe(g.category)+'</span><b>'+g.pct.toLocaleString('pt-BR',{maximumFractionDigits:1})+'% · '+moneySafe(g.total)+'</b></div>').join('')+'</div></div></div>';
    }
  }
  const box=document.getElementById('hlgbHubPeriodTable');if(!box)return;
  if(!s.categories.length){box.innerHTML='<div class="empty">Nenhuma despesa encontrada nesse período.</div>';document.getElementById('hlgbHubPeriodDetail').innerHTML='';return}
  const body=s.categories.map(g=>'<tr><td><button type="button" class="linklike hlgbHubCatBtn" data-cat="'+escSafe(g.category)+'"><b>'+escSafe(g.category)+'</b></button></td><td>'+g.count.toLocaleString('pt-BR')+'</td><td>'+moneySafe(g.realized)+'</td><td>'+moneySafe(g.pending)+'</td><td><b>'+moneySafe(g.total)+'</b></td><td>'+(s.total>0?(g.total/s.total)*100:0).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%</td></tr>').join('');
  box.innerHTML='<div style="overflow:auto"><table><thead><tr><th>Categoria</th><th>Lançamentos</th><th>Realizado</th><th>Previsto</th><th>Total</th><th>% das despesas</th></tr></thead><tbody>'+body+'</tbody></table></div><div class="sub">Clique em uma categoria para ver onde o dinheiro foi gasto.</div>';
  box.querySelectorAll('.hlgbHubCatBtn').forEach(b=>b.onclick=()=>renderDetail(b.dataset.cat,range,list,s.total));
}
function renderDetail(category,range,list,totalExpenses){
  const detail=document.getElementById('hlgbHubPeriodDetail');if(!detail)return;
  const groups=detailGroups(list,category),catTotal=groups.reduce((a,g)=>a+g.total,0);
  if(!groups.length){detail.innerHTML='';return}
  const rowsHtml=groups.map((g,i)=>'<tr><td>'+(i+1)+'</td><td><b>'+escSafe(g.label)+'</b></td><td>'+g.count+'</td><td>'+moneySafe(g.realized)+'</td><td>'+moneySafe(g.pending)+'</td><td><b>'+moneySafe(g.total)+'</b></td><td>'+(catTotal>0?(g.total/catTotal)*100:0).toLocaleString('pt-BR',{maximumFractionDigits:1})+'%</td></tr>').join('');
  detail.innerHTML='<div class="panel" style="background:#fff8fb"><h3 style="margin-top:0">Onde foi gasto — '+escSafe(category)+'</h3><div class="sub">Do maior para o menor no período selecionado. Esta categoria representa '+((catTotal/Math.max(1,totalExpenses))*100).toLocaleString('pt-BR',{maximumFractionDigits:1})+'% das despesas.</div><div style="overflow:auto;margin-top:10px"><table><thead><tr><th>#</th><th>Subcategoria / destino</th><th>Lançamentos</th><th>Realizado</th><th>Previsto</th><th>Total</th><th>% da categoria</th></tr></thead><tbody>'+rowsHtml+'</tbody></table></div></div>';
}
window.hlgbHubPeriodModeChange=modeChange;window.hlgbHubPeriodRender=render;
window.hlgbHubPeriodSummary={weekRange,monthRange,yearRange,rangeRows,expenseRows,incomeRows,summarize,detailLabel,detailGroups,cashSummary,render,renderDetail,missingSettlementDates};
let renderTimer=null;function scheduleRender(){const page=document.getElementById('hubFinanceiro');if(document.hidden||!page?.classList?.contains('active')||window.__HLGB_AUTH_READY!==true||renderTimer!==null)return;renderTimer=setTimeout(()=>{renderTimer=null;if(!document.hidden&&window.__HLGB_AUTH_READY===true&&document.getElementById('hubFinanceiro')?.classList?.contains('active'))render()},0)}
const old=window.renderHubFinance;if(typeof old==='function'&&!old.__hlgbPeriodSummaryV2){const w=function(){const r=old.apply(this,arguments);scheduleRender();return r};w.__hlgbPeriodSummaryV1=true;w.__hlgbPeriodSummaryV2=true;w.__original=old;window.renderHubFinance=w}
function boot(){try{scheduleRender()}catch(e){console.warn('[HLGB hub period]',e)}}
window.addEventListener?.('hlgb:logout',()=>{if(renderTimer!==null)clearTimeout(renderTimer);renderTimer=null;missingOffset=0;missingSearch='';missingScope='all'});
try{if(typeof hlgbAfterLogin==='function')hlgbAfterLogin(()=>setTimeout(boot,800),0)}catch(e){}
setTimeout(boot,1400);
window.HLGB_HUB_PERIOD_SUMMARY_GUARD=V;
console.info('[HLGB] visão financeira por período v2 com detalhamento e pizza ativa');
})();