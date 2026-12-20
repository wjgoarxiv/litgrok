import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync, utimesSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { planSkills, promptRoute } from '../.grok/hooks/skill-plan.mjs';
import { entryFromPrompt } from '../.grok/hooks/workflow-stage.mjs';
import { PRODUCT_ROOT, begin, current, hook, project, writePlan } from './support/run-fixture.mjs';

// lit-crucible's three modes on Grok Build. Grok drops the stdout of an allowing prompt hook, so the mode is chosen by
// the skill text; the hooks only keep a premortem turn from being read as a lit-plan turn and offer the mid-run check
// once per stuck row through the Stop hook.

const SKILLS = join(PRODUCT_ROOT, '.grok', 'skills');
const read = (...parts) => readFileSync(join(SKILLS, ...parts), 'utf8');
const SKILL = read('lit-crucible', 'SKILL.md');
const REFERENCE = existsSync(join(SKILLS, 'lit-crucible', 'references', 'premortem.md')) ? read('lit-crucible', 'references', 'premortem.md') : '';

test('lit-crucible names three modes, picks one from what exists, and keeps its description', () => {
  assert.match(SKILL, /^description: Stress-test an approach read-only \(risks, contradictions\) and hand off to planning\.$/mu, 'the description does not grow');
  for (const mode of ['Pre-planning packet', 'Plan premortem', 'Mid-run check']) assert.ok(SKILL.includes(mode), mode);
  assert.match(SKILL, /first\s+line\s+of\s+the\s+reply/u);
  assert.match(SKILL, /references\/premortem\.md/u);
  assert.match(SKILL, /several\s+open\s+plans,\s+ask\s+which\s+one/iu);
  assert.ok(Buffer.byteLength(SKILL) < 12_000, 'the skill body grows little; detail lives in the reference');
});

