const test = require('node:test');
const assert = require('node:assert/strict');
const Gate = require('../js/gate.js');

test('PASS_HASH is SHA-256 of the class password', async () => {
  assert.equal(
    Gate.PASS_HASH,
    '967bfea313154dfde026e22bda012ad3ca4a015949a17531db1f39c2688eb00f'
  );
  assert.equal(await Gate.sha256Hex('gsisict'), Gate.PASS_HASH);
  assert.notEqual(await Gate.sha256Hex('wrong'), Gate.PASS_HASH);
});

test('checkPassword accepts only the class password', async () => {
  assert.equal(await Gate.checkPassword('gsisict'), true);
  assert.equal(await Gate.checkPassword('GSISICT'), false);
  assert.equal(await Gate.checkPassword(''), false);
});
