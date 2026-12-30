import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

// --- tiny CSS inspection helpers (no dependency) ---

// Split CSS into top-level blocks: [{ prelude, body }] for rules and @media.
function parseBlocks(css) {
  const blocks = [];
  let i = 0;
  const n = css.length;
  while (i < n) {
    // skip whitespace/comments
    while (i < n && /\s/.test(css[i])) i++;
    if (css.startsWith('/*', i)) {
      const end = css.indexOf('*/', i);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (i >= n) break;
    const start = i;
    // find opening brace
    let brace = -1;
    for (let j = i; j < n; j++) {
      if (css[j] === '{') { brace = j; break; }
      if (css[j] === ';') break; // stray statement
    }
    if (brace === -1) break;
    const prelude = css.slice(start, brace).trim();
    // find matching close (one nesting level for @media)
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

function varMap(body) {
  const m = new Map();
  for (const { prop, value } of parseDeclarations(body)) {
    if (prop.startsWith('--')) m.set(prop, value);
  }
  return m;
}

// Extract the inner :root block from a dark media body.
function darkRootVars(css) {
  const blocks = parseBlocks(css);
  const media = blocks.find((b) => b.prelude.startsWith('@media') && /prefers-color-scheme:\s*dark/.test(b.prelude));
  assert.ok(media, 'contains @media (prefers-color-scheme: dark)');
  const inner = parseBlocks(media.body).find((b) => b.prelude === ':root');
  assert.ok(inner, 'dark media contains a :root override block');
  return varMap(inner.body);
}

function rootVars(css) {
  const blocks = parseBlocks(css);
  const root = blocks.find((b) => b.prelude === ':root');
  assert.ok(root, 'contains a top-level :root block');
  return { root, vars: varMap(root.body) };
}

// --- colour helpers ---

function parseColor(value) {
  const v = value.trim().toLowerCase();
  const named = { white: [255, 255, 255], black: [0, 0, 0] };
  if (named[v]) return named[v];
  let m = /^#([0-9a-f]{3})$/.exec(v);
  if (m) return [...m[1]].map((c) => parseInt(c + c, 16));
  m = /^#([0-9a-f]{6})$/.exec(v);
  if (m) return [0, 2, 4].map((i) => parseInt(m[1].slice(i, i + 2), 16));
  m = /^rgba?\(([^)]+)\)$/.exec(v);
  if (m) {
    const parts = m[1].split(',').map((s) => s.trim());
    return parts.slice(0, 3).map((s) => Math.round(parseFloat(s)));
  }
  throw new Error(`Cannot parse colour: ${value}`);
}

function luminance([r, g, b]) {
  const f = (c) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
}

function contrast(fg, bg) {
  const l1 = luminance(fg);
  const l2 = luminance(bg);
  const [hi, lo] = l1 >= l2 ? [l1, l2] : [l2, l1];
  return (hi + 0.05) / (lo + 0.05);
}

// Required palette variables (task 2.1). Names are ours to choose where the
// task lists a role rather than a literal name; --x / --o are named by the task.
const REQUIRED = [
  '--bg', '--surface', '--text', '--muted', '--border',
  '--primary', '--primary-text',
  '--copy', '--copy-text',
  '--rematch', '--rematch-text',
  '--tile', '--x', '--o',
  '--error', '--focus-ring',
];

test('2.1 :root defines the bright palette once, keeps color-scheme and font stack', async () => {
  const css = await read('../src/style.css');
  const { root, vars } = rootVars(css);
  const rootDecls = parseDeclarations(root.body);
  assert.ok(rootDecls.some((d) => d.prop === 'color-scheme' && /light/.test(d.value) && /dark/.test(d.value)),
    ':root keeps color-scheme: light dark');
  assert.ok(rootDecls.some((d) => d.prop === 'font-family' && /system-ui/.test(d.value)),
    ':root keeps the system font stack');
  for (const name of REQUIRED) {
    assert.ok(vars.has(name), `:root defines ${name}`);
    assert.notEqual(vars.get(name), '', `${name} has a value`);
  }
});

test('2.1 dark media overrides every palette variable with a different value', async () => {
  const css = await read('../src/style.css');
  const { vars } = rootVars(css);
  const dark = darkRootVars(css);
  for (const name of REQUIRED) {
    assert.ok(dark.has(name), `dark :root overrides ${name}`);
    assert.notEqual(dark.get(name), vars.get(name), `dark ${name} differs from light`);
  }
});

test('2.1 --x and --o differ from each other in each scheme', async () => {
  const css = await read('../src/style.css');
  const { vars } = rootVars(css);
  const dark = darkRootVars(css);
  assert.notEqual(vars.get('--x'), vars.get('--o'), 'light --x differs from --o');
  assert.notEqual(dark.get('--x'), dark.get('--o'), 'dark --x differs from --o');
});

test('2.1 page text and heading are clearly readable in both schemes', async () => {
  const css = await read('../src/style.css');
  const { vars } = rootVars(css);
  const dark = darkRootVars(css);
  // body text sits on the page background; headings sit on card surface/page.
  for (const [label, v] of [['light', vars], ['dark', dark]]) {
    const textOnBg = contrast(parseColor(v.get('--text')), parseColor(v.get('--bg')));
    assert.ok(textOnBg >= 4.5, `${label}: --text on --bg contrast ${textOnBg.toFixed(2)} >= 4.5`);
    const textOnSurface = contrast(parseColor(v.get('--text')), parseColor(v.get('--surface')));
    assert.ok(textOnSurface >= 4.5, `${label}: --text on --surface contrast ${textOnSurface.toFixed(2)} >= 4.5`);
    const mutedOnBg = contrast(parseColor(v.get('--muted')), parseColor(v.get('--bg')));
    assert.ok(mutedOnBg >= 4.5, `${label}: --muted on --bg contrast ${mutedOnBg.toFixed(2)} >= 4.5`);
    const primaryText = contrast(parseColor(v.get('--primary-text')), parseColor(v.get('--primary')));
    assert.ok(primaryText >= 4.5, `${label}: --primary-text on --primary contrast ${primaryText.toFixed(2)} >= 4.5`);
    // X/O marks must read on the tile background.
    for (const mark of ['--x', '--o']) {
      const c = contrast(parseColor(v.get(mark)), parseColor(v.get('--tile')));
      assert.ok(c >= 3, `${label}: ${mark} on --tile contrast ${c.toFixed(2)} >= 3 (large marks)`);
    }
    const err = contrast(parseColor(v.get('--error')), parseColor(v.get('--bg')));
    assert.ok(err >= 4.5, `${label}: --error on --bg contrast ${err.toFixed(2)} >= 4.5`);
  }
});

test('2.1 element rules reference variables only (no hard-coded colours outside :root)', async () => {
  const css = await read('../src/style.css');
  const blocks = parseBlocks(css);
  // Colour-bearing values outside :root must be var(...) references / transparent / currentColor.
  const colourish = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsl\(|\bwhite\b|\bblack\b/;
  for (const block of blocks) {
    if (block.prelude === ':root') continue;
    const checkBody = (body, prelude) => {
      for (const { prop, value } of parseDeclarations(body)) {
        if (prop.startsWith('--')) {
          assert.fail(`${prelude} defines ${prop} outside :root`);
        }
        // Strip var(...) references, then look for leftover hard-coded colours.
        const stripped = value.replace(/var\([^)]*\)/g, '');
        assert.doesNotMatch(stripped, colourish,
          `${prelude} ${prop}: hard-coded colour in "${value}" (use a variable)`);
      }
    };
    if (block.prelude.startsWith('@media')) {
      // Inside the dark media, only the :root override may carry colours.
      for (const inner of parseBlocks(block.body)) {
        if (inner.prelude === ':root') continue;
        checkBody(inner.body, inner.prelude);
      }
    } else {
      checkBody(block.body, block.prelude);
    }
  }
});

test('2.2 [hidden] guard is kept and no external assets or packages are added', async () => {
  const css = await read('../src/style.css');
  const html = await read('../index.html');
  const pkg = JSON.parse(await read('../package.json'));

  assert.match(css, /\[hidden\]\s*\{\s*display:\s*none\s*!important\s*;?\s*\}/,
    'keeps [hidden] { display: none !important; }');

  for (const [label, text] of [['style.css', css], ['index.html', html]]) {
    assert.doesNotMatch(text, /@import/, `${label} has no @import`);
    assert.doesNotMatch(text, /url\(\s*['"]?https?:\/\//, `${label} has no external url(...)`);
    assert.doesNotMatch(text, /<img\b/, `${label} has no images`);
    assert.doesNotMatch(text, /fonts\.googleapis|fonts\.gstatic/, `${label} loads no external fonts`);
  }

  assert.equal(pkg.dependencies, undefined, 'package.json has no dependencies');
  assert.equal(pkg.devDependencies, undefined, 'package.json has no devDependencies');
});
