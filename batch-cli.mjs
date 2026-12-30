import { closeSync, fstatSync, openSync, readSync } from 'node:fs';
import { extname } from 'node:path';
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

const [arg, extra] = process.argv.slice(2);
const stdin = arg === '--csv' || arg === '--json';
const format = stdin ? arg.slice(2) : extname(arg ?? '').slice(1).toLowerCase();
if (extra !== undefined || !['csv','json'].includes(format)) {
  console.error('Usage: node batch-cli.mjs FILE.csv | FILE.json | --csv | --json');
  process.exitCode = 2;
} else {
  try {
    const input = readInput(stdin ? null : arg);
    process.stdout.write(JSON.stringify(auditBatch(input, format), null, 2) + '\n');
  } catch (error) {
    console.error(error.code ? 'Could not open input.' : error.message);
    process.exitCode = 1;
  }
}
