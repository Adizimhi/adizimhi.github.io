# AccessFlow SDK tests

QA test project for the AccessFlow SDK (JavaScript/TypeScript + Playwright, plus one Selenium check).
It runs the SDK against the rule pages of this site (`adizimhi.github.io`).

Everything is in place except the environment values. Until they are filled in, every test is
**skipped** (not failed) with a message saying what is missing.

## When the environment is up

1. Get from the AccessFlow team / the environment:
   - `NPM_REGISTRY_URL` - npm registry, **without** `https://` (e.g. `us-east1-npm.pkg.dev/PROJECT/REPO`)
   - `NPM_INSTALL_TOKEN` - registry install token, **double** base64-encoded for npm
   - `ACCESSFLOW_SDK_API_KEY` - SDK API key for the project
2. Fill them in:
   ```bash
   cd sdk-tests
   cp .env.example .env    # then edit .env
   ```
3. Install:
   ```bash
   npm run setup:npmrc     # writes .npmrc from .env
   npm install
   npm run install:sdk     # installs @acsbe/accessflow-sdk from the private registry
   npx playwright install chromium
   ```
4. Run:
   ```bash
   npm test                # everything
   npm run test:smoke      # SDK basics + API key
   npm run test:rules      # one test per rule page on the site
   npm run test:errors     # SDK on 404 / empty / redirect pages
   npm run test:selenium   # SeleniumDriver adapter
   npm run report          # open the HTML report
   ```

`.env` and `.npmrc` are git-ignored. This repo is a public website, so never commit real values.

## What is covered

| File | What it checks |
| --- | --- |
| `tests/smoke.spec.ts` | `audit()` works with the key from the environment; `generateReport()` has the documented shape (`numberOfIssuesFound`, `ruleViolations`, severity, selectors); several audits in one test; re-audit after DOM changes; `AccessFlowSDK.init({ apiKey })`; invalid key is rejected |
| `tests/rules.spec.ts` | One test per success/failure page listed in `../index.html` (110 pages). Failure pages must report issues. Each test records the issue counts and rule IDs it found |
| `tests/error-pages.spec.ts` | SDK on a 404, a zero-byte page, an empty body and a client-side redirect: must not hang or crash; records what it returns |
| `tests/selenium.spec.ts` | `audit()` + `generateReport()` through `SeleniumDriver` |
| `accessflow.config.json` | Thresholds set very high so the intentional failure pages don't fail the run. Change it to test threshold enforcement (see below) |

## To fill in later

- **`tests/ruleIds.ts`** - map each site rule (e.g. `Empty Links`) to its SDK rule IDs (e.g. `LINK_EMPTY`).
  The README doesn't list them. After the first `npm run test:rules`, open the report: every test has a
  `ruleViolations` annotation with the IDs found. Once a rule is mapped, its failure pages must report
  that ID and its success pages must not.
- **Invalid API key** (`smoke.spec.ts`) and **error pages** (`error-pages.spec.ts`): the expected
  behaviour isn't in the README. Tighten the asserts from the Jira tickets.
- **Jira AC-3701 / AC-3853**: add any scenarios from the tickets that are not covered above.

## Manual scenarios (from the SDK README)

- **Thresholds:** set e.g. `"high": 0` and `"localCheck": true` in `accessflow.config.json`, run
  `npm run test:rules` locally - the run must exit with an error and print issue counts. With
  `"localCheck": false` the same run must pass locally.
- **CI upload to the dashboard:** run the GitHub Actions workflow *AccessFlow SDK tests*
  (Actions tab > Run workflow). It needs repository secrets `NPM_REGISTRY_URL`, `NPM_INSTALL_TOKEN`
  and `ACCESSFLOW_SDK_API_KEY`. Check that the report appears in the AccessFlow dashboard with
  `ciInfo`, per-page results and totals matching the run.
- **Python / Java SDKs:** not set up here; the same pages and checks apply.

## Notes

- The SDK README says to use `ubuntu-22.04` in CI (Ubuntu 24.04 breaks the Playwright browser
  install); the workflow does that.
- The `errors/` pages can be toggled between healthy and broken with `scripts/toggle_errors.py`
  in the repo root; `test:errors` assumes they are broken.
- `BASE_URL` in `.env` changes the site under test (default `https://adizimhi.github.io`).
