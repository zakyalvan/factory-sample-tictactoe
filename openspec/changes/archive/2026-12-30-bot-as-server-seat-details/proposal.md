# Proposal

## Why

A person playing alone currently has no opponent: a server room stays `waiting` until a second person joins by invite, so there is no way to play easy or hard without a friend. This follow-up to the confirmed `bot-as-server-seat`, built second after `playful-game-redesign-details`, adds the bot as a server-side second seat in the existing room and live stream — tested server behaviour and API only, with no bot screens yet — reusing the existing per-seat token, move validation, win/draw rules and SSE broadcast, and keeping friend games unchanged.

## What Changes

- Add playing against a server bot as the second seat of the existing room and live stream, not as a separate browser-only path; no bot UI or screens in this change.
- In `rooms.js`, add the new exported `createBotRoom(name, difficulty, personMark)`, returning the same success shape as the existing `createRoom` (`{ok, code, mark, token, state}`), where `mark` and `token` are the person's. The bot seat's token stays private: it is never returned and never put in a snapshot. Validate the name as friend creation does (the existing `invalid-name` failure for an empty name); require `difficulty` to be `easy` or `hard` and `personMark` to be `X` or `O`, otherwise fail with the new `invalid-bot` error and create no room.
- A bot room uses the existing six-character code, lives in memory only (a restart drops it), has both seats filled and is `playing` immediately, never `waiting`; joining it later through the existing join returns `full`, as a full friend game does. Snapshots gain a new `bot` field: `bot: {difficulty}` for bot rooms and `bot: null` for friend rooms, while `host` and `guest` remain `{name, mark}` and the bot seat's name is `Bot`.
- If the person chooses X, they are host X to move on an empty board and the bot is guest O. If they choose O, the bot is host X and guest is the person O, and the bot makes its opening move synchronously before the result is returned, so the first snapshot shows one X and it is the person's turn.
- Refactor move application inside `rooms.js` (new shared internal path) so the bot moves through the same token, playing-state, turn, index and occupied-cell checks and the same win/draw/turn logic as a person, reusing the existing `WINNING_LINES` and `winnerOf` check. After each accepted move by the person, if the game is still playing and it is the bot's turn, the bot moves at once, and the returned state — and the SSE broadcast of it — already includes the bot's reply.
- Easy bot play (new): take a winning move when one exists, otherwise block the person's immediate winning threat, otherwise play a random empty cell.
- Hard bot play (new): play the best move (win over draw over loss, found by searching the remaining positions), so it takes wins, blocks losses and otherwise cannot be beaten; a draw is the best the person can do against it.
- Bot-room rematch is one click (new): the person's single existing `rematch` call alone resets the same room and code to a fresh board with the same seats and difficulty, with no second agreement needed; if the person is O, the bot opens again in that same operation. Friend rematch still needs both agreements.
- In `server.js`, extend `POST /api/games`: a body `{name, opponent: 'bot', difficulty, mark}` calls `createBotRoom(name, difficulty, mark)` and returns 201 with the person's `code`, `mark`, `token` and `state`, while a body without `opponent` keeps the current friend flow. Add the new `invalid-bot` mapping to 400 in `ERROR_STATUS`. Keep `rooms.js` unserved by the static server as today, and add no packages.
- Extend `test/rooms.test.js` and `test/api.test.js` to cover: name and difficulty/mark validation; person as X and as O including the bot opening move; bot token secrecy; easy win, block and legal random move; hard win, block and never losing with best defence; the bot reply arriving in the move response and on the SSE stream; one-click rematch for both marks; and friend create/join/move/rematch unchanged.
- Out of scope: bot UI, browser-local play, persistence and accounts.

## Capabilities

### New Capabilities
- `bot-games`: Playing tic-tac-toe against a server bot (easy or hard) as the second seat in the existing in-memory room and live stream, reusing per-seat tokens, move validation, win/draw rules and SSE broadcast, with the bot snapshot field, a private bot token, synchronous bot replies and opening moves, and one-click rematch.

### Modified Capabilities
- `friend-invite-games`: Friend snapshots gain `bot: null`, and the both-agree rematch and host-X-moves-first requirements are scoped to friend games, so the bot room's one-click rematch and person-as-O opening (owned by `bot-games`) are exceptions rather than conflicts; friend create, join, move and rematch behaviour is otherwise unchanged.

## Impact

- `rooms.js`: new exported `createBotRoom(name, difficulty, personMark)`, a bot seat named `Bot` with a private bot token and its difficulty, the new snapshot `bot` field (`{difficulty}` or `null`), the refactored shared move application reusing `WINNING_LINES` and `winnerOf`, the new easy/hard bot move choice, and the bot branch of the existing `rematch`; existing friend paths (`createRoom`, `joinRoom`, `getRoomState`, `seatForToken`, `makeMove`, `rematch`) keep their behaviour apart from `bot: null` in friend snapshots and the bot branches.
- `server.js`: `POST /api/games` gains the `opponent: 'bot'` branch calling `createBotRoom(name, difficulty, mark)` (201 with the person's code, mark, token and state), `ERROR_STATUS` gains `invalid-bot: 400`, and the existing SSE broadcast carries states that already include bot replies; the static server still serves only `/src/*` files, so `rooms.js` remains unserved. No new packages; plain JavaScript on Node >=22 remains.
- Tests: `test/rooms.test.js` and `test/api.test.js` are extended as listed under What Changes; run with the existing `pnpm test`.
- Unchanged: `index.html`, `src/main.js`, `src/style.css` and `src/board.js` (no bot screens or UI), friend-game API flow apart from the additive snapshot field, and in-memory-only rooms with no persistence or accounts.
