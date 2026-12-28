import { describe, expect, it } from 'vitest';
import { createBoard } from '../src/game';

describe('createBoard', () => {
  it('a new board has nine empty cells', () => {
    expect(createBoard()).toEqual([null, null, null, null, null, null, null, null, null]);
  });

  it('each new board is its own copy', () => {
    const first = createBoard();
    first[0] = 'X';

    expect(createBoard()[0]).toBeNull();
  });
});
