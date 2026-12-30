// SPDX-License-Identifier: Apache-2.0
// Offline MCP adapter for the public Exit Evidence teaching pack.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { McpServer } from '@modelcontextprotocol/server';
import { serveStdio, StdioServerTransport } from '@modelcontextprotocol/server/stdio';
import { mountKnowledgeImageV5 } from '@knolo/core';
import { z } from 'zod';
import { catalog } from './catalog.mjs';
import { checkEvidence, hash } from './bind.mjs';
import { routeQuestion } from './router.mjs';
import { timingContext } from './policy-context.mjs';
import { compareBatch } from './policy-batch.mjs';
import { policySnapshot, verifyPolicy } from './policy-core.mjs';
import { audit } from './rules.mjs';
import { auditBatch } from './batch.mjs';

const evidence = fileURLToPath(new URL('./evidence/', import.meta.url));
const imageSha256 = 'bd578400ff4c93f1fe25b453bd772e14df10b83db1dbe4ca46ab35bf9b0698bf';
const stateRoot = 'sha256-c395c52f18e211bbf36ee8507d92781ab68e521283aec31d7d77ecfa42638405';
const keys = Object.keys(catalog);
const maxBytes = 256 * 1024;
const pageSize = 25;
const annotations = {
  readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false
};
const scope = 'Synthetic paper lots only. Receipts verify saved rule lookups. They cannot prove a question was understood, a trade occurred or cash arrived.';

function response(data) {
  const value = { scope, ...data };
  return { content: [{ type: 'text', text: JSON.stringify(value) }], structuredContent: value };
}
function refuse(message) {
  return { isError: true, content: [{ type: 'text', text: message }] };
}

// Recheck every distinct rule on every call. Read card text from the pinned
// object itself. No user-provided path, user prompt or ledger enters the pin.
function bindRules(rules, includeText) {
  const bytes = readFileSync(join(evidence, 'files.v5'));
  if (hash(bytes) !== imageSha256) throw Error('Unexpected image');
  const image = mountKnowledgeImageV5(bytes);
  if (image.stateRoot !== stateRoot) throw Error('Unexpected state');
  const citations = [...new Set(rules)].sort().map(rule => {
    if (!keys.includes(rule)) throw Error('Unknown rule');
    const proof = checkEvidence(evidence, rule);
    const item = image.objects.find(obj => obj.id === proof.objectId);
    if (!item || proof.query !== catalog[rule].q) throw Error('Unexpected reference');
    const citation = { ...proof, source: 'corpus/' + rule + '.md' };
    if (includeText) {
      const body = Buffer.from(item.bytes).toString('utf8');
      citation.card = body.slice(body.indexOf('\n\n') + 2);
    }
    return citation;
  });
  return { imageSha256, stateRoot, citations };
}

