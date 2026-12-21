import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { kickAutoUpdate, updateReceiptNotice } from '../.grok/hooks/auto-update-kick.mjs';
import { run } from '../bin/litgrok.mjs';

function userHome(t, version = '7.3.4') {
  const home = mkdtempSync(join(tmpdir(), 'litgrok-kick-'));
  t.after(() => rmSync(home, { recursive: true, force: true }));
  mkdirSync(join(home, '.grok', 'hooks'), { recursive: true });
  if (version) writeFileSync(join(home, '.grok', '.litgrok-install-manifest.json'), JSON.stringify({ version }));
  return home;
}

function recorder() {
  const calls = [];
  const spawn = (command, args, options) => { calls.push({ command, args, options }); return { on() {}, unref() {} }; };
  return { calls, spawn };
}

test('a user install starts one detached check a day; project copies, CI and the opt-out start none', (t) => {
  const home = userHome(t);
  const hooksDir = join(home, '.grok', 'hooks');
  const env = { HOME: home, LITGROK_NPM_BIN: '/fake/npm' };
  const { calls, spawn } = recorder();
  const now = Date.parse('2026-12-21T10:00:00Z');
  assert.equal(kickAutoUpdate({ env, hooksDir, now, spawn }), 'started');
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, '/fake/npm');
  assert.deepEqual(calls[0].args.slice(-3), ['auto-update', '--from', '7.3.4']);
  assert.equal(calls[0].options.detached, true);
  assert.equal(calls[0].options.stdio, 'ignore');
  assert.equal(kickAutoUpdate({ env, hooksDir, now: now + 60_000, spawn }), 'checked today');
  assert.equal(kickAutoUpdate({ env, hooksDir, now: now + 25 * 3600_000, spawn }), 'started');
  assert.equal(calls.length, 2);

  assert.equal(kickAutoUpdate({ env, hooksDir: join(home, 'project', '.grok', 'hooks'), now, spawn }), 'project');
  for (const off of [{ CI: '1' }, { LITGROK_NO_AUTO_UPDATE: '1' }]) {
    assert.equal(kickAutoUpdate({ env: { ...env, ...off }, hooksDir, now: now + 99 * 86400_000, spawn }), 'off');
  }
  assert.equal(kickAutoUpdate({ env: { HOME: userHome(t, null) }, hooksDir: join(tmpdir(), 'x'), spawn }), 'project');
  assert.equal(calls.length, 2);
});

test('a receipt is said once, then stays quiet', (t) => {
  const home = userHome(t);
  const path = join(home, '.grok', 'litgrok-update-receipt.json');
  writeFileSync(path, JSON.stringify({ schema: 'litgrok.update-receipt/v1', status: 'installed', fromVersion: '7.3.4', toVersion: '7.3.5' }));
  assert.match(updateReceiptNotice({ env: { HOME: home } }), /updated itself to 7\.3\.5/u);
  assert.equal(updateReceiptNotice({ env: { HOME: home } }), null);
  assert.equal(JSON.parse(readFileSync(path, 'utf8')).shown, true);
});

test('litgrok auto-update installs the newer release with the saved status row, through the npm seam', async (t) => {
  const home = userHome(t);
  const calls = [];
  const spawnSync = (command, args) => { calls.push({ command, args }); return { status: 0 }; };
  const fetch = async () => new Response(JSON.stringify({ version: '7.3.5' }), { status: 200 });
  const code = await run(['auto-update', '--from', '7.3.4'], {
    env: { HOME: home, LITGROK_NPM_BIN: '/fake/npm', LITGROK_REGISTRY_URL: 'http://registry.invalid/latest' },
    cwd: home, fetch, spawnSync,
    stdout: { write() {} }, stderr: { write() {} },
  });
  assert.equal(code, 0);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].command, '/fake/npm');
  assert.deepEqual(calls[0].args.slice(0, 4), ['exec', '--yes', '--package', '@litfamily/litgrok@7.3.5']);
  assert.ok(calls[0].args.includes('install') && calls[0].args.includes('--user'));
  const receipt = JSON.parse(readFileSync(join(home, '.grok', 'litgrok-update-receipt.json'), 'utf8'));
  assert.equal(receipt.status, 'installed');
  assert.equal(receipt.toVersion, '7.3.5');
});
