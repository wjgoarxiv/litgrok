import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { run as litgrok } from '../bin/litgrok.mjs';
import { officialBuildLines } from '../bin/litgrok.mjs';
import { clipPrompt, limitLine, motionChoice, planWait, waitingLabel } from '../.grok/hooks/lit-status-line.mjs';
import { archiveIdleSessions } from '../.grok/hooks/session-archive.mjs';

const PRODUCT = join(fileURLToPath(new URL('.', import.meta.url)), '..');

function makeEnv(t, prefix = 'litgrok-r19-inst-') {
  const base = mkdtempSync(join(tmpdir(), prefix));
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

// ---- X36: --dry-run values ----------------------------------------------------------------------------------------

test('X36: a mistyped --dry-run value stops with exit 64 and writes nothing', async (t) => {
  const fx = makeEnv(t);
  for (const args of [
    ['install', '--user', '--dry-run=ture'],
    ['install', '--user', '--dry-run=maybe'],
  ]) {
    const res = await cli(fx, args);
    assert.equal(res.status, 64, `${args.join(' ')}: ${res.stderr}`);
    assert.match(res.stderr, /--dry-run/u);
    assert.equal(existsSync(join(fx.home, '.grok')), false, 'mistyped dry-run must install nothing');
  }
  const ext = await cli(fx, ['extensions', 'install', 'lit-pptx', '--yes', '--dry-run=maybe']);
  assert.equal(ext.status, 64, ext.stderr);
  assert.match(ext.stderr, /--dry-run/u);
  assert.deepEqual(readdirSync(fx.home), [], 'a mistyped extensions dry-run must write nothing in HOME');
  assert.deepEqual(readdirSync(fx.root), [], 'a mistyped extensions dry-run must write nothing in the project');
});

test('X36: accepted --dry-run forms list writes and change nothing', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['install', '--user', '--dry-run=yes']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /would (add|write|install)/u);
  assert.equal(existsSync(join(fx.home, '.grok', 'skills')), false, 'dry-run must not write payload');
  const bare = await cli(fx, ['install', '--user', '--dry-run']);
  assert.equal(bare.status, 0, bare.stderr);
});

// ---- X38: ownership conflict --------------------------------------------------------------------------------------

test('X38: a hand-edited installed file stops reinstall with INSTALL_OWNERSHIP_CONFLICT and is left intact', async (t) => {
  const fx = makeEnv(t);
  const first = await cli(fx, ['install', '--user', '--yes']);
  assert.equal(first.status, 0, first.stderr);
  const target = join(fx.home, '.grok', 'skills', 'litwork', 'SKILL.md');
  const edited = `${readFileSync(target, 'utf8')}\nuser edit\n`;
  writeFileSync(target, edited);
  const again = await cli(fx, ['install', '--user', '--yes']);
  assert.notEqual(again.status, 0);
  assert.match(again.stderr + again.stdout, /INSTALL_OWNERSHIP_CONFLICT/u);
  assert.equal(readFileSync(target, 'utf8'), edited, 'the edited file must not be overwritten');
});

// ---- X40: OFFICIAL_BUILD ------------------------------------------------------------------------------------------

