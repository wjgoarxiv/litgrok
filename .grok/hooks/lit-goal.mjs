// The hook half of lit-plan's approval. goal-propose.mjs asked the question and wrote consent.json; when the
// user's whole prompt is exactly `yes` (or `go`), this module starts start-work on the plan with no goal; exactly
// `yes goal` starts it and arms LitGrok's own goal record in the same step. A `go` with nothing waiting leaves a
// one-shot hint (go-hint.json) that names the plan to type. It closes the record on `lit cancel` and gives
// the Stop hook its turn-end work. Grok Build's native
// `/goal` is typed by the user alone, so nothing here sets, reads or clears it.
//
//   owner.json   { plan, condition|null, reason|null, hash, id, check, sessionId, armedAt, start, asked?, closed? }
//   answer.json  { id, did, line, at }: the one status line for that yes
//
// Starting is code-owned: the hook moves this session's workflow row to the work stage, exactly as typing
// `/start-work <plan>` does, and the Stop hook at the end of that same turn holds it once with the instruction
// to run start-work on the plan. Grok Build drops what a prompt hook prints, so the Stop decision is the one
// channel that reaches the model. If the start is refused (the plan is gone, another session's start-work is
// running), no goal is armed either. The goal check at turn end is advisory: when every row is ticked, the Stop
// hook holds the turn once and asks for the plan's check; it never runs the check itself.
//
// A lit run with no plan gets one question too (`offerLoopGoal`, `loopGoalNotice`). The first activation of a run
// route in a project with a test command records a `kind: "loop"` consent without running anything; the prompt
// hook cannot show it, so the first tool call (PreToolUse `additionalContext`) or, with no tool call, the Stop
// decision carries the exact question to the model once. An exact `yes` arms the same owner record, starts no
// start-work and has no turn-end check; the same two channels tell the model the one line to show. Advisory
// throughout: Grok Build takes `/goal` only from the user, who pastes the line.

