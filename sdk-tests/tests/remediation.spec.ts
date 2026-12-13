import { test, expect, Page } from '@playwright/test';
import * as fs from 'fs';
import * as path from 'path';
import { loadSdk, requireSdkEnv } from './helpers';
// eslint-disable-next-line @typescript-eslint/no-var-requires
const { validateReport, ruleEntries } = require('../lib/validate-report');

// AC-3701 epic: remediation guidance in the SDK JSON report.
//   AC-3852 - rule level: issueDescription, howToFix.text, howToFix.codeExamples + includeRemediation setting
//   AC-3853 - element level: selectorData[].issueResolution { sourceCode, suggestedFixedSourceCode, truncated }
// Manual QA cycle: AC-3849.
//
// Run with includeRemediation on (default):   npm run test:remediation
// Run with includeRemediation off:            npm run test:remediation:off
// Every report is also written to reports-out/node/ for the cross-language comparison
// (npm run compare:languages) and for spot-checking the text against the remediation panel.

requireSdkEnv();

const REMEDIATION = process.env.REMEDIATION !== 'off';
const TRUNCATE_AT = process.env.TRUNCATE_AT ? Number(process.env.TRUNCATE_AT) : undefined;
const OUT_DIR = path.join(__dirname, '..', 'reports-out', 'node');

async function auditPage(page: Page, url: string, name: string) {
  const { default: AccessFlowSDK } = loadSdk();
  const sdk = new AccessFlowSDK(page);
  await page.goto(url);
  const started = Date.now();
  const audits = await sdk.audit();
  const report = await sdk.generateReport(audits);
  const ms = Date.now() - started;
  fs.mkdirSync(OUT_DIR, { recursive: true });
  const json = JSON.stringify(report, null, 2);
  fs.writeFileSync(path.join(OUT_DIR, `${name}${REMEDIATION ? '' : '.no-remediation'}.json`), json);
  test.info().annotations.push({ type: 'audit+report', description: `${ms} ms, ${json.length} bytes` });
  return report;
}

function expectValid(report: object) {
  const problems: string[] = validateReport(report, { remediation: REMEDIATION, truncateAt: TRUNCATE_AT });
  expect(problems, problems.slice(0, 20).join('\n')).toEqual([]);
}

const allItems = (report: object) =>
  [...ruleEntries(report)].flatMap(({ id, rule }: any) => (rule.selectorData || []).map((item: any) => ({ id, item })));

