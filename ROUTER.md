# Bilingual question routing after replication

Run `node router-test.mjs` with Node 24. The router works offline with no
imports. The tests read the archived prompts and expected labels. The router
only receives the question text.

## Known-question regression

These questions were available during development. Results on them cannot
estimate performance on new questions. The [original reports](EVALUATION.md)
retain the predictions made before the respective prompts were inspected.

| Source | Passing checks |
| --- | ---: |
| Development questions in Chinese and English | 468/468 |
| Original boundary cases and earlier supplemental cases | 112/112 |
| Additional boundary cases, including mixed languages | 45/45 |
| Canonical lookups | 10/10 |
| First archived evaluation | 200/200 |
| Second archived evaluation | 200/200 |

Each archived evaluation has 160 single-topic prompts, 16 mixed prompts and
24 unrelated prompts. A mixed prompt passes if the router requests
clarification. The boundary cases with expected candidate lists also test
which topics it suggests.

## Interface

`routeQuestion(text)` returns `status`, `rule`, `candidates`, `query` and
`signals`. A single candidate gives `match` and a fixed search query.
Multiple candidates give `clarify`. No candidates give `abstain`. Only
`match` sets a non-null rule and query. Inputs longer than 600 UTF-16 code
units or empty after trimming are declined before normalization. Signals
can contain fragments of submitted text. Keep them local.

The matcher builds on [intent-next.mjs](intent-next.mjs). It recognizes
known expenses before deduction, pricing of open holdings, missing closing
records, repeated imports, and explicit changes of topic across languages.
It compares some Chinese quantities with Arabic digits. Deadline questions
can suggest the sequence card. Policy version selection and evidence checks
belong to the caller.

## Limits

A match suggests reading material. It cannot verify an execution, calculate
profit, confirm a payment or decide whether a deadline passed. Abbreviations,
multi-leg fills, implicit topic changes, unusual numeral formats and unrelated
requests with similar wording can still produce incorrect suggestions.
Freeze the exact router bytes before soliciting independent evaluation prompts.
