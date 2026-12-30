// SPDX-License-Identifier: Apache-2.0
// Supplementary tests for Exit Evidence, originally checked against 4193430.
// Save beside rules.mjs and run "node check-paper-subtotal.mjs" with Node 24.
// These records are synthetic. No network, dependencies, trades, or file writes.
// Scope: paper subtotal eligibility and arithmetic. No Knolo replay is attempted.
import { strict as assert } from 'node:assert';
import { audit } from './rules.mjs';

// The expected decisions are labels from the written teaching protocol.
// Using labels instead of reimplementing the timing comparison keeps the
// expected answers independent of changes to the evaluator.
const timing = [
  [-400, false], [0, false], [1, true],
  [300, true], [2000, true], [2001, false]
];
const links = [
  ['matched', {}],
  ['different lot', { lotId: 'LOT-B' }],
  ['different quote', { quoteId: 'Q-B' }],
  ['partial quantity', { qty: 2 }],
  ['different asset', { asset: 'ASH' }]
];
const saleFees = [null, 0, 25];
const purchaseFees = [0, 25];
const saleAmounts = [1600, 2600, 2800];
let total = 0, admitted = 0, rejected = 0;

function makeLot(delay, purchaseFee) {
  const common = { lotId: 'LOT-A', asset: 'PINE', qty: 10, currency: 'USD' };
  return {
    lot: 'LOT-A', mode: 'paper', note: 'Synthetic fallback quote, independently constructed.',
    buy: { ...common, ticket: 'B-A', side: 'buy', kind: 'fill', amount: 2000,
      fee: purchaseFee, at: 1000 },
    primary: { ...common, result: 'no-route', at: 5000 },
    exit: { ...common, ticket: 'Q-A', side: 'sell', kind: 'quote', amount: 2800,
      fee: null, route: 'fallback', requested: 5000 + delay, at: 5050 + delay }
  };
}

function check(lot, expected, label) {
  const result = audit([lot]);
  assert.equal(result.rows.length, 1, label);
  assert.equal(result.rows[0].paperCents, expected, label);
  assert.equal(result.counted, expected === null ? 0 : 1, label);
  assert.equal(result.subtotal, expected ?? 0, label);
  total++;
  if (expected === null) rejected++;
  else admitted++;
}

for (const [delay, inWindow] of timing) {
  for (const buyFee of purchaseFees) {
    const prefix = 'delay=' + delay + ' buyFee=' + buyFee;
    check(makeLot(delay, buyFee), null, prefix + ' quote only');
    for (const amount of saleAmounts) {
      for (const fee of saleFees) {
        for (const [kind, change] of links) {
          const lot = makeLot(delay, buyFee);
          lot.fill = { lotId: 'LOT-A', asset: 'PINE', currency: 'USD', qty: 10,
            side: 'sell', route: 'fallback', ticket: 'S-A', quoteId: 'Q-A',
            kind: 'fill', at: 5100 + delay, fee, amount, ...change };
          const allowed = inWindow && kind === 'matched' && fee !== null;
          // Subtract cost and stated fees from the actual synthetic execution.
          // The fixed 2800-cent indication is deliberately absent here.
          const cents = allowed ? amount - (2000 + buyFee + fee) : null;
          check(lot, cents, prefix + ' amount=' + amount + ' fee=' + fee + ' ' + kind);
        }
      }
    }
  }
}
assert.deepEqual([total, admitted, rejected], [552, 36, 516]);
console.log('PASS: ' + total + ' synthetic combinations, ' + admitted +
  ' included and ' + rejected + ' excluded as expected.');
console.log('Scope: synthetic lot eligibility and net amounts only. No Knolo replay.');
