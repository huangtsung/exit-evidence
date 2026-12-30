// Only the two self-contained, synthetic demos are published on GitHub Pages.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import assert from 'node:assert/strict';

const here = f => new URL(f, import.meta.url);
mkdirSync(here('docs/'), {recursive: true});
for (const [source, dest, other] of [
  ['review.en.html', 'index.html', 'review.html'],
  ['review.html', 'review.html', 'index.html']
]) {
  const html = readFileSync(here(source), 'utf8').replaceAll('review.en.html', 'index.html');
  assert.ok(html.includes('href="' + other + '"'));
  assert.ok(html.includes('id="custom"') && html.includes('id="language"'));
  assert.doesNotMatch(html, /<script\b[^>]*\bsrc=|<iframe\b|<form\b|\.scratch[\\/]|[a-z]:[\\/]users[\\/]|\[\[en\|/i);
  writeFileSync(here('docs/' + dest), html);
}
writeFileSync(here('docs/.nojekyll'), '\n');
console.log('Built the English and Traditional Chinese pages in docs/.');
