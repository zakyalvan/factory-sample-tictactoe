import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const readText = (relPath) => readFileSync(new URL(`../${relPath}`, import.meta.url), 'utf8');
const readJson = (relPath) => JSON.parse(readText(relPath));

// Every user-facing command documented in the README the way a reader would
// run it: a line starting with `pnpm ...` (fenced examples) or an inline
// code span such as `pnpm dev`.
function documentedPnpmCommands(readme) {
  const commands = new Set();
  for (const match of readme.matchAll(/^.*`pnpm\s+([a-z][a-z-]*)\b/gm)) {
    commands.add(match[1]);
  }
  for (const match of readme.matchAll(/^\s*pnpm\s+([a-z][a-z-]*)\b/gm)) {
    commands.add(match[1]);
  }
  return commands;
}

describe('.gitignore (task 5.1)', () => {
  const gitignore = readText('.gitignore');
  const lines = gitignore.split(/\r?\n/).map((line) => line.trim());

  it('ignores the Vite build output dist/', () => {
    expect(lines).toContain('dist/');
  });

  it('keeps the existing node_modules/ entry', () => {
    expect(lines).toContain('node_modules/');
  });
});

describe('README.md (task 5.2)', () => {
  const readme = readText('README.md');
  const pkg = readJson('package.json');

  it('exists', () => {
    expect(existsSync(new URL('../README.md', import.meta.url))).toBe(true);
  });

  it('describes the React/TypeScript/Vite game', () => {
    expect(readme).toContain('React');
    expect(readme).toContain('TypeScript');
    expect(readme).toContain('Vite');
  });

  it('covers prerequisites: Node >=22 (as in package.json engines) and pnpm', () => {
    expect(readme).toMatch(/prerequisit/i);
    expect(pkg.engines?.node).toBe('>=22');
    expect(readme).toContain('Node >=22');
    expect(readme).toMatch(/pnpm/);
  });

  it('documents pnpm install, pnpm dev, pnpm build, pnpm start and pnpm test', () => {
    for (const command of ['pnpm install', 'pnpm dev', 'pnpm build', 'pnpm start', 'pnpm test']) {
      expect(readme, command).toContain(command);
    }
  });

  it('serves the production build with pnpm start only after pnpm build', () => {
    expect(readme).toMatch(/pnpm start[^.\n]*after building/i);
    expect(readme.indexOf('pnpm build')).toBeLessThan(readme.indexOf('pnpm start'));
  });

  it('notes the rules live in src/game.ts, separate from the React components', () => {
    expect(readme).toContain('src/game.ts');
    expect(readme).toMatch(/separate from the React components/i);
  });

  it('notes play is local two-player on one browser with no sign-in', () => {
    expect(readme).toMatch(/local two-player/i);
    expect(readme).toMatch(/one browser/i);
    expect(readme).toMatch(/no sign-in/i);
  });

  it('documents no command beyond pnpm install and the package.json scripts, word for word', () => {
    const documented = documentedPnpmCommands(readme);

    // pnpm install is setup, not a script; every other documented command
    // must be exactly a script name from package.json.
    for (const command of documented) {
      if (command === 'install') continue;
      expect(Object.keys(pkg.scripts ?? {}), command).toContain(command);
    }

    // And every script is documented, so the README covers the full surface.
    for (const scriptName of Object.keys(pkg.scripts ?? {})) {
      expect(documented, scriptName).toContain(scriptName);
    }
    expect(documented).toContain('install');
  });

  it('has no stale plain-JavaScript / empty-board description or old paths', () => {
    expect(readme).not.toContain('src/board.js');
    expect(readme).not.toContain('src/main.js');
    expect(readme).not.toMatch(/plain JavaScript without packages/i);
    expect(readme).not.toMatch(/shows an empty board/i);
  });
});
