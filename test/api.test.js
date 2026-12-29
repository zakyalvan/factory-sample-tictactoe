import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../server.js';

const app = createApp();
let base;
before(async () => {
  await new Promise((r) => app.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${app.address().port}`;
});
after(async () => {
  app.closeAllConnections?.();
  await new Promise((r) => app.close(r));
});

async function post(path, body) {
  const res = await fetch(base + path, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  let json = null;
  try { json = await res.json(); } catch {}
  return { status: res.status, json, text: json ? '' : '' };
}

async function setup() {
  const h = await post('/api/games', { name: ' Alice ' });
  assert.equal(h.status, 201);
  const g = await post(`/api/games/${h.json.code}/join`, { name: 'Bob' });
  assert.equal(g.status, 200);
  return { code: h.json.code, host: h.json, guest: g.json };
}

test('2.1 create returns code/mark/token/snapshot', async () => {
  const r = await post('/api/games', { name: 'Alice' });
  assert.equal(r.status, 201);
  assert.match(r.json.code, /^[A-Z0-9]{4,8}$/);
  assert.equal(r.json.mark, 'X');
  assert.ok(r.json.token.length > 0);
  assert.equal(r.json.state.status, 'waiting');
  assert.deepEqual(r.json.state.host, { name: 'Alice', mark: 'X' });
  assert.equal(r.json.state.guest, null);
});

test('2.1 create invalid-name -> 400', async () => {
  for (const body of [{ name: '' }, { name: '  ' }, {}, { name: 42 }]) {
    const r = await post('/api/games', body);
    assert.equal(r.status, 400, JSON.stringify(body));
  }
});

test('2.1 join -> O, unknown ->404, full ->409', async () => {
  const { code } = await setup();
  const full = await post(`/api/games/${code}/join`, { name: 'Carol' });
  assert.equal(full.status, 409);
  const bad = await post('/api/games/ZZZZZZ-NOPE-404/join', { name: 'Bob' });
  assert.equal(bad.status, 404);
  const empty = await post(`/api/games/${code}/join`, { name: '' });
  assert.equal(empty.status, 400);
});

test('2.1 move accepted, rejected mappings', async () => {
  const { code, host, guest } = await setup();
  const ok = await post(`/api/games/${code}/moves`, { token: host.token, index: 0 });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.state.board[0], 'X');
  assert.equal(ok.json.state.turn, 'O');
  // occupied
  assert.equal((await post(`/api/games/${code}/moves`, { token: guest.token, index: 0 })).status, 409);
  // forbidden
  assert.equal((await post(`/api/games/${code}/moves`, { token: 'bad', index: 1 })).status, 403);
  // invalid
  assert.equal((await post(`/api/games/${code}/moves`, { token: guest.token, index: 99 })).status, 400);
  // out-of-turn (host again)
  assert.equal((await post(`/api/games/${code}/moves`, { token: host.token, index: 1 })).status, 409);
});

test('2.1 move while waiting ->409, invalid JSON ->400', async () => {
  const h = await post('/api/games', { name: 'Alice' });
  assert.equal((await post(`/api/games/${h.json.code}/moves`, { token: h.json.token, index: 0 })).status, 409);
  const res = await fetch(`${base}/api/games`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' });
  assert.equal(res.status, 400);
});

test('2.1 rematch only after finish, both agree resets', async () => {
  const { code, host, guest } = await setup();
  assert.equal((await post(`/api/games/${code}/rematch`, { token: host.token })).status, 409);
  for (const [tok, i] of [[host.token,0],[guest.token,3],[host.token,1],[guest.token,4],[host.token,2]])
    assert.equal((await post(`/api/games/${code}/moves`, { token: tok, index: i })).status, 200);
  const one = await post(`/api/games/${code}/rematch`, { token: host.token });
  assert.equal(one.status, 200);
  assert.equal(one.json.state.status, 'finished');
  assert.equal(one.json.state.rematch.X, true);
  const both = await post(`/api/games/${code}/rematch`, { token: guest.token });
  assert.equal(both.status, 200);
  assert.equal(both.json.state.status, 'playing');
  assert.deepEqual(both.json.state.board, Array(9).fill(null));
  assert.equal(both.json.state.turn, 'X');
  assert.equal((await post(`/api/games/${code}/rematch`, { token: 'bad' })).status, 403);
});

test('2.2 SSE initial + post-move without reconnect, nothing on rejected', async () => {
  const { code, host, guest } = await setup();
  const ctrl = new AbortController();
  const res = await fetch(`${base}/api/games/${code}/events?token=${host.token}`, { signal: ctrl.signal });
  assert.equal(res.status, 200);
  assert.match(res.headers.get('content-type'), /text\/event-stream/);
  const reader = res.body.getReader();
  const dec = new TextDecoder();
  let buf = '';
  async function nextSnap(timeoutMs = 3000) {
    const end = Date.now() + timeoutMs;
    while (Date.now() < end) {
      const i = buf.indexOf('\n\n');
      if (i >= 0) { const chunk = buf.slice(0, i); buf = buf.slice(i + 2); const line = chunk.split('\n').find(l => l.startsWith('data:')); if (line) return JSON.parse(line.slice(5).trim()); continue; }
      const { done, value } = await reader.read();
      if (done) break;
      buf += dec.decode(value, { stream: true });
    }
    throw new Error('timeout waiting SSE, buf=' + buf);
  }
  const first = await nextSnap();
  assert.equal(first.code, code);
  assert.deepEqual(first.host, { name: 'Alice', mark: 'X' });
  assert.deepEqual(first.guest, { name: 'Bob', mark: 'O' });
  assert.equal(first.status, 'playing');
  // rejected move sends nothing (short probe)
  await post(`/api/games/${code}/moves`, { token: guest.token, index: 0 });
  // accepted move
  await post(`/api/games/${code}/moves`, { token: host.token, index: 0 });
  const second = await nextSnap();
  assert.equal(second.board[0], 'X');
  assert.equal(second.turn, 'O');
  ctrl.abort();
});

test('2.2 SSE forbidden/unknown rejected, broadcast on join', async () => {
  const h = await post('/api/games', { name: 'Alice' });
  assert.equal((await fetch(`${base}/api/games/${h.json.code}/events`)).status, 403);
  assert.equal((await fetch(`${base}/api/games/${h.json.code}/events?token=bad`)).status, 403);
  assert.equal((await fetch(`${base}/api/games/ZZZZZZ-NOPE-404/events?token=x`)).status, 404);
  const ctrl = new AbortController();
  const res = await fetch(`${base}/api/games/${h.json.code}/events?token=${h.json.token}`, { signal: ctrl.signal });
  const reader = res.body.getReader(); const dec = new TextDecoder(); let buf = '';
  async function next(timeoutMs=3000){ const end=Date.now()+timeoutMs; while(Date.now()<end){ const i=buf.indexOf('\n\n'); if(i>=0){const c=buf.slice(0,i);buf=buf.slice(i+2);const l=c.split('\n').find(x=>x.startsWith('data:'));if(l)return JSON.parse(l.slice(5).trim());continue;} const {done,value}=await reader.read(); if(done)break; buf+=dec.decode(value,{stream:true}); } throw new Error('timeout'); }
  assert.equal((await next()).status, 'waiting');
  await post(`/api/games/${h.json.code}/join`, { name: 'Bob' });
  const joined = await next();
  assert.equal(joined.status, 'playing');
  assert.deepEqual(joined.guest, { name: 'Bob', mark: 'O' });
  ctrl.abort();
});

test('2.3 rooms.js not served, unknown paths 404', async () => {
  for (const p of ['/rooms.js', '/server.js', '/api/unknown', '/api/games/NOPE']) {
    assert.equal((await fetch(base + p)).status, 404, p);
  }
});
