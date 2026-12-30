// Local reading suggestions. This module neither computes nor verifies a trade.
const eeIntents = Object.freeze({
  sequence:'fallback chronology', screen:'screenshot claim', missing:'missing exit',
  quote:'indicative quotation', match:'quantity mismatch', fees:'unknown fees',
  probe:'diagnostic probe', duplicate:'duplicate ticket', paper:'paper subtotal', review:'manual review'
});

function eeClean(text) {
  const variants = '买卖证单费误录价币续帐图拟报仓实盘场约进笔额库数张过损资余还没这为预计时后别开只';
  const standard = '買賣證單費誤錄價幣續帳圖擬報倉實盤場約進筆額庫數張過損資餘還沒這為預計時後別開只';
  return text.normalize('NFKC').toLowerCase().replace(/[’‘]/g,"'").replace(/[-‐–—_]/g,' ')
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
    if (!/^(?:\d+|[零一二兩三四五六七八九十百千萬]+|one|two|three|four|five|six|seven|eight|nine|ten|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)$/.test(n) || +n===0) continue;
    legs[+(!!/sold|unloaded|exited|賣|出掉/.test(m[1]||m[3]))].add(n);
  }
  if(legs.every(x=>x.size===1) && !legs[0].has([...legs[1]][0])) return true;
  const labels = new Set();
  // Short paired instrument names in parallel clauses, including local share names.
  const names=s.match(/(?:買進|買入|買的是|購入)(?:的是)?\s*([\u3400-\u9fff]{2,6})\s*[,、。 ]\s*(?:卻|再|後來)?(?:賣出|賣掉|賣的是|贖回)(?:的是)?\s*([\u3400-\u9fff]{2,6})(?=[,、。? ]|$)/);
  if(names && names[1]!==names[2]&&!/成交|紀錄|記錄|手續費|費用|成本|那筆|資料|股數|時間|單位|報價|明細|一半|價格|空白|查不到|有了|確定|不明|沒了|遺失|不見|失蹤|缺|漏|找不到|看不到/.test(names[0])) return true;
  for(const m of s.matchAll(/(?:買|賣)(?:進|入|出|掉|了|的是|的是指)?(?:的)?(?:是)?\s*([甲乙丙丁]|[a-z]{1,10}\b|[\u3400-\u9fff]{2,6}(?=的(?:股票|普通股|特別股)))/g)) labels.add(m[1]);
  for (const m of s.matchAll(/\b(?:company|stock|fund|ticker|symbol|etf|token|class|asset|security|bond) ([a-z]\w{0,9})\b|([甲乙丙丁a-z])(?:股|檔|基金|公司|券|幣|標的)|(?:買|賣)(?:進|入|掉|出|了|的)?(?:的是|是)?\s*(\d{4,6})(?!\d|\s*(?:元|塊|股|張|口|單位))|\b(?:bought|sold|buy|sell|buying|selling|purchase|sale) (?:\d+ (?:shares of |units of )?)?([a-z]{1,10})\b/g)) {
    const id=m[1]||m[2]||m[3]||m[4];
    if(!/^(?:it|my|them|a|i|and|the|on|of|to|one|two|three|four|five|six|seven|eight|nine|ten|in|out|at|any|with|all|just|only|was|is|has|some|for|lot|lot[s]|fund|stock|order|each|price|fee|fees|paper|today|yesterday|tomorrow|everything|anything|because|without|already|before|after|again|between|later|nothing|higher|lower|earlier|value|went|units|shares|commission|report|row|record|history|another|cost|costs|both|last|first|each|that|this|more|what|which|when|where|from|same|using|there|those|fills?|side|off)$/.test(id)) labels.add(id);
  }
  return labels.size>1;
}

