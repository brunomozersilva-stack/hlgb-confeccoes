'use strict';
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const engine=process.env.HLGB_BROWSER==='webkit'?webkit:chromium;
const url='http://127.0.0.1:4173/app-stable3.html';
const fixture='<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><script>function doLogin(){};window.hlgbLoginConfirmGate9407={confirm:function(){return true}};<\/script></head><body><div id="loginScreen">Login de teste</div><div id="appShell">Sistema simulado</div></body></html>';
async function setup(browser){
 const context=await browser.newContext({serviceWorkers:'block'});
 const page=await context.newPage();
 // Keep the test focused on the loader, not 100 independently tested modules.
 await page.route('**/*.js*',route=>route.fulfill({status:200,contentType:'application/javascript',body:''}));
 return {context,page};
}
(async()=>{
 const browser=await engine.launch({headless:true});
 try{
  {
   const {context,page}=await setup(browser);let tries=0,errors=[];
   const revision='a'.repeat(40);await page.route('**/hlgb-deployment-revision.txt*',route=>route.fulfill({status:200,contentType:'text/plain',body:revision}));
   page.on('pageerror',e=>errors.push(e.message));
   await page.route('**/app9240.html*',route=>{
    tries++;
    if(tries===1)return route.abort('failed');
    return route.fulfill({status:200,contentType:'text/html',body:fixture});
   });
   await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForSelector('#loginScreen',{timeout:25000});
   await page.waitForFunction(()=>window.__HLGB_BOOT_READY_9477===true,{timeout:15000});
   assert.equal(tries,2,'a failed fetch must recover on the second attempt');
   const phase=await page.evaluate(()=>({metric:window.hlgbBootPhases9844,links:[...document.querySelectorAll('link[rel=preload][as=script]')].map(n=>n.href),scripts:[...document.scripts].filter(n=>n.src).map(n=>n.src)}));
   assert.equal(phase.metric.assetRevision,revision);assert.equal(await page.evaluate(()=>window.HLGB_RUNTIME_RELEASE_9994.revision),revision);assert.match(await page.locator('#hlgbRuntimeRelease9994').textContent(),/aaaaaaaaaaaa/);assert.equal(phase.metric.reusableAssets,true);assert.ok(phase.scripts.every(s=>!s.includes('?fresh=')||s.includes('?fresh='+revision)));assert.equal(phase.metric.baseAttempts,2);assert.equal(phase.metric.bootReady,true);assert.ok(Number.isFinite(phase.metric.revisionLookupMs)&&phase.metric.revisionLookupMs>=0);assert.deepEqual(phase.metric.baseRequests.map(x=>x.attempt),[1,2]);assert.ok(phase.metric.baseRequests.every(x=>Number.isFinite(x.durationMs)&&x.durationMs>=0));
   assert.equal(phase.metric.preloadCount,6);assert.equal(phase.links.length,6);
   for(const link of phase.links)assert.equal(phase.scripts.filter(s=>s===link).length,1,'preload must reuse exact script URL, not create a second script');
   for(const key of ['baseFetchMs','patchMs','scriptsAndDocumentMs','totalMs'])assert.ok(Number.isFinite(phase.metric[key])&&phase.metric[key]>=0);
   assert.ok(Math.abs(phase.metric.totalMs-phase.metric.baseFetchMs-phase.metric.patchMs-phase.metric.scriptsAndDocumentMs)<1);
   assert.ok(phase.metric.baseFetchMs>=450,'retry delay included in fetch phase');
   console.log('BOOT_PHASES_9844 '+JSON.stringify(phase.metric));
   // Deferred engines must not be requested before an authorized demand.
   const names=['rh-planning-v9636.js','attendance-transport-preview-v9658.js','worker-registry-v9659.js','production-planning-v9661.js'];
   assert.ok(phase.scripts.every(s=>names.every(n=>!s.includes(n))));
   assert.deepEqual(await page.evaluate(()=>window.hlgbLazyPersonnel9906.status()),{rh:'deferred',attendance:'deferred',worker:'deferred',planning:'deferred'});
   let lazyRequests=0;
   await page.route('**/rh-planning-v9636.js*',route=>{lazyRequests++;if(lazyRequests===1)return route.abort('failed');return route.fulfill({status:200,contentType:'application/javascript',body:'window.HLGBRHPlanning9636={roster:function(){return []}};'})});
   await page.evaluate(()=>{const area=document.createElement('section');area.id='folhaPagamento';area.className='active';document.body.appendChild(area);window.__lazyRendered=0;window.__lazyActive=true;window.__lazyMount=()=>window.hlgbLazyPersonnel9906.mount('rh',area,()=>window.__lazyActive,()=>window.__lazyRendered++);window.__lazyMount()});
   assert.equal(lazyRequests,0,'no pre-auth load');
   await page.evaluate(()=>{window.__HLGB_AUTH_READY=true;window.__lazyMount();window.__lazyMount()});
   await page.getByText('Não foi possível carregar este módulo.',{exact:false}).waitFor();
   assert.equal(lazyRequests,1,'duplicate mount shares a single request');
   await page.getByRole('button',{name:'Tentar carregar novamente'}).click();
   await page.waitForFunction(()=>window.__lazyRendered===1);
   assert.equal(lazyRequests,2,'retry after error');
   assert.equal(await page.evaluate(()=>window.hlgbLazyPersonnel9906.status().rh),'ready');
   assert.equal(await page.locator('script[data-hlgb-lazy-personnel9906="rh"]').count(),1);
   await page.evaluate(()=>{window.__HLGB_AUTH_READY=false;window.dispatchEvent(new Event('hlgb:logout'));});

   // A new deployment must be visible without reloading the current page or touching pending data.
   await page.evaluate(()=>window.dispatchEvent(new Event('focus')));
   await page.waitForFunction(()=>window.HLGB_RUNTIME_VERSION_CHECK_9995?.state==='current');
   const laterRevision='c'.repeat(40),beforeUrl=page.url();
   await page.route('**/hlgb-deployment-revision.txt*',route=>route.fulfill({status:200,contentType:'text/plain',body:laterRevision}));
   await page.evaluate(()=>{const original=Date.now;Date.now=()=>original()+61000;window.dispatchEvent(new Event('focus'));Date.now=original});
   await page.waitForFunction(()=>window.HLGB_RUNTIME_VERSION_CHECK_9995?.state==='update-available');
   assert.equal(page.url(),beforeUrl,'no automatic navigation when new version is published');
   assert.equal(await page.evaluate(()=>window.HLGB_RUNTIME_VERSION_CHECK_9995.loadedRevision),revision);
   assert.equal(await page.evaluate(()=>window.HLGB_RUNTIME_VERSION_CHECK_9995.publishedRevision),laterRevision);
   assert.equal(await page.locator('#hlgbRuntimeReleaseUpdate9995').isVisible(),true);
   assert.deepEqual(errors,[],'boot must not generate JavaScript page errors');
   await context.close();
  }
  {
   const {context,page}=await setup(browser);let tries=0;
   const originalWal='{"entries":{"production|test":{"id":"test","state":"pending"}}}';
   await page.addInitScript(raw=>{localStorage.setItem('hlgb_durable_wal_v1',raw)},originalWal);
   await page.route('**/app9240.html*',route=>{tries++;return route.abort('failed')});
   await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>document.body.innerText.includes('Não foi possível abrir o sistema'),{timeout:20000});
   const report=await page.evaluate(()=>({wal:localStorage.getItem('hlgb_durable_wal_v1'),record:JSON.parse(sessionStorage.getItem('hlgb_boot_failure_v9478')||'null'),text:document.body.innerText}));
   assert.equal(tries,3,'three finite retries only');
   assert.equal(report.wal,originalWal,'pending browser WAL must stay intact');
   assert.equal(report.record.attempts.length,3,'diagnostic should record all three failures');
   assert.match(report.text,/Diagnóstico seguro de abertura/);
   await context.close();
  }
  {
   const {context,page}=await setup(browser);let tries=0,notesRequests=0;
   const revision='b'.repeat(40);
   await page.route('**/hlgb-deployment-revision.txt*',route=>route.fulfill({status:200,body:revision}));
   await page.route('**/app9240.html*',route=>{
    tries++;
    if(tries<3)return route.abort('failed');
    assert.ok(route.request().url().includes('fresh='+revision),'third attempt cannot load unversioned HTML');if(engine===webkit){assert.equal(route.request().resourceType(),'xhr');assert.match(route.request().url(),/transport=xhr/)}
    return route.fulfill({status:200,contentType:'text/html',body:fixture.replace('</body>','<section class="page" id="notas"></section></body>')});
   });
   await page.route('**/release-notes-receivables-v9564.js*',route=>{
    notesRequests++;
    if(notesRequests===1)return route.abort('failed');
    return route.fulfill({status:200,contentType:'application/javascript',body:'window.hlgbNotesReceivables9564={install:function(){if(!document.getElementById("hlgbNotesReceivables9564")){const el=document.createElement("section");el.id="hlgbNotesReceivables9564";document.getElementById("notas").appendChild(el)}}};'});
   });
   await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>window.__HLGB_BOOT_READY_9477===true);
   assert.equal(tries,3);
   assert.equal(notesRequests,1,'no notes retry before authorized page entry');
   await page.evaluate(()=>{window.__HLGB_BOOT_FAILED_FILES_9477=[]}); // Safari may omit the script error.
   await page.evaluate(()=>{window.canOpenPage=()=>true;window.__HLGB_AUTH_READY=true;document.getElementById('notas').classList.add('active');window.dispatchEvent(new Event('hlgb:authenticated'))});
   await page.locator('#hlgbNotesReceivables9564').waitFor({state:'attached'});
   assert.equal(notesRequests,2);
   await page.evaluate(()=>{window.dispatchEvent(new Event('focus'));window.dispatchEvent(new Event('hlgb:authenticated'))});
   assert.equal(await page.locator('#hlgbNotesReceivables9564').count(),1);
   assert.equal(notesRequests,2,'recovered module never reloads');
   await page.evaluate(()=>document.getElementById('hlgbNotesReceivables9564').remove());
   await page.locator('#hlgbNotesReceivables9564').waitFor({state:'attached'});
   assert.equal(notesRequests,2,'remount does not reexecute the module');
   await context.close();
  }
  {
   // Exercise the real notes source inside the published HTML, with all external notes JS blocked.
   const fs=require('node:fs'),loader=fs.readFileSync('app-stable3.html','utf8');
   const source=fs.readFileSync('release-notes-receivables-v9564.js','utf8');
   const template=fs.readFileSync('app-atual.html','utf8');
   assert.match(template,/include_relative release-notes-receivables-v9564\.js/);
   assert.ok(!/<\/script/i.test(source));
   const combined=loader.replace('<!-- HLGB_EMBEDDED_NOTES_9999 -->',()=>'<script type="text/plain" data-hlgb-embedded-notes="release-notes-receivables-v9564.js">'+source+'</script>');
   const {context,page}=await setup(browser);let requests=0;
   await page.route('**/app-stable3.html',route=>route.fulfill({status:200,contentType:'text/html',body:combined}));
   await page.route('**/hlgb-deployment-revision.txt*',route=>route.fulfill({status:200,body:'d'.repeat(40)}));
   await page.route('**/app9240.html*',route=>route.fulfill({status:200,contentType:'text/html',body:fixture.replace('</body>','<section class="page" id="notas"><h1>Notas</h1></section></body>')}));
   await page.route('**/release-notes-receivables-v9564.js*',route=>{requests++;return route.abort('failed')});
   await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>window.__HLGB_BOOT_READY_9477===true);
   await page.evaluate(()=>{window.db={orders:[],projectionInvoices:[],clients:[]};window.canOpenPage=()=>true;window.__HLGB_AUTH_READY=true;document.getElementById('notas').classList.add('active');window.dispatchEvent(new Event('hlgb:authenticated'))});
   await page.locator('#hlgbNotesReceivables9564 #nr-tabs button').first().waitFor({state:'visible'});
   assert.equal(await page.locator('#hlgbNotesReceivables9564').count(),1);
   assert.equal(await page.locator('[data-hlgb-embedded-module="release-notes-receivables-v9564.js"]').count(),1);
   assert.equal(requests,0,'embedded notes module requires no external request');
   await context.close();
  }
  {
   // A cached entry must not claim to be the published revision merely because its marker is fresh.
   const fs=require('node:fs'),loader=fs.readFileSync('app-stable3.html','utf8'),entry=fs.readFileSync('app-atual.html','utf8');
   assert.match(entry,/id="hlgbCompiledRevision10002"/);
   const compiled='e'.repeat(40),published='f'.repeat(40);
   const {context,page}=await setup(browser);
   await page.route('**/app-stable3.html',route=>route.fulfill({status:200,contentType:'text/html',body:loader.replace('<!-- HLGB_EMBEDDED_NOTES_9999 -->','<script type="text/plain" id="hlgbCompiledRevision10002">'+compiled+'</script>')}));
   await page.route('**/hlgb-deployment-revision.txt*',route=>route.fulfill({status:200,body:published}));
   await page.route('**/app9240.html*',route=>route.fulfill({status:200,contentType:'text/html',body:fixture.replace('Sistema simulado','<header>Sistema simulado</header>')}));
   await page.goto(url,{waitUntil:'domcontentloaded',timeout:30000});
   await page.waitForFunction(()=>window.__HLGB_BOOT_READY_9477===true);
   await page.evaluate(()=>{window.__HLGB_AUTH_READY=true;window.dispatchEvent(new Event('hlgb:authenticated'))});
   await page.waitForFunction(()=>window.HLGB_RUNTIME_VERSION_CHECK_9995?.state==='update-available');
   const status=await page.evaluate(()=>window.HLGB_RUNTIME_VERSION_CHECK_9995);
   assert.equal(status.compiledRevision,compiled);assert.equal(status.publishedRevision,published);
   assert.equal(await page.locator('#hlgbUpdateNotice10002').isVisible(),true);
   assert.equal(page.url(),url,'no forced refresh during work');
   await context.close();
  }
  console.log('PASS v95.18 '+engine.name()+': Chrome failed fetch recovery and protected local WAL on persistent failure');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
