// Static lab. All questions, file contents and query signals stay in this tab.
// Dynamic text is written as text nodes, never as HTML or a URL.
const labViews = ['examples', 'custom', 'ask', 'batch'];
let labView = 'examples';
const make = (tag, value, cls) => {
  const node = document.createElement(tag);
  if (value != null) node.textContent = value;
  if (cls) node.className = cls;
  return node;
};
function linkButton(label, style, onClick) {
  const button = make('button', label, style);
  button.addEventListener('click', onClick);
  return button;
}
function infoLine(label, value, cls) {
  const row = make('div', null, 'info-line');
  row.append(make('b', label), make('span', value, cls));
  return row;
}
function showResultOnMobile(panel) {
  if (matchMedia('(max-width:850px)').matches && !panel.closest('[hidden]')) {
    panel.scrollIntoView({block:'start'});
  }
}
function cardName(key) {
  // The timing card covers early and late requests. Do not assign a direction without timestamps.
  return key === 'sequence' ? t('Clock order', '報價時間順序') : catalog[key].zh;
}
function cardAdvice(key) {
  if (key === 'sequence') return t('Check that the fallback request came 1–2,000 ms after rejection.',
    '確認備選請求是在主路徑失敗後 1 至 2,000 毫秒內發出。');
  if (key === 'paper') return t('Only matched simulated fills with known fees enter the subtotal.',
    '只有數量與識別碼能配對、費用齊全的模擬成交才能計入小計。');
  return catalog[key].fix;
}

// Public, pinned lookup evidence applies to the canonical key only.
function referencePanel(key) {
  const box = make('details');
  const saved = proof.find(p => p.rule === key && p.query === catalog[key].q);
  box.append(make('summary', t('Saved receipt for the rule key', '查看規則查詢鍵的已存收據')));
  if (saved) box.append(make('pre', JSON.stringify(saved, null, 2)));
  else box.append(make('p', t('No matching reference.', '沒有相符的已存收據。')));
  return box;
}

const questionExamples = [
  t('The sale fee is missing. Can I assume zero?', '賣出手續費沒有填，可以算零嗎？'),
  t('I have a sell quote but no fill. Can I count it?', '我只有賣出報價，沒有成交，可以計入嗎？'),
  t('The trade ID appears twice and the fee is missing.', '同一張賣單重複了，還缺手續費，能計入嗎？'),
  t('Why do autumn leaves change colour?', '為什麼楓葉到了秋天會變紅？')
];
const answer = $('answer'), question = $('question');
function askIdle() {
  answer.dataset.status = 'idle';
  answer.dataset.rule = '';
  answer.replaceChildren(make('h2', t('Find the right card', '尋找適合的規則卡')),
    make('p', t('Enter a question or choose an example to compare it with the ten local rules.',
      '輸入問題或選擇範例，與本機的十張規則卡比對。')));
}
function askNow() {
  const input = question.value;
  askIdle();
  if (!input.trim()) return;
  const result = routeQuestion(input);
  const matched = result.status === 'match' && Object.hasOwn(catalog, result.rule);
  const available = matched && result.query === catalog[result.rule].q &&
    proof.some(p => p.rule === result.rule && p.query === result.query);
  const clarify = result.status === 'clarify';
  const status = available ? 'match' : clarify ? 'clarify' : 'abstain';
  answer.dataset.status = status;
  answer.dataset.rule = available ? result.rule : '';
  answer.replaceChildren(make('div', t('YOUR QUESTION', '原始問題'), 'kicker'),
    make('p', input, 'question-text'));
  const verdict = make('div', null, available ? 'review good' : 'review');
  if (available) {
    const key = result.rule;
    verdict.append(make('strong', t('Suggested rule · ', '建議規則 · ') + cardName(key)),
      make('p', cardAdvice(key)));
  } else if (clarify) {
    verdict.append(make('strong', t('Please separate the issues', '請分開確認每個問題')),
      make('p', t('Multiple rules may apply. Ask about one issue at a time. No rule has been selected.',
        '可能涉及多張規則卡。請一次針對一個疑點提問，目前未選用任何規則。')));
    for (const k of result.candidates.filter(k => Object.hasOwn(catalog, k))) {
      verdict.append(make('span', cardName(k), 'hit'));
    }
  } else {
    verdict.append(make('strong', t('No rule suggested', '暫不推薦規則')),
      make('p', t('There is no clear match in this pack. For a paper trade, describe the record you have and what is missing.',
        '目前無法明確對應規則。如果是模擬交易，請說明手邊有哪些紀錄、還缺哪些資料。')));
  }
  answer.append(verdict);
  if (result.signals?.length) {
    const signals = make('div', null, 'info-line');
    signals.append(make('b', t('Clues used by the local matcher', '本機比對使用的線索')));
    for (const phrase of result.signals) signals.append(make('span', phrase, 'hit'));
    answer.append(signals);
  }
  if (available) {
    const key = result.rule;
    answer.append(infoLine(t('Knolo lookup key', 'Knolo 檢索鍵'), result.query, 'sample-key'),
      infoLine(t('Example from the rule card', '規則卡範例'), catalog[key].example),
      make('p', 'corpus/' + key + '.md', 'small mono'), referencePanel(key));
  }
  answer.append(make('p', t('This page selects a rule locally. The saved receipt covers the original rule lookup only. Your question creates no MCP call, receipt or trading decision.',
    '這個頁面在本機選規則。已存收據只對應原先的規則查詢。輸入問題不會呼叫 MCP、產生新收據或認列交易。'), 'receipt-note'));
}
function askExample(text) {
  question.value = text;
  askNow();
}
function submitQuestion() {
  askNow();
  if (answer.dataset.status !== 'idle') {
    question.blur();
    showResultOnMobile(answer);
  }
}
for (const example of questionExamples) {
  $('prompts').append(linkButton(example, '', () => {
    question.value = example;
    submitQuestion();
  }));
}
question.addEventListener('input', askIdle);
question.addEventListener('keydown', event => {
  if (event.key === 'Enter' && !event.shiftKey && !event.isComposing) {
    event.preventDefault();
    submitQuestion();
  }
});
$('askGo').addEventListener('click', submitQuestion);
$('clearAsk').addEventListener('click', () => {
  question.value = '';
  askIdle();
  question.focus();
});

