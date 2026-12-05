const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/bit-merge-logic.js');

function sequence(values) {
  let index = 0;
  return () => values[index++ % values.length];
}

test('binary formatting and popcount', () => {
  assert.equal(L.toBin(10, 4), '1010');
  assert.equal(L.toBin(77, 8), '0100 1101');
  assert.equal(L.pop(7), 3);
  assert.equal(L.pop(8), 1);
  assert.equal(L.idxOf(32), 5);
  assert.equal(L.GOAL, 15);
  assert.equal(L.LEVELS.length, 4);
  assert.equal(L.LEVELS[0].bits, 4);
  assert.equal(L.LEVELS[3].bin, true);
});

test('spawn fills empty cells with powers of two inside the bit width', () => {
  const tiles = Array(16).fill(0);
  const out = L.spawn(tiles, 4, 7, sequence([0, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8]));
  assert.equal(out.placed.length, 7);
  out.placed.forEach((i) => {
    assert.ok(out.tiles[i] > 0);
    assert.ok(out.tiles[i] <= 8);
    assert.equal(out.tiles[i] & (out.tiles[i] - 1), 0);
  });
});

test('solve finds the smallest subset that hits the order', () => {
  const tiles = [8, 0, 4, 0, 2, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  assert.deepEqual(L.solve(tiles, 13).sort((a, b) => a - b), [0, 2, 6]);
  assert.equal(L.solve(tiles, 99), null);
  assert.deepEqual(L.solve(tiles, 8), [0]);
});

test('makeOrder stays inside the level max and prefers multi-tile sums', () => {
  const tiles = [8, 4, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const order = L.makeOrder(tiles, 4, null, sequence([0.1, 0.2, 0.3, 0.4, 0.5]));
  assert.ok(order >= 1 && order <= 15);
  const again = L.makeOrder(tiles, 4, order, sequence([0.9, 0.1, 0.2, 0.3, 0.4]));
  assert.ok(again >= 1 && again <= 15);
});

test('swipe merges equals left and never past the max tile', () => {
  // 2 2 0 0 on first row → 4 0 0 0
  const tiles = [2, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0];
  const left = L.swipe(tiles, 0, 4);
  assert.equal(left.moved, true);
  assert.equal(left.tiles[0], 4);
  assert.equal(left.tiles[1], 0);
  assert.deepEqual(left.merged, [0]);

  // At nibble max tile is 8; two 8s do not merge into 16
  const capped = L.swipe([8, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], 0, 4);
  assert.equal(capped.tiles[0], 8);
  assert.equal(capped.tiles[1], 8);
  assert.deepEqual(capped.merged, []);
});

test('swipe up packs a column', () => {
  const tiles = Array(16).fill(0);
  tiles[4] = 2;
  tiles[12] = 2;
  const up = L.swipe(tiles, 2, 4);
  assert.equal(up.tiles[0], 4);
  assert.equal(up.tiles[4], 0);
  assert.equal(up.tiles[12], 0);
});

test('scoring rewards denser orders and perfect clears', () => {
  assert.equal(L.scoreGain(13, 1), 13 + 30);
  assert.equal(L.scoreGain(13, 2), Math.round((13 + 30) * 2));
  assert.equal(L.isPerfect(3, 13), true);
  assert.equal(L.isPerfect(2, 13), false);
  assert.equal(L.nextCombo(1, true), 1.25);
  assert.equal(L.nextCombo(2.9, true), 3);
  assert.equal(L.nextCombo(2, false), 1);
});

test('createLevel starts with seven tiles and a solvable order', () => {
  const level = L.createLevel(0, sequence([0.15, 0.25, 0.35, 0.45, 0.55, 0.65, 0.75, 0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]));
  assert.equal(level.level, 0);
  assert.equal(level.tiles.filter(Boolean).length, 7);
  assert.ok(L.solve(level.tiles, level.order));
  assert.equal(level.skips, 3);
  assert.equal(level.done, 0);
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
  L.writeBest(store, 420);
  assert.equal(L.readBest(store), 420);
});
