# friend-invite-games Specification

## Purpose
Lets a host invite a friend by link or short code to play a full online tic-tac-toe game with only display names, with the server syncing moves to both browsers in real time.

## Requirements

### Requirement: Host creates a game with a display name
The system SHALL let a person create a game by entering a non-empty display name, without sign-in or an account. The host SHALL be X and SHALL move first.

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
After creating a game, the system SHALL show the host a shareable link for that game and a short code for it, both available to copy or share from the app. The link SHALL use the origin the host used to reach the server.

#### Scenario: Invite details are shown to the host
- **WHEN** a game has been created
- **THEN** the host is shown the game's invite link and its short code in the app

#### Scenario: Invite link uses a reachable origin
- **WHEN** the host opened the app through an origin other than a hard-coded localhost address
- **THEN** the invite link uses that same origin, so whoever can reach the server can open it

#### Scenario: Separate games have separate invites
- **WHEN** two games have been created
- **THEN** each game's link and short code identifies its own game, not the other game

### Requirement: Guest joins by link or short code
The system SHALL let a second person join a game that has only a host by opening its invite link or entering its short code and entering a display name. The guest SHALL be O and no account SHALL be required.

#### Scenario: Guest joins by invite link
- **WHEN** a person opens a game's invite link and enters a display name
- **THEN** that person joins the game as guest O and no account is required

#### Scenario: Guest joins by short code
- **WHEN** a person enters a game's short code and their display name in the app
- **THEN** that person joins the game as guest O and no account is required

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
After a finished game, the system SHALL start a rematch on a fresh board with the same host X and guest O only once both players have agreed to the rematch. The host X SHALL move first in the rematch.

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
