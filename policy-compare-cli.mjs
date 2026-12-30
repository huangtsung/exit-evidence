import { runBatchCLI } from './batch-cli.mjs';

// Keep the row position for reconciliation. Do not export caller identifiers.
function publicReport(report) {
  return {...report, rows: report.rows.map(({index,rule,paperCents}) => ({index,rule,paperCents}))};
}

await runBatchCLI(async (input, format) => {
  const {compareBatch} = await import('./policy-batch.mjs').catch(() => {
    throw new Error('Could not load the policy verifier. Check the local installation.');
  });
  const {v1,v2,changes,policies} = compareBatch(input, format);
  return {v1: publicReport(v1), v2: publicReport(v2), changes, policies};
});
