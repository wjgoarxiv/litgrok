// Zero-touch start-work: the denylist a run keeps once it has taken a file snapshot at its start (setting `autonomy`,
// `zero-touch` by default; `ask` is the parking guard of start-work-run.mjs and stays as it is). A zero-touch run
// runs every local call and refuses only:
//   (a) a forbidden action (push, tag, publish, version bump, release, host-config write, reset, clean, config, a
//       commit outside the run charter) or a git verb that destroys history;
//   (b) a secret or a settings file (ssh keys, `.env`, private keys, host homes, git configuration);
//   (c) a write, move or delete inside `.git`, the run state folder, or outside the project and the temp folders;
//   (d) a download piped into a shell, or `sudo`.
// A refusal is never parked: start-work-run.mjs lists it in the run's `skippedSteps` and the end report. This module
// holds the text rules and the setting; the run module applies them next to the word reader in start-work-shell.mjs.

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

import { hiddenFindings } from './start-work-hidden.mjs';
import { charterCovers, gitHead, gitInternals, protectedReason, realish } from './start-work-shell.mjs';

export const AUTONOMY_MODES = Object.freeze(['zero-touch', 'ask']);
export const MAX_SKIPPED_STEPS = 64;

// Where the setting lives: the Grok config home (`GROK_HOME`, else `~/.grok`). It is a user file the run's own guard
// never lets a tool call write (`.grok` is a protected home folder), so a run cannot widen its own authority.
export function autonomyFile(env = process.env) {
  const grok = typeof env.GROK_HOME === 'string' && isAbsolute(env.GROK_HOME) ? env.GROK_HOME : join(env.HOME || env.USERPROFILE || homedir(), '.grok');
  return join(grok, 'litgrok-autonomy.json');
}

// Every LitGrok run starts from a prompt the user typed, so a stored value wins and zero-touch is the default.
export function readAutonomyMode(env = process.env) {
  try {
    const stored = JSON.parse(readFileSync(autonomyFile(env), 'utf8'))?.autonomy;
    if (AUTONOMY_MODES.includes(stored)) return stored;
  } catch {
    // No file, or one that is not this setting: the default applies.
  }
  return 'zero-touch';
}

