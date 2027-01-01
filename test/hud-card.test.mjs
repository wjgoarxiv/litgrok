import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { stripVTControlCharacters } from 'node:util';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { drawsRoundCaps, hasIconFont } from '../.grok/hooks/lit-caps.mjs';
import { gauge, pill } from '../.grok/hooks/lit-card.mjs';
import { MAX_LINE_CHARACTERS, ROLES, bandOf, cellWidth, layoutLine, segment } from '../.grok/hooks/lit-layout.mjs';
import { paintSunset } from '../.grok/hooks/lit-sunset.mjs';
import { rememberedIconFont, writeHudRecords } from '../.grok/hooks/litgrok-hud-state.mjs';
import { writeLiveness } from '../.grok/hooks/session-liveness.mjs';
import { updateWorkflowState } from '../.grok/hooks/workflow-stage.mjs';

// The status line's card: one round frame around every row on a dark truecolor terminal, every pill and gauge in one
// form, inside Grok's five lines and 1024 characters.

const SCRIPT = join(dirname(dirname(fileURLToPath(import.meta.url))), '.grok', 'hooks', 'lit-status-line.mjs');
const SESSION = 'card-session';
const NOW = Math.floor(Date.now() / 9000) * 9000 + 3000;
const ENV_KEYS = ['CI', 'NO_COLOR', 'COLUMNS', 'LINES', 'LITGROK_HUD_COLOR', 'LITGROK_HUD_LINES', 'LITGROK_HUD_GLYPHS', 'LITGROK_HUD_MOTION', 'COLORFGBG', 'TERM_PROGRAM', 'WT_SESSION', 'KITTY_WINDOW_ID', 'LITGROK_AUTO_HANDOFF', 'LITGROK_AUTO_HANDOFF_PERCENT', 'NODE_OPTIONS'];
const ROUND = { LITGROK_HUD_GLYPHS: 'round' };
const SQUARE = { LITGROK_HUD_GLYPHS: 'basic' };
const CAPS = /[\ue0b4\ue0b6]/u;
const cells = (text) => [...text].reduce((total, character) => total + cellWidth(character), 0);
const keyOf = (session) => createHash('sha256').update(session).digest('hex').slice(0, 32);

const WORK = [{ stage: 'plan' }, { ended: true }, { stage: 'work', plan: { done: 3, total: 7, next: '4. Document the flag' } }, { test: { verdict: 'pass', count: 12 } }];
const TURN = [['UserPromptSubmit', 100, { promptId: 'p1' }], ['PostToolUse', 90, { tool: { name: 'read' } }], ['SubagentStart', 60], ['SubagentStart', 59], ['PreToolUse', 12, { tool: { name: 'run_terminal_command' } }]];
const STATES = {
  ready: { discipline: null, stage: null, running: false },
  'running without a skill': { discipline: null, stage: null, ledger: TURN },
  working: { ledger: TURN },
  skill: { stage: null, ledger: TURN, discipline: 'lit-brainstorm' },
  'your turn': { ledger: [...TURN.slice(0, 2), ['PreToolUse', 3, { tool: { name: 'ask_user_question' } }]] },
  review: { discipline: 'review-work', stage: [...WORK, { stage: 'review' }], ledger: TURN },
  done: { discipline: 'review-work', stage: [...WORK, { stage: 'review', plan: { done: 7, total: 7 } }, { ended: true }], ledger: [...TURN, ['Stop', 5]], running: false },
  idle: { ledger: [...TURN, ['Stop', 60]], running: false },
  error: { ledger: [...TURN, ['StopFailure', 60]], running: false },
  rewind: { discipline: 'lit-adhd', ledger: TURN },
  warning: { ledger: TURN, env: { LITGROK_AUTO_HANDOFF: '1', LITGROK_AUTO_HANDOFF_PERCENT: '50' } },
  sessions: { ledger: TURN, others: 4 },
  'ready with sessions': { discipline: null, stage: null, running: false, others: 4 },
};

function sandbox(t, { discipline = 'litwork', stage = WORK, ledger = [], others = 0 } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-card-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sb = { root, home: join(root, 'home'), workspace: join(root, 'workspace'), stateRoot: join(root, 'state') };
  mkdirSync(sb.home);
  mkdirSync(sb.workspace);
  if (discipline) writeHudRecords({ env: { ...process.env, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot }, sessionId: SESSION, cwd: sb.workspace, workspaceRoot: sb.workspace, discipline });
  const file = (session) => join(sb.workspace, '.grok', 'litgrok', 'session-ledger', `${keyOf(session)}.jsonl`);
  mkdirSync(dirname(file(SESSION)), { recursive: true });
  for (const patch of stage ?? []) updateWorkflowState(file(SESSION), SESSION, patch);
  writeFileSync(file(SESSION), ledger.map(([event, secondsAgo, extra = {}]) => `${JSON.stringify({ schema: 'litgrok.hook-event/v1', event, sessionId: SESSION, cwd: sb.workspace, recordedAt: new Date(NOW - secondsAgo * 1000).toISOString(), ...extra })}\n`).join(''));
  for (let at = 0; at < others; at += 1) {
    updateWorkflowState(file(`other-${at}`), `other-${at}`, { stage: 'plan', active: `lit-plan-${at}` });
    writeLiveness({ ledgerFile: file(`other-${at}`), sessionId: `other-${at}`, cwd: sb.workspace, state: 'alive', env: {}, now: NOW });
  }
  return sb;
}

