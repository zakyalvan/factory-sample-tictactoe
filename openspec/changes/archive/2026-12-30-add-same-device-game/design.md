# Design

## Context

See `proposal.md` for motivation. This design covers how same-device play is added without touching the online flow.

Current state that shapes the approach:

- `src/main.js` builds both lobby panels with the `el(tag, text, className)` helper (`createElement`/`textContent`, no `innerHTML`), keeps one online `session = { code, mark, token }` plus one `EventSource` (`source`), and renders server snapshots through `render(state)`. In `render`, cells are enabled via `isCellEnabled(state, session.mark, index)` and clicks `POST` to `/api/games/{code}/moves`; `enterGame` hides `#lobby`, shows `#game`, and starts the stream. A `finished` snapshot also gets rematch UI.
- The pure helpers `validateDisplayName`, `turnLabel`, `resultLabel`, and `isCellEnabled` already operate on a snapshot-shaped object `{ host, guest, board, turn, status, result }`: `validateDisplayName` trims and returns `null` for blank, `turnLabel` yields `"<name> (<mark>) to move"` while playing, `resultLabel` yields `"<name> (<mark>) wins!"` or `"It is a draw."` when finished, and `isCellEnabled` requires `playing`, the given mark to move, and an empty cell.
- `src/board.js` exports only `createBoard()` (nine `null` cells). The eight winning lines, `winnerOf`, and the move checks live in the server module `rooms.js` (`WINNING_LINES`, `winnerOf`, `applyMove` checking not-playing, out-of-turn, invalid-move, occupied, then win before draw, then flipping the turn only when play continues). The static server serves only allow-listed `/src/*.js|css` files, so the browser cannot import `rooms.js`.
- `index.html` already provides `#lobby`, `#invite`, `#game`, `#players`, `#status`, `#board`, `#result`, `#rematch`, and `#message`. `src/style.css` already provides `panel`, `player`, `cell`/`cell-x`/`cell-o`, `result-text`, `primary`/`name-input`, and `:focus-visible` styles driven by light/dark CSS variables.

Constraints: plain JavaScript, no packages, Node >= 22, `pnpm test` (`node --test`), no sign-in, same-device state in memory only, and no change to `server.js`, `rooms.js`, the API, or SSE sync.

## Goals / Non-Goals

**Goals:**

- Add same-device play entirely in the browser: a third lobby panel, local in-memory state, and tap-in-turn moves on the shared board, reusing the existing `#game` areas, labels, and styles.
- Put the win/draw/move rules in pure, browser-free-testable helpers in `src/board.js` alongside `createBoard()`, mirroring the eight winning lines and check order in `rooms.js`.
- Keep the online create/join/move/SSE/rematch paths byte-for-byte behaviourally unchanged, including `validateDisplayName` refusing blank names.

**Non-Goals:**

- No server request, invite code/link, waiting screen, `EventSource` stream, seat token, or sign-in for same-device play.
- No scoreboard, Play again, later-round first-move alternation, persistence, accounts, bot games, or new packages.
- No deduplication refactor of `rooms.js` into `src/board.js`; `rooms.js` stays unchanged (see Decisions).

## Decisions

### 1. Pure game helpers in `src/board.js`, mirroring `rooms.js`

`src/board.js` gains exported pure helpers next to `createBoard()`:

- `WINNING_LINES` — the same eight lines as `rooms.js`: rows `[0,1,2]`, `[3,4,5]`, `[6,7,8]`; columns `[0,3,6]`, `[1,4,7]`, `[2,5,8]`; diagonals `[0,4,8]`, `[2,4,6]`.
- `winnerOf(board)` — returns `'X'`/`'O'` for the first completed line, else `null` (same scan as `rooms.js`).
- `createLocalGame(firstName, secondName)` — builds the initial local state (below) on `createBoard()`, with `turn: 'X'`, `status: 'playing'`, `result: null`.
- `applyLocalMove(state, index)` — returns a new state on an accepted move and the unchanged state on any rejection, applying checks in the `rooms.js` order minus seat/token checks: not `playing` → unchanged; `index` not an integer in `0..8` → unchanged; occupied cell → unchanged. On success it places the current `turn` mark, then sets `status: 'finished'` with `result` = winner if `winnerOf` hits (win checked before draw, so filling the last cell with a line is a win), else `'draw'` if the board is full; otherwise it flips `turn` (`X`↔`O`) and stays `playing`.

Local state deliberately uses the snapshot shape the existing labels already read, so no new label code is needed:

```js
{ board, turn: 'X', status: 'playing', result: null,
  host: { name: firstName, mark: 'X' }, guest: { name: secondName, mark: 'O' } }
```

This object is never sent anywhere; `host`/`guest` naming only reuses `playerNameFor`/`turnLabel`/`resultLabel`. No `code`, `rematch`, or `bot` fields are needed locally.

Alternatives considered:

- Importing `winnerOf`/`WINNING_LINES` from `rooms.js` — rejected: the static server does not serve `rooms.js` to the browser, and it imports `node:crypto`.
- Moving the shared constants into `src/board.js` and having `rooms.js` import them — cleaner long-term, but it changes `rooms.js`, which the proposal puts out of scope. The duplicated constant is accepted instead, guarded by tests (see Risks).

### 2. Name-default handling is a new local helper, `validateDisplayName` untouched