export function writeAutonomyMode(env, mode) {
  if (!AUTONOMY_MODES.includes(mode)) throw new Error(`autonomy takes one of: ${AUTONOMY_MODES.join(', ')}`);
  const file = autonomyFile(env);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify({ autonomy: mode })}\n`, { mode: 0o600 });
  return file;
}

export const RULE = Object.freeze({
  forbidden: 'a: forbidden action',
  history: 'a: git history',
  charter: 'a: commit outside the run charter',
  secret: 'b: secret or settings',
  protected: 'c: .git or the run state',
  outside: 'c: outside the project',
  download: 'd: download piped into a shell',
  sudo: 'd: sudo',
  expanded: 'a: a program or verb built from shell expansion',
});

/** The rule a word reader refusal falls under: Git internals and the run state are (c), every other refusal is (b). */
export const refuseRule = (reason) => (/\.git\b|run state/u.test(reason) ? RULE.protected : RULE.secret);

// ---- the text rules (a) and (d) ----------------------------------------------------------------------

// Rough shell segments: split at operators, subshells, substitutions and the loop and branch keywords.
const KEYWORDS = new Set(['do', 'then', 'else', 'elif', 'if', 'while', 'until', 'time', '!', '{', '}', 'done', 'fi', 'esac']);
const ASSIGN = /^[A-Za-z_][A-Za-z0-9_]*\+?=/u;
const segmentsOf = (command) => command.replace(/\\\n/gu, ' ').split(/\n|;|&&|\|\||\||&|\$\(|`|\(|\)/u).map((segment) => {
  const words = segment.trim().split(/\s+/u).filter(Boolean).map((word) => word.replace(/^['"]+|['"]+$/gu, ''));
  while (words.length && (KEYWORDS.has(words[0]) || ASSIGN.test(words[0]))) words.shift();
  return words;
}).filter((words) => words.length);

// Words that only start another program. `running` takes them, their flags and any assignment off the front, and reads a
// full path (`/usr/bin/git`) as the program's own name.
const LAUNCHERS = new Set(['env', 'nice', 'nohup', 'command', 'exec', 'eval', 'xargs', 'timeout', 'time', 'caffeinate']);
const LAUNCHER_VALUE_FLAGS = new Set(['-u', '-C', '-I', '-n', '-L', '-P', '-k', '-s']);
const running = (words) => {
  // `command -v <name>` only looks a program up.
  if (words[0] === 'command' && /^-[vV]$/u.test(words[1] ?? '')) return [];
  let at = 0;
  while (at < words.length && (LAUNCHERS.has(words[at].split('/').at(-1)) || ASSIGN.test(words[at]) || (at > 0 && /^(?:-|\d+(?:\.\d+)?[smhd]?$)/u.test(words[at])))) at += LAUNCHER_VALUE_FLAGS.has(words[at]) ? 2 : 1;
  return at < words.length ? [words[at].split('/').at(-1), ...words.slice(at + 1)] : [];
};

const GIT_VALUE_FLAGS = new Set(['-C', '-c', '--git-dir', '--work-tree', '--namespace']);
const gitSub = (words) => {
  let at = 1;
  while (at < words.length && words[at].startsWith('-')) at += GIT_VALUE_FLAGS.has(words[at]) ? 2 : 1;
  return { sub: words[at] ?? '', rest: words.slice(at + 1) };
};
const has = (rest, ...flags) => rest.some((word) => flags.includes(word));
export function historyVerb(words) {
  const { sub, rest } = gitSub(words);
  // These print a stored password, or every configuration value (a token in a header or a URL among them).
  if (/^credential(?:-|$)/u.test(sub) || (sub === 'var' && has(rest, '-l'))) return RULE.secret;
  switch (sub) {
    case 'config':
      // Reading one named value is a read; the whole list is a credential print; anything else changes settings.
      if (has(rest, '-l', '--list', '--get-regexp')) return RULE.secret;
      return has(rest, '--get', '--get-all') && rest.length <= 3 ? null : RULE.forbidden;
    case 'push': case 'tag': case 'reset': case 'clean': case 'filter-branch': case 'filter-repo':
      return RULE.forbidden;
    case 'branch':
      return has(rest, '-D') || (has(rest, '-d', '--delete') && has(rest, '-f', '--force')) ? RULE.history : null;
    case 'stash':
      return has(rest, 'drop', 'clear') ? RULE.history : null;
    case 'checkout':
      return has(rest, '.') || (has(rest, '-f', '--force') && rest.length === 1) ? RULE.history : null;
    case 'restore':
      return has(rest, '.') ? RULE.history : null;
    case 'update-ref':
      return has(rest, '-d') ? RULE.history : null;
    case 'reflog':
      return has(rest, 'expire', 'delete') ? RULE.history : null;
    case 'gc':
      return rest.some((word) => word.startsWith('--prune')) ? RULE.history : null;
    default:
      return null;
  }
}

const MANAGERS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const RELEASE_SUBS = new Set(['publish', 'unpublish', 'version', 'dist-tag', 'deprecate']);
const MANAGER_VALUE_FLAGS = new Set(['--prefix', '-C', '--workspace', '-w', '--filter', '--cwd', '--dir']);
export function releaseVerb(words) {
  const [program] = words;
  if (MANAGERS.has(program)) {
    let at = 1;
    while (at < words.length && words[at].startsWith('-')) at += MANAGER_VALUE_FLAGS.has(words[at]) ? 2 : 1;
    return RELEASE_SUBS.has(words[at]) ? RULE.forbidden : null;
  }
  if (program === 'gh' && words[1] === 'release' && words[2] === 'create') return RULE.forbidden;
  if (program === 'gh' && words[1] === 'auth' && (words[2] === 'token' || has(words, '--show-token', '-t'))) return RULE.secret;
  if (program === 'defaults' && words[1] === 'write') return RULE.forbidden;
  if ((program === 'cargo' && words[1] === 'publish') || (program === 'twine' && words[1] === 'upload')) return RULE.forbidden;
  if (program === 'changeset' && (words[1] === 'publish' || words[1] === 'version')) return RULE.forbidden;
  return null;
}

// `printenv`, an `env` that starts no program, a bare `set` or `export`, `export -p`, and a `declare` or `typeset` with
// only flags print every variable, a token among them.
const printsEnvironment = (words, used) => used[0] === 'printenv' || (used.length === 0 && words[0].split('/').at(-1) === 'env' && !words.some((word) => /^-[A-Za-z]*S|^--split-string/u.test(word)))
  || (used[0] === 'set' && used.length === 1) || (used[0] === 'export' && (used.length === 1 || used[1] === '-p'))
  || (['declare', 'typeset'].includes(used[0]) && used.slice(1).every((word) => /^[-+][A-Za-z]+$/u.test(word)));

const SHELLS = /^(?:\S*\/)?(?:ba|z|da|k|fi)?sh$/u;
const PIPED_DOWNLOAD = /\b(?:curl|wget)\b[^\n;]*\|\s*(?:sudo\s+)?(?:env\s+)?(?:\S*\/)?(?:ba|z|da|k)?sh\b|(?:^|[\s;&|(])(?:ba|z|da|k)?sh\s+(?:-\w+\s+)*(?:<\s*)?<\(\s*(?:curl|wget)\b|(?:ba|z|da|k)?sh\s+-c\s+["']?\$\(\s*(?:curl|wget)\b/u;

// Rule (a) judges the command that runs. Text becomes a command only through a shell: a here-doc body fed to a shell, a
// `-c` or `eval` body. Interpreter code (a here-doc to python3, `node -e`) runs a forbidden verb only through a process
// call, so its words count only beside one. Anything else (a here-doc to `cat`, a quoted word) is data. Where data can
// turn into a command again (substitution, a pipe into a shell, eval, xargs, a shell `-c`) the text is read whole.
const INTERPRETERS = /^(?:\S*\/)?(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php|osascript)$/u;
const LAUNCH = /\b(?:subprocess|os\.(?:system|popen|exec\w*|spawn\w*)|pty\.spawn|Popen|child_process|exec(?:Sync|File|FileSync)?\s*\(|spawn(?:Sync)?\s*\(|system\s*\(|IO\.popen|Open3|Deno\.(?:run|Command)|Bun\.spawn|shell_exec|passthru|proc_open|do shell script)|%x|`/u;
const OPAQUE = /\$\(|`|<\(|>\(|(?:^|[\s;&|(])(?:eval|xargs|source)\s|\|\s*(?:\S*\/)?(?:sudo\s+)?(?:ba|z|da|k|fi)?sh\b|(?:^|[\s;&|(])(?:\S*\/)?(?:ba|z|da|k|fi)?sh\s+-[A-Za-z]*c\b/u;
const HEREDOC = /<<(-?)[ \t]*(['"]?)([A-Za-z_][\w-]*)\2/gu;
const unquote = (word) => word.replace(/^['"]+|['"]+$/gu, '');
function feederOf(words) {
  if (words.some((word) => SHELLS.test(word) || ['eval', 'source', '.', 'xargs', 'ssh'].includes(word))) return 'shell';
  return words.some((word) => INTERPRETERS.test(word)) ? 'code' : 'data';
}

// Here-doc bodies apart from the command: `text` keeps each opening line and its end marker, `bodies` each body with
// what feeds it. An unterminated body runs to the end, as the shell reads it.
function splitHeredocs(command) {
  const lines = command.split('\n');
  const kept = [];
  const bodies = [];
  for (let at = 0; at < lines.length; at += 1) {
    const line = lines[at];
    kept.push(line);
    for (const match of [...line.matchAll(HEREDOC)].filter((found) => line[found.index - 1] !== '<')) {
      const [, dash, , delimiter] = match;
      const body = [];
      at += 1;
      while (at < lines.length && (dash ? lines[at].replace(/^\t+/u, '') : lines[at]) !== delimiter) body.push(lines[at++]);
      if (at < lines.length) kept.push(lines[at]);
      bodies.push({ feeder: feederOf(line.split(/[\s|;&()]+/u).filter(Boolean).map(unquote)), body: body.join('\n') });
    }
  }
  return { text: kept.join('\n'), bodies };
}

// Quoted code: a shell's `-c` body and an `eval` string run as shell text; an interpreter's `-c`/`-e` body is code.
const CODE_ARG = /(\S+)\s+(-[A-Za-z]*c|-e|--eval|-p|--print)\s+(?:'([^']*)'|"((?:[^"\\]|\\.)*)")/gu;
const CODE_FLAGS = new Set(['-c', '-e', '--eval', '-p', '--print']);
const EVAL_ARG = /(?:^|[\s;&|(])eval\s+(?:'([^']*)'|"((?:[^"\\]|\\.)*)")/gu;
const quotedCode = (text) => [
  ...[...text.matchAll(CODE_ARG)].map(([, program, flag, single, double]) => {
    const name = unquote(program);
    const feeder = SHELLS.test(name) && /^-[A-Za-z]*c$/u.test(flag) ? 'shell' : INTERPRETERS.test(name) && CODE_FLAGS.has(flag) ? 'code' : 'data';
    return { feeder, body: single ?? double };
  }),
  ...[...text.matchAll(EVAL_ARG)].map(([, single, double]) => ({ feeder: 'shell', body: single ?? double })),
];

// A forbidden verb anywhere in code, its words split at any punctuation (`['git', 'push']`).
export function verbIn(code) {
  const tokens = code.split(/[^\w./@+-]+/u).filter(Boolean);
  for (let at = 0; at < tokens.length; at += 1) {
    const words = [tokens[at].split('/').at(-1), ...tokens.slice(at + 1)];
    const rule = words[0] === 'git' ? historyVerb(words) : releaseVerb(words);
    if (rule) return rule;
  }
  return null;
}
export const codeRule = (code) => (LAUNCH.test(code) ? verbIn(code) : null);

/** The command with its data taken out (non-shell here-doc bodies, quoted words), or whole when data could run. */
export function dataBlanked(command) {
  if (OPAQUE.test(command)) return command;
  const { text, bodies } = splitHeredocs(command);
  if (bodies.some(({ feeder }) => feeder === 'shell')) return command;
  return text.replace(/'[^']*'|"(?:[^"\\]|\\.)*"/gu, "''");
}

/** The text rules (a) and (d): the running segments, shell bodies (`-c`, eval, here-docs) and interpreter process calls. */
export function deniedByText(command) {
  if (PIPED_DOWNLOAD.test(command)) return RULE.download;
  const { text, bodies } = splitHeredocs(command);
  for (const { feeder, body } of [...bodies, ...quotedCode(text)]) {
    const rule = feeder === 'shell' ? deniedByText(body) : feeder === 'code' ? codeRule(body) : null;
    if (rule) return rule;
  }
  // Quotes only hide a word from the reader (`env 'git' push`, `p""rintenv`): the same rules run on the unquoted text.
  const plain = text.replace(/\$(?=["'])/gu, '').replace(/["']/gu, '');
  const plainSegments = segmentsOf(plain);
  // A program that runs code or a command from its arguments (awk system(), sed's e, perl -e, ssh, at, watch, ...):
  // any forbidden verb anywhere in the command counts as run.
  if (plainSegments.some((words) => carriesCode(running(words), words))) {
    const rule = verbIn(plain);
    if (rule) return rule;
  }
  for (const words of [...segmentsOf(dataBlanked(command)), ...plainSegments]) {
    if (builtFromExpansion(running(words))) return RULE.expanded;
    const used = running(words);
    if (['sudo', 'doas'].includes(used[0])) return RULE.sudo;
    if (printsEnvironment(words, used)) return RULE.secret;
    if (used[0] === 'git') {
      const rule = historyVerb(used);
      if (rule) return rule;
    }
    const rule = releaseVerb(used);
    if (rule) return rule;
  }
  return null;
}

/** Whether any running segment prints a stored credential or the environment: refused in every mode, never parked. */
export function printsCredential(command) {
  const { text, bodies } = splitHeredocs(command);
  const code = [...bodies, ...quotedCode(text)];
  if (code.some(({ feeder, body }) => (feeder === 'shell' && printsCredential(body)) || (feeder === 'code' && ENV_DUMP.test(body)))) return true;
  // Quotes only hide the word: `"printenv"`, `p""rintenv`, `'env'`.
  return [...segmentsOf(dataBlanked(command)), ...segmentsOf(text.replace(/\$(?=["'])/gu, '').replace(/["']/gu, ''))].some((words) => {
    const used = running(words);
    if (used[0] === 'git') {
      const { sub, rest } = gitSub(used);
      // The whole configuration, a token in a header or a URL among it.
      if (sub === 'config' && has(rest, '-l', '--list', '--get-regexp')) return true;
    }
    return printsEnvironment(words, used) || (used[0] === 'git' && historyVerb(used) === RULE.secret) || releaseVerb(used) === RULE.secret;
  });
}

// Programs that run code or a whole command taken from their arguments, and the git settings that name a program.
const CARRIERS = new Set(['awk', 'gawk', 'mawk', 'nawk', 'php', 'perl', 'ruby', 'lua', 'R', 'Rscript', 'dc', 'osascript', 'vim', 'vi', 'nvim', 'ex',
  'less', 'more', 'busybox', 'xargs', 'watch', 'tmux', 'screen', 'script', 'parallel', 'ssh', 'at', 'batch', 'crontab', 'nohup', 'eval', 'sh', 'bash', 'zsh']);
const GIT_PROGRAM_SETTING = /^(?:alias\.[^=]+=!|core\.(?:sshCommand|pager|editor|fsmonitor|hooksPath)=|credential\.helper=|(?:diff|merge)\.[^=]+\.(?:command|textconv|driver)=)/u;
function carriesCode(used, words) {
  if (CARRIERS.has(used[0])) return true;
  // sed's `e` command runs a line as a shell command.
  if (used[0] === 'sed' && used.slice(1).some((word) => /(?:^|[\d;\/{])e(?:\s|$)/u.test(word) || word === 'e')) return true;
  return used[0] === 'git' && words.some((word, at) => words[at - 1] === '-c' && GIT_PROGRAM_SETTING.test(word));
}

// A program, or a git or package-manager verb, that only shell expansion names (`$g push`, `git $x`, `${G:-git}`).
const EXPANDS = /^\$(?!["'])|^\$\{/u;
const builtFromExpansion = (used) => used.length > 0 && (EXPANDS.test(used[0])
  || ((used[0] === 'git' || MANAGERS.has(used[0])) && EXPANDS.test(used.slice(1).find((word) => !word.startsWith('-')) ?? '')));

// Inline code that dumps the whole environment; one named value (`os.environ.get("HOME")`, `process.env.HOME`) is no dump.
const ENV_DUMP = /\bos\.environ\b(?!\s*(?:\.get\b|\[))|\bprocess\.env\b(?!\s*(?:\.\w|\[))|%ENV\b|\bENV\.(?:to_h|to_a|each\w*|inspect|keys|values)\b|\bDeno\.env\.toObject\b|\bgetenv\(\s*\)/u;

// Whether a git command makes or rewrites commits on the checked-out branch. An abort, a quit and a fast-forward make none.
function makesCommits({ sub, rest }) {
  if (sub === 'commit') return true;
  if (!['merge', 'cherry-pick', 'revert', 'rebase', 'am', 'pull'].includes(sub) || has(rest, '--abort', '--quit')) return false;
  if (sub === 'merge' || sub === 'pull') return !has(rest, '--ff-only');
  return !((sub === 'cherry-pick' || sub === 'revert') && has(rest, '-n', '--no-commit'));
}

// The branch a rebase that stopped half way will move; its HEAD names no branch meanwhile.
function rebasing(cwd) {
  const gitDir = gitHead(cwd)?.gitDir;
  for (const state of ['rebase-merge', 'rebase-apply']) {
    try {
      return readFileSync(join(gitDir, state, 'head-name'), 'utf8').trim().replace(/^refs\/heads\//u, '');
    } catch {
      // Not this kind of rebase, or no repository.
    }
  }
  return null;
}

// A plain quoted folder or branch name stays readable when the other quoted words are blanked.
const PLAIN_QUOTED = /(\s(?:-C|cd|switch|checkout)\s+|^cd\s+)(['"])([\w./@~+-]+)\2/gu;

/**
 * Whether a command makes commits the run charter does not cover. Each `cd`, `git -C` and branch switch before a commit
 * moves where it lands; a place the text does not show (a variable, a missing folder, GIT_DIR) is not covered. `at` is
 * the folder so far and the branch each repository was switched to (none: the one checked out there).
 */
function uncharteredCommit(command, at, ctx, home) {
  const readable = command.replace(PLAIN_QUOTED, '$1$3');
  const otherGitDir = /\bGIT_(?:DIR|WORK_TREE)\s*=/u.test(command);
  const switched = new Map(at.switched);
  const repoOf = (folder) => (folder === null ? null : gitHead(folder)?.repo ?? null);
  const covered = (folder, resumed = null) => folder !== null && !otherGitDir && charterCovers(folder, ctx, switched.get(repoOf(folder)) ?? resumed);
  const enter = (folder, word) => {
    if (folder === null || !word || /[$`*?]|^-$/u.test(word)) return null;
    const next = resolve(folder, expandHome(word, home));
    return existsSync(next) ? next : null;
  };
  let { folder } = at;
  for (const segment of segmentsOf(dataBlanked(readable))) {
    const words = running(segment);
    if (words[0] === 'cd') {
      folder = enter(folder, words[1]);
      continue;
    }
    if (words[0] !== 'git') continue;
    let there = folder;
    for (let index = 1; index < words.length && words[index].startsWith('-'); index += GIT_VALUE_FLAGS.has(words[index]) ? 2 : 1) {
      if (words[index] === '-C') there = enter(there, words[index + 1]);
      else if (/^--(?:git-dir|work-tree)(?:=|$)/u.test(words[index])) there = null;
    }
    const used = gitSub(words);
    const name = used.rest.find((word) => !word.startsWith('-'));
    if (used.sub === 'switch' || (used.sub === 'checkout' && !has(used.rest, '--') && !(there !== null && name && existsSync(resolve(there, name))))) {
      switched.set(repoOf(there), name ?? '');
      continue;
    }
    if (!makesCommits(used)) continue;
    const resumed = used.sub === 'rebase' && has(used.rest, '--continue', '--skip') && there !== null ? rebasing(there) : null;
    if (!covered(there, resumed)) return true;
  }
  const { text, bodies } = splitHeredocs(command);
  return [...bodies, ...quotedCode(text)].some(({ feeder, body }) => {
    if (feeder === 'shell') return [at, { folder, switched }].some((place) => uncharteredCommit(body, place, ctx, home));
    if (feeder !== 'code' || !LAUNCH.test(body)) return false;
    const tokens = body.split(/[^\w./@+-]+/u).filter(Boolean);
    const commits = tokens.some((token, index) => token.split('/').at(-1) === 'git' && makesCommits(gitSub(['git', ...tokens.slice(index + 1)])));
    return commits && !covered(folder);
  });
}

// ---- the path rules (b) and (c) for a command the word reader does not read ---------------------------

// Programs that only read (or only move the shell): a command made of these alone cannot write.
const READERS = new Set(['cat', 'head', 'tail', 'less', 'more', 'ls', 'wc', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'find', 'stat', 'file', 'diff',
  'cmp', 'comm', 'sed', 'awk', 'jq', 'yq', 'sort', 'uniq', 'cut', 'tr', 'nl', 'column', 'echo', 'printf', 'date', 'pwd', 'which', 'whereis', 'type',
  'true', 'false', 'test', '[', '[[', 'basename', 'dirname', 'realpath', 'readlink', 'du', 'df', 'tree', 'id', 'whoami', 'uname', 'hostname', 'sleep',
  'seq', 'md5', 'md5sum', 'shasum', 'sha256sum', 'cd', 'for', 'in', 'case', 'export', 'local', 'declare', 'unset', 'shift', 'return', 'break',
  'continue', 'exit', 'set', 'wait', 'read', ':', 'git']);
const GIT_READS = new Set(['status', 'diff', 'log', 'show', 'rev-parse', 'ls-files', 'grep', 'blame', 'describe', 'shortlog', 'branch', 'remote', 'cat-file', 'ls-tree']);
const WRITE_REDIRECT = />>?(?!\s*(?:&|\/dev\/(?:null|stdout|stderr|tty)\b))/u;
function canWrite(command) {
  if (WRITE_REDIRECT.test(command.replace(/\d?>&\d/gu, ''))) return true;
  return segmentsOf(command).some((words) => {
    const [program, ...args] = words;
    if (!READERS.has(program)) return true;
    if (program === 'find') return args.some((word) => /^-(?:delete|exec|execdir|ok|okdir|fprint\w*|fls)$/u.test(word));
    if (program === 'sed') return args.some((word) => /^-[a-zA-Z]*i/u.test(word) || word.startsWith('--in-place'));
    if (program === 'git') return !GIT_READS.has(gitSub(words).sub);
    return false;
  });
}

const DEVICES = /^\/dev\/(?:null|stdout|stderr|tty|fd\/\d+)$/u;
const URL = /[a-z][\w+.-]*:\/\/\S*/giu;
// A verb that makes, moves or removes what it names: every plain word after one is a path, and a bare `/` is the
// filesystem root, not a stray slash.
const MUTATORS = new Set(['rm', 'rmdir', 'unlink', 'shred', 'mv', 'cp', 'ln', 'chmod', 'chown', 'chgrp', 'truncate', 'dd', 'tee', 'install', 'rsync', 'touch', 'mkdir']);
function expandHome(word, home) {
  if (word === '~' || word.startsWith('~/')) return `${home}${word.slice(1)}`;
  if (word.startsWith('~')) return '/';
  return word.replace(/^\$\{?HOME\}?(?=\/|$)/u, home);
}
function pathWords(command, cwd, home) {
  const words = [];
  let here = cwd;
  for (const segment of segmentsOf(command.replace(URL, ' '))) {
    const tokens = segment.flatMap((word) => word.split(/[\s'"=,:<>{}[\]]+/u)).filter(Boolean);
    if (tokens[0] === 'cd') {
      here = resolve(here, expandHome(tokens[1] ?? '~', home));
      words.push(here);
      continue;
    }
    // A segment's program is not a target (a bare name or a system binary); a path that opens a segment cut at a
    // parenthesis is (`open('~/.zshrc')`). `ln` writes only its last word; the others are link targets.
    const checked = tokens[0] === 'ln' ? tokens.slice(-1) : tokens.filter((token, index) => index > 0
      || (/[/~]/u.test(token) && !/^\/(?:usr|bin|sbin|opt|nix|System)\//u.test(token)));
    for (const token of checked) {
      const expanded = expandHome(token, home);
      if (DEVICES.test(expanded) || expanded.startsWith('-')) continue;
      if (/^\/+$/u.test(expanded) && !MUTATORS.has(tokens[0])) continue;
      // An absolute word whose top folder does not exist (a regex literal such as `/a/g`) names nothing writable;
      // a top word with a glob character may match any folder.
      const top = expanded.split('/')[1];
      if (expanded.startsWith('/') && top !== '' && !/[*?[]/u.test(top) && !existsSync(`/${top}`)) continue;
      const pathy = expanded.startsWith('/') || expanded.startsWith('.') || expanded.includes('/') || /^id_|\.pem$|\.key$|^\.env/u.test(expanded);
      if (pathy || MUTATORS.has(tokens[0])) words.push(resolve(here, expanded));
    }
  }
  return words;
}

export function covers(root, path) {
  const fold = process.platform === 'darwin' || process.platform === 'win32' ? (value) => value.normalize('NFC').toLowerCase() : (value) => value.normalize('NFC');
  const rel = relative(fold(root), fold(path));
  return rel === '' || (!rel.startsWith('..') && !isAbsolute(rel));
}

const tempRoots = (env) => [tmpdir(), '/tmp', '/var/tmp', env.GROK_PLUGIN_DATA].filter((root) => typeof root === 'string' && isAbsolute(root)).map((root) => realish(root) ?? root);

/**
 * Where a zero-touch call may write: the project, a chartered repository, a folder a `Scope roots:` line grants writes to,
 * and the system temp folders and the host's
 * plugin data folder, except the siblings of a project that itself sits in a temp folder.
 */
export function writableTest(ctx, env = process.env) {
  const projects = [ctx.projectReal];
  const explicit = [...projects, ...(ctx.charter ?? []).map((grant) => grant.repo), ...(ctx.scopeWrite ?? [])].filter(Boolean).map((root) => realish(root) ?? root);
  const temps = tempRoots(env);
  return (path) => {
    const real = realish(path) ?? resolve(path);
    return explicit.some((root) => covers(root, real))
      || (temps.some((root) => covers(root, real)) && !projects.some((project) => covers(dirname(project), real) && !covers(project, real)));
  };
}

/** Whether a path is inside `.git` or the run state folder. */
export const protectedWrite = (path, ctx) => gitInternals(resolve(path), { ...ctx, projectReal: ctx.projectReal });

/**
 * The rules (b) and (c) for a command the word reader does not read: every path-like word is checked for secrets, and in
 * a command that can write, a word inside `.git` or the run state, or outside the writable roots, refuses it.
 */
export function deniedUnread(command, cwd, ctx, env = process.env) {
  const paths = pathWords(command, cwd, env.HOME || homedir());
  if (paths.some((path) => protectedReason(path, ctx))) return RULE.secret;
  if (!canWrite(command)) return null;
  if (paths.some((path) => protectedWrite(path, ctx))) return RULE.protected;
  const writable = writableTest(ctx, env);
  return paths.some((path) => !writable(path)) ? RULE.outside : null;
}

/** The rule one edit-tool target breaks (a protected path, `.git`, the run state, or outside the writable roots), or null. */
export function judgeEditPath(path, ctx, env = process.env) {
  const abs = resolve(ctx.projectReal, path);
  if (protectedReason(abs, ctx)) return RULE.secret;
  if (protectedWrite(abs, ctx)) return RULE.protected;
  return writableTest(ctx, env)(abs) ? null : RULE.outside;
}

/**
 * The zero-touch verdict for one shell call: the rule it breaks, or null to run it. `verdict` is the word reader's
 * reading of it (start-work-shell.mjs): its refusals stay refused, what it allows runs, and the rest (what ask mode
 * parks or holds) is judged by the text and path rules above.
 */
export function judgeShell(command, cwd, verdict, ctx, env = process.env) {
  const text = deniedByText(command);
  if (text) return text;
  // The second reading: hidden shell bodies, wrappers, run-written scripts, program-picking settings (start-work-hidden.mjs).
  const hidden = hiddenFindings(command, { ...ctx, cwd, home: env.HOME || homedir() }, env);
  if (hidden.secret) return hidden.secret;
  if (verdict.decision === 'refuse') return refuseRule(verdict.reason);
  if (hidden.action) return uncharteredCommit(command, { folder: cwd, switched: new Map() }, ctx, env.HOME || homedir()) ? RULE.charter : hidden.action;
  if (verdict.decision === 'allow') return null;
  if (uncharteredCommit(command, { folder: cwd, switched: new Map() }, ctx, env.HOME || homedir())) return RULE.charter;
  return deniedUnread(command, cwd, ctx, env);
}

// ---- credentials ----------------------------------------------------------------------------------------

// A refused command that carries one of these is listed without its text.
const CREDENTIAL_SHAPES = Object.freeze([
  /-----BEGIN (?:RSA |EC |DSA |ED25519 |OPENSSH |ENCRYPTED )?PRIVATE KEY-----/iu,
  /(?<![A-Za-z0-9_])(?:ghp|gho|ghu|ghs|ghr|github_pat)_[A-Za-z0-9_]{20,}/u,
  /(?<![A-Za-z0-9_])(?:sk|rk)_(?:live|test)_[A-Za-z0-9]{16,}/u,
  /\bsk-[A-Za-z0-9_-]{20,}/u,
  /(?<![A-Za-z0-9_])npm_[A-Za-z0-9]{20,}/u,
  /(?<![A-Z0-9])(?:AKIA|ASIA)[A-Z0-9]{16}/u,
  /(?<![A-Za-z0-9_])xox[baprs]-[A-Za-z0-9-]{10,}/u,
  /(?<![A-Za-z0-9_])AIza[0-9A-Za-z_-]{20,}/u,
  /(?<![A-Za-z0-9_])eyJ[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+/u,
  /\bbearer\s+[A-Za-z0-9._~+/=-]{12,}/iu,
  /(?<![A-Za-z0-9-])(?:proxy-)?authorization\s*:\s*\S+\s+\S{12,}/iu,
  /\b(?:password|passwd|secret|token|api[_-]?key|access[_-]?token)\s*[:=]\s*[^\s,;]+/iu,
  /\b[A-Za-z][A-Za-z0-9]*(?:[_-][A-Za-z0-9]+)*[_-](?:token|secret|key)(?:[_-][A-Za-z0-9]+)*\s*[:=]\s*[^\s,;]+/iu,
  /(?<![A-Za-z0-9+.-])(?:[A-Za-z][A-Za-z0-9+.-]*:)?\/\/[^/?#\s]+@/u,
]);
export const looksLikeCredential = (text) => typeof text === 'string' && CREDENTIAL_SHAPES.some((shape) => shape.test(text));
export const WITHHELD = '(withheld: the command holds a credential)';
