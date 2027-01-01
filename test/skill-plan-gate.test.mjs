import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { EXTENSION_IDS } from '../bin/extensions.mjs';
import { SKILL_TRIGGERS, movedSkill, planSkills } from '../.grok/hooks/skill-plan.mjs';
import { entryFromPrompt } from '../.grok/hooks/workflow-stage.mjs';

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
  assert.deepEqual(ids('lit 엑셀로 가계부 만들어 줘 그리고 보고서도'), ['litwork', 'lit-docx', 'lit-xlsx']);
  assert.deepEqual(ids('lit plot the data in results.xlsx'), ['litwork', 'lit-scientific-visualization'], 'a bare xlsx file name is no spreadsheet request');
  assert.deepEqual(ids('lit +excel +deck'), ['lit-xlsx', 'lit-pptx']);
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

test('lit-schematic wins over lit-diagram-drawer, workflow routes lead, planning and read-only leads plan alone', () => {
  assert.deepEqual(ids('lit 열교환기 P&ID 다이어그램과 보고서 만들어줘'), ['litwork', 'lit-schematic', 'lit-docx']);
  // Companions belong to the later work: a planning or read-only lead keeps no plan, so the turn writes no plan file.
  for (const text of ['lit plan 보고서와 슬라이드', 'lit plan a dashboard with charts', 'lit start plans/x.md 그래프 그려줘', 'lit review 어디까지 했는지 브리핑',
    'lit research 그래프 그리는 법', 'lit brainstorm 발표자료 만들 아이디어', 'lit 계획 리뷰 그래프 그려줘']) {
    assert.equal(ids(text), null, text);
  }
  assert.deepEqual(ids('lit review work 보고서 그래프'), null, 'review-work takes no writing companion');
  assert.deepEqual(ids('lit 아키텍처 재설계 다이어그램'), ['litwork', 'lit-crucible', 'lit-diagram-drawer']);
  assert.deepEqual(ids('lit +viz +deck +nope 정리'), ['lit-scientific-visualization', 'lit-pptx']);
  assert.deepEqual(planSkills('lit +viz +deck +nope 정리').cuts, [{ id: 'nope', reason: 'unknown alias' }]);
  assert.deepEqual(ids('lit 키네틱 타이포그래피 영상 만들어서 발표'), ['litwork', 'lit-typographic-motion'], 'a film wins over a bare 발표');
});

test('a trigger noun plans its skill only with a make, write or draw verb; code work that names one plans nothing', () => {
  for (const text of ['lit 키워드 검색 고쳐줘', 'lit 패스워드 리셋 버그', 'lit 이 함수 문서화해줘', 'lit fix the word wrap', 'lit add a doc comment', 'lit fix the bug report parser',
    'lit 클립보드 복사 버튼 만들어줘', 'lit build the video player component', 'lit fix the dependency graph code', 'lit fix the chart tooltip']) {
    assert.equal(ids(text), null, text);
  }
  for (const [text, id] of [['lit 분기 실적 보고서 만들어줘', 'lit-docx'], ['lit write the quarterly report as a Word file', 'lit-docx'], ['lit 발표자료 만들어줘', 'lit-pptx'],
    ['lit 이 데이터로 그래프 그려줘', 'lit-scientific-visualization'], ['lit plot the isotherm data', 'lit-scientific-visualization'],
    ['lit draw an architecture diagram', 'lit-diagram-drawer'], ['lit 가사 영상 만들어줘', 'lit-typographic-motion']]) {
    assert.ok(ids(text)?.includes(id), `${text}: ${JSON.stringify(ids(text))}`);
  }
  // `계획 리뷰` leads review only as its own word, as the workflow row reads it; `리뷰해줘` is ordinary work.
  assert.deepEqual(ids('lit 계획 리뷰해줘 그래프 그려줘'), ['litwork', 'lit-scientific-visualization']);
  assert.equal(entryFromPrompt('lit 계획 리뷰해줘').discipline, undefined);
  assert.equal(entryFromPrompt('lit 계획 리뷰').discipline, 'review-work');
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
  const bold = project(t);
  prompt(bold, PROMPT);
  assert.equal(stop(bold, { lastAssistantMessage: '**어떤 열을 그래프로 그릴까요?**' }).json, null, 'a closing question in bold passes too');
});

