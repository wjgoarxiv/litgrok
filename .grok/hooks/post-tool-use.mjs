#!/usr/bin/env node

// Every finished call is recorded for the status line: toolName and a digest of the opaque toolInput,
// never its contents. A test run also keeps its verdict and one count, read from toolResult.
// A read of a SKILL.md the turn's skill plan names marks that skill loaded (skill-plan.mjs); nothing is printed.
import { recordPassiveEvent } from './record-passive-event.mjs';
import { noteSkillLoad } from './skill-plan.mjs';

const observed = await recordPassiveEvent('PostToolUse');
if (observed?.ledgerFile) {
  try {
    noteSkillLoad({ ledgerFile: observed.ledgerFile, sessionId: observed.environment.sessionId, event: observed.event });
  } catch (error) {
    process.stderr.write(`LitGrok skill plan: ${error instanceof Error ? error.message : 'SKILL_LOAD_FAILED'}\n`);
  }
}
