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
