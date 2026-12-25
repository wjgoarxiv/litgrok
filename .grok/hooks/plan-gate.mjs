// Stop plan gate: a planning turn must persist plans/<slug>.md with column-zero checkbox rows.
//
// Host contract (documented Stop decision control): stdout `{"decision":"block","reason"}` keeps
// the agent working; empty stdout with exit 0 allows the stop; failures fail open. The prompt text
// is never persisted, so the gate arms on `permissionMode === "plan"`, on the ledger's lit-plan
// discipline marker for the turn, on a plan file written this turn that carries zero rows, and on
// one whose todos name a folder outside the project with no `Scope roots:` line covering it. At
// most two blocks per session; after that it passes with a stderr warning so a condition the model
// cannot resolve never loops.

import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { countImplementationRows, planLinesOutsideFences } from '../skills/lit-plan/scripts/scaffold-plan.mjs';
import { describeScopePath, uncoveredScopePaths } from '../skills/lit-plan/scripts/scope-roots.mjs';
import { readLedgerRecords } from './record-passive-event.mjs';
import { EDIT_SIGNAL, endsOnQuestion, projectCheck } from './skill-plan.mjs';

export const PLAN_GATE_SIGNAL = 'plan-gate-block';
export const PLAN_GATE_MAX_BLOCKS = 2;
const SCAFFOLD = '.grok/skills/lit-plan/scripts/scaffold-plan.mjs';
const MAX_PLAN_BYTES = 256 * 1024;

// The last line asks to approve, proceed with or save the plan.
const PLAN_APPROVAL = /\b(?:approve|proceed|go ahead|start(?:-|\s+)work)\b|\b(?:write|save|create|persist|finali[sz]e)\b[^?？]*\bplan\b|승인|진행|계획[^?？]*(?:저장|작성|만들)/iu;
function asksPlanApproval(message) {
  if (typeof message !== 'string') return false;
  return PLAN_APPROVAL.test(message.split('\n').map((line) => line.trim()).filter(Boolean).at(-1) ?? '');
}

function turnStart(records, promptId) {
  const prompts = records.filter((record) => record.event === 'UserPromptSubmit');
  const matching = typeof promptId === 'string' ? prompts.filter((record) => record.promptId === promptId) : [];
  const start = (matching.length > 0 ? matching : prompts).at(-1);
  return {
    since: start ? Date.parse(start.recordedAt) : null,
    litPlanTurn: start?.discipline === 'lit-plan',
    crucibleTurn: start?.discipline === 'lit-crucible',
    statusTurn: start?.statusAsk === true,
  };
}

function plansWrittenSince(workspaceRoot, since) {
  const directory = join(workspaceRoot, 'plans');
  if (!existsSync(directory) || lstatSync(directory).isSymbolicLink() || !statSync(directory).isDirectory()) return [];
  const plans = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
    const path = join(directory, entry.name);
    const status = statSync(path);
    if (status.size > MAX_PLAN_BYTES) continue;
    if (since !== null && status.mtimeMs < since) continue;
    const text = readFileSync(path, 'utf8');
    plans.push({
      name: `plans/${entry.name}`,
      mtimeMs: status.mtimeMs,
      rows: countImplementationRows(text),
      outside: uncoveredScopePaths(planLinesOutsideFences(text), workspaceRoot),
    });
  }
  return plans.sort((left, right) => right.mtimeMs - left.mtimeMs);
}

/**
 * Decide whether this Stop fire must block. Returns `{ block: false }`, `{ block: true, reason }`,
 * or `{ block: false, warning }` when the per-session cap has been reached.
 */
