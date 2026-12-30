// Black-box acceptance. The only project code run here is the public CLI in a child process.
import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {hash} from 'node:crypto';
import {readFileSync} from 'node:fs';

function fixture(name, digest) {
  const bytes = readFileSync(new URL(name, import.meta.url), 'utf8').replaceAll('\r\n', '\n');
  assert.equal(hash('sha256', bytes), digest, 'Changed fixture ' + name);
  return JSON.parse(bytes);
}

const file = 'samples/independent.json';
const lots = fixture(file, '2088b251741a08886b3ecc13b175722064bad7f00bbc6cb328186855c935549c');
const expected = fixture('samples/independent-expected.json',
  '487716adc46929e620ef2e3efd358fa65f24d19c1e18e180d44b58d9be853ff2');

function check(spec, fromFile = false) {
  const indices = spec.indices ?? lots.map((_, i) => i + 1);
  const input = indices.map(i => lots[i - 1]);
  const result = spawnSync(process.execPath, ['policy-compare-cli.mjs', fromFile ? file : '--json'], {
    cwd: import.meta.dirname, encoding: 'utf8', timeout: 30000,
    input: fromFile ? undefined : JSON.stringify(input)
  });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, result.stderr);
  const report = JSON.parse(result.stdout);
  const answers = indices.map(i => {
    const [index, first, cents1, second, cents2] = expected.rows[i - 1];
    assert.equal(index, i);
    return {v1: {rule: first, paperCents: cents1}, v2: {rule: second, paperCents: cents2}};
  });
  for (const [version, limit] of [['v1', 2000], ['v2', 1000]]) {
    const policy = report.policies[version];
    assert.equal(policy.version, version);
    assert.equal(policy.fallbackWindowMs, limit);
    assert.deepEqual(JSON.parse(policy.clause), {version, fallbackWindowMs: limit});
    assert.ok(typeof policy.receiptId === 'string' && policy.receiptId.length > 0);
    const rows = answers.map((answer, i) => ({index: i + 1, ...answer[version]}));
    const {counted, subtotalCents} = spec[version];
    const byRule = spec[version].byRule ?? Object.fromEntries(
      Object.entries(Object.groupBy(rows, row => row.rule)).map(([key, group]) => [key, group.length])
    );
    const total = spec[version].total ?? indices.length;
    const excluded = spec[version].excluded ?? total - counted;
    assert.deepEqual(report[version], {total, counted, excluded, subtotalCents, byRule, rows});
  }
  assert.deepEqual(report.changes, spec.changes.map(index => ({index, ...answers[index - 1]})));
  for (const lot of input) {
    for (const token of [lot.lot, lot.note, lot.buy.ticket, lot.primary?.ticket, lot.exit?.ticket, lot.fill?.ticket]) {
      if (token) assert.equal(result.stdout.includes(token), false, 'Private input echoed by CLI');
    }
  }
}

check(expected, true);
for (const subset of expected.subsets) check(subset);
console.log('PASS 18 synthetic lots under both policies, 4 changes and 5 subset checks');
