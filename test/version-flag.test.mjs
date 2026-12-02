import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const BIN = join(ROOT, 'bin', 'litgrok.mjs');
const VERSION = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8')).version;

function run(t, args) {
  const home = mkdtempSync(join(tmpdir(), 'litgrok-version-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  return spawnSync(process.execPath, [BIN, ...args], { cwd: home, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: home } });
}

test('--version and -v print the package version alone and exit 0', (t) => {
  for (const flag of ['--version', '-v']) {
    const result = run(t, [flag]);
    assert.equal(result.status, 0, flag);
    assert.equal(result.stdout, `litgrok ${VERSION}\n`, flag);
    assert.equal(result.stderr, '', flag);
  }
});

test('--version beside other words is still a usage error, and USAGE names the flag', (t) => {
  const result = run(t, ['--version', '--nonsense']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /--version/u);
});
