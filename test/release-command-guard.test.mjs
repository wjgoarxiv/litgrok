import assert from 'node:assert/strict';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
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

function files(root, path) {
  const full = join(root, path);
  if (!existsSync(full)) return [];
  if (!lstatSync(full).isDirectory()) return [full];
  return readdirSync(full, { withFileTypes: true }).flatMap((entry) => {
    if (entry.name === '.git' || entry.name === 'node_modules') return [];
    return entry.isDirectory() ? files(root, join(path, entry.name)) : [join(full, entry.name)];
  });
}

// `grep -R` over a path that is not there prints an error and exits 2, which the `if grep` in ci.yml reads as "no
// match": a renamed folder would pass the CI step. So a scanned path that is missing or empty is reported as such.
function scan(root, paths) {
  const found = [];
  const missing = [];
  for (const path of paths) {
    const listed = files(root, path);
    if (listed.length === 0) missing.push(path);
    for (const file of listed) {
      const text = readFileSync(file, 'utf8');
      for (const term of TERMS) {
        if (text.includes(term)) found.push(`${relative(root, file)}: ${term.slice(0, 6)}...`);
      }
    }
  }
  return { found, missing };
}

test('ci.yml still scans the folders this test mirrors', () => {
  const ci = readFileSync(join(ROOT, '.github', 'workflows', 'ci.yml'), 'utf8');
  assert.ok(ci.includes('--exclude-dir=.git -- "$term" ' + CI_FOLDERS.join(' ')), 'ci.yml no longer scans these folders; update CI_FOLDERS');
});

test('no release command is written out in one piece in a folder the CI guard scans, and every scanned path exists', () => {
  const { found, missing } = scan(ROOT, [...CI_FOLDERS, ...EXTRA_FOLDERS]);
  assert.deepEqual(missing, [], 'a scanned path is missing or empty, so the CI step would pass without scanning it');
  assert.deepEqual(found, [], 'build the term from parts or reword it');
});

test('the scan can fail: it finds a written-out term, and reports a missing or empty scanned path', () => {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-guard-'));
  try {
    mkdirSync(join(root, 'test'));
    writeFileSync(join(root, 'test', 'leak.mjs'), `// ${TERMS[3]} origin main\n`);
    mkdirSync(join(root, 'tools'));
    const result = scan(root, ['test', 'tools', 'gone']);
    assert.deepEqual(result.found, [`${join('test', 'leak.mjs')}: git pu...`]);
    assert.deepEqual(result.missing, ['tools', 'gone']);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});
