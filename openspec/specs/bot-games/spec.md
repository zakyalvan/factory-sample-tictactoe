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

### Requirement: Bot games add no screens or accounts here
This change SHALL add no bot UI or screens, browser-local play, persistence or accounts; it SHALL provide only the tested server behaviour and API described above.

#### Scenario: No bot screens in this change
- **WHEN** the app is opened
- **THEN** no bot creation or play screen is added by this change, and friend create, join and play screens are unchanged apart from any later change
