// Where the session is in the LIT workflow, for the status line's stage map.
//
// The ledger keeps the history: a prompt that names a workflow skill carries its `stage`, and a test
// run's PostToolUse or PostToolUseFailure record carries its `test` verdict. The status line reads only
// the end of the ledger, so the hooks also keep a small per-session snapshot beside it,
// `<session-hash>.workflow.json`, written only once there is something to show. Neither file holds a
// prompt, a command line, a tool argument or tool output: only stage names, plan checkbox counts with the
// next unchecked task's title, and a pass or fail verdict with one count. It depends on nothing outside this folder, so the status line
// can import it.

import { randomUUID } from 'node:crypto';
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';

import { isNowRoute } from './now-question.mjs';

export const WORKFLOW_SCHEMA = 'litgrok.workflow/v1';
export const STAGES = Object.freeze(['interview', 'plan', 'work', 'review', 'done']);
// The end of a route word: no word character or hyphen runs on, a `.` joins a name only when an ASCII letter, digit,
// `_` or `-` follows it (a file extension is ASCII, so `review.고쳐줘`, `plan...` and `team.` keep their route), and no
// `/` or `\` runs into a letter or digit. A route word inside a name (`review-notes.md`, `plan.md`, `docs/review/x`,
// `review-oc2`) picks no route; one before a space, punctuation or Korean text is still a word (`review.`, `review해줘`).
export const WORD_END = String.raw`(?![\w-]|\.[A-Za-z0-9_-]|\\[\p{L}\p{N}_]|/[\p{L}\p{N}_])`;
// The same for the token right after `lit`: `plan/review` and `review/fix` are alternatives, so the first word's route
// stands. It does not when the token has an extension, a backslash, a `://` or an empty part (`review/notes.md`).
export const LEAD_END = String.raw`(?![\w-]|\.[A-Za-z0-9_-]|\\[\p{L}\p{N}_]|/(?![^\s/\\.:]+(?:/[^\s/\\.:]+)*(?![^\s/\\.:])(?:\.+(?![A-Za-z0-9_-])|:(?![/\\]))*(?![.:\\/])))`;
const MAX_STATE_BYTES = 4096;
const MAX_COUNT = 1_000_000;
// The status line shows the plan's next task, cut to this many characters.
export const MAX_NEXT_CHARACTERS = 60;

// A body line under a row marks it when, outside inline code, it starts with `BLOCKED:` or `IMPOSSIBLE:` (after an
// optional `- ` or `* `), or has the marker right after a finished sentence ("Committed abc. BLOCKED: ..."). A marker
// inside a sentence, in backticks, after "e.g." and the like, or after a bare ")" is not one. The run guard, the
// compaction note and the status line all read rows with this, so they agree.
const NOTE_AT_START = /^\s+(?:[-*]\s+)?(BLOCKED|IMPOSSIBLE):/u;
const NOTE_AFTER_SENTENCE = /^\s+\S.*?(?<!\b(?:e\.g|i\.e|etc|cf|vs))(?:[.;!?]|\.\))\s+(BLOCKED|IMPOSSIBLE):/u;

/** `{ kind, reason }` when `line` is a BLOCKED or IMPOSSIBLE body line, else null. The reason keeps its code spans. */
export function rowNote(line) {
  // The visible text drops inline code; `at` maps each visible character back to the line.
  let visible = '';
  const at = [];
  for (const piece of String(line).matchAll(/`[^`]*`|[^`]+|`/gu)) {
    if (piece[0].length > 1 && piece[0].startsWith('`')) continue;
    for (let index = 0; index < piece[0].length; index += 1) at.push(piece.index + index);
    visible += piece[0];
  }
  const match = NOTE_AT_START.exec(visible) ?? NOTE_AFTER_SENTENCE.exec(visible);
  if (!match) return null;
  // The character after the marker's colon, in the line itself.
  return { kind: match[1], reason: String(line).slice(at[match.index + match[0].length - 1] + 1).trim() };
}

// The end of a long test log carries its summary.
const RESULT_TAIL_CHARACTERS = 64 * 1024;