test('X40: doctor prints OFFICIAL_BUILD for the official copy and warns on a renamed copy', async (t) => {
  const fx = makeEnv(t);
  const res = await cli(fx, ['doctor']);
  assert.equal(res.status, 0, res.stderr);
  assert.match(res.stdout, /OFFICIAL_BUILD: @litfamily\/litgrok from github\.com\/wjgoarxiv\/litgrok \(this copy: @litfamily\/litgrok /u);
  assert.doesNotMatch(res.stdout, /OFFICIAL_BUILD_WARNING/u);
  const renamed = officialBuildLines({ name: 'my-fork', version: '9.9.9', repository: { type: 'git', url: 'https://github.com/wjgoarxiv/litgrok.git' } });
  assert.match(renamed.join('\n'), /OFFICIAL_BUILD_WARNING/u);
  const rehosted = officialBuildLines({ name: '@litfamily/litgrok', version: '9.9.9', repository: 'git@github.com:someone\/else.git' });
  assert.match(rehosted.join('\n'), /OFFICIAL_BUILD_WARNING/u);
  const noRepo = officialBuildLines({ name: '@litfamily/litgrok', version: '9.9.9' });
  assert.match(noRepo.join('\n'), /OFFICIAL_BUILD_WARNING/u);
  const trailingPath = officialBuildLines({ name: '@litfamily/litgrok', version: '9.9.9', repository: 'https://github.com/wjgoarxiv/litgrok/tree/main' });
  assert.doesNotMatch(trailingPath.join('\n'), /OFFICIAL_BUILD_WARNING/u);
});

// ---- X41: global install prints the line only ---------------------------------------------------------------------

test('X41: postinstall prints only the install line and sets nothing up', async (t) => {
  const fx = makeEnv(t, 'litgrok-r19-post-');
  const script = join(PRODUCT, 'bin', 'postinstall.mjs');
  const out = execFileSync(process.execPath, [script], {
    cwd: fx.root,
    env: { ...process.env, HOME: fx.home },
    encoding: 'utf8',
  });
  assert.match(out, /litgrok install/u);
  assert.deepEqual(readdirSync(fx.home), [], 'postinstall must not write into HOME');
});

// ---- X46: path and run --------------------------------------------------------------------------------------------

test('X46: path prints the installed folder and run needs an install first', async (t) => {
  const fx = makeEnv(t);
  const missing = await cli(fx, ['path']);
  assert.notEqual(missing.status, 0);
  assert.match(missing.stderr + missing.stdout, /litgrok install/u);
  const dry = await cli(fx, ['--dry-run', 'run', '--', '--version']);
  assert.equal(dry.status, 0, dry.stderr);
  assert.match(dry.stdout, /^grok --version$/mu);
  const spaced = await cli(fx, ['run', '--dry-run', '--', '-p', 'hello world']);
  assert.equal(spaced.status, 0, spaced.stderr);
  assert.equal(spaced.stdout.trim(), "grok -p 'hello world'");
  const notInstalled = await cli(fx, ['run', '--', '--version']);
  assert.notEqual(notInstalled.status, 0);
  assert.match(notInstalled.stderr + notInstalled.stdout, /litgrok install/u);
  const installed = await cli(fx, ['install', '--user', '--yes']);
  assert.equal(installed.status, 0, installed.stderr);
  const shown = await cli(fx, ['path']);
  assert.equal(shown.status, 0, shown.stderr);
  assert.equal(shown.stdout.trim(), join(fx.home, '.grok'));
  assert.equal(existsSync(shown.stdout.trim()), true);
  const emptyBin = join(fx.base, 'empty-bin');
  mkdirSync(emptyBin);
  const noHost = await cli(fx, ['run', '--', '--version'], { PATH: emptyBin });
  assert.notEqual(noHost.status, 0);
  assert.match(noHost.stderr + noHost.stdout, /failed to start grok/u);
});

// ---- X44: idle session folders are archived, never deleted -------------------------------------------------------

test('X44: a session folder idle over 7 days is archived whole; the current and fresh folders stay', async (t) => {
  const fx = makeEnv(t, 'litgrok-r19-x44-');
  const sessions = join(fx.root, '.grok', 'litgrok', 'sessions');
  const now = Date.now();
  const old = join(sessions, 'a'.repeat(32));
  const current = join(sessions, 'b'.repeat(32));
  const fresh = join(sessions, 'c'.repeat(32));
  for (const dir of [old, current, fresh]) {
    mkdirSync(dir, { recursive: true });
    writeFileSync(join(dir, 'record.txt'), 'keep me\n');
  }
  const eightDaysAgo = new Date(now - 8 * 24 * 3600 * 1000);
  for (const dir of [old, current]) {
    utimesSync(dir, eightDaysAgo, eightDaysAgo);
    utimesSync(join(dir, 'record.txt'), eightDaysAgo, eightDaysAgo);
  }
  const linked = join(sessions, 'd'.repeat(32));
  symlinkSync(old, linked);
  const moved = archiveIdleSessions({ projectRoot: fx.root, currentKey: 'b'.repeat(32), now });
  assert.deepEqual(moved, ['a'.repeat(32)]);
  assert.equal(existsSync(join(old, 'record.txt')), false);
  const archived = join(fx.root, '.grok', 'litgrok', 'archive', 'sessions', 'a'.repeat(32), 'record.txt');
  assert.equal(readFileSync(archived, 'utf8'), 'keep me\n');
  assert.equal(existsSync(join(current, 'record.txt')), true, 'current session folder must not move');
  assert.equal(existsSync(join(fresh, 'record.txt')), true);
  assert.equal(lstatSync(linked).isSymbolicLink(), true, 'a symlinked folder is left alone');
});

test('X44 risk: without a session id the sweep moves nothing', async (t) => {
  const fx = makeEnv(t, 'litgrok-r19-x44noid-');
  const dir = join(fx.root, '.grok', 'litgrok', 'sessions', 'e'.repeat(32));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'record.txt'), 'keep me\n');
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  utimesSync(dir, eightDaysAgo, eightDaysAgo);
  utimesSync(join(dir, 'record.txt'), eightDaysAgo, eightDaysAgo);
  assert.deepEqual(archiveIdleSessions({ projectRoot: fx.root, currentKey: null, now: Date.now() }), []);
  assert.equal(existsSync(join(dir, 'record.txt')), true);
  assert.equal(existsSync(join(fx.root, '.grok', 'litgrok', 'archive')), false);
});

