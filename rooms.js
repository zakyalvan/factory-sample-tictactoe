import { randomBytes, randomInt } from 'node:crypto';
import { createBoard } from './src/board.js';

// Server-side room logic for invite games. This file lives at the project
// root, outside src/, so the static server never serves it. Rooms live only
// in this process's memory: a restart drops every game.
//
// Every operation is synchronous and returns a discriminated result:
//   { ok: true, ... }          on success (usually with a state snapshot)
//   { ok: false, error: kind } on failure, leaving all rooms unchanged
// Error kinds: 'invalid-name', 'invalid-bot', 'not-found', 'full', 'forbidden',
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
    bot: room.botDifficulty ? { difficulty: room.botDifficulty } : null,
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

/** The bot's mark in a bot room, or null for a friend room. Stored on the room at creation so a person named 'Bot' can never confuse seat detection. */
function botMarkOf(room) {
  return room.botMark ?? null;
}

function botTokenOf(room) {
  return botMarkOf(room) === 'X' ? room.hostToken : room.guestToken;
}

/**
 * Create a game against the server bot as the second seat.
 * -> { ok: true, code, mark, token, state }
 *  | { ok: false, error: 'invalid-name' | 'invalid-bot' }
 * Only the person's token is returned; the bot token stays private.
 */
export function createBotRoom(name, difficulty, personMark) {
  const displayName = trimmedName(name);
  if (displayName === null) return failure('invalid-name');
  if ((difficulty !== 'easy' && difficulty !== 'hard') || (personMark !== 'X' && personMark !== 'O')) {
    return failure('invalid-bot');
  }

  const code = freshCode();
  const personIsX = personMark === 'X';
  const room = {
    code,
    host: personIsX ? { name: displayName, mark: 'X' } : { name: 'Bot', mark: 'X' },
    guest: personIsX ? { name: 'Bot', mark: 'O' } : { name: displayName, mark: 'O' },
    hostToken: freshToken(),
    guestToken: freshToken(),
    board: createBoard(),
    turn: 'X',
    status: 'playing',
    result: null,
    rematch: { X: false, O: false },
    botDifficulty: difficulty,
    botMark: personIsX ? 'O' : 'X',
  };
  rooms.set(code, room);

  if (!personIsX) {
    const idx = chooseBotMove(room);
    if (idx !== null) applyMove(room, 'X', idx);
  }

  const token = personIsX ? room.hostToken : room.guestToken;
  return { ok: true, code, mark: personMark, token, state: snapshot(room) };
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
 * One shared move-application path for person and bot moves. `mark` is
 * derived by the caller from the mover's seat token (the person's token
 * for a person, the room-private bot token for the bot); this helper
 * re-checks the seat's mark against the room, then runs the existing
 * checks in order: forbidden, not-playing, out-of-turn, invalid-move,
 * occupied. On success it places the mark and applies win/draw/turn
 * handling via winnerOf over WINNING_LINES. Returns {ok:true} or a
 * failure result; a failure leaves board and turn unchanged.
 */
function applyMove(room, mark, index) {
  if (mark === null || room === undefined) return failure('forbidden');
  // Seat check: the mark must own a seat in this room. For person moves
  // makeMove already derived it from the token; for bot moves the bot
  // seat exists by construction. A bogus mark can never pass here.
  const seatMark = mark === 'X' ? room.host?.mark : room.guest?.mark;
  if (seatMark !== mark) return failure('forbidden');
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
  return { ok: true };
}

function emptyCells(board) {
  const out = [];
  for (let i = 0; i < 9; i += 1) if (board[i] === null) out.push(i);
  return out;
}

/** Would placing `mark` at `index` complete a winning line? */
function completesLine(board, mark, index) {
  const copy = [...board];
  copy[index] = mark;
  return winnerOf(copy) === mark;
}

function chooseEasyMove(board, botMark) {
  const empties = emptyCells(board);
  if (empties.length === 0) return null;
  const personMark = botMark === 'X' ? 'O' : 'X';
  for (const i of empties) if (completesLine(board, botMark, i)) return i;
  for (const i of empties) if (completesLine(board, personMark, i)) return i;
  return empties[randomInt(empties.length)];
}

