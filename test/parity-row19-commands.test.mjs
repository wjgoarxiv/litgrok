import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';

function makeEnv(t) {
  const base = mkdtempSync(join(tmpdir(), 'litgrok-r19-cmd-'));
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

function hashTree(dir) {
  const out = {};
  const walk = (cur, rel = '') => {
    for (const entry of readdirSync(cur, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      const full = join(cur, entry.name);
      const key = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) walk(full, key);
      else if (entry.isFile()) out[key] = createHash('sha256').update(readFileSync(full)).digest('hex');
      else if (entry.isSymbolicLink()) out[key] = 'symlink';
    }
  };
  walk(dir);
  return out;
}

// ---- C01: prune ------------------------------------------------------------------------------------------------------

test('C01 case 1 & 2: prune reports token counts, flags list/table repo paths only, and never modifies files', async (t) => {
  const fx = makeEnv(t);
  mkdirSync(join(fx.root, 'src'), { recursive: true });
  writeFileSync(join(fx.root, 'src', 'app.mjs'), 'export const x = 1;\n');
  mkdirSync(join(fx.root, '.grok', 'rules'), { recursive: true });
  writeFileSync(join(fx.root, 'AGENTS.md'), [
    '# Project',
    'See src/app.mjs for details in running prose.',
    '- `src/app.mjs`: entry point',
    '- Always run eslint before commit.',
    '한국어 토큰 테스트',
  ].join('\n'));
  writeFileSync(join(fx.root, '.grok', 'rules', '00-custom.md'), '# Custom rule\nKeep it short.\n');

  const before = hashTree(fx.root);
  const res = await cli(fx, ['prune']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /AGENTS\.md/u);
  assert.match(res.stdout, /00-custom\.md/u);
  assert.match(res.stdout, /tokens/iu);
  assert.match(res.stdout, /A\/B\/C/u);
  assert.deepEqual(hashTree(fx.root), before, 'prune must never alter any file');

  const jsonRes = await cli(fx, ['prune', '--json']);
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  const data = JSON.parse(jsonRes.stdout);
  const agents = data.files.find((f) => f.path.endsWith('AGENTS.md'));
  assert.ok(agents, 'AGENTS.md must be in JSON report');
  assert.ok(agents.tokens > 0);
  assert.equal(agents.restatesRepo.length, 1, 'only the list item should be flagged, not running prose');
  assert.match(agents.restatesRepo[0].text, /src\/app\.mjs/u);
  assert.ok(agents.betterAsCheck.length >= 1, 'eslint line should be flagged as better held by test/lint');
});

test('C01 case 5: symlinked memory file is listed as unreadable and report still prints', async (t) => {
  const fx = makeEnv(t);
  writeFileSync(join(fx.base, 'outside.md'), 'secret\n');
  symlinkSync(join(fx.base, 'outside.md'), join(fx.root, 'AGENTS.md'));
  const res = await cli(fx, ['prune', '--json']);
  assert.equal(res.status, 0, res.stderr);
  const data = JSON.parse(res.stdout);
  const agents = data.files.find((f) => f.path.endsWith('AGENTS.md'));
  assert.ok(agents);
  assert.equal(agents.unreadable, true);
});

// ---- C04: sessions ---------------------------------------------------------------------------------------------------

test('C04: sessions lists live sessions newest first with owner/goal, excludes ended, writes nothing', async (t) => {
  const fx = makeEnv(t);
  const livenessDir = join(fx.root, '.grok', 'litgrok', 'liveness');
  const swDir = join(fx.root, '.grok', 'litgrok', 'start-work');
  const goalDir = join(fx.root, '.grok', 'litgrok', 'goal');
  mkdirSync(livenessDir, { recursive: true });
  mkdirSync(swDir, { recursive: true });
  mkdirSync(goalDir, { recursive: true });

  const now = Date.now();
  const hashId = (id) => createHash('sha256').update(id).digest('hex').slice(0, 32);
  const writeLive = (id, state, ageMs) => {
    writeFileSync(join(livenessDir, `${hashId(id)}.json`), JSON.stringify({
      sessionId: id,
      cwd: fx.root,
      state,
      pane: null,
      at: new Date(now - ageMs).toISOString(),
    }));
  };
  writeLive('sess-old', 'idle', 120_000);
  writeLive('sess-mid', 'alive', 60_000);
  writeLive('sess-new', 'alive', 5_000);
  writeLive('sess-ended', 'ended', 10_000);

  writeFileSync(join(swDir, 'run.json'), JSON.stringify({ status: 'running', ownerSessionId: 'sess-new', planPath: 'plans/demo.md' }));
  writeFileSync(join(goalDir, 'owner.json'), JSON.stringify({ sessionId: 'sess-mid', condition: 'npm test exits 0' }));

  const before = hashTree(fx.root);
  const res = await cli(fx, ['sessions']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /sess-new/u);
  assert.match(res.stdout, /sess-mid/u);
  assert.match(res.stdout, /sess-old/u);
  assert.doesNotMatch(res.stdout, /sess-ended/u);
  assert.ok(res.stdout.indexOf('sess-new') < res.stdout.indexOf('sess-mid'));
  assert.ok(res.stdout.indexOf('sess-mid') < res.stdout.indexOf('sess-old'));
  assert.deepEqual(hashTree(fx.root), before, 'sessions must be read-only');

  const jsonRes = await cli(fx, ['sessions', '--json']);
  assert.equal(jsonRes.status, 0, jsonRes.stderr);
  const rows = JSON.parse(jsonRes.stdout).sessions;
  assert.equal(rows.length, 3);
  assert.equal(rows[0].sessionId, 'sess-new');
  assert.equal(rows[0].ownsStartWork, true);
  assert.equal(rows[1].sessionId, 'sess-mid');
  assert.ok(rows[1].goal);
});

// ---- C05: invite -----------------------------------------------------------------------------------------------------

test('C05: invite records first inviter, keeps it on second call, rejects invalid id and symlinked home', async (t) => {
  const fx = makeEnv(t);
  const bare = await cli(fx, ['invite']);
  assert.equal(bare.status, 0, bare.stderr);
  assert.match(bare.stdout, /litgrok invite @/u);
  assert.deepEqual(readdirSync(fx.home), []);

  const first = await cli(fx, ['invite', '@alice', '--json']);
  assert.equal(first.status, 0, first.stderr);
  assert.equal(JSON.parse(first.stdout).status, 'recorded');
  const inviteFile = join(fx.home, '.grok', 'litgrok-invite.json');
  assert.equal(existsSync(inviteFile), true);
  const savedBytes = readFileSync(inviteFile, 'utf8');
  assert.equal(JSON.parse(savedBytes).inviter, 'alice');

  const same = await cli(fx, ['invite', '@alice', '--json']);
  assert.equal(same.status, 0);
  assert.equal(JSON.parse(same.stdout).status, 'same');

  const second = await cli(fx, ['invite', '@bob', '--json']);
  assert.equal(second.status, 0);
  assert.equal(JSON.parse(second.stdout).status, 'kept');
  assert.equal(readFileSync(inviteFile, 'utf8'), savedBytes, 'second inviter must not overwrite first');

  const bad = await cli(fx, ['invite', '@not a valid id!']);
  assert.equal(bad.status, 2);

  // config club off hides club look without removing invite record
  const clubOff = await cli(fx, ['config', 'club', 'off']);
  assert.equal(clubOff.status, 0);
  assert.equal(readFileSync(inviteFile, 'utf8'), savedBytes);

  // Symlinked home fails safely
  const linkHome = join(fx.base, 'sym-home');
  symlinkSync(fx.home, linkHome);
  const symRes = await cli(fx, ['invite', '@carol', '--json'], { HOME: linkHome });
  assert.equal(JSON.parse(symRes.stdout).status, 'failed');
});
