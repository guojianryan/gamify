# Gamify

A class lesson arcade — number systems, hex drills, and logic gates. The landing page is the bench. Each game has its own page.

Open it with any static server:

```bash
python3 -m http.server 8000
```

Then visit `/`, `/binary/` (Bit Merge), `/drill/` (Binary Drill), `/match/` (Bit Match), `/hex/` (Hex Defender), and `/gates/` (Logic Heist).

Pages open behind a class password gate. The page stores only the SHA-256 hash of the password (`js/gate.js`); a correct unlock is remembered for the browser tab via `sessionStorage`.

```bash
node --test test/gate.test.js
```

## Bit Merge

Fill each order with its binary bits (9 needs 8 and 1 — not 4+4+1). Orders often ask for a bit you still need to merge. A register lights the bits you have filled. Swipe equals (4+4 → 8) to build the tile, then tap.

- Levels: Nibble (1–15), Six bits (to 63), Byte (to 255), then Reverse (orders in binary).
- Fifteen orders clear a level. One tile per set bit clears the order and raises the combo.
- Undo, Hint, and Skip (three per level) sit under the board. Skip deals a new order you can fill with the tiles already on screen.
- Best score stays in this browser (`localStorage` key `bm-best`).

The rules live in `js/bit-merge-logic.js` and do not touch the page:

```bash
node --test test/bit-merge-logic.test.js
```

## Binary Drill

The original 8-bit conversion race. Set bits for a decimal, or type the decimal for a fixed byte, before the column fills.

- Warm-up grows from 15 → 63 → 255, then pick a 1, 2, or 5 minute timed race. Students can skip warm-up from the start screen or the in-round menu.
- Faster clears score more. A miss stays visible long enough to read, with one retry for half points.
- Best scores per race length stay in this browser.
- Lives at `/drill/` so Bit Merge keeps `/binary/`.

```bash
node --test test/binary-logic.test.js
```


## Bit Match

Memory pairs across number systems. Flip two cards that show the same value in binary, decimal, or hex.

- Modes: Solo, Time Blitz, vs Bot, and 2P hotseat duel.
- Systems: Bin↔Dec, Bin↔Hex, Dec↔Hex, or mixed pairs.
- Best scores stay in this browser (`localStorage` key `bitmatch_best_scores_v1`).
- Lives at `/match/`.

## Hex Defender

Tower defence with a hex keypad. Bugs march a winding path to your hex core. Build Bit / Byte / Null nodes to slow them, then type hex to vaporise bugs — towers never deal damage.

- Waves grow from one hex digit to a full byte, then mix labels and tougher bugs.
- Build during the break, send early for gold, upgrade towers up to level 3.
- Best score stays in this browser (`localStorage` key `hexdef-td-best`).
- Design note: `hex/DESIGN.md`.

```bash
node --test test/hex-defender-logic.test.js
```

## Logic Heist

Night-heist Boolean lesson. Flip switches so LOCK = 1 without tripping ALARM, or repair missing chips to match a truth table.

- Twelve campaign vaults (crack and repair) with star scoring.
- Heist Rush: 45-second random vaults, +10s per crack.
- Design note: `gates/DESIGN.md`.

```bash
node --test test/logic-heist-logic.test.js
```

