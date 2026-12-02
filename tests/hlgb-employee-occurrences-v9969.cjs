'use strict';
const assert=require('node:assert/strict'),api=require('../hlgb-modules/financeiro/employee-occurrences-v9969.js');
(async()=>{
 const actor='00000000-0000-4000-8000-000000000001',id='00000000-0000-4000-8000-000000000002';let current=actor,allowed=true,remote=null,posts=0,mode='lost';
 const input={employeeId:'1',date:'2026-12-02',note:' Conferência '};
 const ctx={actor:()=>current,allowed:()=>allowed,employeeExists:v=>v==='1',today:()=>input.date,uuid:()=>id,request:async(q,o)=>{
  if(o.method==='POST'){posts++;const p=JSON.parse(o.body);assert.deepEqual(Object.keys(p).sort(),['employee_id','id','note','occurred_on']);remote={...p,created_by:actor,created_at:'2026-12-02T12:00:00Z'};if(mode==='lost')throw Error('timeout');return null}
  if(mode==='unreadable')throw Error('offline');if(mode==='wrong')return [{...remote,created_by:id}];if(mode==='duplicate')return [remote,remote];return remote?[remote]:[];
 }};
 const s=api.session(ctx);assert.equal((await s.save({...input,date:'2026-12-03'})).status,'invalid');assert.equal((await s.save({...input,employeeId:'missing'})).status,'invalid');assert.equal(posts,0);
 assert.equal((await s.save(input)).status,'confirmed');assert.equal(posts,1);assert.equal(s.pending(),false);
 mode='wrong';assert.equal((await s.save(input)).status,'unconfirmed');assert.equal(s.pending(),true);assert.equal((await s.save(input)).status,'reconcile-first');assert.equal(posts,2);
 mode='duplicate';assert.equal((await s.reconcile()).status,'unconfirmed');mode='unreadable';assert.equal((await s.reconcile()).status,'unconfirmed');mode='ok';assert.equal((await s.reconcile()).status,'confirmed');assert.equal(posts,2);
 assert.equal((await s.list('1')).status,'loaded');assert.equal((await s.list('2')).status,'forbidden');allowed=false;assert.equal((await s.list('1')).status,'forbidden');assert.equal((await s.save(input)).status,'forbidden');allowed=true;current=id;assert.equal((await s.save(input)).status,'forbidden');assert.equal(posts,2);
 console.log('PASS private occurrence history: exact cloud confirmation, uncertain response, permission and identity');
})().catch(e=>{console.error(e);process.exitCode=1});
