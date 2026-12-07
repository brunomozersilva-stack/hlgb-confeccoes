/* Permanent remnant evaluation, independent of the product's legacy editor. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else if(!root.hlgbRemnantCloud9971)root.hlgbRemnantCloud9971=factory()})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const id=v=>String(v??''),validId=v=>typeof v==='string'&&v.length>0&&v.length<=128&&v.trim()===v,uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const stable=v=>Array.isArray(v)?v.map(stable):v&&typeof v==='object'?Object.fromEntries(Object.keys(v).sort().map(k=>[k,stable(v[k])])):v,same=(a,b)=>JSON.stringify(stable(a))===JSON.stringify(stable(b));
 const rev=v=>Number.isSafeInteger(Number(v))&&Number(v)>0&&v!==null;
 function validPolicy(p){return p&&['yes','no','unknown'].includes(p.state)&&typeof p.notes==='string'&&p.notes.length<=500&&Array.isArray(p.eligible)&&p.eligible.length<=50&&(p.state==='yes'||!p.eligible.length)&&new Set(p.eligible.map(e=>e?.productId)).size===p.eligible.length&&p.eligible.every(e=>validId(e?.productId)&&validId(e?.materialId)&&['minWidthMm','minLengthMm'].every(k=>e[k]===null||typeof e[k]==='number'&&Number.isFinite(e[k])&&e[k]>0&&e[k]<=100000)&&['size','color','notes'].every(k=>typeof e[k]==='string'&&e[k].length<=(k==='notes'?500:60)))}
 const validRow=r=>r&&validId(r.product_id)&&rev(r.revision)&&uuid(r.operation_id)&&uuid(r.updated_by)&&validPolicy(r.policy)&&r.refs&&typeof r.refs==='object'&&!Array.isArray(r.refs)&&Object.values(r.refs).every(rev);
 function parseRows(rows){if(!Array.isArray(rows)||rows.length>5000||rows.some(r=>!validRow(r)||typeof r.catalog_current!=='boolean')||new Set(rows.map(r=>r.product_id)).size!==rows.length)throw Error('incomplete policy list');return new Map(rows.map(r=>[r.product_id,r]))}
 // Fetch complete bounded history inventory in stable pages. Do not interpret an incomplete page sequence as an empty catalog.
 async function loadPolicies(ctx){
  const rows=[];for(let offset=0;offset<=5000;offset+=100){if(!ctx.active())throw Error('session');const page=await ctx.request('hlgb_remnant_policy_status?select=*&order=product_id.asc&limit=100&offset='+offset,{method:'GET'});if(!ctx.active()||!Array.isArray(page)||page.length>100)throw Error('coverage');rows.push(...page);if(rows.length>5000)throw Error('scope');if(page.length<100)return parseRows(rows)}throw Error('coverage');
 }
 function referenceKeys(pid,policy){if(!validId(pid)||!validPolicy(policy)||policy.eligible.some(x=>x.productId===pid))throw Error('policy');return [...new Set(['products:'+pid,...policy.eligible.flatMap(e=>['products:'+e.productId,'materials:'+e.materialId])])].sort()}
 function matchesHistory(r,p,actor){return validRow(r)&&r.product_id===p.p_id&&Number(r.revision)===p.p_revision+1&&r.operation_id===p.p_operation&&r.updated_by===actor&&same(r.policy,p.p_policy)&&same(r.refs,p.p_refs)}
 async function prove(ctx,p){if(!ctx.active())return false;try{const a=await ctx.request('hlgb_remnant_policy_history?select=*&operation_id=eq.'+encodeURIComponent(p.p_operation)+'&limit=2',{method:'GET'});return ctx.active()&&Array.isArray(a)&&a.length===1&&matchesHistory(a[0],p,ctx.actor)}catch(_){return false}}
 async function references(ctx,pid,policy){
  const keys=referenceKeys(pid,policy);await ctx.guard(keys);const refs={},groups=new Map();
  for(const key of keys){const pos=key.indexOf(':'),m=key.slice(0,pos),k=key.slice(pos+1);if(!groups.has(m))groups.set(m,[]);groups.get(m).push(k)}
  // PostgREST in-list values must be quoted if they contain reserved punctuation.
  // Keep unusual catalog IDs on the existing exact-id path.
  const verify=(m,k,r)=>{if(!ctx.active()||!r||r.module!==m||r.entity_id!==k||r.deleted_at!==null||id(r.data?.id)!==k||r.data?.active===false||!rev(r.revision)||!ctx.matchLocal(m,k,r))throw Error('catalog changed');refs[m+':'+k]=Number(r.revision)};
  for(const [m,ids] of groups){
   const normal=ids.filter(k=>/^[A-Za-z0-9_-]+$/.test(k)),other=ids.filter(k=>!normal.includes(k));
   for(let i=0;i<normal.length;i+=20){if(!ctx.active())throw Error('session');const batch=normal.slice(i,i+20),rows=await ctx.request('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.'+m+'&entity_id=in.('+batch.map(encodeURIComponent).join(',')+')&limit='+String(batch.length+1),{method:'GET'});if(!Array.isArray(rows)||rows.length!==batch.length||new Set(rows.map(r=>r?.entity_id)).size!==batch.length)throw Error('coverage');for(const k of batch)verify(m,k,rows.find(r=>r?.entity_id===k))}
   for(const k of other){if(!ctx.active())throw Error('session');const rows=await ctx.request('hlgb_records?select=module,entity_id,data,revision,deleted_at&module=eq.'+m+'&entity_id=eq.'+encodeURIComponent(k)+'&limit=2',{method:'GET'});verify(m,k,Array.isArray(rows)&&rows.length===1?rows[0]:null)}
  }
  await ctx.guard(keys);if(!ctx.active())throw Error('session');return refs;
 }
 return {validPolicy,parseRows,loadPolicies,referenceKeys,matchesHistory,prove,references,same};
});