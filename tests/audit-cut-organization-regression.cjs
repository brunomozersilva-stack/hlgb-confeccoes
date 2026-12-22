const fs=require('fs'),vm=require('vm'),assert=require('assert'),path=require('path');
const src=fs.readFileSync(path.join(__dirname,'..','release-cut-organization.js'),'utf8');
const loader=fs.readFileSync(path.join(__dirname,'..','app-stable3.html'),'utf8');
assert(loader.includes("'release-cut-organization.js'"));
const context={console,setTimeout(){return 0},db:{cuts:[],orders:[],cutters:[]},window:{renderCuts(){}},document:{getElementById(){return null}},localStorage:{getItem(){return null},setItem(){}}};
vm.createContext(context);vm.runInContext(src,context);
assert(context.window.hlgbCutOrganization,'cut organization API must load');
assert.equal(typeof context.window.hlgbCutOrganization.apply,'function');
assert.equal(context.window.HLGB_CUT_ORGANIZATION_GUARD,'2026.10.01-cut-organization-v1');
console.log('PASS Cut organization: filter/compact module loads and is guarded.');
// The active model-card view must be searchable, not just the old table.
const api=context.window.hlgbCutOrganization;
const cut={id:'cut-48',orderId:48,productId:11,cutterId:7,product:'Camisola',status:'Planejado',plannedCutDate:'2026-11-25'};
context.db.cuts=[cut,{id:'cut-49',orderId:49,productId:12,status:'Planejado'}];
context.db.orders=[{id:48,orderNumber:48,client:'João',priority:'Urgente'},{id:49,orderNumber:49,client:'Maria'}];
context.db.products=[{id:11,name:'Camisola Liliane',sku:'LIL-01',materials:[{materialId:5}]},{id:12,name:'Robe Gabrielle'}];
context.db.materials=[{id:5,name:'Tule Bordado'}];context.db.cutters=[{id:7,name:'José'}];
const idx=api.cutIndex9709(),meta=api.cutMeta9709(cut,idx);
for(const q of ['pedido 48','joao liliane','lil-01','tule bordado','jose','cut-48'])assert(api.matchesCut9709(meta,{q}),q);
assert(!api.matchesCut9709(meta,{q:'pedido 49'}));
cut.originalGrade=[{productId:11,color:'Rubi',size:'GG',qty:10},{productId:12,color:'Verde',size:'P',qty:4}];
const gradeMeta=api.cutMeta9709(cut,api.cutIndex9709());assert(api.matchesCut9709(gradeMeta,{q:'rubi gg tule'}));assert(!api.matchesCut9709(gradeMeta,{q:'verde'}));delete cut.originalGrade;
assert(api.matchesCut9709(meta,{q:'liliane',priority:'Urgente',cutter:'7',date:'2026-11-25'}));
assert(!api.matchesCut9709(meta,{q:'liliane',date:'2026-11-24'}));
const row=(id,legacy=false)=>({dataset:legacy?{}:{hlgbCutModelId:id},style:{display:''},children:[],querySelector(){return null},querySelectorAll(){return legacy?[{getAttribute:()=> "editCut('"+id+"')"}]:[]}});
const model=row('cut-48'),other=row('cut-49'),aggregate=row('cut-48',true);aggregate.dataset.hlgbSplitAggregateHidden='1';aggregate.style.display='none';
const group1={dataset:{},style:{display:''},querySelectorAll:()=>[model]},group2={dataset:{},style:{display:''},querySelectorAll:()=>[other]};
const root={closest:()=>({}),querySelectorAll:()=>[aggregate]},split={querySelectorAll:s=>s==='[data-hlgb-cut-model-id]'?[model,other]:[group1,group2]};
const toolbarButtons=[];
const query={value:'Pedido #48'},count={textContent:''},toolbar={
 nextElementSibling:split,
 querySelector(sel){return toolbarButtons.find(b=>'#'+b.id===sel)||null},
 appendChild(b){toolbarButtons.push(b)}
};
context.document.createElement=tag=>({tagName:tag.toUpperCase(),dataset:{},style:{},remove(){const i=toolbarButtons.indexOf(this);if(i>=0)toolbarButtons.splice(i,1)}});
const dom={cutTable:root,hlgbCutSplitPanel:split,hlgbCutFilters:toolbar,hlgbCutSearch:query,hlgbCutFilterCount:count};
context.document.getElementById=id=>dom[id]||null;
const before=JSON.stringify(context.db);
api.apply();assert.equal(model.style.display,'');assert.equal(other.style.display,'none');assert.equal(group2.style.display,'none');assert.equal(aggregate.style.display,'none');assert.match(count.textContent,/1 de 2/);
const completedButton=toolbarButtons.find(b=>b.id==='hlgbCompletedChecklistButton10019');assert(completedButton,'completed checklist shortcut must be mounted');assert.equal(completedButton.textContent,'Checklists de cortes finalizados');assert.equal(typeof completedButton.onclick,'function');
query.value='';api.apply();assert.equal(other.style.display,'');assert.equal(group2.style.display,'');assert.equal(aggregate.style.display,'none');assert.match(count.textContent,/2 de 2/);
assert.equal(toolbarButtons.filter(b=>b.id==='hlgbCompletedChecklistButton10019').length,1);assert.strictEqual(toolbarButtons.find(b=>b.id==='hlgbCompletedChecklistButton10019'),completedButton);
assert.equal(JSON.stringify(context.db),before);
console.log('PASS model and legacy filter, normalized search and aggregate protection');

