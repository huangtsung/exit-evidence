// SPDX-License-Identifier: Apache-2.0
// Exercise the actual server as a host would. The child can read this
// checkout only. It gets no API keys, filesystem write or network access.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { cpSync, copyFileSync, mkdirSync, mkdtempSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { createInterface } from 'node:readline';
import { fileURLToPath } from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = file => readFileSync(join(root, file), 'utf8');
const reference = JSON.parse(read('evidence/index.json')).verified;
const csv = read('samples/lots.csv');
const lots = JSON.parse(read('samples/lots.json'));
const marker = 'SYNTHETIC_DO_NOT_ECHO_42';
let calls = 0, refused = 0;

async function session(dir, run) {
  const env = process.platform === 'win32' ? { SystemRoot: process.env.SystemRoot } : {};
  const child = spawn(process.execPath,
    ['--permission', '--allow-fs-read=' + root, join(dir, 'mcp-server.mjs')],
    { cwd: root, env, windowsHide: true, stdio: ['pipe', 'pipe', 'pipe'] });
  const lines = createInterface({ input: child.stdout });
  const reader = lines[Symbol.asyncIterator]();
  let id = 0, err = '';
  child.stderr.on('data', b => { err += b.toString().slice(0, 200); });
  const closed = once(child, 'close');
  const timer = setTimeout(() => child.kill(), 45_000);
  function send(message) {
    child.stdin.write(JSON.stringify({ jsonrpc: '2.0', ...message }) + '\n');
  }
  async function request(method, params) {
    send({ id: ++id, method, params });
    const line = await reader.next();
    assert.equal(line.done, false, 'No MCP response for ' + method);
    assert(!line.value.includes(marker), 'Request text leaked');
    const reply = JSON.parse(line.value);
    assert.equal(reply.id, id);
    assert.equal(reply.jsonrpc, '2.0');
    return reply;
  }
  async function call(name, args, shouldRefuse = false) {
    const { result, error } = await request('tools/call', { name, arguments: args });
    calls++;
    if (shouldRefuse) {
      assert(error || result?.isError, 'Unexpected acceptance: ' + name);
      assert(!result?.structuredContent);
      assert(!JSON.stringify(result ?? error).includes('subtotalCents'));
      refused++;
      return;
    }
    assert(!error && !result.isError, 'Unexpected refusal: ' + name);
    assert.equal(result.content[0].type, 'text');
    assert.deepEqual(JSON.parse(result.content[0].text), result.structuredContent);
    return result.structuredContent;
  }
  try {
    const init = await request('initialize', {
      protocolVersion: '2025-11-25', capabilities: {},
      clientInfo: { name: 'exit-evidence-offline-test', version: '1.0.0' }
    });
    assert.equal(init.result.protocolVersion, '2025-11-25');
    assert.equal(init.result.serverInfo.name, 'exit-evidence');
    send({ method: 'notifications/initialized' });
    const { tools } = (await request('tools/list', {})).result;
    assert.deepEqual(tools.map(t => t.name).sort(),
      ['exit_audit_batch', 'exit_compare_policy', 'exit_find_rule', 'exit_verify_rule']);
    for (const tool of tools) {
      assert.equal(tool.annotations.readOnlyHint, true);
      assert.equal(tool.annotations.openWorldHint, false);
      assert.equal(tool.inputSchema.additionalProperties, false);
    }
    const example = tools.find(t => t.name === 'exit_audit_batch').inputSchema.properties.input.description;
    assert.deepEqual(example.split('\n').slice(-2), csv.split(/\r?\n/).slice(0, 2));
    await run(call);
  } finally {
    child.stdin.end();
    const [exit] = await closed;
    clearTimeout(timer);
    assert.equal(err.length, 0, 'Expected silent stderr');
    assert.equal(exit, 0, 'Server failed or timed out');
  }
}

