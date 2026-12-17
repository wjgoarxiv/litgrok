import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { classifyCommand, protectedHomes } from '../.grok/hooks/start-work-shell.mjs';

// B-GUARD-FULL: a bench run's guard refused `docker ps`, `ps aux | grep` and `find -newermt`,
// three commands that only look, and each refusal took a slot in a list the user then had to answer.
// docker ps and docker images now pass with their listing flags; ps passes with -p and -o; find
// -newermt already passed via the existing path-check mechanism (verified here).

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-plain-reads-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [join(root, 'src'), join(root, '.litclaude', 'bench'), home]) mkdirSync(path, { recursive: true });
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: root });
  writeFileSync(join(root, 'ref.txt'), 'ref\n');
  const ctx = { cwd: root, projectRoot: root, homes: protectedHomes({ HOME: home }), extraRoots: [], readRoots: [], stateDir: join(root, '.grok', 'litgrok', 'start-work') };
  return { root, ctx };
}

test('B-GUARD-FULL docker ps and docker images pass with listing flags', (t) => {
  const { ctx } = fixture(t);
  const allowed = [
    'docker ps',
    'docker ps -a',
    'docker ps -q',
    'docker ps -aq',
    'docker ps --all',
    'docker ps --quiet',
    'docker ps --no-trunc',
    'docker ps --digests',
    'docker ps --format "{{.Names}} {{.Status}}"',
    'docker ps -a --filter name=bench --no-trunc',
    'docker ps --filter status=running',
    'docker ps -n 5',
    'docker ps --last 10',
    'docker images',
    'docker images -q',
    'docker images --all',
  ];
  const wrong = allowed.filter((command) => classifyCommand(command, ctx).decision !== 'allow');
  assert.deepEqual(wrong, [], 'each of these must run');
});

test('B-GUARD-FULL docker run, rm, exec and other mutating verbs are not allowed', (t) => {
  const { ctx } = fixture(t);
  const notAllowed = [
    'docker run alpine',
    'docker rm bench',
    'docker exec bench sh',
    'docker logs bench',
    'docker inspect bench',
    'docker ps bench',
    'docker images bench',
  ];
  const wrong = notAllowed.filter((command) => classifyCommand(command, ctx).decision === 'allow');
  assert.deepEqual(wrong, [], 'each of these must not run');
});

test('B-GUARD-FULL ps passes with safe process-listing flags', (t) => {
  const { ctx } = fixture(t);
  const allowed = [
    'ps aux',
    'ps ax',
    'ps -ax',
    'ps -A',
    'ps -a',
    'ps -x',
    'ps -p 123',
    'ps -p 123,456',
    'ps -ax -o pid,command',
    'ps -o pid,comm',
  ];
  const wrong = allowed.filter((command) => classifyCommand(command, ctx).decision !== 'allow');
  assert.deepEqual(wrong, [], 'each of these must run');
});

test('B-GUARD-FULL ps forms that expose process environments are refused', (t) => {
  const { ctx } = fixture(t);
  const notAllowed = [
    'ps auxe',
    'ps -e',
    'ps -E',
    'ps eww',
    'ps -o pid -e',
  ];
  const wrong = notAllowed.filter((command) => classifyCommand(command, ctx).decision === 'allow');
  assert.deepEqual(wrong, [], 'each of these must not run');
});

test('B-GUARD-FULL ps aux piped to grep passes as a read-only pipeline', (t) => {
  const { ctx } = fixture(t);
  assert.equal(classifyCommand('ps aux | grep -c "[h]arbor"', ctx).decision, 'allow');
  assert.equal(classifyCommand('ps aux | grep harbor', ctx).decision, 'allow');
});

test('B-GUARD-FULL find -newermt and -newerXY pass as plain reads', (t) => {
  const { ctx } = fixture(t);
  const allowed = [
    'find .litclaude/bench -newermt "2026-12-13 15:58" -type f',
    'find . -newerct 2026-12-13 -name x',
    'find src -newermm ref.txt',
    'find . -newer ref.txt',
  ];
  const wrong = allowed.filter((command) => classifyCommand(command, ctx).decision !== 'allow');
  assert.deepEqual(wrong, [], 'each of these must run');
});

test('B-GUARD-FULL find with -delete or command substitution does not run', (t) => {
  const { ctx } = fixture(t);
  assert.notEqual(classifyCommand('find . -newermm -delete', ctx).decision, 'allow');
  // $(...) in -newermt value is held by the word reader (Unreadable), never allowed
  assert.notEqual(classifyCommand('find . -newermt "$(date)"', ctx).decision, 'allow');
});
