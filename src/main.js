import { createBoard } from './board.js';

// --- Pure helpers (tested without a browser, exported at the bottom) ---

export function validateDisplayName(name) {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return trimmed === '' ? null : trimmed;
}

export function buildInviteLink(origin, code) {
  return `${origin}/?join=${code}`;
}

export function readJoinCode(search) {
  if (typeof search !== 'string' || search === '') return null;
  let value = null;
  try { value = new URLSearchParams(search).get('join'); } catch { return null; }
  if (!value) return null;
  const code = value.trim().toUpperCase();
  return code === '' ? null : code;
}

export function errorMessageFor(kind) {
  switch (kind) {
    case 'not-found': return 'Game not found. Check the code or link and try again.';
    case 'full': return 'This game is already full.';
    case 'invalid-name': return 'Please enter a display name.';
    case 'occupied': return 'That cell is already taken.';
    case 'out-of-turn': return "It is not your turn yet.";
    case 'not-playing': return 'The game is not in play right now.';
    case 'forbidden': return 'You are not a player in this game.';
    case 'invalid-bot': return 'Choose easy or hard and X or O, then try again.';
    default: return 'Something went wrong. Please try again.';
  }
}

function playerNameFor(state, mark) {
  const p = mark === 'X' ? state.host : state.guest;
  return p && p.name ? p.name : mark;
}

export function turnLabel(state) {
  if (!state || state.status !== 'playing') return '';
  return `${playerNameFor(state, state.turn)} (${state.turn}) to move`;
}

export function resultLabel(state) {
  if (!state || state.status !== 'finished' || !state.result) return '';
  if (state.result === 'draw') return 'It is a draw.';
  return `${playerNameFor(state, state.result)} (${state.result}) wins!`;
}

export function isCellEnabled(state, myMark, index) {
  if (!state || !myMark) return false;
  if (state.status !== 'playing') return false;
  if (state.turn !== myMark) return false;
  const board = state.board || createBoard();
  return board[index] === null || board[index] === undefined;
}

// --- Same-device series scoreboard (page memory only) ---
// One series object holds the pair of effective names, the three tallies and
// the current game's counted result. Counting happens only on the
// playing-to-finished transition in the local move handler (placeSameDeviceMark),
// never during render.

const WINNING_LINES = [
  [0, 1, 2], [3, 4, 5], [6, 7, 8],
  [0, 3, 6], [1, 4, 7], [2, 5, 8],
  [0, 4, 8], [2, 4, 6],
];

/** The winning mark on a board, or null. */
export function winnerOf(board) {
  for (const [a, b, c] of WINNING_LINES) {
    if (board[a] && board[a] === board[b] && board[a] === board[c]) return board[a];
  }
  return null;
}

/** A fresh series for an effective-name pair: all tallies zero, nothing counted. */
export function createSameDeviceSeries(firstName, secondName) {
  return {
    firstName: firstName ?? null,
    secondName: secondName ?? null,
    firstWins: 0,
    secondWins: 0,
    draws: 0,
    countedResult: null,
  };
}

/** The three tallies of a series, as a fresh object. */
export function scoreboardTallies(series) {
  if (!series) return { firstWins: 0, secondWins: 0, draws: 0 };
  return {
    firstWins: series.firstWins || 0,
    secondWins: series.secondWins || 0,
    draws: series.draws || 0,
  };
}

/**
 * Records a finished game's result exactly once: X -> first tally, O ->
 * second tally, draw -> draws only. Returns the updated tallies and
 * no-ops when the game is already counted or the result is unfinished.
 */
export function applyFinishedResult(series, result) {
  if (!series) return { firstWins: 0, secondWins: 0, draws: 0 };
  if (result !== 'X' && result !== 'O' && result !== 'draw') {
    return scoreboardTallies(series);
  }
  if (series.countedResult !== null && series.countedResult !== undefined) {
    return scoreboardTallies(series);
  }
  series.countedResult = result;
  if (result === 'X') series.firstWins = (series.firstWins || 0) + 1;
  else if (result === 'O') series.secondWins = (series.secondWins || 0) + 1;
  else series.draws = (series.draws || 0) + 1;
  return scoreboardTallies(series);
}

