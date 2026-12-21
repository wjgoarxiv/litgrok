import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { brandStop, toneInk, width } from '../.grok/hooks/lit-layout.mjs';
import { writeHudRecords } from '../.grok/hooks/litgrok-hud-state.mjs';
import { updateWorkflowState } from '../.grok/hooks/workflow-stage.mjs';

// The LitFamily status-line style: the bold [🔥LIT v…] mark, a Tokyo Night pill in truecolor; one
// LitGrok accent (flame orange, 255 99 55) for all ordinary text and separators; `|` after the mark and `│`
// between segments; bracketed gauges in the order model [effort] │ ctx [..] n%/size; yellow at 70% and red
// at 90%; the pink 🔥 LIT chip, an accent chip for the current stage and dim stages around it.

const HOOKS = join(dirname(dirname(fileURLToPath(import.meta.url))), '.grok', 'hooks');
const SESSION = 'style-session';
const ACCENT = '38;2;255;99;55';
const ENV_KEYS = ['CI', 'NO_COLOR', 'COLUMNS', 'LITGROK_HUD_COLOR', 'LITGROK_HUD_LINES', 'LITGROK_HUD_GLYPHS', 'LITGROK_HUD_MOTION', 'COLORFGBG', 'TERM_PROGRAM', 'WT_SESSION', 'KITTY_WINDOW_ID', 'LITGROK_AUTO_HANDOFF', 'LITGROK_AUTO_HANDOFF_PERCENT'];
// A terminal that names a light background shows the same words with no sunset beside them, so a whole row can be
// compared; test/sunset.test.mjs proves the sunset moves none of them.
const LIGHT = { COLORFGBG: '0;15' };

// An installed copy (hooks beside a manifest) so the mark carries a version.
function sandbox(t, { discipline = 'litwork', stage = null } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-hud-style-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sb = { root, home: join(root, 'home'), workspace: join(root, 'workspace'), stateRoot: join(root, 'state'), grok: join(root, 'installed', '.grok') };
  for (const dir of [sb.home, sb.workspace, join(sb.grok, 'hooks')]) mkdirSync(dir, { recursive: true });
  for (const name of readdirSync(HOOKS)) if (name.endsWith('.mjs')) writeFileSync(join(sb.grok, 'hooks', name), readFileSync(join(HOOKS, name)));
  writeFileSync(join(sb.grok, '.litgrok-install-manifest.json'), '{"version":"1.1.11"}\n');
  // The one-time LitFamily extensions row belongs to an earlier session here; test/litfamily-extensions covers it.
  writeFileSync(join(sb.grok, '.litgrok-extensions-notice.json'), `${JSON.stringify({ notice: 'litfamily-extensions-v1', session: '0'.repeat(32) })}\n`);
  if (discipline) writeHudRecords({ env: { ...process.env, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot }, sessionId: SESSION, cwd: sb.workspace, workspaceRoot: sb.workspace, discipline });
  if (stage) {
    const ledger = join(sb.workspace, '.grok', 'litgrok', 'session-ledger', `${createHash('sha256').update(SESSION).digest('hex').slice(0, 32)}.jsonl`);
    mkdirSync(dirname(ledger), { recursive: true });
    for (const patch of stage) updateWorkflowState(ledger, SESSION, patch);
  }
  return sb;
}

function run(sb, { env = {}, percent = 42, extra = {} } = {}) {
  const input = { cwd: sb.workspace, session_id: SESSION, workspace: { current_dir: sb.workspace, branch: 'main' }, model: { display_name: 'Grok 4.5' }, effort: { level: 'high' }, context_window: { used_percentage: percent, context_window_size: 2000000 }, cost: { total_cost_usd: 1.87 }, ...extra };
  const base = { ...process.env, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot, TERM: 'xterm-256color', SSH_CONNECTION: 'test' };
  for (const key of ENV_KEYS) delete base[key];
  const result = spawnSync(process.execPath, [join(sb.grok, 'hooks', 'lit-status-line.mjs')], { cwd: sb.workspace, encoding: 'utf8', env: { ...base, COLUMNS: '140', ...env }, input: `${JSON.stringify(input)}\n` });
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.slice(0, -1).split('\n');
  return { lines, plain: lines.map((line) => stripVTControlCharacters(line)) };
}