// Keep the expected labels out of both the matcher and the ledger.
const benchSelect = $('benchSelect');
function showBenchmark() {
  const row = heldOut[Number(benchSelect.value)];
  const label = k => k && k !== 'mixed' ? cardName(k) : k === 'mixed' ?
    t('Separate the issues','分開釐清') : t('No card','不選卡');
  const actual = routeQuestion(row.question);
  $('benchCase').replaceChildren(make('p',row.question,'question-text'),
    infoLine(t('Expected','預期'),label(row.expected)),
    infoLine(t('Earlier method','舊版'),label(row.old)),
    infoLine(t('Local result','本機重跑'),label(actual.status==='clarify'?'mixed':actual.rule)));
}
function listBenchmark() {
  benchSelect.replaceChildren();
  for (const [i,row] of heldOut.entries()) {
    const miss = row.rule !== (row.expected==='mixed'?null:row.expected);
    if ($('benchMiss').checked && !miss) continue;
    const entry = make('option', (i+1)+' · '+row.question.slice(0,32)+(row.question.length>32?'…':''));
    entry.value = String(i);
    benchSelect.append(entry);
  }
  showBenchmark();
}
benchSelect.addEventListener('change',showBenchmark);
$('benchMiss').addEventListener('change',listBenchmark);
$('benchTry').addEventListener('click',()=>{
  askExample(heldOut[Number(benchSelect.value)].question);
  answer.scrollIntoView({block:'start'});
});
listBenchmark();