import { closeSync, constants, fstatSync, lstatSync, mkdirSync, openSync, readFileSync, readSync, readdirSync, realpathSync, renameSync, unlinkSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { GOAL_DIR, GOAL_STATUS, conditionHash, consentAnswer, consentIsLive, consentKey, goalGuide, planRows } from '../skills/lit-plan/scripts/goal-condition.mjs';
import { LOOP_STATUS, detectCheck, loopConsentIsLive, proposeLoopGoal } from './lit-loop-goal.mjs';
import { isStatusAsk } from './now-question.mjs';
import { readRun, runOwner } from './start-work-run.mjs';
import { LEAD_END, WORD_END, updateWorkflowState } from './workflow-stage.mjs';

export const GOAL_SIGNAL = 'goal-turn-end-check';
const CANCEL_PROMPT = /^\s*lit\s+(?:cancel|취소)\s*$/iu;
export const START_SIGNAL = 'start-work-handoff';
export const LOOP_SIGNAL = 'goal-loop-notice';
const LOOP_ROUTE_DENY = new RegExp(String.raw`^(?:cancel|start|go|plan|review|team|goal|handoff|recap|adhd|rewind|humaniz\w*|hijack|brainstorm\w*|ideation|ideate|ideas?|ultra-brainstorm|research|crucible|\+\S+)${LEAD_END}`, 'iu');
// A request that only reads (explain, summarize, compare, a question) has nothing a test can prove done: no goal question.
const READ_ONLY_OBJECTIVE = /^(?:explain|describe|summari[sz]e|what|why|how|where|which|who|when|walk me through|tell me|show me|compare|analy[sz]e|audit|inspect|understand)(?=$|[^\w-])|\?\s*$|(?:설명|요약|분석|알려|검토|리뷰|조사|비교)\S*\s*[.!。]*$/iu;
const MAX_RECORD_BYTES = 16 * 1024;
const noFollow = constants.O_NOFOLLOW ?? 0;
const RUN_FRESH_MS = 30 * 60 * 1000;
const LOOP_GOAL_TTL_MS = 24 * 60 * 60 * 1000;
// `go` (also `lit go`, `ㄱㄱ`, `고`, `진행`) as the whole prompt: it answers a waiting plan question as `yes` does.
const GO_PROMPT = /^\s*(?:(?:lit\s+)?go|ㄱㄱ|고|진행)[\s.!?]*$/iu;
export const isGoPrompt = (prompt) => typeof prompt === 'string' && prompt.length <= 64 && GO_PROMPT.test(prompt);
const GO_HINT = 'go-hint.json';

// The goal directory if every part of it is a real directory; it is never created here.
function goalDirectory(workspaceRoot) {
  let cursor = workspaceRoot;
  for (const part of GOAL_DIR) {
    cursor = join(cursor, part);
    const status = lstatSync(cursor, { throwIfNoEntry: false });
    if (status === undefined || !status.isDirectory() || status.isSymbolicLink()) return null;
  }
  return cursor;
}

function readRecord(path) {
  let descriptor;
  try {
    descriptor = openSync(path, constants.O_RDONLY | noFollow);
  } catch {
    return null;
  }
  try {
    const status = fstatSync(descriptor);
    if (!status.isFile() || status.size > MAX_RECORD_BYTES) return null;
    const buffer = Buffer.alloc(status.size);
    const value = JSON.parse(buffer.subarray(0, readSync(descriptor, buffer, 0, status.size, 0)).toString('utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  } finally {
    closeSync(descriptor);
  }
}

function writeRecord(directory, name, value) {
  const staging = join(directory, `${name}.${process.pid}.tmp`);
  const descriptor = openSync(staging, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600);
  try {
    writeSync(descriptor, `${JSON.stringify(value)}\n`);
  } finally {
    closeSync(descriptor);
  }
  renameSync(staging, join(directory, name));
}

function removeRecord(directory, name) {
  try {
    if (lstatSync(join(directory, name)).isFile()) unlinkSync(join(directory, name));
  } catch {
    // Nothing to remove.
  }
}

/** Read the live owner record of this project, or null. */
export function readGoalOwner(workspaceRoot) {
  const directory = goalDirectory(workspaceRoot);
  if (directory === null) return null;
  const owner = readRecord(join(directory, 'owner.json'));
  const key = consentKey(owner);
  return owner && key && owner.hash === conditionHash(key) ? owner : null;
}

// Why start-work cannot start on this plan now, or null. The plan must be a regular file inside the project, and no
// other session may have a start-work run going: an open owner record, or a fresh unfinished work stage.
function startRefusal({ workspaceRoot, sessionId, plan, now }) {
  const root = resolve(workspaceRoot);
  const planPath = resolve(root, String(plan ?? ''));
  if (relative(root, planPath).startsWith('..')) return `${plan} is outside this project`;
  const status = lstatSync(planPath, { throwIfNoEntry: false });
  if (!status?.isFile()) return `${plan} was not found`;
  const owner = readGoalOwner(workspaceRoot);
  if (owner && !owner.closed && owner.start && owner.sessionId !== sessionId) {
    return `another session's start-work is running ${owner.plan} (session ${String(owner.sessionId).slice(0, 8)})`;
  }
  // The start-work run itself, as the prompt hook would find it when it starts the run: refused here, before the
  // question is used up, so the same answer works once that run is over.
  const run = readRun(root);
  if (run && run.status === 'active' && run.sessionId !== sessionId && runOwner(root, run, now).live) {
    return `another session's start-work run is active on ${run.plan} (session ${String(run.sessionId).slice(0, 8)})`;
  }
  const ledger = join(root, '.grok', 'litgrok', 'session-ledger');
  let names = [];
  try {
    names = readdirSync(ledger).filter((name) => name.endsWith('.workflow.json'));
  } catch {
    return null;
  }
  for (const name of names) {
    const state = readRecord(join(ledger, name));
    if (!state || state.sessionId === sessionId || state.stage !== 'work' || state.ended !== false) continue;
    if (now - Date.parse(state.updatedAt) > RUN_FRESH_MS) continue;
    // The work row a cancelled or ended run left behind is not a run going on: the cancel that ends it lets a refused yes start.
    if (run && run.sessionId === state.sessionId && run.status !== 'active') continue;
    // A run whose own plan has every row ticked is finished, whatever its row still says.
    if (typeof state.planPath === 'string' && finished(root, state.planPath)) continue;
    return `another session's start-work is running (session ${String(state.sessionId).slice(0, 8)})`;
  }
  return null;
}

function finished(root, plan) {
  try {
    const rows = planRows(readFileSync(resolve(root, plan), 'utf8'));
    return rows.length > 0 && rows.every((row) => row.checked);
  } catch {
    return false;
  }
}

function answer(directory, id, did, line, now) {
  writeRecord(directory, 'answer.json', { id, did, line, at: new Date(now).toISOString() });
  return line;
}

// The yes to a lit run's question: arm the owner record for this session. No plan, no start-work, no workflow row
// change; `announce` makes the next tool call or Stop tell the model the one line to show.
function armLoopGoal({ directory, consent, sessionId, now }) {
  const { condition, hash, id, check } = consent;
  const at = new Date(now).toISOString();
  writeRecord(directory, 'owner.json', { version: 2, kind: 'loop', plan: null, condition, reason: null, hash, id, check: check ?? null, sessionId, armedAt: at, announce: { at } });
  return { did: 'loop-armed', id, status: answer(directory, id, 'loop-armed', LOOP_STATUS.armed(id, condition), now) };
}

// The goal directory, made when it is missing (the prompt hook's own records need it before any question was asked).
function ensureGoalDirectory(workspaceRoot) {
  let cursor = workspaceRoot;
  for (const part of GOAL_DIR) {
    cursor = join(cursor, part);
    try {
      mkdirSync(cursor, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
    const status = lstatSync(cursor);
    if (!status.isDirectory() || status.isSymbolicLink()) return null;
    // `.grok/litgrok/` holds runtime state only; keep it out of the user's commits as the other hooks do.
    if (part === 'litgrok') {
      try {
        writeFileSync(join(cursor, '.gitignore'), '*\n', { flag: 'wx', mode: 0o644 });
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error;
      }
    }
  }
  return cursor;
}

// The plan question this prompt may answer, as { base, directory, consent }: the project's own record, or one that
// goal-propose.mjs wrote in a folder between the project and the prompt's cwd (the shell had moved into a nested
// checkout when lit-plan asked). The first live plan question wins; else the project's record as it is.
function findConsent(workspaceRoot, eventCwd, now) {
  const root = resolve(workspaceRoot);
  const folders = [root];
  let cursor = null;
  try {
    cursor = typeof eventCwd === 'string' && eventCwd ? realpathSync(eventCwd) : null;
  } catch {
    cursor = null;
  }
  for (; cursor && cursor !== root && cursor.startsWith(`${root}${sep}`); cursor = dirname(cursor)) folders.push(cursor);
  let own = null;
  for (const base of folders) {
    const directory = goalDirectory(base);
    if (directory === null) continue;
    const consent = readRecord(join(directory, 'consent.json'));
    if (base === root) own = consent ? { base, directory, consent } : null;
    if (consent && consent.kind !== 'loop' && consentIsLive(consent, now)) return { base, directory, consent };
  }
  return own;
}

/**
 * The prompt side. `yes` (or `go`) to a live consent starts the work and `yes goal` also arms the goal, both in the
 * owner record for this session; `no` drops the consent; `edit` leaves it for the next question. A start refused
 * for a reason that can pass (another session's run) keeps the question, so the same word works later. A `go` with
 * no plan question waiting returns `go-nothing`: the prompt hook decides whether the model gets a one-line hint.
 * `lit cancel` closes this session's own record.
 * Returns what happened, for tests and the ledger; it prints nothing (the host drops the output).
 */
export function answerGoalPrompt({ workspaceRoot, sessionId, prompt, eventCwd = null, ledgerFile = null, now = Date.now() }) {
  if (typeof sessionId !== 'string' || !sessionId) return { did: 'none' };
  let directory = goalDirectory(workspaceRoot);
  // A go hint is for the turn that typed `go`; the next prompt drops it unread.
  if (directory !== null) dropGoHint(directory, sessionId);
  // A typed cancel also drops a waiting plan question, so a later `yes` starts nothing. A question whose start was refused
  // (another session's run was open) stays: the cancel that ends that run is what lets it start.
  if (directory !== null && CANCEL_PROMPT.test(String(prompt ?? '')) && readRecord(join(directory, 'consent.json'))?.refused !== true) removeRecord(directory, 'consent.json');
  // `lit now` and a plain status question answer nothing: whatever waits for a yes keeps waiting.
  if (isStatusAsk(prompt)) return { did: 'none' };
  let reply = consentAnswer(prompt);
  const go = reply === null && isGoPrompt(prompt);
  const found = findConsent(workspaceRoot, eventCwd, now);
  let consent = found?.consent ?? null;
  // A lit run's question is answered by the next prompt, whatever it says: only `yes` arms it, and any other
  // prompt (`no`, `edit`, a new task) drops it. It belongs to the session that was asked.
  if (consent?.kind === 'loop' && (consent.sessionId === null || consent.sessionId === undefined || consent.sessionId === sessionId)) {
    removeRecord(directory, 'consent.json');
    // A `yes` typed before the question reached the model answers something else.
    if (reply === 'yes' && consent.asked && loopConsentIsLive(consent, now)) return armLoopGoal({ directory, consent, sessionId, now });
    if (reply === 'no' && loopConsentIsLive(consent, now)) return { did: 'declined' };
    consent = null;
  }
  // `go` answers a plan question as `yes` does (work only, no goal); it never answers a lit run's question.
  if (go && consent && consent.kind !== 'loop' && consentIsLive(consent, now)) reply = 'yes';
  if (reply !== null) {
    if (!consentIsLive(consent, now) || consent.kind === 'loop') return { did: 'none' };
    if (reply === 'edit') return { did: 'edit' };
    // `yes goal` answers only a question that offered a goal; elsewhere it is not one of the words asked for.
    if (reply === 'yes goal' && typeof consent.condition !== 'string') return { did: 'none' };
    if (reply === 'no') {
      removeRecord(found.directory, 'consent.json');
      return { did: 'declined' };
    }
    const { id, check } = consent;
    // A question asked in a nested folder names its plan from there; the run starts in the project.
    const plan = found.base === resolve(workspaceRoot) ? consent.plan : relative(resolve(workspaceRoot), resolve(found.base, consent.plan)).split(sep).join('/');
    directory = directory ?? ensureGoalDirectory(workspaceRoot);
    if (directory === null) return { did: 'none' };
    // `yes` starts the work only; the goal the question offered is armed by `yes goal` alone.
    const condition = reply === 'yes goal' ? consent.condition : null;
    const reason = typeof consent.condition === 'string' ? GOAL_STATUS.declinedGoal : consent.reason ?? null;
    const refusal = startRefusal({ workspaceRoot, sessionId, plan, now });
    // The question stays, marked as refused, so the `lit cancel` that ends the other run does not drop it.
    if (refusal) writeRecord(found.directory, 'consent.json', { ...consent, refused: true });
    if (refusal) return { did: 'refused', id, status: answer(directory, id, 'refused', GOAL_STATUS.refused(refusal), now) };
    removeRecord(found.directory, 'consent.json');
    // The same row change `/start-work <plan>` makes: this session is now in the work stage.
    if (ledgerFile) updateWorkflowState(ledgerFile, sessionId, { stage: 'work', entry: 'switch', active: null, planPath: plan });
    const at = new Date(now).toISOString();
    const hash = conditionHash(consentKey({ plan, condition }));
    writeRecord(directory, 'owner.json', { version: 2, plan, condition, reason, hash, id, check: check ?? null, sessionId, armedAt: at, answer: reply, start: { at } });
    const line = typeof condition === 'string' ? GOAL_STATUS.started(plan, id, condition) : GOAL_STATUS.startedNoGoal(plan, reason);
    // `plan` and `scopeHash` (the charter lines as asked) let the prompt hook start the start-work run itself.
    return { did: typeof condition === 'string' ? 'started-armed' : 'started', id, plan, scopeHash: typeof consent.scopeHash === 'string' ? consent.scopeHash : null, status: answer(directory, id, 'started', line, now) };
  }
  if (CANCEL_PROMPT.test(String(prompt ?? ''))) {
    const owner = readGoalOwner(workspaceRoot);
    if (!owner || owner.closed || owner.sessionId !== sessionId) return { did: 'none' };
    writeRecord(directory, 'owner.json', { ...owner, closed: { why: 'lit cancel', at: new Date(now).toISOString() } });
    return { did: 'cleared', id: owner.id, status: GOAL_STATUS.cleared(owner.id, 'lit cancel') };
  }
  return { did: go ? 'go-nothing' : 'none' };
}

/** The one line a `go` with nothing waiting shows the user: the newest open plan to type, or how to get one. */
export function goNothingLine(plan) {
  return typeof plan === 'string' && plan
    ? `LitGrok go: no plan is waiting for approval in this session; type \`start-work ${plan}\` to start it.`
    : 'LitGrok go: no plan is waiting for approval in this session; write one with lit-plan, then answer its question with `go` or `yes`.';
}

/** Records the go hint for this session's turn; the first tool call or the turn end carries it to the model once. */
export function recordGoHint({ workspaceRoot, sessionId, plan, now = Date.now() }) {
  const directory = ensureGoalDirectory(workspaceRoot);
  if (directory === null || typeof sessionId !== 'string' || !sessionId) return false;
  writeRecord(directory, GO_HINT, { sessionId, line: goNothingLine(plan), at: new Date(now).toISOString() });
  return true;
}

function dropGoHint(directory, sessionId) {
  const hint = readRecord(join(directory, GO_HINT));
  if (hint && hint.sessionId === sessionId) removeRecord(directory, GO_HINT);
}

/**
 * The go hint for the model, once, or null. Grok Build drops what a prompt hook prints, so the model learns that
 * `go` started nothing from the next tool call's context or the turn end; it shows the line unless `go` answered a
 * question of its own.
 */
export function goHintNotice({ workspaceRoot, sessionId, now = Date.now() }) {
  const directory = goalDirectory(workspaceRoot);
  if (directory === null || typeof sessionId !== 'string' || !sessionId) return null;
  const hint = readRecord(join(directory, GO_HINT));
  if (!hint || hint.sessionId !== sessionId || typeof hint.line !== 'string') return null;
  removeRecord(directory, GO_HINT);
  if (!(now - Date.parse(hint.at) <= RUN_FRESH_MS)) return null;
  return {
    text: 'LitGrok go: no plan approval was waiting when the user typed `go`, so the hook started nothing. If `go` answers a question you asked in your last reply, carry on with that and leave this out. '
      + `Otherwise tell the user exactly this one line and start no start-work yourself: ${hint.line}`,
  };
}

/**
 * The Stop side. With every row of the owned plan ticked, hold the turn once and ask for the check.
 * The next stop after that closes the record: the check was asked for, and the model reported it.
 */
export function goalTurnEnd({ workspaceRoot, sessionId, runOwnsTurnEnd = false, now = Date.now() }) {
  const result = planTurnEnd({ workspaceRoot, sessionId, runOwnsTurnEnd, now });
  if (result.block) return result;
  const notice = loopGoalNotice({ workspaceRoot, sessionId, now }) ?? goHintNotice({ workspaceRoot, sessionId, now });
  return notice ? { block: true, notice: true, reason: notice.text } : result;
}

/**
 * Closes this session's open goal record, for a start-work run that closed itself. With `anySession` (a typed cancel
 * that closed another session's run) it closes the record whoever armed it. Returns the id or null.
 */
export function closeGoalOwner({ workspaceRoot, sessionId, why, anySession = false, now = Date.now() }) {
  const owner = readGoalOwner(workspaceRoot);
  if (!owner || owner.closed || (!anySession && owner.sessionId !== sessionId)) return null;
  writeRecord(goalDirectory(workspaceRoot), 'owner.json', { ...owner, closed: { why, at: new Date(now).toISOString() } });
  return owner.id;
}

// With `runOwnsTurnEnd` (a start-work run of this session is active) only the start hand-off is given here: the run's
// own driver checks the rows and the Done-when check and closes the run, so the advisory check would only repeat it.
function planTurnEnd({ workspaceRoot, sessionId, runOwnsTurnEnd, now }) {
  const owner = readGoalOwner(workspaceRoot);
  if (!owner || owner.closed || owner.sessionId !== sessionId) return { block: false };
  // The start: the turn in which the user said yes ends once with the order to run start-work.
  if (owner.start && !owner.start.handed) {
    writeRecord(goalDirectory(workspaceRoot), 'owner.json', { ...owner, start: { ...owner.start, handed: new Date(now).toISOString() } });
    return {
      block: true,
      start: true,
      reason: `LitGrok start-work [lit:${owner.id}]: the user approved ${owner.plan} with ${owner.answer === 'yes goal' ? 'yes goal' : 'yes'}. Load the start-work skill and run that plan now, `
        + 'row by row, exactly as if they had typed /start-work with it. Do not ask again.',
    };
  }
  // A lit run's goal has no plan rows, so the turn end has nothing to check; its one line comes from loopGoalNotice.
  if (runOwnsTurnEnd || owner.kind === 'loop' || typeof owner.condition !== 'string') return { block: false };
  const root = resolve(workspaceRoot);
  const planPath = resolve(root, owner.plan);
  if (relative(root, planPath).startsWith('..')) return { block: false };
  let rows;
  try {
    rows = planRows(readFileSync(planPath, 'utf8'));
  } catch {
    return { block: false };
  }
  if (!rows.length || rows.some((row) => !row.checked)) return { block: false };
  const directory = goalDirectory(workspaceRoot);
  if (owner.asked) {
    writeRecord(directory, 'owner.json', { ...owner, closed: { why: 'turn-end check reported', at: new Date(now).toISOString() } });
    return { block: false, closed: owner.id };
  }
  writeRecord(directory, 'owner.json', { ...owner, asked: new Date(now).toISOString() });
  return {
    block: true,
    reason: `LitGrok goal [lit:${owner.id}]: every row in ${owner.plan} is ticked. Run \`${owner.check}\` once now. `
      + `Exit 0: reply with the line "${GOAL_STATUS.met(owner.id)}". Any other exit: say what failed and keep working. `
      + 'This check is advisory; if the user pasted the /goal line, Grok Build runs its own review as well.',
  };
}

// What the prompt names as the objective of a run route: the words after a leading `lit` or `litwork` (and a
// `loop`, `new` or `restart` word), or null when the prompt names another route or no work.
// The run's objective: the words after the run word, or, when the prompt ends with it (`fix the footer lit`), the
// words before it. A bare `lit`, or one with only punctuation after it, has none.
function runObjective(prompt) {
  const text = String(prompt ?? '');
  const empty = (value) => !/[\p{L}\p{N}]/u.test(value);
  const match = new RegExp(String.raw`^\s*\/?(?:litwork|lit-loop|lit)${WORD_END}\s*([\s\S]*)$`, 'iu').exec(text);
  let tail = match ? match[1].replace(new RegExp(String.raw`^(?:(?:new|restart)${LEAD_END}\s*)?(?:-?loop${LEAD_END}\s*)?`, 'iu'), '') : '';
  if (empty(tail)) tail = /^([\s\S]*?\S)\s+\/?(?:litwork|lit-loop|lit)[\s.!?。]*$/iu.exec(text)?.[1] ?? '';
  return empty(tail) || LOOP_ROUTE_DENY.test(tail.trimStart()) ? null : tail;
}

// The first activation of a run route: a restart, a named switch away from another stage, or a bare `lit` with no
// stage running (or a finished one). A bare `lit` while a stage runs, and every repeat, continues instead.
function firstRunActivation(entry, before) {
  if (!entry || entry.stage !== 'work' || entry.discipline !== undefined) return false;
  if (entry.entry === 'restart') return true;
  const stage = before?.stage ?? null;
  if (entry.entry === 'switch') return stage !== 'work';
  return stage === null || stage === 'done';
}

/**
 * The prompt side of a lit run's question, called after answerGoalPrompt with the route the recorder read
 * (`entry`) and the workflow row from before this prompt (`before`). On the first activation of a run route with an
 * objective, a test command in the project, and no goal owned or pending, it records a loop consent. It runs no
 * test and prints nothing: the notice delivers the question.
 */
export function offerLoopGoal({ workspaceRoot, sessionId, prompt, entry, before = null, now = Date.now() }) {
  if (typeof sessionId !== 'string' || !sessionId || !firstRunActivation(entry, before)) return { did: 'none' };
  const objective = runObjective(prompt);
  if (objective === null || READ_ONLY_OBJECTIVE.test(objective.trim())) return { did: 'none' };
  const root = resolve(workspaceRoot);
  const check = detectCheck(root);
  if (check === null) return { did: 'none' };
  const owner = readGoalOwner(workspaceRoot);
  // A plan's goal closes at its turn-end check. A loop goal has no check, so it never reports itself met: it stops
  // blocking when this session starts a fresh run (the old one is over or abandoned), or after 24 h.
  const staleLoop = owner?.kind === 'loop' && (owner.sessionId === sessionId || now - Date.parse(owner.armedAt) > LOOP_GOAL_TTL_MS);
  if (owner && !owner.closed && !staleLoop) return { did: 'none' };
  const directory = goalDirectory(workspaceRoot);
  if (directory !== null) {
    const pending = readRecord(join(directory, 'consent.json'));
    if (consentIsLive(pending, now) || loopConsentIsLive(pending, now)) return { did: 'none' };
  }
  const offer = proposeLoopGoal({ cwd: root, check, objective, sessionId, now });
  return offer.consent ? { did: 'asked', id: offer.consent.id, condition: offer.consent.condition, line: offer.line } : { did: 'none' };
}

/**
 * What the model should be told about a lit run's goal, once: the question to show the user (`ask`), then, after
 * their yes, the line to show (`armed`). Called by the PreToolUse hook (a tool call's `additionalContext` is the one
 * channel that reaches the model mid-turn) and by the Stop hook for a turn that made no tool call. Marks it told.
 */
export function loopGoalNotice({ workspaceRoot, sessionId, now = Date.now() }) {
  const directory = goalDirectory(workspaceRoot);
  if (directory === null || typeof sessionId !== 'string' || !sessionId) return null;
  const consent = readRecord(join(directory, 'consent.json'));
  if (consent?.kind === 'loop' && !consent.asked && (consent.sessionId == null || consent.sessionId === sessionId) && loopConsentIsLive(consent, now)) {
    writeRecord(directory, 'consent.json', { ...consent, asked: new Date(now).toISOString() });
    return {
      kind: 'ask',
      id: consent.id,
      text: `LitGrok goal question [lit:${consent.id}]: the user has not seen this yet. Show them this line exactly as written, once, in a short message of its own, then carry on with the work; do not repeat it in the closing reply: ${LOOP_STATUS.asked(consent.condition)} `
        + 'Under the line show this answer guide, in the user\'s language with the answer words kept as the exact English words:\n\n'
        + `${goalGuide('loop', consent.condition)}\n\n`
        + 'Only their exact `yes` on a later prompt arms it, and Grok Build takes /goal only from the user, so never type or send /goal yourself.',
    };
  }
  const owner = readGoalOwner(workspaceRoot);
  if (owner?.kind === 'loop' && !owner.closed && owner.sessionId === sessionId && owner.announce && !owner.announce.handed) {
    writeRecord(directory, 'owner.json', { ...owner, announce: { ...owner.announce, handed: new Date(now).toISOString() } });
    return {
      kind: 'armed',
      id: owner.id,
      text: `LitGrok goal [lit:${owner.id}]: the user answered yes to the lit-loop goal question. Show them this line exactly as written, in a short message of its own, then carry on; no plan is started by this: ${LOOP_STATUS.armed(owner.id, owner.condition)}`,
    };
  }
  return null;
}

/** SessionStart: a record armed by another session that never closed (a crash, a closed window) closes. */
export function sweepGoal({ workspaceRoot, sessionId, now = Date.now() }) {
  const owner = readGoalOwner(workspaceRoot);
  if (!owner || owner.closed || owner.sessionId === sessionId) return { did: 'none' };
  writeRecord(goalDirectory(workspaceRoot), 'owner.json', { ...owner, closed: { why: 'its session ended', at: new Date(now).toISOString() } });
  return { did: 'swept', id: owner.id };
}
