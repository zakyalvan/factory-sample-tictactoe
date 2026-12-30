import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createBotRoom, createRoom, joinRoom, makeMove, rematch, seatForToken } from './rooms.js';

const SOURCE_FILE = /^\/src\/[a-z0-9-]+\.(js|css)$/;
const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
};
// code -> Set of subscriber responses
const subscribers = new Map();

const ERROR_STATUS = {
  'invalid-name': 400,
  'invalid-bot': 400,
  'invalid-move': 400,
  'not-found': 404,
  forbidden: 403,
  full: 409,
  'not-playing': 409,
  'out-of-turn': 409,
  occupied: 409,
};

function sendJson(res, status, body) {
  res.writeHead(status, { 'content-type': 'application/json; charset=utf-8' }).end(JSON.stringify(body));
}

function sendError(res, result) {
  const status = ERROR_STATUS[result.error] ?? 400;
  sendJson(res, status, { ok: false, error: result.error });
}

function broadcast(code, state) {
  const set = subscribers.get(code);
  if (!set || set.size === 0) return;
  const payload = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of [...set]) {
    try { res.write(payload); } catch { set.delete(res); }
  }
}

async function readJson(req) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return {};
  return JSON.parse(text);
}

function parseApi(url) {
  const parts = url.pathname.split('/').filter(Boolean); // ['api','games', code?, action?]
  if (parts[0] !== 'api' || parts[1] !== 'games' || parts.length > 4) return null;
  const code = parts[2] ? decodeURIComponent(parts[2]) : null;
  const action = parts[3] ?? null;
  if (action !== null && !['join', 'moves', 'rematch', 'events'].includes(action)) return null;
  return { code, action };
}

async function handleApi(req, res, url) {
  const route = parseApi(url);
  if (!route) return false;
  const { code, action } = route;

  if (action === 'events') {
    if (req.method !== 'GET') return sendJson(res, 404, { ok: false, error: 'not-found' }), true;
    const token = url.searchParams.get('token');
    const seat = seatForToken(code, token);
    if (!seat.ok) return sendError(res, seat), true;
    res.writeHead(200, {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache',
      connection: 'keep-alive',
    });
    res.write(`data: ${JSON.stringify(seat.state)}\n\n`);
    let set = subscribers.get(seat.state.code);
    if (!set) { set = new Set(); subscribers.set(seat.state.code, set); }
    set.add(res);
    const cleanup = () => { set.delete(res); if (set.size === 0) subscribers.delete(seat.state.code); };
    req.on('close', cleanup);
    res.on('close', cleanup);
    return true;
  }

  if (req.method !== 'POST') { sendJson(res, 404, { ok: false, error: 'not-found' }); return true; }

  let body;
  try { body = await readJson(req); }
  catch { sendJson(res, 400, { ok: false, error: 'invalid-json' }); return true; }
  if (!body || typeof body !== 'object') body = {};

  if (!code && !action) {
    const r = body.opponent === 'bot'
      ? createBotRoom(body.name, body.difficulty, body.mark)
      : createRoom(body.name);
    if (!r.ok) return sendError(res, r), true;
    sendJson(res, 201, { ok: true, code: r.code, mark: r.mark, token: r.token, state: r.state });
    return true;
  }
  if (!code || !action) { sendJson(res, 404, { ok: false, error: 'not-found' }); return true; }

  let r;
  if (action === 'join') r = joinRoom(code, body.name);
  else if (action === 'moves') r = makeMove(code, body.token, body.index);
  else if (action === 'rematch') r = rematch(code, body.token);
  else { sendJson(res, 404, { ok: false, error: 'not-found' }); return true; }

  if (!r.ok) return sendError(res, r), true;
  const payload = { ok: true, code: r.state.code, state: r.state };
  if (r.mark) payload.mark = r.mark;
  if (r.token) payload.token = r.token;
  sendJson(res, 200, payload);
  broadcast(r.state.code, r.state);
  return true;
}

function fileFor(url) {
  const path = url.split('?')[0];
  if (path === '/') return 'index.html';
  return SOURCE_FILE.test(path) ? path.slice(1) : null;
}

async function answer(request, response) {
  let url;
  try { url = new URL(request.url, 'http://localhost'); } catch { url = null; }
  if (url && url.pathname.startsWith('/api/')) {
    try { if (await handleApi(request, response, url)) return; }
    catch (e) { console.error(e); if (!response.headersSent) response.writeHead(500).end('Something went wrong'); return; }
  }
  const file = fileFor(request.url);
  if (file === null) return response.writeHead(404).end('Not found');
  try {
    const content = await readFile(new URL(file, import.meta.url));
    response.writeHead(200, { 'content-type': TYPES[file.split('.').pop()] }).end(content);
  } catch (error) {
    if (error.code === 'ENOENT') return response.writeHead(404).end('Not found');
    console.error(`Could not serve ${file}:`, error);
    response.writeHead(500).end('Something went wrong');
  }
}

export function createApp() {
  return createServer(answer);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, () => console.log(`Open http://localhost:${port}`));
}
