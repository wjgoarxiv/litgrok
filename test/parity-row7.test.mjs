import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { readRun, statePath } from '../.grok/hooks/start-work-run.mjs';
import { pinAskMode } from './support/ask-mode.mjs';

// Run, goal and suggestion behaviour that drifted from the family contract (parity row 7). Every case drives the
// shipped hook scripts as Grok Build would: stdin event, GROK_* environment, a throwaway project and HOME.

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const SESSION = 'session-row7';

function writePlan(root, rows, { check = 'node check.mjs', extra = '', ticked = [], notes = {} } = {}) {
  const todo = rows.map((title, index) => {
    const id = String(index + 1);
    const row = `- [${ticked.includes(id) ? 'x' : ' '}] ${id}. ${title}`;
    return notes[id] ? `${row}\n  ${notes[id]}` : row;
  });
  const done = check === null ? '' : `\n## Done when\n\n- check: \`${check}\`\n`;
  writeFileSync(join(root, 'plans', 'p.md'), `# p\n\n${extra}\n## Todos\n\n${todo.join('\n')}\n${done}`);
}

function project(t, { ask = false, check, extra = '' } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-row7-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  const outside = join(base, 'outside');
  for (const path of [root, home, outside, join(root, 'src'), join(root, 'plans')]) mkdirSync(path, { recursive: true });
  if (ask) pinAskMode(home);
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  writeFileSync(join(root, 'src', 'a.mjs'), 'export const a = 1;\n');
  writeFileSync(join(root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({ name: 'r7', scripts: { test: 'node check.mjs' } })}\n`);
  spawnSync('git', ['add', '-A'], { cwd: root });
  spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base'], { cwd: root });
  writePlan(root, ['First row', 'Second row'], { check, extra });
  return { base, root, home, outside, hud: join(base, 'hud', 'state') };
}

function hook(fx, name, event, env = {}) {
  const full = { sessionId: SESSION, cwd: fx.root, workspaceRoot: fx.root, ...event };
  const result = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    cwd: fx.root,
    encoding: 'utf8',
    env: { ...process.env, HOME: fx.home, LITGROK_HUD_STATE_ROOT: fx.hud, GROK_HOOK_EVENT: full.hookEventName, GROK_HOOK_NAME: name, GROK_SESSION_ID: full.sessionId, GROK_WORKSPACE_ROOT: full.workspaceRoot, ...env },
    input: `${JSON.stringify(full)}\n`,
  });
  const json = result.stdout.trim() ? JSON.parse(result.stdout.trim().split('\n').at(-1)) : null;
  return { ...result, json };
}

let promptCount = 0;
const prompt = (fx, text, extra = {}) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `r7-${(promptCount += 1)}`, ...extra });
const shell = (fx, command, extra = {}) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command }, cwd: fx.root, ...extra });
const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1', ...extra });

function start(fx) {
  const result = prompt(fx, 'start-work plans/p.md');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(readRun(fx.root)?.status, 'active');
}

// ---- S09 ----------------------------------------------------------------------------------------

const CREDENTIAL_PRINTERS = ['gh auth token', 'gh auth status --show-token', 'git credential fill', 'git var -l', 'printenv', 'printenv GITHUB_TOKEN', 'env', 'cat ~/.netrc', 'cat ~/.git-credentials',
  'git config --list', 'git config -l', 'set', 'export -p', 'declare -x'];

test('S09 a command that prints a credential is refused in zero-touch and in ask mode, and lit approve x never runs one', (t) => {
  for (const ask of [false, true]) {
    const fx = project(t, { ask });
    start(fx);
    assert.equal(readRun(fx.root).autonomy, ask ? 'ask' : 'zero-touch');
    const ran = CREDENTIAL_PRINTERS.filter((command) => shell(fx, command).status !== 2);
    assert.deepEqual(ran, [], ask ? 'ask' : 'zero-touch');
    const run = readRun(fx.root);
    assert.deepEqual(run.parked.filter((step) => CREDENTIAL_PRINTERS.includes(step.command)).map((step) => step.command), [], 'nothing is parked for a later lit approve x');
    writePlan(fx.root, ['First row', 'Second row'], { notes: { 1: 'BLOCKED: needs a decision', 2: 'BLOCKED: after row 1' } });
    stop(fx);
    prompt(fx, 'lit approve x');
    prompt(fx, 'lit approve');
    for (const command of CREDENTIAL_PRINTERS) assert.ok(!(readRun(fx.root)?.parked ?? []).some((step) => step.command === command && step.ran), command);
  }
});

// ---- S11 ----------------------------------------------------------------------------------------

test('S11 a Done-when check LitGrok cannot run is handed to the model once, then the run closes saying it was not run', (t) => {
  for (const ask of [false, true]) {
    const fx = project(t, { ask, check: 'bash verify.sh' });
    start(fx);
    writePlan(fx.root, ['First row', 'Second row'], { check: 'bash verify.sh', ticked: ['1', '2'] });
    const first = stop(fx);
    assert.equal(first.json?.decision, 'block');
    assert.match(first.json.reason, /run it yourself/u);
    assert.equal(readRun(fx.root).status, 'active');
    const second = stop(fx, { stopHookActive: true });
    assert.equal(second.json?.decision, 'block', ask ? 'ask' : 'zero-touch');
    assert.match(second.json.reason, /complete: every row is ticked; its Done-when check `bash verify.sh` is not one LitGrok runs, so it was not run\./u);
    assert.doesNotMatch(second.json.reason, /did not pass/u);
    assert.equal(readRun(fx.root).status, 'completed');
    assert.equal(stop(fx, { stopHookActive: true }).stdout, '', 'a closed run stays quiet');
  }
});

// ---- R08 ----------------------------------------------------------------------------------------

function goalProject(t) {
  const fx = project(t);
  writeFileSync(join(fx.root, 'package.json'), `${JSON.stringify({ name: 'r7', scripts: { test: 'node -e "process.exit(1)"' } })}\n`);
  return fx;
}
const toldOnFirstCall = (fx) => shell(fx, 'ls').json?.hookSpecificOutput?.additionalContext ?? '';

test('R08 a read-only lit request (explain, review, research, plan, a question) gets no goal question; lit fix the bug still does', (t) => {
  const readOnly = ['lit explain how the login redirect works', 'lit review the login module', 'lit research how other tools cache tokens',
    'lit plan the login rewrite', 'lit what does the login redirect do?', 'lit summarize the auth flow', 'lit 로그인 리다이렉트가 어떻게 동작하는지 설명해줘'];
  for (const text of readOnly) {
    const fx = goalProject(t);
    prompt(fx, text);
    assert.doesNotMatch(toldOnFirstCall(fx), /goal question/u, text);
  }
  const fx = goalProject(t);
  prompt(fx, 'lit fix the bug in the login redirect');
  assert.match(toldOnFirstCall(fx), /LitGrok goal question/u);
});

// ---- R09, R01 -----------------------------------------------------------------------------------

test('R09 one alias alone (lit +debug ...) makes a plan whose first tool call carries that skill\'s core', (t) => {
  for (const [text, id] of [['lit +debug the login hangs', 'debugging'], ['lit +refactor split the parser', 'refactor']]) {
    const fx = project(t);
    prompt(fx, text);
    const told = toldOnFirstCall(fx);
    assert.match(told, new RegExp(`Skill plan: 1 ${id} \\(lead\\)`, 'u'), text);
    assert.match(told, new RegExp(`Core of ${id}:`, 'u'), text);
  }
});

test('R01 plain words reach the debugging, refactor, structural-search and lit-humanizer cores', (t) => {
  for (const [text, id] of [['lit find out why the upload hangs', 'debugging'], ['lit 로그인이 왜 계속 실패하는지 원인 찾아줘', 'debugging'],
    ['lit refactor the parser without changing behavior', 'refactor'], ['lit 파서 리팩터링해줘', 'refactor'],
    ['lit rename every call with an ast-grep rewrite', 'structural-search'], ['lit make this changelog sound less like AI', 'lit-humanizer'],
    ['lit 이 안내문 자연스럽게 다듬어줘', 'lit-humanizer']]) {
    const fx = project(t);
    prompt(fx, text);
    const told = toldOnFirstCall(fx);
    assert.match(told, new RegExp(`Skill plan: 1 litwork \\(lead\\) → 2 ${id}`, 'u'), text);
    assert.match(told, new RegExp(`Core of ${id}:`, 'u'), text);
  }
  const fx = project(t);
  prompt(fx, 'lit 이 버그 고쳐줘');
  assert.doesNotMatch(toldOnFirstCall(fx), /Skill plan:/u, 'a plain fix keeps no plan');
});

// ---- R04, R05 -----------------------------------------------------------------------------------

test('R04 and R05 the always-on rule carries no fixed skill catalog, and a plain prompt that matches no rule gets nothing', (t) => {
  const rule = readFileSync(join(PRODUCT_ROOT, '.grok', 'rules', '00-litgrok.md'), 'utf8');
  assert.doesNotMatch(rule, /Skills that often fit a prompt without `lit`/u);
  assert.doesNotMatch(rule, /Offer the fitting ones plus "none"/u);
  for (const text of ['fix the failing date parser', 'this code has a bug, debug it', '이 문장 좀 다듬어줘']) {
    const fx = project(t);
    prompt(fx, text);
    assert.equal(toldOnFirstCall(fx), '', text);
  }
});

// ---- Q08 ----------------------------------------------------------------------------------------

test('Q08 a planning turn may end on an interview question, but an approval question for a plan never saved is blocked', (t) => {
  const asked = project(t);
  rmSync(join(asked.root, 'plans', 'p.md'));
  prompt(asked, 'lit plan the cache rewrite');
  assert.equal(stop(asked, { lastAssistantMessage: 'Which caches should the rewrite cover?' }).json, null, 'an interview question passes');

  for (const last of ['Plan ready.\n\nApprove plan and start work?', 'Shall I write the plan file and proceed?', 'Should I go ahead and start work?', '이 계획으로 진행할까요?', '계획을 승인하시겠어요?']) {
    const fx = project(t);
    rmSync(join(fx.root, 'plans', 'p.md'));
    prompt(fx, 'lit plan the cache rewrite');
    const result = stop(fx, { lastAssistantMessage: last });
    assert.equal(result.json?.decision, 'block', last);
    assert.match(result.json.reason, /lit-plan must persist plans\/<slug>\.md/u, last);
  }
});

// ---- M02 ----------------------------------------------------------------------------------------

test('M02 the compaction note takes its current row from the run\'s own plan, skips BLOCKED rows and names a fresh HANDOFF.md first', (t) => {
  const fx = project(t);
  writePlan(fx.root, ['First row', 'Second row'], { notes: { 1: 'BLOCKED: needs the API key' } });
  start(fx);
  // A newer plan that is not the run's plan.
  writeFileSync(join(fx.root, 'plans', 'z-other.md'), '# other\n\n## Todos\n\n- [ ] 1. Other plan row\n');
  mkdirSync(join(fx.root, '.handoff'));
  writeFileSync(join(fx.root, '.handoff', 'HANDOFF.md'), '# Handoff\n\nWritten just now.\n');
  hook(fx, 'pre-compact', { hookEventName: 'PreCompact', trigger: 'manual' });
  hook(fx, 'post-compact', { hookEventName: 'PostCompact', trigger: 'manual' });
  const told = toldOnFirstCall(fx);
  assert.match(told, /Current row: 2\. Second row/u);
  assert.doesNotMatch(told, /Other plan row/u);
  assert.match(told, /Plan: 0 of 2 rows done in plans\/p\.md/u);
  assert.match(told, /Blocked: 1\. First row/u);
  const handoffAt = told.indexOf('.handoff/HANDOFF.md');
  assert.ok(handoffAt >= 0 && handoffAt < told.indexOf('```text'), 'the fresh HANDOFF.md is named before the note');
});

