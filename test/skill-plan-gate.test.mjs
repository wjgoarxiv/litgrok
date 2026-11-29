import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { EXTENSION_IDS } from '../bin/extensions.mjs';
import { SKILL_TRIGGERS, movedSkill, planSkills } from '../.grok/hooks/skill-plan.mjs';

// The hook half of the project rule's "Skill plans" section: the prompt hook writes this session's plan (and prints
// nothing), the first tool call carries the plan line once, a read of a planned SKILL.md marks it loaded, and Stop
// blocks once on a planned skill neither loaded nor skipped. Every case drives the shipped hook scripts in a
// throwaway project and HOME.

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const SKILLS = join(PRODUCT_ROOT, '.grok', 'skills');
const PROMPT = 'lit 이 데이터로 그래프와 피피티 만들어줘';
const rule = readFileSync(join(PRODUCT_ROOT, '.grok', 'rules', '00-litgrok.md'), 'utf8');

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-skill-plan-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [root, home, join(root, 'plans')]) mkdirSync(path, { recursive: true });
  return { base, root, home, hud: join(base, 'hud', 'state') };
}

function hook(fx, name, event, sessionId = 'session-a') {
  const full = { sessionId, cwd: fx.root, workspaceRoot: fx.root, ...event };
  const result = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    cwd: fx.root,
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: fx.home,
      LITGROK_HUD_STATE_ROOT: fx.hud,
      GROK_HOOK_EVENT: full.hookEventName,
      GROK_HOOK_NAME: name,
      GROK_SESSION_ID: sessionId,
      GROK_WORKSPACE_ROOT: fx.root,
    },
    input: `${JSON.stringify(full)}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  const json = result.stdout.trim() ? JSON.parse(result.stdout.trim().split('\n').at(-1)) : null;
  return { ...result, json };
}

const prompt = (fx, text, session) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: 'turn-1' }, session);
const pre = (fx, toolName = 'read_file', toolInput = { path: 'notes.md' }, session) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName, toolInput }, session);
const post = (fx, path, session) => hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'read_file', toolInput: { path }, toolResponse: { content: 'x' } }, session);
const stop = (fx, extra = {}, session) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1', ...extra }, session);
const planFile = (fx, session = 'session-a') => join(fx.root, '.grok', 'litgrok', 'skill-plan', `${createHash('sha256').update(session).digest('hex').slice(0, 32)}.json`);
const ids = (prompt) => planSkills(prompt)?.skills.map(({ id }) => id) ?? null;

// A moved skill's real SKILL.md, as its extension would install it outside .grok/skills.
function extensionSkill(fx, id) {
  const path = join(fx.home, '.grok', 'plugins', id, 'skills', id, 'SKILL.md');
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `---\nname: ${id}\ndescription: "The full ${id} skill."\n---\n\n# ${id}\n`);
  return path;
}

test('every skill id the trigger table names is shipped under .grok/skills, and moved means a same-name note', () => {
  assert.ok(SKILL_TRIGGERS.length >= 9);
  for (const trigger of SKILL_TRIGGERS) {
    assert.ok(existsSync(join(SKILLS, trigger.id, 'SKILL.md')), `${trigger.id} is a shipped skill`);
    assert.ok(rule.includes(`## ${trigger.section}`), `${trigger.id}: the rule has the section ${trigger.section}`);
    assert.ok(rule.includes(trigger.id), `${trigger.id} is named in the rule`);
  }
  const triggerIds = SKILL_TRIGGERS.map(({ id }) => id);
  for (const id of triggerIds) assert.equal(movedSkill(id), EXTENSION_IDS.includes(id), `${id}: moved only when it is an extension`);
  for (const id of ['litwork', 'lit-plan', 'review-work', 'lit-crucible']) assert.equal(movedSkill(id), false, id);
});

test('the plan is litwork plus every matching section in the rule order; a plain or quoted prompt plans nothing', () => {
  assert.deepEqual(ids(PROMPT), ['litwork', 'lit-scientific-visualization', 'lit-pptx']);
  assert.deepEqual(ids('lit 보고서와 발표자료 만들어줘'), ['litwork', 'lit-docx', 'lit-pptx']);
  assert.equal(ids('lit 이 버그 고쳐줘'), null, 'one skill keeps no plan');
  assert.equal(ids('그래프와 피피티 만들어줘'), null, 'a prompt without lit plans nothing');
  assert.equal(ids('please lit 그래프와 피피티'), null, 'lit counts only as the first word');
  assert.equal(ids('lit 정리해줘\n```\n그래프와 피피티\n```\n'), null, 'fenced text plans nothing');
  assert.equal(ids('lit 정리해줘 `그래프와 피피티`'), null, 'inline code plans nothing');
  assert.equal(ids('lit 정리해줘\n> 그래프와 피피티 만들어줘\n'), null, 'a quoted line plans nothing');
  assert.equal(ids('lit 정리해줘 <teammate-message teammate_id="lead">그래프와 피피티</teammate-message>'), null, 'relayed agent text plans nothing');
  assert.equal(ids('lit 정리해줘 <cross-session-message from="x">그래프와 피피티</cross-session-message>'), null);
  assert.equal(ids('lit report.md 로 보고서 정리하고 슬라이드 요약'), null, 'a Markdown file is no Office file');
});

