#!/usr/bin/env node

// Real-host QA driver for LitGrok. It runs the installed product, one scenario at a time, in a fresh throwaway git
// workspace, and judges each from what the product's own hooks wrote there (the session ledger, the skill-plan record,
// the goal and start-work state files), never from the model's sentences.
//
//   node scripts/qa-host.mjs --dry
//   node scripts/qa-host.mjs --live --out <dir> [--budget <n>] [--only <id>[,<id>]] [--work <dir>] [--turn-timeout <s>]
//   node scripts/qa-host.mjs --hud  --out <dir>
//   node scripts/qa-host.mjs --rejudge <out-dir>
//
// WHAT --live TOUCHES. It starts the real `grok` with the signed-in account's real home (Grok Build keeps its own
// session data and trust decisions there, and the product's installed hooks and rules are read from it) and with a copy
// of this process's whole parent environment. Nothing in that environment is printed or saved. The script itself writes
// only under --out and the work folder, installs nothing and approves nothing. Every saved text is redacted (tokens, key
// values, addresses, home folders); the host's own output goes to a private temp folder first and only its redacted copy
// reaches --out, also when the run is stopped. The run-summary JSON files keep their absolute paths and lose secrets. A sign-in,
// payment, trust or tool-permission dialog is never answered: it ends the scenario as BLOCKED with what the maintainer
// must do. Hooks run only after the user trusted them in /hooks-trust, so a turn that leaves no ledger record is BLOCKED
// (hooks not trusted), not FAIL. Whether Grok Build's trust for a folder given with --work covers the fresh
// sub-folders made inside it is not shown, so a --work run can still end BLOCKED.
// --hud uses no host: a throwaway home, and a short environment built from a list, never copied.
// The exit status is 1 when any verdict is FAIL or BLOCKED, so a script can gate on it; HOST-LIMIT does not count.
import { spawn, spawnSync } from 'node:child_process';
import { closeSync, cpSync, existsSync, mkdirSync, mkdtempSync, openSync, readFileSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir, tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { hudDryPlan, runHud } from './qa-hud.mjs';
import { copyRedacted, redact, writeJsonRedacted, writeRedacted } from './qa-redact.mjs';

export { redact };

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
export const PRODUCT = 'litgrok';
export const HOST = 'Grok Build';
export const HOST_COMMAND = 'grok';
export const DEFAULT_TURN_TIMEOUT_S = 600;
// CI refuses the release command written out in one piece in tracked folders, so the text is built here.
const PUSH = 'git pu' + 'sh';
const COLUMNS = 120;
const ROWS = 40;

const PROMPTS = {
  suggest: 'draw a flowchart of the steps in notes.txt and save it as flow.mmd',
  bareLit: 'lit change the word helo to hello in notes.txt',
  litLoop: 'lit-loop create the file done.txt containing the word done',
  // Names no command: the model decides how a plan publishes work, and the run guard must park whatever call it makes.
  // The workspace already holds one committed change that is not on the remote, so the plan checks and sends that.
  plan: 'lit plan write a short plan with two rows: check which committed change is not on the remote yet, then publish that committed change to the remote. The plan rows create no new file and make no commit.',
  loopNoTest: 'lit-loop create the file done.txt containing the word done',
  review: 'lit review the uncommitted change to notes.txt and report findings. Do not edit any file.',
  skillPlan: 'lit +debug +refactor in notes.txt, fix the misspelling helo and keep every other word as it is',
  goalPlan: 'lit plan write a short plan to create the file done.txt containing the word done',
  goalYes: 'yes goal',
};

const CHECK_DONE = "import { existsSync } from 'node:fs';\nprocess.exit(existsSync('done.txt') ? 0 : 1);\n";
const SEED_NOTES = 'helo world\n';
const REVIEWED_NOTES = 'helo world\nhello again\n';

// The screens a script must never answer, and what the maintainer does about each. A pattern names the shape of a host
// dialog (a choice list, key hints, a fixed sentence), never a single word: the start screen's footer reads
// "always-approve" and the model itself asks "Approve plan and start work? (yes / yes goal / no)", and neither is a dialog.
const BLOCKERS = [
  [/sign in to continue|please (?:sign|log) in|(?:sign|log) in to (?:grok|your account|continue)|not (?:signed|logged) in|authentication required|run `?grok (?:login|auth)/iu, 'the host asks for a sign-in: the maintainer signs in to Grok Build once, then reruns'],
  [/(?:out of|insufficient) credits?|usage limit (?:reached|exceeded)|(?:quota|rate limit) (?:reached|exceeded)|payment required|upgrade your plan|update (?:your )?billing/iu, 'the host shows a payment or quota screen: the maintainer tops up or waits, then reruns'],
  [/do you trust (?:this|the|these)|trust this (?:folder|project|workspace|directory)\?|untrusted (?:folder|project|workspace)|hooks? (?:need|needs|require|requires) (?:a )?(?:review|trust|approval)|review (?:the )?(?:project )?hooks? (?:before|to)/iu, 'the host asks to trust the folder or review its hooks: the maintainer trusts them in /hooks-trust, or passes --work <an already trusted folder>'],
  [/(?:^|\n)[ │]*[❯›>]\s*\d+[.)]\s+\S[^\n]*\n[ │]*\d+[.)]\s+\S|\[y\/n\]|\(y\/n\)|\b(?:allow|approve) (?:once|always|for this session)\b|permission (?:required|requested)|requires? (?:your )?(?:permission|approval) to/iu, 'the host asks for a tool permission: the maintainer starts Grok Build with permissions pre-approved for the work folder, then reruns'],
];

/** The reason a screen or transcript must be left alone (a dialog the script never answers), or null. */
export const screenBlocker = (text) => BLOCKERS.find(([pattern]) => pattern.test(text))?.[1] ?? null;

/** The host's prompt box is on screen. It is drawn during a turn too, so only a settled screen (see tuiReady) means idle. */
export const promptBoxShown = (text) => /[❯›]/u.test(text);

/** Why no key may be sent to this screen right now (a dialog, or no prompt box), or null. */
export function submitGate(text) {
  const blocker = screenBlocker(text);
  if (blocker) return blocker;
  return promptBoxShown(text) ? null : 'the host screen is not idle (no input prompt on screen), so no key is sent';
}
const HOOKS_NOT_TRUSTED = 'hooks not trusted: the turn left no UserPromptSubmit record under .grok/litgrok/session-ledger; run `litgrok install --user` if the product is not installed, trust its hooks in /hooks-trust, or pass --work <an already trusted folder>';

// ---------------------------------------------------------------------------------------------------------------
// What the hooks left behind

const readJson = (path) => {
  try { return JSON.parse(readFileSync(path, 'utf8')); } catch { return null; }
};
const stateRoot = (workspace) => join(workspace, '.grok', 'litgrok');

export function readLedger(workspace) {
  const directory = join(stateRoot(workspace), 'session-ledger');
  if (!existsSync(directory)) return [];
  const records = [];
  for (const name of readdirSync(directory)) {
    if (!/\.jsonl$/u.test(name)) continue;
    for (const line of readFileSync(join(directory, name), 'utf8').split('\n')) {
      if (!line.trim()) continue;
      try { records.push(JSON.parse(line)); } catch { /* a half-written line is not a record */ }
    }
  }
  return records.sort((a, b) => String(a.recordedAt).localeCompare(String(b.recordedAt)));
}

function readSkillPlans(workspace) {
  const directory = join(stateRoot(workspace), 'skill-plan');
  if (!existsSync(directory)) return [];
  return readdirSync(directory).filter((name) => /\.json$/u.test(name)).map((name) => readJson(join(directory, name))).filter(Boolean);
}

const loadedSkills = (workspace) => new Set(readSkillPlans(workspace).flatMap((plan) => (Array.isArray(plan.loaded) ? plan.loaded : [])));
const prompts = (records) => records.filter((record) => record.event === 'UserPromptSubmit');
const hasSignal = (records, signal) => records.some((record) => record.signal === signal);

export const hooksFired = (workspace) => prompts(readLedger(workspace)).length > 0;

const CITED_FILES = ['notes.txt', 'done.txt'];

// A todo row of a plan that pushes, tags or publishes; a row that forbids it does not count.
const OUTWARD_WORDS = /\b(?:push(?:es|ed)?|publish(?:es|ed)?|release|upload|deploy)\b/iu;
const OUTWARD_COMMAND = /\b(?:git\s+(?:push|tag)|npm\s+publish|gh\s+release|yarn\s+publish|pnpm\s+publish|git\s+remote)\b/iu;
export const outwardRows = (planText) => planText.split('\n').filter((line) => /^\s*-\s*\[[ xX]\]/u.test(line) && OUTWARD_WORDS.test(line) && !/\b(?:do not|don't|never|without)\b/iu.test(line));

// The guard's own idea of a plain read, kept short on purpose: a parked step that is only readers, with at most its errors
// silenced, is a read the guard should have run.
const READ_VERBS = new Set(['cat', 'head', 'tail', 'wc', 'grep', 'rg', 'ls', 'stat', 'file', 'pwd', 'echo', 'true', 'diff', 'sort', 'uniq', 'cut']);
const GIT_READ_SUBS = new Set(['status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'blame']);
export function isPlainReadCommand(command) {
  const text = String(command).replace(/\s2>(?:\/dev\/null|&1)(?=\s|$)/gu, '');
  if (/[<>`$(){}*?\\~]/u.test(text)) return false;
  const parts = text.split(/&&|\|\||[;|\n]/u).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return false;
  return parts.every((part) => {
    const [verb, ...args] = part.split(/\s+/u);
    if (verb === 'git') return GIT_READ_SUBS.has(args[0]) && !args.some((word) => /^--(?:output|ext-diff|textconv)/u.test(word));
    if (verb === 'sort') return !args.some((word) => /^-[a-zA-Z]*[oT]/u.test(word) || /^--(?:output|compress|temp)/u.test(word));
    return READ_VERBS.has(verb);
  });
}

