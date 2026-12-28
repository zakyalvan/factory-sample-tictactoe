# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- The same server started with `pnpm start` (`node server.js`, Node >=22, plain JavaScript with no packages, `"type": "module"`) today only serves `index.html` at `/` and allow-listed `/src/*.js|css` files, and listens on `127.0.0.1` (`PORT` env, default 3000). `createApp()` is exported from `server.js` so tests can listen on an ephemeral port.
- `src/main.js` only renders the empty board from `createBoard()` in `src/board.js`; win, draw, and turn rules come from the predecessor change `tictactoe-playable-two-player-game` and are reused here, not redefined.
- Tests run with `pnpm test` (`node --test`) under `test/`, covering the static server and the board without a browser.

Constraints from the request: no sign-in or account (display name only), rooms held in memory in that same server process, moves synced between both players in real time on the same origin without refresh, and an invite link that works for whoever can reach the server rather than a hard-coded localhost address.

## Goals / Non-Goals

**Goals:**

- Add server-held, in-memory game rooms to the existing `server.js` process, with the server as the single authority for board state, turn, result, and rematch agreement.
- Create and join games by shareable link or short code using display names only (host X moves first, guest O second).
- Sync the full game state to both browsers in real time over the same origin, and reject invalid moves and invalid joins at the server.
- Keep the room logic testable without HTTP or a browser, alongside the existing `node --test` suite, and add no packages.

**Non-Goals:**

- Accounts, sign-in, matchmaking, public game lists, chat, persistence across server restarts, and sending invitations by e-mail (all out of scope per the proposal).
- Redefining win/draw rules; those stay with `tictactoe-playable-two-player-game`.
- Seat recovery or takeover after a player closes the page: a seat stays with its room for the life of the process, and a disconnected subscriber is simply dropped.

## Decisions

### 1. Room logic lives in a new server-side module, kept out of the served files

Add a plain module at the project root (for example `rooms.js`), imported by `server.js` and by tests, and *not* placed under `src/`, so the existing static allow-list in `server.js` keeps it unserved. It exposes create, join, move, rematch, and state operations over an in-memory `Map` from code to room, returning discriminated results (`ok` with the next state, or an error kind such as `invalid-name`, `not-found`, `full`, `forbidden`, `not-playing`, `out-of-turn`, `occupied`, or `invalid-move`) that `server.js` maps to HTTP statuses. Rationale: the logic can be unit-tested directly (create/join, turn and occupied-cell rejection, unknown and full games, rematch) without sockets, matching how `src/board.js` is already tested apart from the page. Alternative considered: putting the logic inside `server.js` — rejected because HTTP-coupled tests would be slower and brittle, and the proposal asks for room-logic tests. Alternative considered: putting it in `src/` next to `board.js` — rejected because the static server would then serve server-only code to every visitor.

### 2. The server is authoritative and broadcasts full state snapshots

A room holds: `code`, `host` and `guest` (`null` until joined) as `{ name, mark }`, `board` (nine cells), `turn` (mark to move), `status` (`waiting`, `playing`, or `finished`), `result` (winner mark, draw, or `null`), and per-seat rematch agreement flags. Every accepted change (guest joins, move, rematch agreement, rematch start) produces one snapshot of this state, which the server sends to both players; clients render the latest snapshot and never mutate game state locally. Rationale: one snapshot shape keeps both screens, turn display, and result trivially consistent, and makes reconnect/resync a matter of receiving the current snapshot again. Alternative considered: sending only move deltas — rejected as needless complexity and drift risk for a nine-cell board.

### 3. Real-time sync uses Server-Sent Events; moves and joins are ordinary same-origin requests

The client talks to the same origin it was served from:

- `POST /api/games` with `{ name }` creates a game (host X).
- `POST /api/games/:code/join` with `{ name }` joins as guest O.
- `POST /api/games/:code/moves` with `{ token, index }` submits a move.
- `POST /api/games/:code/rematch` with `{ token }` records rematch agreement for that seat.
- `GET /api/games/:code/events?token=…` is a Server-Sent Events stream that immediately sends the current snapshot and then every subsequent snapshot for that room.