// The full input is validated in one call before filtering or paginating.
const batchView = $('batchResults'), sourceBox = $('batchInput'), formatBox = $('batchFormat');
const fileBox = $('batchFile'), saveButton = $('downloadReport');
let report = null, readTicket = 0, batchStarted = false;
let currentPage = 0, selectedRule = 'all';
const pageLength = 12;
function batchTotals() {
  if (labView !== 'batch') return;
  totals(report && {rows:report.rows, counted:report.counted, subtotal:report.subtotalCents});
  if (!report) $('rest').textContent = t('Awaiting audit', '尚未稽核');
}
function resetResults(message = '', status = 'idle') {
  readTicket++;
  report = null;
  saveButton.disabled = true;
  batchView.dataset.status = status;
  batchView.replaceChildren(make('h2', status === 'error' ? t('Check the input', '請確認資料') :
    t('Ready for review', '準備稽核')), make('p', message || t('Load a sample or run an audit on your own synthetic records.',
      '載入範例或稽核自行編寫的模擬紀錄。')));
  batchTotals();
}
function batchRule(key) {
  const detail = $('batchDetail');
  detail.hidden = false;
  detail.replaceChildren(make('strong', cardName(key)), make('p', cardAdvice(key)),
    make('p', t('Saved lookup · ', '已存查詢 · ') + catalog[key].q, 'small mono'), referencePanel(key));
  detail.scrollIntoView({block:'nearest'});
}
function displayReport() {
  const rows = selectedRule === 'all' ? report.rows : report.rows.filter(r => r.rule === selectedRule);
  const start = currentPage * pageLength;
  const intro = make('div', null, 'row');
  const select = make('select');
  select.id = 'reportFilter';
  select.setAttribute('aria-label', t('Filter by rule', '依規則篩選'));
  select.add(new Option(t('All lots', '全部紀錄') + ' (' + report.total + ')', 'all'));
  for (const [key, n] of Object.entries(report.byRule)) select.add(new Option(cardName(key) + ' (' + n + ')', key));
  select.value = selectedRule;
  select.addEventListener('change', () => {
    selectedRule = select.value;
    currentPage = 0;
    displayReport();
    $('reportFilter').focus({preventScroll:true});
  });
  intro.append(make('h2', t('Audit report', '稽核報告')), select);
  const summary = make('p', t('Total for ' + report.counted + ' of ' + report.total + ' lots · ',
    '共 ' + report.total + ' 筆，計入 ' + report.counted + ' 筆 · ') + val(report.subtotalCents), 'kicker');
  const info = make('p', t('Select a rule for details. A dash means excluded. $0.00 means a closed lot broke even.',
    '點選規則查看說明。破折號表示未計入，$0.00 表示已結清且損益打平。'), 'small');
  const table = make('table', null, 'batch-table');
  const head = table.createTHead().insertRow();
  for (const label of ['#', t('Lot', '交易'), t('Rule', '規則'), t('Net USD', '損益 USD')]) {
    const cell = make('th', label);
    cell.scope = 'col';
    head.append(cell);
  }
  const tbody = table.createTBody();
  for (const row of rows.slice(start, start + pageLength)) {
    const tr = tbody.insertRow();
    tr.append(make('td', row.index), make('td', row.lot, 'mono'));
    const button = linkButton(cardName(row.rule), 'minor table-link', () => batchRule(row.rule));
    button.setAttribute('aria-controls', 'batchDetail');
    tr.insertCell().append(button);
    tr.append(make('td', val(row.paperCents), row.paperCents === null ? 'mono excluded' : 'mono counted'));
  }
  const detail = make('div', null, 'batch-detail');
  detail.id = 'batchDetail';
  detail.hidden = true;
  const pager = make('div', null, 'row pager');
  if (rows.length > pageLength) {
    const move = delta => {
      currentPage += delta;
      displayReport();
      $('reportFilter').focus();
    };
    const prev = linkButton(t('Previous', '上一頁'), 'secondary', () => move(-1));
    const next = linkButton(t('Next', '下一頁'), 'secondary', () => move(1));
    prev.disabled = !currentPage;
    next.disabled = start + pageLength >= rows.length;
    pager.append(prev, make('span', (start + 1) + '–' + Math.min(rows.length, start + pageLength) + ' / ' + rows.length, 'mono small'), next);
  }
  batchView.dataset.status = 'ready';
  batchView.replaceChildren(intro, summary, info, table, pager, detail,
    make('p', t('The local calculation uses every row, including duplicates on other pages. A filter changes only the view. The report download includes all rows.',
      '本機計算涵蓋所有紀錄，包含分頁以外的重複單號。篩選只改變顯示內容，下載的報告仍含全部紀錄。'), 'small'));
  saveButton.disabled = false;
  batchTotals();
}
function runBatch() {
  resetResults();
  selectedRule = 'all';
  currentPage = 0;
  try {
    report = auditBatch(sourceBox.value, formatBox.value);
  } catch (error) {
    resetResults(t('Please follow the sample column names, types and order. ', '請核對範例的欄位名稱、資料型別與順序。') + error.message, 'error');
    return;
  }
  displayReport();
}
function loadSample() {
  fileBox.value = '';
  sourceBox.value = sampleLots[formatBox.value];
  runBatch();
}
$('runBatch').addEventListener('click', () => {
  runBatch();
  showResultOnMobile(batchView);
});
$('loadSample').addEventListener('click', loadSample);
$('clearBatch').addEventListener('click', () => {
  fileBox.value = sourceBox.value = '';
  resetResults();
  sourceBox.focus();
});
function edited() {
  fileBox.value = '';
  resetResults(t('The input changed. Run the audit again to refresh the report.',
    '輸入有變動，請重新執行稽核以更新報告。'));
}
sourceBox.addEventListener('input', edited);
formatBox.addEventListener('change', edited);
fileBox.addEventListener('change', async () => {
  const file = fileBox.files[0];
  if (!file) return;
  sourceBox.value = '';
  resetResults(t('Reading locally…', '正在本機讀取…'));
  const ticket = readTicket;
  const suffix = /\.(csv|json)$/i.exec(file.name)?.[1].toLowerCase();
  if (!suffix || file.size > 2 * 1024 * 1024) {
    resetResults(t('Choose a CSV or JSON file up to 2 MiB.', '請選擇不超過 2 MiB 的 CSV 或 JSON 檔。'), 'error');
    return;
  }
  let raw;
  try {
    raw = new TextDecoder('utf-8', {fatal:true}).decode(await file.arrayBuffer());
  } catch {
    if (ticket === readTicket) resetResults(t('Cannot read this UTF-8 file.', '無法以 UTF-8 讀取此檔。'), 'error');
    return;
  }
  if (ticket !== readTicket) return;
  formatBox.value = suffix;
  sourceBox.value = raw;
  runBatch();
  showResultOnMobile(batchView);
});
function saveLocal(contents, filename, type) {
  const data = new Blob([contents], {type});
  const url = URL.createObjectURL(data);
  const download = make('a');
  download.href = url;
  download.download = filename;
  document.body.append(download);
  download.click();
  download.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}
