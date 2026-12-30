# Tictactoe

Sample application built using AI software factory

A tic-tac-toe game for the browser, in plain JavaScript without packages. Invite a friend to play online: create a game with your display name, share the invite link or short code shown in the app, and your friend joins as guest O by opening the link or entering the code with their own display name. No sign-in or account is needed. Moves sync in real time to both screens, and a rematch starts only when both players agree. Two people can also play in turn on the same device, on one screen: each name is optional, and blank fields become Player 1 and Player 2. Same-device play needs no server, invite, or sign-in.

- `pnpm start`: start the server, then open the address it prints in your browser (the invite link uses that same origin)
- `pnpm test`: run the tests

The rules of the game live in `src/board.js`, apart from the page in `src/main.js`, so that they can be tested without a browser.
