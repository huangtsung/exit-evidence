import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import fs from 'node:fs';
import {syncBuiltinESMExports} from 'node:module';
import {join} from 'node:path';
import {mock} from 'node:test';
import {fileURLToPath} from 'node:url';
import {auditBatch} from './batch.mjs';
import {compareBatch} from './policy-batch.mjs';

const root = fileURLToPath(new URL('.', import.meta.url));
const sample = 'samples/policy-batch.json';
const read = name => fs.readFileSync(join(root,name),'utf8');
const input = read(sample);
const lots = JSON.parse(input);
const comparison = compareBatch(input);
const {v1,v2,changes,policies} = comparison;
const snapshot = JSON.parse(read('policy/snapshot.json'));
assert.deepEqual(policies, {v1:snapshot.v1, v2:snapshot.v2});
assert.deepEqual(lots.map(lot => lot.exit.requested-lot.primary.at), [1500,1000,2000]);
assert.deepEqual([v1.total,v1.counted,v1.excluded,v1.subtotalCents,v1.byRule],
  [3,2,1,750,{paper:2,quote:1}]);
assert.deepEqual([v2.total,v2.counted,v2.excluded,v2.subtotalCents,v2.byRule],
  [3,1,2,0,{sequence:2,paper:1}]);
assert.deepEqual(v1.rows.map(r=>r.paperCents), [750,0,null]);
assert.deepEqual(v2.rows.map(r=>r.paperCents), [null,0,null]);
assert.deepEqual(changes, [
  {index:1,v1:{rule:'paper',paperCents:750},v2:{rule:'sequence',paperCents:null}},
  {index:3,v1:{rule:'quote',paperCents:null},v2:{rule:'sequence',paperCents:null}}
]);
assert.deepEqual(v1, auditBatch(input));
assert.deepEqual(v2, auditBatch(input,'json',policies.v2));
const csv = compareBatch(read('samples/lots.csv'),'csv');
assert.deepEqual(csv.v1, csv.v2);
assert.deepEqual(csv.changes, []);
assert.equal(csv.v2.subtotalCents,-150);

// A changed row can have zero cents in one policy and be excluded in the other.
const flat = structuredClone(lots[1]);
flat.exit.requested++;
const one = compareBatch(JSON.stringify([flat]));
assert.deepEqual(one.changes,[{index:1,v1:{rule:'paper',paperCents:0},v2:{rule:'sequence',paperCents:null}}]);
assert.deepEqual([one.v1.counted,one.v1.subtotalCents,one.v2.counted,one.v2.subtotalCents],[1,0,0,null]);

// A fallback fill reuses a failed-route ticket at the far end of the ledger.
// Both stay quarantined even if one would otherwise miss the tighter cutoff.
const last = structuredClone(lots[1]);
last.primary.ticket = lots[0].fill.ticket;
const middle = Array.from({length:1998}, (_,i) => ({lot:'X'+i, mode:'probe', note:'Synthetic'}));
for (const rows of [[lots[0],...middle,last], [last,...middle,lots[0]]]) {
  const reports = compareBatch(JSON.stringify(rows));
  assert.deepEqual(reports.changes, []);
  for (const report of [reports.v1,reports.v2]) {
    assert.equal(report.subtotalCents,null);
    assert.deepEqual(report.byRule,{duplicate:2,probe:1998});
    assert.equal(report.rows[0].rule,'duplicate');
    assert.equal(report.rows.at(-1).rule,'duplicate');
  }
}

// Feed altered receipt bytes only to this test process. No fixture or release
// file on disk is modified. Each fresh comparison must verify both versions.
for (const version of ['v1','v2']) {
  const path = join(root,'policy',version,'window.receipt.json');
  const original = fs.readFileSync;
  let changed = false;
  const stub = mock.method(fs,'readFileSync',(file,...args) => {
    const bytes = original(file,...args);
    if (file !== path) return bytes;
    changed = true;
    return Buffer.concat([bytes, Buffer.from(' ')]);
  });
  syncBuiltinESMExports();
  try {
    assert.throws(() => compareBatch(input), /^Error: Could not verify both policies\. No batch report issued\.$/);
    assert(changed);
  } finally {
    stub.mock.restore();
    syncBuiltinESMExports();
  }
}
assert.deepEqual(compareBatch(input),comparison);

const marker = 'PRIVATE_SENTINEL';
const compareCLI = 'policy-compare-cli.mjs', singleCLI = 'batch-cli.mjs';
const cli = (args, input='') => spawnSync(process.execPath, args,
  {cwd:root, input, encoding:'utf8', timeout:15000, windowsHide:true});
function success(args, input) {
  const {status,stdout,stderr} = cli(args,input);
  assert.equal(status,0,stderr);
  assert.equal(stderr,'');
  assert(!stdout.includes(marker));
  return JSON.parse(stdout);
}
const result = success([compareCLI,sample]);
assert.deepEqual(result.changes,changes);
assert.deepEqual(result.policies,policies);
for (const [version,report] of Object.entries({v1,v2})) {
  assert.deepEqual(success([singleCLI,sample,version]),{...report,policy:policies[version]});
  assert.deepEqual(result[version],{...report,rows:report.rows.map(({lot,...row})=>row)});
}
assert.deepEqual(success([singleCLI,'--json','v2'],input),{...v2,policy:policies.v2});
assert.deepEqual(success([compareCLI,'--csv'],read('samples/lots.csv')).changes,[]);
assert.deepEqual(success([compareCLI,'--json'],input.replaceAll('F01',marker)),result);
for (const [args,body,code] of [
  [[compareCLI,'--json'],marker,1],
  [[compareCLI,'--json'],input.replace('"lot":','"lot":"'+marker+'","lot":'),1],
  [[compareCLI,'--json'],Buffer.from([255]),1],
  [[compareCLI,marker+'.json'],'',1],
  [[compareCLI,sample,'v1'],'',2],
  [[singleCLI,sample,marker],'',2],
  [[singleCLI,sample,'v1',marker],'',2]
]) {
  const {status,stdout,stderr} = cli(args,body);
  assert.equal(status,code);
  assert.equal(stdout,'');
  assert(stderr && !stderr.includes(marker) && !stderr.includes(root));
}
console.log('PASS. Verified policies, row changes, 2,000-lot quarantine, redacted CLI, both corrupt receipts refused.');
