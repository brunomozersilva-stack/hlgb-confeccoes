'use strict';
// Static commercial markup, deliberately no ERP scripts, authentication, network or data writes.
// This audits actual base page HTML/CSS, not a claim of functional end-to-end coverage.
const fs=require('node:fs'),assert=require('node:assert/strict');
const {chromium,webkit}=require('playwright');
const engine=process.env.HLGB_BROWSER==='webkit'?webkit:chromium;
const source=fs.readFileSync('app9240.html','utf8'),mobile=fs.readFileSync('release-mobile-friendly-v9512.js','utf8');
const first=source.indexOf('<section id="dashboard"'),last=source.indexOf('</main>',first);
assert(first>0&&last>first);
const styles=[...source.slice(0,first).matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/gi)].map(m=>m[1]).join('\n');
const css=mobile.match(/const css=String\.raw`([\s\S]*?)`;/)?.[1];assert(css);
const markup=source.slice(first,last).replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi,'').replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*')/gi,'');
const ids=[...markup.matchAll(/<section id="([^"]+)" class="page\b/g)].map(m=>m[1]);assert(ids.length>=30);
(async()=>{const browser=await engine.launch({headless:true});try{
 const page=await browser.newPage({viewport:{width:390,height:780}});
 await page.route('**/*',r=>r.abort());
 await page.setContent('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+styles+'\n'+css+'</style><div id="appShell"><main>'+markup+'</main></div>');
 const report=[];
 for(const [width,height] of [[320,780],[360,780],[375,780],[390,780],[430,780],[700,780],[700,360],[768,780]]){
  await page.setViewportSize({width,height});
  for(const id of ids){
   const out=await page.evaluate(id=>{
    document.querySelectorAll('.page').forEach(p=>p.classList.toggle('active',p.id===id));
    const root=document.getElementById(id),rect=root.getBoundingClientRect();
    const visible=e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden';
    const clips=[];
    for(const el of root.querySelectorAll('button,input:not([type=hidden]),select,textarea')){
      if(!visible(el))continue;const b=el.getBoundingClientRect();if(b.width<=0)continue;
      if(b.left>=rect.left-2&&b.right<=rect.right+2)continue;
      let scroll=false;for(let p=el.parentElement;p&&p!==root;p=p.parentElement){if(['auto','scroll'].includes(getComputedStyle(p).overflowX)&&p.scrollWidth>p.clientWidth){scroll=true;break}}
      if(!scroll)clips.push({id:el.id||el.tagName,label:(el.textContent||el.getAttribute('placeholder')||'').trim().slice(0,60),right:Math.round(b.right)});
    }
    return {rootWidth:rect.width,left:rect.left,right:rect.right,documentWidth:document.documentElement.scrollWidth,clips};
   },id);
   assert(out.rootWidth>0&&out.left>=-2&&out.right<=width+2,'page root outside viewport '+id+' '+width+' '+JSON.stringify(out));
   if(out.clips.length||out.documentWidth>width+2)report.push({id,width,height,documentWidth:out.documentWidth,clips:out.clips});
  }
 }
 console.log('HLGB_MOBILE_COMMERCIAL_MARKUP '+JSON.stringify({engine:engine.name(),pages:ids.length,checks:ids.length*8,findings:report,scope:'static-only; no authenticated or dynamic data'}));
 // Findings remain visible, not classified as passed functional operations.
 assert.equal(report.length,0,'Uncontained mobile controls or document overflow in commercial markup: '+JSON.stringify(report));
 // Preserve existing handlers and separate cross-page entry; hide only exact duplicate purchase button.
 const purchase=source.match(/<section id="compras" class="page">[\s\S]*?<\/section>/)?.[0];
 assert(purchase);await page.setContent('<!doctype html><style>.page{display:block}</style>'+purchase+'<section id="financeiro"><button onclick="newPurchase()">Nova compra no Financeiro</button></section>');
 await page.evaluate(()=>{window.purchaseClicks=0;window.newPurchase=()=>window.purchaseClicks++});
 await page.addScriptTag({content:fs.readFileSync('release-purchase-checkers.js','utf8')});
 for(const width of [390,1280]){
  await page.setViewportSize({width,height:780});
  const canonical=page.locator('#compras > div > button.btn.primary[onclick="newPurchase()"]'),duplicate=page.locator('#compras > .panel > .toolbar > button[onclick="newPurchase()"]');
  assert(await canonical.isVisible());assert(!(await duplicate.isVisible()));assert(await page.locator('#financeiro button').isVisible());
  await canonical.click();await page.evaluate(()=>document.body.setAttribute('data-hlgb-show-legacy-shortcuts','true'));assert(await duplicate.isVisible());
  await duplicate.click();await page.evaluate(()=>document.body.removeAttribute('data-hlgb-show-legacy-shortcuts'));
  await canonical.evaluate(b=>b.disabled=true);assert(await duplicate.isVisible(),'fallback when primary unavailable');await canonical.evaluate(b=>b.disabled=false);
 }
 assert.equal(await page.evaluate(()=>window.purchaseClicks),4,'same business handler invoked exactly once per click');
 }finally{await browser.close()}})().catch(e=>{console.error(e);process.exitCode=1});
