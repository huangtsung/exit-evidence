# Fresh replication protocol

The first frozen router scored 132/160 on single issues, selected a rule on five of 16 mixed cases, and withheld on all 24 unrelated cases. Its outputs are preserved. The 200 examples are now development data for intent-next.mjs.

Freeze intent-next.mjs before asking a new group of four isolated AI writers for any examples. No access to prior questions, results, code, memory or other writers. Independent synthetic English and Traditional Chinese prompts, no paired translations. Use the [same class counts and scoring definitions](PROTOCOL-200.md). Before scoring, reject normalized exact repetitions from either the original 468 development questions, the first 200, or this new batch. Ask the author to replace only the duplicate under its original label. Keep all other questions and labels unchanged.

Run both intent.mjs and intent-next.mjs on this fresh set. The latter is the release candidate. Preserve all misses, wrong selections, withheld answers and clarification counts. Do not train on these questions before release. Keep this second result separate regardless of whether it is better. This is an evaluation of synthetic card selection, not a test of a model or of financial correctness.
