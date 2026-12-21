import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { run as installer } from '../bin/litgrok.mjs';
import { announcesTruecolor, hudDepth } from '../.grok/hooks/lit-caps.mjs';
import { cellWidth } from '../.grok/hooks/lit-layout.mjs';
import { writeHudRecords } from '../.grok/hooks/litgrok-hud-state.mjs';
import { updateWorkflowState } from '../.grok/hooks/workflow-stage.mjs';

// Colour depth, size limits and badges of the status command, and of the installer's own stage cards. The status
// command runs in a sandbox with only the variables a test names, so what the terminal announces is what the test says.
//
// The released default of the status command, with nothing set, was truecolor, and it stays: only a terminal that
// announces truecolor, or a depth the installer recorded in the user's real terminal, or LITGROK_HUD_COLOR changes it.

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SCRIPT = join(ROOT, '.grok', 'hooks', 'lit-status-line.mjs');
const SESSION = 'depth-session';
const NOW = Math.floor(Date.now() / 9000) * 9000 + 3000;
const TRUE_COLOUR = /\u001b\[[0-9;]*[34]8;2;/u;
const PALETTE = /\u001b\[[0-9;]*[34]8;5;/u;
const BASIC = { LITGROK_HUD_GLYPHS: 'basic' };
const FORCE_256 = { LITGROK_HUD_COLOR: '256' };
const WORK = [{ stage: 'plan' }, { ended: true }, { stage: 'work', plan: { done: 3, total: 7, next: '4. Document the flag' } }];
const cells = (text) => [...text].reduce((total, character) => total + cellWidth(character), 0);
const keyOf = (session) => createHash('sha256').update(session).digest('hex').slice(0, 32);

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-depth-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sb = { root, home: join(root, 'home'), workspace: join(root, 'workspace'), stateRoot: join(root, 'state') };
  mkdirSync(sb.home);
  mkdirSync(sb.workspace);
  writeHudRecords({ env: { ...process.env, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot }, sessionId: SESSION, cwd: sb.workspace, workspaceRoot: sb.workspace, discipline: 'litwork' });
  const ledger = join(sb.workspace, '.grok', 'litgrok', 'session-ledger', `${keyOf(SESSION)}.jsonl`);
  mkdirSync(dirname(ledger), { recursive: true });
  for (const patch of WORK) updateWorkflowState(ledger, SESSION, patch);
  const records = [['UserPromptSubmit', 100, { promptId: 'p1' }], ['PreToolUse', 12, { tool: { name: 'run_terminal_command' } }]];
  writeFileSync(ledger, records.map(([event, secondsAgo, extra]) => `${JSON.stringify({ schema: 'litgrok.hook-event/v1', event, sessionId: SESSION, cwd: sb.workspace, recordedAt: new Date(NOW - secondsAgo * 1000).toISOString(), ...extra })}\n`).join(''));
  return sb;
}

// The depth the installer recorded in the user's real terminal, as `litgrok install --user --status-line` leaves it.
function record(sb, depth) {
  const path = join(sb.home, '.grok', 'litgrok-hud.json');
  if (depth === null) return rmSync(path, { force: true });
  mkdirSync(dirname(path), { recursive: true });
  return writeFileSync(path, `${JSON.stringify({ schema: 'litgrok.hud/v1', glyphs: 'auto', depth })}\n`);
}

// A status command under a host that passes on only TERM, plus whatever the test adds.
function draw(sb, { env = {}, columns = 120 } = {}) {
  const input = { cwd: sb.workspace, session_id: SESSION, prompt_id: 'p1', turn: { started_at_ms: NOW - 100_000 }, workspace: { current_dir: sb.workspace, branch: 'main' }, model: { display_name: 'Grok 4.5' }, effort: { level: 'high' }, context_window: { used_percentage: 42, context_window_size: 2000000 }, cost: { total_cost_usd: 0.43 } };
  const result = spawnSync(process.execPath, ['--import', `data:text/javascript,Date.now=()=>${NOW}`, SCRIPT], {
    cwd: sb.workspace, encoding: 'utf8', input: `${JSON.stringify(input)}\n`,
    env: { PATH: process.env.PATH, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot, TERM: 'xterm-256color', SSH_CONNECTION: 'test', COLUMNS: String(columns), LITGROK_HUD_MOTION: 'off', ...env },
  });
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.slice(0, -1).split('\n');
  return { text: result.stdout, lines, plain: lines.map((line) => stripVTControlCharacters(line)) };
}

const badges = (plain) => (plain.join('\n').match(/\bLIT\b(?![\s-]*IGNITED)/gu) ?? []).length;

test('the depth rule, case by case: what it was released as, what the terminal announces, what the install recorded', () => {
  const is = (env, recorded = null) => hudDepth(env, recorded);
  // The released default: nothing set draws truecolor, and TERM saying 256 colours does not change that on its own.
  assert.equal(is({}), 24);
  assert.equal(is({ TERM: 'xterm-256color' }), 24);
  assert.equal(is({ TERM: 'xterm-256color' }, null), 24);
  // A terminal that announces truecolor, directly or by its own programme.
  for (const env of [{ COLORTERM: 'truecolor' }, { COLORTERM: '24bit' }, { WT_SESSION: '1' }, { KITTY_WINDOW_ID: '1' }, { TERM_PROGRAM: 'iTerm.app' }, { TERM_PROGRAM: 'WezTerm' }, { TERM_PROGRAM: 'vscode' }, { TERM: 'xterm-direct' }, { TERM: 'xterm-kitty' }]) {
    assert.equal(announcesTruecolor(env), true, JSON.stringify(env));
    assert.equal(is({ ...env, TERM: env.TERM ?? 'xterm-256color' }, '256'), 24, `${JSON.stringify(env)} beats a recorded 256`);
  }
  // The install ran in the real terminal and recorded what it announced; the host may pass on nothing.
  assert.equal(is({ TERM: 'xterm-256color' }, '256'), 256, 'recorded 256: the status command stays at 256 with nothing passed on');
  assert.equal(is({ TERM: 'xterm-256color' }, 'truecolor'), 24);
  assert.equal(is({}, '256'), 256);
  // The user's own words win.
  assert.equal(is({ LITGROK_HUD_COLOR: '256', COLORTERM: 'truecolor' }, 'truecolor'), 256);
  assert.equal(is({ LITGROK_HUD_COLOR: '24' }, '256'), 24);
  assert.equal(is({ LITGROK_HUD_COLOR: 'truecolor' }, '256'), 24);
  assert.equal(is({ LITGROK_HUD_COLOR: '16', COLORTERM: 'truecolor' }), 16);
  assert.equal(is({ LITGROK_HUD_COLOR: '0', COLORTERM: 'truecolor' }), 0);
  assert.equal(is({ NO_COLOR: '', COLORTERM: 'truecolor' }, 'truecolor'), 0);
});

test('the status command keeps the released truecolor card when nothing says otherwise, and follows an installed record or a forced depth', (t) => {
  const sb = sandbox(t);
  // Nothing passed on by the host, nothing recorded: the released default.
  assert.match(draw(sb, { env: BASIC }).text, TRUE_COLOUR, 'TERM=xterm-256color alone does not downgrade the card');
  for (const announced of ['truecolor', '24bit']) assert.match(draw(sb, { env: { ...BASIC, COLORTERM: announced } }).text, TRUE_COLOUR, `COLORTERM=${announced}`);
  // An install on a 256-colour terminal recorded it; the host passes on nothing and the card is the 256-colour card.
  record(sb, '256');
  const indexed = draw(sb, { env: BASIC });
  assert.doesNotMatch(indexed.text, TRUE_COLOUR, 'recorded 256: no 24-bit escape');
  assert.match(indexed.text, PALETTE);
  // An install on a truecolor terminal recorded that; the host still passes on nothing.
  record(sb, 'truecolor');
  assert.match(draw(sb, { env: BASIC }).text, TRUE_COLOUR, 'recorded truecolor');
  // A recorded 256 loses to a terminal that now announces truecolor, and the user's variable loses to nothing.
  record(sb, '256');
  assert.match(draw(sb, { env: { ...BASIC, COLORTERM: 'truecolor' } }).text, TRUE_COLOUR);
  assert.match(draw(sb, { env: { ...BASIC, TERM_PROGRAM: 'iTerm.app' } }).text, TRUE_COLOUR);
  assert.match(draw(sb, { env: { ...BASIC, LITGROK_HUD_COLOR: '24' } }).text, TRUE_COLOUR, 'LITGROK_HUD_COLOR=24 forces truecolor');
  record(sb, 'truecolor');
  assert.doesNotMatch(draw(sb, { env: { ...BASIC, COLORTERM: 'truecolor', LITGROK_HUD_COLOR: '256' } }).text, TRUE_COLOUR, 'LITGROK_HUD_COLOR=256 wins over everything');
});

test('256 colours draw the same card as truecolor: frame, sun, one badge, bars, only the colour values differ', (t) => {
  const sb = sandbox(t);
  const full = draw(sb, { env: BASIC });
  record(sb, '256');
  const indexed = draw(sb, { env: BASIC });
  assert.doesNotMatch(indexed.text, TRUE_COLOUR);
  assert.deepEqual(indexed.plain, full.plain, 'the same cells in 256 colours');
  assert.equal(indexed.plain.length, 5);
  assert.match(indexed.plain[0], /^╭.*╮$/u);
  assert.match(indexed.plain.at(-1), /^╰.*╯$/u);
  assert.match(indexed.plain.join('\n'), /[▁▂▃▄▅▆▇]/u, 'the sun is drawn');
  assert.equal(badges(indexed.plain), 1);
  indexed.lines.forEach((line) => assert.ok(line.length <= 1024, `${line.length} characters`));
});

test('every line fits the terminal in every depth, glyph set and width, and a frame closes on its column', (t) => {
  const sb = sandbox(t);
  const depths = { truecolor: { COLORTERM: 'truecolor' }, 256: FORCE_256, 16: { LITGROK_HUD_COLOR: '16' }, none: { LITGROK_HUD_COLOR: '0' } };
  for (const [depth, depthEnv] of Object.entries(depths)) {
    for (const glyphs of ['basic', 'ascii', 'nerd']) {
      for (const columns of [20, 30, 34, 35, 36, 60, 120]) {
        const label = `${depth} ${glyphs} ${columns}`;
        const { plain } = draw(sb, { columns, env: { ...depthEnv, LITGROK_HUD_GLYPHS: glyphs } });
        plain.forEach((line) => assert.ok(cells(line) <= columns, `${label}: "${line}" is ${cells(line)} cells`));
        if (plain[0].startsWith('╭')) {
          const wide = cells(plain[0]);
          plain.forEach((line, row) => {
            const [open, close] = row === 0 ? ['╭', '╮'] : row === plain.length - 1 ? ['╰', '╯'] : ['│', '│'];
            assert.equal(line[0], open, `${label}: "${line}"`);
            assert.equal(line.at(-1), close, `${label}: "${line}"`);
            assert.equal(cells(line), wide, `${label}: the frame's right edge is not on its column in "${line}"`);
          });
        }
      }
    }
  }
});

test('below the card width the status command draws one compact row with one badge, in every depth', (t) => {
  const sb = sandbox(t);
  for (const depthEnv of [{ COLORTERM: 'truecolor' }, FORCE_256, { LITGROK_HUD_COLOR: '16' }, { LITGROK_HUD_COLOR: '0' }]) {
    for (const glyphs of ['basic', 'ascii']) {
      for (const columns of [20, 30, 34]) {
        const label = `${JSON.stringify(depthEnv)} ${glyphs} ${columns}`;
        const { plain } = draw(sb, { columns, env: { ...depthEnv, LITGROK_HUD_GLYPHS: glyphs } });
        assert.equal(plain.length, 1, `${label}: ${plain.length} rows`);
        assert.ok(plain[0].trim().length > 0, `${label}: nothing drawn`);
        assert.ok(badges(plain) <= 1, `${label}: the badge is drawn ${badges(plain)} times`);
        assert.ok(cells(plain[0]) <= columns, `${label}: "${plain[0]}"`);
      }
    }
  }
});

test('the unframed card (16 colours, no colour, ascii glyphs) draws one badge too', (t) => {
  const sb = sandbox(t);
  for (const env of [{ LITGROK_HUD_COLOR: '16' }, { LITGROK_HUD_COLOR: '0' }, { LITGROK_HUD_GLYPHS: 'ascii', COLORTERM: 'truecolor' }]) {
    const { plain } = draw(sb, { env });
    assert.ok(plain.length >= 2, `${JSON.stringify(env)}: the unframed card is several rows`);
    assert.equal(badges(plain), 1, `${JSON.stringify(env)}: the badge is drawn ${badges(plain)} times in ${plain[0]}`);
  }
});

function terminal(interactive = true, stdinTty = interactive) {
  let out = '';
  return {
    stdin: { isTTY: stdinTty },
    stdout: { isTTY: interactive, write(chunk) { out += String(chunk); return true; } },
    stderr: { isTTY: interactive, write(chunk) { out += String(chunk); return true; } },
    text: () => out,
  };
}

async function install(t, env, { args = ['install', '--yes', '--no-ground'], interactive = true, stdinTty = interactive, home = null } = {}) {
  const root = home ?? mkdtempSync(join(tmpdir(), 'litgrok-depth-install-'));
  if (home === null) t.after(() => rmSync(root, { recursive: true, force: true }));
  const io = terminal(interactive, stdinTty);
  // A user install with the status row adds the icon font; offline here, so no test downloads it.
  const fetch = async () => { throw new TypeError('offline in tests'); };
  const code = await installer(args, { cwd: root, env: { HOME: root, LANG: 'en_US.UTF-8', ...env }, fetch, ...io });
  assert.equal(code, 0, io.text());
  return { text: io.text(), root };
}

test('the installer stage cards run in the real terminal, so they follow what it announces directly', async (t) => {
  const truecolor = (await install(t, { TERM: 'xterm-256color', COLORTERM: 'truecolor' })).text;
  assert.match(truecolor, TRUE_COLOUR, 'truecolor is drawn in truecolor');
  for (const own of [{ TERM_PROGRAM: 'iTerm.app' }, { WT_SESSION: '1' }]) {
    assert.match((await install(t, { TERM: 'xterm-256color', ...own })).text, TRUE_COLOUR, `${JSON.stringify(own)} announces truecolor`);
  }
  const indexed = (await install(t, { TERM: 'xterm-256color' })).text;
  assert.doesNotMatch(indexed, TRUE_COLOUR, 'a terminal that announces only 256 colours gets no 38;2 or 48;2 escape from the stage cards');
  assert.match(indexed, PALETTE);
  const sixteen = (await install(t, { TERM: 'xterm' })).text;
  assert.doesNotMatch(sixteen, TRUE_COLOUR);
  assert.doesNotMatch(sixteen, PALETTE, 'a plain xterm gets the 16 basic colours');
  assert.match(sixteen, /\u001b\[3[0-7]m/u);
});

test('no installer source hard-codes a 24-bit escape outside the palette that maps it to the terminal depth', () => {
  const text = readFileSync(join(ROOT, 'bin', 'litgrok.mjs'), 'utf8');
  assert.doesNotMatch(text.replace(/const STAGE_COLORS = \{[^}]*\};/u, ''), /38;2;\d/u);
});

const WITH_STATUS = ['install', '--user', '--yes', '--no-ground', '--status-line'];
const UPGRADE = ['install', '--user', '--yes', '--no-ground'];
const hudFile = (root) => {
  const path = join(root, '.grok', 'litgrok-hud.json');
  return existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null;
};

test('a user install with --status-line records only a positive observation of the real terminal it runs in', async (t) => {
  const recorded = async (env, options = {}) => {
    const { root } = await install(t, env, { args: WITH_STATUS, ...options });
    return { root, saved: hudFile(root) };
  };
  // Truecolor announced: recorded.
  assert.equal((await recorded({ TERM: 'xterm-256color', COLORTERM: 'truecolor' })).saved?.depth, 'truecolor');
  assert.equal((await recorded({ TERM: 'xterm-256color', TERM_PROGRAM: 'iTerm.app' })).saved?.depth, 'truecolor');
  // 256 announced, nothing suggests more, at an interactive terminal that is not SSH, tmux or screen: recorded.
  const only256 = await recorded({ TERM: 'xterm-256color' });
  assert.equal(only256.saved?.depth, '256');
  assert.equal(only256.saved?.schema, 'litgrok.hud/v1');
  // Anything else is silence, not evidence: SSH does not forward COLORTERM, a tmux server may start without it, and a
  // terminal that does not say 256 says nothing. Nothing is recorded and the released default holds.
  for (const quiet of [
    { TERM: 'xterm-256color', SSH_CONNECTION: '10.0.0.1 22 10.0.0.2 22' }, { TERM: 'xterm-256color', SSH_TTY: '/dev/pts/1' }, { TERM: 'xterm-256color', SSH_CLIENT: '10.0.0.1 22 22' },
    { TERM: 'xterm-256color', TMUX: '/tmp/tmux-1/default,1,0' }, { TERM: 'xterm-256color', STY: '1.pts-0.host' }, { TERM: 'screen-256color' }, { TERM: 'tmux-256color' }, { TERM: 'xterm' }, {},
  ]) {
    assert.equal((await recorded(quiet)).saved, null, `${JSON.stringify(quiet)} records nothing`);
  }
  // A shell that is not a terminal on both ends says nothing about the window the user looks at.
  assert.equal((await recorded({ TERM: 'xterm-256color' }, { interactive: false })).saved, null);
  assert.equal((await recorded({ TERM: 'xterm-256color' }, { stdinTty: false })).saved, null);
  // A project install never records.
  const project = await install(t, { TERM: 'xterm-256color' });
  assert.equal(hudFile(project.root), null);
  // The record is the user's to remove with the rest of the HUD settings.
  const again = await install(t, { TERM: 'xterm-256color' }, { args: ['uninstall', '--user', '--yes'], home: only256.root });
  assert.match(again.text, /Removed|removed/u);
  assert.equal(hudFile(only256.root), null);
});

test('a plain upgrade never records and never overwrites; --status-line without an observation keeps what is there', async (t) => {
  // A user whose status row is already on upgrades from a shell that announces only 256 colours: nothing is written.
  const seen = await install(t, { TERM: 'xterm-256color', SSH_CONNECTION: '1 2 3 4' }, { args: WITH_STATUS });
  assert.equal(hudFile(seen.root), null);
  await install(t, { TERM: 'xterm-256color' }, { args: UPGRADE, home: seen.root });
  assert.equal(hudFile(seen.root), null, 'a plain upgrade over an existing status row records nothing');
  // A recorded truecolor survives a plain upgrade from a 256-announcing shell, and so does a recorded 256 survive one from a truecolor shell.
  const truecolor = await install(t, { TERM: 'xterm-256color', COLORTERM: 'truecolor' }, { args: WITH_STATUS });
  await install(t, { TERM: 'xterm-256color' }, { args: UPGRADE, home: truecolor.root });
  assert.equal(hudFile(truecolor.root).depth, 'truecolor', 'not overwritten by a plain upgrade');
  const indexed = await install(t, { TERM: 'xterm-256color' }, { args: WITH_STATUS });
  await install(t, { TERM: 'xterm-256color', COLORTERM: 'truecolor' }, { args: UPGRADE, home: indexed.root });
  assert.equal(hudFile(indexed.root).depth, '256', 'not overwritten by a plain upgrade');
  // --status-line again, with no observation (SSH): the record stays; with a positive observation it is replaced.
  await install(t, { TERM: 'xterm-256color', SSH_CONNECTION: '1 2 3 4' }, { args: WITH_STATUS, home: indexed.root });
  assert.equal(hudFile(indexed.root).depth, '256', 'silence keeps the record');
  await install(t, { TERM: 'xterm-256color', COLORTERM: 'truecolor' }, { args: WITH_STATUS, home: indexed.root });
  assert.equal(hudFile(indexed.root).depth, 'truecolor', 'a positive observation replaces it');
});

test('an install names the HUD depth whenever one was recorded or kept, and says nothing about it otherwise', async (t) => {
  const hud = (result) => stripVTControlCharacters(result.text).split('\n').filter((line) => line.startsWith('HUD:'));
  const recorded = await install(t, { TERM: 'xterm-256color' }, { args: WITH_STATUS });
  assert.deepEqual(hud(recorded).map((line) => line.replace(/ \(.*/u, '')), ['HUD: card in 256 colours']);
  assert.match(hud(recorded)[0], /recorded at install.*LITGROK_HUD_COLOR=24 forces 24-bit/u);
  // Kept: a plain upgrade over an existing record shows it again.
  const kept = await install(t, { TERM: 'xterm-256color' }, { args: UPGRADE, home: recorded.root });
  assert.match(hud(kept)[0] ?? '', /^HUD: card in 256 colours \(recorded at install/u);
  // --status-line with nothing recorded: the default is named too.
  const silent = await install(t, { TERM: 'xterm-256color', SSH_CONNECTION: '1 2 3 4' }, { args: WITH_STATUS });
  assert.match(hud(silent)[0] ?? '', /^HUD: card in truecolor \(default: /u);
  // The same line on Terminal.app, where the recorded 256 keeps the plain rows, with the opt-in named.
  const apple = await install(t, { TERM: 'xterm-256color', TERM_PROGRAM: 'Apple_Terminal' }, { args: UPGRADE, home: recorded.root });
  assert.match(hud(apple)[0] ?? '', /^HUD: unframed rows in 256 colours \(Apple Terminal names no background; set COLORFGBG or LITGROK_HUD_COLOR=256\)/u);
  // A user install with no status row and no record has nothing to say.
  const bare = await install(t, { TERM: 'xterm-256color' }, { args: UPGRADE });
  assert.deepEqual(hud(bare), []);
});

test('on Terminal.app, whose default profile is light and 256-only, a recorded 256 keeps the plain rows unless the user opts in', (t) => {
  const sb = sandbox(t);
  record(sb, '256');
  const apple = { ...BASIC, TERM_PROGRAM: 'Apple_Terminal' };
  const plain = draw(sb, { env: apple });
  assert.ok(!plain.plain[0].startsWith('╭'), 'no frame without a background hint or an opt-in');
  assert.doesNotMatch(plain.text, TRUE_COLOUR);
  assert.match(draw(sb, { env: { ...apple, LITGROK_HUD_COLOR: '256' } }).plain[0], /^╭/u, 'the user forcing a depth opts in');
  assert.match(draw(sb, { env: { ...apple, COLORFGBG: '15;0' } }).plain[0], /^╭/u, 'a background known to be dark gets the card');
  assert.ok(!draw(sb, { env: { ...apple, LITGROK_HUD_COLOR: 'bogus' } }).plain[0].startsWith('╭'), 'a value the product does not know is no opt-in');
  // Everywhere else the released rule holds: an unknown background is treated as dark.
  assert.match(draw(sb, { env: BASIC }).plain[0], /^╭/u);
  // Terminal.app without a record keeps the released truecolor card, as it always had.
  record(sb, null);
  assert.match(draw(sb, { env: apple }).plain[0], /^╭/u);
});

test('below the card width the row keeps the active skill name, clipped with an ellipsis when it must be', (t) => {
  const sb = sandbox(t);
  for (const columns of [34, 30]) {
    const { plain } = draw(sb, { columns, env: { ...BASIC, COLORTERM: 'truecolor' } });
    assert.equal(plain.length, 1);
    assert.match(plain[0], /· l\S*/u, `${columns} columns: the skill name (litwork) is still there, whole or clipped: "${plain[0]}"`);
    assert.equal(badges(plain), 1);
    assert.ok(cells(plain[0]) <= columns, plain[0]);
  }
  assert.match(draw(sb, { columns: 110, env: { ...BASIC, COLORTERM: 'truecolor', LITGROK_HUD_LINES: '1' } }).plain[0], /IGNITED · litwork/u, 'the wide one-line row keeps its documented ignition mark');
});

// D-HUD2: the row and card exist only when the user's own config runs the status command, and the output says so.
async function doctor(t, { config = null, env = {}, hud = null, interactive = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-depth-doctor-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  mkdirSync(join(root, '.grok'), { recursive: true });
  if (config !== null) writeFileSync(join(root, '.grok', 'config.toml'), config);
  if (hud !== null) writeFileSync(join(root, '.grok', 'litgrok-hud.json'), `${JSON.stringify({ schema: 'litgrok.hud/v1', glyphs: 'auto', depth: hud })}\n`);
  const io = terminal(interactive);
  const code = await installer(['doctor'], { cwd: root, env: { HOME: root, LITGROK_NO_UPDATE_CHECK: '1', ...env }, ...io });
  assert.equal(code, 0);
  return io.text();
}

test('doctor says why the LIT status row and card are or are not drawn', async (t) => {
  const off = await doctor(t);
  assert.match(off, /^STATUS_LINE: off \(.*\[ui\.status_line\].*lit-status-line\.mjs.*install --user --status-line.*\)$/mu);
  const on = await doctor(t, { config: '[ui.status_line]\ncommand = "node ~/.grok/hooks/lit-status-line.mjs"\n' });
  assert.match(on, /^STATUS_LINE: on \(/mu);
  const other = await doctor(t, { config: '[ui.status_line]\ncommand = "echo mine"\n' });
  assert.match(other, /^STATUS_LINE: other \(.*left as it is.*\)$/mu);
});

test('doctor says which depth and size the card is drawn in, and why', async (t) => {
  const tail = 'under 35 columns one row';
  assert.match(await doctor(t, { env: { TERM: 'xterm-256color', COLORTERM: 'truecolor' } }), new RegExp(`^HUD: card in truecolor \\(COLORTERM=truecolor\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { TERM: 'xterm-256color', TERM_PROGRAM: 'iTerm.app' } }), new RegExp(`^HUD: card in truecolor \\(this terminal announces truecolor\\); ${tail}$`, 'mu'));
  // Nothing says otherwise, as under a host that passes on little: the released default.
  assert.match(await doctor(t, { env: { TERM: 'xterm-256color' } }), new RegExp(`^HUD: card in truecolor \\(default: nothing here says otherwise and no depth was recorded at install; LITGROK_HUD_COLOR=256 forces 256 colours\\); ${tail}$`, 'mu'));
  // The same in a real terminal that announces only 256 colours: the line names the fix.
  assert.match(await doctor(t, { env: { TERM: 'xterm-256color' }, interactive: true }), /^HUD: card in truecolor \(default: .*; this shell announces only 256 colours, so rerun install --user --status-line to record it\); under 35 columns one row$/mu);
  assert.match(await doctor(t, { env: { TERM: 'xterm-256color' }, hud: '256' }), new RegExp(`^HUD: card in 256 colours \\(recorded at install, when the terminal announced only 256 colours; LITGROK_HUD_COLOR=24 forces 24-bit\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { TERM: 'xterm-256color' }, hud: 'truecolor' }), new RegExp(`^HUD: card in truecolor \\(recorded at install in a truecolor terminal\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { NO_COLOR: '1' } }), new RegExp(`^HUD: unframed rows, no colour \\(NO_COLOR is set\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { LITGROK_HUD_COLOR: '16' } }), new RegExp(`^HUD: unframed rows in 16 colours \\(LITGROK_HUD_COLOR=16\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { LITGROK_HUD_COLOR: '256' }, hud: 'truecolor' }), new RegExp(`^HUD: card in 256 colours \\(LITGROK_HUD_COLOR=256\\); ${tail}$`, 'mu'));
  // Terminal.app with a recorded 256 and no background hint draws the plain rows, and the line names the opt-in.
  const apple = { TERM: 'xterm-256color', TERM_PROGRAM: 'Apple_Terminal' };
  assert.match(await doctor(t, { env: apple, hud: '256' }), new RegExp(`^HUD: unframed rows in 256 colours \\(Apple Terminal names no background; set COLORFGBG or LITGROK_HUD_COLOR=256\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { ...apple, LITGROK_HUD_COLOR: '256' }, hud: '256' }), new RegExp(`^HUD: card in 256 colours \\(LITGROK_HUD_COLOR=256\\); ${tail}$`, 'mu'));
  assert.match(await doctor(t, { env: { ...apple, COLORFGBG: '15;0' }, hud: '256' }), /^HUD: card in 256 colours /mu);
  assert.match(await doctor(t, { env: apple }), /^HUD: card in truecolor /mu);
  // A value the product does not know is no opt-in, so the plain rows stay.
  assert.match(await doctor(t, { env: { ...apple, LITGROK_HUD_COLOR: 'bogus' }, hud: '256' }), /^HUD: unframed rows in 256 colours \(Apple Terminal /mu);
  // Where an install records nothing (SSH, tmux, screen) the line does not tell the user to rerun it.
  for (const quiet of [{ SSH_CONNECTION: '1 2 3 4' }, { TMUX: '/tmp/tmux-1/default,1,0' }, { STY: '1.pts-0.host' }, { TERM: 'screen-256color' }]) {
    const line = (await doctor(t, { env: { TERM: 'xterm-256color', ...quiet }, interactive: true })).split('\n').find((row) => row.startsWith('HUD:'));
    assert.doesNotMatch(line, /rerun install/u, JSON.stringify(quiet));
  }
});

test('the installer closes with the same status-line line', async (t) => {
  const text = stripVTControlCharacters((await install(t, { TERM: 'xterm-256color' })).text);
  assert.match(text, /STATUS_LINE: off \(/u);
});
