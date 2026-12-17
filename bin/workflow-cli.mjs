// C12 (`workflow-check`, `workflow-stage`) and Y02 (`start-work-next`).
// `workflow-check` is strictly read-only. `workflow-stage` writes only stage/family/counts, never paths or prompts.

import { createHash, randomUUID } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

import { readPlan, readRun } from '../.grok/hooks/start-work-run.mjs';
import { WORKFLOW_SCHEMA } from '../.grok/hooks/workflow-stage.mjs';
import { readConfigAll } from './config-command.mjs';

const FAMILIES = Object.freeze({
  loop: Object.freeze({ stage: 'work', phases: ['RED', 'GREEN', 'QA', 'DONE'] }),
  review: Object.freeze({ stage: 'review', phases: ['PLAN', 'DIFF', 'LANES', 'DONE'] }),
  plan: Object.freeze({ stage: 'plan', phases: ['INTERVIEW', 'DRAFT', 'CHECK', 'DONE'] }),
  crucible: Object.freeze({ stage: 'interview', phases: ['BRIEF', 'LANES', 'VERDICT', 'DONE'] }),
  work: Object.freeze({ stage: 'work', phases: ['START', 'BUILD', 'VERIFY', 'DONE'] }),
});

export function runWorkflowCheck(args, { cwd = process.cwd(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  let json = false;
  for (const arg of args) {
    if (arg === '--json') json = true;
    else {
      stderr.write('Usage: litgrok workflow-check [--json]\n');
      return 64;
    }
  }
  const home = env.HOME || env.USERPROFILE || homedir();
  const gates = {
    hooks_installed: existsSync(join(cwd, '.grok', 'hooks', 'user-prompt-submit.mjs')) || existsSync(join(home, '.grok', 'hooks', 'user-prompt-submit.mjs')),
    rules_installed: existsSync(join(cwd, '.grok', 'rules', '00-litgrok.md')) || existsSync(join(home, '.grok', 'rules', '00-litgrok.md')),
    skills_installed: existsSync(join(cwd, '.grok', 'skills', 'start-work', 'SKILL.md')) || existsSync(join(home, '.grok', 'skills', 'start-work', 'SKILL.md')),
    config_readable: readConfigAll(env) !== null,
    goal_support: existsSync(join(cwd, '.grok', 'hooks', 'lit-loop-goal.mjs')) || existsSync(join(home, '.grok', 'hooks', 'lit-loop-goal.mjs')),
  };
  const missing = Object.entries(gates).filter(([, ok]) => !ok).map(([name]) => name);
  const pass = missing.length === 0;
  if (json) {
    stdout.write(`${JSON.stringify({ status: pass ? 'PASS' : 'FAIL', gates, missing }, null, 2)}\n`);
    return pass ? 0 : 1;
  }
  stdout.write(`${pass ? 'WORKFLOW_CHECK_PASS' : 'WORKFLOW_CHECK_FAIL'}\n`);
  stdout.write(`${Object.entries(gates).map(([k, v]) => `${k}=${v ? 'pass' : 'fail'}`).join(' ')}\n`);
  if (missing.length > 0) stdout.write(`missing=${missing.join(',')}\n`);
  return pass ? 0 : 1;
}

export function runWorkflowStage(args, { cwd = process.cwd(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  const [family, phase, ...rest] = args;
  if (!family || !Object.hasOwn(FAMILIES, family)) {
    stderr.write(`Unknown workflow family "${family ?? ''}". Valid families: ${Object.keys(FAMILIES).join(', ')}\n`);
    return 64;
  }
  const spec = FAMILIES[family];
  if (!phase || !spec.phases.includes(phase)) {
    stderr.write(`Unknown stage "${phase ?? ''}" for ${family}. Valid stages: ${spec.phases.join(', ')}\n`);
    return 64;
  }
  let n = null;
  let total = null;
  let unit = null;
  let sessionId = env.GROK_SESSION_ID || 'default';
  const verdicts = {};
  for (let i = 0; i < rest.length; i += 1) {
    const flag = rest[i];
    const val = rest[i + 1];
    if (flag === '--n' && val !== undefined && /^\d+$/u.test(val)) { n = Number(val); i += 1; }
    else if (flag === '--total' && val !== undefined && /^\d+$/u.test(val)) { total = Number(val); i += 1; }
    else if (flag === '--unit' && val !== undefined && /^[A-Za-z0-9_-]{1,24}$/u.test(val)) { unit = val; i += 1; }
    else if (flag === '--session' && val !== undefined && val.length > 0) { sessionId = val; i += 1; }
    else if (flag === '--verdict' && val !== undefined && /^[A-Za-z0-9_-]+=(?:pass|fail|blocked)$/u.test(val)) {
      const [k, v] = val.split('=');
      verdicts[k] = v;
      i += 1;
    } else {
      stderr.write('Usage: litgrok workflow-stage <family> <stage> [--n N --total M --unit U --verdict name=pass --session ID]\n');
      return 64;
    }
  }
  const hash = createHash('sha256').update(sessionId).digest('hex').slice(0, 32);
  const target = join(cwd, '.grok', 'litgrok', 'session-ledger', `${hash}.workflow.json`);
  const record = {
    schema: WORKFLOW_SCHEMA,
    sessionId,
    stage: spec.stage,
    active: `${family}:${phase}`,
    detail: {
      family,
      phase,
      ...(n !== null ? { n } : {}),
      ...(total !== null ? { total } : {}),
      ...(unit !== null ? { unit } : {}),
      ...(Object.keys(verdicts).length > 0 ? { verdicts } : {}),
    },
    updatedAt: new Date().toISOString(),
  };
  mkdirSync(dirname(target), { recursive: true });
  const tmp = join(dirname(target), `.${basename(target)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(tmp, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(tmp, target);
  } catch (error) {
    try { unlinkSync(tmp); } catch { /* ignore */ }
    stderr.write(`litgrok workflow-stage: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
  stdout.write(`WORKFLOW_STAGE: ${family} ${phase}\n`);
  return 0;
}

// Y02: `litgrok start-work-next [--session-id <id>]`
export function runStartWorkNext(args, { cwd = process.cwd(), env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  let sessionId = env.GROK_SESSION_ID || null;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--session-id' && args[i + 1]) {
      sessionId = args[i + 1];
      i += 1;
    } else {
      stderr.write('Usage: litgrok start-work-next [--session-id <id>]\n');
      return 64;
    }
  }
  // The run is read in the shape the start-work hook stores it (`status: 'active'`, `sessionId`, `plan`), and the
  // next row is the one the hook would serve: open, not skipped, not BLOCKED or IMPOSSIBLE.
  const run = readRun(cwd);
  if (!run || run.status !== 'active') return 0;
  if (sessionId && run.sessionId !== sessionId) return 0;
  if (typeof run.plan !== 'string' || !run.plan) return 0;
  const plan = readPlan(cwd, run.plan);
  if (!plan) return 0;
  const skipped = Array.isArray(run.skipped) ? run.skipped : [];
  const nextRow = plan.rows.find((row) => !row.ticked && !skipped.includes(row.id) && !row.blocked && !row.impossible);
  if (!nextRow) return 0;
  const titleMatch = /^#\s+(.+?)\s*$/mu.exec(readFileSync(plan.absolute, 'utf8'));
  const lines = [
    'LitGrok start-work continuation is active.',
    `Plan: ${run.plan.replaceAll('\\', '/')}`,
    ...(titleMatch ? [`Title: ${titleMatch[1]}`] : []),
    `Next task: ${nextRow.title}`,
    'Check git status, then continue at that task; the plan file holds the rest.',
  ];
  stdout.write(`${lines.join('\n')}\n`);
  return 0;
}
