(function () {
  'use strict';

  var board = document.getElementById('demo-board');
  var note = document.getElementById('demo-note');
  var targetNode = document.getElementById('demo-target');
  var nextBtn = document.getElementById('demo-next');
  if (!board || !note || !targetNode) return;

  var COLORS = ['#2a2622', '#3a2d25', '#4a3226', '#5c3a2b'];
  var orders = [13, 10, 6, 15, 9, 7];
  var cursor = 0;
  var tiles = [8, 4, 2, 1];
  var selected = new Set();

  function paint() {
    var target = orders[cursor];
    var sum = 0;
    selected.forEach(function (i) {
      sum += tiles[i];
    });
    targetNode.textContent = String(target);
    board.innerHTML = tiles
      .map(function (v, i) {
        var on = selected.has(i);
        var k = Math.log2(v);
        return (
          '<button type="button" class="demo-tile' +
          (on ? ' on' : '') +
          '" data-i="' +
          i +
          '" style="background:' +
          COLORS[k] +
          '"><span class="v">' +
          v +
          '</span><span class="b">' +
          v.toString(2).padStart(4, '0') +
          '</span></button>'
        );
      })
      .join('');
    board.querySelectorAll('.demo-tile').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var i = +btn.dataset.i;
        if (selected.has(i)) selected.delete(i);
        else selected.add(i);
        paint();
      });
    });
    if (sum === target) {
      note.textContent = 'That fills the order. In Bit Merge, new tiles spawn and the next order arrives.';
    } else if (sum > target) {
      note.textContent = 'Over ' + target + '. Clear a tile, or tap Clear in the full game.';
    } else {
      note.textContent = 'Tap tiles that add up to ' + target + '.';
    }
  }

  if (nextBtn) {
    nextBtn.addEventListener('click', function () {
      cursor = (cursor + 1) % orders.length;
      selected.clear();
      paint();
    });
  }

  var bestLine = document.getElementById('landing-best');
  try {
    var best = Number(JSON.parse(localStorage.getItem('bm-best') || '0'));
    if (bestLine && Number.isFinite(best) && best > 0) {
      bestLine.hidden = false;
      bestLine.textContent = 'Best Bit Merge score on this browser: ' + best.toLocaleString('en-US') + '.';
    }
  } catch (error) {
    /* This browser is not keeping the score. */
  }

  paint();
})();
