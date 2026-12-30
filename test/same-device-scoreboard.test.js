import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';
import {
  applyFinishedResult,
  createSameDeviceSeries,
  keepOrResetSeries,
  playAgain,
  placeSameDeviceMark,
  resetSameDeviceSeries,
  scoreboardTallies,
  winnerOf,
} from '../src/main.js';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

test('1.2/1.5 created series starts all tallies zero with countedResult null', () => {
  const series = createSameDeviceSeries('Alice', 'Bob');
  assert.deepEqual(
    { firstName: series.firstName, secondName: series.secondName,
      firstWins: series.firstWins, secondWins: series.secondWins,
      draws: series.draws, countedResult: series.countedResult },
    { firstName: 'Alice', secondName: 'Bob', firstWins: 0, secondWins: 0, draws: 0, countedResult: null },
  );
  assert.deepEqual(scoreboardTallies(series), { firstWins: 0, secondWins: 0, draws: 0 });
});

test('1.2/1.5 X win increments only first tally, O only second, draw only draws', () => {
  assert.deepEqual(
    scoreboardTallies(applyFinishedResult(createSameDeviceSeries('A', 'B'), 'X')),
    { firstWins: 1, secondWins: 0, draws: 0 },
  );
  assert.deepEqual(
    scoreboardTallies(applyFinishedResult(createSameDeviceSeries('A', 'B'), 'O')),
    { firstWins: 0, secondWins: 1, draws: 0 },
  );
  assert.deepEqual(
    scoreboardTallies(applyFinishedResult(createSameDeviceSeries('A', 'B'), 'draw')),
    { firstWins: 0, secondWins: 0, draws: 1 },
  );
});

test('1.3/1.5 applying a finished result twice never recounts', () => {
  const series = createSameDeviceSeries('A', 'B');
  assert.deepEqual(scoreboardTallies(applyFinishedResult(series, 'X')), { firstWins: 1, secondWins: 0, draws: 0 });
  assert.deepEqual(scoreboardTallies(applyFinishedResult(series, 'X')), { firstWins: 1, secondWins: 0, draws: 0 });
  // A render-like re-application of the same finished result also no-ops.
  assert.deepEqual(scoreboardTallies(applyFinishedResult(series, 'O')), { firstWins: 1, secondWins: 0, draws: 0 });
  assert.equal(series.countedResult, 'X');
});

test('1.3/1.5 unfinished result increments nothing', () => {
  const series = createSameDeviceSeries('A', 'B');
  for (const result of [null, undefined, '', 'playing']) {
    assert.deepEqual(scoreboardTallies(applyFinishedResult(series, result)), { firstWins: 0, secondWins: 0, draws: 0 }, String(result));
  }
  assert.equal(series.countedResult, null);
});

test('1.3/1.5 move handler counts on playing->finished only, render path never counts', () => {
  // X completes top row.
  const game = { board: Array(9).fill(null), turn: 'X', status: 'playing', result: null, series: createSameDeviceSeries('A', 'B') };
  for (const index of [0, 3, 1, 4]) assert.equal(placeSameDeviceMark(game, index), true);
  assert.equal(game.status, 'playing');
  assert.deepEqual(scoreboardTallies(game.series), { firstWins: 0, secondWins: 0, draws: 0 });
  assert.equal(placeSameDeviceMark(game, 2), true);
  assert.equal(game.status, 'finished');
  assert.equal(game.result, 'X');
  assert.deepEqual(scoreboardTallies(game.series), { firstWins: 1, secondWins: 0, draws: 0 });
  // Occupied / finished moves are rejected and add nothing.
  assert.equal(placeSameDeviceMark(game, 5), false);
  assert.deepEqual(scoreboardTallies(game.series), { firstWins: 1, secondWins: 0, draws: 0 });
  // O wins a fresh game.
  const g2 = { board: Array(9).fill(null), turn: 'X', status: 'playing', result: null, series: createSameDeviceSeries('A', 'B') };
  for (const index of [3, 0, 4, 1, 8, 2]) placeSameDeviceMark(g2, index);
  assert.equal(g2.result, 'O');
  assert.deepEqual(scoreboardTallies(g2.series), { firstWins: 0, secondWins: 1, draws: 0 });
  // Draw game.
  const g3 = { board: Array(9).fill(null), turn: 'X', status: 'playing', result: null, series: createSameDeviceSeries('A', 'B') };
  for (const index of [0, 1, 2, 4, 3, 5, 7, 6, 8]) placeSameDeviceMark(g3, index);
  assert.equal(g3.result, 'draw');
  assert.deepEqual(scoreboardTallies(g3.series), { firstWins: 0, secondWins: 0, draws: 1 });
  assert.equal(winnerOf(['X', 'X', 'X', null, null, null, null, null, null]), 'X');
  assert.equal(winnerOf(Array(9).fill(null)), null);
});