test('X44 risk: a symlinked archive parent stops the sweep and writes nothing through it', async (t) => {
  const fx = makeEnv(t, 'litgrok-r19-x44link-');
  const dir = join(fx.root, '.grok', 'litgrok', 'sessions', 'f'.repeat(32));
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'record.txt'), 'keep me\n');
  const eightDaysAgo = new Date(Date.now() - 8 * 24 * 3600 * 1000);
  utimesSync(dir, eightDaysAgo, eightDaysAgo);
  utimesSync(join(dir, 'record.txt'), eightDaysAgo, eightDaysAgo);
  const outside = join(fx.base, 'outside');
  mkdirSync(outside, { recursive: true });
  symlinkSync(outside, join(fx.root, '.grok', 'litgrok', 'archive'));
  assert.deepEqual(archiveIdleSessions({ projectRoot: fx.root, currentKey: 'b'.repeat(32), now: Date.now() }), []);
  assert.equal(existsSync(join(dir, 'record.txt')), true);
  assert.deepEqual(readdirSync(outside), [], 'nothing may be written through the symlinked archive path');
});

test('X41 via npm: a global install from this folder prints the line and creates no .grok in HOME', async (t) => {
  const fx = makeEnv(t, 'litgrok-r19-x41npm-');
  const prefix = join(fx.base, 'prefix');
  const result = execFileSync('npm', ['install', '-g', '--prefix', prefix, '--foreground-scripts', PRODUCT], {
    cwd: fx.root,
    env: { ...process.env, HOME: fx.home, npm_config_cache: join(fx.base, 'npm-cache') },
    encoding: 'utf8',
    timeout: 120000,
  });
  assert.match(result, /litgrok install/u);
  assert.equal(existsSync(join(fx.home, '.grok')), false, 'a global npm install must set nothing up in HOME');
});

// ---- H08 / H01 open risks and the two nits ------------------------------------------------------------------------

test('H08 risk: held parked steps are not runnable, so nothing claims approval is needed', () => {
  const plan = '# Plan\n\n- [ ] 1. First\n  BLOCKED: needs you\n- [ ] 2. Second\n  BLOCKED: needs you\n';
  const held = planWait(plan, 2, [{ hold: true }, { hold: true }]);
  assert.equal(held.runnable, 0);
  assert.equal(waitingLabel({ ...held, parked: 2 }), 'paused · waiting on you');
  const runnable = planWait(plan, 2, [{ hold: true }, {}]);
  assert.equal(runnable.runnable, 1);
  assert.match(waitingLabel({ ...runnable, parked: 2 }), /approval needed/u);
});