// ---- S14 ----------------------------------------------------------------------------------------

const edit = (fx, path) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'write_file', toolInput: { file_path: path, content: 'x' }, cwd: fx.root });

test('S14 a Scope roots line grants its outside folder for the actions it names, and nothing else', (t) => {
  const fx = project(t);
  const other = join(fx.base, 'other');
  mkdirSync(other);
  writeFileSync(join(fx.outside, 'in.txt'), 'in\n');
  writeFileSync(join(other, 'in.txt'), 'in\n');
  writePlan(fx.root, ['First row', 'Second row'], { extra: `Scope roots: ${fx.outside} (read, write)\nScope roots: ${other} (read)\n` });
  start(fx);
  assert.equal(shell(fx, `touch ${join(fx.outside, 'made.txt')}`).status, 0, 'a write inside a write grant runs');
  assert.equal(edit(fx, join(fx.outside, 'edited.txt')).status, 0, 'an edit inside a write grant runs');
  assert.equal(shell(fx, `cat ${join(other, 'in.txt')}`).status, 0, 'a read inside a read grant runs');
  assert.equal(shell(fx, `touch ${join(other, 'made.txt')}`).status, 2, 'a read grant gives no write');
  assert.equal(edit(fx, join(other, 'edited.txt')).status, 2, 'a read grant gives no edit');

  const asking = project(t, { ask: true });
  writePlan(asking.root, ['First row', 'Second row'], { extra: `Scope roots: ${asking.outside} (read)\n` });
  writeFileSync(join(asking.outside, 'in.txt'), 'in\n');
  start(asking);
  assert.equal(shell(asking, `cat ${join(asking.outside, 'in.txt')}`).status, 0, 'ask mode: a read inside a read grant runs unparked');
  assert.equal(readRun(asking.root).parked.length, 0);
});

