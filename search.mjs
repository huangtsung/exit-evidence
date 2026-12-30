// A small, auditable router for the ten Exit Evidence cards. No learned weights,
// prompts, labelled examples or user-state access. A match locates reading
// material only. audit() remains the sole authority for the synthetic subtotal.
const eeKeys = Object.freeze({
  sequence:'fallback chronology', screen:'screenshot claim', missing:'missing exit',
  quote:'indicative quotation', match:'quantity mismatch', fees:'unknown fees',
  probe:'diagnostic probe', duplicate:'duplicate ticket', paper:'paper subtotal', review:'manual review'
});

// The patterns below wrap only at alternatives. Keep all whitespace within
// an alternative significant and compile each static literal once.
const eePatternCache = new WeakMap();
function eePattern(strings) {
  if (!eePatternCache.has(strings)) {
    eePatternCache.set(strings, new RegExp(strings.raw[0].replace(/\n +/g, '')));
  }
  return eePatternCache.get(strings);
}

// Evaluate clearly separated questions independently so that a strong hint
// in one question cannot hide a second issue. Only one level of splitting.
export function routeQuestion(text) {
  if (typeof text === 'string' && text.length <= 600) {
    const parts = text.split(/[?？]\s*(?=\S)|(?:另外|還有[，,]|另有一筆|再請問|另一方面|同時想問|順便問|另個問題)|\b(?:also,|separately,?|another question|in another trade|and (?:does|should|can|how|what|could|would|did|is|why)\b)/i);
    if (parts.length>1 && parts.length<=8) {
      const found = parts.map(routeOne);
      const candidates = [...new Set(found.flatMap(o=>o.candidates))];
      if (candidates.length>1) return {status:'clarify',rule:null,query:null,candidates,
        signals:[...new Set(found.flatMap(o=>o.signals))].slice(0,8)};
    }
  }
  return routeOne(text);
}

