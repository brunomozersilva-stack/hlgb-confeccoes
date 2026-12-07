'use strict';
const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const panel=fs.readFileSync('release-health-monitor-panel-v9541.js','utf8');
const auditor=fs.readFileSync('release-internal-auditor.js','utf8');
const loader=fs.readFileSync('app-stable3.html','utf8');
test('bot report has dedicated navigation without an embedded Auditor button',()=>{
 for(const label of ['hlgbBotReportNav9543','hlgbBotReportTab9543','📥 Relatório do Bot','hlgbAuditorOpenBot9543']){
  assert.ok(auditor.includes(label),'Missing visible access: '+label);
 }
 assert.ok(auditor.includes('hlgbHourlyHealthPanel9541'));
 assert.doesNotMatch(auditor,/onclick="hlgbAuditorOpenBot9543\(\)"/);
 assert.ok(panel.includes('openStandalone,refresh'));
 assert.ok(loader.includes('release-health-monitor-panel-v9541.js'));
});
test('standalone monitor does not need operational data or Supabase writes',()=>{
 assert.ok(panel.includes("openModal('📊 Monitor de Saúde do HLGB'"));
 assert.ok(panel.includes("id=\"hlgbMonitorStandaloneActions9543\""));
 assert.doesNotMatch(panel,/method:\s*['"](?:POST|PATCH|PUT|DELETE)['"]/);
 assert.doesNotMatch(panel,/indexedDB\.deleteDatabase|localStorage\.clear\(|service_role/i);
});
test('when GitHub API is unavailable, download still exports truthful failure diagnostic',()=>{
 assert.match(panel,/hlgb-hourly-health-access-diagnostic/);
 assert.match(panel,/status:'not_verified'/);
 assert.match(panel,/if\(d\)d.disabled=!latest&&!error/);
 assert.match(panel,/if\(!latest&&!error\)return false/);
 assert.doesNotThrow(()=>new vm.Script(panel));
});

test('reclaimer excludes standalone Bot toolbar and only mutates current Auditor host',()=>{const s=fs.readFileSync('release-auditor-single-ui-reclaim-v9434a.js','utf8');assert.ok(s.includes('.hlgb-auditor-actions:not(.hlgb-health-download-controls):not(#hlgbMonitorStandaloneActions9543)'));assert.ok(s.includes("host()?.querySelectorAll(':scope > button')"));assert.ok(s.includes('if(st.textContent!==css)'));assert.ok(s.includes('cancelBurst();const generation=burstGeneration'));assert.doesNotThrow(()=>new vm.Script(s));});

test('legacy Auditor engines cannot style or claim standalone Bot toolbar',()=>{for(const v of ['9426','9427','9429']){const s=fs.readFileSync('release-auditor-single-action-v'+v+'.js','utf8');assert.ok(!s.includes("'.hlgb-auditor-actions'"));assert.ok(!s.includes("'.hlgb-auditor-actions>button:not(#'"));assert.ok(s.includes('.hlgb-auditor-actions:not(.hlgb-health-download-controls):not(#hlgbMonitorStandaloneActions9543):not(.hlgb-health-standalone-actions):not(#hlgbMonitorStandaloneActions9543 *)'));assert.doesNotThrow(()=>new vm.Script(s));}});
