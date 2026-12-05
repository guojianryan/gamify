(function () {
  'use strict';

  var L = window.HexDefenderLogic;
  if (!L) return;

  var $ = function (id) {
    return document.getElementById(id);
  };

  var reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  var st = null;
  var startWave = 0;
  var muted = false;
  var best = L.readBest(window.localStorage);
  var helpers = true;
  var ac = null;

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
  var W = 300;
  var H = 400;
  var DPR = 1;

  function size() {
    DPR = Math.min(2, window.devicePixelRatio || 1);
    W = field.clientWidth;
    H = field.clientHeight;
    cv.width = W * DPR;
    cv.height = H * DPR;
    cx.setTransform(DPR, 0, 0, DPR, 0, 0);
  }

  var ro = new ResizeObserver(size);
  ro.observe(field);
  size();

  var stars = Array.from({ length: 90 }, function () {
    return { x: Math.random(), y: Math.random(), z: 0.3 + Math.random() * 0.7 };
  });

  function buildKeys() {
    var w = st ? st.wave : startWave;
    var showBin = w === 1;
    $('keys').innerHTML = L.HEX.split('')
      .map(function (h, i) {
        var tip = '';
        if (helpers && w < 2) {
          tip =
            '<small>' +
            (showBin ? i.toString(2).padStart(4, '0') : String(i)) +
            '</small>';
        }
        return '<button type="button" class="hd-k" data-h="' + h + '"><b>' + h + '</b>' + tip + '</button>';
      })
      .join('');
  }

  function renderTyped(bad) {
    var info = L.waveInfo(st ? st.wave : startWave);
    var d = info.d;
    var t = st ? st.typed : '';
    $('typed').innerHTML =
      '<span class="hd-p">0x</span>' +
      Array.from({ length: d }, function (_, i) {
        return '<div class="hd-slot' + (t[i] ? ' f' : '') + '">' + (t[i] || '') + '</div>';
      }).join('');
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
    if (k.length === 1 && L.HEX.indexOf(k) >= 0) {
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
      if (st && !st.over) {
        if (st.paused) resume();
        else pause();
      }
    } else if (e.key === 'Backspace' && st) {
      st.typed = '';
      renderTyped();
    }
  });

  function hud() {
    $('wave').textContent = String(st.wave + 1);
    $('combo').textContent = '×' + st.combo;
    $('score').textContent = String(st.score);
  }

  function announce() {
    var w = L.waveInfo(st.wave);
    $('banTitle').textContent = 'Wave ' + (st.wave + 1);
    $('banSub').textContent = w.sub;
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
    var info = L.waveInfo(st.wave);
    var q;
    var a = 0;
    do {
      q = L.makeQuestion(st.wave);
      a += 1;
    } while (a < 30 && st.met.some(function (m) {
      return !m.dead && m.ans === q.ans;
    }));
    var label = L.meteorLabel(q);
    var r = info.d === 2 && q.kind === 'bin' ? 40 : 32;
    var n = 9;
    var verts = Array.from({ length: n }, function () {
      return 0.78 + Math.random() * 0.28;
    });
    var hues = [12, 22, 330, 280, 40];
    st.met.push({
      v: q.v,
      kind: q.kind,
      ans: q.ans,
      d: q.d,
      label: label,
      r: r,
      x: r + 10 + Math.random() * (W - 2 * r - 20),
      y: -r,
      vy: (H / L.cfg(st.wave).fall) * (0.85 + Math.random() * 0.3),
      rot: Math.random() * 6,
      vr: (Math.random() - 0.5) * 0.8,
      verts: verts,
      hue: hues[(Math.random() * hues.length) | 0],
      dead: false
    });
  }

  function press(h) {
    if (!st || st.paused || st.over) return;
    audio();
    var d = L.waveInfo(st.wave).d;
    st.typed += h;
    var cand = L.candidates(st.met, st.typed);
    if (!cand.length) {
      miss();
      return;
    }
    tone(700 + L.HEX.indexOf(h) * 40, 900 + L.HEX.indexOf(h) * 40, 0.05, 'square', 0.03);
    if (st.typed.length >= d) {
      var tgt = L.pickTarget(st.met, st.typed);
      if (tgt) fire(tgt);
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
    hud();
    tone(160, 70, 0.22, 'sawtooth', 0.06);
    renderTyped(true);
    st.typed = '';
    setTimeout(function () {
      if (st && !st.typed) renderTyped();
    }, 260);
    st.floats.push({ x: W / 2, y: H - 90, t: 0, txt: 'no match', c: '#ff4d6d' });
  }

  function fire(m) {
    m.dead = true;
    st.typed = '';
    st.hits += 1;
    st.combo += 1;
    st.maxCombo = Math.max(st.maxCombo, st.combo);
    var d = L.waveInfo(st.wave).d;
    var gain = L.scoreGain(d, st.combo, st.wave);
    st.score += gain;
    var tx = W / 2;
    var ty = H - 34;
    st.aim = Math.atan2(m.y - ty, m.x - tx);
    st.lasers.push({
      x1: tx + Math.cos(st.aim) * 30,
      y1: ty + Math.sin(st.aim) * 30,
      x2: m.x,
      y2: m.y,
      t: 0
    });
    burst(m.x, m.y, 'hsl(' + m.hue + ' 95% 65%)', reduce ? 8 : 28);
    st.floats.push(
      { x: m.x, y: m.y, t: 0, txt: '0x' + m.ans + ' = ' + m.v, c: '#5ef2c2' },
      { x: m.x, y: m.y + 22, t: 0, txt: '+' + gain, c: '#ffd166' }
    );
    if (st.combo && st.combo % 10 === 0) {
      st.floats.push({
        x: W / 2,
        y: H * 0.45,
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
    onKill();
    hud();
    renderTyped();
  }

  function onKill() {
    var next = L.afterKill(st);
    st.kills = next.kills;
    if (next.waveAdvanced) {
      st.wave = next.wave;
      buildKeys();
      renderTyped();
      announce();
    }
  }

  function burst(x, y, c, n) {
    var i;
    for (i = 0; i < n; i += 1) {
      var a = Math.random() * 6.28;
      var s = 60 + Math.random() * 240;
      st.parts.push({
        x: x,
        y: y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        l: 0.5 + Math.random() * 0.6,
        t: 0,
        c: c,
        r: 1.5 + Math.random() * 3
      });
    }
  }

  function hitGround(m) {
    m.dead = true;
    st.shields -= 1;
    st.combo = 0;
    st.flash = 1;
    st.shake = reduce ? 0 : 14;
    st.missed.push(m.label + '<em> → ' + m.ans + '</em>');
    burst(m.x, H - 26, '#ff4d6d', reduce ? 8 : 40);
    boom(0.2);
    tone(120, 40, 0.5, 'sawtooth', 0.07);
    st.floats.push({ x: m.x, y: H - 70, t: 0, txt: 'it was 0x' + m.ans, c: '#ff4d6d' });
    onKill();
    hud();
    if (st.shields <= 0) setTimeout(gameOver, 700);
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
    st.t += dt;
    var c = L.cfg(st.wave);
    st.spawnT -= dt;
    if (st.spawnT <= 0 && st.met.filter(function (m) {
      return !m.dead;
    }).length < c.max) {
      spawn();
      st.spawnT = c.gap * (0.7 + Math.random() * 0.6);
    }
    st.met.forEach(function (m) {
      if (m.dead) return;
      m.y += m.vy * dt;
      m.rot += m.vr * dt;
      if (m.y + m.r * 0.6 >= H - 30) hitGround(m);
    });
    st.met = st.met.filter(function (m) {
      return !m.dead;
    });
    st.parts.forEach(function (p) {
      p.t += dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 0.96;
      p.vy = p.vy * 0.96 + 120 * dt;
    });
    st.parts = st.parts.filter(function (p) {
      return p.t < p.l;
    });
    st.lasers.forEach(function (l) {
      l.t += dt;
    });
    st.lasers = st.lasers.filter(function (l) {
      return l.t < 0.18;
    });
    st.floats.forEach(function (f) {
      f.t += dt;
    });
    st.floats = st.floats.filter(function (f) {
      return f.t < 1.2;
    });
    st.shake *= 0.88;
    st.flash *= 0.92;
  }

  function draw() {
    cx.save();
    cx.clearRect(0, 0, W, H);
    if (st && st.shake > 0.3) {
      cx.translate((Math.random() - 0.5) * st.shake, (Math.random() - 0.5) * st.shake);
    }
    var t = performance.now() / 1000;
    stars.forEach(function (s) {
      var y = (s.y * H + t * 12 * s.z) % H;
      cx.globalAlpha = 0.25 + s.z * 0.6 * (0.7 + 0.3 * Math.sin(t * 2 + s.x * 40));
      cx.fillStyle = '#e9e2ff';
      cx.fillRect(s.x * W, y, s.z * 1.8, s.z * 1.8);
    });
    cx.globalAlpha = 1;

    var g = cx.createLinearGradient(0, H - 40, 0, H);
    g.addColorStop(0, '#2b1a49');
    g.addColorStop(1, '#1a0f2e');
    cx.fillStyle = g;
    cx.fillRect(0, H - 30, W, 30);
    var sh = st ? st.shields : 3;
    var i;
    for (i = 0; i < 3; i += 1) {
      var x = W * (0.18 + i * 0.32);
      var on = i < sh;
      cx.beginPath();
      cx.arc(x, H - 30, 26, Math.PI, 0);
      cx.strokeStyle = on ? '#5ef2c2' : '#3a2c55';
      cx.lineWidth = 3;
      cx.shadowColor = '#5ef2c2';
      cx.shadowBlur = on ? 12 : 0;
      cx.stroke();
      cx.shadowBlur = 0;
      cx.fillStyle = on ? '#5ef2c222' : 'transparent';
      cx.fill();
      cx.fillStyle = on ? '#8a7bb0' : '#3a2c55';
      var b;
      for (b = 0; b < 3; b += 1) {
        cx.fillRect(x - 14 + b * 10, H - 30 - (8 + ((b * 7 + i * 3) % 9)), 7, 8 + ((b * 7 + i * 3) % 9));
      }
    }
    if (!st) {
      cx.restore();
      return;
    }

    st.met.forEach(function (m) {
      var tg = cx.createLinearGradient(m.x, m.y - m.r * 3, m.x, m.y);
      tg.addColorStop(0, 'transparent');
      tg.addColorStop(1, 'hsla(' + m.hue + ' 95% 60% / .35)');
      cx.fillStyle = tg;
      cx.beginPath();
      cx.moveTo(m.x - m.r * 0.6, m.y);
      cx.lineTo(m.x, m.y - m.r * 3.2);
      cx.lineTo(m.x + m.r * 0.6, m.y);
      cx.fill();
      cx.save();
      cx.translate(m.x, m.y);
      cx.rotate(m.rot);
      var rg = cx.createRadialGradient(-m.r * 0.3, -m.r * 0.3, m.r * 0.1, 0, 0, m.r);
      rg.addColorStop(0, 'hsl(' + m.hue + ' 80% 62%)');
      rg.addColorStop(1, 'hsl(' + m.hue + ' 60% 28%)');
      cx.fillStyle = rg;
      cx.beginPath();
      m.verts.forEach(function (v, vi) {
        var a = (vi / m.verts.length) * 6.283;
        if (vi) cx.lineTo(Math.cos(a) * m.r * v, Math.sin(a) * m.r * v);
        else cx.moveTo(Math.cos(a) * m.r * v, Math.sin(a) * m.r * v);
      });
      cx.closePath();
      cx.fill();
      cx.fillStyle = '#00000030';
      cx.beginPath();
      cx.arc(m.r * 0.25, m.r * 0.1, m.r * 0.18, 0, 6.3);
      cx.arc(-m.r * 0.3, m.r * 0.35, m.r * 0.12, 0, 6.3);
      cx.fill();
      cx.restore();

      var match = st.typed && m.ans.startsWith(st.typed);
      var fs = m.kind === 'bin' && m.label.length > 4 ? 13 : m.kind === 'bin' ? 15 : 20;
      cx.font = '700 ' + fs + 'px "JetBrains Mono",monospace';
      var tw = cx.measureText(m.label).width + 14;
      cx.fillStyle = match ? '#5ef2c2' : '#0b0714d9';
      cx.beginPath();
      if (cx.roundRect) cx.roundRect(m.x - tw / 2, m.y - fs * 0.8, tw, fs * 1.6, 8);
      else cx.rect(m.x - tw / 2, m.y - fs * 0.8, tw, fs * 1.6);
      cx.fill();
      if (match) {
        cx.strokeStyle = '#5ef2c2';
        cx.lineWidth = 2;
        cx.beginPath();
        cx.arc(m.x, m.y, m.r + 8, 0, 6.3);
        cx.stroke();
      }
      cx.fillStyle = match ? '#0b0714' : '#fff';
      cx.textAlign = 'center';
      cx.textBaseline = 'middle';
      cx.fillText(m.label, m.x, m.y + 1);
    });

    st.lasers.forEach(function (l) {
      var a = 1 - l.t / 0.18;
      cx.strokeStyle = 'rgba(94,242,194,' + a + ')';
      cx.lineWidth = 6 * a + 1;
      cx.shadowColor = '#5ef2c2';
      cx.shadowBlur = 18;
      cx.beginPath();
      cx.moveTo(l.x1, l.y1);
      cx.lineTo(l.x2, l.y2);
      cx.stroke();
      cx.strokeStyle = 'rgba(255,255,255,' + a + ')';
      cx.lineWidth = 2;
      cx.stroke();
      cx.shadowBlur = 0;
    });

    st.parts.forEach(function (p) {
      cx.globalAlpha = 1 - p.t / p.l;
      cx.fillStyle = p.c;
      cx.beginPath();
      cx.arc(p.x, p.y, p.r, 0, 6.3);
      cx.fill();
    });
    cx.globalAlpha = 1;

    var tx = W / 2;
    var ty = H - 34;
    cx.save();
    cx.translate(tx, ty);
    cx.rotate(st.aim + Math.PI / 2);
    cx.fillStyle = '#cfc4ee';
    cx.fillRect(-5, -34, 10, 26);
    cx.fillStyle = '#5ef2c2';
    cx.fillRect(-5, -36, 10, 5);
    cx.restore();
    cx.fillStyle = '#3d2b63';
    cx.beginPath();
    cx.arc(tx, ty + 4, 20, Math.PI, 0);
    cx.fill();
    cx.strokeStyle = '#8a7bb0';
    cx.lineWidth = 2;
    cx.stroke();

    cx.textAlign = 'center';
    cx.textBaseline = 'middle';
    st.floats.forEach(function (f) {
      var a = 1 - f.t / 1.2;
      cx.globalAlpha = a;
      cx.fillStyle = f.c;
      cx.font = f.big
        ? '700 34px "Chakra Petch",sans-serif'
        : '700 15px "JetBrains Mono",monospace';
      cx.fillText(f.txt, f.x < 70 ? 70 : f.x > W - 70 ? W - 70 : f.x, f.y - f.t * 40);
    });
    cx.globalAlpha = 1;

    if (st.flash > 0.02) {
      cx.fillStyle = 'rgba(255,77,109,' + st.flash * 0.35 + ')';
      cx.fillRect(-20, -20, W + 40, H + 40);
    }
    cx.restore();
  }

  requestAnimationFrame(loop);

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
      L.WAVE_META.map(function (w, i) {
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
        if (!st) buildKeys();
      });
    });
  }

  function newGame() {
    audio();
    st = L.createState(startWave);
    closeOv();
    buildKeys();
    renderTyped();
    hud();
    announce();
  }

  function title() {
    openOv(
      '<h1>HEX<br>DEFENDER</h1>' +
        '<p>Meteors carry numbers. Type each one in <b class="hd-mint">hex</b> to blast it before it hits your shields.</p>' +
        '<ul><li><b>0–9</b> then <b>A=10 B=11 C=12 D=13 E=14 F=15</b></li>' +
        '<li>4 bits make one hex digit: <b>1011 = B</b></li>' +
        '<li>Two digits count 16s then 1s: <b>B7 = 11×16 + 7 = 183</b></li>' +
        '<li>Streaks multiply your score. Three hits and it\'s over.</li></ul>' +
        '<p class="hd-start-label">Start at wave</p>' +
        waveChips() +
        '<button type="button" class="hd-play" id="go">Play</button>' +
        (best ? '<p class="hd-best">Best ' + best + '</p>' : '')
    );
    bindChips();
    $('go').addEventListener('click', newGame);
  }

  function pause() {
    if (!st || st.over) return;
    st.paused = true;
    openOv(
      '<h2>Paused</h2><p>Wave ' +
        (st.wave + 1) +
        ' · score ' +
        st.score +
        '</p>' +
        '<button type="button" class="hd-play" id="res">Resume</button>' +
        '<button type="button" class="hd-sec" id="quit">Quit to title</button>' +
        '<button type="button" class="hd-sec" id="help">Key helpers: ' +
        (helpers ? 'on' : 'off') +
        '</button>'
    );
    $('res').addEventListener('click', resume);
    $('quit').addEventListener('click', function () {
      st = null;
      renderTyped();
      buildKeys();
      title();
    });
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
    var acc = L.accuracy(st.hits, st.wrong);
    var nb = st.score > best;
    if (nb) {
      best = st.score;
      L.writeBest(window.localStorage, best);
    }
    var ms = Array.from(new Set(st.missed)).slice(-8);
    openOv(
      '<h2>' +
        (nb ? 'New best!' : 'Shields down') +
        '</h2><p>You reached wave ' +
        (st.wave + 1) +
        '.</p>' +
        '<div class="hd-big"><div><b>' +
        st.score +
        '</b><span>score</span></div><div><b>' +
        acc +
        '%</b><span>accuracy</span></div><div><b>' +
        st.maxCombo +
        '</b><span>best streak</span></div></div>' +
        (ms.length
          ? '<p class="hd-miss-label">The ones that got through:</p><div class="hd-miss">' +
            ms.map(function (m) {
              return '<span>' + m + '</span>';
            }).join('') +
            '</div>'
          : '') +
        '<button type="button" class="hd-play" id="again">Play again</button>' +
        '<button type="button" class="hd-sec" id="ttl">Change start wave</button>'
    );
    $('again').addEventListener('click', newGame);
    $('ttl').addEventListener('click', function () {
      st = null;
      renderTyped();
      buildKeys();
      title();
    });
  }

  $('pauseBtn').addEventListener('click', function () {
    if (st && !st.over) {
      if (st.paused) resume();
      else pause();
    }
  });
  $('muteBtn').addEventListener('click', function () {
    muted = !muted;
    $('muteIc').style.opacity = muted ? '0.35' : '1';
    audio();
  });
  document.addEventListener('visibilitychange', function () {
    if (document.hidden && st && !st.over && !st.paused) pause();
  });

  buildKeys();
  renderTyped();
  title();
})();
