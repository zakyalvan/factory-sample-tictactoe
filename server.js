import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { dirname, extname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const TYPES = {
  html: 'text/html; charset=utf-8',
  js: 'text/javascript; charset=utf-8',
  css: 'text/css; charset=utf-8',
  svg: 'image/svg+xml',
  json: 'application/json',
};

const DEFAULT_ROOT = join(dirname(fileURLToPath(import.meta.url)), 'dist');

function contentTypeFor(file) {
  const extension = extname(file).slice(1).toLowerCase();
  return TYPES[extension] ?? 'application/octet-stream';
}

function fileFor(url, rootDir) {
  const rawPath = url.split('?')[0];
  if (rawPath === '/') return join(rootDir, 'index.html');

  let decoded;
  try {
    decoded = decodeURIComponent(rawPath);
  } catch {
    return null;
  }
  if (decoded.includes('\0')) return null;

  const resolved = resolve(rootDir, `.${decoded}`);
  if (resolved !== rootDir && !resolved.startsWith(rootDir + sep)) return null;
  if (resolved === rootDir) return null;
  return resolved;
}

async function answer(request, response, rootDir) {
  const file = fileFor(request.url, rootDir);
  if (file === null) return response.writeHead(404).end('Not found');
  try {
    const content = await readFile(file);
    response.writeHead(200, { 'content-type': contentTypeFor(file) }).end(content);
  } catch (error) {
    if (['ENOENT', 'EISDIR', 'ENOTDIR'].includes(error.code)) {
      return response.writeHead(404).end('Not found');
    }
    console.error(`Could not serve ${file}:`, error);
    response.writeHead(500).end('Something went wrong');
  }
}

export function createApp(rootDir = DEFAULT_ROOT) {
  const root = resolve(rootDir);
  return createServer((request, response) => answer(request, response, root));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT ?? 3000);
  createApp().listen(port, '127.0.0.1', () => console.log(`Open http://127.0.0.1:${port}`));
}
