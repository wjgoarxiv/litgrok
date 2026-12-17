// The zero-touch start-work snapshot: at run start the project's files are recorded in a private bare Git store,
// `.grok/litgrok/start-work/snapshots.git`, as the commit `refs/runs/<run id>`, through a private index, so the
// project's own Git (its index, refs and hooks) is never touched. `add -A --force` takes ignored files too (plans,
// handoffs, evidence). Left out: `.git`, the LitGrok state folder `.grok/litgrok`, `node_modules`, `.env*`, `*.pem`,
// `*.key`, `id_*` and any file over 5 MB. A project over 500 MB or 50,000 files gets no snapshot. The last five run refs
// are kept. A folder holding its own `.git` is recorded by Git as a link, not its files, so it is not counted here and
// `--exact` never removes anything inside it.
//
// `litgrok start-work restore <run id> [--exact]` writes a snapshot back; `litgrok start-work autonomy [ask|zero-touch]`
// reads or sets the setting (start-work-zero-touch.mjs).

import { execFileSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, readdirSync, rmSync, rmdirSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';

import { AUTONOMY_MODES, autonomyFile, readAutonomyMode, writeAutonomyMode } from './start-work-zero-touch.mjs';

export const SNAPSHOT_STORE = join('.grok', 'litgrok', 'start-work', 'snapshots.git');
export const SNAPSHOT_LIMITS = Object.freeze({ fileBytes: 5 * 1024 * 1024, totalBytes: 500 * 1024 * 1024, files: 50_000, keep: 5, timeoutMs: 20_000 });
const STATE_FOLDER = '.grok/litgrok';
const SKIPPED_DIRS = new Set(['.git', 'node_modules']);
const SECRET_NAME = /^\.env|\.pem$|\.key$|^id_/u;
const EXCLUDES = [`:(exclude,glob)${STATE_FOLDER}/**`, ':(exclude,glob)**/node_modules/**', ':(exclude,glob)**/.env*', ':(exclude,glob)**/*.pem', ':(exclude,glob)**/*.key', ':(exclude,glob)**/id_*'];
const RUN_ID = /^[A-Za-z0-9._-]{1,80}$/u;

export class SnapshotError extends Error {}

// The files the snapshot policy covers, with sizes; null once a limit is passed. Links are not followed.
function projectFiles(root, limits) {
  const files = [];
  let bytes = 0;
  const walk = (dir) => {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const path = join(dir, entry.name);
      const rel = relative(root, path).split(sep).join('/');
      if (entry.isDirectory()) {
        if (SKIPPED_DIRS.has(entry.name) || rel === STATE_FOLDER || existsSync(join(path, '.git'))) continue;
        if (walk(path) === null) return null;
        continue;
      }
      if (SECRET_NAME.test(entry.name)) continue;
      const size = entry.isFile() ? lstatSync(path).size : 0;
      files.push({ rel, size });
      bytes += size;
      if (files.length > limits.files || bytes > limits.totalBytes) return null;
    }
    return true;
  };
  return walk(root) === null ? null : { files, bytes };
}

// `init` takes the store as its argument; every other call names the store and the project as work tree.
const gitRunner = (root, store, index, deadline) => (args, input) => {
  const left = deadline - Date.now();
  if (left <= 0) throw new SnapshotError('the snapshot took longer than 20 s');
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !key.startsWith('GIT_')));
  const scope = args[0] === 'init' ? [] : ['--git-dir', store, '--work-tree', root];
  return execFileSync('git', [...scope, '-c', 'core.autocrlf=false', '-c', 'core.fsmonitor=false', ...args], {
    cwd: root,
    encoding: 'utf8',
    input,
    timeout: left,
    maxBuffer: 64 * 1024 * 1024,
    stdio: ['pipe', 'pipe', 'pipe'],
    env: { ...env, GIT_INDEX_FILE: index, GIT_AUTHOR_NAME: 'LitGrok', GIT_AUTHOR_EMAIL: 'snapshot@litgrok.invalid', GIT_COMMITTER_NAME: 'LitGrok', GIT_COMMITTER_EMAIL: 'snapshot@litgrok.invalid' },
  }).trim();
};

