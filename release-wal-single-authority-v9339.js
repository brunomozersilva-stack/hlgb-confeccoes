/* HLGB v93.50 — autoridade única do replay WAL + poda somente após confirmação da nuvem.
   Remove WAL apenas quando o mesmo opId ainda está presente e o registro remoto já
   corresponde aos dados locais. Preserva alterações reais, conflitos e substituições.
   v93.49: produção recriada com novo ID pode confirmar WAL antigo somente quando a
   identidade e todos os campos operacionais críticos forem equivalentes. */
(function(){
'use strict';
const V='93.50', DELEGATE_MIN_MS=15000, SCAN_MIN_MS=12000;
const WAL_KEY='hlgb_durable_wal_v1', DB_NAME='hlgb_durable_wal', STORE='entries';
const paymentCheckOnly=document.currentScript?.dataset?.hlgbPaymentCheck==='1';
if(!paymentCheckOnly&&window.HLGB_WAL_SINGLE_AUTHORITY_9339){try{window.hlgbWalSingleAuthority9339?.install?.();window.hlgbWalSingleAuthority9339?.pruneConfirmed?.(true)}catch(e){}return}
if(!paymentCheckOnly)window.HLGB_WAL_SINGLE_AUTHORITY_9339=V;
let original=null,installed=false,calls=0,lastAt='',lastResult=null,reinstalls=0,lastDelegatedAt=0,throttled=0;
let confirmedPruned=0,equivalentProductionPruned=0,lastConfirmedPruneAt='',scanBusy=false,lastScanAt=0,lastScanResult=null;
let scanCursor='',scanActor='',scanEpoch=0;
const sid=v=>String(v??'');
const clone=v=>{try{return structuredClone(v)}catch(e){try{return JSON.parse(JSON.stringify(v))}catch(_){return v}}};
function stamp(){try{const cur=parseFloat(String(window.HLGB_RELEASE_VERSION||'0'))||0;if(cur<93.49){window.HLGB_RELEASE_VERSION=V;const el=document.querySelector('#appShell .logo small');if(el)el.textContent='v'+V}}catch(e){}}
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(!v||typeof v!=='object')return v;const out={};for(const k of Object.keys(v).sort()){if(k==='updatedAt'||k==='updated_at'||k==='revision'||k.startsWith('__'))continue;out[k]=canonical(v[k])}return out}
function sameMeaning(a,b){try{return JSON.stringify(canonical(a))===JSON.stringify(canonical(b))}catch(e){return false}}
function sameScalar(a,b){return JSON.stringify(a??null)===JSON.stringify(b??null)}
function productionIdentity(data){const d=data||{},key=sid(d.cutProductKey),cut=sid(d.cutId),order=sid(d.orderId),product=sid(d.productId);if(!key||!cut||!order||!product)return null;return {key,cut,order,product}}
function sameProductionReplacement(remote,pending){
 const a=productionIdentity(remote),b=productionIdentity(pending);if(!a||!b)return false;
 if(a.key!==b.key||a.cut!==b.cut||a.order!==b.order||a.product!==b.product)return false;
 const critical=['op','product','client','color','size','planned','done','stage','productionLocationId','factionId','date','assignmentSource'];
 return critical.every(k=>sameScalar(remote?.[k],pending?.[k]));
}
function readWal(strict=false){try{const raw=localStorage.getItem(WAL_KEY);if(raw===null)return {version:1,entries:{}};const w=JSON.parse(raw);if(!w||typeof w!=='object'||!w.entries||typeof w.entries!=='object'||Array.isArray(w.entries))throw Error('WAL local inválida');return w}catch(e){if(strict)throw e;return null}}
function writeWal(w){try{const entries=w?.entries&&typeof w.entries==='object'?w.entries:{};w.entries=entries;if(Object.keys(entries).length)localStorage.setItem(WAL_KEY,JSON.stringify(w));else localStorage.removeItem(WAL_KEY);return true}catch(e){return false}}
function actor(){try{return sid(typeof cloudUser!=='undefined'?cloudUser?.id:window.cloudUser?.id??'')}catch(_){return ''}}
function loggedIn(){try{const l=document.getElementById('loginScreen'),a=document.getElementById('appShell');if(!a)return false;if(l&&getComputedStyle(l).display!=='none')return false;return true}catch(e){return false}}
function idbAll(){return new Promise(resolve=>{
 const fail=()=>resolve(null);
 if(typeof indexedDB==='undefined'){fail();return}
 let r;try{r=indexedDB.open(DB_NAME)}catch(e){fail();return}
 r.onupgradeneeded=()=>{try{r.transaction.abort()}catch(e){};fail()};
 r.onerror=r.onblocked=fail;
 r.onsuccess=()=>{const d=r.result;try{
  if(!d.objectStoreNames.contains(STORE)){d.close();fail();return}
  const tx=d.transaction(STORE,'readonly'),g=tx.objectStore(STORE).getAll();
  g.onsuccess=()=>{const out=Array.isArray(g.result)?g.result:null;try{d.close()}catch(_){}resolve(out)};
  g.onerror=tx.onabort=()=>{try{d.close()}catch(_){}fail()};
 }catch(e){try{d.close()}catch(_){}fail()}}
})}
function newerWal(a,b){const ta=Date.parse(a?.updatedAt||a?.createdAt||'')||0,tb=Date.parse(b?.updatedAt||b?.createdAt||'')||0;return tb>ta?b:a}
async function mergedWalEntries(){const w=readWal(true),out={...(w?.entries||{})},rows=await idbAll();if(!Array.isArray(rows))throw Error('Leitura IndexedDB indisponível; WAL preservada');for(const e of rows){const key=sid(e?.key);if(!key)throw Error('Operação IndexedDB sem identidade');out[key]=out[key]?newerWal(out[key],e):e}return out}
/* v94.86: prove full WAL identity again INSIDE the IDB readwrite transaction.
   A matching opId by itself is insufficient if a fresh edit replaced its payload. */
function exactData(v){
 if(Array.isArray(v))return v.map(exactData);
 if(!v||typeof v!=='object')return v;
 const out={};for(const k of Object.keys(v).sort())out[k]=exactData(v[k]);return out
}
function sameOperation(current,expected,key){
 if(!current||!expected)return false;
 return sid(current.key)===sid(key)&&sid(expected.key)===sid(key)&&
  sid(current.module)===sid(expected.module)&&sid(current.id)===sid(expected.id)&&
  sid(current.opId)===sid(expected.opId)&&
  (current.deleted===true)===(expected.deleted===true)&&
  JSON.stringify(exactData(current.data))===JSON.stringify(exactData(expected.data))&&
  JSON.stringify(exactData(current.baseData??null))===JSON.stringify(exactData(expected.baseData??null))&&sid(current.baseUpdatedAt)===sid(expected.baseUpdatedAt)
}
function idbDeleteSame(key,expected,stillAuthorized=()=>true){
 return new Promise(resolve=>{
  if(typeof indexedDB==='undefined'){resolve(false);return}
  let req;try{req=indexedDB.open(DB_NAME)}catch(_){resolve(false);return}
  req.onupgradeneeded=()=>{try{req.transaction.abort()}catch(_){}resolve(false)};
  req.onerror=()=>resolve(false);
  req.onsuccess=()=>{
   const db=req.result;
   try{
    if(!db.objectStoreNames.contains(STORE)){db.close();resolve(false);return}
    const tx=db.transaction(STORE,'readwrite'),store=tx.objectStore(STORE),get=store.get(key);
    let deleted=false;
    get.onsuccess=()=>{
     if(stillAuthorized()&&sameOperation(get.result,expected,key)){store.delete(key);deleted=true}
    };
    tx.oncomplete=()=>{db.close();resolve(deleted)};
    tx.onerror=tx.onabort=()=>{db.close();resolve(false)}
   }catch(_){try{db.close()}catch(_){}resolve(false)}
  }
 })
}
async function confirmRemove(key,expected,stillAuthorized=()=>true){
 if(!stillAuthorized())return false;
 if(!expected?.opId||!expected?.module||expected.id==null)return false;
 let wal;try{wal=readWal(true)}catch(_){return false}const local=wal?.entries?.[key]||null;
 const rows=await idbAll();if(!Array.isArray(rows))return false;
 if(!stillAuthorized())return false;
 const idb=rows.find(x=>sid(x?.key)===sid(key))||null;
 // Existing but divergent copies mean two different intentions: preserve both.
 if(local&&!sameOperation(local,expected,key))return false;
 if(idb&&!sameOperation(idb,expected,key))return false;
 if(!local&&!idb)return false;
 let didDelete=false;
 if(idb){
  if(!await idbDeleteSame(key,expected,stillAuthorized))return false;
  didDelete=true;
 }
 // Re-read localStorage to avoid deleting a later write that arrived during IDB work.
 if(!stillAuthorized())return false;
 let fresh;try{fresh=readWal(true)}catch(_){return false}
 const cur=fresh?.entries?.[key]||null;
 if(cur&&!sameOperation(cur,expected,key))return false;
 if(cur&&sameOperation(cur,expected,key)){
  delete fresh.entries[key];
  if(writeWal(fresh))didDelete=true;
 }
 // If a newer local edit arrived, it remains untouched.
 return didDelete;
}
async function cloudRows(query){
 const req=window.cloudRequest;if(typeof req!=='function')throw new Error('Consulta da nuvem indisponível');
 let timer;
 try{return await Promise.race([Promise.resolve(req(query,{method:'GET'})),new Promise((_,rej)=>{timer=setTimeout(()=>rej(new Error('Timeout conferindo WAL na nuvem')),12000)})])}
 finally{if(timer!=null)clearTimeout(timer)}
}
function validCloudRow9925(row,module,id){return !!row&&sid(row.module)===sid(module)&&sid(row.entity_id)===sid(id)&&!!sid(row.entity_id)&&Number.isSafeInteger(Number(row.revision))&&Number(row.revision)>0&&Object.prototype.hasOwnProperty.call(row,'deleted_at')&&(row.deleted_at===null?!!row.data&&typeof row.data==='object'&&!Array.isArray(row.data):typeof row.deleted_at==='string'&&Number.isFinite(Date.parse(row.deleted_at)))}
async function cloudRow(module,id){const q=`hlgb_records?select=module,entity_id,data,deleted_at,revision,updated_at&module=eq.${encodeURIComponent(sid(module))}&entity_id=eq.${encodeURIComponent(sid(id))}&limit=2`;const out=await cloudRows(q);if(!Array.isArray(out)||out.length>1||(out.length===1&&!validCloudRow9925(out[0],module,id)))throw Error('Resposta remota inválida ou ambígua; WAL preservada');return out.length?out[0]:null}
async function equivalentProductionRow(op){
 if(sid(op?.module)!=='production'||op?.deleted===true)return null;
 const identity=productionIdentity(op?.data);if(!identity)return null;
 const q=`hlgb_records?select=module,entity_id,data,deleted_at,revision,updated_at&module=eq.production&deleted_at=is.null&data->>cutProductKey=eq.${encodeURIComponent(identity.key)}&limit=9`;
 const out=await cloudRows(q);if(!Array.isArray(out)||out.length>8||out.some(row=>!validCloudRow9925(row,'production',row?.entity_id)||row.deleted_at!==null||sid(row.data?.id)!==sid(row.entity_id)||sid(row.data?.cutProductKey)!==identity.key)||new Set(out.map(row=>sid(row.entity_id))).size!==out.length)throw Error('Produção remota ambígua; WAL preservada');
 const matches=out.filter(row=>sid(row.entity_id)!==sid(op.id)&&sameProductionReplacement(row.data,op.data));return matches.length===1?matches[0]:null;
}
// A fila pode conter conflitos permanentes no início. Percorre lotes em ordem
// estável por chave, sem excluir/reenviar nenhuma entrada por posição.
function nextScanBatch(entries,max,cursor){
 const keys=Object.keys(entries).sort(),limit=Math.min(keys.length,Math.max(1,Math.floor(Number(max)||8)));
 if(!keys.length)return [];
 const after=keys.findIndex(k=>k>cursor),start=after<0?0:after;
 return Array.from({length:limit},(_,i)=>{const k=keys[(start+i)%keys.length];return [k,entries[k]]});
}
async function pruneConfirmed(force=false,max=8){
 if(scanBusy||navigator.onLine===false||!loggedIn()||window.__HLGB_AUTH_READY!==true)return {removed:0,skipped:true};
 const owner=actor(),epoch=scanEpoch,stillAuthorized=()=>scanEpoch===epoch&&window.__HLGB_AUTH_READY===true&&loggedIn()&&actor()===owner&&navigator.onLine!==false;
 if(scanActor!==owner){scanActor=owner;scanCursor=''}
 const now=Date.now();if(!force&&now-lastScanAt<SCAN_MIN_MS)return {removed:0,throttled:true};
 // Acquire the scan lock before the first await. Fail closed on unavailable storage.
 scanBusy=true;lastScanAt=now;const removed=[],equivalent=[],kept=[],errors=[],unproven=[];
 try{
  let entries;try{entries=await mergedWalEntries()}catch(e){lastScanResult={removed:0,checked:0,skipped:true,reason:'indexeddb-unavailable',errors:[{error:sid(e?.message||e)}]};return clone(lastScanResult)}
  if(!stillAuthorized())return {removed:0,checked:0,skipped:true,reason:'session-changed'};
  const items=nextScanBatch(entries,max,scanCursor);
  if(!items.length){scanCursor='';lastConfirmedPruneAt=new Date().toISOString();lastScanResult={removed:0,checked:0};return clone(lastScanResult)}
  for(const [key,op] of items){
   if(!stillAuthorized()){kept.push(key);continue}
   scanCursor=key;
   if(!op?.module||op?.id==null){kept.push(key);continue}
   try{
    const row=await cloudRow(op.module,op.id);
    let same=op.deleted===true?!!(row&&row.deleted_at):!!(row&&!row.deleted_at&&sameMeaning(row.data,op.data));
    let replacement=null;
    if(!same&&!row&&sid(op.module)==='production'&&op.deleted!==true){replacement=await equivalentProductionRow(op);same=!!replacement}
    if(same&&sid(op.module)==='routePlans'&&sid(row?.data?.opId||row?.data?.operationId)!==sid(op.opId)){unproven.push({key,reason:'route-content-match-without-remote-operation-receipt'});kept.push(key);continue}
    if(same&&stillAuthorized()&&await confirmRemove(key,op,stillAuthorized)){removed.push(key);if(replacement){equivalent.push({key,replacementId:sid(replacement.entity_id)});equivalentProductionPruned++}}else kept.push(key);
   }catch(e){errors.push({key,error:sid(e?.message||e)});kept.push(key)}
  }
  confirmedPruned+=removed.length;lastConfirmedPruneAt=new Date().toISOString();lastScanResult={removed:removed.length,keys:removed,equivalent,checked:items.length,kept,unproven,errors};
  if(removed.length)console.info('[HLGB] v'+V+' removeu WAL somente após confirmação remota',lastScanResult);
  return clone(lastScanResult);
 }finally{scanBusy=false}
}
// Explicit reconciliation of a bounded set of payment identities. No replay,
// no remote writes, no tombstone or equivalent-production shortcut.
async function pruneConfirmedFor(targets){
 if(window.__HLGB_AUTH_READY!==true||scanBusy||window.hlgbWalConfirmedReplay9333?.state?.busy||navigator.onLine===false||!loggedIn())return {removed:0,skipped:true};
 if(!Array.isArray(targets)||!targets.length||targets.length>501||targets.some(x=>!x||!['factionPayments','hubFinanceEntries'].includes(x.module)||!sid(x.id).trim()))throw Error('Identidades de pagamento inválidas');
 const owner=actor(),epoch=scanEpoch,stillAuthorized=()=>scanEpoch===epoch&&window.__HLGB_AUTH_READY===true&&loggedIn()&&actor()===owner&&navigator.onLine!==false&&!window.hlgbWalConfirmedReplay9333?.state?.busy;
 const wanted=new Set(targets.map(x=>x.module+'|'+sid(x.id))),removed=[],kept=[],errors=[];
 scanBusy=true;
 try{
  const items=Object.entries(await mergedWalEntries()).filter(([key])=>wanted.has(key));
  for(const [key,op] of items){
   if(!stillAuthorized()){kept.push(key);continue}
   if(!op||op.deleted===true||sid(op.key)!==key||op.module+'|'+sid(op.id)!==key||!op.opId||!op.data){kept.push(key);continue}
   try{
    const row=await cloudRow(op.module,op.id);
    // Exact payload match, except the same metadata already ignored by the
    // existing authority. Verify row identity and never release a tombstone.
    if(stillAuthorized()&&row&&!row.deleted_at&&sid(row.module)===sid(op.module)&&sid(row.entity_id)===sid(op.id)&&sameMeaning(row.data,op.data)&&await confirmRemove(key,op,stillAuthorized))removed.push(key);
    else kept.push(key);
   }catch(e){errors.push({key,error:sid(e?.message||e)});kept.push(key)}
  }
  confirmedPruned+=removed.length;lastConfirmedPruneAt=new Date().toISOString();
  return {removed:removed.length,checked:items.length,kept,errors};
 }finally{scanBusy=false}
}
async function prunePayroll(){return pruneConfirmed(true,8)}
function install(){
  const replay=window.hlgbWalConfirmedReplay9333;
  const legacy=window.hlgb955FlushSilent;
  if(!replay||typeof replay.run!=='function'||typeof legacy!=='function')return false;
  if(legacy.__hlgb9339){installed=true;return true}
  if(installed)reinstalls++;
  original=legacy;
  const wrapped=async function(){
    calls++;lastAt=new Date().toISOString();
    try{
      await pruneConfirmed(false,8);
      if(replay.state?.busy){lastResult='replay-busy';return false}
      const now=Date.now();
      if(now-lastDelegatedAt<DELEGATE_MIN_MS){throttled++;lastResult='throttled';return false}
      lastDelegatedAt=now;
      const out=await replay.run('legacy-flush-delegated',true);
      const details=clone(replay.state?.lastResult||null);
      lastResult={ok:out===true,details};
      return out;
    }catch(e){lastResult={ok:false,error:sid(e?.message||e)};return false}
  };
  wrapped.__hlgb9339=true;wrapped.__hlgb9339Original=original;
  window.hlgb955FlushSilent=wrapped;installed=true;stamp();return true;
}
function maintain(){install();stamp()}
window.addEventListener('hlgb:logout',()=>{scanEpoch++;scanCursor='';scanActor='';lastScanAt=0});
if(paymentCheckOnly){
 window.hlgbPaymentWalCheck={pruneConfirmedFor};
 return;
}
window.hlgbWalSingleAuthority9339={version:V,status:()=>({installed,calls,lastAt,lastResult,reinstalls,lastDelegatedAt,throttled,delegateMinMs:DELEGATE_MIN_MS,replayVersion:window.hlgbWalConfirmedReplay9333?.version||'',replayBusy:!!window.hlgbWalConfirmedReplay9333?.state?.busy,confirmedPruned,equivalentProductionPruned,lastConfirmedPruneAt,scanBusy,lastScanAt,lastScanResult,scanPolicy:'rotating-key-batches'}),install,maintain,pruneConfirmed,pruneConfirmedFor,prunePayroll,sameProductionReplacement};
[100,400,900,1800,3500,6000,9000,12000,16000,20000].forEach(ms=>setTimeout(maintain,ms));
setTimeout(()=>pruneConfirmed(true,8).then(()=>window.hlgbWalConfirmedReplay9333?.run?.('v9349-after-confirmed-prune',true)).catch(()=>{}),1200);
setTimeout(()=>pruneConfirmed(true,8).then(()=>window.hlgbWalConfirmedReplay9333?.run?.('v9349-late-confirmed-prune',true)).catch(()=>{}),15000);
let tries=0;const t=setInterval(()=>{tries++;maintain();if(tries>=40)clearInterval(t)},500);
window.addEventListener('online',()=>{maintain();pruneConfirmed(true,8).catch(()=>{})});
window.addEventListener('focus',()=>{maintain();pruneConfirmed(false,8).catch(()=>{})});
console.info('[HLGB] v'+V+' autoridade única do WAL ativa com confirmação remota antes da poda');
})();