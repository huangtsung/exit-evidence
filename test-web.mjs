// Extra diagnostics run against the actual generated HTML. No test code is shipped in docs/.
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import assert from 'node:assert/strict';

function checkPage() {
  const byId = id => document.getElementById(id);
  const text = id => byId(id).textContent.trim();
  const click = id => byId(id).click();
  const set = (id, value) => {
    const input = byId(id);
    input.value = String(value);
    input.dispatchEvent(new Event('input', {bubbles: true}));
  };
  const expect = (ok, why) => { if (!ok) throw new Error(why); };
  const rule = id => expect(byId('rule').dataset.rule === id, 'Wanted ' + id + ', got ' + text('rule'));
  const subtotal = s => expect(text('amount').replace(/−/g, '-').replace(/[+$,\s]/g, '') === s, 'Subtotal ' + text('amount') + ' should be ' + s);
  const zh = document.documentElement.lang.startsWith('zh');
  try {
    subtotal('-1.50');
    expect(byId('probe').options.length === 12, 'Missing question pairs');
    expect(text('compared').includes('blank zero') && text('compared').includes('缺少賣出費用時'), 'Missing paired fee lookups');
    byId('probe').value = '10';
    byId('probe').dispatchEvent(new Event('change'));
    expect(text('compared').includes('autumn leaves') && text('compared').includes('楓葉'), 'Missing control question');
    expect(document.querySelectorAll('[data-case]').length === 13, 'Missing sample lots');
    for (const [step, amount] of [[1,'-1.50'],[2,'6.00'],[0,'-1.50']]) {
      document.querySelector('[data-step="' + step + '"]').click();
      subtotal(amount);
    }
    for (const row of [...document.querySelectorAll('[data-case]')]) {
      document.querySelector('[data-case="' + row.dataset.case + '"]').click();
      expect(text('detail').includes('qr_'), 'Missing lookup reference ' + row.dataset.case);
    }
    click('custom');
    rule('paper'); subtotal('7.50');
    set('quoteAmount', '99.00'); subtotal('7.50');
    set('sellAmount', '18.00'); subtotal('-2.50');
    set('sellFee', ''); rule('fees'); subtotal('0.00');
    set('sellFee', '0'); rule('paper'); subtotal('-2.25');
    click('filled'); rule('quote'); subtotal('0.00');
    click('filled'); rule('paper');
    set('sellQty', 3); rule('match'); subtotal('0.00');
    set('sellQty', 10); rule('paper');
    click('linked'); rule('review'); subtotal('0.00');
    click('linked'); rule('paper');
    set('delay', -400); rule('sequence'); const early = text('why');
    set('delay', 0); rule('sequence');
    set('delay', 1); rule('paper');
    set('delay', 2000); rule('paper');
    set('delay', 2001); rule('sequence');
    expect(text('why') !== early && (zh ? /逾時|超過|太晚|超出/ : /late|exceed|outside|after the .*window|expired/i).test(text('why')), 'Missing late request explanation: ' + text('why'));
    set('delay', 300); set('buyAmount', '2.999'); rule('invalid');
    set('buyAmount', '<i>bad</i>'); rule('invalid');
    click('restore'); rule('paper'); subtotal('7.50');
    expect(byId('language').getAttribute('href').split('#')[0] === (zh ? 'index.html' : 'review.html'), 'Language URL');
    document.body.textContent = 'EXIT_UI_PASS';
  } catch (e) {
    document.body.textContent = 'EXIT_UI_FAIL ' + e.message;
  }
}

const dir = fileURLToPath(new URL('.scratch/', import.meta.url));
mkdirSync(dir, {recursive:true});
const scratch = mkdtempSync(join(dir, 'ui-'));
const prepare = process.argv.includes('--prepare');
for (const page of ['index.html', 'review.html']) {
  const source = readFileSync(new URL('docs/' + page, import.meta.url), 'utf8');
  const file = join(scratch, page);
  const html = source.replace('</body>', () => '<script>(' + checkPage.toString() + ')()</script></body>');
  writeFileSync(file, html, {flag:'wx'});
  if (prepare) continue;
  const browser = spawnSync(process.env.CHROME_BIN || 'google-chrome',
    ['--headless', '--no-first-run', '--disable-background-networking',
     '--user-data-dir=' + join(scratch, page + '-profile'), '--dump-dom', pathToFileURL(file).href],
    {encoding:'utf8', timeout:45000, windowsHide:true});
  if (browser.error) throw browser.error;
  assert.equal(browser.status, 0, browser.stderr.slice(-700));
  assert.match(browser.stdout, /<body[^>]*>\s*EXIT_UI_PASS\s*<\/body>/, page + ': ' + browser.stdout.slice(-260));
  console.log(page + ' passed the browser checks.');
}
if (prepare) console.log(scratch);
