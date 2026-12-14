#!/usr/bin/env node
// Builds a CSV in the audit-export template from the SDK reports that tests/rules.spec.ts saves in
// reports-out/pages/. One row per element (selectorData item).
//   node scripts/export-csv.js [out.csv]        (default: reports-out/sdk-issues.csv)
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
const inDir = path.join(root, 'reports-out', 'pages');
const out = path.resolve(process.argv[2] || path.join(root, 'reports-out', 'sdk-issues.csv'));

const HEADER = ['Issue ID', 'Template', 'URL', 'Issue Summary', 'Issue Description', 'Screenshot', 'Element Description',
  'CSS Selector', 'HTML Element', 'Remediation Guidance', 'Accessibility Impact', 'WCAG Success Criteria',
  'WCAG Conformance Level', 'Section 508', 'EN 301549', 'Mitigated by Engineer', 'Auditor Notes'];

// WCAG link (Understanding page or quickref anchor) -> success criterion number.
const SC = {
  'non-text-content': '1.1.1', 'info-and-relationships': '1.3.1', 'meaningful-sequence': '1.3.2', 'ARIA11': '1.3.1',
  'resize-text': '1.4.4', 'text-spacing': '1.4.12', 'keyboard': '2.1.1', 'keyboard-accessible': '2.1.1',
  'pause-stop-hide': '2.2.2', 'bypass-blocks': '2.4.1', 'page-titled': '2.4.2', 'focus-order': '2.4.3',
  'link-purpose-in-context': '2.4.4', 'focus-visible': '2.4.7', 'language-of-page': '3.1.1', 'on-input': '3.2.2',
  'error-identification': '3.3.1', 'error-suggestion': '3.3.3', 'accessible-authentication-minimum': '3.3.8',
  'parsing': '4.1.1', 'name-role-value': '4.1.2', 'status-messages': '4.1.3',
};
function successCriterion(link) {
  if (!link || link === '-') return '';
  const key = link.includes('#') ? link.split('#').pop() : link.split('/').pop().replace(/\.html$/, '');
  return SC[key] || link;
}
const cap = (s) => (s ? s[0].toUpperCase() + s.slice(1) : '');
const cell = (v) => {
  const s = v == null ? '' : String(v).trim();
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

if (!fs.existsSync(inDir)) {
  console.error(`No reports in ${inDir}. Run first: npm run test:rules`);
  process.exit(1);
}
const rows = [];
for (const f of fs.readdirSync(inDir).filter((f) => f.endsWith('.json')).sort()) {
  const { url, report } = JSON.parse(fs.readFileSync(path.join(inDir, f), 'utf8'));
  for (const rule of Object.values(report.ruleViolations || {})) {
    for (const item of rule.selectorData || []) {
      rows.push([
        `#${rows.length + 1}`, '', url, rule.description || rule.name || '', rule.issueDescription || '', '', '',
        item.selector, item.HTML, rule.howToFix?.text || '', cap(rule.severity), successCriterion(rule.WCAGLink),
        rule.WCAGLevel || '', '', '', '', '',
      ]);
    }
  }
}
fs.mkdirSync(path.dirname(out), { recursive: true });
fs.writeFileSync(out, [HEADER, ...rows].map((r) => r.map(cell).join(',')).join('\n') + '\n');
console.log(`Wrote ${rows.length} issues to ${out}`);
