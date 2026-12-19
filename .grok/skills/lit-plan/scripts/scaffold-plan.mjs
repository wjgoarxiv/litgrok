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
<!-- Optional: a line "Summary-ko: 한 줄 요약" here names this plan in the Korean lit adhd recap. -->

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
// hand-off is not checked. An older plan is checked when it has a "## Orchestration" heading or a
// Parallelization line that names a subagent, a workflow, lit-team or herdr, and it fails when its
// tables use other column names than the ones below. start-work never runs this check.
export const SINGLE_LANE_LINE = 'Orchestration: single lane';
export const ORCHESTRATION_PARTS = ['Executors', 'Isolation', 'Concurrency', 'Hand-back', 'Watchdog', 'Courier rows', 'Guard notes'];
// The header each orchestration table must carry, at least; a plan may add columns of its own.
const TABLE_COLUMNS = {
  matrix: ['Row', 'Needs first', 'Same lane as', 'Runs with', 'Who else must act'],
  executors: ['Row', 'Executor', 'Why', 'Fallback'],
  courier: ['Row', 'Question', 'Answer file', 'Default'],
};
export const MATRIX_COLUMNS = TABLE_COLUMNS.matrix;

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
// Words on a row's Parallelization line that give the row to someone besides the main session.
const HANDS_OFF = /spawn_subagent|\bsubagents?\b|\bworkflow\b|\blit[- ]team\b|\bherdr\b|\.grok\/agents\//iu;
const ORCHESTRATION_HEADING = '## Orchestration';
// A cell that says nothing: empty, a dash, none, n/a or no, once its (notes in brackets) are dropped.
const SAYS_NOTHING = new Set(['', '-', '—', 'none', 'n/a', 'no']);
// "rows 1 to 900000" would list every number up to the end; a plan never has this many rows.
const MOST_ROWS = 200;

const withoutNotes = (cell) => cell.replace(/\([^)]*\)/gu, '').trim();
const saysNothing = (cell) => SAYS_NOTHING.has(withoutNotes(cell).toLowerCase());

// The level (2 or 3) of a visible line that is `## <title>` or `### <title>`, or 0.
function headingLevel(line, title) {
  const space = line.indexOf(' ');
  const hashes = line.slice(0, space);
  return (hashes === '##' || hashes === '###') && line.slice(space + 1).trimEnd() === title ? hashes.length : 0;
}

// The visible lines under the heading at `position`, up to the next heading at its level or above.
function underHeading(lines, position) {
  const level = lines[position].line.indexOf(' ');
  const body = [];
  for (const entry of lines.slice(position + 1)) {
    const hashes = /^#+(?= )/u.exec(entry.line)?.[0];
    if (hashes !== undefined && hashes.length <= level) break;
    body.push(entry);
  }
  return body;
}

// The lines of the first `## <title>` or `### <title>` heading among `lines`, or null when there is none.
function part(lines, title) {
  const position = lines.findIndex(({ line }) => headingLevel(line, title) > 0);
  return position === -1 ? null : underHeading(lines, position);
}

// The first table among `lines`: its header cells and one cell reader per body row (`read(column)`). A line that starts
// and ends with `|` belongs to the table; the `| --- |` line under the header is skipped.
function readTable(lines) {
  const piped = ({ line }) => line.trim().length > 1 && line.trim().startsWith('|') && line.trim().endsWith('|');
  const start = lines.findIndex(piped);
  if (start === -1) return null;
  const end = lines.findIndex((entry, position) => position > start && !piped(entry));
  const [header, ...body] = lines.slice(start, end === -1 ? undefined : end).map(({ line }) => line.trim().slice(1, -1).split('|').map((cell) => cell.trim()));
  const rows = body
    .filter((cells) => !cells.every((cell) => /^:?-{3,}:?$/u.test(cell)))
    .map((cells) => (column) => cells[header.indexOf(column)] ?? '');
  return { header, rows };
}