// Prefer the version-specific object for a timing decision. The historical
// sequence card in the main pack describes v1 only.
function timeReply(question, version, status) {
  const policies=policySnapshot();
  const timing=timingContext(question,version,policies);
  if(timing.status==='clarify') return response({status:'clarify',rule:null,candidates:['sequence'],timing,citations:[]});
  const citations=timing.versions.map(v=>({...policies[v],rule:'sequence',source:'policy/'+v+'/window.md'}));
  return response({status,rule:'sequence',timing,citations});
}
const policyOption=z.enum(['v1','v2']).optional();
function createServer() {
  const server = new McpServer({ name: 'exit-evidence', version: '1.0.0' });
  function tool(name, description, schema, handler) {
    server.registerTool(name, {
      description, inputSchema: z.strictObject(schema), annotations
    }, async args => {
      try { return handler(args); }
      catch {
        // No raw exception, path, partial total, or caller text on failure.
        return refuse('Cannot verify the required evidence. Withhold the result and check the installation.');
      }
    });
  }

  tool('exit_compare_policy',
    'Compare two verified deadlines on a built-in paper lot, or pass a whole synthetic JSON batch string. Return totals and at most 25 changed rows per page. Null is withheld.',
    {input:z.string().min(1).max(maxBytes).optional(),offset:z.number().int().min(0).max(1999).optional()}, ({input,offset=0}) => {
      if(input!==undefined){
        if(Buffer.byteLength(input)>maxBytes) return refuse('Batch exceeds 256 KiB.');
        const {v1,v2,changes,policies}=compareBatch(input,'json');
        if(!v1.total || (offset && offset>=changes.length))return refuse('No rows at this offset.');
        const summary=({total,counted,excluded,subtotalCents,byRule})=>({total,counted,excluded,subtotalCents,byRule});
        const cards=bindRules([...v1.rows,...v2.rows].map(r=>r.rule).filter(k=>k!=='sequence'),false);
        return response({status:'compared',currency:'USD',policies,v1:summary(v1),v2:summary(v2),
          changed:changes.length,offset,changes:changes.slice(offset,offset+pageSize),
          nextOffset:offset+pageSize<changes.length?offset+pageSize:null,...cards});
      }
      if(offset)return refuse('Provide synthetic input to paginate.');
      const {lot,v1,v2} = policySnapshot();
      const decide = policy => ({...policy, ...audit([lot],policy).rows[0]});
      const delayMs = lot.exit.requested - lot.primary.at;
      return response({status:'verified', delayMs, v1:decide(v1), v2:decide(v2)});
    });

  tool('exit_find_rule',
    'Suggest one bilingual rule for an English or Traditional Chinese paper-trade question. Ask for clarification when no rule is selected. Do not infer a subtotal. Specify version v1 or v2 for fallback timing. Default v1. Conflicting versions require clarification.',
    { question: z.string().min(1).max(600), version:policyOption },
    ({ question,version }) => {
      if (!question.trim()) return refuse('Provide a nonempty question.');
      const { status, rule, query, candidates } = routeQuestion(question);
      if (status === 'abstain' || status === 'clarify') {
        return response({
          status, rule: null, candidates: keys.filter(k => candidates.includes(k)),
          citations: []
        });
      }
      if (status !== 'match' || !keys.includes(rule) || query !== catalog[rule].q) {
        throw Error('Inconsistent routing');
      }
      if(rule==='sequence') return timeReply(question,version,status);
      return response({ status, rule, ...bindRules([rule], true) });
    });

  tool('exit_verify_rule',
    'Replay a saved Knolo receipt for one named rule. Return the authorized source text, object ID, canonical query, citation digest and pack pin.',
    { rule: z.enum(keys),version:policyOption },
    ({ rule,version }) => rule==='sequence'?timeReply('',version,'verified'):response({ status: 'verified', rule, ...bindRules([rule], true) }));

  tool('exit_audit_batch',
    'Review synthetic Exit Evidence rows supplied as CSV or a JSON array string. Send the complete batch on each call, never a file path. Returns whole-batch USD cents and 25 row decisions. Use nextOffset for the next page. Version defaults to v1. Choose v2 for the second deadline.',
    {
      version:policyOption,
      format: z.enum(['csv', 'json']),
      input: z.string().min(1).max(maxBytes).describe(
        'Inline synthetic records, up to 256 KiB UTF-8. Use BATCH.md or this exact CSV header and example. ' +
        'Totals and fees are integer cents, times are relative milliseconds. Keep unknown fees blank.\n' +
        'lot,mode,asset,qty,currency,buy_id,buy_ms,buy_cents,buy_fee_cents,sell_kind,sell_lot,sell_asset,sell_qty,sell_currency,sell_id,sell_ms,sell_cents,sell_fee_cents\n' +
        'L01,paper,PINE,10,USD,B-L01,1000,2000,25,fill,L01,PINE,10,USD,S-L01,6400,2600,25'
      ),
      offset: z.number().int().min(0).max(1999).optional()
    },
    ({ input, format, version='v1', offset = 0 }) => {
      if (Buffer.byteLength(input, 'utf8') > maxBytes) return refuse('Batch exceeds 256 KiB.');
      const policy=verifyPolicy(version);
      let report;
      try { report = auditBatch(input, format,policy); }
      catch { return refuse('Invalid or oversized batch. See BATCH.md for the synthetic ledger format.'); }
      const { total, counted, excluded, subtotalCents, byRule, rows } = report;
      if (!total || offset >= total) return refuse('No rows at this offset.');
      // Verify even rules used only on another page: the total covers ALL rows.
      const proof = bindRules(rows.map(row => row.rule).filter(k=>k!=='sequence'), false);
      const page = rows.slice(offset, offset + pageSize).map(({ index, rule, paperCents }) =>
        ({ index, rule, paperCents }));
      return response({
        status: 'reviewed', policy, currency: 'USD', total, counted, excluded,
        subtotalCents, byRule, offset, nextOffset: offset + pageSize < total ? offset + pageSize : null,
        rows: page, ...proof
      });
    });
  return server;
}

serveStdio(createServer, {
  transport: new StdioServerTransport(process.stdin, process.stdout, { maxBufferSize: 2 * 1024 * 1024 }),
  onerror: () => {} // Avoid recording malformed input on stderr.
});
