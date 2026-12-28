import { describe, expect, it } from 'vitest';
import { applyMove, createBoard, currentPlayer, evaluate } from './game';
import type { Board, Cell } from './game';

const EMPTY: Cell[] = [null, null, null, null, null, null, null, null, null];

function boardOf(cells: readonly Cell[]): Board {
  return [...cells];
}

function boardWithLine(line: readonly [number, number, number], mark: 'X' | 'O'): Board {
  const board: Cell[] = [...EMPTY];
  for (const index of line) {
    board[index] = mark;
  }
  return board;
}

describe('createBoard', () => {
  it('a new board has nine empty cells', () => {
    expect(createBoard()).toEqual([null, null, null, null, null, null, null, null, null]);
  });

  it('each new board is its own copy', () => {
    const first = createBoard();
    first[0] = 'X';

    expect(createBoard()[0]).toBeNull();
    const second = createBoard();
    expect(second).not.toBe(first);
    expect(second).toEqual(EMPTY);
  });
});

describe('currentPlayer', () => {
  it('is X on an empty board', () => {
    expect(currentPlayer(createBoard())).toBe('X');
  });

  it('is O when X has one more mark than O', () => {
    expect(currentPlayer(boardOf(['X', null, null, null, null, null, null, null, null]))).toBe('O');
  });

  it('is X again when the mark counts are equal', () => {
    expect(currentPlayer(boardOf(['X', 'O', null, null, null, null, null, null, null]))).toBe('X');
  });

  it('alternates as moves are played', () => {
    let board = applyMove(createBoard(), 0);
    expect(currentPlayer(board)).toBe('O');
    board = applyMove(board, 1);
    expect(currentPlayer(board)).toBe('X');
    board = applyMove(board, 2);
    expect(currentPlayer(board)).toBe('O');
  });
});

describe('applyMove', () => {
  it('places X as the first move', () => {
    const board = applyMove(createBoard(), 4);
    expect(board).toEqual([null, null, null, null, 'X', null, null, null, null]);
  });

  it('alternates marks on subsequent legal moves', () => {
    let board = applyMove(createBoard(), 0);
    board = applyMove(board, 1);
    board = applyMove(board, 4);
    board = applyMove(board, 8);
    expect(board).toEqual(['X', 'O', null, null, 'X', null, null, null, 'O']);
  });

  it('is immutable: a legal move returns a new board and leaves the original unchanged', () => {
    const original = createBoard();
    const moved = applyMove(original, 0);

    expect(moved).not.toBe(original);
    expect(original).toEqual(EMPTY);
    expect(moved[0]).toBe('X');
  });

  it('does not change an occupied cell and does not pass the turn', () => {
    const board = applyMove(createBoard(), 0); // X at 0, O to move
    const result = applyMove(board, 0);

    expect(result).toBe(board);
    expect(result[0]).toBe('X');
    expect(currentPlayer(result)).toBe('O');
    // The next legal move is still O's.
    expect(applyMove(result, 1)[1]).toBe('O');
  });

  it('is a no-op for out-of-range indices', () => {
    const board = applyMove(createBoard(), 4);
    for (const index of [-1, 9, 100, 1.5]) {
      expect(applyMove(board, index), String(index)).toBe(board);
    }
    expect(board).toEqual([null, null, null, null, 'X', null, null, null, null]);
  });

  it('allows no moves after a win', () => {
    const board = boardOf(['X', 'X', 'X', 'O', 'O', null, null, null, null]);
    expect(evaluate(board).status).toBe('won');
    expect(applyMove(board, 5)).toBe(board);
    expect(applyMove(board, 8)).toBe(board);
  });

  it('allows no moves after a draw', () => {
    const board = boardOf(['X', 'O', 'X', 'O', 'O', 'X', 'X', 'X', 'O']);
    expect(evaluate(board)).toEqual({ status: 'draw' });
    for (let index = 0; index < 9; index++) {
      expect(applyMove(board, index), String(index)).toBe(board);
    }
  });
});

describe('evaluate', () => {
  const lines: ReadonlyArray<readonly [number, number, number]> = [
    [0, 1, 2],
    [3, 4, 5],
    [6, 7, 8],
    [0, 3, 6],
    [1, 4, 7],
    [2, 5, 8],
    [0, 4, 8],
    [2, 4, 6],
  ];

  for (const line of lines) {
    it(`reports a row/column/diagonal win for X on line ${line.join(',')}`, () => {
      expect(evaluate(boardWithLine(line, 'X'))).toEqual({
        status: 'won',
        winner: 'X',
        line: [...line],
      });
    });

    it(`reports a row/column/diagonal win for O on line ${line.join(',')}`, () => {
      expect(evaluate(boardWithLine(line, 'O'))).toEqual({
        status: 'won',
        winner: 'O',
        line: [...line],
      });
    });
  }

  it('reports playing on an empty board', () => {
    expect(evaluate(createBoard())).toEqual({ status: 'playing' });
  });

  it('reports playing while the game is in progress', () => {
    expect(evaluate(boardOf(['X', null, null, null, 'O', null, null, null, null]))).toEqual({
      status: 'playing',
    });
  });

  it('reports playing with no completed line and empty cells remaining near the end', () => {
    expect(evaluate(boardOf(['X', 'O', 'X', 'O', 'O', 'X', 'X', null, 'O']))).toEqual({
      status: 'playing',
    });
  });

  it('reports a draw on a full board with no completed line', () => {
    expect(evaluate(boardOf(['X', 'O', 'X', 'O', 'O', 'X', 'X', 'X', 'O']))).toEqual({
      status: 'draw',
    });
  });

  it('reports a win, not a draw, when the last empty cell completes a line', () => {
    // Full board: the final X completed the top row.
    expect(evaluate(boardOf(['X', 'X', 'X', 'O', 'O', 'X', 'O', 'X', 'O']))).toEqual({
      status: 'won',
      winner: 'X',
      line: [0, 1, 2],
    });
  });

  it('detects row, column, and diagonal wins reached through applyMove', () => {
    // X completes the top row.
    let rowBoard = createBoard();
    for (const index of [0, 3, 1, 4, 2]) {
      rowBoard = applyMove(rowBoard, index);
    }
    expect(evaluate(rowBoard)).toEqual({ status: 'won', winner: 'X', line: [0, 1, 2] });

    // O completes the middle column (1, 4, 7).
    let columnBoard = createBoard();
    for (const index of [0, 1, 2, 4, 3, 7]) {
      columnBoard = applyMove(columnBoard, index);
    }
    expect(evaluate(columnBoard)).toEqual({ status: 'won', winner: 'O', line: [1, 4, 7] });

    // O completes the anti-diagonal (2, 4, 6).
    let diagonalBoard = createBoard();
    for (const index of [0, 2, 1, 4, 3, 6]) {
      diagonalBoard = applyMove(diagonalBoard, index);
    }
    expect(evaluate(diagonalBoard)).toEqual({ status: 'won', winner: 'O', line: [2, 4, 6] });
  });
});