export function evaluatePlanGate({ event, workspaceRoot, sessionId, ledgerFile }) {
  if (event.reason !== undefined && event.reason !== 'end_turn') return { block: false };
  if (event.subagentType !== undefined) return { block: false };

  const records = readLedgerRecords(ledgerFile, sessionId);
  const { since, litPlanTurn, crucibleTurn, statusTurn } = turnStart(records, event.promptId);
  // A premortem or mid-run turn judges a plan that exists; it asks for no plan file, in any permission mode.
  if (crucibleTurn) return { block: false };
  // A turn that answers `lit now` or a plain status question owes no plan either; a plan it does write is still checked.
  const planMode = !statusTurn && (event.permissionMode === 'plan' || litPlanTurn);
  const written = plansWrittenSince(workspaceRoot, since);
  const newest = written[0];

  let reason = null;
  if (planMode && !newest) {
    // A question to the user comes before the plan it decides; a question asking to approve or start a plan that was
    // never saved is no interview question and blocks.
    if (endsOnQuestion(event, records) && !asksPlanApproval(event.lastAssistantMessage)) return { block: false };
    reason = `lit-plan must persist plans/<slug>.md before finishing this planning turn: run \`node ${SCAFFOLD} <slug>\` from the project root, append column-zero \`- [ ] N. <title>\` task rows under "## Todos", then run \`node ${SCAFFOLD} --check plans/<slug>.md\`.`;
  } else if (newest && newest.rows === 0 && (planMode || since !== null)) {
    reason = `${newest.name} was written this turn but has no column-zero \`- [ ] 1. <title>\` task row; start-work cannot execute it. Append the task rows under "## Todos", then run \`node ${SCAFFOLD} --check ${newest.name}\`.`;
  } else if (newest && newest.outside.length > 0 && (planMode || since !== null)) {
    reason = `${newest.name} names folders outside the project that start-work would have to stop and ask for. ${newest.outside.map(describeScopePath).join(' ')} Then run \`node ${SCAFFOLD} --check ${newest.name}\`.`;
  }
  if (reason === null) return { block: false };

  const blocks = records.filter((record) => record.signal === PLAN_GATE_SIGNAL).length;
  if (blocks >= PLAN_GATE_MAX_BLOCKS) {
    return { block: false, warning: `LitGrok plan gate: ${blocks} blocks already issued this session; passing with a warning. ${reason}` };
  }
  return { block: true, reason };
}

// ---- Quality gates at turn end: receipt gate (Q01), verify reminder (Q02), interface probe (Q03) ----------------------
// Settings live in ~/.grok/litgrok-config.json (`litgrok config`): receiptGate off|shadow|enforce (default shadow) and
// verifyNudge on|off (default off). An unreadable settings file turns every gate here off. The ledger keeps edit kinds
// and test and probe verdicts (post-tool-use.mjs); the gates compare their order. Grok Build gives a hook no code
// fingerprint, so a receipt is a passing check recorded after the last code edit.

export const GATE_SETTINGS = Object.freeze({ receiptGate: ['off', 'shadow', 'enforce'], verifyNudge: ['on', 'off'] });
const GATE_DEFAULTS = Object.freeze({ receiptGate: 'shadow', verifyNudge: 'off' });
const QUALITY_MAX_BLOCKS = 2;
export const settingsFile = (env = process.env) => join(env.HOME || homedir(), '.grok', 'litgrok-config.json');

/** The gate settings, or null when the file exists but cannot be read as settings. */
export function readGateSettings(env = process.env) {
  const path = settingsFile(env);
  if (!existsSync(path)) return { ...GATE_DEFAULTS };
  try {
    const stored = JSON.parse(readFileSync(path, 'utf8'));
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return null;
    const settings = { ...GATE_DEFAULTS };
    for (const key of Object.keys(GATE_SETTINGS)) {
      if (stored[key] === undefined) continue;
      if (!GATE_SETTINGS[key].includes(stored[key])) return null;
      settings[key] = stored[key];
    }
    return settings;
  } catch {
    return null;
  }
}

export function writeGateSetting(env, key, value) {
  const path = settingsFile(env);
  let stored = {};
  try {
    stored = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    stored = {};
  }
  mkdirSync(join(path, '..'), { recursive: true });
  writeFileSync(path, `${JSON.stringify({ ...stored, [key]: value }, null, 2)}\n`);
  return path;
}

