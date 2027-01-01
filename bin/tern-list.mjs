// The list of Grok chats in the sidebar of the Tern terminal: a small Tern plugin, `tern/` in this package. Tern itself
// copies it in and removes it. LitGrok keeps the user's answer and a digest of the copy it had made in
// ~/.grok/litgrok-tern-list.json, so that it never changes a plugin that is linked, edited or someone else's. The hooks
// write their files about the chats (.grok/hooks/tern-pane.mjs) only while that answer is a yes. In WSL that one answer also
// counts for Tern for Windows (tern-windows.mjs), whose window shows the WSL tabs; the record has a digest for each.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { TERN_RECORD_SCHEMA, readTernRecord, sweepTernFolder, ternFolder, ternRecordPath } from '../.grok/hooks/tern-files.mjs';
import { COMMAND } from './agent-guide.mjs';
import { askYesNo } from './extensions.mjs';
import { ensureDirectory, writeAtomic } from './ground-rule.mjs';
import { ternForWindows } from './tern-windows.mjs';

const OWN = fileURLToPath(new URL('../tern', import.meta.url));
const TIMEOUT_MS = 30_000;
const USAGE = 'Usage: litgrok tern on|off|status\n';
// The whole command line: an install with `npm exec` leaves no `litgrok` on the PATH.
const ON = `\`${COMMAND} tern on\``;
const OFF = `\`${COMMAND} tern off\``;
const LATER = `${ON} adds it`;
const isIn = ({ name, cwd }) => `The list of chats is in the sidebar of ${name}. ${cwd ? 'It shows in the WSL tabs you open from now on. ' : ''}${OFF} takes it out.`;
const QUESTION = 'Show your Grok chats in the sidebar of Tern? The list says which chat waits for you and what it asks, and a click leads there. Tern copies a small plugin for it, and LitGrok then keeps one small file for each open chat in ~/.grok/litgrok-tern.';

/** Where Tern is on this computer, or null. A pane of Tern names its own program in TERN_EXE. */
export function findTern({ env, home, platform = process.platform, apps = ['/Applications'] }) {
  const program = platform === 'win32' ? 'tern.exe' : 'tern';
  const folders = [
    ...(env.PATH ?? env.Path ?? '').split(delimiter),
    ...(platform === 'darwin' ? [...apps, join(home, 'Applications')].map((folder) => join(folder, 'Tern.app', 'Contents', 'MacOS')) : []),
    ...(platform === 'win32' && env.LOCALAPPDATA ? [join(env.LOCALAPPDATA, 'Programs', 'Tern')] : []),
  ];
  const places = [env.TERN_EXE, ...folders.filter(Boolean).map((folder) => join(folder, program))];
  return places.find((path) => path && statSync(path, { throwIfNoEntry: false })?.isFile()) ?? null;
}

/** One digest over the names and contents of a folder; null when it holds anything but files and folders. */
export function digestOf(folder) {
  const hash = createHash('sha256');
  const walk = (path, name) => {
    const status = lstatSync(path);
    if (status.isDirectory()) return readdirSync(path).sort().every((entry) => walk(join(path, entry), `${name}/${entry}`));
    if (!status.isFile()) return false;
    const content = readFileSync(path);
    hash.update(`${name}\0${content.length}\0`).update(content);
    return true;
  };
  return walk(folder, '') ? hash.digest('hex') : null;
}

/** The Terns whose windows show the chats of this computer. `key` is where the record keeps the digest of the copy in it. */
function ternsOf({ env, windows, ...place }) {
  const own = findTern({ env, ...place });
  const other = ternForWindows({ env, ...windows });
  return [...(own ? [{ name: 'Tern', key: 'digest', tern: own }] : []), ...(other ? [{ name: 'Tern for Windows', key: 'windows', ...other }] : [])];
}

/** Calls `work(source, folder)` with the plugin as this Tern gets it. */
const withPlugin = (at, env, work) => (at.staged ? at.staged(OWN, ternFolder(env), work) : work(OWN, OWN));

function ask({ tern, cwd }, args, env) {
  const { error, status, stdout, stderr } = spawnSync(tern, ['plugin', ...args], { cwd, env, encoding: 'utf8', timeout: TIMEOUT_MS, windowsHide: true });
  const said = `${stderr ?? ''}\n${stdout ?? ''}`.trim().split('\n')[0];
  return { stdout: stdout ?? '', why: error?.message ?? (said || `tern answered ${status}`) };
}

