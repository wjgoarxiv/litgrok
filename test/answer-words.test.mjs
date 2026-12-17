import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { readGoalOwner } from '../.grok/hooks/lit-goal.mjs';
import { proposeGoal } from '../.grok/skills/lit-plan/scripts/goal-propose.mjs';
import { readRun, writeRun } from '../.grok/hooks/start-work-run.mjs';
import { pinAskMode } from './support/ask-mode.mjs';

// The answer words the user types to a waiting question or a start-work run: `go`, `lit approve`, `lit deny` and
// `lit cancel`. Each case drives the shipped hook scripts as Grok Build would (stdin event, GROK_* environment).

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const SESSION = 'session-answers';
const GIT_TAG = 'git ta' + 'g';

function plan(folder, name = 'p.md', rows = ['First row', 'Second row'], notes = {}) {
  mkdirSync(join(folder, 'plans'), { recursive: true });
  const todo = rows.map((title, index) => (notes[index + 1] ? `- [ ] ${index + 1}. ${title}\n  ${notes[index + 1]}` : `- [ ] ${index + 1}. ${title}`));
  writeFileSync(join(folder, 'plans', name), `# p\n\n## Todos\n\n${todo.join('\n')}\n\n## Done when\n\n- check: \`node check.mjs\`\n`);
}

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-answers-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [root, home, join(root, 'src')]) mkdirSync(path, { recursive: true });
  pinAskMode(home);
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: root });
  writeFileSync(join(root, 'ok.mjs'), 'process.stdout.write("ok\\n");\n');
  writeFileSync(join(root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'src', 'a.mjs'), 'export const a = 1;\n');
  plan(root);
  return { base, root, home, hud: join(base, 'hud', 'state') };
}

function hook(fx, name, event, env = {}) {
  const full = { sessionId: SESSION, cwd: fx.root, workspaceRoot: fx.root, ...event };
  const result = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    cwd: full.workspaceRoot,
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: fx.home,
      LITGROK_HUD_STATE_ROOT: fx.hud,
      GROK_HOOK_EVENT: full.hookEventName,
      GROK_HOOK_NAME: name,
      GROK_SESSION_ID: full.sessionId,
      GROK_WORKSPACE_ROOT: full.workspaceRoot,
      ...env,
    },
    input: `${JSON.stringify(full)}\n`,
  });
  const json = result.stdout.trim() ? JSON.parse(result.stdout.trim().split('\n').at(-1)) : null;
  return { ...result, json };
}

let promptCount = 0;
const prompt = (fx, text, extra = {}) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `p-${(promptCount += 1)}`, ...extra });
const shell = (fx, command, extra = {}) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command }, ...extra });
const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1', ...extra });
const run = (fx, root = fx.root) => readRun(root);
const answerFile = (fx) => readFileSync(join(fx.root, '.grok', 'litgrok', 'start-work', 'answer.md'), 'utf8');
const consentFile = (folder) => join(folder, '.grok', 'litgrok', 'goal', 'consent.json');
const ask = (folder, planArg = 'plans/p.md') => proposeGoal({ cwd: folder, planArg, run: () => ({ status: 1 }) });
const blocked = (fx) => plan(fx.root, 'p.md', ['First row', 'Second row'], { 1: 'BLOCKED: needs a decision', 2: 'BLOCKED: after row 1' });

function startRun(fx) {
  assert.equal(prompt(fx, 'start-work plans/p.md').stdout, '');
  assert.equal(run(fx)?.status, 'active');
}

// ---- go -----------------------------------------------------------------------------------------------

test('go answers the waiting plan question exactly as yes does: the run starts and the question is used up', (t) => {
  for (const word of ['go', 'Go.', 'lit go', 'ㄱㄱ', '진행']) {
    const fx = project(t);
    ask(fx.root);
    const result = prompt(fx, word);
    assert.equal(result.stdout, '', `${word}: an allowing prompt hook writes no stdout`);
    assert.equal(run(fx)?.status, 'active', `${word} starts the run`);
    assert.equal(run(fx).plan, 'plans/p.md');
    assert.equal(readGoalOwner(fx.root)?.plan, 'plans/p.md', `${word} records the approval as yes does`);
    assert.equal(readGoalOwner(fx.root).condition, null, 'go never arms the goal; only yes goal does');
    assert.equal(existsSync(consentFile(fx.root)), false, 'the question is answered');
    assert.match(stop(fx).json.reason, /the user approved plans\/p\.md with yes\. Load the start-work skill/u);
  }
});

