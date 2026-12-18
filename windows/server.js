const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { execFile } = require('node:child_process');
const { parseReadOutput } = require('./parse-output');
const html = fs.readFileSync(path.join(__dirname, '..', 'index.html'));
const token = crypto.randomBytes(32).toString('base64url');
let expectedHost;
let reading = false;
function reply(res, code, body, type = 'application/json; charset=utf-8') {
  res.writeHead(code, {'Content-Type': type, 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'none'", 'Referrer-Policy': 'no-referrer'});
  res.end(body);
}
function sameOrigin(req) {
  return req.headers.origin === `http://${expectedHost}` && req.headers['sec-fetch-site'] === 'same-origin';
}
function authenticated(value) {
  if (typeof value !== 'string') return false;
  const actual = Buffer.from(value);
  const expected = Buffer.from(token);
  return actual.length === expected.length && crypto.timingSafeEqual(actual, expected);
}
const server = http.createServer((req, res) => {
  if (req.headers.host !== expectedHost) return reply(res, 403, '{}');
  if (req.method === 'GET' && req.url === '/') return reply(res, 200, html, 'text/html; charset=utf-8');
  if (req.method === 'GET' && req.url === '/api/session') {
    if (req.headers['sec-fetch-site'] !== 'same-origin' || (req.headers.origin && !sameOrigin(req))) return reply(res, 403, '{}');
    return reply(res, 200, JSON.stringify({token}));
  }
  if (req.method === 'POST' && req.url === '/api/read') {
    if (!sameOrigin(req) || !authenticated(req.headers['x-session-token']) || req.headers['content-type'] !== 'application/json' || req.headers['content-length'] !== '2') return reply(res, 403, '{}');
    let body = '';
    req.on('data', chunk => { body += chunk; if (body.length > 2) req.destroy(); });
    req.on('end', () => {
      if (body !== '{}') return reply(res, 400, '{}');
      if (process.platform !== 'win32') return reply(res, 200, JSON.stringify({status:'unsupported'}));
      if (reading) return reply(res, 200, JSON.stringify({status:'failure'}));
      reading = true;
      const script = path.join(__dirname, 'read-rcs300.ps1');
      const executable = path.join(process.env.SystemRoot || 'C:\\Windows', 'System32', 'WindowsPowerShell', 'v1.0', 'powershell.exe');
      execFile(executable, ['-NoProfile', '-NonInteractive', '-File', script], {timeout: 15000, windowsHide: true, maxBuffer: 4096}, (error, stdout) => {
        reading = false;
        reply(res, 200, JSON.stringify(error ? {status:'failure'} : parseReadOutput(stdout)));
      });
    });
    return;
  }
  reply(res, 404, '{}');
});
server.listen(0, '127.0.0.1', () => {
  expectedHost = `127.0.0.1:${server.address().port}`;
  console.log(`http://${expectedHost}/`);
});
