// SPDX-License-Identifier: Apache-2.0
// Reconstruct every original result independently of any later router.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync,writeFileSync} from 'node:fs';
import {routeQuestion as previous} from './intent.mjs';
import {routeQuestion as published} from './search.mjs';
import {routeQuestion as frozen} from './intent-next.mjs';
import {catalog} from './catalog.mjs';
const read=file=>readFileSync(new URL(file,import.meta.url),'utf8');
const json=id=>JSON.parse(read(id+'.json'));
const sha=createHash('sha256').update(read('intent-next.mjs')).digest('hex');
assert.equal(sha,'156d84e71a6f001954da581a8022c57508cb54d2bd62ff8e87bd8de8358a2484');
const normalize=t=>t.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]/gu,'');
const seen=new Set();
for(const id of ['questions',...['practice','pilot-a','pilot-b','round-c','round-d','round-e','round-f','holdout-g','holdout-h'].map(id=>'benchmarks/'+id)]) {
  for(const {zh,en} of json(id)) for(const value of [zh,en]) seen.add(normalize(value));
}
for(const r of json('benchmarks/blind-results').rows) seen.add(normalize(r.question));
const inputs=[];
for (const lang of ['zh','en']) for (const writer of ['a','b']){
  const group='fresh-'+lang+'-'+writer;
  const questions=json('benchmarks/'+group);
  assert.equal(questions.length,50);
  for(const label of [...Object.keys(catalog),'mixed',null]){
    assert.equal(questions.filter(q=>q.expected===label).length,label===null?6:4,group+' '+label);
  }
  for(const [i,{expected,text:question}] of questions.entries()){
    const id=group+'-'+(i+1);
    const key=normalize(question);
    assert(key.length && !seen.has(key),'Blank or repeated input '+id);
    assert(question.length<=600);
    seen.add(key);
    inputs.push({lang,id,question,expected});
  }
}
assert.equal(inputs.length,200);
const rows=inputs.map(({lang,id,question,expected})=>{
  const before=previous(question);
  const {rule,query,status,candidates}=frozen(question);
  assert.equal(query,rule?catalog[rule].q:null);
  assert.equal(status,rule?'match':candidates.length>1?'clarify':'abstain');
  return {lang,id,question,expected,old:before.rule,oldStatus:before.status,rule,status,candidates};
});
function measure(rows,answer,method){
  const single=rows.filter(r=>r.expected && r.expected!=='mixed');
  const mixed=rows.filter(r=>r.expected==='mixed');
  const other=rows.filter(r=>!r.expected);
  return {
    correct:single.filter(r=>r[answer]===r.expected).length,
    wrong:single.filter(r=>r[answer]&&r[answer]!==r.expected).length,
    withheld:single.filter(r=>!r[answer]).length,
    mixedWithheld:mixed.filter(r=>!r[answer]).length,
    mixedClarified:mixed.filter(r=>r[method]==='clarify').length,
    unrelatedWithheld:other.filter(r=>!r[answer]).length,
    unrelatedClarified:other.filter(r=>r[method]==='clarify').length
  };
}
const summary={};
for(const lang of ['all','zh','en']){
  const part=rows.filter(r=>lang==='all'||r.lang===lang);
  summary[lang]={previous:measure(part,'old','oldStatus'),frozen:measure(part,'rule','status')};
}
const results={freeze:'9cdabce384d5f9cadf87803ea7ca7435b81b1020',sha,summary,rows};
const output=new URL('benchmarks/replication-results.json',import.meta.url);
// Additional historical comparison, separate from the preregistered pair.
const historical=measure(inputs.map(row=>({...row,...published(row.question)})),'rule','status');
assert.deepEqual([historical.correct,historical.wrong,historical.withheld,historical.mixedClarified,historical.unrelatedWithheld],
  [109,18,33,14,23]);
console.log('Supplementary version D baseline on round 2',historical);
if(process.argv.includes('--write')) writeFileSync(output,JSON.stringify(results,null,2)+'\n');
assert.deepEqual(JSON.parse(readFileSync(output,'utf8')),results);
console.table(Object.fromEntries(Object.entries(summary).flatMap(([lang,pair])=>Object.entries(pair).map(([v,r])=>[lang+' '+v,r]))));
