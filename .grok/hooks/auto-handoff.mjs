// Automatic handoff settings shared by the `litgrok auto-handoff` command, the status line and the Stop hook.
//
// The feature is OFF until the user turns it on. The percent always comes from the user (command, installer or
// environment); `on` without a number reuses the last value, and there is no built-in default.
// Precedence: environment, then the project file (an explicit off in it wins), then the user default the installer
// saves in the Grok config home (`litgrok-auto-handoff.json`), then OFF.

import { randomUUID } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, isAbsolute, join, resolve } from 'node:path';
import { readNewestContextRecord } from './litgrok-hud-state.mjs';
import { ignoreStateDirectory } from './record-passive-event.mjs';

export const ENABLE_VARIABLE = 'LITGROK_AUTO_HANDOFF';
export const PERCENT_VARIABLE = 'LITGROK_AUTO_HANDOFF_PERCENT';
export const CONFIG_FILE = '.grok/litgrok/auto-handoff.json';
export const USER_FILE = 'litgrok-auto-handoff.json';
const MAX_CONFIG_BYTES = 4096;
const PERCENT_PATTERN = /^[1-9]\d?$/u;
const USAGE = 'Usage: litgrok auto-handoff on [percent]|off|status\n';
// What the host leaves to the user, with the reason; printed by `status` and by `litgrok doctor` (decision D10).
export const HOST_LIMIT = 'a Grok Build hook cannot start a compaction or submit a prompt (PreCompact, PostCompact and SessionStart are passive, and UserPromptSubmit output is discarded), so you run /compact or Grok compacts at its own auto-compact point; during a start-work run or lit-loop goal the automatic handoff lets the run go on and the first turn end after the compaction resumes it once, and after a /compact on an idle session you type continue.';

export function parsePercent(text) {
  return typeof text === 'string' && PERCENT_PATTERN.test(text) ? Number(text) : null;
}

function configPath(directory) {
  return join(directory, ...CONFIG_FILE.split('/'));
}

/** The user default: in the Grok config home (`GROK_HOME`, else `~/.grok`), beside LitGrok's other user settings. */
export function userDefaultFile(env = process.env) {
  const grok = typeof env.GROK_HOME === 'string' && isAbsolute(env.GROK_HOME) ? env.GROK_HOME : join(env.HOME || env.USERPROFILE || homedir(), '.grok');
  return join(grok, USER_FILE);
}

function present(path) {
  try {
    lstatSync(path);
    return true;
  } catch {
    return false;
  }
}

function samePath(left, right) {
  const canonical = (path) => {
    try {
      return realpathSync(path);
    } catch {
      return resolve(path);
    }
  };
  return canonical(left) === canonical(right);
}

// Project hooks run only from a Git project root, and Grok hands its workspace root to the Stop hook and
// the status line. The command picks the nearest Git root from any subfolder; outside Git it uses cwd.
export function projectRoot(cwd) {
  let directory = resolve(cwd);
  for (;;) {
    if (present(join(directory, '.git'))) return { root: directory, git: true };
    const parent = dirname(directory);
    if (parent === directory) return { root: resolve(cwd), git: false };
    directory = parent;
  }
}

// The host decides the workspace root, so say when the chosen folder may not be the one it uses.
function rootNotes({ root, git }, home) {
  const notes = [];
  if (!git) {
    notes.push(`Note: no Git root above ${root}, so this setting belongs to that folder alone. Project hooks need a Git root, and they read this file only when Grok Build starts in that folder.`);
  } else if (home && samePath(root, home)) {
    notes.push(`Note: the Git root here is your home folder (${root}), so this setting applies to Grok Build sessions started in your home folder. For a project inside it, run git init in the project and run this command there.`);
  }
  for (let directory = dirname(root); ; directory = dirname(directory)) {
    // A dotfiles repository at home is not a project root unless LitGrok already keeps state there.
    const homeRepository = home && samePath(directory, home) && !present(join(directory, '.grok', 'litgrok'));
    if (!homeRepository && (present(join(directory, '.git')) || present(join(directory, '.grok', 'litgrok')))) {
      notes.push(`Note: ${directory} above it is also a project root. The hooks read the file under the folder where you start Grok Build: ${configPath(root)} when you start in ${root}, or ${configPath(directory)} when you start in ${directory}. Run this command in the folder where you start Grok Build.`);
      break;
    }
    if (dirname(directory) === directory) break;
  }
  return notes;
}

