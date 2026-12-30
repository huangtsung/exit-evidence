// Static review lab. All user-supplied amounts enter as validated integer cents.
// No user-entered text is interpolated into markup or sent into a URL.
const $ = id => document.getElementById(id);
const t = (english, chinese) => en ? english : chinese;
const val = x => x == null ? '—' : (x < 0 ? '−' : '') + '$' + (Math.abs(x) / 100).toFixed(2);
const fee = x => x == null ? t('Missing', '缺漏') : val(x);
const note = (record, index) => en ? notes[index] : record.note;
const time = ms => (ms / 1000).toFixed(3) + ' s';
let active = 0, step = 0, custom = false;
const languageURL = $('language').getAttribute('href');
const versionList=$('activeVersion');
const activePolicy=()=>policyData[versionList.value];
for(const option of versionList.options) {
  const rule=policyData[option.value];
  option.textContent=rule.version+' · '+rule.fallbackWindowMs.toLocaleString('en-US')+' ms';
}
if(new URLSearchParams(location.search).get('policy')==='v2') versionList.value='v2';
function showWindow() {
  $('window').textContent=activePolicy().version+' · 1–'+activePolicy().fallbackWindowMs.toLocaleString('en-US')+
    t(' ms after rejection. Try a negative value for an early request.',' 毫秒內有效。輸入負值試試提前請求。');
}
showWindow();

function scenario(e) {
  const names = [t('① Early quote', '① 提早報價'), t('② Timely quote', '② 準時報價'), t('③ Paper fill', '③ 模擬成交')];
  const items = names.map((name, i) =>
    '<button data-step="' + i + '" aria-pressed="' + (step === i) + '">' + name + '</button>');
  return '<div class="tabs" role="group" aria-label="' + t('A01 scenarios', '切換 A01 的假設') + '">' +
    items.join('') + '</div>' + timeline(e);
}

function offset(ms) {
  if (ms === 0) return t('At the same instant as rejection', '與主路徑失敗同時請求');
  if (ms < 0) return t('Requested ' + (-ms) + ' ms early', '提前 ' + (-ms) + ' 毫秒請求備選報價');
  return t('Requested ' + ms + ' ms after rejection', '失敗後 ' + ms + ' 毫秒請求備選報價');
}

function timeline(e) {
  const { buy: b, primary: p, exit: q, fill: f } = e;
  const delta = q.requested - p.at;
  const ticks = [
    [b.at, t('Bought ' + b.qty + ' units for ', '模擬買入 ' + b.qty + ' 單位，共 ') + val(b.amount)],
    [p.at, t('Primary route rejected', '主路徑回報無可用路徑')],
    [q.requested, offset(delta), delta <= 0 || delta > activePolicy().fallbackWindowMs ? 'warn' : ''],
    [q.at, t('Indicative quote received · ', '收到參考報價 · ') + val(q.amount)]
  ];
  if (f) ticks.push([f.at, t('Sell fill for ' + f.qty + ' units · ', '模擬賣出 ' + f.qty + ' 單位 · ') + val(f.amount),
    f.qty === b.qty && f.quoteId === q.ticket ? 'done' : 'warn']);
  ticks.sort((a, b) => a[0] - b[0]);
  return '<div class="track">' + ticks.map(([at, label, style]) =>
    '<div class="tick"><b class="mono">' + time(at) + '</b><i class="dot ' + (style || '') +
    '"></i><span>' + label + '</span></div>').join('') + '</div>';
}

function table(e) {
  function part(b, side) {
    return '<div><small>' + side + '</small><strong class="mono">' +
      (b ? val(b.amount) : t('No record', '缺少明細')) + '</strong>' +
      (b ? '<p>' + b.asset + ' · ' + b.qty + t(' units<br>Fee ', ' 單位<br>費用 ') + fee(b.fee) + '</p>' : '') + '</div>';
  }
  if (!e.buy) return '<div class="track">' + t('No matching executions to check.', '尚無可核對的成對成交紀錄。') + '</div>';
  return '<section class="sum">' + part(e.buy, t('Paper buy', '模擬買入')) +
    part(e.exit, e.exit?.kind === 'quote' ? t('Quoted sale', '預估賣價') : t('Paper sale', '模擬賣出')) + '</section>';
}

