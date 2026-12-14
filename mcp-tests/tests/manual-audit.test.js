// AC-3946 section 9: manual audit findings through the MCP tools (Qase 1766, 1767).
// Runs accessflow-mcp-server over stdio against the env in .env. Needs a manual audit uploaded for DOMAIN.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'fs';
import { connect, call } from '../client.js';

const SCORE_NOTE = /not scan issues and do not affect the accessFlow score/;
const HEX24 = /^[0-9a-f]{24}$/;
let client;
let list; // getMostUrgentIssues MANUAL result
const save = (name, data) => {
  fs.mkdirSync('results', { recursive: true });
  fs.writeFileSync(`results/${name}`, typeof data === 'string' ? data : JSON.stringify(data, null, 2));
};

before(async () => {
  client = await connect();
  const r = await call(client, 'getMostUrgentIssues', { auditSource: 'MANUAL' });
  assert.equal(r.isError, false, r.text);
  list = r.json;
  save('manual-list.json', list);
});
after(() => client?.close());

test('tools: MANUAL is offered on getMostUrgentIssues and getIssueRemediation', async () => {
  const { tools } = await client.listTools();
  for (const name of ['getMostUrgentIssues', 'getIssueRemediation']) {
    const t = tools.find((x) => x.name === name);
    assert.ok(t.inputSchema.properties.auditSource.enum.includes('MANUAL'), name);
    assert.match(t.description, SCORE_NOTE, `${name} description says manual findings don't affect the score`);
  }
});

test('1766 list: findings tagged MANUAL_AUDIT, with the score note and the audit', () => {
  assert.equal(list.source, 'MANUAL_AUDIT');
  assert.match(list.note, SCORE_NOTE);
  assert.match(list.audit.id, HEX24);
  assert.ok(list.audit.name && list.audit.auditDate);
  assert.ok(Array.isArray(list.otherAudits));
  assert.ok(list.findings.length > 0);
  for (const f of list.findings) {
    assert.equal(f.source, 'MANUAL_AUDIT', `finding ${f.displayId} tagged`);
    assert.match(f.displayName, HEX24);
    for (const k of ['displayId', 'url', 'wcagSuccessCriteria', 'severity', 'summary']) assert.ok(k in f, `${f.displayId}: ${k}`);
  }
});

test('1766 list: most severe first, ranks 1..n', () => {
  const order = ['extreme', 'high', 'medium', 'low'];
  const sev = list.findings.map((f) => order.indexOf(String(f.severity).toLowerCase()));
  assert.deepEqual(sev, [...sev].sort((a, b) => a - b));
  assert.deepEqual(list.findings.map((f) => f.rank), list.findings.map((_, i) => i + 1));
  assert.equal(list.showing, list.findings.length);
});

test('1766 list: auditId of the latest audit returns the same audit', async () => {
  const r = await call(client, 'getMostUrgentIssues', { auditSource: 'MANUAL', auditId: list.audit.id });
  assert.equal(r.json?.audit?.id, list.audit.id);
});

test('1766 list: unknown auditId gives a clear "not found"', async () => {
  const r = await call(client, 'getMostUrgentIssues', { auditSource: 'MANUAL', auditId: '000000000000000000000000' });
  assert.match(r.text, /Manual Audit Not Found/);
});

test('1766 list: count parameter (open question: max 50) lets the client see more than 5 of the findings',
  { todo: 'no count/limit parameter in 2.4.0-AC-3946-manual-audit-mcp.2: limit is fixed at 5' }, async () => {
    const { tools } = await client.listTools();
    const props = tools.find((x) => x.name === 'getMostUrgentIssues').inputSchema.properties;
    assert.ok('count' in props || 'limit' in props);
  });

test('1767 finding: full finding, labelled manual, with the score note', async () => {
  const f = list.findings[0];
  const r = await call(client, 'getIssueRemediation', { auditSource: 'MANUAL', issueDisplayName: f.displayName });
  save('manual-finding.md', r.text);
  assert.equal(r.isError, false, r.text);
  assert.match(r.text, /\[Manual audit finding\]/);
  assert.match(r.text, SCORE_NOTE);
  for (const h of ['## Selector', '## Description', '## Solution', 'Severity', 'WCAG success criteria', 'Page URL', 'Status']) {
    assert.ok(r.text.includes(h), `missing ${h}`);
  }
  assert.ok(r.text.includes(f.url) && r.text.includes(f.displayName));
});

test('1767 finding: the CSV id (#n) and unknown ids give guidance, not an error', async () => {
  const csvId = await call(client, 'getIssueRemediation', { auditSource: 'MANUAL', issueDisplayName: list.findings[0].displayId });
  assert.match(csvId.text, /Not a Manual Audit Finding displayName/);
  const missing = await call(client, 'getIssueRemediation', { auditSource: 'MANUAL', issueDisplayName: 'ffffffffffffffffffffffff' });
  assert.match(missing.text, /Manual Audit Finding Not Found/);
});

test('manual findings stay out of PLATFORM results', async () => {
  const platform = await call(client, 'getMostUrgentIssues', { auditSource: 'PLATFORM' });
  assert.equal(platform.isError, false, platform.text);
  assert.doesNotMatch(platform.text, /MANUAL/i);
  const r = await call(client, 'getIssueRemediation', { auditSource: 'PLATFORM', issueDisplayName: list.findings[0].displayName });
  assert.match(r.text, /Issue Not Found/);
});

test('resolveIssue on a manual finding is refused with a clear read-only message',
  { todo: 'MANUAL is in the resolveIssue enum; the call reaches the API and fails with a raw 400' }, async () => {
    const r = await call(client, 'resolveIssue', { auditSource: 'MANUAL', issueDisplayName: list.findings[0].displayName });
    assert.match(r.text, /read-only|cannot be resolved|does not apply/i);
    assert.doesNotMatch(r.text, /400 Bad Request/);
  });