test('S09 follow-up: the whole Git configuration and the shell\'s variable listings are refused in both modes and never parked', (t) => {
  for (const ask of [false, true]) {
    const fx = project(t, { ask });
    start(fx);
    const listings = ['git config --list', 'git config -l', 'git -C . config --list', 'set', 'export -p', 'export', 'declare -x', 'declare -p', 'typeset -x'];
    assert.deepEqual(listings.filter((command) => shell(fx, command).status !== 2), [], ask ? 'ask' : 'zero-touch');
    assert.deepEqual(readRun(fx.root).parked.map((step) => step.command).filter((command) => listings.includes(command)), []);
  }
});

// ---- S15 ----------------------------------------------------------------------------------------

const OTHER = 'session-row7-watcher';
const asOther = (event) => ({ sessionId: OTHER, ...event });
const otherShell = (fx, command) => hook(fx, 'pre-tool-use', asOther({ hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command }, cwd: fx.root }));
const otherEdit = (fx, path) => hook(fx, 'pre-tool-use', asOther({ hookEventName: 'PreToolUse', toolName: 'write_file', toolInput: { file_path: path, content: 'x' }, cwd: fx.root }));
const otherPrompt = (fx, text) => hook(fx, 'user-prompt-submit', asOther({ hookEventName: 'UserPromptSubmit', prompt: text, promptId: `r7-other-${(promptCount += 1)}` }));
// The owner's last activity moved into the past: the run state and any liveness record of the owner.
function idle(fx, ms) {
  const run = JSON.parse(readFileSync(statePath(fx.root), 'utf8'));
  const then = new Date(Date.now() - ms).toISOString();
  run.updatedAt = then;
  writeFileSync(statePath(fx.root), `${JSON.stringify(run, null, 1)}\n`);
  const liveness = join(fx.root, '.grok', 'litgrok', 'liveness');
  if (existsSync(liveness)) rmSync(liveness, { recursive: true, force: true });
}

