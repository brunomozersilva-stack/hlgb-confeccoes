/* HLGB — ficha técnica medida por corte */
(function(){
'use strict';
const V='2026.10.01-cut-material-usage-v2';
const sid=v=>String(v??''),q=v=>Math.max(0,Number(v)||0),norm=v=>sid(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const escSafe=v=>typeof esc==='function'?esc(v):sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const moneySafe=v=>typeof money==='function'?money(v):Number(v||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
function arr(n){try{return Array.isArray(db?.[n])?db[n]:[]}catch(e){return []}}
function cut(id){return arr('cuts').find(c=>sid(c?.id)===sid(id))||null}
function product(id){return arr('products').find(p=>sid(p?.id)===sid(id))||null}
function material(id){return arr('materials').find(m=>sid(m?.id)===sid(id))||null}
// Núcleo matemático opcional. A versão de produção permanece como fallback
// e retém 100% dos salvamentos, vínculos e mutações de cadastro no controlador.
const materialMathCore=window.HLGB_CUT_MATERIAL_MATH_CORE_9624||null;
function gramsLegacy(weight,unit){const w=q(weight),u=norm(unit);return u==='kg'?w*1000:u==='g'||u==='grama'||u==='gramas'?w:0}
function kgLegacy(weight,unit){return gramsLegacy(weight,unit)/1000}
function grams(weight,unit){
 if(typeof materialMathCore?.grams==='function')try{return materialMathCore.grams(weight,unit)}catch(_){}
 return gramsLegacy(weight,unit);
}
function kg(weight,unit){
 if(typeof materialMathCore?.kg==='function')try{return materialMathCore.kg(weight,unit)}catch(_){}
 return kgLegacy(weight,unit);
}
function usageStatsLegacy(pieces,u){
 const pcs=q(pieces),k=kgLegacy(u?.weight,u?.unit),m=material(u?.materialId),price=q(u?.price||m?.price);
 const piecesPerKg=k>0?pcs/k:0,gramsPerPiece=pcs>0?(k*1000)/pcs:0,totalCost=k*price,costPerPiece=pcs>0?totalCost/pcs:0;
 return {piecesPerKg,gramsPerPiece,totalCost,costPerPiece,pricePerKg:price};
}
function usageStats(pieces,u){
 if(typeof materialMathCore?.usageStats==='function')try{
  return materialMathCore.usageStats(pieces,u,material(u?.materialId)?.price);
 }catch(_){}
 return usageStatsLegacy(pieces,u);
}
function materialKey(x){return sid(x?.materialId)||'name:'+norm(x?.name)}
function syncMissingMaterialsIntoProduct(p,cutRow){
 if(!p||!cutRow||!Array.isArray(cutRow.materialUsage))return p;
 p.materials=Array.isArray(p.materials)?p.materials:[];
 for(const u of cutRow.materialUsage){
  const m=material(u.materialId),stats=usageStats(cutRow.pieces,u);
  if(!u.materialId||stats.piecesPerKg<=0)continue;
  const exists=p.materials.some(x=>sid(x?.materialId)===sid(u.materialId));
  if(exists)continue;
  p.materials.push({
   materialId:Number.isFinite(+u.materialId)?+u.materialId:u.materialId,
   name:u.name||m?.name||'Material',
   cat:m?.cat||'Outro',
   unit:m?.unit||'kg',
   price:q(m?.price),
   qty:stats.piecesPerKg,
   loss:0,
   calcMode:'yield',
   measuredFromCut:true,
   measuredAt:new Date().toISOString()
  });
 }
 return p;
}
function extraProfitLegacy(e){
 const qty=q(e?.qty),sale=q(e?.saleUnitPrice),cost=q(e?.costUnitPrice);
 return {qty,revenue:qty*sale,cost:qty*cost,profit:qty*(sale-cost),marginPerPiece:sale-cost};
}
function extraProfit(e){
 if(typeof materialMathCore?.extraProfit==='function')try{return materialMathCore.extraProfit(e)}catch(_){}
 return extraProfitLegacy(e);
}

/* v99.32 — aproveitamento detalhado, independente da grade do pedido. */
const PHOTO_LIMIT9932=3,PHOTO_BYTES9932=180*1024;
const clone9932=x=>JSON.parse(JSON.stringify(x));
const stable9932=x=>Array.isArray(x)?x.map(stable9932):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable9932(x[k])])):x;
const equal9932=(a,b)=>JSON.stringify(stable9932(a))===JSON.stringify(stable9932(b));
function summarizeExtraProducts9932(rows){
 if(!Array.isArray(rows)||rows.length>30)throw Error('Limite de 30 produtos de aproveitamento.');
 const products=[],seen=new Set();
 let qty=0,revenueCents=0,costCents=0;
 for(const r of rows){
  const productId=sid(r.productId).trim(),name=sid(r.name).trim();
  if(!name||name.length>180)throw Error('Informe o nome de cada produto aproveitado.');
  const k=productId?'id:'+productId:'name:'+norm(name);
  if(seen.has(k))throw Error('Produto repetido: '+name+'. Use uma grade única por produto.');seen.add(k);
  const cents=v=>{const n=Number(v);if(!Number.isFinite(n)||n<0||n>1000000||Math.abs(n*100-Math.round(n*100))>0.00001)throw Error('Informe valores válidos com até dois centavos.');return Math.round(n*100)};
  const sale=cents(r.saleUnitPrice),cost=cents(r.costUnitPrice),grade=[],keys=new Set();
  if(!Array.isArray(r.grade)||r.grade.length>200)throw Error('Grade inválida ou muito extensa.');
  let count=0;
  for(const g of r.grade){
   const color=sid(g.color).trim(),size=sid(g.size).trim(),n=Number(g.qty);
   if(!Number.isSafeInteger(n)||n<0||n>1000000)throw Error('Quantidades devem ser inteiras e não negativas.');
   if(!n)continue;
   if(!color||!size||color.length>80||size.length>40)throw Error('Preencha cor e tamanho nas linhas com quantidade.');
   const gk=JSON.stringify([norm(color),norm(size)]);if(keys.has(gk))throw Error('Cor/tamanho repetido na grade de '+name+'.');keys.add(gk);
   grade.push({color,size,qty:n});count+=n;
  }
  if(!count)throw Error('Preencha a grade de '+name+'.');
  qty+=count;revenueCents+=count*sale;costCents+=count*cost;
  products.push({productId:productId||null,name,grade,qty:count,saleUnitPrice:sale/100,costUnitPrice:cost/100,revenue:count*sale/100,cost:count*cost/100,profit:count*(sale-cost)/100});
 }
 if(!Number.isSafeInteger(revenueCents)||!Number.isSafeInteger(costCents))throw Error('Valor total fora do limite.');
 return {products,qty,description:products.map(x=>x.name).join(' + '),saleUnitPrice:qty?revenueCents/100/qty:0,costUnitPrice:qty?costCents/100/qty:0,revenue:revenueCents/100,cost:costCents/100,profit:(revenueCents-costCents)/100};
}
function extraProductEditor9932(host,extra,refresh){
 const legacy=document.getElementById('hlgbExtraLegacy9932');
 function toggle(){const exists=host.children.length>0;legacy.hidden=exists;legacy.style.display=exists?'none':'';refresh()}
 function line(card,g={}){
  const holder=card.querySelector('.hlgbExtraGrade9932'),row=document.createElement('div');row.className='hlgbExtraGradeRow9932';row.style.cssText='display:grid;grid-template-columns:minmax(90px,1fr) minmax(68px,0.65fr) minmax(65px,0.65fr) auto;gap:6px;margin:5px 0;align-items:center';
  row.innerHTML='<input aria-label="Cor" class="hlgbExtraColor9932" placeholder="Cor" value="'+escSafe(g.color||'')+'"><input aria-label="Tamanho" class="hlgbExtraSize9932" placeholder="P, M, G..." value="'+escSafe(g.size||'')+'"><input aria-label="Quantidade" class="hlgbExtraCount9932" type="number" min="0" step="1" value="'+escSafe(g.qty??0)+'"><button type="button" class="secondary" aria-label="Remover linha">×</button>';
  row.querySelector('button').onclick=()=>{row.remove();refresh()};holder.appendChild(row);
 }
 function add(p={}){
  if(host.children.length>=30)return alert('Limite de 30 produtos.');
  const card=document.createElement('section');card.className='panel hlgbExtraProduct9932';card.style.cssText='margin:8px 0;padding:10px';
  const list=arr('products').slice().sort((a,b)=>sid(a.name).localeCompare(sid(b.name),'pt-BR'));
  const opts=list.map(x=>'<option value="'+escSafe(x.id)+'" '+(sid(x.id)===sid(p.productId)?'selected':'')+'>'+escSafe(x.name||'Produto')+'</option>').join('');
  card.innerHTML='<div class="grid"><div class="field"><label>Produto cadastrado de aproveitamento</label><select class="hlgbExtraProductId9932"><option value="">Produto avulso / digitar</option>'+opts+'</select></div><div class="field"><label>Nome do produto</label><input class="hlgbExtraName9932" maxlength="180" value="'+escSafe(p.name||'')+'"></div><div class="field"><label>Venda por peça (R$)</label><input class="hlgbExtraSale9932" type="number" min="0" step=".01" value="'+escSafe(p.saleUnitPrice??0)+'"></div><div class="field"><label>Custo por peça (R$)</label><input class="hlgbExtraCost9932" type="number" min="0" step=".01" value="'+escSafe(p.costUnitPrice??0)+'"></div></div><b>Grade de aproveitamento · cor, tamanho e quantidade</b><div class="hlgbExtraGrade9932"></div><button type="button" class="secondary hlgbExtraAddGrade9932">+ Cor / tamanho</button> <button type="button" class="secondary hlgbExtraRemoveProduct9932">Remover produto</button><p class="sub hlgbExtraProductTotal9932"></p>';
  host.appendChild(card);const select=card.querySelector('.hlgbExtraProductId9932');
  select.onchange=()=>{const x=product(select.value);if(x)card.querySelector('.hlgbExtraName9932').value=x.name||'';refresh()};
  card.querySelector('.hlgbExtraAddGrade9932').onclick=()=>{if(card.querySelector('.hlgbExtraGrade9932').children.length<200)line(card);refresh()};
  card.querySelector('.hlgbExtraRemoveProduct9932').onclick=()=>{if(!confirm('Remover este produto e sua grade do rascunho de aproveitamento?'))return;card.remove();if(!host.children.length){for(const id of ['hlgbExtraDesc','hlgbExtraQty','hlgbExtraSale','hlgbExtraCost'])document.getElementById(id).value='';}toggle()};
  const grades=Array.isArray(p.grade)&&p.grade.length?p.grade:[{}];grades.forEach(g=>line(card,g));toggle();
 }
 host.addEventListener('input',refresh);
 document.getElementById('hlgbExtraAddProduct9932').onclick=()=>{
  if(!host.children.length&&q(document.getElementById('hlgbExtraQty')?.value)>0&&!confirm('A grade detalhada substituirá a quantidade e os valores gerais anteriores. Preencha todas as peças aproveitadas. Continuar?'))return;
  if(!host.children.length)add({name:document.getElementById('hlgbExtraDesc')?.value||'',saleUnitPrice:q(document.getElementById('hlgbExtraSale')?.value),costUnitPrice:q(document.getElementById('hlgbExtraCost')?.value)});else add();
 };
 (Array.isArray(extra.products)?extra.products:[]).forEach(add);toggle();
}
function collectExtraProducts9932(host){
 return [...host.querySelectorAll('.hlgbExtraProduct9932')].map(card=>({
  productId:card.querySelector('.hlgbExtraProductId9932').value,name:card.querySelector('.hlgbExtraName9932').value,
  saleUnitPrice:card.querySelector('.hlgbExtraSale9932').value,costUnitPrice:card.querySelector('.hlgbExtraCost9932').value,
  grade:[...card.querySelectorAll('.hlgbExtraGradeRow9932')].map(row=>({color:row.querySelector('.hlgbExtraColor9932').value,size:row.querySelector('.hlgbExtraSize9932').value,qty:row.querySelector('.hlgbExtraCount9932').value}))
 }));
}
function validPhoto9932(photo){
 return !!photo&&typeof photo.name==='string'&&photo.name.length<=120&&photo.mime==='image/jpeg'&&typeof photo.base64==='string'&&photo.base64.length<=Math.ceil(PHOTO_BYTES9932/3)*4&&/^\/9j\/[A-Za-z0-9+/=]+$/.test(photo.base64);
}
async function photoFromFile9932(file){
 if(!file||file.size<12||file.size>15*1024*1024)throw Error('Escolha uma foto de até 15 MB.');
 const h=new Uint8Array(await file.slice(0,12).arrayBuffer());
 const jpeg=h[0]===255&&h[1]===216&&h[2]===255,png=h[0]===137&&h[1]===80&&h[2]===78&&h[3]===71,webp=String.fromCharCode(...h.slice(0,4))==='RIFF'&&String.fromCharCode(...h.slice(8,12))==='WEBP';
 if(!jpeg&&!png&&!webp)throw Error('Use uma foto JPEG, PNG ou WebP.');
 const url=URL.createObjectURL(file);
 try{
  const im=await new Promise((resolve,reject)=>{const x=new Image();x.onload=()=>resolve(x);x.onerror=()=>reject(Error('Foto ilegível.'));x.src=url});
  if(!im.naturalWidth||!im.naturalHeight||im.naturalWidth*im.naturalHeight>70000000)throw Error('Dimensões da foto inválidas ou muito grandes.');
  const canvas=document.createElement('canvas'),ratio=Math.min(1,2200/Math.max(im.naturalWidth,im.naturalHeight));
  canvas.width=Math.max(1,Math.round(im.naturalWidth*ratio));canvas.height=Math.max(1,Math.round(im.naturalHeight*ratio));
  const ctx=canvas.getContext('2d');if(!ctx)throw Error('Não foi possível preparar a foto.');ctx.fillStyle='#fff';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.drawImage(im,0,0,canvas.width,canvas.height);
  for(const quality of [.85,.75,.65,.55,.45]){
   const base64=canvas.toDataURL('image/jpeg',quality).split(',')[1]||'';
   const photo={name:sid(file.name||'folha.jpg').replace(/[\\/\x00-\x1f]/g,'_').slice(0,116).replace(/\.[^.]*$/,'')+'.jpg',mime:'image/jpeg',base64};
   if(validPhoto9932(photo))return photo;
  }
  throw Error('Foto ainda muito grande; fotografe apenas a folha, em boa luz, e tente novamente.');
 }finally{URL.revokeObjectURL(url)}
}
function photosEditor9932(host,photos,active){
 const input=host.querySelector('input'),list=host.querySelector('.hlgbPhotoList9932'),status=host.querySelector('.hlgbPhotoStatus9932');
 let busy=false;
 function paint(){list.replaceChildren();photos.forEach((p,i)=>{
  const line=document.createElement('div');line.style.cssText='display:flex;align-items:center;gap:8px;margin:6px 0;flex-wrap:wrap';
  const img=document.createElement('img');img.alt=p.name;img.src='data:image/jpeg;base64,'+p.base64;img.style.cssText='width:84px;max-height:96px;object-fit:contain;border:1px solid #ccc';
  const link=document.createElement('a');link.textContent=p.name;link.href=img.src;link.download=p.name;
  const btn=document.createElement('button');btn.type='button';btn.className='secondary';btn.textContent='Remover';btn.onclick=()=>{if(!busy&&active()&&confirm('Remover esta foto do rascunho?')){photos.splice(i,1);paint()}};
  line.append(img,link,btn);list.append(line);
 });input.disabled=busy||photos.length>=PHOTO_LIMIT9932}
 input.onchange=async()=>{
  if(busy||!active())return;const files=[...input.files];if(photos.length+files.length>PHOTO_LIMIT9932){status.textContent='Máximo de 3 fotos por corte.';input.value='';return}
  busy=true;paint();status.textContent='Preparando fotos…';
  try{const next=[];for(const file of files)next.push(await photoFromFile9932(file));if(!active())return;photos.push(...next);status.textContent='Confira a legibilidade das fotos. Serão gravadas ao salvar a ficha.'}
  catch(e){status.textContent=sid(e?.message||e)}
  finally{busy=false;input.value='';if(active())paint()}
 };
 paint();return ()=>busy;
}
async function readExtraCut9932(id){
 if(window.__HLGB_AUTH_READY!==true||typeof window.cloudRequest!=='function')throw Error('Sessão ou consulta remota indisponível.');
 const rows=await window.cloudRequest('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.cuts&entity_id=eq.'+encodeURIComponent(id)+'&limit=2',{method:'GET'});
 const row=Array.isArray(rows)&&rows.length===1?rows[0]:null;
 if(window.__HLGB_AUTH_READY!==true||row?.module!=='cuts'||sid(row.entity_id)!==id||sid(row.data?.id)!==id||row.deleted_at!==null||!Number.isSafeInteger(Number(row.revision))||Number(row.revision)<1)throw Error('Identidade ou revisão do corte não confirmada.');
 return row;
}
async function assertExtraQueue9932(id){
 const guard=window.hlgbWalIdbGuard9536;if(typeof guard?.probe!=='function'||typeof guard?.ids!=='function'||typeof window.hlgbRecordPendingIdentitySet9535!=='function')throw Error('Proteção de sincronização indisponível.');
 await guard.probe({timeoutMs:32000});
 const state=guard.status?.(),durable=guard.ids(),normal=window.hlgbRecordPendingIdentitySet9535();
 if(!state||state.readFailed!==false||state.unsupported===true||state.localReadFailed===true||!(state.probes>0)||!durable||state.entryCount!==durable.size||!normal||typeof normal.has!=='function')throw Error('Fila de sincronização não comprovada.');
 const pending=new Set([...durable,...normal].map(sid));
 if(pending.has('cuts::'+id)||pending.has('cuts|'+id))throw Error('Existe alteração pendente neste corte. Confira a sincronização antes de salvar.');
}

// Explicitly scoped operational exception: physical pairing confirmed by owner.
// One weight record on the first existing cut; never duplicated into individual weights.
const PAIR9936=[{id:'1793034488838901',orderId:'1793015637350',productId:'1788436472958',number:2,name:'Camisola Juliana'},{id:'1796052265809',orderId:'1796052265808',productId:'1788436495231',number:67,name:'Camisola Ana Melia'}];
function pair9936(){
 const rows=PAIR9936.map(ref=>{const matches=arr('cuts').filter(c=>sid(c?.id)===ref.id);const c=matches.length===1?matches[0]:null;
  if(!c||sid(c.orderId)!==ref.orderId||sid(c.productId)!==ref.productId||c.deleted||c.deletedAt||c.deleted_at||c._deleted||c.modelSplitParentV1||c.hiddenByModelSplitV1||/cancel|desmembrado/i.test(sid(c.status))||!Number.isSafeInteger(Number(c.pieces))||Number(c.pieces)<=0)return null;
  return c;});
 return rows.every(Boolean)?rows:null;
}
function jointDraft9936(rows,input,stamp){
 if(!Array.isArray(rows)||rows.length!==2||!PAIR9936.every((r,i)=>sid(rows[i]?.id)===r.id&&sid(rows[i]?.orderId)===r.orderId&&sid(rows[i]?.productId)===r.productId))throw Error('Combinação não autorizada.');
 const parse=(v,required=false)=>{const raw=sid(v).trim().replace(',','.');if(!raw&&!required)return null;if(!/^\d{1,5}(?:\.\d{1,3})?$/.test(raw))throw Error('Informe peso em kg com até 3 casas decimais.');const g=Math.round(Number(raw)*1000);if(!Number.isSafeInteger(g)||g<0||g>20000000||required&&g===0)throw Error('Peso inválido.');return g};
 const total=parse(input.total,true),used=parse(input.used),waste=parse(input.waste),note=sid(input.note).trim();
 if((used??0)+(waste??0)>total||note.length>300)throw Error('Utilizado mais refugo não pode superar o total; observação até 300 caracteres.');
 if(rows.some(c=>c.cutWeightV9579||(Array.isArray(c.materialUsage)&&c.materialUsage.length)))throw Error('Já existe pesagem individual. Confira antes de registrar peso compartilhado.');
 const members=PAIR9936.map((r,i)=>({cutId:r.id,orderId:r.orderId,productId:r.productId,pieces:Number(rows[i].pieces)}));
 const previous=rows[0].jointWeight9936;
 if(previous)throw Error('Já existe pesagem conjunta registrada. Consulte o peso salvo; nenhuma segunda pesagem será criada.');
 const weight={version:9936,id:'joint-1793034488838901-1796052265809',members,totalGrams:total,usedGrams:used,wasteGrams:waste,note,recordedAt:stamp,individualAllocation:false};
 return {...clone9932(rows[0]),jointWeight9936:weight,updatedAt:stamp};
}
let jointBusy9936=false;
async function saveJoint9936(rows,input,current){
 if(jointBusy9936)throw Error('Pesagem em confirmação.');
 jointBusy9936=true;
 try{
  const owner=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id)}catch(_){return ''}},who=owner();
  if(!who||window.__HLGB_AUTH_READY!==true||typeof canOpenPage!=='function'||canOpenPage('corte')!==true||typeof hlgbRecordCanWrite!=='function'||!hlgbRecordCanWrite('cuts')||typeof hlgbRecordSaveWithRetry!=='function')throw Error('Entre com permissão de Corte.');
  const active=()=>window.__HLGB_AUTH_READY===true&&owner()===who&&current();
  const next=jointDraft9936(rows,input,new Date().toISOString());
  const proofs=[];
  for(const ref of PAIR9936){await assertExtraQueue9932(ref.id);proofs.push(await readExtraCut9932(ref.id))}
  const snap=typeof hlgbRecordSnapshots!=='undefined'?hlgbRecordSnapshots.cuts?.get(PAIR9936[0].id):window.hlgbRecordSnapshots?.cuts?.get(PAIR9936[0].id);
  if(!active()||!equal9932(pair9936(),rows)||!proofs.every((p,i)=>equal9932(p.data,rows[i]))||!snap||Number(snap.revision)!==Number(proofs[0].revision)||!equal9932(snap.data,proofs[0].data))throw Error('Corte ou sessão mudou. Reabra para conferir.');
  try{await hlgbRecordSaveWithRetry('cuts',PAIR9936[0].id,next,false)}catch(_){}
  const proof=await readExtraCut9932(PAIR9936[0].id);
  if(Number(proof.revision)<=Number(proofs[0].revision)||!equal9932(proof.data,next))throw Error('Peso ainda não confirmado. Feche e reabra para conferir antes de reenviar.');
  if(!active())throw Error('Peso confirmado na nuvem; sessão ou janela mudou. Reabra para consultar.');
  const local=cut(PAIR9936[0].id);if(!equal9932(local,rows[0])&&!equal9932(local,proof.data))throw Error('Peso confirmado na nuvem; outra alteração local deve ser conferida.');
  const i=arr('cuts').findIndex(c=>sid(c.id)===PAIR9936[0].id);if(i>=0)db.cuts[i]=proof.data;
  try{localSaveOnly?.()}catch(_){}return proof.data.jointWeight9936;
 }finally{jointBusy9936=false}
}
function openJointWeight9936(){
 if(window.__HLGB_AUTH_READY!==true||typeof canOpenPage!=='function'||canOpenPage('corte')!==true)return false;
 const pair=pair9936();if(!pair){alert('Os dois cortes não estão disponíveis. Atualize a página.');return false}
 const rows=clone9932(pair),saved=rows[0].jointWeight9936,fmt=g=>g==null?'Não informado':(g/1000).toLocaleString('pt-BR',{maximumFractionDigits:3})+' kg';
 const html='<div id="hlgbJointWeight9936"><p><b>Camisola Juliana — pedido 2</b> · '+Number(rows[0].pieces)+' peças<br><b>Camisola Ana Melia — pedido 67</b> · '+Number(rows[1].pieces)+' peças</p><p><b>Total dos registros: '+(Number(rows[0].pieces)+Number(rows[1].pieces))+' peças</b></p><p class="sub">Pesagem da mesa em conjunto. Não finaliza pedidos, não muda grade, não gera estoque e não atribui peso a cada modelo.</p>'+
 (saved?'<p>Peso total: <b>'+escSafe(fmt(saved.totalGrams))+'</b> · Utilizado: '+escSafe(fmt(saved.usedGrams))+' · Refugo: '+escSafe(fmt(saved.wasteGrams))+'</p><p>'+escSafe(saved.note||'')+'</p><button type="button" class="secondary modalSave">Fechar</button>':'<div class="grid"><div class="field"><label>Peso total (kg)</label><input id="jw9936total" type="number" min=".001" step=".001"></div><div class="field"><label>Utilizado (kg), opcional</label><input id="jw9936used" type="number" min="0" step=".001"></div><div class="field"><label>Refugo (kg), opcional</label><input id="jw9936waste" type="number" min="0" step=".001"></div></div><div class="field"><label>Observação (material / cor / mesa)</label><textarea id="jw9936note" maxlength="300"></textarea></div><p id="jw9936status" role="status" class="sub"></p><button type="button" class="primary modalSave">Salvar peso conjunto</button>')+'</div>';
 let root,started=false;
 openModal('⚖️ Peso conjunto — Juliana + Ana Melia',html,async()=>{
  if(saved){closeModal();return true}
  if(started||!root?.isConnected)return false;started=true;
  const btn=root.querySelector('.modalSave'),feedback=root.querySelector('#jw9936status'),inputs=[...root.querySelectorAll('input,textarea')],v=id=>root.querySelector('#jw9936'+id)?.value||'';
  const input={total:v('total'),used:v('used'),waste:v('waste'),note:v('note')};
  btn.disabled=true;inputs.forEach(x=>x.disabled=true);feedback.textContent='Confirmando peso conjunto...';
  try{await saveJoint9936(rows,input,()=>root.isConnected&&document.getElementById('hlgbJointWeight9936')===root);if(root.isConnected){feedback.textContent='Peso conjunto confirmado na nuvem.';btn.textContent='Salvo — feche e reabra para consultar';}return true}
  catch(e){if(root.isConnected){feedback.textContent=sid(e?.message||e);btn.textContent='Feche e reabra para conferir';}return false}
 });
 root=document.getElementById('hlgbJointWeight9936');return !!root;
}
/* v99.39 — explicit, recoverable generation of catalogued extra cuts.
   Source manifest is confirmed first. Child creation is insert-only (revision 0),
   using the existing authorized RPC, not a merge/retry that could overwrite a collision.
   No provisional child, order, stock movement or financial record. */
