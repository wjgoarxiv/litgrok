import assert from 'node:assert/strict';
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

// The release commands and token names that .github/workflows/ci.yml refuses to find written in one piece. They are
// built from parts here so this file passes its own scan.
const TERMS = ['npm publi' + 'sh', 'NPM_' + 'TOKEN', 'NODE_AUTH_' + 'TOKEN', 'git pu' + 'sh', 'git ta' + 'g', '--access publi' + 'c'];

// The folders ci.yml scans, plus the two folders that ship or drive the product, so a QA script cannot trip the
// guard after a push (it did once: a scan that only CI ran).
const CI_FOLDERS = ['.github', 'package.json', 'tools', 'test'];
const EXTRA_FOLDERS = ['bin', 'scripts'];

function files(path) {
  const full = join(ROOT, path);
  if (!existsSync(full)) return [];
  if (!lstatSync(full).isDirectory()) return [full];
  return readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.git' || entry.name === 'node_modules') return [];
    return entry.isDirectory() ? files(join(path, entry.name)) : [join(full, entry.name)];
  });
}

test('ci.yml still scans the folders this test mirrors', () => {
  const ci = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.ok(ci.includes('--exclude-dir=.git -- "$term" ' + CI_FOLDERS.join(' ')), 'ci.yml no longer scans these folders; update CI_FOLDERS');
});

test('no release command is written out in one piece in a folder the CI guard scans', () => {
  const found = [];
  for (const path of [...CI_FOLDERS, ...EXTRA_FOLDERS]) {
    for (const file of files(path)) {
      const text = readFileSync(file, 'utf8');
      for (const term of TERMS) {
        if (text.includes(term)) found.push(`${relative(ROOT, file)}: ${term.slice(0, 6)}...`);
      }
    }
  }
  assert.deepEqual(found, [], 'build the term from parts or reword it');
});
