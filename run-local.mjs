// Run real, pinned packages in disposable, path-restricted directories.
import {mkdirSync,existsSync,readFileSync,writeFileSync,mkdtempSync,readdirSync,copyFileSync,lstatSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {spawn,spawnSync} from 'node:child_process';
import {createInterface} from 'node:readline';
import {dirname,resolve,join,basename} from 'node:path';
import {fileURLToPath} from 'node:url';
import assert from 'node:assert/strict';
import {catalog} from './catalog.mjs';

const root=dirname(fileURLToPath(import.meta.url));
const base=join(root,'.scratch');
const src=join(root,'corpus');
const deps=[join(root,'node_modules'),resolve(root,'../node_modules')].find(d=>existsSync(join(d,'@knolo','cli','package.json')));
const json=p=>JSON.parse(readFileSync(p,'utf8'));
const emit=(p,x)=>writeFileSync(p,JSON.stringify(x,null,2)+'\n',{flag:'wx'});
const sha=b=>createHash('sha256').update(b).digest('hex');
const bin=(pkg,name)=>join(deps,'@knolo',pkg,'bin',name+'.mjs');
if(!deps) throw Error('See README for pinned packages');
for (const [name,version] of Object.entries({box:'0.1.2',core:'6.2.4',cli:'6.2.11',tools:'0.2.2',mcp:'0.2.4',exchange:'0.1.1'}))
  assert.equal(json(join(deps,'@knolo',name,'package.json')).version,version,name);
mkdirSync(base,{recursive:true});
const run=mkdtempSync(join(base,'proof-'));
const cfg=join(run,'box.json'), out=join(run,'image'), rec=join(run,'evidence');
const anon=join(run,'offline'), docs=join(run,'corpus');
for(const d of [anon,docs,rec])mkdirSync(d);
const names=Object.keys(catalog).map(k=>k+'.md').sort();
assert.deepEqual(readdirSync(src).sort(),names);
for(const name of names){
  const p=join(src,name);
  assert(lstatSync(p).isFile());
  copyFileSync(p,join(docs,name));
}
const env={HOME:anon,USERPROFILE:anon,TMP:anon,TEMP:anon,TMPDIR:anon,LANG:'C.UTF-8',NO_COLOR:'1'};
if(process.platform==='win32')env.SystemRoot=process.env.SystemRoot;
const opts={cwd:run,env,windowsHide:true};
const flags=['--permission','--allow-fs-read='+deps,'--allow-fs-read='+run,'--allow-fs-write='+run];
const cli=bin('cli','knolo'),box=bin('box','knolo-box'),mcp=bin('mcp','knolo-mcp');
function command(args,negative=false){
  const r=spawnSync(process.execPath,[...flags,...args],{...opts,encoding:'utf8',timeout:25000});
  if(r.error)throw r.error;
  if(negative){
    assert.notEqual(r.status,null);
    assert.notEqual(r.status,0);
    assert.equal(r.stdout.trim(),'');
    return r.stderr.trim();
  }
  if(r.status!==0)throw Error((r.stderr||r.stdout).slice(0,900));
  return r.stdout;
}
function server(config) {
  const cp=spawn(process.execPath,[...flags,mcp,'--config',config],{...opts,stdio:['pipe','pipe','pipe']});
  const rl=createInterface({input:cp.stdout});
  let id=0,errors='',pending;
  cp.stderr.on('data',d=>errors+=d.toString().slice(0,1500));
  cp.on('close',()=>pending?.reject(Error('MCP closed. '+errors.slice(0,900))));
  cp.on('error',e=>pending?.reject(e));
  rl.on('line',line=>{
    const msg=JSON.parse(line);
    if(!pending||msg.id!==pending.id)return;
    if(msg.error) pending.reject(Error(JSON.stringify(msg.error)));
    else pending.resolve(msg.result);
  });
  async function request(method,params) {
    const line=JSON.stringify({jsonrpc:'2.0',id:++id,method,params})+'\n';
    let timer;
    try{return await new Promise((resolve,reject)=>{
      pending={resolve,reject,id};
      timer=setTimeout(()=>reject(Error('Timed out: '+method+' '+errors.slice(0,500))),15000);
      cp.stdin.write(line);
    })} finally {clearTimeout(timer);pending=null}
  }
  return {request,ready(){cp.stdin.write(JSON.stringify({jsonrpc:'2.0',method:'notifications/initialized'})+'\n')},
    close(){cp.stdin.end();rl.close();cp.kill()}};
}
async function main(){
  emit(cfg,{output:out,grokHome:anon,agentId:'evidence',agents:['evidence'],sessionId:'teaching-demo',autoRebuild:false,
    scopes:{files:{roots:[docs]},skills:{roots:[]},transcripts:{roots:[]},memory:{roots:[]}}});
  const status=JSON.parse(command([box,'build','--config',cfg]));
  const pins=json(join(out,'pins.json'));
  assert.deepEqual(pins.skipped,[]);
  assert.deepEqual(Object.keys(pins.scopes),['files']);
  const {sha256,stateRoot}=pins.scopes.files;
  assert.equal(sha(readFileSync(join(out,'files.v5'))),sha256);
  const exported=join(run,'exported');
  mkdirSync(exported);
  command([box,'export','--config',cfg,'--scope','files','--out',exported,'--license','Apache-2.0']);
  const pack=join(rec,'files.v5'),policy=join(rec,'policy.json');
  copyFileSync(join(exported,'files.v5'),pack);
  copyFileSync(join(out,'policy.json'),policy);
  assert.equal(sha(readFileSync(pack)),sha256);
  emit(join(rec,'pin.json'),{sha256,stateRoot});
  const config=join(run,'reader.json');
  emit(config,{agentId:'reviewer',auditDir:join(run,'audit'),mounts:[
    {id:'files',path:pack,sha256,stateRoot,policyPath:policy,agents:['reviewer'],principal:'box:reader'}]});
  console.log('Built and exported one files image.',sha256,stateRoot);
  const c=server(config);
  try{
    const hello=await c.request('initialize',{protocolVersion:'2025-11-25',capabilities:{},clientInfo:{name:'exit-evidence',version:'1.0.0'}});
    assert.equal(hello.protocolVersion,'2025-11-25');
    c.ready();
    const available=await c.request('tools/list',{});
    assert(available.tools.some(t=>t.name==='knolo_search'));
    const search=async query=>{
      const a=await c.request('tools/call',{name:'knolo_search',arguments:{query,imageIds:['files'],limit:3}});
      if(a.isError)throw Error(JSON.stringify(a.content).slice(0,500));
      return a.structuredContent;
    };
    const {checkEvidence}=await import('./bind.mjs');
    const verified=[],lookups=[];
    for(const [key,d] of Object.entries(catalog)){
      const a=await search(d.q);
      assert.equal(a.hits.length,1,key+' must resolve to one card');
      const [hit]=a.hits;
      assert.equal(hit.match,'all',key);
      assert.equal(hit.stateRoot,stateRoot);
      assert.equal(hit.receiptId,a.receipts[0].receiptId);
      assert.ok(hit.excerpt.startsWith('source: corpus/'+key+'.md\n'),key);
      const file=join(rec,key+'.receipt.json');
      command([cli,'receipt','export',hit.receiptId,'--config',config,'--redact','--out',file]);
      const v=command([cli,'receipt','verify',file,'--pack',pack]);
      assert.equal(JSON.parse(v).ok,true);
      writeFileSync(join(rec,key+'.verify.json'),v,{flag:'wx'});
      const citation=command([cli,'receipt','cite',file,'--pack',pack]);
      writeFileSync(join(rec,key+'.cite.json'),citation,{flag:'wx'});
      verified.push(checkEvidence(rec,key));
      const zh=await search(d.zh);
      assert.equal(zh.hits[0]?.objectId,hit.objectId,key+' Chinese title must rank its own card first');
      lookups.push({rule:key,term:d.zh,firstCorrect:zh.hits[0]?.objectId===hit.objectId,hits:zh.hits.length});
    }
    const absent=await search('nonexistentfennelcase');
    assert.equal(absent.hits.length,0);
    assert.equal(absent.receipts.length,1);
    assert.throws(()=>checkEvidence(rec,'sequence','paper'),/Crossed citation/);
    const edited=json(join(rec,'sequence.receipt.json'));
    edited.receipt.queryResult.plan.textQuery.terms[0].text='different';
    const tampered=join(run,'tampered.json');
    emit(tampered,edited);
    for(const action of ['verify','cite']){
      const err=command([cli,'receipt',action,tampered,'--pack',pack],true);
      assert.match(err,/replay|mismatch|invalid|match|plan|query|bundle/i);
    }
    emit(join(rec,'index.json'),{
      version:'exit-evidence-1',protocol:hello.protocolVersion,
      scope:'synthetic paper lots',verified,additionalTitleQueries:lookups,
      controls:{emptySearchIssuedReceipt:true,crossedCitationRefused:true,changedPlanRefused:true}
    });
    console.log(verified.length,'English lookup keys verified, titles first:',lookups.filter(t=>t.firstCorrect).length,'/ 10');
    console.log('Negative cases: empty search still got a receipt. Wrong card and edited plan refused.');
    const {verifyRun}=await import('./verify.mjs');
    verifyRun(rec);
    const {testQuestions}=await import('./questions.mjs');
    const {compareHoldout}=await import('./search-test.mjs');
    const questionDir=join(run,'questions');
    mkdirSync(questionDir);
    const report=await testQuestions({
      search, verified, bytes:readFileSync(pack),
      async compare(options) {
        const result=await compareHoldout(options);
        emit(join(questionDir,'comparison.json'),result);
        if(process.argv.includes('--write-comparison')) emit(join(root,'benchmarks','comparison.json'),result);
        assert.deepEqual(result,json(join(root,'benchmarks','comparison.json')));
        console.log('Replayed held-out comparison',result.receipts,'distinct lookups',result.scores);
        // Only the ten fixed keys reach Knolo. Never send a user's question
        // or expected answer. Check every routed question, including misses.
        const {routeQuestion} = await import('./router.mjs');
        const cards = new Map();
        let recommendations = 0;
        for (const name of ['blind-results','replication-results','round3-results']) {
          const rows = json(join(root,'benchmarks',name+'.json')).rows;
          assert.equal(rows.length,200);
          for (const row of rows) {
            const {query,rule,status} = routeQuestion(row.question);
            if (name==='round3-results') {
              assert.deepEqual([rule,status],[row.rule,row.status],row.id);
            }
            if (!rule) {
              assert.equal(query,null);
              continue;
            }
            if (!cards.has(query)) cards.set(query,options.onlyFullHit(await options.lookup(query)));
            assert.equal(cards.get(query),rule,row.id+' did not resolve to its authorized card');
            recommendations++;
          }
        }
        assert.equal(cards.size,10);
        console.log('600 synthetic prompts,',recommendations,'suggestions bound to',cards.size,'verified search keys.');
      },
      exportReceipt(id){
        const file=join(questionDir,id+'.json');
        command([cli,'receipt','export',id,'--config',config,'--redact','--out',file]);
        return json(file);
      }
    });
    emit(join(questionDir,'results.json'),report);
    console.log('Question replays',report.replayed,report.summary);
    console.log('Run',basename(run));
  } finally{c.close()}
}
await main();
