# Spec Delta

## MODIFIED Requirements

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

### Requirement: Guest joins by link or short code
The system SHALL let a second person join a friend game that has only a host by opening its invite link or entering its short code and entering a display name. In a friend game the guest SHALL be O and no account SHALL be required.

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

### Requirement: Rematch starts only when both players agree
After a finished friend game, the system SHALL start a rematch on a fresh board with the same host X and guest O only once both players have agreed to the rematch. The host X SHALL move first in the rematch. This both-agree rule does not apply to a bot room, where the person's single rematch call restarts the game.

#### Scenario: Both players agree to a rematch
- **WHEN** both players agree to a rematch after a finished game
- **THEN** a fresh empty board starts with the same host X and guest O, and the host is to move first

#### Scenario: One player's agreement alone does not start a rematch
- **WHEN** only one player has agreed to a rematch after a finished game
- **THEN** no fresh board is started and the finished game remains shown

### Requirement: Presentation-only change leaves gameplay unchanged
This presentation change SHALL NOT change game rules, turn or result logic, server behaviour or the API (`/api/games`, `/join`, `/moves`, `/rematch`, `/events`), and SHALL add no accounts, persistence, scores, timers or new dependencies; bot play, added separately as a server seat, SHALL add no bot screens in that change.

#### Scenario: Friend create, join, play and rematch flow is unchanged
- **WHEN** a host creates a game, a guest joins by link or code, moves are played to a result, and both players agree to a rematch
- **THEN** the game follows the same rules, turn order, result and rematch behaviour as before, with only the presentation changed

#### Scenario: No bot or account options are added
- **WHEN** the lobby is shown
- **THEN** only the friend create and join options are offered, with no bot play, sign-in, account, score or timer shown

## ADDED Requirements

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
