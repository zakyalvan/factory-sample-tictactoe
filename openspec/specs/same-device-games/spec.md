# same-device-games Specification

## Purpose
Lets two people play tic-tac-toe together on one shared screen in the browser, with the first person as X moving first and the second person as O, including immediate Play again rounds and a page-memory scoreboard for the current series.

## Requirements

### Requirement: Play again button after a finished same-device game
After a same-device game finishes, the system SHALL show exactly one Play again button on the shared screen.

#### Scenario: Play again is shown after a win
- **WHEN** a same-device game finishes with a win for either person
- **THEN** the shared screen shows one Play again button for the next round

#### Scenario: Play again is shown after a draw
- **WHEN** a same-device game finishes as a draw
- **THEN** the shared screen shows one Play again button for the next round

#### Scenario: No Play again button while a game is in progress
- **WHEN** a same-device game is still in progress
- **THEN** no Play again button is shown for that unfinished game

### Requirement: Play again starts a fresh round with the same pair
Clicking Play again SHALL start a fresh empty board with the same effective names and marks, the first person still X and moving first, and the second person still O.

#### Scenario: Play again clears the board with X to move
- **WHEN** Play again is clicked after a finished same-device game
- **THEN** the board is empty and the first person as X is to move

#### Scenario: Play again keeps the same names and marks
- **WHEN** Play again is clicked after a finished same-device game
- **THEN** both effective names and their X and O marks are unchanged from the finished game

#### Scenario: First player does not alternate between rounds
- **WHEN** Play again is clicked after a game won by the second person as O
- **THEN** the first person is still X and still moves first in the new round

### Requirement: Play again needs no online rematch, server call, or seat token
Same-device Play again SHALL start the next round locally on the shared screen without the online both-players-agree rematch flow, a server call, or a seat token.

#### Scenario: One click starts the next round
- **WHEN** Play again is clicked once on the shared screen
- **THEN** the fresh round starts at once with no second agreement needed

#### Scenario: No server call or seat token is used
- **WHEN** Play again is clicked
- **THEN** the fresh round starts without any server request and without a seat token

### Requirement: Scoreboard shows wins and draws for the series
The same-device game view SHALL show a scoreboard with wins for the first person's effective name, wins for the second person's effective name, and the number of draws.

#### Scenario: Scoreboard shows both names and the draw count
- **WHEN** a same-device series is being played
- **THEN** the scoreboard shows the first person's effective name with their wins, the second person's effective name with their wins, and the number of draws

#### Scenario: Scoreboard is in the same-device view only
- **WHEN** a same-device game is shown
- **THEN** the scoreboard is part of the same-device game view on the shared screen

### Requirement: Each finished game increments only its own tally
A finished same-device game SHALL increment only the tally matching its result: an X win for the first person, an O win for the second person, or a draw for the draw count.

#### Scenario: X win increments the first person's tally
- **WHEN** a same-device game finishes with a win for X
- **THEN** the first person's win count increases by one and the other counts are unchanged

#### Scenario: O win increments the second person's tally
- **WHEN** a same-device game finishes with a win for O
- **THEN** the second person's win count increases by one and the other counts are unchanged

#### Scenario: Draw increments only the draw tally
- **WHEN** a same-device game finishes as a draw
- **THEN** the draw count increases by one and both win counts are unchanged

#### Scenario: Unfinished game is not counted
- **WHEN** a same-device game is still in progress
- **THEN** no tally is incremented for that game

### Requirement: Each finished game is counted exactly once
Each finished same-device game SHALL be counted exactly once, and re-rendering the finished game or clicking Play again SHALL NOT count that same game again.

#### Scenario: Re-rendering a finished game does not recount it
- **WHEN** the view of a finished same-device game is re-rendered
- **THEN** every tally stays as it was after the game first finished

#### Scenario: Clicking Play again does not recount the finished game
- **WHEN** Play again is clicked after a finished same-device game
- **THEN** the tally for that finished game is unchanged by the click

