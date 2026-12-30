# Can the matcher choose the right card?

[Explore all three sets](https://huangtsung.github.io/exit-evidence/#ask) · [繁體中文](https://huangtsung.github.io/exit-evidence/review.html#ask)

## Round 3 · current release

The [freeze commit](https://github.com/huangtsung/exit-evidence/commit/3f19aa199225d4876f7f170ae41f5be88d29d9f3)
locked the [router](router.mjs) and [protocol](benchmarks/ROUND3.md)
before four new AI writing sessions began. The previous release and the
new router saw the same 200 fresh questions. See [all predictions](benchmarks/round3-results.json)
or [try a missed example](https://huangtsung.github.io/exit-evidence/#ask).

| Version | Exact / 160 | Wrong | Withheld | Mixed clarified / 16 | Unrelated declined / 24 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [Previous](intent-next.mjs) | 117 | 11 | 32 | 14 | 24 |
| [Current](router.mjs) | **122** | **6** | **32** | **15** | **24** |
| Previous · Traditional Chinese | 61/80 | 7 | 12 | 7/8 | 12/12 |
| Current · Traditional Chinese | 64/80 | 5 | 11 | 8/8 | 12/12 |
| Previous · English | 56/80 | 4 | 20 | 7/8 | 12/12 |
| Current · English | 58/80 | 1 | 21 | 7/8 | 12/12 |

Exact recommendations rose from **73.1% to 76.3%** of single-issue questions.
Six wrong suggestions (3.75%) and 32 withheld still fall short of the original
targets. Among 128 suggestions, 122 were correct (95.3%). That last percentage
excludes withheld cases. It is unsuitable as an overall accuracy measure.

Where did the five extra correct suggestions come from? On complete paper
transactions the count rose from 12 to 15 out of 16. Quotes, quantity matching
and review gained one each. Timing lost one to withholding. Three of the six
remaining errors involve missing exits. For instance, `round3-zh-a-44`
describes an unsynced sale record and gets a paper subtotal card. On the
mixed question `round3-en-b-12` the matcher notices an unknown fee and
misses a possible duplicate. Manual choices leave the predictions unchanged.

Before scoring, normalized duplicate detection identified one repeat
(`round3-en-a-41`, unrelated). Its writer replaced only that question under
the same label. The final set has no normalized repeats internally or against
868 earlier prompts. No labels changed. The frozen router was left untouched.
The [development checks](ROUTER.md) and three evaluation rounds have
different purposes. Only within-round comparisons use identical questions.
The 40 controls are separate from the 160 single-issue questions. Selecting
a card does not test offset parsing, ledger arithmetic or Knolo retrieval.

## Round 2 · archived

Each row below uses the **same** 200 questions. A correct answer on a
single issue requires the exact expected card. The final two columns are
separate controls. They do not add to the numerator.

| Version | Correct / 160 | Wrong | Withheld | Mixed clarified / 16 | Unrelated declined / 24 |
| --- | ---: | ---: | ---: | ---: | ---: |
| [D, historical baseline](search.mjs) | 109 | 18 | 33 | 14 | 23 |
| [First freeze](intent.mjs) | 120 | 10 | 30 | 11 | 23 |
| [Second freeze](intent-next.mjs) | 125 | 7 | 28 | 11 | 23 |
| Second freeze · Traditional Chinese only | 65/80 | 2 | 13 | 4/8 | 11/12 |
| Second freeze · English only | 60/80 | 5 | 15 | 7/8 | 12/12 |

The second freeze scored **78.1% correct** and **4.4% wrong** on single
issues. This misses the original goals of over 95% and below 2% respectively.
The router picked one card on five compound questions and on a photo-import
question. No selections on mixed prompts were silent abstentions.

Five of the seven single-issue mistakes concern a complete simulated round
trip with known costs. Two describe prices without execution. For example,
see `fresh-en-b-7` and `fresh-zh-b-21` in the [raw results](benchmarks/replication-results.json).
Use the fact selector to inspect another card and its original receipt.
A human selection is separate from automatic scoring. A suggested rule
cannot change a ledger total.

## What was frozen

1. [Initial commit](https://github.com/huangtsung/exit-evidence/commit/11247ccb860f6777e0ae94039deb808701436266)
   recorded the [protocol](benchmarks/PROTOCOL-200.md) and initial matcher.
   On [round 1](benchmarks/blind-results.json), D yielded **117** correct,
   **14** wrong and **29** withheld. The first freeze yielded **132** correct,
   **6** wrong and **22** withheld. It clarified 11/16 mixed issues versus
   15/16 for D. Both declined every unrelated question.
2. Those 200 questions became development data. The [changes](NEXT.md)
   resolved all first-set examples on recheck. They cannot be used to
   estimate performance on new wording.
3. [Second commit](https://github.com/huangtsung/exit-evidence/commit/9cdabce384d5f9cadf87803ea7ca7435b81b1020)
   preserved the first results, locked the second router and set a
   [replication protocol](benchmarks/REPLICATION.md) before the next writers
   received their assignments. The planned comparison uses the two freezes.
   D is an additional historical baseline on the same fresh questions.

Each round used four separate AI writing sessions without access to the
source, prior questions or one another. Each wrote four examples per card,
six unrelated questions and four with multiple issues. Two writers used
Traditional Chinese and two English. They supplied the original labels.
These are synthetic, unpaired prompts and can share style or concepts.
There was no human labeling panel or live user sample.

The check lowercases normalized text (NFKC) and removes non-letters and
non-digits. In round 1 one unrelated question repeated a development item
and was replaced by its author before scoring. In round 2 there were no
normalized duplicates against the earlier 468 development prompts, the first
200, or within the new set. No labels were edited. The sets differ in
difficulty. Compare versions within a set.

## Reproduce

```sh
node blind-test.mjs
node next-test.mjs
node replication-test.mjs
node router-test.mjs
node round3-test.mjs
npm run replay
```

The first, third and fifth scripts check source hashes, distributions, individual
predictions and the complete saved reports. The second and fourth check regressions.
The replay runs the deployed router on all three sets and verifies every selected
key against a live Knolo search on the rebuilt pack, once per distinct key.
Only the ten controlled search keys enter that step. Matching a card's ID
cannot establish that it was the right answer to the user's question.

[Earlier evaluations](SEARCH.md) are preserved as history.
