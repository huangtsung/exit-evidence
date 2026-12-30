import assert from 'node:assert/strict';
import {copyFileSync,mkdirSync,mkdtempSync,readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {audit} from './rules.mjs';
import {checkPolicyEvidence,parseClause,policySnapshot,verifyPolicy} from './policy-core.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const src = join(root,'policy');
const snapshot = policySnapshot();
const {v1,v2,lot} = snapshot;
assert.deepEqual(snapshot, JSON.parse(readFileSync(join(src,'snapshot.json'))));
assert.notEqual(v1.sha256,v2.sha256);
assert.notEqual(v1.stateRoot,v2.stateRoot);
assert.notEqual(v1.objectId,v2.objectId);
assert.notEqual(v1.receiptId,v2.receiptId);
assert.equal(v1.query,v2.query);
assert.deepEqual([v1.fallbackWindowMs,v2.fallbackWindowMs],[2000,1000]);
assert.equal(lot.exit.requested-lot.primary.at,1500);
assert.deepEqual(audit([lot],v1),{rows:[{rule:'paper',paperCents:750}],counted:1,subtotal:750});
assert.deepEqual(audit([lot],v2),{rows:[{rule:'sequence',paperCents:null,delta:1500}],counted:0,subtotal:0});
assert.deepEqual(audit([lot]),audit([lot],v1));
assert.throws(() => {v2.fallbackWindowMs = 2000},TypeError);
for (const v of [null,undefined,42,'v3','V1','__proto__','../v1',['v1']]) assert.throws(() => verifyPolicy(v),/Unknown policy version/);
for (const x of [null,{},v1.clause,...[0,-1,0.5,NaN,Infinity,60_001,'2000'].map(fallbackWindowMs => ({fallbackWindowMs}))])
  assert.throws(() => audit([lot],x),/Invalid fallback window/);
console.log('PASS. One request +1500 ms after rejection. v1 +750 cents, v2 null (excluded).');

// Tamper only with copies of the evidence. Never replace the originals.
const scratch = join(root,'.scratch');
mkdirSync(scratch,{recursive:true});
const dir = mkdtempSync(join(scratch,'policy-test-'));
const names = ['files.v5','pin.json','policy.json','window.md','window.receipt.json','window.verify.json','window.cite.json'];
for (const name of names) copyFileSync(join(src,'v1',name),join(dir,name));
assert.deepEqual(checkPolicyEvidence('v1',dir),v1);
assert.throws(() => checkPolicyEvidence('v2',dir),/Wrong policy pin/);
function rejectChange(name,change,pattern) {
  const path = join(dir,name);
  const data = readFileSync(path);
  writeFileSync(path,change(Buffer.from(data)));
  try { assert.throws(() => checkPolicyEvidence('v1',dir),pattern) }
  finally { writeFileSync(path,data) }
}
for (const name of ['files.v5','pin.json','window.md','window.receipt.json','window.verify.json','window.cite.json'])
  rejectChange(name,() => readFileSync(join(src,'v2',name)));
rejectChange('files.v5',b => {b[300] ^= 1; return b},/Wrong policy image/);
rejectChange('policy.json',b => b.toString().replace('"deny"','"allow"'));
rejectChange('window.receipt.json',b => b.toString().replace('"text": "deadline"','"text": "execution"'));
rejectChange('window.receipt.json',b => b.toString().replace('"start": 0','"start": 1'));
rejectChange('window.receipt.json',b => b.toString()+' '); // byte digest
rejectChange('window.md',b => b.toString().replace(v1.clause,''),/Policy source mismatch/);
const text = readFileSync(join(src,'v1','window.md'),'utf8').replace(/\r\n/g,'\n').trim();
// Isolate the pure parser and evaluator from the trust checks above. The same
// version label with two test-only thresholds must change the numeric decision.
for (const [deadline,cents] of [[1499,null],[1500,750]]) {
  const fixture = parseClause(text.replace('2000',String(deadline)),'v1');
  assert.equal(audit([lot],fixture).rows[0].paperCents,cents);
}
assert.throws(() => parseClause(text,'v2'),/Wrong policy version/);
assert.throws(() => parseClause(text.split('```')[0],'v1'),/Expected one final policy clause/);
assert.throws(() => parseClause(text+'\n'+text,'v1'),/Expected one final policy clause/);
for (const clause of ['','{}','{"version":"v1"}',v2.clause,'{"version":"v1","fallbackWindowMs":1000,"fallbackWindowMs":2000}',
  ...['0','1.5','-1','1e3','"1000"','null','60001','2000,"extra":0'].map(x => v1.clause.replace('2000',x))])
  assert.throws(() => parseClause(text.replace(v1.clause,clause),'v1'));
console.log('PASS. Wrong versions, crossed files, corrupt images, plan, range, digest, ACL and malformed clauses refused.');

// Hand-classified eligibility at each boundary. This table never reads the
// production time window. The independent ledger posts integer debits and credits.
const timings = [
  // delay, v1, v2
  [-1,false,false], [0,false,false], [1,true,true], [999,true,true], [1000,true,true],
  [1001,true,false], [1500,true,false], [1999,true,false], [2000,true,false], [2001,false,false]
];
const edits = {
  intact: () => {},
  quoteOnly: e => {delete e.fill},
  crossed: e => {e.fill.quoteId = 'Q-OTHER'},
  partial: e => {e.fill.qty--},
  simultaneous: e => {e.fill.at = e.exit.at},
  missingFee: e => {e.fill.fee = null}
};
const counts = {cases:0,gains:0,flat:0,losses:0,excluded:0};
for (const [offset,ok1,ok2] of timings) for (const [policy,timely] of [[v1,ok1],[v2,ok2]]) {
  for (const quote of [2800,9900]) for (const amount of [1450,2050,2800]) for (const fee of [null,0,25]) {
    for (const [scenario,edit] of Object.entries(edits)) {
      const e = structuredClone(lot);
      e.exit.requested = e.primary.at+offset;
      e.exit.at = e.exit.requested+100;
      e.exit.amount = quote;
      e.fill.at = e.exit.at+100;
      e.fill.amount = amount;
      e.buy.fee = fee;
      edit(e);
      const included = timely && scenario === 'intact' && fee !== null;
      const balance = included ? Number([-2000n,-BigInt(fee),BigInt(amount),-25n].reduce((a,b) => a+b)) : null;
      const actual = audit([e],policy);
      assert.equal(actual.rows[0].paperCents,balance,JSON.stringify([policy.version,offset,scenario,amount,fee]));
      assert.equal(actual.counted,Number(included));
      assert.equal(actual.subtotal,balance ?? 0);
      if (!timely) assert.deepEqual(actual.rows[0],{rule:'sequence',paperCents:null,delta:offset});
      counts.cases++;
      counts[!included ? 'excluded' : balance > 0 ? 'gains' : balance < 0 ? 'losses' : 'flat']++;
    }
  }
}
// 7 timely offsets for v1 + 3 for v2, each with 2 quotes × 3 fills × 2 known fees.
assert.deepEqual(counts,{cases:2160,gains:60,flat:20,losses:40,excluded:2040});
console.log('PASS. Independent two-version comparison.',counts);
