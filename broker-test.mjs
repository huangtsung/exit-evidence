import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {reconcileBroker} from './broker.mjs';
import {catalog} from './catalog.mjs';
import {audit} from './rules.mjs';

const path = name => new URL(name,import.meta.url);
const text = name => readFileSync(path(name),'utf8').replace(/\r\n/g,'\n').trimEnd();
const fills = text('samples/broker-fills.csv'), cash = text('samples/broker-cash.csv');
const evidence = JSON.parse(text('evidence/index.json')).verified;
const prompts = JSON.parse(text('english.json')).cards;
function checkHandoffs(r) {
  for (const {rule,query} of r.handoffs) {
    assert.equal(catalog[rule].q,query);
    assert.equal(prompts[rule].q,query);
    assert.equal(evidence.filter(e=>e.rule===rule && e.query===query).length,1);
    assert.notEqual(rule,'paper');
  }
}
const result = reconcileBroker(fills,cash);
assert.equal(result.status,'balanced');
assert.equal(result.realizedCents,-123);
assert.equal(result.tradeCashCents,-2325);
assert.equal(result.openBasisCents,2202);
assert.deepEqual(result.days.map(d=>[d.tradesCents,d.adjustmentsCents,d.expectedCents,d.gapCents,d.carryGapCents]),
  [[-10114,10000,99886,0,null],[7789,-4905,102770,0,0]]);
assert.deepEqual(result.matches.map(m=>[m.buy,m.sell,m.qty,m.basisCents,m.proceedsCents,m.resultCents]),
  [['X01','X04',2,2003,2397,394],['X01','X05',1,1002,999,-3],
   ['X02','X05',3,3302,2994,-308],['X03','X06',2,4002,3796,-206]]);
assert.deepEqual(result.open.map(o=>[o.buy,o.qty,o.basisCents,o.resultCents]),[['X02',2,2202,null]]);
assert.deepEqual(result.handoffs.map(h=>h.rule),['match','missing']);
checkHandoffs(result);

// Split suggestions never enter the strict one-lot path.
assert.equal(audit(result.matches).counted,0);
const quoted = s => '\uFEFF'+s.split('\n').map(l=>'"'+l.split(',').join('","')+'"').join('\r\n')+'\r\n';
assert.deepEqual(reconcileBroker(quoted(fills),quoted(cash)),result);
const reorder = s => [s.split('\n')[0],...s.split('\n').slice(1).reverse()].join('\n');
assert.deepEqual(reconcileBroker(reorder(fills),reorder(cash)).matches,result.matches);

let held = 0;
function hold(reason,f=fills,c=cash) {
  const r = reconcileBroker(f,c);
  assert.equal(r.status,'review',reason);
  assert.equal(r.realizedCents,null);
  assert.equal(r.openBasisCents,null);
  assert.equal(r.tradeCashCents,null);
  assert.deepEqual(r.matches,[]);
  assert.equal(r.issues[0].reason,reason);
  checkHandoffs(r);
  ++held;
  return r;
}
const short = hold('gap',fills,cash.replace('1027.70','1027.69'));
assert.equal(short.days[1].gapCents,-1);
const carry = hold('carry',fills,cash.replace('998.86,0.00','998.87,0.00').replace('1027.70','1027.71'));
assert.equal(carry.days[1].carryGapCents,1);
assert.equal(carry.days[1].gapCents,0);
assert.equal(hold('costs',fills.replace('24.00,-0.02,USD','24.00,,USD')).handoffs[0].rule,'fees');
hold('costs',fills.replace('USD,-0.01,','USD,,'));
hold('costs',fills.replace('-0.05','0.05'));
hold('money',fills.replace('30.05','30.0500000000000001'));
hold('gross',fills.replace('10.00,-30.00','10.01,-30.00'));
hold('net',fills.replace('-30.05','-30.04'));
hold('quantity',fills.replace('SELL,-2','SELL,2'));
hold('quantity',fills.replace('BUY,3','BUY,3.1'));
const dup = hold('duplicate',fills.replace('X06','X01'));
assert.equal(dup.issues[0].line,7);
assert.equal(dup.issues[0].relatedLine,2);
hold('ambiguous',fills.replace('10:04:12','09:31:00'));
hold('inventory',fills.replace('14:20:01','09:30:00'));
hold('inventory',fills.replace('SIM-A,USD,SELL','SIM-C,USD,SELL'));
hold('date',fills.replace('02-03','02-30'));
hold('date',fills.replace('09:31:00','24:00:00'));
hold('missingDay',fills,cash.split('\n').slice(0,2).join('\n'));
hold('duplicateDay',fills,cash+'\n'+cash.split('\n')[1]);
hold('adjustment',fills,cash.replace('-50.00','50.00'));
hold('scope',fills.replace('USD','EUR'));
hold('scope',fills.replace('USD,0.00','EUR,0.00'));
hold('scope',fills.replace('EXECUTION','ORDER'));
hold('scope',fills.replace('DEMO','OTHER'));
hold('scope',fills,cash.replace('USD','EUR'));
hold('money',fills,cash.replace('1000.00',''));
hold('columns',fills.replace('Account Alias','Account ID,Account Alias'));
hold('columns',fills.replace('X01','"X01'));
hold('header',fills.replace('Trade ID','Trade Date'));
hold('rows',fills+'\n'.repeat(2001));
hold('size','界'.repeat(700000));
const malformed = hold('scope',fills.replace('X01','<b>never echo this input</b>'));
assert.ok(!JSON.stringify(malformed).includes('never echo'));