test('re-entry: a lit prompt that continues a running workflow row does not ask for the lead again', (t) => {
  const PLOT = 'lit 이 데이터로 그래프 그려줘';
  const fresh = project(t);
  prompt(fresh, PLOT);
  post(fresh, extensionSkill(fresh, 'lit-scientific-visualization'));
  assert.match(stop(fresh).json?.reason ?? '', /neither loaded nor skipped: litwork/u, 'a first activation loads the lead');

  const again = project(t);
  prompt(again, 'lit 이 버그 고쳐줘');
  stop(again);
  prompt(again, PLOT);
  post(again, extensionSkill(again, 'lit-scientific-visualization'));
  assert.equal(stop(again).json, null, 'litwork is already active in this session');
  prompt(again, 'lit new 이 데이터로 그래프 그려줘');
  assert.match(stop(again).json?.reason ?? '', /neither loaded nor skipped: litwork/u, 'lit new starts over with the full activation');
});

test('a SKILL.md this session read in an earlier turn counts as loaded; a moved skill note still never does', (t) => {
  const fx = project(t);
  prompt(fx, '그래프 그리는 법 알려줘');
  post(fx, join(SKILLS, 'litwork', 'SKILL.md'));
  post(fx, extensionSkill(fx, 'lit-scientific-visualization'));
  stop(fx);
  prompt(fx, '고마워');
  stop(fx);
  prompt(fx, PROMPT);
  post(fx, extensionSkill(fx, 'lit-pptx'));
  assert.equal(stop(fx).json, null, 'litwork and the visualization skill were read earlier this session');

  const note = project(t);
  prompt(note, '정리해줘');
  post(note, join(SKILLS, 'lit-pptx', 'SKILL.md'));
  post(note, join(SKILLS, 'litwork', 'SKILL.md'));
  prompt(note, PROMPT);
  const blocked = stop(note).json?.reason ?? '';
  assert.match(blocked, /lit-pptx/u, 'an earlier read of the same-name note loads nothing');
  assert.doesNotMatch(blocked.split('neither loaded nor skipped:')[1], /\blitwork\b/u);
  assert.equal(stop(note, {}, 'session-b').json, null, 'another session inherits nothing');
});

// Grok Build knows a user's or project's skills by their bare names only, so it sends `/litgrok:<skill>` to the model as
// typed and loads no skill (seen in Grok Build 2.0.9).
test('/litgrok:<skill> has the model read the skill: on the first tool call, and once at Stop when it did not', (t) => {
  const fx = project(t);
  prompt(fx, '/litgrok:lit-comprehend the last change');
  const context = pre(fx).json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(context, /called `lit-comprehend`/u);
  assert.ok(context.includes(join(SKILLS, 'lit-comprehend', 'SKILL.md')), 'the note names the file that is there to read');
  assert.doesNotMatch(pre(fx).stdout, /lit-comprehend/u, 'said once');
  assert.match(stop(fx).json?.reason ?? '', /neither loaded nor skipped: lit-comprehend/u);
  assert.equal(stop(fx).json, null, 'it never loops');

  const read = project(t);
  prompt(read, '/litgrok:lit-comprehend the last change');
  post(read, join(SKILLS, 'lit-comprehend', 'SKILL.md'));
  assert.equal(stop(read).json, null, 'a skill that was read is not asked for');

  const inside = project(t);
  prompt(inside, 'compare the parsers, use /litgrok:litresearch for it. lit');
  assert.match(pre(inside).stdout, /called `litresearch`/u);

  for (const text of ['/lit-comprehend the last change', 'what does /litgrok:lit-team do?', '`/litgrok:lit-team` is a name', '/litgrok:nothing here', '/other:lit-team fix it']) {
    const quiet = project(t);
    prompt(quiet, text);
    assert.doesNotMatch(pre(quiet).stdout, /LitGrok: the user called/u, text);
  }
});

