/* HLGB v92.50 — pacote operacional: revenda, utilidades, rotas, etiquetas, embalagem e regularização */
(function(){
'use strict';
const V='95.34-route-safe';
try{const cur=parseFloat(String(window.HLGB_RELEASE_VERSION||'0').replace(/[^0-9.]/g,''))||0;if(cur<=92.50)window.HLGB_RELEASE_VERSION='92.50'}catch(e){}
const sid=v=>String(v??''), q=v=>Math.max(0,Number(v)||0);
const escSafe=v=>typeof esc==='function'?esc(v):sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const moneySafe=v=>{try{return Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})}catch(e){return 'R$ '+Number(v||0).toFixed(2)}};
const clone=v=>{try{return structuredClone(v)}catch(e){return JSON.parse(JSON.stringify(v))}};
const today=()=>{const d=new Date();return d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')};
const arr=n=>{try{db[n]=Array.isArray(db[n])?db[n]:[];return db[n]}catch(e){return []}};
function upsertLocal(module,row){const a=arr(module),i=a.findIndex(x=>sid(x?.id)===sid(row?.id));if(i>=0)a[i]=clone(row);else a.push(clone(row));try{localSaveOnly()}catch(e){}}
async function saveRow(module,row,deleted=false){
  if(typeof cloudEnsureFreshSession==='function')await cloudEnsureFreshSession(false);
  if(typeof window.hlgbRecordSaveWithRetry!=='function')throw new Error('A gravação multiusuário não está disponível.');
  const r=await window.hlgbRecordSaveWithRetry(module,sid(row.id),clone(row),!!deleted);
  if(!r||r.applied!==true)throw new Error(r?.reason||'A nuvem não confirmou a alteração.');
  if(deleted){const a=arr(module),i=a.findIndex(x=>sid(x?.id)===sid(row.id));if(i>=0)a.splice(i,1);try{localSaveOnly()}catch(e){};return true}
  const confirmed=r.data||row;upsertLocal(module,confirmed);return confirmed;
}
/* v95.34: comprovante de gravação de rota, SOMENTE LEITURA.
   Quando o POST expira, não significa necessariamente que o banco recusou:
   verificar o registro com o mesmo id antes de afirmar sucesso/falha. */
function routeFingerprint9534(route){
 const stable=x=>Array.isArray(x)?x.map(stable):
  (x&&typeof x==='object')?Object.fromEntries(Object.keys(x).sort().filter(k=>x[k]!==undefined).map(k=>[k,stable(x[k])])):x;
 return JSON.stringify(stable({date:route?.date||'',driver:route?.driver||'',
  status:route?.status||'',notes:route?.notes||'',stops:Array.isArray(route?.stops)?route.stops:[]}));
}
async function routeRemoteProof9534(row){
 if(typeof cloudRequest!=='function')throw new Error('Consulta remota indisponível.');
 const id=sid(row?.id),actor=routeActor9919(),auth=window.__HLGB_AUTH_READY;
 if(!id.trim()||auth===false)throw Error('Identidade da rota ou sessão indisponível.');
 const path='hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.routePlans&entity_id=eq.'+
  encodeURIComponent(id)+'&limit=2';
 const result=await cloudRequest(path,{method:'GET'});
 if(routeActor9919()!==actor||window.__HLGB_AUTH_READY!==auth)throw Error('Sessão alterada durante a conferência da rota.');
 if(!Array.isArray(result)||result.length>1)throw Error('Consulta da rota retornou resposta inválida ou ambígua.');
 if(!result.length)return {status:'missing'};
 const remote=result[0],revision=Number(remote?.revision);
 if(!remote||sid(remote.entity_id)!==id||(remote.module!=null&&remote.module!=='routePlans')||
  !Number.isSafeInteger(revision)||revision<1||!Object.prototype.hasOwnProperty.call(remote,'deleted_at'))return {status:'invalid'};
 // A tombstone is not absence: do not let a retry recreate a deleted route.
 if(remote.deleted_at!==null){
  if(typeof remote.deleted_at!=='string'||!Number.isFinite(Date.parse(remote.deleted_at)))return {status:'invalid'};
  return {status:'deleted',revision};
 }
 if(!remote.data||typeof remote.data!=='object'||Array.isArray(remote.data)||sid(remote.data.id)!==id)return {status:'invalid'};
 if(routeFingerprint9534(remote.data)!==routeFingerprint9534(row))
  return {status:'different',revision};
 return {status:'confirmed',data:remote.data,revision};
}
function routeStatus9534(message,kind='warn'){
 const el=document.getElementById('opsRouteCloudStatus9534');
 if(el){el.textContent=message;el.style.color=kind==='ok'?'#186b39':'#9a5312'}
}
function routeCollect9534(base,draftId,createdAt){
 const els=[...document.querySelectorAll('#opsRouteStops .ops-route-stop')];
 if(!els.length)throw new Error('Adicione pelo menos uma parada.');
 const locs=routeLocations(),stops=[],selectedReturns9986=new Set();
 for(const [i,el] of els.entries()){
  const sel=sid(el.querySelector('.ops-route-loc')?.value);
  const loc=routeResolveLocation9778(el.querySelector('.ops-route-loc'),locs);
  if(!loc)throw new Error('Escolha a facção ou confecção da parada '+(i+1)+'.');
  if(el.dataset.routeLocationKey9534!==sid(loc.type)+'|'+sid(loc.id))throw new Error('A lista de locais mudou. Confira novamente a parada '+(i+1)+'.');
  const items=[...el.querySelectorAll('[data-route-item9249]')].map(x=>({
    key:x.dataset.key||'',line:x.dataset.line||'',
    direction:x.dataset.direction==='pickup'?'pickup':'carry',source:x.dataset.source||'',
    productionId:x.dataset.productionId||'',orderId:x.dataset.orderId||'',
    productId:x.dataset.productId||''}));
  const carry=routeLines9249(el.querySelector('.ops-route-carry')?.value),pickup=routeLines9249(el.querySelector('.ops-route-pickup')?.value);
  const saved=el.__routeSaved9683,sameSaved=saved&&sid(saved.locationId)===sid(loc.id)&&sid(saved.type)===sid(loc.type);
  // Preserve saved item identities even if the current browser no longer has
  // those production rows. Text remains the authority for the printed route.
  if(sameSaved&&Array.isArray(saved.routeItems)){
   const keys=new Set(items.map(x=>sid(x.key)));
   for(const old of saved.routeItems)if(old?.key&&!keys.has(sid(old.key))){items.push(clone(old));keys.add(sid(old.key))}
  }
  for(const [key,line] of el.__returnKnown9985||[]){if(!items.some(x=>x.key===key)&&(carry.includes(line)||pickup.includes(line)))items.push({key,line,direction:pickup.includes(line)?'pickup':'carry',source:'faction-return',productionId:'',orderId:'',productId:''})}
  const historicalRoute9986=!!base&&/^conclu[ií]d[ao]$|^cancelad[ao]$/i.test(sid(base.status))&&/^conclu[ií]d[ao]$|^cancelad[ao]$/i.test(sid(document.getElementById('opsRouteStatus')?.value));
  for(const item of items){
   if(item.source!=='faction-return'||(!carry.includes(item.line)&&!pickup.includes(item.line)))continue;
   if(selectedReturns9986.has(item.key)&&!historicalRoute9986)throw Error('A mesma devolução consta em duas paradas. Retire a duplicação da rota.');
   selectedReturns9986.add(item.key);
   if(!historicalRoute9986&&(!el.__returnVerified9986||!el.__returnPending9986?.has(item.key)))throw Error('Devolução não confirmada como pendente na parada '+(i+1)+'. Atualize devoluções e retire itens já concluídos ou cancelados.');
  }
  const writeoffs=routeWriteoffIndex9733();
  for(const item of items){const inCarry=carry.includes(item.line),inPickup=pickup.includes(item.line);if((inCarry||inPickup)&&routeWrittenOff9733(item,writeoffs)&&(!base||!/^conclu[ií]d[ao]$|^cancelad[ao]$/i.test(sid(base.status))||!/^conclu[ií]d[ao]$|^cancelad[ao]$/i.test(sid(document.getElementById('opsRouteStatus')?.value))))throw Error('A parada '+(i+1)+' contém item já baixado operacionalmente: '+sid(item.line)+'. Retire esta linha de LEVAR/BUSCAR; o histórico permanece preservado.');if(inCarry&&inPickup)throw new Error('O mesmo item está em LEVAR e BUSCAR na parada '+(i+1)+'. Confira a direção.');if(item.source==='faction-return'&&((inCarry&&item.direction!=='carry')||(inPickup&&item.direction!=='pickup')))throw Error('A direção da devolução é fixa. Confira a nota da parada '+(i+1)+'.');if(inCarry)item.direction='carry';else if(inPickup)item.direction='pickup'}
  stops.push({...(sameSaved?clone(saved):{}),order:i+1,type:loc.type,locationId:loc.id,name:loc.name,
    address:loc.address,phone:loc.phone,carry,pickup,
    routeItems:items,notes:el.querySelector('.ops-route-note')?.value?.trim()||''});
 }
 return {...(base||{}),id:draftId,
  date:document.getElementById('opsRouteDate')?.value||today(),
  driver:document.getElementById('opsRouteDriver')?.value?.trim()||'',
  status:document.getElementById('opsRouteStatus')?.value||'Planejada',
  notes:document.getElementById('opsRouteGeneral')?.value?.trim()||'',
  stops,updatedAt:new Date().toISOString(),createdAt};
}

function activate(id,btn,render){
  document.querySelectorAll('.page').forEach(x=>x.classList.remove('active'));
  const p=document.getElementById(id);if(!p)return false;p.classList.add('active');
  document.querySelectorAll('#nav button').forEach(x=>x.classList.remove('active'));if(btn){btn.classList.add('active');try{openParentNavGroup(btn)}catch(e){}}
  try{render?.()}catch(e){console.warn('[HLGB '+V+'] render '+id,e)}
  return true;
}
function ensureStyle(){
 if(document.getElementById('hlgbOpsStyle9249'))return;
 const st=document.createElement('style');st.id='hlgbOpsStyle9249';
 st.textContent='.ops-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.ops-card{border:1px solid var(--line);border-radius:12px;padding:14px;background:#fff}.ops-actions{display:flex;gap:7px;flex-wrap:wrap}.ops-table{overflow:auto}.ops-route-stop{border:1px solid var(--line);border-radius:12px;padding:12px;margin:10px 0;background:#fff}.ops-muted{color:var(--muted);font-size:12px}.ops-label-grid{display:grid;gap:3mm}.ops-label{border:.3mm solid #444;box-sizing:border-box;padding:3mm;display:flex;flex-direction:column;justify-content:center;overflow:hidden;background:#fff;color:#111}.ops-label b{font-size:12px}.ops-label span{font-size:11px;line-height:1.25}.ops-float-assistant{position:fixed!important;right:16px!important;bottom:16px!important;z-index:9998!important;box-shadow:0 8px 24px #0003!important;font-weight:800!important}.ops-pack-status{white-space:nowrap}@media(max-width:700px){.ops-float-assistant{right:10px!important;bottom:10px!important;padding:13px!important}.ops-float-assistant .ops-long{display:none}.ops-grid{grid-template-columns:1fr}}@media print{body>*:not(#hlgbPrintRoot9249){display:none!important}#hlgbPrintRoot9249{display:block!important}.ops-label{break-inside:avoid;page-break-inside:avoid}}';
 document.head.appendChild(st);
}
function ensurePages(){
 const main=document.querySelector('#appShell main')||document.querySelector('main');if(!main)return;
 const pages=[
  ['utilidades9249','Utilidades','Rotas, etiquetas e ferramentas rápidas.'],
  ['rotas9249','Rotas de busca e entrega','Monte a rota do dia e imprima a folha geral + checklists por local.'],
  ['etiquetas9249','Etiquetas A4','Crie várias etiquetas para pessoas/modelos na mesma impressão.'],
  ['embalagem9249','Embalagem','Atribua modelo, cliente e quantidade para cada embaladeira.'],
  ['etiquetasEmb9249','Etiquetas de embalagem','Associe o modelo de etiqueta correto a cada cliente + produto.'],
  ['regularizacao9249','Regularização histórica','Atualize notas/entregas antigas sem atribuir cortador quando o corte já aconteceu.']
 ];
 pages.forEach(([id,t,sub])=>{if(document.getElementById(id))return;const s=document.createElement('section');s.id=id;s.className='page';s.innerHTML='<h1>'+t+'</h1><div class="sub">'+sub+'</div><div id="'+id+'Host" style="margin-top:14px"></div>';main.appendChild(s)});
}
function ensureNav(){
 const nav=document.getElementById('nav');if(!nav)return;
 if(!document.getElementById('opsUtilNav9249')){
   const g=document.createElement('div');g.className='nav-group';g.id='opsUtilNav9249';
   g.innerHTML='<button type="button" class="nav-group-title" onclick="toggleNavGroup(this)">🧰 <span>Utilidades</span><b>⌄</b></button><div class="nav-submenu"><button id="opsUtilHome9249">Visão geral</button><button id="opsRouteNav9249">Rotas de busca e entrega</button><button id="opsLabelNav9249">Etiquetas A4</button><button id="opsPackLabelNav9249">Etiquetas de embalagem</button><button id="opsHistNav9249">Regularização histórica</button></div>';
   const sys=[...nav.querySelectorAll('.nav-group')].find(x=>x.querySelector('.nav-group-title span')?.textContent==='Sistema');if(sys)nav.insertBefore(g,sys);else nav.appendChild(g);
   g.querySelector('#opsUtilHome9249').onclick=function(){activate('utilidades9249',this,renderUtilities)};
   g.querySelector('#opsRouteNav9249').onclick=function(){activate('rotas9249',this,renderRoutes)};
   g.querySelector('#opsLabelNav9249').onclick=function(){activate('etiquetas9249',this,renderLabels)};
   g.querySelector('#opsPackLabelNav9249').onclick=function(){activate('etiquetasEmb9249',this,renderLabelTemplates)};
   g.querySelector('#opsHistNav9249').onclick=function(){activate('regularizacao9249',this,renderHistorical)};
 }
 if(!document.getElementById('opsPackagingNav9249')){
   const prod=[...nav.querySelectorAll('.nav-group')].find(x=>x.querySelector('.nav-group-title span')?.textContent==='Produção');
   const sub=prod?.querySelector('.nav-submenu');if(sub){const b=document.createElement('button');b.id='opsPackagingNav9249';b.textContent='📦 Embalagem';b.onclick=function(){activate('embalagem9249',b,renderPackaging)};sub.appendChild(b)}
 }
}

/* ---------- REVENDA ---------- */
function resaleCatalog(){const out=[];arr('suppliers').forEach(s=>(s.resaleProducts||[]).forEach(p=>out.push({s,p})));return out}
function renderResaleEnhanced(){
 try{window.hlgbRenderResale9224?.()}catch(e){}
 const box=document.getElementById('resalePanel9224');if(!box)return;
 const head=box.querySelector('.toolbar');if(head&&!document.getElementById('opsResaleGroup9249')){
   const b=document.createElement('button');b.id='opsResaleGroup9249';b.className='primary';b.textContent='🧺 Venda agrupada';b.onclick=openGroupedResale;head.appendChild(b);
 }
 box.querySelectorAll('tbody tr').forEach(tr=>{
   const tds=tr.querySelectorAll('td');if(tds.length<8||tr.querySelector('.ops-delete-resale'))return;
   const name=tds[1]?.querySelector('b')?.textContent?.trim(),sup=tds[0]?.textContent?.trim();if(!name||!sup)return;
   const hit=resaleCatalog().find(x=>sid(x.s?.name).trim()===sup&&sid(x.p?.name).trim()===name);if(!hit)return;
   const b=document.createElement('button');b.type='button';b.className='danger ops-delete-resale';b.textContent='Excluir';b.onclick=()=>deleteResale(hit.s.id,hit.p.id);tds[7].append(' ',b);
 });
}
async function deleteResale(sid0,pid){
 const s=arr('suppliers').find(x=>sid(x.id)===sid(sid0));if(!s)return;
 const p=(s.resaleProducts||[]).find(x=>sid(x.id)===sid(pid));if(!p)return;
 const used=arr('noteQueue').some(x=>sid(x.resaleProductId)===sid(pid))||arr('projectionInvoices').some(inv=>(inv.items||[]).some(i=>sid(i.resaleProductId)===sid(pid)));
 if(used&&!confirm('Este produto já possui histórico de venda. Excluir do catálogo? O histórico das notas será preservado.'))return;
 if(!used&&!confirm('Excluir '+(p.name||'este produto')+' da revenda?'))return;
 const next=clone(s);next.resaleProducts=(next.resaleProducts||[]).filter(x=>sid(x.id)!==sid(pid));next.updatedAt=new Date().toISOString();
 try{await saveRow('suppliers',next);renderResaleEnhanced()}catch(e){alert('Não foi possível excluir: '+(e?.message||e))}
}
function openGroupedResale(){
 const cat=resaleCatalog().filter(x=>x.p?.active!==false);if(!cat.length){alert('Cadastre produtos de revenda primeiro.');return}
 const clients=arr('clients').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR'));
 const cOpts=clients.map(c=>'<option value="'+escSafe(c.id)+'">'+escSafe(c.name||'Cliente')+'</option>').join('');
 const rows=cat.map((x,i)=>'<tr><td><input class="ops-rg-use" data-i="'+i+'" type="checkbox"></td><td>'+escSafe(x.s.name||'')+'</td><td><b>'+escSafe(x.p.name||'')+'</b></td><td><input class="ops-rg-qty" data-i="'+i+'" type="number" min="0" step="1" value="0" style="width:80px"></td><td><input class="ops-rg-price" data-i="'+i+'" type="number" min="0" step=".01" value="'+q(x.p.salePrice).toFixed(2)+'" style="width:100px"></td></tr>').join('');
 openModal('Venda agrupada de mercadorias de terceiros','<div class="grid"><div class="field"><label>Cliente</label><select id="opsRgClient9249">'+cOpts+'</select></div><div class="field"><label>Data</label><input id="opsRgDate9249" type="date" value="'+today()+'"></div></div><div class="ops-table"><table><thead><tr><th></th><th>Fornecedor</th><th>Produto</th><th>Qtd.</th><th>Preço/peça</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="sub">Os itens entram juntos na Montagem de Notas e podem ser faturados na mesma nota que produtos da própria confecção, desde que sejam do mesmo cliente.</div><button class="primary modalSave">Enviar itens para Montagem de Notas</button>',async()=>{
  const c=clients.find(x=>sid(x.id)===sid(document.getElementById('opsRgClient9249')?.value)),date=document.getElementById('opsRgDate9249')?.value||today();if(!c)return alert('Escolha o cliente.');
  const chosen=[];document.querySelectorAll('.ops-rg-use:checked').forEach(cb=>{const i=+cb.dataset.i,x=cat[i],qty=Math.floor(q(document.querySelector('.ops-rg-qty[data-i="'+i+'"]')?.value)),price=q(document.querySelector('.ops-rg-price[data-i="'+i+'"]')?.value);if(x&&qty>0)chosen.push({x,qty,price})});
  if(!chosen.length)return alert('Marque pelo menos um produto e informe a quantidade.');
  const btn=document.querySelector('#modal .modalSave');if(btn){btn.disabled=true;btn.textContent='Salvando…'}
  try{
    for(const z of chosen){const id='resale-'+Date.now()+'-'+Math.floor(Math.random()*900000);await saveRow('noteQueue',{id,clientId:c.id,clientName:c.name,productId:null,productName:z.x.p.name,resaleProductId:z.x.p.id,supplierId:z.x.s.id,supplierName:z.x.s.name,qty:z.qty,remainingQty:z.qty,unitPrice:z.price,unitCost:q(z.x.p.costPrice),deliveryDate:date,source:'Revenda',sourceType:'resale',status:'Aguardando',createdAt:new Date().toISOString()})}
    closeModal();try{window.renderNoteQueue9202?.()}catch(e){};renderResaleEnhanced();alert(chosen.length+' produto(s) enviados para a mesma montagem de nota de '+c.name+'.');
  }catch(e){if(btn){btn.disabled=false;btn.textContent='Enviar itens para Montagem de Notas'}alert('Falha ao salvar: '+(e?.message||e))}
 });
}
function installResaleFix(){
 const old=window.newResaleProduct9224;if(typeof old!=='function'||old.__ops9249)return;
 const w=function(){
   const suppliers=arr('suppliers');if(!suppliers.length){alert('Cadastre primeiro o fornecedor usando + Novo fornecedor.');return}
   const opts=suppliers.map(s=>'<option value="'+escSafe(s.id)+'">'+escSafe(s.name||'Fornecedor')+'</option>').join('');
   openModal('Cadastrar produto para revenda','<div class="grid"><div class="field"><label>Fornecedor</label><select id="opsResSupplier">'+opts+'</select></div><div class="field"><label>Produto</label><input id="opsResName"></div><div class="field"><label>Unidade</label><input id="opsResUnit" value="peça"></div><div class="field"><label>Custo por peça</label><input id="opsResCost" type="number" min="0" step=".01"></div><div class="field"><label>Preço de venda</label><input id="opsResSale" type="number" min="0" step=".01"></div></div><button class="primary modalSave">Salvar produto</button>',async()=>{
     const s=suppliers.find(x=>sid(x.id)===sid(document.getElementById('opsResSupplier')?.value)),name=document.getElementById('opsResName')?.value?.trim()||'';if(!s||!name)return alert('Informe fornecedor e produto.');
     const next=clone(s);next.resaleProducts=Array.isArray(next.resaleProducts)?next.resaleProducts:[];next.resaleProducts.push({id:'res-'+Date.now()+'-'+Math.floor(Math.random()*9999),name,unit:document.getElementById('opsResUnit')?.value?.trim()||'peça',costPrice:q(document.getElementById('opsResCost')?.value),salePrice:q(document.getElementById('opsResSale')?.value),active:true,createdAt:new Date().toISOString()});
     const btn=document.querySelector('#modal .modalSave');if(btn){btn.disabled=true;btn.textContent='Salvando…'}
     try{const confirmed=await saveRow('suppliers',next);upsertLocal('suppliers',confirmed);closeModal();setTimeout(renderResaleEnhanced,80)}catch(e){if(btn){btn.disabled=false;btn.textContent='Salvar produto'}alert('Não foi possível salvar: '+(e?.message||e))}
   });
 };
 w.__ops9249=true;w.__original=old;window.newResaleProduct9224=w;
 const rr=window.hlgbRenderResale9224;if(typeof rr==='function'&&!rr.__ops9249){window.hlgbRenderResale9224=function(){const r=rr.apply(this,arguments);setTimeout(renderResaleEnhanced,0);return r};window.hlgbRenderResale9224.__ops9249=true}
}

/* ---------- UTILIDADES ---------- */
function renderUtilities(){
 const h=document.getElementById('utilidades9249Host');if(!h)return;
 h.innerHTML='<div class="ops-grid"><div class="ops-card"><h3>🗺️ Rotas</h3><div class="ops-muted">Planeje o que levar e buscar em cada facção/confecção.</div><button class="primary" onclick="hlgbOpsOpen9249(\'rotas\')">Abrir</button></div><div class="ops-card"><h3>🏷️ Etiquetas A4</h3><div class="ops-muted">Várias pessoas/modelos na mesma impressão, sem quebrar etiquetas.</div><button class="primary" onclick="hlgbOpsOpen9249(\'etiquetas\')">Abrir</button></div><div class="ops-card"><h3>📦 Etiquetas de embalagem</h3><div class="ops-muted">Cliente + modelo + arquivo/modelo de impressão.</div><button class="primary" onclick="hlgbOpsOpen9249(\'etiquetasEmb\')">Abrir</button></div><div class="ops-card"><h3>🧾 Regularização histórica</h3><div class="ops-muted">Conferência e baixa segura de períodos que ficaram atrasados.</div><button class="primary" onclick="hlgbOpsOpen9249(\'regularizacao\')">Abrir</button></div></div>';
}
window.hlgbOpsOpen9249=function(k){const m={rotas:['rotas9249',renderRoutes],etiquetas:['etiquetas9249',renderLabels],etiquetasEmb:['etiquetasEmb9249',renderLabelTemplates],regularizacao:['regularizacao9249',renderHistorical]};const x=m[k];if(x)activate(x[0],null,x[1])};

/* ---------- ROTAS ---------- */
function routeLocationKey9778(loc){
 const type=sid(loc?.type),id=sid(loc?.id);
 return id&&['Facção','Confecção'].includes(type)?JSON.stringify([type,id]):'';
}
function routeResolveLocation9778(select,locations=routeLocations()){
 const option=select?.options?.[select.selectedIndex],key=option?.dataset?.routeLocation9778;
 if(!key||!Array.isArray(locations))return null;
 const matches=locations.filter(x=>routeLocationKey9778(x)===key);
 return matches.length===1?matches[0]:null;
}
function routeLocations(){
 const out=[],live=x=>x&&x.id!=null&&sid(x.id)&&x.active!==false&&!x.deleted_at&&!x.deletedAt&&x.deleted!==true&&!x._deleted;arr('factionMasters').filter(live).forEach(x=>out.push({type:'Facção',id:x.id,name:x.name||'Facção',address:x.address||'',phone:x.phone||''}));
 arr('productionLocations').filter(live).forEach(x=>out.push({type:'Confecção',id:x.id,name:x.name||'Confecção',address:x.address||'',phone:x.phone||''}));
 return out;
}

/* v94.53: A lista de rotas deve consultar a nuvem também no computador receptor.
   Realtime continua como canal rápido; leitura pontual cobre perda de eventos e reconexão.
   Somente este módulo é atualizado, sem renderAll nem gravação remota. */
const routeSync9453={busy:false,lastCheck:0,lastSuccess:'',lastError:'',reads:0,changed:0};
function routeActor9919(){try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??(typeof currentUser==='function'?currentUser()?.id:''))}catch(_){return ''}}
async function routePendingSnapshot9919(){
 const guard=window.hlgbWalIdbGuard9536;
 if(typeof guard?.probe!=='function'||typeof guard?.ids!=='function')throw Error('Proteção da fila de rotas indisponível');
 await guard.probe();const status=guard.status?.();
 if(!status||status.readFailed!==false||status.localReadFailed!==false||status.unsupported!==false||!(status.probes>0))throw Error('Fila de rotas não confirmada');
 const ids=new Set([...guard.ids()].filter(k=>typeof k==='string'&&k.startsWith('routePlans::')).map(k=>k.slice('routePlans::'.length)));
 for(const [key,kind] of [['hlgb_durable_wal_v1','wal'],['hlgb_records_pending_v91','pending']]){
  const raw=localStorage.getItem(key);if(raw===null)continue;
  const value=JSON.parse(raw),container=kind==='wal'?value?.entries:value?.modules;
  if(!container||typeof container!=='object'||Array.isArray(container))throw Error('Fila local inválida');
  const rows=kind==='wal'?Object.values(container).filter(x=>x?.module==='routePlans'):container.routePlans??[];
  if(!Array.isArray(rows))throw Error('Fila de rotas inválida');
  for(const row of rows){const id=sid(row?.id??row?.entity_id);if(!id||row.id!=null&&row.entity_id!=null&&sid(row.id)!==sid(row.entity_id))throw Error('Identidade de rota pendente inválida');ids.add(id)}
 }
 return ids;
}
async function refreshRoutes9453(force=false){
 if(routeSync9453.busy||document.hidden||window.__HLGB_AUTH_READY!==true||typeof cloudRequest!=='function'||!cloudAccessToken)return false;
 const owner=routeActor9919(),sameSession=()=>window.__HLGB_AUTH_READY===true&&routeActor9919()===owner;
 if(!force&&Date.now()-routeSync9453.lastCheck<8000)return false;
 routeSync9453.busy=true;routeSync9453.lastCheck=Date.now();
 try{
  const pendingBefore=await routePendingSnapshot9919();if(!sameSession())return false;
  const rows=await cloudRequest('hlgb_records?select=module,entity_id,data,revision,updated_at,deleted_at,updated_by&module=eq.routePlans&order=updated_at.desc&limit=100',{method:'GET'});
  const pendingAfter=await routePendingSnapshot9919();if(!sameSession()||document.hidden)return false;
  const pending=new Set([...pendingBefore,...pendingAfter]);
  if(!Array.isArray(rows)||rows.length>100||rows.some(row=>row?.module!=='routePlans'||!sid(row.entity_id)||!Number.isSafeInteger(Number(row.revision))||Number(row.revision)<1||!Object.prototype.hasOwnProperty.call(row,'deleted_at')||(!row.deleted_at&&(!row.data||typeof row.data!=='object'||Array.isArray(row.data)||row.data.id!=null&&sid(row.data.id)!==sid(row.entity_id))))||new Set(rows.map(row=>sid(row.entity_id))).size!==rows.length)throw new Error('Resposta de rotas inválida');
  const local=arr('routePlans'),snap=typeof hlgbRecordSnapshots!=='undefined'?hlgbRecordSnapshots?.routePlans:null;
  let changes=0;
  for(const row of rows){
   const id=sid(row?.entity_id),revision=Number(row?.revision)||0;
   if(!id||pending.has(id))continue;
   const idx=local.findIndex(x=>sid(x?.id)===id);
   const old=snap?.get?.(id);
   if(old&&Number(old.revision||0)>revision)continue;
   if(!old&&idx>=0&&Date.parse(local[idx]?.updatedAt||'')>Date.parse(row?.data?.updatedAt||''))continue;
   if(old&&Number(old.revision||0)===revision&&String(old.updated_at||'')===String(row.updated_at||''))continue;
   if(row.deleted_at){
    if(idx>=0){local.splice(idx,1);changes++}
   }else if(row.data&&typeof row.data==='object'){
    const data=clone(row.data);if(data.id==null)data.id=id;
    if(idx>=0){if(JSON.stringify(local[idx])!==JSON.stringify(data)){local[idx]=data;changes++}}
    else{local.push(data);changes++}
   }
   try{snap?.set?.(id,{data:clone(row.data),revision,updated_at:row.updated_at||'',deleted_at:row.deleted_at||null,updated_by:row.updated_by||null})}catch(e){}
  }
  routeSync9453.reads++;routeSync9453.changed+=changes;routeSync9453.lastSuccess=new Date().toISOString();routeSync9453.lastError='';
  if(changes){
   try{localSaveOnly()}catch(e){}
   if(document.querySelector('#rotas9249.page.active')&&!document.querySelector('#modal.show'))renderRoutes();
  }
  return changes>0;
 }catch(e){routeSync9453.lastError=sid(e?.message||e);console.warn('[HLGB Rotas 94.53] consulta remota',e);return false}
 finally{routeSync9453.busy=false}
}
window.hlgbRouteSync9453={refresh:refreshRoutes9453,status:()=>({...routeSync9453})};
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&document.querySelector('#rotas9249.page.active'))refreshRoutes9453(true)});
window.addEventListener('focus',()=>{if(document.querySelector('#rotas9249.page.active'))refreshRoutes9453(true)});
setInterval(()=>{if(document.querySelector('#rotas9249.page.active')&&!document.querySelector('#modal.show'))refreshRoutes9453(false)},12000);
/* v99.85: notas de devolução física, independentes de pagamento, com leitura direta
 * e confirmação explícita. Nenhuma rota, impressão ou seleção dá baixa na nota. */