saveButton.addEventListener('click', () => {
  if (report) saveLocal(JSON.stringify(report, null, 2) + '\n', 'exit-evidence-report.json', 'application/json');
});
$('sampleTemplate').addEventListener('click', () => {
  const format = formatBox.value;
  saveLocal(sampleLots[format], 'lots.' + format, format === 'csv' ? 'text/csv' : 'application/json');
});

function switchView(view) {
  labView = view;
  const single = view === 'custom', asking = view === 'ask', batches = view === 'batch';
  for (const id of labViews) $(id).setAttribute('aria-pressed', String(id === view));
  $('language').href = languageURL + (view === 'examples' ? '' : '#' + view);
  $('totals').hidden = asking;
  $('records').hidden = asking || batches;
  $('live').hidden = !single;
  $('askPanel').hidden = !asking;
  $('batchPanel').hidden = !batches;
  if (asking) {
    $('hint').textContent = t('Which rule fits your question? Inspect the clues and the saved lookup behind a suggested card.',
      '這個問題適用哪一條規則？查看比對線索和建議規則卡對應的已存查詢。');
    if (!answer.dataset.status) askExample(questionExamples[0]);
  } else if (batches) {
    $('hint').textContent = t('Compare multiple records. Both copies of a repeated ticket stay outside the subtotal.',
      '一次核對多筆紀錄。重複單號涉及的兩筆都不計入小計。');
    if (!batchStarted) { batchStarted = true; loadSample(); }
    else batchTotals();
  } else showRecords(single);
}
for (const id of labViews) $(id).addEventListener('click', () => {
  switchView(id);
  // A fixed mode name is the only URL state. Inputs never enter history.
  try { history.replaceState(null, '', '#' + id); } catch { /* Offline file with restricted history. */ }
});
function openHash() {
  const fragment = location.hash.slice(1);
  if (!fragment) switchView('examples');
  else if (labViews.includes(fragment)) switchView(fragment);
  else if (!$('examples').hasAttribute('aria-pressed')) switchView('examples');
}
window.addEventListener('hashchange', openHash);
openHash();
