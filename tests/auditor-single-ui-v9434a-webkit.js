const {webkit,chromium}=require('playwright');
const engine=process.env.HLGB_BROWSER==='chromium'?chromium:webkit;
(async()=>{
 const browser=await engine.launch({headless:true});
 const page=await browser.newPage({viewport:{width:1280,height:900}});
 const errors=[]; page.on('pageerror',e=>errors.push(String(e.message||e)));
 await page.goto('http://127.0.0.1:4173/app-stable3.html',{waitUntil:'domcontentloaded',timeout:60000});
 await page.waitForFunction(()=>window.HLGB_AUDITOR_SINGLE_UI_RECLAIM_9434A==='94.34a'&&typeof window.hlgbAuditorSingleAction9429?.run==='function',null,{timeout:60000});
 await page.evaluate(()=>{window.__HLGB_AUTH_READY=true;window.dispatchEvent(new Event('hlgb:authenticated'));const l=document.getElementById('loginScreen');if(l)l.style.setProperty('display','none','important');const a=document.getElementById('appShell');if(a){a.style.setProperty('display','block','important');a.style.setProperty('visibility','visible','important')}});
 await page.waitForFunction(()=>typeof window.openHlgbAuditor==='function',null,{timeout:15000});
 await page.evaluate(()=>{window.openHlgbAuditor();window.hlgbAuditorSingleUiReclaim9434A?.heal?.('single-ui-v9448-test')});
 await page.waitForFunction(()=>{window.hlgbAuditorSingleUiReclaim9434A?.heal?.('single-ui-v9448-wait');const b=document.getElementById('hlgbAuditorUnifiedRun9434A');if(!b)return false;const s=getComputedStyle(b),r=b.getBoundingClientRect();return !b.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0},null,{timeout:15000});
 await page.waitForFunction(()=>window.HLGB_AUDITOR_AUTOCORRECT_9448==='94.48'&&typeof window.hlgbAuditorAutoCorrect9448?.run==='function'&&window.HLGB_PRODUCTION_RESIDUAL_9448==='94.84'&&window.HLGB_AUDITOR_AUTOCORRECT_9447==='94.47'&&window.HLGB_AUDITOR_AUTOCORRECT_9446==='94.46',null,{timeout:30000});
 // O boot antigo pode emitir avisos transitórios antes de carregar o
 // Auditor inteligente. Depois que a UI e os reparadores ficaram prontos,
 // qualquer novo erro de Auditor permanece reprovação.
 const startupErrors=errors.splice(0);
 const snapshot=()=>page.evaluate(()=>{const vis=el=>{if(!el)return false;const s=getComputedStyle(el),r=el.getBoundingClientRect();return !el.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0};const one=document.getElementById('hlgbAuditorUnifiedRun9434A'),nav=document.getElementById('hlgbAuditorNavBtn'),host=document.querySelector('.hlgb-auditor-actions');const legacy=['hlgbSmartTest','hlgbSmartProblem','hlgbSmartHistoryBtn','hlgbAuthorityBtn9374','hlgbBootAnalysisBtn9381','hlgbAuditorIntelligenceBtn9396','hlgbAuditorBusinessBtn9401','hlgbDailyReport9368','hlgbAuditorUnifiedRun9429'];return {one:vis(one),text:one?.textContent||'',navInsideActions:!!nav?.closest?.('.hlgb-auditor-actions'),legacyVisible:legacy.filter(id=>vis(document.getElementById(id))),visibleActions:host?[...host.querySelectorAll(':scope>button')].filter(vis).map(x=>x.id):[],status:window.hlgbAuditorSingleUiReclaim9434A?.status?.()}});
 let out=await snapshot();
 if(!out.one||!out.text.includes('Auditar e corrigir'))throw new Error('botão reparador único ausente '+JSON.stringify(out));
 const exportLabel=await page.locator('#hlgbAuditorUnifiedRun9434A').getAttribute('title');if(!exportLabel?.includes('diagnóstico completo'))throw Error('Exportação unificada não informada');
 if(out.navInsideActions||out.legacyVisible.length||out.visibleActions.length!==1||out.visibleActions[0]!=='hlgbAuditorUnifiedRun9434A')throw new Error('conflito de ações '+JSON.stringify(out));
 if(out.status?.version!=='94.34a'||out.status?.appBase!=='94.49'||out.status?.repairReady!==true||out.status?.fastConvergenceReady!==true||out.status?.residualProofReady!==true||out.status?.recordLearningScopeReady!==true)throw new Error('UI atual divergente '+JSON.stringify(out));
 // A standalone Bot/health toolbar can coexist with Auditor controls; it must not be captured.
 await page.evaluate(()=>{const d=document.createElement('div');d.id='hlgbMonitorStandaloneActions9543';d.className='hlgb-auditor-actions hlgb-health-download-controls';const b=document.createElement('button');b.id='hlgbBotIsolationFixture';b.textContent='Baixar relatório do Bot';d.append(b);document.body.prepend(d);window.hlgbAuditorSingleUiReclaim9434A.heal('bot-isolation');});
 const bot=await page.evaluate(()=>{const b=document.getElementById('hlgbBotIsolationFixture'),a=document.getElementById('hlgbAuditorUnifiedRun9434A');return {hidden:b.hidden,display:getComputedStyle(b).display,inside:!!a.closest('#hlgbMonitorStandaloneActions9543')}});
 if(bot.hidden||bot.display==='none'||bot.inside)throw Error('Auditor capturou controles do Bot '+JSON.stringify(bot));
 await page.evaluate(()=>document.getElementById('hlgbMonitorStandaloneActions9543').remove());
 const sameHost=await page.evaluate(()=>{const h=document.querySelector('.hlgb-auditor-actions'),b=document.getElementById('hlgbAuditorUnifiedRun9434A');if(!h||!b||b.parentElement!==h)return false;b.remove();return true});
 if(!sameHost)throw new Error('não foi possível simular remoção isolada do botão');
 await page.waitForFunction(()=>{const h=document.querySelector('.hlgb-auditor-actions'),b=document.getElementById('hlgbAuditorUnifiedRun9434A');if(!h||!b||b.parentElement!==h)return false;const s=getComputedStyle(b),r=b.getBoundingClientRect();return !b.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0},null,{timeout:3000});
 out=await snapshot();
 if(!out.one||out.visibleActions.length!==1||out.visibleActions[0]!=='hlgbAuditorUnifiedRun9434A'||!(out.status?.buttonRestores>=1))throw new Error('botão não foi restaurado após remoção isolada '+JSON.stringify(out));
 const replacement=await page.evaluate(()=>{const old=document.querySelector('.hlgb-auditor-actions');if(!old)return false;const next=old.cloneNode(true);next.querySelector('#hlgbAuditorUnifiedRun9434A')?.remove();old.replaceWith(next);return true});
 if(!replacement)throw new Error('não foi possível simular substituição do host do Auditor');
 await page.waitForFunction(()=>{const h=document.querySelector('.hlgb-auditor-actions'),b=document.getElementById('hlgbAuditorUnifiedRun9434A');if(!h||!b||b.parentElement!==h)return false;const s=getComputedStyle(b),r=b.getBoundingClientRect();return !b.hidden&&s.display!=='none'&&s.visibility!=='hidden'&&r.width>0&&r.height>0},null,{timeout:3000});
 out=await snapshot();
 if(!out.one||out.visibleActions.length!==1||out.visibleActions[0]!=='hlgbAuditorUnifiedRun9434A')throw new Error('botão não foi restaurado após troca do host '+JSON.stringify(out));
 if(!(out.status?.hostRebinds>=1)||out.status?.observerRootConnected!==true)throw new Error('observador não acompanhou recriação do host '+JSON.stringify(out.status));
 const expectedStartup=/^Auditor inteligente(?:\/Safari)? ainda não está pronto(?: para (?:o patch )?v93\.(?:70|72))?\.?$/i;
 const unexpectedStartup=startupErrors.filter(x=>/auditor|9434a|9448|9447|9446|9444|9443|9442|9429/i.test(x)&&!expectedStartup.test(x));
 if(unexpectedStartup.length)throw new Error('Erros inesperados no boot: '+unexpectedStartup.join(' | '));
 if(errors.some(x=>/auditor|9434a|9448|9447|9446|9444|9443|9442|9429/i.test(x)))throw new Error('Erros após o Auditor ficar pronto: '+errors.join(' | '));
 if(startupErrors.length)console.log('AUDITOR_STARTUP_WARNINGS',JSON.stringify(startupErrors));
 console.log('AUDITOR_SINGLE_UI_V9448_WEBKIT_OK',JSON.stringify(out));await browser.close();
})().catch(e=>{console.error(e);process.exit(1)});