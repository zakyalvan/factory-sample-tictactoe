import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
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

// --- Group 3: same-device lobby panel, renderLocal and README ---

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

function between(js, start, end) {
  const i = js.indexOf(start);
  assert.notEqual(i, -1, `missing ${start}`);
  const j = js.indexOf(end, i);
  assert.notEqual(j, -1, `missing end marker ${end}`);
  return js.slice(i, j);
}

test('3.1 third lobby panel is a form.panel with two name inputs and Start game', async () => {
  const js = await read('../src/main.js');
  const panel = between(js, 'const localForm', 'const botForm');
  assert.match(panel, /el\('form', null, 'panel'\)/);
  assert.match(panel, /el\('h2', 'Play on the same device'\)/);
  const inputs = [...panel.matchAll(/el\('input', null, 'name-input'\)/g)];
  assert.equal(inputs.length, 2, 'two name-input fields');
  const placeholders = [...panel.matchAll(/placeholder = '([^']+)'/g)].map((m) => m[1]);
  assert.equal(placeholders.length, 2);
  assert.notEqual(placeholders[0], placeholders[1], 'distinct placeholders');
  const labels = [...panel.matchAll(/aria-label',\s*'([^']+)'/g)].map((m) => m[1]);
  assert.equal(labels.length, 2);
  assert.notEqual(labels[0], labels[1], 'distinct aria-labels');
  assert.match(labels[0], /first/i);
  assert.match(labels[1], /second/i);
  assert.match(panel, /el\('button', 'Start game', 'primary'\)/);
  assert.match(panel, /type = 'submit'/);
  assert.doesNotMatch(js, /innerHTML/);
  assert.match(js, /createElement/);
  assert.match(js, /textContent/);
});

test('3.1 local panel appended after create and join forms', async () => {
  const js = await read('../src/main.js');
  const append = js.slice(js.indexOf('lobby.append('));
  const call = append.slice(0, append.indexOf(')'));
  assert.match(call, /createForm/);
  assert.match(call, /joinForm/);
  assert.match(call, /localForm/);
  assert.ok(call.indexOf('createForm') < call.indexOf('joinForm'));
  assert.ok(call.indexOf('joinForm') < call.indexOf('localForm'));
  // Online bot panel still present.
  assert.match(js, /Play the bot/);
});

test('3.1 same-device submit is synchronous through sameDeviceNames', async () => {
  const js = await read('../src/main.js');
  const panel = between(js, 'const localForm', 'const botForm');
  assert.match(panel, /addEventListener\('submit',\s*\(ev\) => \{ ev\.preventDefault\(\);/);
  assert.doesNotMatch(panel, /async/);
  assert.doesNotMatch(panel, /fetch\(|postJson/);
  assert.match(panel, /sameDeviceNames\(/);
  assert.match(panel, /localGame = createLocalGame\(/);
  assert.match(panel, /lobby\.hidden = true/);
  assert.match(panel, /gameBox\.hidden = false/);
  assert.match(panel, /inviteBox\.replaceChildren\(\)/);
  assert.match(panel, /rematchBox\.replaceChildren\(\)/);
  assert.match(panel, /messageBox\.replaceChildren\(\)/);
  assert.match(panel, /renderLocal\(\)/);
  // No session creation, stream, post or storage on the local start path.
  assert.doesNotMatch(panel, /enterGame|startStream|postJson|EventSource|session\s*=|localStorage|sessionStorage/);
});

test('3.2 local state is in-memory beside session, enterGame clears it', async () => {
  const js = await read('../src/main.js');
  assert.match(js, /let localGame = null;/);
  const enter = between(js, 'function enterGame', 'async function handleCreate');
  assert.match(enter, /localGame = null/);
  // Online entry points unchanged.
  assert.match(enter, /session = \{/);
  assert.match(enter, /startStream\(/);
});

test('3.2 renderLocal reuses players/status/cells/result with no rematch', async () => {
  const js = await read('../src/main.js');
  const fn = between(js, 'function renderLocal', 'function startStream');
  assert.match(fn, /'player'/);
  assert.match(fn, /turnLabel\(localGame\)/);
  assert.match(fn, /el\('button', mark \?\? '', `cell/);
  assert.match(fn, /cell-x/);
  assert.match(fn, /cell-o/);
  assert.match(fn, /`Cell \$\{index \+ 1\}, \$\{mark \?\? 'empty'\}`/);
  assert.match(fn, /disabled = !isCellEnabled\(localGame, localGame\.turn, index\)/);
  assert.match(fn, /localGame = applyLocalMove\(localGame, index\); renderLocal\(\);/);
  assert.doesNotMatch(fn, /async/);
  assert.match(fn, /resultLabel\(localGame\)/);
  assert.match(fn, /'result-text'/);
  assert.match(fn, /status === 'finished'/);
  assert.match(fn, /rematchBox\.replaceChildren\(\)/);
  assert.doesNotMatch(fn, /Play again|rematch-btn|postJson|EventSource|enterGame|startStream/);
  // Imports wire the pure helpers into the browser path.
  assert.match(js, /import \{ createBoard, createLocalGame, applyLocalMove \}/);
});

test('3.3 no new ids in index.html and no style changes needed', async () => {
  const [html, css] = await Promise.all([read('../index.html'), read('../src/style.css')]);
  const ids = [...html.matchAll(/id="([^"]+)"/g)].map((m) => m[1]);
  assert.deepEqual([...ids].sort(), ['board', 'game', 'invite', 'lobby', 'message', 'players', 'rematch', 'result', 'status']);
  for (const sel of ['.panel', '.player', '.cell', '.cell-x', '.cell-o', '.result-text', '.primary', '.name-input', ':focus-visible']) {
    assert.ok(css.includes(sel), `style.css keeps ${sel}`);
  }
});

test('3.4 README briefly mentions same-device play, keeps create/join', async () => {
  const readme = await read('../README.md');
  assert.match(readme, /same device/i);
  assert.match(readme, /one screen/i);
  assert.match(readme, /Player 1/);
  assert.match(readme, /Player 2/);
  assert.match(readme, /no server/i);
  assert.match(readme, /no sign-in|no invite/i);
  assert.match(readme, /pnpm start/);
  assert.match(readme, /pnpm test/);
  assert.match(readme, /create/i);
  assert.match(readme, /join/i);
  assert.match(readme, /link|code/i);
  assert.doesNotMatch(readme, /shows an empty board/);
});