test('1.3/1.5 Play again clears countedResult and board but never tallies or recreates series', () => {
  const series = createSameDeviceSeries('Alice', 'Bob');
  const game = { board: Array(9).fill(null), turn: 'X', status: 'playing', result: null, series };
  for (const index of [0, 3, 1, 4, 2]) placeSameDeviceMark(game, index);
  assert.deepEqual(scoreboardTallies(series), { firstWins: 1, secondWins: 0, draws: 0 });
  const before = series;
  playAgain(game);
  assert.equal(game.series, before);
  assert.deepEqual(game.board, Array(9).fill(null));
  assert.equal(game.turn, 'X');
  assert.equal(game.status, 'playing');
  assert.equal(game.result, null);
  assert.equal(series.countedResult, null);
  assert.deepEqual(scoreboardTallies(series), { firstWins: 1, secondWins: 0, draws: 0 });
  // The following finished game increments exactly once more.
  for (const index of [0, 3, 1, 4, 2]) placeSameDeviceMark(game, index);
  assert.deepEqual(scoreboardTallies(series), { firstWins: 2, secondWins: 0, draws: 0 });
  assert.deepEqual(scoreboardTallies(applyFinishedResult(series, 'X')), { firstWins: 2, secondWins: 0, draws: 0 });
});

test('1.4/1.5 unchanged pair keeps tallies, changed pair resets, mode-exit zeroes and clears pair', () => {
  const series = createSameDeviceSeries('Alice', 'Bob');
  applyFinishedResult(series, 'X');
  applyFinishedResult(series, 'O'); // no-op: same game already counted
  const kept = keepOrResetSeries(series, 'Alice', 'Bob');
  assert.equal(kept, series);
  assert.deepEqual(scoreboardTallies(series), { firstWins: 1, secondWins: 0, draws: 0 });

  const changed = keepOrResetSeries(series, 'Alice', 'Carol');
  assert.notEqual(changed, series);
  assert.deepEqual(
    { firstName: changed.firstName, secondName: changed.secondName, ...scoreboardTallies(changed), countedResult: changed.countedResult },
    { firstName: 'Alice', secondName: 'Carol', firstWins: 0, secondWins: 0, draws: 0, countedResult: null },
  );
  // Starting from no series also yields fresh zeros.
  assert.deepEqual(scoreboardTallies(keepOrResetSeries(null, 'Alice', 'Bob')), { firstWins: 0, secondWins: 0, draws: 0 });

  const exited = resetSameDeviceSeries(series);
  assert.deepEqual(scoreboardTallies(exited), { firstWins: 0, secondWins: 0, draws: 0 });
  assert.equal(exited.firstName, null);
  assert.equal(exited.secondName, null);
  assert.equal(exited.countedResult, null);
});

test('1.1/1.5 static: page-memory series next to session, counting only in local handler, no persistence', async () => {
  const js = await read('../src/main.js');
  assert.match(js, /let sameDeviceSeries = createSameDeviceSeries\(null, null\);/);
  assert.match(js, /let session = null;/);
  assert.ok(js.indexOf('let session = null;') < js.indexOf('let sameDeviceSeries ='));
  assert.match(js, /function handleSameDeviceCell\(index\)/);
  assert.match(js, /applyFinishedResult\(game\.series, game\.result\)/);
  assert.match(js, /function renderSameDevice\(\)/);
  // The same-device render must contain no counting call.
  const renderSection = js.slice(js.indexOf('function renderSameDevice()'), js.indexOf('function startStream'));
  assert.ok(renderSection.length > 0, 'renderSameDevice section exists');
  assert.doesNotMatch(renderSection, /applyFinishedResult|placeSameDeviceMark/);
  // Leaving for lobby / another mode zeroes the series.
  assert.match(js, /function leaveSameDevice\(\)/);
  assert.match(js, /sameDeviceSeries = resetSameDeviceSeries\(sameDeviceSeries\);/);
  assert.doesNotMatch(js, /localStorage|sessionStorage|document\.cookie/);
  assert.doesNotMatch(js, /innerHTML/);
});