function failure(error) {
  if (error?.code === 'ENOENT' && String(error.syscall).includes('git')) return 'git is not installed';
  if (error?.code === 'ETIMEDOUT' || error?.signal === 'SIGTERM') return 'the snapshot took longer than 20 s';
  return error instanceof SnapshotError ? error.message : `git failed: ${String(error?.stderr || error?.message || error).trim().split('\n')[0].slice(0, 160)}`;
}

// The store folder is made here when it is missing; a link or a plain file in its place is refused.
function prepareStore(store) {
  mkdirSync(store, { recursive: true, mode: 0o700 });
  const status = lstatSync(store);
  return status.isDirectory() && !status.isSymbolicLink();
}

// Keeps the newest `keep` run refs (by the time in their message) and drops the rest.
function pruneRuns(git, keep) {
  const listed = git(['for-each-ref', '--format=%(refname) %(contents:subject)', 'refs/runs/']).split('\n').filter(Boolean);
  const runs = listed.map((line) => {
    const [ref, ...subject] = line.split(' ');
    return { ref, at: Number(/at (\d+)/u.exec(subject.join(' '))?.[1] ?? 0) };
  }).sort((left, right) => right.at - left.at);
  for (const { ref } of runs.slice(keep)) git(['update-ref', '-d', ref]);
}

/** Records `root` as `refs/runs/<runId>`. Returns `{ ok, ref, files, bytes }` or `{ ok: false, reason }`; never throws. */
export function takeSnapshot(root, runId, limits = SNAPSHOT_LIMITS) {
  if (!RUN_ID.test(String(runId))) return { ok: false, reason: 'invalid run id' };
  const deadline = Date.now() + limits.timeoutMs;
  const store = join(root, SNAPSHOT_STORE);
  const index = join(store, `index-${runId}`);
  try {
    const listed = projectFiles(root, limits);
    if (!listed) return { ok: false, reason: `the project is over ${limits.totalBytes / 1024 / 1024} MB or ${limits.files} files` };
    if (!prepareStore(store)) return { ok: false, reason: 'the snapshot store is a link or not a folder' };
    const git = gitRunner(root, store, index, deadline);
    if (!existsSync(join(store, 'HEAD'))) git(['init', '--bare', '-q', store]);
    const large = listed.files.filter(({ size }) => size > limits.fileBytes).map(({ rel }) => `:(exclude,literal)${rel}`);
    git(['add', '-A', '--force', '--', '.', ...EXCLUDES, ...large]);
    const tree = git(['write-tree']);
    const at = Date.now();
    const commit = git(['commit-tree', tree, '-m', `litgrok snapshot ${runId} at ${at}`]);
    const ref = `refs/runs/${runId}`;
    git(['update-ref', ref, commit]);
    pruneRuns(git, limits.keep);
    const kept = listed.files.filter(({ size }) => size <= limits.fileBytes);
    return { ok: true, ref, commit, files: kept.length, bytes: kept.reduce((sum, { size }) => sum + size, 0), takenAt: new Date(at).toISOString() };
  } catch (error) {
    return { ok: false, reason: failure(error) };
  } finally {
    rmSync(index, { force: true });
  }
}

/**
 * Writes the files of `refs/runs/<runId>` back into `root`, leaving newer files alone; `exact` also removes files the
 * snapshot did not have (outside the snapshot's own exclusions). Throws SnapshotError.
 */