// The same timing rule covers early, simultaneous and late requests.
// Describe the actual delta without changing the pinned reference text.
function explain(row, e) {
  const card = catalog[row.rule];
  const result = { title: card.zh, why: card.why, fix: card.fix };
  if (row.rule === 'sequence') {
    result.fix = activePolicy().version+' · 1–'+activePolicy().fallbackWindowMs.toLocaleString('en-US')+
      t(' ms after rejection. Check the fill separately.',' 毫秒內請求報價，並另行核對賣出成交。');
    if (row.delta > activePolicy().fallbackWindowMs) {
      result.title = t('Request timed out', '請求逾時');
      result.why = t('The request was too late. It arrived ' + row.delta + ' ms after rejection, ' + (row.delta - activePolicy().fallbackWindowMs) + ' ms beyond the limit.',
        '備選請求太晚，在主路徑失敗後 ' + row.delta + ' 毫秒才發出，超過時限 ' + (row.delta - activePolicy().fallbackWindowMs) + ' 毫秒。');
    } else if (row.delta === 0) {
      result.title = t('Simultaneous request', '同時請求');
      result.why = t('Both events occurred at the same time. The request must come later.', '兩個事件同時發生，無法確認先後次序。');
    } else {
      result.title = t('Early request', '請求過早');
      result.why = t('The request was ' + (-row.delta) + ' ms too early. Receiving the quote later cannot fix the order.',
        '備選請求提前了 ' + (-row.delta) + ' 毫秒。即使稍後才收到報價，也無法改變請求的先後次序。');
    }
  } else if (custom && row.rule === 'review' && e.fill?.quoteId !== e.exit.ticket) {
    result.title = t('Unlinked sale', '賣出單無法對應');
    result.why = t('The sell fill refers to another quote.', '賣出成交單對應的是另一張報價。');
    result.fix = t('Match the quote ID before counting this lot.', '先核對報價識別碼，再計入小計。');
  } else if (row.rule === 'paper' && e.fill) {
    result.why = t('The matched sale is ' + val(e.fill.amount) + '. The quote of ' + val(e.exit.amount) + ' is excluded from the calculation.',
      '採用配對的賣出成交總額 ' + val(e.fill.amount) + '。參考報價 ' + val(e.exit.amount) + ' 不參與計算。');
  }
  return result;
}

function verdict(e, row) {
  const d = explain(row, e);
  const ok = row.paperCents !== null;
  const sold = e.fill || e.exit;
  const eq = ok ? '<div class="eq mono">' + val(sold.amount) + ' − ' + val(e.buy.amount) +
    ' − ' + val(e.buy.fee) + ' − ' + val(sold.fee) + ' = <b>' + val(row.paperCents) + '</b></div>' : '';
  return '<div id="rule" data-rule="' + row.rule + '" class="review' + (ok ? ' good' : '') + '">' +
    '<div class="row"><strong>' + d.title + '</strong><strong id="net" class="mono">' + val(row.paperCents) + '</strong></div>' +
    '<p id="why">' + d.why + '</p>' + eq + '<p>' + d.fix + '</p></div>';
}

function evidence(e, row) {
  const card = catalog[row.rule];
  // All labels and rule identifiers here are embedded constants. Raw data uses textContent below.
  return '<details><summary>' + t('Rule card · ', '查看規則卡 · ') + card.en + '</summary>' +
    (row.rule==='sequence' ? '<p>'+activePolicy().clause+'</p><p class="small mono">policy/'+activePolicy().version+'/window.md</p></details>' :
    '<p>' + t('Reference example', '規則範例') + '</p><p>' + card.example + '</p><p class="small mono">corpus/' + row.rule + '.md</p></details>') +
    '<details><summary>' + t('Inspect this record · amounts in cents', '展開交易明細 · 金額以美分表示') + '</summary><pre id="json"></pre></details>' +
    '<details><summary>' + t('Inspect the Knolo lookup receipt', '查看 Knolo 檢索收據') + '</summary><p>' +
    t('This saved reference covers the rule lookup only. The page does not replay the receipt or verify the transaction.',
      '這是規則查詢時保存的收據摘要。頁面沒有重新驗證收據，也不會認證這筆交易。') +
    '</p><pre id="receipt"></pre></details>';
}

function display(e, row) {
  const ok = row.paperCents !== null;
  const tag = '<span class="tag' + (ok ? ' yes' : '') + '">' + (ok ? t('Paper only', '僅列入模擬') : t('Excluded', '不計入')) + '</span>';
  const marker = '<div class="marker"><div class="line"><b class="mono tiny">' + e.lot + '</b>' + tag + '</div>' +
    (custom ? '<small>' + t('Isolated lot', '獨立模擬') + '</small>' :
      '<button class="minor" id="reset">' + t('Reset to A01', '回到 A01 原始紀錄') + '</button>') + '</div>';
  const title = custom ? t('Can this lot be counted?', '這一筆能計入嗎？') : note(e, active);
  const content = custom ? verdict(e, row) + timeline(e) : (active === 0 ? scenario(e) : table(e)) + verdict(e, row);
  $('detail').innerHTML = marker + '<h2>' + title + '</h2>' + content + evidence(e, row);
  $('json').textContent = JSON.stringify(e, null, 2);
  $('receipt').textContent = JSON.stringify(row.rule==='sequence'?activePolicy():{rule:proof.find(p => p.rule === row.rule),timing:e.exit?.route==='fallback'?activePolicy():undefined}, null, 2);
  $('mobileResult').textContent = explain(row, e).title + ' · ' + val(row.paperCents);
}

