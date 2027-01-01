#!/usr/bin/env node

// Prompt text is not documented in the UserPromptSubmit payload, so this records that a turn began and
// reads `event.prompt` only when the host supplies it. It does not route a skill and writes no stdout for an
// allowed prompt, because Grok Build drops that output. One prompt has a side effect: an exact `yes` (or `go`) to a
// lit-plan approval question starts start-work on that plan, `yes goal` also arms LitGrok's goal record, and
// `lit cancel` closes it. A `go` with no question waiting leaves a one-line hint naming the plan to type. The
// first `lit <objective>` of a run in a project with a test command also records one goal question for that run,
// which the first tool call or the Stop hook carries to the model (this hook's own output is dropped).
//
// It also owns the start-work run's typed words (start-work-run.mjs): a prompt opening with `start-work` or
// `lit start`, or the approval `yes` / `yes goal` / `go`, starts the run; `lit approve`, `lit approve x`, `lit deny`, `lit clear`,
// `lit skip-row [N]`, `lit pause`, `lit resume` and `lit cancel` are applied here, before the model runs. A near miss
// of `lit approve x`, `lit cancel` (its one line: what it closed, or where it looked) and a `lit approve`, `lit deny` or `lit clear`
// with no run block the prompt, because a blocked prompt's reason is the one text this event shows the user. A failure fails open.
import { createHash } from 'node:crypto';
import { lstatSync, mkdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { HOST_LIMIT, runAutoHandoff } from './auto-handoff.mjs';
import { noteLitgoalPrompt } from './lit-loop-goal.mjs';
import { answerGoalPrompt, closeGoalOwner, offerLoopGoal, readGoalOwner, recordGoHint } from './lit-goal.mjs';
import { appendSessionRecord, lastReadEvent, noteTern, recordPassiveEvent } from './record-passive-event.mjs';
import { recordSkillPlan } from './skill-plan.mjs';
import { planProgress } from './plan-progress.mjs';
import { activeRun, applyAnswer, newestPlan, readRun, recordNamedReads, startChoice, startRun } from './start-work-run.mjs';

// `lit check-back`: a report built only from saved state, typed by the user. Grok Build gives neither a hook nor the
// model a scheduler, so nothing here arms a timer; the typed prompt is the whole check-back. This hook blocks the
// prompt with the report as its reason, so no model turn starts and nothing can write or run. The report holds no
// clock values: the same state gives the same words, and a repeat says only that nothing changed.

const CHECK_BACK_PROMPT = /^\s*lit\s+check-back\s*$/iu;
const STILL_MS = 2 * 60 * 60 * 1000;

function reportLines(projectRoot, now) {
  const lines = [];
  const run = readRun(projectRoot);
  if (run && typeof run.plan === 'string') {
    const progress = planProgress(projectRoot, run.plan);
    const parked = Array.isArray(run.parked) ? run.parked.length : 0;
    lines.push(`start-work ${run.plan}: ${progress ? `${progress.done} of ${progress.total} rows done` : 'plan unreadable'}, ${run.status}${parked ? `, ${parked} step${parked === 1 ? '' : 's'} parked (lit approve / lit deny)` : ''}.`);
    const status = lstatSync(join(projectRoot, run.plan), { throwIfNoEntry: false });
    if (run.status === 'active' && status && now - status.mtimeMs >= STILL_MS) lines.push(`${run.plan} has not changed for two hours or more.`);
  }
  const goal = readGoalOwner(projectRoot);
  if (goal) lines.push(`goal [lit:${goal.id}]: ${goal.closed ? `closed (${goal.closed.why})` : 'open'}${typeof goal.condition === 'string' ? `, until ${goal.condition}` : ''}.`);
  if (lines.length === 0) lines.push('no start-work run and no goal in this project.');
  return lines;
}

/** The text the prompt hook blocks with for `lit check-back`. Records the report's hash; writes nothing else. */
function checkBackReport(projectRoot, { now = Date.now() } = {}) {
  const lines = reportLines(projectRoot, now);
  const hash = createHash('sha256').update(lines.join('\n')).digest('hex');
  const directory = join(projectRoot, '.grok', 'litgrok');
  const file = join(directory, 'check-back.json');
  let last = null;
  try {
    last = JSON.parse(readFileSync(file, 'utf8')).hash;
  } catch {
    // No earlier report.
  }
  if (last === hash) return 'LitGrok check-back: nothing changed since the last check-back.';
  mkdirSync(directory, { recursive: true });
  writeFileSync(file, `${JSON.stringify({ hash })}\n`);
  return `LitGrok check-back (from saved state; nothing ran):\n${lines.map((line) => `- ${line}`).join('\n')}`;
}

// A blocked prompt starts no turn; its reason is what the user reads.
let blocked = false;
const block = (reason) => {
  blocked = true;
  process.stdout.write(`${JSON.stringify({ decision: 'block', reason })}\n`);
};

const observed = await recordPassiveEvent('UserPromptSubmit');
let started = null;
// `lit check-back` (checkBackReport above) and `lit-handoff auto …` are answered by this hook: the answer is the block
// reason, so no model turn starts and no goal or skill plan is recorded.
const typedPrompt = (observed?.event ?? lastReadEvent())?.prompt;
// `lit-handoff auto on <percent> [compact]|off|status`: the auto-handoff command, answered the same way.
const handoffSetting = typeof typedPrompt === 'string' ? /^\s*lit-handoff\s+auto\s+(on|off|status)(?:\s+(\S+))?(\s+compact)?\s*$/iu.exec(typedPrompt) : null;
const answeredHere = (typeof typedPrompt === 'string' && CHECK_BACK_PROMPT.test(typedPrompt)) || handoffSetting !== null;
if (observed && typeof observed.event.prompt === 'string' && !answeredHere) {
  try {
    const { realWorkspaceRoot, sessionId, eventCwd } = observed.environment;
    const goal = answerGoalPrompt({ workspaceRoot: realWorkspaceRoot, sessionId, prompt: observed.event.prompt, eventCwd, ledgerFile: observed.ledgerFile });
    if (goal.did !== 'none' && observed.ledgerFile) appendSessionRecord(observed.ledgerFile, observed.record, { signal: `goal-${goal.did}` });
    if (goal.did === 'started' || goal.did === 'started-armed') started = { plan: goal.plan, scopeHash: goal.scopeHash };
    // `go` with no plan question waiting, and no run of this session to carry on: the model gets one line to show.
    if (goal.did === 'go-nothing' && activeRun(realWorkspaceRoot, sessionId) === null) recordGoHint({ workspaceRoot: realWorkspaceRoot, sessionId, plan: newestPlan(realWorkspaceRoot, { open: true }) });
    const offer = offerLoopGoal({ workspaceRoot: observed.environment.realWorkspaceRoot, sessionId: observed.environment.sessionId, prompt: observed.event.prompt, entry: observed.entry, before: observed.before });
    if (offer.did !== 'none' && observed.ledgerFile) appendSessionRecord(observed.ledgerFile, observed.record, { signal: `goal-loop-${offer.did}` });
  } catch (error) {
    process.stderr.write(`LitGrok goal: ${error instanceof Error ? error.message : String(error)}\n`);
  }
}

const event = observed?.event ?? lastReadEvent();
// A pause word lets this turn end without a litgoal autoloop hold.
try {
  if (observed && typeof observed.event.prompt === 'string') noteLitgoalPrompt(observed.environment.realWorkspaceRoot, observed.event.prompt);
} catch (error) {
  process.stderr.write(`LitGrok litgoal: ${error instanceof Error ? error.message : String(error)}\n`);
}
if (answeredHere) {
  try {
    const root = observed?.environment.realWorkspaceRoot ?? realpathSync(event.workspaceRoot);
    let reason;
    if (handoffSetting) {
      const out = [];
      const [, action, percent, compact] = handoffSetting;
      const args = [action.toLowerCase(), ...(percent && percent.toLowerCase() !== 'compact' ? [percent] : [])];
      await runAutoHandoff(args, { env: process.env, cwd: root, stdout: { write: (text) => out.push(text) }, stderr: { write: (text) => out.push(text) } });
      if (compact || percent?.toLowerCase() === 'compact') out.push(`compact: ${HOST_LIMIT}\n`);
      reason = out.join('').trimEnd();
    } else {
      reason = checkBackReport(root);
    }
    block(reason);
  } catch (error) {
    process.stderr.write(`LitGrok check-back: ${error instanceof Error ? error.message : String(error)}\n`);
  }
}
if (!answeredHere) try {
  const sessionId = observed?.environment.sessionId ?? process.env.GROK_SESSION_ID ?? event?.sessionId;
  if (event && typeof event.prompt === 'string' && typeof event.workspaceRoot === 'string' && typeof sessionId === 'string') {
    const projectRoot = observed?.environment.realWorkspaceRoot ?? realpathSync(event.workspaceRoot);
    const answer = applyAnswer({ projectRoot, sessionId, prompt: event.prompt, event });
    if (answer?.cancelled) {
      // The run's goal record closes with it, whichever session armed it (Grok's own /goal stays the user's).
      // This session's own record was closed by answerGoalPrompt above; either way the line names an armed goal.
      closeGoalOwner({ workspaceRoot: answer.cancelled.root, sessionId, why: 'lit cancel', anySession: true });
      const owner = readGoalOwner(answer.cancelled.root);
      if (owner?.closed?.why === 'lit cancel' && typeof owner.condition === 'string') answer.reason += ` LitGrok goal [lit:${owner.id}] is closed; if you pasted its /goal line, type /goal clear too.`;
    }
    if (answer?.block) {
      block(answer.reason);
    } else if (!answer) {
      const choice = started ? null : startChoice(projectRoot, event.prompt);
      const planPath = started?.plan ?? choice?.plan ?? null;
      // No plan named and not exactly one open: the user picks; nothing starts.
      if (choice?.choose) block(`LitGrok start-work: ${choice.choose.length} plans are open (${choice.choose.join(', ')}). Type \`start-work <plan>\` with the one to run; nothing started.`);
      if (choice?.none) block('LitGrok start-work: there is no open plan in plans/ (a plan with an unticked row); nothing started.');
      const run = planPath ? startRun({ projectRoot, sessionId, planPath, approvedScopeHash: started?.scopeHash ?? null }) : null;
      if (run?.run) recordNamedReads({ projectRoot, sessionId, prompt: event.prompt });
      if (run && observed?.ledgerFile) appendSessionRecord(observed.ledgerFile, observed.record, { signal: run.run ? 'start-work-run-started' : 'start-work-run-refused' });
      // A start refused because another session's live run owns the project: one sentence the user sees.
      if (run?.tellUser) block(run.refused);
    }
  }
} catch (error) {
  process.stderr.write(`LitGrok start-work prompt: ${error instanceof Error ? error.message : String(error)}; fail-open\n`);
}

// The bare-`lit` skill plan (skill-plan.mjs): written for this turn, never printed; none during a start-work run.
if (observed?.ledgerFile && !answeredHere) {
  try {
    const { realWorkspaceRoot, sessionId } = observed.environment;
    // A bare `lit …` that continues a running stage of the workflow row continues its discipline (the rule's Re-entry).
    const continues = observed.entry?.entry === 'continue' && Boolean(observed.before?.stage) && observed.before.stage !== 'done';
    recordSkillPlan({ ledgerFile: observed.ledgerFile, sessionId, prompt: observed.event.prompt, runActive: activeRun(realWorkspaceRoot, sessionId) !== null, continues, called: observed.event.calledSkill });
  } catch (error) {
    process.stderr.write(`LitGrok skill plan: ${error instanceof Error ? error.message : String(error)}\n`);
  }
}

if (observed && !blocked) await noteTern('UserPromptSubmit', observed);
else if (observed) await noteTern('Answered', observed, { parked: () => activeRun(observed.environment.realWorkspaceRoot, observed.environment.sessionId)?.parked?.length ?? 0 });
