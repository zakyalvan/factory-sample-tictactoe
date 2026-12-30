# Design

## Context

See proposal.md for motivation. Current state that shapes the approach:

- `index.html` is minimal: a bare `<h1>Tic-tac-toe</h1>` outside `<main>`, then `#lobby`, `#invite`, `#game[hidden]` (holding `#players`, `#status`, `#board`, `#result`, `#rematch`) and `#message`, with aria labels on the sections. Card grouping does not exist yet and will mostly come from CSS.
- `src/style.css` is plain: `color-scheme: light dark` and a system font on `:root`, a `[hidden] { display: none !important; }` guard, a bare `.panel` grid, basic `input`/`button` rules, `button:disabled { opacity: 0.55 }`, a responsive `#board` (`width: min(90vw, 20rem)`, three columns), transparent `.cell` tiles (`background: transparent`, `border: 2px solid currentColor`, `font-size: 3rem`), `.error` in one hard-coded red and bold `.result-text`. Most hooks already exist but are unstyled: `src/main.js` already assigns `panel`, `name-input`, `code-input`, `primary`, `copy`, `rematch-btn`, `player`, `invite-link`, `invite-code`, `result-text` and `error`, none of which (except `.error`/`.result-text`) have CSS rules yet.
- `src/main.js` renders everything through an `el()` helper using `createElement`/`textContent` (no `innerHTML`), keeps the session token in a memory-only `session` variable, composes cells enabled only on the player's turn into empty cells (`isCellEnabled`), posts to `/api/games`, `/join`, `/moves` and `/rematch`, and streams live state over `EventSource` (`/events?token=…`). The one cell-rendering site creates each cell as `el('button', mark ?? '', 'cell')` — that is the only place the X/O colour change touches.
- `server.js` serves `/` → `index.html` and allow-listed `/src/*.js|css`; `rooms.js`, `server.js` and `src/board.js` need no change for a presentation-only restyle, and no new file may be introduced outside that allow-list. `package.json` has no dependencies, `type: module`, Node >=22, and `pnpm test` runs `node --test`.
- `test/client.test.js` statically checks that every existing id is present in `index.html`, that `src/main.js` uses `createElement`/`textContent` with no `innerHTML` and still references `EventSource`, `/moves` and `/rematch`, and that `src/style.css` contains `.cell`. Any redesign must keep those strings intact.

Constraints from the request: keep the `<h1>Tic-tac-toe</h1>` text, every existing id and aria label, and the game section hidden until a game starts; plain JavaScript with no external fonts, images or packages; no change to game rules, turn/result/rematch logic, server behaviour, the API, text-only rendering, the `EventSource` stream, or in-memory tokens.

## Goals / Non-Goals

**Goals:**

- Deliver the whole playful look through the three existing files (`index.html`, `src/style.css`, `src/main.js`), with CSS doing almost all of the work and exactly one behaviour-neutral class addition in JavaScript.
- Make Create, Join, Copy and Rematch visually distinct, X and O differently coloured, and empty vs filled cells obvious, in both light and dark schemes and at desktop and narrow widths.
- Keep every existing behaviour and static test intact: same ids, aria labels, hidden-until-started game section, `createElement`/`textContent` rendering, live `EventSource` updates and memory-only tokens.

**Non-Goals:**

- No bot play or bot screens (a later change), accounts, persistence, scores, timers, or new dependencies, fonts or images.
- No change to move, turn, result or rematch logic, to `rooms.js`, `server.js` or `src/board.js`, or to the `/api/games`, `/join`, `/moves`, `/rematch` or `/events` calls.
- No new files: the server allow-list serves only `index.html` and `/src/*.js|css`, so the design stays inside those paths.

## Decisions

### 1. One CSS-variable palette, switched by colour scheme

Define the palette once as CSS variables on `:root` (page background, card surface, text, muted text, border, primary fill and its text, copy style, rematch style, tile background, X colour, O colour, error, and focus ring), keep `color-scheme: light dark`, and override the same variables inside `@media (prefers-color-scheme: dark)`. Element rules reference variables only, so light and dark stay readable by construction and X/O colours differ in both schemes. The current system font stack stays. Alternatives considered: hard-coded colours per element — rejected because the two schemes would drift and readability could not be checked in one place; a CSS framework or web font — rejected as a new dependency/external asset, which the request forbids.

### 2. Cards come from CSS on existing containers; only the header is new markup

Style `.panel`, `#invite` and `#game` as cards (padding, rounded corners, clear border and/or shadow, background from the surface variable) without adding wrapper elements in JavaScript, since `main.js` already builds the `.panel` forms and queries the section ids directly. Keep the existing `[hidden] { display: none !important; }` rule so giving `#game` a card display cannot accidentally show it before a game starts. In `index.html` the only structural change is wrapping the unchanged `<h1>Tic-tac-toe</h1>` in a titled header area (a `header` element) with one short static tagline paragraph; all ids, aria labels and the initially `hidden` game section are preserved. Alternative considered: restructuring the HTML into card wrappers — rejected because the JS-rendered panels and invite rows would fight the static structure for no gain.

