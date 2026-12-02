/* Private RH history: append only, no changes to payroll or employee records. */
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory();
 else if(!root.hlgbEmployeeOccurrences9969){const api=factory();root.hlgbEmployeeOccurrences9969=api;api.install(root)}
})(typeof window!=='undefined'?window:null,function(){
 'use strict';
 const table='hlgb_employee_occurrences',fields='id,employee_id,occurred_on,note,created_at,created_by';
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v);
 const date=v=>typeof v==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(v)&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString().slice(0,10)===v;
 const employee=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=128;
 const good=r=>r&&uuid(r.id)&&employee(r.employee_id)&&date(r.occurred_on)&&typeof r.note==='string'&&r.note.length>0&&r.note.length<=2000&&uuid(r.created_by)&&typeof r.created_at==='string'&&Number.isFinite(Date.parse(r.created_at));
 const bucket='hlgb-rh-attachments',maxFile=6291456,extByType={'application/pdf':'pdf','image/jpeg':'jpg','image/png':'png'};
 const fileName=v=>typeof v==='string'&&/^[0-9a-f]{64}\.(pdf|jpg|png)$/.test(v);
 function attachmentSession(ctx){
  const actor=ctx.actor(),active=()=>uuid(actor)&&ctx.actor()===actor&&ctx.allowed()===true;
  const valid=(oid,name)=>uuid(oid)&&fileName(name),url=(oid,name)=>bucket+'/'+oid+'/'+name;
  const equal=(a,b)=>a.length===b.length&&a.every((x,i)=>x===b[i]);
  const state=(status,extra={})=>({status,...extra});
  async function list(oid,offset=0){
   if(!active()||!uuid(oid)||!Number.isSafeInteger(offset)||offset<0||offset>10000)return state('forbidden');
   try{const r=await ctx.request('object/list/'+bucket,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({prefix:oid,limit:21,offset,sortBy:{column:'name',order:'asc'}})});
    const rows=await r.json();if(!active()||!r.ok||!Array.isArray(rows)||rows.length>21||rows.some(x=>!fileName(x?.name))||new Set(rows.map(x=>x.name)).size!==rows.length)return state('unconfirmed');
    return state('loaded',{rows:rows.slice(0,20).map(x=>({name:x.name})),more:rows.length>20});
   }catch(_){return state('unconfirmed')}
  }
  async function get(oid,name){
   if(!active()||!valid(oid,name))throw Error('forbidden');
   const r=await ctx.request('object/authenticated/'+url(oid,name),{method:'GET'});
   if(!active()||!r.ok)throw Error('unconfirmed');
   const bytes=new Uint8Array(await r.arrayBuffer());if(!active()||bytes.length===0||bytes.length>maxFile)throw Error('size');
   const hash=await ctx.digest(bytes);if(!active()||hash!==name.split('.')[0])throw Error('content mismatch');
   return bytes;
  }
  async function save(oid,file){
   if(!active()||!uuid(oid)||!file||!Object.hasOwn(extByType,file.type)||!Number.isSafeInteger(file.size)||file.size<1||file.size>maxFile)return state('invalid');
   try{
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(!active()||bytes.length!==file.size)return state('unconfirmed');
    const ext=extByType[file.type],sig=ext==='pdf'?[37,80,68,70,45]:ext==='jpg'?[255,216,255]:[137,80,78,71,13,10,26,10];
    if(!equal(bytes.slice(0,sig.length),new Uint8Array(sig)))return state('invalid');
    const hash=await ctx.digest(bytes),name=hash+'.'+ext;if(!active()||!valid(oid,name))return state('unconfirmed');
    // Content-addressed path + insert-only Storage policy: retries never create a second copy.
    try{await ctx.request('object/'+url(oid,name),{method:'POST',headers:{'Content-Type':file.type,'x-upsert':'false','cache-control':'0'},body:file})}catch(_){}
    const read=await get(oid,name);return active()&&equal(read,bytes)?state('confirmed',{name}):state('unconfirmed');
   }catch(_){return state('unconfirmed')}
  }
  async function download(oid,name){try{return state('confirmed',{bytes:await get(oid,name)})}catch(_){return state('unconfirmed')}}
  return {list,save,download};
 }
 function session(ctx){
  let busy=false,pending=null;const actor=ctx.actor(),active=()=>uuid(actor)&&ctx.actor()===actor&&ctx.allowed()===true;
  const state=(status,extra={})=>({status,...extra});
  async function verify(){
   const p=pending;if(!active()||!p)return state('unavailable');
   try{const a=await ctx.request(table+'?select='+fields+'&id=eq.'+encodeURIComponent(p.id)+'&limit=2',{method:'GET'});
    if(!active())return state('session-changed');const r=Array.isArray(a)&&a.length===1?a[0]:null;
    if(good(r)&&r.id===p.id&&r.employee_id===p.employee_id&&r.occurred_on===p.occurred_on&&r.note===p.note&&r.created_by===actor){pending=null;return state('confirmed',{row:r})}
   }catch(_){}return state('unconfirmed');
  }
  async function save(input){
   if(busy)return state('busy');if(pending)return state('reconcile-first');if(!active())return state('forbidden');
   const note=typeof input?.note==='string'?input.note.trim():'',pid=input?.employeeId,day=input?.date;
   if(!employee(pid)||!ctx.employeeExists(pid)||ctx.canWriteEmployee?.(pid)===false||!date(day)||day<'1900-01-01'||day>ctx.today()||!note||note.length>2000)return state('invalid');
   const id=ctx.uuid();if(!uuid(id))return state('unavailable');
   busy=true;try{
    if(!active()||!ctx.employeeExists(pid)||ctx.canWriteEmployee?.(pid)===false)return state('forbidden');
    pending={id,employee_id:pid,occurred_on:day,note};
    try{await ctx.request(table,{method:'POST',headers:{Prefer:'return=minimal'},body:JSON.stringify(pending)})}catch(_){}
    if(!active())return state('session-changed');return await verify();
   }finally{busy=false}
  }
  async function reconcile(){if(busy)return state('busy');if(!pending)return state('nothing-pending');busy=true;try{return await verify()}finally{busy=false}}
  async function list(pid,offset=0){
   if(!active()||!employee(pid)||!ctx.employeeExists(pid)||!Number.isSafeInteger(offset)||offset<0||offset>100000)return state('forbidden');
   try{const a=await ctx.request(table+'?select='+fields+'&employee_id=eq.'+encodeURIComponent(pid)+'&order=occurred_on.desc,created_at.desc,id.asc&limit=21&offset='+offset,{method:'GET'});
    if(!active())return state('session-changed');
    if(!Array.isArray(a)||a.length>21||a.some(r=>!good(r)||r.employee_id!==pid)||new Set(a.map(r=>r.id)).size!==a.length)return state('unconfirmed');
    return state('loaded',{rows:a.slice(0,20),more:a.length>20});
   }catch(_){return state('unconfirmed')}
  }
  return {save,reconcile,list,pending:()=>!!pending,busy:()=>busy};
 }
 function install(root){
  const doc=document,hostId='hlgbEmployeeOccurrencesPanel9969';
  const actor=()=>{try{return String(typeof cloudUser!=='undefined'?cloudUser?.id||'':root.cloudUser?.id||'')}catch(_){return ''}};
  const allowed=()=>{try{return root.__HLGB_AUTH_READY===true&&uuid(actor())&&typeof canOpenPage==='function'&&canOpenPage('funcionarios')===true&&canOpenPage('folhaPagamento')===true}catch(_){return false}};
  const rows=()=>{const d=typeof db!=='undefined'?db:root.db,all=Array.isArray(d?.employees)?d.employees:[],live=all.filter(r=>r&&!r.deleted&&!r.deletedAt&&!r.deleted_at&&!r._deleted&&!r.tombstone&&employee(String(r.id??''))),counts=new Map();for(const r of live){const k=String(r.id);counts.set(k,(counts.get(k)||0)+1)}return live.filter(r=>counts.get(String(r.id))===1&&r.active!==false).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR'))};
  const formerRows=()=>{const d=typeof db!=='undefined'?db:root.db,employees=Array.isArray(d?.employees)?d.employees:[],former=Array.isArray(d?.formerEmployees)?d.formerEmployees:[],live=r=>r&&!r.deleted&&!r.deletedAt&&!r.deleted_at&&!r._deleted&&!r.tombstone;const found=new Map(),counts=new Map();for(const r of employees.filter(live)){const k=String(r.id??'');counts.set(k,(counts.get(k)||0)+1);if(r.active===false)found.set(k,r)}const links=new Map();for(const f of former.filter(live)){const k=String(f.employeeId??'');if(employee(k)&&counts.get(k)===1&&found.has(k))links.set(k,{id:k,name:found.get(k).name||f.name||k})}return [...links.values()].sort((a,b)=>String(a.name).localeCompare(String(b.name),'pt-BR'))};
  const historyExists=id=>rows().some(r=>String(r.id)===id)||formerRows().some(r=>r.id===id);
  const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Sao_Paulo',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k)?.value).join('-')};
  const el=(tag,t,host)=>{const x=doc.createElement(tag);x.textContent=t;host.appendChild(x);return x},button=(t,h,fn)=>{const b=el('button',t,h);b.type='button';b.className='secondary';b.onclick=fn;return b};
  let api=null,owner='',generation=0,scheduled=false;
  function clear(reset=false){doc.getElementById(hostId)?.remove();if(reset){generation++;api=null;owner=''}}
  function mount(){
   const archived=doc.getElementById('exFuncionarios')?.classList.contains('active')===true;const page=doc.getElementById(archived?'exFuncionarios':'funcionarios');if(!allowed()||archived&&canOpenPage('exFuncionarios')!==true){clear(true);return}
   if(owner!==actor()){clear(true);owner=actor()}
   if(doc.hidden||!page?.classList.contains('active')){clear();return}
   const previousHost=doc.getElementById(hostId);if(previousHost?.parentNode===page)return;if(previousHost)previousHost.remove();
   const who=owner,g= generation,valid=()=>allowed()&&actor()===who&&generation===g;
   if(!api)api=session({actor,allowed:valid,today,employeeExists:historyExists,canWriteEmployee:id=>rows().some(r=>String(r.id)===id),uuid:()=>root.crypto?.randomUUID?.(),request:(path,opts)=>{if(!valid())throw Error('session');const request=typeof cloudRequest==='function'?cloudRequest:root.cloudRequest;if(typeof request!=='function')throw Error('connection');return request(path,opts)}});
   const s=api,host=el('details','',page);host.id=hostId;host.className='panel';el('summary','Ocorrências e histórico do funcionário',host);
   const visible=()=>valid()&&host.isConnected&&page.classList.contains('active')&&!doc.hidden&&(!archived||canOpenPage('exFuncionarios')===true);
   const attachments=attachmentSession({actor,allowed:visible,digest:async bytes=>Array.from(new Uint8Array(await root.crypto.subtle.digest('SHA-256',bytes)),x=>x.toString(16).padStart(2,'0')).join(''),request:async(path,opts)=>{if(!visible()||typeof cloudEnsureFreshSession!=='function')throw Error('session');await cloudEnsureFreshSession(false);if(!visible()||typeof cloudAccessToken!=='string'||!cloudAccessToken)throw Error('session');return fetch(HLGB_SUPABASE_URL+'/storage/v1/'+path,{...opts,cache:'no-store',headers:{apikey:HLGB_SUPABASE_KEY,Authorization:'Bearer '+cloudAccessToken,...opts.headers}})}});
   el('p','Histórico privado de RH. Não altera salário nem folha. Anotações confirmadas não são apagadas nem editadas por esta tela.',host);
   const label=(t,tag)=>{const l=el('label',t,host),x=el(tag,'',l);l.style.display='block';x.style.cssText='display:block;width:100%;max-width:100%;box-sizing:border-box';return x};
   const select=label('Funcionário','select'),day=label('Data da ocorrência','input'),note=label('Anotação de RH','textarea');select.setAttribute('aria-label','Funcionário da ocorrência');day.type='date';day.value=today();day.max=today();note.maxLength=2000;note.rows=4;
   if(archived){day.parentNode.hidden=true;note.parentNode.hidden=true;el('p','Histórico de ex-funcionários: consulta pelo identificador original. Novas ocorrências são registradas somente no cadastro ativo.',host)}
   const feedback=el('p','',host),history=el('div','',host);feedback.setAttribute('role','status');let busy=false,offset=0,seq=0;
   const say=t=>{if(visible())feedback.textContent=t};
   function options(){const previous=select.value;select.replaceChildren();el('option','Selecione',select).value='';for(const r of (archived?formerRows():rows()))el('option',String(r.name||r.id)+' · ID '+r.id,select).value=String(r.id);select.value=[...select.options].some(o=>o.value===previous)?previous:''}
   function controls(){const locked=busy||s.busy()||s.pending();for(const x of [select,day,note,save])x.disabled=locked;save.disabled=locked||archived;save.hidden=archived;reconcile.disabled=busy||s.busy()||!s.pending();refresh.disabled=busy;if(s.pending()&&!busy)say('Gravação sem confirmação. Confira antes de registrar outra.')}
   async function load(){const pid=select.value,token=++seq;if(!visible())return;history.replaceChildren();if(!pid){el('p','Selecione um funcionário.',history);return}
    el('p','Consultando histórico...',history);const v=await s.list(pid,offset);if(!visible()||token!==seq||select.value!==pid)return;history.replaceChildren();if(v.status!=='loaded'){el('p','Consulta não confirmada. Confira conexão e permissões.',history);return}
    if(!v.rows.length)el('p','Nenhuma ocorrência encontrada nesta página.',history);
    for(const r of v.rows){const card=el('article','',history);card.className='panel';el('strong',r.occurred_on.split('-').reverse().join('/'),card);const text=el('p',r.note,card);text.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';el('p','Registrada em '+new Date(r.created_at).toLocaleString('pt-BR',{timeZone:'America/Sao_Paulo'}),card);
     const d=el('details','',card);el('summary','Anexos privados (PDF e fotos)',d);const out=el('div','',d),msg=el('p','',d);msg.setAttribute('role','status');let pageOffset=0,attachmentBusy=false,seqFiles=0;
     const here=()=>visible()&&card.isConnected&&select.value===pid;
     async function files(){const t=++seqFiles;if(!here())return;out.replaceChildren();el('p','Consultando anexos...',out);const result=await attachments.list(r.id,pageOffset);if(!here()||t!==seqFiles)return;out.replaceChildren();if(result.status!=='loaded'){el('p','Consulta de anexos não confirmada.',out);return}if(!result.rows.length)el('p','Nenhum anexo encontrado nesta página.',out);
      for(const f of result.rows){const b=button('Baixar '+f.name.split('.').pop().toUpperCase()+' · '+f.name.slice(0,8),out,async()=>{if(!here()||attachmentBusy)return;attachmentBusy=true;b.disabled=true;try{const v=await attachments.download(r.id,f.name);if(!here())return;if(v.status!=='confirmed'){msg.textContent='Download não confirmado.';return}const u=URL.createObjectURL(new Blob([v.bytes],{type:'application/octet-stream'})),a=el('a','',doc.body);a.href=u;a.download='ocorrencia-'+f.name;a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(u),5000)}finally{attachmentBusy=false;if(here())b.disabled=false}})}
      if(pageOffset>0)button('Anexos anteriores',out,()=>{pageOffset-=20;files()});if(result.more)button('Mais anexos',out,()=>{pageOffset+=20;files()});
     }
     if(!archived){const input=el('input','',d);input.type='file';input.accept='application/pdf,image/jpeg,image/png';const send=button('Anexar arquivo (até 6 MB)',d,async()=>{if(!here()||attachmentBusy||!input.files?.[0])return;attachmentBusy=true;send.disabled=true;input.disabled=true;msg.textContent='Conferindo anexo...';try{const v=await attachments.save(r.id,input.files[0]);if(!here())return;msg.textContent=v.status==='confirmed'?'Anexo confirmado na nuvem.':v.status==='invalid'?'Arquivo inválido. Use PDF, JPEG ou PNG até 6 MB.':'Não confirmado. Selecionar o mesmo arquivo novamente não cria cópia adicional.';if(v.status==='confirmed'){input.value='';pageOffset=0;files()}}finally{attachmentBusy=false;if(here()){send.disabled=false;input.disabled=false}}})}
     button('Atualizar anexos',d,()=>{pageOffset=0;files()});d.addEventListener('toggle',()=>{if(d.open)files()});
    }
    if(offset>0)button('Anteriores',history,()=>{offset=Math.max(0,offset-20);load()});if(v.more)button('Mais ocorrências',history,()=>{offset+=20;load()});
   }
   async function perform(fn){if(!visible()||busy)return;busy=true;controls();say('Conferindo gravação...');let v;try{v=await fn()}catch(_){v={status:'unconfirmed'}}busy=false;if(!visible())return;
    if(v.status==='confirmed'){select.value=v.row.employee_id;note.value='';say('Ocorrência confirmada na nuvem.');offset=0;load()}else say(v.status==='invalid'?'Confira funcionário, data e anotação.':'Gravação não confirmada. Confira antes de reenviar.');controls()
   }
   const save=button('Registrar ocorrência',host,()=>{if(!visible()||archived||busy||s.pending())return;if(!select.value||!note.value.trim()){say('Selecione funcionário e informe a anotação.');return}if(root.confirm('Registrar esta ocorrência no histórico permanente de RH?'))perform(()=>s.save({employeeId:select.value,date:day.value,note:note.value}))});
   const reconcile=button('Conferir gravação',host,()=>perform(()=>s.reconcile()));
   const refresh=button('Atualizar histórico',host,()=>{if(!visible()||busy)return;options();offset=0;controls();load()});
   select.onchange=()=>{offset=0;load()};host.addEventListener('toggle',()=>{if(host.open&&visible()&&!busy){options();controls();load()}});options();controls();
  }
  const schedule=()=>{if(scheduled)return;scheduled=true;setTimeout(()=>{scheduled=false;mount()},0)};
  doc.addEventListener('click',schedule,true);doc.addEventListener('visibilitychange',mount);root.addEventListener?.('hlgb:logout',()=>clear(true));root.addEventListener?.('hlgb:authenticated',()=>{clear(true);mount()});root.hlgbLazyPersonnel9906?.register?.(schedule);setTimeout(mount,800);
 }
 return {session,attachmentSession,install};
});