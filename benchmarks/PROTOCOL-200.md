# Independent evaluation protocol

Freeze the current ten-card matcher (intent.mjs) before commissioning any prompts.
Preserve version D (search.mjs), which produced 71/80 on a previous set.
This commit precedes question writing. All previous questions are development data.

- Four separate AI writers with no access to code, prior questions or one another.
- 50 original, unpaired prompts per writer. Two writers in Traditional Chinese and two in English.
- Each writer contributes four per card, six unrelated, and four with multiple issues.
- Score the original labels without edits. Check wording for duplicates within and across sets.
- A single-issue success requires one exact expected card. Report wrong and withheld recommendations separately.
- On 24 unrelated and 16 mixed prompts report both non-selection and actual clarification. Never treat an abstention on a single issue as a correct answer.
- Compare the frozen versions on the same inputs. Separate routing from receipt integrity and ledger correctness.
- Aspirational targets for the 160 single-issue prompts are over 95% correct and below 2% wrong. Publish all outcomes even if the targets are missed. Keep the blind results attached to this exact matcher. No relabelling or selecting the best subset.
- Do not treat synthetic questions as real-user accuracy. Re-run both matchers and the decision controls in CI.