const lastAt = (records, test, from = 0) => {
  for (let index = records.length - 1; index >= from; index -= 1) if (test(records[index])) return index;
  return -1;
};
const isCode = (record) => record.signal === EDIT_SIGNAL && Array.isArray(record.kinds) && record.kinds.includes('code');
const isInterface = (record) => record.signal === EDIT_SIGNAL && Array.isArray(record.kinds) && record.kinds.includes('interface');
// A lit work session: a lit prompt that entered the work stage, or a start-work run.
const litWork = (records) => records.some((record) => record.stage === 'work' || record.signal === 'start-work-run-started');

/**
 * The quality gates for one Stop. Returns { block, reason?, warning?, signals }. A re-entered stop is never held, no gate
 * holds more than twice per prompt, and any unreadable state lets the stop through.
 */
export function evaluateQualityGates({ event, records, workspaceRoot, env = process.env, runActive = false }) {
  const settings = readGateSettings(env);
  if (settings === null || !Array.isArray(records)) return { block: false };
  const reentered = event?.stopHookActive === true;
  const promptAt = lastAt(records, (record) => record.event === 'UserPromptSubmit');
  const held = (signal) => records.slice(promptAt + 1).filter((record) => record.signal === signal).length;
  const lastCode = lastAt(records, isCode);
  const check = typeof workspaceRoot === 'string' ? projectCheck(workspaceRoot) : null;
  // A warning never ends the evaluation: a later gate may still hold, and then the warning rides along.
  const warnings = [];
  const signals = [];
  const outcome = (result) => ({ ...result, warning: [...warnings, result.warning].filter(Boolean).join('\n') || undefined, signals: [...signals, ...(result.signal ? [result.signal] : [])] });

  if (settings.receiptGate !== 'off' && lastCode >= 0 && check !== null && litWork(records)) {
    const lastPass = lastAt(records, (record) => record.test?.verdict === 'pass');
    if (lastPass < lastCode) {
      const words = `LitGrok receipt gate: code changed after the last passing check; run \`${check}\``;
      if (settings.receiptGate === 'shadow') {
        if (lastAt(records, (record) => record.signal === 'receipt-gate-shadow', lastCode) < 0) {
          warnings.push(`${words}.`);
          signals.push('receipt-gate-shadow');
        }
      } else if (!reentered && held('receipt-gate-block') < QUALITY_MAX_BLOCKS) {
        return outcome({ block: true, signal: 'receipt-gate-block', reason: `${words}. Run \`${check}\` now and finish only when it passes; if it cannot pass, say why in one line and stop.` });
      } else if (!reentered) {
        warnings.push(`${words}; held twice for this prompt, so the turn ends without a passing check.`);
      }
    }
  }

  if (settings.verifyNudge === 'on' && lastCode >= 0 && lastAt(records, (record) => record.test !== undefined) < lastCode
    && lastAt(records, (record) => record.signal === 'verify-nudge', lastCode) < 0) {
    return outcome({ block: true, signal: 'verify-nudge', reason: `LitGrok verify reminder: no check ran since the last code edit. Run ${check ? `\`${check}\`` : 'the change\'s own check'} once, then finish.` });
  }

  const lastUi = lastAt(records, isInterface, promptAt + 1);
  if (!runActive && lastUi >= 0 && litWork(records.slice(promptAt))
    && lastAt(records, (record) => record.signal === 'ui-probe' && record.verdict === 'pass', lastUi) < 0) {
    if (!reentered && held('interface-gate-block') < QUALITY_MAX_BLOCKS) {
      return outcome({ block: true, signal: 'interface-gate-block', reason: 'LitGrok interface gate: this turn changed a file a browser renders, and no interface probe passed after that edit. Run the probe (a browser check of the changed page, for example `npx playwright test`), or, if no browser can run here, end the reply with one line `Interface limitation: <why>` and stop.' });
    }
    return outcome({ block: false, warning: 'LitGrok interface gate: the interface probe did not pass after the last interface edit; the turn ends with that open.' });
  }
  return outcome({ block: false });
}