const returnNoteType9985=d=>d==='carry'?'LEVAR':'BUSCAR';
function returnNoteLine9985(row){
 const clean=s=>sid(s).replace(/\s+/g,' ').trim();
 return 'Devolução #'+row.note_number+' — '+row.items.map(i=>[clean(i.model),clean(i.color),clean(i.size),i.order?'Pedido #'+clean(i.order):'',i.quantity+' pç'].filter(Boolean).join(' / ')).join('; ')+' — '+clean(row.reason);
}
function returnNoteValid9985(row,factionId=null){
 return !!row&&/^[0-9a-f-]{36}$/i.test(sid(row.id))&&Number.isSafeInteger(Number(row.note_number))&&Number(row.note_number)>0&&!!sid(row.faction_id)&&(!factionId||sid(row.faction_id)===sid(factionId))&&['carry','pickup'].includes(row.direction)&&['pending','completed','cancelled'].includes(row.status)&&typeof row.reason==='string'&&Array.isArray(row.items)&&row.items.length>0&&row.items.length<=100&&row.items.every(i=>i&&typeof i.model==='string'&&i.model.trim()&&Number.isSafeInteger(i.quantity)&&i.quantity>0);
}
function returnNoteRouteItems9985(rows,loc){
 if(!['Facção','Confecção'].includes(loc?.type)||!sid(loc.id)||!Array.isArray(rows)||rows.some(x=>!returnNoteValid9985(x,loc.id))||new Set(rows.map(x=>sid(x.id))).size!==rows.length)return [];
 return rows.filter(x=>x.status==='pending').map(x=>({key:'faction-return:'+x.id,source:'faction-return',direction:x.direction,line:returnNoteLine9985(x),note:x}));
}
const returnSession9985=()=>window.__HLGB_AUTH_READY===true?routeActor9919():'';
function returnWriteAllowed9985(){try{return !!returnSession9985()&&typeof canOpenPage==='function'&&canOpenPage('faccoes')===true}catch(_){return false}}
function returnRequest9985(path,opts={method:'GET'}){if(!returnSession9985()||typeof cloudRequest!=='function')throw Error('Sessão autenticada indisponível.');return cloudRequest(path,opts)}
async function readReturnNotes9985(factionId=null,status='pending'){
 const owner=returnSession9985();if(!owner)throw Error('Entre novamente no sistema.');
 const path='hlgb_faction_return_notes?select=*&order=note_number.'+(status==='pending'?'asc':'desc')+(status==='all'?'':'&status=eq.'+encodeURIComponent(status))+(factionId?'&faction_id=eq.'+encodeURIComponent(sid(factionId)):'')+'&limit=501';
 const rows=await returnRequest9985(path);
 if(owner!==returnSession9985())throw Error('Sessão alterada.');
 if(!Array.isArray(rows)||rows.length>=501||rows.some(x=>!returnNoteValid9985(x,factionId))||new Set(rows.map(x=>sid(x.id))).size!==rows.length)throw Error('Lista incompleta ou inválida; confira os registros no banco.');
 return rows;
}
let returnListGeneration9985=0,returnDraft9985=null;
function returnElement9985(tag,text,parent){const x=document.createElement(tag);if(text!=null)x.textContent=text;if(parent)parent.appendChild(x);return x}
function returnButton9985(text,fn,parent,primary=false){const b=returnElement9985('button',text,parent);b.type='button';b.className=primary?'primary':'secondary';b.onclick=fn;return b}
function printReturnNote9985(row){
 if(!returnSession9985()||!returnNoteValid9985(row))return;
 const lines=row.items.map(i=>'<tr><td>'+escSafe(i.model)+'</td><td>'+escSafe(i.color||'—')+'</td><td>'+escSafe(i.size||'—')+'</td><td>'+escSafe(i.order||'—')+'</td><td>'+escSafe(i.quantity)+'</td></tr>').join('');
 printHtml('Devolução '+row.note_number,'<div class="box"><h2>HLGB CONFECÇÕES — NOTA DE DEVOLUÇÃO Nº '+escSafe(row.note_number)+'</h2><p><b>Destino:</b> '+escSafe(row.faction_name)+' &nbsp; <b>Movimento:</b> '+returnNoteType9985(row.direction)+'</p><p><b>Emissão:</b> '+escSafe(sid(row.created_at).slice(0,10))+' &nbsp; <b>Data prevista:</b> '+escSafe(row.planned_date||'A combinar')+'</p><table><thead><tr><th>Modelo</th><th>Cor</th><th>Tam.</th><th>Pedido</th><th>Qtd.</th></tr></thead><tbody>'+lines+'</tbody></table><p><b>Quantidade total:</b> '+row.items.reduce((n,i)=>n+i.quantity,0)+' peças</p><p><b>Motivo:</b> '+escSafe(row.reason)+'</p><p>Estado: '+({pending:'Pendente',completed:'Concluída',cancelled:'Cancelada'})[row.status]+'</p><p>Entrega/recebimento: ____/____/________</p><p>Responsável HLGB: __________________________</p><p>Responsável facção: _________________________</p><p>Documento de movimentação física, sem baixa financeira automática.</p></div>');
}
window.openFactionReturns9985=async function(status='pending',destinationId=''){
 if(!returnSession9985())return alert('Entre no HLGB para consultar devoluções.');
 const owner=returnSession9985(),gen=++returnListGeneration9985;
 openModal('Devoluções de facções e confecções','<div id="hlgbReturnList9985"></div><button type="button" class="secondary modalSave">Fechar</button>',()=>closeModal());
 const host=document.getElementById('hlgbReturnList9985');if(!host)return;
 const bar=returnElement9985('div',null,host);bar.className='toolbar';
 if(returnWriteAllowed9985())returnButton9985(returnDraft9985?'Retomar devolução pendente':'+ Nova devolução',()=>openReturnDraft9985(),bar,true);
 const filter=returnElement9985('select',null,bar);for(const [v,l] of [['pending','Pendentes'],['completed','Concluídas'],['cancelled','Canceladas'],['all','Todas']]){const o=returnElement9985('option',l,filter);o.value=v}filter.value=status;filter.setAttribute('aria-label','Situação da devolução');
 const destination=returnElement9985('select',null,bar);destination.setAttribute('aria-label','Filtrar facção ou confecção');const all=returnElement9985('option','Todos os destinos',destination);all.value='';
 const locations=routeLocations();for(const loc of locations.filter(l=>locations.filter(x=>sid(x.id)===sid(l.id)).length===1)){const o=returnElement9985('option',loc.type+' — '+loc.name,destination);o.value=sid(loc.id)}
 destination.value=sid(destinationId);filter.onchange=()=>window.openFactionReturns9985(filter.value,destination.value);destination.onchange=()=>window.openFactionReturns9985(filter.value,destination.value);
 const msg=returnElement9985('p','Consultando devoluções na nuvem…',host);msg.setAttribute('role','status');
 try{
  const rows=await readReturnNotes9985(destination.value||null,status);if(!host.isConnected||owner!==returnSession9985()||gen!==returnListGeneration9985)return;
  msg.textContent=rows.length+' nota(s) · salvar rota não conclui devoluções.';
  for(const row of rows){
   const card=returnElement9985('div',null,host);card.className='panel';
   returnElement9985('strong','Nº '+row.note_number+' · '+row.faction_name+' · '+returnNoteType9985(row.direction),card);
   returnElement9985('p',returnNoteLine9985(row),card);returnElement9985('div','Data prevista: '+(row.planned_date||'A combinar')+' · '+({pending:'Pendente',completed:'Concluída',cancelled:'Cancelada'})[row.status],card).className='sub';
   const controls=returnElement9985('div',null,card);controls.className='toolbar';
   returnButton9985('Imprimir notinha',()=>printReturnNote9985(row),controls);
   if(row.status==='pending'&&returnWriteAllowed9985())for(const [v,l] of [['completed',row.direction==='carry'?'Confirmar entregue':'Confirmar buscada'],['cancelled','Cancelar devolução']]){
    const btn=returnButton9985(l,async()=>{if(!returnWriteAllowed9985()||owner!==returnSession9985()||!host.isConnected||!confirm(l+' — nota '+row.note_number+'? Nenhum pagamento será alterado.'))return;btn.disabled=true;try{const data=await returnRequest9985('rpc/hlgb_close_faction_return_note_v9985',{method:'POST',body:JSON.stringify({p_id:row.id,p_status:v})});const saved=Array.isArray(data)?data[0]:data;if(owner!==returnSession9985()||!host.isConnected)return;if(!returnNoteValid9985(saved)||saved.id!==row.id||saved.status!==v||!saved.closed_at)throw Error('Baixa não confirmada.');window.openFactionReturns9985(status,destination.value)}catch(e){if(host.isConnected)msg.textContent='Não foi possível confirmar: '+sid(e?.message||e);btn.disabled=false}},controls);
   }
  }
 }catch(e){if(host.isConnected)msg.textContent='Devoluções não conferidas: '+sid(e?.message||e)}
};
function openReturnDraft9985(seed=null){
 if(!returnWriteAllowed9985())return alert('Sem permissão para registrar devolução.');
 const owner=returnSession9985();if(returnDraft9985&&returnDraft9985.owner!==owner)returnDraft9985=null;
 if(!returnDraft9985){if(typeof crypto?.randomUUID!=='function')return alert('Identificação segura indisponível.');returnDraft9985={owner,id:crypto.randomUUID(),payload:null,busy:false,seed}}
 const draft=returnDraft9985;
 openModal('Nova nota de devolução','<div id="hlgbReturnEditor9985"></div><button type="button" class="secondary modalSave">Fechar</button>',()=>closeModal());
 const host=document.getElementById('hlgbReturnEditor9985');if(!host)return;
 const field=(label,tag='input',p=host)=>{const wrap=returnElement9985('label',label+' ',p);wrap.style.cssText='display:block;margin:8px 0';const el=returnElement9985(tag,null,wrap);el.style.maxWidth='100%';return el};
 const faction=field('Facção ou confecção','select');const placeholder=returnElement9985('option','Selecione',faction);placeholder.value='';
 const locations=routeLocations();for(const loc of locations.filter(l=>locations.filter(x=>sid(x.id)===sid(l.id)).length===1)){const o=returnElement9985('option',loc.type+' — '+loc.name,faction);o.value=sid(loc.id)}
 const direction=field('Movimento','select');for(const [v,l] of [['','Selecione'],['carry','LEVAR para o destino'],['pickup','BUSCAR no destino']]){const o=returnElement9985('option',l,direction);o.value=v}
 const planned=field('Data prevista (opcional)');planned.type='date';const reason=field('Motivo / observações','textarea');reason.maxLength=1000;
 const history=returnElement9985('div',null,host);history.className='panel';const lines=returnElement9985('div',null,host);let lineCount=0;
 function addLine(i={}){if(lineCount>=100)return;const row=returnElement9985('div',null,lines);row.className='panel';row.dataset.returnLine9985='1';if(i.sourceId)row.__historyRef9997={source:i.source,sourceId:i.sourceId,productionId:i.productionId,productId:i.productId,orderId:i.orderId,planned:i.planned??null,delivered:i.delivered??null,missing:i.missing??null};const model=field('Modelo','input',row);model.className='return-model';model.maxLength=240;model.value=i.model||'';const color=field('Cor','input',row);color.className='return-color';color.maxLength=100;color.value=i.color||'';const size=field('Tamanho','input',row);size.className='return-size';size.maxLength=100;size.value=i.size||'';const order=field('Nº pedido (opcional)','input',row);order.className='return-order';order.maxLength=100;order.value=i.order||'';if(i.sourceId){model.readOnly=true;order.readOnly=true;returnElement9985('p',i.source==='defectReturns'?'Defeitos registrados: '+(i.planned??'não informado')+' · Corrigidas: '+(i.delivered??'não informado')+' · Pendentes: '+(i.missing??'não informado'):'Enviadas/previstas: '+(i.planned??'não informado')+' · Entregues/produzidas: '+(i.delivered??'não informado')+' · Faltantes: '+(i.missing??'não informado'),row).className='sub'}const qty=field('Quantidade','input',row);qty.className='return-qty';qty.type='number';qty.min='1';qty.max='9999999';qty.step='1';qty.value=i.quantity||'';lineCount++;returnButton9985('Retirar item',()=>{if(lineCount>0){row.remove();lineCount--}},row)}
 const add=returnButton9985('+ Item manual (sem histórico)',()=>addLine(),host);
 function drawHistory(){history.replaceChildren();const loc=locations.find(x=>sid(x.id)===faction.value);if(!loc){returnElement9985('p','Selecione uma facção ou confecção para consultar os modelos.',history);return}
  const api=window.HLGBProductHistory9652;
  const allowed=returnWriteAllowed9985()&&typeof canOpenPage==='function'&&canOpenPage('producao')===true;
  if(!api?.destinationLots||!allowed){returnElement9985('p','Histórico indisponível nesta sessão. Confira as permissões ou reabra o programa.',history);return}
  const result=api.destinationLots(db,loc,{allowed:true});if(result.state!=='local-observation'){returnElement9985('p','Histórico ainda não carregado. Não é possível confirmar quantidades.',history);return}
  returnElement9985('strong','Histórico de modelos — '+loc.name,history);
  returnElement9985('p','Dados da sessão; entregues na facção e produzidas na confecção. Faltantes = quantidade enviada/prevista menos quantidade registrada. Escolha o lote para preencher o pedido automaticamente.',history).className='sub';
  const filter=field('Buscar modelo ou pedido','input',history);filter.placeholder='Nome do modelo, pedido…';
  const results=returnElement9985('div',null,history);let limit=30;
  function paint(){results.replaceChildren();const term=sid(filter.value).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();const matches=result.rows.filter(i=>[i.model,i.order,i.date].join(' ').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(term));returnElement9985('p',matches.length+' lote(s) encontrado(s)',results);
   for(const i of matches.slice(0,limit)){const card=returnElement9985('div',null,results);card.className='panel';returnElement9985('strong',i.model,card);returnElement9985('p','Pedido '+(i.order||'não identificado')+' · '+(i.date||'sem data')+' · '+i.status,card).className='sub';returnElement9985('p','Enviadas/previstas: '+(i.planned??'—')+' · Entregues/produzidas: '+(i.delivered??'—')+' · Faltantes: '+(i.missing??'—'),card);
    returnButton9985('Selecionar modelo deste lote',()=>{const empty=[...lines.children].find(r=>!r.querySelector('.return-model')?.value&&!r.querySelector('.return-qty')?.value);if(empty){empty.remove();lineCount--}addLine(i)},card,true)}
   if(matches.length>limit)returnButton9985('Mostrar mais',()=>{limit+=30;paint()},results);
  }filter.oninput=()=>{limit=30;paint()};paint();
 }
 let previousLocation='';faction.onchange=()=>{if([...lines.children].some(r=>r.querySelector('.return-model')?.value)&&!confirm('Trocar destino e limpar os itens selecionados?')){faction.value=previousLocation;return}previousLocation=faction.value;lines.replaceChildren();lineCount=0;drawHistory();};
const msg=returnElement9985('p','A devolução será confirmada na nuvem antes de imprimir ou aparecer na rota.',host);msg.setAttribute('role','status');
 const frozen=draft.payload;if(frozen){faction.value=frozen.p_faction_id;direction.value=frozen.p_direction;planned.value=frozen.p_planned_date||'';reason.value=frozen.p_reason;frozen.p_items.forEach(addLine)}else if(draft.seed){faction.value=draft.seed.locationId;direction.value=draft.seed.direction;reason.value=draft.seed.reason;drawHistory();addLine(draft.seed.item)}else{drawHistory()}previousLocation=faction.value;
 function lock(){host.querySelectorAll('input,select,textarea,button').forEach(x=>{if(x!==save)x.disabled=true})}
 const save=returnButton9985(frozen?'Conferir / reenviar mesma nota':'Salvar devolução',async()=>{
  if(draft.busy||returnDraft9985!==draft||owner!==returnSession9985()||!returnWriteAllowed9985())return;
  try{
   if(!draft.payload){
    const items=[...lines.querySelectorAll('[data-return-line9985]')].map(row=>({model:row.querySelector('.return-model').value.trim(),color:row.querySelector('.return-color').value.trim(),size:row.querySelector('.return-size').value.trim(),order:row.querySelector('.return-order').value.trim(),quantity:Number(row.querySelector('.return-qty').value),...(row.__historyRef9997||{})}));
    if(items.some(i=>i.source==='defectReturns'&&(!Number.isSafeInteger(i.missing)||i.quantity>i.missing)))throw Error('Quantidade de retrabalho superior ao saldo registrado. Confira o defeito antes de emitir.');
    if(!faction.value||!['carry','pickup'].includes(direction.value)||!reason.value.trim()||!items.length||items.some(i=>!i.model||!Number.isSafeInteger(i.quantity)||i.quantity<1||i.quantity>9999999))throw Error('Informe facção ou confecção, movimento, motivo, modelo e quantidade inteira positiva.');
    draft.payload={p_id:draft.id,p_faction_id:faction.value,p_direction:direction.value,p_items:items,p_reason:reason.value.trim(),p_planned_date:planned.value||null};lock();
   }
   draft.busy=true;save.disabled=true;msg.textContent='Confirmando nota na nuvem…';
   const data=await returnRequest9985('rpc/hlgb_create_faction_return_note_v9985',{method:'POST',body:JSON.stringify(draft.payload)});
   const row=Array.isArray(data)?data[0]:data;
   if(owner!==returnSession9985()||returnDraft9985!==draft)return;
   if(!returnNoteValid9985(row,draft.payload.p_faction_id)||row.id!==draft.id||row.direction!==draft.payload.p_direction)throw Error('Identidade da nota não confirmada.');
   returnDraft9985=null;if(!host.isConnected)return;host.replaceChildren();returnElement9985('p','Nota Nº '+row.note_number+' confirmada na nuvem. Já está disponível na rota.',host);returnButton9985('Imprimir notinha',()=>printReturnNote9985(row),host,true);returnButton9985('Voltar às devoluções',()=>window.openFactionReturns9985(),host);
  }catch(e){if(host.isConnected){msg.textContent='Não confirmado: '+sid(e?.message||e)+(draft.payload?' · A mesma identidade será usada na nova tentativa.':'');save.textContent=draft.payload?'Conferir / reenviar mesma nota':'Salvar devolução'}}finally{draft.busy=false;if(save.isConnected)save.disabled=false}
 },host,true);if(frozen)lock();
}
window.openDefectReturnNote9985=async function(id,direction){
 if(!returnWriteAllowed9985()||!['carry','pickup'].includes(direction)||typeof canOpenPage!=='function'||canOpenPage('devolucoesDefeitos')!==true)return alert('Sem permissão para emitir nota de retrabalho.');
 const owner=returnSession9985();if(returnDraft9985?.owner===owner){alert('Existe uma nota em edição. Conclua ou confira essa nota antes de iniciar outra.');openReturnDraft9985();return}
 const defect=(db.defectReturns||[]).filter(r=>sid(r.id)===sid(id));
 if(defect.length!==1)return alert('Registro de defeito não identificado de forma única.');
 const locations=routeLocations(),loc=locations.find(l=>(l.type==='Facção'?'F':l.type==='Confecção'?'L':'')+':'+sid(l.id)===sid(defect[0].locationKey));
 if(!loc||locations.filter(l=>sid(l.id)===sid(loc.id)).length!==1)return alert('Destino indisponível ou ambíguo; confira o cadastro.');
 const seed=window.HLGBProductHistory9652?.defectReturnDraft(db,id,loc,{allowed:true});
 if(seed?.state!=='ready')return alert('Não há saldo de retrabalho e vínculo comprovados para emitir esta nota.');
 try{
  const rows=await readReturnNotes9985(loc.id,'all');if(owner!==returnSession9985())return;
  const prior=rows.filter(r=>r.status!=='cancelled'&&r.direction===direction&&r.items.some(i=>i.source==='defectReturns'&&sid(i.sourceId)===sid(id)));
  if(prior.some(r=>r.status==='pending')){alert('Já existe nota pendente de '+returnNoteType9985(direction)+' para este defeito: '+prior.filter(r=>r.status==='pending').map(r=>r.note_number).join(', ')+'. Confira a nota existente.');window.openFactionReturns9985('pending',loc.id);return}
  if(prior.length&&!confirm('Já existem notas concluídas para este movimento: '+prior.map(r=>r.note_number).join(', ')+'. Emitir nova nota somente para peças ainda pendentes?'))return;
  if(returnDraft9985?.owner===owner){alert('Outra nota foi aberta durante a consulta.');return}
  openReturnDraft9985({...seed,direction});
 }catch(e){if(owner===returnSession9985())alert('Não foi possível conferir notas anteriores. Nenhuma nota foi criada. '+sid(e?.message||e))}
};
window.addEventListener?.('hlgb:logout',()=>{returnListGeneration9985++;returnDraft9985=null});
function clearRouteReturns9985(stop,removeLines){
 const host=stop?.querySelector('.ops-route-returns9985');if(!host)return;
 stop.__returnGeneration9985=(stop.__returnGeneration9985||0)+1;stop.__returnVerified9986=false;stop.__returnPending9986=null;
 if(removeLines){const lines=new Set([...host.querySelectorAll('[data-route-item9249]')].map(it=>sid(it.dataset.line)));for(const line of stop.__returnKnown9985?.values?.()||[])lines.add(line);for(const item of stop.__routeSaved9683?.routeItems||[])if(item.source==='faction-return')lines.add(sid(item.line));for(const line of lines)routeEditLine9683(stop,line,null);stop.__returnKnown9985=new Map()}
 host.replaceChildren();
}
async function routeReturns9985(stop,loc,autoInclude){
 const host=stop?.querySelector('.ops-route-returns9985');if(!host||!['Facção','Confecção'].includes(loc?.type))return;
 const owner=returnSession9985(),gen=(stop.__returnGeneration9985||0)+1;stop.__returnGeneration9985=gen;stop.__returnVerified9986=false;stop.__returnPending9986=null;if(!owner){host.textContent='Devoluções: sessão não confirmada.';return}
 if(routeLocations().filter(x=>sid(x.id)===sid(loc.id)).length!==1){host.textContent='Devoluções não conferidas: identidade compartilhada ou indisponível. Confira o cadastro do destino.';return}
 const valid=()=>host.isConnected&&owner&&owner===returnSession9985()&&gen===stop.__returnGeneration9985&&stop.dataset.routeLocationKey9534===sid(loc.type)+'|'+sid(loc.id)&&routeLocationKey9778(routeResolveLocation9778(stop.querySelector('.ops-route-loc')))===routeLocationKey9778(loc);
 const previous=new Map([...host.querySelectorAll('[data-route-item9249]')].map(n=>[n.dataset.key,n.dataset.line]));
 // Retain known return lines even when a refresh is interrupted or the person changes.
 const known=stop.__returnKnown9985 instanceof Map?stop.__returnKnown9985:new Map();for(const [key,line] of previous)known.set(key,line);stop.__returnKnown9985=known;
 host.replaceChildren();const msg=returnElement9985('p','Consultando devoluções deste destino…',host);msg.className='sub';
 try{
  const rows=await readReturnNotes9985(loc.id);if(!valid())return;
  const items=returnNoteRouteItems9985(rows,loc);stop.__returnPending9986=new Set(items.map(x=>x.key));stop.__returnVerified9986=true;msg.textContent='Devoluções pendentes · '+items.length;
  for(const x of items){
   const row=returnElement9985('div',null,host);row.className='panel';Object.assign(row.dataset,{routeItem9249:'1',key:x.key,line:x.line,direction:x.direction,source:x.source});
   const carry=stop.querySelector('.ops-route-carry'),pickup=stop.querySelector('.ops-route-pickup'),selected=(x.direction==='carry'?routeLines9249(carry.value):routeLines9249(pickup.value)).includes(x.line);
   if(autoInclude&&!known.has(x.key)&&!selected)routeEditLine9683(stop,x.line,x.direction);known.set(x.key,x.line);
   returnElement9985('b',returnNoteType9985(x.direction)+' · '+x.line,row);
   returnButton9985('Incluir na rota',()=>{if(valid())routeEditLine9683(stop,x.line,x.direction)},row);
   returnButton9985('Retirar da rota',()=>{if(valid())routeEditLine9683(stop,x.line,null)},row);
   returnButton9985('Imprimir nota',()=>{if(valid())printReturnNote9985(x.note)},row);
  }
  // Keep historical text and expose an explicit remove action.
  const prior=new Map(known),saved=stop.__routeSaved9683;
  if(saved&&sid(saved.locationId)===sid(loc.id)&&sid(saved.type)===sid(loc.type))for(const x of saved.routeItems||[])if(x.source==='faction-return')prior.set(x.key,x.line);
  for(const [key,line] of prior){
   if(stop.__returnPending9986.has(key))continue;
   const carry=stop.querySelector('.ops-route-carry'),pickup=stop.querySelector('.ops-route-pickup');
   if(!routeLines9249(carry.value).includes(line)&&!routeLines9249(pickup.value).includes(line))continue;
   const row=returnElement9985('div',null,host);row.className='panel';
   Object.assign(row.dataset,{routeItem9249:'1',key,line,direction:routeLines9249(pickup.value).includes(line)?'pickup':'carry',source:'faction-return'});
   returnElement9985('p','Não está mais na lista pendente: '+line,row);
   returnButton9985('Retirar devolução não pendente',()=>{if(valid()){routeEditLine9683(stop,line,null);row.remove()}},row);
  }
  returnButton9985('Atualizar devoluções',()=>routeReturns9985(stop,loc,false),host);
 }catch(e){if(valid()){msg.textContent='Devoluções NÃO conferidas: '+sid(e?.message||e)+' · Itens existentes na rota preservados.';returnButton9985('Tentar conferir devoluções novamente',()=>routeReturns9985(stop,loc,autoInclude),host)}}
}


