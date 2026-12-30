# Proposal

## Why

The current app renders only an empty, non-interactive board: its board logic creates nine empty cells and the page shows them as static cells, so no game can actually be played. Delivering the smallest playable local two-player game now establishes the React, TypeScript, Vite and pnpm setup and the pure browser-free rules that the planned AI-bot and online modes will build on, rather than leaving a setup-only piece with nothing to play.

## What Changes

- **BREAKING**: Replace the plain-JavaScript front end and its source-serving behavior with a React and TypeScript application built with Vite and managed with pnpm on Node >=22; `pnpm start` will serve the Vite production build from the adapted Node server instead of serving files directly from `src/`.
- Add a start screen where the two local players enter display names, defaulting to Player X and Player O, with no account or sign-in needed.
- Make the nine-cell board playable for two players sharing the same browser: X moves first, players alternate clicking or tapping an empty cell, occupied cells cannot be changed, and whose turn it is is shown by player name.
- End a game by highlighting the winning line and announcing the winner by display name, or announcing a draw when the board is full with no winner; Play again starts a fresh board with the same names.
- Keep legal moves, turn order, and win/draw detection in pure browser-free logic separate from the React components, and cover the rules with tests.
- Present the board cells as accessible buttons in a responsive layout.
- Update scripts and the README so development, building, serving the production build with `pnpm start`, and `pnpm test` all work from a clean pnpm install; adapt the existing Node server to serve the Vite build and update or replace its tests so they pass.
- Out of scope: AI bot, online multiplayer and invite links, accounts, saved games, and score history.

## Capabilities

### New Capabilities
- `local-two-player-game`: Local same-browser play for two named players — start-screen names with defaults, alternating turns on a nine-cell board, accessible board interaction, win/draw detection and announcement, winning-line highlight, and replay with the same names.

### Modified Capabilities
None — there are no existing main specs in this repository yet, so no existing capability requirements change.

## Impact

- **Front end**: The current plain-JavaScript entry points (`index.html`, `src/main.js`, and `src/board.js`, whose only export is `createBoard()`) are replaced by the React/TypeScript/Vite app; the game rules move into pure browser-free logic kept separate from the React components, with exact module and component names left to the design.
- **Dependencies and scripts**: `package.json` gains React, TypeScript, and Vite (plus any supporting tooling the design chooses) through pnpm, replacing the current no-dependency setup whose only scripts are `start` (`node server.js`) and `test` (`node --test`); the existing Node >=22 engine requirement is retained, and `pnpm-lock.yaml` changes with the new dependencies.
- **Server and tests**: `server.js` currently serves only `index.html` and an allowlist of `/src/` JavaScript/CSS files; it is adapted to serve the Vite production build instead. `test/server.test.js` (which expects source files such as `/src/board.js` to be served) and `test/board.test.js` (which only covers `createBoard()`) are updated or replaced so the adapted server and the game rules are tested under `pnpm test`.
- **Documentation**: `README.md` is updated to describe the React/TypeScript/Vite game and how to develop, build, serve the production build with `pnpm start`, and test from a clean pnpm install, replacing its current plain-JavaScript empty-board description.
