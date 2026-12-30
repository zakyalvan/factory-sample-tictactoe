# friend-invite-games Specification

## Purpose
Lets a host invite a friend by link or short code to play a full online tic-tac-toe game with only display names, with the server syncing moves to both browsers in real time.

## Requirements

### Requirement: Host creates a game with a display name
The system SHALL let a person create a friend game by entering a non-empty display name, without sign-in or an account. In a friend game the host SHALL be X and SHALL move first; this host-X-first rule does not apply to a bot room where the person chooses O.

#### Scenario: Host creates a game
- **WHEN** a person enters a display name and asks to create a game
- **THEN** a new game is created with that person as host X and no account is required

#### Scenario: Creation without a display name is refused
- **WHEN** a person tries to create a game without entering a display name
- **THEN** no game is created and the person is asked for a display name

#### Scenario: Host waits for a guest
- **WHEN** the host has created a game and no guest has joined yet
- **THEN** the host is shown as waiting for another player and the guest place is open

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

### Requirement: Same server holds rooms in memory and syncs in real time
The system SHALL serve the app and hold game rooms in memory in the same server started with `pnpm start`, syncing moves to both players on the same origin in real time so that neither player has to refresh.

#### Scenario: A move appears on the other player's screen
- **WHEN** a player makes an accepted move
- **THEN** the other player's screen shows the same board and turn without either player refreshing

#### Scenario: Rooms do not survive a server restart
- **WHEN** the server is restarted
- **THEN** a game created before the restart is no longer available to join

### Requirement: Both screens show players, turn, and result
The system SHALL show both players' display names with their marks, whose turn it is during play, and the game result after the game ends, on both players' screens.

#### Scenario: Players and turn are shown during play
- **WHEN** a game is in play
- **THEN** both screens show the host's name as X, the guest's name as O, and whose turn it is

#### Scenario: Turn shown on both screens updates after a move
- **WHEN** a player makes an accepted move
- **THEN** both screens show that it is now the other player's turn

#### Scenario: Result is shown on both screens
- **WHEN** a game has finished
- **THEN** both screens show the result of the finished game

### Requirement: Server rejects out-of-turn moves
The system SHALL reject a move submitted by a player when it is not that player's turn, leaving the board and the turn unchanged.

#### Scenario: Out-of-turn move is rejected
- **WHEN** a player submits a move when it is the other player's turn
- **THEN** the server rejects the move and both screens keep the same board and turn

### Requirement: Server rejects moves into occupied cells
The system SHALL reject a move into a cell that already has a mark, leaving the board and the turn unchanged.

#### Scenario: Move into an occupied cell is rejected
- **WHEN** a player submits a move into a cell that already has a mark
- **THEN** the server rejects the move and both screens keep the same board and turn

### Requirement: No moves before the game starts or after it finishes
The system SHALL reject moves submitted while a game is still waiting for its guest or after the game has finished, leaving the board unchanged.

#### Scenario: Move while waiting for a guest is rejected
- **WHEN** the host submits a move before any guest has joined
- **THEN** the server rejects the move and the board stays empty

#### Scenario: Move after the game has finished is rejected
- **WHEN** a player submits a move after the game has finished
- **THEN** the server rejects the move and the finished board is unchanged

### Requirement: Existing win and draw rules decide the result
The system SHALL apply the existing win and draw rules of the playable two-player game, and SHALL end the game when those rules produce a win or a draw.

#### Scenario: A win ends the game
- **WHEN** an accepted move wins the game under the existing rules
- **THEN** the game ends and both screens show the winning player as the winner

#### Scenario: A draw ends the game
- **WHEN** the accepted moves fill the board with no winner under the existing rules
- **THEN** the game ends and both screens show the game as a draw

### Requirement: Rematch starts only when both players agree
After a finished friend game, the system SHALL start a rematch on a fresh board with the same host X and guest O only once both players have agreed to the rematch. The host X SHALL move first in the rematch. This both-agree rule does not apply to a bot room, where the person's single rematch call restarts the game.

#### Scenario: Both players agree to a rematch
- **WHEN** both players agree to a rematch after a finished game
- **THEN** a fresh empty board starts with the same host X and guest O, and the host is to move first

#### Scenario: One player's agreement alone does not start a rematch
- **WHEN** only one player has agreed to a rematch after a finished game
- **THEN** no fresh board is started and the finished game remains shown

### Requirement: Unknown invite code shows a clear message
When a person tries to join with a code, typed in or carried by a link, that matches no live game, the system SHALL show a clear message that the game was not found and SHALL NOT add that person to any game.

#### Scenario: Entering an unknown code
- **WHEN** a person enters a short code that matches no live game and tries to join
- **THEN** a clear message says the game was not found and the person does not join any game

#### Scenario: Opening a link with an unknown code
- **WHEN** a person opens an invite link whose code matches no live game
- **THEN** a clear message says the game was not found and the person does not join any game

### Requirement: Full game shows a clear message
When a person tries to join a game that already has a host and a guest, the system SHALL show a clear message that the game is already full and SHALL NOT add that person to the game or replace either player.

#### Scenario: Joining a full game is refused
- **WHEN** a third person tries to join a game that already has a host and a guest, by link or by code
- **THEN** a clear message says the game is already full and the existing players are unchanged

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

### Requirement: Friend snapshots carry no bot
Every friend game snapshot SHALL include `bot: null`, while host and guest remain `{name, mark}` exactly as before.

#### Scenario: Waiting friend snapshot
- **WHEN** a host has created a friend game and no guest has joined yet
- **THEN** the snapshot has `bot: null`, the host as `{name, mark}` X, and no guest

#### Scenario: Playing friend snapshot
- **WHEN** a guest has joined a friend game and moves are being played
- **THEN** the snapshot has `bot: null`, the host and guest as `{name, mark}`, and the move, turn and result behaviour is unchanged

### Requirement: Friend flow is otherwise unchanged
Friend create, join, move validation, win and draw rules, SSE sync and both-agree rematch SHALL behave as before, apart from `bot: null` in friend snapshots and the scoping of the host-X-first and both-agree rules above to friend games.

#### Scenario: Friend flow end to end
- **WHEN** a host creates a friend game, a guest joins, moves are accepted and rejected as before, the game finishes, and both players agree to a rematch
- **THEN** the fresh board starts with the same host X and guest O and the host to move first, as before
