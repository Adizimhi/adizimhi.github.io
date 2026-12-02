#!/usr/bin/env node
// Runs a command with accessflow.config.json temporarily set to a given includeRemediation value,
// then restores the original file.
//   node scripts/run-with-config.js default|on|off -- <command...>
// default = setting left out of the file (must behave like true).
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');

const [mode, sep, ...cmd] = process.argv.slice(2);
if (!['default', 'on', 'off'].includes(mode) || sep !== '--' || !cmd.length) {
  console.error('usage: node scripts/run-with-config.js default|on|off -- <command...>');
  process.exit(2);
}
const file = path.join(__dirname, '..', 'accessflow.config.json');
const original = fs.readFileSync(file, 'utf8');
const config = JSON.parse(original);
delete config.includeRemediation;
if (mode !== 'default') config.includeRemediation = mode === 'on';
fs.writeFileSync(file, JSON.stringify(config, null, 2) + '\n');
console.log(`accessflow.config.json -> includeRemediation: ${mode === 'default' ? '(not set)' : config.includeRemediation}`);

let status = 1;
try {
  const r = spawnSync(cmd[0], cmd.slice(1), {
    stdio: 'inherit',
    shell: process.platform === 'win32',
    env: { ...process.env, REMEDIATION: mode === 'off' ? 'off' : 'on' },
  });
  status = r.status ?? 1;
} finally {
  fs.writeFileSync(file, original);
}
process.exit(status);
