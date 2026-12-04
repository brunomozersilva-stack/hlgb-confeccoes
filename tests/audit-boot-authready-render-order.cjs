
'use strict';
const fs=require('fs'),assert=require('assert');
const src=fs.readFileSync('app9240.html','utf8');
function between(a,b){const i=src.indexOf(a),j=src.indexOf(b,i+1);assert(i>=0&&j>i,`trecho não encontrado: ${a}`);return src.slice(i,j)}
const ensure=between('async function hlgbEnsureRecordsOnlineAfterLogin(){','/* ===== fim v91.16 ===== */');
assert(!ensure.includes('renderAll()'),'hlgbEnsureRecordsOnlineAfterLogin não pode renderizar durante a carga pré-auth');
assert(ensure.includes('hlgbStartRealtime();'),'bootstrap deve continuar iniciando Realtime após a carga');
const manual=between('function doLogin(){','async function logout(){');
const manualMark=manual.indexOf('window.hlgbMarkAuthenticated?.();'),manualRender=manual.indexOf('renderAll()');
assert(manualMark>=0&&manualRender>manualMark,'login manual deve marcar authReady antes do primeiro renderAll');
assert(!manual.includes('setTimeout(()=>window.hlgbMarkAuthenticated?.(),0)'),'login manual não pode adiar authReady depois de abrir o app');
const restore=between('if(cloudRestoreStoredAuth()){','}else{sessionLoader.style.display="none";loginScreen.style.display="flex"}');
const restoreMark=restore.indexOf('window.hlgbMarkAuthenticated?.();'),restoreRender=restore.indexOf('renderAll()');
assert(restoreMark>=0&&restoreRender>restoreMark,'restauração deve marcar authReady antes do primeiro renderAll');
assert(!restore.includes('setTimeout(()=>window.hlgbMarkAuthenticated?.(),0)'),'restauração não pode adiar authReady depois de abrir o app');
console.log('PASS boot authReady/render: carga sem render oculto; login manual e restore marcam authReady antes de renderAll.');

const legacy=src.split('\n').find(x=>x.startsWith('renderAll=function(){ensureV8946Data();_v8946RenderAll();'));assert(legacy);assert(!/render(?:EmployeeAdvances|Assets|Stock|Terminations|DefectReturns)\(\)/.test(legacy),'legacy renderAll cannot draw inactive pages');const active=between('function hlgbLowMemoryRenderNowV9240(){','function renderAll(){');assert(active.includes("case 'folhaPagamento': R('renderPayroll');R('renderEmployeeAdvances');R('renderTerminations');break;"));for(const id of ['estoque','inventarioBens','devolucoesDefeitos'])assert(active.includes("case '"+id+"':"));assert(src.includes('if(id==="folhaPagamento"){renderPayroll();renderEmployeeAdvances();renderTerminations();}'));console.log('PASS hidden view render removed; payroll navigation and active refresh retained');

{const dispatcher=between('function hlgbLowMemoryRenderNowV9240(){','function renderAll(){');let calls=[],allowed=true,active={id:'folhaPagamento',querySelector(){return null}};const doc={hidden:false,querySelector(){return active},getElementById(){return null}},win={__HLGB_AUTH_READY:true};const dispatch=new Function('document','window','canOpenPage','hlgbLowMemorySafeV9240',dispatcher+';return hlgbLowMemoryRenderNowV9240')(doc,win,()=>allowed,(name)=>calls.push(name));dispatch();assert.deepEqual(calls,['renderPayroll','renderEmployeeAdvances','renderTerminations','ensurePageSyncButtons']);calls=[];doc.hidden=true;dispatch();assert.equal(calls.length,0);doc.hidden=false;win.__HLGB_AUTH_READY=false;dispatch();assert.equal(calls.length,0);win.__HLGB_AUTH_READY=true;allowed=false;dispatch();assert.equal(calls.length,0);allowed=true;active={id:'dashboard',querySelector(){return null}};dispatch();assert.deepEqual(calls,['renderDash','ensurePageSyncButtons']);assert(src.includes("return window.renderFactionChecklists9198()"));assert(src.includes("panel.querySelector('#planningSearch9176')&&panel.querySelector('#planningResults9176')"));console.log('PASS active-only render, auth/visibility/permissions and canonical checklist routing');}
