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
    set('sellFee', ''); rule('fees'); subtotal('—');
    set('sellFee', '0'); rule('paper'); subtotal('-2.25');
    click('filled'); rule('quote'); subtotal('—');
    click('filled'); rule('paper');
    set('sellQty', 3); rule('match'); subtotal('—');
    set('sellQty', 10); rule('paper');
    click('linked'); rule('review'); subtotal('—');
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
    set('sellAmount','20.50'); rule('paper'); subtotal('0.00');
    click('filled'); rule('quote'); subtotal('—');
    click('filled'); rule('paper'); subtotal('0.00');
    expect(byId('language').getAttribute('href').split('#')[0] === (zh ? 'index.html' : 'review.html'), 'Language URL');
    click('ask');
    expect(byId('benchSelect').options.length === 50,'Missing held-out items');
    click('benchMiss');
    expect(byId('benchSelect').options.length === (zh?4:6),'Missing error examples');
    click('benchMiss');
    for (const [i,row] of heldOut.entries()) {
      byId('benchSelect').value = String(i);
      byId('benchSelect').dispatchEvent(new Event('change'));
      expect(text('benchCase').includes(row.question),'Wrong test question');
      click('benchTry');
      expect(byId('question').value===row.question && byId('answer').dataset.status===row.status &&
        byId('answer').dataset.rule===(row.rule||''),'Different browser result for '+row.id);
    }
    const ask = (prompt, status, key = '') => {
      set('question', prompt);
      click('askGo');
      const answer = byId('answer');
      expect(answer.dataset.status === status && answer.dataset.rule === key, 'Invalid question outcome: ' + status);
      expect(!answer.querySelector('img'), 'Unsafe rendering');
      expect(text('answer').includes('qr_') === Boolean(key), 'Unexpected evidence');
    };
    ask(zh ? '賣出手續費沒有填，可以算零嗎？' : 'The sale fee is missing. Can I assume zero?', 'match','fees');
    ask(zh ? '我只有賣出報價，沒有成交，可以計入嗎？' : 'I have a sell quote but no fill. Can I count it?', 'match','quote');
    ask(zh ? '同一張賣單重複了，還缺手續費，能計入嗎？' : 'The trade ID appears twice and the fee is missing.', 'clarify');
    ask('<img alt="commission">', 'abstain');
    ask('Why do autumn leaves change colour?', 'abstain');
    click('batch');
    for (const format of ['csv','json']) {
      byId('batchFormat').value = format;
      byId('batchFormat').dispatchEvent(new Event('change',{bubbles:true}));
      click('loadSample');
      subtotal('-1.50');
      expect(text('count').replaceAll(' ', '') === '3/8', 'Wrong batch count');
      expect(byId('batchResults').dataset.status === 'ready' && !byId('downloadReport').disabled, 'No report');
      expect(document.querySelectorAll('#batchResults tbody tr').length === 8, 'Incomplete batch');
      if (format === 'csv') {
        const lines = byId('batchInput').value.trimEnd().split('\n');
        expect(lines[4].endsWith(','),'Fixture drift');
        lines[4]+='0';
        set('batchInput',lines.join('\n'));
        expect(byId('downloadReport').disabled,'Stale result after edit');
        click('runBatch'); subtotal('8.75');
      }
      set('batchInput','not a valid ledger');
      click('runBatch');
      expect(byId('batchResults').dataset.status === 'error' && byId('downloadReport').disabled, 'Stale report');
      subtotal('—');
    }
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
