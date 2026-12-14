# accessFlow MCP tests

QA for the accessFlow MCP server (`accessflow-mcp-server` on npm), run over stdio against a test env.
Current scope: [AC-3946](https://accessibe-org.atlassian.net/browse/AC-3946) section 9, manual audit
findings (Qase 1766 "Get Manual Audit Findings", 1767 "Get Manual Audit Finding").

```bash
cd mcp-tests
cp .env.example .env    # fill in the token
npm install
npm test                # tests/manual-audit.test.js; known gaps are marked TODO
node client.js          # list the tools and their schemas
node client.js getMostUrgentIssues '{"auditSource":"MANUAL"}'
node client.js getIssueRemediation '{"auditSource":"MANUAL","issueDisplayName":"<displayName>"}'
node dump-manual.js     # QA workaround: fetch every manual finding to results/manual-findings.json
```

Behind an HTTPS proxy the client sets `NODE_USE_ENV_PROXY=1` for the server. The tests need a manual
audit uploaded for `DOMAIN`. Responses are saved in `results/` (git-ignored).

To try another build, change the `accessflow-mcp-server` version in `package.json` and `npm install`.
