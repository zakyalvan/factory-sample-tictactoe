import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server.js';

const app = createApp();
let address;

beforeAll(async () => {
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${app.address().port}`;
});

afterAll(() => new Promise((resolve) => app.close(resolve)));

describe('server', () => {
  it('serves the page', async () => {
    const response = await fetch(`${address}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/html/);
    expect(await response.text()).toMatch(/<div id="root"><\/div>/);
  });

  it('serves the code of the page', async () => {
    const response = await fetch(`${address}/src/board.js`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/javascript/);
  });

  it('serves nothing outside the page', async () => {
    for (const path of ['/package.json', '/server.js', '/src/%2e%2e/package.json', '/src/missing.js', '/%']) {
      expect((await fetch(`${address}${path}`)).status, path).toBe(404);
    }
  });
});