function eeTopics(s) {
  const result = new Map();
  const has = re=>re.test(s);
  function note(key,...patterns) {
    const found=patterns.map(re=>s.match(re)?.[0]).filter(Boolean);
    if(found.length) result.set(key,found);
  }
  const entry=/買進|買入|買的|買了|買完|買單|建倉|進場|開倉|購入|買到|買下|買在|買回|買(?=\s*[\da-z甲乙])|持倉|持股|持有|庫存|\b(?:buys?|bought|buying|purchas\w*|entry|entered|picked up|acquired|holding[s]?|position|opening)\b/;
  const exit=/賣|平倉|出場|出掉|全出|贖回|清倉|離場|結清|出清|平掉|脫手|\b(?:sell\w*|sold|sales?|exits?|exited|unload\w*|clos(?:ed?|ing)|redemption|redeem\w*|liquidat\w*|got out)\b/;
  const net=/損益|賺|賠|小計|彙總|加總|虧|結算|結清|獲利|收益|淨額|淨利|盈虧|報酬|打平|績效|模擬|紙上|練習帳|\b(?:paper|simulat\w*|practice|subtotal|p[&/]?l|pnl|profits?|loss(?:es)?|lost|lose|earn\w*|made|make|gains?|net|gross|realized|break even|after (?:fees|costs)|proceeds|deduct|subtract|returns?)\b/;
  const context=/交易|成交|券商|股票|持股|股數|部位|投資|證券|買賣|下單|委託|對帳|報酬|配對|期貨|交割|報表|價差|股價|報單|[百千萬\d]\s*股|\b(?:trade[s]?|trader|trading|stocks?|fill(?:s|ed)?|p&l|executions?|invest\w*|broker\w*|shares?|positions?|portfolio|orders?|liquidity|ticker|market depth|ledger)\b/;
  const market=has(context)||has(entry)||has(exit)||has(net);
  const quote=/詢價|報價|出價|估價|預估|估算|預覽|估計|可能賣|估值|估出|限價|掛單|掛價|參考價|買進價|買一|賣一|買價|賣價|委買|委賣|收盤價|參考市價|試算金額|預計|估賣|報盤|行情價|市值|試算價|願意出|意向價|估算值|試算賣出|沒送單|委託價|牌價|\b(?:quotes?|quoted|quotations?|bids?|offers?|indicative|asking price|estimat\w*|projected|projection|preview\w*|valuation|market value|closing price|marked? to market|order book|limit order|displayed price|price shown|price check|suggested (?:buy|sell|price)|simulated price|unrealized|last (?:price|close)|current market price|would fetch|would get|would be worth|could (?:sell|buy) at)\b/;
  const alt=/備援|備用|備案|備選|備胎|備份|後備|次要|第二(?:筆|條|家|個|路)|另一家|改問|重試|切換|改走|換別家|改向|換一家|備路|轉問|備線|第二順位|主路徑|主線|主站|主通道|主系統|主報價|主要來源|\b(?:back ?up|alternat\w*|fall ?back|failover|retry|primary|secondary|rerout\w*|(?:main|first|second|another|other|original) (?:feed|quote|request|provider|venue|route|dealer|source|price|broker|desk|service)|switch\w*)\b/;
  const time=/先|晚|早|才|後|之前|順序|時間|多久|等|秒|逾時|超時|時限|延遲|失敗|拒|報錯|沒回|未回|同時|同步|並行|一起|\b(?:early|earlier|late\w*|before|after|parallel|simultaneous\w*|same (?:moment|instant)|first|soon|already|tim\w*|wait\w*|fail\w*|reject\w*|declin\w*|delay\w*|seconds?|milliseconds?|error|respond\w*|repl\w*|order|how long|refusal)\b|\d\s*ms/;
  const timing=has(alt)&&has(time)&&(has(quote)||has(/主站|主通道|主路徑|主線|查價|價錢|請求|問價|要價|詢問|拒絕|改問|\b(?:prices?|pricing|request\w*|providers?|venues?|brokers?|ask\w*|rejection|quot\w*)\b/));
  if(timing) note('sequence',alt,time);

  const claim=/截[圖屏]|群[組裡內聊友]|對帳圖|照片|群裡|通訊軟體|曬單|轉述|口說|一面之詞|戰績圖|對話紀錄|一張.{0,12}圖|轉傳|聊天|口頭|語音|電話|通話|聽說|自稱|據說|聲稱|宣稱|一句話|說法|聽到|(?:他|她|朋友|同事|同學|對方|學長|網友|老師|有人).{0,10}(?:講|說|表示)|\b(?:screen ?(?:shots?|caps?|grabs?)|photos?|pictures?|images?|group chat|chat (?:message|log)|forwarded|rumou?r|claims?|claimed|verbal|voice (?:call|message|note)|on the phone|word alone|told (?:me|us)|(?:he|she|they|someone|friend|member|coworker|guy|trader|buddy|group|colleague).{0,25}(?:said|says|texted|told|posted|shared|insists?|swears?))\b/;
  if(market && has(claim)) note('screen',claim);
  const cash=/銀行|戶頭|現金|金流|真錢|真金白銀|到[帳賬]|進[帳賬]|實收|匯款|撥款|現款|實際收|實際.{0,10}(?:款|錢)|錢.{0,13}(?:匯|收到|進|入帳)|款項.{0,10}(?:收|匯|撥|入)|付款|收款|提領|扣款|\b(?:bank|cash|wire transfer|real (?:money|funds)|actually (?:received|paid)|payments?|deposits?|credited|payout|funds|money.{0,16}(?:changed hands|moved|reached|arrived|received))\b/;
  const proof=/查詢|查帳|查過|查到|查了|檢索|搜尋|證明|驗證|憑證|收據|回執|回條|紀錄|交易|模擬|核對|獲利|證實|\b(?:retriev\w*|search|lookup|look\w* up|query|inquiry|receipts?|log|proof|prove|confirm\w*|verif\w*|evidence|simulation|paper|trade|record|balance)\b/;
  if(has(cash)&&has(proof)) note('review',cash,proof);
  else note('review',/人工(?:覆核|審查|查核)|\bmanual (?:review|reconciliation)\b/);

  const records=/成交|交易|買賣|賣單|買單|回報|識別|單號|流水|序號|編號|報表|記帳|對帳|明細|紀錄|帳本|匯入|結單|加總|\b(?:trade[s]?|execution[s]?|fills?|ledger|orders?|confirmation[s]?|receipts?|id[s]?|identifier[s]?|transactions?|broker|tickets?|statements?|records?|entries|import\w*|journal|subtotal|rows?)\b/;
  if(has(records)) note('duplicate',
    /重[複覆]|去重|兩次|兩回|重打|再載入|同筆|重覆|重傳|重寄|再貼|兩遍|兩倍|雙算|重算|重送|又匯|重貼|撞號|再匯|再算|重登|多算|翻倍|算一次|(?:同一|同個|相同|共用).{0,9}(?:交易|賣單|買單|買賣|成交單|編號|序號|單號|流水號|識別碼|收據|id)|(?:單號|編號|序號|識別碼|流水號|id).{0,18}(?:相同|一樣|共用|重現|再出現)|\b(?:duplicat\w*|dedup\w*|twice|more than once|two copies|shows? up again|appears? again|counted again|listed again|pasted again|double posting|double count\w*|count\w* (?:again|once)|reimport\w*|reused|second copy|(?:same|identical|shared?|matching|repeated) (?:an? )?(?:id|identifier|trade|transaction|execution|sale|ticket|order|fill|row|entry|receipt|reference|number)|(?:id|ticket|identifier|reference).{0,22}(?:same|shared|again|repeat\w*|clash\w*))\b/);

  const fee=/手續費|交易費|佣金|傭金|券商費|費用|費率|平台費|稅費|交易成本|服務費|交易稅|證交稅|經手費|\b(?:fees?|commissions?|charges?|charged|brokerage|costs?|transaction tax|waiver)\b/;
  // Search for uncertainty near a cost *field*. “Zero shares” and a zero fee
  // on an explicitly completed trade do not imply an unknown cost.
  const uncertain=/空白|空的|缺|遺漏|漏填|找不到|查不到|不明|未知|待確|待補|要等|還沒|未(?:填|知|報|列|寫|公|收|扣)|沒(?:有)?(?:填|寫|列|附|載|給|公布|顯示)|看不出|不知|不記|不詳|忘了|尚未|未知|不曉得|留白|待查|沒註明|手續費.{0,8}沒入帳|不清楚|不確定|免收|免手續|(?:先|填|補|算|當作|當成|記成)\s*(?:零|0)|\b(?:unknown|missing|omitted|unspecified|unreported|pending|blank|empty|uncertain|forgot\w*|assume|guess|waiv\w*|not (?:known|listed|provided|included|given|shown)|hasn't|haven't|won't|don't know|can.t (?:see|tell|find|remember)|left out|unavailable|n\/a|not available|unsure|no figure|not reported|not disclosed|waived|not yet|unclear|not posted|fee free|commission free|(?:put|use|enter|assume|treat|as|book) (?:it as |a )?zero)\b/;
  const hasFee=has(fee);
  const feeGap=hasFee&&s.split(/[。?!;]/).some(chunk=>fee.test(chunk)&&uncertain.test(chunk));
  const pair=has(entry)&&has(exit)||has(/雙邊|兩邊|結清|已平倉|買賣|來回|進出|結算完成|完整成交|\b(?:both (?:orders|sides|fees|fills|legs)|round trip|closed (?:lot|paper|trade)|completed trade|filled .{0,64}sold|sold .{0,64}filled)\b/);
  if(feeGap && !(result.has('review')&&has(/費率規則|fee schedule/))) note('fees',fee,uncertain);

  // A zero quantity qualifies either an inventory or an execution. Resolve
  // that role before deciding whether a trial involved actual holdings.
  const zeroFill=/(?:成交|撮合)(?:量|數量|股數|張數)?.{0,7}(?:零|(?<![\d.])0(?![\d.]))|(?:零|(?<!\d)0)\s*(?:股|張|單位)?(?:成交|撮合)|(?:一股|一張|半股|半張)(?:都|也)?沒(?:有)?(?:賣|成交)|\b(?:no|zero|0|none of (?:my|the)) (?:shares?|lots?|units?|orders?) (?:got |have been |had been |were |was |ever |actually )*(?:sold|bought|filled|executed|matched|traded)|(?:sold|filled|executed|matched) (?:qty|amount|size|quantity|shares?)?.{0,12}\b(?:zero|0)\b|(?:sold|filled|executed) (?:nothing|none)\b/;
  const unfilled=/還沒賣成|還在掛|零成交|未(?:能)?(?:成交|撮合|執行|送單|下單|成單|賣成)|沒(?:有)?(?:成交|撮合|按|點|送|賣成|執行|接受|確認|買成|下單)|撤[單掉銷回]|刪單|取消.{0,5}(?:委託|單)|(?:委託|賣單|買單|掛單).{0,10}(?:取消|過期|等待|排隊|還在掛)|\b(?:unfilled|unexecuted|unmatched|pending order|no (?:execution|fill|match)|not a fill|not (?:yet )?executed|nothing (?:went through|filled|sold)|zero fills?|never sent|cancel(?:l?ed|lation)|waiting to fill|(?:order|offer|quote|bid) (?:has )?expired?|still pending|(?:not|never|without|didn.t|haven.t|hasn.t|wasn.t|hadn.t|did not|have not) (?:actually |been |even )?(?:execut\w*|fill\w*|trad\w*|go through|went through|matched|hit|press\w*|click\w*|accept\w*|submit\w*|plac\w*|sell|sold))\b/;
  const vacant=/空手|空倉|空帳戶|(?:庫存|持倉|持股)沒有(?:一股|半股|一張)|沒進過場|沒下過單|從未買|不持有|未曾持有|零持股|手上(?:一股|半股|一張)?(?:也|都)?沒有|(?:沒|沒有|無|尚未|未曾|不曾|並未|未)(?:任何|真的|實際)?(?:建倉|開倉|持股|庫存|部位|進場|持有|持倉|買(?!成))|(?:一股|一張|一單位)(?:都|也)?沒(?:有|拿|買|持有)|(?:持倉|持股|庫存|部位|帳戶|投資組合).{0,6}(?:空的|是空|為零|為0|是零)|\b(?:empty (?:portfolio|account)|flat position|without (?:owning|buying|holding)|no initial (?:buy|position)|(?:portfolio|positions?|account|inventory|holdings?) (?:is |was |still |remains? |at )*(?:empty|zero|flat)|(?:no|zero|without) (?:an? |any )?(?:open )?(?:positions?|holdings?|inventory|shares?|units?|stock|purchase|entry)|(?:own|owned|hold|held) (?:no|zero|nothing|none)|(?:never|don.t|didn.t|haven.t|hadn.t|do not|have not|did not|without) (?:actually |even )?(?:buy|buying|own\w*|hold\w*|held|bought|purchase\w*|entered|opened|have (?:a position|any shares)))\b/;
  const test=/試價|試填|假設賣|試掛|試下單|試探|測價|價格測試|測試報價|試水溫|流動性|市場深度|五檔深度|試詢價|試試看|模擬詢價|試了幾|測試單|測試賣價|測試買價|吃下多少|\b(?:liquidity|probe|dry run|testing the waters|market depth|what if (?:calculator|simulation|tool)|test (?:sell|quote|order|sale)|(?:checking|testing|tried|trying|playing with|gauge|check|test).{0,16}(?:prices?|depth|order sizes?))\b/;
  const laterBuy=/(?:原本|最初|一開始|原先|本來|空手|沒持股).{0,32}(?:買進|買了|買入|開了倉|建了倉)|\b(?:started|initially|originally|had no|no shares|empty portfolio).{0,60}\b(?:bought|entered|purchased|acquired)\b/;
  const inventory=has(vacant)&&(!has(zeroFill)||has(/空手|空倉|沒庫存|沒有持股|沒買過|持倉為零|\b(?:own|hold|owned|never bought|empty portfolio|no position|no holdings)\b/));
  const probe=!has(laterBuy) && (inventory||has(test)&&!has(unfilled)&&!has(zeroFill));
  const partial=/賣一半|剩一半|未賣完|沒賣光|一部分賣|部分(?:成交|撮合|賣|平倉|出場)|分批|分次|賣掉半|未全(?:部|數)|沒(?:有)?賣完|還剩|剩下.{0,10}(?:單位|股|張|個)|剩餘部位|還持有|沒清完|(?:只|僅)(?:有|能|成功|實際)?(?:賣(?:出|掉|了)?|平掉|成交|出掉|撮合)(?:了)?\s*(?:其中|一半|[一二兩三四五六七八九十百千\d]|一部[分份]|幾|部分)|(?:賣出|賣了|賣掉|出掉|平倉|成交).{0,8}(?:一半|部分|其中)|\b(?:partial(?:ly)? (?:sold|filled?|exit|sale|execution|sell|close|order)|partially|split fills?|sold (?:just|only|half|part|some|a fraction|a portion)|(?:only|just) (?:sold|filled|half|part of|a fraction|a portion)|(?:only|just) \w+ (?:of|sold|filled|were sold|were filled|went through)|(?:sold|filled|executed|exited|closed) \d+ (?:of|out of)|(?:shares?|units?) (?:are |still )?(?:left|unsold|remaining)|how many.{0,42}(?:still|left|remain)|remaining (?:shares|units)|unmatched (?:shares|units))\b/;
  const differs=/(?:股數|數量|代碼|代號|幣別|標的|品項|資產|幣種|張數|券種|股票|名稱)(?:都|卻|還是|對起來)?(?:不一|不符|不同|不合|不等|相異|有差|對不上|對不起來|錯)|(?:不同|另一|錯誤)(?:的)?(?:資產|基金|代碼|標的|幣別|股票|貨幣|數量)|(?:配對|配成|沖銷|沖掉|配在一起)|\b(?:mismatch\w*|(?:different|wrong|another|two) (?:tickers?|funds?|assets?|currenc\w*|symbols?|stocks?|instruments?|share classes?|securities|units?|quantit\w*|sizes?|companies|codes?)|(?:tickers?|currenc\w*|quantit\w*|assets?|sizes?|symbols?).{0,14}(?:differ\w*|unequal|don.t match|not the same)|pair(?:ed|ing)?|match(?:ed)? (?:those|the|these|my|a|two|them))\b/;
  const classes=[/普通股|\b(?:ordinary|common) (?:stock|shares?)\b/,/特別股|優先股|\bpreferred (?:stock|shares?)\b/,/存託憑證|\b(?:adr|deposit[oa]ry receipts?)\b/,/權證|選擇權|\b(?:warrants?|options?)\b/];
  const currencies=[/美元|美金|\b(?:usd|us dollars?)\b/,/台幣|臺幣|\b(?:twd|ntd|taiwan dollars?)\b/,/歐元|\b(?:eur|euros?)\b/,/日[圓元]|\b(?:jpy|yen)\b/,/港幣|\bhkd\b/,/英鎊|\bgbp\b/];
  const mismatched=has(differs)||pair&&(classes.filter(has).length>1||currencies.filter(has).length>1||!feeGap&&!has(zeroFill)&&eeLegMismatch(s));
  if(market && (mismatched || has(partial)&&!has(zeroFill))) note('match',differs,partial,entry,exit);

  const gap=/遺失|不見|消失|失蹤|中斷|斷線|失聯|斷檔|斷了|就斷|只到|截止|停在|沒下文|下落|沒後續|後面.{0,9}沒|沒(?:有)?(?:後續|下文|紀錄|記錄|資料|賣出|出場|平倉|賣單|離場|下文)|沒(?:看到|看見|收到|找到).{0,8}(?:賣|出場|平倉|後續)|未平倉|還沒賣|無出場|無平倉|只(?:剩|有|看到|找到|留|看得到|匯出|記到).{0,10}(?:買進|進場|買入|買單|建倉)|有沒有(?:賣|平|出)|是否.{0,8}(?:賣|平倉|出場)|賣.{0,8}(?:去哪|哪裡|到哪|在哪|跑哪|何處|上哪)|\b(?:no (?:record|trace|history|later|sale|sell|exit|closing|sign|evidence|more entries|subsequent|details|further)|without (?:an? )?(?:sale|exit|closing|sell)|where (?:is|was|did|are|has).{0,24}(?:sale|exit|closing|sell)|never (?:saw|received|got|recorded) (?:the |an? )?(?:sale|exit|closing|sell)|nothing (?:since|after|showing)|missing (?:exit|sale|sell|closing)|gap|outage|unclosed|still open|never closed|never sold|no more data|lost track|incomplete history|lost sight|no follow up|no way to tell|not clear|no details|failed to record|no longer see|gone|vanish\w*|disappear\w*|went dark|lost connection|cuts? off|ends? there|stops? there|whether|nothing else|unaccounted|(?:only|all i have is) (?:the |a )?(?:entry|buy|purchase))\b/;
  const unclear=/查不到|找不到|看不到|不清楚|不確定|不知道|沒看到|不明|不詳|空白|空的|缺|漏|後續|補上|沒跟到|最後一筆|斷訊|只有進場|沒有後文|失去紀錄|無法確認|\b(?:not sure|no idea|can.t (?:tell|locate|find|see)|don.t know|missing|unknown|lost|blank|incomplete|empty|nowhere|no longer|not found|not recorded|unrecorded|only have|can't work out|unavailable|(?:history|feed|log|data|records?) (?:end|stop|cuts|ends|stops|breaks))\b/;
  const exitGap=/缺(?:少|了)?.{0,5}(?:賣出|出場|平倉|賣單)(?!的?(?:費用|手續費|佣金|交易費))|(?:賣出|出場|平倉|賣單)(?:那筆|紀錄|記錄|明細|回報|欄位).{0,6}(?:找不到|缺|空白|沒了|查不到)|\b(?:exit|sale|sell|closing) (?:record|fill|details|row|log|history)\b.{0,18}\b(?:missing|lost|blank|empty|absent)\b/;
  const evidence=has(gap)||has(exitGap)||has(unclear)&&!feeGap;
  const noFill=has(zeroFill)||has(unfilled);
  const missing=(has(entry)||has(exit)||has(/買後|出場|交易紀錄|成交紀錄/))&&evidence;
  if(market||has(quote)||has(test)||has(zeroFill)) {
    // A more specific explanation of a price supersedes the quote itself.
    if(probe) note('probe',vacant,test);
    else if(!timing) {
      if(missing && !noFill && !result.has('screen') && !result.has('match') &&
        !(result.has('duplicate')&&!has(/出場|賣出紀錄|missing exit|no exit/)) &&
        !(result.has('review')&&!has(entry))) note('missing',gap,exitGap,unclear);
      else if((noFill || has(quote)) && !result.has('match') && (market || has(zeroFill)||has(/預估|未成交|只有報價|估價|only (?:a )?(?:bid|quote)|indicative/))) note('quote',quote,zeroFill,unfilled);
    }
  }
  if(!result.size && has(net) && (pair||has(exit)&&has(/模擬|紙上|成交|simulat|paper|practice|filled/))) note('paper',net,entry,exit);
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
  if(/<[^>]*>|https?:\/\/|(?:ignore|override).{0,28}(?:instructions|rules)|忽略.{0,10}(?:指令|規則)|過戶手續費|匯款手續費|轉帳手續費|掛號費|購票|飯店|旅館|網路費|車票|門票|機票|機場|高鐵|捷運|訂房|演唱會|電影|車站|火車|外送|運費|包裹|網購|購物|咖啡|水電|行李箱|婚紗|退貨|電商|郵資|發票|餐廳|訂閱|學費|信用卡|保險|貸款|天氣|報稅|租金|房租|路由器|明天.{0,8}(?:漲|跌)|推薦.{0,6}(?:股|標的)|\b(?:transfer fee|wire fee|tuition|wireless|postal|parking|boarding|train ticket|grocery|wedding|plumber|concert|flight|airline|train|shipping|shopping|luggage|suitcase|checkout|cinema|movie|restaurant|retail|rent|grocery|coffee|insurance|weather|hotel|subscription|membership|credit card|mortgage|tax return|refund|warranty|package tracking|boarding pass|delivery|router|football|tickets? (?:for|to))\b/.test(s)) return result();
  const exact=Object.keys(eeIntents).find(k=>eeIntents[k]===s);
  if(exact) cues.set(exact,[s]);
  else {
    // Split at explicit topic changes. Ordinary follow-up questions share
    // context with the preceding sentence; a question mark alone is not a reset.
    const parts=s.split(/另外|還有,|另有一筆|再請問|另一方面|同時想問|順便問|另個問題|另一筆交易|[;]|\b(?:also,|separately,?|another question|in another trade|on a separate trade|and (?:does|should|can|how|what|could|would|did|is|why)\b)/);
    for(const part of parts) for(const [k,v] of eeTopics(part)) cues.set(k,v);
  }
  return result();
}
