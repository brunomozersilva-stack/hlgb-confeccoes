/* HLGB v93.30 — correção isolada da renderização de Produção */
(function(){
'use strict';
const V='93.30';
if(window.HLGB_PRODUCTION_RENDER_FIX_9330)return;
window.HLGB_PRODUCTION_RENDER_FIX_9330=V;
function fixedRenderProduction(){
  const el=document.getElementById('productionTable');if(!el)return;
  const source=typeof db!=='undefined'?db:window.db;
  if(!source||!Array.isArray(source.production)){el.innerHTML='<div role="alert" class="sub">Dados de produção ainda não disponíveis. Confira a sincronização.</div>';return}
  const escapeText=v=>String(v??'').replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
  const makeTable=(headers,rows)=>typeof table==='function'?table(headers,rows):'<div style="overflow-x:auto"><table><thead><tr>'+headers.map(x=>'<th>'+escapeText(x)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(x=>'<td>'+x+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>';
  const safeId=v=>escapeText(JSON.stringify(typeof v==='number'&&Number.isFinite(v)?v:String(v??'')));
  const f=document.getElementById('prodFilter')?.value||'';
  let invalidRows9916=0;
  const arr=source.production.filter(p=>{
    if(!p||typeof p!=='object'||Array.isArray(p)){invalidRows9916++;return false}
    try{const doneByQty=(+p.planned||0)>0&&(+p.done||0)>=(+p.planned||0);return !doneByQty&&!(typeof hlgbProductionDone9196==='function'&&hlgbProductionDone9196(p))&&(!f||p.stage===f)}
    catch(e){return !((+p.planned||0)>0&&(+p.done||0)>=(+p.planned||0))&&(!f||p.stage===f)}
  });
  const rows=arr.map(p=>{
    const ord=typeof getOrderByProduction==='function'?getOrderByProduction(p):null;
    return [
      escapeText(p.op||'-'),
      escapeText(p.client||ord?.client||'-'),
      escapeText(ord&&typeof orderProductSummary==='function'?orderProductSummary(ord):(p.product||'-')),
      (+p.planned||0).toLocaleString('pt-BR'),
      (+p.done||0).toLocaleString('pt-BR'),
      Math.max(0,(+p.planned||0)-(+p.done||0)).toLocaleString('pt-BR'),
      escapeText(typeof productionDestinationName==='function'?productionDestinationName(p):'-'),
      p.sentToFactionAt&&typeof fmtDate==='function'?fmtDate(p.sentToFactionAt):'-',
      p.factionDueDate&&typeof fmtDate==='function'?fmtDate(p.factionDueDate):'-',
      typeof priorityBadge==='function'?priorityBadge(ord?.priority||'Padrão'):escapeText(ord?.priority||'Padrão'),
      `<span class="badge">${escapeText(p.stage||'Aguardando produção')}</span>`,
      `${ord?`<button type="button" class="secondary" onclick="viewOrderDetails(${safeId(ord.id)})">Ver pedido</button> `:''}<button type="button" class="secondary" onclick="openProductionDestination(${safeId(p.id)})">Definir local</button> ${typeof window.splitProduction==='function'?`<button type="button" class="secondary" onclick="splitProduction(${safeId(p.id)})">↔ Dividir produção</button> `:''}<button type="button" class="secondary" onclick="advanceProd(${safeId(p.id)})">+ produção</button>`
    ];
  });
  el.innerHTML=(invalidRows9916?'<div role="alert" class="sub">'+invalidRows9916+' registro(s) de produção com formato inválido. Não foram excluídos; confira no Auditor.</div>':'')+(rows.length
    ? makeTable(['OP','Cliente','Produto','Planejado','Produzido','Falta','Local de produção','Enviado em','Previsão entrega','Prioridade','Etapa','Ações'],rows)
    : '<div class="empty">Nenhum corte finalizado aguardando produção.</div>');
}
function install(){
  if(typeof window.renderProduction!=='function')return false;
  const seen=new Set(),queue=[window.renderProduction];while(queue.length){const fn=queue.pop();if(typeof fn!=='function'||seen.has(fn))continue;seen.add(fn);if(fn===fixedRenderProduction||fn.__hlgb9330)return true;if(seen.size>=96)return false;for(const key of ['__original','__hlgb9307Original','__hlgb9320Original','__hlgb955Original','__hlgbReliableOriginal','__hlgbRecordIntegrityOriginal'])if(typeof fn[key]==='function')queue.push(fn[key])}
  fixedRenderProduction.__hlgb9330=true;
  fixedRenderProduction.__original=window.renderProduction;
  window.renderProduction=fixedRenderProduction;
  return true;
}
function stamp(){try{const cur=Number(window.HLGB_RELEASE_VERSION)||0;if(cur<93.30){window.HLGB_RELEASE_VERSION=V;const l=document.querySelector('#appShell .logo small');if(l)l.textContent='v'+V}}catch(e){}}
function loadVisualLauncher(){
  try{
    if(window.HLGB_VISUAL_TEST_LAUNCHER_9331||document.getElementById('hlgbVisualLauncherScript9331'))return;
    const s=document.createElement('script');
    s.id='hlgbVisualLauncherScript9331';
    s.async=true;
    s.src='./release-visual-test-launcher-v9331.js?fresh='+Date.now();
    document.head.appendChild(s);
  }catch(e){console.warn('[HLGB] lançador do teste visual',e)}
}
function boot(){install();stamp();loadVisualLauncher();let n=0,t=setInterval(()=>{n++;install();if(n>=20)clearInterval(t)},250);window.hlgbProductionRenderFix9330={version:V,install}}
// Install the synchronous renderer before later visibility wrappers capture the legacy implementation. No rendering or data access at install time.
install();
if(typeof window.hlgbAfterLogin==='function')window.hlgbAfterLogin(()=>setTimeout(boot,50),0);else if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',boot,{once:true});else boot();
console.info('[HLGB] v'+V+' correção de renderização da Produção ativa');
})();