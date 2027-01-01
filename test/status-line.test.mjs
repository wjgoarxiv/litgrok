import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { run } from '../bin/litgrok.mjs';
import { writeHudRecords } from '../.grok/hooks/litgrok-hud-state.mjs';
import { updateWorkflowState, workflowStatePath } from '../.grok/hooks/workflow-stage.mjs';
import { installNotifications, installStatusLine, removeNotifications, removeStatusLine } from '../bin/status-line-config.mjs';

const TEST_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const PRODUCT_ROOT = dirname(TEST_DIRECTORY);
const HOOK = join(PRODUCT_ROOT, '.grok', 'hooks', 'user-prompt-submit.mjs');
const STATUS_SCRIPT = join(PRODUCT_ROOT, '.grok', 'hooks', 'lit-status-line.mjs');

function sandbox() {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-status-line-'));
  const home = join(root, 'fake home');
  const workspace = join(root, 'workspace');
  const stateRoot = join(root, 'state');
  mkdirSync(home);
  mkdirSync(workspace);
  return { root, home, workspace, stateRoot };
}

function baseEnvironment(home) {
  // A terminal that announces truecolor, as the status command needs to draw the 24-bit values.
  const env = { ...process.env, HOME: home };
  delete env.CI;
  delete env.NO_COLOR;
  delete env.COLUMNS;
  for (const key of ['COLORFGBG', 'KITTY_WINDOW_ID', 'LITGROK_HUD_GLYPHS', 'TERM_PROGRAM', 'WT_SESSION']) delete env[key];
  return env;
}

function runPromptHook({ home, workspace, stateRoot, sessionId = '../../unsafe/session', prompt = 'lit-plan' }) {
  const event = { hookEventName: 'UserPromptSubmit', cwd: workspace, workspaceRoot: workspace, prompt };
  const env = {
    ...baseEnvironment(home),
    GROK_HOOK_EVENT: 'UserPromptSubmit',
    GROK_HOOK_NAME: 'user-prompt-submit',
    GROK_WORKSPACE_ROOT: workspace,
    LITGROK_HUD_STATE_ROOT: stateRoot,
  };
  if (sessionId !== null) {
    event.sessionId = sessionId;
    env.GROK_SESSION_ID = sessionId;
  }
  if (sessionId === null) delete env.GROK_SESSION_ID;
  return spawnSync(process.execPath, [HOOK], { cwd: workspace, encoding: 'utf8', env, input: `${JSON.stringify(event)}\n` });
}

function readHudRecords(stateRoot) {
  assert.ok(existsSync(stateRoot), 'the hook must create the configured temporary HUD state root');
  const entries = readdirSync(stateRoot);
  assert.equal(entries.length, 2, 'one session-keyed and one cwd-keyed record must exist');
  assert.ok(entries.every((entry) => /^[A-Za-z0-9_-]+\.json$/u.test(entry)), 'keys must be safe single-file names');
  return entries.map((entry) => JSON.parse(readFileSync(join(stateRoot, entry), 'utf8')));
}

function runStatus({ home, stateRoot, cwd, env = {}, model = 'grok-4', percentage = 42, extra = {}, script = STATUS_SCRIPT }) {
  assert.ok(existsSync(script), 'the status-line command must be packaged');
  const statusInput = { cwd, model: { display_name: model }, context_window: { used_percentage: percentage }, ...extra };
  return spawnSync(process.execPath, [script], {
    cwd,
    encoding: 'utf8',
    env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot, ...env },
    input: `${JSON.stringify(statusInput)}\n`,
  });
}

// The one-line row at every percent from 0 to 100, a few status lines at a time.
async function rowsAtEveryPercent({ home, stateRoot, cwd }, env) {
  const one = (percentage) => new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [STATUS_SCRIPT], {
      cwd, env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot, LITGROK_HUD_LINES: '1', LITGROK_HUD_MOTION: 'off', COLUMNS: '120', ...env },
    });
    let stdout = '';
    child.stdout.setEncoding('utf8');
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.on('error', reject);
    child.on('close', (code) => (code === 0 ? resolve(stdout.replace(/\n$/u, '')) : reject(new Error(`status line exited ${code} at ${percentage}%`))));
    child.stdin.end(`${JSON.stringify({ cwd, model: { display_name: 'grok-4' }, context_window: { used_percentage: percentage } })}\n`);
  });
  const rows = [];
  for (let start = 0; start <= 100; start += 12) {
    rows.push(...await Promise.all(Array.from({ length: Math.min(12, 101 - start) }, (_, at) => one(start + at))));
  }
  return rows;
}

