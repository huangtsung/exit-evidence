import {readFileSync,writeFileSync} from 'node:fs';
const text = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const proof = JSON.parse(text('evidence/index.json')).verified;
const {notes, cards} = JSON.parse(text('english.json'));
const inlineJSON = x => JSON.stringify(x).replaceAll('<', '\\u003c');
const inlineModule = name => text(name).replace(/^export /gm, '');
// Audit data lives in the viewer only. Only the question text is handed
// to the router. All displayed baseline decisions came from the replay.
const {rows} = JSON.parse(text('benchmarks/blind-results.json'));
const {rows:second} = JSON.parse(text('benchmarks/replication-results.json'));
const {rows:third} = JSON.parse(text('benchmarks/round3-results.json'));
const rowsFor = lang => rows.filter(row=>row.lang===lang);
function localTool(file, entry) {
  const source = inlineModule(file).replace(/^import\s*\{\s*audit\s*\}\s*from\s*['"]\.\/rules\.mjs['"];?\s*/m, '');
  if (/^\s*(import|export)\s/m.test(source)) throw Error('Unexpected module dependency in ' + file);
  return 'const ' + entry + ' = (() => {\n' + source + '\nreturn ' + entry + ';\n})();';
}
for (const en of [false, true]) {
  const body = [
    'const en = ' + en + ';',
    'const proof = ' + inlineJSON(proof) + ';',
    'const searches = ' + inlineJSON(JSON.parse(text('question-results.json')).rows) + ';',
    'const notes = ' + inlineJSON(en ? notes : []) + ';',
    inlineModule('rules.mjs'), inlineModule('cases.mjs'),
    en ? 'const catalog = ' + inlineJSON(cards) + ';' : inlineModule('catalog.mjs'),
    localTool('router.mjs', 'routeQuestion'),
    localTool('policy-context.mjs','timingContext'),
    'const roundThree = '+inlineJSON(third.filter(r=>r.lang===(en?'en':'zh')))+';',
    'const roundThreeAll = '+inlineJSON(third.map(({expected,old,oldStatus,rule,status})=>({expected,old,oldStatus,rule,status})))+';',
    'const previewData = '+inlineJSON(JSON.parse(text('preview-snapshot.json')))+';',
    'const batchPolicies = '+inlineJSON({sample:text('samples/policy-batch.json'),independent:text('samples/independent.json')})+';',
    'const heldOut = ' + inlineJSON(rowsFor(en?'en':'zh')) + ';',
    'const heldOutAll = '+inlineJSON(rows.map(({expected,old,oldStatus,rule,status})=>({expected,old,oldStatus,rule,status})))+';',
    'const replication = '+inlineJSON(second.filter(r=>r.lang===(en?'en':'zh')))+';',
    'const replicationAll = '+inlineJSON(second.map(({expected,old,oldStatus,rule,status})=>({expected,old,oldStatus,rule,status})))+';',
    localTool('broker.mjs','reconcileBroker'),
    'const brokerSample = '+inlineJSON({fills:text('samples/broker-fills.csv'),cash:text('samples/broker-cash.csv')})+';',
    'const policyData = '+inlineJSON(JSON.parse(text('policy/snapshot.json')))+';',
    localTool('batch.mjs', 'auditBatch'),
    'const sampleLots = ' + inlineJSON({csv:text('samples/lots.csv'), json:text('samples/lots.json')}) + ';',
    text('interact.js'),
    text('lab-tools.js'), text('broker-ui.js'), text('preview-ui.js')
  ].join('\n');
  if (/<\/script/i.test(body)) throw Error('Unexpected closing script tag');
  const html = text('page.html').replace('/*PREVIEW*/',()=>text('preview-panel.html')).replace('/*BROKER*/',()=>text('broker-panel.html')).replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_, eng, zh) => en ? eng : zh);
  if (html.includes('[[') || !html.includes('/*INLINE*/')) throw Error('Unresolved template');
  const file = en ? 'review.en.html' : 'review.html';
  writeFileSync(new URL(file, import.meta.url), html.replace('/*INLINE*/', () => body));
}
