# Why did 費用 return no cards?

On the [ten-card V5 image](evidence/files.v5), searching for 費用 (“fees”)
returns zero cards twice for different reasons. Without quotes, the parser
drops the two-character term. Quotes keep it, but the image only contains it
inside longer expressions. Searching for the full heading `"費用不完整"`
finds the [unknown costs card](corpus/fees.md).

Open **Ask a question → Why did 費用 return no cards?** to compare
[seven saved examples](preview-snapshot.json). The browser displays the
results of a Node.js run using [Knolo PR #5016](https://github.com/HiveForensics-AI/knolo-core/pull/5016)
at [commit 647154a](https://github.com/huangtsung/knolo-core/commit/647154adfaca6a0f8534cd1d9baec78fec152252).
The editable question box continues to use the study's own matcher. The
viewer never sends its text to Knolo or loads the fork.

| Input | Kept | Dropped in order | Initial mode → match | Cards in order |
| --- | --- | --- | --- | --- |
| `費用` | — | 費用 (short) | all → none | — |
| `"費用"` | `"費用"` | — | all → none | — |
| `"費用不完整"` | `"費用不完整"` | — | all → all | fees |
| `the UNKNOWN fees FEES?` | unknown, fees | the (stopword), fees (duplicate) | all → all | fees |
| `費用 OR "費用"` | `"費用"` | 費用 (short) | any → none | — |
| `"費用不完整" OR "duplicate ticket"` | both phrases | — | any → any | duplicate, fees |
| `"費用不完整" "duplicate ticket"` | both phrases | — | all → partial | duplicate, fees |

Bare `OR` selects a mode. The final two rows return the same cards, but
their plan and result roots differ. Only the last query first asks for a
card containing both phrases. After that produces zero hits, search falls
back to partial matches. Preview explains what the parser kept and dropped.
It reads no image and creates no receipt.

## Check the saved results

Use Node.js 24 with the [project dependencies](README.md) installed.

```sh
node preview-test.mjs
```

This offline check uses the project's released `@knolo/core` 6.2.4. It
checks fixed expectations for each parser decision, replays the plans under
the [same policy](evidence/policy.json), and compares the ordered hits,
source text, plan roots, result roots and authorization roots. It also checks
that the filtered English query yields exactly the result recorded for
[`unknown fees`](evidence/fees.receipt.json). Only the live check below
executes the proposed parser or generates new receipts.

## Reproduce all seven searches

Use a separate checkout of the [fork](https://github.com/huangtsung/knolo-core)
at the pinned commit. The runner imports executable JavaScript from the path
you supply, so use a trusted, freshly built checkout. The app's dependency
lock remains unchanged. From the root of this project, with Git and npm
available, run these commands once for a clean checkout.

```sh
git clone --no-checkout https://github.com/huangtsung/knolo-core.git .scratch/upstream
git -C .scratch/upstream checkout --detach 647154adfaca6a0f8534cd1d9baec78fec152252
cd .scratch/upstream
npm ci --ignore-scripts --no-audit --no-fund
npm run build --workspace @knolo/core
npm run build --workspace @knolo/tools
cd ../..
node preview-demo.mjs .scratch/upstream
```

With a prebuilt sibling checkout, use `node preview-demo.mjs ../official6`.
The runner checks package versions, the workspace core link and the SHA-256
of the tools entry source after LF normalization. Pin the full commit at
checkout. These local checks alone cannot authenticate compiled code.

For each synthetic input the runner calls `previewKnoloSearch` and then
`KnoloOpenClawService.search` with the same text. It runs `verifyReceipt`
even for empty results, compares terms, returned ranges, object IDs and
roots, and checks the saved snapshot. Each search uses the same
[image pin](evidence/pin.json), principal `box:reader` and limit of three.

The snapshot holds stable fields only. Its `verified` flag records the
outcome of the live check. The original audit records are temporary and
removed at the end of the run. The JSON is a comparison fixture, unsuitable
as a portable receipt bundle or proof that a card answers the user's question.
These examples are synthetic. Real queries and discarded words may be sensitive.

To deliberately regenerate the fixture, append `--write` to the live command,
review the diff, and rerun the offline check. Ordinary runs only compare.

## 中文摘要

在「用中英文提問」展開「為什麼搜『費用』找不到規則卡？」可比較七組實測快照。
「費用」太短會被略過，加上雙引號雖然能保留搜尋詞，這份資料裡仍沒有獨立符合的詞組。
使用完整標題 `"費用不完整"` 才會命中。最後兩例都找到兩張卡，但只有移除 OR 的那一例
會先要求兩個片語同時符合，再改為部分命中。

網頁只顯示先前儲存的結果。執行 `node preview-test.mjs` 可用主專案的核心套件離線重算。
要實際執行提案中的預覽功能並重新核對七張收據，請依上方步驟另行建置指定版本，
再執行 `node preview-demo.mjs .scratch/upstream`。