function minimaxScore(board, botMark, toMove) {
  const winner = winnerOf(board);
  if (winner === botMark) return 1;
  if (winner !== null) return -1;
  const empties = emptyCells(board);
  if (empties.length === 0) return 0;
  if (toMove === botMark) {
    let best = -Infinity;
    for (const i of empties) {
      board[i] = botMark;
      const s = minimaxScore(board, botMark, botMark === 'X' ? 'O' : 'X');
      board[i] = null;
      if (s > best) best = s;
    }
    return best;
  }
  let best = Infinity;
  for (const i of empties) {
    board[i] = toMove;
    const s = minimaxScore(board, botMark, botMark);
    board[i] = null;
    if (s < best) best = s;
  }
  return best;
}

function chooseHardMove(board, botMark) {
  const empties = emptyCells(board);
  if (empties.length === 0) return null;
  const personMark = botMark === 'X' ? 'O' : 'X';
  const copy = [...board];
  let bestScore = -Infinity;
  let bestIndex = empties[0];
  for (const i of empties) {
    copy[i] = botMark;
    const score = minimaxScore(copy, botMark, personMark);
    copy[i] = null;
    if (score > bestScore) { bestScore = score; bestIndex = i; }
  }
  return bestIndex;
}

/** Internal chooser selected by the room's stored difficulty. */
function chooseBotMove(room) {
  const botMark = botMarkOf(room);
  if (botMark === null) return null;
  if (room.botDifficulty === 'easy') return chooseEasyMove(room.board, botMark);
  return chooseHardMove(room.board, botMark);
}

/** Bot turn trigger: if playing and bot to move, apply one bot move. */
function maybeBotMove(room) {
  if (!room.botDifficulty) return;
  if (room.status !== 'playing') return;
  const botMark = botMarkOf(room);
  if (room.turn !== botMark) return;
  const index = chooseBotMove(room);
  if (index === null) return;
  // Derive through the token slot as a person move would (internal).
  const mark = markForToken(room, botTokenOf(room));
  applyMove(room, mark, index);
}

/**
 * Submit a move for the seat owning `token`. The mark is derived from the
 * token, never trusted from the caller. Checks run in order: seat token,
 * playing state, turn, index range, empty cell. Any failure leaves the
 * board and turn unchanged and triggers no bot move. After an accepted
 * person move in a bot room, the bot reply is applied synchronously
 * before returning, so the returned state already contains it.
 * -> { ok: true, state } | { ok: false, error }
 */
export function makeMove(code, token, index) {
  const room = rooms.get(normalizeCode(code));
  const mark = room === undefined ? null : markForToken(room, token);
  if (mark === null) return failure('forbidden');

  const applied = applyMove(room, mark, index);
  if (!applied.ok) return applied;

  maybeBotMove(room);
  return { ok: true, state: snapshot(room) };
}

/** Fresh board for a rematch in the same room: seats, code and stored bot difficulty are untouched. */
function resetRoomForRematch(room) {
  room.board = createBoard();
  room.result = null;
  room.rematch = { X: false, O: false };
  room.turn = 'X';
  room.status = 'playing';
}

/**
 * Rematch, only from a finished game. Friend rooms reset the same room
 * (fresh board, result and agreements cleared, host X to move, same
 * players and code) only once both seats agree. A bot room resets
 * immediately on the person's single call, with the bot opening move
 * applied in the same operation when the person is O.
 * -> { ok: true, state } | { ok: false, error: 'forbidden' | 'not-playing' }
 */
export function rematch(code, token) {
  const room = rooms.get(normalizeCode(code));
  const mark = room === undefined ? null : markForToken(room, token);
  if (mark === null) return failure('forbidden');
  if (room.status !== 'finished') return failure('not-playing');

  if (room.botDifficulty) {
    resetRoomForRematch(room);
    maybeBotMove(room);
  } else {
    room.rematch[mark] = true;

    if (room.rematch.X && room.rematch.O) {
      resetRoomForRematch(room);
    }
  }

  return { ok: true, state: snapshot(room) };
}
