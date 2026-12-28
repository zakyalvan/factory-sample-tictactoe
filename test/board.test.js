import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBoard } from '../src/board.js';

test('a new board has nine empty cells', () => {
  assert.deepEqual(createBoard(), [null, null, null, null, null, null, null, null, null]);
});

test('each new board is its own copy', () => {
  const first = createBoard();
  first[0] = 'X';

  assert.equal(createBoard()[0], null);
});
