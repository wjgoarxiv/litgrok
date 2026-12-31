// The list of Grok chats in the sidebar of the Tern terminal: a small Tern plugin, `tern/` in this package. Tern itself
// copies it in and removes it. LitGrok keeps the user's answer and a digest of the copy it had made in
// ~/.grok/litgrok-tern-list.json, so that it never changes a plugin that is linked, edited or someone else's. The hooks
// write their files about the chats (.grok/hooks/tern-pane.mjs) only while that answer is a yes.

import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readdirSync, rmdirSync, statSync, unlinkSync } from 'node:fs';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { TERN_RECORD_SCHEMA, readTernRecord, sweepTernFolder, ternFolder, ternRecordPath } from '../.grok/hooks/tern-files.mjs';
import { COMMAND } from './agent-guide.mjs';
import { askYesNo } from './extensions.mjs';
import { ensureDirectory, writeAtomic } from './ground-rule.mjs';

const OWN = fileURLToPath(new URL('../tern', import.meta.url));
const TIMEOUT_MS = 30_000;
const USAGE = 'Usage: litgrok tern on|off|status\n';
// The whole command line: an install with `npm exec` leaves no `litgrok` on the PATH.
const ON = `\`${COMMAND} tern on\``;
const OFF = `\`${COMMAND} tern off\``;
const LATER = `${ON} adds it`;
const IS_IN = `The list of chats is in the sidebar of Tern. ${OFF} takes it out.`;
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

function ask(tern, args, env) {
  const { error, status, stdout, stderr } = spawnSync(tern, ['plugin', ...args], { env, encoding: 'utf8', timeout: TIMEOUT_MS, windowsHide: true });
  const said = `${stderr ?? ''}\n${stdout ?? ''}`.trim().split('\n')[0];
  return { stdout: stdout ?? '', why: error?.message ?? (said || `tern answered ${status}`) };
}

/** How the plugin stands in Tern: out, in, old (a copy of an earlier release) or kept (not LitGrok's to change). */
function look(tern, env) {
  let folder;
  try {
    folder = JSON.parse(ask(tern, ['dir', '--json'], env).stdout).dir;
  } catch { /* handled below */ }
  if (typeof folder !== 'string') return { state: 'unknown' };
  const kept = (why) => ({ state: 'kept', line: `The plugin litgrok in Tern ${why}, so it stays as it is.` });
  const at = join(folder, 'litgrok');
  if (existsSync(`${at}.path`)) return kept('is linked to a folder');
  const there = lstatSync(at, { throwIfNoEntry: false });
  if (!there) return { state: 'out' };
  const digest = there.isDirectory() ? digestOf(at) : null;
  if (digest !== null && digest === digestOf(OWN)) return { state: 'in' };
  return digest !== null && digest === readTernRecord(env)?.digest ? { state: 'old' } : kept('was changed or is not from LitGrok');
}

function save(env, record) {
  ensureDirectory(dirname(ternRecordPath(env)));
  writeAtomic(ternRecordPath(env), `${JSON.stringify({ schema: TERN_RECORD_SCHEMA, ...record }, null, 2)}\n`);
}

/** Ends the hooks' files: first the yes, so that none is written any more, then those that are there. */
function endFiles(env, { remember, digest }) {
  if (remember) save(env, { answer: 'no', digest });
  else if (lstatSync(ternRecordPath(env), { throwIfNoEntry: false })?.isFile()) unlinkSync(ternRecordPath(env));
  const folder = ternFolder(env);
  if (!lstatSync(folder, { throwIfNoEntry: false })?.isDirectory()) return;
  sweepTernFolder(folder, -Infinity);
  try { rmdirSync(folder); } catch { /* it holds something of the user's */ }
}

function putIn(tern, env, state) {
  if (state !== 'in') {
    const { why } = ask(tern, ['install', OWN, ...(state === 'old' ? ['--force'] : [])], env);
    if (look(tern, env).state !== 'in') return { ok: false, line: `The list of chats was not ${state === 'old' ? 'renewed' : 'added'}: ${why}` };
  }
  const folder = ternFolder(env);
  ensureDirectory(dirname(folder));
  if (!lstatSync(folder, { throwIfNoEntry: false })) mkdirSync(folder, { mode: 0o700 });
  save(env, { answer: 'yes', digest: digestOf(OWN) });
  return { ok: true, line: IS_IN };
}

