'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('release-production-save-confirm-v9438.js','utf8'),storage=new Map();
const id='prod1',base={id,planned:10,stage:'Corte'},desired={...base,planned:12},server={module:'production',entity_id:id,revision:3,updated_at:'2026-12-01T11:00:00Z',deleted_at:null,data:desired};
let rows=[],reads=0,saves=0,recomputes=0;const snapshots={production:new Map([[id,{revision:2,data:base}]])};
const window={__HLGB_AUTH_READY:false,addEventListener(){},hlgbRecordSnapshots:snapshots,cloudRequest:async path=>{reads++;assert.match(path,/limit=2$/);return rows},db:{production:[{...desired}]},localSaveOnly(){saves++},hlgbRecordPendingStore(){recomputes++}};
const ctx={window,console,structuredClone,navigator:{onLine:true},localStorage:{getItem:k=>storage.get(k)||null,setItem:(k,v)=>storage.set(k,v)},setTimeout,clearTimeout};
vm.createContext(ctx);vm.runInContext(src,ctx);
const api=window.hlgbProductionSaveConfirm9438,verify=(want=desired,b=base,deleted=false)=>api.verifyAndReconcile(id,want,deleted,'test',b);
(async()=>{
 for(const bad of [{...server,module:'orders'},{...server,entity_id:'other'},{...server,revision:0},{...server,revision:2.5},{...server,updated_at:'bad'},{...server,deleted_at:undefined},{...server,data:{...desired,id:'other'}},{...server,revision:1},{...server,data:{...base,planned:99}}]){
  rows=[bad];assert.equal(await verify(),null);assert.equal(api.proofs().at(-1).confirmed,false);
 }
 rows=[{...server,data:{...base,planned:99}}];assert.equal(await verify(base,base),null,'empty delta must not confirm a different server payload');
 rows=[{...server,deleted_at:'invalid'}];assert.equal(await verify(desired,base,true),null);
 rows=[server,server];await assert.rejects(verify(),/ambígua/);assert.equal(api.proofs().at(-1).confirmed,false);
 assert.equal(saves,0);assert.equal(recomputes,0);assert.equal(snapshots.production.get(id).revision,2);
 rows=[{...server,data:{...desired,stage:'Produção'}}];assert.equal((await verify()).applied,true,'nonempty intended change preserved with independent remote edits');
 assert.equal(api.proofs().at(-1).confirmed,true);assert.equal(snapshots.production.get(id).revision,3);assert.equal(saves,1);assert.equal(recomputes,1);
 rows=[{...server,revision:2}];assert.equal(await verify(),null,'older revision cannot replace the newer snapshot');
 assert.equal(snapshots.production.get(id).revision,3);assert.equal(api.proofs().length,reads,'one truthful evidence row per attempted read');
 console.log('PASS remote confirmation rejects wrong identity, invalid revision/time/deletion, ambiguous results, empty delta and older snapshot; real delta remains supported');
})().catch(e=>{console.error(e);process.exitCode=1});
