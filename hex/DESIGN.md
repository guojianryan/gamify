# Hex Defender

Tower-defence hex drill. Bugs march a winding data path toward your hex core. Build Bit, Byte, and Frost towers along the slots, then type each bug’s number in hex to vaporise it. Ten leaks and the core falls.

## Loop

1. **Build** — place or upgrade towers on ⊕ slots. A short break timer counts down; send early for a gold bonus.
2. **Fight** — bugs spawn with decimal or binary labels. Towers chip HP; typing the matching hex answer zaps a bug outright (more gold than a tower kill).
3. **Clear** — when the wave is empty, collect a clear bonus, advance the wave, and return to build.

## Waves

1. Decimal → 1 hex digit (`0`–`F`)
2. 4-bit binary → 1 hex digit
3. Decimal → 2 hex digits (`10`–`FF`)
4. 8-bit binary → 2 hex digits
5. Mixed labels, tougher bugs (tanks / runners)

Spawn count, gap, travel time, and HP ramp with the wave index via `wcfg`. Key helpers (decimal or binary tips under each key) stay on for the first two waves unless turned off in pause.

## Towers

Opaque type-colored hex chips with a white `1` / `8` / `N` glyph (same hex language as the core), not gun turrets. Empty ⊕ slots stay muted until you build.

| Type | Cost | Role |
|------|------|------|
| Bit node | 40g | Fast single-target |
| Byte node | 70g | Slow splash |
| Null node | 55g | Slows bugs |

Upgrade up to level 3 (damage, range, rate). Sell refunds 60% of invested gold.

## Shell

Same Gamify mast and footer as the other lessons. HUD shows wave / core lives / gold / score. The board fills the middle; typed `0x` slots and a 2×8 hex keypad sit below. Best score uses `localStorage` key `hexdef-td-best`.

## Code

- Rules: `js/hex-defender-logic.js`
- Canvas / audio / menus: `js/hex-defender-game.js`
- Tests: `node --test test/hex-defender-logic.test.js`
