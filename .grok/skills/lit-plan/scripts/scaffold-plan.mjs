#!/usr/bin/env node

// scaffold-plan.mjs — write the plans/<slug>.md checkbox skeleton that start-work reads.
//
// Usage:
//   node .grok/skills/lit-plan/scripts/scaffold-plan.mjs <slug>
//   node .grok/skills/lit-plan/scripts/scaffold-plan.mjs --check <plan.md>
//
// Node built-ins only. Writes exactly one path, plans/<slug>.md below the current
// working directory, and refuses a symlinked plans/ directory or target. A rerun over an
// existing file is a no-op success so a resumed session cannot clobber appended tasks.
// The Stop hook plan gate names this script when a planning turn ends without the file.

import { constants, existsSync, lstatSync, mkdirSync, openSync, closeSync, readFileSync, realpathSync, writeSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { describeScopePath, uncoveredScopePaths } from './scope-roots.mjs';

export const PLAN_SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/u;
export const IMPLEMENTATION_ROW = /^- \[[ xX]\] (\d+)\. .+$/u;
export const FINAL_VERIFIER_ROW = /^- \[[ xX]\] F(\d+)\. .+$/u;
const INDENTED_ROW = /^[ \t]+- \[[ xX]\] (?:\d+|F\d+)\. /u;
const MAX_PLAN_BYTES = 256 * 1024;

export const PLAN_SECTION_HEADERS = [
  '## TL;DR (For humans)',
  '## Scope',
  '## Verification strategy',
  '## Execution strategy',
  '## Todos',
  '## Final verification wave',
  '## Commit strategy',
  '## Success criteria',
];

const FINAL_VERIFICATION_ITEMS = [
  'F1. Plan compliance audit',
  'F2. Code quality review',
  'F3. Real Manual-QA',
  'F4. Scope fidelity',
];

function fail(message) {
  process.stderr.write(`${message}\n`);
  return 1;
}

export function isValidPlanSlug(slug) {
  return typeof slug === 'string' && slug.length > 0 && slug.length <= 80 && PLAN_SLUG_PATTERN.test(slug);
}

export function buildPlanSkeleton(slug) {
  return `# ${slug} — Work Plan

## TL;DR (For humans)
<!-- Fill this LAST, after the detailed plan below is written, so it summarizes the REAL plan. -->
<!-- Plain language for a non-engineer: NO file paths, NO todo numbers, NO wave or subagent names. -->

**What you'll get:** <fill last — deliverables in human terms, 1-2 sentences>

**Why this approach:** <fill last — the one or two load-bearing decisions and why>

**What it will NOT do:** <fill last — 1-3 plain lines mirroring Must NOT have>

**Effort:** <Quick | Short | Medium | Large | XL>
**Risk:** <Low | Medium | High> — <one-line driver>
**Decisions to sanity-check:** <fill last — the few choices worth a human glance>

Your next move: <fill — e.g. approve, or ask for a high-accuracy review>. Full execution detail follows below.

---

> TL;DR (machine): <1 line — effort, risk, deliverables>

## Scope
### Must have
### Must NOT have (guardrails, anti-slop, scope boundaries)

## Verification strategy
> Zero human intervention — every verification step is agent-executed.
- Test decision: <TDD | tests-after | none> + framework
- Manual-QA channel per criterion: <Grok Build session | shell | browser>
- Evidence: .grok/litgrok/evidence/${slug}/task-<N>.<ext>; record criteria and blockers in the litgoal ledger

## Execution strategy
### Parallel execution waves
> Target 5-8 todos per wave. Fewer than 3 (except the final wave) means you under-split.

### Dependency matrix
<!-- One line per row; a range such as "1 to 4" counts. Two rows with the same "Same lane as" never run together. -->
| Row | Needs first | Same lane as | Runs with | Who else must act |
| --- | --- | --- | --- | --- |

Orchestration: single lane
<!-- Keep the line above while the main session runs every row (a row the user answers counts as the main session's). When any row goes to a spawn_subagent child, a workflow run, lit-team or a herdr pane, replace it with a "## Orchestration" section holding ### Executors (table: Row | Executor | Why | Fallback), ### Isolation, ### Concurrency, ### Hand-back, ### Watchdog, ### Courier rows ("none" or table: Row | Question | Answer file | Default) and ### Guard notes. -->

## Todos
> Implementation + Test = ONE todo. Never separate them.
> Rows start at column zero as \`- [ ] N. <title>\`; start-work cannot see an indented row.
<!-- APPEND TASK BATCHES BELOW THIS LINE — never rewrite the headers above. -->
- [ ] 1. <title>
  What to do / Must NOT do: <...>
  Parallelization: Wave <N> | Blocked by: <...> | Blocks: <...>
  References (the executor has NO interview context — be exhaustive): <src/path:lines>
  Acceptance criteria (agent-executable): <exact command or assertion>
  QA scenarios (name the exact tool + invocation): happy + failure, Evidence .grok/litgrok/evidence/${slug}/task-1.<ext>
  Commit: <Y/N> | <type>(<scope>): <summary>

## Final verification wave
> Runs in parallel after ALL todos. ALL must APPROVE. Surface the results and wait for the user's explicit okay before declaring the work complete.
${FINAL_VERIFICATION_ITEMS.map((item) => `- [ ] ${item}`).join('\n')}

## Commit strategy

## Success criteria

## Done when
<!-- One command that exits 0 only when the work is done; goal-propose.mjs turns it into the /goal line of the approval question. -->
<!-- A plan that must never set a goal deletes this section or writes goal: never on its own line. -->
- check: \`<fill — e.g. npm test>\`
`;
}

export function planLinesOutsideFences(text) {
  const visible = [];
  let fence = null;
  const lines = text.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (!fence && fenceMatch) {
      fence = { marker: fenceMatch[1][0], length: fenceMatch[1].length };
      continue;
    }
    if (fence && fenceMatch && fenceMatch[1][0] === fence.marker && fenceMatch[1].length >= fence.length && fenceMatch[2].trim() === '') {
      fence = null;
      continue;
    }
    if (!fence) visible.push({ line, index });
  }
  return visible;
}

