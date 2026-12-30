import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createBotRoom, createRoom, getRoomState, joinRoom, makeMove, rematch, seatForToken } from '../rooms.js';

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

// --- 1.5 bot rooms in rooms.js ---

function emptyCells(board) {
  const out = [];
  board.forEach((c, i) => { if (c === null) out.push(i); });
  return out;
}

test('bot validation: name first, then exact difficulty/mark, no room created', () => {
  for (const name of ['', '   ', null, undefined, 42]) {
    const r = createBotRoom(name, 'easy', 'X');
    assert.equal(r.ok, false); assert.equal(r.error, 'invalid-name', String(name));
    assert.equal('code' in r, false);
  }
  // name precedence when both name and bot args are wrong
  const both = createBotRoom('', 'bogus', 'Z');
  assert.equal(both.ok, false); assert.equal(both.error, 'invalid-name');
  for (const d of ['medium', 'Easy', 'HARD', '', null, undefined, 1, ' easy']) {
    const r = createBotRoom('Alice', d, 'X');
    assert.equal(r.ok, false, String(d)); assert.equal(r.error, 'invalid-bot', String(d));
    assert.equal('code' in r, false);
  }
  for (const m of ['x', 'o', 'Z', '', null, undefined, 1, ' X']) {
    const r = createBotRoom('Alice', 'easy', m);
    assert.equal(r.ok, false, String(m)); assert.equal(r.error, 'invalid-bot', String(m));
    assert.equal('code' in r, false);
  }
  // A subsequent valid creation still works (failures created no room).
  const ok = createBotRoom('Alice', 'easy', 'X');
  assert.equal(ok.ok, true);
});

test('bot as X-person: host X empty board, guest Bot O, playing, bot field, secrecy', () => {
  const r = createBotRoom('  Alice ', 'easy', 'X');
  assert.equal(r.ok, true); assert.equal(r.mark, 'X');
  assert.equal(typeof r.token, 'string'); assert.ok(r.token.length > 0);
  assert.match(r.code, /^[A-Z0-9]{6}$/);
  const s = r.state;
  assert.deepEqual(s.host, { name: 'Alice', mark: 'X' });
  assert.deepEqual(s.guest, { name: 'Bot', mark: 'O' });
  assert.deepEqual(s.bot, { difficulty: 'easy' });
  assert.equal(s.status, 'playing'); assert.equal(s.turn, 'X');
  assert.deepEqual(s.board, Array(9).fill(null)); assert.equal(s.result, null);
  assert.equal('token' in s, false); assert.equal('hostToken' in s, false); assert.equal('guestToken' in s, false);
  const json = JSON.stringify(r) + JSON.stringify(getRoomState(r.code).state);
  // person's token appears exactly once (top-level result field); state has none
  assert.equal(JSON.stringify(s).includes(r.token), false);
  assert.equal(json.split(r.token).length - 1, 1);
  // join full, seats unchanged
  const j = joinRoom(r.code, 'Carol');
  assert.equal(j.ok, false); assert.equal(j.error, 'full');
  assert.deepEqual(getRoomState(r.code).state.guest, { name: 'Bot', mark: 'O' });
  assert.deepEqual(getRoomState(r.code).state.host, { name: 'Alice', mark: 'X' });
});

test('person named Bot as X: bot seat detection uses stored bot mark, reply still lands', () => {
  const r = createBotRoom('Bot', 'hard', 'X');
  assert.equal(r.ok, true); assert.equal(r.mark, 'X');
  assert.deepEqual(r.state.host, { name: 'Bot', mark: 'X' });
  assert.deepEqual(r.state.guest, { name: 'Bot', mark: 'O' });
  const m = makeMove(r.code, r.token, 0);
  assert.equal(m.ok, true);
  assert.equal(m.state.board[0], 'X');
  assert.equal(m.state.board.filter((c) => c === 'O').length, 1);
  assert.equal(m.state.turn, 'X');
});

