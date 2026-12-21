// The daily background check of a user install, started from SessionStart. It decides fast and spawns one detached
// child (`litgrok auto-update`), which adds the icon font the status row needs and installs a newer release; the
// session never waits for it. The receipt the child writes is shown once, at a later session start.

import { spawn as spawnChild } from 'node:child_process';
import { createRequire } from 'node:module';
import { lstatSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const DAY_MS = 24 * 60 * 60 * 1000;
const THROTTLE = 'litgrok-auto-update-check.json';
const RECEIPT = 'litgrok-update-receipt.json';

const HOOKS = dirname(fileURLToPath(import.meta.url));
const require = createRequire(import.meta.url);

function readJson(path) {
  try {
    const status = lstatSync(path);
    if (!status.isFile()) return null;
    const value = JSON.parse(readFileSync(path, 'utf8'));
    return value && typeof value === 'object' && !Array.isArray(value) ? value : null;
  } catch {
    return null;
  }
}

const turnedOff = (value) => value !== undefined && value !== '' && value !== '0';

/** Starts the check when it is due. Returns why it did or did not; never throws. */
export function kickAutoUpdate({ env = process.env, hooksDir = HOOKS, now = Date.now(), spawn = spawnChild } = {}) {
  try {
    const home = env.HOME || env.USERPROFILE || homedir();
    const grokHome = join(home, '.grok');
    // Only the copy a user install placed in ~/.grok/hooks updates itself; a project copy follows its project.
    if (resolve(hooksDir) !== join(grokHome, 'hooks')) return 'project';
    if (turnedOff(env.CI) || turnedOff(env.LITGROK_NO_AUTO_UPDATE)) return 'off';
    const version = readJson(join(grokHome, '.litgrok-install-manifest.json'))?.version;
    if (typeof version !== 'string' || !/^\d+\.\d+\.\d+$/u.test(version)) return 'no version';
    const at = Date.parse(readJson(join(grokHome, THROTTLE))?.at ?? '');
    if (Number.isFinite(at) && now - at < DAY_MS && now >= at) return 'checked today';
    mkdirSync(grokHome, { recursive: true });
    writeFileSync(join(grokHome, THROTTLE), `${JSON.stringify({ at: new Date(now).toISOString() })}\n`);
    const npmArgs = ['exec', '--yes', '--package', '@litfamily/litgrok@latest', '--', 'litgrok', 'auto-update', '--from', version];
    const plan = env.LITGROK_NPM_BIN ? { file: env.LITGROK_NPM_BIN, args: npmArgs, shell: false } : require('../skills/litgrok/scripts/proc.cjs').npmInvocation(npmArgs, { env });
    const child = spawn(plan.file, plan.args, { env, detached: true, stdio: 'ignore', windowsHide: true, shell: plan.shell });
    child.on?.('error', () => {});
    child.unref?.();
    return 'started';
  } catch {
    return 'failed';
  }
}

/** The line for a receipt not shown yet, marked shown so it appears once. */
export function updateReceiptNotice({ env = process.env } = {}) {
  try {
    const home = env.HOME || env.USERPROFILE || homedir();
    const path = join(home, '.grok', RECEIPT);
    const receipt = readJson(path);
    if (!receipt || receipt.shown || typeof receipt.status !== 'string') return null;
    const line = {
      installed: `LitGrok updated itself to ${receipt.toVersion}; it takes effect in the next session.`,
      'rolled-back': `LitGrok could not update to ${receipt.toVersion} and kept the version it had (${receipt.reason}); run litgrok update.`,
      'rollback-failed': `LitGrok's update failed and the old files could not be put back (${receipt.reason}); run litgrok update.`,
    }[receipt.status] ?? null;
    if (line) writeFileSync(path, `${JSON.stringify({ ...receipt, shown: true }, null, 2)}\n`);
    return line;
  } catch {
    return null;
  }
}
