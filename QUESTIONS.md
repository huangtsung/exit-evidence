# Why do autumn leaves change colour?

That question retrieves a trading rule in the original search. The [missing-exit card](corpus/missing.md)
says that a gap **leaves** a lot open. The English word overlaps, the match is partial
and the receipt verifies. No card in this pack explains the seasons.

The exercise asks which rule a reviewer should read. It never infers a fill or
authorizes a subtotal from a question.

## Reproduce the comparison

After the [one-time installation](README.md), run `node questions.mjs` for the
saved regression checks or `node run-local.mjs` for a fresh build and MCP run.
The [fixed inputs](questions.json) contain one English and one Traditional Chinese
question per card, plus two unrelated pairs. [Every ranked list and retry](question-results.json)
is included, even if the raw search returned nothing or ranked the wrong card first.

| Language | Raw top result correct | Assisted single full match correct | Unrelated prompts with a raw hit | Assisted abstentions on unrelated prompts |
| --- | ---: | ---: | ---: | ---: |
| English | 8/10 | 10/10 | 1/2 | 2/2 |
| Traditional Chinese | 0/10 | 10/10 | 0/2 | 2/2 |

These are development fixtures, seen while designing the extractor. They measure
regressions on this pack alone. They cannot predict how often an unseen paraphrase
will work. The two columns also use different criteria.

* **Direct.** Submit the whole question unchanged to Knolo MCP with a limit of three.
  Count the top hit, including partial matches. The blank-fee question ranked
  `paper` first. The repeated-ID question ranked `review` first. All ten
  Chinese questions returned zero hits.
* **Assisted.** Read only the ten card bodies, excluding headings and controlled
  query keys. The [extractor](questions.mjs) receives no test labels. It chooses
  an extract from local text and sends a separate search to the same server.
  Return a candidate only for one `all` hit. The expected label enters the
  scoring step after retrieval. A mismatch fails the test.

For English, at least two distinct words of four or more letters must overlap
after removing Knolo stopwords. Each word contributes the inverse of the number
of cards containing it. A unique highest score supplies the two rarest overlapping
words. For example, the blank-fee question becomes `blank zero`.

For Chinese, select the longest shared span of 4–32 Han characters that occurs
in the question and the card text. Withhold the query if the best span length
ties across cards. Search a whole matching clause, choosing the shortest within
the winning card. For example, `買入後觀察中斷了，能不能拿現在的價格補上？`
becomes `不補現在的價格`. The expansion includes source language the person
did not type. It must never be presented as their original wording.

## What the tests establish

The live run exports and replays 44 caller-redacted receipts, 24 direct and
20 assisted. Each replay checks the normalized query and the identities of the
returned and authorized objects against the live MCP response. The ten card
identities come from the separate [source checks](bind.mjs). Local bundles stay
under `.scratch/proof-*/questions/`. The committed report omits IDs and times
so every deterministic row can be compared on the next run.

Vocabulary overlap can fail on synonyms or select a misleading card for a
negation or mixed question. Even a single full match only identifies something
to read. The evaluator still requires structured synthetic records.

這組測試只比較檢索到哪一張規則卡。原句與補全後的查詢分開記錄。
換個說法、加上否定或把兩個問題放在一起，都可能讓系統找錯規則。
即使檢索成功，也無法證明已經成交。是否計入模擬小計仍須核對逐筆紀錄。