// Each row a cell names, as the plan numbers it: "1", "F1", "2, 3", "rows 4 to 6", "1-3", "F1–F4".
function namedRows(cell) {
  const named = [];
  for (const piece of withoutNotes(cell).split(/,|\band\b/u)) {
    const match = /^(?:rows?\s+)?(F?)(\d+)(?:\s*(?:to|-|–)\s*F?(\d+))?$/iu.exec(piece.trim());
    if (!match) continue;
    const prefix = match[1].toUpperCase();
    const first = Number(match[2]);
    const last = match[3] === undefined ? first : Number(match[3]);
    if (last < first || last - first > MOST_ROWS) continue;
    for (let number = first; number <= last; number += 1) named.push(`${prefix}${number}`);
  }
  return [...new Set(named)];
}

// Columns the table lacks, given the header it needs.
const lacking = (table, columns) => columns.filter((column) => !table.header.includes(column));

function checkPlanOrchestration(visibleLines, planRows) {
  const problems = [];
  const singleLane = visibleLines.some(({ line }) => line.trim() === SINGLE_LANE_LINE);
  const sectionAt = visibleLines.findIndex(({ line }) => line.trimEnd() === ORCHESTRATION_HEADING);
  const handsOff = sectionAt !== -1 || visibleLines.some(({ line }) => /^\s+Parallelization:/u.test(line) && HANDS_OFF.test(line));
  const parts = ORCHESTRATION_PARTS.map((title) => `### ${title}`).join(', ');

  if (singleLane) {
    if (sectionAt !== -1) problems.push(`orchestration: the plan says "${SINGLE_LANE_LINE}" and has a ## Orchestration section; delete one of them`);
    else if (handsOff) problems.push(`orchestration: the plan says "${SINGLE_LANE_LINE}" but a Parallelization line hands a row to someone else; replace the line with a ## Orchestration section (${parts})`);
    return problems;
  }
  if (!handsOff) return problems;

  // The skeleton leaves an empty matrix under "## Execution strategy"; the first matrix with rows counts.
  let matrix = null;
  for (const [position, { line }] of visibleLines.entries()) {
    if (headingLevel(line, 'Dependency matrix') === 0) continue;
    const table = readTable(underHeading(visibleLines, position));
    if (table && table.rows.length > 0) {
      matrix = table;
      break;
    }
  }
  if (matrix === null) {
    problems.push(`orchestration: missing "Dependency matrix" table; fill the one under "### Dependency matrix" with the columns ${MATRIX_COLUMNS.join(' | ')}`);
  } else if (lacking(matrix, MATRIX_COLUMNS).length > 0) {
    problems.push(`orchestration: the dependency matrix lacks the column(s) ${lacking(matrix, MATRIX_COLUMNS).join(', ')}; its header is ${MATRIX_COLUMNS.join(' | ')}`);
  } else {
    const lineOf = new Map();
    for (const read of matrix.rows) for (const id of namedRows(read('Row'))) lineOf.set(id, read);
    const absent = planRows.filter((id) => !lineOf.has(id));
    if (absent.length > 0) problems.push(`orchestration: the dependency matrix has no line for row(s) ${absent.join(', ')}; add one per row (a range such as "1 to 4" counts)`);
    const said = new Set();
    for (const [id, read] of lineOf) {
      const lane = read('Same lane as');
      if (saysNothing(lane)) continue;
      for (const other of namedRows(read('Runs with'))) {
        const pair = [id, other].sort().join(' and ');
        const peer = lineOf.get(other);
        if (other === id || peer === undefined || said.has(pair)) continue;
        if (withoutNotes(peer('Same lane as')).toLowerCase() !== withoutNotes(lane).toLowerCase()) continue;
        said.add(pair);
        problems.push(`orchestration: rows ${pair} are set to run together but share the lane "${withoutNotes(lane)}"; one writer per checkout, so set "Runs with" to none or give one row its own lane`);
      }
    }
  }

  if (sectionAt === -1) {
    problems.push(`orchestration: missing section: ## Orchestration; a row is handed to someone besides the main session, so add the section with ${parts}, or write "${SINGLE_LANE_LINE}" if the main session runs every row`);
    return problems;
  }
  const section = underHeading(visibleLines, sectionAt);
  for (const title of ORCHESTRATION_PARTS) {
    const body = part(section, title);
    if (body === null) problems.push(`orchestration: missing part: ### ${title}; add it under ## Orchestration (write "none" when nothing applies)`);
    else if (body.every(({ line }) => line.trim() === '')) problems.push(`orchestration: part ### ${title} is empty; write what applies, or "none"`);
  }

  const executorLines = part(section, 'Executors');
  const executors = executorLines && readTable(executorLines);
  if (executorLines && (!executors || executors.rows.length === 0)) {
    problems.push(`orchestration: ### Executors needs a table with the columns ${TABLE_COLUMNS.executors.join(' | ')}`);
  } else if (executors && lacking(executors, TABLE_COLUMNS.executors).length > 0) {
    problems.push(`orchestration: the executors table lacks the column(s) ${lacking(executors, TABLE_COLUMNS.executors).join(', ')}; its header is ${TABLE_COLUMNS.executors.join(' | ')}`);
  } else if (executors) {
    const covered = new Set(executors.rows.flatMap((read) => namedRows(read('Row'))));
    const absent = planRows.filter((id) => !covered.has(id));
    if (absent.length > 0) problems.push(`orchestration: ### Executors names no executor for row(s) ${absent.join(', ')}; add a line for each`);
    for (const read of executors.rows) {
      const label = withoutNotes(read('Row')) || '?';
      const executor = read('Executor');
      const fallback = read('Fallback');
      const kind = GROK_EXECUTORS.find(({ pattern }) => pattern.test(executor));
      if (!kind) {
        problems.push(`orchestration: row ${label} names the executor "${executor}", which Grok Build does not have; use one of: ${EXECUTOR_NAMES}`);
        continue;
      }
      if (saysNothing(read('Why'))) problems.push(`orchestration: row ${label} gives no reason for its executor; fill "Why"`);
      if (kind.delegate && saysNothing(fallback)) {
        problems.push(`orchestration: row ${label} is handed to a ${kind.name} with no fallback; name who takes it over (${EXECUTOR_NAMES})`);
      } else if (kind.delegate && !GROK_EXECUTORS.some(({ pattern }) => pattern.test(fallback))) {
        problems.push(`orchestration: row ${label} falls back to "${fallback}", which is not a Grok Build executor; start it with one of: ${EXECUTOR_NAMES}`);
      }
      if (kind.needs && !kind.needs[0].test(`${executor} ${read('Why')}`)) problems.push(`orchestration: row ${label} uses a ${kind.name}; its line ${kind.needs[1]}`);
    }
  }

  // Courier rows: "none" with no table, or a table. A table is checked whenever there is one, also under a "none" line.
  const courierLines = part(section, 'Courier rows');
  const courier = courierLines && readTable(courierLines);
  const opening = courierLines?.find(({ line }) => line.trim() !== '')?.line.trim();
  const courierShape = `orchestration: ### Courier rows is "none" or a table with at least the columns ${TABLE_COLUMNS.courier.join(' | ')}`;
  if (!courier) {
    if (opening !== undefined && !/^none\b/iu.test(opening)) problems.push(courierShape);
  } else if (courier.rows.length === 0 || lacking(courier, TABLE_COLUMNS.courier).length > 0) {
    problems.push(courierShape);
  } else {
    for (const read of courier.rows) {
      const empty = TABLE_COLUMNS.courier.slice(1).filter((column) => saysNothing(read(column)));
      if (empty.length > 0) problems.push(`orchestration: courier row ${withoutNotes(read('Row')) || '?'} lacks ${empty.join(', ')}; a courier row names its question, the file the answer goes to, and what happens with no answer`);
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
