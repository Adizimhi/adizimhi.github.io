// QA helper: fetches every finding of a manual audit through getIssueRemediation (MANUAL), using the
// sequential displayNames that follow the audit id, and saves them to results/manual-findings.json.
// Workaround for getMostUrgentIssues MANUAL returning only 5 findings (no count parameter).
//   node dump-manual.js [maxFindings=300]
import fs from 'fs';
import { connect, call } from './client.js';

const max = Number(process.argv[2] || 300);
const client = await connect();
const list = (await call(client, 'getMostUrgentIssues', { auditSource: 'MANUAL' })).json;
const base = BigInt(`0x${list.audit.id}`);
const field = (text, label) => text.match(new RegExp(`\\*\\*${label}:\\*\\* (.*)`))?.[1]?.trim() ?? null;
const block = (text, heading) => text.match(new RegExp(`## ${heading}\\n\`\`\`text\\n([\\s\\S]*?)\\n\`\`\``))?.[1] ?? null;

const findings = [];
let misses = 0;
for (let i = 1; i <= max + 20 && misses < 20; i++) {
  const displayName = (base + BigInt(i)).toString(16).padStart(24, '0');
  const r = await call(client, 'getIssueRemediation', { auditSource: 'MANUAL', issueDisplayName: displayName });
  if (!/\[Manual audit finding\]/.test(r.text)) { misses++; continue; }
  misses = 0;
  findings.push({
    displayId: r.text.match(/\[Manual audit finding\] (#\d+)/)?.[1],
    displayName,
    severity: field(r.text, 'Severity'),
    wcagSuccessCriteria: field(r.text, 'WCAG success criteria'),
    wcagLevel: field(r.text, 'WCAG level'),
    en301549: field(r.text, 'EN 301 549'),
    url: field(r.text, 'Page URL'),
    status: field(r.text, 'Status'),
    selector: block(r.text, 'Selector'),
    description: block(r.text, 'Description'),
    solution: block(r.text, 'Solution'),
  });
}
await client.close();
fs.mkdirSync('results', { recursive: true });
fs.writeFileSync('results/manual-findings.json', JSON.stringify({ audit: list.audit, findings }, null, 2));
console.log(`Saved ${findings.length} findings of "${list.audit.name}" (open per API: ${list.audit.openFindings})`);
