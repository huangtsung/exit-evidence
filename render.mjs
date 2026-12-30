import {readFileSync,writeFileSync} from 'node:fs';
const text = path => readFileSync(new URL(path, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const proof = JSON.parse(text('evidence/index.json')).verified;
const {notes, cards} = JSON.parse(text('english.json'));
const inlineJSON = x => JSON.stringify(x).replaceAll('<', '\\u003c');
const inlineModule = name => text(name).replace(/^export /gm, '');
for (const en of [false, true]) {
  const body = [
    'const en = ' + en + ';',
    'const proof = ' + inlineJSON(proof) + ';',
    'const searches = ' + inlineJSON(JSON.parse(text('question-results.json')).rows) + ';',
    'const notes = ' + inlineJSON(en ? notes : []) + ';',
    inlineModule('rules.mjs'), inlineModule('cases.mjs'),
    en ? 'const catalog = ' + inlineJSON(cards) + ';' : inlineModule('catalog.mjs'),
    text('interact.js')
  ].join('\n');
  if (/<\/script/i.test(body)) throw Error('Unexpected closing script tag');
  const html = text('page.html').replace(/\[\[([^\]|]+)\|([^\]]+)\]\]/g, (_, eng, zh) => en ? eng : zh);
  if (html.includes('[[') || !html.includes('/*INLINE*/')) throw Error('Unresolved template');
  const file = en ? 'review.en.html' : 'review.html';
  writeFileSync(new URL(file, import.meta.url), html.replace('/*INLINE*/', () => body));
}
