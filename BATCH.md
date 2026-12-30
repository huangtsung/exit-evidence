# Audit a batch of simulated lots

Start with the same eight synthetic records in [CSV](samples/lots.csv) or [JSON](samples/lots.json).
Use only fictional lot IDs and data. All amounts are **gross totals in integer US cents**, including the quote. Enter fees separately. Time is measured in milliseconds from one shared origin.

## Reproduce the result

Run these from the project root with Node 24. The batch CLI and these two checks use only built-in modules and local code.

```sh
node batch-cli.mjs samples/lots.csv
node batch-cli.mjs samples/lots.json
node batch-test.mjs
node oracle-test.mjs
```

The CLI accepts one UTF-8 file with a `.csv` or `.json` extension. For standard input, pass `--csv` or `--json` in place of the filename. The CLI writes the report to standard output. Invalid input produces a diagnostic on standard error and a nonzero exit status.

| Synthetic lot | Deciding fact | Rule | Net cents |
| --- | --- | --- | ---: |
| L01 | Sale 2,600 less purchase 2,000 and two 25-cent fees | paper | 550 |
| L02 | Sale 1,350 with the same purchase and fees | paper | −700 |
| L03 | Sale 2,050 covers purchase and fees exactly | paper | 0 |
| L04 | Missing sale fee | fees | — |
| L05 | Quote only | quote | — |
| L06 | Bought 10 units and sold 8 | match | — |
| L07 and L08 | Same sale ticket on both rows | duplicate | — |

The closed subset totals **−150 cents**. Three lots count and five remain excluded. Set L04's blank sale fee to an explicit `0` to model a known waiver. Its 1,025-cent gain raises the subtotal to 875 cents. Reordering L07 and L08 leaves both excluded.

## Use from another application

```js
import { readFileSync } from 'node:fs';
import { auditBatch } from './batch.mjs';

const input = readFileSync('samples/lots.csv', 'utf8');
const report = auditBatch(input, 'csv');
console.log(report.subtotalCents, report.byRule, report.rows[2]);
```

The synchronous function takes a string and the format `json` (default) or `csv`. Each report gives `total`, `counted`, `excluded`, `subtotalCents`, counts by rule in `byRule`, and ordered `rows`. Each row carries only the one-based record index, synthetic lot ID, rule key and `paperCents`. A null amount means excluded. A null subtotal means no lot qualified. A numeric zero means at least one lot qualified and the net is flat.

The batch keeps the entire ledger together so shared identifiers can quarantine both records. Submit one complete batch of **1–2,000** lots within **2 MiB**. Splitting the batch loses cross-part duplicate detection. Raw notes and tickets are omitted from reports. The rule key identifies an explanation in [corpus](corpus) and confers no authority to trade, claim payment or authenticate a statement. Use the [separate replay](README.md) to check Knolo evidence.

## CSV contract

Use the exact header and order in [samples/lots.csv](samples/lots.csv). Each row represents a synthetic buy fill in `mode=paper` and a primary-route exit. This format deliberately omits free text and fallback routing.

| Columns | Meaning |
| --- | --- |
| `lot,mode,asset,qty,currency` | Lot ID, paper mode, buy asset, integer units and USD |
| `buy_id,buy_ms,buy_cents,buy_fee_cents` | Buy ticket, execution time, gross cost and fee |
| `sell_kind,sell_lot,sell_asset,sell_qty,sell_currency` | One of `fill`, `quote` or `none`, followed by the sale's lot reference, asset, quantity and currency |
| `sell_id,sell_ms,sell_cents,sell_fee_cents` | Sale or quote ticket, time, gross proceeds or estimate, and fee |

Use uppercase letters, digits, underscores or hyphens for IDs, up to 32 characters. Buy and sell fill tickets begin with `B-` and `S-`. Use `Q-` for a quote. For `none`, leave all eight following fields empty and keep their commas. Empty numeric cells indicate unknown values. A missing exit amount goes to review. A mismatched asset, quantity or currency gets a separate explanation.

The reader accepts LF or CRLF, an optional UTF-8 BOM and optional double quotes around individual cells. It rejects embedded commas, newlines or quotes inside a cell, unexpected columns, decimal notation and arithmetic expressions. Numeric tokens use at most 11 digits and must be in 0–10,000,000,000. Prices and quantities must be positive to count. The rules also check timing, identifiers and ticket references.

## JSON contract

Provide an array in the shape of [samples/lots.json](samples/lots.json) or [cases.mjs](cases.mjs). Use JSON numbers for integer fields and `null` for an unknown fee. Include a short synthetic `note`. Each primary sale links to its buy lot. An explicit `exit` set to `null` records a missing exit. For a fallback, provide `primary` with the failed route, `exit` with the alternate quote and request time, and a separate `fill` referencing that quote. See A01 in `variants(2)`.

Only a failed primary route can specify `result`. Its optional ticket participates in the same duplicate check as the buy, quote and fill tickets. Use `requested` only on a fallback quote and `quoteId` only on its fill. Repeated object keys, misplaced or unknown fields, unsupported nesting, decimal or exponent number tokens, and oversized batches fail the import. Unsupported transaction modes, missing evidence or incompatible records cannot enter the subtotal. A structurally valid batch may have zero qualifying lots.

## Independent checks

[The oracle](oracle-test.mjs) sorts events into a timeline, checks a five-step sequence, expires the request window, tracks units and posts signed BigInt cash movements. The production evaluator inspects record fields and calculates the integer-cent difference directly. Neither model consumes the other's decision.

The grid combines six request times, two quoted amounts and three buy-fee states. Each of these 36 combinations has one quote-only case and 90 possible sale records (three amounts × three sale-fee states × ten variants). The resulting **3,276** synthetic fallback cases cover early, simultaneous and late requests, both valid window edges, altered ticket references, mismatched instruments, partial fills and a quote mistaken for a sale. The models agree on 72 included lots (42 gains, 24 losses and six flat) and 3,204 exclusions. They compare eligibility and net amounts. Rule wording and unsupported input shapes are outside this comparison.

[Batch tests](batch-test.mjs) separately exercise report parity, duplicate detection at opposite ends of 2,000 rows, reversed input, missing fees, malformed data and both CLI input modes.

## 中文速查

下載 [CSV](samples/lots.csv) 或 [JSON](samples/lots.json) 範例，使用虛構資料。金額以整數美分表示，輸入整筆買賣總額，費用另列。費用空白表示未知。確定免收才填 0。範例的 8 筆紀錄中有 3 筆可計入，模擬小計為負 150 美分。沒有合格紀錄時，小計為空值。若有合格紀錄且剛好打平，小計才是 0。

一次最多 2,000 筆、2 MiB，請整批核對，才能發現跨列重複的識別碼。CSV 支援單一主要路徑，備援報價與成交請用 JSON。輸出保留虛構批號與規則代碼，省略備註與單據內容。此工具只核對模擬資料，無法驗證真實成交或收款。
