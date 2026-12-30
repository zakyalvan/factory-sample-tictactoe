# Design

## Context

This change extends the browser-only same-device game provided by `add-same-device-game` (see proposal.md for motivation). That prerequisite is not present in this repository copy: `src/main.js` currently wires only the lobby, the online friend game (`session = {code, mark, token}`, SSE via `startStream`, moves and rematch through `postJson`), and a hidden placeholder render. Nothing server-side is touched: `server.js`, `rooms.js`, the API (`/api/games`, `/join`, `/moves`, `/rematch`, `/events`) and SSE sync stay as they are, so the bot and online flows in `spec/openspec/specs/bot-games/spec.md` and `spec/openspec/specs/friend-invite-games/spec.md` are unaffected.

Constraints carried over from the existing client:

- Plain JavaScript without packages, Node >=22; tests run with `pnpm test` (`node --test`, no DOM available), so any pure game logic must stay exported from `src/main.js` and testable without a browser, as `validateDisplayName`, `turnLabel`, `resultLabel` and `isCellEnabled` already are.
- DOM rendering is text-only via the existing `el(tag, text, className)` helper (`createElement` + `textContent`); no `innerHTML` anywhere.
- `#game` in `index.html` has fixed ids (`players`, `status`, `board`, `result`, `rematch`) that existing tests assert on; all must survive.
- Styling uses CSS variables in `src/style.css` (`:root` light values, dark values under `@media (prefers-color-scheme: dark)`), with `button:focus-visible` already covered by the `--focus-ring` rule.

## Goals / Non-Goals

**Goals:**

- Add same-device Play again and a scoreboard entirely inside the browser client (`index.html`, `src/main.js`, `src/style.css`), reusing the same-device series state (effective names, board, turn, result) established by `add-same-device-game`.
- Count each finished same-device game exactly once, independently of how many times the finished view is re-rendered or Play again is clicked.
- Keep the scoreboard in a single page-memory series object with explicit reset triggers, so no persistence mechanism is needed or introduced.
- Keep new pure logic exported from `src/main.js` so the required behaviours can be proven under `pnpm test` without a browser, following the existing helper pattern.

**Non-Goals:**

- No scoreboard for online or bot games, and no change to the online both-agree rematch, the bot one-click rematch, the API, SSE sync, `server.js` or `rooms.js`.
- No persistence across reloads (no localStorage, cookie, server state or account), no match-winning threshold or best-of rule, and no alternating of the first player: the first person stays X and moves first in every round.

## Decisions

### Decision 1: One page-memory series object owns the tallies

**Choice:** Keep a single same-device series object in `src/main.js` alongside the existing `session` variable, holding the pair of effective names, the three counts (first-person wins, second-person wins, draws) and the current game's counted result, e.g. `{firstName, secondName, firstWins: 0, secondWins: 0, draws: 0, countedResult: null}`. It is created when a same-device series starts, mutated only by the finish-transition (Decision 2), preserved untouched by Play again, and reset by the triggers in Decision 4. A page reload re-runs the module, so a fresh series object starts at zero with no extra code.

**Rationale:** This mirrors the existing in-memory `session` pattern and gives exactly one place where counts live, which is what makes exactly-once counting and the three reset cases easy to reason about and to test.

**Alternatives considered:**

- Store tallies on the rendered DOM (read counts back from text). Rejected: rendering would become state, and any re-render that rebuilds nodes risks losing or double-applying counts.
- Persist in localStorage or a cookie. Rejected: the request requires an in-page-memory scoreboard that resets on reload, and persistence would also leave stale scores for a changed pair.

### Decision 2: Count on the playing-to-finished transition, never during render

**Choice:** The same-device move handler is the only place that advances the series. When a move is applied locally and the resulting game state transitions from `playing` to `finished`, the handler records the result (`X`, `O` or draw) in a `countedResult` field on the series object exactly once, and increments the matching tally in the same step. Rendering (the same-device equivalent of `render(state)`) only displays the current board, result, scoreboard and Play again button; it never increments anything. Because a finished game cannot receive further moves, the transition can fire only once per game, and clicking Play again clears `countedResult` together with the board, arming the next game's single count. Re-rendering a finished game therefore cannot recount it, and the Play again click handler itself contains no counting code.

