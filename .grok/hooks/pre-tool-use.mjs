#!/usr/bin/env node

// Records which tool started and when, for the status line's live step. The tool input is never
// stored, not even as a digest. No stdout and exit 0 let the call proceed; a failure fails open.
// What it can print is `additionalContext`, which the host delivers to the model with that call's results and never
// as a decision: the handoff PreCompact saved (carried by the first call after a compaction), a lit run's goal
// question (the first call after the prompt hook recorded it carries the exact line for the model to show the user,
// once), the one line a `go` with nothing waiting should show (once), the outcome of a start-work answer the user
// typed (`lit approve` and the rest), and the turn's skill plan
// line with its decision line, skill cores and Route line (skill-plan.mjs, once) or, for a prompt without `lit` that matched a
// suggestion rule, the skill suggestion (once, with one `skill-suggest` ledger record), and on the turn's first file change
// while a cored skill is undecided, a one-time reminder (the call still runs). When several are due,
// they travel in one output.
//
// During this session's active start-work run it is also the run guard (start-work-run.mjs): a shell call it will
// not run now is denied with exit 2 and a JSON reason, which Grok Build returns to the model as the tool result,
// and parked for the wrap-up list; an edit into `.git` or the run state is refused. A denied call carries no
// context, so what was due waits for the next call. A guard error fails open.
import { existsSync, lstatSync, realpathSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { REREAD, fromHelper, takeCompactReload } from './compact-handoff.mjs';
import { goHintNotice, loopGoalNotice } from './lit-goal.mjs';
import { appendSessionRecord, lastReadEvent, readLedgerRecords, recordPassiveEvent } from './record-passive-event.mjs';
import { SKILL_SUGGEST_SIGNAL, takeFirstWriteReminder, takePostEditNote, takeSkillPlanLine, takeSkillSuggestion, claimSessionNote, windowsRule } from './skill-plan.mjs';
import { planProgress } from './plan-progress.mjs';
import { GUARD_STOPPED, PARK_SIGNAL, activeRun, capContext, newestPlan, guardEditCall, guardShellCall, runMayBeActive, takeAnswerNotice } from './start-work-run.mjs';
import { SHELL_TOOL } from './start-work-shell.mjs';

const PRESSURE_SIGNAL = 'context-pressure';
const observed = await recordPassiveEvent('PreToolUse');
const event = observed?.event ?? lastReadEvent();
let denied = false;
let projectRoot = null;
const sessionId = observed?.environment.sessionId ?? process.env.GROK_SESSION_ID ?? event?.sessionId;
try {
  if (event && typeof event.workspaceRoot === 'string' && typeof sessionId === 'string') {
    projectRoot = observed?.environment.realWorkspaceRoot ?? realpathSync(event.workspaceRoot);
    const command = event.toolInput?.command;
    const verdict = SHELL_TOOL.test(event.toolName ?? '') && typeof command === 'string'
      ? guardShellCall({ projectRoot, sessionId, command, cwd: typeof event.cwd === 'string' ? event.cwd : projectRoot, event })
      : guardEditCall({ projectRoot, sessionId, toolName: event.toolName, toolInput: event.toolInput, event });
    if (!verdict.allow) deny(verdict.reason);
    // A step parked just now (never a repeat of one already parked): one ledger record, which the card shows as
    // YOUR TURN once the turn ends. Grok Build gives a hook no channel to the user, so this is the park notice.
    if (verdict.parked && observed?.ledgerFile) {
      try {
        const { tool, test, ...base } = observed.record;
        appendSessionRecord(observed.ledgerFile, base, { event: 'StartWorkPark', signal: PARK_SIGNAL, step: verdict.parked.id, tier: verdict.parked.tier });
      } catch (error) {
        process.stderr.write(`LitGrok park notice: ${error?.code ?? 'RECORD_FAILED'}\n`);
      }
    }
  }
} catch (error) {
  // A guard error fails closed while this project may have a run going (H1), and open otherwise.
  const message = error instanceof Error ? error.message : String(error);
  if (projectRoot !== null && runMayBeActive(projectRoot)) deny(`${GUARD_STOPPED}\nIt could not check this call (${message}), so the call did not run. Continue without it.`);
  else process.stderr.write(`LitGrok start-work guard: ${message}; fail-open\n`);
}

function deny(reason) {
  denied = true;
  process.stdout.write(`${JSON.stringify({ decision: 'deny', reason })}\n`);
  process.stderr.write(`${reason.replace(/\s*\n\s*/gu, ' ')}\n`);
  process.exitCode = 2;
}

if (observed?.ledgerFile && !denied) {
  const contexts = [];
  try {
    const context = fromHelper(observed.event) ? null : takeCompactReload({ ledgerFile: observed.ledgerFile, workspaceRoot: observed.environment.realWorkspaceRoot });
    if (context !== null) contexts.push(context);
  } catch (error) {
    process.stderr.write(`LitGrok compact handoff: ${error?.code ?? 'RELOAD_FAILED'}\n`);
  }
  try {
    const notice = loopGoalNotice({ workspaceRoot: observed.environment.realWorkspaceRoot, sessionId: observed.environment.sessionId });
    if (notice !== null) contexts.push(notice.text);
    const go = goHintNotice({ workspaceRoot: observed.environment.realWorkspaceRoot, sessionId: observed.environment.sessionId });
    if (go !== null) contexts.push(go.text);
  } catch (error) {
    process.stderr.write(`LitGrok goal notice: ${error?.code ?? 'NOTICE_FAILED'}\n`);
  }
  // Once per session (armed by SessionStart), on its first main tool call: the newest valid plan of the project (X23; Grok Build's session
  // start and prompt hooks cannot add context) and, on Windows only, the Git Bash rule (X21). A session running a
  // start-work plan is never pointed at another plan.
  try {
    if (!fromHelper(observed.event)) {
      if (claimSessionNote(observed.environment.realWorkspaceRoot, observed.environment.sessionId)) {
        let root = observed.environment.realWorkspaceRoot;
        while (!lstatSync(join(root, 'plans'), { throwIfNoEntry: false })?.isDirectory() && !existsSync(join(root, '.git')) && dirname(root) !== root) root = dirname(root);
        const newest = activeRun(root, observed.environment.sessionId) === null ? newestPlan(root) : null;
        const progress = newest ? planProgress(root, newest) : null;
        if (progress) contexts.push(`LitGrok: the newest plan in this project is \`${newest}\` (${progress.done} of ${progress.total} rows done${progress.next ? `; next: ${progress.next}` : ''}). If the user says to go on, this is the plan; read it before editing.`);
        const windows = windowsRule();
        if (windows) contexts.push(windows);
      }
    }
  } catch (error) {
    process.stderr.write(`LitGrok session note: ${error instanceof Error ? error.message : 'NOTE_FAILED'}\n`);
  }
  // Context pressure from the host's own records only. After a compaction the reload above carries the reread line; after
  // a StopFailure (Grok Build gives the failure no reason, so any failed turn counts) this notice does, once per
  // failure. Words in a prompt or a reply never count.
  try {
    if (!fromHelper(observed.event)) {
      const records = readLedgerRecords(observed.ledgerFile, observed.environment.sessionId);
      const lastAt = (test) => records.findLastIndex(test);
      if (lastAt((record) => record.event === 'StopFailure') > lastAt((record) => record.signal === PRESSURE_SIGNAL)) {
        const { tool, test, ...base } = observed.record;
        appendSessionRecord(observed.ledgerFile, base, { signal: PRESSURE_SIGNAL });
        contexts.push(`LitGrok: the last turn failed. ${REREAD}`);
      }
    }
  } catch (error) {
    process.stderr.write(`LitGrok context notice: ${error?.code ?? 'NOTICE_FAILED'}\n`);
  }
  try {
    const answer = projectRoot === null ? null : takeAnswerNotice({ projectRoot, sessionId });
    if (answer !== null) contexts.push(answer);
  } catch (error) {
    process.stderr.write(`LitGrok start-work answer: ${error instanceof Error ? error.message : 'ANSWER_FAILED'}\n`);
  }
  let offered = null;
  try {
    const plan = takeSkillPlanLine({ ledgerFile: observed.ledgerFile, sessionId: observed.environment.sessionId });
    if (plan !== null) {
      contexts.push(plan);
    } else {
      const offer = takeSkillSuggestion({ ledgerFile: observed.ledgerFile, sessionId: observed.environment.sessionId });
      if (offer !== null) {
        contexts.push(offer.text);
        offered = offer.ids;
      }
    }
  } catch (error) {
    process.stderr.write(`LitGrok skill plan: ${error instanceof Error ? error.message : 'PLAN_LINE_FAILED'}\n`);
  }
  try {
    const earned = fromHelper(observed.event) ? null : takePostEditNote({ ledgerFile: observed.ledgerFile, workspaceRoot: observed.environment.realWorkspaceRoot });
    if (earned !== null) contexts.push(earned);
  } catch (error) {
    process.stderr.write(`LitGrok post-edit: ${error instanceof Error ? error.message : 'POST_EDIT_FAILED'}\n`);
  }
  try {
    const reminder = takeFirstWriteReminder({ ledgerFile: observed.ledgerFile, sessionId: observed.environment.sessionId, toolName: event?.toolName, toolInput: event?.toolInput });
    if (reminder !== null) contexts.push(reminder);
  } catch (error) {
    process.stderr.write(`LitGrok skill plan: ${error instanceof Error ? error.message : 'WRITE_REMINDER_FAILED'}\n`);
  }
  if (contexts.length > 0) process.stdout.write(`${JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', additionalContext: capContext(contexts.join('\n\n')) } })}\n`);
  if (offered !== null) {
    // One ledger record of the offer, written once it is handed to the host. It has its own event and none of the call's
    // tool fields, so the status line and the question check never read it as the newest tool call.
    try {
      const { tool, test, ...base } = observed.record;
      appendSessionRecord(observed.ledgerFile, base, { event: 'SkillSuggest', signal: SKILL_SUGGEST_SIGNAL, skills: offered });
    } catch (error) {
      process.stderr.write(`LitGrok skill suggestion: ${error?.code ?? 'RECORD_FAILED'}\n`);
    }
  }
}
