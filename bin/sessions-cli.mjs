// C04: `litgrok sessions [--json]` — read-only list of live sessions in this project, newest first.

import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync } from 'node:fs';
import { join } from 'node:path';

import { readLiveness } from '../.grok/hooks/session-liveness.mjs';

const RECORD_NAME = /^[0-9a-f]{32}\.json$/u;
const keyOf = (sessionId) => createHash('sha256').update(sessionId).digest('hex').slice(0, 32);

function readJsonOrNull(path) {
  if (!existsSync(path)) return null;
  try {
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return null;
  }
}

export function listProjectSessions(cwd, now = Date.now()) {
  let root;
  try {
    root = realpathSync.native(cwd);
  } catch {
    return [];
  }
  const livenessDir = join(root, '.grok', 'litgrok', 'liveness');
  let names;
  try {
    names = readdirSync(livenessDir);
  } catch {
    return [];
  }
  const swRun = readJsonOrNull(join(root, '.grok', 'litgrok', 'start-work', 'run.json'));
  const goalOwner = readJsonOrNull(join(root, '.grok', 'litgrok', 'goal', 'owner.json'));
  const activeRunOwner = swRun && ['running', 'paused'].includes(swRun.status) ? swRun.ownerSessionId : null;

  const sessions = [];
  for (const name of names) {
    if (!RECORD_NAME.test(name)) continue;
    const live = readLiveness(join(livenessDir, name), now);
    if (!live || `${keyOf(live.sessionId)}.json` !== name) continue;
    if (live.state === 'ended') continue;
    const ownsStartWork = activeRunOwner === live.sessionId;
    const goal = goalOwner?.sessionId === live.sessionId ? (goalOwner.condition ?? 'active') : null;
    sessions.push({
      sessionId: live.sessionId,
      state: live.state,
      lastSeen: live.at,
      atMs: Date.parse(live.at) || 0,
      ownsStartWork,
      goal,
      path: join(root, '.grok', 'litgrok', 'sessions', keyOf(live.sessionId)),
    });
  }
  sessions.sort((a, b) => b.atMs - a.atMs);
  return sessions.map(({ atMs: _atMs, path, ...row }) => ({ ...row, path: existsSync(path) ? path : null }));
}

export function runSessions(args, { cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr, now = Date.now() } = {}) {
  let json = false;
  for (const arg of args) {
    if (arg === '--json') json = true;
    else {
      stderr.write('Usage: litgrok sessions [--json]\n');
      return 64;
    }
  }
  const sessions = listProjectSessions(cwd, now);
  if (json) {
    stdout.write(`${JSON.stringify({ sessions }, null, 2)}\n`);
    return 0;
  }
  if (sessions.length === 0) {
    stdout.write('No live LitGrok sessions in this project.\n');
    return 0;
  }
  for (const row of sessions) {
    const sw = row.ownsStartWork ? 'start-work:owner' : 'start-work:-';
    const goal = row.goal ? `goal:${row.goal}` : 'goal:-';
    stdout.write(`${row.sessionId}  ${row.state}  ${row.lastSeen}  ${sw}  ${goal}\n`);
  }
  return 0;
}
