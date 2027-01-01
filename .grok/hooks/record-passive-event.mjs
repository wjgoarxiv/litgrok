import { createHash } from 'node:crypto';
import {
  closeSync,
  constants,
  existsSync,
  fstatSync,
  fsyncSync,
  linkSync,
  lstatSync,
  mkdirSync,
  openSync,
  readdirSync,
  readFileSync,
  readSync,
  realpathSync,
  unlinkSync,
  writeFileSync,
  writeSync,
} from 'node:fs';
import { basename, dirname, isAbsolute, join } from 'node:path';
import { writeHudRecords } from './litgrok-hud-state.mjs';
import { isStatusAsk } from './now-question.mjs';
import { writeLiveness } from './session-liveness.mjs';
import { entryFromPrompt, openHelpers, planPathFromPrompt, readWorkflowState, testVerdict, updateWorkflowState, workflowStatePath } from './workflow-stage.mjs';

const MAX_EVENT_BYTES = 1024 * 1024;
// A ledger past this size moves aside as a numbered segment and a fresh one starts.
const MAX_LEDGER_BYTES = 8 * 1024 * 1024;
// Identity is checked on the first record only, so appending never rereads the whole ledger.
const FIRST_RECORD_PROBE_BYTES = 64 * 1024;
const KEPT_SEGMENTS = 2;
const ROTATION_LOCK_STALE_MS = 30 * 1000;
const TOOL_EVENTS = new Set(['PostToolUse', 'PostToolUseFailure']);
const RECORD_SCHEMA = 'litgrok.hook-event/v1';
const LIVENESS_BY_EVENT = Object.freeze({ PostToolUse: 'alive', PostToolUseFailure: 'alive', Stop: 'idle', StopCancelled: 'idle', SessionEnd: 'ended' });
// A finished call by one of these tools cannot have changed a plan file, so it skips the plan reread.
const READ_ONLY_TOOLS = /^(?:read_file|grep|list_dir|glob|todo_write|web_search|web_fetch|read|ls)$/iu;
// The skill also runs from bare words, the rule and the catalog, where no prompt names it. Its
// collector starting is the run, so that call switches the card to the rewind look. The command
// text is only inspected, never stored: the ledger keeps the tool name alone.
const ADHD_COLLECTOR_SCRIPT = /lit-adhd\/scripts\/rewind\.mjs/u;
const ADHD_COLLECTOR_RUN = /(?:^|[\s"'])(?:--brief|--json)(?:$|[\s"'=])/u;

function maskCode(text) {
  return text.replace(/[^\r\n]/gu, '\u0000');
}

function maskInlineCode(text) {
  const runs = [...text.matchAll(/`+/gu)].map((match) => ({ index: match.index, text: match[0] }));
  const nextRunByLength = new Array(runs.length).fill(-1);
  const nextByLength = new Map();
  for (let index = runs.length - 1; index >= 0; index -= 1) {
    const run = runs[index];
    nextRunByLength[index] = nextByLength.get(run.text.length) ?? -1;
    nextByLength.set(run.text.length, index);
  }

  let output = '';
  let cursor = 0;
  for (let index = 0; index < runs.length; index += 1) {
    const run = runs[index];
    if (run.index < cursor) continue;
    const closeIndex = nextRunByLength[index];
    const openEnd = run.index + run.text.length;
    if (closeIndex < 0) {
      output += text.slice(cursor, openEnd);
      cursor = openEnd;
      continue;
    }
    const close = runs[closeIndex];
    const closeEnd = close.index + close.text.length;
    output += text.slice(cursor, run.index) + maskCode(text.slice(run.index, closeEnd));
    cursor = closeEnd;
    index = closeIndex;
  }
  return output + text.slice(cursor);
}

// A message relayed from another session is quoted data, never this user's route; an unclosed
// block runs to the end of the prompt.
const CROSS_SESSION_BLOCK = /<cross-session-message\b[^>]*>[\s\S]*?(?:<\/cross-session-message>|$)/gu;
// Another agent's message relayed into this session is someone else's text too. Only a closed block whose
// opening tag carries attributes is set aside, so a bare or unclosed tag typed in prose stays visible.
const TEAMMATE_BLOCK = /<teammate-message\s[^>]*>[\s\S]*?<\/teammate-message>/gu;
// A route word counts at the start of a line, with or without its slash, or as a slash command after a space.
const ROUTE_START = String.raw`(?:^[\t ]*\/?|\s\/)`;
const LIT_PLAN_ROUTE = new RegExp(`${ROUTE_START}lit-plan(?=$|[^\\w-])`, 'imu');
// The card's discipline follows the same anchor: "why did lit-plan fire?" names none. `lit` and `litwork` also start a
// run as the prompt's last word, as the workflow row reads them.
const HUD_DISCIPLINE_PATTERN = new RegExp(`${ROUTE_START}(lit-scientific-visualization|lit-handoff|lit-brainstorm|lit-adhd|lit-now|lit-rewind|autoconference|autoresearch|lit-plan|litwork|review-work|lit)(?=$|[^\\w-])`, 'imu');
const HUD_TRAILING_RUN = /(?:^|\s)\/?(litwork|lit)[\s.!?。]*$/iu;
// The folders of .grok/skills; a test keeps the two the same.
export const SHIPPED_SKILLS = Object.freeze([
  'autoconference', 'autoresearch', 'browser-drive', 'comment-checker', 'debugging', 'deep-interview', 'frontend-ui-ux',
  'lit-adhd', 'lit-brainstorm', 'lit-burnoff', 'lit-burnoff-file', 'lit-code', 'lit-commit', 'lit-comprehend', 'lit-crucible',
  'lit-diagram-drawer', 'lit-docx', 'lit-handoff', 'lit-hijack', 'lit-humanizer', 'lit-init', 'lit-plan', 'lit-pptx',
  'lit-schematic', 'lit-scientific-visualization', 'lit-team', 'lit-typographic-motion', 'lit-xlsx', 'litgoal', 'litgrok',
  'litresearch', 'litwork', 'lsp', 'lsp-setup', 'readme-studio', 'refactor', 'review-work', 'rules', 'start-work',
  'structural-search', 'ultra-brainstorm', 'visual-qa', 'wikify',
]);
// A skill called by its slash name at the start of the prompt. Further in, a slash name is mostly a mention, so it
// counts there only when the prompt also ends in `lit`.
const SKILL_NAME = String.raw`\/(?:litgrok:)?(${SHIPPED_SKILLS.join('|')})(?=$|[^\w:/-])`;
const HUD_NAMED_CALL = new RegExp(String.raw`^\s*${SKILL_NAME}`, 'iu');
const HUD_NAMED_INSIDE = new RegExp(String.raw`\s${SKILL_NAME}`, 'iu');
// Grok Build knows these skills by their bare names and sends `/litgrok:<skill>` to the model as typed, without the skill.
const LONG_NAME = String.raw`\/litgrok:(${SHIPPED_SKILLS.join('|')})(?=$|[^\w:/-])`;
const LONG_NAME_CALL = new RegExp(String.raw`^\s*${LONG_NAME}`, 'iu');
const LONG_NAME_INSIDE = new RegExp(String.raw`\s${LONG_NAME}`, 'iu');

export function visiblePromptText(prompt) {
  let fence = null;
  const lines = prompt.replace(CROSS_SESSION_BLOCK, ' ').replace(TEAMMATE_BLOCK, ' ').match(/[^\n]*\n|[^\n]+$/gu) ?? [];
  const withoutFences = lines.map((line) => {
    if (fence !== null) {
      const close = line.match(/^[\t ]{0,3}(`+|~+)[\t ]*(?:\r?\n)?$/u)?.[1];
      if (close && close[0] === fence.marker && close.length >= fence.length) fence = null;
      return maskCode(line);
    }
    const open = line.match(/^[\t ]{0,3}(`{3,}|~{3,})/u)?.[1];
    if (open !== undefined) {
      fence = { marker: open[0], length: open.length };
      return maskCode(line);
    }
    return line;
  }).join('');
  return maskInlineCode(withoutFences);
}

function hudDisciplineFromPrompt(prompt) {
  if (typeof prompt !== 'string') return null;
  const visible = visiblePromptText(prompt);
  const trailing = HUD_TRAILING_RUN.exec(visible);
  const match = HUD_NAMED_CALL.exec(visible) ?? HUD_DISCIPLINE_PATTERN.exec(visible) ?? (trailing && HUD_NAMED_INSIDE.exec(visible)) ?? trailing;
  if (!match) return null;
  const token = match[1].toLowerCase();
  if (token === 'lit') return 'litwork';
  if (token === 'lit-rewind' || token === 'lit-now') return 'lit-adhd';
  return token;
}

/** A prompt that opens with `/litgrok:<skill>` is read as `/<skill>` by every hook; `calledSkill` names the skill the host did not load. */
function readLongName(event) {
  if (typeof event.prompt !== 'string') return;
  const visible = visiblePromptText(event.prompt);
  const inside = HUD_TRAILING_RUN.test(visible) ? LONG_NAME_INSIDE.exec(visible) : null;
  event.calledSkill = (LONG_NAME_CALL.exec(visible) ?? inside)?.[1].toLowerCase() ?? null;
  event.prompt = event.prompt.replace(LONG_NAME_CALL, '/$1');
}

class RecorderError extends Error {
  constructor(code) {
    super(code);
    this.code = code;
  }
}

function requireString(value, code) {
  if (typeof value !== 'string' || value.length === 0 || value.includes('\0')) throw new RecorderError(code);
  return value;
}

function normalizedEventName(value) {
  return requireString(value, 'EVENT_NAME_MISSING').replace(/[^A-Za-z0-9]/g, '').toLowerCase();
}

async function readEvent() {
  // Decode once: a multi-byte character can straddle two pipe chunks.
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > MAX_EVENT_BYTES) throw new RecorderError('EVENT_TOO_LARGE');
    chunks.push(chunk);
  }
  try {
    const event = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    if (!event || typeof event !== 'object' || Array.isArray(event)) throw new Error();
    return event;
  } catch {
    throw new RecorderError('EVENT_INVALID_JSON');
  }
}

function verifiedEnvironment(event, expectedEvent) {
  const environmentHookEvent = process.env.GROK_HOOK_EVENT;
  const stdinHookEvent = event.hookEventName;
  const hookEvent = requireString(environmentHookEvent || stdinHookEvent, 'EVENT_NAME_MISSING');
  const hookName = requireString(process.env.GROK_HOOK_NAME, 'ENV_HOOK_NAME_MISSING');
  let sessionId;
  if (expectedEvent === 'UserPromptSubmit') {
    const environmentSessionId = process.env.GROK_SESSION_ID === undefined
      ? null
      : requireString(process.env.GROK_SESSION_ID, 'ENV_SESSION_ID_MISSING');
    const stdinSessionId = event.sessionId === undefined || event.sessionId === null
      ? null
      : requireString(event.sessionId, 'SESSION_ID_MISSING');
    if (environmentSessionId !== null && stdinSessionId !== null && environmentSessionId !== stdinSessionId) {
      throw new RecorderError('SESSION_ID_MISMATCH');
    }
    sessionId = environmentSessionId ?? stdinSessionId;
  } else {
    sessionId = requireString(process.env.GROK_SESSION_ID, 'ENV_SESSION_ID_MISSING');
    if (event.sessionId !== sessionId) throw new RecorderError('SESSION_ID_MISMATCH');
  }
  const workspaceRoot = requireString(process.env.GROK_WORKSPACE_ROOT, 'ENV_WORKSPACE_ROOT_MISSING');

  if (normalizedEventName(hookEvent) !== normalizedEventName(expectedEvent)) throw new RecorderError('EVENT_NAME_MISMATCH');
  if (environmentHookEvent && stdinHookEvent && normalizedEventName(environmentHookEvent) !== normalizedEventName(stdinHookEvent)) {
    throw new RecorderError('EVENT_NAME_MISMATCH');
  }
  if (event.workspaceRoot !== workspaceRoot) throw new RecorderError('WORKSPACE_ROOT_MISMATCH');
  if (!isAbsolute(workspaceRoot)) throw new RecorderError('WORKSPACE_ROOT_NOT_ABSOLUTE');

  const eventCwd = requireString(event.cwd, 'EVENT_CWD_MISSING');
  if (!isAbsolute(eventCwd)) throw new RecorderError('EVENT_CWD_NOT_ABSOLUTE');

  let realWorkspaceRoot;
  try {
    realWorkspaceRoot = realpathSync(workspaceRoot);
  } catch {
    throw new RecorderError('WORKSPACE_ROOT_UNAVAILABLE');
  }

  return { eventCwd, hookName, realWorkspaceRoot, sessionId, workspaceRoot };
}

function ensureDirectory(path) {
  if (!existsSync(path)) {
    try {
      mkdirSync(path, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
  }
  const status = lstatSync(path);
  if (!status.isDirectory() || status.isSymbolicLink()) throw new RecorderError('LEDGER_DIRECTORY_UNSAFE');
}

// .grok/litgrok/ holds only runtime state (session ids, cwd, tool names, the auto-handoff choice), never
// the payload a project commits, so it ignores itself in Git. An existing file is the user's and is kept.
export function ignoreStateDirectory(productDirectory) {
  try {
    writeFileSync(join(productDirectory, '.gitignore'), '*\n', { flag: 'wx', mode: 0o644 });
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error;
  }
}

function ledgerPath(realWorkspaceRoot, sessionId) {
  const grokDirectory = join(realWorkspaceRoot, '.grok');
  const productDirectory = join(grokDirectory, 'litgrok');
  const ledgerDirectory = join(productDirectory, 'session-ledger');
  for (const path of [grokDirectory, productDirectory, ledgerDirectory]) ensureDirectory(path);
  ignoreStateDirectory(productDirectory);
  const sessionKey = createHash('sha256').update(sessionId).digest('hex').slice(0, 32);
  return join(ledgerDirectory, `${sessionKey}.jsonl`);
}

export function claimSessionIgnition(event) {
  const environment = verifiedEnvironment(event, 'SessionStart');
  if (environment.sessionId.length > 512) throw new RecorderError('SESSION_ID_INVALID');
  const path = ledgerPath(environment.realWorkspaceRoot, environment.sessionId).replace(/\.jsonl$/u, '.ignited');
  const noFollow = constants.O_NOFOLLOW ?? 0;
  try {
    // An empty exclusive marker claims this session atomically, including replays.
    closeSync(openSync(path, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600));
    return true;
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error;
    const status = lstatSync(path);
    if (!status.isFile() || status.isSymbolicLink() || status.size !== 0) throw new RecorderError('IGNITION_MARKER_UNSAFE');
    return false;
  }
}

function readAt(descriptor, length, position) {
  const buffer = Buffer.alloc(length);
  const read = readSync(descriptor, buffer, 0, length, position);
  return buffer.subarray(0, read);
}

function segmentPattern(path) {
  return new RegExp(`^${basename(path, '.jsonl')}\\.(\\d+)\\.jsonl$`, 'u');
}

function segmentNumbers(path) {
  const pattern = segmentPattern(path);
  return readdirSync(dirname(path)).flatMap((name) => {
    const match = pattern.exec(name);
    return match ? [Number(match[1])] : [];
  });
}

// Only one hook rotates at a time. The lock is an exclusive empty file; one left by a crashed hook is
// taken over once it is older than ROTATION_LOCK_STALE_MS.
function takeRotationLock(path) {
  const lock = `${path}.rotate.lock`;
  const noFollow = constants.O_NOFOLLOW ?? 0;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      closeSync(openSync(lock, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600));
      return lock;
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
      const status = lstatSync(lock, { throwIfNoEntry: false });
      if (!status || Date.now() - status.mtimeMs <= ROTATION_LOCK_STALE_MS) return null;
      try {
        unlinkSync(lock);
      } catch (removeError) {
        if (removeError?.code !== 'ENOENT') throw removeError;
      }
    }
  }
  return null;
}

// Moves the measured ledger aside as the next numbered segment and keeps only the newest
// KEPT_SEGMENTS segments. Returns false when another hook holds the rotation lock; true when the
// ledger was rotated here or had already been rotated, so the caller reopens the live name.
function rotateLedger(path, measured) {
  const lock = takeRotationLock(path);
  if (lock === null) return false;
  try {
    const live = lstatSync(path, { throwIfNoEntry: false });
    // `lstat` of an older Node on Windows gives device 0, `fstat` the real one: the file number alone decides there.
    const moved = live && live.dev !== measured.dev && !(process.platform === 'win32' && live.dev === 0);
    if (!live || live.ino !== measured.ino || moved) return true;
    let number = Math.max(0, ...segmentNumbers(path)) + 1;
    for (;;) {
      try {
        linkSync(path, join(dirname(path), `${basename(path, '.jsonl')}.${number}.jsonl`));
        break;
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error;
        number += 1;
      }
    }
    unlinkSync(path);
    for (const old of segmentNumbers(path).sort((left, right) => right - left).slice(KEPT_SEGMENTS)) {
      try {
        unlinkSync(join(dirname(path), `${basename(path, '.jsonl')}.${old}.jsonl`));
      } catch (error) {
        if (error?.code !== 'ENOENT') throw error;
      }
    }
    return true;
  } finally {
    try {
      unlinkSync(lock);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
}

// Checks identity on the first record before anything else, so an oversized foreign file is refused,
// never rotated. Returns { prefix } with a newline when the last record was torn (it stays one skipped
// line instead of swallowing the new record), plus rotate: 'full' past the size cap or 'torn' when the
// only record never got its newline.
function checkOpenLedger(descriptor, sessionId) {
  const status = fstatSync(descriptor);
  if (!status.isFile()) throw new RecorderError('LEDGER_FILE_UNSAFE');
  if (status.size === 0) return { prefix: '' };
  const oversized = status.size > MAX_LEDGER_BYTES;
  const refusal = oversized ? 'LEDGER_FILE_UNSAFE' : 'LEDGER_IDENTITY_MISMATCH';
  const head = readAt(descriptor, Math.min(status.size, FIRST_RECORD_PROBE_BYTES), 0);
  const end = head.indexOf(0x0a);
  if (end < 0) {
    if (status.size <= FIRST_RECORD_PROBE_BYTES) return { rotate: 'torn', prefix: '\n' };
    throw new RecorderError(refusal);
  }
  try {
    const record = JSON.parse(head.subarray(0, end).toString('utf8'));
    if (record.schema !== RECORD_SCHEMA || record.sessionId !== sessionId) throw new Error();
  } catch {
    throw new RecorderError(refusal);
  }
  const prefix = readAt(descriptor, 1, status.size - 1)[0] === 0x0a ? '' : '\n';
  return oversized ? { rotate: 'full', prefix } : { prefix };
}

// Records of one session, oldest first: the newest rotated segment and then the live ledger. Lines
// that do not parse (a torn write) or belong to another session are skipped.
export function readLedgerRecords(ledgerFile, sessionId) {
  const files = [];
  const numbers = existsSync(dirname(ledgerFile)) ? segmentNumbers(ledgerFile) : [];
  if (numbers.length > 0) files.push(join(dirname(ledgerFile), `${basename(ledgerFile, '.jsonl')}.${Math.max(...numbers)}.jsonl`));
  files.push(ledgerFile);
  const records = [];
  for (const file of files) {
    const status = lstatSync(file, { throwIfNoEntry: false });
    if (!status?.isFile()) continue;
    for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
      if (!line) continue;
      try {
        const record = JSON.parse(line);
        if (record?.sessionId === sessionId) records.push(record);
      } catch {
        // A torn line is skipped.
      }
    }
  }
  return records;
}

const UUID = String.raw`[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}`;
const HELPER_ID = new RegExp(`^${UUID}$`, 'iu');
// A helper's transcript is filed under the one of its chat.
const HELPER_TRANSCRIPT = new RegExp(String.raw`[\\/]agent-transcripts[\\/](${UUID})[\\/]subagents[\\/](${UUID})[\\/]\2\.jsonl$`, 'iu');
const MAX_HELPERS_NAMED = 100;
const isHelperId = (id) => typeof id === 'string' && HELPER_ID.test(id);

// Grok sends the end of a helper under the helper's own session and names the chat only in the transcript's path. The path
// is read as text and never opened; the end is recorded in the chat's ledger only when this project has one.
function withChatOfHelper(event, environment) {
  const [, chat, helper] = HELPER_TRANSCRIPT.exec(typeof event.transcriptPath === 'string' ? event.transcriptPath : '') ?? [];
  if (!chat || helper !== event.subagentId || helper !== environment.sessionId) return environment;
  return existsSync(ledgerPath(environment.realWorkspaceRoot, chat)) ? { ...environment, sessionId: chat } : environment;
}

// A helper that the user stops together with the turn sends no SubagentStop: only its own session ends. That end is then
// filed with its chat as the end of the helper, unless the chat has heard of it already.
async function endHelperOfChat(event, verified, record, observed) {
  const helper = verified.sessionId;
  const environment = withChatOfHelper({ ...event, subagentId: helper }, verified);
  if (environment === verified) return;
  const ledgerFile = ledgerPath(environment.realWorkspaceRoot, environment.sessionId);
  if (!openHelpers(readLedgerRecords(ledgerFile, environment.sessionId)).some(({ id }) => id === helper)) return;
  appendRecord(ledgerFile, { ...record, event: 'SubagentStop', sessionId: environment.sessionId, helper });
  await noteTern('SubagentStop', { ...observed, environment, ledgerFile });
}

// The ids of the helpers that go on behind the end of a turn, or undefined when Grok did not tell them in a known form.
function helpersBehind({ backgroundTasks }) {
  if (!Array.isArray(backgroundTasks)) return undefined;
  const ids = backgroundTasks.filter((task) => task?.type === 'subagent').map((task) => task.id);
  return ids.length <= MAX_HELPERS_NAMED && ids.every(isHelperId) ? ids : undefined;
}

function toolRecord(event, expectedEvent) {
  // A call that is starting keeps only its tool name, for the status line's live step.
  if (expectedEvent === 'PreToolUse') return { name: requireString(event.toolName, 'TOOL_NAME_MISSING') };
  if (!TOOL_EVENTS.has(expectedEvent)) return undefined;
  const name = requireString(event.toolName, 'TOOL_NAME_MISSING');
  if (!Object.hasOwn(event, 'toolInput')) throw new RecorderError('TOOL_INPUT_MISSING');
  return {
    name,
    inputSha256: createHash('sha256').update(JSON.stringify(event.toolInput)).digest('hex'),
  };
}

function openLedger(path) {
  const noFollow = constants.O_NOFOLLOW ?? 0;
  try {
    return openSync(path, constants.O_RDWR | constants.O_APPEND | constants.O_CREAT | noFollow, 0o600);
  } catch (error) {
    if (error?.code === 'ELOOP' || error?.code === 'EISDIR') throw new RecorderError('LEDGER_FILE_UNSAFE');
    throw error;
  }
}

function appendRecord(path, record) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const descriptor = openLedger(path);
    try {
      const check = checkOpenLedger(descriptor, record.sessionId);
      if (check.rotate && rotateLedger(path, fstatSync(descriptor))) continue;
      // Another hook is moving a torn ledger aside; reopen. A full one can take this record meanwhile.
      if (check.rotate === 'torn') continue;
      writeSync(descriptor, `${check.prefix}${JSON.stringify(record)}\n`);
      fsyncSync(descriptor);
      return;
    } finally {
      closeSync(descriptor);
    }
  }
  throw new RecorderError('LEDGER_FILE_UNSAFE');
}

// The workflow snapshot is display state for the status line: a failure leaves the ledger record in
// place, says so on stderr and lets the hook succeed. The plan reader loads only here, because the
// status line imports this module and must not depend on the lit-plan skill's files.
// A start-work prompt that names its plan records that path, and progress is read from it from then on;
// a switch to planning drops it, so the next plan is found again as the newest one.
async function noteWorkflow(ledgerFile, environment, expectedEvent, record, entry, active, namedPlan = null) {
  if (!['UserPromptSubmit', 'PostToolUse', 'PostToolUseFailure'].includes(expectedEvent)) return;
  try {
    const planPath = record.stage === 'work' && namedPlan ? namedPlan : record.stage === 'plan' ? null : undefined;
    const recorded = planPath === undefined ? readWorkflowState(workflowStatePath(ledgerFile), environment.sessionId)?.planPath : planPath ?? undefined;
    const readsPlan = expectedEvent !== 'PostToolUseFailure' && !READ_ONLY_TOOLS.test(record.tool?.name ?? '');
    const plan = readsPlan ? (await import('./plan-progress.mjs')).planProgress(environment.realWorkspaceRoot, recorded) : undefined;
    updateWorkflowState(ledgerFile, environment.sessionId, {
      stage: record.stage,
      entry,
      active,
      plan,
      planPath,
      test: record.test,
    });
  } catch (error) {
    process.stderr.write(`LitGrok workflow state: ${error?.message ?? 'WORKFLOW_STATE_FAILED'}\n`);
  }
}

// The discipline shown by the status line is display state too: without it the prompt is still recorded and answered.
function noteHud(record) {
  try {
    writeHudRecords(record);
  } catch (error) {
    process.stderr.write(`LitGrok status line record: ${error?.code ?? error?.message ?? 'HUD_FAILED'}\n`);
  }
}

export function appendSessionRecord(ledgerFile, baseRecord, fields) {
  appendRecord(ledgerFile, { ...baseRecord, ...fields, recordedAt: new Date().toISOString() });
}

// The last event read from stdin, kept so the start-work guard in the same hook still sees it when recording fails.
let lastEvent = null;
export const lastReadEvent = () => lastEvent;

/** The Tern sidebar list's file of this pane (tern-pane.mjs), only inside a Tern pane; a failure changes nothing here. */
export async function noteTern(event, observed, fields = {}) {
  if (!process.env.TERN_PANE) return;
  try {
    const { noteTernPane } = await import('./tern-pane.mjs');
    const { environment, ledgerFile } = observed;
    noteTernPane({
      event, payload: observed.event, sessionId: environment.sessionId, cwd: environment.eventCwd, ledgerFile, discipline: observed.discipline,
      records: () => readLedgerRecords(ledgerFile, environment.sessionId), ...fields,
    });
  } catch {
    // The list then shows what it knew before.
  }
}

export async function recordPassiveEvent(expectedEvent) {
  try {
    const event = await readEvent();
    lastEvent = event;
    if (expectedEvent === 'UserPromptSubmit') readLongName(event);
    const verified = verifiedEnvironment(event, expectedEvent);
    const environment = expectedEvent === 'SubagentStop' ? withChatOfHelper(event, verified) : verified;
    if (environment.sessionId !== null && environment.sessionId.length > 512) throw new RecorderError('SESSION_ID_INVALID');
    const record = {
      schema: RECORD_SCHEMA,
      event: expectedEvent,
      sessionId: environment.sessionId,
      cwd: environment.eventCwd,
      workspaceRoot: environment.workspaceRoot,
      hookName: environment.hookName,
      recordedAt: new Date().toISOString(),
    };
    const tool = toolRecord(event, expectedEvent);
    if (tool) record.tool = tool;
    if (typeof event.promptId === 'string') record.promptId = event.promptId;
    const visiblePrompt = expectedEvent === 'UserPromptSubmit' && typeof event.prompt === 'string' ? visiblePromptText(event.prompt) : null;
    const entry = visiblePrompt === null ? null : entryFromPrompt(visiblePrompt);
    const ledgerFile = environment.sessionId === null ? null : ledgerPath(environment.realWorkspaceRoot, environment.sessionId);
    // The row as it stood before this prompt moved it: the lit run goal question is asked on a first activation only.
    const before = entry !== null && ledgerFile !== null ? readWorkflowState(workflowStatePath(ledgerFile), environment.sessionId) : null;
    // A bare `lit` continues the discipline the last explicit switch selected, and with it that discipline's gate.
    const continued = entry?.entry === 'continue' && ledgerFile !== null
      ? readWorkflowState(workflowStatePath(ledgerFile), environment.sessionId)?.active ?? null
      : null;
    // `lit crucible` and a status word select nothing: a running lit-plan discipline stays selected beneath them.
    const selected = entry === null || entry.entry === 'continue' || entry.discipline === 'lit-crucible' || entry.view === 'now' ? undefined
      : entry.discipline === 'lit-brainstorm' ? 'lit-brainstorm' : entry.stage === 'plan' ? 'lit-plan' : null;
    // A crucible prompt is marked as such on its record, whatever a later line says: no lit-plan gate reads it.
    const discipline = entry?.discipline === 'lit-crucible' ? 'lit-crucible'
      : visiblePrompt !== null && (LIT_PLAN_ROUTE.test(visiblePrompt) || entry?.discipline === 'lit-plan' || continued === 'lit-plan') ? 'lit-plan' : null;
    let hudDiscipline = null;
    if (expectedEvent === 'UserPromptSubmit') {
      hudDiscipline = continued ?? (entry?.discipline !== undefined ? entry.discipline : hudDisciplineFromPrompt(event.prompt));
    }
    if (expectedEvent === 'PreToolUse') {
      const command = event?.toolInput?.command ?? event?.toolInput?.cmd;
      if (typeof command === 'string' && ADHD_COLLECTOR_SCRIPT.test(command) && ADHD_COLLECTOR_RUN.test(command)) {
        noteHud({
          env: process.env,
          sessionId: environment.sessionId,
          cwd: environment.eventCwd,
          workspaceRoot: environment.realWorkspaceRoot,
          discipline: 'lit-adhd',
        });
      }
    }
    if (discipline !== null) record.discipline = discipline;
    // Only the mark is kept: the plan gate asks no plan file of a turn that answers where things stand.
    if (expectedEvent === 'UserPromptSubmit' && isStatusAsk(event.prompt)) record.statusAsk = true;
    if (entry?.stage && continued !== 'lit-brainstorm') record.stage = entry.stage;
    // Only the verdict and one count of a test run are kept, never the command or its output.
    const test = TOOL_EVENTS.has(expectedEvent) ? testVerdict(event, expectedEvent === 'PostToolUseFailure') : null;
    if (test !== null) record.test = test;
    if ((expectedEvent === 'SubagentStart' || expectedEvent === 'SubagentStop') && isHelperId(event.subagentId)) record.helper = event.subagentId;
    if (expectedEvent === 'Stop') record.signal = 'turn-ended';
    if (expectedEvent === 'Stop' && event.subagentType === undefined) record.helpers = helpersBehind(event);
    // A Stop that names a subagent type ends that subagent, not the main turn; only the mark is kept, never the type.
    if ((expectedEvent === 'Stop' || expectedEvent === 'StopCancelled') && event.subagentType !== undefined) record.subagent = true;
    // A helper's compaction is kept apart the same way, so the automatic-handoff resume counts only the main one.
    if ((expectedEvent === 'PreCompact' || expectedEvent === 'PostCompact') && (event.subagentType !== undefined || event.agentId !== undefined)) record.subagent = true;
    if (ledgerFile !== null) {
      appendRecord(ledgerFile, record);
      await noteWorkflow(ledgerFile, environment, expectedEvent, record, entry?.entry, selected, planPathFromPrompt(visiblePrompt));
      // Liveness is best effort: a refused or failed write never changes this hook's output.
      if (Object.hasOwn(LIVENESS_BY_EVENT, expectedEvent)) {
        try {
          writeLiveness({ ledgerFile, sessionId: environment.sessionId, cwd: environment.eventCwd, state: LIVENESS_BY_EVENT[expectedEvent] });
        } catch {
          // The ledger record above is the durable trace.
        }
      }
    }
    if (expectedEvent === 'UserPromptSubmit') {
      noteHud({
        env: process.env,
        sessionId: environment.sessionId,
        cwd: environment.eventCwd,
        workspaceRoot: environment.realWorkspaceRoot,
        discipline: hudDiscipline,
      });
    }
    const observed = { environment, event, ledgerFile, record, entry, before, discipline: hudDiscipline };
    // These know only at their end whether the chat works on or waits.
    if (!['UserPromptSubmit', 'Stop', 'StopCancelled'].includes(expectedEvent)) await noteTern(expectedEvent, observed);
    if (expectedEvent === 'SessionEnd') await endHelperOfChat(event, verified, record, observed);
    return observed;
  } catch (error) {
    const code = error instanceof RecorderError ? error.code : 'RECORDER_FAILED';
    process.stderr.write(`LitGrok passive hook recorder: ${code}\n`);
    process.exitCode = 1;
    return null;
  }
}