function totals(result) {
  const amount = result?.counted ? val(result.subtotal) : '—';
  $('amount').textContent = amount;
  $('amount').className = (result?.subtotal < 0 ? 'down ' : '') + (amount.length > 8 ? 'wide' : '');
  $('count').textContent = result ? result.counted + ' / ' + result.rows.length : '—';
  $('basis').textContent = result && !result.counted ? t('No eligible lots', '無可計入交易') : t('Closed lots · USD', '已結清 · 美元');
  const excluded = result ? result.rows.length - result.counted : 0;
  $('rest').textContent = result ? t(excluded + ' excluded', excluded + ' 筆未計入') : t('Check inputs', '請確認輸入');
}

function renderExamples() {
  const lots = variants(step), result = audit(lots,activePolicy());
  totals(result);
  const filter = $('filter').value;
  const indexes = result.rows.map((_, i) => i).filter(i => filter === 'all' ||
    (result.rows[i].paperCents === null) === (filter === 'no'));
  if (!indexes.includes(active)) active = indexes[0];
  $('list').innerHTML = indexes.map(i => {
    const r = result.rows[i], e = lots[i], ok = r.paperCents !== null;
    return '<button class="case" aria-pressed="' + (active === i) + '" data-case="' + i + '"><span class="row">' +
      '<b><span class="mono">' + e.lot + '</span>' + catalog[r.rule].zh + '</b><span class="tag' + (ok ? ' yes' : '') +
      '">' + (ok ? val(r.paperCents) : t('Excluded', '未計入')) + '</span></span><span class="desc">' + note(e, i) + '</span></button>';
  }).join('');
  display(lots[active], result.rows[active]);
}

function readLot() {
  const errors = [];
  const filled = $('filled').checked;
  for (const id of ['sellAmount', 'sellFee', 'sellQty', 'linked']) {
    $(id).disabled = !filled;
    $(id).removeAttribute('aria-invalid');
  }
  function input(id, kind) {
    const field = $(id), s = field.value.trim();
    field.removeAttribute('aria-invalid');
    if (kind === 'fee' && s === '') return null;
    let number = NaN;
    if (kind === 'qty' || kind === 'delay') {
      if (/^-?\d{1,9}$/.test(s)) {
        const n = Number(s);
        if (kind === 'qty' ? n > 0 && n <= 1000000 : n >= -5000 && n <= 60000) number = n;
      }
    } else if (/^(?:\d{1,9}(?:\.\d{0,2})?|\.\d{1,2})$/.test(s)) {
      const [whole, fraction = ''] = s.split('.');
      const n = Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
      if (n <= 10000000000 && (kind === 'fee' || n > 0)) number = n;
    }
    if (!Number.isSafeInteger(number)) {
      field.setAttribute('aria-invalid', 'true');
      errors.push(kind);
    }
    return number;
  }
  const common = {lotId:'C01', asset:'PINE', currency:'USD', qty:input('buyQty','qty')};
  const requested = 6100 + input('delay','delay');
  const lot = {
    lot:'C01', mode:'paper', note:'Custom synthetic lot',
    buy:{...common, ticket:'B-C01', side:'buy', kind:'fill', at:1000,
      amount:input('buyAmount','amount'), fee:input('buyFee','fee')},
    primary:{...common, result:'no-route', at:6100},
    exit:{...common, ticket:'Q-C01', side:'sell', kind:'quote', route:'fallback',
      requested, at:requested+350, amount:input('quoteAmount','amount'), fee:null}
  };
  if (filled) lot.fill = {...common, ticket:'S-C01', quoteId:$('linked').checked ? 'Q-C01' : 'Q-OTHER',
    side:'sell', kind:'fill', route:'fallback', at:requested+540,
    qty:input('sellQty','qty'), amount:input('sellAmount','amount'), fee:input('sellFee','fee')};
  return {lot, error:errors[0]};
}

