import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createServer } from 'node:net';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { test } from 'node:test';
import { buildInviteLink, errorMessageFor, readJoinCode } from '../src/main.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

function nonLoopbackHost() {
  for (const entries of Object.values(networkInterfaces())) {
    for (const e of entries ?? []) {
      if (e.family === 'IPv4' && !e.internal) return e.address;
    }
  }
  return null;
}

async function freePort() {
  const srv = createServer();
  await new Promise((r) => srv.listen(0, '0.0.0.0', r));
  const { port } = srv.address();
  await new Promise((r) => srv.close(r));
  return port;
}

async function startServer(port) {
  const child = spawn(process.execPath, ['server.js'], {
    cwd: ROOT,
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let output = '';
  child.stdout.on('data', (d) => { output += d; });
  child.stderr.on('data', (d) => { output += d; });
  const origin = `http://${nonLoopbackHost()}:${port}`;
  const deadline = Date.now() + 8000;
  for (;;) {
    if (child.exitCode !== null) throw new Error(`server exited early: ${output}`);
    try {
      const res = await fetch(`${origin}/`);
      if (res.ok) return { child, origin, output: () => output };
    } catch {}
    if (Date.now() > deadline) { child.kill('SIGKILL'); throw new Error(`server not ready: ${output}`); }
    await new Promise((r) => setTimeout(r, 50));
  }
}

async function stopServer(child) {
  if (!child || child.exitCode !== null) return;
  child.kill('SIGTERM');
  const done = new Promise((r) => child.once('exit', r));
  await Promise.race([done, new Promise((r) => setTimeout(r, 2000))]);
  if (child.exitCode === null) child.kill('SIGKILL');
  await done.catch(() => {});
}

async function post(base, path, body) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json };
}

// One browser context's live view: a single SSE stream that is never
// refetched, so every assertion below proves the outcome arrived on that
// screen with no refresh.
class Screen {
  constructor() { this.snaps = []; this.waiters = []; this.ctrl = new AbortController(); }
  static async connect(base, code, token) {
    const s = new Screen();
    const res = await fetch(`${base}/api/games/${code}/events?token=${encodeURIComponent(token)}`, { signal: s.ctrl.signal });
    assert.equal(res.status, 200, `events stream for ${code}`);
    s.loop(res.body);
    return s;
  }
  async loop(body) {
    const reader = body.getReader();
    const dec = new TextDecoder();
    let buf = '';
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        let i;
        while ((i = buf.indexOf('\n\n')) >= 0) {
          const chunk = buf.slice(0, i); buf = buf.slice(i + 2);
          const line = chunk.split('\n').find((l) => l.startsWith('data:'));
          if (!line) continue;
          const snap = JSON.parse(line.slice(5).trim());
          this.snaps.push(snap);
          this.waiters = this.waiters.filter((w) => !w());
        }
      }
    } catch {}
  }
  async waitFor(pred, label, timeoutMs = 4000) {
    const deadline = Date.now() + timeoutMs;
    for (;;) {
      const hit = this.snaps.find(pred);
      if (hit) return hit;
      if (Date.now() > deadline) throw new Error(`timeout on screen waiting for ${label}; saw ${JSON.stringify(this.snaps)}`);
      await new Promise((r) => { this.waiters.push(() => { r(); return true; }); setTimeout(r, 50); });
    }
  }
  close() { this.ctrl.abort(); }
}

