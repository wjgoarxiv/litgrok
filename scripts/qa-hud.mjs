// The HUD half of the real-host QA driver. Every LitGrok surface is drawn with no host and no model turn: the product's
// own status command, banner and installer preview run inside a private tmux server, fed a fixed sample, so each capture
// is the ANSI a user would see. The status record the card reads comes from the package's own hooks, run on synthetic
// events in a throwaway workspace. Nothing here reads or writes a real home folder: HOME, TMPDIR and the HUD state root
// all point into one throwaway folder, and the child environment is built from a short list, never copied.
import { spawnSync } from 'node:child_process';
import { chmodSync, mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { renderPngs } from './qa-hud-png.mjs';
import { redact, writeJsonRedacted, writeRedacted } from './qa-redact.mjs';

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const STATUS_HOOK = join(HOOKS, 'lit-status-line.mjs');
const CLI = join(PRODUCT_ROOT, 'bin', 'litgrok.mjs');
const COLUMNS = 120;
const ROWS = 40;
const SESSION = 'qa-hud-session';
const SAMPLE_PLAN = [
  '# QA HUD plan', '', '## TL;DR (For humans)', '', 'Three small steps, one done.', '', '## Todos', '',
  '- [x] 1. Write the failing check.', '- [ ] 2. Fix the misspelling in notes.txt.', '- [ ] 3. Run the check again.', '',
  '## Done when', '', '- check: `node check.mjs`', '',
].join('\n');

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const stripAnsi = (text) => text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007/gu, '');
const oneLine = (text) => String(text).replace(/\s+/gu, ' ').trim().slice(0, 400);

// What a mode means for each kind of surface. `status` is the environment Grok would hand its status command (the product's
// own switches); `cli` is what the installer-side marks follow (the terminal's colours and locale).
const MODES = {
  truecolor: { depth: 'truecolor', colorterm: 'truecolor', status: { LITGROK_HUD_GLYPHS: 'nerd' }, cli: {} },
  // A host that passes on no COLORTERM, after an install in a 256-colour terminal: the status command reads the depth the
  // install recorded (`record`), as `litgrok install --user --status-line` leaves it. The installer's own cards see the terminal directly.
  '256color': { depth: '256', colorterm: null, status: {}, cli: {}, record: '256' },
  'no-icon-font': { depth: 'basic', colorterm: 'truecolor', status: { LITGROK_HUD_GLYPHS: 'basic' }, cli: { LANG: 'C', LC_ALL: 'C' } },
  'narrow-30cols': { depth: 'truecolor', colorterm: 'truecolor', status: { LITGROK_HUD_GLYPHS: 'nerd' }, cli: {}, columns: 30 },
};
const THREE = ['truecolor', '256color', 'no-icon-font'];

