# Proposal

## Why

Friends of a player have no way to join the same game from their own browser, even though the project promises play by invitation with a link or code and no sign-in. Building on the playable two-player game in `tictactoe-playable-two-player-game`, this change adds that invite mode so a host and an invited guest can play a full game online.

## What Changes

- Add game creation with a display name only (no sign-in or account): the host is X and moves first, and is shown a shareable link for that game plus a short code in the app for copying/sharing.
- Add joining by link or code: a friend opens the link or enters the code, types their display name, and joins as the second player, O.
- Hold game rooms in memory on the same Node server started with `pnpm start` that serves the app, and sync moves to both players in real time on the same origin so neither player has to refresh; the invite link works for whoever can reach that server, not a hard-coded localhost address.
- Show both players' display names, marks, whose turn it is, and the game result on both screens.
- Reject moves at the server when they are out of turn or into an occupied cell.
- Reuse the existing win and draw rules.
- After a finished game, start a rematch on a fresh board only once both players have agreed to it.
- When joining with an unknown code, or joining a game that is already full, show a clear message instead of joining.
- Test the room logic for creating and joining a game, turn and move validation, and full or unknown games.
- Out of scope: accounts, matchmaking or public game lists, chat, persistence across server restarts, and sending invitations by e-mail.

## Capabilities

### New Capabilities
- `friend-invite-games`: Creating and joining online games by invite link or short code with display names, real-time play between host X and guest O, server-side move validation, rematch by mutual agreement, and clear unknown-code and full-game join errors.

### Modified Capabilities

## Impact

- `server.js` (started by `pnpm start` as `node server.js`, Node >=22): today it only serves `index.html` and `/src/*.js|css`; it also holds the in-memory rooms and the same-origin communication that creates, joins, updates, and rematches games. It currently listens on `127.0.0.1`, so producing an invite origin reachable by the invited player is part of this change.
- `index.html` and `src/main.js` (with `src/style.css` as needed): today `src/main.js` only renders an empty board from `src/board.js`; the page gains display-name entry, create/join by link or code, showing and copying the invite link and code, the synced online board with names and turn, result and rematch agreement, and unknown/full error messages.
- Rules from `tictactoe-playable-two-player-game`: reused for wins and draws, not redefined here; this change does not depend on the bot mode.
- Tests under `test/`, run by the existing `pnpm test` (`node --test`): new room-logic tests for creating/joining, turn/move validation, and full/unknown games, alongside the existing board and server tests.
- No separate server, account system, or persistence: rooms live only in the memory of the `pnpm start` process.
