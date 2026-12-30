# How the local question router chooses a card

[The router](intent.mjs) suggests one of ten reading cards. It runs on the text
alone, with no account access or network calls. The result cannot establish that
a trade happened or that funds changed hands.

An empty portfolio and an unfilled sale can both involve zero shares. The verb
matters. “I own zero shares” describes inventory. “Zero shares were sold”
describes execution. A question about trying a price with empty inventory points
to the diagnostic probe. A canceled order with zero shares filled points to the
indicative quotation. If the history ends at a purchase and the sale is unknown,
the missing exit card explains the gap.

The router normalizes the input and looks for evidence of an entry, exit, price,
quantity, instrument and costs. It also checks for conflicting records, informal
claims, fallback timing and proof of payment. Explicit topic changes can separate
independent issues. A follow-up sentence can use information from the first.

| Result | What the caller can do |
| --- | --- |
| `match` | Look up the single suggested card using its fixed query. |
| `clarify` | Offer the candidate cards and ask which issue to examine first. |
| `abstain` | Ask for a shorter or more specific question. |

Only a match has a query. Keep `signals` local and display them as plain text.
They may contain fragments of the submitted question. The input limit is 600
UTF-16 code units before normalization.

## Reproduce the development checks

Run `node intent-test.mjs` from this directory. The checks cover 468 prompts
from the original questions, practice set and rounds A through H, including
both languages. There are also 50 boundary checks and 10 canonical queries.
All were available during development. Use fresh questions to assess performance
on unfamiliar wording.

The rules can miss new abbreviations, indirect statements and unfamiliar
instrument names. They can also combine unrelated clauses or mistake a price
for a quantity when units are omitted. A valid retrieval receipt verifies the
lookup for the chosen query. The reader still needs to confirm that the card
addresses the question.

The frozen SHA-256 of `intent.mjs` with LF line endings is
`69f63e87928f203ace2f72fa431333523ab61bf635926a0bb0bd9cf73bf5e000`.