export function countImplementationRows(text) {
  return planLinesOutsideFences(text).filter(({ line }) => IMPLEMENTATION_ROW.test(line)).length;
}

// With `projectRoot`, a todo that names a folder outside the project needs a `Scope roots:` line.
export function checkPlanStructure(text, projectRoot = null) {
  const problems = [];
  const visibleLines = planLinesOutsideFences(text);

  let searchFrom = -1;
  for (const header of PLAN_SECTION_HEADERS) {
    const heading = visibleLines.find(({ line }) => line.trimEnd() === header);
    if (!heading) problems.push(`missing section: ${header}`);
    else if (heading.index < searchFrom) problems.push(`section out of order: ${header}`);
    else searchFrom = heading.index;
  }

  const implementationRows = visibleLines.filter(({ line }) => IMPLEMENTATION_ROW.test(line));
  const finalRows = visibleLines.filter(({ line }) => FINAL_VERIFIER_ROW.test(line));
  if (implementationRows.length === 0) problems.push('no implementation rows: expected at least one column-zero `- [ ] N. <title>`');
  if (finalRows.length === 0) problems.push('no final-verifier rows: expected column-zero `- [ ] F<number>. <title>`');

  for (const { line } of visibleLines) {
    if (INDENTED_ROW.test(line)) problems.push(`indented task row is invisible to start-work: ${line.trim()}`);
  }

  const numbers = implementationRows.map(({ line }) => Number(IMPLEMENTATION_ROW.exec(line)[1]));
  const duplicates = numbers.filter((value, index) => numbers.indexOf(value) !== index);
  if (duplicates.length > 0) problems.push(`duplicate todo numbers: ${[...new Set(duplicates)].join(', ')}`);

  const rowIndexes = visibleLines.filter(({ line }) => IMPLEMENTATION_ROW.test(line) || FINAL_VERIFIER_ROW.test(line));
  for (let position = 0; position < rowIndexes.length; position += 1) {
    const { line, index } = rowIndexes[position];
    if (!IMPLEMENTATION_ROW.test(line)) continue;
    const end = rowIndexes[position + 1]?.index ?? Number.MAX_SAFE_INTEGER;
    const block = visibleLines
      .filter(({ index: lineIndex }) => lineIndex >= index && lineIndex < end)
      .map(({ line: visibleLine }) => visibleLine)
      .join('\n');
    for (const [label, pattern] of [
      ['What to do', /What to do/u],
      ['References', /References/u],
      ['Acceptance criteria', /Acceptance criteria/u],
      ['QA scenarios', /QA scenarios/u],
      ['Commit', /Commit:/u],
    ]) {
      if (!pattern.test(block)) problems.push(`${line.trim()} — missing "${label}"`);
    }
  }

  if (/<fill\b/u.test(text)) problems.push('unfilled <fill ...> placeholders remain — the plan is not decision-complete');

  if (projectRoot !== null) {
    for (const entry of uncoveredScopePaths(visibleLines, projectRoot)) problems.push(describeScopePath(entry));
  }

  problems.push(...checkPlanOrchestration(visibleLines, numbers.map(String)));

  return { ok: problems.length === 0, problems };
}

