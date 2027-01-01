import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test, { after } from 'node:test';

// A suite run must leave the system temp folder as it found it. `npm test` preloads test/support/suite-temp-dir.mjs,
// which points the temp folder at one suite folder and removes it when the process exits.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PRELOAD = join(ROOT, 'test', 'support', 'suite-temp-dir.mjs');
const outer = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-temp-cleanup-')));
after(() => rmSync(outer, { recursive: true, force: true }));

const scripts = join(outer, 'scripts');
mkdirSync(scripts);
const FIXTURE = join(scripts, 'leave-a-fixture.mjs');
writeFileSync(FIXTURE, [
  "import { mkdtempSync, writeFileSync } from 'node:fs';",
  "import { tmpdir } from 'node:os';",
  "import { join } from 'node:path';",
  "writeFileSync(join(mkdtempSync(join(tmpdir(), 'litgrok-fixture-')), 'f'), 'x');",
  'console.log(tmpdir());',
  '',
].join('\n'));

// A test process as `npm test` starts it, with a temp folder of its own so only its folders are counted.
function testProcess(temp, extraEnv = {}) {
  return spawnSync(process.execPath, ['--import', PRELOAD, FIXTURE], {
    cwd: outer,
    encoding: 'utf8',
    env: { PATH: process.env.PATH, HOME: join(outer, 'home'), TMPDIR: temp, TEMP: temp, TMP: temp, ...extraEnv },
  });
}

test('npm test preloads the suite temp folder', () => {
  const pkg = JSON.parse(readFileSync(join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts.test, 'node --test --import ./test/support/suite-temp-dir.mjs test/*.test.mjs');
});

test('a test process works in one suite folder and removes it, with what a fixture left there, on exit', () => {
  const temp = mkdtempSync(join(outer, 'system-'));
  const run = testProcess(temp);
  assert.equal(run.status, 0, run.stderr);
  const suite = run.stdout.trim();
  assert.ok(suite.startsWith(join(temp, 'litgrok-suite-')), suite);
  assert.equal(existsSync(suite), false, 'the suite folder is gone after exit');
  assert.deepEqual(readdirSync(temp), [], 'nothing is left in the temp folder');
});

test("a test-file process uses the runner's suite folder instead of making its own", () => {
  const shared = mkdtempSync(join(outer, 'runner-'));
  const run = testProcess(shared, { LITGROK_SUITE_TMPDIR: shared });
  assert.equal(run.status, 0, run.stderr);
  assert.equal(run.stdout.trim(), shared);
  assert.equal(existsSync(shared), true, 'the runner, not the test file, removes the shared folder');
  assert.deepEqual(readdirSync(shared).filter((name) => name.startsWith('litgrok-suite-')), []);
});

test('a suite started in a pane of Tern leaves no file for that pane: its tests do not see the pane', () => {
  const temp = mkdtempSync(join(outer, 'tern-'));
  const show = join(scripts, 'show-tern.mjs');
  writeFileSync(show, "console.log(JSON.stringify(Object.keys(process.env).filter((name) => name.startsWith('TERN_'))));\n");
  const run = spawnSync(process.execPath, ['--import', PRELOAD, show], {
    cwd: outer, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: join(outer, 'home'), TMPDIR: temp, TEMP: temp, TMP: temp, TERN_PANE: '7', TERN_PANE_SOCKET: '/x' },
  });
  assert.equal(run.stdout.trim(), '[]', run.stderr);
});