`src/main.js` gains an exported pure helper, e.g. `sameDeviceNames(first, second)`, returning `[firstName, secondName]` where each entry is the trimmed input, or `Player 1` / `Player 2` independently when the trimmed value is empty (non-string input counts as blank). It is used only by the same-device start path.

Alternatives considered:

- Changing `validateDisplayName` to return defaults — rejected: online create/join must still refuse blank names, and existing tests pin that behaviour.
- Calling `validateDisplayName` in the same-device handler — rejected for the same reason: it returns `null` on blank instead of applying the per-field defaults.

### 3. Separate local state and render path; online `render` unchanged

Inside the existing `if (typeof document !== 'undefined')` block, alongside `session`/`source`:

- `let localGame = null;` holds the current same-device state (in memory only; no storage writes).
- On same-device submit: compute `[first, second] = sameDeviceNames(...)`, set `localGame = createLocalGame(first, second)`, hide `#lobby`, show `#game`, clear `#invite`, `#rematch`, and `#message`, then `renderLocal()`. It does not create a `session`, call `enterGame`/`startStream`, or call `postJson`.
- `renderLocal()` mirrors the presentational parts of `render` using the same areas and helpers: `#players` gets `el('span', "<name> (<mark>)", 'player')` for both people; `#status` gets `el('p', turnLabel(localGame))` (empty once finished, as online); each cell is a `button.cell` (+ `cell-x`/`cell-o`) with `disabled = !isCellEnabled(localGame, localGame.turn, index)` — i.e. only empty cells enabled, and none once finished — and a synchronous click handler `localGame = applyLocalMove(localGame, index); renderLocal();`; `#result` gets `el('p', resultLabel(localGame), 'result-text')` when finished; `#rematch` stays empty (no rematch UI for a single same-device game). All text goes through `el`/`textContent`.

Alternatives considered:

- Generalising `render(state)` with a mode/options parameter shared by online and local — rejected: `render` also drives waiting/invite and rematch UI from `session` and server status; branching inside it risks regressing the tested online/SSE paths. A separate small `renderLocal` that reuses the same helpers keeps online behaviour untouched at the cost of some duplicated DOM code.
- Passing `session.mark = state.turn` tricks or faking a session for local play — rejected: it would entangle local state with the online session/`EventSource` lifecycle the spec requires keeping separate.

Starting same-device play is only reachable from the lobby (before any online `enterGame` hides it), so `session` is still `null`; defensively, `enterGame` clears `localGame` and the same-device start leaves `session`/`source` alone.

### 4. Third lobby panel built like the existing two, no HTML/CSS changes

The same-device panel is a `form.panel` built with `el`, appended after the create and join forms (`lobby.append(createForm, joinForm, localForm)`): an `h2` such as "Play on the same device", two `input.name-input` fields (distinct placeholders/aria-labels identifying the first and second person), and a `button.primary` submit ("Start game"). Its submit handler calls `ev.preventDefault()` and starts synchronously — no `async`, no fetch.

No new ids in `index.html` and no expected changes in `src/style.css`: the panel inherits `.panel`/`#lobby` grid layout, inputs and button keep `name-input`/`primary` and `:focus-visible` styles, and the reused `#game` areas keep `player`, `cell`/`cell-x`/`cell-o`, and `result-text` styling in both colour schemes. This satisfies the spec's readability and focus scenarios without new CSS.

### 5. Tests in a new `test/same-device.test.js`

Tests import `createLocalGame`, `applyLocalMove`, and `winnerOf` from `src/board.js` and `sameDeviceNames` from `src/main.js` (both already importable without a browser), covering: trimming and independent blank defaults (including both blank); X first and turn alternation; an X win and an O win; a draw; win-on-last-cell beating draw; occupied and after-finish moves leaving state unchanged. Existing tests in `test/client.test.js` (blank-name refusal for online, labels, cell enabling, static no-`innerHTML` checks) must keep passing under `pnpm test`, which also proves online behaviour is unchanged.

## Risks / Trade-offs

- [Duplicated winning lines drift from `rooms.js`] → Mitigation: identical constant and scan, plus tests exercising wins for both marks, a draw, and win-on-last-cell; a comment in `src/board.js` noting the `rooms.js` source. Accepted because touching `rooms.js` is out of scope.
- [Accidental online regression through shared helpers (`turnLabel`, `resultLabel`, `isCellEnabled`, `el`)] → Mitigation: those helpers are not modified; local play only calls them; existing `client.test.js` expectations pin their behaviour.
- [Local play leaking into an online session or stream] → Mitigation: separate `localGame` variable, no `session`/`source` writes, no `postJson`/`EventSource` in the local path, invite/rematch/message areas cleared on start.
- [Finished local game showing rematch or waiting UI] → Mitigation: `renderLocal` never populates `#rematch` or `#invite`, and `turnLabel` is empty when finished while `resultLabel` shows the result.
- [Either person can tap for the other on the shared screen] → Mitigation: inherent to same-device play with no accounts/tokens; turn alternation is enforced by state, not by identity, matching the spec.

## Migration Plan

No migration: there is no stored data, schema, or server change. Deploy is the modified static client (`src/board.js`, `src/main.js`) plus docs/tests, served by the existing server as-is. Rollback is reverting those files (new helpers in `src/board.js`, same-device panel/state in `src/main.js`, `README.md` mention, `test/same-device.test.js`) — online play is unaffected either way.
