#!/usr/bin/env node

// goal-propose.mjs — the goal line of the lit-plan approval question.
//
// Usage (from the project root, after the plan is written and checked):
//   node .grok/skills/lit-plan/scripts/goal-propose.mjs plans/<slug>.md
//
// Compiles the plan's `## Done when` block into one goal condition, lints it, and records the question in
// `.grok/litgrok/goal/consent.json`. It starts no project command: an open plan row already keeps the condition false,
// and the check first runs after the user's `yes`.
// It prints the approval question: `Approve plan and start work? (yes / yes goal / edit / no)` with
// `Goal: /goal <condition>` under it, or, when no goal can be set, `Approve plan and start work? (yes / no)`
// followed by `No goal set: <reason>`.
// A plan it cannot offer at all (outside plans/, unreadable, goal: never) gets only `No goal set: <reason>`.
// Its answer guide (`goalGuide`) follows; the model shows it under the line.
// It never starts work or arms a goal; only the user's exact `yes` (work only) or `yes goal` (work and goal),
// read by the prompt hook, does.

import { closeSync, constants, existsSync, lstatSync, mkdirSync, openSync, readFileSync, realpathSync, renameSync, writeFileSync, writeSync } from 'node:fs';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';
import { pathToFileURL } from 'node:url';

import { GOAL_DIR, GOAL_STATUS, compileCondition, conditionHash, consentKey, goalGuide, goalId, lintCondition, parseDoneWhen, planRows, scopeLinesHash } from './goal-condition.mjs';

const noFollow = constants.O_NOFOLLOW ?? 0;

// The goal state goes under the folder the script starts in. A skill folder LitGrok installed (`~/.grok/skills/<id>`
// or a project's `.grok/skills/<id>`) or its npm package folder must stay clean, since the installer stops on a file
// it did not ship. Same rule as `insideInstallFolder` in lit-adhd's project-state-root.mjs.
function insideInstallFolder(candidate) {
  const resolved = resolve(candidate);
  let real = resolved;
  try {
    real = realpathSync(resolved);
  } catch {
    // A path that does not exist yet is judged by its written form.
  }
  for (const location of new Set([resolved, real])) {
    const segments = location.split(sep);
    for (let index = 0; index + 2 < segments.length; index += 1) {
      if (segments[index] === 'node_modules' && segments[index + 1] === '@litfamily' && segments[index + 2] === 'litgrok') return true;
      if (segments[index] === '.grok' && segments[index + 1] === 'skills' && segments[index + 2] !== '' && existsSync(join(segments.slice(0, index + 3).join(sep), 'SKILL.md'))) return true;
    }
  }
  return false;
}

// Every directory on the way to the consent file must be a real directory, never a link.
function goalDirectory(cwd) {
  let cursor = cwd;
  for (const part of GOAL_DIR) {
    cursor = join(cursor, part);
    const status = lstatSync(cursor, { throwIfNoEntry: false });
    if (status === undefined) mkdirSync(cursor, { mode: 0o700 });
    else if (!status.isDirectory() || status.isSymbolicLink()) return null;
    // `.grok/litgrok/` holds runtime state only; keep it out of the user's commits as the hooks do.
    if (part === 'litgrok') {
      try {
        writeFileSync(join(cursor, '.gitignore'), '*\n', { flag: 'wx', mode: 0o644 });
      } catch (error) {
        if (error?.code !== 'EEXIST') throw error;
      }
    }
  }
  return cursor;
}

export function proposeGoal({ cwd, planArg, now = Date.now() } = {}) {
  const planPath = resolve(cwd, String(planArg ?? ''));
  const plan = relative(cwd, planPath).replaceAll('\\', '/');
  if (!planArg || isAbsolute(plan) || plan.startsWith('..') || !/^plans\/[\w.-]+\.md$/u.test(plan)) {
    return { line: GOAL_STATUS.skipped('give the plan as plans/<slug>.md inside this project') };
  }
  let planText;
  try {
    planText = readFileSync(planPath, 'utf8');
  } catch {
    return { line: GOAL_STATUS.skipped(`${plan} cannot be read`) };
  }
  if (/^goal:\s*never\s*$/mu.test(planText)) return { line: GOAL_STATUS.skipped('this plan is marked goal: never') };
  const directory = goalDirectory(cwd);
  if (directory === null) return { line: GOAL_STATUS.skipped('.grok/litgrok/goal is not a plain directory') };
  const goal = goalFor({ cwd, plan, planText });
  const consent = goal.ok
    ? { version: 2, plan, condition: goal.condition, reason: null, id: goal.id, check: goal.check }
    : { version: 2, plan, condition: null, reason: goal.reason, id: goalId(plan, ''), check: null };
  consent.hash = conditionHash(consentKey(consent));
  // The charter and scope lines the user is asked about; start-work grants them only if they are unchanged at yes.
  consent.scopeHash = scopeLinesHash(planText);
  consent.askedAt = new Date(now).toISOString();
  const staging = join(directory, `consent.json.${process.pid}.tmp`);
  const descriptor = openSync(staging, constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL | noFollow, 0o600);
  try {
    writeSync(descriptor, `${JSON.stringify(consent)}\n`);
  } finally {
    closeSync(descriptor);
  }
  renameSync(staging, join(directory, 'consent.json'));
  const line = goal.ok ? GOAL_STATUS.asked(goal.condition) : `${GOAL_STATUS.askedStart}\n${GOAL_STATUS.skipped(goal.reason)}`;
  return { line, guide: goal.ok ? goalGuide('plan', goal.condition) : goalGuide('start'), consent };
}

// The goal half: a lint-clean condition that an open row keeps false, or the reason there is none.
function goalFor({ cwd, plan, planText }) {
  const done = parseDoneWhen(planText);
  if (!done.ok) return { ok: false, reason: done.reason };
  const built = compileCondition({ plan, check: done.check });
  if (!built.ok) return { ok: false, reason: built.reason };
  const lint = lintCondition(built.condition, done.check);
  if (!lint.ok) return { ok: false, reason: lint.reasons.join('; ') };
  const script = /^node (?!-)(\S+)/u.exec(done.check)?.[1];
  if (script && relative(cwd, resolve(cwd, script)).startsWith('..')) return { ok: false, reason: 'the check script is outside the project' };
  // A plan whose rows are all ticked would meet its goal at the first check; an open row keeps it false.
  const rows = planRows(planText);
  if (rows.length > 0 && !rows.some((row) => !row.checked)) return { ok: false, reason: `${plan} has no open row` };
  return { ok: true, condition: built.condition, id: built.id, check: done.check };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href && insideInstallFolder(process.cwd())) {
  process.stderr.write(`goal-propose: refusing to write goal state in ${resolve(process.cwd())}: it is inside LitGrok's own install folder; run it from your project folder\n`);
  process.exitCode = 65;
} else if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [first, ...rest] = process.argv.slice(2);
  const loop = first === '--loop' && rest[0] === '--check' && await import('../../../hooks/lit-loop-goal.mjs').catch(() => 0);
  const { line, guide } = loop === 0 ? { line: 'No goal set: no LitGrok hooks' } : loop
    ? loop.proposeLoopGoal({ cwd: process.cwd(), check: rest[1], objective: rest.slice(2).join(' '), sessionId: process.env.GROK_SESSION_ID, asked: true })
    : proposeGoal({ cwd: process.cwd(), planArg: first });
  process.stdout.write(guide ? `${line}\n\n${guide}\n` : `${line}\n`);
}