// Returns { found: false } or { found: true, valid, enabled, percent, reason }.
export function readAutoHandoffFile(directory) {
  return readSettingsFile(configPath(directory));
}

function readSettingsFile(path) {
  let status;
  try {
    status = lstatSync(path);
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return { found: false };
    return { found: true, valid: false, reason: 'cannot be read' };
  }
  if (!status.isFile() || status.isSymbolicLink() || status.size > MAX_CONFIG_BYTES) {
    return { found: true, valid: false, reason: 'is not a small regular file' };
  }
  let value;
  try {
    value = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return { found: true, valid: false, reason: 'is not valid JSON' };
  }
  const plain = value !== null && typeof value === 'object' && !Array.isArray(value);
  const percentOk = plain && (value.percent === null || (Number.isInteger(value.percent) && value.percent >= 1 && value.percent <= 99));
  if (!plain || typeof value.enabled !== 'boolean' || !percentOk) {
    return { found: true, valid: false, reason: 'needs "enabled" as true or false and "percent" as null or a whole number from 1 to 99' };
  }
  return { found: true, valid: true, enabled: value.enabled, percent: value.percent };
}

// Merges the project file, or else the user default, with the environment. The environment wins; any invalid
// value means OFF. A project file that exists decides on its own, so a typed `off` there beats the user default; a
// user default that cannot be used is ignored with a warning.
export function resolveAutoHandoff({ env = process.env, dirs = [] } = {}) {
  const warnings = [];
  let invalid = false;
  let file = { found: false };
  let directory = null;
  for (const candidate of dirs) {
    if (typeof candidate !== 'string' || !isAbsolute(candidate)) continue;
    const read = readAutoHandoffFile(candidate);
    if (!read.found) continue;
    file = read;
    directory = candidate;
    break;
  }
  if (file.found && !file.valid) {
    invalid = true;
    warnings.push(`${CONFIG_FILE} ${file.reason}, so automatic handoff is OFF. Run litgrok auto-handoff on <percent> to rewrite it.`);
  }

  let user = { found: false };
  const userPath = userDefaultFile(env);
  if (!file.found) {
    user = readSettingsFile(userPath);
    if (user.found && !user.valid) {
      warnings.push(`${userPath} ${user.reason}, so it is ignored. Run litgrok install --user --auto-handoff <percent|off> to rewrite it.`);
    }
  }
  const base = file.found && file.valid ? { ...file, from: CONFIG_FILE } : user.found && user.valid ? { ...user, from: userPath } : null;

  let flag;
  const rawFlag = env[ENABLE_VARIABLE];
  if (rawFlag === '1') flag = true;
  else if (rawFlag === '0') flag = false;
  else if (rawFlag !== undefined && rawFlag !== '') {
    invalid = true;
    warnings.push(`${ENABLE_VARIABLE} must be 1 or 0, so automatic handoff is OFF.`);
  }

  let envPercent = null;
  const rawPercent = env[PERCENT_VARIABLE];
  if (rawPercent !== undefined && rawPercent !== '') {
    envPercent = parsePercent(rawPercent);
    if (envPercent === null) {
      invalid = true;
      warnings.push(`${PERCENT_VARIABLE} must be a whole number from 1 to 99, so automatic handoff is OFF.`);
    }
  }

  const filePercent = base ? base.percent : null;
  const percent = envPercent ?? filePercent;
  const enabled = !invalid && (flag ?? (base ? base.enabled : false));
  if (enabled && percent === null) {
    warnings.push('Automatic handoff is ON but no percent is set, so nothing happens. Run litgrok auto-handoff on <percent>.');
  }
  return {
    enabled,
    percent,
    filePercent,
    directory,
    userDefault: base !== null && base.from === userPath,
    userFile: userPath,
    active: enabled && percent !== null,
    invalid,
    warnings,
    source: {
      enable: flag !== undefined ? ENABLE_VARIABLE : (base ? base.from : 'default'),
      percent: envPercent !== null ? PERCENT_VARIABLE : (filePercent !== null ? base.from : 'unset'),
      envOverridesFile: flag !== undefined && base !== null && base.enabled !== flag,
    },
  };
}

