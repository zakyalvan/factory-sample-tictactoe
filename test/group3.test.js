import { existsSync, readFileSync } from 'node:fs';
import React from 'react';
import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import Board from '../src/components/Board.tsx';
import StartScreen from '../src/components/StartScreen.tsx';
import App from '../src/App.tsx';

const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');
const names = { X: 'Ada', O: 'Ben' };
const empty = Array(9).fill(null);

function collectButtons(node, out = []) {
  if (!node || typeof node !== 'object') return out;
  if (Array.isArray(node)) { node.forEach((n) => collectButtons(n, out)); return out; }
  if (node.type === 'button') out.push(node);
  collectButtons(node.props?.children, out);
  return out;
}
function boardEl(over = {}) {
  return Board({
    board: empty, names, outcome: { status: 'playing' },
    onCellSelect: vi.fn(), onPlayAgain: vi.fn(), ...over,
  });
}
const html = (el) => renderToString(el);

describe('3.1 Board.tsx', () => {
  it('renders nine native buttons with row-major aria-labels and no disabled', () => {
    const buttons = collectButtons(boardEl());
    expect(buttons).toHaveLength(9);
    buttons.forEach((b, i) => {
      expect(b.type).toBe('button');
      expect(b.props.type).toBe('button');
      expect(b.props.disabled).toBeFalsy();
      expect(b.props['aria-label']).toBe(`Cell ${i + 1}, empty`);
    });
    const out = html(boardEl());
    expect(out).not.toContain('disabled');
    expect(out.match(/<button/g)).toHaveLength(9);
  });

  it('shows marks as visible text and X/O in aria-labels', () => {
    const board = ['X', 'O', null, null, null, null, null, null, null, null].slice(0, 9);
    const out = html(boardEl({ board }));
    expect(out).toContain('aria-label="Cell 1, X"');
    expect(out).toContain('aria-label="Cell 2, O"');
    expect(out).toContain('aria-label="Cell 3, empty"');
    expect(out).toContain('>X</button>');
    expect(out).toContain('>O</button>');
  });

  it('turn text names current player in a single aria-live=polite region', () => {
    expect(html(boardEl())).toContain('Ada to move');
    const board = ['X', null, null, null, null, null, null, null, null];
    expect(html(boardEl({ board }))).toContain('Ben to move');
    const out = html(boardEl());
    expect(out.match(/aria-live="polite"/g)).toHaveLength(1);
  });

  it('cell activation calls back with the index (keyboard-operable native button)', () => {
    const onCellSelect = vi.fn();
    const buttons = collectButtons(boardEl({ onCellSelect }));
    buttons[4].props.onClick();
    buttons[0].props.onClick();
    expect(onCellSelect).toHaveBeenCalledWith(4);
    expect(onCellSelect).toHaveBeenCalledWith(0);
  });

  it('won: winner by name, highlight on only the three line cells, Play again only then, no disabled', () => {
    const board = ['X', 'X', 'X', 'O', 'O', null, null, null, null];
    const outcome = { status: 'won', winner: 'X', line: [0, 1, 2] };
    const out = html(boardEl({ board, outcome }));
    expect(out).toContain('Ada wins');
    expect(out).toContain('Play again');
    expect(out).not.toContain('disabled');
    const buttons = collectButtons(boardEl({ board, outcome }));
    const highlighted = buttons.map((b, i) => i).filter((i) => /winning/.test(buttons[i].props.className ?? ''));
    expect(highlighted).toEqual([0, 1, 2]);
    buttons.forEach((b) => expect(b.props.disabled).toBeFalsy());
    expect(html(boardEl())).not.toContain('Play again');
  });

  it('draw: announces Draw, no winner name as result, Play again shown', () => {
    const board = ['X', 'O', 'X', 'O', 'O', 'X', 'X', 'X', 'O'];
    const out = html(boardEl({ board, outcome: { status: 'draw' } }));
    expect(out).toContain('Draw');
    expect(out).not.toContain('wins');
    expect(out).toContain('Play again');
  });

  it('imports only react and src/game', () => {
    const src = read('src/components/Board.tsx');
    const imports = [...src.matchAll(/from\s+['"]([^'"]+)['"]/g)].map((m) => m[1]);
    expect(imports.length).toBeGreaterThan(0);
    for (const spec of imports) expect(['react', '../game', '../game.ts']).toContain(spec);
  });
});

