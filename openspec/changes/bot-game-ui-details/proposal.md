# Proposal

## Why

The server bot (`bot-as-server-seat-details`, built after `playful-game-redesign-details`) is tested over the API and in `state.bot` snapshots, but `src/main.js` offers only the friend Create and Join panels, so a person playing alone has no way to start or finish a bot game from the browser. This follow-up to the confirmed `bot-game-ui` adds only the bot screens — a lobby panel to start a bot game and the in-game presentation of a bot room — reusing the existing session, move, live-stream and rematch calls, after the playful redesign and the server bot are built.

## What Changes

- Add a `Play the bot` panel in `src/main.js` beside the existing Create a game and Join a game lobby panels, following those panels' patterns and built only with `createElement` and `textContent` (no `innerHTML`); no bot logic lives in the browser.
- The bot panel needs a display-name input validated with the existing `validateDisplayName`, a difficulty choice of `easy` or `hard`, a mark choice letting the person pick `X` or `O` (default `X`), clear labels for every control, and one main start button using the `primary` class.
- On submit, post to `/api/games` with `{name, opponent: 'bot', difficulty, mark}` using the chosen difficulty and mark, then reuse the existing `enterGame` path so the session (`code`, `mark`, token in memory only), the `EventSource` stream and `render` work exactly as for friend games. Empty names show the existing display-name message; add a friendly `errorMessageFor('invalid-bot')` message for rejected bot choices.
- In `render`, recognise a bot room from `state.bot` (added by the server bot change): do not show the invite link, game code or copy buttons for it, and never show the waiting-for-a-player view. Show the bot as a player badge, for example `Bot (easy) (O)`, using the difficulty from `state.bot`.
- If the person chose `O`, the first snapshot already contains the bot's opening `X` move and the turn label names the person, so no special first-render handling is needed. Cells keep using `isCellEnabled`, so they are enabled only on the person's turn; the bot's reply arrives in the move response and on the live stream with no extra request from the page.
- For a finished bot game, show the result as today but replace the two-person rematch agreement text and button with a single `Play again` button (`rematch-btn` class) that posts once to the existing `/rematch` endpoint with the person's token; the server resets the room and, when the person is `O`, the bot opens again.
- Keep all existing ids (`lobby`, `invite`, `game`, `players`, `status`, `board`, `result`, `rematch`, `message`), the `?join=CODE` prefill, and the friend create/join flows unchanged, and add only small CSS for the new choice controls in `src/style.css`, reusing the card and `primary` styles from the playful redesign.
- Update `test/client.test.js` to cover the bot panel while keeping its checks for ids, no `innerHTML`, `EventSource`, `/moves` and `/rematch`, and run `pnpm test`.
- Manual verification: start as `X` on easy and hard and see the bot reply after each move, start as `O` and see the bot open, finish a game and restart with one click for both marks, and confirm friend create/join by link or code still works.
- Out of scope: local bot play, inviting a friend into a bot room, scores, persistence and accounts.

## Capabilities

### New Capabilities

### Modified Capabilities
- `bot-games`: Bot games gain browser screens — the `Play the bot` start panel posting `{name, opponent: 'bot', difficulty, mark}`, bot-room rendering from `state.bot` with a bot player badge and no invite, code, copy or waiting view, and a single `Play again` button for the existing one-click rematch — superseding this capability's current "no bot UI or screens here" requirement; server bot behaviour, API, private bot token and one-click rematch semantics are unchanged.
- `friend-invite-games`: Lobby and presentation requirements are updated to include the bot panel beside the friend panels (reusing the card, `primary`, badge and text-only styles) and to scope the current no-bot-screens presentation clauses to friend games; friend create, join by link or code, `?join=CODE` prefill, preserved ids, move, turn, result and both-agree rematch behaviour are unchanged.

## Impact

- `src/main.js`: new `Play the bot` panel built with `createElement`/`textContent`, submit handling reusing `validateDisplayName`, `enterGame` and `errorMessageFor` (with a new `invalid-bot` message), and the `state.bot` branch in `render` for the badge, no-invite/no-waiting views and `Play again`; existing friend lobby, `enterGame`, `EventSource` stream, move posting and `isCellEnabled` board behaviour are reused unchanged.
- `src/style.css`: small CSS only for the new difficulty/mark choice controls, reusing the playful-redesign `.panel` card and `.primary` button styles.
- `test/client.test.js`: extended to cover the bot panel while keeping its checks for the preserved ids, no `innerHTML`, `EventSource`, `/moves` and `/rematch`; run with the existing `pnpm test`, plus the manual verification listed under What Changes.
- Unchanged: `index.html` ids and `?join=CODE` prefill, `rooms.js` and `server.js` bot logic and API (already built by `bot-as-server-seat-details`), `src/board.js`, and friend create/join/play/rematch flows; no new packages — plain JavaScript on Node >=22 remains.