function renderRoutes(){
 const h=document.getElementById('rotas9249Host');if(!h)return;
 // A abertura também força uma leitura de routePlans; nova chamada não gera loop devido ao cooldown.
 refreshRoutes9453(false);const a=arr('routePlans').slice().sort((x,y)=>sid(y.date).localeCompare(sid(x.date)));
 const rows=a.map(r=>'<tr><td>'+escSafe(r.date||'')+'</td><td><b>'+escSafe(r.driver||'-')+'</b></td><td>'+((r.stops||[]).length)+'</td><td>'+escSafe(r.status||'Planejada')+'</td><td><button class="primary" onclick="editRoute9249(\''+escSafe(r.id)+'\')">Editar rota</button> <button class="secondary" onclick="printRoute9249(\''+escSafe(r.id)+'\')">🖨️ Imprimir</button> <button class="danger" onclick="deleteRoute9249(\''+escSafe(r.id)+'\')">Excluir</button></td></tr>').join('');
 const review=routeDestinationReview9779({production:arr('production'),capacityAssignments:arr('capacityAssignments'),factionMasters:arr('factionMasters'),orders:arr('orders'),products:arr('products')},routeWriteoffIndex9733());
 const reviewHtml='<details><summary>Conferir destinos e produtos prontos ('+review.length+')</summary><p class="sub">Consulta local, sem alterar destinos ou incluir mercadorias automaticamente. Pronto não comprova que ainda esteja na facção.</p>'+review.slice(0,100).map(x=>'<p class="sub"><b>'+escSafe(x.product)+'</b> · Pedido #'+escSafe(x.orderNo)+' · '+(x.qty===null?'Quantidade a conferir':x.qty+' pç')+' · '+escSafe(x.reason)+' · '+escSafe(x.source+':'+x.id)+'</p>').join('')+(review.length>100?'<p>Exibindo os primeiros 100 registros; confira os demais na Produção.</p>':'')+'</details>';
 h.innerHTML='<div class="toolbar"><button class="primary" onclick="newRoute9249()">+ Nova rota</button><button class="secondary" onclick="openFactionReturns9985()">Devoluções de facção</button></div>'+reviewHtml+'<div class="ops-table">'+(rows?'<table><thead><tr><th>Data</th><th>Responsável</th><th>Paradas</th><th>Status</th><th>Ações</th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="empty">Nenhuma rota criada.</div>')+'</div>';
}
function routeStopHtml(stop,i){
 const locs=routeLocations(),selected=locs.some(x=>sid(stop?.locationId)===sid(x.id)&&sid(stop?.type)===sid(x.type));
 // Nova parada começa sem local: nunca selecionar implicitamente Roseli,
 // nem outro primeiro registro, antes de a pessoa escolher a facção.
 const opts='<option value="" disabled '+(!selected?'selected':'')+'>Selecione a facção ou confecção</option>'+
  locs.map((x,j)=>'<option value="'+j+'" data-route-location9778="'+escSafe(routeLocationKey9778(x))+'" '+(selected&&sid(stop?.locationId)===sid(x.id)&&sid(stop?.type)===sid(x.type)?'selected':'')+'>'+escSafe(x.type+' — '+x.name)+'</option>').join('');
 return '<div class="ops-route-stop" data-i="'+i+'"><div class="grid"><div class="field"><label>Local</label><select class="ops-route-loc" onchange="routeLocationChanged9249(this)">'+opts+'</select></div><div class="field"><label>Observações</label><input class="ops-route-note" value="'+escSafe(stop?.notes||'')+'"></div></div><div style="display:flex;gap:6px;flex-wrap:wrap;margin:8px 0"><button type="button" class="secondary" onclick="routeMoveStop9683(this,-1)">↑ Subir parada</button><button type="button" class="secondary" onclick="routeMoveStop9683(this,1)">↓ Descer parada</button><button type="button" class="secondary" data-route-refresh9684="1" onclick="routeRefreshAssigned9683(this)">Atualizar modelos da nuvem</button></div><div class="ops-route-refresh-status" role="status" aria-live="polite"></div><div class="ops-route-assigned" style="margin:8px 0"></div><div class="ops-route-returns9985" style="margin:8px 0"></div><div class="grid"><div class="field"><label>LEVAR — um item por linha</label><textarea class="ops-route-carry" rows="5">'+escSafe((stop?.carry||[]).join('\n'))+'</textarea></div><div class="field"><label>BUSCAR — um item por linha</label><textarea class="ops-route-pickup" rows="5">'+escSafe((stop?.pickup||[]).join('\n'))+'</textarea></div></div><button type="button" class="danger" onclick="this.closest(\'.ops-route-stop\').remove()">Remover parada</button></div>';
}

