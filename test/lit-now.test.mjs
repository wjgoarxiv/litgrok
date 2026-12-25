import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { explainRoute, planSkills } from '../.grok/hooks/skill-plan.mjs';
import { isNowRoute, isStatusQuestion } from '../.grok/hooks/now-question.mjs';
import { entryFromPrompt } from '../.grok/hooks/workflow-stage.mjs';
import { proposeGoal } from '../.grok/skills/lit-plan/scripts/goal-propose.mjs';
import { readRun } from '../.grok/hooks/start-work-run.mjs';
import { PRODUCT_ROOT, begin, hook, project } from './support/run-fixture.mjs';

// `lit now` and the plain questions "현재 상황은?" and "내가 뭐하면 돼?": a read-only view of lit-adhd. Grok Build drops an
// allowing prompt hook's output, so the project rule and the skill description carry the route, and the turn's first
// tool call repeats it as `additionalContext`. The phrases are the family's shared list.
const PHRASES = JSON.parse(readFileSync(new URL('./fixtures/now-phrases.json', import.meta.url), 'utf8'));
const read = (...parts) => readFileSync(join(PRODUCT_ROOT, ...parts), 'utf8');
const NOTE = /^LitGrok lit now:/mu;
const silent = [...PHRASES.plain_stays_silent, ...PHRASES.route_does_not_fire];
const fires = [...PHRASES.plain_fires, ...PHRASES.route_fires];

let turns = 0;
/** Sends the prompt and the turn's first tool call through the real hooks; returns the text the call handed the model. */
function turn(fx, prompt, permissionMode = 'default') {
  const promptId = `p${(turns += 1)}`;
  const sent = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt, promptId, permissionMode });
  assert.equal(sent.status, 0, sent.stderr);
  const call = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { path: 'f.txt' }, promptId });
  assert.equal(call.status, 0, call.stderr);
  return { sent, promptId, context: call.json?.hookSpecificOutput?.additionalContext ?? '' };
}
const stop = (fx, promptId, fields = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId, permissionMode: 'default', ...fields });
const goalFile = (fx, name) => {
  const path = join(fx.root, '.grok', 'litgrok', 'goal', name);
  return existsSync(path) ? readFileSync(path, 'utf8') : null;
};
const workflow = (fx) => {
  const directory = join(fx.root, '.grok', 'litgrok', 'session-ledger');
  const name = readdirSync(directory).find((file) => file.endsWith('.workflow.json'));
  if (!name) return null;
  const { updatedAt, ...state } = JSON.parse(readFileSync(join(directory, name), 'utf8'));
  return state;
};

test('the matcher takes every listed question and route, and leaves every task alone', () => {
  for (const prompt of PHRASES.plain_fires) assert.equal(isStatusQuestion(prompt), true, prompt);
  for (const prompt of PHRASES.plain_stays_silent) assert.equal(isStatusQuestion(prompt), false, prompt);
  for (const prompt of PHRASES.route_fires) assert.equal(isNowRoute(prompt), true, prompt);
  for (const prompt of silent) assert.equal(isNowRoute(prompt), false, prompt);
  assert.equal(isStatusQuestion('알기 쉽게 한글로'), false, 'words about form alone ask nothing');
  for (const prompt of ['> 현재 상황은?', '"현재 상황은?"', '```\n현재 상황은?\n```', '<system-reminder>status</system-reminder>', '', null]) assert.equal(isStatusQuestion(prompt), false, String(prompt));
});

test('a long run of matching words is judged at once', () => {
  const started = process.hrtime.bigint();
  assert.equal(isStatusQuestion(`${'지금 이제 그럼 '.repeat(17)}x`), false);
  assert.equal(isStatusQuestion('현재 상황 '.repeat(4000)), false, 'a pasted wall of text is no question');
  assert.ok(Number(process.hrtime.bigint() - started) < 200e6);
});

