/* Noncash account opening and adjustment. Never registers a receipt or modifies notes. */
(function(root,factory){if(typeof module==='object'&&module.exports)module.exports=factory();else if(!root.hlgbClientBalance9972)root.hlgbClientBalance9972=factory(root)})(typeof window!=='undefined'?window:null,function(root){
 'use strict';
 const uuid=v=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v),id=v=>typeof v==='string'&&v.length>0&&v.length<=128&&v.trim()===v;
 const limit=1000000000000,cent=v=>Number.isSafeInteger(v)&&Math.abs(v)<=limit;
 const validAccount=(a,client)=>a&&a.client_id===client&&Number.isSafeInteger(a.revision)&&a.revision>0&&cent(a.independent_cents)&&uuid(a.updated_by);
 function signedMoney(v){const s=String(v??'').trim();if(!/^-?\d{1,10}(?:[,.]\d{1,2})?$/.test(s))return null;const c=Math.round(Number(s.replace(',','.'))*100);return cent(c)?c:null}
 function prepare(client,account,operation,delta,reason,confirmed){
  const text=String(reason??'').trim(),before=account?.independent_cents??0,revision=account?.revision??0;
  if(!id(client)||!uuid(operation)||account!=null&&!validAccount(account,client)||!cent(delta)||!cent(before+delta)||text.length<5||text.length>500||confirmed!==true||account&&delta===0)return null;
  return {p_client:client,p_operation:operation,p_kind:account?'adjustment':'opening',p_revision:revision,p_delta:delta,p_reason:text,p_independent:true};
 }
 const matches=(e,p,actor,before)=>e&&e.operation_id===p.p_operation&&e.client_id===p.p_client&&e.kind===p.p_kind&&e.delta_cents===p.p_delta&&e.reason===p.p_reason&&e.revision_before===p.p_revision&&e.revision_after===p.p_revision+1&&e.before_cents===before&&e.after_cents===before+p.p_delta&&e.recorded_by===actor&&Number.isFinite(Date.parse(e.recorded_at));
 async function prove(ctx,p,before){try{if(!ctx.active())return false;const a=await ctx.request('hlgb_client_balance_events?select=*&operation_id=eq.'+encodeURIComponent(p.p_operation)+'&limit=2',{method:'GET'});return ctx.active()&&Array.isArray(a)&&a.length===1&&matches(a[0],p,ctx.actor,before)}catch(_){return false}}
 const pendingByActor=new Map();
 function mount(host,ctx){
  const {clientId,actor}=ctx;if(!root||!host||!id(clientId)||!uuid(actor)||!ctx.active()||host.querySelector('#hlgbClientBalance9972'))return;
  const active=()=>ctx.active()&&panel.isConnected;
  const writeAllowed=()=>active()&&typeof hlgbRecordCanWrite==='function'&&hlgbRecordCanWrite('clients')===true&&hlgbRecordCanWrite('finance')===true;
  const request=(path,options)=>{if(!active())throw Error('session');const fn=typeof cloudRequest==='function'?cloudRequest:root.cloudRequest;if(typeof fn!=='function')throw Error('connection');return fn(path,options)};
  const el=(t,txt,h)=>{const x=document.createElement(t);x.textContent=txt;h.appendChild(x);return x};
  const panel=el('details','',host);panel.id='hlgbClientBalance9972';panel.className='panel';panel.open=true;el('summary','Saldo independente cadastrado na nuvem',panel);
  el('p','Positivo: cliente deve. Negativo: crédito do cliente. Use somente valores não incluídos nas notas. Abertura e correção não são recebimentos, pagamentos nem lançamentos de caixa.',panel);
  const balance=el('p','Consulte o saldo cadastrado.',panel),history=el('div','',panel),status=el('p','',panel);status.setAttribute('role','status');
  const label=(text,tag)=>{const l=el('label',text,panel),x=el(tag,'',l);l.style.display='block';x.style.cssText='display:block;width:100%;max-width:100%';return x};
  const delta=label('Valor inicial / diferença do ajuste (R$)','input');delta.inputMode='decimal';
  const reason=label('Justificativa documental','textarea');reason.maxLength=500;reason.rows=3;
  const cl=el('label','Confirmo que este valor não repete notas existentes e não representa dinheiro recebido/pago agora.',panel),confirmBox=el('input','',cl);confirmBox.type='checkbox';
  const key=actor+'|'+clientId;let account=null,loaded=false,busy=false,offset=0,epoch=0;
  const pending=()=>pendingByActor.get(key);
  const brl=v=>(v/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
  const button=(text,fn)=>{const b=el('button',text,panel);b.type='button';b.className='secondary';b.onclick=fn;return b};
  function controls(){const p=!!pending();save.disabled=busy||p||!loaded||!writeAllowed();retry.disabled=busy||!p||!writeAllowed();check.disabled=busy||!p;refresh.disabled=busy;use.disabled=busy||!loaded||!account||p;for(const x of [delta,reason,confirmBox])x.disabled=busy||p||!loaded||!writeAllowed()}
  function say(t){if(active())status.textContent=t}
  async function load(){
   const ticket=++epoch;if(!active())return;loaded=false;controls();
   try{
    const a=await request('hlgb_client_accounts?select=*&client_id=eq.'+encodeURIComponent(clientId)+'&limit=2',{method:'GET'});
    const events=await request('hlgb_client_balance_events?select=*&client_id=eq.'+encodeURIComponent(clientId)+'&order=revision_after.desc&limit=21&offset='+offset,{method:'GET'});
    if(!active()||ticket!==epoch)return;
    if(!Array.isArray(a)||a.length>1||a.length===1&&!validAccount(a[0],clientId)||!Array.isArray(events)||events.length>21||events.some(e=>e.client_id!==clientId||!cent(e.delta_cents)||!cent(e.before_cents)||!cent(e.after_cents)||e.before_cents+e.delta_cents!==e.after_cents||!Number.isSafeInteger(e.revision_after)||e.revision_after!==e.revision_before+1||!['opening','adjustment','receipt','receipt_refund'].includes(e.kind)||typeof e.reason!=='string'||!uuid(e.operation_id)))throw Error('invalid ledger');
    const next=a[0]||null;if((!next&&events.length)||(next&&offset===0&&(!events.length||events[0].revision_after!==next.revision||events[0].after_cents!==next.independent_cents)))throw Error('account changed');
    account=next;loaded=true;balance.textContent=account?'Saldo independente confirmado: '+brl(account.independent_cents)+' · revisão '+account.revision:'Nenhum saldo independente cadastrado. Registre a abertura, inclusive zero se necessário.';
    save.textContent=account?'Registrar ajuste de saldo (sem caixa)':'Registrar saldo inicial (sem caixa)';
    history.replaceChildren();el('h4','Histórico de abertura, correções e recebimentos',history);
    for(const e of events.slice(0,20)){const d=el('div','',history);d.className='panel';el('strong',(e.kind==='opening'?'Abertura':e.kind==='receipt'?'Recebimento':e.kind==='receipt_refund'?'Estorno / devolução':'Ajuste')+' · '+brl(e.delta_cents)+' · revisão '+e.revision_after,d);el('p',brl(e.before_cents)+' → '+brl(e.after_cents)+' · '+e.reason,d);el('p','Registrado em '+new Date(e.recorded_at).toLocaleString('pt-BR'),d)}
    if(!events.length)el('p','Sem eventos nesta página.',history);
    for(const [name,change,show] of [['Anteriores',-20,offset>0],['Mais eventos',20,events.length>20]])if(show){const b=el('button',name,history);b.type='button';b.onclick=()=>{if(!busy){offset+=change;load()}}}
    if(pending())say('Existe uma operação sem confirmação. Confira ou repita a MESMA operação; não crie outra.');
   }catch(_){if(active()&&ticket===epoch){loaded=false;balance.textContent='Saldo da nuvem não confirmado. Nenhum valor foi presumido.';history.replaceChildren()}}finally{if(active())controls()}
  }
  async function finish(item,send){
   if(busy||!active()||!item)return;busy=true;controls();say(send?'Registrando operação identificada...':'Conferindo histórico...');
   try{
    if(send){if(!writeAllowed())return;try{await request('rpc/hlgb_record_client_balance_event',{method:'POST',body:JSON.stringify(item.p)})}catch(_){}}
    if(await prove({active,request,actor},item.p,item.before)){
     pendingByActor.delete(key);if(active()){delta.value='';reason.value='';confirmBox.checked=false;offset=0;say('Saldo registrado e confirmado no histórico. Nenhuma entrada ou saída de caixa criada.');await load()}
    }else if(active())say('Operação sem confirmação. Confira ou repita a mesma referência; não lance outro ajuste.');
   }finally{busy=false;if(active())controls()}
  }
  const save=button('Registrar saldo inicial (sem caixa)',()=>{
   if(!writeAllowed()||busy||!loaded||pending())return;const d=signedMoney(delta.value),p=prepare(clientId,account,root.crypto?.randomUUID?.(),d,reason.value,confirmBox.checked);
   if(!p){say('Confira valor, justificativa de 5 a 500 caracteres e declaração de não duplicidade.');return}
   if(!root.confirm('Registrar '+brl(p.p_delta)+' sem movimento financeiro?'))return;
   const item={p,before:account?.independent_cents??0};pendingByActor.set(key,item);finish(item,true);
  });
  const retry=button('Repetir mesma operação',()=>finish(pending(),true)),check=button('Conferir operação',()=>finish(pending(),false)),refresh=button('Consultar saldo e histórico',()=>{if(!busy){offset=0;load()}});
  const use=button('Usar saldo salvo na simulação de recebimento',()=>{
   if(!active()||!loaded||!account||pending())return;const input=host.querySelector('#ca9759-opening'),why=host.querySelector('#ca9759-reason'),independent=host.querySelector('#ca9759-independent');
   if(!input||!why||!independent)return;input.value=(account.independent_cents/100).toFixed(2);why.value='Saldo independente cadastrado · revisão '+account.revision;independent.checked=true;for(const e of [input,why,independent])e.dispatchEvent(new Event('input',{bubbles:true}));say('Saldo cadastrado copiado para simulação. Nenhum recebimento foi registrado.');
  });
  controls();load();
 }
 if(root){const clear=()=>pendingByActor.clear();root.addEventListener?.('hlgb:logout',clear);root.addEventListener?.('hlgb:authenticated',clear)}
 return {signedMoney,prepare,matches,prove,mount};
});