'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('app-stable3.html','utf8');
const start=source.indexOf('function runtimeBadge9994(){'),end=source.indexOf('const releaseBadge9994=',start);
assert.ok(start>=0&&end>start,'runtime badge is included in the loader');
const script=source.slice(start,end)+';runtimeBadge9994()';
const compiled='a'.repeat(40),published='b'.repeat(40);
function fixture(actual){
 const legacy={textContent:'Versão v93.38',hidden:false,style:{setProperty:(name,value,priority)=>{legacy.style[name]=[value,priority]}}};
 const nodes=new Map(),footer={children:[legacy],appendChild(node){this.children.push(node);nodes.set(node.id,node)}};
 legacy.parentElement=footer;
 const login={querySelectorAll:()=>[legacy]};
 const document={getElementById:id=>id==='loginScreen'?login:nodes.get(id)||null,
  createElement:()=>({style:{},textContent:'',setAttribute(name,value){this[name]=value}}),addEventListener(){}};
 const window={HLGB_RUNTIME_RELEASE_9994:actual,HLGB_RELEASE_VERSION:'93.38',addEventListener(){}};
 const ctx=vm.createContext({window,document,Date,setInterval:()=>0});
 vm.runInContext(script,ctx);
 const label=nodes.get('hlgbLoginRuntimeRelease9994');
 assert.ok(label);assert.equal(legacy.hidden,true);assert.deepEqual(legacy.style.display,['none','important']);
 assert.equal(label.role,'status');assert.equal(window.HLGB_RELEASE_VERSION,'93.38','legacy compatibility is unchanged');
 legacy.textContent='Versão v92.47';assert.equal(legacy.hidden,true,'later legacy stamps stay hidden');
 vm.runInContext(script,ctx);assert.equal(footer.children.length,2,'only one runtime badge');
 return label.textContent;
}
assert.equal(fixture({revision:compiled,compiledRevision:compiled,assetRevision:compiled,verified:true}),'Entrada: '+compiled.slice(0,12));
assert.equal(fixture({revision:compiled,compiledRevision:compiled,assetRevision:published,verified:true}),'Entrada: '+compiled.slice(0,12)+' · atualização disponível');
assert.equal(fixture({revision:published,compiledRevision:null,assetRevision:published,verified:true}),'Revisão solicitada: '+published.slice(0,12));
assert.equal(fixture({revision:null,compiledRevision:null,assetRevision:'123',verified:false,loader:'loader'}),'Revisão não confirmada');
console.log('PASS: login shows actual deployment identity or explicit unconfirmed status, not legacy version stamps.');