test('lit-schematic wins over lit-diagram-drawer, workflow routes lead, read-only leads keep read-only companions', () => {
  assert.deepEqual(ids('lit 열교환기 P&ID 다이어그램과 보고서'), ['litwork', 'lit-schematic', 'lit-docx']);
  assert.deepEqual(ids('lit plan 보고서와 슬라이드'), ['lit-plan', 'lit-docx', 'lit-pptx']);
  assert.deepEqual(ids('lit review work 보고서 그래프'), null, 'review-work takes no writing companion');
  assert.deepEqual(ids('lit 아키텍처 재설계 다이어그램'), ['litwork', 'lit-crucible', 'lit-diagram-drawer']);
  assert.deepEqual(ids('lit +viz +deck +nope 정리'), ['lit-scientific-visualization', 'lit-pptx']);
  assert.deepEqual(planSkills('lit +viz +deck +nope 정리').cuts, [{ id: 'nope', reason: 'unknown alias' }]);
  assert.deepEqual(ids('lit 키네틱 타이포그래피 영상 만들어서 발표'), ['litwork', 'lit-typographic-motion'], 'a film wins over a bare 발표');
});

test('a plan above 8 companions keeps the first 8 and names each cut with its reason', () => {
  const plan = planSkills('lit 재설계: 키네틱 타이포그래피 영상 만들고 그래프, 다이어그램, 브리핑, 하이재킹, 보고서, 슬라이드, 대시보드');
  assert.equal(plan.skills.length, 9);
  assert.equal(plan.skills[0].id, 'litwork');
  assert.equal(plan.skills[1].id, 'lit-crucible');
  assert.deepEqual(plan.cuts, [{ id: 'frontend-ui-ux', reason: 'over 8 companions' }]);
});

test('the prompt hook writes this session plan under .grok/litgrok and prints nothing; a plain prompt writes none', (t) => {
  const fx = project(t);
  const plain = prompt(fx, '그래프와 피피티 만들어줘');
  assert.equal(plain.stdout, '');
  assert.equal(existsSync(planFile(fx)), false, 'a prompt without lit writes no plan');
  const result = prompt(fx, PROMPT);
  assert.equal(result.stdout, '', 'nothing is printed at prompt time');
  const saved = JSON.parse(readFileSync(planFile(fx), 'utf8'));
  assert.equal(saved.sessionId, 'session-a');
  assert.deepEqual(saved.skills.map(({ id }) => id), ['litwork', 'lit-scientific-visualization', 'lit-pptx']);
  prompt(fx, '고마워');
  assert.equal(existsSync(planFile(fx)), false, 'the next prompt without a plan clears the last one');
  prompt(fx, 'lit 정리 <teammate-message teammate_id="lead">그래프와 피피티</teammate-message>');
  assert.equal(existsSync(planFile(fx)), false, 'relayed agent text writes no plan');
});

test('the first tool call of the turn carries the plan line once', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT);
  const first = pre(fx);
  const context = first.json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(context, /Skill plan: 1 litwork \(lead\) → 2 lit-scientific-visualization → 3 lit-pptx/u);
  assert.match(context, /SKIP <id>: <reason>/u);
  assert.match(context, /lit-pptx:lit-pptx/u, 'a moved skill is named as its extension skill');
  const second = pre(fx);
  assert.doesNotMatch(second.stdout, /Skill plan:/u, 'the line is carried once');
});

test('Stop blocks once naming each planned skill neither loaded nor skipped, and the next stop passes', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT);
  post(fx, join(SKILLS, 'litwork', 'SKILL.md'));
  const first = stop(fx);
  assert.equal(first.json?.decision, 'block');
  assert.match(first.json.reason, /lit-scientific-visualization/u);
  assert.match(first.json.reason, /lit-pptx/u);
  assert.doesNotMatch(first.json.reason.split('neither loaded nor skipped:')[1], /\blitwork\b/u, 'a loaded skill is not named');
  assert.match(first.json.reason, /SKIP <id>: <reason>/u);
  assert.equal(stop(fx, { stopHookActive: true }).json, null, 'the continuation stop passes');
  assert.equal(stop(fx).json, null, 'it never loops');
});