test('every phrase through the real hooks: the first tool call carries the note, once, or nothing', (t) => {
  const fx = project(t);
  for (const prompt of fires) {
    const { sent, context } = turn(fx, prompt);
    assert.equal(sent.stdout, '', `${prompt}: the prompt goes through`);
    assert.match(context, NOTE, prompt);
    assert.ok(Buffer.byteLength(context) < 700, `${prompt}: ${Buffer.byteLength(context)} bytes`);
    assert.doesNotMatch(context, /Skill plan|skill suggestion|goal question/u, prompt);
    const again = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { path: 'f.txt' } });
    assert.equal(again.stdout, '', `${prompt}: the second call carries nothing`);
  }
  assert.equal(goalFile(fx, 'consent.json'), null, 'a status question is no objective for a goal');
  for (const prompt of silent) assert.doesNotMatch(turn(fx, prompt).context, NOTE, prompt);
});

test('the note names the short file and the card, both on disk, and asks for the banner only after lit now', (t) => {
  const fx = project(t);
  const typed = turn(fx, 'lit now').context;
  const plain = turn(fx, '현재 상황은?').context;
  for (const context of [typed, plain]) {
    const [file] = /\S+references\/now\.md/u.exec(context.replaceAll('`', ''));
    assert.ok(existsSync(file), file);
  }
  assert.match(typed, /LIT IGNITED · lit-now/u);
  assert.match(plain, /no banner/iu);
});

test('lit now is a view of lit-adhd: no stage, no skill plan, and a task after it is ordinary work', () => {
  for (const prompt of PHRASES.route_fires) {
    assert.deepEqual(entryFromPrompt(prompt), { stage: null, entry: 'switch', discipline: 'lit-adhd', view: 'now' }, prompt);
    assert.equal(planSkills(prompt), null, prompt);
    assert.equal(explainRoute(prompt).workflow, 'lit-adhd', prompt);
  }
  assert.deepEqual(entryFromPrompt('lit now add a login page'), { stage: 'work', entry: 'continue' });
  assert.match(explainRoute('현재 상황은?').rule, /status question/u);
  assert.equal(planSkills('lit 지금 어디까지 됐어?'), null, 'the lit-adhd trigger word inside the question plans nothing');
});

test('the workflow row and the running discipline stay as they were', (t) => {
  const fx = project(t);
  turn(fx, 'lit plan the cache');
  const before = workflow(fx);
  assert.equal(before.active, 'lit-plan');
  for (const prompt of ['lit now', 'lit 현황', '내가 뭐하면 돼?']) {
    const { promptId } = turn(fx, prompt);
    assert.deepEqual(workflow(fx), before, prompt);
    // The planning gate asks for a plan file at the end of a planning turn; a status answer is none, in plan mode too.
    for (const permissionMode of ['default', 'plan']) assert.equal(stop(fx, promptId, { permissionMode }).stdout, '', `${prompt} ${permissionMode}`);
    before.ended = workflow(fx).ended;
  }
  const { promptId } = turn(fx, 'lit fix the plan');
  assert.equal(stop(fx, promptId).json?.decision, 'block', 'a bare lit still continues lit-plan and its gate');
});

test('a waiting plan approval survives the question, and yes still starts the plan', (t) => {
  const fx = project(t);
  proposeGoal({ cwd: fx.root, planArg: 'plans/p.md' });
  const consent = goalFile(fx, 'consent.json');
  assert.ok(consent);
  for (const prompt of ['lit now', '현재 상황은?', "What's next?"]) {
    turn(fx, prompt);
    assert.equal(goalFile(fx, 'consent.json'), consent, prompt);
    assert.equal(readRun(fx.root), null, prompt);
  }
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'yes' });
  assert.equal(readRun(fx.root)?.status, 'active');
});