// Exact catalogue estimate; no fabricated value for missing product or price.
context.db.products[0].price=12.5;cut.pieces=100;
const priced=api.cutMeta9709(cut,api.cutIndex9709());
assert.equal(priced.valueCents,125000);assert.equal(priced.pieces,100);
assert(api.matchesCut9709(priced,{client:'JOAO',from:'2026-11-01',to:'2026-11-30',min:120000,max:130000}));
assert(!api.matchesCut9709(priced,{client:'Maria'}));
assert(!api.matchesCut9709(priced,{from:'2026-11-26'}));
assert(!api.matchesCut9709(priced,{min:125001}));
const unknown=api.cutMeta9709(context.db.cuts[1],api.cutIndex9709());
assert.equal(unknown.valueCents,null);assert(!api.matchesCut9709(unknown,{min:0}));
assert(api.compareCut9712({meta:priced},{meta:unknown},'value')<0);
assert(api.compareCut9712({meta:priced},{meta:unknown},'client')<0);
const identify=(...actions)=>api.cutIdentity9709({dataset:{},querySelectorAll:()=>actions.map(a=>({getAttribute:()=>a}))});
assert.equal(identify("hlgbEditCut9189('cut-48')","finishCut('cut-48')"),'cut-48');
assert.equal(identify("editCut('cut-48')","finishCut('cut-49')"),'','conflicting row IDs must not open an editor');
assert.equal(identify("viewCutGradeComparison(48)"),'48');
console.log('PASS combined client/date/value filters and unknown-value protection');

const grade=[{productId:10,color:'Preto',size:'P',qty:30},{productId:11,color:'Preto',size:'M',qty:40}];
const order={id:99,status:'Pedido finalizado',grade,total:1000};const inv={id:'N1',items:[{orderId:99,productId:10,qty:30}]};const beforeProof=JSON.stringify([order,inv]);const check=(invs,pairs=[])=>api.merchandiseEvidence9755([order],invs,vm.runInContext('new Set('+JSON.stringify(pairs)+')',context)).get('99');
assert.equal(check([]).hide,false);assert.equal(check([inv]).reason,'partial');assert.equal(check([inv],['99|11']).hide,true);assert.equal(check([],['99|10','99|11']).hide,true);assert.equal(check([],['99|*']).hide,false);assert.equal(check([inv,{...inv}]).hide,false);assert.equal(check([{...inv,status:'Cancelada'}],['99|11']).hide,false);assert.equal(check([{...inv,manualNote:true}],['99|11']).hide,false);assert.equal(check([{...inv,items:[{orderId:99,productId:10,qty:31}]}],['99|11']).reason,'review');assert.equal(check([{...inv,items:[{orderId:98,productId:10,qty:30}]}],['99|11']).hide,false);assert.equal(JSON.stringify([order,inv]),beforeProof);
console.log('PASS open merchandise evidence');