// What a terminal draws for each character of a painted row: the character, its foreground and its background.
// A space shows only its background.
function drawnCells(text) {
  const drawn = [];
  let fg = '';
  let bg = '';
  for (const part of text.split(/(\u001b\[[0-9;]*m)/u)) {
    const codes = /^\u001b\[([0-9;]*)m$/u.exec(part);
    if (!codes) {
      for (const character of part) drawn.push({ character, fg: character === ' ' ? '' : fg, bg });
      continue;
    }
    const list = codes[1] === '' ? ['0'] : codes[1].split(';');
    for (let at = 0; at < list.length; at += 1) {
      if (list[at] === '0') {
        fg = '';
        bg = '';
      } else if (list[at] === '38' || list[at] === '48') {
        const size = list[at + 1] === '2' ? 4 : 2;
        const value = list.slice(at + 1, at + 1 + size).join(';');
        if (list[at] === '38') fg = value;
        else bg = value;
        at += size;
      }
    }
  }
  return drawn;
}

// The gauge's own cells in a row, never the printed `NN%` beside them: the three cells after `ctx `, or the five
// in the round form. `figure` is how the printed percent is drawn, which is the band colour.
function rowGauge(row, round) {
  const drawn = drawnCells(row);
  const characters = drawn.map(({ character }) => character);
  const text = characters.join('');
  const lead = 'ctx ';
  const start = [...text.slice(0, text.indexOf(lead))].length + lead.length;
  const end = start + (round ? 5 : 3);
  const key = ({ character, fg, bg }) => `${character}|${fg}|${bg}`;
  return { cells: drawn.slice(start, end).map(key), figure: drawn[end + 1].fg, plain: characters.slice(start, end).join('') };
}

function captureIo() {
  let stdout = '';
  let stderr = '';
  return {
    stdin: { isTTY: true },
    stdout: { isTTY: true, write(value) { stdout += String(value); return true; } },
    stderr: { isTTY: true, write(value) { stderr += String(value); return true; } },
    read() { return { stdout, stderr }; },
  };
}

async function runInstaller(args, home) {
  const io = captureIo();
  const env = baseEnvironment(home);
  // A user install with the status row adds the icon font; offline here, so no test downloads it.
  const fetch = async () => { throw new TypeError('offline in tests'); };
  const code = await run(args, { ...io, cwd: PRODUCT_ROOT, env, fetch });
  return { code, ...io.read() };
}

function statusBackups(home) {
  return readdirSync(join(home, '.grok')).filter((name) => /^config\.toml\.litgrok-backup-[a-f0-9-]+$/u.test(name));
}

test('UserPromptSubmit writes active and cleared HUD records with traversal-safe keys', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const active = runPromptHook({ home, workspace, stateRoot });
  assert.equal(active.status, 0, active.stderr);
  assert.equal(active.stdout, '', 'passive-hook stdout is ignored');
  assert.equal(active.stderr, '');
  const activeRecords = readHudRecords(stateRoot);
  for (const record of activeRecords) {
    assert.deepEqual(Object.keys(record).sort(), ['at', 'cwd', 'discipline', 'sessionId']);
    assert.equal(record.sessionId, '../../unsafe/session');
    assert.equal(record.cwd, workspace);
    assert.equal(record.discipline, 'lit-plan');
    assert.ok(Number.isFinite(Date.parse(record.at)));
  }
  assert.equal(existsSync(join(root, 'unsafe')), false, 'an unsafe session key must not escape the state root');

  const idle = runPromptHook({ home, workspace, stateRoot, prompt: 'ordinary prompt' });
  assert.equal(idle.status, 0, idle.stderr);
  assert.equal(idle.stdout, '');
  assert.ok(readHudRecords(stateRoot).every((record) => record.discipline === null), 'a later ordinary prompt clears the activation');
});

test('HUD discipline follows bounded visible prompt tokens and clears code or nonmatches', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));

  const prompts = [
    ['lit', 'litwork'],
    ['hi lit', 'litwork'],
    ['... installed well. lit', 'litwork'],
    ['litwork', 'litwork'],
    ['lit-handoff', 'lit-handoff'],
    ['autoresearch', 'autoresearch'],
    ['autoconference', 'autoconference'],
    ['lit-scientific-visualization', 'lit-scientific-visualization'],
    ['lit-plan', 'lit-plan'],
    ['LIT-PLAN', 'lit-plan'],
    ['/lit-handoff', 'lit-handoff'],
    ['lit-plan then litwork', 'lit-plan'],
    ['litgrok', null],
    ['literature', null],
    ['split', null],
    ['lit-plan-x', null],
    ['`lit`', null],
    ['```text\nlit\n```', null],
    // A skill name inside a sentence is a mention, not a route: the card names no discipline for it.
    ['`lit` then lit-plan', null],
    ['example:\n~~~md\nlit-plan\n~~~\nnow lit-handoff', null],
    ['example:\n~~~md\nlit-plan\n~~~\nlit-handoff now', 'lit-handoff'],
  ];

  for (const [prompt, discipline] of prompts) {
    const hook = runPromptHook({ home, workspace, stateRoot, sessionId: 'hud-discipline-session', prompt });
    assert.equal(hook.status, 0, `${prompt}: ${hook.stderr}`);
    assert.equal(hook.stdout, '');
    const records = readHudRecords(stateRoot);
    assert.ok(records.every((record) => record.discipline === discipline), `${prompt}: HUD records should be ${discipline}`);

    const status = runStatus({ home, stateRoot, cwd: workspace, env: { LITGROK_HUD_COLOR: '0', COLUMNS: '120', LITGROK_HUD_LINES: '1' } });
    assert.equal(status.status, 0, `${prompt}: ${status.stderr}`);
    const expected = discipline
      ? `[🔥LIT] | grok-4 │ ctx █▎░ 42% │ 🔥 LIT IGNITED · ${discipline} 🔥`
      : '[🔥LIT] | grok-4 │ ctx █▎░ 42%';
    assert.equal(stripVTControlCharacters(status.stdout).trim(), expected, prompt);
    assert.equal(status.stdout.includes('\u001b'), false, 'the plain HUD row emits zero escape bytes');
  }
});

test('the rewind look paints each cell of its text through the hue wheel', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const hook = runPromptHook({ home, workspace, stateRoot, sessionId: 'rewind-rainbow', prompt: 'lit adhd' });
  assert.equal(hook.status, 0, hook.stderr);
  const status = runStatus({ home, stateRoot, cwd: workspace, env: { LITGROK_HUD_COLOR: '24', LITGROK_HUD_MOTION: 'off', LITGROK_HUD_LINES: '1', COLUMNS: '120' } });
  assert.equal(status.status, 0, status.stderr);
  const row = status.stdout.split('\n')[0];
  // Every painted cell is an SGR code plus one character, so the word never appears literally:
  // decode the (character, hue) pairs and find the mark in them.
  const pairs = [...row.matchAll(/\u001b\[38;2;(\d+;\d+;\d+)m(.)/gu)].map((match) => ({ hue: match[1], ch: match[2] }));
  const at = pairs.map((pair) => pair.ch).join('').indexOf('IGNITED · lit-now');
  assert.ok(at !== -1, 'the ignition mark renders');
  const hues = new Set(pairs.slice(at, at + 'IGNITED · lit-now'.length).map((pair) => pair.hue));
  assert.ok(hues.size >= 8, `each cell rides the wheel (found ${hues.size} hues)`);
});

test('every HUD row fits its columns with the rewind look on', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const hook = runPromptHook({ home, workspace, stateRoot, sessionId: 'rewind-width', prompt: 'lit adhd' });
  assert.equal(hook.status, 0, hook.stderr);
  const cells = (line) => [...line].reduce((n, ch) => n + (/\p{Extended_Pictographic}/u.test(ch) ? 2 : 1), 0);
  for (const columns of [60, 80, 120, 160]) {
    for (const lines of [{ LITGROK_HUD_LINES: '1' }, {}]) {
      const status = runStatus({ home, stateRoot, cwd: workspace, env: { LITGROK_HUD_COLOR: '24', LITGROK_HUD_MOTION: 'off', COLUMNS: String(columns), ...lines } });
      assert.equal(status.status, 0, status.stderr);
      for (const row of stripVTControlCharacters(status.stdout).trimEnd().split('\n')) {
        assert.ok(cells(row) <= columns - 1, `columns=${columns} lines=${lines.LITGROK_HUD_LINES ?? 'card'}: ${cells(row)} cells fit`);
      }
    }
  }
});

test('HUD hook refuses state roots inside the fake home or project', (t) => {
  const { root, home, workspace } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  for (const unsafeRoot of [join(home, '.grok', 'litgrok-hud'), join(workspace, '.grok', 'litgrok-hud')]) {
    const result = runPromptHook({ home, workspace, stateRoot: unsafeRoot });
    // Only the display record is refused: a prompt that failed here could start no run, and so no guard.
    assert.match(result.stderr, /status line record: HUD_STATE_ROOT_UNSAFE/u, 'home or project state is rejected');
    assert.equal(result.status, 0, result.stderr);
    assert.equal(existsSync(unsafeRoot), false);
  }
});

test('UserPromptSubmit falls back to workspace and cwd keys when the session id is absent', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const result = runPromptHook({ home, workspace, stateRoot, sessionId: null });

  assert.equal(result.status, 0, result.stderr);
  const records = readHudRecords(stateRoot);
  assert.ok(records.every((record) => record.sessionId === null && record.discipline === 'lit-plan'));
});