test('a waiting goal question of a lit run survives it too, and any other prompt still drops it', (t) => {
  const fx = project(t);
  assert.match(turn(fx, 'lit fix the parser').context, /goal question/u);
  const consent = goalFile(fx, 'consent.json');
  for (const prompt of ['lit now', '내가 뭐하면 돼?']) {
    turn(fx, prompt);
    assert.equal(goalFile(fx, 'consent.json'), consent, prompt);
  }
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'yes' });
  assert.equal(JSON.parse(goalFile(fx, 'owner.json')).kind, 'loop');

  const other = project(t);
  turn(other, 'lit fix the parser');
  turn(other, 'and the lexer');
  assert.equal(goalFile(other, 'consent.json'), null);
});

test('a running start-work run is untouched, gets the note, and is still driven on at the turn end', (t) => {
  for (const ask of [false, true]) {
    const fx = project(t, { ask });
    begin(fx);
    const before = JSON.stringify(readRun(fx.root));
    for (const prompt of ['lit now', '현재 상황은?']) {
      assert.match(turn(fx, prompt).context, NOTE, prompt);
      assert.equal(JSON.stringify(readRun(fx.root)), before, prompt);
    }
    const { promptId } = turn(fx, '아직도 작업중...?');
    assert.equal(stop(fx, promptId).json?.decision, 'block', 'the open rows go on');
  }
});

test('the neighbouring words keep their own route', (t) => {
  const fx = project(t);
  for (const prompt of ['lit adhd', 'lit recap', 'lit-handoff', 'lit status', 'lit go', 'lit continue', 'lit approve', 'continue', 'handoff', '진행']) {
    assert.doesNotMatch(turn(fx, prompt).context, NOTE, prompt);
  }
  assert.deepEqual(entryFromPrompt('lit adhd'), { stage: null, entry: 'switch', discipline: 'lit-adhd' });
  assert.deepEqual(entryFromPrompt('lit status'), { stage: 'work', entry: 'continue' });
});

test('the rule and the description carry the route, because the prompt hook cannot', () => {
  const section = /## Brief over sessions\n([\s\S]*?)\n## /u.exec(read('.grok', 'rules', '00-litgrok.md'))[1];
  const description = /^description: (.*)$/mu.exec(read('.grok', 'skills', 'lit-adhd', 'SKILL.md'))[1];
  for (const text of [section, description]) {
    for (const word of ['lit now', '현재 상황은?', '내가 뭐하면 돼?', 'references/now.md']) assert.ok(text.includes(word), `${word}: ${text}`);
  }
  for (const word of ['lit 지금', 'lit 현황']) assert.ok(section.includes(word), word);
  assert.doesNotMatch(description, /: /u, 'a colon and a space would break the unquoted YAML value');
  assert.ok(Buffer.byteLength(description) <= 210, `${Buffer.byteLength(description)} bytes`);
});

test('the answer file is short, picks the range itself and holds the five parts', () => {
  const text = read('.grok', 'skills', 'lit-adhd', 'references', 'now.md');
  assert.ok(Buffer.byteLength(text) <= 5 * 1024, `${Buffer.byteLength(text)} bytes`);
  assert.match(text, /rewind\.mjs --verdict --lang <ko\|en>/u);
  assert.match(text, /never ask which/iu);
  assert.match(text, /Read-only/u);
  assert.match(text, /in the same turn/u);
  assert.match(text, /at most about 25 lines/u);
  for (const part of ['1.', '2.', '3.', '4. **What you do now**', '5.']) assert.ok(text.includes(`\n${part}`), part);
  assert.match(text, /<<</u);
});

test('the docs lead with lit now in both languages', () => {
  for (const doc of ['README.md', 'README_ko-KR.md', 'docs/guide.md', 'docs/guide_ko-KR.md', 'docs/skills.md', 'docs/skills_ko-KR.md', 'docs/reference.md', 'docs/reference_ko-KR.md', 'docs/npm/README.md', 'docs/npm/README_ko-KR.md', 'CHANGELOG.md']) {
    assert.match(read(...doc.split('/')), /lit now/u, doc);
  }
});
