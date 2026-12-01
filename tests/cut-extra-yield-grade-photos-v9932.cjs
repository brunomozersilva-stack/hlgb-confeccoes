'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const src=fs.readFileSync('release-cut-material-usage.js','utf8');
const ctx={window:{},db:{cuts:[],products:[],materials:[]},document:{getElementById:()=>null},console,setTimeout(){}};
vm.createContext(ctx);vm.runInContext(src,ctx);
const api=ctx.window.hlgbCutMaterialUsage;
const data=[{productId:'1',name:'Calcinha',saleUnitPrice:3.5,costUnitPrice:1.1,grade:[{color:'Preto',size:'P',qty:10},{color:'Rubi',size:'M',qty:15}]},{productId:'2',name:'Body',saleUnitPrice:10,costUnitPrice:4,grade:[{color:'Preto',size:'GG',qty:8}]}];
const before=JSON.stringify(data),sum=api.summarizeExtraProducts9932(data);
assert.equal(sum.qty,33);assert.equal(sum.revenue,167.5);assert.equal(sum.cost,59.5);assert.equal(sum.profit,108);assert.equal(sum.products[0].qty,25);assert.equal(sum.products[1].qty,8);assert.equal(JSON.stringify(data),before);
assert.throws(()=>api.summarizeExtraProducts9932([{...data[0],grade:[{color:'Preto',size:'P',qty:1.5}]}]),/inteiras/);
assert.throws(()=>api.summarizeExtraProducts9932([{...data[0],grade:[{color:'',size:'P',qty:1}]}]),/cor e tamanho/);
assert.throws(()=>api.summarizeExtraProducts9932([data[0],data[0]]),/repetido/);
assert.throws(()=>api.summarizeExtraProducts9932([{...data[0],grade:[...data[0].grade,{color:'preto',size:'P',qty:4}]}]),/repetido/);
assert.equal(api.validPhoto9932({name:'folha.jpg',mime:'image/jpeg',base64:'/9j/AA=='}),true);
assert.equal(api.validPhoto9932({name:'folha.svg',mime:'image/svg+xml',base64:'/9j/AA=='}),false);
assert.equal(api.validPhoto9932({name:'folha.jpg',mime:'image/jpeg',base64:'/9j/'+'A'.repeat(250000)}),false);
assert.match(src,/id="hlgbExtraAddProduct9932"/);assert.match(src,/id="hlgbExtraPhotos9932"/);
assert.match(src,/cutExtraYieldPhotos9932:draft.photos/);
assert.match(src,/Number\(proof.revision\)<=attempt.revision/);
// The source-cut save and grade editor must never write the original grade.
const sourceSave=src.slice(src.indexOf('function openSheet(id)'),src.indexOf('function idFromRow(tr)'));
assert(sourceSave.includes('const stamp=new Date().toISOString(),next={...c,'));
assert.doesNotMatch(sourceSave,/originalGrade\s*:|actualCutGrade\s*:/);
// A separate generated child has its own grade; test its identity and immutability in cut-extra-production-flow-v9939.cjs.
const newChild=src.slice(src.indexOf('function extraChild9939('),src.indexOf('function matchesExtraChild9939('));assert.match(newChild,/originalGrade:clone9932\(item.grade\)/);assert.match(newChild,/actualCutGrade:clone9932\(item.grade\)/);
console.log('PASS multiple independent extra product grades, cent totals, limits, image type and cloud readback contract');