// --- Group 2: Play again, scoreboard view and styling ---

test('2.3 Play again after X win, O win and draw: fresh board, first person X to move, names/marks/tallies unchanged', () => {
  const finishes = [
    { moves: [0, 3, 1, 4, 2], result: 'X', tallies: { firstWins: 1, secondWins: 0, draws: 0 } },
    { moves: [3, 0, 4, 1, 8, 2], result: 'O', tallies: { firstWins: 0, secondWins: 1, draws: 0 } },
    { moves: [0, 1, 2, 4, 3, 5, 7, 6, 8], result: 'draw', tallies: { firstWins: 0, secondWins: 0, draws: 1 } },
  ];
  for (const { moves, result, tallies } of finishes) {
    const series = createSameDeviceSeries('Alice', 'Bob');
    const game = { board: Array(9).fill(null), turn: 'X', status: 'playing', result: null, series };
    for (const index of moves) placeSameDeviceMark(game, index);
    assert.equal(game.status, 'finished', result);
    assert.equal(game.result, result);
    assert.deepEqual(scoreboardTallies(series), tallies, result);
    playAgain(game);
    assert.deepEqual(game.board, Array(9).fill(null), result);
    assert.equal(game.turn, 'X', `${result}: first person (X) moves first, no alternation`);
    assert.equal(game.status, 'playing', result);
    assert.equal(game.result, null, result);
    assert.equal(game.series, series, result);
    assert.equal(series.firstName, 'Alice', result);
    assert.equal(series.secondName, 'Bob', result);
    assert.equal(series.countedResult, null, result);
    assert.deepEqual(scoreboardTallies(series), tallies, `${result}: Play again never recounts or resets`);
  }
});