const [header,buy] = fills.split('\n');
const cashHead = cash.split('\n')[0];
const oneDay = end => cashHead+'\nDEMO,2026-02-03,USD,50,0,0,0,0,'+end;
const only = reconcileBroker(header+'\n'+buy,oneDay('19.95'));
assert.equal(only.status,'balanced');
assert.equal(only.realizedCents,null);
assert.equal(only.openBasisCents,3005);

// Exhaustively vary buy-side fees and tax across three one-share exits.
// The gross trades cancel, so the result must be exactly the negative
// of every charge, including any indivisible cents.
let generated = 0;
function usd(n) {return (n/100).toFixed(2);}
for (let fee=0;fee<17;fee++) for (let tax=0;tax<11;tax++) {
  const input = [header,
    ['DEMO','EXECUTION','STK','X01','2026-02-03','09:31:00','SIM-A','USD','BUY',3,10,-30,
      usd(-fee),'USD',usd(-tax),usd(-3000-fee-tax)].join(',')];
  for (let i=1;i<=3;i++) input.push(['DEMO','EXECUTION','STK','XS'+i,'2026-02-03','09:31:0'+i,
    'SIM-A','USD','SELL',-1,10,10,0,'USD',0,10].join(','));
  const r = reconcileBroker(input.join('\n'),oneDay(usd(5000-fee-tax)));
  assert.equal(r.status,'balanced');
  assert.equal(r.realizedCents,0-fee-tax);
  assert.equal(r.openBasisCents,0);
  assert.equal(r.matches.reduce((s,m)=>s+m.buyFeeCents,0),fee);
  assert.equal(r.matches.reduce((s,m)=>s+m.buyTaxCents,0),tax);
  generated++;
}

const run = (...args) => spawnSync(process.execPath,['broker-cli.mjs',...args],{cwd:path('.'),encoding:'utf8'});
const cli = run('samples/broker-fills.csv','samples/broker-cash.csv');
assert.equal(cli.status,0);
assert.deepEqual(JSON.parse(cli.stdout),result);
const reverse = run('samples/broker-cash.csv','samples/broker-fills.csv');
assert.equal(reverse.status,1);
assert.equal(JSON.parse(reverse.stdout).status,'review');
assert.equal(run().status,2);
const bad = run('not-a-real-private-file.csv','samples/broker-cash.csv');
assert.equal(bad.status,2);
assert.ok(!bad.stderr.includes('private-file'));
console.log('Broker checks passed · 6 synthetic fills · '+held+' review cases · '+generated+' allocation cases · CLI and saved card keys');
