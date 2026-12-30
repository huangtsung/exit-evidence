# Round 3 · locked evaluation

Freeze the standalone card matcher in router.mjs before any new writing.
The baseline is intent-next.mjs at 6b94b722e5bdf040196633d5250cf1ab1aa77379.
Earlier prompts (468 + 200 + 200) are development data. Never use the new
questions to change this release's matcher or labels.

Four separate AI writers with no access to files, code, prior questions or
one another each supply 50 new synthetic prompts, four per single topic,
six ordinary unrelated questions, and four two-issue questions. Use two
writers per language. Do not translate across languages. Normalize with
NFKC, lowercase, letters and digits. Replace normalized duplicates only
before scoring, under the same label. Report all exclusions or replacements.

For each version, count exact matches, wrong recommendations and withheld
recommendations out of 160. Separately report withholding and explicit
clarification on 16 mixed questions, and abstention on 24 unrelated ones.
Score both versions on the same untouched set. Publish every row, including
misses, regardless of the result. Do not merge a second pass into this score.

This evaluates card routing, one suggestion at most. Manual choices,
policy interpretation, window checks, accounting, actual Knolo retrieval
and receipt binding are separate checks. No synthetic score estimates
accuracy for live users or guarantees a correct financial conclusion.
