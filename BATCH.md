# Audit a batch of simulated lots

Start with the same eight synthetic records in [CSV](samples/lots.csv) or [JSON](samples/lots.json).
Use only fictional lot IDs and data. All amounts are **gross totals in integer US cents**, including the quote. Enter fees separately. Time is measured in milliseconds from one shared origin.

## Reproduce the result

Use Node 24 and run `npm ci --ignore-scripts --no-audit --no-fund` once in the project root. The default CLI verifies v1 (2,000 ms) and includes the policy and its receipt ID.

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

## Compare two verified policies on your own synthetic batch

Start with [three fallback examples](samples/policy-batch.json). Copy the file and edit the records using the JSON contract below. Install the locked packages once with `npm ci --ignore-scripts --no-audit --no-fund`. These commands then run offline.

```sh
node policy-compare-cli.mjs samples/policy-batch.json
node batch-cli.mjs samples/policy-batch.json v1
node batch-cli.mjs samples/policy-batch.json v2
node policy-batch-test.mjs
```

The first command verifies both [policy receipts](POLICY.md) before calculating either report. The next two each verify only the named policy and emit a single report with a `policy` field. A missing or invalid required receipt stops the command with a nonzero exit and empty standard output. Both CLIs accept a filename or `--json` / `--csv` for standard input. CSV has no fallback events, so the verified policies give identical decisions on CSV.

Measure the delay as `exit.requested - primary.at`. The request must follow the rejection by at least 1 ms. The verified limit is inclusive. The quoted amount is 3,000 cents throughout the example. Only a separate qualifying fill can establish sale proceeds.

| Row | Delay | Evidence | v1 · 2,000 ms | v2 · 1,000 ms |
| ---: | ---: | --- | --- | --- |
| 1 | 1,500 ms | Fill for 2,800 cents | paper · +750 | sequence · null |
| 2 | 1,000 ms | Fill for 2,050 cents | paper · 0 | paper · 0 |
| 3 | 2,000 ms | Quote only | quote · null | sequence · null |
| **Subtotal** | | | **2 counted · +750** | **1 counted · 0** |

The comparison returns reports under `v1` and `v2`, both receipt references and verified clauses under `policies`, and one entry per changed decision under `changes`. The latter includes rows 1 and 3. Row 3 changes reason even though both amounts are null. Run the first record alone to see a v2 subtotal of `null` with zero qualifying lots. The full batch has a v2 subtotal of `0` because row 2 breaks even.

The comparison CLI omits lot IDs from both reports. Use the one-based index to match each result to the local input. The single-report CLI and local JavaScript reports retain the synthetic lot IDs. Both commands omit raw notes, tickets and event records. The receipts establish the source of the timing limits only. They cannot authenticate the supplied events.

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

For verified comparisons in Node, use [compareBatch](policy-batch.mjs) with the complete CSV or JSON string. It calls [policySnapshot](policy-core.mjs) on each invocation, then applies the verified limits to every record. It uses the supplied batch and discards the snapshot's demonstration lot. Any verification failure throws before either subtotal is computed.

```js
import {readFileSync} from 'node:fs';
import {compareBatch} from './policy-batch.mjs';

const input = readFileSync('samples/policy-batch.json', 'utf8');
const {v1, v2, changes, policies} = compareBatch(input, 'json');
console.log(v1.subtotalCents, v2.subtotalCents, changes);
console.log(policies.v1.receiptId, policies.v2.receiptId);
```

The lower-level `auditBatch(input, format, policy)` performs pure calculation. For a verified single-version run, obtain the third argument from `verifyPolicy('v1')` or `verifyPolicy('v2')` in [policy-core.mjs](policy-core.mjs). Keep the version choice separate from the ledger. Never retry a failed verification with the default window.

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

## In the browser

Choose **Batch** and try the three deadlines or the [independent fixture](INDEPENDENT.md). You can also paste your own synthetic JSON. Both versions use the same full input. The selector changes the detailed rows and subtotal. The downloaded report includes both summaries and the changed indices under `comparison`. The page embeds verified policy snapshots at build time. To check the original receipt bytes again, run the comparison CLI.

## Independent checks

[The oracle](oracle-test.mjs) sorts events into a timeline, checks a five-step sequence, expires the request window, tracks units and posts signed BigInt cash movements. The production evaluator inspects record fields and calculates the integer-cent difference directly. Neither model consumes the other's decision.

The grid combines six request times, two quoted amounts and three buy-fee states. Each of these 36 combinations has one quote-only case and 90 possible sale records (three amounts × three sale-fee states × ten variants). The resulting **3,276** synthetic fallback cases cover early, simultaneous and late requests, both valid window edges, altered ticket references, mismatched instruments, partial fills and a quote mistaken for a sale. The models agree on 72 included lots (42 gains, 24 losses and six flat) and 3,204 exclusions. They compare eligibility and net amounts. Rule wording and unsupported input shapes are outside this comparison.

[Batch tests](batch-test.mjs) separately exercise report parity, duplicate detection at opposite ends of 2,000 rows, reversed input, missing fees, malformed data and both CLI input modes. [Policy batch tests](policy-batch-test.mjs) check timing boundaries, reason changes on excluded rows, a shared ticket across 2,000 records, CLI redaction and rejection when either receipt is altered in memory.

## 中文速查

下載 [CSV](samples/lots.csv) 或 [JSON](samples/lots.json) 範例，使用虛構資料。金額以整數美分表示，輸入整筆買賣總額，費用另列。費用空白表示未知。確定免收才填 0。範例的 8 筆紀錄中有 3 筆可計入，模擬小計為負 150 美分。沒有合格紀錄時，小計為空值。若有合格紀錄且剛好打平，小計才是 0。

一次最多 2,000 筆、2 MiB，請整批核對，才能發現跨列重複的識別碼。CSV 支援單一主要路徑，備援報價與成交請用 JSON。單版報告保留虛構批號與規則代碼，省略備註與單據內容。此工具只核對模擬資料，無法驗證真實成交或收款。

要比較兩版時，請複製[備援範例](samples/policy-batch.json)，換成自己的虛構紀錄，再用 `node policy-compare-cli.mjs 檔名.json`。程式先驗證兩版規則收據，任一版驗證失敗就停止，兩版都不輸出小計。比較結果省略批號，以從 1 開始的列號對照原始檔。

備援時限從主要路徑拒絕起算，到送出備援請求為止。範例第 1 筆相隔 1,500 毫秒，符合 v1 的 2,000 毫秒時限，超過 v2 的 1,000 毫秒時限。第 2 筆剛好 1,000 毫秒，兩版都計入且打平。第 3 筆只有報價，兩版都排除，但排除原因改變。整批小計為 v1 正 750 美分、v2 為 0。若只留下第 1 筆，v2 就沒有合格紀錄，小計為 `null`。

單獨執行 `node batch-cli.mjs 檔名.json v2` 只驗證指定版本。省略版本會驗證 v1（2,000 毫秒）。
