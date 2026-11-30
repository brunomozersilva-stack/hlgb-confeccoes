const fs=require('fs');
const src=fs.readFileSync('release-production-render-fix-v9330.js','utf8');
if(!/const arr=source\.production\.filter/.test(src)) throw new Error('arr não é inicializada na correção v93.30');
if(/renderização\.db\.production/.test(src)) throw new Error('regressão: comentário engolindo código detectada');
if(!/window\.renderProduction=fixedRenderProduction/.test(src)) throw new Error('renderProduction não é substituída pela correção');
console.log('production render v93.30 regression: OK');

// Exercise the actual renderer with a malformed row, preserving valid actions and the source array.
const vm=require('node:vm'),assert=require('node:assert/strict');const el={innerHTML:''},valid={id:1,op:'OP1',planned:10,done:2,stage:'Produção'},db={production:[null,valid,false,'broken']},before=JSON.stringify(db);
const a=src.indexOf('function fixedRenderProduction(){'),b=src.indexOf('function install(){',a);assert.ok(a>=0&&b>a);
const ctx={db,document:{getElementById:id=>id==='productionTable'?el:null},window:{},esc:v=>String(v),table:(heads,rows)=>JSON.stringify(rows)};vm.createContext(ctx);vm.runInContext(src.slice(a,b)+'fixedRenderProduction()',ctx);
assert.match(el.innerHTML,/3 registro\(s\) de produção com formato inválido/);assert.match(el.innerHTML,/OP1/);assert.match(el.innerHTML,/openProductionDestination\(1\)/);assert.match(el.innerHTML,/advanceProd\(1\)/);assert.equal(JSON.stringify(db),before);console.log('PASS malformed production records are reported without breaking valid controls or deleting source');

// Run without global presentation helpers, and with an identifier containing HTML.
const fallback={innerHTML:''},raw={production:[{id:'uuid-123',op:'<script>bad</script>',planned:12,done:1}]};const standalone={window:{db:raw},document:{getElementById:id=>id==='productionTable'?fallback:null}};vm.createContext(standalone);vm.runInContext(src.slice(a,b)+'fixedRenderProduction()',standalone);assert.match(fallback.innerHTML,/<table>/);assert.match(fallback.innerHTML,/&lt;script&gt;bad&lt;\/script&gt;/);assert.match(fallback.innerHTML,/advanceProd\(&quot;uuid-123&quot;\)/);assert.ok(!fallback.innerHTML.includes('<script>'));assert.equal(raw.production.length,1);
const installEnd=src.indexOf('function stamp()',b);const original=function(){};standalone.window.renderProduction=original;vm.runInContext(src.slice(b,installEnd)+'install()',standalone);const first=standalone.window.renderProduction;const later=function(){return first.apply(this,arguments)};later.__original=first;standalone.window.renderProduction=later;vm.runInContext('install()',standalone);assert.equal(standalone.window.renderProduction,later);assert.equal(first.__original,original);console.log('PASS standalone presentation and no reinstallation cycle');

// Numeric legacy IDs and textual IDs must reach all handlers with their original type.
const received=[];const actions={};for(const name of ['viewOrderDetails','openProductionDestination','splitProduction','advanceProd'])actions[name]=id=>received.push([name,id]);
const hostile='id" onclick="bad<&';const actionRows=[{id:7,planned:10,done:0},{id:'007',planned:10,done:0},{id:hostile,planned:10,done:0}];const actionEl={innerHTML:''};const actionCtx={...actions,window:{db:{production:actionRows},splitProduction:actions.splitProduction},document:{getElementById:id=>id==='productionTable'?actionEl:null},getOrderByProduction:p=>({id:p.id})};vm.createContext(actionCtx);vm.runInContext(src.slice(a,b)+'fixedRenderProduction()',actionCtx);
const decode=s=>s.replace(/&quot;|&#39;|&lt;|&gt;|&amp;/g,m=>({'&quot;':'"','&#39;':"'",'&lt;':'<','&gt;':'>','&amp;':'&'}[m]));for(const match of actionEl.innerHTML.matchAll(/onclick="([^"]*)"/g))vm.runInContext(decode(match[1]),actionCtx);assert.deepEqual(received,actionRows.flatMap(p=>Object.keys(actions).map(name=>[name,p.id])));console.log('PASS all four actions preserve numeric and textual IDs, including escaped attributes');

// Boot regression: the visibility finalizer may run immediately when auth becomes ready,
// before the deferred v93.30 boot. Install the corrected function before it is captured.
const bootEl={innerHTML:''},bootDb={production:[{id:1,op:'visible',planned:5,done:0},{id:2,op:'hidden',planned:5,done:0}]};let legacyCalls=0,loginCallback=null,timeoutCalls=0;
const bootWin={db:bootDb,renderProduction(){legacyCalls++;throw new ReferenceError('arr is not defined')},hlgbAfterLogin(fn){loginCallback=fn}};
const bootCtx={window:bootWin,document:{getElementById:id=>id==='productionTable'?bootEl:null},console,setTimeout(){timeoutCalls++;return 1}};vm.createContext(bootCtx);vm.runInContext(src,bootCtx);
assert.equal(typeof loginCallback,'function');assert.equal(legacyCalls,0);assert.equal(bootEl.innerHTML,'');assert.equal(bootWin.renderProduction.__hlgb9330,true);
const captured=bootWin.renderProduction;const filtered=function(){const old=bootDb.production;bootDb.production=old.filter(p=>p.id===1);try{return captured()}finally{bootDb.production=old}};filtered.__original=captured;bootWin.renderProduction=filtered;filtered();assert.match(bootEl.innerHTML,/visible/);assert.doesNotMatch(bootEl.innerHTML,/hidden/);assert.equal(bootDb.production.length,2);assert.equal(legacyCalls,0);loginCallback();assert.equal(timeoutCalls,1);assert.equal(bootWin.renderProduction,filtered);console.log('PASS early install before post-login visibility wrapper, no render before auth, filters preserved');
