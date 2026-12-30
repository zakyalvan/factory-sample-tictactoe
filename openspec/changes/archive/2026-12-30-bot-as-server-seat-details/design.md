# Design

## Context

Reference the proposal for motivation. See `proposal.md` for why the bot is a server seat and why bot screens are excluded.

Current state (code read before this design):

- `rooms.js` (repository root, outside `src/`) holds all room logic in one synchronous in-memory `Map`. It exports `createRoom`, `joinRoom`, `seatForToken`, `getRoomState`, `makeMove`, `rematch`. Each room stores `code`, `host`, `guest`, `hostToken`, `guestToken`, `board`, `turn`, `status`, `result`, `rematch`. `snapshot(room)` returns only public fields and explicitly strips tokens.
- `snapshot(room)` currently returns `{code, host, guest, board, turn, status, result, rematch}` with no `bot` field. `host`/`guest` are copied as `{name, mark}`.
- `createRoom(name)` validates via `trimmedName` (`invalid-name`), gets a six-character code from `freshCode()` (alphabet `A-Z0-9`, collision retry against the `rooms` map), assigns `hostToken` via `freshToken()` (32 random bytes, hex), sets `status: 'waiting'`, `turn: 'X'`, and returns `{ok, code, mark: 'X', token, state}`.
- `joinRoom(code, name)` requires a waiting room with `guest === null`; otherwise `not-found` or `full`. On success it sets the guest, a fresh `guestToken`, `status: 'playing'`, `turn: 'X'`.
- `makeMove(code, token, index)` derives the mark from the token via `markForToken` (never trusts a caller-supplied mark) and checks in order: seat token (`forbidden`), playing state (`not-playing`), turn (`out-of-turn`), index (`invalid-move`), occupied (`occupied`). It then places the mark, uses `winnerOf` over `WINNING_LINES`, sets `finished`/`draw`, or flips the turn, and returns `{ok, state}`.
- `winnerOf(board)` scans `WINNING_LINES` and returns the winning mark or `null`. `WINNING_LINES` is private to `rooms.js`.
- `rematch(code, token)` requires `status === 'finished'`, records `room.rematch[mark] = true`, and resets board/result/agreements with `turn = 'X'` and `status = 'playing'` only when both `rematch.X` and `rematch.O` are true. Friend rematch therefore needs both seat tokens.
- `server.js` `POST /api/games` with no code/action calls `createRoom(body.name)` and returns `201 {ok, code, mark, token, state}`. Other actions (`join`, `moves`, `rematch`) call the room functions, respond once, then call `broadcast(r.state.code, r.state)` once. `ERROR_STATUS` maps `invalid-name: 400`, `invalid-move: 400`, `not-found: 404`, `forbidden: 403`, `full: 409`, `not-playing: 409`, `out-of-turn: 409`, `occupied: 409`; there is no `invalid-bot` yet.
- The static server serves only `/` (`index.html`) and `/src/<name>.js|css` (`SOURCE_FILE`). `rooms.js` at the project root is never served.
- Tests use Node's built-in runner (`pnpm test` → `node --test`). `test/rooms.test.js` imports room functions directly; `test/api.test.js` spins up `createApp()` on an ephemeral port and exercises HTTP plus SSE.

Constraints: plain JavaScript on Node >= 22, no new packages, in-memory rooms only, synchronous room operations (no `await` inside `rooms.js` mutators that could interleave a second mutation), and friend create/join/move/rematch behaviour unchanged apart from the additive `bot: null` snapshot field. Build order: this change is second, after `playful-game-redesign-details`; it touches only `rooms.js`, `server.js`, and the two test files. It adds no UI, so it must not depend on any playful-redesign screen state.

## Goals / Non-Goals

**Goals:**

- Add the bot as a second seat inside the existing room object and snapshot, so every existing path (`getRoomState`, `seatForToken`, SSE broadcast, `joinRoom` full check) works for bot rooms without a parallel implementation.
- Make the bot move through the exact same validation and win/draw/turn logic as a person, by factoring one internal apply-move path used by both, rather than duplicating rules for the bot.
- Keep the bot's per-seat token private by construction: it lives only in the room's token field and is never returned or copied into a snapshot.
- Extend `POST /api/games` with one branch for `opponent: 'bot'` and one `ERROR_STATUS` entry, leaving the friend branch byte-for-byte the current flow.
- Cover the behaviour with deterministic room-level tests plus HTTP/SSE tests in the existing test files.

