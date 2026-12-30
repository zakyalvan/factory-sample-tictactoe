# Spec Delta

## ADDED Requirements

### Requirement: Play the bot panel in the lobby
The lobby SHALL show a `Play the bot` panel beside the Create a game and Join a game panels, built only with `createElement` and `textContent` (no `innerHTML`), with a display-name input, a difficulty choice of `easy` or `hard`, a mark choice of `X` or `O` defaulting to `X`, a clear label for every control, and one main start button using the `primary` class.

#### Scenario: Bot panel beside the friend panels
- **WHEN** the lobby is shown before a game starts
- **THEN** a `Play the bot` panel appears beside the Create a game and Join a game panels, with a labelled display-name input, labelled difficulty and mark choices, and one main start button

#### Scenario: Mark defaults to X and O can be chosen
- **WHEN** a person opens the `Play the bot` panel without changing the mark choice
- **THEN** `X` is the chosen mark
- **WHEN** a person changes the mark choice to `O`
- **THEN** `O` is the chosen mark

#### Scenario: Bot panel text is rendered as text
- **WHEN** the bot panel, its labels or its messages are shown
- **THEN** they appear as plain text content and are not inserted as HTML

### Requirement: Starting a bot game from the browser
Submitting the `Play the bot` panel SHALL validate the display name as the friend panels do and post to `/api/games` with `{name, opponent: 'bot', difficulty, mark}` using the entered name and chosen difficulty and mark, then enter the game through the existing session path so the code, mark and token held in memory only, the `EventSource` stream and rendering work as for friend games.

#### Scenario: Bot game started as X on easy or hard
- **WHEN** a person enters a display name, chooses difficulty easy or hard and mark X, and submits the bot panel
- **THEN** a request posts `{name, opponent: 'bot', difficulty, mark}` with the chosen easy or hard and X to `/api/games`, and the person enters the playing bot room as X

#### Scenario: Bot game started as O
- **WHEN** a person enters a display name, chooses a difficulty and mark O, and submits the bot panel
- **THEN** a request posts `{name, opponent: 'bot', difficulty, mark}` with mark O to `/api/games`, and the person enters the playing bot room as O

#### Scenario: Empty display name in the bot panel
- **WHEN** a person submits the bot panel without a display name
- **THEN** no bot game is started and the existing display-name message is shown

#### Scenario: Rejected bot choices show a friendly message
- **WHEN** starting a bot game is rejected with `invalid-bot` for the chosen difficulty or mark
- **THEN** the friendly message mapped for `invalid-bot` is shown and the person does not enter a bot game

#### Scenario: Bot session token stays in memory only
- **WHEN** a person has entered a bot game from the panel
- **THEN** the person's session token is held only in memory and is not written to persistent storage

### Requirement: Bot room presentation from state.bot
When a snapshot has `state.bot`, the screen SHALL show the bot as a player badge using the difficulty from `state.bot`, for example `Bot (easy) (O)`, and SHALL NOT show the invite link, game code or copy buttons for that room or show a waiting-for-a-player view.

#### Scenario: Bot badge when the person is X
- **WHEN** a playing bot room is shown with the person as X and bot difficulty easy or hard
- **THEN** the person appears as a player badge with their name and X, and the bot appears as a player badge reading `Bot (easy) (O)` or `Bot (hard) (O)` for the chosen difficulty

#### Scenario: Bot badge when the person is O
- **WHEN** a playing bot room is shown with the person as O and bot difficulty easy or hard
- **THEN** the bot appears as a player badge reading `Bot (easy) (X)` or `Bot (hard) (X)` for the chosen difficulty, and the person appears as a player badge with their name and O

#### Scenario: No invite, code, copy or waiting view in a bot room
- **WHEN** a bot room is shown at any point
- **THEN** no invite link, game code or copy buttons are shown for it, and no waiting-for-a-player view is shown

### Requirement: Browser play against the server bot
In a bot room the board SHALL enable cells only on the person's turn into empty cells, the bot's moves SHALL be chosen only by the server and arrive in the move response and on the live stream, and the page SHALL make no extra request for a bot move and SHALL contain no bot move logic.

#### Scenario: Bot opens in the browser when the person is O
- **WHEN** a person starts a bot game as O and the first snapshot is rendered
- **THEN** the board shows the bot's opening X move, the turn label names the person, and empty cells are enabled for the person

#### Scenario: Bot reply arrives after a person's move as X
- **WHEN** the person as X makes an accepted move and the game continues
- **THEN** the returned state and the live-stream update already show the bot's reply and that it is the person's turn again, with no extra request from the page for the bot move

#### Scenario: Cells stay disabled off the person's turn
- **WHEN** it is not the person's turn, a cell is already occupied, or the bot game has finished
- **THEN** the board cells are disabled and no move is sent from the page

### Requirement: Play again after a finished bot game
After a finished bot game the screen SHALL show the result as for a finished game today and a single `Play again` button with the `rematch-btn` class instead of the two-person rematch agreement text and button; clicking it SHALL post once to the existing `/rematch` endpoint with the person's token.

#### Scenario: Play again is shown for a finished bot game
- **WHEN** a bot game has finished
- **THEN** the result is shown with a single `Play again` button and no two-person rematch agreement text or agreement button

#### Scenario: Play again restarts the bot game as X with one click
- **WHEN** the person as X clicks `Play again` after a finished bot game
- **THEN** one request to the existing `/rematch` endpoint is posted with the person's token, and the same room is playing again on an empty board with X to move and no second agreement needed

#### Scenario: Play again restarts the bot game as O with the bot opening
- **WHEN** the person as O clicks `Play again` after a finished bot game
- **THEN** one request to the existing `/rematch` endpoint is posted with the person's token, and the same room is playing again with one bot X on the board and the person's turn

## REMOVED Requirements

### Requirement: Bot games add no screens or accounts here
**Reason**: Superseded by this change adding browser bot screens — the `Play the bot` panel, bot-room presentation from `state.bot`, and the `Play again` button — while server bot behaviour, API, private bot token and one-click rematch semantics are unchanged.
**Migration**: A person starts and finishes a bot game from the `Play the bot` panel and in-game bot-room screens. No browser-local bot play, inviting a friend into a bot room, scores, persistence or accounts are added.
