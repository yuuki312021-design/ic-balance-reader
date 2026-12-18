const { test, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { spawn } = require('node:child_process');
const path = require('node:path');
const child = spawn(process.execPath, [path.join(__dirname, '..', 'windows', 'server.js')], {stdio:['ignore','pipe','pipe']});
const address = new Promise((resolve, reject) => {
  child.stdout.once('data', data => resolve(new URL(data.toString().trim())));
  child.once('error', reject);
  child.once('exit', code => reject(new Error(`server exited: ${code}`)));
});
after(() => child.kill());
async function request(method, route, headers = {}, body) {
  const url = await address;
  return new Promise((resolve, reject) => {
    const req = http.request({hostname:'127.0.0.1', port:url.port, method, path:route, headers}, res => {
      let content=''; res.on('data', part => content += part); res.on('end', () => resolve({status:res.statusCode, headers:res.headers, body:content}));
    });
    req.on('error', reject); if (body) req.write(body); req.end();
  });
}
test('serves the real interface without a balance', async () => {
  const response = await request('GET', '/');
  assert.equal(response.status, 200); assert.match(response.body, /カードを読み取る/); assert.match(response.body, /id="amount">—/);
  assert.equal(response.headers['access-control-allow-origin'], undefined);
});
test('rejects foreign host and cross-site token requests', async () => {
  assert.equal((await request('GET','/',{host:'evil.example'})).status,403);
  assert.equal((await request('GET','/api/session',{'sec-fetch-site':'cross-site',origin:'https://evil.example'})).status,403);
  assert.equal((await request('GET','/api/session')).status,403);
});
test('requires same origin, session token, and fixed body', async () => {
  const url = await address;
  const session = JSON.parse((await request('GET','/api/session',{'sec-fetch-site':'same-origin'})).body);
  const base = {'sec-fetch-site':'same-origin',origin:url.origin,'content-type':'application/json','content-length':'2'};
  assert.equal((await request('POST','/api/read',base,'{}')).status,403);
  assert.equal((await request('POST','/api/read',{...base,'x-session-token':session.token,origin:'https://evil.example'},'{}')).status,403);
  assert.equal((await request('POST','/api/read',{...base,'x-session-token':session.token},'[]')).status,400);
  const result = await request('POST','/api/read',{...base,'x-session-token':session.token},'{}');
  assert.equal(result.status,200); assert.ok(['success','unsupported','no_reader','no_card','failure'].includes(JSON.parse(result.body).status));
  assert.equal(result.headers['cache-control'],'no-store');
  assert.deepEqual(Object.keys(JSON.parse(result.body)).filter(key => !['status','balance','history'].includes(key)),[]);
  assert.equal((await request('POST','/api/history',{...base,'x-session-token':session.token},'{}')).status,404);
  assert.equal((await request('POST','/api/read',{...base,'x-session-token':session.token,'content-length':'3'},'{ }')).status,403);
});