// Orchestration: a plan that hands a row to anyone but the main session says, before the run,
// what each row waits for, who runs it, where, and how its result comes back. Rows that only
// share a wave are not handed to anyone, and neither is a row the user answers. A plan with no
// delegation is not checked at all, so every older plan passes as it did; start-work never runs
// this check.
export const SINGLE_LANE_LINE = 'Orchestration: single lane';
export const MATRIX_COLUMNS = ['Row', 'Needs first', 'Same lane as', 'Runs with', 'Who else must act'];
export const EXECUTOR_COLUMNS = ['Row', 'Executor', 'Why', 'Fallback'];
export const COURIER_COLUMNS = ['Row', 'Question', 'Answer file', 'Default'];
export const ORCHESTRATION_PARTS = ['Executors', 'Isolation', 'Concurrency', 'Hand-back', 'Watchdog', 'Courier rows', 'Guard notes'];

// Who can run a row in Grok Build. `delegate` rows need a fallback; `needs` is what the line must say.
const GROK_EXECUTORS = [
  { name: 'main session', pattern: /^(?:the )?main session\b/iu, delegate: false },
  { name: 'spawn_subagent child', pattern: /spawn_subagent|\bsubagent\b|\.grok\/agents\/|^`?(?:general-purpose|explore|plan)`? (?:child|subagent)\b/iu, delegate: true },
  { name: 'workflow run', pattern: /^(?:one |a )?`?workflow`?\b/iu, delegate: true, needs: [/user's own word/iu, "must say it runs only on the user's own word"] },
  { name: 'lit-team', pattern: /^`?lit[- ]team`?\b/iu, delegate: true },
  { name: 'herdr pane', pattern: /^(?:a |one )?herdr pane\b/iu, delegate: true, needs: [/HERDR_ENV=1/u, 'must say it applies only when HERDR_ENV=1'] },
  { name: 'the user', pattern: /^(?:the )?(?:user|maintainer)\b/iu, delegate: false },
];
const EXECUTOR_NAMES = GROK_EXECUTORS.map(({ name }) => name).join(', ');
const DELEGATE_WORD = /spawn_subagent|\bsubagents?\b|\bworkflow\b|\blit[- ]team\b|\bherdr\b|\.grok\/agents\//iu;
const MAX_ROW_SPAN = 200;

const plainCell = (cell) => cell.replace(/\([^)]*\)/gu, '').trim();
const isEmptyCell = (cell) => /^(?:|-|—|none|n\/a|no)$/iu.test(plainCell(cell));
const tableCells = (line) => line.trim().replace(/^\|/u, '').replace(/\|$/u, '').split('|').map((cell) => cell.trim());
const isTableLine = (line) => /^\s*\|.*\|\s*$/u.test(line);
const isTableRule = (line) => /^\s*\|(?:\s*:?-{3,}:?\s*\|)+\s*$/u.test(line);

// The lines under a `##` or `###` heading, up to the next heading of the same or a higher level.
function sectionBody(lines, title, from = 0) {
  const heading = new RegExp(`^(#{2,3}) ${title.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}\\s*$`, 'u');
  const start = lines.findIndex((line, index) => index >= from && heading.test(line));
  if (start === -1) return null;
  const depth = heading.exec(lines[start])[1].length;
  const body = [];
  for (const line of lines.slice(start + 1)) {
    const next = /^(#+) /u.exec(line);
    if (next && next[1].length <= depth) break;
    body.push(line);
  }
  return body;
}

function firstTable(lines) {
  const at = lines.findIndex(isTableLine);
  if (at === -1) return null;
  const header = tableCells(lines[at]);
  const rows = [];
  for (const line of lines.slice(at + 1)) {
    if (!isTableLine(line)) break;
    if (isTableRule(line)) continue;
    const values = tableCells(line);
    rows.push(Object.fromEntries(header.map((name, index) => [name, values[index] ?? ''])));
  }
  return { header, rows };
}

// "1", "F1", "2, 3", "rows 4 to 6", "1-3" and "F1–F4" name rows; a range wider than any plan names none.
export function rowIds(cell) {
  const ids = new Set();
  for (const raw of plainCell(cell).split(/,|\band\b/u)) {
    const part = raw.trim().replace(/^rows?\s+/iu, '');
    const range = /^(F?)(\d+)\s*(?:to|-|–)\s*F?(\d+)$/iu.exec(part);
    if (range) {
      const [first, last] = [Number(range[2]), Number(range[3])];
      if (last >= first && last - first <= MAX_ROW_SPAN) for (let n = first; n <= last; n += 1) ids.add(`${range[1].toUpperCase()}${n}`);
    } else if (/^F?\d+$/iu.test(part)) ids.add(part.toUpperCase());
  }
  return [...ids];
}

export function planDelegates(lines) {
  if (lines.some((line) => /^## Orchestration\s*$/u.test(line))) return true;
  return lines.filter((line) => /^\s+Parallelization:/u.test(line)).some((line) => DELEGATE_WORD.test(line));
}

function checkPlanOrchestration(visibleLines, planRows) {
  const lines = visibleLines.map(({ line }) => line);
  const problems = [];
  const singleLane = lines.some((line) => line.trim() === SINGLE_LANE_LINE);
  const sectionAt = lines.findIndex((line) => /^## Orchestration\s*$/u.test(line));
  const delegates = planDelegates(lines);
  const parts = ORCHESTRATION_PARTS.map((part) => `### ${part}`).join(', ');

  if (singleLane) {
    if (sectionAt !== -1) problems.push(`orchestration: the plan says "${SINGLE_LANE_LINE}" and has a ## Orchestration section; delete one of them`);
    else if (delegates) problems.push(`orchestration: the plan says "${SINGLE_LANE_LINE}" but a Parallelization line hands a row to someone else; replace the line with a ## Orchestration section (${parts})`);
    return problems;
  }
  if (!delegates) return problems;

  // The skeleton leaves an empty matrix under "## Execution strategy"; the first matrix with rows counts.
  const matrix = lines
    .flatMap((line, index) => (/^#{2,3} Dependency matrix\s*$/u.test(line) ? [firstTable(sectionBody(lines, 'Dependency matrix', index))] : []))
    .find((table) => table && table.rows.length > 0);
  if (!matrix) {
    problems.push(`orchestration: missing "Dependency matrix" table; fill the one under "### Dependency matrix" with the columns ${MATRIX_COLUMNS.join(' | ')}`);
  } else {
    const missing = MATRIX_COLUMNS.filter((column) => !matrix.header.includes(column));
    if (missing.length > 0) problems.push(`orchestration: the dependency matrix lacks the column(s) ${missing.join(', ')}; its header is ${MATRIX_COLUMNS.join(' | ')}`);
    else {
      const lanes = new Map();
      for (const row of matrix.rows) for (const id of rowIds(row.Row)) lanes.set(id, row);
      const absent = planRows.filter((id) => !lanes.has(id));
      if (absent.length > 0) problems.push(`orchestration: the dependency matrix has no line for row(s) ${absent.join(', ')}; add one per row (a range such as "1 to 4" counts)`);
      const reported = new Set();
      for (const [id, row] of lanes) {
        if (isEmptyCell(row['Same lane as'])) continue;
        const lane = plainCell(row['Same lane as']).toLowerCase();
        for (const other of rowIds(row['Runs with'])) {
          const peer = lanes.get(other);
          const pair = [id, other].sort().join(' and ');
          if (!peer || other === id || reported.has(pair) || plainCell(peer['Same lane as']).toLowerCase() !== lane) continue;
          reported.add(pair);
          problems.push(`orchestration: rows ${pair} are set to run together but share the lane "${plainCell(row['Same lane as'])}"; one writer per checkout, so set "Runs with" to none or give one row its own lane`);
        }
      }
    }
  }

  if (sectionAt === -1) {
    problems.push(`orchestration: missing section: ## Orchestration; a row is handed to someone besides the main session, so add the section with ${parts}, or write "${SINGLE_LANE_LINE}" if the main session runs every row`);
    return problems;
  }
  const section = sectionBody(lines, 'Orchestration', sectionAt);
  const part = (title) => sectionBody(section, title);
  for (const title of ORCHESTRATION_PARTS) {
    const body = part(title);
    if (!body) problems.push(`orchestration: missing part: ### ${title}; add it under ## Orchestration (write "none" when nothing applies)`);
    else if (!body.some((line) => line.trim() !== '')) problems.push(`orchestration: part ### ${title} is empty; write what applies, or "none"`);
  }

  const executorsBody = part('Executors');
  const executors = executorsBody && firstTable(executorsBody);
  if (executorsBody && (!executors || executors.rows.length === 0)) {
    problems.push(`orchestration: ### Executors needs a table with the columns ${EXECUTOR_COLUMNS.join(' | ')}`);
  } else if (executors) {
    const missing = EXECUTOR_COLUMNS.filter((column) => !executors.header.includes(column));
    if (missing.length > 0) problems.push(`orchestration: the executors table lacks the column(s) ${missing.join(', ')}; its header is ${EXECUTOR_COLUMNS.join(' | ')}`);
    else {
      const named = new Set(executors.rows.flatMap((row) => rowIds(row.Row)));
      const absent = planRows.filter((id) => !named.has(id));
      if (absent.length > 0) problems.push(`orchestration: ### Executors names no executor for row(s) ${absent.join(', ')}; add a line for each`);
      for (const row of executors.rows) {
        const label = plainCell(row.Row) || '?';
        const kind = GROK_EXECUTORS.find(({ pattern }) => pattern.test(row.Executor));
        if (!kind) {
          problems.push(`orchestration: row ${label} names the executor "${row.Executor}", which Grok Build does not have; use one of: ${EXECUTOR_NAMES}`);
          continue;
        }
        if (isEmptyCell(row.Why)) problems.push(`orchestration: row ${label} gives no reason for its executor; fill "Why"`);
        if (kind.delegate && isEmptyCell(row.Fallback)) {
          problems.push(`orchestration: row ${label} is handed to a ${kind.name} with no fallback; name who takes it over (${EXECUTOR_NAMES})`);
        } else if (kind.delegate && !GROK_EXECUTORS.some(({ pattern }) => pattern.test(row.Fallback))) {
          problems.push(`orchestration: row ${label} falls back to "${row.Fallback}", which is not a Grok Build executor; start it with one of: ${EXECUTOR_NAMES}`);
        }
        if (kind.needs && !kind.needs[0].test(`${row.Executor} ${row.Why}`)) problems.push(`orchestration: row ${label} uses a ${kind.name}; its line ${kind.needs[1]}`);
      }
    }
  }

  const courier = part('Courier rows');
  const firstLine = courier?.find((line) => line.trim() !== '');
  if (firstLine && !/^\s*none\b/iu.test(firstLine)) {
    const table = firstTable(courier);
    const missing = table ? COURIER_COLUMNS.filter((column) => !table.header.includes(column)) : COURIER_COLUMNS;
    if (!table || table.rows.length === 0 || missing.length > 0) {
      problems.push(`orchestration: ### Courier rows is "none" or a table with at least the columns ${COURIER_COLUMNS.join(' | ')}`);
    } else {
      for (const row of table.rows) {
        const empty = COURIER_COLUMNS.filter((column) => column !== 'Row' && isEmptyCell(row[column]));
        if (empty.length > 0) problems.push(`orchestration: courier row ${plainCell(row.Row) || '?'} lacks ${empty.join(', ')}; a courier row names its question, the file the answer goes to, and what happens with no answer`);
      }
    }
  }
  return problems;
}

function refuseSymlink(path, label) {
  try {
    if (lstatSync(path).isSymbolicLink()) throw new Error(`refused: ${label} is a symlink: ${path}`);
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
}

function scaffold(slug, cwd) {
  if (!isValidPlanSlug(slug)) return fail(`refused: slug must match ${PLAN_SLUG_PATTERN} (got ${JSON.stringify(slug ?? '')})`);
  const workspace = realpathSync(cwd);
  const plansDirectory = join(workspace, 'plans');
  const target = join(plansDirectory, `${slug}.md`);
  refuseSymlink(plansDirectory, 'plans/');
  refuseSymlink(target, `plans/${slug}.md`);

  if (existsSync(target)) {
    process.stdout.write(`plans/${slug}.md already present — left untouched. Append task rows into "## Todos"; fill "## TL;DR (For humans)" last, then run --check.\n`);
    return 0;
  }

  mkdirSync(plansDirectory, { recursive: true });
  const containment = relative(workspace, realpathSync(plansDirectory));
  if (containment.startsWith('..') || isAbsolute(containment) || containment.split(sep)[0] !== 'plans') {
    return fail(`refused: plans/ resolves outside the workspace: ${plansDirectory}`);
  }

  const noFollow = constants.O_NOFOLLOW ?? 0;
  const descriptor = openSync(target, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o644);
  try {
    writeSync(descriptor, buildPlanSkeleton(slug));
  } finally {
    closeSync(descriptor);
  }
  process.stdout.write(`wrote plans/${slug}.md\nnext: append task batches into the "## Todos" region (column-zero \`- [ ] N. <title>\` rows), fill "## TL;DR (For humans)" LAST, then run --check plans/${slug}.md\n`);
  return 0;
}

function check(planPath, cwd) {
  const path = resolve(cwd, planPath);
  let status;
  try {
    status = lstatSync(path);
  } catch {
    return fail(`FAIL PLAN_NOT_FOUND: ${path}`);
  }
  if (status.isSymbolicLink() || !status.isFile()) return fail(`FAIL PLAN_UNSAFE: ${path} must be a regular file`);
  if (status.size > MAX_PLAN_BYTES) return fail(`FAIL PLAN_TOO_LARGE: ${path}`);
  const result = checkPlanStructure(readFileSync(path, 'utf8'), cwd);
  if (!result.ok) {
    for (const problem of result.problems) process.stderr.write(`FAIL ${problem}\n`);
    return 1;
  }
  process.stdout.write(`PASS ${planPath}: structure complete\n`);
  return 0;
}

export function runScaffoldPlanCli(argv = process.argv.slice(2), cwd = process.cwd()) {
  if (argv[0] === '--check') {
    if (argv.length !== 2) return fail('usage: scaffold-plan.mjs --check <plan.md>');
    return check(argv[1], cwd);
  }
  if (argv.length !== 1) return fail('usage: scaffold-plan.mjs <slug> | --check <plan.md>');
  return scaffold(argv[0], cwd);
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(new URL(import.meta.url).pathname)) {
  try {
    process.exitCode = runScaffoldPlanCli();
  } catch (error) {
    process.exitCode = fail(error instanceof Error ? error.message : String(error));
  }
}
