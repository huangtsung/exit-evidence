# Can a valid receipt point to the wrong rule?

**Archive of rounds A–D.** See the [subsequent locked evaluations](EVALUATION.md) for the current release.

**Yes.** For a canceled sell order with zero shares filled, the new matcher chose
a liquidity test. It should have suggested the quote-only card. The underlying
receipt checks out for the query it actually ran. A verified lookup cannot certify
the interpretation of a customer's question.

[Run the questions in English](https://huangtsung.github.io/exit-evidence/#ask) · [繁體中文](https://huangtsung.github.io/exit-evidence/review.html#ask) · [Inspect the comparison](benchmarks/comparison.json)

Choose **Show misses only** below the question box. Pick a case and run it again.
Compare the intended rule, the old result, and the result computed on your device.
Then change the question. Only the text goes to the matcher.

## Same 100 prompts, same pinned image

The fourth round contained 40 bilingual single-issue pairs, six unrelated pairs
and four mixed pairs. Each language is scored separately. All 80 single-issue
questions remain in the denominator, including those that received no suggestion.

| Method | Traditional Chinese correct | English correct | Correct | Wrong card | No selection |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Earlier extractor](questions.mjs) | 5/40 | 9/40 | 14/80 | 16/80 | 50/80 |
| [Local rule matcher](search.mjs) | 36/40 | 35/40 | 71/80 | 3/80 | 6/80 |

Of the 74 new suggestions for single-issue questions, 71 selected the expected
card. The more conservative measure across all 80 is **88.75%**. Three of the
six unanswered questions prompted clarification and three got no match.

| Extra controls | Earlier method withheld | New method withheld |
| --- | ---: | ---: |
| Unrelated | 12/12 | 12/12 |
| Two independent issues | 3/8 | 7/8 |

All seven correctly withheld mixed prompts explicitly asked for clarification.
One got a single recommendation. Automatic selection on either kind of control
counts as a failure. The [raw inputs](benchmarks/holdout-g.json) and
[second set](benchmarks/holdout-h.json) include the original labels.

## How the experiment worked

1. Freeze the matcher source, record its SHA-256 and set an acceptance threshold.
   Two fresh AI writers per round received the ten topics and instructions to
   write original English and Traditional Chinese prompts. They worked separately,
   without the code, examples, other writer's prompts or earlier answers. One
   writer started in each language. The writers supplied the labels.
2. Each writer contributed two pairs per topic, three unrelated pairs and two
   mixed pairs. The [test](search-test.mjs) checks set sizes, topic balance,
   source digests and repeated normalized wording. A correct single-issue result
   must identify exactly one expected card. The threshold was at least 64 correct
   out of 80, at most eight wrong cards and at least 16 withholds out of 20 controls.
3. For the final comparison, run the earlier extractor unchanged on each question.
   It looks for shared words or phrases in the card bodies. The new matcher
   recognizes bilingual wording, resolves some negations and separates questions.
   It chooses a controlled lookup key, asks for clarification or abstains.
   It uses hand-written patterns, without an LLM or vector database.
4. Run both sets of selected queries against a newly built, pinned image over
   local Knolo MCP. Accept only one authorized full match. Export and verify a
   redacted bundle for each of the 41 distinct query strings and reuse the result
   for repeated keys. Check each new key against the corresponding full card.
   The CLI also verifies and cites each of the ten canonical keys. The browser
   shows saved references and never uploads the question.

## All rounds, including the failures

Each round used a new set of 100 prompts. After scoring, prompts from earlier
rounds became development fixtures for the next version. The final matcher
was frozen before G and H were written. No label was changed after scoring.

| Source and lock | Question sets | Correct / 80 | Wrong / 80 | No selection / 80 | Withheld controls / 20 |
| --- | --- | ---: | ---: | ---: | ---: |
| [A](benchmarks/pilot-router.mjs) · [lock](benchmarks/lock-1.json) | [A](benchmarks/pilot-a.json) [B](benchmarks/pilot-b.json) | 62 | 10 | 8 | 16 |
| [B](benchmarks/second-router.mjs) · [lock](benchmarks/lock-2.json) | [C](benchmarks/round-c.json) [D](benchmarks/round-d.json) | 66 | 3 | 11 | 18 |
| [C](benchmarks/third-router.mjs) · [lock](benchmarks/lock-3.json) | [E](benchmarks/round-e.json) [F](benchmarks/round-f.json) | 63 | 4 | 13 | 20 |
| [D](search.mjs) · [lock](benchmarks/lock-4.json) | [G](benchmarks/holdout-g.json) [H](benchmarks/holdout-h.json) | 71 | 3 | 6 | 19 |

[All predictions](benchmarks/results.json) include candidate rules and clarification
states. The local lock files document the process and allow source comparison.
They are self-recorded, without an external timestamp. Rounds A and C missed
the threshold. B still collapsed two compound questions into one. D improves
coverage of conversational wording. Different rounds have different prompts,
so the rows cannot isolate the effect of any single change.

The [original 24 prompts](questions.json), [44 practice prompts](benchmarks/practice.json)
and first three rounds form 368 regression inputs. None counts toward the 100
final prompts. This is an iterative synthetic evaluation with paired translations,
limited topics and related AI writers. Scores here cannot estimate real user
accuracy or the correctness of a ledger.

## Every fourth-round miss

| Pair and language | Expected | Outcome | Point of confusion |
| --- | --- | --- | --- |
| G4 EN | screen | clarify | Verbal report with no trade records |
| G5 ZH | missing | quote | A buy confirmation obscured a missing sale |
| G7 EN | quote | paper | Closing-price gain with no sale |
| G16 ZH | duplicate | clarify | Same time and amount, distinct trade IDs |
| G24 EN | mixed | duplicate | Only the duplicate import was recognized |
| H2 ZH | sequence | abstain | Colloquial request for a backup price |
| H6 EN | missing | abstain | Missing statements after purchase |
| H8 EN | quote | probe | Canceled order with zero shares filled |
| H9 EN | match | abstain | Depositary receipt versus ordinary shares |
| H12 ZH | fees | clarify | A fee that had yet to post |

These are suggestions for which card to read. The [ledger](rules.mjs) never
consumes them. For an uncertain result, ask separately about each issue and
inspect the event records.

## Reproduce

After the [locked install](README.md), run `node search-test.mjs` to reproduce the
four rounds. Run `npm run replay` to rebuild the image and check both methods
against the [saved comparison](benchmarks/comparison.json). Run `npm run render`
and `npm run test:web` to exercise all 100 final questions in Chrome.

## 中文摘要

新版會辨識中英文口語、分辨部分否定語句，遇到多個問題時嘗試要求釐清。
最後一輪先固定程式，再由兩位隔離的 AI 出題。共 40 組中英對照交易題和 10 組對照測試。
同一批 80 道交易題，舊版找對 14 題，新版找對 71 題，錯引 3 題、未選 6 題。
另外 12 道無關問題全數未推薦，8 道混合問題有 7 道要求分開釐清。
這些是合成題。有效收據能核對查過的規則，無法證明搜尋理解正確或款項已入帳。
在網頁勾選「只看失誤」就能重跑錯題，逐筆稽核則由獨立的交易資料判斷。
