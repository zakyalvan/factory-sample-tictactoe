import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

// --- tiny CSS inspection helpers (no dependency), mirroring palette/cards tests ---

function parseBlocks(css) {
  const blocks = [];
  let i = 0;
  const n = css.length;
  while (i < n) {
    while (i < n && /\s/.test(css[i])) i++;
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (i >= n) break;
    const start = i;
    let brace = -1;
    for (let j = i; j < n; j++) {
      if (css[j] === '{') { brace = j; break; }
      if (css[j] === ';') break;
    }
    if (brace === -1) break;
    const prelude = css.slice(start, brace).trim();
    let depth = 0;
    let end = brace;
    for (let j = brace; j < n; j++) {
      if (css[j] === '{') depth++;
      else if (css[j] === '}') { depth--; if (depth === 0) { end = j; break; } }
    }
    const body = css.slice(brace + 1, end);
    blocks.push({ prelude, body });
    i = end + 1;
  }
  return blocks;
}

function parseDeclarations(body) {
  const decls = [];
  const clean = body.replace(/\/\*[\s\S]*?\*\//g, '');
  for (const part of clean.split(';')) {
    const idx = part.indexOf(':');
    if (idx === -1) continue;
    const prop = part.slice(0, idx).trim();
    const value = part.slice(idx + 1).trim();
    if (prop) decls.push({ prop, value });
  }
  return decls;
}

function rulesBySelector(css) {
  const map = new Map();
  for (const block of parseBlocks(css)) {
    if (block.prelude.startsWith('@')) continue;
    for (const sel of block.prelude.split(',').map((s) => s.trim())) {
      const existing = map.get(sel) ?? [];
      existing.push(...parseDeclarations(block.body));
      map.set(sel, existing);
    }
  }
  return map;
}

function decl(rules, selector, prop) {
  const list = rules.get(selector);
  assert.ok(list, `stylesheet has a rule for ${selector}`);
  const found = [...list].reverse().find((d) => d.prop === prop);
  assert.ok(found, `${selector} sets ${prop}`);
  return found.value;
}

function hasProp(rules, selector, prop) {
  const list = rules.get(selector);
  return !!list && list.some((d) => d.prop === prop);
}

function parseLength(value) {
  const m = /^([\d.]+)(px|rem|em)?$/.exec(value.trim());
  return m ? parseFloat(m[1]) * (m[2] === 'px' ? 1 : 16) : null;
}

function fontWeightValue(value) {
  const v = value.trim().toLowerCase();
  if (v === 'bold') return 700;
  if (v === 'bolder') return 700;
  const n = parseInt(v, 10);
  return Number.isNaN(n) ? null : n;
}

function rootVars(css) {
  const root = parseBlocks(css).find((b) => b.prelude === ':root');
  assert.ok(root, 'contains a top-level :root block');
  const vars = new Map();
  for (const { prop, value } of parseDeclarations(root.body)) {
    if (prop.startsWith('--')) vars.set(prop, value);
  }
  return vars;
}

function darkRootVars(css) {
  const media = parseBlocks(css).find(
    (b) => b.prelude.startsWith('@media') && /prefers-color-scheme:\s*dark/.test(b.prelude),
  );
  assert.ok(media, 'contains @media (prefers-color-scheme: dark)');
  const inner = parseBlocks(media.body).find((b) => b.prelude === ':root');
  assert.ok(inner, 'dark media contains a :root override block');
  const vars = new Map();
  for (const { prop, value } of parseDeclarations(inner.body)) {
    if (prop.startsWith('--')) vars.set(prop, value);
  }
  return vars;
}

test('4.1 render() adds cell-x for X and cell-o for O alongside cell, neither for empty', async () => {
  const js = await read('../src/main.js');

  // The online cell-rendering site still creates a button whose text is the
  // mark (rendered as textContent by el()), now with the mark class added.
  // Same-device play (add-same-device-game 3.2) adds a second, local site in
  // renderLocal() that mirrors this mapping; the online site is unchanged.
  assert.match(js, /el\('button',\s*mark \?\? '',/,
    'cell is still created as a button with the mark as its text');
  assert.match(js, /mark === 'X'[^;\n]*cell-x/, 'X cells get the cell-x class');
  assert.match(js, /mark === 'O'[^;\n]*cell-o/, 'O cells get the cell-o class');
  assert.match(js, /'cell'|`cell|\bcell\b[^;\n]*cell-x/, 'cells keep the cell class');
  assert.equal((js.match(/el\('button',\s*mark/g) ?? []).length, 2,
    'one online cell-rendering site plus one same-device renderLocal site');

  // The exact mapping at the site: X -> cell-x, O -> cell-o, and anything
  // else (empty cells) to no modifier — so empty cells keep only 'cell'.
  assert.match(js, /mark === 'X' \? ' cell-x' : mark === 'O' \? ' cell-o' : ''/,
    "the site maps X->cell-x, O->cell-o and anything else (empty) to no modifier");

  // Nothing else at the site changes: type, disabled via isCellEnabled,
  // aria-label and the /moves click handler are untouched (client.test.js
  // also guards createElement/textContent, no innerHTML, EventSource,
  // /moves and /rematch globally).
  const site = js.slice(js.indexOf("el('button', mark"));
  const window = site.slice(0, site.indexOf('boardBox.append(cell)'));
  assert.match(window, /cell\.type = 'button'/, 'cell button type is untouched');
  assert.match(window, /cell\.disabled = !isCellEnabled\(state, myMark, index\)/,
    'disabled still comes from isCellEnabled');
  assert.match(window, /setAttribute\('aria-label',\s*`Cell \$\{index \+ 1\}, \$\{mark \?\? 'empty'\}`\)/,
    'aria-label is untouched');
  assert.match(window, /addEventListener\('click'/, 'click handler is untouched');
  assert.match(window, /\/moves/, 'click handler still posts to /moves');
});

test('4.2 .cell is a solid bold tile and #board stays a 3-column grid sized against its card', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  // Solid tile: tile-variable background (not transparent), clear border,
  // rounded corners, square aspect kept.
  assert.match(decl(rules, '.cell', 'background'), /var\(--tile\)/,
    '.cell uses the tile-background variable');
  assert.doesNotMatch(decl(rules, '.cell', 'background'), /transparent/,
    '.cell is a solid tile, not transparent');
  assert.match(decl(rules, '.cell', 'border'), /var\(--border\)/,
    '.cell has a clear border from the border variable');
  const radius = parseLength(decl(rules, '.cell', 'border-radius'));
  assert.ok(radius !== null && radius > 2, `.cell has rounded corners (got ${radius}px)`);
  assert.match(decl(rules, '.cell', 'aspect-ratio'), /^1(?:\s*\/\s*1)?$/,
    '.cell keeps aspect-ratio: 1');

  // Large bold marks inside the tile.
  const weight = fontWeightValue(decl(rules, '.cell', 'font-weight'));
  assert.ok(weight !== null && weight >= 700, `.cell marks are bold (got ${weight})`);
  const size = parseLength(decl(rules, '.cell', 'font-size'));
  assert.ok(size !== null && size >= 32, `.cell marks are large (got ${size}px)`);

  // Board: three-column responsive grid sized against its card.
  assert.equal(decl(rules, '#board', 'display'), 'grid', '#board is a grid');
  assert.match(decl(rules, '#board', 'grid-template-columns'), /repeat\(\s*3\s*,\s*1fr\s*\)/,
    '#board keeps three columns');
  assert.equal(decl(rules, '#board', 'width').replace(/\s+/g, ' '), 'min(100%, 20rem)',
    '#board is sized width: min(100%, 20rem) against its card');
});

test('4.2 .cell-x and .cell-o are coloured from --x/--o and differ in both schemes', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  assert.match(decl(rules, '.cell-x', 'color'), /var\(--x\)/, '.cell-x uses the --x variable');
  assert.match(decl(rules, '.cell-o', 'color'), /var\(--o\)/, '.cell-o uses the --o variable');

  const light = rootVars(css);
  const dark = darkRootVars(css);
  for (const [label, vars] of [['light', light], ['dark', dark]]) {
    assert.notEqual(vars.get('--x'), vars.get('--o'),
      `${label}: --x and --o differ so X and O differ by colour as well as letter`);
  }
});

test('4.2 .cell:disabled restores full opacity and mark colour, keeping the disabled cursor', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  // Full opacity, so the global button:disabled dimming cannot wash out marks.
  assert.equal(decl(rules, '.cell:disabled', 'opacity'), '1',
    '.cell:disabled restores full opacity');
  // Disabled cursor is kept (not a pointer).
  assert.equal(decl(rules, '.cell:disabled', 'cursor'), 'default',
    '.cell:disabled keeps the disabled cursor');
  assert.match(decl(rules, 'button:disabled', 'opacity'), /0\./,
    'the global button:disabled dimming still exists for other buttons');

  // Mark colour is restored when disabled: the X/O colours are re-applied
  // under :disabled (or .cell:disabled itself must not override the mark
  // colour with a generic colour that would wash X/O out).
  const xDisabled = hasProp(rules, '.cell-x:disabled', 'color')
    ? decl(rules, '.cell-x:disabled', 'color')
    : null;
  const oDisabled = hasProp(rules, '.cell-o:disabled', 'color')
    ? decl(rules, '.cell-o:disabled', 'color')
    : null;
  assert.ok(xDisabled === null || /var\(--x\)/.test(xDisabled),
    '.cell-x:disabled, if coloured, restores the --x mark colour');
  assert.ok(oDisabled === null || /var\(--o\)/.test(oDisabled),
    '.cell-o:disabled, if coloured, restores the --o mark colour');
  if (!hasProp(rules, '.cell:disabled', 'color')) {
    // No colour override on .cell:disabled means .cell-x/.cell-o colours stand.
    assert.match(decl(rules, '.cell-x', 'color'), /var\(--x\)/);
    assert.match(decl(rules, '.cell-o', 'color'), /var\(--o\)/);
  } else {
    assert.fail('.cell:disabled must not override the X/O mark colours with one generic colour');
  }
});
