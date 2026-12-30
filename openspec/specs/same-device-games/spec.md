# same-device-games Specification

## Purpose
Lets two people sharing one browser screen play a full tic-tac-toe game in turn by name only, with no server, invite, account, or second device needed.

## Requirements

### Requirement: Same-device lobby panel with two name fields
The system SHALL offer a third lobby panel for play on the same device, alongside Create a game and Join a game, with a separate name field for each of the two people and a start button, without sign-in or an account.

#### Scenario: Lobby offers same-device play
- **WHEN** a person first opens the app
- **THEN** the lobby shows the create, join, and same-device panels, each with its own fields, and the game section stays hidden

#### Scenario: Same-device panel has two name fields
- **WHEN** the lobby is shown
- **THEN** the same-device panel has two separate name fields and a start button ready to use

### Requirement: Names trimmed with independent blank defaults
The system SHALL trim each same-device name field independently. A blank first field SHALL become `Player 1` and a blank second field SHALL become `Player 2`, while a non-blank field SHALL keep its trimmed entry.

#### Scenario: Two custom names are trimmed and used
- **WHEN** the fields contain `"  Alice  "` and `"  Bob "` and the game starts
- **THEN** the players are shown as Alice and Bob, with no leading or trailing spaces

#### Scenario: Blank first field defaults alone
- **WHEN** the first field is blank and the second contains `"Bob"` and the game starts
- **THEN** the first player is Player 1 and the second player keeps the name Bob

#### Scenario: Blank second field defaults alone
- **WHEN** the first field contains `"Alice"` and the second field is blank and the game starts
- **THEN** the first player keeps the name Alice and the second player is Player 2

#### Scenario: Both fields blank or whitespace only
- **WHEN** both fields are blank or contain only whitespace and the game starts
- **THEN** the first player is Player 1 and the second player is Player 2

### Requirement: First person is X and moves first
The system SHALL assign the first person to X, to move first on an empty board, and the second person to O when a same-device game starts.

#### Scenario: Game starts with first person as X to move
- **WHEN** a same-device game starts
- **THEN** the board is empty, the first person is shown as X to move first, and the second person is shown as O

### Requirement: Turns alternate on one shared board
The system SHALL alternate turns between X and O on the one shared board, showing whose turn it is after each accepted move.

#### Scenario: After X moves it is O's turn
- **WHEN** the X player makes an accepted move
- **THEN** the board shows that move and it is the O player's turn

#### Scenario: After O moves it is X's turn again
- **WHEN** the O player makes an accepted move after X
- **THEN** the board shows both moves and it is the X player's turn again

### Requirement: Only empty cells are enabled during play
The system SHALL enable only empty cells on the current player's turn, and SHALL disable occupied cells so neither person can play into them.

#### Scenario: Empty cells enabled and occupied cells disabled
- **WHEN** a same-device game is in play and the board has a mark in one cell
- **THEN** the empty cells are enabled for the player to move and the occupied cell is disabled

### Requirement: Occupied-cell move leaves the game unchanged
The system SHALL reject a same-device move into an occupied cell, leaving the board, the turn, and the result unchanged.

#### Scenario: Move into an occupied cell is rejected
- **WHEN** the player to move attempts a move into a cell that already has a mark
- **THEN** the board and turn are unchanged and the existing mark stays in that cell

### Requirement: No moves after a win or draw
The system SHALL accept no same-device move after the game has finished by a win or a draw, leaving the finished board unchanged.

#### Scenario: Move after a win is rejected
- **WHEN** a move is attempted after a player has won
- **THEN** the finished board is unchanged and the winner stays the winner

#### Scenario: Move after a draw is rejected
- **WHEN** a move is attempted after the game has ended in a draw
- **THEN** the finished board is unchanged and the game stays a draw

### Requirement: Existing winning lines and draw decide the result
The system SHALL apply the same eight winning lines as the existing two-player game, ending the game when an accepted move completes a winning line or fills the board with no winner.

#### Scenario: First player's win ends the game
- **WHEN** the X player's accepted move completes a winning line
- **THEN** the game is finished with the X player's effective name and mark shown as the winner

#### Scenario: Second player's win ends the game
- **WHEN** the O player's accepted move completes a winning line
- **THEN** the game is finished with the O player's effective name and mark shown as the winner

