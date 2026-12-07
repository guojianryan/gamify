// Pure rules for Hex Defender (tower defence): bugs march a winding path
// to the hex core; Bit/Byte/Frost towers only slow them; typing hex vaporises them.
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  } else {
    root.HexDefenderLogic = api;
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var HEX = '0123456789ABCDEF';
  var BEST_KEY = 'hexdef-td-best';

  var WAVES = Object.freeze([
    Object.freeze({ sub: 'decimal → 1 hex digit', d: 1, kind: 'dec' }),
    Object.freeze({ sub: '4-bit binary → 1 hex digit', d: 1, kind: 'bin' }),
    Object.freeze({ sub: 'decimal (10–99) → 2 hex digits', d: 2, kind: 'dec' }),
    Object.freeze({ sub: '8-bit binary → 2 hex digits', d: 2, kind: 'bin' }),
    Object.freeze({ sub: 'mixed — and tougher bugs', d: 2, kind: 'mix' })
  ]);

  var TYPES = Object.freeze({
    bit: Object.freeze({
      name: 'Bit node',
      note: 'fast single-target slow',
      cost: 40,
      col: '#5ef2c2',
      rng: 0.25,
      rate: 2.2,
      slow: 0.72
    }),
    byte: Object.freeze({
      name: 'Byte node',
      note: 'splash slow on a group',
      cost: 70,
      col: '#ffd166',
      rng: 0.29,
      rate: 0.6,
      slow: 0.58,
      splash: 0.1
    }),
    frost: Object.freeze({
      name: 'Null node',
      note: 'strongest single slow',
      cost: 55,
      col: '#8fb8ff',
      rng: 0.22,
      rate: 1.1,
      slow: 0.5
    })
  });

  var PATH = Object.freeze([
    Object.freeze([0.14, -0.08]),
    Object.freeze([0.14, 0.2]),
    Object.freeze([0.86, 0.2]),
    Object.freeze([0.86, 0.46]),
    Object.freeze([0.14, 0.46]),
    Object.freeze([0.14, 0.72]),
    Object.freeze([0.86, 0.72]),
    Object.freeze([0.86, 0.9]),
    Object.freeze([0.5, 0.9])
  ]);

  var SLOTS = Object.freeze([
    Object.freeze([0.38, 0.08]),
    Object.freeze([0.64, 0.08]),
    Object.freeze([0.32, 0.33]),
    Object.freeze([0.5, 0.33]),
    Object.freeze([0.68, 0.33]),
    Object.freeze([0.32, 0.59]),
    Object.freeze([0.5, 0.59]),
    Object.freeze([0.68, 0.59]),
    Object.freeze([0.28, 0.85]),
    Object.freeze([0.68, 0.81])
  ]);

  function rnd(n, random) {
    var r = typeof random === 'function' ? random() : Math.random();
    return (r * n) | 0;
  }

  function hx(value, digits) {
    return Number(value).toString(16).toUpperCase().padStart(digits, '0');
  }

  function waveIndex(wave) {
    return Math.min(Math.max(0, wave | 0), WAVES.length - 1);
  }

  function waveInfo(wave) {
    return WAVES[waveIndex(wave)];
  }

  // Alias matching the upload's stage() helper.
  function stage(wave) {
    return waveInfo(wave);
  }

  function wcfg(wave) {
    var w = Math.max(0, wave | 0);
    // Two-digit answers need a wider spawn gap — wave 3+ felt brutal otherwise.
    var digits = waveInfo(w).d;
    var base = digits >= 2 ? 2.55 : 2.1;
    var floor = digits >= 2 ? 1.9 : 1.35;
    return {
      count: 7 + w * 2,
      gap: Math.max(floor, base - w * 0.08),
      trav: Math.max(13, 24 - w * 1.1),
      hp: 3 + w * 1.7
    };
  }

  function makeBugQuestion(wave, random) {
    var w = waveInfo(wave);
    var value;
    var kind = w.kind;
    if (kind === 'mix') {
      kind = (typeof random === 'function' ? random() : Math.random()) < 0.5 ? 'dec' : 'bin';
      value = rnd(256, random);
    } else if (w.d === 2 && kind === 'dec') {
      // Wave 3: keep labels as two-digit decimals only (10–99 → 0A–63).
      value = 10 + rnd(90, random);
    } else if (w.d === 2) {
      value = rnd(256, random);
    } else {
      value = rnd(16, random);
    }
    return { v: value, kind: kind, ans: hx(value, w.d), d: w.d };
  }

  function bugLabel(question) {
    var d = question.d || 1;
    var bits = Number(question.v).toString(2).padStart(d * 4, '0');
    if (question.kind === 'dec') return String(question.v);
    return d === 2 ? bits.slice(0, 4) + ' ' + bits.slice(4) : bits;
  }

  function scoreGain(digits, combo, wave) {
    var d = digits || 1;
    var c = typeof combo === 'number' ? combo : 0;
    var w = typeof wave === 'number' ? wave : 0;
    return Math.round(10 * d * (1 + Math.min(c, 20) * 0.1) * (1 + w * 0.25));
  }

  function goldZap(combo) {
    var c = typeof combo === 'number' ? combo : 0;
    return 8 + Math.floor(c / 3) * 2;
  }

  function goldWaveClear(wave) {
    return 20 + (wave | 0) * 5;
  }

  function goldEarly(breakT) {
    return Math.ceil(Math.max(0, breakT)) * 2;
  }

  function upgradeCost(type, level) {
    var T = TYPES[type];
    if (!T) return 0;
    return Math.round(T.cost * 0.75 * (level | 0));
  }

  function sellRefund(inv) {
    return Math.round((inv || 0) * 0.6);
  }

  // Level-scaled tower stats. Pass board unit U to scale range/splash in px.
  // Towers never deal damage — upgrades deepen the slow and extend range/rate.
  function tstat(tower, U) {
    var T = TYPES[tower.type];
    var l = (tower.lv || 1) - 1;
    var u = typeof U === 'number' ? U : 1;
    return {
      rng: T.rng * (1 + 0.12 * l) * u,
      rate: T.rate * (1 + 0.15 * l),
      slow: Math.max(0.2, T.slow - 0.08 * l),
      splash: T.splash ? T.splash * u : 0
    };
  }

  // Live bugs whose answer starts with the typed prefix.
  function candidates(bugs, typed) {
    var live = (bugs || []).filter(function (m) {
      return m && !m.dead;
    });
    if (!typed) return live;
    return live.filter(function (m) {
      return String(m.ans).startsWith(typed);
    });
  }

  // Furthest along the path (highest progress `s`) among exact matches.
  function pickTarget(bugs, typed) {
    return candidates(bugs, typed)
      .filter(function (m) {
        return m.ans === typed;
      })
      .sort(function (a, b) {
        return b.s - a.s;
      })[0] || null;
  }

  function createState(startWave) {
    var w = Math.max(0, Math.min(WAVES.length - 1, startWave | 0));
    return {
      wave: w,
      score: 0,
      combo: 0,
      maxCombo: 0,
      lives: 10,
      gold: 100 + w * 60,
      typed: '',
      en: [],
      towers: {},
      shots: [],
      beams: [],
      parts: [],
      floats: [],
      phase: 'build',
      breakT: 15,
      toSpawn: 0,
      spawnT: 0,
      hexKills: 0,
      towerKills: 0,
      wrong: 0,
      missed: [],
      built: 0,
      shake: 0,
      flash: 0,
      aim: -Math.PI / 2,
      paused: false,
      over: false,
      lastB: 0
    };
  }

  function accuracy(hits, wrong) {
    var total = (hits || 0) + (wrong || 0);
    if (!total) return 0;
    return Math.round((hits / total) * 100);
  }

  function readBest(storage) {
    try {
      var n = Number(storage && storage.getItem ? storage.getItem(BEST_KEY) : 0);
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
    HEX: HEX,
    BEST_KEY: BEST_KEY,
    WAVES: WAVES,
    TYPES: TYPES,
    PATH: PATH,
    SLOTS: SLOTS,
    hx: hx,
    waveIndex: waveIndex,
    waveInfo: waveInfo,
    stage: stage,
    wcfg: wcfg,
    makeBugQuestion: makeBugQuestion,
    bugLabel: bugLabel,
    scoreGain: scoreGain,
    goldZap: goldZap,
    goldWaveClear: goldWaveClear,
    goldEarly: goldEarly,
    upgradeCost: upgradeCost,
    sellRefund: sellRefund,
    tstat: tstat,
    candidates: candidates,
    pickTarget: pickTarget,
    createState: createState,
    accuracy: accuracy,
    readBest: readBest,
    writeBest: writeBest
  };
});