test('the premortem reference holds the two outputs, the helper rules and the plan-line limits', () => {
  assert.ok(REFERENCE.length > 0, 'references/premortem.md exists');
  assert.match(REFERENCE, /at most 25 lines/iu);
  assert.match(REFERENCE, /at most five causes/iu);
  assert.match(REFERENCE, /Stop if you see/u);
  assert.match(REFERENCE, /Nothing serious found/u);
  assert.match(REFERENCE, /points at no plan row, file or command/iu);
  for (const answer of ['CONTINUE', 'FIX', 'STOP']) assert.ok(REFERENCE.includes(`\`${answer}\``), answer);
  assert.match(REFERENCE, /fresh[^.]*`explore`/iu, 'the judge is a fresh read-only explore helper');
  assert.match(REFERENCE, /`git status --short` and `git diff --stat` yourself and keep the raw output/u);
  assert.match(REFERENCE, /no shell/iu, 'the explore helper cannot run git, so the parent pastes the output');
  assert.match(REFERENCE, /judge it yourself[^.]*say so/iu);
  assert.match(REFERENCE, /`BLOCKED: <the decision>`/u);
  assert.match(REFERENCE, /Never tick a\s+row/u);
  assert.match(REFERENCE, /never end the run yourself/iu);
  assert.match(REFERENCE, /the goal, the scope, a `Run charter:`[^.]*`## Done when` check needs the user's yes first/iu);
  assert.match(REFERENCE, /Write no new plan/u);
  assert.match(REFERENCE, /same session[^.]*name the plan again/iu);
});

test('start-work names the two moments and lit-plan offers the premortem in one optional line', () => {
  const startWork = read('start-work', 'SKILL.md');
  assert.match(startWork, /load\s+the\s+`lit-crucible`\s+skill/iu);
  assert.doesNotMatch(startWork, /(?:run|type) `lit crucible/u, 'never worded as a shell command');
  assert.match(startWork, /hard\s+to\s+undo/u);
  assert.match(startWork, /relied on[^.]*(?:wrong|false)/iu);
  const plan = read('lit-plan', 'SKILL.md');
  assert.match(plan, /eight or more rows/u);
  assert.match(plan, /push, publish, migration or delete/u);
  assert.match(plan, /lit crucible plans\/<slug>\.md/u);
});

test('lit crucible names its own discipline and leaves the workflow row where it was', () => {
  for (const text of ['lit crucible', 'lit crucible plans/p.md', '/lit-crucible', 'lit-crucible plans/p.md']) {
    assert.deepEqual(entryFromPrompt(text), { stage: null, entry: 'switch', discipline: 'lit-crucible' }, text);
  }
  assert.equal(entryFromPrompt('lit crucibles are fun')?.discipline, undefined, 'a longer word is no route');
  for (const text of ['lit crucible.test.ts is failing', 'lit crucible/ folder cleanup']) assert.equal(entryFromPrompt(text)?.discipline, undefined, `${text}: a file or folder name is no route`);
  assert.equal(entryFromPrompt('lit crucible. Then plan')?.discipline, 'lit-crucible');
  assert.equal(entryFromPrompt('why does lit crucible fail'), null, 'a mention inside a sentence is no route');
});

// ---- no lit-plan turn --------------------------------------------------------------------------------

function turn(fx, id, prompt, permissionMode = 'default') {
  const sent = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt, promptId: id, permissionMode });
  assert.equal(sent.status, 0, sent.stderr);
  return hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: id, permissionMode });
}

test('a premortem or mid-run turn after lit plan asks for no plan file, and a later lit plan still does', (t) => {
  const fx = project(t);
  const planned = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'lit plan the cache rewrite', promptId: 'a', permissionMode: 'default' });
  assert.equal(planned.status, 0, planned.stderr);
  const past = new Date(Date.now() - 3_600_000);
  utimesSync(join(fx.root, 'plans', 'p.md'), past, past);

  const crucible = turn(fx, 'b', 'lit crucible plans/p.md');
  assert.equal(crucible.stdout, '', `a premortem turn is no lit-plan turn: ${crucible.stdout}`);
  const again = turn(fx, 'c', 'lit crucible');
  assert.equal(again.stdout, '', 'a repeat in the same session is no lit-plan turn either');

  const later = turn(fx, 'd', 'lit plan the next change');
  assert.equal(later.json?.decision, 'block', 'a later lit plan keeps its full contract');
  assert.match(later.json.reason, /scaffold-plan\.mjs/u);
});

test('lit crucible leaves a running lit-plan discipline selected, so a bare lit still continues it', (t) => {
  const fx = project(t);
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'lit plan x', promptId: 'a', permissionMode: 'default' });
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'lit crucible', promptId: 'b', permissionMode: 'default' });
  const directory = join(fx.root, '.grok', 'litgrok', 'session-ledger');
  const state = JSON.parse(readFileSync(join(directory, readdirSync(directory).find((name) => name.endsWith('.workflow.json'))), 'utf8'));
  assert.equal(state.active, 'lit-plan');
  assert.equal(state.stage, 'plan');
});

// ---- the stuck-row offer -----------------------------------------------------------------------------

const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1', ...extra });
const OFFER = /load the `lit-crucible` skill/u;

test('the second nudge for an unchanged row offers the mid-run check once, not the first and not the wrap-up', (t) => {
  const fx = project(t, { ask: true });
  begin(fx);
  const first = stop(fx);
  assert.match(first.json.reason, /is still running/u);
  assert.doesNotMatch(first.json.reason, OFFER, "a new run's first nudge says nothing");
  const second = stop(fx, { stopHookActive: true });
  assert.match(second.json.reason, /No row changed since the last stop/u);
  assert.match(second.json.reason, OFFER);
  assert.match(second.json.reason, /CONTINUE, FIX or STOP/u);
  assert.deepEqual(current(fx).crucibleOffered, ['1'], 'the row is recorded in the run state');
  const third = stop(fx, { stopHookActive: true });
  assert.doesNotMatch(third.json?.reason ?? '', OFFER, 'the wrap-up inbox carries no offer');
});

test('the offer is silent while rows are being ticked and is not repeated for the same row', (t) => {
  const fx = project(t, { ask: true });
  begin(fx);
  stop(fx);
  writePlan(fx.root, ['First row', 'Second row', 'Third row'], { ticked: ['1'] });
  const moved = stop(fx, { stopHookActive: true });
  assert.match(moved.json.reason, /Continue with row 2/u);
  assert.doesNotMatch(moved.json.reason, OFFER, 'a row was ticked: silent');
  const offered = stop(fx, { stopHookActive: true });
  assert.match(offered.json.reason, OFFER, 'row 2 did not move for two nudges');
  assert.deepEqual(current(fx).crucibleOffered, ['2']);
  writePlan(fx.root, ['First row', 'Second row', 'Third row', 'Fourth row'], { ticked: ['1'] });
  const first = stop(fx, { stopHookActive: true });
  const second = stop(fx, { stopHookActive: true });
  assert.doesNotMatch(`${first.json?.reason}${second.json?.reason}`, OFFER, 'once per row');
});

test('the offer names the skill to load and never reads like a shell command', (t) => {
  const fx = project(t, { ask: true });
  begin(fx);
  stop(fx);
  const reason = stop(fx, { stopHookActive: true }).json.reason;
  assert.match(reason, OFFER);
  assert.doesNotMatch(reason, /`lit crucible/u, 'no backticked lit crucible command in the offer');
  assert.match(reason, /not a shell command/u);
});

test('an offered row is remembered by its number, for every offered row, however a FIX rewords it', (t) => {
  const fx = project(t, { ask: true });
  begin(fx);
  stop(fx);
  assert.match(stop(fx, { stopHookActive: true }).json.reason, OFFER);
  writePlan(fx.root, ['First row reworded by a FIX', 'Second row'], {});
  stop(fx, { stopHookActive: true });
  assert.doesNotMatch(stop(fx, { stopHookActive: true }).json?.reason ?? '', OFFER, 'a reworded row 1 brings no new offer');
  writePlan(fx.root, ['First row reworded by a FIX', 'Second row'], { ticked: ['1'] });
  stop(fx, { stopHookActive: true });
  assert.match(stop(fx, { stopHookActive: true }).json.reason, OFFER);
  assert.deepEqual(current(fx).crucibleOffered, ['1', '2'], 'both offered rows are kept');
});

test('a crucible turn leaves no workflow frame, goal question or route record behind', (t) => {
  const fx = project(t);
  const turnDone = turn(fx, 'a', 'lit crucible');
  assert.equal(turnDone.stdout, '');
  const root = join(fx.root, '.grok', 'litgrok');
  const ledger = existsSync(join(root, 'session-ledger')) ? readdirSync(join(root, 'session-ledger')) : [];
  assert.equal(ledger.some((name) => name.endsWith('.workflow.json')), false, 'no workflow snapshot');
  assert.equal(existsSync(join(root, 'goal', 'consent.json')), false, 'no goal consent question');
  assert.equal(existsSync(join(root, 'start-work', 'run.json')), false, 'no run');
  const later = turn(fx, 'b', 'lit plan the next change');
  assert.equal(later.json?.decision, 'block', 'a later lit plan keeps its full contract');
});

// ---- skill wording for the choices the model makes ---------------------------------------------------

const flat = (text) => text.replace(/\s+/gu, ' ');

test('B: the plan path counts in any spelling, must lie in the project, and a missing plan is not replaced', () => {
  const text = flat(SKILL);
  for (const form of ['backticks', 'quotes', '`<...>`', 'brackets', 'bold', 'leading `@`', '`plan:`', 'absolute path', '`../` from a subfolder', 'Korean particle', '`plans/<name>.md를`']) assert.ok(text.includes(form), form);
  assert.match(text, /inside the project/u);
  assert.match(text, /cannot be read[^.]*not found/iu);
  assert.match(text, /never switch to another plan or write a new one/iu);
  assert.match(text, /Not found applies only to the first kind/u);
});

test('C: a prompt that only asks about the plan or run judges it; anything with a subject of its own is the packet', () => {
  const text = flat(SKILL);
  assert.match(text, /only asks about the plan or the run itself judges it/iu);
  assert.match(text, /about 80 characters/u);
  assert.match(text, /pointing at the plan, filler, or a question or check word/u);
  for (const judged of ['`check the plan for risks`', '`is it ok to continue?`', '`이 계획 괜찮아?`', '`진행 상황 점검해줘`']) assert.ok(text.includes(judged), judged);
  assert.match(text, /subject of its own is the packet/iu);
  for (const brief of ['`lit crucible a daily check-in feature for the mobile app`', '`lit crucible premortem for a new billing export`', '`lit crucible should we split billing`', '`lit crucible a billing export, to be planned in plans/<name>.md`']) assert.ok(text.includes(brief), brief);
});

test('D, E and H: STOP in a self-driving run, an open approval question, and what CONTINUE does', () => {
  const text = flat(REFERENCE);
  assert.match(text, /STOP[\s\S]*?other rows go on\. Never end the run yourself[^.]*\. A run that drives itself may close by itself[^.]*final report/iu);
  assert.match(text, /FIX that needs the user's yes[^.]*`BLOCKED: <decision>`[^.]*instead of ending the turn to ask/iu);
  assert.match(text, /`yes` starts the plan as it is now[^.]*suggested edits need their own answer[^.]*`apply 1 and 2`/iu);
  assert.match(text, /`CONTINUE`[^.]*only when this session's run is active[^.]*otherwise report and start nothing/iu);
});

test('point 5 and 6: BLOCKED and Changed mid-run are indented lines, and no work waits past the verdict', () => {
  const text = flat(REFERENCE);
  assert.match(text, /indented line/iu);
  assert.match(text, /column zero[^.]*not read/iu);
  assert.match(text, /until the verdict is given/iu);
  assert.match(text, /after `CONTINUE` or a `FIX` you may apply[^.]*work follows in the same turn/iu);
  assert.match(text, /until the verdict is given[^.]*begin no work/iu, 'the ban on work is conditional on the verdict');
});

// ---- state, and the regexes' cost ------------------------------------------------------------------------------

test('point 1: a crucible turn after an unfinished lit plan is never held by the older plan gate', (t) => {
  const fx = project(t);
  writePlan(fx.root, ['First row', 'Second row']);
  const interview = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'lit plan a search page', promptId: 'i', permissionMode: 'default' });
  assert.equal(interview.status, 0, interview.stderr);
  const asked = hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'i', permissionMode: 'default', lastAssistantMessage: 'Which framework should the search page use?' });
  assert.equal(asked.stdout, '', 'the interview question ends the lit-plan turn');
  const past = new Date(Date.now() - 3_600_000);
  utimesSync(join(fx.root, 'plans', 'p.md'), past, past);
  for (const [id, prompt] of [['j', 'lit crucible plans/p.md'], ['k', 'lit crucible'], ['l', 'lit crucible plans/zz.md']]) {
    const ended = turn(fx, id, prompt);
    assert.equal(ended.stdout, '', `${prompt}: Stop lets the turn end`);
  }
});

