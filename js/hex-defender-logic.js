// Pure rules for Hex Defender: falling meteors carry decimal or binary
// labels; typing the matching hex answer blasts them. Waves grow in width
// and mix of labels. Three shield hits end the round.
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
  var GOAL = 10;
  var BEST_KEY = 'hexdef-best';

  var WAVE_META = Object.freeze([
    Object.freeze({ sub: 'decimal → 1 hex digit', d: 1, kind: 'dec', max: 16 }),
    Object.freeze({ sub: '4-bit binary → 1 hex digit', d: 1, kind: 'bin', max: 16 }),
    Object.freeze({ sub: 'decimal → 2 hex digits', d: 2, kind: 'dec', min: 16, max: 256 }),
    Object.freeze({ sub: '8-bit binary → 2 hex digits', d: 2, kind: 'bin', max: 256 }),
    Object.freeze({ sub: 'mixed, faster!', d: 2, kind: 'mix', max: 256 })
  ]);

  function rnd(n, random) {
    var r = typeof random === 'function' ? random() : Math.random();
    return (r * n) | 0;
  }

  function hx(value, digits) {
    return Number(value).toString(16).toUpperCase().padStart(digits, '0');
  }

  function waveIndex(wave) {
    return Math.min(Math.max(0, wave | 0), WAVE_META.length - 1);
  }

  function waveInfo(wave) {
    return WAVE_META[waveIndex(wave)];
  }

  function makeQuestion(wave, random) {
    var w = waveInfo(wave);
    var value;
    var kind = w.kind;
    if (kind === 'mix') {
      kind = (typeof random === 'function' ? random() : Math.random()) < 0.5 ? 'dec' : 'bin';
    }
    if (w.min != null) {
      value = w.min + rnd(w.max - w.min, random);
    } else {
      value = rnd(w.max, random);
    }
    return { v: value, kind: kind, ans: hx(value, w.d), d: w.d };
  }

  function meteorLabel(question) {
    var bits = question.v.toString(2).padStart(question.d * 4, '0');
    if (question.kind === 'dec') return String(question.v);
    return question.d === 2 ? bits.slice(0, 4) + ' ' + bits.slice(4) : bits;
  }

  function cfg(wave) {
    var w = waveIndex(wave);
    return {
      fall: Math.max(4.2, 11 - w * 1.25),
      gap: Math.max(0.85, 2.5 - w * 0.28),
      max: Math.min(6, 3 + w)
    };
  }

  function scoreGain(digits, combo, wave) {
    var d = digits || 1;
    var c = typeof combo === 'number' ? combo : 0;
    var w = typeof wave === 'number' ? wave : 0;
    return Math.round(10 * d * (1 + Math.min(c, 20) * 0.1) * (1 + w * 0.25));
  }

  // Returns candidates among live meteors whose answer starts with typed.
  function candidates(meteors, typed) {
    var live = (meteors || []).filter(function (m) {
      return m && !m.dead;
    });
    if (!typed) return live;
    return live.filter(function (m) {
      return String(m.ans).startsWith(typed);
    });
  }

  // Pick the lowest matching meteor for a completed typed answer.
  function pickTarget(meteors, typed) {
    return candidates(meteors, typed)
      .filter(function (m) {
        return m.ans === typed;
      })
      .sort(function (a, b) {
        return b.y - a.y;
      })[0] || null;
  }

  function createState(startWave) {
    return {
      wave: Math.max(0, Math.min(WAVE_META.length - 1, startWave | 0)),
      score: 0,
      combo: 0,
      maxCombo: 0,
      shields: 3,
      typed: '',
      met: [],
      parts: [],
      lasers: [],
      floats: [],
      kills: 0,
      spawnT: 0.6,
      hits: 0,
      wrong: 0,
      missed: [],
      shake: 0,
      flash: 0,
      aim: -Math.PI / 2,
      paused: false,
      over: false,
      t: 0
    };
  }

  function afterKill(state) {
    var next = Object.assign({}, state, { kills: state.kills + 1 });
    if (next.kills >= GOAL) {
      next.kills = 0;
      next.wave = next.wave + 1;
      next.waveAdvanced = true;
    } else {
      next.waveAdvanced = false;
    }
    return next;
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
    GOAL: GOAL,
    BEST_KEY: BEST_KEY,
    WAVE_META: WAVE_META,
    hx: hx,
    waveIndex: waveIndex,
    waveInfo: waveInfo,
    makeQuestion: makeQuestion,
    meteorLabel: meteorLabel,
    cfg: cfg,
    scoreGain: scoreGain,
    candidates: candidates,
    pickTarget: pickTarget,
    createState: createState,
    afterKill: afterKill,
    accuracy: accuracy,
    readBest: readBest,
    writeBest: writeBest
  };
});