test('status line renders activation, idle fallback, plain text, NO_COLOR, and a bounded row', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const hook = runPromptHook({ home, workspace, stateRoot });
  assert.equal(hook.status, 0, hook.stderr);
  const ONE = { LITGROK_HUD_LINES: '1' };
  // The same words with no sunset beside them; test/sunset.test.mjs proves the sunset moves none of them.
  const LIGHT = { COLORFGBG: '0;15' };

  const plain = runStatus({ home, stateRoot, cwd: workspace, env: { ...ONE, LITGROK_HUD_COLOR: '0' } });
  assert.equal(plain.status, 0, plain.stderr);
  assert.equal(stripVTControlCharacters(plain.stdout).trim(), '[🔥LIT] | grok-4 │ ctx █▎░ 42% │ 🔥 LIT IGNITED · lit-plan 🔥');
  assert.equal(plain.stdout.includes('\u001b'), false, 'LITGROK_HUD_COLOR=0 emits zero escape bytes');

  // While a discipline is active the default HUD is the card: its title and the figures.
  const card = runStatus({ home, stateRoot, cwd: workspace, env: { LITGROK_HUD_COLOR: '0' } });
  const cardLines = stripVTControlCharacters(card.stdout).trimEnd().split('\n');
  assert.equal(cardLines.length, 2);
  assert.match(cardLines[0], /^\[🔥LIT\] \| · lit-plan {2,}idle$/u, 'one badge, and the state sits at the right edge');
  assert.equal([...cardLines[0]].length + 1, 79, 'without COLUMNS the card keeps to 79 cells (the flame is two)');
  assert.equal(cardLines[1], 'grok-4 │ ctx █▎░ 42%');

  const otherWorkspace = join(root, 'other-workspace');
  mkdirSync(otherWorkspace);
  const idle = runStatus({ home, stateRoot, cwd: otherWorkspace, env: { LITGROK_HUD_COLOR: '0' } });
  assert.equal(idle.status, 0, idle.stderr);
  assert.equal(stripVTControlCharacters(idle.stdout).trim(), '[🔥LIT] | grok-4 │ ctx █▎░ 42%', 'with nothing active the HUD stays one row');
  const coloredIdle = runStatus({ home, stateRoot, cwd: otherWorkspace, env: LIGHT });
  assert.equal(coloredIdle.status, 0, coloredIdle.stderr);
  assert.equal(stripVTControlCharacters(coloredIdle.stdout).trim(), '🔥LIT  | grok-4 │ ctx █▎░ 42%', 'in colour the brackets become the pill\'s padding');
  assert.ok(coloredIdle.stdout.startsWith('\u001b[0m\u001b[1m\u001b[48;2;125;207;255m '), 'the family mark is a space-padded pill from Tokyo Night cyan');
  assert.match(coloredIdle.stdout, /\u001b\[48;2;247;118;142m \u001b\[0m/u, 'the pill ends on Tokyo Night red');
  assert.match(coloredIdle.stdout, /\u001b\[38;2;255;99;55m\[?█/u, 'a context below 70% is the accent');

  const colored = runStatus({ home, stateRoot, cwd: workspace, env: { ...ONE, ...LIGHT } });
  assert.equal(colored.status, 0, colored.stderr);
  const visible = '[🔥LIT] | grok-4 │ ctx █▎░ 42% │ 🔥 LIT IGNITED · lit-plan 🔥';
  assert.equal(stripVTControlCharacters(colored.stdout).trim(), '🔥LIT  | grok-4 │ ctx █▎░ 42% │  🔥 LIT  IGNITED · lit-plan 🔥', 'in colour the 🔥 LIT of the mark is a padded chip');
  assert.ok(colored.stdout.includes('\u001b[48;2;255;45;149m\u001b[38;2;11;15;20m\u001b[1m 🔥 LIT \u001b[0m\u001b[1m\u001b[38;2;255;99;55m IGNITED · lit-plan 🔥\u001b[0m'), 'a pink chip, then the bold accent');

  const noColor = runStatus({ home, stateRoot, cwd: workspace, env: { ...ONE, NO_COLOR: '1' } });
  assert.equal(noColor.status, 0, noColor.stderr);
  assert.equal(stripVTControlCharacters(noColor.stdout).trim(), visible);
  assert.equal(noColor.stdout.includes('\u001b'), false, 'NO_COLOR emits zero escape bytes');

  const longDiscipline = 'a-very-long-discipline-name';
  writeHudRecords({
    env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot },
    sessionId: 'clipped-discipline',
    cwd: workspace,
    workspaceRoot: workspace,
    discipline: longDiscipline,
  });
  const clippedDiscipline = runStatus({ home, stateRoot, cwd: workspace, env: { ...ONE, ...LIGHT, COLUMNS: '60' } });
  assert.equal(clippedDiscipline.status, 0, clippedDiscipline.stderr);
  assert.match(stripVTControlCharacters(clippedDiscipline.stdout).trimEnd(), /^ 🔥LIT {2}\| … │ ctx █▎░ 42% │ {2}🔥 LIT {2}IGNITED · [^\n]*… 🔥$/u, 'the model is clipped first, then the discipline');
  assert.match(clippedDiscipline.stdout, /\u001b\[38;2;255;99;55m IGNITED · [^\u001b]*… 🔥\u001b\[0m/u, 'the clipped ellipsis is painted after plain-text clipping');

  const long = runStatus({ home, stateRoot, cwd: workspace, model: 'grok-model-'.repeat(12), env: { ...ONE, ...LIGHT }, extra: { effort: { level: 'high' }, context_window: { used_percentage: 42, context_window_size: 256000 } } });
  assert.equal(long.status, 0, long.stderr);
  const bounded = stripVTControlCharacters(long.stdout).trim();
  assert.equal(bounded.split(/\r?\n/u).length, 1);
  assert.ok(bounded.length < 80, 'the row must be trimmed below 80 cells');
  assert.match(bounded, /^🔥LIT {2}\| … \[high\] │ ctx █▎░ 42%\/256k │ /u, 'the model name is clipped and the effort and gauge stay');
  const wide = runStatus({ home, stateRoot, cwd: workspace, model: 'grok-model-'.repeat(12), env: { ...ONE, COLUMNS: '200' } });
  assert.ok(stripVTControlCharacters(wide.stdout).trim().length > 80, 'a wider row from Grok COLUMNS keeps more of the model');
});

test('status line keeps the compact layout: installed version, effort, window size, unknown context', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // An installed copy finds its version in the install manifest beside its hooks folder.
  const installed = join(root, 'installed', '.grok');
  mkdirSync(join(installed, 'hooks'), { recursive: true });
  for (const name of readdirSync(dirname(STATUS_SCRIPT))) {
    if (name.endsWith('.mjs')) writeFileSync(join(installed, 'hooks', name), readFileSync(join(dirname(STATUS_SCRIPT), name)));
  }
  writeFileSync(join(installed, '.litgrok-install-manifest.json'), `${JSON.stringify({ schema: 'litgrok.install-manifest/v1', version: '9.8.7', files: {} })}\n`);
  const script = join(installed, 'hooks', 'lit-status-line.mjs');
  const row = (extra, percentage = 10) => {
    const result = runStatus({ home, stateRoot, cwd: workspace, model: 'Grok 4.5', percentage, extra, script, env: { LITGROK_HUD_COLOR: '0' } });
    assert.equal(result.status, 0, result.stderr);
    return result.stdout.trimEnd();
  };
  const window = { context_window: { used_percentage: 10, context_window_size: 2000000 } };
  assert.equal(row({ effort: { level: 'high' }, ...window }), '[🔥LIT v9.8.7] | Grok 4.5 [high] │ ctx ▍░░ 10%/2m');
  assert.equal(row({ context_window: { used_percentage: 10, context_window_size: 256000 } }), '[🔥LIT v9.8.7] | Grok 4.5 │ ctx ▍░░ 10%/256k');
  assert.equal(row({ context_window: { context_window_size: 256000 } }), '[🔥LIT v9.8.7] | Grok 4.5 │ ctx ?/256k');
  assert.equal(row({ context_window: {} }), '[🔥LIT v9.8.7] | Grok 4.5 │ ctx ?');
  assert.equal(row({ effort: { level: '\u001b[31mhigh' }, ...window }), '[🔥LIT v9.8.7] | Grok 4.5 │ ctx ▍░░ 10%/2m', 'an odd effort value is not echoed');
  writeFileSync(join(installed, '.litgrok-install-manifest.json'), '{"version":"\u001b[31m1"}\n');
  assert.equal(row(window), '[🔥LIT] | Grok 4.5 │ ctx ▍░░ 10%/2m', 'an unreadable manifest drops the version');
});

test('user opt-in merges status line config and backs up the prior config', async (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const grokRoot = join(home, '.grok');
  mkdirSync(grokRoot);
  const configPath = join(grokRoot, 'config.toml');
  const original = '# local settings\n[model]\nname = "grok-4"\n';
  writeFileSync(configPath, original);

  const result = await runInstaller(['install', '--user', '--yes', '--status-line'], home);
  assert.equal(result.code, 0, result.stderr);
  const config = readFileSync(configPath, 'utf8');
  assert.ok(config.startsWith(original));
  assert.match(config, /\[ui\.status_line\]/u);
  assert.match(config, /type\s*=\s*"command"/u);
  assert.match(config, /command\s*=\s*"node .*\/\.grok\/hooks\/lit-status-line\.mjs'?"/u);
  assert.match(config, /refresh_interval\s*=\s*2/u);
  const backups = statusBackups(home);
  assert.equal(backups.length, 1);
  assert.equal(readFileSync(join(grokRoot, backups[0]), 'utf8'), original);
  assert.ok(existsSync(join(grokRoot, 'hooks', 'lit-status-line.mjs')));
});

test('status-line opt-in is disabled by default and rejected for project scope', async (t) => {
  const { root, home, workspace } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const preview = await runInstaller(['install', '--user', '--yes', '--status-line', '--dry-run'], home);
  assert.equal(preview.code, 0, preview.stderr);
  assert.equal(existsSync(join(home, '.grok')), false, 'status-line dry-run must not change fake user config');

  const normal = await runInstaller(['install', '--user', '--yes'], home);
  assert.equal(normal.code, 0, normal.stderr);
  assert.equal(existsSync(join(home, '.grok', 'config.toml')), false);

  const projectIo = captureIo();
  const project = await run(['install', '--project', '--yes', '--status-line'], {
    ...projectIo,
    cwd: workspace,
    env: baseEnvironment(home),
  });
  assert.notEqual(project, 0);
  assert.equal(existsSync(join(workspace, '.grok')), false);
  assert.equal(existsSync(join(home, '.grok', 'config.toml')), false);
});

test('status-line opt-in still writes config when the payload is already current', async (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const first = await runInstaller(['install', '--user', '--yes'], home);
  assert.equal(first.code, 0, first.stderr);

  const second = await runInstaller(['install', '--user', '--yes', '--status-line'], home);
  assert.equal(second.code, 0, second.stderr);
  assert.match(readFileSync(join(home, '.grok', 'config.toml'), 'utf8'), /\[ui\.status_line\]/u);
});

test('existing user status line is preserved through opt-in and uninstall', async (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const grokRoot = join(home, '.grok');
  mkdirSync(grokRoot);
  const configPath = join(grokRoot, 'config.toml');
  const original = '[ui.status_line]\ntype = "builtin"\nitems = ["cwd"]\n\n[model]\nname = "grok-4"\n';
  writeFileSync(configPath, original);

  const install = await runInstaller(['install', '--user', '--yes', '--status-line'], home);
  assert.equal(install.code, 0, install.stderr);
  assert.equal(readFileSync(configPath, 'utf8'), original);
  assert.equal(statusBackups(home).length, 0, 'a config that was not changed needs no backup');

  const uninstall = await runInstaller(['uninstall', '--user', '--yes'], home);
  assert.equal(uninstall.code, 0, uninstall.stderr);
  assert.equal(readFileSync(configPath, 'utf8'), original);
});

test('uninstall preserves a status-line command changed by the user after opt-in', async (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const configPath = join(home, '.grok', 'config.toml');
  const install = await runInstaller(['install', '--user', '--yes', '--status-line'], home);
  assert.equal(install.code, 0, install.stderr);
  const edited = readFileSync(configPath, 'utf8').replace(/command\s*=\s*"[^"]+"/u, 'command = "node /user/custom-status.mjs"');
  writeFileSync(configPath, edited);

  const uninstall = await runInstaller(['uninstall', '--user', '--yes'], home);
  assert.equal(uninstall.code, 0, uninstall.stderr);
  assert.equal(readFileSync(configPath, 'utf8'), edited);
});

test('uninstall removes only the managed status-line value and backs up the changed config', async (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const grokRoot = join(home, '.grok');
  mkdirSync(grokRoot);
  const configPath = join(grokRoot, 'config.toml');
  const original = '[model]\nname = "grok-4"\n';
  writeFileSync(configPath, original);

  const install = await runInstaller(['install', '--user', '--yes', '--status-line'], home);
  assert.equal(install.code, 0, install.stderr);
  const installedConfig = readFileSync(configPath, 'utf8');
  writeFileSync(configPath, `${installedConfig}\n[mcp]\nservers = []\n`);
  const beforeUninstall = readFileSync(configPath, 'utf8');

  const uninstall = await runInstaller(['uninstall', '--user', '--yes'], home);
  assert.equal(uninstall.code, 0, uninstall.stderr);
  const remaining = readFileSync(configPath, 'utf8');
  assert.ok(remaining.startsWith(original));
  assert.match(remaining, /\[mcp\]\nservers = \[\]/u);
  assert.doesNotMatch(remaining, /litgrok-managed-status-line|\[ui\.status_line\]/u);
  assert.ok(statusBackups(home).some((name) => readFileSync(join(grokRoot, name), 'utf8') === beforeUninstall));
});

const CONFIG_SHAPES = {
  'empty file': '',
  'no final newline': 'a = 1',
  'one final newline': 'a = 1\n',
  'blank line at the end': 'a = 1\n\n',
  'two blank lines at the end': 'a = 1\n\n\n',
  'table without final newline': '[model]\nname = "grok-4"',
  'CRLF lines': '[model]\r\nname = "grok-4"\r\n',
  'comment only': '# local settings\n',
  'ui table header': '[ui]\ntheme = "dark"\n',
  'ui dotted keys': 'ui.theme = "dark"\n',
  'ui inline table inside another table': '[tool]\nui = { theme = "dark" }\n',
  'ui = text inside a multi-line string': 's = """\nui = 1\n[fake]\n"""\n',
  'ui = text inside a multi-line literal string': "s = '''\nui = 1\n'''\n",
};

test('status-line install then remove restores the original config bytes for every shape', (t) => {
  for (const [shape, original] of Object.entries(CONFIG_SHAPES)) {
    const root = mkdtempSync(join(tmpdir(), 'litgrok-status-shape-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const config = join(root, 'config.toml');
    writeFileSync(config, original);
    assert.equal(installStatusLine(root).changed, true, `${shape}: installs`);
    assert.match(readFileSync(config, 'utf8'), /\[ui\.status_line\]/u, shape);
    assert.equal(removeStatusLine(root).changed, true, `${shape}: removes`);
    assert.equal(readFileSync(config, 'utf8'), original, `${shape}: original bytes come back`);
  }
});

test('status-line install fails closed when ui is already a value or an array of tables', (t) => {
  for (const original of [
    'ui = { theme = "dark" }\n',
    '"ui" = { theme = "dark" }\n',
    "ui = 'compact'\n",
    '[[ui]]\ntheme = "dark"\n',
    'a = [\n  [1, 2]\n]\nui = { theme = "x" }\n',
    'a = [\n  "]",\n  [3],\n]\nui = 1\n',
    's = """\n[fake]\n"""\nui = { theme = "x" }\n',
    'm = { a = [\n1] }\n"ui" = 2\n',
  ]) {
    const root = mkdtempSync(join(tmpdir(), 'litgrok-status-conflict-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const config = join(root, 'config.toml');
    writeFileSync(config, original);
    const result = installStatusLine(root);
    assert.equal(result.changed, false, original);
    assert.match(result.detail, /not configured.*ui/u, original);
    assert.equal(readFileSync(config, 'utf8'), original, 'the config is left untouched');
    assert.equal(readdirSync(root).length, 1, 'no backup or temporary file is left behind');
  }
});

test('the finish notification is opt-in, user scope only, and uninstall takes back exactly what it added', async (t) => {
  const { root, home, workspace } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const grokRoot = join(home, '.grok');
  mkdirSync(grokRoot);
  const configPath = join(grokRoot, 'config.toml');
  const original = '[ui]\ntheme = "dark"\n';
  writeFileSync(configPath, original);

  const preview = await runInstaller(['install', '--user', '--yes', '--notify', '--dry-run'], home);
  assert.equal(preview.code, 0, preview.stderr);
  assert.match(preview.stdout, /would configure user finish notification .*config\.toml/u);
  assert.equal(readFileSync(configPath, 'utf8'), original, 'a dry run writes nothing');

  const plain = await runInstaller(['install', '--user', '--yes'], home);
  assert.equal(plain.code, 0, plain.stderr);
  assert.equal(readFileSync(configPath, 'utf8'), original, 'off unless asked for');

  for (const args of [['install', '--project', '--yes', '--notify'], ['uninstall', '--user', '--yes', '--notify']]) {
    const io = captureIo();
    assert.notEqual(await run(args, { ...io, cwd: workspace, env: baseEnvironment(home) }), 0, args.join(' '));
  }

  const install = await runInstaller(['install', '--user', '--yes', '--notify', '--status-line'], home);
  assert.equal(install.code, 0, install.stderr);
  assert.match(install.stdout, /finish notification configured/u);
  const config = readFileSync(configPath, 'utf8');
  assert.ok(config.startsWith(original));
  assert.match(config, /# litgrok-managed-notifications-v1\n\[ui\.notifications\]\ncondition = "always"\nevents = \["turn_complete", "approval_required", "agent_error"\]\n/u);
  assert.match(config, /\[ui\.status_line\]/u);

  const again = await runInstaller(['install', '--user', '--yes', '--notify'], home);
  assert.equal(again.code, 0, again.stderr);
  assert.equal(readFileSync(configPath, 'utf8'), config, 'a second opt-in changes nothing');

  const uninstall = await runInstaller(['uninstall', '--user', '--yes'], home);
  assert.equal(uninstall.code, 0, uninstall.stderr);
  assert.equal(readFileSync(configPath, 'utf8'), original, 'both blocks come out and the original bytes come back');
});

test('the finish notification leaves the user\'s own notification settings and conflicting ui values alone', (t) => {
  for (const original of [
    '[ui.notifications]\nmethod = "bel"\n',
    '[[ui.notifications.hooks]]\ncommand = "afplay /System/Library/Sounds/Glass.aiff"\n',
    '[ui]\nnotifications = { condition = "never" }\n',
    'ui = { theme = "dark" }\n',
    '[[ui]]\ntheme = "dark"\n',
  ]) {
    const root = mkdtempSync(join(tmpdir(), 'litgrok-notify-preserve-'));
    t.after(() => rmSync(root, { recursive: true, force: true }));
    const config = join(root, 'config.toml');
    writeFileSync(config, original);
    const result = installNotifications(root);
    assert.equal(result.changed, false, original);
    assert.equal(readFileSync(config, 'utf8'), original, 'the config is left untouched');
    assert.equal(readdirSync(root).length, 1, 'no backup or temporary file is left behind');
  }

  const root = mkdtempSync(join(tmpdir(), 'litgrok-notify-edited-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const config = join(root, 'config.toml');
  writeFileSync(config, 'a = 1');
  assert.equal(installNotifications(root).changed, true);
  const edited = readFileSync(config, 'utf8').replace('condition = "always"', 'condition = "unfocused"');
  writeFileSync(config, edited);
  assert.equal(removeNotifications(root).changed, false, 'an edited block is the user\'s now');
  assert.equal(readFileSync(config, 'utf8'), edited);
  writeFileSync(config, edited.replace('condition = "unfocused"', 'condition = "always"'));
  assert.equal(removeNotifications(root).changed, true);
  assert.equal(readFileSync(config, 'utf8'), 'a = 1', 'the newline LitGrok added goes too');
});

test('a config.toml edited between the backup and the replace is kept, not overwritten', (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const grokRoot = join(home, '.grok');
  mkdirSync(grokRoot);
  const config = join(grokRoot, 'config.toml');
  const original = '[model]\nname = "grok-4"\n';
  const edited = '[model]\nname = "grok-4-heavy"\n';
  const cases = [
    ['status line', (options) => installStatusLine(grokRoot, options)],
    ['notification', (options) => installNotifications(grokRoot, options)],
  ];
  for (const [name, install] of cases) {
    writeFileSync(config, original);
    let raced = 0;
    const afterBackup = () => {
      raced += 1;
      writeFileSync(config, edited);
    };
    assert.throws(() => install({ afterBackup }), { code: 'STATUS_CONFIG_CHANGED' }, name);
    assert.equal(raced, 1, `${name}: the seam runs once, after the backup`);
    assert.equal(readFileSync(config, 'utf8'), edited, `${name}: the concurrent edit survives`);
    const left = readdirSync(grokRoot);
    assert.equal(left.filter((entry) => entry.endsWith('.tmp')).length, 0, `${name}: no temporary file is left`);
    const backups = left.filter((entry) => entry.startsWith('config.toml.litgrok-backup-'));
    assert.ok(backups.some((entry) => readFileSync(join(grokRoot, entry), 'utf8') === original), `${name}: the backup holds the pre-edit bytes`);
  }
  writeFileSync(config, original);
  assert.equal(installStatusLine(grokRoot).changed, true);
  const managed = readFileSync(config, 'utf8');
  assert.throws(() => removeStatusLine(grokRoot, { afterBackup: () => writeFileSync(config, `${managed}# mine\n`) }), { code: 'STATUS_CONFIG_CHANGED' });
  assert.equal(readFileSync(config, 'utf8'), `${managed}# mine\n`, 'removal keeps a concurrent edit too');
});

function ledgerFile(workspace, sessionId) {
  const name = `${createHash('sha256').update(sessionId).digest('hex').slice(0, 32)}.jsonl`;
  return join(workspace, '.grok', 'litgrok', 'session-ledger', name);
}

function writeLedger(workspace, sessionId, records) {
  const file = ledgerFile(workspace, sessionId);
  mkdirSync(join(workspace, '.grok', 'litgrok', 'session-ledger'), { recursive: true });
  writeFileSync(file, `${records.map((record) => JSON.stringify({ schema: 'litgrok.hook-event/v1', sessionId, ...record })).join('\n')}\n`);
}

function statusWithSession({ home, stateRoot, workspace, sessionId, promptId = 'p1', env = {}, extra = {} }) {
  return runStatus({
    home, stateRoot, cwd: workspace, env,
    extra: { session_id: sessionId, prompt_id: promptId, workspace: { repo_root: workspace }, ...extra },
  });
}

test('review-work selects the lanes look on every route; other disciplines stay plain', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ONE = { LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1' };
  for (const prompt of ['review-work', '/review-work', 'lit review']) {
    const sessionId = `lanes-${prompt.replaceAll(/[^a-z]/gu, '')}`;
    const hook = runPromptHook({ home, workspace, stateRoot, sessionId, prompt });
    assert.equal(hook.status, 0, `${prompt}: ${hook.stderr}`);
    const status = statusWithSession({ home, stateRoot, workspace, sessionId, env: ONE });
    assert.equal(status.status, 0, status.stderr);
    assert.match(stripVTControlCharacters(status.stdout), /REVIEW 0\/6/u, `${prompt}: the one-line row counts reported lanes`);
  }
  runPromptHook({ home, workspace, stateRoot, sessionId: 'lanes-review-work', prompt: 'review-work' });
  const card = statusWithSession({
    home, stateRoot, workspace, sessionId: 'lanes-review-work', env: { LITGROK_HUD_COLOR: '0', COLUMNS: '200' },
  });
  const title = stripVTControlCharacters(card.stdout).split('\n')[0];
  for (const lane of ['behavior', 'test', 'safety', 'integration', 'documentation', 'regression']) {
    assert.ok(title.includes(lane), `the card names the ${lane} lane`);
  }
  const narrow = statusWithSession({
    home, stateRoot, workspace, sessionId: 'lanes-review-work', env: { LITGROK_HUD_COLOR: '0', COLUMNS: '60' },
  });
  for (const row of stripVTControlCharacters(narrow.stdout).trimEnd().split('\n')) {
    assert.ok([...row].length <= 59, `narrow lanes card fits: ${row}`);
  }
  assert.ok(stripVTControlCharacters(narrow.stdout).includes('REVIEW'), 'the narrow card keeps the lanes label');
  writeHudRecords({
    env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot },
    sessionId: 'lanes-lit-plan', cwd: workspace, workspaceRoot: workspace, discipline: 'lit-plan',
  });
  const rerun = statusWithSession({ home, stateRoot, workspace, sessionId: 'lanes-lit-plan', env: ONE });
  assert.ok(!stripVTControlCharacters(rerun.stdout).includes('REVIEW'), 'a plain discipline shows no lanes');
  assert.ok(!stripVTControlCharacters(rerun.stdout).includes('YOUR TURN'), 'a plain discipline shows no waiting label');
});

test('two chats in one folder each keep their own skill on the card, and a chat that called none shows none', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const ONE = { LITGROK_HUD_COLOR: '0', LITGROK_HUD_LINES: '1' };
  const shown = (sessionId) => stripVTControlCharacters(statusWithSession({ home, stateRoot, workspace, sessionId, env: ONE }).stdout);
  for (const [sessionId, prompt] of [['chat-one', '/lit-team fix it'], ['chat-two', '/litresearch the parsers'], ['chat-three', 'hello']]) {
    assert.equal(runPromptHook({ home, workspace, stateRoot, sessionId, prompt }).status, 0);
  }
  assert.match(shown('chat-one'), /IGNITED · lit-team/u);
  assert.match(shown('chat-two'), /IGNITED · litresearch/u);
  assert.doesNotMatch(shown('chat-three'), /IGNITED/u);
  runPromptHook({ home, workspace, stateRoot, sessionId: 'chat-two', prompt: '/litresearch again' });
  assert.match(shown('chat-one'), /IGNITED · lit-team/u, 'a later prompt of the other chat changes nothing here');
  assert.doesNotMatch(shown('chat-new'), /IGNITED/u, 'a new chat does not start with the skill of another one');
});

test('a held plan gate and a live question show YOUR TURN in amber until the user types', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const now = new Date().toISOString();
  const sessionId = 'waiting-session';
  const held = [
    { event: 'UserPromptSubmit', promptId: 'p1', recordedAt: now },
    { event: 'Stop', recordedAt: now, signal: 'plan-gate-block', reason: 'save plans/x.md' },
  ];
  writeLedger(workspace, sessionId, held);
  const amber = statusWithSession({ home, stateRoot, workspace, sessionId, env: { LITGROK_HUD_COLOR: '24' } });
  assert.equal(amber.status, 0, amber.stderr);
  assert.ok(amber.stdout.includes('YOUR TURN'), 'the held turn names the wait');
  assert.match(amber.stdout, /\u001b\[1;38;2;255;190;80m[^\u001b]*YOUR TURN/u, 'the wait is bold amber');
  const asking = [
    { event: 'UserPromptSubmit', promptId: 'p2', recordedAt: now },
    { event: 'PreToolUse', recordedAt: now, tool: { name: 'ask_user_question' } },
  ];
  writeLedger(workspace, 'asking-session', asking);
  const question = statusWithSession({ home, stateRoot, workspace, sessionId: 'asking-session', promptId: 'p2', env: { LITGROK_HUD_COLOR: '0' } });
  assert.ok(stripVTControlCharacters(question.stdout).includes('YOUR TURN'), 'a live question waits on the user');
  const answered = [
    ...asking,
    { event: 'UserPromptSubmit', promptId: 'p3', recordedAt: now },
  ];
  writeLedger(workspace, 'asking-session', answered);
  const settled = statusWithSession({ home, stateRoot, workspace, sessionId: 'asking-session', promptId: 'p3', env: { LITGROK_HUD_COLOR: '0' } });
  assert.ok(!stripVTControlCharacters(settled.stdout).includes('YOUR TURN'), 'the wait stops when the user types');
});

test('the test lane follows the workflow verdict; lanes without a report stay dim', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sessionId = 'lanes-verdict';
  const file = ledgerFile(workspace, sessionId);
  mkdirSync(join(workspace, '.grok', 'litgrok', 'session-ledger'), { recursive: true });
  writeFileSync(file, '');
  updateWorkflowState(file, sessionId, { stage: 'review', test: { verdict: 'pass', count: 3 } });
  writeHudRecords({
    env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot },
    sessionId, cwd: workspace, workspaceRoot: workspace, discipline: 'review-work',
  });
  const coloured = statusWithSession({ home, stateRoot, workspace, sessionId, env: { LITGROK_HUD_COLOR: '24', COLUMNS: '200' } });
  assert.equal(coloured.status, 0, coloured.stderr);
  assert.match(coloured.stdout, /\u001b\[1;38;2;95;175;95mtest ✓ 3\u001b/u, 'a passing test lane is green');
  assert.match(coloured.stdout, /\u001b\[38;2;138;138;138mbehavior\u001b/u, 'a lane with no report stays dim');
  updateWorkflowState(file, sessionId, { test: { verdict: 'fail', count: 3 } });
  const failed = statusWithSession({ home, stateRoot, workspace, sessionId, env: { LITGROK_HUD_COLOR: '24', COLUMNS: '200' } });
  assert.match(failed.stdout, /\u001b\[1;38;2;215;95;95mtest ✗ 3\u001b/u, 'a failing test lane is red');
});

test('a finished done stage bursts once, then settles', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sessionId = 'burst-session';
  const now = new Date().toISOString();
  const file = ledgerFile(workspace, sessionId);
  mkdirSync(join(workspace, '.grok', 'litgrok', 'session-ledger'), { recursive: true });
  writeFileSync(file, '');
  updateWorkflowState(file, sessionId, { stage: 'review', plan: { done: 2, total: 2, next: '' }, ended: true });
  writeLedger(workspace, sessionId, [
    { event: 'UserPromptSubmit', promptId: 'p1', recordedAt: now },
    { event: 'Stop', recordedAt: now },
  ]);
  writeHudRecords({
    env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot },
    sessionId, cwd: workspace, workspaceRoot: workspace, discipline: 'litwork',
  });
  const burst = statusWithSession({ home, stateRoot, workspace, sessionId, env: { LITGROK_HUD_COLOR: '0' } });
  assert.ok(stripVTControlCharacters(burst.stdout).includes('★ complete'), 'the done turn bursts');
  const old = new Date(Date.now() - 120_000).toISOString();
  writeLedger(workspace, sessionId, [
    { event: 'UserPromptSubmit', promptId: 'p1', recordedAt: old },
    { event: 'Stop', recordedAt: old },
  ]);
  const settled = statusWithSession({ home, stateRoot, workspace, sessionId, env: { LITGROK_HUD_COLOR: '0' } });
  assert.ok(!stripVTControlCharacters(settled.stdout).includes('★'), 'the burst settles after the complete window');
});

test('the title keeps the agent count while subagents run after the turn, once and uncapped, until the last stops', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const at = (secondsAgo) => new Date(Date.now() - secondsAgo * 1000).toISOString();
  const lanes = (count) => Array.from({ length: count }, () => ({ event: 'SubagentStart', recordedAt: at(60) }));
  const start = [{ event: 'UserPromptSubmit', promptId: 'p1', recordedAt: at(100) }];
  const title = (sessionId, records, color, extra = {}) => {
    writeLedger(workspace, sessionId, records);
    writeHudRecords({
      env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot },
      sessionId, cwd: workspace, workspaceRoot: workspace, discipline: 'litwork',
    });
    const status = statusWithSession({ home, stateRoot, workspace, sessionId, env: { LITGROK_HUD_COLOR: color, COLUMNS: '160' }, extra });
    assert.equal(status.status, 0, status.stderr);
    return status.stdout.split('\n')[0];
  };
  const tint = (line) => line.match(/(\u001b\[[\d;]*m)[^\u001b]*\d+ agents?\u001b/u)?.[1];
  const reference = tint(title('lanes-running', [...start, ...lanes(2)], '256'));
  assert.ok(reference, 'the running turn draws the count');
  const phases = {
    done: [[...start, ...lanes(2), { event: 'Stop', recordedAt: at(5) }], /2 agents.*complete/u],
    idle: [[...start, ...lanes(2), { event: 'Stop', recordedAt: at(60) }], /2 agents.*idle/u],
    'your turn': [[...start, ...lanes(2), { event: 'Stop', recordedAt: at(5), signal: 'plan-gate-block', reason: 'save plans/x.md' }], /2 agents.*YOUR TURN/u, { turn: {} }],
  };
  for (const [name, [records, shape, extra]] of Object.entries(phases)) {
    const sessionId = `lanes-${name.replace(' ', '-')}`;
    const plain = title(sessionId, records, '0', extra);
    assert.match(plain, shape, `${name}: ${plain}`);
    assert.equal(plain.match(/agents?/gu).length, 1, `${name}: counted once`);
    assert.equal(tint(title(sessionId, records, '256', extra)), reference, `${name}: the same colour as the running turn`);
  }
  assert.match(title('lanes-seven', [...start, ...lanes(7), { event: 'Stop', recordedAt: at(5) }], '0'), /7 agents/u, 'not capped');
  const gone = title('lanes-gone', [...start, ...lanes(2), { event: 'Stop', recordedAt: at(5) }, { event: 'SubagentStop', recordedAt: at(4) }, { event: 'SubagentStop', recordedAt: at(3) }], '0');
  assert.doesNotMatch(gone, /agent/u, 'the count goes with the last subagent');
  assert.match(gone, /complete/u, 'a subagent stopping after the turn does not restart it');
});

test('status-line install refuses a symlinked config.toml and leaves its target alone', (t) => {
  const { root, home } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const grokRoot = join(home, '.grok');
  mkdirSync(grokRoot);
  const target = join(root, 'shared-config.toml');
  writeFileSync(target, '[model]\nname = "grok-4"\n');
  symlinkSync(target, join(grokRoot, 'config.toml'));
  assert.throws(() => installStatusLine(grokRoot), { code: 'STATUS_CONFIG_UNSAFE' });
  assert.equal(readFileSync(target, 'utf8'), '[model]\nname = "grok-4"\n');
  assert.equal(lstatSync(join(grokRoot, 'config.toml')).isSymbolicLink(), true);
});

// Colour set per form: LITGROK_HUD_COLOR=24 or 256, with NO_COLOR removed by baseEnvironment. The round form exists only
// in truecolor; at 256 colours a round glyph setting draws the unicode row, so the 256 form here covers both settings.
const ROW_FORMS = {
  'unicode, truecolor': { env: { LITGROK_HUD_COLOR: '24', LITGROK_HUD_GLYPHS: 'basic' }, round: false },
  'round, truecolor': { env: { LITGROK_HUD_COLOR: '24', LITGROK_HUD_GLYPHS: 'round' }, round: true },
  'unicode, 256 colours': { env: { LITGROK_HUD_COLOR: '256', LITGROK_HUD_GLYPHS: 'basic' }, round: false },
};

test('the one-line row gauge draws every percent from 0 to 100 differently, unicode and round, truecolor and 256 colours', async (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const PARTIAL = /^[▏▎▍▌▋▊▉]\|/u;
  for (const [name, { env, round }] of Object.entries(ROW_FORMS)) {
    const rows = await rowsAtEveryPercent({ home, stateRoot, cwd: workspace }, env);
    const gauges = rows.map((row) => rowGauge(row, round));
    assert.equal(new Set(gauges.map(({ cells }) => cells.join(' '))).size, 101, name);
    for (const [percent, { cells, figure }] of gauges.entries()) {
      // Whole cells keep their glyph and colour at every percent: full in the band colour the figure is drawn in,
      // empty as at 0%, and at most one cell between them is being filled.
      const empty = gauges[0].cells;
      const full = round ? `█|${figure}|2;42;36;64` : `█|${figure}|`;
      const inner = round ? cells.slice(1, -1) : cells;
      const kinds = inner.map((cell, at) => (cell === full ? 'F' : cell === empty[at + (round ? 1 : 0)] ? 'E' : PARTIAL.test(cell) ? 'P' : '?'));
      assert.match(kinds.join(''), /^F*P?E*$/u, `${name} ${percent}%: ${cells.join(' ')}`);
      assert.equal(inner.length, 3, `${name} ${percent}%`);
    }
  }
});

test('at 0 and 100 percent the row gauge is drawn byte for byte, with no brackets', async (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // Before the per-percent change; colour set explicitly as in ROW_FORMS.
  const BEFORE = {
    'unicode, truecolor': ['ctx \u001b[0m\u001b[38;2;68;68;68m░░░\u001b[0m ', 'ctx \u001b[0m\u001b[38;2;215;95;95m███\u001b[0m '],
    'round, truecolor': [
      'ctx \u001b[0m\u001b[38;2;42;36;64m\u001b[0m\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m   \u001b[0m\u001b[38;2;42;36;64m\u001b[0m ',
      'ctx \u001b[0m\u001b[38;2;215;95;95m\u001b[0m\u001b[38;2;215;95;95m\u001b[48;2;42;36;64m███\u001b[0m\u001b[38;2;215;95;95m\u001b[0m ',
    ],
    'unicode, 256 colours': ['ctx \u001b[0m\u001b[38;5;238m░░░\u001b[0m ', 'ctx \u001b[0m\u001b[38;5;167m███\u001b[0m '],
  };
  for (const [name, { env }] of Object.entries(ROW_FORMS)) {
    for (const [at, percentage] of [0, 100].entries()) {
      const status = runStatus({ home, stateRoot, cwd: workspace, percentage, env: { ...env, LITGROK_HUD_LINES: '1', LITGROK_HUD_MOTION: 'off', COLUMNS: '120' } });
      assert.equal(status.status, 0, status.stderr);
      assert.ok(status.stdout.includes(BEFORE[name][at]), `${name} ${percentage}%: ${JSON.stringify(status.stdout)}`);
    }
  }
});

test('without colour and in ASCII the row gauge gains partial marks, and the printed percent carries the exact value', async (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  // Three cells cannot show 101 states without colour. No whole percent fills exactly one or two of three cells, so the
  // reachable states are empty, full, and each partial mark in each cell: 2 + 3 x 7 = 23 with the eighth blocks,
  // 2 + 3 x 3 = 11 with the ASCII marks.
  const forms = {
    'unicode, NO_COLOR=1': { env: { NO_COLOR: '1', LITGROK_HUD_GLYPHS: 'basic' }, reachable: 23, marks: /^█*[▏▎▍▌▋▊▉]?░*$/u },
    'ascii, LITGROK_HUD_COLOR=0': { env: { LITGROK_HUD_COLOR: '0', LITGROK_HUD_GLYPHS: 'ascii' }, reachable: 11, marks: /^#*[.:=]?-*$/u },
  };
  for (const [name, { env, reachable, marks }] of Object.entries(forms)) {
    const rows = await rowsAtEveryPercent({ home, stateRoot, cwd: workspace }, env);
    const bars = rows.map((row, percent) => {
      assert.equal(row.includes('\u001b'), false, `${name}: no escape bytes`);
      const match = /ctx (\S+) (\d+)%/u.exec(row);
      assert.ok(match, `${name} ${percent}%: ${row}`);
      assert.equal(Number(match[2]), percent, `${name}: the printed figure is the exact percent`);
      assert.equal([...match[1]].length, 3, `${name} ${percent}%`);
      assert.match(match[1], marks, `${name} ${percent}%`);
      return match[1];
    });
    assert.equal(new Set(bars).size, reachable, `${name}: ${[...new Set(bars)].join(' ')}`);
    assert.ok(bars.every((bar, percent) => percent === 0 || bar !== bars[0]), `${name}: every percent above 0 shows a mark`);
  }
});

test('one status-line run resolves paths with the native realpath, one call per path and not one lstat per level', (t) => {
  const { root, home, workspace, stateRoot } = sandbox();
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const hook = runPromptHook({ home, workspace, stateRoot });
  assert.equal(hook.status, 0, hook.stderr);
  const deep = join(workspace, 'a', 'b', 'c', 'd', 'e', 'f');
  mkdirSync(deep, { recursive: true });
  const counts = join(root, 'realpath-counts.json');
  const preload = join(root, 'count-realpath.mjs');
  writeFileSync(preload, [
    "import fs from 'node:fs';",
    "import { syncBuiltinESMExports } from 'node:module';",
    "import { writeFileSync } from 'node:fs';",
    'const counted = { js: 0, native: 0, jsPaths: [] };',
    'const original = fs.realpathSync;',
    'const native = original.native;',
    // On Linux CI 24 JavaScript realpath calls came from outside the status line's own path work (likely Node's module
    // loader on the hook files); only calls on sandbox paths, the workspace the status line resolves, are counted.
    `const sandbox = ${JSON.stringify(root)};`,
    'const wrapped = (...args) => { const p = String(args[0]); if (p.startsWith(sandbox)) { counted.js += 1; counted.jsPaths.push(p); } return original(...args); };',
    'wrapped.native = (...args) => { counted.native += 1; return native(...args); };',
    'fs.realpathSync = wrapped;',
    'syncBuiltinESMExports();',
    `process.on('exit', () => writeFileSync(${JSON.stringify(counts)}, JSON.stringify(counted)));`,
    '',
  ].join('\n'));
  const status = spawnSync(process.execPath, ['--import', preload, STATUS_SCRIPT], {
    cwd: deep,
    encoding: 'utf8',
    env: { ...baseEnvironment(home), LITGROK_HUD_STATE_ROOT: stateRoot, LITGROK_HUD_LINES: '1', LITGROK_HUD_COLOR: '0' },
    input: `${JSON.stringify({ cwd: deep, model: { display_name: 'grok-4' }, context_window: { used_percentage: 42 } })}\n`,
  });
  assert.equal(status.status, 0, status.stderr);
  assert.ok(stripVTControlCharacters(status.stdout).includes('grok-4'), 'the row is still drawn');
  const counted = JSON.parse(readFileSync(counts, 'utf8'));
  assert.ok(counted.native + counted.js > 0, 'the run canonicalises paths at all');
  assert.equal(counted.js, 0, `the JavaScript realpath does one lstat per path level; the native one is a single call: ${counted.jsPaths.join(', ')}`);
});
