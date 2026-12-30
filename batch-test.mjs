import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {auditBatch} from './batch.mjs';
import {variants} from './cases.mjs';

const sample = format => readFileSync(new URL('./samples/lots.' + format, import.meta.url), 'utf8');
const csv = sample('csv'), json = sample('json');
const lines = csv.trimEnd().split(/\r?\n/);
const lots = JSON.parse(json);
const report = auditBatch(json);
assert.deepEqual(report, auditBatch(csv, 'csv'));
assert.deepEqual(report, auditBatch('\uFEFF' + lines.map(line =>
  line.split(',').map(c => '"' + c + '"').join(',')).join('\r\n') + '\r\n', 'csv'));
assert.deepEqual(report.byRule, {paper:3, fees:1, quote:1, match:1, duplicate:2});
assert.equal(report.total, 8);
assert.equal(report.counted, 3);
assert.equal(report.excluded, 5);
assert.equal(report.subtotalCents, -150);
assert.deepEqual(report.rows.map(r => r.paperCents), [550, -700, 0, null, null, null, null, null]);
assert.deepEqual(report.rows.map(r => r.rule), ['paper','paper','paper','fees','quote','match','duplicate','duplicate']);
assert.deepEqual(Object.keys(report.rows[0]), ['index','lot','rule','paperCents']);
assert.deepEqual(report.rows.map(r => r.index), [1,2,3,4,5,6,7,8]);
assert.deepEqual(report.rows.map(r => r.lot), lots.map(l => l.lot));

const batch = a => auditBatch(JSON.stringify(a));
const solo = row => batch([row]);
assert.equal(solo(lots[2]).subtotalCents, 0);
for (const item of [lots[3], lots[4], lots[5]]) {
  assert.equal(solo(item).subtotalCents, null);
  assert.equal(solo(item).counted, 0);
}
const balanced = structuredClone(lots.slice(0, 2));
balanced[1].exit.amount = 1500;
assert.equal(batch(balanced).subtotalCents, 0);
assert.equal(batch(balanced).counted, 2);
const noExit = [...lines[1].split(',').slice(0, 9), 'none', ...Array(8).fill('')];
assert.equal(auditBatch(lines[0] + '\n' + noExit.join(','), 'csv').rows[0].rule, 'missing');
const prior = [variants(0), variants(1), variants(2)].map(batch);
assert.deepEqual(prior.map(r => r.subtotalCents), [-150, -150, 600]);
assert.deepEqual(prior.map(r => r.rows[0].rule), ['sequence', 'quote', 'paper']);
// Pure evaluator only. The release receipts are checked in policy-batch-test.
// Vary one threshold while retaining the same label to exercise the actual
// numeric cutoff, including a valid break-even sale at the inclusive edge.
const flat = variants(2)[0];
flat.fill.amount = flat.buy.amount + flat.buy.fee + flat.fill.fee;
const delay = flat.exit.requested - flat.primary.at;
const exercise = fallbackWindowMs => auditBatch(JSON.stringify([flat]), 'json',
  {version:'exercise', fallbackWindowMs});
assert.equal(exercise(delay).subtotalCents, 0);
assert.equal(exercise(delay-1).subtotalCents, null);
assert.equal(exercise(delay-1).rows[0].rule, 'sequence');
for (const bad of [null, {}, 'v1', {fallbackWindowMs:0}, {fallbackWindowMs:'1000'}])
  assert.throws(() => auditBatch(json, 'json', bad), /Invalid fallback window/);
// Even a failed primary route can carry an identifier. It cannot reuse
// another lot's sale ticket, whichever row happens to appear first.
const route = variants(2)[0];
route.primary.ticket = 'invalid id';
assert.equal(solo(route).rows[0].rule, 'review');
route.primary.ticket = 'P-A01';
assert.equal(solo(route).subtotalCents,750);
route.primary.ticket = lots[0].exit.ticket;
for (const rows of [[route,lots[0]], [lots[0],route]]) {
  const quarantined = batch(rows);
  assert.deepEqual(quarantined.byRule,{duplicate:2});
  assert.equal(quarantined.subtotalCents,null);
}
for (const field of ['exit', 'fill']) {
  const item = variants(2)[0];
  delete item[field].amount;
  assert.equal(solo(item).rows[0].rule, 'review');
}
assert.equal(solo({...lots[0],exit:{...lots[0].exit,amount:null}}).rows[0].rule, 'review');
assert.equal(solo({...lots[0],mode:'external'}).rows[0].rule, 'review');

