# Design

## Context

See proposal.md for motivation. The starting points that constrain this design are in the current code:

- `package.json` has no dependencies, `type: module`, Node `>=22`, and only `start` (`node server.js`) and `test` (`node --test`) scripts; `pnpm-lock.yaml` is an empty importer.
- `src/board.js` exports only `createBoard()`, returning nine `null` cells. `src/main.js` renders them as static `div`s with `role="img"` in `index.html`; nothing is playable.
- `server.js` is a dependency-free Node `http` server exporting `createApp()`, listening on `127.0.0.1:$PORT` (default 3000) when run directly. It serves only `index.html` and an allowlist matching `/^\/src\/[a-z0-9-]+\.(js|css)$/`, returning 404 otherwise.
- `test/board.test.js` tests only `createBoard()`; `test/server.test.js` expects `/`, `/src/board.js`, and 404s for `/package.json`, `/server.js`, `/src/%2e%2e/package.json`, `/src/missing.js`, and `/%`.
- `src/style.css` already provides a responsive three-column board grid (`width: min(90vw, 20rem)`) that the React styles can evolve from.

There are no existing main specs, no accounts, persistence, routing, or backend to integrate with.

## Goals / Non-Goals

**Goals:**

- Establish the React/TypeScript/Vite/pnpm structure with `src/game.ts` as pure, browser-free rules that later bot and online modes can reuse unchanged.
- Define an exact file layout, a small immutable game-state API, and one test runner so `pnpm test`, `pnpm build`, `pnpm dev`, and `pnpm start` all work from a clean `pnpm install`.
- Keep the production server dependency-free while serving the Vite build safely (confined to the build output, correct content types, 404 for anything else).
- Meet the spec's accessibility and responsive requirements by construction: native buttons, descriptive accessible names, a live region for turn/result text, and a fluid board grid.

**Non-Goals:**

- No router, global state library, backend, persistence (`localStorage` included), accounts, or score history — game and names live only in React state for the session.
- No component/UI test harness (no jsdom or Testing Library) in this change; the request requires covering the rules with tests, and server behaviour is covered by server tests.
- No visual-design system beyond making the existing responsive grid, winning-line highlight, and focus states work.
- No AI bot or online play; the logic boundary is designed so they can be added later without changing the rules module's consumer contract.

## Decisions

### 1. File layout: Vite root entry, UI under `src/`, rules in one pure module

Replace the current plain-JavaScript entry points with:

- `index.html` (repo root, as required by Vite): root `<div id="root">` and `<script type="module" src="/src/main.tsx">`.
- `src/main.tsx`: creates the React root, renders `App` in `StrictMode`, imports the stylesheet.
- `src/App.tsx`: owns the submitted names and the board, plus the handlers; derives the phase from them and renders either the start screen or the game screen.
- `src/components/StartScreen.tsx`: holds the two raw (unsubmitted) input values in its own state and calls back with them when the player starts the game.
- `src/components/Board.tsx`: presentational board — turn/result text, the nine cell buttons, winning-line highlight, and the Play again control; receives the board, names, outcome, and callbacks.
- `src/game.ts`: pure rules (see Decision 2). No React, DOM, or browser imports.
- `src/game.test.ts`: Vitest tests for the rules, replacing `test/board.test.js`.
- `src/style.css`: evolved from the current stylesheet (grid, cell, highlight, focus, start-screen and result styles).
- `vite.config.ts` (React plugin) and `tsconfig.json` (strict, bundler module resolution, covering `src/` and `vite.config.ts`; `server.js` and its test stay plain JavaScript outside the TS project).
- Deleted: `src/board.js`, `src/main.js`.

Rationale: `App` as the single state owner with presentational children is the smallest structure that satisfies the spec, and keeping `Board` dumb leaves the door open to rendering the same board for a bot or remote opponent later. Alternatives considered: a single `App.tsx` with everything inline (rejected: start screen and board would be harder to reason about and reuse), and a router/global store (rejected: one screen transition, setup → playing → finished, needs no routing or shared state).

### 2. Pure rules API in `src/game.ts`: immutable transitions, outcome derived from the board

```ts
type Player = 'X' | 'O';
type Cell = Player | null;
type Board = readonly Cell[]; // length 9, row-major indices 0–8

createBoard(): Cell[]                       // nine nulls (successor of the current export)
currentPlayer(board): Player                // X when counts are equal, otherwise O
applyMove(board, index): Board              // new board with the current player's mark
evaluate(board): Outcome                    // playing | won | draw
type Outcome =
  | { status: 'playing' }
  | { status: 'won'; winner: Player; line: readonly [number, number, number] }
  | { status: 'draw' };
```

- The eight winning lines are a module constant of index triples (three rows, three columns, two diagonals). `evaluate` checks for a completed line before checking for a full board, so winning on the last empty cell is a win, not a draw.
- `applyMove` is immutable and total: it returns the board unchanged when the index is out of range, the cell is occupied, or the game is already won/drawn. `App` can therefore call it unconditionally on every cell activation, and the "occupied cells cannot be changed" and "no moves after the game ends" requirements hold in logic, not just in the UI.
- The player to move is derived from mark counts rather than stored, so board and turn can never disagree. Play again is simply `createBoard()` with names untouched (in `App` state, not in `game.ts`).

