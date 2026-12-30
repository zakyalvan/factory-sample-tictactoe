# Spec Delta

## MODIFIED Requirements

### Requirement: Host receives a shareable invite link and short code
After creating a friend game, the system SHALL show the host a shareable link for that game and a short code for it, both available to copy or share from the app. The link SHALL use the origin the host used to reach the server.

#### Scenario: Invite details are shown to the host
- **WHEN** a friend game has been created
- **THEN** the host is shown the game's invite link and its short code in the app

#### Scenario: Invite link uses a reachable origin
- **WHEN** the host opened the app through an origin other than a hard-coded localhost address
- **THEN** the invite link uses that same origin, so whoever can reach the server can open it

#### Scenario: Separate games have separate invites
- **WHEN** two games have been created
- **THEN** each game's link and short code identifies its own game, not the other game

### Requirement: Guest joins by link or short code
The system SHALL let a second person join a friend game that has only a host by opening its invite link or entering its short code and entering a display name. In a friend game the guest SHALL be O and no account SHALL be required.

#### Scenario: Guest joins by invite link
- **WHEN** a person opens a game's invite link and enters a display name
- **THEN** that person joins the game as guest O and no account is required

#### Scenario: Guest joins by short code
- **WHEN** a person enters a game's short code and their display name in the app
- **THEN** that person joins the game as guest O and no account is required

#### Scenario: Invite link prefills the join code
- **WHEN** a person opens an invite link carrying `?join=CODE`
- **THEN** the join form's game code input is prefilled with that code, and the person can enter a display name to join as guest O

#### Scenario: Joining without a display name is refused
- **WHEN** a person tries to join a game without entering a display name
- **THEN** that person does not join the game and is asked for a display name

#### Scenario: Play starts with the host to move
- **WHEN** the guest has joined a game with a host
- **THEN** the game is in play with the host X to move first

### Requirement: Titled header with preserved page structure
The app SHALL show a titled header area around the `<h1>Tic-tac-toe</h1>` heading with a short tagline, while keeping every existing id (`lobby`, `invite`, `game`, `players`, `status`, `board`, `result`, `rematch`, `message`) and aria label, and keeping the game section hidden until a game starts.

#### Scenario: Initial load shows header and lobby and hides the game
- **WHEN** a person first opens the app
- **THEN** the Tic-tac-toe heading appears in a titled header area with a short tagline, the lobby is shown and the game section is hidden

#### Scenario: Game section appears when a game starts
- **WHEN** a person creates a friend game, joins a friend game by link or code, or starts a bot game from the `Play the bot` panel
- **THEN** the game section is shown with its players, status, board, result and rematch areas present

### Requirement: Cards for panels, invite and game areas
Each `.panel`, the invite area and the game area SHALL read as a card with padding, rounded corners and a clear border or shadow, grouping related controls and game information together.

#### Scenario: Lobby panels read as cards
- **WHEN** the lobby is shown before a game starts
- **THEN** the create, join and `Play the bot` panels each appear as a rounded card with padding and a clear border or shadow

#### Scenario: Invite and game areas read as cards while waiting
- **WHEN** a host has created a friend game and is waiting for a guest
- **THEN** the invite area and the game area each appear as a rounded card with the invite link and code grouped in the invite area

#### Scenario: Cards remain usable at desktop and narrow widths
- **WHEN** the app is viewed at a desktop width and at a narrow width
- **THEN** the panels and game area still fit the width and their cards, controls and board remain visible without overlap

### Requirement: One strong primary button style and distinct secondary styles
The main button in each panel SHALL use one strong filled `primary` style, while `copy` and `rematch-btn` SHALL use distinct secondary styles that are visually different from `primary` and from each other.

#### Scenario: Create and Join use the primary style
- **WHEN** the lobby is shown
- **THEN** the Create game and Join game buttons use the same strong filled primary style

#### Scenario: Create, Join and bot start use the primary style
- **WHEN** the lobby is shown
- **THEN** the Create game, Join game and `Play the bot` start buttons use the same strong filled primary style

#### Scenario: Copy uses a distinct secondary style
- **WHEN** the host is shown the invite link and code while waiting for a guest
- **THEN** the Copy link and Copy code buttons appear in a secondary style distinct from the primary style

