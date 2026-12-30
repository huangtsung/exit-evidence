// Independent model for a bounded universe of synthetic fallback lots.
// The reference consumes chronological events and posts signed BigInt cash
// movements. It never calls the production evaluator or reads rule labels.
import assert from 'node:assert/strict';
import {audit} from './rules.mjs';

function reference(lot) {
  const {buy, primary, exit, fill} = lot;
  const tickets = [lot.lot, buy.ticket, exit.ticket];
  if (fill) tickets.push(fill.ticket);
  if (new Set(tickets).size !== tickets.length) return null;

  // Input order breaks ties. At the cutoff expiry wins over request.
  // Simultaneous request/rejection or fill/quote fails the required order.
  const events = [
    [primary.at + 2001, 'expire'],
    [exit.requested, 'request'],
    [primary.at, 'rejected'],
    [buy.at, 'purchase']
  ];
  if (fill) events.push([fill.at, 'sale']);
  events.push([exit.at, 'quote']);
  events.sort((left, right) => left[0] - right[0]);

  const plan = ['purchase', 'rejected', 'request', 'quote', 'sale'];
  const cents = [];
  let units = 0;
  for (const [, fact] of events) {
    if (fact === 'expire') {
      if (plan.includes('request')) return null;
      continue;
    }
    if (fact !== plan.shift()) return null;
    if (fact === 'purchase' || fact === 'sale') {
      const sale = fact === 'sale';
      const posting = sale ? fill : buy;
      if (posting.kind !== 'fill' || posting.side !== (sale ? 'sell' : 'buy')) return null;
      if (posting.lotId !== lot.lot || posting.currency !== 'USD' || posting.asset !== 'OAK') return null;
      if (sale && posting.quoteId !== exit.ticket) return null;
      if (posting.fee == null || posting.amount == null) return null;
      units += sale ? -posting.qty : posting.qty;
      cents.push((sale ? 1n : -1n) * BigInt(posting.amount), -BigInt(posting.fee));
    }
  }
  if (units !== 0 || plan.length) return null;
  return Number(cents.reduce((sum, entry) => sum + entry, 0n));
}

function fixture(requested, quote, purchaseFee, saleAmount, saleFee, edit) {
  const common = {asset:'OAK', currency:'USD', lotId:'TEST', qty:10};
  const lot = {
    lot:'TEST', mode:'paper', note:'Synthetic journal',
    buy:{...common, ticket:'B-1', kind:'fill', side:'buy', at:1000, amount:2000, fee:purchaseFee},
    primary:{...common, result:'no-route', at:5000},
    exit:{...common, route:'fallback', ticket:'Q-2', kind:'quote', side:'sell',
      requested, at:requested + 90, amount:quote, fee:null}
  };
  if (saleAmount !== null) {
    lot.fill = {...common, route:'fallback', ticket:'S-3', quoteId:'Q-2', kind:'fill',
      side:'sell', at:requested + 180, amount:saleAmount, fee:saleFee};
    Object.assign(lot.fill, edit);
  }
  return lot;
}

const stats = {included:0, excluded:0, flat:0, gain:0, loss:0};
function compare(lot) {
  const expected = reference(lot);
  const actual = audit([lot]);
  const message = JSON.stringify(lot);
  assert.equal(actual.rows[0].paperCents, expected, message);
  assert.equal(actual.counted, Number(expected !== null), message);
  assert.equal(actual.subtotal, expected ?? 0, message);
  if (expected === null) stats.excluded++;
  else {
    stats.included++;
    stats[expected > 0 ? 'gain' : expected < 0 ? 'loss' : 'flat']++;
  }
}

const fees = [null, 0, 25];
for (const requested of [4600, 5000, 5001, 5300, 7000, 7001]) {
  for (const quote of [2600, 9900]) for (const purchaseFee of fees) {
    compare(fixture(requested, quote, purchaseFee, null));
    for (const saleAmount of [1600, 2050, 2800]) for (const saleFee of fees) {
      for (const edit of [
        {}, {asset:'PINE'}, {currency:'TWD'}, {qty:8}, {side:'buy'}, {kind:'quote'},
        {lotId:'OTHER'}, {quoteId:'Q-9'}, {at:requested + 90}, {ticket:'B-1'}
      ]) {
        compare(fixture(requested, quote, purchaseFee, saleAmount, saleFee, edit));
      }
    }
  }
}
assert.deepEqual(stats, {included:72, excluded:3204, flat:6, gain:42, loss:24});
console.log('PASS. Independent chronological journal vs audit on 3,276 fallback lots.', stats);