/**
 * Series for a new effective-name pair: the same series (tallies preserved)
 * when the pair is identical, otherwise a fresh zero series for the new pair.
 */
export function keepOrResetSeries(series, firstName, secondName) {
  if (series && series.firstName === (firstName ?? null) && series.secondName === (secondName ?? null)) {
    return series;
  }
  return createSameDeviceSeries(firstName, secondName);
}

/** Zero/reset series: tallies zeroed and the stored pair cleared (mode exit). */
export function resetSameDeviceSeries(series) {
  if (series) {
    series.firstName = null;
    series.secondName = null;
    series.firstWins = 0;
    series.secondWins = 0;
    series.draws = 0;
    series.countedResult = null;
    return series;
  }
  return createSameDeviceSeries(null, null);
}

/**
 * Plays one same-device move locally. On the playing-to-finished transition
 * it applies the result through applyFinishedResult exactly once. Returns
 * false (changing nothing) when the game is not in play or the cell is taken.
 */
export function placeSameDeviceMark(game, index) {
  if (!game || game.status !== 'playing' || !Array.isArray(game.board)) return false;
  if (game.board[index] !== null && game.board[index] !== undefined) return false;
  const mark = game.turn === 'O' ? 'O' : 'X';
  game.board[index] = mark;
  const winner = winnerOf(game.board);
  const drawn = winner === null && game.board.every((cell) => cell !== null && cell !== undefined);
  if (winner !== null || drawn) {
    game.status = 'finished';
    game.result = winner !== null ? winner : 'draw';
    applyFinishedResult(game.series, game.result);
  } else {
    game.turn = mark === 'X' ? 'O' : 'X';
  }
  return true;
}

/**
 * Play again: clears the board and countedResult so the next finished game
 * counts once more, with the first person as X to move. Tallies, names and
 * the series object itself are untouched, so nothing is ever reset here.
 */
export function playAgain(game) {
  if (!game) return game;
  game.board = createBoard();
  game.turn = 'X';
  game.status = 'playing';
  game.result = null;
  if (game.series) game.series.countedResult = null;
  return game;
}

// --- DOM wiring (only in a browser) ---

function el(tag, text, className) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

