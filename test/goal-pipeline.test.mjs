import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { after, describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';

import { answerGoalPrompt, goalTurnEnd, loopGoalNotice, offerLoopGoal, readGoalOwner, sweepGoal } from '../.grok/hooks/lit-goal.mjs';
import { CHECK_CAP_MS } from '../.grok/hooks/start-work-run.mjs';
import { entryFromPrompt } from '../.grok/hooks/workflow-stage.mjs';
import { FALSIFY_TIMEOUT_MS, GOAL_ANSWERS, GOAL_MAX_CHARS, GOAL_STATUS, compileCondition, conditionHash, consentAnswer, goalGuide, lintCondition, parseDoneWhen } from '../.grok/skills/lit-plan/scripts/goal-condition.mjs';
import { LOOP_STATUS, compileLoopCondition, detectCheck, falsifyLoop, normalizeGoalObjective, proposeLoopGoal } from '../.grok/hooks/lit-loop-goal.mjs';
import { proposeGoal } from '../.grok/skills/lit-plan/scripts/goal-propose.mjs';
import * as goalCondition from '../.grok/skills/lit-plan/scripts/goal-condition.mjs';
import { buildPlanSkeleton } from '../.grok/skills/lit-plan/scripts/scaffold-plan.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const skills = join(root, '.grok', 'skills');
const temp = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-goal-')));
after(() => rmSync(temp, { recursive: true, force: true }));

const PLAN = '# Cache\n\n## Todos\n- [x] 1. Scope\n- [ ] 2. Build\n\n## Done when\n- check: `npm test`\n';
let counter = 0;
const project = (plan = PLAN) => {
  const cwd = join(temp, `p${counter++}`);
  mkdirSync(join(cwd, 'plans'), { recursive: true });
  writeFileSync(join(cwd, 'plans', 'cache.md'), plan);
  return cwd;
};
const failing = () => ({ status: 1 });
const passing = () => ({ status: 0 });

describe('Done when compiler and lint', () => {
  it('compiles one condition bound to the plan and the check', () => {
    const done = parseDoneWhen(PLAN);
    assert.deepEqual(done, { ok: true, check: 'npm test' });
    const built = compileCondition({ plan: 'plans/cache.md', check: done.check });
    assert.match(built.condition, /^Every row in plans\/cache\.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns \[lit:[0-9a-f]{8}\]$/u);
    assert.equal(compileCondition({ plan: 'plans/cache.md', check: 'npm test' }).condition, built.condition, 'deterministic');
  });

  it('rejects a missing block, a placeholder, judgment words, outward-only success and an over-long condition', () => {
    assert.equal(parseDoneWhen('# x\n').ok, false);
    assert.match(parseDoneWhen(buildPlanSkeleton('demo')).reason, /placeholder/u, 'the scaffold ships a placeholder');
    assert.match(lintCondition('c', 'npm test works').reasons.join(), /judgment words/u);
    assert.match(lintCondition('c', 'node check.mjs 잘 동작').reasons.join(), /judgment words/u);
    assert.match(lintCondition('c', 'git pu' + 'sh origin main').reasons.join(), /push, publish or release/u);
    assert.match(lintCondition('c', 'curl https://example.com').reasons.join(), /not an allowlisted.*npm test.*go on without a goal\)/u);
    assert.match(lintCondition('x'.repeat(GOAL_MAX_CHARS + 1), 'npm test').reasons.join(), /over 500/u);
    assert.equal(compileCondition({ plan: `plans/${'a'.repeat(480)}.md`, check: 'npm test' }).ok, false);
    assert.deepEqual(lintCondition('c', 'npm run check:version').reasons, []);
  });

  it('a check script outside the project is no goal, and no project command starts to find out', () => {
    const cwd = project(PLAN.replace('npm test', 'node ../elsewhere/check.mjs'));
    const { line, consent } = proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.match(line, /^Approve plan and start work\? \(yes \/ no\)\nNo goal set: .*outside the project/u);
    assert.equal(consent.condition, null);
    assert.ok(FALSIFY_TIMEOUT_MS <= CHECK_CAP_MS, 'a check that passes the question fits the turn-end cap');
  });

  it('a plan with rows but no open row gets no goal; a plan with an open row or no rows is offered one', () => {
    const closed = proposeGoal({ cwd: project(PLAN.replace('- [ ] 2.', '- [x] 2.')), planArg: 'plans/cache.md' });
    assert.equal(closed.line, 'Approve plan and start work? (yes / no)\nNo goal set: plans/cache.md has no open row');
    assert.equal(closed.consent.condition, null);
    assert.match(proposeGoal({ cwd: project(), planArg: 'plans/cache.md' }).line, /^Approve plan and start work\? \(yes \/ yes goal \/ edit \/ no\)\nGoal: /u);
    const rowless = PLAN.replace(/- \[[ x]\] \d\. \w+\n/gu, '');
    assert.match(proposeGoal({ cwd: project(rowless), planArg: 'plans/cache.md' }).line, /^Approve plan and start work\? \(yes \/ yes goal/u);
  });

  it('proposing a plan goal starts no project command: a check that would write a marker file never runs', () => {
    const cwd = project(PLAN);
    writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'marker', scripts: { test: 'node -e "require(\'fs\').writeFileSync(\'MARKER\', \'ran\')"' } }));
    const marker = join(cwd, 'MARKER');
    const result = spawnSync(process.execPath, [join(skills, 'lit-plan', 'scripts', 'goal-propose.mjs'), 'plans/cache.md'], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: cwd } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^Approve plan and start work\? \(yes \/ yes goal \/ edit \/ no\)\nGoal: \/goal Every row in plans\/cache\.md is ticked and `npm test` exits 0/u);
    assert.equal(existsSync(marker), false, 'the check did not run at proposal');
    assert.equal(existsSync(join(cwd, '.grok', 'litgrok', 'goal', 'consent.json')), true, 'the question is recorded');
    // The user's yes starts the work; the check itself still waits for the work's own rows and the turn-end check.
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 'marker-session', prompt: 'yes goal' }).did, 'started-armed');
    assert.equal(existsSync(marker), false, 'answering runs no check either');
  });

  it('the goal module no longer holds a dry run of the plan check', () => {
    assert.equal(typeof goalCondition.falsify, 'undefined');
    const source = readFileSync(join(skills, 'lit-plan', 'scripts', 'goal-propose.mjs'), 'utf8') + readFileSync(join(skills, 'lit-plan', 'scripts', 'goal-condition.mjs'), 'utf8');
    assert.doesNotMatch(source, /spawnSync|falsify\(/u);
  });
});

