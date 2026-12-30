import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { auditBatch } from './batch.mjs';

function readInput(file) {
  const fd = file ? openSync(file, 'r') : 0;
  try {
    if (file && !fstatSync(fd).isFile()) throw new Error();
    const buf = Buffer.alloc(2 * 1024 * 1024 + 1);
    let size = 0;
    while (size < buf.length) {
      const n = readSync(fd, buf, size, buf.length - size, null);
      if (!n) break;
      size += n;
    }
    if (size >= buf.length) throw new Error();
    return new TextDecoder('utf-8', {fatal: true}).decode(buf.subarray(0, size));
  } catch {
    throw new Error('Could not read UTF-8 input within 2 MiB.');
  } finally {
    if (file) closeSync(fd);
  }
}

async function singleReport(input, format, version = 'v1') {
  let policy;
  try {
    const {verifyPolicy} = await import('./policy-core.mjs');
    policy = verifyPolicy(version);
    if (policy?.version !== version) throw new Error();
  } catch {
    throw new Error('Could not verify the requested policy. No batch report issued.');
  }
  return {...auditBatch(input, format, policy), policy};
}

// Share the bounded UTF-8 reader. Only write a complete, serialized report.
export async function runBatchCLI(compare) {
  const [arg, version, extra] = process.argv.slice(2);
  const stdin = arg === '--csv' || arg === '--json';
  const format = stdin ? arg.slice(2) : extname(arg ?? '').slice(1).toLowerCase();
  if (extra !== undefined || !['csv','json'].includes(format) ||
      (version !== undefined && (compare || !['v1','v2'].includes(version)))) {
    const usage = compare ? 'policy-compare-cli.mjs (FILE.csv | FILE.json | --csv | --json)' :
      'batch-cli.mjs (FILE.csv | FILE.json | --csv | --json) [v1 | v2]';
    console.error('Usage: node ' + usage);
    process.exitCode = 2;
    return;
  }
  try {
    const input = readInput(stdin ? null : arg);
    const result = await (compare ?? singleReport)(input, format, version);
    process.stdout.write(JSON.stringify(result, null, 2) + '\n');
  } catch (error) {
    console.error(error.code ? 'Could not open input.' : error.message);
    process.exitCode = 1;
  }
}

if (import.meta.main ?? (fileURLToPath(import.meta.url) === process.argv[1])) await runBatchCLI();
