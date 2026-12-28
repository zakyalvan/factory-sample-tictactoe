import assert from 'node:assert/strict';
import { after, before, test } from 'node:test';
import { createApp } from '../server.js';

const app = createApp();
let address;

before(async () => {
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${app.address().port}`;
});

after(() => new Promise((resolve) => app.close(resolve)));

test('serves the page', async () => {
  const response = await fetch(`${address}/`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /text\/html/);
  assert.match(await response.text(), /<h1>Tic-tac-toe<\/h1>/);
});

test('serves the code of the page', async () => {
  const response = await fetch(`${address}/src/board.js`);

  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /javascript/);
});

test('serves nothing outside the page', async () => {
  for (const path of ['/package.json', '/server.js', '/src/%2e%2e/package.json', '/src/missing.js', '/%']) {
    assert.equal((await fetch(`${address}${path}`)).status, 404, path);
  }
});
