import assert from 'node:assert/strict';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readFileSync} from 'node:fs';
import {checkEvidence} from './bind.mjs';
import {audit} from './rules.mjs';
import {variants} from './cases.mjs';
import {catalog} from './catalog.mjs';
import {verifyKnoloReceiptBundleV1} from '@knolo/core';

const here=dirname(fileURLToPath(import.meta.url));
export function verifyRun(dir) {
const json=name=>JSON.parse(readFileSync(join(dir,name),'utf8'));
const i=json('index.json'), pin=json('pin.json');
const keys=Object.keys(catalog);
const pack=readFileSync(join(dir,'files.v5'));
assert.equal(pin.sha256,'bd578400ff4c93f1fe25b453bd772e14df10b83db1dbe4ca46ab35bf9b0698bf');
assert.equal(pin.stateRoot,'sha256-c395c52f18e211bbf36ee8507d92781ab68e521283aec31d7d77ecfa42638405');
assert.equal(i.verified.length,keys.length);
for(const k of keys){
  const real=checkEvidence(dir,k);
  assert.deepEqual(real,i.verified.find(r=>r.rule===k));
  const body=json(k+'.receipt.json');
  const report=verifyKnoloReceiptBundleV1(body,pack);
  assert.deepEqual(report,json(k+'.verify.json'));
  assert.equal(report.receiptId,real.receiptId);
}
for(const step of [0,1,2]) {
  const a=audit(variants(step));
  assert.equal(a.subtotal,[-150,-150,600][step]);
  for(const r of a.rows)assert(keys.includes(r.rule));
}
const changed=json('sequence.receipt.json');
changed.receipt.queryResult.plan.textQuery.terms[0].text='different';
assert.throws(()=>verifyKnoloReceiptBundleV1(changed,pack));
assert.throws(()=>checkEvidence(dir,'sequence','paper'),/Crossed citation/);
const corrupt=Buffer.from(pack);
corrupt[807]^=1;
assert.throws(()=>verifyKnoloReceiptBundleV1(json('paper.receipt.json'),corrupt));
console.log('PASS. Replayed all 10 redacted receipts and matched each to its own bilingual source.');
console.log('PASS. Rejected a valid receipt for the wrong card, a changed query plan and an altered image.');
console.log('A01  early quote -> valid quote -> hypothetical fill');
console.log('View -150 | -150 | +600 cents in the closed subset. No cash, no trades.');
}
if(process.argv[1]===fileURLToPath(import.meta.url))verifyRun(join(here,'evidence'));
