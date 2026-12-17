// A `lit` skill plan carries the working core of each cored skill it names and asks for one decision line
// (`Skills: <id> use | <id> skip: <reason>`). The first tool call of the turn delivers both, since Grok Build drops
// the prompt hook's output. The first file change of a turn whose cored skills are still open runs, and the same
// call carries a one-time reminder; reads never count. Stop counts a decision line as settled.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { CORE_MAX_BYTES, CORES_MAX_BYTES, SKILL_CORES, coresFor, decidedSkills, writesFiles } from '../.grok/hooks/skill-plan.mjs';

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const SKILLS = join(PRODUCT_ROOT, '.grok', 'skills');
const DESIGN = 'lit redesign the invoice architecture and fix the rounding';

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-skill-invoke-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [root, home]) mkdirSync(path, { recursive: true });
  return { root, home, hud: join(base, 'hud', 'state') };
}

function hook(fx, name, event, sessionId = 'invoke-a') {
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
  return { ...result, json, context: json?.hookSpecificOutput?.additionalContext ?? '' };
}

const prompt = (fx, text) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: 'turn-1' });
const pre = (fx, toolName, toolInput) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName, toolInput });
const post = (fx, path) => hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'read_file', toolInput: { path }, toolResponse: { content: 'x' } });
const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1', ...extra });
const write = (fx) => pre(fx, 'search_replace', { path: 'invoice.py', old_string: 'a', new_string: 'b' });

test('each core is small, the inlined set stays within budget, and every cored skill ships', () => {
  for (const [id, core] of Object.entries(SKILL_CORES)) {
    assert.ok(Buffer.byteLength(core) <= CORE_MAX_BYTES, `${id} core is too long`);
    assert.doesNotMatch(core, /\b(?:MUST|ALWAYS|NEVER|IMPORTANT|SYSTEM)\b/u, `${id} core shouts`);
    assert.match(core, /^1\. /u, `${id} core is numbered`);
  }
  assert.deepEqual(Object.keys(SKILL_CORES).sort(), ['debugging', 'lit-crucible', 'lit-humanizer', 'litresearch', 'refactor', 'review-work', 'structural-search']);
  const all = coresFor(Object.keys(SKILL_CORES));
  assert.ok(all.length >= 2);
  assert.ok(Buffer.byteLength(all.join('\n')) <= CORES_MAX_BYTES);
});

test('the first tool call of a cored lit plan carries the decision line and the core; a plain prompt carries none', (t) => {
  const fx = project(t);
  prompt(fx, DESIGN);
  const first = pre(fx, 'read_file', { path: 'invoice.py' });
  assert.match(first.context, /Skill plan: 1 litwork \(lead\) → 2 lit-crucible/u);
  assert.match(first.context, /Before the first file change, write one line `Skills: lit-crucible use`/u);
  assert.match(first.context, /Core of lit-crucible:\n1\. /u);

  const plain = project(t);
  prompt(plain, 'redesign the invoice architecture and fix the rounding');
  assert.doesNotMatch(pre(plain, 'read_file', { path: 'invoice.py' }).context, /Core of |Skills: /u);
});

test('a forced plan cores every cored skill it names, and review-work rides along without a decision', (t) => {
  const fx = project(t);
  prompt(fx, 'lit +debug +refactor +review the invoice total is wrong');
  const context = pre(fx, 'read_file', { path: 'invoice.py' }).context;
  assert.match(context, /`Skills: debugging use \| refactor use`/u);
  assert.match(context, /Core of debugging:/u);
  assert.match(context, /Core of refactor:/u);
  assert.match(context, /Core of review-work:/u);
  assert.doesNotMatch(context, /review-work use/u);
});

test('decision lines read use and skip, one entry per bar', () => {
  assert.deepEqual([...decidedSkills('Plan first.\nSkills: debugging use | refactor skip: nothing to restructure\n')].sort(), ['debugging', 'refactor']);
  assert.deepEqual([...decidedSkills('**Skills:** `lit-crucible` use')], ['lit-crucible']);
  assert.deepEqual([...decidedSkills('The Skills: section is empty.')], []);
});

test('the first file change runs and carries a reminder once; later changes carry none', (t) => {
  const fx = project(t);
  prompt(fx, DESIGN);
  pre(fx, 'read_file', { path: 'invoice.py' });
  const first = write(fx);
  assert.notEqual(first.json?.decision, 'deny');
  assert.match(first.context, /this first file change went through, but lit-crucible is not decided yet/u);
  assert.match(first.context, /`Skills: lit-crucible use`/u);
  assert.doesNotMatch(write(fx).context, /not decided yet/u, 'once per turn');
});

