import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, sep } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';
import { statePath } from '../.grok/hooks/start-work-run.mjs';
import { HOOKS, SESSION, begin, current, hook, project, writePlan } from './support/run-fixture.mjs';
import { writeRun } from '../.grok/hooks/start-work-run.mjs';

// Parity row 13, run cells: helpers gate completion and a stale one is closed by its owner (S13).

let promptCount = 0;
const prompt = (fx, text, extra = {}) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `r13-${(promptCount += 1)}`, ...extra });
const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1', ...extra });
const ledger = (fx, sessionId = SESSION) => join(fx.root, '.grok', 'litgrok', 'session-ledger', `${createHash('sha256').update(sessionId).digest('hex').slice(0, 32)}.jsonl`);

// A helper lane as the ledger records it: a SubagentStart line `minutes` ago.
function helper(fx, minutes) {
  mkdirSync(join(fx.root, '.grok', 'litgrok', 'session-ledger'), { recursive: true });
  appendFileSync(ledger(fx), `${JSON.stringify({ schema: 'litgrok.session-ledger/v1', event: 'SubagentStart', sessionId: SESSION, recordedAt: new Date(Date.now() - minutes * 60000).toISOString() })}\n`);
}

function cli(fx, args, sessionId) {
  const out = [];
  const err = [];
  const code = litgrok(['start-work', 'lane-finalize', ...args], {
    cwd: fx.root,
    env: { HOME: fx.home, ...(sessionId ? { GROK_SESSION_ID: sessionId } : {}) },
    stdout: { write: (text) => out.push(text) },
    stderr: { write: (text) => err.push(text) },
  });
  return Promise.resolve(code).then((status) => ({ status, stdout: out.join(''), stderr: err.join('') }));
}

function startWithHelper(t, minutes) {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md');
  // The run began an hour ago, before the helper started.
  const state = JSON.parse(readFileSync(statePath(fx.root), 'utf8'));
  state.startedAt = new Date(Date.now() - 60 * 60000).toISOString();
  writeFileSync(statePath(fx.root), `${JSON.stringify(state, null, 1)}\n`);
  helper(fx, minutes);
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  return fx;
}

test('S13 case 1: a run with a helper still running does not complete', (t) => {
  const fx = startWithHelper(t, 1);
  assert.match(stop(fx).json.reason, /lanes are still running \(1\)/u);
  assert.equal(current(fx).status, 'active');
});

test('S13 case 2: a helper silent 31 minutes is named with the close command', (t) => {
  const fx = startWithHelper(t, 31);
  const reason = stop(fx).json.reason;
  assert.match(reason, /1 for 30\+ minutes/u);
  assert.match(reason, /litgrok start-work lane-finalize --session-id <this session id>/u);
});

test('S13 case 3: the owner closes the stale lane and the run completes', async (t) => {
  const fx = startWithHelper(t, 31);
  const closed = await cli(fx, ['--session-id', SESSION]);
  assert.equal(closed.status, 0, closed.stderr);
  assert.match(closed.stdout, /closed 1 helper lane/u);
  assert.equal(current(fx).finalizedLanes.length, 1);
  stop(fx);
  assert.equal(current(fx).status, 'completed');
});

test('S13 case 4: another session cannot close a lane; nothing changes', async (t) => {
  const fx = startWithHelper(t, 31);
  const refused = await cli(fx, ['--session-id', 'session-other']);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /only the session that owns the run/u);
  assert.equal(current(fx).finalizedLanes, undefined);
  const fromEnv = await cli(fx, [], 'session-other');
  assert.equal(fromEnv.status, 1);
  assert.equal(current(fx).status, 'active');
});

test('S13: lane-finalize with no open lane closes nothing', async (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md');
  const none = await cli(fx, ['--session-id', SESSION]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no helper lane is open/u);
});

test('S13: lane-finalize where no run exists says so and creates nothing', async (t) => {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-norun-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const fx = { root: join(base, 'empty'), home: join(base, 'home') };
  mkdirSync(fx.root, { recursive: true });
  mkdirSync(fx.home, { recursive: true });
  const none = await cli(fx, ['--session-id', SESSION]);
  assert.equal(none.status, 1);
  assert.match(none.stderr, /no start-work run exists/u);
  assert.doesNotMatch(none.stderr, /EROFS|EACCES|mkdir/u);
  assert.deepEqual(readdirSync(fx.root), []);
  assert.deepEqual(readdirSync(fx.home), []);
});

// ---- S16 park notice (weaker form: Grok Build gives a hook no channel to the user) ---------------------------------


