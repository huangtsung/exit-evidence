// Offline check using the app's released core and explicit parser expectations.
// Only preview-demo.mjs runs the proposed parser and verifies fresh receipts.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {evaluateKnowledgeQueryPolicyV5, mountKnowledgeImageV5, queryKnowledgeImageV5,
  verifyKnowledgeImageV5} from '@knolo/core';
import {hash} from './bind.mjs';

const read = file => readFileSync(new URL(file, import.meta.url));
const json = file => JSON.parse(read(file));
const saved = json('preview-snapshot.json');
const bytes = read('evidence/files.v5');
const policy = json('evidence/policy.json');
verifyKnowledgeImageV5(bytes);
const image = mountKnowledgeImageV5(bytes);
const pin = {sha256: hash(bytes), stateRoot: image.stateRoot};
assert.deepEqual(pin, json('evidence/pin.json'));
assert.equal(pin.sha256, 'bd578400ff4c93f1fe25b453bd772e14df10b83db1dbe4ca46ab35bf9b0698bf');
const source = {
  pr: 5016, commit: '647154adfaca6a0f8534cd1d9baec78fec152252',
  toolsVersion: '0.2.5', coreVersion: '6.2.8',
  parserSourceSha256: '8067bebaef38c92e3c5cb12dc6135a486c542bf6d469ca067e38f24f0d537fcd'
};
const limit = 3;
const phrase = text => ({text, phrase: true});
const word = text => ({text, phrase: false});
const dropped = (text, reason) => ({...word(text), reason});
const short = dropped('費用', 'short');
const both = [phrase('費用不完整'), phrase('duplicate ticket')];
// This fixture distinguishes a retained term with no hits from a term removed
// before lookup. The last pair distinguishes identical cards with different plans.
const expected = [
  ['short', '費用', 'all', [], [short], 'none', []],
  ['quoted', '"費用"', 'all', [phrase('費用')], [], 'none', []],
  ['full', '"費用不完整"', 'all', [phrase('費用不完整')], [], 'all', ['fees']],
  ['filtered', 'the UNKNOWN fees FEES?', 'all', [word('unknown'), word('fees')],
    [dropped('the', 'stopword'), dropped('fees', 'duplicate')], 'all', ['fees']],
  ['or-short', '費用 OR "費用"', 'any', [phrase('費用')], [short], 'none', []],
  ['any', '"費用不完整" OR "duplicate ticket"', 'any', both, [], 'any', ['duplicate', 'fees']],
  ['partial', '"費用不完整" "duplicate ticket"', 'all', both, [], 'partial', ['duplicate', 'fees']]
];
const cases = expected.map(([id, query, initial, terms, dropped, match, cards]) => {
  const run = mode => queryKnowledgeImageV5(image, {
    version: 1, source: 'knowledge-image-v5', kind: 'chunk', filters: [], search: null, limit,
    textQuery: {mode, terms, rank: 'relevance'}
  });
  const mode = match === 'partial' ? 'partial' : initial;
  if (mode === 'partial') {
    assert.deepEqual(run('all').hits, []);
    assert.deepEqual(run('any').hits, run('partial').hits);
  }
  const result = run(mode);
  const auth = evaluateKnowledgeQueryPolicyV5(image, result, policy, 'box:reader', 'query');
  assert.equal(auth.decision, 'allow');
  assert.deepEqual(auth.allowedHits, result.hits);
  assert.equal(result.hits.length, cards.length, id);
  const hits = result.hits.map(({objectId}, index) => {
    const card = cards[index];
    const object = image.objects.find(item => item.id === objectId);
    const text = Buffer.from(object.bytes).toString('utf8');
    assert(text.startsWith('source: corpus/' + card + '.md\n'), id);
    assert.equal(text.slice(text.indexOf('\n\n') + 2), read('corpus/' + card + '.md').toString().trim().replaceAll('\r\n', '\n'));
    return {card, objectId};
  });
  const {planRoot, resultRoot} = result;
  if (id === 'filtered') {
    const baseline = json('evidence/fees.receipt.json').receipt;
    assert.equal(baseline.query, 'unknown fees');
    assert.deepEqual(result, baseline.queryResult);
  }
  return {id, query, preview: {mode: initial, terms, dropped}, search: {match, hits},
    receipt: {mode, planRoot, resultRoot, authorizationRoot: auth.authorizationRoot, verified: true}};
});
// Exact equality also rejects extra keys such as local paths, timestamps or audit IDs.
assert.deepEqual(saved, {source, pin, limit, cases});
console.log('PASS. Replayed %d saved search plans and checked terms, ordered cards and authorization roots.', cases.length);
