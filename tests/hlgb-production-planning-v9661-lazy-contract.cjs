'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
const loader=fs.readFileSync('app-stable3.html','utf8'),engine='hlgb-modules/producao/production-planning-v9661.js',view='hlgb-modules/producao/production-planning-view-v9661.js';
const list=loader.match(/const files=\[([\s\S]*?)\];\/\* A base/);assert(list,'canonical manifest required');
const files=[...list[1].matchAll(/'([^']+\.js)'/g)].map(m=>m[1]);
assert.equal(files.filter(x=>x===engine).length,1);assert(files.includes(view));
const start=loader.indexOf('const payrollGuardInBase='),end=loader.indexOf('function lazyPersonnel9906(',start);
const run=new Function('h','files',loader.slice(start,end)+';return appendFiles');
const eager=run('',files);assert(!eager.includes(engine));assert(eager.includes(view));for(const p of ['hlgb-modules/producao/joint-cut-core-v9628.js','hlgb-modules/producao/joint-cut-discovery-v9629.js','hlgb-modules/producao/fabric-remnant-policy-v9630.js','release-save-transport-v9320.js'])assert(eager.includes(p),p);
assert(loader.includes("planning:'hlgb-modules/producao/production-planning-v9661.js'"));
for(const p of new Set([...files,'app9240.html'])){if(p===engine||p===view||p==='release-projection-team-view.js'||p==='hlgb-modules/assistente/evidence-query-v9655.js')continue;assert(!fs.readFileSync(p,'utf8').includes('HLGBProductionPlanning9661'),'unexpected eager consumer: '+p)}
console.log('PASS deferred engine: canonical inventory preserved and no eager consumers in commercial base/manifest');

const projection=fs.readFileSync('release-projection-team-view.js','utf8');assert(projection.includes("mount?.('planning',area,active"));assert(projection.includes("plannerActor()===actor"));assert(projection.includes('if(active())mountPlanner()'));console.log('PASS administrative projection is explicitly connected to the same demand loader');

const assistant=fs.readFileSync('hlgb-modules/assistente/evidence-query-v9655.js','utf8');assert(assistant.includes("await ensure('planning')"));assert(assistant.includes('JSON.stringify(readSnapshot())!==JSON.stringify(snapshot)'));assert(assistant.includes('api.planningAreas(query)?.every(can)'));console.log('PASS evidence queries load planning only for declared planning routes');
