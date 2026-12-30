// Direct retrieval versus an extractive second query. Test labels are used
// only for scoring, never to select search terms or filter returned hits.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { verifyKnoloReceiptBundleV1 } from '@knolo/core';
import { KNOLO_SEARCH_STOPWORDS } from '@knolo/tools';

const text = path => readFileSync(new URL(path, import.meta.url), 'utf8');
const stops = new Set(KNOLO_SEARCH_STOPWORDS);
const words = line => new Set((line.toLowerCase().match(/[a-z]{4,}/g) ?? [])
  .filter(word => !stops.has(word)));
const clauses = line => line.match(/[\p{Script=Han}]{4,}/gu) ?? [];

// Exclude the title and the controlled English key from each card. The
// extractor knows no filenames, topic labels, case IDs or translated pairs.
export function makeExtractor(bodies) {
  const english = bodies.map(words);
  const chinese = bodies.map(clauses);
  const frequency = word => english.filter(doc => doc.has(word)).length;
  return question => {
    if (/\p{Script=Han}/u.test(question)) {
      // Knolo matches whole terms. Restore a complete clause when the
      // longest fragment of at least four Hanzi points to only one card.
      for (let n = Math.min(32, question.length); n >= 4; n--) {
        const fragments = new Set();
        for (const s of clauses(question)) {
          for (let i = 0; i + n <= s.length; i++) fragments.add(s.slice(i, i + n));
        }
        const matches = chinese.map(doc => doc.filter(c => [...fragments].some(s => c.includes(s))))
          .filter(list => list.length);
        if (matches.length > 1) return null;
        if (matches.length) return matches[0].sort((a,b) => a.length - b.length)[0];
      }
      return null;
    }
    // Rank overlaps by inverse document frequency. Two distinct content
    // words are required, so one accidental word cannot support a lookup.
    const terms = [...words(question)];
    const ranked = english.map(doc => {
      const overlap = terms.filter(w => doc.has(w));
      const score = overlap.reduce((n,w) => n + 1 / frequency(w), 0);
      return { overlap, score };
    }).filter(c => c.overlap.length >= 2).sort((a,b) => b.score - a.score);
    if (!ranked.length || Math.abs(ranked[0].score - (ranked[1]?.score ?? 0)) < 1e-9) return null;
    return ranked[0].overlap.sort((a,b) => frequency(a) - frequency(b)).slice(0,2).join(' ');
  };
}

function onlyFullHit(result) {
  return result?.match === 'all' && result.hits.length === 1 ? result.hits[0] : null;
}

function fixtures(verified) {
  const cases = JSON.parse(text('questions.json'));
  const byId = new Map(verified.map(x => [x.objectId, x.rule]));
  const rules = [...byId.values()];
  assert.equal(byId.size, 10);
  assert.deepEqual(cases.map(c => c.expected).filter(Boolean).sort(), [...rules].sort());
  assert.equal(cases.filter(c => c.expected === null).length, 2);
  const extract = makeExtractor(rules.map(k => text('corpus/' + k + '.md').split('\n').slice(4).join('\n')));
  return { cases, byId, extract };
}

export async function testQuestions({ search, exportReceipt, bytes, verified, compare }) {
  const { cases, byId, extract } = fixtures(verified);
  const ids = new Set();
  async function lookup(query) {
    const {hits, receipts} = await search(query);
    assert.equal(receipts.length, 1);
    const id = receipts[0].receiptId;
    assert.match(id, /^qr_[a-f0-9]+$/);
    assert(!ids.has(id));
    ids.add(id);
    const bundle = exportReceipt(id);
    const report = verifyKnoloReceiptBundleV1(bundle, bytes);
    assert.equal(report.receiptId, id);
    assert.equal(report.integrity, 'record-and-replay');
    assert.equal(report.decision, 'allow');
    assert.equal(report.redactedCaller, true);
    const r = bundle.receipt;
    assert.equal(r.query, query.normalize('NFKC'));
    const hitIds = hits.map(h => h.objectId);
    for (const group of [r.queryResult.hits, r.authorization.allowedHits, r.returned])
      assert.deepEqual(group.map(h => h.objectId), hitIds);
    for (const h of hits) {
      assert.equal(h.receiptId, id);
      assert.equal(h.stateRoot, report.stateRoot);
      assert(byId.has(h.objectId));
    }
    return { match:r.match, hits:hitIds.map(id => byId.get(id)) };
  }

  const rows = [];
  for (const item of cases) for (const language of ['en', 'zh']) {
    const question = item[language];
    const direct = await lookup(question);
    const query = extract(question);
    const assisted = query ? await lookup(query) : null;
    const candidate = onlyFullHit(assisted);
    rows.push({ language, question, expected:item.expected, direct, query, assisted, candidate });
  }
  const report = score(rows, ids.size);
  assert.deepEqual(report, JSON.parse(text('question-results.json')), 'Live retrieval changed, inspect every row');
  checkRows(report, verified);
  // Keep the original 44 receipt count separate. Share the same verified
  // lookup and full-hit criterion with the fresh comparison.
  if (compare) await compare({ lookup, extract, onlyFullHit });
  return report;
}

function score(rows, replayed) {
  const summary = {};
  for (const language of ['en', 'zh']) {
    const positive = rows.filter(r => r.language === language && r.expected);
    const controls = rows.filter(r => r.language === language && !r.expected);
    summary[language] = {
      questions:positive.length,
      directTop1:positive.filter(r => r.direct.hits[0] === r.expected).length,
      assistedUnique:positive.filter(r => r.candidate === r.expected).length,
      controls:controls.length,
      directControlHits:controls.filter(r => r.direct.hits.length).length,
      withheld:controls.filter(r => !r.candidate).length
    };
  }
  return { replayed, summary, rows };
}

// This is a regression test with known labels, not an oracle for new questions.
function checkRows(report, verified) {
  const { cases, extract } = fixtures(verified);
  assert.equal(report.rows.length, 24);
  assert.deepEqual(report, score(report.rows, 44));
  let i = 0;
  for (const item of cases) for (const language of ['en','zh']) {
    const row = report.rows[i++];
    assert.equal(row.language, language);
    assert.equal(row.question, item[language]);
    assert.equal(row.expected, item.expected);
    assert.equal(row.query, extract(row.question));
    assert.equal(row.candidate, onlyFullHit(row.assisted));
    assert.equal(row.candidate, item.expected, 'Wrong or absent card for ' + row.question);
    if (!item.expected) assert.equal(row.query, null);
  }
  assert.deepEqual(report.summary, {
    en:{questions:10, directTop1:8, assistedUnique:10, controls:2, directControlHits:1, withheld:2},
    zh:{questions:10, directTop1:0, assistedUnique:10, controls:2, directControlHits:0, withheld:2}
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const report = JSON.parse(text('question-results.json'));
  const { verified } = JSON.parse(text('evidence/index.json'));
  checkRows(report, verified);
  assert.equal(onlyFullHit({match:'partial', hits:['fees']}), null);
  assert.equal(onlyFullHit({match:'all', hits:['fees','paper']}), null);
  const tied = makeExtractor(['alpha beta 共同片語', 'alpha beta 共同片語']);
  assert.equal(tied('alpha beta?'), null);
  assert.equal(tied('共同片語？'), null);
  const crossed = structuredClone(report.rows);
  [crossed[0].assisted, crossed[2].assisted] = [crossed[2].assisted, crossed[0].assisted];
  assert.throws(() => checkRows(score(crossed,44), verified), assert.AssertionError);
  console.log('PASS. Checked saved question results, rewrites, ties and crossed hits. Run replay for fresh searches.');
}
