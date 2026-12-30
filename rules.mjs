// One synthetic lot at a time. Never accepts cash evidence or performs trading.
const digits = x => Number.isSafeInteger(x) && x >= 0 && x <= 1e10;
const id = x => typeof x === 'string' && /^[A-Z0-9_-]{1,32}$/.test(x);
const shape = x => x && typeof x === 'object' && !Array.isArray(x);
const gate = (rule, fields = {}) => ({rule, paperCents: null, ...fields});
const refs = e => [e?.lot,e?.buy?.ticket,e?.primary?.ticket,e?.exit?.ticket,e?.fill?.ticket];

// Existing exercises retain their original timing convention. For a versioned
// run, the caller supplies the verified clause. This pure function does no I/O.
export function audit(events, policy = {fallbackWindowMs:2000}) {
  if (!Array.isArray(events)) throw new TypeError('An array of synthetic case records is required');
  const windowMs = policy?.fallbackWindowMs;
  if (!Number.isSafeInteger(windowMs) || windowMs < 1 || windowMs > 60_000)
    throw new TypeError('Invalid fallback window');
  const counts = new Map();
  // Quarantine both copies. A duplicate must never win just by appearing first.
  for (const e of events) {
    for (const key of refs(e)) {
      if (id(key)) counts.set(key,(counts.get(key)||0)+1);
    }
  }
  const rows = events.map(e => {
    if (!shape(e) || !id(e.lot) || typeof e.note !== 'string' || !e.note.trim()) return gate('review');
    if (refs(e).some(k=>counts.get(k)>1)) return gate('duplicate');
    if (e.mode === 'claim') return gate('screen');
    if (e.mode === 'probe') return gate('probe');
    if (e.mode !== 'paper') return gate('review');
    const {buy:b,exit:s}=e;
    if (!shape(b) || b.lotId!==e.lot || b.kind!=='fill' || b.side!=='buy' || !id(b.ticket) || !b.ticket.startsWith('B-') || !id(b.asset) ||
        !digits(b.qty) || !b.qty || !digits(b.at) || !digits(b.amount) || !b.amount || b.currency!=='USD') return gate('review');
    if (s===null) return gate('missing');
    if (!shape(s) || s.lotId!==e.lot || s.side!=='sell' || !id(s.ticket) || !digits(s.at) || s.at<=b.at) return gate('review');
    if (!digits(s.amount) || !s.amount) return gate('review');
    if (b.asset!==s.asset || b.qty!==s.qty || b.currency!==s.currency) return gate('match');
    let sold=s;
    if (s.route==='fallback') {
      const f=e.primary;
      if (!shape(f) || f.lotId!==e.lot || f.result!=='no-route' || f.asset!==b.asset || f.qty!==b.qty || f.currency!==b.currency ||
          (f.ticket != null && !id(f.ticket)) ||
          !digits(f.at) || f.at<=b.at || !digits(s.requested) || s.requested>s.at) return gate('review');
      const delta=s.requested-f.at;
      if (delta<=0 || delta>windowMs) return gate('sequence',{delta});
      if (s.kind!=='quote' || !s.ticket.startsWith('Q-')) return gate('review');
      if (e.fill==null) return gate('quote');
      sold=e.fill;
      if (!shape(sold) || sold.quoteId!==s.ticket || sold.lotId!==e.lot || sold.side!=='sell' ||
          sold.route!==s.route || !digits(sold.at) || sold.at<=s.at) return gate('review');
      if (!digits(sold.amount) || !sold.amount) return gate('review');
      if (sold.asset!==b.asset || sold.qty!==b.qty || sold.currency!==b.currency) return gate('match');
    } else if (s.route!=='primary' || e.primary!=null || e.fill!=null) return gate('review');
    if (sold.kind==='quote') return gate('quote');
    if (sold.kind!=='fill' || !id(sold.ticket) || !sold.ticket.startsWith('S-')) return gate('review');
    if (!digits(b.fee) || !digits(sold.fee)) return gate('fees');
    return gate('paper',{paperCents:sold.amount-b.amount-b.fee-sold.fee});
  });
  return {rows, subtotal:rows.reduce((c,r)=>c+(r.paperCents??0),0),
          counted:rows.filter(r=>r.paperCents!==null).length};
}
