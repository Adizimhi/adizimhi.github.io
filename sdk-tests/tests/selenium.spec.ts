import { test, expect } from '@playwright/test';
import { Builder, WebDriver } from 'selenium-webdriver';
import * as chrome from 'selenium-webdriver/chrome';
import { loadSdk, requireSdkEnv, TestReport } from './helpers';

requireSdkEnv();

// Same check as the Playwright smoke test, through the SDK's SeleniumDriver adapter.
// Runs under the Playwright runner only to share config/reporting; the browser is driven by Selenium.

test('Selenium: audit + generateReport', async () => {
  const { AccessFlowSDK, SeleniumDriver } = loadSdk();
  const baseUrl = process.env.LOCAL_SITE === '1' ? `http://localhost:${process.env.LOCAL_PORT || 8089}` : process.env.BASE_URL || 'https://adizimhi.github.io';

  const options = new chrome.Options();
  options.addArguments('--headless=new', '--no-sandbox');
  if (process.env.CHROME_BIN) options.setBinaryPath(process.env.CHROME_BIN);
  const driver: WebDriver = await new Builder().forBrowser('chrome').setChromeOptions(options as chrome.Options).build();
  try {
    await driver.get(`${baseUrl}/emptyLinksFailures.html`);
    const sdk = new AccessFlowSDK(new SeleniumDriver(driver));
    const audits = await sdk.audit();
    const report: TestReport = await sdk.generateReport(audits);
    expect(report).toHaveProperty('numberOfIssuesFound');
  } finally {
    await driver.quit();
  }
});