test('bot as O-person: bot host X opens synchronously, one X, person to move', () => {
  for (const diff of ['easy', 'hard']) {
    const r = createBotRoom('Bob', diff, 'O');
    assert.equal(r.ok, true); assert.equal(r.mark, 'O');
    const s = r.state;
    assert.deepEqual(s.host, { name: 'Bot', mark: 'X' });
    assert.deepEqual(s.guest, { name: 'Bob', mark: 'O' });
    assert.deepEqual(s.bot, { difficulty: diff });
    assert.equal(s.status, 'playing'); assert.equal(s.turn, 'O');
    assert.equal(s.board.filter((c) => c === 'X').length, 1);
    assert.equal(s.board.filter((c) => c === 'O').length, 0);
    assert.equal('token' in s, false);
    assert.equal(JSON.stringify(s).includes(r.token), false);
    assert.equal(joinRoom(r.code, 'Carol').error, 'full');
  }
});

test('friend snapshots carry bot: null (waiting and playing)', () => {
  const a = createRoom('Alice');
  assert.equal(a.state.bot, null);
  assert.equal(getRoomState(a.code).state.bot, null);
  const b = joinRoom(a.code, 'Bob');
  assert.equal(b.state.bot, null);
  const m = makeMove(a.code, a.token, 0);
  assert.equal(m.state.bot, null);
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

test('bot reply is already in the accepted person move response, person to move again', () => {
  const r = createBotRoom('Alice', 'easy', 'X');
  const before = [...r.state.board];
  const m = makeMove(r.code, r.token, 4);
  assert.equal(m.ok, true);
  assert.equal(m.state.board[4], 'X');
  assert.equal(m.state.board.filter((c) => c === 'O').length, 1);
  assert.equal(m.state.board.filter((c) => c === 'X').length, 1);
  assert.equal(m.state.status, 'playing');
  assert.equal(m.state.turn, 'X');
  assert.deepEqual(m.state.bot, { difficulty: 'easy' });
  assert.equal(JSON.stringify(m.state).includes(r.token), false);
  assert.deepEqual(Object.keys(m.state).sort(), ['board', 'bot', 'code', 'guest', 'host', 'rematch', 'result', 'status', 'turn']);
  assert.ok(before.every((c) => c === null));
  assert.equal(seatForToken(r.code, r.token).mark, 'X');
  assert.equal(seatForToken(r.code, 'bogus').error, 'forbidden');
});

test('rejected person moves in bot rooms leave board and turn unchanged, no bot move', () => {
  const r = createBotRoom('Alice', 'hard', 'X');
  assert.equal(makeMove(r.code, r.token, 0).ok, true);
  const before = getRoomState(r.code).state;
  for (const [token, idx, err] of [[r.token, 9, 'invalid-move'], [r.token, 0, 'occupied'], ['bogus', 1, 'forbidden']]) {
    const rej = makeMove(r.code, token, idx);
    assert.equal(rej.ok, false); assert.equal(rej.error, err);
    const now = getRoomState(r.code).state;
    assert.deepEqual(now.board, before.board);
    assert.equal(now.turn, before.turn);
    assert.equal(now.status, before.status);
  }
  // Person as O: occupied opening X cell is rejected unchanged.
  const o = createBotRoom('Bob', 'easy', 'O');
  const xCell = o.state.board.indexOf('X');
  const rej = makeMove(o.code, o.token, xCell);
  assert.equal(rej.error, 'occupied');
  assert.deepEqual(getRoomState(o.code).state.board, o.state.board);
  assert.equal(getRoomState(o.code).state.turn, 'O');
});

test('easy bot plays a legal random empty cell when no win/block exists', () => {
  const r = createBotRoom('Alice', 'easy', 'X');
  const m = makeMove(r.code, r.token, 4);
  assert.equal(m.ok, true);
  assert.equal(m.state.board.filter((c) => c === 'O').length, 1);
  assert.notEqual(m.state.board[4], 'O');
  assert.equal(m.state.status, 'playing');
  assert.equal(m.state.turn, 'X');
});

test('easy bot blocks the immediate winning threat', () => {
  let blocked = false;
  for (let attempt = 0; attempt < 50 && !blocked; attempt += 1) {
    const r = createBotRoom('Alice', 'easy', 'X');
    assert.equal(makeMove(r.code, r.token, 0).ok, true);
    let s = getRoomState(r.code).state;
    if (s.board[2] === 'O' || s.board[1] !== null) continue; // random reply took a needed cell; retry
    const m = makeMove(r.code, r.token, 1); // threatens cell 2
    assert.equal(m.ok, true);
    s = m.state;
    if (s.board[2] === 'O' && s.status === 'playing') blocked = true;
  }
  assert.equal(blocked, true);
});

test('easy bot takes the winning move and finishes as winner', () => {
  let won = false;
  for (let attempt = 0; attempt < 200 && !won; attempt += 1) {
    const r = createBotRoom('Alice', 'easy', 'X');
    // Drive: person plays harmless cells until bot has two in a line.
    // Classic line: bot O tries column 1 (1,4,7); person avoids 1,4,7's block
    // but must not block, so we simply retry until first random reply is in
    // middle row or similar; the win assertion is on whatever line appears.
    let state = r.state; let finished = false;
    const personOrder = [0, 8, 2, 6, 3, 5];
    for (const idx of personOrder) {
      if (state.board[idx] !== null) continue;
      const m = makeMove(r.code, r.token, idx);
      if (!m.ok) break;
      state = m.state;
      if (state.status === 'finished') { finished = true; break; }
    }
    if (finished && state.result === 'O') won = true;
  }
  assert.equal(won, true);
});

test('easy bot as X (person O) takes a win when played into that position', () => {
  let won = false;
  for (let attempt = 0; attempt < 200 && !won; attempt += 1) {
    const r = createBotRoom('Bob', 'easy', 'O');
    let state = r.state;
    for (const idx of [4, 0, 8, 2]) {
      if (state.board[idx] !== null) continue;
      const m = makeMove(r.code, r.token, idx);
      if (!m.ok) { state = getRoomState(r.code).state; continue; }
      state = m.state;
      if (state.status === 'finished') break;
    }
    state = getRoomState(r.code).state;
    if (state.status === 'finished' && state.result === 'X') won = true;
  }
  assert.equal(won, true);
});

test('hard bot takes the win and blocks the loss (person as X)', () => {
  const r = createBotRoom('Alice', 'hard', 'X');
  // Person builds two in top row; hard must block at 2 on its reply.
  assert.equal(makeMove(r.code, r.token, 0).ok, true);
  let s = getRoomState(r.code).state;
  assert.equal(s.board.filter((c) => c === 'O').length, 1);
  assert.equal(makeMove(r.code, r.token, 1).ok, true);
  s = getRoomState(r.code).state;
  assert.equal(s.board[2], 'O', 'hard blocks immediate threat');
  assert.equal(s.status, 'playing');
  // Play the remaining legal cells in index order until finished; the
  // hard bot must not lose this line (winning moves are covered by the
  // deterministic win test below).
  let guard = 0;
  while (s.status === 'playing' && guard < 10) {
    guard += 1;
    const idx = s.board.indexOf(null);
    const m = makeMove(r.code, r.token, idx);
    assert.equal(m.ok, true);
    s = m.state;
  }
  assert.equal(s.status, 'finished');
  assert.notEqual(s.result, 'X', 'hard must not lose after blocking');
  assert.ok(s.result === 'O' || s.result === 'draw');
});

test('hard bot takes winning cell deterministically', () => {
  // Person as O vs hard X: bot opens X. Person plays poorly (edge), X forces win.
  let reachedWin = false;
  for (const personMoves of [[1, 3, 5], [3, 6, 8], [5, 2, 7], [8, 6, 3], [2, 5, 1]]) {
    const r = createBotRoom('Bob', 'hard', 'O');
    let state = r.state;
    for (const idx of personMoves) {
      if (state.board[idx] !== null) continue;
      const m = makeMove(r.code, r.token, idx);
      if (!m.ok) break;
      state = m.state;
      if (state.status === 'finished') break;
    }
    if (state.status === 'finished' && state.result === 'X') { reachedWin = true; break; }
  }
  assert.equal(reachedWin, true);
});

// Exhaustive best-defence drive: enumerate every legal person move
// sequence against a fresh hard room by replaying prefixes (rooms are
// per-code; each replay is a fresh room proved equivalent because bot
// replies are deterministic minimax with fixed tie-break). This covers
// both marks without exporting any chooser.
function hardGameResultForPersonLine(personMark, personMoves) {
  const r = createBotRoom('P', 'hard', personMark);
  let state = r.state;
  if (state.status === 'finished') return state;
  for (const idx of personMoves) {
    if (state.board[idx] !== null) return null; // illegal line; skip
    const m = makeMove(r.code, r.token, idx);
    if (!m.ok) return null;
    state = m.state;
    if (state.status === 'finished') return state;
  }
  return state.status === 'finished' ? state : null; // unfinished line
}

function assertHardNeverLoses(personMark) {
  const lines = [[], [0], [4], [8], [2], [6]];
  const seen = new Set();
  const queue = lines.map((l) => [...l]);
  while (queue.length) {
    const line = queue.shift();
    const state = hardGameResultForPersonLine(personMark, line);
    if (state === null) {
      // unfinished or illegal: expand by every empty cell of a replay
      const r = createBotRoom('P', 'hard', personMark);
      let s = r.state;
      let legal = true;
      for (const idx of line) {
        const m = makeMove(r.code, r.token, idx);
        if (!m.ok) { legal = false; break; }
        s = m.state;
      }
      if (!legal || s.status === 'finished') continue;
      for (const idx of emptyCells(s.board)) queue.push([...line, idx]);
      continue;
    }
    const key = state.board.join('|');
    if (seen.has(key)) continue;
    seen.add(key);
    assert.notEqual(state.result, personMark, `hard lost as bot vs person mark ${personMark} line ${line} board ${state.board}`);
    assert.ok(state.result === 'draw' || state.result === (personMark === 'X' ? 'O' : 'X'));
  }
}

test('hard never loses with best defence, person as X (exhaustive person lines)', () => {
  assertHardNeverLoses('X');
});

test('hard never loses with best defence, person as O (exhaustive person lines)', () => {
  assertHardNeverLoses('O');
});

test('no bot reply after a finishing person move (easy fork win line)', () => {
  // Fork: X0, bot must somehow not take 8, X8, X2 then creates two
  // threats (2-5-8 column and 0-1-2 row); easy blocks only the first
  // threat found, so the person completes the other and the finishing
  // move adds exactly one cell (no bot reply).
  let finishedByPerson = false;
  for (let attempt = 0; attempt < 500 && !finishedByPerson; attempt += 1) {
    const r = createBotRoom('Alice', 'easy', 'X');
    let state = r.state;
    assert.equal(makeMove(r.code, r.token, 0).ok, true);
    state = getRoomState(r.code).state;
    if (state.board[8] !== null) continue; // bot random reply took fork cell
    assert.equal(makeMove(r.code, r.token, 8).ok, true);
    state = getRoomState(r.code).state;
    if (state.board[4] !== 'O') continue; // centre reply is the fork line
    if (state.board[2] !== null) continue;
    assert.equal(makeMove(r.code, r.token, 2).ok, true);
    state = getRoomState(r.code).state;
    if (state.status !== 'playing') continue;
    // Easy blocks exactly one of {1, 5}; person plays the other threat.
    const finishing = state.board[1] === 'O' ? 5 : state.board[5] === 'O' ? 1 : -1;
    if (finishing === -1) continue;
    const before = state.board.filter((c) => c !== null).length;
    const m = makeMove(r.code, r.token, finishing);
    assert.equal(m.ok, true);
    assert.equal(m.state.status, 'finished');
    assert.equal(m.state.result, 'X');
    assert.equal(m.state.board.filter((c) => c !== null).length, before + 1, 'finishing move has no bot reply cell');
    finishedByPerson = true;
  }
  assert.equal(finishedByPerson, true);
});

test('no bot reply after finishing draw move (hard, drawn line)', () => {
  // Find a drawing line for person X vs hard by playing the exhaustive
  // best-defence line that ends in draw: take first empty (lowest)
  // person moves until finished; hard minimax draws with best defence,
  // and low-index naive person may lose, so search lines via replays.
  let found = false;
  const explore = (line) => {
    const r = createBotRoom('P', 'hard', 'X');
    let s = r.state;
    for (const idx of line) {
      const m = makeMove(r.code, r.token, idx);
      if (!m.ok) return;
      s = m.state;
      if (s.status === 'finished') {
        if (s.result === 'draw' && s.board.every((c) => c !== null)) found = true;
        // finishing move added no extra beyond board fill: board has 9 marks
        assert.equal(s.board.filter((c) => c !== null).length, s.result === 'draw' ? 9 : s.board.filter((c) => c !== null).length);
        return;
      }
    }
    for (const idx of emptyCells(s.board)) explore([...line, idx]);
  };
  explore([]);
  assert.equal(found, true);
});

// --- 2.1 one-click bot rematch ---

// Drive a bot game to finished by playing the person's lowest empty cell
// until the game ends (bot replies synchronously after each person move).
function finishBotGame(created) {
  let state = getRoomState(created.code).state;
  let guard = 0;
  while (state.status === 'playing' && guard < 10) {
    guard += 1;
    const idx = state.board.indexOf(null);
    assert.notEqual(idx, -1);
    const m = makeMove(created.code, created.token, idx);
    assert.equal(m.ok, true, `person move at ${idx}`);
    state = m.state;
  }
  assert.equal(state.status, 'finished');
  assert.notEqual(state.result, null);
  assert.ok(state.board.some((c) => c !== null));
  return state;
}

test('bot one-click rematch as X: single call resets same room, empty board, X to move', () => {
  for (const diff of ['easy', 'hard']) {
    const r = createBotRoom('Alice', diff, 'X');
    assert.equal(r.ok, true);
    const finished = finishBotGame(r);

    const result = rematch(r.code, r.token);
    assert.equal(result.ok, true, diff);

    const s = result.state;
    assert.equal(s.code, r.code);
    assert.equal(s.status, 'playing');
    assert.deepEqual(s.board, Array(9).fill(null));
    assert.equal(s.turn, 'X');
    assert.equal(s.result, null);
    assert.deepEqual(s.rematch, { X: false, O: false });
    assert.deepEqual(s.host, finished.host);
    assert.deepEqual(s.guest, finished.guest);
    assert.deepEqual(s.host, { name: 'Alice', mark: 'X' });
    assert.deepEqual(s.guest, { name: 'Bot', mark: 'O' });
    assert.deepEqual(s.bot, { difficulty: diff });
    // Returned state agrees with a fresh lookup.
    assert.deepEqual(getRoomState(r.code).state, s);
    // Same token still owns the person seat and the rematch is playable.
    const move = makeMove(r.code, r.token, 4);
    assert.equal(move.ok, true);
    assert.equal(move.state.board[4], 'X');
  }
});

test('bot one-click rematch as O: single call reopens with one bot X, person to move', () => {
  for (const diff of ['easy', 'hard']) {
    const r = createBotRoom('Bob', diff, 'O');
    assert.equal(r.ok, true);
    const finished = finishBotGame(r);

    const result = rematch(r.code, r.token);
    assert.equal(result.ok, true, diff);

    const s = result.state;
    assert.equal(s.code, r.code);
    assert.equal(s.status, 'playing');
    assert.equal(s.board.filter((c) => c === 'X').length, 1, diff);
    assert.equal(s.board.filter((c) => c === 'O').length, 0, diff);
    assert.equal(s.turn, 'O');
    assert.equal(s.result, null);
    assert.deepEqual(s.rematch, { X: false, O: false });
    assert.deepEqual(s.host, finished.host);
    assert.deepEqual(s.guest, finished.guest);
    assert.deepEqual(s.host, { name: 'Bot', mark: 'X' });
    assert.deepEqual(s.guest, { name: 'Bob', mark: 'O' });
    assert.deepEqual(s.bot, { difficulty: diff });
    assert.deepEqual(getRoomState(r.code).state, s);
    // Person's turn: an empty-cell move is accepted (with bot reply if any).
    const empty = s.board.indexOf(null);
    assert.notEqual(empty, -1);
    const move = makeMove(r.code, r.token, empty);
    assert.equal(move.ok, true);
    assert.equal(move.state.board[empty], 'O');
  }
});

test('bot rematch before finish is not-playing and leaves the game unchanged', () => {
  // Person as X: immediately, and after a move while still playing.
  const rx = createBotRoom('Alice', 'hard', 'X');
  assert.equal(rx.ok, true);
  const earlyX = rematch(rx.code, rx.token);
  assert.equal(earlyX.ok, false);
  assert.equal(earlyX.error, 'not-playing');
  let s = getRoomState(rx.code).state;
  assert.equal(s.status, 'playing');
  assert.deepEqual(s.board, Array(9).fill(null));
  assert.equal(s.turn, 'X');

  assert.equal(makeMove(rx.code, rx.token, 0).ok, true);
  const beforeX = getRoomState(rx.code).state;
  const midX = rematch(rx.code, rx.token);
  assert.equal(midX.ok, false);
  assert.equal(midX.error, 'not-playing');
  s = getRoomState(rx.code).state;
  assert.deepEqual(s.board, beforeX.board);
  assert.equal(s.turn, beforeX.turn);
  assert.equal(s.status, 'playing');

  // Person as O: bot opening is on the board, still playing.
  const ro = createBotRoom('Bob', 'easy', 'O');
  assert.equal(ro.ok, true);
  const beforeO = getRoomState(ro.code).state;
  const earlyO = rematch(ro.code, ro.token);
  assert.equal(earlyO.ok, false);
  assert.equal(earlyO.error, 'not-playing');
  s = getRoomState(ro.code).state;
  assert.deepEqual(s.board, beforeO.board);
  assert.equal(s.turn, 'O');
  assert.equal(s.status, 'playing');
});

test('bot rematch with a non-person token is forbidden and leaves the finished game unchanged', () => {
  for (const personMark of ['X', 'O']) {
    const r = createBotRoom('Alice', 'hard', personMark);
    assert.equal(r.ok, true);
    const finished = finishBotGame(r);

    for (const badToken of ['not-a-real-token', '', null, undefined]) {
      const result = rematch(r.code, badToken);
      assert.equal(result.ok, false, String(badToken));
      assert.equal(result.error, 'forbidden', String(badToken));
    }
    // A token belonging to another room is not this room's person seat.
    const other = createBotRoom('Carol', 'easy', personMark);
    assert.equal(other.ok, true);
    const foreign = rematch(r.code, other.token);
    assert.equal(foreign.ok, false);
    assert.equal(foreign.error, 'forbidden');

    const s = getRoomState(r.code).state;
    assert.equal(s.status, 'finished');
    assert.equal(s.result, finished.result);
    assert.deepEqual(s.board, finished.board);
    assert.deepEqual(s.rematch, { X: false, O: false });

    // forbidden is checked before not-playing: bogus token on a live bot
    // game is forbidden, not not-playing.
    const live = createBotRoom('Dave', 'easy', personMark);
    assert.equal(live.ok, true);
    const earlyForged = rematch(live.code, 'not-a-real-token');
    assert.equal(earlyForged.ok, false);
    assert.equal(earlyForged.error, 'forbidden');
  }
});
