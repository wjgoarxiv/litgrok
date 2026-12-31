// Unified LitGrok settings command (C15) plus mark (C08), attribution (C07) and permissionMode (C14).
//
// Reads and writes `~/.grok/litgrok-config.json` atomically without touching `~/.grok/config.toml` or any
// undocumented host keys. Settings that already have dedicated stores (`autonomy` in litgrok-autonomy.json,
// `glyphs` in litgrok-hud.json, `agentFile` in ground-rule.mjs) are bridged transparently.

import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { readHudSettings } from '../.grok/hooks/lit-caps.mjs';
import { readAutonomyMode, writeAutonomyMode } from '../.grok/hooks/start-work-zero-touch.mjs';
import { groundReport, runGround } from './ground-rule.mjs';
import { saveGlyphs } from './round-ends.mjs';

export const PERMISSION_MODES = Object.freeze(['safe', 'balanced', 'yolo']);

export const CONFIG_SCHEMA = Object.freeze({
  autonomy: Object.freeze({ choices: ['zero-touch', 'ask'], defaultValue: 'zero-touch' }),
  receiptGate: Object.freeze({ choices: ['off', 'shadow', 'enforce'], defaultValue: 'shadow' }),
  verifyNudge: Object.freeze({ choices: ['on', 'off'], defaultValue: 'off' }),
  mark: Object.freeze({ choices: ['on', 'meta', 'off'], defaultValue: 'on' }),
  agentFile: Object.freeze({ choices: ['on', 'off'], defaultValue: 'off' }),
  attribution: Object.freeze({ choices: ['keep', 'off'], defaultValue: 'keep' }),
  notify: Object.freeze({ choices: ['off', 'finish', 'finish+sound'], defaultValue: 'off' }),
  glyphs: Object.freeze({ choices: ['auto', 'round', 'square'], defaultValue: 'auto' }),
  motion: Object.freeze({ choices: ['full', 'subtle', 'off'], defaultValue: 'full' }),
  spinner: Object.freeze({ choices: ['on', 'off'], defaultValue: 'on' }),
  look: Object.freeze({ choices: ['on', 'still', 'off'], defaultValue: 'on' }),
  club: Object.freeze({ choices: ['on', 'off'], defaultValue: 'on' }),
  band: Object.freeze({ choices: ['always', 'auto', 'off'], defaultValue: 'always' }),
  autoUpdate: Object.freeze({ choices: ['on', 'off'], defaultValue: 'on' }),
  permissionMode: Object.freeze({ choices: [...PERMISSION_MODES], defaultValue: 'safe' }),
});

export const CONFIG_KEYS = Object.freeze(Object.keys(CONFIG_SCHEMA));

const JSON_STORE_KEYS = new Set([
  'receiptGate', 'verifyNudge', 'mark', 'attribution', 'notify', 'motion', 'spinner', 'look', 'club', 'band', 'autoUpdate', 'permissionMode',
]);

export function configFilePath(env = process.env) {
  return join(env.HOME || env.USERPROFILE || homedir(), '.grok', 'litgrok-config.json');
}

function readJsonStore(env = process.env) {
  const path = configFilePath(env);
  if (!existsSync(path)) return {};
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
    return parsed;
  } catch {
    return null;
  }
}

