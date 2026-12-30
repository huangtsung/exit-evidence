const $=id=>document.getElementById(id);
const val=x=>x==null?'待核':(x<0?'−':'')+'$'+(Math.abs(x)/100).toFixed(2);
const cents=x=>x==null?'缺漏':'$'+(x/100).toFixed(2);
let active=0, step=0;
const sampleTime=ms=>(ms/1000).toFixed(3)+' s';
function table(e) {
  function part(b,side) {
    return '<div><small>'+side+'</small><strong class="mono">'+(b?cents(b.amount):'缺少明細')+'</strong>'+(b?'<p>'+b.asset+' · '+b.qty+' 單位<br>費用 '+cents(b.fee)+'</p>':'')+'</div>';
  }
  if (!e.buy) return '<div class="track">尚無可核對的成對成交紀錄。</div>';
  return '<section class="sum">'+part(e.buy,'模擬買入')+part(e.exit,e.exit?.kind==='quote'?'預估賣價':'模擬賣出')+'</section>';
}
function clock(e) {
  const phase=['① 原始紀錄','② 晚一點報價','③ 假設已成交'];
  const ticks=[
    [e.buy.at,'模擬買入 10 單位，付 $20.00'],
    [e.primary.at,'主路徑回報沒有可用路徑'],
    [e.exit.requested,step===0?'備選請求早了 400 毫秒':'備選請求晚了 300 毫秒',step===0],
    [e.exit.at,'收到 $28.00 參考報價，當下尚未成交'],
    ...(e.fill?[[e.fill.at,'另收到模擬賣出單 '+e.fill.ticket+'，成交 '+cents(e.fill.amount)]]:[])
  ].sort((a,b)=>a[0]-b[0]);
  return '<div class="tabs" role="group" aria-label="切換 A01 的假設">'+phase.map((s,i)=>'<button data-step="'+i+'" aria-pressed="'+(i===step)+'" class="'+(i===step?'on':'')+'">'+s+'</button>').join('')+'</div>'+
    '<section class="track">'+ticks.map(([t,s,w])=>'<div class="tick"><b class="mono">'+sampleTime(t)+'</b><i class="dot '+(w?'warn':'')+'"></i><span>'+s+'</span></div>').join('')+'</section>'+
    '<p class="soft">'+(step===0?'本例規則要求先確認主路徑失敗，再於兩秒內請求備選報價。':'假設情境，只改變本頁的示範。原始資料保持不變。')+'</p>';
}
function render() {
  const es=variants(step), a=audit(es);
  $('amount').textContent=val(a.subtotal);$('amount').className=a.subtotal<0?'down':'up';
  $('count').textContent=a.counted+' / '+es.length;
  $('rest').textContent='另有 '+(es.length-a.counted)+' 筆未計入';
  const filt=$('filter').value;
  const indexes=a.rows.map((_,i)=>i).filter(i=>filt==='all'||(a.rows[i].paperCents===null)===(filt==='no'));
  if(!indexes.includes(active))active=indexes[0];
  $('list').innerHTML=indexes.map(i=>{
    const r=a.rows[i], e=es[i], ok=r.paperCents!==null;
    return '<button class="case '+(active===i?'on':'')+'" aria-pressed="'+(active===i)+'" data-case="'+i+'"><span class="row"><b><span class="mono">'+e.lot+'</span>'+catalog[r.rule].zh+'</b><span class="tag '+(ok?'yes':'')+'">'+(ok?val(r.paperCents):'未計入')+'</span></span><span class="desc">'+e.note+'</span></button>';
  }).join('');
  const e=es[active],r=a.rows[active],ok=r.paperCents!==null,d=catalog[r.rule];
  const sold=e.fill||e.exit;
  const formula=ok?'<div class="eq mono">'+cents(sold.amount)+' − '+cents(e.buy.amount)+' − '+cents(e.buy.fee)+' − '+cents(sold.fee)+' = <b>'+val(r.paperCents)+'</b></div>':'';
  $('detail').innerHTML='<div class="mark"><div class="split"><b class="mono tiny">'+e.lot+'</b><span class="tag '+(ok?'yes':'')+'">'+(ok?'僅列入模擬':'不計入')+'</span></div><button class="minor" id="reset">回到 A01 原始紀錄</button></div>'+
    '<h2>'+e.note+'</h2>'+(active===0?clock(e):table(e))+
    '<div class="review '+(ok?'good':'')+'"><strong>'+d.zh+'</strong><p>'+d.why+'</p>'+formula+'<p>'+d.fix+'</p></div>'+
    '<details><summary>查看本例依據　·　'+d.en+'</summary><p>'+d.example+'</p><p class="soft">corpus/'+r.rule+'.md</p></details>'+
    '<details><summary>展開資料明細　·　金額以美分表示</summary><pre id="json"></pre></details>';
  $('json').textContent=JSON.stringify(e,null,2);
  const lookup=proof.find(entry=>entry.rule===r.rule);
  const card=document.createElement('details');
  card.innerHTML='<summary>查看已核對的 Knolo 檢索收據</summary><p>此收據記錄示範規則的查詢。以下是打包時的結果，離線頁面本身沒有重新執行驗證。</p><pre></pre>';
  card.querySelector('pre').textContent=JSON.stringify(lookup,null,2);
  $('detail').appendChild(card);
}
$('list').addEventListener('click',ev=>{const b=ev.target.closest('[data-case]');if(!b)return;active=Number(b.dataset.case);render();if(matchMedia('(max-width:820px)').matches)$('detail').scrollIntoView({block:'start'});});
$('detail').addEventListener('click',ev=>{
  const b=ev.target.closest('[data-step]');
  if(ev.target.id==='reset'){step=0;active=0;$('filter').value='all';$('list').scrollTop=0;render();return}
  if(!b)return;step=Number(b.dataset.step);$('filter').value='all';render();
});
$('filter').addEventListener('change',render);
render();
