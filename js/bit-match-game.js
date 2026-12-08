/**
 * BIT-MATCH // Competitive Number System Memory Card Game
 */
(() => {
  const BEST_KEY = 'bitmatch_best_scores_v1';
  const BOT_RECALL = { rookie: 0.4, scholar: 0.75, master: 0.96 };
  const BLITZ_START_SEC = 60;
  const BLITZ_BONUS_SEC = 4;

  const $ = (id) => document.getElementById(id);

  const dom = {
    board: $('m-board'),
    playModeSeg: $('m-playmode-seg'),
    botGroup: $('m-bot-group'),
    botSeg: $('m-bot-seg'),
    modeSeg: $('m-mode-seg'),
    gridSeg: $('m-grid-seg'),
    btnRestart: $('m-btn-restart'),
    btnSound: $('m-btn-sound'),
    btnHelp: $('m-btn-help'),
    btnPeek: $('m-btn-peek'),
    peeksLeft: $('m-peeks-left'),

    soloHud: $('m-solo-hud'),
    duelHud: $('m-duel-hud'),
    score: $('m-score'),
    best: $('m-best'),
    pairsLeft: $('m-pairs-left'),
    streak: $('m-streak'),
    timerLbl: $('m-timer-lbl'),
    timer: $('m-timer'),

    p1Card: $('m-p1-card'),
    p2Card: $('m-p2-card'),
    p1Name: $('m-p1-name'),
    p2Name: $('m-p2-name'),
    p1Combo: $('m-p1-combo'),
    p2Combo: $('m-p2-combo'),
    p1Score: $('m-p1-score'),
    p2Score: $('m-p2-score'),
    p1Pairs: $('m-p1-pairs'),
    p2Pairs: $('m-p2-pairs'),
    turnPill: $('m-turn-pill'),
    duelRem: $('m-duel-rem'),

    toast: $('m-toast'),
    modalHelp: $('m-modal-help'),
    modalWin: $('m-modal-win'),
    winTag: $('m-win-tag'),
    winTitle: $('m-win-title'),
    winStars: $('m-win-stars'),
    winStat1: $('m-win-stat1'),
    winStat2: $('m-win-stat2'),
    winStat3: $('m-win-stat3'),
    winLbl1: $('m-win-lbl1'),
    winLbl2: $('m-win-lbl2'),
    winLbl3: $('m-win-lbl3'),
    reviewList: $('m-review-list'),
    btnPlayAgain: $('m-btn-play-again'),
  };

  let bestRecords = {};
  try {
    bestRecords = JSON.parse(localStorage.getItem(BEST_KEY) || '{}');
  } catch {
    bestRecords = {};
  }

  const state = {
    playMode: 'solo', // 'solo' | 'blitz' | 'bot' | 'duel'
    botLevel: 'scholar', // 'rookie' | 'scholar' | 'master'
    sysMode: 'bin-dec', // 'bin-dec' | 'bin-hex' | 'dec-hex' | 'mix'
    pairsCount: 8, // 6 | 8 | 12
    soundOn: true,

    dealGen: 0,
    cards: [],
    pairRecap: [],
    flippedIndices: [],
    boardLocked: false,
    gameEnded: false,

    matchedPairs: 0,
    moves: 0,
    peeksLeft: 2,

    // Competitive & Scoring
    turn: 'p1', // 'p1' | 'p2'
    players: {
      p1: { score: 0, pairs: 0, combo: 1, streak: 0 },
      p2: { score: 0, pairs: 0, combo: 1, streak: 0 },
    },
    botMemory: new Map(), // cardIndex -> value

    // Timers
    startedAt: null,
    elapsedSec: 0,
    timeLeftSec: BLITZ_START_SEC,
    timerId: null,
  };

  let toastTimer = null;
  function showToast(msg, ms = 1600) {
    dom.toast.textContent = msg;
    dom.toast.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => dom.toast.classList.add('hidden'), ms);
  }

  function formatTime(sec) {
    const safe = Math.max(0, sec);
    const m = Math.floor(safe / 60);
    const s = safe % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function recordKey() {
    return `${state.playMode}_${state.sysMode}_${state.pairsCount}`;
  }

  function getBestScore() {
    return bestRecords[recordKey()] || 0;
  }

  function saveBestIfHigher(score) {
    const key = recordKey();
    if (score > (bestRecords[key] || 0)) {
      bestRecords[key] = score;
      try {
        localStorage.setItem(BEST_KEY, JSON.stringify(bestRecords));
      } catch {}
      return true;
    }
    return false;
  }

  function formatVal(val, sys, bits) {
    if (sys === 'bin') {
      const b = val.toString(2).padStart(bits, '0');
      return bits === 8 ? `${b.slice(0, 4)} ${b.slice(4)}` : b;
    }
    if (sys === 'hex') {
      const digits = bits === 4 ? 1 : 2;
      return '0x' + val.toString(16).toUpperCase().padStart(digits, '0');
    }
    return String(val);
  }

  function pickUniqueValues(count, bits) {
    const max = (1 << bits) - 1;
    const picked = new Set();
    if (bits === 8) {
      while (picked.size < Math.floor(count / 2)) {
        picked.add(1 + Math.floor(Math.random() * 15));
      }
      while (picked.size < count) {
        picked.add(16 + Math.floor(Math.random() * (max - 15)));
      }
    } else {
      while (picked.size < count) {
        picked.add(1 + Math.floor(Math.random() * max));
      }
    }
    return [...picked];
  }

  function pickTwoSystems() {
    if (state.sysMode === 'bin-dec') return ['bin', 'dec'];
    if (state.sysMode === 'bin-hex') return ['bin', 'hex'];
    if (state.sysMode === 'dec-hex') return ['dec', 'hex'];
    const combos = [
      ['bin', 'dec'],
      ['bin', 'hex'],
      ['dec', 'hex'],
    ];
    return combos[Math.floor(Math.random() * combos.length)];
  }

  function shuffle(arr) {
    for (let i = arr.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function stopTimer() {
    if (state.timerId) {
      clearInterval(state.timerId);
      state.timerId = null;
    }
  }

  function startTimerIfNeeded() {
    if (state.startedAt !== null || state.gameEnded) return;
    if (state.playMode === 'bot' || state.playMode === 'duel') return;

    state.startedAt = Date.now();
    const gen = state.dealGen;

    state.timerId = setInterval(() => {
      if (state.dealGen !== gen || state.gameEnded) return;

      if (state.playMode === 'blitz') {
        state.timeLeftSec = Math.max(0, state.timeLeftSec - 1);
        dom.timer.textContent = formatTime(state.timeLeftSec);
        dom.timer.classList.toggle('urgent', state.timeLeftSec <= 10);
        if (state.timeLeftSec <= 0) {
          finishGame(false);
        }
      } else {
        state.elapsedSec = Math.floor((Date.now() - state.startedAt) / 1000);
        dom.timer.textContent = formatTime(state.elapsedSec);
      }
    }, 1000);
  }

  function isCompetitiveTurnMode() {
    return state.playMode === 'bot' || state.playMode === 'duel';
  }

  function dealNewGame() {
    stopTimer();
    state.dealGen++;
    state.startedAt = null;
    state.elapsedSec = 0;
    state.timeLeftSec = BLITZ_START_SEC;
    state.flippedIndices = [];
    state.boardLocked = false;
    state.gameEnded = false;
    state.matchedPairs = 0;
    state.moves = 0;
    state.peeksLeft = 2;
    state.turn = 'p1';
    state.players = {
      p1: { score: 0, pairs: 0, combo: 1, streak: 0 },
      p2: { score: 0, pairs: 0, combo: 1, streak: 0 },
    };
    state.botMemory.clear();

    const bits = state.pairsCount === 6 ? 4 : 8;
    const values = pickUniqueValues(state.pairsCount, bits);
    const deck = [];
    state.pairRecap = [];

    values.forEach((val, pIdx) => {
      const [sysA, sysB] = pickTwoSystems();
      const labelA = formatVal(val, sysA, bits);
      const labelB = formatVal(val, sysB, bits);

      state.pairRecap.push({ value: val, sysA, labelA, sysB, labelB });
      deck.push({
        id: pIdx * 2,
        value: val,
        sys: sysA,
        label: labelA,
        matched: false,
        flipped: false,
        owner: null,
      });
      deck.push({
        id: pIdx * 2 + 1,
        value: val,
        sys: sysB,
        label: labelB,
        matched: false,
        flipped: false,
        owner: null,
      });
    });

    state.cards = shuffle(deck);
    dom.modalWin.classList.add('hidden');
    dom.botGroup.classList.toggle('hidden', state.playMode !== 'bot');

    renderHud();
    renderBoard();
  }

  function renderHud() {
    const duelMode = isCompetitiveTurnMode();
    dom.soloHud.classList.toggle('hidden', duelMode);
    dom.duelHud.classList.toggle('hidden', !duelMode);

    if (!duelMode) {
      const p1 = state.players.p1;
      dom.score.textContent = p1.score;
      dom.best.textContent = getBestScore();
      dom.pairsLeft.textContent = `${state.matchedPairs} / ${state.pairsCount}`;
      dom.streak.textContent = `x${p1.combo}`;

      if (state.playMode === 'blitz') {
        dom.timerLbl.textContent = 'BLITZ CLOCK';
        dom.timer.textContent = formatTime(state.timeLeftSec);
        dom.timer.classList.toggle('urgent', state.timeLeftSec <= 10);
      } else {
        dom.timerLbl.textContent = 'TIME';
        dom.timer.textContent = formatTime(state.elapsedSec);
        dom.timer.classList.remove('urgent');
      }

      dom.peeksLeft.textContent = state.peeksLeft;
      dom.btnPeek.disabled = state.peeksLeft <= 0 || state.matchedPairs >= state.pairsCount;
    } else {
      dom.p1Name.textContent = state.playMode === 'bot' ? 'YOU' : 'PLAYER 1';
      dom.p2Name.textContent =
        state.playMode === 'bot' ? `ROBO-BOT (${state.botLevel.toUpperCase()})` : 'PLAYER 2';

      dom.p1Score.textContent = state.players.p1.score;
      dom.p2Score.textContent = state.players.p2.score;
      dom.p1Pairs.textContent = `${state.players.p1.pairs} pairs`;
      dom.p2Pairs.textContent = `${state.players.p2.pairs} pairs`;
      dom.p1Combo.textContent = `x${state.players.p1.combo}`;
      dom.p2Combo.textContent = `x${state.players.p2.combo}`;

      dom.p1Card.classList.toggle('active-turn', state.turn === 'p1');
      dom.p2Card.classList.toggle('active-turn', state.turn === 'p2');

      const rem = state.pairsCount - state.matchedPairs;
      dom.duelRem.textContent = `${rem} pair${rem === 1 ? '' : 's'} left`;

      if (state.turn === 'p1') {
        dom.turnPill.textContent = state.playMode === 'bot' ? 'YOUR TURN' : 'PLAYER 1 TURN';
        dom.turnPill.classList.remove('p2-turn');
      } else {
        dom.turnPill.textContent = state.playMode === 'bot' ? '🤖 BOT THINKING...' : 'PLAYER 2 TURN';
        dom.turnPill.classList.add('p2-turn');
      }
    }
  }

  function renderBoard() {
    dom.board.className = `m-board grid-${state.pairsCount}`;
    dom.board.innerHTML = '';

    state.cards.forEach((card, idx) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.id = `m-card-${idx}`;
      const ownerCls = card.owner ? ` owner-${card.owner}` : '';
      btn.className = `m-card sys-${card.sys}${card.flipped ? ' flipped' : ''}${
        card.matched ? ' matched' : ''
      }${ownerCls}`;
      btn.disabled = card.matched;
      btn.setAttribute(
        'aria-label',
        card.flipped || card.matched ? `${card.sys.toUpperCase()} ${card.label}` : 'Face down card'
      );

      const sysTitle = card.sys.toUpperCase();
      const isLong = card.label.length >= 8;

      btn.innerHTML = `
        <div class="m-card-inner">
          <div class="m-face m-face-back">
            <span class="m-back-mark">?</span>
          </div>
          <div class="m-face m-face-front">
            <span class="m-badge">${sysTitle}</span>
            <span class="m-card-val${isLong ? ' long-bin' : ''}">${card.label}</span>
            <span class="m-match-tag">${card.matched ? `= ${card.value} ✓` : ''}</span>
          </div>
        </div>
      `;

      btn.addEventListener('click', () => handleHumanCardClick(idx));
      dom.board.appendChild(btn);
    });
  }

  function rememberCardForBot(idx, val) {
    if (state.playMode !== 'bot') return;
    const recallProb = BOT_RECALL[state.botLevel] || 0.75;
    if (Math.random() <= recallProb) {
      state.botMemory.set(idx, val);
    }
  }

  function handleHumanCardClick(idx) {
    if (state.gameEnded || state.boardLocked) return;
    if (state.playMode === 'bot' && state.turn === 'p2') return;
    flipCardAt(idx);
  }

  function flipCardAt(idx) {
    if (state.gameEnded) return;
    const card = state.cards[idx];
    if (!card || card.flipped || card.matched) return;

    startTimerIfNeeded();
    card.flipped = true;
    state.flippedIndices.push(idx);
    rememberCardForBot(idx, card.value);

    const cardEl = $(`m-card-${idx}`);
    if (cardEl) {
      cardEl.classList.add('flipped');
      cardEl.setAttribute('aria-label', `${card.sys.toUpperCase()} ${card.label}`);
    }
    if (typeof SoundFX !== 'undefined') SoundFX.click();

    if (state.flippedIndices.length < 2) return;

    // Evaluate 2 flipped cards
    state.moves++;
    state.boardLocked = true;
    const [idxA, idxB] = state.flippedIndices;
    const cardA = state.cards[idxA];
    const cardB = state.cards[idxB];
    const activePlayerKey = state.turn;
    const player = state.players[activePlayerKey];
    const gen = state.dealGen;

    if (cardA.value === cardB.value) {
      // MATCH!
      cardA.matched = true;
      cardB.matched = true;
      cardA.owner = isCompetitiveTurnMode() ? activePlayerKey : null;
      cardB.owner = isCompetitiveTurnMode() ? activePlayerKey : null;
      state.botMemory.delete(idxA);
      state.botMemory.delete(idxB);

      state.matchedPairs++;
      player.pairs++;
      player.streak++;
      player.combo = Math.min(6, player.streak);

      const basePts = state.playMode === 'blitz' ? 120 : 100;
      const earned = basePts * player.combo;
      player.score += earned;

      if (state.playMode === 'blitz') {
        state.timeLeftSec = Math.min(90, state.timeLeftSec + BLITZ_BONUS_SEC);
      }

      state.flippedIndices = [];
      state.boardLocked = false;

      if (typeof SoundFX !== 'undefined') SoundFX.success(player.combo);

      [idxA, idxB].forEach((i) => {
        const el = $(`m-card-${i}`);
        if (el) {
          el.classList.add('matched');
          if (isCompetitiveTurnMode()) el.classList.add(`owner-${activePlayerKey}`);
          el.disabled = true;
          const tag = el.querySelector('.m-match-tag');
          if (tag) {
            const who =
              state.playMode === 'bot'
                ? activePlayerKey === 'p1'
                  ? 'YOU'
                  : 'BOT'
                : state.playMode === 'duel'
                ? activePlayerKey.toUpperCase()
                : '';
            tag.textContent = who ? `${who} • =${cardA.value}` : `= ${cardA.value} ✓`;
          }
        }
      });

      const actor =
        state.playMode === 'bot'
          ? activePlayerKey === 'p1'
            ? 'You'
            : 'Robo-Bot'
          : state.playMode === 'duel'
          ? activePlayerKey === 'p1'
            ? 'Player 1'
            : 'Player 2'
          : 'Match';

      const extraMsg =
        state.playMode === 'blitz'
          ? ` +${BLITZ_BONUS_SEC}s`
          : isCompetitiveTurnMode()
          ? ' • Go again!'
          : '';
      showToast(`✓ ${actor}: ${cardA.label} = ${cardB.label} (+${earned})${extraMsg}`, 1500);
      renderHud();

      if (state.matchedPairs >= state.pairsCount) {
        finishGame(true);
      } else if (state.playMode === 'bot' && state.turn === 'p2') {
        scheduleBotTurn(gen);
      }
    } else {
      // MISMATCH
      player.streak = 0;
      player.combo = 1;
      if (typeof SoundFX !== 'undefined') SoundFX.error();

      const elA = $(`m-card-${idxA}`);
      const elB = $(`m-card-${idxB}`);
      if (elA) elA.classList.add('mismatch');
      if (elB) elB.classList.add('mismatch');

      setTimeout(() => {
        if (state.dealGen !== gen || state.gameEnded) return;
        cardA.flipped = false;
        cardB.flipped = false;
        if (elA) {
          elA.classList.remove('flipped', 'mismatch');
          elA.setAttribute('aria-label', 'Face down card');
        }
        if (elB) {
          elB.classList.remove('flipped', 'mismatch');
          elB.setAttribute('aria-label', 'Face down card');
        }
        state.flippedIndices = [];
        state.boardLocked = false;

        if (isCompetitiveTurnMode()) {
          state.turn = state.turn === 'p1' ? 'p2' : 'p1';
        }
        renderHud();

        if (state.playMode === 'bot' && state.turn === 'p2') {
          scheduleBotTurn(gen);
        }
      }, 900);
    }
  }

  // ==================== ROBO-BOT AI ====================
  function findKnownPairInMemory() {
    const byVal = new Map();
    for (const [idx, val] of state.botMemory.entries()) {
      const c = state.cards[idx];
      if (!c || c.matched || c.flipped) continue;
      if (byVal.has(val)) return [byVal.get(val), idx];
      byVal.set(val, idx);
    }
    return null;
  }

  function pickBotCard(excludeIdx = -1) {
    const available = state.cards
      .map((c, idx) => ({ c, idx }))
      .filter(({ c, idx }) => !c.matched && !c.flipped && idx !== excludeIdx);

    if (!available.length) return -1;
    // Prefer cards not already in botMemory so bot explores fresh cards
    const unseen = available.filter(({ idx }) => !state.botMemory.has(idx));
    const pool = unseen.length ? unseen : available;
    return pool[Math.floor(Math.random() * pool.length)].idx;
  }

  function scheduleBotTurn(gen) {
    state.boardLocked = true;
    setTimeout(() => {
      if (state.dealGen !== gen || state.gameEnded || state.turn !== 'p2') return;

      const knownPair = findKnownPairInMemory();
      let firstIdx;
      let secondIdx;

      if (knownPair) {
        [firstIdx, secondIdx] = knownPair;
      } else {
        firstIdx = pickBotCard();
        if (firstIdx < 0) return;
        const firstVal = state.cards[firstIdx].value;
        // Check if bot already remembers the partner of firstIdx
        let rememberedPartner = -1;
        for (const [idx, val] of state.botMemory.entries()) {
          if (idx !== firstIdx && val === firstVal && !state.cards[idx].matched) {
            rememberedPartner = idx;
            break;
          }
        }
        secondIdx = rememberedPartner >= 0 ? rememberedPartner : pickBotCard(firstIdx);
      }

      flipCardAt(firstIdx);
      setTimeout(() => {
        if (state.dealGen !== gen || state.gameEnded || state.turn !== 'p2') return;
        if (secondIdx >= 0) flipCardAt(secondIdx);
      }, 550);
    }, 620);
  }

  function peekOnePair() {
    if (state.boardLocked || state.peeksLeft <= 0 || state.matchedPairs >= state.pairsCount) {
      return;
    }
    const unmatched = state.cards
      .map((c, idx) => ({ c, idx }))
      .filter(({ c }) => !c.matched && !c.flipped);

    if (unmatched.length < 2) return;
    const first = unmatched[0];
    const partner = unmatched.find((x) => x.idx !== first.idx && x.c.value === first.c.value);
    if (!partner) return;

    state.peeksLeft--;
    state.boardLocked = true;
    renderHud();
    if (typeof SoundFX !== 'undefined') SoundFX.powerup();

    const gen = state.dealGen;
    const el1 = $(`m-card-${first.idx}`);
    const el2 = $(`m-card-${partner.idx}`);
    if (el1) el1.classList.add('peeking');
    if (el2) el2.classList.add('peeking');

    setTimeout(() => {
      if (state.dealGen !== gen) return;
      if (el1) el1.classList.remove('peeking');
      if (el2) el2.classList.remove('peeking');
      state.boardLocked = false;
    }, 1250);
  }

  function finishGame(boardCleared) {
    stopTimer();
    state.gameEnded = true;
    state.boardLocked = true;

    const p1 = state.players.p1;
    const p2 = state.players.p2;

    if (isCompetitiveTurnMode()) {
      const p1Won = p1.score > p2.score || (p1.score === p2.score && p1.pairs > p2.pairs);
      const tie = p1.score === p2.score && p1.pairs === p2.pairs;
      const p2Label = state.playMode === 'bot' ? 'Robo-Bot' : 'Player 2';
      const p1Label = state.playMode === 'bot' ? 'You' : 'Player 1';

      if (typeof SoundFX !== 'undefined') {
        if (p1Won || tie) SoundFX.victory();
        else SoundFX.error();
      }

      dom.winTag.textContent = tie ? 'DRAW MATCH' : p1Won ? `${p1Label.toUpperCase()} WIN!` : `${p2Label.toUpperCase()} WINS!`;
      dom.winTitle.textContent = tie
        ? 'Deadlock Tie!'
        : p1Won
        ? `${p1Label} Controlled the Board!`
        : `${p2Label} Out-Converted ${p1Label}!`;
      dom.winStars.textContent = tie ? '⚖' : p1Won ? '🏆' : '🤖';

      dom.winLbl1.textContent = p1Label;
      dom.winStat1.textContent = `${p1.score} (${p1.pairs})`;
      dom.winLbl2.textContent = p2Label;
      dom.winStat2.textContent = `${p2.score} (${p2.pairs})`;
      dom.winLbl3.textContent = 'Total Moves';
      dom.winStat3.textContent = state.moves;
    } else {
      // Solo or Blitz
      const timeBonus =
        boardCleared && state.playMode === 'blitz'
          ? state.timeLeftSec * 15
          : boardCleared
          ? Math.max(0, 300 - state.elapsedSec * 2)
          : 0;
      p1.score += timeBonus;

      const isRecord = saveBestIfHigher(p1.score);
      const acc = state.moves > 0 ? Math.round((state.matchedPairs / state.moves) * 100) : 100;

      if (typeof SoundFX !== 'undefined') {
        if (boardCleared) SoundFX.victory();
        else SoundFX.error();
      }

      dom.winTag.textContent = !boardCleared
        ? "TIME'S UP!"
        : isRecord
        ? '🏆 NEW PERSONAL BEST!'
        : 'BOARD CLEARED';
      dom.winTitle.textContent = boardCleared ? 'All Pairs Matched!' : `${state.matchedPairs} / ${state.pairsCount} Pairs`;
      dom.winStars.textContent = !boardCleared
        ? '⏱'
        : acc >= 75
        ? '★★★'
        : acc >= 50
        ? '★★☆'
        : '★☆☆';

      dom.winLbl1.textContent = 'Final Score';
      dom.winStat1.textContent = p1.score;
      dom.winLbl2.textContent = state.playMode === 'blitz' ? 'Time Left' : 'Time';
      dom.winStat2.textContent =
        state.playMode === 'blitz' ? formatTime(state.timeLeftSec) : formatTime(state.elapsedSec);
      dom.winLbl3.textContent = 'Accuracy';
      dom.winStat3.textContent = `${acc}%`;
      renderHud();
    }

    const sorted = [...state.pairRecap].sort((a, b) => a.value - b.value);
    dom.reviewList.innerHTML = sorted
      .map(
        (p) =>
          `<div class="m-review-item">${p.labelA} <small>(${p.sysA.toUpperCase()})</small> = ${p.labelB} <small>(${p.sysB.toUpperCase()})</small></div>`
      )
      .join('');

    setTimeout(() => dom.modalWin.classList.remove('hidden'), 420);
  }

  // ==================== EVENTS ====================
  dom.playModeSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('.m-seg-btn');
    if (!btn) return;
    state.playMode = btn.dataset.pmode;
    dom.playModeSeg.querySelectorAll('.m-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    dealNewGame();
  });

  dom.botSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('.m-seg-btn');
    if (!btn) return;
    state.botLevel = btn.dataset.bot;
    dom.botSeg.querySelectorAll('.m-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    dealNewGame();
  });

  dom.modeSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('.m-seg-btn');
    if (!btn) return;
    state.sysMode = btn.dataset.sys;
    dom.modeSeg.querySelectorAll('.m-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    dealNewGame();
  });

  dom.gridSeg.addEventListener('click', (e) => {
    const btn = e.target.closest('.m-seg-btn');
    if (!btn) return;
    state.pairsCount = Number(btn.dataset.pairs);
    dom.gridSeg.querySelectorAll('.m-seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    dealNewGame();
  });

  dom.btnRestart.addEventListener('click', dealNewGame);
  dom.btnPlayAgain.addEventListener('click', dealNewGame);
  dom.btnPeek.addEventListener('click', peekOnePair);

  dom.btnSound.addEventListener('click', () => {
    state.soundOn = !state.soundOn;
    if (typeof SoundFX !== 'undefined') SoundFX.setEnabled(state.soundOn);
    dom.btnSound.textContent = state.soundOn ? 'Sound' : 'Mute';
    dom.btnSound.setAttribute('aria-pressed', state.soundOn ? 'true' : 'false');
  });

  dom.btnHelp.addEventListener('click', () => dom.modalHelp.classList.remove('hidden'));
  document.querySelectorAll('.m-close-btn').forEach((btn) => {
    btn.addEventListener('click', () => $(btn.dataset.close).classList.add('hidden'));
  });

  window.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      dom.modalHelp.classList.add('hidden');
    }
  });

  dealNewGame();
})();