export const HUD_SURFACES = [
  {
    surface: 'status-row', kind: 'status', env: { LITGROK_HUD_LINES: '1' }, modes: THREE, single: true, allowSecond: /LIT[\s-]+IGNITED/u,
    draws: 'node .grok/hooks/lit-status-line.mjs with a fixed sample of Grok\'s status input on stdin, LITGROK_HUD_LINES=1 (the single row)',
    expect: [['LIT mark', /LIT/u], ['model name', /Grok 4\.5/u], ['context gauge', /ctx/u], ['context percent', /42%/u], ['cost', /\$0\.42/u], ['branch', /\bmain\b/u]],
  },
  {
    surface: 'card', kind: 'status', env: {}, modes: [...THREE, 'narrow-30cols'], single: true,
    draws: 'the same status command with a workflow record made by the package\'s own hooks (stage work, a plan with 1 of 3 rows ticked, a tool in flight); framed in truecolor, the unframed rows in 256 colours; once at 30 columns, below the 35-cell limit of the frame',
    expect: [['LIT mark', /LIT/u], ['stage map', /work/u], ['plan task', /1\/3|task/u], ['context percent', /42%/u], ['model name', /Grok 4\.5/u]],
    narrowExpect: [['LIT mark', /LIT/u]],
  },
  {
    surface: 'banner', kind: 'cli', args: ['--help'], modes: THREE,
    draws: 'node bin/litgrok.mjs --help on the terminal (the synthwave LIT mark, version and usage); the no-icon-font mode is a non-UTF-8 locale, the installer\'s own plain fallback',
    expect: [['LIT mark', /LIT/u], ['usage', /install/iu]],
  },
  {
    surface: 'install-frame', kind: 'cli', args: ['install', '--yes', '--no-ground'], modes: THREE, head: ROWS,
    draws: 'node bin/litgrok.mjs install --yes --no-ground in a throwaway project and HOME (the product\'s own project install: it writes only into that throwaway project; --dry-run would draw the frame with no colour at all); the no-icon-font mode is a non-UTF-8 locale',
    expect: [['LIT mark', /LIT/u], ['model route card', /MODEL ROUTE/u], ['host-owned line', /Model selection: host-owned/u]],
  },
  {
    surface: 'install-cards', kind: 'cli', args: ['install'], modes: THREE, head: ROWS,
    draws: 'node bin/litgrok.mjs install on a terminal with no --yes (the card flow) in a throwaway project and HOME; the script types nothing, and in project scope the flow finishes by itself. PASS needs the folded step card and the closing card, which the plain frame never prints',
    expect: [['LIT mark', /LIT/u], ['folded step card', /Install steps\s+4 of 4 checked/u], ['closing card', /LitGrok [\d.]+ is installed/u]],
    forbid: [['the plain frame (MODEL ROUTE) instead of the card flow', /MODEL ROUTE/u]],
  },
];

