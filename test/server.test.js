import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApp } from '../server.js';

const ASSET_JS = 'index-abc123.js';
const ASSET_CSS = 'index-abc123.css';

let app;
let address;
let rootDir;

beforeAll(async () => {
  rootDir = await mkdtemp(join(tmpdir(), 'tictactoe-server-test-'));
  await mkdir(join(rootDir, 'assets'));
  await writeFile(
    join(rootDir, 'index.html'),
    '<!doctype html><html><body><div id="root">fixture page</div></body></html>\n',
  );
  await writeFile(join(rootDir, 'assets', ASSET_JS), 'console.log("fixture asset");\n');
  await writeFile(join(rootDir, 'assets', ASSET_CSS), 'body { color: black; }\n');
  await writeFile(join(rootDir, 'assets', 'icon.svg'), '<svg xmlns="http://www.w3.org/2000/svg"></svg>\n');
  await writeFile(join(rootDir, 'data.json'), '{"fixture":true}\n');
  await writeFile(join(rootDir, 'assets', 'blob.bin'), Buffer.from([0, 1, 2, 3]));

  app = createApp(rootDir);
  await new Promise((resolve) => app.listen(0, '127.0.0.1', resolve));
  address = `http://127.0.0.1:${app.address().port}`;
});

afterAll(async () => {
  await new Promise((resolve) => app.close(resolve));
  await rm(rootDir, { recursive: true, force: true });
});

describe('server', () => {
  it('serves / from index.html as HTML', async () => {
    const response = await fetch(`${address}/`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/html/);
    expect(await response.text()).toContain('fixture page');
  });

  it('serves a hashed JavaScript asset with a JavaScript content type', async () => {
    const response = await fetch(`${address}/assets/${ASSET_JS}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/javascript/);
    expect(await response.text()).toContain('fixture asset');
  });

  it('serves a CSS asset with a CSS content type', async () => {
    const response = await fetch(`${address}/assets/${ASSET_CSS}`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toMatch(/text\/css/);
    expect(await response.text()).toContain('color: black');
  });

  it('serves svg and json files with their content types', async () => {
    const svg = await fetch(`${address}/assets/icon.svg`);
    expect(svg.status).toBe(200);
    expect(svg.headers.get('content-type')).toMatch(/image\/svg\+xml/);

    const json = await fetch(`${address}/data.json`);
    expect(json.status).toBe(200);
    expect(json.headers.get('content-type')).toMatch(/application\/json/);
    expect(await json.text()).toContain('"fixture":true');
  });

  it('serves other extensions as application/octet-stream', async () => {
    const response = await fetch(`${address}/assets/blob.bin`);

    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('application/octet-stream');
    expect(Buffer.from(await response.arrayBuffer())).toEqual(Buffer.from([0, 1, 2, 3]));
  });

  it('serves nothing outside the fixture root', async () => {
    for (const path of ['/package.json', '/server.js']) {
      expect((await fetch(`${address}${path}`)).status, path).toBe(404);
    }
  });

  it('returns 404 for traversal attempts escaping the root', async () => {
    for (const path of [
      '/%2e%2e/server.js',
      '/%2e%2e%2fserver.js',
      '/..%2fserver.js',
      '/..%2fpackage.json',
      '/assets/%2e%2e/%2e%2e/server.js',
      '/assets/..%2f..%2fpackage.json',
      '/assets/%2e%2e%2f%2e%2e%2fserver.js',
    ]) {
      expect((await fetch(`${address}${path}`)).status, path).toBe(404);
    }
  });

  it('returns plain 404 for missing files and unknown paths with no SPA fallback', async () => {
    for (const path of ['/missing.js', '/assets/missing.js', '/unknown-route', '/assets/', '/assets']) {
      const response = await fetch(`${address}${path}`);
      expect(response.status, path).toBe(404);
      expect(await response.text(), path).not.toContain('fixture page');
    }
  });

  it('returns 404 for malformed percent-encoding', async () => {
    for (const path of ['/%', '/%E0%A4%A']) {
      expect((await fetch(`${address}${path}`)).status, path).toBe(404);
    }
  });
});
