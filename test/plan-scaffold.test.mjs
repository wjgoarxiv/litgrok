import assert from 'node:assert/strict';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const TEST_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const PRODUCT_ROOT = dirname(TEST_DIRECTORY);
const SCRIPT = join(PRODUCT_ROOT, '.grok', 'skills', 'lit-plan', 'scripts', 'scaffold-plan.mjs');

function temporaryProject() {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-plan-scaffold-'));
  test.after(() => rmSync(root, { recursive: true, force: true }));
  return root;
}

function run(args, cwd) {
  return spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
}

const FILLED_PLAN = `# demo — Work Plan

## TL;DR (For humans)
Ship one checker.

## Scope
### Must have
### Must NOT have (guardrails, anti-slop, scope boundaries)

## Verification strategy
- Test decision: TDD

## Execution strategy
### Parallel execution waves
### Dependency matrix

## Todos
- [ ] 1. Add the checker
  What to do / Must NOT do: add scripts/check.mjs
  References: scripts/check.mjs
  Acceptance criteria: node --test test/check.test.mjs
  QA scenarios: run the packaged script, Evidence .grok/litgrok/evidence/demo/task-1.txt
  Commit: Y | feat(check): add checker

## Final verification wave
- [ ] F1. Plan compliance audit
- [ ] F2. Code quality review
- [ ] F3. Real Manual-QA
- [ ] F4. Scope fidelity

## Commit strategy

## Success criteria
`;

test('scaffold writes plans/<slug>.md with a column-zero checkbox skeleton', () => {
  const root = temporaryProject();
  const result = run(['demo-plan'], root);

  assert.equal(result.status, 0, result.stderr);
  const planPath = join(root, 'plans', 'demo-plan.md');
  assert.ok(existsSync(planPath), 'plan file must be created');
  const content = readFileSync(planPath, 'utf8');
  assert.match(content, /^# demo-plan — Work Plan$/m);
  assert.match(content, /^- \[ \] 1\. /m, 'skeleton must carry a column-zero implementation row');
  assert.match(content, /^- \[ \] F1\. /m, 'skeleton must carry the final-verifier rows');
  assert.match(content, /\.grok\/litgrok\/evidence\/demo-plan\//, 'evidence path must be package-owned');
  assert.doesNotMatch(content, /Claude Code|Codex|OpenCode/i);
  assert.match(result.stdout, /plans\/demo-plan\.md/);
});

test('scaffold rerun leaves an existing plan untouched and reports it', () => {
  const root = temporaryProject();
  assert.equal(run(['demo-plan'], root).status, 0);
  const planPath = join(root, 'plans', 'demo-plan.md');
  writeFileSync(planPath, `${readFileSync(planPath, 'utf8')}\n- [ ] 2. Appended by hand\n`);
  const before = readFileSync(planPath, 'utf8');

  const result = run(['demo-plan'], root);

  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /already present/i);
  assert.equal(readFileSync(planPath, 'utf8'), before);
});

test('scaffold rejects an invalid slug and a symlinked plans directory without writing', () => {
  const root = temporaryProject();
  for (const slug of ['Bad Slug', '../escape', 'UPPER', '']) {
    const result = run([slug], root);
    assert.equal(result.status, 1, `slug must be refused: ${JSON.stringify(slug)}`);
    assert.match(result.stderr, /slug/i);
  }
  assert.equal(existsSync(join(root, 'plans')), false, 'a refused slug must not create plans/');

  const outside = mkdtempSync(join(tmpdir(), 'litgrok-plan-outside-'));
  test.after(() => rmSync(outside, { recursive: true, force: true }));
  symlinkSync(outside, join(root, 'plans'));
  const result = run(['demo-plan'], root);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /symlink/i);
  assert.equal(existsSync(join(outside, 'demo-plan.md')), false, 'symlinked plans/ must not be followed');
});