#### Scenario: The next finished game is counted once more
- **WHEN** a following same-device game in the same series finishes
- **THEN** exactly one further tally is incremented for that new finished game

### Requirement: Scoreboard is preserved across Play again rounds
The scoreboard SHALL be preserved across Play again rounds while the same pair of effective names continues the series.

#### Scenario: Tally is retained when the board is cleared
- **WHEN** Play again starts a fresh board with the same pair of effective names
- **THEN** the scoreboard still shows the tallies from the finished games

#### Scenario: Tallies accumulate over several rounds
- **WHEN** several same-device games finish across Play again rounds with the same pair of effective names
- **THEN** the scoreboard shows the accumulated wins and draws for the whole series

### Requirement: Changed effective names reset the scoreboard
Starting a new same-device series with a different pair of effective names SHALL reset all scoreboard counts to zero.

#### Scenario: A changed name starts the tallies at zero
- **WHEN** a new same-device series is started after one effective name has changed
- **THEN** the first person's wins, the second person's wins, and the draws are all zero for the new pair

### Requirement: Leaving same-device play resets the scoreboard
Leaving same-device play for the lobby or another mode SHALL reset all scoreboard counts to zero.

#### Scenario: Returning to the lobby resets the tallies
- **WHEN** same-device play is left for the lobby
- **THEN** the scoreboard counts are reset to zero

#### Scenario: Leaving for another mode resets the tallies
- **WHEN** same-device play is left for another mode
- **THEN** the scoreboard counts are reset to zero

### Requirement: Scoreboard lives only in page memory
The scoreboard SHALL be kept only in page memory for the current same-device series, SHALL start at zero in a fresh page state, and SHALL use no localStorage, cookie, server state, account, or other persistence.

#### Scenario: Fresh page state starts at zero
- **WHEN** the page is freshly loaded and a same-device series is started
- **THEN** all scoreboard counts start at zero

#### Scenario: Reload resets the tallies
- **WHEN** the page is reloaded during or after a same-device series
- **THEN** the earlier tallies are gone and any new series starts at zero

#### Scenario: No persistence holds the score
- **WHEN** a same-device series has been played
- **THEN** no localStorage, cookie, server state, or account holds its tallies

### Requirement: Scoreboard structure, safe rendering, and styling
The scoreboard SHALL be a container inside `#game` with all existing ids preserved, names and counts SHALL be rendered with `textContent`/`createElement` only, and the scoreboard and Play again button SHALL be styled in `src/style.css` with the existing palette variables, readable light and dark schemes, and visible keyboard focus.

#### Scenario: Existing page structure is preserved
- **WHEN** the same-device game view is shown with its scoreboard
- **THEN** the scoreboard is inside `#game` and every existing id is still present

#### Scenario: Names and counts are rendered as text
- **WHEN** effective names and counts are shown on the scoreboard
- **THEN** they appear as plain text content and are not inserted as HTML

#### Scenario: Scoreboard and Play again stay readable with keyboard focus
- **WHEN** the scoreboard and Play again button are shown in the light scheme, in the dark scheme, or reached by keyboard
- **THEN** their text remains readable against their backgrounds and the button shows a visible focus style

### Requirement: Online and bot games are unchanged by this scoreboard
This change SHALL NOT add a scoreboard to online or bot games, SHALL NOT add a match-winning threshold or best-of rule, and SHALL NOT change `server.js`, `rooms.js`, the API, or SSE sync.

#### Scenario: Online games keep the both-agree rematch
- **WHEN** an online friend game finishes
- **THEN** it shows no same-device scoreboard and its rematch still starts only when both players agree

#### Scenario: Bot games are unchanged
- **WHEN** a bot game is played and finishes
- **THEN** it shows no same-device scoreboard and its existing behaviour is unchanged

#### Scenario: No series-end rule stops Play again
- **WHEN** the tallies have grown over several Play again rounds
- **THEN** Play again remains available and no match-winning threshold ends the series