const check = 'exit_verify_rule', find = 'exit_find_rule', batch = 'exit_audit_batch';
const json = rows => ({ format: 'json', input: JSON.stringify(rows) });
const screen = i => ({ lot: 'SCREEN-' + i, mode: 'claim', note: marker });
const offPage = [...Array.from({ length: 25 }, (_, i) => screen(i)), lots[3]];
if (process.argv[2] === '--demo') {
  await session(root, async call => {
    const question = '賣出手續費沒有填，可以算零嗎？';
    const { status, rule } = await call(find, { question });
    assert.equal(rule, 'fees');
    const { citations } = await call(check, { rule });
    const { total, counted, subtotalCents, rows, scope } = await call(batch, { format:'csv', input:csv });
    const {delayMs,v1,v2} = await call('exit_compare_policy', {});
    console.log(JSON.stringify({
      comparison: {delayMs, v1:v1.paperCents, v2:v2.paperCents},
      question, status, rule, receiptId: citations[0].receiptId,
      card: citations[0].card, total, counted, subtotalCents,
      missingFeeRow: rows.find(row => row.rule === rule), scope
    }, null, 2));
  });
} else {
  await checkServer();
}

async function checkServer() {
  await session(root, async call => {
    assert.equal(reference.length, 10);
    const policies = await call('exit_compare_policy', {});
    assert.deepEqual([policies.delayMs, policies.v1.paperCents, policies.v2.paperCents], [1500, 750, null]);
    assert.notEqual(policies.v1.receiptId, policies.v2.receiptId);
    assert.deepEqual([policies.v1.rule, policies.v2.rule], ['paper','sequence']);
    await call('exit_compare_policy', { fallbackWindowMs: 9999 }, true);
    for (const entry of reference) {
      const { citations, status } = await call(check, { rule: entry.rule });
      assert.equal(status, 'verified');
      assert.equal(citations.length, 1);
      if(entry.rule==='sequence'){
        assert.equal(citations[0].version,'v1');
        assert.equal(citations[0].fallbackWindowMs,2000);
        continue;
      }
      const { card, source, ...proof } = citations[0];
      assert.equal(source, 'corpus/' + entry.rule + '.md');
      assert.equal(card, read(source).replace(/\r\n/g, '\n').trim());
      assert.deepEqual(proof, entry);
    }
    for (const question of ['賣出手續費沒有填，可以算零嗎？', 'The sale fee is missing. Can I assume zero?']) {
      const hit = await call(find, { question });
      assert.equal(hit.status, 'match');
      assert.equal(hit.rule, 'fees');
      assert.equal(hit.citations[0].query, 'unknown fees');
      assert(!('subtotalCents' in hit));
    }
    for (const [question, status] of [
      ['同一張賣單重複了，還缺手續費，能計入嗎？', 'clarify'],
      ['Why do autumn leaves change colour?', 'abstain']
    ]) {
      const r = await call(find, { question });
      assert.equal(r.status, status);
      assert.equal(r.rule, null);
      assert.deepEqual(r.citations, []);
    }
    const sample=read('samples/policy-batch.json');
    const changed=await call('exit_compare_policy',{input:sample});
    assert.deepEqual(changed.changes.map(r=>r.index),[1,3]);
    assert.deepEqual([changed.v1.subtotalCents,changed.v2.subtotalCents],[750,0]);
    assert(!JSON.stringify(changed).includes('F01'));
    const v2Question='For policy v2, is a fallback request 1500 ms after rejection on time?';
    for(const version of ['v2','v1','v2']){
      const lookup=await call(check,{rule:'sequence',version});
      const audited=await call(batch,{format:'json',input:sample,version});
      const q=await call(find,{question:v2Question.replace('v2',version)});
      const id=policies[version].receiptId;
      assert.equal(lookup.citations[0].receiptId,id);
      assert.equal(audited.policy.receiptId,id);
      assert.equal(changed.policies[version].receiptId,id);
      assert.equal(q.citations[0].receiptId,id);
      assert.equal(q.timing.checks[0].withinWindow,version==='v1');
      assert.equal(audited.subtotalCents,version==='v1'?750:0);
      assert(!('subtotalCents' in q));
    }
    for (const question of [v2Question.replace('v2','v3'),'第三版 主路徑失敗後等1500毫秒再送備援請求可以嗎？']) {
      const r=await call(find,{question});
      assert.equal(r.status,'clarify'); assert.deepEqual(r.citations,[]);
    }
    assert.equal((await call(find,{question:v2Question,version:'v1'})).status,'clarify');
    await call(batch,{format:'json',input:sample,version:'v3'},true);
    await call('exit_compare_policy',{input:'not a json array'},true);
    await call('exit_compare_policy',{input:sample,offset:2},true);
    const base = await call(batch, { format: 'csv', input: csv });
    lots[0].note = marker;
    assert.deepEqual(await call(batch, json(lots)), base);
    assert.deepEqual([base.total, base.counted, base.excluded, base.subtotalCents], [8, 3, 5, -150]);
    assert.deepEqual(base.citations.map(p => p.rule), ['duplicate', 'fees', 'match', 'paper', 'quote']);
    assert(!('lot' in base.rows[0]));
    assert.equal((await call(batch, json([lots[2]]))).subtotalCents, 0);
    assert.equal((await call(batch, json([lots[3]]))).subtotalCents, null);
    const page1 = await call(batch, json(offPage));
    assert.equal(page1.rows.length, 25);
    assert.equal(page1.nextOffset, 25);
    assert.deepEqual(page1.citations.map(p => p.rule), ['fees', 'screen']);
    const page2 = await call(batch, { ...json(offPage), offset: page1.nextOffset });
    assert.deepEqual(page2.rows, [{ index: 26, rule: 'fees', paperCents: null }]);
    assert.equal(page2.nextOffset, null);
    const duplicate = [lots[0], ...offPage.slice(0, 24), lots[0]];
    const first = await call(batch, json(duplicate));
    const last = await call(batch, { ...json(duplicate), offset: 25 });
    for (const page of [first, last]) {
      assert.equal(page.rows[0].rule, 'duplicate');
      assert.equal(page.subtotalCents, null);
    }
    await call(check, { rule: '../fees' }, true);
    await call(check, { rule: 'fees', path: marker }, true);
    await call(find, { question: ' ' }, true);
    await call(find, { question: 'x'.repeat(601) }, true);
    await call(batch, { format: 'json', input: marker }, true);
    await call(batch, { format: 'csv', input: '測'.repeat(90_000) }, true);
    await call(batch, { ...json(lots), offset: 8 }, true);
  });

  // Copy public modules into a disposable fixture. Both substituted files are
  // genuine, mutually consistent and valid for the same image, but for PAPER.
  const scratch = join(root, '.scratch');
  mkdirSync(scratch, { recursive: true });
  const copy = mkdtempSync(join(scratch, 'mcp-crossed-'));
  for (const name of ['mcp-server.mjs', 'policy-core.mjs', 'cases.mjs', 'catalog.mjs', 'router.mjs','policy-context.mjs','policy-batch.mjs', 'batch.mjs', 'rules.mjs', 'bind.mjs']) {
    copyFileSync(join(root, name), join(copy, name));
  }
  for (const dir of ['corpus', 'evidence']) {
    mkdirSync(join(copy, dir));
    for (const name of readdirSync(join(root, dir))) {
      const from = name.replace(/^fees\.(receipt|cite)\.json$/, 'paper.$1.json');
      copyFileSync(join(root, dir, from), join(copy, dir, name));
    }
  }
  await session(copy, async call => {
    await call('exit_compare_policy', {}, true); // no pinned policy, no totals
    await call('exit_compare_policy', {input:read('samples/policy-batch.json')}, true);
    await call(check,{rule:'sequence',version:'v2'},true);
    await call(find,{question:'fallback deadline'},true);
    assert.equal((await call(check, { rule: 'paper' })).status, 'verified');
    await call(check, { rule: 'fees' }, true);
    await call(find, { question: 'The sale fee is missing. Can I assume zero?' }, true);
    await call(batch, json([lots[2]]), true);
    cpSync(join(root,'policy'),join(copy,'policy'),{recursive:true});
    assert.equal((await call(batch,json([lots[2]]))).subtotalCents,0);
    assert.equal((await call(check,{rule:'sequence',version:'v2'})).status,'verified');
    await call(batch, json(lots), true);
    await call(batch, json(offPage), true);
  });
  console.log('PASS. 2 stdio sessions, ' + calls + ' tool calls, ' + refused +
    ' expected refusals including 4 crossed-evidence checks.');
}