function routeOrderNo9249(o){try{return typeof displayOrderNumber==='function'?displayOrderNumber(o):(o?.orderNumber||o?.id)}catch(e){return o?.orderNumber||o?.id}}
function routeProductName9249(p){
 const prod=arr('products').find(x=>sid(x.id)===sid(p?.productId));
 return prod?.name||p?.product||'Produto';
}
// Reuse the canonical operational writeoff index, never infer a writeoff from a payment or name.
function routeWriteoffIndex9733(){try{const x=window.hlgbWriteoffIntegrity9391?.pairIndex?.();return x&&typeof x.has==='function'?x:null}catch(_){return null}}
function routeWrittenOff9733(row,index){const o=sid(row?.orderId),p=sid(row?.productId);return !!(index&&o&&p&&index.has(o+'|'+p))}
// A capacity assignment identifies a production location, not necessarily a
// particular subcontractor. Never infer a person from a shared location.
function routeDestinationReview9779(data,writtenOff){
 const live=x=>x&&!x.deleted_at&&!x.deletedAt&&x.deleted!==true&&!x._deleted&&!/cancelad|excluid/.test(sid(x.stage||x.status).toLowerCase());
 const production=(Array.isArray(data?.production)?data.production:[]).filter(live),capacity=(Array.isArray(data?.capacityAssignments)?data.capacityAssignments:[]).filter(live),masters=(Array.isArray(data?.factionMasters)?data.factionMasters:[]).filter(x=>live(x)&&x.active!==false);
 const orders=Array.isArray(data?.orders)?data.orders:[],products=Array.isArray(data?.products)?data.products:[];
 const identityCounts=new Map(),issues=[];
 for(const p of production){const id=sid(p.id);identityCounts.set(id,(identityCounts.get(id)||0)+1)}
 const pair=p=>sid(p.orderId)+'|'+sid(p.productId),knownPairs=new Set(production.filter(p=>sid(p.orderId)&&sid(p.productId)).map(pair));
 const integer=v=>v!=null&&sid(v).trim()!==''&&Number.isSafeInteger(Number(v))&&Number(v)>=0?Number(v):null;
 const append=(p,source,reason,qty)=>{
  const o=orders.find(x=>sid(x.id)===sid(p.orderId)),prod=products.find(x=>sid(x.id)===sid(p.productId));
  issues.push({source,id:sid(p.id),orderId:sid(p.orderId),productId:sid(p.productId),orderNo:o?routeOrderNo9249(o):sid(p.orderId),product:p.product||p.productName||prod?.name||'Modelo não identificado',qty,reason});
 };
 for(const p of production){
  if(routeWrittenOff9733(p,writtenOff))continue;
  const id=sid(p.id),planned=integer(p.planned),done=integer(p.done),fid=sid(p.factionId),lid=sid(p.productionLocationId),stage=sid(p.stage).toLowerCase();
  if(!id||identityCounts.get(id)!==1||!sid(p.orderId)||!sid(p.productId)||planned===null||done===null||done>planned){append(p,'production','Registro de produção a conferir',null);continue}
  if(fid&&masters.filter(m=>sid(m.id)===fid).length!==1){append(p,'production','Facção cadastrada não confirmada',planned-done);continue}
  if(!fid&&!lid&&planned>done){append(p,'production','Aguardando atribuição de destino',planned-done);continue}
  if(fid&&stage==='pronto'&&planned>0&&planned===done){append(p,'production','Pronto na produção: confirmar se ainda precisa buscar',done)}
 }
 for(const p of capacity){
  if(routeWrittenOff9733(p,writtenOff)||knownPairs.has(pair(p))||sid(p.factionId)||!sid(p.locationId||p.productionLocationId))continue;
  const lid=sid(p.locationId||p.productionLocationId),matches=masters.filter(m=>sid(m.productionLocationId)===lid);
  if(matches.length>1)append(p,'capacity','Local compartilhado: escolher a facção responsável',integer(p.pieces??p.qty??p.planned));
 }
 return issues;
}
function routeAssignedProducts9249(loc,productionRows=null){
 if(!loc)return {active:[],planned:[]};
 const active=[],planned=[],seen=new Set(),writtenOff=routeWriteoffIndex9733();
 const live=p=>p&&!p.deleted_at&&!p.deletedAt&&p.deleted!==true&&!p._deleted&&!/cancelad|excluid/.test(sid(p.stage||p.status).toLowerCase());
 const all=Array.isArray(productionRows)?productionRows:arr('production'),knownPairs=new Set([...arr('production'),...all].filter(p=>live(p)&&sid(p.orderId)&&sid(p.productId)).map(p=>sid(p.orderId)+'|'+sid(p.productId)));
 const counts=new Map();for(const p of all.filter(live)){const id=sid(p.id??p.__hlgbId);counts.set(id,(counts.get(id)||0)+1)}
 const prods=all.filter(p=>live(p)&&(loc.type==='Facção'?sid(p.factionId)===sid(loc.id):(!p.factionId&&sid(p.productionLocationId)===sid(loc.id))));
 for(const p of prods){
   if(routeWrittenOff9733(p,writtenOff)||!sid(p.id??p.__hlgbId)||counts.get(sid(p.id??p.__hlgbId))!==1||!sid(p.orderId)||!sid(p.productId))continue;
   const qty=Math.max(0,q(p.planned)-q(p.done));if(qty<=0)continue;
   const o=arr('orders').find(x=>sid(x.id)===sid(p.orderId)),pid=sid(p.productId),prod=arr('products').find(x=>sid(x.id)===pid),name=p.product||prod?.name||'Produto';
   const key='production:'+sid(p.id??p.__hlgbId??(sid(p.orderId)+'-'+pid));seen.add(sid(p.orderId)+'|'+pid);
   const sent=!!(p.sentToFactionAt||p.sentAt||p.sentToProductionAt||p.sentToLocationAt||p.factionSentAt||p.productionSentAt);
   active.push({key,source:'production',productionId:sid(p.id??p.__hlgbId),orderId:sid(p.orderId),productId:pid,orderNo:o?routeOrderNo9249(o):'',product:name,qty,stage:p.stage||'Em produção',op:p.op||'',direction:sent?'pickup':'carry',sent});
 }
 for(const c of arr('capacityAssignments')){
   if(routeWrittenOff9733(c,writtenOff))continue;
   const same=loc.type==='Facção'?sid(c.factionId)===sid(loc.id):sid(c.locationId||c.productionLocationId)===sid(loc.id);if(!same)continue;
   const o=arr('orders').find(x=>sid(x.id)===sid(c.orderId)),pid=sid(c.productId),dupe=sid(c.orderId)+'|'+pid;if(seen.has(dupe)||knownPairs.has(dupe)||!live(c))continue;
   const prod=arr('products').find(x=>sid(x.id)===pid),qty=q(c.pieces||c.qty||c.planned);if(qty<=0)continue;
   planned.push({key:'capacity:'+sid(c.id??dupe),source:'capacity',orderId:sid(c.orderId),productId:pid,orderNo:o?routeOrderNo9249(o):'',product:c.productName||prod?.name||'Produto',qty,stage:'Planejado para o local',direction:'carry'});
 }
 return {active,planned};
}
function routeAssignedLine9249(x){return (x.orderNo?'Pedido #'+x.orderNo+' — ':'')+(x.product||'Produto')+' — '+q(x.qty).toLocaleString('pt-BR')+' pç'}
function routeItemHtml9249(x){const line=routeAssignedLine9249(x),dir=x.direction==='pickup'?'pickup':'carry';return '<div class="ops-route-item9422" data-route-item9249="1" data-key="'+escSafe(x.key||line)+'" data-line="'+escSafe(line)+'" data-direction="'+dir+'" data-source="'+escSafe(x.source||'')+'" data-production-id="'+escSafe(x.productionId||'')+'" data-order-id="'+escSafe(x.orderId||'')+'" data-product-id="'+escSafe(x.productId||'')+'" style="display:flex;justify-content:space-between;gap:10px;align-items:center;padding:8px 0;border-bottom:1px solid #eee"><div><b>'+escSafe(line)+'</b><div class="sub">'+escSafe(x.stage||'')+(x.sent?' · já enviado ao local':' · ainda não enviado')+'</div></div><div style="display:flex;gap:6px;flex-wrap:wrap"><button type="button" class="'+(dir==='carry'?'primary':'secondary')+'" data-dir="carry" onclick="routeItemDirection9249(this,\'carry\')">➜ LEVAR</button><button type="button" class="'+(dir==='pickup'?'primary':'secondary')+'" data-dir="pickup" onclick="routeItemDirection9249(this,\'pickup\')">⬅ BUSCAR</button><button type="button" class="secondary" onclick="routeRemoveItem9683(this)">Retirar da rota</button></div></div>'}
function routeLines9249(v){return sid(v).split(/\n+/).map(x=>x.trim()).filter(Boolean)}
function routeSyncDirections9249(stop){if(!stop)return;const carry=stop.querySelector('.ops-route-carry'),pickup=stop.querySelector('.ops-route-pickup'),items=[...stop.querySelectorAll('.ops-route-assigned [data-route-item9249]')],known=new Set(items.map(x=>sid(x.dataset.line)));let c=routeLines9249(carry?.value).filter(x=>!known.has(x)),b=routeLines9249(pickup?.value).filter(x=>!known.has(x));for(const it of items){const line=sid(it.dataset.line);if(!line)continue;(it.dataset.direction==='pickup'?b:c).push(line)}if(carry)carry.value=[...new Set(c)].join('\n');if(pickup)pickup.value=[...new Set(b)].join('\n')}
// Only the selected item is edited; do not resurrect other omitted suggestions.
function routeEditLine9683(stop,line,direction){
 const carry=stop.querySelector('.ops-route-carry'),pickup=stop.querySelector('.ops-route-pickup');
 if(!line||!carry||!pickup)return;
 const c=routeLines9249(carry.value).filter(x=>x!==line),p=routeLines9249(pickup.value).filter(x=>x!==line);
 if(direction==='carry')c.push(line);if(direction==='pickup')p.push(line);
 carry.value=[...new Set(c)].join('\n');pickup.value=[...new Set(p)].join('\n');
}
window.routeItemDirection9249=function(btn,dir){const item=btn?.closest?.('[data-route-item9249]'),stop=btn?.closest?.('.ops-route-stop');if(!item||!stop)return;item.dataset.direction=dir==='pickup'?'pickup':'carry';delete item.dataset.routeNewCandidate9683;item.querySelectorAll('button[data-dir]').forEach(b=>b.className=b.dataset.dir===item.dataset.direction?'primary':'secondary');routeEditLine9683(stop,sid(item.dataset.line),item.dataset.direction)};
window.routeRemoveItem9683=function(btn){const item=btn?.closest?.('[data-route-item9249]'),stop=btn?.closest?.('.ops-route-stop');if(!item||!stop)return;delete item.dataset.routeNewCandidate9683;routeEditLine9683(stop,sid(item.dataset.line),null);item.querySelectorAll('button[data-dir]').forEach(b=>b.className='secondary')};
window.routeMoveStop9683=function(btn,delta){const stop=btn?.closest?.('.ops-route-stop'),parent=stop?.parentElement;if(!parent||parent.id!=='opsRouteStops')return;if(delta===-1&&stop.previousElementSibling)parent.insertBefore(stop,stop.previousElementSibling);if(delta===1&&stop.nextElementSibling)parent.insertBefore(stop.nextElementSibling,stop)};
window.routeRefreshAssigned9683=async function(btn){
 const stop=btn?.closest?.('.ops-route-stop'),select=stop?.querySelector('.ops-route-loc'),box=stop?.querySelector('.ops-route-assigned'),notice=stop?.querySelector('.ops-route-refresh-status');
 const loc=routeResolveLocation9778(select);
 if(!stop||!box||!notice||!loc||loc.type!=='Facção'){if(notice)notice.textContent='Escolha uma facção para consultar os modelos.';return}
 const token=typeof cloudAccessToken!=='undefined'?cloudAccessToken:null;
 if(!token||typeof cloudRequest!=='function'){notice.textContent='Consulta à nuvem indisponível. Não foi feita nenhuma alteração.';return}
 const generation=(stop.__routeRefresh9683||0)+1;stop.__routeRefresh9683=generation;
 const valid=()=>stop.isConnected&&stop.__routeRefresh9683===generation&&stop.dataset.routeLocationKey9534===sid(loc.type)+'|'+sid(loc.id)&&routeLocationKey9778(routeResolveLocation9778(select))===routeLocationKey9778(loc)&&typeof cloudAccessToken!=='undefined'&&cloudAccessToken===token;
 btn.disabled=true;notice.textContent='Consultando produção atual desta facção…';
 try{
  const rows=await cloudRequest('hlgb_records?select=entity_id,data,deleted_at&module=eq.production&deleted_at=is.null&'+encodeURIComponent('data->>factionId')+'=eq.'+encodeURIComponent(sid(loc.id))+'&limit=501',{method:'GET'});
  if(!valid())return;
  if(!Array.isArray(rows)||rows.length>=501||rows.some(x=>!x?.data||x.deleted_at||sid(x.entity_id)!==sid(x.data.id)||sid(x.data.factionId)!==sid(loc.id))||new Set(rows.map(x=>sid(x.entity_id))).size!==rows.length)throw Error('Resposta incompleta ou inconsistente');
  const candidates=routeAssignedProducts9249(loc,rows.map(x=>x.data)).active,existing=new Map([...box.querySelectorAll('[data-route-item9249]')].map(x=>[sid(x.dataset.key),x]));
  let added=0,changed=0;
  const saved=stop.__routeSaved9683,sameSaved=saved&&sid(saved.locationId)===sid(loc.id)&&sid(saved.type)===sid(loc.type);
  const savedItems=sameSaved&&Array.isArray(saved.routeItems)?saved.routeItems:[];
  for(const item of candidates){
   const line=routeAssignedLine9249(item),prior=existing.get(item.key);
   const c=routeLines9249(stop.querySelector('.ops-route-carry').value),p=routeLines9249(stop.querySelector('.ops-route-pickup').value);
   if(prior){
    if(sid(prior.dataset.line)!==line){changed++;continue}
    if(prior.dataset.routeNewCandidate9683==='1'){
     delete prior.dataset.routeNewCandidate9683;
     if(!c.includes(line)&&!p.includes(line)){routeEditLine9683(stop,line,item.direction);prior.dataset.direction=item.direction;prior.querySelectorAll('button[data-dir]').forEach(b=>b.className=b.dataset.dir===item.direction?'primary':'secondary');added++}
    }
    continue;
   }
   const savedItem=savedItems.find(x=>sid(x.key)===item.key);
   if(savedItem&&sid(savedItem.line)!==line){changed++;continue}
   box.insertAdjacentHTML('beforeend',routeItemHtml9249(item));const node=box.lastElementChild;existing.set(item.key,node);
   // Saved exclusions are intentional, even when the old local snapshot lacked the item.
   if(savedItem&&!c.includes(line)&&!p.includes(line)){node.querySelectorAll('button[data-dir]').forEach(b=>b.className='secondary');continue}
   if(!c.includes(line)&&!p.includes(line)){routeEditLine9683(stop,line,item.direction);added++}
  }
  const index=routeWriteoffIndex9733(),stale=[...savedItems,...[...box.querySelectorAll('[data-route-item9249]')].map(x=>({orderId:x.dataset.orderId,productId:x.dataset.productId,line:x.dataset.line}))].filter(x=>routeWrittenOff9733(x,index)&&[...routeLines9249(stop.querySelector('.ops-route-carry').value),...routeLines9249(stop.querySelector('.ops-route-pickup').value)].includes(x.line));
  notice.textContent=(stale.length?'Atenção: item com baixa operacional ainda está no roteiro. Retire a linha identificada antes de salvar. ':'')+added+' modelo(s) novo(s) incluído(s) no rascunho. '+(changed?changed+' modelo(s) com quantidade ou descrição diferente; confira antes de salvar. ':'')+'Confira LEVAR/BUSCAR e salve a rota. Nenhuma produção foi alterada.';
 }catch(e){if(valid())notice.textContent='Não foi possível atualizar os modelos da nuvem. Rascunho preservado.'}
 finally{if(btn.isConnected&&stop.__routeRefresh9683===generation)btn.disabled=false}
};
window.routeRefreshAll9684=async function(btn){
 const host=document.getElementById('opsRouteStops'),notice=document.getElementById('opsRouteRefreshAllStatus9684');
 if(!host||!notice||btn.disabled)return;
 const stops=[...host.querySelectorAll('.ops-route-stop')].filter(stop=>/^(Facção|Confecção)\|/.test(stop.dataset.routeLocationKey9534||''));
 if(!stops.length){notice.textContent='Nenhuma facção ou confecção selecionada para conferir.';return}
 btn.disabled=true;let checked=0,verifiedReturns=0;
 try{
  for(const stop of stops){
   if(!host.isConnected||!btn.isConnected)return;
   if(!stop.isConnected)continue;
   const loc=routeResolveLocation9778(stop.querySelector('.ops-route-loc'));
   const key=loc?routeLocationKey9778(loc):'';
   if(!loc||stop.dataset.routeLocationKey9534!==sid(loc.type)+'|'+sid(loc.id))continue;
   notice.textContent='Consultando '+(checked+1)+' de '+stops.length+' paradas…';
   const one=stop.querySelector('button[data-route-refresh9684]');
   if(loc.type==='Facção'&&one&&!one.disabled)await window.routeRefreshAssigned9683(one);
   if(!host.isConnected||!btn.isConnected)return;
   if(!stop.isConnected||routeLocationKey9778(routeResolveLocation9778(stop.querySelector('.ops-route-loc')))!==key)continue;
   // Explicit refresh preserves previous removals; new notes remain available for operator selection.
   await routeReturns9985(stop,loc,false);checked++;
   if(stop.isConnected&&routeLocationKey9778(routeResolveLocation9778(stop.querySelector('.ops-route-loc')))===key&&stop.__returnVerified9986===true)verifiedReturns++;
  }
  if(host.isConnected)notice.textContent=checked+' parada(s) consultada(s). Devoluções conferidas: '+verifiedReturns+' de '+stops.length+'. Confira o resultado individual de cada local antes de salvar; nenhuma rota foi gravada.';
 }finally{if(btn.isConnected)btn.disabled=false}
};
window.routeLocationChanged9249=function(select){
 const stop=select?.closest?.('.ops-route-stop'),selectedIndex=sid(select?.value);
 const loc=routeResolveLocation9778(select);
 const box=stop?.querySelector('.ops-route-assigned'),carry=stop?.querySelector('.ops-route-carry'),pickup=stop?.querySelector('.ops-route-pickup');
 if(!stop||!box)return;
 if(!loc){clearRouteReturns9985(stop,true);stop.__routeRefresh9683=(stop.__routeRefresh9683||0)+1;delete stop.dataset.routeLocationKey9534;box.innerHTML='<div class="sub">Escolha a facção ou confecção para ver seus produtos.</div>';const btn=stop.querySelector('button[data-route-refresh9684]');if(btn)btn.disabled=false;return}
 const locationKey=sid(loc.type)+'|'+sid(loc.id),previous=stop.dataset.routeLocationKey9534||'';stop.__routeRefresh9683=(stop.__routeRefresh9683||0)+1;
 // Ao mudar de Roseli para Luana, retirar somente as linhas AUTOGERADAS
 // pela parada anterior. Os itens manuais permanecem.
 if(previous&&previous!==locationKey){
  clearRouteReturns9985(stop,true);
  const oldLines=new Set([...box.querySelectorAll('[data-route-item9249]')].map(x=>sid(x.dataset.line)).filter(Boolean));
  if(carry)carry.value=routeLines9249(carry.value).filter(x=>!oldLines.has(x)).join('\n');
  if(pickup)pickup.value=routeLines9249(pickup.value).filter(x=>!oldLines.has(x)).join('\n');
 }
 stop.dataset.routeLocationKey9534=locationKey;
 const data=routeAssignedProducts9249(loc),items=[...data.active,...data.planned],saved=stop.__routeSaved9683;
 // Não reutilizar direções da facção do índice anterior se paradas mudaram.
 const sameSaved=!!saved&&sid(saved.locationId)===sid(loc.id)&&sid(saved.type)===sid(loc.type);
 const savedItems=sameSaved&&Array.isArray(saved.routeItems)?saved.routeItems:[];
 const carryExisting=new Set(routeLines9249(carry?.value)),pickupExisting=new Set(routeLines9249(pickup?.value));
 for(const x of items){const line=routeAssignedLine9249(x),sv=savedItems.find(y=>sid(y.key)===sid(x.key)||sid(y.line)===line);if(pickupExisting.has(line))x.direction='pickup';else if(carryExisting.has(line))x.direction='carry';else if(sv?.direction)x.direction=sv.direction}
 box.innerHTML=items.length?'<div class="panel" style="padding:10px;background:#fff"><b>📦 O que fazer neste local</b><div class="sub">O sistema sugere <b>LEVAR</b> quando o produto foi atribuído mas ainda não foi enviado e <b>BUSCAR</b> quando já existe envio registrado. Você pode trocar pelo botão.</div>'+items.map(routeItemHtml9249).join('')+'</div>':'<div class="sub">Nenhum produto atribuído a este local agora. Use os campos abaixo para itens manuais.</div>';
 if(!sameSaved||previous&&previous!==locationKey)routeSyncDirections9249(stop);
 else for(const item of box.querySelectorAll('[data-route-item9249]'))if(!carryExisting.has(sid(item.dataset.line))&&!pickupExisting.has(sid(item.dataset.line))){item.querySelectorAll('button[data-dir]').forEach(b=>b.className='secondary');if(!savedItems.some(x=>sid(x.key)===sid(item.dataset.key)||sid(x.line)===sid(item.dataset.line)))item.dataset.routeNewCandidate9683='1'}
 if(['Facção','Confecção'].includes(loc.type))void routeReturns9985(stop,loc,!sameSaved&&previous!==locationKey);
 const refresh=stop.querySelector('button[data-route-refresh9684]');if(refresh){refresh.disabled=false;if(loc.type==='Facção'&&!sameSaved)void window.routeRefreshAssigned9683(refresh);else{const notice=stop.querySelector('.ops-route-refresh-status');if(notice)notice.textContent=''}}
};

