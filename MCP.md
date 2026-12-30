# Review a synthetic ledger from an MCP host

A missing sale fee and an explicit zero mean different things. Ask for the rule,
verify its source, then audit an eight-lot example through a real stdio connection.
This local server uses the locked MCP SDK and Knolo Core, with no model or API key.

## Try all four tools

In a checkout of this repository with Node 24, run the install once, then the demo.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node mcp-test.mjs --demo
```

The demo starts [exit-evidence 1.0.0](mcp-server.mjs) with MCP SDK 2.3.1 and
Knolo Core 6.2.4, negotiates MCP 2025-11-25 and calls all four tools.
It asks **賣出手續費沒有填，可以算零嗎？**
The expected source is [Unknown costs](corpus/fees.md). The reported receipt
covers the saved query `unknown fees`. An empty fee remains unknown.

The [sample CSV](samples/lots.csv) produces three counted lots, five excluded
and a subtotal of **−150 USD cents**. Row 3 breaks even (`0`). Row 4 lacks a
fee and gets `null`. Neither amount represents a payment.

For the same 1,500 ms fallback request, the built-in example yields +750 cents
under v1 and `null` under v2. The [Codex host check](HOST.md) exercises
all four tools in seven calls, including a custom batch.

## Connect a host

Use the host's local stdio configuration. Replace both example paths with the
absolute checkout path. Use forward slashes in JSON on Windows, e.g.
`C:/projects/exit-evidence`. If the host has no Node on its PATH, use the
absolute path to the Node 24 executable as the command.

```json
{
  "mcpServers": {
    "exit-evidence": {
      "command": "node",
      "args": [
        "--permission",
        "--allow-fs-read=/absolute/path/exit-evidence",
        "/absolute/path/exit-evidence/mcp-server.mjs"
      ]
    }
  }
}
```

Hosts using other config formats can use the same command and argument array.
The server waits for MCP requests on stdin. It reserves stdout for protocol
messages. No account, HTTP listener, shell, user file path or write tool is needed.
Use only synthetic inputs. A host may log tool calls or share their contents
with its model, even when this server runs locally.

## Choose a rule or policy

| Tool | Example arguments | Result |
| --- | --- | --- |
| `exit_find_rule` | `{"question":"For policy v2, is a fallback request 1500 ms after rejection on time?"}` | Matches `sequence`. The v2 check returns `withinWindow: false`. |
| `exit_verify_rule` | `{"rule":"sequence","version":"v2"}` | Returns the verified clause and receipt. Use `{"rule":"fees"}` for the bilingual fee card. |
| `exit_audit_batch` | `{"format":"json","input":"[{\"lot\":\"A01\",\"mode\":\"claim\",\"note\":\"Screenshot only\"}]","version":"v2"}` | Returns `screen`, a `null` subtotal and the selected `policy`. |
| `exit_compare_policy` | `{}` | Returns the built-in lot's delay and both verified decisions. |

Find, verify and audit accept an optional `version` of `v1` or `v2`. The default
is v1. A timing question can also name a version or request both. A recognized
conflict or unknown version in the question prompts `clarify` with no citation.
An invalid `version` argument fails schema validation. Questions may contain up
to 600 UTF-16 code units. Ask a follow-up on `clarify` and withhold a suggestion
on `abstain`.

For `sequence`, [the policy verifier](policy-core.mjs) reads the deadline from
the object returned by the saved `fallback deadline` lookup. The request must
follow the primary failure by **more than zero** and at most **2,000 ms for v1**
or **1,000 ms for v2**. Each entry in `timing.checks` includes its limit and
receipt ID. Use one explicit request delay in seconds or milliseconds.
If [the parser](policy-context.mjs) cannot isolate it, `delayMs` and
`withinWindow` are `null`. A timing check alone cannot establish a fill or
calculate a subtotal.

## Compare your own synthetic batch

Use these MCP call parameters with `input` set to the full text of
[policy-batch.json](samples/policy-batch.json).

```js
const comparison = { name: "exit_compare_policy", arguments: { input } }
const audit = { name: "exit_audit_batch", arguments: { input, format: "json", version: "v2" } }
```

Comparison accepts JSON array text and an optional `offset` only. It returns
both receipt IDs in `policies`, whole-batch summaries in `v1` and `v2`, and
`changed` as a count. The sample subtotals are **750 and 0 cents**. Row 1
changes from `paper` to `sequence`. Row 3 changes from `quote` to `sequence`
even though both amounts are `null`. Row 2 breaks even under both policies.
The v2 audit returns all three decisions and the same v2 receipt ID.

Both tools accept 1–2,000 records and up to 256 KiB of UTF-8 text.
Audit also accepts [CSV](samples/lots.csv) with `format: "csv"`. Use
[JSON](BATCH.md) for fallback events. Send inline text, never a file path.

Each page contains at most 25 entries. Audit pages through `rows`, comparison
through `changes` only. Resend the **entire unchanged input** and the same
options with `nextOffset` as the next zero-based `offset`. Stop at `null`.
Each `index` is the original one-based row number. Never add page subtotals.
Every page repeats the whole-batch totals.

## How to check the evidence boundary

Timing lookups and comparisons verify both [policy images](POLICY.md).
An audit verifies the selected policy. [The binding check](bind.mjs)
replays the other rules against the main image, including rules used only
outside the requested page. Results omit raw records, lot IDs, notes and
question text. A failed check withholds the result.

A receipt establishes which **stored lookup** was replayed. It does not certify
the user's wording, the routing decision, the submitted data or the subtotal.
The [fresh replay](README.md) uses Knolo MCP and CLI to rebuild the evidence.

```sh
node mcp-test.mjs
```

The [stdio test](mcp-test.mjs) starts two restricted Node processes. A fixture
under `.scratch/` omits the policy images and substitutes the paper card's
receipt and citation for the fee card's. The paper rule still verifies.
Timing, comparison and audit calls fail without policy evidence. The fee
lookup and verification reject the mismatched receipt. After restoring the
policy files, a break-even batch and v2 verification pass. The substituted
fee receipt still blocks the full batch, even when the fee row is on the
second page.

## 繁體中文快速試用

在專案目錄以 Node 24 安裝鎖定版本的依賴，再執行 `node mcp-test.mjs --demo`。
範例會用中文查詢「手續費沒填能當零嗎」，驗證規則原文，稽核八筆模擬交易，再用兩份已驗證的條款核對同一筆備援交易。
三筆計入、五筆排除，小計為負 150 美分。明確打平顯示 0，無法計算則顯示 null。

AI 工具只接受問題、規則代號或合成資料文字。請勿提供帳戶資料、真實對帳單或密碼。
查詢收據只證明取回了哪份規則，無法保證問題理解正確、交易已成交或現金已入帳。
若收到 `clarify`，先釐清問題。若收到 `abstain` 或驗證失敗，應保留待核。