/** How the plugin stands in a Tern: out, in, old (a copy of an earlier release) or kept (not LitGrok's to change). */
function look(at, env) {
  let folder = at.plugins;
  try {
    folder ??= JSON.parse(ask(at, ['dir', '--json'], env).stdout).dir;
  } catch { /* handled below */ }
  if (typeof folder !== 'string') return { state: 'unknown' };
  const kept = (why) => ({ state: 'kept', line: `The plugin litgrok in ${at.name} ${why}, so it stays as it is.` });
  const path = join(folder, 'litgrok');
  if (existsSync(`${path}.path`)) return kept('is linked to a folder');
  const there = lstatSync(path, { throwIfNoEntry: false });
  if (!there) return { state: 'out' };
  const digest = there.isDirectory() ? digestOf(path) : null;
  if (digest !== null && digest === withPlugin(at, env, (_, own) => digestOf(own))) return { state: 'in', digest };
  return digest !== null && digest === readTernRecord(env)?.[at.key] ? { state: 'old' } : kept('was changed or is not from LitGrok');
}

function save(env, record) {
  ensureDirectory(dirname(ternRecordPath(env)));
  writeAtomic(ternRecordPath(env), `${JSON.stringify({ schema: TERN_RECORD_SCHEMA, ...record }, null, 2)}\n`);
}

/** Ends the hooks' files: first the yes, so that none is written any more, then those that are there. */
function endFiles(env, { remember, digests }) {
  if (remember) save(env, { answer: 'no', ...digests });
  else if (lstatSync(ternRecordPath(env), { throwIfNoEntry: false })?.isFile()) unlinkSync(ternRecordPath(env));
  const folder = ternFolder(env);
  if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
  sweepTernFolder(folder, -Infinity);
  try { rmdirSync(folder); } catch { /* it holds something of the user's */ }
}

function putIn(at, env, state) {
  if (state !== 'in') {
    const { why } = withPlugin(at, env, (source) => ask(at, ['install', source, ...(state === 'old' ? ['--force'] : [])], env));
    if (look(at, env).state !== 'in') return { ok: false, line: `The list of chats was not ${state === 'old' ? 'renewed' : 'added'}${at.cwd ? ` ${state === 'old' ? 'in' : 'to'} ${at.name}` : ''}: ${why}` };
  }
  const folder = ternFolder(env);
  ensureDirectory(dirname(folder));
  if (!lstatSync(folder, { throwIfNoEntry: false })) mkdirSync(folder, { mode: 0o700 });
  save(env, { ...readTernRecord(env), answer: 'yes', [at.key]: look(at, env).digest });
  return { ok: true, line: isIn(at) };
}

const together = (results) => ({ ok: results.every(({ ok }) => ok), line: results.map(({ line }) => line).join('\n') });

function takeOut(terns, env, { remember }) {
  const digests = {};
  const results = terns.map((at) => {
    const { state, line } = look(at, env);
    const why = state === 'in' || state === 'old' ? ask(at, ['remove', 'litgrok'], env).why : '';
    if (['in', 'old'].includes(why ? look(at, env).state : 'out')) {
      // The digest stays, so that `litgrok tern off` still knows the copy as LitGrok's.
      digests[at.key] = readTernRecord(env)?.[at.key];
      return { ok: false, line: `LitGrok writes nothing for the list of chats any more, but it is still in ${at.name}: ${why}` };
    }
    if (state === 'kept') return { ok: false, line };
    if (state === 'unknown') return { ok: false, line: 'Tern did not say where its plugins are. LitGrok writes nothing for the list any more; `tern plugin remove litgrok` takes it out.' };
    return { ok: true, line: `The list of chats is out of ${at.name}.${remember && at === terns.at(-1) ? ` ${LATER}.` : ''}` };
  });
  endFiles(env, { remember: remember || Object.keys(digests).length > 0, digests });
  return together(results);
}

