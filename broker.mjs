// Synthetic, normalized execution and trade-date cash exports only.
// The original one-lot checker never receives an invented trade or fee.
const fillHeader = 'Account Alias,Level of Detail,Asset Class,Trade ID,Trade Date,Trade Time,Symbol,Currency,Buy/Sell,Quantity,Trade Price,Proceeds,IB Commission,IB Commission Currency,Taxes,Net Cash';
const cashHeader = 'Account Alias,Date,Currency,Starting Cash,Deposits,Withdrawals,Dividends,Other Fees,Ending Cash';
const queries = {review:'manual review', match:'quantity mismatch', missing:'missing exit',
  duplicate:'duplicate ticket', fees:'unknown fees'};
const handoff = (rule, reason) => ({rule, query:queries[rule], reason});

class Hold extends Error {
  constructor(reason, file, line, rule = 'review', relatedLine) {
    super(reason);
    this.issue = {file, line, reason, rule, ...(relatedLine ? {relatedLine} : {})};
  }
}

function parseTable(text, file, header) {
  if (typeof text !== 'string' || text.length > 2097152 ||
      new TextEncoder().encode(text).length > 2097152) throw new Hold('size',file,0);
  const rows = text.replace(/^\uFEFF/,'').replace(/\r?\n$/,'').split(/\r?\n/,2002);
  if (rows.length < 2 || rows.length > 2001) throw new Hold('rows',file,0);
  const width = header.split(',').length;
  function columns(line,n) {
    const cols = line.split(',',width+1);
    if (cols.length !== width) throw new Hold('columns',file,n);
    return cols.map(s => {
      if (/^"[^"\r\n]*"$/.test(s)) return s.slice(1,-1);
      if (/["\r\n]/.test(s)) throw new Hold('columns',file,n);
      return s;
    });
  }
  if (columns(rows.shift(),1).join(',') !== header) throw new Hold('header',file,1);
  return rows.map((s,i) => ({line:i+2,cells:columns(s,i+2)}));
}

function validDay(s) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return false;
  const date = new Date(s + 'T00:00:00Z');
  return Number.isFinite(date.valueOf()) && date.toISOString().startsWith(s);
}

// Limit each monetary cell to < $100,000,000. Even 2,000 rows of all
// allowed inputs stay within safe integer sums. Never parse floats.
function cents(s, file, line, cost = false) {
  if (!/^-?(?:0|[1-9]\d{0,7})(?:\.\d{1,2})?$/.test(s))
    throw new Hold(cost ? 'costs' : 'money', file, line, cost ? 'fees' : 'review');
  const [units,frac=''] = s.replace(/^-/,'').split('.');
  const v = Number(units)*100 + Number(frac.padEnd(2,'0'));
  if (cost && v && !s.startsWith('-')) throw new Hold('costs',file,line,'fees');
  return v && s.startsWith('-') ? -v : v;
}

function readDays(text) {
  const days = new Map();
  for (const {line,cells} of parseTable(text,'cash',cashHeader)) {
    const [account,date,currency,...values] = cells;
    if (account !== 'DEMO' || currency !== 'USD') throw new Hold('scope','cash',line);
    if (!validDay(date)) throw new Hold('date','cash',line);
    if (days.has(date)) throw new Hold('duplicateDay','cash',line,'review',days.get(date).line);
    const [startCents,depositCents,withdrawCents,dividendCents,otherFeesCents,endCents] =
      values.map(s => cents(s,'cash',line));
    if (depositCents<0 || withdrawCents>0 || dividendCents<0 || otherFeesCents>0)
      throw new Hold('adjustment','cash',line);
    days.set(date,{line,date,startCents,depositCents,withdrawCents,dividendCents,otherFeesCents,
      adjustmentsCents:depositCents+withdrawCents+dividendCents+otherFeesCents,
      tradesCents:0,endCents});
  }
  return days;
}

function readFills(text,days) {
  const ids = new Map(), times = new Map();
  const fills = parseTable(text,'fills',fillHeader).map(({line,cells}) => {
    const [account,detail,asset,id,date,time,symbol,currency,side,q,p,g,f,fc,t,n] = cells;
    if (account!=='DEMO' || detail!=='EXECUTION' || asset!=='STK' || currency!=='USD' || fc!=='USD' ||
        !/^SIM-[A-Z0-9]{1,12}$/.test(symbol) || !/^X[A-Z0-9-]{1,20}$/.test(id))
      throw new Hold('scope','fills',line);
    if (ids.has(id)) throw new Hold('duplicate','fills',line,'duplicate',ids.get(id));
    ids.set(id,line);
    if (!validDay(date) || !/^(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(time))
      throw new Hold('date','fills',line);
    if (!days.has(date)) throw new Hold('missingDay','fills',line);
    const key = date + time + symbol;
    if (times.has(key)) throw new Hold('ambiguous','fills',line,'review',times.get(key));
    times.set(key,line);
    if (!['BUY','SELL'].includes(side) || !/^-?[1-9]\d{0,7}$/.test(q) || (side==='BUY') !== (+q>0))
      throw new Hold('quantity','fills',line);
    const priceCents=cents(p,'fills',line), grossCents=cents(g,'fills',line);
    const commissionCents=cents(f,'fills',line,true), taxCents=cents(t,'fills',line,true);
    const netCents=cents(n,'fills',line);
    if (priceCents<=0 || -BigInt(q)*BigInt(priceCents)!==BigInt(grossCents))
      throw new Hold('gross','fills',line);
    if (grossCents+commissionCents+taxCents!==netCents) throw new Hold('net','fills',line);
    days.get(date).tradesCents += netCents;
    return {line,id,date,time,symbol,side,qty:Math.abs(+q),priceCents,grossCents,commissionCents,taxCents,netCents};
  });
  return fills.sort((a,b) => (a.date+a.time+a.symbol).localeCompare(b.date+b.time+b.symbol,'en'));
}

// Cumulative integer allocation. The last slice absorbs the exact remainder.
function sliceCents(total, qty, used, take) {
  const to = n => BigInt(total) * BigInt(n) / BigInt(qty);
  return Number(to(used+take)-to(used));
}

function fifo(fills) {
  const queues = new Map(), matches = [], open = [];
  let split = false;
  for (const fill of fills) {
    const {line,symbol,qty,side} = fill;
    if (!queues.has(symbol)) queues.set(symbol,[]);
    const queue = queues.get(symbol);
    if (side==='BUY') {
      queue.push({buy:fill,used:0});
      continue;
    }
    let sold = 0;
    while (sold<qty) {
      if (!queue.length) throw new Hold('inventory','fills',line,'match');
      const lot = queue[0], {buy,used} = lot;
      const take = Math.min(qty-sold,buy.qty-used);
      if (take!==qty || take!==buy.qty) split = true;
      const buyFeeCents = sliceCents(-buy.commissionCents,buy.qty,used,take);
      const buyTaxCents = sliceCents(-buy.taxCents,buy.qty,used,take);
      const sellFeeCents = sliceCents(-fill.commissionCents,qty,sold,take);
      const sellTaxCents = sliceCents(-fill.taxCents,qty,sold,take);
      const basisCents = take*buy.priceCents+buyFeeCents+buyTaxCents;
      const proceedsCents = take*fill.priceCents-sellFeeCents-sellTaxCents;
      matches.push({symbol,buy:buy.id,sell:fill.id,buyDate:buy.date,sellDate:fill.date,qty:take,
        buyFeeCents,buyTaxCents,sellFeeCents,sellTaxCents,basisCents,proceedsCents,
        resultCents:proceedsCents-basisCents});
      lot.used += take;
      sold += take;
      if (lot.used===buy.qty) queue.shift();
    }
  }
  for (const queue of queues.values()) for (const {buy,used} of queue) {
    const qty = buy.qty-used;
    const feeCents = sliceCents(-buy.commissionCents,buy.qty,used,qty);
    const taxCents = sliceCents(-buy.taxCents,buy.qty,used,qty);
    open.push({symbol:buy.symbol,buy:buy.id,date:buy.date,qty,feeCents,taxCents,
      basisCents:qty*buy.priceCents+feeCents+taxCents,resultCents:null});
  }
  return {matches,open,split};
}

export function reconcileBroker(fillsCSV, cashCSV) {
  const base = {scope:'synthetic-usd-trade-date-fifo-v1',status:'review',realizedCents:null,
    tradeCashCents:null,openBasisCents:null,days:[],matches:[],open:[],issues:[],handoffs:[]};
  try {
    const index = readDays(cashCSV);
    const fills = readFills(fillsCSV,index);
    const days = [...index.values()].sort((a,b) => a.date.localeCompare(b.date));
    const issues = [];
    for (const [i,day] of days.entries()) {
      day.carryGapCents = i ? day.startCents-days[i-1].endCents : null;
      day.expectedCents = day.startCents+day.tradesCents+day.adjustmentsCents;
      day.gapCents = day.endCents-day.expectedCents;
      if (day.carryGapCents) issues.push({file:'cash',line:day.line,reason:'carry',rule:'review',relatedLine:days[i-1].line});
      if (day.gapCents) issues.push({file:'cash',line:day.line,reason:'gap',rule:'review'});
    }
    if (issues.length) return {...base,days,issues,handoffs:[handoff('review','cash')]};
    const {matches,open,split} = fifo(fills);
    const tradeCashCents = days.reduce((sum,d) => sum+d.tradesCents,0);
    const realized = matches.reduce((sum,m) => sum+m.resultCents,0);
    const openBasisCents = open.reduce((sum,o) => sum+o.basisCents,0);
    if (realized-openBasisCents!==tradeCashCents) throw new Hold('conservation','fills',0);
    const handoffs = [];
    if (split) handoffs.push(handoff('match','split'));
    if (open.length) handoffs.push(handoff('missing','open'));
    return {...base,status:'balanced',fills,days,matches,open,tradeCashCents,openBasisCents,
      realizedCents:matches.length ? realized : null,handoffs};
  } catch (err) {
    if (!(err instanceof Hold)) throw err;
    return {...base,issues:[err.issue],handoffs:[handoff(err.issue.rule,err.issue.reason)]};
  }
}