const parkRecords = (fx) => readFileSync(ledger(fx), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)).filter((record) => record.signal === 'start-work-parked');
const shell = (fx, command) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command }, cwd: fx.root, promptId: 'turn-1' });

function card(fx, session = SESSION) {
  const result = spawnSync(process.execPath, [join(HOOKS, 'lit-status-line.mjs')], {
    cwd: fx.root,
    encoding: 'utf8',
    env: { ...process.env, HOME: fx.home, LITGROK_HUD_STATE_ROOT: fx.hud, LITGROK_HUD_COLOR: '0', COLUMNS: '160', TERM: 'xterm-256color' },
    input: `${JSON.stringify({ cwd: fx.root, workspace: { current_dir: fx.root }, session_id: session, prompt_id: 'turn-1', model: { display_name: 'Grok' } })}\n`,
  });
  return stripVTControlCharacters(result.stdout);
}

test('S16: a parked step leaves one park record, a repeat leaves none, the step stays parked, and the card says YOUR TURN once the turn ends', (t) => {
  const fx = project(t, { ask: true });
  prompt(fx, 'start-work plans/p.md', { promptId: 'turn-1' });
  const step = 'rm -rf build';
  assert.equal(shell(fx, step).status, 2);
  assert.equal(shell(fx, step).status, 2, 'the same call again');
  assert.equal(parkRecords(fx).length, 1, 'one notice per parked step');
  assert.equal(current(fx).parked.length, 1, 'the notice approves nothing');
  writePlan(fx.root, undefined, { notes: { 1: 'BLOCKED: needs rm', 2: 'BLOCKED: after row 1' } });
  stop(fx);
  assert.match(card(fx), /YOUR TURN · paused · approval needed · lit approve/u);
  assert.equal(current(fx).parked.length, 1);
});

test('a finished run tells one story: the Stop line, the card and another session\'s row say complete and none says running', (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md', { promptId: 'turn-1' });
  hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'edit_file', toolInput: { file_path: 'src/a.mjs' }, toolResult: 'ok', promptId: 'turn-1' });
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  const closing = stop(fx);
  assert.match(closing.json.reason, /is complete: every row is ticked/u);
  assert.equal(current(fx).status, 'completed');
  const own = card(fx);
  assert.match(own, /1 tool ✓ complete/u, 'one edit is one tool');
  assert.match(own, /work 2\/2 ✓/u);
  assert.doesNotMatch(own, /running|YOUR TURN/u);
  const other = card(fx, 'another-session');
  assert.match(other, /✓ work(?: · \S+)? done/u, 'the pane id shows only when the host names one');
  assert.doesNotMatch(other, /running/u);
});

// A run whose rows are all ticked, left open because the host was killed before the closing Stop (9.203).
const NEXT_PLAN = '# q\n\n## Todos\n\n- [ ] 1. Next row\n';
const other = (fx, text) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', sessionId: 'session-next', prompt: text, promptId: 'next-1' });

test('9.203: a run with every row ticked gives way to the next plan another session starts', (t) => {
  const fx = project(t);
  begin(fx);
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  writeFileSync(join(fx.root, 'plans', 'q.md'), NEXT_PLAN);
  const result = other(fx, 'start-work plans/q.md');
  assert.equal(result.json, null, 'no refusal reaches the user');
  assert.equal(current(fx).plan, 'plans/q.md');
  assert.equal(current(fx).sessionId, 'session-next');
  assert.equal(current(fx).status, 'active');
});

test('9.203: a run with an open row, or a parked step waiting for the user, still refuses the next plan', (t) => {
  const open = project(t);
  begin(open);
  writePlan(open.root, undefined, { ticked: ['1'] });
  writeFileSync(join(open.root, 'plans', 'q.md'), NEXT_PLAN);
  assert.match(other(open, 'start-work plans/q.md').json.reason, /belongs to another session/u);
  assert.equal(current(open).plan, 'plans/p.md');

  const parked = project(t);
  const run = begin(parked);
  writePlan(parked.root, undefined, { ticked: ['1', '2'] });
  writeFileSync(join(parked.root, 'plans', 'q.md'), NEXT_PLAN);
  writeRun(parked.root, { ...run, parked: [{ id: 1, command: 'rm -rf build', cwd: parked.root }] });
  assert.match(other(parked, 'start-work plans/q.md').json.reason, /belongs to another session/u);
  assert.equal(current(parked).plan, 'plans/p.md');
});

