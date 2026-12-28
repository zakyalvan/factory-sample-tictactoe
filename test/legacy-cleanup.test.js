import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

// The design replaced the plain-JavaScript entry points (src/board.js,
// src/main.js) with the React/TypeScript app, and moved createBoard into
// the pure rules module src/game.ts. Nothing in src/ or test/ may import
// the legacy modules any more.
const LEGACY_IMPORT = /from\s+['"][^'"]*(board|main)\.js['"]|import\s+['"][^'"]*(board|main)\.js['"]/;

function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    return /\.(js|ts|tsx)$/.test(entry.name) ? [path] : [];
  });
}

describe('legacy plain-JavaScript entry points are out of the import graph', () => {
  it('no source or test file imports the legacy board.js/main.js modules', () => {
    const offenders = [];
    for (const dir of ['src', 'test']) {
      for (const file of sourceFiles(dir)) {
        if (file.endsWith('legacy-cleanup.test.js')) continue;
        const text = readFileSync(file, 'utf8');
        if (LEGACY_IMPORT.test(text)) offenders.push(file);
      }
    }
    expect(offenders).toEqual([]);
  });
});
