// Only the two release pins select images. Neither pin contains a timing value.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
import {fileURLToPath} from 'node:url';
import {mountKnowledgeImageV5, verifyKnowledgeImageV5, verifyKnoloReceiptBundleV1} from '@knolo/core';
import {variants} from './cases.mjs';

const directory = fileURLToPath(new URL('./policy/',import.meta.url));
const digest = bytes => createHash('sha256').update(bytes).digest('hex');
const releases = {
  v1: {
    sha256:'647606542096695c21f00494876455ca0497300bd815b80b31a72394322d73e3',
    stateRoot:'sha256-b027a98b9f946649c9e5e904bfa26e29f2c355a3ac2844e5fbc7db9fee764452',
    savedBundle:'sha256-88434660c884a4b6608ddd2fd35fd927188590d051b6fbd95a3302f8be6915cf'
  },
  v2: {
    sha256:'e21e964015190953f6304b95b21f61a32807b177ecb8deee22175a85388848c6',
    stateRoot:'sha256-0ce92d6c1ffe77b0b1902d7ff3db98b96c056d3700aa9da943ac5d7c1012a871',
    savedBundle:'sha256-b27ee8bf46638d57b9119bc673e6cd64b746cd2846ea64297729d887a95306e0'
  }
};
export const canonicalQuery = 'fallback deadline';
function release(version) {
  assert(typeof version === 'string' && Object.hasOwn(releases,version),'Unknown policy version');
  return releases[version];
}

// One fenced, canonical JSON record. Round-trip equality also rejects duplicate
// keys, exponent forms, extra properties and ambiguous ordering.
export function parseClause(markdown, version) {
  release(version);
  const parts = markdown.split('```');
  assert(parts.length === 3 && parts[0].endsWith('\n') && parts[2] === '','Expected one final policy clause');
  const [language,clause,end,...extra] = parts[1].split('\n');
  assert(language === 'json' && end === '' && extra.length === 0,'Malformed policy clause');
  const {version:actual, fallbackWindowMs} = JSON.parse(clause);
  assert.equal(actual,version,'Wrong policy version');
  assert(Number.isSafeInteger(fallbackWindowMs) && fallbackWindowMs > 0 && fallbackWindowMs <= 60_000,'Invalid deadline');
  assert.equal(clause,JSON.stringify({version,fallbackWindowMs}),'Noncanonical policy clause');
  return {version,fallbackWindowMs,clause};
}

// Also used for newly issued receipts in the isolated replay. No network or
// corpus discovery. The public version selector below accepts no paths.
export function checkPolicyEvidence(version, dir, key='window') {
  const {sha256,stateRoot} = release(version);
  assert(key === 'window' || key === 'fills','Unknown receipt key');
  const file = name => readFileSync(join(dir,name));
  const json = name => JSON.parse(file(name));
  const bytes = file('files.v5');
  assert.deepEqual(json('pin.json'),{sha256,stateRoot},'Wrong policy pin');
  assert.equal(digest(bytes),sha256,'Wrong policy image');
  verifyKnowledgeImageV5(bytes);
  const image = mountKnowledgeImageV5(bytes);
  assert.equal(image.stateRoot,stateRoot);
  const raw = file(key+'.receipt.json');
  const bundle = JSON.parse(raw);
  const report = verifyKnoloReceiptBundleV1(bundle,bytes);
  assert.deepEqual(report,json(key+'.verify.json'));
  const {receiptId} = report;
  assert(report.ok === true && report.integrity === 'record-and-replay' && report.decision === 'allow');
  assert(report.principal === 'box:reader' && report.redactedCaller === true);
  assert(report.byteSha256 === sha256 && report.stateRoot === stateRoot);
  const bundleSha256 = 'sha256-'+digest(raw);
  assert.deepEqual(json(key+'.cite.json'),{version:'knolo-verified-answer-v1',bundleSha256,pack:{byteSha256:sha256,stateRoot}});
  assert.deepEqual(bundle.policy,json('policy.json'));
  assert.deepEqual(bundle.policy,{version:1,default:'deny',rules:['query','read'].map(action =>
    ({effect:'allow',action,principal:'box:reader',kind:'chunk'}))});
  const r = bundle.receipt;
  assert(!('caller' in r) && !('recordDigest' in r));
  assert(r.imageId === 'files' && r.receiptId === receiptId);
  assert.equal(r.query,canonicalQuery,'Wrong policy query');
  assert.deepEqual(r.queryResult.plan,{version:1,source:'knowledge-image-v5',kind:'chunk',filters:[],search:null,limit:3,
    textQuery:{mode:'all',terms:canonicalQuery.split(' ').map(text => ({text,phrase:false})),rank:'relevance'}});
  assert(r.match === 'all' && r.hitCount === 1 && r.returned.length === 1);
  const {objectId,start,end} = r.returned[0];
  const hit = [{objectId,kind:'chunk'}];
  assert.deepEqual(r.queryResult.hits,hit);
  assert.deepEqual(r.authorization.allowedHits,hit);
  assert.deepEqual(r.authorization.deniedHits,[]);
  const object = image.objects.find(item => item.id === objectId);
  assert(object && start === 0 && end === object.bytes.length,'Incomplete policy object');
  const text = new TextDecoder('utf8',{fatal:true}).decode(object.bytes.subarray(start,end));
  const header = /^source: cards\/window\.md\nlocator: lines 1-\d+\n\n/.exec(text);
  assert(header,'Unexpected policy source');
  const markdown = text.slice(header[0].length);
  assert.equal(markdown+'\n',file('window.md').toString('utf8').replace(/\r\n/g,'\n'),'Policy source mismatch');
  // The value is parsed from the verified returned bytes, never the local file.
  return Object.freeze({...parseClause(markdown,version),query:r.query,sha256,stateRoot,receiptId,objectId,bundleSha256});
}

export function verifyPolicy(version) {
  const {savedBundle} = release(version);
  const result = checkPolicyEvidence(version,join(directory,version));
  assert.equal(result.bundleSha256,savedBundle,'Wrong saved policy bundle');
  return result;
}

export function policySnapshot() {
  const lot = variants(2)[0];
  lot.exit.requested = 7600;
  lot.exit.at = 7700;
  lot.fill.at = 7800;
  return {v1:verifyPolicy('v1'), v2:verifyPolicy('v2'), lot};
}
