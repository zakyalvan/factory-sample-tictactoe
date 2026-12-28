import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRoom, getRoomState, joinRoom, makeMove, rematch } from '../rooms.js';

function playingGame() {
  const host = createRoom('Alice');
  assert.equal(host.ok, true);
  const guest = joinRoom(host.code, 'Bob');
  assert.equal(guest.ok, true);
  return { code: host.code, hostToken: host.token, guestToken: guest.token };
}

// --- 1.1 create / join ---

test('creation: host is X with trimmed name, guest null, waiting, empty board', () => {
  const result = createRoom('  Alice  ');
  assert.equal(result.ok, true);
  assert.equal(result.mark, 'X');
  assert.equal(typeof result.token, 'string');
  assert.ok(result.token.length > 0);
  assert.match(result.code, /^[A-Z0-9]{4,8}$/);

  const state = getRoomState(result.code);
  assert.equal(state.ok, true);
  assert.deepEqual(state.state.host, { name: 'Alice', mark: 'X' });
  assert.equal(state.state.guest, null);
  assert.equal(state.state.status, 'waiting');
  assert.deepEqual(state.state.board, Array(9).fill(null));
  assert.equal(state.state.result, null);
});

test('separate games have separate codes', () => {
  const a = createRoom('Alice');
  const b = createRoom('Bob');
  assert.equal(a.ok, true);
  assert.equal(b.ok, true);
  assert.notEqual(a.code, b.code);
});

test('join as guest O starts play with host to move', () => {
  const host = createRoom('Alice');
  assert.equal(host.ok, true);
  const guest = joinRoom(host.code, '  Bob ');
  assert.equal(guest.ok, true);
  assert.equal(guest.mark, 'O');
  assert.equal(typeof guest.token, 'string');
  assert.ok(guest.token.length > 0);
  assert.notEqual(guest.token, host.token);

  const state = getRoomState(host.code).state;
  assert.deepEqual(state.guest, { name: 'Bob', mark: 'O' });
  assert.equal(state.status, 'playing');
  assert.equal(state.turn, 'X');
});

test('empty-name refusal on create and join', () => {
  for (const name of ['', '   ', null, undefined, 42]) {
    const created = createRoom(name);
    assert.equal(created.ok, false, String(name));
    assert.equal(created.error, 'invalid-name');
  }
  const host = createRoom('Alice');
  for (const name of ['', '   ']) {
    const joined = joinRoom(host.code, name);
    assert.equal(joined.ok, false);
    assert.equal(joined.error, 'invalid-name');
  }
  // Host room still waiting, no guest sneaked in.
  assert.equal(getRoomState(host.code).state.guest, null);
});

test('unknown code join is not-found', () => {
  // A code that cannot be a live room in this module instance is
  // covered by using a long random-looking string no room uses;
  // also assert state lookup agrees.
  const missing = joinRoom('ZZZZZZ-NOPE-404', 'Bob');
  assert.equal(missing.ok, false);
  assert.equal(missing.error, 'not-found');

  const state = getRoomState('ZZZZZZ-NOPE-404');
  assert.equal(state.ok, false);
  assert.equal(state.error, 'not-found');
});

test('full game refuses a third joiner and keeps players unchanged', () => {
  const { code } = playingGame();
  const third = joinRoom(code, 'Carol');
  assert.equal(third.ok, false);
  assert.equal(third.error, 'full');
  assert.deepEqual(getRoomState(code).state.guest, { name: 'Bob', mark: 'O' });
});

// --- 1.2 move validation / game end ---

test('accepted move places the mark and passes the turn', () => {
  const { code, hostToken, guestToken } = playingGame();
  const first = makeMove(code, hostToken, 0);
  assert.equal(first.ok, true);
  assert.equal(first.state.board[0], 'X');
  assert.equal(first.state.turn, 'O');
  assert.equal(first.state.status, 'playing');

  const second = makeMove(code, guestToken, 4);
  assert.equal(second.ok, true);
  assert.equal(second.state.board[4], 'O');
  assert.equal(second.state.turn, 'X');
});

test('forbidden: unknown token is rejected, board and turn unchanged', () => {
  const { code } = playingGame();
  const result = makeMove(code, 'not-a-real-token', 0);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'forbidden');
  const state = getRoomState(code).state;
  assert.deepEqual(state.board, Array(9).fill(null));
  assert.equal(state.turn, 'X');
});

test('forbidden: missing room is rejected', () => {
  const result = makeMove('ZZZZZZ-NOPE-404', 'whatever', 0);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'forbidden');
});

test('not-playing: move while waiting is rejected', () => {
  const host = createRoom('Alice');
  const result = makeMove(host.code, host.token, 0);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'not-playing');
  assert.deepEqual(getRoomState(host.code).state.board, Array(9).fill(null));
});

test('not-playing: move after finished is rejected', () => {
  const { code, hostToken, guestToken } = playingGame();
  // X wins top row: X0 O3 X1 O4 X2
  makeMove(code, hostToken, 0);
  makeMove(code, guestToken, 3);
  makeMove(code, hostToken, 1);
  makeMove(code, guestToken, 4);
  const win = makeMove(code, hostToken, 2);
  assert.equal(win.ok, true);

  const after = makeMove(code, guestToken, 5);
  assert.equal(after.ok, false);
  assert.equal(after.error, 'not-playing');
});

