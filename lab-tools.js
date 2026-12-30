// Static lab. All questions, file contents and query signals stay in this tab.
// Dynamic text is written as text nodes, never as HTML or a URL.
const labViews = ['examples', 'custom', 'ask', 'batch', 'broker', 'policy'];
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
  if (key === 'sequence') return policyLine(activePolicy());
  if (key === 'paper') return t('Only matched simulated fills with known fees enter the subtotal.',
    '只有數量與識別碼能配對、費用齊全的模擬成交才能計入小計。');
  return catalog[key].fix;
}

// Public, pinned lookup evidence applies to the canonical key only.
function policyLine(policy) {
  return policy.version+' · 1–'+policy.fallbackWindowMs.toLocaleString('en-US')+
    t(' ms after the primary rejection. Check the fill separately.',' 毫秒內重試。另須核對成交。');
}
function timingPanel(policy) {
  const box=make('details');
  box.append(make('summary',policy.version+' · '+policy.query+' · '+t('saved receipt','已存收據')),
    make('pre',JSON.stringify(policy,null,2)));
  return box;
}
function referencePanel(key) {
  if(key==='sequence') return timingPanel(activePolicy());
  const box = make('details');
  const saved = proof.find(p => p.rule === key && p.query === catalog[key].q);
  box.append(make('summary', t('Saved receipt for the rule key', '查看規則查詢鍵的已存收據')));
  if (saved) box.append(make('pre', JSON.stringify(saved, null, 2)));
  else box.append(make('p', t('No matching reference.', '沒有相符的已存收據。')));
  return box;
}