// A rejection field on an execution is contradictory. Do not silently
// ignore it or any other field that belongs to a different event type.
for (const [name,field,value] of [
  ['exit','result','no-route'], ['exit','requested',3000],
  ['buy','route','fallback'], ['buy','quoteId','Q-01']
]) {
  const changed=structuredClone(lots[0]);
  changed[name][field]=value;
  assert.throws(()=>solo(changed),/Unexpected JSON fields/);
}
for (const [name,field,value] of [['primary','kind','fill'],['fill','result','no-route']]) {
  const changed=variants(2)[0];
  changed[name][field]=value;
  assert.throws(()=>solo(changed),/Unexpected JSON fields/);
}
const synthetic = 'DO_NOT_ECHO_ME';
const redacted = solo({...lots[0],note:synthetic,exit:{...lots[0].exit,ticket:'S-' + synthetic}});
assert(!JSON.stringify(redacted).includes(synthetic));
for (const body of [
  '', '[]', 'null', 'true', '[false]', '[[]]', '{}', '[{}]', '[{"lot":"X"}]',
  '[{"lot":"X","mode":"paper","note":"ok","lot":"Y"}]',
  '[{"lot":"X","mode":"paper","note":"ok","\\u006cot":"Y"}]',
  '[{"lot":"X","mode":"paper","note":"ok","__proto__":{}}]',
  '[{"lot":"X","mode":"paper","note":"ok","buy":{"fee":1e-500}}]',
  '[{"lot":"X","mode":"paper","note":"ok","buy":{"fee":1.00000000000000001}}]',
  '[{"lot":"X","mode":"paper","note":"ok","buy":{"fee":0,"fee":1}}]',
  JSON.stringify([{...lots[0],lot:'<img>'}]),
  JSON.stringify([{...lots[0],note:'試'.repeat(700000)}]),
  JSON.stringify([{...lots[0],fee:synthetic}]), '{"note":"' + synthetic
]) assert.throws(() => auditBatch(body), error => !error.message.includes(synthetic));
assert.throws(() => auditBatch(lots));
assert.throws(() => auditBatch(csv, 'xlsx'));
for (const body of [
  '', lines[0], csv.replace('lot,', 'lots,'), csv.replace('L01,', 'bad,'),
  csv.replace('2000,', '20.00,'), csv.replace('2000,', '2e3,'),
  csv.replace('2000,', '-2000,'), csv.replace('2000,', '10000000001,'),
  csv.replace('PINE,', '"PINE,'), csv.replace('PINE,', 'PI"NE,'),
  csv.replace('paper,', 'live,'), csv.replace('fill,','none,'),
  csv.replace('L01,', 'L01,extra,'), csv.replace('L01,', 'L01\n')
]) assert.throws(() => auditBatch(body, 'csv'));

// The first and last rows share a sale ID. Quarantine both before aggregating.
const many = Array.from({length:2000}, (_, i) => {
  const lot = 'R' + i;
  return {...lots[0],lot,buy:{...lots[0].buy,lotId:lot,ticket:'B-' + lot},
    exit:{...lots[0].exit,lotId:lot,ticket:'S-' + (i === 1999 ? 'R0' : lot)}};
});
const manyCSV = many.map((row, i) => {
  const id = 'R' + i;
  return lines[1].replaceAll('L01', id).replace('S-' + id, row.exit.ticket);
});
const report2k = batch(many);
assert.deepEqual(report2k, auditBatch([lines[0], ...manyCSV].join('\n'), 'csv'));
assert.equal(report2k.counted, 1998);
assert.equal(report2k.subtotalCents, 1998 * 550);
assert.equal(report2k.rows[0].rule, 'duplicate');
assert.equal(report2k.rows.at(-1).rule, 'duplicate');
const reverse = batch([...many].reverse());
assert.equal(reverse.subtotalCents, report2k.subtotalCents);
assert.deepEqual(reverse.rows.map(r => [r.lot, r.rule]).reverse(), report2k.rows.map(r => [r.lot, r.rule]));
assert.throws(() => batch([...many, many[0]]));
assert.throws(() => auditBatch([lines[0], ...manyCSV, manyCSV[0]].join('\n'), 'csv'));

const cli = (arg, input='') => spawnSync(process.execPath, ['batch-cli.mjs', arg], {
  cwd:fileURLToPath(new URL('.', import.meta.url)), input, encoding:'utf8', timeout:12000, windowsHide:true
});
for (const format of ['csv', 'json']) {
  for (const r of [cli('samples/lots.' + format), cli('--' + format, sample(format))]) {
    assert.equal(r.status, 0, r.stderr);
    const {policy,...body}=JSON.parse(r.stdout);
    assert.equal(policy.version,'v1');
    assert.equal(policy.fallbackWindowMs,2000);
    assert.match(policy.receiptId,/^qr_/);
    assert.deepEqual(body,report);
  }
}
for (const r of [cli('--csv', synthetic), cli('--json', '{' + synthetic),
  cli(synthetic + '.json'), cli('--json', Buffer.from([255,255]))]) {
  assert.equal(r.status, 1);
  assert.equal(r.stdout, '');
  assert(!r.stderr.includes(synthetic));
}
console.log('PASS. CSV/JSON parity, 2,000 lots, duplicate quarantine, zero vs unknown, CLI and input checks.');