describe('goal-propose and consent', () => {
  it('prints the consent question and records its hash', () => {
    const cwd = project();
    const { line, consent } = proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.equal(line, GOAL_STATUS.asked(consent.condition));
    assert.match(line, /^Approve plan and start work\? \(yes \/ yes goal \/ edit \/ no\)\nGoal: \/goal Every row in plans\/cache\.md is ticked and `npm test` exits 0, or the latest reply starts with WAITING-ON-USER:, or after 30 turns \[lit:[0-9a-f]{8}\]$/u);
    const saved = JSON.parse(readFileSync(join(cwd, '.grok', 'litgrok', 'goal', 'consent.json'), 'utf8'));
    assert.equal(saved.hash, conditionHash(saved.condition));
    assert.match(saved.scopeHash, /^[0-9a-f]{16}$/u, 'the charter and scope lines are hashed at question time');
    assert.equal(readFileSync(join(cwd, '.grok', 'litgrok', '.gitignore'), 'utf8'), '*\n');
  });

  it('without a settable goal it still asks to approve and start, with the one reason line', () => {
    const cwd = project('# Cache\n\n## Todos\n- [ ] 1. Build\n');
    const { line, consent } = proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.equal(line, 'Approve plan and start work? (yes / no)\nNo goal set: the plan has no `## Done when` block');
    assert.equal(consent.condition, null);
    assert.equal(consent.hash, conditionHash('start plans/cache.md'));
    const closed = project(PLAN.replace('- [ ] 2.', '- [x] 2.'));
    assert.match(proposeGoal({ cwd: closed, planArg: 'plans/cache.md' }).line, /^Approve plan and start work\? \(yes \/ no\)\nNo goal set: /u, 'a refused goal still offers the start');
  });

  it('says why no goal is set, and a goal: never plan never gets one', () => {
    const never = project(`goal: never\n${PLAN}`);
    assert.match(proposeGoal({ cwd: never, planArg: 'plans/cache.md' }).line, /^No goal set: this plan is marked goal: never$/u);
    assert.equal(existsSync(join(never, '.grok', 'litgrok', 'goal', 'consent.json')), false, 'a read-only plan is never offered a start');
    assert.equal(answerGoalPrompt({ workspaceRoot: never, sessionId: 's1', prompt: 'yes' }).did, 'none');
    assert.match(proposeGoal({ cwd: project(), planArg: '../x.md' }).line, /^No goal set: /u);
    const cwd = project();
    mkdirSync(join(cwd, '.grok', 'litgrok'), { recursive: true });
    symlinkSync(temp, join(cwd, '.grok', 'litgrok', 'goal'));
    assert.match(proposeGoal({ cwd, planArg: 'plans/cache.md' }).line, /not a plain directory/u);
  });

  it('only an exact yes to a live question arms; edit keeps it; no and stale answers set nothing', () => {
    assert.equal(consentAnswer(' Yes '), 'yes');
    assert.equal(consentAnswer('yes please'), null);
    assert.equal(consentAnswer('ㅇㅇ'), null);
    assert.equal(consentAnswer(' Yes  Goal '), 'yes goal');
    assert.equal(consentAnswer('yes goal please'), null);
    const now = Date.now();
    const cwd = project();
    proposeGoal({ cwd, planArg: 'plans/cache.md', now });
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'sure', now }).did, 'none');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'edit', now }).did, 'edit');
    assert.equal(readGoalOwner(cwd), null);
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now: now + 121 * 60_000 }).did, 'none', 'a stale question');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes goal', now: now + 90 * 60_000 }).did, 'started-armed', 'a yes goal 90 minutes later still answers');
    assert.equal(readGoalOwner(cwd).sessionId, 's1');
    assert.equal(existsSync(join(cwd, '.grok', 'litgrok', 'goal', 'consent.json')), false, 'a question is answered once');
    const declined = project();
    proposeGoal({ cwd: declined, planArg: 'plans/cache.md', now });
    assert.equal(answerGoalPrompt({ workspaceRoot: declined, sessionId: 's1', prompt: 'no', now }).did, 'declined');
    assert.equal(readGoalOwner(declined), null);
  });

  it('a tampered consent record is not live', () => {
    const now = Date.now();
    const cwd = project();
    proposeGoal({ cwd, planArg: 'plans/cache.md', now });
    const path = join(cwd, '.grok', 'litgrok', 'goal', 'consent.json');
    const consent = JSON.parse(readFileSync(path, 'utf8'));
    writeFileSync(path, JSON.stringify({ ...consent, condition: `${consent.condition} or anything` }));
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now }).did, 'none');
  });
});

describe('yes starts start-work; yes goal also arms the goal', () => {
  const ledgerOf = (cwd, id) => {
    mkdirSync(join(cwd, '.grok', 'litgrok', 'session-ledger'), { recursive: true });
    return join(cwd, '.grok', 'litgrok', 'session-ledger', `${id}.jsonl`);
  };
  const answerLine = (cwd) => JSON.parse(readFileSync(join(cwd, '.grok', 'litgrok', 'goal', 'answer.json'), 'utf8')).line;

  it('an exact yes starts the work with no goal, even when the plan has a check', () => {
    const now = Date.now();
    const cwd = project();
    const { consent } = proposeGoal({ cwd, planArg: 'plans/cache.md', now });
    const ledgerFile = ledgerOf(cwd, 's1');
    const result = answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', ledgerFile, now });
    assert.equal(result.did, 'started');
    assert.equal(result.plan, 'plans/cache.md');
    assert.equal(answerLine(cwd), 'Plan approved; start-work is running plans/cache.md. No goal set: you answered yes');
    assert.equal(JSON.parse(readFileSync(ledgerFile.replace(/\.jsonl$/u, '.workflow.json'), 'utf8')).stage, 'work');
    const owner = readGoalOwner(cwd);
    assert.ok(owner, 'the owner record is intact');
    assert.equal(owner.condition, null);
    assert.equal(owner.id, consent.id);
    const handOff = goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' });
    assert.equal(handOff.start, true, 'the start is still handed over');
    assert.match(handOff.reason, /the user approved plans\/cache\.md with yes\. Load/u);
    writeFileSync(join(cwd, 'plans', 'cache.md'), PLAN.replace('- [ ] 2.', '- [x] 2.'));
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).block, false, 'no goal, no goal check');
  });

  it('yes goal is no answer to a question that offers no goal', () => {
    const cwd = project('# Cache\n\n## Todos\n- [ ] 1. Build\n');
    proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes goal' }).did, 'none');
    assert.equal(readGoalOwner(cwd), null);
    assert.equal(existsSync(join(cwd, '.grok', 'litgrok', 'goal', 'consent.json')), true, 'the question still waits');
  });

  it('an exact yes goal moves the row to work, arms the goal, and the Stop of that turn hands over start-work', () => {
    const now = Date.now();
    const cwd = project();
    const { consent } = proposeGoal({ cwd, planArg: 'plans/cache.md', now });
    const ledgerFile = ledgerOf(cwd, 's1');
    const result = answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes goal', ledgerFile, now });
    assert.equal(result.did, 'started-armed');
    assert.equal(answerLine(cwd), GOAL_STATUS.started('plans/cache.md', consent.id, consent.condition));
    assert.equal(JSON.parse(readFileSync(ledgerFile.replace(/\.jsonl$/u, '.workflow.json'), 'utf8')).stage, 'work', 'the same row change /start-work makes');
    const owner = readGoalOwner(cwd);
    assert.equal(owner.condition, consent.condition);
    assert.ok(owner.start.at);
    const handOff = goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' });
    assert.equal(handOff.block, true);
    assert.equal(handOff.start, true);
    assert.match(handOff.reason, /^LitGrok start-work \[lit:[0-9a-f]{8}\]: the user approved plans\/cache\.md with yes goal\. Load the start-work skill and run that plan now/u);
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).block, false, 'handed over once; an open row keeps working');
  });

  it('a yes without a goal starts the work only and never holds for a goal', () => {
    const cwd = project('# Cache\n\n## Todos\n- [ ] 1. Build\n');
    proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes' }).did, 'started');
    assert.match(answerLine(cwd), /^Plan approved; start-work is running plans\/cache\.md\. No goal set: /u);
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).start, true);
    writeFileSync(join(cwd, 'plans', 'cache.md'), '# Cache\n\n## Todos\n- [x] 1. Build\n');
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).block, false, 'no goal, no goal check');
  });

  it('edit asks again, no and silence start nothing', () => {
    const cwd = project();
    proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'edit' }).did, 'edit');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'make it faster' }).did, 'none', 'any other prompt is silence');
    assert.equal(readGoalOwner(cwd), null);
    assert.equal(existsSync(join(cwd, '.grok', 'litgrok', 'goal', 'consent.json')), true, 'the question still waits');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'no' }).did, 'declined');
    assert.equal(readGoalOwner(cwd), null);
    assert.equal(existsSync(join(cwd, '.grok', 'litgrok', 'goal', 'answer.json')), false);
  });

  it('a refused start arms no goal and says why in one line', () => {
    const gone = project();
    proposeGoal({ cwd: gone, planArg: 'plans/cache.md' });
    rmSync(join(gone, 'plans', 'cache.md'));
    const missing = answerGoalPrompt({ workspaceRoot: gone, sessionId: 's1', prompt: 'yes' });
    assert.equal(missing.did, 'refused');
    assert.equal(missing.status, 'Not started, no goal set: plans/cache.md was not found');
    assert.equal(readGoalOwner(gone), null);
    assert.equal(answerLine(gone), missing.status);

    const busy = project();
    proposeGoal({ cwd: busy, planArg: 'plans/cache.md' });
    const other = ledgerOf(busy, 'other-session');
    writeFileSync(other.replace(/\.jsonl$/u, '.workflow.json'), JSON.stringify({ sessionId: 'other-session', stage: 'work', ended: false, updatedAt: new Date().toISOString() }));
    const refused = answerGoalPrompt({ workspaceRoot: busy, sessionId: 's1', prompt: 'yes', ledgerFile: ledgerOf(busy, 's1') });
    assert.equal(refused.did, 'refused');
    assert.match(refused.status, /^Not started, no goal set: another session's start-work is running \(session other-se\)$/u);
    assert.equal(readGoalOwner(busy), null);
    assert.equal(existsSync(join(busy, '.grok', 'litgrok', 'session-ledger', 's1.workflow.json')), false, 'the row did not move');
  });
});

