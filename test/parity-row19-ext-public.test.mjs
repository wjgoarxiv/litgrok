import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';
import { runPublicRead } from '../bin/public-read.mjs';

function makeEnv(t) {
  const base = mkdtempSync(join(tmpdir(), 'litgrok-r19-ep-'));
  const home = join(base, 'home');
  const root = join(base, 'proj');
  const cache = join(base, 'cache');
  mkdirSync(home, { recursive: true });
  mkdirSync(root, { recursive: true });
  mkdirSync(cache, { recursive: true });
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return { base, home, root, cache };
}

async function cli(fx, args, extraEnv = {}) {
  const out = [];
  const err = [];
  const status = await litgrok(args, {
    cwd: fx.root,
    env: { HOME: fx.home, XDG_CACHE_HOME: fx.cache, PATH: process.env.PATH, LANG: 'C', LC_ALL: 'C', TERM: 'dumb', ...extraEnv },
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (text) => { out.push(String(text)); return true; } },
    stderr: { isTTY: false, write: (text) => { err.push(String(text)); return true; } },
  });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

// ---- C09: extensions prune-versions ----------------------------------------------------------------------------------

test('C09 cases 1-5: prune-versions lists old versions, deletes only with --yes, keeps current, skips symlinks', async (t) => {
  const fx = makeEnv(t);
  // Case 3: no old versions
  const empty = await cli(fx, ['extensions', 'prune-versions']);
  assert.equal(empty.status, 0, empty.stderr);
  assert.match(empty.stdout, /nothing to prune/iu);

  // Set up two old versions, one current version, and one symlink
  const versionsRoot = join(fx.cache, 'litgrok', 'extensions-versions', 'lit-docx');
  mkdirSync(join(versionsRoot, '1.0.0'), { recursive: true });
  mkdirSync(join(versionsRoot, '1.0.1'), { recursive: true });
  mkdirSync(join(versionsRoot, '2.0.0'), { recursive: true });
  writeFileSync(join(versionsRoot, '1.0.0', 'SKILL.md'), 'old1\n');
  writeFileSync(join(versionsRoot, '1.0.1', 'SKILL.md'), 'old2\n');
  writeFileSync(join(versionsRoot, '2.0.0', 'SKILL.md'), 'current\n');
  const outside = join(fx.base, 'outside-ver');
  mkdirSync(outside, { recursive: true });
  symlinkSync(outside, join(versionsRoot, '0.9.0'));

  // Case 1: preview lists old versions, removes nothing
  const preview = await cli(fx, ['extensions', 'prune-versions']);
  assert.equal(preview.status, 0, preview.stderr);
  assert.match(preview.stdout, /1\.0\.0/u);
  assert.match(preview.stdout, /1\.0\.1/u);
  assert.match(preview.stdout, /skip.*0\.9\.0/u);
  assert.equal(existsSync(join(versionsRoot, '1.0.0')), true);
  assert.equal(existsSync(join(versionsRoot, '1.0.1')), true);

  // Case 4: --dry-run --yes removes nothing
  const dry = await cli(fx, ['extensions', 'prune-versions', '--dry-run', '--yes']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.equal(existsSync(join(versionsRoot, '1.0.0')), true);

  // Case 2: --yes removes the two old versions, keeps current (2.0.0) and never follows/deletes symlink target
  const apply = await cli(fx, ['extensions', 'prune-versions', '--yes']);
  assert.equal(apply.status, 0, apply.stderr);
  assert.equal(existsSync(join(versionsRoot, '1.0.0')), false);
  assert.equal(existsSync(join(versionsRoot, '1.0.1')), false);
  assert.equal(existsSync(join(versionsRoot, '2.0.0')), true, 'current version must stay intact');
  assert.equal(existsSync(outside), true, 'symlink target must never be deleted');
});

// ---- C11: public-read ------------------------------------------------------------------------------------------------

function fakeFetch(status, body, contentType = 'text/html') {
  return async () => new Response(body, { status, headers: { 'content-type': contentType } });
}

const publicDns = async () => [{ address: '93.184.216.34' }];

async function pubRead(args, fetchImpl) {
  const out = [];
  const err = [];
  const status = await runPublicRead(args, {
    stdout: { write: (text) => { out.push(String(text)); return true; } },
    stderr: { write: (text) => { err.push(String(text)); return true; } },
    fetchImpl,
    dnsImpl: publicDns,
  });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

test('C11 case 1: plain public HTML page prints PUBLIC_READ_PASS, title, text, exit 0', async () => {
  const res = await pubRead(
    ['https://example.com/doc'],
    fakeFetch(200, '<html><head><title>Spec Doc</title></head><body><h1>Hello</h1><p>Useful public content.</p></body></html>'),
  );
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /^PUBLIC_READ_PASS: https:\/\/example\.com\/doc/u);
  assert.match(res.stdout, /# Spec Doc/u);
  assert.match(res.stdout, /Useful public content\./u);
});

test('C11 case 2: 401 or login form stops with auth-required, exit 2, no page text printed', async () => {
  const res401 = await pubRead(['https://example.com/private'], fakeFetch(401, '<html><body>Secret Login Page</body></html>'));
  assert.equal(res401.status, 2);
  assert.match(res401.stdout, /PUBLIC_READ_STOP: auth-required/u);
  assert.doesNotMatch(res401.stdout, /Secret Login Page/u);

  const resLogin = await pubRead(['https://example.com/login'], fakeFetch(200, '<html><head><title>Sign in</title></head><body><form><input type="password" name="pw"></form></body></html>'));
  assert.equal(resLogin.status, 2);
  assert.match(resLogin.stdout, /PUBLIC_READ_STOP: auth-required/u);
});

test('C11 case 3 & 4 & 5: 404 -> not-found, bot challenge -> blocked, empty input -> exit 64', async () => {
  const res404 = await pubRead(['https://example.com/missing'], fakeFetch(404, 'Not found'));
  assert.equal(res404.status, 2);
  assert.match(res404.stdout, /PUBLIC_READ_STOP: not-found/u);

  const resBot = await pubRead(['https://example.com/cf'], fakeFetch(200, '<html><head><title>Just a moment...</title></head><body>Verify you are human / Cloudflare Turnstile</body></html>'));
  assert.equal(resBot.status, 2);
  assert.match(resBot.stdout, /PUBLIC_READ_STOP: blocked challenge-detected/u);

  const empty = await pubRead([], fakeFetch(200, 'ok'));
  assert.equal(empty.status, 64);
  assert.match(empty.stderr, /requires a URL or query/iu);
});