#### Scenario: A draw ends the game
- **WHEN** the accepted moves fill the board with no winner
- **THEN** the game is finished and shown as a draw

#### Scenario: Win on the last empty cell is a win
- **WHEN** the accepted move filling the last empty cell also completes a winning line
- **THEN** the game is finished as a win for that player, not as a draw

### Requirement: Both players, turn, and result shown on the one screen
The system SHALL show both effective names with their marks, whose turn it is during play, and the final win or draw result, following the existing turn and result presentation.

#### Scenario: Players and turn shown during play
- **WHEN** a same-device game is in play
- **THEN** the one screen shows the first person's effective name as X, the second person's effective name as O, and whose turn it is

#### Scenario: Final result shown after a win
- **WHEN** a same-device game has finished with a winner
- **THEN** the one screen shows that winner's effective name and mark as the result

#### Scenario: Final result shown after a draw
- **WHEN** a same-device game has finished in a draw
- **THEN** the one screen shows the game as a draw

### Requirement: Starting shows the game with no server or invite involvement
Starting a same-device game SHALL hide the lobby and show the existing game section on an empty playing board, with no invite code or link, waiting screen, server request, live stream, seat token, or sign-in.

#### Scenario: Start hides the lobby and shows the game
- **WHEN** two people start a same-device game from the lobby panel
- **THEN** the lobby is hidden and the game section is shown with an empty board in play

#### Scenario: No invite or waiting screen is shown
- **WHEN** a same-device game starts
- **THEN** no invite link, invite code, or waiting-for-a-player screen is shown

#### Scenario: Moves need no server or sign-in
- **WHEN** either person makes a same-device move
- **THEN** the move is applied on the screen with no server request, live stream, seat token, or sign-in involved

### Requirement: Same-device state stays local and separate
The system SHALL keep same-device names, board, turn, and result only in memory, separate from any online session, and SHALL NOT write them to persistent storage.

#### Scenario: Same-device state is memory only
- **WHEN** people are playing a same-device game
- **THEN** the names, board, turn, and result are held only in memory and are not written to persistent storage

#### Scenario: Same-device play creates no online session
- **WHEN** a same-device game is started and played
- **THEN** no online game session is created or joined by that play

### Requirement: Blank defaults are local to same-device play
The system SHALL apply the `Player 1` and `Player 2` blank defaults only to same-device play. Online creation and joining SHALL still refuse a blank or whitespace-only display name, and online play SHALL behave as before.

#### Scenario: Online creation without a name is still refused
- **WHEN** a person tries to create an online game without entering a display name
- **THEN** no online game is created and the person is asked for a display name

#### Scenario: Online joining without a name is still refused
- **WHEN** a person tries to join an online game without entering a display name
- **THEN** that person does not join the online game and is asked for a display name

### Requirement: Readable presentation in light and dark schemes
The same-device panel and game SHALL reuse the existing game areas and panel, player, cell, result, and keyboard-focus presentation, staying readable in both light and dark colour schemes.

#### Scenario: Light scheme stays readable
- **WHEN** the same-device panel and game are viewed in the light colour scheme
- **THEN** the fields, start button, player names, turn, board marks, and result remain clearly readable

#### Scenario: Dark scheme stays readable
- **WHEN** the same-device panel and game are viewed in the dark colour scheme
- **THEN** the fields, start button, player names, turn, board marks, and result remain clearly readable

#### Scenario: Keyboard focus is visible
- **WHEN** a person reaches a same-device name field, the start button, or a board cell by keyboard
- **THEN** the focused element shows a clearly visible focus style

#### Scenario: X and O marks are distinct on the board
- **WHEN** the board contains both an X mark and an O mark
- **THEN** the X and O marks differ by colour as well as by letter

### Requirement: Same-device text is rendered as text
Names, marks, turn, and result in same-device play SHALL be shown as plain text content and SHALL NOT be inserted as HTML.

#### Scenario: Entered names appear as plain text
- **WHEN** the effective names are shown as players, turn, or result
- **THEN** they appear as plain text content and are not inserted as HTML

### Requirement: One game with no scoreboard or later rounds
A same-device game SHALL be a single game ending at its win or draw result, with no scoreboard, Play again flow, or alternating first move in a later round.

#### Scenario: Finished game offers no scoreboard or Play again
- **WHEN** a same-device game has finished
- **THEN** the final board and result stay shown, with no scoreboard or Play again offered
