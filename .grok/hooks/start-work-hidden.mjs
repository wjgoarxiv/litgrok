// The second reading of a start-work shell call: what the call really runs once its quotes, escapes, wrappers, shell
// bodies and run-written files are looked through (the first reading is the text rules of start-work-zero-touch.mjs
// and the word reader of start-work-shell.mjs). `hiddenFindings` reads the call with start-work-lex.mjs and judges every
// command it finds, the ones inside `bash -c`, `eval`, `env -S`, here-docs, `$(..)`, `find -exec`, `xargs`, a trap or an
// alias included. It returns two things: `secret`, a rule about credentials, secret files, the environment or a secret
// sent out (refused in both run modes, never parked), and `action`, any other shape the run does not run on its own
// (zero-touch refuses it and lists it; an ask run parks it as [X]). A shape this reading cannot settle (a variable in a
// program, verb or script position, a flag it does not know, a file that is not a plain file, a text that nests too deep)
// is an `action`: unknown fails closed, never open. Reading is bounded: 1 MB per file, eight levels of nesting.
//
// A script counts as "this run wrote it" when its change time is no older than the run start (two seconds of slack) or
// the same call wrote it earlier, unless its bytes equal the start snapshot or a git object stored before the run.
// A script that existed unchanged at the start runs freely. Limits that stay: a
// run-written script that reads a secret in its own text still runs, nested script and import chains beyond the first
// file are not followed, programs the run compiled and workspace packages' scripts are not read, and zero-touch is not a
// sandbox against hostile code.

import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { closeSync, lstatSync, openSync, readdirSync, readFileSync, readSync, realpathSync, statSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, posix, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateSync } from 'node:zlib';

import { lex, newScope } from './start-work-lex.mjs';
import { protectedReason, realish } from './start-work-shell.mjs';
import { RULE, codeRule, historyVerb, releaseVerb, walkFolders } from './start-work-zero-touch.mjs';
import { driveWords, inMadeFolder } from './start-work-plain-forms.mjs';
import { startedCommands } from './start-work-started-commands.mjs';

const PRODUCT_SKILLS = resolve(dirname(fileURLToPath(import.meta.url)), '..', 'skills');

// The snapshot a zero-touch run takes at its start (start-work-snapshot.mjs keeps the same store path).
const SNAPSHOT_STORE = join('.grok', 'litgrok', 'start-work', 'snapshots.git');
const MAX_FILE = 1024 * 1024;
const MAX_DEPTH = 6;
const SLACK_MS = 2000;

export const HIDDEN_RULE = Object.freeze({
  inline: 'a: inline code that starts programs',
  script: 'a: a script this run wrote starts programs',
  preload: 'a: a preload hook or a program setting on the command line',
  send: 'a: an outward send or upload',
  unreadable: 'a: a shape the guard cannot read',
  delete: 'c: a recursive delete outside the project',
  publish: 'a: forbidden action',
});

// ---- vocabulary ----------------------------------------------------------------------------------------

const KEYWORDS = new Set(['!', '{', '}', 'if', 'then', 'else', 'elif', 'fi', 'do', 'done', 'while', 'until', 'coproc']);
const LOOP_HEADS = new Set(['for', 'case', 'select', 'in', 'esac', 'function']);
const ASSIGN = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=/u;
const ENV_ASSIGN = /^([^=\s-][^=\s]*?)(\+?)=/u;
const SHELLS = /^(?:ba|z|da|k|fi|c|tc)?sh$/u;
const SECRET_NAME = /TOKEN|SECRET|KEY|PASSWORD|PASS|AUTH|CREDENTIAL/iu;
const SECRET_FILE = /(?:^|\/)(?:\.env(?:\.[\w.-]*)?|id_[a-z0-9]+(?:\.pub)?|[^/]*\.(?:pem|key|p12|pfx|keystore|jks)|\.netrc|\.npmrc|\.pypirc|\.git-credentials|\.?credentials(?:\.json)?)$|(?:^|\/)\.(?:ssh|aws|gnupg|kube|docker)\/|(?:^|\/)\.config\/gh\/|(?:^|\/)Library\/Keychains\//iu;
const SAFE_EXAMPLE = /\.(?:example|sample|template)$/iu;
const SECRET_SAMPLES = ['.env', '.env.local', '.envrc', 'id_rsa', 'id_ed25519', 'server.pem', 'private.key', '.netrc', '.npmrc', '.pypirc', '.git-credentials', 'credentials.json'];

const SECRET_READERS = /^(?:cat|head|tail|less|more|bat|nl|tac|base64|xxd|od|hexdump|strings|grep|egrep|fgrep|rg|sed|awk|cut|sort|uniq|jq|yq|diff|cmp|open|ln|cp|mv|install|rsync|ditto|link|tar|zip|scp|sftp|curl|wget|nc|ncat|netcat|socat|ssh|source|\.)$/u;
const SECRET_PRINTERS = /^(?:echo|printf|print|cat|tee|logger|curl|wget|https?|xh|xhs|nc|ncat|netcat|socat|telnet)$/u;

// Programs that run code or a whole command taken from their arguments, besides the ones start-work-zero-touch.mjs lists.
const ARGUMENT_CODE = /^(?:[gmn]?awk|busybox|g?sed|perl|php|lua\w*|R|Rscript|dc|vim?|nvim|ex|view|emacs|watch|tmux|screen|script|parallel|ssh|at|batch|crontab|tclsh|expect|caffeinate|osascript|lldb|gdb)$/u;