test('/litgrok:start-work and /litgrok:lit-plan do what the bare names do', (t) => {
  const fx = project(t);
  writeFileSync(join(fx.root, 'plans', 'a.md'), '# a\n\n## Todos\n\n- [ ] 1. write a.txt\n\n## Done when\n\ncheck: `node --version`\n');
  prompt(fx, '/litgrok:start-work plans/a.md');
  assert.ok(existsSync(join(fx.root, '.grok', 'litgrok', 'start-work')), 'the run starts');
  assert.match(pre(fx).stdout, /called `start-work`/u, 'and the model is led to the skill');
  const planning = project(t);
  prompt(planning, '/litgrok:lit-plan the cache rewrite');
  assert.match(stop(planning).json?.reason ?? '', /plans\//u, 'the plan gate holds the turn for its plan file');
});

test('two sessions in one project keep separate plans, and one session never reads the other', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT, 'session-a');
  prompt(fx, 'lit 보고서와 발표자료 만들어줘', 'session-b');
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
  assert.equal(existsSync(planFile(fx)), false, 'a planning turn writes no skill plan');
  const gate = stop(fx);
  assert.match(gate.json?.reason ?? '', /lit-plan must persist/u, 'the plan gate blocks first');
  assert.doesNotMatch(gate.json.reason, /skill plan/iu);
  writeFileSync(join(fx.root, 'plans', 'x.md'), '# x\n\n## Todos\n\n- [ ] 1. Row\n');
  const saved = stop(fx, { stopHookActive: true });
  assert.doesNotMatch(saved.stdout, /skill plan/iu, 'the approval question stays the last message of a planning turn');

  const goal = project(t);
  writeFileSync(join(goal.root, 'package.json'), `${JSON.stringify({ name: 'g', scripts: { test: 'node --test' } })}\n`);
  prompt(goal, PROMPT);
  assert.ok(existsSync(join(goal.root, '.grok', 'litgrok', 'goal', 'consent.json')), 'the lit run asked its goal question');
  assert.match(stop(goal).json?.reason ?? '', /lit-pptx/u, 'the skill check blocks once');
  assert.match(stop(goal, { stopHookActive: true }).json?.reason ?? '', /LitGrok goal question/u, 'the goal question still comes');
  assert.equal(stop(goal, { stopHookActive: true }).json, null);
});

// ---- Plan 2B group 6 (D-O): the suggestion tier for a prompt without `lit` -------------------------------

const ledgerRecords = (fx) => {
  const directory = join(fx.root, '.grok', 'litgrok', 'session-ledger');
  return existsSync(directory)
    ? readdirSync(directory).filter((name) => name.endsWith('.jsonl')).flatMap((name) => readFileSync(join(directory, name), 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)))
    : [];
};

// Grok Build's plugin registry as `grok plugin install` leaves it: one repo per installed extension plugin.
function installExtension(fx, id) {
  const store = join(fx.home, '.grok', 'installed-plugins');
  mkdirSync(store, { recursive: true });
  const path = join(store, `${id}-0000abcd`);
  const registry = { version: 1, repos: { [`${id}-0000abcd`]: { kind: { type: 'Local', source_path: `/shelf/variants/litgrok/${id}` }, path, plugins: { [id]: { version: '0.1.0' } } } } };
  writeFileSync(join(store, 'registry.json'), JSON.stringify(registry));
}

test('QUIET-NO-LIT a prompt without lit offers no extension skill that is not installed, and says nothing at all', (t) => {
  const fx = project(t);
  prompt(fx, 'draw a flowchart of the login steps and save it as login.mmd');
  const first = pre(fx);
  assert.doesNotMatch(first.stdout, /skill suggestion/iu, 'an extension that is not installed is not advertised');
  assert.doesNotMatch(first.stdout, /extensions install/u, 'no install line without lit');
  assert.equal(first.stdout, '', 'nothing is left to offer, so the call carries no context');
  assert.equal(ledgerRecords(fx).filter((record) => record.signal === 'skill-suggest').length, 0);
  assert.equal(existsSync(planFile(fx)), false, 'no offer is written');
});

test('QUIET-NO-LIT a lit prompt still plans a moved skill that is not installed', (t) => {
  const fx = project(t);
  prompt(fx, 'lit draw a flowchart of the login steps');
  const planned = pre(fx).json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(planned, /Skill plan: 1 litwork \(lead\) → 2 lit-diagram-drawer/u);
  assert.match(planned, /lit-diagram-drawer:lit-diagram-drawer/u);
});

