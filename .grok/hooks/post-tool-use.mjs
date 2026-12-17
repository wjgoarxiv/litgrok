#!/usr/bin/env node

// Every finished call is recorded for the status line: toolName and a digest of the opaque toolInput,
// never its contents. A test run also keeps its verdict and one count, read from toolResult.
// A read of a SKILL.md the turn's skill plan names marks that skill loaded (skill-plan.mjs); nothing is printed.
import { appendSessionRecord, recordPassiveEvent } from './record-passive-event.mjs';
import { EDIT_SIGNAL, noteSkillLoad, notePostEdit } from './skill-plan.mjs';
import { probeVerdict } from './workflow-stage.mjs';

const observed = await recordPassiveEvent('PostToolUse');
if (observed?.ledgerFile) {
  try {
    noteSkillLoad({ ledgerFile: observed.ledgerFile, sessionId: observed.environment.sessionId, event: observed.event });
  } catch (error) {
    process.stderr.write(`LitGrok skill plan: ${error instanceof Error ? error.message : 'SKILL_LOAD_FAILED'}\n`);
  }
}

// An edit keeps the kinds it earned (code, interface) for the Stop gates and a note for the next tool call; an interface
// probe keeps its verdict. Only kinds and verdicts reach the ledger, never paths or text.
if (observed?.ledgerFile) {
  try {
    const { tool, test, ...base } = observed.record;
    const kinds = notePostEdit({ ledgerFile: observed.ledgerFile, toolName: observed.event.toolName, toolInput: observed.event.toolInput, workspaceRoot: observed.environment.realWorkspaceRoot });
    if (kinds !== null) appendSessionRecord(observed.ledgerFile, base, { signal: EDIT_SIGNAL, kinds });
    const probe = probeVerdict(observed.event);
    if (probe !== null) appendSessionRecord(observed.ledgerFile, base, { signal: 'ui-probe', verdict: probe });
  } catch (error) {
    process.stderr.write(`LitGrok post-edit: ${error instanceof Error ? error.message : 'POST_EDIT_FAILED'}\n`);
  }
}
