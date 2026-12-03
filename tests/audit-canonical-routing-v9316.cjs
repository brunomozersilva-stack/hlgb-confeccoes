const fs=require('fs'),path=require('path'),assert=require('assert');
const root=path.join(__dirname,'..');
const read=f=>fs.readFileSync(path.join(root,f),'utf8');
const manifest=JSON.parse(read('release.json'));
const canonicalVersion=Number(manifest.version);
assert(Number.isFinite(canonicalVersion)&&canonicalVersion>=93.16&&canonicalVersion<94,'canonical manifest must publish a supported v93 canonical version');
assert.equal(manifest.entry,'abrir.html','canonical manifest must enter through abrir.html');
assert.equal(manifest.force_canonical,true,'canonical routing must stay forced');
const index=read('index.html'),abrir=read('abrir.html'),stable3=read('app-stable3.html'),sw=read('hlgb-canonical-sw.js'),gate=read('release-safety-gate-v9269.js');
assert(index.includes('abrir.html'),'index must route through abrir.html');
assert(abrir.includes('app-atual.html'),'abrir must route to the compiled current entry');
const current=read('app-atual.html');
assert(current.includes('include_relative app-stable3.html'),'compiled entry must reuse the canonical loader');
assert(current.includes('include_relative release-notes-receivables-v9564.js'),'compiled entry must include the actual notes source');
const canonicalPath=gate.match(/function isCanonicalPath\(\)\{return ([^\n]+)\}/)?.[1];
assert(canonicalPath,'version guard must expose canonical path predicate');
const allowed=pathname=>new Function('location','return '+canonicalPath)({pathname});
for(const f of ['abrir.html','app-atual.html','app-stable3.html'])assert(allowed('/hlgb-confeccoes/'+f),f+' must not redirect repeatedly');
assert(!allowed('/hlgb-confeccoes/app9213.html'),'historical entry must still be rejected');
assert(sw.includes("file==='app-atual.html'"),'service worker recognizes compiled entry');
assert(stable3.includes("fetch('./app9240.html?fresh='+ts")||(
  stable3.includes('async function fetchBase9518(attempt)')&&
  stable3.includes("'./app9240.html?fresh='+Date.now()")&&
  stable3.includes('await fetchBase9518(attempt)')
),'app-stable3 must load current app9240 payload with protected retries');
assert(sw.includes("const CANONICAL='abrir.html'"),'service worker must route legacy navigation to abrir.html');
assert(sw.includes("/^sistema-v\\d+\\.html$/"),'service worker must protect sistema-v legacy routes');
assert(gate.includes("m?.entry||'abrir.html'"),'safety gate must obey canonical manifest entry');
for(let n=9213;n<=9239;n++){
  const f=`app${n}.html`,src=read(f);
  assert(src.includes('abrir.html'),`${f} must be retired to abrir.html`);
  assert(!src.includes('id="appShell"')&&!src.includes("id='appShell'"),`${f} must not remain an operable historical app`);
}
for(const f of ['app-stable.html','app-stable2.html','sistema-v9173.html','sistema-v9174.html']){
  const src=read(f);assert(src.includes('abrir.html'),`${f} must route to abrir.html`);
}
for(let n=9241;n<=9245;n++){
  const f=`app${n}.html`,src=read(f);assert(src.includes('index.html')||src.includes('abrir.html'),`${f} must route into canonical entry chain`);
}
console.log('PASS canonical routing: manifest, safety gate, service worker and historical user-facing HTML routes are forced into abrir.html.');