describe('turn-end check, cancel and sweep', () => {
  const armed = () => {
    const now = Date.now();
    const cwd = project();
    proposeGoal({ cwd, planArg: 'plans/cache.md', now });
    answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes goal', now });
    goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' });
    return cwd;
  };

  it('holds the turn once when every row is ticked, then closes the record', () => {
    const cwd = armed();
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).block, false, 'an open row keeps working');
    writeFileSync(join(cwd, 'plans', 'cache.md'), PLAN.replace('- [ ] 2.', '- [x] 2.'));
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 'other' }).block, false, 'another session is never held');
    const first = goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' });
    assert.equal(first.block, true);
    assert.match(first.reason, /Run `npm test` once now/u);
    assert.match(first.reason, /Goal met and cleared \[lit:[0-9a-f]{8}\]/u);
    const second = goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' });
    assert.equal(second.block, false);
    assert.ok(readGoalOwner(cwd).closed, 'closed after the one hold');
  });

  it('lit cancel closes only this session\'s own record', () => {
    const cwd = armed();
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 'other', prompt: 'lit cancel' }).did, 'none');
    const cancelled = answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'lit cancel' });
    assert.equal(cancelled.did, 'cleared');
    assert.match(cancelled.status, /^LitGrok goal cleared \(lit cancel\) \[lit:[0-9a-f]{8}\]$/u);
  });

  it('a new session closes a record a crashed session left armed', () => {
    const cwd = armed();
    assert.equal(sweepGoal({ workspaceRoot: cwd, sessionId: 's1' }).did, 'none', 'its own session keeps it');
    assert.equal(sweepGoal({ workspaceRoot: cwd, sessionId: 's2' }).did, 'swept');
    assert.match(readGoalOwner(cwd).closed.why, /session ended/u);
  });

  it('the installed hooks arm on yes and hold the turn through the real Stop command', () => {
    const cwd = project();
    proposeGoal({ cwd, planArg: 'plans/cache.md' });
    const hook = (name, event) => spawnSync(process.execPath, [join(root, '.grok', 'hooks', name)], {
      cwd,
      encoding: 'utf8',
      input: JSON.stringify({ sessionId: 'hook-s', cwd, workspaceRoot: cwd, ...event }),
      env: { PATH: process.env.PATH, HOME: join(temp, 'home'), TMPDIR: join(temp, 'tmp'), GROK_HOOK_EVENT: event.hookEventName, GROK_HOOK_NAME: name.replace(/\.mjs$/u, ''), GROK_SESSION_ID: 'hook-s', GROK_WORKSPACE_ROOT: cwd },
    });
    mkdirSync(join(temp, 'tmp'), { recursive: true });
    const prompt = hook('user-prompt-submit.mjs', { hookEventName: 'UserPromptSubmit', prompt: 'yes goal' });
    assert.equal(prompt.status, 0, prompt.stderr);
    assert.equal(prompt.stdout, '', 'the prompt hook prints nothing');
    assert.equal(readGoalOwner(cwd)?.sessionId, 'hook-s');
    const last = (run) => JSON.parse(run.stdout.trim().split('\n').at(-1));
    const handOff = hook('stop.mjs', { hookEventName: 'Stop' });
    assert.equal(handOff.status, 0, handOff.stderr);
    assert.equal(last(handOff).decision, 'block');
    assert.match(last(handOff).reason, /^LitGrok start-work \[lit:[0-9a-f]{8}\]/u, 'the yes turn ends with the start-work hand-off');
    writeFileSync(join(cwd, 'plans', 'cache.md'), PLAN.replace('- [ ] 2.', '- [x] 2.'));
    const stop = hook('stop.mjs', { hookEventName: 'Stop' });
    assert.equal(stop.status, 0, stop.stderr);
    const decision = last(stop);
    assert.equal(decision.decision, 'block');
    // The yes also started the start-work run, whose own driver runs the Done-when check in place of the advisory one.
    assert.match(decision.reason, /Every row of `plans\/cache\.md` is ticked, but its Done-when check `npm test` (?:exited|timed out)/u);
    assert.doesNotMatch(decision.reason, /LitGrok goal \[lit:/u);
  });
});