test('4.1 two-player flow over a reachable origin syncs to both screens', async () => {
  const hostAddr = nonLoopbackHost();
  assert.ok(hostAddr, 'a non-loopback address is available as the reachable origin');
  const port = await freePort();
  const { child, origin } = await startServer(port);
  const screens = [];
  try {
    assert.doesNotMatch(origin, /localhost|127\.0\.0\.1/);

    // Both browser contexts load the app from that same reachable origin.
    for (const path of ['/', '/src/main.js', '/src/board.js', '/src/style.css']) {
      assert.equal((await fetch(origin + path)).status, 200, path);
    }
    assert.match(await (await fetch(origin + '/')).text(), /<h1>Tic-tac-toe<\/h1>/);

    // Host context: create with display name only (no sign-in).
    const created = await post(origin, '/api/games', { name: 'Alice' });
    assert.equal(created.status, 201);
    assert.equal(created.json.mark, 'X');
    assert.ok(created.json.token);
    const code = created.json.code;
    const hostScreen = await Screen.connect(origin, code, created.json.token);
    screens.push(hostScreen);

    const waiting = await hostScreen.waitFor((s) => s.status === 'waiting', 'waiting snapshot');
    assert.deepEqual(waiting.host, { name: 'Alice', mark: 'X' });
    assert.equal(waiting.guest, null);
    assert.deepEqual(waiting.board, Array(9).fill(null));

    // Invite link carries this origin and code; code read back from link joins.
    const link = buildInviteLink(origin, code);
    assert.ok(link.startsWith(`${origin}/?join=`), link);
    assert.doesNotMatch(link, /localhost/);
    assert.equal(readJoinCode(new URL(link).search), code);

    // Guest context: joins by the link's code as O, display name only.
    const joined = await post(origin, `/api/games/${readJoinCode(new URL(link).search)}/join`, { name: 'Bob' });
    assert.equal(joined.status, 200);
    assert.equal(joined.json.mark, 'O');
    assert.ok(joined.json.token);
    const guestScreen = await Screen.connect(origin, code, joined.json.token);
    screens.push(guestScreen);

    for (const screen of [hostScreen, guestScreen]) {
      const playing = await screen.waitFor((s) => s.status === 'playing', 'playing snapshot');
      assert.deepEqual(playing.host, { name: 'Alice', mark: 'X' });
      assert.deepEqual(playing.guest, { name: 'Bob', mark: 'O' });
      assert.equal(playing.turn, 'X');
    }

    // Unknown code ( typed or via link ) and full game: clear messages, no join.
    const unknown = await post(origin, '/api/games/NOPE404X/join', { name: 'Carol' });
    assert.equal(unknown.status, 404);
    assert.equal(unknown.json.error, 'not-found');
    assert.match(errorMessageFor(unknown.json.error), /not found/i);
    const unknownByLink = await post(origin, `/api/games/${readJoinCode('?join=NOPE404X')}/join`, { name: 'Carol' });
    assert.equal(unknownByLink.status, 404);
    assert.match(errorMessageFor(unknownByLink.json.error), /not found/i);
    const full = await post(origin, `/api/games/${code}/join`, { name: 'Carol' });
    assert.equal(full.status, 409);
    assert.equal(full.json.error, 'full');
    assert.match(errorMessageFor(full.json.error), /already full/i);

    // Moves sync both ways to a win: X0 O3 X1 O4 X2.
    const sequence = [
      [created.json.token, 0], [joined.json.token, 3], [created.json.token, 1],
      [joined.json.token, 4], [created.json.token, 2],
    ];
    const expectedTurns = ['O', 'X', 'O', 'X', null];
    for (let n = 0; n < sequence.length; n += 1) {
      const [token, index] = sequence[n];
      const r = await post(origin, `/api/games/${code}/moves`, { token, index });
      assert.equal(r.status, 200, `move ${index}`);
      for (const screen of [hostScreen, guestScreen]) {
        const snap = await screen.waitFor(
          (s) => s.board[index] !== null || s.status === 'finished',
          `move ${index} on both screens`);
        assert.equal(snap.board[index], n % 2 === 0 ? 'X' : 'O');
        if (expectedTurns[n]) assert.equal(snap.turn, expectedTurns[n]);
      }
    }
    for (const screen of [hostScreen, guestScreen]) {
      const finished = await screen.waitFor((s) => s.status === 'finished', 'finished snapshot');
      assert.equal(finished.result, 'X');
      assert.deepEqual(finished.host, { name: 'Alice', mark: 'X' });
      assert.deepEqual(finished.guest, { name: 'Bob', mark: 'O' });
    }

    // Full join after finish still refused and players unchanged.
    assert.equal((await post(origin, `/api/games/${code}/join`, { name: 'Carol' })).status, 409);

    // One rematch agreement changes nothing but is visible on both screens.
    const one = await post(origin, `/api/games/${code}/rematch`, { token: created.json.token });
    assert.equal(one.status, 200);
    assert.equal(one.json.state.status, 'finished');
    assert.equal(one.json.state.board[0], 'X');
    for (const screen of [hostScreen, guestScreen]) {
      const snap = await screen.waitFor((s) => s.rematch.X === true, 'host rematch agreement');
      assert.equal(snap.status, 'finished');
      assert.equal(snap.board[2], 'X');
    }

    // Both agreements restart a fresh board, host X to move, on both screens.
    const both = await post(origin, `/api/games/${code}/rematch`, { token: joined.json.token });
    assert.equal(both.status, 200);
    assert.equal(both.json.state.status, 'playing');
    assert.deepEqual(both.json.state.board, Array(9).fill(null));
    const fresh = (s) => s.status === 'playing' && s.board.every((c) => c === null) && s.rematch.X === false;
    for (const screen of [hostScreen, guestScreen]) {
      const snap = await screen.waitFor(fresh, 'fresh rematch board');
      assert.equal(snap.turn, 'X');
      assert.equal(snap.result, null);
      assert.deepEqual(snap.host, { name: 'Alice', mark: 'X' });
      assert.deepEqual(snap.guest, { name: 'Bob', mark: 'O' });
      assert.equal(snap.code, code);
    }

    // Rematch is playable and syncs both ways.
    assert.equal((await post(origin, `/api/games/${code}/moves`, { token: created.json.token, index: 4 })).status, 200);
    for (const screen of [hostScreen, guestScreen]) {
      assert.equal((await screen.waitFor((s) => s.board[4] === 'X', 'rematch host move')).turn, 'O');
    }
    assert.equal((await post(origin, `/api/games/${code}/moves`, { token: joined.json.token, index: 0 })).status, 200);
    for (const screen of [hostScreen, guestScreen]) {
      assert.equal((await screen.waitFor((s) => s.board[0] === 'O', 'rematch guest move')).turn, 'X');
    }
  } finally {
    screens.forEach((s) => s.close());
    await stopServer(child);
  }
});

test('4.2 restart drops rooms: pre-restart code shows not found', async () => {
  const port = await freePort();
  let code;
  const first = await startServer(port);
  try {
    const created = await post(first.origin, '/api/games', { name: 'Alice' });
    assert.equal(created.status, 201);
    code = created.json.code;
    assert.equal((await post(first.origin, `/api/games/${code}/join`, { name: 'Bob' })).status, 200);
  } finally {
    await stopServer(first.child);
  }

  const second = await startServer(port);
  try {
    const res = await post(second.origin, `/api/games/${code}/join`, { name: 'Bob' });
    assert.equal(res.status, 404);
    assert.equal(res.json.error, 'not-found');
    assert.match(errorMessageFor(res.json.error), /not found/i);
    const events = await fetch(`${second.origin}/api/games/${code}/events?token=whatever`);
    assert.equal(events.status, 404);

    // The restarted server itself is healthy: a new game can be created.
    const created = await post(second.origin, '/api/games', { name: 'Alice' });
    assert.equal(created.status, 201);
    assert.equal(created.json.state.status, 'waiting');
  } finally {
    await stopServer(second.child);
  }
});
