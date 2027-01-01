// Where the list of chats for Tern keeps its things: the user's answer in `~/.grok/litgrok-tern-list.json` and one small
// file per pane in `~/.grok/litgrok-tern/`. The hooks (tern-pane.mjs) and the installer (bin/tern-list.mjs) share it.

import { lstatSync, readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const DAY_MS = 24 * 60 * 60 * 1000;
// The names tern-pane.mjs gives its files, whole and half-written, and its lock.
const OWN_FILE = /^(?:\d{1,15}\.json|\.\d{1,15}\.[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.tmp|\.\d{1,15}\.lock)$/u;

const grokHome = (env) => join(env.HOME || env.USERPROFILE || homedir(), '.grok');
export const ternFolder = (env = process.env) => join(grokHome(env), 'litgrok-tern');
export const ternRecordPath = (env = process.env) => join(grokHome(env), 'litgrok-tern-list.json');
export const TERN_RECORD_SCHEMA = 'litgrok.tern-list/v1';

/** The user's answer to the list, `{ answer: 'yes' | 'no', digest? }`, or null when there is none. */
export function readTernRecord(env = process.env) {
  try {
    const path = ternRecordPath(env);
    if (!lstatSync(path).isFile()) return null;
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    return saved?.schema === TERN_RECORD_SCHEMA && ['yes', 'no'].includes(saved.answer) ? saved : null;
  } catch {
    return null;
  }
}

/** Takes away the list's own files that nobody has written for `age` milliseconds; a link or a folder stays. */
export function sweepTernFolder(folder, age = DAY_MS) {
  for (const name of readdirSync(folder)) {
    if (!OWN_FILE.test(name)) continue;
    try {
      const status = lstatSync(join(folder, name));
      if (status.isFile() && Date.now() - status.mtimeMs >= age) unlinkSync(join(folder, name));
    } catch { /* another chat took it, or the next start tries again */ }
  }
}
