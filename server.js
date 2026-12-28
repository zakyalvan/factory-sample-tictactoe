import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';

// Only the page and plain file names below src/ are served.
const SOURCE_FILE = /^\/src\/[a-z0-9-]+\.(js|css)$/;
const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
};

function fileFor(url) {
  const path = url.split('?')[0];
  if (path === '/') return 'index.html';
  return SOURCE_FILE.test(path) ? path.slice(1) : null;
}

async function answer(request, response) {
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
  createApp().listen(port, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${port}`));
}