test('9.203 through the prompt hook: the same session and a new session both start the next plan, and the first tool call says the earlier run was recorded as finished', (t) => {
  for (const who of ['same', 'new']) {
    const fx = project(t);
    begin(fx);
    writePlan(fx.root, undefined, { ticked: ['1', '2'] });
    writeFileSync(join(fx.root, 'plans', 'q.md'), NEXT_PLAN);
    const session = who === 'same' ? SESSION : 'session-next';
    const result = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', sessionId: session, prompt: 'start-work plans/q.md', promptId: 'n1' });
    assert.equal(result.status, 0, result.stderr);
    assert.equal(result.json, null, who);
    assert.equal(current(fx).plan, 'plans/q.md', who);
    assert.equal(current(fx).sessionId, session, who);
    const first = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', sessionId: session, toolName: 'read_file', toolInput: { target_file: 'f.txt' }, promptId: 'n1' });
    const notice = JSON.stringify(first.json ?? first.stdout);
    assert.match(notice, /earlier run of `plans\/p\.md`/u, who);
    assert.match(notice, /recorded as finished/u, who);
    assert.match(notice, /Done-when check was not run at that moment/u, who);
  }
});

test('9.203 review X1: a run whose Done-when check failed or timed out, or whose lane is at work, is still live', (t) => {
  const refuses = (fx, prepare) => {
    const run = begin(fx);
    writePlan(fx.root, undefined, { ticked: ['1', '2'] });
    writeFileSync(join(fx.root, 'plans', 'q.md'), NEXT_PLAN);
    prepare(run);
    assert.match(other(fx, 'start-work plans/q.md').json.reason, /belongs to another session/u);
    assert.equal(current(fx).plan, 'plans/p.md');
    assert.equal(current(fx).status, 'active');
  };
  for (const status of ['fail', 'timeout']) {
    const fx = project(t);
    refuses(fx, (run) => writeRun(fx.root, { ...run, checkMemo: { fp: 'x', promptId: null, status } }));
  }
  const lane = project(t);
  refuses(lane, () => {
    mkdirSync(dirname(ledger(lane)), { recursive: true });
    const start = { schema: 'litgrok.hook-event/v1', event: 'SubagentStart', sessionId: SESSION, recordedAt: new Date().toISOString() };
    writeFileSync(ledger(lane), `${JSON.stringify(start)}\n`);
  });
  // A passing check on record, or none, still lets the next plan start.
  const passed = project(t);
  const run = begin(passed);
  writePlan(passed.root, undefined, { ticked: ['1', '2'] });
  writeFileSync(join(passed.root, 'plans', 'q.md'), NEXT_PLAN);
  writeRun(passed.root, { ...run, checkMemo: { fp: 'x', promptId: null, status: 'pass' } });
  assert.equal(other(passed, 'start-work plans/q.md').json, null);
  assert.equal(current(passed).plan, 'plans/q.md');
});

test('9.203 review X1: a start that names a plan that does not exist, or has no open row, closes nothing', (t) => {
  const fx = project(t);
  begin(fx);
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  other(fx, 'start-work plans/nosuch.md');
  assert.equal(current(fx).plan, 'plans/p.md');
  assert.equal(current(fx).status, 'active');
  writeFileSync(join(fx.root, 'plans', 'done.md'), '# d\n\n## Todos\n\n- [x] 1. Done row\n');
  other(fx, 'start-work plans/done.md');
  assert.equal(current(fx).plan, 'plans/p.md');
  assert.equal(current(fx).status, 'active');
});

// ---- S17 check-back (weaker form: Grok Build has no scheduler a hook or the model can arm) -------------------------

const checkBack = (fx) => prompt(fx, 'lit check-back');

test('S17: a typed lit check-back reports saved state without a model turn; unchanged state says so in one line', (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md');
  const first = checkBack(fx);
  assert.equal(first.json.decision, 'block', 'the report is the whole turn: the model never runs, so nothing can write');
  assert.match(first.json.reason, /start-work plans\/p\.md: 0 of 2 rows done/u);
  assert.doesNotMatch(first.json.reason, /\d{1,2}:\d{2}|\d{4}-\d{2}-\d{2}/u, 'no clock values');
  const again = checkBack(fx);
  assert.equal(again.json.decision, 'block');
  assert.match(again.json.reason, /nothing changed since the last check-back/u);
  writePlan(fx.root, undefined, { ticked: ['1'] });
  assert.match(checkBack(fx).json.reason, /1 of 2 rows done/u, 'a ticked row is new');
});

test('S17: check-back schedules nothing and records no skill plan', (t) => {
  const fx = project(t);
  checkBack(fx);
  const records = readFileSync(ledger(fx), 'utf8');
  assert.doesNotMatch(records, /skill-plan|schedule|goal-loop/u);
  assert.equal(existsSync(join(fx.root, '.grok', 'litgrok', 'goal')), false, 'no goal offered or armed');
});

