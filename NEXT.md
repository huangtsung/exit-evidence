# Question routing after the blind evaluation

This page describes round 1 and the changes that followed. See the
[fresh round 2 results](EVALUATION.md) for the released version.

**The blind result remains 132 correct suggestions out of 160 single-topic
questions.** The team inspected the errors before changing the router. The
second row below measures regression coverage on those same questions. It
cannot estimate accuracy on unseen questions.

| Evaluation on 200 questions | Correct card | Wrong card | No card on a single topic | Mixed prompts clarified | Unrelated prompts declined |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Frozen router](intent.mjs), blind | 132/160 | 6 | 22 | 11/16 | 24/24 |
| [Revised router](intent-next.mjs), after inspection | 160/160 | 0 | 0 | 16/16 | 24/24 |

The [original predictions](benchmarks/blind-results.json) retain their frozen
labels. The revised module takes only the question text and uses no imports.
It suggests reading material. No suggested card establishes a fill or payment.

## What changed

- The router separates a second account, trade or issue when the wording
  signals a topic change. Follow-up sentences can still provide context.
- It distinguishes an empty portfolio before a trial from one emptied by a
  sale. It treats an unrecorded sale price as missing evidence and a zero
  entered in a worksheet as data entry.
- It groups currency aliases and checks delivery months in a contract context.
  Buying in August and selling in October can describe the same November option.
  Buying the November option and selling the December option changes the contract.
- Repeated identifiers across exports, oral claims, lookup receipts and
  fee uncertainty have separate checks. A missing sale fee need not mean that
  the entire sale is absent.

## Reproduce locally

Run `node next-test.mjs` from this directory. The [test](next-test.mjs)
checks 468 earlier prompts, 50 original boundary cases, 62 additional cases,
10 fixed lookups and the 200 post-evaluation prompts. A mixed prompt in the
200 requires clarification. The extra tests also check specific candidate
sets for mixed questions.

Unfamiliar aliases, omitted units and indirectly phrased topic changes can
still lead to mistakes. Use a new independently written set for a fresh blind
measurement. Freeze the exact module before collecting that set.