function writeJsonStore(env, key, value) {
  const path = configFilePath(env);
  const home = env.HOME || env.USERPROFILE || homedir();
  const grokDir = join(home, '.grok');
  const dirStat = lstatSync(grokDir, { throwIfNoEntry: false });
  if (dirStat?.isSymbolicLink() || (dirStat && !dirStat.isDirectory())) {
    throw new Error(`Refusing unsafe settings directory: ${grokDir}`);
  }
  const fileStat = lstatSync(path, { throwIfNoEntry: false });
  if (fileStat?.isSymbolicLink() || (fileStat && !fileStat.isFile())) {
    throw new Error(`Refusing unsafe settings file: ${path}`);
  }
  const current = readJsonStore(env) ?? {};
  const next = { ...current, [key]: value };
  mkdirSync(dirname(path), { recursive: true });
  const staging = join(dirname(path), `.${basename(path)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(staging, `${JSON.stringify(next, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(staging, path);
  } catch (error) {
    try { unlinkSync(staging); } catch { /* ignore */ }
    throw error;
  }
  return path;
}

function readAgentFileState(env) {
  try {
    const report = groundReport(env);
    return /^GROUND: (?:present|on)\b/u.test(report) ? 'on' : 'off';
  } catch {
    return 'off';
  }
}

export function readConfigValue(env = process.env, key) {
  const spec = CONFIG_SCHEMA[key];
  if (!spec) return undefined;
  if (key === 'autonomy') return readAutonomyMode(env);
  if (key === 'glyphs') return readHudSettings(env).glyphs;
  if (key === 'agentFile') return readAgentFileState(env);
  const store = readJsonStore(env);
  if (store === null) return spec.defaultValue;
  const val = store[key];
  return spec.choices.includes(val) ? val : spec.defaultValue;
}

export function readConfigAll(env = process.env) {
  const store = readJsonStore(env);
  if (store === null) return null;
  const result = {};
  for (const key of CONFIG_KEYS) {
    const spec = CONFIG_SCHEMA[key];
    if (key === 'autonomy') result[key] = readAutonomyMode(env);
    else if (key === 'glyphs') result[key] = readHudSettings(env).glyphs;
    else if (key === 'agentFile') result[key] = readAgentFileState(env);
    else {
      const val = store[key];
      result[key] = spec.choices.includes(val) ? val : spec.defaultValue;
    }
  }
  return result;
}

export function readMarkSetting(env = process.env) {
  return readConfigValue(env, 'mark') ?? 'on';
}

export function permissionModeGuidance(mode) {
  if (mode === 'yolo') return 'Grok Build has no persistent permission-mode config key; pass `--yolo` (or your host approval flag) when launching grok.';
  if (mode === 'balanced') return 'Grok Build has no persistent permission-mode config key; approve project hooks with `/hooks-trust` and let start-work guard routine calls.';
  return 'default safe mode; no host permission rules modified.';
}

export function writeConfigValue(env, key, value, context = {}) {
  const spec = CONFIG_SCHEMA[key];
  if (!spec || !spec.choices.includes(value)) {
    throw new Error(`Invalid value "${value}" for ${key}`);
  }
  if (key === 'autonomy') {
    writeAutonomyMode(env, value);
    return null;
  }
  if (key === 'glyphs') {
    const home = env.HOME || env.USERPROFILE || homedir();
    saveGlyphs(env, home, value);
    return null;
  }
  if (key === 'agentFile') {
    const out = [];
    const err = [];
    const code = runGround([value], {
      env,
      cwd: context.cwd ?? process.cwd(),
      stdout: { write: (text) => { out.push(String(text)); return true; } },
      stderr: { write: (text) => { err.push(String(text)); return true; } },
    });
    if (code !== 0) throw new Error(err.join('').trim() || `ground ${value} failed`);
    return out.join('').trim();
  }
  if (JSON_STORE_KEYS.has(key)) {
    writeJsonStore(env, key, value);
    if (key === 'attribution') {
      return 'Grok Build has no documented host attribution key; preference saved in litgrok-config.json (lit-commit omits AI trailers).';
    }
    if (key === 'permissionMode') {
      return permissionModeGuidance(value);
    }
    return null;
  }
  return null;
}

export function runConfigCommand(args, { env = process.env, cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {}) {
  const [key, value, ...rest] = args;
  if (rest.length > 0) {
    stderr.write(`Usage: litgrok config [<key> [<value>]]\nValid keys: ${CONFIG_KEYS.join(', ')}\n`);
    return 64;
  }
  if (key !== undefined && !Object.hasOwn(CONFIG_SCHEMA, key)) {
    stderr.write(`Unknown config key: ${key}\nValid keys: ${CONFIG_KEYS.join(', ')}\n`);
    return 64;
  }
  if (value !== undefined) {
    const spec = CONFIG_SCHEMA[key];
    if (!spec.choices.includes(value)) {
      stderr.write(`Invalid value "${value}" for ${key}. Allowed: ${spec.choices.join(', ')}\n`);
      return 64;
    }
    try {
      const note = writeConfigValue(env, key, value, { cwd });
      stdout.write(`${key.toUpperCase()}: ${value}\n`);
      if (note) stdout.write(`${note}\n`);
      return 0;
    } catch (error) {
      stderr.write(`litgrok config ${key}: ${error instanceof Error ? error.message : String(error)}\n`);
      return 1;
    }
  }
  const all = readConfigAll(env);
  if (all === null) {
    stderr.write(`litgrok config: ${configFilePath(env)} cannot be read as settings; fix or remove it\n`);
    return 1;
  }
  if (key !== undefined) {
    stdout.write(`${key}: ${all[key]} (${CONFIG_SCHEMA[key].choices.join(', ')})\n`);
    return 0;
  }
  const width = Math.max(...CONFIG_KEYS.map((name) => name.length));
  for (const name of CONFIG_KEYS) {
    stdout.write(`${name.padEnd(width)}  ${all[name]}  (${CONFIG_SCHEMA[name].choices.join(', ')})\n`);
  }
  stdout.write('Change a setting with: litgrok config <key> <value> (takes effect on the next turn or command).\n');
  return 0;
}