test('D-O a prompt without lit that matches a rule gets one suggestion on the first tool call, with none, and one ledger record', (t) => {
  const fx = project(t);
  installExtension(fx, 'lit-diagram-drawer');
  const sent = prompt(fx, 'draw a flowchart of the login steps and save it as login.mmd');
  assert.equal(sent.stdout, '', 'the prompt hook prints nothing, the host would drop it');
  const first = pre(fx);
  const context = first.json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(context, /skill suggestion/iu);
  assert.match(context, /lit-diagram-drawer/u);
  assert.match(context, /\bnone\b/u, 'the model may decline');
  assert.match(context, /lit-diagram-drawer:lit-diagram-drawer/u, 'a moved skill is named as its extension skill');
  assert.doesNotMatch(context, /extensions install/u, 'an installed extension needs no install line');
  assert.doesNotMatch(pre(fx).stdout, /skill suggestion/iu, 'the offer comes once a turn');
  const records = ledgerRecords(fx).filter((record) => record.signal === 'skill-suggest');
  assert.equal(records.length, 1, 'one record of the offer');
  assert.deepEqual(records[0].skills, ['lit-diagram-drawer']);
  assert.equal(stop(fx).stdout, '', 'a suggestion is never a Stop block');
  prompt(fx, 'thanks');
  assert.doesNotMatch(pre(fx).stdout, /skill suggestion/iu, 'the next turn without a match offers nothing');
  assert.equal(ledgerRecords(fx).filter((record) => record.signal === 'skill-suggest').length, 1);
});

