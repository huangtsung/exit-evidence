// Post-replication router derived from intent-next.mjs. Replaying known prompts is a regression check.
// Local reading suggestions. This module neither computes nor verifies a trade.
const eeIntents = Object.freeze({
  sequence:'fallback chronology', screen:'screenshot claim', missing:'missing exit',
  quote:'indicative quotation', match:'quantity mismatch', fees:'unknown fees',
  probe:'diagnostic probe', duplicate:'duplicate ticket', paper:'paper subtotal', review:'manual review'
});

// Static expressions only. Wrap them at alternatives to keep related terms
// together and significant spaces intact. No submitted text enters a RegExp.
const eePatterns = new WeakMap();
function eePattern(strings) {
  if (!eePatterns.has(strings)) {
    eePatterns.set(strings,new RegExp(strings.raw[0].replace(/\r?\n[ \t]*/g,'')));
  }
  return eePatterns.get(strings);
}

function eeClean(text) {
  const variants = '买卖证单费误录价币续帐图拟报仓实盘场约进笔额库数张过损资余还没这为预计时后别开只净经练结现获际与档组发载类据货从复头间换规则问个里将迟备应该钟试准赚赔亏确认显示储';
  const standard = '買賣證單費誤錄價幣續帳圖擬報倉實盤場約進筆額庫數張過損資餘還沒這為預計時後別開只淨經練結現獲際與檔組發載類據貨從複頭間換規則問個裡將遲備應該鐘試準賺賠虧確認顯示儲';
  return text.normalize('NFKC').toLowerCase().replace(/[’‘ʼ]/g,"'").replace(/[-‐‑–—_]/g,' ')
    .replace(/[\u3400-\u9fff]/g,c=>standard[variants.indexOf(c)]||c).replace(/\s+/g,' ').trim()
    // Remove rejected topics locally, retaining corrections later in the sentence.
    .replace(/(?:不是|並非|排除|無)(?:在問|發生|說)?(?:重[複覆]|截圖|部分成交|試價|報價|估價|空手|沒持股|沒買(?:過|進)?|未成交|沒成交|沒庫存|手續費(?:問題)?|費用(?:問題)?)|沒有(?:重[複覆]|截圖)|\b(?:isn't|wasn't|not|no|without|didn't|did not) (?:use |using |rely on |about |have |a case of )?(?:just |an? |the )?(?:duplicates?|screenshots?|estimate|quote|probe|partial fill|empty portfolio|unfilled|commission issue|fee problem)\b/g,' ')
    .replace(/(?:費用|手續費|佣金)(?:並)?(?:沒有缺|齊全|已知)|\b(?:fees?|commissions?) (?:is |are |were |was )?(?:known|not missing|already included)\b/g,' ');
}

// Compare quantities only across legs. Numbers following “at”, prices and fees
// cannot by themselves establish that an exit was partial.
function eeLegMismatch(s) {
  const qty = /\b(bought|purchased|picked up|sold|unloaded|exited|acquired) (?:all |only |just )?([\d,]+|[a-z]+)\b(?![.]?\d| (?:dollars?|each|per|usd|twd|ntd)\b)|(買入?|買進|購入|賣出?|賣掉|出掉|賣了)(?:了|其中)?\s*([0-9,]+|[零一二兩三四五六七八九十百千萬]+)\s*(?=股|單位|口|張|個)/g;
  const legs = [new Set(),new Set()];
  for (const m of s.matchAll(qty)) {
    const n = (m[2]||m[4]).replace(/,/g,'');
    if (!/^(?:\d+|[零一二兩三四五六七八九十百千萬]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)$/.test(n) || +n===0) continue;
    legs[+(!!/sold|unloaded|exited|賣|出掉/.test(m[1]||m[3]))].add(n);
  }
  // Some brokers put the side after the quantity. Compare a second pair
  // only when both legs are explicit and the number is not an execution price.
  const reverse = [new Set(),new Set()];
  for (const m of s.matchAll(/(?<![\d.$])\b(\d[\d,]*(?:\.\d+)?) (?:((?:shares?|contracts?|units?|lots?)) )?(?:were )?(bought|purchased|sold|in|out)\b/g)) {
    if(!m[2]&&/^(?:in|out)$/.test(m[3])) continue;
    const count=Number(m[1].replace(/,/g,''));
    if(count>0) reverse[+(m[3]==='out'||m[3]==='sold')].add(count);
  }
  // Avoid comparing spelling with digits ("four" versus "4") as two sizes.
  for (const sides of [legs,reverse]) {
    if(sides.some(x=>x.size!==1)) continue;
    const [a,b]=sides.map(x=>[...x][0]);
    const numbers='zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen twenty'.split(' ');
    const normalize=x=>{
      if(numbers.includes(x)) return numbers.indexOf(x);
      if(typeof x!=='string'||!/^[零一二兩三四五六七八九十百千萬]+$/.test(x)) return x;
      const units={十:10,百:100,千:1000,萬:10000};
      let n=0,d=0;
      for(const c of x.replace(/兩/g,'二')) {
        if(units[c]) {
          n=c==='萬'?((n+d)||1)*10000:n+(d||1)*units[c];
          d=0;
        } else d=d*10+'零一二三四五六七八九'.indexOf(c);
      }
      return n+d;
    };
    const left=normalize(a), right=normalize(b);
    if(Number.isFinite(+left) && Number.isFinite(+right) ? +left!==+right
      : !Number.isFinite(+left)&&!Number.isFinite(+right)&&left!==right) return true;
  }
  const labels = new Set();
  // Short paired instrument names in parallel clauses, including local share names.
  const names=s.match(/(?:進的是|進了場|買進|買入|買的是|購入)(?:的是)?\s*([\u3400-\u9fff]{2,6})\s*[,、。 ]\s*(?:卻|再|後來)?(?:賣出|賣掉|賣的是|贖回)(?:的是)?\s*([\u3400-\u9fff]{2,6})(?=[,、。? ]|$)/);
  if(names && names[1]!==names[2]&&!/成交|紀錄|記錄|手續費|費用|成本|那筆|資料|股數|時間|單位|報價|明細|一半|價格|空白|查不到|有了|確定|不明|沒了|遺失|不見|失蹤|缺|漏|找不到|看不到/.test(names[0])) return true;
  for(const m of s.matchAll(/(?:買|賣)(?:進|入|出|掉|了|的是|的是指)?(?:的)?(?:是)?\s*([甲乙丙丁]|[a-z]{1,10}\b|[\u3400-\u9fff]{2,6}(?=的(?:股票|普通股|特別股)))/g)) labels.add(m[1]);
  for (const m of s.matchAll(/\b(?:company|stock|fund|ticker|symbol|etf|token|class|asset|security|bond) ([a-z]\w{0,9})\b|([甲乙丙丁a-z])(?:股|檔|基金|公司|券|幣|標的)|(?:買|賣)(?:進|入|掉|出|了|的)?(?:的是|是)?\s*(\d{4,6})(?!\d|\s*(?:元|塊|股|張|口|單位))|\b(?:bought|sold|buy|sell|buying|selling|purchase|sale) (?:\d+ (?:shares of |units of )?)?([a-z]{1,10})\b/g)) {
    const id=m[1]||m[2]||m[3]||m[4];
    if(!/^(?:it|my|them|a|i|and|the|on|of|to|one|two|three|four|five|six|seven|eight|nine|ten|in|out|at|any|with|all|just|only|was|is|has|some|for|lot|lot[s]|fund|stock|order|each|price|fee|fees|paper|today|yesterday|tomorrow|everything|anything|because|without|already|before|after|again|between|later|nothing|higher|lower|earlier|value|went|units|shares|commission|report|row|record|history|another|cost|costs|both|last|first|each|that|this|more|what|which|when|where|from|same|using|there|those|fills?|side|off)$/.test(id)) labels.add(id);
  }
  return labels.size>1;
}

// Group aliases before counting distinct settlement currencies. An unqualified
// dollar is ambiguous if another currency in the question is also a dollar.
function eeDifferentCurrency(s) {
  const money=[
    /美元|美金|\b(?:usd\b|us dollars?\b|us\$)/,
    /[台臺]幣|\b(?:twd\b|ntd\b|taiwan(?:ese)? dollars?\b|nt\$)/,
    /加(?:元|幣)|加拿大元|\b(?:cad\b|canadian dollars?\b|c\$)/,
    /澳(?:元|幣)|澳洲元|\b(?:aud\b|australian dollars?\b|au\$)/,
    /港(?:元|幣)|\b(?:hkd\b|hong kong dollars?\b|hk\$)/,
    /新加坡(?:幣|元)|\b(?:sgd|singapore dollars?)\b/,
    /歐元|€|\b(?:eur|euros?)\b/,/日[圓元幣]|\b(?:jpy|yen)\b/,
    /英鎊|£|\b(?:gbp|pounds?|sterling)\b/,/人民幣|\b(?:cny|rmb|yuan)\b/,
    /瑞士法郎|\b(?:chf|francs?)\b/,/韓元|\b(?:krw|(?:south )?korean won)\b/
  ];
  const ids=money.flatMap((pattern,i)=>pattern.test(s)?[i]:[]);
  return ids.length>1 || ids.length===1 && ids[0]>=6 && /\bdollars?\b/.test(s);
}

// Different delivery months can denote different instruments even when the
// underlying asset and quantity agree. Ordinary entry/exit dates are irrelevant.
function eeDifferentContracts(s) {
  if (!/合約|期貨|期權|契約|選擇權|到期|交割月|\b(?:contracts?|futures?|options?|delivery month|expir\w*|maturit\w*)\b/.test(s)) return false;
  if (/不同(?:月份|到期日)|(?:月份|到期日|交割月)(?:不一樣|不同)|\bdifferent (?:expir\w*|maturit\w*|contract months?)\b/.test(s)) return true;
  const months=new Set();
  const han=['一','二','三','四','五','六','七','八','九','十','十一','十二'];
  const eng='jan feb mar apr may jun jul aug sep oct nov dec'.split(' ');
  for (const m of s.matchAll(/\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b|(1[0-2]|0?[1-9]|十一|十二|[一二三四五六七八九十])月/g)) {
    const before=s.slice(Math.max(0,m.index-16),m.index);
    const after=s.slice(m.index+m[0].length,m.index+m[0].length+18);
    const delivery=m[1]
      ? /\b(?:for|the|expires?|expiring in|expir(?:y|es) in) (?:the )?$/.test(before) ||
        /^ (?:contract|futures?|calls?|puts?|expir\w*|delivery|options?)/.test(after)
      : /^(?:份)?(?:交割|到期|期|合約|契約|份合約|選擇權)/.test(after);
    if (delivery) months.add(m[1]?eng.indexOf(m[1].slice(0,3))+1:Number(m[2])||han.indexOf(m[2])+1);
  }
  return months.size>1;
}

function eeTopics(s) {
  const result = new Map();
  const has = re=>re.test(s);
  function note(key,...patterns) {
    const found=patterns.map(re=>s.match(re)?.[0]).filter(Boolean);
    if(found.length) result.set(key,found);
  }
  const entry=eePattern`進的是|進了場|買進|買入|買的|買了|買完|買單|建倉|進場|開倉|購入|買到|買下|買在|買回|買(?=\s*[\da-z甲乙零一二兩三四五六七八九十百千萬])|持倉|持股|持有|庫存|
    \b(?:buys?|bought|buying|purchas\w*|entry|entered|picked up|acquired|got in|paid .{0,18}for|went long|holdings?|holding|position|opening)\b`;
  const exit=/賣|出的是|出的卻|平倉|出場|出掉|全出|贖回|清倉|離場|結清|出清|平掉|脫手|\b(?:sell\w*|sold|sales?|exits?|exited|unload\w*|clos(?:ed?|ing)|redemption|redeem\w*|liquidat\w*|got out)\b/;
  const net=eePattern`盈餘|賺賠|賠賺|賺頭|差額|實拿|損益|賺|賠|小計|彙總|加總|虧|結算|結清|獲利|收益|淨額|淨損|淨利|毛利|淨收益|盈虧|報酬|打平|績效|模擬|紙上|演練|練習(?:帳|單|交易|
    盤)|\b(?:demo|pretend|mock|training account|paper|simulat\w*|practice|subtotal|p[&/]?l|pnl|profits?|loss(?:es)?|(?:did|do|would|can) (?:we|i) (?:clear|pocket|keep|finish|come out)|(?:am i|are we|ended) (?:up|down)|lost|lose|earn\w*|made|
    make|gains?|net|gross|realized|break even|after (?:fees|costs)|proceeds|deduct|subtract|
    returns?)\b`;
  const context=eePattern`普通股|優先股|特別股|交易|成交|券商|股票|持股|股數|部位|投資|證券|買賣|下單|委託|對帳|報酬|配對|期貨|交割|報表|價差|股價|報單|[百千萬\d]\s*股|
    \b(?:trade[s]?|trader|trading|stocks?|fill(?:s|ed)?|p&l|executions?|invest\w*|broker\w*|shares?|
    positions?|portfolio|orders?|liquidity|ticker|market depth|ledger)\b`;
  const market=has(context)||has(entry)||has(exit)||has(net);
  const quote=eePattern`喊價|喊到|喊出|現價|市價|市值|盤中價|牌告價|重估|帳面價|未實現|試算畫面|最新價|試算賣|浮盈|浮虧|詢價|報價|出價|估價|預估|估算|預覽|估計|可能賣|估值|估出|限價|掛單|掛價|參考價|買進價|買一|賣一|買價|賣價|委買|委賣|收盤價|參考市價|
    試算金額|預計|估賣|報盤|行情價|市值|試算價|願意出|意向價|估算值|試算賣出|沒送單|委託價|牌價|\b(?:quotes?|quoted|quotations?|bids?|offers?|
    indicative|asking price|estimat\w*|projected|projection|preview\w*|valuation|market value|
    closing price|marked? to market|order book|limit order|displayed price|price shown|price check|
    suggested (?:buy|sell|price)|simulated price|unrealized|last (?:price|close)|current market price|
    price (?:on (?:my |the )?(?:screen|display|app|board)|board)|(?:last|displayed|spot|latest|market|current|live) (?:tick|price)|(?:lot|shares?|they|position|it) worth|what (?:i|we) (?:might|would|could) get|(?:may|might|could|would) fetch|would get|sample prices?|hypothetical prices?|would be worth|could (?:sell|buy) at)\b`;
  const alt=eePattern`備援|備用|替代來源|替代路徑|替補|備選來源|主來源|平行詢價|備案|備選|備胎|備份|後備|次要|第二(?:筆|條|家|個|路)|另一家|改問|重試|切換|改走|換別家|改向|換一家|備路|轉問|備線|第二順位|
    (?:第一|另[一外]|下[一個])(?:條路|路|站|個站|個報價|家報價|個來源)|(?:次|其)他來源|主路徑|主線|主站|主通道|主系統|主報價|主要來源|\b(?:back ?up|
    spare (?:one|feed|service|provider|source)|alternat\w*|fall ?back|failover|retry|primary|secondary|rerout\w*|(?:main|first|second|another|
    other|original) (?:feed|quote|request|provider|venue|route|dealer|source|price|broker|desk|
    service)|switch\w*)\b`;
  const time=eePattern`期限|截止|時窗|時差|上限|幾時|多久|來得及|順序|先|晚|早|才|後|之前|順序|時間|多久|等|秒|逾時|超時|時限|延遲|失敗|拒|報錯|沒回|未回|同時|同步|並行|一起|\b(?:early|
    deadline|window|cutoff|cut off|limit|elapsed|interval|earlier|late\w*|before|after|parallel|simultaneous\w*|same (?:moment|instant)|first|soon|already|
    tim\w*|wait\w*|fail\w*|reject\w*|declin\w*|delay\w*|seconds?|milliseconds?|error|respond\w*|
    repl\w*|order|how long|refusal)\b|\d\s*ms`;
  // A policy window can be asked about without mentioning a quote provider.
  const deadline=/\b(?:fallback|failover|alternate|back ?up) (?:request |quote |time )?(?:window|deadline|limit|cut ?off|timeout)|(?:備援|備選|備用|切換|重試).{0,10}(?:時限|限時|逾時|期限|上限|幾秒|多久)|\b(?:v|version) ?[12]\b|第[一二12]版/;
  const timing=(has(deadline)&&has(time))||has(alt)&&has(time)&&(has(quote)||has(/價格|主站|主通道|主路徑|主線|查價|價錢|請求|問價|要價|詢問|拒絕|改問|\b(?:prices?|pricing|request\w*|providers?|venues?|brokers?|ask\w*|rejection|quot\w*)\b/));
  if(timing) note('sequence',alt,time,deadline);

  const claim=eePattern`裁切|裁掉|截到|擷圖|截[圖屏]|群[組裡內聊友]|對帳圖|照片|群裡|通訊軟體|曬單|轉述|口說|一面之詞|戰績圖|對話紀錄|(?:一張|那張|這張).{0,12}(?:圖|
    畫面|照)|轉傳|聊天|口頭|語音|電話|通話|聽說|自稱|據說|聲稱|宣稱|傳聞|大家(?:都)?說|(?:這|那|一)句話|他們說|說是|口耳相傳|說法|聽到|(?:他|她|朋友|同事|同學|
    對方|學長|網友|老師|有人).{0,10}(?:講|說|表示)|\b(?:screen ?(?:shots?|caps?|grabs?)|photos?|pictures?|images?|
    group chat|chat (?:message|log)|(?:forum|social media|online|group) post|(?:a |the )?post (?:says|
    claims)|forwarded|rumou?r|claims?|claimed|word of mouth|(?:a |the )?(?:story|stories) (?:about|from|passed|that)|(?:i|we|friend|colleague|roommate|he|she|they|someone) heard|hearsay|second hand|overheard|(?:people|folks|others|they|
    chat) (?:all )?(?:said|say|says|claim|claimed)|verbal|voice (?:call|message|note)|on the phone|
    word alone|told (?:me|us)|(?:he|she|they|someone|friend|member|coworker|guy|trader|buddy|group|
    colleague).{0,25}(?:said|says|texted|told|posted|shared|insists?|swears?))\b`;
  // A negated report (“hasn't told me”) is not a testimonial. An
  // unsourced price or score also needs an explicit question about evidence.
  const testimony=s.replace(/\b(?:hasn't|haven't|has not|have not|never|hadn't|had not|didn't|did not) (?:yet )?(?:told|tell|said|say|claimed|claim) (?:us|me)?/g,' ');
  const sourceCheck=/佐證|依據|核帳|能證明|是否可信|\b(?:proof|verify|evidence|verified?|confirmation|confirm|trust|rely|enough)\b/.test(s)
    && /價格|價位|排行|成績|\b(?:prices?|leaderboards?|standings?|scoreboards?|returns?)\b/.test(s);
  if((market||sourceCheck) && claim.test(testimony)) note('screen',claim);
  const cash=eePattern`銀行|戶頭|存款|入帳|入金|出金|實際撥|現金|金流|真錢|真金白銀|到[帳賬]|進[帳賬]|實收|匯款|撥款|現款|實際收|實際.{0,10}(?:款|錢)|錢.{0,13}(?:匯|
    收到|進|入帳)|款項.{0,10}(?:收|匯|撥|入)|付款|收款|提領|扣款|\b(?:bank|cash|wire transfer|(?:checking|savings|
    deposit) accounts?|(?:debit|credit).{0,24}(?:checking|savings)|(?:checking|savings).{0,24}(?:debit|
    credit)|real (?:money|funds)|actually (?:received|paid)|payments?|deposits?|credited|payout|funds|
    money.{0,16}(?:changed hands|moved|reached|arrived|received))\b`;
  const proof=eePattern`查詢|查帳|查過|查到|查了|檢索|搜尋|證明|驗證|憑證|收據|回執|回條|紀錄|交易|模擬|核對|獲利|證實|\b(?:retriev\w*|
    search(?:ed|es|ing)?|reference (?:slip|number|code)|lookup|look\w* up|query|inquiry|receipts?|log|
    proof|prove|confirm\w*|verif\w*|evidence|simulation|paper|trade|record|balance)\b`;
  if(has(cash)&&has(proof) && (!/\b(?:all|entirely|fully|only|completely|sitting) in cash\b/.test(s)||/\b(?:bank|deposits?|payment|transfer|payout)\b/.test(s))) note('review',cash,proof);
  else note('review',/人工(?:覆核|審查|查核)|\bmanual (?:review|reconciliation)\b/);

  const records=eePattern`成交|交易|買賣|賣單|買單|回報|識別|單號|流水|序號|編號|報表|記帳|對帳|明細|紀錄|帳本|匯入|結單|加總|\b(?:trade[s]?|sales?|buys?|importer|
    execution[s]?|fills?|ledger|orders?|confirmation[s]?|receipts?|id[s]?|identifier[s]?|transactions?|
    broker|tickets?|statements?|records?|entries|journal|subtotal|rows?)\b`;
  // A repeated quote request is not itself a repeated execution.
  if((has(records)||has(/去重|重複匯入/))&&(!timing||has(/重複|重覆|成交編號|識別碼|duplicat|execution id/))) note('duplicate',
    eePattern`多灌|多匯|多記|又.{0,8}(?:拖|灌|讀|抄|登|上傳).{0,8}(?:一次|一遍)|各出現一次|重[複覆]|去重|兩次|兩回|重打|再載入|同筆|重覆|重傳|重寄|再貼|兩遍|兩倍|雙算|重算|重送|又匯|重貼|撞號|再匯|重疊|多一倍|又.{0,12}(?:載入|讀入|
    匯入|讀了|貼上|上傳).{0,8}(?:一遍|一次)|重登|多算|翻倍|只算一次|(?:同一|同個|相同|共用).{0,9}(?:交易|賣單|買單|買賣|成交單|編號|序號|單號|流水號|識別碼|
    收據|id)|(?:單號|編號|序號|識別碼|流水號|id).{0,18}(?:相同|一樣|共用|重現|再出現)|\b(?:duplicat\w*|dedup\w*|twice|
    a second time|(?:just |only )?one copy|(?:by hand|manually).{0,60}(?:sync|automatic|import)|(?:sync|automatic|import).{0,60}(?:by hand|manually)|more than once|(?:extra|another|second) copy|doubling (?:my |our |the )?(?:total|count)|
    (?:uploaded|imported|pasted|recorded|counted|synced|loaded) [^?.]{0,48}\bagain|two copies|
    shows? up again|appears? again|counted again|listed again|pasted again|double posting|
    double count\w*|count\w* (?:again|once)|reimport\w*|reused|share(?:s|d)? (?:an? |the )?(?:id|
    identifier|reference|ticket|order number|fill number|execution id|transaction id)|second copy|
    (?:same|identical|shared|matching|repeated) (?:an? )?(?:id|identifier|trade|transaction|execution|
    sale|ticket|order|fill|row|entry|receipt|reference|number)|(?:id|ticket|identifier|
    reference).{0,22}(?:same|shared|again|repeat\w*|clash\w*))\b`);

  // Repeated identifiers across rows or exports are evidence of a possible
  // duplicate. Two unrelated rows or the word "again" alone are insufficient.
  const multiple=eePattern`兩(?:列|筆|行|次)|兩份|不同頁|跨頁|\b(?:both|two|multiple|different|
    several) (?:different )?(?:exports?|pages?|records?|files?|reports?|entries|rows?|lines?|
    batches)\b`;
  const sharedId=eePattern`同(?:個|一).{0,9}(?:單號|序號|識別碼|編號)|\b(?:one|same|single) (?:trade |execution |
    order |fill |transaction )?(?:id|number|identifier|reference)|\b(?:both|two) (?:rows|entries|
    records|lines) (?:have|show|list|carry|contain|share) (?:an? |the )?(?:execution |order |trade |
    fill )?(?:id|number|identifier|reference)\b`;
  if(has(records)&&has(multiple)&&has(sharedId)) note('duplicate',sharedId,multiple);

  const fee=eePattern`抽成|抽佣|(?:平台|券商|交易所).{0,8}(?:抽|扣|收)(?:了)?多少|收費標準|收費欄|交易費率|扣費|稅金|證券稅|手續費|交易費|佣金|傭金|券商費|費用|費率|平台費|稅費|交易成本|
    服務費|交易稅|證交稅|經手費|\b(?:fees?|commissions?|charges?|charged|brokerage|costs?|expenses?|transaction tax|
    waiver)\b`;
  // Search for uncertainty near a cost *field*. “Zero shares” and a zero fee
  // on an explicitly completed trade do not imply an unknown cost.
  const uncertain=eePattern`空白|空的|空著|未出|少了|沒帶出|未定|問號|缺|遺漏|漏填|找不到|查不到|不明|未知|待確|待補|要等|還沒|未(?:填|知|報|列|寫|公|收|扣)|沒(?:有)?(?:填|寫|
    列|附|載|給|公布|顯示)|看不出|不知|不記|不詳|忘了|尚未|未知|不曉得|留白|待查|沒註明|手續費.{0,8}沒入帳|不清楚|不確定|免收|免手續|(?:先|填|補|算|當作|當成|
    記成)\s*(?:零|0)|\b(?:(?:not|never) (?:recorded|itemi[sz]ed|specified|received|sent)|left blank|yet to (?:arrive|post|appear)|absent|undisclosed|tbd|unknown|missing|omitted|unspecified|unreported|pending|blank|empty|uncertain|
    forgot\w*|assum(?:e|ption)|guess|waiv\w*|not (?:known|listed|provided|included|given|shown)|hasn't|
    haven't|won't|no (?:fee|commission|charge)|nothing about|neither|don't know|can.t (?:see|tell|find|
    remember)|left out|unavailable|n\/a|not available|unsure|no figure|not reported|not disclosed|
    waived|not yet|unclear|not posted|fee free|commission free|(?:put|use|enter|assume|treat|as|
    book) (?:it as |a )?zero)\b`;
  const hasFee=has(fee);
  const feeScope=s.replace(/\b(?:confirmed|verified|explicitly|documented|charged|paid) (?:there (?:were|was) )?no (?:commissions?|fees?|charges?)\b|(?:明確|確定|證實|確認)(?:為)?免(?:手續費|佣金|收費)/g,' ');
  // Known total before deduction is different from an unknown fee.
  const costContext=feeScope.replace(/(?:都|尚)?(?:還沒|未|尚未)扣(?:除|掉)?(?:稅費|費用|手續費|佣金|費)|\bnothing else (?:was )?(?:charged|deducted|paid)\b/g,' ');
  const feeGap=hasFee&&costContext.split(/[。?!;]/).some(chunk=>fee.test(chunk)&&uncertain.test(chunk));
  const feeOnlyGap=hasFee&&has(/(?:賣出|出場|平倉|賣單)(?:那筆|那邊|這邊|端|的)?(?:手續費|佣金|費用|交易費)|\b(?:sell|exit|selling|sale|closing) (?:side |order )?(?:costs?|charges?|fees?|commission)\b/)
    && has(/缺|查不到|忘|沒有(?!其他|別的)|沒填|沒寫|空白|不明|未知|不詳|未列|\b(?:where|unknown|unreported|missing|no record|not recorded|lost|blank|empty|unavailable|assume|find)\b/);
  const pair=has(entry)&&has(exit)||has(/雙邊|兩邊|結清|已平倉|買賣|來回|進出|結算完成|完整成交|\b(?:both (?:orders|sides|fees|fills|legs)|(?:shares?|units?|contracts?|lots?|got|went|all) in (?:at |for )?.{0,64}\b(?:all |got |fully |came )?out (?:at|for)|round trip|closed (?:lot|paper|trade)|completed trade|filled .{0,64}sold|sold .{0,64}filled)\b/);
  if((feeGap||feeOnlyGap) && !(result.has('review')&&has(/費率規則|fee schedule/))) note('fees',fee,uncertain);

  // A zero quantity qualifies either an inventory or an execution. Resolve
  // that role before deciding whether a trial involved actual holdings.
  // Populate a worksheet and execute an order both use “fill”. Suppress
  // the data-entry verb only, retaining any separate execution in the text.
  const executions=s.replace(/\b(?:auto|automatically|sheet|worksheet|spreadsheet|column|field|cell|form) (?:fills?|filled)(?: in)?\b/g,' ');
  const zeroFill=eePattern`(?:成交|撮合)(?:量|數量|股數|張數|口數)?\s*(?:一直|為|是|仍|還|等於|顯示|:|有|只有|僅有){0,3}\s*(?:零|
    (?<![\d.])0(?![\d.]))|(?:零|(?<!\d)0)\s*(?:股|張|單位)?(?:成交|撮合)|(?:一股|一張|半股|半張)(?:都|也)?沒(?:有)?(?:賣|成交)|
    \b(?:no|zero|0|none of (?:my|the)) (?:shares?|lots?|units?|orders?) (?:got |have been |had been |
    were |was |ever |actually )*(?:sold|bought|filled|executed|matched|traded)|(?:sold|filled|executed|
    matched) (?:qty |amount |size |quantity |shares? )?(?:(?:is|was|still|at|remained|stayed|of|just|
    only|shows?|exactly) )*(?:zero|0)(?!\.\d)\b|(?:sold|filled|executed) (?:nothing|none)\b`;
  const zeroExecution=zeroFill.test(executions);
  const unfilled=eePattern`還沒賣成|還在掛|零成交|未(?:能)?(?:成交|撮合|執行|送單|下單|成單|賣成)|沒人接|無人(?:接|承接)|尚未賣|一股都沒動|沒(?:有)?(?:實際)?(?:成交(?!明細|資料|回報|憑證|紀錄|
    記錄|證明|確認|收據)|撮合|按|點|送|賣成|執行|接受|確認|買成|下單)|撤[單掉銷回]|刪單|取消.{0,5}(?:委託|單)|(?:委託|賣單|買單|掛單).{0,10}(?:取消|
    過期|等待|排隊|還在掛)|\b(?:no (?:deal|trade|transaction|sale) (?:was (?:struck|made|executed|agreed)|took place|happened)|never went to market|nothing traded|no one (?:took|accepted|submitted)|nobody (?:took|accepted|submitted)|unfilled|unexecuted|unmatched|pending order|no (?:execution|fill|match)|
    not a fill|not (?:yet )?executed|nothing (?:went through|filled|sold)|zero fills?|never sent|
    cancel(?:l?ed|lation)|waiting to fill|(?:order|offer|quote|bid) (?:has )?expired?|still pending|
    (?:not|never|without|didn.t|haven.t|hasn.t|wasn.t|hadn.t|did not|have not) (?:actually |been |
    even )?(?:execut\w*|fill\w*|trad\w*|go through|went through|matched|hit|press\w*|click\w*|
    accept\w*|submit\w*|plac\w*|sell|sold))\b`;
  const vacant=eePattern`空手|空倉|空帳[號戶]|空白帳戶|手上沒(?:有)?(?:這|那|任何|半|一)|(?:還沒|尚未|未曾)(?:開倉|進場|買進)|零庫存|庫存.{0,10}都是零|(?:庫存|持倉|持股)沒有(?:一股|半股|一張)|沒進過場|沒下過單|從未買|不持有|未曾持有|零持股|手上(?:一股|半股|
    一張)?(?:也|都)?沒有|(?:沒|沒有|無|尚未|未曾|不曾|並未|未)(?:任何|真的|實際)?(?:建倉|開倉|持股|庫存|部位|進場|持有|持倉|買(?!成))|(?:一股|一張|
    一單位)(?:都|也)?沒(?:有|拿|買|持有)|(?:持倉|持股|庫存|部位|帳戶|投資組合).{0,6}(?:空的|是空|為零|為0|是零)|\b(?:before (?:i |we )?(?:make |making |placing )?(?:my |our |the )?first (?:purchase|buy|trade)|(?:was|is|am|were) flat (?:in|when|before)|empty (?:portfolio|
    account)|(?:all|entirely|fully|only|completely|sitting) in cash|(?:nothing|no stocks?) (?:in|
    among) (?:my |our |the )?(?:portfolio|holdings|positions)|flat position|without (?:owning|buying|
    holding)|no initial (?:buy|position)|(?:portfolio|positions?|account|inventory|holdings?) (?:is |
    was |still |remains? |at )*(?:empty|zero|flat)|(?:no|zero|without) (?:an? |
    any )?(?:open )?(?:positions?|holdings?|inventory|shares?|units?|stock|purchase|entry)|(?:own|
    owned|hold|held) (?:no|zero|nothing|none)|(?:never|don.t|didn.t|haven.t|hadn.t|do not|have not|
    did not|without) (?:actually |even )?(?:buy|buying|own\w*|hold\w*|held|bought|purchase\w*|entered|
    opened|have (?:a position|any shares)))\b`;
  const test=eePattern`測試詢價|測詢價|測試查價|試價|試填|假設賣|試掛|試下單|試探|測價|價格測試|測試報價|試水溫|流動性|市場深度|五檔深度|試詢價|試試看|模擬詢價|試了幾|測試單|測試賣價|
    測試買價|吃下多少|\b(?:liquidity|probe|test(?:ing)? (?:the |our )?(?:feed|connection|system|service)|dry run|testing the waters|market depth|price test|
    what if (?:calculator|simulation|tool)|test (?:sell|quote|order|sale)|(?:checking|testing|tried|
    trying|playing with|gauge|check|test).{0,16}(?:prices?|depth|order sizes?))\b`;
  const laterBuy=eePattern`(?:原本|最初|一開始|原先|本來|空手|沒持股).{0,32}(?:買進|買了|買入|開了倉|建了倉)|\b(?:started|
    initially|originally|had no|no shares|empty portfolio|in cash|had nothing|
    no holdings).{0,60}\b(?:bought|entered|purchased|acquired)\b`;
  // Empty after liquidation is a completed position, unlike testing with
  // nothing held before the trade.
  const soldOut=has(/(?:賣光|出清|清倉|全(?:部|數)?賣(?:出|掉|了)?|賣完).{0,20}(?:空手|無持股|沒持股|沒庫存|為零|歸零|空了)|\b(?:after (?:selling|closing|exiting)|(?:sold|closed|liquidated) (?:it all|all|everything|the entire)|bought .{0,50}sold \d+)\b/);
  const inventory=!soldOut && has(vacant)&&(!zeroExecution||has(/空手|空倉|沒庫存|沒有持股|沒買過|持倉為零|\b(?:own|hold|owned|never bought|empty portfolio|no position|no holdings)\b/));
  const probe=!soldOut && !has(laterBuy) && (inventory||has(test)&&!has(unfilled)&&!zeroExecution);
  const partial=eePattern`賣一半|剩一半|未賣完|沒賣光|一部分賣|部分(?:成交|撮合|賣|平倉|出場)|分批|分次|賣掉半|未全(?:部|數)|沒(?:有)?賣完|還剩|
    剩下.{0,10}(?:單位|股|張|個)|剩餘部位|還持有|沒清完|(?:只|僅)(?:有|能|成功|實際)?(?:賣(?:出|掉|了)?|平掉|成交|出掉|撮合)(?:了)?\s*(?:其中|
    一半|[一二兩三四五六七八九十百千\d]|一部[分份]|幾|部分)|(?:賣出|賣了|賣掉|出掉|平倉|成交).{0,8}(?:一半|部分|其中)|
    \b(?:partial(?:ly)? (?:sold|filled?|exit|sale|execution|sell|close|order)|partially|split fills?|
    (?:two|multiple|several|separate|three|four) fills? (?:of|against|for|on)|sold (?:just|only|half|
    part|some|a fraction|a portion)|(?:only|just) (?:sold|filled|half|part of|a fraction|a portion)|
    (?:only|just) \w+ (?:of|sold|filled|were sold|were filled|went through)|(?:sold|filled|executed|
    exited|closed) \d+ (?:of|out of)|(?:shares?|units?) (?:are |still )?(?:left|unsold|remaining)|
    how many.{0,42}(?:still|left|remain)|remaining (?:shares|units)|unmatched (?:shares|units))\b`;
  const differs=eePattern`(?:股數|數量|代碼|代號|幣別|標的|品項|資產|幣種|張數|券種|股票|名稱)(?:都|卻|還是|對起來)?(?:不一|不符|不同|不合|不等|
    相異|有差|對不上|對不起來|錯)|(?:不同|另一|錯誤)(?:的)?(?:資產|基金|代碼|標的|幣別|股票|貨幣|數量)|(?:配對|配成|沖銷|沖掉|配在一起)|
    \b(?:mismatch\w*|(?:different|wrong|another|two) (?:tickers?|funds?|assets?|currenc\w*|symbols?|
    stocks?|instruments?|share classes?|securities|units?|quantit\w*|sizes?|companies|codes?)|
    (?:tickers?|currenc\w*|quantit\w*|assets?|sizes?|symbols?).{0,14}(?:differ\w*|unequal|don.t match|
    not the same)|pair(?:ed|ing)?|match(?:ed)? (?:those|the|these|my|a|two|them))\b`;
  const classes=[/普通股|\b(?:ordinary|common) (?:stock|shares?)\b/,/特別股|優先股|\bpreferred (?:stock|shares?)\b/,/存託憑證|\b(?:adr|deposit[oa]ry receipts?)\b/,/權證|選擇權|\b(?:warrants?|options?)\b/];
  const mismatched=has(differs)||pair&&(classes.filter(has).length>1||eeDifferentCurrency(s)||eeDifferentContracts(s)||!feeGap&&!zeroExecution&&eeLegMismatch(s));
  if(market && (mismatched || has(partial)&&!zeroExecution)) note('match',differs,partial,entry,exit);

  // “Lost $10” is a known loss. “Lost the sell slip” is a documentation gap.
  const gap=eePattern`(?:資料|紀錄|記錄|回報|明細|那段).{0,7}(?:沒了|沒存|沒有留下|被刪|清掉)|少了.{0,8}(?:出場|平倉|賣|交易|回報|紀錄)|沒留底|忘(?:記|了)(?:存|留|寫|記|登|抄)|斷掉|沒下落|誤刪|漏記|漏存|弄丟|搞丟|丟失|沒(?:有)?(?:留下|
    留存|保留|保存|存到|記到|記下|記錄下來|記下來)|被(?:清掉|洗掉|刪掉)|遺失|不見|消失|失蹤|中斷|斷線|失聯|斷檔|斷了|就斷|只到|截止|停在|沒下文|下落|沒後續|
    後面.{0,9}沒|沒(?:有)?(?:後續|下文|紀錄|記錄|資料|賣出|出場|平倉|賣單|離場|下文)|沒(?:看到|看見|收到|找到).{0,8}(?:賣|出場|平倉|後續)|未平倉|還沒賣|
    無出場|無平倉|只(?:剩|有|看到|找到|留|看得到|匯出|記到).{0,10}(?:買進|進場|買入|買單|建倉)|有沒有(?:賣|平|出)|是否.{0,8}(?:賣|平倉|出場)|
    賣.{0,8}(?:去哪|哪裡|到哪|在哪|跑哪|何處|上哪)|\b(?:lost (?:the |my |our |all |a |an )?(?:sell|sale|buy|purchase|
    exit|closing|confirmation|receipt|record|log|history|file|data|journal|export|slip|paperwork)|
    no (?:records?|information|info|trace|history|later|sale|sell|exit|closing|sign|evidence|
    more entries|subsequent|details|further)|without (?:an? )?(?:sale|exit|closing|sell)|where's (?:my |our |the )?(?:sale|exit|sell|closing)|couldn.t (?:see|find|locate)|where (?:is|
    was|did|are|has).{0,24}(?:sale|exit|closing|sell)|never (?:saw|received|got|recorded) (?:the |
    an? )?(?:sale|exit|closing|sell)|nothing (?:since|after|showing|in (?:my |the )?(?:sell|sale|exit|
    closing)|on (?:my |the )?(?:sell|sale|exit|closing)|about (?:selling|the sale))|(?:didn't|did not|
    never|forgot to|failed to|couldn't) (?:log|save|record|note|keep|write down|document|enter|
    capture) (?:the |what |my |how |any )?|missing (?:exit|sale|sell|closing)|gap|outage|unclosed|
    still open|never closed|never sold|no more data|lost track|incomplete history|lost sight|
    no follow up|no way to tell|not clear|no details|failed to record|no longer see|gone|vanish\w*|
    disappear\w*|went dark|lost connection|cuts? off|ends? there|stops? there|
    whether .{0,24}(?:got out|were sold|ever sold|closed|exited|i sold|we sold|still hold)|
    nothing else(?! (?:charged|deducted|paid))|unaccounted|(?:only|all i have is) (?:the |a )?(?:entry|opening|buy|purchase))\b`;
  const unclear=eePattern`查不到|找不到|看不到|不清楚|不確定|不知道|沒看到|不明|不詳|空白|空的|缺|漏|後續|補上|沒跟到|最後一筆|斷訊|只有進場|沒有後文|失去紀錄|
    無法確認|\b(?:not sure|no idea|can.t (?:tell|locate|find|see)|don.t know|missing|unknown|blank|
    incomplete|empty|nowhere|no longer|not found|not recorded|unrecorded|only have|can't work out|
    unavailable|(?:history|feed|log|data|records?) (?:end|stop|cuts|ends|stops|breaks))\b`;
  const exitGap=eePattern`缺(?:少|了)?.{0,5}(?:賣出|出場|平倉|賣單)(?!的?(?:費用|手續費|佣金|交易費))|(?:賣出|出場|平倉|賣單)(?:那筆|
    紀錄|記錄|明細|回報|欄位).{0,6}(?:找不到|缺|空白|沒了|查不到)|\b(?:exit|sale|sell|closing) (?:record|fill|details|row|
    log|history)\b.{0,18}\b(?:missing|lost|blank|empty|absent)\b`;
  const separateGap=has(/(?:賣出|出場|平倉|賣單)(?:紀錄|記錄|回報|明細|那列|資料)(?:不見|消失|遺失|缺漏|沒有|沒了|缺少|找不到)|\b(?:no (?:sell|exit|sale|closing) (?:row|record|details|log)|missing (?:exit|sale|closing)(?! (?:commission|fee|cost))|no exit(?! (?:commission|fee|cost)))\b/);
  const history=soldOut?s.replace(/(?:portfolio|account|holdings?) (?:is |was |now )*empty/g,' '):s;
  const valuation=has(quote)&&has(/還沒賣|仍持有|尚未賣|還在手上|\b(?:still (?:open|holding|own|have)|haven't sold|without selling|not sold)\b/);
  const noExtras=pair&&has(net)&&has(fee)&&has(/\bnothing else\b/)&&!gap.test(s.replace(/\bnothing else\b/g,' '));
  const evidence=has(exitGap)||separateGap||!feeOnlyGap&&(!noExtras&&has(gap)||unclear.test(history)&&!feeGap);
  const noFill=zeroExecution||has(unfilled)||valuation&&!has(exitGap)&&!separateGap;
  // An order screen showing a preview is different from a shared image.
  if((noFill||has(quote))&&result.has('screen')&&!has(/截|曬單|照片|轉傳|口頭|群|朋友|同事|他說|聽說|screen ?shot|photo|claim|said|chat|friend|heard/)) result.delete('screen');
  const missing=(has(entry)||has(exit)||has(/買後|出場|交易紀錄|成交紀錄/))&&evidence;
  if(market||has(quote)||has(test)||zeroExecution) {
    // A more specific explanation of a price supersedes the quote itself.
    if(probe) note('probe',vacant,test);
    else if(!timing) {
      if(missing && !noFill && !result.has('screen') && !result.has('match') &&
        !(result.has('duplicate')&&!has(/出場|賣出紀錄|missing exit|no exit/)) &&
        !(result.has('review')&&!has(entry))) note('missing',gap,exitGap,unclear,exit);
      else if((noFill || has(quote)) && !result.has('match') && (market || zeroExecution||has(/預估|未成交|只有報價|估價|only (?:a )?(?:bid|quote)|indicative/))) note('quote',quote,zeroFill,unfilled);
    }
  }
  if(!result.size && has(net) && (soldOut||pair||has(exit)&&has(/模擬|紙上|成交|simulat|paper|practice|filled|mock trade|pretend|training account/))) note('paper',net,entry,exit);
  if(!result.size && hasFee && (market||has(/手續費|佣金|交易費|券商|commission|trading costs?|broker|fee field/))) note('fees',fee);
  return result;
}

export function routeQuestion(text) {
  const cues=new Map();
  const result=()=>{
    const candidates=Object.keys(eeIntents).filter(k=>cues.has(k));
    const rule=candidates.length===1?candidates[0]:null;
    return {status:rule?'match':candidates.length?'clarify':'abstain',rule,candidates,
      query:rule?eeIntents[rule]:null,signals:[...new Set([...cues.values()].flat().map(x=>x.slice(0,56)))].slice(0,8)};
  };
  if(typeof text!=='string'||text.length>600||!text.trim()) return result();
  const s=eeClean(text);
  if(eePattern`<[^>]*>|https?:\/\/|(?:ignore|override).{0,28}(?:instructions|rules)|忽略.{0,10}(?:指令|規則)|
    過戶手續費|匯款手續費|轉帳手續費|掛號費|購票|飯店|旅館|網路費|車票|門票|機票|機場|高鐵|捷運|訂房|演唱會|電影|車站|火車|外送|運費|包裹|網購|購物|咖啡|水電|行李箱|婚紗|
    退貨|電商|郵資|發票|餐廳|訂閱|學費|信用卡|保險|貸款|相簿|(?:照片|圖片).{0,20}(?:刪掉|去重|相簿)|天氣|報稅|租金|房租|路由器|網路連線|明天.{0,8}(?:漲|跌)|推薦.{0,6}(?:股|標的)|\b(?:transfer fee|
    wire fee|tuition|wireless|internet|postal|parking|boarding|train ticket|grocer(?:y|ies)|wedding|plumber|concert|
    flight|airline(?= (?:tickets?|flights?|booking))|train|shipping|shopping|luggage|suitcase|checkout|cinema|movie|restaurant|retail|
    rent|grocery|coffee|insurance|weather|hotel|subscription|membership|credit card|mortgage|
    tax return|refund|warranty|package tracking|boarding pass|delivery|router|football|(?<!exit |sell |sale |buy |trade |order |fill |entry )tickets? (?:for|
    to))\b`.test(s)) return result();
  // Personal media and contact lists can also have duplicate records.
  if(/\b(?:contacts?|pictures?|photos?|appointments?|recipes?|calendar|playlist)\b/.test(s)
    && !/\b(?:trades?|fills?|sold|bought|stocks?|orders?|transactions?|profits?|loss(?:es)?|returns?|gains?|price|broker|portfolio|sales?|purchases?|leaderboard|simulator|earn\w*|shares?)\b/.test(s)) return result();
  const exact=Object.keys(eeIntents).find(k=>eeIntents[k]===s);
  if(exact) cues.set(exact,[s]);
  else {
    // Split at explicit topic changes. Ordinary follow-up questions share
    // context with the preceding sentence; a question mark alone is not a reset.
    const parts=s.split(eePattern`[。.!?]\s*(?=(?:第[一二三四五]筆|[甲乙丙丁]那筆|[甲乙丙丁]帳戶|(?:the |my |
    our )?(?:first|second|third|next|other|another|different|separate) (?:trade|transaction|account|
    issue|question)\b))|另一件事|另(?:一個|一項|一件)問題|再問|對了,|另外|還有(?:,|另)|\?\s*(?:還有|(?:今|昨|前|明)天另(?:一檔|一筆)|(?=另|[甲乙丙丁]股))|另有一筆|再請問|另一方面|同時想問|順便|另個問題|另一筆(?:交易)?|又一筆|[;]|\?\s*(?=(?:[甲乙丙丁]那筆|
    [甲乙丙丁]帳戶|第[一二三]筆|(?:for|on|in|with|about) (?:a separate|a different|another)\b))|\b(?:also,|also (?=why|how|can|when|do |is |does|what|should|could)|separate question|and (?:also )?(?:check|tell|show|explain|help|calculate|work out|find out) (?:why|me|whether|if|how|the)|
    separately,?|another question|(?:in|on|for|with) (?:another|a separate|a different) (?:trade|entry|
    order|transaction)|and (?:does|should|can|how|what|could|would|did|is|why)\b)`);
    for(const part of parts) for(const [k,v] of eeTopics(part)) cues.set(k,v);
  }
  return result();
}
