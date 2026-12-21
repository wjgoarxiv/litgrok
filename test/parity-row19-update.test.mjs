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
    // Offline unless the test serves a registry, so the icon font an install adds is never downloaded.
    fetch: extra.fetch ?? (async () => { throw new TypeError('offline in tests'); }),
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

test('9.213: doctor drops an update receipt that is older than the version installed now', async (t) => {
  const fx = makeEnv(t);
  const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const [major, minor, patch] = version.split('.').map(Number);
  const older = `${major}.${minor}.${patch + 1}`;
  const receipt = (fields) => writeFileSync(join(fx.home, '.grok', 'litgrok-update-receipt.json'), `${JSON.stringify({ schema: 'litgrok.update-receipt/v1', at: '2026-01-01T00:00:00Z', ...fields })}\n`);
  mkdirSync(join(fx.home, '.grok'), { recursive: true });
  const advice = async () => (await cli(fx, ['doctor'], { env: { LITGROK_NO_UPDATE_CHECK: '1' } })).stdout.split('\n').filter((line) => line.startsWith('AUTO_UPDATE'));
  receipt({ status: 'installed', fromVersion: '0.0.1', toVersion: '0.0.2' });
  assert.deepEqual(await advice(), [], 'an install of an older version is not news');
  receipt({ status: 'rolled-back', fromVersion: '0.0.1', toVersion: '0.0.2', reason: 'disk' });
  assert.deepEqual(await advice(), [], 'a failed older update has nothing left to fix');
  receipt({ status: 'failed', fromVersion: '0.0.1', reason: 'offline' });
  assert.deepEqual(await advice(), [], 'a failure from before the installed version is gone');
  receipt({ status: 'installed', fromVersion: '0.0.1', toVersion: version });
  assert.deepEqual(await advice(), [`AUTO_UPDATE: installed ${version} (2026-01-01T00:00:00Z)`], 'the receipt of this very version stays');
  receipt({ status: 'rolled-back', fromVersion: version, toVersion: older, reason: 'disk' });
  assert.match((await advice())[0], /rolled-back from /u, 'a failed update to a newer version still says so');
});

test('9.213: a typed update is never throttled and brings an older installed copy up to the running version', async (t) => {
  const fx = makeEnv(t);
  const version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
  const manifestPath = join(fx.home, '.grok', '.litgrok-install-manifest.json');
  const fetch = async () => new Response(JSON.stringify({ version }), { status: 200 });
  assert.equal((await cli(fx, ['install', '--user', '--yes'])).status, 0);
  for (let round = 0; round < 2; round += 1) {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));
    writeFileSync(manifestPath, JSON.stringify({ ...manifest, version: '1.0.0' }));
    const result = await cli(fx, ['update', '--user', '--yes'], { fetch });
    assert.equal(result.status, 0, `${round}: ${result.stderr}`);
    assert.doesNotMatch(result.stdout + result.stderr, /throttl/iu);
    assert.equal(JSON.parse(readFileSync(manifestPath, 'utf8')).version, version, `round ${round}`);
  }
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