**Rationale:** Counting at render time is the natural failure mode: the online `render(state)` is called on every SSE snapshot, so any counting inside a render path would recount on each refresh. Tying the increment to the state transition that produces the finish guarantees exactly-once by construction, and keeps the pure result-to-tally mapping unit-testable (Decision 6).

**Alternatives considered:**

- Increment inside the same-device render based on `state.result`. Rejected: re-renders of the finished view (and the pattern of `render` being called repeatedly from the stream) would recount the same game, violating the exactly-once requirement.
- Increment when Play again is clicked, reading the finished result then. Rejected: a finished game whose Play again is never clicked would never be counted, and a double click would need separate guarding; the scoreboard must already show the finished game's result before Play again is pressed.

### Decision 3: Play again is a purely local board reset in the same-device view

**Choice:** After a finished same-device game, the same-device view renders exactly one Play again button (a real `<button>` created via `el`, labelled "Play again") in `#game`, alongside the result and scoreboard. Its click handler only: replaces the board with `createBoard()` from `src/board.js`, sets the turn back to the first person as X, clears the result and `countedResult`, hides the button, and re-renders. Effective names, marks and the series tallies are not touched. No `fetch`, no `postJson`, no token and no reference to the online `#rematch` flow (`Agree to rematch`, `session`, `startStream`) are involved.

**Rationale:** Both people share one screen, so no agreement step exists to mirror; the bot's one-click rematch shows a single action is the established pattern when one person drives the restart. Reusing `createBoard()` keeps the fresh-board shape identical to a series start. Rendering the button only in the finished same-device state satisfies "exactly one" and "none while in progress" without extra bookkeeping.

**Alternatives considered:**

- Reuse the existing `#rematch` area and the online Agree-to-rematch button. Rejected: that flow requires both players to agree via the server with a seat token, which the request explicitly forbids for same-device Play again, and it would entangle the unchanged online behaviour.
- Persist the finished board and reset lazily on the next move. Rejected: the requirement is that clicking Play again itself starts the fresh empty board with X to move.

### Decision 4: Series identity is the pair of effective names; three reset triggers

**Choice:** The series object stores the pair of effective names it belongs to. Starting a same-device series compares the new pair with the stored pair: if they differ, counts reset to zero and the stored pair is replaced; if identical, counts are preserved. Two further triggers zero the counts (and clear the stored pair): leaving same-device play for the lobby or for another mode (the view-switch points of the prerequisite change, which hide `#game` when same-device play ends), and module (re)initialisation on page load, which creates the series object at zero. No other code writes zeros, so Play again rounds with the same pair never reset.

**Rationale:** The effective-name pair is the only series identity the request defines, so comparing it directly implements "preserve across rounds with the same pair, reset on different names" with no extra notion of a series id. Clearing on mode-exit matches the existing pattern where entering a game swaps lobby/game visibility and resets view state.

**Alternatives considered:**

- Key the scoreboard by a generated series id stored with the counts. Rejected: an id adds state without adding behaviour; the name-pair comparison is the specified rule and stays testable as a pure function.
- Reset only when the finished board is left, not on any mode exit. Rejected: leaving mid-game for the lobby or another mode must also reset, per the request.

### Decision 5: Scoreboard container inside `#game`, rendered as text, styled with palette variables

**Choice:** Add one new container inside `#game` in `index.html`: `<div id="scoreboard"></div>`, placed with the other game-view areas (for example after `#players`). It is hidden whenever the same-device view is not shown; the same-device render fills it via the existing `el` helper and `textContent` with one entry per person using their effective name and win count, plus the draw count, while the online and bot renders leave it empty and hidden, so no scoreboard appears there. In `src/style.css`, add styles for the container, its entries and the Play again button using only existing variables (`--surface`, `--text`, `--tile`, `--border`, `--muted`, and a button treatment consistent with `.primary`/`.rematch-btn`), so light and dark schemes stay readable through the existing variable pairs. The Play again button is a native `button`, so the existing `button:focus-visible` rule with `--focus-ring` gives it the visible keyboard focus with no new focus code.

