// What the Tern sidebar list knows of one Grok chat: a small file per pane, `~/.grok/litgrok-tern/<pane>.json`.
// Written only while the user's answer to the list is a yes (`~/.grok/litgrok-tern-list.json`, kept by bin/tern-list.mjs),
// and only in a Tern pane. The hooks load this module only where TERN_PANE is set, and drop its errors.
//
// The newest chat of a pane owns the file: only a chat's start or a typed prompt takes it over from another session.

import { randomUUID } from 'node:crypto';
import { closeSync, lstatSync, openSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';

import { makeRedactor } from '../skills/lit-adhd/scripts/lib/redact.mjs';
import { readContextRecord } from './litgrok-hud-state.mjs';
import { readTernRecord, sweepTernFolder, ternFolder } from './tern-files.mjs';
import { openHelpers, readWorkflowState, workflowStatePath } from './workflow-stage.mjs';

const VERSION = 1;
const MAX_BYTES = 4096;
const MAX_QUESTION = 80;
const MAX_HELPERS = 20;
const REPEAT_SECONDS = 30;
const HELPER_SECONDS = 2 * 60 * 60;
const LOCK_WAIT_MS = 500;
const LOCK_STALE_MS = 2000;
const PANE = /^\d{1,15}$/u;
// Inside one of these TERN_PANE is inherited: it names the pane the program was started from, not the chat's own.
const BETWEEN = /^(?:TMUX|STY|ZELLIJ|HERDR_ENV|HERDR_PANE_ID)$/u;
const TAKES_OVER = new Set(['SessionStart', 'UserPromptSubmit']);
// They tell the chat of its helper; every other event that names a helper's type happened inside the helper.
const OF_HELPERS = new Set(['SubagentStart', 'SubagentStop']);
const STATES = Object.freeze({ UserPromptSubmit: 'working', PreToolUse: 'working', PostToolUse: 'working', PostToolUseFailure: 'working', Stop: 'done', StopCancelled: 'idle', StopFailure: 'failed' });

function readOwn(path) {
  const status = lstatSync(path, { throwIfNoEntry: false });
  if (!status) return null;
  if (!status.isFile()) throw new Error('TERN_FILE_UNSAFE');
  if (status.size > MAX_BYTES) return null;
  try {
    const record = JSON.parse(readFileSync(path, 'utf8'));
    return record?.v === VERSION && typeof record.session === 'string' ? record : null;
  } catch {
    return null;
  }
}

function writeWhole(folder, path, record) {
  const content = `${JSON.stringify(record)}\n`;
  if (Buffer.byteLength(content) > MAX_BYTES) throw new Error('TERN_FILE_TOO_LARGE');
  const temporary = join(folder, `.${record.pane}.${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, content, { flag: 'wx', mode: 0o600 });
    renameSync(temporary, path);
  } catch (error) {
    try { unlinkSync(temporary); } catch { /* it was renamed or never made */ }
    throw error;
  }
}

// Two hooks of one chat can run at the same moment: after Ctrl+C the turn and its helpers end within a few milliseconds.
// Each reads the file and writes it anew, so they go one after the other. A lock that a killed hook left is taken away,
// and after LOCK_WAIT_MS the file is written without one.
function takeTurn(folder, pane) {
  const lock = join(folder, `.${pane}.lock`);
  for (const until = Date.now() + LOCK_WAIT_MS; Date.now() < until; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 3)) {
    try {
      closeSync(openSync(lock, 'wx', 0o600));
      return () => unlinkSync(lock);
    } catch (error) {
      // Windows says EPERM for a file that is just being removed.
      if (error?.code !== 'EEXIST' && error?.code !== 'EPERM') throw error;
      const status = lstatSync(lock, { throwIfNoEntry: false });
      if (status && Date.now() - status.mtimeMs > LOCK_STALE_MS) unlinkSync(lock);
    }
  }
  return () => {};
}

function oneLine(text, env) {
  const line = makeRedactor({ env })(text).replace(/\s+/gu, ' ').replace(/^[\s*_#>`-]+|[\s*_`]+$/gu, '');
  const letters = [...line];
  return letters.length > MAX_QUESTION ? `${letters.slice(0, MAX_QUESTION - 1).join('')}…` : line;
}

function askedByCall({ toolName, toolInput }) {
  if (toolName !== 'ask_user_question') return null;
  const asked = toolInput?.question ?? toolInput?.questions?.[0]?.question;
  return typeof asked === 'string' && asked.trim() ? asked : 'A question waits in the chat.';
}

// The last line of the reply, when it closes on a question mark.
function askedByReply({ lastAssistantMessage }) {
  if (typeof lastAssistantMessage !== 'string') return null;
  const last = lastAssistantMessage.trim().split(/\r?\n/u).at(-1);
  return /[?？][\s*_`)]*$/u.test(last) ? last : null;
}

