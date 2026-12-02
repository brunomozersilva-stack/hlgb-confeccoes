'use strict';
const assert=require('node:assert/strict'),fs=require('node:fs'),{chromium,webkit}=require('playwright');
(async()=>{const b=await (process.env.HLGB_BROWSER==='webkit'?webkit:chromium).launch();try{
 const p=await b.newPage(),errors=[];p.on('pageerror',e=>errors.push(e.message));let requests=0;
 const engine='hlgb-modules/producao/production-planning-v9661.js',html='<!doctype html><meta charset="utf-8"><style>.page:not(.active){display:none}</style><nav id="nav"></nav><main><section id="corte" class="page active"><h1>Corte</h1></section><section id="produtos" class="page"><h1>Produtos</h1></section><section id="metas" class="page"><h1>Metas</h1></section></main>';
 await p.route('**/*',route=>{const url=route.request().url();if(url==='http://localhost:4173/fixture')return route.fulfill({contentType:'text/html',body:html});if(url==='http://localhost:4173/'+engine+'?fresh=123'){requests++;return requests===1?route.abort():route.fulfill({contentType:'application/javascript',body:fs.readFileSync(engine,'utf8')})}return route.abort()});
 await p.goto('http://localhost:4173/fixture');
 await p.evaluate(()=>{window.__HLGB_AUTH_READY=true;window.canOpenPage=()=>true;window.currentUser=()=>({id:'fixture'});window.hlgbWriteoffIntegrity9391={pairIndex:()=>new Set()};window.db={orders:[{id:1,orderNumber:2,status:'Aguardando corte',grade:[{productId:10,color:'Rubi',size:'P',qty:30},{productId:11,color:'Preto',size:'M',qty:40}]}],products:[{id:10,name:'Camisola',materials:[{materialId:1,name:'Malha'}]},{id:11,name:'Calcinha',materials:[{materialId:1,name:'Malha'}]}],materials:[{id:1,name:'Malha',cat:'Malha',unit:'kg'}],cuts:[],production:[],operationalWriteoffs:[]};window.before=JSON.stringify(db)});
 const loader=fs.readFileSync('app-stable3.html','utf8'),start=loader.indexOf('function lazyPersonnel9906('),end=loader.indexOf('const personnelConfig9906=',start);
 await p.addScriptTag({content:loader.slice(start,end)+';lazyPersonnel9906({planning:"./'+engine+'?fresh=123"});'});
 for(const file of ['joint-cut-core-v9628.js','joint-cut-discovery-v9629.js','fabric-remnant-policy-v9630.js','production-planning-view-v9661.js'])await p.addScriptTag({path:'hlgb-modules/producao/'+file});
 const shortcut=p.getByRole('button',{name:'Corte Conjunto',exact:true});await shortcut.waitFor();assert.equal(await shortcut.isEnabled(),true);assert.equal(requests,0);
 await shortcut.click();await p.getByText('Não foi possível carregar este módulo.',{exact:false}).waitFor();assert.equal(requests,1);
 await p.getByRole('button',{name:'Tentar carregar novamente'}).click();await p.locator('#hlgbJointCut9661').waitFor();assert.equal(requests,2);assert.match(await p.locator('#hlgbJointCut9661').innerText(),/Peças pedidas únicas/);
 await p.evaluate(()=>{document.getElementById('hlgbJointCutPage9732').classList.remove('active');document.getElementById('corte').classList.add('active')});await shortcut.click();await p.locator('#hlgbJointCut9661').waitFor();assert.equal(requests,2);
 assert.equal(await p.evaluate(()=>JSON.stringify(db)===before),true);assert.deepEqual(errors,[]);
 console.log('PASS planning on demand, failed request retry, route reentry and no commercial writes');
 }finally{await b.close()}})().catch(e=>{console.error(e);process.exitCode=1});
