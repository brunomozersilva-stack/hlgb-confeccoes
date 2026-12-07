'use strict';
const {chromium,webkit}=require('playwright'),assert=require('node:assert/strict');
const engine=process.env.HLGB_BROWSER==='webkit'?webkit:chromium;
(async()=>{
 const browser=await engine.launch({headless:true});
 try{
  for(const width of [320,360,375,390,430,700]){
   const page=await browser.newPage({viewport:{width,height:780},isMobile:false,deviceScaleFactor:2});
   const errors=[];page.on('pageerror',e=>errors.push(e.message));
   await page.goto('http://127.0.0.1:4173/tests/mobile-friendly-v9512-fixture.html',{waitUntil:'domcontentloaded'});
   await page.waitForFunction(()=>!!document.getElementById('hlgbMobileMenu9512'),null,{timeout:15000});
   const initial=await page.evaluate(()=>({
    width:window.innerWidth,scrollWidth:document.documentElement.scrollWidth,
    mainWidth:document.querySelector('#appShell main').getBoundingClientRect().width,
    tableScrollable:document.querySelector('.page table').scrollWidth>document.querySelector('.page table').clientWidth,
    navInvisible:getComputedStyle(document.getElementById('nav')).visibility==='hidden',
    tabCount:document.querySelectorAll('#hlgbMobileNav9250 button').length
   }));
   assert(initial.scrollWidth<=width+2,'unexpected horizontal document overflow '+width+'px: '+JSON.stringify(initial));
   assert(initial.mainWidth<=width+2);
   if(width<=390)assert(initial.tableScrollable,'wide business table must scroll inside itself on narrow phones');
   assert(initial.navInvisible,'drawer should be hidden before opening');
   assert.equal(initial.tabCount,5);
   await page.locator('#hlgbMobileMenu9512').click();
   const panel=page.locator('#hlgbMobileSheetPanel9513');
   assert(await panel.isVisible(),'body-level menu sheet should open');
   const rect=await panel.boundingBox();
   assert(rect&&rect.x>=0&&rect.width>width*.75&&rect.x+rect.width<=width+2,
     'menu sheet must be fully visible in phone width: '+JSON.stringify(rect));
   const closeRect=await page.locator('#hlgbMobileSheetClose9513').boundingBox();
   assert(closeRect&&closeRect.x>=0&&closeRect.x+closeRect.width<=width+2,
     'close button cannot be clipped by the app shell');
   assert(await page.locator('body').evaluate(b=>b.classList.contains('hlgb-mobile-sheet-open9513')));
   assert.equal(await page.locator('#hlgbMobileMenu9512').getAttribute('aria-expanded'),'true');
   assert(await page.locator('#hlgbMobileSheetLinks9513 .hlgb-mobile-link9513').count()>=3,
     'source navigation should be accessible even if original sidebar is hidden');
   await page.locator('#hlgbMobileSheetSearch9513').fill('folha');
   const folha=panel.getByRole('button',{name:'Folha de pagamento',exact:true});
   assert(await folha.isVisible(),'authorized destination must be searchable even when canonical submenu is collapsed');
   await folha.click();assert.equal(await page.evaluate(()=>window.__lastPage),'folhaPagamento');
   await page.locator('#hlgbMobileMenu9512').click();
   for(const label of ['Financeiro oculto','Acesso proibido','Notas ocultas'])assert.equal(await panel.getByRole('button',{name:label,exact:true}).count(),0,'restricted/hidden action leaked: '+label);
   // Permission may be revoked before a click; re-check the live permission, not the cloned link.
   await page.locator('#hlgbMobileSheetSearch9513').fill('folha');
   await page.evaluate(()=>{window.canOpenPage=id=>id!=='privado'&&id!=='folhaPagamento';window.__lastPage='dashboard'});
   await folha.click();assert.equal(await page.evaluate(()=>window.__lastPage),'dashboard');
   await page.evaluate(()=>{window.canOpenPage=id=>id!=='privado'});
   await page.locator('#hlgbMobileSheetClose9513').click();await page.locator('#hlgbMobileMenu9512').click();
   const group=panel.getByRole('button',{name:'Produção ›',exact:true});
   await group.click();
   assert(await panel.isVisible(),'group expansion must not close menu');
   assert.equal(await group.getAttribute('aria-expanded'),'true');
   assert.equal(await panel.getByRole('button',{name:'Financeiro restrito',exact:true}).count(),0,'hidden permission item must stay hidden');
   await panel.getByRole('button',{name:'Produção',exact:true}).click();
   assert.equal(await page.evaluate(()=>window.__lastPage),'producao');
   await page.locator('#hlgbMobileMenu9512').click();
   await page.locator('#hlgbMobileSheetSearch9513').fill('Pedidos');
   const matches=await page.locator('#hlgbMobileSheetLinks9513 .hlgb-mobile-link9513:visible').allTextContents();
   assert(matches.some(s=>s.includes('Pedidos')),'search finds the desired page');
   assert(matches.every(s=>s.includes('Pedidos')),'search filters unrelated pages');
   await page.locator('#hlgbMobileSheetLinks9513 .hlgb-mobile-link9513:visible').first().click();
   await page.waitForFunction(()=>!document.body.classList.contains('hlgb-mobile-sheet-open9513'));
   assert.equal(await page.evaluate(()=>window.__lastPage),'pedidos');
   await page.locator('#hlgbMobileMenu9512').click();
   await page.locator('#hlgbMobileSheetClose9513').click();
   assert(!(await page.locator('body').evaluate(b=>b.classList.contains('hlgb-mobile-sheet-open9513'))));
   await page.locator('#hlgbMobileMenu9512').click();
   await page.keyboard.press('Escape');
   assert(!(await page.locator('body').evaluate(b=>b.classList.contains('hlgb-mobile-sheet-open9513'))));
   await page.locator('#hlgbMobileMenu9512').click();
   await page.locator('#hlgbMobileSheet9513').click({position:{x:2,y:2}});
   assert(!(await page.locator('body').evaluate(b=>b.classList.contains('hlgb-mobile-sheet-open9513'))));
   // Standalone financial and cut editors must not compete with the fixed mobile menu.
   for(const id of ['hlgbHubEditor9270','hlgbFullCutChecklist9820','hlgbJointSimulation9837']){
    await page.locator('#hlgbMobileMenu9512').click();
    await page.evaluate(id=>{const d=document.createElement('div');d.id=id;d.style.cssText='position:fixed;inset:20px;background:white;z-index:100000';d.innerHTML='<button type="button">Salvar</button>';document.body.appendChild(d)},id);
    await page.waitForFunction(()=>document.body.classList.contains('hlgb-mobile-overlay-blocked9948'));
    assert(!(await panel.isVisible()),'menu must close for '+id);
    assert(!(await page.locator('#hlgbMobileNav9250').isVisible()),'navigation covers '+id);
    await page.evaluate(id=>document.getElementById(id).remove(),id);
    await page.waitForFunction(()=>!document.body.classList.contains('hlgb-mobile-overlay-blocked9948'));
    assert(await page.locator('#hlgbMobileNav9250').isVisible());
   }
   await page.evaluate(()=>{const m=document.createElement('div');m.id='modal';m.className='modal show';m.innerHTML='<div class="modalbox"><table style="min-width:900px"><tr>'+Array.from({length:12},()=>'<td>Quantidade</td>').join('')+'</tr></table><button type="button">Confirmar</button></div>';document.body.appendChild(m)});
   const modalFit=await page.evaluate(()=>{const m=document.querySelector('#modal .modalbox'),t=m.querySelector('table');return {right:t.getBoundingClientRect().right,width:innerWidth,scroll:t.scrollWidth,client:t.clientWidth}});
   assert(modalFit.right<=width+2&&modalFit.scroll>modalFit.client,'modal grade must scroll within its own width '+JSON.stringify(modalFit));
   await page.evaluate(()=>document.getElementById('modal').remove());await page.waitForFunction(()=>!document.body.classList.contains('hlgb-mobile-overlay-blocked9948'));
   await page.setViewportSize({width: Math.min(width,700),height:360});await page.locator('#hlgbMobileMenu9512').click();const short=await panel.boundingBox();assert(short&&short.y>=-2&&short.y+short.height<=362,'short viewport keeps menu on screen');await page.keyboard.press('Escape');
   assert.equal(errors.length,0,errors.join('\n'));
   console.log('PASS v95.13 '+engine.name()+' '+width+'px: responsive main, scrollable tables, accessible drawer and navigation');
   await page.close();
  }
  const desktop=await browser.newPage({viewport:{width:1280,height:820}});
  await desktop.goto('http://127.0.0.1:4173/tests/mobile-friendly-v9512-fixture.html');
  assert.equal(await desktop.locator('#hlgbMobileMenu9512').isVisible(),false,'desktop navigation must stay unchanged');
  assert.equal(await desktop.locator('#nav').isVisible(),true);
  console.log('PASS v95.12 '+engine.name()+': desktop navigation unchanged');
 }finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});