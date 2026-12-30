# Proposal

## Why

The current friend-invite game looks plain: board cells are transparent, X and O share one colour, and Create, Join, Copy and Rematch are hard to tell apart, so it does not feel like a fun game. This follow-up to the confirmed `playful-game-redesign` gives the existing friend game — joined by link or code — a bright, playful presentation first, on its own, without bot play or any change to game rules, server behaviour or API.

## What Changes

- Give the existing friend-invite tic-tac-toe game a playful, colourful look so it feels like a fun game, for friend games only.
- In `index.html` make only small structure changes: add a titled header area around the heading and a short tagline, keep the `<h1>Tic-tac-toe</h1>` text, keep every existing id (`lobby`, `invite`, `game`, `players`, `status`, `board`, `result`, `rematch`, `message`) and aria labels, and keep the game section hidden until a game starts. Card grouping will mostly come from CSS.
- Restyle `src/style.css` with a bright game palette through CSS variables that stays readable in light and dark schemes, with no external fonts, images or packages. Make each `.panel`, the invite area and the game area read as cards with padding, rounded corners and a clear border or shadow.
- Give the main button in each panel one strong filled style via the existing `primary` class, and distinct secondary styles for `copy` and `rematch-btn`. Style inputs (`name-input`, `code-input`), `player` badges, `invite-link`, `invite-code`, `status`, `result-text` and `error`, with a visible keyboard focus style.
- Turn board cells into solid tiles with rounded corners and large bold marks, keeping the responsive board size so filled cells stay legible when disabled.
- In `src/main.js` make one small behaviour-neutral change: when rendering a cell keep the `cell` class and add `cell-x` for X or `cell-o` for O, then colour those two classes differently in CSS.
- Do not change move, turn, result or rematch logic, the `/api/games`, `/join`, `/moves`, `/rematch` or `/events` calls, or text-only rendering: keep `createElement`/`textContent` with no `innerHTML`, keep the `EventSource` live stream, and keep tokens in memory only.
- Out of scope: bot screens (a later change), accounts, persistence, scores, timers and new dependencies.

## Capabilities

### New Capabilities

### Modified Capabilities
- `friend-invite-games`: The presentation of the existing screens changes — X and O marks are shown in different colours and the lobby, invite and game views use the playful card, tile and button styling above — while the underlying create, join, turn, result, invite and rematch requirements, game rules, server behaviour and API stay unchanged.

## Impact

- `index.html`: small structure changes only (titled header area and short tagline); existing heading text, ids, aria labels and the initially hidden game section are preserved.
- `src/style.css`: the main restyle — CSS-variable bright palette for light and dark schemes, card-like panels, invite and game areas, strong `primary` and distinct `copy`/`rematch-btn` buttons, styled inputs, badges, invite, status, result and error elements, visible keyboard focus, solid board tiles, and different colours for `cell-x` and `cell-o`.
- `src/main.js`: only the behaviour-neutral addition of `cell-x` or `cell-o` alongside `cell` when rendering a cell.
- Unchanged: `rooms.js`, `server.js` and `src/board.js`; no game rules, server behaviour or API change, and no new dependencies, external fonts or images — plain JavaScript on Node >=22 remains.
- Verification: `pnpm test`, especially `test/client.test.js`, which checks the ids above, text-only rendering and `.cell`; also check the create, join by link or code, waiting, playing, finished and rematch views at desktop and narrow widths.
