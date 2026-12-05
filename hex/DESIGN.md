# Hex Defender

Arcade hex drill. Falling meteors carry a decimal or a bit string. Typing the matching hex answer fires the turret. Three shield hits end the round.

## Waves

1. Decimal → 1 hex digit (`0`–`F`)
2. 4-bit binary → 1 hex digit
3. Decimal → 2 hex digits (`10`–`FF`)
4. 8-bit binary → 2 hex digits
5. Mixed labels, faster spawn

Ten kills advance the wave. Combos multiply score. Key helpers (decimal or binary tips under each key) stay on for the first two waves unless turned off in pause.

## Shell

Same Gamify mast and footer as the other lessons. Play field, typed `0x` slots, and an 8×2 hex keypad sit under a violet-black HUD. Best score uses `localStorage` key `hexdef-best`.

## Code

- Rules: `js/hex-defender-logic.js`
- Canvas / audio / menus: `js/hex-defender-game.js`
- Tests: `node --test test/hex-defender-logic.test.js`
