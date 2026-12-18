const { spawnSync } = require('node:child_process');
const path = require('node:path');
const result = spawnSync('powershell.exe', ['-NoProfile', '-NonInteractive', '-File', path.join(__dirname, '..', 'windows', 'read-rcs300.ps1'), '-Diagnose'], { encoding: 'utf8', timeout: 15000, windowsHide: true });
const output = (result.stdout || '').trim();
if (result.error || result.status !== 0) console.log('process-error');
else if (/^success:\d{1,5}$/.test(output)) console.log('success-balance-redacted');
else if (/^(no_reader|no_card|unsupported|failure(:[a-z0-9]+)?)$/.test(output)) console.log(output);
else console.log('invalid-response');
