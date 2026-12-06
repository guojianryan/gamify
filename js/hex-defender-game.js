(function () {
  'use strict';

  var L = window.HexDefenderLogic;
  if (!L) return;

  var $ = function (id) {
    return document.getElementById(id);
  };

  var HEX = L.HEX;
  var WAVES = L.WAVES;
  var TYPES = L.TYPES;
  var PATH = L.PATH;
  var SLOTS = L.SLOTS;

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var st = null;
  var startWave = 0;
  var muted = false;
  var best = L.readBest(window.localStorage);
  var helpers = true;
  var sel = -1;
  var ac = null;

  try {
    if (window.gamify && typeof window.gamify.muted === 'boolean') {
      muted = window.gamify.muted;
    }
  } catch (e) {
    /* ignore */
  }

  function setMuted(next) {
    muted = !!next;
    try {
      if (window.gamify) window.gamify.muted = muted;
    } catch (e) {
      /* ignore */
    }
    var ic = $('muteIc');
    if (ic) ic.style.opacity = muted ? '0.35' : '1';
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

  function tone(f, f2, dur, type, vol) {
    if (muted || !ac) return;
    type = type || 'square';
    vol = vol == null ? 0.06 : vol;
    var o = ac.createOscillator();
    var g = ac.createGain();
    var t = ac.currentTime;
    o.type = type;
    o.frequency.setValueAtTime(f, t);
    o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(ac.destination);
    o.start(t);
    o.stop(t + dur);
  }

  function boom(vol) {
    if (muted || !ac) return;
    vol = vol == null ? 0.12 : vol;
    var n = ac.sampleRate * 0.35;
    var b = ac.createBuffer(1, n, ac.sampleRate);
    var d = b.getChannelData(0);
    var i;
    for (i = 0; i < n; i += 1) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2);
    var s = ac.createBufferSource();
    var g = ac.createGain();
    var f = ac.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 900;
    s.buffer = b;
    g.gain.value = vol;
    s.connect(f).connect(g).connect(ac.destination);
    s.start();
  }

  var cv = $('cv');
  var cx = cv.getContext('2d');
  var field = $('field');
  var bg = document.createElement('canvas');
  var bx = bg.getContext('2d');
  var pop = $('pop');
  var W = 300;
  var H = 400;
  var U = 300;
  var DPR = 1;
  var PTS = [];
  var SEG = [];
  var LEN = 1;

  function size() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = field.clientWidth;
    H = field.clientHeight;
    U = Math.min(W, H);
    cv.width = bg.width = W * DPR;
    cv.height = bg.height = H * DPR;
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
    bx.setTransform(DPR, 0, 0, DPR, 0, 0);
    PTS = PATH.map(function (p) {
      return [p[0] * W, p[1] * H];
    });
    SEG = [];
    LEN = 0;
    var i;
    for (i = 1; i < PTS.length; i += 1) {
      var l = Math.hypot(PTS[i][0] - PTS[i - 1][0], PTS[i][1] - PTS[i - 1][1]);
      SEG.push(l);
      LEN += l;
    }
    drawBg();
    if (sel >= 0) placePop();
  }

  function at(s) {
    var d = Math.max(0, s) * LEN;
    var i;
    for (i = 0; i < SEG.length; i += 1) {
      if (d <= SEG[i] || i === SEG.length - 1) {
        var a = PTS[i];
        var b = PTS[i + 1];
        var k = Math.min(1, d / SEG[i]);
        return [
          a[0] + (b[0] - a[0]) * k,
          a[1] + (b[1] - a[1]) * k,
          Math.atan2(b[1] - a[1], b[0] - a[0])
        ];
      }
      d -= SEG[i];
    }
    return [PTS[PTS.length - 1][0], PTS[PTS.length - 1][1], 0];
  }

  function slotXY(i) {
    return [SLOTS[i][0] * W, SLOTS[i][1] * H];
  }

  function hexPath(c, x, y, r, rot) {
    rot = rot || 0;
    c.beginPath();
    var i;
    for (i = 0; i < 6; i += 1) {
      var a = rot + i * Math.PI / 3;
      c[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    c.closePath();
  }

  function drawBg() {
    bx.clearRect(0, 0, W, H);
    bx.strokeStyle = '#ffffff09';
    bx.lineWidth = 1;
    var r = 18;
    var dx = r * 1.732;
    var dy = r * 1.5;
    var row;
    var y;
    var x;
    for (row = 0, y = 0; y < H + r; row += 1, y += dy) {
      for (x = (row % 2) * dx / 2; x < W + r; x += dx) {
        hexPath(bx, x, y, r, Math.PI / 6);
        bx.stroke();
      }
    }
    var seed = 7;
    var R = function () {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    bx.lineWidth = 1.5;
    var i;
    var j;
    for (i = 0; i < 26; i += 1) {
      x = R() * W;
      y = R() * H;
      bx.strokeStyle = R() < 0.5 ? '#5ef2c214' : '#8fb8ff12';
      bx.beginPath();
      bx.moveTo(x, y);
      for (j = 0; j < 3; j += 1) {
        if (j % 2) y += (R() - 0.5) * 120;
        else x += (R() - 0.5) * 160;
        bx.lineTo(x, y);
      }
      bx.stroke();
      bx.fillStyle = bx.strokeStyle;
      bx.beginPath();
      bx.arc(x, y, 2.5, 0, 6.3);
      bx.fill();
    }
    var pw = U * 0.085;
    bx.lineJoin = 'round';
    bx.lineCap = 'round';
    var line = function (w, c, dyOff) {
      dyOff = dyOff || 0;
      bx.beginPath();
      PTS.forEach(function (p, idx) {
        bx[idx ? 'lineTo' : 'moveTo'](p[0], p[1] + dyOff);
      });
      bx.strokeStyle = c;
      bx.lineWidth = w;
      bx.stroke();
    };
    line(pw + 16, '#00000055', 5);
    line(pw + 10, '#4a3a70');
    line(pw + 6, '#0a0613');
    line(pw + 2, '#1e1533');
    line(pw * 0.62, '#170f28');
    line(2, '#ffffff10', -pw * 0.42);
  }

  function TR() {
    return U * 0.058;
  }

  var motes = Array.from({ length: 36 }, function () {
    return { x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 };
  });

  function metal(x0, y0, x1, y1, cs) {
    var g = cx.createLinearGradient(x0, y0, x1, y1);
    cs.forEach(function (c, i) {
      g.addColorStop(i / (cs.length - 1), c);
    });
    return g;
  }

  function sphere(lx, ly, r, cs) {
    var g = cx.createRadialGradient(lx, ly, r * 0.05, 0, 0, r);
    cs.forEach(function (c, i) {
      g.addColorStop(i / (cs.length - 1), c);
    });
    return g;
  }

  function octo(x, y, r) {
    cx.beginPath();
    var i;
    for (i = 0; i < 8; i += 1) {
      var a = Math.PI / 8 + i * Math.PI / 4;
      cx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
    }
    cx.closePath();
  }

  function shade(on) {
    cx.shadowColor = on ? 'rgba(0,0,0,.65)' : 'transparent';
    cx.shadowBlur = on ? 6 * DPR : 0;
    cx.shadowOffsetX = on ? 2 * DPR : 0;
    cx.shadowOffsetY = on ? 4 * DPR : 0;
  }

  function drawTower(x, y, r, tw, T, t) {
    var lv = tw.lv;
    var a = tw.ang != null ? tw.ang : -Math.PI / 2;
    var k = tw.kick || 0;
    var pulse = 0.5 + 0.5 * Math.sin(t * 3 + x * 0.1);
    cx.save();
    shade(1);
    octo(x, y, r * 1.1);
    cx.fillStyle = metal(x - r, y - r, x + r, y + r, ['#7b6ca0', '#2e2446', '#140e22']);
    cx.fill();
    shade(0);
    cx.strokeStyle = '#07040d';
    cx.lineWidth = 1.5;
    cx.stroke();
    octo(x, y, r * 0.9);
    cx.fillStyle = metal(x - r, y - r, x + r, y + r, ['#0f0a1a', '#2b2244']);
    cx.fill();
    var i;
    for (i = 0; i < 8; i += 1) {
      var q = Math.PI / 8 + i * Math.PI / 4;
      cx.fillStyle = '#b4a8d6';
      cx.beginPath();
      cx.arc(x + Math.cos(q) * r * 0.99, y + Math.sin(q) * r * 0.99, 1.3, 0, 6.3);
      cx.fill();
    }
    cx.beginPath();
    cx.arc(x, y, r * 0.74, 0, 6.3);
    cx.strokeStyle = T.col + (lv >= 3 ? 'dd' : '40');
    cx.lineWidth = lv >= 3 ? 2.5 : 1.5;
    if (lv >= 3) {
      cx.shadowColor = T.col;
      cx.shadowBlur = (8 + pulse * 8) * DPR;
    }
    cx.stroke();
    cx.shadowBlur = 0;

    cx.translate(x, y);
    cx.rotate(a);
    var lx = (-0.6 * Math.cos(a) - 0.8 * Math.sin(a)) * r;
    var ly = (0.6 * Math.sin(a) - 0.8 * Math.cos(a)) * r;
    var tip = r * 1.3;
    var ty = 0;

    if (tw.type === 'bit') {
      var rk = k * r * 0.28;
      [-1, 1].forEach(function (s) {
        var kk = tw.alt === s ? rk : 0;
        var by = s * r * 0.17;
        cx.fillStyle = metal(0, by - r * 0.07, 0, by + r * 0.07, ['#191428', '#e2dcf2', '#3b3356', '#191428']);
        cx.fillRect(r * 0.1 - kk, by - r * 0.065, r * 1.15, r * 0.13);
        cx.fillStyle = '#120e1e';
        cx.fillRect(r * 0.85 - kk, by - r * 0.08, r * 0.06, r * 0.16);
        cx.fillStyle = T.col;
        cx.fillRect(r * 1.2 - kk, by - r * 0.065, r * 0.08, r * 0.13);
      });
      cx.fillStyle = metal(0, -r * 0.3, 0, r * 0.3, ['#2c2542', '#6d6290', '#2c2542']);
      cx.fillRect(r * 0.45, -r * 0.3, r * 0.16, r * 0.6);
      if (lv >= 2) {
        cx.fillStyle = metal(0, -r * 0.55, 0, -r * 0.4, ['#5b5080', '#2a2340']);
        cx.fillRect(-r * 0.5, -r * 0.52, r * 0.75, r * 0.12);
        cx.fillRect(-r * 0.5, r * 0.4, r * 0.75, r * 0.12);
        cx.fillStyle = T.col;
        cx.fillRect(-r * 0.5, -r * 0.52, r * 0.75, 1.5);
        cx.fillRect(-r * 0.5, r * 0.62, r * 0.75, -1.5);
      }
      shade(1);
      cx.beginPath();
      if (cx.roundRect) cx.roundRect(-r * 0.58, -r * 0.42, r * 1.02, r * 0.84, r * 0.2);
      else cx.rect(-r * 0.58, -r * 0.42, r * 1.02, r * 0.84);
      cx.fillStyle = sphere(lx * 0.45, ly * 0.45, r * 0.85, ['#f4f0fb', '#958ab2', '#3a3256', '#1b1529']);
      cx.fill();
      shade(0);
      cx.strokeStyle = '#07040d';
      cx.lineWidth = 1.2;
      cx.stroke();
      cx.beginPath();
      cx.arc(-r * 0.18, 0, r * 0.17, 0, 6.3);
      cx.fillStyle = '#211a33';
      cx.fill();
      cx.strokeStyle = '#ffffff22';
      cx.stroke();
      cx.fillStyle = T.col;
      cx.shadowColor = T.col;
      cx.shadowBlur = (4 + pulse * 6) * DPR;
      cx.beginPath();
      cx.arc(r * 0.2, 0, r * 0.07, 0, 6.3);
      cx.fill();
      cx.shadowBlur = 0;
      ty = (tw.alt || 1) * r * 0.17;
    } else if (tw.type === 'byte') {
      var brk = k * r * 0.4;
      tip = r * 1.5;
      cx.fillStyle = metal(0, -r * 0.34, 0, r * 0.34, ['#2a1e08', '#8a6a28', '#2a1e08']);
      cx.fillRect(-r * 0.9, -r * 0.32, r * 0.45, r * 0.64);
      cx.fillStyle = metal(0, -r * 0.17, 0, r * 0.17, ['#2a1e08', '#f8e3a0', '#a07c2a', '#3b2c10']);
      cx.fillRect(r * 0.2 - brk, -r * 0.16, r * 1.12, r * 0.32);
      cx.fillStyle = '#2a1e08';
      cx.fillRect(r * 0.62 - brk, -r * 0.17, r * 0.06, r * 0.34);
      cx.fillRect(r * 0.95 - brk, -r * 0.17, r * 0.06, r * 0.34);
      cx.fillStyle = metal(0, -r * 0.24, 0, r * 0.24, ['#241a06', '#c9a654', '#241a06']);
      cx.fillRect(r * 1.26 - brk, -r * 0.23, r * 0.24, r * 0.46);
      cx.fillStyle = '#120c03';
      cx.fillRect(r * 1.33 - brk, -r * 0.23, r * 0.04, r * 0.46);
      cx.fillRect(r * 1.41 - brk, -r * 0.23, r * 0.04, r * 0.46);
      if (lv >= 2) {
        cx.beginPath();
        cx.arc(0, 0, r * 0.7, -1.1, 1.1);
        cx.arc(0, 0, r * 0.58, 1.1, -1.1, true);
        cx.closePath();
        cx.fillStyle = '#4a3712';
        cx.fill();
      }
      shade(1);
      cx.beginPath();
      cx.arc(0, 0, r * 0.6, 0, 6.3);
      cx.fillStyle = sphere(lx * 0.4, ly * 0.4, r * 0.6, ['#fff8e0', '#e2bb5c', '#7a5a18', '#2a1e08']);
      cx.fill();
      shade(0);
      cx.strokeStyle = '#1a1204';
      cx.lineWidth = 1.2;
      cx.stroke();
      cx.beginPath();
      cx.arc(0, 0, r * 0.38, 0, 6.3);
      cx.strokeStyle = '#00000040';
      cx.stroke();
      for (i = 0; i < 4; i += 1) {
        var qq = i * Math.PI / 2 + 0.78;
        cx.fillStyle = '#3b2c10';
        cx.beginPath();
        cx.arc(Math.cos(qq) * r * 0.49, Math.sin(qq) * r * 0.49, 1.6, 0, 6.3);
        cx.fill();
      }
      cx.beginPath();
      cx.arc(-r * 0.12, 0, r * 0.15, 0, 6.3);
      cx.fillStyle = '#3b2c10';
      cx.fill();
    } else {
      tip = r * 1.05;
      [2.2, -2.2, Math.PI].forEach(function (q) {
        var px = Math.cos(q) * r * 0.55;
        var py = Math.sin(q) * r * 0.55;
        cx.save();
        cx.translate(px, py);
        cx.beginPath();
        cx.arc(0, 0, r * 0.17, 0, 6.3);
        cx.fillStyle = sphere(lx * 0.15, ly * 0.15, r * 0.17, ['#ffffff', '#9cc0ff', '#2b3f7a']);
        cx.fill();
        cx.restore();
      });
      [-1, 1].forEach(function (s) {
        cx.beginPath();
        cx.moveTo(r * 0.15, s * r * 0.24);
        cx.lineTo(r * 1.0, s * r * 0.13);
        cx.strokeStyle = metal(0, s * r * 0.3, 0, s * r * 0.1, ['#20283f', '#c8d4ee', '#20283f']);
        cx.lineWidth = r * 0.1;
        cx.lineCap = 'round';
        cx.stroke();
        cx.fillStyle = T.col;
        cx.shadowColor = T.col;
        cx.shadowBlur = 8 * DPR;
        cx.beginPath();
        cx.arc(r * 1.0, s * r * 0.13, r * 0.06, 0, 6.3);
        cx.fill();
        cx.shadowBlur = 0;
      });
      shade(1);
      cx.beginPath();
      cx.arc(0, 0, r * 0.5, 0, 6.3);
      cx.fillStyle = sphere(lx * 0.4, ly * 0.4, r * 0.5, ['#eef3ff', '#7b8cb8', '#26304e', '#121828']);
      cx.fill();
      shade(0);
      for (i = 1; i <= (lv >= 2 ? 3 : 2); i += 1) {
        cx.beginPath();
        cx.arc(0, 0, r * (0.5 - i * 0.08), 0, 6.3);
        cx.strokeStyle = '#0b0f1e88';
        cx.lineWidth = 1;
        cx.stroke();
      }
      cx.save();
      cx.rotate(t * 0.8);
      cx.shadowColor = T.col;
      cx.shadowBlur = (10 + pulse * 10) * DPR;
      cx.beginPath();
      for (i = 0; i < 6; i += 1) {
        var fq = i * Math.PI / 3;
        var rr = i % 2 ? r * 0.18 : r * 0.3;
        cx[i ? 'lineTo' : 'moveTo'](Math.cos(fq) * rr, Math.sin(fq) * rr);
      }
      cx.closePath();
      cx.fillStyle = sphere(-r * 0.08, -r * 0.08, r * 0.3, ['#ffffff', '#c4dbff', '#5a7fe6']);
      cx.fill();
      cx.restore();
      cx.shadowBlur = 0;
    }

    if (tw.flash > 0) {
      cx.globalCompositeOperation = 'lighter';
      var f = tw.flash / 0.07;
      var fr = r * (tw.type === 'byte' ? 0.75 : 0.5) * (0.6 + f * 0.6);
      var g = cx.createRadialGradient(tip, ty, 0, tip, ty, fr);
      g.addColorStop(0, 'rgba(255,255,255,' + f + ')');
      g.addColorStop(0.4, T.col + 'cc');
      g.addColorStop(1, T.col + '00');
      cx.fillStyle = g;
      cx.beginPath();
      cx.arc(tip, ty, fr, 0, 6.3);
      cx.fill();
      cx.globalCompositeOperation = 'source-over';
    }
    cx.restore();
    for (i = 0; i < lv; i += 1) {
      cx.fillStyle = T.col;
      cx.shadowColor = T.col;
      cx.shadowBlur = 4 * DPR;
      cx.beginPath();
      cx.arc(x - (lv - 1) * 5 + i * 10, y + r * 1.1 + 6, 2.6, 0, 6.3);
      cx.fill();
    }
    cx.shadowBlur = 0;
  }

  function buildKeys() {
    var w = st ? st.wave : startWave;
    var showBin = w === 1;
    $('keys').innerHTML = HEX.split('')
      .map(function (h, i) {
        var tip = '';
        if (helpers && w < 2) {
          tip =
            '<small>' +
            (showBin ? i.toString(2).padStart(4, '0') : String(i)) +
            '</small>';
        }
        return (
          '<button type="button" class="hd-k" data-h="' +
          h +
          '"><b>' +
          h +
          '</b>' +
          tip +
          '</button>'
        );
      })
      .join('');
  }

  function renderTyped(bad) {
    var d = L.waveInfo(st ? st.wave : startWave).d;
    var t = st ? st.typed : '';
    $('typed').innerHTML =
      '<span class="hd-p">0x</span>' +
      Array.from({ length: d }, function (_, i) {
        return '<div class="hd-slot' + (t[i] ? ' f' : '') + '">' + (t[i] || '') + '</div>';
      }).join('') +
      (st && st.combo > 1 ? '<span class="hd-cb">×' + st.combo + '</span>' : '');
    var el = $('typed');
    el.classList.remove('bad');
    if (bad) {
      void el.offsetWidth;
      el.classList.add('bad');
    }
  }

  $('keys').addEventListener('pointerdown', function (e) {
    var k = e.target.closest('.hd-k');
    if (!k) return;
    e.preventDefault();
    press(k.dataset.h);
    k.classList.add('hit');
    setTimeout(function () {
      k.classList.remove('hit');
    }, 90);
  });

  document.addEventListener('keydown', function (e) {
    var k = e.key.toUpperCase();
    if (k.length === 1 && HEX.indexOf(k) >= 0) {
      press(k);
      var b = document.querySelector('.hd-k[data-h="' + k + '"]');
      if (b) {
        b.classList.add('hit');
        setTimeout(function () {
          b.classList.remove('hit');
        }, 90);
      }
    } else if (e.key === 'Escape' || e.key === ' ') {
      e.preventDefault();
      if (sel >= 0) closePop();
      else if (st && !st.over) {
        if (st.paused) resume();
        else pause();
      }
    } else if (e.key === 'Backspace' && st) {
      st.typed = '';
      renderTyped();
    } else if (e.key === 'Enter' && st && st.phase === 'build' && !st.paused) {
      sendWave();
    }
  });

  function newGame() {
    audio();
    sel = -1;
    closePop();
    st = L.createState(startWave);
    closeOv();
    buildKeys();
    renderTyped();
    hud();
  }

  function hud() {
    $('wave').textContent = String(st.wave + 1);
    $('lives').textContent = String(st.lives);
    $('gold').textContent = String(st.gold);
    $('score').textContent = String(st.score);
    var n = $('next');
    n.classList.toggle('on', st.phase === 'build' && !st.over);
    if (st.phase === 'build') {
      n.innerHTML =
        'Send wave ' +
        (st.wave + 1) +
        ' ▸<small>+' +
        L.goldEarly(st.breakT) +
        'g early bonus</small>';
    }
    var tip = $('tip');
    tip.textContent =
      st.phase === 'build'
        ? Object.keys(st.towers).length
          ? 'Build or upgrade, then send'
          : 'Tap a ⊕ slot to build a tower'
        : '';
    tip.style.display = st.phase === 'build' ? '' : 'none';
    if (sel >= 0) refreshPop();
  }

  function sendWave() {
    if (!st || st.phase !== 'build') return;
    var bonus = L.goldEarly(st.breakT);
    if (bonus > 0) {
      st.gold += bonus;
      st.floats.push({ x: W - 70, y: 70, t: 0, txt: '+' + bonus + 'g', c: '#ffd166' });
    }
    st.phase = 'fight';
    st.toSpawn = L.wcfg(st.wave).count;
    st.spawnT = 0.4;
    announce();
    hud();
  }

  function announce() {
    $('banTitle').textContent = 'Wave ' + (st.wave + 1);
    $('banSub').textContent = L.waveInfo(st.wave).sub;
    var b = $('banner');
    b.classList.remove('go');
    void b.offsetWidth;
    b.classList.add('go');
    tone(330, 660, 0.25, 'triangle', 0.07);
    setTimeout(function () {
      tone(495, 990, 0.3, 'triangle', 0.07);
    }, 140);
  }

  function spawn() {
    var w = L.waveInfo(st.wave);
    var c = L.wcfg(st.wave);
    var q;
    var a = 0;
    do {
      q = L.makeBugQuestion(st.wave);
      a += 1;
    } while (
      a < 30 &&
      st.en.some(function (m) {
        return !m.dead && m.ans === q.ans;
      })
    );
    q.label = L.bugLabel(q);
    var roll = Math.random();
    var type =
      st.wave >= 2 && roll < 0.18 ? 'tank' : st.wave >= 1 && roll < 0.4 ? 'run' : 'norm';
    var hp = c.hp * (type === 'tank' ? 2.8 : type === 'run' ? 0.6 : 1);
    var spd =
      (1 / c.trav) *
      (type === 'tank' ? 0.7 : type === 'run' ? 1.45 : 1) *
      (0.92 + Math.random() * 0.16);
    st.en.push({
      v: q.v,
      kind: q.kind,
      ans: q.ans,
      d: q.d,
      label: q.label,
      type: type,
      hp: hp,
      max: hp,
      spd: spd,
      s: 0,
      slowT: 0,
      slowF: 1,
      r: U * (type === 'tank' ? 0.042 : type === 'run' ? 0.026 : 0.032),
      hue: type === 'tank' ? 330 : type === 'run' ? 40 : [12, 22, 0][(Math.random() * 3) | 0],
      wob: Math.random() * 6,
      dead: false
    });
  }

  function press(h) {
    if (!st || st.paused || st.over) return;
    audio();
    var live = st.en.filter(function (m) {
      return !m.dead;
    });
    if (!live.length) return;
    var d = L.waveInfo(st.wave).d;
    st.typed += h;
    var cand = L.candidates(st.en, st.typed);
    if (!cand.length) {
      miss();
      return;
    }
    tone(700 + HEX.indexOf(h) * 40, 900 + HEX.indexOf(h) * 40, 0.05, 'square', 0.03);
    if (st.typed.length >= d) {
      var tgt = L.pickTarget(st.en, st.typed);
      if (tgt) zap(tgt);
      else {
        miss();
        return;
      }
    }
    renderTyped();
  }

  function miss() {
    st.wrong += 1;
    st.combo = 0;
    tone(160, 70, 0.22, 'sawtooth', 0.06);
    renderTyped(true);
    st.typed = '';
    setTimeout(function () {
      if (st && !st.typed) renderTyped();
    }, 260);
    st.floats.push({ x: W / 2, y: H * 0.5, t: 0, txt: 'no match', c: '#ff4d6d' });
  }

  function zap(m) {
    var pos = at(m.s);
    var x = pos[0];
    var y = pos[1];
    var core = PTS[PTS.length - 1];
    m.dead = true;
    st.typed = '';
    st.hexKills += 1;
    st.combo += 1;
    st.maxCombo = Math.max(st.maxCombo, st.combo);
    var d = L.waveInfo(st.wave).d;
    var gain = L.scoreGain(d, st.combo, st.wave);
    var g = L.goldZap(st.combo);
    st.score += gain;
    st.gold += g;
    st.aim = Math.atan2(y - core[1], x - core[0]);
    st.beams.push({
      x1: core[0],
      y1: core[1],
      x2: x,
      y2: y,
      t: 0,
      c: '94,242,194',
      w: 6,
      life: 0.2
    });
    burst(x, y, 'hsl(' + m.hue + ' 95% 65%)', reduce ? 8 : 28);
    st.floats.push(
      { x: x, y: y - 10, t: 0, txt: '0x' + m.ans + ' = ' + m.v, c: '#5ef2c2' },
      { x: x, y: y + 14, t: 0, txt: '+' + g + 'g', c: '#ffd166' }
    );
    if (st.combo % 10 === 0) {
      st.floats.push({
        x: W / 2,
        y: H * 0.4,
        t: 0,
        txt: st.combo + ' streak!',
        c: '#ffd166',
        big: 1
      });
      tone(523, 1046, 0.35, 'triangle', 0.08);
    }
    tone(1400, 180, 0.18, 'sawtooth', 0.05);
    boom(0.09);
    st.shake = Math.max(st.shake, reduce ? 0 : 5);
    renderTyped();
    hud();
  }

  function hurt(e, dmg) {
    if (e.dead) return;
    e.hp -= dmg;
    if (e.hp <= 0) {
      e.dead = true;
      st.towerKills += 1;
      var g = 4 + Math.floor(st.wave / 2);
      st.gold += g;
      st.score += Math.round(5 * (1 + st.wave * 0.25));
      var pos = at(e.s);
      burst(pos[0], pos[1], 'hsl(' + e.hue + ' 95% 65%)', reduce ? 6 : 16);
      st.floats.push({ x: pos[0], y: pos[1], t: 0, txt: '+' + g + 'g', c: '#ffd166' });
      boom(0.04);
      hud();
    }
  }

  function leak(m) {
    m.dead = true;
    var dmg = m.type === 'tank' ? 2 : 1;
    st.lives = Math.max(0, st.lives - dmg);
    st.combo = 0;
    st.flash = 1;
    st.shake = reduce ? 0 : 12;
    st.missed.push(m.label + '<em> → ' + m.ans + '</em>');
    var c = PTS[PTS.length - 1];
    burst(c[0], c[1], '#ff4d6d', reduce ? 8 : 36);
    boom(0.2);
    tone(120, 40, 0.5, 'sawtooth', 0.07);
    st.floats.push({
      x: c[0],
      y: c[1] - 40,
      t: 0,
      txt: 'it was 0x' + m.ans,
      c: '#ff4d6d'
    });
    renderTyped();
    hud();
    if (st.lives <= 0) setTimeout(gameOver, 700);
  }

  function fireTower(i, t, dt) {
    var S = L.tstat(t, U);
    var xy = slotXY(i);
    var x = xy[0];
    var y = xy[1];
    t.cd -= dt;
    var tgt = null;
    var bs = -1;
    st.en.forEach(function (e) {
      if (e.dead) return;
      var ep = at(e.s);
      if (Math.hypot(ep[0] - x, ep[1] - y) <= S.rng && e.s > bs) {
        bs = e.s;
        tgt = e;
      }
    });
    if (!tgt) return;
    var tp = at(tgt.s);
    t.ang = Math.atan2(tp[1] - y, tp[0] - x);
    if (t.cd > 0) return;
    t.cd = 1 / S.rate;
    t.kick = 1;
    t.flash = 0.07;
    var r = TR();
    var ca = Math.cos(t.ang);
    var sa = Math.sin(t.ang);
    if (t.type === 'bit') {
      t.alt = -(t.alt || 1);
      var o = t.alt * r * 0.17;
      st.shots.push({
        k: 'bit',
        x: x + ca * r * 1.3 - sa * o,
        y: y + sa * r * 1.3 + ca * o,
        e: tgt,
        v: 560,
        dmg: S.dmg
      });
      tone(1200, 900, 0.04, 'square', 0.015);
    } else if (t.type === 'byte') {
      st.shots.push({
        k: 'byte',
        x: x + ca * r * 1.5,
        y: y + sa * r * 1.5,
        tx: tp[0],
        ty: tp[1],
        v: 320,
        dmg: S.dmg,
        sp: S.splash
      });
      tone(220, 90, 0.12, 'triangle', 0.05);
      st.shake = Math.max(st.shake, reduce ? 0 : 1.5);
    } else {
      hurt(tgt, S.dmg);
      tgt.slowT = 1.5;
      tgt.slowF = S.slow;
      st.beams.push({
        x1: x + ca * r * 1.05,
        y1: y + sa * r * 1.05,
        x2: tp[0],
        y2: tp[1],
        t: 0,
        c: '143,184,255',
        w: 4,
        life: 0.16,
        zig: 1
      });
      tone(900, 1400, 0.08, 'sine', 0.02);
    }
  }

  var last = performance.now();

  function loop(now) {
    var dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (st && !st.paused && !st.over) update(dt);
    draw();
    requestAnimationFrame(loop);
  }

  function update(dt) {
    var c = L.wcfg(st.wave);
    if (st.phase === 'build') {
      st.breakT -= dt;
      if (st.breakT <= 0) sendWave();
      else if ((st.breakT * 10) | 0 !== (st.lastB | 0)) {
        st.lastB = (st.breakT * 10) | 0;
        var sm = $('next').querySelector('small');
        if (sm) sm.textContent = '+' + L.goldEarly(st.breakT) + 'g early bonus';
      }
    } else {
      if (st.toSpawn > 0) {
        st.spawnT -= dt;
        if (st.spawnT <= 0) {
          spawn();
          st.toSpawn -= 1;
          st.spawnT = c.gap * (0.75 + Math.random() * 0.5);
        }
      } else if (
        !st.en.some(function (e) {
          return !e.dead;
        })
      ) {
        var b = L.goldWaveClear(st.wave);
        st.gold += b;
        st.floats.push({
          x: W / 2,
          y: H * 0.4,
          t: 0,
          txt: 'Wave clear  +' + b + 'g',
          c: '#ffd166',
          big: 1
        });
        st.wave += 1;
        st.phase = 'build';
        st.breakT = 10;
        buildKeys();
        renderTyped();
        hud();
        tone(523, 784, 0.3, 'triangle', 0.07);
      }
    }

    st.en.forEach(function (e) {
      if (e.dead) return;
      if (e.slowT > 0) e.slowT -= dt;
      e.s += e.spd * (e.slowT > 0 ? e.slowF : 1) * dt;
      e.wob += dt * 10;
      if (e.s >= 1) leak(e);
    });

    Object.keys(st.towers).forEach(function (key) {
      var tw = st.towers[key];
      tw.kick = Math.max(0, (tw.kick || 0) - dt * 6);
      tw.flash = Math.max(0, (tw.flash || 0) - dt);
      fireTower(+key, tw, dt);
    });

    st.shots.forEach(function (s) {
      if (s.k === 'bit') {
        if (s.e.dead) {
          s.done = 1;
          return;
        }
        var ep = at(s.e.s);
        var dx = ep[0] - s.x;
        var dy = ep[1] - s.y;
        var dd = Math.hypot(dx, dy);
        var mv = s.v * dt;
        if (dd <= mv + 4) {
          hurt(s.e, s.dmg);
          s.done = 1;
        } else {
          s.x += (dx / dd) * mv;
          s.y += (dy / dd) * mv;
        }
      } else {
        var dx2 = s.tx - s.x;
        var dy2 = s.ty - s.y;
        var dd2 = Math.hypot(dx2, dy2);
        var mv2 = s.v * dt;
        if (dd2 <= mv2) {
          s.done = 1;
          burst(s.tx, s.ty, '#ffd166', reduce ? 5 : 14);
          boom(0.06);
          st.en.forEach(function (e) {
            if (e.dead) return;
            var p = at(e.s);
            if (Math.hypot(p[0] - s.tx, p[1] - s.ty) <= s.sp) hurt(e, s.dmg);
          });
        } else {
          s.x += (dx2 / dd2) * mv2;
          s.y += (dy2 / dd2) * mv2;
        }
      }
    });
    st.shots = st.shots.filter(function (s) {
      return !s.done;
    });
    st.en = st.en.filter(function (e) {
      return !e.dead;
    });
    st.parts.forEach(function (p) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.95;
      p.vy *= 0.95;
    });
    st.parts = st.parts.filter(function (p) {
      return p.t < p.l;
    });
    st.beams.forEach(function (b) {
      b.t += dt;
    });
    st.beams = st.beams.filter(function (b) {
      return b.t < b.life;
    });
    st.floats.forEach(function (f) {
      f.t += dt;
    });
    st.floats = st.floats.filter(function (f) {
      return f.t < 1.3;
    });
    st.shake *= 0.88;
    st.flash *= 0.92;
  }

  function burst(x, y, c, n) {
    if (!st) return;
    var i;
    for (i = 0; i < n; i += 1) {
      var a = Math.random() * 6.28;
      var s = 50 + Math.random() * 200;
      st.parts.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        l: 0.4 + Math.random() * 0.5,
        t: 0,
        c: c,
        r: 1.5 + Math.random() * 2.5
      });
    }
  }

  function pill(x, y, txt, fs, on) {
    cx.font = '700 ' + fs + 'px "JetBrains Mono",monospace';
    var tw = cx.measureText(txt).width + 12;
    cx.fillStyle = on ? '#5ef2c2' : '#0b0714e0';
    cx.beginPath();
    if (cx.roundRect) cx.roundRect(x - tw / 2, y - fs * 0.78, tw, fs * 1.56, 7);
    else cx.rect(x - tw / 2, y - fs * 0.78, tw, fs * 1.56);
    cx.fill();
    if (!on) {
      cx.strokeStyle = '#ffffff22';
      cx.lineWidth = 1;
      cx.stroke();
    }
    cx.fillStyle = on ? '#0b0714' : '#fff';
    cx.fillText(txt, x, y + 1);
  }

  function draw() {
    cx.save();
    cx.clearRect(0, 0, W, H);
    if (st && st.shake > 0.3) {
      cx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
    }
    cx.drawImage(bg, 0, 0, W, H);
    var t = performance.now() / 1000;
    var pw = U * 0.085;

    cx.globalCompositeOperation = 'lighter';
    motes.forEach(function (m) {
      var y = ((((m.y - t * 0.012 * m.z) % 1) + 1) % 1) * H;
      cx.fillStyle = 'rgba(143,184,255,' + (0.08 + m.z * 0.12) + ')';
      cx.beginPath();
      cx.arc(m.x * W + Math.sin(t + m.y * 9) * 6, y, m.z * 1.6, 0, 6.3);
      cx.fill();
    });

    cx.strokeStyle = '#ff7a5933';
    cx.lineWidth = 2;
    cx.lineCap = 'round';
    var d;
    for (d = (t * 36) % 34; d < LEN; d += 34) {
      var p = at(d / LEN);
      cx.save();
      cx.translate(p[0], p[1]);
      cx.rotate(p[2]);
      cx.beginPath();
      cx.moveTo(-3, -5);
      cx.lineTo(3, 0);
      cx.lineTo(-3, 5);
      cx.stroke();
      cx.restore();
    }

    var pg = cx.createRadialGradient(PTS[0][0], 0, 2, PTS[0][0], 0, pw * 1.2);
    pg.addColorStop(0, 'rgba(255,122,89,.8)');
    pg.addColorStop(1, 'rgba(255,122,89,0)');
    cx.fillStyle = pg;
    cx.beginPath();
    cx.ellipse(PTS[0][0], 0, pw * 1.2, pw * (0.6 + Math.sin(t * 4) * 0.08), 0, 0, Math.PI * 2);
    cx.fill();
    cx.globalCompositeOperation = 'source-over';

    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    SLOTS.forEach(function (_, i) {
      var xy = slotXY(i);
      var x = xy[0];
      var y = xy[1];
      var r = TR();
      var tw = st && st.towers[i];
      if (i === sel) {
        var rg = tw ? L.tstat(tw, U).rng : TYPES.bit.rng * U;
        cx.beginPath();
        cx.arc(x, y, rg, 0, 6.3);
        cx.fillStyle = '#5ef2c212';
        cx.fill();
        cx.setLineDash([5, 6]);
        cx.lineDashOffset = -t * 20;
        cx.strokeStyle = '#5ef2c288';
        cx.lineWidth = 1.5;
        cx.stroke();
        cx.setLineDash([]);
      }
      if (!tw) {
        octo(x, y + 3, r);
        cx.fillStyle = '#00000055';
        cx.fill();
        octo(x, y, r);
        cx.fillStyle = metal(x - r, y - r, x + r, y + r, ['#2a2040', '#130d20']);
        cx.fill();
        cx.strokeStyle = i === sel ? '#5ef2c2' : '#3d3060';
        cx.lineWidth = 1.5;
        cx.stroke();
        cx.strokeStyle =
          i === sel ? '#5ef2c2' : 'rgba(94,242,194,' + (0.25 + 0.15 * Math.sin(t * 2 + i)) + ')';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.moveTo(x - 5, y);
        cx.lineTo(x + 5, y);
        cx.moveTo(x, y - 5);
        cx.lineTo(x, y + 5);
        cx.stroke();
        return;
      }
      drawTower(x, y, r, tw, TYPES[tw.type], t);
    });

    var c = PTS[PTS.length - 1];
    var cr = U * 0.06;
    var cgl = cx.createRadialGradient(c[0], c[1], cr * 0.5, c[0], c[1], cr * 2.2);
    cgl.addColorStop(0, 'rgba(94,242,194,.25)');
    cgl.addColorStop(1, 'rgba(94,242,194,0)');
    cx.fillStyle = cgl;
    cx.beginPath();
    cx.arc(c[0], c[1], cr * 2.2, 0, 6.3);
    cx.fill();
    cx.lineWidth = 2.5;
    cx.lineCap = 'round';
    var i;
    for (i = 0; i < 3; i += 1) {
      var o = t * (i % 2 ? -1.2 : 0.9) + i * 2.1;
      cx.strokeStyle = i === 1 ? '#ffd16699' : '#5ef2c299';
      cx.beginPath();
      cx.arc(c[0], c[1], cr * (1.3 + i * 0.18), o, o + 1.6);
      cx.stroke();
    }
    hexPath(cx, c[0], c[1], cr);
    var cg = cx.createRadialGradient(c[0], c[1] - cr * 0.4, 2, c[0], c[1], cr);
    cg.addColorStop(0, '#3e2d68');
    cg.addColorStop(1, '#1a1030');
    cx.fillStyle = cg;
    cx.fill();
    cx.strokeStyle = '#5ef2c2';
    cx.lineWidth = 2;
    cx.shadowColor = '#5ef2c2';
    cx.shadowBlur = 14;
    cx.stroke();
    cx.shadowBlur = 0;
    if (st) {
      cx.save();
      cx.translate(c[0], c[1]);
      cx.rotate(st.aim);
      cx.fillStyle = '#cfc4ee';
      cx.fillRect(0, -4, cr * 1.05, 8);
      cx.fillStyle = '#5ef2c2';
      cx.fillRect(cr, -4, 5, 8);
      cx.restore();
    }
    cx.fillStyle = '#5ef2c2';
    cx.font = '700 13px "Chakra Petch",sans-serif';
    cx.fillText('0x', c[0], c[1] + 1);

    if (!st) {
      cx.restore();
      return;
    }

    st.en.forEach(function (e) {
      var pos = at(e.s);
      var x = pos[0];
      var y = pos[1];
      var a = pos[2];
      var r = e.r;
      cx.fillStyle = '#00000055';
      cx.beginPath();
      cx.ellipse(x, y + r * 0.7, r, r * 0.35, 0, 0, 6.3);
      cx.fill();
      cx.save();
      cx.translate(x, y);
      cx.rotate(a);
      cx.strokeStyle = 'hsl(' + e.hue + ' 50% 30%)';
      cx.lineWidth = 2;
      var k;
      for (k = -1; k <= 1; k += 1) {
        var sw = Math.sin(e.wob + k) * r * 0.25;
        cx.beginPath();
        cx.moveTo(k * r * 0.4, -r * 0.6);
        cx.lineTo(k * r * 0.4 + sw, -r * 1.15);
        cx.moveTo(k * r * 0.4, r * 0.6);
        cx.lineTo(k * r * 0.4 - sw, r * 1.15);
        cx.stroke();
      }
      var ag = cx.createRadialGradient(-r * 0.9, -r * 0.2, r * 0.05, -r * 0.8, 0, r * 0.7);
      ag.addColorStop(0, 'hsl(' + e.hue + ' 80% 55%)');
      ag.addColorStop(1, 'hsl(' + e.hue + ' 60% 22%)');
      cx.fillStyle = ag;
      cx.beginPath();
      cx.ellipse(-r * 0.8, 0, r * 0.6, r * 0.5, 0, 0, 6.3);
      cx.fill();
      cx.strokeStyle = '#00000040';
      cx.lineWidth = 1;
      for (k = 0; k < 2; k += 1) {
        cx.beginPath();
        cx.arc(-r * 0.8, 0, r * (0.25 + k * 0.17), -1.2, 1.2);
        cx.stroke();
      }
      var g = cx.createRadialGradient(-r * 0.2, -r * 0.3, r * 0.1, 0, 0, r);
      g.addColorStop(0, 'hsl(' + e.hue + ' 90% 66%)');
      g.addColorStop(1, 'hsl(' + e.hue + ' 65% 32%)');
      cx.shadowColor = 'hsl(' + e.hue + ' 90% 60%)';
      cx.shadowBlur = 10;
      cx.fillStyle = g;
      cx.beginPath();
      cx.ellipse(0, 0, r, r * 0.82, 0, 0, 6.3);
      cx.fill();
      cx.shadowBlur = 0;
      cx.strokeStyle = '#00000055';
      cx.lineWidth = 1.2;
      cx.beginPath();
      cx.moveTo(-r * 0.9, 0);
      cx.lineTo(r * 0.35, 0);
      cx.stroke();
      cx.fillStyle = 'rgba(255,255,255,.35)';
      cx.beginPath();
      cx.ellipse(-r * 0.15, -r * 0.38, r * 0.38, r * 0.14, -0.2, 0, 6.3);
      cx.fill();
      if (e.type === 'tank') {
        cx.strokeStyle = '#ffffff55';
        cx.lineWidth = 2.5;
        cx.beginPath();
        cx.ellipse(0, 0, r * 0.7, r * 0.55, 0, 0, 6.3);
        cx.stroke();
      }
      cx.fillStyle = '#fff';
      cx.beginPath();
      cx.arc(r * 0.55, -r * 0.28, r * 0.17, 0, 6.3);
      cx.arc(r * 0.55, r * 0.28, r * 0.17, 0, 6.3);
      cx.fill();
      cx.fillStyle = '#0b0714';
      cx.beginPath();
      cx.arc(r * 0.62, -r * 0.28, r * 0.08, 0, 6.3);
      cx.arc(r * 0.62, r * 0.28, r * 0.08, 0, 6.3);
      cx.fill();
      if (e.slowT > 0) {
        cx.strokeStyle = '#8fb8ffaa';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.ellipse(0, 0, r + 3, r * 0.82 + 3, 0, 0, 6.3);
        cx.stroke();
      }
      cx.restore();
      if (e.hp < e.max) {
        var bw = r * 2;
        cx.fillStyle = '#0b0714';
        cx.fillRect(x - bw / 2, y + r + 4, bw, 4);
        cx.fillStyle = e.hp / e.max > 0.4 ? '#5ef2c2' : '#ff4d6d';
        cx.fillRect(x - bw / 2, y + r + 4, bw * Math.max(0, e.hp / e.max), 4);
      }
    });

    st.en.forEach(function (e) {
      var pos = at(e.s);
      var on = st.typed && e.ans.startsWith(st.typed);
      var fs = e.kind === 'bin' && e.label.length > 4 ? 12 : e.kind === 'bin' ? 14 : 17;
      if (on) {
        cx.strokeStyle = '#5ef2c2';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.arc(pos[0], pos[1], e.r + 7, 0, 6.3);
        cx.stroke();
      }
      pill(pos[0], pos[1] - e.r - fs * 0.9, e.label, fs, on);
    });

    st.shots.forEach(function (s) {
      cx.fillStyle = s.k === 'bit' ? '#5ef2c2' : '#ffd166';
      cx.shadowColor = cx.fillStyle;
      cx.shadowBlur = 10;
      cx.beginPath();
      cx.arc(s.x, s.y, s.k === 'bit' ? 3 : 5.5, 0, 6.3);
      cx.fill();
    });
    cx.shadowBlur = 0;

    cx.globalCompositeOperation = 'lighter';
    st.beams.forEach(function (b) {
      var k = 1 - b.t / b.life;
      cx.strokeStyle = 'rgba(' + b.c + ',' + k + ')';
      cx.lineWidth = b.w * k + 1;
      cx.shadowColor = 'rgb(' + b.c + ')';
      cx.shadowBlur = 16;
      cx.beginPath();
      cx.moveTo(b.x1, b.y1);
      if (b.zig) {
        var n = 6;
        var dx = (b.x2 - b.x1) / n;
        var dy = (b.y2 - b.y1) / n;
        var l = Math.hypot(dx, dy) || 1;
        var j;
        for (j = 1; j < n; j += 1) {
          var jj = (Math.random() - 0.5) * 10;
          cx.lineTo(b.x1 + dx * j - (dy / l) * jj, b.y1 + dy * j + (dx / l) * jj);
        }
      }
      cx.lineTo(b.x2, b.y2);
      cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,' + k + ')';
      cx.lineWidth = 1.5;
      cx.stroke();
    });
    cx.shadowBlur = 0;
    st.parts.forEach(function (p) {
      cx.globalAlpha = 1 - p.t / p.l;
      cx.fillStyle = p.c;
      cx.beginPath();
      cx.arc(p.x, p.y, p.r, 0, 6.3);
      cx.fill();
    });
    cx.globalAlpha = 1;
    cx.globalCompositeOperation = 'source-over';
    st.floats.forEach(function (f) {
      cx.globalAlpha = 1 - f.t / 1.3;
      cx.fillStyle = f.c;
      cx.font = f.big
        ? '700 30px "Chakra Petch",sans-serif'
        : '700 14px "JetBrains Mono",monospace';
      var m = f.big ? W / 2 : Math.min(W - 70, Math.max(70, f.x));
      cx.fillText(f.txt, m, f.y - f.t * 36);
    });
    cx.globalAlpha = 1;
    if (st.flash > 0.02) {
      cx.fillStyle = 'rgba(255,77,109,' + st.flash * 0.35 + ')';
      cx.fillRect(-20, -20, W + 40, H + 40);
    }
    cx.restore();
  }

  var ro = new ResizeObserver(size);
  ro.observe(field);
  size();
  requestAnimationFrame(loop);

  cv.addEventListener('pointerdown', function (e) {
    if (!st || st.paused || st.over) return;
    audio();
    var b = cv.getBoundingClientRect();
    var x = e.clientX - b.left;
    var y = e.clientY - b.top;
    var bestI = -1;
    var bd = Math.max(30, U * 0.07);
    SLOTS.forEach(function (_, i) {
      var sx = slotXY(i);
      var d = Math.hypot(sx[0] - x, sx[1] - y);
      if (d < bd) {
        bd = d;
        bestI = i;
      }
    });
    if (bestI < 0 || bestI === sel) {
      closePop();
      return;
    }
    sel = bestI;
    refreshPop();
    pop.classList.add('on');
    placePop();
  });

  function refreshPop() {
    if (sel < 0 || !st) return;
    var tw = st.towers[sel];
    if (!tw) {
      pop.innerHTML =
        '<h3>Build a tower</h3>' +
        Object.keys(TYPES)
          .map(function (k) {
            var T = TYPES[k];
            return (
              '<button type="button" data-b="' +
              k +
              '"' +
              (st.gold < T.cost ? ' disabled' : '') +
              '><i style="background:' +
              T.col +
              '"></i><span>' +
              T.name +
              '<small>' +
              T.note +
              '</small></span><em>' +
              T.cost +
              'g</em></button>'
            );
          })
          .join('');
    } else {
      var T = TYPES[tw.type];
      var up = L.upgradeCost(tw.type, tw.lv);
      var ref = L.sellRefund(tw.inv);
      pop.innerHTML =
        '<h3>' +
        T.name +
        ' · lv ' +
        tw.lv +
        '</h3>' +
        (tw.lv < 3
          ? '<button type="button" data-u' +
            (st.gold < up ? ' disabled' : '') +
            '><i style="background:' +
            T.col +
            '"></i><span>Upgrade<small>more damage &amp; range</small></span><em>' +
            up +
            'g</em></button>'
          : '<p class="hd-pop-max">Max level</p>') +
        '<button type="button" data-s><i style="background:#ff4d6d"></i><span>Sell</span><em>+' +
        ref +
        'g</em></button>';
    }
  }

  function placePop() {
    var xy = slotXY(sel);
    var pw = 196;
    var ph = pop.offsetHeight || 170;
    var l = xy[0] - pw / 2;
    var tp = xy[1] + U * 0.06;
    if (tp + ph > H - 6) tp = xy[1] - U * 0.06 - ph;
    pop.style.left = Math.max(6, Math.min(W - pw - 6, l)) + 'px';
    pop.style.top = Math.max(6, tp) + 'px';
  }

  function closePop() {
    sel = -1;
    pop.classList.remove('on');
  }

  pop.addEventListener('click', function (e) {
    var b = e.target.closest('button');
    if (!b || b.disabled || !st || sel < 0) return;
    if (b.dataset.b) {
      var T = TYPES[b.dataset.b];
      st.gold -= T.cost;
      st.towers[sel] = {
        type: b.dataset.b,
        lv: 1,
        cd: 0,
        ang: -Math.PI / 2,
        inv: T.cost
      };
      st.built += 1;
      tone(440, 880, 0.15, 'triangle', 0.06);
    } else if ('u' in b.dataset) {
      var tw = st.towers[sel];
      var up = L.upgradeCost(tw.type, tw.lv);
      st.gold -= up;
      tw.inv += up;
      tw.lv += 1;
      tone(600, 1200, 0.2, 'triangle', 0.06);
    } else if ('s' in b.dataset) {
      st.gold += L.sellRefund(st.towers[sel].inv);
      delete st.towers[sel];
      tone(500, 200, 0.15, 'triangle', 0.05);
    }
    closePop();
    hud();
  });

  $('next').addEventListener('click', function () {
    audio();
    sendWave();
  });

  function openOv(html) {
    $('card').innerHTML = html;
    $('ov').classList.add('on');
  }

  function closeOv() {
    $('ov').classList.remove('on');
  }

  function waveChips() {
    return (
      '<div class="hd-chips">' +
      WAVES.map(function (w, i) {
        return (
          '<button type="button" data-w="' +
          i +
          '" class="' +
          (i === startWave ? 'on' : '') +
          '">' +
          (i + 1) +
          ': ' +
          w.sub.replace(' → ', '→') +
          '</button>'
        );
      }).join('') +
      '</div>'
    );
  }

  function bindChips() {
    document.querySelectorAll('.hd-chips button').forEach(function (b) {
      b.addEventListener('click', function () {
        startWave = +b.dataset.w;
        document.querySelectorAll('.hd-chips button').forEach(function (x) {
          x.classList.toggle('on', x === b);
        });
        if (!st) {
          buildKeys();
          renderTyped();
        }
      });
    });
  }

  function title() {
    openOv(
      '<h1>HEX<br>DEFENDER</h1>' +
        '<p>Number bugs are marching on your core. Build towers along the path, then type each bug\'s number in <b class="hd-mint">hex</b> to zap it instantly.</p>' +
        '<ul><li><b>Towers</b> chip away on their own. <b>Zaps</b> kill outright and pay double gold.</li>' +
        '<li><b>0–9</b> then <b>A=10 B=11 C=12 D=13 E=14 F=15</b></li>' +
        '<li>4 bits make one hex digit: <b>1011 = B</b></li>' +
        '<li>Two digits count 16s then 1s: <b>B7 = 11×16 + 7 = 183</b></li>' +
        '<li>Ten bugs through and the core falls.</li></ul>' +
        '<p class="hd-start-label">Start at wave</p>' +
        waveChips() +
        '<button type="button" class="hd-play" id="go">Play</button>' +
        (best ? '<p class="hd-best">Best ' + best + '</p>' : '')
    );
    bindChips();
    $('go').addEventListener('click', newGame);
  }

  function toTitle() {
    st = null;
    closePop();
    $('next').classList.remove('on');
    renderTyped();
    buildKeys();
    title();
  }

  function pause() {
    if (!st || st.over) return;
    st.paused = true;
    closePop();
    openOv(
      '<h2>Paused</h2><p>Wave ' +
        (st.wave + 1) +
        ' · score ' +
        st.score +
        '</p><button type="button" class="hd-play" id="res">Resume</button>' +
        '<button type="button" class="hd-sec" id="quit">Quit to title</button>' +
        '<button type="button" class="hd-sec" id="help">Key helpers: ' +
        (helpers ? 'on' : 'off') +
        '</button>'
    );
    $('res').addEventListener('click', resume);
    $('quit').addEventListener('click', toTitle);
    $('help').addEventListener('click', function () {
      helpers = !helpers;
      buildKeys();
      $('help').textContent = 'Key helpers: ' + (helpers ? 'on' : 'off');
    });
  }

  function resume() {
    if (!st) return;
    st.paused = false;
    closeOv();
    last = performance.now();
  }

  function gameOver() {
    st.over = true;
    closePop();
    hud();
    var acc = L.accuracy(st.hexKills, st.wrong);
    var nb = st.score > best;
    if (nb) {
      best = st.score;
      L.writeBest(window.localStorage, best);
    }
    var ms = Array.from(new Set(st.missed)).slice(-8);
    openOv(
      '<h2>' +
        (nb ? 'New best!' : 'Core breached') +
        '</h2><p>You held out to wave ' +
        (st.wave + 1) +
        ' with ' +
        st.built +
        ' tower' +
        (st.built === 1 ? '' : 's') +
        ' built.</p>' +
        '<div class="hd-big"><div><b>' +
        st.score +
        '</b><span>score</span></div><div><b>' +
        st.hexKills +
        '</b><span>hex zaps</span></div><div><b>' +
        acc +
        '%</b><span>accuracy</span></div></div>' +
        (ms.length
          ? '<p class="hd-miss-label">The ones that got through:</p><div class="hd-miss">' +
            ms
              .map(function (m) {
                return '<span>' + m + '</span>';
              })
              .join('') +
            '</div>'
          : '') +
        '<button type="button" class="hd-play" id="again">Play again</button>' +
        '<button type="button" class="hd-sec" id="ttl">Change start wave</button>'
    );
    $('again').addEventListener('click', newGame);
    $('ttl').addEventListener('click', toTitle);
  }

  $('pauseBtn').addEventListener('click', function () {
    if (st && !st.over) {
      if (st.paused) resume();
      else pause();
    }
  });

  $('muteBtn').addEventListener('click', function () {
    setMuted(!muted);
    audio();
  });

  document.addEventListener('visibilitychange', function () {
    if (document.hidden && st && !st.over && !st.paused) pause();
  });

  setMuted(muted);
  buildKeys();
  renderTyped();
  title();
})();
