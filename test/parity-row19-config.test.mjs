import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';
import { readAutonomyMode } from '../.grok/hooks/start-work-zero-touch.mjs';

function makeEnv(t) {
  const base = mkdtempSync(join(tmpdir(), 'litgrok-r19-cfg-'));
  const home = join(base, 'home');
  const root = join(base, 'proj');
  mkdirSync(home, { recursive: true });
  mkdirSync(root, { recursive: true });
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return { base, home, root };
}

async function cli(fx, args, extraEnv = {}) {
  const out = [];
  const err = [];
  const status = await litgrok(args, {
    cwd: fx.root,
    env: { HOME: fx.home, PATH: process.env.PATH, LANG: 'C', LC_ALL: 'C', TERM: 'dumb', ...extraEnv },
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (text) => { out.push(String(text)); return true; } },
    stderr: { isTTY: false, write: (text) => { err.push(String(text)); return true; } },
  });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

// ---- C15: Unified settings command -----------------------------------------------------------------------------------

test('C15 case 1: bare config on a fresh home lists every key with default and writes no files', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['config']);
  assert.equal(res.status, 0, res.stderr);
  for (const key of ['autonomy', 'receiptGate', 'verifyNudge', 'mark', 'agentFile', 'attribution', 'notify', 'glyphs', 'motion', 'spinner', 'look', 'club', 'band', 'autoUpdate', 'permissionMode']) {
    assert.match(res.stdout, new RegExp(`^${key}\\s+`, 'mu'), `missing key ${key} in:\n${res.stdout}`);
  }
  assert.match(res.stdout, /litgrok config <key> <value>/u);
  assert.deepEqual(readdirSync(fx.home), [], 'bare config must not create any files');
});

test('C15 case 2: config autonomy ask writes autonomy store and prints AUTONOMY: ask', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['config', 'autonomy', 'ask']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /AUTONOMY: ask/u);
  assert.equal(readAutonomyMode({ HOME: fx.home }), 'ask');
  const list = await cli(fx, ['config']);
  assert.match(list.stdout, /^autonomy\s+ask\s+\(zero-touch, ask\)/mu);
});

test('C15 case 3: config with invalid value exits 64, lists choices, writes nothing', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['config', 'autonomy', 'maybe']);
  assert.equal(res.status, 64);
  assert.match(res.stderr, /zero-touch, ask/u);
  assert.deepEqual(readdirSync(fx.home), []);
});

test('C15 case 4: config notify finish persists and survives uninstall', async (t) => {
  const fx = makeEnv(t);
  const set = await cli(fx, ['config', 'notify', 'finish']);
  assert.equal(set.status, 0, set.stderr);
  assert.match(set.stdout, /NOTIFY: finish/u);
  assert.match((await cli(fx, ['config'])).stdout, /^notify\s+finish\s+/mu);
  await cli(fx, ['install', '--user', '--yes']);
  await cli(fx, ['uninstall', '--user', '--yes']);
  assert.match((await cli(fx, ['config'])).stdout, /^notify\s+finish\s+/mu);
});

test('C15 case 5: unknown key exits 64 and names every valid key including autonomy', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['config', 'frobnicate', 'on']);
  assert.equal(res.status, 64);
  assert.match(res.stderr, /autonomy/u);
  assert.match(res.stderr, /mark/u);
  assert.match(res.stderr, /notify/u);
  assert.deepEqual(readdirSync(fx.home), []);
});

// ---- C07: Attribution ------------------------------------------------------------------------------------------------