function extraCutId9939(sourceId,pid){
 let hash=14695981039346656037n;
 for(const ch of JSON.stringify(['extra-cut-v9939',sid(sourceId),sid(pid)])){hash^=BigInt(ch.codePointAt(0));hash=BigInt.asUintN(64,hash*1099511628211n)}
 return 4000000000000000+Number(hash&((1n<<48n)-1n));
}
function extraPlan9939(source,extraData){
 const previous=source.cutExtraGeneration9939;
 if(previous!=null&&!Array.isArray(previous))throw Error('Vínculo de aproveitamento inválido; confira antes de salvar.');
 const plan=(Array.isArray(extraData?.products)?extraData.products:[]).filter(x=>sid(x.productId)).map(x=>{
  const matches=arr('products').filter(p=>sid(p?.id)===sid(x.productId)&&!p.deleted&&!p.deletedAt&&!p.deleted_at&&!p._deleted&&p.active!==false);
  if(matches.length!==1)throw Error('Produto cadastrado não localizado ou duplicado: '+x.name);
  const pid=sid(matches[0].id),grade=x.grade.map(g=>({productId:matches[0].id,color:g.color,size:g.size,qty:g.qty})),qty=grade.reduce((n,g)=>n+g.qty,0);
  if(!Number.isSafeInteger(qty)||qty<=0||qty!==x.qty)throw Error('Grade do aproveitamento inválida.');
  return {id:extraCutId9939(source.id,pid),productId:matches[0].id,name:sid(matches[0].name),grade,qty};
 }).sort((x,y)=>sid(x.productId).localeCompare(sid(y.productId)));
 if(new Set(plan.map(x=>x.id)).size!==plan.length||plan.some(x=>sid(x.id)===sid(source.id)))throw Error('Identidade do novo corte ambígua.');
 if(previous?.length){
  // Existing generated grades cannot be silently deleted or reallocated. New
  // products are allowed; existing names remain frozen even after catalogue rename.
  for(const item of previous){const next=plan.find(x=>sid(x.productId)===sid(item.productId));
   if(!next||sid(next.id)!==sid(item.id)||next.qty!==item.qty||!equal9932(next.grade,item.grade))throw Error('A grade de um aproveitamento já vinculado não pode ser removida ou alterada nesta ficha.');
   next.name=item.name;
  }
 }
 return plan;
}
function extraChild9939(source,item){
 const stamp=sid(source.cutExtraGenerationAt9939);
 if(!stamp||!Array.isArray(source.cutExtraGeneration9939)||!source.cutExtraGeneration9939.some(x=>equal9932(x,item))||item.id!==extraCutId9939(source.id,item.productId))throw Error('Manifesto de aproveitamento não confirmado.');
 return {id:item.id,orderId:null,productId:item.productId,product:item.name,client:'',op:'APROV-'+sid(source.id)+'-'+sid(item.productId),status:'Finalizado',cutType:'Aproveitamento',cutterId:null,productionLocationId:null,factionId:null,date:stamp.slice(0,10),finishedAt:stamp.slice(0,10),createdAt:stamp,updatedAt:stamp,pieces:item.qty,originalPieces:item.qty,originalGrade:clone9932(item.grade),actualCutGrade:clone9932(item.grade),extraSourceCutId9939:source.id,extraSourceProductId9939:source.productId||null,extraSourceOrderId9939:source.orderId||null,extraRecoveredFabric9939:true};
}
function matchesExtraChild9939(row,source,item){
 if(!row||row.deleted||row.deletedAt||row.deleted_at||row._deleted||row.modelSplitParentV1||row.hiddenByModelSplitV1||norm(row.status)!=='finalizado')return false;
 return sid(row.id)===sid(item.id)&&sid(row.extraSourceCutId9939)===sid(source.id)&&sid(row.productId)===sid(item.productId)&&!row.orderId&&row.extraRecoveredFabric9939===true&&Number(row.pieces)===item.qty&&equal9932(row.actualCutGrade,item.grade);
}
async function readGenerationRow9939(module,id,allowMissing=false){
 const result=await window.cloudRequest('hlgb_records?select=module,entity_id,data,revision,deleted_at,updated_at,updated_by&module=eq.'+module+'&entity_id=eq.'+encodeURIComponent(sid(id))+'&limit=2',{method:'GET'});
 if(Array.isArray(result)&&result.length===0&&allowMissing)return null;
 const row=Array.isArray(result)&&result.length===1?result[0]:null;
 if(!row||row.module!==module||sid(row.entity_id)!==sid(id)||sid(row.data?.id)!==sid(id)||row.deleted_at!==null||!Number.isSafeInteger(Number(row.revision))||Number(row.revision)<1||!Number.isFinite(Date.parse(row.updated_at)))throw Error('Registro de '+module+' não comprovado ou excluído.');
 return row;
}
let extraGenerating9939=false;
async function generateExtraCuts9939(source,current){
 const plan=source.cutExtraGeneration9939||[];
 if(!plan.length)return [];
 if(extraGenerating9939)throw Error('Já existe geração de aproveitamento em andamento.');
 extraGenerating9939=true;
 try{
  const owner=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id)}catch(_){return ''}},who=owner();
  const allowed=()=>!!who&&owner()===who&&window.__HLGB_AUTH_READY===true&&current()&&typeof canOpenPage==='function'&&canOpenPage('corte')===true&&typeof hlgbRecordCanWrite==='function'&&hlgbRecordCanWrite('cuts')&&hlgbRecordCanWrite('production');
  if(!allowed()||typeof hlgbRecordRpcSave!=='function'||typeof hlgbApplyRecordRow!=='function')throw Error('Permissão de Corte/Produção ou confirmação indisponível.');
  const completed=[];
  for(const item of plan){
   if(!allowed())throw Error('Sessão alterada; geração interrompida.');
   const desired=extraChild9939(source,item),id=sid(item.id);
   await assertExtraQueue9932(sid(source.id));await assertExtraQueue9932(id);
   const parent=await readGenerationRow9939('cuts',source.id),catalog=await readGenerationRow9939('products',item.productId);
   if(!equal9932(parent.data,source)||catalog.data.active===false||!allowed())throw Error('Origem ou produto alterado; reabra a ficha.');
   let existing=await readGenerationRow9939('cuts',id,true);
   const local=arr('cuts').filter(c=>sid(c.id)===id);
   if(local.length>1||local.length===1&&(!existing||!equal9932(local[0],existing.data)))throw Error('Conflito local na identidade do aproveitamento.');
   if(!existing){
    if(!allowed())throw Error('Sessão alterada.');
    // The production server's existing RPC uses INSERT ON CONFLICT DO NOTHING
    // followed by a revision-checked UPDATE. Expected 0 cannot overwrite an existing row.
    try{await hlgbRecordRpcSave('cuts',id,desired,0,false)}catch(_){}
    existing=await readGenerationRow9939('cuts',id,true);
    if(!existing||!matchesExtraChild9939(existing.data,source,item))throw Error('Novo corte ainda não confirmado. Reabra e salve a mesma ficha para recuperar sem duplicar.');
   }
   if(!matchesExtraChild9939(existing.data,source,item))throw Error('Identidade já ocupada ou grade do corte gerado divergente; nenhum registro substituído.');
   if(!allowed())throw Error('Corte confirmado na nuvem; reabra a ficha para atualizar a tela.');
   hlgbApplyRecordRow(existing);
   if(!matchesExtraChild9939(cut(id),source,item))throw Error('Corte confirmado na nuvem, atualização local pendente.');
   completed.push(existing.data);
  }
  try{localSaveOnly?.()}catch(_){}
  // Existing production authority creates the unassigned source from a finalized
  // cut. Do not mint an independent production record or auto-assign a faction.
  try{window.syncFinalizedCutsToProduction?.()}catch(_){}
  try{window.renderCutAssignmentQueue?.();window.renderProduction?.()}catch(_){}
  return completed;
 }finally{extraGenerating9939=false}
}
function extraHistory(productId){
 const rows=arr('cuts').filter(c=>sid(c?.productId)===sid(productId)&&c?.cutExtraYield&&q(c.cutExtraYield.qty)>0).map(c=>{
  const e=Array.isArray(c.cutExtraYield.products)&&c.cutExtraYield.products.length?c.cutExtraYield:extraProfit(c.cutExtraYield),base=q(c.originalPieces||c.pieces);
  return {cutId:c.id,date:c.finishedAt||c.date||'',basePieces:base,extraQty:e.qty,extraPer100:base>0?e.qty/base*100:0,revenue:e.revenue,cost:e.cost,profit:e.profit,description:c.cutExtraYield.description||'Aproveitamento'};
 });
 return rows.sort((a,b)=>String(b.date).localeCompare(String(a.date)));
}
const RECENT_CUTS9933=5;
function cutHistory9933(productId){
 const all=arr('cuts').filter(c=>c&&sid(c.productId)===sid(productId)&&!c.modelSplitParentV1&&!c.hiddenByModelSplitV1&&!c.deletedAt&&!c.deleted_at&&c.deleted!==true&&c._deleted!==true&&!/cancel|desmembrado/i.test(sid(c.status)));
 const counts=new Map();for(const c of all)counts.set(sid(c.id),(counts.get(sid(c.id))||0)+1);
 return all.filter(c=>sid(c.id)&&counts.get(sid(c.id))===1&&Number.isSafeInteger(Number(c.pieces))&&Number(c.pieces)>0).map(c=>{
  const materials=new Map();for(const u of (Array.isArray(c.materialUsage)?c.materialUsage:[])){const g=grams(u.weight,u.unit);if(!Number.isFinite(g)||g<=0)continue;const k=materialKey(u),x=materials.get(k)||{materialId:u.materialId||null,name:u.name||material(u.materialId)?.name||'Material',grams:0};x.grams+=g;materials.set(k,x)}
  return {cutId:c.id,date:c.finishedAt||c.date||c.materialUsageRecordedAt||'',measuredAt:c.materialUsageRecordedAt||'',pieces:Number(c.pieces),status:sid(c.status),materials:[...materials.values()].map(m=>({...m,gramsPerPiece:m.grams/Number(c.pieces),piecesPerKg:Number(c.pieces)*1000/m.grams}))};
 }).sort((a,b)=>sid(b.date).localeCompare(sid(a.date))||sid(b.measuredAt).localeCompare(sid(a.measuredAt))||sid(b.cutId).localeCompare(sid(a.cutId)));
}
function measuredHistory9933(productId){return cutHistory9933(productId).filter(c=>c.materials.length)}
function avgForProduct(productId,limit=RECENT_CUTS9933){
 const groups=new Map(),history=measuredHistory9933(productId);
 for(const c of history.slice(0,limit===Infinity?history.length:Math.max(0,Number(limit)||RECENT_CUTS9933))){
  for(const u of c.materials){const key=materialKey(u),cur=groups.get(key)||{materialId:u.materialId,name:u.name,totalGrams:0,totalPieces:0,cuts:new Set()};
   cur.totalGrams+=u.grams;cur.totalPieces+=c.pieces;cur.cuts.add(sid(c.cutId));groups.set(key,cur);
  }
 }
 return [...groups.values()].map(x=>{
  const avgGrams=x.totalPieces>0?x.totalGrams/x.totalPieces:0,m=material(x.materialId),price=q(m?.price),mu=norm(m?.unit),avgCost=mu==='kg'?price*(avgGrams/1000):mu==='g'||mu==='grama'||mu==='gramas'?price*avgGrams:null;
  return {...x,cutCount:x.cuts.size,avgGramsPerPiece:avgGrams,avgKgPerPiece:avgGrams/1000,piecesPerKg:avgGrams>0?1000/avgGrams:0,avgCostPerPiece:avgCost};
 }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}
function measuredProductDraft9933(p,averages,stamp){
 const next=clone9932(p);next.materials=Array.isArray(next.materials)?next.materials:[];
 for(const a of averages){
  if(!a.materialId||!(a.avgGramsPerPiece>0))continue;
  const m=material(a.materialId),matches=next.materials.filter(x=>sid(x.materialId)===sid(a.materialId));
  if(matches.length>1)continue;
  const existing=matches[0],unit=norm(existing?.unit||m?.unit);
  const consumption=unit==='kg'?a.avgKgPerPiece:['g','grama','gramas'].includes(unit)?a.avgGramsPerPiece:null;
  if(!(consumption>0))continue;
  // Nonzero manually entered quantities remain untouched. Zero or previously
  // measured rows are filled using their own consumption/yield mode and unit.
  if(existing){
   if(q(existing.qty)>0&&existing.measuredFromCut!==true)continue;
   if(existing.calcMode&&!['consumption','yield'].includes(existing.calcMode))continue;
   const qty=existing.calcMode==='yield'?1/consumption:consumption;
   Object.assign(existing,{qty,measuredFromCut:true,measuredAt:stamp,measuredCutCount:a.cutCount,measuredWindow:RECENT_CUTS9933});
  }else next.materials.push({materialId:m?.id??a.materialId,name:a.name,cat:m?.cat||'Outro',unit:m?.unit||'kg',price:q(m?.price),qty:1/consumption,loss:0,calcMode:'yield',measuredFromCut:true,measuredAt:stamp,measuredCutCount:a.cutCount,measuredWindow:RECENT_CUTS9933});
 }
 next.cutTechnicalSheet=averages.map(x=>({materialId:x.materialId,name:x.name,avgGramsPerPiece:x.avgGramsPerPiece,avgKgPerPiece:x.avgKgPerPiece,avgCostPerPiece:x.avgCostPerPiece,cutCount:x.cutCount,piecesPerKg:x.piecesPerKg,windowCuts:RECENT_CUTS9933,updatedAt:stamp,source:'cut_material_usage'}));
 next.cutTechnicalSheetUpdatedAt=stamp;return next;
}
function syncProductMeasuredSheet(productId){
 const p=product(productId);if(!p)return null;
 Object.assign(p,measuredProductDraft9933(p,avgForProduct(productId),new Date().toISOString()));return p;
}
async function refreshMeasuredProduct9933(productId){
 const id=sid(productId),p=product(id),owner=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id)}catch(_){return ''}},who=owner();
 if(!p||!id||window.__HLGB_AUTH_READY!==true||typeof window.cloudRequest!=='function'||typeof hlgbRecordSaveWithRetry!=='function'||(typeof hlgbRecordCanWrite==='function'&&!hlgbRecordCanWrite('products')))throw Error('Sem acesso à gravação da ficha técnica.');
 const base=clone9932(p),guard=window.hlgbWalIdbGuard9536;
 if(typeof guard?.probe!=='function'||typeof guard?.ids!=='function'||typeof window.hlgbRecordPendingIdentitySet9535!=='function')throw Error('Proteção da fila indisponível.');
 await guard.probe({timeoutMs:32000});const st=guard.status?.(),ids=guard.ids(),normal=window.hlgbRecordPendingIdentitySet9535();
 if(!st||st.readFailed!==false||st.localReadFailed===true||st.unsupported===true||!(st.probes>0)||!ids||ids.size!==st.entryCount||!normal)throw Error('Fila não comprovada.');
 const pending=new Set([...ids,...normal].map(sid));
 if(pending.has('products::'+id)||pending.has('products|'+id))throw Error('Ficha técnica com alteração pendente; confira a sincronização.');
 const read=async(module,key)=>{
  const rows=await window.cloudRequest('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.'+module+'&entity_id=eq.'+encodeURIComponent(key)+'&limit=2',{method:'GET'});
  const x=Array.isArray(rows)&&rows.length===1?rows[0]:null;
  if(window.__HLGB_AUTH_READY!==true||owner()!==who||x?.module!==module||sid(x.entity_id)!==key||sid(x.data?.id)!==key||x.deleted_at!==null||!Number.isSafeInteger(Number(x.revision))||Number(x.revision)<1)throw Error('Identidade ou revisão remota não comprovada.');return x;
 };
 const samples=measuredHistory9933(id).slice(0,RECENT_CUTS9933);
 if(!samples.length)throw Error('Nenhuma medição de material disponível.');
 for(const h of samples){
  const key=sid(h.cutId);if(pending.has('cuts::'+key)||pending.has('cuts|'+key))throw Error('Um corte medido possui gravação pendente.');
  const local=cut(key),proof=await read('cuts',key);
  if(!local||!equal9932(local,proof.data))throw Error('Uma medição ainda não corresponde à nuvem.');
 }
 const before=await read('products',id),snap=typeof hlgbRecordSnapshots!=='undefined'?hlgbRecordSnapshots.products?.get(id):window.hlgbRecordSnapshots?.products?.get(id);
 if(!snap||Number(snap.revision)!==Number(before.revision)||!equal9932(snap.data,before.data)||!equal9932(base,before.data)||!equal9932(product(id),base)||!equal9932(samples,measuredHistory9933(id).slice(0,RECENT_CUTS9933)))throw Error('Ficha ou medições mudaram. Atualize antes de aplicar a média.');
 const next=measuredProductDraft9933(base,avgForProduct(id),new Date().toISOString());
 try{await hlgbRecordSaveWithRetry('products',id,next,false)}catch(_){}
 const proof=await read('products',id);
 if(Number(proof.revision)<=Number(before.revision)||!equal9932(proof.data,next))throw Error('Atualização da ficha ainda não comprovada. Confira a sincronização antes de repetir.');
 if(!equal9932(product(id),base)&&!equal9932(product(id),proof.data))throw Error('Outra edição local foi recebida; confira a ficha.');
 const i=arr('products').findIndex(x=>sid(x.id)===id);if(i>=0)db.products[i]=proof.data;
 try{localSaveOnly?.()}catch(_){}return proof.data;
}
function materialOptions(selected){
 return '<option value="">Outro / digitar</option>'+arr('materials').slice().sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR')).map(m=>'<option value="'+escSafe(m.id)+'" '+(sid(selected)===sid(m.id)?'selected':'')+'>'+escSafe(m.name||'Material')+'</option>').join('');
}
function renderUsagePreview(row,pieces){
 const mid=row.querySelector('.hlgbCmuMaterial')?.value||'',m=material(mid),weight=q(row.querySelector('.hlgbCmuWeight')?.value),unit=row.querySelector('.hlgbCmuUnit')?.value||'g';
 const s=usageStats(pieces,{materialId:mid,weight,unit,price:m?.price});
 const out=row.querySelector('.hlgbCmuCalc');if(!out)return;
 out.textContent=weight>0?(s.piecesPerKg.toLocaleString('pt-BR',{maximumFractionDigits:3})+' pç/kg · '+s.gramsPerPiece.toLocaleString('pt-BR',{maximumFractionDigits:2})+' g/pç · custo '+moneySafe(s.totalCost)+' · '+moneySafe(s.costPerPiece)+'/pç'):'';
}
function addLine(data={},pieces=0){
 const host=document.getElementById('hlgbCutMaterialLines');if(!host)return;
 const row=document.createElement('div');row.className='panel hlgbCutMaterialLine';row.style.margin='8px 0';
 row.innerHTML='<div class="grid"><div class="field"><label>Matéria-prima</label><select class="hlgbCmuMaterial">'+materialOptions(data.materialId)+'</select></div><div class="field"><label>Nome</label><input class="hlgbCmuName" value="'+escSafe(data.name||material(data.materialId)?.name||'')+'" placeholder="Ex.: Renda"></div><div class="field"><label>Peso gasto</label><input class="hlgbCmuWeight" type="number" min="0" step="0.001" value="'+q(data.weight||0)+'"></div><div class="field"><label>Unidade</label><select class="hlgbCmuUnit"><option value="g" '+(data.unit!=='kg'?'selected':'')+'>gramas</option><option value="kg" '+(data.unit==='kg'?'selected':'')+'>kg</option></select></div><button type="button" class="secondary hlgbCmuRemove">Remover</button></div><div class="hlgbCmuCalc sub" style="margin-top:6px"></div>';
 host.appendChild(row);
 const sel=row.querySelector('.hlgbCmuMaterial'),name=row.querySelector('.hlgbCmuName');
 sel.addEventListener('change',()=>{const m=material(sel.value);if(m)name.value=m.name||'';renderUsagePreview(row,pieces)});
 row.querySelectorAll('.hlgbCmuWeight,.hlgbCmuUnit').forEach(x=>x.addEventListener('input',()=>renderUsagePreview(row,pieces)));
 row.querySelector('.hlgbCmuRemove').onclick=()=>row.remove();renderUsagePreview(row,pieces);
}
function collect(){
 return [...document.querySelectorAll('.hlgbCutMaterialLine')].map(row=>{
  const materialId=row.querySelector('.hlgbCmuMaterial')?.value||'',m=material(materialId),name=(row.querySelector('.hlgbCmuName')?.value||m?.name||'').trim(),weight=q(row.querySelector('.hlgbCmuWeight')?.value),unit=row.querySelector('.hlgbCmuUnit')?.value||'g';
  const stats=usageStats(q(document.getElementById('hlgbCutPiecesRef')?.value),{materialId,weight,unit,price:m?.price});return {materialId:materialId?(Number.isFinite(+materialId)?+materialId:materialId):null,name,weight,unit,price:q(m?.price),piecesPerKg:stats.piecesPerKg,gramsPerPiece:stats.gramsPerPiece,totalCost:stats.totalCost,costPerPiece:stats.costPerPiece};
 }).filter(x=>x.name&&x.weight>0);
}
async function saveRecord(module,row){
 if(typeof hlgbRecordSaveWithRetry==='function'){
  const out=await hlgbRecordSaveWithRetry(module,sid(row.id),row,false);if(!out?.applied)throw new Error('A nuvem não confirmou '+module+'.');return out.data||row;
 }
 if(typeof persistDb==='function'){persistDb();return row}
 throw new Error('Gravação oficial indisponível.');
}
function averagesHtml(productId){
 const rows=avgForProduct(productId),history=cutHistory9933(productId),measured=history.filter(h=>h.materials.length),fmt=x=>Number(x).toLocaleString('pt-BR',{maximumFractionDigits:3});
 const table=rows.length?'<div class="sub">Média ponderada dos últimos '+Math.min(measured.length,RECENT_CUTS9933)+' cortes com medição; '+measured.length+' medidos de '+history.length+' no histórico. Cortes sem peso não entram na média.</div><div style="overflow:auto"><table><thead><tr><th>Material</th><th>Cortes</th><th>Média g/peça</th><th>Peças/kg</th><th>Custo médio/peça</th></tr></thead><tbody>'+rows.map(x=>'<tr><td><b>'+escSafe(x.name)+'</b></td><td>'+x.cutCount+'</td><td>'+fmt(x.avgGramsPerPiece)+'</td><td>'+fmt(x.piecesPerKg)+'</td><td>'+(x.avgCostPerPiece==null?'—':moneySafe(x.avgCostPerPiece))+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Ainda não há medições de material para este produto.</div>';
 const detail='<details open><summary><b>Histórico dos cortes medidos e sem pesagem</b> · '+history.length+'</summary><div style="overflow:auto"><table><thead><tr><th>Data / Corte</th><th>Situação</th><th>Peças</th><th>Material</th><th>Peso (kg)</th><th>g/peça</th><th>Peças/kg</th></tr></thead><tbody>'+history.flatMap(h=>{
  const prefix='<tr><td>'+escSafe(h.date||'Sem data')+' · #'+escSafe(h.cutId)+'</td><td>'+escSafe(h.status||'Não informada')+'</td><td>'+fmt(h.pieces)+'</td>';
  return h.materials.length?h.materials.map(m=>prefix+'<td>'+escSafe(m.name)+'</td><td>'+fmt(m.grams/1000)+'</td><td>'+fmt(m.gramsPerPiece)+'</td><td>'+fmt(m.piecesPerKg)+'</td></tr>'):[prefix+'<td colspan="4">Sem pesagem de material registrada</td></tr>'];
 }).join('')+'</tbody></table></div></details>';
 return table+(history.length?detail:'<div class="sub">Nenhum corte elegível no histórico.</div>');
}
function openSheet(id){
 const found=cut(id);if(!found)return alert('Corte não encontrado.');const c=clone9932(found);
 const p=product(c.productId),usage=Array.isArray(c.materialUsage)?c.materialUsage:[],extra=c.cutExtraYield||{},hist=extraHistory(c.productId);
 const photos=Array.isArray(c.cutExtraYieldPhotos9932)?clone9932(c.cutExtraYieldPhotos9932):[];let photoBusy=()=>false,saving=false,attempt=null;const owner=()=>{try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id)}catch(_){return ''}};const openedOwner=owner();let root=null;const active=()=>!!openedOwner&&!!root&&root.isConnected&&document.getElementById('hlgbExtraProducts9932')===root&&owner()===openedOwner;
 const histHtml=hist.length?'<div style="overflow:auto"><table><thead><tr><th>Data</th><th>Aproveitamento</th><th>Extras</th><th>Extras/100</th><th>Lucro extra</th></tr></thead><tbody>'+hist.slice(0,12).map(h=>'<tr><td>'+escSafe(h.date||'-')+'</td><td>'+escSafe(h.description)+'</td><td>'+h.extraQty.toLocaleString('pt-BR')+'</td><td>'+h.extraPer100.toLocaleString('pt-BR',{maximumFractionDigits:1})+'</td><td>'+moneySafe(h.profit)+'</td></tr>').join('')+'</tbody></table></div>':'<div class="empty">Ainda não há histórico de aproveitamento deste produto.</div>';
 openModal('⚖️ Materiais e aproveitamento do corte','<div class="panel" style="margin-top:0;background:#fff8fb"><div><b>'+escSafe(p?.name||c.product||'Produto')+'</b> · '+q(c.pieces).toLocaleString('pt-BR')+' peças</div><div class="sub">Informe o peso real usado. O sistema calcula pç/kg, g/pç, custo total e custo por peça.</div><input id="hlgbCutPiecesRef" type="hidden" value="'+q(c.pieces)+'"></div><div id="hlgbCutMaterialLines"></div><button type="button" class="secondary" onclick="hlgbCutMaterialAddLine()">+ Adicionar material</button><div class="panel" style="margin-top:14px;background:#fff"><h3 style="margin-top:0">♻️ Aproveitamento / peças extras</h3><div id="hlgbExtraLegacy9932" class="grid"><div class="field"><label>Tipo / descrição</label><input id="hlgbExtraDesc" value="'+escSafe(extra.description||'')+'" placeholder="Ex.: Calcinha de aproveitamento"></div><div class="field"><label>Quantidade extra</label><input id="hlgbExtraQty" type="number" min="0" step="1" value="'+q(extra.qty)+'"></div><div class="field"><label>Valor de venda por peça</label><input id="hlgbExtraSale" type="number" min="0" step=".01" value="'+q(extra.saleUnitPrice)+'"></div><div class="field"><label>Custo por peça extra</label><input id="hlgbExtraCost" type="number" min="0" step=".01" value="'+q(extra.costUnitPrice)+'"></div></div><p class="sub">Produto cadastrado: ao salvar, confirme as peças já cortadas para gerar corte próprio e checklist de separação, sem destino definido. Produto avulso: apenas registro de aproveitamento.</p><div id="hlgbExtraProducts9932"></div><button type="button" class="secondary" id="hlgbExtraAddProduct9932">+ Adicionar produto cadastrado ou avulso (grade)</button><div id="hlgbExtraSummary" class="sub" style="margin-top:8px"></div></div><div id="hlgbExtraPhotos9932" class="panel"><h3>📎 Fotos das folhas de corte</h3><p class="sub">Até 3 fotos JPEG, PNG ou WebP. O sistema compacta para JPEG; confira a legibilidade antes de salvar.</p><input type="file" multiple accept="image/jpeg,image/png,image/webp"><div class="hlgbPhotoStatus9932 sub" role="status"></div><div class="hlgbPhotoList9932"></div></div><h3 style="margin-top:16px">Média medida deste produto</h3><div id="hlgbCutMaterialAverage">'+averagesHtml(c.productId)+'</div><h3 style="margin-top:16px">Histórico de aproveitamento</h3>'+histHtml+'<button type="button" class="primary modalSave" style="margin-top:14px">☁️ Salvar ficha do corte</button>',async()=>{
   if(saving||photoBusy())return false;
   saving=true;const btn=document.querySelector('#modal .modalSave');if(btn)btn.disabled=true;
   try{
    if(!active())throw Error('A ficha ou sessão mudou.');
    const rows=collect(),products=collectExtraProducts9932(root);
    const extraData={...extra,description:document.getElementById('hlgbExtraDesc')?.value?.trim()||'',qty:q(document.getElementById('hlgbExtraQty')?.value),saleUnitPrice:q(document.getElementById('hlgbExtraSale')?.value),costUnitPrice:q(document.getElementById('hlgbExtraCost')?.value)};
    if(products.length)Object.assign(extraData,summarizeExtraProducts9932(products));
    else{delete extraData.products;const ep=extraProfit(extraData);Object.assign(extraData,{revenue:ep.revenue,cost:ep.cost,profit:ep.profit})}
    if(photos.length>PHOTO_LIMIT9932||!photos.every(validPhoto9932))throw Error('Há foto inválida ou ilegível. Confira os anexos.');
    if(!rows.length&&(usage.length||(!extraData.qty&&!photos.length)))throw Error('Adicione material com peso ou informe o aproveitamento/anexo.');
    const generation=extraPlan9939(c,extraData);
    if(generation.length&&!attempt&&(!c.cutExtraGeneration9939?.length||generation.length!==c.cutExtraGeneration9939.length)&&!confirm('Confirmar '+generation.reduce((n,x)=>n+x.qty,0)+' peças cadastradas JÁ CORTADAS de aproveitamento? Serão gerados cortes independentes, sem pedido de venda e sem destino definido.'))return false;
    const enhanced=products.length>0||Array.isArray(extra.products)||photos.length>0||Array.isArray(c.cutExtraYieldPhotos9932)||generation.length>0;
    const draft={rows,extraData,photos:clone9932(photos),generation};
    let saved;
    if(enhanced){
     const id=sid(c.id);
     if(window.__HLGB_AUTH_READY!==true||typeof hlgbRecordSaveWithRetry!=='function'||(typeof hlgbRecordCanWrite==='function'&&!hlgbRecordCanWrite('cuts')))throw Error('Sem autorização para gravar o corte.');
     if(attempt&&!equal9932(attempt.draft,draft))throw Error('Há envio anterior; restaure os campos enviados para conferir sem duplicar.');
     if(!attempt){
      await assertExtraQueue9932(id);const before=await readExtraCut9932(id);
      const snap=typeof hlgbRecordSnapshots!=='undefined'?hlgbRecordSnapshots.cuts?.get(id):window.hlgbRecordSnapshots?.cuts?.get(id);
      if(!snap||Number(snap.revision)!==Number(before.revision)||!equal9932(snap.data,before.data)||!equal9932(before.data,c)||!equal9932(cut(id),c)||!active()||!equal9932(collectExtraProducts9932(root),products)||!equal9932(photos,draft.photos)||!equal9932(collect(),rows))throw Error('A versão do corte ou da ficha mudou. Atualize antes de salvar.');
      const stamp=new Date().toISOString(),next={...c,materialUsage:rows,cutExtraYield:{...extraData,recordedAt:stamp},cutExtraYieldPhotos9932:draft.photos,materialUsageRecordedAt:stamp,updatedAt:stamp,...(generation.length?{cutExtraGeneration9939:generation,cutExtraGenerationAt9939:c.cutExtraGenerationAt9939||stamp}:{})};
      attempt={draft,next,revision:Number(before.revision)};
      try{await hlgbRecordSaveWithRetry('cuts',id,next,false)}catch(e){console.warn('[HLGB aproveitamento] gravação sem confirmação imediata')}
     }
     const proof=await readExtraCut9932(id);
     if(Number(proof.revision)<=attempt.revision||!equal9932(proof.data,attempt.next))throw Error('A nuvem ainda não confirmou a ficha. Use Conferir salvamento, sem reenviar.');
     if(!active()||(!equal9932(cut(id),c)&&!equal9932(cut(id),proof.data)))throw Error('O corte recebeu outra atualização. Confira a ficha antes de fechar.');
     saved=proof.data;
    }else{
     extraData.recordedAt=new Date().toISOString();
     const next={...c,materialUsage:rows,cutExtraYield:extraData,materialUsageRecordedAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
     saved=await saveRecord('cuts',next);
    }
    const i=db.cuts.findIndex(x=>sid(x.id)===sid(c.id));if(i>=0)db.cuts[i]=saved;
    let generationError=null,measuredError=null;
    if(saved.cutExtraGeneration9939?.length){try{await generateExtraCuts9939(saved,active)}catch(e){generationError=e}}
    if(rows.length&&!equal9932(rows,usage)){try{await refreshMeasuredProduct9933(c.productId)}catch(e){measuredError=e}}
    try{localSaveOnly?.()}catch(e){}
    if(active()){closeModal();try{renderCuts?.();renderProducts?.()}catch(e){}if(generationError||measuredError)alert('Ficha do corte salva. '+(generationError?'Geração de aproveitamento pendente: '+sid(generationError.message||generationError)+' Reabra a ficha e salve para recuperar. ':'')+(measuredError?'Atualização da ficha técnica pendente: '+sid(measuredError.message||measuredError):''));else if(saved.cutExtraGeneration9939?.length)alert('Cortes cadastrados de aproveitamento confirmados. Consulte Corte > Finalizados — histórico completo para checklist e Aguardando destino para atribuição.')}
    return true;
   }catch(e){alert('Não foi possível concluir a ficha de materiais.\n\n'+sid(e?.message||e));return false}
   finally{saving=false;if(btn?.isConnected){btn.disabled=false;btn.textContent=attempt?'Conferir salvamento na nuvem':'☁️ Salvar ficha do corte'}}
 });
 const refreshExtra=()=>{
  const box=document.getElementById('hlgbExtraSummary');if(!box||!root)return;
  const products=collectExtraProducts9932(root);
  let ep;
  if(products.length){
   const cards=[...root.querySelectorAll('.hlgbExtraProduct9932')];
   cards.forEach((card,i)=>{try{const p=summarizeExtraProducts9932([products[i]]);card.querySelector('.hlgbExtraProductTotal9932').textContent=p.qty+' peças · lucro '+moneySafe(p.profit)}catch(_){card.querySelector('.hlgbExtraProductTotal9932').textContent='Preencha a grade.'}});
   try{ep=summarizeExtraProducts9932(products)}catch(e){box.textContent=sid(e?.message||e);return}
  }else ep=extraProfit({qty:document.getElementById('hlgbExtraQty')?.value,saleUnitPrice:document.getElementById('hlgbExtraSale')?.value,costUnitPrice:document.getElementById('hlgbExtraCost')?.value});
  box.textContent=ep.qty+' peças extras · receita '+moneySafe(ep.revenue)+' · custo '+moneySafe(ep.cost)+' · lucro '+moneySafe(ep.profit);
 };
 setTimeout(()=>{root=document.getElementById('hlgbExtraProducts9932');if(!root)return;if(usage.length)usage.forEach(x=>addLine(x,q(c.pieces)));else addLine({},q(c.pieces));document.querySelectorAll('#hlgbExtraQty,#hlgbExtraSale,#hlgbExtraCost').forEach(x=>x.addEventListener('input',refreshExtra));extraProductEditor9932(root,extra,refreshExtra);photoBusy=photosEditor9932(document.getElementById('hlgbExtraPhotos9932'),photos,active);refreshExtra()},0);
}
function idFromRow(tr){
 for(const b of tr.querySelectorAll('button[onclick]')){
  const s=b.getAttribute('onclick')||'';let m=s.match(/hlgbEditCut9189\(([^)]+)\)/)||s.match(/editCut\(([^)]+)\)/)||s.match(/finishCut\(([^)]+)\)/);if(m)return m[1].replace(/['"]/g,'');
 }
 return '';
}
function decorate(){
 for(const rootId of ['cutTable','dailyCutsTable']){
  const root=document.getElementById(rootId);if(!root)continue;
  root.querySelectorAll('tbody tr').forEach(tr=>{
   if(tr.dataset.hlgbCutModelId)return;
   if(tr.querySelector('.hlgbCutMaterialBtn'))return;const id=idFromRow(tr);if(!id||!cut(id)?.productId)return;
   const cell=tr.lastElementChild;if(!cell)return;const b=document.createElement('button');b.type='button';b.className='secondary hlgbCutMaterialBtn';b.textContent='Grade e aproveitamento / materiais';b.onclick=()=>openSheet(id);cell.appendChild(document.createTextNode(' '));cell.appendChild(b);
  });
 }
}
function openProductAverage(id){
 const p=product(id);if(!p)return;
 openModal('⚖️ Ficha técnica medida — '+(p.name||'Produto'),'<div class="sub">Média ponderada dos últimos 5 cortes com medição. A atualização preenche consumos zerados e mantém valores manuais não zerados.</div><div id="hlgbMeasuredHistory9933" style="margin-top:10px">'+averagesHtml(id)+'</div><div class="sub" id="hlgbMeasuredStatus9933" role="status"></div><button id="hlgbApplyMeasured9933" type="button" class="primary">Atualizar ficha técnica com as médias</button> <button type="button" class="secondary modalSave">Fechar</button>',()=>closeModal());
 const b=document.getElementById('hlgbApplyMeasured9933');if(b)b.onclick=async()=>{if(b.disabled)return;b.disabled=true;const feedback=document.getElementById('hlgbMeasuredStatus9933');try{await refreshMeasuredProduct9933(id);if(feedback?.isConnected)feedback.textContent='Ficha técnica confirmada na nuvem.';renderProducts?.()}catch(e){if(feedback?.isConnected)feedback.textContent=sid(e?.message||e)}finally{if(b.isConnected)b.disabled=false}};
}
function decorateProducts(){
 const root=document.getElementById('productTable');if(!root)return;
 root.querySelectorAll('tbody tr').forEach(tr=>{
  if(tr.querySelector('.hlgbProductCutAverageBtn'))return;
  const edit=[...tr.querySelectorAll('button[onclick]')].find(b=>/editProduct\(([^)]+)\)/.test(b.getAttribute('onclick')||''));if(!edit)return;
  const m=(edit.getAttribute('onclick')||'').match(/editProduct\(([^)]+)\)/);if(!m)return;const id=m[1].replace(/['"]/g,'');
  const b=document.createElement('button');b.type='button';b.className='secondary hlgbProductCutAverageBtn';b.textContent='⚖️ Média de corte';b.onclick=()=>openProductAverage(id);edit.parentElement?.appendChild(b);
 });
}
window.hlgbCutMaterialAddLine=()=>addLine({},q(document.getElementById('hlgbCutPiecesRef')?.value));
window.openHlgbCutMaterialSheet=openSheet;
window.hlgbCutMaterialUsage={grams,kg,usageStats,avgForProduct,syncProductMeasuredSheet,syncMissingMaterialsIntoProduct,extraProfit,extraHistory,collect,averagesHtml,openSheet,summarizeExtraProducts9932,validPhoto9932,readExtraCut9932,cutHistory9933,measuredHistory9933,measuredProductDraft9933,refreshMeasuredProduct9933,extraCutId9939,extraPlan9939,extraChild9939,matchesExtraChild9939,generateExtraCuts9939,pair9936,jointDraft9936,saveJoint9936,openJointWeight9936};
const oldCuts=window.renderCuts;if(typeof oldCuts==='function'&&!oldCuts.__hlgbMaterialUsageV1){const w=function(){const r=oldCuts.apply(this,arguments);setTimeout(decorate,0);return r};w.__hlgbMaterialUsageV1=true;w.__original=oldCuts;window.renderCuts=w}
const oldDaily=window.renderDailyCuts;if(typeof oldDaily==='function'&&!oldDaily.__hlgbMaterialUsageV1){const w=function(){const r=oldDaily.apply(this,arguments);setTimeout(decorate,0);return r};w.__hlgbMaterialUsageV1=true;w.__original=oldDaily;window.renderDailyCuts=w}
const oldProducts=window.renderProducts;if(typeof oldProducts==='function'&&!oldProducts.__hlgbMaterialUsageV1){const w=function(){const r=oldProducts.apply(this,arguments);setTimeout(decorateProducts,0);return r};w.__hlgbMaterialUsageV1=true;w.__original=oldProducts;window.renderProducts=w}
function boot(){try{decorate();decorateProducts();window.hlgbCutOrganization?.apply?.()}catch(e){console.warn('[HLGB material por corte]',e)}}try{if(typeof hlgbAfterLogin==='function')hlgbAfterLogin(()=>setTimeout(boot,900),0)}catch(e){}setTimeout(boot,1600);
window.HLGB_CUT_MATERIAL_USAGE_GUARD=V;
console.info('[HLGB] ficha técnica medida por corte + aproveitamento ativa');
})();