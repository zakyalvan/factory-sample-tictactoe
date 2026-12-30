import { createBoard, createLocalGame, applyLocalMove } from './board.js';

// --- Pure helpers (tested without a browser, exported at the bottom) ---

export function validateDisplayName(name) {
  if (typeof name !== 'string') return null;
  const trimmed = name.trim();
  return trimmed === '' ? null : trimmed;
}

export function sameDeviceNames(first, second) {
  const firstName = validateDisplayName(first) || 'Player 1';
  const secondName = validateDisplayName(second) || 'Player 2';
  return [firstName, secondName];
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
  const statusBox = document.querySelector('#status');
  const boardBox = document.querySelector('#board');
  const resultBox = document.querySelector('#result');
  const rematchBox = document.querySelector('#rematch');
  const messageBox = document.querySelector('#message');

  let session = null; // { code, mark, token } — token kept in memory only
  let source = null;
  let localGame = null; // same-device state, in memory only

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

  function renderLocal() {
    if (!localGame) return;
    // Players with marks
    playersBox.replaceChildren();
    const fmt = (p, fallback) => p ? `${p.name} (${p.mark})` : fallback;
    playersBox.append(
      el('span', fmt(localGame.host, 'Host (X)'), 'player'),
      el('span', localGame.guest ? fmt(localGame.guest, 'Guest (O)') : 'Guest (O)', 'player'),
    );
    // Status / turn
    statusBox.replaceChildren();
    inviteBox.replaceChildren();
    if (localGame.status === 'playing') statusBox.append(el('p', turnLabel(localGame)));
    // Board: real buttons, enabled only into empty cells while playing
    boardBox.replaceChildren();
    (localGame.board || createBoard()).forEach((mark, index) => {
      const cell = el('button', mark ?? '', `cell${mark === 'X' ? ' cell-x' : mark === 'O' ? ' cell-o' : ''}`);
      cell.type = 'button';
      cell.disabled = !isCellEnabled(localGame, localGame.turn, index);
      cell.setAttribute('aria-label', `Cell ${index + 1}, ${mark ?? 'empty'}`);
      cell.addEventListener('click', () => { localGame = applyLocalMove(localGame, index); renderLocal(); });
      boardBox.append(cell);
    });
    // Result only: no rematch or scoreboard for same-device play
    resultBox.replaceChildren();
    rematchBox.replaceChildren();
    if (localGame.status === 'finished') {
      resultBox.append(el('p', resultLabel(localGame), 'result-text'));
    }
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
    localGame = null;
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

  const localForm = el('form', null, 'panel');
  localForm.append(el('h2', 'Play on the same device'));
  const localFirstName = el('input', null, 'name-input');
  localFirstName.type = 'text'; localFirstName.placeholder = 'First player name'; localFirstName.autocomplete = 'nickname';
  localFirstName.setAttribute('aria-label', 'First player name');
  const localSecondName = el('input', null, 'name-input');
  localSecondName.type = 'text'; localSecondName.placeholder = 'Second player name'; localSecondName.autocomplete = 'nickname';
  localSecondName.setAttribute('aria-label', 'Second player name');
  const localBtn = el('button', 'Start game', 'primary');
  localBtn.type = 'submit';
  localForm.append(localFirstName, localSecondName, localBtn);
  localForm.addEventListener('submit', (ev) => { ev.preventDefault();
    const [first, second] = sameDeviceNames(localFirstName.value, localSecondName.value);
    localGame = createLocalGame(first, second);
    lobby.hidden = true;
    gameBox.hidden = false;
    inviteBox.replaceChildren();
    rematchBox.replaceChildren();
    messageBox.replaceChildren();
    renderLocal();
  });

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

  lobby.append(createForm, joinForm, localForm, botForm);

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
