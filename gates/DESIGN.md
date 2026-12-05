# Logic Heist

Night-heist Boolean lesson. Each vault is a small circuit. Flip switches so the lock gets a 1 without tripping the alarm, or repair missing gate chips to match a truth table.

## Modes

- **Crack** — fixed gates, flip inputs. Three alarm trips catch you. Stars reward few flips and low heat.
- **Repair** — dashed `?` chips cycle AND/OR/XOR/NAND/NOR/XNOR. Test walks every input row against the target table.
- **Heist Rush** — 45-second clock of random crack vaults; +10s per crack, −5s per alarm.

Twelve campaign vaults from a single AND through a four-switch Big Vault.

## Shell

Same Gamify mast and footer. Ink-green night board, brass lock, lime signals, alarm red. Bungee titles with IBM Plex Mono labels.

## Code

- Rules: `js/logic-heist-logic.js`
- SVG board / menus / rush: `js/logic-heist-game.js`
- Tests: `node --test test/logic-heist-logic.test.js`