// The first workflow skill a prompt names sets the stage. A bare `lit` starts litwork, as on row one, but
// only when no stage is running: it continues a running stage, and only `lit new` or `lit restart` as the
// prompt's first words starts the row over. A skill name counts only at the start of a line, with or without
// its slash, or as a slash command after a space: "why did lit-plan fire?" names no stage. `review-plan` is
// review-work in plan mode.
const STAGE_PATTERN = new RegExp(String.raw`(?:^[\t ]*\/?|\s\/)(deep-interview|lit-plan|start-work|review-work|review-plan|litwork|lit)${WORD_END}`, 'imu');
const STAGE_OF = { 'deep-interview': 'interview', 'lit-plan': 'plan', 'start-work': 'work', litwork: 'work', lit: 'work', 'review-work': 'review', 'review-plan': 'review' };

/**
 * The helpers a session's ledger leaves open, oldest first, as { id, since }. A start and an end belong together by the
 * helper's id; records without one pair in order. The end of a turn names every helper that goes on behind it, so one it
 * does not name has ended, even when its own end was never heard. `lane-finalize` closes the oldest one open at its time.
 */
export function openHelpers(records) {
  let open = [];
  for (const { event, signal, helper, helpers, recordedAt } of records) {
    if (event === 'Stop' && signal === 'turn-ended' && Array.isArray(helpers)) open = open.filter(({ id }) => helpers.includes(id));
    else if (event === 'lane-finalize') open.shift();
    else if (signal !== undefined) continue;
    else if (event === 'SubagentStart') open.push({ id: helper, since: Date.parse(recordedAt) });
    else if (event === 'SubagentStop') {
      const at = open.findIndex(({ id }) => id === helper);
      if (at >= 0) open.splice(at, 1);
    }
  }
  return open;
}

