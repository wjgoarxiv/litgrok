// Preloaded by `npm test` through `node --test --import`. A suite run leaves the system temp folder as it found it:
// the runner makes one suite folder, points TMPDIR (TEMP and TMP on Windows) at it and removes it on exit, so what a
// test, a fixture or a process spawned with that environment leaves in the temp folder goes with it. Test-file
// processes inherit LITGROK_SUITE_TMPDIR and use the runner's folder instead of making their own.
import { mkdtempSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

if (!process.env.LITGROK_SUITE_TMPDIR) {
  const suite = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-suite-')));
  process.env.TMPDIR = suite;
  process.env.TEMP = suite;
  process.env.TMP = suite;
  process.env.LITGROK_SUITE_TMPDIR = suite;
  process.on('exit', () => rmSync(suite, { recursive: true, force: true }));
}
// In a chat inside the Tern app the hooks write a file for its pane, and the list there would show a test as a chat.
// Tests of that file set the pane themselves.
for (const name of Object.keys(process.env)) if (name.startsWith('TERN_')) delete process.env[name];
