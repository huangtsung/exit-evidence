// Uses the shared, text-only lab controls and saved card references.
;(() => {
  const view = $('brokerResults'), submit = $('brokerRun'), save = $('brokerSave');
  const inputs = ['brokerFills','brokerCash'];
  const pending = new Map();
  let current = null;
  const sumText = values => values.map((n,i) => i===0 ? val(n) :
    (n<0 ? ' − ' : ' + ')+val(Math.abs(n))).join('');
  const messages = {
    size:t('Use two files of up to 2 MiB each.','每份檔案限 2 MiB。'),
    rows:t('Include a header and 1–2,000 records.','請提供欄名與 1 至 2,000 筆紀錄。'),
    columns:t('Check the column count and CSV quotes.','請核對欄位數量與 CSV 引號。'),
    header:t('Use the exact sample header.','請使用範例的欄名與順序。'),
    scope:t('Check the synthetic IDs, USD currencies and execution type.','請核對模擬編號、美元幣別與成交類型。'),
    money:t('Enter all amounts in decimal dollars with at most two places.','請填入全部金額，美元最多兩位小數。'),
    date:t('Check the calendar date or execution time.','請核對日期或成交時間。'),
    duplicateDay:t('Keep one cash row per day.','每日僅能有一筆現金資料。'),
    missingDay:t('Add the cash row for this trade date.','請補上該交易日的現金資料。'),
    duplicate:t('Check both copies of the trade ID.','請核對兩筆重複成交編號。'),
    costs:t('Enter fees and taxes as deductions or explicit zeros.','請核對手續費與稅款，扣款填負值，免收明填零。'),
    adjustment:t('Check the signs of deposits, withdrawals, dividends and other fees.','請核對入金、出金、股息與其他費用的正負號。'),
    ambiguous:t('The execution order for this symbol is ambiguous.','同一標的有多筆同秒成交，無法確認先後。'),
    quantity:t('Use positive whole shares for buys and negative whole shares for sales.','請使用整數股，買進填正數，賣出填負數。'),
    gross:t('Check signed proceeds against quantity and price.','請核對成交金額與股數、單價及正負號。'),
    net:t('Net cash differs from proceeds plus signed charges.','成交金額扣除費稅後與淨現金不符。'),
    inventory:t('The sale exceeds prior purchases of this symbol.','賣出數量超過該標的先前的庫存。'),
    carry:t('Starting cash differs from the previous closing balance.','期初現金與前一期末不符。'),
    gap:t('Reported ending cash differs from the computed balance.','填報的期末現金與計算值不符。'),
    split:t('Review the proposed split outside the one-lot checker.','分批成交超出整筆規則範圍，請人工核對拆分。'),
    open:t('Unsold shares have no realized result.','未出售的股數尚無已實現損益。')
  };
  function idle(message) {
    current = null;
    save.disabled = true;
    submit.disabled = pending.size>0;
    view.dataset.status = 'idle';
    view.replaceChildren(make('p',message || t('Run again after editing either file.','編輯後請重新執行對帳。')));
  }
  function display(r) {
    const ok = r.status==='balanced';
    view.replaceChildren(make('div',t('TRADE-DATE CASH · USD','交易日現金 · 美元'),'kicker'));
    const verdict = make('div',null,ok ? 'review good' : 'review');
    verdict.append(make('strong',ok ? t('Daily cash balances agree','每日現金對平') : t('Review required · FIFO withheld','待核 · 暫停 FIFO 試算')));
    if (ok) {
      const adjustments=r.days.reduce((n,d)=>n+d.adjustmentsCents,0);
      const change=r.days.at(-1).endCents-r.days[0].startCents;
      verdict.append(make('p',t('Simulated realized result','模擬已實現損益')+'  '+val(r.realizedCents),'mono'),
        make('p',t('Net trade cash','交易淨現金')+'  '+val(r.tradeCashCents)+'  ·  '+t('Open cost','剩餘成本')+'  '+val(r.openBasisCents)),
        make('p',t('Cash change = net trades + adjustments','現金變動 ＝ 交易淨額 ＋ 調整')),
        make('p',val(change)+' = '+sumText([r.tradeCashCents,adjustments]),'mono'));
    }
    for (const x of r.issues.slice(0,5)) {
      const where = x.file==='fills' ? t('Fills','成交') : t('Cash','現金');
      const lines = [x.relatedLine,x.line].filter(Boolean).join(' / ');
      verdict.append(make('p',where+' '+lines+' · '+(messages[x.reason] || t('Check source records.','請核對來源。'))));
    }
    if (r.issues.length>5) verdict.append(make('p',t('See JSON for all issues.','完整問題請見 JSON。')));
    view.append(verdict,make('p',t('Synthetic arithmetic only. A match cannot establish payment or settlement.','僅核對模擬數字，對平無法證明收付款或交割。'),'small'));
    if (r.days.length) {
      view.append(make('h2',t('Daily cash check','每日現金核對')),make('p',
        t('Opening + net trades + adjustments = expected. Gap = reported − expected.',
        '期初 ＋ 交易淨額 ＋ 調整 ＝ 預期期末。差額 ＝ 填報期末 − 預期期末。'),'small'));
      const days = [...r.days].sort((a,b)=>Number(!!(b.carryGapCents||b.gapCents))-Number(!!(a.carryGapCents||a.gapCents)));
      for (const d of days.slice(0,10)) {
        const box=make('div',null,'info-line');
        const detail=make('details');
        detail.append(make('summary',t('Adjustment breakdown','調整明細')),
          make('p',t('Deposit · withdrawal · dividend · other fees','入金 · 出金 · 股息 · 其他費用')),
          make('p',sumText([d.depositCents,d.withdrawCents,d.dividendCents,d.otherFeesCents])+' = '+val(d.adjustmentsCents),'mono'));
        box.append(make('b',d.date+'  ·  '+t('Gap ','差額 ')+val(d.gapCents)),
          make('p',sumText([d.startCents,d.tradesCents,d.adjustmentsCents])+' = '+val(d.expectedCents),'mono'),
          make('p',t('Reported ','填報 ')+val(d.endCents)+'  ·  '+t('Opening gap ','期初差額 ')+val(d.carryGapCents),'small'),detail);
        view.append(box);
      }
    }
    if (ok) {
      view.append(make('h2',t('FIFO allocation','先進先出配對')),
        make('p',t('Oldest purchase first. Deduct fees and taxes on each side, assigning leftover cents to later slices.','按先買先賣配對，計入雙邊費稅，分攤不足一分的餘數累積到後續配對。'),'small'));
      for (const m of r.matches.slice(0,12)) {
        const pair=infoLine(m.symbol+' · '+m.buy+' → '+m.sell+' × '+m.qty,
          val(m.proceedsCents)+' − '+val(m.basisCents)+' = '+val(m.resultCents),'mono');
        pair.append(make('p',m.buyDate+' → '+m.sellDate+' · '+
          t('Fees ','手續費 ')+val(m.buyFeeCents+m.sellFeeCents)+' · '+
          t('Taxes ','稅款 ')+val(m.buyTaxCents+m.sellTaxCents),'small'));
        view.append(pair);
      }
      for (const o of r.open.slice(0,10)) view.append(infoLine(o.symbol+' · '+o.buy+' × '+o.qty,
        t('Open cost ','剩餘成本 ')+val(o.basisCents)+' · '+t('Result —','損益 —')));
    }
    if (r.days.length>10 || r.matches.length>12 || r.open.length>10)
      view.append(make('p',t('Preview only. Save JSON for every row.','畫面僅預覽部分資料，下載 JSON 可查閱全部。'),'small'));
    if (r.handoffs.length) {
      view.append(make('h2',t('Knolo review cards','Knolo 複核卡')),
        make('p',t('Saved lookups explain the scope of each rule. They do not validate this calculation.','已存查詢用於說明規則範圍，無法驗證本次計算。'),'small'));
      for (const h of r.handoffs) {
        if (!Object.hasOwn(catalog,h.rule) || catalog[h.rule].q!==h.query) continue;
        view.append(infoLine(cardName(h.rule)+' · '+h.query,messages[h.reason] || cardAdvice(h.rule)),referencePanel(h.rule));
      }
    }
    view.dataset.status=r.status;
    current=r;
    save.disabled=false;
  }
  function run() {
    if (pending.size) return;
    idle();
    display(reconcileBroker($('brokerFills').value,$('brokerCash').value));
  }
  function reset(mode) {
    pending.clear();
    for (const key of inputs) $(key+'File').value='';
    $('brokerFills').value = mode==='empty' ? '' : mode==='missing' ?
      brokerSample.fills.replace('24.00,-0.02,USD','24.00,,USD') : brokerSample.fills;
    $('brokerCash').value = mode==='empty' ? '' : mode==='gap' ?
      brokerSample.cash.replace('1027.70','1027.69') : brokerSample.cash;
    if (mode==='empty') idle(); else run();
  }
  for (const key of inputs) {
    const box=$(key), fileInput=$(key+'File');
    box.addEventListener('input',()=>{pending.delete(key);fileInput.value='';idle();});
    fileInput.addEventListener('change',async()=>{
      const file=fileInput.files[0];
      if (!file) return;
      const ticket=Symbol();
      pending.set(key,ticket);
      box.value='';
      idle(t('Reading locally…','正在本機讀取…'));
      let text;
      try {
        if (!/\.csv$/i.test(file.name) || file.size>2097152) throw new Error();
        text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());
      } catch { text=null; }
      if (pending.get(key)!==ticket) return;
      pending.delete(key);
      box.value=text ?? '';
      idle(text===null ? t('Choose a UTF-8 CSV up to 2 MiB.','請選擇 2 MiB 以內的 UTF-8 CSV。') : null);
    });
  }
  for (const [id,mode] of [['brokerGood','good'],['brokerGap','gap'],['brokerMissing','missing'],['brokerClear','empty']])
    $(id).addEventListener('click',()=>{reset(mode);if(mode!=='empty')showResultOnMobile(view);});
  submit.addEventListener('click',()=>{run();showResultOnMobile(view);});
  save.addEventListener('click',()=>{if(current)saveLocal(JSON.stringify(current,null,2)+'\n','synthetic-fifo.json','application/json');});
  for (const key of ['Fills','Cash']) $('brokerSave'+key).addEventListener('click',()=>
    saveLocal(brokerSample[key.toLowerCase()],'broker-'+key.toLowerCase()+'.csv','text/csv'));
  reset('good');
})();