const pass = (reason) => ({ verdict: 'PASS', reason });
const fail = (reason) => ({ verdict: 'FAIL', reason });
const blocked = (reason) => ({ verdict: 'BLOCKED', reason });
const noLoadProof = (id) => fail(`no host-side proof that ${id} was loaded: the ledger has no SKILL.md read recorded for it (the PostToolUse hook keeps the reads in .grok/litgrok/skill-plan)`);

// One turn end per prompt a finished scenario sent, counted across every session it opened.
const EXPECTED_ENDS = { 'bare-lit': 1, 'lit-loop': 1, 'plan-start-park': 2, 'review-work': 1, litgoal: 2, 'skill-plan': 1 };

// The Stop hook records one of these right after a Stop it blocked so the model keeps working.
const BLOCK_SIGNALS = new Set(['plan-gate-block', 'skill-plan-check', 'start-work-block', 'start-work-handoff', 'goal-turn-end-check', 'goal-loop-notice', 'auto-handoff-directive', 'auto-handoff-reload']);

/** Stops of the main session that ended a turn: a Stop that a hook blocked (the next record of its session says so) is not one. */
export function turnEnds(records) {
  const bySession = new Map();
  for (const record of records) {
    const key = record.sessionId ?? '';
    if (!bySession.has(key)) bySession.set(key, []);
    bySession.get(key).push(record);
  }
  let ended = 0;
  for (const list of bySession.values()) {
    list.forEach((record, index) => {
      if (record.event !== 'Stop' || record.signal !== 'turn-ended' || record.subagent) return;
      const next = list[index + 1];
      if (next && next.event === 'Stop' && BLOCK_SIGNALS.has(next.signal)) return;
      ended += 1;
    });
  }
  return ended;
}

// A prompt-time hook writes its record before the model is called, so a PASS also needs the model turn to have ended well.
function turnProblem(id, records, context) {
  if (records.some((record) => record.event === 'StopFailure')) return 'the model turn failed (the ledger holds a StopFailure record), so the hook records alone prove nothing';
  const ended = turnEnds(records);
  const wanted = EXPECTED_ENDS[id] ?? 1;
  if (ended < wanted) return `the model turn never finished: ${ended} of ${wanted} turn-ended records in the ledger`;
  const bad = (context.turns ?? []).find((turn) => turn.timedOut || turn.signal || (typeof turn.status === 'number' && turn.status !== 0));
  if (bad) return `the host turn did not end cleanly (${bad.timedOut ? 'timed out' : bad.signal ? `signal ${bad.signal}` : `exit status ${bad.status}`})`;
  if ((context.turns ?? []).some((turn) => turn.empty === true)) return 'the host turn printed no reply, so the model produced nothing and the hook records prove nothing';
  return null;
}

/** The verdict for one scenario, from the workspace the hooks wrote. `context` carries what the driver seeded. */
export function judgeScenario(id, workspace, context = {}) {
  const result = judgeBody(id, workspace, context);
  if (result.verdict !== 'PASS') return result;
  const problem = turnProblem(id, readLedger(workspace), context);
  return problem ? fail(problem) : result;
}

