/* HLGB v93.45 — estabilização finita da folha mensal.
   Evita WAL técnico quando a linha consolidada difere da nuvem apenas em updatedAt.
   v99.21: normalização e conciliação delegadas à autoridade final, sem polling.
   Mantém APIs explícitas e fallback de carregamento; não toca alterações reais nem conflitos.
   Patch 2026-10-24: a interceptação de hlgb955ReliableSave foi delegada para a autoridade
   final v93.56, evitando duas camadas com a mesma responsabilidade. */
(function(){
'use strict';
const V='93.45';
if(window.HLGB_PAYROLL_RELIABLE_SAVE_GUARD_9344===V)return;
window.HLGB_PAYROLL_RELIABLE_SAVE_GUARD_9344=V;
const sid=v=>String(v??'');
function nextOriginal(f){return f?.__original||f?.__hlgb9306Original||f?.__originalGradeLink||f?.__hlgb9313Original||f?.__hlgb9312Original||f?.__hlgb9320Original||f?.__hlgbRecordIntegrityOriginal||f?.__hlgb955Original||f?.__hlgb9339Original||null}
function chainHasMarker(fn,marker){let f=fn,n=0,seen=new Set();while(typeof f==='function'&&n++<64&&!seen.has(f)){seen.add(f);if(f?.[marker])return true;f=nextOriginal(f)}return false}
/* Compatibilidade: mantém a API antiga sem criar wrapper duplicado. */
function install(){return chainHasMarker(window.hlgb955ReliableSave,'__hlgbPayrollWalRace9346')}
function stamp(){try{const cur=parseFloat(String(window.HLGB_RELEASE_VERSION||'0'))||0;if(cur<93.45){window.HLGB_RELEASE_VERSION=V;const el=document.querySelector('#appShell .logo small');if(el)el.textContent='v'+V}}catch(e){}}
let settleBusy=false,settleStartedAt='',settleTicks=0,normalizedTimestamps=0,prunedWal=0,settleDone=false,lastSettleError='';
async function settleTick(){
 if(settleBusy||settleDone||window.__HLGB_AUTH_READY!==true)return false;
 const final=window.hlgbPayrollWalRace9346;if(typeof final?.normalizePayrollLocal!=='function')return false;
 settleBusy=true;lastSettleError='';settleStartedAt=new Date().toISOString();
 try{
  settleTicks++;stamp();const normalized=final.normalizePayrollLocal('legacy-settlement');
  if(normalized?.error)throw Error('Normalização delegada não concluída');
  normalizedTimestamps+=Number(normalized?.changed)||0;
  const out=await window.hlgbPayrollMonthWal9334?.prune?.();prunedWal+=Number(out?.removed)||0;
  if(out?.reason==='reconcile-failed'||out?.reason==='busy'||out?.reason==='verified-reconciler-unavailable')return false;
  settleDone=true;return true;
 }catch(e){lastSettleError=sid(e?.message||e);return false}finally{settleBusy=false}
}
function startSettlement(){
 if(settleBusy||settleDone||window.__HLGB_AUTH_READY!==true||typeof window.hlgbPayrollWalRace9346?.normalizePayrollLocal!=='function')return false;
 settleTick().catch(()=>{});return true;
}
function loadFinalGuard(){
 try{
  if(window.hlgbPayrollWalRace9346?.install){window.hlgbPayrollWalRace9346.install();return true}
  if(document.querySelector('script[data-hlgb-payroll-wal-race="9346"]'))return true;
  const s=document.createElement('script');s.src='./release-payroll-wal-race-v9346.js?fresh='+Date.now();s.async=false;s.dataset.hlgbPayrollWalRace='9346';s.onload=()=>window.hlgbPayrollWalRace9346?.install?.();s.onerror=()=>console.warn('[HLGB] v93.56 não carregou a autoridade final da folha');(document.head||document.documentElement).appendChild(s);return true;
 }catch(e){return false}
}
// Normal boot and natural events belong to the final authority. Retain explicit legacy APIs without a second polling loop.
function maintain(){stamp()}
window.hlgbPayrollReliableSaveGuard9344={version:V,install,startSettlement,settle:()=>settleTick(),loadFinalGuard,status:()=>({version:V,reliableSaveDelegated:true,finalGuardInstalled:chainHasMarker(window.hlgb955ReliableSave,'__hlgbPayrollWalRace9346'),settleStartedAt,settleDeadline:'',settlementDelegated:true,settleTicks,normalizedTimestamps,prunedWal,settleDone,settleBusy,lastSettleError,finalGuard:window.hlgbPayrollWalRace9346?.status?.()||null})};
maintain();
/* Fallback tardio: no app normal v93.56 já é carregado pelo parser logo depois deste arquivo.
   Só injeta dinamicamente se a autoridade realmente não apareceu. */
setTimeout(()=>{if(!chainHasMarker(window.hlgb955ReliableSave,'__hlgbPayrollWalRace9346'))loadFinalGuard()},8000);
window.addEventListener('focus',()=>{stamp();if(!chainHasMarker(window.hlgb955ReliableSave,'__hlgbPayrollWalRace9346'))loadFinalGuard()});window.addEventListener('online',()=>{stamp();if(!chainHasMarker(window.hlgb955ReliableSave,'__hlgbPayrollWalRace9346'))loadFinalGuard()});
console.info('[HLGB] v'+V+' estabilização mensal ativa · reliable save delegado para v93.56');
})();