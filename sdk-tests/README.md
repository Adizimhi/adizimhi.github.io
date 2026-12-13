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
   Optional, for the Python comparison (AC-3852/3853 cross-language check):
   ```bash
   pip install -r python/requirements.txt
   pip install accessflow-sdk --index-url "https://_json_key_base64:${REGISTRY_INSTALL_TOKEN}@${PYTHON_REGISTRY_URL}/simple/"
   playwright install chromium
   ```
4. Run (`NODE_USE_ENV_PROXY=1` is only needed behind an HTTPS proxy, e.g. a cloud sandbox: Node's
   `fetch`, which the SDK uses for the API key check, ignores `HTTPS_PROXY` otherwise):
   ```bash
   export LOCAL_SITE=1     # serve this branch from disk: the fixtures are not on GitHub Pages yet
   npm test                # everything
   npm run test:smoke      # SDK basics + API key
   npm run test:rules      # one test per rule page on the site
   npm run test:errors     # SDK on 404 / empty / redirect pages
   npm run test:selenium   # SeleniumDriver adapter
   npm run report          # open the HTML report
   ```

`.env` and `.npmrc` are git-ignored. This repo is a public website, so never commit real values.

## AC-3701 / AC-3849: remediation fields in the SDK report

The epic [AC-3701](https://accessibe-org.atlassian.net/browse/AC-3701) adds remediation guidance to the
SDK JSON report, split into [AC-3852](https://accessibe-org.atlassian.net/browse/AC-3852) (rule level +
`includeRemediation`) and [AC-3853](https://accessibe-org.atlassian.net/browse/AC-3853) (element level +
release). The QA cycle is [AC-3849](https://accessibe-org.atlassian.net/browse/AC-3849).

```bash
npm run test:remediation            # includeRemediation: true
npm run test:remediation:default    # setting left out of the config (must behave like true)
npm run test:remediation:off        # includeRemediation: false
npm run check:summary               # final summary report (the one uploaded) has the fields too
npm run test:remediation:python     # Python SDK, same pages (needs the Python SDK installed)
npm run compare:languages           # Node vs Python report shape must be identical
```

Each `test:remediation*` run temporarily rewrites `accessflow.config.json` and restores it afterwards.
Every report is saved in `reports-out/<language>/` (git-ignored).

| Acceptance criterion | Covered by |
| --- | --- |
| Every rule violation has `issueDescription`, `howToFix.text`, `howToFix.codeExamples` (`[]` when none) | `lib/validate-report.js`, run on every report |
| `howToFix.text` has tags removed and entities decoded | validator |
| `includeRemediation: false` gives the old output (no new fields, all old fields present) | `test:remediation:off` |
| Default is on | `test:remediation:default` |
| Additive only: no existing field renamed/removed | validator (old rule and `selectorData` fields) |
| Every `selectorData` item has `issueResolution` with `sourceCode`, `suggestedFixedSourceCode` (string or `null`, never dropped) and `truncated` | validator |
| `sourceCode` equals the element's `HTML` when not truncated | validator |
| Suggested fix is set for rules that have one and actually changes the code | `fix types` test (+ `suggested-fixes.json` attachment with every before/after pair) |
| Epic example: empty `<svg viewBox="0 0 1024 1024">` gets an `aria-label` fix | `epic example` test |
| Large elements are truncated and flagged, JSON stays valid | `large elements` test, fixture `fixtures/large-elements.html` |
| Escaping (quotes, line breaks, unicode, script-like content) | `escaping` test, fixture `fixtures/escaping.html` |
| Report size on a page with many violations; rule text once per rule, not per element | `report size` test, fixture `fixtures/many-violations.html` (600 violations) - compare the size annotation between on and off |
| New fields also in the final uploaded report | `check:summary` (also runs in the CI workflow) |
| Same field names and shape in JS/TS, Python, Java | `compare:languages` (Node + Python; Java see below) |

`TRUNCATE_AT` is 1000 in SDK 1.4.0-dev: the auditor already cuts element HTML at 1000 characters, so
`sourceCode` equals the cut `HTML` and the validator checks that `truncated` is true exactly when it
reached 1000 characters.

The final summary report is written by the SDK's global teardown (wired in `playwright.config.ts`)
only when CI is detected, and then it is also uploaded.

### Manual checks (not automatable here)

- **Text matches the remediation panel:** `reports-out/node/rule-guidance.json` lists `issueDescription`
  and `howToFix` for every rule seen. Spot-check several rules against the panel, including the SVG rule.
- **Suggested fix matches the panel:** open the `fix types` test's `suggested-fixes.json` attachment in
  the HTML report and compare each `after` with the panel's "Suggested fixed source code". Only
  formatting may differ (quoting, whitespace, entities).
- **Java SDK:** run the same pages with the Java SDK (JUnit 5), save each `generateReport()` result as
  `reports-out/java/<page>.json`, then `npm run compare:languages`.
- **Upload still works** with the new fields: the CI run appears in the dashboard.
- **Release:** new SDK version on npm, PyPI and Maven; SDK docs and the help-center example JSON updated.
- **Analytics on upload:** SDK version + language, `includeRemediation` on/off, share of violations
  with a non-null `suggestedFixedSourceCode`.
- **MCP:** per the comment on AC-3701, check whether the MCP response needs the same fields and test it too.
- **issueId:** not in AC-3852/3853 (needs its own story per the epic comments). The `issueId` test only
  records whether it appears.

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
