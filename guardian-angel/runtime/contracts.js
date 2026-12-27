'use strict';
const { createHash } = require('node:crypto');
function canonical(value) {
  if (Array.isArray(value)) return '[' + value.map(canonical).join(',') + ']';
  if (value && typeof value === 'object') return '{' + Object.keys(value).sort().map(k => JSON.stringify(k) + ':' + canonical(value[k])).join(',') + '}';
  return JSON.stringify(value);
}
function binding(value) { return createHash('sha256').update(canonical(value)).digest('hex'); }
function normalize(input) {
  const call = JSON.parse(JSON.stringify(input));
  if (call.schemaVersion !== 1) throw Error('unsupported call schema');
  for (const k of ['callId', 'sessionId', 'principalId', 'cwd', 'humanRequest', 'policyVersion', 'evidenceVersion']) {
    if (typeof call[k] !== 'string' || !call[k]) throw Error(`missing ${k}`);
  }
  if (!call.host?.name || !call.host?.version || !call.tool?.name || !Object.hasOwn(call.tool, 'arguments')) throw Error('missing host/tool');
  for (const k of ['history', 'evidence', 'missing', 'truncated']) if (!Array.isArray(call[k])) throw Error(`missing ${k}`);
  for (const e of call.evidence) if (!e.provenance) throw Error('missing evidence provenance');
  return call;
}
module.exports = { normalize, binding };