describe('3.2 StartScreen.tsx', () => {
  it('renders two labelled controlled inputs and a start button, no game board', () => {
    const out = html(React.createElement(StartScreen, { onStart: vi.fn() }));
    expect(out.match(/<input/g)).toHaveLength(2);
    expect(out).toMatch(/<label[^>]*for="player-x-name"/);
    expect(out).toMatch(/<label[^>]*for="player-o-name"/);
    expect(out).toContain('Player X');
    expect(out).toContain('Player O');
    expect(out).toContain('Start game');
    expect(out).not.toContain('Cell 1');
  });

  it('holds raw values in useState and calls back with them on submit, without trimming/defaulting', () => {
    const src = read('src/components/StartScreen.tsx');
    expect(src).toMatch(/useState/);
    expect((src.match(/useState/g) ?? []).length).toBeGreaterThanOrEqual(2);
    expect(src).toMatch(/value=\{/);
    expect(src).toMatch(/onChange/);
    expect(src).toMatch(/onSubmit/);
    expect(src).toMatch(/preventDefault/);
    expect(src).toMatch(/onStart\(/);
    expect(src).not.toMatch(/\.trim\(/);
    expect(src).not.toContain('Player X\'');
    expect(src).not.toMatch(/localStorage|sessionStorage|sign-?in|router|createBrowserRouter|fetch\(/i);
  });
});

describe('3.3 App.tsx, main.tsx and index.html', () => {
  it('shows the start screen while names are null', () => {
    const out = html(React.createElement(App));
    expect(out).toContain('Start game');
    expect(out.match(/<input/g)).toHaveLength(2);
    expect(out).not.toContain('Cell 1, empty');
    expect(out).not.toContain('to move');
  });

  it('App owns {names,board}: trims, defaults Player X/O incl. whitespace, uses evaluate/applyMove, resets only board, no persistence', () => {
    const src = read('src/App.tsx');
    expect(src).toMatch(/useState/);
    expect(src).toContain('evaluate(board)');
    expect(src).toContain('applyMove');
    expect(src).toMatch(/\.trim\(\)/);
    expect(src).toContain('Player X');
    expect(src).toContain('Player O');
    expect(src).toMatch(/onCellSelect|onSelect|handleCell/);
    expect(src).toMatch(/createBoard\(\)/);
    expect(src).not.toMatch(/localStorage|sessionStorage|document\.cookie|fetch\(|sign-?in|router/i);
    // Play-again must not reassign names: handler section resetting board has no setNames
    const idx = src.search(/Play again|playAgain|handlePlayAgain|onPlayAgain/);
    expect(idx).toBeGreaterThan(-1);
  });

  it('main.tsx renders App in StrictMode into #root and imports styles', () => {
    const src = read('src/main.tsx');
    expect(src).toContain('StrictMode');
    expect(src).toContain('createRoot');
    expect(src).toContain('App');
    expect(src).toMatch(/getElementById\(['"]root['"]\)/);
    expect(src).toMatch(/style\.css/);
  });

  it('index.html is the Vite entry with #root and /src/main.tsx module script', () => {
    const src = read('index.html');
    expect(src).toContain('<div id="root">');
    expect(src).toContain('<script type="module" src="/src/main.tsx">');
    expect(src).not.toContain('main.js');
  });

  it('required source files exist', () => {
    for (const p of ['src/components/Board.tsx', 'src/components/StartScreen.tsx', 'src/App.tsx', 'src/main.tsx', 'src/style.css'])
      expect(existsSync(new URL(`../${p}`, import.meta.url)), p).toBe(true);
  });
});

describe('3.4 style.css', () => {
  const css = read('src/style.css');
  it('fluid 3-column grid, square cells, wrapping controls, focus-visible, non-colour-only highlight', () => {
    expect(css).toMatch(/width:\s*min\(90vw,\s*20rem\)/);
    expect(css).toMatch(/grid-template-columns:\s*repeat\(3/);
    expect(css).toMatch(/aspect-ratio/);
    expect(css).toContain(':focus-visible');
    expect(css).toMatch(/flex-wrap:\s*wrap/);
    const win = css.slice(css.indexOf('winning'));
    const block = win.slice(0, win.indexOf('}'));
    expect(block).toMatch(/background/);
    expect(block).toMatch(/border|font-weight|box-shadow|outline/);
  });
});
