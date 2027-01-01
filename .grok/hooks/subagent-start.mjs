#!/usr/bin/env node

// Records the start of a helper with its id (`subagentId`), in the ledger of the chat that started it.
import { recordPassiveEvent } from './record-passive-event.mjs';

await recordPassiveEvent('SubagentStart');