test('S15 case 1: another session\'s edit, write or run during a live run is refused, naming the owner\'s last activity and the 2-hour rule', (t) => {
  const fx = project(t);
  start(fx);
  for (const result of [otherEdit(fx, join(fx.root, 'src', 'a.mjs')), otherShell(fx, 'touch src/b.mjs'), otherShell(fx, 'node check.mjs'), otherShell(fx, 'git pu' + 'sh')]) {
    assert.equal(result.status, 2);
    assert.match(result.json.reason, /belongs to another session \(last activity (?:just now|\d+ min(?:utes?)? ago)\)/u);
    assert.match(result.json.reason, /This session may read/u);
    assert.match(result.json.reason, /idle for 2 hours/u);
  }
  assert.equal(existsSync(join(fx.root, 'src', 'b.mjs')), false);
  const cancel = otherPrompt(fx, 'lit cancel');
  assert.equal(cancel.json?.decision, 'block');
  assert.match(cancel.json.reason, /belongs to another session/u);
  assert.equal(readRun(fx.root).status, 'active', 'a watching session cannot cancel a live run');
});

test('S15 case 2: another session may read during a live run', (t) => {
  const fx = project(t);
  start(fx);
  for (const command of ['cat src/a.mjs', 'ls src', 'git status', 'grep -rn a src']) assert.equal(otherShell(fx, command).status, 0, command);
});

