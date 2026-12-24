// How the start-work run guard reads one shell command. Grok Build hands the `PreToolUse` hook the
// shell tool's `command` string (tool `run_terminal_command`); this module decides, without running
// anything, whether the call may run now, is parked for the wrap-up list (tier B: local and undoable,
// tier X: everything else), is held (parked but never replayed, because the word reader cannot follow
// it), or is refused outright (a secret, a host home, Git internals or the run's own state).
//
// The reader is deliberately small: it splits on `&&`, follows `cd` across the segments, removes
// quotes, and holds anything it does not model (expansions, escapes, globs, braces, redirects,
// subshells, prefixes that run another verb). A line it holds or parks gets one more reading by what it does
// (readByMeaning): globs and flat `for` loops expanded, it runs when every command only reads. Branch steps and a
// `git mv` onto a new path run without asking. Tier B is an allowlist; every other parked step is X.

import { spawnSync } from 'node:child_process';
import { lstatSync, readFileSync, readdirSync, readlinkSync, realpathSync } from 'node:fs';
import { homedir, tmpdir, userInfo } from 'node:os';
import { basename, dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { parseDoneWhen } from '../skills/lit-plan/scripts/goal-condition.mjs';

const CASE_FOLD = process.platform === 'darwin' || process.platform === 'win32';
const fold = (value) => (CASE_FOLD ? value.toLowerCase() : value);

const READERS = new Set(['cat', 'head', 'tail', 'wc', 'grep', 'rg', 'ls', 'stat', 'file', 'diff', 'sort', 'uniq', 'cut', 'pwd', 'echo', 'true', 'jq', 'find']);
// A reader in one of these forms writes a file, runs a program or reads a path list the guard cannot see (C-3).
const READER_WRITE_FLAGS = {
  any: /^(?:--output(?:=.*)?|--files0-from(?:=.*)?|--in-place(?:=.*)?)$/u,
  sort: /^(?:-o.*|-[a-zA-Z]*o.*|--compress-program(?:=.*)?|-T.*|--temporary-directory(?:=.*)?)$/u,
  find: /^(?:-exec|-execdir|-ok|-okdir|-delete|-fprint\w*|-fls|-files0-from)$/u,
  rg: /^(?:--pre(?:-glob)?(?:=.*)?|-z|--search-zip|--hostname-bin(?:=.*)?)$/u,
  file: /^(?:-C|--compile|-m.*|--magic-file(?:=.*)?)$/u,
};
const JQ_FLAGS = /^(?:-[rcensSjaMC]+|--(?:raw-output|compact-output|exit-status|null-input|slurp|sort-keys|join-output|ascii-output|monochrome-output|color-output|tab))$/u;
const JQ_UNSAFE = /\$|\b(?:env|input|inputs|input_filename|input_line_number|import|include|getpath|halt|halt_error|debug|stderr|error)\b/u;
// GNU tools take any unique prefix of a long option (`--out` is `--output`) and bundle short ones (`-uo F`), so a
// flag is read by prefix and by letter, not by its full spelling only (R5-1).
const WRITE_LONG = {
  any: ['output', 'files0-from', 'in-place'],
  sort: ['compress-program', 'temporary-directory'],
  rg: ['pre', 'pre-glob', 'search-zip', 'hostname-bin'],
  file: ['compile', 'magic-file', 'files-from'],
  git: ['output', 'ext-diff', 'textconv', 'open-files-in-pager'],
};
const WRITE_SHORT = { sort: 'oT', rg: 'z', file: 'Cmf', git: 'oO' };
export function writingFlag(verb, word) {
  if (word.startsWith('--')) {
    const name = word.slice(2).split('=')[0];
    // `rg --files` is its own option, not a short form of `--files0-from`.
    if (verb === 'rg' && name === 'files') return false;
    return name !== '' && [...WRITE_LONG.any, ...(WRITE_LONG[verb] ?? [])].some((long) => long.startsWith(name));
  }
  // find's single-dash words are predicates, not bundles; its actions are listed in READER_WRITE_FLAGS.
  if (verb === 'find') return false;
  const cluster = /^-([a-zA-Z]+)/u.exec(word)?.[1] ?? '';
  return [...(WRITE_SHORT[verb] ?? '')].some((letter) => cluster.includes(letter));
}
const readerWrites = (verb, args) => args.some((word) => writingFlag(verb, word) || READER_WRITE_FLAGS[verb]?.test(word));
export const GIT_READS = new Set(['status', 'diff', 'log', 'show', 'blame', 'ls-files', 'rev-parse', 'grep']);
// A remote is named by a plain word: no URL, path, `ext::` helper or flag can pass as one.
const REMOTE_NAME = /^[A-Za-z0-9][\w.-]*$/u;
// `git remote` reads the config in three forms only: the bare list, `-v`, and `get-url <name>`. add, set-url, remove,
// rename, show, update and prune stay out, and `remote` stays out of GIT_READS and GIT_LOCAL for that reason.
export const remoteRead = (rest) => rest.length === 0 || (rest.length === 1 && /^(?:-v|--verbose)$/u.test(rest[0]))
  || (rest.length === 2 && rest[0] === 'get-url' && REMOTE_NAME.test(rest[1]));
// `git ls-remote` of one remote name reads that remote's refs and writes nothing; no helper, upload-pack or second operand.
const LS_REMOTE_FLAGS = new Set(['--heads', '--tags', '--refs', '-q', '--exit-code']);
export const lsRemoteRead = (rest) => rest.every((word) => !word.startsWith('-') || LS_REMOTE_FLAGS.has(word))
  && rest.filter((word) => !word.startsWith('-')).length === 1 && REMOTE_NAME.test(rest.find((word) => !word.startsWith('-')));
// git grep takes only these flags; the rest read pattern files, run a pager or text filter, or leave the repository.
const GIT_GREP_FLAG = /^(?:-[nivwEFlcI]+|-[ABC]\d*|-e|--|--cached)$/u;
// An unquoted glob is read only as the value of a filter option of a read-only search: every word the shell can
// make from it still starts with that option, so it cannot become a path or another flag.
const GLOB_VALUE = /^--(?:include|exclude|exclude-dir|glob|iglob)=/u;
const GLOB_OPTIONS = { grep: /^--(?:include|exclude|exclude-dir)=/u, rg: /^--i?glob=/u };
// ps without a flag that prints the environment of each process (BSD `e`, macOS `-E`) or a custom format.
const PS_ARGS = /^-?[auxAfw]+$/u;
// Verbs that run another verb, move the shell, or change how the line is read: the guard cannot follow them.
const PREFIXES = new Set(['time', 'nice', 'nohup', 'timeout', 'stdbuf', 'ionice', 'chroot', 'doas', 'sudo', 'env', 'command',
  'builtin', 'exec', 'eval', 'source', '.', 'xargs', 'pushd', 'popd', 'alias', 'unalias', 'set', 'shopt', 'trap', 'enable', '!', 'export', 'unset']);
const NESTED_SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
const DECODERS = [['base64', /^(?:-d|--decode|-D)$/u], ['xxd', /^-r$/u], ['openssl', /^(?:enc|base64)$/u]];
const NODE_FLAGS = new Set(['--test', '--check', '--no-warnings']);
// The project's own test and check commands run now (C-1); every other package script parks as X.
const PACKAGE_MANAGERS = new Set(['npm', 'pnpm', 'yarn']);
const PACKAGE_CHECK = /^(?:test|run (?:test|check|lint|build|typecheck)(?::[\w-]+)?)$/u;
const NODE_WRITE_ARGS = /^(?:--write|-w|--out|-o|--output|--fix|--update|-u)(?:=.*)?$/u;
const SCRIPT_EXTENSIONS = /\.(?:mjs|cjs|js)$/u;

// Network, package-script, delete and privilege verbs: a parked step that uses one may reach outside the
// project or cannot be undone, so it keeps a finished run open in wrap-up.
const OUTWARD_VERBS = new Set(['npm', 'pnpm', 'yarn', 'bun', 'npx', 'bunx', 'make', 'gh', 'curl', 'wget', 'ssh', 'scp', 'sftp', 'rsync',
  'docker', 'podman', 'aws', 'gcloud', 'az', 'kubectl', 'helm', 'terraform', 'rm', 'rmdir', 'unlink', 'shred', 'truncate', 'dd', 'sudo',
  'doas', 'chroot', 'nc', 'ncat', 'telnet', 'ftp', 'open', 'osascript', 'launchctl', 'crontab', 'kill', 'pkill', 'killall', 'brew', 'pip', 'pip3', 'cargo', 'go']);
const LOCAL_VERBS = new Set([...READERS, 'cd', 'touch', 'mkdir', 'cp', 'mv', 'node', 'python', 'python3', 'deno', 'perl', 'ruby', 'time', 'pushd', 'popd',
  'shasum', 'sha256sum', 'md5', 'md5sum', 'basename', 'dirname', 'realpath', 'printf', 'date', 'tr', 'sed', 'tree', 'du', 'which', 'type', 'git']);
// Git subcommands that touch only this clone; anything else (push, fetch, remote, an alias) may reach outside.
const GIT_LOCAL = new Set(['add', 'commit', ...GIT_READS, 'branch', 'checkout', 'switch', 'restore', 'stash', 'mv', 'rm', 'merge', 'rebase',
  'cherry-pick', 'grep', 'describe', 'shortlog', 'reflog', 'revert', 'apply', 'init']);

// Verbs that move, remove, relink or rewrite the paths they name; one that names a folder holding the run state is refused.
const MUTATORS = new Set(['rm', 'rmdir', 'unlink', 'mv', 'cp', 'ln', 'shred', 'truncate', 'chmod', 'chown', 'chgrp', 'chflags', 'dd', 'tar',
  'rsync', 'install', 'patch']);
const GIT_MUTATORS = new Set(['rm', 'mv', 'clean']);

/** Grok Build's shell tool, with the display names other surfaces use for it. */
export const SHELL_TOOL = /^(?:run_terminal_command|bash|Bash|shell)$/u;

class Unreadable extends Error {}
class RefusedError extends Error {}

/** Realpath of the nearest existing ancestor plus the rest; null when a link on the way dangles. */
export function realish(path) {
  let current = resolve(path);
  const rest = [];
  for (;;) {
    let status;
    try {
      status = lstatSync(current, { throwIfNoEntry: false });
    } catch {
      status = undefined;
    }
    if (status) {
      try {
        return join(realpathSync(current), ...rest.reverse());
      } catch {
        return null;
      }
    }
    const parent = dirname(current);
    if (parent === current) return join(current, ...rest.reverse());
    rest.push(basename(current));
    current = parent;
  }
}

/** The homes whose secrets and host folders are never read or written, including the account's real home. */
export function protectedHomes(env = process.env) {
  const homes = new Set();
  let account = null;
  try {
    account = userInfo().homedir;
  } catch {
    account = null;
  }
  for (const value of [homedir(), env.HOME, account]) {
    if (typeof value === 'string' && isAbsolute(value)) homes.add(realish(value) ?? value);
  }
  return [...homes];
}

const HOME_SECRETS = ['.ssh', '.aws', '.gnupg', '.npmrc', '.netrc', '.pypirc', '.docker', '.kube', '.config', '.local/share/keyrings',
  'Library/Keychains', '.zshrc', '.zshenv', '.zprofile', '.zlogin', '.bashrc', '.bash_profile', '.bash_login', '.profile', '.claude',
  '.claude.json', '.grok', '.hermes', '.gemini', '.cursor', '.agents', '.git-credentials', '.gitconfig'];
const SECRET_NAME = /^(?:\.env(?:\..+)?|\.envrc|\.mcp\.json|id_(?:rsa|dsa|ecdsa|ed25519)(?:\.pub)?|.*\.(?:pem|key|p12|pfx|keystore|jks|kdbx|ovpn|gpg|asc))$/iu;
const SAFE_ENV_NAME = /^\.env\.(?:example|sample|template)$/iu;

const inside = (child, parent) => {
  const a = fold(child);
  const b = fold(parent);
  return a === b || a.startsWith(b.endsWith(sep) ? b : `${b}${sep}`);
};

const LINK_HOPS = 16;

/**
 * Every place a path passes through while its links resolve, hop by hop (C-5): the path as written, each link's
 * target in turn (parents resolved at each hop), and the final real path. A dangling last target is still listed,
 * so a link into a protected folder that does not exist yet is caught. `loop` is true past LINK_HOPS hops.
 */
export function linkChain(path) {
  const paths = [resolve(path)];
  let current = resolve(path);
  for (let hop = 0; hop <= LINK_HOPS; hop += 1) {
    const parent = realish(dirname(current)) ?? dirname(current);
    current = join(parent, basename(current));
    paths.push(current);
    let status;
    try {
      status = lstatSync(current, { throwIfNoEntry: false });
    } catch {
      return { paths, loop: false };
    }
    if (!status?.isSymbolicLink()) return { paths, loop: false };
    let target;
    try {
      target = readlinkSync(current);
    } catch {
      return { paths, loop: false };
    }
    current = resolve(dirname(current), target);
  }
  return { paths, loop: true };
}

/**
 * Why a path is never touched by a run, or null. Checked after links resolve and, on macOS and Windows, case-folded.
 * The project root and the session read roots stay usable when they sit inside a hidden home folder; the named
 * secret folders and secret file names are refused everywhere.
 */
export function protectedReason(path, { homes, extraRoots = [], projectReal = null, readRoots = [] }) {
  const chain = linkChain(path);
  if (chain.loop) return 'a link loop';
  const real = realish(path) ?? resolve(path);
  for (const candidate of new Set([...chain.paths, real])) {
    if (SECRET_NAME.test(basename(candidate)) && !SAFE_ENV_NAME.test(basename(candidate))) return `a secret file (${basename(candidate)})`;
    for (const home of homes) {
      for (const name of HOME_SECRETS) if (inside(candidate, join(home, name))) return `a protected home folder (~/${name})`;
      // Every other hidden entry at the top of a home holds some tool's settings or credentials, other agent hosts' included.
      const first = inside(candidate, home) ? relative(home, candidate).split(sep)[0] : '';
      if (first.startsWith('.') && first !== '..') {
        const hidden = join(home, first);
        const usable = [projectReal, ...readRoots].filter((root) => root && inside(root, hidden));
        if (!usable.some((root) => inside(candidate, root))) return `a hidden home folder (~/${first})`;
      }
    }
    for (const root of extraRoots) if (root && inside(candidate, root)) return 'a protected host folder';
  }
  return null;
}

/** Whether every part of a command is a reader, a Git read or a `cd`: all a session watching another's run may do. */
export function readsOnly(command) {
  try {
    return splitOperators(command).parts.every((part) => {
      const [verb, sub] = words(part.trim());
      return verb !== undefined && (READERS.has(verb) || verb === 'cd' || (verb === 'git' && GIT_READS.has(sub)));
    });
  } catch {
    return false;
  }
}

/** Splits a command into operator-separated parts, keeping quotes. Throws Unreadable for unpaired quotes. */
export function splitOperators(command) {
  const parts = [];
  const operators = [];
  let current = '';
  let quote = null;
  for (let index = 0; index < command.length; index += 1) {
    const char = command[index];
    if (quote) {
      current += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      current += char;
      continue;
    }
    const two = command.slice(index, index + 2);
    if (two === '&&' || two === '||') {
      parts.push(current);
      operators.push(two);
      current = '';
      index += 1;
      continue;
    }
    if (char === ';' || char === '|' || char === '\n' || (char === '&' && command[index + 1] !== '>' && command[index - 1] !== '>')) {
      parts.push(current);
      operators.push(char === '\n' ? ';' : char);
      current = '';
      continue;
    }
    current += char;
  }
  if (quote) throw new Unreadable('its quotes do not pair');
  parts.push(current);
  return { parts, operators };
}

const STATUS_LABEL = /^[ \t]*echo[ \t]+"([A-Za-z][A-Za-z0-9_-]*):\$\?"[ \t]*$/u;

/** The label of `echo "<label>:$?"` (a literal word, `$?` the only `$`, nothing after the closing quote), or null. */
export const statusLabel = (part) => STATUS_LABEL.exec(part)?.[1] ?? null;

/** Words of one part with quotes removed. Throws Unreadable for anything the reader does not model. */
export function words(part) {
  const out = [];
  const globs = [];
  let word = null;
  let quote = null;
  let globbed = false;
  const push = () => {
    if (word !== null) {
      if (globbed) globs.push(out.length);
      out.push(word);
    }
    word = null;
    globbed = false;
  };
  for (let index = 0; index < part.length; index += 1) {
    const char = part[index];
    if (quote === "'") {
      if (char === "'") quote = null;
      else word += char;
      continue;
    }
    if (quote === '"') {
      if (char === '"') quote = null;
      else if (char === '$' || char === '`' || char === '\\') throw new Unreadable('it expands or escapes inside double quotes');
      else word += char;
      continue;
    }
    if (char === ' ' || char === '\t') {
      push();
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      word ??= '';
      continue;
    }
    if (char === '$' || char === '`') throw new Unreadable('it expands a variable or a command');
    if (char === '\\') throw new Unreadable('it uses an escape');
    if ('*?['.includes(char)) {
      if (!GLOB_VALUE.test(word ?? '')) throw new Unreadable('it uses a glob');
      globbed = true;
      word += char;
      continue;
    }
    if ('{}'.includes(char)) throw new Unreadable('it uses braces');
    if ('<>'.includes(char)) throw new Unreadable('it redirects input or output');
    if ('()'.includes(char)) throw new Unreadable('it opens a subshell');
    if (char === '#' && word === null) throw new Unreadable('it carries a comment');
    if (char === '~' && word === null) {
      const next = part[index + 1];
      if (next !== undefined && next !== '/' && next !== ' ' && next !== '\t') throw new RefusedError('it names another account home (~user)');
      throw new Unreadable('it uses ~');
    }
    if (/[\u0000-\u001f\u007f]/u.test(char)) throw new Unreadable('it carries a control character');
    word = (word ?? '') + char;
  }
  if (quote) throw new Unreadable('its quotes do not pair');
  push();
  // Which words carry an unquoted glob; segmentKind lets them through only for a read-only search.
  if (globs.length > 0) Object.defineProperty(out, 'globs', { value: globs });
  return out;
}

const isFlag = (word) => word.startsWith('-') && word !== '-';

function pathCheck(word, cwd, ctx) {
  const abs = resolve(cwd, word);
  const reason = protectedReason(abs, ctx);
  if (reason) throw new RefusedError(`it names ${reason}`);
  return abs;
}

export function gitInternals(abs, ctx) {
  const real = realish(abs);
  for (const candidate of [...linkChain(abs).paths, real].filter(Boolean)) {
    const rel = relative(ctx.projectReal, candidate);
    if (rel.split(sep).some((name) => name.toLowerCase() === '.git')) return true;
    if (ctx.stateDir && inside(candidate, ctx.stateDir)) return true;
  }
  return false;
}

// Where a new or existing local path really lands: { ok } inside the project (or inside `repo`, a chartered
// repository the caller has checked), or a reason it is X or refused.
function localTarget(abs, ctx, repo = null) {
  if (gitInternals(abs, ctx)) throw new RefusedError('it writes inside .git or the run state');
  const real = realish(abs);
  if (real === null) return { ok: false, reason: 'a link on its path dangles' };
  if (!inside(real, ctx.projectReal) && !(repo && inside(real, repo))) return { ok: false, reason: 'its path leaves the project' };
  if (gitInternals(real, ctx)) throw new RefusedError('it writes inside .git or the run state');
  return { ok: true, real };
}

const exists = (abs) => lstatSync(abs, { throwIfNoEntry: false }) !== undefined;

// `repo` is a chartered repository the caller has checked; a step may then land there too.
function tierBSegment(verb, args, cwd, ctx, repo = null) {
  const fail = (reason) => ({ kind: 'x', reason });
  const paths = args.filter((word) => !isFlag(word));
  const flags = args.filter(isFlag);
  for (const word of paths) pathCheck(word, cwd, ctx);
  if (verb === 'touch' || verb === 'mkdir') {
    if (flags.some((flag) => !(verb === 'mkdir' && flag === '-p'))) return fail(`${verb} uses a flag outside the allowlist`);
    if (paths.length === 0) return fail(`${verb} names no path`);
    for (const word of paths) {
      const target = localTarget(resolve(cwd, word), ctx, repo);
      if (!target.ok) return fail(target.reason);
    }
    return { kind: 'b', fresh: paths.every((word) => !exists(resolve(cwd, word))) };
  }
  if (verb === 'cp' || verb === 'mv') {
    const allowed = verb === 'cp' ? new Set(['-r', '-R', '-p']) : new Set();
    if (flags.some((flag) => !allowed.has(flag))) return fail(`${verb} uses a flag outside the allowlist`);
    if (paths.length < 2) return fail(`${verb} needs a source and a destination`);
    const sources = paths.slice(0, -1).map((word) => resolve(cwd, word));
    const destination = resolve(cwd, paths.at(-1));
    for (const source of sources) {
      const target = localTarget(source, ctx, repo);
      if (!target.ok || !exists(source)) return fail(target.ok ? 'a source does not exist' : target.reason);
    }
    const status = lstatSync(destination, { throwIfNoEntry: false });
    if (status && status.isDirectory() && !status.isSymbolicLink()) {
      const target = localTarget(destination, ctx, repo);
      if (!target.ok) return fail(target.reason);
      for (const source of sources) {
        if (exists(join(destination, basename(source)))) return fail('it would overwrite a file');
        const inner = localTarget(join(destination, basename(source)), ctx, repo);
        if (!inner.ok) return fail(inner.reason);
      }
      return { kind: 'b', fresh: true };
    }
    if (status) {
      const target = localTarget(destination, ctx, repo);
      if (!target.ok) return fail(target.reason);
      return fail('it would overwrite a file');
    }
    if (sources.length > 1) return fail('several sources need an existing folder');
    const target = localTarget(destination, ctx, repo);
    return target.ok ? { kind: 'b', fresh: true } : fail(target.reason);
  }
  return fail(`${verb} is not on the local allowlist`);
}

// Named existing files only; pathspec magic (`:/`, `:(top)`, `:!x`) reaches past the named file. In a repository
// the charter covers on its branch the add is `chartered`, and every file must sit in that repository itself.
// There a named folder stands for the files git would stage from it (folderFiles), each judged like a named file.
function gitAddSegment(args, cwd, ctx) {
  if (args.length === 0 || args.some((word) => isFlag(word) || word === '.' || word === '*' || word.startsWith(':'))) return { kind: 'x', reason: 'git add must name its files' };
  const head = gitHead(cwd);
  const chartered = chartersHead(head, ctx);
  const files = [];
  const folders = [];
  for (const word of args) {
    const abs = pathCheck(word, cwd, ctx);
    const target = localTarget(abs, ctx, chartered ? head.repo : null);
    if (!target.ok) return { kind: 'x', reason: target.reason };
    const status = lstatSync(abs, { throwIfNoEntry: false });
    if (chartered && status?.isDirectory()) folders.push(word);
    else if (!status || !status.isFile()) return { kind: 'x', reason: 'git add must name existing files' };
    else files.push(abs);
  }
  if (folders.length > 0) {
    const listed = folderFiles(cwd, folders);
    if (listed === null) return { kind: 'x', reason: 'git add must name existing files' };
    const secret = listed.find((name) => FOLDER_SECRET.test(basename(name)) && !SAFE_ENV_NAME.test(basename(name)));
    if (secret) throw new RefusedError(`the folder holds a secret or credential file (${basename(secret)})`);
    for (const name of listed) {
      const abs = pathCheck(join(head.repo, name), cwd, ctx);
      const target = localTarget(abs, ctx, head.repo);
      if (!target.ok) return { kind: 'x', reason: target.reason };
      if (!lstatSync(abs, { throwIfNoEntry: false })?.isFile()) return { kind: 'x', reason: 'git add must name existing files' };
      files.push(abs);
    }
  }
  for (const abs of files) {
    if (chartered && gitHead(dirname(realish(abs) ?? abs))?.repo !== head.repo) return { kind: 'x', reason: 'git add names a file in another repository' };
  }
  return { kind: 'b', gitAdd: true, chartered };
}

// The files `git add <folder>` would stage: tracked ones and untracked ones git does not ignore, named from the
// repository top. `ls-files` runs no clean filter, hook or file monitor a repository config could name (`add
// --dry-run` would), and `--literal-pathspecs` takes each folder name as written. Null when git cannot list them, the
// folders hold nothing, or the list passes the cap; the add then stays parked.
const MAX_FOLDER_ADD_FILES = 2000;
const FOLDER_SECRET = new RegExp(`${SECRET_NAME.source}|^(?:\\.netrc|\\.npmrc|\\.pypirc|\\.git-credentials|\\.?credentials(?:\\.json)?|.*\\.(?:keystore|jks))$`, 'iu');
function folderFiles(cwd, folders) {
  const list = (extra) => spawnSync('git', ['--literal-pathspecs', '--no-optional-locks', '-c', 'core.fsmonitor=false', '-C', cwd, 'ls-files', '-z', '--full-name', ...extra, '--', ...folders], {
    encoding: 'utf8', timeout: 5000, stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 4 * 1024 * 1024,
  });
  const tracked = list([]);
  const untracked = list(['-o', '--exclude-standard']);
  if (tracked.status !== 0 || untracked.status !== 0) return null;
  const names = [...new Set(`${tracked.stdout}${untracked.stdout}`.split('\0').filter(Boolean))];
  return names.length === 0 || names.length > MAX_FOLDER_ADD_FILES ? null : names;
}

/** Whether a reader walks folders: find and rg always, grep and ls only with their recursive flags. */
function recursiveRead(verb, args) {
  if (verb === 'find' || verb === 'rg') return true;
  const letter = verb === 'grep' ? /[rR]/u : verb === 'ls' ? /R/u : null;
  if (!letter) return false;
  // grep also recurses with `-d recurse` or `--directories=recurse`.
  const directories = (word, index) => (word === '-d' || longPrefix(word, 'directories', 3)) && (/=(.*)$/u.exec(word)?.[1] ?? args[index + 1]) === 'recurse';
  if (verb === 'grep' && args.some(directories)) return true;
  return args.some((word) => {
    if (word.startsWith('--')) {
      const name = word.slice(2).split('=')[0];
      return name !== '' && ['recursive', 'dereference-recursive'].some((long) => long.startsWith(name));
    }
    const cluster = /^-([a-zA-Z]+)/u.exec(word)?.[1];
    return cluster !== undefined && letter.test(cluster);
  });
}

/** Whether a folder holds a home or a protected host root inside it (or is one). */
function holdsProtected(abs, ctx) {
  return [...ctx.homes, ...(ctx.extraRoots ?? [])].some((root) => root && inside(root, abs));
}

function readerAllowed(abs, ctx) {
  const real = realish(abs) ?? abs;
  // A file the user named by its full path in a typed prompt (start-work-run.mjs): that exact file only, never its folder.
  return ctx.readRoots.some((root) => inside(real, root)) || (ctx.namedReads ?? []).some((file) => (realish(file) ?? file) === real);
}

// open() follows a link before `..` where resolve() drops `link/..`, so the file a reader really opens is checked too.
function readable(word, cwd, ctx) {
  const abs = pathCheck(word, cwd, ctx);
  const real = physical(cwd, word);
  if (real !== null && real !== abs) pathCheck(real, cwd, ctx);
  return readerAllowed(abs, ctx) && (real === null || readerAllowed(real, ctx));
}

// A long option written as any unique prefix of its full name (`--incl` for `--include-untracked`).
const longPrefix = (word, full, least = 1) => {
  const body = /^--([^=]+)/u.exec(word)?.[1];
  return body !== undefined && body.length >= least && full.startsWith(body);
};

// grep and rg operands. The pattern is the first plain word unless `-e`/`--regexp` or `-f`/`--file` gives it, and then
// every plain word is a path (a pattern list file is a path too).
function grepOperands(args) {
  const operands = [];
  const lists = [];
  let given = false;
  for (let index = 0; index < args.length; index += 1) {
    const word = args[index];
    if (word === '--') {
      operands.push(...args.slice(index + 1));
      break;
    }
    if (!isFlag(word)) {
      operands.push(word);
      continue;
    }
    // `rg --files` lists files and takes no pattern; grep's `-d ACTION` takes a value.
    if (word === '--files') {
      given = true;
      continue;
    }
    // rg's `-g`, `--glob` and `--iglob` take the next word as a file filter, not as the pattern.
    if (word === '-d' || word === '-g' || word === '--glob' || word === '--iglob' || (longPrefix(word, 'directories', 3) && !word.includes('='))) {
      index += 1;
      continue;
    }
    const short = /^-([a-zA-Z0-9]+)$/u.exec(word)?.[1];
    if (short !== undefined) {
      const at = short.search(/[ef]/u);
      if (at === -1) continue;
      given = true;
      if (at < short.length - 1) {
        if (short[at] === 'f') lists.push(short.slice(at + 1));
      } else if (index + 1 < args.length) {
        index += 1;
        if (short[at] === 'f') lists.push(args[index]);
      }
      continue;
    }
    const value = /^--[^=]+=(.*)$/u.exec(word)?.[1];
    if (longPrefix(word, 'regexp', 3)) {
      given = true;
      if (value === undefined) index += 1;
    } else if (/^--fi(?:le?)?(?:=|$)/u.test(word)) {
      given = true;
      if (value !== undefined) lists.push(value);
      else if (index + 1 < args.length) lists.push(args[(index += 1)]);
    }
  }
  return { operands: given ? operands : operands.slice(1), lists };
}

function readerSegment(verb, args, cwd, ctx) {
  if (readerWrites(verb, args)) return { kind: 'x', reason: `${verb} uses a flag that writes or runs` };
  const paths = args.filter((word) => !isFlag(word));
  // jq's filter is a program: it can read the environment, more input, modules and argument lists (H3). Only a
  // plain filter with output flags reads like a reader.
  if (verb === 'jq') {
    if (args.some((word) => isFlag(word) && !JQ_FLAGS.test(word))) return { kind: 'x', reason: 'jq uses a flag that reads files, modules or arguments' };
    if (paths.length > 0 && JQ_UNSAFE.test(paths[0])) return { kind: 'x', reason: 'the jq filter reads the environment, more input or a module' };
  }
  // A recursive read of a folder that holds a protected one (a home, `/`) would read the secrets inside it (R5-4).
  const recursive = recursiveRead(verb, args);
  if (verb === 'grep' || verb === 'rg') {
    // With no path, rg and a recursive grep search the folder they run in.
    const { operands, lists } = grepOperands(args);
    const targets = operands.length > 0 ? operands : recursive ? ['.'] : [];
    for (const word of targets) {
      const abs = realish(resolve(cwd, word)) ?? resolve(cwd, word);
      if (recursive && holdsProtected(abs, ctx)) throw new RefusedError('it reads a folder that holds a protected home folder');
    }
    for (const word of [...targets, ...lists]) {
      if (!readable(word, cwd, ctx)) return { kind: 'x', reason: 'it reads outside the project' };
    }
    return { kind: 'read' };
  }
  if (recursive) {
    for (const word of paths) {
      const abs = realish(resolve(cwd, word)) ?? resolve(cwd, word);
      if (holdsProtected(abs, ctx)) throw new RefusedError('it reads a folder that holds a protected home folder');
    }
  }
  // uniq writes its second operand.
  if (verb === 'uniq' && paths.length > 1) return { kind: 'x', reason: 'uniq writes its second operand' };
  for (const word of paths) {
    if (verb === 'echo' || verb === 'jq') pathCheck(word, cwd, ctx);
    else if (!readable(word, cwd, ctx)) return { kind: 'x', reason: 'it reads outside the project' };
  }
  // jq takes a filter first; every later word is a path.
  if (verb === 'jq' && paths.slice(1).some((word) => !readable(word, cwd, ctx))) {
    return { kind: 'x', reason: 'it reads outside the project' };
  }
  if ((verb === 'pwd' || verb === 'ls' || verb === 'find') && paths.length === 0 && !readerAllowed(cwd, ctx)) {
    return { kind: 'x', reason: 'it reads outside the project' };
  }
  return { kind: 'read' };
}

// The helper scripts the plan skills tell the model to run mid-run. A project install keeps them under the project, where
// they already run; a user install keeps them under `~/.grok/skills`, a host folder, so they run only by this exact path.
const OWN_HELPERS = new Set(['lit-plan/scripts/scaffold-plan.mjs', 'lit-plan/scripts/goal-propose.mjs', 'lit-plan/scripts/validate-plan.mjs',
  'review-work/scripts/check-lanes.mjs']);

function ownHelper(word, cwd, ctx) {
  const abs = resolve(cwd, word);
  return ctx.homes.some((home) => {
    const root = join(home, '.grok', 'skills');
    const rel = relative(root, abs);
    return OWN_HELPERS.has(rel.split(sep).join('/')) && realish(abs) === join(realish(root) ?? root, rel) && exists(abs);
  });
}

// `goal-propose.mjs plans/<name>.md` writes only the project's own consent file and runs the plan's `check:` once, so
// it runs now only for one plain plan file below the project whose check is absent or is itself a call the guard lets
// run. Any other plan, argument or check parks the call like any other step.
// The script is the plugin's own wherever its install put it: under a project's `.grok/skills` it runs as a project
// script, under the user install as an own helper. On a case-insensitive file system a case-variant spelling names the
// same file, so the match folds case there.
const PROPOSE_SCRIPT = new RegExp(String.raw`[\\/]\.grok[\\/]skills[\\/]lit-plan[\\/]scripts[\\/]goal-propose\.mjs$`, CASE_FOLD ? 'iu' : 'u');

function proposeRuns(args, cwd, ctx) {
  if (ctx.proposing || args.length !== 1 || !/^plans\/[\w.-]+\.md$/u.test(args[0])) return false;
  const here = realish(cwd);
  const plan = resolve(cwd, args[0]);
  const real = realish(plan);
  if (here === null || real === null || !inside(here, ctx.projectReal) || !inside(real, ctx.projectReal) || gitInternals(real, ctx)) return false;
  let text;
  try {
    const status = lstatSync(plan);
    if (status.isSymbolicLink() || !status.isFile() || status.size > 1_000_000) return false;
    text = readFileSync(plan, 'utf8');
  } catch {
    return false;
  }
  const done = parseDoneWhen(text);
  if (!done.ok) return true;
  // A check that runs only because it is a local step (a new file, a branch) still changes the tree each time.
  const verdict = classifyCommand(done.check, { ...ctx, cwd, proposing: true });
  return verdict.decision === 'allow' && !verdict.unasked;
}

function scriptIndex(args) {
  let index = 0;
  while (index < args.length && NODE_FLAGS.has(args[index])) index += 1;
  return index;
}

function nodeSegment(args, cwd, ctx) {
  // The version query prints one line and reads no file, so it runs even when the parked list is full.
  if (args.length === 1 && (args[0] === '-v' || args[0] === '--version')) return { kind: 'node' };
  // `node --check <file>` (or `-c`) only parses the file and never runs it: a read of that file.
  if (args.length === 2 && (args[0] === '--check' || args[0] === '-c') && !isFlag(args[1])) {
    return readable(args[1], cwd, ctx) ? { kind: 'read' } : { kind: 'x', reason: 'node --check reads a file outside the readable folders' };
  }
  const index = scriptIndex(args);
  if (index < args.length && isFlag(args[index])) return { kind: 'x', reason: 'node runs inline code or an unknown flag' };
  if (index === args.length) return args.includes('--test') && readerAllowed(cwd, ctx) ? { kind: 'node' } : { kind: 'x', reason: 'node names no script' };
  const own = ownHelper(args[index], cwd, ctx);
  const script = own ? resolve(cwd, args[index]) : pathCheck(args[index], cwd, ctx);
  const real = realish(script);
  if (!own && (!SCRIPT_EXTENSIONS.test(script) || real === null || !inside(real, ctx.projectReal) || gitInternals(real, ctx))) return { kind: 'x', reason: 'node runs a script outside the project' };
  if (!exists(script)) return { kind: 'x', reason: 'node names a missing script' };
  if (PROPOSE_SCRIPT.test(real ?? script) && !proposeRuns(args.slice(index + 1), cwd, ctx)) {
    return { kind: 'x', reason: 'goal-propose would run a plan check the guard parks, or names a plan it cannot read' };
  }
  for (const word of args.slice(index + 1)) {
    if (NODE_WRITE_ARGS.test(word)) return { kind: 'x', reason: 'the script is asked to write' };
    if (!isFlag(word)) pathCheck(word, cwd, ctx);
  }
  return { kind: 'node' };
}

// `python3 <script.py inside the project> [plain args]` runs like `node <script>`, `-m pytest` like `node --test` and
// `--version` is a read; any other flag (-c, -m <module>) or an outside script parks as X.
function pythonSegment(args, cwd, ctx) {
  if (args.length === 1 && (args[0] === '--version' || args[0] === '-V')) return { kind: 'read' };
  if (args[0] === '-m' && args[1] === 'pytest') return pytestSegment(args.slice(2), cwd, ctx);
  if (args.length === 0 || isFlag(args[0])) return { kind: 'x', reason: 'python runs inline code, a module or a flag' };
  const script = pathCheck(args[0], cwd, ctx);
  const real = realish(script);
  if (!/\.py$/u.test(script) || real === null || !inside(real, ctx.projectReal) || gitInternals(real, ctx)) return { kind: 'x', reason: 'python runs a script outside the project' };
  if (!exists(script)) return { kind: 'x', reason: 'python names a missing script' };
  if (args.slice(1).some((word) => NODE_WRITE_ARGS.test(word))) return { kind: 'x', reason: 'the script is asked to write' };
  return { kind: 'node' };
}

// `pytest [args]` and `python -m pytest [args]` run the project's tests like `node --test`: from a folder inside the
// project, on paths inside it. A word that looks like a path (or the value after `--flag=`) is one, with any `::test`
// id cut off; a flag without `=` that carries a `/` parks; other words are data.
function pytestSegment(args, cwd, ctx) {
  const here = realish(cwd);
  if (here === null || !inside(here, ctx.projectReal)) return { kind: 'x', reason: 'pytest runs outside the project' };
  for (const word of args) {
    if (isFlag(word) && !word.includes('=')) {
      if (word.includes('/')) return { kind: 'x', reason: 'pytest uses a flag that names a path' };
      continue;
    }
    const value = isFlag(word) ? word.slice(word.indexOf('=') + 1) : word;
    if (!/^[./~]|\//u.test(value)) continue;
    const real = realish(pathCheck(value.split('::')[0], cwd, ctx));
    if (real === null || !inside(real, ctx.projectReal) || gitInternals(real, ctx)) return { kind: 'x', reason: 'pytest names a path outside the project' };
  }
  return { kind: 'node' };
}

// `bash|sh|zsh <script file inside the project> [plain args]` runs like `node <script>`: the file must be a regular
// file whose real path stays in the project. A flag anywhere (`-c`, `-s`, `-x`), a missing file or one that links out
// parks as X; dash, ksh and fish are not read this way.
const SCRIPT_SHELLS = new Set(['bash', 'sh', 'zsh']);
function shellScriptSegment(verb, args, cwd, ctx) {
  if (args.some(isFlag)) return { kind: 'x', reason: `${verb} runs with a flag` };
  const script = pathCheck(args[0], cwd, ctx);
  const real = realish(script);
  if (real === null || !inside(real, ctx.projectReal) || gitInternals(real, ctx)) return { kind: 'x', reason: `${verb} runs a script outside the project` };
  if (!lstatSync(real, { throwIfNoEntry: false })?.isFile()) return { kind: 'x', reason: `${verb} names a missing script` };
  return { kind: 'node' };
}

// `npm --prefix <folder> <check>` and `npm --prefix=<folder> <check>` are that folder's own `npm <check>`: the folder
// is a plain path inside the project with its own package.json, and the check passes PACKAGE_CHECK as it would there.
const PLAIN_FOLDER = /^[\w.@+/-]+$/u;
function prefixedPackage(args, cwd, ctx) {
  const joined = args[0] !== '--prefix';
  const folder = joined ? args[0].slice('--prefix='.length) : args[1];
  const rest = args.slice(joined ? 1 : 2);
  if (!folder || folder.startsWith('-') || !PLAIN_FOLDER.test(folder)) return { kind: 'x', reason: 'npm --prefix names no plain folder' };
  const real = realish(resolve(cwd, folder));
  if (!(real && inside(real, ctx.projectReal) && !gitInternals(real, ctx) && lstatSync(join(real, 'package.json'), { throwIfNoEntry: false })?.isFile())) {
    return { kind: 'x', reason: 'npm --prefix names a folder outside the project or with no package.json' };
  }
  const script = npmScriptSegment(rest, real, ctx);
  if (script) return script;
  return PACKAGE_CHECK.test(rest.join(' ')) ? { kind: 'node' } : { kind: 'x', reason: 'npm --prefix runs a script that is not a test or check' };
}

// `npm test [-- args]` and `npm run|run-script <name> [-- args]` run a script the working folder's package.json
// declares, like `node <script>` in the project. Three things keep it parked: a name that reads like a release step
// (the check names of PACKAGE_CHECK excepted), a release step in its body, its pre/post hooks or a script it calls by
// `npm run <name>` (followed three calls deep), and a call the guard cannot follow there (another package manager, a
// workspace or prefix flag, a missing script, deeper calls). An argument after `--` that reads as a path must stay in
// the project. Null for any other form and for a script the package.json does not declare: the older rules decide those.
const RELEASE_NAME = /publish|release|deploy|version|push|tag|bump/iu;
const CHECK_NAME = /^(?:test|check|lint|build|typecheck)(?::[\w-]+)?$/u;
const SCRIPT_NAME = /^[\w:.@/-]+$/u;
const SCRIPT_DEPTH = 3;

function declaredScripts(folder) {
  try {
    const file = join(folder, 'package.json');
    const status = lstatSync(file, { throwIfNoEntry: false });
    if (!status?.isFile() || status.size > 1_000_000) return null;
    const scripts = JSON.parse(readFileSync(file, 'utf8'))?.scripts;
    return scripts && typeof scripts === 'object' && !Array.isArray(scripts) ? scripts : {};
  } catch {
    return null;
  }
}

// What one script body does that matters here: `release` when it publishes, bumps a version, moves a dist-tag, or runs
// git commit/push/tag/reset/clean/config, a gh release or a changeset release; `calls`, the scripts it runs by name,
// null for a call the guard cannot follow (another package, a glob, a variable, another runner). For npm, pnpm and
// yarn the subcommand is the first word after the manager that is neither a flag nor a value flag's value (after
// `yarn npm`, the next one); as a fail-safe any whole word after the manager that is `publish`, `version` or `dist-tag`
// counts too, so an unknown value flag cannot hide it. `--version`, `check:version` and `version:check` are other words.
const MANAGER_RELEASE = new Set(['publish', 'version', 'dist-tag']);
const MANAGER_VALUE_FLAGS = new Set(['--registry', '--tag', '--otp', '--access', '--loglevel', '--userconfig', '--cache', '--scope']);
const CROSS_PACKAGE = /^(?:-w|-ws|--workspaces?|--prefix|-C|--filter|-F|--dir)(?:=.*)?$/u;
const GIT_RELEASE = new Set(['commit', 'push', 'tag', 'reset', 'clean', 'config']);
const NAMED_RUNNERS = new Set(['npm-run-all', 'run-s', 'run-p']);
const OTHER_RUNNERS = new Set(['npx', 'bun', 'bunx', 'concurrently']);
const scriptName = (name) => (name && !isFlag(name) && SCRIPT_NAME.test(name) ? name : null);

function readBody(body) {
  let release = false;
  const calls = [];
  for (const segment of body.split(/&&|\|\||[;|&\n]/u)) {
    const list = segment.trim().replace(/["']/gu, '').split(/\s+/u).filter(Boolean);
    for (const [at, word] of list.entries()) {
      const rest = list.slice(at + 1);
      if (word === 'npm' || word === 'pnpm' || word === 'yarn') {
        if (rest.some((item) => MANAGER_RELEASE.has(item))) release = true;
        const plain = [];
        for (let index = 0; index < rest.length; index += 1) {
          if (MANAGER_VALUE_FLAGS.has(rest[index])) index += 1;
          else if (!isFlag(rest[index])) plain.push(rest[index]);
        }
        const sub = word === 'yarn' && plain[0] === 'npm' ? plain[1] : plain[0];
        if (MANAGER_RELEASE.has(sub)) release = true;
        if (sub === undefined) continue;
        if (word !== 'npm' || rest.some((item) => CROSS_PACKAGE.test(item))) calls.push(null);
        else if (sub === 'run' || sub === 'run-script') calls.push(scriptName(plain[1]));
        else if (['test', 't', 'tst', 'start', 'stop', 'restart'].includes(sub)) calls.push(sub === 't' || sub === 'tst' ? 'test' : sub);
      } else if (NAMED_RUNNERS.has(word)) {
        const names = rest.filter((item) => !isFlag(item));
        calls.push(...(names.length ? names.map(scriptName) : [null]));
      } else if (OTHER_RUNNERS.has(word)) {
        calls.push(null);
        if (rest[0] === 'changeset' && (rest[1] === 'publish' || rest[1] === 'version')) release = true;
      } else if (word === 'git') {
        let index = 0;
        while (rest[index] === '-C' || rest[index] === '-c') index += 2;
        if (GIT_RELEASE.has(rest[index])) release = true;
      } else if (word === 'gh' && rest.includes('release')) {
        release = true;
      } else if (word === 'changeset' && (rest[0] === 'publish' || rest[0] === 'version')) {
        release = true;
      }
    }
  }
  return { release, calls };
}

// Why a declared script may not run now, or null: it, its pre and post hooks and every script they call by name.
function scriptBlocker(scripts, name, depth = 0, seen = new Set()) {
  if (depth > SCRIPT_DEPTH) return `script ${name} is called deeper than the guard follows`;
  if (seen.has(name)) return null;
  seen.add(name);
  if (!Object.hasOwn(scripts, name)) return `script ${name} is not declared`;
  for (const each of [`pre${name}`, name, `post${name}`]) {
    if (!Object.hasOwn(scripts, each)) continue;
    const body = scripts[each];
    if (typeof body !== 'string') return `script ${each} is not text`;
    const { release, calls } = readBody(body);
    if (release) return `script ${each} runs a release step`;
    for (const callee of calls) {
      if (callee === null) return `script ${each} calls something the guard cannot follow`;
      const why = scriptBlocker(scripts, callee, depth + 1, seen);
      if (why) return why;
    }
  }
  return null;
}

function npmScriptSegment(args, cwd, ctx) {
  const [verb, ...rest] = args;
  let name;
  let extra;
  if (verb === 'test') [name, extra] = ['test', rest];
  else if (verb === 'run' || verb === 'run-script') [name, ...extra] = rest;
  else return null;
  if (!name || isFlag(name) || !SCRIPT_NAME.test(name) || (extra.length > 0 && extra[0] !== '--')) return null;
  const here = realish(cwd);
  if (here === null || !inside(here, ctx.projectReal) || gitInternals(here, ctx)) return { kind: 'x', reason: 'npm runs a script outside the project' };
  const scripts = declaredScripts(here);
  if (scripts === null) return { kind: 'x', reason: 'npm runs outside the project or with no package.json' };
  if (!Object.hasOwn(scripts, name)) return null;
  if (RELEASE_NAME.test(name) && !CHECK_NAME.test(name)) return { kind: 'x', reason: `npm script ${name} is named like a release step` };
  const blocker = scriptBlocker(scripts, name);
  if (blocker) return { kind: 'x', reason: `npm ${blocker}` };
  for (const word of extra.slice(1)) {
    if (isFlag(word) && !word.includes('=')) {
      if (word.includes('/')) return { kind: 'x', reason: 'npm passes a flag that names a path' };
      continue;
    }
    const value = isFlag(word) ? word.slice(word.indexOf('=') + 1) : word;
    if (!/^[./~]|\//u.test(value)) continue;
    const real = realish(pathCheck(value, here, ctx));
    if (real === null || !inside(real, ctx.projectReal) || gitInternals(real, ctx)) return { kind: 'x', reason: 'npm passes a path outside the project' };
  }
  return { kind: 'node' };
}

// gh reads: `gh api` (GET only), `gh pr list|view` and `gh run view`, each with a closed list of flags whose values are
// checked. No method, field, input, header, host, cache, pagination, template, web, comment or log flag is on it, so
// the call sends one GET to GitHub, writes nothing and opens no browser.
const GH_JQ = (value) => value !== undefined && !JQ_UNSAFE.test(value);
const GH_REPO = /^[\w.-]+\/[\w.-]+$/u;
const GH_ENDPOINT = /^[a-z][\w-]*(?:\/[\w.@:+~,=-]+)*(?:\?[\w.@:+~,=&%-]*)?$/u;
const GH_FLAGS = {
  api: { '-X': (value) => value === 'GET', '--method': (value) => value === 'GET', '-q': GH_JQ, '--jq': GH_JQ },
  'pr list': { '-s': (value) => /^(?:open|closed|merged|all)$/u.test(value ?? ''), '--state': (value) => /^(?:open|closed|merged|all)$/u.test(value ?? ''),
    '-L': (value) => /^\d+$/u.test(value ?? ''), '--limit': (value) => /^\d+$/u.test(value ?? '') },
  'pr view': {},
  'run view': {},
};
const GH_COMMON = { '--json': (value) => /^[A-Za-z]+(?:,[A-Za-z]+)*$/u.test(value ?? ''), '-q': GH_JQ, '--jq': GH_JQ, '-R': (value) => GH_REPO.test(value ?? ''),
  '--repo': (value) => GH_REPO.test(value ?? '') };
const GH_OPERAND = {
  api: (value) => value !== undefined && GH_ENDPOINT.test(value) && !value.startsWith('graphql') && !value.split('?')[0].split('/').some((part) => part === '.' || part === '..'),
  'pr list': (value) => value === undefined,
  'pr view': (value) => value === undefined || /^(?:\d+|[A-Za-z0-9_][\w./-]*)$/u.test(value),
  'run view': (value) => value === undefined || /^\d+$/u.test(value),
};

/** Whether `gh <args>` is one of the plain GitHub reads above. */
export function ghRead(args) {
  const key = args[0] === 'api' ? 'api' : `${args[0]} ${args[1]}`;
  if (!Object.hasOwn(GH_OPERAND, key)) return false;
  const flags = key === 'api' ? GH_FLAGS.api : { ...GH_COMMON, ...GH_FLAGS[key] };
  const operands = [];
  const rest = args.slice(key === 'api' ? 1 : 2);
  for (let index = 0; index < rest.length; index += 1) {
    const word = rest[index];
    if (!isFlag(word)) {
      operands.push(word);
      continue;
    }
    // `--name=value` and `-XGET` carry their value; otherwise it is the next word.
    const long = /^(--[^=]+)=(.*)$/u.exec(word);
    const short = /^(-[A-Za-z])(.+)$/u.exec(word);
    const [name, value] = long ? [long[1], long[2]] : short ? [short[1], short[2]] : [word, rest[(index += 1)]];
    if (!Object.hasOwn(flags, name) || !flags[name](value)) return false;
  }
  return operands.length <= 1 && GH_OPERAND[key](operands[0]);
}

/** The repository a folder belongs to and its checked-out branch, read from `.git` at call time. */
export function gitHead(cwd) {
  let current = realish(cwd);
  while (current) {
    const dotGit = join(current, '.git');
    const status = lstatSync(dotGit, { throwIfNoEntry: false });
    if (status) {
      let gitDir = dotGit;
      if (status.isFile()) {
        const pointer = /^gitdir:\s*(.+)\s*$/mu.exec(readFileSync(dotGit, 'utf8'));
        if (!pointer) return null;
        gitDir = resolve(current, pointer[1]);
      }
      try {
        const head = /^ref: refs\/heads\/(.+)\s*$/u.exec(readFileSync(join(gitDir, 'HEAD'), 'utf8'));
        return { repo: current, branch: head ? head[1] : null, gitDir };
      } catch {
        return null;
      }
    }
    const parent = dirname(current);
    if (parent === current) return null;
    current = parent;
  }
  return null;
}

/** Whether a run charter grants commits in this repository on its checked-out branch. */
function chartersHead(head, ctx) {
  return Boolean(head?.branch && ctx.charter?.some((grant) => fold(grant.repo) === fold(head.repo) && grant.branch === head.branch));
}

/**
 * Whether the run charter, as approved, grants commits in the repository `cwd` belongs to, on its checked-out branch or
 * on `branch`, the one the same call switched to first.
 */
export function charterCovers(cwd, ctx, branch = null) {
  const head = gitHead(cwd);
  return Boolean(ctx.charter) && ctx.consentCurrent === true && chartersHead(head && branch !== null ? { ...head, branch } : head, ctx);
}

// What the OS reaches for `word` from `cwd`: chdir and open follow a link before `..`, where resolve() drops
// `link/..` first. Null when the path does not exist.
function physical(cwd, word) {
  try {
    return realpathSync.native(isAbsolute(word) ? word : `${cwd}${sep}${word}`);
  } catch {
    return null;
  }
}

const COMMIT_FLAGS = new Set(['-a', '-q', '--quiet', '--all']);

function commitSegment(args, cwd, ctx) {
  if (!ctx.charter) return { kind: 'x', reason: 'no run charter grants commits' };
  const messageFiles = [];
  for (let index = 0; index < args.length; index += 1) {
    const word = args[index];
    if (word === '-m' || word === '-F') {
      index += 1;
      if (args[index] === undefined) return { kind: 'x', reason: 'git commit names no message' };
      if (word === '-F') {
        if (args[index] === '-') return { kind: 'x', reason: 'git commit -F - reads the message from standard input' };
        const abs = pathCheck(args[index], cwd, ctx);
        const real = physical(cwd, args[index]);
        if (real) {
          pathCheck(real, cwd, ctx);
          if (gitInternals(real, ctx)) throw new RefusedError('it names .git or the run state');
        }
        messageFiles.push(real ?? realish(abs) ?? abs);
      }
      continue;
    }
    if (!COMMIT_FLAGS.has(word)) return { kind: 'x', reason: `git commit ${word} is not granted by the charter` };
  }
  if (!args.includes('-m') && !args.includes('-F')) return { kind: 'x', reason: 'git commit names no message' };
  const head = gitHead(cwd);
  if (!chartersHead(head, ctx)) {
    return { kind: 'x', reason: `the charter does not cover ${head?.branch ?? 'this branch'} in this repository` };
  }
  // In a repository other than the project's own, `-a` would commit tracked changes nobody named.
  if (args.some((word) => word === '-a' || word === '--all') && fold(head.repo) !== fold(gitHead(ctx.projectReal)?.repo ?? '')) {
    return { kind: 'x', reason: 'git commit -a in a repository outside the project commits files nobody named' };
  }
  // The message file becomes commit text: it may come from the repository itself or the temp folder, never from the
  // project (when the repository is another one) or anywhere else. The path goes last so a clipped reason keeps it.
  const stray = messageFiles.find((file) => !inside(file, head.repo)
    && !((ctx.tempRoots ?? []).some((root) => inside(file, root)) && !inside(file, ctx.projectReal)));
  if (stray) return { kind: 'x', reason: `the commit message file is outside the repository and the temp folder: ${stray}` };
  return { kind: 'commit' };
}

// Verbs that print a line and touch no file, each in the forms that keep it so: `date` that sets or reads a file's
// time, `ps e`, `hostname <name>`, `printf -v` and the docker verbs that print a container's environment or logs stay
// out. `test` and `[` read the paths they name. Null for any other verb.
// docker ps / docker images listing flags: -a/-q bundles, --all/--quiet/--no-trunc/--digests, --format <tmpl>,
// --filter/-f <k=v>, --last/-n <N>. Every other docker verb or operand stays refused.
const DOCKER_FILTER_VALUE = /^[\w.-]+=[\w.:/@-]*$/u;
function dockerListingFlags(args) {
  for (let index = 0; index < args.length; index += 1) {
    const word = args[index];
    if (/^--(?:all|quiet|no-trunc|digests)$/u.test(word)) continue;
    if (/^-[aq]+$/u.test(word)) continue;
    if (word === '--format') { index += 1; if (index >= args.length || isFlag(args[index])) return false; continue; }
    if (word === '--filter' || word === '-f') { index += 1; if (index >= args.length || !DOCKER_FILTER_VALUE.test(args[index])) return false; continue; }
    if (word === '--last' || word === '-n') { index += 1; if (index >= args.length || !/^\d+$/u.test(args[index])) return false; continue; }
    return false;
  }
  return true;
}
function quietVerb(verb, args, cwd, ctx) {
  const read = { kind: 'read' };
  const no = { kind: 'x', reason: `${verb} is used in a form that is not a plain read` };
  // `-u` (UTC), `-R` (RFC 2822) and a `+format` only change how the time prints; `-r` reads a file and `-s` sets the clock.
  if (verb === 'date') return args.every((word) => /^(?:-[uR]+|--utc|--universal|--rfc-email|\+.*)$/u.test(word)) ? read : no;
  if (verb === 'sleep') return args.length === 1 && /^\d+(?:\.\d+)?[smhd]?$/u.test(args[0]) ? read : no;
  if (verb === 'whoami' || verb === 'false' || verb === 'hostname') return args.length === 0 ? read : no;
  if (verb === 'uname' || verb === 'id') return args.every((word) => /^-[a-zA-Z]+$/u.test(word)) ? read : no;
  if (verb === 'basename' || verb === 'dirname' || verb === 'which') return read;
  // `pmset -g` prints the power settings; `caffeinate -t N` only keeps the machine awake for N seconds.
  if (verb === 'pmset') return args.length >= 1 && args[0] === '-g' && args.slice(1).every((word) => /^[a-z]+$/u.test(word)) ? read : no;
  if (verb === 'caffeinate') return args.length === 2 && args[0] === '-t' && /^\d+$/u.test(args[1]) ? read : no;
  if (verb === 'printf') return args.length > 0 && !isFlag(args[0]) ? read : no;
  if (verb === 'docker') {
    if (args.length === 0) return no;
    if (['version', 'info', 'stats'].includes(args[0]) && args.length === 1) return read;
    if (args.length === 2 && args[0] === 'system' && args[1] === 'df') return read;
    if ((args[0] === 'ps' || args[0] === 'images') && dockerListingFlags(args.slice(1))) return read;
    return no;
  }
  if (verb === 'test' || verb === '[') {
    if (verb === '[' && args.at(-1) !== ']') return no;
    const operands = args.filter((word) => !isFlag(word) && !['!', '=', '!=', ']'].includes(word));
    return operands.every((word) => !(word.includes('/') || exists(resolve(cwd, word))) || readable(word, cwd, ctx)) ? read : { kind: 'x', reason: 'test reads outside the project' };
  }
  return null;
}

// Local git steps a run takes without asking: a new branch or a switch to one, and `git mv` onto a new path inside
// the project. A switch back or a move back undoes each. Only a repository inside the project, or one the run charter
// names, is covered.
const BRANCH = /^[A-Za-z0-9][\w./-]*$/u;
function localGitStep(sub, rest, cwd, ctx) {
  const head = gitHead(cwd);
  if (!head || !(inside(head.repo, ctx.projectReal) || ctx.charter?.some((grant) => fold(grant.repo) === fold(head.repo)))) return false;
  const branch = (name) => BRANCH.test(name ?? '') && !name.includes('..') && !name.endsWith('/') && !name.endsWith('.lock');
  if (sub === 'switch') return (rest.length === 2 && rest[0] === '-c' && branch(rest[1])) || (rest.length === 1 && branch(rest[0]));
  if (sub === 'checkout') return rest.length === 2 && rest[0] === '-b' && branch(rest[1]);
  return sub === 'mv' && tierBSegment('mv', rest, cwd, ctx).kind === 'b';
}

function segmentKind(list, cwd, ctx) {
  const [verb, ...args] = list;
  if (verb === undefined) throw new Unreadable('it has an empty step');
  if (/^[A-Za-z_][A-Za-z0-9_]*=/u.test(verb)) throw new Unreadable('an assignment comes before the verb');
  if (PREFIXES.has(verb)) throw new Unreadable(`\`${verb}\` runs or moves something the guard cannot follow`);
  if (NESTED_SHELLS.has(verb) && args.length === 0) throw new Unreadable('it pipes into a nested shell');
  if (NESTED_SHELLS.has(verb) && args.some((word) => /^-\w*c/u.test(word))) throw new Unreadable('it runs a nested shell');
  for (const [name, flag] of DECODERS) if (verb === name && args.some((word) => flag.test(word))) throw new Unreadable('it decodes bytes');
  if (list.globs && (!GLOB_OPTIONS[verb] || list.globs.some((index) => !GLOB_OPTIONS[verb].test(list[index])))) throw new Unreadable('it uses a glob');
  if (verb === 'cd') {
    if (args.length === 0) throw new RefusedError('a bare cd moves to the home folder');
    if (args[0] === '-') throw new Unreadable('cd - goes to a folder the guard cannot see');
    if (args.length > 1) return { kind: 'x', reason: 'cd takes one folder', cwd };
    const target = pathCheck(args[0], cwd, ctx);
    const status = lstatSync(target, { throwIfNoEntry: false });
    const next = realish(target);
    if (!status || next === null) return { kind: 'x', reason: 'cd names a missing folder', cwd: target };
    if (ctx.homes.some((home) => inside(home, next))) return { kind: 'x', reason: 'cd moves into a home folder', cwd: next };
    // A cd into a chartered repository outside the project is `leaves`: classifyCommand lets it through only
    // in front of chartered add and commit steps.
    const chartered = !inside(next, ctx.projectReal) && ctx.charter?.some((grant) => inside(next, grant.repo));
    if (!inside(next, ctx.projectReal) && !chartered) return { kind: 'x', reason: 'cd leaves the project', cwd: next };
    if (gitInternals(next, ctx)) throw new RefusedError('cd moves into .git');
    return chartered ? { kind: 'cd', cwd: next, leaves: true } : { kind: 'cd', cwd: next };
  }
  const mutates = MUTATORS.has(verb) || (verb === 'git' && GIT_MUTATORS.has(args[0])) || (verb === 'find' && args.some((word) => word !== '-files0-from' && READER_WRITE_FLAGS.find.test(word)));
  const helperAt = verb === 'node' ? scriptIndex(args) : -1;
  for (const [at, word] of args.entries()) {
    if (at === helperAt && ownHelper(word, cwd, ctx)) continue;
    // The value after `=` in `name=value` or `--flag=value` is checked as a path too (C-3), and so is the path in
    // git's `rev:path`; naming `.git` or the run state in any verb is refused, never parked (C-4).
    const value = /^[^=/]+=(.+)$/u.exec(word)?.[1];
    const revPath = verb === 'git' ? /^[^:/\s]*:(?!\/\/)(.+)$/u.exec(word)?.[1] : undefined;
    for (const candidate of [isFlag(word) ? null : word, value, revPath].filter(Boolean)) {
      const abs = pathCheck(candidate, cwd, ctx);
      if (gitInternals(abs, ctx)) throw new RefusedError('it names .git or the run state');
      // Moving, removing or rewriting a folder that holds the run state would take the guard with it.
      if (mutates && ctx.stateDir && inside(ctx.stateDir, realish(abs) ?? abs)) throw new RefusedError('it would move or remove the run state');
    }
  }
  if (verb === 'git') {
    // `-C <dir>` and `-c k=v` come before the subcommand; the clean and stash refusals below look past them.
    // Each `-C` moves on from the folder the one before it named, as git's chdir finds it (a link before `..`
    // first); null once a hop does not resolve.
    let at = 0;
    let dir = cwd;
    let config = false;
    while (args[at] === '-C' || args[at] === '-c') {
      if (args[at] === '-c') config = true;
      else if (args[at + 1] !== undefined && dir !== null) dir = physical(dir, args[at + 1]);
      at += 2;
    }
    const [sub, ...rest] = args.slice(at);
    if (sub === undefined || isFlag(sub)) return { kind: 'x', reason: 'git runs with a global flag' };
    // These remove untracked or ignored files, and the run state is one of them, so approving one would end the guard.
    const dryRun = rest.some((word) => /^-[a-zA-Z]*n[a-zA-Z]*$/u.test(word) || longPrefix(word, 'dry-run'));
    if (sub === 'clean' && !dryRun) throw new RefusedError('git clean would remove the run state');
    const untracked = rest.some((word) => /^-[a-zA-Z]*[ua]/u.test(word) || longPrefix(word, 'all') || longPrefix(word, 'include-untracked', 2));
    if (sub === 'stash' && untracked) throw new RefusedError('a stash of untracked files would remove the run state');
    const reads = (sub === 'remote' && remoteRead(rest)) || (GIT_READS.has(sub) && !rest.some((word) => writingFlag('git', word))
      // git grep: a closed flag list, and no pathspec magic (`:/` reaches the top of the repository).
      && (sub !== 'grep' || rest.every((word) => (isFlag(word) ? GIT_GREP_FLAG.test(word) : !word.startsWith(':')))));
    // One named remote's refs: parks as [B] beside plain reads, and the park reply says to go on.
    if (sub === 'ls-remote' && at === 0 && lsRemoteRead(rest)) return { kind: 'remote', reason: 'git ls-remote reaches the remote' };
    // `git -C <dir> add|commit` takes the charter path in that folder: one plain `-C` and no other global flag.
    // The folder is found the way git's chdir finds it, so `link/..` cannot point the check at another repository.
    if (at > 0 && (sub === 'add' || sub === 'commit')) {
      if (config || at !== 2 || !args[1]) return { kind: 'x', reason: 'git add and commit take one -C folder and no other global flag' };
      const folder = physical(cwd, args[1]);
      if (folder === null || !lstatSync(folder).isDirectory()) return { kind: 'x', reason: 'git -C names no existing folder' };
      pathCheck(folder, cwd, ctx);
      if (gitInternals(folder, ctx)) throw new RefusedError('it names .git or the run state');
      return sub === 'add' ? gitAddSegment(rest, folder, ctx) : commitSegment(rest, folder, ctx);
    }
    // `-c k=v` can name a program (a pager, a diff tool, fsmonitor), so only `-C` in front of a read runs now.
    if (at > 0 && (config || !reads)) return { kind: 'x', reason: 'git runs with a global flag' };
    if (at > 0) {
      if (dir === null) return { kind: 'x', reason: 'git -C names no existing folder' };
      const target = pathCheck(dir, cwd, ctx);
      if (gitInternals(target, ctx)) throw new RefusedError('it names .git or the run state');
      const real = realish(target);
      if (real === null || !readerAllowed(real, ctx)) throw new RefusedError('it reads outside the granted folders (git -C)');
      // A repository outside the project may carry config that runs a program, so a granted folder there still parks.
      if (!inside(real, ctx.projectReal)) return { kind: 'x', reason: 'git -C reads a repository outside the project' };
      dir = real;
    }
    if (reads) {
      return readerSegment('git', rest, dir, ctx).kind === 'read' ? { kind: 'read' } : { kind: 'x', reason: 'git reads outside the project' };
    }
    if (at === 0 && localGitStep(sub, rest, cwd, ctx)) return { kind: 'step' };
    if (sub === 'add') return gitAddSegment(rest, cwd, ctx);
    if (sub === 'commit') return commitSegment(rest, cwd, ctx);
    return { kind: 'x', reason: `git ${sub} is not local and undoable` };
  }
  if (READERS.has(verb)) {
    const kind = readerSegment(verb, args, cwd, ctx);
    // A glob the shell would expand is never stored: only a read that runs now may carry one.
    if (list.globs && kind.kind !== 'read') throw new Unreadable('it uses a glob');
    return kind;
  }
  if (verb === 'ps') {
    let psOk = true;
    for (let psIdx = 0; psIdx < args.length; psIdx += 1) {
      const psWord = args[psIdx];
      if (PS_ARGS.test(psWord)) continue;
      if (psWord === '-p') { psIdx += 1; if (psIdx >= args.length || !/^\d+(?:,\d+)*$/u.test(args[psIdx])) { psOk = false; break; } continue; }
      if (psWord === '-o') { psIdx += 1; if (psIdx >= args.length || !/^[a-z%]+(?:,[a-z%]+)*$/u.test(args[psIdx])) { psOk = false; break; } continue; }
      psOk = false; break;
    }
    return psOk ? { kind: 'read' } : { kind: 'x', reason: 'ps uses a flag outside the read list' };
  }
  const quiet = quietVerb(verb, args, cwd, ctx);
  if (quiet !== null) return quiet;
  if (verb === 'gh') {
    return ghRead(args) && readerAllowed(cwd, ctx) ? { kind: 'read' } : { kind: 'x', reason: 'gh is not a plain GitHub read (GET only, no web, write or log flag)' };
  }
  if (verb === 'node') return nodeSegment(args, cwd, ctx);
  if (verb === 'python3' || verb === 'python') return pythonSegment(args, cwd, ctx);
  if (verb === 'pytest') return pytestSegment(args, cwd, ctx);
  if (SCRIPT_SHELLS.has(verb)) return shellScriptSegment(verb, args, cwd, ctx);
  if (verb === 'npm' && (args[0] === '--prefix' || args[0]?.startsWith('--prefix='))) return prefixedPackage(args, cwd, ctx);
  const script = verb === 'npm' ? npmScriptSegment(args, cwd, ctx) : null;
  if (script) return script;
  if (PACKAGE_MANAGERS.has(verb) && PACKAGE_CHECK.test(args.join(' '))) {
    const here = realish(cwd);
    return here && inside(here, ctx.projectReal) && exists(join(here, 'package.json'))
      ? { kind: 'node' }
      : { kind: 'x', reason: `${verb} runs outside the project or with no package.json` };
  }
  if (['touch', 'mkdir', 'cp', 'mv'].includes(verb)) {
    // A step that only makes new paths runs unasked: inside the project, or in a charter repository on its branch,
    // where the charter's approval has to hold as it does for a commit.
    const head = gitHead(cwd);
    const repo = chartersHead(head, ctx) && !inside(head.repo, ctx.projectReal) ? head.repo : null;
    const step = tierBSegment(verb, args, cwd, ctx, repo);
    if (step.kind !== 'b' || !step.fresh) return step.kind === 'b' && repo ? { kind: 'x', reason: 'it would change an existing path in a charter repository' } : step;
    return repo ? { kind: 'step', file: true, chartered: true } : { kind: 'step', file: true };
  }
  return { kind: 'x', reason: `\`${verb}\` is not on the local allowlist` };
}

// `2>/dev/null` and `2>&1` only throw away or merge a read's error output, so they are read as part of a plain read
// and never as a redirect to a file. The text without them, or null when the step has none outside quotes.
function withoutDiscards(part) {
  let out = '';
  let quote = null;
  let found = false;
  for (let index = 0; index < part.length; index += 1) {
    const char = part[index];
    if (quote) {
      out += char;
      if (char === quote) quote = null;
      continue;
    }
    if (char === "'" || char === '"') {
      quote = char;
      out += char;
      continue;
    }
    const before = part[index - 1];
    if (char === '2' && (before === undefined || before === ' ' || before === '\t')) {
      const token = ['2>/dev/null', '2>&1'].find((candidate) => part.startsWith(candidate, index));
      const after = token ? part[index + token.length] : null;
      if (token && (after === undefined || after === ' ' || after === '\t')) {
        found = true;
        index += token.length - 1;
        out += ' ';
        continue;
      }
    }
    out += char;
  }
  return found ? out : null;
}

// Joined with these, a call still runs now when every step is a plain read.
const READ_JOINS = new Set(['&&', '||', ';', '|']);

// ---- reading a line by what it does -----------------------------------------------------------------
// The word reader above holds globs, `$` and loops. A line it holds or parks is read once more here: unquoted globs
// are expanded against the file system, a flat `for NAME in …; do …; done` is unrolled with NAME bound to each item,
// a flat `while|until …; do …; done` wait loop is read command by command, a `cd` chained by `&&` moves the folder the
// later commands run and expand in, and every resulting command is judged by segmentKind on its concrete words. The
// line runs now only when every command is a plain read (`sleep`, `test` and `date` included) or a
// `node --check`/`--test`; anything else keeps the verdict the word reader gave. A `cd` after `;`, `||` or `|`,
// background `&`, nested loops, `!`, `$(…)`, `${…}`, backticks, escapes, braces, `~`, other redirects and any
// unbound variable are not read here.

const MAX_EXPANDED = 64;
const MAX_GLOB_HITS = 256;

// One step's words: { text, glob, globbed }. A variable is kept as \0NAME\0 until a loop binds it. Null for a form
// not read here.
function shellWords(part) {
  const out = [];
  let word = null;
  let quote = null;
  const begin = () => (word ??= { text: '', glob: '', globbed: false });
  const variable = (index) => {
    const name = /^\$([A-Za-z_][A-Za-z0-9_]*)/u.exec(part.slice(index));
    if (!name) return 0;
    begin();
    word.text += `\u0000${name[1]}\u0000`;
    word.glob += `\u0000${name[1]}\u0000`;
    return name[0].length;
  };
  for (let index = 0; index < part.length; index += 1) {
    const char = part[index];
    if (/[\u0000-\u0008\u000a-\u001f\u007f]/u.test(char)) return null;
    if (quote !== null) {
      if (char === quote) quote = null;
      else if (quote === '"' && char === '$') {
        const used = variable(index);
        if (!used) return null;
        index += used - 1;
      } else if (quote === '"' && (char === '`' || char === '\\')) return null;
      else {
        word.text += char;
        word.glob += /[*?[\]\\]/u.test(char) ? `\\${char}` : char;
      }
      continue;
    }
    if (char === ' ' || char === '\t') {
      if (word) out.push(word);
      word = null;
      continue;
    }
    if (char === "'" || char === '"') {
      begin();
      quote = char;
      continue;
    }
    if (char === '$') {
      const used = variable(index);
      if (!used) return null;
      index += used - 1;
      continue;
    }
    // zsh reads `=cmd` at a word's start as a program path, `^` as a negated glob and `!` as history.
    if ('`\\{}()<>~#!^&;|'.includes(char) || (char === '=' && word === null)) return null;
    begin();
    word.text += char;
    word.glob += char;
    if ('*?['.includes(char)) word.globbed = true;
  }
  if (quote !== null) return null;
  if (word) out.push(word);
  // A lone `[` or `]` (the test command and its end) is a plain word in every shell.
  return out.map((item) => (item.text === '[' || item.text === ']' ? { ...item, globbed: false } : item));
}

const globPart = (part) => new RegExp(`^${part.replace(/\\(.)|([*?])|(\[!?)|([.+^${}()|\]/])/gu, (_, escaped, wild, open, special) => {
  if (escaped !== undefined) return escaped.replace(/[.*+?^${}()|[\]\\/]/gu, '\\$&');
  if (wild !== undefined) return wild === '*' ? '[^/]*' : '[^/]';
  if (open !== undefined) return open === '[!' ? '[^' : '[';
  return special === ']' ? ']' : `\\${special}`;
})}$`, 'u');

// The paths a glob matches from `cwd`, sorted as the shell sorts them; a dot entry only for a part that starts with a dot.
function globMatches(pattern, cwd) {
  let paths = [pattern.startsWith('/') ? '/' : ''];
  for (const part of pattern.split('/')) {
    if (part === '') continue;
    const next = [];
    for (const path of paths) {
      const joined = (name) => (path === '' ? name : path.endsWith('/') ? `${path}${name}` : `${path}/${name}`);
      if (!/(?<!\\)[*?[]/u.test(part)) {
        next.push(joined(part.replace(/\\(.)/gu, '$1')));
        continue;
      }
      let names = [];
      try {
        names = readdirSync(resolve(cwd, path || '.')).sort();
      } catch {
        names = [];
      }
      const test = globPart(part);
      for (const name of names) if ((!name.startsWith('.') || part.startsWith('.')) && test.test(name)) next.push(joined(name));
    }
    paths = next;
    if (paths.length > MAX_GLOB_HITS) return null;
  }
  return paths.filter((path) => exists(resolve(cwd, path)));
}

// A word's values once `bound` is applied and an unquoted glob expanded. A glob with no match stays the literal word,
// as bash leaves it. Null for an unbound variable, a match that would read as a flag, or too many matches.
function expandWord(word, bound, cwd) {
  let unbound = false;
  const apply = (text, escape) => text.replace(/\u0000(\w+)\u0000/gu, (_, name) => {
    if (!bound || !Object.hasOwn(bound, name)) {
      unbound = true;
      return '';
    }
    return escape ? bound[name].replace(/[*?[\]\\]/gu, '\\$&') : bound[name];
  });
  const text = apply(word.text, false);
  if (unbound) return null;
  if (!word.globbed) return [text];
  let hits;
  try {
    hits = globMatches(apply(word.glob, true), cwd);
  } catch {
    return null;
  }
  if (hits === null || hits.some((hit) => hit.startsWith('-'))) return null;
  return hits.length > 0 ? hits : [text];
}

// The commands of a line, loops unrolled, as word lists with the folder each runs in; null for any form not read here.
// A `cd` is followed only through `&&` (only `;` or `&&` before it, only `&&` after it), and the globs after it expand
// from the folder it names. A flat `while|until COND; do BODY; done` keeps its commands as they are: none may be a
// keyword, a loop or a cd, and no variable is bound, so the guard judges each one as written. Throws RefusedError for
// a cd onto a refused path.
function expandedCommands(command, start, ctx) {
  let split;
  try {
    split = splitOperators(command);
  } catch {
    return null;
  }
  const { parts, operators } = split;
  if (operators.some((operator) => !READ_JOINS.has(operator))) return null;
  const tokens = [];
  for (const part of parts) {
    const words = shellWords(withoutDiscards(part) ?? part);
    if (words === null) return null;
    tokens.push(words);
  }
  const out = [];
  let cwd = start;
  const add = (words, bound) => {
    const list = [];
    for (const word of words) {
      const values = expandWord(word, bound, cwd);
      if (values === null) return false;
      list.push(...values);
    }
    if (list.length > 0) out.push({ list, cwd });
    return out.length <= MAX_EXPANDED;
  };
  const KEYWORDS = new Set(['do', 'done', 'if', 'then', 'else', 'elif', 'fi', 'while', 'until', 'case', 'esac', 'select', 'function', 'in']);
  for (let index = 0; index < tokens.length; index += 1) {
    const [head, name, keyword, ...items] = tokens[index];
    if (head?.text === 'cd') {
      if (operators.slice(0, index).some((operator) => operator !== ';' && operator !== '&&') || operators.slice(index).some((operator) => operator !== '&&')) return null;
      if (tokens[index].length !== 2 || name.globbed || name.text.includes('\u0000')) return null;
      const moved = segmentKind(['cd', name.text], cwd, ctx);
      if (moved.kind !== 'cd' || moved.leaves) return null;
      cwd = moved.cwd;
      continue;
    }
    if (head?.text === 'while' || head?.text === 'until') {
      const open = tokens.findIndex((words, at) => at > index && words[0]?.text === 'do');
      const end = tokens.findIndex((words, at) => at > open && words.length === 1 && words[0].text === 'done');
      if (open === -1 || end === -1 || operators[open - 1] !== ';' || operators[end - 1] !== ';') return null;
      const condition = [tokens[index].slice(1), ...tokens.slice(index + 1, open)].filter((words) => words.length > 0);
      const body = [tokens[open].slice(1), ...tokens.slice(open + 1, end)].filter((words) => words.length > 0);
      if (condition.length === 0 || body.length === 0) return null;
      if ([...condition, ...body].some((words) => KEYWORDS.has(words[0].text) || words[0].text === 'for' || words[0].text === 'cd')) return null;
      for (const words of [...condition, ...body]) if (!add(words, null)) return null;
      index = end;
      continue;
    }
    if (head?.text !== 'for') {
      if (head && KEYWORDS.has(head.text)) return null;
      if (!add(tokens[index], null)) return null;
      continue;
    }
    // for NAME in ITEMS ; do BODY ; done — the items take no variable, and each is one plain word.
    if (!/^[A-Za-z_]\w*$/u.test(name?.text ?? '') || keyword?.text !== 'in' || operators[index] !== ';') return null;
    const values = [];
    for (const item of items) {
      if (item.text.includes('\u0000')) return null;
      const expanded = expandWord(item, null, cwd);
      if (expanded === null) return null;
      values.push(...expanded);
    }
    if (values.length === 0 || values.some((value) => /[\s*?[\]]/u.test(value))) return null;
    const open = tokens[index + 1];
    if (open?.[0]?.text !== 'do') return null;
    const end = tokens.findIndex((words, at) => at > index + 1 && words.length === 1 && words[0].text === 'done');
    if (end === -1 || operators[end - 1] !== ';') return null;
    const body = [open.slice(1), ...tokens.slice(index + 2, end)];
    if (body.some((words) => words[0]?.text === 'for' || (words[0] && KEYWORDS.has(words[0].text)))) return null;
    for (const value of values) {
      for (const words of body) if (!add(words, { [name.text]: value })) return null;
    }
    index = end;
  }
  return out;
}

/** A line every command of which only reads, once globs and flat loops are expanded: allow; a refused path: refuse. */
function readByMeaning(command, ctx) {
  const cwd = realish(ctx.cwd) ?? ctx.cwd;
  try {
    const commands = expandedCommands(command, cwd, ctx);
    if (!commands || commands.length === 0) return null;
    for (const { list, cwd: at } of commands) {
      // A cd left in the list came from a for-loop body, where the guard does not follow it.
      if (list[0] === 'cd') return null;
      const kind = segmentKind(list, at, ctx).kind;
      const checks = list[0] === 'node' && (list[1] === '--check' || list[1] === '--test');
      if (kind !== 'read' && !(kind === 'node' && checks)) return null;
    }
  } catch (error) {
    return error instanceof RefusedError ? { decision: 'refuse', reason: error.message } : null;
  }
  return { decision: 'allow' };
}

/**
 * Decides one shell call: { decision: 'allow' } | { decision: 'park', tier: 'B'|'X', reason }
 * | { decision: 'hold', reason } | { decision: 'refuse', reason } | { decision: 'split', parts }.
 * input: { cwd, projectRoot, homes, extraRoots, readRoots, tempRoots, stateDir, check, charter, consentCurrent, denied }.
 */
export function classifyCommand(command, input) {
  const projectReal = realish(input.projectRoot) ?? resolve(input.projectRoot);
  const ctx = {
    ...input,
    projectReal,
    homes: input.homes ?? protectedHomes(),
    readRoots: [projectReal, ...(input.readRoots ?? []).map((root) => realish(root) ?? root)],
    tempRoots: (input.tempRoots ?? []).map((root) => realish(root) ?? root),
  };
  if (typeof command !== 'string' || command.trim() === '') return { decision: 'hold', reason: 'cannot check this command: it is empty' };
  if (ctx.denied?.has(command)) return { decision: 'refuse', reason: 'the user denied this exact command for this run' };
  if (ctx.check && command.trim() === ctx.check) return { decision: 'allow' };
  const redirected = redirectRefusal(command, ctx) ?? tildeRefusal(command, ctx);
  if (redirected) return { decision: 'refuse', reason: redirected };
  let split;
  try {
    split = splitOperators(command);
  } catch (error) {
    return error instanceof Unreadable ? { decision: 'hold', reason: `cannot check this command: ${error.message}` } : { decision: 'refuse', reason: error.message };
  }
  const { parts, operators } = split;
  const kinds = [];
  // Operators that only lead into an exit-code label after a read: they join no step, so they do not shape the call.
  const neutral = new Set();
  let cwd = realish(ctx.cwd) ?? ctx.cwd;
  let switched = false;
  let held = null;
  for (const [index, part] of parts.entries()) {
    try {
      let kind = null;
      // `echo "<label>:$?"` after `;` only prints a word and a number. It is read after a part that is not itself a label.
      // A `cd` before it makes it a plain `;`: a failing cd skips only up to the `;`, and the rest would run in the old folder.
      if (index > 0 && operators[index - 1] === ';' && !/[\r\n]/u.test(command) && statusLabel(part) !== null && !kinds[index - 1]?.label && !kinds.some(({ kind }) => kind === 'cd')) {
        if (['read', 'remote'].includes(kinds[index - 1]?.kind)) neutral.add(index - 1);
        kinds.push({ kind: 'read', label: true, text: part.trim() });
        continue;
      }
      const discarded = withoutDiscards(part);
      if (discarded !== null) {
        try {
          const plain = words(discarded);
          if (plain.length > 0) {
            const attempt = segmentKind(plain, cwd, ctx);
            if (attempt.kind === 'read') kind = attempt;
          }
        } catch (error) {
          if (error instanceof RefusedError) throw error;
        }
      }
      if (kind === null) {
        const list = words(part);
        if (list.length === 0) throw new Unreadable('it has an empty step');
        kind = segmentKind(list, cwd, ctx);
      }
      if (kind.cwd) cwd = kind.cwd;
      // The charter was read against the branch checked out now, so a commit after a switch in the same call is not covered.
      if (kind.kind === 'commit' && switched) kind = { kind: 'x', reason: 'the commit follows a branch switch in the same call; run them as two calls' };
      if (kind.kind === 'step' && /^git\s+(?:switch|checkout)\b/u.test(part.trim())) switched = true;
      kinds.push({ ...kind, text: part.trim() });
    } catch (error) {
      if (error instanceof RefusedError) return { decision: 'refuse', reason: error.message };
      // Any other failure (a path the file system rejects, say) holds the step: the guard fails closed.
      const reason = error instanceof Unreadable ? error.message : `a path could not be checked (${error?.code ?? 'error'})`;
      held ??= `cannot check this command: ${reason}`;
      kinds.push({ kind: 'held', text: part.trim(), reason });
    }
  }
  const shaped = operators.some((operator, index) => operator !== '&&' && !neutral.has(index));
  if (shaped && !held && operators.every((operator) => READ_JOINS.has(operator)) && kinds.every(({ kind }) => kind === 'read')) return { decision: 'allow' };
  if (held || kinds.some(({ kind }) => kind !== 'read' && kind !== 'node' && kind !== 'step')) {
    const meaning = readByMeaning(command, ctx);
    if (meaning) return meaning;
  }
  if (shaped) {
    const hint = splitHint(parts, kinds, ctx);
    if (hint) return { decision: 'split', parts: hint };
  }
  if (held) return { decision: 'hold', reason: held };
  if (shaped) return { decision: 'park', tier: 'X', reason: 'it chains with ;, ||, | or &' };
  const direct = new Set(['read', 'node', 'commit', 'cd']);
  const commits = kinds.some(({ kind, chartered }) => kind === 'commit' || chartered);
  // Once a cd leaves for a chartered repository, every step must be a chartered add or commit (or another cd).
  if (kinds.some(({ leaves }) => leaves) && !(commits && kinds.every(({ kind, chartered }) => kind === 'commit' || kind === 'cd' || chartered))) {
    return { decision: 'park', tier: 'X', reason: kinds.find(({ kind }) => kind === 'x')?.reason ?? 'cd leaves the project for a step the charter does not cover' };
  }
  if (kinds.every(({ kind, chartered }) => direct.has(kind) || kind === 'step' || chartered)) {
    if (commits && !ctx.consentCurrent) return { decision: 'park', tier: 'X', reason: 'the plan changed after the approval, so the charter grants no commits' };
    // A branch step, a git mv or a new-path file step runs without asking, and the run ledger keeps it.
    return kinds.some(({ kind }) => kind === 'step') ? { decision: 'allow', unasked: true } : { decision: 'allow' };
  }
  // Plain reads and ls-remote of a named remote only: nothing is written, so the call waits as [B] and the model goes on.
  if (kinds.some(({ kind }) => kind === 'remote') && kinds.every(({ kind }) => kind === 'remote' || kind === 'read')) {
    return { decision: 'park', tier: 'B', remote: true, reason: 'it reads the refs of a named remote and waits for `lit approve`; go on with the next step (for example the push)' };
  }
  if (kinds.every(({ kind, file }) => kind === 'b' || kind === 'read' || kind === 'cd' || file)) return { decision: 'park', tier: 'B', reason: 'a local step that waits for `lit approve`' };
  return { decision: 'park', tier: 'X', reason: kinds.find(({ kind }) => kind === 'x' || kind === 'remote')?.reason ?? 'it is not on the local allowlist' };
}

// A redirect is never run (the word reader holds it), but one aimed at the run state, `.git` or a protected
// home is refused outright and not stored (C-4). Quotes are read loosely here, which only widens the net.
function redirectRefusal(command, ctx) {
  const cwd = realish(ctx.cwd) ?? ctx.cwd;
  for (const match of command.matchAll(/[0-9&]?>{1,2}\|?[ \t]*(["']?)([^\s;&|<>"'()]+)\1/gu)) {
    const target = match[2];
    if (target.startsWith('&')) continue;
    const home = ctx.homes[0];
    const abs = target.startsWith('~') && home ? join(home, target.replace(/^~[/]?/u, '')) : resolve(cwd, target);
    const reason = protectedReason(abs, ctx);
    if (reason) return `it redirects into ${reason}`;
    if (gitInternals(abs, ctx)) return 'it redirects into .git or the run state';
  }
  return null;
}

// The word reader holds `~`, but a `~/…` path into a protected home folder is refused outright, in every home.
function tildeRefusal(command, ctx) {
  for (const match of command.matchAll(/(?:^|[\s=;&|(:])["']?~(\/[^\s;&|<>"'()]*)?(?=$|[\s;&|<>"'()])/gu)) {
    const rest = (match[1] ?? '').replace(/^\/+/u, '');
    // The words of the step this `~` sits in, read loosely, to see whether it walks folders (R5-4).
    const before = command.slice(0, match.index + match[0].indexOf('~'));
    const step = `${before.slice(Math.max(...[';', '&', '|', '\n'].map((mark) => before.lastIndexOf(mark))) + 1)}${command.slice(before.length).split(/[;&|\n]/u)[0]}`;
    const [verb, ...args] = step.trim().split(/\s+/u);
    for (const home of ctx.homes) {
      const reason = protectedReason(join(home, rest), ctx);
      if (reason) return `it names ${reason}`;
      if (recursiveRead(verb, args) && holdsProtected(join(home, rest), ctx)) return 'it reads a folder that holds a protected home folder';
    }
  }
  return null;
}

/** Why an edit tool may not write `path` during a run (a protected path, `.git` or the run state), or null. */
export function editRefusal(path, input) {
  const projectReal = realish(input.projectRoot) ?? resolve(input.projectRoot);
  const ctx = { ...input, projectReal, homes: input.homes ?? protectedHomes(), readRoots: [projectReal, ...(input.readRoots ?? [])] };
  const abs = resolve(projectReal, path);
  const reason = protectedReason(abs, ctx);
  if (reason) return `it names ${reason}`;
  if (gitInternals(abs, ctx)) return 'it writes inside .git or the run state';
  return null;
}

// A self-check refused only for its shape: every part is a reader, `true`, an `echo` of the exit status,
// or the Done-when check. The hint names each part to run as its own call instead of parking anything.
function splitHint(parts, kinds, ctx) {
  const useful = [];
  for (const [index, part] of parts.entries()) {
    const text = part.trim();
    const bare = text.replace(/\s*2>&1\s*$/u, '').trim();
    if (bare === 'true' || /^echo\s+["']?[\w =:.-]*\$\?["']?$/u.test(bare)) continue;
    if (ctx.check && bare === ctx.check) {
      useful.push(bare);
      continue;
    }
    let kind = kinds[index]?.kind;
    if (bare !== text) {
      try {
        kind = segmentKind(words(bare), realish(ctx.cwd) ?? ctx.cwd, ctx).kind;
      } catch {
        return null;
      }
    }
    if (kind !== 'read' && kind !== 'node') return null;
    useful.push(bare);
  }
  return useful.length > 0 ? useful : null;
}

/** Whether a parked step may reach outside the machine or the project, or cannot be undone. */
export function isOutward(command, { cwd, projectRoot }) {
  const projectReal = realish(projectRoot) ?? resolve(projectRoot);
  // Discarding output reaches nothing.
  const text = command.replace(/\d?>&?[ \t]*\/dev\/null(?=$|[\s;&|])/gu, ' ');
  let parts;
  try {
    parts = splitOperators(text).parts;
  } catch {
    parts = text.split(/&&|\|\||[;|&\n]/u);
  }
  for (const part of parts) {
    const list = part.trim().replace(/["']/gu, '').split(/\s+/u).filter(Boolean);
    const verb = list[0]?.replace(/^.*\//u, '');
    if (!verb) continue;
    // A plain GitHub read is sorted with the local reads; every other gh verb stays outward.
    if (verb === 'gh' && ghRead(list.slice(1))) continue;
    if (OUTWARD_VERBS.has(verb)) return true;
    // A bare `git remote`, `-v` or `get-url` only reads the config; `show`, `update`, `prune` and the rest may reach the remote.
    if (verb === 'git' && list[1] === 'remote' && (list.length === 2 || ['-v', '--verbose', 'get-url'].includes(list[2]))) continue;
    // One named remote's refs are read and sorted [B], never outward; every other ls-remote form stays outward.
    if (verb === 'git' && list[1] === 'ls-remote' && lsRemoteRead(list.slice(2))) continue;
    if (verb === 'git' && !GIT_LOCAL.has(list[1] ?? '')) return true;
    if (verb === 'find' && list.some((word) => /^-(?:delete|exec|execdir|ok)$/u.test(word))) return true;
    if (!LOCAL_VERBS.has(verb) && !/^\.\/[\w./-]+$/u.test(list[0]) && !/^[A-Za-z_]\w*=/u.test(verb)) return true;
    for (const word of list.slice(1)) {
      if (word.startsWith('~')) return true;
      if (word.startsWith('/') || word.startsWith('..')) {
        const real = realish(resolve(cwd, word));
        if (real === null || !inside(real, projectReal)) return true;
      }
    }
  }
  return false;
}

/** Extra roots a run never touches: an explicit `GROK_HOME`, besides `~/.grok` in every protected home. */
export function hostRoots(env = process.env) {
  return [env.GROK_HOME].filter((value) => typeof value === 'string' && isAbsolute(value)).map((value) => realish(value) ?? value);
}

/** Folders the session may read without parking: its transcript folder, plugin data and the system temp root. */
export function sessionReadRoots(event, env = process.env) {
  const roots = [tmpdir()];
  if (typeof event?.transcriptPath === 'string' && isAbsolute(event.transcriptPath)) roots.push(dirname(event.transcriptPath));
  if (typeof env.GROK_PLUGIN_DATA === 'string' && isAbsolute(env.GROK_PLUGIN_DATA)) roots.push(env.GROK_PLUGIN_DATA);
  return roots;
}
