import {audit} from './rules.mjs';

// Synthetic lots only. A single audit over the entire input preserves cross-row
// duplicate detection. No file I/O and no raw input in diagnostics.
const batchMaxRows = 2000;
const batchMaxBytes = 2 * 1024 * 1024;
const batchColumns = 'lot,mode,asset,qty,currency,buy_id,buy_ms,buy_cents,buy_fee_cents,sell_kind,sell_lot,sell_asset,sell_qty,sell_currency,sell_id,sell_ms,sell_cents,sell_fee_cents'.split(',');
const batchLotFields = new Set(['lot', 'mode', 'note', 'buy', 'primary', 'exit', 'fill']);
const batchEventBase = ['lotId','ticket','asset','qty','currency','at'];
const batchTrade = [...batchEventBase,'kind','side','amount','fee'];
const batchEventFields = {
  buy: new Set(batchTrade),
  primary: new Set([...batchEventBase,'result']),
  exit: new Set([...batchTrade,'route','requested']),
  fill: new Set([...batchTrade,'route','quoteId'])
};

function batchCheck(condition, message) {
  if (!condition) throw new Error(message);
}

function batchJSON(text) {
  let lots;
  try { lots = JSON.parse(text); }
  catch { throw new Error('Invalid JSON. Use an array of synthetic lots.'); }
  batchCheck(Array.isArray(lots), 'Expected a JSON array.');
  batchCheck(lots.length > 0 && lots.length <= batchMaxRows, 'Provide 1–2,000 lots.');

  // JSON.parse would silently keep the last repeated field and round long
  // decimal values. Inspect the already syntax-checked source before use.
  const objects = [];
  const tokens = /("(?:[^"\\]|\\.)*")(\s*:)?|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|[{}[\]]/gu;
  for (const [token, quoted, key] of text.matchAll(tokens)) {
    if (token === '{' || token === '[') {
      batchCheck(objects.length < 3, 'Unexpected nested structure.');
      objects.push(new Set());
    } else if (token === '}' || token === ']') {
      objects.pop();
    } else if (key) {
      const name = JSON.parse(quoted), fields = objects.at(-1);
      batchCheck(!fields.has(name), 'Repeated JSON field.');
      fields.add(name);
    } else if (!quoted) {
      batchCheck(/^\d{1,11}$/.test(token) && Number(token) <= 1e10,
        'Use unsigned integer cents, quantities and milliseconds up to 10000000000.');
    }
  }
  for (const [i, lot] of lots.entries()) {
    const problem = 'Unexpected JSON fields or structure in row ' + (i + 1) + '.';
    batchCheck(lot && typeof lot === 'object' && !Array.isArray(lot), problem);
    for (const [name, value] of Object.entries(lot)) {
      batchCheck(batchLotFields.has(name), problem);
      if (['buy', 'exit', 'primary', 'fill'].includes(name) && value !== null) {
        batchCheck(typeof value === 'object' && !Array.isArray(value), problem);
        for (const [field, scalar] of Object.entries(value)) {
          batchCheck(batchEventFields[name].has(field) && (scalar === null || typeof scalar !== 'object'), problem);
          if (field === 'requested') batchCheck(value.route === 'fallback', problem);
        }
      } else {
        batchCheck(value === null || typeof value === 'string', problem);
      }
    }
    batchCheck(typeof lot.lot === 'string' && typeof lot.mode === 'string', problem);
  }
  return lots;
}

// This intentionally narrow CSV dialect has no free-text columns. Identifiers
// contain no commas, quotes or newlines. Quoting a whole cell is optional.
function batchCSV(text) {
  const lines = text.replace(/\r?\n$/, '').split(/\r?\n/, batchMaxRows + 2);
  batchCheck(lines.length > 1 && lines.length <= batchMaxRows + 1, 'Provide a header and 1–2,000 lots.');
  function cells(line, n) {
    const cols = line.split(',', batchColumns.length + 1);
    batchCheck(cols.length === batchColumns.length, 'Wrong column count on CSV line ' + n + '.');
    return cols.map(s => {
      const v = s.startsWith('"') && s.endsWith('"') && s.length >= 2 ? s.slice(1, -1) : s;
      batchCheck(!/["\r\n]/.test(v), 'Invalid CSV quoting on line ' + n + '.');
      return v;
    });
  }
  batchCheck(cells(lines.shift(), 1).every((v, i) => v === batchColumns[i]),
    'Use the exact header and column order from samples/lots.csv.');
  return lines.map((line, i) => {
    const row = cells(line, i + 2);
    const v = Object.fromEntries(batchColumns.map((k, j) => [k, row[j]]));
    const error = 'Invalid CSV field on line ' + (i + 2) + '.';
    function integer(s) {
      if (s === '') return null;
      batchCheck(/^\d{1,11}$/.test(s) && Number(s) <= 1e10, error);
      return Number(s);
    }
    batchCheck(v.mode === 'paper' && ['fill', 'quote', 'none'].includes(v.sell_kind), error);
    batchCheck(v.sell_kind !== 'none' || row.slice(10).every(s => s === ''), error);
    return {
      lot: v.lot, mode: 'paper', note: 'Synthetic CSV lot',
      buy: {lotId: v.lot, side: 'buy', kind: 'fill', ticket: v.buy_id,
        asset: v.asset, qty: integer(v.qty), currency: v.currency,
        at: integer(v.buy_ms), amount: integer(v.buy_cents), fee: integer(v.buy_fee_cents)},
      exit: v.sell_kind === 'none' ? null : {
        lotId: v.sell_lot, side: 'sell', kind: v.sell_kind, route: 'primary', ticket: v.sell_id,
        asset: v.sell_asset, qty: integer(v.sell_qty), currency: v.sell_currency,
        at: integer(v.sell_ms), amount: integer(v.sell_cents), fee: integer(v.sell_fee_cents)
      }
    };
  });
}

// Pure evaluation only. A versioned caller verifies the policy before use.
// With no override, retain the shared exercise default from rules.mjs.
export function auditBatch(input, format = 'json', policy = undefined) {
  batchCheck(typeof input === 'string', 'Supply a CSV or JSON string.');
  batchCheck(format === 'json' || format === 'csv', 'Use json or csv.');
  batchCheck(input.length <= batchMaxBytes && new TextEncoder().encode(input).length <= batchMaxBytes,
    'Input exceeds 2 MiB.');
  const text = input.replace(/^\uFEFF/, '');
  const records = format === 'csv' ? batchCSV(text) : batchJSON(text);
  const result = audit(records, policy);
  const byRule = {};
  const rows = result.rows.map(({rule, paperCents}, i) => {
    const lot = records[i].lot;
    batchCheck(/^[A-Z0-9_-]{1,32}$/.test(lot), 'Invalid synthetic lot ID in row ' + (i + 1) + '.');
    byRule[rule] = (byRule[rule] ?? 0) + 1;
    return {index: i + 1, lot, rule, paperCents};
  });
  return {
    total: rows.length, counted: result.counted, excluded: rows.length - result.counted,
    subtotalCents: result.counted ? result.subtotal : null, byRule, rows
  };
}
