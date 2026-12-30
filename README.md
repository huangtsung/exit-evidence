# Exit Evidence

[**Compare policies**](https://huangtsung.github.io/exit-evidence/#policy) · [**Try a batch**](https://huangtsung.github.io/exit-evidence/#batch) · [**Reconcile fills**](https://huangtsung.github.io/exit-evidence/#broker) · [**Ask a question**](https://huangtsung.github.io/exit-evidence/#ask) · [繁體中文](https://huangtsung.github.io/exit-evidence/review.html#policy) · [CI](https://github.com/huangtsung/exit-evidence/actions/workflows/verify.yml)

**Can I count this gain?** An agent sees a profit, a receipt and a missing fee.
Exit Evidence helps it find a bilingual rule in a pinned Knolo V5 pack, verify
the source and audit the synthetic trades independently. Everything runs locally.

## Same order. Which rule did the agent read?

[Open the policy comparison](https://huangtsung.github.io/exit-evidence/#policy).
One paper order retries after **1,500 ms**. With a two-second window it
contributes **+$7.50**. With one second it misses the deadline and the
amount is **withheld**. Try 1,000 ms and then 1,001 ms.

[Compare 3 retries](https://huangtsung.github.io/exit-evidence/#batch) or paste
[your own synthetic JSON](BATCH.md). Rows 1 and 3 change. Row 3 stays
excluded under both policies, but its reason changes from quote only to
late request. Row 2 breaks even under both. The subtotal moves from
**+$7.50** to **$0.00** with one counted fill. An empty set would show a dash.
A [separately authored 18-lot fixture](INDEPENDENT.md) checks the same
public CLI against expected values fixed before the run.

Ask **For policy v2, is a fallback request 1500 ms after rejection on time?**
The answer identifies the shorter window and its receipt. An explicit version
in a web question takes priority over the selector for that question alone.
The selector controls custom records, examples and the displayed batch.
An offset by itself can never prove a sale.

The Node demo replays two separate receipts for the same query, locates
each authorized clause in the pinned V5 bytes and uses the returned value
in the ledger. A missing or mismatched clause blocks the comparison.
[Two pins and CLI proof](POLICY.md) · [Codex host check](HOST.md)

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm run compare
npm run demo
npm run broker
```

[Reconcile six executions](https://huangtsung.github.io/exit-evidence/#broker)
across two days. The simulated cash balance rises by $27.70, yet realized
FIFO P&L is **−$1.23** with two shares open. Change the ending cash by a
cent or remove a commission to trigger review. The [two synthetic CSV files](BROKER.md)
use a narrow teaching format. They contain no client records.

**繁體中文**　[比較同一筆交易在兩份政策下的差異](https://huangtsung.github.io/exit-evidence/review.html#policy)，
[核對兩天的分批成交和現金](https://huangtsung.github.io/exit-evidence/review.html#broker)，
或[自己提問](https://huangtsung.github.io/exit-evidence/review.html#ask)。
[用自己的模擬交易比較兩版](https://huangtsung.github.io/exit-evidence/review.html#batch)，可逐列查看變動原因，並匯出結果。
畫面展示留存的查詢結果。執行 `npm run replay` 可重建三份知識包並驗證收據。
所有金額均為合成資料，收據無法證明銀行實際入帳。

## One missing number changes the result

1. [Ask](https://huangtsung.github.io/exit-evidence/#ask) **The sale fee is missing. Can I assume zero?**
   Open the saved receipt. It records the lookup `unknown fees`. It cannot tell
   you what the broker charged.
2. [Audit the sample](https://huangtsung.github.io/exit-evidence/#batch).
   Three of eight lots qualify. The subtotal is **−$1.50**. L03 broke even
   ($0.00). L04 has an unknown fee (—). Both copies of a repeated ticket stay out.
3. To simulate an explicitly waived fee, append `0` after the last comma on
   the L04 line and select **Run audit**. Four lots qualify, the subtotal
   becomes **+$8.75** and you can save the report. [CSV and JSON guide](BATCH.md)

## What if the search picks the wrong rule?

[Inspect the blind evaluations](EVALUATION.md) or [try a question](https://huangtsung.github.io/exit-evidence/#ask).
A misrouted question can lead to a genuine receipt for the wrong rule.
Suggestions never change the ledger. The evaluator keeps wrong answers,
withheld answers and requests for clarification separate.

On **200 new synthetic prompts**, the previous public release found
117 of 160 single-issue cards. The [new version](ROUTER.md) found **122**.
Wrong suggestions fell from 11 to 6. Both withheld 32. The new version
clarified **15/16** mixed questions and declined **24/24** unrelated ones.
Missing exit records still account for three errors. The [raw results](benchmarks/round3-results.json)
include every miss. The page keeps the original predictions for all three
rounds separate from new attempts.

### Why does 費用 disappear?

[Seven real searches](PREVIEW.md) connect the [companion PR #5016](https://github.com/HiveForensics-AI/knolo-core/pull/5016)
to the pack. The parser drops 費用. Quoting it preserves the term but yields no
whole-phrase hit. The complete heading `"費用不完整"` finds the fees card.
Open the preview under **Ask a question** to inspect the plans and results.
The Linux job builds the pinned proposal separately and verifies seven fresh
receipts. The interactive page uses saved results and runs without the fork.

| For a reviewer | For an agent developer |
| --- | --- |
| [Change a quote or a fill](https://huangtsung.github.io/exit-evidence/#custom) | [Start the local stdio MCP server](MCP.md) |
| [Audit 13 example lots](https://huangtsung.github.io/exit-evidence/) | [Use the batch API or CLI](BATCH.md) |
| [Inspect a misleading search](QUESTIONS.md) | [Rebuild the pack and verify its receipts](#check-the-supplied-proof) |

Download [review.en.html](review.en.html) and [review.html](review.html) together
for offline use. The pages calculate locally and display saved references.
The CLI runs Knolo. No account, wallet or model is required.

## What changes the subtotal?

| A01 scenario | Reason | Closed subset | Cash |
| --- | --- | ---: | ---: |
| Original | Request at 5.700 s precedes rejection at 6.100 s | −$1.50 | $0 |
| Later request | Request at 6.400 s. Only a quote at 6.750 s | −$1.50 | $0 |
| Separate paper fill | New S-A01 linked to Q-A01 at 6.940 s | +$6.00 | $0 |

A11 contributes $5.50 and A12 contributes −$7.00 in all three replays. Only the
third adds $28 − $20 − $0.25 − $0.25. The figures describe closed synthetic lots.
The unknown exits remain unknown. No conclusion about total performance is possible.

## What a receipt can tell you

A valid receipt for a different rule still verifies. An empty search can also
produce one. The application checks three questions separately.

1. **Integrity.** Can the official verifier replay this redacted search and the authorization against the pinned image?
2. **Relevance.** Is the returned object the full, authorized card for this exact rule? Does its text equal the bilingual source? Does the citation digest cover this exact bundle?
3. **Decision.** Do independent checks of the synthetic lot, timing, quantity, execution references and integer-cent fees permit a paper subtotal? The lookup never authorizes a payment.

The rule cards are in [corpus](corpus). They also cover duplicate IDs, fee
omissions, partial quantities, screenshots and diagnostic quotes. The 2,000 ms
v1 and 1,000 ms v2 windows are synthetic teaching conventions. These cards give reviewers
a scoped policy, without making claims about a particular trading venue.

## Check the supplied proof

Use Node 24 and npm. Install dependencies once. The test and replay then work offline.

```sh
npm ci --ignore-scripts --no-audit --no-fund
npm test
npm run replay
node mcp-test.mjs --demo
```

The demo launches a real local MCP server and calls `exit_find_rule`,
`exit_verify_rule`, `exit_audit_batch` and `exit_compare_policy`. [Connect a host or review limits](MCP.md).

To run only the synthetic accounting checks, use `node test.mjs` and
`node check-paper-subtotal.mjs` without installing dependencies. For browser
checks, run `npm run render` and `npm run test:web` with Google Chrome installed.
Set `CHROME_BIN` to its executable if it is not available as `google-chrome`.
The [workflow](.github/workflows/verify.yml) also checks that the published HTML matches the source.

To replay one saved query directly with the official CLI, run these from the project root.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/sequence.receipt.json --pack evidence/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/sequence.receipt.json --pack evidence/files.v5
```

The [verification output](evidence/sequence.verify.json) and
[citation](evidence/sequence.cite.json) correspond to the [saved bundle](evidence/sequence.receipt.json).
Inspect [index.json](evidence/index.json) for all ten receipt identifiers and the
Chinese title probes. The HTML shows saved references. It does not run a verifier.

| Pin | Value |
| --- | --- |
| Image | [files.v5](evidence/files.v5) |
| SHA-256 | `bd578400ff4c93f1fe25b453bd772e14df10b83db1dbe4ca46ab35bf9b0698bf` |
| stateRoot | `sha256-c395c52f18e211bbf36ee8507d92781ab68e521283aec31d7d77ecfa42638405` |

## How the replay works

- The main driver copies ten allowlisted Markdown cards into a fresh local folder.
  Only the files scope is populated. Skills, memory, transcripts and auto-rebuild are disabled.
- It invokes Knolo Box 0.1.2 to build and export a V5 image. The receiver uses
  the exported copy, a read-only policy and a separate audit directory.
- Knolo MCP 0.2.4 runs over stdio with protocol 2025-11-25. The driver sends
  a real `knolo_search` per rule. Knolo CLI 6.2.11 exports redacted bundles,
  verifies them and emits citations. Core 6.2.4 checks each replay.
- A second check binds the result to the intended card and the exact local text.
  The exercise rejects swapped sale tickets even when the sum would stay the same.
- Fresh runs go into `.scratch/proof-*/evidence`. Receipt IDs, times and bundle
  digests can differ. Both the included proof and the rebuilt proof must match
  the image pins above. The files in `.scratch` contain local paths. Keep them local.

## Observed checks and limits

The 13 constructed records exercised 10 rules. The check suite includes
41 boundary and mutation cases, a swapped pair, a differing fill price and three
A01 outcomes. All ten controlled English lookup keys returned the intended
single card. Each of ten Chinese title queries returned the expected card first.
These are exact lookups on a small curated set.

[A separate test](check-paper-subtotal.mjs) constructs 552 synthetic combinations
from six timing labels, two purchase fees, and 46 sale states (no fill, or three
amounts × three fee states × five links or matching conditions). It expects
36 inclusions and 516 exclusions, including sales at a loss and unknown fees.
The quoted amount stays fixed as the sale proceeds change.

[The bilingual experiment](QUESTIONS.md) compares 24 natural-language prompts
and 20 follow-up searches on the same image. Direct English queries put the
expected rule first in 8/10 cases and Chinese queries in 0/10. An extractive
helper produced the intended single full match in 10/10 for each language and
abstained on four unrelated prompts. These are development fixtures. The [four-round evaluation](SEARCH.md) uses new prompts.
Fresh replay checks all 44 original receipts and compares
the ranked results with the [saved record](question-results.json).

[An independent accounting check](oracle-test.mjs) processes events in time order
using integer debits and credits. In 3,276 simulated fallback cases both evaluators
agreed on inclusion and net amount. This covered 42 gains, 24 losses, six break-even
results and 3,204 exclusions. This grid overlaps the smaller tests above.
[Batch tests](batch-test.mjs) also check duplicate IDs across 2,000 lots.

An unrelated query returned zero hits with a receipt. Altering a plan or image
failed replay. A genuine paper-subtotal receipt passed replay alone and was
rejected when attached to the timing rule. The included bundle redacts the
caller. Search terms remain visible.

There is no live feed, wallet integration, execution, portfolio valuation or
proof of an external source. A person must reconcile real-world or unsupported
records separately. This example cannot authenticate a broker statement.
The source notes are fictional and remain in Traditional Chinese in both raw views.

## Sources and permission

Original synthetic cases, bilingual teaching cards and code developed with
OpenAI Codex assistance. The application uses published Knolo packages.
See [pack sharing](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md),
[portable receipts](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md)
and [citation scope](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md).
For [Knolo Open-Source Challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294).

This project is offered under [Apache-2.0](LICENSE). External packages retain
their own licenses and are excluded from the archive.
