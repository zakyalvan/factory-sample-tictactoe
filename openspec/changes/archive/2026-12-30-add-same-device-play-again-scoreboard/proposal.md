# Proposal

## Why

After a browser-only same-device game finishes, the two people sharing the screen have no immediate next round or running score, so continuing a series means restarting manually and losing track of wins and draws. Building on `add-same-device-game`, this change adds a one-button Play again and an in-memory scoreboard for the current same-device series, so the same pair can continue at once with the score preserved across rounds and no online rematch, server state or persistence involved.

## What Changes

- After a same-device game finishes, show one Play again button on the shared screen. Clicking it starts a fresh empty board with the same effective names and marks, the first person still X and moving first, and the second person still O. It must not use the online both-players-agree rematch flow, a server call, or a seat token.
- Add a scoreboard to the same-device game view showing wins for the first person's effective name, wins for the second person's effective name, and the number of draws.
- Count each finished game exactly once: an X win increments the first person's tally, an O win increments the second person's tally, and a draw increments only the draw tally. Re-rendering or clicking Play again must never count the same finished game again.
- Keep the scoreboard only in page memory for the current same-device series. Preserve it across Play again rounds with the same pair of effective names. Reset all counts to zero when a new same-device series is started with different effective names, when same-device play is left for the lobby or another mode, or when the page is reloaded; use no localStorage, cookie, server state, account, or other persistence.
- Add a scoreboard container inside `#game` in `index.html`, preserving all existing ids. Render names and counts with `textContent`/`createElement` only, and style the scoreboard and Play again button in `src/style.css` using the existing palette variables, readable light and dark schemes, and visible keyboard focus.
- Create the `same-device-games` capability spec (no main spec exists yet) with Requirement/Scenario coverage for Play again keeping the same names and X first, each scoreboard increment, exactly-once counting, preservation across rounds, and reset on changed names, leaving the mode, and reload.
- Update `README.md` briefly to describe same-device Play again and the in-memory scoreboard.
- Add tests under `pnpm test` proving wins for each seat and draws are counted once, Play again clears the board while retaining names and tally with X to move, changed names and leaving the mode reset the tally, a fresh page state starts at zero, and existing online and bot behaviour is unchanged.
- Out of scope: scoreboards for online or bot games, persistence across reloads, accounts, packages, a match-winning threshold or best-of rule, alternating the first player, and any change to `server.js`, `rooms.js`, the API, or SSE sync.

## Capabilities

### New Capabilities
- `same-device-games`: Browser-only same-device play with immediate Play again and a page-memory scoreboard. No main spec for this capability exists yet (the prerequisite `add-same-device-game` supplies the browser-only same-device game itself), so this change creates its spec: Play again after a finished same-device game restarts a fresh board with the same effective names and marks and the first person still X to move, without the online rematch flow, a server call, or a seat token; a page-memory scoreboard counts each finished game exactly once by seat win or draw, is preserved across Play again rounds with the same pair of effective names, and resets to zero on different effective names, leaving same-device play for the lobby or another mode, or page reload.

### Modified Capabilities
- None.

## Impact

- Depends on `add-same-device-game`, which is not yet archived in this repository copy: it provides the browser-only same-device game, its effective names, and the same-device game view this change extends, and this change creates the new `same-device-games` main spec on archive; no **BREAKING** change is proposed.
- `index.html`: new scoreboard container inside `#game`, with all existing ids preserved.
- `src/main.js`: Play again button and scoreboard display, counting, preservation, and reset for the browser-only same-device series, rendered with `textContent`/`createElement` only and with no server call, seat token, or online rematch for this flow.
- `src/style.css`: scoreboard and Play again button styles using the existing palette variables, readable in light and dark schemes, with visible keyboard focus.
- Specifications, documentation, and tests: new `same-device-games` spec delta, a brief `README.md` update, and new tests under the existing `pnpm test` command confirming existing online and bot behaviour is unchanged.
- Unchanged: `server.js`, `rooms.js`, the API, and SSE sync; no packages, accounts, or persistence are added, and no scoreboard is added to online or bot games.