function renderCustom() {
  const {lot, error} = readLot();
  if (error) {
    const message = {
      delay:t('Use whole milliseconds from −5,000 to 60,000.', '請輸入 −5,000 至 60,000 的整數毫秒。'),
      qty:t('Use a whole quantity from 1 to 1,000,000.', '數量請輸入 1 至 1,000,000 的整數。'),
      fee:t('Use $0–$100,000,000 with at most two decimal places, or leave the fee blank.', '費用限 0 至 100,000,000 美元，小數最多兩位。未知請留白。'),
      amount:t('Use $0.01–$100,000,000 with at most two decimal places and no commas.', '金額限 0.01 至 100,000,000 美元，小數最多兩位，請勿輸入逗號。')
    }[error];
    totals(null);
    $('problem').textContent = message;
    $('mobileResult').textContent = t('Check highlighted fields', '請確認標示的欄位');
    $('detail').innerHTML = '<div class="review" id="rule" data-rule="invalid"><strong>' +
      t('Check highlighted fields', '請確認標示的欄位') + '</strong> <span id="net">—</span><p id="why">' + message + '</p></div>';
    return;
  }
  $('problem').textContent = '';
  const result = audit([lot],activePolicy());
  totals(result);
  display(lot, result.rows[0]);
}

function showRecords(useCustom) {
  custom = useCustom;
  $('editor').hidden = $('live').hidden = !custom;
  $('queue').hidden = custom;
  $('hint').textContent = custom
    ? t('Change the quote, then the sale total. Only one changes the net result. Your entries stay in this tab.',
        '先改報價，再改賣出成交總額，看看哪個會改變損益。輸入內容只留在這個分頁。')
    : t('Try all three steps in A01. Is a $28 quote enough to count a gain?',
        '切換 A01 的三個情境。只憑這張 28 美元的報價，能計入獲利嗎？');
  if (custom) renderCustom();
  else renderExamples();
}
$('editor').addEventListener('input', renderCustom);
$('restore').addEventListener('click', () => {
  for (const el of $('editor').querySelectorAll('input')) {
    if (el.type === 'checkbox') el.checked = el.defaultChecked;
    else el.value = el.defaultValue;
  }
  renderCustom();
});
$('list').addEventListener('click', event => {
  const b = event.target.closest('[data-case]');
  if (!b) return;
  active = Number(b.dataset.case);
  renderExamples();
  $('list').querySelector('[aria-pressed=true]').focus({preventScroll:true});
  if (matchMedia('(max-width:850px)').matches) $('detail').scrollIntoView({block:'start'});
});
$('detail').addEventListener('click', event => {
  const b = event.target.closest('[data-step]');
  if (event.target.id !== 'reset' && !b) return;
  step = b ? Number(b.dataset.step) : 0;
  active = 0;
  $('filter').value = 'all';
  $('list').scrollTop = 0;
  renderExamples();
  $('detail').querySelector('[data-step][aria-pressed=true]').focus({preventScroll:true});
});
$('filter').addEventListener('change', renderExamples);

// Compare actual recorded lookups. Keep the expected label separate from retrieval.
const probe = $('probe');
const labels = searches.filter(row => row.language === 'en').map((row, i) =>
  row.expected ? catalog[row.expected].zh :
    (i === 10 ? t('Autumn leaves', '秋天的樹葉') : t('Train timetable', '火車時刻')));
labels.forEach((label, i) => probe.add(new Option(label, String(i))));
probe.value = String(labels.indexOf(catalog.fees.zh));
function compareLookups() {
  const start = 2 * Number(probe.value);
  const pair = searches.slice(start, start + 2);
  $('compared').replaceChildren(...pair.map(row => {
    const panel = document.createElement('div');
    const heading = document.createElement('strong');
    heading.lang = row.language === 'en' ? 'en' : 'zh-Hant';
    heading.textContent = row.question;
    panel.append(heading);
    const line = (label, value, query = false) => {
      const p = document.createElement('p'), b = document.createElement('b');
      b.textContent = label;
      const span = document.createElement('span');
      if (query) span.className = 'query';
      span.textContent = value;
      p.append(b, span);
      panel.append(p);
    };
    line(t('First direct hit', '整句搜尋第一筆'), catalog[row.direct.hits[0]]?.zh ?? t('No hits', '無結果'));
    line(t('Follow-up query', '輔助查詢'), row.query ?? t('Skipped', '未送出'), true);
    line(t('Suggested rule', '建議規則'), catalog[row.candidate]?.zh ?? t('None', '無'));
    line(t('Expected rule', '預期規則'), catalog[row.expected]?.zh ?? t('None', '無'));
    return panel;
  }));
}
probe.addEventListener('change', compareLookups);
compareLookups();
