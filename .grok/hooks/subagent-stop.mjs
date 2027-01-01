#!/usr/bin/env node

// Records the end of a helper with its id. Grok sends it under the helper's own session; the recorder files it with its chat.
import { recordPassiveEvent } from './record-passive-event.mjs';

await recordPassiveEvent('SubagentStop');