function ensureDirectory(path) {
  try {
    mkdirSync(path);
  } catch (error) {
    if (error?.code !== 'EEXIST') throw error;
  }
  const status = lstatSync(path);
  if (!status.isDirectory() || status.isSymbolicLink()) {
    const refusal = new Error(`Refusing a symbolic link or non-directory at ${path}`);
    refusal.code = 'AUTO_HANDOFF_PATH_UNSAFE';
    throw refusal;
  }
}

export function writeAutoHandoffFile(directory, settings) {
  ensureDirectory(join(directory, '.grok'));
  ensureDirectory(join(directory, '.grok', 'litgrok'));
  ignoreStateDirectory(join(directory, '.grok', 'litgrok'));
  writeSettingsFile(configPath(directory), settings);
}

/** The user default file as the installer reads it back: { found: false } or { found, valid, enabled, percent, reason }. */
export function readUserAutoHandoff(env) {
  return readSettingsFile(userDefaultFile(env));
}

// The installer's choice, saved as the user default. Refuses a symbolic link or a non-file in the way.
export function writeUserAutoHandoff(env, settings) {
  const target = userDefaultFile(env);
  mkdirSync(dirname(target), { recursive: true });
  ensureDirectory(dirname(target));
  writeSettingsFile(target, settings);
  return target;
}

/** Removes the user default when the installer removes the user's other LitGrok settings. A link or foreign file stays. */
export function removeUserAutoHandoff(env) {
  const target = userDefaultFile(env);
  try {
    const status = lstatSync(target);
    if (!status.isFile() || status.isSymbolicLink()) return false;
    unlinkSync(target);
    return true;
  } catch (error) {
    if (error?.code === 'ENOENT' || error?.code === 'ENOTDIR') return false;
    throw error;
  }
}

