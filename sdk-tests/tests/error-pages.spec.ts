import { test, expect } from '@playwright/test';
import { loadSdk, requireSdkEnv } from './helpers';

requireSdkEnv();

// How the SDK behaves on pages that are not normal: 404, empty, client-side redirect.
// Expected results are not in the README - confirm them from the ticket and tighten the asserts.
// Note: errors/ pages can be switched between healthy and broken (see scripts/toggle_errors.py
// in the repo root). These tests assume the broken state.

const cases = [
  { name: '404 page', path: '/errors/notFound01.html' },
  { name: 'zero-byte page', path: '/errors/emptyFile01.html' },
  { name: 'empty body', path: '/errors/emptyBody01.html' },
  { name: 'client-side redirect', path: '/errors/redirectInternal01.html' },
];

for (const c of cases) {
  test(`SDK on ${c.name}`, async ({ page }, testInfo) => {
    const { default: AccessFlowSDK } = loadSdk();
    const sdk = new AccessFlowSDK(page);

    const response = await page.goto(c.path);
    await page.waitForLoadState('load');
    testInfo.annotations.push({ type: 'status', description: String(response?.status()) }, { type: 'finalUrl', description: page.url() });

    // Must not hang or crash; record what it returns.
    const result = await sdk.audit().then(
      (audits: unknown) => ({ ok: true, audits }),
      (error: Error) => ({ ok: false, error: error.message }),
    );
    testInfo.annotations.push({ type: 'auditResult', description: JSON.stringify(result).slice(0, 500) });
    expect(result).toBeTruthy();
  });
}