test('go answers a question asked 90 minutes ago; one asked 121 minutes ago starts nothing', (t) => {
  const late = project(t);
  proposeGoal({ cwd: late.root, planArg: 'plans/p.md', run: () => ({ status: 1 }), now: Date.now() - 90 * 60_000 });
  prompt(late, 'go');
  assert.equal(run(late)?.status, 'active', 'a go 90 minutes after the question still starts the run');
  const stale = project(t);
  proposeGoal({ cwd: stale.root, planArg: 'plans/p.md', run: () => ({ status: 1 }), now: Date.now() - 121 * 60_000 });
  prompt(stale, 'go');
  assert.equal(run(stale), null, 'a question older than 2 hours is not answered');
});

test('go finds the question a nested folder asked, and starts that plan from the project', (t) => {
  const fx = project(t);
  const nested = join(fx.root, 'nested');
  mkdirSync(nested);
  plan(nested, 'q.md');
  assert.ok(ask(nested, 'plans/q.md').consent, 'the question was asked from the nested folder');
  prompt(fx, 'go', { cwd: nested });
  assert.equal(run(fx)?.status, 'active', 'the run starts in the project, where the guard reads it');
  assert.equal(run(fx).plan, 'nested/plans/q.md');
  assert.equal(existsSync(consentFile(nested)), false);
});

test('go after the shell moved into a nested folder still answers the project question', (t) => {
  const fx = project(t);
  mkdirSync(join(fx.root, 'nested'));
  ask(fx.root);
  prompt(fx, 'go', { cwd: join(fx.root, 'nested') });
  assert.equal(run(fx)?.status, 'active');
  assert.equal(run(fx).plan, 'plans/p.md');
});

