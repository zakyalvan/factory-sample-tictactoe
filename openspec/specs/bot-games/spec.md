# bot-games Specification

## Purpose
Lets a person play a full tic-tac-toe game against a server bot, easy or hard, as the second seat in the existing in-memory room and live stream, with no friend, account, or browser-local opponent needed.

## Requirements

### Requirement: Person creates a bot room
The system SHALL let a person create a bot room by entering a non-empty display name, choosing difficulty `easy` or `hard`, and choosing mark `X` or `O`, without sign-in or an account.

#### Scenario: Bot room created with person as X
- **WHEN** a person asks to create a bot room with difficulty easy or hard and mark X
- **THEN** a room is created with the person as host X, the bot as guest O named `Bot`, both seats filled, and status playing on an empty board with X to move

#### Scenario: Bot room created with person as O
- **WHEN** a person asks to create a bot room with mark O
- **THEN** a room is created with the bot as host X named `Bot`, the person as guest O, both seats filled, and status playing

#### Scenario: Bot room uses a six-character code and is never waiting
- **WHEN** a bot room is created
- **THEN** it has a six-character code and its status is playing immediately, never waiting

#### Scenario: Bot opponent field in snapshot
- **WHEN** a bot game state is shown
- **THEN** the snapshot has `bot: {difficulty}` with the chosen difficulty, and host and guest each remain `{name, mark}`

### Requirement: Bot creation validation
Bot creation SHALL reject an empty display name as friend creation does, and SHALL reject any difficulty other than `easy` or `hard` and any person mark other than `X` or `O` with the `invalid-bot` failure, creating no room in either case.

#### Scenario: Empty name is refused
- **WHEN** a person tries to create a bot room without entering a display name
- **THEN** no room is created and the person is asked for a display name

#### Scenario: Invalid difficulty is refused
- **WHEN** a person tries to create a bot room with a difficulty other than easy or hard
- **THEN** no room is created and the failure is `invalid-bot`

#### Scenario: Invalid mark is refused
- **WHEN** a person tries to create a bot room with a mark other than X or O
- **THEN** no room is created and the failure is `invalid-bot`

### Requirement: Bot seat token stays private
The system SHALL return only the person's code, mark, token and state when a bot room is created, and SHALL never return the bot seat's token or include it in any snapshot.

#### Scenario: Bot token is never exposed
- **WHEN** a bot room is created or its state is read at any point
- **THEN** the person's token is returned at creation, no bot token appears anywhere in the result or snapshot, and the snapshot contains host and guest only as `{name, mark}`

### Requirement: Bot room is full to a later join
The system SHALL treat a bot room as already holding host and guest, so the existing join returns `full` and replaces neither seat.

#### Scenario: Joining a bot room later
- **WHEN** another person tries to join a bot room by its code
- **THEN** the join is refused as `full` and the person and Bot seats are unchanged

### Requirement: Bot opens when person is O
When the person chooses O, the bot SHALL make its opening move synchronously before the creation result is returned, so the first snapshot shows one X on the board and it is the person's turn.

#### Scenario: First snapshot after creating as O
- **WHEN** a person creates a bot room as O
- **THEN** the first returned state shows exactly one X, no O, status playing, and the person's turn

### Requirement: Person move triggers immediate bot reply
After each accepted move by the person, if the game is still playing and it is the bot's turn, the bot SHALL move at once through the same seat, playing-state, turn, index and occupied-cell checks and the same win, draw and turn logic as a person, so the returned state and the SSE broadcast already include the bot's reply.

#### Scenario: Bot reply in the move response
- **WHEN** the person makes an accepted move and the game continues on the bot's turn
- **THEN** the returned state already contains both the person's mark and the bot's reply mark, and it is the person's turn again

#### Scenario: Bot reply on the live stream
- **WHEN** the person makes an accepted move through the API
- **THEN** the SSE broadcast for that move already includes the bot's reply, and no separate broadcast follows for the bot move alone

#### Scenario: No bot move after a finishing person move
- **WHEN** the person's accepted move ends the game with a win or fills the board
- **THEN** the game is finished with that result and the bot makes no further move

