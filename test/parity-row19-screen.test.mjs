import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { run as litgrok } from '../bin/litgrok.mjs';
import {
  chipFor,
  clipPrompt,
  evidenceText,
  limitLine,
  motionChoice,
  quietLabel,
  readLoadedVersion,
  recordLoadedVersion,
  restartChip,
  styleBody,
  turnLine,
  waitingLabel,
} from '../.grok/hooks/lit-status-line.mjs';

function homeOf(t) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-screen-'));
  const home = join(root, 'home');
  const project = join(root, 'proj');
  mkdirSync(home, { recursive: true });
  mkdirSync(project, { recursive: true });
  t.after(() => rmSync(root, { recursive: true, force: true }));
  return { root, home, project };
}

async function cli(fx, args) {
  const out = [];
  const err = [];
  const status = await litgrok(args, {
    cwd: fx.project,
    env: { HOME: fx.home, PATH: process.env.PATH, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', TERM: 'xterm-256color' },
    stdout: { isTTY: false, write: (text) => { out.push(String(text)); return true; } },
    stderr: { isTTY: false, write: (text) => { err.push(String(text)); return true; } },
  });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

test('H01: limits, run-out and the last prompt appear only when the status payload carries them', () => {
  const shown = limitLine({
    five_hour: { used_percentage: 20, elapsed_ms: 60 * 60 * 1000, window_ms: 5 * 60 * 60 * 1000 },
    weekly: { used_percentage: 60 },
  });
  assert.match(shown, /5h 20%/u);
  assert.match(shown, /1w 60%/u);
  assert.equal(limitLine({}), '');
  assert.equal(limitLine(undefined), '');
  const warn = limitLine({ five_hour: { used_percentage: 80, elapsed_ms: 60 * 60 * 1000, window_ms: 5 * 60 * 60 * 1000 } });
  assert.match(warn, /5h 80%/u);
  assert.match(warn, /runs out in 15m/u);
  const twenty = limitLine({ five_hour: { used_percentage: 50, elapsed_ms: 20 * 60 * 1000, window_ms: 5 * 60 * 60 * 1000 } });
  assert.match(twenty, /runs out in 20m/u);
  assert.equal(limitLine({ five_hour: { used_percentage: 150 } }), '');
  assert.equal(limitLine({ weekly: { used_percentage: -4 } }), '');
  const calm = limitLine({ five_hour: { used_percentage: 10, elapsed_ms: 4 * 60 * 60 * 1000, window_ms: 5 * 60 * 60 * 1000 } });
  assert.match(calm, /5h 10%/u);
  assert.doesNotMatch(calm, /runs out/u);
  const clipped = clipPrompt(`${'a'.repeat(300)}\u0007`);
  assert.ok(clipped.length < 80);
  assert.equal(clipped.includes('\u0007'), false);
  assert.match(clipped, /a{10,}/u);
});

test('H03: turn weight and cache rate use only reported usage', () => {
  assert.equal(turnLine([
    { input_tokens: 1000, cache_creation_input_tokens: 200, cache_read_input_tokens: 8000 },
    { input_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 9000 },
  ]), 'turn +1.7k · cache 91%');
  assert.equal(turnLine([]), '');
  assert.equal(turnLine([{ input_tokens: 950 }]), 'turn +950');
  assert.equal(turnLine([{ input_tokens: -4, cache_read_input_tokens: 'nope' }]), '');
  assert.equal(turnLine([{ input_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 }]), '');
  assert.equal(turnLine([{ input_tokens: 10 }]), 'turn +10');
});

test('H04: saved motion is used only when the environment does not set one', () => {
  assert.equal(motionChoice({ LITGROK_HUD_MOTION: 'off' }, 'full'), 'off');
  assert.equal(motionChoice({}, 'subtle'), 'subtle');
  assert.equal(motionChoice({}, 'nope'), 'full');
});

test('H06: finish notice follows the notify setting and a park notice does not approve the step', async (t) => {
  const fx = homeOf(t);
  assert.match((await cli(fx, ['config', 'notify'])).stdout, /off/u);
  const on = await cli(fx, ['config', 'notify', 'finish']);
  assert.equal(on.status, 0);
  assert.match(on.stdout, /finish/u);
  const parked = waitingLabel({ parked: 1, command: 'echo \u001bhi', open: 0, blocked: 0, runnable: 1 });
  assert.match(parked, /lit approve/u);
  assert.equal(parked.includes('\u001b'), false);
  const sessionId = 'finish-session';
  const now = Date.now();
  writeLedger(fx, sessionId, [
    { event: 'UserPromptSubmit', recordedAt: new Date(now - 190000).toISOString(), promptId: 'p' },
    { event: 'Stop', recordedAt: new Date(now - 1000).toISOString() },
  ]);
  const framed = statusRow(fx, { session_id: sessionId, model: { display_name: 'Grok' } }, { LITGROK_HUD_COLOR: '24', COLORFGBG: '0;0' });
  assert.match(stripVTControlCharacters(framed.stdout), /finished/u);
  const line = statusRow(fx, { session_id: sessionId, model: { display_name: 'Grok' } }, { LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1' });
  assert.match(stripVTControlCharacters(line.stdout), /finished/u);
  writeLedger(fx, sessionId, [
    { event: 'UserPromptSubmit', recordedAt: new Date(now - 30000).toISOString(), promptId: 'p' },
    { event: 'Stop', recordedAt: new Date(now - 1000).toISOString() },
  ]);
  const brief = statusRow(fx, { session_id: sessionId, model: { display_name: 'Grok' } }, { LITGROK_HUD_COLOR: '24', COLORFGBG: '0;0' });
  assert.equal(stripVTControlCharacters(brief.stdout).includes('finished'), false);
});

test('H07: style prints an English or Korean ELI5 text and off stores nothing the host would apply', async (t) => {
  const fx = homeOf(t);
  const en = await cli(fx, ['style', 'eli5']);
  assert.equal(en.status, 0);
  assert.match(en.stdout, /ELI5/u);
  assert.match(styleBody('eli5-ko'), /쉽게/u);
  const off = await cli(fx, ['style', 'off']);
  assert.equal(off.status, 0);
  assert.equal(styleBody('nope'), '');
});

test('H08: parked steps stay a count while the run can continue, and waiting on you only when it cannot', () => {
  assert.equal(waitingLabel({ parked: 2, open: 1, blocked: 0, runnable: 2 }).includes('YOUR TURN'), false);
  assert.match(waitingLabel({ parked: 2, open: 1, blocked: 0, runnable: 2 }), /2 parked/u);
  assert.match(waitingLabel({ parked: 1, open: 2, blocked: 2, runnable: 1 }), /paused · approval needed/u);
  assert.match(waitingLabel({ parked: 1, open: 1, blocked: 1, runnable: 0 }), /paused · waiting on you/u);
  assert.equal(waitingLabel({ parked: 1, open: 1, blocked: 1, runnable: 0 }).includes('approval needed'), false);
  assert.match(waitingLabel({ parked: 0, reply: 'WAITING-ON-USER: need a choice' }), /YOUR TURN/u);
  assert.equal(waitingLabel({ parked: 0, open: 1, blocked: 0, runnable: 0 }), '');
});

test('X27: a helper silent for 12 minutes is marked quiet', (t) => {
  assert.equal(quietLabel(12 * 60 * 1000), 'quiet for 12m');
  assert.equal(quietLabel(9 * 60 * 1000), '');
  assert.equal(quietLabel(0), '');
  const fx = homeOf(t);
  const sessionId = 'quiet-session';
  const started = new Date(Date.now() - 12 * 60 * 1000).toISOString();
  writeLedger(fx, sessionId, [
    { event: 'UserPromptSubmit', recordedAt: started, promptId: 'p' },
    { event: 'SubagentStart', recordedAt: started },
  ]);
  const row = statusRow(fx, { session_id: sessionId, model: { display_name: 'Grok' } }, { LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1', COLUMNS: '160' });
  assert.match(stripVTControlCharacters(row.stdout), /quiet for 12m/u);
});

test('X28: evidence prints criteria, lanes and gates and does not write', async (t) => {
  const fx = homeOf(t);
  mkdirSync(join(fx.project, '.grok', 'litgrok', 'litgoal'), { recursive: true });
  const ledger = join(fx.project, '.grok', 'litgrok', 'litgoal', 'ledger.json');
  writeFileSync(ledger, `${JSON.stringify({
    objective: 'sample',
    criteria: [
      { id: 'C1', text: 'one criterion', status: 'pass', evidence: { note: 'seen in the log' } },
      { id: 'C3', text: 'three', status: 'open' },
    ],
  })}\n`);
  const sessionId = 'evidence-session';
  mkdirSync(join(fx.project, '.grok', 'litgrok', 'start-work'), { recursive: true });
  writeFileSync(join(fx.project, '.grok', 'litgrok', 'start-work', 'run.json'), `${JSON.stringify({
    schema: 'litgrok.start-work-run/v1',
    sessionId,
    status: 'active',
    startedAt: new Date(Date.now() - 60000).toISOString(),
    parked: [],
    denied: [],
    skipped: [],
  })}\n`);
  writeLedger(fx, sessionId, [
    { event: 'SubagentStart', recordedAt: new Date().toISOString() },
    { event: 'Stop', signal: 'receipt-gate-block', recordedAt: new Date().toISOString() },
  ]);
  const before = statSync(ledger).mtimeMs;
  const report = await cli(fx, ['evidence']);
  assert.equal(report.status, 0);
  assert.match(report.stdout, /one criterion/u);
  assert.match(report.stdout, /seen in the log/u);
  assert.match(report.stdout, /active 1/u);
  assert.match(report.stdout, /receipt-gate-block/u);
  assert.equal(statSync(ledger).mtimeMs, before);
  assert.match(evidenceText({ criteria: [], lanes: [], gates: [] }), /empty/u);
});

test('X30: the restart chip compares the version session start recorded with the install manifest', (t) => {
  const fx = homeOf(t);
  assert.equal(recordLoadedVersion(fx.project), true);
  const loaded = readLoadedVersion([fx.project]);
  assert.match(loaded, /^\d+\.\d+\.\d+$/u);
  assert.equal(chipFor([fx.project], loaded), '');
  assert.equal(restartChip(loaded, '9.9.9'), 'restart to 9.9.9');
  assert.equal(restartChip('2.0.1', '2.0.0'), '');
  assert.equal(restartChip('2.0.0', 'not a version'), '');
  const row = statusRow(fx, { model: { display_name: 'Grok' } }, { LITGROK_LOADED_VERSION: '9.9.9', LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1' });
  assert.equal(stripVTControlCharacters(row.stdout).includes('restart to'), false);
});

test('X31: the status mark names the percent when handoff is on and warns when the setting does not add up', async (t) => {
  const fx = homeOf(t);
  const status = fileURLToPath(new URL('../.grok/hooks/lit-status-line.mjs', import.meta.url));
  mkdirSync(join(fx.project, '.grok', 'litgrok'), { recursive: true });
  writeFileSync(join(fx.project, '.grok', 'litgrok', 'auto-handoff.json'), '{"enabled":true,"percent":60}\n');
  const row = spawnSync(process.execPath, [status], {
    cwd: fx.project,
    encoding: 'utf8',
    env: {
      HOME: fx.home, PATH: process.env.PATH, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', TERM: 'xterm-256color',
      LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1', COLUMNS: '160',
    },
    input: `${JSON.stringify({ cwd: fx.project, workspace: { current_dir: fx.project }, model: { display_name: 'Grok' }, context_window: { used_percentage: 10, context_window_size: 200000 } })}\n`,
  });
  assert.match(stripVTControlCharacters(row.stdout), /handoff@60%/u);
  writeFileSync(join(fx.project, '.grok', 'litgrok', 'auto-handoff.json'), '{"enabled":true,"percent":150}\n');
  const bad = spawnSync(process.execPath, [status], {
    cwd: fx.project,
    encoding: 'utf8',
    env: {
      HOME: fx.home, PATH: process.env.PATH, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', TERM: 'xterm-256color',
      LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1', COLUMNS: '160',
    },
    input: `${JSON.stringify({ cwd: fx.project, workspace: { current_dir: fx.project }, model: { display_name: 'Grok' }, context_window: { used_percentage: 10, context_window_size: 200000 } })}\n`,
  });
  assert.match(stripVTControlCharacters(bad.stdout), /handoff ⚠/u);
});

test('X33: the terminal draws no app look, and look off writes no host theme', async (t) => {
  const fx = homeOf(t);
  const set = await cli(fx, ['config', 'look', 'off']);
  assert.equal(set.status, 0);
  assert.equal(readFileSync(join(fx.home, '.grok', 'litgrok-config.json'), 'utf8').includes('"look": "off"'), true);
  assert.equal(existsSafe(join(fx.home, '.grok', 'config.toml')), false);
});

const STATUS = fileURLToPath(new URL('../.grok/hooks/lit-status-line.mjs', import.meta.url));

function writeLedger(fx, sessionId, records) {
  const name = `${createHash('sha256').update(sessionId).digest('hex').slice(0, 32)}.jsonl`;
  const dir = join(fx.project, '.grok', 'litgrok', 'session-ledger');
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, name), `${records.map((record) => JSON.stringify({ schema: 'litgrok.hook-event/v1', sessionId, ...record })).join('\n')}\n`);
}

function statusRow(fx, payload, env) {
  return spawnSync(process.execPath, [STATUS], {
    cwd: fx.project,
    encoding: 'utf8',
    env: { HOME: fx.home, PATH: process.env.PATH, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', TERM: 'xterm-256color', COLUMNS: '140', ...env },
    input: `${JSON.stringify({ cwd: fx.project, workspace: { current_dir: fx.project }, ...payload })}\n`,
  });
}

function existsSafe(path) {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
}
