// Rebuild from two fixed teaching cards per version. Only temporary directories
// contain configs, caller data, audit logs or local source paths.
import assert from 'node:assert/strict';
import {spawn, spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {mkdirSync, mkdtempSync, readFileSync, writeFileSync, copyFileSync, lstatSync} from 'node:fs';
import {basename, dirname, join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {createHash} from 'node:crypto';
import {canonicalQuery, checkPolicyEvidence, policySnapshot} from './policy-core.mjs';
import {audit} from './rules.mjs';

const root = dirname(fileURLToPath(import.meta.url));
const deps = join(root,'node_modules');
const json = file => JSON.parse(readFileSync(file,'utf8'));
const emit = (file,x) => writeFileSync(file,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
const bin = (pkg,name) => join(deps,'@knolo',pkg,'bin',name+'.mjs');
const cli = bin('cli','knolo'), box = bin('box','knolo-box'), mcp = bin('mcp','knolo-mcp');
for (const [name,version] of Object.entries({box:'0.1.2',core:'6.2.4',cli:'6.2.11',tools:'0.2.2',mcp:'0.2.4',exchange:'0.1.1'}))
  assert.equal(json(join(deps,'@knolo',name,'package.json')).version,version,name);

const base = join(root,'.scratch');
mkdirSync(base,{recursive:true});
const run = mkdtempSync(join(base,'policy-'));
const home = join(run,'home');
mkdirSync(home);
const env = {HOME:home,USERPROFILE:home,TMP:home,TEMP:home,TMPDIR:home,LANG:'C.UTF-8',NO_COLOR:'1'};
if (process.platform === 'win32') env.SystemRoot = process.env.SystemRoot;
const options = {cwd:run,env,windowsHide:true,timeout:25_000};
const flags = ['--permission','--allow-fs-read='+deps,'--allow-fs-read='+run,'--allow-fs-write='+run];
function command(...args) {
  const p = spawnSync(process.execPath,[...flags,...args],{...options,encoding:'utf8'});
  if (p.error) throw p.error;
  if (p.status !== 0) throw Error((p.stderr || p.stdout).slice(0,1000));
  return p.stdout;
}

// Real Knolo MCP over stdio. Only one request outstanding at a time.
async function queries(config, stateRoot) {
  const child = spawn(process.execPath,[...flags,mcp,'--config',config],options);
  const input = createInterface({input:child.stdout});
  const lines = input[Symbol.asyncIterator]();
  let id = 0, errors = '';
  child.stderr.on('data', bytes => {errors = (errors + bytes).slice(-800)});
  function send(method,params,number) {
    child.stdin.write(JSON.stringify({jsonrpc:'2.0',id:number,method,params})+'\n');
  }
  async function request(method,params) {
    send(method,params,++id);
    for (;;) {
      const {value,done} = await lines.next();
      if (done) throw Error('Knolo MCP closed: '+errors);
      const msg = JSON.parse(value);
      if (msg.id !== id) continue;
      assert(!msg.error && !msg.result.isError,method);
      return msg.result;
    }
  }
  try {
    const protocolVersion = '2025-11-25';
    const hello = await request('initialize',{protocolVersion,capabilities:{},clientInfo:{name:'policy-demo',version:'1.0.0'}});
    assert.equal(hello.protocolVersion,protocolVersion);
    send('notifications/initialized',{});
    const result = {};
    for (const [key,query] of Object.entries({window:canonicalQuery,fills:'execution evidence'})) {
      const reply = await request('tools/call',{name:'knolo_search',arguments:{query,imageIds:['files'],limit:3}});
      const {hits,receipts} = reply.structuredContent;
      assert.equal(hits.length,1);
      assert.equal(hits[0].match,'all');
      assert.equal(hits[0].stateRoot,stateRoot);
      assert.equal(hits[0].receiptId,receipts[0].receiptId);
      assert(hits[0].excerpt.startsWith('source: cards/'+key+'.md\n'));
      result[key] = hits[0];
    }
    return result;
  } finally {child.stdin.end(); input.close(); child.kill()}
}

const snapshot = policySnapshot();
for (const version of ['v1','v2']) {
  const dir = join(run,version), cards = join(dir,'cards'), output = join(dir,'image');
  const cfg = join(dir,'box.json'), config = join(dir,'reader.json'), out = join(dir,'exported');
  const saved = join(root,'policy',version), rec = join(dir,'evidence');
  for (const path of [dir,cards,out,rec]) mkdirSync(path);
  for (const file of [join(saved,'window.md'),join(root,'policy','fills.md')]) {
    assert(lstatSync(file).isFile());
    writeFileSync(join(cards,basename(file)),readFileSync(file,'utf8').replace(/\r\n/g,'\n'),{flag:'wx'});
  }
  emit(cfg,{output,grokHome:home,agentId:'evidence',agents:['evidence'],sessionId:'policy-demo',autoRebuild:false,
    scopes:{files:{roots:[cards]},skills:{roots:[]},transcripts:{roots:[]},memory:{roots:[]}}});
  command(box,'build','--config',cfg);
  const pins = json(join(output,'pins.json'));
  assert.deepEqual(pins.skipped,[]);
  assert.deepEqual(Object.keys(pins.scopes),['files']);
  const {sha256,stateRoot} = pins.scopes.files;
  command(box,'export','--config',cfg,'--scope','files','--out',out,'--license','Apache-2.0');
  const pack = join(rec,'files.v5'), policyPath = join(rec,'policy.json');
  copyFileSync(join(out,'files.v5'),pack);
  copyFileSync(join(output,'policy.json'),policyPath);
  copyFileSync(join(cards,'window.md'),join(rec,'window.md'));
  assert.equal(createHash('sha256').update(readFileSync(pack)).digest('hex'),sha256);
  emit(join(rec,'pin.json'),{sha256,stateRoot});
  emit(config,{agentId:'reviewer',auditDir:join(dir,'audit'),mounts:[
    {id:'files',path:pack,sha256,stateRoot,policyPath,agents:['reviewer'],principal:'box:reader'}]});
  const hits = await queries(config,stateRoot);
  for (const [key,hit] of Object.entries(hits)) {
    const file = join(rec,key+'.receipt.json');
    command(cli,'receipt','export',hit.receiptId,'--config',config,'--redact','--out',file);
    for (const action of ['verify','cite']) {
      const result = command(cli,'receipt',action,file,'--pack',pack);
      if (action === 'verify') assert.equal(JSON.parse(result).ok,true);
      writeFileSync(join(rec,key+'.'+action+'.json'),result,{flag:'wx'});
    }
  }
  const result = checkPolicyEvidence(version,rec);
  assert.equal(result.receiptId,hits.window.receiptId);
  assert.equal(result.objectId,hits.window.objectId);
  for (const key of ['version','fallbackWindowMs','clause','query','sha256','stateRoot','objectId'])
    assert.equal(result[key],snapshot[version][key],key);
  assert.throws(() => checkPolicyEvidence(version,rec,'fills'),/Wrong policy query/);
  const row = audit([snapshot.lot],result).rows[0];
  assert.equal(row.paperCents,version === 'v1' ? 750 : null);
  console.log(version,sha256,stateRoot,hits.window.receiptId,row);
}
console.log('PASS. Both images reproduced. Two authentic receipts for the wrong rule refused.',basename(run));