// A command counts as a test run when it calls a test runner; the command text itself is never stored.
const TEST_COMMAND = /(?:^|[\s;&|(])(?:(?:npm|pnpm|yarn|bun)\s+(?:run\s+)?test\b|node\s+(?:[^;&|\n]*\s)?--test\b|(?:npx\s+|bunx\s+)?(?:vitest|jest|mocha)\b|(?:python3?\s+-m\s+)?(?:pytest|unittest)\b|cargo\s+(?:test|nextest)\b|go\s+test\b|deno\s+test\b|make\s+(?:test|check)\b|(?:\.\/)?gradlew?\s+test\b|mvn\s+(?:-\S+\s+)*test\b|rspec\b|ctest\b|swift\s+test\b|dotnet\s+test\b)/u;
const TAP_PASS = /^\s*[#ℹ]\s*pass\s+(\d+)\s*$/gmu;
const TAP_FAIL = /^\s*[#ℹ]\s*fail\s+(\d+)\s*$/gmu;
const PASSED = /\b(\d+)\s+(?:tests?\s+)?(?:passed|passing)\b/gu;
const FAILED = /\b(\d+)\s+(?:tests?\s+)?(?:failed|failing)\b/gu;
const EXIT_TEXT = /\bexit(?:ed with)?\s+(?:code|status)[\s:=]+(-?\d+)/giu;
const EXIT_KEY = /^(?:exit_?code|exitCode|exit_?status|returncode)$/iu;
const FAIL_MARK = /^(?:FAIL\b|not ok \d)/mu;

// Heredoc bodies and quoted strings are data: a script that only mentions a test runner, such as a plan
// check that embeds the plan's test command, is not a test run.
function commandWords(command) {
  const kept = [];
  let delimiter = null;
  for (const line of command.split('\n')) {
    if (delimiter !== null) {
      if (line.trim() === delimiter) delimiter = null;
      continue;
    }
    kept.push(line);
    const heredoc = /<<-?\s*(['"]?)([A-Za-z_][\w-]*)\1/u.exec(line);
    if (heredoc) delimiter = heredoc[2];
  }
  return kept.join('\n').replace(/'[^'\n]*'|"(?:[^"\\\n]|\\.)*"/gu, "''");
}

const RESTART_PATTERN = new RegExp(String.raw`^\s*\/?lit\s+(?:new|restart)${LEAD_END}`, 'iu');
// `lit plan` as the prompt's first words is the spaced spelling of `lit-plan`.
const SPACED_PLAN_PATTERN = new RegExp(String.raw`^\s*\/?lit\s+plan${LEAD_END}`, 'iu');
// `lit review` is the spaced spelling of `review-work`; the mode word after it is for the skill to read.
const SPACED_REVIEW_PATTERN = new RegExp(String.raw`^\s*\/?lit\s+review${LEAD_END}`, 'iu');
// `lit plan review` and `lit 계획 리뷰` as the prompt's first words ask for plan review, not a new plan. A Korean
// word runs on with its particle, so 리뷰 counts only before a space, punctuation or the end.
const SPACED_PLAN_REVIEW_PATTERN = new RegExp(String.raw`^\s*\/?lit\s+(?:plan\s+review${LEAD_END}|계획\s*리뷰(?=$|[\s.,:;!?。]))`, 'iu');
// Open brainstorming is no workflow stage: it names its own discipline and leaves the row where it was.
const BRAINSTORM_PATTERN = new RegExp(String.raw`^\s*\/?(?:lit-brainstorm${WORD_END}|lit\s+(?:brainstorm|brainstorming|ideation|ideate|idea|ideas)${LEAD_END})`, 'iu');
// `lit crucible` judges a plan or a run that exists (or makes the pre-planning packet): it names its own discipline and
// leaves the row, and a running lit-plan discipline, where they were, so it is never read as a lit-plan turn.
const CRUCIBLE_PATTERN = new RegExp(String.raw`^\s*\/?(?:lit-crucible|lit\s+\+?crucible)(?![\w/-])${WORD_END}`, 'iu');
// `lit-loop` is the hyphenated spelling of a lit run, as the prompt's first or last word; a mention inside a
// sentence is no route. `lit` and `litwork` also start a run as the prompt's last word.
const LEADING_LOOP_PATTERN = new RegExp(String.raw`^\s*\/?lit-loop${WORD_END}`, 'iu');
const TRAILING_RUN_PATTERN = /(?:^|\s)\/?(lit-loop|litwork|lit)[\s.!?。]*$/iu;

/**
 * The stage a prompt names and how it enters it: 'switch' for a named skill (`discipline` is 'lit-plan' for the
 * spaced `lit plan`, null for the spaced `lit review`), 'continue' or 'restart' for lit. A brainstorm prompt
 * carries the discipline 'lit-brainstorm' and no stage; so does
 * `lit crucible` with 'lit-crucible'. A status word (`lit now`, `lit adhd`) carries 'lit-adhd', no stage and the view 'now',
 * and leaves the running discipline selected.
 */
export function entryFromPrompt(visibleText) {
  if (typeof visibleText !== 'string') return null;
  if (BRAINSTORM_PATTERN.test(visibleText)) return { stage: null, entry: 'switch', discipline: 'lit-brainstorm' };
  if (isNowRoute(visibleText)) return { stage: null, entry: 'switch', discipline: 'lit-adhd', view: 'now' };
  if (CRUCIBLE_PATTERN.test(visibleText)) return { stage: null, entry: 'switch', discipline: 'lit-crucible' };
  if (LEADING_LOOP_PATTERN.test(visibleText)) return { stage: STAGE_OF.litwork, entry: 'switch' };
  const match = STAGE_PATTERN.exec(visibleText);
  if (!match) {
    const trailing = TRAILING_RUN_PATTERN.exec(visibleText)?.[1].toLowerCase();
    if (trailing === undefined) return null;
    return trailing === 'lit' ? { stage: STAGE_OF.lit, entry: 'continue' } : { stage: STAGE_OF.litwork, entry: 'switch' };
  }
  const token = match[1].toLowerCase();
  if (token === 'review-plan') return { stage: STAGE_OF[token], entry: 'switch', discipline: 'review-work' };
  if (token !== 'lit') return { stage: STAGE_OF[token], entry: 'switch' };
  if (SPACED_PLAN_REVIEW_PATTERN.test(visibleText)) return { stage: STAGE_OF['review-work'], entry: 'switch', discipline: 'review-work' };
  if (SPACED_PLAN_PATTERN.test(visibleText)) return { stage: STAGE_OF['lit-plan'], entry: 'switch', discipline: 'lit-plan' };
  if (SPACED_REVIEW_PATTERN.test(visibleText)) return { stage: STAGE_OF['review-work'], entry: 'switch', discipline: 'review-work' };
  return { stage: STAGE_OF.lit, entry: RESTART_PATTERN.test(visibleText) ? 'restart' : 'continue' };
}

export function stageFromPrompt(visibleText) {
  return entryFromPrompt(visibleText)?.stage ?? null;
}

function lastCount(text, pattern) {
  let count = null;
  for (const match of text.matchAll(pattern)) count = Number(match[1]);
  return count !== null && Number.isSafeInteger(count) && count <= MAX_COUNT ? count : null;
}

function resultText(result) {
  if (typeof result === 'string') return { text: result.slice(-RESULT_TAIL_CHARACTERS), exitCode: null };
  const parts = [];
  let exitCode = null;
  const walk = (value, key, depth) => {
    if (depth > 4) return;
    if (typeof value === 'string') parts.push(value);
    else if (typeof value === 'number' && Number.isInteger(value) && EXIT_KEY.test(key)) exitCode = value;
    else if (value && typeof value === 'object') {
      for (const [childKey, child] of Object.entries(value)) walk(child, childKey, depth + 1);
    }
  };
  walk(result, '', 0);
  return { text: parts.join('\n').slice(-RESULT_TAIL_CHARACTERS), exitCode };
}

// An interface probe: a browser check of a rendered page. Its verdict is the exit code, and a BLOCKED line fails it.
const PROBE_COMMAND = /(?:^|[\s;&|(/])(?:playwright|agent-browser|lighthouse|pa11y|axe|interface-probe|visual-qa)\b/u;

/** The verdict of an interface probe run ('pass' or 'fail'), or null when the call was no probe or has no exit code. */
export function probeVerdict({ toolInput, toolResult }, failed = false) {
  const command = toolInput?.command ?? toolInput?.cmd;
  if (typeof command !== 'string' || command.length > 16 * 1024 || !PROBE_COMMAND.test(commandWords(command))) return null;
  const { text, exitCode } = resultText(toolResult);
  if (failed || /^\s*BLOCKED\b/mu.test(text)) return 'fail';
  return exitCode === null ? null : exitCode === 0 ? 'pass' : 'fail';
}

/**
 * The verdict of a test run, or null when the tool call was not a test run or its outcome cannot be
 * read. Returns { verdict: 'pass' | 'fail', count? }: the passing count for a pass, the failing count
 * for a fail, each only when the runner printed it.
 */
export function testVerdict({ toolInput, toolResult }, failed = false) {
  const command = toolInput?.command ?? toolInput?.cmd;
  if (typeof command !== 'string' || command.length > 16 * 1024 || !TEST_COMMAND.test(commandWords(command))) return null;
  const { text, exitCode: exitKey } = resultText(toolResult);
  const tapPassed = lastCount(text, TAP_PASS);
  const tapFailed = lastCount(text, TAP_FAIL);
  const tap = tapPassed !== null || tapFailed !== null;
  const passed = tap ? tapPassed : lastCount(text, PASSED);
  const failedCount = tap ? tapFailed : lastCount(text, FAILED);
  const exitCode = exitKey ?? lastCount(text, EXIT_TEXT);
  let verdict = null;
  if (failed || (failedCount ?? 0) > 0) verdict = 'fail';
  else if (exitCode !== null) verdict = exitCode === 0 ? 'pass' : 'fail';
  else if (passed !== null) verdict = 'pass';
  else if (FAIL_MARK.test(text)) verdict = 'fail';
  if (verdict === null) return null;
  const count = verdict === 'pass' ? passed : failedCount;
  return count !== null && (verdict === 'pass' || count > 0) ? { verdict, count } : { verdict };
}

export function workflowStatePath(ledgerFile) {
  return ledgerFile.replace(/\.jsonl$/u, '.workflow.json');
}

const isCount = (value) => Number.isSafeInteger(value) && value >= 0 && value <= MAX_COUNT;
// The plan a start path named: `plans/<name>.md`, inside the project. Records from before it carry none.
export const PLAN_PATH = /^plans\/[\w.-]{1,120}\.md$/u;

/** The plan a start-work prompt names (`/start-work plans/x.md`, `lit start plans/x.md`), or null. */
export function planPathFromPrompt(visibleText) {
  if (typeof visibleText !== 'string' || !new RegExp(String.raw`(?:^|[\s/])(?:start-work${WORD_END}|lit\s+start${LEAD_END})`, 'iu').test(visibleText)) return null;
  const match = /(?:^|[\s`'"])(?:\.\/)?(plans\/[\w.-]{1,120}\.md)(?=$|[\s`'".,;:)])/u.exec(visibleText);
  return match ? match[1] : null;
}
const isTime = (value) => typeof value === 'string' && Number.isFinite(Date.parse(value));

function validState(state, sessionId) {
  return state !== null && typeof state === 'object' && !Array.isArray(state)
    && state.schema === WORKFLOW_SCHEMA && state.sessionId === sessionId
    && (state.stage === null || STAGES.includes(state.stage))
    && Array.isArray(state.visited) && state.visited.length <= STAGES.length && state.visited.every((stage) => STAGES.includes(stage))
    && typeof state.ended === 'boolean'
    && (state.active === undefined || (typeof state.active === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/iu.test(state.active)))
    && (state.planPath === undefined || (typeof state.planPath === 'string' && PLAN_PATH.test(state.planPath)))
    && (state.plan === null || (isCount(state.plan?.done) && isCount(state.plan?.total) && state.plan.done <= state.plan.total
      && (state.plan.blockedRows === undefined || (isCount(state.plan.blockedRows) && state.plan.blockedRows <= state.plan.total - state.plan.done))
      && (state.plan.next === undefined || (typeof state.plan.next === 'string' && [...state.plan.next].length <= MAX_NEXT_CHARACTERS && !/[\u0000-\u001f\u007f-\u009f]/u.test(state.plan.next)))))
    && (state.test === null || (['pass', 'fail'].includes(state.test?.verdict) && (state.test.count === undefined || isCount(state.test.count)) && isTime(state.test.at)))
    && isTime(state.updatedAt);
}

/** This session's snapshot, or null when it is missing, malformed, oversized, a symlink or another session's. */
export function readWorkflowState(path, sessionId) {
  let descriptor;
  try {
    descriptor = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
  } catch {
    return null;
  }
  try {
    const status = fstatSync(descriptor);
    if (!status.isFile() || status.size > MAX_STATE_BYTES) return null;
    const buffer = Buffer.alloc(status.size);
    const state = JSON.parse(buffer.subarray(0, readSync(descriptor, buffer, 0, status.size, 0)).toString('utf8'));
    return validState(state, sessionId) ? state : null;
  } catch {
    return null;
  } finally {
    closeSync(descriptor);
  }
}

/**
 * Applies one hook's news to the snapshot: { stage } when a prompt names a workflow skill (with its
 * { entry }: a 'continue' keeps a running stage, a 'restart' clears the path and the test verdict),
 * { active } the discipline an explicit switch selected (a bare lit continues it; null clears it), { ended } when a turn stops (true) or is held (false), { plan } and { test }. A turn that ends a review with
 * every plan task checked moves the stage to done. Nothing is written for a session with nothing to show.
 */
export function updateWorkflowState(ledgerFile, sessionId, { stage, entry, active, ended, plan, planPath, test, now = new Date() }) {
  const path = workflowStatePath(ledgerFile);
  try {
    if (lstatSync(path).isSymbolicLink()) throw new Error('WORKFLOW_STATE_UNSAFE');
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  const previous = readWorkflowState(path, sessionId);
  const state = previous ?? { schema: WORKFLOW_SCHEMA, sessionId, stage: null, visited: [], ended: false, plan: null, test: null };
  if (stage !== undefined && stage !== null) {
    if (entry === 'restart') Object.assign(state, { visited: [], plan: null, test: null });
    if (!(entry === 'continue' && state.stage !== null && state.stage !== 'done')) {
      state.stage = stage;
      if (!state.visited.includes(stage)) state.visited = STAGES.filter((name) => name === stage || state.visited.includes(name));
    }
    state.ended = false;
  }
  if (typeof active === 'string') state.active = active;
  else if (active === null) delete state.active;
  if (typeof planPath === 'string' && PLAN_PATH.test(planPath)) state.planPath = planPath;
  else if (planPath === null) delete state.planPath;
  if (plan !== undefined) state.plan = plan;
  if (test) state.test = { ...test, at: now.toISOString() };
  if (typeof ended === 'boolean' && state.stage !== null) {
    state.ended = ended;
    if (ended && state.stage === 'review' && state.plan && state.plan.total > 0 && state.plan.done === state.plan.total) {
      state.stage = 'done';
      state.visited = STAGES.filter((name) => name === 'done' || state.visited.includes(name));
    }
  }
  if (previous === null && state.stage === null && state.test === null && state.active === undefined) return null;
  state.updatedAt = now.toISOString();
  if (!validState(state, sessionId)) throw new Error('WORKFLOW_STATE_INVALID');
  const content = `${JSON.stringify(state)}\n`;
  if (Buffer.byteLength(content) > MAX_STATE_BYTES) throw new Error('WORKFLOW_STATE_TOO_LARGE');
  const temporary = `${path}.${randomUUID()}.tmp`;
  try {
    writeFileSync(temporary, content, { flag: 'wx', mode: 0o600 });
    renameSync(temporary, path);
  } finally {
    try {
      unlinkSync(temporary);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
  return state;
}