test('2.1/2.5 static: #scoreboard sits inside #game and every existing id is preserved', async () => {
  const html = await read('../index.html');
  for (const id of ['lobby', 'invite', 'game', 'players', 'status', 'board', 'result', 'rematch', 'message']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  const gameStart = html.indexOf('id="game"');
  const scoreboardAt = html.indexOf('id="scoreboard"');
  const gameEnd = html.indexOf('</section>', gameStart);
  assert.ok(gameStart !== -1 && scoreboardAt !== -1 && gameEnd !== -1, '#game and #scoreboard exist');
  assert.ok(gameStart < scoreboardAt && scoreboardAt < gameEnd, '#scoreboard is inside #game');
  assert.equal((html.match(/id="scoreboard"/g) ?? []).length, 1, 'exactly one #scoreboard container');
});

test('2.2/2.5 static: same-device render shows one finished-only Play again button and the three scoreboard entries', async () => {
  const js = await read('../src/main.js');
  assert.doesNotMatch(js, /innerHTML/);
  assert.match(js, /document\.querySelector\('#scoreboard'\)/);
  assert.match(js, /document\.createElement/);
  assert.match(js, /textContent/);
  const section = js.slice(js.indexOf('function renderSameDevice()'), js.indexOf('function startStream'));
  assert.ok(section.length > 0, 'renderSameDevice section exists');
  // Exactly one Play again button, a native button via el, only when finished.
  assert.equal((section.match(/'Play again'/g) ?? []).length, 1, 'exactly one Play again button');
  assert.match(section, /el\('button', 'Play again', 'play-again-btn'\)/);
  assert.match(section, /againBtn\.type = 'button'/);
  assert.match(section, /againBtn\.addEventListener\('click', \(\) => handleSameDevicePlayAgain\(\)\)/);
  const guardAt = section.indexOf("game.status === 'finished'");
  const buttonAt = section.indexOf("'Play again'");
  assert.ok(guardAt !== -1 && buttonAt > guardAt, 'Play again is rendered only in the finished branch, never while in progress');
  // Scoreboard: shown, filled from effective names and tallies, three entries only.
  assert.match(section, /scoreboardBox\.replaceChildren\(/);
  assert.match(section, /scoreboardBox\.hidden = false/);
  assert.match(section, /scoreboardTallies\(game\.series\)/);
  assert.match(section, /game\.series\.firstName/);
  assert.match(section, /game\.series\.secondName/);
  assert.match(section, /tallies\.firstWins/);
  assert.match(section, /tallies\.secondWins/);
  assert.match(section, /tallies\.draws/);
  assert.equal((section.match(/'scoreboard-entry'/g) ?? []).length, 3,
    'scoreboard has exactly the first wins, second wins and draws entries');
  // Rendering only displays; it never counts (counting stays in the move handler).
  assert.doesNotMatch(section, /applyFinishedResult|placeSameDeviceMark/);
});

test('2.2/2.5 static: online/bot render leaves the scoreboard empty and hidden', async () => {
  const js = await read('../src/main.js');
  const online = js.slice(js.indexOf('function render(state)'), js.indexOf('function startSameDevice'));
  assert.ok(online.length > 0, 'online render section exists');
  assert.match(online, /scoreboardBox\.replaceChildren\(\)/);
  assert.match(online, /scoreboardBox\.hidden = true/);
  assert.doesNotMatch(online, /scoreboard-entry/);
  assert.doesNotMatch(online, /handleSameDevicePlayAgain/);
});

test('2.3/2.5 static: Play again handler is purely local — no server call, seat token or online rematch', async () => {
  const js = await read('../src/main.js');
  const start = js.indexOf('function handleSameDevicePlayAgain()');
  assert.ok(start !== -1, 'handleSameDevicePlayAgain exists');
  const handler = js.slice(start, js.indexOf('function renderSameDevice', start));
  assert.match(handler, /playAgain\(sameDeviceGame\)/);
  assert.match(handler, /renderSameDevice\(\)/);
  assert.doesNotMatch(handler, /fetch|postJson|session|startStream|token|rematch/i);
  // And playAgain itself resets via a fresh board with X to move.
  const pure = js.slice(js.indexOf('export function playAgain(game)'), js.indexOf('// --- DOM wiring'));
  assert.match(pure, /createBoard\(\)/);
  assert.match(pure, /game\.turn = 'X'/);
  assert.match(pure, /game\.result = null/);
  assert.match(pure, /countedResult = null/);
  assert.doesNotMatch(pure, /fetch|postJson|session|startStream|token|rematch/i);
});

test('2.4/2.5 static: scoreboard and Play again are styled with palette variables under the single focus rule', async () => {
  const css = await read('../src/style.css');
  const ruleBody = (selector) => {
    const m = new RegExp(`${selector}\\s*\\{([^}]*)\\}`).exec(css);
    assert.ok(m, `stylesheet has a ${selector} rule`);
    return m[1];
  };
  const container = ruleBody('#scoreboard');
  assert.match(container, /var\(--(?:surface|tile)\)/, '#scoreboard background uses a palette variable');
  assert.match(container, /var\(--text\)/, '#scoreboard text uses the text variable');
  assert.match(container, /var\(--border\)/, '#scoreboard border uses the border variable');
  const entries = ruleBody('\\.scoreboard-entry');
  assert.match(entries, /var\(--(?:surface|tile)\)/, '.scoreboard-entry background uses a palette variable');
  assert.match(entries, /var\(--text\)/, '.scoreboard-entry text uses the text variable');
  assert.match(entries, /var\(--border\)/, '.scoreboard-entry border uses the border variable');
  const button = ruleBody('\\.play-again-btn');
  // Consistent with .rematch-btn / .primary: filled with its border variable.
  assert.match(button, /background:\s*var\(--(?:rematch|primary)\)/, '.play-again-btn fill uses a button variable');
  assert.match(button, /color:\s*var\(--(?:rematch-text|primary-text)\)/, '.play-again-btn text uses the matching text variable');
  assert.match(button, /border:[^;]*var\(--(?:rematch|primary)\)/, '.play-again-btn border matches its fill');
  for (const [label, body] of [['#scoreboard', container], ['.scoreboard-entry', entries], ['.play-again-btn', button]]) {
    assert.doesNotMatch(body, /#[0-9a-fA-F]{3,8}\b|rgba?\(|hsla?\(/, `${label} has no hard-coded colours`);
  }
  // No new focus rule: the one existing :focus-visible rule covers native buttons.
  assert.equal((css.match(/:focus-visible[^{]*\{/g) ?? []).length, 1, 'exactly one :focus-visible rule');
  assert.match(css, /button:focus-visible/);
  const focusAt = css.indexOf(':focus-visible');
  const focusBody = css.slice(css.lastIndexOf('{', focusAt), css.indexOf('}', focusAt));
  assert.match(focusBody, /var\(--focus-ring\)/);
  assert.doesNotMatch(css, /\.play-again-btn:focus-visible|#scoreboard:focus-visible/);
});