test('a read of a moved skill counts only from its extension, never the same-name note in .grok/skills', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT);
  post(fx, join(SKILLS, 'litwork', 'SKILL.md'));
  post(fx, join(SKILLS, 'lit-pptx', 'SKILL.md'));
  mkdirSync(join(fx.root, '.grok', 'skills', 'lit-scientific-visualization'), { recursive: true });
  writeFileSync(join(fx.root, '.grok', 'skills', 'lit-scientific-visualization', 'SKILL.md'), readFileSync(join(SKILLS, 'lit-scientific-visualization', 'SKILL.md')));
  post(fx, '.grok/skills/lit-scientific-visualization/SKILL.md');
  const blocked = stop(fx);
  assert.equal(blocked.json?.decision, 'block', 'reading the notes loads nothing');
  assert.match(blocked.json.reason, /lit-pptx/u);
  assert.match(blocked.json.reason, /lit-scientific-visualization/u);

  const loaded = project(t);
  prompt(loaded, PROMPT);
  post(loaded, join(SKILLS, 'litwork', 'SKILL.md'));
  post(loaded, extensionSkill(loaded, 'lit-pptx'));
  post(loaded, extensionSkill(loaded, 'lit-scientific-visualization'));
  assert.equal(stop(loaded).json, null, 'every planned skill was loaded');
});

test('a SKIP line in the closing message counts, and a turn that ends on a question passes', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT);
  post(fx, join(SKILLS, 'litwork', 'SKILL.md'));
  const skipped = stop(fx, { lastAssistantMessage: 'Done.\nSKIP lit-pptx: the user wants a chart only\nSKIP lit-scientific-visualization: not installed' });
  assert.equal(skipped.json, null);

  const asking = project(t);
  prompt(asking, PROMPT);
  pre(asking, 'ask_user_question', { question: 'Which columns?' });
  assert.equal(stop(asking).json, null, 'a question tool call passes');
  const textual = project(t);
  prompt(textual, PROMPT);
  assert.equal(stop(textual, { lastAssistantMessage: '어떤 열을 그래프로 그릴까요?' }).json, null, 'a closing question passes');
});

test('two sessions in one project keep separate plans, and one session never reads the other', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT, 'session-a');
  prompt(fx, 'lit 보고서와 발표자료', 'session-b');
  assert.notEqual(planFile(fx, 'session-a'), planFile(fx, 'session-b'));
  assert.ok(existsSync(planFile(fx, 'session-a')) && existsSync(planFile(fx, 'session-b')));
  const b = stop(fx, {}, 'session-b');
  assert.match(b.json?.reason ?? '', /lit-docx/u);
  assert.doesNotMatch(b.json.reason, /lit-scientific-visualization/u, 'B names only its own plan');
  assert.equal(stop(fx, {}, 'session-c').json, null, 'a session without a plan passes');
  // A plan file copied under another session's key is refused: its recorded session id is not this one.
  writeFileSync(planFile(fx, 'session-c'), readFileSync(planFile(fx, 'session-a')));
  assert.equal(stop(fx, {}, 'session-c').json, null, 'another session plan is never read');
  assert.match(stop(fx, {}, 'session-a').json?.reason ?? '', /lit-scientific-visualization/u);
});

test('the check stays out of an active start-work run', (t) => {
  const fx = project(t);
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: fx.root });
  writeFileSync(join(fx.root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(fx.root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [ ] 1. First row\n\n## Done when\n\n- check: `node check.mjs`\n');
  prompt(fx, 'start-work plans/p.md');
  assert.ok(existsSync(join(fx.root, '.grok', 'litgrok', 'start-work', 'run.json')), 'the run started');
  prompt(fx, PROMPT);
  assert.equal(existsSync(planFile(fx)), false, 'no plan is written during a run');
  assert.doesNotMatch(stop(fx).stdout, /skill plan/iu);
});

test('the plan gate keeps its turn end, and the goal check still comes after the skill check', (t) => {
  const fx = project(t);
  prompt(fx, 'lit plan 보고서와 슬라이드');
  const gate = stop(fx);
  assert.match(gate.json?.reason ?? '', /lit-plan must persist/u, 'the plan gate blocks first');
  assert.doesNotMatch(gate.json.reason, /skill plan/iu);
  writeFileSync(join(fx.root, 'plans', 'x.md'), '# x\n\n## Todos\n\n- [ ] 1. Row\n');
  const skill = stop(fx, { stopHookActive: true });
  assert.match(skill.json?.reason ?? '', /lit-docx/u, 'then the skill check has its one block');

  const goal = project(t);
  writeFileSync(join(goal.root, 'package.json'), `${JSON.stringify({ name: 'g', scripts: { test: 'node --test' } })}\n`);
  prompt(goal, PROMPT);
  assert.ok(existsSync(join(goal.root, '.grok', 'litgrok', 'goal', 'consent.json')), 'the lit run asked its goal question');
  assert.match(stop(goal).json?.reason ?? '', /lit-pptx/u, 'the skill check blocks once');
  assert.match(stop(goal, { stopHookActive: true }).json?.reason ?? '', /LitGrok goal question/u, 'the goal question still comes');
  assert.equal(stop(goal, { stopHookActive: true }).json, null);
});