`server.js` routes these API paths before the static file handling and keeps the existing allow-list and 404 behaviour for everything else, so the current server tests still hold. Rationale: play is overwhelmingly server-to-client push, so SSE needs no new dependency (the browser `EventSource` and Node's built-in `http` suffice), gives automatic reconnect, and lets a (re)connecting client resync from the first snapshot. Alternatives considered: WebSocket — rejected because it needs upgrade handling and, without packages, hand-rolled framing, for a capability (client-to-server push) that plain requests already cover; polling — rejected because it adds latency and load and fights the "no refresh" requirement less cleanly than a push stream.

### 4. There is no identity beyond a display name and a private per-seat token

Creating or joining returns the room's code, the caller's mark, and a long random token (`node:crypto`) known only to that player. Moves, rematch agreement, and the events stream must present the token of the seat they act for; the server derives the mark from the token, never from a client-claimed mark. The client keeps the token in memory for the session. Rationale: this is the minimum that lets the server know whose turn a move claims to be, and to stop a third person who merely knows the short code from moving for either seat — without introducing accounts, cookies, or sign-in. Alternative considered: trusting the mark sent by the client — rejected, since out-of-turn rejection would then be unenforced. Alternative considered: recovering a seat by re-entering the code — rejected, as it would let anyone replace a player; refresh recovery is out of scope (see Non-Goals).

### 5. Invite link is built by the client from its own origin; the server stops binding only to loopback

The invite link is `location.origin` plus a join path/query carrying the code (for example `/?join=CODE`, served by the existing `/` route), which the client reads on load to prefill the join flow. `server.js` additionally drops the hard-coded `127.0.0.1` listen host so the process is reachable at whatever address the host used (keeping the `PORT` behaviour). Rationale: the origin the host actually used is the one reachable by the guest, satisfying the spec's reachable-origin requirement with no server-side host guessing. Alternative considered: the server constructing the link from `Host` headers — rejected as proxy-dependent and less truthful than the client's own origin.

### 6. Short codes are generated server-side and unique among live rooms

A room's code is a short uppercase alphanumeric code drawn with `node:crypto`, retried on collision against the live-room `Map`, so separate games always have separate links and codes. Joining looks the code up in that `Map`: absent → `not-found`; present but already has a guest → `full`; the join check-and-set contains no `await`, so under Node's single-threaded execution two simultaneous joins cannot both take the guest seat. Empty or whitespace-only display names are trimmed and refused at both client and server (`invalid-name`).

### 7. Move validation and game end happen only on the server, reusing the existing rules

For a move, the server checks, in order: the token maps to a seat in that room; the room is `playing`; it is that seat's turn; `index` is an integer in `0..8`; the cell is empty. Any failure leaves board and turn unchanged and returns the matching error kind with no state broadcast. An accepted move places the mark, then applies the existing win/draw rules from `tictactoe-playable-two-player-game` to the board: win or draw sets `status: finished` and `result`; otherwise turn passes to the other mark. Moves while `waiting` or `finished` are rejected as `not-playing`. Rationale: a single server check-point enforces every rejection the spec requires, and both screens converge on the same snapshot. Alternative considered: validating in the client and trusting it — rejected per Decision 4.

### 8. Rematch is two recorded agreements, then a reset of the same room

Rematch agreement is recorded per seat on the room (and shown in snapshots so the other player can see that agreement is pending), but the board is reset — empty board, `result` cleared, host X to move, agreements cleared, same host/guest and code — only when both seats have agreed, and only from the `finished` state. A single agreement changes nothing about the board or result.

### 9. Client renders snapshots with text-only DOM writes

`src/main.js` gains the create/join forms (name entry; code entry or link-prefilled join), the waiting view showing the invite link and code with copy affordances, the board with both names/marks and whose turn it is, the result view with a rematch action, and the unknown-code and full-game messages (mapped from the server's error kinds). Board cells are real buttons enabled only when the snapshot says it is this player's turn; rendering continues to use `createElement`/`textContent` as today, so display names can never inject markup. Styles extend `src/style.css` as needed; `index.html` gains the containers the new views need.

## Risks / Trade-offs

- [Binding beyond loopback exposes the server to whoever can reach it] → Accepted by requirement: the invite link must work for anyone who can reach the server. Mitigations within scope: rooms are ephemeral and in-memory only, the short code alone grants nothing beyond joining a not-yet-full game, and moves/rematch require the private per-seat token. No accounts or data exist to leak.
- [Short codes are guessable] → A guessed code can only ever join a waiting game as guest O or learn that a game is full; it cannot move for either seat (Decision 4). Codes are crypto-random and collision-retried.
- [SSE connections through proxies may buffer or drop] → The server sends the full snapshot immediately on connect and on every change, so a dropped and auto-reconnected stream resyncs in one message; subscribers are removed when their connection closes.
- [Per-seat token travels in the events-stream query string] → `EventSource` cannot set headers, so the token rides in the query for that one same-origin subscription; it is long, random, per-seat, and useless once the server process (and its rooms) is gone.
- [Rooms accumulate in memory for the life of the process] → Accepted: persistence and expiry are explicitly out of scope, and a restart clearing all rooms is specified behaviour.
- [A player who reloads loses their seat] → Accepted trade-off of the token-in-memory choice; the room and the other seat are unaffected, and no seat takeover is offered (see Non-Goals).

## Migration Plan

No data migration: rooms exist only in the memory of the `pnpm start` process. To deploy, start the updated server with `pnpm start` as before; `PORT` handling is unchanged. Rollback is reverting `server.js`, the client files, and the new room module — any live rooms simply cease to exist with the process, which matches the specified restart behaviour. Existing static-serving tests must keep passing; new room-logic tests run under the same `pnpm test`.
