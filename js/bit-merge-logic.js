// Pure rules for Bit Merge: fill an order by tapping power-of-two tiles,
// and swipe to slide/merge equals (2048-style) within the current bit width.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.BitMergeLogic = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var LEVELS = Object.freeze([
    Object.freeze({ name: 'Nibble', bits: 4, bin: false, desc: 'Orders 1–15 with tiles 1, 2, 4, 8.' }),
    Object.freeze({ name: 'Six bits', bits: 6, bin: false, desc: 'Orders up to 63. Tiles up to 32.' }),
    Object.freeze({ name: 'Byte', bits: 8, bin: false, desc: 'Orders up to 255. The full byte.' }),
    Object.freeze({ name: 'Reverse', bits: 8, bin: true, desc: 'Orders arrive in binary. Build the value.' })
  ]);

  var GOAL = 15;
  var BOARD = 16;
  var COLORS = Object.freeze([
    '#2a2622',
    '#3a2d25',
    '#4a3226',
    '#5c3a2b',
    '#7a4330',
    '#964632',
    '#b9553d',
    '#d4614a'
  ]);
  var BEST_KEY = 'bm-best';

  function toBin(value, n) {
    var width = typeof n === 'number' ? n : 8;
    var s = Number(value).toString(2).padStart(width, '0');
    return width === 8 ? s.slice(0, 4) + ' ' + s.slice(4) : s;
  }

  function pop(value) {
    return Number(value).toString(2).split('1').length - 1;
  }

  function idxOf(value) {
    return Math.log2(value);
  }

  function empties(tiles) {
    return tiles.map(function (v, i) {
      return v ? -1 : i;
    }).filter(function (i) {
      return i >= 0;
    });
  }

  function randomPick(list, random) {
    var r = typeof random === 'function' ? random() : Math.random();
    return list[Math.floor(r * list.length) % list.length];
  }

  // Weighted toward small powers of two; never above the level's max tile.
  function spawnValue(bitWidth, random) {
    var weights = [];
    var total = 0;
    var x;
    for (x = 0; x < bitWidth; x += 1) {
      total += bitWidth - x;
      weights.push(total);
    }
    var r = (typeof random === 'function' ? random() : Math.random()) * total;
    var i = weights.findIndex(function (c) {
      return r < c;
    });
    return Math.pow(2, i < 0 ? 0 : i);
  }

  function spawn(tiles, bitWidth, count, random) {
    var next = tiles.slice();
    var placed = [];
    var k;
    for (k = 0; k < count; k += 1) {
      var open = empties(next);
      if (!open.length) break;
      var i = randomPick(open, random);
      next[i] = spawnValue(bitWidth, random);
      placed.push(i);
    }
    return { tiles: next, placed: placed };
  }

  function makeOrder(tiles, bitWidth, exclude, random) {
    var occ = tiles.map(function (v, i) {
      return v ? i : -1;
    }).filter(function (i) {
      return i >= 0;
    });
    var max = Math.pow(2, bitWidth) - 1;
    var attempt;
    for (attempt = 0; attempt < 80; attempt += 1) {
      var shuffled = occ.slice().sort(function () {
        var r = typeof random === 'function' ? random() : Math.random();
        return r - 0.5;
      });
      var k = Math.min(occ.length, 2 + Math.floor((typeof random === 'function' ? random() : Math.random()) * 3));
      var sum = 0;
      var j;
      for (j = 0; j < k; j += 1) sum += tiles[shuffled[j]];
      if (sum > 0 && sum <= max && sum !== exclude && (occ.length < 2 || k > 1)) {
        return sum;
      }
    }
    return occ.length ? tiles[occ[0]] : 1;
  }

  // Smallest subset of occupied tile indices that sums to target.
  function solve(tiles, target) {
    var occ = tiles.map(function (v, i) {
      return v ? i : -1;
    }).filter(function (i) {
      return i >= 0;
    });
    var bestMask = null;
    var bestCount = 99;
    var m;
    for (m = 1; m < (1 << occ.length); m += 1) {
      var sum = 0;
      var count = 0;
      var j;
      for (j = 0; j < occ.length; j += 1) {
        if ((m >> j) & 1) {
          sum += tiles[occ[j]];
          count += 1;
          if (sum > target) break;
        }
      }
      if (sum === target && count < bestCount) {
        bestCount = count;
        bestMask = m;
      }
    }
    if (bestMask === null) return null;
    return occ.filter(function (_, j) {
      return (bestMask >> j) & 1;
    });
  }

  function line(k, dir) {
    var out = [];
    var j;
    for (j = 0; j < 4; j += 1) {
      var r;
      var c;
      if (dir < 2) {
        r = k;
        c = dir ? 3 - j : j;
      } else {
        c = k;
        r = dir === 3 ? 3 - j : j;
      }
      out.push(r * 4 + c);
    }
    return out;
  }

  // dir: 0 left, 1 right, 2 up, 3 down. Merges equal tiles up to 2^(bits-1).
  function swipe(tiles, dir, bitWidth) {
    var before = tiles.slice();
    var next = tiles.slice();
    var moved = false;
    var merged = [];
    var moves = [];
    var max = Math.pow(2, bitWidth - 1);
    var k;
    for (k = 0; k < 4; k += 1) {
      var idx = line(k, dir);
      var src = idx.filter(function (i) {
        return next[i];
      });
      var vals = src.map(function (i) {
        return next[i];
      });
      var res = [];
      var j;
      for (j = 0; j < vals.length; j += 1) {
        var to = idx[res.length];
        if (vals[j] === vals[j + 1] && vals[j] < max) {
          res.push(vals[j] * 2);
          merged.push(to);
          moves.push({ to: to, from: src[j], ghost: src[j + 1] });
          j += 1;
        } else {
          res.push(vals[j]);
          moves.push({ to: to, from: src[j] });
        }
      }
      idx.forEach(function (i, rowIndex) {
        var v = res[rowIndex] || 0;
        if (next[i] !== v) moved = true;
        next[i] = v;
      });
    }
    if (!moved) {
      return { tiles: before, moved: false, merged: [], moves: [] };
    }
    return { tiles: next, moved: true, merged: merged, moves: moves };
  }

  function scoreGain(order, combo) {
    return Math.round((order + 10 * pop(order)) * combo);
  }

  function nextCombo(combo, perfect) {
    if (!perfect) return 1;
    return Math.min(3, combo + 0.25);
  }

  function isPerfect(selectedCount, order) {
    return selectedCount === pop(order);
  }

  function createLevel(levelIndex, random) {
    var L = Math.max(0, Math.min(LEVELS.length - 1, levelIndex | 0));
    var bitWidth = LEVELS[L].bits;
    var tiles = Array(BOARD).fill(0);
    var spawned = spawn(tiles, bitWidth, 7, random);
    tiles = spawned.tiles;
    var order = makeOrder(tiles, bitWidth, null, random);
    var nextO = makeOrder(tiles, bitWidth, order, random);
    return {
      level: L,
      tiles: tiles,
      order: order,
      nextO: nextO,
      score: 0,
      combo: 1,
      done: 0,
      skips: 3,
      hist: []
    };
  }

  function readBest(storage) {
    try {
      var raw = storage && storage.getItem ? storage.getItem(BEST_KEY) : null;
      var n = Number(JSON.parse(raw || '0'));
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch (error) {
      return 0;
    }
  }

  function writeBest(storage, score) {
    try {
      if (storage && storage.setItem) storage.setItem(BEST_KEY, String(Math.floor(score)));
    } catch (error) {
      /* ignore */
    }
  }

  return {
    LEVELS: LEVELS,
    GOAL: GOAL,
    BOARD: BOARD,
    COLORS: COLORS,
    BEST_KEY: BEST_KEY,
    toBin: toBin,
    pop: pop,
    idxOf: idxOf,
    empties: empties,
    spawn: spawn,
    spawnValue: spawnValue,
    makeOrder: makeOrder,
    solve: solve,
    line: line,
    swipe: swipe,
    scoreGain: scoreGain,
    nextCombo: nextCombo,
    isPerfect: isPerfect,
    createLevel: createLevel,
    readBest: readBest,
    writeBest: writeBest
  };
});