const parkedSteps = (count) => (count > 0 ? `${count === 1 ? '1 step waits' : `${count} steps wait`} for you: lit approve` : null);
const PARKED = /^\d+ steps? waits? for you: lit approve$/u;

function helpersOf(records, now) {
  return openHelpers(records).map(({ since }) => ({ since: Math.floor(since / 1000) })).filter(({ since }) => now - since < HELPER_SECONDS).slice(-MAX_HELPERS);
}

/**
 * Brings the pane's file up to date after one hook event. `held` says that a Stop hook sends the chat on, `parked`
 * counts the start-work steps that wait for the user, `records` reads the session's ledger, `discipline` is the prompt's.
 * The event `Answered` is a prompt that a hook answered itself: no turn starts, but fewer steps may wait after it.
 */
export function noteTernPane(note) {
  const { event, payload = {}, sessionId, env = process.env } = note;
  const pane = env.TERN_PANE ?? '';
  if (!PANE.test(pane) || typeof sessionId !== 'string' || (payload.subagentType !== undefined && !OF_HELPERS.has(event))) return;
  if (Object.keys(env).some((name) => env[name] && BETWEEN.test(name))) return;
  const folder = ternFolder(env);
  if (readTernRecord(env)?.answer !== 'yes' || !lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
  if (event === 'SessionStart') sweepTernFolder(folder);
  const done = takeTurn(folder, pane);
  try {
    writePane(folder, pane, { ...note, payload, env });
  } finally {
    done();
  }
}

function writePane(folder, pane, { event, payload, sessionId, cwd, ledgerFile = null, discipline, held = false, parked = () => 0, records = () => [], env, now = Math.floor(Date.now() / 1000) }) {
  const path = join(folder, `${pane}.json`);
  const known = readOwn(path);
  const own = known?.session === sessionId ? known : null;
  if (event === 'SessionEnd') {
    if (own) unlinkSync(path);
    return;
  }
  if (known && !own && !TAKES_OVER.has(event)) return;

  const { at: before, question: _asked, ...kept } = own ?? { v: VERSION, pane: Number(pane), session: sessionId, state: 'idle', since: now };
  const next = { ...kept, name: basename(cwd) };
  let state = STATES[event] ?? next.state;
  let question = null;
  if (event === 'PreToolUse') question = askedByCall(payload);
  else if (event === 'Stop' && held) state = 'working';
  else if (event === 'Stop') question = askedByReply(payload) ?? parkedSteps(parked());
  // A blocked prompt began no turn, so what waited before it still waits. Of a stopped turn no question of the reply is left.
  else if (event === 'StopCancelled') question = (payload.reason === 'hook_blocked' ? own?.question : null) ?? parkedSteps(parked());
  else if (event === 'Answered' && PARKED.test(own?.question ?? '')) {
    question = parkedSteps(parked());
    if (!question) state = 'idle';
  } else if (STATES[event] === undefined) question = own?.question ?? null;
  if (question) Object.assign(next, { question: oneLine(question, env) });
  if (question) state = 'waiting';
  // Another question has a wait of its own.
  if (state !== next.state || (next.question !== own?.question && state === 'waiting')) Object.assign(next, { state, since: now });

  if (event === 'UserPromptSubmit') {
    delete next.discipline;
    if (discipline) next.discipline = discipline;
  }
  // The end of a turn names the helpers that go on behind it, so it can end one too.
  if (OF_HELPERS.has(event) || (event === 'Stop' && next.helpers)) next.helpers = helpersOf(records(), now);
  const flow = ledgerFile ? readWorkflowState(workflowStatePath(ledgerFile), sessionId) : null;
  for (const key of ['stage', 'done', 'total', 'blocked', 'context']) delete next[key];
  if (flow?.stage) next.stage = flow.stage;
  if (flow?.plan) Object.assign(next, { done: flow.plan.done, total: flow.plan.total });
  if (flow?.plan?.blockedRows > 0) next.blocked = flow.plan.blockedRows;
  const context = readContextRecord(sessionId, env)?.usedPercentage;
  if (typeof context === 'number') next.context = Math.round(context);

  // A run of tool calls says the same again and again; the file is written anew only now and then.
  if (own && now - before < REPEAT_SECONDS) {
    const { at: _at, ...same } = own;
    if (JSON.stringify(Object.entries(same).sort()) === JSON.stringify(Object.entries(next).sort())) return;
  }
  writeWhole(folder, path, { ...next, at: now });
}
