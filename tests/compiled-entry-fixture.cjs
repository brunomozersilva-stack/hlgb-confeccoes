'use strict';
const fs=require('node:fs'),assert=require('node:assert/strict');
// Compile only the actual Pages template includes in the static server fixture.
module.exports=async function routeCompiledEntry(page){
  const template=fs.readFileSync('app-atual.html','utf8'),loader=fs.readFileSync('app-stable3.html','utf8');
  assert.match(template,/include_relative app-stable3\.html/);
  const marker='<!-- HLGB_EMBEDDED_NOTES_9999 -->';
  assert.equal(loader.split(marker).length,2);
  const revision='a'.repeat(40);
  const parts=[...template.matchAll(/<script type="text\/plain" data-hlgb-embedded-notes="([^"]+)">\{% include_relative ([^ %]+) %\}<\/script>/g)];
  assert.ok(parts.length>=5);
  const compiled=loader.replace(marker,()=>'<script type="text/plain" id="hlgbCompiledRevision10002">'+revision+'</script>'+parts.map(m=>{assert.equal(m[1],m[2]);const code=fs.readFileSync(m[2],'utf8');assert.doesNotMatch(code,/<\/script/i);return '<script type="text/plain" data-hlgb-embedded-notes="'+m[1]+'">'+code+'</script>'}).join('\n'));
  await page.route('**/app-atual.html*',route=>route.fulfill({status:200,contentType:'text/html',body:compiled}));
  await page.route('**/hlgb-deployment-revision.txt*',route=>route.fulfill({status:200,contentType:'text/plain',body:revision}));
};
