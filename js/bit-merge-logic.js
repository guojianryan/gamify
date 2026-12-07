// Pure rules for Bit Merge: fill an order with one power-of-two tile per set bit
// (9 → 8+1), and swipe to merge equals (2048-style) within the current bit width.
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

  // Strongly weighted toward small powers of two so bigger bits must be merged.
  function spawnValue(bitWidth, random) {
    var weights = [];
    var total = 0;
    var x;
    for (x = 0; x < bitWidth; x += 1) {
      // Quadratic bias: 1s and 2s show up far more than the top tile.
      var w = (bitWidth - x) * (bitWidth - x);
      total += w;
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

  // Bit-cover of selected power-of-two tiles. Overlap means two tiles share a bit
  // (e.g. 4+4) — that is not a valid binary fill.
  function bitCover(tiles, indices) {
    var bits = 0;
    var overlap = false;
    var i;
    for (i = 0; i < indices.length; i += 1) {
      var v = tiles[indices[i]];
      if (!v) continue;
      if (v & (v - 1)) {
        overlap = true;
        continue;
      }
      if (bits & v) overlap = true;
      bits |= v;
    }
    return { bits: bits, overlap: overlap };
  }

  function matchesOrder(tiles, indices, order) {
    var cover = bitCover(tiles, indices);
    return !cover.overlap && cover.bits === order;
  }

  // Count how many tiles of each power of two are on the board.
  function tileCounts(tiles, bitWidth) {
    var counts = Array(bitWidth).fill(0);
    var i;
    for (i = 0; i < tiles.length; i += 1) {
      var v = tiles[i];
      if (!v || v & (v - 1)) continue;
      var ix = Math.log2(v) | 0;
      if (ix >= 0 && ix < bitWidth) counts[ix] += 1;
    }
    return counts;
  }

  // Pull one 2^i off the counts, merging two lower tiles when needed.
  function consumeBit(counts, i) {
    if (counts[i] > 0) {
      counts[i] -= 1;
      return true;
    }
    if (i === 0) return false;
    if (!consumeBit(counts, i - 1)) return false;
    if (!consumeBit(counts, i - 1)) return false;
    return true;
  }

  // True when the order's bits can be formed after enough equal-tile merges.
  function canBuildOrder(tiles, order, bitWidth) {
    var o = order | 0;
    if (o < 1) return false;
    var width = bitWidth | 0;
    var max = Math.pow(2, width) - 1;
    if (o > max) return false;
    var counts = tileCounts(tiles, width);
    var i;
    for (i = width - 1; i >= 0; i -= 1) {
      if (!(o & (1 << i))) continue;
      if (!consumeBit(counts, i)) return false;
    }
    return true;
  }

  function hasTile(tiles, value) {
    var i;
    for (i = 0; i < tiles.length; i += 1) {
      if (tiles[i] === value) return true;
    }
    return false;
  }

  // Bits you can form now: ready (tile already there) vs merge (need equals first).
  function reachableBits(tiles, bitWidth) {
    var ready = [];
    var merge = [];
    var i;
    for (i = 0; i < bitWidth; i += 1) {
      var p = 1 << i;
      if (!canBuildOrder(tiles, p, bitWidth)) continue;
      if (hasTile(tiles, p)) ready.push(p);
      else merge.push(p);
    }
    return { ready: ready, merge: merge };
  }

  // Orders must be merge-reachable, and prefer ones that still need a merge
  // (so the board does not always hand you every bit ready-made).
  // Pass options.ready = true (e.g. after Skip) to require an order solvable
  // with the tiles already on screen — no merge required.
  function makeOrder(tiles, bitWidth, exclude, random, options) {
    var wantReady = !!(options && options.ready);
    var max = Math.pow(2, bitWidth) - 1;
    var rand = function () {
      return typeof random === 'function' ? random() : Math.random();
    };
    var bits = reachableBits(tiles, bitWidth);
    var pool = bits.ready.concat(bits.merge);
    if (!pool.length) return 1;

    function pick(list) {
      return list[(rand() * list.length) | 0];
    }

    function tryCompose(required, extras, requireSolve) {
      var order = required;
      var i;
      for (i = 0; i < extras.length; i += 1) {
        var next = order | extras[i];
        if (next === exclude || next > max) continue;
        if (requireSolve) {
          if (solve(tiles, next)) order = next;
        } else if (canBuildOrder(tiles, next, bitWidth)) {
          order = next;
        }
      }
      if (!order || order === exclude) return 0;
      if (requireSolve) return solve(tiles, order) ? order : 0;
      if (!canBuildOrder(tiles, order, bitWidth)) return 0;
      return order;
    }

    var attempt;
    if (wantReady) {
      if (!bits.ready.length) return bits.merge[0] || pool[0] || 1;
      for (attempt = 0; attempt < 60; attempt += 1) {
        var readyBase = pick(bits.ready);
        var readyMore = [];
        var readyN = bits.ready.length >= 2 ? 1 + ((rand() * 2) | 0) : 0;
        var readyG = 0;
        while (readyMore.length < readyN && readyG < 16) {
          readyG += 1;
          var readyBit = pick(bits.ready);
          if (readyBit !== readyBase && readyMore.indexOf(readyBit) < 0) {
            readyMore.push(readyBit);
          }
        }
        var solvable = tryCompose(readyBase, readyMore, true);
        if (solvable) return solvable;
      }
      for (attempt = 0; attempt < bits.ready.length; attempt += 1) {
        var single = bits.ready[attempt];
        if (single !== exclude && solve(tiles, single)) return single;
      }
      return bits.ready[0];
    }

    // Prefer anchoring on a bit that is not on the board yet.
    if (bits.merge.length) {
      for (attempt = 0; attempt < 48; attempt += 1) {
        var anchor = pick(bits.merge);
        var extraCount = (rand() * 3) | 0;
        var extras = [];
        var guard = 0;
        while (extras.length < extraCount && guard < 16) {
          guard += 1;
          var add = pick(pool);
          if (add !== anchor && extras.indexOf(add) < 0) extras.push(add);
        }
        var merged = tryCompose(anchor, extras, false);
        if (merged && !solve(tiles, merged)) return merged;
      }
      // Single merge-up bit is still a good order.
      for (attempt = 0; attempt < bits.merge.length; attempt += 1) {
        var only = bits.merge[attempt];
        if (only !== exclude && canBuildOrder(tiles, only, bitWidth)) return only;
      }
    }

    // No merge pressure available — fall back to ready bits.
    for (attempt = 0; attempt < 40; attempt += 1) {
      var base = pick(bits.ready.length ? bits.ready : pool);
      var more = [];
      var n = 1 + ((rand() * 2) | 0);
      var g = 0;
      while (more.length < n && g < 16) {
        g += 1;
        var bit = pick(pool);
        if (bit !== base && more.indexOf(bit) < 0) more.push(bit);
      }
      var readyOrder = tryCompose(base, more, false);
      if (readyOrder) return readyOrder;
    }
    return bits.ready[0] || bits.merge[0] || pool[0] || 1;
  }

  // One tile per set bit in target (powers of two only).
  function solve(tiles, target) {
    var result = [];
    var taken = Object.create(null);
    var p;
    for (p = 1; p <= target; p <<= 1) {
      if (!(target & p)) continue;
      var found = -1;
      var i;
      for (i = 0; i < tiles.length; i += 1) {
        if (tiles[i] === p && !taken[i]) {
          found = i;
          break;
        }
      }
      if (found < 0) return null;
      taken[found] = true;
      result.push(found);
    }
    return result;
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
    bitCover: bitCover,
    matchesOrder: matchesOrder,
    tileCounts: tileCounts,
    canBuildOrder: canBuildOrder,
    reachableBits: reachableBits,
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
