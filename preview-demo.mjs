// Run the proposed parser and the search service from a separate, trusted build.
// No fork modules are imported by the main app or by preview-test.mjs.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, readdirSync, realpathSync, rmdirSync, unlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';
import {fileURLToPath, pathToFileURL} from 'node:url';

const [fork, flag, ...extra] = process.argv.slice(2);
if (!fork || (flag && flag !== '--write') || extra.length) {
  throw Error('Usage: node preview-demo.mjs <built-knolo-checkout> [--write]');
}
const checkout = realpathSync(resolve(fork));
const tools = join(checkout, 'packages', 'knolo-tools');
const core = join(checkout, 'packages', 'core');
const evidence = fileURLToPath(new URL('./evidence/', import.meta.url));
const snapshot = new URL('./preview-snapshot.json', import.meta.url);
const json = file => JSON.parse(readFileSync(file, 'utf8'));
const sha = input => createHash('sha256').update(input).digest('hex');
const source = {
  pr: 5016, commit: '647154adfaca6a0f8534cd1d9baec78fec152252',
  toolsVersion: '0.2.5', coreVersion: '6.2.8',
  parserSourceSha256: '8067bebaef38c92e3c5cb12dc6135a486c542bf6d469ca067e38f24f0d537fcd'
};
assert.equal(json(join(tools, 'package.json')).version, source.toolsVersion);
assert.equal(json(join(core, 'package.json')).version, source.coreVersion);
assert.equal(realpathSync(join(checkout, 'node_modules', '@knolo', 'core')), realpathSync(core));
assert.equal(sha(readFileSync(join(tools, 'src', 'index.ts'), 'utf8').replaceAll('\r\n', '\n')), source.parserSourceSha256);
const {previewKnoloSearch, KnoloOpenClawService} = await import(pathToFileURL(join(tools, 'dist', 'index.js')));
const pin = json(join(evidence, 'pin.json'));
const path = join(evidence, 'files.v5');
assert.equal(sha(readFileSync(path)), pin.sha256);
const caller = {agentId: 'reviewer'};
const mount = {id: 'files', path, ...pin, policyPath: join(evidence, 'policy.json'),
  agents: [caller.agentId], principal: 'box:reader'};
const limit = 3;
const examples = [
  ['short', '費用'],
  ['quoted', '"費用"'],
  ['full', '"費用不完整"'],
  ['filtered', 'the UNKNOWN fees FEES?'],
  ['or-short', '費用 OR "費用"'],
  ['any', '"費用不完整" OR "duplicate ticket"'],
  ['partial', '"費用不完整" "duplicate ticket"']
];

async function measure(service, auditDir, id, query) {
  const before = readdirSync(auditDir).sort();
  const preview = previewKnoloSearch(query);
  assert.deepEqual(readdirSync(auditDir).sort(), before, 'Preview wrote to the audit directory');
  const {hits, receipts} = await service.search({query, imageIds: [mount.id], limit}, caller);
  assert.equal(receipts.length, 1);
  const [{receiptId, imageId, match, stateRoot, planRoot, resultRoot}] = receipts;
  assert.match(receiptId, /^qr_[a-f0-9]{24}$/);
  await service.verifyReceipt(receiptId);
  const record = json(join(auditDir, receiptId + '.json'));
  const {queryResult, authorization} = record;
  const {mode, terms} = queryResult.plan.textQuery;
  assert.equal(record.query, query);
  assert.equal(record.receiptId, receiptId);
  assert.equal(record.byteSha256, pin.sha256);
  assert.equal(record.imageId, mount.id);
  assert.equal(imageId, mount.id);
  assert.equal(stateRoot, pin.stateRoot);
  assert.equal(queryResult.stateRoot, stateRoot);
  assert.equal(queryResult.planRoot, planRoot);
  assert.equal(queryResult.resultRoot, resultRoot);
  assert.equal(queryResult.plan.limit, limit);
  assert.deepEqual(terms, preview.terms);
  assert.equal(mode, match === 'partial' ? 'partial' : preview.mode);
  if (mode === 'partial') assert.equal(preview.mode, 'all');
  assert.equal(match, hits.length ? mode : 'none');
  assert.equal(record.match, match);
  assert.equal(record.hitCount, hits.length);
  assert.equal(authorization.decision, 'allow');
  assert.deepEqual(authorization.deniedHits, []);
  assert.deepEqual(authorization.allowedHits, queryResult.hits);
  assert.deepEqual(queryResult.hits, hits.map(({objectId, kind}) => ({objectId, kind})));
  assert.deepEqual(record.returned, hits.map(({objectId, start, end}) => ({objectId, start, end})));
  const cards = hits.map(hit => {
    for (const [field, value] of Object.entries(receipts[0])) assert.equal(hit[field], value);
    const card = /^source: corpus\/([a-z]+)\.md\n/.exec(hit.excerpt)?.[1];
    assert(card, 'Unexpected source in a returned chunk');
    assert.equal(hit.start, 0);
    assert.equal(hit.end, Buffer.byteLength(hit.excerpt));
    return {card, objectId: hit.objectId};
  });
  return {id, query, preview, search: {match, hits: cards},
    receipt: {mode, planRoot, resultRoot, authorizationRoot: authorization.authorizationRoot, verified: true}};
}

const auditDir = mkdtempSync(join(tmpdir(), 'exit-evidence-preview-'));
try {
  const service = await KnoloOpenClawService.create({mounts: [mount], auditDir});
  const [verified] = await service.verify(mount.id, caller);
  assert.equal(verified.valid, true);
  assert.equal(verified.byteSha256, pin.sha256);
  assert.equal(verified.stateRoot, pin.stateRoot);
  const cases = [];
  for (const [id, query] of examples) cases.push(await measure(service, auditDir, id, query));
  assert.equal(readdirSync(auditDir).length, cases.length);
  const result = {source, pin, limit, cases};
  if (flag === '--write') writeFileSync(snapshot, JSON.stringify(result, null, 2) + '\n');
  assert.deepEqual(result, json(snapshot));
  for (const row of cases) {
    const labels = row.search.hits.map(h => h.card).join(', ') || '0 hits';
    console.log(row.query, '·', row.preview.mode, '→', row.search.match, '·', labels);
  }
  console.log('PASS. Verified %d fresh receipts against one pinned V5 image. Snapshot %s.',
    cases.length, flag === '--write' ? 'written' : 'matched');
} finally {
  for (const name of readdirSync(auditDir)) {
    if (/^qr_[a-f0-9]{24}\.json$/.test(name)) unlinkSync(join(auditDir, name));
  }
  rmdirSync(auditDir);
}
