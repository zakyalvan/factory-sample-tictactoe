# Tictactoe

Sample application built using AI software factory

A tic-tac-toe game for the browser, in plain JavaScript without packages. Invite a friend to play online: create a game with your display name, share the invite link or short code shown in the app, and your friend joins as guest O by opening the link or entering the code with their own display name. No sign-in or account is needed. Moves sync in real time to both screens, and a rematch starts only when both players agree. For same-device play on one screen, after a game finishes one Play again button starts the next round at once with the same names and the first person still X. The same-device scoreboard counts each person's wins and the draws for the current series in page memory only, resetting on changed names, leaving the mode, or reload, with no server call or persistence.

- `pnpm start`: start the server, then open the address it prints in your browser (the invite link uses that same origin)
- `pnpm test`: run the tests

The rules of the game live in `src/board.js`, apart from the page in `src/main.js`, so that they can be tested without a browser.