export function hudDryPlan() {
  return {
    hostTurns: 0,
    home: 'a throwaway home, TMPDIR and HUD state root; the child environment is built from a short list, never copied from the parent',
    renderer: 'no host program is started: each surface is drawn by the product\'s own command inside a private tmux server at 120x40 (the card once more at 30 columns)',
    png: 'one PNG per capture and sheet.png from headless Chrome (mock keychain, basic password store)',
    surfaces: HUD_SURFACES.map((entry) => ({ surface: entry.surface, modes: entry.modes, needsHost: false, draws: entry.draws })),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// The judge

// Private-use code points: the Nerd Font icons and the round pill caps.
const PRIVATE_USE = /[-]|[\u{f0000}-\u{10ffff}]/u;

/** PASS needs: something drawn, every expected field in the text, and the colour depth the mode names. */
export function judgeCapture({ surface, mode, ansi, plain }) {
  const entry = HUD_SURFACES.find((candidate) => candidate.surface === surface);
  const spec = MODES[mode];
  if (!entry || !spec) return { verdict: 'FAIL', reason: `unknown surface or mode ${surface}/${mode}` };
  if (!plain.trim()) return { verdict: 'FAIL', reason: 'the surface drew nothing (the capture is empty)' };
  // The status row and the card carry the LIT badge once; a second one on the same capture is a drawing defect. The
  // one documented exception: a status row with an active discipline adds the ignition chip ("LIT IGNITED").
  const badges = (plain.match(/\bLIT\b/gu) ?? []).length;
  const ignition = badges === 2 && entry.allowSecond?.test(plain);
  if (entry.single && badges > 1 && !ignition) return { verdict: 'FAIL', reason: `the LIT badge is drawn ${badges} times in one capture (twice on one line is a doubled badge)` };
  // Below the card's 35 cells the status command draws its one compact row, never a clipped multi-row card.
  const rows = plain.split('\n').filter((line) => line.trim()).length;
  if (mode === 'narrow-30cols' && entry.surface === 'card' && rows > 1) return { verdict: 'FAIL', reason: `below the card width the status command must draw one row, the capture has ${rows}` };
  const forbidden = (entry.forbid ?? []).filter(([, pattern]) => pattern.test(plain)).map(([label]) => label);
  if (forbidden.length > 0) return { verdict: 'FAIL', reason: `not the card flow: the capture shows ${forbidden.join(', ')}` };
  const wanted = mode === 'narrow-30cols' && entry.narrowExpect ? entry.narrowExpect : entry.expect;
  const missing = wanted.filter(([, pattern]) => !pattern.test(plain)).map(([label]) => label);
  if (missing.length > 0) return { verdict: 'FAIL', reason: `expected fields missing from the text: ${missing.join(', ')}` };
  const trueColour = /\u001b\[[0-9;]*[34]8;2;/u.test(ansi);
  const palette = /\u001b\[[0-9;]*[34]8;5;/u.test(ansi);
  if (spec.depth === 'truecolor' && !trueColour) return { verdict: 'FAIL', reason: 'truecolor mode but no 38;2 sequence in the capture' };
  if (spec.depth === '256' && (!palette || trueColour)) return { verdict: 'FAIL', reason: `256-colour mode but the capture has ${trueColour ? 'a 38;2 truecolor sequence' : 'no 38;5 sequence'}` };
  if (spec.depth === 'basic' && PRIVATE_USE.test(plain)) return { verdict: 'FAIL', reason: 'no-icon-font mode but the text holds a private-use glyph' };
  return { verdict: 'PASS', reason: `${wanted.length} expected field${wanted.length === 1 ? '' : 's'} present, ${spec.depth} colour depth as the mode names` };
}

// ---------------------------------------------------------------------------------------------------------------
// Drawing

function git(workspace, ...args) {
  return spawnSync('git', ['-c', 'user.name=litgrok-qa', '-c', 'user.email=qa@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: workspace, encoding: 'utf8' });
}

export function throwaway(state) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-qa-hud-')));
  state.tempDirs.push(base);
  const paths = { base, home: join(base, 'home'), tmp: join(base, 'tmp'), hud: join(base, 'hud'), ws: join(base, 'project') };
  for (const path of [paths.home, paths.tmp, paths.hud, paths.ws, join(paths.ws, 'plans')]) mkdirSync(path, { recursive: true });
  // The product refuses a HUD state root that group or others can reach (HUD_STATE_ROOT_UNSAFE), as it should.
  chmodSync(paths.hud, 0o700);
  git(paths.ws, 'init', '-q', '-b', 'main');
  writeFileSync(join(paths.ws, 'notes.txt'), 'helo world\n');
  writeFileSync(join(paths.ws, 'plans', 'p.md'), SAMPLE_PLAN);
  git(paths.ws, 'add', '-A');
  git(paths.ws, 'commit', '-q', '-m', 'seed');
  return paths;
}

const baseEnv = (paths, mode, columns) => ({
  PATH: process.env.PATH ?? '/usr/bin:/bin', HOME: paths.home, TMPDIR: paths.tmp, LANG: 'en_US.UTF-8', LC_ALL: 'en_US.UTF-8', TERM: 'xterm-256color',
  ...(mode.colorterm ? { COLORTERM: mode.colorterm } : {}), COLUMNS: String(columns), LITGROK_NO_UPDATE_CHECK: '1', LITGROK_HUD_STATE_ROOT: paths.hud, LITGROK_HUD_MOTION: 'off',
});

/** Runs the package's own hooks on synthetic events, so the card reads a record the product wrote itself. */
export function feedHooks(paths) {
  const events = [
    ['user-prompt-submit.mjs', 'UserPromptSubmit', { prompt: 'lit fix the failing check in notes.txt', promptId: 'p1' }],
    ['pre-tool-use.mjs', 'PreToolUse', { toolName: 'run_terminal_command', toolInput: { command: 'node check.mjs' }, promptId: 'p1' }],
  ];
  const notes = [];
  for (const [file, name, extra] of events) {
    const env = { ...baseEnv(paths, MODES.truecolor, COLUMNS), GROK_HOOK_EVENT: name, GROK_HOOK_NAME: 'litgrok-qa', GROK_SESSION_ID: SESSION, GROK_WORKSPACE_ROOT: paths.ws };
    const result = spawnSync(process.execPath, [join(HOOKS, file)], { cwd: paths.ws, env, encoding: 'utf8', input: JSON.stringify({ hookEventName: name, sessionId: SESSION, workspaceRoot: paths.ws, cwd: paths.ws, ...extra }), timeout: 20_000 });
    if (result.status !== 0) notes.push(`${file} exited ${result.status}: ${oneLine(result.stderr ?? '')}`);
  }
  return notes;
}

const statusSample = (paths) => JSON.stringify({
  session_id: SESSION, prompt_id: 'p1', cwd: paths.ws, model: { display_name: 'Grok 4.5' }, effort: { level: 'high' },
  context_window: { used_percentage: 42, context_window_size: 2000000, auto_compact_threshold_percent: 85 }, cost: { total_cost_usd: 0.42 },
  workspace: { branch: 'main', repo_root: paths.ws, current_dir: paths.ws },
});

const LAUNCHER = [
  "import { spawnSync } from 'node:child_process';",
  "import { openSync, readFileSync } from 'node:fs';",
  "const cfg = JSON.parse(readFileSync(process.argv[2], 'utf8'));",
  "spawnSync(process.execPath, cfg.argv, { cwd: cfg.cwd, env: cfg.env, stdio: [cfg.stdin ? openSync(cfg.stdin, 'r') : 'inherit', 'inherit', 'inherit'] });",
  'setTimeout(() => {}, 120000);',
].join('\n');

function tmux(state, args) {
  state.tmuxSocket ??= `litgrok-qa-${process.pid}`;
  return spawnSync('tmux', ['-L', state.tmuxSocket, '-f', '/dev/null', ...args], { encoding: 'utf8' });
}

async function draw(state, paths, entry, modeName, index) {
  const mode = MODES[modeName];
  const columns = mode.columns ?? COLUMNS;
  const stem = `${entry.surface}-${modeName}`;
  const env = { ...baseEnv(paths, mode, columns), ...(entry.kind === 'status' ? { ...mode.status, ...entry.env } : mode.cli) };
  const argv = entry.kind === 'status' ? [STATUS_HOOK] : [CLI, ...entry.args];
  const stdinFile = entry.kind === 'status' ? join(paths.base, 'status-input.json') : null;
  if (entry.kind === 'status') {
    const settings = join(paths.home, '.grok', 'litgrok-hud.json');
    if (mode.record) {
      mkdirSync(dirname(settings), { recursive: true });
      writeFileSync(settings, `${JSON.stringify({ schema: 'litgrok.hud/v1', glyphs: 'auto', depth: mode.record })}\n`);
    } else rmSync(settings, { force: true });
  }
  if (stdinFile) writeFileSync(stdinFile, statusSample(paths));
  // An installer run gets a project of its own, so a second run never sees the files of the first.
  let cwd = paths.ws;
  if (entry.kind === 'cli') {
    cwd = join(paths.base, `project-${index}`);
    mkdirSync(cwd, { recursive: true });
    git(cwd, 'init', '-q', '-b', 'main');
  }
  const config = join(paths.base, `${stem}.json`);
  writeFileSync(config, JSON.stringify({ argv, cwd, env, stdin: stdinFile }));
  const name = `litgrok-qa-${process.pid}-hud-${index}`;
  const lead = ['env', 'TERM=xterm-256color', ...(mode.colorterm ? [`COLORTERM=${mode.colorterm}`] : [])];
  const unset = mode.colorterm ? [] : ['-u', 'COLORTERM'];
  const started = tmux(state, ['new-session', '-d', '-s', name, '-x', String(columns), '-y', String(ROWS), '-c', cwd, 'env', ...unset, ...lead.slice(1), process.execPath, join(paths.base, 'launch.mjs'), config]);
  if (started.error || started.status !== 0) return { ansi: '', plain: '', error: oneLine(started.error?.message ?? started.stderr ?? 'tmux failed to start') };
  state.sessions.add(name);
  const until = Date.now() + 20_000;
  let last = null;
  let steady = 0;
  while (Date.now() < until) {
    const text = tmux(state, ['capture-pane', '-t', name, '-p']).stdout ?? '';
    steady = text.trim() && text === last ? steady + 1 : 0;
    if (steady >= 2) break;
    last = text;
    await sleep(600);
  }
  // A long preview scrolls its first screen away: read the whole history and keep the head, where the frame is drawn.
  const history = entry.head ? ['-S', '-'] : [];
  const head = (text) => (entry.head ? text.split('\n').slice(0, entry.head).join('\n') : text);
  const ansi = head(tmux(state, ['capture-pane', '-t', name, '-e', '-p', ...history]).stdout ?? '');
  const plain = head(tmux(state, ['capture-pane', '-t', name, '-p', ...history]).stdout ?? '');
  tmux(state, ['kill-session', '-t', name]);
  state.sessions.delete(name);
  return { ansi, plain, columns };
}

export async function runHud(state, options) {
  const tmuxProbe = spawnSync('tmux', ['-V'], { encoding: 'utf8' });
  const captures = [];
  const paths = throwaway(state);
  writeFileSync(join(paths.base, 'launch.mjs'), `${LAUNCHER}\n`);
  const feedNotes = feedHooks(paths);
  let index = 0;
  for (const entry of HUD_SURFACES) {
    for (const modeName of entry.modes) {
      const stem = `${entry.surface}-${modeName}`;
      const record = { surface: entry.surface, mode: modeName, stem, columns: MODES[modeName].columns ?? COLUMNS };
      if (tmuxProbe.error || tmuxProbe.status !== 0) {
        Object.assign(record, { verdict: 'BLOCKED', reason: 'tmux is not installed: the maintainer installs tmux, then reruns', ansi: '', plain: '' });
      } else {
        const drawn = await draw(state, paths, entry, modeName, index);
        index += 1;
        if (drawn.error) Object.assign(record, { verdict: 'BLOCKED', reason: `could not start tmux: ${drawn.error}`, ansi: '', plain: '' });
        else {
          // A card drawn from a record the product's own hooks failed to write is not the sample this run promised.
          const judged = entry.kind === 'status' && feedNotes.length
            ? { verdict: 'BLOCKED', reason: `the sample hooks failed, so the capture is not drawn from the full record: ${feedNotes.join('; ')}` }
            : judgeCapture({ surface: entry.surface, mode: modeName, ansi: drawn.ansi, plain: stripAnsi(drawn.plain) });
          Object.assign(record, { ...judged, ansi: drawn.ansi, plain: drawn.plain });
        }
      }
      // What is saved, drawn into a PNG and listed is the redacted text; the verdict above judged the raw capture.
      record.ansi = redact(record.ansi);
      record.plain = redact(record.plain);
      writeRedacted(join(options.out, `${stem}.ansi`), record.ansi);
      writeRedacted(join(options.out, `${stem}.txt`), record.plain);
      captures.push(record);
      process.stdout.write(`VERDICT ${entry.surface}/${modeName} ${record.verdict} ${record.reason}\n`);
    }
  }
  const work = join(options.out, '.png-work');
  state.tempDirs.push(work);
  let pngNote = null;
  try {
    const jobs = captures.filter((record) => record.ansi.trim()).map((record) => ({ text: record.ansi, cols: record.columns, title: `${record.surface} / ${record.mode}  ${record.verdict}`, out: join(options.out, `${record.stem}.png`) }));
    await renderPngs(jobs, { work, sheet: join(options.out, 'sheet.png'), onChrome: (pid) => state.children.add(pid), onClosed: (pid) => state.children.delete(pid) });
  } catch (error) {
    pngNote = oneLine(error?.message ?? error);
    process.stdout.write(`PNG not made: ${pngNote}\n`);
  } finally {
    rmSync(work, { recursive: true, force: true });
  }
  const summary = captures.map((record) => ({
    surface: record.surface, mode: record.mode, verdict: record.verdict,
    reason: pngNote && record.ansi.trim() ? `${record.reason} (no PNG: ${pngNote})` : record.reason,
    png: pngNote || !record.ansi.trim() ? null : join(options.out, `${record.stem}.png`),
  }));
  writeJsonRedacted(join(options.out, 'captures.json'), summary);
  return summary;
}
