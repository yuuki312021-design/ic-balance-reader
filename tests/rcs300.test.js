const { test } = require('node:test');
const assert = require('node:assert/strict');
const { spawnSync } = require('node:child_process');
const path = require('node:path');

test('RC-S300 transport rejects malformed, wrong-system, and mismatched responses', { skip: process.platform !== 'win32' }, () => {
  const script = path.join(__dirname, 'rcs300-fixtures.ps1');
  const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', script], { encoding:'utf8', timeout:15000, windowsHide:true });
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout.trim(), 'fixtures-ok');
});