function run(sb, { env = {}, later = 0, running = true, columns = 120, extra = {} } = {}) {
  const base = { ...process.env, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot, TERM: 'xterm-256color', SSH_CONNECTION: 'test' };
  for (const key of ENV_KEYS) delete base[key];
  const input = { cwd: sb.workspace, session_id: SESSION, workspace: { current_dir: sb.workspace, branch: 'main' }, model: { display_name: 'Grok 4.5' }, effort: { level: 'high' }, context_window: { used_percentage: 42, context_window_size: 2000000 }, cost: { total_cost_usd: 0.43 }, ...(running ? { prompt_id: 'p1', turn: { started_at_ms: NOW - 100_000 } } : {}), ...extra };
  const result = spawnSync(process.execPath, ['--import', `data:text/javascript,Date.now=()=>${NOW + later}`, SCRIPT], {
    cwd: sb.workspace, encoding: 'utf8', env: { ...base, COLUMNS: String(columns), ...env }, input: `${JSON.stringify(input)}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  const lines = result.stdout.slice(0, -1).split('\n');
  return { lines, plain: lines.map((line) => stripVTControlCharacters(line)) };
}

function assertFramed({ lines, plain }, columns, label) {
  const last = plain.length - 1;
  const wide = Math.min(columns - 1, 200);
  assert.ok(plain.length >= 3 && plain.length <= 5, `${label}: ${plain.length} lines`);
  plain.forEach((line, row) => {
    const [open, close] = row === 0 ? ['╭', '╮'] : row === last ? ['╰', '╯'] : ['│', '│'];
    assert.equal(line[0], open, `${label}: "${line}"`);
    assert.equal(line.at(-1), close, `${label}: "${line}"`);
    assert.equal(cells(line), wide, `${label}: "${line}"`);
    assert.ok(lines[row].length <= 1024, `${label}: ${lines[row].length} characters`);
  });
}

// A colour is open over the cells around every cap: no fill ends in a square edge, and no cap stands alone.
function assertRound({ lines }, label) {
  const text = lines.join('\n');
  // ▌ is left out: it is the gauge's own half-filled cell.
  assert.doesNotMatch(stripVTControlCharacters(text), /[▯▮░▒▓▐]|ctx \[/u, `${label}: a square or textured gauge`);
  assert.equal((text.match(/\ue0b6/gu) ?? []).length, (text.match(/\ue0b4/gu) ?? []).length, `${label}: caps come in pairs`);
  // The sun's slits are the only fill without caps.
  const bodies = text.replace(/\u001b\[48;2;26;27;38m[^\n]*?\u001b\[0m/gu, '');
  for (const [, before, after] of bodies.matchAll(/(.|^)\u001b\[0?m?(?:\u001b\[[\d;]*m)*\u001b\[[\d;]*48;2;[\d;]+m[^\u001b]*(?:\u001b\[(?:38|48);2;[\d;]+m[^\u001b]*)*\u001b\[0m(?:\u001b\[[\d;]+m)?(.)/gu)) {
    assert.ok(before === '\ue0b6' && after === '\ue0b4', `${label}: a fill between "${before}" and "${after}"`);
  }
}

test('every state is one framed card in both forms, at every width', (t) => {
  for (const [name, state] of Object.entries(STATES)) {
    const sb = sandbox(t, state);
    for (const columns of [36, 48, 60, 80, 100, 120, 180, 400]) {
      const options = { columns, running: state.running ?? true };
      const round = run(sb, { ...options, env: { ...state.env, ...ROUND } });
      const square = run(sb, { ...options, env: { ...state.env, ...SQUARE } });
      assertFramed(round, columns, `${name} ${columns} round`);
      assertFramed(square, columns, `${name} ${columns} square`);
      assertRound(round, `${name} ${columns}`);
      assert.doesNotMatch(square.plain.join('\n'), CAPS, `${name} ${columns}: no cap in the square form`);
      const words = (result) => result.plain.map((line) => line.match(/[\p{L}\p{N}$%@]+/gu)?.join(' '));
      assert.deepEqual(words(round), words(square), `${name} ${columns}: the same words in the same order`);
      assert.equal(round.plain.length, state.discipline === null ? (state.others ? 5 : 4) : 5, `${name} ${columns}`);
    }
  }
});

test('one file edit counts as one tool: the edit signal beside its PostToolUse is not a second call', (t) => {
  const edit = ['PostToolUse', 80, { signal: 'edit', kinds: ['code'] }];
  const probe = ['PostToolUse', 79, { signal: 'ui-probe', verdict: 'pass' }];
  const { plain } = run(sandbox(t, { ledger: [...TURN.slice(0, 2), edit, probe, ...TURN.slice(2)] }), { env: ROUND, columns: 120 });
  assert.match(plain[0], / 1 tool · /u);
  assert.doesNotMatch(plain[0], / 3 tools · /u);
});

test('the anatomy: title and state on the top edge, map, task, skills, and the context on the bottom edge', (t) => {
  const { plain } = run(sandbox(t, STATES.working), { env: ROUND, columns: 120 });
  assert.match(plain[0], /^╭─ \ue0b6🔥 LIT\ue0b4 · litwork 1m40s ─+ 1 tool · ●● 2 agents · WORK ● ─╮$/u);
  assert.match(plain[1], /^│ plan ✓ ━━ \ue0b6work 3\/7\ue0b4 ━━ review · ── done · .*[⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏] Bash · 0:12 │$/u);
  assert.match(plain[2], /^│ └ task 3\/7 \ue0b6██▌ {3}\ue0b4 · next ▸ 4\. Document the flag /u);
  assert.match(plain[3], /^│ skills \ue0b6litwork\ue0b4 · tests ✓ 12 /u);
  assert.match(plain[4], /^╰─ ctx 42% \ue0b6██▏ {2}\ue0b4 2m · Grok 4\.5 \[high\] · \$0\.43 · git main ─+╯$/u);
  assert.equal(plain.join('\n').match(/LIT/gu).length, 1, 'one brand pill');
  for (const row of plain.slice(1, 4)) assert.match(row, /[▁▂▃▄▅▆▇]/u, 'the sun stands over the three rows');
});

test('open rows marked as blocked stand behind the count, and go before anything else on the card is cut', (t) => {
  const card = (plan) => sandbox(t, { ledger: TURN, stage: [...WORK.slice(0, 2), { stage: 'work', plan: { done: 3, total: 22, ...plan } }, WORK[3]] });
  for (const next of ['4. Document the flag', '4. Show a clear error under each field of the sign-up form', undefined]) {
    const [plain, marked] = [card({ next }), card({ next, blockedRows: 18 })];
    let shown = 0;
    for (let columns = 36; columns <= 124; columns += 8) {
      const options = { columns, env: ROUND };
      const [before, after] = [run(plain, options), run(marked, options)];
      assertFramed(after, columns, `${next} ${columns}`);
      assert.equal(after.lines.length, before.lines.length);
      if (!after.plain.join('\n').includes('blocked')) {
        assert.deepEqual(after.lines, before.lines, `${next} ${columns}: without room the card is as before`);
        continue;
      }
      shown += 1;
      const [, title = ''] = /^│ └ task 3\/22 \ue0b6.{6}\ue0b4 · 18 blocked(?: · next ▸ (.*?))?(?: {2,}.*)?│$/u.exec(after.plain[2]) ?? assert.fail(after.plain[2]);
      assert.ok(title === (next ?? '') || cells(title) >= 15, `${columns}: "${title}"`);
      for (const row of [0, 1, 3, 4]) assert.equal(after.plain[row].replace(/[▁-█~.*+-]/gu, ' '), before.plain[row].replace(/[▁-█~.*+-]/gu, ' '), `${columns}: only the light on the other rows may change`);
    }
    assert.ok(shown >= 5, `${next}: shown at ${shown} widths`);
  }
});

test('each state names itself on the top edge', (t) => {
  const word = (name, options = {}) => {
    const state = STATES[name];
    return run(sandbox(t, state), { env: { ...state.env, ...ROUND }, running: state.running ?? true, ...options }).plain[0];
  };
  assert.match(word('ready'), /· ready ─+ IDLE ○ ─╮$/u);
  assert.match(word('running without a skill'), /· session 1m40s ─+ .* (?!RUNNING)[A-Z][A-Z ]{6,17} ● ─╮$/u, 'a fire word (test/fire-words.test.mjs)');
  assert.match(word('your turn'), /YOUR TURN · question ● ─╮$/u);
  assert.match(word('your turn', { columns: 40 }), /YOUR TURN ● ─╮$/u);
  assert.match(word('review'), /REVIEW ● ─╮$/u);
  assert.match(word('done'), /DONE ★ ─╮$/u);
  assert.match(word('idle'), /· litwork ─+ ●● 2 agents · IDLE ○ ─╮$/u);
  assert.match(word('error'), /ERROR ✗ ─╮$/u);
  assert.match(word('rewind'), /· ✺ REWIND lit-now .*REWIND ● ─╮$/u);
  assert.match(word('warning'), /⚠ handoff|⚠ ctx 42%→handoff|⚠ ctx 42%→50%/u);
});

// Subagents still running after the main turn keep their count on the top edge, drawn as the running turn draws it.
test('the agent count stays on the card while subagents run after the turn, and goes with the last one', (t) => {
  const lanes = (count) => Array.from({ length: count }, (_, at) => ['SubagentStart', 60 - at]);
  const top = (ledger, running = false, extra = {}) => run(sandbox(t, { ledger }), { env: { ...ROUND, LITGROK_HUD_COLOR: '24' }, running, columns: 160, extra }).lines[0];
  const painted = (line) => line.match(/(?:\u001b\[[\d;]*m)*●+(?:\u001b\[[\d;]*m)* \d+ agents?(?:\u001b\[[\d;]*m)*/u)?.[0];
  const start = [['UserPromptSubmit', 100, { promptId: 'p1' }]];
  const reference = painted(top([...start, ...lanes(2)], true));
  assert.ok(reference, 'the running turn draws the count');
  const phases = {
    done: [[...start, ...lanes(2), ['Stop', 5]], /●● 2 agents · DONE ✓ ─╮$/u],
    idle: [[...start, ...lanes(2), ['Stop', 60]], /●● 2 agents · IDLE ○ ─╮$/u],
    // A held plan gate once Grok says no turn runs: the card waits on the user.
    'your turn': [[...start, ...lanes(2), ['Stop', 5, { signal: 'plan-gate-block', reason: 'save plans/x.md' }]], /●● 2 agents · YOUR TURN/u, { turn: {} }],
  };
  for (const [name, [ledger, shape, extra]] of Object.entries(phases)) {
    const line = top(ledger, false, extra);
    assert.match(stripVTControlCharacters(line), shape, name);
    assert.equal(painted(line), reference, `${name}: the same glyphs and colours as the running turn`);
    assert.equal(stripVTControlCharacters(line).match(/agents?/gu).length, 1, `${name}: counted once`);
  }
  assert.match(stripVTControlCharacters(top([...start, ...lanes(7), ['Stop', 5]])), /●●●●● 7 agents · DONE/u, 'the count is not capped');
  assert.match(stripVTControlCharacters(top([...start, ...lanes(2), ['Stop', 5], ['SubagentStop', 4]])), /● 1 agent · DONE/u, 'one left');
  const gone = stripVTControlCharacters(top([...start, ...lanes(2), ['Stop', 5], ['SubagentStop', 4], ['SubagentStop', 3]]));
  assert.doesNotMatch(gone, /agent/u, 'the count goes with the last subagent');
  assert.match(gone, /DONE ✓ ─╮$/u, 'a subagent stopping after the turn does not restart it');
  // With the ids Grok sends, one that goes on behind a turn is counted in the next one too, until its own end.
  const [one, two] = [{ helper: 'a' }, { helper: 'b' }];
  const next = [...start, ['SubagentStart', 60, one], ['SubagentStart', 59, two], ['Stop', 50, { signal: 'turn-ended', helpers: ['a'] }], ['UserPromptSubmit', 40, { promptId: 'p1' }]];
  const said = (ledger) => stripVTControlCharacters(top(ledger, true)).match(/\d+ agents?/u)?.[0];
  assert.equal(said(next), '1 agent');
  assert.equal(said([...next, ['SubagentStart', 30, two]]), '2 agents');
  assert.equal(said([...next, ['SubagentStart', 30, two], ['SubagentStop', 20, one]]), '1 agent');
  assert.equal(said([...next, ['SubagentStop', 20, one]]), undefined);
  assert.equal(said([...start, ...lanes(1), ['UserPromptSubmit', 40, { promptId: 'p1' }]]), undefined, 'without ids only the turn\'s own count');
});

test('other sessions and the review lanes keep their words inside the card', (t) => {
  const ready = run(sandbox(t, STATES['ready with sessions']), { running: false, columns: 160 }).plain.join('\n');
  for (let at = 0; at < 4; at += 1) assert.match(ready, new RegExp(`● lit-plan-${at} running`, 'u'));
  assert.match(run(sandbox(t, STATES.sessions), { columns: 200 }).plain[3], /● lit-plan-\d running · ● lit-plan-\d running · ● lit-plan-\d running · ● lit-plan-\d running/u);
  const review = run(sandbox(t, STATES.review), { columns: 120 }).plain[3];
  assert.match(review, /lanes behavior · test ✓ 12 · safety · integration · documentation · regression/u);
  assert.match(run(sandbox(t, STATES.review), { columns: 60 }).plain[3], /lanes 1\/6/u);
});

test('wide, combining, joined and hostile text never moves the frame', (t) => {
  const hostile = ['한국어 모델 이름 아주 길게 길게', '👩‍👩‍👧‍👦 family 👍🏽', '🇰🇷🇰🇷 flag', 'é́́ Z̶͑a̸l̵g̶o̸', '‮right to left‬', '⚡✅⭐ ❤️ ☀️', '各﷽ ｆｕｌｌ', '\u001b[31mred\u001b[0m\u0007\r\n\ttab', '한 jamo', 'x'.repeat(400), '​‍﻿ zero', '🔥'.repeat(80)];
  for (const text of hostile) {
    const sb = sandbox(t, { stage: [{ stage: 'work', plan: { done: 1, total: 3, next: [...text.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ')].slice(0, 60).join('') } }], ledger: [...TURN.slice(0, 2), ['PreToolUse', 3, { tool: { name: text } }]], others: 1 });
    for (const columns of [36, 61, 80, 133, 220]) {
      for (const env of [ROUND, SQUARE]) {
        assertFramed(run(sb, { columns, env, extra: { model: { display_name: text }, workspace: { current_dir: sb.workspace, branch: text, git_worktree: text } } }), columns, `${JSON.stringify(text)} ${columns}`);
      }
    }
  }
});

test('no line passes 1024 characters: the rainbow with a long task in every width, and the cut itself to the character', (t) => {
  assert.equal(MAX_LINE_CHARACTERS, 1024, 'Grok cuts the 1025th character');
  const long = '한국어 an unusually long task title that fills its sixty cells';
  const stage = [...WORK.slice(0, 2), { stage: 'work', plan: { done: 99, total: 100, next: long.slice(0, 60) } }, WORK[3]];
  const extra = { model: { display_name: `Grok ${long}` }, workspace: { branch: long, git_worktree: long }, cost: { total_cost_usd: 98765.43 } };
  const env = { ...ROUND, LITGROK_AUTO_HANDOFF: '1', LITGROK_AUTO_HANDOFF_PERCENT: '50' };
  let longest = 0;
  for (const state of [{ discipline: 'lit-adhd', ledger: TURN, stage }, { discipline: 'review-work', ledger: TURN, stage: [...stage, { stage: 'review' }], others: 3 }]) {
    const sb = sandbox(t, state);
    for (let columns = 36; columns <= 212; columns += 8) {
      for (const later of [0, 700]) {
        const card = run(sb, { columns, env, later, extra: { ...extra, workspace: { current_dir: sb.workspace, ...extra.workspace } } });
        assertFramed(card, columns, `${state.discipline} ${columns}`);
        longest = Math.max(longest, ...card.lines.map((line) => line.length));
      }
    }
  }
  assert.ok(longest > 900, `the worst case is a full one (${longest})`);
  // Padding a line by one character at a time meets the cut exactly: 1024 is drawn, 1025 never is.
  const padded = (count) => segment('row', () => `\u001b[${'0'.repeat(count)}mrow`, {});
  const last = segment('last', (text) => text, { drop: 1 });
  const laid = (count) => layoutLine({ left: [padded(count)], right: [last], separator: { plain: ' ', painted: ' ' }, rail: { plain: '', painted: '' }, maxCells: 40, ellipsis: '…' });
  const lengths = Array.from({ length: 80 }, (_, at) => laid(940 + at).length);
  assert.equal(Math.max(...lengths), 1024);
  const drawn = Array.from({ length: 400 }, (_, at) => paintSunset([`\u001b[${'0'.repeat(at + 300)}mword\u001b[0m${' '.repeat(60)}`], { maxCells: 100, cellWidth, seconds: 3 })[0].length);
  assert.equal(Math.max(...drawn), 1024);
});

test('with no workflow the card is four lines under a sun of two rows, or three where Grok shows three', (t) => {
  const sb = sandbox(t, STATES.ready);
  for (const columns of [60, 80, 100, 160]) {
    const { plain } = run(sb, { running: false, columns, env: ROUND });
    assert.equal(plain.length, 4, `${columns}`);
    assert.match(plain[1], /[▃▅▇█]{8}/u, `${columns}: the dome`);
    assert.match(plain[2], /▆▇+▆/u, `${columns}: the waterline`);
  }
  const short = run(sb, { running: false, env: { ...ROUND, LINES: '3' } });
  assert.match(short.plain[2], /^╰.*╯$/u);
  assert.equal(short.plain[3], ' ', 'and the blank line lets it grow back');
});

test('done and review keep a sun at 80 columns', (t) => {
  for (const name of ['done', 'review']) {
    const sb = sandbox(t, STATES[name]);
    assert.match(run(sb, { columns: 80, env: ROUND, running: STATES[name].running ?? true }).plain.join('\n'), /[▂▃▄▅▆▇█]{8}/u, name);
  }
});

test('on a terminal that shows fewer lines the frame stays closed, and the card grows back', (t) => {
  const sb = sandbox(t, STATES.working);
  for (const shown of [2, 3, 4]) {
    const { lines, plain } = run(sb, { env: { ...ROUND, LINES: String(shown) } });
    assert.equal(lines.length, 5, 'the blank lines let Grok say when it has room again');
    assert.match(plain[0], /^╭/u);
    assert.match(plain[shown - 1], /^╰.*╯$/u, `${shown} lines end in the bottom edge`);
    assert.deepEqual(plain.slice(shown), Array(5 - shown).fill(' '));
  }
  for (const shown of ['1', '5', '', 'x']) assert.match(run(sb, { env: { LINES: shown } }).plain[4], /^╰/u, `LINES=${shown} draws the whole card`);
});

test('the frame keeps its height and its words still between turns, and only light moves in one', (t) => {
  const idle = sandbox(t, STATES.idle);
  assert.deepEqual(run(idle, { running: false }).lines, run(idle, { running: false, later: 4321 }).lines);
  const working = sandbox(t, STATES.working);
  assert.notDeepEqual(run(working).lines, run(working, { later: 300 }).lines);
  assert.equal(run(working).lines.length, run(idle, { running: false }).lines.length);
});

test('the context gauge keeps the family bands, and YOUR TURN turns the card amber', (t) => {
  const sb = sandbox(t, STATES.working);
  const band = (percent) => /ctx \u001b\[0m\u001b\[1;38;2;([\d;]+)m/u.exec(run(sb, { env: ROUND, extra: { context_window: { used_percentage: percent } } }).lines[4])[1];
  assert.deepEqual([0, 69, 70, 89, 90, 100].map(band), ['255;99;55', '255;99;55', '215;175;0', '215;175;0', '215;95;95', '215;95;95']);
  assert.match(run(sb, { extra: { context_window: {} } }).plain[4], /ctx \? · Grok/u, 'an unknown context has no gauge');
  const amber = run(sandbox(t, STATES['your turn']));
  for (const line of amber.lines.slice(1, 4)) assert.match(line, /^\u001b\[38;2;255;154;60m│.*\u001b\[38;2;2\d\d;1\d\d;[6-9]?\d?\d?m│\u001b\[0m$/u);
});

// With automatic handoff on at N, the context turns yellow from N-10 and red from N; off, the family bands stay.
test('with automatic handoff on, the card\'s context bands follow its percent; off, they stay at 70% and 90%', (t) => {
  const sb = sandbox(t, STATES.working);
  const ON40 = { LITGROK_AUTO_HANDOFF: '1', LITGROK_AUTO_HANDOFF_PERCENT: '40' };
  const card = (percent, env = {}) => run(sb, { env: { ...ROUND, ...env }, extra: { context_window: { used_percentage: percent } } }).lines[4];
  const band = (line) => /ctx \u001b\[0m\u001b\[1;38;2;([\d;]+)m/u.exec(line)[1];
  assert.deepEqual([29, 30, 35, 39, 40, 45].map((percent) => band(card(percent, ON40))), ['255;99;55', '215;175;0', '215;175;0', '215;175;0', '215;95;95', '215;95;95']);
  assert.deepEqual([35, 45].map((percent) => band(card(percent))), ['255;99;55', '255;99;55'], 'off: no visual change');
  assert.match(card(45, ON40), /\u001b\[38;2;215;95;95m(?:\u001b\[[\d;]*m)*[█▌▎▍▋▊▉]/u, 'the gauge takes the red too');
  assert.match(stripVTControlCharacters(card(45, ON40)), /handoff@40%/u, 'the badge stays');
  assert.deepEqual(bandOf(35, 40), 'yellow');
  assert.deepEqual(bandOf(45, 40), 'red');
  assert.deepEqual(bandOf(29, 40), 'accent');
  assert.deepEqual([bandOf(45), bandOf(45, null), bandOf(45, 0), bandOf(45, 100)], ['accent', 'accent', 'accent', 'accent'], 'no valid percent keeps 70/90');
});

test('pills and gauges keep their width in both forms, and a gauge is never empty or full by rounding', () => {
  const plain = (text) => stripVTControlCharacters(text);
  const stops = [[255, 154, 60], [255, 45, 149]];
  for (const text of ['a', '🔥 LIT', 'work 3/7', '한국']) assert.equal(cells(plain(pill(text, stops, true))), cells(plain(pill(text, stops, false))));
  for (const percent of [0, 0.1, 1, 33, 50, 99, 99.9, 100]) {
    for (const round of [true, false]) {
      const bar = plain(gauge(percent, 7, [255, 99, 55], round));
      assert.equal(cells(bar), 7);
      assert.equal(/[█▏▎▍▌▋▊▉]/u.test(bar), percent > 0, `${percent} ${round}`);
      assert.equal(!/[ ▏▎▍▌▋▊▉]/u.test(bar), percent === 100, `${percent} ${round}`);
    }
  }
});

// What a terminal draws for each character of a painted string: the character, its foreground and its background.
// A space shows only its background. Only the gauge's own cells are compared, never the printed `NN%` beside them.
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
  return drawn.map(({ character, fg: ink, bg: paper }) => `${character}|${ink}|${paper}`);
}
const PARTIAL = /^[▏▎▍▌▋▊▉]\|/u;
// The card is drawn only in truecolor, so `gauge` always paints 24-bit colour; no colour variable applies to these calls.
const cardGauge = (percent, round) => drawnCells(gauge(percent, 7, ROLES[bandOf(percent)], round));

test('the card gauge draws every percent from 0 to 100 differently, square and round', () => {
  for (const round of [false, true]) {
    const seen = new Set();
    for (let percent = 0; percent <= 100; percent += 1) {
      const cells = cardGauge(percent, round);
      assert.equal(cells.length, 7, `${percent} ${round}`);
      seen.add(cells.join(' '));
    }
    assert.equal(seen.size, 101, round ? 'round card gauge' : 'square card gauge');
  }
});

test('in the card gauge the cell being filled brightens percent by percent until its glyph grows', () => {
  const light = (cell) => cell.split('|')[1].split(';').slice(1).reduce((total, value) => total + Number(value), 0);
  for (const round of [false, true]) {
    let pairs = 0;
    let before = null;
    // Below 70 percent the band, and so the gauge colour, stays the same.
    for (let percent = 1; percent < 70; percent += 1) {
      const cells = drawnCells(gauge(percent, 7, ROLES.accent, round));
      const at = cells.findIndex((cell) => PARTIAL.test(cell));
      const now = at < 0 ? null : { at, glyph: cells[at][0], light: light(cells[at]) };
      if (before && now && before.at === now.at && before.glyph === now.glyph) {
        pairs += 1;
        assert.ok(now.light > before.light, `${percent - 1}% and ${percent}% draw ${now.glyph} equally bright (${round})`);
      }
      before = now;
    }
    assert.ok(pairs > 10, `${round}: too few percents share a glyph to prove the brightening`);
  }
});

test('at whole cells the card gauge is drawn as before, and full and empty cells look the same at every percent', () => {
  // gauge() output before the per-percent change, at the percents that fill whole cells.
  const BEFORE = {
    '7 false 0': '\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m       \u001b[0m',
    '7 false 100': '\u001b[38;2;215;95;95m\u001b[48;2;42;36;64m███████\u001b[0m',
    '7 true 0': '\u001b[38;2;42;36;64m\u001b[0m\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m     \u001b[0m\u001b[38;2;42;36;64m\u001b[0m',
    '7 true 20': '\u001b[38;2;255;99;55m\u001b[0m\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m█    \u001b[0m\u001b[38;2;42;36;64m\u001b[0m',
    '7 true 40': '\u001b[38;2;255;99;55m\u001b[0m\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m██   \u001b[0m\u001b[38;2;42;36;64m\u001b[0m',
    '7 true 60': '\u001b[38;2;255;99;55m\u001b[0m\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m███  \u001b[0m\u001b[38;2;42;36;64m\u001b[0m',
    '7 true 80': '\u001b[38;2;215;175;0m\u001b[0m\u001b[38;2;215;175;0m\u001b[48;2;42;36;64m████ \u001b[0m\u001b[38;2;42;36;64m\u001b[0m',
    '7 true 100': '\u001b[38;2;215;95;95m\u001b[0m\u001b[38;2;215;95;95m\u001b[48;2;42;36;64m█████\u001b[0m\u001b[38;2;215;95;95m\u001b[0m',
    '5 true 0': '\u001b[38;2;42;36;64m\u001b[0m\u001b[38;2;255;99;55m\u001b[48;2;42;36;64m   \u001b[0m\u001b[38;2;42;36;64m\u001b[0m',
    '5 true 100': '\u001b[38;2;215;95;95m\u001b[0m\u001b[38;2;215;95;95m\u001b[48;2;42;36;64m███\u001b[0m\u001b[38;2;215;95;95m\u001b[0m',
  };
  for (const [name, expected] of Object.entries(BEFORE)) {
    const [cells, round, percent] = name.split(' ');
    assert.equal(gauge(Number(percent), Number(cells), ROLES[bandOf(Number(percent))], round === 'true'), expected, name);
  }
  for (const round of [false, true]) {
    for (let percent = 0; percent <= 100; percent += 1) {
      const colour = ROLES[bandOf(percent)];
      const full = drawnCells(gauge(100, 7, colour, round));
      const empty = drawnCells(gauge(0, 7, colour, round));
      const cells = drawnCells(gauge(percent, 7, colour, round));
      const kinds = cells.map((cell, at) => (cell === full[at] ? 'F' : cell === empty[at] ? 'E' : PARTIAL.test(cell) ? 'P' : '?'));
      const inner = round ? kinds.slice(1, -1) : kinds;
      assert.match(inner.join(''), /^F*P?E*$/u, `${percent}% ${round}: ${cells.join(' ')}`);
      if (round) assert.deepEqual([kinds[0], kinds[6]], [percent > 0 ? 'F' : 'E', percent >= 100 ? 'F' : 'E'], `${percent}% caps`);
    }
  }
});

test('a narrow row, a light background, fewer colours and one-line mode stay without a frame and without caps', (t) => {
  const sb = sandbox(t, STATES.working);
  // 256 colours keep the frame (the same card, nearest 256-colour cells) and are always square.
  for (const glyphs of [ROUND, { LITGROK_HUD_GLYPHS: 'nerd' }]) {
    const indexed = run(sb, { env: { LITGROK_HUD_COLOR: '256', ...glyphs } });
    assertFramed(indexed, 120, `256 colours ${JSON.stringify(glyphs)}`);
    assert.doesNotMatch(indexed.plain.join('\n'), CAPS, '256 colours draw no round caps');
    assert.doesNotMatch(indexed.lines.join('\n'), /[34]8;2;/u, '256 colours print no 24-bit escape');
  }
  for (const env of [{ COLORFGBG: '0;15' }, { LITGROK_HUD_COLOR: '16' }, { NO_COLOR: '' }, { LITGROK_HUD_GLYPHS: 'ascii' }]) {
    for (const glyphs of env.LITGROK_HUD_GLYPHS ? [{}] : [ROUND, { LITGROK_HUD_GLYPHS: 'nerd' }]) {
      const { plain } = run(sb, { env: { ...env, ...glyphs } });
      assert.doesNotMatch(plain.join('\n'), /[╭╮╰╯\ue0b4\ue0b6]/u, JSON.stringify(env));
    }
  }
  for (const options of [{ columns: 30 }, { env: { LITGROK_HUD_LINES: '1' } }]) {
    const round = run(sb, { ...options, env: { ...options.env, ...ROUND } });
    assertRound(round, JSON.stringify(options));
    assert.match(round.plain.join('\n'), CAPS);
    assert.doesNotMatch(run(sb, { ...options, env: { ...options.env, ...SQUARE } }).plain.join('\n'), CAPS);
  }
});

test('the round rule: the setting, then the terminal, then SSH, then an installed font', () => {
  const never = () => assert.fail('the fonts were searched');
  const yes = () => true;
  // A home without a saved choice.
  const HOME = join(tmpdir(), 'litgrok-no-such-home');
  for (const setting of ['nerd', 'round']) assert.equal(drawsRoundCaps({ LITGROK_HUD_GLYPHS: setting, SSH_CONNECTION: 'x' }, never), true);
  for (const setting of ['basic', 'ascii']) assert.equal(drawsRoundCaps({ HOME, LITGROK_HUD_GLYPHS: setting, WT_SESSION: 'x' }, never), false);
  for (const own of [{ WT_SESSION: 'x' }, { TERM_PROGRAM: 'vscode' }, { TERM_PROGRAM: 'WezTerm' }, { TERM_PROGRAM: 'ghostty' }, { TERM: 'xterm-kitty' }, { KITTY_WINDOW_ID: '1' }]) {
    const env = { HOME, ...own };
    assert.equal(drawsRoundCaps(env, never), true, JSON.stringify(env));
    assert.equal(drawsRoundCaps({ ...env, SSH_CONNECTION: 'x' }, never), true, `${JSON.stringify(env)} over SSH`);
  }
  assert.equal(drawsRoundCaps({ HOME, SSH_CONNECTION: 'x', TERM_PROGRAM: 'Apple_Terminal' }, never), false);
  for (const env of [{ HOME }, { HOME, TERM_PROGRAM: 'Apple_Terminal' }, { HOME, LITGROK_HUD_GLYPHS: 'fancy' }]) {
    assert.equal(drawsRoundCaps(env, yes), true, JSON.stringify(env));
    assert.equal(drawsRoundCaps(env, () => false), false, JSON.stringify(env));
  }
});

test('the font search reads names only, a bounded number of them, and no deeper than three folders', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-fonts-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const put = (...path) => {
    const file = join(root, ...path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, '');
  };
  const found = (name, limit) => hasIconFont({}, { folders: [join(root, name), join(root, 'missing')], limit });
  for (const [name, expected] of Object.entries({ 'JetBrainsMonoNerdFont-Regular.ttf': true, 'Hack Nerd Font Mono.otf': true, 'MesloLGS NF Regular.ttf': true, 'CaskaydiaCoveNFM-Bold.ttf': true, 'Inter-Regular.ttf': false, 'Conf.ttf': false, 'NerdFont.txt': false })) {
    const folder = `f-${name}`;
    put(folder, name);
    assert.equal(found(folder), expected, name);
  }
  put('deep', 'a', 'b', 'c', 'XNerdFont.ttf');
  assert.equal(found('deep'), true);
  put('deeper', 'a', 'b', 'c', 'd', 'XNerdFont.ttf');
  assert.equal(found('deeper'), false);
  for (let at = 0; at < 20; at += 1) put('many', `a${String(at).padStart(2, '0')}.ttf`);
  put('many', 'zNerdFont.ttf');
  assert.equal(found('many', 5), false, 'it stops at the limit');
  assert.equal(found('many'), true);
});

test('the answer about fonts is kept for a day in the HUD state folder', (t) => {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-font-answer-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const env = { HOME: join(root, 'home'), LITGROK_HUD_STATE_ROOT: join(root, 'state') };
  mkdirSync(env.HOME);
  let looks = 0;
  const look = () => {
    looks += 1;
    return true;
  };
  for (let at = 0; at < 3; at += 1) assert.equal(rememberedIconFont(look, env, NOW), true);
  assert.equal(looks, 1);
  const file = join(env.LITGROK_HUD_STATE_ROOT, 'icon-font.json');
  assert.equal(statSync(file).mode & 0o077, 0, 'only the user reads it');
  assert.deepEqual(Object.keys(JSON.parse(readFileSync(file, 'utf8'))), ['found', 'at'], 'it holds no font name');
  rememberedIconFont(look, env, NOW + 25 * 60 * 60 * 1000);
  assert.equal(looks, 2, 'a day later it looks again');
  writeFileSync(file, '{"found":"yes"}');
  utimesSync(file, NOW / 1000, NOW / 1000);
  assert.equal(rememberedIconFont(() => false, env, NOW), false, 'a broken answer is not trusted');
  assert.equal(rememberedIconFont(look, { HOME: root, LITGROK_HUD_STATE_ROOT: join(root, 'inside-home') }, NOW), true, 'an unsafe state folder still gives an answer');
});
