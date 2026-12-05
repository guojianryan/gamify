# Gamify

Lesson games for class. The landing page is the bench. Each game has its own page.

Open it with any static server:

```bash
python3 -m http.server 8000
```

Then visit `/`, `/binary/` (Bit Merge), `/hex/` (Hex Defender), and `/gates/`.

## Bit Merge

Fill each order by tapping power-of-two tiles. A register lights the bits you have filled. Swipe the board to slide and merge equal tiles (2048-style) so bigger orders take fewer taps.

- Levels: Nibble (1–15), Six bits (to 63), Byte (to 255), then Reverse (orders in binary).
- Fifteen orders clear a level. One tile per set bit is a perfect clear and raises the combo.
- Undo, Hint, and Skip (three per level) sit under the board.
- Best score stays in this browser (`localStorage` key `bm-best`).

The rules live in `js/bit-merge-logic.js` and do not touch the page:

```bash
node --test test/bit-merge-logic.test.js
```

## Hex Defender

Arcade hex drill. Falling meteors carry a decimal or a bit string. Type the hex answer to blast them. Three shield hits end the round.

- Waves grow from one hex digit to a full byte, then mix labels and speed up.
- Ten kills advance the wave. Combos multiply score.
- Design note: `hex/DESIGN.md`.

```bash
node --test test/hex-defender-logic.test.js
```

## Logic Gate Lab

Build a circuit that matches a Boolean expression. The truth table updates from the circuit you build, and a signal run walks every input combination through the gates.

- Level 1 uses AND, OR and NOT. Level 2 adds XOR, NAND and NOR after six Level 1 solves (or “try this session”).
- Matching is by truth-table behaviour, not circuit shape.
- A gentle speed bonus rewards faster correct builds; relaxed mode turns the clock off.
- Design note: `gates/DESIGN.md`. Report: `gates/REPORT.md`.

```bash
node --test test/gate-logic.test.js
```