test('D-O a prompt that no rule matches, a lit prompt and a prompt in a start-work run get no suggestion', (t) => {
  const fx = project(t);
  prompt(fx, 'rename the helper in notes.md');
  assert.doesNotMatch(pre(fx).stdout, /skill suggestion/iu);
  prompt(fx, 'lit draw a flowchart of the login steps');
  const planned = pre(fx).json?.hookSpecificOutput?.additionalContext ?? '';
  assert.match(planned, /Skill plan:/u, 'a lit prompt keeps its plan');
  assert.doesNotMatch(planned, /skill suggestion/iu);
  assert.equal(ledgerRecords(fx).filter((record) => record.signal === 'skill-suggest').length, 0);
  // During this session's start-work run the offer is never written, whatever the prompt says.
  const run = project(t);
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: run.root });
  writeFileSync(join(run.root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(run.root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [ ] 1. First row\n\n## Done when\n\n- check: `node check.mjs`\n');
  prompt(run, 'start-work plans/p.md');
  assert.ok(existsSync(join(run.root, '.grok', 'litgrok', 'start-work', 'run.json')), 'the run started');
  prompt(run, 'draw a flowchart of the login steps and save it as login.mmd');
  assert.equal(existsSync(planFile(run)), false, 'no suggestion is written during a run');
  assert.doesNotMatch(pre(run).stdout, /skill suggestion/iu);
  assert.equal(ledgerRecords(run).filter((record) => record.signal === 'skill-suggest').length, 0);
});

test('D-O the skill-suggest record is not a tool call: the status line still shows the tool in flight', (t) => {
  const status = (fx) => {
    const input = { session_id: 'session-a', cwd: fx.root, workspace: { current_dir: fx.root }, model: { display_name: 'Grok 4.5' }, turn: { started_at_ms: Date.now() - 5000 }, context_window: { used_percentage: 10, context_window_size: 2000000 } };
    const env = { ...process.env, HOME: fx.home, LITGROK_HUD_STATE_ROOT: fx.hud, LITGROK_HUD_COLOR: '0', COLUMNS: '160', TERM: 'xterm-256color' };
    for (const key of ['NO_COLOR', 'LITGROK_HUD_LINES', 'CI']) delete env[key];
    return spawnSync(process.execPath, [join(HOOKS, 'lit-status-line.mjs')], { cwd: fx.root, encoding: 'utf8', env, input: `${JSON.stringify(input)}\n` }).stdout;
  };
  // The live step is drawn while a workflow stage is set, so a lit prompt first opens one; the next prompt has no lit.
  const control = project(t);
  prompt(control, 'lit rename the helper in notes.md');
  prompt(control, 'rename the helper in notes.md too');
  pre(control, 'inspect_widget', {});
  assert.match(status(control), /inspect_widget/u, 'the harness shows a tool in flight');
  const fx = project(t);
  installExtension(fx, 'lit-diagram-drawer');
  prompt(fx, 'lit rename the helper in notes.md');
  prompt(fx, 'draw a flowchart of the login steps and save it as login.mmd');
  pre(fx, 'inspect_widget', {});
  assert.equal(ledgerRecords(fx).filter((record) => record.signal === 'skill-suggest').length, 1);
  assert.match(status(fx), /inspect_widget/u, 'the suggestion record did not replace the call in flight');
  assert.equal(ledgerRecords(fx).filter((record) => record.event === 'PreToolUse' && !record.tool).length, 0, 'no PreToolUse record without a tool');
});

test('D-O the suggestion rules keep recall at 0.85 or more and near-miss false positives at 0.10 or less', async () => {
  const { suggestSkills } = await import('../.grok/hooks/skill-plan.mjs');
  const offered = (text) => suggestSkills(text).map(({ id }) => id);
  const positives = [
    ['draw a flowchart of the login steps', 'lit-diagram-drawer'], ['make an architecture diagram of the services', 'lit-diagram-drawer'],
    ['서비스 구성도를 그려줘', 'lit-diagram-drawer'], ['create a sequence diagram for the checkout flow', 'lit-diagram-drawer'],
    ['plot the isotherm data from results.csv as a figure', 'lit-scientific-visualization'], ['이 측정 데이터로 그래프 그려줘', 'lit-scientific-visualization'],
    ['make a scatter plot of the experiment results in data.csv', 'lit-scientific-visualization'], ['draw a P&ID for the reactor feed loop', 'lit-schematic'],
    ['반응기 공정도를 그려줘', 'lit-schematic'], ['make an isometric cutaway of the heat exchanger', 'lit-schematic'],
    ['가사 영상 만들어줘', 'lit-typographic-motion'], ['make a kinetic typography video for the intro', 'lit-typographic-motion'],
  ];
  const nearMisses = [
    'what is a flowchart', 'explain how the dependency graph is built', '이 그래프 DB 쿼리가 뭐야', 'fix the chart tooltip bug', 'add a chart component to the dashboard',
    'build the graph database layer', 'write the report on the experiment results', 'plot twist: rename the helper', 'edit the video and trim the first ten seconds',
    'fix the P&ID tag parser', 'document the diagram module', 'clean up the data loader',
  ];
  const hit = positives.filter(([text, id]) => offered(text).includes(id)).length;
  const falsePositives = nearMisses.filter((text) => offered(text).length > 0);
  assert.ok(hit / positives.length >= 0.85, `recall ${hit}/${positives.length}`);
  assert.ok(falsePositives.length / nearMisses.length <= 0.10, `near misses offered: ${falsePositives.join(' | ')}`);
  assert.deepEqual(offered('lit draw a flowchart of the login steps'), [], 'a lit prompt is planned, never offered');
  assert.deepEqual(offered('lit-plan draw a flowchart of the login steps'), []);
});

test('a planned skill whose extension is not installed gets one yes/no install question and a skip on no, never a load order', (t) => {
  const fx = project(t);
  prompt(fx, PROMPT);
  const note = pre(fx).json.hookSpecificOutput.additionalContext;
  assert.match(note, /Not installed here: lit-scientific-visualization, lit-pptx\. Ask the user one yes\/no question \(default No, their language\): yes runs `litgrok extensions install lit-scientific-visualization lit-pptx --yes`.*grok plugin install --trust, so Grok Build trusts the extension's code\. On an explicit yes run it yourself.*on no write `SKIP <id>: not installed` and do not ask again this session/u);
  post(fx, join(SKILLS, 'litwork', 'SKILL.md'));
  const reason = stop(fx).json.reason;
  assert.match(reason, /lit-pptx \(not installed here: ask the user the one yes\/no install question, then load it from its installed path or write `SKIP lit-pptx: not installed`\)/u);
  assert.doesNotMatch(reason, /from its installed extension/u);

  const installed = project(t);
  mkdirSync(join(installed.home, '.grok', 'installed-plugins'), { recursive: true });
  writeFileSync(join(installed.home, '.grok', 'installed-plugins', 'registry.json'), JSON.stringify({ repos: { r: { plugins: { 'lit-pptx': {}, 'lit-scientific-visualization': {} } } } }));
  prompt(installed, PROMPT);
  assert.doesNotMatch(pre(installed).json.hookSpecificOutput.additionalContext, /Not installed here/u);
  assert.match(stop(installed).json.reason, /lit-pptx \(as `lit-pptx:lit-pptx` from its installed extension/u);
});
