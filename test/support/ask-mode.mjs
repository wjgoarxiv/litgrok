// A start-work run is zero-touch unless the user's own setting says otherwise. A test of the parking guard (`ask` mode)
// pins the setting in the private HOME its hook processes run with, the config home the hooks read; the product code
// has no test-runner switch for it.
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export function pinAskMode(home) {
  mkdirSync(join(home, '.grok'), { recursive: true });
  writeFileSync(join(home, '.grok', 'litgrok-autonomy.json'), `${JSON.stringify({ autonomy: 'ask' })}\n`);
  return home;
}