**Non-Goals:**

- No bot screens, difficulty/mark picker, or browser code (`index.html`, `src/main.js`, `src/style.css`, `src/board.js` unchanged). The playable UI is a later change that consumes the snapshot `bot` field.
- No browser-local bot, no persistence, no accounts, no scores/timers, no new endpoints beyond the `POST /api/games` branch.
- No change to friend-game rules: host X first, both-agree rematch, existing error kinds and statuses.
- No change to the static-file allowlist; `rooms.js` remains unserved.

## Decisions

### 1. Bot is a filled seat in the same room shape, distinguished by a stored difficulty

`createBotRoom(name, difficulty, personMark)` builds a room in the same `rooms` map with the same fields as `createRoom`/`joinRoom` produce, plus one room-private field carrying the difficulty (for example `botDifficulty`) and the bot seat's token stored in the existing `hostToken`/`guestToken` slot for its mark. The person and bot are assigned host/guest by `personMark`:

- `personMark === 'X'`: person is `host {name, mark: 'X'}` with a fresh person token in `hostToken`; bot is `guest {name: 'Bot', mark: 'O'}` with a fresh bot token in `guestToken`; `status: 'playing'`, `turn: 'X'`, empty board.
- `personMark === 'O'`: bot is `host {name: 'Bot', mark: 'X'}` with a fresh bot token in `hostToken`; person is `guest {name, mark: 'O'}` with a fresh person token in `guestToken`; `status: 'playing'`, `turn: 'X'`, empty board — then the bot opening move is applied synchronously (Decision 3) before returning.

Both seats are non-null from creation, so `joinRoom`'s existing `room.guest !== null → 'full'` check refuses a later join with no bot-specific join code. `status` is `playing`, never `waiting`. The code comes from `freshCode()` (six characters, collision retry), and the room lives only in the in-memory map, so a restart drops it exactly like a friend room.

*Alternatives considered:* a separate bot-room map or a `type: 'bot'` branch in every function — rejected: it would duplicate `getRoomState`, `seatForToken`, SSE, and join-full behaviour and risk the bot drifting from friend rules. A `waiting` room that flips to `playing` on a fake join — rejected: it would need a second token-returning join result and breaks the never-waiting requirement.

### 2. Snapshot gains one field; tokens stay out by construction

`snapshot(room)` adds `bot: room.botDifficulty ? { difficulty: room.botDifficulty } : null`. Friend rooms never set the difficulty, so they emit `bot: null`; bot rooms emit `bot: {difficulty}`. `host` and `guest` remain `{name, mark}` copies as today, and `snapshot` still copies only those public fields — it never reads `hostToken`/`guestToken`. `createBotRoom` returns only the person's `{ok, code, mark, token, state}`; the bot token is generated into the room-private token slot and never copied to the result.

*Alternatives considered:* putting difficulty on the bot seat's public `{name, mark}` object — rejected: it changes the seat shape the proposal and specs fix as `{name, mark}` and would leak bot-room structure differently for the two seats. Returning the bot token for the server's own moves — rejected: the bot does not authenticate over the API; its moves are internal (Decision 3), so no token needs to leave the room.

### 3. One internal apply-move path; the bot moves through it with its private token

Inside `rooms.js`, extract the body of the current `makeMove` checks and board update into one internal helper (name is an implementation detail; it is not exported). The helper takes the room, the mark derived from the mover's token (person's token for a person move, the room-private bot token for a bot move), and the index, runs the existing checks in the existing order — seat token (`forbidden`), playing state (`not-playing`), turn (`out-of-turn`), index (`invalid-move`), occupied (`occupied`) — then places the mark, calls `winnerOf`, sets `finished`/`draw` or flips `turn`, exactly as today. `makeMove` becomes: look up room, derive the caller's mark from the caller's token, run the helper; if the helper accepted the move and the room is a bot room still `playing` with `turn` equal to the bot's mark, choose a bot index (Decision 4) and run the helper again with the bot's private token; return `{ok: true, state: snapshot(room)}` once. A rejected person move returns its existing failure before any bot move is attempted.

