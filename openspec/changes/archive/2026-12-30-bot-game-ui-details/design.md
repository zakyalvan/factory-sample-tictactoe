# Design

## Context

Reference the proposal for motivation. See `proposal.md` for why the bot screens are added after the playful redesign and the server bot are built.

Current state (code read before this design):

- `src/main.js` has pure exported helpers at the top — `validateDisplayName` (line 5), `errorMessageFor` (line 24, with cases for `not-found`, `full`, `invalid-name`, `occupied`, `out-of-turn`, `not-playing`, `forbidden`, and a default, but **no `invalid-bot` case yet**), `turnLabel`, `resultLabel`, and `isCellEnabled` — followed by the DOM wiring. The `el(tag, text, className)` helper (line 63) builds nodes with `createElement`/`textContent` only, and every lobby/game node is built through it; there is no `innerHTML` anywhere.
- The lobby is built at lines 229–254 as two `form.panel` elements (`Create a game`, `Join a game`) appended to `#lobby`, each with a `.name-input` text input, an `aria-label`, and a `type="submit"` button with the `primary` class. Submit handlers (`handleCreate` line 209, `handleJoin` line 217) validate with `validateDisplayName`, show `errorMessageFor('invalid-name')` when empty, otherwise `postJson(...)` and call `enterGame(json)` on success or `showMessage(errorMessageFor(json && json.error))` on failure. The `?join=CODE` prefill (`readJoinCode`) fills only the join code input (line 257).
- `enterGame(result)` (line 198) stores `{code, mark, token}` in memory only, hides `#lobby`, shows `#game`, opens the `EventSource` stream via `startStream` (`/events?token=...`, line 189), renders `result.state`, and shows the waiting invite view only when that state is `waiting`. Move clicks post to `/api/games/<code>/moves` and render the returned state; incoming stream frames call `render` directly. `render(state)` (line 130) currently always describes two person seats, shows the waiting/invite view (`showWaiting`, line 117) when `status === 'waiting'`, and renders the two-person rematch agreement text plus an `Agree to rematch` button (`.rematch-btn`, disabled once the current player has agreed) for finished games.
- `index.html` already carries every preserved id — `lobby`, `invite`, `game`, `players`, `status`, `board`, `result`, `rematch`, `message` — and needs no change: the third lobby panel is created in `src/main.js` and appended to `#lobby` like the existing two.
- `src/style.css` (playful redesign, built) defines the `.panel` card (line 84), `.name-input`/`.code-input` (line 109), `.primary` (line 133), `.copy` (line 140), `.rematch-btn` (line 147), a shared `input:focus-visible, button:focus-visible, .cell:focus-visible` focus rule (line 154), and `.player` badges (line 216), all through CSS variables. There are no fieldset/radio-choice styles yet.
- The server bot is already built and unchanged by this change: `rooms.js` `snapshot(room)` emits `bot: {difficulty}` for a bot room and `bot: null` for a friend room, with `host`/`guest` still `{name, mark}` and the bot seat named `Bot`; `createBotRoom(name, difficulty, personMark)` validates difficulty/mark exactly (`invalid-bot`) and, when the person is `O`, applies the bot's opening `X` move before returning; a person's accepted move returns a state already containing the bot reply, and one `/rematch` call resets a bot room at once (reopening with the bot when the person is `O`). `server.js` maps `POST /api/games` with `opponent: 'bot'` to `createBotRoom` (201 with the person's `code`/`mark`/`token`/`state`) and `invalid-bot` to 400.
- `test/client.test.js` tests the pure helpers directly and statically asserts the preserved ids, no `innerHTML`, `createElement`/`textContent`, `EventSource`, `/moves`, `/rematch`, clipboard copy, and `.cell` styling. It runs under `node --test` via `pnpm test` with no DOM available, so browser-only rendering is verified statically and manually.

Constraints: plain JavaScript on Node >= 22, no new packages, no `innerHTML`, session token in memory only, and friend create/join/play/rematch behaviour — including `?join=CODE` prefill and the both-agree rematch — unchanged. This change touches only `src/main.js`, a small addition to `src/style.css`, and `test/client.test.js`; `rooms.js`, `server.js`, `src/board.js`, and `index.html` are untouched. It is built after `playful-game-redesign-details` and `bot-as-server-seat-details`, whose card styles, `state.bot` snapshot field, and one-click rematch it consumes.

## Goals / Non-Goals

**Goals:**

- Add a third lobby panel, `Play the bot`, that follows the existing panel/input patterns exactly and starts a bot game through the existing `postJson` → `enterGame` → `EventSource` → `render` path, so session handling, cells, and the live stream behave identically to friend games.
- Present a bot room from `state.bot` alone: a bot player badge naming difficulty and mark, and no invite link, game code, copy buttons, or waiting view.
- Replace the two-person rematch agreement with a single `Play again` button for finished bot games, posting once to the existing `/rematch` endpoint.
- Extend `test/client.test.js` to pin the new behaviour while keeping its existing checks, and verify manually as the proposal lists.

**Non-Goals:**

- No bot logic in the browser: no move choice, no polling or extra request for a bot move, no change to `isCellEnabled`, turn/result rules, or any server code.
- No local/offline bot play, no inviting a friend into a bot room, no scores, persistence, accounts, or new endpoints, packages, or ids in `index.html`.
- No change to the friend panels, `?join=CODE` prefill, `enterGame`, `startStream`, the placeholder render, or the both-agree friend rematch.

## Decisions

### 1. Third `form.panel` in the lobby, built with the existing `el()` helper

Append a third form to `#lobby` alongside `createForm` and `joinForm`, in the same order the person reads them: create, join, then bot. It is a `form` with class `panel` (the playful-redesign card), an `h2` with text `Play the bot`, and, in order:

- a display-name field: a visible `<label>` with text `Your display name`, linked to a text input with class `name-input` (the existing style), `placeholder` `Your display name`, and `autocomplete="nickname"`, mirroring the other panels' name inputs;
- a difficulty group: a `fieldset` with class `choices` and a `legend` reading `Difficulty`, containing one `<label>` per option wrapping a radio input (`type="radio"`, `name="bot-difficulty"`, `value="easy"` / `value="hard"`, easy `checked` by default) followed by its text node (`Easy` / `Hard`);
- a mark group: a `fieldset.choices` with `legend` `Your mark`, containing radios (`name="bot-mark"`, `value="X"` / `value="O"`, X `checked` by default) labelled `X` / `O`;
- one submit button with text `Play the bot` and class `primary`, `type="submit"` like the Create/Join buttons.

Every control thus has a clear visible label (label element, group legend, or option text), the difficulty values are exactly the lowercase `easy`/`hard` and the marks exactly `X`/`O` the server validates, and the mark default is `X` as specified. The difficulty default is `easy` (the proposal leaves it open; easy is the gentler first choice and either default is one click from the other). All nodes go through `el()` plus `document.createTextNode` for option text inside wrapping labels, so the no-`innerHTML` invariant holds and the existing panel/input patterns are followed; option labels append the text node and the radio as siblings rather than assigning `textContent` after appending the input, which would remove it.

*Alternatives considered:* `<select>` dropdowns for difficulty and mark — rejected: the chosen values are less visible, the `X` default is hidden until opened, and native selects would need their own styling/z-index care for no benefit with two options each. Toggle buttons for mark — rejected: they need manual pressed/checked state and keyboard handling that native radios give for free. An `aria-label`-only name field, copying the friend panels literally — rejected for the name field only: the request asks for clear labels for every control, and a visible label costs one extra element; radios keep the friend-panels' compactness via legends and wrapping labels.

### 2. A `handleBot` submit handler reusing validation, `postJson`, and `enterGame` unchanged

The bot form's submit listener mirrors `handleCreate`: `preventDefault()`, read the name input and the two checked radios (the checked `bot-difficulty` / `bot-mark` values at submit time, falling back to `easy` / `X` if none is checked, which cannot happen with the defaults above but keeps the handler total), then:

1. `const name = validateDisplayName(nameInput.value)`; if falsy, `showMessage(errorMessageFor('invalid-name'))` and return — the existing display-name message, no request sent.
2. `const { json } = await postJson('/api/games', { name, opponent: 'bot', difficulty, mark })` with the chosen values.
3. On `json.ok`, call the existing `enterGame(json)` — session (`code`, `mark`, person's token in memory only), `EventSource` stream, and first `render` all work exactly as for friend games; otherwise `showMessage(errorMessageFor(json && json.error))`, which now maps the server's `invalid-bot` to the new friendly message (Decision 3) and `invalid-name` to the existing one.

`enterGame` itself is not modified: a bot creation result's state is `playing`, never `waiting`, so its immediate `showWaiting` branch (line 206) never fires for bot games, and no special first-render handling is added — when the person chose `O` the first snapshot already contains the bot's opening `X` and `turnLabel` names the person, so the board renders enabled for them as-is.

*Alternatives considered:* a separate bot entry function duplicating `enterGame` — rejected: it would fork session/stream handling for no behavioural difference and risk drift from the friend path. Client-side rejection of difficulty/mark before posting — rejected: native radios can only produce the valid values, and the server's `invalid-bot` remains the authority; validating again in the page would duplicate the contract.

### 3. One new `errorMessageFor('invalid-bot')` case

Add a single case to the exported `errorMessageFor` switch, before `default`, returning exactly: `Choose easy or hard and X or O, then try again.` It is shown through the existing `showMessage` (`.error`, `role="alert"`) path whenever bot creation is rejected with `invalid-bot`. Unknown kinds keep the current default message.

*Alternatives considered:* reusing the default `Something went wrong...` message — rejected: the request asks for a friendly, specific message for rejected bot choices, and the default would not say what to fix. A generic `invalid-bot` message mentioning only difficulty — rejected: the server raises `invalid-bot` for a bad mark as well as a bad difficulty, so the message names both choices.

### 4. Bot-room presentation branches in `render` on `state.bot` alone

At the top of `render(state)`, derive `const isBot = Boolean(state.bot && state.bot.difficulty);` — truthy only for a bot snapshot (`bot: {difficulty}`); friend snapshots (`bot: null`) and the initial placeholder (no `bot` field) take the existing path unchanged. The bot seat is never detected by seat name (a person may be named `Bot`); its mark is the opposite of the session mark: `const botMark = session && session.mark === 'X' ? 'O' : session && session.mark === 'O' ? 'X' : null;` (`render` runs in the game view only after `enterGame` has set `session`, so `botMark` is set for every bot snapshot).

Badge rows keep host-then-guest order and the existing `player` badge class. A seat whose mark is `botMark` in a bot room renders as `` `Bot (${state.bot.difficulty}) (${botMark})` `` — e.g. `Bot (easy) (O)` when the person is X, `Bot (easy) (X)` when the person is O. The other seat renders as today, `` `${name} (${mark})` ``. `turnLabel`/`resultLabel`/`playerNameFor` are unchanged: the bot seat's snapshot name is `Bot`, so they read `Bot (O) to move` / `Bot (O) wins!` without difficulty, which is acceptable — only the badge carries difficulty.

Status/invite area: when `isBot`, always clear `inviteBox` (`inviteBox.replaceChildren()`) and never call `showWaiting` and never show the waiting text, whatever `status` is; the status line shows `turnLabel(state)` when playing, as today. The `else` branch (non-bot) keeps the current waiting/invite behaviour exactly, including `enterGame`'s immediate `showWaiting` for a waiting friend snapshot (Decision 2). Cells are untouched: they still use `isCellEnabled(state, myMark, index)`, so they are enabled only on the person's turn into empty cells, and the bot's reply arrives in the move response and on the `EventSource` stream with no extra request and no bot logic in the page.

*Alternatives considered:* detecting the bot by `host.name === 'Bot'` or `guest.name === 'Bot'` — rejected: display names are free text, a person choosing the name `Bot` would be mislabelled, and the server stores the bot mark by seat, not by name. Adding a `botMark` field to the snapshot — rejected: the server snapshot already carries everything the page needs (`state.bot.difficulty` plus the person's own session mark), and `rooms.js` is out of scope for this change.

### 5. Finished bot games: single `Play again` button, no agreement text, no disabled state

In the finished branch of `render`, branch on `isBot` (Decision 4) after appending the unchanged `resultLabel(state)` paragraph (`.result-text`):

- Bot room: append one button built as `el('button', 'Play again', 'rematch-btn')` with `type = 'button'`, never disabled. Its click handler posts exactly once to the existing rematch endpoint, `/api/games/<code>/rematch` with `{token: session.token}` (the same `postJson` call the friend button already makes), then renders `json.state` on success or shows `errorMessageFor(json.error)` on failure. The server resets the room at once and, when the person is O, opens with the bot `X` in the same response, so both marks restart with that one click. Double-clicks before the response returns post again, but the server rejects a rematch before the game is finished and the page is already re-rendering the playing board, so no client-side guard is added.
- Friend room: the existing two-person agreement text and `Agree to rematch` button (`.rematch-btn`, disabled once the current player has agreed) are kept verbatim.

*Alternatives considered:* disabling `Play again` after the first click — rejected: it needs extra state and the window is a single round-trip; the server's finished-only guard already makes a repeat call harmless (Decision: no client lock). Showing a single “You agreed” style confirmation for bot games — rejected: the server resets immediately, so there is no waiting state to describe; agreement text would only confuse.

### 6. Small CSS only: `.choices` fieldsets in `src/style.css`

Add three rules after `.panel h2` (before the generic `input` rule), reusing existing variables and sharing the existing focus rule:

```css
.choices {
  border: 0;
  margin: 0;
  padding: 0;
  min-width: 0;
}

.choices legend {
  font-weight: 700;
  padding: 0;
  margin-bottom: 0.25rem;
}

.choices label {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  margin-right: 1rem;
}
```

The fieldset is left in normal block flow (not flex, so the `legend` stays on its own line above the options) and the option labels are inline-level boxes, so they sit side by side when there is room and wrap onto the next line at narrow widths. The generic `input` rule (line 100) already covers radio padding/border/font for `.choices input` so the radios stay visible at their natural size, and the shared `input:focus-visible` rule (line 154) gives the difficulty/mark radios the same visible keyboard focus. No new variables, no card/button changes: `.panel`, `.name-input`, `.primary`, `.player` and `.rematch-btn` are reused as built by the playful redesign. The fieldset reset (`border: 0`, `min-width: 0`) keeps the panel a plain card that cannot overflow its grid cell (the friend delta's card-at-narrow-width scenario unchanged).

*Alternatives considered:* custom pill/toggle radio styling — rejected: it needs `:has()` or JS-synced classes and risks hiding the focus ring; native radios inside the panel card are clear, keyboard-correct, and need only the small rules above. A separate `.bot-panel` card class — rejected: `form.panel` already gives the card, and a duplicate class would fork future card changes.

### 7. Tests: extend `test/client.test.js` only, keeping every existing check

`pnpm test` (`node --test`) has no DOM, so — as today — pure helpers are tested directly and DOM wiring is asserted statically against `src/main.js` / `src/style.css` text. Extend `test/client.test.js` without removing any existing assertion (ids, no `innerHTML`, `createElement`/`textContent`, `EventSource`/`events?token=`, `/moves`, `/rematch`, clipboard, `.cell`, README):

- `errorMessageFor('invalid-bot')` returns a non-empty message mentioning easy/hard and X or O (assert with the same regex style as the existing mapped-messages test; the exact wording is Decision 3's).
- Static assertions on the JS text: `Play the bot` panel heading and start-button text; `opponent: 'bot'`; `bot-difficulty` and `bot-mark` radio names; `state.bot` and `state.bot.difficulty` usage; `Bot (` badge construction; `Play again` text; `/rematch` already asserted.
- Static assertion on the CSS text: a `.choices` rule exists (so the new controls are styled).

Browser-only behaviour (panel beside the friend panels, defaults, bot opening as O, reply after each move for both difficulties, one-click restart for both marks, friend create/join unchanged) is verified manually as the proposal lists; no new test file, DOM library, or package is added.

*Alternatives considered:* a DOM test harness (jsdom) — rejected: the project bans packages and the existing suite deliberately stays DOM-free; the panel is small and the manual checks cover the rendered behaviour. Exporting a pure `botBadgeLabel(state, myMark)` helper for direct unit tests — rejected as unnecessary: the badge string is one template in `render`, and the static assertions pin its shape without widening the module's exported surface for a single line.

## Risks / Trade-offs

- [Bot badge mislabels a person who chose the name `Bot`] → Mitigation: bot detection is `state.bot` plus the session mark only (Decision 4), never the seat name; the person's own badge still shows their typed name, and `rooms.js` already stores `botMark` by seat for the same reason.
- [`render` bot branch hides the invite UI for a friend room] → Mitigation: the branch keys on `state.bot.difficulty` truthiness; friend snapshots carry `bot: null` and the placeholder carries no `bot`, so both take the existing waiting/invite path, and the friend manual checks (create by link or code, `?join=CODE` prefill) are in the proposal's verification list.
- [Radio defaults desync from what is posted] → Mitigation: `handleBot` reads the checked radio values at submit time (Decision 2), never cached intent, so the posted `{difficulty, mark}` always matches the visible choice; X-easy defaults are the checked inputs themselves.
- [`state.bot` present but `session` null at first render] → Mitigation: `render` is only called with a bot snapshot from `enterGame` (session already set) or from stream/move responses inside a session, so `botMark` is always derivable; the badge falls back to the seat's own `host`/`guest` `{name, mark}` rather than throwing if it somehow is not.
- [Double-clicking `Play again` posts twice] → Mitigation: accepted (Decision 5): the server accepts a bot rematch only from `finished`, the first response renders the playing board and replaces the button, and a stray repeat is rejected `not-playing` and shown as a message, leaving the new game intact.
- [Layout overflow from a third panel plus two fieldsets] → Mitigation: `#lobby` is a one-column grid and the option labels are inline-level boxes that wrap (Decision 6), so panels stack full-width at narrow sizes exactly as the two friend panels do today; verified in the manual narrow-width check.
- [Styling or test drift from the playful redesign] → Mitigation: reuse `.panel`/`.primary`/`.player`/`.rematch-btn` wholesale and add only `.choices`; extend the existing static test rather than forking it, keeping its id/`innerHTML`/stream assertions as the regression gate.

## Migration Plan

No data migration and no server change: rooms live in memory only, the bot room/API/snapshot from `bot-as-server-seat-details` are already built, and `index.html` ids are unchanged. Deploy by replacing `src/main.js` and `src/style.css` (plus `test/client.test.js`) and restarting the Node process with `pnpm start`; in-flight games are dropped on restart as today.

Build order is fixed by the proposal: after `playful-game-redesign-details` (card/`primary`/badge styles and the panel pattern) and `bot-as-server-seat-details` (`state.bot`, `createBotRoom`, `/api/games` bot branch, one-click rematch), then land the three touched files together, run `pnpm test`, and do the manual verification (X easy/hard reply after each move, O bot opening, one-click restart for both marks, friend create/join by link or code). Rollback is reverting those files and restarting; persons mid-game lose their in-memory room and return to the lobby, which matches today's restart behaviour. There is no feature flag or persisted state to roll back.

## Open Questions

None. The difficulty default (`easy`, Decision 1) is the only choice the proposal leaves open, and it is one click from `hard` with no behavioural consequence; panel layout, label wording beyond the required controls, and the exact `invalid-bot` sentence are pinned in Decisions 1–3 so the build needs no further answers. Everything else — panel pattern, post shape, `enterGame` reuse, `state.bot` presentation, `Play again`, ids, tests, and manual checks — is fixed by the proposal and the spec deltas.
