#!/usr/bin/env node

// A turn that ended without completing: Ctrl+C, a declined permission, a turn limit, a blocked prompt. Grok Build sends
// this event instead of Stop. It only records that the chat rests; the checks of stop.mjs are for a turn that completed.
import { noteTern, readLedgerRecords, recordPassiveEvent } from './record-passive-event.mjs';
import { activeRun } from './start-work-run.mjs';

const observed = await recordPassiveEvent('StopCancelled');
if (observed) {
  const { ledgerFile, record, environment: { realWorkspaceRoot, sessionId } } = observed;
  const prompts = readLedgerRecords(ledgerFile, sessionId).filter(({ event }) => event === 'UserPromptSubmit').map(({ promptId }) => promptId);
  // With a message in the queue the next turn begins at the same moment, and its prompt can be recorded first.
  const late = record.promptId !== undefined && prompts.includes(record.promptId) && prompts.at(-1) !== record.promptId;
  if (!late) await noteTern('StopCancelled', observed, { parked: () => activeRun(realWorkspaceRoot, sessionId)?.parked?.length ?? 0 });
}
