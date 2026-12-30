# Proposal

## Why

Two people sharing one screen have no way to play today: the lobby offers only Create a game, which waits for a guest after an invite, and Join a game by code, with each screen holding a single mark and session token. A browser-only same-device game lets two people play tic-tac-toe in turn on the same board immediately, with no server, invite, or sign-in.

## What Changes

- Add a third lobby panel for play on the same device in `src/main.js`, built with `createElement`/`textContent` like the existing Create and Join panels (via the existing `el` helper), with two custom name fields and a start button.
- Handle same-device names locally: trim each field independently; a blank first field becomes `Player 1` and a blank second field becomes `Player 2`. The first person is X and moves first, and the second person is O. This does not change `validateDisplayName` or online creation/joining, which still refuse a blank name.
- Starting a same-device game hides the lobby and shows the existing `#game` section, with no invite code or link, waiting screen, server request, `EventSource` stream, seat token, or sign-in.
- Both people tap the same board in turn: only empty cells are enabled on the current player's turn, occupied cells cannot be played, and no move is accepted after a win or draw.
- Apply the same win and draw rules as the eight winning lines in `rooms.js`, but implement and export new pure browser-side helpers, preferably in `src/board.js` alongside the existing `createBoard()`, so they are testable without a browser; `rooms.js` is a server module that the static server does not serve to the browser.
- Show both effective names with their marks, whose turn it is, and the final win or draw result, following the existing `turnLabel`/`resultLabel` patterns in `src/main.js`.
- Reuse the existing ids in `index.html` and the `panel`, `player`, `cell` (including `cell-x`/`cell-o`), `result` and focus styles in `src/style.css`, keeping the game readable in light and dark schemes.
- Keep same-device state only in memory and separate from any online session.
- Add the new `same-device-games` spec (see Capabilities), mention same-device play briefly in `README.md`, and add tests (for example a new `test/same-device.test.js`) covering trimming and independent name defaults, X moving first, turn alternation, each player's win, a draw, and occupied-cell and finished-board moves producing no change, with the existing online tests still passing under `pnpm test`.
- There are no breaking changes: online create, join, moves, SSE sync and rematch are unchanged.
- Out of scope: changes to `server.js`, `rooms.js`, the API, SSE sync, invite games, bot games, accounts, persistence, packages, a scoreboard, Play again, or alternating who moves first in later rounds.

## Capabilities

### New Capabilities
- `same-device-games`: Browser-only two-player tic-tac-toe on one screen in turn, with two trimmed custom names (blank fields defaulting independently to `Player 1`/`Player 2`), the first person as X moving first and the second as O, alternating turns, occupied-cell and after-finish rejection, win and draw results under the existing eight winning lines, and no server, invite, token or sign-in involvement.

### Modified Capabilities

## Impact

- `src/main.js`: new third lobby panel with two name fields, local same-device in-memory state kept separate from the online `session`/`EventSource` stream, rendering of both names with marks, turn and result into the existing `#game` areas following the `turnLabel`/`resultLabel` patterns, and board enabling for the current player only; `validateDisplayName` and the online create/join paths are unchanged.
- `src/board.js`: new pure, browser-free-testable helpers alongside the existing `createBoard()` (which today is the file's only export), implementing the eight-line win, draw, move and turn rules for same-device play; no import from the unserved server module `rooms.js`.
- `index.html`: no new ids needed; reuse `#lobby` and the existing `#game` section areas (`players`, `status`, `board`, `result`).
- `src/style.css`: reuse the existing `panel`, `player`, `cell`/`cell-x`/`cell-o`, `result-text`, `primary`/`name-input` and `:focus-visible` styles, readable in both light and dark schemes, with no new packages.
- Specs and docs: new `openspec/specs/same-device-games/spec.md` in the Requirement/Scenario style of the existing `friend-invite-games` spec; a brief same-device mention in `README.md`.
- Tests: new same-device tests as listed under What Changes, plus the existing online tests still passing with `pnpm test` (`node --test`, Node >=22, plain JavaScript without packages).
- Unchanged: `server.js`, `rooms.js`, the `/api/games` API and SSE sync, invite games, bot games, and all account/persistence behaviour; no new dependencies.
