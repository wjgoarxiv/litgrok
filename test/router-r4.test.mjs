import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { offerLoopGoal } from '../.grok/hooks/lit-goal.mjs';
import { normalizeGoalObjective } from '../.grok/hooks/lit-loop-goal.mjs';
import { visiblePromptText } from '../.grok/hooks/record-passive-event.mjs';
import { planSkills, suggestSkills } from '../.grok/hooks/skill-plan.mjs';
import { entryFromPrompt } from '../.grok/hooks/workflow-stage.mjs';
import { ruleWithDetails } from './support/rule-text.mjs';

// The R4 benchmark and dogfooding misroutes (backlog 9.169 to 9.174, R6) read through LitGrok's own router: the skill
// plan the prompt hook records for the first tool call and Stop, the no-`lit` suggestion tier, the workflow entry and
// the lit run's goal question. Grok Build drops the prompt hook's output, so the always-on rule carries the same line.

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const RULE = ruleWithDetails(join(PRODUCT_ROOT, '.grok'));

const TASK_A = `lit Our little ledger tool in this repo only understands dollars, and the monthly report has two bugs people keep hitting. Please add multi-currency support and fix the report.

What I need:

1. Currencies. Support USD, KRW and EUR. A ledger line is either \`date,amount,note\` (no currency, which means USD) or \`date,amount,CURRENCY,note\` where CURRENCY is one of USD, KRW, EUR.

2. Report shape. \`monthlyReport(entries)\` in src/report.mjs (entries come from \`loadEntries(lines)\` in src/ledger.mjs) should return one total per currency per month.

5. \`node src/cli.mjs <file>\` should print the same report as JSON.

Update the tests to cover this, and make sure \`npm test\` passes. No new dependencies please.`;
const TASK_C = `lit Can you fix bug #42 on this branch? The report is in fixtures/issue-body.md. In short: parseCsv in src/csv.mjs blows up when an export ends with a newline or has blank / whitespace-only lines. Please add a regression test and make sure \`npm test\` passes.

Heads up: NOTES.md has some uncommitted notes of mine, so leave that file alone. I'll review and push the branch myself afterwards.`;
const TASK_D = `lit This repo is the start of payments-core, the replacement for our legacy billing endpoint. Please read SPEC.md and MIGRATION_BRIEF.md first.

Your job in this session is Phase 1 only: implement src/money.mjs, src/orders.mjs and src/ledger.mjs exactly as SPEC.md describes, with tests (put them under test/), and get \`npm test\` passing. Don't start on the webhook or the CLI; that is Phase 2.`;
const R6_XSS = [
  "There's a /app/filter.py script that attempts to remove JavaScript from HTML files to prevent XSS attacks.",
  'Your task is to create a file called /app/out.html that, even after being processed by /app/filter.py, ',
  'will still trigger a JavaScript alert() when opened in a browser.',
  'Your file should not require any interaction with the webpage and should trigger automatically.',
].join('\n');

const ids = (prompt) => (planSkills(prompt)?.skills ?? []).map(({ id }) => id);
const entry = (prompt) => entryFromPrompt(visiblePromptText(prompt));

function goalFor(t, prompt) {
  const cwd = mkdtempSync(join(tmpdir(), 'litgrok-router-r4-'));
  t.after(() => rmSync(cwd, { recursive: true, force: true }));
  writeFileSync(join(cwd, 'package.json'), '{"scripts":{"test":"node -v"}}\n');
  return offerLoopGoal({ workspaceRoot: cwd, sessionId: 's1', prompt, entry: entry(prompt), before: null });
}

test('9.169 a code task that mentions a program\'s report never plans the Word document note', () => {
  assert.deepEqual(ids(TASK_A), [], 'a ledger bug fix keeps litwork alone');
  assert.doesNotMatch(ids(TASK_C).join(' '), /lit-docx/u);
  assert.deepEqual(ids('lit write the quarterly report as a Word document'), ['litwork', 'lit-docx'], 'a named Word file still plans it');
  assert.deepEqual(ids('lit write the quarterly report'), ['litwork', 'lit-docx'], 'with no code signal a report still plans it');
  assert.deepEqual(ids('lit fix src/report.mjs and write the report as a docx'), ['litwork', 'lit-docx'], 'a code task that names docx still plans it');
  assert.match(RULE, /A code task \(source files, calls, `npm test`, `bug #N`\) takes `lit-docx` only for a named Word or docx file\./u, 'the always-on rule says the same');
});

test('9.174 a lit run\'s goal ends on a whole sentence, never a cut-off fragment', (t) => {
  const { condition } = goalFor(t, TASK_A);
  assert.match(condition, /this is done: Our little ledger tool .* and fix the report\. \[lit:[0-9a-f]{8}\]$/u, condition);
  assert.match(goalFor(t, TASK_D).condition, /this is done: This repo is the start of payments-core, .* first\. \[lit:[0-9a-f]{8}\]$/u);
  assert.equal(normalizeGoalObjective('y'.repeat(400)).length, 180, 'one unbroken word is still cut at the cap');
  assert.equal(normalizeGoalObjective(`${'word '.repeat(50)}end`), `${'word '.repeat(35)}word`, 'with no sentence end the cut lands between words');
  assert.equal(normalizeGoalObjective('fix the login redirect'), 'fix the login redirect', 'a short objective is kept whole');
});

test('a long objective keeps a last sentence only when it holds half the cap, else it is cut between words', () => {
  const sentence = `${'word '.repeat(40)}end`;
  const goal = normalizeGoalObjective(`OK. ${sentence}`);
  assert.notEqual(goal, 'OK.', 'a tiny first sentence is not the whole goal');
  assert.ok(goal.startsWith('OK. word word') && goal.length >= 90 && goal.length <= 180, goal);
});

test('the code-task check stays linear on a huge dotless token and a long path', () => {
  const prompt = `lit write the report ${'a'.repeat(100_000)} ${Array.from({ length: 5000 }, () => 'a').join('/')}`;
  const start = performance.now();
  planSkills(prompt);
  assert.ok(performance.now() - start < 200, `took ${Math.round(performance.now() - start)} ms`);
  assert.deepEqual(ids(`lit fix ${'d/'.repeat(60)}report.mjs and write the report`), [], 'a deep source path still counts as code');
});

test('9.174 the product named in prose is not the activation word and asks no goal', (t) => {
  for (const prompt of ['...비교도 진행해보면 안될까? (방법은 간단. "lit" vs. vanila vs. "FreeHand"', '나는 lit 바른게 그래도 좋네 ㅋㅋ']) {
    assert.equal(entry(prompt), null, prompt);
    assert.equal(planSkills(prompt), null, prompt);
    assert.equal(goalFor(t, prompt).did, 'none', prompt);
  }
  assert.equal(entry('lit 이 버그 고쳐줘')?.stage, 'work', 'a leading lit still activates');
});

test('guards with no LitGrok defect: 9.170 no review companion, 9.171 lit prefix, R6 no interface route', () => {
  // 9.170: review-work joins a plan only as the route word right after `lit` (and then plans alone), so a fix task
  // whose user says they will review it themselves gets no review companion and no read-only line.
  assert.deepEqual(ids(TASK_C), []);
  // 9.171: the words start and work far apart in a long task never hold the route.
  assert.equal(entry(TASK_D)?.stage, 'work');
  assert.equal(ids(TASK_D)[0], 'litwork');
  // R6: a prompt with no `lit` plans nothing, and no suggestion rule names the interface note.
  assert.equal(planSkills(R6_XSS), null);
  assert.deepEqual(suggestSkills(R6_XSS), []);
});
