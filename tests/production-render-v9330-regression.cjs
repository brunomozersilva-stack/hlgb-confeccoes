const fs=require('fs');
const src=fs.readFileSync('release-production-render-fix-v9330.js','utf8');
if(!/const arr=db\.production\.filter/.test(src)) throw new Error('arr não é inicializada na correção v93.30');
if(/renderização\.db\.production/.test(src)) throw new Error('regressão: comentário engolindo código detectada');
if(!/window\.renderProduction=fixedRenderProduction/.test(src)) throw new Error('renderProduction não é substituída pela correção');
console.log('production render v93.30 regression: OK');

// Exercise the actual renderer with a malformed row, preserving valid actions and the source array.
const vm=require('node:vm'),assert=require('node:assert/strict');const el={innerHTML:''},valid={id:1,op:'OP1',planned:10,done:2,stage:'Produção'},db={production:[null,valid,false,'broken']},before=JSON.stringify(db);
const a=src.indexOf('function fixedRenderProduction(){'),b=src.indexOf('function install(){',a);assert.ok(a>=0&&b>a);
const ctx={db,document:{getElementById:id=>id==='productionTable'?el:null},window:{},esc:v=>String(v),table:(heads,rows)=>JSON.stringify(rows)};vm.createContext(ctx);vm.runInContext(src.slice(a,b)+'fixedRenderProduction()',ctx);
assert.match(el.innerHTML,/3 registro\(s\) de produção com formato inválido/);assert.match(el.innerHTML,/OP1/);assert.match(el.innerHTML,/openProductionDestination\(1\)/);assert.match(el.innerHTML,/advanceProd\(1\)/);assert.equal(JSON.stringify(db),before);console.log('PASS malformed production records are reported without breaking valid controls or deleting source');
