import * as fs from 'fs';
import * as path from 'path';
import { test, expect } from '@playwright/test';
import { loadSdk, requireSdkEnv, rulePages, TestReport, totalIssues } from './helpers';
import { baseRuleName, RULE_IDS } from './ruleIds';

requireSdkEnv();

// One test per rule page on the site (read from index.html).
// Every test attaches the issue counts and rule IDs it found, so the first run doubles as a
// way to discover the SDK rule IDs for tests/ruleIds.ts.

for (const { rule, type, file } of rulePages()) {
  test(`${rule} - ${type} (${file})`, async ({ page }, testInfo) => {
    const { default: AccessFlowSDK } = loadSdk();
    const sdk = new AccessFlowSDK(page);

    await page.goto(`/${file}`);
    const audits = await sdk.audit();
    const report: TestReport = await sdk.generateReport(audits);

    // Keep every page's report for scripts/export-csv.js (git-ignored).
    const outDir = path.join(__dirname, '..', 'reports-out', 'pages');
    fs.mkdirSync(outDir, { recursive: true });
    fs.writeFileSync(path.join(outDir, `${file.replace(/[\\/]/g, '__')}.json`), JSON.stringify({ url: page.url(), report }, null, 2));

    const found = Object.keys(report.ruleViolations ?? {});
    testInfo.annotations.push(
      { type: 'issues', description: JSON.stringify(report.numberOfIssuesFound) },
      { type: 'ruleViolations', description: found.join(', ') || '(none)' },
    );

    const expectedIds = RULE_IDS[baseRuleName(rule)];
    if (expectedIds?.length) {
      const hits = found.filter((id) => expectedIds.includes(id));
      if (type === 'failure') {
        expect(hits, `expected one of ${expectedIds.join(', ')} on ${file}`).not.toHaveLength(0);
      } else {
        expect(hits, `did not expect ${expectedIds.join(', ')} on ${file}`).toHaveLength(0);
      }
    } else if (type === 'failure') {
      // Generic check until the rule is mapped: a failure page must report something.
      expect(totalIssues(report.numberOfIssuesFound), `no issues reported on ${file}`).toBeGreaterThan(0);
    }
  });
}
