// Publish predictions and failures as well as totals. Expected labels are
// read by the scorer only. Neither router imports this module or its inputs.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { catalog } from './catalog.mjs';
import { checkEvidence } from './bind.mjs';
import { routeQuestion } from './search.mjs';
import { routeQuestion as third } from './benchmarks/third-router.mjs';
import { routeQuestion as second } from './benchmarks/second-router.mjs';
import { routeQuestion as pilot } from './benchmarks/pilot-router.mjs';

const file = path => new URL(path,import.meta.url);
const read = path => readFileSync(file(path),'utf8').replace(/\r\n/g,'\n');
const json = path => JSON.parse(read(path));
const hash = path => createHash('sha256').update(read(path)).digest('hex');
const rules = Object.keys(catalog);
const sets = ['pilot-a','pilot-b','round-c','round-d','round-e','round-f','holdout-g','holdout-h'];
function prompts(name) {
  const pairs = json(name === 'original' ? 'questions.json' : 'benchmarks/'+name+'.json');
  if (sets.includes(name)) {
    assert.equal(pairs.length,25);
    for(const k of [...rules,'mixed',null]) assert.equal(pairs.filter(p=>p.expected===k).length,k===null?3:2);
  }
  return pairs.flatMap((p,i)=>['zh','en'].map(lang=>({
    id:name+'-'+(i+1)+'-'+lang, lang, input:p[lang], expected:p.expected
  })));
}

function score(rows) {
  const scores = {};
  for (const {lang,expected,rule,status} of rows) {
    const group = expected === null ? 'off' : expected === 'mixed' ? 'mixed' : lang;
    const stats = scores[group] ??= {n:0,correct:0,wrong:0,withheld:0,clarify:0};
    stats.n++;
    if (status==='clarify') stats.clarify++;
    stats[rule === null ? 'withheld' : rule === expected ? 'correct' : 'wrong']++;
  }
  return scores;
}

function predict(route, data) {
  const rows = data.map(({id,lang,input,expected})=>{
    const {rule,query,status,candidates} = route(input);
    if (rule !== null) {
      assert.equal(status,'match');
      assert.deepEqual(candidates,[rule]);
      assert.equal(query,catalog[rule].q);
    } else {
      assert.equal(query,null);
      assert.equal(status,candidates.length>1?'clarify':'abstain');
    }
    return {id,lang,expected,rule,status,candidates};
  });
  return {scores:score(rows),rows};
}

const holdout = () => sets.slice(-2).flatMap(prompts);

// Called by the real build + Knolo MCP replay. Reuse one exported and
// verified receipt for each distinct normalized query on the same image.
export async function compareHoldout({lookup,extract,onlyFullHit}) {
  const lookups = new Map();
  async function ask(query) {
    if (!query) return null;
    if (!lookups.has(query)) lookups.set(query,await lookup(query));
    return onlyFullHit(lookups.get(query));
  }
  const previous=[], current=[];
  for (const {id,lang,input,expected} of holdout()) {
    const baseline=extract(input);
    const {query,rule,status}=routeQuestion(input);
    const oldHit=await ask(baseline), newHit=await ask(query);
    assert.equal(newHit,rule,id+' must resolve to the exact authorized card');
    previous.push({id,lang,expected,query:baseline,rule:oldHit});
    current.push({id,lang,expected,query,rule:newHit,status});
  }
  return {receipts:lookups.size,scores:{previous:score(previous),current:score(current)},
    previous,current,lookups:[...lookups].map(([query,result])=>({query,...result}))};
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const seen = new Set();
  const setsByName = {};
  for (const name of ['original','practice',...sets]) {
    const list = prompts(name);
    for (const {input} of list) {
      assert.equal(typeof input,'string');
      assert(input.trim().length>0 && input.length<=600);
      const key=input.normalize('NFKC').toLowerCase().trim();
      assert(!seen.has(key),'Repeated item between sets');
      seen.add(key);
    }
    setsByName[name]=list;
  }
  for (const k of rules) {
    assert.equal(routeQuestion(catalog[k].q).rule,k);
    assert.equal(checkEvidence(fileURLToPath(file('evidence/')),k).query,catalog[k].q);
  }
  for (const invalid of ['',null,123,' '.repeat(5),'a'.repeat(601),'<i>duplicate ticket</i>']) {
    assert.equal(routeQuestion(invalid).status,'abstain');
  }
  const earlier=['original','practice',...sets.slice(0,-2)].flatMap(s=>setsByName[s]);
  for(const r of predict(routeQuestion,earlier).rows) {
    assert.equal(r.rule,r.expected==='mixed'?null:r.expected,r.id+' development regression');
  }
  const results = {};
  const versions=[
    ['A','benchmarks/pilot-router.mjs',pilot],
    ['B','benchmarks/second-router.mjs',second],
    ['C','benchmarks/third-router.mjs',third],
    ['D','search.mjs',routeQuestion]
  ];
  for (const [i,[name,path,route]] of versions.entries()) {
    const lock = json('benchmarks/lock-'+(i+1)+'.json');
    assert.equal(lock.version,name);
    assert.equal(hash(path),lock.sha256);
    const inputs=sets.slice(i*2,i*2+2).flatMap(key=>setsByName[key]);
    results[name]=predict(route,inputs);
    console.log(name,results[name].scores);
  }
  const {zh,en,off,mixed}=results.D.scores;
  assert(zh.correct+en.correct>=64 && zh.wrong+en.wrong<=8);
  assert(off.withheld+mixed.withheld>=16);
  if (process.argv.includes('--write')) writeFileSync(file('benchmarks/results.json'),JSON.stringify(results,null,2)+'\n');
  assert.deepEqual(results,json('benchmarks/results.json'));
  console.log('PASS.',earlier.length,'development prompts. Reproduced four frozen rounds. See SEARCH.md for errors.');
}