// ---- R12 litgrok why ------------------------------------------------------------------------------------------------


async function why(cwd, args) {
  const out = [];
  const err = [];
  const status = await litgrok(['why', ...args], { cwd, env: { HOME: cwd }, stdout: { write: (text) => out.push(text) }, stderr: { write: (text) => err.push(text) } });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

test('R12 case 1: why names the workflow, its rule and a runner-up', async (t) => {
  const fx = project(t);
  const result = await why(fx.root, ['lit fix the flaky test and plot the results data']);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /^prompt: lit fix the flaky test/mu);
  assert.match(result.stdout, /^workflow: litwork$/mu);
  assert.match(result.stdout, /^rule: a lit prompt with no lead word is litwork$/mu);
  assert.match(result.stdout, /^runner-up: lit-scientific-visualization$/mu);
  assert.match(result.stdout, /^skill plan: litwork, lit-scientific-visualization$/mu);
  assert.match((await why(fx.root, ['lit plan the cache'])).stdout, /^workflow: lit-plan\nrule: lead word /mu);
});

test('R12 case 3: why shows at most 80 characters of the prompt, control characters blanked', async (t) => {
  const fx = project(t);
  const shown = /^prompt: (.*)$/mu.exec((await why(fx.root, [`lit \u0007${'x'.repeat(300)}`])).stdout)[1];
  assert.equal(shown.length, 80);
  assert.equal(shown.includes('\u0007'), false);
});

test('R12 case 4: why writes nothing (the project and home folders are unchanged)', async (t) => {
  const fx = project(t);
  const snapshot = (dir) => readdirSync(dir, { recursive: true }).filter((name) => name.split(sep)[0] !== '.git').map((name) => `${name}:${statSync(join(dir, name)).mtimeMs}`).sort().join('\n');
  const before = [snapshot(fx.root), snapshot(fx.home)];
  // Git's own housekeeping may come and go meanwhile.
  writeFileSync(join(fx.root, '.git', 'gc.pid'), '');
  await why(fx.root, ['lit fix the flaky test']);
  assert.deepEqual([snapshot(fx.root), snapshot(fx.home)], before);
});

test('R12 case 5: why with an empty prompt is a usage error', async (t) => {
  const fx = project(t);
  const result = await why(fx.root, ['']);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Usage: litgrok why/u);
});

// ---- T02 trigger-first descriptions ---------------------------------------------------------------------------------

const description = (id) => /^description:\s*(.*)$/mu.exec(readFileSync(join(fx13Root(), '.grok', 'skills', id, 'SKILL.md'), 'utf8'))[1];
function fx13Root() {
  return join(HOOKS, '..', '..');
}
const TRIGGERS = {
  'lit-plan': 'lit plan', 'start-work': 'start-work <plan>', 'review-work': 'lit review', 'lit-handoff': 'lit-handoff',
  litwork: 'lit <task>', debugging: '디버깅', refactor: '리팩터', 'lit-humanizer': '자연스럽게',
};

test('T02: core route skills name the words that start them; moved stubs drop the install-line tail', () => {
  for (const [id, word] of Object.entries(TRIGGERS)) assert.ok(description(id).includes(word), `${id} description names ${word}`);
  for (const id of readdirSync(join(fx13Root(), '.grok', 'skills'))) {
    const text = description(id);
    if (!text.startsWith('"Moved: ')) continue;
    assert.equal(/install/iu.test(text), false, `${id} stub drops the install-line tail`);
    assert.ok(text.length <= 180, `${id} stub description is ${text.length} characters, over 180`);
  }
});

// ---- M03 lit-handoff auto wording ------------------------------------------------------------------------------------

const autoFile = (fx) => join(fx.root, '.grok', 'litgrok', 'auto-handoff.json');

test('M03 case 1: lit-handoff auto on without a percent asks for one and changes nothing', (t) => {
  const fx = project(t);
  const asked = prompt(fx, 'lit-handoff auto on');
  assert.equal(asked.json.decision, 'block');
  assert.match(asked.json.reason, /Which percent should trigger the handoff/u);
  assert.equal(existsSync(autoFile(fx)), false);
});

test('M03: lit-handoff auto on 60, status and off answer in one block without a model turn', (t) => {
  const fx = project(t);
  assert.match(prompt(fx, 'lit-handoff auto on 60').json.reason, /Automatic handoff is ON at 60 percent/u);
  assert.equal(JSON.parse(readFileSync(autoFile(fx), 'utf8')).percent, 60);
  assert.match(prompt(fx, 'lit-handoff auto status').json.reason, /Automatic handoff: ON at 60 percent/u);
  assert.match(prompt(fx, 'lit-handoff auto off').json.reason, /Automatic handoff is OFF/u);
});

