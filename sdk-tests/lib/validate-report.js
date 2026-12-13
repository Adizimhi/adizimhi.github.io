// Validates SDK report JSON against the AC-3701 spec (AC-3852 rule level + AC-3853 element level).
// Plain JS so both the Playwright tests and the CLI scripts (summary report, Python output) can use it.
// Returns a list of problems; empty list = valid.

// WCAGLevel is not listed: the SDK report omits it for rules whose level is "none" (summarizer).
const LEGACY_RULE_KEYS = ['description', 'name', 'severity', 'selectors', 'selectorData', 'WCAGLink'];
const LEGACY_ITEM_KEYS = ['selector', 'HTML', 'suggestionLabel', 'suggestionType'];
const SEVERITIES = ['extreme', 'high', 'medium', 'low'];

const isStr = (v) => typeof v === 'string';

/** Iterates every rule violation in either report shape: generateReport() (top-level ruleViolations) or the final report (pages.<url>.ruleViolations). */
function* ruleEntries(report) {
  if (report && report.ruleViolations) {
    for (const [id, rule] of Object.entries(report.ruleViolations)) yield { page: '(this test)', id, rule };
  }
  if (report && report.pages) {
    for (const [page, data] of Object.entries(report.pages)) {
      for (const [id, rule] of Object.entries((data && data.ruleViolations) || {})) yield { page, id, rule };
    }
  }
}

/**
 * @param {object} report
 * @param {{ remediation?: boolean, truncateAt?: number }} [opts]
 *   remediation: true (default) = new fields must be present; false = they must be absent (includeRemediation: false)
 *   truncateAt: the N from AC-3853, when known
 */
function validateReport(report, opts = {}) {
  const remediation = opts.remediation !== false;
  const truncateAt = opts.truncateAt;
  const problems = [];
  const p = (where, msg) => problems.push(`${where}: ${msg}`);

  // JSON must round-trip (escaping of HTML / line breaks).
  try {
    const again = JSON.parse(JSON.stringify(report));
    if (JSON.stringify(again) !== JSON.stringify(report)) p('report', 'does not round-trip through JSON');
  } catch (e) {
    p('report', `not serialisable as JSON: ${e.message}`);
  }

  for (const { page, id, rule } of ruleEntries(report)) {
    const at = `${page} ${id}`;
    for (const k of LEGACY_RULE_KEYS) if (!(k in rule)) p(at, `missing existing field "${k}" (must be additive only)`);
    if (rule.severity && !SEVERITIES.includes(rule.severity)) p(at, `unknown severity "${rule.severity}"`);

    if (remediation) {
      if (!isStr(rule.issueDescription) || !rule.issueDescription.trim()) p(at, 'issueDescription missing or empty');
      if (!rule.howToFix || typeof rule.howToFix !== 'object') {
        p(at, 'howToFix missing');
      } else {
        const { text, codeExamples } = rule.howToFix;
        if (!isStr(text) || !text.trim()) p(at, 'howToFix.text missing or empty');
        else {
          // Formatting markup only: guidance names tags as words ("replace <nav> with a <div>"), decoded from &lt;...&gt;.
          if (/<\/?(p|br|ul|ol|li|code|pre|strong|b|em|i|a)\b[^>]*>/i.test(text)) p(at, 'howToFix.text still contains HTML tags');
          if (/&(lt|gt|amp|quot|#\d+);/.test(text)) p(at, 'howToFix.text has undecoded HTML entities');
        }
        if (!Array.isArray(codeExamples)) p(at, 'howToFix.codeExamples is not an array (must be [] when none)');
        else codeExamples.forEach((c, i) => {
          if (!isStr(c) || !c.trim()) p(at, `howToFix.codeExamples[${i}] is empty or not a string`);
          else if (/&lt;|&gt;/.test(c)) p(at, `howToFix.codeExamples[${i}] has undecoded entities`);
        });
      }
    } else {
      for (const k of ['issueDescription', 'howToFix']) if (k in rule) p(at, `"${k}" present although includeRemediation is false`);
    }

    (rule.selectorData || []).forEach((item, i) => {
      const iat = `${at} selectorData[${i}]`;
      for (const k of LEGACY_ITEM_KEYS) if (!(k in item)) p(iat, `missing existing field "${k}"`);
      if (!remediation) {
        if ('issueResolution' in item) p(iat, '"issueResolution" present although includeRemediation is false');
        return;
      }
      const r = item.issueResolution;
      if (!r || typeof r !== 'object') return p(iat, 'issueResolution missing');
      if (!isStr(r.sourceCode)) p(iat, 'issueResolution.sourceCode missing');
      if (!('suggestedFixedSourceCode' in r)) p(iat, 'issueResolution.suggestedFixedSourceCode dropped (must be string or null)');
      else if (r.suggestedFixedSourceCode !== null && !isStr(r.suggestedFixedSourceCode)) p(iat, 'suggestedFixedSourceCode is neither string nor null');
      if (typeof r.truncated !== 'boolean') p(iat, 'issueResolution.truncated missing or not boolean');
      if (isStr(r.sourceCode) && r.truncated === false && isStr(item.HTML) && r.sourceCode !== item.HTML) p(iat, 'sourceCode differs from HTML although not truncated');
      if (truncateAt && isStr(r.sourceCode)) {
        // The auditor cuts element HTML at N, so a cut element arrives with exactly N chars: truncated <=> length >= N.
        if (r.sourceCode.length > truncateAt) p(iat, `sourceCode is ${r.sourceCode.length} chars (> N=${truncateAt})`);
        if (r.truncated && r.sourceCode.length < truncateAt) p(iat, `truncated=true but sourceCode is only ${r.sourceCode.length} chars (N=${truncateAt})`);
        if (!r.truncated && r.sourceCode.length >= truncateAt) p(iat, `sourceCode is ${r.sourceCode.length} chars (>= N=${truncateAt}) but truncated=false`);
      }
      if (isStr(r.suggestedFixedSourceCode) && r.suggestedFixedSourceCode === r.sourceCode) p(iat, 'suggestedFixedSourceCode is identical to sourceCode (fix not applied)');
    });
  }
  return problems;
}

/** Structural signature (key paths + types) used to compare reports across SDK languages. */
function shapeOf(value, path = '$', out = new Set()) {
  if (Array.isArray(value)) {
    out.add(`${path}:array`);
    value.forEach((v) => shapeOf(v, `${path}[]`, out));
  } else if (value && typeof value === 'object') {
    out.add(`${path}:object`);
    for (const [k, v] of Object.entries(value)) {
      // Rule IDs and page URLs are data, not schema.
      const key = /\.(ruleViolations|pages)$/.test(path) ? '*' : k;
      shapeOf(v, `${path}.${key}`, out);
    }
  } else {
    out.add(`${path}:${value === null ? 'null' : typeof value}`);
  }
  return out;
}

module.exports = { validateReport, ruleEntries, shapeOf, LEGACY_RULE_KEYS, LEGACY_ITEM_KEYS };