// Every coloured run of a line as [sgr, text].
const runs = (line) => [...line.matchAll(/((?:\u001b\[[0-9;]*m)+)([^\u001b]+)/gu)].map((match) => [match[1], match[2]]);

// The truecolor mark as a pill: bold letters on a per-cell background along the Tokyo Night brand stops (#7dcfff,
// #7aa2f7, #bb9af7, #f7768e), each letter in its own cell's tone-on-tone ink, a space in place of each bracket.
function pill(text) {
  const cells = [...text.replace(/^\[/u, ' ').replace(/\]$/u, ' ')];
  const background = (index) => brandStop(cells.length > 1 ? index / (cells.length - 1) : 0);
  const ink = (cell, index) => (/^[\p{L}\p{N}.]$/u.test(cell) ? `38;2;${toneInk(background(index), cell === '.' ? 0.48 : 0.4).join(';')};` : '');
  return `\u001b[0m\u001b[1m${cells.map((cell, index) => `\u001b[${ink(cell, index)}48;2;${background(index).join(';')}m${cell}`).join('')}\u001b[0m`;
}

// WCAG 2 contrast, computed here on its own so the pill's ink is checked against the standard, not against itself.
const luminance = (rgb) => {
  const [r, g, b] = rgb.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
};

test('the mark is the bold [🔥LIT v…] pill on the Tokyo Night stops in truecolor, and simpler marks in fewer colours', (t) => {
  const sb = sandbox(t, { discipline: null });
  const { lines } = run(sb, { env: LIGHT });
  assert.ok(lines[0].startsWith(pill('[🔥LIT v1.1.11]')), lines[0]);
  assert.ok(lines.every((line) => line.length <= 1024), 'the pill keeps every line within the 1024-character cut');
  for (const depth of ['256', '16', '0']) assert.doesNotMatch(run(sb, { env: { LITGROK_HUD_COLOR: depth } }).lines[0], /48;2;125;207;255/u, `no pill at depth ${depth}`);
  assert.doesNotMatch(run(sb, { env: { LITGROK_HUD_GLYPHS: 'ascii' } }).plain[0], /🔥/u, 'the ascii glyph set keeps its fire-free mark');
  assert.ok(run(sb, { env: { LITGROK_HUD_GLYPHS: 'ascii' } }).lines[0].startsWith(pill('[LIT v1.1.11]')), 'the ascii glyph set still gets the pill in truecolor');
  assert.equal(run(sb, { env: LIGHT }).plain[0], ' 🔥LIT v1.1.11  | Grok 4.5 [high] │ ctx [█▎░] 42%/2m │ $1.87 │ git main');
  // 256 colours draw the same framed row as truecolor with the nearest 256-colour cells, never a plainer stand-in.
  const indexed = run(sb, { env: { LITGROK_HUD_COLOR: '256', LITGROK_HUD_GLYPHS: 'basic' } });
  const full = run(sb, { env: { LITGROK_HUD_COLOR: '24', LITGROK_HUD_GLYPHS: 'basic' } });
  assert.deepEqual(indexed.plain, full.plain, 'the same cells in 256 colours');
  assert.doesNotMatch(indexed.lines.join('\n'), /[34]8;2;/u, 'no 24-bit escape at depth 256');
  assert.match(indexed.lines[0], /48;5;/u, 'the mark is still a filled pill');
  assert.ok(run(sb, { env: { LITGROK_HUD_COLOR: '16' } }).lines[0].startsWith('\u001b[0m\u001b[1m\u001b[36m[🔥LIT v1.1.11]\u001b[0m'));
});

// The version the sandbox's install manifest names.
const installed = (sb) => JSON.parse(readFileSync(join(sb.grok, '.litgrok-install-manifest.json'), 'utf8')).version;

// Each visible cell of a line with the 24-bit foreground and background it is drawn in.
function paintedCells(line) {
  let fg = null;
  let bg = null;
  const out = [];
  for (const match of line.matchAll(/\u001b\[([0-9;]*)m|([^\u001b])/gu)) {
    if (match[2] !== undefined) {
      out.push({ ch: match[2], fg, bg });
      continue;
    }
    const codes = match[1] === '' ? [0] : match[1].split(';').map(Number);
    for (let at = 0; at < codes.length; at += 1) {
      if (codes[at] === 0) [fg, bg] = [null, null];
      else if ((codes[at] === 38 || codes[at] === 48) && codes[at + 1] === 2) {
        if (codes[at] === 38) fg = codes.slice(at + 2, at + 5);
        else bg = codes.slice(at + 2, at + 5);
        at += 4;
      } else if ((codes[at] === 38 || codes[at] === 48) && codes[at + 1] === 5) at += 2;
    }
  }
  return out;
}

test('every letter of the brand pill reads at 4.5:1 or better, on the status line and on the card, square or round', (t) => {
  const sb = sandbox(t, { discipline: null });
  for (const glyphs of ['basic', 'nerd']) {
    const cells = paintedCells(run(sb, { env: { ...LIGHT, LITGROK_HUD_GLYPHS: glyphs, LITGROK_HUD_COLOR: '24' } }).lines[0]);
    const filled = cells.filter((cell) => cell.bg);
    const letters = filled.filter((cell) => /[A-Za-z0-9.]/u.test(cell.ch));
    assert.equal(letters.map((cell) => cell.ch).join(''), `LITv${installed(sb)}`, glyphs);
    for (const cell of letters) assert.ok(contrast(cell.fg, cell.bg) >= 4.5, `${glyphs} ${cell.ch}: ${contrast(cell.fg, cell.bg).toFixed(2)}:1`);
    if (glyphs === 'basic') {
      assert.deepEqual(filled[0].bg, [125, 207, 255], 'starts at #7dcfff');
      assert.deepEqual(filled.at(-1).bg, [247, 118, 142], 'ends at #f7768e');
    }
  }
  const card = sandbox(t);
  for (const glyphs of ['basic', 'nerd']) {
    const top = run(card, { env: { LITGROK_HUD_GLYPHS: glyphs, LITGROK_HUD_COLOR: '24' } }).lines[0];
    const letters = paintedCells(top).filter((cell) => cell.bg && /[A-Za-z0-9.]/u.test(cell.ch));
    assert.equal(letters.map((cell) => cell.ch).join(''), `LITv${installed(card)}`, `${glyphs}: the card pill carries the installed version`);
    for (const cell of letters) assert.ok(contrast(cell.fg, cell.bg) >= 4.5, `card ${glyphs} ${cell.ch}: ${contrast(cell.fg, cell.bg).toFixed(2)}:1`);
  }
});

test('the card pill drops the version first when the row is narrow, and a source run with no manifest keeps the bare mark', (t) => {
  const sb = sandbox(t);
  const version = installed(sb);
  const wide = run(sb, { env: { COLUMNS: '140' } });
  assert.ok(wide.plain[0].includes(` 🔥 LIT v${version} `), wide.plain[0]);
  assert.ok(wide.lines.every((line) => line.length <= 1024), 'the version keeps every line within the 1024-character cut');
  let dropped = null;
  for (const columns of [60, 50, 45, 42, 40, 38, 36]) {
    const { plain } = run(sb, { env: { COLUMNS: String(columns) } });
    assert.match(plain[0], /^╭─ /u, `${columns} columns still draw the card`);
    assert.ok(plain.every((line) => width(line) <= columns - 1), `${columns} columns: no line is wider than the row`);
    if (!plain[0].includes(`v${version}`)) dropped ??= columns;
    else assert.equal(dropped, null, `${columns} columns: the version does not come back below ${dropped}`);
    assert.ok(plain[0].includes('🔥 LIT'), `${columns} columns keep the mark`);
  }
  assert.ok(dropped !== null, 'a narrow card gives the version up');
  assert.match(run(sb, { env: { COLUMNS: '36' } }).plain[0], /^╭─ +🔥 LIT\b(?! v)/u, 'at the narrowest card the pill is the bare mark');
  rmSync(join(sb.grok, '.litgrok-install-manifest.json'));
  const source = run(sb, { env: { COLUMNS: '140' } });
  assert.match(source.plain[0], /^╭─ {2}🔥 LIT {2}· litwork /u, 'no manifest, no version');
  assert.ok(!source.plain.join('\n').includes(' v'), 'and never a placeholder');
});

test('one accent carries every ordinary segment and separator, | after the mark and │ between the rest', (t) => {
  const sb = sandbox(t, { discipline: null });
  const line = run(sb, { env: LIGHT }).lines[0];
  const mark = pill('[🔥LIT v1.1.11]');
  assert.ok(line.startsWith(mark));
  const afterMark = line.slice(mark.length);
  const colours = new Set(runs(afterMark).filter(([, text]) => text.trim() && !/^░+$/u.test(text)).map(([sgr]) => sgr.match(/38;[25];[\d;]+/u)?.[0]));
  assert.deepEqual([...colours], [ACCENT], 'below the bands, everything after the mark is the accent (the gauge\'s empty cells are grey)');
  assert.match(line, new RegExp(`\\u001b\\[${ACCENT}m \\| \\u001b\\[0m`, 'u'), 'a | follows the mark');
  assert.equal([...line.matchAll(new RegExp(`\\u001b\\[${ACCENT}m │ \\u001b\\[0m`, 'gu'))].length, 3, '│ separates the segments');
});

test('the gauge is bracketed, in the accent below 70%, yellow from 70% and red from 90%, never green', (t) => {
  const sb = sandbox(t, { discipline: null });
  const gauge = (percent, extra) => {
    const line = run(sb, { percent, extra, env: LIGHT }).lines[0];
    return /ctx \[\u001b\[0m\u001b\[(38;2;[\d;]+)m[█▏▎▍▌▋▊▉]/u.exec(line)?.[1] ?? /ctx \[\u001b\[0m(?:\u001b\[38;2;68;68;68m)/u.exec(line)?.[0];
  };
  assert.equal(gauge(42), ACCENT);
  assert.equal(gauge(69), ACCENT);
  assert.equal(gauge(70), '38;2;215;175;0');
  assert.equal(gauge(89), '38;2;215;175;0');
  assert.equal(gauge(90), '38;2;215;95;95');
  assert.equal(gauge(62, { context_window: { used_percentage: 62, context_window_size: 2000000, auto_compact_threshold_percent: 70 } }), ACCENT, 'the bands are the family\'s, not the compaction point');
  assert.doesNotMatch(run(sb, { percent: 12 }).lines[0], /38;2;(?:95;175;95|107;219;143)m/u, 'no green on an ordinary row');
});

test('the card: the mark, the pink 🔥 LIT chip and the discipline in the accent; the corner states', (t) => {
  const sb = sandbox(t, { stage: [{ stage: 'plan' }, { ended: true }, { stage: 'work', plan: { done: 3, total: 7, next: '4. d' } }] });
  const { lines, plain } = run(sb);
  assert.match(plain[0], new RegExp(`^╭─ {2}🔥 LIT v${installed(sb).replaceAll('.', '\\.')} {2}· litwork ─+ IDLE ○ ─╮$`, 'u'));
  assert.match(lines[0], /\u001b\[1;38;2;[\d;]+;48;2;125;207;255m 🔥[ LIT]*(?:\u001b\[(?:38;2;[\d;]+;)?48;2;[\d;]+m[ LITv\d.]+){2,}\u001b\[0m/u, 'the one brand pill runs the Tokyo Night stops from cyan, each step with its own ink');
  assert.ok(plain[0].includes(`LIT v${installed(sb)} `), 'the card pill shows the installed version');
  assert.ok(plain.slice(1).every((line) => !line.includes(`v${installed(sb)}`)), 'only the top edge carries it');
  assert.equal(new Set(lines.map((line) => /^\u001b\[38;2;([\d;]+)m[╭│╰]/u.exec(line)?.[1])).size, 1, 'the frame has one left colour');
  const light = run(sb, { env: LIGHT });
  assert.match(light.plain[0], /^▎ {2}🔥LIT v1\.1\.11 {2}\| · litwork +idle$/u, 'a light background keeps the rows without a frame, with one badge');
  assert.match(light.lines[0], new RegExp(`\\u001b\\[1m\\u001b\\[${ACCENT}mlitwork`, 'u'), 'the discipline is the bold accent');
  assert.match(light.lines[0], new RegExp(`^\\u001b\\[${ACCENT}m▎`, 'u'), 'on a light background the card edge is the accent');
  assert.equal((light.plain[0].match(/LIT/gu) ?? []).length, 1, 'the bracket mark is the only badge on the title row');
  assert.equal(light.plain.at(-1), '▎ Grok 4.5 [high] │ ctx [█▎░] 42%/2m │ $1.87 │ git main', 'the figures keep the family order');
});

test('the stage map uses LitGrok\'s own stages as the family card draws them', (t) => {
  const sb = sandbox(t, { stage: [{ stage: 'interview' }, { stage: 'plan' }, { stage: 'work', plan: { done: 3, total: 7 } }] });
  const { lines, plain } = run(sb, { env: { LITGROK_HUD_COLOR: '0' } });
  assert.equal(plain[1], 'interview ✓ ━━━━ plan ✓ ━━━━ [work 3/7] ━━━━ review · ──── done ·');
  const map = run(sb, { env: LIGHT }).lines[1];
  const card = run(sb);
  assert.match(card.plain[1], /^│ interview ✓ ━━ plan ✓ ━━  work 3\/7  ━━ review · ── done · /u);
  assert.match(card.lines[1], /\u001b\[1;38;2;11;15;20;48;2;180;140;255m wo?r?(?:\u001b\[48;2;[\d;]+m[ /\w]+){3}\u001b\[0m/u, 'the current stage is a pill from violet to the accent with dark text');
  assert.match(card.lines[1], new RegExp(`\\u001b\\[${ACCENT}minterview ✓`, 'u'), 'a passed stage is warm');
  assert.match(map, /\u001b\[48;2;255;99;55m\u001b\[38;2;11;15;20m\u001b\[1m work 3\/7 \u001b\[0m/u, 'plain accent on a light background');
  assert.match(map, /\u001b\[38;2;138;138;138minterview ✓\u001b\[0m/u, 'a passed stage is dim with a tick');
  assert.match(map, /\u001b\[38;2;138;138;138mreview ·\u001b\[0m/u, 'a stage ahead is dim with a dot');
  assert.match(map, new RegExp(`\\u001b\\[${ACCENT}m━`, 'u'), 'rails into the current stage are the accent');
  assert.match(map, /\u001b\[38;2;70;80;92m━/u, 'the rail leaving it is grey');
  assert.match(map, /\u001b\[38;2;70;80;92m─/u, 'rails further on are grey dashes');
  assert.equal(lines.length, 4);
});

test('teammates never read blocked: a live subagent is a corner count, never a lane row', (t) => {
  const sb = sandbox(t, {});
  const now = Date.now();
  const iso = (ms) => new Date(ms).toISOString();
  const ledger = join(sb.workspace, '.grok', 'litgrok', 'session-ledger', `${createHash('sha256').update(SESSION).digest('hex').slice(0, 32)}.jsonl`);
  mkdirSync(dirname(ledger), { recursive: true });
  const record = (event, at, extra = {}) => ({ schema: 'litgrok.hook-event/v1', event, sessionId: SESSION, cwd: sb.workspace, recordedAt: iso(at), ...extra });
  writeFileSync(ledger, [
    record('UserPromptSubmit', now - 60_000),
    record('PreToolUse', now - 30_000, { tool: { name: 'run_terminal_command' } }),
    record('SubagentStart', now - 20_000),
  ].map((line) => `${JSON.stringify(line)}\n`).join(''));
  const { plain } = run(sb);
  const card = plain.join('\n');
  assert.match(card, /1 agent/u, 'the running teammate is a count in the corner');
  assert.doesNotMatch(card, /blocked|stalled|quiet for|wake it/iu, 'no lane is ever marked blocked or asked to wake');
});

test('the one-line row keeps the family order and lights the ignition mark after the gauge', (t) => {
  const sb = sandbox(t);
  const { lines, plain } = run(sb, { env: { LITGROK_HUD_LINES: '1', ...LIGHT } });
  assert.equal(plain[0], ' 🔥LIT v1.1.11  | Grok 4.5 [high] │ ctx [█▎░] 42%/2m │  🔥 LIT  IGNITED · litwork 🔥 │ $1.87 │ git main');
  assert.match(lines[0], new RegExp(`\\u001b\\[48;2;255;45;149m\\u001b\\[38;2;11;15;20m\\u001b\\[1m 🔥 LIT \\u001b\\[0m\\u001b\\[1m\\u001b\\[${ACCENT}m IGNITED · litwork 🔥`, 'u'));
  assert.equal(run(sb, { env: { LITGROK_HUD_LINES: '1', LITGROK_HUD_COLOR: '0' } }).plain[0], '[🔥LIT v1.1.11] | Grok 4.5 [high] │ ctx [█▎░] 42%/2m │ 🔥 LIT IGNITED · litwork 🔥 │ $1.87 │ git main');
});
