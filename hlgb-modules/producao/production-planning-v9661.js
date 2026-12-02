'use strict';
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory(require('./joint-cut-discovery-v9629.js'),require('./fabric-remnant-policy-v9630.js'));else root.HLGBProductionPlanning9661=factory(root.HLGBJointCutDiscovery9629,root.HLGBFabricRemnant9630)})(typeof globalThis==='object'?globalThis:this,function planningFactory(joint,remnant){
 const id=x=>typeof x==='string'||Number.isSafeInteger(x)?String(x).trim():'',live=x=>x&&!x.deletedAt&&!x.deleted_at&&x.deleted!==true&&!x._deleted;
 const norm=x=>id(x).normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const pair=(o,p)=>JSON.stringify([id(o),id(p)]);
 const eligibleStatus=o=> !/finalizad|cancelad|entregue|mercadoria pronta|nota emitida/.test(norm(o.status))&&!o.invoiceReady&&!o.noteReady&&!o.workflowSourceOrderId&&!norm(o.cutStatus).includes('finalizado')&&(/separacao|aguardando material|aguardando corte|pedido criado|pedido para corte|^corte$|^planejado$|^aberto$/.test(norm(o.status))||/^pedido em producao$|^em producao$/.test(norm(o.status)));
 function discover(db,authority,allowed){
  if(allowed!==true)return {state:'forbidden',groups:[]};
  if(!db||!Array.isArray(db.orders)||typeof joint?.discover!=='function')return {state:'unavailable',groups:[]};
  try{
   const orders=db.orders.filter(o=>live(o)&&eligibleStatus(o)),unique=new Map();
   for(const o of db.orders.filter(live)){const k=id(o.id);unique.set(k,(unique.get(k)||0)+1)}
   const safeOrders=orders.filter(o=>unique.get(id(o.id))===1);
   const x=joint.discover({...db,orders:safeOrders},authority);
   if(x.state!=='discovery-only')return x;
   const ordersById=new Map(safeOrders.map(o=>[id(o.id),o]));
   // A single pass over each material group preserves the previous first-seen order.
   const groups=x.groups.map(g=>{const models=new Map();for(const l of g.lines){const k=pair(l.orderId,l.productId),o=ordersById.get(l.orderId);let m=models.get(k);
    if(!m){m={key:k,orderId:l.orderId,orderNumber:id(o?.orderNumber||o?.id),productId:l.productId,productName:l.productName,pieces:0,grade:[]};models.set(k,m)}
    m.pieces+=l.ordered;m.grade.push({color:l.color,size:l.size,qty:l.ordered});
   }return {...g,models:[...models.values()]}});
   return {...x,groups,verifiedAvailable:null,canWrite:false};
  }catch(_){return {state:'unavailable',groups:[],reason:'Conferir fontes e baixas.'}}
 }
 // Material discovery is independent of execution eligibility. Read-only ordered demand, never a balance.
 function orderMaterialCompatibility(db,d,allowed){
  const empty=state=>({state,models:[],groups:[],review:0,canWrite:false});
  if(allowed!==true)return empty('forbidden');
  if(!['orders','products','materials'].every(k=>Array.isArray(db?.[k])))return empty('unavailable');
  const index=rows=>{const m=new Map();for(const x of rows.filter(live)){const k=id(x.id);if(k)m.set(k,m.has(k)?null:x)}return m};
  const orders=index(db.orders),products=index(db.products),materials=index(db.materials),models=[],groups=new Map();
  const safe=new Set((d?.state==='discovery-only'?d.groups:[]).flatMap(g=>g.models.map(m=>m.key)));
  const cutByPair=new Map();
  for(const c of (Array.isArray(db.cuts)?db.cuts:[]).filter(live)){if(!id(c.orderId)||!id(c.productId)||c.hiddenByModelSplitV1||c.modelSplitParentV1)continue;const k=pair(c.orderId,c.productId),rows=cutByPair.get(k)||[];rows.push(c);cutByPair.set(k,rows)}

  let review=0;
  for(const [oid,o] of orders){
   if(!o){review++;continue}
   if(/^(?:pedido )?finalizad[oa]$|cancelad|entregue|mercadoria pronta|nota emitida/.test(norm(o.status))||o.invoiceReady||o.noteReady||o.workflowSourceOrderId)continue;
   if(!Array.isArray(o.grade)||!o.grade.length){review++;continue}
   const byModel=new Map(),gradeKeys=new Map();
   for(const x of o.grade){
    const pid=id(x?.productId);if(!pid){review++;continue}
    const p=products.get(pid),m=byModel.get(pid)||{key:pair(oid,pid),orderId:oid,orderNumber:id(o.orderNumber||oid),productId:pid,productName:id(p?.name)||pid,status:id(o.status)||'Não informado',pieces:0,grade:[],materialIds:[],review:!p};
    const qty=typeof x.qty==='number'||typeof x.qty==='string'&&/^\d+$/.test(x.qty)?Number(x.qty):NaN;
    if(!Number.isSafeInteger(qty)||qty<0||!id(x.color)||!id(x.size)){m.review=true}
    else if(qty>0){const key=JSON.stringify([id(x.color),id(x.size)]),seen=gradeKeys.get(pid)||new Set();if(seen.has(key))m.review=true;seen.add(key);gradeKeys.set(pid,seen);m.grade.push({color:id(x.color),size:id(x.size),qty});m.pieces+=qty}
    byModel.set(pid,m);
   }
   for(const m of byModel.values()){
    if(!m.pieces&&!m.review)continue;
    const p=products.get(m.productId);
    m.materialIds=[...new Set((Array.isArray(p?.materials)?p.materials:[]).filter(b=>{const mat=materials.get(id(b?.materialId));return mat&&['tecido','malha','renda','tule'].includes(norm(mat.cat||b.cat))}).map(b=>id(b.materialId)))];
    const observedCuts=cutByPair.get(m.key)||[];
    m.cutStatus=observedCuts.length===1?id(observedCuts[0].status)||'Não informado':observedCuts.length>1?'Múltiplos registros — conferir':'Sem corte individual identificado';
    m.planningEligible=!m.review&&safe.has(m.key);if(!m.materialIds.length||m.review)review++;
    models.push(m);
    for(const mid of m.materialIds){const g=groups.get(mid)||{materialId:mid,materialName:id(materials.get(mid).name)||mid,models:[]};g.models.push(m);groups.set(mid,g)}
   }
  }
  const sort=(a,b)=>a.productName.localeCompare(b.productName,'pt-BR')||a.orderNumber.localeCompare(b.orderNumber,'pt-BR',{numeric:true});
  models.sort(sort);for(const g of groups.values())g.models.sort(sort);
  return {state:'local-compatibility',models,groups:[...groups.values()].sort((a,b)=>a.materialName.localeCompare(b.materialName,'pt-BR')),review,canWrite:false};
 }
 // Arithmetic alternatives only. At most eight spreads, no excess and no geometry proof.
 function multiSpreadPlans(rows,maxLayers){
  if(!rows.length||rows.length>2000)return [];
  const largest=Math.max(...rows.map(r=>r.qty)),smallest=Math.min(...rows.map(r=>r.qty));
  const cap=Math.min(maxLayers??10000,largest);
  if(cap<2)return [];
  const heights=[...new Set([Math.min(cap,smallest),Math.max(1,Math.floor(cap/2)),cap])].filter(h=>h>1);
  const plans=[],seen=new Set();
  for(const first of heights){
   let remaining=rows.map(r=>r.qty),layers=first;const spreads=[];
   for(let step=0;step<8&&remaining.some(q=>q>0);step++){
    if(step===7)layers=1; // explicit final remainder spread, never overcuts
    const entries=[];
    for(let i=0;i<rows.length;i++){const perLayer=Math.floor(remaining[i]/layers);if(!perLayer)continue;const planned=perLayer*layers;remaining[i]-=planned;entries.push({...rows[i],perLayer,planned})}
    if(entries.length)spreads.push({layers,rows:entries,pieces:entries.reduce((n,r)=>n+r.planned,0),piecesPerLayer:entries.reduce((n,r)=>n+r.perLayer,0),modelCount:new Set(entries.map(r=>r.key)).size});
    layers=Math.min(cap,Math.max(...remaining));
   }
   if(spreads.length<2||remaining.some(q=>q!==0))continue;
   const signature=JSON.stringify(spreads.map(s=>[s.layers,s.rows.map(r=>[r.key,r.size,r.perLayer])]));
   if(seen.has(signature))continue;seen.add(signature);
   plans.push({spreads,total:spreads.reduce((n,s)=>n+s.pieces,0),combinedPieces:spreads.filter(s=>s.modelCount>=2).reduce((n,s)=>n+s.pieces,0),peakPiecesPerLayer:Math.max(...spreads.map(s=>s.piecesPerLayer)),remaining:0,geometryVerified:false,canWrite:false});
  }
  // Rank by arithmetic coverage in combined spreads, then grade size and spread count.
  // This is not a prediction of length, marker efficiency or actual cost.
  return plans.sort((a,b)=>b.combinedPieces-a.combinedPieces||a.peakPiecesPerLayer-b.peakPiecesPerLayer||a.spreads.length-b.spreads.length);
 }
 // Exact arithmetic proposal per order colour; never represents a physical marker.
 function gradeSuggestions(group,maxLayers=null){
  if(!group||!Array.isArray(group.models)||group.models.length>1000||maxLayers!==null&&(!Number.isSafeInteger(maxLayers)||maxLayers<1||maxLayers>10000))return [];
  const colors=new Map(),seen=new Set();
  for(const m of group.models){
   if(!m.key||seen.has(m.key)||!Array.isArray(m.grade))return [];seen.add(m.key);
   for(const x of m.grade){if(!id(x.color)||!id(x.size)||!Number.isSafeInteger(x.qty)||x.qty<=0||x.qty>10000000)return [];
    const rows=colors.get(x.color)||new Map(),k=JSON.stringify([m.key,x.size]);if(rows.has(k))return [];
    rows.set(k,{key:m.key,orderNumber:m.orderNumber,productId:m.productId,productName:m.productName,size:x.size,qty:x.qty});colors.set(x.color,rows)
   }
  }
  const gcd=(a,b)=>{while(b){const r=a%b;a=b;b=r}return a};
  return [...colors].map(([color,map])=>{const rows=[...map.values()],factor=rows.reduce((a,x)=>gcd(a,x.qty),0),upper=maxLayers===null?factor:Math.min(maxLayers,factor);
   let layers=upper;while(layers>1&&factor%layers!==0)layers--;
   const total=rows.reduce((a,x)=>a+x.qty,0);if(!Number.isSafeInteger(total))return null;
   const modelCount=new Set(rows.map(x=>x.key)).size,base=rows.map(x=>({...x,perLayer:x.qty/layers,planned:x.qty,remainder:0}));
   const alternative=maxLayers!==null&&maxLayers>layers?{layers:maxLayers,rows:rows.map(x=>({...x,perLayer:Math.floor(x.qty/maxLayers),planned:Math.floor(x.qty/maxLayers)*maxLayers,remainder:x.qty%maxLayers}))}:null;
   return {color,layers,commonFactor:factor,total,modelCount,base,alternative:alternative&&alternative.rows.some(x=>x.perLayer>0)?alternative:null,multiSpreads:factor===1||maxLayers!==null&&factor%maxLayers!==0?multiSpreadPlans(rows,maxLayers):[],geometryVerified:false,canWrite:false}
  }).filter(Boolean).sort((a,b)=>b.modelCount-a.modelCount||b.total-a.total||a.color.localeCompare(b.color,'pt-BR'));
 }
 // Compare requested grade with a chosen number of layers. No order or cut mutation.
 function gradeAdjustmentPreview(group,targetLayers,allowed){
  const empty=state=>({state,colors:[],sameRatios:[],canWrite:false,geometryVerified:false});
  if(allowed!==true)return empty('forbidden');
  if(!id(group?.materialId)||!Array.isArray(group.models)||group.models.length<2||group.models.length>1000||
     targetLayers!==null&&(!Number.isSafeInteger(targetLayers)||targetLayers<1||targetLayers>10000))return empty('unavailable');
  if(group.models.some(m=>!Number.isSafeInteger(m?.pieces)||m.pieces<=0||!Array.isArray(m.grade)||m.grade.length>2000||
      m.grade.reduce((n,r)=>n+(Number.isSafeInteger(r?.qty)?r.qty:NaN),0)!==m.pieces))return empty('unavailable');
  const plans=gradeSuggestions(group,targetLayers);
  if(!plans.length)return empty('unavailable');
  const gcd=(a,b)=>{while(b){const t=a%b;a=b;b=t}return a};
  const ratios=new Map(),colors=[];
  for(const p of plans){
   const byModel=new Map();
   for(const row of p.base){const list=byModel.get(row.key)||[];list.push(row);byModel.set(row.key,list)}
   const models=[];
   for(const [key,rows] of byModel){
    const sorted=rows.slice().sort((a,b)=>a.size.localeCompare(b.size,'pt-BR',{numeric:true})||(a.size<b.size?-1:a.size>b.size?1:0));
    const factor=sorted.reduce((n,r)=>gcd(n,r.qty),0),ratio=sorted.map(r=>({size:r.size,perBlock:r.qty/factor}));
    const sig=JSON.stringify(ratio),bucket=ratios.get(sig)||{ratio,entries:[]};
    const first=rows[0];bucket.entries.push({key,productId:first.productId,productName:first.productName,orderNumber:first.orderNumber,color:p.color,blocks:factor});ratios.set(sig,bucket);
    const changes=targetLayers===null?[]:sorted.map(r=>{
     const lower=Math.floor(r.qty/targetLayers)*targetLayers,upper=Math.ceil(r.qty/targetLayers)*targetLayers;
     return {size:r.size,ordered:r.qty,lower,upper,missing:r.qty-lower,extra:upper-r.qty,needsAdjustment:lower!==r.qty};
    });
    models.push({key,productId:first.productId,productName:first.productName,orderNumber:first.orderNumber,pieces:rows.reduce((n,r)=>n+r.qty,0),ratio,blocks:factor,changes,requiresAdjustment:changes.some(r=>r.needsAdjustment),missing:changes.reduce((n,r)=>n+r.missing,0),extra:changes.reduce((n,r)=>n+r.extra,0)});
   }
   colors.push({color:p.color,exactLayers:p.layers,commonFactor:p.commonFactor,total:p.total,models,requiresAdjustment:models.some(m=>m.requiresAdjustment),complementary:models.reduce((n,m)=>n+m.missing,0),extra:models.reduce((n,m)=>n+m.extra,0)});
  }
  const sameRatios=[...ratios.values()].filter(r=>new Set(r.entries.map(e=>e.key)).size>=2).map(r=>({...r,crossColor:new Set(r.entries.map(e=>e.color)).size>1}));
  return {...empty('local-preview'),targetLayers,colors,sameRatios};
 }
 // Equal proportional grades by exact colour and size labels. Only arithmetic, not a marker.
 function gradeMatches9726(group,allowed){
  const empty=state=>({state,matches:[],geometryVerified:false,canWrite:false});
  if(allowed!==true)return empty('forbidden');
  if(!id(group?.materialId)||!Array.isArray(group.models)||group.models.length>1000)return empty('unavailable');
  const seen=new Set(),buckets=new Map(),gcd=(a,b)=>{while(b){const r=a%b;a=b;b=r}return a};
  for(const m of group.models){
   if(!m?.key||m.key!==pair(m.orderId,m.productId)||seen.has(m.key)||!Array.isArray(m.grade)||!m.grade.length||m.grade.length>2000||!Number.isSafeInteger(m.pieces)||m.pieces<=0)return empty('unavailable');
   seen.add(m.key);const colors=new Map();let total=0;
   for(const row of m.grade){
    if(!id(row.color)||!id(row.size)||!Number.isSafeInteger(row.qty)||row.qty<=0||row.qty>10000000)return empty('unavailable');
    const bySize=colors.get(row.color)||new Map();if(bySize.has(row.size))return empty('unavailable');bySize.set(row.size,row.qty);colors.set(row.color,bySize);total+=row.qty;
   }
   if(!Number.isSafeInteger(total)||total!==m.pieces)return empty('unavailable');
   for(const [color,sizes] of colors){
    const rows=[...sizes].sort(([a],[b])=>a.localeCompare(b,'pt-BR')|| (a<b?-1:a>b?1:0)),factor=rows.reduce((a,[,q])=>gcd(a,q),0);
    const ratio=rows.map(([size,q])=>({size,perBlock:q/factor})),key=JSON.stringify([color,ratio]),bucket=buckets.get(key)||{color,ratio,models:[]};
    bucket.models.push({key:m.key,orderNumber:m.orderNumber,productName:m.productName,productId:m.productId,blocks:factor,colorPieces:rows.reduce((n,[,q])=>n+q,0)});buckets.set(key,bucket);
   }
  }
  const matches=[...buckets.values()].filter(x=>x.models.length>=2).map(x=>{
   const colorPieces=x.models.reduce((n,m)=>n+m.colorPieces,0),commonFactor=x.models.reduce((a,m)=>gcd(a,m.blocks),0);
   return {...x,colorPieces,commonFactor,distinctProducts:new Set(x.models.map(m=>m.productId)).size};
  });
  if(matches.some(x=>!Number.isSafeInteger(x.colorPieces)))return empty('unavailable');
  matches.sort((a,b)=>b.distinctProducts-a.distinctProducts||b.models.length-a.models.length||b.commonFactor-a.commonFactor||b.colorPieces-a.colorPieces||a.color.localeCompare(b.color,'pt-BR'));
  return {...empty('local-observation'),matches};
 }
 // Unique demand across materials; per-group counts are not additive.
 function workspaceOverview9714(discovery,allowed){
  const empty=state=>({state,groups:[],materials:0,pairs:null,products:null,orders:null,pieces:null,ambiguous:0,canWrite:false,geometryVerified:false});
  if(allowed!==true)return empty('forbidden');
  if(discovery?.state!=='discovery-only'||!Array.isArray(discovery.groups))return empty('unavailable');
  const pairs=new Map(),ambiguous=new Set(),materialIds=new Set(),groups=[];
  for(const g of discovery.groups){
   if(!id(g.materialId)||materialIds.has(id(g.materialId))||!Array.isArray(g.models))return empty('unavailable');
   materialIds.add(id(g.materialId));const colors=new Map(),orders=new Set(),products=new Set(),keys=new Set();let pieces=0;
   for(const m of g.models){
    const key=m?.key;
    if(!key||keys.has(key)||!id(m.orderId)||!id(m.productId)||!Number.isSafeInteger(m.pieces)||m.pieces<=0||!Array.isArray(m.grade)||!m.grade.length||m.grade.some(r=>!id(r.color)||!id(r.size)||!Number.isSafeInteger(r.qty)||r.qty<=0)||m.grade.reduce((n,r)=>n+r.qty,0)!==m.pieces)return empty('unavailable');
    keys.add(key);orders.add(m.orderId);products.add(m.productId);pieces+=m.pieces;
    const signature=modelSignature(m),prior=pairs.get(key);
    if(prior&&prior.signature!==signature)ambiguous.add(key);else if(!prior)pairs.set(key,{m,signature});
    for(const color of new Set(m.grade.map(r=>r.color))){if(!colors.has(color))colors.set(color,new Set());colors.get(color).add(key)}
   }
   if(!Number.isSafeInteger(pieces))return empty('unavailable');
   groups.push({materialId:id(g.materialId),pairs:keys.size,products:products.size,orders:orders.size,pieces,sharedColors:[...colors].filter(([,v])=>v.size>=2).map(([k])=>k).sort((a,b)=>a.localeCompare(b,'pt-BR'))});
  }
  const valid=[...pairs].filter(([k])=>!ambiguous.has(k)).map(([,v])=>v.m),pieces=valid.reduce((n,m)=>n+m.pieces,0);
  if(!Number.isSafeInteger(pieces))return empty('unavailable');
  return {...empty(ambiguous.size?'partial':'local-observation'),groups,materials:groups.length,pairs:valid.length,products:new Set(valid.map(m=>m.productId)).size,orders:new Set(valid.map(m=>m.orderId)).size,pieces,ambiguous:ambiguous.size};
 }
 function catalogGroups(db,allowed){
  if(allowed!==true||!Array.isArray(db?.products)||!Array.isArray(db?.materials))return [];
  const index=rows=>{const m=new Map();for(const x of rows.filter(live)){const k=id(x.id);if(k)m.set(k,m.has(k)?null:x)}return m},materials=index(db.materials),products=index(db.products),valid=fabrics(db.materials),groups=new Map();
  for(const [pid,p] of products){if(!p||p.active===false||!Array.isArray(p.materials))continue;for(const mid of new Set(p.materials.map(x=>id(x.materialId)).filter(x=>valid.has(x)))){const mat=materials.get(mid),g=groups.get(mid)||{materialId:mid,materialName:id(mat.name),products:[]};g.products.push({productId:pid,productName:id(p.name)||pid});groups.set(mid,g)}}
  return [...groups.values()].filter(g=>g.products.length>=2).sort((a,b)=>b.products.length-a.products.length||a.materialName.localeCompare(b.materialName,'pt-BR'));
 }
 function combine(group,keys){
  if(!group||!Array.isArray(group.models)||!Array.isArray(keys))throw Error('selection-invalid');
  const wanted=new Set(keys),available=new Set(group.models.map(m=>m.key));
  if(wanted.size!==keys.length||keys.some(k=>!available.has(k)))throw Error('selection-invalid');
  const models=group.models.filter(m=>wanted.has(m.key)),grades=new Map();
  for(const m of models)for(const g of m.grade){const k=JSON.stringify([g.color,g.size]),v=grades.get(k)||{color:g.color,size:g.size,qty:0};v.qty+=g.qty;grades.set(k,v)}
  return {materialId:group.materialId,models,orderedPieces:models.reduce((n,m)=>n+m.pieces,0),combinedGrade:[...grades.values()].sort((a,b)=>a.color.localeCompare(b.color)||a.size.localeCompare(b.size)),isCombined:models.length>=2,verifiedAvailable:null,optimizedNeed:null,savings:null,canWrite:false};
 }
 function fabrics(materials){const map=new Map();for(const m of (Array.isArray(materials)?materials:[]).filter(live)){const k=id(m.id);if(k)map.set(k,map.has(k)?null:m)}return new Set([...map].filter(([k,m])=>m&&['tecido','malha','renda','tule'].includes(norm(m.cat))).map(([k])=>k))}
 function candidates(products,sourceId,query='',offset=0,catalog){
  if(!Array.isArray(products)||!Number.isSafeInteger(offset)||offset<0)return {state:'unavailable',rows:[],total:0};
  const map=new Map();for(const p of products.filter(live)){const k=id(p.id);if(k)map.set(k,map.has(k)?null:p)}
  const s=map.get(id(sourceId));if(!s)return {state:'source-review',rows:[],total:0};
  const indexBOM=p=>{const m=new Map();for(const b of Array.isArray(p.materials)?p.materials:[]){const k=id(b.materialId),v=m.get(k);m.set(k,v?{count:v.count+1,name:v.name}:{count:1,name:id(b.name)})}return m};
  const sourceBOM=indexBOM(s),valid=fabrics(catalog),term=norm(query);
  const materials=[...sourceBOM].filter(([m,b])=>m&&b.count===1&&valid.has(m)).map(([m])=>m);
  const rows=[];for(const [k,p] of map){if(!p||k===id(sourceId)||p.active===false||!norm([id(p.name),id(p.code),id(p.sku),k].join(' ')).includes(term))continue;const bom=indexBOM(p);for(const m of materials)if(bom.get(m)?.count===1)rows.push({productId:k,productName:id(p.name),materialId:m,materialName:sourceBOM.get(m).name||m})}
  rows.sort((a,b)=>a.productName.localeCompare(b.productName)||a.productId.localeCompare(b.productId)||a.materialId.localeCompare(b.materialId));
  return {state:'local-observation',rows:rows.slice(offset,offset+30),total:rows.length,policyState:remnant.state(s),canWrite:false};
 }
 function weights(cuts,productId){
  if(!Array.isArray(cuts))return [];
  const rows=cuts.filter(x=>live(x)&&id(x.productId)===id(productId)&&cutProductIds9757(x).length<=1&&!x.modelSplitParentV1&&!x.hiddenByModelSplitV1&&x.cutWeightV9579),counts=new Map();for(const x of rows)counts.set(id(x.id),(counts.get(id(x.id))||0)+1);
  return rows.filter(x=>id(x.id)&&counts.get(id(x.id))===1).map(x=>({cutId:id(x.id),orderId:id(x.orderId),...remnant.inspectWeight(x.cutWeightV9579)}));
 }

 // Shared physical records are not individual material-consumption samples.
 function cutProductIds9757(c){
  return [...new Set([id(c?.productId),...['actualCutGrade','cutGrade','originalGrade'].flatMap(k=>(Array.isArray(c?.[k])?c[k]:[]).map(g=>id(g?.productId||g?.product_id)))].filter(Boolean))];
 }
 // Recognize the existing collective measurement format on its single anchor.
 // Never infer a pair from dates/materials and never allocate weight to members.
 function jointWeightHistory9968(db,cuts,products,orders,people){
  const result={rows:[],pending:[],review:0},anchors=db.cuts.filter(c=>live(c)&&c.jointWeight9936),claims=new Map();
  for(const c of anchors){const w=c.jointWeight9936;if(Array.isArray(w.members))for(const m of w.members){const k=id(m?.cutId);if(k)claims.set(k,(claims.get(k)||0)+1)}}
  const final=c=>['finalizado','cortado','concluido'].includes(norm(c.status));
  for(const anchor of anchors){
   const w=anchor.jointWeight9936,ms=w.members;
   if(w.version!==9936||!id(w.id)||w.individualAllocation!==false||!Array.isArray(ms)||ms.length!==2||id(ms[0]?.cutId)!==id(anchor.id)||new Set(ms.map(m=>id(m?.cutId))).size!==2||ms.some(m=>claims.get(id(m?.cutId))!==1)){result.review++;continue}
   const grams=v=>Number.isSafeInteger(v)&&v>=0&&v<=20000000;
   if(!grams(w.totalGrams)||w.totalGrams===0||w.usedGrams!==null&&!grams(w.usedGrams)||w.wasteGrams!==null&&!grams(w.wasteGrams)||(w.usedGrams??0)+(w.wasteGrams??0)>w.totalGrams||!Number.isFinite(Date.parse(w.recordedAt))){result.review++;continue}
   let models=[],members=[],valid=true,pieces=0;
   for(const m of ms){
    const cid=id(m.cutId),pid=id(m.productId),oid=id(m.orderId),c=cuts.get(cid),p=products.get(pid),o=orders.get(oid);
    if(!c||!p||!o||id(c.productId)!==pid||id(c.orderId)!==oid||c.modelSplitParentV1||c.hiddenByModelSplitV1||/cancel|desmembrado/.test(norm(c.status))||cutProductIds9757(c).length>1||!Number.isSafeInteger(m.pieces)||m.pieces<=0||Number(c.pieces)!==m.pieces||c.cutWeightV9579||Array.isArray(c.materialUsage)&&c.materialUsage.length){valid=false;break}
    members.push(c);pieces+=m.pieces;
    let grade=[];const cells=new Set();
    for(const g of Array.isArray(c.actualCutGrade)?c.actualCutGrade:[]){
     const color=id(g?.color),size=id(g?.size),qty=g?.qty,k=JSON.stringify([color,size]);
     if((g?.productId!=null||g?.product_id!=null)&&id(g.productId||g.product_id)!==pid||!color||!size||!Number.isSafeInteger(qty)||qty<0||cells.has(k)){valid=false;break}
     cells.add(k);if(qty)grade.push({color,size,qty});
    }
    if(!valid||grade.length&&grade.reduce((a,g)=>a+g.qty,0)!==m.pieces){valid=false;break}
    models.push({productId:pid,productName:id(p.name)||pid,orderId:oid,orderNumber:id(o.orderNumber||o.number||oid),client:id(o.client),pieces:m.pieces,grade});
   }
   if(!valid||new Set(models.map(m=>m.productId)).size!==2||!Number.isSafeInteger(pieces)){result.review++;continue}
   const complete=w.usedGrams!==null&&w.wasteGrams!==null,recorded={totalKg:w.totalGrams/1000,usedKg:w.usedGrams===null?null:w.usedGrams/1000,wasteKg:w.wasteGrams===null?null:w.wasteGrams/1000,note:id(w.note)};
   const row={cutId:id(anchor.id),memberCutIds:ms.map(m=>id(m.cutId)),date:w.recordedAt,models,pieces,materials:[],people:[...new Set(members.flatMap(c=>[id(c.cutterName||people.get(id(c.cutterId))?.name),id(c.cutter2Name||people.get(id(c.cutter2Id||c.secondCutterId))?.name),id(c.infesterName||c.infestadorName||c.infestador)]).filter(Boolean))],collectiveRecorded:recorded,weights:complete?{...recorded,unclassifiedKg:(w.totalGrams-w.usedGrams-w.wasteGrams)/1000,usedPct:100*w.usedGrams/w.totalGrams}:null,source:'recorded-collective-weight',geometryVerified:false};
   if(members.every(final)&&models.every(m=>m.grade.length))result.rows.push(row);
   else result.pending.push(row);
  }
  return result;
 }
 function jointHistory9757(db,allowed){
  const empty=state=>({state,rows:[],pendingCollective:[],review:0,canWrite:false,completeCloud:false});
  if(allowed!==true)return empty('forbidden');
  if(!['cuts','products','orders','cutters'].every(k=>Array.isArray(db?.[k])))return empty('unavailable');
  const index=rows=>{const m=new Map();for(const x of rows.filter(live)){const k=id(x.id);if(k)m.set(k,m.has(k)?null:x)}return m};
  const cuts=index(db.cuts),products=index(db.products),orders=index(db.orders),people=index(db.cutters),out=empty('local-observation');
  for(const c of db.cuts.filter(live)){
   if(c.modelSplitParentV1||c.hiddenByModelSplitV1||!['finalizado','cortado','concluido'].includes(norm(c.status))||cutProductIds9757(c).length<2)continue;
   const cid=id(c.id),grade=Array.isArray(c.actualCutGrade)&&c.actualCutGrade.length?c.actualCutGrade:null;
   if(!cid||cuts.get(cid)!==c||!grade){out.review++;continue}
   const models=new Map(),cells=new Set();let valid=true,total=0;
   for(const g of grade){
    const pid=id(g?.productId||g?.product_id),color=id(g?.color),size=id(g?.size),qty=g?.qty,oid=id(g?.orderId||c.orderId),key=pair(oid,pid),cell=JSON.stringify([key,color,size]);
    if(!pid||!products.get(pid)||!oid||!orders.get(oid)||!color||!size||!Number.isSafeInteger(qty)||qty<0||cells.has(cell)){valid=false;break}
    cells.add(cell);if(qty===0)continue;const m=models.get(key)||{productId:pid,productName:id(products.get(pid).name)||pid,orderId:oid,orderNumber:id(orders.get(oid).orderNumber||orders.get(oid).number||oid),client:id(orders.get(oid).client),pieces:0,grade:[]};m.pieces+=qty;total+=qty;m.grade.push({color,size,qty});models.set(key,m);
   }
   if(!valid||!Number.isSafeInteger(total)||new Set([...models.values()].map(m=>m.productId)).size<2||!Number.isSafeInteger(c.pieces)||c.pieces!==total){out.review++;continue}
   const w=c.cutWeightV9579,measurement=remnant.inspectWeight(w),weights=measurement.state==='arithmetic-only'&&w.totalKg>0?{totalKg:w.totalKg,usedKg:w.usedKg,wasteKg:w.wasteKg,unclassifiedKg:measurement.unclassifiedKg,usedPct:100*w.usedKg/w.totalKg,note:id(w.note)}:null;
   const materials=(Array.isArray(c.materialUsage)?c.materialUsage:[]).map(m=>({materialId:id(m?.materialId),name:id(m?.name||m?.materialId),weight:typeof m?.weight==='number'&&Number.isFinite(m.weight)&&m.weight>=0?m.weight:null,unit:id(m?.unit)}));
   out.rows.push({cutId:cid,date:id(c.finishedAt||c.date),models:[...models.values()],pieces:total,weights,materials,people:[...new Set([id(c.cutterName||people.get(id(c.cutterId))?.name),id(c.cutter2Name||people.get(id(c.cutter2Id||c.secondCutterId))?.name),id(c.infesterName||c.infestadorName||c.infestador)].filter(Boolean))],source:'actual-multi-model-grade',geometryVerified:false});
  }
  const collective=jointWeightHistory9968(db,cuts,products,orders,people);out.rows.push(...collective.rows);out.pendingCollective=collective.pending;out.review+=collective.review;
  out.rows.sort((a,b)=>b.date.localeCompare(a.date)||a.cutId.localeCompare(b.cutId,'pt-BR',{numeric:true}));
  return out;
 }
 // Compare actual combinations, never duplicate collective weight across their constituent models.
 function jointCombinationHistory(db,filters,allowed){
  const empty=state=>({state,groups:[],rows:[],summary:null,canWrite:false,geometryVerified:false,savings:null,completeCloud:false});
  if(allowed!==true)return empty('forbidden');
  const h=jointHistory9757(db,true);if(h.state!=='local-observation')return empty(h.state);
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:null;
  const from=filters?.from||'',to=filters?.to||'',pid=id(filters?.productId),query=norm(filters?.query).trim().split(/\s+/).filter(Boolean);
  if(from&&!date(from)||to&&!date(to)||from&&to&&from>to)return empty('invalid-period');
  const rows=h.rows.filter(r=>{
   const d=date(r.date.slice(0,10));if((from||to)&&!d||from&&d<from||to&&d>to||pid&&!r.models.some(m=>m.productId===pid))return false;
   return query.every(q=>norm([r.cutId,...r.models.flatMap(m=>[m.productName,m.orderNumber,m.client]),...r.materials.map(m=>m.name)].join(' ')).includes(q));
  });
  const groups=new Map();
  const totals=()=>({cuts:0,pieces:0,weighedCuts:0,weighedPieces:0,missingWeightCuts:0,totalG:0,usedG:0,wasteG:0,unclassifiedG:0});
  function add(a,r){
   a.cuts++;a.pieces+=r.pieces;
   const w=r.weights,values=w&&[w.totalKg,w.usedKg,w.wasteKg,w.unclassifiedKg].map(n=>Math.round(n*1000));
   if(!values||!values.every(n=>Number.isSafeInteger(n)&&n>=0)||values[0]<=0||Math.abs(values[0]-values[1]-values[2]-values[3])>2){a.missingWeightCuts++;return}
   a.weighedCuts++;a.weighedPieces+=r.pieces;
   for(const [i,k] of ['totalG','usedG','wasteG','unclassifiedG'].entries())a[k]+=values[i];
  }
  const aggregate=totals();
  for(const r of rows){
   const modelMap=new Map(r.models.map(m=>[m.productId,m.productName])),ids=[...modelMap.keys()].sort(),key=JSON.stringify(ids);
   const g=groups.get(key)||{key,models:ids.map(productId=>({productId,productName:modelMap.get(productId)})),...totals(),rows:[],materials:new Map()};
   g.rows.push(r);for(const m of r.materials)if(m.materialId)g.materials.set(m.materialId,m.name||m.materialId);
   add(g,r);add(aggregate,r);groups.set(key,g);
  }
  function finish(a){
   const {totalG,usedG,wasteG,unclassifiedG,...rest}=a,valid=a.weighedCuts>0&&[totalG,usedG,wasteG,unclassifiedG].every(Number.isSafeInteger)&&totalG>0;
   return {...rest,totalKg:valid?totalG/1000:null,usedKg:valid?usedG/1000:null,wasteKg:valid?wasteG/1000:null,unclassifiedKg:valid?unclassifiedG/1000:null,usedPct:valid?100*usedG/totalG:null,wastePct:valid?100*wasteG/totalG:null,gramsPerPiece:valid&&a.weighedPieces>0?totalG/a.weighedPieces:null,weightCoveragePct:a.cuts?100*a.weighedCuts/a.cuts:null};
  }
  return {...empty('local-combination-history'),rows,summary:{...finish(aggregate),review:h.review},groups:[...groups.values()].map(({materials,...g})=>({...finish(g),materials:[...materials].map(([materialId,name])=>({materialId,name}))})).sort((a,b)=>b.cuts-a.cuts||b.pieces-a.pieces||a.key.localeCompare(b.key))};
 }
 // Historical observations are whole-cut weight records, NOT material-level marker efficiency.
 function cutEvidence(db,allowed){
  const empty=state=>({state,byProduct:new Map(),canWrite:false});
  if(allowed!==true)return empty('forbidden');
  if(!Array.isArray(db?.cuts)||!Array.isArray(db?.products))return empty('unavailable');
  const counts=new Map(),products=new Map(),byProduct=new Map();
  for(const p of db.products.filter(live)){const k=id(p.id);if(k)products.set(k,products.has(k)?null:p)}
  for(const c of db.cuts.filter(live)){const k=id(c.id);if(k)counts.set(k,(counts.get(k)||0)+1)}
  for(const c of db.cuts.filter(live)){
   const pid=id(c.productId),p=products.get(pid);if(!p||p.active===false||c.hiddenByModelSplitV1||c.modelSplitParentV1||cutProductIds9757(c).length>1||!c.cutWeightV9579)continue;
   const h=byProduct.get(pid)||{productId:pid,valid:0,review:0,totalG:0,usedG:0,wasteG:0,unclassifiedG:0};byProduct.set(pid,h);
   const w=c.cutWeightV9579,inspection=remnant.inspectWeight(w);
   if(!id(c.id)||counts.get(id(c.id))!==1||!['finalizado','cortado','concluido'].includes(norm(c.status))||inspection.state!=='arithmetic-only'||w.totalKg<=0||Math.round(w.totalKg*1000)<=0){h.review++;continue}
   h.valid++;h.totalG+=Math.round(w.totalKg*1000);h.usedG+=Math.round(w.usedKg*1000);h.wasteG+=Math.round(w.wasteKg*1000);h.unclassifiedG+=Math.round(inspection.unclassifiedKg*1000);
  }
  for(const [pid,h] of byProduct){if(![h.totalG,h.usedG,h.wasteG,h.unclassifiedG].every(Number.isSafeInteger)){byProduct.delete(pid);continue}
   h.totalKg=h.totalG/1000;h.usedKg=h.usedG/1000;h.wasteKg=h.wasteG/1000;h.unclassifiedKg=h.unclassifiedG/1000;h.wastePct=h.totalG>0?100*h.wasteG/h.totalG:null;h.reusableKg=null;h.savings=null}
  return {state:'local-observation',byProduct,canWrite:false};
 }
 // Coverage is a local configuration review, not a confirmation of usable scraps.
 function remnantCoverage9727(products,materials,allowed){
  const empty=state=>({state,rows:[],counts:null,canWrite:false});
  if(allowed!==true)return empty('forbidden');
  if(!Array.isArray(products)||!Array.isArray(materials))return empty('unavailable');
  const valid=fabrics(materials),index=new Map(),rows=[],counts={unknown:0,yes:0,no:0,review:0};
  for(const p of products.filter(live)){const k=id(p.id);if(!k)continue;index.set(k,index.has(k)?null:p)}
  for(const [pid,p] of index){
   if(p?.active===false)continue;
   if(!p){counts.review++;rows.push({productId:pid,productName:pid,status:'review',destinations:0});continue}
   const raw=p.fabricRemnantPolicyV9630,configured=remnant.state(p);let status=configured,destinations=0;
   if(raw!=null){
    try{
     if(!Array.isArray(raw.eligible)||raw.eligible.length>50||raw.eligible.some(e=>!valid.has(id(e?.materialId))||!index.get(id(e?.productId))||index.get(id(e?.productId)).active===false))throw Error('policy');
     const parsed=remnant.preview(pid,raw,products).policy;
     if(parsed.state==='yes'&&!parsed.eligible.length)throw Error('no-target');
     destinations=parsed.eligible.length;
    }catch(_){status='review'}
   }
   if(!Object.hasOwn(counts,status))status='review';
   counts[status]++;rows.push({productId:pid,productName:id(p.name)||pid,status,destinations});
  }
  return {...empty('local-observation'),rows,counts};
 }
 function groupEvidence(group,db,history,allowed){
  const empty=state=>({state,models:[],hints:[],canWrite:false,geometryVerified:false,savings:null});
  if(allowed!==true)return empty('forbidden');
  if(!Array.isArray(group?.models)||!Array.isArray(db?.products)||!Array.isArray(db?.materials)||history?.state!=='local-observation'||!(history.byProduct instanceof Map)||!fabrics(db.materials).has(id(group.materialId)))return empty('unavailable');
  const products=new Map();for(const p of db.products.filter(live)){const k=id(p.id);if(k)products.set(k,products.has(k)?null:p)}
  const ids=[...new Set(group.models.map(m=>id(m.productId)))],hints=[],models=[];
  for(const pid of ids){const p=products.get(pid);if(!p||p.active===false)continue;const h=history.byProduct.get(pid);
   models.push({productId:pid,productName:id(p.name)||pid,valid:h?.valid||0,review:h?.review||0,totalKg:h?.totalKg??null,wasteKg:h?.valid?h.wasteKg:null,wastePct:h?.wastePct??null,unclassifiedKg:h?.valid?h.unclassifiedKg:null});
   if(remnant.state(p)!=='yes')continue;
   let policy;try{policy=remnant.preview(pid,p.fabricRemnantPolicyV9630,db.products).policy}catch(_){continue}
   for(const x of policy.eligible){const target=products.get(x.productId);if(x.materialId!==id(group.materialId)||!target||target.active===false)continue;
    const candidates=group.models.filter(m=>id(m.productId)===x.productId),demand=[],seen=new Set();let validDemand=true;
    for(const m of candidates){
     if(!m.key||m.key!==pair(m.orderId,m.productId)||seen.has(m.key)||!Array.isArray(m.grade)||!m.grade.length){validDemand=false;break}seen.add(m.key);
     const cells=new Set();let sum=0;
     for(const g of m.grade){const k=JSON.stringify([g.color,g.size]);if(!id(g.color)||!id(g.size)||cells.has(k)||!Number.isSafeInteger(g.qty)||g.qty<=0){validDemand=false;break}cells.add(k);sum+=g.qty;
      if((!x.color||norm(g.color)===norm(x.color))&&(!x.size||norm(g.size)===norm(x.size)))demand.push({orderId:m.orderId,orderNumber:m.orderNumber,color:g.color,size:g.size,qty:g.qty});
     }
     if(sum!==m.pieces){validDemand=false;break}
    }
    const total=demand.reduce((n,g)=>n+g.qty,0),requested=validDemand&&Number.isSafeInteger(total)?total:null;
    hints.push({sourceId:pid,sourceName:id(p.name)||pid,targetId:x.productId,targetName:id(target.name)||x.productId,requested,demand:requested===null?[]:demand,minWidthMm:x.minWidthMm,minLengthMm:x.minLengthMm,color:x.color,size:x.size,physicalFit:null,reusableKg:null});
   }
  }
  return {...empty('local-observation'),models:models.sort((a,b)=>b.valid-a.valid||a.productName.localeCompare(b.productName,'pt-BR')),hints:hints.sort((a,b)=>Number(b.requested>0)-Number(a.requested>0)||b.requested-a.requested||a.targetName.localeCompare(b.targetName,'pt-BR'))};
 }

 // Historical measured material consumption, never marker efficiency or confirmed stock.
 function materialHistory(db,allowed){
  const empty=state=>({state,byPair:new Map(),canWrite:false});
  if(allowed!==true)return empty('forbidden');
  if(!Array.isArray(db?.cuts)||!Array.isArray(db?.products)||!Array.isArray(db?.materials))return empty('unavailable');
  const valid=fabrics(db.materials),products=new Map(),counts=new Map(),byPair=new Map();
  for(const p of db.products.filter(live)){const k=id(p.id);if(k)products.set(k,products.has(k)?null:p)}
  for(const c of db.cuts.filter(live)){const k=id(c.id);if(k)counts.set(k,(counts.get(k)||0)+1)}
  for(const c of db.cuts.filter(live)){
   const pid=id(c.productId),p=products.get(pid);if(!p||p.active===false||c.hiddenByModelSplitV1||c.modelSplitParentV1||cutProductIds9757(c).length>1||!Array.isArray(c.materialUsage))continue;
   const mids=new Map();for(const u of c.materialUsage){const mid=id(u?.materialId);if(valid.has(mid)){if(!mids.has(mid))mids.set(mid,[]);mids.get(mid).push(u)}}
   for(const [mid,rows] of mids){
    const k=pair(pid,mid),h=byPair.get(k)||{productId:pid,materialId:mid,cuts:0,review:0,totalGrams:0,pieces:0};byPair.set(k,h);
    const u=rows[0],unit=norm(u.unit),weight=u.weight,grams=typeof weight==='number'&&Number.isFinite(weight)&&weight>0?weight*(unit==='kg'?1000:['g','grama','gramas'].includes(unit)?1:0):0;
    if(!id(c.id)||counts.get(id(c.id))!==1||!['finalizado','cortado','concluido'].includes(norm(c.status))||rows.length!==1||!Number.isSafeInteger(c.pieces)||c.pieces<=0||!Number.isSafeInteger(Math.round(grams*1000))||grams<=0||grams>20000000){h.review++;continue}
    const nextGrams=h.totalGrams+grams,nextPieces=h.pieces+c.pieces;
    if(!Number.isFinite(nextGrams)||!Number.isSafeInteger(nextPieces)){h.review++;continue}
    h.cuts++;h.totalGrams=nextGrams;h.pieces=nextPieces;
    // Only explicit, offset-aware timestamps of measured records support chronology.
    const timestamp=c.materialUsageRecordedAt,ms=typeof timestamp==='string'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/.test(timestamp)?Date.parse(timestamp):NaN;
    if(Number.isFinite(ms)){(h.samples||(h.samples=[])).push({cutId:id(c.id),ms,grams,pieces:c.pieces})}
   }
  }
  return {state:'local-observation',byPair,canWrite:false};
 }
 function materialEstimate(group,history,allowed){
  const empty=state=>({state,rows:[],coveredPieces:0,uncoveredPieces:0,estimatedKg:null,canWrite:false,savings:null});
  if(allowed!==true)return empty('forbidden');
  if(!Array.isArray(group?.models)||history?.state!=='local-observation'||!(history.byPair instanceof Map))return empty('unavailable');
  const ids=new Map(),seen=new Set();
  for(const m of group.models){if(!m.key||seen.has(m.key)||!id(m.productId)||!Number.isSafeInteger(m.pieces)||m.pieces<=0)return empty('unavailable');seen.add(m.key);const pid=id(m.productId),v=ids.get(pid)||{productId:pid,productName:m.productName,pieces:0};v.pieces+=m.pieces;if(!Number.isSafeInteger(v.pieces))return empty('unavailable');ids.set(pid,v)}
  const rows=[...ids.values()].map(m=>{const h=history.byPair.get(pair(m.productId,group.materialId)),gramsPerPiece=h?.cuts>0&&h.pieces>0?h.totalGrams/h.pieces:null;return {...m,cuts:h?.cuts||0,review:h?.review||0,gramsPerPiece,estimatedKg:gramsPerPiece===null?null:gramsPerPiece*m.pieces/1000}});
  const coveredPieces=rows.reduce((n,r)=>n+(r.estimatedKg===null?0:r.pieces),0),uncoveredPieces=rows.reduce((n,r)=>n+(r.estimatedKg===null?r.pieces:0),0),estimatedKg=coveredPieces?rows.reduce((n,r)=>n+(r.estimatedKg??0),0):null;
  if(!Number.isSafeInteger(coveredPieces)||!Number.isSafeInteger(uncoveredPieces)||estimatedKg!==null&&!Number.isFinite(estimatedKg))return empty('unavailable');
  return {...empty('local-estimate'),rows,coveredPieces,uncoveredPieces,estimatedKg};
 }

 // Portable planning snapshot. Local clock and file do not establish a trusted audit timestamp.
 function forecastDraft(group,db,history,createdAt,allowed){
  const fail=reason=>({state:'blocked',reason,canWrite:false});
  if(allowed!==true)return fail('permission');
  if(typeof createdAt!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(createdAt)||!Number.isFinite(Date.parse(createdAt))||new Date(createdAt).toISOString()!==createdAt)return fail('date');
  if(!Array.isArray(group?.models)||!group.models.length||group.models.length>1000||!id(group.materialId)||!Array.isArray(db?.materials)||!fabrics(db.materials).has(id(group.materialId)))return fail('group');
  const selection=planSelection({state:'discovery-only',groups:[group]},group.models.map(m=>({key:m.key,signature:modelSignature(m)})));
  if(selection.state!=='local-preview'||selection.rows.length!==group.models.length)return fail('selection');
  const estimate=materialEstimate(group,history,true);if(estimate.state!=='local-estimate'||estimate.estimatedKg===null)return fail('history');
  const entries=selection.rows.map(m=>{const h=estimate.rows.find(x=>x.productId===m.productId);return {orderId:m.orderId,orderNumber:m.orderNumber,productId:m.productId,productName:m.productName,pieces:m.pieces,grade:m.grade.map(g=>({color:g.color,size:g.size,qty:g.qty})),sampleCuts:h?.cuts||0,gramsPerPiece:h?.gramsPerPiece??null,estimatedKg:h?.gramsPerPiece==null?null:h.gramsPerPiece*m.pieces/1000}});
  if(entries.some(e=>e.estimatedKg!==null&&(!Number.isFinite(e.estimatedKg)||e.estimatedKg<=0)))return fail('estimate');
  return {state:'local-draft',format:'hlgb-cut-forecast-v1',createdAt,materialId:id(group.materialId),materialName:id(group.materialName),entries,coveredPieces:estimate.coveredPieces,uncoveredPieces:estimate.uncoveredPieces,estimatedKg:estimate.estimatedKg,clockVerified:false,remoteSaved:false,geometryVerified:false,canWrite:false,savings:null};
 }

 // Retrospective holdout: estimate the newest uniquely dated measurement using
 // ONLY earlier recorded measurements. Not a saved prediction or proof of savings.
 function materialBacktest(group,history,allowed){
  if(allowed!==true)return {state:'forbidden',rows:[],canWrite:false};
  if(!Array.isArray(group?.models)||history?.state!=='local-observation'||!(history.byPair instanceof Map))return {state:'unavailable',rows:[],canWrite:false};
  const rows=[],seen=new Set();
  for(const m of group.models){
   const pid=id(m.productId);if(!pid||seen.has(pid))continue;seen.add(pid);
   const h=history.byPair.get(pair(pid,group.materialId)),samples=Array.isArray(h?.samples)?h.samples.slice().sort((a,b)=>b.ms-a.ms):[],base={productId:pid,productName:m.productName,datedSamples:samples.length,undatedSamples:(h?.cuts||0)-samples.length};
   if(samples.length<4||samples[0].ms===samples[1].ms){rows.push({...base,state:'insufficient'});continue}
   const latest=samples[0],prior=samples.slice(1).filter(x=>x.ms<latest.ms),grams=prior.reduce((n,x)=>n+x.grams,0),pieces=prior.reduce((n,x)=>n+x.pieces,0);
   if(prior.length<3||!Number.isSafeInteger(pieces)||pieces<=0||!Number.isFinite(grams)||grams<=0){rows.push({...base,state:'insufficient'});continue}
   const expectedKg=grams/pieces*latest.pieces/1000,actualKg=latest.grams/1000,deltaKg=actualKg-expectedKg,deltaPct=100*deltaKg/expectedKg;
   if(![expectedKg,actualKg,deltaKg,deltaPct].every(Number.isFinite)){rows.push({...base,state:'insufficient'});continue}
   rows.push({...base,state:'retrospective',cutId:latest.cutId,recordedAt:new Date(latest.ms).toISOString(),priorCuts:prior.length,pieces:latest.pieces,expectedKg,actualKg,deltaKg,deltaPct,savings:null});
  }
  return {state:'local-observation',rows,canWrite:false};
 }

 // Current local catalogue reference price, not paid cost or purchasing requirement.
 function materialCostEstimate(group,estimate,materials,allowed){
  const empty=(state,reason)=>({state,reason,rows:[],referencePricePerKg:null,estimatedCents:null,coveredPieces:0,uncoveredPieces:null,canWrite:false,savings:null});
  if(allowed!==true)return empty('forbidden','permission');
  if(estimate?.state!=='local-estimate'||!Array.isArray(estimate.rows)||!Array.isArray(materials)||!group||!id(group.materialId))return empty('unavailable','input');
  const mid=id(group.materialId),matches=materials.filter(m=>live(m)&&id(m.id)===mid);
  if(matches.length!==1||!fabrics(materials).has(mid))return empty('unavailable','material');
  const m=matches[0],unit=norm(m.unit),price=typeof m.price==='number'?m.price:typeof m.price==='string'&&/^\d+(?:\.\d+)?$/.test(m.price)?Number(m.price):NaN;
  if(!Number.isFinite(price)||price<=0||!['kg','g','grama','gramas'].includes(unit))return empty('unavailable','price-or-unit');
  const referencePricePerKg=unit==='kg'?price:price*1000;
  if(!Number.isFinite(referencePricePerKg))return empty('unavailable','price');
  const rows=estimate.rows.map(r=>({...r,estimatedCents:r.estimatedKg===null?null:Math.round(r.estimatedKg*referencePricePerKg*100)}));
  if(rows.some(r=>r.estimatedCents!==null&&(!Number.isSafeInteger(r.estimatedCents)||r.estimatedCents<0)))return empty('unavailable','amount');
  const coveredPieces=rows.reduce((n,r)=>n+(r.estimatedCents===null?0:r.pieces),0),uncoveredPieces=rows.reduce((n,r)=>n+(r.estimatedCents===null?r.pieces:0),0),estimatedCents=coveredPieces?rows.reduce((n,r)=>n+(r.estimatedCents??0),0):null;
  if(!Number.isSafeInteger(coveredPieces)||!Number.isSafeInteger(uncoveredPieces)||estimatedCents!==null&&!Number.isSafeInteger(estimatedCents))return empty('unavailable','amount');
  return {...empty('local-estimate',null),rows,referencePricePerKg,estimatedCents,coveredPieces,uncoveredPieces};
 }

 // Read-only preparation for eventual official product editor integration.
 // Exact snapshot match is intentionally conservative; no retry, mutation or RPC here.
 // Reopen only a draft exported by this workspace; never import an approval or inventory change.
 function importRemnantDraft9967(raw,sourceId,products,materials,allowed){
  if(allowed!==true)throw Error('permission');
  if(typeof raw!=='string'||raw.length>131072)throw Error('draft-size');
  const x=JSON.parse(raw),pid=id(sourceId);
  if(!pid||x?.format!=='hlgb-remnant-policy-draft-v1'||x.uploaded!==false||x.inventoryChange!==false||x.physicalFit!==null||x.availableRemnant!==null||id(x.productId)!==pid||x.policy?.mode!=='draft-only'||!Array.isArray(x.policy.eligible)||x.policy.eligible.length>50)throw Error('draft-format');
  if(!Array.isArray(products)||!Array.isArray(materials))throw Error('catalog');
  const uniqueActive=k=>{const rows=products.filter(p=>live(p)&&id(p.id)===k);return rows.length===1&&rows[0].active!==false};
  if(!uniqueActive(pid)||x.policy.eligible.some(v=>!uniqueActive(id(v?.productId))))throw Error('inactive-model');
  const valid=fabrics(materials);
  if(x.policy.eligible.some(v=>!valid.has(id(v?.materialId))))throw Error('material-not-confirmed');
  return remnant.preview(pid,x.policy,products);
 }
 function prepareRemnantChange({productId,input,products,materials,remote,snapshot,pending,allowed}={}){
  const fail=reason=>({state:'blocked',reason,canWrite:false});
  if(allowed!==true)return fail('permission');
  if(pending!==false)return fail('pending-or-unverified');
  const pid=id(productId);
  if(!pid||!Array.isArray(products)||!Array.isArray(materials))return fail('missing-source');
  const found=products.filter(p=>live(p)&&id(p.id)===pid);
  if(found.length!==1||found[0].active===false)return fail('missing-source');
  if(remote?.module!=='products'||id(remote.entity_id)!==pid||remote.deleted_at||!live(remote.data)||id(remote.data.id)!==pid||remote.data.active===false)return fail('remote-missing');
  if(!Number.isSafeInteger(remote.revision)||remote.revision<1||snapshot?.revision!==remote.revision||snapshot.deleted_at||!live(snapshot.data))return fail('revision-changed');
  // Stable comparison of JSON records; key order is not a business change.
  const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v;
  const same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
  if(!same(snapshot.data,remote.data)||!same(found[0],remote.data))return fail('record-changed');
  if(!Array.isArray(input?.eligible)||input.eligible.length>50||(Array.isArray(remote.data.fabricRemnantPolicyV9630?.eligible)&&remote.data.fabricRemnantPolicyV9630.eligible.length>50))return fail('policy-limit');
  try{
   const valid=fabrics(materials);
   if(input.eligible.some(x=>!valid.has(id(x?.materialId))||!products.some(p=>live(p)&&p.active!==false&&id(p.id)===id(x?.productId))))return fail('material-or-target');
   const policy=remnant.preview(pid,input,products).policy;
   const next=JSON.parse(JSON.stringify(remote.data));
   // The draft-only marker must not become a persisted approval marker.
   const {mode,...fields}=policy;next.fabricRemnantPolicyV9630=fields;
   return {state:'prepared-only',expectedRevision:remote.revision,changed:!same(remote.data.fabricRemnantPolicyV9630,fields),next,canWrite:false,remoteTargetsVerified:false};
  }catch(_){return fail('invalid-policy')}
 }

 // A model/order may appear under several materials. Build one selection by canonical pair.
 function modelSignature(m){return JSON.stringify([m.key,m.orderId,m.orderNumber,m.productId,m.productName,m.pieces,[...m.grade].map(x=>[x.color,x.size,x.qty]).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))])}
 function planSelection(discovery,selected){
  const empty=(state,issues=[])=>({state,issues,rows:[],byProduct:[],orderedPieces:null,canWrite:false});
  if(discovery?.state!=='discovery-only'||!Array.isArray(discovery.groups)||!Array.isArray(selected)||selected.length>1000)return empty('unavailable');
  try{
   const index=new Map(),seen=new Set();
   for(const g of discovery.groups)for(const m of g.models){const k=m.key;if(!k||!m.productId||!m.orderId||!Number.isSafeInteger(m.pieces)||m.pieces<=0||!Array.isArray(m.grade)||m.grade.some(x=>!x.color||!x.size||!Number.isSafeInteger(x.qty)||x.qty<=0)||m.grade.reduce((a,x)=>a+x.qty,0)!==m.pieces)continue;
    const sig=modelSignature(m),old=index.get(k);if(!index.has(k))index.set(k,{m,sig});else if(!old||old.sig!==sig)index.set(k,null);
   }
   const rows=[],issues=[];
   for(const x of selected){if(!x?.key||seen.has(x.key))return empty('invalid-selection',['duplicate-or-invalid-pair']);seen.add(x.key);const found=index.get(x.key);if(!found||found.sig!==x.signature){issues.push('changed-or-ambiguous-model');continue}rows.push(found.m)}
   if(issues.length)return empty('stale',issues);
   const products=new Map();let orderedPieces=0;
   for(const m of rows){orderedPieces+=m.pieces;const x=products.get(m.productId)||{productId:m.productId,productName:m.productName,pieces:0,orderCount:0};x.pieces+=m.pieces;x.orderCount++;products.set(m.productId,x)}
   if(!Number.isSafeInteger(orderedPieces)||[...products.values()].some(x=>!Number.isSafeInteger(x.pieces)||x.pieces>10000000))return empty('invalid-selection',['quantity-limit']);
   return {state:'local-preview',rows,byProduct:[...products.values()].sort((a,b)=>a.productName.localeCompare(b.productName,'pt-BR')),orderedPieces,issues:[],canWrite:false};
  }catch(_){return empty('unavailable')}
 }
 // Sewing supplies per garment colour, independent of the general purchasing basket.
 // Select from the full active-order consultation, not only compatible fabric groups.
 function orderAccessorySelection9911(index,selected,allowed){
  const fail=state=>({state,rows:[],byProduct:[],orderedPieces:null,canWrite:false});
  if(allowed!==true)return fail('forbidden');
  if(index?.state!=='local-compatibility'||!Array.isArray(index.models)||!Array.isArray(selected)||selected.length>1000)return fail('unavailable');
  try{
   const byKey=new Map(),seen=new Set(),rows=[],products=new Map();let total=0;
   for(const m of index.models){if(!m.key)continue;byKey.set(m.key,byKey.has(m.key)?null:m)}
   for(const k of selected){
    if(!k?.key||seen.has(k.key))return fail('invalid-selection');seen.add(k.key);
    const m=byKey.get(k.key);
    if(!m||m.review||!Number.isSafeInteger(m.pieces)||m.pieces<=0||modelSignature(m)!==k.signature)return fail('stale');
    rows.push(m);total+=m.pieces;
    const p=products.get(m.productId)||{productId:m.productId,productName:m.productName,pieces:0,orderCount:0};p.pieces+=m.pieces;p.orderCount++;products.set(m.productId,p)
   }
   if(!Number.isSafeInteger(total)||[...products.values()].some(p=>!Number.isSafeInteger(p.pieces)||p.pieces>10000000))return fail('invalid-selection');
   return {state:'local-preview',rows,byProduct:[...products.values()],orderedPieces:total,canWrite:false,orderedGradeOnly:true};
  }catch(_){return fail('unavailable')}
 }
 function accessoryDemand9909(selection,data,allowed){
  const empty=state=>({state,rows:[],issues:[],canWrite:false,stockVerified:false});
  if(allowed!==true)return empty('forbidden');
  if(selection?.state!=='local-preview'||!Array.isArray(selection.rows)||!Array.isArray(selection.byProduct)||!Array.isArray(data?.products)||!Array.isArray(data?.materials))return empty('unavailable');
  const index=rows=>{const m=new Map();for(const x of rows.filter(live)){const k=id(x.id);if(k)m.set(k,m.has(k)?null:x)}return m},products=index(data.products),materials=index(data.materials);
  const grades=new Map(),seen=new Set(),issues=[],totals=new Map();
  const number=v=>typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v)?Number(v):NaN;
  const issue=(p,mid,reason)=>issues.push({productId:p.productId,productName:p.productName,materialId:mid,reason});
  for(const r of selection.rows){
   if(!id(r.orderId)||!id(r.productId)||!r.key||seen.has(r.key)||!Array.isArray(r.grade)||!r.grade.length)return empty('invalid-grade');
   seen.add(r.key);const p=grades.get(r.productId)||new Map(),cells=new Set();let sum=0;
   for(const g of r.grade){const color=id(g.color),size=id(g.size),q=g.qty,key=JSON.stringify([norm(color),norm(size)]);if(!color||!size||!Number.isSafeInteger(q)||q<=0||cells.has(key))return empty('invalid-grade');cells.add(key);sum+=q;const c=p.get(norm(color))||{color,pieces:0};c.pieces+=q;p.set(norm(color),c)}
   if(sum!==r.pieces||!Number.isSafeInteger(sum))return empty('invalid-grade');grades.set(r.productId,p)
  }
  if(grades.size!==selection.byProduct.length)return empty('invalid-grade');
  const productSeen=new Set();
  for(const item of selection.byProduct){
   const p=products.get(id(item.productId)),colors=grades.get(item.productId);if(!colors||productSeen.has(item.productId)||[...colors.values()].reduce((n,c)=>n+c.pieces,0)!==item.pieces)return empty('invalid-grade');productSeen.add(item.productId);
   if(!p||p.active===false||!Array.isArray(p.materials)||!p.materials.length){issue(item,'','Ficha ausente ou ambígua');continue}
   const counts=new Map();for(const b of p.materials){const k=id(b?.materialId);counts.set(k,(counts.get(k)||0)+1)}
   for(const b of p.materials){
    const mid=id(b?.materialId),m=materials.get(mid),cat=norm(m?.cat||m?.category),localCat=norm(b?.cat),name=norm(m?.name||b?.name),cut=/\b(tecido|tecidos|renda|rendas|malha|malhas|tule|tules|forro|forros)\b/;
    if(cut.test(cat)||cut.test(localCat)||/^(tecido|renda|malha|tule|forro)(\s|$)/.test(name))continue;
    if(!m||!mid||!cat||!name){issue(item,mid,'Material ou categoria sem identificação');continue}
    if(!/aviamento/.test(cat)){issue(item,mid,'Categoria não confirmada como aviamento');continue}
    const rate=number(b?.qty),loss=number(b?.loss??0),unit=id(b?.unit||m.unit),mode=b?.calcMode||'consumption';
    if(counts.get(mid)!==1||!unit||m.unit&&norm(m.unit)!==norm(unit)||!Number.isFinite(rate)||rate<=0||!Number.isFinite(loss)||loss<0||!['yield','consumption'].includes(mode)||localCat&&!/aviamento/.test(localCat)){issue(item,mid,'Consumo, unidade ou vínculo a conferir');continue}
    const fixed=id(b?.color);if(fixed){issue(item,mid,'Cor específica da ficha: conferir se vale para todas as cores da grade');continue}
    for(const [key,c] of colors){
     const needed=(mode==='yield'?c.pieces/rate:c.pieces*rate)*(1+loss/100);if(!Number.isFinite(needed)||needed<=0)return empty('invalid-quantity');
     const k=JSON.stringify([mid,norm(unit),key]),g=totals.get(k)||{materialId:mid,materialName:id(m.name),unit,gradeColor:c.color,needed:0,models:[],rollConversion:null,rolls:null};
     g.needed+=needed;g.models.push({productId:item.productId,productName:item.productName,pieces:c.pieces,needed});totals.set(k,g)
    }
   }
  }
  const rows=[...totals.values()];for(const g of rows){
   if(!Number.isFinite(g.needed))return empty('invalid-quantity');
   const m=materials.get(g.materialId),pack=norm(m.purchaseUnit||m.purchaseMode),conv=number(m.purchaseConversion??m.packageAvg);
   if(/^rolos?$/.test(pack)&&Number.isFinite(conv)&&conv>0){g.rollConversion=conv;const n=g.needed/conv;g.rolls=Math.ceil(n-Number.EPSILON*Math.max(1,n));if(!Number.isSafeInteger(g.rolls)||g.rolls<1)return empty('invalid-quantity')}
  }
  rows.sort((a,b)=>a.materialName.localeCompare(b.materialName,'pt-BR')||a.gradeColor.localeCompare(b.gradeColor,'pt-BR'));
  return {...empty('local-accessory-estimate'),rows,issues,partial:issues.length>0,gradeColorOnly:true};
 }
 function materialDemand(selection,data,allowed){
  const empty=state=>({state,rows:[],models:[],issues:[],canWrite:false});
  if(allowed!==true)return empty('forbidden');
  if(selection?.state!=='local-preview'||!Array.isArray(selection.byProduct)||!Array.isArray(data?.products)||!Array.isArray(data?.materials))return empty('unavailable');
  const index=rows=>{const m=new Map();for(const x of rows.filter(live)){const k=id(x.id);if(k)m.set(k,m.has(k)?null:x)}return m};
  const products=index(data.products),materials=index(data.materials),totals=new Map(),issues=[],models=[];
  const number=v=>typeof v==='number'||typeof v==='string'&&/^\d+(?:\.\d+)?$/.test(v)?Number(v):NaN;
  for(const item of selection.byProduct){
   const p=products.get(id(item.productId)),model={productId:item.productId,productName:item.productName,pieces:item.pieces,materials:[],issues:[]};
   if(!p||p.active===false||!Array.isArray(p.materials)||!p.materials.length){model.issues.push('missing-or-ambiguous-bom');issues.push(...model.issues);models.push(model);continue}
   const components=new Map(),counts=new Map();
   for(const b of p.materials){const mid=id(b?.materialId),m=materials.get(mid),unit=id(b?.unit||m?.unit),color=id(b?.color),key=JSON.stringify([mid,norm(unit),norm(color)]);counts.set(key,(counts.get(key)||0)+1);if(!components.has(key))components.set(key,{b,m,mid,unit,color,key})}
   for(const x of components.values()){
    const {b,m,mid,unit,color,key}=x,rate=number(b?.qty),loss=number(b?.loss??0),mode=b?.calcMode||'consumption';
    if(counts.get(key)!==1||!m||!mid||!unit||!id(m.name)||m.unit&&norm(m.unit)!==norm(unit)||!Number.isFinite(rate)||rate<=0||!Number.isFinite(loss)||loss<0||!['yield','consumption'].includes(mode)){model.issues.push('material-review:'+mid);continue}
    const need=(mode==='yield'?item.pieces/rate:item.pieces*rate)*(1+loss/100);if(!Number.isFinite(need)||need<=0){model.issues.push('quantity-review:'+mid);continue}
    const row={materialId:mid,materialName:id(m.name),unit,color,needed:need,mode,rate,loss};model.materials.push(row);
    const g=totals.get(key)||{materialId:mid,materialName:id(m.name),unit,color,needed:0,models:[]};g.needed+=need;g.models.push({productId:item.productId,productName:item.productName,needed:need,pieces:item.pieces});totals.set(key,g)
   }
   issues.push(...model.issues);models.push(model);
  }
  const rows=[...totals.values()].sort((a,b)=>a.materialName.localeCompare(b.materialName,'pt-BR')||a.unit.localeCompare(b.unit)||a.color.localeCompare(b.color));
  if(rows.some(x=>!Number.isFinite(x.needed)))return empty('unavailable');
  return {state:'local-estimate',rows,models,issues,partial:issues.length>0,stockVerified:false,canWrite:false};
 }
 // A printable DRAFT only. One arithmetic option, no history/write or confirmed execution.
 // Select one existing mathematical option per colour; no arbitrary quantities.
 function selectedGradePlan(group,cap,choices={},allowed){
  if(allowed!==true||!choices||typeof choices!=='object'||Array.isArray(choices))throw Error('invalid-scenario');
  const plans=gradeSuggestions(group,cap);if(!plans.length)throw Error('invalid-grade');
  if(Object.keys(choices).some(c=>!plans.some(p=>p.color===c)))throw Error('unknown-color');
  return plans.map(p=>{
   const options=[{id:'exact',name:'Grade exata',spreads:[{layers:p.layers,rows:p.base}]}];
   if(p.alternative)options.push({id:'limit',name:'Limite de folhas',spreads:[{layers:p.alternative.layers,rows:p.alternative.rows.filter(r=>r.planned>0)}]});
   for(const [i,v] of p.multiSpreads.entries())options.push({id:'multi-'+i,name:'Múltiplos enfestos '+(i+1),spreads:v.spreads});
   const selected=options.find(o=>o.id===(Object.prototype.hasOwnProperty.call(choices,p.color)?choices[p.color]:'exact'));if(!selected)throw Error('unknown-option');
   const count=new Map(),key=r=>JSON.stringify([r.key,r.size]);
   for(const spread of selected.spreads)for(const r of spread.rows){if(r.planned!==spread.layers*r.perLayer||r.planned<0)throw Error('invalid-plan');count.set(key(r),(count.get(key(r))||0)+r.planned)}
   const remaining=p.base.map(r=>({...r,remainder:r.qty-(count.get(key(r))||0)}));if(remaining.some(r=>r.remainder<0))throw Error('overcut');
   return {color:p.color,total:p.total,options:options.map(({id,name})=>({id,name})),selected:selected.id,name:selected.name,spreads:selected.spreads,remaining:remaining.filter(r=>r.remainder>0),geometryVerified:false};
  });
 }
 function scenarioSummary(group,cap,choices,allowed){
  const plans=selectedGradePlan(group,cap,choices,allowed);
  const total=plans.reduce((n,p)=>n+p.total,0),remaining=plans.reduce((n,p)=>n+p.remaining.reduce((v,r)=>v+r.remainder,0),0);
  const combinedPieces=plans.reduce((n,p)=>n+p.spreads.filter(s=>new Set(s.rows.map(r=>r.key)).size>=2).reduce((v,s)=>v+s.rows.reduce((w,r)=>w+r.planned,0),0),0);
  return {total,remaining,combinedPieces,spreads:plans.reduce((n,p)=>n+p.spreads.length,0),plans,geometryVerified:false,canWrite:false};
 }
 // Recover the exact saved mathematical scenario, never trust a cached summary as current evidence.
 function recoverJointScenario9910(discovery,saved,allowed){
  const fail=state=>({state,canWrite:false,geometryVerified:false});
  if(allowed!==true)return fail('forbidden');
  if(!saved||discovery?.state!=='discovery-only'||!Array.isArray(discovery.groups)||!Array.isArray(saved.keys)||saved.keys.length<2||saved.keys.length>1000||!id(saved.materialId)||!(saved.cap===null||Number.isSafeInteger(saved.cap)&&saved.cap>=1&&saved.cap<=10000)||!saved.choices||typeof saved.choices!=='object'||Array.isArray(saved.choices))return fail('invalid-scenario');
  try{
   const groups=discovery.groups.filter(g=>g.materialId===saved.materialId);
   if(groups.length!==1)return fail('stale');
   const g=groups[0],keys=new Set(saved.keys.map(k=>k.key));
   if(keys.size!==saved.keys.length)return fail('invalid-scenario');
   const checked=planSelection(discovery,saved.keys);
   if(checked.state!=='local-preview')return fail('stale');
   const models=g.models.filter(m=>keys.has(m.key));
   if(models.length!==keys.size||models.some(m=>!saved.keys.some(k=>k.key===m.key&&k.signature===modelSignature(m))))return fail('stale');
   const group={...g,models};
   const choices=Object.fromEntries(Object.entries(saved.choices));
   const summary=scenarioSummary(group,saved.cap,choices,true);
   return {state:'local-scenario',group,keys:saved.keys.map(k=>({...k})),cap:saved.cap,choices,summary,canWrite:false,geometryVerified:false};
  }catch(_){return fail('invalid-scenario')}
 }
 function jointPrintDraft(group,maxLayers,mode,allowed,choices={}){
  if(allowed!==true||!['combined','individual','packet'].includes(mode)||!id(group?.materialId)||!Array.isArray(group?.models)||group.models.length<2||group.models.length>1000)throw Error('invalid-print-selection');
  const plans=selectedGradePlan(group,maxLayers,choices,allowed);
  if(!plans.length||plans.reduce((n,p)=>n+p.total,0)!==group.models.reduce((n,m)=>n+m.pieces,0))throw Error('invalid-print-grade');
  const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const ref='Identificação do lote: __________________';
  const table=(headers,rows)=>'<table><thead><tr>'+headers.map(v=>'<th>'+esc(v)+'</th>').join('')+'</tr></thead><tbody>'+rows.map(r=>'<tr>'+r.map(v=>'<td>'+esc(v)+'</td>').join('')+'</tr>').join('')+'</tbody></table>';
  const head=(title,index,total)=>'<h1>HLGB · '+title+'</h1><p class="warning">RASCUNHO DE SIMULAÇÃO — não autoriza corte, não comprova saldo nem encaixe físico.</p><p>'+ref+' · Data: ____/____/______ · Ficha '+index+' de '+total+' (não é contagem de páginas)</p>';
  const sheetCount=mode==='combined'?1:mode==='individual'?group.models.length:group.models.length+1;
  const signatures='<div class="sign">Cortador 1: ____________________ &nbsp; Cortador 2: ____________________ &nbsp; Infestador / conferência: ____________________</div>';
  const material=esc(group.materialName||group.materialId);
  // One row per order/model/colour/spread, keeping quantities per size explicit.
  const rowsFor=m=>{
   const rows=[];
   for(const p of plans){
    const append=(entries,label,layers,complementary)=>{
     const groups=new Map();
     for(const x of entries){if(m&&x.key!==m.key)continue;const list=groups.get(x.key)||[];list.push(x);groups.set(x.key,list)}
     for(const list of groups.values()){
      const first=list[0],sizes=list.slice().sort((a,b)=>{const order=['PP','P','M','G','GG','XG','XGG','G1','G2','G3'];const rank=x=>{const i=order.indexOf(x.size);return i<0?order.length:i};return rank(a)-rank(b)||a.size.localeCompare(b.size,'pt-BR',{numeric:true})});
      const grade=sizes.map(x=>x.size+': '+(complementary?x.remainder:x.planned)).join(' / ');
      const perLeaf=complementary?'—':sizes.map(x=>x.size+': '+x.perLayer).join(' / ');
      const actual=sizes.map(x=>x.size+': ___').join(' / ');
      const total=sizes.reduce((n,x)=>n+(complementary?x.remainder:x.planned),0);
      const common=[p.color,label,layers,perLeaf,grade,total,actual];
      rows.push(m?common:[first.orderNumber,first.productName,...common]);
     }
    };
    p.spreads.forEach((s,i)=>append(s.rows,String(i+1),s.layers,false));
    append(p.remaining,'Complementar','—',true);
   }
   return rows;
  };
  const commonColumns=['Cor','Enfesto','Folhas','Grade por folha','Grade prevista','Total pç','Realizado por tam.'];
  const columns=['Pedido','Modelo',...commonColumns];
  const combined='<section class="sheet" data-joint-sheet="combined">'+head('FOLHA CONJUNTA DE CORTE',1,sheetCount)+'<p>Matéria-prima candidata: <b>'+material+'</b> · '+group.models.length+' pedido(s)/modelo(s) · '+plans.reduce((n,p)=>n+p.total,0)+' peças previstas · opções: '+esc(plans.map(p=>p.color+' — '+p.name).join('; '))+'</p><p>☐ Interno &nbsp; ☐ Externo &nbsp; Lote: __________ Largura útil: ________</p><h2>Grade por modelo e enfesto</h2>'+table(columns,rowsFor(null))+'<h2>Conferência e pesagem coletiva</h2>'+table(['Material','Cor / lote','Total kg','Usado kg','Refugo kg','Sobra kg','Aprov. %'],[[group.materialName||group.materialId,'','','','','',''],['Outro:','','','','','','']])+'<p>☐ Material conferido &nbsp; ☐ Grade conferida &nbsp; ☐ Encaixe físico conferido &nbsp; ☐ Separação conferida</p><p>Peças extras / aproveitamento de sobras: ____________________________</p><p>Comprimento de encaixe: ______ m · Folhas efetivas: ______ · Retalho reutilizável identificado: __________</p><p>Observações / divergências: _________________________________________</p>'+signatures+'</section>';
  const individuals=group.models.map((m,index)=>'<section class="sheet" data-joint-sheet="individual">'+head('FICHA INDIVIDUAL — APÓS SEPARAÇÃO (RASCUNHO)',index+(mode==='packet'?2:1),sheetCount)+'<p>Pedido #'+esc(m.orderNumber)+' · <b>'+esc(m.productName)+'</b> · '+esc(m.pieces)+' peças previstas</p><p>Material candidato: '+material+' · Destino / facção: ________________________</p>'+table(commonColumns,rowsFor(m))+'<p>Conferência da quantidade realmente separada: _________ pç · Diferença em relação à prevista: _________ pç</p><p>☐ Grade conferida &nbsp; ☐ Materiais conferidos &nbsp; ☐ Destino conferido</p><p>Observações / divergências: _________________________________________</p><p>Pesagem coletiva consta na ficha conjunta; não repetir como consumo individual.</p>'+signatures+'</section>').join('');
  const pages=mode==='combined'?combined:mode==='individual'?individuals:combined+individuals;
  return '<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><title>HLGB — rascunho de corte conjunto</title><style>@page{size:A4 portrait;margin:9mm}*{box-sizing:border-box}body{font:10px/1.2 Arial,sans-serif;color:#111;margin:0}h1{font-size:17px;margin:0 0 8px}h2{font-size:12px;margin:7px 0 3px}p{margin:4px 0}.warning{font-weight:bold;border:1px solid #555;padding:5px}table{width:100%;border-collapse:collapse;table-layout:auto}th,td{border:1px solid #777;padding:3px;vertical-align:top;overflow-wrap:anywhere}th{background:#eee}thead{display:table-header-group}tr{break-inside:avoid;page-break-inside:avoid}.sign{margin-top:12px;break-inside:avoid}.sheet+.sheet{break-before:page;page-break-before:always}@media screen{body{max-width:190mm;margin:12px auto}.sheet+.sheet{border-top:2px dashed #888;margin-top:20px;padding-top:15px}}</style></head><body>'+pages+'</body></html>';
 }
 function unpairedModels(d,allowed){
  if(allowed!==true||d?.state!=='discovery-only')return [];
  const paired=new Set(d.groups.flatMap(g=>g.models.map(m=>m.key))),out=new Map();
  for(const g of d.singleMaterialGroups||[])for(const l of g.lines||[]){
   const key=pair(l.orderId,l.productId);if(paired.has(key))continue;
   const m=out.get(key)||{key,orderId:l.orderId,productId:l.productId,productName:l.productName,materials:[],reason:'no-observed-partner'};
   if(!m.materials.some(x=>x.id===g.materialId))m.materials.push({id:g.materialId,name:g.materialName});out.set(key,m);
  }
  for(const l of d.reviewLines||[]){
   if(!l.orderId)continue;const key=pair(l.orderId,l.productId);if(paired.has(key))continue;
   const m=out.get(key)||{key,orderId:l.orderId,productId:l.productId,productName:'',materials:[],reason:'review'};
   m.reason='review';m.reviewReason=l.reason;out.set(key,m);
  }
  return [...out.values()].sort((a,b)=>a.productName.localeCompare(b.productName,'pt-BR')||a.orderId.localeCompare(b.orderId,'pt-BR',{numeric:true}));
 }
 function compareGradeOptions(group,cap,allowed){
  if(allowed!==true)return [];
  return gradeSuggestions(group,cap).map(p=>{
   const summarize=(name,spreads,remaining)=>({name,spreads:spreads.length,combinedPieces:spreads.filter(s=>new Set(s.rows.filter(r=>r.planned>0).map(r=>r.key)).size>=2).reduce((n,s)=>n+s.rows.reduce((v,r)=>v+r.planned,0),0),remaining,peak:Math.max(0,...spreads.map(s=>s.rows.reduce((n,r)=>n+r.perLayer,0))),geometryVerified:false});
   const options=[summarize('Grade exata',[{rows:p.base}],0)];
   if(p.alternative){const rows=p.alternative.rows;options.push(summarize('Limite de folhas',[{rows}],rows.reduce((n,r)=>n+r.remainder,0)))}
   for(const [i,v] of p.multiSpreads.entries())options.push(summarize('Múltiplos enfestos '+(i+1),v.spreads,v.remaining));
   return {color:p.color,total:p.total,options};
  });
 }

 // Delivery throughput is an observed proxy, not verified manufacturing capacity.
 function deliveryCapacityPlan(input,allowed){
  const empty=(state,issues=[])=>({state,issues,weeks:[],orders:[],daily:[],canWrite:false,canPromise:false,cashVerified:false});
  if(allowed!==true)return empty('forbidden');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10);
  const monday=n=>n-((new Date(n).getUTCDay()+6)%7)*D,qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
  const start=dt(input?.start),horizon=input?.weeks,manual=input?.weeklyGoal,buffer=input?.bufferPercent;
  if(start===null||!Number.isSafeInteger(horizon)||horizon<1||horizon>13||manual!==null&&!qty(manual)||!Number.isSafeInteger(buffer)||buffer<0||buffer>90||
   !Array.isArray(input?.history)||input.history.length>52||!Array.isArray(input?.orders)||input.orders.length>5000||!Array.isArray(input?.closedDates)||input.closedDates.length>366)return empty('invalid-input');
  const asOf=input.asOf===undefined?start:dt(input.asOf);if(asOf===null||asOf>start)return empty('invalid-as-of');
  const issues=[],hist=new Map(),seenWeeks=new Set(),curWeek=monday(start),historicalWeek=monday(asOf);
  for(const x of input.history){const t=dt(x?.week);if(t===null||monday(t)!==t||t+6*D>=historicalWeek||!qty(x?.pieces)||seenWeeks.has(t))return empty('invalid-history');seenWeeks.add(t);if(x.confirmed!==true)continue;hist.set(t,x.pieces)}
  const samples=[...hist].sort((a,b)=>b[0]-a[0]).slice(0,12).map(x=>x[1]),sorted=samples.slice().sort((a,b)=>a-b);
  const average=samples.length?Math.round(samples.reduce((a,b)=>a+b,0)/samples.length):null;
  const conservative=samples.length>=4?sorted[Math.floor((sorted.length-1)*.25)]:null;
  const basis=manual===null?conservative:conservative===null?manual:Math.min(manual,conservative);
  const weeklyTarget=basis===null?null:Math.floor(basis*(100-buffer)/100);
  if(conservative===null)issues.push('historico-insuficiente');
  if(input.coverageConfirmed!==true)issues.push('carteira-nao-conferida');
  const closed=new Set();for(const x of input.closedDates){const t=dt(x);if(t===null)return empty('invalid-calendar');closed.add(t)}
  const end=curWeek+horizon*7*D-D,orders=[],keys=new Set();
  for(const x of input.orders){const key=id(x?.key),due=dt(x?.dueDate);
   if(!key||keys.has(key)||!qty(x?.pieces)||!x.pieces||due===null||!id(x.client)){issues.push('pedido-invalido-ou-duplicado');continue}keys.add(key);
   const term=x.paymentMode,days=x.paymentDays,amount=Number.isSafeInteger(x.amountCents)&&x.amountCents>=0?x.amountCents:null;
   const paymentMode=term==='cash'?'cash':term==='term'&&Number.isSafeInteger(days)&&days>0&&days<=365?'term':'unknown';
   const receipt=null; // derive only after simulated completion
   orders.push({key,client:id(x.client),model:id(x.model),dueDate:iso(due),due,pieces:x.pieces,remaining:x.pieces,paymentMode,paymentDays:paymentMode==='term'?days:null,amountCents:amount,receiptDate:receipt===null?null:iso(receipt),allocations:[],lastWorkDate:null,latePieces:0});
  }
  orders.sort((a,b)=>a.due-b.due||a.key.localeCompare(b.key));
  const daily=[],weeks=[],dailyBase=weeklyTarget===null?null:Math.floor(weeklyTarget/5),extra=weeklyTarget===null?0:weeklyTarget%5;
  for(let w=0;w<horizon;w++){
   const t=curWeek+w*7*D,days=[];
   for(let i=0;i<7;i++){const d=t+i*D,capacity=d<start||i>=5||closed.has(d)?0:dailyBase===null?null:dailyBase+(i<extra?1:0);
    const row={date:iso(d),capacity,allocated:0,free:capacity,assignments:[]};
    if(capacity!==null){let left=capacity;for(const o of orders){if(!left)break;if(o.remaining===0)continue;const take=Math.min(left,o.remaining);o.remaining-=take;left-=take;row.allocated+=take;o.lastWorkDate=row.date;if(d>o.due)o.latePieces+=take;o.allocations.push({date:row.date,pieces:take});row.assignments.push({key:o.key,client:o.client,model:o.model,pieces:take})}row.free=left}
    daily.push(row);days.push(row);
   }
   const due=orders.filter(o=>o.due>=t&&o.due<t+7*D);
   weeks.push({start:iso(t),end:iso(t+6*D),capacity:weeklyTarget===null?null:days.reduce((s,d)=>s+d.capacity,0),committed:due.reduce((s,o)=>s+o.pieces,0),allocated:days.reduce((s,d)=>s+d.allocated,0),free:weeklyTarget===null?null:days.reduce((s,d)=>s+d.free,0),due:due.map(o=>o.key),cashAtDeliveryCents:0,termReceiptsCents:0,unknownPaymentPieces:due.filter(o=>o.paymentMode==='unknown'||o.amountCents===null).reduce((s,o)=>s+o.pieces,0)});
  }
  let excludedReceiptPieces=0;
  for(const o of orders){
   if(o.remaining>0||!o.lastWorkDate||o.paymentMode==='unknown'||o.amountCents===null){excludedReceiptPieces+=o.pieces;continue}
   const receipt=Math.max(start,o.due,dt(o.lastWorkDate))+(o.paymentMode==='term'?o.paymentDays*D:0);
   o.receiptDate=iso(receipt);const week=weeks.find(w=>w.start<=o.receiptDate&&o.receiptDate<=w.end);
   if(week)week[o.paymentMode==='cash'?'cashAtDeliveryCents':'termReceiptsCents']+=o.amountCents;
  }
  const overdue=orders.filter(o=>o.due<start).reduce((s,o)=>s+o.pieces,0),unallocated=orders.reduce((s,o)=>s+o.remaining,0);
  const late=orders.reduce((s,o)=>s+o.latePieces+(o.due<=end?o.remaining:0),0);
  const proposed=input?.newPieces??0;if(!qty(proposed))return empty('invalid-proposal');
  // Earliest hypothetical capacity after preserving the entire existing queue.
  let firstAvailable=null,needed=proposed;if(weeklyTarget!==null&&proposed>0)for(const d of daily){needed-=Math.min(needed,d.free);if(needed===0){firstAvailable=d.date;break}}
  return {...empty('local-capacity-simulation',issues),sampleCount:samples.length,average,conservative,weeklyGoal:manual,weeklyTarget,overdue,unallocated,late,excludedReceiptPieces,orders:orders.map(({due,...o})=>o),weeks,daily,firstAvailable,newPieces:proposed,unplacedNewPieces:needed,model:'entregas-observadas-como-referencia',cashVerified:false};
 }

 // Explicit scenario inputs only: never combine unverified order values with live receivables.
 function deliveryCashScenario(plan,input,allowed){
  const empty=(state,issues=[])=>({state,issues,weeks:[],opportunities:[],canWrite:false,canPromise:false,cashVerified:false});
  if(allowed!==true)return empty('forbidden');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10);
  const money=n=>Number.isSafeInteger(n)&&Math.abs(n)<=100000000000;
  const start=dt(input?.start),opening=input?.openingCents,reserve=input?.reserveCents,delay=input?.delayDays;
  if(plan?.state!=='local-capacity-simulation'||!Array.isArray(plan.orders)||start===null||!money(opening)||!money(reserve)||reserve<0||!Number.isSafeInteger(delay)||delay<0||delay>91||
    !Array.isArray(input?.entries)||input.entries.length>5000||!Array.isArray(input?.additional)||input.additional.length>5000)return empty('invalid-input');
  const issues=[],entries=[],refs=new Set(),selected=new Set(),opportunities=[];
  if(input.coverageConfirmed!==true)issues.push('saldo-e-compromissos-nao-conferidos');
  if(plan.issues?.length)issues.push('carteira-ou-capacidade-com-lacunas');
  if(plan.weeklyTarget===null)issues.push('capacidade-desconhecida');
  for(const e of input.entries){const key=id(e?.reference),date=dt(e?.date);if(!key||refs.has(key)||date===null||date<start||!money(e.amountCents)||e.amountCents<=0||!['in','out'].includes(e.direction))return empty('invalid-commitment');refs.add(key);entries.push({date,direction:e.direction,amountCents:e.amountCents,reference:key,source:'manual'})}
  const indexed=new Map();for(const o of plan.orders){if(indexed.has(o.key))return empty('invalid-plan');indexed.set(o.key,o)}
  const candidates=[];
  for(const a of input.additional){
   const key=id(a?.key),o=indexed.get(key),ref=id(a?.reference);
   if(!o||selected.has(key)||!ref||refs.has(ref)||a.notAlreadyIncluded!==true||!money(a.amountCents)||a.amountCents<=0||!money(o.amountCents)||a.amountCents>o.amountCents)return empty('invalid-additional-receipt');
   selected.add(key);refs.add(ref);
   const done=dt(o.lastWorkDate),due=dt(o.dueDate);
   if(o.remaining!==0||done===null||due===null||!['cash','term'].includes(o.paymentMode)){issues.push('pedido-sem-conclusao-ou-condicao:'+key);continue}
   const term=o.paymentMode==='cash'?0:o.paymentDays;
   if(!Number.isSafeInteger(term)||term<0||term>365)return empty('invalid-plan');
   const normal=Math.max(start,done,due)+term*D,early=Math.max(start,done)+term*D;
   const canAdvance=a.earlyAccepted===true&&early<normal;
   candidates.push({date:normal,earlyDate:canAdvance?early:normal,direction:'in',amountCents:a.amountCents,reference:ref,source:'additional'});
   if(early<normal)opportunities.push({key,client:o.client,model:o.model,amountCents:a.amountCents,normalReceipt:iso(normal),earlyReceipt:iso(early),requiresCustomerAcceptance:!canAdvance});
  }
  function simulate(mode){
   const days=Array.from({length:91},(_,i)=>({date:iso(start+i*D),incomingCents:0,outgoingCents:0}));
   const all=mode==='baseline'?entries:[...entries,...candidates];
   let outside=0;
   for(const e of all){const date=(mode==='early'&&e.source==='additional'?e.earlyDate:e.date)+(mode==='stress'&&e.direction==='in'?delay*D:0),i=(date-start)/D;
    if(i>=91){outside++;continue}const d=days[i];d[e.direction==='in'?'incomingCents':'outgoingCents']+=e.amountCents;}
   let balance=opening,minimum=opening,firstGap=null,maximumGap=0;
   for(const d of days){d.beforeReceiptsCents=balance-d.outgoingCents;balance=d.beforeReceiptsCents+d.incomingCents;d.closingCents=balance;const low=Math.min(d.beforeReceiptsCents,balance);minimum=Math.min(minimum,low);maximumGap=Math.max(maximumGap,reserve-low);if(low<reserve&&!firstGap)firstGap=d.date}
   const weeks=Array.from({length:13},(_,i)=>{const w=days.slice(i*7,i*7+7);return {start:w[0].date,end:w[6].date,incomingCents:w.reduce((s,d)=>s+d.incomingCents,0),outgoingCents:w.reduce((s,d)=>s+d.outgoingCents,0),closingCents:w[6].closingCents,minimumCents:Math.min(...w.map(d=>Math.min(d.beforeReceiptsCents,d.closingCents)))}});
   return {mode,weeks,firstGap,maximumGapCents:maximumGap,minimumCents:minimum,outside};
  }
  return {...empty('local-cash-scenario',issues),openingCents:opening,reserveCents:reserve,baseline:simulate('baseline'),planned:simulate('planned'),early:simulate('early'),stress:simulate('stress'),opportunities,additionalCount:candidates.length,partial:issues.length>0};
 }

 // Compare a genuinely new order against the existing queue and obligations.
 function newOrderDecision(plan,input,allowed){
  const no=(state)=>({state,canWrite:false,canPromise:false,cashVerified:false});
  if(allowed!==true)return no('forbidden');
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s;
  const money=n=>Number.isSafeInteger(n)&&n>=0&&n<=100000000000,qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
  const o=input?.proposal;
  if(plan?.state!=='local-capacity-simulation'||!Array.isArray(plan.daily)||plan.daily.length>91||!Array.isArray(plan.orders)||!o||!date(input.start)||!date(o.dueDate)||o.dueDate<input.start||!qty(o.pieces)||o.pieces===0||!money(o.receiptCents)||o.receiptCents===0||!['cash','term'].includes(o.paymentMode)||o.paymentMode==='term'&&(!Number.isSafeInteger(o.paymentDays)||o.paymentDays<1||o.paymentDays>365)||input.reviewed!==true||!Array.isArray(input.entries)||!Array.isArray(o.costs)||!o.costs.length||o.costs.length>50||input.newCostsAndReceiptNotIncluded!==true)return no('invalid-proposal');
  if(plan.weeklyTarget===null)return no('unknown-capacity');
  const seen=new Set(),days=plan.daily.filter(d=>d.date>=input.start).slice().sort((a,b)=>a.date.localeCompare(b.date));
  for(const d of days){if(!date(d.date)||seen.has(d.date)||!qty(d.free))return no('invalid-capacity');seen.add(d.date)}
  if(!days.length)return no('invalid-capacity');
  let remaining=o.pieces,last=null,freeByDue=0;
  for(const d of days){if(d.date<=o.dueDate)freeByDue+=d.free;if(remaining&&d.free){remaining-=Math.min(remaining,d.free);last=d.date}}
  const completion=remaining===0?last:null,withinDue=!!completion&&completion<=o.dueDate;
  const refs=new Set(input.entries.map(e=>e.reference)),costs=[];let costTotal=0;
  for(const c of o.costs){if(typeof c.reference!=='string'||!c.reference.trim()||refs.has(c.reference)||!date(c.date)||c.date<input.start||!money(c.amountCents))return no('invalid-cost');refs.add(c.reference);costTotal+=c.amountCents;if(!Number.isSafeInteger(costTotal))return no('invalid-cost');if(c.amountCents>0)costs.push({reference:c.reference,date:c.date,direction:'out',amountCents:c.amountCents})}
  let ref='hypothetical-new-order';while(refs.has(ref))ref+='-new';
  const key=ref,synthetic={key,client:String(o.client||'Novo cliente'),model:'Novo pedido',pieces:o.pieces,remaining,lastWorkDate:completion,dueDate:o.dueDate,paymentMode:o.paymentMode,paymentDays:o.paymentMode==='term'?o.paymentDays:null,amountCents:o.receiptCents};
  const opts={start:input.start,openingCents:input.openingCents,reserveCents:input.reserveCents,delayDays:input.delayDays,coverageConfirmed:false};
  const base=deliveryCashScenario(plan,{...opts,entries:input.entries,additional:[]},true),candidate=deliveryCashScenario({...plan,orders:[...plan.orders,synthetic]},{...opts,entries:[...input.entries,...costs],additional:completion?[{key,reference:ref,amountCents:o.receiptCents,notAlreadyIncluded:true,earlyAccepted:false}]:[]},true);
  if(base.state!=='local-cash-scenario'||candidate.state!=='local-cash-scenario')return no('invalid-cash');
  return {...no('local-order-decision'),completion,withinDue,freeByDue,remaining,costTotalCents:costTotal,receiptIncluded:!!completion,receiptCents:o.receiptCents,indicativeContributionCents:o.receiptCents-costTotal,baseline:base.baseline,baselineStress:base.stress,withOrder:candidate.planned,withOrderStress:candidate.stress,extraReserveGapCents:candidate.planned.maximumGapCents-base.baseline.maximumGapCents,extraStressGapCents:candidate.stress.maximumGapCents-base.stress.maximumGapCents,issues:[...new Set([...(plan.issues||[]),...(!withinDue?['prazo-nao-cabe']:[]),...(!completion?['recebimento-nao-incluido']:[]),'custos-e-carteira-parciais'])]};
 }

 // Capacity per sequential stage, with explicitly reviewed history and initial WIP.
 function productionStageGoals(input,allowed){
  const empty=(state,issues=[])=>({state,issues,stages:[],days:[],canWrite:false,canPromise:false});
  if(allowed!==true)return empty('forbidden');
  const day=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10),qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
  const start=dt(input?.start),goal=input?.goal,buffer=input?.bufferPercent,stages=input?.stages;
  if(start===null||!qty(goal)||!Number.isSafeInteger(buffer)||buffer<0||buffer>90||!Array.isArray(stages)||stages.length<2||stages.length>10||!Array.isArray(input.closedDates)||input.closedDates.length>31)return empty('invalid-input');
  const closed=new Set();for(const v of input.closedDates){const n=dt(v);if(n===null)return empty('invalid-calendar');closed.add(n)}
  const keys=new Set(),issues=[],result=[];
  for(const [i,s] of stages.entries()){
   const key=id(s?.key),name=id(s?.name);
   if(!key||!name||keys.has(key)||s.manualCapacity!==null&&!qty(s.manualCapacity)||!qty(s.initialWip)||!Array.isArray(s.history)||s.history.length>12||!Array.isArray(s.teams)||s.teams.length>100)return empty('invalid-stage');
   if(i===0&&s.initialWip!==0)return empty('invalid-initial-wip');keys.add(key);
   const dates=new Set(),samples=[];
   for(const h of s.history){const t=dt(h?.week);if(t===null||new Date(t).getUTCDay()!==1||t+6*day>=start||dates.has(t)||!qty(h.pieces))return empty('invalid-history');dates.add(t);if(h.confirmed===true)samples.push(h.pieces)}
   samples.sort((a,b)=>a-b);const average=samples.length?Math.round(samples.reduce((a,b)=>a+b,0)/samples.length):null,conservative=samples.length>=4?samples[Math.floor((samples.length-1)*.25)]:null;
   const basis=s.manualCapacity===null?conservative:conservative===null?s.manualCapacity:Math.min(s.manualCapacity,conservative);
   const teamKeys=new Set(),teams=[];
   for(const t of s.teams){const k=id(t?.key),n=id(t?.name);if(!k||!n||teamKeys.has(k)||!qty(t.capacity))return empty('invalid-team');teamKeys.add(k);teams.push({key:k,name:n,capacity:t.capacity})}
   const teamTotal=teams.reduce((a,t)=>a+t.capacity,0),bounded=teams.length&&basis!==null?Math.min(basis,teamTotal):basis;
   const capacity=bounded===null?null:Math.floor(bounded*(100-buffer)/100);
   if(capacity===null)issues.push('capacidade-desconhecida:'+key);
   if(samples.length<4)issues.push('historico-insuficiente:'+key);
   if(s.initialWip>0&&s.wipConfirmed!==true)issues.push('estoque-em-processo-nao-conferido:'+key);
   result.push({key,name,average,conservative,sampleCount:samples.length,capacity,initialWip:s.wipConfirmed===true?s.initialWip:0,teams,done:0,teamAssigned:0,teamAllocations:[]});
  }
  const workDates=Array.from({length:7},(_,i)=>start+i*day).filter(n=>{const d=new Date(n).getUTCDay();return d!==0&&d!==6&&!closed.has(n)});
  const days=[],unknown=result.some(s=>s.capacity===null);
  // Same-day hand-off is not assumed: upstream work becomes available next working day.
  const wip=result.map(s=>s.initialWip),limits=result.map(s=>s.capacity===null?null:Math.floor(s.capacity*workDates.length/5));
  if(!unknown)for(const [j,date] of workDates.entries()){
   const completed=result.map((s,i)=>{const limit=Math.floor(limits[i]/workDates.length)+(j<limits[i]%workDates.length?1:0),remaining=Math.max(0,goal-s.done);
    return Math.min(limit,remaining,i===0?remaining:wip[i])});
   for(let i=0;i<result.length;i++){const s=result[i];s.done+=completed[i];if(i>0)wip[i]-=completed[i];if(i+1<result.length)wip[i+1]+=completed[i]}
   days.push({date:iso(date),stages:result.map((s,i)=>({key:s.key,pieces:completed[i],wipAfter:wip[i]}))});
  }
  // Largest-remainder proportional division, never over individual stated capacity.
  for(const [i,s] of result.entries()){
   if(unknown||!s.teams.length)continue;
   const limits=s.teams.map(t=>Math.floor(t.capacity*(100-buffer)*workDates.length/500)),sum=limits.reduce((a,b)=>a+b,0);
   const take=Math.min(s.done,sum),shares=s.teams.map((t,i)=>({key:t.key,name:t.name,capacity:limits[i],pieces:sum?Math.floor(take*limits[i]/sum):0,fraction:sum?take*limits[i]%sum:0}));
   let left=take-shares.reduce((a,t)=>a+t.pieces,0);for(const t of shares.slice().sort((a,b)=>b.fraction-a.fraction||a.key.localeCompare(b.key))){if(left&&t.pieces<t.capacity){t.pieces++;left--}}
   s.teamAllocations=shares.map(({fraction,...t})=>t);s.teamAssigned=take-left;
   if(s.teamAssigned<s.done)issues.push('divisao-equipe-incompleta:'+s.key);
  }
  const capacities=result.map((s,i)=>({key:s.key,name:s.name,capacity:limits[i]})),known=capacities.filter(s=>s.capacity!==null);
  const bottleneck=known.length?Math.min(...known.map(s=>s.capacity)):null,final=unknown?null:result.at(-1).done;
  return {...empty('local-stage-goals',issues),goal,workdays:workDates.length,stages:result.map((s,i)=>({...s,periodCapacity:limits[i],simulatedPieces:unknown?null:s.done,remainingGoal:unknown?null:Math.max(0,goal-s.done),endingWip:unknown?null:wip[i]})),days,bottlenecks:unknown?[]:known.filter(s=>s.capacity===bottleneck),simulatedDeliveries:final,goalGap:final===null?null:Math.max(0,goal-final),partial:issues.length>0||unknown};
 }

 // Multiweek sequential flow. Carry WIP forward; never sum output of successive sectors as finished pieces.
 function multiweekStageFlow(input,allowed){
  const no=(state,issues=[])=>({state,issues,weeks:[],canWrite:false,canPromise:false});
  if(allowed!==true)return no('forbidden');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10),qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
  const start=dt(input?.start),asOf=dt(input?.asOf),targets=input?.weeklyTargets;
  if(start===null||asOf===null||asOf>start||!Array.isArray(targets)||!targets.length||targets.length>13||targets.some(n=>!qty(n))||!Array.isArray(input.stages)||!Array.isArray(input.closedDates)||input.closedDates.length>366)return no('invalid-input');
  const monday=n=>n-((new Date(n).getUTCDay()+6)%7)*D;
  if(input.stages.some(s=>!Array.isArray(s?.history)||s.history.some(h=>dt(h?.week)===null||dt(h.week)+6*D>=monday(asOf))))return no('future-history');
  const closed=new Set();for(const d of input.closedDates){const n=dt(d);if(n===null)return no('invalid-calendar');closed.add(n)}
  const base=productionStageGoals({...input,goal:0,closedDates:[]},true);
  if(base.state!=='local-stage-goals')return no(base.state);
  if(base.stages.some(s=>s.capacity===null))return no('unknown-capacity',base.issues);
  const total=targets.reduce((a,b)=>a+b,0),wip=base.stages.map(s=>s.initialWip),initialWip=wip.reduce((a,b)=>a+b,0),releaseBudget=Math.max(0,total-initialWip),issues=[...base.issues];
  if(initialWip>total)issues.push('estoque-inicial-supera-meta');
  const origin=monday(start),weeks=[],daily=[];let released=0,finished=0,demand=0;
  for(let i=0;i<targets.length;i++){
   const t=origin+i*7*D,stageRows=base.stages.map((s,j)=>({key:s.key,name:s.name,capacity:0,pieces:0,startWip:wip[j],endWip:wip[j],unusedCapacity:0})),before=finished;
   for(let j=0;j<7;j++){
    const n=t+j*D;if(n<start||j>=5||closed.has(n))continue;
    const cap=base.stages.map(s=>Math.floor(s.capacity/5)+(j<s.capacity%5?1:0));
    const done=cap.map((c,k)=>Math.min(c,k===0?releaseBudget-released:wip[k],k===cap.length-1?total-finished:total));
    // No same-day transfer: each stage works only on beginning-of-day WIP.
    for(let k=0;k<done.length;k++){if(k===0)released+=done[k];else wip[k]-=done[k];if(k===done.length-1)finished+=done[k];else wip[k+1]+=done[k];stageRows[k].pieces+=done[k];stageRows[k].capacity+=cap[k]}
    daily.push({date:iso(n),stages:done.map((pieces,k)=>({key:stageRows[k].key,pieces,capacity:cap[k],wipAfter:wip[k]}))});
   }
   demand+=targets[i];
   for(let k=0;k<stageRows.length;k++){stageRows[k].endWip=wip[k];stageRows[k].unusedCapacity=stageRows[k].capacity-stageRows[k].pieces}
   weeks.push({start:iso(t),end:iso(t+6*D),target:targets[i],finished:finished-before,cumulativeTarget:demand,cumulativeFinished:finished,backlog:Math.max(0,demand-finished),ahead:Math.max(0,finished-demand),stages:stageRows});
  }
  const endingWip=wip.reduce((a,b)=>a+b,0);
  if(initialWip+released!==finished+endingWip)return no('flow-divergence');
  return {...no('local-multiweek-flow',issues),weeks,daily,totalTarget:total,totalFinished:finished,remainingTarget:Math.max(0,total-finished),initialWip,endingWip,released,partial:issues.length>0,capacityVerified:false};
 }
 // Observe actual events, separately for cuts, external returns and internal completions.
 // Never equate a return date with hours worked, or absence of records with zero capacity.
 function observedThroughput(db,start,allowed){
  const empty=state=>({state,rows:[],weeks:[],issues:[],canWrite:false,capacityVerified:false});
  if(allowed!==true)return empty('forbidden');
  if(!['cuts','factions','production','products','productionLocations'].every(k=>Array.isArray(db?.[k])))return empty('unavailable');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null;
  const asOf=dt(start);if(asOf===null)return empty('invalid-date');const monday=n=>n-((new Date(n).getUTCDay()+6)%7)*D,first=monday(asOf)-12*7*D,end=monday(asOf),iso=n=>new Date(n).toISOString().slice(0,10);
  const index=rows=>{const m=new Map();for(const r of rows.filter(live)){const k=id(r.id);if(k)m.set(k,m.has(k)?null:r)}return m};
  const products=index(db.products),locations=index(db.productionLocations),cuts=index(db.cuts),factions=index(db.factions),production=index(db.production),events=[],issues=[];
  const validQty=n=>Number.isSafeInteger(n)&&n>0&&n<=10000000;
  const issue=(source,recordId,reason)=>issues.push({source,recordId,reason});
  function add(source,recordId,productId,teamId,date,pieces){
   const t=dt(date);if(t===null||!products.get(productId)||!validQty(pieces)){issue(source,recordId,'invalid-event');return}
   if(t<first||t>=end)return;
   events.push({source,productId,productName:id(products.get(productId).name)||productId,teamId,teamName:teamId?id(locations.get(teamId)?.name)||teamId:'Sem equipe identificada',week:iso(monday(t)),pieces});
  }
  for(const c of db.cuts.filter(live)){
   if(c.modelSplitParentV1||c.hiddenByModelSplitV1||!['finalizado','cortado','concluido'].includes(norm(c.status)))continue;
   const k=id(c.id),grade=c.actualCutGrade,models=new Map(),cells=new Set();let total=0,valid=!!k&&cuts.get(k)===c&&Array.isArray(grade)&&grade.length>0;
   if(valid)for(const g of grade){const pid=id(g?.productId||g?.product_id||c.productId),color=id(g?.color),size=id(g?.size),q=g?.qty,cell=JSON.stringify([pid,id(g?.orderId||c.orderId),color,size]);
    if(!products.get(pid)||!color||!size||cells.has(cell)||!Number.isSafeInteger(q)||q<0){valid=false;break}cells.add(cell);total+=q;if(q)models.set(pid,(models.get(pid)||0)+q)}
   if(!valid||!validQty(total)||total!==c.pieces){issue('cut',k,'grade-or-identity');continue}
   for(const [pid,q] of models)add('cut',k,pid,'',c.finishedAt,q);
  }
  // All linked external production rows are excluded from the internal series, including transfers.
  const externalProduction=new Set(db.factions.filter(live).map(f=>id(f.productionId)).filter(Boolean));
  const eventCounts=new Map();for(const f of db.factions.filter(live))for(const h of Array.isArray(f.deliveryHistory)?f.deliveryHistory:[]){const k=id(h?.id);if(k)eventCounts.set(k,(eventCounts.get(k)||0)+1)}
  for(const f of db.factions.filter(live)){
   const k=id(f.id),pid=id(f.productId),team=id(f.productionLocationId||f.factionId),history=f.deliveryHistory;
   if(!Array.isArray(history)||!history.length){if(Number(f.returned)>0)issue('external',k,'return-history-missing');continue}
   if(!k||factions.get(k)!==f||!products.get(pid)||!team||!locations.get(team)||f.transferHistory?.length||!Number.isSafeInteger(f.returned)||!Number.isSafeInteger(f.sent)){issue('external',k,'identity-or-transfer-review');continue}
   const total=history.reduce((n,h)=>n+(validQty(h?.qty)?h.qty:NaN),0);
   if(!Number.isSafeInteger(total)||total!==f.returned||total>f.sent||history.some(h=>!id(h.id)||eventCounts.get(id(h.id))!==1||dt(h.date)===null)){issue('external',k,'return-history-conflict');continue}
   for(const h of history)add('external',k,pid,team,h.date,h.qty);
  }
  for(const p of db.production.filter(live)){
   if(!['finalizado','pronto'].includes(norm(p.stage))||id(p.factionId)||externalProduction.has(id(p.id))||p.sentToFactionAt||p.transferHistory?.length)continue;
   const k=id(p.id),team=id(p.productionLocationId),pid=id(p.productId);
   if(!k||production.get(k)!==p||!team||!locations.get(team)||!validQty(p.done)||!validQty(p.planned)||p.done>p.planned){issue('internal',k,'identity-or-quantity');continue}
   add('internal',k,pid,team,p.finishedAt,p.done);
  }
  const weeks=new Map(),groups=new Map();
  for(const e of events){
   const wk=JSON.stringify([e.source,e.week]),w=weeks.get(wk)||{source:e.source,week:e.week,pieces:0,confirmed:false};w.pieces+=e.pieces;weeks.set(wk,w);
   const k=JSON.stringify([e.source,e.productId,e.teamId]),g=groups.get(k)||{source:e.source,productId:e.productId,productName:e.productName,teamId:e.teamId,teamName:e.teamName,byWeek:new Map()};
   g.byWeek.set(e.week,(g.byWeek.get(e.week)||0)+e.pieces);groups.set(k,g);
  }
  const rows=[...groups.values()].map(({byWeek,...g})=>{const samples=[...byWeek].sort((a,b)=>a[0].localeCompare(b[0])).map(([week,pieces])=>({week,pieces})),total=samples.reduce((n,s)=>n+s.pieces,0);return {...g,samples,total,observedWeeks:samples.length,averageActiveWeek:Math.round(total/samples.length),capacityVerified:false}});
  return {...empty('local-observation'),rows:rows.sort((a,b)=>a.source.localeCompare(b.source)||b.total-a.total),weeks:[...weeks.values()].sort((a,b)=>a.week.localeCompare(b.week)||a.source.localeCompare(b.source)),issues,eventCount:events.length};
 }

 // Lead time is elapsed calendar time for completed, reconciled lots, not labour time.
 function factionLeadTimes(db,asOf,allowed){
  const empty=state=>({state,rows:[],open:[],issues:[],canWrite:false,canPromise:false});
  if(allowed!==true)return empty('forbidden');
  if(!['factions','products','productionLocations'].every(k=>Array.isArray(db?.[k])))return empty('unavailable');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10);
  const end=dt(asOf);if(end===null)return empty('invalid-date');
  const index=rows=>{const m=new Map();for(const r of rows.filter(live)){const k=id(r.id);if(k)m.set(k,m.has(k)?null:r)}return m};
  const factions=index(db.factions),products=index(db.products),locations=index(db.productionLocations),events=new Map(),groups=new Map(),open=[],issues=[];
  const good=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000,band=n=>n<=100?'1–100':n<=300?'101–300':n<=600?'301–600':n<=1000?'601–1.000':'Mais de 1.000';
  const report=(key,reason)=>issues.push({recordId:key,reason});
  for(const f of db.factions.filter(live))for(const h of Array.isArray(f.deliveryHistory)?f.deliveryHistory:[]){const k=id(h?.id);if(k)events.set(k,(events.get(k)||0)+1)}
  for(const f of db.factions.filter(live)){
   const key=id(f.id),pid=id(f.productId),team=id(f.productionLocationId||f.factionId),sent=dt(f.sentAt),status=norm(f.status),history=f.deliveryHistory??[];
   if(!['finalizado','em producao'].includes(status))continue;
   if(!key||factions.get(key)!==f||!products.get(pid)||!locations.get(team)||sent===null||sent>end||!good(f.sent)||!f.sent||!good(f.returned)||f.returned>f.sent||f.transferHistory?.length||!Array.isArray(history)){report(key,'identity-date-or-transfer');continue}
   const valid=history.every(h=>id(h?.id)&&events.get(id(h.id))===1&&dt(h.date)!==null&&dt(h.date)>=sent&&dt(h.date)<=end&&good(h.qty)&&h.qty>0);
   const total=history.reduce((n,h)=>n+(good(h?.qty)?h.qty:NaN),0);
   if(!valid||total!==f.returned){report(key,'return-history-conflict');continue}
   const common={productId:pid,productName:id(products.get(pid).name)||pid,teamId:team,teamName:id(locations.get(team).name)||team,band:band(f.sent)},gkey=JSON.stringify([pid,team,common.band]);
   if(status==='finalizado'){
    const finished=dt(f.finishedAt);
    if(!history.length||total!==f.sent||finished===null||finished<sent||finished>end||Math.max(...history.map(h=>dt(h.date)))!==finished){report(key,'completion-not-reconciled');continue}
    if(finished<end-84*D)continue;
    const first=Math.min(...history.map(h=>dt(h.date))),g=groups.get(gkey)||{...common,samples:[]};g.samples.push({recordId:key,pieces:f.sent,sentAt:iso(sent),finishedAt:iso(finished),firstReturnDays:(first-sent)/D,elapsedDays:(finished-sent)/D});groups.set(gkey,g);
   }else if(total<f.sent){open.push({...common,recordId:key,sentAt:iso(sent),sentPieces:f.sent,returnedPieces:total,remaining:f.sent-total,elapsedDays:(end-sent)/D,dueDate:dt(f.dueDate)!==null?f.dueDate:null,groupKey:gkey})}
  }
  const rows=[...groups].map(([key,g])=>{const days=g.samples.map(s=>s.elapsedDays).sort((a,b)=>a-b),count=days.length,median=count%2?days[(count-1)/2]:(days[count/2-1]+days[count/2])/2;
   return {key,...g,count,averageDays:Math.round(days.reduce((a,b)=>a+b,0)/count*10)/10,medianDays:median,conservativeDays:count>=4?days[Math.ceil(count*.75)-1]:null,maxDays:days.at(-1),confidence:count>=8?'more-observations':count>=4?'limited':'insufficient'};
  }).sort((a,b)=>b.count-a.count||a.productName.localeCompare(b.productName,'pt-BR'));
  const byKey=new Map(rows.map(r=>[r.key,r]));
  return {...empty('local-leadtime-observation'),rows,issues,open:open.map(({groupKey,...o})=>{const h=byKey.get(groupKey),days=h?.conservativeDays??null,reference=days===null?null:dt(o.sentAt)+days*D;return {...o,sampleCount:h?.count??0,referenceDays:days,referenceDate:reference===null?null:iso(reference),pastReference:reference===null?null:reference<end,lateAgainstDue:o.dueDate===null?null:dt(o.dueDate)<end,remainingForecast:null}}).sort((a,b)=>b.elapsedDays-a.elapsedDays)};
 }
 function factionLeadTimePreview(history,input,allowed){
  const empty=state=>({state,referenceDays:null,referenceDate:null,canWrite:false,canPromise:false});
  if(allowed!==true)return empty('forbidden');
  const q=input?.pieces,day=input?.sentAt;
  if(history?.state!=='local-leadtime-observation'||!Number.isSafeInteger(q)||q<1||q>10000000||typeof day!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+'T00:00:00Z'))||new Date(day+'T00:00:00Z').toISOString().slice(0,10)!==day)return empty('invalid-input');
  const band=q<=100?'1–100':q<=300?'101–300':q<=600?'301–600':q<=1000?'601–1.000':'Mais de 1.000';
  const h=history.rows.find(r=>r.productId===id(input.productId)&&r.teamId===id(input.teamId)&&r.band===band);
  if(!h||h.conservativeDays===null)return {...empty('insufficient-history'),band,sampleCount:h?.count??0};
  const t=Date.parse(day+'T00:00:00Z')+h.conservativeDays*86400000;
  return {...empty('historical-reference'),band,sampleCount:h.count,referenceDays:h.conservativeDays,referenceDate:new Date(t).toISOString().slice(0,10),confidence:h.confidence,queueVerified:false};
 }

 // Current workload and hypothetical free capacity; no reassignment or delivery promise.
 function factionQueueScenario(db,input,allowed){
  const empty=(state,issues=[])=>({state,issues,lots:[],weeks:[],canWrite:false,canPromise:false,capacityVerified:false});
  if(allowed!==true)return empty('forbidden');
  if(!['factions','production','productionLocations','products'].every(k=>Array.isArray(db?.[k])))return empty('unavailable');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10);
  const start=dt(input?.start),team=id(input?.teamId),goal=input?.weeklyCapacity,buffer=input?.bufferPercent,horizon=input?.weeks,newPieces=input?.newPieces,extra=input?.additionalCommitted;
  const qty=n=>Number.isSafeInteger(n)&&n>=0&&n<=10000000;
  if(start===null||!team||!qty(goal)||!qty(extra)||!qty(newPieces)||!Number.isSafeInteger(buffer)||buffer<0||buffer>90||!Number.isSafeInteger(horizon)||horizon<1||horizon>13||!Array.isArray(input.closedDates)||input.closedDates.length>366)return empty('invalid-input');
  const index=rows=>{const m=new Map();for(const r of rows.filter(live)){const k=id(r.id);if(k)m.set(k,m.has(k)?null:r)}return m};
  const loc=index(db.productionLocations),products=index(db.products),factions=index(db.factions),production=index(db.production);
  if(!loc.get(team))return empty('invalid-location');
  const matches=r=>[id(r.productionLocationId),id(r.factionId)].includes(team),issues=[],lots=[],linked=new Map(),eventCounts=new Map(),closed=new Set();
  for(const d of input.closedDates){const t=dt(d);if(t===null)return empty('invalid-calendar');closed.add(t)}
  const warn=(key,reason)=>issues.push({recordId:key,reason});
  for(const f of db.factions.filter(live)){
   const pid=id(f.productionId);if(pid){const list=linked.get(pid)||[];list.push(f);linked.set(pid,list)}
   for(const h of Array.isArray(f.deliveryHistory)?f.deliveryHistory:[]){const k=id(h?.id);if(k)eventCounts.set(k,(eventCounts.get(k)||0)+1)}
  }
  function add(source,key,pid,remaining,dueDate){
   if(!remaining)return;
   const date=dt(dueDate);
   if(date===null)warn(key,'prazo-nao-confirmado');
   lots.push({source,key,productId:pid,productName:id(products.get(pid)?.name)||pid||'Não identificado',remaining,dueDate:date===null?null:iso(date),due:date,unallocated:remaining,latePieces:0,lastWorkDate:null});
  }
  for(const f of db.factions.filter(live)){
   if(!matches(f))continue;const key=id(f.id),status=norm(f.status),pid=id(f.productId);
   if(status==='finalizado')continue;
   if(status!=='em producao'||f.transferHistory?.length||!key||factions.get(key)!==f||!products.get(pid)||!qty(f.sent)||!qty(f.returned)||f.returned>f.sent){warn(key,'lote-externo-a-conferir');continue}
   const hist=f.deliveryHistory??[],sent=dt(f.sentAt);
   if(sent===null||sent>start||!Array.isArray(hist)||hist.some(h=>!id(h?.id)||eventCounts.get(id(h.id))!==1||!qty(h.qty)||!h.qty||dt(h.date)===null||dt(h.date)<sent||dt(h.date)>start)||hist.reduce((s,h)=>s+h.qty,0)!==f.returned){warn(key,'retorno-nao-conciliado');continue}
   add('external',key,pid,f.sent-f.returned,f.dueDate);
  }
  const pendingCandidates=[];
  for(const p of db.production.filter(live)){
   if(!matches(p))continue;const key=id(p.id),pid=id(p.productId),stage=norm(p.stage),links=linked.get(key)||[];
   if(['finalizado','pronto'].includes(stage))continue;
   if(!key||production.get(key)!==p||!products.get(pid)||!qty(p.planned)||!qty(p.done)||p.done>p.planned||p.transferHistory?.length||!['em producao','aguardando atribuicao'].includes(stage)){warn(key,'atribuicao-a-conferir');continue}
   if(links.length){
    const f=links.length===1?links[0]:null;
    if(!f||!matches(f)||norm(f.status)!=='em producao'||!qty(f.sent)||!qty(f.returned)||f.sent-f.returned!==p.planned-p.done)warn(key,'vinculo-externo-divergente');
    continue; // never add a production shadow of an external lot
   }
   if(p.sentToFactionAt){warn(key,'envio-sem-lote-vinculado');continue}
   pendingCandidates.push({key,pid,remaining:p.planned-p.done,dueDate:p.factionDueDate||null});
  }
  // Multiple unmatched assignments may represent the same future workload; user reviews separately.
  const pendingPieces=pendingCandidates.reduce((s,p)=>s+p.remaining,0);
  if(pendingPieces>0)warn(team,'atribuicoes-sem-lote-exigem-conciliacao');
  if(input.coverageConfirmed!==true)warn(team,'carteira-nao-conferida');
  if(input.capacityConfirmed!==true)warn(team,'capacidade-nao-conferida');
  const observedPieces=lots.reduce((s,l)=>s+l.remaining,0);
  if(extra)lots.push({source:'manual',key:'additional-reviewed',productId:'',productName:'Outros compromissos informados',remaining:extra,dueDate:null,due:null,unallocated:extra,latePieces:0,lastWorkDate:null});
  // Due-date order; undated commitments still precede the hypothetical new lot.
  lots.sort((a,b)=>(a.due??Infinity)-(b.due??Infinity)||a.key.localeCompare(b.key));
  const weeklyTarget=Math.floor(goal*(100-buffer)/100),dailyBase=Math.floor(weeklyTarget/5),rem=weeklyTarget%5,weeks=[],daily=[];
  let needed=newPieces,firstFree=null,newCompletion=null;
  for(let w=0;w<horizon;w++){
   const from=start+w*7*D,row={start:iso(from),end:iso(from+6*D),capacity:0,existing:0,newPieces:0,free:0};
   for(let i=0;i<7;i++){const t=from+i*D,weekday=new Date(t).getUTCDay();if(weekday===0||weekday===6||closed.has(t))continue;
    let left=dailyBase+(weekday<=rem?1:0);row.capacity+=left;
    for(const l of lots){if(!left)break;const take=Math.min(left,l.unallocated);if(!take)continue;l.unallocated-=take;left-=take;row.existing+=take;l.lastWorkDate=iso(t);if(l.due!==null&&t>l.due)l.latePieces+=take}
    if(left&&firstFree===null)firstFree=iso(t);
    const take=Math.min(left,needed);if(take){needed-=take;left-=take;row.newPieces+=take;if(!needed)newCompletion=iso(t)}
    row.free+=left;daily.push({date:iso(t),free:left});
   }
   weeks.push(row);
  }
  const existingRemaining=lots.reduce((s,l)=>s+l.unallocated,0),latePieces=lots.reduce((s,l)=>s+l.latePieces+(l.due!==null&&l.due<start+horizon*7*D?l.unallocated:0),0);
  return {...empty('local-queue-scenario',issues),teamId:team,teamName:id(loc.get(team).name)||team,observedPieces,pendingPieces,pendingCandidates,additionalCommitted:extra,weeklyTarget,existingRemaining,latePieces,firstFree,newCompletion,newPieces,newUnallocated:needed,weeks,daily,lots:lots.map(({due,...l})=>l),partial:issues.length>0};
 }

 // Combine reviewed queues and comparable historical lot bands; allocate only feasible quantities.
 function distributeFactionOrder(db,input,allowed){
  const empty=(state,issues=[])=>({state,issues,teams:[],allocations:[],allocated:0,canWrite:false,canPromise:false});
  if(allowed!==true)return empty('forbidden');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10);
  const start=dt(input?.start),asOf=dt(input?.asOf),due=dt(input?.dueDate),pieces=input?.pieces,finish=input?.finishBufferDays,pid=id(input?.productId);
  if(start===null||asOf===null||asOf>start||due===null||due<start||!pid||!Number.isSafeInteger(pieces)||pieces<1||pieces>1000000||!Number.isSafeInteger(finish)||finish<0||finish>90||!Array.isArray(input?.teams)||!input.teams.length||input.teams.length>20||!Array.isArray(db?.products)||db.products.filter(p=>live(p)&&id(p.id)===pid).length!==1)return empty('invalid-input');
  const history=factionLeadTimes(db,input.asOf,true);if(history.state!=='local-leadtime-observation')return empty('unavailable');
  const bounds=[[1,100,'1–100'],[101,300,'101–300'],[301,600,'301–600'],[601,1000,'601–1.000'],[1001,1000000,'Mais de 1.000']];
  const deadline=due-finish*D,seen=new Set(),teams=[];
  for(const t of input.teams){
   const key=id(t?.teamId);if(!key||seen.has(key))return empty('invalid-input');seen.add(key);
   const q=factionQueueScenario(db,{teamId:key,start:input.start,weeklyCapacity:t.weeklyCapacity,additionalCommitted:t.additionalCommitted,newPieces:0,bufferPercent:input.bufferPercent,weeks:input.weeks,closedDates:input.closedDates,coverageConfirmed:t.coverageConfirmed,capacityConfirmed:t.capacityConfirmed},true);
   const row={teamId:key,teamName:q.teamName||key,queue:q.state==='local-queue-scenario'?q:null,reason:null,ranges:[]};
   if(q.state!=='local-queue-scenario')row.reason='fila-indisponivel';
   else if(t.compatibilityConfirmed!==true)row.reason='modelo-nao-confirmado';
   else if(q.partial||t.coverageConfirmed!==true||t.capacityConfirmed!==true)row.reason='fila-ou-capacidade-a-conferir';
   else if(!q.firstFree||dt(q.firstFree)>deadline)row.reason='sem-capacidade-ate-prazo';
   else {
    const free=q.daily.filter(d=>dt(d.date)<=deadline&&d.free>0),capacity=free.reduce((s,d)=>s+d.free,0);
    for(const [min,max,band] of bounds){
     const h=history.rows.find(r=>r.productId===pid&&r.teamId===key&&r.band===band);
     if(!h||h.conservativeDays===null||dt(q.firstFree)+h.conservativeDays*D>deadline)continue;
     // Do not extrapolate beyond the largest/smallest actually observed comparable lot.
     const observedMin=Math.min(...h.samples.map(s=>s.pieces)),observedMax=Math.max(...h.samples.map(s=>s.pieces));
     const lo=Math.max(min,observedMin),hi=Math.min(max,observedMax,capacity,pieces);
     if(lo<=hi)row.ranges.push({min:lo,max:hi,days:h.conservativeDays,sampleCount:h.count,band});
    }
    if(!row.ranges.length)row.reason='sem-faixa-historica-e-capacidade-compativeis';
   }
   teams.push(row);
  }
  const eligible=teams.filter(t=>t.ranges.length).sort((a,b)=>a.queue.firstFree.localeCompare(b.queue.firstFree)||a.teamId.localeCompare(b.teamId));
  // Suffix interval DP finds the maximum achievable integer quantity without assuming
  // that a remainder smaller than the minimum observed lot is valid.
  const suffix=Array(eligible.length+1);suffix[eligible.length]=[[0,0]];
  for(let i=eligible.length-1;i>=0;i--){
   const ranges=[[0,0],...eligible[i].ranges.map(r=>[r.min,r.max])],next=[];
   for(const [a,b] of ranges)for(const [c,d] of suffix[i+1])if(a+c<=pieces)next.push([a+c,Math.min(pieces,b+d)]);
   next.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);const merged=[];
   for(const r of next){const last=merged.at(-1);if(last&&r[0]<=last[1]+1)last[1]=Math.max(last[1],r[1]);else merged.push(r)}
   if(merged.length>10000)return empty('scenario-too-complex');suffix[i]=merged;
  }
  let remaining=suffix[0].at(-1)?.[1]??0;const allocated=remaining,allocations=[];
  for(let i=0;i<eligible.length;i++){
   const t=eligible[i];let best=0,range=null;
   for(const r of t.ranges)for(const [lo,hi] of suffix[i+1]){const n=Math.min(r.max,remaining-lo);if(n>=r.min&&n>=remaining-hi&&n>best){best=n;range=r}}
   if(!best)continue;
   let left=best,workDate=null;for(const d of t.queue.daily){if(dt(d.date)>deadline)break;left-=Math.min(left,d.free);if(!left){workDate=d.date;break}}
   if(!workDate||!range)return empty('allocation-inconsistent');
   const returnAt=Math.max(dt(workDate),dt(t.queue.firstFree)+range.days*D);
   allocations.push({teamId:t.teamId,teamName:t.teamName,pieces:best,firstFree:t.queue.firstFree,workCompletion:workDate,referenceReturn:iso(returnAt),deliveryReference:iso(returnAt+finish*D),sampleCount:range.sampleCount,band:range.band});remaining-=best;
  }
  if(remaining!==0)return empty('allocation-inconsistent');
  return {...empty('local-distribution-scenario'),productId:pid,pieces,allocated,unallocated:pieces-allocated,deadline:input.dueDate,finishBufferDays:finish,teams,allocations,referenceDelivery:allocations.length?allocations.map(a=>a.deliveryReference).sort().at(-1):null,partial:allocated!==pieces||teams.some(t=>t.reason),historyIssues:history.issues.length};
 }

 // Walk-forward validation: only lots already returned BEFORE the historical send date
 // may train a prediction. The reconstructed history is not a saved forecast ledger.
 function factionForecastBacktest(db,asOf,allowed){
  const empty=state=>({state,rows:[],summary:null,issues:[],canWrite:false,canPromise:false,autoApply:false});
  if(allowed!==true)return empty('forbidden');
  const history=factionLeadTimes(db,asOf,true);
  if(history.state!=='local-leadtime-observation')return empty(history.state);
  const D=86400000,ms=s=>Date.parse(s+'T00:00:00Z'),iso=n=>new Date(n).toISOString().slice(0,10),p75=a=>a.slice().sort((x,y)=>x-y)[Math.ceil(a.length*.75)-1];
  const aggregate=records=>{
   const n=records.length;if(!n)return {evaluated:0,meanAbsoluteErrorDays:null,meanSignedErrorDays:null,onTimePercent:null,lateCount:0,calibratedOnTimePercent:null,calibratedMeanAbsoluteErrorDays:null,calibratedEvaluated:0,suggestedBufferDays:null};
   const round=v=>Math.round(v*10)/10,lateCount=records.filter(r=>r.errorDays>0).length,calibrated=records.filter(r=>r.calibratedErrorDays!==null);
   return {evaluated:n,meanAbsoluteErrorDays:round(records.reduce((s,r)=>s+Math.abs(r.errorDays),0)/n),meanSignedErrorDays:round(records.reduce((s,r)=>s+r.errorDays,0)/n),onTimePercent:round((n-lateCount)*100/n),lateCount,
    calibratedEvaluated:calibrated.length,calibratedOnTimePercent:calibrated.length?round(calibrated.filter(r=>r.calibratedErrorDays<=0).length*100/calibrated.length):null,
    calibratedMeanAbsoluteErrorDays:calibrated.length?round(calibrated.reduce((s,r)=>s+Math.abs(r.calibratedErrorDays),0)/calibrated.length):null,
    suggestedBufferDays:n>=4?Math.max(0,p75(records.map(r=>r.errorDays))):null};
  };
  const rows=[],all=[];let eligibleLots=0,insufficient=0;
  for(const group of history.rows){
   const samples=group.samples.slice().sort((a,b)=>a.sentAt.localeCompare(b.sentAt)||a.recordId.localeCompare(b.recordId)),records=[];
   eligibleLots+=samples.length;
   for(const lot of samples){
    const sent=ms(lot.sentAt);
    // Strict date boundary: ordering within a day is unknown.
    const training=samples.filter(s=>s.recordId!==lot.recordId&&ms(s.finishedAt)<sent&&ms(s.finishedAt)>=sent-84*D);
    if(training.length<4){insufficient++;continue}
    const baseline=p75(training.map(s=>s.elapsedDays)),actual=lot.elapsedDays;
    // Use only errors whose outcomes were known before this lot was sent.
    const earlier=records.filter(r=>ms(r.actualDate)<sent&&ms(r.actualDate)>=sent-84*D);
    const buffer=earlier.length>=4?Math.max(0,p75(earlier.map(r=>r.errorDays))):null;
    const record={recordId:lot.recordId,sentAt:lot.sentAt,actualDate:lot.finishedAt,pieces:lot.pieces,trainingCount:training.length,priorErrorCount:earlier.length,
     predictedDays:baseline,predictedDate:iso(sent+baseline*D),actualDays:actual,errorDays:actual-baseline,calibratedBufferDays:buffer,
     calibratedDate:buffer===null?null:iso(sent+(baseline+buffer)*D),calibratedErrorDays:buffer===null?null:actual-baseline-buffer};
    records.push(record);all.push(record);
   }
   rows.push({productId:group.productId,productName:group.productName,teamId:group.teamId,teamName:group.teamName,band:group.band,eligibleLots:samples.length,insufficient:samples.length-records.length,...aggregate(records),records});
  }
  // The pooled results are descriptive only. A pooled buffer is never applied across models.
  const summary=aggregate(all);summary.suggestedBufferDays=null;
  return {...empty('local-forecast-backtest'),rows:rows.sort((a,b)=>b.evaluated-a.evaluated||a.productName.localeCompare(b.productName,'pt-BR')),summary:{...summary,eligibleLots,insufficient},issues:history.issues,windowDays:84,method:'walk-forward-prior-completed-lots-only'};
 }

 // Portable append-only journal draft. Cloud persistence/actor authority is not asserted.
 function forecastJournal(db,input,allowed){
  const empty=(state,issues=[])=>({state,issues,entries:[],rows:[],summary:null,canWrite:false,canPromise:false,cloudPersisted:false});
  if(allowed!==true)return empty('forbidden');
  const D=86400000,dt=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?Date.parse(s+'T00:00:00Z'):null,iso=n=>new Date(n).toISOString().slice(0,10);
  const today=dt(input?.asOf),raw=input?.entries,mode=input?.mode;
  if(today===null||!Array.isArray(raw)||raw.length>5000||!['inspect','capture'].includes(mode))return empty('invalid-input');
  const history=factionLeadTimes(db,input.asOf,true);if(history.state!=='local-leadtime-observation')return empty('unavailable');
  const keyOf=e=>JSON.stringify([e.lotId,e.capturedAt]),byKey=new Map(),issues=[];
  const band=q=>q<=100?'1–100':q<=300?'101–300':q<=600?'301–600':q<=1000?'601–1.000':'Mais de 1.000';
  const validQty=n=>Number.isSafeInteger(n)&&n>0&&n<=10000000;
  for(const e of raw){
   const captured=dt(e?.capturedAt),sent=dt(e?.sentAt),due=dt(e?.referenceDate);
   if(!e||e.version!==1||!id(e.lotId)||!id(e.productId)||!id(e.teamId)||captured===null||captured>today||sent===null||sent>captured||due===null||!validQty(e.pieces)||e.band!==band(e.pieces)||!Number.isSafeInteger(e.referenceDays)||e.referenceDays<0||e.referenceDays>3650||due!==sent+e.referenceDays*D||!Array.isArray(e.training)||e.training.length<4||e.training.length>5000)return empty('invalid-journal');
   const seen=new Set(),durations=[],training=[];
   for(const s of e.training){const k=id(s?.lotId),start=dt(s?.sentAt),end=dt(s?.finishedAt);
    if(!k||k===id(e.lotId)||seen.has(k)||start===null||end===null||end<start||end>=captured||end<captured-84*D||!validQty(s.pieces)||band(s.pieces)!==e.band)return empty('invalid-training');
    seen.add(k);durations.push((end-start)/D);training.push({lotId:k,sentAt:s.sentAt,finishedAt:s.finishedAt,pieces:s.pieces});
   }
   durations.sort((a,b)=>a-b);if(durations[Math.ceil(durations.length*.75)-1]!==e.referenceDays)return empty('invalid-reference');
   training.sort((a,b)=>a.lotId.localeCompare(b.lotId));
   const normalized={version:1,lotId:id(e.lotId),productId:id(e.productId),teamId:id(e.teamId),pieces:e.pieces,band:e.band,sentAt:e.sentAt,capturedAt:e.capturedAt,referenceDays:e.referenceDays,referenceDate:e.referenceDate,training};
   const k=keyOf(normalized),prev=byKey.get(k);
   if(prev&&JSON.stringify(prev)!==JSON.stringify(normalized))return empty('journal-conflict');
   byKey.set(k,normalized);
  }
  let added=0;
  if(mode==='capture'){
   if(!Array.isArray(input.lotIds)||input.lotIds.length>500||new Set(input.lotIds.map(id)).size!==input.lotIds.length)return empty('invalid-selection');
   for(const k of input.lotIds.map(id)){
    const lot=history.open.find(x=>x.recordId===k);
    if(!lot){issues.push({lotId:k,reason:'lote-aberto-nao-conciliado'});continue}
    const g=history.rows.find(r=>r.productId===lot.productId&&r.teamId===lot.teamId&&r.band===lot.band),samples=(g?.samples||[]).filter(s=>dt(s.finishedAt)<today&&dt(s.finishedAt)>=today-84*D);
    if(samples.length<4){issues.push({lotId:k,reason:'historico-insuficiente'});continue}
    const days=samples.map(s=>s.elapsedDays).sort((a,b)=>a-b),referenceDays=days[Math.ceil(days.length*.75)-1];
    const e={version:1,lotId:k,productId:lot.productId,teamId:lot.teamId,pieces:lot.sentPieces,band:lot.band,sentAt:lot.sentAt,capturedAt:input.asOf,referenceDays,referenceDate:iso(dt(lot.sentAt)+referenceDays*D),training:samples.map(s=>({lotId:s.recordId,sentAt:s.sentAt,finishedAt:s.finishedAt,pieces:s.pieces})).sort((a,b)=>a.lotId.localeCompare(b.lotId))};
    if(byKey.has(keyOf(e))){if(JSON.stringify(byKey.get(keyOf(e)))!==JSON.stringify(e))issues.push({lotId:k,reason:'previsao-do-dia-ja-existe-preservada'});continue}
    if(byKey.size>=5000)return empty('journal-limit');byKey.set(keyOf(e),e);added++;
   }
  }
  const entries=[...byKey.values()].sort((a,b)=>a.capturedAt.localeCompare(b.capturedAt)||a.lotId.localeCompare(b.lotId));
  const completed=new Map(),open=new Map(history.open.map(o=>[o.recordId,o]));
  for(const g of history.rows)for(const s of g.samples)completed.set(s.recordId,{...s,productId:g.productId,teamId:g.teamId});
  const rows=entries.map(e=>{
   const actual=completed.get(e.lotId),pending=open.get(e.lotId),same=r=>r&&r.productId===e.productId&&r.teamId===e.teamId&&r.sentAt===e.sentAt&&(r.pieces??r.sentPieces)===e.pieces;
   let status='sem-evidencia-atual',actualDate=null,errorDays=null;
   if(actual){if(!same(actual))status='identidade-alterada';else if(dt(actual.finishedAt)<=dt(e.capturedAt))status='resultado-ja-conhecido-ou-mesmo-dia';else {status='avaliada';actualDate=actual.finishedAt;errorDays=(dt(actualDate)-dt(e.referenceDate))/D}}
   else if(pending)status=same(pending)?'em-andamento':'identidade-alterada';
   return {...e,status,actualDate,errorDays};
  });
  // Only the first captured forecast per lot contributes to accuracy, avoiding revision bias.
  const first=new Map();for(const r of rows)if(!first.has(r.lotId))first.set(r.lotId,r);
  const evaluated=[...first.values()].filter(r=>r.status==='avaliada'),n=evaluated.length;
  return {...empty('local-forecast-journal'),entries,rows,issues:[...issues,...history.issues],added,summary:{records:entries.length,lots:first.size,evaluated:n,onTimePercent:n?Math.round(evaluated.filter(r=>r.errorDays<=0).length*1000/n)/10:null,meanAbsoluteErrorDays:n?Math.round(evaluated.reduce((s,r)=>s+Math.abs(r.errorDays),0)*10/n)/10:null},format:'hlgb-forecast-journal-v1'};
 }

 // Review note/title identity without treating a sale amount as available cash.
 function orderReceivablesReview(db,input,allowed){
  const empty=(state,issues=[])=>({state,issues,orders:[],titles:[],clients:[],canWrite:false,cashVerified:false,canScheduleReceipts:false});
  if(allowed!==true)return empty('forbidden');
  if(!['orders','projectionInvoices','finance','clients'].every(k=>Array.isArray(db?.[k]))||!Array.isArray(input?.canonicalIds)||!Array.isArray(input?.pendingIds)||input.pendingObserved!==true)return empty('source-unavailable');
  const date=s=>typeof s==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(s)&&Number.isFinite(Date.parse(s+'T00:00:00Z'))&&new Date(s+'T00:00:00Z').toISOString().slice(0,10)===s?s:null;
  const asOf=date(input.asOf);if(!asOf)return empty('invalid-date');
  const cents=v=>{if(typeof v!=='number'&&!(typeof v==='string'&&/^\d+(?:\.\d{1,2})?$/.test(v)))return null;const n=Number(v),c=Math.round(n*100);return Number.isSafeInteger(c)&&c>=0&&c<=100000000000&&Math.abs(n*100-c)<0.00001?c:null};
  const index=rows=>{const m=new Map();for(const r of rows.filter(live)){const k=id(r.id);if(k)m.set(k,m.has(k)?null:r)}return m};
  const orders=index(db.orders),notes=index(db.projectionInvoices),clients=index(db.clients),finance=index(db.finance),pending=new Set(input.pendingIds.map(String)),canonical=new Set(input.canonicalIds.map(id)),issues=[],titles=[],byOrder=new Map(),seenFinance=new Set();
  if(canonical.has('')||canonical.size!==input.canonicalIds.length)return empty('canonical-conflict');
  const blocked=(m,k)=>pending.has(m+'::'+k)||pending.has(m+'|'+k);
  const condition=v=>{const s=norm(v).trim();return /^(a vista|avista)$/.test(s)?'cash':/^(a prazo|prazo|cheque|parcelado|boleto|\d+\s*dias?)$/.test(s)?'term':'unknown'};
  const report=(key,reason)=>issues.push({key,reason});
  const links=new Map();for(const f of db.finance.filter(live)){const k=id(f.projectionInvoiceId);if(k){const a=links.get(k)||[];a.push(f);links.set(k,a)}}
  for(const k of canonical){
   const n=notes.get(k);if(!n){report(k,'nota-a-conferir');continue}
   if(/cancelad|excluid|estornad/.test(norm(n.status)))continue;
   const frows=links.get(k)||[],f=frows.length===1?frows[0]:null,fid=id(f?.id),cid=id(n.clientId),client=clients.get(cid);
   const orderIds=[...new Set([id(n.orderId),...(Array.isArray(n.items)?n.items:[]).map(i=>id(i?.orderId))].filter(Boolean))];
   // A shared note is never apportioned to each order as a whole.
   const total=cents(n.value),paid=cents(n.paid),balance=cents(n.remaining),credits=Array.isArray(n.acertoReturnsV9565)?n.acertoReturnsV9565.filter(x=>!x?.reversedAt).map(x=>cents(x?.value)):[];
   const credit=credits.every(x=>x!==null)?credits.reduce((a,b)=>a+b,0):null,issued=date(n.issueDate||n.date),due=date(n.dueDate),terms=condition(n.terms||n.paymentTerms);
   const validHistory=Array.isArray(n.paymentHistory)&&n.paymentHistory.length? n.paymentHistory.every(x=>cents(x?.value)!==null)&&n.paymentHistory.reduce((a,x)=>a+cents(x.value),0)===paid:true;
   let status='reconciled-local',reason=null;
   if(!f||!fid||finance.get(fid)!==f||seenFinance.has(fid))reason='titulo-ausente-ou-duplicado';
   else if(!cid||!client||id(f.clientId)!==cid||orderIds.some(o=>!orders.get(o)))reason='identidade-cliente-ou-pedido';
   else if(blocked('projectionInvoices',k)||blocked('finance',fid)||blocked('clients',cid)||orderIds.some(o=>blocked('orders',o)))reason='sincronizacao-pendente';
   else if([total,paid,balance,credit].some(x=>x===null)||total<=0||paid+credit+balance!==total||!validHistory||cents(f.value)!==total||cents(f.paid)!==paid||cents(f.remaining)!==balance)reason='saldo-divergente';
   else if(!issued||!due||date(f.dueDate)!==due||date(f.issueDate||f.date)!==issued||terms!==condition(f.paymentTerms)||terms==='unknown'||!['pago','pendente'].includes(norm(n.status))||!['pago','pendente'].includes(norm(f.status))||(norm(n.status)==='pago')!==(balance===0)||(norm(f.status)==='pago')!==(balance===0))reason='data-condicao-ou-status-divergente';
   if(fid)seenFinance.add(fid);
   if(reason){status='review';report(k,reason)}
   const row={noteId:k,titleId:fid||null,clientId:cid||null,clientName:id(client?.name||n.client||n.clientName)||'Sem cliente',orderIds,issued,due,terms,status,reason,totalCents:status==='reconciled-local'?total:null,paidCents:status==='reconciled-local'?paid:null,creditCents:status==='reconciled-local'?credit:null,balanceCents:status==='reconciled-local'?balance:null,overdue:status==='reconciled-local'&&balance>0?due<asOf:null,shared:orderIds.length>1};
   titles.push(row);
   for(const oid of orderIds){const list=byOrder.get(oid)||[];list.push(row);byOrder.set(oid,list)}
  }
  for(const f of db.finance.filter(live))if(!seenFinance.has(id(f.id)))report(id(f.id),'titulo-fora-da-base-canonica');
  const output=[];
  for(const [oid,o] of orders){
   if(!o){report(oid,'pedido-duplicado');continue}if(/cancelad|excluid/.test(norm(o.status)))continue;
   const rows=byOrder.get(oid)||[],own=rows.filter(t=>t.orderIds.length===1&&t.status==='reconciled-local'),cid=id(o.clientId),terms=condition(o.paymentTerms);
   const modes=[...new Set(rows.filter(t=>t.status==='reconciled-local').map(t=>t.terms))];
   const mode=terms!=='unknown'?terms:modes.length===1&&rows.every(t=>t.status==='reconciled-local'&&!t.shared)?modes[0]:'unknown';
   output.push({orderId:oid,number:id(o.orderNumber)||oid,clientName:id(clients.get(cid)?.name||o.client)||'Sem cliente',clientId:cid,terms:mode,termsSource:terms!=='unknown'?'order':mode!=='unknown'?'linked-note-history':'unknown',noteCount:rows.length,sharedNotes:rows.filter(t=>t.shared).length,reviewNotes:rows.filter(t=>t.status==='review').length,exclusiveNoteBalanceCents:own.length?own.reduce((s,t)=>s+t.balanceCents,0):null,orderRemainingCents:null,status:rows.length?'linked-notes':'no-linked-note'});
  }
  const groups=new Map();
  for(const t of titles){if(t.status!=='reconciled-local')continue;const g=groups.get(t.clientId)||{clientId:t.clientId,clientName:t.clientName,noteCount:0,totalCents:0,paidCents:0,balanceCents:0,cashOpenCents:0,termOpenCents:0,overdueCents:0};g.noteCount++;g.totalCents+=t.totalCents;g.paidCents+=t.paidCents;g.balanceCents+=t.balanceCents;g[t.terms==='cash'?'cashOpenCents':'termOpenCents']+=t.balanceCents;if(t.overdue)g.overdueCents+=t.balanceCents;groups.set(t.clientId,g)}
  return {...empty('local-receivables-review',issues),titles,orders:output,clients:[...groups.values()].sort((a,b)=>b.balanceCents-a.balanceCents),coverageVerified:false};
 }

 // Explicit order terms outrank a client-level scenario, never historical note inference.
 function orderPaymentCondition(order,override,clientScenario,allowed){
  const unknown={mode:'unknown',days:null,source:'unknown'};
  if(allowed!==true)return unknown;
  const parse=(mode,days,source)=>mode==='cash'?{mode:'cash',days:0,source}:mode==='term'&&Number.isSafeInteger(days)&&days>0&&days<=365?{mode:'term',days,source}:null;
  if(override&&override.mode!=='inherit')return parse(override.mode,override.days,'order-scenario')||{...unknown,source:'order-scenario'};
  const term=norm(order?.paymentTerms).trim(),m=term.match(/^(\d{1,3})\s*dias?$/),direct=Number.isSafeInteger(order?.paymentDays)?order.paymentDays:null;
  if(/^(a vista|avista)$/.test(term))return parse('cash',0,'order-recorded');
  if(m||/^(a prazo|prazo|cheque|boleto|parcelado)$/.test(term)){
   const days=m?Number(m[1]):direct;
   return parse('term',days,'order-recorded')||{...unknown,source:'order-recorded-incomplete'};
  }
  if(term&&term!=='-')return {...unknown,source:'order-recorded-incomplete'};
  return parse(clientScenario?.mode,clientScenario?.days,'client-scenario')||unknown;
 }

 // Dedicated table transport; never send imported journal files as authenticated captures.
 // The deployment gate must only be enabled after the isolated schema and RLS tests.
 async function forecastCloudJournal(context,input,allowed){
  const empty=(state,extra={})=>({state,entries:[],confirmed:[],unconfirmed:[],canWrite:false,canPromise:false,cloudVerified:false,...extra});
  if(allowed!==true||context?.schemaApproved!==true||typeof context.active!=='function'||typeof context.request!=='function'||typeof context.source!=='function'||typeof context.today!=='function')return empty('unavailable');
  const actor=context.active();if(typeof actor!=='string'||!actor)return empty('forbidden');
  const day=context.today(),same=()=>context.active()===actor&&context.today()===day;
  const table='hlgb_production_forecast_journal',fields='seq,lot_id,captured_on,captured_at,captured_by,forecast';
  const stable=x=>Array.isArray(x)?x.map(stable):x&&typeof x==='object'?Object.fromEntries(Object.keys(x).sort().map(k=>[k,stable(x[k])])):x;
  const equal=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
  const goodRow=r=>r&&Number.isSafeInteger(Number(r.seq))&&Number(r.seq)>0&&typeof r.captured_by==='string'&&r.captured_by.length>0&&typeof r.captured_at==='string'&&Number.isFinite(Date.parse(r.captured_at))&&r.lot_id===r.forecast?.lotId&&r.captured_on===r.forecast?.capturedAt;
  async function load(){
   const rows=[];let cursor=0;
   for(let p=0;p<21;p++){
    if(!same())throw Error('session-changed');
    const batch=await context.request(table+'?select='+fields+'&seq=gt.'+cursor+'&order=seq.asc&limit=250',{method:'GET'});
    if(!same()||!Array.isArray(batch)||batch.length>250)throw Error('read-unconfirmed');
    for(const r of batch){if(!goodRow(r)||Number(r.seq)<=cursor)throw Error('invalid-row');cursor=Number(r.seq);rows.push(r)}
    if(rows.length>5000)throw Error('journal-limit');
    if(batch.length<250)return rows;
   }throw Error('journal-limit');
  }
  const inspect=rows=>forecastJournal(context.source(),{asOf:day,mode:'inspect',entries:rows.map(r=>r.forecast)},true);
  const confirmed=[],unconfirmed=[];
  try{
   if(!same())return empty('session-changed');
   const rows=await load(),before=inspect(rows);if(!same()||before.state!=='local-forecast-journal')return empty('read-unconfirmed');
   if(input?.mode==='read')return empty('cloud-read-confirmed',{entries:before.entries,report:before,cloudVerified:true});
   if(input?.mode!=='capture'||!Array.isArray(input.lotIds)||input.lotIds.length>50||!input.lotIds.length)return empty('invalid-selection');
   const draft=forecastJournal(context.source(),{asOf:day,mode:'capture',entries:before.entries,lotIds:input.lotIds},true);
   if(draft.state!=='local-forecast-journal')return empty('invalid-capture');
   const candidates=draft.entries.filter(e=>!before.entries.some(x=>x.lotId===e.lotId&&x.capturedAt===e.capturedAt));
   for(const e of candidates){
    if(!same())return empty('session-changed',{confirmed,unconfirmed:candidates.filter(x=>!confirmed.includes(x.lotId)).map(x=>x.lotId)});
    // Recheck live evidence immediately before each insert. No UPSERT, UPDATE or DELETE.
    const fresh=forecastJournal(context.source(),{asOf:day,mode:'capture',entries:[],lotIds:[e.lotId]},true);
    if(fresh.state!=='local-forecast-journal'||fresh.entries.length!==1||!equal(fresh.entries[0],e)){unconfirmed.push(e.lotId);continue}
    try{await context.request(table,{method:'POST',headers:{Prefer:'return=representation'},body:JSON.stringify({lot_id:e.lotId,forecast:e})})}catch(_){}
    if(!same())return empty('session-changed',{confirmed,unconfirmed:candidates.filter(x=>!confirmed.includes(x.lotId)).map(x=>x.lotId)});
    try{
     const lookup=await context.request(table+'?select='+fields+'&lot_id=eq.'+encodeURIComponent(e.lotId)+'&captured_on=eq.'+day+'&limit=2',{method:'GET'});
     if(!same())return empty('session-changed',{confirmed,unconfirmed:candidates.filter(x=>!confirmed.includes(x.lotId)).map(x=>x.lotId)});
     if(Array.isArray(lookup)&&lookup.length===1&&goodRow(lookup[0])&&equal(lookup[0].forecast,e))confirmed.push(e.lotId);else unconfirmed.push(e.lotId);
    }catch(_){unconfirmed.push(e.lotId)}
   }
   const after=inspect(await load());if(!same()||after.state!=='local-forecast-journal')return empty('read-unconfirmed',{confirmed,unconfirmed});
   return empty(unconfirmed.length?'partial-cloud-capture':'cloud-capture-confirmed',{entries:after.entries,report:after,confirmed,unconfirmed,issues:draft.issues,cloudVerified:true});
  }catch(_){return empty('read-unconfirmed',{confirmed,unconfirmed})}
 }
 return {multiweekStageFlow,newOrderDecision,forecastCloudJournal,orderPaymentCondition,orderReceivablesReview,forecastJournal,factionForecastBacktest,distributeFactionOrder,factionQueueScenario,factionLeadTimes,factionLeadTimePreview,observedThroughput,productionStageGoals,deliveryCashScenario,deliveryCapacityPlan,gradeAdjustmentPreview,orderMaterialCompatibility,jointCombinationHistory,jointHistory9757,selectedGradePlan,scenarioSummary,recoverJointScenario9910,unpairedModels,compareGradeOptions,jointPrintDraft,discover,combine,workspaceOverview9714,gradeSuggestions,gradeMatches9726,catalogGroups,candidates,weights,cutEvidence,groupEvidence,remnantCoverage9727,materialHistory,materialEstimate,forecastDraft,materialBacktest,materialCostEstimate,prepareRemnantChange,importRemnantDraft9967,modelSignature,planSelection,materialDemand,accessoryDemand9909,orderAccessorySelection9911,preview:(source,input,products,catalog)=>{const valid=fabrics(catalog);if(input?.eligible?.some(x=>!valid.has(id(x.materialId))))throw Error('fabric-not-confirmed');return remnant.preview(source,input,products)}};
});
