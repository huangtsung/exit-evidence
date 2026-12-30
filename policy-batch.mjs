import { auditBatch } from './batch.mjs';
import { policySnapshot } from './policy-core.mjs';

function verifiedPolicies() {
  try {
    const { v1, v2 } = policySnapshot();
    // Never pass an absent policy to the exercise's optional argument.
    if (v1?.version !== 'v1' || v2?.version !== 'v2') throw new Error();
    return { v1, v2 };
  } catch {
    // Assertion details may contain local paths or bytes from corrupt files.
    throw new Error('Could not verify both policies. No batch report issued.');
  }
}

const decision = ({rule, paperCents}) => ({rule, paperCents});

export function compareBatch(input, format = 'json') {
  // Recheck both receipts on every call, before either calculation. Never
  // split rows by route or page. Duplicate tickets can span the whole batch.
  const policies = verifiedPolicies();
  const v1 = auditBatch(input, format, policies.v1);
  const v2 = auditBatch(input, format, policies.v2);
  const changes = [];
  for (const [i, before] of v1.rows.entries()) {
    const after = v2.rows[i];
    if (before.rule !== after.rule || before.paperCents !== after.paperCents) {
      changes.push({index: before.index, v1: decision(before), v2: decision(after)});
    }
  }
  return {v1, v2, changes, policies};
}
