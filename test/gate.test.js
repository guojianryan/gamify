const test = require('node:test');
const assert = require('node:assert/strict');
const Gate = require('../js/gate.js');

test('GOOGLE_SSO_ENABLED is off until restored', () => {
  assert.equal(Gate.GOOGLE_SSO_ENABLED, false);
});

test('ALLOWED_EMAIL_DOMAIN is the school Google domain', () => {
  assert.equal(Gate.ALLOWED_EMAIL_DOMAIN, 'learning.gsis.edu.hk');
});

test('isAllowedGoogleEmail accepts only the school domain', () => {
  assert.equal(Gate.isAllowedGoogleEmail('student@learning.gsis.edu.hk'), true);
  assert.equal(Gate.isAllowedGoogleEmail('student@LEARNING.GSIS.EDU.HK'), true);
  assert.equal(Gate.isAllowedGoogleEmail('student@gmail.com'), false);
  assert.equal(Gate.isAllowedGoogleEmail(''), false);
  assert.equal(Gate.isAllowedGoogleEmail(null), false);
});
