const {test} = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const swift = fs.readFileSync(path.join(__dirname,'..','ios','BalanceViewController.swift'),'utf8');
test('Swift source contains the selected-system and active-request guards', () => {
  assert.ok((swift.match(/tag\.currentSystemCode == Data\(\[0x00, 0x03\]\)/g) || []).length >= 3);
  assert.ok(swift.indexOf('tag.currentSystemCode == Data([0x00, 0x03])') < swift.indexOf('readWithoutEncryption'));
  assert.ok((swift.match(/isActive\(session: session, requestID: id\)/g) || []).length >= 2);
  assert.match(swift,/self\.session === session && self\.requestID == requestID/);
  assert.match(swift,/\["requestId": requestID, "status": status\]/);
  assert.match(swift,/readerSessionInvalidationErrorUserCanceled/);
});