const STARTS_PROGRAMS = /\b(?:system|popen|exec\w*|spawn\w*|fork\w*|subprocess|child_process|Popen|__import__|importlib|getattr|eval|IO\.popen|Open3|Deno\.(?:run|Command)|Bun\.spawn|shell_exec|passthru|proc_open|pcntl_\w+|do\s+shell\s+script)\b|\b(?:Function|vars|globals)\s*\(|%x\s*[({[<|!]|\brequire\s*\(\s*(?!["'][^"'`+]*["']\s*\))|\b(?:globalThis|global|process)\s*\[/u;
// Backticks run a command in these languages only.
const BACKTICK_LANGS = /^(?:perl|ruby|php|lua\w*|osascript|awk|sh|R|Rscript)$/u;
const OTHER_SPAWNERS = /\bProcess\s*\(|\b(?:NSTask|ProcessBuilder|getRuntime|system2|do\s+script)\b/u;
const AWK_PIPES = /\|\s*"|"\s*\|\s*getline|\|&/u;
const ENV_DUMP = /\bos\.environ\b(?!\s*(?:\.(?:get|setdefault|pop|copy)\s*\(|\[))|(?<!\.\.\.)\bprocess\.env\b(?!\s*(?:\??\.[A-Za-z_$]|\[))|%ENV\b|\bENV\.(?:to_h|to_a|each\w*|inspect|keys|values)\b|\bDeno\.env\.toObject\b|\bgetenv\(\s*\)/u;
const ENV_MENTION = /environ|process\.env|process\s*\[|require\(\s*["'](?:node:)?process["']\s*\)|from\s+["'](?:node:)?process["']|=\s*process\b(?!\s*\.)|\bgetenv\b|%ENV\b|\$ENV\b|\bENVIRON\b|\bENV\s*(?:\[|\.)|Deno\.env/u;
const SAFE_KEY = '(?:HOME|PATH|PWD|USER|SHELL|TMPDIR|LANG|TERM|NODE_ENV|CI)';
const SAFE_READ = new RegExp([
  String.raw`os\.environ\.get\(\s*["']${SAFE_KEY}["']`, String.raw`os\.environ\[\s*["']${SAFE_KEY}["']\s*\]`, String.raw`os\.getenv\(\s*["']${SAFE_KEY}["']`,
  String.raw`process\.env\.${SAFE_KEY}\b`, String.raw`process\.env\[\s*["']${SAFE_KEY}["']\s*\]`,
  String.raw`\$ENV\{\s*["']?${SAFE_KEY}["']?\s*\}`, String.raw`ENV\[\s*["']${SAFE_KEY}["']\s*\]`, String.raw`ENVIRON\[\s*["']${SAFE_KEY}["']\s*\]`,
].join('|'), 'u');
const CREDENTIAL_IN_CODE = /\bprintenv\b|\bgh\s+auth\s+(?:token\b|status\b[^"'\n]{0,300}?(?:\s-t\b|--show-token))|\bgit\b[^"'\n|;]{0,300}?\s(?:credential\b|var\s+-l\b|config\s+(?:-l|--list)\b)|\bsecurity\s+(?:find-\w+-password|dump-keychain)/u;
const SECRET_LITERAL = /(?:^|[\s"'`(/\\=,])(?:\.env(?:\.(?!example\b|sample\b|template\b)[\w.-]*)?|id_(?:rsa|dsa|ecdsa|ed25519)|\.netrc|\.npmrc|\.pypirc|\.git-credentials|[\w.-]+\.(?:pem|p12|pfx))(?=$|[\s"'`)\\,])|(?:^|[\s"'`/])\.(?:ssh|aws|gnupg)\/|\.config\/gh\/|Library\/Keychains|\.claude\/\.credentials/u;
const CODE_TREE_DELETE = /\b(?:rmtree|rmSync|rmdirSync|removedirs|remove_dir_all|rm_rf|rm_r|rimraf)\b|\bfs(?:\.promises)?\.rm\b|\bfsp?\.rm\s*\(/u;
const CODE_WRITES = /\bopen\s*\([^)]*,\s*["'][wa]|\bwrite_?(?:text|bytes|file)|\bwriteFile\w*|\bfs\.(?:write|append|copy|rename|symlink)\w*|\bcreateWriteStream\b|\bFile\.(?:write|open)|\bfile_put_contents\b|\bshutil\.(?:copy|move)/u;

const PRELOAD_NAMES = new Set(['NODE_OPTIONS', 'PYTHONSTARTUP', 'LD_PRELOAD', 'DYLD_INSERT_LIBRARIES', 'DYLD_LIBRARY_PATH', 'DYLD_FALLBACK_LIBRARY_PATH', 'RUBYOPT', 'PERL5OPT', 'BASH_ENV', 'ENV', 'ZDOTDIR', 'PYTHONINSPECT', 'PYTHONHOME', 'LD_LIBRARY_PATH', 'NODE_PATH', 'PERL5LIB', 'PERLLIB', 'RUBYLIB', 'PROMPT_COMMAND']);
const PROGRAM_VARS = /^(?:GIT_SSH|GIT_SSH_COMMAND|GIT_EXTERNAL_DIFF|GIT_ASKPASS|SSH_ASKPASS|GIT_PROXY_COMMAND|GIT_EXEC_PATH|GIT_CONFIG_PARAMETERS|GIT_CONFIG_COUNT|GIT_CONFIG_KEY_\d+|GIT_CONFIG_VALUE_\d+|GIT_CONFIG|GIT_CONFIG_GLOBAL|GIT_CONFIG_SYSTEM|GIT_TEMPLATE_DIR|GIT_DIR|GIT_COMMON_DIR|GIT_WORK_TREE|GIT_INDEX_FILE|LESSOPEN|LESSCLOSE|MAKEFLAGS_PROGRAM)$|^npm_config_(?:script[-_]shell|shell|editor|git|node[-_]options|userconfig|globalconfig|browser|viewer|call|onload[-_]script|init[-_]module)$/iu;
const VIEWER_VARS = /^(?:PAGER|GIT_PAGER|MANPAGER|GIT_EDITOR|GIT_SEQUENCE_EDITOR|EDITOR|VISUAL)$/u;
const PLAIN_VIEWER = /^(?:(?:cat|less|more|true|:)(?:\s+-[\w-]+)*)?$/u;
// For the started-commands reader (start-work-started-commands.mjs): an environment assignment that makes a program
// load or run something else.
const loadsCode = (name, value) => name === 'PATH'
  || (!/^env$/iu.test(name) && (PRELOAD_NAMES.has(name) || PROGRAM_VARS.test(name)
    || (VIEWER_VARS.test(name) && !PLAIN_VIEWER.test(String(value ?? '').trim()))));
const secretName = (value) => SECRET_FILE.test(String(value).replace(/^~(?=\/)/u, '/HOME'));
const NODE_LOADERS = /^(?:-r|--require|--import|--loader|--experimental-loader|--preload)(?:=|$)|^-r./u;
const NPM_PROGRAM_FLAG = /^--(?:script-shell|shell|editor|git|node-options|userconfig|globalconfig|browser|viewer|onload-script|init-module)(?:=|$)/u;
const GIT_PROGRAM_SETTING = /^(?:alias\.[^=]+=|core\.(?:sshCommand|pager|editor|fsmonitor|hooksPath|askPass)=|credential\.helper=|(?:diff|merge)\.[^=]+\.(?:command|textconv|driver)=|sequence\.editor=|gpg\.program=|uploadpack\.packObjectsHook=|http\.proxy=|url\..*=|protocol\.(?:\w+\.)?allow=)/iu;
const GIT_HELPER_TRANSPORT = /^[a-z][a-z0-9+.-]*::/iu;

const PUBLISHERS = new Set(['docker push', 'podman push', 'helm push', 'deno publish', 'jsr publish', 'uv publish', 'poetry publish', 'hatch publish', 'flit publish',
  'gem push', 'vsce publish', 'ovsx publish', 'lerna publish', 'lerna version', 'cargo publish', 'twine upload', 'terraform apply', 'vercel deploy']);
const ONE_WORD_PUBLISHERS = new Set(['semantic-release', 'release-it']);
const MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const MANAGER_RELEASE = new Set(['publish', 'unpublish', 'version', 'dist-tag', 'deprecate', 'owner', 'access', 'token', 'adduser', 'login', 'logout', 'team', 'org', 'star', 'unstar', 'hook']);
const MANAGER_BUILTINS = new Set(['install', 'i', 'ci', 'add', 'remove', 'rm', 'uninstall', 'update', 'up', 'outdated', 'ls', 'list', 'why', 'audit', 'init', 'pack',
  'link', 'unlink', 'prune', 'dedupe', 'doctor', 'view', 'info', 'search', 'cache', 'config', 'help', 'bin', 'root', 'prefix', 'fund', 'ping', 'whoami', 'rebuild', 'exec', 'dlx', 'x',
  'create', 'upgrade', 'import', 'patch', 'store', 'env', 'set', 'get', 'self-update', 'explore', 'edit', 'repo', 'docs', 'bugs', 'diff', 'sbom', 'query', 'pkg', 'workspaces', 'run', 'run-script', 'test', 't', 'tst', 'start', 'stop', 'restart', 'node', 'completion', 'licenses', 'plugin', 'workspace', 'constraints', 'dedup', 'rum', 'urn']);
const MANAGER_CONFIGS = ['.npmrc', '.yarnrc', '.yarnrc.yml', '.pnpmfile.cjs', 'bunfig.toml'];
const MANAGER_VALUE_FLAGS = new Set(['--prefix', '-C', '--cwd', '--dir', '-w', '--workspace', '--filter', '-F', '--registry', '--tag', '--otp', '--loglevel', '--cache', '--scope', '--userconfig']);
const GH_MUTATING = [
  /^gist (?:create|edit|delete|clone)/u, /^release (?:create|upload|edit|delete|delete-asset)/u, /^pr (?:create|merge|close|edit|comment|review|ready|reopen)/u,
  /^issue (?:create|close|edit|comment|delete|reopen|transfer|pin|unpin|lock|unlock)/u, /^repo (?:create|delete|fork|sync|rename|edit|archive|unarchive|deploy-key)/u,
  /^workflow (?:run|enable|disable)/u, /^run (?:rerun|cancel|delete)/u, /^(?:secret|variable) (?:set|delete)/u, /^(?:ssh-key|gpg-key) (?:add|delete)/u,
  /^label (?:create|edit|delete|clone)/u, /^codespace (?:create|delete|edit|stop|rebuild)/u, /^extension (?:install|upgrade|remove)/u, /^auth (?:login|refresh|logout|setup-git|token)/u,
  /^cache delete/u, /^project (?:create|edit|delete|copy|close|item-\w+|field-\w+|link|unlink)/u, /^ruleset/u, /^attestation/u, /^alias (?:set|delete|import)/u, /^config set/u,
];
const GH_WRITE_FLAGS = /^(?:-f|-F|--field|--raw-field|--input|-f\S+|--field=.*|--raw-field=.*|--input=.*)$/u;

const RUNNERS = [
  { name: /^(?:python[\d.]*)$/u, kind: 'code', inline: /^-[A-Za-z]*c$/u, value: new Set(['-W', '-X', '-Q', '--check-hash-based-pycs']), module: /^-[A-Za-z]*m$/u },
  { name: /^(?:node|nodejs)$/u, kind: 'code', inline: /^(?:-e|-p|-pe|--eval|--print)$/u, value: new Set(), preload: true, check: /^(?:--check|-c)$/u },
  { name: /^bun$/u, kind: 'code', inline: /^(?:-e|-p|--eval|--print)$/u, value: new Set(), preload: true, config: /^(?:-c|--config)(?:=|$)/u },
  { name: /^(?:tsx|ts-node)$/u, kind: 'code', inline: /^(?:-e|-p|--eval|--print)$/u, value: new Set(), preload: true },
  { name: /^deno$/u, kind: 'code', inline: null, value: new Set(), evalWord: 'eval' },
  { name: /^perl$/u, kind: 'code', inline: /^-[A-Za-z]*[eE]$/u, value: new Set(['-I', '-M', '-m']) },
  { name: /^ruby$/u, kind: 'code', inline: /^-[A-Za-z]*e$/u, value: new Set(['-I']), ruby: true },
  { name: /^php$/u, kind: 'code', inline: /^-r$/u, value: new Set(['-d', '-c', '-f']), php: true },
  { name: /^lua\w*$/u, kind: 'code', inline: /^-e$/u, value: new Set() },
  { name: /^osascript$/u, kind: 'code', inline: /^-e$/u, value: new Set() },
  { name: /^(?:awk|gawk|mawk|nawk)$/u, kind: 'awk', inline: null, value: new Set(['-f', '-F', '-v']), fileFlag: /^-f$/u },
  { name: /^Rscript$/u, kind: 'code', inline: /^-e$/u, value: new Set() },
  { name: /^(?:go|swift|java|swiftc|javac|cargo|rustc)$/u, kind: 'code', inline: null, value: new Set() },
];

// ---- state ---------------------------------------------------------------------------------------------

function newState(ctx, depth = 0) {
  const home = ctx.home ?? '/home/x';
  return {
    ctx,
    home,
    cwd: ctx.cwd ?? null,
    prevCwd: null,
    written: ctx.writtenFiles instanceof Map ? new Map(ctx.writtenFiles) : new Map(ctx.writtenFiles ?? []),
    // New paths this call gives to files that are there (`ln`, a folder copied or moved), each with the old path.
    renamed: ctx.renamedFiles ?? [],
    mutated: false,
    // An earlier step of this call may have changed which files are there.
    changed: false,
    dots: false,
    dirtyAll: false,
    depth,
    found: { secret: null, action: null, starts: [], startsBad: false },
    steps: 0,
  };
}
const flagSecret = (st, rule = RULE.secret) => {
  st.found.secret ??= rule;
};
const flagAction = (st, rule) => {
  st.found.action ??= rule;
};
const abs = (st, typed) => {
  if (typeof typed !== 'string' || typed === '') return null;
  const text = driveWords(typed);
  if (text === '~' || text.startsWith('~/')) return resolve(st.home, text.slice(2));
  // Git Bash has these two on Windows as well, and the rules know them by these names.
  if (process.platform === 'win32' && /^\/(?:proc|dev)\//u.test(text)) return posix.normalize(text);
  if (isAbsolute(text)) return resolve(text);
  return st.cwd === null ? null : resolve(st.cwd, text);
};
// 0 (every file counts as changed during the run) when the start is not known or the clock was set back since.
const startedMs = (st) => (Number.isFinite(st.ctx.startedMs) && !st.ctx.clockBack ? st.ctx.startedMs : 0);

// "diskWritten": the file changed during this run. A path the same call wrote earlier is in `st.written`. `stored`
// (scripts, package and manager files; not repository configs) also lets a file whose bytes git stored before the run
// count as old.
function fileState(path, st, { stored = true } = {}) {
  if (st.written.has(path)) return { how: 'call', ...st.written.get(path) };
  let link;
  try {
    link = lstatSync(path, { throwIfNoEntry: false });
  } catch {
    return { how: 'bad' };
  }
  if (!link) return { how: 'missing' };
  let status;
  try {
    status = statSync(path);
  } catch {
    return { how: 'bad' };
  }
  if (!status.isFile()) return { how: 'special' };
  const touched = Math.max(link.mtimeMs, link.ctimeMs, status.mtimeMs, status.ctimeMs) >= startedMs(st) - SLACK_MS;
  // A touched file whose bytes equal the start snapshot (a checkout re-touched it) is still the file the run began with.
  const written = touched && !sameAsSnapshot(path, status.size, st) && !(stored && storedBeforeRun(path, st));
  return { how: written ? 'run' : 'old', size: status.size };
}

// A fresh checkout, such as a worktree the run made, gives tracked files a new time and is not in the start snapshot
// (an ask run has none). A file whose exact bytes were already a git object before the run started is the project's
// own text. This reads the object store directly and runs no git, so no config, filter, pathspec, index flag or
// committer date the run could shape takes part. Only a loose object or a pack index whose change time is older than
// the run counts (a process cannot set a change time back on the project's own disk), a loose object must hash to its
// own name, and an object on another disk (a volume the run mounted) never counts. Any doubt: not stored.
const GIT_POINTER_BYTES = 4096;
const MAX_LOOSE_OBJECT = 8 * 1024 * 1024;
function objectStore(file) {
  for (let at = dirname(file); ; at = dirname(at)) {
    const dotGit = join(at, '.git');
    const link = lstatSync(dotGit, { throwIfNoEntry: false });
    if (link) {
      let gitDir = dotGit;
      try {
        if (link.isFile() && link.size <= GIT_POINTER_BYTES) {
          const pointer = /^gitdir:[ \t]*(.+?)[ \t]*$/mu.exec(readFileSync(dotGit, 'utf8'))?.[1];
          if (!pointer) return null;
          gitDir = resolve(at, pointer);
        } else if (!link.isDirectory()) return null;
      } catch {
        return null;
      }
      let common = gitDir;
      try {
        common = resolve(gitDir, readFileSync(join(gitDir, 'commondir'), 'utf8').trim());
      } catch {
        // A main checkout has no commondir.
      }
      let format = 'sha1';
      try {
        if (/^[ \t]*objectformat[ \t]*=[ \t]*sha256[ \t]*$/imu.test(readFileSync(join(common, 'config'), 'utf8'))) format = 'sha256';
      } catch {
        // sha1 unless the repository says otherwise.
      }
      return { objects: join(common, 'objects'), format };
    }
    if (dirname(at) === at) return null;
  }
}
function looseObjectBefore({ objects, format }, id, since, device) {
  const path = join(objects, id.slice(0, 2), id.slice(2));
  const link = lstatSync(path, { throwIfNoEntry: false });
  if (!link?.isFile() || link.dev !== device || link.ctimeMs >= since || link.size > MAX_LOOSE_OBJECT) return false;
  try {
    return createHash(format).update(inflateSync(readFileSync(path))).digest('hex') === id;
  } catch {
    return false;
  }
}
// A version-2 pack index: magic, version, a 256-entry fan-out table, then the sorted object names.
function indexLists(path, want) {
  let fd;
  try {
    fd = openSync(path, 'r');
    const head = Buffer.alloc(8 + 1024);
    if (readSync(fd, head, 0, head.length, 0) !== head.length || head.readUInt32BE(0) !== 0xff744f63 || head.readUInt32BE(4) !== 2) return false;
    let low = want[0] ? head.readUInt32BE(8 + (want[0] - 1) * 4) : 0;
    let high = head.readUInt32BE(8 + want[0] * 4);
    const name = Buffer.alloc(want.length);
    while (low < high) {
      const middle = (low + high) >>> 1;
      if (readSync(fd, name, 0, name.length, head.length + middle * name.length) !== name.length) return false;
      const order = Buffer.compare(name, want);
      if (order === 0) return true;
      if (order < 0) low = middle + 1;
      else high = middle;
    }
    return false;
  } catch {
    return false;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
}
function packedBefore({ objects }, id, since, device) {
  let names;
  try {
    names = readdirSync(join(objects, 'pack'));
  } catch {
    return false;
  }
  const want = Buffer.from(id, 'hex');
  return names.some((name) => {
    if (!name.endsWith('.idx')) return false;
    const path = join(objects, 'pack', name);
    const link = lstatSync(path, { throwIfNoEntry: false });
    return link?.isFile() === true && link.dev === device && link.ctimeMs < since && indexLists(path, want);
  });
}
function storedBeforeRun(path, st) {
  const { projectReal } = st.ctx;
  // After the clock was set back, an object the run stored can look older than the start.
  if (!projectReal || !Number.isFinite(st.ctx.startedMs) || st.ctx.clockBack) return false;
  let device;
  let bytes;
  let real;
  try {
    device = statSync(projectReal).dev;
    real = realpathSync(path);
    if (statSync(real).size > MAX_FILE) return false;
    bytes = readFileSync(real);
  } catch {
    return false;
  }
  const store = objectStore(real);
  if (!store) return false;
  const id = createHash(store.format).update(`blob ${bytes.length}\0`).update(bytes).digest('hex');
  return looseObjectBefore(store, id, st.ctx.startedMs, device) || packedBefore(store, id, st.ctx.startedMs, device);
}
function sameAsSnapshot(path, size, st) {
  const { snapshot, projectReal } = st.ctx;
  if (!snapshot?.ref || !projectReal || size > MAX_FILE) return false;
  try {
    // The native real path keeps the stored letter case, which a case-insensitive file system hides from the plain one.
    const rel = relative(realpathSync.native(projectReal), realpathSync.native(path)).split('\\').join('/');
    if (rel === '' || rel === '..' || rel.startsWith('../') || isAbsolute(rel)) return false;
    const body = readFileSync(path);
    const blob = createHash('sha1').update(`blob ${body.length}\0`).update(body).digest('hex');
    const found = spawnSync('git', ['--git-dir', join(projectReal, SNAPSHOT_STORE), 'rev-parse', '-q', '--verify', `${snapshot.ref}:${rel}`], { encoding: 'utf8', timeout: 1500, stdio: ['ignore', 'pipe', 'ignore'] });
    return found.status === 0 && found.stdout.trim() === blob;
  } catch {
    return false;
  }
}
function readText(path) {
  try {
    const status = statSync(path);
    if (!status.isFile() || status.size > MAX_FILE) return null;
    return readFileSync(path, 'utf8');
  } catch {
    return null;
  }
}

const secretPath = (path, st) => {
  if (path === null) return false;
  if (/^\/dev\//u.test(path)) return false;
  if (SAFE_EXAMPLE.test(path)) return false;
  if (/^\/proc\/(?:self|thread-self|\d+)\/(?:environ|cmdline|task\/\d+\/environ)$/u.test(path)) return true;
  if (SECRET_FILE.test(path) && !SAFE_EXAMPLE.test(path)) return true;
  const ctx = st.ctx;
  return Boolean(protectedReason(path, { homes: ctx.homes ?? [], extraRoots: ctx.extraRoots ?? [], projectReal: ctx.projectReal ?? null, readRoots: ctx.readRoots ?? [] }));
};
const globRegexp = (glob) => new RegExp(`^${glob.replace(/[.+^${}()|\\]/gu, '\\$&').replace(/\*/gu, '.*').replace(/\?/gu, '.').replace(/\[(\^?)/gu, '[$1')}$`, 'u');
function globMayHitSecret(text, st) {
  const tail = text.split('/').at(-1);
  if (!/[*?[]/u.test(tail) && !/[*?[]/u.test(text)) return false;
  let pattern;
  try {
    pattern = globRegexp(tail);
  } catch {
    return true;
  }
  // A pattern that can only meet dot files (it starts with one, or the command turns dot globs on, or its `(D)`
  // qualifier does) matches the secret samples it can name, whatever stands there now.
  const dots = st.dots || tail.startsWith('.') || tail.includes('(.D)') || tail.includes('(D)');
  let samplePattern = pattern;
  try {
    samplePattern = globRegexp(tail.replace(/\([^()]*\)$/u, ''));
  } catch { /* the pattern as it stands */ }
  if (dots && SECRET_SAMPLES.some((name) => samplePattern.test(name))) return true;
  // A glob in the last part is judged by the files that are there now (`*` does not match a dot file), unless an
  // earlier step of the same command already wrote something: then what stands there may not be what the glob meets.
  const segments = text.split('/');
  const globAt = segments.findIndex((part) => /[*?[]/u.test(part));
  if (globAt === segments.length - 1 && !st.mutated && !st.changed && /^[\w.*?@%+,-]+$/u.test(tail)) {
    const dir = abs(st, segments.slice(0, globAt).join('/') || '.');
    if (dir !== null) {
      try {
        return readdirSync(dir).filter((name) => pattern.test(name) && (segments[globAt].startsWith('.') || !name.startsWith('.'))).some((name) => secretPath(join(dir, name), st));
      } catch {
        return true;
      }
    }
  }
  if (SECRET_SAMPLES.some((name) => pattern.test(name))) return true;
  // A glob in a hidden home folder (`~/.ssh/*`) or one that reaches a secret folder.
  const full = abs(st, text.replace(/[*?[].*$/u, ''));
  return full !== null && secretPath(`${full}/x`, st) && /\/\.(?:ssh|aws|gnupg|kube|docker|config)\b/u.test(text);
}

// ---- code ----------------------------------------------------------------------------------------------

/** The findings for a piece of code a program reads from its arguments, stdin or a file. */
function judgeCode(text, st, { inline, awk = false, lang = '', file = null, readStarts = false }) {
  if (st.ctx.writesOnly) {
    st.dirtyAll ||= CODE_WRITES.test(text);
    return null;
  }
  if (text.length > MAX_FILE) return flagAction(st, HIDDEN_RULE.unreadable);
  if (ENV_DUMP.test(text) || CREDENTIAL_IN_CODE.test(text)) flagSecret(st);
  // One safe single-name read is no secret read; any other mention of the environment is.
  for (const match of text.matchAll(new RegExp(ENV_MENTION.source, 'gu'))) {
    const around = text.slice(Math.max(0, match.index - 12), match.index + 80);
    const here = around.slice(match.index - Math.max(0, match.index - 12));
    if (!SAFE_READ.test(here.slice(0, 80)) && !SAFE_READ.test(around)) flagSecret(st);
  }
  if (inline && SECRET_LITERAL.test(text)) flagSecret(st);
  let extracted = false;
  const spawns = STARTS_PROGRAMS.test(text) || OTHER_SPAWNERS.test(text) || (awk && AWK_PIPES.test(text)) || (BACKTICK_LANGS.test(lang) && text.includes('`'));
  if (spawns) {
    // The programs this code starts are read as shell commands for the guard to judge (start-work-started-commands.mjs);
    // a start that cannot be read keeps the refusal below, with the shell text of its strings read as before.
    let found = null;
    if (readStarts) {
      try {
        found = startedCommands(text, lang, { file, cwd: st.cwd, loads: loadsCode, secret: secretName });
      } catch {
        found = null;
      }
    }
    if (found !== null) {
      extracted = true;
      st.found.starts.push(...found.map((command) => ({ command, cwd: st.cwd })));
    } else {
      st.found.startsBad = true;
      flagAction(st, inline ? HIDDEN_RULE.inline : HIDDEN_RULE.script);
      // What the code hands to a shell is read as shell text, so a secret or a forbidden verb in it is still named.
      for (const match of text.matchAll(/(?:"((?:[^"\\]|\\.){3,300})"|'((?:[^'\\]|\\.){3,300})')/gu)) {
        if (st.depth < MAX_DEPTH - 1) judgeBody(match[1] ?? match[2], st);
      }
    }
  }
  // When every start was read, the verbs in its data strings are not runs: `console.log('git push')` beside a clean spawn.
  const forbidden = extracted ? null : codeRule(text);
  if (forbidden) flagAction(st, forbidden);
  // The started-commands reader gives each delete it read as an `rm`.
  if (!extracted && CODE_TREE_DELETE.test(text)) {
    const literals = [...text.matchAll(/["'`]([^"'`\n]{1,200})["'`]/gu)].map((match) => match[1]).filter((value) => /^(?:\/|~|\.\.|\$)/u.test(value) || /\/\.\.\//u.test(value));
    if (literals.some((value) => !insideRoots(abs(st, value.replace(/^\$\{?HOME\}?\//u, '~/')), st))) flagAction(st, HIDDEN_RULE.delete);
  }
  if (CODE_WRITES.test(text)) st.dirtyAll = true;
}

function insideRoots(path, st) {
  if (path === null) return false;
  const real = realish(path) ?? path;
  const roots = [st.ctx.projectReal, ...(st.ctx.charter ?? []).map((grant) => grant.repo), ...(st.ctx.scopeWrite ?? [])].filter(Boolean).map((root) => realish(root) ?? root);
  return roots.some((root) => {
    const rel = relative(root, real);
    return rel === '' || (rel.split(/[\\/]/u)[0] !== '..' && !isAbsolute(rel));
  });
}

// ---- running files -------------------------------------------------------------------------------------

/** Judges a file the call would run (a script, a sourced file, a makefile). `kind` is shell, code, awk or make. */
const isFolder = (path) => Boolean(statSync(path, { throwIfNoEntry: false })?.isDirectory());
/** Where the file at `path` comes from when this call made that path: the newest rename first, each at most once. */
function cameFrom(path, st) {
  let from = path;
  for (const [to, source] of path === null ? [] : [...st.renamed].reverse()) {
    if (from === to || from.startsWith(`${to}${sep}`)) from = join(source, from.slice(to.length));
  }
  return from;
}
function runFile(word, st, kind, { entry = true, lang = '' } = {}) {
  const path = cameFrom(abs(st, word.text), st);
  if (word.exp || word.glob || path === null || /\{\}/u.test(word.text)) return flagAction(st, HIDDEN_RULE.unreadable);
  const state = fileState(path, st);
  if (state.how === 'bad' || state.how === 'special') return flagAction(st, HIDDEN_RULE.unreadable);
  if (state.how === 'missing') {
    if (entry && (st.mutated || st.dirtyAll)) flagAction(st, HIDDEN_RULE.unreadable);
    return null;
  }
  if (st.dirtyAll && state.how !== 'call') return flagAction(st, HIDDEN_RULE.unreadable);
  if (state.how === 'old') return null;
  let text;
  if (state.how === 'call') {
    if (state.text === null) return flagAction(st, HIDDEN_RULE.unreadable);
    text = state.text;
    // `echo` of some shells reads escapes (`\\x20`): the text is judged both as written and as decoded.
    if (state.alt && state.alt !== text) judgeFileText(state.alt, st, kind, lang);
  } else {
    text = readText(path);
    if (text === null) return flagAction(st, HIDDEN_RULE.unreadable);
  }
  if (ownCopy(path, text)) return null;
  return judgeFileText(text, st, kind, lang || langOf(path, text), { file: path, readStarts: Boolean(st.ctx.readsStarts) && state.how === 'run' });
}
// A file under a `.grok/skills/<skill>/` folder whose bytes equal the packaged copy of this install is the product's own.
function ownCopy(path, text) {
  const found = /[\\/]\.grok[\\/]skills[\\/](.+)$/u.exec(path);
  if (!found || found[1].split(/[\\/]/u).includes('..')) return false;
  const packaged = readText(join(PRODUCT_SKILLS, ...found[1].split(/[\\/]/u)));
  return packaged !== null && packaged === text;
}
function langOf(path, text) {
  const shebang = /^#!\s*(\S+)(?:\s+(\S+))?/u.exec(text ?? '');
  const head = shebang ? (basename(shebang[1]) === 'env' ? basename(shebang[2] ?? '') : basename(shebang[1])) : '';
  if (head) return head;
  return { pl: 'perl', rb: 'ruby', php: 'php', lua: 'lua', R: 'R', awk: 'awk', applescript: 'osascript', scpt: 'osascript' }[path.split('.').at(-1)] ?? '';
}
// `readStarts`: a script the run wrote earlier. One written and run in the same call was seen by nobody, so any start in it
// refuses it, like inline code.
function judgeFileText(text, st, kind, lang = '', { file = null, readStarts = false } = {}) {
  if (kind === 'shell') return judgeText(text, st, { body: true });
  if (kind === 'make') return judgeText(text.replace(/^\t+/gmu, ''), st, { body: true });
  return judgeCode(text, st, { inline: false, awk: kind === 'awk', lang, file, readStarts: readStarts && kind === 'code' });
}
const kindOfFile = (path, text) => {
  const shebang = /^#!\s*(\S+)(?:\s+(\S+))?/u.exec(text ?? '');
  const head = shebang ? (basename(shebang[1]) === 'env' ? basename(shebang[2] ?? '') : basename(shebang[1])) : '';
  if (SHELLS.test(head)) return 'shell';
  if (head) return 'code';
  if (/\.(?:py|mjs|cjs|js|ts|rb|pl|php|lua|go|swift|java|R|applescript|scpt)$/u.test(path)) return 'code';
  return 'shell';
};

// What printf, or an echo that reads escapes, prints for a format with no % directive; null when a directive is in it.
function printed(texts) {
  if (/%[A-Za-z0-9]/u.test(texts[0] ?? '')) return null;
  return texts.join(' ').replace(/\\([abefnrtv\\'"])/gu, (_, ch) => ({ a: '\x07', b: '\b', e: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v' })[ch] ?? ch)
    .replace(/\\x([0-9a-fA-F]{1,2})/gu, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\0?([0-7]{1,3})/gu, (_, oct) => String.fromCharCode(parseInt(oct, 8) & 255));
}

// ---- the judge -----------------------------------------------------------------------------------------

/** Judges `text` as shell text: lexes it and judges every command, keeping `cwd` and what earlier commands wrote. */
function judgeText(text, st, { body = false } = {}) {
  if (st.depth >= MAX_DEPTH) return flagAction(st, HIDDEN_RULE.unreadable);
  const scope = newScope({ home: st.home, cwd: st.cwd });
  const read = lex(text, scope);
  if (read.bad) flagAction(st, HIDDEN_RULE.unreadable);
  const inner = body ? { ...st, depth: st.depth + 1, found: st.found } : st;
  const start = { ...st, written: new Map(st.written), renamed: [...st.renamed] };
  if (read.commands.length > 1 && /\b(?:for|while|until)\b/u.test(text)) inner.changed = true;
  for (const command of read.commands) {
    st.steps += 1;
    if (st.steps > 4000) return flagAction(st, HIDDEN_RULE.unreadable);
    judgeCommand(command, body ? inner : st, read);
    if (command.words.length && !PURE.has(command.words[0].text) && command.words[0].text !== 'cd') inner.changed = true;
    if (body) {
      st.changed ||= inner.changed;
      st.mutated ||= inner.mutated;
      st.dirtyAll ||= inner.dirtyAll;
    }
  }
  judgeElsewhere(text, start, st);
  return null;
}
// The commands were judged as if every `cd` lasts. One in a subshell, a pipe or a chain that failed does not
// (`(cd src); own/ship`), so each step is judged again in every other folder it may run in. A step that is also refused
// where the `cd`s lead only lacks what the steps before it set, and those were judged above.
function judgeElsewhere(text, start, st) {
  if (start.cwd === null || !/\b(?:cd|pushd|popd)\b/u.test(text)) return;
  const judged = (step, cwd) => {
    const found = { secret: null, action: null, starts: [], startsBad: false };
    judgeText(step, { ...start, cwd, depth: start.depth + 1, written: new Map(start.written), renamed: [...start.renamed], found });
    return found;
  };
  let taken = start.cwd;
  for (const { text: step, folders, moves } of walkFolders(text, start.cwd, start.home)?.steps ?? []) {
    if (moves) {
      taken = resolve(taken, moves);
      continue;
    }
    // One that only reads runs no file of the folder.
    const program = basename(/^\S+/u.exec(step)?.[0] ?? '');
    if (PURE.has(program) && program !== 'git') continue;
    for (const folder of folders.filter((path) => path !== null && path !== taken)) {
      const found = judged(step, folder);
      if (!found.secret && !found.action && !found.starts.length) continue;
      const lasting = judged(step, taken);
      if (found.secret && !lasting.secret) flagSecret(st, found.secret);
      if (found.action && !lasting.action) flagAction(st, found.action);
      st.found.starts.push(...found.starts);
    }
  }
}
function judgeBody(text, st) {
  const child = { ...st, depth: st.depth + 1, written: st.written, found: st.found };
  judgeText(text, child, {});
  st.mutated ||= child.mutated;
  st.changed ||= child.changed;
  st.dirtyAll ||= child.dirtyAll;
  st.steps = child.steps;
}

const wordTexts = (words) => words.map((word) => word.text);

/** Word `text` of a shell body word, or null when its text is not known (an expansion is still in it). */
function bodyText(word, st) {
  if (word.exp) {
    // A body that only holds plain variables the outer text did not set is read as the body it is: the inner read
    // refuses a variable in a program position. A substitution in the outer word is another shell's output.
    if (word.subst || word.procsub || word.indirect) return null;
    if (word.vars.some((name) => !/^(?:HOME|PWD|OLDPWD|PATH|USER|TMPDIR|SHELL|LANG|TERM|NODE_ENV|CI|\d|[@*#?$!-])$/u.test(name))) return null;
  }
  return word.text;
}

function judgeCommand(command, st) {
  // Redirects first: a redirect from a secret path is refused; the stdin file of an interpreter is read.
  for (const redirect of command.redirs) {
    const target = redirect.target?.text;
    if (target === undefined) continue;
    if (redirect.op === '<' || redirect.op === '<>') {
      const path = abs(st, target);
      if (path !== null && secretPath(path, st)) flagSecret(st);
      if (redirect.target.exp || redirect.target.glob) {
        if (globMayHitSecret(target, st)) flagSecret(st);
        else flagAction(st, HIDDEN_RULE.unreadable);
      } else if (path !== null && fileState(path, st).how === 'special' && !/^\/dev\//u.test(path)) flagAction(st, HIDDEN_RULE.unreadable);
    }
    if ((redirect.op === '>' || redirect.op === '>>' || redirect.op === '>|') && !/^\/dev\//u.test(target)) st.mutated = true;
  }
  const normal = normalize(command.words, st, command);
  if (normal === null) {
    noteWrites(command, null, st);
    return;
  }
  const { prog, args, envs } = normal;
  judgeEnvs(envs, st);
  if (normal.unresolved) return flagAction(st, normal.unresolved);
  if (prog === null) return;
  verb(prog, args, envs, command, st, normal);
  noteWrites(command, normal, st);
}

// ---- peeling -------------------------------------------------------------------------------------------

// `__proto__: null`: a program may be called `constructor` or `toString`, names every ordinary object already has.
const WRAP = {
  __proto__: null,
  nice: { value: ['-n', '--adjustment'], num: true },
  nohup: {},
  time: { bool: ['-p', '-l', '-v', '-h'], value: ['-f', '-o', '--format', '--output'] },
  timeout: { bool: ['-v', '--verbose', '--foreground', '--preserve-status'], value: ['-k', '-s', '--kill-after', '--signal'], pos: 1 },
  command: { bool: ['-p', '-v', '-V'] },
  exec: { bool: ['-c', '-l'], value: ['-a'] },
  setsid: { bool: ['-c', '-f', '-w', '--ctty', '--fork', '--wait'] },
  stdbuf: { attached: ['-i', '-o', '-e'] },
  ionice: { attached: ['-c', '-n', '-p', '-P', '-u', '-t'], bool: ['-t'] },
  caffeinate: { bool: ['-d', '-i', '-m', '-s', '-u'], value: ['-t', '-w'] },
  xcrun: { bool: ['-v', '--verbose', '-l', '--log', '-n', '--no-cache', '-k', '--kill-cache'], value: ['--sdk', '-sdk', '--toolchain', '-toolchain'] },
  arch: { bool: ['-arm64', '-x86_64', '-i386', '-x86_64h', '-arm64e', '-32', '-64'], value: ['-e', '-d'] },
  'sandbox-exec': { value: ['-f', '-n', '-p', '-D'] },
  unbuffer: { bool: ['-p'] },
  builtin: {},
  xargs: {
    bool: ['-0', '-r', '-t', '-p', '-x', '-o', '--null', '--no-run-if-empty', '--verbose', '--interactive', '--open-tty', '--exit', '--show-limits', '--process-slot-var'],
    value: ['-n', '-I', '-L', '-P', '-a', '-d', '-E', '-s', '-R', '-S', '--max-args', '--replace', '--arg-file', '--delimiter', '--max-procs', '--max-lines', '--eof', '--max-chars'],
    attached: ['-n', '-I', '-L', '-P', '-a', '-d', '-E', '-s', '-R', '-S', '-i'], stdin: true,
  },
};

// The index after the flags of a wrapper starting at `at` (its name), or -1 when a flag is not one the table knows.
function wrapperEnd(name, words, at) {
  const spec = WRAP[name];
  let index = at + 1;
  while (index < words.length) {
    const text = words[index].text;
    if (words[index].exp && text.startsWith('-')) return -1;
    if (text === '--') {
      index += 1;
      break;
    }
    if (!text.startsWith('-') || text === '-') break;
    const flag = text.split('=')[0];
    if (spec.bool?.includes(text) || spec.bool?.includes(flag) && text.includes('=')) index += 1;
    else if (spec.value?.includes(text)) index += 2;
    else if (spec.value?.includes(flag) && text.includes('=')) index += 1;
    else if (spec.num && /^-\d+$/u.test(text)) index += 1;
    else if (spec.attached?.some((short) => text === short)) index += 2;
    else if (spec.attached?.some((short) => text.startsWith(short) && text.length > short.length)) index += 1;
    else return -1;
  }
  for (let skip = 0; skip < (spec.pos ?? 0); skip += 1) index += 1;
  return index;
}

const ENV_VALUE_SHORT = new Set(['-u', '-C', '-P']);

/**
 * Takes keywords, assignments and wrappers off the front of a command's words. Returns { prog, args, envs, viaXargs,
 * unresolved } with `prog` the first word of the command that really runs (null when only assignments were there), or
 * null when the command holds no words. Shell bodies a wrapper carries (`env -S`, `flock -c`, `su -c`) are judged here.
 */
function normalize(words, st, command) {
  const envs = [];
  let at = 0;
  let viaXargs = false;
  let guard = 0;
  while (at < words.length && guard < 40) {
    guard += 1;
    const word = words[at];
    if (KEYWORDS.has(word.text) && !word.quoted) {
      at += 1;
      continue;
    }
    if (ASSIGN.test(word.raw)) {
      const found = ASSIGN.exec(word.raw);
      envs.push({ name: found[1], plus: found[2] === '+', value: { ...word, text: word.text.slice(found[0].length) } });
      at += 1;
      continue;
    }
    const base = basename(word.text);
    if (word.exp || word.indirect || (!word.quoted && word.split && word.vars.includes('IFS'))) return { prog: word.text, args: words.slice(at + 1), envs, unresolved: null, expanded: word, viaXargs };
    if (word.qual !== null || /[*?]/u.test(word.text) && word.glob) {
      // A glob or a qualifier in program position.
      return { prog: word.text, args: words.slice(at + 1), envs, unresolved: null, glob: word, viaXargs };
    }
    if (base === 'env') {
      const rest = words.slice(at + 1);
      let index = 0;
      let split = null;
      while (index < rest.length) {
        const flag = rest[index].text;
        if (!flag.startsWith('-') || flag === '-') {
          const assign = ENV_ASSIGN.exec(flag);
          if (assign && !rest[index].exp) {
            envs.push({ name: assign[1], plus: assign[2] === '+', value: { ...rest[index], text: flag.slice(assign[0].length) } });
            index += 1;
            continue;
          }
          break;
        }
        if (flag === '--') {
          index += 1;
          break;
        }
        if (flag === '-i' || flag === '-0' || flag === '--ignore-environment' || flag === '--null' || flag === '-v' || flag === '--debug') index += 1;
        else if (flag === '-S' || flag === '--split-string') {
          split = rest[index + 1]?.text ?? '';
          if (rest[index + 1]?.exp) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
          index += 2;
          break;
        } else if (/^--split-string=/u.test(flag)) {
          split = flag.slice(flag.indexOf('=') + 1);
          index += 1;
          break;
        } else if (/^-S./u.test(flag)) {
          split = flag.slice(2);
          index += 1;
          break;
        } else if (ENV_VALUE_SHORT.has(flag)) index += 2;
        else if (/^-[uCP]./u.test(flag) || /^--(?:unset|chdir|path)=/u.test(flag)) index += 1;
        else if (/^-[iv0]+S/u.test(flag)) {
          const cut = flag.indexOf('S');
          split = flag.length > cut + 1 ? flag.slice(cut + 1) : (rest[index + 1]?.text ?? '');
          index += flag.length > cut + 1 ? 1 : 2;
          break;
        } else return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
      }
      if (split !== null) {
        // env splices the split string in front of the words that follow it; `\_` is a space inside it.
        const tail = rest.slice(index).map((item) => item.text.replace(/'/gu, "'\\''"));
        const spliced = `${split.replace(/\\_/gu, ' ')}${tail.length ? ` ${tail.map((item) => `'${item}'`).join(' ')}` : ''}`;
        judgeBody(spliced, st);
        return null;
      }
      at += 1 + index;
      if (at >= words.length) return { prog: 'env', args: [], envs, unresolved: null };
      continue;
    }
    if (WRAP[base] && base !== 'time') {
      const end = wrapperEnd(base, words, at);
      if (end < 0) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
      if (base === 'command' && words.slice(at + 1, end).some((item) => item.text === '-v' || item.text === '-V')) return null;
      if (WRAP[base].stdin) viaXargs = true;
      at = end;
      if (at >= words.length) return base === 'xargs' ? null : null;
      continue;
    }
    if (base === 'time' || word.text === 'time') {
      const end = wrapperEnd('time', words, at);
      if (end < 0) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
      at = end;
      continue;
    }
    if (base === 'flock') {
      const rest = words.slice(at + 1);
      const cut = rest.findIndex((item) => item.text === '-c' || item.text === '--command' || /^--command=/u.test(item.text));
      if (cut >= 0) {
        const bodyWord = rest[cut].text.includes('=') ? { ...rest[cut], text: rest[cut].text.slice(rest[cut].text.indexOf('=') + 1) } : rest[cut + 1];
        const text = bodyWord ? bodyText(bodyWord, st) : null;
        if (text === null) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
        for (const item of rest.slice(0, cut)) if (item.text.startsWith('-') && !/^(?:-[nsxuo]+|--(?:nonblock|nb|shared|exclusive|unlock|close|no-fork|verbose)|-w|-E|--timeout|--wait|--conflict-exit-code)$/u.test(item.text) && !/^(?:-w.+|-E.+|--timeout=.+|--wait=.+)$/u.test(item.text) && !/^[\d.]+$/u.test(item.text)) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
        judgeBody(text, st);
        return null;
      }
      let index = 0;
      while (index < rest.length && rest[index].text.startsWith('-') && rest[index].text !== '-') {
        const text = rest[index].text;
        if (['-w', '-E', '--timeout', '--wait', '--conflict-exit-code'].includes(text)) index += 2;
        else if (/^(?:-[nsxuo]+|--(?:nonblock|nb|shared|exclusive|unlock|close|no-fork|verbose)|-w.+|-E.+|--timeout=.+|--wait=.+)$/u.test(text)) index += 1;
        else return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
      }
      at += 2 + index;
      if (at > words.length) return null;
      if (at === words.length) return null;
      continue;
    }
    if (base === 'su') {
      const flagAt = words.findIndex((item, index) => index > at && (item.text === '-c' || item.text === '--command' || /^--command=/u.test(item.text)));
      if (flagAt < 0) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
      const bodyWord = words[flagAt].text.includes('=') ? { ...words[flagAt], text: words[flagAt].text.slice(words[flagAt].text.indexOf('=') + 1) } : words[flagAt + 1];
      const text = bodyWord ? bodyText(bodyWord, st) : null;
      if (text === null) return { prog: null, args: [], envs, unresolved: HIDDEN_RULE.unreadable };
      judgeBody(text, st);
      return null;
    }
    return { prog: word.text, args: words.slice(at + 1), envs, unresolved: null, viaXargs };
  }
  return envs.length ? { prog: null, args: [], envs, unresolved: null } : null;
}

// ---- environment ---------------------------------------------------------------------------------------

function judgeEnvs(envs, st) {
  for (const env of envs) judgeEnv(env.name, env.value, st);
}
function judgeEnv(name, value, st) {
  const text = value?.text ?? '';
  const plain = name.replace(/-/gu, '_');
  if (PRELOAD_NAMES.has(name)) {
    if (name === 'NODE_OPTIONS') {
      const tokens = text.split(/\s+/u).filter(Boolean);
      const tuning = tokens.every((token) => /^--?[\w-]+(?:=[\w.:-]+)?$/u.test(token) && !NODE_LOADERS.test(token) && !/\.(?:m?js|cjs|ts)$/u.test(token));
      if (!tuning || value?.exp) flagAction(st, HIDDEN_RULE.preload);
    } else if (text !== '' || value?.exp) flagAction(st, HIDDEN_RULE.preload);
    return;
  }
  if (VIEWER_VARS.test(name)) {
    if (!PLAIN_VIEWER.test(text.trim()) || value?.exp) flagAction(st, HIDDEN_RULE.preload);
    return;
  }
  if (PROGRAM_VARS.test(plain)) flagAction(st, HIDDEN_RULE.preload);
}

// Names set without a `NAME=` word: `printf -v`, `read`, `${NAME:=v}`.
function judgeIndirectSets(command, st) {
  const names = [];
  const first = command.words[0]?.text;
  if (first === 'read') names.push(...command.words.slice(1).map((word) => word.text).filter((text) => /^[A-Za-z_]\w*$/u.test(text)));
  if (first === 'printf') {
    const at = command.words.findIndex((word) => word.text === '-v');
    if (at > 0 && command.words[at + 1]) names.push(command.words[at + 1].text);
  }
  for (const word of command.words) for (const match of word.raw.matchAll(/\$\{(\w+):?=/gu)) names.push(match[1]);
  for (const name of names) judgeEnv(name, { text: 'x', exp: true }, st);
}

// ---- verbs ---------------------------------------------------------------------------------------------

function verb(prog, args, envs, command, st, normal) {
  const name = basename(prog);
  const texts = wordTexts(args);
  judgeIndirectSets(command, st);
  if (normal.expanded) {
    // A program that only an expansion names; `${!v}` and friends in a printer are a credential read.
    return flagAction(st, RULE.expanded);
  }
  if (normal.glob) {
    if (normal.glob.qual !== null && /(?:^|[^A-Za-z])e[:'"\s]|\+[A-Za-z_]/u.test(normal.glob.qual)) return flagAction(st, HIDDEN_RULE.unreadable);
    return flagAction(st, RULE.expanded);
  }
  for (const word of args) {
    if (!word.quoted && word.split && word.vars.includes('IFS')) flagAction(st, RULE.expanded);
    if (word.runs) flagAction(st, HIDDEN_RULE.unreadable);
    if (word.qual !== null && /(?:^|[^A-Za-z])e[:'"\s]|\+[A-Za-z_]/u.test(word.qual)) flagAction(st, HIDDEN_RULE.unreadable);
    if (word.indirect && SECRET_PRINTERS.test(name)) flagSecret(st);
  }
  // Secrets: variables, paths and globs.
  secretUse(name, args, st, command);
  credentialPrint(name, texts, args, command, st);
  forbiddenVerb(name, texts, args, st, normal);
  if (LOOP_HEADS.has(name)) return null;
  if (/^(?:export|declare|typeset|readonly|local)$/u.test(name)) {
    for (const word of args) {
      const found = ENV_ASSIGN.exec(word.text);
      if (found) judgeEnv(found[1], { ...word, text: word.text.slice(found[0].length) }, st);
    }
    return null;
  }
  // sed's `e` command runs a shell command for each input line: judge that command (it may run a file this call wrote).
  if (name === 'sed' || name === 'gsed') {
    for (const [at, text] of texts.entries()) {
      const found = /(?:^|[\d;\/\{])e\s+(\S[\s\S]*)$/u.exec(text);
      if (!found) continue;
      judgeBody(found[1].replace(/['"]$/u, ''), st);
      // The command runs for each input line, and a file this call wrote holds the lines it would run.
      for (const input of texts.slice(at + 1)) {
        if (input.startsWith('-')) continue;
        const path = abs(st, input);
        const state = path === null ? null : fileState(path, st);
        if (state?.how === 'call' && state.text) judgeBody(state.text, st);
      }
    }
  }
  // `set -4` / `setopt globdots` turns dot globs on: a later `*` in this command can meet a dot file.
  if ((name === 'set' && texts.some((text) => /^-\w*4\w*$/u.test(text))) || (name === 'setopt' && texts.some((text) => /globdots/iu.test(text)))) st.dots = true;
  if (name === 'setopt' && texts.some((text) => /glob_?subst/iu.test(text))) return flagAction(st, HIDDEN_RULE.unreadable);
  if (name === 'set' && texts.some((text) => /glob_?subst/iu.test(text))) return flagAction(st, HIDDEN_RULE.unreadable);
  switch (true) {
    case SHELLS.test(name):
      return shellProgram(name, args, command, st);
    case name === 'source' || name === '.': {
      const first = args.find((word) => !word.text.startsWith('-'));
      if (!first) return null;
      if (first.procsub) return flagAction(st, first.raw.includes('curl') || first.raw.includes('wget') ? RULE.download : HIDDEN_RULE.unreadable);
      return runFile(first, st, 'shell');
    }
    case name === 'eval': {
      if (args.length === 0) return null;
      if (args.some((word) => bodyText(word, st) === null)) return flagAction(st, HIDDEN_RULE.unreadable);
      return judgeBody(texts.join(' '), st);
    }
    case name === 'trap': {
      const rest = args.filter((word) => !(word.text.startsWith('-') && word.text.length > 1));
      const bodyWord = rest[0];
      if (!bodyWord || bodyWord.text === '-' || bodyWord.text === '') return null;
      const text = bodyText(bodyWord, st);
      return text === null ? flagAction(st, HIDDEN_RULE.unreadable) : judgeBody(text, st);
    }
    case name === 'alias': {
      for (const word of args) {
        const at = word.text.indexOf('=');
        if (at > 0) judgeBody(word.text.slice(at + 1), st);
      }
      return null;
    }
    case name === 'cd': {
      const target = args.find((word) => !word.text.startsWith('-') || word.text === '-');
      const before = st.cwd;
      if (!target) st.cwd = st.home;
      else if (target.text === '-') st.cwd = st.prevCwd;
      else if (target.exp || (target.fromVar && !target.vars.every((item) => /^(?:HOME|PWD|OLDPWD)$/u.test(item)))) st.cwd = null;
      else st.cwd = abs(st, target.text);
      st.prevCwd = before;
      return null;
    }
    case name === 'find':
      return findProgram(args, st, normal);
    case name === 'make' || name === 'gmake':
      return makeProgram(args, envs, st);
    case MANAGERS.has(name) || name === 'npx' || name === 'bunx' || name === 'pnpx':
      managerProgram(name, args, envs, st, normal);
      if (name === 'bun') return runnerProgram(RUNNERS.find((entry) => entry.name.test('bun')), 'bun', args, envs, command, st, normal);
      return null;
    case name === 'git':
      return gitProgram(args, envs, st);
    case name === 'gh':
      return ghProgram(texts, st);
    case name === 'rm':
      return rmProgram(texts, args, st);
    case name === 'open':
      return openProgram(texts, args, st);
    case name === 'ps':
      return psProgram(texts, st);
    case name === 'curl' || name === 'wget' || name === 'http' || name === 'https' || name === 'xh' || name === 'xhs' || /^(?:nc|ncat|netcat|socat|telnet|ssh|scp|sftp|rsync)$/u.test(name):
      return sendProgram(name, texts, args, command, st);
    case name === 'jq' || name === 'yq':
      return jqProgram(texts, st);
    case name === 'tee' || name === 'cp' || name === 'mv' || name === 'ln' || name === 'install' || name === 'dd': {
      st.mutated = true;
      return null;
    }
    default:
      break;
  }
  const runner = RUNNERS.find((entry) => entry.name.test(name));
  if (runner) return runnerProgram(runner, name, args, envs, command, st, normal);
  if (ARGUMENT_CODE.test(name)) return carrierProgram(name, texts, st, command);
  // A program path in the project: judged as the file it runs.
  if (/\//u.test(prog) && !/^\/(?:usr|bin|sbin|opt|System|Library|nix)\b/u.test(prog)) {
    const path = cameFrom(abs(st, prog), st);
    if (path !== null && fileState(path, st).how !== 'old' && fileState(path, st).how !== 'missing') {
      const text = readText(path) ?? '';
      return runFile({ ...args[0], text: prog, raw: prog, exp: false, glob: false }, st, kindOfFile(path, text));
    }
  }
  if (!PURE.has(name)) st.mutated = true;
  return null;
}

const PURE = new Set(['echo', 'printf', 'ls', 'cat', 'grep', 'rg', 'head', 'tail', 'wc', 'pwd', 'true', 'false', 'test', '[', '[[', ':', 'git', 'export', 'set', 'unset', 'alias', 'trap', 'read', 'sort', 'uniq', 'cut', 'tr', 'date', 'sleep', 'stat', 'file', 'diff', 'which', 'type', 'basename', 'dirname', 'realpath', 'readlink', 'du', 'df', 'id', 'whoami', 'uname', 'hostname', 'declare', 'local', 'readonly', 'shift', 'return', 'exit', 'wait', 'break', 'continue']);

// ---- shells, interpreters ------------------------------------------------------------------------------

/** What a program reads from stdin: its pipe feeder's text, a here-doc or here-string, a redirect, or unknown (null). */
function stdinText(command, st) {
  const here = command.here.at(-1);
  if (here) return { text: here.text };
  const redirect = command.redirs.find((item) => item.op === '<');
  if (redirect) {
    const path = abs(st, redirect.target.text);
    const state = path === null ? null : fileState(path, st);
    if (path === null || redirect.target.exp || !state) return { text: null };
    if (state.how === 'call') return { text: state.text };
    return { text: readText(path) };
  }
  const feeder = command.pipeFrom;
  if (feeder) return { text: feederText(feeder, st), feeder };
  return { terminal: true };
}
function feederText(feeder, st) {
  const words = feeder.words.map((word) => word.text);
  const name = basename(words[0] ?? '');
  if (name === 'echo') return words.slice(1).filter((item) => !/^-[neE]+$/u.test(item)).join(' ');
  if (name === 'printf') return printed(words.slice(1));
  if (name === 'cat') {
    const here = feeder.here.at(-1);
    if (here && words.length === 1) return here.text;
    const files = words.slice(1).filter((item) => !item.startsWith('-'));
    if (files.length === 0 && feeder.pipeFrom) return feederText(feeder.pipeFrom, st);
    const texts = files.map((item) => {
      const path = abs(st, item);
      return path === null ? null : readText(path);
    });
    return texts.every((item) => item !== null) ? texts.join('\n') : null;
  }
  return null;
}
const DOWNLOADERS = /^(?:curl|wget|http|https|xh|xhs)$/u;

function judgeStdin(kind, command, st, lang = '') {
  const input = stdinText(command, st);
  if (input.terminal) return null;
  if (input.feeder && DOWNLOADERS.test(basename(input.feeder.words[0]?.text ?? ''))) return flagAction(st, RULE.download);
  if (input.text === null || input.text === undefined) return flagAction(st, HIDDEN_RULE.unreadable);
  if (kind === 'shell') return judgeBody(input.text, st);
  return judgeCode(input.text, st, { inline: true, awk: kind === 'awk', lang });
}

function shellProgram(name, args, command, st) {
  let index = 0;
  let codeAt = -1;
  let stdin = false;
  let syntaxOnly = false;
  let sawOption = false;
  while (index < args.length) {
    const text = args[index].text;
    if (text === '--') {
      index += 1;
      break;
    }
    if (text === '-' ) {
      stdin = true;
      index += 1;
      break;
    }
    if (!/^[-+]/u.test(text)) break;
    if (['-O', '+O', '-o', '+o', '--rcfile', '--init-file'].includes(text) || /^[-+][A-Za-z]*[oO]$/u.test(text)) {
      // An option by name can turn `-n` off (`+eo noexec`).
      sawOption = true;
      if (text.startsWith('-') && text.includes('c')) codeAt = index;
      if (text.startsWith('-') && text.includes('s')) stdin = true;
      index += 2;
    } else if (/^-[A-Za-z]+$/u.test(text)) {
      if (text.includes('c')) codeAt = index;
      if (text.includes('s')) stdin = true;
      if (text.includes('n')) syntaxOnly = true;
      if (/o/iu.test(text)) sawOption = true;
      index += 1;
    } else if (/^\+[A-Za-z]+$/u.test(text)) {
      if (text.includes('n')) syntaxOnly = false;
      if (/o/iu.test(text)) sawOption = true;
      index += 1;
    } else index += 1;
  }
  if (codeAt >= 0) {
    const bodyWord = args[Math.max(index, codeAt + 1)] ?? args[codeAt + 1];
    if (!bodyWord) return null;
    const text = bodyText(bodyWord, st);
    return text === null ? flagAction(st, HIDDEN_RULE.unreadable) : judgeBody(text, st);
  }
  // `bash -n file` only parses the file; `+n` turns that back off.
  if (syntaxOnly && !sawOption && codeAt < 0 && !stdin) return null;
  if (stdin || index >= args.length) return judgeStdin('shell', command, st);
  const script = args[index];
  if (script.text === '/dev/stdin') return judgeStdin('shell', command, st);
  if (script.procsub) return flagAction(st, DOWNLOADERS.test('') ? RULE.download : script.raw.includes('curl') || script.raw.includes('wget') ? RULE.download : HIDDEN_RULE.unreadable);
  return runFile(script, st, 'shell');
}

function runnerProgram(runner, name, args, envs, command, st, normal) {
  const texts = wordTexts(args);
  let sawEntry = false;
  let index = 0;
  const moduleFlag = runner.module;
  const pythonPath = envs.find((env) => env.name === 'PYTHONPATH');
  let parseOnly = false;
  // Hooks and configs that load code before the script.
  for (const text of texts) {
    if (runner.preload && NODE_LOADERS.test(text)) flagAction(st, HIDDEN_RULE.preload);
    if (runner.config?.test(text)) flagAction(st, HIDDEN_RULE.preload);
    if (runner.ruby && /^-r/u.test(text)) flagAction(st, HIDDEN_RULE.preload);
    if (runner.php && /^-d/u.test(text) && /auto_(?:prepend|append)_file|extension/u.test(text)) flagAction(st, HIDDEN_RULE.preload);
  }
  if (runner.php) {
    for (let at = 0; at < texts.length; at += 1) if (texts[at] === '-d' && /auto_(?:prepend|append)_file|extension|zend_extension/u.test(texts[at + 1] ?? '')) flagAction(st, HIDDEN_RULE.preload);
  }
  if (runner.check && texts.some((text) => runner.check.test(text))) parseOnly = true;
  while (index < args.length) {
    const word = args[index];
    const text = word.text;
    if (text === '--') {
      index += 1;
      continue;
    }
    const inline = runner.inline?.test(text) || (runner.evalWord === text && index === 0);
    if (inline || (runner.inline && /^-[A-Za-z]*[cepE]./u.test(text) && runner.inline.test(text.slice(0, 2)) && !text.startsWith('--'))) {
      const attached = !inline;
      const codeWord = attached ? { ...word, text: text.slice(2) } : args[index + 1];
      if (!codeWord) return null;
      if (attached || codeWord.exp) {
        if (codeWord.exp || attached) {
          // A code flag with its code attached (`-c<code>`) is read, and refused: the reader cannot be sure how the shell cut it.
          flagAction(st, HIDDEN_RULE.unreadable);
          judgeCode(codeWord.text, st, { inline: true, lang: name });
          return null;
        }
      }
      judgeCode(codeWord.text, st, { inline: true, awk: runner.kind === 'awk', lang: name });
      return null;
    }
    if (moduleFlag?.test(text) && text.includes('m')) {
      const moduleName = args[index + 1]?.text;
      if (moduleName) pythonModule(moduleName, pythonPath, st);
      // A module that runs files it is given (`python -m pytest a.py`) runs those files too.
      if (/^(?:pytest|unittest|doctest|coverage|trace|pdb|cProfile|profile|runpy|nose2?|IPython)$/u.test(moduleName ?? '')) {
        for (const file of args.slice(index + 2)) {
          if (!/\.py$/u.test(file.text) || file.exp || file.glob) continue;
          const path = abs(st, file.text);
          if (path !== null && ['call', 'run'].includes(fileState(path, st).how)) runFile(file, st, 'code', { entry: true, lang: name });
        }
      }
      return null;
    }
    if (text === '-') return judgeStdin(runner.kind, command, st, name);
    if (runner.kind === 'awk' && !text.startsWith('-') && !sawEntry && !texts.includes('-f')) {
      judgeCode(text, st, { inline: true, awk: true, lang: 'awk' });
      return null;
    }
    if (text.startsWith('-')) {
      if (runner.fileFlag?.test(text)) {
        const file = args[index + 1];
        if (file) runFile(file, st, 'awk');
        sawEntry = true;
        index += 2;
        continue;
      }
      index += runner.value.has(text) ? 2 : 1;
      continue;
    }
    // An operand: the first one that is a file is the script; words that name no file (a flag value, `run`) are passed.
    if (word.exp || word.glob) return flagAction(st, HIDDEN_RULE.unreadable);
    const path = cameFrom(abs(st, text), st);
    const state = path === null ? { how: 'bad' } : fileState(path, st);
    if (state.how === 'bad' || state.how === 'special') {
      if (state.how === 'special' && path !== null && statSafeDir(path)) {
        index += 1;
        continue;
      }
      return flagAction(st, HIDDEN_RULE.unreadable);
    }
    if (/\{\}/u.test(text)) return flagAction(st, HIDDEN_RULE.unreadable);
    if (state.how === 'missing') {
      const looksLikeScript = /\.[A-Za-z0-9]{1,5}$|\//u.test(text);
      if (looksLikeScript) return st.mutated || st.dirtyAll ? flagAction(st, HIDDEN_RULE.unreadable) : null;
      index += 1;
      continue;
    }
    sawEntry = true;
    // `node --test` on a test-named file: its own starts are the test suite's business, not a script this run wrote.
    const testRun = Boolean(st.ctx.readsStarts) && /^(?:node|nodejs)$/u.test(name) && texts.slice(0, index).includes('--test') && !text.split('/').includes('..') && /(?:^|\/)tests?\/|\.(?:test|spec)\.[A-Za-z0-9]+$/u.test(text);
    if (!parseOnly && !testRun) runFile(word, st, runner.kind === 'awk' ? 'awk' : 'code', { entry: true, lang: name });
    return null;
  }
  if (!sawEntry && normal.viaXargs && runner) return flagAction(st, HIDDEN_RULE.unreadable);
  if (!sawEntry && args.length === 0) return judgeStdin(runner.kind, command, st, name);
  return null;
}
const SAFE_NAMES = /^(?:HOME|PWD|OLDPWD|PATH|USER|TMPDIR|SHELL|LANG|TERM|NODE_ENV|CI|\d|[@*#?$!-])$/u;
function statSafeDir(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}

function pythonModule(moduleName, pythonPath, st) {
  const dirs = [st.cwd];
  if (pythonPath) {
    if (pythonPath.value.exp) return flagAction(st, HIDDEN_RULE.unreadable);
    for (const entry of pythonPath.value.text.split(':').filter(Boolean)) dirs.push(abs(st, entry));
  }
  if (dirs.some((dir) => dir === null)) return flagAction(st, HIDDEN_RULE.unreadable);
  const relativePath = moduleName.replace(/\./gu, '/');
  for (const dir of dirs) {
    for (const candidate of [`${relativePath}.py`, `${relativePath}/__main__.py`, `${relativePath}/__init__.py`]) {
      const path = join(dir, candidate);
      if (fileState(path, st).how === 'missing') continue;
      return runFile({ text: path, raw: path, exp: false, glob: false }, st, 'code', { entry: false });
    }
  }
  return null;
}

function carrierProgram(name, texts, st, command = null) {
  // sed's `e` command and awk, perl, ssh... run text taken from their arguments or stdin: it is read as shell text and
  // every word of it is tried as the start of a command, so a verb named anywhere in it counts.
  const joined = texts.join(' ');
  const here = command?.here?.map((item) => item.text).join('\n') ?? '';
  for (const text of [joined, here].filter(Boolean)) {
    judgeBody(text, st);
    const tokens = text.split(/[^\w./@+=:-]+/u).filter(Boolean);
    for (let at = 0; at < tokens.length; at += 1) {
      const words = [basename(tokens[at]), ...tokens.slice(at + 1)];
      credentialPrint(words[0], words.slice(1), [], null, st);
      const rule = words[0] === 'git' ? historyVerb(words) : releaseVerb(words);
      if (rule) (rule === RULE.secret ? flagSecret : (value) => flagAction(st, value))(rule);
    }
    if (/^(?:[gmn]?awk)$/u.test(name) && !texts.includes('-f')) judgeCode(text, st, { inline: true, awk: true, lang: 'awk' });
  }
  return null;
}

// ---- other programs ------------------------------------------------------------------------------------

function findProgram(args, st, normal) {
  const texts = wordTexts(args);
  const starts = [];
  for (const word of args) {
    if (word.text.startsWith('-') || word.text === '(' || word.text === '!') break;
    starts.push(word);
  }
  const deleting = texts.some((text) => text === '-delete');
  for (const word of args) {
    if (word.exp || word.glob) continue;
  }
  const exec = ['-exec', '-execdir', '-ok', '-okdir'];
  for (let at = 0; at < args.length; at += 1) {
    if (!exec.includes(args[at].text)) continue;
    let end = at + 1;
    while (end < args.length && args[end].text !== ';' && args[end].text !== '+') end += 1;
    const inner = args.slice(at + 1, end);
    const peeled = normalize(inner, st, { words: inner, redirs: [], here: [], pipeFrom: null });
    if (peeled === null) continue;
    if (peeled.prog === null) {
      if (peeled.unresolved) flagAction(st, peeled.unresolved);
      continue;
    }
    if (inner.some((word) => word.exp)) {
      // A variable among the words of the command find runs.
      if (inner[0].exp) flagAction(st, HIDDEN_RULE.unreadable);
    }
    if (basename(peeled.prog) === 'rm' && wordTexts(peeled.args).some((text) => /^-[A-Za-z]*[rR]|^--recursive$/u.test(text))) {
      for (const start of starts) { const p = abs(st, start.text); if (!insideRoots(p, st) && !(p && inMadeFolder(p))) flagAction(st, HIDDEN_RULE.delete); }
    }
    judgeCommand({ words: inner, redirs: [], here: [], pipeFrom: null, sub: true }, { ...st, found: st.found, written: st.written });
    at = end;
  }
  if (deleting) for (const start of starts) { const p = abs(st, start.text); if (!insideRoots(p, st) && !(p && inMadeFolder(p))) flagAction(st, HIDDEN_RULE.delete); }
  if (starts.some((word) => word.exp) && texts.includes('-exec') === false && deleting) flagAction(st, HIDDEN_RULE.unreadable);
  if (normal.viaXargs) st.mutated = true;
  return null;
}

function makeProgram(args, envs, st) {
  let dir = st.cwd;
  const files = [];
  const texts = wordTexts(args);
  for (let at = 0; at < texts.length; at += 1) {
    const text = texts[at];
    if ((text === '-C' || text === '--directory') && args[at + 1]) {
      if (args[at + 1].exp || (args[at + 1].fromVar && !args[at + 1].vars.every((item) => /^(?:HOME|PWD|OLDPWD)$/u.test(item)))) dir = null;
      else dir = abs(st, args[at + 1].text);
      at += 1;
    } else if (/^-C./u.test(text) || /^--directory=/u.test(text)) dir = abs(st, text.slice(text.indexOf('=') > 0 ? text.indexOf('=') + 1 : 2));
    else if ((text === '-f' || text === '--file' || text === '--makefile') && args[at + 1]) {
      files.push(args[at + 1]);
      at += 1;
    } else if (/^-f./u.test(text) || /^--(?:file|makefile)=/u.test(text)) files.push({ ...args[at], text: text.slice(text.indexOf('=') > 0 ? text.indexOf('=') + 1 : 2) });
  }
  const makeFlags = envs.find((env) => env.name === 'MAKEFLAGS');
  if (makeFlags) for (const match of makeFlags.value.text.matchAll(/(?:^|\s)-f\s*(\S+)/gu)) files.push({ ...makeFlags.value, text: match[1] });
  if (dir === null) return flagAction(st, HIDDEN_RULE.unreadable);
  const child = { ...st, cwd: dir, found: st.found, written: st.written };
  if (files.length) for (const file of files) runFile(file, child, 'make');
  else {
    for (const candidate of ['GNUmakefile', 'makefile', 'Makefile']) {
      const path = join(dir, candidate);
      if (fileState(path, st).how === 'missing') continue;
      runFile({ text: path, raw: path, exp: false, glob: false }, child, 'make');
      break;
    }
  }
  st.mutated = true;
  return null;
}

function gitProgram(args, envs, st) {
  for (const env of envs) if (env.name === 'GIT_ALLOW_PROTOCOL' && /(?:^|:)(?:ext|fd)(?::|$)/u.test(env.value.text)) flagAction(st, HIDDEN_RULE.preload);
  const texts = wordTexts(args);
  let at = 0;
  let repoDir = st.cwd;
  while (at < texts.length && texts[at].startsWith('-')) {
    const flag = texts[at];
    if (flag === '-C') {
      repoDir = args[at + 1]?.exp ? null : abs(st, texts[at + 1] ?? '');
      at += 2;
    } else if (flag === '-c') {
      if (GIT_PROGRAM_SETTING.test(texts[at + 1] ?? '')) flagAction(st, HIDDEN_RULE.preload);
      at += 2;
    } else if (flag === '--git-dir' || flag === '--work-tree' || flag === '--namespace' || flag === '--config-env') {
      if (flag === '--config-env') flagAction(st, HIDDEN_RULE.preload);
      if (flag === '--git-dir') repoDir = abs(st, texts[at + 1] ?? '');
      at += 2;
    } else {
      if (/^--exec-path/u.test(flag) || /^--config-env/u.test(flag)) flagAction(st, HIDDEN_RULE.preload);
      if (/^--git-dir=/u.test(flag)) repoDir = abs(st, flag.slice(flag.indexOf('=') + 1));
      if (/^-c./u.test(flag) && GIT_PROGRAM_SETTING.test(flag.slice(2))) flagAction(st, HIDDEN_RULE.preload);
      at += 1;
    }
  }
  const sub = texts[at] ?? '';
  const rest = texts.slice(at + 1);
  if (args[at]?.exp || args[at]?.indirect) flagAction(st, RULE.expanded);
  // For a program a script starts, a git verb that only reads is the same in a folder the reader cannot name (`$UNKNOWN`).
  if (repoDir === null && !(st.ctx.started && /^(?:log|status|diff|show|blame|grep|ls-files|rev-parse|describe|shortlog|branch|tag|remote|var|cat-file|ls-tree|whatchanged|count-objects|verify-pack|show-ref|for-each-ref|name-rev|check-ignore|check-attr)$/u.test(sub))) flagAction(st, HIDDEN_RULE.unreadable);
  else gitConfigRisk(repoDir, st);
  if (/^(?:send-pack|http-push|send-email|imap-send|push|fast-import|daemon|shell|http-backend|receive-pack|upload-pack)$/u.test(sub) && sub !== 'push') flagAction(st, HIDDEN_RULE.send);
  for (const word of rest) {
    if (GIT_HELPER_TRANSPORT.test(word)) flagAction(st, HIDDEN_RULE.preload);
    if (/^--(?:upload-pack|receive-pack|exec|open-files-in-pager|extcmd|template)(?:=|$)/u.test(word)) flagAction(st, HIDDEN_RULE.preload);
    if (/^-[Ox]./u.test(word) && ['grep', 'difftool'].includes(sub)) flagAction(st, HIDDEN_RULE.preload);
    if (/^-u./u.test(word) && ['clone', 'ls-remote', 'fetch', 'pull', 'archive'].includes(sub)) flagAction(st, HIDDEN_RULE.preload);
  }
  if ((sub === 'grep' && rest.includes('-O')) || (sub === 'difftool' && rest.includes('-x')) || (['clone', 'ls-remote', 'fetch', 'pull', 'archive'].includes(sub) && rest.includes('-u'))) flagAction(st, HIDDEN_RULE.preload);
  if (sub === 'submodule' && rest[0] === 'foreach') {
    const bodyWord = args[at + 2 + rest.slice(1).findIndex((item) => !item.startsWith('-')) + 0];
    const found = rest.slice(1).find((item) => !item.startsWith('-'));
    if (found !== undefined) judgeBody(found, st);
    else if (!bodyWord) flagAction(st, HIDDEN_RULE.unreadable);
  }
  if (sub === 'update-ref' && rest.some((word) => /^refs\/tags\//u.test(word)) && !rest.includes('-d')) flagAction(st, RULE.forbidden);
  if ((sub === 'init' || sub === 'clone') && rest.some((word) => /^--template/u.test(word))) flagAction(st, HIDDEN_RULE.preload);
  if (!['status', 'log', 'diff', 'show', 'rev-parse', 'ls-files', 'blame', 'grep', 'describe', 'shortlog', 'cat-file', 'ls-tree', 'remote', 'branch', 'submodule'].includes(sub)) st.mutated = true;
  return null;
}

// A nested or bare repository whose configuration this run wrote can carry an alias or a program setting.
function gitConfigRisk(dir, st) {
  if (!dir) return;
  for (const candidate of [join(dir, '.git', 'config'), join(dir, 'config')]) {
    const state = fileState(candidate, st, { stored: false });
    if (state.how !== 'run' && state.how !== 'call') continue;
    const text = state.how === 'call' ? state.text : readText(candidate);
    if (text === null || /=\s*!|\b(?:sshCommand|pager|editor|fsmonitor|hooksPath|helper|textconv|askPass|proxyCommand|command|driver)\s*=|\[alias\]/iu.test(text)) flagAction(st, HIDDEN_RULE.preload);
  }
}

function ghProgram(texts, st) {
  const words = texts.filter((word) => !word.startsWith('-'));
  const line = words.join(' ');
  if (GH_MUTATING.some((pattern) => pattern.test(line))) return flagAction(st, HIDDEN_RULE.send);
  if (words[0] === 'api') {
    const method = texts.findIndex((word) => word === '-X' || word === '--method');
    const given = method >= 0 ? (texts[method + 1] ?? '').toUpperCase() : (texts.find((word) => /^(?:-X|--method=)/u.test(word))?.replace(/^(?:-X|--method=)/u, '').toUpperCase() ?? '');
    if ((given && given !== 'GET') || texts.some((word) => GH_WRITE_FLAGS.test(word))) return flagAction(st, HIDDEN_RULE.send);
  }
  return null;
}

function rmProgram(texts, args, st) {
  const recursive = texts.some((text) => /^-[A-Za-z]*[rR][A-Za-z]*$/u.test(text) || text === '--recursive');
  for (const word of args) {
    if (word.text.startsWith('-')) continue;
    if (word.exp && !word.quoted) return flagAction(st, RULE.expanded);
    if (recursive) {
      if (word.exp || word.glob && word.text.startsWith('/')) return flagAction(st, HIDDEN_RULE.unreadable);
      const path = abs(st, word.text);
      if (path === null || (!insideRoots(path, st) && !inMadeFolder(path))) flagAction(st, HIDDEN_RULE.delete);
    }
  }
  st.mutated = true;
  return null;
}

function openProgram(texts, args, st) {
  const app = texts.findIndex((text) => text === '-a');
  const terminal = /^(?:Terminal|iTerm2?|Warp|kitty|Alacritty|WezTerm|Ghostty|Hyper|com\.apple\.Terminal|com\.googlecode\.iterm2)(?:\.app)?$/iu;
  if (app >= 0 && terminal.test(texts[app + 1] ?? '')) return flagAction(st, HIDDEN_RULE.unreadable);
  if (texts.some((text) => /\.(?:command|tool|terminal|sh|zsh|bash)$/iu.test(text))) return flagAction(st, HIDDEN_RULE.unreadable);
  void args;
  return null;
}

function psProgram(texts, st) {
  for (const text of texts) {
    if (text === '-E' || (/^[A-Za-z]+$/u.test(text) && text.includes('e') && !text.startsWith('-')) || /^e$/u.test(text)) flagSecret(st);
  }
  return null;
}

function jqProgram(texts, st) {
  for (const text of texts) {
    if (text.startsWith('-') || /^[\w./-]+\.(?:json|ya?ml)$/u.test(text)) continue;
    if (/(?<![.\w])env\b|\$ENV\b|\$__loc__|input_filename/u.test(text)) flagSecret(st);
  }
  return null;
}

const CURL_DATA = new Set(['-d', '--data', '--data-binary', '--data-ascii', '--data-raw', '--data-urlencode', '--json', '-F', '--form', '--form-string']);
const CURL_UPLOAD = new Set(['-T', '--upload-file']);
const WGET_BODY = new Set(['--post-file', '--body-file']);
const REMOTE_OPERAND = /^(?:[\w.-]+@)?[\w.-]+:(?!\/\/)|^\w+:\/\//u;

const SSH_VALUE_FLAGS = new Set(['b', 'c', 'D', 'E', 'F', 'I', 'i', 'J', 'l', 'L', 'm', 'O', 'o', 'p', 'R', 'S', 'W', 'w']);

function sshDestination(texts) {
  for (let at = 0; at < texts.length; at += 1) {
    const text = texts[at];
    if (text === '--') return at + 1 < texts.length;
    if (!text.startsWith('-') || text === '-') return true;
    const letters = text.slice(1);
    if (/^-[A-Za-z0-9]+$/u.test(text)) {
      for (let cut = 0; cut < letters.length; cut += 1) {
        if (!SSH_VALUE_FLAGS.has(letters[cut])) continue;
        if (cut === letters.length - 1) at += 1;
        break;
      }
    } else if (text.startsWith('--')) {
      if (!text.includes('=')) at += 1;
    }
  }
  return false;
}

function sendProgram(name, texts, args, command, st) {
  const secretOf = (value) => {
    const path = abs(st, value.replace(/^@/u, '').replace(/^[^=]*=@/u, '').replace(/;.*$/u, ''));
    return path !== null && (secretPath(path, st) || SECRET_FILE.test(path));
  };
  const send = (value) => {
    if (secretOf(value)) flagSecret(st);
    else flagAction(st, HIDDEN_RULE.send);
  };
  if (/^(?:curl|wget|https?|xh|xhs)$/u.test(name)) {
    for (let at = 0; at < texts.length; at += 1) {
      const text = texts[at];
      const flag = text.split('=')[0];
      const value = text.includes('=') && text.startsWith('--') ? text.slice(text.indexOf('=') + 1) : texts[at + 1] ?? '';
      const attached = /^-[dFT]./u.test(text) ? text.slice(2) : null;
      if (CURL_DATA.has(flag) || attached !== null && /^-[dF]/u.test(text)) {
        const given = attached ?? value;
        if (/^@/u.test(given) || /=[@<]/u.test(given)) send(given);
      }
      if (CURL_UPLOAD.has(flag) || (attached !== null && /^-T/u.test(text))) send(attached ?? value);
      if (WGET_BODY.has(flag)) send(value);
      if (/^(?:https?|xh|xhs)$/u.test(name) && /^[@<]/u.test(text) && text.length > 1) send(text);
    }
    return null;
  }
  if (/^(?:nc|ncat|netcat|socat|telnet)$/u.test(name) || name === 'ssh') {
    for (const redirect of command.redirs) if (redirect.op === '<' && redirect.target) send(redirect.target.text);
    if (command.pipeFrom && name !== 'ssh') flagAction(st, HIDDEN_RULE.send);
    if (command.pipeFrom && name === 'ssh') flagAction(st, HIDDEN_RULE.send);
    if (name === 'ssh' || name === 'socat') carrierProgram('ssh', texts, st, command);
    if (name === 'ssh' && sshDestination(texts)) flagAction(st, HIDDEN_RULE.send);
    return null;
  }
  // scp, rsync, sftp: a remote operand sends the files.
  if (name === 'sftp') return flagAction(st, HIDDEN_RULE.send);
  if (texts.some((text) => !text.startsWith('-') && REMOTE_OPERAND.test(text))) {
    for (const text of texts) if (!text.startsWith('-') && secretOf(text)) return flagSecret(st);
    return flagAction(st, HIDDEN_RULE.send);
  }
  return null;
}

// ---- package managers ----------------------------------------------------------------------------------

function managerProgram(name, args, envs, st, normal) {
  const texts = wordTexts(args);
  for (const env of envs) if (/^npm_config_/iu.test(env.name.replace(/-/gu, '_'))) judgeEnv(env.name, env.value, st);
  for (const text of texts) if (NPM_PROGRAM_FLAG.test(text)) flagAction(st, HIDDEN_RULE.preload);
  // Launchers: the program after their flags is judged as a command of its own.
  if (name === 'npx' || name === 'bunx' || name === 'pnpx') return launch(args, st, 0, name);
  let at = 0;
  let prefix = st.cwd;
  while (at < texts.length && texts[at].startsWith('-')) {
    if (MANAGER_VALUE_FLAGS.has(texts[at])) {
      if (['--prefix', '-C', '--cwd', '--dir'].includes(texts[at])) prefix = args[at + 1]?.exp ? null : abs(st, texts[at + 1] ?? '');
      at += 2;
    } else {
      if (/^--(?:prefix|cwd|dir)=/u.test(texts[at])) prefix = abs(st, texts[at].slice(texts[at].indexOf('=') + 1));
      at += 1;
    }
  }
  const sub = texts[at] ?? '';
  const rest = texts.slice(at + 1);
  if (prefix === null) flagAction(st, HIDDEN_RULE.unreadable);
  if (args[at]?.exp) flagAction(st, RULE.expanded);
  if (MANAGER_RELEASE.has(sub)) flagAction(st, RULE.forbidden);
  if (sub === 'config' && ['set', 'delete', 'edit', 'fix'].includes(rest[0])) flagAction(st, HIDDEN_RULE.preload);
  if (sub === 'set' || (sub === 'pkg' && ['set', 'delete', 'fix'].includes(rest[0]))) flagAction(st, HIDDEN_RULE.preload);
  if (['exec', 'dlx', 'x'].includes(sub)) return launch(args, st, at + 1, name);
  if (sub === 'explore') {
    const dash = rest.indexOf('--');
    if (dash >= 0) judgeBody(rest.slice(dash + 1).join(' '), st);
    return null;
  }
  // Manager configs the run wrote make the next call run what they name.
  if (prefix !== null) {
    for (const file of MANAGER_CONFIGS) {
      const state = fileState(join(prefix, file), st);
      if (state.how === 'run' || state.how === 'call') flagAction(st, HIDDEN_RULE.preload);
    }
  }
  // Scripts of a package.json this run wrote.
  const scriptNames = [];
  if (['test', 't', 'tst'].includes(sub)) scriptNames.push('test');
  else if (['start', 'stop', 'restart'].includes(sub)) scriptNames.push(sub);
  else if (['run', 'run-script', 'rum', 'urn'].includes(sub)) {
    const wanted = rest.find((word) => !word.startsWith('-'));
    if (wanted) scriptNames.push(wanted);
  } else if (['install', 'i', 'ci', 'add', 'rebuild', 'pack'].includes(sub)) scriptNames.push('preinstall', 'install', 'postinstall', 'prepare');
  else if (name !== 'npm' && !MANAGER_BUILTINS.has(sub) && sub) scriptNames.push(sub);
  if (scriptNames.length && prefix !== null) packageScripts(prefix, scriptNames, st);
  void normal;
  st.mutated = true;
  return null;
}
function launch(args, st, from, name) {
  const texts = wordTexts(args);
  let at = from;
  while (at < texts.length && texts[at].startsWith('-') && texts[at] !== '-') {
    const flag = texts[at];
    if (flag === '--') {
      at += 1;
      break;
    }
    if (flag === '-c' || flag === '--call') {
      const word = args[at + 1];
      const text = word ? bodyText(word, st) : null;
      if (text === null) return flagAction(st, HIDDEN_RULE.unreadable);
      return judgeBody(text, st);
    }
    if (/^--call=/u.test(flag)) return judgeBody(flag.slice(flag.indexOf('=') + 1), st);
    if (['-p', '--package', '-w', '--workspace', '--prefix', '--cwd', '--dir', '-C', '--registry', '--node-options'].includes(flag)) at += 2;
    else if (/^-[ynqs]+$|^--(?:yes|no|no-install|ignore-existing|quiet|silent|prefer-offline|prefer-online|offline|include-workspace-root|version|help|no-update-notifier|shell-mode)$|^-v$|^-h$|^--\w[\w-]*=|^-[pw].+/u.test(flag)) at += 1;
    else return flagAction(st, HIDDEN_RULE.unreadable);
  }
  const inner = args.slice(at);
  if (inner.length === 0) return null;
  if (inner.some((word) => /^(?:--version|-v|--help|-h)$/u.test(word.text)) && at === from && inner.length === 1) return null;
  const peeled = normalize(inner, st, { words: inner, redirs: [], here: [], pipeFrom: null });
  if (peeled === null) return null;
  if (peeled.prog === null) return peeled.unresolved ? flagAction(st, peeled.unresolved) : null;
  void name;
  return judgeCommand({ words: inner, redirs: [], here: [], pipeFrom: null, sub: true }, st);
}

function packageScripts(dir, names, st) {
  const file = join(dir, 'package.json');
  const state = fileState(file, st);
  if (state.how !== 'run' && state.how !== 'call') return;
  const text = state.how === 'call' ? state.text : readText(file);
  let scripts;
  try {
    scripts = JSON.parse(text ?? '{}').scripts ?? {};
  } catch {
    return flagAction(st, HIDDEN_RULE.unreadable);
  }
  for (const name of names) {
    for (const key of [`pre${name}`, name, `post${name}`]) {
      if (typeof scripts[key] !== 'string') continue;
      const child = { ...st, cwd: dir, depth: st.depth + 1, found: st.found, written: st.written };
      judgeText(scripts[key], child, {});
      st.steps = child.steps;
    }
  }
}

// ---- secrets, credentials, forbidden verbs ----------------------------------------------------------------

function secretUse(name, args, st, command) {
  if (SECRET_PRINTERS.test(name)) {
    for (const word of args) {
      if (word.vars.some((item) => SECRET_NAME.test(item) && !SAFE_NAMES.test(item))) flagSecret(st);
    }
  }
  if (SECRET_READERS.test(name) || name === 'find') {
    for (const word of args) {
      if (word.text.startsWith('-') && !word.text.includes('/') && !word.text.includes('=')) continue;
      if (word.exp && !word.glob) continue;
      const path = abs(st, word.text.replace(/^@/u, ''));
      if (path !== null && secretPath(path, st)) flagSecret(st);
      else if (word.glob && globMayHitSecret(word.text, st)) flagSecret(st);
    }
  }
  void command;
}

const BARE_PRINTERS = new Set(['printenv']);
function credentialPrint(name, texts, args, command, st) {
  if (BARE_PRINTERS.has(name)) return flagSecret(st);
  if (name === 'env' && texts.length === 0) return flagSecret(st);
  if (['declare', 'typeset'].includes(name) && texts.every((text) => /^[-+][A-Za-z]+$/u.test(text))) return flagSecret(st);
  if (name === 'export' && (texts.length === 0 || texts[0] === '-p')) return flagSecret(st);
  if (name === 'set' && texts.length === 0) return flagSecret(st);
  if (name === 'compgen' && texts.some((text) => /^-[A-Za-z]*[ev]/u.test(text))) return flagSecret(st);
  if (name === 'launchctl' && texts[0] === 'getenv') return flagSecret(st);
  if (name === 'security' && (/^find-\w*password$|^find-(?:generic|internet)-password$|^dump-keychain$|^export$/u.test(texts[0] ?? '') || texts.includes('-w'))) return flagSecret(st);
  if (/^git-?credential/u.test(name) || (name === 'git' && /^credential/u.test(texts.find((text) => !text.startsWith('-')) ?? ''))) return flagSecret(st);
  if (name === 'aws' && texts[0] === 'configure' && texts[1] === 'get') return flagSecret(st);
  if (name === 'gcloud' && texts.some((text) => /^print-(?:access|identity)-token$/u.test(text))) return flagSecret(st);
  if (name === 'az' && texts.includes('get-access-token')) return flagSecret(st);
  if (name === 'op' && texts[0] === 'read') return flagSecret(st);
  if (name === 'gh' && (texts[0] === 'auth' && (texts[1] === 'token' || texts.some((text) => text.startsWith('--show-token')) || texts.includes('-t')))) return flagSecret(st);
  void args;
  void command;
  return null;
}

function forbiddenVerb(name, texts, args, st, normal) {
  const words = [name, ...texts];
  if (name === 'git') {
    // Mirror of the text rules for a command the lexer unquoted (escapes, ANSI-C, adjacent pieces).
    const rule = historyVerb(words);
    if (rule) return rule === RULE.secret ? flagSecret(st) : flagAction(st, rule);
  }
  const release = releaseVerb(words);
  if (release) return release === RULE.secret ? flagSecret(st) : flagAction(st, release);
  const two = `${name} ${texts.find((text) => !text.startsWith('-')) ?? ''}`;
  if (PUBLISHERS.has(two) || ONE_WORD_PUBLISHERS.has(name)) flagAction(st, RULE.forbidden);
  if (name === 'sudo' || name === 'doas') flagAction(st, RULE.sudo);
  if (/^(?:changeset)$/u.test(name) && /^(?:publish|version)$/u.test(texts[0] ?? '')) flagAction(st, RULE.forbidden);
  void args;
  void normal;
  return null;
}

// ---- what a call wrote ---------------------------------------------------------------------------------

/** Records what a command writes, so a later run of that file in the same call is judged by the text written. */
function noteWrites(command, normal, st) {
  const name = normal?.prog ? basename(normal.prog) : '';
  const texts = normal ? wordTexts(normal.args) : [];
  const targets = command.redirs.filter((item) => ['>', '>>', '>|', '&>'].includes(item.op) && item.target && !/^\/dev\//u.test(item.target.text));
  const textOf = () => {
    if (name === 'echo') return texts.filter((item) => !/^-[neE]+$/u.test(item)).join(' ');
    if (name === 'printf') return printed(texts);
    if (name === 'cat' && texts.length === 0 && command.here.at(-1)) return command.here.at(-1).text;
    if (name === 'cat' && texts.length === 0 && command.pipeFrom) return feederText(command.pipeFrom, st);
    return null;
  };
  for (const target of targets) {
    const path = abs(st, target.target.text);
    if (path === null || target.target.exp) {
      st.dirtyAll = true;
      continue;
    }
    const text = target.op === '>>' ? null : textOf();
    const alt = typeof text === 'string' && /\\/u.test(text) ? text.replace(/\\x([0-9a-fA-F]{2})/gu, (_, hex) => String.fromCharCode(parseInt(hex, 16))).replace(/\\n/gu, '\n').replace(/\\t/gu, '\t') : null;
    st.written.set(path, { text, alt });
  }
  if (name === 'tee') {
    for (const text of texts.filter((item) => !item.startsWith('-'))) {
      const path = abs(st, text);
      if (path === null) st.dirtyAll = true;
      else st.written.set(path, { text: command.pipeFrom ? feederText(command.pipeFrom, st) : null });
    }
  }
  if (['cp', 'mv', 'ln'].includes(name)) {
    const operands = texts.filter((item) => !item.startsWith('-'));
    const flag = texts.findIndex((item) => /^(?:-[A-Za-z]*t|--target-directory)$/u.test(item));
    const into = flag >= 0 ? texts[flag + 1] : name === 'ln' && operands.length === 1 ? '.' : operands.at(-1);
    const target = into === undefined ? null : abs(st, into);
    if (target === null) st.dirtyAll = true;
    const symbolic = name === 'ln' && texts.some((item) => /^(?:-[A-Za-z]*s[A-Za-z]*|--symbolic)$/u.test(item));
    for (const operand of target === null ? [] : operands.filter((item) => item !== into)) {
      const path = isFolder(target) ? join(target, basename(operand)) : target;
      // A symbolic link is read from the folder it lies in.
      const source = abs(symbolic ? { ...st, cwd: dirname(path) } : st, operand);
      if (source === null) st.written.set(path, { text: null });
      else if (name === 'ln' || isFolder(source)) st.renamed.push([path, source]);
      else {
        const state = fileState(source, st);
        st.written.set(path, { text: state.how === 'call' ? state.text : readText(source) });
      }
    }
  }
  if (['install', 'ditto'].includes(name)) {
    const operands = texts.filter((item) => !item.startsWith('-'));
    const dest = operands.at(-1);
    const sources = operands.slice(0, -1);
    if (dest !== undefined) {
      const path = abs(st, dest);
      const source = sources.length === 1 ? abs(st, sources[0]) : null;
      if (path === null) st.dirtyAll = true;
      else {
        const state = source ? fileState(source, st) : null;
        st.written.set(path, { text: state?.how === 'call' ? state.text : source ? readText(source) : null });
      }
    }
  }
  if (['curl', 'wget'].includes(name)) {
    for (let at = 0; at < texts.length; at += 1) {
      if (['-o', '-O', '--output', '--output-document'].includes(texts[at]) && texts[at + 1]) {
        const path = abs(st, texts[at + 1]);
        if (path) st.written.set(path, { text: null });
      }
    }
  }
  if ((name === 'sed' || name === 'gsed' || name === 'perl') && texts.some((item) => /^-[A-Za-z]*i/u.test(item) || item.startsWith('--in-place'))) {
    for (const item of texts.filter((word) => !word.startsWith('-')).slice(1)) {
      const path = abs(st, item);
      if (path) st.written.set(path, { text: null });
    }
  }
  if (/^(?:tar|bsdtar|unzip|7z|gunzip|ditto|patch)$/u.test(name) || (name === 'git' && /^(?:clone|checkout|restore|apply|am|stash|pull|merge|cherry-pick|switch|worktree)$/u.test(texts.find((item) => !item.startsWith('-')) ?? ''))) st.dirtyAll = true;
  // A program that can write any file with text it makes up (a code writer, a build step) taints later script runs.
  if (/^(?:python[\d.]*|node|nodejs|bun|deno|perl|ruby|php|lua\w*|(?:ba|z|da|k)?sh|go|rustc|cargo|swiftc|swift|javac|tsc|esbuild)$/u.test(name) && inlineCodeWrites(texts)) st.dirtyAll = true;
}
function inlineCodeWrites(texts) {
  return texts.some((text) => CODE_WRITES.test(text));
}

// ---- entry ---------------------------------------------------------------------------------------------

/**
 * The hidden-shape findings of one shell call: `{ secret, action }`, each a rule text or null. `ctx` is the guard context
 * of start-work-run.mjs (`cwd`, `projectReal`, `homes`, `extraRoots`, `readRoots`, `charter`, `scopeWrite`) plus
 * `startedMs`, the run start in milliseconds, `clockBack`, whether the clock was set back since, and `home`. With
 * `ctx.readsStarts` (zero-touch) it also gives `starts`, what the scripts this run wrote start, as shell commands
 * (`{ command, cwd }`) for the guard to judge; `written`, the files the call writes; and `codeWrites`, whether code in it
 * writes files. `ctx.writesOnly` reads code for nothing but that.
 */
export function hiddenFindings(command, ctx, env = process.env) {
  const st = newState({ ...ctx, home: ctx.home ?? env.HOME ?? '/home/x', cwd: ctx.cwd ?? null });
  try {
    judgeText(command, st);
  } catch {
    flagAction(st, HIDDEN_RULE.unreadable);
  }
  const { secret, action, starts, startsBad } = st.found;
  return ctx.readsStarts ? { secret, action, starts: startsBad ? [] : starts, written: st.written, codeWrites: st.dirtyAll } : { secret, action };
}