test('H01 risk: an out-of-range limit percent is omitted, not clamped', () => {
  assert.equal(limitLine({ five_hour: { used_percentage: 150 } }), '');
  assert.equal(limitLine({ five_hour: { used_percentage: -5 } }), '');
  assert.match(limitLine({ five_hour: { used_percentage: 50, elapsed_ms: 3600000, window_ms: 18000000 } }), /runs out in 1h/u);
});

test('nit: an empty LITGROK_HUD_MOTION keeps the saved motion', () => {
  assert.equal(motionChoice({ LITGROK_HUD_MOTION: '' }, 'off'), 'off');
  assert.equal(motionChoice({ LITGROK_HUD_MOTION: '' }, 'subtle'), 'subtle');
  assert.equal(motionChoice({ LITGROK_HUD_MOTION: 'off' }, 'subtle'), 'off');
});

test('nit: clipPrompt clips by terminal cells, so wide glyphs fit 40 cells', () => {
  const cells = (text) => [...text].reduce((sum, ch) => sum + (ch.codePointAt(0) > 0xff ? 2 : 1), 0);
  const clipped = clipPrompt('한'.repeat(30));
  assert.ok(cells(clipped) <= 40, `cells=${cells(clipped)} text=${clipped}`);
  assert.equal(clipPrompt('short'), 'short');
  assert.equal(clipPrompt('a'.repeat(41)).endsWith('…'), true);
});

// ---- K01 / K03 inventory ------------------------------------------------------------------------------------------

const REFERENCE_SKILL_IDS = ['autoconference', 'autoresearch', 'browser-drive', 'comment-checker', 'debugging', 'deep-interview', 'frontend-ui-ux', 'lit-adhd', 'lit-brainstorm', 'lit-burnoff', 'lit-burnoff-file', 'lit-code', 'lit-commit', 'lit-comprehend', 'lit-crucible', 'lit-diagram-drawer', 'lit-docx', 'lit-handoff', 'lit-hijack', 'lit-humanizer', 'lit-init', 'lit-loop', 'lit-plan', 'lit-pptx', 'lit-schematic', 'lit-scientific-visualization', 'lit-team', 'lit-typographic-motion', 'lit-xlsx', 'litgoal', 'litgrok', 'litresearch', 'litwork', 'lsp', 'lsp-setup', 'readme-studio', 'refactor', 'review-work', 'rules', 'start-work', 'structural-search', 'ultra-brainstorm', 'visual-qa', 'wikify'];

test('K01: every reference skill id is present as a full folder or a stub with its install line', () => {
  const grokSkills = join(PRODUCT, '.grok', 'skills');
  const present = new Set(readdirSync(grokSkills, { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name));
  const missing = REFERENCE_SKILL_IDS.filter((id) => !present.has(id));
  assert.deepEqual(missing, ['lit-loop'], 'only lit-loop has no folder; litwork and the litgrok skill carry the bare-lit route');
  assert.deepEqual([...present].sort(), REFERENCE_SKILL_IDS.filter((id) => id !== 'lit-loop').sort());
  const xlsx = readFileSync(join(grokSkills, 'lit-xlsx', 'SKILL.md'), 'utf8');
  assert.match(xlsx, /litgrok extensions install lit-xlsx/u, 'the lit-xlsx stub carries its install line');
  for (const stub of ['lit-pptx', 'lit-docx', 'frontend-ui-ux']) {
    assert.match(readFileSync(join(grokSkills, stub, 'SKILL.md'), 'utf8'), /Moved:/u, `${stub} is a pointer stub`);
  }
});

test('K03: the seven names without a /name slash still route by typed name', () => {
  const route = readFileSync(join(PRODUCT, '.grok', 'skills', 'litgrok', 'references', 'lit-route.md'), 'utf8');
  for (const name of ['init-deep', 'korean-ai-slop-remover', 'lit-korean']) {
    assert.ok(route.includes('`' + name + '` |'), `${name} alias row`);
  }
  const rule = readFileSync(join(PRODUCT, '.grok', 'rules', '00-litgrok.md'), 'utf8');
  for (const name of ['lit-recap', 'lit-rewind', 'review-plan']) {
    assert.ok(rule.includes(name), `${name} routes in the rule`);
  }
  assert.ok(route.includes('lit-loop') || rule.includes('lit-loop'), 'lit-loop routes by typed name');
});
