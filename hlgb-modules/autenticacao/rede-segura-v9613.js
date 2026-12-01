/* HLGB v96.13 — recuperação opcional do erro Safari "Load failed".
   Não contorna credenciais/RLS, não toca IndexedDB/WAL e nunca repete gravações. */
(function(){
'use strict';
const VERSION='96.13';
if(window.hlgbAuthNetwork9613?.version===VERSION)return;
const state={version:VERSION,installs:0,authRetries:0,readRetries:0,authConfirmed:false,lastFailure:null};
const online=()=>typeof navigator==='undefined'||navigator.onLine!==false;
const msg=e=>String(e?.message||'').trim().toLowerCase();
const loadFailed=e=>e?.name==='TypeError'&&msg(e)==='load failed';
const transient=e=>e?.name==='TypeError'&&/^(load failed|failed to fetch|fetch failed|network error|network request failed|networkerror when attempting to fetch resource\.?)$/.test(msg(e));
const delay=ms=>new Promise(r=>setTimeout(r,ms));
function record(stage,e){
 const report={at:new Date().toISOString(),stage,kind:loadFailed(e)?'safari-load-failed':transient(e)?'network-typeerror':'other',
  errorType:String(e?.name||'').slice(0,32),online:online(),authenticatedBeforeFailure:state.authConfirmed};
 state.lastFailure=report;
 try{sessionStorage.setItem('hlgb_auth_network_failure_v9613',JSON.stringify(report))}catch(_){}
}
function chainHas9934(fn,marker){
 const seen=new Set(),todo=[fn];
 while(todo.length){const cur=todo.pop();if(typeof cur!=='function'||seen.has(cur))continue;seen.add(cur);
  if(cur[marker]===true)return true;
  for(const k of ['__original','__hlgb9320Original','__hlgb9306Original','__hlgb9312Original','__hlgb9313Original','__hlgb955Original','__hlgbRecordIntegrityOriginal','__hlgbReliableOriginal','__hlgb9339Original']){try{if(typeof cur[k]==='function')todo.push(cur[k])}catch(_){}}
 }
 return false;
}
function install(){
 const signIn=window.cloudSignIn;
 if(typeof signIn==='function'&&!chainHas9934(signIn,'__hlgbAuthNetwork9613')){
  const wrapped=async function(){
   try{const v=await signIn.apply(this,arguments);state.authConfirmed=true;return v}
   catch(e){
    if(loadFailed(e)&&online()){
     state.authRetries++;await delay(650);
     try{const v=await signIn.apply(this,arguments);state.authConfirmed=true;return v}
     catch(next){record('authentication',next);throw next}
    }
    record('authentication',e);throw e
   }
  };
  wrapped.__original=signIn;wrapped.__hlgbAuthNetwork9613=true;
  window.cloudSignIn=wrapped;state.installs++;
 }
 const request=window.cloudRequest;
 if(typeof request==='function'&&!chainHas9934(request,'__hlgbAuthNetwork9613')){
  const wrapped=async function(path,options){
   const method=String(options?.method||'GET').toUpperCase();
   try{return await request.apply(this,arguments)}
   catch(e){
    if(method==='GET'&&!options?.signal?.aborted&&transient(e)&&online()){
     await delay(650);
     if(options?.signal?.aborted||!online()){record('authenticated-read',e);throw e}
     state.readRetries++;
     try{return await request.apply(this,arguments)}
     catch(next){record('authenticated-read',next);throw next}
    }
    if(method==='GET')record('authenticated-read',e);
    throw e;
   }
  };
  wrapped.__original=request;wrapped.__hlgbAuthNetwork9613=true;
  window.cloudRequest=wrapped;state.installs++;
 }
 return state.installs;
}
window.hlgbAuthNetwork9613={version:VERSION,install,status:()=>({
 version:VERSION,installed:chainHas9934(window.cloudSignIn,'__hlgbAuthNetwork9613')&&chainHas9934(window.cloudRequest,'__hlgbAuthNetwork9613'),
 authRetries:state.authRetries,readRetries:state.readRetries,authConfirmed:state.authConfirmed,lastFailure:state.lastFailure
})};
install();
if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',install,{once:true});
[150,700,2200].forEach(ms=>setTimeout(install,ms));
})();