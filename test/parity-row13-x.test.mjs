import assert from 'node:assert/strict';
import { existsSync, mkdirSync, utimesSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { readFileSync, symlinkSync } from 'node:fs';

import { run as litgrok } from '../bin/litgrok.mjs';
import { readGoalOwner } from '../.grok/hooks/lit-goal.mjs';
import { interfaceMode, planSkills, promptRoute, suggestSkills, windowsRule } from '../.grok/hooks/skill-plan.mjs';
import { proposeGoal } from '../.grok/skills/lit-plan/scripts/goal-propose.mjs';
import { statePath, withRunLock } from '../.grok/hooks/start-work-run.mjs';
import { PRODUCT_ROOT, current, hook, project, writePlan } from './support/run-fixture.mjs';

// Parity row 13, X cells.

let count = 0;
const prompt = (fx, text, extra = {}) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `x-${(count += 1)}`, ...extra });
const goalDir = (fx) => join(fx.root, '.grok', 'litgrok', 'goal');

// ---- X01 lit cancel / lit 취소 ----------------------------------------------------------------------------------------

test('X01: lit 취소 ends the run like lit cancel, with no id', (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md');
  assert.equal(current(fx).status, 'active');
  const result = prompt(fx, 'lit 취소');
  assert.equal(result.json?.decision, 'block');
  assert.match(result.json.reason, /cancelled the run of `plans\/p\.md`/u);
  assert.equal(current(fx).status, 'cancelled');
});

test('X01: a cancel also drops a waiting plan question, so a later yes starts nothing', (t) => {
  const fx = project(t);
  proposeGoal({ cwd: fx.root, planArg: 'plans/p.md' });
  assert.equal(existsSync(join(goalDir(fx), 'consent.json')), true);
  prompt(fx, 'lit cancel');
  assert.equal(existsSync(join(goalDir(fx), 'consent.json')), false);
  prompt(fx, 'yes');
  assert.equal(existsSync(statePath(fx.root)), false, 'no run started');
});

test('X01: a yes refused by another session\'s open run keeps its question through the cancel that ends that run', (t) => {
  const fx = project(t);
  prompt(fx, 'start-work plans/p.md', { sessionId: 'session-a' });
  assert.equal(current(fx).status, 'active');
  proposeGoal({ cwd: fx.root, planArg: 'plans/p.md', sessionId: 'session-b' });
  prompt(fx, 'yes', { sessionId: 'session-b' });
  assert.equal(current(fx).sessionId, 'session-a', 'the refused yes started nothing');
  assert.equal(existsSync(join(goalDir(fx), 'consent.json')), true, 'the question waits');
  assert.match(prompt(fx, 'lit cancel', { sessionId: 'session-a' }).json.reason, /cancelled the run of `plans\/p\.md`/u);
  assert.equal(current(fx).status, 'cancelled');
  assert.equal(existsSync(join(goalDir(fx), 'consent.json')), true, 'the cancel that ends the other run leaves the refused question');
  prompt(fx, 'yes', { sessionId: 'session-b' });
  assert.equal(current(fx).status, 'active', 'the same yes starts the plan now');
  assert.equal(current(fx).sessionId, 'session-b');
});

// ---- X04 start-work with no plan named ------------------------------------------------------------------------------

const plan = (fx, name, ticked = false) => writeFileSync(join(fx.root, 'plans', name), `# ${name}\n\n## Todos\n\n- [${ticked ? 'x' : ' '}] 1. Row\n`);

test('X04 case 1 and 3: with one open plan (another fully ticked), start-work starts the open one', (t) => {
  const fx = project(t);
  plan(fx, 'done.md', true);
  prompt(fx, 'start-work');
  assert.equal(current(fx)?.plan, 'plans/p.md');
});

test('X04 case 2: with two open plans, start-work lists them and starts nothing', (t) => {
  const fx = project(t);
  plan(fx, 'b.md');
  const result = prompt(fx, 'start-work');
  assert.equal(result.json?.decision, 'block');
  assert.match(result.json.reason, /plans\/b\.md/u);
  assert.match(result.json.reason, /plans\/p\.md/u);
  assert.match(result.json.reason, /start-work <plan>/u);
  assert.equal(existsSync(statePath(fx.root)), false, 'no run state written');
});

