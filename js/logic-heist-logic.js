// Pure rules for Logic Heist: vaults wired with gates. Crack mode flips
// switches so LOCK=1 without ALARM=1. Repair mode installs chips to match
// a target truth table. Rush mode generates random crack vaults on a clock.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.LogicHeistLogic = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var F = Object.freeze({
    AND: function (a, b) {
      return a & b;
    },
    OR: function (a, b) {
      return a | b;
    },
    XOR: function (a, b) {
      return a ^ b;
    },
    NAND: function (a, b) {
      return 1 - (a & b);
    },
    NOR: function (a, b) {
      return 1 - (a | b);
    },
    XNOR: function (a, b) {
      return 1 - (a ^ b);
    },
    NOT: function (a) {
      return 1 - a;
    }
  });

  var INFO = Object.freeze({
    AND: '1 only when both inputs are 1.',
    OR: '1 when at least one input is 1.',
    NOT: 'Flips the input: 0→1, 1→0.',
    XOR: '1 when the inputs are different.',
    NAND: 'NOT AND: 0 only when both are 1.',
    NOR: 'NOT OR: 1 only when both are 0.',
    XNOR: '1 when the inputs are the same.'
  });

  var CHOICES = Object.freeze(['AND', 'OR', 'XOR', 'NAND', 'NOR', 'XNOR']);
  var PROG_KEY = 'heist-prog';
  var RUSH_KEY = 'heist-rush';

  function G(id, t) {
    var inputs = Array.prototype.slice.call(arguments, 2);
    return { id: id, t: t, in: inputs };
  }

  var LEVELS = Object.freeze([
    Object.freeze({
      name: 'The Front Door',
      mode: 'crack',
      inp: 'AB',
      gates: Object.freeze([G('g1', 'AND', 'A', 'B')]),
      lock: 'g1',
      story:
        'Two key switches. An <b>AND</b> gate outputs 1 only when <b>both</b> inputs are 1. Light up the lock.'
    }),
    Object.freeze({
      name: 'Either Window',
      mode: 'crack',
      inp: 'AB',
      gates: Object.freeze([G('g1', 'OR', 'A', 'B')]),
      lock: 'g1',
      alarm: 'A',
      story:
        '<b>OR</b> opens if <b>any</b> input is 1. But switch A is wired straight to the alarm.'
    }),
    Object.freeze({
      name: 'Upside Down',
      mode: 'crack',
      inp: 'AB',
      start: '10',
      gates: Object.freeze([G('n1', 'NOT', 'A'), G('g1', 'AND', 'n1', 'B')]),
      lock: 'g1',
      story: 'A <b>NOT</b> gate flips its input. Someone left A switched on.'
    }),
    Object.freeze({
      name: 'Odd One Out',
      mode: 'crack',
      inp: 'AB',
      gates: Object.freeze([G('g1', 'XOR', 'A', 'B')]),
      lock: 'g1',
      alarm: 'B',
      story:
        '<b>XOR</b> outputs 1 when its inputs are <b>different</b>. Keep B away from the alarm.'
    }),
    Object.freeze({
      name: 'Not Both',
      mode: 'crack',
      inp: 'AB',
      start: '11',
      gates: Object.freeze([G('g1', 'NAND', 'A', 'B'), G('g2', 'NOR', 'A', 'B')]),
      lock: 'g1',
      alarm: 'g2',
      story:
        '<b>NAND</b> is 0 only when both are 1. <b>NOR</b> is 1 only when both are 0. Find the gap between them.'
    }),
    Object.freeze({
      name: 'Three Keys',
      mode: 'crack',
      inp: 'ABC',
      gates: Object.freeze([G('g1', 'AND', 'A', 'B'), G('g2', 'OR', 'g1', 'C')]),
      lock: 'g2',
      alarm: 'C',
      story:
        'Gates can feed gates. C would open it instantly, but C trips the alarm.'
    }),
    Object.freeze({
      name: 'Laser Grid',
      mode: 'crack',
      inp: 'ABC',
      gates: Object.freeze([
        G('g1', 'XOR', 'A', 'B'),
        G('g2', 'AND', 'g1', 'C'),
        G('g3', 'AND', 'A', 'C')
      ]),
      lock: 'g2',
      alarm: 'g3',
      story:
        'Thread the lasers: the lock needs C, but A and C together set off the grid.'
    }),
    Object.freeze({
      name: 'Missing Chip',
      mode: 'fix',
      inp: 'AB',
      gates: Object.freeze([G('g1', '?', 'A', 'B')]),
      lock: 'g1',
      target: Object.freeze([0, 1, 1, 0]),
      story:
        "The lock chip is gone. Read the lock's truth table, pick the gate that matches, then <b>Test</b>."
    }),
    Object.freeze({
      name: 'Night Shift',
      mode: 'fix',
      inp: 'AB',
      gates: Object.freeze([G('g1', '?', 'A', 'B')]),
      lock: 'g1',
      target: Object.freeze([1, 1, 1, 0]),
      story:
        'This lock opens for every pattern <b>except</b> 1 1. Which gate is that?'
    }),
    Object.freeze({
      name: 'Nobody Home',
      mode: 'fix',
      inp: 'AB',
      gates: Object.freeze([G('g1', '?', 'A', 'B')]),
      lock: 'g1',
      target: Object.freeze([1, 0, 0, 0]),
      story: 'Opens only when every switch is off. Install the right chip.'
    }),
    Object.freeze({
      name: 'Double Trouble',
      mode: 'fix',
      inp: 'ABC',
      gates: Object.freeze([G('g1', '?', 'A', 'B'), G('g2', '?', 'g1', 'C')]),
      lock: 'g2',
      target: Object.freeze([0, 1, 0, 1, 0, 1, 1, 1]),
      story:
        'Two chips missing. The lock opens when C is on, <b>or</b> when A and B are both on.'
    }),
    Object.freeze({
      name: 'The Big Vault',
      mode: 'crack',
      inp: 'ABCD',
      start: '0010',
      gates: Object.freeze([
        G('g1', 'OR', 'A', 'B'),
        G('g2', 'XOR', 'C', 'D'),
        G('n1', 'NOT', 'g2'),
        G('g3', 'AND', 'g1', 'n1'),
        G('g4', 'AND', 'A', 'B')
      ]),
      lock: 'g3',
      alarm: 'g4',
      story:
        'Four switches, five gates. C and D must agree, A or B must be on, but never A and B together.'
    })
  ]);

  function cloneLevel(level) {
    return JSON.parse(JSON.stringify(level));
  }

  function evalAll(level, switches) {
    var v = {};
    var i;
    for (i = 0; i < level.inp.length; i += 1) {
      v[level.inp[i]] = switches[i];
    }
    level.gates.forEach(function (g) {
      var a = v[g.in[0]];
      var b = v[g.in[1]];
      if (g.t === '?') v[g.id] = 0;
      else if (g.t === 'NOT') v[g.id] = F.NOT(a);
      else v[g.id] = F[g.t](a, b);
    });
    return v;
  }

  function rows(n) {
    var out = [];
    var r;
    for (r = 0; r < 1 << n; r += 1) {
      var row = [];
      var k;
      for (k = 0; k < n; k += 1) row.push((r >> (n - 1 - k)) & 1);
      out.push(row);
    }
    return out;
  }

  function startSwitches(level) {
    if (level.start) {
      return level.start.split('').map(Number);
    }
    return Array(level.inp.length).fill(0);
  }

  function minToggles(level, start) {
    var best = 99;
    var begin = start || startSwitches(level);
    rows(level.inp.length).forEach(function (r) {
      var v = evalAll(level, r);
      if (v[level.lock] && !(level.alarm && v[level.alarm])) {
        var d = r.reduce(function (a, x, i) {
          return a + (x !== begin[i] ? 1 : 0);
        }, 0);
        if (d < best) best = d;
      }
    });
    return best;
  }

  function isCracked(level, switches) {
    var v = evalAll(level, switches);
    return !!(v[level.lock] && !(level.alarm && v[level.alarm]));
  }

  function tableMatches(level) {
    if (level.mode !== 'fix' || !level.target) return false;
    if (level.gates.some(function (g) {
      return g.t === '?';
    })) {
      return false;
    }
    return rows(level.inp.length).every(function (r, i) {
      return evalAll(level, r)[level.lock] === level.target[i];
    });
  }

  function starCrack(toggles, heat, fewest) {
    if (heat) return toggles <= fewest + 2 ? 2 : 1;
    if (toggles <= fewest) return 3;
    if (toggles <= fewest + 2) return 2;
    return 1;
  }

  function starRepair(tests) {
    if (tests === 1) return 3;
    if (tests === 2) return 2;
    return 1;
  }

  function nextChip(current) {
    var i = CHOICES.indexOf(current);
    if (i < 0) return CHOICES[0];
    return CHOICES[(i + 1) % CHOICES.length];
  }

  function pick(list, random) {
    var r = typeof random === 'function' ? random() : Math.random();
    return list[(r * list.length) | 0];
  }

  function genRush(n, random) {
    var T = ['AND', 'OR', 'XOR', 'NAND', 'NOR'];
    var inp = 'ABC'.slice(0, n < 3 ? 2 : 3);
    var attempt;
    for (attempt = 0; attempt < 200; attempt += 1) {
      var src = inp.split('');
      var gates = [];
      var k = n < 2 ? 1 : n < 5 ? 2 : 3;
      var j;
      for (j = 0; j < k; j += 1) {
        var x = pick(src, random);
        var y = pick(src, random);
        if (x === y) y = src[(src.indexOf(x) + 1) % src.length];
        if (j === k - 1 && j > 0) x = gates[j - 1].id;
        var id = 'r' + j;
        gates.push(G(id, pick(T, random), x, y));
        src.push(id);
      }
      var level = {
        name: 'Rush vault',
        mode: 'crack',
        inp: inp,
        gates: gates,
        lock: gates[k - 1].id,
        story: ''
      };
      var roll = typeof random === 'function' ? random() : Math.random();
      if (roll < 0.6) {
        var p = inp.split('');
        level.alarm = 'al';
        level.gates.push(G('al', pick(T, random), p[0], p[p.length - 1]));
      }
      if (level.alarm) {
        var lg = level.gates.pop();
        level.gates.splice(0, 0, lg);
      }
      var z = Array(inp.length).fill(0);
      var v = evalAll(level, z);
      if (v[level.lock] && !(level.alarm && v[level.alarm])) continue;
      var m = minToggles(level, z);
      if (m < 99 && m >= 1) return level;
    }
    return cloneLevel(LEVELS[0]);
  }

  function readProg(storage) {
    try {
      var raw = storage && storage.getItem ? storage.getItem(PROG_KEY) : null;
      var parsed = JSON.parse(raw || '{}');
      return parsed && typeof parsed === 'object' ? parsed : {};
    } catch (error) {
      return {};
    }
  }

  function writeProg(storage, prog) {
    try {
      if (storage && storage.setItem) storage.setItem(PROG_KEY, JSON.stringify(prog));
    } catch (error) {
      /* ignore */
    }
  }

  function readRushBest(storage) {
    try {
      var n = Number(storage && storage.getItem ? storage.getItem(RUSH_KEY) : 0);
      return Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
    } catch (error) {
      return 0;
    }
  }

  function writeRushBest(storage, n) {
    try {
      if (storage && storage.setItem) storage.setItem(RUSH_KEY, String(Math.floor(n)));
    } catch (error) {
      /* ignore */
    }
  }

  return {
    F: F,
    INFO: INFO,
    CHOICES: CHOICES,
    LEVELS: LEVELS,
    PROG_KEY: PROG_KEY,
    RUSH_KEY: RUSH_KEY,
    G: G,
    cloneLevel: cloneLevel,
    evalAll: evalAll,
    rows: rows,
    startSwitches: startSwitches,
    minToggles: minToggles,
    isCracked: isCracked,
    tableMatches: tableMatches,
    starCrack: starCrack,
    starRepair: starRepair,
    nextChip: nextChip,
    genRush: genRush,
    readProg: readProg,
    writeProg: writeProg,
    readRushBest: readRushBest,
    writeRushBest: writeRushBest
  };
});
