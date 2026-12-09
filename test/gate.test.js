const test = require('node:test');
const assert = require('node:assert/strict');
const Gate = require('../js/gate.js');

test('normalizeAnswer trims, lowercases, and collapses spaces', () => {
  assert.equal(Gate.normalizeAnswer('  Foo   BAR '), 'foo bar');
  assert.equal(Gate.normalizeAnswer(''), '');
});

test('QUESTIONS store only hex answer hashes', () => {
  assert.ok(Gate.QUESTIONS.length >= 1);
  for (const question of Gate.QUESTIONS) {
    assert.equal(typeof question.prompt, 'string');
    assert.ok(question.prompt.length > 0);
    assert.ok(Array.isArray(question.hashes));
    assert.ok(question.hashes.length >= 1);
    for (const hash of question.hashes) {
      assert.match(hash, /^[0-9a-f]{64}$/);
    }
  }
});

test('checkAnswer accepts matching case-insensitive input for a sample question', async () => {
  const sample = 'ProbeValue';
  const hash = await Gate.sha256Hex(Gate.normalizeAnswer(sample));
  const fake = { prompt: 'probe', hashes: [hash] };
  assert.equal(await Gate.checkAnswer(fake, '  probevalue '), true);
  assert.equal(await Gate.checkAnswer(fake, 'PROBEVALUE'), true);
  assert.equal(await Gate.checkAnswer(fake, 'wrong'), false);
  assert.equal(await Gate.checkAnswer(fake, ''), false);
});

test('checkAnswer rejects wrong answers for every real question', async () => {
  for (const question of Gate.QUESTIONS) {
    assert.equal(await Gate.checkAnswer(question, 'not-a-valid-answer'), false);
  }
});
