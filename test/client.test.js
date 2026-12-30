import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  buildInviteLink,
  errorMessageFor,
  isCellEnabled,
  readJoinCode,
  resultLabel,
  turnLabel,
  validateDisplayName,
} from '../src/main.js';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

test('3.1 invite link uses location origin + /?join=CODE', () => {
  assert.equal(buildInviteLink('http://example.test:3000', 'ABC123'), 'http://example.test:3000/?join=ABC123');
  assert.equal(buildInviteLink('https://play.example', 'XYZ9'), 'https://play.example/?join=XYZ9');
});

test('3.2 readJoinCode prefills from ?join= and ignores missing', () => {
  assert.equal(readJoinCode('?join=ABC123'), 'ABC123');
  assert.equal(readJoinCode('?join=abc123'), 'ABC123');
  assert.equal(readJoinCode('?join=%20ABC123%20'), 'ABC123');
  assert.equal(readJoinCode(''), null);
  assert.equal(readJoinCode('?other=1'), null);
  assert.equal(readJoinCode('?join='), null);
});

test('3.1/3.2 empty or whitespace name is refused, valid name trimmed', () => {
  for (const bad of ['', '   ', '\t\n', null, undefined, 42]) {
    assert.equal(validateDisplayName(bad), null, String(bad));
  }
  assert.equal(validateDisplayName('  Alice '), 'Alice');
});

test('3.2 mapped messages for not-found, already full, invalid name', () => {
  assert.match(errorMessageFor('not-found').toLowerCase(), /not found/);
  assert.match(errorMessageFor('full').toLowerCase(), /already full/);
  assert.match(errorMessageFor('invalid-name').toLowerCase(), /display name/);
  assert.ok(errorMessageFor('not-found').length > 0);
  assert.ok(errorMessageFor('something-else').length > 0);
});

test('1.1 invalid-bot message mentions easy/hard and X or O', () => {
  const message = errorMessageFor('invalid-bot');
  assert.equal(message, 'Choose easy or hard and X or O, then try again.');
  assert.ok(message.length > 0);
  assert.match(message.toLowerCase(), /easy/);
  assert.match(message.toLowerCase(), /hard/);
  assert.match(message, /X or O/);
  assert.equal(errorMessageFor('something-else'), 'Something went wrong. Please try again.');
});

const playing = { status: 'playing', turn: 'X', result: null, board: Array(9).fill(null),
  host: { name: 'Alice', mark: 'X' }, guest: { name: 'Bob', mark: 'O' } };

test('3.3 turn + result labels name both players', () => {
  assert.match(turnLabel(playing), /Alice/); assert.match(turnLabel(playing), /X/);
  assert.match(turnLabel({ ...playing, turn: 'O' }), /Bob/);
  const won = { ...playing, status: 'finished', result: 'X' };
  assert.match(resultLabel(won), /Alice/); assert.match(resultLabel(won), /win|won/i);
  const wonO = { ...playing, status: 'finished', result: 'O' };
  assert.match(resultLabel(wonO), /Bob/);
  assert.match(resultLabel({ ...playing, status: 'finished', result: 'draw' }), /draw/i);
  assert.equal(resultLabel(playing), '');
});

test('3.3 cells enabled only on this player turn and empty', () => {
  assert.equal(isCellEnabled(playing, 'X', 0), true);
  assert.equal(isCellEnabled(playing, 'O', 0), false);
  assert.equal(isCellEnabled({ ...playing, status: 'waiting', guest: null }, 'X', 0), false);
  assert.equal(isCellEnabled({ ...playing, status: 'finished', result: 'X' }, 'X', 0), false);
  const occ = { ...playing, turn: 'O', board: ['X', null, null, null, null, null, null, null, null] };
  assert.equal(isCellEnabled(occ, 'O', 0), false);
  assert.equal(isCellEnabled(occ, 'O', 1), true);
});

test('3.1-3.3 static bot-room presentation in render', async () => {
  const js = await read('../src/main.js');
  assert.match(js, /state\.bot/);
  assert.match(js, /state\.bot\.difficulty/);
  assert.match(js, /const isBot = Boolean\(state\.bot && state\.bot\.difficulty\);/);
  assert.match(js, /Bot \(/);
  assert.match(js, /`Bot \(\$\{state\.bot\.difficulty\}\) \(\$\{botMark\}\)`/);
  assert.match(js, /Play again/);
  assert.match(js, /el\('button', 'Play again', 'rematch-btn'\)/);
});

test('3.1-3.4 static client uses SSE, moves/rematch posts, no innerHTML', async () => {
  const [html, js, css] = await Promise.all([read('../index.html'), read('../src/main.js'), read('../src/style.css')]);
  for (const id of ['lobby', 'invite', 'game', 'players', 'status', 'board', 'result', 'rematch', 'message']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.doesNotMatch(js, /innerHTML/);
  assert.match(js, /createElement/); assert.match(js, /textContent/);
  assert.match(js, /EventSource/); assert.match(js, /events\?token=/);
  assert.match(js, /\/moves/); assert.match(js, /\/rematch/);
  assert.match(js, /clipboard/); // copy affordance
  assert.match(css, /\.cell/);
  assert.match(css, /\.choices\s*\{/);
  assert.match(css, /\.choices\s+legend\s*\{/);
  assert.match(css, /\.choices\s+label\s*\{/);
});

test('1.2/1.3 static Play-the-bot panel and post shape', async () => {
  const js = await read('../src/main.js');
  assert.match(js, /Play the bot/);
  assert.match(js, /opponent: 'bot'/);
  assert.match(js, /bot-difficulty/);
  assert.match(js, /bot-mark/);
  assert.match(js, /Your display name/);
  assert.match(js, /Difficulty/);
  assert.match(js, /Your mark/);
  assert.match(js, /createTextNode/);
  assert.match(js, /handleBot/);
  assert.match(js, /fieldset/);
  assert.match(js, /legend/);
  assert.match(js, /checked/);
  assert.match(js, /handleCreate/);
  assert.doesNotMatch(js, /innerHTML/);
});

test('3.5 README describes create/join and run commands, no stale lines', async () => {
  const readme = await read('../README.md');
  assert.doesNotMatch(readme, /shows an empty board/);
  assert.doesNotMatch(readme, /127\.0\.0\.1:3000/);
  assert.doesNotMatch(readme, /localhost:3000/);
  assert.match(readme, /pnpm start/); assert.match(readme, /pnpm test/);
  assert.match(readme, /create/i); assert.match(readme, /join/i);
  assert.match(readme, /link|code/i);
});
