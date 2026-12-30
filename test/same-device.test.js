import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  createBoard,
  WINNING_LINES,
  winnerOf,
  createLocalGame,
  applyLocalMove,
} from '../src/board.js';
import { sameDeviceNames, validateDisplayName } from '../src/main.js';

function play(state, moves) {
  return moves.reduce((current, index) => applyLocalMove(current, index), state);
}

test('WINNING_LINES is the same eight lines as rooms.js', () => {
  assert.deepEqual(WINNING_LINES, [
    [0, 1, 2], [3, 4, 5], [6, 7, 8],
    [0, 3, 6], [1, 4, 7], [2, 5, 8],
    [0, 4, 8], [2, 4, 6],
  ]);
});

test('winnerOf returns null with no completed line', () => {
  assert.equal(winnerOf(createBoard()), null);

  const partial = createBoard();
  partial[0] = 'X';
  partial[1] = 'X';
  partial[4] = 'O';
  assert.equal(winnerOf(partial), null);
});

test('winnerOf returns the correct mark for a completed X line', () => {
  const board = createBoard();
  board[0] = 'X';
  board[1] = 'X';
  board[2] = 'X';
  assert.equal(winnerOf(board), 'X');
});

test('winnerOf returns the correct mark for a completed O line', () => {
  const board = createBoard();
  board[0] = 'O';
  board[4] = 'O';
  board[8] = 'O';
  assert.equal(winnerOf(board), 'O');
});

test('createLocalGame starts on an empty board with first person X and second O', () => {
  const state = createLocalGame('Alice', 'Bob');

  assert.deepEqual(state, {
    board: createBoard(),
    turn: 'X',
    status: 'playing',
    result: null,
    host: { name: 'Alice', mark: 'X' },
    guest: { name: 'Bob', mark: 'O' },
  });
  assert.equal('code' in state, false);
  assert.equal('rematch' in state, false);
  assert.equal('bot' in state, false);
});

test('turn alternates X to O to X on accepted moves', () => {
  const start = createLocalGame('Alice', 'Bob');

  const afterX = applyLocalMove(start, 0);
  assert.equal(afterX.board[0], 'X');
  assert.equal(afterX.turn, 'O');
  assert.equal(afterX.status, 'playing');
  assert.equal(afterX.result, null);

  const afterO = applyLocalMove(afterX, 1);
  assert.equal(afterO.board[1], 'O');
  assert.equal(afterO.turn, 'X');
  assert.equal(afterO.status, 'playing');
  assert.equal(afterO.result, null);
});

test('an X win finishes the game with X as the result', () => {
  const state = play(createLocalGame('Alice', 'Bob'), [0, 3, 1, 4, 2]);

  assert.equal(state.status, 'finished');
  assert.equal(state.result, 'X');
  assert.equal(winnerOf(state.board), 'X');
});

test('an O win finishes the game with O as the result', () => {
  const state = play(createLocalGame('Alice', 'Bob'), [0, 3, 1, 4, 6, 5]);

  assert.equal(state.status, 'finished');
  assert.equal(state.result, 'O');
  assert.equal(winnerOf(state.board), 'O');
});

test('a draw on a full board with no winner finishes as a draw', () => {
  const state = play(createLocalGame('Alice', 'Bob'), [0, 1, 2, 4, 3, 5, 7, 6, 8]);

  assert.equal(state.status, 'finished');
  assert.equal(state.result, 'draw');
  assert.equal(winnerOf(state.board), null);
  assert.equal(state.board.every((cell) => cell !== null), true);
});

test('a win on the last cell beats a draw', () => {
  const state = play(createLocalGame('Alice', 'Bob'), [0, 3, 1, 4, 5, 7, 6, 8, 2]);

  assert.equal(state.status, 'finished');
  assert.equal(state.result, 'X');
  assert.equal(winnerOf(state.board), 'X');
  assert.equal(state.board.every((cell) => cell !== null), true);
});

