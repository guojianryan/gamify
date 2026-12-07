(function () {
  'use strict';

  var L = window.BitMergeLogic;
  if (!L) return;

  var $ = function (id) {
    return document.getElementById(id);
  };

  var state = null;
  var sel = new Set();
  var best = L.readBest(window.localStorage);

  function bits() {
    return L.LEVELS[state.level].bits;
  }

  function snap() {
    state.hist.push(
      JSON.stringify({
        tiles: state.tiles,
        order: state.order,
        nextO: state.nextO,
        score: state.score,
        combo: state.combo,
        done: state.done,
        skips: state.skips
      })
    );
    if (state.hist.length > 20) state.hist.shift();
  }

  function setMsg(t) {
    $('msg').textContent = t;
  }

  function closeOv() {
    $('ov').classList.remove('on');
  }

  function startLevel(levelIndex) {
    state = L.createLevel(levelIndex);
    sel = new Set();
    closeOv();
    render();
    setMsg('Tap one tile per set bit (9 → 8 + 1).');
  }

  function selected() {
    return Array.from(sel);
  }

  function cover() {
    return L.bitCover(state.tiles, selected());
  }

  function render(fresh, merged) {
    fresh = fresh || [];
    merged = merged || [];
    var lv = L.LEVELS[state.level];
    var b = bits();
    var c = cover();
    var bitsOn = c.overlap ? 0 : c.bits;

    $('lvNum').textContent = 'Level ' + (state.level + 1);
    $('lvName').textContent = lv.name;
    $('score').textContent = String(state.score);
    $('combo').textContent = '×' + Number(state.combo.toFixed(2));
    $('done').textContent = state.done + '/' + L.GOAL;
    $('skipT').textContent = 'Skip ' + state.skips;
    $('skip').disabled = !state.skips;
    $('undo').disabled = !state.hist.length;

    var o = $('order');
    o.className = 'order' + (lv.bin ? ' bin' : '');
    o.textContent = lv.bin ? L.toBin(state.order, b) : String(state.order);

    var nx = $('next');
    nx.className = lv.bin ? 'bin' : '';
    nx.textContent = lv.bin
      ? state.nextO.toString(2).padStart(b, '0')
      : String(state.nextO);

    var reg = $('reg');
    reg.style.setProperty('--n', String(b));
    reg.innerHTML = Array.from({ length: b }, function (_, k) {
      var p = Math.pow(2, b - 1 - k);
      var on = bitsOn & p;
      var want = state.order & p;
      var cls = '';
      if (c.overlap && sel.size) cls = 'on no';
      else if (on) cls = 'on ' + (want ? 'ok' : 'no');
      if (!on && want && !c.overlap && state.level < 3) cls += (cls ? ' ' : '') + 'want';
      return '<div class="' + cls.trim() + '">' + p + '</div>';
    }).join('');

    var exact = L.matchesOrder(state.tiles, selected(), state.order);
    $('ticket').classList.toggle('hit', exact);
    var eq = $('eq');
    var stray = !c.overlap && !!(c.bits & ~state.order);
    eq.classList.toggle('over', c.overlap || stray);
    if (sel.size) {
      var parts = selected()
        .map(function (i) {
          return state.tiles[i];
        })
        .sort(function (a, d) {
          return d - a;
        });
      var note = '';
      if (c.overlap) note = '  (duplicate bit — merge equals first)';
      else if (stray) note = '  (bit not in order)';
      eq.textContent =
        (c.overlap ? parts.reduce(function (a, v) { return a + v; }, 0) : c.bits) +
        ' = ' +
        parts.join(' + ') +
        ' = ' +
        L.toBin(c.overlap ? parts.reduce(function (a, v) { return a + v; }, 0) : c.bits, b) +
        note;
    } else {
      eq.textContent = '';
    }

    $('board').innerHTML = state.tiles
      .map(function (v, i) {
        if (!v) return '<div class="cell"></div>';
        var k = L.idxOf(v);
        var selected = sel.has(i);
        var classes =
          'tile' +
          (selected ? ' sel' : '') +
          (fresh.indexOf(i) >= 0 ? ' pop' : '') +
          (merged.indexOf(i) >= 0 ? ' mg' : '');
        var border = selected ? '' : k < 2 ? '#4a443c' : 'transparent';
        var dots = Array.from({ length: b }, function (_, j) {
          return '<i class="' + (b - 1 - j === k ? 'm' : '') + '"></i>';
        }).join('');
        return (
          '<div class="cell"><div class="' +
          classes +
          '" data-i="' +
          i +
          '" style="background:' +
          L.COLORS[k] +
          ';border-color:' +
          border +
          '"><span class="v">' +
          v +
          '</span><span class="b">' +
          L.toBin(v, b) +
          '</span><span class="d">' +
          dots +
          '</span></div></div>'
        );
      })
      .join('');
  }

  function complete() {
    snap();
    var n = sel.size;
    var perfect = L.isPerfect(n, state.order);
    var gain = L.scoreGain(state.order, state.combo);
    state.score += gain;
    state.combo = L.nextCombo(state.combo, perfect);
    state.done += 1;
    sel.forEach(function (i) {
      state.tiles[i] = 0;
    });
    sel.clear();
    var spawned = L.spawn(state.tiles, bits(), 2 + (Math.random() < 0.4 ? 1 : 0));
    state.tiles = spawned.tiles;
    state.order = state.nextO;
    if (!L.canBuildOrder(state.tiles, state.order, bits())) {
      state.order = L.makeOrder(state.tiles, bits());
    }
    state.nextO = L.makeOrder(state.tiles, bits(), state.order);
    render(spawned.placed);
    $('eq').innerHTML = '<span class="fly">+' + gain + '</span>';
    setMsg(perfect ? 'Cleared — one tile per bit.' : 'Cleared.');
    if (state.score > best) {
      best = state.score;
      L.writeBest(window.localStorage, best);
    }
    if (state.done >= L.GOAL) setTimeout(levelDone, 600);
  }

  function tap(i) {
    if (!state.tiles[i]) return;
    if (sel.has(i)) sel.delete(i);
    else sel.add(i);
    if (L.matchesOrder(state.tiles, selected(), state.order)) {
      complete();
      return;
    }
    var c = cover();
    if (c.overlap || (c.bits & ~state.order)) {
      $('ticket').classList.remove('shake');
      void $('ticket').offsetWidth;
      $('ticket').classList.add('shake');
    }
    render();
  }

  function animateSwipe(moves, merged, placed) {
    var bd = $('board');
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
      render(placed, merged);
      return;
    }
    var oldHTML = {};
    moves.forEach(function (m) {
      if (m.ghost != null) oldHTML[m.ghost] = bd.children[m.ghost].innerHTML;
    });
    render(placed, merged);
    var pos = function (i) {
      var c = bd.children[i];
      return [c.offsetLeft, c.offsetTop];
    };
    var anim = [];
    moves.forEach(function (m) {
      var toPos = pos(m.to);
      var fromPos = pos(m.from);
      var el = bd.children[m.to].firstElementChild;
      if (el && (fromPos[0] !== toPos[0] || fromPos[1] !== toPos[1])) {
        el.classList.add('slide');
        el.style.transition = 'none';
        el.style.transform =
          'translate(' + (fromPos[0] - toPos[0]) + 'px,' + (fromPos[1] - toPos[1]) + 'px)';
        anim.push(el);
      }
      if (m.ghost != null) {
        var gPos = pos(m.ghost);
        var cell = bd.children[m.to];
        var g = document.createElement('div');
        g.className = 'ghost';
        g.innerHTML = oldHTML[m.ghost];
        Object.assign(g.style, {
          left: gPos[0] + 'px',
          top: gPos[1] + 'px',
          width: cell.offsetWidth + 'px',
          height: cell.offsetHeight + 'px'
        });
        bd.appendChild(g);
        anim.push(g);
        g._to =
          'translate(' + (toPos[0] - gPos[0]) + 'px,' + (toPos[1] - gPos[1]) + 'px)';
        setTimeout(function () {
          g.remove();
        }, 160);
      }
    });
    void bd.offsetWidth;
    requestAnimationFrame(function () {
      anim.forEach(function (el) {
        if (el._to) {
          el.style.transform = el._to;
          el.style.opacity = '.6';
        } else {
          el.style.transition = 'transform .13s cubic-bezier(.3,.7,.4,1)';
          el.style.transform = '';
        }
      });
    });
  }

  function doSwipe(dir) {
    var result = L.swipe(state.tiles, dir, bits());
    if (!result.moved) return;
    snap();
    state.tiles = result.tiles;
    sel.clear();
    var spawned = L.spawn(state.tiles, bits(), 1);
    state.tiles = spawned.tiles;
    if (!L.canBuildOrder(state.tiles, state.order, bits())) {
      state.order = L.makeOrder(state.tiles, bits());
      setMsg('Board changed: new order.');
    } else {
      setMsg(
        result.merged.length
          ? 'Merged ' +
              result.merged.length +
              ' pair' +
              (result.merged.length > 1 ? 's' : '') +
              '.'
          : L.solve(state.tiles, state.order)
            ? 'Slid.'
            : 'Merge equals to build a missing bit.'
      );
    }
    animateSwipe(result.moves, result.merged, spawned.placed);
  }

  function levelList() {
    return (
      '<div class="lvl">' +
      L.LEVELS.map(function (l, i) {
        return (
          '<button type="button" data-l="' +
          i +
          '" class="' +
          (i === state.level ? 'cur' : '') +
          '">Level ' +
          (i + 1) +
          ' · ' +
          l.name +
          '<small>' +
          l.desc +
          '</small></button>'
        );
      }).join('') +
      '</div>'
    );
  }

  function bindLevels() {
    document.querySelectorAll('.lvl button').forEach(function (b) {
      b.addEventListener('click', function () {
        startLevel(+b.dataset.l);
      });
    });
  }

  function pauseMenu() {
    $('card').innerHTML =
      '<h2>Paused</h2><p>Score ' +
      state.score +
      ' · best ' +
      best +
      '</p>' +
      '<ul><li>Each order is a number. Tap one power-of-two tile per set bit — 9 needs 8 and 1, not 4+4+1.</li>' +
      '<li>Orders often ask for a bit you still need to build. Swipe equals to merge (4+4 → 8), then tap.</li>' +
      '<li>The register lights each bit you\'ve filled: green if the order needs it, red if not.</li>' +
      '<li>One tile per set bit clears the order and raises your combo by ×0.25.</li></ul>' +
      levelList() +
      '<div class="row"><button type="button" class="go" id="res">Resume</button>' +
      '<button type="button" id="rst">Restart level</button></div>';
    $('ov').classList.add('on');
    bindLevels();
    $('res').addEventListener('click', closeOv);
    $('rst').addEventListener('click', function () {
      startLevel(state.level);
    });
  }

  function levelDone() {
    var nx = Math.min(state.level + 1, L.LEVELS.length - 1);
    $('card').innerHTML =
      '<h2>' +
      L.LEVELS[state.level].name +
      ' cleared</h2><p>' +
      L.GOAL +
      ' orders filled. Score ' +
      state.score +
      '.</p>' +
      levelList() +
      '<div class="row"><button type="button" class="go" id="nxt">' +
      (state.level < L.LEVELS.length - 1 ? 'Next level' : 'Play again') +
      '</button><button type="button" id="rst">Replay</button></div>';
    $('ov').classList.add('on');
    bindLevels();
    $('nxt').addEventListener('click', function () {
      startLevel(state.level < L.LEVELS.length - 1 ? nx : 0);
    });
    $('rst').addEventListener('click', function () {
      startLevel(state.level);
    });
  }

  $('clear').addEventListener('click', function () {
    sel.clear();
    render();
  });
  $('undo').addEventListener('click', function () {
    var h = state.hist.pop();
    if (!h) return;
    var snapState = JSON.parse(h);
    state.tiles = snapState.tiles;
    state.order = snapState.order;
    state.nextO = snapState.nextO;
    state.score = snapState.score;
    state.combo = snapState.combo;
    state.done = snapState.done;
    state.skips = snapState.skips;
    sel.clear();
    render();
    setMsg('Undone.');
  });
  $('hint').addEventListener('click', function () {
    var sol = L.solve(state.tiles, state.order);
    if (!sol) {
      setMsg(
        L.canBuildOrder(state.tiles, state.order, bits())
          ? 'Merge two equal tiles first, then tap the bits.'
          : 'No path to this order: skip this one.'
      );
      return;
    }
    sel.clear();
    render();
    state.combo = 1;
    $('combo').textContent = '×1';
    sol.forEach(function (i) {
      var el = document.querySelector('.tile[data-i="' + i + '"]');
      if (el) el.classList.add('hint');
    });
    setMsg('Try the glowing tiles. Combo reset.');
  });
  $('skip').addEventListener('click', function () {
    if (!state.skips) return;
    snap();
    state.skips -= 1;
    state.combo = 1;
    sel.clear();
    // Skip should hand a target the current tiles can fill without merging.
    state.order = L.makeOrder(state.tiles, bits(), null, Math.random, { ready: true });
    state.nextO = L.makeOrder(state.tiles, bits(), state.order);
    render();
    setMsg('Skipped — tap the bits on screen.');
  });
  $('pauseBtn').addEventListener('click', pauseMenu);

  var bd = $('board');
  var sx = 0;
  var sy = 0;
  var down = false;
  bd.addEventListener('pointerdown', function (e) {
    sx = e.clientX;
    sy = e.clientY;
    down = true;
  });
  bd.addEventListener('pointerup', function (e) {
    if (!down) return;
    down = false;
    var dx = e.clientX - sx;
    var dy = e.clientY - sy;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < 18) {
      var t = e.target.closest('.tile');
      if (t) tap(+t.dataset.i);
      return;
    }
    doSwipe(Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 0 : 1) : dy < 0 ? 2 : 3);
  });
  bd.addEventListener('pointercancel', function () {
    down = false;
  });

  var keys = { ArrowLeft: 0, ArrowRight: 1, ArrowUp: 2, ArrowDown: 3 };
  document.addEventListener('keydown', function (e) {
    if ($('ov').classList.contains('on')) return;
    if (e.key in keys) {
      e.preventDefault();
      doSwipe(keys[e.key]);
    } else if (e.key === 'Escape') {
      sel.clear();
      render();
    }
  });

  startLevel(0);
})();