Alternatives considered: storing `nextPlayer` and `status` alongside the board (rejected: redundant state that can drift; outcome is cheap to derive from nine cells), mutating the board in place (rejected: React state needs new references, and the existing test already asserts each `createBoard()` is an independent copy), and a class-based `Game` (rejected: plain functions over a value are simpler to test and to reuse from bot/online modes).

### 3. React state: names normalized once in `App`, phase derived

- Before the game starts, `StartScreen` holds the two raw input values in its own controlled-input state. On start it passes them to `App`, which trims each value and substitutes `Player X` / `Player O` when the result is empty (covering whitespace-only input), storing `{ X: string; O: string }` display names in state.
- `App` state is `{ names, board }`; the screen is the start screen while `names` is null, and afterwards the game screen with the outcome from `evaluate(board)`. Turn text is `<name> to move` using the current player's display name; the result text names the winner (`<name> wins`) or announces `Draw`.
- Nothing is persisted, so a reload returns to the start screen with defaults. This matches "no saved games" in the proposal.

Alternatives considered: keeping names inside `game.ts` (rejected: display names are presentation concerns, not rules, and the bot/online modes will supply their own), and uncontrolled inputs read from the DOM (rejected: controlled inputs make the blank/whitespace defaulting explicit and testable at the `App` boundary).

### 4. Accessibility and layout: native buttons, guards in logic, live region, fluid grid

- Each cell is a native `<button type="button">`, so keyboard activation (Enter/Space) works without handlers. Its accessible name is `Cell <n>, empty` or `Cell <n>, X` / `Cell <n>, O` (1-based, row-major), via `aria-label`, with the mark as visible text.
- Cells are **not** `disabled` when occupied or after the game ends. They stay focusable and activatable, and `applyMove` makes the activation a no-op. This keeps occupied cells discoverable by keyboard and assistive technology (their names still say X/O) instead of silently dropping them from the tab order, and centralizes the guard in the tested logic. The trade-off is that a keyboard user can "activate" an occupied cell with no visible effect; the turn indicator simply does not change, matching the spec scenario.
- Winning cells get a highlight class (and no other cells do). The highlight is never the only signal: the result text also announces the winner by name.
- Turn and result text live in a single `aria-live="polite"` region so updates are announced without moving focus. "Play again" is a native button shown only after the game ends; focus is left where the browser puts it (activating it removes it from the page, returning focus to the body — acceptable for this scope).
- Layout keeps the current approach: a CSS grid of three equal columns, `width: min(90vw, 20rem)` (or equivalent fluid sizing), square cells via `aspect-ratio`, wrapping start-screen controls, and `:focus-visible` outlines. No breakpoints are needed for a 3×3 board; the fluid width alone satisfies the narrow-viewport scenario.

Alternatives considered: `disabled` occupied cells (rejected, see above), `role="gridcell"`/`grid` semantics (rejected: nine buttons in reading order are simpler and correct for a small board), and a canvas-rendered board (rejected: loses native button accessibility for nothing).

### 5. Toolchain and scripts: Vite + React plugin, `tsc --noEmit` typecheck, Vitest for all tests

`package.json` gains `react` and `react-dom`, and dev dependencies `vite`, `@vitejs/plugin-react`, `typescript`, `@types/react`, `@types/react-dom`, and `vitest`, all installed through pnpm (lockfile regenerated by `pnpm install`, never hand-edited). The Node `>=22` engine requirement is retained; no `packageManager` field is added. Scripts:

- `dev`: `vite`
- `build`: `tsc --noEmit && vite build` — typechecking is a separate gate from bundling, so a type error fails the build even though esbuild would strip types silently.
- `start`: `node server.js` (unchanged script; the server now serves `dist/`)
- `test`: `vitest run`

`pnpm start` does **not** build first: development, building, and serving stay separate, composable steps, and the README documents the clean-install sequence (`pnpm install`, then `pnpm dev` / `pnpm build && pnpm start` / `pnpm test`). Alternatives considered: chaining the build into `start` (rejected: surprising and slow on every start), Vite project-reference `tsconfig` files (rejected: one strict `tsconfig.json` is enough at this size), and keeping `node --test` with Node's type stripping for the rules tests (rejected: it constrains TS to erasable syntax and splits testing across two runners).

Tests: `src/game.test.ts` covers `createBoard`, `currentPlayer`, `applyMove` (first move X, alternation, occupied-cell no-op, no moves after win/draw, immutability), and `evaluate` (row/column/diagonal wins for both marks, win-on-last-cell beats draw, full-board draw, in-progress). `test/server.test.js` is rewritten to the Vitest API (`describe`/`it`/`beforeAll`/`afterAll`) keeping the same ephemeral-port `fetch` harness; it no longer requests `/src/board.js` (see Decision 6).

### 6. Server: same dependency-free `http` server, now confined to the Vite build output

`server.js` keeps its shape — `createApp()` export, direct-run listen on `127.0.0.1:$PORT`, 404/500 handling — but serves from `dist/` instead of the source allowlist:

- `createApp(rootDir?)` defaults `rootDir` to the `dist/` directory beside `server.js`; the optional parameter exists so tests can pass a temporary fixture directory instead of requiring a prior build (this keeps `pnpm test` green from a clean install with no `dist/`).
- `/` serves `dist/index.html`. Other paths are URL-decoded, resolved inside `rootDir`, and rejected with 404 if they escape it (covering `/../`, `/%2e%2e/`, encoded slashes) or do not exist. This replaces the `/src/` regex allowlist; the old source-serving behaviour is the proposal's BREAKING change.
- Content types by extension: `html`, `js`, and `css` as today, plus `svg` (`image/svg+xml`) and `json` (`application/json`); any other extension is served as `application/octet-stream`. Vite's hashed assets under `/assets/` are served by the same confined-resolution rule; no SPA fallback is needed (single page, no routes), so unknown paths are a plain 404.
- The server tests build a temp fixture (`index.html`, an `assets/index-*.js`, a CSS file) and assert: `/` serves the page as HTML, the asset is served with a JavaScript content type, and `/package.json`, `/server.js`, traversal attempts, missing files, and malformed encodings (`/%`) all return 404.

Alternatives considered: `vite preview` or a static-server dependency such as `express`/`sirv` (rejected: the existing server already works, is dependency-free, and the proposal says to adapt it; `pnpm start` must remain `node server.js`), serving `src/` in production via the Vite dev server (rejected: dev and production serving must not be conflated), and falling back to `index.html` for unknown paths (rejected: there are no client-side routes to support, and a fallback would mask missing-asset errors).

### 7. Housekeeping tied to the build

- `.gitignore` gains `dist/` (the build output is regenerated by `pnpm build`; `node_modules/` is already ignored).
- `README.md` is rewritten for the new stack: prerequisites (Node >=22, pnpm), `pnpm install`, `pnpm dev`, `pnpm build`, `pnpm start` (after building), `pnpm test`, a note that the rules live in `src/game.ts` separate from the React components, and that play is local two-player on one browser with no sign-in.

## Risks / Trade-offs

- [`pnpm start` before any `pnpm build` serves 404s because `dist/` does not exist] → The README documents build-then-start as the sequence; the server still returns a clean 404 rather than crashing. Deliberately accepted over auto-building in `start`.

- [Confining file resolution to `dist/` is the security-critical part of the adapted server; a decoding/resolution mistake could expose `server.js` or `package.json`] → Resolve-then-prefix-check against the canonical `rootDir`, deny on any decode error, and keep the traversal/malformed-URL cases from the current server tests (adapted to the new root) in the rewritten suite.

- [Vitest transpiles without typechecking, so a type error could pass tests but fail `build`] → `build` runs `tsc --noEmit` first, and the README/CI-equivalent verification step runs both `pnpm test` and `pnpm build` from a clean install.

- [Focusable-but-inert occupied cells may confuse keyboard users who expect activation to do something] → Accepted trade-off (Decision 4): the accessible name still announces the mark, and the unchanged turn indicator is the feedback. Revisit only if user testing shows a problem.

- [Highlight-only-by-colour would fail users who cannot perceive the colour difference] → The winner is always also announced by name in the live region; the highlight class additionally differs by more than colour alone (e.g. background plus border/weight change) so the winning cells are distinguishable non-chromatically.

- [New dependencies (React, Vite, Vitest, plugin, types) replace the previously dependency-free install] → This is the requested stack; risk is bounded by pinning through `pnpm-lock.yaml` (regenerated via `pnpm install`) and verifying `pnpm install --frozen-lockfile` from clean in the migration steps. The production server itself gains no dependencies.

## Migration Plan

No data migration: there is no persisted state, account, or stored game to convert. The change replaces front-end sources and adapts the server in place.

1. Install the new toolchain dependencies with pnpm (regenerating `pnpm-lock.yaml`) and add `vite.config.ts` / `tsconfig.json` / updated `package.json` scripts.
2. Replace `src/main.js` and `src/board.js` with `src/main.tsx`, `src/App.tsx`, `src/components/*`, `src/game.ts`, and the evolved `src/style.css`; update root `index.html` to the Vite entry.
3. Adapt `server.js` to serve `dist/` (optional `rootDir` parameter for tests) and rewrite `test/server.test.js` to Vitest with a temp fixture root; replace `test/board.test.js` with `src/game.test.ts`.
4. Update `.gitignore` (`dist/`) and `README.md`.
5. Verify from a clean state: remove `node_modules/` and `dist/`, then `pnpm install --frozen-lockfile`, `pnpm test`, `pnpm build`, `pnpm start` (check `/` and a hashed asset via the running server), and a `pnpm dev` smoke check of a full game (names with defaults, occupied-cell no-op, win highlight, draw, Play again).

Rollback: revert the change's files (front-end sources, `server.js`, tests, `README.md`, `.gitignore`, `package.json`, `pnpm-lock.yaml`, new Vite/TS config) to the previous plain-JavaScript version. `dist/` and `node_modules/` are disposable build artifacts with no user data, so dropping them completes the rollback.