test('M03 case 5: the compact form keeps the reminder and says the host cannot start a compaction', (t) => {
  const fx = project(t);
  const reason = prompt(fx, 'lit-handoff auto on 60 compact').json.reason;
  assert.match(reason, /Automatic handoff is ON at 60 percent/u);
  assert.match(reason, /compact: a Grok Build hook cannot start a compaction/u);
});

test('M03: the lit-handoff skill names the typed wording', () => {
  const skill = readFileSync(join(fx13Root(), '.grok', 'skills', 'lit-handoff', 'SKILL.md'), 'utf8');
  assert.ok(skill.includes('lit-handoff auto on <percent>'));
});

// ---- M05 a helper's compaction is not the main session's (weaker form: the helper mark Grok sends on Stop) --------

const handoffDir = (fx) => join(fx.root, '.grok', 'litgrok', 'handoff');
const ledgerKey = createHash('sha256').update(SESSION).digest('hex').slice(0, 32);
const compact = (fx, name, extra = {}) => hook(fx, name, { hookEventName: name === 'pre-compact' ? 'PreCompact' : 'PostCompact', trigger: 'manual', ...extra });

test('M05 case 4: a helper compaction writes no packet and arms no reload; the main one still does', (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md');
  assert.equal(compact(fx, 'pre-compact', { subagentType: 'general-purpose' }).status, 0);
  assert.equal(existsSync(join(handoffDir(fx), `${ledgerKey}.md`)), false, 'no main-session packet from a helper');
  assert.equal(compact(fx, 'pre-compact').status, 0);
  const packet = readFileSync(join(handoffDir(fx), `${ledgerKey}.md`), 'utf8');
  assert.equal(compact(fx, 'pre-compact', { agentId: 'helper-1' }).status, 0);
  assert.equal(readFileSync(join(handoffDir(fx), `${ledgerKey}.md`), 'utf8'), packet, 'the main packet is unchanged');
  compact(fx, 'post-compact', { subagentType: 'general-purpose' });
  assert.equal(existsSync(join(handoffDir(fx), `${ledgerKey}.reload`)), false, 'a helper compaction arms nothing');
  compact(fx, 'post-compact');
  assert.equal(existsSync(join(handoffDir(fx), `${ledgerKey}.reload`)), true);
});

test('M05: a helper tool call does not claim the main session reload', (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md');
  compact(fx, 'pre-compact');
  compact(fx, 'post-compact');
  const read = (extra) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' }, ...extra });
  assert.doesNotMatch(read({ subagentType: 'explore' }).stdout, /LitGrok saved this handoff/u);
  assert.match(read({}).stdout, /LitGrok saved this handoff/u);
});

// ---- M06 context-pressure notice from the host's own records ----------------------------------------------------------

const PRESSURE = /Before any edit, reread the handoff \(\.handoff\/HANDOFF\.md or HANDOFF\.md\), the active plan and the run ledger/u;
const toolCall = (fx) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } });

test('M06 cases 1 and 3: after a host compaction (in the reload) or a failed turn, the next tool call carries the reread line once', (t) => {
  const fx = project(t);
  prompt(fx, 'lit fix the footer');
  hook(fx, 'pre-compact', { hookEventName: 'PreCompact', trigger: 'auto' });
  hook(fx, 'post-compact', { hookEventName: 'PostCompact', trigger: 'auto' });
  assert.match(toolCall(fx).stdout, PRESSURE, 'the compaction reload carries the line');
  assert.doesNotMatch(toolCall(fx).stdout, PRESSURE, 'once per host record');
  hook(fx, 'stop-failure', { hookEventName: 'StopFailure' });
  assert.match(toolCall(fx).stdout, PRESSURE);
});

test('M06 case 2: a prompt that only says "context limit" raises no notice', (t) => {
  const fx = project(t);
  prompt(fx, 'we hit the context limit yesterday, the conversation was compacted');
  assert.doesNotMatch(toolCall(fx).stdout, PRESSURE);
});

test('M06: a helper compaction raises no notice in the main session', (t) => {
  const fx = project(t);
  prompt(fx, 'lit fix the footer');
  hook(fx, 'post-compact', { hookEventName: 'PostCompact', trigger: 'auto', subagentType: 'explore' });
  assert.doesNotMatch(toolCall(fx).stdout, PRESSURE);
});
