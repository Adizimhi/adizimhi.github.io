import * as fs from 'fs';
import * as path from 'path';
import { test } from '@playwright/test';

export type Severity = 'extreme' | 'high' | 'medium' | 'low';
export type IssueCounts = Partial<Record<Severity, number>>;

export interface SelectorData {
  selector: string;
  HTML: string;
  suggestionLabel?: string;
  suggestionType?: string;
  /** AC-3853 */
  issueResolution?: { sourceCode: string; suggestedFixedSourceCode: string | null; truncated: boolean };
  /** AC-3701 - separate story, not expected locally */
  issueId?: string | null;
}

export interface RuleViolation {
  description?: string;
  name?: string;
  severity?: Severity;
  selectors?: string[];
  selectorData?: SelectorData[];
  WCAGLevel?: string;
  WCAGLink?: string;
  /** AC-3852 */
  issueDescription?: string;
  /** AC-3852 */
  howToFix?: { text: string; codeExamples: string[] };
}

/** Shape of sdk.generateReport(audits) for the current test, per the SDK README. */
export interface TestReport {
  numberOfIssuesFound: IssueCounts;
  ruleViolations: Record<string, RuleViolation>;
}

export const SEVERITIES: Severity[] = ['extreme', 'high', 'medium', 'low'];

export function totalIssues(counts: IssueCounts | undefined): number {
  return SEVERITIES.reduce((sum, s) => sum + (counts?.[s] ?? 0), 0);
}

/**
 * Call at the top of a spec file: skips every test in it (before any browser starts) until the
 * environment values are filled in.
 */
export function requireSdkEnv(): void {
  test.skip(!process.env.ACCESSFLOW_SDK_API_KEY, 'ACCESSFLOW_SDK_API_KEY is not set - fill in sdk-tests/.env when the environment is up');
}

/** Loads the SDK lazily so the project still loads (and other files type-check) before it is installed. */
export function loadSdk(): any {
  try {
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    return require('@acsbe/accessflow-sdk');
  } catch {
    test.skip(true, '@acsbe/accessflow-sdk is not installed - run: npm run setup:npmrc && npm run install:sdk');
  }
}

export interface RulePage {
  rule: string;
  type: 'success' | 'failure';
  file: string;
}

/** Reads the rule list straight from the site's index.html, so new rules are picked up automatically. */
export function rulePages(): RulePage[] {
  const index = fs.readFileSync(path.join(__dirname, '..', '..', 'index.html'), 'utf8');
  const pages: RulePage[] = [];
  const entry = /\{\s*name:\s*'([^']+)'([^}]*)\}/g;
  let m: RegExpExecArray | null;
  while ((m = entry.exec(index))) {
    const [, rule, rest] = m;
    const success = /success:\s*'([^']+)'/.exec(rest);
    const failure = /failure:\s*'([^']+)'/.exec(rest);
    if (success) pages.push({ rule, type: 'success', file: success[1] });
    if (failure) pages.push({ rule, type: 'failure', file: failure[1] });
  }
  return pages;
}