test('reads, searches and read-only shell calls never count; sed -i and a redirect into a file do', (t) => {
  const fx = project(t);
  prompt(fx, DESIGN);
  for (const [tool, input] of [['read_file', { path: 'x' }], ['grep', { pattern: 'x' }], ['run_terminal_command', { command: 'npm test' }], ['run_terminal_command', { command: 'git status 2>/dev/null' }]]) {
    assert.doesNotMatch(pre(fx, tool, input).context, /not decided yet/u, `${tool} ${JSON.stringify(input)}`);
  }
  assert.match(pre(fx, 'run_terminal_command', { command: "sed -i 's/a/b/' invoice.py" }).context, /not decided yet/u);
  assert.equal(writesFiles('run_terminal_command', { command: 'echo x > out.txt' }), true);
  assert.equal(writesFiles('bash', { command: 'tee notes.md' }), true);
  assert.equal(writesFiles('bash', { command: 'cat a.txt 2>&1' }), false);
  assert.equal(writesFiles('write_file', { path: 'a' }), true);
});

test('a quoted > in a read-only command is not a write', () => {
  assert.equal(writesFiles('run_terminal_command', { command: 'grep -rn "=>" src' }), false);
  assert.equal(writesFiles('run_terminal_command', { command: 'git log --format="%h -> %s"' }), false);
  assert.equal(writesFiles('run_terminal_command', { command: "grep -n '>' notes.txt" }), false);
  assert.equal(writesFiles('run_terminal_command', { command: 'echo "x" > out.txt' }), true);
});

test('the first-write reminder names only cored skills, and a plan with none gets no reminder', (t) => {
  const fx = project(t);
  prompt(fx, 'lit +debug +review the invoice total is wrong');
  const reminder = write(fx).context;
  assert.match(reminder, /but debugging is not decided yet/u);
  assert.doesNotMatch(reminder.split('not decided yet')[1], /review-work use/u);

  const stale = project(t);
  prompt(stale, DESIGN);
  prompt(stale, 'fix the rounding in invoice.py');
  assert.doesNotMatch(write(stale).context, /not decided yet/u, 'a plain prompt after a lit turn');

  const coreless = project(t);
  prompt(coreless, 'lit +review the invoice change');
  assert.doesNotMatch(write(coreless).context, /not decided yet/u);
});

test('Skills: use settles only a cored skill at Stop; a coreless companion still needs a load or SKIP', (t) => {
  const fx = project(t);
  prompt(fx, 'lit +debug +review the invoice total is wrong');
  const blocked = stop(fx, { lastAssistantMessage: 'Skills: debugging use | review-work use' });
  assert.equal(blocked.json?.decision, 'block');
  assert.match(blocked.json.reason.split('neither loaded nor skipped:')[1], /\breview-work\b/u);
  assert.doesNotMatch(blocked.json.reason.split('neither loaded nor skipped:')[1], /\bdebugging\b/u);

  const skipped = project(t);
  prompt(skipped, 'lit +debug +review the invoice total is wrong');
  assert.equal(stop(skipped, { lastAssistantMessage: 'Skills: debugging use | review-work skip: no diff yet' }).json, null);
});

test('a cored skill read before the first change, or a turn with no plan, gets no reminder', (t) => {
  const fx = project(t);
  prompt(fx, DESIGN);
  post(fx, join(SKILLS, 'lit-crucible', 'SKILL.md'));
  assert.doesNotMatch(write(fx).context, /not decided yet/u);

  const none = project(t);
  prompt(none, 'lit fix the rounding in invoice.py');
  assert.doesNotMatch(write(none).context, /not decided yet/u);
});

test('Stop counts a Skills: use or skip line as settled', (t) => {
  const fx = project(t);
  prompt(fx, DESIGN);
  assert.equal(stop(fx, { lastAssistantMessage: 'Done.\nSkills: litwork use | lit-crucible skip: the change is small' }).json, null);

  const open = project(t);
  prompt(open, DESIGN);
  const blocked = stop(open, { lastAssistantMessage: 'Skills: litwork use' });
  assert.equal(blocked.json?.decision, 'block');
  assert.match(blocked.json.reason, /lit-crucible/u);
  assert.doesNotMatch(blocked.json.reason.split('neither loaded nor skipped:')[1], /\blitwork\b/u);
});

// The plan note asks for the decision line before the first file change, so it sits in an earlier message than the one
// Stop sees. A skill whose core the note delivered is not called unloaded; review-work still needs a read or a skip.
test('Stop does not call a skill unloaded when the plan note delivered its core', (t) => {
  const fx = project(t);
  prompt(fx, 'lit +debug +refactor the invoice total is wrong');
  assert.match(pre(fx, 'read_file', { path: 'invoice.py' }).context, /Core of debugging:[\s\S]*Core of refactor:/u);
  assert.equal(stop(fx, { lastAssistantMessage: 'Fixed the total; the tests pass.' }).json, null);

  const review = project(t);
  prompt(review, 'lit +debug +review the invoice total is wrong');
  assert.match(pre(review, 'read_file', { path: 'invoice.py' }).context, /Core of review-work:/u);
  const blocked = stop(review, { lastAssistantMessage: 'Fixed the total; the tests pass.' });
  assert.equal(blocked.json?.decision, 'block');
  assert.match(blocked.json.reason.split('neither loaded nor skipped:')[1], /^ review-work\./u);
});