#### Scenario: Rejected person moves stay rejected
- **WHEN** the person submits a move that a friend game would reject, for example out of turn, into an occupied cell, with an invalid index, or with a token that is not the person's seat
- **THEN** that move is rejected, the board and turn are unchanged, and the bot makes no move

### Requirement: Easy bot play
The easy bot SHALL take a winning move when one exists, otherwise block the person's immediate winning threat, otherwise play a random empty cell that is legal.

#### Scenario: Easy takes the win
- **WHEN** it is the easy bot's turn and it can complete a winning line by playing one empty cell
- **THEN** the bot plays that cell and wins the game

#### Scenario: Easy blocks the immediate threat
- **WHEN** it is the easy bot's turn, the bot has no winning move, and the person can win on the next move by playing one empty cell
- **THEN** the bot plays that blocking cell

#### Scenario: Easy plays a legal random cell otherwise
- **WHEN** it is the easy bot's turn and neither a winning move nor an immediate block exists
- **THEN** the bot plays one empty cell and the game continues on the person's turn

### Requirement: Hard bot play
The hard bot SHALL play the best move, win over draw over loss, found by searching the remaining positions, so it takes wins, blocks losses, and cannot be beaten; a draw is the best the person can do against it.

#### Scenario: Hard takes the win
- **WHEN** it is the hard bot's turn and it can complete a winning line by playing one empty cell
- **THEN** the bot plays that cell and wins the game

#### Scenario: Hard blocks the loss
- **WHEN** it is the hard bot's turn, the bot has no winning move, and the person can win on the next move by playing one empty cell
- **THEN** the bot plays that blocking cell

#### Scenario: Hard is never beaten with best defence
- **WHEN** the person plays any sequence of legal moves against the hard bot from creation or from a rematch
- **THEN** the person never wins; the game ends in a bot win or a draw

### Requirement: Bot API creation
`POST /api/games` with a body `{name, opponent: 'bot', difficulty, mark}` SHALL create a bot room with the person's mark and return 201 with the person's code, mark, token and state, while a body without `opponent` keeps the current friend flow.

#### Scenario: Bot creation over the API
- **WHEN** a request posts name, opponent bot, difficulty easy or hard, and mark X or O
- **THEN** the response is 201 with the person's code, mark, token and state, and the state has `bot: {difficulty}` and status playing

#### Scenario: Invalid bot creation over the API is 400
- **WHEN** a bot creation request has an invalid difficulty or an invalid mark
- **THEN** the response is 400 with `invalid-bot` and no room is created

#### Scenario: Friend creation over the API is unchanged by shape
- **WHEN** a request posts only a name without opponent
- **THEN** the response is 201 with the host X waiting state as before, apart from `bot: null` in the snapshot

### Requirement: One-click bot rematch
In a bot room, the person's single existing rematch call after a finished game SHALL alone reset the same room and code to a fresh board with the same seats and difficulty, with no second agreement needed; if the person is O the bot SHALL open again in that same operation.

#### Scenario: One-click rematch as X
- **WHEN** the person as X calls rematch once after a finished bot game
- **THEN** the same code is playing again on an empty board with the same person and Bot seats and difficulty, and X is to move

#### Scenario: One-click rematch as O reopens with the bot
- **WHEN** the person as O calls rematch once after a finished bot game
- **THEN** the same code is playing again with the same seats and difficulty, the board shows one X from the bot opening move, and it is the person's turn

#### Scenario: Bot rematch still needs a finished game and the person's seat
- **WHEN** the person calls rematch before the bot game has finished, or with a token that is not the person's seat
- **THEN** the call is rejected as a friend rematch would be and the game is unchanged

### Requirement: Rooms stay in memory and unserved
Bot rooms SHALL live in memory only, so a server restart drops them, and the server module holding them SHALL stay unserved by the static server as today, with no packages added.

#### Scenario: Bot room does not survive a restart
- **WHEN** the server is restarted
- **THEN** a bot room created before the restart is no longer available

#### Scenario: Server room module is not served
- **WHEN** the static server is asked for `/rooms.js`
- **THEN** the response is not found, as for friend games today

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