describe('goal wording across the payload', () => {
  const readOnly = ['lit-adhd', 'lit-brainstorm', 'ultra-brainstorm', 'lit-comprehend', 'lit-handoff', 'review-work', 'litresearch', 'lit-crucible'];

  it('read-only skills carry goal: never in their frontmatter', () => {
    for (const id of readOnly) {
      const head = /^---\n([\s\S]*?)\n---/u.exec(readFileSync(join(skills, id, 'SKILL.md'), 'utf8'))[1];
      assert.match(head, /^goal: never$/mu, id);
    }
  });

  it('lit-plan asks once at approval with the fixed lines', () => {
    const plan = readFileSync(join(skills, 'lit-plan', 'SKILL.md'), 'utf8');
    for (const line of ['Approve plan and start work? (yes / yes goal / edit / no)', 'Goal: /goal <condition>', 'Approve plan and start work? (yes / no)', 'No goal set: <reason>', 'No goal set: you answered yes', '.grok/litgrok/goal/answer.json', 'Not started: the approval was not recorded. Type /start-work <plan> to run it.', 'Your own goal is active; LitGrok left it alone.', 'Goal met and cleared [lit:<id>]', 'LitGrok goal cleared (lit cancel) [lit:<id>]']) {
      assert.ok(plan.includes(line), line);
    }
  });

  it('every quote of the approval question offers yes goal, and none says to edit the plan for a goal', () => {
    const files = ['.grok/skills/lit-plan/SKILL.md', '.grok/skills/litgoal/SKILL.md', '.grok/skills/start-work/SKILL.md', '.grok/rules/00-litgrok.md', 'README.md', 'README_ko-KR.md', 'docs/npm/README.md', 'docs/npm/README_ko-KR.md', 'docs/guide.md', 'docs/guide_ko-KR.md', 'docs/reference.md', 'docs/reference_ko-KR.md', 'AGENTS.md'];
    for (const file of files) {
      const text = readFileSync(join(root, file), 'utf8');
      assert.doesNotMatch(text, /Approve plan, start work and set goal|\(yes \/ edit \/ no\)/u, file);
      assert.doesNotMatch(text, /(?:edit|delete|remove|drop)[^.\n]{0,40}(?:the plan|Done when)[^.\n]{0,40}(?:goal|목표)/iu, file);
      if (/Approve plan and start work\? \(yes \/ no\)/u.test(text)) assert.match(text, /\(yes \/ yes goal \/ edit \/ no\)/u, file);
    }
    for (const file of ['README.md', 'README_ko-KR.md', 'docs/npm/README.md', 'docs/npm/README_ko-KR.md', 'docs/guide.md', 'docs/guide_ko-KR.md']) {
      assert.match(readFileSync(join(root, file), 'utf8'), /`yes goal`/u, file);
    }
  });

  it('no skill says to call a goal tool "if available"', () => {
    const walk = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => (entry.isDirectory() ? walk(join(dir, entry.name)) : entry.name.endsWith('.md') ? [join(dir, entry.name)] : []));
    for (const file of [...walk(skills), join(root, '.grok', 'rules', '00-litgrok.md')]) {
      const text = readFileSync(file, 'utf8');
      assert.doesNotMatch(text, /(?:get|create|update)_goal[^\n]*if (?:it is )?available|may offer native \/goal/iu, file);
    }
  });
});