test('--check accepts a filled plan and rejects a plan without implementation rows', () => {
  const root = temporaryProject();
  mkdirSync(join(root, 'plans'));
  writeFileSync(join(root, 'plans', 'filled.md'), FILLED_PLAN);
  writeFileSync(join(root, 'plans', 'empty.md'), FILLED_PLAN.replace(/^- \[ \] 1\. [\s\S]*?(?=\n## Final)/m, '(no rows yet)'));
  writeFileSync(join(root, 'plans', 'indented.md'), FILLED_PLAN.replace(/^- \[ \] 1\. /m, '  - [ ] 1. '));

  const accepted = run(['--check', 'plans/filled.md'], root);
  assert.equal(accepted.status, 0, accepted.stderr);
  assert.match(accepted.stdout, /^PASS /m);

  const rejected = run(['--check', 'plans/empty.md'], root);
  assert.equal(rejected.status, 1);
  assert.match(rejected.stderr, /no implementation rows/i);

  const indented = run(['--check', 'plans/indented.md'], root);
  assert.equal(indented.status, 1);
  assert.match(indented.stderr, /indented/i);

  const fresh = run(['fresh-plan'], root);
  assert.equal(fresh.status, 0, fresh.stderr);
  const unfilled = run(['--check', 'plans/fresh-plan.md'], root);
  assert.equal(unfilled.status, 1, 'an unfilled skeleton is not a decision-complete plan');
  assert.match(unfilled.stderr, /<fill/);
});

const SECOND_ROW = `- [ ] 2. Review the checker
  What to do / Must NOT do: read the diff, edit nothing
  Parallelization: a \`spawn_subagent\` explore child | Blocked by: 1
  References: scripts/check.mjs
  Acceptance criteria: the review is saved
  QA scenarios: none, Evidence .grok/litgrok/evidence/demo/task-2.txt
  Commit: N
`;

const MATRIX = `### Dependency matrix
| Row | Needs first | Same lane as | Runs with | Who else must act |
| --- | --- | --- | --- | --- |
| 1 | none | main checkout | none | none |
| 2 | 1 | none (reads only) | none | none |
`;

const ORCHESTRATION_PARTS = ['Executors', 'Isolation', 'Concurrency', 'Hand-back', 'Watchdog', 'Courier rows', 'Guard notes'];

const ORCHESTRATION = `
## Orchestration
### Executors
| Row | Executor | Why | Fallback |
| --- | --- | --- | --- |
| 1 | main session | it writes the checker | none |
| 2 | \`spawn_subagent\` explore child | a reader not anchored on the writer | main session reviews the diff itself |
### Isolation
Row 2 reads only and writes nothing.
### Concurrency
One row at a time.
### Hand-back
The child returns its summary; the main session saves it to .grok/litgrok/evidence/demo/task-2.txt.
### Watchdog
No new output for 10 minutes: one resume_from nudge, then the main session takes the row over and says so.
### Courier rows
none
### Guard notes
The child never commits or pushes.
`;

function delegatingPlan({ matrix = MATRIX, orchestration = ORCHESTRATION } = {}) {
  return `${FILLED_PLAN
    .replace('  Commit: Y | feat(check): add checker\n', `  Commit: Y | feat(check): add checker\n${SECOND_ROW}`)
    .replace('### Dependency matrix\n', matrix)}${orchestration}`;
}

function checkText(root, name, text) {
  mkdirSync(join(root, 'plans'), { recursive: true });
  writeFileSync(join(root, 'plans', name), text);
  return run(['--check', `plans/${name}`], root);
}

test('--check requires a dependency matrix and an orchestration section only when a row is delegated', () => {
  const root = temporaryProject();

  const bare = checkText(root, 'bare.md', delegatingPlan({ matrix: '### Dependency matrix\n', orchestration: '' }));
  assert.equal(bare.status, 1, 'a delegating plan without either part fails');
  assert.match(bare.stderr, /Dependency matrix/u);
  assert.match(bare.stderr, /## Orchestration/u);
  assert.match(bare.stderr, /Orchestration: single lane/u, 'the one-line way out is named');

  const noSection = checkText(root, 'no-section.md', delegatingPlan({ orchestration: '' }));
  assert.equal(noSection.status, 1);
  assert.doesNotMatch(noSection.stderr, /Dependency matrix/u, 'only the missing part is named');
  assert.match(noSection.stderr, /missing section: ## Orchestration/u);

  const full = checkText(root, 'full.md', delegatingPlan());
  assert.equal(full.status, 0, full.stderr);

  const single = checkText(root, 'single.md', FILLED_PLAN.replace('## Todos\n', 'Orchestration: single lane\n\n## Todos\n'));
  assert.equal(single.status, 0, single.stderr);

  const both = checkText(root, 'single-and-delegating.md', delegatingPlan({ orchestration: '' }).replace('## Todos\n', 'Orchestration: single lane\n\n## Todos\n'));
  assert.equal(both.status, 1, 'a single-lane plan whose row names a delegate fails');
  assert.match(both.stderr, /single lane/u);
});

test('--check leaves an older plan with no delegation as it is', () => {
  const root = temporaryProject();
  const waves = FILLED_PLAN
    .replace('  References: scripts/check.mjs', '  Parallelization: Wave 1, runs with 2 | Blocked by: none\n  References: scripts/check.mjs')
    .replace('## Final verification wave', `${SECOND_ROW.replace(/Parallelization: .*\n/u, 'Parallelization: Wave 1 | the user answers the naming question\n')}\n## Final verification wave`);
  for (const [name, text] of [['older.md', FILLED_PLAN], ['waves.md', waves]]) {
    const result = checkText(root, name, text);
    assert.equal(result.status, 0, `${name}: ${result.stderr}`);
    assert.doesNotMatch(result.stderr, /orchestration/iu);
  }
});

test('--check names each missing orchestration part', () => {
  const root = temporaryProject();
  for (const part of ORCHESTRATION_PARTS) {
    const without = ORCHESTRATION.replace(new RegExp(`### ${part}\\n[\\s\\S]*?(?=\\n### |\\n?$)`, 'u'), '');
    assert.notEqual(without, ORCHESTRATION, `fixture must drop ${part}`);
    const result = checkText(root, `no-${part.replace(/\W+/gu, '-').toLowerCase()}.md`, delegatingPlan({ orchestration: without }));
    assert.equal(result.status, 1, `${part} missing must fail`);
    assert.ok(result.stderr.includes(`### ${part}`), `${part}: ${result.stderr}`);
  }
  const empty = checkText(root, 'empty-watchdog.md', delegatingPlan({ orchestration: ORCHESTRATION.replace(/### Watchdog\n.*\n/u, '### Watchdog\n\n') }));
  assert.equal(empty.status, 1);
  assert.match(empty.stderr, /### Watchdog.*empty/u);
});

test('--check refuses two rows on one lane set to run together, and reads row ranges', () => {
  const root = temporaryProject();
  const together = MATRIX
    .replace('| 1 | none | main checkout | none | none |', '| 1 | none | main checkout | 2 | none |')
    .replace('| 2 | 1 | none (reads only) | none | none |', '| 2 | none | Main checkout | 1 | none |');
  const clash = checkText(root, 'clash.md', delegatingPlan({ matrix: together }));
  assert.equal(clash.status, 1);
  assert.match(clash.stderr, /rows 1 and 2 .*main checkout/iu);

  const ranged = MATRIX.replace(/\| 1 \| none[^\n]*\n\| 2 [^\n]*\n/u, '| rows 1 to 2 | none | none | none | none |\n');
  const ranges = checkText(root, 'ranges.md', delegatingPlan({
    matrix: ranged,
    orchestration: ORCHESTRATION
      .replace('| 1 | main session | it writes the checker | none |\n', '')
      .replace('| 2 | `spawn_subagent`', '| 1–2 (both) | `spawn_subagent`'),
  }));
  assert.equal(ranges.status, 0, ranges.stderr);

  const huge = checkText(root, 'huge.md', delegatingPlan({ matrix: MATRIX.replace(/\| 1 \| none[^\n]*\n\| 2 [^\n]*\n/u, '| 1 to 900000 | none | none | none | none |\n') }));
  assert.equal(huge.status, 1, 'a range wider than any plan names no row');
  assert.match(huge.stderr, /no line for row\(s\) 1, 2/u);
});

test('--check wants a real Grok Build executor and a fallback for every delegated row', () => {
  const root = temporaryProject();
  const executorLine = '| 2 | `spawn_subagent` explore child | a reader not anchored on the writer | main session reviews the diff itself |';
  const withLine = (line) => delegatingPlan({ orchestration: ORCHESTRATION.replace(executorLine, line) });
  const cases = [
    ['no-fallback.md', '| 2 | `spawn_subagent` explore child | a fresh reader | none |', /row 2 .*no fallback/u],
    ['fake-fallback.md', '| 2 | `spawn_subagent` explore child | a fresh reader | a tmux lane |', /"a tmux lane".*not a Grok Build executor/u],
    ['fake-executor.md', '| 2 | tmux pane | it is handy | main session |', /"tmux pane".*Grok Build does not have/u],
    ['workflow-unasked.md', '| 2 | `workflow` run with one parallel() panel | many files | main session |', /user's own word/u],
    ['herdr-always.md', '| 2 | herdr pane | the user watches it | main session |', /HERDR_ENV=1/u],
  ];
  for (const [name, line, pattern] of cases) {
    const result = checkText(root, name, withLine(line));
    assert.equal(result.status, 1, `${name} must fail`);
    assert.match(result.stderr, pattern, `${name}: ${result.stderr}`);
  }
  for (const [name, line] of [
    ['agent-def.md', '| 2 | `.grok/agents/reviewer.md` subagent | its own prompt | main session |'],
    ['workflow-asked.md', '| 2 | `workflow` run, only on the user\'s own word | many files | main session |'],
    ['herdr-on.md', '| 2 | herdr pane, only when HERDR_ENV=1 | the user watches it | main session |'],
    ['lit-team.md', '| 2 | lit-team | two slices | main session |'],
    ['the-user.md', '| 2 | the user | only the maintainer can judge it | none |'],
  ]) {
    const result = checkText(root, name, withLine(line));
    assert.equal(result.status, 0, `${name}: ${result.stderr}`);
  }
});

test('--check wants the question, answer file and default of each courier row', () => {
  const root = temporaryProject();
  const courier = (row) => delegatingPlan({
    orchestration: ORCHESTRATION.replace('### Courier rows\nnone\n', `### Courier rows\n| Row | Question | Where to ask | Answer file | Meanwhile | Default |\n| --- | --- | --- | --- | --- | --- |\n${row}\n`),
  });
  const complete = checkText(root, 'courier.md', courier('| 2 | Which name? | the chat | .grok/litgrok/evidence/demo/answer.md | row 1 | keep the old name |'));
  assert.equal(complete.status, 0, complete.stderr);
  for (const [name, row, missing] of [
    ['courier-no-question.md', '| 2 |  | the chat | .grok/litgrok/evidence/demo/answer.md | row 1 | keep the old name |', 'Question'],
    ['courier-no-file.md', '| 2 | Which name? | the chat | none | row 1 | keep the old name |', 'Answer file'],
    ['courier-no-default.md', '| 2 | Which name? | the chat | .grok/litgrok/evidence/demo/answer.md | row 1 | |', 'Default'],
  ]) {
    const result = checkText(root, name, courier(row));
    assert.equal(result.status, 1, `${name} must fail`);
    assert.ok(result.stderr.includes(`courier row 2 lacks ${missing}`), `${name}: ${result.stderr}`);
  }
  // A leading "none" line does not hide a table under it: the table is checked whenever there is one.
  const hidden = checkText(root, 'courier-none-table.md', delegatingPlan({
    orchestration: ORCHESTRATION.replace('### Courier rows\nnone\n', '### Courier rows\nnone yet; row 2:\n| Row | Question | Answer file | Default |\n|---|---|---|---|\n| 2 | | | |\n'),
  }));
  assert.equal(hidden.status, 1, hidden.stderr);
  assert.ok(hidden.stderr.includes('courier row 2 lacks Question, Answer file, Default'), hidden.stderr);
});

test('the scaffold skeleton carries the new matrix and the single-lane line', () => {
  const root = temporaryProject();
  assert.equal(run(['fresh-plan'], root).status, 0);
  const content = readFileSync(join(root, 'plans', 'fresh-plan.md'), 'utf8');
  assert.match(content, /^\| Row \| Needs first \| Same lane as \| Runs with \| Who else must act \|$/m);
  assert.match(content, /^Orchestration: single lane$/m);
  for (const part of ORCHESTRATION_PARTS) assert.ok(content.includes(`### ${part}`), `the skeleton names ${part}`);
});

test('--check asks for a Scope roots line when a todo names a folder outside the project', () => {
  const root = temporaryProject();
  const outside = mkdtempSync(join(tmpdir(), 'litgrok-plan-scope-'));
  test.after(() => rmSync(outside, { recursive: true, force: true }));
  mkdirSync(join(root, 'plans'));
  const withTodoLine = (line, extra = '') => FILLED_PLAN
    .replace('  References: scripts/check.mjs', `  References: scripts/check.mjs\n${line}`)
    .replace('## Scope\n', `## Scope\n${extra}`);
  const cases = {
    'uncovered.md': withTodoLine(`  Read ${outside}/notes.md before editing.`),
    'covered.md': withTodoLine(`  Read ${outside}/notes.md before editing.`, `Scope roots: ${outside} (read)\n`),
    'fenced.md': withTodoLine(`  \`\`\`text\n  cat ${outside}/notes.md\n  \`\`\``),
    'command.md': withTodoLine(`  Compare with \`git -C ${outside} log -1\`.`),
    'inside.md': withTodoLine(`  Read ${join(root, 'scripts', 'check.mjs')}.`),
  };
  for (const [name, text] of Object.entries(cases)) writeFileSync(join(root, 'plans', name), text);

  const uncovered = run(['--check', 'plans/uncovered.md'], root);
  assert.equal(uncovered.status, 1, 'an uncovered outside folder must fail the check');
  assert.match(uncovered.stderr, /outside the project/);
  assert.ok(uncovered.stderr.includes('Scope roots: '), 'the exact line to paste is named');
  assert.match(uncovered.stderr, /\(read\)/);
  for (const name of ['covered.md', 'fenced.md', 'command.md', 'inside.md']) {
    const result = run(['--check', `plans/${name}`], root);
    assert.equal(result.status, 0, `${name}: ${result.stderr}`);
  }
});
