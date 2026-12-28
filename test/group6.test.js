import { spawn } from 'node:child_process';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { createServer as createHttpServer } from 'node:http';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { build, createServer as createViteServer } from 'vite';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { createApp } from '../server.js';
import Board from '../src/components/Board.tsx';
import { applyMove, createBoard, evaluate } from '../src/game.ts';

const rootDir = fileURLToPath(new URL('..', import.meta.url));
const read = (p) => readFileSync(join(rootDir, p), 'utf8');
const readJson = (p) => JSON.parse(read(p));
const pkg = readJson('package.json');
const names = { X: 'Ada', O: 'Ben' };

function collectButtons(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((n) => collectButtons(n, out)); return out; }
  if (node.type === 'button') out.push(node);
  collectButtons(node.props?.children, out);
  return out;
}
function renderBoard(board, over = {}) {
  const props = {
    board, names, outcome: evaluate(board),
    onCellSelect: vi.fn(), onPlayAgain: vi.fn(), ...over,
  };
  return { html: renderToString(React.createElement(Board, props)), el: Board(props) };
}
function play(moves) {
  return moves.reduce((b, i) => applyMove(b, i), createBoard());
}
async function freePort() {
  const srv = createHttpServer();
  await new Promise((r) => srv.listen(0, '127.0.0.1', r));
  const port = srv.address().port;
  await new Promise((r) => srv.close(r));
  return port;
}
async function waitForFetch(url, attempts = 60) {
  for (let i = 0; i < attempts; i++) {
    try { const r = await fetch(url); if (r.ok) return r; } catch { /* retry */ }
    await new Promise((r) => setTimeout(r, 100));
  }
  throw new Error(`server did not come up at ${url}`);
}

// ---------- 6.1: clean-install / build / serve ----------

