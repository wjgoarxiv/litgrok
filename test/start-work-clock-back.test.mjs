import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { guardEditCall, guardShellCall, readRun, startRun, writeRun } from '../.grok/hooks/start-work-run.mjs';
import { pinAskMode } from './support/ask-mode.mjs';

// The start-work guard trusts a script that is older than the run. A clock that is set back makes a script the run has
// just written look older, so from then on every script counts as written by the run, also after the clock has caught up.
// Only `Date` is faked; the files carry the real time.
const PUSH = "import { spawnSync } from 'node:child_process';\nspawnSync('git', ['push']);\n";
const SESSION = 'session-clock';
const MINUTE = 60_000;

/** A run that starts at `startMs`, over a project whose `old.mjs` was committed before it. */
function startAt(t, startMs, { ask = false } = {}) {
  t.mock.timers.reset();
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-clock-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  mkdirSync(home);
  mkdirSync(join(root, 'plans', 'old', 'before'), { recursive: true });
  writeFileSync(join(root, 'old.mjs'), PUSH);
  writeFileSync(join(root, 'ok.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [ ] 1. First\n\n## Done when\n\n- check: `node ok.mjs`\n');
  writeFileSync(join(root, '.gitignore'), 'plans/\n.grok/\n');
  git(root, 'init', '-q', '-b', 'main');
  commit(root, 'base');
  if (ask) pinAskMode(home);
  const env = { HOME: home };
  t.mock.timers.enable({ apis: ['Date'], now: startMs });
  const { run } = startRun({ projectRoot: root, sessionId: SESSION, planPath: 'plans/p.md', env });
  assert.equal(run.autonomy, ask ? 'ask' : 'zero-touch');
  return {
    root,
    write: (name) => writeFileSync(join(root, name), PUSH),
    shell: (command) => guardShellCall({ projectRoot: root, sessionId: SESSION, command, cwd: root, event: {}, env }).allow,
    edit: (name) => guardEditCall({ projectRoot: root, sessionId: SESSION, toolName: 'write', toolInput: { file_path: join(root, name) }, env }).allow,
  };
}
const git = (root, ...args) => execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', ...args], { cwd: root, stdio: 'ignore' });
const commit = (root, message) => {
  git(root, 'add', '-A');
  git(root, 'commit', '-q', '-m', message);
};

for (const [mode, ask] of [['zero-touch', false], ['ask', true]]) {
  test(`clock set back, ${mode}: a script written while the clock is behind does not run`, (t) => {
    const now = Date.now();
    const fx = startAt(t, now + MINUTE, { ask });
    t.mock.timers.setTime(now);
    fx.write('a.mjs');
    assert.equal(fx.shell('node a.mjs'), false);
  });

  test(`clock set back, ${mode}: it still does not run once the clock has passed the start again and only an edit saw it behind`, (t) => {
    const now = Date.now();
    const fx = startAt(t, now + MINUTE, { ask });
    t.mock.timers.setTime(now);
    assert.equal(fx.edit('a.mjs'), true);
    fx.write('a.mjs');
    t.mock.timers.setTime(now + 2 * MINUTE);
    assert.equal(fx.shell('node a.mjs'), false);
  });

  test(`clock set back, ${mode}: a script the run commits while the clock is a second behind is not one git stored before the run`, (t) => {
    const now = Date.now();
    const fx = startAt(t, now + 1500, { ask });
    t.mock.timers.setTime(now);
    fx.write('a.mjs');
    commit(fx.root, 'by the run');
    assert.equal(fx.shell('node a.mjs'), false);
  });

  test(`steady clock, ${mode}: a script committed before the run still runs, and nothing is recorded`, (t) => {
    const now = Date.now();
    const fx = startAt(t, now + 1000, { ask });
    t.mock.timers.setTime(now + 2000);
    const state = join(fx.root, '.grok', 'litgrok', 'start-work', 'run.json');
    const before = readFileSync(state, 'utf8');
    assert.equal(fx.edit('b.mjs'), true);
    assert.equal(fx.shell('node old.mjs'), true);
    assert.equal(readFileSync(state, 'utf8'), before);
  });
}

test('clock set back: a run state that cannot be written still judges the call the strict way, and an ordinary call goes on', (t) => {
  const now = Date.now();
  const fx = startAt(t, now + MINUTE);
  // A state of exactly the largest size: it is read, and a write that adds a field is refused.
  const run = { ...readRun(fx.root), note: '' };
  writeRun(fx.root, { ...run, note: 'x'.repeat(512 * 1024 - Buffer.byteLength(`${JSON.stringify(run, null, 1)}\n`)) });
  const file = join(fx.root, '.grok', 'litgrok', 'start-work', 'run.json');
  const full = readFileSync(file, 'utf8');
  t.mock.timers.setTime(now);
  fx.write('a.mjs');
  assert.equal(fx.edit('b.mjs'), true);
  assert.equal(fx.shell('node ok.mjs'), true);
  assert.equal(fx.shell('node a.mjs'), false);
  assert.equal(readFileSync(file, 'utf8'), full);
});

test('clock set back: a folder from before the run in a left-out folder still may not be deleted', (t) => {
  const now = Date.now();
  const fx = startAt(t, now + MINUTE);
  const run = readRun(fx.root);
  writeRun(fx.root, { ...run, fileSnapshot: { ...run.fileSnapshot, left_out: ['plans/old'] } });
  t.mock.timers.setTime(now);
  assert.equal(fx.shell('rm -rf plans/old/before'), false);
  t.mock.timers.setTime(now + 2 * MINUTE);
  assert.equal(fx.shell('rm -rf plans/old/before'), false);
});

test('clock set back: a run state that cannot be read refuses the call, and one without a readable start counts nothing as old', (t) => {
  const now = Date.now();
  const fx = startAt(t, now + MINUTE);
  const file = join(fx.root, '.grok', 'litgrok', 'start-work', 'run.json');
  const run = readRun(fx.root);
  t.mock.timers.setTime(now);
  fx.write('a.mjs');
  writeFileSync(file, '{ damaged');
  assert.equal(fx.shell('node ok.mjs'), false);
  assert.equal(fx.edit('b.mjs'), false);
  for (const startedAt of ['not a time', undefined]) {
    writeRun(fx.root, { ...run, startedAt, fileSnapshot: { ...run.fileSnapshot, left_out: ['plans/old'] } });
    assert.equal(fx.edit('b.mjs'), true);
    assert.equal(fx.shell('node ok.mjs'), true);
    assert.equal(fx.shell('node a.mjs'), false);
    assert.equal(fx.shell('rm -rf plans/old/before'), false);
  }
});