/** `litgrok tern on|off|status`: never asks. */
export function runTern(args, { stdout, stderr, ...place }) {
  const { env } = place;
  const [verb = 'status', ...more] = args;
  if (!['on', 'off', 'status'].includes(verb) || more.length > 0) {
    stderr.write(USAGE);
    return 64;
  }
  const terns = ternsOf(place);
  if (terns.length === 0) {
    if (verb === 'off') endFiles(env, { remember: true });
    stdout.write('Tern was not found on this computer; the list of chats is for its sidebar.\n');
    return verb === 'on' ? 1 : 0;
  }
  if (verb === 'off') return tell(takeOut(terns, env, { remember: true }), stdout);
  return tell(together(terns.map((at) => {
    const { state, line } = look(at, env);
    if (state === 'unknown') return { ok: false, line: 'Tern did not say where its plugins are, so nothing was changed.' };
    if (state === 'kept') return { ok: verb === 'status', line };
    if (verb === 'on') return putIn(at, env, state);
    const taken = readTernRecord(env)?.answer === 'yes';
    return { ok: true, line: state !== 'out' && !taken ? `The list of chats is in ${at.name}, but LitGrok writes nothing for it. ${ON} switches it on, ${OFF} takes it out.` : {
      in: isIn(at),
      old: `An older list of chats is in the sidebar of ${at.name}. ${ON} renews it.`,
      out: `The list of chats is not in ${at.name}. ${LATER}.`,
    }[state] };
  })), stdout);
}

function tell({ ok, line }, stdout) {
  stdout.write(`${line}\n`);
  return ok ? 0 : 1;
}

/** Renews the copies of a kept yes and brings the list to a Tern that never had it; one the user took out stays out. */
function renew(terns, env, record) {
  const seen = terns.map((at) => ({ at, ...look(at, env) }));
  if (seen.every(({ at, state }) => state === 'out' && record[at.key])) {
    endFiles(env, { remember: true });
    return `The list of chats was taken out of Tern, so LitGrok writes nothing for it any more; ${LATER}.`;
  }
  return seen.map(({ at, state, line }) => {
    if (state === 'kept') return line;
    if (state === 'unknown' || (state === 'out' && record[at.key])) return null;
    const { ok, line: result } = putIn(at, env, state);
    return ok && state !== 'out' ? (state === 'old' ? `The list of chats in ${at.name} was renewed.` : null) : result;
  }).filter(Boolean).join('\n') || null;
}

/**
 * The end of an install or update. A kept yes renews the copies without a question, a kept no says nothing, and without an
 * answer `asking` puts the one question. Answers a line for the user, or null.
 */
export async function ternAtInstall({ asking, stdin, stdout, cards = null, ...place }) {
  const { env } = place;
  try {
    const record = readTernRecord(env);
    const terns = record?.answer === 'no' ? [] : ternsOf(place);
    if (terns.length === 0) return null;
    if (record) return renew(terns, env, record);
    const seen = terns.map((at) => ({ at, ...look(at, env) })).filter(({ state }) => state !== 'unknown'); // perhaps another program of this name
    const free = seen.filter(({ state }) => state !== 'kept');
    const kept = seen.filter(({ state }) => state === 'kept').map(({ line }) => line);
    if (free.length === 0) return kept.join('\n') || null;
    if (!asking) return [...kept, `TERN_LIST: Tern is on this computer. Its sidebar can list your Grok chats; ${LATER}.`].join('\n');
    let yes;
    try {
      yes = cards
        ? await cards.confirm({ tag: 'LIT', title: 'Tern sidebar', note: QUESTION, initial: false, yesText: 'add', noText: 'skip' })
        : await askYesNo(stdin, stdout, QUESTION);
    } catch {
      return null; // stopped without an answer: the next install asks again
    }
    if (yes) return [...kept, ...free.map(({ at, state }) => putIn(at, env, state).line)].join('\n');
    save(env, { answer: 'no' });
    return `Skipped. ${LATER} any time.`;
  } catch (error) {
    return `The list of chats in Tern was left as it is: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** What an uninstall does with the list; a line for the user, or null when LitGrok put none there. */
export function ternAtUninstall({ preview = false, ...place }) {
  const { env } = place;
  try {
    const record = readTernRecord(env);
    if (!record) return null;
    if (preview) return record.answer === 'yes' ? `would take the list of chats out of Tern and remove ${ternFolder(env)}` : null;
    const terns = record.answer === 'yes' ? ternsOf(place) : [];
    if (terns.length > 0) return takeOut(terns, env, { remember: false }).line;
    endFiles(env, { remember: false });
    return null;
  } catch (error) {
    return `The list of chats in Tern was left as it is: ${error instanceof Error ? error.message : String(error)}`;
  }
}