test('a refused go or yes keeps the question, so the same word works once the reason is gone', (t) => {
  const fx = project(t);
  assert.equal(hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', sessionId: 'session-other', prompt: 'start-work plans/p.md' }).status, 0);
  assert.equal(run(fx).sessionId, 'session-other');
  ask(fx.root);
  for (const word of ['go', 'yes']) {
    prompt(fx, word);
    assert.equal(run(fx).sessionId, 'session-other', `${word} takes over no run`);
    assert.equal(existsSync(consentFile(fx.root)), true, `${word}: a refused start keeps the question`);
  }
  const other = run(fx);
  other.status = 'completed';
  writeRun(fx.root, other);
  hook(fx, 'stop', { hookEventName: 'Stop', sessionId: 'session-other', reason: 'end_turn', stopHookActive: false, promptId: 'other-turn' });
  prompt(fx, 'go');
  assert.equal(run(fx).sessionId, SESSION, 'the same go starts it now');
  assert.equal(run(fx).status, 'active');
});

test('go with nothing waiting starts nothing and hands the model one line naming the plan to type', (t) => {
  const fx = project(t);
  const result = prompt(fx, 'go');
  assert.equal(result.stdout, '', 'go is not blocked: it may answer a question of the model');
  assert.equal(run(fx), null, 'nothing starts without an approval');
  const context = shell(fx, 'cat src/a.mjs').json.hookSpecificOutput.additionalContext;
  assert.match(context, /LitGrok go: no plan is waiting for approval in this session; type `start-work plans\/p\.md` to start it\./u);
  assert.match(context, /If `go` answers a question you asked in your last reply, carry on with that/u);
  assert.equal(shell(fx, 'cat src/a.mjs').stdout, '', 'it is carried once');

  const quiet = project(t);
  prompt(quiet, 'go');
  assert.match(stop(quiet).json.reason, /LitGrok go: no plan is waiting for approval in this session; type `start-work plans\/p\.md` to start it\./u, 'with no tool call the turn end carries it');
  assert.equal(stop(quiet, { stopHookActive: true }).stdout, '', 'once');

  const next = project(t);
  prompt(next, 'go');
  prompt(next, 'something else');
  assert.equal(shell(next, 'cat src/a.mjs').stdout, '', 'a later prompt drops the hint unread');
});

test('go during this session\'s own run is the user saying carry on: no hint', (t) => {
  const fx = project(t);
  startRun(fx);
  prompt(fx, 'go');
  const context = shell(fx, 'cat src/a.mjs').json?.hookSpecificOutput?.additionalContext ?? '';
  assert.doesNotMatch(context, /LitGrok go:/u);
});

// ---- lit approve ----------------------------------------------------------------------------------------

test('lit approve shows the list newest first and runs it in the order the steps were parked', (t) => {
  const fx = project(t);
  startRun(fx);
  for (const name of ['b0', 'b1', 'b2']) shell(fx, `touch ok.mjs ${name}.txt`);
  blocked(fx);
  const numbered = stop(fx).json.reason.split('\n').filter((line) => /^\d+\. \[/u.test(line));
  assert.deepEqual(numbered, ['1. [B] `touch ok.mjs b2.txt`', '2. [B] `touch ok.mjs b1.txt`', '3. [B] `touch ok.mjs b0.txt`']);
  prompt(fx, 'lit approve');
  const ran = answerFile(fx).split('\n').filter((line) => /^\d+\. ran:/u.test(line));
  assert.deepEqual(ran, ['3. ran: `touch ok.mjs b0.txt`.', '2. ran: `touch ok.mjs b1.txt`.', '1. ran: `touch ok.mjs b2.txt`.'], 'bottom up: oldest first');
});

test('lit approve runs nothing when a step was parked after the list the user answered', (t) => {
  const fx = project(t);
  startRun(fx);
  shell(fx, 'touch ok.mjs shown.txt');
  blocked(fx);
  stop(fx);
  shell(fx, 'touch ok.mjs later.txt');
  prompt(fx, 'lit approve');
  assert.equal(existsSync(join(fx.root, 'shown.txt')), false, 'the shown step did not run either');
  assert.equal(existsSync(join(fx.root, 'later.txt')), false);
  assert.equal(run(fx).parked.length, 2);
  assert.match(answerFile(fx), /ran nothing: 1 \[B\] step was parked after the list you answered \(`touch ok\.mjs later\.txt`\)/u);
  const next = stop(fx, { promptId: 'turn-2' }).json.reason;
  assert.match(next, /`touch ok\.mjs later\.txt`/u, 'the next list shows the queue as it is now');
  prompt(fx, 'lit approve');
  assert.equal(existsSync(join(fx.root, 'shown.txt')), true);
  assert.equal(existsSync(join(fx.root, 'later.txt')), true);
});

test('lit approve drops a step whose named file changed since it was parked, and names it', (t) => {
  const fx = project(t);
  startRun(fx);
  shell(fx, 'touch ok.mjs kept.txt');
  shell(fx, 'touch src/a.mjs stale.txt');
  blocked(fx);
  stop(fx);
  writeFileSync(join(fx.root, 'src', 'a.mjs'), 'export const a = 2; // changed after parking\n');
  prompt(fx, 'lit approve');
  assert.equal(existsSync(join(fx.root, 'kept.txt')), true);
  assert.equal(existsSync(join(fx.root, 'stale.txt')), false, 'a stale step never runs');
  assert.deepEqual(run(fx).parked, [], 'the stale step is dropped, not kept');
  assert.match(answerFile(fx), /dropped 1 stale step, not run, because a file it names changed after it was parked: `touch src\/a\.mjs stale\.txt` \(`src\/a\.mjs`\)/u);
});

test('lit approve x drops a stale [X] step too', (t) => {
  const fx = project(t);
  startRun(fx);
  shell(fx, 'node ok.mjs --write marker && touch x-ran.txt');
  blocked(fx);
  stop(fx);
  writeFileSync(join(fx.root, 'ok.mjs'), 'process.stdout.write("changed\\n");\n');
  prompt(fx, 'lit approve x');
  assert.equal(existsSync(join(fx.root, 'x-ran.txt')), false);
  assert.match(answerFile(fx), /dropped 1 stale step/u);
});

// ---- lit deny -------------------------------------------------------------------------------------------

test('lit deny says how many steps it cleared, and says so when nothing was parked', (t) => {
  const fx = project(t);
  startRun(fx);
  shell(fx, 'touch ok.mjs one.txt');
  shell(fx, `${GIT_TAG} v1`);
  prompt(fx, 'lit deny');
  assert.match(answerFile(fx), /Cleared 2 parked steps with `lit deny`; none ran/u);
  assert.equal(run(fx).snapshot, null);

  const idle = project(t);
  const result = prompt(idle, 'lit deny');
  assert.equal(result.json?.decision, 'block', 'the user sees the line itself');
  assert.match(result.json.reason, /^LitGrok start-work: no run of this session is open, so `lit deny` cleared 0 parked steps\.$/u);
});

test('lit approve with no run open starts nothing and says nothing is parked', (t) => {
  for (const word of ['lit approve', 'lit approve x']) {
    const idle = project(t);
    const result = prompt(idle, word);
    assert.equal(result.json?.decision, 'block', `${word}: the user sees the line itself, and the model gets no objective`);
    assert.equal(result.json.reason, `LitGrok start-work: no run of this session is open, so \`${word}\` ran nothing; no step is parked.`);
    assert.equal(existsSync(join(idle.root, '.grok/litgrok/goal/consent.json')), false, `${word} records no goal question`);
    assert.equal(existsSync(join(idle.root, '.grok/litgrok/start-work/run.json')), false, `${word} starts no run`);
  }
});

// ---- lit cancel -----------------------------------------------------------------------------------------

test('cancel closes the run, lifts the guard, clears the inbox and says in one line what it closed', (t) => {
  const fx = project(t);
  startRun(fx);
  shell(fx, 'touch ok.mjs parked.txt');
  const result = prompt(fx, 'lit cancel');
  assert.equal(result.json?.decision, 'block', 'the one line reaches the user and starts no other work');
  assert.match(result.json.reason, /^LitGrok start-work cancelled the run of `plans\/p\.md`: its guard is off and 1 parked step was cleared, none ran\.$/u);
  assert.equal(run(fx).status, 'cancelled');
  assert.deepEqual(run(fx).parked, []);
  assert.equal(shell(fx, `${GIT_TAG} v9`).status, 0, 'the guard is off on the next call');
  assert.equal(stop(fx).stdout, '');
});

test('cancel from a Grok session opened in a nested folder finds the run above it, and refuses it while its owner is live', (t) => {
  const fx = project(t);
  startRun(fx);
  const nested = join(fx.root, 'nested');
  mkdirSync(nested);
  const result = prompt(fx, 'lit cancel', { workspaceRoot: nested, cwd: nested, sessionId: 'session-nested' });
  assert.equal(result.json?.decision, 'block');
  assert.match(result.json.reason, /^LitGrok start-work: the run of `plans\/p\.md` belongs to another session \(last activity just now\)\. This session may read; .*idle for 2 hours/u);
  assert.equal(run(fx).status, 'active');
  // The owner's own cancel still closes it.
  assert.match(prompt(fx, 'lit cancel').json.reason, /cancelled the run of `plans\/p\.md`/u);
  assert.equal(run(fx).status, 'cancelled');
});

test('cancel from another session closes the project run and its goal record only once the owner session ended', (t) => {
  const fx = project(t);
  ask(fx.root);
  prompt(fx, 'yes goal');
  assert.equal(run(fx)?.status, 'active');
  const refused = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', sessionId: 'session-new', prompt: 'lit cancel' });
  assert.match(refused.json.reason, /belongs to another session/u);
  assert.equal(run(fx).status, 'active', 'a live owner keeps its run');
  assert.equal(readGoalOwner(fx.root).closed, undefined, 'and its goal record');
  hook(fx, 'session-end', { hookEventName: 'SessionEnd' });
  const result = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', sessionId: 'session-new', prompt: 'lit cancel' });
  assert.match(result.json.reason, /cancelled the run of `plans\/p\.md` \(another session's run\)/u);
  assert.match(result.json.reason, /LitGrok goal \[lit:[0-9a-f]{8}\] is closed; if you pasted its \/goal line, type \/goal clear too\./u);
  assert.equal(run(fx).status, 'cancelled');
  assert.ok(readGoalOwner(fx.root).closed, 'the goal record closes with the run');
});

test('cancel with no run says where it looked and closes nothing', (t) => {
  const fx = project(t);
  const result = prompt(fx, 'lit cancel');
  assert.equal(result.json?.decision, 'block');
  assert.equal(result.json.reason, `LitGrok start-work: no run is open in this project (looked in ${fx.root} and the folders above it), so nothing was closed.`);
});