function takeOut(tern, env, { remember }) {
  const { state, line } = look(tern, env);
  const why = state === 'in' || state === 'old' ? ask(tern, ['remove', 'litgrok'], env).why : '';
  if (['in', 'old'].includes(why ? look(tern, env).state : 'out')) {
    // The digest stays, so that `litgrok tern off` still knows the copy as LitGrok's.
    endFiles(env, { remember: true, digest: readTernRecord(env)?.digest });
    return { ok: false, line: `LitGrok writes nothing for the list of chats any more, but it is still in Tern: ${why}` };
  }
  endFiles(env, { remember });
  if (state === 'kept') return { ok: false, line };
  if (state === 'unknown') return { ok: false, line: 'Tern did not say where its plugins are. LitGrok writes nothing for the list any more; `tern plugin remove litgrok` takes it out.' };
  return { ok: true, line: `The list of chats is out of Tern.${remember ? ` ${LATER}.` : ''}` };
}

/** `litgrok tern on|off|status`: never asks. */
export function runTern(args, { env, home, platform, apps, stdout, stderr }) {
  const [verb = 'status', ...more] = args;
  if (!['on', 'off', 'status'].includes(verb) || more.length > 0) {
    stderr.write(USAGE);
    return 64;
  }
  const tern = findTern({ env, home, platform, apps });
  if (!tern) {
    if (verb === 'off') endFiles(env, { remember: true });
    stdout.write(`Tern was not found on this computer; the list of chats is for its sidebar.${env.WSL_DISTRO_NAME ? ' From WSL, LitGrok cannot add it to Tern for Windows.' : ''}\n`);
    return verb === 'on' ? 1 : 0;
  }
  if (verb === 'off') return tell(takeOut(tern, env, { remember: true }), stdout);
  const { state, line } = look(tern, env);
  if (state === 'unknown') return tell({ ok: false, line: 'Tern did not say where its plugins are, so nothing was changed.' }, stdout);
  if (state === 'kept') return tell({ ok: verb === 'status', line }, stdout);
  if (verb === 'on') return tell(putIn(tern, env, state), stdout);
  const taken = readTernRecord(env)?.answer === 'yes';
  stdout.write(`${state !== 'out' && !taken ? `The list of chats is in Tern, but LitGrok writes nothing for it. ${ON} switches it on, ${OFF} takes it out.` : {
    in: IS_IN,
    old: `An older list of chats is in the sidebar of Tern. ${ON} renews it.`,
    out: `The list of chats is not in Tern. ${LATER}.`,
  }[state]}\n`);
  return 0;
}

function tell({ ok, line }, stdout) {
  stdout.write(`${line}\n`);
  return ok ? 0 : 1;
}

/**
 * The end of an install or update. A kept yes renews the copy without a question, a kept no says nothing, and without an
 * answer `asking` puts the one question. Answers a line for the user, or null.
 */
export async function ternAtInstall({ env, home, platform, apps, asking, stdin, stdout, cards = null }) {
  try {
    const record = readTernRecord(env);
    const tern = record?.answer === 'no' ? null : findTern({ env, home, platform, apps });
    if (!tern) return null;
    const { state, line } = look(tern, env);
    if (state === 'kept') return line;
    if (state === 'unknown') return null; // perhaps another program of this name
    if (!record && !asking) return `TERN_LIST: Tern is on this computer. Its sidebar can list your Grok chats; ${LATER}.`;
    if (record) {
      if (state === 'out') {
        endFiles(env, { remember: true });
        return `The list of chats was taken out of Tern, so LitGrok writes nothing for it any more; ${LATER}.`;
      }
      const { ok, line: result } = putIn(tern, env, state);
      return ok ? (state === 'old' ? 'The list of chats in Tern was renewed.' : null) : result;
    }
    let yes;
    try {
      yes = cards
        ? await cards.confirm({ tag: 'LIT', title: 'Tern sidebar', note: QUESTION, initial: false, yesText: 'add', noText: 'skip' })
        : await askYesNo(stdin, stdout, QUESTION);
    } catch {
      return null; // stopped without an answer: the next install asks again
    }
    if (yes) return putIn(tern, env, state).line;
    save(env, { answer: 'no' });
    return `Skipped. ${LATER} any time.`;
  } catch (error) {
    return `The list of chats in Tern was left as it is: ${error instanceof Error ? error.message : String(error)}`;
  }
}

/** What an uninstall does with the list; a line for the user, or null when LitGrok put none there. */
export function ternAtUninstall({ env, home, platform, apps, preview = false }) {
  try {
    const record = readTernRecord(env);
    if (!record) return null;
    if (preview) return record.answer === 'yes' ? `would take the list of chats out of Tern and remove ${ternFolder(env)}` : null;
    const tern = record.answer === 'yes' ? findTern({ env, home, platform, apps }) : null;
    if (tern) return takeOut(tern, env, { remember: false }).line;
    endFiles(env, { remember: false });
    return null;
  } catch (error) {
    return `The list of chats in Tern was left as it is: ${error instanceof Error ? error.message : String(error)}`;
  }
}
