const { test } = require('node:test');
const assert = require('node:assert/strict');
const { parseReadOutput } = require('../windows/parse-output');

test('parses balance with history and keeps delta null when unknown', () => {
  const result = parseReadOutput('success:1000|20240510,fare,1000,-1000;20240509,charge,2000,x\r\n');
  assert.deepEqual(result, {status:'success', balance:1000, history:[
    {date:'2024-05-10', kind:'fare', balance:1000, delta:-1000},
    {date:'2024-05-09', kind:'charge', balance:2000, delta:null}]});
  assert.equal('id' in result || 'idm' in result, false);
});
test('balance-only and empty history are distinguished', () => {
  assert.deepEqual(parseReadOutput('success:5'), {status:'success', balance:5, history:null});
  assert.deepEqual(parseReadOutput('success:5|'), {status:'success', balance:5, history:[]});
});
test('known statuses pass through', () => {
  for (const status of ['no_reader', 'no_card', 'unsupported', 'failure']) assert.deepEqual(parseReadOutput(status), {status});
});
test('unexpected output is a failure', () => {
  const bad = ['', 'ok', 'failure:read', 'success:', 'success:65536', 'success:1|20240510,fare,1000', 'success:1|20241310,fare,1,1',
    'success:1|20240230,fare,1,1', 'success:1|19991231,fare,1,1', 'success:1|20240510,write,1,1', 'success:1|20240510,fare,70000,1',
    'success:1|20240510,fare,1,70000', 'success:1|20240510,fare,1,1;', 'success:1|20240510,fare,1,1|x', 'success:1\nextra',
    'success:1|' + Array(21).fill('20240510,fare,1,1').join(';'), 'success:1|20240510,fare,1,1;<script>', null, undefined, 5];
  for (const value of bad) assert.deepEqual(parseReadOutput(value), {status:'failure'}, String(value));
  assert.equal(parseReadOutput('success:1|' + Array(20).fill('20240510,fare,1,1').join(';')).history.length, 20);
});