**Rationale:** The request allows a scoreboard container inside `#game` "if needed" while preserving all existing ids; one dedicated container keeps the same-device view self-contained and lets existing id assertions keep passing. Text-only rendering matches the established no-`innerHTML` rule and keeps hostile display names inert. Reusing palette variables avoids new colours that could break the light/dark readability tests in `test/palette.test.js`.

**Alternatives considered:**

- Render the scoreboard into the existing `#players` or `#status` areas. Rejected: those areas are shared with the online view, so same-device tallies would leak into online/bot screens or need mode-conditional text there.
- Build the scoreboard markup statically in `index.html` with fixed labels. Rejected: names and counts change per series and per game, so the entries must be created from the series object at render time; static markup could only hold placeholders and would fight the text-only rendering rule.

### Decision 6: Pure, exported helpers in `src/main.js` carry the testable logic

**Choice:** Follow the existing pattern of exported pure helpers (`validateDisplayName`, `turnLabel`, `resultLabel`, `isCellEnabled`) by adding small pure functions for: creating a fresh series for a name pair, applying a finished result to a series (returns the updated tallies and marks the game counted), deciding whether a new series keeps or resets tallies for a given name pair, and the zero/reset series. New tests import these under `pnpm test` and prove: X win, O win and draw each increment only their tally; applying a result twice (or rendering after finishing, or the Play again reset path) does not recount; Play again's board reset returns an empty board with X to move while tallies and names are unchanged; a changed name pair and a mode-exit reset produce zero tallies; a freshly created series starts at zero. Static tests in the style of `test/client.test.js` additionally assert the scoreboard container exists inside `#game` with all existing ids preserved, that `src/main.js` still has no `innerHTML`, still uses `createElement`/`textContent`, makes no server call from the Play again path, and that `src/style.css` styles the scoreboard and Play again button with variables and `:focus-visible` coverage.

**Rationale:** There is no DOM in `node --test`, and the existing test files already mix pure-helper tests with static source assertions. Putting counting and reset decisions in pure functions makes every required behaviour provable without a browser and keeps the DOM wiring a thin shell.

**Alternatives considered:**

- Test only through a headless browser or a DOM shim. Rejected: the project has no packages and the `pnpm test` command must stay as-is; the static-plus-pure pattern already covers the client in `test/client.test.js`.
- Keep counting/reset logic inline in DOM handlers and test by string matching. Rejected: static assertions cannot prove exactly-once counting or accumulation across rounds; those need executable logic.

## Risks / Trade-offs

- [Risk] The prerequisite `add-same-device-game` series state (effective names, board, turn, result) is not in this repository copy, and `same-device-games` has no main spec yet. → Mitigation: the spec delta for this change creates `same-device-games` with its `## Purpose` and defines the contract the extension needs (a series object with the effective-name pair, a finished result of `X`/`O`/draw, a local move handler owning the playing-to-finished transition, and a same-device render separate from the online `render(state)`); implementation applies Decisions 1–6 against whatever names the prerequisite lands, without touching the server flow.
- [Risk] Counting in the move handler couples the tally to that handler being the only path that can finish a game. → Mitigation: the same-device game is single-screen with no stream, so all moves pass through the one local handler; the `countedResult` guard makes a second application a no-op even if the handler were reached again for the same finished board.
- [Risk] Names that are equal after trimming but differ in raw input could be treated as changed or unchanged inconsistently. → Mitigation: effective names are the trimmed values produced by the existing `validateDisplayName` pattern, and the pair comparison uses those effective names only, consistently at series start and at render.
- [Risk] A new scoreboard container or button style could break existing palette, card or header tests that assert on ids, variables and focus rules. → Mitigation: add the container without renaming or removing any existing id, style only with existing variables, make Play again a native button so the current `:focus-visible` rule covers it, and keep online/bot renders from populating the container.
- [Trade-off] Keeping tallies only in page memory means a reload or accidental navigation loses the series score. → Accepted: that loss is the specified behaviour (reset on reload, no persistence), and it keeps the feature free of storage, account and server-state concerns.
