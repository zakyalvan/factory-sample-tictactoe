# Spec Delta

## ADDED Requirements

### Requirement: Titled header with preserved page structure
The app SHALL show a titled header area around the `<h1>Tic-tac-toe</h1>` heading with a short tagline, while keeping every existing id (`lobby`, `invite`, `game`, `players`, `status`, `board`, `result`, `rematch`, `message`) and aria label, and keeping the game section hidden until a game starts.

#### Scenario: Initial load shows header and lobby and hides the game
- **WHEN** a person first opens the app
- **THEN** the Tic-tac-toe heading appears in a titled header area with a short tagline, the lobby is shown and the game section is hidden

#### Scenario: Game section appears when a game starts
- **WHEN** a person creates a game or joins a game by link or code
- **THEN** the game section is shown with its players, status, board, result and rematch areas present

### Requirement: Cards for panels, invite and game areas
Each `.panel`, the invite area and the game area SHALL read as a card with padding, rounded corners and a clear border or shadow, grouping related controls and game information together.

#### Scenario: Lobby panels read as cards
- **WHEN** the lobby is shown before a game starts
- **THEN** the create and join panels each appear as a rounded card with padding and a clear border or shadow

#### Scenario: Invite and game areas read as cards while waiting
- **WHEN** a host has created a game and is waiting for a guest
- **THEN** the invite area and the game area each appear as a rounded card with the invite link and code grouped in the invite area

#### Scenario: Cards remain usable at desktop and narrow widths
- **WHEN** the app is viewed at a desktop width and at a narrow width
- **THEN** the panels and game area still fit the width and their cards, controls and board remain visible without overlap

### Requirement: Bright palette readable in light and dark schemes
The app SHALL use a bright game palette defined through CSS variables that stays readable in both light and dark colour schemes, with no external fonts, images or packages.

#### Scenario: Light scheme stays readable
- **WHEN** the app is viewed in the light colour scheme
- **THEN** headings, cards, inputs, buttons and board marks remain clearly readable against their backgrounds

#### Scenario: Dark scheme stays readable
- **WHEN** the app is viewed in the dark colour scheme
- **THEN** headings, cards, inputs, buttons and board marks remain clearly readable against their backgrounds

#### Scenario: No external assets are loaded
- **WHEN** the app loads
- **THEN** no external font, image or package is loaded to render the game

### Requirement: One strong primary button style and distinct secondary styles
The main button in each panel SHALL use one strong filled `primary` style, while `copy` and `rematch-btn` SHALL use distinct secondary styles that are visually different from `primary` and from each other.

#### Scenario: Create and Join use the primary style
- **WHEN** the lobby is shown
- **THEN** the Create game and Join game buttons use the same strong filled primary style

#### Scenario: Copy uses a distinct secondary style
- **WHEN** the host is shown the invite link and code while waiting for a guest
- **THEN** the Copy link and Copy code buttons appear in a secondary style distinct from the primary style

#### Scenario: Rematch uses its own distinct secondary style
- **WHEN** a game has finished
- **THEN** the Agree to rematch button appears in a secondary style distinct from both the primary and copy styles

### Requirement: Styled inputs, badges, invite and status elements
Inputs (`name-input` and `code-input`), `player` badges, `invite-link`, `invite-code`, `status`, `result-text` and `error` elements SHALL be styled so each is easy to recognise and distinguish from surrounding text.

#### Scenario: Name and code inputs are clear in the lobby
- **WHEN** the lobby is shown
- **THEN** the display-name and game-code inputs appear as clearly outlined fields ready for typing

#### Scenario: Players, status, invite link and code stand out during play
- **WHEN** a game is in play or waiting for a guest
- **THEN** both players appear as player badges with their names and marks, the status shows whose turn it is or that play is waiting, and any invite link and code appear as distinct invite elements

#### Scenario: Result text is emphasised when the game finishes
- **WHEN** a game has finished
- **THEN** the result is shown in an emphasised result-text style

#### Scenario: Error messages are clear
- **WHEN** creating or joining a game fails, for example with a missing display name, an unknown code or a full game
- **THEN** a clear message in the error style is shown and the person is not added to a game by that attempt

### Requirement: Visible keyboard focus
Interactive elements SHALL show a visible focus style when reached by keyboard, including inputs and buttons in the lobby, invite, game and rematch views.

#### Scenario: Keyboard focus in the lobby
- **WHEN** a person reaches a name or code input or a Create game or Join game button by keyboard
- **THEN** the focused element shows a clearly visible focus style

#### Scenario: Keyboard focus in invite, game and rematch views
- **WHEN** a person reaches a Copy button, a board cell or the rematch button by keyboard
- **THEN** the focused element shows a clearly visible focus style

### Requirement: Solid board tiles with different X and O colours
Board cells SHALL be solid tiles with rounded corners and large bold marks, keeping the responsive board size; a cell with X SHALL add the new `cell-x` class alongside `cell`, a cell with O SHALL add the new `cell-o` class alongside `cell`, and `cell-x` and `cell-o` SHALL use different colours.

#### Scenario: Empty and filled cells are solid tiles
- **WHEN** the board is shown during play
- **THEN** each cell is a solid rounded tile and any X or O mark appears large and bold inside its tile

#### Scenario: X and O use different colours
- **WHEN** the board contains both an X mark and an O mark
- **THEN** the X mark uses the cell-x colour and the O mark uses the cell-o colour, so the marks differ by colour as well as by letter

#### Scenario: Filled disabled cells stay legible at a narrow width
- **WHEN** the board is shown at a narrow width with a filled cell that is disabled
- **THEN** that cell's X or O mark remains large and legible on its solid tile

### Requirement: Presentation-only change leaves gameplay unchanged
This presentation change SHALL NOT change game rules, turn or result logic, server behaviour or the API (`/api/games`, `/join`, `/moves`, `/rematch`, `/events`), and SHALL add no bot play, accounts, persistence, scores, timers or new dependencies.

#### Scenario: Friend create, join, play and rematch flow is unchanged
- **WHEN** a host creates a game, a guest joins by link or code, moves are played to a result, and both players agree to a rematch
- **THEN** the game follows the same rules, turn order, result and rematch behaviour as before, with only the presentation changed

#### Scenario: No bot or account options are added
- **WHEN** the lobby is shown
- **THEN** only the friend create and join options are offered, with no bot play, sign-in, account, score or timer shown

### Requirement: Text-only rendering and in-memory session stay unchanged
Names, marks, invite details and messages SHALL continue to be rendered as text only via `createElement`/`textContent` with no `innerHTML`, live board updates SHALL continue to arrive without a refresh, and any session token SHALL be kept in memory only.

#### Scenario: Live moves update the board without a refresh
- **WHEN** a player makes an accepted move
- **THEN** the other player's screen shows the same board and turn without either player refreshing

#### Scenario: Text is rendered as text
- **WHEN** player names, marks, invite details or messages are shown
- **THEN** they appear as plain text content and are not inserted as HTML

#### Scenario: Session token is kept in memory only
- **WHEN** a person is in a game session
- **THEN** the session token is held only in memory and is not written to persistent storage