test.describe(`Remediation fields (includeRemediation ${REMEDIATION ? 'on' : 'off'})`, () => {
  // Schema checks on a spread of real rule pages from the site.
  for (const file of [
    'emptyLinksFailures.html',
    'fieldLabelFailures.html',
    'decorativeContentFailures.html',
    'backgroundImagesFailures.html',
    'navigationDiscernibleFailures.html',
    'colorContrastFailures.html',
    'altTextFailres.html',
    'searchFormTaggingFailures.html',
  ]) {
    test(`schema on ${file}`, async ({ page }) => {
      const report = await auditPage(page, `/${file}`, file.replace('.html', ''));
      expect([...ruleEntries(report)].length, 'page should have violations').toBeGreaterThan(0);
      expectValid(report);
    });
  }

  test('success page: report stays valid', async ({ page }) => {
    expectValid(await auditPage(page, '/fieldLabelSuccess.html', 'fieldLabelSuccess'));
  });

  test('fix types: suggested fix is set where the rule has one, otherwise null', async ({ page }, testInfo) => {
    const report = await auditPage(page, '/sdk-tests/fixtures/fix-types.html', 'fix-types');
    expectValid(report);
    test.skip(!REMEDIATION, 'only meaningful with includeRemediation on');

    const items = allItems(report);
    expect(items.length).toBeGreaterThan(0);
    const withFix = items.filter(({ item }) => typeof item.issueResolution?.suggestedFixedSourceCode === 'string');
    const nullFix = items.filter(({ item }) => item.issueResolution?.suggestedFixedSourceCode === null);
    testInfo.annotations.push({ type: 'fixes', description: `${withFix.length} with suggested fix, ${nullFix.length} null` });
    expect(withFix.length, 'at least some violations should have a suggested fix').toBeGreaterThan(0);

    // Record every before/after pair for the manual comparison with the remediation panel (AC-3853 decision).
    await testInfo.attach('suggested-fixes.json', {
      contentType: 'application/json',
      body: JSON.stringify(items.map(({ id, item }) => ({
        rule: id,
        suggestionType: item.suggestionType,
        suggestionLabel: item.suggestionLabel,
        before: item.issueResolution?.sourceCode,
        after: item.issueResolution?.suggestedFixedSourceCode,
      })), null, 2),
    });
  });

  test('epic example: SVG without text alternative gets an aria-label fix', async ({ page }) => {
    test.skip(!REMEDIATION, 'only meaningful with includeRemediation on');
    const report = await auditPage(page, '/sdk-tests/fixtures/fix-types.html', 'fix-types');
    // The same SVG is also reported under decorativeContent (fix: role="presentation"); the epic example is the SVG rule.
    const svg = allItems(report).find(({ id, item }) => id === 'svgContent' && /^<svg viewBox="0 0 1024 1024"/.test(item.HTML || ''));
    test.info().annotations.push({ type: 'svg item', description: JSON.stringify(svg?.item ?? null) });
    expect(svg, 'the empty <svg viewBox="0 0 1024 1024"> should be reported').toBeTruthy();
    const fixed = svg!.item.issueResolution.suggestedFixedSourceCode;
    expect(fixed, 'expected a suggested fix like <svg viewBox="0 0 1024 1024" aria-label="..."></svg>').toMatch(/^<svg\b[^>]*\baria-label=/);
  });

  test('large elements are truncated and flagged, JSON stays valid', async ({ page }) => {
    const report = await auditPage(page, '/sdk-tests/fixtures/large-elements.html', 'large-elements');
    expectValid(report);
    test.skip(!REMEDIATION, 'only meaningful with includeRemediation on');
    const items = allItems(report);
    const truncated = items.filter(({ item }) => item.issueResolution?.truncated === true);
    expect(truncated.length, 'the 80 KB SVG / long div / long img src should be truncated').toBeGreaterThan(0);
    // The auditor already cuts element HTML at N characters (1000 in this build), so sourceCode equals the
    // cut HTML: truncated means "this is not the whole element", and no fix is built from a partial tag.
    const limit = TRUNCATE_AT || 1000;
    for (const { item } of truncated) {
      expect(item.issueResolution.sourceCode).toBe(item.HTML);
      expect(item.issueResolution.sourceCode.length).toBeLessThanOrEqual(limit);
    }
    const lengths = truncated.map(({ item }) => item.issueResolution.sourceCode.length);
    test.info().annotations.push({ type: 'truncated sourceCode lengths', description: lengths.join(', ') });
  });

  test('escaping: quotes, line breaks, unicode and script-like content', async ({ page }) => {
    const report = await auditPage(page, '/sdk-tests/fixtures/escaping.html', 'escaping');
    expectValid(report);
    // Writing and re-reading from disk must give the same object.
    const file = path.join(OUT_DIR, `escaping${REMEDIATION ? '' : '.no-remediation'}.json`);
    expect(JSON.parse(fs.readFileSync(file, 'utf8'))).toEqual(report);
  });

  test('report size and audit time on a page with many violations', async ({ page }, testInfo) => {
    const report = await auditPage(page, '/sdk-tests/fixtures/many-violations.html', 'many-violations');
    expectValid(report);
    const size = JSON.stringify(report).length;
    const items = allItems(report).length;
    const rules = [...ruleEntries(report)].length;
    testInfo.annotations.push({ type: 'size', description: `${size} bytes, ${rules} rules, ${items} elements` });
    // Rule-level text must appear once per rule, not once per element.
    if (REMEDIATION) {
      for (const { rule } of ruleEntries(report) as any) {
        const occurrences = JSON.stringify(report).split(JSON.stringify(rule.issueDescription)).length - 1;
        expect(occurrences, `issueDescription of a rule repeated ${occurrences} times`).toBe(1);
      }
    }
    // Compare this number with the same run under REMEDIATION=off (see reports-out/node/).
  });

  test('issueId: not part of AC-3852/3853 - record whether it appears', async ({ page }, testInfo) => {
    // Per the AC-3701 comments, issueId needs a separate story; locally it should be absent or null.
    const report = await auditPage(page, '/emptyLinksFailures.html', 'emptyLinksFailures');
    const ids = allItems(report).map(({ item }) => item.issueId);
    testInfo.annotations.push({ type: 'issueId', description: JSON.stringify([...new Set(ids)].slice(0, 5)) });
    for (const id of ids) expect(id === undefined || id === null || typeof id === 'string').toBe(true);
  });
});

test('collect rule guidance for the panel spot-check', async ({ page }) => {
  test.skip(!REMEDIATION, 'only meaningful with includeRemediation on');
  const guidance: Record<string, unknown> = {};
  for (const file of ['emptyLinksFailures.html', 'fieldLabelFailures.html', 'decorativeContentFailures.html', 'sdk-tests/fixtures/fix-types.html']) {
    const report = await auditPage(page, `/${file}`, path.basename(file, '.html'));
    for (const { id, rule } of ruleEntries(report) as any) {
      guidance[id] = { name: rule.name, issueDescription: rule.issueDescription, howToFix: rule.howToFix };
    }
  }
  fs.writeFileSync(path.join(OUT_DIR, 'rule-guidance.json'), JSON.stringify(guidance, null, 2));
  expect(Object.keys(guidance).length).toBeGreaterThan(0);
});