const questionExamples = [
  t('For policy v2, is a fallback request 1500 ms after rejection on time?', '第二版規則，主路徑失敗後等 1500 毫秒再送備援請求，可以嗎？'),
  t('The sale fee is missing. Can I assume zero?', '賣出手續費沒有填，可以算零嗎？'),
  t('I have a sell quote but no fill. Can I count it?', '我只有賣出報價，沒有成交，可以計入嗎？'),
  t('The trade ID appears twice and the fee is missing.', '同一張賣單重複了，還缺手續費，能計入嗎？'),
  t('Why do autumn leaves change colour?', '為什麼楓葉到了秋天會變紅？')
];
const answer = $('answer'), question = $('question');
// A reader may choose a different rule without changing a recorded prediction.
// The explicit choice never enters the ledger, the matcher or the benchmark.
function chooseFact(candidates,context) {
  const facts = {
    paper:t('Both fills and all costs are known','進出都已成交，成本完整'),
    fees:t('A transaction cost is unknown','有交易費用不明'),
    quote:t('I have a price but no fill','有報價，沒有成交'),
    missing:t('I bought it and lost the sale record','已買入，但賣出紀錄遺失'),
    probe:t('I checked the price without a position','沒持有，只是試價'),
    match:t('Partial sale or currency / asset mismatch','分批賣出、幣別或商品不符'),
    duplicate:t('The trade appears twice','成交紀錄重複'),
    sequence:t('I need to check the retry time','確認備援詢價時間'),
    screen:t('I only have a claim or screenshot','只有口頭宣稱或截圖'),
    review:t('I need proof of a bank payment','要核對銀行是否入帳')
  };
  const panel=make('div',null,'review');
  const label=make('label',t('Which fact can you confirm?','你能確認哪一項事實？'));
  const select=make('select');
  select.id='factChoice';
  label.htmlFor=select.id;
  label.style.display='block';
  select.style.maxWidth='100%';
  const choices=make('option',t('Choose a fact to check a card','直接選擇事實，查看對應規則'));
  choices.value='';
  select.append(choices);
  for (const k of new Set([...candidates,...Object.keys(facts)])) {
    if (!Object.hasOwn(facts,k)) continue;
    const opt=make('option',facts[k]);
    opt.value=k;
    select.append(opt);
  }
  const manual=make('div');
  manual.id='manualCard';
  select.addEventListener('change',()=>{
    const k=select.value;
    manual.replaceChildren();
    manual.dataset.rule='';
    if (!Object.hasOwn(facts,k) || !proof.some(p=>p.rule===k && p.query===catalog[k].q)) return;
    manual.dataset.rule=k;
    if(k==='sequence'){
      let ctx=context||timingContext(question.value,null,policyData);
      if(ctx.source==='default') ctx=timingContext(question.value,versionList.value,policyData);
      if(!ctx.versions.length) manual.append(make('p',t('Specify v1 or v2.','請指定 v1 或 v2。')));
      for(const v of ctx.versions) manual.append(make('p',policyLine(policyData[v])),timingPanel(policyData[v]));
      return;
    }
    manual.append(make('p',t('Your choice · ','手動選擇 · ')+cardName(k),'kicker'),
      make('p',cardAdvice(k)),infoLine(t('Lookup key','檢索鍵'),catalog[k].q),
      referencePanel(k),make('p',t('The original suggestion and audit stay unchanged.','原始推薦與稽核結果保持不變。'),'small'));
  });
  panel.append(label,select,manual);
  return panel;
}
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
  let timing=null;
  if(result.rule==='sequence'){
    timing=timingContext(input,null,policyData);
    if(timing.source==='default') timing=timingContext(input,versionList.value,policyData);
    if(timing.status==='clarify'){
      answer.dataset.status='clarify';
      answer.replaceChildren(make('strong',t('Which deadline should I check? Specify v1 or v2.','要確認哪一版期限？請指定 v1 或 v2。')));
      return;
    }
  }
  const matched = result.status === 'match' && Object.hasOwn(catalog, result.rule);
  const available = matched && result.query === catalog[result.rule].q &&
    proof.some(p => p.rule === result.rule && p.query === result.query);
  const clarify = result.status === 'clarify';
  const status = available ? 'match' : clarify ? 'clarify' : 'abstain';
  answer.dataset.status = status;
  answer.dataset.rule = available ? result.rule : '';
  answer.replaceChildren(make('div', t('YOUR QUESTION · CURRENT MATCHER', '原始問題 · 本頁版本'), 'kicker'),
    make('p', input, 'question-text'));
  const verdict = make('div', null, available ? 'review good' : 'review');
  if (timing) {
    verdict.append(make('strong',timing.source==='question'?t('Policy in your question','你指定的備援政策'):t('Selected policy','已選備援政策')));
    for(const c of timing.checks){
      const policy=policyData[c.version];
      verdict.append(make('p',policyLine(policy)));
      if(c.withinWindow!==null){
        const line=make('p',timing.delayMs+' ms · '+(c.withinWindow?t('Within deadline','時限內'):t('Outside deadline','不符合時限')),'time-result');
        line.dataset.eligible=String(c.withinWindow);
        verdict.append(line);
      } else verdict.append(make('p',t('Use the slider to check an exact request offset.','可用比較頁的滑桿核對確切的時間差。'),'small'));
      verdict.append(timingPanel(policy));
    }
    verdict.append(linkButton(t('Check both policies →','同時比較兩版 →'),'secondary',()=>{
      setPolicyOffset(timing.delayMs!==null&&timing.delayMs>=-400&&timing.delayMs<=2500?timing.delayMs:policyOffset);
      switchView('policy');updateViewURL('policy');
    }));
  } else if (available) {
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
  answer.append(chooseFact(result.candidates,timing));
  if (result.signals?.length) {
    const signals = make('div', null, 'info-line');
    signals.append(make('b', t('Clues used by the local matcher', '本機比對使用的線索')));
    for (const phrase of result.signals) signals.append(make('span', phrase, 'hit'));
    answer.append(signals);
  }
  if (available&&!timing) {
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
const roundOneLabel = t('Round 1 version','第一輪鎖定版');
const benchmarkRounds = {
  1:{local:heldOut,all:heldOutAll,old:t('Version D','D 版'),current:roundOneLabel,
    context:t('Version D and the round 1 version ran on the original questions. These questions later informed the current version. Reruns here are for inspection only.',
      '原始題組比較 D 版與第一輪鎖定版。本頁版本曾參考這組題目調整，重跑只供檢視。')},
  2:{local:replication,all:replicationAll,old:roundOneLabel,current:t('Round 2 version','第二輪鎖定版'),
    context:t('Round 2 is preserved. It informed later development.','保留第二輪原始結果，該題組曾用於後續開發。')},
  3:{local:roundThree,all:roundThreeAll,old:t('Round 2 version','第二輪鎖定版'),current:t('Current version','本頁版本'),
    context:t('Round 3 compares the last release to this one on fresh questions. Only card selection is scored.','第三輪以全新題目比較上次與本次版本。只評估選卡，不把手動修正或計算算入。')}
};
let benchRound = 3;
const isControl = r => r.expected===null || r.expected==='mixed';
const missed = r => isControl(r) ? Boolean(r.rule) : r.expected!==r.rule;
function benchmarkScores(rows,title) {
  const round = benchmarkRounds[benchRound];
  const card = make('div');
  card.append(make('strong',title));
  const singles=rows.filter(r=>!isControl(r));
  const unrelated=rows.filter(r=>r.expected===null);
  const mixed=rows.filter(r=>r.expected==='mixed');
  for (const [name,key,status] of [[round.old,'old','oldStatus'],[round.current,'rule','status']]) {
    const right=singles.filter(r=>r[key]===r.expected).length;
    const withheld=singles.filter(r=>!r[key]).length;
    const wrong=singles.length-right-withheld;
    const line = make('p',name+' · '+right+'/'+singles.length+t(' correct · ',' 正確 · ')+
      wrong+t(' wrong · ',' 錯選 · ')+withheld+t(' withheld',' 未選'));
    line.dataset.score=key;
    card.append(line);
    for (const [group,label,type] of [[unrelated,t('Unrelated','無關題'),'unrelated'],[mixed,t('Mixed','複合題'),'mixed']]) {
      const skipped=group.filter(r=>!r[key]).length;
      const clarify=group.filter(r=>r[status]==='clarify').length;
      const extra=group.every(r=>r[status]) ? t(', including ','，其中 ')+clarify+t(' clarification requests',' 題要求釐清') : '';
      const summary=make('div',label+' · '+skipped+'/'+group.length+t(' without a card',' 未選卡')+extra,'small');
      summary.dataset.score=key+'-'+type;
      card.append(summary);
    }
  }
  $('benchBreakdown').append(card);
}
function showBenchmark() {
  const round = benchmarkRounds[benchRound];
  const row = round.local[Number(benchSelect.value)];
  const box=$('benchCase');
  if (!benchSelect.options.length || !row) {
    for (const key of ['frozenRule','frozenStatus','currentRule','currentStatus']) delete box.dataset[key];
    box.replaceChildren(make('p',t('No misses for this filter.','本次篩選沒有失誤。')));
    $('benchTry').disabled=true;
    return;
  }
  $('benchTry').disabled=false;
  const label = (k,status) => k && k!=='mixed' ? cardName(k) :
    status==='clarify' ? t('Asked to clarify','要求釐清') : t('No card','未選卡');
  const expected = row.expected==='mixed' ? t('Mixed issues · no card','複合題 · 不選卡') :
    row.expected===null ? t('Unrelated · no card','無關題 · 不選卡') : cardName(row.expected);
  const actual = routeQuestion(row.question);
  const grid=make('div');
  grid.id='benchDecisions';
  grid.append(infoLine(t('Expected','預期'),expected),
    infoLine(round.old+t(' · saved',' · 已存結果'),label(row.old,row.oldStatus)),
    infoLine(round.current+t(' · saved',' · 已存結果'),label(row.rule,row.status)),
    infoLine(t('Current page · local rerun','本頁版本 · 本機重跑'),label(actual.rule,actual.status)));
  box.dataset.frozenRule=row.rule||'';
  box.dataset.frozenStatus=row.status;
  box.dataset.currentRule=actual.rule||'';
  box.dataset.currentStatus=actual.status;
  const outcome=isControl(row) ? row.rule ? t('Control · card chosen','對照題 · 誤選卡') : t('Control · no card','對照題 · 未選卡')
    : !row.rule ? t('Withheld','未選卡') : missed(row) ? t('Wrong card','錯選') : t('Correct','正確');
  box.replaceChildren(make('p',row.question,'question-text'),
    make('span',round.current+' · '+outcome,missed(row)?'tag':'tag yes'),grid);
}
function listBenchmark() {
  benchSelect.replaceChildren();
  for (const [i,row] of benchmarkRounds[benchRound].local.entries()) {
    if ($('benchMiss').checked && !missed(row)) continue;
    const entry = make('option', (i+1)+' · '+row.question.slice(0,32)+(row.question.length>32?'…':''));
    entry.value = String(i);
    benchSelect.append(entry);
  }
  showBenchmark();
}
benchSelect.addEventListener('change',showBenchmark);
$('benchMiss').addEventListener('change',listBenchmark);
$('benchTry').addEventListener('click',()=>{
  askExample(benchmarkRounds[benchRound].local[Number(benchSelect.value)].question);
  answer.scrollIntoView({block:'start'});
});
function selectBenchmark(number) {
  benchRound=number;
  const round=benchmarkRounds[number];
  for (const i of [1,2,3]) $('benchRound'+i).setAttribute('aria-pressed',String(i===number));
  $('benchmark').dataset.round=String(number);
  $('benchContext').textContent=round.context;
  $('benchMiss').checked=false;
  $('benchMissLabel').textContent=round.current+t(' · misses only',' · 只看失誤');
  $('benchBreakdown').replaceChildren();
  benchmarkScores(round.all,t('Both languages','兩語合計'));
  benchmarkScores(round.local,t('English only','繁體中文'));
  listBenchmark();
}
function viewFragment(view) {
  return view==='ask' && benchRound!==3 ? 'ask-round-'+benchRound : view;
}
function updateViewURL(view) {
  // Only a fixed mode or round name enters history. Never include question text.
  const target=viewFragment(view);
  $('language').href=languageURL+(versionList.value==='v2'?'?policy=v2':'')+(view==='examples'?'':'#'+target);
  try { history.replaceState(null,'',location.pathname+(versionList.value==='v2'?'?policy=v2':'')+'#'+target); } catch { /* Restricted offline history. */ }
}
for (const number of [1,2,3]) $('benchRound'+number).addEventListener('click',()=>{
  if (number===benchRound) return;
  selectBenchmark(number);
  updateViewURL('ask');
});
selectBenchmark(location.hash==='#ask-round-1'?1:location.hash==='#ask-round-2'?2:3);

// The browser displays a saved pair of lookup references. Only the timing
// inputs change. Keep both the snapshot and the one-lot editor untouched.
const policyOffset = policyData.lot.exit.requested-policyData.lot.primary.at;
const policyDelay = $('policyDelay');
const policyVersions = [policyData.v1,policyData.v2];
const msLabel = n => n.toLocaleString('en-US')+' ms';
function comparePolicy() {
  const offset=Number(policyDelay.value);
  const saved=policyData.lot;
  const shift=offset-policyOffset;
  const lot={...saved,exit:{...saved.exit,requested:saved.exit.requested+shift,at:saved.exit.at+shift},
    fill:{...saved.fill,at:saved.fill.at+shift}};
  $('policyReadout').textContent=msLabel(offset);
  policyDelay.setAttribute('aria-valuetext',msLabel(offset));
  for (const button of $('policyPresets').children)
    button.setAttribute('aria-pressed',String(Number(button.dataset.offset)===offset));
  const events=[
    [lot.buy.at,t('Purchase','買入成交')],
    [lot.primary.at,t('Primary route failed','主路徑失敗')],
    [lot.exit.requested,t('Fallback requested','發出備選請求')],
    [lot.exit.at,t('Quote received','取得報價')],
    [lot.fill.at,t('Sell fill','賣出成交')]
  ];
  $('policyEvents').replaceChildren(...events.sort(([a],[b])=>a-b).map(([at,label])=>{
    const row=make('div',null,'row');
    row.append(make('span',label),make('span',msLabel(at),'mono'));
    return row;
  }));
  const results=policyVersions.map(p=>audit([lot],p).rows[0]);
  const table=make('table');
  table.id='policyTable';
  table.setAttribute('aria-label',t('Comparison of fallback deadlines','備選請求期限比較'));
  const head=table.createTHead().insertRow();
  for (const label of [t('Policy','政策'),...policyVersions.map(p=>p.version)]) {
    const th=make('th',label);
    th.scope='col';
    head.append(th);
  }
  const body=table.createTBody();
  function line(label,render) {
    const tr=body.insertRow();
    const th=make('th',label);
    th.scope='row';
    tr.append(th);
    policyVersions.forEach((p,i)=>render(tr.insertCell(),p,results[i]));
  }
  line(t('Allowed offset','請求有效範圍'),(td,p)=>td.textContent='1–'+msLabel(p.fallbackWindowMs));
  line(t('Deadline','最晚請求時間'),(td,p)=>td.textContent=msLabel(lot.primary.at+p.fallbackWindowMs));
  line(t('Request','實際請求時間'),td=>td.textContent=msLabel(lot.exit.requested));
  line(t('Decision','判定'),(td,p,r)=>{
    td.id='policy-'+p.version;
    td.dataset.rule=r.rule;
    td.textContent=r.rule==='paper' ? t('Counted','計入') : r.rule!=='sequence' ? cardName(r.rule) :
      offset<=0 ? t('Too early','未在失敗後') :
      t('Late by ','逾時 ')+msLabel(offset-p.fallbackWindowMs);
  });
  line(t('Paper result','模擬損益'),(td,p,r)=>{
    const output=make('output',val(r.paperCents),'mono');
    output.id='policyNet-'+p.version;
    td.append(output);
  });
  const counted=results.filter(r=>r.paperCents!==null);
  const message=make('div',null,counted.length===2?'review good':'review');
  message.append(make('strong',counted.length===2 ? t('Both versions count the fill.','兩版都計入成交。') :
    counted.length===1 ? t('Only one version counts the fill.','只有一版計入成交。') :
    t('Both versions exclude the fill.','兩版都排除這筆成交。')));
  if (counted.length) message.append(make('p',
    [lot.fill.amount,lot.buy.amount,lot.buy.fee,lot.fill.fee].map(val).join(' − ')+' = '+val(counted[0].paperCents),'mono'));
  message.append(make('p',t('The request must follow the rejection by at least 1 ms. A dash means excluded. The sale and both fees stay fixed.',
    '請求須晚於主路徑失敗至少 1 毫秒。破折號代表未計入。賣出成交金額與雙邊費用都保持不變。')));
  $('policyResults').replaceChildren(table,message);
}
for (const p of policyVersions) {
  const details=make('details');
  const summary=make('summary',p.version+' · '+p.query+' · '+msLabel(p.fallbackWindowMs));
  summary.append(make('span',' · '+p.receiptId,'small mono'));
  details.append(summary,make('pre',JSON.stringify(p,null,2)));
  $('policyEvidence').append(details);
}
function setPolicyOffset(offset) {
  policyDelay.value=String(offset);
  comparePolicy();
}
for (const ms of [...new Set([0,1,policyOffset,...policyVersions.flatMap(p=>[p.fallbackWindowMs,p.fallbackWindowMs+1])])].sort((a,b)=>a-b)) {
  const button=linkButton(msLabel(ms),'secondary',()=>setPolicyOffset(ms));
  button.dataset.offset=String(ms);
  $('policyPresets').append(button);
}
policyDelay.addEventListener('input',comparePolicy);
$('policyReset').addEventListener('click',()=>setPolicyOffset(policyOffset));
setPolicyOffset(policyOffset);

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
    make('p', t('Saved lookup · ', '已存查詢 · ') + (key==='sequence'?activePolicy().query:catalog[key].q), 'small mono'), referencePanel(key));
  detail.scrollIntoView({block:'nearest'});
}
function deltaPanel() {
  const box=make('div',null,'review');
  box.id='batchDelta';
  const data=report.comparison;
  box.dataset.changed=String(data.changes.length);
  box.dataset.version=report.policy.version;
  box.append(make('strong',t('Same records, two deadlines','同一批資料，兩個備援期限')));
  for(const version of ['v1','v2']){
    const pol=policyData[version], result=data[version];
    const value=version+' · '+pol.fallbackWindowMs+' ms · '+result.counted+'/'+report.total+' · '+val(result.subtotalCents);
    box.append(make(version===report.policy.version?'strong':'div',value),timingPanel(pol));
  }
  const changes=make('details');
  changes.append(make('summary',data.changes.length+t(' decisions changed · see rows',' 筆判定不同 · 展開列號')));
  const label=row=>cardName(row.rule)+' '+val(row.paperCents);
  for(const row of data.changes) changes.append(make('div','#'+row.index+' · '+label(row.v1)+' → '+label(row.v2)));
  if(data.changes.length) box.append(changes);
  else box.append(make('div',t('All decisions agree.','兩版判定完全相同。')));
  box.append(make('p',t('The table below shows ','下表顯示 ')+report.policy.version+t('. A dash means no counted fill.','。破折號代表沒有可計入的成交。'),'small'));
  return box;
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
  batchView.replaceChildren(deltaPanel(), intro, summary, info, table, pager, detail,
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
    const run=policy=>auditBatch(sourceBox.value,formatBox.value,policy);
    const v1=run(policyData.v1),v2=run(policyData.v2);
    const summary=({total,counted,subtotalCents,byRule})=>({total,counted,subtotalCents,byRule});
    const item=({rule,paperCents})=>({rule,paperCents});
    const changes=v1.rows.flatMap((a,i)=>{
      const b=v2.rows[i];
      return (a.rule===b.rule && a.paperCents===b.paperCents)?[]:[{index:i+1,v1:item(a),v2:item(b)}];
    });
    report={...(versionList.value==='v2'?v2:v1),policy:activePolicy(),
      comparison:{policies:{v1:policyData.v1,v2:policyData.v2},v1:summary(v1),v2:summary(v2),changes}};
  } catch (error) {
    resetResults(t('Please follow the sample column names, types and order. ', '請核對範例的欄位名稱、資料型別與順序。') + error.message, 'error');
    return;
  }
  displayReport();
}
function compareSample(key){
  batchStarted=true;
  fileBox.value='';
  formatBox.value='json';
  sourceBox.value=batchPolicies[key];
  runBatch();
}
$('batchPolicies').addEventListener('click',()=>compareSample('sample'));
$('batchIndependent').addEventListener('click',()=>compareSample('independent'));
$('policyToBatch').addEventListener('click',()=>{
  if(!batchStarted) compareSample('sample');
  switchView('batch');
  updateViewURL('batch');
  $('batchPolicies').focus();
});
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
  $('language').href = languageURL + (versionList.value==='v2'?'?policy=v2':'') + (view === 'examples' ? '' : '#' + viewFragment(view));
  const reconcile=view==='broker', policies=view==='policy';
  $('versionStrip').hidden=reconcile||policies;
  $('totals').hidden = asking || reconcile || policies;
  $('records').hidden = asking || batches || reconcile || policies;
  $('live').hidden = !single;
  $('askPanel').hidden = !asking;
  $('batchPanel').hidden = !batches;
  $('brokerPanel').hidden = !reconcile;
  $('policyPanel').hidden = !policies;
  $('lookups').hidden = reconcile || policies || batches;
  if (asking) {
    $('hint').textContent = t('Which rule fits your question? Inspect the clues and the saved lookup behind a suggested card.',
      '這個問題適用哪一條規則？查看比對線索和建議規則卡對應的已存查詢。');
    if (!answer.dataset.status) askExample(questionExamples[0]);
  } else if (batches) {
    $('hint').textContent = t('Compare multiple records. Both copies of a repeated ticket stay outside the subtotal.',
      '一次核對多筆紀錄。重複單號涉及的兩筆都不計入小計。');
    if (!batchStarted) { batchStarted = true; loadSample(); }
    else batchTotals();
  } else if (reconcile) {
    $('hint').textContent=t('Track partial fills across days. Check the reported cash before inspecting the simulated result.',
      '逐日核對分批成交與帳面現金，再查看模擬損益。');
  } else if (policies) {
    $('hint').textContent=t('One simulated sale, two deadlines. Change the request time to find where the decisions diverge.',
      '同一筆模擬賣出，套用兩個不同期限。調整請求時間，找出判定開始不同的地方。');
  } else showRecords(single);
}
for (const id of labViews) $(id).addEventListener('click', () => {
  switchView(id);
  updateViewURL(id);
});
function openHash() {
  const fragment = location.hash.slice(1);
  if (!fragment) switchView('examples');
  else if (['ask','ask-round-1','ask-round-2'].includes(fragment)) {
    const number=fragment==='ask'?3:Number(fragment.slice(-1));
    if (benchRound!==number) selectBenchmark(number);
    switchView('ask');
  }
  else if (labViews.includes(fragment)) switchView(fragment);
  else if (!$('examples').hasAttribute('aria-pressed')) switchView('examples');
}
versionList.addEventListener('change',()=>{
  showWindow();
  if(answer.dataset.status && answer.dataset.status!=='idle') askNow();
  if(report) runBatch();
  switchView(labView);
  updateViewURL(labView);
});
window.addEventListener('hashchange', openHash);
openHash();