`createBotRoom` with `personMark === 'O'` and bot `rematch` (Decision 5) reuse the same trigger: after positioning the room, if it is the bot's turn and status is `playing`, run the helper once with the bot token before returning the snapshot. Because every operation is synchronous with no `await` between the person move and the bot reply, no second client move can interleave; `out-of-turn` protection is preserved.

The helper is the only writer of `board`/`turn`/`status`/`result` for moves, so win/draw detection (`winnerOf` over `WINNING_LINES`) exists once. `server.js` needs no change here: `POST …/moves` already broadcasts `r.state` once after responding, and that state now already includes the bot reply — exactly one broadcast per accepted person move, none for the bot move alone.

*Alternatives considered:* bot writes `board` directly and re-implements win/draw — rejected: two rule implementations can diverge (the request explicitly requires the same checks and logic). Bot moves in `server.js` after `makeMove` returns — rejected: `rooms.js` owns the room and `WINNING_LINES`; a server-side second `makeMove` call with a leaked bot token would expose that token and add a second broadcast. Async/timer bot replies — rejected: the specs require the reply in the same returned state and same broadcast; synchronous application also keeps tests deterministic.

### 4. Bot move choice: easy heuristic, hard exhaustive search, both inside `rooms.js`

Two internal chooser functions, selected by the room's stored difficulty, each returning an empty-cell index:

