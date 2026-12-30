// Regression coverage. All files read here were visible during development.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routeQuestion } from './intent.mjs';

const cards={
  sequence:'fallback chronology',screen:'screenshot claim',missing:'missing exit',
  quote:'indicative quotation',match:'quantity mismatch',fees:'unknown fees',
  probe:'diagnostic probe',duplicate:'duplicate ticket',paper:'paper subtotal',review:'manual review'
};
const mismatches=[];
function check(input,target) {
  const output=routeQuestion(input);
  const {status,rule,query,candidates,signals}=output;
  const actual=status==='clarify'?'mixed':rule;
  const expected=Array.isArray(target)?'mixed':target;
  if(actual!==expected||Array.isArray(target)&&[...target].sort().join()!==[...candidates].sort().join()) {
    mismatches.push({input,target,candidates,signals});
  }
  assert.equal(status,rule?'match':candidates.length>1?'clarify':'abstain');
  assert.equal(query,rule?cards[rule]:null);
  if(rule) assert.deepEqual(candidates,[rule]);
  assert.ok(signals.length<=8&&signals.every(x=>x.length<=56));
  assert.equal(candidates.length,new Set(candidates).size);
  assert.ok(candidates.every(k=>Object.hasOwn(cards,k)));
}
for(const [key,value] of Object.entries(cards)) check(value,key);
let count=0;
for(const set of ['questions',...['practice','pilot-a','pilot-b','round-c','round-d','round-e','round-f','holdout-g','holdout-h'].map(id=>'benchmarks/'+id)]) {
  for(const {expected,zh,en} of JSON.parse(readFileSync(new URL(set+'.json',import.meta.url),'utf8'))) {
    check(zh,expected);
    check(en,expected);
    count+=2;
  }
}
assert.equal(count,468);
const tests=[
  [undefined,null],[null,null],[17,null],[{},null],['   ',null],['<b>duplicate ticket</b>',null],
  ['missing exit'.padEnd(600), 'missing'],['missing exit'.padEnd(601),null],
  ['請問怎麼刪掉手機裡重複的照片？',null],['A ticket to a concert was charged twice',null],
  ['Is my backup internet connection too slow?',null],['想查下週火車票的手續費',null],
  ['成交回報只剩買進那筆，賣出紀錄去哪了？','missing'],
  ['成交回報有買進，可是賣出在哪？','missing'],
  ['Where did my exit history go? The purchase is still there.','missing'],
  ['只有進場紀錄，能用現在的報價補上出場嗎？','missing'],
  ['Entered on Monday and lost track of the position. Can the latest quote plug that gap?','missing'],
  ['The order was canceled with zero shares filled. Can the last bid count as a sale?','quote'],
  ['No shares were sold. Can I use the bid?','quote'],
  ['The portfolio still holds the lot. No shares actually sold.','quote'],
  ['庫存還有100股，今天成交股數為0，可用收盤價嗎？','quote'],
  ['持有股票，只看了賣出估價，沒有按確認。','quote'],
  ['I own zero shares. Is my test quote an exit?','probe'],
  ['No shares in my portfolio, just checking my sell price.','probe'],
  ['沒庫存，想試試看要賣多少。','probe'],
  ['買的時候空手，後來買了60股，只賣了15股。','match'],
  ['I originally owned no shares but then bought 35 and sold 8.','match'],
  ['I bought 23 shares and sold 7. Can I call that a full exit?','match'],
  ['買進 006999，賣出 008888，算一筆嗎？','match'],
  ['Bought WXYZ and sold QWER. Are we flat?','match'],
  ['買的是甲，賣的是乙，能抵銷嗎？','match'],
  ['買入甲股，賣出乙股，剛好股數一樣。','match'],
  ['Not a partial fill. Both orders filled, but the sell commission is missing.','fees'],
  ['只有賣出那筆費用沒寫，怎麼辦？','fees'],
  ['不是重複，只有手續費那欄還沒列。','fees'],
  ['Fees are known. Bought 3 at 99 and sold 3 at 93. Net loss?','paper'],
  ['I bought 100 shares at 50 and sold all 100 at 52. Fee was zero. Net profit?','paper'],
  ['模擬買進 20 股，賣出20股，手續費0元。這樣淨賺多少？','paper'],
  ['I did not use a screenshot. I imported one trade twice.','duplicate'],
  ['這張成交單編號出現兩次，金額不一。','duplicate'],
  ['He swears the sale went through. Is his word enough?','screen'],
  ['The retrieval receipt proves a search. Does it prove a payout?','review'],
  ['主站還沒回，備用來源就開始查價，是不是太早？','sequence'],
  ['The second provider quoted before the first one timed out. Is this OK?','sequence'],
  ['There is no exit and the buy commission is missing.',['fees','missing']],
  ['沒有出場紀錄，另外買進手續費也沒填。',['missing','fees']],
  ['The sell order never filled and the commission field is blank.',['fees','quote']],
  ['這張成交單重複兩次，手續費也缺了。',['fees','duplicate']],
  ['The trade ID appears twice. Can the search receipt prove cash was paid?',['duplicate','review']],
  ['群組貼的獲利截圖能採信嗎？另外，買進後資料斷了。',['screen','missing']]
];
for(const [input,target] of tests) check(input,target);
if(mismatches.length) console.error(mismatches);
assert.equal(mismatches.length,0);
console.log('PASS',count,'development prompts,',tests.length,'additional checks and 10 canonical queries.');