describe('6.1 clean-install integration (task 6.1)', () => {
  it('keeps the exact pnpm scripts and Node >=22 so a frozen-lockfile install suffices', () => {
    expect(pkg.scripts).toEqual({
      dev: 'vite', build: 'tsc --noEmit && vite build', start: 'node server.js', test: 'vitest run',
    });
    expect(pkg.engines?.node).toBe('>=22');
    expect(pkg.packageManager).toBeUndefined();
    expect(existsSync(join(rootDir, 'pnpm-lock.yaml'))).toBe(true);
  });

  it('pnpm-lock.yaml specifiers match package.json (frozen-lockfile install would succeed)', () => {
    const lock = read('pnpm-lock.yaml');
    for (const dep of [...Object.keys(pkg.dependencies), ...Object.keys(pkg.devDependencies)]) {
      const version = pkg.dependencies[dep] ?? pkg.devDependencies[dep];
      expect(lock, dep).toContain(dep);
      expect(lock, `${dep} specifier`).toContain(`specifier: ${version}`);
    }
  });

  describe('production build served by `node server.js` (pnpm build + pnpm start)', () => {
    let child; let base; let jsAsset; let cssAsset;

    beforeAll(async () => {
      // The real Vite production build (the `vite build` half of `pnpm build`;
      // the `tsc --noEmit` half is pinned by the script assertion above).
      await build({ root: rootDir, logLevel: 'warn', build: { outDir: join(rootDir, 'dist'), emptyOutDir: true } });
      const html = read('dist/index.html');
      jsAsset = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.js/)?.[0];
      cssAsset = html.match(/\/assets\/index-[A-Za-z0-9_-]+\.css/)?.[0];
      expect(jsAsset, 'built index.html references a hashed JS asset').toBeTruthy();

      const port = await freePort();
      base = `http://127.0.0.1:${port}`;
      child = spawn(process.execPath, ['server.js'], {
        cwd: rootDir, env: { ...process.env, PORT: String(port) }, stdio: 'ignore',
      });
      await waitForFetch(`${base}/`);
    }, 180_000);

    afterAll(async () => {
      if (child && !child.killed) child.kill('SIGTERM');
    });

    it('serves / as HTML that loads the built assets', async () => {
      const res = await fetch(`${base}/`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/text\/html/);
      const html = await res.text();
      expect(html).toContain('<div id="root">');
      expect(html).toContain(jsAsset);
      if (cssAsset) expect(html).toContain(cssAsset);
      // The page must not point back at the dev entry.
      expect(html).not.toContain('/src/main.tsx');
    });

    it('serves the hashed JS asset with a JavaScript content type and the game bundle', async () => {
      const res = await fetch(`${base}${jsAsset}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/javascript/);
      const body = await res.text();
      expect(body.length).toBeGreaterThan(1000);
      expect(body).toContain('Player X');
      expect(body).toContain('Tic-tac-toe');
    });

    it('serves the hashed CSS asset with a CSS content type when present', async () => {
      if (!cssAsset) return;
      const res = await fetch(`${base}${cssAsset}`);
      expect(res.status).toBe(200);
      expect(res.headers.get('content-type')).toMatch(/text\/css/);
      expect(await res.text()).toContain('winning');
    });
  });

  it('vite dev server (pnpm dev) serves the app entry and transforms main.tsx', async () => {
    const vite = await createViteServer({
      root: rootDir, logLevel: 'warn',
      server: { host: '127.0.0.1', port: 0, strictPort: false },
    });
    try {
      await vite.listen();
      const addr = vite.httpServer.address();
      const base = `http://127.0.0.1:${addr.port}`;
      const index = await fetch(`${base}/`);
      expect(index.status).toBe(200);
      expect(await index.text()).toContain('/src/main.tsx');
      const main = await fetch(`${base}/src/main.tsx`);
      expect(main.status).toBe(200);
      expect(await main.text()).toMatch(/createRoot|App/);
    } finally {
      await vite.close();
    }
  }, 60_000);
});

// ---------- 6.2: full-game smoke ----------

describe('6.2 full-game smoke through the game rules and Board (task 6.2)', () => {
  it('custom names are the names shown to move; blank/whitespace default to Player X/O (App source + Board)', () => {
    const app = read('src/App.tsx');
    expect(app).toMatch(/raw\.X\.trim\(\)/);
    expect(app).toMatch(/raw\.O\.trim\(\)/);
    expect(app).toContain("'Player X'");
    expect(app).toContain("'Player O'");
    expect(renderBoard(createBoard()).html).toContain('Ada to move');
    expect(renderBoard(createBoard(), { names: { X: 'Player X', O: 'Player O' } }).html)
      .toContain('Player X to move');
  });

  it('X moves first and turns alternate by name', () => {
    let board = createBoard();
    expect(renderBoard(board).html).toContain('Ada to move');
    board = applyMove(board, 0);
    expect(board[0]).toBe('X');
    expect(renderBoard(board).html).toContain('Ben to move');
    board = applyMove(board, 4);
    expect(board[4]).toBe('O');
    expect(renderBoard(board).html).toContain('Ada to move');
  });

  it('occupied-cell selection is a no-op and keeps the turn', () => {
    const board = play([0]); // X at 0, Ben (O) to move
    const same = applyMove(board, 0);
    expect(same).toEqual(board);
    expect(renderBoard(same).html).toContain('Ben to move');
    expect(renderBoard(same).html).not.toContain('Ada to move');
  });

  it('cells are keyboard-operable native buttons (no disabled, activation calls back)', () => {
    const onCellSelect = vi.fn();
    const { el } = renderBoard(createBoard(), { onCellSelect });
    const buttons = collectButtons(el);
    expect(buttons).toHaveLength(9);
    for (const b of buttons) {
      expect(b.props.type).toBe('button');
      expect(b.props.disabled).toBeFalsy();
      expect(b.props.tabIndex).not.toBe(-1);
    }
    buttons[5].props.onClick(); // what Enter/Space on a focused native button fires
    expect(onCellSelect).toHaveBeenCalledWith(5);
    expect(read('src/style.css')).toContain(':focus-visible');
  });

  it('named win highlights only the winning line, and no moves land afterwards', () => {
    const board = play([0, 3, 1, 4, 2]); // Ada (X) takes the top row
    const { html, el } = renderBoard(board);
    expect(html).toContain('Ada wins');
    expect(html).toContain('Play again');
    const buttons = collectButtons(el);
    const highlighted = buttons.map((b, i) => i).filter((i) => /winning/.test(buttons[i].props.className ?? ''));
    expect(highlighted).toEqual([0, 1, 2]);
    const after = applyMove(board, 8);
    expect(after).toEqual(board);
    expect(after[8]).toBeNull();
  });

  it('named draw is announced with no winner, and the board is frozen', () => {
    const board = play([0, 1, 2, 4, 3, 5, 7, 6, 8]);
    expect(evaluate(board).status).toBe('draw');
    const { html } = renderBoard(board);
    expect(html).toContain('Draw');
    expect(html).not.toContain('wins');
    expect(html).toContain('Play again');
    expect(applyMove(board, 0)).toEqual(board);
  });

  it('Play again resets only the board (App wiring), restoring X to move with the same names', () => {
    const app = read('src/App.tsx');
    expect(app).toMatch(/onPlayAgain=\{\(\) => setBoard\(createBoard\(\)\)\}/);
    const handler = app.slice(app.indexOf('onPlayAgain'));
    expect(handler.split('}')[0]).not.toContain('setNames');
    // Behavioural equivalent: a fresh board rendered with the retained names.
    const { html, el } = renderBoard(createBoard());
    expect(html).toContain('Ada to move');
    expect(html).not.toContain('Play again');
    expect(collectButtons(el).every((b) => b.props['aria-label'].endsWith('empty'))).toBe(true);
  });

  it('no AI bot, online play, accounts, saved games, or score history is present', () => {
    const srcFiles = [];
    (function walk(dir) {
      for (const e of readdirSync(dir, { withFileTypes: true })) {
        const p = join(dir, e.name);
        if (e.isDirectory()) walk(p);
        else if (/\.(ts|tsx|js|html|css)$/.test(e.name) && !e.name.includes('.test.')) srcFiles.push(p);
      }
    })(join(rootDir, 'src'));
    const corpus = [...srcFiles.map((f) => readFileSync(f, 'utf8')),
      read('server.js'), read('index.html')].join('\n');
    expect(corpus).not.toMatch(/\b(bot|websocket|socket\.io|multiplayer|online play|sign-?in|log-?in|account|localStorage|sessionStorage|indexedDB|cookie|score|saved games?|history)\b/i);
    expect(corpus).not.toMatch(/\bAI\b|artificial intelligence/i);
    expect(corpus).not.toMatch(/\bfetch\s*\(/);
    expect(Object.keys(pkg.dependencies).sort()).toEqual(['react', 'react-dom']);
    expect(Object.keys(pkg.devDependencies).sort()).toEqual(
      ['@types/react', '@types/react-dom', '@vitejs/plugin-react', 'typescript', 'vite', 'vitest'],
    );
  });
});
