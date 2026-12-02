import { test, expect } from '@playwright/test';
import { loadSdk, requireSdkEnv, SEVERITIES, TestReport, totalIssues } from './helpers';

requireSdkEnv();

// Basic SDK behaviour from the README: audit() works with the API key from the environment,
// and generateReport() returns severity counts and rule violations.

test.describe('SDK smoke', () => {
  test('audit() returns data for a page with known issues', async ({ page }) => {
    const { default: AccessFlowSDK } = loadSdk();
    const sdk = new AccessFlowSDK(page);
    await page.goto('/emptyLinksFailures.html');

    const audits = await sdk.audit();
    expect(audits).toBeTruthy();
  });

  test('generateReport() has the documented shape', async ({ page }) => {
    const { default: AccessFlowSDK } = loadSdk();
    const sdk = new AccessFlowSDK(page);
    await page.goto('/emptyLinksFailures.html');

    const audits = await sdk.audit();
    const report: TestReport = await sdk.generateReport(audits);

    expect(report).toHaveProperty('numberOfIssuesFound');
    expect(report).toHaveProperty('ruleViolations');
    for (const s of SEVERITIES) {
      const v = report.numberOfIssuesFound[s];
      if (v !== undefined) expect(typeof v).toBe('number');
    }
    expect(totalIssues(report.numberOfIssuesFound)).toBeGreaterThan(0);

    for (const [id, violation] of Object.entries(report.ruleViolations)) {
      expect(id, 'rule id').toBeTruthy();
      expect(SEVERITIES, `severity of ${id}`).toContain(violation.severity);
      expect(Array.isArray(violation.selectors), `selectors of ${id}`).toBe(true);
    }
  });

  test('several audits in one test (multiple pages)', async ({ page }) => {
    const { default: AccessFlowSDK } = loadSdk();
    const sdk = new AccessFlowSDK(page);

    await page.goto('/fieldLabelFailures.html');
    const first = await sdk.audit();
    await page.goto('/fieldLabelSuccess.html');
    const second = await sdk.audit();

    expect(first).toBeTruthy();
    expect(second).toBeTruthy();
  });

  test('audit after a client-side change (dynamic content)', async ({ page }) => {
    const { default: AccessFlowSDK } = loadSdk();
    const sdk = new AccessFlowSDK(page);
    await page.goto('/fieldLabelSuccess.html');

    const before: TestReport = await sdk.generateReport(await sdk.audit());
    // Inject an unlabelled field and an empty link, then audit again.
    await page.evaluate(() => {
      const input = document.createElement('input');
      input.type = 'text';
      const link = document.createElement('a');
      link.href = 'https://example.com';
      document.body.append(input, link);
    });
    const after: TestReport = await sdk.generateReport(await sdk.audit());

    expect(totalIssues(after.numberOfIssuesFound)).toBeGreaterThan(totalIssues(before.numberOfIssuesFound));
  });
});

test.describe('SDK API key', () => {
  // init() is global for the worker - put the real key back so later tests are not affected.
  test.afterEach(() => {
    const key = process.env.ACCESSFLOW_SDK_API_KEY;
    if (key) loadSdk().default.init({ apiKey: key });
  });

  test('programmatic init with an explicit key', async ({ page }) => {
    const { default: AccessFlowSDK } = loadSdk();
    AccessFlowSDK.init({ apiKey: process.env.ACCESSFLOW_SDK_API_KEY! });
    const sdk = new AccessFlowSDK(page);
    await page.goto('/emptyLinksFailures.html');
    expect(await sdk.audit()).toBeTruthy();
  });

  // Expected behaviour for a bad key is not in the README - confirm it from the ticket and
  // assert the exact error (message, status, etc.).
  test('invalid API key is rejected', async ({ page }) => {
    const { default: AccessFlowSDK } = loadSdk();
    AccessFlowSDK.init({ apiKey: 'invalid-key-for-qa' });
    const sdk = new AccessFlowSDK(page);
    await page.goto('/emptyLinksFailures.html');
    await expect(sdk.audit()).rejects.toThrow();
  });
});