#### Scenario: Rematch uses its own distinct secondary style
- **WHEN** a friend game has finished
- **THEN** the Agree to rematch button appears in a secondary style distinct from both the primary and copy styles

#### Scenario: Play again uses the rematch style in a bot game
- **WHEN** a bot game has finished
- **THEN** the single `Play again` button appears in the `rematch-btn` secondary style distinct from the primary style

### Requirement: Styled inputs, badges, invite and status elements
Inputs (`name-input` and `code-input`), `player` badges, `invite-link`, `invite-code`, `status`, `result-text` and `error` elements SHALL be styled so each is easy to recognise and distinguish from surrounding text.

#### Scenario: Name and code inputs are clear in the lobby
- **WHEN** the lobby is shown
- **THEN** the display-name and game-code inputs, including the bot panel's display-name input, appear as clearly outlined fields ready for typing

#### Scenario: Players, status, invite link and code stand out during play
- **WHEN** a game is in play or waiting for a guest
- **THEN** both players appear as player badges with their names and marks, the status shows whose turn it is or that play is waiting, and any invite link and code appear as distinct invite elements

#### Scenario: Bot badge stands out during play
- **WHEN** a bot game is in play
- **THEN** the bot appears as a player badge naming Bot, its difficulty from `state.bot` and its mark, alongside the person's player badge

#### Scenario: Result text is emphasised when the game finishes
- **WHEN** a game has finished
- **THEN** the result is shown in an emphasised result-text style

#### Scenario: Error messages are clear
- **WHEN** creating or joining a game fails, for example with a missing display name, an unknown code or a full game
- **THEN** a clear message in the error style is shown and the person is not added to a game by that attempt

### Requirement: Visible keyboard focus
Interactive elements SHALL show a visible focus style when reached by keyboard, including inputs and buttons in the lobby, invite, game and rematch views.

#### Scenario: Keyboard focus in the lobby
- **WHEN** a person reaches a name or code input, a difficulty or mark choice, or a Create game, Join game or `Play the bot` start button by keyboard
- **THEN** the focused element shows a clearly visible focus style

#### Scenario: Keyboard focus in invite, game and rematch views
- **WHEN** a person reaches a Copy button, a board cell or the rematch button by keyboard
- **THEN** the focused element shows a clearly visible focus style

### Requirement: Presentation-only change leaves gameplay unchanged
This presentation change SHALL NOT change game rules, turn or result logic, server behaviour or the API (`/api/games`, `/join`, `/moves`, `/rematch`, `/events`), and SHALL add no accounts, persistence, scores, timers or new dependencies; bot play, added separately as a server seat, SHALL add no bot move logic in the browser.

#### Scenario: Friend create, join, play and rematch flow is unchanged
- **WHEN** a host creates a friend game, a guest joins by link or code, moves are played to a result, and both players agree to a rematch
- **THEN** the game follows the same rules, turn order, result and rematch behaviour as before, with only the presentation changed

#### Scenario: No bot or account options are added
- **WHEN** the lobby is shown
- **THEN** only the friend create and join options are offered, with no bot play, sign-in, account, score or timer shown

#### Scenario: No local bot, account or score options are added
- **WHEN** the lobby is shown
- **THEN** the friend create and join options and the server-bot `Play the bot` option are offered, with no local bot play, inviting a friend into a bot room, sign-in, account, score or timer shown

### Requirement: Text-only rendering and in-memory session stay unchanged
Names, marks, invite details, bot choices, bot badges and messages SHALL continue to be rendered as text only via `createElement`/`textContent` with no `innerHTML`, live board updates SHALL continue to arrive without a refresh, and any session token SHALL be kept in memory only.

#### Scenario: Live moves update the board without a refresh
- **WHEN** a player makes an accepted move
- **THEN** the other player's screen shows the same board and turn without either player refreshing

#### Scenario: Text is rendered as text
- **WHEN** player names, marks, invite details, bot choices or messages are shown
- **THEN** they appear as plain text content and are not inserted as HTML

#### Scenario: Session token is kept in memory only
- **WHEN** a person is in a game session
- **THEN** the session token is held only in memory and is not written to persistent storage
