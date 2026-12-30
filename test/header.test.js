import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { test } from 'node:test';

const read = (p) => readFile(new URL(p, import.meta.url), 'utf8');

test('1.1 header wraps unchanged heading with a short tagline; lobby shown, game hidden', async () => {
  const html = await read('../index.html');

  const header = html.match(/<header>([\s\S]*?)<\/header>/);
  assert.ok(header, 'index.html contains a <header> element');
  assert.match(header[1], /<h1>Tic-tac-toe<\/h1>/, 'header contains the unchanged heading');

  const tagline = header[1].match(/<p>([^<]+)<\/p>/);
  assert.ok(tagline, 'header contains a tagline paragraph');
  const taglineText = tagline[1].trim();
  assert.ok(taglineText.length > 0, 'tagline is not empty');
  assert.ok(taglineText.length <= 80, `tagline is short: ${taglineText.length} chars`);

  assert.ok(
    html.indexOf('<header>') < html.indexOf('id="lobby"'),
    'header appears before the lobby',
  );

  // Lobby shown on first load; game section stays hidden until a game starts.
  assert.match(html, /<section id="lobby"[^>]*>/);
  assert.doesNotMatch(html, /<section id="lobby"[^>]*\bhidden\b/);
  assert.match(html, /<section id="game" hidden>/);

  // Every existing id and aria label is preserved.
  for (const id of ['lobby', 'invite', 'game', 'players', 'status', 'board', 'result', 'rematch', 'message']) {
    assert.match(html, new RegExp(`id="${id}"`), id);
  }
  assert.match(html, /aria-label="Create or join a game"/);
  assert.match(html, /aria-label="Invite"/);
});
