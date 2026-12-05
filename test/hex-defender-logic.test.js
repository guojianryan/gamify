const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/hex-defender-logic.js');

function sequence(values) {
  let index = 0;
  return () => values[index++ % values.length];
}

test('hx pads uppercase hex to the requested width', () => {
  assert.equal(L.hx(11, 1), 'B');
  assert.equal(L.hx(183, 2), 'B7');
  assert.equal(L.hx(0, 2), '00');
  assert.equal(L.HEX.length, 16);
  assert.equal(L.GOAL, 10);
  assert.equal(L.WAVE_META.length, 5);
});

test('wave configs tighten fall speed and raise the meteor cap', () => {
  const w0 = L.cfg(0);
  const w4 = L.cfg(4);
  assert.ok(w0.fall > w4.fall);
  assert.ok(w0.gap > w4.gap);
  assert.equal(w0.max, 3);
  assert.equal(w4.max, 6);
  assert.equal(L.waveInfo(0).d, 1);
  assert.equal(L.waveInfo(2).d, 2);
  assert.equal(L.waveInfo(99).sub, L.WAVE_META[4].sub);
});

test('makeQuestion respects wave ranges and labels', () => {
  const dec = L.makeQuestion(0, sequence([0.7]));
  assert.equal(dec.kind, 'dec');
  assert.ok(dec.v >= 0 && dec.v < 16);
  assert.equal(dec.ans, L.hx(dec.v, 1));
  assert.equal(L.meteorLabel(dec), String(dec.v));

  const bin = L.makeQuestion(1, sequence([0.5]));
  assert.equal(bin.kind, 'bin');
  assert.equal(L.meteorLabel(bin), bin.v.toString(2).padStart(4, '0'));

  const byte = L.makeQuestion(2, sequence([0.1]));
  assert.equal(byte.kind, 'dec');
  assert.ok(byte.v >= 16 && byte.v < 256);
  assert.equal(byte.ans.length, 2);
});

test('candidates and pickTarget follow typed prefixes', () => {
  const mets = [
    { ans: 'A', y: 10, dead: false },
    { ans: 'B7', y: 40, dead: false },
    { ans: 'B1', y: 80, dead: false },
    { ans: 'C', y: 20, dead: true }
  ];
  assert.deepEqual(
    L.candidates(mets, 'B').map((m) => m.ans).sort(),
    ['B1', 'B7']
  );
  assert.equal(L.pickTarget(mets, 'B7').ans, 'B7');
  assert.equal(L.pickTarget(mets, 'B1').y, 80);
  assert.equal(L.pickTarget(mets, 'ZZ'), null);
});

test('scoring grows with digits, combo, and wave', () => {
  assert.equal(L.scoreGain(1, 1, 0), Math.round(10 * 1.1));
  assert.ok(L.scoreGain(2, 10, 3) > L.scoreGain(1, 1, 0));
});

test('afterKill advances the wave every GOAL clears', () => {
  const mid = L.afterKill({ kills: 5, wave: 0 });
  assert.equal(mid.kills, 6);
  assert.equal(mid.waveAdvanced, false);

  const up = L.afterKill({ kills: 9, wave: 1 });
  assert.equal(up.kills, 0);
  assert.equal(up.wave, 2);
  assert.equal(up.waveAdvanced, true);
});

test('createState and accuracy helpers', () => {
  const s = L.createState(3);
  assert.equal(s.wave, 3);
  assert.equal(s.shields, 3);
  assert.equal(s.score, 0);
  assert.equal(L.accuracy(8, 2), 80);
  assert.equal(L.accuracy(0, 0), 0);
});

test('best score round-trips through storage', () => {
  const store = {
    data: {},
    getItem(k) {
      return this.data[k] ?? null;
    },
    setItem(k, v) {
      this.data[k] = String(v);
    }
  };
  assert.equal(L.readBest(store), 0);
  L.writeBest(store, 900);
  assert.equal(L.readBest(store), 900);
});
