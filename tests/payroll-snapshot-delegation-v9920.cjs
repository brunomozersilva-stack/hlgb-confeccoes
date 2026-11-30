'use strict';
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const source=fs.readFileSync('release-payroll-snapshot-watch-v9354.js','utf8');let calls=0,clock=100000;
const snapshots=new Map([['id',{revision:12,data:{value:99}}]]);
const window={__HLGB_AUTH_READY:false,hlgbRecordSnapshots:{hubFinanceEntries:snapshots}};
const ctx={window,console,Date:class extends Date{static now(){return clock}},Number,Math,
 localStorage:{getItem(){throw Error('legacy must not read WAL')},setItem(){throw Error('must not write WAL')}},
 indexedDB:{open(){throw Error('must not open WAL')}},
 setInterval(){throw Error('no polling')},setTimeout(){throw Error('no duplicate schedule')}};
vm.createContext(ctx);vm.runInContext(source,ctx);
(async()=>{const api=window.hlgbPayrollSnapshotWatch9354;assert.equal((await api.recover()).reason,'not-authenticated');window.__HLGB_AUTH_READY=true;assert.equal((await api.recover()).reason,'authority-unavailable');window.hlgbHubFinanceWal9451={status:()=>({recordChainGuard:true}),reconcile:async(reason)=>{calls++;assert.equal(reason,'legacy-snapshot-watch');return {results:[{ok:true,removed:{total:2}},{ok:false,removed:{total:8,blocked:'operation-changed'}}]}}};assert.equal((await api.maintain()).removed,2);assert.equal((await api.recover()).reason,'cooldown');assert.equal(calls,1);clock+=31000;window.hlgbHubFinanceWal9451.reconcile=async()=>{throw Error('offline')};assert.equal((await api.recover()).reason,'reconcile-failed');assert.equal(snapshots.get('id').revision,12);assert.equal(snapshots.get('id').data.value,99);assert.equal(api.status().finalRecordGuardInstalled,true);console.log('PASS legacy watch delegates; no polling, no synthetic snapshot, no direct WAL access')})().catch(e=>{console.error(e);process.exit(1)});
