#!/usr/bin/env node

import { createHash } from 'node:crypto';
import { closeSync, constants, fstatSync, mkdirSync, openSync, readFileSync, readSync, realpathSync, writeFileSync, writeSync } from 'node:fs';
import { dirname, isAbsolute, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { resolveAutoHandoff } from './auto-handoff.mjs';
import { drawsRoundCaps, hasIconFont, hudDepth, plainOnAppleTerminal, readHudSettings } from './lit-caps.mjs';
import { MIN_CARD_CELLS, cardLines, fillOf, fireWord, gauge, shadeOf } from './lit-card.mjs';
import { rewindCellRgb } from './lit-mark.mjs';
import { MAX_LINE_CHARACTERS, ROLES, bandOf, brandStop, cellWidth, clipCells, clock, duration, layoutLine, painter, plainText, segment, sgr, toPalette256, toneInk, width } from './lit-layout.mjs';
import { blend, paintSunset } from './lit-sunset.mjs';
import { readHudRecord, rememberedIconFont, writeContextRecord } from './litgrok-hud-state.mjs';
import { readOtherSessions } from './session-rows.mjs';
import { STAGES, openHelpers, readWorkflowState, rowNote } from './workflow-stage.mjs';

const MAX_INPUT_BYTES = 64 * 1024;
// Truecolor only: the 🔥 LIT chip runs from orange to pink, the current-stage chip from violet to the accent, and
// the card's edge from pink through violet to the accent.
const VIOLET = [180, 140, 255];
const CHIP_STOPS = { pink: [[255, 154, 60], ROLES.pink], accent: [VIOLET, ROLES.accent] };
const CHIP_STEPS = 4;
const FAINT_EDGE = [48, 54, 61];
// Grok shows five lines and cuts each at 1024 characters, escapes included.
const MAX_LINES = 5;
const RECORD_SCHEMA = 'litgrok.hook-event/v1';
// The card reads only the end of the session ledger, enough for a few hundred records.
const LEDGER_TAIL_BYTES = 128 * 1024;
const COMPLETE_SHOWN_MS = 20 * 1000;
const HANDOFF_NEAR_POINTS = 10;
const CLOCK_SKEW_MS = 5 * 1000;
// A turn the ledger has not heard from for this long is no longer shown as running.
const LEDGER_TURN_QUIET_MS = 10 * 60 * 1000;
const TOOL_EVENTS = new Set(['PostToolUse', 'PostToolUseFailure']);
const BRAILLE = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
// Every symbol the card draws, per glyph set. `ascii` is for terminals and fonts without box, braille or emoji.
const GLYPHS = {
  basic: {
    fire: '🔥', tick: '✓', cross: '✗', dot: '·', lit: '━', unlit: '─', run: '●', warn: '⚠', elbow: '└', next: '▸', sep: '│',
    full: '▮', empty: '▯', rail: '▎', ellipsis: '…', spinner: BRAILLE, bar: ['█', '░', ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']],
    timer: '', burst: '★', tools: (n) => plural(n, 'tool'), agents: (n) => plural(n, 'agent'), git: 'git ',
  },
  nerd: {
    fire: '🔥', tick: '', cross: '', dot: '·', lit: '━', unlit: '─', run: '', warn: '', elbow: '└', next: '▸', sep: '│',
    full: '▮', empty: '▯', rail: '▎', ellipsis: '…', spinner: BRAILLE, bar: ['█', '░', ['', '▏', '▎', '▍', '▌', '▋', '▊', '▉']],
    timer: ' ', burst: '★', tools: (n) => ` ${n}`, agents: (n) => ` ${n}`, git: ' ',
  },
  ascii: {
    fire: '', tick: '+', cross: 'x', dot: '-', lit: '=', unlit: '-', run: '*', warn: '!', elbow: '`', next: '>', sep: '|',
    full: '#', empty: '-', rail: '|', ellipsis: '~', spinner: ['|', '/', '-', '\\'], bar: ['#', '-', ['', '.', ':', '=']],
    timer: '', burst: '*', tools: (n) => plural(n, 'tool'), agents: (n) => plural(n, 'agent'), git: 'git ',
  },
};
// Grok's own tool names, shortened to the words people know them by. Any other name shows as sent.
const TOOL_LABELS = {
  run_terminal_command: 'Bash', read_file: 'Read', search_replace: 'Edit', write: 'Write', grep: 'Grep', list_dir: 'List',
  todo_write: 'Todo', web_search: 'Search', web_fetch: 'Fetch', image_edit: 'Image', monitor: 'Monitor', ask_user_question: 'Ask',
};

async function readInput() {
  // Decode once: a multi-byte character can straddle two pipe chunks.
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > MAX_INPUT_BYTES) return null;
    chunks.push(chunk);
  }
  try {
    const value = JSON.parse(Buffer.concat(chunks).toString('utf8'));
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

// The installer writes its manifest beside the hooks folder, so an installed copy can name its version.
function installedVersion() {
  try {
    const manifest = JSON.parse(readFileSync(join(dirname(dirname(fileURLToPath(import.meta.url))), '.litgrok-install-manifest.json'), 'utf8'));
    return typeof manifest?.version === 'string' && /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u.test(manifest.version) ? manifest.version : '';
  } catch {
    return '';
  }
}

// Grok sends effort.level only for models that take a reasoning effort.
function effortLevel(value) {
  return typeof value === 'string' && /^[a-z][a-z-]{0,11}$/u.test(value) ? value : '';
}

function windowSize(value) {
  if (typeof value !== 'number' || !Number.isFinite(value) || value <= 0) return '';
  if (value >= 1000000 && value % 100000 === 0) return `${value / 1000000}m`;
  return `${Math.max(1, Math.round(value / 1000))}k`;
}

function finitePercent(value) {
  return typeof value === 'number' && Number.isFinite(value) ? Math.round(Math.max(0, Math.min(100, value))) : null;
}

function savedSetting(env, key) {
  const home = env.HOME || env.USERPROFILE;
  if (typeof home !== 'string' || home === '' || home.includes('\0')) return undefined;
  try {
    const value = JSON.parse(readFileSync(join(home, '.grok', 'litgrok-config.json'), 'utf8'));
    return value !== null && typeof value === 'object' && !Array.isArray(value) ? value[key] : undefined;
  } catch {
    return undefined;
  }
}

// The rewind look's motion: 'full' cycles the hue, 'subtle' drifts it slowly, 'off' holds one still
// rainbow frame. The environment wins; otherwise the saved config motion is used. Anything else is 'full'.
function hudMotion(env = process.env) {
  return motionChoice(env, env.LITGROK_HUD_MOTION ? undefined : savedSetting(env, 'motion'));
}

export function motionChoice(env, saved) {
  const raw = typeof env.LITGROK_HUD_MOTION === 'string' && env.LITGROK_HUD_MOTION !== '' ? env.LITGROK_HUD_MOTION : saved ?? 'full';
  const motion = String(raw).toLowerCase();
  return motion === 'off' || motion === 'subtle' ? motion : 'full';
}

function wholeCount(value) {
  return typeof value === 'number' && Number.isInteger(value) && value > 0 ? value : 0;
}

function compactCount(value) {
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}M`;
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`;
  return String(value);
}

export function turnLine(requests) {
  if (!Array.isArray(requests) || requests.length === 0) return '';
  let added = 0;
  let read = 0;
  let cache = false;
  for (const item of requests) {
    added += wholeCount(item?.input_tokens) + wholeCount(item?.cache_creation_input_tokens);
    read += wholeCount(item?.cache_read_input_tokens);
    if (item && (Object.hasOwn(item, 'cache_read_input_tokens') || Object.hasOwn(item, 'cache_creation_input_tokens'))) cache = true;
  }
  if (added === 0) return '';
  const weight = `turn +${compactCount(added)}`;
  if (!cache || read === 0) return weight;
  return `${weight} · cache ${Math.round((100 * read) / (added + read))}%`;
}

export function limitLine(limits) {
  if (!limits || typeof limits !== 'object') return '';
  const parts = [];
  for (const [key, label] of [['five_hour', '5h'], ['weekly', '1w']]) {
    const bucket = limits[key];
    const raw = bucket?.used_percentage;
    const pct = typeof raw === 'number' && Number.isFinite(raw) && raw >= 0 && raw <= 100 ? Math.round(raw) : null;
    if (pct === null) continue;
    let text = `${label} ${pct}%`;
    const elapsed = bucket.elapsed_ms;
    const window = bucket.window_ms;
    if (typeof elapsed === 'number' && typeof window === 'number' && elapsed > 0 && window > elapsed && pct > 0 && pct < 100) {
      const toFull = (elapsed * (100 - pct)) / pct;
      if (toFull < window - elapsed) {
        const minutes = Math.max(1, Math.round(toFull / 60000));
        text += minutes < 60 ? ` runs out in ${minutes}m` : ` runs out in ${Math.round(minutes / 60)}h`;
      }
    }
    parts.push(text);
  }
  return parts.join(' · ');
}

const WIDE_GLYPH = /[\u1100-\u115f\u2329-\u232a\u2e80-\u303e\u3040-\ua4cf\uac00-\ud7a3\uf900-\ufaff\ufe10-\ufe19\ufe30-\ufe6f\uff00-\uff60\uffe0-\uffe6\u{1f300}-\u{1faff}\u{20000}-\u{3fffd}]/u;

export function clipPrompt(text) {
  const clean = String(text).replace(/[\u0000-\u001f\u007f]/gu, ' ');
  const chars = [...clean];
  const width = (ch) => (WIDE_GLYPH.test(ch) ? 2 : 1);
  if (chars.reduce((sum, ch) => sum + width(ch), 0) <= 40) return clean;
  let cells = 0;
  let out = '';
  for (const ch of chars) {
    if (cells + width(ch) > 39) break;
    out += ch;
    cells += width(ch);
  }
  return `${out}…`;
}

export function waitingLabel(state) {
  if (!state) return '';
  if (typeof state.reply === 'string' && state.reply.startsWith('WAITING-ON-USER')) return 'YOUR TURN';
  const parked = state.parked ?? 0;
  if (parked <= 0) return '';
  const command = typeof state.command === 'string' ? state.command.replace(/[\u0000-\u001f\u007f]/gu, ' ') : '';
  const tail = command ? ` · ${command}` : '';
  if ((state.open ?? 0) > (state.blocked ?? 0)) return `${parked} parked${tail}`;
  if ((state.runnable ?? 0) > 0) return `paused · approval needed · lit approve${tail}`;
  return 'paused · waiting on you';
}

export function quietLabel(ms) {
  if (typeof ms !== 'number' || !Number.isFinite(ms) || ms < 10 * 60 * 1000) return '';
  return `quiet for ${Math.round(ms / 60000)}m`;
}

function versionParts(value) {
  const match = /^(\d+)\.(\d+)\.(\d+)$/u.exec(typeof value === 'string' ? value : '');
  return match ? match.slice(1).map(Number) : null;
}

const LOADED_VERSION = '.grok/litgrok/loaded-version.json';

export function recordLoadedVersion(projectRoot) {
  const here = fileURLToPath(import.meta.url);
  let version = '';
  try {
    version = JSON.parse(readFileSync(join(dirname(dirname(dirname(here))), 'package.json'), 'utf8')).version;
  } catch {
    version = '';
  }
  if (!versionParts(version)) version = installedVersion();
  if (!versionParts(version) || typeof projectRoot !== 'string' || !isAbsolute(projectRoot)) return false;
  const path = join(projectRoot, ...LOADED_VERSION.split('/'));
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify({ version })}\n`);
  return true;
}

export function readLoadedVersion(dirs) {
  for (const dir of dirs ?? []) {
    if (typeof dir !== 'string' || !isAbsolute(dir)) continue;
    try {
      const value = JSON.parse(readFileSync(join(dir, ...LOADED_VERSION.split('/')), 'utf8'));
      if (versionParts(value?.version)) return value.version;
    } catch {
      // The next directory may hold the file session start wrote.
    }
  }
  return '';
}

export function chipFor(dirs, installed) {
  return restartChip(readLoadedVersion(dirs), installed);
}

export function restartChip(loaded, installed) {
  const left = versionParts(loaded);
  const right = versionParts(installed);
  if (!left || !right) return '';
  for (let index = 0; index < 3; index += 1) {
    if (right[index] > left[index]) return `restart to ${installed}`;
    if (right[index] < left[index]) return '';
  }
  return '';
}

export function evidenceText({ criteria = [], lanes = [], gates = [] } = {}) {
  const block = (name, rows, line) => (rows.length === 0 ? `${name}\nempty` : `${name}\n${rows.map(line).join('\n')}`);
  return [
    block('criteria', criteria, (item) => {
      const evidence = item?.evidence?.note ?? item?.evidence?.ref ?? (typeof item?.evidence === 'string' ? item.evidence : '');
      return `${item?.id ?? ''} ${item?.text ?? ''} ${item?.status ?? ''} ${evidence}`.trim();
    }),
    block('lanes', lanes, (item) => (typeof item === 'string' ? item : String(item.id ?? item.name ?? 'lane'))),
    block('gates', gates, (item) => (typeof item === 'string' ? item : String(item.name ?? 'gate'))),
  ].join('\n');
}

export function styleBody(id) {
  if (id === 'eli5') return 'ELI5: explain the result in short everyday words, name the one action, and leave out machinery.';
  if (id === 'eli5-ko') return '쉽게: 결과를 짧은 일상어로 설명하고, 할 일 하나만 적고, 장치 이름은 빼라.';
  return '';
}

export function planWait(text, parked, steps) {
  const rows = [];
  for (const line of String(text).split('\n')) {
    const row = /^- \[([ x])\] /u.exec(line);
    if (row) rows.push({ done: row[1] === 'x', blocked: false });
    else if (rows.length > 0 && rowNote(line)) rows.at(-1).blocked = true;
  }
  const open = rows.filter((row) => !row.done);
  return { parked, open: open.length, blocked: open.filter((row) => row.blocked).length, runnable: Array.isArray(steps) ? steps.filter((step) => step && !step.hold).length : 0 };
}

// A filled chip on the pink (the brand) or the accent (the current stage) with dark text and a space of
// padding each side; a Nerd Font gives it rounded caps, and without colour it falls back to brackets.
function chip(text, background, paint, round, open = '(', close = ')') {
  if (!paint.depth) return { plain: `${open}${text}${close}`, painted: `${open}${text}${close}` };
  const fill = `${sgr(ROLES[background], paint.depth, true)}${sgr(ROLES.ink, paint.depth)}\u001b[1m`;
  if (!round) return { plain: ` ${text} `, painted: `${fill} ${text} \u001b[0m` };
  const cap = (glyph) => `${sgr(ROLES[background], paint.depth)}${glyph}\u001b[0m`;
  return { plain: `${text}`, painted: `${cap('')}${fill}${text}\u001b[0m${cap('')}` };
}

function blockBar(percent, cells, glyphs) {
  const [full, empty, partials] = glyphs.bar;
  const fill = fillOf(percent, cells, partials.length - 1);
  return {
    filled: full.repeat(fill.full),
    partial: fill.partial ? partials[fill.partial.glyph] : '',
    shade: fill.partial?.shade ?? 1,
    empty: empty.repeat(cells - fill.full - (fill.partial ? 1 : 0)),
  };
}

// Automatic handoff needs Grok's context percent, which only the status line receives. Nothing is
// written unless the user turned the feature on and Grok reported a percent.
function recordContextForHandoff(status) {
  const sessionId = status?.session_id;
  const percent = status?.context_window?.used_percentage;
  if (typeof sessionId !== 'string' || sessionId === '' || typeof percent !== 'number' || !Number.isFinite(percent)) return;
  if (typeof status.cwd !== 'string' || !isAbsolute(status.cwd)) return;
  const dirs = [status.workspace?.repo_root, status.workspace?.current_dir, status.cwd];
  if (!resolveAutoHandoff({ env: process.env, dirs }).active) return;
  writeContextRecord({
    env: process.env,
    sessionId,
    cwd: status.cwd,
    usedPercentage: percent,
    autoCompactThresholdPercent: status.context_window.auto_compact_threshold_percent,
  });
}

function statusDirs(status) {
  return [status?.workspace?.repo_root, status?.workspace?.current_dir, status?.cwd];
}

// The passive hooks keep the session ledger under the workspace root Grok gives them, which the status
// input names as one of these folders. Only a regular file is read, and only its end.
function readLedgerTail(status) {
  const sessionId = status?.session_id;
  if (typeof sessionId !== 'string' || sessionId === '' || sessionId.length > 512) return null;
  const name = `${createHash('sha256').update(sessionId).digest('hex').slice(0, 32)}.jsonl`;
  for (const directory of statusDirs(status)) {
    if (typeof directory !== 'string' || !isAbsolute(directory)) continue;
    let descriptor;
    try {
      descriptor = openSync(join(realpathSync.native(directory), '.grok', 'litgrok', 'session-ledger', name), constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    } catch {
      continue;
    }
    try {
      const file = fstatSync(descriptor);
      if (!file.isFile()) return null;
      const length = Math.min(file.size, LEDGER_TAIL_BYTES);
      const buffer = Buffer.alloc(length);
      let text = buffer.subarray(0, readSync(descriptor, buffer, 0, length, file.size - length)).toString('utf8');
      // A read that starts mid-file drops its first, partial line.
      if (length < file.size) text = text.slice(text.indexOf('\n') + 1 || text.length);
      return text.split('\n').flatMap((line) => {
        try {
          const record = JSON.parse(line);
          return record?.schema === RECORD_SCHEMA && record.sessionId === sessionId && Number.isFinite(Date.parse(record.recordedAt)) ? [record] : [];
        } catch {
          return [];
        }
      });
    } catch {
      return null;
    } finally {
      closeSync(descriptor);
    }
  }
  return null;
}

// The hooks keep the session's workflow snapshot beside its ledger, in the same folders.
function readWorkflow(status) {
  const sessionId = status?.session_id;
  if (typeof sessionId !== 'string' || sessionId === '' || sessionId.length > 512) return null;
  const name = `${createHash('sha256').update(sessionId).digest('hex').slice(0, 32)}.workflow.json`;
  for (const directory of statusDirs(status)) {
    if (typeof directory !== 'string' || !isAbsolute(directory)) continue;
    let root;
    try {
      root = realpathSync.native(directory);
    } catch {
      continue;
    }
    const state = readWorkflowState(join(root, '.grok', 'litgrok', 'session-ledger', name), sessionId);
    if (state) return state;
  }
  return null;
}

// What the ledger says about the current turn: it starts at the prompt Grok names, or the latest one.
// A turn whose start is not in the tail is unknown, so nothing is counted.
function turnActivity(records, promptId) {
  if (!records) return null;
  const prompts = records.flatMap((record, index) => (record.event === 'UserPromptSubmit' ? [index] : []));
  const matching = typeof promptId === 'string' ? prompts.filter((index) => records[index].promptId === promptId) : [];
  const start = (matching.length > 0 ? matching : prompts).at(-1);
  if (start === undefined) return null;
  const turn = records.slice(start + 1);
  // A helper can go on into the next turn. Without an id its end may never be known, so then only this turn's own count.
  const helpers = [...openHelpers(records).filter(({ id }) => id !== undefined), ...openHelpers(turn).filter(({ id }) => id === undefined)];
  const held = (record) => record.signal === 'plan-gate-block' || record.signal === 'skill-plan-check' || record.signal === 'auto-handoff-directive'
    || (record.signal === 'auto-handoff-reload' && record.outcome === 'loaded');
  // A stopped turn can be recorded after the next prompt: then it is not this turn that ended.
  const late = (record) => record.event === 'StopCancelled' && record.promptId !== undefined
    && prompts.some((index) => index < start && records[index].promptId === record.promptId);
  // A subagent that stops after the main turn's Stop does not reopen the turn, and its own Stop (marked by the
  // recorder) does not end it.
  const last = turn.filter((record) => record.event !== 'SubagentStart' && record.event !== 'SubagentStop' && record.subagent !== true && !late(record)).at(-1);
  const failed = last?.event === 'StopFailure';
  const cancelled = last?.event === 'StopCancelled';
  const ended = (last?.event === 'Stop' && !held(last)) || failed || cancelled;
  // A call is in flight while its PreToolUse is the turn's newest tool record. Parallel calls can hide
  // one that is still running; that shows less, never a finished call as running.
  const lastTool = turn.filter((record) => record.event === 'PreToolUse' || TOOL_EVENTS.has(record.event)).at(-1);
  const liveStart = Date.parse(lastTool?.recordedAt);
  return {
    live: !ended && lastTool?.event === 'PreToolUse' && typeof lastTool.tool?.name === 'string' && Number.isFinite(liveStart)
      ? { name: lastTool.tool.name, startedAt: liveStart }
      : null,
    startedAt: Date.parse(records[start].recordedAt),
    lastAt: Date.parse((turn.at(-1) ?? records[start]).recordedAt),
    endedAt: ended ? Date.parse(last.recordedAt) : null,
    failed,
    cancelled,
    // A file edit also leaves a PostToolUse record that carries a signal (post-tool-use.mjs); it is not a second call.
    tools: turn.filter((record) => TOOL_EVENTS.has(record.event) && !record.signal).length,
    agents: helpers.length,
    planGate: !ended && turn.some((record) => record.signal === 'plan-gate-block'),
    handoffAsked: !ended && turn.some((record) => record.signal === 'auto-handoff-directive'),
    // Steps a start-work run parked this turn, each counted once; they wait for the user once the turn ends.
    parked: ended ? new Set(turn.filter((record) => record.signal === 'start-work-parked').map((record) => record.step)).size : 0,
    quietMs: quietAge(helpers),
  };
}

function quietAge(helpers) {
  const oldest = helpers.map(({ since }) => since).filter((value) => Number.isFinite(value)).sort((left, right) => left - right)[0];
  return oldest === undefined ? 0 : Math.max(0, Date.now() - oldest);
}

// Returns [long, short] warning text, or null. A plan-gate hold comes first, then a handoff request,
// then a context at or near the automatic-handoff percent.
function warningText(status, activity, handoff) {
  if (activity?.planGate) return ['plan gate: save plans/<slug>.md', 'plan gate'];
  if (activity?.handoffAsked) return ['handoff requested', 'handoff'];
  const percent = finitePercent(status?.context_window?.used_percentage);
  if (percent === null || !handoff.active) return null;
  if (percent >= handoff.percent) return [`ctx ${percent}% ≥ handoff at ${handoff.percent}%`, `ctx ${percent}%≥${handoff.percent}%`];
  if (percent >= handoff.percent - HANDOFF_NEAR_POINTS) return [`ctx ${percent}% → handoff at ${handoff.percent}%`, `ctx ${percent}%→${handoff.percent}%`];
  return null;
}

// Whether a turn runs and since when. Grok's turn field decides when Grok sends one. Grok Build 1.0.13
// sends none and, during a turn, re-runs the command with the payload of the last state change; then a
// turn runs while the ledger's newest prompt has nothing that ended it and the ledger heard from it
// recently. A cancel that an older Grok does not tell of shows as running until the ledger has been quiet that long.
function turnState(status, activity, now) {
  if (status !== null && typeof status === 'object' && Object.hasOwn(status, 'turn')) {
    const started = status.turn?.started_at_ms;
    const running = typeof started === 'number' && Number.isFinite(started) && started > 0;
    return { running, startedAt: running && started <= now + CLOCK_SKEW_MS ? started : null };
  }
  const running = activity !== null && activity.endedAt === null && Number.isFinite(activity.startedAt)
    && activity.startedAt <= now + CLOCK_SKEW_MS && now - activity.lastAt <= LEDGER_TURN_QUIET_MS;
  return { running, startedAt: running ? activity.startedAt : null };
}

// running, complete (for twenty seconds after a clean stop) or idle, with the turn's timer.
function phaseOf(now, activity, turn) {
  if (turn.running) return { phase: 'running', timer: turn.startedAt === null ? null : duration(Math.max(0, now - turn.startedAt)) };
  if (activity?.endedAt && !activity.failed && !activity.cancelled && now - activity.endedAt <= COMPLETE_SHOWN_MS && activity.endedAt <= now + CLOCK_SKEW_MS) {
    return { phase: 'complete', timer: duration(Math.max(0, activity.endedAt - activity.startedAt)) };
  }
  return { phase: 'idle', timer: null };
}

// The figures as plain values, for the card's bottom edge.
function figuresOf(status, glyphs, handoff, quiet = '') {
  const cost = status?.cost?.total_cost_usd;
  const branch = plainText(status?.workspace?.branch, '');
  const worktree = plainText(status?.workspace?.git_worktree, '');
  return {
    model: plainText(status?.model?.display_name, plainText(status?.model?.id, 'grok')),
    effort: effortLevel(status?.effort?.level),
    percent: finitePercent(status?.context_window?.used_percentage),
    size: windowSize(status?.context_window?.context_window_size),
    handoff: handoff.invalid ? 'warn' : (handoff.active ? handoff.percent : null),
    restart: chipFor(statusDirs(status), installedVersion()),
    quiet,
    cost: typeof cost === 'number' && Number.isFinite(cost) && cost >= 0.005 ? `$${cost < 100 ? cost.toFixed(2) : Math.round(cost)}` : '',
    branch: branch ? `${clipCells(branch, 32, glyphs.ellipsis)}${worktree ? ` ${glyphs.dot} ${clipCells(worktree, 20, glyphs.ellipsis)}` : ''}` : '',
  };
}

// The figures in the family order: model [effort] │ ctx █▎░ n%/size, then the automatic handoff percent,
// the session's cost and the Git branch, each left out when Grok did not send it.
function figureSegments(status, { glyphs, paint, handoff, round = false, bare = false, quiet = '' }) {
  const model = plainText(status?.model?.display_name, plainText(status?.model?.id, 'grok'));
  const effort = effortLevel(status?.effort?.level);
  const percent = finitePercent(status?.context_window?.used_percentage);
  const size = windowSize(status?.context_window?.context_window_size);
  const accent = (text) => paint.fg(text, 'accent');
  // A narrow row clips the model name and keeps the effort beside it; the narrowest give it up for the gauge.
  const tail = effort ? ` [${effort}]` : '';
  const segments = [segment(`${model}${tail}`, accent, {
    drop: 0.5, clip: 2, minCells: width(tail) + 1, shrink: (cells) => `${clipCells(model, Math.max(1, cells - width(tail)), glyphs.ellipsis)}${tail}`,
  })];
  if (percent === null) {
    segments.push(segment(`ctx ?${size ? `/${size}` : ''}`, accent));
  } else {
    const band = bandOf(percent, handoff.active ? handoff.percent : null);
    const bar = blockBar(percent, 3, glyphs);
    const figure = `${percent}%${size ? `/${size}` : ''}`;
    if (bare) segments.push(segment(`ctx ${figure}`, (text) => paint.fg(text, band)));
    else if (round) segments.push(segment(`ctx ${' '.repeat(5)} ${figure}`, () => `${accent('ctx ')}${gauge(percent, 5, ROLES[band], true)} ${paint.fg(figure, band)}`));
    else segments.push(segment(`ctx ${bar.filled}${bar.partial}${bar.empty} ${figure}`, () => (
      `${accent('ctx ')}${paint.fg(bar.filled, band)}${paint.hue(bar.partial, shadeOf(ROLES[band], bar.shade))}${paint.fg(bar.empty, 'empty')} ${paint.fg(figure, band)}`)));
  }
  if (handoff.invalid) segments.push(segment('handoff ⚠', accent, { drop: 4 }));
  else if (handoff.active) segments.push(segment(`handoff@${handoff.percent}%`, accent, { drop: 4 }));
  const chipText = chipFor(statusDirs(status), installedVersion());
  if (chipText) segments.push(segment(chipText, accent, { drop: 2 }));
  if (quiet) segments.push(segment(`${quiet} · wake it?`, accent, { drop: 2 }));
  const cost = status?.cost?.total_cost_usd;
  // Grok's own row hides a cost under half a cent so it never shows a misleading $0.00.
  if (typeof cost === 'number' && Number.isFinite(cost) && cost >= 0.005) {
    segments.push(segment(`$${cost < 100 ? cost.toFixed(2) : Math.round(cost)}`, accent, { drop: 3 }));
  }
  const branch = plainText(status?.workspace?.branch, '');
  if (branch) {
    const worktree = plainText(status?.workspace?.git_worktree, '');
    segments.push(segment(`${glyphs.git}${clipCells(branch, 32, glyphs.ellipsis)}${worktree ? ` ${glyphs.dot} ${clipCells(worktree, 20, glyphs.ellipsis)}` : ''}`, accent, { drop: 5 }));
  }
  return segments;
}

function brandText(version, glyphs) {
  return `[${glyphs.fire}LIT${version ? ` v${version}` : ''}]`;
}

// The family mark. In truecolor it is a pill on the Tokyo Night brand stops (cyan to red), one background step per
// cell, each letter in its own cell's hue, deep enough for 4.5:1 (dots a little lighter), with a space in place of
// each bracket (the same cells). 256 colours make it bold magenta and 16 colours bold cyan, brackets kept.
function brandSegment(version, glyphs, paint, { round = false, ...options } = {}) {
  const paintBrand = (text) => {
    if (!paint.depth) return text;
    if (paint.depth === 256) return `\u001b[0m\u001b[1m\u001b[38;5;201m${text}\u001b[0m`;
    if (paint.depth === 16) return `\u001b[0m\u001b[1m\u001b[36m${text}\u001b[0m`;
    const cells = [...text.replace(/^\[/u, ' ').replace(/\]$/u, ' ')];
    const fill = (index) => brandStop(cells.length > 1 ? index / (cells.length - 1) : 0);
    // A letter carries its ink and its cell in one escape; a blank or the flame needs no ink, which keeps the row inside
    // Grok's 1024 characters.
    const cell = (value, index) => (/^[\p{L}\p{N}.]$/u.test(value)
      ? `\u001b[38;2;${toneInk(fill(index), value === '.' ? 0.48 : 0.4).join(';')};48;2;${fill(index).join(';')}m${value}`
      : `${sgr(fill(index), 24, true)}${value}`);
    const body = (from, to) => `\u001b[1m${cells.slice(from, to).map((value, at) => cell(value, from + at)).join('')}\u001b[0m`;
    const last = cells.length - 1;
    // Round caps take the two padding cells.
    return round ? `${sgr(fill(0), 24)}\ue0b6\u001b[0m${body(1, last)}${sgr(fill(last), 24)}\ue0b4\u001b[0m` : `\u001b[0m${body(0, last + 1)}`;
  };
  // A narrow row lets the version go before anything else on the mark.
  return segment(brandText(version, glyphs), paintBrand, { ...options, shrink: () => brandText('', glyphs) });
}

// The lit-adhd skill shows under the word its banner uses.
const shownName = (name) => (name === 'lit-adhd' ? 'lit-now' : name);

// The discipline keeps to 24 cells (32 for the longest skill name) so the line stays far below Grok's
// 1024-character cut.
function disciplineName(name, glyphs, cells = Infinity) {
  return clipCells(shownName(name), Math.min(cells, name === 'lit-scientific-visualization' ? 32 : 24), glyphs.ellipsis);
}

// The look registry: a discipline maps to one look, and every route that runs a skill goes through
// the collector's discipline, so bare words, slash commands, skill loads and aliases all select it.
// Grok's one line can only tint and label, so a look is a tint plus a label (the card adds the pill).
const LOOKS = { 'lit-adhd': 'rewind', 'review-work': 'lanes' };
function lookOf(discipline, stage = null) {
  if (typeof discipline === 'string' && Object.hasOwn(LOOKS, discipline)) return LOOKS[discipline];
  if (stage === 'review') return 'lanes';
  return 'plain';
}

// review-work's six lanes. Progress is real only: the test lane follows the workflow test verdict
// and a lane with no report stays dim, never a fake fill.
const REVIEW_LANES = ['behavior', 'test', 'safety', 'integration', 'documentation', 'regression'];
function laneStates(workflow) {
  const verdict = workflow?.test?.verdict;
  return REVIEW_LANES.map((name) => ({
    name,
    state: name === 'test' && (verdict === 'pass' || verdict === 'fail') ? verdict : 'unreported',
  }));
}

// Waiting on the user: a held plan gate (the typed start-work boundary), a live Ask tool call, or steps a start-work
// run parked this turn, once the turn ended.
// The next UserPromptSubmit starts a new turn, so the label stops the moment the user types.
function runWait(input, parked) {
  if (!parked) return null;
  for (const dir of statusDirs(input)) {
    if (typeof dir !== 'string' || !isAbsolute(dir)) continue;
    let run;
    try {
      run = JSON.parse(readFileSync(join(dir, '.grok', 'litgrok', 'start-work', 'run.json'), 'utf8'));
    } catch {
      continue;
    }
    if (typeof run?.plan !== 'string' || run.plan.includes('\0')) continue;
    try {
      const steps = Array.isArray(run.parked) ? run.parked : [];
      return planWait(readFileSync(isAbsolute(run.plan) ? run.plan : join(dir, run.plan), 'utf8'), parked, steps);
    } catch {
      continue;
    }
  }
  return null;
}

function waitingOf(activity) {
  if (!activity) return null;
  if (activity.planGate) return { reason: 'plan gate' };
  if (activity.live?.name === 'ask_user_question') return { reason: 'question' };
  if (activity.parked > 0) {
    if (activity.wait) {
      const label = waitingLabel({ ...activity.wait, parked: activity.parked });
      return { reason: label.replace(/^YOUR TURN · /u, '') };
    }
    return { reason: `${activity.parked} parked · lit approve` };
  }
  return null;
}

// The ignition mark of the one-line row: the pink 🔥 LIT chip, then IGNITED · <discipline> 🔥 in the accent.
// Without colour it reads 🔥 LIT IGNITED · <discipline> 🔥. A narrow row clips the discipline, never the frame.
// While lit-adhd is the discipline the mark keeps its shape but the discipline rides a hue that turns
// (one still rainbow frame when the HUD motion is off): the tint, never a flash.
function ignitionSegment(discipline, glyphs, paint, round, options = {}) {
  const label = glyphs.fire ? `${glyphs.fire} LIT` : 'LIT';
  const brand = chip(label, 'pink', paint, round, '', '');
  const build = (name) => `${brand.plain} IGNITED ${glyphs.dot} ${name}${glyphs.fire ? ` ${glyphs.fire}` : ''}`;
  const frame = width(build(''));
  const ignitionLook = options.look ?? lookOf(discipline);
  if (ignitionLook === 'rewind') {
    // Each cell of the mark past the brand rides its own step round the wheel (one still rainbow
    // frame when the HUD motion is off): the tint, never a flash.
    const motion = hudMotion();
    const when = options.now ?? Date.now();
    const rainbow = (text) => {
      const cells = [...text];
      return paint.hues(cells, (index) => rewindCellRgb(when, motion, index, cells.length));
    };
    return segment(build(disciplineName(discipline, glyphs)), (text) => `${brand.painted}${rainbow(text.slice(brand.plain.length))}`, {
      ...options, minCells: frame + 1, shrink: (cells) => build(disciplineName(discipline, glyphs, Math.max(1, cells - frame))),
    });
  }
  if (ignitionLook === 'lanes') {
    const lanes = options.lanes ?? laneStates(null);
    const reported = lanes.filter((lane) => lane.state !== 'unreported').length;
    const full = build(`REVIEW ${reported}/${lanes.length}`);
    return segment(full, (text) => `${brand.painted}${paint.fg(text.slice(brand.plain.length), 'accent', true)}`, {
      ...options, minCells: frame + 1,
      shrink: (cells) => (cells < width(full) ? clipCells(full, Math.max(1, cells), glyphs.ellipsis) : full),
    });
  }
  return segment(build(disciplineName(discipline, glyphs)), (text) => `${brand.painted}${paint.fg(text.slice(brand.plain.length), 'accent', true)}`, {
    ...options, minCells: frame + 1, shrink: (cells) => build(disciplineName(discipline, glyphs, Math.max(1, cells - frame))),
  });
}

// Joins the figures to a line: `|` after the mark, `│` between the rest, all in the accent.
function figureLeads(figures, glyphs, paint, afterMark) {
  return figures.map((item, index) => {
    const lead = ` ${glyphs.sep} `;
    return { ...item, lead, leadPainted: paint.fg(lead, 'accent'), firstLead: afterMark ? { lead: ' | ', leadPainted: paint.fg(' | ', 'accent') } : null };
  });
}

// One row: the mark, model [effort] │ ctx, the ignition mark while a discipline is active, then the
// handoff percent, cost and branch. It is the whole HUD between workflows and in LITGROK_HUD_LINES=1
// mode. A narrow row gives up the branch, the handoff percent, the cost and the version, then clips the
// model name and last the discipline.
function compactRow({ status, discipline, version, glyphs, paint, round, handoff, maxCells, looks = null, phase = null, narrow = false, quiet = '' }) {
  const [model, context, ...extras] = figureSegments(status, { glyphs, paint, handoff, round, bare: narrow && Boolean(discipline), quiet });
  const figures = [model, context];
  if (discipline && narrow) {
    // Under the card's width the ignition mark does not fit; the skill that is running stays as its bare name, clipped
    // with an ellipsis, and is shortened only after the model has been given up (its clip number is below the model's drop).
    figures.push(segment(`${glyphs.dot} ${disciplineName(discipline, glyphs)}`, (text) => `${paint.fg(text.slice(0, glyphs.dot.length), 'dim')}${paint.fg(text.slice(glyphs.dot.length), 'accent', true)}`, {
      clip: 0.3, minCells: width(glyphs.dot) + 2,
      shrink: (cells) => `${glyphs.dot} ${disciplineName(discipline, glyphs, Math.max(1, cells - width(glyphs.dot) - 1))}`,
    }));
  } else if (discipline) {
    figures.push(looks?.look === 'lanes'
      ? ignitionSegment(discipline, glyphs, paint, round, { clip: 1, lanes: looks.lanes, look: looks.look })
      : ignitionSegment(discipline, glyphs, paint, round, { clip: 1 }));
  }
  figures.push(...extras);
  const left = [brandSegment(version, glyphs, paint, { clip: 3, round }), ...figureLeads(figures, glyphs, paint, true)];
  const right = [];
  if (looks?.waiting) right.push(segment(`YOUR TURN · ${looks.waiting.reason}`, (text) => paint.fg(text, 'yellow', true), {
    drop: 0.6, clip: 3, minCells: width('YOUR TURN'),
    shrink: (cells) => (cells < width(`YOUR TURN · ${looks.waiting.reason}`) ? clipCells('YOUR TURN', Math.max(1, cells), glyphs.ellipsis) : `YOUR TURN · ${looks.waiting.reason}`),
  }));
  if (looks?.burst) right.push(segment(`${glyphs.burst} complete${phase?.timer ? ` ${phase.timer}` : ''}`, (text) => paint.fg(text, 'pink', true), { drop: 1 }));
  if (looks?.finish) right.push(segment(looks.finish, (text) => paint.fg(text, 'pink', true), { drop: 1 }));
  return layoutLine({ left, right, separator: { plain: ' ', painted: ' ' }, rail: { plain: '', painted: '' }, maxCells, ellipsis: glyphs.ellipsis });
}

// The current stage's label: its name, the plan's checked tasks while working, and a tick once the
// stage's turn has ended (for work, only once every task is checked).
function stageLabel(workflow, glyphs) {
  if (workflow.stage === 'done') return `done ${glyphs.tick}`;
  const plan = workflow.plan;
  const counter = workflow.stage === 'work' && plan?.total > 0 ? ` ${plan.done}/${plan.total}` : '';
  const finished = workflow.ended && (workflow.stage !== 'work' || (plan?.total > 0 && plan.done === plan.total));
  return `${workflow.stage}${counter}${finished ? ` ${glyphs.tick}` : ''}`;
}

// The stage map as the family card draws it: interview ✓ ━━ plan ✓ ━━ [work 3/7] ━━ review · ── done ·.
// Stages behind are dim with a tick when the session went through them, the current stage is a chip on the
// accent, the stages ahead are dim with a dot. Rails into a passed or the current stage are accent `━`, the
// rail leaving the current stage is a grey `━` and the rails further on are grey `─`. Interview shows only
// when it happened.
function mapPieces(workflow, { rail, compact }, glyphs) {
  const shown = STAGES.filter((stage) => stage !== 'interview' || workflow.visited.includes('interview') || workflow.stage === 'interview');
  const current = shown.indexOf(workflow.stage);
  const pieces = [];
  shown.forEach((stage, index) => {
    if (index > 0) {
      if (!compact) pieces.push({ text: ' ', role: 'space' });
      for (let cell = 0; cell < rail; cell += 1) {
        const role = index <= current ? 'lit' : index === current + 1 ? 'leaving' : 'ahead';
        pieces.push({ text: role === 'ahead' ? glyphs.unlit : glyphs.lit, role, rail: [index, cell] });
      }
      if (!compact) pieces.push({ text: ' ', role: 'space' });
    }
    if (index === current) pieces.push({ text: stageLabel(workflow, glyphs), role: 'current' });
    else if (index > current) pieces.push({ text: compact ? glyphs.dot : `${stage} ${glyphs.dot}`, role: 'dim' });
    else if (workflow.visited.includes(stage)) pieces.push({ text: compact ? glyphs.tick : `${stage} ${glyphs.tick}`, role: 'dim', behind: true });
    else pieces.push({ text: compact ? glyphs.unlit : stage, role: 'dim' });
  });
  return { pieces, current };
}

// While a turn runs, one pink cell rides the rail into the current stage and moves on at each redraw
// (Grok redraws about every 300 ms during a turn).
function renderMap(workflow, tier, { paint, glyphs, round, running, now }) {
  const { pieces, current } = mapPieces(workflow, tier, glyphs);
  const pill = (text) => chip(text, 'accent', paint, round, '[', ']');
  const plain = pieces.map(({ text, role }) => (role === 'current' ? pill(text).plain : text)).join('');
  if (!paint.depth) return { plain, painted: plain };
  const head = running ? [current > 0 ? current : 1, Math.floor(now / 300) % tier.rail] : null;
  const painted = pieces.map(({ text, role, rail }) => {
    if (role === 'space') return text;
    if (role === 'current') return pill(text).painted;
    if (role === 'dim') return paint.fg(text, 'dim');
    if (head && rail[0] === head[0] && rail[1] === head[1]) return paint.fg(text, 'pink', true);
    return paint.fg(text, role === 'lit' ? 'accent' : 'rail');
  }).join('');
  return { plain, painted };
}

// Narrow rows shorten the rails to two cells and one, then drop the stage names, and last of all keep
// only the current stage.
function mapLine(workflow, context, rail, maxCells) {
  const room = maxCells - width(rail.plain);
  for (const tier of [{ rail: 4 }, { rail: 2 }, { rail: 1 }, { rail: 1, compact: true }]) {
    const map = renderMap(workflow, tier, context);
    if (width(map.plain) <= room && map.painted.length + rail.painted.length <= MAX_LINE_CHARACTERS) return `${rail.painted}${map.painted}`;
  }
  const label = clipCells(stageLabel(workflow, context.glyphs), Math.max(1, room - 2), context.glyphs.ellipsis);
  return `${rail.painted}${chip(label, 'accent', context.paint, context.round, '[', ']').painted}`;
}

function toolLabel(name) {
  return Object.hasOwn(TOOL_LABELS, name) ? TOOL_LABELS[name] : clipCells(plainText(name, 'tool'), 20);
}

// The card's left edge: one accent bar per line, so the lines read as one card.
function railFor(paint, glyphs) {
  if (!paint.depth) return { plain: '', painted: '' };
  return { plain: `${glyphs.rail} `, painted: `${paint.fg(glyphs.rail, 'accent')} ` };
}

// The card's title: the mark, the pink 🔥 LIT chip and the discipline, then at the right edge the turn's
// tool calls and subagents beside its state, as the family card's corner reads (● 1m42s running,
// ✓ complete, ⚠ a warning, idle).
function titleLine({ discipline, version, glyphs, paint, round, phase, warning, activity, maxCells, rail, now, looks = null, fire = false }) {
  const name = discipline ?? 'workflow';
  const look = looks?.look ?? lookOf(discipline);
  const lanes = look === 'lanes' ? (looks?.lanes ?? laneStates(null)) : null;
  const reported = lanes ? lanes.filter((lane) => lane.state !== 'unreported').length : 0;
  // The rewind pill rides the wheel cell by cell, like the ignition mark below. The lanes pill
  // names review-work's six lanes; a lane with a verdict takes its colour, the rest stay dim.
  const nameText = look === 'rewind' ? `✺ REWIND ${disciplineName(name, glyphs)}`
    : lanes ? `REVIEW ${lanes.map((lane) => lane.name).join(' · ')}` : `${glyphs.dot} ${disciplineName(name, glyphs)}`;
  const paintLane = (laneName) => {
    const state = lanes.find((lane) => lane.name === laneName)?.state;
    if (state === 'pass') return paint.fg(laneName, 'green', true);
    if (state === 'fail') return paint.fg(laneName, 'red', true);
    return paint.fg(laneName, 'dim');
  };
  const namePaint = look === 'rewind'
    ? (text) => {
      const motion = hudMotion();
      const when = now ?? Date.now();
      const cells = [...text];
      return paint.hues(cells, (index) => rewindCellRgb(when, motion, index, cells.length));
    }
    : lanes
      ? (text) => {
        const prefix = 'REVIEW ';
        if (!text.startsWith(prefix)) return paint.fg(text, 'accent', true);
        const names = text.slice(prefix.length).split(' · ');
        const painted = names.map((laneName) => (lanes.some((lane) => lane.name === laneName)
          ? paintLane(laneName) : paint.fg(laneName, 'accent', true)));
        return `${paint.fg(prefix, 'accent', true)}${painted.join(paint.fg(' · ', 'dim'))}`;
      }
      : (text) => `${paint.fg(glyphs.dot, 'dim')} ${paint.fg(text.slice(glyphs.dot.length + 1), discipline ? 'accent' : 'dim', Boolean(discipline))}`;
  const shrinkName = lanes
    ? (cells) => {
      const short = `REVIEW ${reported}/${lanes.length}`;
      return cells < width(nameText) ? clipCells(short, Math.max(1, cells), glyphs.ellipsis) : nameText;
    }
    : (cells) => `${glyphs.dot} ${disciplineName(name, glyphs, Math.max(1, cells - width(glyphs.dot) - 1))}`;
  // The bracket mark is the one badge of the unframed rows; the name follows it after the `|`.
  const left = [
    brandSegment(version, glyphs, paint, { clip: 3, round }),
    segment(nameText, namePaint, {
      clip: 0.5, minCells: lanes ? width(`REVIEW ${reported}/${lanes.length}`) : width(glyphs.dot) + 2, shrink: shrinkName,
      lead: ' | ', leadPainted: paint.fg(' | ', 'accent'),
    }),
  ];
  const right = [];
  // Subagents can outlive the main turn, so their count shows in every phase until the last one stops.
  if (activity) {
    const parts = activity.tools > 0 && phase.phase !== 'idle' ? [glyphs.tools(activity.tools)] : [];
    if (activity.agents > 0) parts.push(glyphs.agents(activity.agents));
    if (parts.length > 0) right.push(segment(parts.join(` ${glyphs.dot} `), (text) => paint.fg(text, 'dim'), { drop: 4 }));
  }
  if (looks?.waiting) right.push(segment(`YOUR TURN · ${looks.waiting.reason}`, (text) => paint.fg(text, 'yellow', true), {
    drop: 0.6, clip: 3, minCells: width('YOUR TURN'),
    shrink: (cells) => (cells < width(`YOUR TURN · ${looks.waiting.reason}`) ? clipCells('YOUR TURN', Math.max(1, cells), glyphs.ellipsis) : `YOUR TURN · ${looks.waiting.reason}`),
  }));
  else if (warning) right.push(segment(`${glyphs.warn} ${warning[1]}`, (text) => paint.fg(text, 'yellow', true), { drop: 1 }));
  if (phase.phase === 'running') right.push(segment(`${glyphs.run} ${phase.timer ? `${glyphs.timer}${phase.timer}` : (fire && !looks?.waiting && look !== 'rewind' && fireWord(now, 'running'.length)?.toLowerCase()) || 'running'}`, (text) => paint.fg(text, 'accent', true), { drop: 2 }));
  else if (phase.phase === 'complete') {
    if (looks?.burst) right.push(segment(`${glyphs.burst} complete ${phase.timer}`, (text) => paint.fg(text, 'pink', true), { drop: 2 }));
    else right.push(segment(`${glyphs.tick} complete ${phase.timer}`, (text) => paint.fg(text, 'green', true), { drop: 2 }));
  } else if (!warning && !looks?.waiting) right.push(segment('idle', (text) => paint.fg(text, 'dim'), { drop: 2 }));
  return layoutLine({ left, right, separator: { plain: ' ', painted: ' ' }, rail, maxCells, ellipsis: glyphs.ellipsis });
}

// The detail line: checked plan tasks with the next one, the last test verdict and the long form of a
// warning on the left; the tool in flight with its clock on the right.
function detailLine({ workflow, live, warning, glyphs, paint, now, maxCells, rail, round = false }) {
  const left = [];
  const plan = workflow?.plan;
  if (plan?.total > 0) {
    const cells = round ? Math.max(4, Math.min(plan.total, 10)) : Math.min(plan.total, 10);
    const filled = Math.round((plan.done / plan.total) * cells);
    const bar = `${glyphs.full.repeat(filled)}${glyphs.empty.repeat(cells - filled)}`;
    left.push(segment(`task ${plan.done}/${plan.total} ${bar}`, () => `${paint.fg('task ', 'dim')}${paint.fg(`${plan.done}/${plan.total}`, 'accent', true)} ${round ? gauge((plan.done / plan.total) * 100, cells, ROLES.accent, true) : `${paint.fg(glyphs.full.repeat(filled), 'accent')}${paint.fg(glyphs.empty.repeat(cells - filled), 'empty')}`}`));
    if (typeof plan.next === 'string' && plan.next && plan.done < plan.total) {
      const lead = `next ${glyphs.next} `;
      const title = plainText(plan.next, '');
      left.push(segment(`${lead}${title}`, (text) => `${paint.fg(lead, 'dim')}${paint.fg(text.slice(lead.length), 'accent')}`, {
        drop: 5, clip: 6, minCells: width(lead) + 8, shrink: (cells) => `${lead}${clipCells(title, cells - width(lead), glyphs.ellipsis)}`,
      }));
    }
  }
  if (workflow?.test) {
    const pass = workflow.test.verdict === 'pass';
    left.push(segment(`tests ${pass ? glyphs.tick : glyphs.cross}${workflow.test.count === undefined ? '' : ` ${workflow.test.count}`}`, (text) => paint.fg(text, pass ? 'green' : 'red', true), { drop: 3 }));
  }
  if (warning) left.push(segment(`${glyphs.warn} ${warning[0]}`, (text) => paint.fg(text, 'yellow', true), { drop: 2 }));
  const right = [];
  if (live) {
    const spinner = glyphs.spinner[Math.floor(now / 100) % glyphs.spinner.length];
    // Alone on the line, the tool in flight sits by the elbow rather than across the row.
    (left.length > 0 ? right : left).push(segment(`${spinner} ${toolLabel(live.name)} ${clock(now - live.startedAt)}`, (text) => paint.fg(text, 'accent', true), { drop: 1 }));
  }
  if (left.length === 0 && right.length === 0) return null;
  const elbow = { plain: `${rail.plain}${glyphs.elbow} `, painted: `${rail.painted}${paint.fg(`${glyphs.elbow} `, 'dim')}` };
  return layoutLine({ left, right, separator: { plain: ` ${glyphs.dot} `, painted: paint.fg(` ${glyphs.dot} `, 'dim') }, rail: elbow, maxCells, ellipsis: glyphs.ellipsis });
}

// One row per other session of this workspace: `● start-work · w2B:p2 running`. The name clips first;
// the state word stays.
function otherSessionLine(row, { glyphs, paint, maxCells, rail }) {
  const mark = row.state === 'running' ? glyphs.run : row.state === 'done' ? glyphs.tick : glyphs.dot;
  const role = row.state === 'running' ? 'accent' : row.state === 'done' ? 'green' : 'dim';
  const name = row.pane ? `${plainText(row.label, 'session')} ${glyphs.dot} ${row.pane}` : plainText(row.label, 'session');
  const text = mark ? `${mark} ${name}` : name;
  const lead = mark ? `${mark} ` : '';
  return layoutLine({
    left: [
      segment(text, (value) => paint.fg(value, role, row.state !== 'idle'), {
        clip: 1, minCells: width(lead) + 1, shrink: (cells) => `${lead}${clipCells(name, Math.max(1, cells - width(lead)), glyphs.ellipsis)}`,
      }),
      segment(row.state, (value) => paint.fg(value, role)),
    ],
    separator: { plain: ' ', painted: ' ' },
    rail,
    maxCells,
    ellipsis: glyphs.ellipsis,
  });
}

// The nine skills that make files are LitFamily extensions now. Grok Build ignores a SessionStart hook's stdout, so
// the status row is where a session can say so: one row for the whole first session an installed copy sees, then
// never again. The marker sits beside the install manifest and keeps a hash of that session's id, not the id. It
// stays out of .grok/litgrok/: in a user install that folder is ~/.grok/litgrok/, whose presence makes the
// auto-handoff command count the home folder as a project root.
const EXTENSIONS_NOTICE = 'litfamily-extensions-v1';

function extensionsNoticeSession(sessionId) {
  if (!installedVersion() || typeof sessionId !== 'string' || sessionId === '' || sessionId.length > 512) return false;
  const marker = join(dirname(dirname(fileURLToPath(import.meta.url))), '.litgrok-extensions-notice.json');
  const session = createHash('sha256').update(sessionId).digest('hex').slice(0, 32);
  const noFollow = constants.O_NOFOLLOW ?? 0;
  let descriptor;
  try {
    descriptor = openSync(marker, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600);
    writeSync(descriptor, `${JSON.stringify({ notice: EXTENSIONS_NOTICE, session })}\n`);
    return true;
  } catch (error) {
    if (error?.code !== 'EEXIST') return false;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
  try {
    descriptor = openSync(marker, constants.O_RDONLY | noFollow);
    const status = fstatSync(descriptor);
    if (!status.isFile() || status.size > 1024) return false;
    const buffer = Buffer.alloc(status.size);
    const read = readSync(descriptor, buffer, 0, status.size, 0);
    const record = JSON.parse(buffer.subarray(0, read).toString('utf8'));
    return record?.notice === EXTENSIONS_NOTICE && record.session === session;
  } catch {
    return false;
  } finally {
    if (descriptor !== undefined) closeSync(descriptor);
  }
}

function extensionsSegments(paint) {
  return [
    segment('LitFamily extensions', (text) => paint.fg(text, 'accent', true)),
    segment('github.com/wjgoarxiv/wjgoarxiv-skills', (text) => paint.fg(text, 'accent')),
    segment('litgrok extensions install <skill>', (text) => paint.fg(text, 'accent'), { drop: 1 }),
    segment('decks, documents, sheets, figures, design and video covers install beside LitGrok', (text) => paint.fg(text, 'dim'), { drop: 2 }),
  ];
}

function extensionsLine({ glyphs, paint, maxCells, rail }) {
  return layoutLine({
    left: extensionsSegments(paint),
    separator: { plain: ` ${glyphs.dot} `, painted: ` ${paint.fg(glyphs.dot, 'dim')} ` },
    rail,
    maxCells,
    ellipsis: glyphs.ellipsis,
  });
}

function figuresLine({ status, glyphs, paint, handoff, maxCells, rail, round, quiet = '' }) {
  return layoutLine({
    left: figureLeads(figureSegments(status, { glyphs, paint, handoff, round, quiet }), glyphs, paint, false),
    separator: { plain: ' ', painted: ' ' },
    rail,
    maxCells,
    ellipsis: glyphs.ellipsis,
  });
}

// The truecolor finish of a laid-out line: the same cells in other colours. It comes after the layout, so no word, row or column moves, and a step
// that would push the line past Grok's cut is left out.
function finishLine(line, { glyphs, edge }) {
  const fits = (next) => (next.length <= MAX_LINE_CHARACTERS ? next : line);
  for (const [role, [from, to]] of Object.entries(CHIP_STOPS)) {
    const fill = `${sgr(ROLES[role], 24, true)}${sgr(ROLES.ink, 24)}\u001b[1m`;
    const start = line.indexOf(fill);
    if (start < 0) continue;
    const end = line.indexOf('\u001b[0m', start);
    const cells = [...line.slice(start + fill.length, end)];
    const step = (index) => Math.floor((index / cells.length) * CHIP_STEPS);
    const body = cells.map((cell, index) => (index > 0 && step(index) === step(index - 1)
      ? cell : `${sgr(blend(from, to, step(index) / (CHIP_STEPS - 1)), 24, true)}${cell}`)).join('');
    const cap = (text, rgb) => text.replace(sgr(ROLES[role], 24), sgr(rgb, 24));
    const before = line.slice(0, start);
    const open = `${sgr(ROLES[role], 24)}\ue0b6\u001b[0m`;
    const head = before.endsWith(open) ? `${before.slice(0, -open.length)}${cap(open, from)}` : before;
    const rest = line.slice(end);
    const close = `\u001b[0m${sgr(ROLES[role], 24)}\ue0b4`;
    line = fits(`${head}${sgr(ROLES.ink, 24)}\u001b[1m${body}${rest.startsWith(close) ? `${cap(close, to)}${rest.slice(close.length)}` : rest}`);
  }
  const plainEdge = `${sgr(ROLES.accent, 24)}${glyphs.rail}`;
  return line.startsWith(plainEdge) ? fits(`${sgr(edge, 24)}${line.slice(plainEdge.length - glyphs.rail.length)}`) : line;
}

// A terminal that names a light background (COLORFGBG ends in 7 or 15) keeps the rows as they were.
function lightBackground(env = process.env) {
  return /(?:^|;)(?:7|15)$/u.test(env.COLORFGBG ?? '');
}

// The finished rows with the sunset in the cells they leave free. It stays away from a finished turn and stands
// above the extensions row, and moves only while a turn runs with the motion full.
function dressed(lines, { glyphs, running, now, maxCells, scene, notice, waiting, rewind }) {
  const out = lines.map((line, row) => {
    const share = lines.length > 1 ? (row / (lines.length - 1)) * 2 : 0;
    const edge = share < 1 ? blend(ROLES.pink, VIOLET, share) : blend(VIOLET, ROLES.accent, share - 1);
    return finishLine(line, { glyphs, edge: running ? edge : blend(edge, FAINT_EDGE, 0.45) });
  });
  if (!scene) return out;
  const seconds = running && hudMotion() === 'full' ? now / 1000 : null;
  const under = Math.min(MAX_LINES, out.length - (notice ? 1 : 0));
  const shown = paintSunset(out.slice(0, under), {
    maxCells, cellWidth, seconds, dim: !running, amber: waiting,
    rainbow: rewind ? (cell, cells) => rewindCellRgb(now, seconds === null ? 'off' : 'full', cell, cells) : null,
  });
  return [...shown, ...out.slice(under)];
}

// The framed card is composed in 24-bit values; on a 256-colour terminal the finished lines are mapped to the
// nearest 256-colour cells, so the card, frame, sun, badge and bars are the same, only the colour values differ.
let quantize = false;
function render(input) {
  quantize = false;
  const lines = renderCard(input);
  return quantize ? lines.map(toPalette256) : lines;
}

function renderCard(input) {
  try {
    recordContextForHandoff(input);
  } catch {
    // The row must always render; a failed record only means this refresh adds nothing for the handoff.
  }
  const cwd = typeof input?.cwd === 'string' ? input.cwd : '';
  let record = null;
  try {
    record = readHudRecord(input?.session_id, cwd);
  } catch {
    record = null;
  }
  const discipline = record?.discipline ?? null;
  const depth = hudDepth(process.env, readHudSettings().depth);
  const glyphSetting = process.env.LITGROK_HUD_GLYPHS;
  const glyphs = Object.hasOwn(GLYPHS, glyphSetting ?? '') ? GLYPHS[glyphSetting] : GLYPHS.basic;
  // The frame is drawn in truecolor and in 256 colours on a dark background; 16 colours, no colour, the ascii glyphs and a
  // light background keep the unframed rows.
  // Terminal.app's default profile is light and 256-only, and it names no background: a recorded 256 keeps the plain rows
  // there unless the user forced a depth (an opt-in) or a COLORFGBG says the background is dark.
  const plainTerminal = plainOnAppleTerminal(process.env, depth);
  const framed = (depth === 24 || depth === 256) && glyphs !== GLYPHS.ascii && !lightBackground() && !plainTerminal;
  quantize = framed && depth === 256;
  const paint = painter(quantize ? 24 : depth);
  // Round caps belong to truecolor on a dark background; everything else keeps one square form.
  const round = framed && depth === 24 && drawsRoundCaps(process.env, () => rememberedIconFont(() => hasIconFont(), process.env, Date.now(), readHudSettings().fontCheckedAt));
  // Grok sets COLUMNS to the width of the row; without it the row keeps to 79 cells.
  const columns = Number.parseInt(process.env.COLUMNS ?? '', 10);
  const maxCells = Number.isFinite(columns) && columns >= 20 ? Math.min(columns, 1000) - 1 : 79;
  let handoff = { active: false, percent: null };
  try {
    handoff = resolveAutoHandoff({ env: process.env, dirs: statusDirs(input) });
  } catch {
    handoff = { active: false, percent: null };
  }
  const version = installedVersion();
  const now = Date.now();
  const shared = { status: input, discipline, version, glyphs, paint, round, handoff, maxCells, now, fire: savedSetting(process.env, 'spinner') !== 'off' };
  let activity = null;
  try {
    activity = turnActivity(readLedgerTail(input), input?.prompt_id);
  } catch {
    activity = null;
  }
  let workflow = null;
  try {
    workflow = readWorkflow(input);
  } catch {
    workflow = null;
  }
  const turn = turnState(input, activity, now);
  const phase = phaseOf(now, activity, turn);
  if (activity) activity.wait = runWait(input, activity.parked);
  const quiet = quietLabel(activity?.quietMs);
  shared.quiet = quiet;
  const notify = savedSetting(process.env, 'notify');
  const finishNote = phase.phase === 'complete' && activity?.endedAt && activity.startedAt
    && activity.endedAt - activity.startedAt >= 180000 && (notify === 'finish' || notify === 'finish+sound') ? 'finished' : '';
  const looks = {
    look: lookOf(discipline, workflow?.stage ?? null),
    lanes: laneStates(workflow),
    waiting: waitingOf(activity),
    burst: phase.phase === 'complete' && workflow?.stage === 'done',
    finish: finishNote,
  };
  const finish = (lines, notice = false) => (!framed ? lines : dressed(lines, {
    glyphs, running: turn.running, now, maxCells,
    scene: phase.phase !== 'complete', notice, waiting: Boolean(looks.waiting), rewind: looks.look === 'rewind',
  }));
  if (process.env.LITGROK_HUD_LINES === '1') return finish([compactRow({ ...shared, looks, phase })]);
  let others = [];
  try {
    others = readOtherSessions(statusDirs(input), input?.session_id, now);
  } catch {
    others = [];
  }
  const rail = railFor(paint, glyphs);
  const otherLines = others.map((row) => otherSessionLine(row, { glyphs, paint, maxCells, rail }));
  let notice = false;
  try {
    notice = extensionsNoticeSession(input?.session_id);
  } catch {
    notice = false;
  }
  if (notice) otherLines.push(extensionsLine({ glyphs, paint, maxCells, rail }));
  if (framed) {
    const live = turn.running ? activity?.live ?? null : null;
    const card = cardLines({
      glyphs, round, phase, activity, workflow, live, looks, discipline: shownName(discipline), version, now, maxCells, running: turn.running, motion: hudMotion(), fire: shared.fire,
      warning: warningText(input, activity, handoff), figures: figuresOf(input, glyphs, handoff, quiet),
      others: others.map((row) => ({ ...row, label: plainText(row.label, 'session'), pane: plainText(row.pane, '') })),
      notice: notice ? extensionsSegments(paint) : null,
      mapAt: (tier) => mapPieces(workflow, tier, glyphs),
      next: workflow?.plan && workflow.plan.done < workflow.plan.total ? plainText(workflow.plan.next, '') : '',
      spinner: glyphs.spinner[Math.floor(now / 100) % glyphs.spinner.length], toolName: live ? toolLabel(live.name) : '',
      shownLines: Number.parseInt(process.env.LINES ?? '', 10) || 0,
    });
    if (card) return card;
  }
  // The card shows while a discipline is active or the session has a workflow stage; otherwise the
  // HUD is the single row, with the other sessions' rows under it. Below the card's width (35 cells) the row is
  // the whole HUD: one badge, clipped with an ellipsis, never wider than the terminal.
  const narrow = maxCells + 1 < MIN_CARD_CELLS;
  if ((!discipline && !workflow?.stage) || narrow) return finish([compactRow({ ...shared, looks, phase, narrow }), ...otherLines], notice);
  const warning = warningText(input, activity, handoff);
  const live = turn.running ? activity?.live ?? null : null;
  const lines = [titleLine({ ...shared, phase, warning, activity, rail, looks })];
  if (workflow?.stage) lines.push(mapLine(workflow, { paint, glyphs, round, running: turn.running, now }, rail, maxCells));
  const detail = detailLine({ workflow, live, warning, glyphs, paint, now, maxCells, rail, round });
  if (detail) lines.push(detail);
  lines.push(figuresLine({ ...shared, rail }));
  return finish([...lines, ...otherLines], notice);
}


function runningAsStatusLine() {
  const entry = process.argv[1];
  if (!entry) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(entry)).href;
  } catch {
    return false;
  }
}

if (runningAsStatusLine()) {
  const input = await readInput();
  let lines;
  try {
    lines = render(input);
  } catch {
    // Never a blank row and never a stack trace: the brand alone says the HUD is alive.
    lines = [`[🔥LIT${installedVersion() ? ` v${installedVersion()}` : ''}] | ${plainText(input?.model?.display_name, 'grok')}`];
  }
  process.stdout.write(`${lines.join('\n')}\n`);
}