export function restoreSnapshot(root, runId, { exact = false } = {}) {
  if (!RUN_ID.test(String(runId))) throw new SnapshotError('invalid run id');
  const store = join(root, SNAPSHOT_STORE);
  if (!existsSync(join(store, 'HEAD'))) throw new SnapshotError(`no snapshot store in ${root}`);
  const index = join(store, `index-restore-${runId}`);
  const git = gitRunner(root, store, index, Date.now() + 10 * SNAPSHOT_LIMITS.timeoutMs);
  const ref = `refs/runs/${runId}`;
  try {
    try {
      git(['rev-parse', '--verify', '-q', `${ref}^{commit}`]);
    } catch {
      throw new SnapshotError(`no snapshot for ${runId}; the last ${SNAPSHOT_LIMITS.keep} runs are kept`);
    }
    git(['read-tree', ref]);
    git(['checkout-index', '-a', '-f']);
    const kept = new Set(git(['ls-files', '-z']).split('\0').filter(Boolean));
    const removed = [];
    if (exact) {
      const listed = projectFiles(root, { ...SNAPSHOT_LIMITS, files: Number.POSITIVE_INFINITY, totalBytes: Number.POSITIVE_INFINITY });
      for (const { rel, size } of listed.files) {
        if (kept.has(rel) || size > SNAPSHOT_LIMITS.fileBytes) continue;
        rmSync(join(root, ...rel.split('/')), { force: true });
        removed.push(rel);
      }
      for (const rel of removed) {
        const parts = rel.split('/');
        for (let depth = parts.length - 1; depth > 0; depth -= 1) {
          try {
            rmdirSync(join(root, ...parts.slice(0, depth)));
          } catch {
            break;
          }
        }
      }
    }
    return { ok: true, runId, restored: kept.size, removed };
  } catch (error) {
    if (error instanceof SnapshotError) throw error;
    throw new SnapshotError(failure(error));
  } finally {
    rmSync(index, { force: true });
  }
}

// The project a restore means: the nearest folder, from the current one upward, that holds a snapshot store.
function projectWithStore(cwd) {
  for (let current = resolve(cwd); ; current = dirname(current)) {
    if (existsSync(join(current, SNAPSHOT_STORE, 'HEAD'))) return current;
    if (dirname(current) === current) return null;
  }
}

const USAGE = 'Usage: litgrok start-work restore <run id> [--exact]\n       litgrok start-work autonomy [ask|zero-touch]\n';

/** The `litgrok start-work` command: `restore <run id> [--exact]` and `autonomy [ask|zero-touch]`. Returns the exit code. */
export function runStartWork(args, { env = process.env, stdout = process.stdout, stderr = process.stderr, cwd = process.cwd() } = {}) {
  const [verb, ...rest] = args;
  if (verb === 'autonomy' && rest.length <= 1) {
    if (rest.length === 0) {
      stdout.write(`autonomy: ${readAutonomyMode(env)} (${autonomyFile(env)})\n`);
      return 0;
    }
    if (!AUTONOMY_MODES.includes(rest[0])) {
      stderr.write(`litgrok start-work autonomy takes one of: ${AUTONOMY_MODES.join(', ')}\n`);
      return 1;
    }
    stdout.write(`autonomy: ${rest[0]} (written to ${writeAutonomyMode(env, rest[0])})\n`);
    return 0;
  }
  const exact = rest.includes('--exact');
  const names = rest.filter((word) => word !== '--exact');
  if (verb !== 'restore' || names.length !== 1 || rest.length - names.length > 1) {
    stderr.write(USAGE);
    return 1;
  }
  const root = projectWithStore(cwd);
  if (root === null) {
    stderr.write(`litgrok start-work restore: no snapshot store in ${cwd} or the folders above it\n`);
    return 1;
  }
  try {
    const result = restoreSnapshot(root, names[0], { exact });
    stdout.write(`restored ${result.restored} files of ${result.runId} into ${root}${exact ? `; removed ${result.removed.length} files made since` : ''}\n`);
    return 0;
  } catch (error) {
    stderr.write(`litgrok start-work restore: ${error instanceof Error ? error.message : String(error)}\n`);
    return 1;
  }
}
