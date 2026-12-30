import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

// --- tiny CSS inspection helpers (no dependency), mirroring palette.test.js ---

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

// Top-level rules by selector (skips @media internals, whose :root palette
// group 2 already covers).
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

test('3.1 .panel, #invite and #game read as rounded surface cards', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  for (const selector of ['.panel', '#invite', '#game']) {
    // Card surface from the surface variable.
    assert.match(decl(rules, selector, 'background'), /var\(--surface\)/,
      `${selector} uses the surface variable for its background`);
    // Rounded corners.
    const radius = parseLength(decl(rules, selector, 'border-radius'));
    assert.ok(radius !== null && radius > 2, `${selector} has rounded corners (got ${radius}px)`);
    // Padding on all sides.
    const padding = decl(rules, selector, 'padding');
    const parts = padding.trim().split(/\s+/).map(parseLength);
    assert.ok(parts.every((v) => v !== null && v >= 8),
      `${selector} padding gives the card breathing room (got "${padding}")`);
  }

  // A clear border and/or shadow separates each card from the page.
  for (const selector of ['.panel']) {
    assert.match(decl(rules, selector, 'border'), /var\(--border\)/,
      `${selector} has a clear border from the border variable`);
  }
  for (const selector of ['#invite', '#game']) {
    const bordered = hasProp(rules, selector, 'border') && /var\(--border\)/.test(decl(rules, selector, 'border'));
    const shadowed = hasProp(rules, selector, 'box-shadow');
    assert.ok(bordered || shadowed, `${selector} has a clear border or shadow`);
  }

  // Cards stay inside their container instead of overflowing:
  // border-box sizing, and #invite/#game stretch to the column width.
  assert.equal(decl(rules, '.panel', 'box-sizing'), 'border-box');
  assert.equal(decl(rules, '#invite', 'box-sizing'), 'border-box');
  assert.equal(decl(rules, '#game', 'box-sizing'), 'border-box');
  assert.match(decl(rules, '#invite', 'width'), /100%/);
  assert.match(decl(rules, '#game', 'width'), /100%/);
});

