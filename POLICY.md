# One request, two verified deadlines

A synthetic A01 purchase costs 2,000 cents. The primary route returns
`no-route` at 6,100 ms. The alternate request goes out at 7,600 ms. A quote
arrives at 7,700 ms and a separate paper fill at 7,800 ms. The delay under
review is **1,500 ms**, measured to the request.

| Same lot, same query | Verified limit | Paper cents | Why |
| --- | ---: | ---: | --- |
| [v1](policy/v1/window.md) · [receipt](policy/v1/window.receipt.json) | 2,000 ms | +750 | 2,800 − 2,000 − 25 − 25 |
| [v2](policy/v2/window.md) · [receipt](policy/v2/window.receipt.json) | 1,000 ms | `null` | Request missed the deadline by 500 ms |

Only strictly positive delays up to and including the stated limit qualify.
The v2 row is excluded. The internal accumulator starts at zero. With no counted rows, the batch report shows count 0 and subtotal `null`. A
break-even fill would have count 1 and paper cents 0. Both deadlines are
invented teaching rules. The example makes no claim about actual orders,
funds or the rules of any venue.

## Reproduce locally

Use Node 24. Install the locked dependencies once with
`npm ci --ignore-scripts --no-audit --no-fund`. Both commands then work offline.

```sh
node policy-test.mjs
node policy-replay.mjs
```

The [test](policy-test.mjs) replays both saved bundles and checks the
[viewer snapshot](policy/snapshot.json) against the verified output.
The [rebuild](policy-replay.mjs) stages two Markdown files per version in a
fresh directory. Each version gets its own window card and a copy of the same
[execution card](policy/fills.md). Knolo Box builds and exports only the files
scope. The reader mounts that export. A real Knolo MCP stdio search runs
`fallback deadline`, then `execution evidence` as a negative control. Knolo CLI
exports redacted receipts, verifies them and emits citations. Both execution
receipts verify successfully and both fail the deadline check.

Only the images, pins, object identities and applied clauses must reproduce.
Receipt IDs, times and citation digests can change. New files stay under
`.scratch/policy-*/`. Keep those directories local. They include absolute paths,
reader configurations and unredacted audit records.

To check one published receipt directly, run these commands from the repository root.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify policy/v2/window.receipt.json --pack policy/v2/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite policy/v2/window.receipt.json --pack policy/v2/files.v5
```

## How the verified bytes change the calculation

```js
import {policySnapshot} from './policy-core.mjs';
import {audit} from './rules.mjs';

const {lot, v1, v2} = policySnapshot();
for (const policy of [v1, v2]) {
  console.log(policy.receiptId, policy.clause, audit([lot], policy).rows[0]);
}
```

1. [verifyPolicy(version)](policy-core.mjs) accepts only `v1` or `v2`. It
   checks the local pins against release constants, hashes the image, mounts
   it and checks its state root. [v1 pin](policy/v1/pin.json) · [v2 pin](policy/v2/pin.json)
2. Knolo Core replays the query and authorization. The app checks the
   redacted reader, the read-only access policy, the stored verification
   report and the citation digest over the exact bundle bytes. The published
   bundle digests are pinned separately. [v1 citation](policy/v1/window.cite.json) · [v2 citation](policy/v2/window.cite.json)
3. The canonical query and plan must return one complete, authorized
   `cards/window.md` object. Its text must match the corresponding source.
   The parser reads the returned byte range in the verified image. It requires
   one final JSON block, e.g. `{"version":"v2","fallbackWindowMs":1000}`.
   The version must match and the window must be an integer from 1 through
   60,000 ms. Duplicate keys and additional fields fail the canonical form.
4. [audit](rules.mjs) applies the extracted number to the delay. All other
   evidence checks still apply. The original exercises keep their default
   2,000 ms window when called without a policy. A versioned caller must stop
   on verification failure. Never retry with the default.

The evaluator handles arithmetic only. Use `verifyPolicy(version)` before
passing a policy to it. The static viewer displays saved references and
recalculates the example locally. Run Node for receipt verification. The
public repository pins are the trust anchor. The bundle records a lookup
and leaves the query visible. It cannot establish who issued a real-world
policy or whether the input events occurred.

## Independent checks

A hand-classified table covers −1, 0, 1, 999, 1,000, 1,001, 1,500, 1,999,
2,000 and 2,001 ms. Both versions are crossed with two quotes, three fill
amounts, three purchase-fee states and six execution scenarios. A separate
integer ledger checks the row amount, count and subtotal for **2,160**
evaluations. It expects 60 gains, 20 break-even results, 40 losses and
2,040 exclusions. This bounded grid overlaps the original accounting tests.

Negative checks swap files between releases, change an image byte, alter the
plan and returned range, change the access policy, remove the clause and
supply malformed or duplicate fields. A separate parser test keeps the
version label fixed and changes a test-only limit from 1,499 to 1,500 ms to
check the boundary. Those temporary clauses have no release pins.