// Work list excludes finalized model cards as well as legacy rows; filters never hide legitimate active cards.
const completed={id:'done-1',orderId:48,productId:11,cutterId:7,status:'Finalizado',pieces:100,finishedAt:'2026-11-25',actualCutGrade:[{productId:11,color:'Preto',size:'P',qty:100}]};
context.db.cuts.push(completed);
const done=row('done-1'),group3={dataset:{},style:{display:''},querySelectorAll:()=>[done]};
split.querySelectorAll=s=>s==='[data-hlgb-cut-model-id]'?[model,other,done]:[group1,group2,group3];
api.apply();assert.equal(done.style.display,'none');assert.equal(group3.style.display,'none');assert.match(count.textContent,/2 de 2/);
const history=api.completedCutHistory(context.db.cuts,api.cutIndex9709());assert.equal(history.rows.length,1);assert.equal(history.rows[0].id,'done-1');assert.equal(api.cutWorkVisible9799(history.rows[0].meta,{},false),false);
const more={rows:Array.from({length:53},(_,i)=>({...history.rows[0],id:'history-'+i})),review:[]};
const page=api.historyPage9799(more,{},false,25);assert.equal(page.rows.length,53);assert.equal(page.pageOffset,25);assert.equal(page.signature,api.historyPage9799(more,{},false,25).signature);
assert.equal(api.historyPage9799({rows:more.rows.slice(0,26),review:[]},{},false,50).pageOffset,25);
assert.notEqual(page.signature,api.historyPage9799(more,{q:'camisola'},false,25).signature);
const changed={...more,rows:more.rows.map((r,i)=>i===25?{...r,meta:{...r.meta,pieces:99}}:r)};assert.notEqual(page.signature,api.historyPage9799(changed,{},false,25).signature);
assert.equal(api.historyPage9799(more,{},true,25).rows.length,0);assert.equal(api.historyPage9799(more,{},true,25).pageOffset,0);
console.log('PASS unified work excludes completed models; historical pagination and stable evidence signature');

// Deleted copies cannot make a live cut or its catalogue identity ambiguous.
context.db.cuts.push({...completed,deleted:true});context.db.products.push({...context.db.products[0],deleted:true});
assert.equal(api.cutIndex9709().cuts.get('done-1').id,'done-1');assert.equal(api.cutIndex9709().products.get('11').name,'Camisola Liliane');
const wrong={...completed,id:'wrong-model',actualCutGrade:[{productId:12,color:'Preto',size:'P',qty:100}]};
const badGrade=api.completedCutHistory([wrong],api.cutIndex9709()).rows[0];assert.equal(badGrade.grade.length,0);assert(badGrade.reasons.includes('Grade realizada a conferir'));
const empty={...completed,id:'zero',pieces:0,actualCutGrade:[{productId:11,color:'Preto',size:'P',qty:0}]};assert.equal(api.completedCutHistory([empty],api.cutIndex9709()).rows[0].grade.length,0);
console.log('PASS live identity and exact model in history');

context.db.orders[0].grade=[{productId:11,color:'Preto',size:'P',qty:100}];
const proof=api.cutActionProof9820(cut,api.cutIndex9709());assert.equal(proof.pieces,100);assert.equal(proof.productId,'11');assert.equal(proof.grade[0].color,'Preto');assert.equal(proof.materials.length,1);assert.equal(proof.canWrite,false);
assert.equal(api.cutActionProof9820({...cut},api.cutIndex9709()),null);
console.log('PASS required cut actions exact identity and complete grade');

// Complete separation checklist keeps the actual adjusted grade and materials by color.
context.db.cuts[0].actualCutGrade=[{productId:11,color:'Preto',size:'P',qty:40},{productId:11,color:'Rubi',size:'M',qty:60}];
const colored=api.cutActionProof9820(context.db.cuts[0],api.cutIndex9709());assert.equal(colored.gradeSource,'realizada');assert.equal(colored.pieces,100);assert.equal(colored.materials[0].byColor.length,2);assert.equal(colored.materials[0].byColor[0].pieces,40);assert.equal(colored.materials[0].byColor[1].pieces,60);

