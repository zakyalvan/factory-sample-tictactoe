export type Player = 'X' | 'O';

export type Cell = Player | null;

/** Board cells in row-major order; indices 0-8. */
export type Board = readonly Cell[];

export type Outcome =
  | { status: 'playing' }
  | { status: 'won'; winner: Player; line: readonly [number, number, number] }
  | { status: 'draw' };

const WINNING_LINES: ReadonlyArray<readonly [number, number, number]> = [
  [0, 1, 2],
  [3, 4, 5],
  [6, 7, 8],
  [0, 3, 6],
  [1, 4, 7],
  [2, 5, 8],
  [0, 4, 8],
  [2, 4, 6],
];

export function createBoard(): Cell[] {
  return Array<Cell>(9).fill(null);
}

export function currentPlayer(board: Board): Player {
  let xCount = 0;
  let oCount = 0;
  for (const cell of board) {
    if (cell === 'X') {
      xCount += 1;
    } else if (cell === 'O') {
      oCount += 1;
    }
  }
  return xCount === oCount ? 'X' : 'O';
}

export function evaluate(board: Board): Outcome {
  for (const line of WINNING_LINES) {
    const [a, b, c] = line;
    const winner = board[a];
    if (winner !== null && winner !== undefined && winner === board[b] && winner === board[c]) {
      return { status: 'won', winner, line: [...line] as [number, number, number] };
    }
  }

  if (board.every((cell) => cell !== null)) {
    return { status: 'draw' };
  }

  return { status: 'playing' };
}

export function applyMove(board: Board, index: number): Board {
  if (!Number.isInteger(index) || index < 0 || index >= 9) {
    return board;
  }
  if (board[index] !== null) {
    return board;
  }
  if (evaluate(board).status !== 'playing') {
    return board;
  }

  const next: Cell[] = [...board];
  next[index] = currentPlayer(board);
  return next;
}
