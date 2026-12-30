# local-two-player-game Specification

## Purpose
Lets two people sharing one browser play a complete local game of tic-tac-toe, from entering their display names through turns, a win or draw, and playing again.

## Requirements

### Requirement: Start screen captures display names
The system SHALL show a start screen before the first move at which the X player and the O player each enter a display name to start the game. No account or sign-in SHALL be required.

#### Scenario: Custom names start a game
- **WHEN** the X player enters "Ada" and the O player enters "Ben" on the start screen and starts the game
- **THEN** the game begins with Ada shown as the player to move

#### Scenario: Blank names use defaults
- **WHEN** a player starts the game with their name field blank or containing only whitespace
- **THEN** the applicable default is used: "Player X" for the X player or "Player O" for the O player

### Requirement: X moves first and turns alternate
The system SHALL place an X mark on the first move of each game and SHALL alternate O and X marks on subsequent legal moves.

#### Scenario: First move places X
- **WHEN** the player to move clicks or taps an empty cell as the first move
- **THEN** that cell shows X

#### Scenario: Moves alternate between players
- **GIVEN** X has placed the first mark
- **WHEN** the O player selects an empty cell
- **THEN** that cell shows O and the X player is next to move

### Requirement: Occupied cells cannot be changed
Selecting a cell that already contains X or O SHALL NOT change its mark, and SHALL NOT pass the turn to the other player.

#### Scenario: Occupied X cell is unchanged on O's turn
- **GIVEN** a cell contains X and it is the O player's turn
- **WHEN** the O player selects that cell
- **THEN** the cell still shows X and it remains the O player's turn

#### Scenario: Occupied O cell is unchanged on X's turn
- **GIVEN** a cell contains O and it is the X player's turn
- **WHEN** the X player selects that cell
- **THEN** the cell still shows O and it remains the X player's turn

### Requirement: Current player is shown by name
While a game is in progress, the system SHALL show whose turn it is by that player's display name.

#### Scenario: Turn indication names the next player after a move
- **GIVEN** a game started with custom names for both players and X has just moved
- **WHEN** the turn indication is shown
- **THEN** it names the O player as the player to move

### Requirement: Board cells are accessible buttons
Each of the nine cells SHALL be presented as a button whose accessible name identifies the cell and whether it is empty or contains X or O, and which can be activated without a pointer.

#### Scenario: Cell buttons can be operated by keyboard
- **WHEN** a user focuses an empty cell button and activates it with the keyboard
- **THEN** the cell receives the current player's mark

#### Scenario: Accessible names describe each cell
- **WHEN** a user inspects the cell buttons with assistive technology
- **THEN** each button's accessible name distinguishes its position and whether it is empty or contains X or O

### Requirement: Responsive layout
The board and the controls needed to play SHALL adapt to the viewport so that all nine cells and the turn or result information remain visible and operable at narrow and wide widths.

#### Scenario: Narrow viewport remains playable
- **WHEN** the viewport is narrow, as on a phone
- **THEN** all nine cells and the turn or result information are visible and operable without horizontal scrolling

### Requirement: Win is announced by display name
When a player completes a row, column or diagonal with the same mark, the system SHALL end the game and announce the winner by that player's display name.

#### Scenario: X completes a row
- **WHEN** the X player completes the top row on their move
- **THEN** the result shown names the X player's display name as the winner

#### Scenario: O completes a diagonal
- **WHEN** the O player completes a diagonal on their move
- **THEN** the result shown names the O player's display name as the winner

#### Scenario: Winning on the last empty cell is a win, not a draw
- **WHEN** filling the last empty cell completes a row, column or diagonal
- **THEN** the result shown names the player who made that move as the winner and not as a draw

### Requirement: Winning line is highlighted
When a game is won, the three cells forming the winning line SHALL be visually highlighted so they are distinguishable from the other cells.

#### Scenario: Winning row is highlighted
- **WHEN** the X player completes the top row
- **THEN** the three top-row cells are highlighted as the winning line and the other cells are not

### Requirement: Draw is announced
When all nine cells are filled and no row, column or diagonal is completed, the system SHALL end the game and announce the result as a draw.

#### Scenario: Full board with no winner is a draw
- **WHEN** the board is completely filled with no completed row, column or diagonal
- **THEN** the result shown announces a draw and names no winner

### Requirement: No moves after the game ends
After a win or a draw has been announced, selecting any cell SHALL NOT place a mark or change the board.

#### Scenario: Empty cells cannot be played after a win
- **GIVEN** a game has been won and announced
- **WHEN** a player selects an empty cell
- **THEN** the board is unchanged

### Requirement: Play again with the same names
After a game ends, the system SHALL offer a "Play again" control that clears all nine cells, keeps the same display names used for the finished game, and starts a new game with the X player to move.

#### Scenario: Play again after a win
- **GIVEN** a game has ended in a win with custom names
- **WHEN** a player activates "Play again"
- **THEN** all nine cells are empty, the same custom names are retained, and the turn indication names the X player

#### Scenario: Play again after a draw
- **GIVEN** a game has ended in a draw
- **WHEN** a player activates "Play again"
- **THEN** all nine cells are empty, the same display names are retained, and the turn indication names the X player
