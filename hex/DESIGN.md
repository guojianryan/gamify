# Hex Defender

Tower-defence hex drill. Bugs march a winding data path toward your hex core. Build Bit, Byte, and Null towers along the slots to slow them, then type each bug’s number in hex to vaporise it. Ten leaks and the core falls.

## Loop

1. **Build** — place or upgrade towers on ⊕ slots. A short break timer counts down; send early for a gold bonus.
2. **Fight** — bugs spawn with decimal or binary labels. Towers only slow; typing the matching hex answer is the only kill (and the gold).
3. **Clear** — when the wave is empty, collect a clear bonus, advance the wave, and return to build.

## Waves

1. Decimal → 1 hex digit (`0`–`F`)
2. 4-bit binary → 1 hex digit
3. Decimal → 2 hex digits (`10`–`99` only — two-digit labels)
4. 8-bit binary → 2 hex digits
5. Mixed labels, tougher bugs (tanks / runners)

Spawn count, gap, travel time, and HP ramp with the wave index via `wcfg`. Two-digit waves (3+) keep a wider spawn gap so typing has room to breathe. Key helpers (decimal or binary tips under each key) stay on for the first two waves unless turned off in pause.

## Towers

Opaque type-colored hex chips with a white `1` / `8` / `N` glyph (same hex language as the core), not gun turrets. Empty ⊕ slots stay muted until you build.

| Type | Cost | Role |
|------|------|------|
| Bit node | 40g | Fast single-target slow |
| Byte node | 70g | Splash slow on a group |
| Null node | 55g | Strongest single slow |

Upgrade up to level 3 (stronger slow, range, rate). Sell refunds 60% of invested gold. Towers never deal damage.

## Shell

Same Gamify mast and footer as the other lessons. HUD shows wave / core lives / gold / score. The board fills the middle; typed `0x` slots and a 2×8 hex keypad sit below. Best score uses `localStorage` key `hexdef-td-best`.

## Code

- Rules: `js/hex-defender-logic.js`
- Canvas / audio / menus: `js/hex-defender-game.js`
- Tests: `node --test test/hex-defender-logic.test.js`
