import { randomBytes, randomInt } from 'node:crypto';
import { createBoard } from './src/board.js';

// Server-side room logic for invite games. This file lives at the project
// root, outside src/, so the static server never serves it. Rooms live only
// in this process's memory: a restart drops every game.
//
// Every operation is synchronous and returns a discriminated result:
//   { ok: true, ... }          on success (usually with a state snapshot)
//   { ok: false, error: kind } on failure, leaving all rooms unchanged
// Error kinds: 'invalid-name', 'not-found', 'full', 'forbidden',
// 'not-playing', 'out-of-turn', 'invalid-move', 'occupied'.

const CODE_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
const CODE_LENGTH = 6;

// The eight winning lines of the playable two-player game.
const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** code -> room. The room additionally holds the private per-seat tokens. */
const rooms = new Map();

function freshCode() {
  // Retry on collision so every live game has its own invite code.
  let code;
  do {
    code = '';
    for (let i = 0; i < CODE_LENGTH; i += 1) {
      code += CODE_ALPHABET[randomInt(CODE_ALPHABET.length)];
    }
  } while (rooms.has(code));
  return code;
}

function freshToken() {
  return randomBytes(32).toString('hex');
}

function trimmedName(name) {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return trimmed === '' ? null : trimmed;
}

function normalizeCode(code) {
  if (typeof code !== 'string') return null;
  const normalized = code.trim().toUpperCase();
  return normalized === '' ? null : normalized;
}

/** Public snapshot of a room: everything a client renders, never tokens. */
function snapshot(room) {
  return {
    code: room.code,
    host: { ...room.host },
    guest: room.guest === null ? null : { ...room.guest },
    board: [...room.board],
    turn: room.turn,
    status: room.status,
    result: room.result,
    rematch: { ...room.rematch },
  };
}

function failure(error) {
  return { ok: false, error };
}

/** The mark ('X'/'O') owning a token in a room, or null if it owns neither seat. */
function markForToken(room, token) {
  if (typeof token !== 'string' || token === '') return null;
  if (token === room.hostToken) return 'X';
  if (room.guest !== null && token === room.guestToken) return 'O';
  return null;
}

/**
 * Create a game for a host (mark X, moves first).
 * -> { ok: true, code, mark: 'X', token, state } | { ok: false, error: 'invalid-name' }
 */
export function createRoom(name) {
  const displayName = trimmedName(name);
  if (displayName === null) return failure('invalid-name');

  const code = freshCode();
  const room = {
    code,
    host: { name: displayName, mark: 'X' },
    guest: null,
    hostToken: freshToken(),
    guestToken: null,
    board: createBoard(),
    turn: 'X',
    status: 'waiting',
    result: null,
    rematch: { X: false, O: false },
  };
  rooms.set(code, room);

  return { ok: true, code, mark: 'X', token: room.hostToken, state: snapshot(room) };
}

/**
 * Join a waiting game as guest O. The lookup, full check, and seat
 * assignment happen synchronously with no await in between, so two
 * simultaneous joins cannot both take the guest seat.
 * -> { ok: true, code, mark: 'O', token, state }
 *  | { ok: false, error: 'invalid-name' | 'not-found' | 'full' }
 */
export function joinRoom(code, name) {
  const displayName = trimmedName(name);
  if (displayName === null) return failure('invalid-name');

  const room = rooms.get(normalizeCode(code));
  if (room === undefined) return failure('not-found');
  if (room.guest !== null) return failure('full');

  room.guest = { name: displayName, mark: 'O' };
  room.guestToken = freshToken();
  room.status = 'playing';
  room.turn = 'X';

  return { ok: true, code: room.code, mark: 'O', token: room.guestToken, state: snapshot(room) };
}

/**
 * Validate a per-seat token for a room without changing it (for the SSE
 * stream). -> { ok: true, mark, state }
 * | { ok: false, error: 'not-found' | 'forbidden' }
 */
export function seatForToken(code, token) {
  const room = rooms.get(normalizeCode(code));
  if (room === undefined) return failure('not-found');
  const mark = markForToken(room, token);
  if (mark === null) return failure('forbidden');
  return { ok: true, mark, state: snapshot(room) };
}

/** Current snapshot of a room. -> { ok: true, state } | { ok: false, error: 'not-found' } */
export function getRoomState(code) {
  const room = rooms.get(normalizeCode(code));
  if (room === undefined) return failure('not-found');
  return { ok: true, state: snapshot(room) };
}

function winnerOf(board) {
  for (const [a, b, c] of WINNING_LINES) {
    if (board[a] !== null && board[a] === board[b] && board[b] === board[c]) {
      return board[a];
    }
  }
  return null;
}

/**
 * Submit a move for the seat owning `token`. The mark is derived from the
 * token, never trusted from the caller. Checks run in order: seat token,
 * playing state, turn, index range, empty cell. Any failure leaves the
 * board and turn unchanged.
 * -> { ok: true, state } | { ok: false, error }
 */
export function makeMove(code, token, index) {
  const room = rooms.get(normalizeCode(code));
  const mark = room === undefined ? null : markForToken(room, token);
  if (mark === null) return failure('forbidden');
  if (room.status !== 'playing') return failure('not-playing');
  if (room.turn !== mark) return failure('out-of-turn');
  if (!Number.isInteger(index) || index < 0 || index > 8) return failure('invalid-move');
  if (room.board[index] !== null) return failure('occupied');

  room.board[index] = mark;
  const winner = winnerOf(room.board);
  if (winner !== null) {
    room.status = 'finished';
    room.result = winner;
  } else if (room.board.every((cell) => cell !== null)) {
    room.status = 'finished';
    room.result = 'draw';
  } else {
    room.turn = mark === 'X' ? 'O' : 'X';
  }

  return { ok: true, state: snapshot(room) };
}

/**
 * Record a seat's agreement to a rematch, only from a finished game.
 * The same room resets (fresh board, result and agreements cleared,
 * host X to move, same players and code) only once both seats agree.
 * -> { ok: true, state } | { ok: false, error: 'forbidden' | 'not-playing' }
 */
export function rematch(code, token) {
  const room = rooms.get(normalizeCode(code));
  const mark = room === undefined ? null : markForToken(room, token);
  if (mark === null) return failure('forbidden');
  if (room.status !== 'finished') return failure('not-playing');

  room.rematch[mark] = true;

  if (room.rematch.X && room.rematch.O) {
    room.board = createBoard();
    room.result = null;
    room.rematch = { X: false, O: false };
    room.turn = 'X';
    room.status = 'playing';
  }

  return { ok: true, state: snapshot(room) };
}
