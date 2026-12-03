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

test('after PDF confirmation, the same note accepts payment and updates its finance mirror without replacing PDF',async()=>{
 const acerto=fs.readFileSync('release-acerto-returns-v9565.js','utf8');
 const note={id:'bianca-fixture',value:2916,paid:0,remaining:2916,status:'Pendente',paymentHistory:[]};
 const finance={id:'f',projectionInvoiceId:note.id,value:2916,paid:0,remaining:2916,status:'Pendente'};
 const db={projectionInvoices:[note],finance:[finance],orders:[]},records=new Map(),writes=[],pending=new Set();
 const bytes=new Uint8Array(Buffer.from('%PDF-1.7\n%%EOF'));
 const file={name:'teste.pdf',size:bytes.length,arrayBuffer:async()=>bytes.buffer};
 const win={crypto:webcrypto,db,__HLGB_AUTH_READY:true,addEventListener(){},hlgbWalIdbGuard9536:{probe:async()=>{},ids:()=>pending,status:()=>({readFailed:false})},
 cloudRequest:async query=>{const p=new URLSearchParams(query.split('?')[1]),m=p.get('module').slice(3),id=p.get('entity_id')?.slice(3),n=p.get('data->>projectionInvoiceId')?.slice(3);return [...records.values()].filter(r=>r.module===m&&(!id||r.entity_id===id)&&(!n||r.data.projectionInvoiceId===n));},
 hlgbRecordSaveWithRetry:async(m,id,data)=>{writes.push(m);records.set(m+'|'+id,{module:m,entity_id:id,revision:1,deleted_at:null,data:JSON.parse(JSON.stringify(data))});return {applied:true}}};
 const ctx={window:win,TextEncoder,btoa:x=>Buffer.from(x,'binary').toString('base64'),console:{info(){},warn(){}},setTimeout(){}};
 vm.runInNewContext(code,ctx);vm.runInNewContext(acerto,ctx);
 const pdf=await win.hlgbNoteReceipts9576.save(note.id,file,'');
 assert.equal(win.hlgbNoteReceipts9576.isSaving(note.id),false);
 assert.equal(db.projectionInvoices[0].remaining,2916);
 pending.add('receipts::'+pdf.id); // unrelated attachment WAL cannot block a confirmed financial action.
 const out=await win.hlgbAcertoReturns9565.saveAction('projection',note.id,'payment',{value:2916,date:'2026-12-03',method:'PIX'});
 assert.equal(out.ok,true);assert.equal(out.mirror.ok,true);assert.equal(db.projectionInvoices[0].remaining,0);
 assert.equal(db.finance[0].paid,2916);assert.equal(records.get('receipts|'+pdf.id).data.file.base64,pdf.file.base64);
 assert.deepEqual(writes,['receipts','projectionInvoices','finance']);
 await assert.rejects(win.hlgbAcertoReturns9565.saveAction('projection',note.id,'payment',{value:2916,date:'2026-12-03',method:'PIX'}),/saldo/);
 assert.equal(writes.length,3);
});

test('JPEG and JPG share the same note attachment flow and retain original content and MIME',async()=>{
 const f=fixture(),api=f.create(),bytes=new Uint8Array([255,216,255,224,0,4,0,0,255,217]);
 const file={name:'comprovante.jpeg',size:bytes.length,arrayBuffer:async()=>bytes.buffer};
 const jpeg=await api.save('a',file,'');
 assert.equal(jpeg.file.mime,'image/jpeg');assert.equal(jpeg.file.name,'comprovante.jpeg');
 assert.equal(jpeg.file.base64,Buffer.from(bytes).toString('base64'));
 await f.create().save('a',{...file,name:'comprovante.jpg'},'');
 assert.equal(f.writes.length,1,'renaming identical image does not duplicate receipt');
 const pdf=await api.save('a',f.file,'');assert.equal(pdf.file.mime,'application/pdf');
 assert.equal((await api.list('a')).length,2);
});
test('invalid, truncated, oversized and inconsistent JPEG payloads do not write',async()=>{
 const f=fixture(),api=f.create();
 for(const bytes of [new Uint8Array([60,104,116,109,108]),new Uint8Array([255,216,255,0,0,0])]){
  await assert.rejects(api.save('a',{name:'fake.jpg',size:bytes.length,arrayBuffer:async()=>bytes.buffer},''),/válido/);
 }
 await assert.rejects(api.save('a',{name:'large.jpg',size:751*1024,arrayBuffer:async()=>{throw Error('must not read')}},''),/750 KB/);
 const bytes=new Uint8Array([255,216,255,0,255,217]);
 await assert.rejects(api.save('a',{name:'fake.jpg',size:bytes.length+1,arrayBuffer:async()=>bytes.buffer},''),/válido/);
 assert.equal(f.writes.length,0);
});
test('JPEG preview and download use original image MIME, not PDF',async()=>{
 const bytes=new Uint8Array([255,216,255,224,0,4,0,0,255,217]),urls=[],opened=[],downloads=[];
 const win={__HLGB_AUTH_READY:true,open:url=>{opened.push(url);return {}},addEventListener(){}};
 const ctx={window:win,console:{info(){}},atob:x=>Buffer.from(x,'base64').toString('binary'),Blob,URL:{createObjectURL(blob){urls.push(blob);return 'blob:fixture'},revokeObjectURL(){}},document:{createElement(){return {click(){downloads.push(this.download)},remove(){}}},body:{appendChild(){}}},setTimeout(){}};
 vm.runInNewContext(code,ctx);
 const api=win.hlgbNoteReceipts9576,rec={file:{name:'recibo.jpg',mime:'image/jpeg',base64:Buffer.from(bytes).toString('base64')}};
 api.preview(rec);api.download(rec);
 assert.equal(urls.length,2);assert.equal(urls[0].type,'image/jpeg');assert.equal(urls[1].type,'image/jpeg');assert.equal(downloads[0],'recibo.jpg');
 assert.equal(opened.length,1);
 assert.throws(()=>api.preview({file:{...rec.file,mime:'application/pdf'}}),/inválido/);
});
