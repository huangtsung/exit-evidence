# Exit Evidence

**Can I count this gain?** A bilingual Knolo V5 knowledge pack and a paper-trade review exercise.

A second reviewer sees a simulated purchase at $20 and a possible exit at $28.
The fallback was requested **400 ms before** the primary rejection. A plausible
price has appeared in the wrong order. Even after the time is fixed, there is
still no fill. Which records belong in the subtotal?

Open [review.en.html](review.en.html) or [review.html](review.html) in a browser
after downloading. Both work offline. In A01, try all three states and expand the
receipt, the rule and the raw record. No service, sign-in, model or wallet is required.

| A01 scenario | Reason | Closed subset | Cash |
| --- | --- | ---: | ---: |
| Original | Request at 5.700 s precedes rejection at 6.100 s | −$1.50 | $0 |
| Later request | Request at 6.400 s. Only a quote at 6.750 s | −$1.50 | $0 |
| Separate paper fill | New S-A01 linked to Q-A01 at 6.940 s | +$6.00 | $0 |

A11 contributes $5.50 and A12 contributes −$7.00 in all three replays. Only the
third adds $28 − $20 − $0.25 − $0.25. The figures describe closed synthetic lots.
The unknown exits remain unknown. No conclusion about total performance is possible.

## What a receipt can tell you

A valid receipt for a different rule still verifies. An empty search can also
produce one. The application checks three questions separately.

1. **Integrity.** Can the official verifier replay this redacted search and the authorization against the pinned image?
2. **Relevance.** Is the returned object the full, authorized card for this exact rule? Does its text equal the bilingual source? Does the citation digest cover this exact bundle?
3. **Decision.** Do independent checks of the synthetic lot, timing, quantity, execution references and integer-cent fees permit a paper subtotal? The lookup never authorizes a payment.

The rule cards are in [corpus](corpus). They also cover duplicate IDs, fee
omissions, partial quantities, screenshots and diagnostic quotes. The 2,000 ms
window is a teaching convention for this example. These cards give reviewers
a scoped policy, without making claims about a particular trading venue.

## Check the supplied proof

Tested on Windows x64 with Node 24.24.0. Install dependencies once in this
directory with Node 24 and npm. The test and replay then work offline.

```sh
npm ci --ignore-scripts --no-audit --no-fund
node test.mjs
node verify.mjs
node run-local.mjs
```

To replay one saved query directly with the official CLI, run these from the project root.

```sh
node node_modules/@knolo/cli/bin/knolo.mjs receipt verify evidence/sequence.receipt.json --pack evidence/files.v5
node node_modules/@knolo/cli/bin/knolo.mjs receipt cite evidence/sequence.receipt.json --pack evidence/files.v5
```

The [verification output](evidence/sequence.verify.json) and
[citation](evidence/sequence.cite.json) correspond to the [saved bundle](evidence/sequence.receipt.json).
Inspect [index.json](evidence/index.json) for all ten receipt identifiers and the
Chinese title probes. The HTML shows saved references. It does not run a verifier.

| Pin | Value |
| --- | --- |
| Image | [files.v5](evidence/files.v5) |
| SHA-256 | `bd578400ff4c93f1fe25b453bd772e14df10b83db1dbe4ca46ab35bf9b0698bf` |
| stateRoot | `sha256-c395c52f18e211bbf36ee8507d92781ab68e521283aec31d7d77ecfa42638405` |

## How the replay works

- The driver copies ten allowlisted Markdown cards into a fresh local folder.
  Only the files scope is populated. Skills, memory, transcripts and auto-rebuild are disabled.
- It invokes Knolo Box 0.1.2 to build and export a V5 image. The receiver uses
  the exported copy, a read-only policy and a separate audit directory.
- Knolo MCP 0.2.4 runs over stdio with protocol 2025-11-25. The driver sends
  a real `knolo_search` per rule. Knolo CLI 6.2.11 exports redacted bundles,
  verifies them and emits citations. Core 6.2.4 checks each replay.
- A second check binds the result to the intended card and the exact local text.
  The exercise rejects swapped sale tickets even when the sum would stay the same.
- Fresh runs go into `.scratch/proof-*/evidence`. Receipt IDs, times and bundle
  digests can differ. Both the included proof and the rebuilt proof must match
  the image pins above. The files in `.scratch` contain local paths. Keep them local.

## Observed checks and limits

The 13 constructed records exercised 10 rules. The check suite includes
41 boundary and mutation cases, a swapped pair, a differing fill price and three
A01 outcomes. All ten controlled English lookup keys returned the intended
single card. Each of ten Chinese title queries returned the expected card first.
These are exact lookups on a small curated set. Free-form retrieval accuracy is unmeasured.

An unrelated query returned zero hits with a receipt. Altering a plan or image
failed replay. A genuine paper-subtotal receipt passed replay alone and was
rejected when attached to the timing rule. The included bundle redacts the
caller. Search terms remain visible.

There is no live feed, wallet integration, execution, portfolio valuation or
proof of an external source. A person must reconcile real-world or unsupported
records separately. This example cannot authenticate a broker statement.
The source notes are fictional and remain in Traditional Chinese in both raw views.

## Sources and permission

Original synthetic cases, bilingual teaching cards and code developed with
OpenAI Codex assistance. The application uses published Knolo packages.
See [pack sharing](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/pack-share-mount.md),
[portable receipts](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/receipt-bundle.md)
and [citation scope](https://github.com/HiveForensics-AI/knolo-core/blob/main/docs/guides/verified-answer.md).
For [Knolo Open-Source Challenge, lane 3](https://github.com/HiveForensics-AI/knolo-core/issues/294).

This project is offered under [Apache-2.0](LICENSE). External packages retain
their own licenses and are excluded from the archive.