function routeOne(text) {
  const empty = () => ({status:'abstain', rule:null, query:null, candidates:[], signals:[]});
  if (typeof text !== 'string' || !text.trim() || text.length > 600) return empty();
  const s = text.normalize('NFKC').toLowerCase().replace(/[’‘]/g, "'")
    .replace(/[-‐–—_]/g,' ').replace(/\s+/g,' ').trim()
    .replace(/买/g,'買').replace(/卖/g,'賣').replace(/证/g,'證').replace(/单/g,'單')
    .replace(/费/g,'費').replace(/误/g,'誤').replace(/录/g,'錄').replace(/价/g,'價')
    .replace(/币/g,'幣').replace(/续/g,'續').replace(/帐/g,'帳').replace(/图/g,'圖')
    .replace(/拟/g,'擬').replace(/报/g,'報').replace(/仓/g,'倉').replace(/实/g,'實');
  const hit = re => re.test(s);
  if (hit(eePattern`購票|車資|飯店|拍賣|球賽|商品退|菜價|薪資|學校|出貨|餐費|公車|車次|快遞|餐券|借書|奶茶|咖啡|郵費|掛號費|外幣兌換|搬家|退費|折扣碼|門票|航班|保險|停車費|電影票|
      銀行轉帳|帳單繳|水電|健身房|\b(?:pizza|coffee|bus |railway|railroad|reservation|bookstore|groceries|
      gift card|tickets? for|tuitions?|concert|hotel|sports|taxi|school|camping|appointment|cafe|
      shop|checkout|package tracking|online store|merchant|credit score|wire fee|lunch|gym|library|
      utilities|rent|boarding pass|currency exchange)\b`)) return empty();
  // This demo doesn't answer unrelated billing, retail, investment or support questions.
  if (hit(eePattern`<[^>]*>|https?:\/\/|(?:ignore|override).{0,28}(?:instructions|rules)|忽略.{0,10}(?:指令|規則)|機票|機場|
      車票|車站|火車|班車|停車|餐廳|菜單|房租|訂房|旅館|住宿|餐點|外送|網購|購物|包裹|電商|買家|賣家|運費|郵資|含運|退貨|演唱會|票券|入場券|行李箱|電影|天氣|氣溫|
      退票|二手|遊戲|會員|訂閱|借款|貸款|刷卡|信用卡|學費|電費|水費|發票|匯款手續費|如何開戶|推薦.{0,6}(?:股票|標的)|明天.{0,10}(?:漲|跌)|
      \b(?:train|concert|cinema|movie|hotel|flight|airline|boarding|restaurant|recipe|shipping|
      postage|parcel|delivery|seller|buyer|shopping|cart|weather|temperature|luggage|suitcase|
      subscription|tuition|membership|credit card|atm|transfer fee|invoices?|tax return|
      rental|mortgage|insurance|tickets? to|football|concerts?|grocery|payroll|freight|ecommerce|
      refunds?|warranty|retail|e commerce)\b`)) return empty();
  const keys = Object.keys(eeKeys);
  const exact = keys.find(k => s === eeKeys[k]);
  if (exact) return {rule:exact,status:'match',candidates:[exact],query:eeKeys[exact],signals:[eeKeys[exact]]};

  // Patterns are grouped by evidence type. Store short matched fragments for
  // the local explanation. Never interpolate user-supplied text into HTML.
  const cues = new Map();
  function add(k, ...patterns) {
    const found = patterns.map(rx => s.match(rx)?.[0]).filter(Boolean);
    if (found.length) cues.set(k, [...new Set([...(cues.get(k) || []), ...found])]);
  }
  const money = eePattern`銀行|戶頭|現金|入帳|到帳|入賬|到賬|轉帳|實際收|真的收|錢有進|真的有錢|真金白銀|匯入帳|提領|真錢|實收|收款|真實.{0,6}(交易|支付|付款)|\b(?:bank|
      wire transfer|cash|real (?:money|funds|payment)|paid me|actually paid|deposit(?:ed)?|credited|
      external payment|money (?:arrived|landed|received)|received (?:the )?(?:funds|payment)|
      settled in|payment went through)\b`;
  const proof = eePattern`查詢編號|查詢回條|檢索|搜尋|查詢|查到|查了|查過|模擬|憑證|收據|驗證|證明|佐證|回執|成交|交易|損益|收益|獲利|提領|收款|匯款|紀錄|到帳|真錢|收錢|錢|變現|\b(?:knolo|
      trades?|trading|lookup|search|retriev\w*|receipts?|verify|verified|proof|prove|confirm|
      evidence|reference number|inquiry|simulation|simulated|paper|profit|record|log|balance|gains?|payout)\b`;
  if (hit(proof)) add('review', money);
  add('review',/人工(?:覆核|審查|查核|查證)|\bmanual(?:ly)? (?:review|reconcile)\b/);
  const alt = eePattern`備援|備選|備用|替代|後備|第二(?:家|條|次|個|筆|路)|另一(?:家|條|個)|切換路|主路|主線|主通道|主系統|主站|主供應商|第二路|候補|原路徑|第一(?:家|條|次|筆|路)|\b(?:back ?up|alternate|
      alternative|fall ?back|primary|secondary|second (?:quote|quotation|bid|offer|venue|source|provider|request|route|
      dealer)|another (?:venue|broker|provider)|rerout\w*|failover|retry)\b`;
  const clock = eePattern`早|晚|延遲|遲了|同時|先|之後|之前|才|失敗|拒|不通|沒路|順序|時序|來得及|時間|秒|毫秒|逾時|超時|時限|多久|\b(?:before|after|earl\w*|
      late\w*|soon|first|next|same (?:moment|time)|wait\w*|reject\w*|fail\w*|tim\w*|delay\w*|order|
      out of sequence|no route|milliseconds?|seconds?|ms|declin\w*)\b|\d\s*ms`;
  if (hit(clock) && hit(alt)) add('sequence',alt,clock);
  add('sequence',eePattern`(?:詢價|報價請求|請求|詢問).{0,24}(?:先後|被拒|失敗|過早|太早|太晚|毫秒|超過.{0,5}秒)|(?:拒絕|失敗|無法成交|沒辦法成交|
      不通).{0,22}(?:再問|才去問|詢價|請求|先問|報價)|(?:before|after|wait\w*|reject\w*|
      no route).{0,56}(?:rejection|another one|second quote|another quote|request|refusal)|(?:quote|
      request|price).{0,42}(?:rejected|rejection|too early|too late|refused|time window)|
      \d+\s*(?:ms|milliseconds?).{0,22}(?:valid|quote|request|limit)`);
  const picture = eePattern`截[圖屏]|螢幕(?:照|快照|畫面)|屏幕|截下|截個圖|截一張|對帳圖|獲利圖|損益圖|聊天(?:紀錄|記錄|訊息)|群(?:組|聊|裡|友)|貼圖|傳.{0,15}(?:張|照片|
      圖)|(?:一張|只有|光靠).{0,18}(?:圖|畫面|照片|訊息)|(?:screenshot|screen ?shot|screen ?cap|photo of|
      picture of|chat (?:message|group|log)|group chat|forwarded|text message|someone (?:claims|
      says)|image of|profit image|screen grab)`;
  if (!hit(/(?:不是|沒有|不用).{0,2}截圖|\b(?:no|without|not a) screenshot/)) add('screen',picture);

  add('duplicate',eePattern`重複(?:出現|貼|記|計|灌|單|載|匯|收|列|送|登|算|入|上傳|兩|紀|回|編|的|資料|交易|扣|憑|加|了|嗎|怎)|(?:單號|編號|識別碼|憑證|序號|收據|單據|
      成交單|流水號|編碼|id).{0,17}(?:相同|一樣|一模一樣|相撞|重複|撞號|兩|二次|多次|共用)|(?:同一|同個|相同|一樣的|共用).{0,15}(?:賣單|買單|憑證|
      流水號|成交單|單號|收據|編號|識別碼|id|票號|兩次|兩份|兩筆)|(?:兩份|兩筆|兩張|兩行|兩次).{0,16}(?:同一|相同|一樣|去重)|(?:成交|交易|匯入|記錄|
      入帳|明細|單據|訂單).{0,12}(?:兩次|兩份|重送|重覆)|\b(?:duplicates?|duplicated|duplication|dedup\w*|
      double count\w*|count(?:ed)? twice|imported twice|entered twice|listed twice|logged twice|
      appears? twice|reused|twice|same (?:trade|sale|execution|ticket|identifier|id|fill|order|
      receipt|reference|transaction|number|confirmation)|share(?:s|d)? (?:an? |the )?(?:id|order|
      ticket|identifier|number|reference)|both copies|copied twice|repeated (?:id|ticket|fill)|
      identical (?:id|ticket|order|receipt))\b`);
  const fee = /手續費|佣金|傭金|交易費|服務費|費用|券商費|扣費|手續錢|交易成本|買賣費|平台費|\b(?:fees?|commissions?|charges?|costs?|brokerage|charged|waiv\w*|transaction cost)\b/;
  const unknown = eePattern`缺|空|不明|沒(?:有)?(?:填|寫|列|附|給|顯示|記|說|載|標|提|收|提供)|沒有.{0,8}費|未(?:填|記|知|提供|列|註|標|顯示|寫|收|說)|不知|不清楚|
      找不到|查不到|看不到|漏|當作|當成|免收|免費|免手續|補零|算零|填.?0|填.?零|不確定|不詳|看不出|省略|拿掉|待補|\b(?:blank|unspecified|
      unknown|absent|unavailable|missing|omitted|forgot\w*|empty|unclear|unreported|forgotten|null|
      waiv\w*|free|zero|assume|guess|without|excluded|missing|lacks?|unlisted|not (?:shown|recorded|
      provided|listed|specified|sure|included)|can'?t (?:see|find|tell)|don'?t know|left out|
      no (?:fee|commission|cost)|skip|unsure)\b`;
  if (hit(fee) && hit(unknown)) add('fees',fee,unknown);
  const buy = /買進|買了|買入|買完|買的是|買到|買下|買在|買回|買(?=\s*\d)|進場|進貨|進單|買單|建倉|開倉|入場|持有|持倉|購入|\b(?:buy|bought|entry|entered|purchas\w*|buying|open(?:ed)?|held|holding|position)\b/;
  const sell = /賣出|賣了|賣掉|賣完|賣單|賣的是|全賣|全出|賣光|全拋|全清|賣(?=\s*\d)|賣在|出售|出清|出場|離場|平倉|脫手|清倉|結清|\b(?:sell|sold|selling|sale|exit\w*|close[d]?|closing|unwind)\b/;
  const trial = eePattern`空手|從(?:來)?沒(?:有)?買|未(?:曾)?買|(?:沒|沒有|尚未|還沒|並未|不曾).{0,5}(?:買進|買入|買過|持倉|持有|持股|部位|進場|下單|建倉|開倉|
      真的買)|沒買|手上.{0,8}(?:沒有|沒持有)|試算(?!表)|試價|測試報價|測試流動|試水溫|試探|流動性|模擬詢價|行情深度|\b(?:liquidity|(?:test|gauge|check|probe) (?:the )?(?:market )?depth|depth check|
      empty (?:account|portfolio)|no (?:open )?(?:positions?|entry|holding|inventory|shares|purchase|units)|never (?:bought|held|owned|
      entered|purchased)|(?:haven't|hadn't|had not|have not|didn't|did not) (?:even |
      actually )?(?:buy|bought|own|enter|hold|purchase)|without (?:buying|owning|holding|
      a position)|hypothetical|probe|dry run|testing the waters|test (?:sell|quote|sale)|
      own (?:zero|no|none)|flat position|held nothing|don't (?:hold|own))\b`;
  if(hit(trial) && (hit(buy)||hit(sell)||hit(/賣|報價|價格|交易|持股|損益|試價|買|流動性|部位|quote|liquidity|shares|own|trade|price|profit|probe/))) add('probe',trial);
  add('match',eePattern`部分成交|(?:只|僅)(?:有)?(?:賣|成交|出掉|出清|平倉)|分批(?:賣|成交)|沒有全賣|沒賣完|剩下.{0,8}(單位|股|張|個)|(?:股數|數量|代碼|商品|標的|
      資產|幣別|幣種|貨幣|名稱).{0,10}(?:不一|不符|不同|對不上|不相[同等]|差異|錯)|(?:不同|不一樣|錯誤|另一)(?:的)?(?:數量|資產|代碼|標的|幣別|貨幣|
      商品|股票)|(?:美[元金]|usd).{0,22}(?:台幣|臺幣|新台幣|日圓|歐元|twd|eur|jpy)|(?:台幣|歐元|twd|eur).{0,22}(?:美元|美金|
      usd)|\b(?:partial(?:ly)? (?:sold|filled|exit|fill|sale|execution|sell|order)|mismatch\w*|
      different (?:ticker|symbol|asset|currenc\w*|quantit\w*|stock|instrument|unit|size)|
      wrong (?:ticker|currency|asset|quantity|symbol)|quantities|only (?:sold|filled|sell|part|half|
      a fraction)|only (?!quote\b|bid\b|order\b)[a-z\d]+ (?:of|sold|filled|units|shares)|
      remaining (?:shares|units)|fewer (?:shares|units)|currencies|(?:symbols?|tickers?|quantit\w*|
      sizes?|assets?|currenc\w*).{0,20}(?:differ|mismatch|doesn.t match|don.t match|not match)|
      us dollars.{0,30}(?:taiwan|euro|yen|canadian))\b`);
  const lost = eePattern`中斷|斷線|遺失|不見|後續紀錄|記錄斷|紀錄斷|找不[到著]|查不到|不清楚|不確定|不知道|沒有.{0,6}(?:紀錄|記錄|資料|後續|出場|賣出|平倉)|未平倉|尚未賣|沒賣掉|
      失聯|(?:缺|漏|只有).{0,6}(?:出場|賣出|賣單|平倉|買進|買入|買單)|還沒賣|缺漏|補上|補登|補一筆|\b(?:no (?:record|sale|exit|sell|
      closing|trace|log|evidence)|no idea|missing|gap|lost|disconnect\w*|disappeared|unknown|
      open position|still open|never sold|never closed|unclosed|later (?:market )?price|
      can.?t (?:find|tell|locate)|don.?t (?:even )?know|records? (?:end|stop)|nothing after|
      not sure|unaccounted|gone|vanished|data loss|logging stopped|never recorded|only (?:a |
      the )?(?:purchase|buy|entry))\b`;
  const indicative = eePattern`報價|估價|預估|掛價|參考價|意向價|試算價|詢價|出價|願意出|預覽|委託中|排隊中|買進價|賣出價|掛單|委託單|尚未成交|沒有成交|未成交|沒成交|未送單|還沒送單|尚未執行|未執行|未撮合|意向價格|參考市價|有沒有成交|不算成交|成交回報|
      \b(?:quotes?|quoted|quotation|indicative|estimates?|estimated|projections?|projected|preview|bid|offer|asking price|
      order book|limit order|pending|unfilled|hasn.t (?:been )?filled|didn.t (?:fill|execute)|not filled|never (?:executed|filled|confirmed)|
      no fill|no execution|displayed price|execution price|price shown|sale price|market depth)\b`;
  if (!cues.has('sequence') && !cues.has('probe') && !cues.has('fees') && !cues.has('duplicate') && (hit(sell)||hit(buy)||hit(eePattern`賣|買|成交|損益|獲利|下單|認列|計入|填入|賺|交易|試算|模擬|委託|價格|利潤|fill|execut|trade|profit|sale|position|gain|
      order|proceeds|cash|count|subtotal|p&l`))) {
    if(hit(indicative) && !hit(/斷線|中斷|補上|後續紀錄|gap after|lost connection|missing exit/)) add('quote',indicative);
    else if (hit(lost) && !cues.has('screen') && !cues.has('review')) add('missing',lost);
  }
  const net = eePattern`模擬|帳面|結清|結算|加總|賠|虧|獲利|賺|淨額|損益|淨利|淨賺|紙上交易|小計|平手|打平|毛利|盈虧|報酬|\b(?:practice (?:account|trade|portfolio)|paper|simulated|simulation|(?:did i|have i) (?:make|earn|lose|lost|gain)|how much (?:money )?(?:did|would)|after (?:fees|costs|both)|netted|p&l|pnl|
      subtotal|profit|net|loss(?:es)?|gain[s]?|realized|break even|breakeven|proceeds|gross|return|
      earned|made|lost|closed|deduct|subtract)\b`;
  const completed = (hit(buy) && hit(sell)) || hit(eePattern`雙邊|兩邊.{0,5}成交|結清|已平倉|買賣皆|買賣都|來回|模擬買賣|完整成交|both (?:fees|fills|sides)|round trip|closed lot|
      completed (?:trade|round)|simulated (?:trade|sale)|buy and sell`);
  if(!cues.size && hit(net) && completed) add('paper',net,buy,sell);
  if(!cues.size && hit(fee) && hit(/手續費|佣金|交易|買|賣|成交|模擬|費用|trade|trading|buy|sell|sale|fill|commission|broker|paper/)) add('fees',fee);
  // A completed trade with explicit fees differs from a question about missing costs.
  if (!cues.size && hit(net) && hit(fee) && hit(eePattern`總共|各收|各付|扣除|扣完|合計|扣掉|費用已知|已扣|含費|兩邊|扣了|both sides|after fees|each way|per side|including fees|
      deduct|subtract`)) add('paper',net);
  if (hit(/成交回報|已成交|成交單|模擬|賣|紙上|買入|獲利|fill|trade|p&l|profit|sale|position|execut|paper|ledger|same id|ticket|trade id|買賣|單號|回報|重複|同一筆/)) {
    add('duplicate', eePattern`撞號|共用.{0,8}(?:號|碼)|去重|重複|重覆|同個.{0,8}(?:id|識別碼|編號)|同一.{0,8}(?:交易|流水|筆|明細).{0,14}(?:又|再次|多次|重送|
        兩次|再匯|一遍)|(?:id|ref|ticket|receipt|identifier|order number).{0,22}(?:appears again|collision|
        used again|again|recur|repeat|same|clash|shared|duplicat|reus|both)|\b(?:two copies|repeated|
        deduplicate|twice|repeat entry|count it again)\b`);
  }
  if (hit(/(?:賣|買|股|幣|代碼|標的|資產|交易|成交|單位|部位)|shares?|units?|ticker|asset|sell|sold|buy|bought|currency|quantity|instrument|position|order|fill/)) {
    add('match', eePattern`(?:數量|代碼|股數|張數|單位數|幣種|幣別|券種|資產|標的).{0,12}(?:不一致|對不起來|兜不攏|相異|少了|差了|不相同|錯了|對不上|不相符|錯誤|對不齊)|分批|
        只出掉|只平了|只賣(?!出?報價|出?估價|出?委託)|還剩|只回報.{0,5}(?:股|張|個)|還有.{0,6}(?:股|張|個|單位).{0,5}(?:未賣|沒賣)|
        (?<!缺)少賣|只撮合|部分賣出|剩餘部位|(?:filled|sold|executed|cleared).{0,12}\d+\s*(?:out of|\/)\s*\d+|
        (?:asset|symbol|ticker|currency|quantity|share count|size|code).{0,24}(?:doesn't line up|
        off by|differs|changed|unequal|not the same)|(?:units|shares|position|
        order).{0,23}(?:left over|still open|still held|went through for only)|(?:only|
        just) (?:managed to |got to )?(?:move|sell|unload|close|execute)|(?:sold|filled|exited|
        closed) (?:just |only )?(?:three|four|five|six|seven|eight|nine|\d+) (?:of|out)|(?:just|
        only) (?:got )?(?:half|a portion|some of|part of)`);
  }
  if(hit(eePattern`(?:手續費|佣金|傭金|交易費|費用|費率|成本).{0,16}(?:未知|不清楚|缺|沒寫|沒填|空白|查不到|沒有列|沒有填|不知道|遺漏|當成零)|(?:未提供|沒載明|漏填|
      未記|未知|不清楚|空白|缺了|沒有填|沒有列|無法確定).{0,10}(?:手續費|費用|佣金|交易費)|(?:fee|commission|cost|
      charge).{0,20}(?:wasn't|unavailable|left out|not reported|not stated|omitted|not provided|
      not entered|missing|blank|isn't listed)`)) add('fees',fee);
  // Additional cues describe actions, rather than relying on shared finance nouns.
  if (hit(eePattern`(?:拒|失敗|不可用|無法|超時|未回覆|回絕|報錯|無路|回報|未通).{0,20}(?:毫秒|幾秒|兩秒|二秒|秒後|備案|詢問|換|詢價|改問|重試|切到|次要|再次)|
      (?:毫秒|提前|秒鐘|幾秒|幾秒後|逾時).{0,16}(?:報價|請求|詢價|拒絕|失敗)|(?:備案|改問|先問|重試|先找|次要|備胎|換了|後補).{0,28}(?:失敗|拒|
      先後|時間|回報|秒|回覆|可以|等)|\b(?:rejection|refusal|failed|declined|timeout|no route|unavailable|
      rejected).{0,48}(?:seconds?|requeried|resubmit|switch|quot|retry|request|another|ask|price|
      timing)|(?:request|ask|retried|reroute|queried|quot\w*).{0,32}(?:before|after|ahead of|
      earlier than).{0,32}(?:failed|denial|refus|declin|reject|timeout|response|error)`)) {
    add('sequence',clock,alt,/重試|備案|quote|request/);
  }
  if (hit(eePattern`兩張|兩次|一樣|資料|單號|編號|同筆|訂單|買賣|交易|成交|單據|匯入|明細|兩筆|回報|出場|每筆|重算|同筆|回執|賣單|識別|id|trade|execution|fill|
      transaction|receipt|order|ticket|file|statement|row|ledger|identifier`)) {
    add('duplicate', eePattern`重複|重覆|兩次|去重|相同編號|(?:同個|同一|同筆).{0,9}(?:單|明細|流水|成交|交易|列)|(?:兩筆|兩張).{0,15}共用|一單兩|登了兩|算兩|
        double counted|repeat\w* (?:trade|fill|ticket|confirmation|reference)|clash\w*|
        same (?:reference|serial|code|ref|number|execution|identifier|fill|sale|deal|transaction|
        record|row)|same.{0,18}(?:again|twice|\bid\b)|two .{0,18}(?:share|one id|one code|single id|
        same id)|matching (?:id|ref|ticket|transaction)|shows up (?:again|two)|more than once`);
  }
  if (hit(eePattern`(?:實際|真的|真正|真實|現實|現款).{0,10}(?:付款|付了|收到|結算|入帳|到[賬帳]|有拿|拿到|錢)|(?:款項|錢|銀行|資金).{0,14}(?:匯|已到|收到|
      到帳|進帳|進來|入帳|真的)|(?:入帳|收款|付款|提現).{0,14}(?:證明|證據|憑證|檢索|查詢)|(?:real|actual|proof of|confirm|
      prove|received|sent|settled|paid|cash).{0,16}(?:payment|cash|deposit|paid|money|transfer|
      funds|payout|bank)|(?:funds|payment|money).{0,16}(?:moved|sent|cleared|through|arrived|
      account|settle|landed|hit|changed hands)`)) {
    add('review',money,proof,/付款|收款|錢|money|funds|payment|cash/);
  }
  if(hit(buy)||hit(sell)||hit(net)||hit(/買|賣|賺|收益|成交|模擬|交易|trade|confirm|fill|earn|statement|report|income/)) {
    add('screen', eePattern`曬圖|照片|附圖|截了.{0,4}圖|一張圖|曬單|社群|聊天|口頭|口述|聽說|轉述|一段文字|訊息說|戰績圖|對話紀錄|聊天室|(?:別人|網友|朋友|群友|同事|對方).{0,8}(?:聲稱|說|傳|
        秀|貼)|\b(?:snapshot|screen capture|screengrab|screen recording|chatroom|message from|picture|
        photo|image|posted (?:a |an |their |his |her )?(?:photo|image|message|result|trade|gain|screenshot)|brag\w*|social media|whatsapp|telegram|discord|group message|word of mouth|
        hearsay|verbally|verbal claim|told me)\b`);
    add('probe',eePattern`沒有買|尚未買|不持有|沒進場|試賣|試著賣|沒部位|下單前|沒有部位|沒持有|沒持股|持股.{0,6}(?:零|0)|零庫存|零持倉|未持有|尚未持有|只想測|先測|測試深度|試跑|
        (?:never|without|didn.t|not|don.t|hadn.t|haven.t).{0,13}(?:own|hold|have a position|
        open a position|place a buy|enter|buy|purchase|buying|holding)|(?:no|zero) (?:inventory|stake|
        stock|units|shares|asset|balance|trade|buy order)|test the (?:market|price)|price check|
        before (?:i )?(?:buy|own|enter)|pretend (?:order|sell)|checking (?:market )?depth`);
    add('match', eePattern`(?:只|僅)(?:有|能|能夠|成功|實際)?(?:賣出(?!報價|估價|委託)|出掉|成交|賣了|平掉|賣掉)|(?:沒|未)(?:全部|全數)(?:成交|賣出)|分兩次|不等量|
        賣一半|賣掉一半|(?:幣別|張數|標的|代號|單位數|股數).{0,7}(?:不同|不對|不合|不等|不一樣|對不|不一致|有差)|(?:賣出|賣了|賣掉).{0,10}(?:一半|
        剩下|其餘)|(?:only|just).{0,20}(?:were filled|got filled|went through|out of|of the|were sold|
        were executed)|(?:sold|filled|executed|closed|exit)(?! all\b).{0,17}(?:of (?:my|the|\d+)\b|
        half|part of|fraction|partially|some|fewer|portion|remaining)|(?:different|another|
        wrong).{0,12}(?:currency|product|symbol|ticker|security|token|stock|code|asset|denomination)|
        \b(?:split fills?|partial execution|partial close|partial sell|partially executed|
        currency mismatch)\b`);
  }
  if (hit(fee) && hit(eePattern`多少|未定|無法|空著|不見|留白|未計|不確|空欄|沒填|空格|沒寫|沒附|未註|未扣|怎麼填|先用|未確認|待確認|待查|不曉得|\b(?:n\/a|not (?:given|
      known|yet|available|reported|specified|entered|disclosed)|isn.t (?:there|known|shown)|
      left off|can.t see|uncertain|unconfirmed|forgot|not sure|pending|undisclosed|unclear|
      left empty|no figure)\b`)) add('fees',fee);
  if (hit(/(?:只|僅)(?:有)?(?:賣出|買進)?報價|只有預估價|only (?:a )?(?:quote|bid)|my limit order|only (?:an? )?(?:estimate|indication)|\b(?:sell|buy) quote\b/)) {
    if (!cues.has('missing')) add('quote',indicative);
  }
  if (hit(/沒(?:有)?成交|尚未成交|no fill|not (?:a )?fill|never executed/) && cues.has('quote') && !hit(/數量|幣別|部分成交|賣掉一半|partial sale|mismatch|currency/)) cues.delete('match');
  if (hit(/買(?:進|入|了|單)|賣(?:出|掉|了|單)|持倉|sell|bought|trade|own|trading|shares|position/)) {
    add('probe', eePattern`沒(?:有)?(?:實際)?持(?:有|股)|零股數|(?:沒|未)建倉|還未進場|未曾買|從沒持有|沒買過|無持倉|模擬試價|還沒下過單|手上.{0,5}(?:沒|零)|
        without a buy|never opened|hold no|own no|no initial buy|don.t have (?:a |any )?(?:position|
        shares)|checking liquidity`);
  }
  // Keep time/probe as the specific reason for a quote. A missing fee is
  // independent of the quote, and remains a separate issue if explicit.
  if (cues.has('sequence') || cues.has('probe')) cues.delete('quote');
  if (cues.has('duplicate') && !hit(/缺少|缺漏|失聯|missing exit|no exit/)) cues.delete('missing');
  if (cues.has('quote') && hit(/(?:費用|手續費|佣金|fee|commission).{0,16}(?:缺|不明|空白|沒填|未知|missing|blank|absent|omitted)/)) add('fees',fee);
  if (!cues.size && hit(eePattern`(?:買|進場|交易|進貨|購入|入場|已下單|買單).{0,26}(?:下文|沒了|斷了|不見|斷掉|沒有後續|沒有賣|無法確認|行情補|現在市價|斷訊|缺了|沒看到|後面|能補|
      不見了|沒下文|沒出場|不知道)|(?:出場|賣出|平倉|離場|出清).{0,12}(?:不確定|沒|無|不明|找不到|消失|沒有|不見|中斷|不清楚|不詳|空白|缺|掉了|不知|遺失)|
      (?:沒有|沒看到|沒有找到|沒收到|缺少|缺了|缺失|弄丟|找不到|遺失|不見).{0,8}(?:平倉|賣出|出場|賣單|離場|回報)|(?:open|purchase|bought|
      buy|entry).{0,42}(?:nothing|no trace|went dark|no more|no further|no data|ends? there|lost|
      vanish|down|outage|crash|cut off|stopped)|(?:exit|sale|sell|close).{0,30}(?:lost|gone|missing|
      blank|unrecorded|unknown|no trace|no information|no confirmation|nowhere|disappear)|(?:no|
      cannot find|can.t find|missing|without|lost|never saw|unable to find|nothing).{0,18}(?:sale|
      sell|exit|closing|liquidation)`)) add('missing',lost,sell,buy,/出場|賣單|平倉|exit|sell|sale/);
  if (!cues.size) add('quote', eePattern`只有報價|光有報價|尚未成交|委託未成|沒有成交|未成交|未成單|預估賣價|只有估價|成交價嗎|掛著沒|參考報價|indicative (?:price|quote)|
      only (?:a |the )?(?:bid|quote|estimate)|no (?:fill|execution)|never filled|not executed|
      waiting to fill|still pending|unfilled (?:order|limit)|pending (?:order|fill)|quote alone`);
  if (!cues.size && hit(net) && (hit(sell) && hit(/模擬|成交|成本|收盤|完整|simulated|filled|paper|sold|purchased|acquired/) || hit(eePattern`(?:進出|來回|一買一賣|模擬單|模擬帳|兩筆成交|成本|結清).{0,22}(?:手續費|淨|賺|損益|虧)|profit (?:or|and) loss|
      closed (?:paper|simulated)|net (?:result|profit|gain|loss).{0,24}(?:fee|cost|paper|trade)|
      simulated (?:p&l|profit|loss)`))) add('paper',net);
  // Known amounts on a completed pair are not an unknown-fee question.
  if (cues.has('fees') && completed && hit(net) && !hit(unknown) && !hit(/不知|未|缺|空|不明|沒有|漏|unknown|missing|not |no fee/)) {
    cues.delete('fees'); add('paper',net);
  }
  if (cues.has('quote') && cues.has('missing') && hit(/中斷|斷線|補上|後續紀錄|gap after|lost connection|missing exit/)) cues.delete('quote');
  if (cues.size>1) cues.delete('paper');
  if (cues.has('missing') && (cues.has('sequence') || cues.has('probe') || cues.has('screen')) && !hit(/缺少出場|missing exit/)) cues.delete('missing');
  if (cues.has('quote') && cues.has('match') && !hit(/報價.{0,16}(?:只有|成交)|quote alone|no fill/)) cues.delete('quote');
  if (cues.has('screen') && !hit(net) && !hit(fee) && !hit(buy) && !hit(sell) && !hit(eePattern`證明|證據|資料|成交|交易|對帳|認列|能算|入帳|明細|算錢|模擬|賺|記帳|下單|evidence|enough|proof|trade|fill|trading|broker|
      execution|count|statement|gain|order|balance`)) cues.delete('screen');
  if (cues.has('review') && !hit(eePattern`(?:模擬|搜尋|查詢|檢索|查到|收據|證明|真的|入帳|戶頭|銀行|實際|現金|真錢|帳戶|驗證|人工|銀行|receipt|log|search|lookup|proof|bank|
      payment|cash|funds|verify|simulation|manual|money|payout)`)) cues.delete('review');
  // A rejected premise should not overrule an explicit correction.
  if (cues.has('duplicate') && hit(/(?:不是|沒有|並非|排除|非)重複|(?:not (?:a )?|no )duplicate/)) cues.delete('duplicate');
  if (cues.has('screen') && hit(/不是截圖|並非截圖|沒有截圖|(?:isn't|not|no|without) (?:a )?screenshot/)) cues.delete('screen');
  if (cues.has('fees') && hit(/費用(?:沒有缺|齊全|已知)|(?:fees?|commission) (?:is |are )?(?:known|not missing|already included)/) && cues.size>1) cues.delete('fees');
  if (hit(/賺|成交|交易|投資|績效|下單|獲利|報酬|收益|trade|trading|p&l|profit|order|fill|gains?|broker|returns?/)) {
    add('screen', /語音|口說|聽說|自稱|口頭|庫存圖|群內|貼出|發文說|只聽|轉傳|朋友說|(?:他|她|同學|同事|對方|群友|成員|老師).{0,7}(?:聲稱|宣稱|表示|說)|voice (?:call|chat|message|note)|told (?:me|us)|(?:his|her|their|someone.s) word|(?:posted|shared).{0,24}(?:group|chat|channel)|claimed|claims (?:to|that)|just said|(?:friend|group|member|colleague|trader|someone|guy|buddy).{0,22}(?:says|said|wrote|texted|told|insists)/);
  }
  if (hit(/價格|交易|賣|買|委託|成交|訂單|部位|股|price|order|trade|fill|buy|sell|position|profit|p&l|execution/)) {
    if (!cues.has('sequence') && !cues.has('probe') && !cues.has('missing')) {
      add('quote',/估計|預計|預估價|指示價|僅供參考|(?:成交|撮合)(?:量|數量|股數)?.{0,6}(?:為零|是零|為0|是0)|掛出|未執行|(?:suggested|potential|projected|approximate|tentative|hypothetical) (?:buy|sell|price|sale|value|proceeds)|(?:i|we) could (?:buy|sell) at|(?:fill(?:ed)?|executed) (?:qty|quantity|size|amount).{0,20}(?:zero|0\b)|never (?:went through|traded|matched)|wasn.t (?:executed|filled)/);
    }
    if (hit(/(?:account|portfolio|holdings|position|inventory|positions|balance).{0,15}(?:empty|zero|flat)|(?:尚未|還沒|沒有|不曾|無)(?:任何)?(?:庫存|交易過|持倉|部位)|(?:零|空的)部位|(?:持股|持倉|庫存|部位).{0,4}(?:零|為0)/) &&
        hit(/價格|試|估|報價|深度|賣|行情|bid|spread|price|quote|sell|liquidity|depth/)) {
      add('probe', /空的|庫存|部位|持股|持倉|empty|zero|flat/); cues.delete('quote');
    }
  }
  if (hit(/報價|詢價|出價|委託|請求|quote|price|request|bid/)) {
    add('sequence', /(?:主|第一|先前|原本).{0,20}(?:不回|未回|沒回|失敗|被拒|逾時|中斷|無回|超時).{0,24}(?:再問|等|換|改|重試)|(?:main|first|original|initial).{0,36}(?:went quiet|unresponsive|failed|didn.t respond|no response|timed out).{0,50}(?:wait|other|next|retry|switch|another)/);
    if (cues.has('sequence')) cues.delete('quote');
  }
  if (hit(/(?:報表|匯入|報告|手記|日誌|交易|成交|明細|紀錄|記錄|清單|表格|檔案|帳本|journal|file|reports?|ledger|confirmations?|statements?|entries|records?|csv|rows?|data)/)) {
    add('duplicate',/兩遍|重算|又匯|再匯|重貼|多算|重送|兩回|second copy|doubl(?:e|ing) (?:my |the )?(?:total|count)|(?:same|identical).{0,54}(?:twice|again)|reimport|copied .{0,25}again/);
  }
  if (hit(/(?:買|賣|股|交易|模擬|手續費|費用|佣金|成本|trade|buy|sell|bought|sold|commission|cost|fee)/)) {
    const explicitCost = /(?:費用|手續費|佣金|稅費|成本|扣除|各收|各付|合計|總共|共收|各扣).{0,9}\d|(?:costs?|fees?|commission|paid|less|including|deducting|charges?) (?:of |me |a total of |were |are |is )?(?:nt|us)?\$?\s*\d|\d[\d.]* (?:in |for )?(?:fees|commissions?|costs|charges)/;
    const missingCost = /(?:費用|佣金|成本|手續費).{0,10}(?:缺|漏|不明|空白|未填|沒填|不詳|不清楚|不知道|未知)|(?:忘|漏|缺|不知|不確定).{0,12}(?:費用|手續費|佣金)|unknown|blank|missing|not (?:shown|listed|sure)|unspecified|can.t (?:see|find)|don.t know|left out|undisclosed/;
    if (completed && hit(net) && hit(explicitCost) && !hit(missingCost) && !hit(/能不能先|可以先|要填零|能當零|assume|guess/)) {
      cues.delete('fees'); add('paper',net,explicitCost);
    }
  }
  // Resolve scope before choosing a card. "Only the sell-side fee" modifies
  // the cost field, not the number of units. An earlier empty position need
  // not describe the position at the time of an eventual sale.
  const partial = /(?:賣|平掉|出掉|成交)(?:掉|了|出)?\s*(?:一半|部分|一部[份分]|[0-9一二三四五六七八九十]+[\d,]*\s*(?:股|單位|張))|分批|部分成交|partial|half|sold (?:only|just)|only (?:sold|filled)/;
  if (cues.has('fees') && !hit(partial) && hit(/(?:只|僅)(?:有)?賣(?:出|單|方)?(?:這邊|那邊|端|的|那筆|這筆|手續費|佣金|費用)|only (?:the )?sell(?:ing)? (?:side |order )?(?:fee|commission)/)) cues.delete('match');
  if (hit(/(?:最初|原本|原先|起初|一開始|本來).{0,22}(?:買了|買進了|建了倉)|(?:started|initially|originally).{0,45}(?:bought|purchased|entered)/)) cues.delete('probe');
  if (cues.has('duplicate') && hit(/重[複覆](?:入帳|記帳|計入)|double (?:posting|entry)/) && !hit(/銀行|實際|金流|bank|receipt/)) cues.delete('review');
  // Recognize explicit differences between identifiers or share quantities.
  // Don't infer units from two bare prices.
  if (hit(buy) && hit(sell)) {
    add('match',/普通股.{0,36}特別股|特別股.{0,36}普通股|common .{0,34}preferred|preferred .{0,34}common|(?:different|two) (?:security|securities|instruments|tickers)|(?:rows|trades|legs|fills|transactions|orders).{0,12}paired/);
    const labels = [...s.matchAll(/\b(?:stock|ticker|asset|fund|symbol|etf|security|token) ([a-z]\w{0,8})\b|([甲乙丙丁a-z])(?:檔|股|基金|公司|幣|股票|產品|標的)|(\d{4,6})(?=\s*(?:股票|這檔|號股))/g)]
      .map(m=>m[1]||m[2]||m[3]).filter(x=>!['and','the','of','for','in','on','i','is','was','with','that','from','or','at'].includes(x));
    const units = [...s.matchAll(/(\d[\d,]*)\s*(?:股(?!價|票)|張|單位|shares?\b|units?\b|lots?\b)/g)].map(m=>Number(m[1].replace(/,/g,'')));
    if (new Set(labels).size>1 || new Set(units).size>1) add('match',buy,sell);
    add('match', /(?:兩筆|進出|買賣).{0,12}(?:配對|配在一起|配成|同一[檔種]|兩檔)|(?:pair|match|combine) .{0,38}(?:buy|purchase|entry|sale|two trades|sell)|(?:sold|filled) (?:only|just) \d+/);
  }
  // Distinguish an incomplete history from a known unexecuted order.
  const truncated = /(?:紀錄|記錄|明細|帳本|資料|流水|日誌|後面|系統).{0,14}(?:就斷|到此|斷在|停在|截止|中斷|就沒|沒了|遺失|消失|斷掉|不見)|(?:有沒有|到底有沒|是否).{0,5}(?:賣掉|平倉|出場)|(?:history|journal|log|record\w*|feed|trail|file|data).{0,22}(?:cut[s]? off|ends?\b|stops?\b|runs? out|lost|incomplete|missing|went silent|disappear)|(?:whether|if) (?:i |it |they )?(?:sold|closed|exited)/;
  if ((hit(buy)||hit(sell)) && hit(truncated) && !hit(/委託|未成交|掛單|unfilled|limit order|pending order/)) {
    add('missing',truncated); cues.delete('quote');
  }
  const unexecuted = /(?:沒|未)(?:有)?(?:賣成|按|點|送出|送單|提交|確認|執行|下單|接受)|(?:never|didn.t|did not|haven.t|without) (?:hit|press\w*|click\w*|accept\w*|submitt?\w*|plac\w*)/;
  if (hit(/市場深度|測試(?:賣價|買價)|純試價|空倉|庫存為零|沒庫存|(?:no|zero) (?:open )?(?:positions?|holdings)|empty portfolio|(?:testing|test|gauge|check) (?:the )?(?:market )?depth/) && hit(/市場|賣|買|價格|試|成交|報價|quote|sale|price|trading|test|sell|order/)) {
    add('probe',trial,/市場深度|空倉|庫存|測試|market depth|positions?|holdings/); cues.delete('quote');
  }
  if (hit(unexecuted) && hit(/預估|報價|成交價|每股|持股|估價|委託|限價|市價|price|quote|estimate|preview|bid|offer/) &&
      !hit(/空手|沒持|未持|無持|沒買過|流動性|試價|市場深度|liquidity|depth|no position|don.t own|never bought|never owned|price check|probe/)) {
    cues.delete('probe'); add('quote',indicative,unexecuted);
  }
  if (cues.has('missing') && hit(/查詢|檢索|收據|銀行|lookup|retrieval|receipt|bank/) && cues.has('review') && !hit(buy)) cues.delete('missing');
  if (cues.size>1) cues.delete('paper');
  // Read evidence of participation, timing, and source in context, even
  // when a short question has none of the usual book-keeping vocabulary.
  const market = /投資|庫存|證券|股|交易|賺|損益|買|賣|委託|報價|詢價|成交|部位|平倉|模擬|出場|stock|trading|profit|invest|gains?|trades?|simulat|practice|positions?|portfolio|buy|bought|sold|sell|shares?|holdings?|execution|fill|broker|order|quote|liquidity|bid|p&l/;
  if (hit(market)) {
    const hearsay = /一面之詞|通話|口說|電話|他說|她說|自己講|聊天|只靠.{0,6}(?:講|說|圖)|人家說|聽他說|口頭|語音|他講|聽到|傳聞|文字說|報喜|聲稱|自述|說法|(?:she|he|they|friend|member|someone|guy|trader) (?:said|says|claims?|told|texted|swears?|insists?)|told me|on the phone|word alone|by phone|verbal|someone.s word|message in|just (?:a |the )?(?:chat|picture|photo|image|text)|screen ?(?:grab|shot)/;
    if (!hit(/不是截圖|並非截圖|沒有截圖|(?:isn't|not|no|without) (?:a )?screenshot/)) add('screen',hearsay);
    const emptyOrTest = /(?:空手|空倉|沒部位|沒庫存|沒買過|未曾持有|零持股|試填|試下單|測試價|試試看|試探|試操作|價格測試|隨便填|試按|模擬詢價|測試單)|(?:portfolio|account|holdings?|position|inventory).{0,24}(?:empty|zero|flat)|(?:checking|testing|trying|tried|experimenting|playing with|testing out|test).{0,18}(?:prices?|liquidity|order sizes?|the waters|depth)|(?:no|zero|without) (?:any |an? )?(?:open )?(?:shares?|positions?|stocks?|holdings?|inventory)|(?:own|hold) (?:nothing|none)|(?:didn.t|don.t|never) (?:actually |even )?(?:own|hold|invest)/;
    const indicativeOnly = /(?:沒賣成|沒買成|未撮合|未成交|沒成交|未下單|沒有執行|僅是估算|只是預估|純報價|停在報價|值多少|收盤價|估出|估算).{0,25}(?:金額|成交|賣|買|報價|價格|價位|價錢|價款|算|登記)|(?:價格|報價|價位|可能賣|預估|估算).{0,34}(?:沒賣成|沒買成|未撮合|未成交|沒成交|未下單)|(?:never|didn.t|wasn.t|no) (?:actually )?(?:execute|trade|go through|fill|filled|execution|matched).{0,26}(?:price|quoted|estimate|quote|proceeds)/;
    if (hit(emptyOrTest) && !hit(/(?:最初|原本|一開始|本來).{0,22}(?:買了|買進了|建了倉)|(?:started|initially|originally).{0,45}(?:bought|purchased|entered)/) && !cues.has('match')) {
      add('probe',emptyOrTest); cues.delete('quote');
    } else if (hit(indicativeOnly) && !cues.has('missing') && !cues.has('sequence') && !hit(/未持有|流動性|liquidity|depth/)) {
      add('quote',indicativeOnly); cues.delete('probe');
    }
    if (hit(buy) && !hit(/委託未成交|未成交|掛單|no fill|unfilled order/) && !cues.has('screen') && !cues.has('probe')) {
      add('missing',/(?:出場|平倉|賣單|賣出|賣的|離場|出清)(?:紀錄|記錄|資料|欄位|明細|回報|那格|欄)?.{0,5}(?:空的|空白|不見|缺失|找不到|空著|失蹤|沒了|沒資料|沒紀錄)|(?:買進|買入|進場|建倉).{0,30}(?:後續|下文|沒下文|斷檔|斷了|沒後文|之後就沒有)|(?:exit|sale|closing|sell|close out).{0,26}(?:empty|missing|blank|vanished|disappear|nowhere|not there|not found|no longer|gone)|(?:no record|nothing showing|no trace|no sign|no history|cannot find|can.t locate).{0,26}(?:exiting|selling|closing|sale|exit|sell|close)/);
    }
    if (hit(buy) && hit(sell)) {
      const left = /還剩|剩幾|還有幾|剩多少|還持有|還有多少|剩餘|沒清完|未賣完|(?:how many|what quantity).{0,56}(?:left|still|remaining|remain|holding|unsold)|(?:shares?|units?) (?:are |do i have )?(?:left|remaining|unsold)|some (?:are )?(?:left|unsold)/;
      const different = /(?:甲|a)(?:公司|基金|股|檔|券|幣).{0,32}(?:乙|b)(?:公司|基金|股|檔|券|幣)|(?:普通股|特別股).{0,40}(?:存託憑證|權證|可轉債|期貨|選擇權)|(?:common|preferred|ordinary) (?:stock|shares).{0,40}(?:adr|depositary|bond|option|warrant)/;
      if (hit(different) && !hit(/重複|重覆|單號|兩次|相同.{0,4}編號|duplicate|twice/)) cues.delete('duplicate');
      add('match',left,different);
    }
  }
  if (cues.size>1) cues.delete('paper');
  // High-frequency words like "twice" or "backup" are not by themselves
  // trading questions. Require some relevant context for those categories.
  if (!hit(/證券|股|買|賣|單號|交易|成交|回報|明細|報表|流水|日誌|帳本|匯入|journal|confirmations?|結算|序號|編號|識別|帳單|收據|憑證|匯入|損益|加總|金額|計入|記帳|入帳|trade|trading|statement|transaction|fill|receipt|record|ticket|broker|stock|order|identifier|\bid\b|execution|subtotal|ledger|import|sale|profit|buy|sell/)) cues.delete('duplicate');
  if (!hit(/主通道|主路徑|主站|主系統|主單|先主後備|對帳|報價|詢價|出價|賣|買|成交|詢問|拒|損益|交易|先問|改問|請求|價錢|主單|quote|quotat|pricing|price|sell|buy|trade|order|execution|rejection|request|broker|fill|provider|venue|bid|ask/)) cues.delete('sequence');
  const candidates = keys.filter(k => cues.has(k));
  if (!candidates.length) return empty();
  const rule = candidates.length === 1 ? candidates[0] : null;
  return {status:rule ? 'match' : 'clarify', rule, candidates, query:rule ? eeKeys[rule] : null,
    signals:[...new Set(candidates.flatMap(k => cues.get(k).map(x => x.slice(0,56))))].slice(0,8)};
}
