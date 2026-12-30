import {openSync,closeSync,readSync,fstatSync} from 'node:fs';
import {reconcileBroker} from './broker.mjs';

function csv(path) {
  const fd = openSync(path,'r');
  try {
    if (!fstatSync(fd).isFile()) throw new Error();
    const buf = Buffer.alloc(2097153);
    let n = 0;
    while (n < buf.length) {
      const bytes = readSync(fd,buf,n,buf.length-n,null);
      if (!bytes) break;
      n += bytes;
    }
    if (n === buf.length) throw new Error();
    return new TextDecoder('utf-8',{fatal:true}).decode(buf.subarray(0,n));
  } finally { closeSync(fd); }
}

const args = process.argv.slice(2);
if (args.length!==2) {
  console.error('Usage: node broker-cli.mjs FILLS.csv CASH.csv');
  process.exitCode = 2;
} else {
  try {
    const report = reconcileBroker(csv(args[0]),csv(args[1]));
    process.stdout.write(JSON.stringify(report,null,2)+'\n');
    if (report.status!=='balanced') process.exitCode = 1;
  } catch {
    console.error('Failed to process two local UTF-8 files of up to 2 MiB each.');
    process.exitCode = 2;
  }
}
