/** The nine cells, row by row. A cell is null, 'X' or 'O'. */
export function createBoard() {
  return Array(9).fill(null);
}

// The eight winning lines, same as in rooms.js (the server module is not
// served to the browser, so this copy lives here for same-device play).
export const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** The mark of the first completed winning line on `board`, or null. */
export function winnerOf(board) {
  for (const [a, b, c] of WINNING_LINES) {
    if (board[a] !== null && board[a] === board[b] && board[b] === board[c]) {
      return board[a];
    }
  }
  return null;
}

/** Initial same-device game state on an empty board, first person as X. */
export function createLocalGame(firstName, secondName) {
  return {
    board: createBoard(),
    turn: 'X',
    status: 'playing',
    result: null,
    host: { name: firstName, mark: 'X' },
    guest: { name: secondName, mark: 'O' },
  };
}

/**
 * Apply a same-device move at `index`. Returns a new state on an accepted
 * move and the unchanged state on any rejection, in order: not playing,
 * invalid index, then occupied cell. Does not mutate `state`.
 */
export function applyLocalMove(state, index) {
  if (state.status !== 'playing') return state;
  if (!Number.isInteger(index) || index < 0 || index > 8) return state;
  if (state.board[index] !== null) return state;

  const board = [...state.board];
  board[index] = state.turn;

  const winner = winnerOf(board);
  if (winner !== null) {
    return { ...state, board, status: 'finished', result: winner };
  }
  if (board.every((cell) => cell !== null)) {
    return { ...state, board, status: 'finished', result: 'draw' };
  }
  return { ...state, board, turn: state.turn === 'X' ? 'O' : 'X' };
}
