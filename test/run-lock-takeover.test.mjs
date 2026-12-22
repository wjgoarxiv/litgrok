import assert from 'node:assert/strict';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { withRunLock } from '../.grok/hooks/start-work-run.mjs';

// A run lock is empty for the moment between its creation and its owner line. A waiter that judged an old empty lock
// abandoned must not take a new empty one for it. The hand-over is forced as the waiter starts its takeover.
test('a waiter that judged an old empty run lock leaves a new holder\'s still empty one alone', (t) => {
  const root = fs.realpathSync(fs.mkdtempSync(join(tmpdir(), 'litgrok-lock-takeover-')));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const directory = join(root, '.grok', 'litgrok', 'start-work');
  const lock = join(directory, 'run.lock');
  fs.mkdirSync(directory, { recursive: true });
  fs.writeFileSync(lock, '');
  const old = new Date(Date.now() - 6_000);
  fs.utimesSync(lock, old, old);
  const real = fs.openSync;
  let swapped = false;
  fs.openSync = (path, ...rest) => {
    if (!swapped && path === `${lock}.takeover`) {
      swapped = true;
      fs.unlinkSync(lock);
      fs.closeSync(real(lock, 'wx', 0o600));
    }
    return real(path, ...rest);
  };
  syncBuiltinESMExports();
  try {
    assert.throws(() => withRunLock(root, () => 'ran beside a live holder', 100), /START_WORK_STATE_BUSY/);
  } finally {
    fs.openSync = real;
    syncBuiltinESMExports();
  }
  assert.ok(swapped, 'the hand-over happened');
  assert.equal(fs.existsSync(lock), true, 'the new holder still has its lock');
});