// Keep an uncertain new-route attempt recoverable within this authenticated page.
let unresolvedNewRoute9704=null;
// A new editor may follow a browser reload, when the in-memory draft no longer exists.
// Do not create a second identity while another route has unverified durable operations.
async function otherPendingRoutes9718(draftId){
 const guard=window.hlgbWalIdbGuard9536;
 if(typeof guard?.probe!=='function'||typeof guard?.ids!=='function')throw Error('Conferência das pendências locais indisponível. Não crie outra rota antes de verificar.');
 await guard.probe();const state=guard.status?.();
 if(!state||state.unsupported||state.readFailed||state.localReadFailed||!(state.probes>0))throw Error('Pendências locais de rotas ainda não verificadas. Não crie outra rota antes de conferir.');
 const ids=new Set([...guard.ids()].filter(k=>k.startsWith('routePlans::')).map(k=>k.slice('routePlans::'.length)));
 for(const [key,kind] of [['hlgb_durable_wal_v1','wal'],['hlgb_records_pending_v91','pending']]){
  const raw=localStorage.getItem(key);if(raw===null)continue;
  const value=JSON.parse(raw);if(!value||typeof value!=='object')throw Error('Fila local inválida. Não crie outra rota antes de verificar.');
  const container=kind==='wal'?value.entries:value.modules;
  if(!container||typeof container!=='object'||Array.isArray(container))throw Error('Fila local inválida. Não crie outra rota antes de verificar.');
  const rows=kind==='wal'?Object.values(container).filter(x=>x?.module==='routePlans'):container.routePlans||[];
  if(!Array.isArray(rows))throw Error('Fila de rotas inválida.');
  for(const x of rows){const id=sid(x?.id||x?.entity_id);if(!id)throw Error('Pendência de rota sem identificação.');ids.add(id)}
 }
 ids.delete(sid(draftId));return ids.size;
}
function openRouteEditor(r,resume=null){
 r=r?clone(r):null;
 const initial=r||resume;
 window.__opsRouteStops9249=clone(initial?.stops||[]);
 // Uma única identidade para a rota durante a vida deste editor.
 // Repetir clique ou aguardar POST lento NUNCA cria um segundo ID.
 const draftId=sid(initial?.id||('route-'+Date.now()+'-'+Math.floor(Math.random()*10000)));
 const createdAt=initial?.createdAt||new Date().toISOString();
 let saveBusy=false,lastAttempt=resume?clone(resume):null;
 const body='<div class="grid"><div class="field"><label>Data</label><input id="opsRouteDate" type="date" value="'+escSafe(initial?.date||today())+'"></div><div class="field"><label>Responsável / motorista</label><input id="opsRouteDriver" value="'+escSafe(initial?.driver||'')+'"></div><div class="field"><label>Status</label><select id="opsRouteStatus"><option>Planejada</option><option>Em rota</option><option>Concluída</option></select></div></div><div class="field"><label>Anotações gerais</label><textarea id="opsRouteGeneral" rows="3">'+escSafe(initial?.notes||'')+'</textarea></div><div id="opsRouteStops">'+(initial?.stops||[]).map(routeStopHtml).join('')+'</div><button type="button" class="secondary" onclick="addRouteStop9249()">+ Adicionar parada</button><button type="button" class="secondary" onclick="routeRefreshAll9684(this)">Atualizar todas as facções e confecções</button><div id="opsRouteRefreshAllStatus9684" class="sub" role="status" aria-live="polite"></div>'+
 '<div class="toolbar" style="margin-top:12px"><button type="button" class="secondary" id="opsRouteVerify9534">🔍 Verificar gravação na nuvem</button><button class="primary modalSave">Salvar rota</button></div>'+
 '<div id="opsRouteCloudStatus9534" role="status" aria-live="polite" class="sub" style="margin-top:10px">A rota só será considerada salva depois da confirmação da nuvem.</div>';
 async function finalizeIfConfirmed(attempt,reason){
  let proof;
  try{proof=await routeRemoteProof9534(attempt)}
  catch(e){routeStatus9534('Não foi possível verificar a nuvem agora: '+sid(e?.message||e)+'. A edição continua aberta; não crie uma segunda rota.');return false}
  if(proof.status==='confirmed'){
   let current;
   try{current=routeCollect9534(r,draftId,createdAt)}
   catch(e){routeStatus9534('Registro encontrado na nuvem, mas há alterações não conferidas no editor. Revise as paradas antes de fechar.');return false}
   if(routeFingerprint9534(current)!==routeFingerprint9534(attempt)){
    routeStatus9534('A gravação anterior está na nuvem, mas você fez novas alterações depois dela. Estas alterações ainda não foram confirmadas.');return false
   }
   upsertLocal('routePlans',proof.data);if(unresolvedNewRoute9704?.row?.id===draftId)unresolvedNewRoute9704=null;closeModal();renderRoutes();
   if(reason==='timeout')alert('✅ Rota confirmada na nuvem após a demora da resposta.');
   return true;
  }
  if(proof.status==='deleted'||proof.status==='invalid'){
   routeStatus9534(proof.status==='deleted'?'Esta rota foi excluída na nuvem. Não recriar automaticamente. Confira o histórico.':'Resposta remota sem identidade ou revisão comprovada. Não reenviar até conferir.');
   return false;
  }
  routeStatus9534(proof.status==='different'?
   'Já existe esta rota na nuvem, porém com conteúdo diferente (revisão '+proof.revision+'). Não substituir automaticamente. Confira as alterações.':
   'A rota '+draftId+' ainda não está confirmada na nuvem. Seu formulário permanece aberto e a pendência de gravação não será apagada. Use Verificar gravação novamente antes de reenviar.');
  return false;
 }
 openModal(r?'Editar rota':'Nova rota',body,async()=>{
  if(saveBusy)return;
  let row;
  try{row=routeCollect9534(r,draftId,createdAt)}
  catch(e){routeStatus9534(sid(e.message||e));return}
  saveBusy=true;let writeStarted=false;
  const saveButton=document.querySelector('#modal .modalSave');
  if(saveButton)saveButton.disabled=true;
  routeStatus9534('Salvando a rota '+draftId+' e aguardando confirmação da nuvem…');
  try{
   if(r){
    const proof=await routeRemoteProof9534(r);
    if(proof.status!=='confirmed'){routeStatus9534('A rota na nuvem mudou ou está indisponível. Edição preservada; nenhuma gravação enviada. Confira a versão atual antes de salvar.');return}
    if(!document.getElementById('opsRouteStops')||!saveButton?.isConnected||routeFingerprint9534(routeCollect9534(r,draftId,createdAt))!==routeFingerprint9534(row)){routeStatus9534('O formulário mudou durante a conferência. Confira e salve novamente.');return}
   }
   if(!r&&lastAttempt){
    const prior=await routeRemoteProof9534(lastAttempt);
    if(prior.status==='confirmed'){await finalizeIfConfirmed(lastAttempt,'retry');return}
    if(prior.status!=='missing'||routeFingerprint9534(lastAttempt)!==routeFingerprint9534(row)){routeStatus9534('Tentativa anterior ainda não reconciliada. Verifique a gravação antes de alterar ou reenviar a rota.');return}
    if(!saveButton?.isConnected||routeFingerprint9534(routeCollect9534(r,draftId,createdAt))!==routeFingerprint9534(row)){routeStatus9534('O formulário mudou durante a conferência. Confira novamente.');return}
   }
   if(!r&&!lastAttempt){
    const other=await otherPendingRoutes9718(draftId);
    if(other){routeStatus9534('Existem '+other+' rota(s) com gravação local pendente. Confira a rota anterior e o Auditor antes de criar outra. Nenhuma nova gravação enviada.');return}
    if(!saveButton?.isConnected||routeFingerprint9534(routeCollect9534(r,draftId,createdAt))!==routeFingerprint9534(row)){routeStatus9534('O formulário mudou durante a conferência. Confira novamente.');return}
   }
   lastAttempt=clone(row);writeStarted=true;
   if(!r)unresolvedNewRoute9704={row:clone(row),busy:true};
   await saveRow('routePlans',row);
   await finalizeIfConfirmed(row,'post');
  }catch(e){
   const timeout=e?.code==='HLGB_CLOUD_TIMEOUT'||/timeout|abort|demorou demais/i.test(sid(e?.message||e));
   if(timeout&&writeStarted){
    // O POST pode ter sido aplicado mesmo quando o Safari recebeu timeout.
    const confirmed=await finalizeIfConfirmed(row,'timeout');
    if(!confirmed)console.warn('[HLGB rota 95.34] POST sem prova final; preservar editor e WAL',e);
   }else{
    routeStatus9534((writeStarted?'Erro ao salvar rota: ':'Não foi possível conferir a rota antes de gravar: ')+sid(e?.message||e)+'. A edição está preservada. Verifique o servidor antes de tentar novamente.');
   }
  }finally{
   saveBusy=false;
   if(unresolvedNewRoute9704?.row?.id===draftId)unresolvedNewRoute9704.busy=false;
   if(saveButton?.isConnected)saveButton.disabled=false;
  }
 });
 const st=document.getElementById('opsRouteStatus');if(st&&initial?.status)st.value=initial.status;
 const verifyButton=document.getElementById('opsRouteVerify9534');
 if(verifyButton)verifyButton.onclick=async()=>{
  if(saveBusy)return;
  if(!lastAttempt){routeStatus9534('Primeiro tente salvar esta rota para obter um identificador de gravação.');return}
  saveBusy=true;verifyButton.disabled=true;
  try{await finalizeIfConfirmed(lastAttempt,'timeout')}
  finally{saveBusy=false;if(verifyButton.isConnected)verifyButton.disabled=false}
 };
 document.querySelectorAll('#opsRouteStops .ops-route-stop').forEach((stop,i)=>{stop.__routeSaved9683=clone(initial?.stops?.[i]||null);window.routeLocationChanged9249?.(stop.querySelector('.ops-route-loc'))});
}
window.newRoute9249=()=>{
 if(unresolvedNewRoute9704?.busy){routeStatus9534('Aguarde a confirmação da tentativa de gravação em andamento.');return}
 const resume=unresolvedNewRoute9704?.row||null;openRouteEditor(null,resume);
 if(resume)routeStatus9534('Rota pendente recuperada com o mesmo identificador. Verifique a gravação antes de criar outra rota.');
};
window.addEventListener?.('hlgb:logout',()=>{unresolvedNewRoute9704=null});
window.editRoute9249=id=>{const r=arr('routePlans').find(x=>sid(x.id)===sid(id));if(r)openRouteEditor(r)};
window.addRouteStop9249=function(){
 const host=document.getElementById('opsRouteStops');
 if(!host)return;
 host.insertAdjacentHTML('beforeend',routeStopHtml({},host.children.length));
 const sel=host.lastElementChild?.querySelector('.ops-route-loc');
 if(sel)window.routeLocationChanged9249?.(sel);
};
window.deleteRoute9249=async function(id){const r=arr('routePlans').find(x=>sid(x.id)===sid(id));if(!r||!confirm('Excluir esta rota?'))return;try{await saveRow('routePlans',r,true);renderRoutes()}catch(e){alert('Não foi possível excluir: '+(e?.message||e))}};
function printHtml(title,html,css){
 const w=window.open('','_blank');if(!w){alert('Permita pop-ups para imprimir.');return}
 w.document.write('<!doctype html><html><head><meta charset="utf-8"><title>'+escSafe(title)+'</title><style>@page{size:A4;margin:10mm}body{font-family:Arial,sans-serif;color:#111;font-size:12px}h1,h2,h3{margin:0 0 8px}.box{border:1px solid #222;padding:10px;margin:8px 0;break-inside:avoid}.check{font-size:14px;line-height:1.7}.page{page-break-after:always}.page:last-child{page-break-after:auto}table{border-collapse:collapse;width:100%}th,td{border:1px solid #777;padding:5px;text-align:left}'+(css||'')+'</style></head><body>'+html+'<script>window.onload=()=>setTimeout(()=>window.print(),150)<\/script></body></html>');w.document.close();
}
window.printRoute9249=function(id){
 const r=arr('routePlans').find(x=>sid(x.id)===sid(id));if(!r)return;
 const summary='<div class="page"><h1>HLGB CONFECÇÕES — ROTA DE BUSCA E ENTREGA</h1><p><b>Data:</b> '+escSafe(r.date||'')+' &nbsp; <b>Responsável:</b> '+escSafe(r.driver||'')+'</p><p><b>Anotações:</b> '+escSafe(r.notes||'-')+'</p><table><thead><tr><th>#</th><th>Local</th><th>Tipo</th><th>Levar</th><th>Buscar</th><th>OK</th></tr></thead><tbody>'+(r.stops||[]).map((s,i)=>'<tr><td>'+(i+1)+'</td><td><b>'+escSafe(s.name)+'</b><br>'+escSafe(s.address||'')+'</td><td>'+escSafe(s.type)+'</td><td>'+escSafe((s.carry||[]).join(' • '))+'</td><td>'+escSafe((s.pickup||[]).join(' • '))+'</td><td>☐</td></tr>').join('')+'</tbody></table></div>';
 const pages=(r.stops||[]).map((s,i)=>'<div class="page"><h2>CHECKLIST '+(i+1)+' — '+escSafe(s.type)+' · '+escSafe(s.name)+'</h2><p>'+escSafe(s.address||'')+(s.phone?' · '+escSafe(s.phone):'')+'</p><div class="box"><h3>LEVAR</h3><div class="check">'+((s.carry||[]).length?(s.carry||[]).map(x=>'☐ '+escSafe(x)).join('<br>'):'☐ Nada informado')+'</div></div><div class="box"><h3>BUSCAR</h3><div class="check">'+((s.pickup||[]).length?(s.pickup||[]).map(x=>'☐ '+escSafe(x)).join('<br>'):'☐ Nada informado')+'</div></div><div class="box"><h3>OBSERVAÇÕES</h3><p>'+escSafe(s.notes||'')+'</p><br><br><p>Conferido por: _______________________ &nbsp; Horário: ________</p></div></div>').join('');
 printHtml('Rota '+(r.date||''),summary+pages);
};

