const test = require('node:test');
const assert = require('node:assert/strict');
const L = require('../js/logic-heist-logic.js');

function sequence(values) {
  let index = 0;
  return () => values[index++ % values.length];
}

test('gate primitives and truth rows', () => {
  assert.equal(L.F.AND(1, 1), 1);
  assert.equal(L.F.OR(0, 1), 1);
  assert.equal(L.F.XOR(1, 1), 0);
  assert.equal(L.F.NAND(1, 1), 0);
  assert.equal(L.F.NOR(0, 0), 1);
  assert.equal(L.F.XNOR(1, 1), 1);
  assert.equal(L.F.NOT(0), 1);
  assert.deepEqual(L.rows(2), [
    [0, 0],
    [0, 1],
    [1, 0],
    [1, 1]
  ]);
  assert.equal(L.LEVELS.length, 12);
});

test('Front Door opens only when both switches are on', () => {
  const level = L.cloneLevel(L.LEVELS[0]);
  assert.equal(L.isCracked(level, [0, 0]), false);
  assert.equal(L.isCracked(level, [1, 0]), false);
  assert.equal(L.isCracked(level, [1, 1]), true);
  assert.equal(L.minToggles(level, [0, 0]), 2);
});

test('Either Window needs OR without flipping A into the alarm', () => {
  const level = L.cloneLevel(L.LEVELS[1]);
  assert.equal(L.isCracked(level, [1, 0]), false);
  assert.equal(L.isCracked(level, [0, 1]), true);
  assert.equal(L.minToggles(level, [0, 0]), 1);
});

test('repair vault Missing Chip matches XOR', () => {
  const level = L.cloneLevel(L.LEVELS[7]);
  assert.equal(L.tableMatches(level), false);
  level.gates[0].t = 'XOR';
  assert.equal(L.tableMatches(level), true);
  assert.deepEqual(level.target, [0, 1, 1, 0]);
});

test('star scoring for crack and repair', () => {
  assert.equal(L.starCrack(2, 0, 2), 3);
  assert.equal(L.starCrack(4, 0, 2), 2);
  assert.equal(L.starCrack(9, 0, 2), 1);
  assert.equal(L.starCrack(3, 1, 2), 2);
  assert.equal(L.starRepair(1), 3);
  assert.equal(L.starRepair(2), 2);
  assert.equal(L.starRepair(5), 1);
});

test('nextChip cycles the repair choices', () => {
  assert.equal(L.nextChip('?'), 'AND');
  assert.equal(L.nextChip('AND'), 'OR');
  assert.equal(L.nextChip('XNOR'), 'AND');
});

test('genRush returns a solvable crack vault that starts closed', () => {
  const level = L.genRush(0, sequence([0.1, 0.2, 0.3, 0.4, 0.5, 0.6, 0.7, 0.8, 0.9]));
  assert.equal(level.mode, 'crack');
  assert.ok(level.gates.length >= 1);
  const z = Array(level.inp.length).fill(0);
  assert.equal(L.isCracked(level, z), false);
  assert.ok(L.minToggles(level, z) >= 1);
});

test('progress and rush best round-trip through storage', () => {
  const store = {
    data: {},
    getItem(k) {
      return this.data[k] ?? null;
    },
    setItem(k, v) {
      this.data[k] = String(v);
    }
  };
  assert.deepEqual(L.readProg(store), {});
  L.writeProg(store, { 0: 3, 1: 2 });
  assert.deepEqual(L.readProg(store), { 0: 3, 1: 2 });
  assert.equal(L.readRushBest(store), 0);
  L.writeRushBest(store, 7);
  assert.equal(L.readRushBest(store), 7);
});
