/* HLGB v93.54 — compatibilidade do vigia de snapshot da folha.
   v99.20: não reconstrói snapshots com base local e não possui polling.
   A autoridade de conciliação financeira v9451 comprova o servidor. */
(function(){
'use strict';
const V='93.54';
if(window.HLGB_PAYROLL_SNAPSHOT_WATCH_9354===V)return;
window.HLGB_PAYROLL_SNAPSHOT_WATCH_9354=V;
let scans=0,recovered=0,pruneRequests=0,lastRecoveredAt='',lastRecoveredId='',lastError='',busy=false,lastAttempt=0;
async function recover(){
 if(window.__HLGB_AUTH_READY!==true)return {reason:'not-authenticated',removed:0};
 const api=window.hlgbHubFinanceWal9451;
 if(typeof api?.reconcile!=='function')return {reason:'authority-unavailable',removed:0};
 if(busy||api.status?.()?.reconcileBusy)return {reason:'busy',removed:0};
 if(lastAttempt&&Date.now()-lastAttempt<30000)return {reason:'cooldown',removed:0};
 busy=true;lastAttempt=Date.now();scans++;pruneRequests++;lastError='';
 try{const r=await api.reconcile('legacy-snapshot-watch');if(r?.error){lastError='Conciliação não confirmada';return {reason:'reconcile-failed',removed:0}}const removed=(Array.isArray(r?.results)?r.results:[]).reduce((n,x)=>n+(x?.ok===true&&!x.removed?.blocked&&Number.isSafeInteger(x.removed?.total)?Math.max(0,x.removed.total):0),0);return {reason:r?.busy?'busy':'delegated',removed}}
 catch(_){lastError='Conciliação não confirmada';return {reason:'reconcile-failed',removed:0}}
 finally{busy=false}
}
function maintain(){return recover()}
function finalRecordGuardInstalled(){try{return window.hlgbHubFinanceWal9451?.status?.()?.recordChainGuard===true}catch(_){return false}}
window.hlgbPayrollSnapshotWatch9354={version:V,recover,maintain,status:()=>({version:V,scans,recovered,pruneRequests,lastRecoveredAt,lastRecoveredId,lastError,busy,recordSaveDelegated:true,snapshotRecoveryDelegated:true,finalRecordGuardInstalled:finalRecordGuardInstalled()})};
// No automatic duplicate reconciliation: the authority already handles boot,
// online, focus and pageshow. Explicit legacy callers retain this API.
console.info('[HLGB] v93.54 vigia delegado à autoridade financeira; sem polling');
})();