test('an occupied-cell move leaves board, turn, and result unchanged', () => {
  const start = play(createLocalGame('Alice', 'Bob'), [0]);
  const next = applyLocalMove(start, 0);

  assert.deepEqual(next, start);
  assert.equal(next.board[0], 'X');
  assert.equal(next.turn, 'O');
  assert.equal(next.result, null);
});

test('moves after a win leave the finished state unchanged', () => {
  const finished = play(createLocalGame('Alice', 'Bob'), [0, 3, 1, 4, 2]);
  assert.equal(finished.status, 'finished');

  const next = applyLocalMove(finished, 8);

  assert.deepEqual(next, finished);
  assert.equal(next.status, 'finished');
  assert.equal(next.result, 'X');
});

test('moves after a draw leave the finished state unchanged', () => {
  const finished = play(createLocalGame('Alice', 'Bob'), [0, 1, 2, 4, 3, 5, 7, 6, 8]);
  assert.equal(finished.status, 'finished');
  assert.equal(finished.result, 'draw');

  const next = applyLocalMove(finished, 0);

  assert.deepEqual(next, finished);
  assert.equal(next.status, 'finished');
  assert.equal(next.result, 'draw');
});

test('an invalid index leaves the state unchanged', () => {
  const start = play(createLocalGame('Alice', 'Bob'), [0]);

  for (const index of [-1, 9, 1.5, '4', Number.NaN, null, undefined]) {
    const next = applyLocalMove(start, index);
    assert.deepEqual(next, start, `index ${String(index)} should be rejected`);
  }
});

test('sameDeviceNames trims two custom names', () => {
  assert.deepEqual(sameDeviceNames('  Alice  ', '  Bob '), ['Alice', 'Bob']);
});

test('sameDeviceNames defaults a blank first field alone to Player 1', () => {
  assert.deepEqual(sameDeviceNames('', '  Bob '), ['Player 1', 'Bob']);
  assert.deepEqual(sameDeviceNames('   ', 'Bob'), ['Player 1', 'Bob']);
});

test('sameDeviceNames defaults a blank second field alone to Player 2', () => {
  assert.deepEqual(sameDeviceNames('  Alice  ', ''), ['Alice', 'Player 2']);
  assert.deepEqual(sameDeviceNames('Alice', ' \t\n '), ['Alice', 'Player 2']);
});

test('sameDeviceNames defaults both blank or whitespace-only fields', () => {
  assert.deepEqual(sameDeviceNames('', ''), ['Player 1', 'Player 2']);
  assert.deepEqual(sameDeviceNames('   ', ' \t\n '), ['Player 1', 'Player 2']);
});

test('sameDeviceNames counts non-string input as blank', () => {
  assert.deepEqual(sameDeviceNames(null, undefined), ['Player 1', 'Player 2']);
  assert.deepEqual(sameDeviceNames(42, '  Bob '), ['Player 1', 'Bob']);
  assert.deepEqual(sameDeviceNames('  Alice  ', null), ['Alice', 'Player 2']);
  assert.deepEqual(sameDeviceNames(undefined, false), ['Player 1', 'Player 2']);
  assert.deepEqual(sameDeviceNames({}, []), ['Player 1', 'Player 2']);
});

test('validateDisplayName still refuses blank names for online play', () => {
  for (const bad of ['', '   ', ' \t\n ', null, undefined, 42, false, {}, []]) {
    assert.equal(validateDisplayName(bad), null, String(bad));
  }
  assert.equal(validateDisplayName('  Alice  '), 'Alice');
  assert.equal(validateDisplayName('Bob'), 'Bob');
});

test('an accepted move leaves the prior state unchanged', () => {
  const start = createLocalGame('Alice', 'Bob');
  const boardBefore = [...start.board];

  const next = applyLocalMove(start, 4);

  assert.notEqual(next, start);
  assert.notEqual(next.board, start.board);
  assert.deepEqual(start.board, boardBefore);
  assert.equal(start.board[4], null);
  assert.equal(start.turn, 'X');
  assert.equal(start.status, 'playing');
  assert.equal(start.result, null);
  assert.equal(next.board[4], 'X');
});
