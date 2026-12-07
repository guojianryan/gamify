(function () {
  'use strict';

  var L = window.LogicHeistLogic;
  if (!L) return;

  var $ = function (id) {
    return document.getElementById(id);
  };

  var F = L.F;
  var INFO = L.INFO;
  var CHOICES = L.CHOICES;
  var LEVELS = L.LEVELS;

  var prog = L.readProg(window.localStorage);
  var rushBest = L.readRushBest(window.localStorage);
  var lv = null;
  var li = 0;
  var sw = [];
  var toggles = 0;
  var heat = 0;
  var tests = 0;
  var rush = null;
  var testing = false;
  var won = false;
  var alarmWas = 0;
  var ac = null;
  var toastTimer = 0;

  function save() {
    L.writeProg(window.localStorage, prog);
  }

  function audio() {
    if (!ac) {
      try {
        ac = new (window.AudioContext || window.webkitAudioContext)();
      } catch (e) {
        /* no audio */
      }
    }
    if (ac && ac.state === 'suspended') ac.resume().catch(function () {});
  }

  function tone(f, f2, d, type, v, delay) {
    if (!ac) return;
    type = type || 'square';
    v = v == null ? 0.05 : v;
    delay = delay || 0;
    var o = ac.createOscillator();
    var g = ac.createGain();
    var t = ac.currentTime + delay;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + d);
    g.gain.setValueAtTime(v, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + d);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + d);
  }

  function sClick() {
    tone(1200, 900, 0.04, 'square', 0.03);
  }
  function sOpen() {
    [523, 659, 784, 1046].forEach(function (f, i) {
      tone(f, f, 0.25, 'triangle', 0.07, i * 0.09);
    });
  }
  function sAlarm() {
    var i;
    for (i = 0; i < 4; i += 1) tone(880, 660, 0.12, 'sawtooth', 0.05, i * 0.13);
  }
  function sBad() {
    tone(200, 90, 0.3, 'sawtooth', 0.05);
  }

  var gShape = {
    AND: 'M-24,-19 H0 A19,19 0 0 1 0,19 H-24 Z',
    OR: 'M-27,-19 Q-15,0 -27,19 Q6,19 22,0 Q6,-19 -27,-19 Z',
    NOT: 'M-20,-16 L14,0 L-20,16 Z'
  };

  function gateSVG(t) {
    var bub = ['NAND', 'NOR', 'XNOR', 'NOT'].indexOf(t) >= 0;
    var base =
      t === 'NAND'
        ? 'AND'
        : t === 'NOR' || t === 'XOR' || t === 'XNOR'
          ? 'OR'
          : t === 'NOT'
            ? 'NOT'
            : t;
    var s = '<path d="' + gShape[base] + '"/>';
    if (t === 'XOR' || t === 'XNOR') {
      s += '<path d="M-33,-19 Q-21,0 -33,19" style="fill:none"/>';
    }
    if (bub) {
      var cx = base === 'NOT' ? 18 : base === 'AND' ? 23 : 26;
      s += '<circle class="b" cx="' + cx + '" cy="0" r="4"/>';
    }
    return s;
  }

  function outX(t) {
    return t === 'NOT' ? 22 : t === 'NAND' ? 27 : t === 'NOR' || t === 'XNOR' ? 30 : t === 'AND' ? 19 : 22;
  }

  // Never compress the schematic below this — narrow phones scroll horizontally.
  function boardW(maxD) {
    var el = $('board');
    var cw = el && el.clientWidth ? el.clientWidth : 380;
    var need = Math.max(560, 300 + Math.max(1, maxD || 1) * 140);
    if (cw >= need) {
      if (cw > 760) return Math.max(need, 720);
      return Math.max(need, Math.round(cw / 20) * 20);
    }
    return need;
  }

  function layout(level) {
    var depth = {};
    level.inp.split('').forEach(function (c) {
      depth[c] = 0;
    });
    level.gates.forEach(function (g) {
      depth[g.id] = 1 + Math.max.apply(
        null,
        g.in.map(function (i) {
          return depth[i];
        })
      );
    });
    var maxD = Math.max.apply(
      null,
      level.gates.map(function (g) {
        return depth[g.id];
      })
    );
    var cols = {};
    Object.keys(depth).forEach(function (k) {
      cols[depth[k]] = cols[depth[k]] || [];
      cols[depth[k]].push(k);
    });
    var outs = [level.lock].concat(level.alarm ? [level.alarm] : []);
    var maxN = Math.max.apply(
      null,
      Object.keys(cols)
        .map(function (d) {
          return cols[d].length;
        })
        .concat([outs.length])
    );
    var W = boardW(maxD);
    var H = Math.max(260, maxN * 100 + 56);
    var leftX = 52;
    var rightPad = 78;
    // Keep first gate column well clear of the switch column.
    var startGate = leftX + Math.max(170, Math.min(260, Math.round(W * 0.4)));
    var endGate = Math.max(startGate + 48, W - rightPad - 36);
    var pos = {};
    Object.keys(cols).forEach(function (d) {
      var c = cols[d];
      var x;
      if (+d === 0) {
        x = leftX;
      } else if (maxD === 1) {
        x = Math.round((startGate + endGate) / 2);
      } else {
        x = Math.round(startGate + ((+d - 1) * (endGate - startGate)) / (maxD - 1));
      }
      c.forEach(function (k, i) {
        pos[k] = { x: x, y: (H * (i + 1)) / (c.length + 1) };
      });
    });
    return { pos: pos, H: H, outs: outs, W: W };
  }

  function draw() {
    var level = lv;
    var lay = layout(level);
    var pos = lay.pos;
    var H = lay.H;
    var outs = lay.outs;
    var v = L.evalAll(level, sw);
    var W = lay.W;
    var OX = W - 48;
    var wireList = [];
    var flows = '';
    var nodes = '';
    var srcLanes = Object.create(null);

    function srcPt(k, lane) {
      var p = pos[k];
      var lift = (lane || 0) * 5;
      if (level.inp.indexOf(k) >= 0) return [p.x + 32, p.y + lift];
      var g = level.gates.find(function (gate) {
        return gate.id === k;
      });
      return [p.x + (g.t === '?' ? 24 : outX(g.t)), p.y + lift];
    }

    function nextLane(k) {
      srcLanes[k] = (srcLanes[k] || 0) + 1;
      return srcLanes[k] - 1;
    }

    // Orthogonal run with a lane-staggered vertical trunk so crossings read.
    function wire(a, b, on, lane) {
      lane = lane || 0;
      var x1 = a[0];
      var y1 = a[1];
      var x2 = b[0];
      var y2 = b[1];
      var span = Math.max(24, x2 - x1);
      var mx = x1 + Math.min(span * 0.62, 52 + lane * 18);
      if (mx > x2 - 18) mx = (x1 + x2) / 2;
      var d;
      if (Math.abs(y2 - y1) < 2) {
        d = 'M' + x1 + ',' + y1 + ' H' + x2;
      } else {
        d = 'M' + x1 + ',' + y1 + ' H' + mx + ' V' + y2 + ' H' + x2;
      }
      wireList.push({ d: d, on: !!on });
    }

    level.gates.forEach(function (g) {
      var p = pos[g.id];
      g.in.forEach(function (k, i) {
        var lane = nextLane(k);
        var pinGap = g.in.length === 1 ? 0 : i ? 16 : -16;
        var ty = p.y + pinGap;
        wire(
          srcPt(k, lane),
          [p.x - (g.t === 'XOR' || g.t === 'XNOR' ? 30 : 22), ty],
          v[k],
          lane
        );
      });
    });

    var oy = outs.length === 1 ? [H / 2] : [H * 0.3, H * 0.7];
    outs.forEach(function (k, i) {
      var lane = nextLane(k);
      wire(srcPt(k, lane), [OX - 28, oy[i]], v[k], lane);
    });

    // Paint order: halos, idle wires, live wires (live sits on top at crossings).
    var wires = wireList
      .map(function (w) {
        return '<path class="w-under" d="' + w.d + '"/>';
      })
      .join('');
    wireList.forEach(function (w) {
      if (!w.on) wires += '<path class="w" d="' + w.d + '"/>';
    });
    wireList.forEach(function (w) {
      if (w.on) {
        wires += '<path class="w on" d="' + w.d + '"/>';
        flows += '<path class="flow" d="' + w.d + '"/>';
      }
    });

    level.inp.split('').forEach(function (c) {
      var p = pos[c];
      var on = v[c];
      nodes +=
        '<g class="sw' +
        (on ? ' on' : '') +
        '" data-s="' +
        c +
        '" transform="translate(' +
        (p.x - 26) +
        ',' +
        p.y +
        ')"><rect x="-6" y="-26" width="68" height="52" fill="transparent"/><rect class="t" x="10" y="-13" width="42" height="26" rx="13"/><circle cx="23" cy="0" r="9"/><text x="-2" y="5">' +
        c +
        '</text><text class="v" x="31" y="27" text-anchor="middle">' +
        on +
        '</text></g>';
    });

    level.gates.forEach(function (g) {
      var p = pos[g.id];
      var on = v[g.id];
      if (g.t === '?') {
        nodes +=
          '<g class="g slot" data-g="' +
          g.id +
          '" transform="translate(' +
          p.x +
          ',' +
          p.y +
          ')"><rect x="-24" y="-20" width="48" height="40" rx="8"/><text class="q" y="9">?</text></g>';
      } else {
        nodes +=
          '<g class="g' +
          (on ? ' on' : '') +
          (g.slot ? ' slot' : '') +
          '" data-g="' +
          g.id +
          '" transform="translate(' +
          p.x +
          ',' +
          p.y +
          ')"><rect x="-34" y="-24" width="68" height="62" fill="transparent"/>' +
          gateSVG(g.t) +
          '<text y="33">' +
          g.t +
          '</text></g>';
      }
    });

    outs.forEach(function (k, i) {
      var on = v[k];
      var y = oy[i];
      if (i === 0) {
        nodes +=
          '<g class="lock' +
          (on ? ' on' : '') +
          '" transform="translate(' +
          OX +
          ',' +
          y +
          ')"><circle class="dial" r="24"/><g class="spk" style="transform-origin:0 0">' +
          [0, 60, 120]
            .map(function (a) {
              return '<line x1="0" y1="-15" x2="0" y2="15" transform="rotate(' + a + ')"/>';
            })
            .join('') +
          '</g><circle r="5" fill="' +
          (on ? '#e8b04a' : '#6d5a33') +
          '"/><text y="40">LOCK</text><text class="s" y="52">' +
          (on ? 'OPEN' : '0') +
          '</text></g>';
      } else {
        nodes +=
          '<g class="alarm' +
          (on ? ' on' : '') +
          '" transform="translate(' +
          OX +
          ',' +
          y +
          ')"><path d="M-18,12 V-2 A18,18 0 0 1 18,-2 V12 Z M-22,12 H22 V18 H-22 Z"/><text y="34">ALARM</text><text class="s" y="46">' +
          (on ? 'BEEP!' : '0') +
          '</text></g>';
      }
    });

    var svg = $('svg');
    svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
    svg.style.width = W + 'px';
    svg.style.height = 'auto';
    svg.innerHTML = wires + flows + nodes;
    var board = $('board');
    if (board) {
      board.classList.toggle('scroll-x', W > board.clientWidth + 4);
    }
    return v;
  }

  function stars(n) {
    return (
      '<div class="lh-stars">' +
      [0, 1, 2]
        .map(function (i) {
          return '<span class="' + (i < n ? 'y' : '') + '">★</span>';
        })
        .join('') +
      '</div>'
    );
  }

  function hud() {
    if (rush) {
      $('hudR').innerHTML =
        'time<b style="color:' +
        (rush.t < 10 ? 'var(--lh-red)' : 'inherit') +
        '">' +
        Math.ceil(rush.t) +
        's</b>';
      $('vnum').textContent = 'Rush · vault ' + (rush.n + 1);
      return;
    }
    var s = prog[li] || 0;
    $('hudR').innerHTML =
      'best<b style="color:var(--lh-brass)">' +
      '★'.repeat(s) +
      '☆'.repeat(3 - s) +
      '</b>';
  }

  function renderTable(res) {
    var level = lv;
    var n = level.inp.length;
    var R = L.rows(n);
    var cur = parseInt(sw.join(''), 2);
    $('panel').innerHTML =
      '<div class="lh-goal"><span>Lock\'s truth table. Tap <b>?</b> to choose chips, then Test.</span><span>tests <b>' +
      tests +
      '</b></span></div>' +
      '<table><tr>' +
      level.inp
        .split('')
        .map(function (c) {
          return '<th>' + c + '</th>';
        })
        .join('') +
      '<th>needs</th><th>yours</th></tr>' +
      R.map(function (r, i) {
        return (
          '<tr class="' +
          (i === cur && testing ? 'cur' : '') +
          '">' +
          r
            .map(function (x) {
              return '<td>' + x + '</td>';
            })
            .join('') +
          '<td class="need">' +
          level.target[i] +
          '</td><td class="' +
          (res && res[i] != null ? (res[i] === level.target[i] ? 'pass' : 'fail') : '') +
          '">' +
          (res && res[i] != null
            ? res[i] + (res[i] === level.target[i] ? ' ✓' : ' ✗')
            : '·') +
          '</td></tr>'
        );
      }).join('') +
      '</table>';
  }

  function update() {
    var v = draw();
    var level = lv;
    var open = v[level.lock];
    var al = level.alarm ? v[level.alarm] : 0;
    if (level.mode === 'crack') {
      if (al && !alarmWas) {
        heat += 1;
        sAlarm();
        var b = $('board');
        b.classList.remove('alarmed');
        void b.offsetWidth;
        b.classList.add('alarmed');
        if (rush) rush.t = Math.max(0, rush.t - 5);
      }
      alarmWas = al;
      $('panel').innerHTML =
        '<div class="lh-goal"><span class="lh-pill ' +
        (open ? 'ok' : '') +
        '">LOCK = <b>' +
        open +
        '</b> → need 1</span>' +
        (level.alarm
          ? '<span class="lh-pill ' +
            (al ? 'bad' : 'ok') +
            '">ALARM = <b>' +
            al +
            '</b> → need 0</span>'
          : '') +
        '<span>flips <b>' +
        toggles +
        '</b></span>' +
        (!rush && level.alarm
          ? '<span>heat <span class="lh-heat">' +
            [0, 1, 2]
              .map(function (i) {
                return '<i class="' + (i < heat ? 'h' : '') + '"></i>';
              })
              .join('') +
            '</span></span>'
          : '') +
        '</div>';
      if (!rush && heat >= 3) {
        caught();
        return;
      }
      if (open && !al && !won) {
        won = true;
        setTimeout(win, 500);
      }
    } else {
      renderTable();
    }
    hud();
  }

  function controls() {
    var level = lv;
    $('ctl').innerHTML =
      (level.mode === 'fix'
        ? '<button type="button" class="lh-go" id="test">Test</button>'
        : '') +
      '<button type="button" id="reset">Reset</button><button type="button" id="guide">Gate guide</button>';
    $('reset').onclick = function () {
      audio();
      if (rush) setup();
      else load(li);
    };
    $('guide').onclick = guide;
    if (level.mode === 'fix') $('test').onclick = runTest;
  }

  $('svg').addEventListener('click', function (e) {
    if (testing || won) return;
    audio();
    var s = e.target.closest('.sw');
    if (s) {
      var i = lv.inp.indexOf(s.dataset.s);
      sw[i] ^= 1;
      toggles += 1;
      sClick();
      update();
      return;
    }
    var g = e.target.closest('.g');
    if (!g) return;
    var gate = lv.gates.find(function (x) {
      return x.id === g.dataset.g;
    });
    if (gate.slot || gate.t === '?') {
      gate.slot = true;
      gate.t = L.nextChip(gate.t);
      sClick();
      update();
      showToast(gate.t);
    } else {
      showToast(gate.t);
    }
  });

  function showToast(t) {
    var tb = t === 'NOT' ? [[0], [1]] : L.rows(2);
    $('toast').innerHTML =
      '<b class="lh-toast-t">' +
      t +
      '</b> · ' +
      INFO[t] +
      '<table><tr>' +
      (t === 'NOT' ? '<th>A</th>' : '<th>A</th><th>B</th>') +
      '<th>out</th></tr>' +
      tb
        .map(function (r) {
          var out = t === 'NOT' ? F.NOT(r[0]) : F[t](r[0], r[1]);
          return (
            '<tr>' +
            r
              .map(function (x) {
                return '<td>' + x + '</td>';
              })
              .join('') +
            '<td class="' +
            (out ? 'pass' : '') +
            '">' +
            out +
            '</td></tr>'
          );
        })
        .join('') +
      '</table>';
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      $('toast').classList.remove('on');
    }, 2600);
  }

  function toast2(m) {
    $('toast').innerHTML = m;
    $('toast').classList.add('on');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(function () {
      $('toast').classList.remove('on');
    }, 1800);
  }

  async function runTest() {
    if (testing) return;
    audio();
    var level = lv;
    if (
      level.gates.some(function (g) {
        return g.t === '?';
      })
    ) {
      toast2('Fill every ? chip first.');
      return;
    }
    testing = true;
    tests += 1;
    var R = L.rows(level.inp.length);
    var res = [];
    var i;
    for (i = 0; i < R.length; i += 1) {
      sw = R[i].slice();
      var v = draw();
      res[i] = v[level.lock];
      renderTable(res);
      tone(
        res[i] === level.target[i] ? 880 : 220,
        res[i] === level.target[i] ? 990 : 180,
        0.08,
        'square',
        0.04
      );
      await new Promise(function (r) {
        setTimeout(r, R.length > 4 ? 330 : 480);
      });
    }
    testing = false;
    var ok = res.every(function (x, i) {
      return x === level.target[i];
    });
    if (ok) {
      won = true;
      setTimeout(win, 300);
    } else {
      sBad();
      $('panel').insertAdjacentHTML(
        'beforeend',
        '<p class="lh-fail">Some rows fail. Change a chip and test again.</p>'
      );
    }
  }

  function load(i, keep) {
    rush = keep && rush ? rush : null;
    li = i;
    lv = L.cloneLevel(LEVELS[i]);
    setup();
  }

  function setup() {
    var level = lv;
    sw = L.startSwitches(level);
    toggles = 0;
    heat = 0;
    tests = 0;
    won = false;
    testing = false;
    alarmWas = level.alarm ? L.evalAll(level, sw)[level.alarm] : 0;
    $('vnum').textContent =
      rush ? 'Rush' : 'Vault ' + (li + 1) + (level.mode === 'fix' ? ' · repair' : '');
    $('vname').textContent = level.name;
    $('story').innerHTML = level.story;
    closeOv();
    controls();
    update();
  }

  function win() {
    sOpen();
    if (rush) {
      rush.n += 1;
      rush.t += 10;
      toast2('Cracked! +10s');
      setTimeout(function () {
        if (rush && rush.t > 0) nextRush();
      }, 700);
      return;
    }
    var level = lv;
    var s;
    if (level.mode === 'crack') {
      var m = L.minToggles(LEVELS[li], L.startSwitches(LEVELS[li]));
      s = L.starCrack(toggles, heat, m);
    } else {
      s = L.starRepair(tests);
    }
    if (s > (prog[li] || 0)) {
      prog[li] = s;
      save();
    }
    hud();
    var last = li === LEVELS.length - 1;
    var few = L.minToggles(LEVELS[li], L.startSwitches(LEVELS[li]));
    openOv(
      '<div class="lh-door"><div></div></div><h2 class="lh-center">Vault cracked</h2>' +
        stars(s) +
        '<p class="lh-center">' +
        (level.mode === 'crack'
          ? toggles +
            ' flip' +
            (toggles === 1 ? '' : 's') +
            (heat ? ', ' + heat + ' alarm' + (heat > 1 ? 's' : '') : '') +
            '. Fewest possible: ' +
            few +
            '.'
          : 'Solved in ' + tests + ' test' + (tests > 1 ? 's' : '') + '.') +
        '</p><div class="lh-row2"><button type="button" class="lh-go" id="nx">' +
        (last ? 'Vault map' : 'Next vault') +
        '</button><button type="button" id="rp">Replay</button></div>'
    );
    $('nx').onclick = function () {
      if (last) map();
      else load(li + 1);
    };
    $('rp').onclick = function () {
      load(li);
    };
  }

  function caught() {
    sBad();
    won = true;
    openOv(
      '<h2>Caught!</h2><p>Three alarms and the guards arrived. Tip: tap a gate to see its truth table before you flip.</p>' +
        '<div class="lh-row2"><button type="button" class="lh-go" id="rt">Try again</button><button type="button" id="mp">Vault map</button></div>'
    );
    $('rt').onclick = function () {
      load(li);
    };
    $('mp').onclick = map;
  }

  function startRush() {
    audio();
    rush = { t: 45, n: 0, last: performance.now() };
    nextRush();
    tick();
  }

  function nextRush() {
    lv = L.genRush(rush.n);
    lv.story =
      'Crack as many as you can. Alarms cost 5 seconds. Vault ' + (rush.n + 1) + '.';
    setup();
  }

  function tick() {
    if (!rush) return;
    var now = performance.now();
    if (!won && !$('ov').classList.contains('on')) {
      rush.t -= (now - rush.last) / 1000;
    }
    rush.last = now;
    hud();
    if (rush.t <= 0) {
      var n = rush.n;
      var nb = n > rushBest;
      if (nb) {
        rushBest = n;
        L.writeRushBest(window.localStorage, n);
      }
      rush = null;
      sBad();
      openOv(
        '<h2>Time\'s up</h2><p>You cracked <b class="lh-brass">' +
          n +
          '</b> vault' +
          (n === 1 ? '' : 's') +
          '.' +
          (nb ? ' New best!' : ' Best: ' + rushBest + '.') +
          '</p><div class="lh-row2"><button type="button" class="lh-go" id="ag">Rush again</button><button type="button" id="mp">Vault map</button></div>'
      );
      $('ag').onclick = startRush;
      $('mp').onclick = map;
      return;
    }
    requestAnimationFrame(tick);
  }

  function openOv(h) {
    $('card').innerHTML = h;
    $('ov').classList.add('on');
  }

  function closeOv() {
    $('ov').classList.remove('on');
  }

  function map() {
    rush = null;
    var total = Object.values(prog).reduce(function (a, b) {
      return a + b;
    }, 0);
    openOv(
      '<h2>Logic Heist</h2><p>Every vault is wired with logic gates. Flip the switches so the <b class="lh-brass">LOCK</b> gets a 1, without tripping the <b class="lh-red">ALARM</b>. Dashed vaults need a chip repaired.</p>' +
        '<div class="lh-vaults">' +
        LEVELS.map(function (l, i) {
          return (
            '<button type="button" data-v="' +
            i +
            '" class="' +
            (prog[i] ? 'done' : '') +
            ' ' +
            (l.mode === 'fix' ? 'fix' : '') +
            '" aria-label="Vault ' +
            (i + 1) +
            '"><b>' +
            (i + 1) +
            '</b><small>' +
            (prog[i] ? '★'.repeat(prog[i]) : '·') +
            '</small></button>'
          );
        }).join('') +
        '</div>' +
        '<p class="lh-stars-total">Stars: ' +
        total +
        '/' +
        LEVELS.length * 3 +
        '</p>' +
        '<button type="button" class="lh-rush" id="rushB">Heist Rush</button>' +
        '<p class="lh-rush-note">45 seconds, random vaults, +10s per crack.' +
        (rushBest ? ' Best: ' + rushBest + '.' : '') +
        '</p>' +
        (lv ? '<button type="button" id="cl" class="lh-full">Back to vault</button>' : '')
    );
    document.querySelectorAll('.lh-vaults button').forEach(function (b) {
      b.onclick = function () {
        audio();
        load(+b.dataset.v);
      };
    });
    $('rushB').onclick = startRush;
    if ($('cl')) $('cl').onclick = closeOv;
  }

  function guide() {
    openOv(
      '<h2>Gate guide</h2><p>Tap any gate on the board to see this too.</p><div class="lh-gl">' +
        ['AND', 'OR', 'NOT', 'XOR', 'NAND', 'NOR']
          .map(function (t) {
            return (
              '<div><b>' +
              t +
              '</b><svg viewBox="-40 -24 80 48"><g class="g">' +
              gateSVG(t) +
              '</g></svg><span class="lh-gl-desc">' +
              INFO[t] +
              '</span></div>'
            );
          })
          .join('') +
        '</div><button type="button" class="lh-go lh-full" id="cl">Back</button>'
    );
    $('cl').onclick = closeOv;
  }

  $('menuBtn').onclick = map;
  lv = null;
  map();

  var resizeT;
  window.addEventListener('resize', function () {
    clearTimeout(resizeT);
    resizeT = setTimeout(function () {
      if (lv) draw();
    }, 120);
  });
})();