/* ---------- ETIQUETAS A4 v94.54: lote único e volumes numerados ---------- */
let labelDraft9249=[];
let labelMode9249='large'; // Grande: 2 colunas x 5 linhas = 10 por folha A4.
function labelSize(mode){return mode==='large'?{w:92,h:52,cols:2,rows:5}:mode==='medium'?{w:62,h:40,cols:3,rows:6}:{w:62,h:34,cols:3,rows:7}}
function emptyLabel9249(){return {name:'',model:'',size:'',pieceQty:'',volume:'',date:today(),qty:1}}
function volumeCount9249(v){const n=String(v??'').trim();return /^[1-9]\d*$/.test(n)?Math.min(999,Number(n)):0}
function effectiveLabelQty9249(x){const n=volumeCount9249(x.volume);return n||Math.max(1,Math.min(999,Math.floor(Number(x.qty)||1)))}
function expandedLabels9249(){
 const labels=[];
 for(const x of labelDraft9249){
  if(!String(x.name||x.model||'').trim())continue;
  const total=effectiveLabelQty9249(x),volumes=volumeCount9249(x.volume);
  for(let i=1;i<=total;i++)labels.push({...x,displayVolume:volumes?i+' de '+volumes:(x.volume||'-')});
 }
 return labels;
}
function labelCard9249(x,tag,sz){
 const item=tag==='span'?'span':'div',v=escSafe(x.displayVolume||'-');
 const items=['MODELO: '+escSafe(x.model||'-'),'TAMANHO: '+escSafe(x.size||'-'),'QUANTIDADE: '+escSafe(x.pieceQty||'-'),'VOLUME: '+v,'DATA: '+escSafe(x.date||'-')];
 if(tag==='span')return '<div class="ops-label" style="width:'+sz.w+'mm;height:'+sz.h+'mm"><b>'+escSafe(x.name||'NOME')+'</b>'+items.map(y=>'<span>'+y+'</span>').join('')+'</div>';
 return '<div class="label" style="width:'+sz.w+'mm;height:'+sz.h+'mm"><b>'+escSafe(x.name||'')+'</b>'+items.map(y=>'<div>'+y+'</div>').join('')+'</div>';
}
function labelPages9249(){
 const mode=document.getElementById('opsLabelSize')?.value||labelMode9249,sz=labelSize(mode),labels=expandedLabels9249(),per=sz.cols*sz.rows,pages=[];
 for(let i=0;i<labels.length;i+=per)pages.push(labels.slice(i,i+per));
 return {mode,sz,per,labels,pages};
}
function renderLabels(){
 const h=document.getElementById('etiquetas9249Host');if(!h)return;
 h.innerHTML='<div class="toolbar"><button class="primary" onclick="addLabelRow9249()">+ Adicionar etiqueta/modelo</button><div class="field"><label>Tamanho</label><select id="opsLabelSize" onchange="labelModeChanged9249()"><option value="large">Grande (10 por folha)</option><option value="medium">Média (18 por folha)</option><option value="small">Pequena (21 por folha)</option></select></div><button class="secondary" onclick="printLabels9249()">🖨️ Imprimir todas as etiquetas</button></div><div class="sub" style="margin:8px 0">Monte vários modelos no mesmo lote. Volume 5 gera 5 etiquetas numeradas: 1 de 5 até 5 de 5. Sem volume, escolha a quantidade de etiquetas. A folha Grande comporta 10 etiquetas.</div><div id="opsLabelRows"></div><div id="opsLabelSummary" class="sub" style="margin:10px 0" aria-live="polite"></div><div id="opsLabelPreview"></div>';
 document.getElementById('opsLabelSize').value=labelMode9249;
 if(!labelDraft9249.length)labelDraft9249=[emptyLabel9249()];
 renderLabelDraft9249();
}
window.labelModeChanged9249=function(){syncLabelsFromDom();labelMode9249=document.getElementById('opsLabelSize')?.value||'large';updateLabelPreview9249()};
window.addLabelRow9249=function(){syncLabelsFromDom();labelDraft9249.push(emptyLabel9249());renderLabelDraft9249()};
window.removeLabelRow9249=function(i){syncLabelsFromDom();labelDraft9249.splice(i,1);if(!labelDraft9249.length)labelDraft9249.push(emptyLabel9249());renderLabelDraft9249()};
function syncLabelsFromDom(){
 document.querySelectorAll('#opsLabelRows .ops-label-row').forEach((r,i)=>{
  if(!labelDraft9249[i])return;
  const prev=labelDraft9249[i];
  labelDraft9249[i]={
   name:r.querySelector('.ln')?.value??prev.name,model:r.querySelector('.lm')?.value??prev.model,
   size:r.querySelector('.ls')?.value??prev.size,pieceQty:r.querySelector('.lpq')?.value??prev.pieceQty,
   volume:r.querySelector('.lv')?.value??prev.volume,date:r.querySelector('.ld')?.value||prev.date||today(),
   qty:Math.max(1,Math.min(999,Math.floor(Number(r.querySelector('.lq')?.value)||1)))
  };
 });
}
window.renderLabelDraft9249=function(){
 syncLabelsFromDom();const rows=document.getElementById('opsLabelRows');if(!rows)return;
 rows.innerHTML=labelDraft9249.map((x,i)=>{
  const vol=volumeCount9249(x.volume),qty=effectiveLabelQty9249(x);
  return '<div class="ops-card ops-label-row" style="margin-bottom:8px"><b>Modelo '+(i+1)+'</b><div class="grid">'+
  '<div class="field"><label>Nome / Pessoa / Local</label><input class="ln" value="'+escSafe(x.name)+'" oninput="syncLabelDraft9249()"></div>'+
  '<div class="field"><label>Modelo</label><input class="lm" value="'+escSafe(x.model)+'" oninput="syncLabelDraft9249()"></div>'+
  '<div class="field"><label>Tamanho</label><input class="ls" value="'+escSafe(x.size||'')+'" oninput="syncLabelDraft9249()"></div>'+
  '<div class="field"><label>Quantidade de peças</label><input class="lpq" type="number" min="0" value="'+escSafe(x.pieceQty||'')+'" oninput="syncLabelDraft9249()"></div>'+
  '<div class="field"><label>Volumes (ex.: 5)</label><input class="lv" type="number" min="0" max="999" placeholder="0 = sem numeração" value="'+escSafe(x.volume)+'" oninput="syncLabelDraft9249()"></div>'+
  '<div class="field"><label>Data</label><input class="ld" type="date" value="'+escSafe(x.date)+'" oninput="syncLabelDraft9249()"></div>'+
  '<div class="field"><label>Quantidade de etiquetas</label><input class="lq" type="number" min="1" max="999" value="'+qty+'" '+(vol?'disabled title="A quantidade é igual ao número de volumes"':'')+' oninput="syncLabelDraft9249()"></div></div>'+
  '<div class="sub ops-volume-help">'+(vol?'Será gerada uma etiqueta para cada volume: 1 de '+vol+' até '+vol+' de '+vol+'.':'Defina quantas cópias deste modelo deseja colocar na folha.')+'</div>'+
  '<button class="danger" onclick="removeLabelRow9249('+i+')">Remover</button></div>';
 }).join('');
 updateLabelPreview9249();
}
function updateLabelPreview9249(){
 const {sz,per,labels,pages}=labelPages9249(),sm=document.getElementById('opsLabelSummary'),preview=document.getElementById('opsLabelPreview');
 const last=labels.length%per,remain=last?per-last:0;
 if(sm)sm.textContent=labels.length+' etiqueta(s) de '+labelDraft9249.filter(x=>String(x.name||x.model||'').trim()).length+' modelo(s) · '+pages.length+' folha(s) A4 · '+per+' espaços por folha · '+(remain?remain+' espaço(s) livre(s) na última folha':'folhas completas');
 if(preview)preview.innerHTML=pages.map((part,i)=>'<div style="margin:12px 0 5px;font-weight:700">Folha '+(i+1)+' de '+pages.length+' · '+part.length+'/'+per+' etiquetas</div><div class="ops-label-grid" style="grid-template-columns:repeat('+sz.cols+','+sz.w+'mm);gap:3mm">'+part.map(x=>labelCard9249(x,'span',sz)).join('')+'</div>').join('')||'<div class="sub">Preencha o nome ou modelo para montar a primeira folha.</div>';
 const edits=document.querySelectorAll('#opsLabelRows .ops-label-row');
 edits.forEach((r,i)=>{
  const vol=volumeCount9249(labelDraft9249[i]?.volume),qty=r.querySelector('.lq'),help=r.querySelector('.ops-volume-help');
  if(qty){qty.disabled=!!vol;if(vol)qty.value=String(vol)}
  if(help)help.textContent=vol?'Etiquetas numeradas de 1 de '+vol+' até '+vol+' de '+vol+'.':'Cópias iguais deste modelo, junto com as demais na mesma folha.';
 });
}
window.syncLabelDraft9249=function(){
 syncLabelsFromDom();clearTimeout(window.__opsLabelTimer9249);
 window.__opsLabelTimer9249=setTimeout(updateLabelPreview9249,130);
};
window.printLabels9249=function(){
 syncLabelsFromDom();const {sz,per,labels,pages}=labelPages9249();if(!labels.length)return alert('Adicione pelo menos um modelo antes de imprimir.');
 const html=pages.map(part=>'<div class="page labelpage" style="display:grid;grid-template-columns:repeat('+sz.cols+','+sz.w+'mm);grid-auto-rows:'+sz.h+'mm;gap:3mm;align-content:start">'+part.map(x=>labelCard9249(x,'div',sz)).join('')+'</div>').join('');
 printHtml('Etiquetas A4',html,'.label{border:.3mm solid #111;box-sizing:border-box;padding:3mm;display:flex;flex-direction:column;justify-content:center;overflow:hidden}.label b{font-size:13px;margin-bottom:2mm}.label div{font-size:11px;line-height:1.35}.labelpage{page-break-after:always;break-after:page}.labelpage:last-child{page-break-after:auto;break-after:auto}');
};
window.HLGB_LABEL_BATCH_9454={version:'94.54',getPages:labelPages9249,expand:expandedLabels9249};
 
/* ---------- EMBALAGEM / MODELOS DE ETIQUETA ---------- */
function templateKey(c,p){return sid(c)+'|'+sid(p)}
function labelTemplateFor(c,p){return arr('labelTemplates').find(x=>sid(x.clientId)===sid(c)&&sid(x.productId)===sid(p)&&x.active!==false)||arr('labelTemplates').find(x=>sid(x.clientId)===sid(c)&&!sid(x.productId)&&x.active!==false)||null}
function renderLabelTemplates(){
 const h=document.getElementById('etiquetasEmb9249Host');if(!h)return;
 const rows=arr('labelTemplates').slice().sort((a,b)=>sid(a.clientName).localeCompare(sid(b.clientName),'pt-BR')).map(x=>'<tr><td>'+escSafe(x.clientName||'-')+'</td><td>'+escSafe(x.productName||'Padrão do cliente')+'</td><td>'+escSafe(x.sku||'-')+'</td><td>'+escSafe(x.fileName||x.templateUrl||'Não vinculado')+'</td><td><button class="secondary" onclick="previewLabelTemplate9250(\''+escSafe(x.id)+'\')">👁️ Prévia</button> <button class="primary" onclick="editLabelTemplate9249(\''+escSafe(x.id)+'\')">Editar</button> <button class="danger" onclick="deleteLabelTemplate9249(\''+escSafe(x.id)+'\')">Excluir</button></td></tr>').join('');
 h.innerHTML='<div class="toolbar"><button class="primary" onclick="editLabelTemplate9249()">+ Cadastrar modelo de etiqueta</button></div><div class="sub" style="margin:8px 0">Cadastre um PDF padrão por cliente ou um modelo específico por produto. SKU, URL, CNPJ e campos variáveis ficam associados para uso automático na Embalagem.</div><div class="ops-table">'+(rows?'<table><thead><tr><th>Cliente</th><th>Modelo</th><th>SKU</th><th>PDF / referência</th><th>Ações</th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="empty">Nenhum modelo de etiqueta vinculado.</div>')+'</div>';
}
function fileToDataUrl9250(file){return new Promise((res,rej)=>{const r=new FileReader();r.onload=()=>res(String(r.result||''));r.onerror=()=>rej(r.error||new Error('Falha ao ler arquivo'));r.readAsDataURL(file)})}
window.previewLabelTemplate9250=function(id){
 const x=arr('labelTemplates').find(r=>sid(r.id)===sid(id));if(!x)return;
 const src=x.templateDataUrl||x.templateUrl||'',p=arr('products').find(z=>sid(z.id)===sid(x.productId));
 const info='<div class="panel"><b>'+escSafe(x.clientName||'Cliente')+'</b><br>'+escSafe(x.productName||'Padrão do cliente')+'<br>SKU: '+escSafe(x.sku||p?.code||'-')+'<br>CNPJ: '+escSafe(x.cnpj||'-')+'<br>URL do produto: '+escSafe(x.productUrl||'-')+'</div>';
 const pv=src?'<iframe src="'+escSafe(src)+'" style="width:100%;height:55vh;border:1px solid #ddd;border-radius:10px"></iframe>':'<div class="empty">Sem PDF/link salvo. Os campos variáveis já estão cadastrados.</div>';
 openModal('Pré-visualizar etiqueta',info+pv+'<button class="secondary modalSave">Fechar</button>',()=>closeModal());
};
window.editLabelTemplate9249=function(id){
 const cur=id?arr('labelTemplates').find(x=>sid(x.id)===sid(id)):null,clients=arr('clients').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR')),products=arr('products').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR'));
 const co=clients.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name||'')+'</option>').join(''),po='<option value="">Padrão do cliente (todos os produtos)</option>'+products.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name||'')+'</option>').join('');
 openModal(cur?'Editar modelo de etiqueta':'Cadastrar modelo de etiqueta','<div class="grid"><div class="field"><label>Cliente</label><select id="opsTplClient">'+co+'</select></div><div class="field"><label>Produto</label><select id="opsTplProduct">'+po+'</select></div><div class="field"><label>SKU</label><input id="opsTplSku" value="'+escSafe(cur?.sku||'')+'" placeholder="Se vazio, usa código do produto"></div><div class="field"><label>CNPJ / identificação fixa</label><input id="opsTplCnpj" value="'+escSafe(cur?.cnpj||'')+'"></div><div class="field"><label>URL do produto</label><input id="opsTplProductUrl" value="'+escSafe(cur?.productUrl||'')+'" placeholder="Para QR Code / link"></div><div class="field"><label>Nome do arquivo</label><input id="opsTplFile" value="'+escSafe(cur?.fileName||'')+'"></div><div class="field"><label>PDF/imagem da etiqueta</label><input id="opsTplUpload" type="file" accept=".pdf,application/pdf,image/*"></div><div class="field"><label>Link do modelo (opcional)</label><input id="opsTplUrl" value="'+escSafe(cur?.templateUrl||'')+'" placeholder="https://..."></div></div><div class="field"><label>Campos variáveis / observações</label><textarea id="opsTplFields" placeholder="Ex.: nome, produto, tamanho, CNPJ, SKU, QR Code">'+escSafe(cur?.fieldsNote||'')+'</textarea></div><button class="primary modalSave">Salvar modelo</button>',async()=>{
   const c=clients.find(x=>sid(x.id)===sid(document.getElementById('opsTplClient')?.value)),pid=document.getElementById('opsTplProduct')?.value||'',p=products.find(x=>sid(x.id)===sid(pid))||null;if(!c)return alert('Escolha o cliente.');
   const existing=arr('labelTemplates').find(x=>sid(x.clientId)===sid(c.id)&&sid(x.productId)===sid(pid)&&sid(x.id)!==sid(cur?.id));if(existing&&!confirm('Já existe um modelo para este cliente/produto. Criar outro mesmo assim?'))return;
   let dataUrl=cur?.templateDataUrl||'',fileName=document.getElementById('opsTplFile')?.value?.trim()||cur?.fileName||'',file=document.getElementById('opsTplUpload')?.files?.[0];
   if(file){if(file.size>1800000)return alert('Para salvar o arquivo dentro do HLGB, use até 1,8 MB. Para arquivos maiores, informe uma URL.');dataUrl=await fileToDataUrl9250(file);fileName=file.name}
   const row={...(cur||{}),id:cur?.id||('labeltpl-'+Date.now()),clientId:c.id,clientName:c.name,productId:p?.id||'',productName:p?.name||'',sku:document.getElementById('opsTplSku')?.value?.trim()||p?.code||'',cnpj:document.getElementById('opsTplCnpj')?.value?.trim()||'',productUrl:document.getElementById('opsTplProductUrl')?.value?.trim()||'',fileName,templateDataUrl:dataUrl,templateUrl:document.getElementById('opsTplUrl')?.value?.trim()||'',fieldsNote:document.getElementById('opsTplFields')?.value?.trim()||'',active:true,updatedAt:new Date().toISOString(),createdAt:cur?.createdAt||new Date().toISOString()};
   try{await saveRow('labelTemplates',row);closeModal();renderLabelTemplates();renderPackaging()}catch(e){alert('Não foi possível salvar: '+(e?.message||e))}
 });
 if(cur){document.getElementById('opsTplClient').value=sid(cur.clientId);document.getElementById('opsTplProduct').value=sid(cur.productId)}
};
window.deleteLabelTemplate9249=async function(id){const x=arr('labelTemplates').find(r=>sid(r.id)===sid(id));if(!x||!confirm('Excluir este modelo de etiqueta?'))return;try{await saveRow('labelTemplates',x,true);renderLabelTemplates()}catch(e){alert('Falha ao excluir: '+(e?.message||e))}};
function renderPackaging(){
 const h=document.getElementById('embalagem9249Host');if(!h)return;
 const rows=arr('packagingAssignments').slice().sort((a,b)=>sid(b.date).localeCompare(sid(a.date))).map(x=>{
   const tpl=labelTemplateFor(x.clientId,x.productId);
   return '<tr><td>'+escSafe(x.date||'')+'</td><td><b>'+escSafe(x.packerName||'-')+'</b></td><td>'+escSafe(x.clientName||'-')+'</td><td>'+escSafe(x.productName||'-')+'</td><td>'+escSafe(x.size||'-')+'</td><td>'+q(x.qty).toLocaleString('pt-BR')+'</td><td>'+q(x.doneQty).toLocaleString('pt-BR')+'</td><td>'+q(x.labelQty||x.qty).toLocaleString('pt-BR')+'</td><td class="ops-pack-status">'+(tpl?'✅ '+escSafe(tpl.fileName||'Etiqueta vinculada'):'⚠️ Sem etiqueta')+'</td><td><button class="primary" onclick="editPackaging9249(\''+escSafe(x.id)+'\')">Editar</button> '+(tpl?'<button class="secondary" onclick="previewPackagingLabel9250(\''+escSafe(x.id)+'\')">🏷️ Prévia etiqueta</button>':'')+'</td></tr>';
 }).join('');
 h.innerHTML='<div class="toolbar"><button class="primary" onclick="editPackaging9249()">+ Atribuir para embaladeira</button></div><div class="ops-table">'+(rows?'<table><thead><tr><th>Data</th><th>Embaladeira</th><th>Cliente</th><th>Modelo</th><th>Tamanho</th><th>Qtd.</th><th>Pronto</th><th>Etiquetas</th><th>Etiqueta</th><th>Ações</th></tr></thead><tbody>'+rows+'</tbody></table>':'<div class="empty">Nenhuma atribuição de embalagem.</div>')+'</div>';
}
window.previewPackagingLabel9250=function(id){
 const x=arr('packagingAssignments').find(r=>sid(r.id)===sid(id));if(!x)return;const tpl=labelTemplateFor(x.clientId,x.productId);if(!tpl)return alert('Nenhum modelo de etiqueta vinculado.');
 const p=arr('products').find(z=>sid(z.id)===sid(x.productId)),src=tpl.templateDataUrl||tpl.templateUrl||'',sku=tpl.sku||p?.code||'-';
 const info='<div class="cards"><div class="card"><small>Cliente</small><strong style="font-size:17px">'+escSafe(x.clientName)+'</strong></div><div class="card"><small>Produto</small><strong style="font-size:17px">'+escSafe(x.productName)+'</strong></div><div class="card"><small>Tamanho</small><strong>'+escSafe(x.size||'-')+'</strong></div><div class="card"><small>Etiquetas</small><strong>'+q(x.labelQty||x.qty).toLocaleString('pt-BR')+'</strong></div></div><div class="panel"><b>SKU:</b> '+escSafe(sku)+' · <b>CNPJ:</b> '+escSafe(tpl.cnpj||'-')+'<br><b>URL:</b> '+escSafe(tpl.productUrl||'-')+'<br><b>Campos:</b> '+escSafe(tpl.fieldsNote||'Nome, produto e tamanho conforme o modelo')+'</div>';
 const pv=src?'<iframe src="'+escSafe(src)+'" style="width:100%;height:45vh;border:1px solid #ddd;border-radius:10px"></iframe>':'<div class="empty">Modelo sem PDF/link visual. Os dados variáveis estão prontos para a futura integração com a impressora.</div>';
 openModal('Prévia da etiqueta de embalagem',info+pv+'<button class="secondary modalSave">Fechar</button>',()=>closeModal());
};
window.editPackaging9249=function(id){
 const cur=id?arr('packagingAssignments').find(x=>sid(x.id)===sid(id)):null,emps=arr('employees').filter(x=>x.active!==false),clients=arr('clients'),products=arr('products');
 const eo=emps.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name||'Funcionário')+'</option>').join(''),co=clients.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name||'Cliente')+'</option>').join(''),po=products.map(x=>'<option value="'+escSafe(x.id)+'">'+escSafe(x.name||'Produto')+'</option>').join('');
 openModal(cur?'Editar embalagem':'Atribuir para embaladeira','<div class="grid"><div class="field"><label>Data</label><input id="opsPackDate" type="date" value="'+escSafe(cur?.date||today())+'"></div><div class="field"><label>Embaladeira</label><select id="opsPackEmp">'+eo+'</select></div><div class="field"><label>Cliente</label><select id="opsPackClient">'+co+'</select></div><div class="field"><label>Modelo</label><select id="opsPackProduct">'+po+'</select></div><div class="field"><label>Tamanho / grade</label><input id="opsPackSize" value="'+escSafe(cur?.size||'')+'" placeholder="Ex.: M"></div><div class="field"><label>Quantidade enviada</label><input id="opsPackQty" type="number" min="0" value="'+q(cur?.qty)+'"></div><div class="field"><label>Quantidade pronta</label><input id="opsPackDone" type="number" min="0" value="'+q(cur?.doneQty)+'"></div><div class="field"><label>Quantidade de etiquetas</label><input id="opsPackLabelQty" type="number" min="0" value="'+q(cur?.labelQty||cur?.qty)+'"></div></div><div class="field"><label>Observações</label><textarea id="opsPackNotes">'+escSafe(cur?.notes||'')+'</textarea></div><button class="primary modalSave">Salvar atribuição</button>',async()=>{
   const e=emps.find(x=>sid(x.id)===sid(document.getElementById('opsPackEmp')?.value)),c=clients.find(x=>sid(x.id)===sid(document.getElementById('opsPackClient')?.value)),p=products.find(x=>sid(x.id)===sid(document.getElementById('opsPackProduct')?.value));if(!e||!c||!p)return alert('Escolha embaladeira, cliente e modelo.');
   const qty=Math.floor(q(document.getElementById('opsPackQty')?.value)),done=Math.floor(q(document.getElementById('opsPackDone')?.value)),labelQty=Math.floor(q(document.getElementById('opsPackLabelQty')?.value)||qty);if(done>qty)return alert('Quantidade pronta não pode ser maior que a quantidade enviada.');
   const row={...(cur||{}),id:cur?.id||('pack-'+Date.now()),date:document.getElementById('opsPackDate')?.value||today(),packerId:e.id,packerName:e.name,clientId:c.id,clientName:c.name,productId:p.id,productName:p.name,size:document.getElementById('opsPackSize')?.value?.trim()||'',qty,doneQty:done,labelQty,notes:document.getElementById('opsPackNotes')?.value?.trim()||'',status:done>=qty&&qty>0?'Concluído':done>0?'Parcial':'Aguardando',updatedAt:new Date().toISOString(),createdAt:cur?.createdAt||new Date().toISOString()};
   try{await saveRow('packagingAssignments',row);closeModal();renderPackaging()}catch(err){alert('Não foi possível salvar: '+(err?.message||err))}
 });
 if(cur){document.getElementById('opsPackEmp').value=sid(cur.packerId);document.getElementById('opsPackClient').value=sid(cur.clientId);document.getElementById('opsPackProduct').value=sid(cur.productId)}
};

