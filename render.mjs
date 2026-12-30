import {readFileSync,writeFileSync} from 'node:fs';
const text = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const proof = JSON.parse(text('evidence/index.json')).verified;
const {notes, cards} = JSON.parse(text('english.json'));
const inlineJSON = x => JSON.stringify(x).replaceAll('<', '\\u003c');
const inlineModule = name => text(name).replace(/^export /gm, '');
// Audit data lives in the viewer only. Only the question text is handed
// to the router. All displayed baseline decisions came from the replay.
const comparison = JSON.parse(text('benchmarks/comparison.json'));
const questions = new Map();
for (const group of ['holdout-g','holdout-h']) {
  const pairs=JSON.parse(text('benchmarks/'+group+'.json'));
  pairs.forEach((p,i)=>['zh','en'].forEach(lang=>questions.set(group+'-'+(i+1)+'-'+lang,p[lang])));
}
function rowsFor(lang) {
  return comparison.current.flatMap(({id,lang:language,expected,rule,status},i)=>{
    if(language!==lang) return [];
    if (!questions.has(id) || comparison.previous[i].id!==id) throw Error('Missing or unpaired prompt');
    return [{id,question:questions.get(id),expected,old:comparison.previous[i].rule,rule,status}];
  });
}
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
    localTool('search.mjs', 'routeQuestion'),
    'const heldOut = ' + inlineJSON(rowsFor(en?'en':'zh')) + ';',
    localTool('batch.mjs', 'auditBatch'),
    'const sampleLots = ' + inlineJSON({csv:text('samples/lots.csv'), json:text('samples/lots.json')}) + ';',
    text('interact.js'),
    text('lab-tools.js')
  ].join('\n');
  if (/<\/script/i.test(body)) throw Error('Unexpected closing script tag');
  const html = text('page.html').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_, eng, zh) => en ? eng : zh);
  if (html.includes('[[') || !html.includes('/*INLINE*/')) throw Error('Unresolved template');
  const file = en ? 'review.en.html' : 'review.html';
  writeFileSync(new URL(file, import.meta.url), html.replace('/*INLINE*/', () => body));
}