test('X04 case 4: with no open plan, start-work says so and writes nothing', (t) => {
  const fx = project(t);
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  const result = prompt(fx, '/start-work');
  assert.match(result.json.reason, /no open plan/u);
  assert.equal(existsSync(statePath(fx.root)), false);
});

test('X04 case 5: start-work b with two open plans starts plan b', (t) => {
  const fx = project(t);
  plan(fx, 'b.md');
  prompt(fx, 'start-work b');
  assert.equal(current(fx)?.plan, 'plans/b.md');
});

// ---- X05 a stale state lock clears itself; a timeout names the folder and the holder ---------------------------------


const lockFile = (fx) => join(fx.root, '.grok', 'litgrok', 'start-work', 'run.lock');
function plantLock(fx, line, ageMs = 0) {
  mkdirSync(join(fx.root, '.grok', 'litgrok', 'start-work'), { recursive: true });
  writeFileSync(lockFile(fx), line);
  const at = new Date(Date.now() - ageMs);
  utimesSync(lockFile(fx), at, at);
}

test('X05: a lock whose owner never wrote its line clears after 5 seconds; a dead or 10-minute-old owner clears at once', (t) => {
  const fx = project(t);
  plantLock(fx, '', 6_000);
  assert.equal(withRunLock(fx.root, () => 'ran', 500), 'ran');
  plantLock(fx, `999999 dead ${Date.now()}\n`);
  assert.equal(withRunLock(fx.root, () => 'ran', 500), 'ran');
  plantLock(fx, `${process.pid} old ${Date.now() - 11 * 60_000}\n`);
  assert.equal(withRunLock(fx.root, () => 'ran', 500), 'ran');
});

test('X05: a lock held by a live process times out with the folder and the holder named', (t) => {
  const fx = project(t);
  plantLock(fx, `${process.pid} live ${Date.now()}\n`);
  assert.throws(() => withRunLock(fx.root, () => 'ran', 100), (error) => error.message.includes('START_WORK_STATE_BUSY')
    && error.message.includes(join(fx.root, '.grok', 'litgrok', 'start-work')) && error.message.includes(`pid ${process.pid}`));
});

// ---- X06 the goal is armed only on yes goal, after the check proved it is not met ----------------------------------



const ask = (fx, status = 1) => proposeGoal({ cwd: fx.root, planArg: 'plans/p.md' });

test('X06 case 1: plain yes starts the run and arms no goal', (t) => {
  const fx = project(t);
  ask(fx);
  prompt(fx, 'yes');
  assert.equal(current(fx)?.status, 'active');
  assert.equal(readGoalOwner(fx.root)?.condition ?? null, null);
});

test('X06 case 2: yes goal with a failing check arms the three-way self-ending condition', (t) => {
  const fx = project(t);
  ask(fx);
  const result = prompt(fx, 'yes goal');
  const condition = readGoalOwner(fx.root)?.condition;
  assert.match(condition, /Every row in plans\/p\.md is ticked and `node check\.mjs` exits 0/u);
  assert.match(condition, /WAITING-ON-USER:/u);
  assert.match(condition, /30 turns/u);
  assert.equal(result.status, 0);
});

test('X06 case 3: a goal that is already met is never asked or armed', (t) => {
  const fx = project(t);
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  const asked = ask(fx);
  assert.match(asked.line, /plans\/p\.md has no open row/u);
  prompt(fx, 'yes goal');
  assert.equal(readGoalOwner(fx.root)?.condition ?? null, null);
});

test('X06 case 5 (R08 part): a read-only lit request gets no goal question', (t) => {
  const fx = project(t);
  prompt(fx, 'lit review this diff');
  assert.equal(existsSync(join(goalDir(fx), 'consent.json')), false);
  prompt(fx, 'lit explain how the parser works');
  assert.equal(existsSync(join(goalDir(fx), 'consent.json')), false);
});

// ---- X13 the reply opens with the ignition line --------------------------------------------------------------------

test('X13: the always-on rule asks every lit reply to open with one LIT IGNITED line naming its route', () => {
  const rule = readFileSync(join(PRODUCT_ROOT, '.grok', 'rules', '00-litgrok.md'), 'utf8');
  assert.match(rule, /A `lit` reply opens with one line `🔥 \*\*LIT IGNITED · <route>\*\* 🔥`/u);
});

// ---- X14 a refused, existing or only-asked-about deliverable is set aside ------------------------------------------

