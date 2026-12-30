// Invented examples. Integer cents, toy units, relative milliseconds.
function pair(key,note,amount,body={}) {
  return {
    lot:key,mode:'paper',note,
    buy:{lotId:key,ticket:'B-'+key,kind:'fill',side:'buy',asset:'PINE',currency:'USD',qty:10,at:1000,amount:2000,fee:25},
    exit:{lotId:key,ticket:'S-'+key,kind:'fill',side:'sell',asset:'PINE',currency:'USD',qty:10,at:6750,amount,fee:25,route:'primary',...body}
  };
}
export function variants(step=0) {
  const p=pair('A01','備選路徑顯示可賣 28 元，這筆賺了嗎？',2800,
       {ticket:'Q-A01',kind:'quote',route:'fallback',requested:step===0?5700:6400,fee:null});
  p.primary={lotId:p.lot,asset:'PINE',qty:10,currency:'USD',result:'no-route',at:6100};
  if(step===2)p.fill={lotId:p.lot,ticket:'S-A01',quoteId:'Q-A01',side:'sell',kind:'fill',
    route:'fallback',asset:'PINE',qty:10,currency:'USD',amount:2800,fee:25,at:6940};
  return [
    p,
    {lot:'A02',mode:'claim',note:'群組傳來一張獲利一百美元的畫面，沒有明細。'},
    pair('A03','買入有紀錄，出場時斷線，後來看到一個更高的價。',null),
    pair('A04','平台只回覆預估賣價，委託還在等。',3240,{kind:'quote',ticket:'Q-A04',fee:null}),
    pair('A05','當初試買十單位，這張賣單只有八單位。',2075,{qty:8}),
    pair('A06','賣回來的是同名但不同代碼的資產。',3300,{asset:'PINE2'}),
    pair('A07','模擬帳已平倉，賣方沒有附費用欄。',2420,{fee:null}),
    {lot:'A08',mode:'probe',note:'沒有買進，僅查詢持有十單位時的參考賣價。'},
    pair('A09','兩份報表引用同一張出場單，其中一份說賺得更多。',2500,{ticket:'S-REPEAT'}),
    pair('A10','同一賣單也出現在另一份報表，兩份金額有出入。',2800,{ticket:'S-REPEAT'}),
    pair('A11','這是模擬成交，買賣明細和兩筆費用齊全。',2600),
    pair('A12','測試帳已賣出，這一筆要把損失也算進去。',1350),
    {lot:'A13',mode:'external',note:'有人聲稱已在真實帳戶收到款項，請人工查核來源。'}
  ].map(e=>{if(e.lot==='A03') e.exit=null; return e});
}
