#!/usr/bin/env node

import { homedir } from 'node:os';
import { join } from 'node:path';
import { terminalMode, unicodeTerminal } from './lit-mark.mjs';
import { synthwaveRows } from './lit-synthwave.mjs';
import { noticeShown, recordNotice } from './notice-record.mjs';
import { claimSessionIgnition, noteTern } from './record-passive-event.mjs';
import { adhdSuggestion } from '../skills/lit-adhd/scripts/lib/suggest.mjs';
import { sweepGoal } from './lit-goal.mjs';
import { armSessionNote } from './skill-plan.mjs';

// Decode once: a multi-byte character can straddle two pipe chunks.
const chunks = [];
let bytes = 0;
for await (const chunk of process.stdin) {
  bytes += chunk.length;
  chunks.push(chunk);
  if (bytes > 1024 * 1024) break;
}
let event;
try {
  if (bytes > 1024 * 1024) throw new Error('EVENT_TOO_LARGE');
  event = JSON.parse(Buffer.concat(chunks).toString('utf8'));
  // The sunset mark at the installer's small size (B-S, 24 cells): painted at the terminal's colour depth, the glyph
  // scene without colour, and the one plain line where the locale cannot draw blocks.
  if (claimSessionIgnition(event)) {
    const colour = terminalMode({ args: process.argv.slice(2) });
    const mode = colour !== 'none' ? colour : unicodeTerminal(process.env) ? 'mono' : 'plain';
    process.stdout.write(`${synthwaveRows({ columns: 24, mode }).join('\n')}\n`);
  }
  await noteTern('SessionStart', {
    event, ledgerFile: null,
    environment: { sessionId: event.sessionId ?? process.env.GROK_SESSION_ID, eventCwd: event.cwd ?? event.workspaceRoot ?? process.cwd() },
  });
  // One nudge toward the catch-up brief per day, only when this project has other recent sessions, and never the
  // same sentence twice: a text already in the project's notice record is skipped.
  // Best effort: a broken suggestion never breaks session start.
  try {
    const home = process.env.HOME || homedir();
    const stateRoot = event.realWorkspaceRoot ?? event.workspaceRoot ?? event.cwd ?? process.cwd();
    const line = adhdSuggestion({
      storeDir: join(home, '.grok', 'sessions'),
      projectRoot: stateRoot,
      sessionId: event.sessionId ?? process.env.GROK_SESSION_ID,
      stateRoot,
    });
    if (line && !noticeShown(stateRoot, line)) {
      recordNotice(stateRoot, line);
      process.stdout.write(`${line}\n`);
    }
  } catch {
    // No suggestion; session start continues.
  }
  // Arms the session note (pre-tool-use.mjs): the newest plan and, on Windows, the Git Bash rule, on the first tool call.
  try {
    armSessionNote(event.realWorkspaceRoot ?? event.workspaceRoot ?? event.cwd ?? process.cwd(), event.sessionId ?? process.env.GROK_SESSION_ID);
  } catch {
    // No note; session start continues.
  }
  // A lit goal armed by a session that never closed it (a crash, a closed window) closes here.
  try {
    sweepGoal({ workspaceRoot: event.realWorkspaceRoot ?? event.workspaceRoot ?? event.cwd ?? process.cwd(), sessionId: event.sessionId ?? process.env.GROK_SESSION_ID });
  } catch {
    // The record stays as it was; the Stop check still ignores another session's goal.
  }
  // Session folders idle for a week move to the archive; a failed sweep changes nothing else.
  try {
    const { archiveIdleSessions, sessionKey } = await import('./session-archive.mjs');
    archiveIdleSessions({
      projectRoot: event.realWorkspaceRoot ?? event.workspaceRoot ?? event.cwd ?? process.cwd(),
      currentKey: sessionKey(event.sessionId ?? process.env.GROK_SESSION_ID),
    });
  } catch {
    // No archive sweep; session folders stay where they are.
  }
  // A user install checks for a newer release and the icon font once a day, in a detached child; what an earlier check
  // did is said once. Neither waits on the network.
  try {
    const { kickAutoUpdate, updateReceiptNotice } = await import('./auto-update-kick.mjs');
    const notice = updateReceiptNotice();
    if (notice) process.stdout.write(`${notice}\n`);
    kickAutoUpdate();
  } catch {
    // No check; session start continues.
  }
  // The version this session loaded, so a later install can ask for a restart. A failed write changes nothing else.
  try {
    const { recordLoadedVersion } = await import('./lit-status-line.mjs');
    recordLoadedVersion(event.realWorkspaceRoot ?? event.workspaceRoot ?? event.cwd ?? process.cwd());
  } catch {
    // No loaded-version file; the status row then shows no restart chip.
  }
} catch (error) {
  process.stderr.write(`LitGrok session-start: ${error.code || 'EVENT_INVALID'}\n`);
  process.exitCode = 1;
}

process.stdout.write('LitGrok payload present: skills, project rules, hooks, and the npx installer.\n');
