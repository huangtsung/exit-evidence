// SPDX-License-Identifier: Apache-2.0
import assert from 'node:assert/strict';
import { runInNewContext } from 'node:vm';
import { timingContext } from './policy-context.mjs';
import { verifyPolicy } from './policy-core.mjs';

// The actual receipts must round-trip through both the module and the
// standalone function used by the offline page, without module globals.
const policies = {v1:verifyPolicy('v1'), v2:verifyPolicy('v2')};
assert.notEqual(policies.v1.receiptId,policies.v2.receiptId);
assert.throws(()=>verifyPolicy('v3'),/Unknown policy version/);
const embedded = runInNewContext('('+timingContext.toString()+')');
let cases=0;
function check(question,chosen=null) {
  const result=timingContext(question,chosen,policies);
  assert.deepEqual(structuredClone(embedded(question,chosen,policies)),result,question);
  cases++;
  return result;
}
for (const [version,limitMs] of [['v1',2000],['v2',1000]]) {
  const {receiptId}=policies[version];
  assert.equal(policies[version].version,version);
  assert.equal(policies[version].fallbackWindowMs,limitMs);
  assert.match(receiptId,/^qr_[a-f0-9]+$/);
  for (const delayMs of [-1,0,1,999,1000,1001,1500,2000,2001]) {
    const result=check('For policy '+version+', request fallback '+delayMs+' ms after reject?');
    assert.deepEqual(result,{status:'timing-only',source:'question',delayMs,versions:[version],
      checks:[{version,limitMs,receiptId,withinWindow:delayMs>0 && delayMs<=limitMs}]});
    assert.deepEqual(check('主路徑失敗後等'+delayMs+'毫秒再送備援請求',version),
      {...result,source:'selection'});
  }
}
for (const label of ['新舊版','兩個版本','兩版','both policies','v1 vs v2','第一版和第二版']) {
  const result=check(label+' 主路徑失敗後1.5秒才送備援請求');
  assert.equal(result.delayMs,1500,label);
  assert.equal(result.source,'question',label);
  assert.deepEqual(result.checks.map(c=>[c.version,c.receiptId,c.withinWindow]),
    [['v1',policies.v1.receiptId,true],['v2',policies.v2.receiptId,false]],label);
}
assert.equal(check('fallback deadline').source,'default');
assert.deepEqual(check('fallback deadline').versions,['v1']);
assert.equal(check('Ｖ２ 主路徑失敗後１．５秒才發請求').checks[0].withinWindow,false);
assert.equal(check('1,500 ms after rejection').delayMs,1500);
assert.equal(check('主路徑失敗後，1500毫秒再送備援').delayMs,1500);
assert.equal(check('1500 ms after the primary route fails').delayMs,1500);
assert.equal(check('Primary failed.').delayMs,null);
assert.equal(check('Primary failed, requested fallback 1.001 seconds later').delayMs,1001);
assert.equal(check('−0.001 seconds after the primary failed').delayMs,-1);
assert.equal(check('version two, 1500 ms after rejection').checks[0].withinWindow,false);
for(const label of ['v0','v3','V３','version #3','policy 4','third version','version three',
  'v2.1','v2beta','v1 and v3','VX','vZ','version X','第三版','版本三','3版','政策3','非新版','not v2']) {
  assert.deepEqual(check(label+' fallback 1500 ms after rejection','v1'),
    {status:'clarify',reason:'unknown-version',versions:[]},label);
}
assert.equal(check('fallback deadline','v3').reason,'unknown-version');
assert.equal(check('v2 fallback deadline','v1').reason,'version-conflict');
assert.equal(check('舊版備援請求','v2').reason,'version-conflict');
for (const question of [
  'How long after rejection?', 'fallback request 1500 ms', '1500 ms before rejection',
  '1000 ms or 1500 ms after rejection', '1000 or 1500 ms after rejection',
  '1000–1500 ms after rejection','about 1500 ms after rejection','within 1 second after rejection',
  'quote arrived 1500 ms after rejection','response 1.5 seconds after rejection',
  '1.5 ms after rejection','1.0001 seconds after rejection','1e3 ms after rejection',
  '9007199254740992 ms after rejection','1500 ms after the primary request',
  '主路徑失敗後約1.5秒才送備援','主路徑失敗後1500毫秒內才送備援','主路徑失敗後1秒半才送備援',
  '主路徑失敗後1秒或2秒送備援','主路徑失敗後1000到1500毫秒再送備援','主路徑失敗後1.5秒收到報價',
  '買入後1.5秒才送備援','1.5秒後才送備援','主路徑失敗後多久要送備援？'
]) {
  const result=check(question);
  assert.equal(result.delayMs,null,question);
  assert.equal(result.checks[0].withinWindow,null,question);
}
for (const bad of [undefined,policies.v2,{...policies.v1,receiptId:''},
  ...[0,1.5,60_001,NaN].map(fallbackWindowMs=>({...policies.v1,fallbackWindowMs}))]) {
  assert.throws(()=>timingContext('v1',null,{v1:bad}),/Missing policy/);
}
console.log('PASS. '+cases+' timing cases in module and standalone contexts, two verified policy receipts.');