- **Easy:** collect empty cells. If any empty cell completes a bot winning line (test by placing the bot mark and calling the existing `winnerOf`, or equivalently checking the three cells of each `WINNING_LINES` entry), play the first such cell. Else if any empty cell would let the person complete a line next (same test with the person's mark), play the first such blocking cell. Else play a uniformly random empty cell via `randomInt(empty.length)` (`randomInt` is already imported from `node:crypto` for `freshCode`). Never returns an occupied or out-of-range index, so the shared helper's checks pass.
- **Hard:** exhaustive minimax over the remaining positions, scoring from the bot's perspective: bot win `+1`, draw `0`, person win `-1`, win over draw over loss. At each position the side to move is known from the mark counts/turn; terminal positions are detected with `winnerOf` and the full-board draw check. The chooser tries every legal empty cell via the same helper-level board mutation primitives (place, recurse, undo — on a board copy or with undo) and returns a cell with the best score; ties keep the first best cell found. With at most nine cells shrinking quickly, the search is tiny and runs synchronously in-process. Because the bot always picks a maximum-score move, it takes wins, blocks immediate losses, and with best defence thereafter cannot be beaten: the person can at best draw.

Both choosers only read `WINNING_LINES`/`winnerOf`; neither mutates the room. The chosen index is then applied solely through the shared helper with the bot token (Decision 3), so chooser bugs that produced an illegal index would surface as a failed helper call in tests rather than silent corruption — choosers must therefore only ever return empty cells.

*Alternatives considered:* hard as "win, else block, else centre/corner heuristic" — rejected: heuristics can lose to forks; the requirement is never beaten, which only exhaustive search guarantees. Depth-limited search with a heuristic leaf score — rejected as unnecessary complexity for a nine-cell game; full search to terminal is still trivial. A shared "best move" minimax for easy with randomness injected — rejected: easy's specified behaviour is win/block/random, not optimal-with-noise, and tests assert the win and block cells exactly.

### 5. Rematch branches on stored difficulty, reusing the same reset and opening trigger

`rematch(code, token)` keeps today's order for the caller: derive mark from token (`forbidden`), require `status === 'finished'` (`not-playing`). Then:

- **Friend room** (no stored difficulty): unchanged — record `room.rematch[mark] = true`; reset only when both flags are set, clearing board/result/agreements, `turn = 'X'`, `status = 'playing'`.
- **Bot room:** the caller's single agreement resets immediately — the same reset (fresh `createBoard()`, `result = null`, agreements cleared, seats/code/difficulty untouched, `turn = 'X'`, `status = 'playing'`), then the Decision 3 trigger: if the bot is X (person is O), apply the bot opening move through the helper in the same operation, so the returned snapshot shows one X and the person's turn. The bot never records a `rematch` agreement; `room.rematch` stays cleared for bot rooms.

The reset block exists once, shared by both branches; only the condition for running it (both-agree vs. bot-room-immediate) and the post-reset bot-opening trigger differ. `makeMove`'s post-move trigger and the rematch trigger call the same "bot moves if it is the bot's turn" step.

*Alternatives considered:* auto-setting the bot's `rematch` flag at creation so the existing both-agree code resets on the person's click — rejected: it reuses the reset but hides the branch in flag state and risks a stale flag after the first rematch; an explicit difficulty branch is clearer and the specs scope the friend rule to friend games. A separate bot rematch function — rejected: the proposal and specs fix the person's single existing `rematch` call.

### 6. Validation: name first, then the new `invalid-bot` check, before any room exists

`createBotRoom` validates in this order and creates no room on any failure:

1. `trimmedName(name)` — same helper as `createRoom`/`joinRoom`; `null` → `{ok: false, error: 'invalid-name'}`.
2. `difficulty` is exactly `'easy'` or `'hard'` **and** `personMark` is exactly `'X'` or `'O'`; otherwise `{ok: false, error: 'invalid-bot'}`.

Only after both pass does it call `freshCode()`/`freshToken()` and insert into `rooms`. Exact string equality (no case folding, no trimming) matches the spec wording "other than `easy` or `hard`" / "other than `X` or `O`" and the API body values. The `rooms.js` header error-kinds comment gains `'invalid-bot'`.

*Alternatives considered:* checking difficulty/mark before the name — rejected: friend creation's name check is the established first validation, and the proposal lists name validation first; name-first also keeps `invalid-name` precedence unambiguous when both are wrong. Folding case (`'Easy'`, `'x'`) — rejected: the API contract names exact values, and silent folding would accept inputs the specs require refusing.

### 7. Server: one `opponent` branch in the existing create handler, one error mapping

`server.js` imports `createBotRoom` alongside the existing room imports. In the `!code && !action` branch of `handleApi`, before the current friend call:

- If `body.opponent === 'bot'`: `r = createBotRoom(body.name, body.difficulty, body.mark)`; on success respond `201 {ok: true, code: r.code, mark: r.mark, token: r.token, state: r.state}`; on failure `sendError(res, r)`.
- Otherwise (no `opponent`, or any other value): the current `createRoom(body.name)` flow, unchanged.

`ERROR_STATUS` gains `'invalid-bot': 400`. No other handler changes: `moves`/`rematch` already broadcast `r.state` once, and bot replies are already inside that state (Decision 3). The static handler is untouched, so `/rooms.js` still falls through `fileFor` to 404.

*Alternatives considered:* a separate `POST /api/games/bot` route — rejected: the specs fix `POST /api/games` with `opponent: 'bot'` as the contract, and `parseApi` has no such action. Treating any truthy `opponent` as bot — rejected: only the exact `'bot'` value selects the bot flow; other values fall through to friend creation as a body without `opponent` does today.

### 8. Tests: room-level determinism, API-level wiring

Extend the two existing test files only; no new test file, no new packages (`pnpm test` runs them):

- `test/rooms.test.js`: import `createBotRoom`. Cover validation (`invalid-name` for empty name; `invalid-bot` for bad difficulty, bad mark, including missing values — asserting the `{ok: false, error}` failure shape and that a subsequent valid creation still works, since a failed creation returns no code to probe and creates no room). Person as X (host, `playing`, empty board, X to move, guest Bot O, `bot: {difficulty}`) and as O (first snapshot has exactly one X, no O, person's turn). Token secrecy: results and snapshots deep-equal the public shape and contain neither token string (assert the bot token is not obtainable — check no `token` field in `state`, and `seatForToken`/move attempts with any non-person token are `forbidden`). Join returns `full`. Easy: constructed positions where the bot has a winning cell (plays it and wins), where the person threatens (blocks), and a no-threat position asserting the reply is on an empty cell and the game continues on the person's turn (legal-random assertion, no exact cell). Hard: winning cell taken, blocking cell taken, and a never-loses property — play out scripted/best-defence person lines (including going second) asserting the person never reaches a win `result`. Bot reply in the `makeMove` returned state while still playing; finishing person move gets no bot reply. One-click rematch as X (same code/seats/difficulty, empty board, X to move) and as O (one X, person's turn), plus `not-playing` before finish and `forbidden` for a non-person token. Friend regression: existing tests keep passing; assert `bot: null` in friend snapshots.
- `test/api.test.js`: `POST /api/games` with `{name, opponent: 'bot', difficulty, mark}` returns 201 with person's code/mark/token/state and `bot: {difficulty}`, status `playing`; invalid difficulty/mark returns 400 `invalid-bot`; a name-only body keeps the friend 201 waiting flow (now with `bot: null`). Move flow over HTTP: subscribe via the existing SSE pattern (fetch the `/events` stream with the person's token and read frames with a `ReadableStream` reader, as `test/api.test.js` already does) and assert the broadcast after a person move already contains the bot reply and only one broadcast arrives per move. `GET /rooms.js` (or the static path for it) is 404, as the existing static tests assert for unserved files. Existing friend API tests unchanged apart from the additive field.

Hard never-loses is tested at room level by driving full games: for the person-as-X case the bot replies synchronously in the same `makeMove` results, so a test loop can play candidate person openings/lines and assert `result` is never the person's mark; exhaustive enumeration of person move sequences is feasible (branching collapses because the bot always replies) but a representative set of lines plus the win/block unit positions is acceptable — the binding guarantee comes from the minimax design, and the test pins the observable property.

*Alternatives considered:* mocking randomness for easy — rejected: the win/block cases are deterministic by construction, and the random case asserts legality only, so no seed injection is needed (`randomInt` from `node:crypto`, Decision 4). Testing hard never-loses exhaustively in the suite — kept optional/bounded: full enumeration is cheap for tic-tac-toe but the suite should stay readable; the design guarantees the property, tests assert it on played lines.

## Risks / Trade-offs

- [Bot token leaks via a future snapshot change] → Mitigation: `snapshot` copies explicit public fields only, as today; bot difficulty is the sole addition. Tests assert snapshot shape and that neither token appears in any result or broadcast.
- [Shared helper refactor changes friend move check order or error kinds] → Mitigation: extract the current `makeMove` body verbatim (same order: `forbidden`, `not-playing`, `out-of-turn`, `invalid-move`, `occupied`) and keep the existing friend tests green as the regression gate; the helper is internal with no signature change for callers.
- [Bot reply races a second person move] → Mitigation: all room mutations stay synchronous with no `await` between person move and bot reply, matching the existing join atomicity comment; the bot move lands before `makeMove` returns, so a follow-up request sees the person's turn again.
- [Hard search cost on the opening move] → Mitigation: at most 9! leafs in the worst theoretical case but far fewer distinct positions and immediate win/draw pruning via `winnerOf`; tic-tac-toe minimax to terminal is milliseconds in-process. No caching needed; if ever measured slow, memoising by board string is a local addition that changes no behaviour.
- [Easy random move is non-deterministic in tests] → Mitigation: tests assert win/block cells exactly and only legality (empty cell, game continues) for the random branch; no seeding hooks added.
- [`opponent` values other than `'bot'` silently create friend games] → Mitigation: this is the specified contract (body without `opponent` keeps friend flow; only exact `'bot'` selects bot); documented in Decision 7 and covered by the unchanged friend API test.
- [`bot: null` addition breaks strict snapshot consumers] → Mitigation: the change is additive and scoped by the friend spec delta; the current UI (`src/main.js`) reads named fields, and existing tests are extended to assert the new field rather than exact-object equality where needed.
- [Person-as-O opening move surprises clients expecting an empty board] → Mitigation: specified behaviour — first snapshot shows one X and person's turn; the later UI change consumes `turn`/`board` as rendered, requiring no special case beyond displaying the board as given.

## Migration Plan

No data migration: rooms are in memory only, so deploying is replacing `rooms.js` and `server.js` and restarting the Node process; in-flight friend and bot games are dropped on restart, as today. There is no feature flag and no rollback state to preserve — rollback is reverting those two files and restarting; clients holding old codes get `not-found`, the existing behaviour for dropped games.

Deployment order within the change: land `rooms.js` (new `createBotRoom`, shared helper, choosers, snapshot field, rematch branch) and `server.js` (`opponent` branch, `invalid-bot` mapping) together with the extended tests, then run `pnpm test`. The playful redesign lands before this change but is untouched by it, so the two changes compose without ordering constraints beyond the stated build order.

## Open Questions

None. Difficulty/mark validation, token secrecy, synchronous reply and opening semantics, one-click rematch, snapshot shape, and the API branch are all fixed by the proposal and spec deltas; the remaining choices (helper/chooser names, minimax tie-breaking among equal-score cells) are implementation details that do not change observable behaviour.