const ids = (prompt) => planSkills(prompt)?.skills.map(({ id }) => id) ?? [];

test('X14 case 1: lit PPT 말고 워드 보고서로 정리해줘 plans the Word skill, never slides', () => {
  assert.deepEqual(ids('lit PPT 말고 워드 보고서로 정리해줘'), ['litwork', 'lit-docx']);
  assert.equal(ids('lit PPT 말고 보고서로 정리해줘').includes('lit-pptx'), false);
});

test('X14 cases 2-4: no slides, an existing deck and an ability question plan no slides skill', () => {
  for (const prompt of ['lit no slides, just a summary', 'lit 예전에 만든 발표자료 내용 요약해줘', 'lit 피피티 만들 수 있어?', 'lit summarize the deck I made last week', 'lit 슬라이드 빼고 엑셀로 정리해줘']) {
    assert.equal(ids(prompt).includes('lit-pptx'), false, prompt);
  }
  assert.deepEqual(suggestSkills('PPT 말고 다이어그램 그려줘').map(({ id }) => id), ['lit-diagram-drawer']);
});

test('X14 case 5: lit make a 12-slide keynote still plans slides', () => {
  assert.ok(ids('lit make a 12-slide keynote').includes('lit-pptx'));
  assert.ok(ids('lit 발표자료 만들어줘').includes('lit-pptx'));
});

test('R12 case 2: litgrok why on a refused deck names no slides skill', async () => {
  const out = [];
  await litgrok(['why', 'lit PPT 말고 보고서로 정리해줘'], { env: {}, stdout: { write: (text) => out.push(text) }, stderr: { write: () => {} } });
  assert.doesNotMatch(out.join(''), /lit-pptx/u);
  assert.match(out.join(''), /^skill plan: litwork, lit-docx$/mu);
});

// ---- X16 interface modes --------------------------------------------------------------------------------------------

test('X16: interface requests get build, polish, audit or harden from their wording', () => {
  assert.equal(interfaceMode('lit audit the settings page'), 'audit');
  assert.equal(interfaceMode('lit audit and fix the settings page'), 'build');
  assert.equal(interfaceMode('lit polish the header'), 'polish');
  assert.equal(interfaceMode('lit polish the header with a new layout'), 'build');
  assert.equal(interfaceMode('lit harden the signup form'), 'harden');
  assert.equal(interfaceMode("lit don't harden the signup form, just style it"), 'build');
  assert.equal(interfaceMode('lit 이 문단 다듬어줘'), null);
  assert.equal(interfaceMode('lit 서버 상태 점검해줘'), null);
  assert.equal(interfaceMode('lit 설정 화면 점검해줘'), 'audit');
});

test('X16 case 1: an audit plan hands frontend-ui-ux the read-only mode on the first tool call', (t) => {
  const fx = project(t);
  prompt(fx, 'lit audit the settings page');
  const told = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } }).json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(told, /frontend-ui-ux \(mode: audit, read-only: report, edit nothing\)/u);
});

// ---- X17 old skill names ----------------------------------------------------------------------------------------------

test('X17: an old skill name typed as the prompt opens the new skill with its rename note on the first tool call', (t) => {
  const fx = project(t);
  prompt(fx, '/hyperplan the cache layer');
  const told = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } }).json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(told, /Load `lit-crucible`/u);
  assert.match(told, /Note: `hyperplan` was renamed to `lit-crucible`; the old name is removed in the next minor\./u);
  const quiet = project(t);
  prompt(quiet, 'why was hyperplan renamed?');
  assert.doesNotMatch(hook(quiet, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } }).stdout, /old skill name/u, 'a mention is not an invocation');
});

// ---- X18 lit workflow / lit ultracode -------------------------------------------------------------------------------

test('X18: lit workflow and lit ultracode propose the workflow tool and start it only on yes; a casual mention does not', () => {
  assert.equal(promptRoute('lit workflow refactor the parser'), 'workflow');
  assert.equal(promptRoute('lit ultracode the importer'), 'workflow');
  assert.equal(promptRoute('lit use a workflow to migrate the tests'), 'workflow');
  assert.notEqual(promptRoute('the CI workflow is broken, lit fix it'), 'workflow');
  assert.notEqual(promptRoute('lit fix the CI workflow file'), 'workflow');
});

