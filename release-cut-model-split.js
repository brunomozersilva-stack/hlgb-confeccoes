/* HLGB v94.12 — corte e produção independentes por modelo */
(function(){
'use strict';
const V='94.12';
const sid=v=>String(v??''),q=v=>Math.max(0,Number(v)||0),norm=v=>sid(v).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();
const escSafe=v=>typeof esc==='function'?esc(v):sid(v).replace(/[&<>"']/g,m=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[m]));
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
const selected=window.hlgbCutAssignmentSelection9412 instanceof Set?window.hlgbCutAssignmentSelection9412:new Set();
window.hlgbCutAssignmentSelection9412=selected;
function arr(n){try{db[n]=Array.isArray(db?.[n])?db[n]:[];return db[n]}catch(e){return []}}
function order(id){return arr('orders').find(o=>sid(o?.id)===sid(id))||null}
function product(id){return arr('products').find(p=>sid(p?.id)===sid(id))||null}
function cutter(id){return arr('cutters').find(c=>sid(c?.id)===sid(id))||null}
function orderNo(o){try{return typeof displayOrderNumber==='function'?displayOrderNumber(o):(o?.orderNumber||o?.id)}catch(e){return o?.orderNumber||o?.id}}
function modelIds(o){return [...new Set((Array.isArray(o?.grade)?o.grade:[]).map(g=>sid(g?.productId)).filter(Boolean))]}
function modelGrade(o,pid){return (Array.isArray(o?.grade)?o.grade:[]).filter(g=>sid(g?.productId)===sid(pid)&&q(g?.qty)>0)}
function modelPieces(o,pid){return modelGrade(o,pid).reduce((a,g)=>a+q(g.qty),0)}
function isFinal(c){return norm(c?.status)==='finalizado'}
function isTerminal(c){const s=norm(c?.status);return s==='finalizado'||s.includes('cancel')||s.includes('desmembrado')}
function splitChildren(orderId){return arr('cuts').filter(c=>sid(c?.orderId)===sid(orderId)&&c?.modelSplitChildV1)}
// When multiple sessions create the same model concurrently, never finalize either record blindly.
function competingModelCuts(c){
 return splitChildren(c?.orderId).filter(x=>sid(x?.productId)===sid(c?.productId)&&
  !norm(x?.status).includes('cancel')&&!norm(x?.status).includes('desmembrado'));
}
function hasCompleteSplit(o){
 const ids=modelIds(o);if(ids.length<2)return false;
 const got=new Set(splitChildren(o.id).map(c=>sid(c.productId)));
 return ids.every(id=>got.has(id));
}
function parentCut(o){
 const cuts=arr('cuts').filter(c=>sid(c?.orderId)===sid(o.id)&&!c?.modelSplitChildV1&&!isTerminal(c));
 return cuts.find(c=>c.autoOrderCutV9199||c.autoOrderCutV9203)||cuts[0]||null;
}
function newId(module='cuts'){
 let id=Date.now()*1000+Math.floor(Math.random()*900+100),a=arr(module);
 while(a.some(x=>sid(x?.id)===sid(id)))id++;
 return id;
}
async function saveRecord(module,row){
 if(typeof window.hlgbRecordSaveWithRetry==='function'){
  const out=await window.hlgbRecordSaveWithRetry(module,sid(row.id??row.__hlgbId),clone(row),false);
  if(!out?.applied)throw new Error('A nuvem não confirmou '+module+'.');
  return out.data||row;
 }
 if(typeof persistDb==='function'){persistDb();return row}
 throw new Error('Gravação indisponível.');
}
function upsert(module,row){
 const a=arr(module),id=sid(row?.id??row?.__hlgbId),i=a.findIndex(x=>sid(x?.id??x?.__hlgbId)===id);
 if(i>=0)a[i]=clone(row);else a.push(clone(row));
}
async function splitOrder(orderId,{automatic=false}={}){
 const o=order(orderId);if(!o)throw new Error('Pedido não encontrado.');
 const ids=modelIds(o);if(ids.length<2)return [];
 if(hasCompleteSplit(o))return splitChildren(o.id);
 const parent=parentCut(o);if(!parent)return [];
 // An order that exists only on this browser must never spawn cloud cuts.
 // Read both original records before automatic or manual splitting.
 const cloud=window.cloudRequest;
 if(window.__HLGB_AUTH_READY!==true||typeof cloud!=='function')throw Error('Sessão online indisponível. Preserve o pedido local e sincronize antes de separar os modelos.');
 const pending=window.hlgbRecordPendingIdentitySet9535?.();
 if(!(pending instanceof Set)||pending.has('orders::'+sid(o.id))||pending.has('cuts::'+sid(parent.id)))throw Error('Pedido ou corte original com alteração local pendente. Confirme na nuvem antes de separar.');
 const proof=await cloud('hlgb_records?select=module,entity_id,data,deleted_at&or=(and(module.eq.orders,entity_id.eq.'+encodeURIComponent(sid(o.id))+'),and(module.eq.cuts,entity_id.eq.'+encodeURIComponent(sid(parent.id))+'))&deleted_at=is.null',{method:'GET'});
 const storedOrder=Array.isArray(proof)&&proof.find(x=>x.module==='orders'&&sid(x.entity_id)===sid(o.id)&&!x.deleted_at);
 const storedParent=Array.isArray(proof)&&proof.find(x=>x.module==='cuts'&&sid(x.entity_id)===sid(parent.id)&&!x.deleted_at);
 const gradeKey=rows=>JSON.stringify((Array.isArray(rows)?rows:[]).map(g=>JSON.stringify([sid(g?.productId),sid(g?.color),sid(g?.size),q(g?.qty)])).sort());
 if(!storedOrder||!storedParent||sid(storedParent.data?.orderId)!==sid(o.id)||gradeKey(storedOrder.data?.grade)!==gradeKey(o.grade))throw Error('Pedido ou corte original não confirmado na nuvem com a mesma grade. Nenhum corte novo foi criado.');
 const pendingAfter=window.hlgbRecordPendingIdentitySet9535?.();
 if(window.__HLGB_AUTH_READY!==true||!(pendingAfter instanceof Set)||pendingAfter.has('orders::'+sid(o.id))||pendingAfter.has('cuts::'+sid(parent.id))||order(o.id)!==o||gradeKey(storedOrder.data?.grade)!==gradeKey(o.grade))throw Error('Pedido alterado durante a conferência.');
 const savedChildren=[];
 for(const pid of ids){
  const grade=modelGrade(o,pid),pieces=modelPieces(o,pid),p=product(pid);
  if(pieces<=0)continue;
  let child=splitChildren(o.id).find(c=>sid(c.productId)===sid(pid))
    ||arr('cuts').find(c=>sid(c.orderId)===sid(o.id)&&sid(c.productId)===sid(pid)&&!c.modelSplitParentV1&&!isTerminal(c));
  const base=child||{
    id:newId('cuts'),orderId:o.id,client:o.client||'',op:(parent.op||('PED-'+o.id))+'-'+sid(pid).slice(-4),
    date:parent.date||o.date||new Date().toISOString().slice(0,10),
    productionLocationId:null,factionId:null,cutterId:parent.cutterId||null,cutType:parent.cutType||'',
    plannedCutDate:parent.plannedCutDate||'',status:'Planejado',createdAt:new Date().toISOString()
  };
  const next={...base,
    productId:Number.isFinite(+pid)?+pid:pid,product:p?.name||base.product||'Produto',pieces,
    productionLocationId:null,factionId:null,
    originalPieces:pieces,originalGrade:grade.map(x=>({...x})),
    actualCutGrade:Array.isArray(base.actualCutGrade)&&base.actualCutGrade.length?base.actualCutGrade:grade.map(x=>({...x})),
    modelSplitChildV1:true,modelSplitFromOrderId:o.id,modelSplitFromParentCutId:parent.id,
    orderReferenceNumber:orderNo(o),materialSeparationParallel:true,autoModelSplitV9412:automatic||base.autoModelSplitV9412===true,
    updatedAt:new Date().toISOString()
  };
  const saved=await saveRecord('cuts',next);upsert('cuts',saved);savedChildren.push(saved);
 }
 const nextParent={...parent,modelSplitParentV1:true,hiddenByModelSplitV1:true,modelSplitAt:new Date().toISOString(),status:'Desmembrado por modelo',updatedAt:new Date().toISOString()};
 const savedParent=await saveRecord('cuts',nextParent);upsert('cuts',savedParent);
 const nextOrder={...o,cutSplitByModelV1:true,cutSplitAt:new Date().toISOString(),cutSplitAutomaticV9412:automatic||o.cutSplitAutomaticV9412===true,updatedAt:new Date().toISOString()};
 const savedOrder=await saveRecord('orders',nextOrder);upsert('orders',savedOrder);
 try{localSaveOnly?.()}catch(e){}
 return savedChildren;
}
let autoBusy=false;
async function autoSplitPendingOrders(){
 if(autoBusy||window.__HLGB_AUTH_READY!==true)return 0;
 if(typeof hlgbRecordReady!=='undefined'&&hlgbRecordReady===false)return 0;
 const list=arr('orders').filter(o=>modelIds(o).length>1&&!hasCompleteSplit(o)&&!!parentCut(o));
 if(!list.length)return 0;
 autoBusy=true;let done=0;
 try{
  for(const o of list){
   try{const rows=await splitOrder(o.id,{automatic:true});if(rows.length)done++}
   catch(e){console.warn('[HLGB corte '+V+'] auto desmembrar pedido '+sid(o.id),e)}
  }
  if(done){try{renderCuts?.();renderDailyCuts?.()}catch(e){}}
  return done;
 }finally{autoBusy=false}
}
function cutterOptions(selectedId){
 return '<option value="">Cortador</option>'+arr('cutters').filter(c=>c.active!==false).map(c=>'<option value="'+escSafe(c.id)+'" '+(sid(c.id)===sid(selectedId)?'selected':'')+'>'+escSafe(c.name||'Cortador')+'</option>').join('');
}
function cutTypeOptions(selectedValue){
 return '<option value="">Tipo</option><option value="Interno" '+(selectedValue==='Interno'?'selected':'')+'>Interno</option><option value="Externo" '+(selectedValue==='Externo'?'selected':'')+'>Externo</option>';
}
async function saveSchedule(id){
 const c=arr('cuts').find(x=>sid(x.id)===sid(id));if(!c)return false;
 if(competingModelCuts(c).length>1)throw new Error('Há cortes duplicados deste modelo. Confira os registros antes de alterar a programação.');
 const d=document.getElementById('hlgbSplitDate_'+id)?.value||'',ct=document.getElementById('hlgbSplitCutter_'+id)?.value||'',type=document.getElementById('hlgbSplitType_'+id)?.value||'';
 const next={...c,plannedCutDate:d,cutterId:ct?(Number.isFinite(+ct)?+ct:ct):null,cutType:type,scheduleUpdatedAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
 const saved=await saveRecord('cuts',next);upsert('cuts',saved);try{localSaveOnly?.()}catch(e){};renderSplitPanel();return true;
}
function allChildrenDone(o){const ids=modelIds(o),children=splitChildren(o.id);return ids.length>0&&ids.every(pid=>children.some(c=>sid(c.productId)===sid(pid)&&isFinal(c)))}
async function finishChild(id){
 const c=arr('cuts').find(x=>sid(x.id)===sid(id)&&x.modelSplitChildV1);if(!c)return;
 if(competingModelCuts(c).length>1)return alert('Este modelo possui cortes duplicados. A finalização foi bloqueada para evitar duplicidade na produção. Nenhum registro foi alterado.');
 const o=order(c.orderId),orig=(Array.isArray(c.originalGrade)?c.originalGrade:[]).map(x=>({...x}));
 const rows=orig.map((it,i)=>'<tr><td>'+escSafe(product(it.productId)?.name||c.product||'Produto')+'</td><td>'+escSafe(it.color||'-')+'</td><td>'+escSafe(it.size||'-')+'</td><td>'+q(it.qty)+'</td><td><input id="hlgbSplitActual_'+i+'" type="number" min="0" step="1" value="'+q((c.actualCutGrade||[]).find(a=>sid(a.productId)===sid(it.productId)&&String(a.color||'')===String(it.color||'')&&String(a.size||'')===String(it.size||''))?.qty??it.qty)+'" style="width:80px"></td></tr>').join('');
 openModal('Finalizar modelo — '+escSafe(c.product||'Produto'),'<div class="sub">Este fechamento afeta somente este modelo. O pedido #'+escSafe(orderNo(o))+' continua apenas como referência.</div><div style="overflow:auto;margin-top:10px"><table><thead><tr><th>Produto</th><th>Cor</th><th>Tamanho</th><th>Previsto</th><th>Cortado</th></tr></thead><tbody>'+rows+'</tbody></table></div><div class="field" style="margin-top:10px"><label>Observação</label><textarea id="hlgbSplitNote">'+escSafe(c.cutAdjustmentNote||'')+'</textarea></div><button type="button" class="primary modalSave">✅ Confirmar este modelo</button>',async()=>{
  const actual=orig.map((it,i)=>({...it,qty:q(document.getElementById('hlgbSplitActual_'+i)?.value)})),pieces=actual.reduce((a,x)=>a+q(x.qty),0);
  const next={...c,actualCutGrade:actual,pieces,cutAdjustmentNote:document.getElementById('hlgbSplitNote')?.value||'',status:'Finalizado',finishedAt:new Date().toISOString().slice(0,10),finishedAtTime:new Date().toISOString(),updatedAt:new Date().toISOString()};
  try{
   const saved=await saveRecord('cuts',next);upsert('cuts',saved);
   // Depois do fechamento, a lista padrão nunca deve reexibir finalizados.
   showCompletedModels9519=false;
   const oo=order(c.orderId);
   if(oo&&allChildrenDone(oo)){const on={...oo,status:'Corte finalizado',updatedAt:new Date().toISOString()};const os=await saveRecord('orders',on);upsert('orders',os)}
   try{localSaveOnly?.();syncFinalizedCutsToProduction?.()}catch(e){}
   closeModal();renderCuts?.();renderSplitPanel();renderDailyCuts?.();renderProduction?.();renderOrders?.();return true;
  }catch(e){alert('Não foi possível finalizar este modelo.\n\n'+String(e?.message||e));return false}
 });
}
function gradeMini(c,o,ambiguous){
 const done=isFinal(c),source=Array.isArray(c.actualCutGrade)&&c.actualCutGrade.length?c.actualCutGrade:Array.isArray(c.originalGrade)&&c.originalGrade.length?c.originalGrade:done?[]:modelGrade(o,c.productId);
 const grade=source.filter(g=>g&&(!g.productId||sid(g.productId)===sid(c.productId))&&q(g.qty)>0);
 const sizes=[...new Set(grade.map(g=>g.size).filter(Boolean))],colors=[...new Set(grade.map(g=>g.color||'-'))];
 const sizeOrder=['PP','P','M','G','GG','XG','G1','G2','G3','G4'];
 sizes.sort((a,b)=>(sizeOrder.includes(a)?sizeOrder.indexOf(a):100)-(sizeOrder.includes(b)?sizeOrder.indexOf(b):100)||sid(a).localeCompare(sid(b),'pt-BR',{numeric:true}));
 const cell=(color,sz)=>grade.filter(g=>String(g.color||'-')===String(color)&&String(g.size||'')===String(sz)).reduce((a,g)=>a+q(g.qty),0);
 const rows=colors.map(color=>'<tr><td>'+escSafe(color)+'</td>'+sizes.map(sz=>'<td>'+cell(color,sz)+'</td>').join('')+'<td><b>'+sizes.reduce((n,sz)=>n+cell(color,sz),0)+'</b></td></tr>').join('')+'<tr><th>Total</th>'+sizes.map(sz=>'<th>'+colors.reduce((n,color)=>n+cell(color,sz),0)+'</th>').join('')+'<th>'+grade.reduce((n,g)=>n+q(g.qty),0)+'</th></tr>';
 const print='<button type="button" class="secondary hlgb-native-cut-print9822" onclick="hlgbPrintSplitCut9822(\''+escSafe(c.id)+'\')">Imprimir folha de pedido do corte</button>';
 
 const edit=done?'':'<button type="button" class="secondary hlgbAdjustSplitGradeBtn" '+(ambiguous?'disabled title="Corte duplicado: conferência necessária" ':'')+'onclick="hlgbOpenSplitGradeAdjust(\''+escSafe(c.id)+'\')">Ajustar grade</button>';
 return '<div data-hlgb-grade-group9711="1" style="margin-top:6px;min-width:0"><div class="toolbar">' +edit+print+'</div><details><summary>'+(done?'📐 Ver grade realmente cortada':'📐 Grade do modelo')+'</summary>'+
 (sizes.length?'<div style="overflow-x:auto;min-width:0;max-width:100%;box-sizing:border-box"><table style="width:100%;min-width:0;table-layout:auto"><thead><tr><th>Cor</th>'+sizes.map(sz=>'<th>'+escSafe(sz)+'</th>').join('')+'<th>Total</th></tr></thead><tbody>'+rows+'</tbody></table></div>':'<div class="sub">Grade não disponível para conferência.</div>')+
 '</details></div>';
}
// v95.19: somente visual; nenhum status é alterado ou removido do banco de dados.
let showCompletedModels9519=false;
function toggleCompletedModels9519(){
 showCompletedModels9519=!showCompletedModels9519;
 if(document.getElementById('cutTable')?.querySelector)renderSplitPanel();
}
function postCutMaterialsPreview9519(cutId){
 const c=arr('cuts').find(x=>sid(x?.id)===sid(cutId)&&x?.modelSplitChildV1);
 if(!c||!isFinal(c))return alert('Conclua o corte deste modelo antes de conferir os materiais.');
 const actual=Array.isArray(c.actualCutGrade)?c.actualCutGrade.filter(g=>q(g?.qty)>0).map(x=>({...x})):[];
 if(!actual.length)return alert('A grade efetivamente cortada não está disponível. Confira este corte antes de separar material.');
 const o=order(c.orderId),pid=sid(c.productId);
 if(!o)return alert('Pedido original não encontrado.');
 // Fonte exclusivamente do corte finalizado: jamais calcular pela grade planejada do pedido.
 const virtual={...o,grade:actual};
 let groups=[];
 try{if(typeof orderMaterialBreakdownByProduct==='function')groups=orderMaterialBreakdownByProduct(virtual)||[]}
 catch(e){console.warn('[HLGB 95.19] conferência de material',e);return alert('Não foi possível calcular os materiais da grade cortada. Nenhuma baixa foi feita.')}
 const rows=groups.filter(g=>sid(g.productId)===pid).flatMap(g=>Object.values(g.materials||{}));
 const materials=rows.length?'<table><thead><tr><th>Material</th><th>Unidade</th><th>Necessário</th><th>Por cor</th></tr></thead><tbody>'+
 rows.map(m=>'<tr><td>'+escSafe(m.name||'-')+'</td><td>'+escSafe(m.unit||'-')+'</td><td>'+q(m.qty).toLocaleString('pt-BR',{maximumFractionDigits:2})+'</td><td>'+Object.entries(m.byColor||{}).filter(([,qty])=>q(qty)>0).map(([color,qty])=>escSafe(color||'-')+': '+q(qty).toLocaleString('pt-BR',{maximumFractionDigits:2})).join(' · ')+'</td></tr>').join('')+'</tbody></table>':
 '<div class="sub">Este modelo não possui consumo de materiais cadastrado na ficha técnica.</div>';
 let composition='';
 try{if(typeof compositionTableForProduct==='function')composition=compositionTableForProduct(virtual,c.productId)||''}catch(e){console.warn('[HLGB 95.19] composição da grade',e)}
 const byGrade=actual.map(x=>'<tr><td>'+escSafe(x.color||'-')+'</td><td>'+escSafe(x.size||'-')+'</td><td>'+q(x.qty).toLocaleString('pt-BR')+'</td></tr>').join('');
 const body='<div class="panel" style="background:#fff8fb"><b>Pedido #'+escSafe(orderNo(o))+' · '+escSafe(c.product||product(c.productId)?.name||'Produto')+'</b><div class="sub">Prévia de conferência baseada somente na grade finalizada do corte. Nenhuma baixa de material ou estoque será feita nesta tela.</div></div>'+
 '<h3>Grade realmente cortada</h3><div style="overflow:auto"><table><thead><tr><th>Cor</th><th>Tamanho</th><th>Quantidade</th></tr></thead><tbody>'+byGrade+'</tbody></table></div>'+
 '<h3>Materiais necessários para esta grade</h3>'+materials+composition+
 '<div class="sub" style="margin-top:14px"><b>Próxima etapa:</b> confirmação e baixa individual de material por modelo. A rotina antiga de separação do pedido permanece inalterada nesta atualização.</div>'+
 '<button type="button" class="secondary" onclick="closeModal()" style="margin-top:14px">Fechar conferência</button>';
 openModal('📦 Conferir material após o corte',body,()=>closeModal());
 return {orderId:o.id,cutId:c.id,grade:actual,pieces:actual.reduce((sum,g)=>sum+q(g.qty),0),materialLines:rows.length,readOnly:true};
}
function buildSplitPanel9987(){
 const orders=arr('orders').filter(o=>hasCompleteSplit(o));
 const allChildren=orders.flatMap(o=>splitChildren(o.id)),completed=allChildren.filter(isFinal),pending=allChildren.filter(c=>!isFinal(c));
 const pendingModelCount=new Set(pending.map(c=>sid(c.orderId)+'|'+sid(c.productId))).size;
 const completedModelCount=new Set(completed.map(c=>sid(c.orderId)+'|'+sid(c.productId))).size;
 const visibleOrders=orders.filter(o=>showCompletedModels9519||splitChildren(o.id).some(c=>!isFinal(c)));
 let html='<div class="toolbar" style="justify-content:space-between;align-items:center;flex-wrap:wrap"><div><h2 style="margin:0">✂️ Cortes por modelo — pendentes</h2><div class="sub">'+pendingModelCount+' modelo(s) para cortar · '+completedModelCount+' finalizado(s) preservado(s) no histórico</div></div>'+
 (completed.length?'<button type="button" class="secondary" onclick="hlgbToggleCutCompleted9519()">'+(showCompletedModels9519?'Ocultar finalizados':'Mostrar '+completed.length+' finalizado(s)')+'</button>':'')+'</div>';
 if(!visibleOrders.length)html+='<div class="empty">Nenhum modelo aguardando corte. Use “Mostrar finalizados” para conferir o histórico.</div>';
 for(const o of visibleOrders){
  const children=splitChildren(o.id).sort((a,b)=>String(a.product||'').localeCompare(String(b.product||''),'pt-BR')).filter(c=>showCompletedModels9519||!isFinal(c));
  if(!children.length)continue;
  html+='<div class="panel" data-hlgb-cut-order-group="1" style="margin-top:10px;background:#fff8fb"><h3 style="margin:0 0 8px">Pedido #'+escSafe(orderNo(o))+' · '+escSafe(o.client||'-')+'</h3>';
   const duplicateModels=[...new Set(children.filter(c=>competingModelCuts(c).length>1).map(c=>sid(c.productId)))];
   if(duplicateModels.length){
    html+='<div role="alert" style="padding:9px;border:1px solid #d38a34;background:#fff2da;border-radius:6px;margin:7px 0">⚠️ Cortes duplicados encontrados: '+
     duplicateModels.map(pid=>escSafe(product(pid)?.name||children.find(x=>sid(x.productId)===pid)?.product||pid)).join(', ')+
     '. Ajustes e finalização desses modelos ficam protegidos até conferência. Nenhum registro foi apagado.</div>';
   }
  for(const c of children){
   const done=isFinal(c),ct=cutter(c.cutterId),ambiguous=competingModelCuts(c).length>1;
   html+='<div class="panel" data-hlgb-cut-model-id="'+escSafe(c.id)+'" style="margin:8px 0;background:#fff"><div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,220px),1fr));gap:10px;align-items:start"><div><b>'+escSafe(c.product||product(c.productId)?.name||'Produto')+'</b><div class="sub">Pedido #'+escSafe(orderNo(o))+' · '+escSafe(o.client||'-')+' · '+(done?'✅ Finalizado':'A cortar')+(ct?' · '+escSafe(ct.name):'')+'</div>'+gradeMini(c,o,ambiguous)+'</div><div>'+q(c.pieces).toLocaleString('pt-BR')+' pç</div><div class="cut-schedule-inline"><input id="hlgbSplitDate_'+escSafe(c.id)+'" type="date" value="'+escSafe(c.plannedCutDate||'')+'" '+(done?'disabled':'')+'><select id="hlgbSplitCutter_'+escSafe(c.id)+'" '+(done?'disabled':'')+'>'+cutterOptions(c.cutterId)+'</select><select id="hlgbSplitType_'+escSafe(c.id)+'" '+(done?'disabled':'')+'>'+cutTypeOptions(c.cutType||'')+'</select>'+(done?'':'<button class="secondary" onclick="hlgbSaveSplitCutSchedule(\''+escSafe(c.id)+'\')">Salvar</button>')+'</div><div class="toolbar">'+'<button type="button" class="secondary hlgb-native-cut-checklist9823" onclick="hlgbOpenSplitChecklist9823(\''+escSafe(c.id)+'\')">Checklist completo da peça</button><button type="button" class="secondary hlgb-native-cut-checklist-print9824" onclick="hlgbPrintSplitChecklist9824(\''+escSafe(c.id)+'\')">Imprimir checklist</button>'+'<button class="secondary" onclick="viewOrderDetails(\''+escSafe(o.id)+'\')">Pedido original</button>'+(typeof editCut==='function'&&!done&&!ambiguous?'<button class="secondary" onclick="editCut(\''+escSafe(c.id)+'\')">Detalhes</button>':'')+(window.openHlgbCutMaterialSheet?'<button class="secondary" onclick="openHlgbCutMaterialSheet(\''+escSafe(c.id)+'\')">⚖️ Materiais</button>':'')+(done?'<button type="button" class="primary" onclick="hlgbPostCutMaterialsPreview9519(\''+escSafe(c.id)+'\')">📦 Conferir materiais da grade cortada</button> <span class="badge ok">Finalizado</span>':'<button class="primary" onclick="hlgbFinishSplitCut(\''+escSafe(c.id)+'\')">✅ Finalizar modelo</button>')+'</div></div></div>';
  }
  html+='</div>';
 }
 return html;
}
function renderSplitPanel(){
 const root=document.getElementById('cutTable');if(!root)return;
 // One physical queue: retain the native legacy rows and insert model rows in the SAME tbody.
 // No second panel and no asynchronous replacement of the visible list.
 const previous=document.getElementById('hlgbCutSplitPanel');
 if(previous&&!root.contains(previous))previous.remove();
 let table=root.querySelector(':scope > table');
 if(!table){table=document.createElement('table');root.replaceChildren(table)}
 let panel=table.tBodies[0]||table.createTBody();
 for(const other of Array.from(table.tBodies).slice(1)){while(other.firstChild)panel.appendChild(other.firstChild);other.remove()}
 panel.id='hlgbCutSplitPanel';
 const html=buildSplitPanel9987();
 // In the commercial page, the history selector is the sole navigation. Isolated consumers retain the existing toggle.
 let historyButton=document.getElementById('hlgbSplitHistoryAccess9987');
 const hasHistory=typeof window.hlgbCutOrganization?.apply==='function';
 const completed=arr('orders').filter(hasCompleteSplit).flatMap(o=>splitChildren(o.id)).filter(isFinal).length;
 if(hasHistory||!completed)historyButton?.remove();else{if(!historyButton){historyButton=document.createElement('button');historyButton.id='hlgbSplitHistoryAccess9987';historyButton.type='button';historyButton.className='secondary';historyButton.onclick=toggleCompletedModels9519;root.insertAdjacentElement('beforebegin',historyButton)}historyButton.textContent=showCompletedModels9519?'Ocultar finalizados':'Mostrar '+completed+' finalizado(s)'}
 // Generate native model controls in a detached fragment, then commit only changed rows.
 if(panel.__hlgbModelHtml9987!==html){
  const active=document.activeElement;
  if(active?.closest?.('[data-hlgb-cut-model-id]')&&panel.contains(active)&&active.matches('input,select,textarea')){
   if(!panel.__hlgbModelFocusWait9987){panel.__hlgbModelFocusWait9987=true;panel.addEventListener('focusout',()=>{panel.__hlgbModelFocusWait9987=false;setTimeout(renderSplitPanel,0)},{once:true})}return
  }
  const staging=document.createElement('div');staging.innerHTML=html;
  const fragment=document.createDocumentFragment();
  for(const node of staging.querySelectorAll('[data-hlgb-cut-model-id],[role=alert]')){
   const tr=document.createElement('tr'),td=document.createElement('td');td.colSpan=99;
   if(node.dataset.hlgbCutModelId){tr.dataset.hlgbCutModelId=node.dataset.hlgbCutModelId;tr.dataset.hlgbModelSource9987='1';while(node.firstChild)td.appendChild(node.firstChild)}
   else{tr.dataset.hlgbCutWarning9987='1';td.appendChild(node)}
   tr.appendChild(td);fragment.appendChild(tr);
  }
  panel.querySelectorAll(':scope > [data-hlgb-model-source9987],:scope > [data-hlgb-cut-warning9987]').forEach(n=>n.remove());
  panel.appendChild(fragment);panel.__hlgbModelHtml9987=html;panel.__hlgbHiddenHtml9987=null;
 }
 hideAggregateRows();window.hlgbRenderHiddenCuts9239?.();window.hlgbCutOrganization?.apply?.();window.hlgbCutOrganization?.scheduleMaterials?.();
}
function hideAggregateRows(){
 const root=document.getElementById('cutTable');if(!root)return;
 // Current table begins with the queue position, not PED-id. Resolve exact cut identity.
 const cuts=arr('cuts'),orders=arr('orders'),index=new Map();
 for(const c of cuts){const id=sid(c?.id);if(id)index.set(id,index.has(id)?null:c)}
 const live=c=>c&&!c.deletedAt&&!c.deleted_at&&!c.deleted&&!c._deleted&&!norm(c.status).includes('cancel');
 const proven=new Set();
 for(const c of cuts){
  if(!live(c)||index.get(sid(c.id))!==c||c.modelSplitParentV1!==true||c.hiddenByModelSplitV1!==true||norm(c.status)!=='desmembrado por modelo')continue;
  const same=orders.filter(o=>sid(o?.id)===sid(c.orderId));if(same.length!==1)continue;
  const ids=modelIds(same[0]);if(ids.length<2)continue;
  const children=cuts.filter(x=>live(x)&&x.modelSplitChildV1===true&&sid(x.orderId)===sid(c.orderId)&&sid(x.modelSplitFromParentCutId)===sid(c.id));
  if(children.length===ids.length&&ids.every(pid=>children.filter(x=>sid(x.productId)===pid&&index.get(sid(x.id))===x).length===1))proven.add(sid(c.id));
 }
 root.querySelectorAll('tr').forEach(tr=>{
  const ids=new Set();
  for(const b of tr.querySelectorAll('button[onclick]')){
   const m=sid(b.getAttribute('onclick')).match(/^\s*(?:return\s+)?(?:editCut|hlgbEditCut9189|finishCut|viewCutGradeComparison|saveCutSchedule)\(\s*(['"]?)([^'")\s]+)\1\s*\)\s*;?\s*$/);if(m)ids.add(m[2]);
  }
  const hide=ids.size===1&&proven.has([...ids][0]);
  if(hide){if(tr.dataset.hlgbSplitAggregateHidden!=='1')tr.dataset.hlgbSplitAggregatePrevious=tr.style.display||'';tr.style.display='none';tr.dataset.hlgbSplitAggregateHidden='1'}
  else if(tr.dataset.hlgbSplitAggregateHidden==='1'){
   tr.style.display=tr.dataset.hlgbSplitAggregatePrevious||'';delete tr.dataset.hlgbSplitAggregateHidden;delete tr.dataset.hlgbSplitAggregatePrevious;
  }
 });
}
async function confirmSplit(orderId){
 const o=order(orderId);if(!o)return;
 const names=modelIds(o).map(pid=>product(pid)?.name||'Produto');
 if(!confirm('Separar o pedido #'+orderNo(o)+' em '+names.length+' cortes independentes?\n\n'+names.join('\n')+'\n\nCada modelo terá corte e produção próprios.'))return;
 try{await splitOrder(orderId,{automatic:false});renderSplitPanel()}catch(e){alert('Não foi possível separar o pedido.\n\n'+String(e?.message||e))}
}
function isWaitingProduction(p){
 const s=norm(p?.stage);
 // Destino definido significa etapa concluída, mesmo em registros antigos sem assignedAt.
 return !!p&&!p.productionLocationId&&!p.factionId&&!p.assignedAt&&!p.finishedAt&&
   q(p.done)===0&&(s===''||s.includes('aguardando atribuicao')||s.includes('aguardando producao'));
}
async function repairInheritedDestinations(){
 // v95.28: nunca retirar automaticamente local/facção que já foram escolhidos.
 // Os dados de atribuição existentes são preservados; divergências precisam de revisão individual.
 if(window.__HLGB_AUTH_READY!==true)return {checked:0,repaired:0};
 if(typeof hlgbRecordReady!=='undefined'&&hlgbRecordReady===false)return {checked:0,repaired:0};
 const suspect=arr('production').filter(p=>(p.productionLocationId||p.factionId)&&
   !p.assignedAt&&norm(p.stage).includes('aguardando'));
 if(suspect.length)console.warn('[HLGB corte v95.28] destinos existentes preservados para revisão:',suspect.length);
 return {checked:suspect.length,repaired:0,preserved:suspect.length};
}
function commonDestinations(rows){
 let map=null;
 for(const p of rows){
  const service=typeof hlgb916ServiceNameForProduction==='function'?hlgb916ServiceNameForProduction(p):'';
  const list=typeof hlgb916EligibleDestinations==='function'?hlgb916EligibleDestinations(service):[];
  const cur=new Map(list.map(d=>[d.type+':'+d.id,d]));
  if(map===null)map=cur;else for(const k of [...map.keys()])if(!cur.has(k))map.delete(k);
 }
 return [...(map||new Map()).values()];
}
function trackingProductionId(row){
 const b=[...(row?.querySelectorAll?.('button[onclick]')||[])].find(x=>/openCutAssignment\(/.test(String(x.getAttribute('onclick')||'')));
 const m=String(b?.getAttribute('onclick')||'').match(/openCutAssignment\(\s*['"]?(\d+)/);return m?m[1]:'';
}
function decorateTrackingSelection(){
 const panel=document.getElementById('cutTracking9173');if(!panel)return false;
 let tools=document.getElementById('hlgbCutGroupTools9412');
 if(!tools){
  tools=document.createElement('div');tools.id='hlgbCutGroupTools9412';tools.className='toolbar';tools.style.margin='10px 0';
  tools.innerHTML='<button type="button" class="secondary" id="hlgbCutSelectAll9412">✓ Selecionar todos aguardando</button><button type="button" class="primary" id="hlgbCutAssignSelected9412">🏭 Atribuir selecionados em grupo</button><button type="button" class="secondary" id="hlgbCutClearSelected9412">Limpar seleção</button><span class="sub" id="hlgbCutSelectedCount9412"></span>';
  const rows=panel.querySelector('#cutTrackRows9173');if(rows)panel.insertBefore(tools,rows);else panel.appendChild(tools);
  tools.querySelector('#hlgbCutSelectAll9412').onclick=()=>{panel.querySelectorAll('.hlgb-cut-select9412:not(:disabled)').forEach(cb=>{if(cb.closest('.cut-track9173')?.offsetParent!==null){cb.checked=true;selected.add(sid(cb.value))}});updateTrackingSelectionCount()};
  tools.querySelector('#hlgbCutClearSelected9412').onclick=()=>{selected.clear();panel.querySelectorAll('.hlgb-cut-select9412').forEach(cb=>cb.checked=false);updateTrackingSelectionCount()};
  tools.querySelector('#hlgbCutAssignSelected9412').onclick=openGroupAssignment;
 }
 panel.querySelectorAll('.cut-track9173').forEach(row=>{
  const pid=trackingProductionId(row);if(!pid)return;
  let cb=row.querySelector('.hlgb-cut-select9412');
  if(!cb){cb=document.createElement('input');cb.type='checkbox';cb.className='hlgb-cut-select9412';cb.value=pid;cb.title='Selecionar este modelo para atribuição em grupo';row.insertBefore(cb,row.firstChild);cb.onchange=()=>{if(cb.checked)selected.add(sid(pid));else selected.delete(sid(pid));updateTrackingSelectionCount()}}
  cb.checked=selected.has(sid(pid));
 });
 for(const id of [...selected])if(!arr('production').some(p=>sid(p.id)===id&&isWaitingProduction(p)))selected.delete(id);
 updateTrackingSelectionCount();return true;
}
function updateTrackingSelectionCount(){const e=document.getElementById('hlgbCutSelectedCount9412');if(e)e.textContent=selected.size?selected.size+' modelo(s) selecionado(s)':''}
function todayIso(){return new Date().toISOString().slice(0,10)}
function groupDestinationChanged(){
 const raw=document.getElementById('hlgbGroupDest9412')?.value||'',show=raw.startsWith('F:');
 const w=document.getElementById('hlgbGroupRateWrap9412');if(w)w.style.display=show?'':'none';
}
async function openGroupAssignment(){
 const rows=[...selected].map(id=>arr('production').find(p=>sid(p.id)===sid(id))).filter(p=>p&&isWaitingProduction(p));
 if(!rows.length)return alert('Selecione pelo menos um modelo que esteja aguardando atribuição.');
 const dests=commonDestinations(rows);if(!dests.length)return alert('Os modelos selecionados não possuem um mesmo local/facção compatível. Atribua separadamente ou ajuste os tipos de serviço.');
 const opts=dests.map(d=>'<option value="'+escSafe(d.type+':'+d.id)+'">'+(d.type==='F'?'Facção':'Local')+' — '+escSafe(d.name||'Destino')+'</option>').join('');
 openModal('Atribuir '+rows.length+' modelo(s) em grupo','<div class="sub">Somente os modelos marcados serão enviados. O pedido continua apenas como referência.</div><div style="margin:10px 0">'+rows.map(p=>'<span class="badge" style="margin:3px">'+escSafe(product(p.productId)?.name||p.product||'Produto')+' · '+q(p.planned)+' pç</span>').join('')+'</div><div class="grid"><div class="field"><label>Local / facção comum</label><select id="hlgbGroupDest9412"><option value="">Selecione</option>'+opts+'</select></div><div class="field"><label>Semana</label><input id="hlgbGroupWeek9412" type="date" value="'+todayIso()+'"></div><div class="field"><label>Previsão</label><input id="hlgbGroupDue9412" type="date" value="'+todayIso()+'"></div><div class="field" id="hlgbGroupRateWrap9412" style="display:none"><label>Valor da facção por peça</label><input id="hlgbGroupRate9412" type="number" min="0" step=".01"><div class="sub">Use o mesmo valor somente se servir para todos os modelos selecionados; caso contrário atribua a facção separadamente.</div></div></div><button type="button" class="primary modalSave">Confirmar atribuição dos selecionados</button>',async()=>{
  const raw=document.getElementById('hlgbGroupDest9412')?.value||'',dest=dests.find(d=>d.type+':'+d.id===raw);if(!dest)return alert('Selecione o destino.');
  const rate=q(document.getElementById('hlgbGroupRate9412')?.value);if(dest.type==='F'&&rate<=0)return alert('Informe o valor por peça da facção.');
  const week=document.getElementById('hlgbGroupWeek9412')?.value||todayIso(),due=document.getElementById('hlgbGroupDue9412')?.value||todayIso(),btn=document.querySelector('#modal .modalSave');if(btn){btn.disabled=true;btn.textContent='Salvando modelos…'}
  try{
   for(const p0 of rows){
    const latest=arr('production').find(p=>sid(p.id)===sid(p0.id));if(!latest||!isWaitingProduction(latest))continue;
    const next={...clone(latest),stage:'Em produção',assignedAt:todayIso(),assignedWeekStart:week,factionDueDate:due,updatedAt:new Date().toISOString()};
    if(dest.type==='F'){next.factionId=dest.id;next.productionLocationId=dest.locationId||null}else{next.factionId=null;next.productionLocationId=dest.id}
    const saved=await saveRecord('production',next);upsert('production',saved);
    if(dest.type==='F'&&typeof syncProductionToFaction==='function'){
      syncProductionToFaction(saved);const fr=arr('factions').find(x=>sid(x.productionId)===sid(saved.id));if(fr){fr.price=rate;fr.sent=q(saved.planned);fr.description=product(saved.productId)?.name||saved.product||'';try{const fs=await saveRecord('factions',fr);upsert('factions',fs)}catch(e){console.warn('[HLGB corte '+V+'] comprovante facção',e)}}
    }else{try{removeProductionFactionLink?.(saved)}catch(e){}}
   }
   selected.clear();try{localSaveOnly?.()}catch(e){};closeModal();try{renderCutAssignmentQueue?.();renderCutTracking9173?.();renderProduction?.();renderProjection?.()}catch(e){};setTimeout(decorateTrackingSelection,40);return true;
  }catch(e){if(btn){btn.disabled=false;btn.textContent='Confirmar atribuição dos selecionados'}alert('Não foi possível confirmar toda a atribuição.\n\n'+String(e?.message||e));return false}
 });
 setTimeout(()=>{const d=document.getElementById('hlgbGroupDest9412');if(d)d.onchange=groupDestinationChanged},20);
}
function installTrackingHook(){
 const f=window.renderCutTracking9173;
 if(typeof f==='function'&&!f.__hlgbModelIndependent9412){const w=function(){const r=f.apply(this,arguments);setTimeout(decorateTrackingSelection,0);return r};w.__hlgbModelIndependent9412=true;w.__original=f;window.renderCutTracking9173=w}
 const filter=window.filterCutTracking9173;
 if(typeof filter==='function'&&!filter.__hlgbModelIndependent9412){const w=function(){const r=filter.apply(this,arguments);setTimeout(decorateTrackingSelection,0);return r};w.__hlgbModelIndependent9412=true;w.__original=filter;window.filterCutTracking9173=w}
}
// Native action is always rendered outside the collapsed grade. Existing
// Corte access permits printing the same sheet formerly available in details.
function printSplitCut9822(id){
 if(window.__HLGB_AUTH_READY!==true||typeof canOpenPage!=='function'||canOpenPage('corte')!==true){alert('Acesso ao Corte não confirmado.');return false}
 const live=x=>x&&!x.deletedAt&&!x.deleted_at&&x.deleted!==true&&!x._deleted&&!norm(x.status).includes('cancel');
 const rows=arr('cuts').filter(x=>live(x)&&sid(x.id)===sid(id));
 const c=rows[0];if(rows.length!==1||!c.modelSplitChildV1||!c.productId||competingModelCuts(c).length>1){alert('Confira a identidade do corte antes de imprimir.');return false}
 const orders=arr('orders').filter(x=>live(x)&&sid(x.id)===sid(c.orderId));
 if(orders.length!==1){alert('Pedido original não localizado com segurança.');return false}
 try{
  const api=window.hlgbCutterSheetV9523;
  if(typeof api?.printSheet==='function')return api.printSheet(orders[0],c);
  if(typeof window.printCuttingSheet==='function')return window.printCuttingSheet(c.orderId,c.id);
 }catch(e){alert('Não foi possível abrir a folha: '+sid(e?.message||e));return false}
 alert('Rotina de impressão ainda indisponível. Atualize a página.');return false
}
window.hlgbPrintSplitCut9822=printSplitCut9822;
window.hlgbPrintSplitChecklist9824=id=>{const fn=window.hlgbCutOrganization?.printCutChecklist9824;if(typeof fn!=='function'){alert('Atualize a página para imprimir o checklist.');return false}return fn(id)};
window.hlgbOpenSplitChecklist9823=id=>{const fn=window.hlgbCutOrganization?.openFullCutChecklist9820;if(typeof fn!=='function'){alert('Rotina do checklist ainda indisponível. Atualize a página.');return false}return fn(id)};
window.hlgbToggleCutCompleted9519=toggleCompletedModels9519;
window.hlgbPostCutMaterialsPreview9519=postCutMaterialsPreview9519;
window.hlgbSplitOrderCuts=confirmSplit;
window.hlgbSaveSplitCutSchedule=async id=>{try{await saveSchedule(id)}catch(e){alert(String(e?.message||e))}};
window.hlgbFinishSplitCut=finishChild;
window.hlgbRepairInheritedProductionDestinations9412=repairInheritedDestinations;
window.hlgbOpenCutGroupAssignment9412=openGroupAssignment;
window.hlgbCutModelSplit={version:V,splitOrder,splitChildren,hasCompleteSplit,modelGrade,modelPieces,competingModelCuts,hideAggregateRows,renderSplitPanel,buildSplitPanel9987,postCutMaterialsPreview9519,toggleCompletedModels9519,autoSplitPendingOrders,repairInheritedDestinations,decorateTrackingSelection};
const oldRender=window.renderCuts;
if(typeof oldRender==='function'&&!oldRender.__hlgbSplitV2){
 const w=function(){const r=oldRender.apply(this,arguments);renderSplitPanel();decorateTrackingSelection();setTimeout(autoSplitPendingOrders,0);return r};w.__hlgbSplitV1=true;w.__hlgbSplitV2=true;w.__original=oldRender;window.renderCuts=w;
}
function boot(){
 try{installTrackingHook();if(document.getElementById('corte')?.classList?.contains('active'))renderSplitPanel();decorateTrackingSelection()}catch(e){console.warn('[HLGB corte '+V+'] boot',e)}
 setTimeout(()=>autoSplitPendingOrders(),500);
 setTimeout(()=>repairInheritedDestinations(),1300);
}
try{if(typeof hlgbAfterLogin==='function')hlgbAfterLogin(()=>setTimeout(boot,900),0)}catch(e){}
setTimeout(()=>{if(window.__HLGB_AUTH_READY===true)boot()},1800);
window.addEventListener('pageshow',()=>setTimeout(()=>{installTrackingHook();decorateTrackingSelection()},100));
window.HLGB_CUT_MODEL_SPLIT_GUARD=V;
console.info('[HLGB] v'+V+' modelo independente: corte automático, atribuição separada/em grupo e reparo de destino herdado');
})();