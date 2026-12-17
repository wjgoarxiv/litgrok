// X44: a session folder under `.grok/litgrok/sessions/<key>` that nothing touched for 7 days is
// moved whole to `.grok/litgrok/archive/sessions/<key>` at the next session start. Nothing is
// deleted, the current session never moves, and a symlinked folder is left alone.

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readdirSync, renameSync } from 'node:fs';
import { join } from 'node:path';

export const SESSION_ARCHIVE_AFTER_MS = 7 * 24 * 3600 * 1000;
const KEY = /^[0-9a-f]{32}$/u;

export function sessionKey(sessionId) {
  return typeof sessionId === 'string' && sessionId !== ''
    ? createHash('sha256').update(sessionId).digest('hex').slice(0, 32)
    : null;
}

function newestMtime(dir) {
  let newest = 0;
  try {
    newest = lstatSync(dir).mtimeMs;
  } catch {
    return 0;
  }
  try {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      if (!entry.isFile()) continue;
      try {
        newest = Math.max(newest, lstatSync(join(dir, entry.name)).mtimeMs);
      } catch {
        // One unreadable file does not stop the sweep.
      }
    }
  } catch {
    // The folder time still counts.
  }
  return newest;
}

function hasUnsafeComponent(base, parts) {
  let current = base;
  for (const part of parts) {
    current = join(current, part);
    let stat;
    try {
      stat = lstatSync(current);
    } catch {
      return false;
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) return true;
  }
  return false;
}

export function archiveIdleSessions({ projectRoot, currentKey = null, now = Date.now(), afterMs = SESSION_ARCHIVE_AFTER_MS } = {}) {
  if (typeof projectRoot !== 'string' || projectRoot === '' || typeof currentKey !== 'string' || currentKey === '') return [];
  if (hasUnsafeComponent(projectRoot, ['.grok', 'litgrok', 'sessions'])) return [];
  if (hasUnsafeComponent(projectRoot, ['.grok', 'litgrok', 'archive', 'sessions'])) return [];
  const root = join(projectRoot, '.grok', 'litgrok', 'sessions');
  let names;
  try {
    names = readdirSync(root);
  } catch {
    return [];
  }
  const moved = [];
  for (const name of names) {
    if (!KEY.test(name) || name === currentKey) continue;
    const dir = join(root, name);
    let stat;
    try {
      stat = lstatSync(dir);
    } catch {
      continue;
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) continue;
    if (now - newestMtime(dir) <= afterMs) continue;
    const destRoot = join(projectRoot, '.grok', 'litgrok', 'archive', 'sessions');
    const dest = join(destRoot, name);
    if (existsSync(dest)) continue;
    try {
      mkdirSync(destRoot, { recursive: true });
      renameSync(dir, dest);
      moved.push(name);
    } catch {
      // A folder another session is moving stays where it is.
    }
  }
  return moved.sort();
}
