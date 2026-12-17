import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';
import { performAutoUpdate, readUpdateReceipt } from '../bin/auto-update.mjs';

function makeEnv(t) {
  const base = mkdtempSync(join(tmpdir(), 'litgrok-r19-upd-'));
  const home = join(base, 'home');
  const root = join(base, 'proj');
  mkdirSync(home, { recursive: true });
  mkdirSync(root, { recursive: true });
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return { base, home, root };
}

async function cli(fx, args, extra = {}) {
  const out = [];
  const err = [];
  const status = await litgrok(args, {
    cwd: fx.root,
    env: { HOME: fx.home, PATH: process.env.PATH, LANG: 'C', LC_ALL: 'C', TERM: 'dumb', ...(extra.env ?? {}) },
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (text) => { out.push(String(text)); return true; } },
    stderr: { isTTY: false, write: (text) => { err.push(String(text)); return true; } },
    fetch: extra.fetch,
  });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

test('C13 case 1: newer version on registry installs, writes installed receipt, and doctor shows it', async (t) => {
  const fx = makeEnv(t);
  const targetDir = join(fx.home, '.grok', 'rules');
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(join(targetDir, 'marker.txt'), 'v1\n');

  const res = await performAutoUpdate({
    env: { HOME: fx.home },
    currentVersion: '0.4.0',
    targetDir,
    fetchFn: async () => new Response(JSON.stringify({ version: '1.2.0' }), { status: 200 }),
    applyUpdate: async (dir) => {
      writeFileSync(join(dir, 'marker.txt'), 'v2\n');
    },
  });
  assert.equal(res.status, 'installed');
  assert.equal(readFileSync(join(targetDir, 'marker.txt'), 'utf8'), 'v2\n');
  assert.equal(readUpdateReceipt({ HOME: fx.home })?.status, 'installed');

  const doc = await cli(fx, ['doctor'], { env: { LITGROK_NO_UPDATE_CHECK: '1' } });
  assert.equal(doc.status, 0);
  assert.match(doc.stdout, /AUTO_UPDATE: installed 1\.2\.0/u);
});

test('C13 case 2: mid-way install failure rolls back cleanly, writes rolled-back receipt, doctor names why and fix', async (t) => {
  const fx = makeEnv(t);
  const targetDir = join(fx.home, '.grok', 'rules');
  mkdirSync(targetDir, { recursive: true });
  writeFileSync(join(targetDir, 'marker.txt'), 'v1-intact\n');

  const res = await performAutoUpdate({
    env: { HOME: fx.home },
    currentVersion: '0.4.0',
    targetDir,
    fetchFn: async () => new Response(JSON.stringify({ version: '1.2.0' }), { status: 200 }),
    applyUpdate: async (dir) => {
      writeFileSync(join(dir, 'marker.txt'), 'half-written\n');
      throw new Error('simulated disk error');
    },
  });
  assert.equal(res.status, 'rolled-back');
  assert.equal(readFileSync(join(targetDir, 'marker.txt'), 'utf8'), 'v1-intact\n', 'rollback must restore previous copy');

  const doc = await cli(fx, ['doctor'], { env: { LITGROK_NO_UPDATE_CHECK: '1' } });
  assert.equal(doc.status, 0);
  assert.match(doc.stdout, /AUTO_UPDATE: rolled-back/u);
  assert.match(doc.stdout, /simulated disk error/u);
  assert.match(doc.stdout, /litgrok update/u);
});

test('C13 case 3: off switch skips registry call completely', async (t) => {
  const fx = makeEnv(t);
  let calls = 0;
  const fetchFn = async () => { calls += 1; return new Response(JSON.stringify({ version: '9.9.9' }), { status: 200 }); };
  const resEnv = await performAutoUpdate({ env: { HOME: fx.home, LITGROK_NO_AUTO_UPDATE: '1' }, currentVersion: '0.4.0', targetDir: fx.root, fetchFn });
  assert.equal(resEnv.status, 'skipped');
  assert.equal(calls, 0);

  await cli(fx, ['config', 'autoUpdate', 'off']);
  const resCfg = await performAutoUpdate({ env: { HOME: fx.home }, currentVersion: '0.4.0', targetDir: fx.root, fetchFn });
  assert.equal(resCfg.status, 'skipped');
  assert.equal(calls, 0);
});

test('C13 case 4: litgrok update with unreachable registry fails clearly and changes nothing', async (t) => {
  const fx = makeEnv(t);
  const offline = async () => { throw new TypeError('fetch failed'); };
  const res = await cli(fx, ['update', '--yes'], { fetch: offline });
  assert.equal(res.status, 1);
  assert.match(res.stderr, /registry unreachable|offline/iu);
});

test('C13 case 5: uninstall after install over pre-existing user status line preserves user config', async (t) => {
  const fx = makeEnv(t);
  const grokDir = join(fx.home, '.grok');
  mkdirSync(grokDir, { recursive: true });
  const toml = join(grokDir, 'config.toml');
  const userContent = '[ui.status_line]\ntype = "command"\ncommand = "my-custom-status"\n';
  writeFileSync(toml, userContent, 'utf8');

  const inst = await cli(fx, ['install', '--user', '--status-line', '--yes']);
  assert.equal(inst.status, 0, inst.stderr);
  assert.equal(readFileSync(toml, 'utf8'), userContent);

  const uninst = await cli(fx, ['uninstall', '--user', '--yes']);
  assert.equal(uninst.status, 0, uninst.stderr);
  assert.equal(readFileSync(toml, 'utf8'), userContent, 'pre-existing user status line must remain untouched');
});