test('C07: config attribution keep|off stores preference without touching host config.toml', async (t) => {
  const fx = makeEnv(t);
  const grokDir = join(fx.home, '.grok');
  mkdirSync(grokDir, { recursive: true });
  const tomlPath = join(grokDir, 'config.toml');
  writeFileSync(tomlPath, '# user config\n', 'utf8');

  const off = await cli(fx, ['config', 'attribution', 'off']);
  assert.equal(off.status, 0, off.stderr);
  assert.match(off.stdout, /ATTRIBUTION: off/u);
  assert.equal(readFileSync(tomlPath, 'utf8'), '# user config\n', 'host config.toml must stay untouched');

  const keep = await cli(fx, ['config', 'attribution', 'keep']);
  assert.equal(keep.status, 0, keep.stderr);
  assert.match(keep.stdout, /ATTRIBUTION: keep/u);

  const bad = await cli(fx, ['config', 'attribution', 'maybe']);
  assert.equal(bad.status, 64);
  assert.match(bad.stderr, /keep, off/u);
});

// ---- C08: Mark -------------------------------------------------------------------------------------------------------

test('C08: config mark defaults to on, accepts meta and off, rejects invalid value with exit 64', async (t) => {
  const fx = makeEnv(t);
  assert.match((await cli(fx, ['config'])).stdout, /^mark\s+on\s+\(on, meta, off\)/mu);
  const off = await cli(fx, ['config', 'mark', 'off']);
  assert.equal(off.status, 0, off.stderr);
  assert.match(off.stdout, /MARK: off/u);
  const meta = await cli(fx, ['config', 'mark', 'meta']);
  assert.equal(meta.status, 0, meta.stderr);
  assert.match(meta.stdout, /MARK: meta/u);
  const bad = await cli(fx, ['config', 'mark', 'yes']);
  assert.equal(bad.status, 64);
  assert.match((await cli(fx, ['config', 'mark'])).stdout, /meta/u);
});

// ---- C14: Permission modes at install --------------------------------------------------------------------------------

test('C14: install --yes keeps safe; explicit --permission-mode persists across reinstall; invalid exits 64', async (t) => {
  const fx = makeEnv(t);
  const fresh = await cli(fx, ['install', '--yes']);
  assert.equal(fresh.status, 0, fresh.stderr);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /safe/u);
  assert.equal(existsSync(join(fx.home, '.grok', 'config.toml')), false, 'install --yes must not touch config.toml');

  const bal = await cli(fx, ['install', '--permission-mode', 'balanced', '--yes']);
  assert.equal(bal.status, 0, bal.stderr);
  assert.match(bal.stdout, /PERMISSION_MODE: balanced/u);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /balanced/u);

  // Re-install with no flag preserves stored mode.
  const again = await cli(fx, ['install', '--yes']);
  assert.equal(again.status, 0, again.stderr);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /balanced/u);

  // Explicit safe restores safe.
  const safe = await cli(fx, ['install', '--permission-mode', 'safe', '--yes']);
  assert.equal(safe.status, 0, safe.stderr);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /safe/u);

  // Invalid mode exits 64 and writes nothing.
  const bad = await cli(fx, ['install', '--permission-mode', 'turbo', '--yes']);
  assert.equal(bad.status, 64);
  assert.match(bad.stderr, /safe, balanced, yolo/u);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /safe/u);
});

test('C14 review fix 1: LITGROK_PERMISSION_MODE env var alone does not set permission mode', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['install', '--yes'], { LITGROK_PERMISSION_MODE: 'yolo' });
  assert.equal(res.status, 0, res.stderr);
  assert.doesNotMatch(res.stdout, /PERMISSION_MODE:/u);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /safe/u);
});

test('C14 review fix 2: install --permission-mode prints PERMISSION_MODE exactly once on fresh and already-current install', async (t) => {
  const fx = makeEnv(t);
  const first = await cli(fx, ['install', '--permission-mode', 'balanced', '--yes']);
  assert.equal(first.status, 0, first.stderr);
  assert.equal((first.stdout.match(/PERMISSION_MODE:/gu) ?? []).length, 1);

  const second = await cli(fx, ['install', '--permission-mode', 'yolo', '--yes']);
  assert.equal(second.status, 0, second.stderr);
  assert.equal((second.stdout.match(/PERMISSION_MODE:/gu) ?? []).length, 1);
  assert.match((await cli(fx, ['config', 'permissionMode'])).stdout, /yolo/u);
});