test('X18 case 1: the workflow route line asks first and claims nothing', (t) => {
  const fx = project(t);
  prompt(fx, 'lit workflow refactor the parser');
  const told = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } }).json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(told, /Route: workflow\./u);
  assert.match(told, /start it only after the user says yes/u);
  assert.match(told, /never say it started until the tool returns/u);
  assert.match(told, /spawn_subagent/u);
});

// ---- X20 glob-scoped project rules after an edit; X21 the Windows rule -------------------------------------------

function ruleFile(fx, name, front, body) {
  mkdirSync(join(fx.root, '.cursor', 'rules'), { recursive: true });
  writeFileSync(join(fx.root, '.cursor', 'rules', name), `---\n${front}\n---\n${body}\n`);
}
const editHook = (fx, path) => hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'search_replace', toolInput: { file_path: path, old_string: 'a', new_string: 'b' }, toolResult: 'ok' });
const nextContext = (fx) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } }).json?.hookSpecificOutput?.additionalContext ?? '';

test('X20 cases 2-4: a globs rule arrives only after an edit to a matching file; a description-only rule never', (t) => {
  const fx = project(t);
  ruleFile(fx, 'python.mdc', 'globs: **/*.py', 'Use type hints in every Python function.');
  ruleFile(fx, 'asked.mdc', 'description: Release steps', 'Never inject me.');
  prompt(fx, 'fix things');
  editHook(fx, 'app.ts');
  assert.doesNotMatch(nextContext(fx), /type hints/u);
  editHook(fx, 'src/x.py');
  const told = nextContext(fx);
  assert.match(told, /Use type hints in every Python function\./u);
  assert.match(told, /\.cursor\/rules\/python\.mdc/u);
  assert.doesNotMatch(told, /Never inject me/u);
});

test('X21: the Windows Git Bash rule is given only on Windows', () => {
  assert.match(windowsRule('win32'), /Git Bash/u);
  assert.match(windowsRule('win32'), /\/c\/Users/u);
  assert.equal(windowsRule('darwin'), null);
  assert.equal(windowsRule('linux'), null);
});

// ---- X23 the newest valid plan, named on the session's first tool call ---------------------------------------------

const sessionStart = (fx) => hook(fx, 'session-start', { hookEventName: 'SessionStart', source: 'startup' });
const firstCall = (fx, extra = {}) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' }, ...extra }).json?.hookSpecificOutput?.additionalContext ?? '';

test('X23 cases 1, 2 and 4: the first tool call names the newest valid plan, also from a nested folder; a symlink is ignored', (t) => {
  const fx = project(t);
  const deep = join(fx.root, 'src', 'deep');
  mkdirSync(deep, { recursive: true });
  plan(fx, 'b.md');
  symlinkSync(join(fx.root, 'plans', 'p.md'), join(fx.root, 'plans', 'x.md'));
  assert.doesNotMatch(firstCall(fx), /newest plan/u, 'only a session the host started');
  sessionStart(fx);
  const told = firstCall(fx, { cwd: deep });
  assert.match(told, /newest plan in this project is `plans\/b\.md` \(0 of 1 rows done; next: 1\. Row\)/u);
  assert.equal(firstCall(fx).includes('newest plan'), false, 'once per session');
});

test('X23 case 3: a session running plan a is never pointed at a newer plan b', (t) => {
  const fx = project(t);
  sessionStart(fx);
  prompt(fx, 'start-work plans/p.md');
  plan(fx, 'b.md');
  assert.doesNotMatch(firstCall(fx), /newest plan/u);
});

test('X23 case 5: a plan with no task rows is skipped for the older valid one', (t) => {
  const fx = project(t);
  writeFileSync(join(fx.root, 'plans', 'broken.md'), '# notes only\n');
  sessionStart(fx);
  assert.match(firstCall(fx), /`plans\/p\.md`/u);
});

test('litgrok why names lit-crucible for `lit crucible`, with no plan', async () => {
  for (const prompt of ['lit crucible plans/a.md', 'lit +crucible plans/a.md']) {
    const out = [];
    const status = await litgrok(['why', prompt], { env: {}, stdout: { write: (text) => out.push(text) }, stderr: { write: () => {} } });
    assert.ok(!status, prompt);
    assert.match(out.join(''), /lit-crucible/u, prompt);
  }
});
