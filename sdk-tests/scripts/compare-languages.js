#!/usr/bin/env node
// AC-3852/3853: "Field names and shape identical across JS/TS, Python and Java."
// Compares reports-out/<language>/<page>.json for every page that exists in more than one language.
//   node scripts/compare-languages.js
const fs = require('fs');
const path = require('path');
const { shapeOf } = require('../lib/validate-report');

const root = path.join(__dirname, '..', 'reports-out');
if (!fs.existsSync(root)) {
  console.error('reports-out/ not found - run the Node and Python/Java remediation tests first.');
  process.exit(1);
}
const langs = fs.readdirSync(root).filter((d) => fs.statSync(path.join(root, d)).isDirectory());
const pages = new Set(langs.flatMap((l) => fs.readdirSync(path.join(root, l)).filter((f) => f.endsWith('.json') && f !== 'rule-guidance.json')));
// null and string are both valid for suggestedFixedSourceCode; compare it as one type.
const norm = (s) => new Set([...s].map((x) => x.replace(/(suggestedFixedSourceCode):(null|string)$/, '$1:string|null')));

let diffs = 0;
let compared = 0;
for (const page of pages) {
  const have = langs.filter((l) => fs.existsSync(path.join(root, l, page)));
  if (have.length < 2) continue;
  compared++;
  const shapes = Object.fromEntries(have.map((l) => [l, norm(shapeOf(JSON.parse(fs.readFileSync(path.join(root, l, page), 'utf8'))))]));
  const [base, ...rest] = have;
  for (const other of rest) {
    const onlyBase = [...shapes[base]].filter((x) => !shapes[other].has(x));
    const onlyOther = [...shapes[other]].filter((x) => !shapes[base].has(x));
    if (onlyBase.length || onlyOther.length) {
      diffs++;
      console.log(`\n${page}: ${base} vs ${other}`);
      onlyBase.forEach((x) => console.log(`  only in ${base}: ${x}`));
      onlyOther.forEach((x) => console.log(`  only in ${other}: ${x}`));
    }
  }
}
console.log(`\nCompared ${compared} page(s) across ${langs.join(', ')}: ${diffs ? diffs + ' difference(s)' : 'identical shape'}`);
process.exit(diffs || !compared ? 1 : 0);