test('point 4: a 200 KB prompt with no spaces after the route word is read in under 100 ms', () => {
  for (const prompt of [`lit crucible ${'A'.repeat(200_000)}`, `lit crucible ${'ab/'.repeat(70_000)}`, `/lit-crucible ${'x'.repeat(200_000)}`]) {
    const started = process.hrtime.bigint();
    entryFromPrompt(prompt);
    assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 100);
  }
});

// ---- review round 3: skill plan, plan mode, the alias, a later lit-plan line ---------------------------------

test('a judged crucible turn brings no skill plan, no old core and no route line', (t) => {
  for (const prompt of ['lit crucible plans/auth-migration.md', 'lit crucible 이 설계 계획 괜찮아?', 'lit +crucible plans/p.md', 'lit crucible a billing migration redesign']) {
    assert.equal(planSkills(prompt), null, prompt);
    assert.equal(promptRoute(prompt), 'single', prompt);
  }
  assert.notEqual(planSkills('lit +crucible +debug the importer'), null, 'a mixed alias plan is still a plan');
  const fx = project(t);
  const ended = turn(fx, 'a', 'lit crucible plans/auth-migration.md');
  assert.equal(ended.stdout, '', `Stop does not block on a skill never loaded: ${ended.stdout}`);
  const first = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { path: 'plans/p.md' }, promptId: 'a' });
  assert.doesNotMatch(first.stdout, /Skill plan|Before planning|Core of/u, 'the first tool call carries no skill plan or core');
});

