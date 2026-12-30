# Synthetic acceptance check

An isolated AI reviewer simulated a customer. No external customer or human tester participated. The reviewer could read [BATCH.md](BATCH.md) and [POLICY.md](POLICY.md), including their worked examples, and received the JSON field contract from the coordinating AI. The reviewer did not open implementation files, prior test files or sample files.

Before running the comparison CLI, the reviewer created [18 fictional lots](samples/independent.json) across three assets, worked out [expected decisions](samples/independent-expected.json) by hand and sent both SHA-256 digests to the coordinator. The [test](independent-test.mjs) checks those digests with LF line endings. It calls the public CLI as a child process and imports only Node built-ins.

After the [one-time setup](BATCH.md), run these from the project root with Node 24.

```sh
node policy-compare-cli.mjs samples/independent.json
node independent-test.mjs
```

| Policy | Counted | Excluded | Subtotal in cents |
| --- | ---: | ---: | ---: |
| v1 | 8 | 10 | +890 |
| v2 | 5 | 13 | 0 |

Rows 7, 8 and 9 miss the shorter window by 1, 500 and 1,000 ms. Their v1 net amounts sum to 1,209 − 330 + 11 = 890 cents. Row 14 has only a quote. Its exclusion changes from `quote` to `sequence` while both amounts stay null.

Five additional runs via standard input cover an all-excluded subset, a break-even fill, a single fill that misses only v2, the quote-only row and a reversed pair sharing a sale ticket. A batch with no qualifying lots has subtotal `null`. A qualifying flat batch has subtotal `0`. This exercise checks the reported decisions on fictional inputs. It cannot verify actual trades or customer demand.