// P0 real-world shape, anonymized identifiers: zero consumption and mismatched material linkage never become confirmed consumption or rolls.
context.db.cuts[0].actualCutGrade=[{productId:11,color:'Preto',size:'P',qty:20},{productId:11,color:'Preto',size:'M',qty:40},{productId:11,color:'Preto',size:'G',qty:40},{productId:11,color:'Preto',size:'GG',qty:20},{productId:11,color:'Branco',size:'P',qty:10},{productId:11,color:'Branco',size:'M',qty:20},{productId:11,color:'Branco',size:'G',qty:20},{productId:11,color:'Branco',size:'GG',qty:10},{productId:11,color:'Rubi',size:'P',qty:20},{productId:11,color:'Rubi',size:'M',qty:40},{productId:11,color:'Rubi',size:'G',qty:40},{productId:11,color:'Rubi',size:'GG',qty:20}];
context.db.products[0].materials=[{name:'Tule',qty:0,unit:'m'},{name:'Alpinia',qty:.6,unit:'m',materialId:5},{name:'Papiro',qty:.08,unit:'m',materialId:6}];
context.db.materials=[{id:5,name:'Sanduiche 16',unit:'m',purchaseUnit:'rolo',purchaseConversion:100},{id:6,name:'Papiro',unit:'m',purchaseUnit:'rolo',purchaseConversion:50}];
const beforeChecklist9825=JSON.stringify(context.db),real=api.cutActionProof9820(context.db.cuts[0],api.cutIndex9709());
assert.equal(real.pieces,300);assert.equal(real.materials[0].amount,null);assert.match(real.materials[0].issues[0],/Consumo zerado/);
assert.equal(real.materials[1].amount,180);assert.equal(real.materials[1].rolls,null);assert.equal(real.materials[1].linkOK,false);assert.match(real.materials[1].issues.join(' '),/Sanduiche 16/);
assert.equal(real.materials[1].byColor[0].amount,72);assert.equal(real.materials[1].byColor[0].rolls,null);
assert.equal(real.materials[2].amount,24);assert.equal(real.materials[2].rolls,1);assert.equal(real.materials[2].linkOK,true);
assert.equal(JSON.stringify(context.db),beforeChecklist9825);
console.log('PASS 300-piece matrix and material integrity without changing catalogue or stock');

// Each material's individual color quantities must be checked, not merely its total.
assert.deepEqual(JSON.parse(JSON.stringify(real.materials[1].byColor.map(x=>[x.color,x.pieces,x.amount]))),[['Preto',120,72],['Branco',60,36],['Rubi',120,72]]);
assert.deepEqual(JSON.parse(JSON.stringify(real.materials[2].byColor.map(x=>[x.color,x.pieces,Number(x.amount.toFixed(2)),x.rolls]))),[['Preto',120,9.6,1],['Branco',60,4.8,1],['Rubi',120,9.6,1]]);
console.log('PASS exact per-color requirements and separate roll rounding');

// The new action is available on a unique live model, including finalized cards.
context.window.__HLGB_AUTH_READY=true;context.canOpenPage=()=>true;
let opened='';context.window.openHlgbCutMaterialSheet=id=>{opened=String(id)};
assert.equal(api.materialActionProof9937('cut-48').id,'cut-48');
assert.equal(api.materialActionProof9937('done-1').id,'done-1');
assert.equal(api.materialActionProof9937('unknown'),null);
const children=[];const host={isConnected:true,querySelector:()=>children.find(x=>x.dataset.hlgbMaterialAction9937)||null,appendChild:x=>children.push(x)};
context.document.createElement=()=>({dataset:{},remove(){const i=children.indexOf(this);if(i>=0)children.splice(i,1)}});
assert.equal(api.addMaterialAction9937(host,'done-1'),true);
assert.equal(api.addMaterialAction9937(host,'done-1'),true);assert.equal(children.length,1);
assert.match(children[0].textContent,/Grade e aproveitamento/);
children[0].onclick();assert.equal(opened,'done-1');
context.canOpenPage=()=>false;opened='';children[0].onclick();assert.equal(opened,'');assert.equal(api.addMaterialAction9937(host,'done-1'),false);assert.equal(children.length,0);
console.log('PASS aproveitamento: access on active and finalized exact model, no duplicate button, permission rechecked');