/* ---------- REGULARIZAÇÃO HISTÓRICA ---------- */
let histDraft9249=[];
function parseHistLine(line){
 const p=line.split(/[;\t]/).map(x=>x.trim());if(p.length<3)return null;
 return {client:p[0]||'',product:p[1]||'',qty:Math.floor(q(p[2])),date:p[3]||today(),value:q(String(p[4]||'').replace(',','.')),orderNo:p[5]||'',status:'Prévia'};
}

function histNorm9249(v){return sid(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/\s+/g,' ').trim()}
function histDate9249(text){
 let m=sid(text).match(/\b(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{2,4})\b/);if(m){let y=m[3];if(y.length===2)y='20'+y;return y+'-'+String(m[2]).padStart(2,'0')+'-'+String(m[1]).padStart(2,'0')}
 m=sid(text).match(/\b(\d{4})-(\d{2})-(\d{2})\b/);return m?m[0]:today();
}
function histOrder9249(text){return (sid(text).match(/(?:pedido|ped\.?|ordem)[^0-9]{0,8}#?\s*(\d{1,20})/i)||[])[1]||''}
function histClient9249(text){
 const n=histNorm9249(text),aliases=arr('clientAliases').filter(a=>a?.alias&&n.includes(histNorm9249(a.alias))).sort((a,b)=>sid(b.alias).length-sid(a.alias).length);if(aliases[0]){const c=arr('clients').find(x=>sid(x.id)===sid(aliases[0].clientId));if(c)return c}return arr('clients').filter(c=>c?.name&&n.includes(histNorm9249(c.name))).sort((a,b)=>sid(b.name).length-sid(a.name).length)[0]||null;
}
function histMoney9249(v){
 const x=sid(v).replace(/R\$/gi,'').replace(/\s/g,'').replace(/\.(?=\d{3}(?:\D|$))/g,'').replace(',','.');
 return Math.max(0,Number(x)||0);
}
function histCatalogProduct9249(name){
 const raw=sid(name).trim(),n=histNorm9249(raw);if(!n)return null;
 const ps=arr('products');
 const alias=arr('productAliases').find(a=>a.type==='own'&&histNorm9249(a.alias)===n);if(alias){const ap=ps.find(x=>sid(x.id)===sid(alias.productId));if(ap)return ap}
 let exact=ps.find(x=>histNorm9249(x?.name)===n);if(exact)return exact;
 exact=ps.find(x=>n.includes(histNorm9249(x?.name))||histNorm9249(x?.name).includes(n));if(exact)return exact;
 const toks=n.split(/\s+/).filter(x=>x.length>=3),ranked=ps.map(p=>{
   const pn=histNorm9249(p?.name),pt=pn.split(/\s+/).filter(x=>x.length>=3),score=toks.filter(t=>pt.some(z=>z===t||z.includes(t)||t.includes(z))).length;
   return {p,score};
 }).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||sid(b.p?.name).length-sid(a.p?.name).length);
 return ranked[0]?.p||null;
}
function histClientExact9249(name){
 const n=histNorm9249(name);if(!n)return null;
 const cs=arr('clients'),alias=arr('clientAliases').find(a=>histNorm9249(a.alias)===n);if(alias){const c=cs.find(x=>sid(x.id)===sid(alias.clientId));if(c)return c}return cs.find(x=>histNorm9249(x?.name)===n)||cs.find(x=>histNorm9249(x?.name).includes(n)||n.includes(histNorm9249(x?.name)))||null;
}
function histNoteBlocks9249(text){
 const t=sid(text).replace(/\u00a0/g,' ').replace(/\r/g,'\n');
 const re=/HLGB\s+Confec(?:c|ç)[oõ]es/ig,matches=[...t.matchAll(re)],blocks=[];
 if(!matches.length)return [t];
 for(let i=0;i<matches.length;i++){const a=matches[i].index,b=i+1<matches.length?matches[i+1].index:t.length;blocks.push(t.slice(a,b))}
 return blocks;
}
function histRowsFromText9249(text){
 const out=[],seen=new Set(),blocks=histNoteBlocks9249(text);
 for(const block of blocks){
   const clientRaw=(block.match(/Nome\s+Cliente\s+([\s\S]*?)(?=\s+Prazo\s+de\s+Vencimento)/i)||[])[1]?.trim()||'';
   const client=histClientExact9249(clientRaw);
   const date=(block.match(/Data\s+de\s+Entrega\s+(\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4})/i)||[])[1]||'';
   const orderNo=(block.match(/Numero\s+De\s+Nota\s+#?\s*(\d{1,20})/i)||[])[1]||'';
   const isoDate=histDate9249(date);
   let body=block;
   const h=body.search(/Descri[cç][aã]o\s+Produto\s+Quantidade\s+Produto\s+Valor\s+Unitario\s+Total\s+Volume/i);
   if(h>=0)body=body.slice(h);
   const vt=body.search(/Valor\s+Total/i);if(vt>=0)body=body.slice(0,vt);
   const rowRe=/([A-Za-zÀ-ÿ0-9][A-Za-zÀ-ÿ0-9\s./_-]*?)\s+(\d{1,7})\s+R\$\s*([\d.]+,\d{2})\s+R\$\s*([\d.]+,\d{2})/g;
   let m;
   while((m=rowRe.exec(body))){
     let productRaw=sid(m[1]).replace(/Descri[cç][aã]o\s+Produto[\s\S]*$/i,'').trim();
     productRaw=productRaw.replace(/^(?:Volume\s+)?/i,'').trim();
     if(!productRaw||/valor\s+total|prazo|data\s+de|numero\s+de\s+nota|nome\s+cliente/i.test(productRaw))continue;
     const qty=Math.floor(q(m[2])),unit=histMoney9249(m[3]),total=histMoney9249(m[4]);if(!qty)continue;
     const p=histCatalogProduct9249(productRaw);
     const key=[orderNo,clientRaw,productRaw,qty,total].join('|');if(seen.has(key))continue;seen.add(key);
     out.push({
       client:client?.name||clientRaw,
       clientId:client?.id||'',
       clientMatched:!!client,
       product:p?.name||productRaw,
       productRaw,
       productId:p?.id||'',
       productMatched:!!p,
       qty,
       date:isoDate,
       value:total,
       unitPrice:unit,
       orderNo,
       status:'Prévia PDF'
     });
   }
 }
 if(out.length)return out;
 // fallback para PDFs/listas sem o layout de notas HLGB
 const client=histClient9249(text),date=histDate9249(text),orderNo=histOrder9249(text),lines=sid(text).split(/\r?\n/).map(x=>x.trim()).filter(Boolean),products=arr('products').slice().sort((a,b)=>sid(b.name).length-sid(a.name).length);
 for(const line of lines){
   const nl=histNorm9249(line),p=products.find(x=>x?.name&&nl.includes(histNorm9249(x.name)));if(!p)continue;
   const nums=(line.match(/\b\d{1,6}\b/g)||[]).map(Number).filter(x=>x>0&&x<1000000);if(!nums.length)continue;
   const key=sid(p.id)+'|'+nums[0]+'|'+line;if(seen.has(key))continue;seen.add(key);
   out.push({client:client?.name||'',clientId:client?.id||'',clientMatched:!!client,product:p.name,productRaw:p.name,productId:p.id,productMatched:true,qty:nums[0],date,value:0,unitPrice:0,orderNo,status:'Prévia PDF'});
 }
 return out;
}
async function histReadFileText9249(file){
 if(!file)return '';
 if(window.hlgbAssistantOrderImport&&typeof window.hlgbAssistantOrderImport.fileText==='function')return await window.hlgbAssistantOrderImport.fileText(file);
 if(window.hlgbPurchaseNoteImport&&typeof window.hlgbPurchaseNoteImport.readFile==='function')return await window.hlgbPurchaseNoteImport.readFile(file);
 const name=sid(file.name).toLowerCase(),type=sid(file.type);
 if(name.endsWith('.pdf')||type==='application/pdf'){
   const load=async(src,name)=>{if(window[name])return window[name];await new Promise((res,rej)=>{const sc=document.createElement('script');sc.src=src;sc.onload=res;sc.onerror=()=>rej(new Error('Não foi possível carregar o leitor de PDF.'));document.head.appendChild(sc)});return window[name]};
   const P=await load('https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js','pdfjsLib');P.GlobalWorkerOptions.workerSrc='https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
   const pdf=await P.getDocument({data:await file.arrayBuffer()}).promise;let t='';for(let i=1;i<=pdf.numPages;i++){const pg=await pdf.getPage(i),ct=await pg.getTextContent();t+=ct.items.map(x=>x.str).join('\t')+'\n'}return t;
 }
 return await file.text();
}
window.readHistoricalFile9249=async function(){
 const f=document.getElementById('opsHistFile9249')?.files?.[0],status=document.getElementById('opsHistFileStatus9249'),ta=document.getElementById('opsHistPaste');if(!f)return alert('Escolha um PDF ou arquivo primeiro.');
 try{
   if(status)status.textContent='Lendo arquivo…';
   const text=await histReadFileText9249(f);if(ta)ta.value=text;
   histDraft9249=histRowsFromText9249(text);
   if(status){const notes=new Set(histDraft9249.map(x=>x.orderNo).filter(Boolean));const bad=histDraft9249.filter(x=>!x.clientMatched||!x.productMatched).length;status.textContent=histDraft9249.length?('Arquivo lido: '+histDraft9249.length+' item(ns) em '+notes.size+' nota(s) reconhecida(s).'+(bad?' '+bad+' item(ns) precisam de conferência de cliente/produto.':' Tudo reconhecido; confira a prévia abaixo.')):'Arquivo lido, mas não consegui reconhecer os itens automaticamente. Você pode revisar o texto extraído e usar Gerar prévia.';}
   renderHistPreview();
 }catch(e){if(status)status.textContent='Não foi possível ler o arquivo: '+sid(e?.message||e)}
};
function renderHistorical(){
 const h=document.getElementById('regularizacao9249Host');if(!h)return;
 h.innerHTML='<div class="panel"><h3>Importar notas/entregas para conferência</h3><div class="sub">Você pode colar a lista ou importar PDF/foto/TXT/CSV. O sistema extrai o conteúdo e monta uma prévia; nada é alterado até você confirmar.</div><div class="field"><label>Arquivo</label><input id="opsHistFile9249" type="file" accept=".pdf,image/*,.txt,.csv,application/pdf"></div><div class="toolbar"><button class="secondary" onclick="readHistoricalFile9249()">📥 Ler PDF / arquivo</button></div><div class="field"><label>Texto/lista extraída</label><textarea id="opsHistPaste" rows="8" style="width:100%" placeholder="Quézia; Camisola Romantic; 100; 2026-09-15; 1290; 87"></textarea></div><div id="opsHistFileStatus9249" class="sub"></div><div class="toolbar"><button class="secondary" onclick="previewHistorical9249()">Gerar prévia</button><button class="primary" onclick="applyHistorical9249()">Confirmar regularização</button></div></div><div id="opsHistPreview"></div>';
 renderHistPreview();
}
window.previewHistorical9249=function(){histDraft9249=sid(document.getElementById('opsHistPaste')?.value).split(/\n+/).map(parseHistLine).filter(x=>x&&x.qty>0);renderHistPreview()};

function findClientByName(n){
 const k=histNorm9249(n);if(!k)return null;const alias=arr('clientAliases').find(a=>histNorm9249(a.alias)===k);if(alias){const c=arr('clients').find(x=>sid(x.id)===sid(alias.clientId));if(c)return c}
 return arr('clients').find(x=>histNorm9249(x.name)===k)||arr('clients').find(x=>histNorm9249(x.name).includes(k)||k.includes(histNorm9249(x.name)))||null;
}
function findProductByName(n){return histCatalogProduct9249(n)}
function histResaleCatalog9249(){
 const out=[];arr('suppliers').forEach(s=>(s.resaleProducts||[]).forEach(p=>{if(p?.active===false)return;out.push({supplier:s,product:p,n:histNorm9249(p?.name)})}));return out;
}
function histResaleMatch9249(name){
 const n=histNorm9249(name);if(!n)return null;const cat=histResaleCatalog9249(),alias=arr('productAliases').find(a=>a.type==='resale'&&histNorm9249(a.alias)===n);if(alias){const z=cat.find(x=>sid(x.supplier.id)===sid(alias.supplierId)&&sid(x.product.id)===sid(alias.resaleProductId));if(z)return {...z,exact:true,alias:true}}
 let x=cat.find(z=>z.n===n);if(x)return {...x,exact:true};
 x=cat.find(z=>n.includes(z.n)||z.n.includes(n));if(x)return {...x,exact:false};
 const toks=n.split(/\s+/).filter(t=>t.length>=3),rank=cat.map(z=>({z,score:toks.filter(t=>z.n.split(/\s+/).some(v=>v===t||v.includes(t)||t.includes(v))).length})).filter(x=>x.score>0).sort((a,b)=>b.score-a.score||b.z.n.length-a.z.n.length);
 return rank[0]?{...rank[0].z,exact:false}:null;
}
function histOwnMatch9249(name){
 const raw=sid(name),n=histNorm9249(raw),ps=arr('products'),alias=arr('productAliases').find(a=>a.type==='own'&&histNorm9249(a.alias)===n);if(alias){const ap=ps.find(p=>sid(p.id)===sid(alias.productId));if(ap)return {product:ap,exact:true,alias:true}}
 const exact=ps.find(p=>histNorm9249(p?.name)===n);if(exact)return {product:exact,exact:true};
 const p=histCatalogProduct9249(raw);return p?{product:p,exact:false}:null;
}
function histType9249(x){
 const resale=histResaleMatch9249(x.productRaw||x.product),own=histOwnMatch9249(x.productRaw||x.product);
 if(resale?.exact&&!own?.exact)return {type:'resale',resale,own:null};
 if(own?.exact&&!resale?.exact)return {type:'own',own,resale:null};
 if(resale?.exact&&own?.exact)return {type:'ambiguous',own,resale};
 if(resale&&!own)return {type:'resale',resale,own:null};
 if(own&&!resale)return {type:'own',own,resale:null};
 if(resale&&own){
   // cadastro de revenda tem prioridade somente quando o nome do PDF bate melhor com ele
   const rn=histNorm9249(resale.product?.name),on=histNorm9249(own.product?.name),src=histNorm9249(x.productRaw||x.product);
   const rd=src===rn?100:(src.includes(rn)||rn.includes(src)?80:50),od=src===on?100:(src.includes(on)||on.includes(src)?80:50);
   return rd>od?{type:'resale',resale,own:null}:od>rd?{type:'own',own,resale:null}:{type:'ambiguous',own,resale};
 }
 return {type:'unknown',own:null,resale:null};
}
function histOrderClientMatches9249(o,c){
 if(!o||!c)return false;
 if(sid(o.clientId)&&sid(c.id)&&sid(o.clientId)===sid(c.id))return true;
 return histNorm9249(o.client)===histNorm9249(c.name);
}
function histOpenAllocations9249(client,product,need){
 let remaining=Math.floor(q(need)),out=[];
 const orders=arr('orders').filter(o=>{
   if(!histOrderClientMatches9249(o,client))return false;
   const st=histNorm9249(o.status);return !st.includes('cancel')&&!o.deletedAt;
 }).slice().sort((a,b)=>sid(a.date||a.createdAt||'').localeCompare(sid(b.date||b.createdAt||''))||Number(a.id)-Number(b.id));
 for(const o of orders){
   let items=[];try{items=typeof projectionItemsForOrder==='function'?(projectionItemsForOrder(o)||[]):[]}catch(e){}
   for(const it of items){
     if(sid(it.productId)!==sid(product.id))continue;
     const available=Math.max(0,q(it.remainingQty!=null?it.remainingQty:(q(it.qty)-q(it.invoicedQty))));
     if(!available||remaining<=0)continue;
     const take=Math.min(remaining,available);out.push({order:o,item:it,qty:take,available});remaining-=take;
     if(remaining<=0)break;
   }
   if(remaining<=0)break;
 }
 return {allocations:out,missing:remaining,matched:Math.max(0,q(need)-remaining)};
}
function histStageSummary9249(allocs){
 const names=[];
 for(const a of allocs){
   const ps=arr('production').filter(p=>sid(p.orderId)===sid(a.order.id)&&sid(p.productId)===sid(a.item.productId));
   const cs=arr('cuts').filter(c=>sid(c.orderId)===sid(a.order.id)&&(sid(c.productId)===sid(a.item.productId)||!c.productId));
   let stage='Pedido';if(cs.length)stage='Corte';if(ps.length)stage='Produção';
   names.push('#'+displayOrderNo9249(a.order)+' '+a.qty+'p ('+stage+')');
 }
 return names.join(' · ');
}
function histPrepare9249(){
 return histDraft9249.map(x=>{
   const client=findClientByName(x.client),kind=histType9249(x);
   if(!client)return {...x,_client:null,_kind:kind,_ok:false,_reason:'Cliente não encontrado'};
   if(kind.type==='resale'){
     return {...x,_client:client,_kind:kind,_ok:true,_reason:'Revenda · '+(kind.resale.supplier?.name||'Fornecedor')};
   }
   if(kind.type==='own'){
     const alloc=histOpenAllocations9249(client,kind.own.product,x.qty);
     return {...x,_client:client,_kind:kind,_alloc:alloc,_ok:alloc.missing<=0,_reason:alloc.missing>0?('Faltam '+alloc.missing+' pç de saldo em pedidos'):histStageSummary9249(alloc.allocations)};
   }
   return {...x,_client:client,_kind:kind,_ok:false,_reason:kind.type==='ambiguous'?'Produto existe como próprio e revenda; precisa conferir':'Produto não encontrado'};
 });
}

window.resolveHistoricalClient9250=function(i){
 const x=histDraft9249[+i];if(!x)return;const clients=arr('clients').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR')),raw=x.client;
 openModal('Resolver cliente do PDF','<div class="panel"><b>Nome no PDF:</b> '+escSafe(raw)+'</div><div class="field"><label>Vincular a cliente existente</label><select id="histClientLink9250"><option value="">Cadastrar como novo cliente</option>'+clients.map(c=>'<option value="'+escSafe(c.id)+'">'+escSafe(c.name)+'</option>').join('')+'</select></div><button class="primary modalSave">Confirmar</button>',async()=>{
   let c=clients.find(z=>sid(z.id)===sid(document.getElementById('histClientLink9250')?.value));
   try{
     if(!c)c=await saveRow('clients',{id:Date.now()+Math.floor(Math.random()*1000),name:raw,phone:'',city:'',document:'',prices:{},createdAt:new Date().toISOString()});
     await saveRow('clientAliases',{id:'ca-'+Date.now(),alias:raw,clientId:c.id,clientName:c.name,createdAt:new Date().toISOString()});
     histDraft9249.forEach(r=>{if(histNorm9249(r.client)===histNorm9249(raw)){r.client=c.name;r.clientId=c.id;r.clientMatched=true}});
     closeModal();renderHistPreview();
   }catch(e){alert('Não foi possível resolver o cliente: '+(e?.message||e))}
 });
};
window.resolveHistoricalProduct9250=function(i){
 const x=histDraft9249[+i];if(!x)return;const products=arr('products').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR')),suppliers=arr('suppliers').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR')),raw=x.productRaw||x.product;
 openModal('Resolver produto do PDF','<div class="panel"><b>Produto no PDF:</b> '+escSafe(raw)+'</div><div class="field"><label>Como tratar</label><select id="histProdMode9250"><option value="own-existing">Produto próprio já cadastrado</option><option value="own-new">Cadastrar novo produto da confecção</option><option value="resale-existing">Revenda já cadastrada</option><option value="resale-new">Cadastrar nova revenda</option></select></div><div class="field"><label>Produto próprio existente</label><select id="histOwnProd9250"><option value="">Selecione</option>'+products.map(p=>'<option value="'+escSafe(p.id)+'">'+escSafe(p.name)+'</option>').join('')+'</select></div><div class="field"><label>Fornecedor (revenda)</label><select id="histResSup9250"><option value="">Selecione</option>'+suppliers.map(p=>'<option value="'+escSafe(p.id)+'">'+escSafe(p.name)+'</option>').join('')+'</select></div><div class="field"><label>Produto de revenda existente</label><select id="histResProd9250"><option value="">Selecione após o fornecedor</option></select></div><div class="grid"><div class="field"><label>Nome para novo cadastro</label><input id="histNewName9250" value="'+escSafe(raw)+'"></div><div class="field"><label>Custo revenda</label><input id="histNewCost9250" type="number" min="0" step=".01"></div><div class="field"><label>Preço venda</label><input id="histNewSale9250" type="number" min="0" step=".01" value="'+q(x.unitPrice)+'"></div></div><button class="primary modalSave">Resolver produto</button>',async()=>{
   const mode=document.getElementById('histProdMode9250')?.value,name=document.getElementById('histNewName9250')?.value?.trim()||raw;
   try{
     if(mode==='own-existing'){
       const p=products.find(z=>sid(z.id)===sid(document.getElementById('histOwnProd9250')?.value));if(!p)return alert('Escolha o produto.');
       await saveRow('productAliases',{id:'pa-'+Date.now(),alias:raw,type:'own',productId:p.id,productName:p.name,createdAt:new Date().toISOString()});
     }else if(mode==='own-new'){
       let p={id:Date.now()+Math.floor(Math.random()*1000),code:'',name,category:'Lingerie',materials:[],sizes:Array.isArray(db.sizes)&&db.sizes.length?db.sizes:['P','M','G','GG'],colors:[],price:q(x.unitPrice),labor:0,cutCost:0,factionCost:0,packCost:0,otherCost:0,createdAt:new Date().toISOString()};p=await saveRow('products',p);
       await saveRow('productAliases',{id:'pa-'+Date.now(),alias:raw,type:'own',productId:p.id,productName:p.name,createdAt:new Date().toISOString()});
     }else{
       const sup=suppliers.find(z=>sid(z.id)===sid(document.getElementById('histResSup9250')?.value));if(!sup)return alert('Escolha o fornecedor.');
       let rp=null;
       if(mode==='resale-existing'){rp=(sup.resaleProducts||[]).find(z=>sid(z.id)===sid(document.getElementById('histResProd9250')?.value));if(!rp)return alert('Escolha o produto de revenda.')}
       else{rp={id:'res-'+Date.now(),name,unit:'peça',costPrice:q(document.getElementById('histNewCost9250')?.value),salePrice:q(document.getElementById('histNewSale9250')?.value),active:true,createdAt:new Date().toISOString()};await saveRow('suppliers',{...clone(sup),resaleProducts:[...(sup.resaleProducts||[]),rp],updatedAt:new Date().toISOString()})}
       await saveRow('productAliases',{id:'pa-'+Date.now(),alias:raw,type:'resale',supplierId:sup.id,supplierName:sup.name,resaleProductId:rp.id,productName:rp.name,createdAt:new Date().toISOString()});
     }
     closeModal();renderHistPreview();
   }catch(e){alert('Não foi possível resolver o produto: '+(e?.message||e))}
 });
 setTimeout(()=>{const ss=document.getElementById('histResSup9250'),ps=document.getElementById('histResProd9250');if(ss&&ps)ss.onchange=()=>{const sup=suppliers.find(z=>sid(z.id)===sid(ss.value));ps.innerHTML='<option value="">Selecione</option>'+((sup?.resaleProducts||[]).filter(z=>z.active!==false).map(z=>'<option value="'+escSafe(z.id)+'">'+escSafe(z.name)+'</option>').join(''))}},20);
};

function renderHistPreview(){
 const box=document.getElementById('opsHistPreview');if(!box)return;
 const prep=histPrepare9249(),notes=new Set(prep.map(x=>x.orderNo).filter(Boolean)),own=prep.filter(x=>x._kind.type==='own').length,resale=prep.filter(x=>x._kind.type==='resale').length,bad=prep.filter(x=>!x._ok).length;
 const rows=prep.map((x,i)=>{
   const type=x._kind.type==='resale'?'🛍️ Revenda':x._kind.type==='own'?'🏭 Próprio':x._kind.type==='ambiguous'?'⚠️ Ambíguo':'⚠️ Não reconhecido';
   const actions=(x._client?'':'<button class="secondary" onclick="resolveHistoricalClient9250('+i+')">Resolver cliente</button> ')+((x._kind.type==='unknown'||x._kind.type==='ambiguous')?'<button class="secondary" onclick="resolveHistoricalProduct9250('+i+')">Resolver produto</button>':'');return '<tr><td>'+(i+1)+'</td><td>#'+escSafe(x.orderNo||'-')+'</td><td>'+escSafe(x.client)+(x._client?' ✅':' ⚠️')+'</td><td>'+escSafe(x.productRaw||x.product)+'</td><td><b>'+type+'</b></td><td>'+x.qty+'</td><td>'+escSafe(x.date)+'</td><td>'+moneySafe(x.value)+'</td><td>'+escSafe(x._reason||'')+'</td><td>'+actions+'</td></tr>';
 }).join('');
 box.innerHTML=rows?'<div class="panel"><h3>Prévia — nenhuma alteração feita ainda</h3><div class="cards"><div class="card"><small>Notas do PDF</small><strong>'+notes.size+'</strong></div><div class="card"><small>Produtos próprios</small><strong>'+own+'</strong></div><div class="card"><small>Revenda</small><strong>'+resale+'</strong></div><div class="card"><small>Precisam conferir</small><strong>'+bad+'</strong></div></div><div class="ops-table"><table><thead><tr><th>#</th><th>Nota origem</th><th>Cliente</th><th>Produto do PDF</th><th>Tipo</th><th>Qtd.</th><th>Data</th><th>Valor</th><th>Baixa prevista</th><th>Resolver</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="sub"><b>Importante:</b> o número da nota do PDF é apenas referência da nota original. Ele não é usado como número de pedido. Produtos próprios são baixados nos pedidos reais do cliente pelo produto e saldo aberto; produtos de revenda não criam corte nem produção.</div></div>':'';
}
function displayOrderNo9249(o){try{return typeof displayOrderNumber==='function'?sid(displayOrderNumber(o)):sid(o?.orderNumber||o?.number||o?.id)}catch(e){return sid(o?.orderNumber||o?.number||o?.id)}}
async function histConsumeQueue9249(orderId,itemKey,qty,invoiceId){
 let rem=q(qty),changed=[];
 const rows=arr('noteQueue').filter(x=>sid(x.orderId)===sid(orderId)&&sid(x.itemKey)===sid(itemKey)&&histNorm9249(x.status)!=='faturado').sort((a,b)=>sid(a.createdAt||'').localeCompare(sid(b.createdAt||'')));
 for(const row of rows){
   if(rem<=0)break;const avail=q(row.remainingQty??row.qty);if(!avail)continue;const take=Math.min(rem,avail),next={...clone(row),remainingQty:Math.max(0,avail-take),status:avail-take<=0?'Faturado':'Parcial',lastInvoiceId:invoiceId,updatedAt:new Date().toISOString()};changed.push(next);rem-=take;
 }
 for(const x of changed)await saveRow('noteQueue',x);
}
async function histUpdateProduction9249(allocation,date,invoiceId){
 let rem=q(allocation.qty),rows=arr('production').filter(p=>sid(p.orderId)===sid(allocation.order.id)&&sid(p.productId)===sid(allocation.item.productId));
 rows=rows.slice().sort((a,b)=>(q(b.planned)>0?1:0)-(q(a.planned)>0?1:0)||sid(a.date||'').localeCompare(sid(b.date||'')));
 for(const p of rows){
   if(rem<=0)break;
   const planned=q(p.planned),done=q(p.done),capacity=Math.max(0,planned-done);
   if(capacity<=0)continue;
   const take=Math.min(rem,capacity),next={...clone(p),done:done+take,historicalInvoiceQty:q(p.historicalInvoiceQty)+take,lastHistoricalInvoiceId:invoiceId,lastHistoricalInvoiceAt:date,updatedAt:new Date().toISOString()};
   if(next.done>=planned&&planned>0){next.stage='Finalizado';next.finishedAt=next.finishedAt||date;next.productionCompletedAt=next.productionCompletedAt||date}
   await saveRow('production',next);rem-=take;
 }
 return rem;
}
async function histApplyOwnAllocation9249(allocation,date,invoiceId){
 const o=clone(allocation.order),it=allocation.item;
 o.projectionItems=o.projectionItems||{};const sv=o.projectionItems[it.key]||{},prev=q(sv.invoicedQty),newQty=Math.min(q(it.qty),prev+q(allocation.qty));
 o.projectionItems[it.key]={...sv,date:sv.date||it.date||o.date||date,invoicedQty:newQty,invoiced:newQty>=q(it.qty),noteQueuedQty:Math.max(0,q(sv.noteQueuedQty)-q(allocation.qty)),invoiceIds:[...new Set([...(sv.invoiceIds||[]),invoiceId])],deliveryHistory:[...(sv.deliveryHistory||[]),{invoiceId,date,qty:q(allocation.qty),historicalImport:true}]};
 try{o.projectionInvoiced=(typeof projectionItemsForOrder==='function'?(projectionItemsForOrder(o)||[]):[]).every(x=>x.invoiced)}catch(e){}
 if(o.projectionInvoiced)o.status='Nota emitida';o.updatedAt=new Date().toISOString();o.historicalRegularizedAt=new Date().toISOString();
 await saveRow('orders',o);await histConsumeQueue9249(o.id,it.key,allocation.qty,invoiceId);await histUpdateProduction9249(allocation,date,invoiceId);
}
function histGroupKey9249(x){return [sid(x.orderNo||'SEM-NOTA'),sid(x._client?.id||x.client),sid(x.date||today())].join('|')}
window.applyHistorical9249=async function(){
 if(!histDraft9249.length)return alert('Leia o arquivo ou gere a prévia primeiro.');
 const prep=histPrepare9249(),bad=prep.filter(x=>!x._ok);
 if(bad.length)return alert('Existem '+bad.length+' item(ns) que ainda precisam de conferência. Nada foi alterado.');
 const groups=new Map();for(const x of prep){const k=histGroupKey9249(x);if(!groups.has(k))groups.set(k,[]);groups.get(k).push(x)}
 if(!confirm('Confirmar '+groups.size+' nota(s) históricas com '+prep.length+' item(ns)? O número da nota do PDF será guardado apenas como referência; a baixa dos produtos próprios será feita nos pedidos reais encontrados pelo sistema.'))return;
 try{
  let imported=0;
  for(const items of groups.values()){
    const first=items[0],client=first._client,noteNo=sid(first.orderNo||''),date=first.date||today();
    const duplicate=arr('projectionInvoices').find(inv=>inv.historicalImported&&sid(inv.externalNoteNumber)===noteNo&&sid(inv.clientId)===sid(client.id)&&sid(inv.issueDate||inv.date)===sid(date));
    if(duplicate)throw new Error('A nota '+(noteNo?'#'+noteNo:'sem número')+' de '+client.name+' em '+date+' já foi importada.');
    const invoiceId=Date.now()+Math.floor(Math.random()*900000),invoiceItems=[],ownAllocations=[];let total=0,totalQty=0;
    for(const x of items){
      const unit=q(x.unitPrice)||(q(x.value)/Math.max(1,q(x.qty)));
      if(x._kind.type==='resale'){
        const z=x._kind.resale,cost=q(z.product.costPrice);
        invoiceItems.push({orderId:null,itemKey:null,productName:z.product.name||x.productRaw,productId:null,deliveredAt:date,qty:q(x.qty),unitPrice:unit,value:q(x.value)||unit*q(x.qty),source:'Revenda',sourceType:'resale',supplierId:z.supplier.id,supplierName:z.supplier.name||'',resaleProductId:z.product.id,unitCost:cost,grossMargin:(unit-cost)*q(x.qty),historicalImport:true,externalNoteNumber:noteNo});
      }else{
        for(const a of x._alloc.allocations){
          const partValue=unit*q(a.qty);invoiceItems.push({orderId:a.order.id,itemKey:a.item.key,productName:x._kind.own.product.name,productId:x._kind.own.product.id,projectionDate:a.item.date||a.order.date||'',deliveredAt:date,qty:q(a.qty),unitPrice:unit,value:partValue,source:'Regularização histórica',sourceType:'historical',historicalImport:true,externalNoteNumber:noteNo});ownAllocations.push({allocation:a,date,invoiceId});
        }
      }
    }
    total=invoiceItems.reduce((a,i)=>a+q(i.value),0);totalQty=invoiceItems.reduce((a,i)=>a+q(i.qty),0);
    const inv={id:invoiceId,client:client.name,clientId:client.id,sourceClient:client.name,items:invoiceItems,date,issueDate:date,dueDate:date,value:+total.toFixed(2),terms:'À vista',status:'Pendente',paid:0,remaining:+total.toFixed(2),paymentHistory:[],createdAt:new Date().toISOString(),historicalImported:true,externalNoteNumber:noteNo,sourceDocument:'PDF/regularização'};
    const fin={id:invoiceId+1,type:'Receber',desc:'Nota histórica '+(noteNo?'#'+noteNo+' — ':'— ')+client.name+' — '+invoiceItems.map(i=>i.productName).join(', '),value:inv.value,status:'Pendente',paid:0,remaining:inv.value,date, dueDate:date,issueDate:date,paymentTerms:'À vista',clientId:client.id,clientName:client.name,projectionInvoiceId:invoiceId,historicalImported:true,externalNoteNumber:noteNo,createdAt:new Date().toISOString()};
    await saveRow('projectionInvoices',inv);await saveRow('finance',fin);
    for(const z of ownAllocations)await histApplyOwnAllocation9249(z.allocation,z.date,z.invoiceId);
    await saveRow('historicalImports',{id:'histlog-'+invoiceId,clientId:client.id,clientName:client.name,externalNoteNumber:noteNo,invoiceId,date,qty:totalQty,value:inv.value,ownQty:invoiceItems.filter(i=>i.sourceType!=='resale').reduce((a,i)=>a+q(i.qty),0),resaleQty:invoiceItems.filter(i=>i.sourceType==='resale').reduce((a,i)=>a+q(i.qty),0),createdAt:new Date().toISOString()});
    imported++;
  }
  histDraft9249=[];const ta=document.getElementById('opsHistPaste');if(ta)ta.value='';renderHistPreview();try{window.renderNoteQueue9202?.()}catch(e){};try{window.renderNotes9200?.()}catch(e){};try{window.renderFinance?.()}catch(e){};try{window.hlgbRenderResale9224?.()}catch(e){}
  alert(imported+' nota(s) importada(s). Produtos próprios foram baixados nos pedidos reais; produtos de revenda foram registrados com custo e margem.');
 }catch(e){alert('A importação parou para proteger os dados: '+sid(e?.message||e))}
};

/* ---------- ASSISTENTE / MOBILE ---------- */
function enhanceAssistant(){
 const b=document.getElementById('hlgbAssistantFloatingBtn');if(b){b.classList.add('ops-float-assistant');b.innerHTML='🤖 <span class="ops-long">Assistente HLGB</span>'}
 if(!document.getElementById('opsAssistantShortcut9249')&&document.getElementById('dashboard')){
   const d=document.createElement('button');d.id='opsAssistantShortcut9249';d.type='button';d.className='primary';d.textContent='🤖 Abrir Assistente HLGB';d.onclick=()=>window.openHlgbAssistant?.();document.getElementById('dashboard').insertBefore(d,document.getElementById('dashboard').children[2]||null);
 }
}
function installAssistantGrade(){
 const old=window.hlgbAssistantAsk;if(typeof old!=='function'||old.__opsGrade9249)return;
 const w=function(){
  const input=document.getElementById('hlgbAssistantInput'),out=document.getElementById('hlgbAssistantAnswer'),raw=sid(input?.value),n=raw.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
  if(/\bgrade\b|\bcontagem\b|\bpecas\b/.test(n)){
    const sizes=['PP','P','M','G','GG','XG','EXG'],vals=[];sizes.forEach(s=>{const re=new RegExp('(?:^|\\s)'+s+'\\s*[:=\\-]?\\s*(\\d+)','i'),m=raw.match(re);if(m)vals.push([s,+m[1]])});
    if(vals.length){const total=vals.reduce((a,x)=>a+x[1],0);if(out)out.innerHTML='<h3 style="margin-top:0">Grade conferida</h3>'+vals.map(x=>'<b>'+x[0]+'</b>: '+x[1].toLocaleString('pt-BR')).join(' · ')+'<br><br><b>Total: '+total.toLocaleString('pt-BR')+' peças</b><div class="sub" style="margin-top:8px">Você pode continuar a frase com cliente/modelo para usar essa contagem no fluxo da nota.</div>';return}
  }
  return old.apply(this,arguments);
 };w.__opsGrade9249=true;w.__original=old;window.hlgbAssistantAsk=w;
}

/* ---------- DIAGNÓSTICO AUTOMÁTICO ---------- */
let autoAuditTimer9985=null,autoAuditBusy9985=false;
function scheduleAudit(){
 const KEY='hlgb_ops_last_auto_audit_9249',last=Number(localStorage.getItem(KEY)||0),due=12*60*60*1000;
 if(Date.now()-last<due||autoAuditTimer9985!==null||autoAuditBusy9985||window.__HLGB_AUTH_READY!==true)return;
 const owner=routeActor9919();
 autoAuditTimer9985=setTimeout(async()=>{
  autoAuditTimer9985=null;if(window.__HLGB_AUTH_READY!==true||routeActor9919()!==owner)return;
  if(document.hidden||document.querySelector('#modal.show')||document.activeElement?.matches?.('input,textarea,select')){scheduleAudit();return}
  autoAuditBusy9985=true;
  try{if(window.hlgbInternalAuditor&&typeof window.hlgbInternalAuditor.run==='function'){const run=await window.hlgbInternalAuditor.run('full',false);if(window.__HLGB_AUTH_READY===true&&routeActor9919()===owner&&run){if(typeof window.hlgbInternalAuditor.saveRun==='function')await window.hlgbInternalAuditor.saveRun(run);localStorage.setItem(KEY,String(Date.now()))}}}
  catch(e){console.warn('[HLGB '+V+'] auditoria automática',e)}finally{autoAuditBusy9985=false}
 },15000);
}
window.addEventListener?.('hlgb:authenticated',scheduleAudit);
window.addEventListener?.('hlgb:logout',()=>{if(autoAuditTimer9985!==null)clearTimeout(autoAuditTimer9985);autoAuditTimer9985=null});

/* ---------- BOOT ---------- */
function refreshIncoming(module){
 if(['routePlans'].includes(module)&&document.querySelector('#rotas9249.page.active'))renderRoutes();
 if(['labelTemplates'].includes(module)){if(document.querySelector('#etiquetasEmb9249.page.active'))renderLabelTemplates();if(document.querySelector('#embalagem9249.page.active'))renderPackaging()}
 if(['packagingAssignments'].includes(module)&&document.querySelector('#embalagem9249.page.active'))renderPackaging();
 if(module==='suppliers'&&document.querySelector('#revenda9235.page.active'))setTimeout(renderResaleEnhanced,60);
}
function ensureReturnAccess9985(){const root=document.getElementById('faccoes');if(!root||document.getElementById('hlgbFactionReturnAccess9985'))return;const b=document.createElement('button');b.id='hlgbFactionReturnAccess9985';b.type='button';b.className='secondary';b.textContent='Devoluções de facções e confecções';b.onclick=()=>window.openFactionReturns9985();const title=root.querySelector('h1');if(title)title.insertAdjacentElement('afterend',b);else root.prepend(b)}
function boot(){
 try{const v=document.querySelector('#appShell .logo small');if(v)v.textContent='v92.50';const lb=document.querySelector('#loginScreen b');if(lb&&/Versão/i.test(lb.textContent||''))lb.textContent='Versão v92.50';document.title='HLGB Confecções — Sistema de Gestão v92.50 Multiusuário'}catch(e){}
 ensureStyle();ensurePages();ensureNav();ensureReturnAccess9985();installResaleFix();enhanceAssistant();installAssistantGrade();scheduleAudit();
 if(document.querySelector('#revenda9235.page.active'))renderResaleEnhanced();
}
const incoming=window.hlgbRenderIncomingRecord;if(typeof incoming==='function'&&!incoming.__ops9249){window.hlgbRenderIncomingRecord=function(module){const r=incoming.apply(this,arguments);setTimeout(()=>refreshIncoming(module),80);return r};window.hlgbRenderIncomingRecord.__ops9249=true}
if(typeof hlgbAfterLogin==='function')hlgbAfterLogin(()=>{setTimeout(boot,450);setTimeout(boot,1800)},0);else setTimeout(boot,1000);
setTimeout(boot,2500);
window.HLGB_OPERATIONS_PACK=V;
console.info('[HLGB] pacote operacional '+V+' carregado');
})();