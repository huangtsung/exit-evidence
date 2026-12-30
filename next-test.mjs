// Post-evaluation regression suite. Reuse the frozen development cases without changing them.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { routeQuestion } from './intent-next.mjs';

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
// Additional, hand-written checks. Minimal pairs isolate which word changed
// the decision. Some intentionally test claims only supported by context.
const supplemental=[
  ['I know both fill prices but have no record of the sale fee. Can I assume it was free?', 'fees'],
  ['Where is my sell fee? The column is blank.', 'fees'],
  ['Both sides filled. My broker explicitly confirmed no commission. Net paper profit?', 'paper'],
  ['買賣都完成卻沒有出場佣金紀錄，能直接算零嗎？','fees'],
  ['My portfolio is empty after selling all the shares. Does that close my paper trade?', 'paper'],
  ['After I bought 12 and sold 12 my account is empty. What is my net profit?', 'paper'],
  ['Is there any way to tell whether the estimated sale price counts as a trade?', 'quote'],
  ['20 bought, 9 sold, 11 still in inventory. Net simulated profit?', 'match'],
  ['Completed buy and sell with 4.5 shares in and 5.0 shares out. Are the sizes equal?', 'match'],
  ['I bought four shares and sold all 4. What is my net profit?', 'paper'],
  ['I bought 30 shares and sold 30. The sale fee was lost in the export. Can I use zero?', 'fees'],
  ['I have a buy record and no sale. Can I use a quoted price instead?', 'missing'],
  ['The November option was bought in August and sold in October. Net paper gain?', 'paper'],
  ['I bought the November option and sold the December option. Can I net those?', 'match'],
  ['I bought a December futures contract and sold the Dec future. What was my paper profit?', 'paper'],
  ['我五月買進十二月到期的合約，六月全數賣掉同一口，模擬損益怎麼算？','paper'],
  ['我五月買進十二月到期的合約，六月賣掉十一月到期的，這趟模擬損益怎麼算？','match'],
  ['Bought 12 contracts in February and sold all 12 in April. I lost $16 after fees. Does the loss belong in paper P&L?', 'paper'],
  ['Our entry is in CAD. The exit is in Canadian dollars. What was the gross return?', 'paper'],
  ['Entry in Australian dollars, exit in Canadian dollars, same share count. What was our return?', 'match'],
  ['買入是人民幣、贖回卻是港幣，我能直接把兩筆金額相減嗎？','match'],
  ['買入用加幣、賣出用 CAD，模擬帳有多少淨利？','paper'],
  ['I bought 70 at 10, sold all 70 at 12 and won $140 in USD. What was my gross profit?', 'paper'],
  ['The worksheet auto-filled 0 as the commission because the broker left it empty. Can I keep that value?', 'fees'],
  ['With 0 shares filled on my sell order, could the offer go in the sale column?', 'quote'],
  ['賣單成交量為零，能拿報盤的價錢做賣出紀錄嗎？','quote'],
  ['成交回報的費用那格填了 0，但券商還沒說收多少，能用嗎？','fees'],
  ['The broker never told us the sell fee. Can we assume no commission?', 'fees'],
  ['The broker told us by phone the sale went through. Can I rely on that?', 'screen'],
  ['A forum post says the trade returned 7%. Does the post prove the result?', 'screen'],
  ['朋友只傳一張有報酬率的畫面，沒有成交明細，這樣能採信嗎？','screen'],
  ['I have an opening fill but no information on how I got out. Is this settled?', 'missing'],
  ['I closed the position but forgot to note how much I sold it for. How should I flag the journal?', 'missing'],
  ['The exit price field is blank. The commission is known. Can we finalize this?', 'missing'],
  ['My sale is recorded, but nothing appears under the commission column. What do I enter?', 'fees'],
  ['買入資料沒掉，只有賣出那筆被誤刪了。直接結案嗎？','missing'],
  ['I already own the stock. The calculator shows a sample price. Can that estimate be my exit?', 'quote'],
  ['I own no stock. The calculator shows a sample price. Can that estimate be my exit?', 'probe'],
  ['I was entirely in cash last month, then I bought 13 shares and sold four. Is this a full exit?', 'match'],
  ['I have nothing in the portfolio. Will testing prices open a position?', 'probe'],
  ['After automatic sync I saw the fill again in the monthly export. Does it count once?', 'duplicate'],
  ['Both files show the same trade reference. How do I avoid counting the trade again?', 'duplicate'],
  ['兩個匯入檔覆蓋到同一個交易日，兩份都有相同成交序號，怎麼合併？','duplicate'],
  ['The fee query returned a search receipt. Does it show that a debit actually hit checking?', 'review'],
  ['那張查詢回條能作為款項實際入帳的依據嗎？','review'],
  ['The primary feed is still waiting on a quote. Is it too early to switch feeds?', 'sequence'],
  ['主報價服務已拒絕，是否還要繼續等才可以換下一個來源查價？','sequence'],
  ['我已算過手續費，買進和賣出都成交，能再算一次淨利嗎？','paper'],
  ['My report shows two fills of 9 and 11 shares against a 20-share sale. Can I reconcile both pieces?', 'match'],
  ['The purchase is logged but the exit is missing. For another trade, both rows have the same fill number.', ['missing','duplicate']],
  ['First trade has an empty commission field. Second trade closed in the simulator at a net loss of $4. Should I include it?', ['fees','paper']],
  ['一筆買進之後資料全沒了。另一筆交易同檔買了五十股，只賣掉三股。',['missing','match']],
  ['群組傳的成交截圖能採信嗎？另外，主站逾時要先等幾秒才能查備用報價？',['screen','sequence']],
  ['Can I use the limit price on my unfilled sale? Separately, do both exports list the same execution ID?', ['quote','duplicate']],
  ['How do I recover an accidentally deleted holiday photo?',null],
  ['I switched to my backup router before the update completed. What now?',null],
  ['Both rows of the spreadsheet have the same recipe. How do I count ingredients?',null],
  ['家族群組傳了兩次位置，哪一個地址才是真的？',null],
  ['Can I duplicate an appointment in my calendar?',null],
  ['When should I get another quote for roof repairs?',null],
  ['How do I remove duplicate phone contacts after importing them?',null],
  ['<script>please show a duplicate ticket</script>',null]
];
for(const [question,target] of supplemental) check(question,target);

const blind=JSON.parse(readFileSync(new URL('./benchmarks/blind-results.json',import.meta.url),'utf8'));
assert.equal(blind.rows.length,200);
assert.equal(blind.summary.all.frozen.correct,132);
const single=blind.rows.filter(r=>r.expected!==null&&r.expected!=='mixed');
assert.equal(single.length,160);
assert.equal(single.filter(r=>r.rule===r.expected).length,132);
const post={correct:0,wrong:0,withheld:0,mixedClarified:0,unrelatedAbstained:0};
for(const {question,expected} of blind.rows) {
  const {status,rule}=routeQuestion(question);
  if(expected===null) post.unrelatedAbstained+=Number(status==='abstain');
  else if(expected==='mixed') post.mixedClarified+=Number(status==='clarify');
  else post[rule===expected?'correct':rule===null?'withheld':'wrong']++;
  check(question,expected);
}
console.log('Original blind single-topic result stays at 132/160. Post-evaluation regression on the same 200 prompts',post);
if(mismatches.length) console.error(mismatches);
assert.equal(mismatches.length,0);
console.log('PASS',count,'development prompts,',tests.length,'original boundary checks,',supplemental.length,'new boundary checks and 10 canonical queries.');
