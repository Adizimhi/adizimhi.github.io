/**
 * Maps the rule names used on the site (index.html) to the SDK rule IDs that appear in
 * report.ruleViolations (e.g. "LINK_EMPTY", "IMG_MISSING_ALT").
 *
 * The SDK rule IDs are not listed in the SDK README. Fill this in once you see the IDs in a
 * real report (run `npm run test:rules` and look at the "ruleViolations" annotation of each test).
 * Rules with an entry here get strict checks in rules.spec.ts:
 *   - failure page: at least one of these IDs is reported
 *   - success page: none of these IDs is reported
 * Rules without an entry only get the generic checks.
 */
export const RULE_IDS: Record<string, string[]> = {
  // 'Empty Links': ['LINK_EMPTY'],
  // 'Color Contrast': ['CONTRAST_MINIMUM'],
  // 'Alt Text': ['IMG_MISSING_ALT'],
};

/** Strips " (Set 2)" etc. so every set of a rule shares one mapping. */
export function baseRuleName(name: string): string {
  return name.replace(/\s*\(Set \d+\)\s*$/, '');
}
