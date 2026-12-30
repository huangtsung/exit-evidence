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

The demo starts [the server](mcp-server.mjs), negotiates MCP 2025-11-25, discovers
the tools and calls all four. It asks **賣出手續費沒有填，可以算零嗎？**
The expected source is [Unknown costs](corpus/fees.md). The reported receipt
covers the saved query `unknown fees`. An empty fee remains unknown.

The [sample CSV](samples/lots.csv) produces three counted lots, five excluded
and a subtotal of **−150 USD cents**. Row 3 breaks even (`0`). Row 4 lacks a
fee and gets `null`. Neither amount represents a payment.

In a separate example, the same 1,500 ms order yields 750 cents or a
withheld result under [two verified policies](POLICY.md). To exercise
all four calls through a real Codex app-server, see the [host check](HOST.md).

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

| Tool | Example arguments | What to do with the result |
| --- | --- | --- |
| `exit_compare_policy` | `{}` | Replay both pins for the fixed sample. Compare the two receipt IDs and differing results. Missing evidence blocks the entire comparison. |
| `exit_find_rule` | `{"question":"The sale fee is missing. Can I assume zero?"}` | Read the matched bilingual card. On `clarify`, ask which issue matters. On `abstain`, withhold a suggestion. |
| `exit_verify_rule` | `{"rule":"fees"}` | Check the saved lookup again and inspect the authorized text, object ID, query, citation digest and image pin. The schema enumerates ten allowed rule names. |
| `exit_audit_batch` | `{"format":"json","input":"[{\"lot\":\"A01\",\"mode\":\"claim\",\"note\":\"Screenshot only\"}]"}` | This example returns `screen`, no counted lot and a null subtotal. For a full ledger, send the actual contents of [lots.json](samples/lots.json) or [lots.csv](samples/lots.csv) as a string. |

Questions are limited to 600 UTF-16 code units. Batches accept up to 256 KiB of
UTF-8 text and 2,000 records. See the [input specification](BATCH.md) for the
CSV header and JSON fields. The tool schema also provides one CSV example.
The first 25 decisions are returned by default. For another page, resend the
**entire** input with the previous `nextOffset` as the zero-based `offset`.
A null `nextOffset` means the end. Row numbers start at one. The subtotal covers
the entire batch every time. Never sum subtotals across pages.

## How to check the evidence boundary

Each response with a rule replays its canonical, caller-redacted receipt against
the pinned image. [The binding check](bind.mjs) compares the authorized result,
source and citation. Batch calls check all distinct rules used by the ledger,
even those outside the requested page. The output omits raw records, lot IDs,
notes and question text. A failed check withholds the result.

A receipt establishes which **stored lookup** was replayed. It does not certify
the user's wording, the routing decision, the submitted data or the subtotal.
The [fresh replay](README.md) uses Knolo MCP and CLI to rebuild the evidence.

```sh
node mcp-test.mjs
```

The [host test](mcp-test.mjs) launches two child processes with Node's permission
model. In a separate fixture under `.scratch/`, it replaces the fee receipt and
citation with genuine ones from the paper-subtotal card. The paper rule still
verifies. The fee lookup, fee verification and both affected batches must fail.
The second affected batch uses the missing-fee rule only on page two.

## 繁體中文快速試用

在專案目錄以 Node 24 安裝鎖定版本的依賴，再執行 `node mcp-test.mjs --demo`。
範例會用中文查詢「手續費沒填能當零嗎」，驗證規則原文，稽核八筆模擬交易，再用兩份已驗證的條款核對同一筆備援交易。
三筆計入、五筆排除，小計為負 150 美分。明確打平顯示 0，無法計算則顯示 null。

AI 工具只接受問題、規則代號或合成資料文字。請勿提供帳戶資料、真實對帳單或密碼。
查詢收據只證明取回了哪份規則，無法保證問題理解正確、交易已成交或現金已入帳。
若收到 `clarify`，先釐清問題。若收到 `abstain` 或驗證失敗，應保留待核。