describe('lit run: one yes arms a goal without a plan', () => {
  const GOAL = (cwd) => join(cwd, '.grok', 'litgrok', 'goal');
  const goalFiles = (cwd) => (existsSync(GOAL(cwd)) ? readdirSync(GOAL(cwd)).filter((name) => !name.endsWith('.tmp')).sort() : []);
  const readGoal = (cwd, name) => JSON.parse(readFileSync(join(GOAL(cwd), name), 'utf8'));
  const loopProject = (script = 'node -e "process.exit(1)"', manifest = 'package.json') => {
    const cwd = join(temp, `loop${counter++}`);
    mkdirSync(cwd, { recursive: true });
    if (manifest === 'package.json') writeFileSync(join(cwd, manifest), JSON.stringify({ name: 'demo', scripts: { test: script } }));
    else if (manifest) writeFileSync(join(cwd, manifest), '');
    return cwd;
  };
  const first = (prompt, before = null) => ({ prompt, entry: entryFromPrompt(prompt), before });
  const show = (cwd, sessionId = 's1') => assert.equal(loopGoalNotice({ workspaceRoot: cwd, sessionId }).kind, 'ask');
  const offer = (cwd, prompt, extra = {}) => offerLoopGoal({ workspaceRoot: cwd, sessionId: 's1', ...first(prompt), ...extra });

  it('compiles a condition from the check and the objective, and refuses a check that passes now', () => {
    const built = compileLoopCondition({ objective: 'fix the login redirect', check: 'npm test' });
    assert.match(built.condition, /^`npm test` exits 0 and this is done: fix the login redirect \[lit:[0-9a-f]{8}\]$/u);
    assert.equal(compileLoopCondition({ objective: 'fix the login redirect', check: 'npm test' }).condition, built.condition, 'deterministic');
    assert.equal(compileLoopCondition({ objective: 'x'.repeat(GOAL_MAX_CHARS), check: 'npm test' }).ok, false);
    assert.equal(falsifyLoop({ cwd: temp, check: 'npm test', run: failing }).ok, true);
    assert.match(falsifyLoop({ cwd: temp, check: 'npm test', run: passing }).reason, /already passes/u);
    assert.match(falsifyLoop({ cwd: temp, check: 'npm test', run: () => ({ error: { code: 'ETIMEDOUT' } }) }).reason, /did not finish/u);
    assert.match(falsifyLoop({ cwd: temp, check: 'npm test', run: () => ({ status: 127 }) }).reason, /cannot run here/u);
    assert.equal(normalizeGoalObjective('rotate api_key=abc123secret now [lit:deadbeef]\n/goal clear'), 'rotate [REDACTED] now');
    assert.match(normalizeGoalObjective('run rm -rf build then ship'), /\[UNSAFE_COMMAND_REDACTED\]/u);
    assert.equal(normalizeGoalObjective('y'.repeat(400)).length, 180);
  });

  it('finds the project test command from its manifest', () => {
    assert.equal(detectCheck(loopProject()), 'npm test');
    assert.equal(detectCheck(loopProject('', 'pytest.ini')), 'pytest');
    assert.equal(detectCheck(loopProject('', 'pyproject.toml')), 'pytest');
    assert.equal(detectCheck(loopProject('', 'Cargo.toml')), 'cargo test');
    assert.equal(detectCheck(loopProject('', 'go.mod')), 'go test ./...');
    assert.equal(detectCheck(loopProject('', null)), null);
    const noScript = loopProject();
    writeFileSync(join(noScript, 'package.json'), JSON.stringify({ name: 'x', scripts: {} }));
    assert.equal(detectCheck(noScript), null, 'a package without a test script has no test command');
  });

  it('goal-propose --loop --check dry-runs the check and asks, or refuses and records nothing', () => {
    const cwd = loopProject();
    const { line, consent } = proposeLoopGoal({ cwd, check: 'npm test', objective: 'fix the login redirect', run: failing });
    assert.match(line, /^Set goal for this lit-loop: \/goal `npm test` exits 0 and this is done: fix the login redirect \[lit:[0-9a-f]{8}\]\? \(yes \/ no\)$/u);
    assert.equal(line, LOOP_STATUS.asked(consent.condition));
    assert.equal(consent.kind, 'loop');
    assert.equal(consent.plan, null);
    assert.equal(consent.hash, conditionHash(consent.condition));
    assert.deepEqual(goalFiles(cwd), ['consent.json']);
    for (const [name, args, run, reason] of [
      ['green', { check: 'npm test', objective: 'add a flag' }, passing, /already passes/u],
      ['push', { check: 'git pu' + 'sh', objective: 'ship it' }, failing, /push, publish or release/u],
      ['foreign', { check: 'curl https://example.com', objective: 'ship it' }, failing, /not an allowlisted/u],
      ['empty', { check: 'npm test', objective: '   ' }, failing, /name what the loop should finish/u],
      ['missing', { check: 'npm test', objective: 'add a flag' }, () => ({ error: { code: 'ENOENT' } }), /cannot run here/u],
    ]) {
      const bare = loopProject();
      const refused = proposeLoopGoal({ cwd: bare, ...args, run });
      assert.match(refused.line, /^No goal set: /u, name);
      assert.match(refused.line, reason, name);
      assert.equal(refused.consent, undefined, name);
      assert.deepEqual(goalFiles(bare), [], name);
    }
    const secret = proposeLoopGoal({ cwd: loopProject(), check: 'npm test', objective: 'rotate api_key=abc123secret now', run: failing });
    assert.doesNotMatch(JSON.stringify(secret), /abc123secret/u);
  });

  it('the script takes --loop --check <cmd> and the rest as the objective', () => {
    const cwd = loopProject();
    const result = spawnSync(process.execPath, [join(skills, 'lit-plan', 'scripts', 'goal-propose.mjs'), '--loop', '--check', 'npm test', 'fix', 'the', 'redirect'], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: join(temp, 'home') } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^Set goal for this lit-loop: \/goal `npm test` exits 0 and this is done: fix the redirect \[lit:[0-9a-f]{8}\]\? \(yes \/ no\)\n\n> \*\*▶ Answer: set goal for this lit-loop\*\*\n/u);
    assert.ok(result.stdout.endsWith(`\n\n${goalGuide('loop', readGoal(cwd, 'consent.json').condition)}\n`), 'the guide follows the line');
    assert.ok(readGoal(cwd, 'consent.json').asked, 'the model prints this line itself, so nothing asks again');
  });

  it('with skills only (no .grok/hooks) --loop says why no goal is set instead of crashing', () => {
    const lone = join(temp, 'skills-only', 'skills', 'lit-plan', 'scripts');
    mkdirSync(lone, { recursive: true });
    for (const file of ['goal-propose.mjs', 'goal-condition.mjs']) writeFileSync(join(lone, file), readFileSync(join(skills, 'lit-plan', 'scripts', file)));
    const result = spawnSync(process.execPath, [join(lone, 'goal-propose.mjs'), '--loop', '--check', 'npm test', 'fix', 'it'], { cwd: loopProject(), encoding: 'utf8', env: { PATH: process.env.PATH, HOME: join(temp, 'home') } });
    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /^No goal set: /u);
  });

  it('the first activation of a run route records the question without running the check', () => {
    const marker = join(temp, `ran${counter}`);
    const cwd = loopProject(`node -e "require('fs').writeFileSync('${marker}','1');process.exit(1)"`);
    const result = offer(cwd, 'lit fix the login redirect');
    assert.equal(result.did, 'asked');
    assert.equal(result.line, LOOP_STATUS.asked(result.condition));
    assert.match(result.condition, /^`npm test` exits 0 and this is done: fix the login redirect \[lit:[0-9a-f]{8}\]$/u);
    const consent = readGoal(cwd, 'consent.json');
    assert.equal(consent.kind, 'loop');
    assert.equal(consent.plan, null);
    assert.equal(consent.sessionId, 's1');
    assert.equal(consent.condition, result.condition);
    assert.equal(consent.asked, undefined, 'the hook cannot show it; the next tool call or the Stop does');
    assert.equal(existsSync(marker), false, 'no test run in the hook');
    assert.match(offer(loopProject(), 'litwork add a flag').condition, /this is done: add a flag \[lit:/u);
    assert.match(offer(loopProject(), 'lit loop add a flag').condition, /this is done: add a flag \[lit:/u);
    assert.match(offer(loopProject(), 'lit new add a flag', { before: { stage: 'work' } }).condition, /this is done: add a flag \[lit:/u, 'a restart is a fresh first activation');
    assert.match(offer(loopProject(), 'lit add a flag', { before: { stage: 'done' } }).condition, /this is done: add a flag \[lit:/u);
  });

  it('a request that ends with lit asks the goal question with the words before it', () => {
    const done = (prompt, objective) => {
      const result = offer(loopProject(), prompt);
      assert.equal(result.did, 'asked', prompt);
      assert.equal(result.condition.replace(/ \[lit:[0-9a-f]{8}\]$/u, ''), `\`npm test\` exits 0 and this is done: ${objective}`, prompt);
    };
    done('fix the login redirect lit', 'fix the login redirect');
    done('로그인 버튼 고쳐줘 lit', '로그인 버튼 고쳐줘');
    done('로그인 버튼 고쳐줘. 부탁해 lit', '로그인 버튼 고쳐줘. 부탁해');
    done('fix the login redirect lit.', 'fix the login redirect');
    done('fix the login redirect litwork', 'fix the login redirect');
    done('로그인 버튼 고쳐줘 lit-loop', '로그인 버튼 고쳐줘');
    done('lit-loop 로그인 버튼 고쳐줘', '로그인 버튼 고쳐줘');
    for (const prompt of ['lit', 'lit.', 'lit!', 'litwork ?', 'lit-loop ...', 'please lit fix it', 'what does lit-loop do?', 'cancel lit', 'lit-plan a cache lit']) {
      assert.equal(offer(loopProject(), prompt).did, 'none', prompt);
    }
    assert.equal(offer(loopProject(), 'also the lexer lit', { before: { stage: 'work' } }).did, 'none', 'a trailing repeat continues');
  });

  it('asks nothing for a repeat, a named discipline, no test command, no objective, or an owned or pending goal', () => {
    const none = (cwd, prompt, extra) => assert.equal(offer(cwd, prompt, extra).did, 'none', prompt);
    none(loopProject(), 'lit also the lexer', { before: { stage: 'work' } });
    none(loopProject(), 'lit also the lexer', { before: { stage: 'plan' } });
    for (const prompt of ['lit plan a cache', 'lit-plan a cache', 'lit review work', 'lit cancel', 'lit start plans/x.md', 'lit adhd', 'lit team ship it', 'lit goal ship it', 'lit brainstorm names', 'lit', 'lit   ', 'start-work plans/x.md', 'please lit fix it', 'yes']) none(loopProject(), prompt);
    none(loopProject('', null), 'lit fix the login redirect');
    none(loopProject('', 'Cargo.toml'), 'lit fix the login redirect', { sessionId: '' });
    none(loopProject('', 'Cargo.toml'), 'litwork fix', { entry: null });
    const owned = loopProject();
    mkdirSync(GOAL(owned), { recursive: true });
    writeFileSync(join(GOAL(owned), 'owner.json'), JSON.stringify({ condition: 'c', plan: 'plans/x.md', hash: conditionHash('c'), id: 'a', sessionId: 's9' }));
    none(owned, 'lit fix the login redirect');
    const pending = loopProject();
    proposeGoal({ cwd: pending, planArg: 'plans/none.md' });
    assert.equal(offer(pending, 'lit fix the login redirect').did, 'asked', 'a plan that never existed leaves no question behind');
    const twice = loopProject();
    assert.equal(offer(twice, 'lit fix the login redirect').did, 'asked');
    none(twice, 'lit fix the login redirect again', { before: { stage: 'work' } });
    const fenced = loopProject();
    none(fenced, '```\nlit fix the login redirect\n```');
  });

  it('only an exact yes arms it; no, edit and any other prompt drop the question; nothing starts', () => {
    const now = Date.now();
    const cwd = loopProject();
    const { condition } = offer(cwd, 'lit fix the login redirect', { now });
    show(cwd);
    const ledgerFile = join(cwd, '.grok', 'litgrok', 'session-ledger', 's1.jsonl');
    mkdirSync(join(cwd, '.grok', 'litgrok', 'session-ledger'), { recursive: true });
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 'other', prompt: 'yes', ledgerFile, now }).did, 'none', 'another session cannot answer it');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', ledgerFile, now: now + 121 * 60_000 }).did, 'none', 'a stale question');
    assert.equal(readGoalOwner(cwd), null);
    offer(cwd, 'lit fix the login redirect', { now });
    show(cwd);
    const yes = answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: ' YES ', ledgerFile, now });
    assert.equal(yes.did, 'loop-armed');
    assert.equal(yes.status, LOOP_STATUS.armed(yes.id, condition));
    assert.match(yes.status, /^LitGrok goal armed \[lit:[0-9a-f]{8}\]\. Grok Build takes \/goal only from you; paste: \/goal `npm test` exits 0 and this is done: fix the login redirect/u);
    assert.equal(readGoal(cwd, 'answer.json').line, yes.status);
    const owner = readGoalOwner(cwd);
    assert.equal(owner.condition, condition);
    assert.equal(owner.plan, null);
    assert.equal(owner.start, undefined, 'a lit run starts no start-work');
    assert.equal(existsSync(ledgerFile.replace(/\.jsonl$/u, '.workflow.json')), false, 'the workflow row did not move');
    assert.deepEqual(goalFiles(cwd), ['answer.json', 'owner.json'], 'the question is answered once');
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).start, undefined);

    for (const [prompt, did] of [['no', 'declined'], ['edit', 'none'], ['make it faster', 'none'], ['yes please', 'none']]) {
      const fresh = loopProject();
      offer(fresh, 'lit fix the login redirect', { now });
      show(fresh);
      assert.equal(answerGoalPrompt({ workspaceRoot: fresh, sessionId: 's1', prompt, now }).did, did, prompt);
      assert.equal(readGoalOwner(fresh), null, prompt);
      assert.equal(existsSync(join(GOAL(fresh), 'consent.json')), false, `${prompt} drops the question`);
    }
    const tampered = loopProject();
    offer(tampered, 'lit fix the login redirect', { now });
    show(tampered);
    const consent = readGoal(tampered, 'consent.json');
    writeFileSync(join(GOAL(tampered), 'consent.json'), JSON.stringify({ ...consent, condition: `${consent.condition} or anything` }));
    assert.equal(answerGoalPrompt({ workspaceRoot: tampered, sessionId: 's1', prompt: 'yes', now }).did, 'none');
  });

  it('a yes before the question was shown answers something else: no goal is set', () => {
    const cwd = loopProject();
    offer(cwd, 'lit fix the login redirect');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes' }).did, 'none');
    assert.equal(readGoalOwner(cwd), null);
    assert.equal(existsSync(join(GOAL(cwd), 'consent.json')), false, 'the unseen question is dropped');
  });

  it('a plan question is untouched by the loop rules', () => {
    const cwd = project();
    proposeGoal({ cwd, planArg: 'plans/cache.md' });
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'make it faster' }).did, 'none');
    assert.equal(existsSync(join(GOAL(cwd), 'consent.json')), true, 'silence still leaves the plan question waiting');
  });

  it('the question reaches the model once through the notice, and the yes answer once more', () => {
    const now = Date.now();
    const cwd = loopProject();
    assert.equal(loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1', now }), null, 'nothing asked, nothing to say');
    const { condition } = offer(cwd, 'lit fix the login redirect', { now });
    assert.equal(loopGoalNotice({ workspaceRoot: cwd, sessionId: 'other', now }), null);
    const ask = loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1', now });
    assert.equal(ask.kind, 'ask');
    assert.ok(ask.text.includes(LOOP_STATUS.asked(condition)), ask.text);
    assert.match(ask.text, /never type or send \/goal yourself/iu);
    assert.equal(loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1', now }), null, 'asked once');
    answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now });
    const armed = loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1', now });
    assert.equal(armed.kind, 'armed');
    assert.ok(armed.text.includes(LOOP_STATUS.armed(readGoalOwner(cwd).id, condition)), armed.text);
    assert.equal(loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1', now }), null, 'told once');
    assert.equal(goalTurnEnd({ workspaceRoot: cwd, sessionId: 's1' }).block, false, 'a loop goal has no plan rows to hold the turn for');
  });

  it('the goal question is shown once: the notice and the litwork skill both forbid a second copy in the closing reply', () => {
    const now = Date.now();
    const cwd = loopProject();
    offer(cwd, 'lit fix the login redirect', { now });
    const ask = loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1', now });
    assert.match(ask.text, /do not repeat it in (your|the) closing reply/iu, ask.text);
    const litwork = readFileSync(join(dirname(fileURLToPath(import.meta.url)), '..', '.grok', 'skills', 'litwork', 'SKILL.md'), 'utf8');
    assert.match(litwork, /do not repeat it in (your|the) closing reply/iu);
    assert.doesNotMatch(litwork, /with the question shown beside it/u);
  });

  it('lit cancel closes the loop record and a new session sweeps a dead one', () => {
    const now = Date.now();
    const cwd = loopProject();
    offer(cwd, 'lit fix the login redirect', { now });
    show(cwd);
    answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now });
    assert.equal(sweepGoal({ workspaceRoot: cwd, sessionId: 's1' }).did, 'none');
    assert.equal(answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'lit cancel', now }).did, 'cleared');
    assert.equal(offer(cwd, 'lit new fix another thing', { now, before: { stage: 'work' } }).did, 'asked', 'a closed record leaves room for a new question');
    show(cwd);
    answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now });
    assert.equal(sweepGoal({ workspaceRoot: cwd, sessionId: 's2' }).did, 'swept');
  });

  it('a finished loop goal does not block the next question; another live session\'s still does', () => {
    const now = Date.now();
    const cwd = loopProject();
    offer(cwd, 'lit fix the login redirect', { now });
    show(cwd);
    answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now });
    assert.ok(readGoalOwner(cwd) && !readGoalOwner(cwd).closed, 'armed and open');
    assert.equal(offer(cwd, 'lit new add a flag', { now, before: { stage: 'work' } }).did, 'asked', 'the same session starting a fresh run replaces its own finished goal');
    show(cwd);
    answerGoalPrompt({ workspaceRoot: cwd, sessionId: 's1', prompt: 'yes', now });
    assert.notEqual(readGoalOwner(cwd).id, undefined);
    const other = loopProject();
    offer(other, 'lit fix the login redirect', { now, sessionId: 's9' });
    show(other, 's9');
    answerGoalPrompt({ workspaceRoot: other, sessionId: 's9', prompt: 'yes', now });
    assert.equal(offer(other, 'lit fix the footer', { now: now + 60_000 }).did, 'none', 'another session still owns a young goal');
    assert.equal(offer(other, 'lit fix the footer', { now: now + 25 * 3_600_000 }).did, 'asked', 'a loop goal expires after 24 h');
    const plan = loopProject();
    mkdirSync(GOAL(plan), { recursive: true });
    const owner = { condition: 'c', plan: 'plans/x.md', hash: conditionHash('c'), id: 'a', sessionId: 's1', armedAt: new Date(now - 48 * 3_600_000).toISOString() };
    writeFileSync(join(GOAL(plan), 'owner.json'), JSON.stringify(owner));
    assert.equal(offer(plan, 'lit fix the login redirect', { now }).did, 'none', 'a plan owner keeps its own clearing rules');
  });

  it('the installed hooks record the question, put it before the model at the first tool call, and arm on yes', () => {
    const cwd = loopProject();
    mkdirSync(join(temp, 'tmp'), { recursive: true });
    const hook = (name, event) => spawnSync(process.execPath, [join(root, '.grok', 'hooks', name)], {
      cwd,
      encoding: 'utf8',
      input: JSON.stringify({ sessionId: 'loop-s', cwd, workspaceRoot: cwd, ...event }),
      env: { PATH: process.env.PATH, HOME: join(temp, 'home'), TMPDIR: join(temp, 'tmp'), GROK_HOOK_EVENT: event.hookEventName, GROK_HOOK_NAME: name.replace(/\.mjs$/u, ''), GROK_SESSION_ID: 'loop-s', GROK_WORKSPACE_ROOT: cwd },
    });
    const last = (run) => JSON.parse(run.stdout.trim().split('\n').at(-1));
    const prompt = hook('user-prompt-submit.mjs', { hookEventName: 'UserPromptSubmit', prompt: 'lit fix the login redirect' });
    assert.equal(prompt.status, 0, prompt.stderr);
    assert.equal(prompt.stdout, '', 'the host drops what a prompt hook prints, so it prints nothing');
    assert.deepEqual(goalFiles(cwd), ['consent.json']);
    const before = hook('pre-tool-use.mjs', { hookEventName: 'PreToolUse', toolName: 'run_terminal_cmd', toolInput: { command: 'ls' } });
    assert.equal(before.status, 0, before.stderr);
    const context = last(before).hookSpecificOutput.additionalContext;
    assert.match(context, /Set goal for this lit-loop: \/goal `npm test` exits 0 and this is done: fix the login redirect \[lit:[0-9a-f]{8}\]\? \(yes \/ no\)/u);
    assert.equal(hook('pre-tool-use.mjs', { hookEventName: 'PreToolUse', toolName: 'run_terminal_cmd', toolInput: { command: 'ls' } }).stdout, '', 'the next tool call carries nothing');
    assert.equal(hook('stop.mjs', { hookEventName: 'Stop' }).stdout, '', 'asked already, so the Stop does not hold the turn');
    const yes = hook('user-prompt-submit.mjs', { hookEventName: 'UserPromptSubmit', prompt: 'yes' });
    assert.equal(yes.status, 0, yes.stderr);
    assert.equal(readGoalOwner(cwd)?.sessionId, 'loop-s');
    const stop = hook('stop.mjs', { hookEventName: 'Stop' });
    assert.equal(stop.status, 0, stop.stderr);
    assert.equal(last(stop).decision, 'block');
    assert.match(last(stop).reason, /LitGrok goal armed \[lit:[0-9a-f]{8}\]\. Grok Build takes \/goal only from you; paste: \/goal `npm test`/u);
    assert.doesNotMatch(last(stop).reason, /start-work/u);
    assert.equal(hook('stop.mjs', { hookEventName: 'Stop' }).stdout, '', 'told once');
  });

  it('a first turn with no tool call still gets the question from the Stop hook', () => {
    const cwd = loopProject();
    mkdirSync(join(temp, 'tmp'), { recursive: true });
    const hook = (name, event) => spawnSync(process.execPath, [join(root, '.grok', 'hooks', name)], {
      cwd,
      encoding: 'utf8',
      input: JSON.stringify({ sessionId: 'loop-t', cwd, workspaceRoot: cwd, ...event }),
      env: { PATH: process.env.PATH, HOME: join(temp, 'home'), TMPDIR: join(temp, 'tmp'), GROK_HOOK_EVENT: event.hookEventName, GROK_HOOK_NAME: name.replace(/\.mjs$/u, ''), GROK_SESSION_ID: 'loop-t', GROK_WORKSPACE_ROOT: cwd },
    });
    hook('user-prompt-submit.mjs', { hookEventName: 'UserPromptSubmit', prompt: 'lit fix the login redirect' });
    const stop = hook('stop.mjs', { hookEventName: 'Stop' });
    assert.equal(JSON.parse(stop.stdout.trim().split('\n').at(-1)).decision, 'block');
    assert.match(stop.stdout, /Set goal for this lit-loop: \/goal /u);
    hook('user-prompt-submit.mjs', { hookEventName: 'UserPromptSubmit', prompt: 'lit also handle the 404' });
    assert.deepEqual(goalFiles(cwd), [], 'a repeat asks nothing and the old question was dropped');
  });

  it('litwork says how the question arrives and keeps the script fallback', () => {
    const litwork = readFileSync(join(skills, 'litwork', 'SKILL.md'), 'utf8');
    for (const line of ['Set goal for this lit-loop: /goal <condition>? (yes / no)', 'goal-propose.mjs --loop --check "<check>" <objective>', 'No goal set: <reason>', 'LitGrok goal armed [lit:<id>]. Grok Build takes /goal only from you; paste: /goal <condition>']) {
      assert.ok(litwork.includes(line), line);
    }
    assert.match(litwork, /advisory/u);
    assert.match(litwork, /starts no start-work/u);
  });

  it('D-OC5 the goal question after RED never replaces the work of a one-shot run', () => {
    const litwork = readFileSync(join(skills, 'litwork', 'SKILL.md'), 'utf8');
    const fallback = litwork.slice(litwork.indexOf('Without a test command the hook asks nothing.'), litwork.indexOf('LitGrok does not ship:'));
    assert.ok(fallback.length > 100, 'the no-test-command paragraph is found');
    assert.doesNotMatch(fallback, /end the reply with the line/u, 'the reply no longer ends on the question');
    assert.match(fallback, /never replaces the work/u);
    assert.match(fallback, /one-shot run/u);
    assert.match(fallback, /go on with the work/u);
  });
});

