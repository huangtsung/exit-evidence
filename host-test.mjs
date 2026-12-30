// SPDX-License-Identifier: Apache-2.0
// Optional integration check with a real Codex binary. No turn/start or prompt.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {once} from 'node:events';
import {mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {basename, dirname, isAbsolute, join} from 'node:path';
import {createInterface} from 'node:readline';
import {fileURLToPath} from 'node:url';

const root = dirname(fileURLToPath(import.meta.url));
const read = file => readFileSync(join(root,file),'utf8');
const server = 'exit_evidence';
let stage = 'locating Codex (set CODEX_BIN to an absolute executable path)';

async function test(run) {
  const codex = process.env.CODEX_BIN;
  assert(codex && isAbsolute(codex));
  const [home,config,cwd,temp,versionHome] = ['profile','config','workspace','temp','version'].map(name => {
    const dir = join(run,name);
    mkdirSync(dir);
    return dir;
  });
  // Allowlist instead of inheriting tokens, personal home or host configuration.
  const env = {
    HOME:home, USERPROFILE:home, LOCALAPPDATA:home, APPDATA:home, XDG_CONFIG_HOME:home,
    CODEX_HOME:config, TMP:temp, TEMP:temp, TMPDIR:temp,
    HTTP_PROXY:'http://127.0.0.1:1', HTTPS_PROXY:'http://127.0.0.1:1'
  };
  if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
  const version = spawnSync(codex,['--version'],{
    cwd,env:{...env,CODEX_HOME:versionHome},encoding:'utf8',timeout:10_000,windowsHide:true
  });
  assert.equal(version.status,0);
  const hostVersion = /^codex-cli ([0-9][\w.-]*)$/.exec(version.stdout.trim())?.[1];
  assert(hostVersion);
  stage = 'starting the local app-server';
  const flags = ['app-server','--stdio'];
  for (const feature of ['apps','api_key_model_discovery','plugins','hooks','computer_use',
    'browser_use','shell_snapshot','external_agent_memory_import']) flags.push('--disable',feature);
  const args = ['--permission','--allow-fs-read='+root,join(root,'mcp-server.mjs')];
  const mount = '{command='+JSON.stringify(process.execPath)+',args='+JSON.stringify(args)+',required=true}';
  for (const setting of ['analytics.enabled=false','check_for_update_on_startup=false','web_search="disabled"',
    'cli_auth_credentials_store="file"','mcp_oauth_credentials_store="file"','mcp_servers.'+server+'='+mount])
    flags.push('-c',setting);

  const host = spawn(codex,flags,{cwd,env,windowsHide:true,stdio:['pipe','pipe','ignore']});
  const closed = once(host,'close');
  const lines = createInterface({input:host.stdout});
  const reader = lines[Symbol.asyncIterator]();
  const timeout = setTimeout(() => host.kill(),45_000);
  let id = 0;
  function send(message) {
    host.stdin.write(JSON.stringify(message)+'\n');
  }
  async function request(method,params) {
    stage = method === 'mcpServer/tool/call' ? params.tool : method;
    send({id:++id,method,params});
    for (;;) {
      const {value,done} = await reader.next();
      assert(!done);
      const reply = JSON.parse(value);
      if (reply.method) {
        assert(reply.id == null,'Unexpected server request'); // Never approve server actions.
        continue;
      }
      assert.equal(reply.id,id);
      if (/os error 5\b/.test(reply.error?.message)) stage += ' (access denied starting a child process)';
      assert(!reply.error);
      return reply.result;
    }
  }

  let result;
  try {
    const hello = await request('initialize',{
      clientInfo:{name:'exit_evidence_test',version:'1.0.0'},capabilities:{experimentalApi:true}
    });
    assert.equal(realpathSync(hello.codexHome),realpathSync(config));
    send({method:'initialized'});
    const {thread} = await request('thread/start',{cwd,ephemeral:true,sandbox:'read-only',approvalPolicy:'on-request'});
    assert.equal(thread.ephemeral,true);
    const threadId = thread.id;
    const page = await request('mcpServerStatus/list',{threadId,serverName:server,detail:'toolsAndAuthOnly'});
    const item = page.data.find(entry => entry.name === server);
    assert.equal(item?.runtimeStatus,'connected');
    assert.equal(item.serverInfo.name,'exit-evidence');
    assert(!item.httpUrl && !item.toolsError);
    const called = [];
    async function call(tool,args) {
      stage = 'discovering '+tool;
      assert.equal(item.tools[tool]?.name,tool);
      const reply = await request('mcpServer/tool/call',{threadId,server,tool,arguments:args});
      assert(!reply.isError && reply.structuredContent);
      assert.deepEqual(JSON.parse(reply.content[0].text),reply.structuredContent);
      called.push(tool);
      return reply.structuredContent;
    }

    const hit = await call('exit_find_rule',{question:'The sale fee is missing. Can I assume zero?'});
    assert.equal(hit.status,'match');
    assert.equal(hit.rule,'fees');
    const verified = await call('exit_verify_rule',{rule:hit.rule});
    assert.equal(verified.status,'verified');
    const reference = JSON.parse(read('evidence/index.json')).verified.find(r => r.rule === 'fees');
    const {card,source,...proof} = verified.citations[0];
    assert.deepEqual(proof,reference);
    assert.equal(hit.citations[0].receiptId,proof.receiptId);
    assert.equal(source,'corpus/fees.md');
    assert.equal(card,read('corpus/fees.md').replace(/\r\n/g,'\n').trim());

    const audit = await call('exit_audit_batch',{format:'csv',input:read('samples/lots.csv')});
    assert.deepEqual([audit.total,audit.counted,audit.excluded,audit.subtotalCents],[8,3,5,-150]);
    assert.deepEqual(audit.rows.slice(2,4).map(row => row.paperCents),[0,null]);
    const {status,delayMs,v1,v2} = await call('exit_compare_policy',{});
    const own=read('samples/policy-batch.json');
    const timingHit=await call('exit_find_rule',{question:'第二版規則，主路徑失敗後等 1500 毫秒再送備援請求，可以嗎？'});
    const changed=await call('exit_compare_policy',{input:own});
    const selected=await call('exit_audit_batch',{input:own,format:'json',version:'v2'});
    assert.deepEqual([timingHit.timing.delayMs,timingHit.timing.checks[0].withinWindow],[1500,false]);
    assert.equal(timingHit.citations[0].receiptId,v2.receiptId);
    assert.deepEqual(changed.changes.map(c=>c.index),[1,3]);
    assert.equal(changed.policies.v2.receiptId,v2.receiptId);
    assert.equal(selected.policy.receiptId,v2.receiptId);
    assert.deepEqual([changed.v1.subtotalCents,changed.v2.subtotalCents,selected.subtotalCents],[750,0,0]);
    const expected = JSON.parse(read('policy/snapshot.json'));
    assert.equal(status,'verified');
    assert.equal(delayMs,1500);
    assert.deepEqual(v1,{...expected.v1,rule:'paper',paperCents:750});
    assert.deepEqual(v2,{...expected.v2,rule:'sequence',paperCents:null,delta:1500});
    result = {hostVersion,nodeVersion:process.version,serverVersion:item.serverInfo.version,called,
      rule:hit.rule,receiptId:proof.receiptId,counted:audit.counted,total:audit.total,subtotalCents:audit.subtotalCents,
      changedRows:changed.changes.map(c=>c.index),selectedSubtotal:selected.subtotalCents,delayMs,policyCents:{v1:v1.paperCents,v2:v2.paperCents}};
    const end = await request('thread/unsubscribe',{threadId});
    assert.equal(end.status,'unsubscribed');
    stage = 'closing app-server';
  } finally {
    host.stdin.end();
    lines.close();
    const [code] = await closed.finally(() => clearTimeout(timeout));
    assert.equal(code,0);
  }
  return result;
}

async function main() {
  const base = realpathSync(tmpdir());
  const run = mkdtempSync(join(base,'exit-evidence-host-'));
  try { return await test(run) }
  finally {
    // Remove only this invocation's new, direct child of the selected temp directory.
    const target = realpathSync(run);
    assert(target === run && dirname(target) === base && basename(target).startsWith('exit-evidence-host-'));
    rmSync(target,{recursive:true,maxRetries:5,retryDelay:150});
  }
}
try {
  const result = await main();
  console.log('PASS. Codex app-server connected over stdio.',JSON.stringify(result));
} catch {
  // Avoid disclosing local paths, host logs and thread IDs in shared test output.
  console.error('FAIL during '+stage+'. See HOST.md for setup and compatibility.');
  process.exitCode = 1;
}