test('out-of-turn: guest cannot move first, board and turn unchanged', () => {
  const { code, guestToken } = playingGame();
  const result = makeMove(code, guestToken, 0);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'out-of-turn');
  const state = getRoomState(code).state;
  assert.deepEqual(state.board, Array(9).fill(null));
  assert.equal(state.turn, 'X');
});

test('invalid-move: non-integer or out-of-range index is rejected', () => {
  const { code, hostToken } = playingGame();
  for (const index of [-1, 9, 100, 1.5, '0', null, undefined, NaN]) {
    const result = makeMove(code, hostToken, index);
    assert.equal(result.ok, false, String(index));
    assert.equal(result.error, 'invalid-move', String(index));
  }
  const state = getRoomState(code).state;
  assert.deepEqual(state.board, Array(9).fill(null));
  assert.equal(state.turn, 'X');
});

test('occupied: move into a filled cell is rejected, board and turn unchanged', () => {
  const { code, hostToken, guestToken } = playingGame();
  assert.equal(makeMove(code, hostToken, 0).ok, true);
  const result = makeMove(code, guestToken, 0);
  assert.equal(result.ok, false);
  assert.equal(result.error, 'occupied');
  const state = getRoomState(code).state;
  assert.equal(state.board[0], 'X');
  assert.equal(state.turn, 'O');
});

test('win ends the game with the winner as result', () => {
  const { code, hostToken, guestToken } = playingGame();
  makeMove(code, hostToken, 0);
  makeMove(code, guestToken, 3);
  makeMove(code, hostToken, 1);
  makeMove(code, guestToken, 4);
  const win = makeMove(code, hostToken, 2);
  assert.equal(win.ok, true);
  assert.equal(win.state.status, 'finished');
  assert.equal(win.state.result, 'X');

  const state = getRoomState(code).state;
  assert.equal(state.status, 'finished');
  assert.equal(state.result, 'X');
});

test('draw ends the game when the board fills with no winner', () => {
  const { code, hostToken, guestToken } = playingGame();
  // X O X / X O O / O X X  — classic draw, no line either side before fill.
  const moves = [
    [hostToken, 0], [guestToken, 1], [hostToken, 2],
    [guestToken, 4], [hostToken, 3], [guestToken, 5],
    [hostToken, 7], [guestToken, 6], [hostToken, 8],
  ];
  let last;
  for (const [token, index] of moves) {
    last = makeMove(code, token, index);
    assert.equal(last.ok, true, `move ${index}`);
  }
  assert.equal(last.state.status, 'finished');
  assert.equal(last.state.result, 'draw');
});

// --- 1.3 rematch ---

test('one rematch agreement alone changes nothing about the finished game', () => {
  const { code, hostToken, guestToken } = playingGame();
  makeMove(code, hostToken, 0);
  makeMove(code, guestToken, 3);
  makeMove(code, hostToken, 1);
  makeMove(code, guestToken, 4);
  makeMove(code, hostToken, 2); // X wins

  const agreed = rematch(code, hostToken);
  assert.equal(agreed.ok, true);

  const state = getRoomState(code).state;
  assert.equal(state.status, 'finished');
  assert.equal(state.result, 'X');
  assert.equal(state.board[0], 'X');
  // Agreement is visible in the snapshot for the seat that agreed.
  assert.equal(state.rematch.X, true);
  assert.equal(state.rematch.O, false);
});

test('both rematch agreements reset the same room with host to move', () => {
  const { code, hostToken, guestToken } = playingGame();
  makeMove(code, hostToken, 0);
  makeMove(code, guestToken, 3);
  makeMove(code, hostToken, 1);
  makeMove(code, guestToken, 4);
  makeMove(code, hostToken, 2); // X wins

  assert.equal(rematch(code, hostToken).ok, true);
  const reset = rematch(code, guestToken);
  assert.equal(reset.ok, true);

  const state = getRoomState(code).state;
  assert.equal(state.code, code);
  assert.equal(state.status, 'playing');
  assert.deepEqual(state.board, Array(9).fill(null));
  assert.equal(state.result, null);
  assert.equal(state.turn, 'X');
  assert.deepEqual(state.host, { name: 'Alice', mark: 'X' });
  assert.deepEqual(state.guest, { name: 'Bob', mark: 'O' });
  assert.deepEqual(state.rematch, { X: false, O: false });

  // The rematch is playable: host can move first again.
  assert.equal(makeMove(code, hostToken, 4).ok, true);
});

test('rematch is only from finished and only for a valid seat', () => {
  const { code, hostToken } = playingGame();
  // Still playing.
  const early = rematch(code, hostToken);
  assert.equal(early.ok, false);
  assert.equal(early.error, 'not-playing');

  // Unknown token.
  const forged = rematch(code, 'not-a-real-token');
  assert.equal(forged.ok, false);
  assert.equal(forged.error, 'forbidden');

  // Waiting room.
  const waiting = createRoom('Alice');
  const waitingResult = rematch(waiting.code, waiting.token);
  assert.equal(waitingResult.ok, false);
  assert.equal(waitingResult.error, 'not-playing');
});