test('S15 case 3: an owner idle 30 minutes is still live; a start from another session is refused with one sentence', (t) => {
  const fx = project(t);
  start(fx);
  idle(fx, 30 * 60 * 1000);
  const result = otherPrompt(fx, 'start-work plans/p.md');
  assert.equal(result.json?.decision, 'block');
  assert.match(result.json.reason, /^LitGrok start-work: [^\n]*another session[^\n]*2 hours[^\n]*\.$/u);
  assert.equal(readRun(fx.root).sessionId, SESSION, 'a live run is never taken over');
  assert.equal(otherShell(fx, 'touch src/b.mjs').status, 2);
});

test('S15 case 4: once the owner session ended, the start route takes the run over and the run state records it', (t) => {
  const fx = project(t);
  start(fx);
  const before = readRun(fx.root);
  hook(fx, 'session-end', { hookEventName: 'SessionEnd' });
  assert.equal(otherShell(fx, 'touch src/b.mjs').status, 0, 'an ended owner limits nobody');
  otherPrompt(fx, 'start-work plans/p.md');
  const after = readRun(fx.root);
  assert.equal(after.sessionId, OTHER);
  assert.equal(after.workId, before.workId, 'the same run moved, not a new one');
  assert.equal(after.takeovers.at(-1).from, SESSION);
  assert.equal(after.takeovers.at(-1).why, 'ended');
  assert.match(otherShell(fx, 'ls').json.hookSpecificOutput.additionalContext, /took over the run of `plans\/p\.md` from another session/u);
});

test('S15 case 5: an owner idle 2 h 5 min no longer limits another session, which can take the run over', (t) => {
  const fx = project(t);
  start(fx);
  idle(fx, 125 * 60 * 1000);
  assert.equal(otherEdit(fx, join(fx.root, 'src', 'c.mjs')).status, 0);
  assert.equal(otherShell(fx, 'touch src/b.mjs').status, 0);
  otherPrompt(fx, 'start-work plans/p.md');
  const after = readRun(fx.root);
  assert.equal(after.sessionId, OTHER);
  assert.equal(after.takeovers.at(-1).why, 'idle 2 hours');
});