context.canOpenPage=()=>true;
const actions=[];
const card={isConnected:true,dataset:{completedCutId:'done-1'},querySelector(sel){const key=sel.match(/data-hlgb-checklist-action9941="([^"]+)"/)?.[1];return actions.find(x=>x.dataset.hlgbChecklistAction9941===key)||null},appendChild(x){actions.push(x)}};
context.document.createElement=()=>({dataset:{},remove(){const i=actions.indexOf(this);if(i>=0)actions.splice(i,1)}});
assert(api.historyChecklistActions9941(card,'done-1'));
assert.equal(actions.length,3);const print=actions.find(x=>x.dataset.hlgbChecklistAction9941==='print');assert.equal(print.textContent,'Imprimir checklist');
api.historyChecklistActions9941(card,'done-1');assert.equal(actions.length,3);assert.strictEqual(actions.find(x=>x.dataset.hlgbChecklistAction9941==='print'),print);
print.remove();api.historyChecklistActions9941(card,'done-1');assert.equal(actions.length,3);assert.notStrictEqual(actions.find(x=>x.dataset.hlgbChecklistAction9941==='print'),print);
actions.splice(0);const nativePrint={isConnected:true,style:{},closest:()=>null};let nativePresent=true;
const nativeFixtureRow9941={querySelectorAll(sel){return nativePresent&&sel==='.hlgb-native-cut-checklist-print9824'?[nativePrint]:[]}};
api.reconcileChecklistActions9941(card,'done-1',()=>true,nativeFixtureRow9941);assert.equal(actions.length,2);
nativePresent=false;api.reconcileChecklistActions9941(card,'done-1',()=>true,nativeFixtureRow9941);assert.equal(actions.length,3);
context.canOpenPage=()=>false;assert.equal(api.historyChecklistActions9941(card,'done-1'),false);
console.log('PASS finalized and active checklist: stable actions, no duplicates, missing native or replaced print restored');

// A material exclusive to one colour cannot consume the whole model grade.
(function specificMaterialColor9951(){const p=context.db.products.find(x=>String(x.id)==='11'&&!x.deleted),old=p.materials;const oldMaterials=context.db.materials;context.db.materials=[{id:6,name:'Papiro',unit:'m',purchaseUnit:'rolo',purchaseConversion:50}];try{
 p.materials=[{name:'Papiro',materialId:6,unit:'m',qty:.5,color:'Rubi'},{name:'Papiro',materialId:6,unit:'m',qty:.5,color:'Cor inexistente'}];
 const cut=context.db.cuts.find(x=>x.id==='cut-48'),saved=cut.actualCutGrade;try{cut.actualCutGrade=[{productId:11,color:'Preto',size:'P',qty:40},{productId:11,color:'Rubi',size:'M',qty:60}];
 const v=api.cutActionProof9820(cut,api.cutIndex9709());assert.equal(v.pieces,100);assert.equal(v.materials[0].amount,30);assert.equal(v.materials[0].byColor.length,1);assert.equal(v.materials[0].byColor[0].pieces,60);assert.equal(v.materials[0].rolls,1);assert.equal(v.materials[1].amount,null);assert.equal(v.materials[1].rolls,null);assert.equal(v.materials[1].byColor.length,0);assert.match(v.materials[1].issues.join(' '),/Cor específica/);
 }finally{cut.actualCutGrade=saved}
 }finally{p.materials=old;context.db.materials=oldMaterials}console.log('PASS specific colour material uses only its grade, missing colour requires review')})();

// v99.85: default urgency + order date; quantity filters do not invent missing quantities.
assert(api.compareCut9712({id:'a',meta:{priority:'Urgente',orderDate:'2026-12-03'}},{id:'b',meta:{priority:'Padrão',orderDate:'2026-11-01'}},'')<0);
assert(api.compareCut9712({id:'a',meta:{priority:'Urgente',orderDate:'2026-11-01'}},{id:'b',meta:{priority:'Urgente',orderDate:'2026-12-03'}},'')<0);
assert(api.matchesCut9709(priced,{minQty:99,maxQty:100}));assert(!api.matchesCut9709(priced,{minQty:101}));assert(!api.matchesCut9709(unknown,{minQty:0}));
console.log('PASS queue priority, order date and quantity filters');

// Regression: completed cuts' destination controls are essential, never hidden by extra sections.
{
 const panel=(id,heading)=>({id,dataset:{},style:{display:'none'},querySelector:()=>({textContent:heading}),contains:n=>n===box||n===search});
 const box={childNodes:[{}]},search={},native=panel('','Atribuição de corte para produção'),tracking=panel('cutTracking9173','Produção aguardando destino'),extra=panel('','Cortes do dia');
 const page={querySelectorAll:()=>[native,tracking,extra],contains:p=>p===tracking||p===native};
 const elements={corte:page,cutAssignmentQueue:{closest:()=>native},cutTracking9173:tracking,cutTrackRows9173:box,cutTrackSearch9173:search};
 context.document.getElementById=id=>elements[id]||null;context.window.__HLGB_AUTH_READY=true;context.canOpenPage=()=>true;context.window.openCutAssignment=()=>{};context.window.hlgbCutStepQueues9528={};
 context.localStorage.getItem=()=>null;api.applyExtraState();assert.equal(tracking.style.display,'');assert.equal(native.style.display,'none');assert.equal(extra.style.display,'none');
 box.childNodes=[];api.applyExtraState();assert.equal(native.style.display,'');assert.equal(tracking.style.display,'none');
 box.childNodes=[{}];context.localStorage.getItem=()=>'1';api.applyExtraState();assert.equal(tracking.style.display,'');assert.equal(native.style.display,'none');
 assert(src.includes('Atribuir local de produção / facção'));console.log('PASS destination always visible with legacy fallback and no double list');
}