test('a crucible turn in Grok plan mode is not held by the plan gate, and the alias is a crucible route', (t) => {
  const fx = project(t);
  assert.equal(turn(fx, 'a', 'lit crucible plans/p.md', 'plan').stdout, '', 'plan mode, plain route');
  assert.deepEqual(entryFromPrompt('lit +crucible plans/p.md'), { stage: null, entry: 'switch', discipline: 'lit-crucible' });
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'lit plan x', promptId: 'b', permissionMode: 'default' });
  assert.equal(turn(fx, 'c', 'lit +crucible plans/p.md').stdout, '', 'the alias after lit plan demands no plan file');
  assert.equal(turn(fx, 'd', 'lit crucible plans/p.md\nlit-plan the next change').stdout, '', 'a later lit-plan line makes no lit-plan turn');
});

test('wording: no ticked row and no active run; FIX and STOP plan lines are allowed writes; the BLOCKED line goes with the agreed FIX', () => {
  const skill = flat(SKILL);
  assert.match(skill, /no ticked `- \[x\]` row and no active run/u);
  assert.match(skill, /Do not write planning artifacts into the target without explicit approval, except the plan lines `FIX` and `STOP` name/u);
  assert.match(flat(REFERENCE), /once the user agrees[^.]*remove the `BLOCKED:` line as you make the edit/iu);
  for (const page of ['docs/guide.md', 'docs/guide_ko-KR.md']) {
    const guide = readFileSync(join(PRODUCT_ROOT, page), 'utf8');
    assert.doesNotMatch(guide, /premortem on its last line|마지막 줄에 프리모템/u, page);
  }
  assert.match(readFileSync(join(PRODUCT_ROOT, 'docs/guide.md'), 'utf8'), /on the line above the last one/u);
  assert.match(readFileSync(join(PRODUCT_ROOT, 'docs/guide_ko-KR.md'), 'utf8'), /마지막 줄 바로 위 줄/u);
});

test('the always-on rule opens lit-crucible for `lit crucible`, since no hook can say so before the first tool call', () => {
  const rule = readFileSync(new URL('../.grok/rules/00-litgrok.md', import.meta.url), 'utf8');
  assert.match(rule, /^- `lit crucible …` loads `lit-crucible` first and alone/mu);
});
