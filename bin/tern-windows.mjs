// Tern for Windows as a program in WSL reaches it. Its window draws the WSL tabs, but it reads only the plugins of Windows, so
// a list that is only in a Tern inside WSL never shows there. On any other system the answer is null and nothing is started.

import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const TIMEOUT_MS = 30_000;

function inWsl() {
  if (process.platform !== 'linux') return false;
  try { return /microsoft/iu.test(readFileSync('/proc/sys/kernel/osrelease', 'utf8')); } catch { return false; }
}

// Windows puts Tern on its PATH and WSL takes that over. An unattended update may lack it: then the one account with a Tern counts.
function program(env, users) {
  const onPath = (env.PATH ?? '').split(':').filter(Boolean).map((folder) => join(folder, 'tern.exe')).find((file) => existsSync(file));
  if (onPath) return onPath;
  let names = [];
  try { names = readdirSync(users); } catch { /* no drive C here */ }
  const found = names.map((name) => join(users, name, 'AppData/Local/Programs/Tern/tern.exe')).filter((file) => existsSync(file));
  return found.length === 1 ? found[0] : null;
}

/**
 * `{ tern, cwd, plugins, staged }`: `plugins` is its plugin folder as Linux sees it, and `staged(own, files, work)` calls
 * `work(source, folder)` with a copy of the plugin that reads the chats' files in WSL: `source` as Windows names it.
 */
export function ternForWindows({ env, wsl = inWsl(), users = '/mnt/c/Users' }) {
  const tern = wsl ? program(env, users) : null;
  if (!tern) return null;
  const cwd = dirname(tern); // Windows programs cannot start in a Linux folder
  const answer = (file, args) => {
    const { status, stdout } = spawnSync(file, args, { cwd, env, encoding: 'utf8', timeout: TIMEOUT_MS });
    if (status !== 0) throw new Error(`${basename(file)} gave no answer`);
    return stdout.trim();
  };
  // wslpath names only what is there.
  const windowsPath = (path) => (existsSync(path)
    ? answer('wslpath', ['-w', path]).replaceAll('\\', '/').replace(/\/$/u, '')
    : `${windowsPath(dirname(path))}/${basename(path)}`);
  try {
    const plugins = answer('wslpath', ['-u', JSON.parse(answer(tern, ['plugin', 'dir', '--json'])).dir]);
    return {
      tern,
      cwd,
      plugins,
      staged(own, files, work) {
        const folder = mkdtempSync(join(tmpdir(), 'litgrok-tern-'));
        try {
          cpSync(own, folder, { recursive: true });
          writeFileSync(join(folder, 'config.json'), `${JSON.stringify({ folder: windowsPath(files), wsl: true })}\n`);
          return work(windowsPath(folder), folder);
        } finally {
          rmSync(folder, { recursive: true, force: true });
        }
      },
    };
  } catch {
    return null;
  }
}