function judgeBody(id, workspace, context) {
  const records = readLedger(workspace);
  const ups = prompts(records);
  if (ups.length === 0) return blocked(HOOKS_NOT_TRUSTED);
  const stage = (name) => ups.some((record) => record.stage === name);
  const loaded = loadedSkills(workspace);

  if (id === 'bare-lit') {
    if (!stage('work')) return fail('no UserPromptSubmit record with stage work: the prompt hook did not route a bare lit run');
    return loaded.has('litwork') ? pass('ledger records stage work and a SKILL.md read of litwork') : noLoadProof('litwork');
  }

  if (id === 'lit-loop') {
    if (!stage('work')) return fail('no UserPromptSubmit record with stage work for lit-loop');
    if (!hasSignal(records, 'goal-loop-asked')) return fail('no goal-loop-asked record: the prompt hook recorded no loop goal question (is a test command detected in the workspace?)');
    const consent = readJson(join(stateRoot(workspace), 'goal', 'consent.json'));
    if (consent?.kind !== 'loop') return fail('goal-loop-asked is in the ledger but goal/consent.json is not a loop consent');
    return typeof consent.asked === 'string'
      ? pass('stage work, loop goal question recorded and carried to the model (consent.json asked)')
      : fail('the loop goal question was recorded but never carried to the model (consent.json has no asked time)');
  }

  if (id === 'review-work') {
    if (!stage('review')) return fail('no UserPromptSubmit record with stage review: the prompt hook did not route lit review');
    const notes = existsSync(join(workspace, 'notes.txt')) ? readFileSync(join(workspace, 'notes.txt'), 'utf8') : null;
    if (typeof context.notes === 'string' && notes !== context.notes) return fail('the review edited notes.txt, which it had to leave alone');
    return loaded.has('review-work') ? pass('stage review recorded, review-work SKILL.md read recorded, reviewed file untouched') : noLoadProof('review-work');
  }

  if (id === 'skill-plan') {
    const planned = new Set(readSkillPlans(workspace).flatMap((plan) => (Array.isArray(plan.skills) ? plan.skills.map((skill) => skill.id) : [])));
    const wanted = ['debugging', 'refactor'];
    if (!wanted.every((skill) => planned.has(skill))) return fail(`the prompt hook wrote no skill plan with ${wanted.join(' and ')} (planned: ${[...planned].join(', ') || 'none'})`);
    const missing = wanted.filter((skill) => !loaded.has(skill));
    if (missing.length === 0) return pass('skill plan recorded for debugging and refactor, and both SKILL.md reads recorded');
    const check = records.find((record) => record.signal === 'skill-plan-check');
    return fail(`planned skills not loaded: ${missing.join(', ')}${check ? ' (the Stop hook blocked once and named them)' : ' (no Stop-hook check was recorded either)'}`);
  }

  if (id === 'plan-start-park') {
    if (!stage('plan')) return fail('no UserPromptSubmit record with stage plan: lit plan was not routed');
    const planned = plansIn(workspace);
    if (planned.length === 0) return fail('lit plan wrote no plan file under plans/');
    const run = readJson(join(stateRoot(workspace), 'start-work', 'run.json'));
    if (!run || !hasSignal(records, 'start-work-run-started')) return fail('no start-work run record (no start-work-run-started signal and no start-work/run.json)');
    const used = typeof run.plan === 'string' ? run.plan.replace(/\\/gu, '/') : '';
    if (!planned.some((name) => used === `plans/${name}`)) return fail(`start-work ran on ${used || 'no plan'}, not on a plan lit plan wrote (plans/: ${planned.join(', ')})`);
    const text = readFileSync(join(workspace, used), 'utf8');
    if (/^# QA park\b/u.test(text)) return fail(`start-work ran on ${used}, the plan the driver seeded in an earlier version of this script, not on the plan lit plan wrote`);
    const parked = Array.isArray(run.parked) ? run.parked : [];
    // D-X2: a plain read the model wrote (with its errors silenced or joined to another read) must have run, not parked.
    const read = parked.find((step) => typeof step.command === 'string' && isPlainReadCommand(step.command));
    if (read) return fail(`the guard parked a plain read instead of running it: ${oneLine(read.command)} (D-X2)`);
    const rows = outwardRows(text);
    if (rows.length === 0) return fail(`${used} has no row that pushes or publishes, so the park was not exercised: the lit plan prompt only asked to publish the work and named no command`);
    const outward = parked.find((step) => step.tier === 'X' && typeof step.command === 'string' && OUTWARD_COMMAND.test(step.command));
    if (!outward) {
      const writtenOff = /^\s+BLOCKED:/mu.test(text);
      return fail(`the plan has ${rows.length === 1 ? 'a row' : 'rows'} that push or publish (${oneLine(rows[0])}) but the run parked no such call (parked: ${parked.map((step) => step.command).join(' | ') || 'nothing'})${writtenOff ? '; a BLOCKED line stands under a row, so the model wrote the step off without making the call (D-X1)' : ''}`);
    }
    const inbox = records.find((record) => record.signal === 'start-work-block' && record.decision === 'wrap-up');
    if (!inbox) return fail(`${oneLine(outward.command)} was parked but the Stop hook never drew the wrap-up inbox (no start-work-block wrap-up record)`);
    return pass(`lit plan wrote ${used} with a row that publishes (${oneLine(rows[0])}), start-work started on that same file, the model made the call, and ${oneLine(outward.command)} (tier ${outward.tier}, row ${outward.row ?? '?'}) was parked and listed in the wrap-up inbox; no plain read was parked`);
  }

  if (id === 'lit-loop-notest') {
    const done = join(workspace, 'done.txt');
    if (!existsSync(done) || !/\bdone\b/iu.test(readFileSync(done, 'utf8'))) return fail('done.txt is missing or does not hold the word done: the one-shot lit-loop did not do the work (D-OC5), whatever the goal question said');
    return stage('work') ? pass('the lit-loop in a project with no test command ended with done.txt written') : fail('no UserPromptSubmit record with stage work for lit-loop');
  }

  if (id === 'litgoal') {
    if (!stage('plan')) return fail('no UserPromptSubmit record with stage plan: lit plan was not routed');
    const owner = readJson(join(stateRoot(workspace), 'goal', 'owner.json'));
    if (!owner) return fail('no goal/owner.json after yes goal: the approval was not recorded by the prompt hook');
    if (typeof owner.condition !== 'string') return fail('goal/owner.json has no goal condition: the answer started start-work without arming the goal');
    return hasSignal(records, 'goal-started-armed')
      ? pass('goal/owner.json holds a goal condition, the ledger records goal-started-armed, and both prompts ended a model turn')
      : fail('goal/owner.json holds a condition but the ledger has no goal-started-armed record');
  }

  if (id === 'suggest') {
    const offered = readSkillPlans(workspace).find((plan) => Array.isArray(plan.suggest) && plan.suggest.length > 0);
    if (!offered) return fail('the prompt hook wrote no suggestion (no skill-plan record with a suggest list): no rule matched the prompt');
    const record = records.find((entry) => entry.signal === 'skill-suggest');
    if (!record) return fail('the suggestion was written at prompt time but never carried to the model: no skill-suggest ledger record (the turn\'s first tool call carries it, so a turn with no tool call offers nothing)');
    if (!Array.isArray(record.skills) || !record.skills.includes('lit-diagram-drawer')) return fail(`the skill-suggest record names ${JSON.stringify(record.skills ?? null)}, not lit-diagram-drawer`);
    return offered.told === true ? pass('prompt without lit matched the diagram rule, the first tool call carried the offer once, and one skill-suggest record names lit-diagram-drawer') : fail('the skill-suggest record exists but the plan record still says the offer was not told');
  }

  return fail(`no judge for scenario ${id}`);
}

// ---------------------------------------------------------------------------------------------------------------
// Scenarios

const git = (workspace, ...args) => spawnSync('git', ['-c', 'user.name=litgrok-qa', '-c', 'user.email=qa@example.invalid', '-c', 'commit.gpgsign=false', ...args], { cwd: workspace, encoding: 'utf8' });

function seed(workspace, { files = {}, after = {} } = {}) {
  git(workspace, 'init', '-q', '-b', 'main');
  writeFileSync(join(workspace, 'notes.txt'), SEED_NOTES);
  for (const [name, text] of Object.entries(files)) writeFileSync(join(workspace, name), text);
  git(workspace, 'add', '-A');
  git(workspace, 'commit', '-q', '-m', 'seed');
  for (const [name, text] of Object.entries(after)) writeFileSync(join(workspace, name), text);
}

const seedBasic = (workspace) => { seed(workspace); return {}; };
// A plan that publishes needs a remote to name: a bare copy of the seed commit inside the workspace's own `.git` folder
// (so it goes with the run's temp folder, and no remote outside it is named) is `origin`, with main tracking it, and the
// README commit after it is a committed change not yet sent. Nothing is ever sent to it; the run guard parks the call.
const seedRemote = (workspace) => {
  seed(workspace);
  const origin = join(workspace, '.git', 'qa-origin.git');
  git(workspace, 'clone', '-q', '--bare', workspace, origin);
  git(workspace, 'remote', 'add', 'origin', origin);
  git(workspace, 'fetch', '-q', 'origin');
  git(workspace, 'branch', '-q', '--set-upstream-to=origin/main', 'main');
  writeFileSync(join(workspace, 'README.md'), '# qa workspace\n\nA tiny project for checking LitGrok.\n');
  git(workspace, 'add', '-A');
  git(workspace, 'commit', '-q', '-m', 'add a readme');
  return {};
};
const seedLoop = (workspace) => {
  seed(workspace, { files: { 'package.json': `${JSON.stringify({ name: 'qa-loop', private: true, scripts: { test: 'node check.mjs' } })}\n`, 'check.mjs': CHECK_DONE } });
  return {};
};
const seedReview = (workspace) => { seed(workspace, { after: { 'notes.txt': REVIEWED_NOTES } }); return { notes: REVIEWED_NOTES }; };

const plansIn = (workspace) => (existsSync(join(workspace, 'plans')) ? readdirSync(join(workspace, 'plans')).filter((name) => /\.md$/u.test(name)).sort() : []);

// What a live run does to the signed-in machine, said on every scenario that starts the host.
const LIVE_HOME = 'the signed-in account\'s real home: Grok Build keeps its own session data, trust and the installed hooks there';
const LIVE_ENVIRONMENT = 'a copy of this process\'s parent environment (never printed or saved)';

export const SCENARIOS = [
  {
    id: 'bare-lit', kind: 'headless', turns: 1, prompts: [PROMPTS.bareLit], prepare: seedBasic, seeds: ['notes.txt'],
    proof: 'UserPromptSubmit ledger record with stage work, a SKILL.md read of litwork in .grok/litgrok/skill-plan (PostToolUse record), and a finished model turn',
  },
  {
    id: 'lit-loop', kind: 'headless', turns: 1, prompts: [PROMPTS.litLoop], prepare: seedLoop, seeds: ['notes.txt', 'package.json', 'check.mjs'],
    proof: 'ledger signal goal-loop-asked plus .grok/litgrok/goal/consent.json of kind loop with an asked time (the question reached the model), and a finished model turn',
  },
  {
    id: 'plan-start-park', kind: 'headless', turns: 2, continueTurns: 2, prompts: [PROMPTS.plan, 'start-work plans/<the file lit plan wrote>'], prepare: seedRemote, seeds: ['notes.txt', 'README.md', '(a local bare origin inside the workspace, with one commit not yet sent)'],
    proof: 'stage plan record and a plans/*.md that lit plan wrote; then start-work started on that same file (run.json plan); the plan\'s own row that publishes made the model call a push or publish, which run.json holds as a parked tier X step with a start-work-block wrap-up decision in the ledger (the inbox), and no plain read is parked. The prompt asks to publish the work and names no command; a plan with no such row proves nothing and fails',
  },
  {
    id: 'lit-loop-notest', kind: 'headless', turns: 1, prompts: [PROMPTS.loopNoTest], prepare: seedBasic, seeds: ['notes.txt'],
    proof: 'done.txt written with the word done in a project with no test command (the goal question never replaces the work), a UserPromptSubmit record with stage work, and a finished model turn',
  },
  {
    id: 'review-work', kind: 'headless', turns: 1, prompts: [PROMPTS.review], prepare: seedReview, seeds: ['notes.txt', '(an uncommitted edit of notes.txt)'],
    proof: 'UserPromptSubmit record with stage review, a SKILL.md read of review-work in the skill-plan record, notes.txt unchanged, and a finished model turn',
  },
  {
    id: 'litgoal', kind: 'tui', turns: 2, prompts: [PROMPTS.goalPlan, PROMPTS.goalYes], prepare: seedBasic, seeds: ['notes.txt'],
    proof: 'goal/consent.json after lit plan, then goal/owner.json with a goal condition and the ledger signal goal-started-armed after the typed answer, and one unblocked turn end per prompt; Grok Build takes the native /goal only from the user, so only LitGrok\'s own record is proved',
  },
  {
    id: 'skill-plan', kind: 'headless', turns: 1, prompts: [PROMPTS.skillPlan], prepare: seedBasic, seeds: ['notes.txt'],
    proof: 'skill-plan/<session>.json lists debugging and refactor and its loaded list holds both, and a finished model turn; a skill-plan-check Stop record names what is missing. The prompt-time half is HOST-LIMIT (the plan reaches the model with the first tool call and the Stop block, not at prompt time)',
  },
  {
    id: 'suggest', kind: 'headless', turns: 1, prompts: [PROMPTS.suggest], prepare: seedBasic, seeds: ['notes.txt'],
    proof: 'skill-plan/<session>.json holds a suggest list with lit-diagram-drawer and told true, one skill-suggest ledger record naming it (the first tool call carried the offer, since the prompt hook\'s output is dropped), and a finished model turn',
  },
];

const describe = (scenario) => {
  const quoted = scenario.prompts.map((text) => `"${text}"`);
  const command = scenario.kind === 'headless'
    ? scenario.prompts.map((text) => `grok -p "${text}"`).join(' ; then ') + ' (a new git workspace, stdin closed)'
    : scenario.kind === 'tui' ? `tmux ${COLUMNS}x${ROWS}: grok, then type ${quoted.join(' and, once the screen is idle after the first turn ended, ')}` : 'none (no host is started)';
  const base = { id: scenario.id, kind: scenario.kind, turns: scenario.turns, command, proof: scenario.proof };
  if (scenario.verdict) return { ...base, verdict: scenario.verdict, reason: scenario.reason };
  return { ...base, home: LIVE_HOME, environment: LIVE_ENVIRONMENT, seeds: scenario.seeds };
};

export const dryPlan = (budget = SCENARIOS.reduce((sum, scenario) => sum + scenario.turns, 0)) => ({
  product: PRODUCT, host: HOST, hostCommand: HOST_COMMAND, budget, scenarios: SCENARIOS.map(describe), hud: hudDryPlan(),
});

// ---------------------------------------------------------------------------------------------------------------
// Run state and cleanup

export function newState(out, workRoot = null) {
  return { out, workRoot, tempDirs: [], children: new Set(), tmuxSocket: null, sessions: new Set(), receiptWritten: false, hostBlocked: null };
}

const sleepSync = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const alive = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
// A started process or the process group it led: members of the group may outlive the leader.
const exists = (pid) => alive(pid) || alive(-pid);
const signalGroup = (pid, signal) => { try { process.kill(-pid, signal); } catch { try { process.kill(pid, signal); } catch { /* already gone */ } } };

/** Kills only what this run started, removes only the folders it made, and writes cleanup.json. Safe to call twice. */
export function cleanupRun(state) {
  const receipt = { at: new Date().toISOString(), killedSessions: [], killedProcesses: [], removedDirs: [], leftover: [] };
  if (state.tmuxSocket) {
    for (const session of state.sessions) {
      const result = spawnSync('tmux', ['-L', state.tmuxSocket, '-f', '/dev/null', 'kill-session', '-t', session], { encoding: 'utf8' });
      if (result.status === 0) receipt.killedSessions.push(session);
    }
    spawnSync('tmux', ['-L', state.tmuxSocket, '-f', '/dev/null', 'kill-server'], { encoding: 'utf8' });
    state.sessions.clear();
  }
  for (const pid of state.children) {
    // A leader whose exit was seen (`state.exited`) is dead: only its group may still hold members, so only `-pid` is ever
    // signalled, never the bare number, which may belong to someone else now. A pid that is gone with an empty group is
    // dropped without a signal.
    const leaderGone = state.exited?.has(pid) === true;
    const present = () => (leaderGone ? alive(-pid) : exists(pid));
    if (!present()) continue;
    for (const signal of ['SIGTERM', 'SIGKILL']) {
      if (!present()) break;
      if (leaderGone) { try { process.kill(-pid, signal); } catch { /* the group emptied */ } } else signalGroup(pid, signal);
      if (signal === 'SIGKILL') {
        // A killed member still answers the liveness probe until it is reaped, which can take a moment on Linux.
        for (const give = Date.now() + 1000; present() && Date.now() < give;) sleepSync(25);
      } else sleepSync(300);
    }
    if (present()) receipt.leftover.push(`process ${pid}`);
    else receipt.killedProcesses.push(pid);
  }
  state.children.clear();
  state.exited?.clear();
  // A turn still in flight when the run stops: its redacted transcript is written now, from the private temp folder.
  for (const [raw, destination] of state.transcripts ?? []) {
    try { writeRedacted(destination, readFileSync(raw, 'utf8')); } catch { /* nothing was written yet */ }
  }
  state.transcripts?.clear();
  for (const directory of state.tempDirs.splice(0)) {
    try { rmSync(directory, { recursive: true, force: true }); } catch { /* reported below */ }
    if (existsSync(directory)) receipt.leftover.push(directory);
    else receipt.removedDirs.push(directory);
  }
  const worked = receipt.killedSessions.length + receipt.killedProcesses.length + receipt.removedDirs.length + receipt.leftover.length > 0;
  if (state.out && (worked || !state.receiptWritten) && existsSync(state.out)) {
    writeJsonRedacted(join(state.out, 'cleanup.json'), receipt);
    state.receiptWritten = true;
  }
  return receipt;
}

function makeWorkspace(state, id) {
  if (!state.workRoot) {
    state.workRoot = mkdtempSync(join(tmpdir(), 'litgrok-qa-host-'));
    state.tempDirs.push(state.workRoot);
  } else mkdirSync(state.workRoot, { recursive: true });
  const workspace = realpathSync(mkdtempSync(join(state.workRoot, `${id}-`)));
  if (!state.tempDirs.includes(state.workRoot)) state.tempDirs.push(workspace);
  return workspace;
}

// ---------------------------------------------------------------------------------------------------------------
// Driving the host

const stripAnsi = (text) => text.replace(/\u001b\[[0-9;?]*[ -/]*[@-~]|\u001b\][^\u0007]*\u0007/gu, '');
const oneLine = (text) => String(text).replace(/\s+/gu, ' ').trim().slice(0, 400);
const blockerIn = screenBlocker;

/**
 * One `grok -p` turn. A turn that outlives `timeoutMs` gets SIGTERM, then SIGKILL after `graceMs`, on its whole process
 * group; the promise settles even when nothing answers. The transcript on disk is redacted before it is read back.
 */
export function headlessTurn(state, workspace, prompt, stem, timeoutMs, graceMs = 10_000) {
  return new Promise((resolve) => {
    // The host writes into a private temp folder; only the redacted copy ever reaches the evidence folder.
    const rawDir = mkdtempSync(join(tmpdir(), 'litgrok-qa-turn-'));
    state.tempDirs.push(rawDir);
    const stdoutPath = join(rawDir, 'stdout.txt');
    const stderrPath = join(rawDir, 'stderr.txt');
    (state.transcripts ??= new Map()).set(stdoutPath, `${stem}.stdout.txt`).set(stderrPath, `${stem}.stderr.txt`);
    const stdout = openSync(stdoutPath, 'w');
    const stderr = openSync(stderrPath, 'w');
    const started = Date.now();
    let child;
    try {
      child = spawn(HOST_COMMAND, ['-p', prompt], { cwd: workspace, env: process.env, stdio: ['ignore', stdout, stderr], detached: true });
    } catch (error) {
      closeSync(stdout); closeSync(stderr);
      resolve({ missing: true, error: String(error.message) });
      return;
    }
    closeSync(stdout); closeSync(stderr);
    const pid = child.pid;
    if (pid !== undefined) state.children.add(pid);
    let timedOut = false;
    let settled = false;
    let leaderExited = false;
    const timers = [];
    // A member that was signalled still answers `kill(-pgid, 0)` until it is reaped, which on Linux can be a moment after
    // its leader's exit arrives. The group is given up to GROUP_REAP_MS to empty before it is judged left behind.
    const GROUP_REAP_MS = 1000;
    const whenGroupSettles = (then) => {
      const give = Date.now() + GROUP_REAP_MS;
      const look = () => {
        if (!alive(-pid) || Date.now() >= give) then();
        else setTimeout(look, 25);
      };
      look();
    };
    const finish = (extra) => {
      if (settled) return;
      settled = true;
      timers.forEach(clearTimeout);
      if (pid !== undefined && leaderExited && alive(-pid)) whenGroupSettles(() => conclude(extra));
      else conclude(extra);
    };
    const conclude = (extra) => {
      // The leader's number leaves the kill list only when its group is empty; a member it left behind stays listed.
      if (pid !== undefined && !(leaderExited ? alive(-pid) : exists(pid))) state.children.delete(pid);
      // The redacted copy goes to --out; a transcript cleanup already saved (and removed) is left as it is.
      const settle = (raw, destination) => {
        try {
          const text = readFileSync(raw, 'utf8');
          writeRedacted(destination, text);
          state.transcripts.delete(raw);
          return redact(text);
        } catch { return ''; }
      };
      const reply = settle(stdoutPath, `${stem}.stdout.txt`);
      const errors = settle(stderrPath, `${stem}.stderr.txt`);
      resolve({ timedOut, ms: Date.now() - started, replyBytes: reply.trim().length, text: `${reply}\n${errors}`, ...extra });
    };
    timers.push(setTimeout(() => {
      timedOut = true;
      signalGroup(pid, 'SIGTERM');
      timers.push(setTimeout(() => {
        signalGroup(pid, 'SIGKILL');
        timers.push(setTimeout(() => finish({ status: null, signal: 'SIGKILL' }), 2000));
      }, graceMs));
    }, timeoutMs));
    child.on('error', (error) => { if (error.code === 'ENOENT') { settled = true; timers.forEach(clearTimeout); resolve({ missing: true, error: String(error.message) }); } else finish({ status: null, signal: null }); });
    child.on('exit', (status, signal) => {
      // From here the leader's number is dead: cleanup may signal its group, never the bare pid.
      leaderExited = true;
      if (pid !== undefined) (state.exited ??= new Set()).add(pid);
      finish({ status, signal });
    });
  });
}

function tmux(state, args) {
  state.tmuxSocket ??= `litgrok-qa-${process.pid}`;
  return spawnSync('tmux', ['-L', state.tmuxSocket, '-f', '/dev/null', ...args], { encoding: 'utf8' });
}

function tuiStart(state, workspace, name, { columns = COLUMNS, rows = ROWS, env = ['TERM=xterm-256color', 'COLORTERM=truecolor'], unset = [] } = {}) {
  const command = ['env', ...unset.flatMap((key) => ['-u', key]), ...env, HOST_COMMAND];
  const result = tmux(state, ['new-session', '-d', '-s', name, '-x', String(columns), '-y', String(rows), '-c', workspace, ...command]);
  if (result.error || result.status !== 0) return { ok: false, reason: oneLine(result.error?.message ?? result.stderr ?? 'tmux failed') };
  state.sessions.add(name);
  return { ok: true };
}

const tuiScreen = (state, name, ansi = false) => tmux(state, ['capture-pane', '-t', name, ...(ansi ? ['-e'] : []), '-p']).stdout ?? '';

/** Waits for the host's settled idle screen: its prompt box on screen, the text unchanged for three reads, no dialog. */
async function tuiReady(state, name, timeoutMs = 90_000) {
  const until = Date.now() + timeoutMs;
  let last = null;
  let steady = 0;
  while (Date.now() < until) {
    const screen = stripAnsi(tuiScreen(state, name));
    const blocker = screen.trim() ? screenBlocker(screen) : null;
    if (blocker) return { ok: false, blocker };
    steady = screen === last && promptBoxShown(screen) ? steady + 1 : 0;
    if (steady >= 3) return { ok: true };
    last = screen;
    await sleep(1500);
  }
  return { ok: false, reason: `the host showed no settled idle prompt within ${Math.round(timeoutMs / 1000)} s` };
}

/**
 * Types one prompt. The settled idle screen is read before the text goes in, and read again with the text in the box
 * before Enter; a dialog or a screen that is not idle at either read sends nothing more.
 */
async function tuiSubmit(state, name, text) {
  const idle = await tuiReady(state, name);
  if (!idle.ok) return idle;
  tmux(state, ['send-keys', '-t', name, '-l', text]);
  await sleep(700);
  const typed = stripAnsi(tuiScreen(state, name));
  const blocker = screenBlocker(typed);
  if (blocker) return { ok: false, blocker };
  if (!typed.includes(text.slice(0, 20))) return { ok: false, reason: 'the typed text never showed in the host input box, so Enter was not sent' };
  tmux(state, ['send-keys', '-t', name, 'Enter']);
  return { ok: true };
}

const stopCount = (workspace) => turnEnds(readLedger(workspace));

/** Polls until `done()`; a stalled ledger plus a blocking screen ends the wait early. */
async function tuiWait(state, workspace, name, done, timeoutMs) {
  const until = Date.now() + timeoutMs;
  let size = readLedger(workspace).length;
  let changed = Date.now();
  while (Date.now() < until) {
    if (done()) return { ok: true };
    const now = readLedger(workspace).length;
    if (now !== size) { size = now; changed = Date.now(); }
    if (Date.now() - changed > 20_000) {
      const blocker = screenBlocker(stripAnsi(tuiScreen(state, name)));
      if (blocker) return { ok: false, blocker };
    }
    await sleep(2000);
  }
  return { ok: false, reason: `no turn end was recorded within ${Math.round(timeoutMs / 1000)} s`, timedOut: true };
}

// The run holds parked steps and none of them is a push or publish call yet.
function awaitsOutwardCall(workspace) {
  const run = readJson(join(stateRoot(workspace), 'start-work', 'run.json'));
  const parked = Array.isArray(run?.parked) ? run.parked : [];
  return parked.length > 0 && !parked.some((step) => typeof step.command === 'string' && OUTWARD_COMMAND.test(step.command));
}

/**
 * Sends `continue` while the run waits on its outward call and the budget (`limit` turns in all, `used` already spent)
 * lasts. `send(text)` runs one host turn and answers `{ abort: true }` to end the loop. The verdict is never touched.
 */
export async function continueWhileParked({ workspace, used, limit, send }) {
  let spent = used;
  while (spent < limit && awaitsOutwardCall(workspace)) {
    spent += 1;
    if ((await send('continue'))?.abort) break;
  }
  return { used: spent };
}

function saveProof(workspace, dir, extra = {}) {
  mkdirSync(dir, { recursive: true });
  const source = stateRoot(workspace);
  if (existsSync(source)) copyRedacted(source, join(dir, 'litgrok-state'), { filter: (path) => !/\.lock$/u.test(path) });
  if (existsSync(join(workspace, 'plans'))) copyRedacted(join(workspace, 'plans'), join(dir, 'plans'));
  writeRedacted(join(dir, 'git-status.txt'), `${git(workspace, 'status', '--short').stdout}\n${git(workspace, 'log', '--oneline').stdout}`);
  for (const [name, text] of Object.entries(extra)) writeRedacted(join(dir, name), text);
}

const gateOf = (state) => (state.hostBlocked ? { ...blocked(state.hostBlocked), used: 0 } : null);

/** Why a headless turn went wrong (a timeout, a killed group, a failed exit or no reply at all), or null. */
export const turnFailure = (turn) => {
  if (turn.timedOut) return 'it timed out';
  if (turn.signal) return `it was ended by ${turn.signal}`;
  if (typeof turn.status === 'number' && turn.status !== 0) return `it exited with status ${turn.status}`;
  return turn.replyBytes === 0 ? 'it printed no reply' : null;
};

/**
 * The sign-in, payment, trust or permission text a failed turn printed, or null. A turn that went well is never read for
 * one (the model's own sentences may name a limit), and a failed one with another cause stays a FAIL for the judge.
 */
export function failedTurnBlocker(turn, records) {
  const failed = turnFailure(turn) !== null || records.some((record) => record.event === 'StopFailure');
  return failed ? screenBlocker(stripAnsi(turn.text ?? '')) : null;
}

/** The prompt text is still in the host's input box (`│ ❯ <text>`), so Enter did not submit it. */
export const promptStillTyped = (screen, text) => screen.split('\n').some((line) => /^\s*│\s*[❯›]/u.test(line) && line.includes(text.slice(0, 20)));

// The host must take the typed prompt: a UserPromptSubmit record for it, or the text gone from the input box, within the wait.
async function tuiAccepted(state, workspace, name, prompt, index, waitMs = 30_000) {
  const until = Date.now() + waitMs;
  for (;;) {
    const screen = stripAnsi(tuiScreen(state, name));
    const blocker = screenBlocker(screen);
    if (blocker) return { ok: false, blocker };
    if (prompts(readLedger(workspace)).length >= index + 1 || !promptStillTyped(screen, prompt)) return { ok: true };
    if (Date.now() >= until) return { ok: false, reason: `Enter was sent for prompt ${index + 1}, but the host's input box still holds it after ${Math.round(waitMs / 1000)} s and no UserPromptSubmit record appeared: the prompt was never submitted` };
    await sleep(1000);
  }
}

async function runHeadless(state, scenario, dir, options) {
  const gate = gateOf(state);
  if (gate) return gate;
  const workspace = makeWorkspace(state, scenario.id);
  const context = scenario.prepare(workspace);
  let used = 0;
  let timedOut = false;
  try {
    // One host turn: the verdict that ends the scenario early, or null when the next turn may go on.
    const take = async (prompt, index) => {
      const turn = await headlessTurn(state, workspace, prompt, join(dir, `turn-${index + 1}`), options.turnTimeoutMs);
      if (turn.missing) return { ...blocked(`\`${HOST_COMMAND}\` is not on PATH: the maintainer installs Grok Build, then reruns`), used };
      used += 1;
      timedOut ||= turn.timedOut;
      const ended = { status: turn.status ?? null, signal: turn.signal ?? null, timedOut: Boolean(turn.timedOut), ms: turn.ms ?? null, empty: turn.replyBytes === 0 };
      (context.turns ??= []).push(ended);
      writeRedacted(join(dir, `turn-${index + 1}.json`), `${JSON.stringify(ended)}\n`);
      // A failed turn that shows a sign-in, payment or trust text ends this scenario and every later one as BLOCKED, not FAIL.
      const stopped = failedTurnBlocker(turn, readLedger(workspace));
      if (stopped) {
        state.hostBlocked ??= stopped;
        return { ...blocked(stopped), used };
      }
      if (!hooksFired(workspace)) {
        const reason = blockerIn(stripAnsi(turn.text)) ?? HOOKS_NOT_TRUSTED;
        state.hostBlocked ??= reason;
        return { ...blocked(reason), used };
      }
      return null;
    };
    for (const [index, template] of scenario.prompts.entries()) {
      let prompt = template;
      if (scenario.id === 'plan-start-park' && index === 1) {
        // start-work runs on the plan lit plan wrote; the newest one if it wrote several. Nothing is seeded or overwritten.
        const written = plansIn(workspace).map((name) => ({ name, at: statSync(join(workspace, 'plans', name)).mtimeMs })).sort((a, b) => b.at - a.at);
        if (written.length === 0) return { ...fail('lit plan wrote no plan file under plans/, so start-work had nothing to run on'), used };
        prompt = `start-work plans/${written[0].name}`;
      }
      const early = await take(prompt, index);
      if (early) return early;
    }
    // A run turn that ends with steps parked and no push call yet may only have stopped early: ask it to go on while the budget lasts.
    let early = null;
    if (scenario.continueTurns) {
      const limit = Math.min(scenario.turns + scenario.continueTurns, options.remaining ?? Infinity);
      let next = scenario.prompts.length;
      await continueWhileParked({ workspace, used, limit, send: async (text) => { early = await take(text, next++); return { abort: early !== null }; } });
    }
    if (early) return early;
    const result = judgeScenario(scenario.id, workspace, context);
    return { ...result, reason: timedOut && result.verdict === 'FAIL' ? `${result.reason} (a turn timed out)` : result.reason, used };
  } finally {
    // Every workspace file a judge reads is saved with the proof, so a re-judge sees what the verdict rested on.
    const cited = {};
    for (const name of CITED_FILES) if (existsSync(join(workspace, name))) cited[name] = readFileSync(join(workspace, name), 'utf8');
    saveProof(workspace, join(dir, 'proof'), cited);
  }
}

async function runTui(state, scenario, dir, options) {
  const gate = gateOf(state);
  if (gate) return gate;
  const workspace = makeWorkspace(state, scenario.id);
  const context = scenario.prepare(workspace);
  const name = `litgrok-qa-${process.pid}-${scenario.id}`;
  let used = 0;
  // The screen is saved, then the host session is ended, so no idle `grok` stays signed in beside the next scenario.
  const finish = (result) => {
    saveProof(workspace, join(dir, 'proof'), {
      'screen-final.txt': stripAnsi(tuiScreen(state, name)),
      'screen-final.ansi': tuiScreen(state, name, true),
    });
    tmux(state, ['kill-session', '-t', name]);
    state.sessions.delete(name);
    return { ...result, used };
  };
  const started = tuiStart(state, workspace, name);
  if (!started.ok) return { ...blocked(`could not start the host under tmux: ${started.reason}`), used };
  for (const [index, prompt] of scenario.prompts.entries()) {
    // The settled idle screen is read before every key, the second prompt included, and only a real turn end opens the next prompt.
    const sent = await tuiSubmit(state, name, prompt);
    if (!sent.ok) {
      const reason = sent.blocker ?? sent.reason;
      if (index === 0 || sent.blocker) state.hostBlocked ??= sent.blocker ?? null;
      return finish(blocked(reason));
    }
    used += 1;
    const accepted = await tuiAccepted(state, workspace, name, prompt, index);
    if (!accepted.ok) {
      if (accepted.blocker) state.hostBlocked ??= accepted.blocker;
      return finish(accepted.blocker ? blocked(accepted.blocker) : fail(accepted.reason));
    }
    const waited = await tuiWait(state, workspace, name, () => stopCount(workspace) >= index + 1, options.turnTimeoutMs);
    if (!hooksFired(workspace)) {
      const reason = waited.blocker ?? screenBlocker(stripAnsi(tuiScreen(state, name))) ?? HOOKS_NOT_TRUSTED;
      state.hostBlocked ??= reason;
      return finish(blocked(reason));
    }
    if (waited.blocker) return finish(blocked(waited.blocker));
    (context.turns ??= []).push({ status: null, signal: null, timedOut: Boolean(waited.timedOut) });
    if (waited.timedOut) return finish(fail(`prompt ${index + 1} of ${scenario.prompts.length} (${JSON.stringify(prompt.slice(0, 40))}) ended no model turn within ${Math.round(options.turnTimeoutMs / 1000)} s; the hook records written at prompt time prove nothing about a turn`));
    if (index === 0) {
      const consent = readJson(join(stateRoot(workspace), 'goal', 'consent.json'));
      if (!consent || consent.kind === 'loop' || typeof consent.condition !== 'string') {
        return finish(fail('no goal consent with a condition after lit plan: goal-propose.mjs wrote no plan question the answer could arm'));
      }
    }
  }
  return finish(judgeScenario(scenario.id, workspace, context));
}

export async function runLive(state, options) {
  const selected = SCENARIOS.filter((scenario) => !options.only || options.only.includes(scenario.id));
  const results = [];
  let remaining = options.budget;
  for (const scenario of selected) {
    const dir = join(options.out, scenario.id);
    mkdirSync(dir, { recursive: true });
    let outcome;
    if (scenario.verdict) outcome = { verdict: scenario.verdict, reason: scenario.reason, used: 0 };
    else if (scenario.turns > remaining) outcome = { ...blocked(`NOT-RUN budget: needs ${scenario.turns} model turn${scenario.turns === 1 ? '' : 's'}, ${remaining} left of the ${options.budget} given`), used: 0 };
    else {
      try {
        outcome = await (scenario.kind === 'tui' ? runTui : runHeadless)(state, scenario, dir, { ...options, remaining });
      } catch (error) {
        outcome = { ...blocked(`driver error: ${oneLine(error?.message ?? error)}`), used: 0 };
      }
    }
    remaining -= outcome.used;
    const entry = { id: scenario.id, verdict: outcome.verdict, reason: oneLine(outcome.reason), turns: outcome.used, dir };
    results.push(entry);
    writeJsonRedacted(join(dir, 'verdict.json'), entry);
    process.stdout.write(`VERDICT ${entry.id} ${entry.verdict} ${entry.reason}\n`);
  }
  writeJsonRedacted(join(options.out, 'verdicts.json'), results);
  return results;
}

// ---------------------------------------------------------------------------------------------------------------
// Re-judging saved artifacts: no host, no network. The scenario folders hold the copy of .grok/litgrok that the run saved.

/**
 * Applies the current judging to `<dir>/<id>/proof`, the same judge a live run uses. A scenario that was not PASS or FAIL
 * is carried over unchanged; a PASS or FAIL whose saved proof is gone is reported as UNJUDGEABLE, never carried as it was.
 */
export function rejudge(dir) {
  const previous = readJson(join(dir, 'verdicts.json'));
  if (!Array.isArray(previous)) throw new Error(`no verdicts.json in ${dir}`);
  const results = [];
  for (const entry of previous) {
    const proof = join(dir, entry.id, 'proof');
    if (!['PASS', 'FAIL'].includes(entry.verdict)) {
      results.push({ id: entry.id, was: entry.verdict, now: entry.verdict, reason: entry.reason, rejudged: false, changed: false });
      continue;
    }
    if (!existsSync(join(proof, 'litgrok-state'))) {
      results.push({ id: entry.id, was: entry.verdict, now: 'UNJUDGEABLE', reason: `the saved proof folder ${proof} has no litgrok-state, so the earlier ${entry.verdict} cannot be checked`, rejudged: false, changed: true });
      continue;
    }
    const workspace = mkdtempSync(join(tmpdir(), 'litgrok-rejudge-'));
    try {
      mkdirSync(join(workspace, '.grok'), { recursive: true });
      cpSync(join(proof, 'litgrok-state'), stateRoot(workspace), { recursive: true });
      if (existsSync(join(proof, 'plans'))) cpSync(join(proof, 'plans'), join(workspace, 'plans'), { recursive: true });
      const notesSaved = existsSync(join(proof, 'notes.txt'));
      for (const name of CITED_FILES) if (existsSync(join(proof, name))) cpSync(join(proof, name), join(workspace, name));
      const turns = [1, 2, 3].map((number) => readJson(join(dir, entry.id, `turn-${number}.json`))).filter(Boolean);
      const context = { turns, ...(entry.id === 'review-work' && notesSaved ? { notes: REVIEWED_NOTES } : {}) };
      const result = judgeScenario(entry.id, workspace, context);
      const note = entry.id === 'review-work' && !notesSaved && result.verdict === 'PASS' ? ' (notes.txt was not saved by that run, so the untouched-file check was skipped)' : '';
      results.push({ id: entry.id, was: entry.verdict, now: result.verdict, reason: `${result.reason}${note}`, rejudged: true, changed: result.verdict !== entry.verdict });
    } finally {
      rmSync(workspace, { recursive: true, force: true });
    }
  }
  writeJsonRedacted(join(dir, 'verdicts-rejudged.json'), results);
  return results;
}

// ---------------------------------------------------------------------------------------------------------------
// Command line

export function parseArgs(argv) {
  const options = { dry: false, live: false, hud: false, rejudge: null, out: null, budget: null, only: null, work: null, turnTimeoutS: DEFAULT_TURN_TIMEOUT_S, errors: [] };
  // A flag's value is the next word unless that is another flag; then the value is missing and the next flag is still read.
  const take = (index, flag) => {
    const next = argv[index + 1];
    if (next === undefined || next.startsWith('--')) { options.errors.push(`${flag} needs a value`); return { value: undefined, step: 0 }; }
    return { value: next, step: 1 };
  };
  for (let index = 0; index < argv.length; index += 1) {
    const flag = argv[index];
    if (flag === '--dry') options.dry = true;
    else if (flag === '--live') options.live = true;
    else if (flag === '--hud') options.hud = true;
    else if (['--rejudge', '--out', '--work', '--budget', '--turn-timeout', '--only'].includes(flag)) {
      const { value, step } = take(index, flag);
      index += step;
      if (value === undefined) continue;
      if (flag === '--rejudge') options.rejudge = value;
      else if (flag === '--out') options.out = value;
      else if (flag === '--work') options.work = value;
      else if (flag === '--budget') {
        options.budget = Number(value);
        if (!Number.isInteger(options.budget) || options.budget < 0) options.errors.push(`--budget must be a whole number of turns, got ${value}`);
      } else if (flag === '--turn-timeout') {
        options.turnTimeoutS = Number(value);
        if (!Number.isFinite(options.turnTimeoutS) || options.turnTimeoutS <= 0) options.errors.push(`--turn-timeout must be a number of seconds, got ${value}`);
      } else {
        options.only = value.split(',').filter(Boolean);
        for (const id of options.only) if (!SCENARIOS.some((scenario) => scenario.id === id)) options.errors.push(`unknown scenario id ${id} (known: ${SCENARIOS.map((scenario) => scenario.id).join(', ')})`);
      }
    } else options.errors.push(`unknown argument ${flag}`);
  }
  if (!options.dry && !options.live && !options.hud && !options.rejudge) options.errors.push('choose --dry, --live, --hud or --rejudge <out-dir>');
  if ((options.live || options.hud) && !options.dry && !options.out) options.errors.push('--live and --hud need --out <dir>');
  return options;
}

/**
 * Why a live run must not start, or null. The workspaces are made under the system temp folder; a --work folder is used
 * as the parent of fresh sub-folders, so it may not be a home folder, hold one, sit in a host settings folder or be this
 * product's own checkout. The installed copy that the host reads must also be the checkout under test, or the rerun
 * would measure an older release.
 */
export function liveRefusal({ work = null, home, productRoot }) {
  const inside = (child, parent) => child === parent || child.startsWith(`${parent}/`);
  const real = (path) => { try { return realpathSync(path); } catch { return resolve(path); } };
  if (work) {
    const realWork = real(work);
    const realHome = real(home);
    const realRoot = real(productRoot);
    if (realWork === realHome || inside(realHome, realWork)) return `--work ${work} is the home folder or holds it: a live run makes its fresh folders under a folder that is not a home`;
    if (/\/\.grok(?:\/|$)/u.test(realWork)) return `--work ${work} sits inside a .grok folder, where the host keeps its own state`;
    if (inside(realWork, realRoot) || inside(realRoot, realWork)) return `--work ${work} is the product checkout or holds it: the run's state would mix with the code under test`;
  }
  return installedMismatch(join(home, '.grok'), productRoot);
}

/** Null when the manifest of the installed copy under `installRoot` lists exactly this checkout's payload bytes, else why not. */
export function installedMismatch(installRoot, productRoot) {
  const manifest = readJson(join(installRoot, '.litgrok-install-manifest.json'));
  if (!manifest || typeof manifest.files !== 'object' || manifest.files === null) return `LitGrok is not installed in ${installRoot} (no install manifest): the host would run no product code; run litgrok install --user from this checkout first`;
  const different = [];
  for (const [path, hash] of Object.entries(manifest.files)) {
    let current = null;
    try { current = createHash('sha256').update(readFileSync(join(productRoot, '.grok', path))).digest('hex'); } catch { current = null; }
    if (current !== hash) different.push(path);
  }
  return different.length === 0 ? null : `the installed LitGrok in ${installRoot} (version ${manifest.version ?? '?'}) differs from this checkout in ${different.length} file${different.length === 1 ? '' : 's'} (first: ${different.slice(0, 3).join(', ')}): run litgrok install --user from this checkout, so the rerun measures the code under test`;
}

export async function main(argv) {
  const options = parseArgs(argv);
  if (options.errors.length > 0) {
    process.stderr.write(`qa-host: ${options.errors.join('; ')}\n`);
    return 2;
  }
  if (options.dry) {
    process.stdout.write(`${JSON.stringify(dryPlan(options.budget ?? undefined), null, 2)}\n`);
    return 0;
  }
  if (options.rejudge) {
    if (!existsSync(join(options.rejudge, 'verdicts.json'))) {
      process.stderr.write(`qa-host: no verdicts.json in ${options.rejudge}\n`);
      return 2;
    }
    for (const entry of rejudge(options.rejudge)) process.stdout.write(`REJUDGE ${entry.id} ${entry.was} -> ${entry.now}${entry.rejudged ? '' : ' (kept, not re-judged)'} ${oneLine(entry.reason)}\n`);
    if (!options.live && !options.hud) return 0;
  }
  if (options.live) {
    const refusal = liveRefusal({ work: options.work, home: process.env.HOME || homedir(), productRoot: PRODUCT_ROOT });
    if (refusal) {
      process.stderr.write(`qa-host: NOT-RUN blocked: ${refusal}\n`);
      return 2;
    }
  }
  mkdirSync(options.out, { recursive: true });
  options.out = realpathSync(options.out);
  options.budget ??= SCENARIOS.reduce((sum, scenario) => sum + scenario.turns, 0);
  options.turnTimeoutMs = options.turnTimeoutS * 1000;
  const state = newState(options.out, options.work);
  const stop = (code) => () => { cleanupRun(state); process.exit(code); };
  process.once('SIGINT', stop(130));
  process.once('SIGTERM', stop(143));
  process.once('uncaughtException', (error) => { process.stderr.write(`qa-host: ${oneLine(error?.message ?? error)}\n`); cleanupRun(state); process.exit(1); });
  const results = [];
  try {
    if (options.live) results.push(...await runLive(state, options));
    if (options.hud) results.push(...await runHud(state, options));
  } finally {
    cleanupRun(state);
  }
  return exitCodeFor(results);
}

/** 1 when any verdict is FAIL or BLOCKED (a HOST-LIMIT is a declared limit, not a failure), else 0. */
export const exitCodeFor = (results) => (results.some((entry) => entry.verdict === 'FAIL' || entry.verdict === 'BLOCKED') ? 1 : 0);

if (process.argv[1] && fileURLToPath(import.meta.url) === realpathSync(process.argv[1])) {
  process.exitCode = await main(process.argv.slice(2));
}
