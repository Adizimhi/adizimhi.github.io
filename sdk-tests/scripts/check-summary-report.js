#!/usr/bin/env node
// Validates the final report the SDK writes/uploads after the run (AC-3852: "applies to the final
// summary report that's uploaded"). Looks for accessFlow-report-summary.json (any case) under the
// given folder (default: sdk-tests/), or takes a file path.
//   node scripts/check-summary-report.js [path] [--off]
const fs = require('fs');
const path = require('path');
const { validateReport } = require('../lib/validate-report');

const args = process.argv.slice(2);
const off = args.includes('--off');
const target = args.find((a) => !a.startsWith('--')) || path.join(__dirname, '..');

function find(dir, depth = 0) {
  if (depth > 6) return [];
  let found = [];
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    if (e.name === 'node_modules' || e.name === '.git') continue;
    const p = path.join(dir, e.name);
    if (e.isDirectory()) found = found.concat(find(p, depth + 1));
    else if (/^accessflow-report-summary.*\.json$/i.test(e.name)) found.push(p);
  }
  return found;
}

const files = fs.statSync(target).isDirectory() ? find(target) : [target];
if (!files.length) {
  console.error(`No accessFlow-report-summary*.json found under ${target}. Run the tests first (in CI, or check where the SDK writes it).`);
  process.exit(1);
}
let failed = false;
for (const f of files) {
  const report = JSON.parse(fs.readFileSync(f, 'utf8'));
  const problems = validateReport(report, { remediation: !off, truncateAt: process.env.TRUNCATE_AT ? Number(process.env.TRUNCATE_AT) : undefined });
  const pages = Object.keys(report.pages || {}).length;
  console.log(`${f}: ${pages} pages, ${problems.length} problems`);
  problems.slice(0, 50).forEach((p) => console.log('  - ' + p));
  if (problems.length) failed = true;
}
process.exit(failed ? 1 : 0);