### 3. Buttons: `primary` filled, `copy` and `rematch-btn` distinct secondaries

Give `.primary` (already on both Create game and Join game in `main.js`) one strong filled style reused in both panels, and give `.copy` and `.rematch-btn` (already assigned in `main.js`) secondary styles visually different from `primary` and from each other (different fill/outline treatment), so the four actions are tellable apart at a glance. Crucially, scope the dimming: the existing global `button:disabled { opacity: 0.55 }` must not wash out filled board cells, so `.cell:disabled` explicitly restores full opacity and mark colour while keeping the disabled cursor. Alternative considered: making Rematch also `primary` — rejected, since "hard to tell apart" is the problem being fixed.

### 4. Board tiles stay responsive; X/O colour is one class addition in `render()`

Keep `#board` as the three-column responsive grid, but size it against its card's content box (`width: min(100%, 20rem)`) rather than the viewport, so a padded `#game` card cannot push the board past a narrow screen. Restyle `.cell` as a solid tile: surface-variable background, clear border, rounded corners, kept `aspect-ratio: 1`, and large bold marks (`font-weight: 700` or stronger at the existing large size). In `src/main.js`, at the single cell-rendering site in `render()`, keep the `cell` class and append `cell-x` when the mark is `X` or `cell-o` when it is `O` (empty cells get neither); colour `.cell-x` and `.cell-o` from the `--x`/`--o` variables in CSS. Nothing else in `main.js` changes: the mark stays `textContent`, `aria-label`, `disabled` via `isCellEnabled`, the click handler, the token and the stream are untouched. Alternatives considered: a `data-mark` attribute or a nested span for the mark — rejected because the spec delta names `cell-x`/`cell-o` alongside `cell`, and a span would change the text-only rendering shape; inline styles — rejected as untestable against the stylesheet checks and impossible to theme per colour scheme.

### 5. Existing classes get the remaining styling; focus is `:focus-visible`

Style the already-assigned classes with no JavaScript renames: `name-input`/`code-input` as clearly outlined fields, `player` as badges, `invite-link`/`invite-code` as distinct invite elements (keeping the long link wrappable), `#status` (and its JS-created paragraph) as the turn/waiting line, `result-text` emphasised, and `error` from the error variable. Add one visible `:focus-visible` rule (outline from the focus variable) covering inputs, all buttons and board cells, and never remove an outline without replacing it. Alternative considered: relying on browser-default focus — rejected because custom borders/fills can make the default indicator easy to miss on tiles and filled buttons.

### 6. No new assets, files or server surface

Everything ships in the three existing files the server already serves, with the system font stack and no `@import`, external `url(...)`, images or packages, so `server.js`'s allow-list and 404 behaviour are unchanged and `pnpm test` needs no new tooling.

## Risks / Trade-offs

- [Bright palette fails readability in one colour scheme] → All colours flow from the `:root` variables with a dark-scheme override; verify headings, cards, inputs, buttons and marks in both schemes, and keep X/O distinct by letter as well as colour so colour alone never carries meaning.
- [Global disabled dimming washes out filled X/O marks] → `.cell:disabled` restores full opacity/colour; check a filled disabled cell at a narrow width stays legible.
- [Padded game card plus viewport-sized board overflows narrow screens] → Board width is relative to the card content box (`min(100%, 20rem)`); check panels, invite area and board at desktop and narrow widths with no overlap.
- [Card display on `#game` overrides its `hidden` attribute] → The existing `[hidden] { display: none !important; }` rule is kept; initial load must still show lobby only.
- [Restyle breaks static client tests] → Preserve every id, the exact `<h1>Tic-tac-toe</h1>` text, `.cell` in CSS, `createElement`/`textContent`, `EventSource` and the `/moves`/`/rematch` references; run `pnpm test`, especially `test/client.test.js`.
- [Long invite link overflows its card] → Keep wrapping (`word-break`) on the invite link/code elements and check the waiting view.

## Migration Plan

No data or API migration: rooms live only in server memory and this change touches only static presentation files. Deploy by serving the updated `index.html`, `src/style.css` and `src/main.js` from the same `pnpm start` server as before. Verify with `pnpm test` (especially `test/client.test.js`) and by viewing create, join by link or code, waiting, playing, finished and rematch states at desktop and narrow widths, in light and dark schemes, tabbing through inputs, buttons and cells to confirm visible focus. Rollback is reverting those three files; live games are unaffected because no server behaviour, API or game state changed.
