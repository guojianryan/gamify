const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/hex-defender-logic.js');

function sequence(values) {
  let index = 0;
  return () => values[index++ % values.length];
}

test('hx pads uppercase hex; WAVES and TYPES are defined', () => {
  assert.equal(L.hx(11, 1), 'B');
  assert.equal(L.hx(183, 2), 'B7');
  assert.equal(L.hx(0, 2), '00');
  assert.equal(L.HEX.length, 16);
  assert.equal(L.WAVES.length, 5);
  assert.equal(L.BEST_KEY, 'hexdef-td-best');
  assert.equal(L.TYPES.bit.cost, 40);
  assert.equal(L.TYPES.byte.cost, 70);
  assert.equal(L.TYPES.frost.cost, 55);
  assert.equal(L.PATH.length, 9);
  assert.equal(L.SLOTS.length, 10);
});

test('waveInfo / stage and wcfg ramp difficulty', () => {
  assert.equal(L.waveInfo(0).d, 1);
  assert.equal(L.waveInfo(2).d, 2);
  assert.equal(L.stage(99).sub, L.WAVES[4].sub);
  const w0 = L.wcfg(0);
  const w2 = L.wcfg(2);
  const w4 = L.wcfg(4);
  assert.equal(w0.count, 7);
  assert.equal(w4.count, 15);
  // Wave 3+ (2-digit) keeps a wider spawn gap than early 1-digit waves.
  assert.ok(w2.gap > w0.gap);
  assert.ok(w4.gap >= 1.9);
  assert.ok(w2.gap > w4.gap);
  assert.ok(w0.trav > w4.trav);
  assert.ok(w4.hp > w0.hp);
});

test('makeBugQuestion and bugLabel respect wave kinds', () => {
  const dec = L.makeBugQuestion(0, sequence([0.7]));
  assert.equal(dec.kind, 'dec');
  assert.ok(dec.v >= 0 && dec.v < 16);
  assert.equal(dec.ans, L.hx(dec.v, 1));
  assert.equal(L.bugLabel(dec), String(dec.v));

  const bin = L.makeBugQuestion(1, sequence([0.5]));
  assert.equal(bin.kind, 'bin');
  assert.equal(L.bugLabel(bin), bin.v.toString(2).padStart(4, '0'));

  const byte = L.makeBugQuestion(2, sequence([0.1]));
  assert.equal(byte.kind, 'dec');
  assert.ok(byte.v >= 10 && byte.v < 100);
  assert.equal(String(byte.v).length, 2);
  assert.equal(byte.ans.length, 2);
  assert.equal(L.waveInfo(2).sub, 'decimal (10–99) → 2 hex digits');

  // Wave 3 must never show 1-digit or 3-digit decimals.
  for (let i = 0; i < 90; i += 1) {
    const q = L.makeBugQuestion(2, sequence([i / 90]));
    assert.ok(q.v >= 10 && q.v <= 99, `wave 3 value ${q.v}`);
    assert.equal(String(q.v).length, 2);
    assert.equal(q.ans, L.hx(q.v, 2));
  }

  const mix = L.makeBugQuestion(4, sequence([0.2, 0.4]));
  assert.ok(mix.kind === 'dec' || mix.kind === 'bin');
  assert.equal(mix.ans.length, 2);
});

test('candidates and pickTarget prefer highest path progress s', () => {
  const bugs = [
    { ans: 'A', s: 0.1, dead: false },
    { ans: 'B7', s: 0.4, dead: false },
    { ans: 'B1', s: 0.8, dead: false },
    { ans: 'C', s: 0.2, dead: true }
  ];
  assert.deepEqual(
    L.candidates(bugs, 'B').map((m) => m.ans).sort(),
    ['B1', 'B7']
  );
  assert.equal(L.pickTarget(bugs, 'B7').ans, 'B7');
  assert.equal(L.pickTarget(bugs, 'B1').s, 0.8);
  const same = [
    { ans: 'AA', s: 0.2, dead: false },
    { ans: 'AA', s: 0.9, dead: false }
  ];
  assert.equal(L.pickTarget(same, 'AA').s, 0.9);
  assert.equal(L.pickTarget(bugs, 'ZZ'), null);
});

test('scoreGain and gold bonuses', () => {
  assert.equal(L.scoreGain(1, 1, 0), Math.round(10 * 1.1));
  assert.ok(L.scoreGain(2, 10, 3) > L.scoreGain(1, 1, 0));
  assert.equal(L.goldZap(1), 8);
  assert.equal(L.goldZap(3), 10);
  assert.equal(L.goldWaveClear(2), 30);
  assert.equal(L.goldEarly(4.2), 10);
});

test('tstat scales with tower level; towers only slow', () => {
  const base = L.tstat({ type: 'bit', lv: 1 }, 100);
  const up = L.tstat({ type: 'bit', lv: 3 }, 100);
  assert.equal(base.dmg, undefined);
  assert.ok(up.rng > base.rng);
  assert.ok(up.rate > base.rate);
  assert.ok(up.slow < base.slow);
  assert.ok(base.slow > 0);
  const frost = L.tstat({ type: 'frost', lv: 1 }, 1);
  const byte = L.tstat({ type: 'byte', lv: 1 }, 100);
  assert.ok(frost.slow > 0);
  assert.ok(frost.slow < base.slow);
  assert.ok(byte.splash > 0);
  assert.ok(byte.slow > 0);
  assert.equal(L.TYPES.bit.dmg, undefined);
  assert.equal(L.TYPES.byte.dmg, undefined);
  assert.equal(L.TYPES.frost.dmg, undefined);
  assert.equal(L.upgradeCost('byte', 1), Math.round(70 * 0.75));
  assert.equal(L.sellRefund(100), 60);
});

test('createState matches TD start fields', () => {
  const s = L.createState(3);
  assert.equal(s.wave, 3);
  assert.equal(s.lives, 10);
  assert.equal(s.gold, 100 + 3 * 60);
  assert.equal(s.phase, 'build');
  assert.equal(s.breakT, 15);
  assert.equal(s.score, 0);
  assert.deepEqual(s.en, []);
  assert.deepEqual(s.towers, {});
  assert.equal(L.accuracy(8, 2), 80);
  assert.equal(L.accuracy(0, 0), 0);
});

test('best score round-trips through hexdef-td-best', () => {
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
  assert.equal(store.data[L.BEST_KEY], '900');
  assert.equal(L.readBest(store), 900);
});
