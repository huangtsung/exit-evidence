# Reconcile synthetic fills and daily cash

[Try the two-day example](https://huangtsung.github.io/exit-evidence/#broker) · [繁體中文](https://huangtsung.github.io/exit-evidence/review.html#broker) · [Fills CSV](samples/broker-fills.csv) · [Cash CSV](samples/broker-cash.csv)

Why did cash rise by $27.70 when the closed shares lost $1.23? The example
separates a deposit, a withdrawal, a dividend, a fee and the cost of two
unsold shares. Pick **1¢ short** to change the second reported balance from
$1,027.70 to $1,027.69. The importer shows the difference and withholds
the FIFO result. **Missing fee** leaves the X04 commission blank. That
stops the calculation even when a net amount is available.

All rows were invented. Use only fictional data. The sample uses one
synthetic USD account, whole shares, no opening inventory and trade-date
cash. Matching the supplied numbers establishes internal consistency only.
It cannot establish completeness, execution authenticity, actual payments,
settlement, tax basis or account performance.

## Field provenance and scope

Interactive Brokers documents customizable fields and field order in
[Flex Queries](https://www.ibkrguides.com/orgportal/performanceandstatements/flex.htm).
Its [Trades reference](https://www.ibkrguides.com/reportingreference/reportguide/tradesfq.htm)
describes execution detail, signed proceeds, commissions, tax and net cash.
The [Cash Report reference](https://www.ibkrguides.com/reportingreference/reportguide/cash%20reportfq.htm)
distinguishes trade-date balances from settled cash. Only the field concepts
inform this exercise. The files are a **custom normalized subset**. The program
does not read arbitrary broker exports or authenticate documents. No broker
account, API, script, downloaded statement or endorsement is involved.

| Source concept | Teaching format |
| --- | --- |
| Execution detail | One execution per row. Set Account Alias to `DEMO`, Level of Detail to `EXECUTION` and Asset Class to `STK`. Currency and IB Commission Currency are both `USD`. |
| Trade ID and Symbol | Use `X` plus 1–20 uppercase letters, digits or hyphens for a unique fictional execution ID. Use `SIM-` plus 1–12 uppercase letters or digits for a stable instrument ID. |
| Trade Date and Trade Time | Use YYYY-MM-DD and HH:MM:SS in a single report clock. Each symbol needs an unambiguous order within each day. |
| Quantity and Trade Price | Positive quantity for BUY, negative for SELL. Absolute quantity 1–99,999,999 shares. Price is strictly positive. |
| Proceeds and Net Cash | Signed proceeds equal minus signed quantity times price. Add the signed commission and taxes to obtain net cash. Fees and taxes are deductions or explicit zeros. |
| Cash Report | One row per supplied day, including every execution date. Use the same alias and currency. Supply starting and ending cash, deposits and dividends as inflows, withdrawals and other fees as deductions. Each adjustment category requires an explicit value. |

Both CSVs must follow the sample headers and column order. Each input supports
1–2,000 data rows, up to 2 MiB of UTF-8, optional BOM, LF or CRLF, and optional
whole-cell double quotes. No embedded commas, line breaks, extra columns or
free text. Money uses decimal dollars below $100 million in absolute value,
up to two decimal places, with no grouping, exponent or implied rounding.

This exercise assumes the complete history within its scope. It cannot detect
an omitted date with no recorded executions, mutually offsetting omissions,
a false starting balance or an undisclosed initial holding. It does not model
FX, rebates, shorts, fractional shares, corporate actions, cancellations,
tax elections or settlement timing. Keep such records out of this profile.
Never infer a missing cost from a balancing figure.

## Reproduce the example

From the repository root with Node.js 24 or later, run

```sh
node broker-cli.mjs samples/broker-fills.csv samples/broker-cash.csv
node broker-test.mjs
```

The CLI prints JSON. Exit 0 means the supplied arithmetic balanced, 1 means
review required, 2 means a usage or file-processing error. The browser and
CLI call `reconcileBroker(fillsCSV, cashCSV)` from [broker.mjs](broker.mjs).
Every `*Cents` value is an integer or `null` for an unavailable quantity.
Read `issues` for source file, physical line and reason. Line 0 applies to
the file as a whole. Submitted invalid text is omitted from diagnostics.
A successful JSON report includes normalized fictional executions. The page
processes input locally. Saving a report creates a separate file.

| Trade date | Start | Net trades | Adjustments | Expected | Reported | Gap |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Feb 3 | $1,000.00 | −$101.14 | +$100.00 | $998.86 | $998.86 | $0.00 |
| Feb 4 | $998.86 | +$77.89 | −$49.05 | $1,027.70 | $1,027.70 | $0.00 |

Each day starts with the stated opening balance. Add net trade cash and
adjustments. The gap is reported minus expected. The opening gap is today's
opening minus the previous reported close. On Feb 4, the withdrawal of $50,
dividend of $1.20 and other fee of $0.25 combine to −$49.05.
Trade-level fees and taxes already entered net trade cash.

The importer sorts by execution time and takes the oldest remaining purchase
of the same symbol first. For each fee or tax of C cents on Q shares, assign
the first k shares a cumulative floor(C × k / Q) cents. Subtract consecutive
cumulative values to obtain each slice. For X01, a five-cent commission on
three shares gives three cents to the first two shares and two cents to the
last one. This convention preserves every cent when a sale spans purchases.

| Purchase → sale | Shares | Cost with charges | Net proceeds | Simulated result |
| --- | ---: | ---: | ---: | ---: |
| X01 → X04 | 2 | $20.03 | $23.97 | +$3.94 |
| X01 → X05 | 1 | $10.02 | $9.99 | −$0.03 |
| X02 → X05 | 3 | $33.02 | $29.94 | −$3.08 |
| X03 → X06 | 2 | $40.02 | $37.96 | −$2.06 |
| X02 still open | 2 | $22.02 | — | — |

Closed slices sum to **−$1.23**. Subtract the remaining cost of $22.02 to
get **−$23.25** in trade cash. Add $50.95 in net adjustments to explain the
**+$27.70** change in cash. The importer checks this cash identity before
returning any simulated result. A purchase with no sale has a null result.
An actual break-even sale in the simulation has a numeric zero.

## Where the Knolo cards apply

The [one-lot rules](rules.mjs) and [batch audit](BATCH.md) still require a
complete matching exit. This separate importer never turns proposed FIFO
slices into execution tickets or adds them to the one-lot subtotal.
`balanced` describes the supplied cash arithmetic. Reviewers still inspect
splits and open positions. The UI displays saved lookups by the exact
`rule` and `query` in `handoffs`. Each receipt covers the original card
lookup only. The FIFO policy and cash arithmetic are local code.

| Condition | Card | Action |
| --- | --- | --- |
| Proposed split or inventory shortfall | [quantity mismatch](corpus/match.md) | Inspect proposed splits. An unsupported sale stops the run. |
| Shares left open | [missing exit](corpus/missing.md) | Carry cost, leave open result unknown. |
| Missing or invalid charges | [unknown fees](corpus/fees.md) | Check the source. Zero must be explicit. |
| Repeated execution ID | [duplicate ticket](corpus/duplicate.md) | Identify both lines. Neither wins. |
| Cash gap, ambiguous order or unsupported input | [manual review](corpus/review.md) | Stop and check independent records. |

A blocking issue withholds all FIFO matches and realized totals. Cash
differences retain the daily arithmetic so a reviewer can inspect the gap.
Malformed input stops at the first detected error. The tests check the
example by hand-computed amounts, shuffled rows, quarantine cases,
fee conservation, CLI behavior and both languages' saved lookup keys.