describe('answer guide under each goal question', () => {
  const readGoal = (cwd, name) => JSON.parse(readFileSync(join(cwd, '.grok', 'litgrok', 'goal', name), 'utf8'));
  const tableRows = (guide) => guide.split('\n').filter((row) => /^> \| \*\*`/u.test(row));
  const guideProject = (files) => {
    const cwd = join(temp, `guide${counter++}`);
    mkdirSync(join(cwd, 'plans'), { recursive: true });
    for (const [name, text] of Object.entries(files)) writeFileSync(join(cwd, name), text);
    return cwd;
  };

  it('every question is built from the same answers its guide lists, in the same order', () => {
    assert.deepEqual(GOAL_ANSWERS.plan.map(([word]) => word), ['yes', 'yes goal', 'edit', 'no']);
    assert.deepEqual(GOAL_ANSWERS.start.map(([word]) => word), ['yes', 'no']);
    assert.deepEqual(GOAL_ANSWERS.loop.map(([word]) => word), ['yes', 'no']);
    for (const kind of ['plan', 'start', 'loop']) {
      const words = tableRows(goalGuide(kind, kind === 'start' ? null : 'c')).map((row) => /`([\w ]+)`/u.exec(row)[1]);
      assert.deepEqual(words, GOAL_ANSWERS[kind].map(([word]) => word), kind);
    }
    assert.ok(GOAL_STATUS.asked('c').split('\n')[0].endsWith(`? (${GOAL_ANSWERS.plan.map(([word]) => word).join(' / ')})`));
    assert.equal(GOAL_STATUS.asked('c').split('\n')[1], 'Goal: /goal c');
    for (const word of GOAL_ANSWERS.plan.map(([answer]) => answer)) assert.equal(consentAnswer(word), word, 'every offered word is an answer');
  });

  it('the plan guide is a quoted Markdown table with the goal line and the closing instruction', () => {
    const condition = 'Every row in plans/cache.md is ticked and `npm test` exits 0 [lit:0123abcd]';
    const guide = goalGuide('plan', condition);
    const lines = guide.split('\n');
    assert.equal(lines[0], '> **▶ Answer: approve plan · start work · set goal**');
    assert.ok(lines.includes(`> Goal: \`\` /goal ${condition} \`\``), 'a condition holding backticks keeps one code span');
    assert.ok(lines.includes('> | Type | What happens |'));
    assert.ok(lines.includes('> |---|---|'));
    assert.equal(tableRows(guide).length, 4);
    assert.match(guide, /\| \*\*`yes`\*\* \| Starts the work now, with no goal \|/u);
    assert.match(guide, /\| \*\*`yes goal`\*\* \| Starts the work now; LitGrok arms the goal/u);
    assert.match(guide, /\| \*\*`no`\*\* \| Nothing starts \|/u);
    assert.equal(lines.at(-1), '> Type the word alone.');
    assert.ok(lines.every((line) => line.startsWith('>')), 'every line stays inside the quote');
  });

  it('the start-only guide has two rows and no goal line; the loop guide has two rows and its goal', () => {
    const start = goalGuide('start');
    assert.equal(tableRows(start).length, 2);
    assert.doesNotMatch(start, /Goal:/u);
    assert.match(start, /^> \*\*▶ Answer: approve plan · start work\*\*$/mu);
    const loop = goalGuide('loop', '`npm test` exits 0 and this is done: fix it [lit:0123abcd]');
    assert.equal(tableRows(loop).length, 2);
    assert.match(loop, /^> Goal: `` \/goal `npm test` exits 0/mu);
    assert.match(loop, /\| \*\*`no`\*\* \| Keep working without a goal \|/u);
  });

  it('goal-propose prints the question unchanged, then the guide that matches it', () => {
    const goal = guideProject({ 'check.mjs': 'process.exit(1)\n', 'plans/cache.md': '# Cache\n\n## Todos\n- [ ] 1. Build\n\n## Done when\n- check: `node check.mjs`\n' });
    const run = (cwd, ...args) => spawnSync(process.execPath, [join(skills, 'lit-plan', 'scripts', 'goal-propose.mjs'), ...args], { cwd, encoding: 'utf8', env: { PATH: process.env.PATH, HOME: join(temp, 'home') } });
    const asked = run(goal, 'plans/cache.md');
    assert.equal(asked.status, 0, asked.stderr);
    const [question, goalLine, blank, ...rest] = asked.stdout.trimEnd().split('\n');
    assert.equal(question, 'Approve plan and start work? (yes / yes goal / edit / no)');
    assert.equal(goalLine, `Goal: /goal ${readGoal(goal, 'consent.json').condition}`);
    assert.equal(blank, '');
    assert.equal(rest.join('\n'), goalGuide('plan', readGoal(goal, 'consent.json').condition));
    const start = guideProject({ 'plans/cache.md': '# Cache\n\n## Todos\n- [ ] 1. Build\n' });
    assert.equal(run(start, 'plans/cache.md').stdout, `Approve plan and start work? (yes / no)\nNo goal set: the plan has no \`## Done when\` block\n\n${goalGuide('start')}\n`);
    assert.match(run(start, '../x.md').stdout, /^No goal set: [^\n]+\n$/u, 'a plan it cannot offer gets no guide');
  });

  it('the lit run notice asks for the line and its two-row guide in the user\'s language', () => {
    const cwd = guideProject({ 'package.json': JSON.stringify({ name: 'demo', scripts: { test: 'node -e "process.exit(1)"' } }) });
    const prompt = 'lit fix the login redirect';
    const { condition } = offerLoopGoal({ workspaceRoot: cwd, sessionId: 's1', prompt, entry: entryFromPrompt(prompt), before: null });
    const ask = loopGoalNotice({ workspaceRoot: cwd, sessionId: 's1' });
    assert.ok(ask.text.includes(LOOP_STATUS.asked(condition)));
    assert.ok(ask.text.includes(goalGuide('loop', condition)), ask.text);
    assert.match(ask.text, /user's language/u);
    assert.ok(ask.text.indexOf(LOOP_STATUS.asked(condition)) < ask.text.indexOf(goalGuide('loop', condition)), 'the guide follows the line');
  });

  it('lit-plan and litwork tell the model to show the guide under the question', () => {
    for (const id of ['lit-plan', 'litwork']) {
      const text = readFileSync(join(skills, id, 'SKILL.md'), 'utf8');
      assert.match(text, /answer guide/u, id);
      assert.match(text, /answer words stay English/u, id);
    }
  });
});