function writeSettingsFile(target, settings) {
  try {
    const existing = lstatSync(target);
    if (!existing.isFile() || existing.isSymbolicLink()) {
      const refusal = new Error(`Refusing a symbolic link or non-file at ${target}`);
      refusal.code = 'AUTO_HANDOFF_PATH_UNSAFE';
      throw refusal;
    }
  } catch (error) {
    if (error?.code !== 'ENOENT') throw error;
  }
  const temporary = join(dirname(target), `.auto-handoff-${randomUUID()}.tmp`);
  try {
    writeFileSync(temporary, `${JSON.stringify({ enabled: settings.enabled, percent: settings.percent })}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(temporary, target);
  } finally {
    try {
      unlinkSync(temporary);
    } catch (error) {
      if (error?.code !== 'ENOENT') throw error;
    }
  }
}

/** Grok's own auto-compact percent as the status line last reported it, or null. */
export function hostCompactPercent(env) {
  return readNewestContextRecord(env)?.autoCompactThresholdPercent ?? null;
}

function hostWarning(percent, env) {
  const host = hostCompactPercent(env);
  if (host === null) return { host, warning: null };
  const warning = percent !== null && percent >= host
    ? `Warning: ${percent} percent is at or above Grok's own auto-compact point of ${host} percent, so Grok compacts first and the handoff may not be written in time. Choose a lower percent.`
    : null;
  return { host, warning };
}

function describe(resolved, env) {
  const lines = [];
  lines.push(resolved.enabled && resolved.percent !== null
    ? `Automatic handoff: ON at ${resolved.percent} percent`
    : 'Automatic handoff: OFF');
  lines.push(`Set by: ${resolved.source.enable === 'default' ? 'nothing yet (OFF is the default)' : `${resolved.source.enable}${resolved.userDefault ? ' (your user default)' : ''}`}`);
  lines.push(`Percent: ${resolved.percent === null ? 'not set' : `${resolved.percent}, from ${resolved.source.percent}`}`);
  if (resolved.source.envOverridesFile) lines.push(`${ENABLE_VARIABLE} in this environment overrides ${CONFIG_FILE}.`);
  const { host, warning } = hostWarning(resolved.percent, env);
  lines.push(host === null
    ? "Grok's own auto-compact point: not reported yet (the status line reports it while automatic handoff is ON; Grok's documented default is 85 percent)"
    : `Grok's own auto-compact point: ${host} percent (reported by the status line)`);
  lines.push('It needs the LitGrok status line (litgrok install --user --status-line) to see how full the context is. Without it, nothing happens.');
  lines.push(`Compaction and resume: ${HOST_LIMIT}`);
  for (const text of resolved.warnings) lines.push(`Warning: ${text}`);
  if (warning) lines.push(warning);
  return lines;
}

/** One line for `litgrok doctor`: the setting and where it comes from, or null while nothing sets it. */
export function doctorLine({ env = process.env, cwd = process.cwd() } = {}) {
  const resolved = resolveAutoHandoff({ env, dirs: [projectRoot(cwd).root] });
  if (resolved.source.enable === 'default' && resolved.warnings.length === 0) return null;
  const state = resolved.active ? `${resolved.percent}% (set by ${resolved.source.enable}${resolved.source.percent !== resolved.source.enable ? `, percent from ${resolved.source.percent}` : ''})` : `off (set by ${resolved.source.enable})`;
  return `AUTO_HANDOFF: ${state}${resolved.warnings.map((text) => `; ${text}`).join('')}`;
}

export async function runAutoHandoff(args, { env = process.env, stdout = process.stdout, stderr = process.stderr, cwd = process.cwd() } = {}) {
  const [action, value, ...rest] = args;
  const fail = (text) => {
    stderr.write(`${text}\n`);
    return 1;
  };
  if (rest.length > 0 || !['on', 'off', 'status'].includes(action) || (action !== 'on' && value !== undefined)) {
    stderr.write(USAGE);
    return 1;
  }

  const located = projectRoot(cwd);
  const { root } = located;
  const notes = rootNotes(located, env.HOME || env.USERPROFILE || null);
  const file = `Project file: ${configPath(root)}`;
  const resolved = resolveAutoHandoff({ env, dirs: [root] });
  if (action === 'status') {
    stdout.write(`${[...describe(resolved, env), file, `User default file: ${resolved.userFile}`, ...notes].join('\n')}\n`);
    return 0;
  }

  const stored = readAutoHandoffFile(root);
  const previous = stored.found && stored.valid ? stored.percent : null;
  let next;
  if (action === 'off') {
    next = { enabled: false, percent: previous };
  } else if (value !== undefined) {
    const percent = parsePercent(value);
    if (percent === null) return fail(`"${value}" is not a usable percent. Use a whole number between 1 and 99, for example: litgrok auto-handoff on 60`);
    next = { enabled: true, percent };
  } else {
    const percent = previous ?? resolved.percent;
    if (percent === null) return fail('Which percent should trigger the handoff (1-99)? Run: litgrok auto-handoff on <percent>');
    next = { enabled: true, percent };
  }

  try {
    writeAutoHandoffFile(root, next);
  } catch (error) {
    return fail(`litgrok auto-handoff: ${error instanceof Error ? error.message : String(error)}`);
  }

  const after = resolveAutoHandoff({ env, dirs: [root] });
  const lines = [];
  if (action === 'off') {
    lines.push('Automatic handoff is OFF for this project.');
    if (next.percent !== null) lines.push(`${next.percent} percent is remembered for the next "on".`);
  } else {
    lines.push(`Automatic handoff is ON at ${next.percent} percent for this project.`);
    lines.push('When a turn ends with the context at or above that percent, the model is asked to write a handoff and then to tell you to run /compact; during a start-work run or lit-loop goal it writes the handoff and goes on.');
  }
  lines.push(`Saved in ${configPath(root)}`, ...notes);
  if (after.enabled !== next.enabled) lines.push(`Warning: ${ENABLE_VARIABLE} is set in this shell, so sessions started from here stay ${after.enabled ? 'ON' : 'OFF'}.`);
  const { warning } = hostWarning(next.enabled ? next.percent : null, env);
  if (warning) lines.push(warning);
  stdout.write(`${lines.join('\n')}\n`);
  return 0;
}