async function postJson(path, body) {
  const res = await fetch(path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch { json = null; }
  return { status: res.status, json };
}

if (typeof document !== 'undefined') {
  const lobby = document.querySelector('#lobby');
  const inviteBox = document.querySelector('#invite');
  const gameBox = document.querySelector('#game');
  const playersBox = document.querySelector('#players');
  const scoreboardBox = document.querySelector('#scoreboard');
  const statusBox = document.querySelector('#status');
  const boardBox = document.querySelector('#board');
  const resultBox = document.querySelector('#result');
  const rematchBox = document.querySelector('#rematch');
  const messageBox = document.querySelector('#message');

  let session = null; // { code, mark, token } — token kept in memory only
  // Same-device series scoreboard: page memory only, created at module init
  // so a fresh page state (including after reload) starts at zero.
  let sameDeviceSeries = createSameDeviceSeries(null, null);
  let sameDeviceGame = null; // { board, turn, status, result, series }
  let source = null;

  function showMessage(text) {
    messageBox.replaceChildren();
    if (!text) return;
    const p = el('p', text, 'error');
    p.setAttribute('role', 'alert');
    messageBox.append(p);
  }

  function copyButton(label, value) {
    const btn = el('button', label, 'copy');
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      try {
        if (navigator.clipboard && navigator.clipboard.writeText) {
          await navigator.clipboard.writeText(value);
          btn.textContent = 'Copied';
        }
      } catch { btn.textContent = 'Copy failed'; }
    });
    return btn;
  }

  function showWaiting(state) {
    inviteBox.replaceChildren();
    const link = buildInviteLink(window.location.origin, state.code);
    const heading = el('p', 'Waiting for another player…');
    const linkRow = el('div', null, 'invite-row');
    const linkEl = el('code', link, 'invite-link');
    linkRow.append(linkEl, copyButton('Copy link', link));
    const codeRow = el('div', null, 'invite-row');
    codeRow.append(el('span', 'Game code: '), el('code', state.code, 'invite-code'),
      copyButton('Copy code', state.code));
    inviteBox.append(heading, linkRow, codeRow);
  }

  function render(state) {
    if (!state) return;
    const isBot = Boolean(state.bot && state.bot.difficulty);
    const botMark = session && session.mark === 'X' ? 'O' : session && session.mark === 'O' ? 'X' : null;
    // No same-device scoreboard for online/bot play.
    scoreboardBox.replaceChildren();
    scoreboardBox.hidden = true;
    // Players with marks
    playersBox.replaceChildren();
    const fmt = (p, fallback) => p ? `${p.name} (${p.mark})` : fallback;
    playersBox.append(
      el('span', isBot && botMark && state.host && state.host.mark === botMark
        ? `Bot (${state.bot.difficulty}) (${botMark})`
        : fmt(state.host, 'Host (X)'), 'player'),
      el('span', isBot && botMark && state.guest && state.guest.mark === botMark
        ? `Bot (${state.bot.difficulty}) (${botMark})`
        : state.guest ? fmt(state.guest, 'Guest (O)') : 'Waiting for guest (O)', 'player'),
    );
    // Status / turn / waiting
    statusBox.replaceChildren();
    if (isBot) {
      inviteBox.replaceChildren();
      if (state.status === 'playing') statusBox.append(el('p', turnLabel(state)));
    } else if (state.status === 'waiting') {
      statusBox.append(el('p', 'Waiting for another player…'));
      showWaiting(state);
    } else {
      inviteBox.replaceChildren();
      if (state.status === 'playing') statusBox.append(el('p', turnLabel(state)));
    }
    // Board: real buttons, enabled only on my turn into empty cells
    boardBox.replaceChildren();
    const myMark = session ? session.mark : null;
    (state.board || createBoard()).forEach((mark, index) => {
      const cell = el('button', mark ?? '', `cell${mark === 'X' ? ' cell-x' : mark === 'O' ? ' cell-o' : ''}`);
      cell.type = 'button';
      cell.disabled = !isCellEnabled(state, myMark, index);
      cell.setAttribute('aria-label', `Cell ${index + 1}, ${mark ?? 'empty'}`);
      cell.addEventListener('click', async () => {
        if (!session) return;
        const { json } = await postJson(`/api/games/${encodeURIComponent(session.code)}/moves`,
          { token: session.token, index });
        if (json && json.ok && json.state) render(json.state);
        else if (json && json.error) showMessage(errorMessageFor(json.error));
      });
      boardBox.append(cell);
    });
    // Result + rematch
    resultBox.replaceChildren();
    rematchBox.replaceChildren();
    if (state.status === 'finished') {
      resultBox.append(el('p', resultLabel(state), 'result-text'));
      if (isBot) {
        const botBtn = el('button', 'Play again', 'rematch-btn');
        botBtn.type = 'button';
        botBtn.addEventListener('click', async () => {
          if (!session) return;
          const { json } = await postJson(`/api/games/${encodeURIComponent(session.code)}/rematch`,
            { token: session.token });
          if (json && json.ok && json.state) render(json.state);
          else if (json && json.error) showMessage(errorMessageFor(json.error));
        });
        rematchBox.append(botBtn);
      } else {
        const rem = state.rematch || { X: false, O: false };
        const hostName = playerNameFor(state, 'X');
        const guestName = playerNameFor(state, 'O');
        rematchBox.append(el('p',
          `Rematch: ${hostName} (X) ${rem.X ? 'agreed' : 'not yet agreed'} · ${guestName} (O) ${rem.O ? 'agreed' : 'not yet agreed'}`));
        const btn = el('button', 'Agree to rematch', 'rematch-btn');
        btn.type = 'button';
        btn.disabled = Boolean(myMark && rem[myMark]);
        btn.addEventListener('click', async () => {
          if (!session) return;
          const { json } = await postJson(`/api/games/${encodeURIComponent(session.code)}/rematch`,
            { token: session.token });
          if (json && json.ok && json.state) render(json.state);
          else if (json && json.error) showMessage(errorMessageFor(json.error));
        });
        rematchBox.append(btn);
      }
    }
  }

  // Same-device play: browser-only. The local move handler is the only
  // place that advances the series tallies, on the playing-to-finished
  // transition; renderSameDevice only displays state and never counts.
  function startSameDevice(firstName, secondName) {
    sameDeviceSeries = keepOrResetSeries(sameDeviceSeries, firstName, secondName);
    sameDeviceGame = {
      board: createBoard(), turn: 'X', status: 'playing', result: null,
      series: sameDeviceSeries,
    };
    lobby.hidden = true;
    gameBox.hidden = false;
    showMessage('');
    renderSameDevice();
  }

  function leaveSameDevice() {
    sameDeviceSeries = resetSameDeviceSeries(sameDeviceSeries);
    sameDeviceGame = null;
    gameBox.hidden = true;
    lobby.hidden = false;
  }

  function handleSameDeviceCell(index) {
    if (!sameDeviceGame) return;
    if (placeSameDeviceMark(sameDeviceGame, index)) {
      // placeSameDeviceMark applied the finished result exactly once.
      applyFinishedResult(sameDeviceGame.series, sameDeviceGame.result);
      renderSameDevice();
    }
  }

  function handleSameDevicePlayAgain() {
    if (!sameDeviceGame) return;
    playAgain(sameDeviceGame);
    renderSameDevice();
  }

  function renderSameDevice() {
    const game = sameDeviceGame;
    if (!game) return;
    playersBox.replaceChildren();
    const state = {
      status: game.status, turn: game.turn, result: game.result, board: game.board,
      host: { name: game.series.firstName || 'Player 1', mark: 'X' },
      guest: { name: game.series.secondName || 'Player 2', mark: 'O' },
    };
    playersBox.append(
      el('span', `${state.host.name} (X)`, 'player'),
      el('span', `${state.guest.name} (O)`, 'player'),
    );
    // Scoreboard: first wins, second wins, draws of the current series.
    const tallies = scoreboardTallies(game.series);
    scoreboardBox.replaceChildren(
      el('span', `${game.series.firstName || 'Player 1'}: ${tallies.firstWins}`, 'scoreboard-entry'),
      el('span', `${game.series.secondName || 'Player 2'}: ${tallies.secondWins}`, 'scoreboard-entry'),
      el('span', `Draws: ${tallies.draws}`, 'scoreboard-entry'),
    );
    scoreboardBox.hidden = false;
    statusBox.replaceChildren();
    if (game.status === 'playing') statusBox.append(el('p', turnLabel(state)));
    boardBox.replaceChildren();
    game.board.forEach((mark, index) => {
      const cell = el('button');
      cell.textContent = mark ?? '';
      cell.className = `cell${mark === 'X' ? ' cell-x' : mark === 'O' ? ' cell-o' : ''}`;
      cell.type = 'button';
      cell.disabled = game.status !== 'playing' || mark !== null;
      cell.setAttribute('aria-label', `Cell ${index + 1}, ${mark ?? 'empty'}`);
      cell.addEventListener('click', () => handleSameDeviceCell(index));
      boardBox.append(cell);
    });
    resultBox.replaceChildren();
    rematchBox.replaceChildren();
    if (game.status === 'finished') {
      resultBox.append(el('p', resultLabel(state), 'result-text'));
      // Purely local Play again: one click starts the next round; the
      // handler never touches the server or the online rematch flow.
      const againBtn = el('button', 'Play again', 'play-again-btn');
      againBtn.type = 'button';
      againBtn.addEventListener('click', () => handleSameDevicePlayAgain());
      rematchBox.append(againBtn);
    }
    // Reachable path back to the lobby: leaving zeroes the series tallies.
    const leaveBtn = el('button', 'Back to lobby', 'copy');
    leaveBtn.type = 'button';
    leaveBtn.addEventListener('click', () => leaveSameDevice());
    rematchBox.append(leaveBtn);
  }

  function startStream(code, token) {
    if (source) { try { source.close(); } catch {} }
    const url = `/api/games/${encodeURIComponent(code)}/events?token=${encodeURIComponent(token)}`;
    source = new EventSource(url);
    source.onmessage = (ev) => {
      try { render(JSON.parse(ev.data)); } catch {}
    };
  }

  function enterGame(result) {
    // Entering an online/bot game leaves same-device play: zero the series.
    sameDeviceSeries = resetSameDeviceSeries(sameDeviceSeries);
    sameDeviceGame = null;
    session = { code: result.code || result.state.code, mark: result.mark, token: result.token };
    lobby.hidden = true;
    gameBox.hidden = false;
    showMessage('');
    startStream(session.code, session.token);
    if (result.state) render(result.state);
    // Host sees waiting view right away (also when snapshot is waiting).
    if (result.state && result.state.status === 'waiting') showWaiting(result.state);
  }

  async function handleCreate(nameInput) {
    const name = validateDisplayName(nameInput.value);
    if (!name) { showMessage(errorMessageFor('invalid-name')); return; }
    const { json } = await postJson('/api/games', { name });
    if (json && json.ok) enterGame(json);
    else showMessage(errorMessageFor(json && json.error));
  }

  async function handleBot(nameInput, form) {
    const name = validateDisplayName(nameInput.value);
    if (!name) { showMessage(errorMessageFor('invalid-name')); return; }
    const difficulty = (form.querySelector('input[name="bot-difficulty"]:checked') || {}).value || 'easy';
    const mark = (form.querySelector('input[name="bot-mark"]:checked') || {}).value || 'X';
    const { json } = await postJson('/api/games', { name, opponent: 'bot', difficulty, mark });
    if (json && json.ok) enterGame(json);
    else showMessage(errorMessageFor(json && json.error));
  }

  async function handleJoin(codeInput, nameInput) {
    const name = validateDisplayName(nameInput.value);
    if (!name) { showMessage(errorMessageFor('invalid-name')); return; }
    const code = (codeInput.value || '').trim().toUpperCase();
    if (!code) { showMessage(errorMessageFor('not-found')); return; }
    const { json } = await postJson(`/api/games/${encodeURIComponent(code)}/join`, { name });
    if (json && json.ok) enterGame(json);
    else showMessage(errorMessageFor(json && json.error));
  }

  // Same-device start is purely local: validated effective names only,
  // no server call and no seat token.
  function handleSameDevice(firstInput, secondInput) {
    const firstName = validateDisplayName(firstInput.value);
    const secondName = validateDisplayName(secondInput.value);
    if (!firstName || !secondName) { showMessage(errorMessageFor('invalid-name')); return; }
    startSameDevice(firstName, secondName);
  }

  // Build lobby with createElement/textContent only
  lobby.replaceChildren();
  const createForm = el('form', null, 'panel');
  createForm.append(el('h2', 'Create a game'));
  const createName = el('input', null, 'name-input');
  createName.type = 'text'; createName.placeholder = 'Your display name';
  createName.setAttribute('aria-label', 'Display name for hosting');
  createName.autocomplete = 'nickname';
  const createBtn = el('button', 'Create game', 'primary');
  createBtn.type = 'submit';
  createForm.append(createName, createBtn);
  createForm.addEventListener('submit', (ev) => { ev.preventDefault(); handleCreate(createName); });

  const joinForm = el('form', null, 'panel');
  joinForm.append(el('h2', 'Join a game'));
  const joinCode = el('input', null, 'code-input');
  joinCode.type = 'text'; joinCode.placeholder = 'Game code';
  joinCode.setAttribute('aria-label', 'Game code');
  const joinName = el('input', null, 'name-input');
  joinName.type = 'text'; joinName.placeholder = 'Your display name';
  joinName.setAttribute('aria-label', 'Display name for joining');
  joinName.autocomplete = 'nickname';
  const joinBtn = el('button', 'Join game', 'primary');
  joinBtn.type = 'submit';
  joinForm.append(joinCode, joinName, joinBtn);
  joinForm.addEventListener('submit', (ev) => { ev.preventDefault(); handleJoin(joinCode, joinName); });

  const botForm = el('form', null, 'panel');
  botForm.append(el('h2', 'Play the bot'));
  const botName = el('input', null, 'name-input');
  botName.id = 'bot-name-input';
  botName.type = 'text'; botName.placeholder = 'Your display name';
  botName.autocomplete = 'nickname';
  const botNameLabel = el('label', 'Your display name');
  botNameLabel.htmlFor = botName.id;
  botForm.append(botNameLabel, botName);
  function radioOption(name, value, label, checked) {
    const input = el('input');
    input.type = 'radio'; input.name = name; input.value = value; input.checked = checked;
    const option = el('label');
    option.append(input, document.createTextNode(label));
    return option;
  }
  const difficultyFieldset = el('fieldset', null, 'choices');
  difficultyFieldset.append(el('legend', 'Difficulty'),
    radioOption('bot-difficulty', 'easy', 'Easy', true),
    radioOption('bot-difficulty', 'hard', 'Hard', false));
  const markFieldset = el('fieldset', null, 'choices');
  markFieldset.append(el('legend', 'Your mark'),
    radioOption('bot-mark', 'X', 'X', true),
    radioOption('bot-mark', 'O', 'O', false));
  const botBtn = el('button', 'Play the bot', 'primary');
  botBtn.type = 'submit';
  botForm.append(difficultyFieldset, markFieldset, botBtn);
  botForm.addEventListener('submit', (ev) => { ev.preventDefault(); handleBot(botName, botForm); });

  const sameDeviceForm = el('form', null, 'panel');
  sameDeviceForm.append(el('h2', 'Play on this device'));
  const firstNameInput = el('input', null, 'name-input');
  firstNameInput.id = 'same-device-first-name-input';
  firstNameInput.type = 'text'; firstNameInput.placeholder = 'First person (X)';
  firstNameInput.autocomplete = 'nickname';
  const firstNameLabel = el('label', 'First person (X)');
  firstNameLabel.htmlFor = firstNameInput.id;
  const secondNameInput = el('input', null, 'name-input');
  secondNameInput.id = 'same-device-second-name-input';
  secondNameInput.type = 'text'; secondNameInput.placeholder = 'Second person (O)';
  secondNameInput.autocomplete = 'nickname';
  const secondNameLabel = el('label', 'Second person (O)');
  secondNameLabel.htmlFor = secondNameInput.id;
  const sameDeviceBtn = el('button', 'Play together', 'primary');
  sameDeviceBtn.type = 'submit';
  sameDeviceForm.append(firstNameLabel, firstNameInput, secondNameLabel, secondNameInput, sameDeviceBtn);
  sameDeviceForm.addEventListener('submit', (ev) => { ev.preventDefault(); handleSameDevice(firstNameInput, secondNameInput); });

  lobby.append(createForm, joinForm, botForm, sameDeviceForm);

  // Prefill from ?join=CODE
  const prefilled = readJoinCode(window.location.search);
  if (prefilled) joinCode.value = prefilled;

  // Initial empty board placeholder (behind lobby, replaced on snapshot)
  render({
    status: 'waiting', turn: 'X', result: null, board: createBoard(),
    host: { name: '', mark: 'X' }, guest: null, rematch: { X: false, O: false },
  });
  // The placeholder render above shows a waiting invite; hide it until a game exists.
  inviteBox.replaceChildren();
  statusBox.replaceChildren();
  playersBox.replaceChildren();
  if (boardBox) boardBox.replaceChildren();
}
