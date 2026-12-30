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
    const modes = ['examples','custom','ask','batch','broker','policy'];
    const view = name => {
      click(name);
      for (const id of modes) {
        expect(byId(id).getAttribute('aria-pressed') === String(id===name),'Unexpected active mode '+name);
        const panel=byId(byId(id).getAttribute('aria-controls'));
        const visible=id==='examples'||id==='custom' ? name==='examples'||name==='custom' : id===name;
        expect(panel.hidden!==visible,'Unexpected panel visibility '+id);
      }
      expect(byId('totals').hidden===['ask','broker','policy'].includes(name),'Wrong totals visibility');
      const fragment=name==='examples'?'':'#'+name;
      expect(byId('language').hash===fragment,'Language link lost its view');
      expect(document.documentElement.scrollWidth<=window.innerWidth+1,'Horizontal overflow in '+name);
    };
    expect(document.querySelectorAll('.modes button').length===modes.length,'Missing experiment');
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
    view('custom');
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
    const change=(id,v)=>{byId(id).value=v;byId(id).dispatchEvent(new Event('change',{bubbles:true}));};
    const version=v=>change('activeVersion',v);
    set('delay',1500);
    version('v2'); rule('sequence'); subtotal('—');
    expect(text('receipt').includes(policyData.v2.receiptId),'Missing custom policy receipt');
    version('v1'); rule('paper'); subtotal('0.00');
    click('restore');
    expect(byId('language').getAttribute('href').split('#')[0] === (zh ? 'index.html' : 'review.html'), 'Language URL');
    view('ask');
    const snapshots=JSON.stringify([heldOut,heldOutAll,replication,replicationAll,roundThree,roundThreeAll]);
    const checkScores=(panel,rows)=>{
      const single=rows.filter(r=>r.expected && r.expected!=='mixed');
      expect(single.length===rows.length*0.8,'Wrong single-issue question count');
      const checkNumbers=(key,expected)=>{
        const row=panel.querySelector('[data-score="'+key+'"]');
        const numbers=row.textContent.split(' · ').slice(1).join(' ').match(/\d+/g).map(Number);
        expect(String(numbers)===String(expected),'Displayed score differs from rows '+key);
      };
      for (const [key,status] of [['old','oldStatus'],['rule','status']]) {
        const right=single.filter(r=>r[key]===r.expected).length;
        const wrong=single.filter(r=>r[key] && r[key]!==r.expected).length;
        checkNumbers(key,[right,single.length,wrong,single.length-right-wrong]);
        for (const [kind,target] of [['mixed','mixed'],['unrelated',null]]) {
          const group=rows.filter(r=>r.expected===target);
          const selected=group.filter(r=>r[key]).length;
          const clarify=group.filter(r=>r[status]==='clarify').length;
          checkNumbers(key+'-'+kind,[group.length-selected,group.length,clarify]);
        }
      }
    };
    const checkRound=(number,local,all)=>{
      const scores=text('benchBreakdown');
      const panels=byId('benchBreakdown').children;
      const selector=byId('benchSelect');
      const label='Round '+number;
      expect(byId('benchmark').dataset.round===String(number),label+' not active');
      expect(byId('benchRound'+number).getAttribute('aria-pressed')==='true' &&
        [1,2,3].filter(n=>n!==number).every(n=>byId('benchRound'+n).getAttribute('aria-pressed')==='false'),label+' toggle state');
      expect(byId('language').getAttribute('href')===(zh?'index.html':'review.html')+
        (number===3?'#ask':'#ask-round-'+number),label+' language link');
      expect(local.length===100 && all.length===200 && selector.options.length===100,'Wrong round size');
      expect(local.every(r=>r.lang===(zh?'zh':'en')),'Wrong language on '+label);
      expect(panels.length===2 && !byId('benchMiss').checked,label+' retained stale state');
      checkScores(panels[0],all);
      checkScores(panels[1],local);
      if (number===1) expect(['117/160','132/160','11/16','24/24',...(zh?['61/80','71/80','5/8']:['56/80','61/80','6/8'])]
        .every(n=>scores.includes(n)),'Round 1 scores missing');
      click('benchMiss');
      const expectedMisses=local.flatMap((r,i)=>
        ((r.expected===null||r.expected==='mixed') ? Boolean(r.rule) : r.expected!==r.rule) ? [i] : []);
      if (number===1) expect(expectedMisses.length===(zh?12:21),'Wrong round 1 miss count');
      expect(String([...selector.options].map(o=>Number(o.value)))===String(expectedMisses),label+' miss filter');
      expect(byId('benchTry').disabled===(expectedMisses.length===0),'Empty filter did not disable rerun');
      click('benchMiss');
      for (const [i,row] of local.entries()) {
        selector.value = String(i);
        selector.dispatchEvent(new Event('change'));
        expect(text('benchCase').includes(row.question),label+' wrong test question');
        const saved=byId('benchCase').dataset;
        const current=routeQuestion(row.question);
        expect(saved.frozenRule===(row.rule||'') && saved.frozenStatus===row.status,'Historical result changed');
        expect(saved.currentRule===(current.rule||'') && saved.currentStatus===current.status,'Wrong local suggestion');
        if (number===3) expect(current.rule===row.rule && current.status===row.status,'Release differs from round 3 on '+row.id);
        click('benchTry');
        expect(byId('question').value===row.question && byId('answer').dataset.status===current.status &&
          byId('answer').dataset.rule===(current.rule||''),'Different browser result for '+row.id);
        expect(text('benchBreakdown')===scores,'Rerun overwrote frozen scores');
      }
    };
    checkRound(3,roundThree,roundThreeAll);
    const thirdScores=text('benchBreakdown');
    click('benchRound2');
    checkRound(2,replication,replicationAll);
    const secondScores=text('benchBreakdown');
    click('benchMiss');
    click('benchRound1');
    checkRound(1,heldOut,heldOutAll);
    click('benchRound2');
    expect(text('benchBreakdown')===secondScores && text('benchCase').includes(replication[0].question),
      'Round 2 was not restored');
    click('benchRound3');
    expect(text('benchBreakdown')===thirdScores && text('benchCase').includes(roundThree[0].question),'Third round reset');
    expect(JSON.stringify([heldOut,heldOutAll,replication,replicationAll,roundThree,roundThreeAll])===snapshots,'Modified frozen input');
    const ask = (prompt, status, key = '') => {
      set('question', prompt);
      click('askGo');
      const answer = byId('answer');
      expect(answer.dataset.status === status && answer.dataset.rule === key, 'Invalid question outcome: ' + status);
      expect(!answer.querySelector('img'), 'Unsafe rendering');
      expect(text('answer').includes('qr_') === Boolean(key), 'Unexpected evidence');
    };
    const retry=zh?'第二版規則，主路徑失敗後等 1500 毫秒再送備援請求，可以嗎？':'For policy v2, is a fallback request 1500 ms after rejection on time?';
    ask(retry,'match','sequence');
    expect(text('answer').includes(policyData.v2.receiptId)&&!text('answer').includes(policyData.v1.receiptId)&&
      byId('answer').querySelector('.time-result')?.dataset.eligible==='false','Wrong retry window');
    ask(retry.replace('第二版','第三版').replace('v2','v3'),'clarify');
    byId('previewPanel').open=true;
    for(const sample of previewData.cases){
      change('previewSelect',sample.id);
      expect(text('previewResult').includes(sample.preview.mode+' → '+sample.search.match)&&text('previewRoots').includes(sample.receipt.resultRoot),'Parser preview drift '+sample.id);
    }
    byId('previewPanel').open=false;
    ask(zh ? '賣出手續費沒有填，可以算零嗎？' : 'The sale fee is missing. Can I assume zero?', 'match','fees');
    ask(zh ? '我只有賣出報價，沒有成交，可以計入嗎？' : 'I have a sell quote but no fill. Can I count it?', 'match','quote');
    ask(zh ? '同一張賣單重複了，還缺手續費，能計入嗎？' : 'The trade ID appears twice and the fee is missing.', 'clarify');
    expect(byId('factChoice').options.length===11,'Incomplete manual selector');
    for (const key of Object.keys(catalog)) {
      byId('factChoice').value=key;
      byId('factChoice').dispatchEvent(new Event('change'));
      if(key==='sequence') expect(text('manualCard').includes(policyData.v1.receiptId),'Wrong manual timing version');
      else expect(byId('manualCard').dataset.rule===key && text('manualCard').includes(catalog[key].q)
        && text('manualCard').includes(proof.find(p=>p.rule===key).receiptId),'Wrong manual reference');
      expect(byId('answer').dataset.status==='clarify' && !byId('answer').dataset.rule,'Manual edit affected routing');
    }
    const miss=roundThree.find(r=>r.rule && r.rule!==r.expected);
    ask(miss.question,'match',miss.rule);
    byId('factChoice').value=miss.expected;
    byId('factChoice').dispatchEvent(new Event('change'));
    expect(byId('manualCard').dataset.rule===miss.expected && byId('answer').dataset.rule===miss.rule,'Correction lost the original');
    ask('<img alt="commission">', 'abstain');
    ask('Why do autumn leaves change colour?', 'abstain');
    view('batch');
    for(const [button,moves,v1] of [['batchPolicies',2,'7.50'],['batchIndependent',4,'8.90']]){
      click(button); subtotal(v1);
      expect(byId('batchDelta').dataset.changed===String(moves),'Wrong changes');
      version('v2'); subtotal('0.00');
      expect(byId('batchDelta').dataset.version==='v2' && report.comparison.changes.length===moves && report.subtotalCents===0 && report.policy.receiptId===policyData.v2.receiptId,'Stale report after switch');
      version('v1'); subtotal(v1);
      expect(report.comparison.v1.subtotalCents===Number(v1)*100 && report.comparison.v2.subtotalCents===0,'Incomplete comparison');
    }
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
    view('broker');
    const brokerOK = () => {
      expect(byId('brokerResults').dataset.status==='balanced','Sample did not balance');
      expect(['−$1.23','$27.70','$22.02','X01','X05','quantity mismatch','missing exit','qr_']
        .every(s=>text('brokerResults').includes(s)),'Incomplete FIFO report');
      expect(!byId('brokerSave').disabled,'Balanced report unavailable');
    };
    brokerOK();
    click('brokerGap');
    expect(byId('brokerResults').dataset.status==='review'&&text('brokerResults').includes('−$0.01')&&
      text('brokerResults').includes('manual review')&&!text('brokerResults').includes('−$1.23'),'Cash gap ignored');
    click('brokerMissing');
    expect(byId('brokerResults').dataset.status==='review'&&text('brokerResults').includes('unknown fees')&&
      !text('brokerResults').includes('−$1.23'),'Missing fee was counted');
    click('brokerGood');
    brokerOK();
    set('brokerCash',byId('brokerCash').value.replace('1027.70','1027.69'));
    expect(byId('brokerSave').disabled && byId('brokerResults').dataset.status==='idle','Stale broker report');
    click('brokerRun');
    expect(byId('brokerResults').dataset.status==='review','Edited cash input ignored');
    set('brokerFills','<img src="invalid">');
    click('brokerRun');
    expect(!byId('brokerResults').querySelector('img'),'Unsafe broker input');
    click('brokerClear');
    expect(byId('brokerSave').disabled && !byId('brokerFills').value && !byId('brokerCash').value,'Failed to clear');
    click('brokerGood');
    view('policy');
    const originalPolicy=JSON.stringify(policyData);
    const checkPolicy = (first,second) => {
      for(const [version,ok] of [['v1',first],['v2',second]]) {
        expect(byId('policy-'+version).dataset.rule===(ok?'paper':'sequence'),'Bad timing rule '+version);
        expect(text('policyNet-'+version)===(ok?'$7.50':'—'),'Bad result '+version);
      }
      expect(JSON.stringify(policyData)===originalPolicy,'Snapshot mutated');
    };
    expect(byId('policyDelay').value==='1500','Unexpected policy sample');
    checkPolicy(true,false);
    for(const v of [policyData.v1,policyData.v2])
      expect([v.receiptId,v.stateRoot,v.bundleSha256,v.objectId,v.query,v.sha256].every(s=>
        text('policyEvidence').includes(s)),'Missing policy evidence '+v.version);
    for(const offset of [-400,0,1,1000,1001,1500,2000,2001,2500]) {
      set('policyDelay',offset);
      checkPolicy(offset>0 && offset<=2000,offset>0 && offset<=1000);
    }
    document.querySelector('#policyPresets [data-offset="1000"]').click();
    checkPolicy(true,true);
    click('policyReset');
    checkPolicy(true,false);
    view('broker');
    brokerOK();
    view('examples');
    subtotal('-1.50');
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
