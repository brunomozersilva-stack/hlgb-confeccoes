'use strict';
const test=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),{webcrypto}=require('node:crypto');
const code=fs.readFileSync('release-note-receipts-v9576.js','utf8');
function fixture(){
 const records=[],requests=[],writes=[];let mode='success';
 const bytes=new Uint8Array(Buffer.from('%PDF-1.7\n%%EOF'));
 const file={name:'teste.pdf',size:bytes.length,arrayBuffer:async()=>bytes.buffer};
 function create(){
 const win={crypto:webcrypto,__HLGB_AUTH_READY:true,db:{projectionInvoices:[{id:'a',paymentHistory:[]},{id:'b',paymentHistory:[]}]},
 hlgbWalIdbGuard9536:{probe:async()=>{},ids:()=>[],status:()=>({})},
 cloudRequest:async path=>{requests.push(path);const p=new URLSearchParams(path.split('?')[1]);if(p.has('entity_id'))return records.filter(r=>r.entity_id===p.get('entity_id').slice(3));assert.ok(p.has('data->>projectionInvoiceId'));return records.filter(r=>r.data.projectionInvoiceId===p.get('data->>projectionInvoiceId').slice(3));},
 hlgbRecordSaveWithRetry:async(module,id,row)=>{assert.equal(module,'receipts');writes.push(id);if(mode!=='no-save')records.push({entity_id:id,data:row,deleted_at:null});if(mode!=='success')throw Error('timeout');return {applied:true}}};
 vm.runInNewContext(code,{window:win,TextEncoder,btoa:x=>Buffer.from(x,'binary').toString('base64'),console:{info(){}}});return win.hlgbNoteReceipts9576;
 }
 return {records,requests,writes,file,create,mode:x=>mode=x};
}
test('timeout after remote write is confirmed, same PDF never writes twice across sessions',async()=>{const f=fixture();f.mode('timeout-after-save');const r=await f.create().save('a',f.file,'');assert.match(r.id,/^notepdf-sha256-/);assert.equal(f.records.length,1);await f.create().save('a',f.file,'');assert.equal(f.writes.length,1);assert.ok(f.requests.some(q=>q.includes('data->>projectionInvoiceId=eq.a')));});
test('timeout with no server proof stays unconfirmed and retry uses the same identifier',async()=>{const f=fixture();f.mode('no-save');await assert.rejects(f.create().save('a',f.file,''),/sem confirmação/);assert.equal(f.records.length,0);f.mode('success');await f.create().save('a',f.file,'');assert.equal(f.writes[0],f.writes[1]);assert.equal(f.records.length,1);});
test('same content in two different notes stays separate and note query does not list all records',async()=>{const f=fixture(),api=f.create();await api.save('a',f.file,'');await api.save('b',f.file,'');assert.notEqual(f.writes[0],f.writes[1]);assert.equal((await api.list('a')).length,1);assert.equal((await api.list('b')).length,1);});
