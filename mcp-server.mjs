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
import { routeQuestion } from './intent-next.mjs';
import { policySnapshot } from './policy-core.mjs';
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
    'Replay both pinned policy receipts and evaluate one fixed synthetic fallback order. Amounts are USD cents. A null result is withheld.',
    {}, () => {
      const {lot,v1,v2} = policySnapshot();
      const decide = policy => ({...policy, ...audit([lot],policy).rows[0]});
      const delayMs = lot.exit.requested - lot.primary.at;
      return response({status:'verified', delayMs, v1:decide(v1), v2:decide(v2)});
    });

  tool('exit_find_rule',
    'Suggest one bilingual rule for an English or Traditional Chinese paper-trade question. Ask for clarification when no rule is selected. Do not infer a subtotal.',
    { question: z.string().min(1).max(600) },
    ({ question }) => {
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
      return response({ status, rule, ...bindRules([rule], true) });
    });

  tool('exit_verify_rule',
    'Replay a saved Knolo receipt for one named rule. Return the authorized source text, object ID, canonical query, citation digest and pack pin.',
    { rule: z.enum(keys) },
    ({ rule }) => response({ status: 'verified', rule, ...bindRules([rule], true) }));

  tool('exit_audit_batch',
    'Review synthetic Exit Evidence rows supplied as CSV or a JSON array string. Send the complete batch on each call, never a file path. Returns whole-batch USD cents and 25 row decisions. Use nextOffset for the next page.',
    {
      format: z.enum(['csv', 'json']),
      input: z.string().min(1).max(maxBytes).describe(
        'Inline synthetic records, up to 256 KiB UTF-8. Use BATCH.md or this exact CSV header and example. ' +
        'Totals and fees are integer cents, times are relative milliseconds. Keep unknown fees blank.\n' +
        'lot,mode,asset,qty,currency,buy_id,buy_ms,buy_cents,buy_fee_cents,sell_kind,sell_lot,sell_asset,sell_qty,sell_currency,sell_id,sell_ms,sell_cents,sell_fee_cents\n' +
        'L01,paper,PINE,10,USD,B-L01,1000,2000,25,fill,L01,PINE,10,USD,S-L01,6400,2600,25'
      ),
      offset: z.number().int().min(0).max(1999).optional()
    },
    ({ input, format, offset = 0 }) => {
      if (Buffer.byteLength(input, 'utf8') > maxBytes) return refuse('Batch exceeds 256 KiB.');
      let report;
      try { report = auditBatch(input, format); }
      catch { return refuse('Invalid or oversized batch. See BATCH.md for the synthetic ledger format.'); }
      const { total, counted, excluded, subtotalCents, byRule, rows } = report;
      if (!total || offset >= total) return refuse('No rows at this offset.');
      // Verify even rules used only on another page: the total covers ALL rows.
      const proof = bindRules(rows.map(row => row.rule), false);
      const page = rows.slice(offset, offset + pageSize).map(({ index, rule, paperCents }) =>
        ({ index, rule, paperCents }));
      return response({
        status: 'reviewed', currency: 'USD', total, counted, excluded,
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