test('3.1 main.js adds no wrapper elements and assigns no card classes itself', async () => {
  const js = await read('../src/main.js');
  // The card classes are CSS hooks only; main.js must not grow wrappers.
  assert.doesNotMatch(js, /\bcard\b/, 'main.js mentions no card wrapper');
  assert.doesNotMatch(js, /createElement\(\s*['"]div['"]\s*\)/, 'main.js wraps nothing in extra divs');
});

test('3.2 .primary is one strong filled style; .copy and .rematch-btn are distinct secondaries', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  const primaryBg = decl(rules, '.primary', 'background');
  assert.match(primaryBg, /^var\(--primary\)$/, '.primary is filled with the primary variable');
  assert.match(decl(rules, '.primary', 'color'), /var\(--primary-text\)/);
  assert.match(decl(rules, '.primary', 'border'), /var\(--primary\)/,
    '.primary border matches its fill');

  const copyBg = decl(rules, '.copy', 'background');
  assert.match(copyBg, /^var\(--copy\)$/, '.copy is filled with its own variable');
  assert.match(decl(rules, '.copy', 'color'), /var\(--copy-text\)/);
  assert.match(decl(rules, '.copy', 'border'), /var\(--copy\)/);

  const rematchBg = decl(rules, '.rematch-btn', 'background');
  assert.match(rematchBg, /^var\(--rematch\)$/, '.rematch-btn is filled with its own variable');
  assert.match(decl(rules, '.rematch-btn', 'color'), /var\(--rematch-text\)/);
  assert.match(decl(rules, '.rematch-btn', 'border'), /var\(--rematch\)/);

  // All three button styles clearly differ from one another.
  assert.notEqual(primaryBg, copyBg);
  assert.notEqual(primaryBg, rematchBg);
  assert.notEqual(copyBg, rematchBg);
  assert.notEqual(decl(rules, '.primary', 'color'), decl(rules, '.copy', 'color'));
  assert.notEqual(decl(rules, '.copy', 'color'), decl(rules, '.rematch-btn', 'color'));

  // The existing assignments in main.js are untouched (shared primary, copy, rematch).
  const js = await read('../src/main.js');
  assert.equal((js.match(/'primary'/g) ?? []).length, 4, 'Create, Join, Play the bot and Play together (same-device) all use primary');
  assert.match(js, /copyButton/);
  assert.match(js, /'copy'/);
  assert.match(js, /'rematch-btn'/);
});

test('3.3 inputs are clearly outlined fields; badges, invite, status, result and error stand out', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  // name-input / code-input: clearly outlined, ready for typing.
  for (const selector of ['.name-input', '.code-input']) {
    assert.match(decl(rules, selector, 'border'), /var\(--border\)/,
      `${selector} has a clear border`);
    assert.match(decl(rules, selector, 'background'), /var\(--surface\)/,
      `${selector} sits on the surface background`);
    assert.match(decl(rules, selector, 'color'), /var\(--text\)/);
    const padding = parseLength(decl(rules, selector, 'padding').trim().split(/\s+/)[0]);
    assert.ok(padding !== null && padding >= 4, `${selector} has comfortable padding`);
    assert.equal(decl(rules, selector, 'box-sizing'), 'border-box');
  }

  // player badges: pill-like, emphasised, distinct from plain text.
  assert.match(decl(rules, '.player', 'background'), /var\(--tile\)/,
    '.player badge has a tile-coloured background');
  assert.match(decl(rules, '.player', 'border'), /var\(--border\)/);
  const playerRadius = parseLength(decl(rules, '.player', 'border-radius'));
  assert.ok(playerRadius !== null && playerRadius >= 8, '.player is a rounded badge');
  assert.ok(['600', '700', 'bold'].includes(decl(rules, '.player', 'font-weight')),
    '.player badge text is emphasised');

  // invite-link / invite-code: distinct invite elements, link still wrappable.
  assert.match(decl(rules, '.invite-link', 'background'), /var\(--tile\)/);
  assert.match(decl(rules, '.invite-link', 'border'), /var\(--border\)/);
  assert.ok(hasProp(rules, '.invite-link', 'border-radius'), '.invite-link is a boxed element');
  assert.match(decl(rules, '.invite-link', 'overflow-wrap'), /anywhere|break-word/,
    '.invite-link wraps a long link inside its card');
  assert.match(decl(rules, '.invite-link', 'word-break'), /break-all|break-word|normal/);

  assert.match(decl(rules, '.invite-code', 'background'), /var\(--surface\)/);
  assert.match(decl(rules, '.invite-code', 'border'), /var\(--border\)/);
  assert.ok(hasProp(rules, '.invite-code', 'border-radius'), '.invite-code is a boxed element');
  assert.ok(['600', '700', 'bold'].includes(decl(rules, '.invite-code', 'font-weight')),
    '.invite-code stands out (emphasised)');
  assert.notEqual(decl(rules, '.invite-link', 'background'), decl(rules, '.invite-code', 'background'),
    'invite link and code look distinct');

  // #status: the turn/waiting line, emphasised.
  assert.equal(decl(rules, '#status', 'text-align'), 'center');
  assert.ok(
    ['600', '700', 'bold'].includes(decl(rules, '#status', 'font-weight')) ||
    hasProp(rules, '#status p', 'font-weight'),
    '#status text is emphasised',
  );

  // result-text: heavily emphasised.
  const resultWeight = parseInt(decl(rules, '.result-text', 'font-weight'), 10);
  assert.ok(resultWeight >= 700, '.result-text is bold');
  const resultSize = decl(rules, '.result-text', 'font-size');
  assert.ok(parseFloat(resultSize) >= 1.15, '.result-text is larger than body text');

  // error: coloured from the error variable, emphasised, clearly readable.
  assert.match(decl(rules, '.error', 'color'), /var\(--error\)/);
  assert.ok(
    ['600', '700', 'bold'].includes(decl(rules, '.error', 'font-weight')) ||
    hasProp(rules, '.error', 'font-weight'),
    '.error is emphasised',
  );
});

test('3.4 one :focus-visible rule covers inputs, buttons and cells with no outline removal', async () => {
  const css = await read('../src/style.css');
  const rules = rulesBySelector(css);

  // Exactly one focus-visible rule, in a single selector list.
  const focusBlocks = parseBlocks(css)
    .filter((b) => !b.prelude.startsWith('@') && b.prelude.includes(':focus-visible'));
  assert.equal(focusBlocks.length, 1, `exactly one :focus-visible rule (got ${focusBlocks.length})`);

  // Inputs, all buttons and board cells are covered.
  const selectors = focusBlocks[0].prelude.split(',').map((s) => s.trim());
  for (const needed of ['input', 'button', '.cell']) {
    assert.ok(selectors.includes(needed) || selectors.some((s) => s.startsWith(needed)),
      `:focus-visible covers ${needed} (got ${selectors.join(', ')})`);
  }

  // The rule makes focus clearly visible from the focus variable.
  const decls = parseDeclarations(focusBlocks[0].body);
  const outline = decls.find((d) => d.prop === 'outline');
  assert.ok(outline, ':focus-visible sets an outline');
  assert.match(outline.value, /var\(--focus-ring\)/, 'outline uses the focus variable');
  assert.doesNotMatch(outline.value, /\bnone\b/, 'outline is never none');

  // No rule anywhere removes an outline (or anything else) without replacing it.
  assert.doesNotMatch(css, /outline\s*:\s*(none|0)\b/, 'no outline removal in the stylesheet');

  // The visible outline lives on its own rule, keyed by :focus-visible only.
  assert.ok(rules.has('input:focus-visible'), 'inputs get a keyboard-only focus style');
  assert.ok(rules.has('button:focus-visible'), 'buttons get a keyboard-only focus style');
  assert.ok(rules.has('.cell:focus-visible'), 'cells get a keyboard-only focus style');
});
