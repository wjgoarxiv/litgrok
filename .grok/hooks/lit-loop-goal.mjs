// The goal question of a lit run with no plan (lit-loop, litwork). It lives with the hooks, beside lit-goal.mjs, so
// the lit-plan skill keeps its size budget; `goal-propose.mjs --loop --check "<check>" <objective>` hands to it.
//
// The condition is `` `<check>` exits 0 and this is done: <objective> [lit:<id>] ``. A plan has unticked rows to keep
// its goal false until the work is done; a run has none, so the check must fail now (`falsifyLoop`) or, when the
// prompt hook records the question and cannot wait on a test run, the objective clause alone keeps it false.
// `proposeLoopGoal` records a `kind: "loop"` consent (`plan: null`) in `.grok/litgrok/goal/consent.json`; lit-goal.mjs
// reads the answer. Data in, data out, except `falsifyLoop`, which runs the check once, time-boxed, with no shell.

import { spawn as spawnChild, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync, renameSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { FALSIFY_TIMEOUT_MS, GOAL_DIR, GOAL_MAX_CHARS, GOAL_STATUS, CONSENT_TTL_MS, conditionHash, goalChoices, goalGuide, goalId, lintCondition } from '../skills/lit-plan/scripts/goal-condition.mjs';

const MAX_OBJECTIVE_CHARS = 180;
const noFollow = constants.O_NOFOLLOW ?? 0;
const SECRET_PATTERNS = [/sk-[A-Za-z0-9_-]{20,}/gu, /(?:api[_-]?key|token|secret|password)\s*=\s*\S+/giu];
const UNSAFE_COMMAND_PATTERNS = [
  /\b(?:rm|rmdir)\s+-r(?:f)?\b[^;&|\n]*/giu,
  /\b(?:sudo|eval|exec)\b[^;&|\n]*/giu,
  /\b(?:npm|pnpm|yarn)\s+(?:publish|unpublish)\b[^;&|\n]*/giu,
  /\bgit\s+(?:push|reset|clean)\b[^;&|\n]*/giu,
];

export const LOOP_STATUS = Object.freeze({
  asked: (condition) => `Set goal for this lit-loop: /goal ${condition}? ${goalChoices('loop')}`,
  armed: (id, condition) => `LitGrok goal armed [lit:${id}]. Grok Build takes /goal only from you; paste: /goal ${condition}`,
});

/**
 * The objective a run puts in its goal condition: slash-command lines dropped, secrets and unsafe commands
 * redacted, a copied goal tag removed, one line, at most 180 characters.
 */
export function normalizeGoalObjective(value) {
  if (typeof value !== 'string') return '';
  const lines = value.split(/\r?\n/u).filter((line) => !line.trimStart().startsWith('/')).join(' ');
  const redacted = SECRET_PATTERNS.reduce((text, pattern) => text.replace(pattern, '[REDACTED]'), lines.replace(/\[lit:[0-9a-f]{8}\]/giu, ''));
  const safe = UNSAFE_COMMAND_PATTERNS.reduce((text, pattern) => text.replace(pattern, '[UNSAFE_COMMAND_REDACTED]'), redacted);
  const whole = safe.replace(/\s+/gu, ' ').trim();
  if (whole.length <= MAX_OBJECTIVE_CHARS) return whole;
  // A long prompt is cut after its last whole sentence that fits, else between words, never mid-sentence at a fixed
  // count (9.174: "… fix the report. What I" was a goal). A list number ("2.") is no sentence end. A sentence cut that
  // keeps less than half the cap ("OK.") loses the task, so the cut falls between words instead.
  const head = whole.slice(0, MAX_OBJECTIVE_CHARS + 1);
  const sentence = [...head.matchAll(/(?<=[\p{L})\]"'`])[.!?。](?=\s)/gu)].filter((found) => found.index < MAX_OBJECTIVE_CHARS).at(-1);
  if (sentence && sentence.index + 1 >= MAX_OBJECTIVE_CHARS / 2) return head.slice(0, sentence.index + 1);
  const space = head.lastIndexOf(' ');
  return (space > 0 ? head.slice(0, space) : head.slice(0, MAX_OBJECTIVE_CHARS)).trim();
}

/** A run's condition: its check exits 0 and its objective is done. No plan, so no rows. */
export function compileLoopCondition({ objective, check }) {
  const id = goalId(`loop\u0000${objective}`, check);
  const condition = `\`${check}\` exits 0 and this is done: ${objective} [lit:${id}]`;
  if (condition.length > GOAL_MAX_CHARS) return { ok: false, reason: `the condition is over ${GOAL_MAX_CHARS} characters; shorten the objective` };
  return { ok: true, condition, id };
}

/** The check must fail right now, or the goal would be met at once. */
export function falsifyLoop({ cwd, check, timeoutMs = FALSIFY_TIMEOUT_MS, run = spawnSync }) {
  const [command, ...args] = check.split(/\s+/u);
  const result = run(command, args, { cwd, encoding: 'utf8', timeout: timeoutMs, stdio: ['ignore', 'ignore', 'ignore'], shell: false });
  if (result.error?.code === 'ETIMEDOUT' || result.signal === 'SIGTERM') return { ok: false, reason: `\`${check}\` did not finish within ${Math.round(timeoutMs / 1000)} s` };
  if (result.error || result.status === 127) return { ok: false, reason: `\`${check}\` cannot run here` };
  if (result.status === 0) return { ok: false, reason: `\`${check}\` already passes, so the goal would be met at once; write the failing test first` };
  return { ok: true, exit: result.status };
}

/** A loop consent is intact, fresh and planless; the plan path's own check rejects it. */
export function loopConsentIsLive(consent, now) {
  return Boolean(consent?.kind === 'loop' && consent.plan === null && typeof consent.condition === 'string'
    && consent.hash === conditionHash(consent.condition) && Number.isFinite(Date.parse(consent.askedAt))
    && now - Date.parse(consent.askedAt) <= CONSENT_TTL_MS);
}

/** The project's own test command, or null when there is none. */
export function detectCheck(cwd) {
  try {
    if (typeof JSON.parse(readFileSync(join(cwd, 'package.json'), 'utf8'))?.scripts?.test === 'string') return 'npm test';
  } catch {
    // No readable package.json.
  }
  for (const [file, check] of [['pytest.ini', 'pytest'], ['pyproject.toml', 'pytest'], ['Cargo.toml', 'cargo test'], ['go.mod', 'go test ./...']]) {
    if (existsSync(join(cwd, file))) return check;
  }
  return null;
}

// Every directory on the way to the consent file must be a real directory, never a link.
function goalDirectory(cwd) {
  let cursor = cwd;
  for (const part of GOAL_DIR) {
    cursor = join(cursor, part);
    try {
      mkdirSync(cursor, { mode: 0o700 });
    } catch (error) {
      if (error?.code !== 'EEXIST') throw error;
    }
    const status = lstatSync(cursor);
    if (!status.isDirectory() || status.isSymbolicLink()) return null;
    // `.grok/litgrok/` holds runtime state only; keep it out of the user's commits as the hooks do.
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

/**
 * A run's question. `falsifyNow: false` skips the dry run (the prompt hook cannot wait on a test run). `asked` marks a
 * question the caller prints itself, so no hook delivers it a second time. With no settable goal it records nothing
 * and returns only `No goal set: <reason>`.
 */
export function proposeLoopGoal({ cwd, check, objective, sessionId = null, asked = false, now = Date.now(), timeoutMs, run, falsifyNow = true } = {}) {
  const goal = normalizeGoalObjective(String(objective ?? ''));
  const command = String(check ?? '').trim();
  if (!goal) return { line: GOAL_STATUS.skipped('name what the loop should finish') };
  const built = compileLoopCondition({ objective: goal, check: command });
  if (!built.ok) return { line: GOAL_STATUS.skipped(built.reason) };
  const lint = lintCondition(built.condition, command);
  if (!lint.ok) return { line: GOAL_STATUS.skipped(lint.reasons.join('; ')) };
  const dry = falsifyNow ? falsifyLoop({ cwd, check: command, ...(timeoutMs ? { timeoutMs } : {}), ...(run ? { run } : {}) }) : { ok: true };
  if (!dry.ok) return { line: GOAL_STATUS.skipped(dry.reason) };
  const directory = goalDirectory(cwd);
  if (directory === null) return { line: GOAL_STATUS.skipped('.grok/litgrok/goal is not a plain directory') };
  const at = new Date(now).toISOString();
  const consent = { version: 2, kind: 'loop', plan: null, condition: built.condition, reason: null, id: built.id, check: command, objective: goal, sessionId: typeof sessionId === 'string' && sessionId ? sessionId : null, hash: conditionHash(built.condition), askedAt: at };
  if (asked) consent.asked = at;
  const staging = join(directory, `consent.json.${process.pid}.tmp`);
  const descriptor = openSync(staging, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600);
  try {
    writeSync(descriptor, `${JSON.stringify(consent)}\n`);
  } finally {
    closeSync(descriptor);
  }
  renameSync(staging, join(directory, 'consent.json'));
  return { line: LOOP_STATUS.asked(built.condition), guide: goalGuide('loop', built.condition), consent };
}

// ---- The litgoal ledger (`litgrok litgoal …`): goals, criteria, evidence, steering, unknowns, autoloop ----------------
// One ledger per project in `.grok/litgrok/litgoal/ledger.json`, written only by the CLI verbs and the Stop autoloop.
// Evidence may bind to input files by SHA-256: a changed or missing input reopens its criterion as stale before any
// completion decision (X10). Unknowns are KK, KU, UK or UU; an open KU/UK/UU needs a probe, closing one needs evidence,
// and an open critical one blocks completion (X09). The Stop autoloop holds the turn while anything is open, at most
// 8 times or 30 minutes from the first hold, writing its counter before it holds (X08).

export const AUTOLOOP_MAX_BLOCKS = 8;
export const AUTOLOOP_MAX_MS = 30 * 60 * 1000;
const UNKNOWN_KINDS = ['KK', 'KU', 'UK', 'UU'];
const STEER_DECISIONS = ['continue', 'narrow', 'pivot', 'stop'];
const PAUSE_WORDS = /^\s*(?:pause|stop here|잠깐(?:만)?|멈춰)[\s.!]*$/iu;
export const ledgerPath = (root) => join(root, '.grok', 'litgrok', 'litgoal', 'ledger.json');

export function readLedger(root) {
  try {
    const ledger = JSON.parse(readFileSync(ledgerPath(root), 'utf8'));
    return ledger && Array.isArray(ledger.criteria) ? ledger : null;
  } catch {
    return null;
  }
}
// Written in place, never through a rename: a ledger the hook cannot write stays as it is and the stop passes.
function writeLedger(root, ledger) {
  mkdirSync(join(root, '.grok', 'litgrok', 'litgoal'), { recursive: true });
  writeFileSync(ledgerPath(root), `${JSON.stringify(ledger, null, 1)}\n`);
}
const fileHash = (root, path) => {
  try {
    return createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
  } catch {
    return null;
  }
};
/** The criterion's state now: pass, open or stale (with the changed input named). */
function criterionState(root, criterion) {
  if (criterion.status !== 'pass') return { state: 'open' };
  for (const [path, hash] of Object.entries(criterion.evidence?.inputs ?? {})) {
    const now = fileHash(root, path);
    if (now !== hash) return { state: 'stale', why: `${path} ${now === null ? 'is gone' : 'changed'}` };
  }
  return { state: 'pass' };
}
const openUnknowns = (ledger) => (ledger.unknowns ?? []).filter((unknown) => unknown.status === 'open');

/** Why the goal cannot complete now, or null. Stale evidence first, then open criteria, then critical unknowns. */
function completionRefusal(root, ledger) {
  for (const criterion of ledger.criteria) {
    const { state, why } = criterionState(root, criterion);
    if (state === 'stale') return `${criterion.id} is stale: ${why}`;
    if (state === 'open') return `${criterion.id} is open: ${criterion.text}`;
  }
  const critical = openUnknowns(ledger).find((unknown) => unknown.critical);
  const blockers = Array.isArray(ledger.reviewBlockers) ? ledger.reviewBlockers : [];
  if (blockers.length > 0) return `open review blocker: ${blockers[0]}`;
  return critical ? `critical unknown ${critical.id} is open: ${critical.text}` : null;
}

function flags(args) {
  const found = { list: {} };
  for (let index = 0; index < args.length; index += 1) {
    const word = args[index];
    if (!word.startsWith('--')) continue;
    const name = word.slice(2);
    const value = args[index + 1] !== undefined && !args[index + 1].startsWith('--') ? args[(index += 1)] : true;
    (found.list[name] ??= []).push(value);
    found[name] = value;
  }
  return found;
}

const SECRET_LIKE = /sk-[A-Za-z0-9_-]{12,}|(?:api[_-]?key|token|secret|password)\s*[=:]\s*\S+|-----BEGIN [A-Z ]*PRIVATE KEY/iu;

/** `litgrok litgoal <verb>`: returns the exit code. */
export function runLitgoal(args, { cwd, env = process.env, stdout, stderr, spawn = spawnSync }) {
  const [verb, ...rest] = args;
  const root = cwd;
  const fail = (text, code = 1) => {
    stderr.write(`litgrok litgoal ${verb ?? ''}: ${text}\n`);
    return code;
  };
  const say = (text) => {
    stdout.write(`${text}\n`);
    return 0;
  };
  if (verb === 'native-worker') return nativeWorker(flags(rest), { cwd, env, stdout, stderr, spawn });
  if (verb === 'create-goals') {
    const options = flags(rest);
    const criteria = (options.list.criterion ?? []).filter((text) => typeof text === 'string' && text.trim());
    if (typeof options.objective !== 'string' || criteria.length === 0) return fail('needs --objective "<outcome>" and at least one --criterion "<check>"');
    writeLedger(root, {
      schema: 'litgrok.litgoal/v1', objective: options.objective, status: 'active', sessionId: env.GROK_SESSION_ID ?? null,
      createdAt: new Date().toISOString(), loop: options['no-loop'] !== true,
      criteria: criteria.map((text, index) => ({ id: `C${index + 1}`, text, status: 'open' })), unknowns: [], steering: [], autoloop: { blocks: 0, firstAt: null },
    });
    return say(`goal recorded: ${options.objective} (${criteria.length} criteria)`);
  }
  const ledger = readLedger(root);
  if (ledger === null) return fail('no goal in this project; start one with litgrok litgoal create-goals');
  if (verb === 'status' || verb === 'criteria') {
    const states = ledger.criteria.map((criterion) => ({ criterion, ...criterionState(root, criterion) }));
    const passed = states.filter(({ state }) => state === 'pass').length;
    const lines = [`goal: ${ledger.objective} (${ledger.status})`, `criteria: ${passed}/${states.length} pass`];
    for (const { criterion, state, why } of states) lines.push(`  ${criterion.id} ${state}${why ? ` (${why})` : ''}: ${criterion.text}`);
    for (const unknown of openUnknowns(ledger)) lines.push(`unknown ${unknown.id} open ${unknown.kind}${unknown.critical ? ' critical' : ''}: ${unknown.text}`);
    const last = ledger.steering.at(-1);
    if (last) lines.push(`last steering: ${last.decision}: ${last.reason}`);
    const lastCp = Array.isArray(ledger.checkpoints) ? ledger.checkpoints.at(-1) : null;
    if (lastCp) lines.push(`last checkpoint: ${lastCp.note}`);
    const blockers = Array.isArray(ledger.reviewBlockers) ? ledger.reviewBlockers : [];
    for (const blocker of blockers) lines.push(`review blocker: ${blocker}`);
    return say(lines.join('\n'));
  }
  if (verb === 'record-evidence') {
    const options = flags(rest);
    const criterion = ledger.criteria.find((item) => item.id === options.criterion);
    if (!criterion) return fail(`no criterion ${options.criterion}; see litgrok litgoal status`);
    if (typeof options.note !== 'string' || !options.note.trim()) return fail('needs --note "<what shows it passes>"');
    const inputs = {};
    const inputPaths = [
      ...(typeof options.inputs === 'string' ? options.inputs.split(',').map((item) => item.trim()).filter(Boolean) : []),
      ...(typeof options.reviewed === 'string' ? [options.reviewed.trim()].filter(Boolean) : []),
    ];
    for (const path of inputPaths) {
      const hash = fileHash(root, path);
      if (hash === null) return fail(`input ${path} cannot be read`);
      inputs[path] = hash;
    }
    Object.assign(criterion, { status: 'pass', evidence: { note: options.note, inputs, ...(options.reviewed ? { reviewed: options.reviewed } : {}), at: new Date().toISOString() } });
    writeLedger(root, ledger);
    return say(`${criterion.id} pass${Object.keys(inputs).length ? ` (bound to ${Object.keys(inputs).join(', ')})` : ''}`);
  }
  if (verb === 'steer') {
    const options = flags(rest);
    if (!STEER_DECISIONS.includes(options.decision) || typeof options.reason !== 'string') return fail(`needs --decision ${STEER_DECISIONS.join('|')} and --reason "<why>"; free text alone is not a steering decision`);
    ledger.steering.push({ decision: options.decision, reason: options.reason, at: new Date().toISOString() });
    writeLedger(root, ledger);
    return say(`steering recorded: ${options.decision}`);
  }
  if (verb === 'checkpoint') {
    const options = flags(rest);
    if (typeof options.note !== 'string' || !options.note.trim()) return fail('needs --note "<checkpoint summary>"');
    ledger.checkpoints ??= [];
    ledger.checkpoints.push({ note: options.note.trim(), at: new Date().toISOString() });
    writeLedger(root, ledger);
    return say(`checkpoint recorded: ${options.note.trim()}`);
  }
  if (verb === 'record-review-blockers') {
    const options = flags(rest);
    if (options.clear === true) {
      ledger.reviewBlockers = [];
      writeLedger(root, ledger);
      return say('review blockers cleared');
    }
    const items = (options.list.blocker ?? []).filter((text) => typeof text === 'string' && text.trim());
    if (items.length === 0) return fail('needs --blocker "<issue>" or --clear');
    ledger.reviewBlockers ??= [];
    ledger.reviewBlockers.push(...items.map((text) => text.trim()));
    writeLedger(root, ledger);
    return say(`recorded ${items.length} review blocker(s)`);
  }
  if (verb === 'complete') {
    const refusal = completionRefusal(root, ledger);
    if (refusal) return fail(`not complete: ${refusal}`);
    ledger.status = 'complete';
    writeLedger(root, ledger);
    return say('goal complete');
  }
  if (verb === 'unknown') {
    const [action, ...more] = rest;
    const options = flags(more);
    ledger.unknowns ??= [];
    if (action === 'add') {
      if (!UNKNOWN_KINDS.includes(options.kind) || typeof options.text !== 'string') return fail(`unknown add needs --kind ${UNKNOWN_KINDS.join('|')} and --text "<question>"`);
      if (options.kind !== 'KK' && typeof options.probe !== 'string') return fail(`a ${options.kind} unknown needs --probe "<how it will be found out>"`);
      const unknown = { id: `U${ledger.unknowns.length + 1}`, kind: options.kind, text: options.text, probe: options.probe ?? null, critical: options.critical === true, user: options.user === true, status: 'open' };
      ledger.unknowns.push(unknown);
      writeLedger(root, ledger);
      return say(`${unknown.id} recorded`);
    }
    if (action === 'resolve') {
      const unknown = ledger.unknowns.find((item) => item.id === options.id);
      if (!unknown) return fail(`no unknown ${options.id}`);
      if (typeof options.evidence !== 'string' || !options.evidence.trim()) return fail('closing an unknown needs --evidence "<what answered it>"');
      Object.assign(unknown, { status: 'resolved', evidence: options.evidence });
      if (ledger.status === 'needs_user_decision') ledger.status = 'active';
      writeLedger(root, ledger);
      return say(`${unknown.id} resolved`);
    }
    if (action === 'list') {
      return say(ledger.unknowns.map((unknown) => `${unknown.id} ${unknown.status} ${unknown.kind}${unknown.critical ? ' critical' : ''}: ${unknown.text}${unknown.probe ? ` (probe: ${unknown.probe})` : ''}`).join('\n') || 'no unknowns');
    }
  }
  return fail('verbs: create-goals, status, criteria, record-evidence, checkpoint, steer, record-review-blockers, complete, unknown add|resolve|list, native-worker', 1);
}

/** UserPromptSubmit: a pause word lets this turn end without an autoloop hold. */
export function noteLitgoalPrompt(root, prompt) {
  const ledger = readLedger(root);
  if (!ledger || ledger.status !== 'active' || !PAUSE_WORDS.test(String(prompt ?? ''))) return;
  ledger.autoloop = { ...(ledger.autoloop ?? {}), pause: true };
  writeLedger(root, ledger);
}

/** Stop: { block, reason } while the goal is open and under the caps, else { block: false, warning? }. */
export function litgoalTurnEnd({ root, sessionId, now = Date.now() }) {
  const ledger = readLedger(root);
  if (!ledger || ledger.status !== 'active' || ledger.loop === false) return { block: false };
  if (ledger.sessionId && ledger.sessionId !== sessionId) return { block: false };
  const loop = ledger.autoloop ?? { blocks: 0, firstAt: null };
  try {
    if (loop.pause) {
      ledger.autoloop = { ...loop, pause: false };
      writeLedger(root, ledger);
      return { block: false };
    }
    let next = null;
    for (const criterion of ledger.criteria) {
      const { state, why } = criterionState(root, criterion);
      if (state === 'stale') {
        criterion.status = 'open';
        criterion.reopened = why;
      }
      if (state !== 'pass' && next === null) next = `next open criterion ${criterion.id}: ${criterion.text}${state === 'stale' ? ` (reopened: ${why})` : ''}`;
    }
    const critical = openUnknowns(ledger).filter((unknown) => unknown.critical);
    if (next === null && critical.length > 0 && critical.every((unknown) => unknown.user)) {
      ledger.status = 'needs_user_decision';
      writeLedger(root, ledger);
      return { block: false, warning: `LitGrok litgoal: only the user can answer what is left: ${critical.map((unknown) => `${unknown.id}: ${unknown.text}`).join('; ')}` };
    }
    if (next === null && critical.length > 0) next = `open critical unknown ${critical[0].id}: ${critical[0].text} (probe: ${critical[0].probe})`;
    if (next === null) return { block: false };
    if (loop.blocks >= AUTOLOOP_MAX_BLOCKS) return { block: false, warning: `LitGrok litgoal: autoloop cap reached (${AUTOLOOP_MAX_BLOCKS} holds); ${next}.` };
    if (loop.firstAt && now - Date.parse(loop.firstAt) > AUTOLOOP_MAX_MS) return { block: false, warning: `LitGrok litgoal: the autoloop stopped after 30 minutes; ${next}.` };
    // The counter is written before the hold; a write that fails lets the stop through.
    const blocks = loop.blocks + 1;
    ledger.autoloop = { blocks, firstAt: loop.firstAt ?? new Date(now).toISOString() };
    writeLedger(root, ledger);
    const left = Math.max(0, Math.round((AUTOLOOP_MAX_MS - (now - Date.parse(ledger.autoloop.firstAt))) / 60000));
    return { block: true, reason: `LitGrok litgoal (${blocks}/${AUTOLOOP_MAX_BLOCKS}, ${left} min left): the goal "${ledger.objective}" is open; ${next}. Work on it, record evidence with \`litgrok litgoal record-evidence\`, or record a steering decision; a reply starting WAITING-ON-USER: needs the user.` };
  } catch {
    return { block: false };
  }
}

function nativeWorker(options, { cwd, env, stdout, stderr, spawn }) {
  const refuse = (text) => {
    stderr.write(`litgrok litgoal native-worker: ${text}\n`);
    return 64;
  };
  const condition = typeof options.condition === 'string' ? options.condition : '';
  const mode = typeof options.mode === 'string' ? options.mode : 'print';
  if (!condition.trim() || /[\r\n]/u.test(condition)) return refuse('--condition must be one non-empty line');
  if (/^\s*\//u.test(condition)) return refuse('--condition cannot start with a slash command');
  if (SECRET_LIKE.test(condition)) return refuse('--condition carries secret-like text');
  if (!['print', 'bg'].includes(mode)) return refuse('--mode is print or bg');
  if (mode === 'bg' && typeof options.name !== 'string') return refuse('--name is required for --mode bg');
  // Grok Build takes /goal only from the user, so the worker prompt carries LitGrok's own goal text.
  const prompt = `lit work until this holds, then stop: ${condition}. If it cannot hold without the user, reply starting WAITING-ON-USER: and stop.`;
  const bin = env.LITGROK_GROK_BIN || 'grok';
  const argv = ['-p', prompt];
  const shown = `${bin} ${argv.map((word) => JSON.stringify(word)).join(' ')}`;
  if (options.execute !== true) {
    stdout.write(`DRY_RUN: would launch a Grok worker (${mode}).\n${shown}\n`);
    return 0;
  }
  if (mode === 'bg') {
    const log = join(cwd, '.grok', 'litgrok', 'litgoal', `worker-${String(options.name).replace(/[^\w.-]/gu, '_')}.log`);
    mkdirSync(dirname(log), { recursive: true });
    const out = openSync(log, 'a');
    const child = spawnDetached(bin, argv, { cwd, env, out });
    closeSync(out);
    stdout.write(child ? `Grok worker launched (bg): ${options.name}, log ${log}.\n` : 'Grok worker failed (bg).\n');
    return child ? 0 : 1;
  }
  // stdin closed: a headless host must not wait on it.
  const result = spawn(bin, argv, { cwd, env, stdio: ['ignore', 'inherit', 'inherit'] });
  if (result.status === 0) {
    stdout.write('Grok worker launched (print).\n');
    return 0;
  }
  stdout.write(`Grok worker failed (print), exit ${result.status ?? result.error?.code ?? 'unknown'}.\n`);
  return 1;
}

function spawnDetached(bin, argv, { cwd, env, out }) {
  try {
    const child = spawnChild(bin, argv, { cwd, env, detached: true, stdio: ['ignore', out, out] });
    child.unref();
    return true;
  } catch {
    return false;
  }
}
