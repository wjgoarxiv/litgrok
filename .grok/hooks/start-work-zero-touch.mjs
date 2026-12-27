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

import { existsSync, mkdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { homedir, tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';

import { hiddenFindings, HIDDEN_RULE } from './start-work-hidden.mjs';
import { commandWords, inMadeFolder, markSpaces, plainForms, readCommand, unmarked, withSlashes } from './start-work-plain-forms.mjs';
import { charterCovers, classifyCommand, gitHead, gitInternals, protectedReason, realish } from './start-work-shell.mjs';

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
  uncovered: 'c: a folder the restore point leaves out',
  download: 'd: download piped into a shell',
  sudo: 'd: sudo',
  expanded: 'a: a program or verb built from shell expansion',
  written: 'a: a program a script this run wrote starts',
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
      if (has(rest, '--get', '--get-all')) {
        // One named key only, and not a credential-shaped one (a header value); a second word sets it.
        const keys = rest.filter((word) => !word.startsWith('-'));
        if (keys.some((key) => /extraheader|credential|password|passwd|secret|token|authorization|pushurl/iu.test(key))) return RULE.secret;
        return keys.length === 1 ? null : RULE.forbidden;
      }
      return RULE.forbidden;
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
const VERB_FIRST = new Set([...MANAGERS, 'gh', 'defaults', 'cargo', 'twine', 'changeset']);
export function verbIn(code) {
  const tokens = code.split(/[^\w./@+-]+/u).filter(Boolean);
  // A long script is read a stretch at a time, or the time grows with the square of its length.
  const reach = tokens.length > 4096 ? 512 : tokens.length;
  for (let at = 0; at < tokens.length; at += 1) {
    const first = tokens[at].split('/').at(-1);
    if (first !== 'git' && !VERB_FIRST.has(first)) continue;
    const words = [first, ...tokens.slice(at + 1, at + reach)];
    const rule = first === 'git' ? historyVerb(words) : releaseVerb(words);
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
  || ((used[0] === 'git' || MANAGERS.has(used[0])) && EXPANDS.test(used.slice(1).find((word) => !word.startsWith('-')) ?? ''))
  // The git subcommand itself may be built (`git -C lanes/a $p push`): its place is past the flags and their values.
  || (used[0] === 'git' && EXPANDS.test(used[used.length - gitSub(used).rest.length - 1] ?? '')));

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
const segmentWrites = (words) => {
  const [program, ...args] = words;
  if (!program) return false;
  if (!READERS.has(program)) return true;
  if (program === 'find') return args.some((word) => /^-(?:delete|exec|execdir|ok|okdir|fprint\w*|fls)$/u.test(word));
  if (program === 'sed') return args.some((word) => /^-[a-zA-Z]*i/u.test(word) || word.startsWith('--in-place'));
  if (program === 'git') return !GIT_READS.has(gitSub(words).sub);
  return false;
};
// A command that puts a folder of the run on PATH can start the run's own `ls`. The old PATH and folders no run writes to
// (the system's, a package manager's) leave the readers what they are.
const IN_QUOTES = /'[^']*'|"(?:[^"\\]|\\[\s\S])*"/gu;
const NEW_PATH = /(?:^|[\n;&|(){}`]|\b(?:do|then|else|elif|if|while|until|time|command|builtin)\s)[ \t]*(?:![ \t]+)?(?:(?:export|declare|local)\s(?:[^\n;&|]*\s)?|(?:\w+\+?=[^\s;&|]*[ \t]+)*)(?:PATH|path)(?:\[\w+\])?(\+?)=([^\s;&|()`]*)/gu;
const LOST_PATH = /(?:^|[\n;&|(){}`]|\b(?:do|then|else|elif|if|while|until|time|command|builtin)\s)[ \t]*(?:![ \t]+)?(?:(?:\w+\+?=[^\s;&|]*[ \t]+)*(?:read|unset)\s[^\n;&|]*\bPATH\b|(?:export|declare|local|read|unset)\s(?:[^\n;&|()`]*\s)?[$`]|for\s+PATH\b|set\s+-A\s+(?:PATH|path)\b|printf\s+-v\s*PATH\b)|\$\{(?:PATH|path):?:?=/u;
const TRUSTED_FOLDER = /^(?:\$\{?(?:PATH|path)\}?|(?:(?:\$PWD|\$\{PWD\}|\.)\/)?node_modules\/\.bin|(?:\/(?:usr|bin|sbin|nix|System|Library)|\/opt\/(?:homebrew|local)|(?:~|\$HOME|\$\{HOME\})\/\.(?:local|cargo|bun|deno|volta|pyenv|rbenv|nvm|npm-global))(?:\/(?!\.\.?(?:\/|$))[\w.@+-]+)*)$/u;
function ownPrograms(command) {
  const text = command.replace(IN_QUOTES, (piece) => {
    const inside = piece.slice(1, -1);
    const runs = piece[0] === '"' && /\$\(|`/u.test(inside);
    return runs ? inside : inside.replace(/[\s;&|()`]/gu, '\0');
  }).replaceAll('\\', '');
  const folders = [...text.matchAll(NEW_PATH)].flatMap(([, plus, value]) => (plus ? value.replace(/^:/u, '') : value).split(':'));
  return LOST_PATH.test(text) || folders.some((folder) => !TRUSTED_FOLDER.test(folder));
}
// `export PATH="/opt/homebrew/bin:$PATH"` writes to no folder: such a step names no target when every folder is a program
// folder (in a hidden home folder only its `bin` or `shims`). A command that names PATH again, or zsh's `$path`, may hand those folders on, so it is read whole.
const PATH_STEP = /(^|[\n;&|(){}])[ \t]*(?:export[ \t]+)?PATH=((?:"[^"\n]*"|'[^'\n]*'|[^\s;&|()<>"'`])+)(?=[ \t]*(?:$|[\n;&|]))/gu;
function sansTrustedPath(command) {
  const rest = command.replace(PATH_STEP, (step, lead, value) => (value.replace(/["']/gu, '').split(':').every((folder) => TRUSTED_FOLDER.test(folder) && (!/^[~$].*\/\./u.test(folder) || /[/.](?:bin|shims)$/u.test(folder))) ? `${lead} : ` : step));
  return /\bPATH\b|\$(?:\{[^}]*|\S*)path\b/u.test(rest) ? command : rest;
}
function canWrite(command) {
  if (WRITE_REDIRECT.test(command.replace(/\d?>&\d/gu, '')) || ownPrograms(command)) return true;
  return segmentsOf(command).some(segmentWrites);
}

// Programs that only show what they name.
const LOOKS = /^(?:\/(?:usr\/)?bin\/)?(?:ls|cat|head|tail|wc|stat|du|df|file|grep)(?=\s|$)/u;
const WORD_OR_OPERATOR = /'[^']*'|"(?:[^"\\`$]|\\[\s\S]|\$\{\w+\}|\$(?![({]))*"|\d?>&\d|&>|&&|\|\||\|&|\$\{\w+\}|\$(?![({'"])|<(?![<(])|(?<=[^\s;&|])#|[^'"\\`(){}#$<]/gyu;
const STEP_LEAD = /^\s*(?:(?:command|builtin)\s+(?:-\w+\s+)*|\w+\+?=\S*\s+)*/u;
const REDEFINES = /^(?:\S*[\0$]|\w*aliases\[|functions\[|(?:alias|hash|enable|autoload|eval|source|exec|trap|function|coproc|declare|typeset|local|for|while|until|if|case|select|repeat|do|then|else|elif|fi|done|esac|time|!|\.)(?=\s|$))/u;
const SILENCED = /[\d&]?>>?\s*\/dev\/null(?![^\s|])/gu;
// Beside a step that writes, a plain look at another folder (`sysctl -n hw.ncpu; ls ~/Documents`) writes nothing, so it is
// left out here. That holds only while nothing can hand the name on: no pipe but into another look, no substitution, group,
// loop, here-doc, file redirect or `$_`, and no step that makes `ls` something else.
function stepsBesideLooks(command) {
  const read = command.match(WORD_OR_OPERATOR) ?? [];
  if (read.join('') !== command || /\$_(?!\w)|\$\{_\}|(?<![$\w{])(?:PATH\b|path\+?=)/u.test(command)) return command;
  const steps = [];
  let step = { text: '', bare: '' };
  for (const piece of read) {
    if (/^(?:&&|\|\||[;&\n])$/u.test(piece) && !(piece === '\n' && /\|\s*$/u.test(step.bare))) {
      steps.push(step, piece);
      step = { text: '', bare: '' };
      continue;
    }
    step.text += piece;
    if (/^['"]/u.test(piece)) step.bare += '\0'; // an operator in quotes is text
    else if (piece === '|&') step.bare += '|';
    else step.bare += /^\d?>&\d$/u.test(piece) ? ' ' : piece;
  }
  steps.push(step);
  const isLook = ({ bare }) => !/[<>]/u.test(bare.replace(SILENCED, '')) && bare.split('|').every((part) => LOOKS.test(part.trim()));
  if (steps.some(({ bare }) => bare !== undefined && REDEFINES.test(bare.replace(STEP_LEAD, '')))) return command;
  return steps.map((one) => (typeof one === 'string' ? one : isLook(one) ? ' : ' : one.text)).join('');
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
  // `\한` is `한`: a backslash before a letter outside ASCII is no part of a name.
  for (const segment of segmentsOf(markSpaces(command.replace(URL, ' ').replace(/\\(?=[^\0-\x7f])/gu, ''), cwd))) {
    const tokens = segment.flatMap((word) => word.split(/[\s'"=,:<>(){}[\]]+/u)).filter(Boolean).map(unmarked);
    if (tokens[0] === 'cd') {
      here = resolve(here, expandHome(tokens[1] ?? '~', home));
      words.push({ path: here });
      continue;
    }
    // A segment's program is not a target (a bare name or a system binary); a path that opens a segment cut at a
    // parenthesis is (`open('~/.zshrc')`). `ln` writes only its last word; the others are link targets.
    // What `find -not -path` names is left out of the search, so it is no target.
    const leftOut = (index) => tokens[0] === 'find' && /^-i?(?:path|wholename|name)$/u.test(tokens[index - 1]) && /^(?:-not|!)$/u.test(tokens[index - 2]) && !/^(?:-not|!)$/u.test(tokens[index - 3]);
    const checked = tokens[0] === 'ln' ? tokens.slice(-1) : tokens.filter((token, index) => (index > 0 && !leftOut(index))
      || (index === 0 && (/[/~]/u.test(token) || /\.(?:pem|key|p12|pfx|keystore|jks|kdbx|ovpn|gpg|asc)$/u.test(token)) && !/^\/(?:usr|bin|sbin|opt|nix|System)\//u.test(token)));
    for (const token of checked) {
      const expanded = expandHome(token, home);
      if (DEVICES.test(expanded) || expanded.startsWith('-')) continue;
      if (/^\/+$/u.test(expanded) && !MUTATORS.has(tokens[0])) continue;
      // An absolute word whose top folder does not exist (a regex literal such as `/a/g`) names nothing writable;
      // a top word with a glob character may match any folder.
      const top = expanded.split('/')[1];
      if (expanded.startsWith('/') && top !== '' && !/[*?[]/u.test(top) && !existsSync(`/${top}`)) continue;
      const pathy = expanded.startsWith('/') || expanded.startsWith('.') || expanded.includes('/') || /^id_|\.(?:pem|key|p12|pfx|keystore|jks|kdbx|ovpn|gpg|asc)$|^\.env/u.test(expanded);
      if (pathy || MUTATORS.has(tokens[0])) words.push({ path: resolve(here, expanded) });
    }
  }
  return words;
}

export function covers(root, path) {
  const fold = process.platform === 'darwin' || process.platform === 'win32' ? (value) => value.normalize('NFC').toLowerCase() : (value) => value.normalize('NFC');
  const rel = relative(fold(root), fold(path));
  return rel === '' || (rel !== '..' && !rel.startsWith(`..${sep}`) && !isAbsolute(rel));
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
    // A folder the judged command itself makes with `mktemp -d` stands for a folder no one else has (plain forms).
    return inMadeFolder(real)
      || explicit.some((root) => covers(root, real))
      || (temps.some((root) => covers(root, real)) && !projects.some((project) => covers(dirname(project), real) && !covers(project, real)));
  };
}

/** Whether a path is inside `.git` or the run state folder. */
export const protectedWrite = (path, ctx) => gitInternals(resolve(path), { ...ctx, projectReal: ctx.projectReal });

// A script handed to an interpreter (a here-doc, `python3 -c "…"`) may keep a path in a variable: `p='/x/a.md'`. The word
// readers drop a leading `NAME=value` as the shell's own, so inside such a script the name is set apart from its value.
const QUOTED_SCRIPT =
  /((?:^|[\s;&|(])(?:\S*\/)?(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php|osascript|lua)(?:\s+[^\s;&|'"]+){0,8}?\s+(?:-[A-Za-z]*[cepr]|--eval|--print|eval)[\s=]*\$?)('[^']*'|"(?:[^"\\]|\\[\s\S])*")/gu;
const SCRIPT_NAME = /(^|[\n;(|&`'"{])([ \t]*[A-Za-z_]\w*\+?)=(?!=)/gu;
function codeNamesApart(command) {
  const apart = (script) => script.replace(SCRIPT_NAME, '$1$2 = ');
  let text = command.replace(QUOTED_SCRIPT, (_, start, script) => start + apart(script));
  for (const { feeder, body } of splitHeredocs(text).bodies) if (feeder === 'code' && body.includes('=')) text = text.split(body).join(apart(body));
  return text;
}

/**
 * The rules (b) and (c) for a command the word reader does not read: every path-like word is checked for secrets, and in
 * a command that can write, a word inside `.git` or the run state, or outside the writable roots, refuses it.
 */
export function deniedUnread(command, cwd, ctx, env = process.env) {
  const home = withSlashes(env.HOME || homedir());
  const read = codeNamesApart(command);
  const { text: mainText, bodies } = splitHeredocs(read);
  const entries = pathWords(sansTrustedPath(mainText), cwd, home);
  // Paths an interpreter here-doc names are its own: the writing segment is the interpreter that feeds on the body. To
  // `xargs` the body is a list of operands (`xargs rm <<E`).
  const codeEntries = bodies.filter(({ feeder }) => feeder === 'code' || /\bxargs\b/u.test(mainText)).flatMap(({ body }) => pathWords(body, cwd, home));
  const all = [...entries, ...codeEntries];
  if (all.some(({ path }) => protectedReason(path, ctx))) return RULE.secret;
  if (!canWrite(command)) return null;
  const own = bodies.length ? all : pathWords(stepsBesideLooks(sansTrustedPath(read)), cwd, home);
  if (own.some(({ path }) => protectedWrite(path, ctx))) return RULE.protected;
  const writable = writableTest(ctx, env);
  return own.some(({ path }) => !writable(path)) ? RULE.outside : null;
}

// Where the steps of a command run. Each `cd` moves the steps after it, but only when it worked and only in its own
// shell: `cd docs | cat; cd ..; rm -rf x` deletes beside the project. The walk follows the `&&` and `||` chains, groups,
// branches and loops of the command read by `readCommand`, and keeps every folder a step may run in; null among them is a
// folder nothing tells. It gives the recursive deletes (`rm -r`, `find -delete`, `find -exec rm`) and the relative names
// that `rm`, `cp`, `touch`, a redirect and the like write once the command has moved, and each plain step (`steps`) with the
// folders it may run in; null when it cannot be read.
const MAX_FOLDERS = 8;
const MAX_WALK = 2000;
const NOTHING = new Set();
const isDir = (path) => { try { return statSync(path).isDirectory(); } catch { return false; } };
const isAbsoluteWord = (word) => /^(?:[/~]|\$\{?HOME\b)/u.test(word);
class NoWalk extends Error {}
function deletesOf(used) {
  const args = used.slice(1);
  if (used[0] === 'rm') {
    const end = args.indexOf('--');
    if (!args.some((word) => /^-[A-Za-z]*[rR]/u.test(word) || word === '--recursive')) return [];
    return args.filter((word, index) => (end >= 0 && index > end) || !word.startsWith('-'));
  }
  if (used[0] !== 'find' || !args.some((word, at) => word === '-delete' || (/^-(?:exec|execdir|ok|okdir)$/u.test(word) && args[at + 1]?.split('/').at(-1) === 'rm'))) return [];
  const first = args.findIndex((word) => /^[-(!]/u.test(word));
  const paths = first < 0 ? args : args.slice(0, first);
  return paths.length ? paths : ['.'];
}
export function walkFolders(command, cwd, home) {
  const segments = readCommand(command)?.segments;
  if (!segments || segments.some(({ depth }) => depth < 0)) return null;
  const deletes = [];
  const writes = [];
  const places = [];
  const made = new Set();
  // Every folder a `cd` started from: `cd -` and `popd` go back to one of them.
  const left = new Set();
  let changed = false;
  let at = 0;
  let off = 0;
  let joined = '';
  let steps = 0;
  const union = (...sets) => {
    const all = new Set(sets.flatMap((set) => [...set]));
    return all.size > MAX_FOLDERS ? new Set([null]) : all;
  };
  // `$PWD` is the folder at hand, unless the command sets it.
  const here = /\bPWD\+?=/u.test(command) ? /(?!)/u : /^\$(?:PWD\b|\{PWD\})/u;
  const place = (run, word) => [...run].map((folder) => {
    const path = expandHome(folder === null ? word : word.replace(here, folder.replaceAll('$', '$$$$')), home);
    return path.includes('$') || (folder === null && !isAbsolute(path)) ? null : resolve(folder ?? '/', path);
  });
  const head = () => segments[at]?.words[off]?.text;
  const next = () => {
    off += 1;
    if (off < (segments[at]?.words.length ?? 0)) return;
    at += 1;
    off = 0;
  };
  // Leaves the segment at hand; `joined` is the operator between it and the step after it.
  const leave = () => {
    const { after, depth } = segments[at];
    at += 1;
    off = 0;
    joined = after === ')' && segments[at]?.depth <= depth ? segments[at].before : after;
  };
  const enter = (run, args) => {
    const names = args.filter((word) => word !== '--' && !/^-[LPeqs]+$/u.test(word));
    if (names[0] === '-' && left.size) return [union(left), run];
    if (names.length > 1 || /^[-+]/u.test(names[0] ?? '')) return [new Set([null]), run];
    const worked = new Set();
    const failed = new Set();
    for (const folder of run) {
      left.add(folder);
      const [target] = place([folder], names[0] ?? '~');
      const there = target !== null && (made.has(target) || isDir(target));
      if (target === null || there || changed) worked.add(target);
      // A step before this one may have moved or removed the folder, or made it.
      if (target !== null && !made.has(target) && (changed || !there)) failed.add(folder);
    }
    // After a `cd` that failed, `cd -` goes where the shell was before this command.
    if (failed.size) left.add(null);
    return [worked, failed];
  };
  const simple = (run) => {
    steps += 1;
    if (steps > MAX_WALK) throw new NoWalk();
    const from = off;
    const words = commandWords({ words: segments[at].words.slice(off) }).map(({ text }) => text);
    const names = [];
    const files = [];
    for (let index = 0; index < words.length; index += 1) {
      const redirect = /^(?:\d*|&)([<>]{1,3})[|&]?(.*)$/u.exec(words[index]);
      if (!redirect) names.push(words[index]);
      else {
        const file = redirect[2] || words[index += 1];
        if (redirect[1].includes('>') && file && !/^(?:\d+|-)$/u.test(file) && !DEVICES.test(file)) files.push(file);
      }
    }
    const used = running(names);
    const { words: typed } = segments[at];
    leave();
    if (used[0] === 'cd' || used[0] === 'pushd') {
      places.push({ moves: expandHome(used[1] ?? '~', home) });
      return enter(run, used.slice(1));
    }
    if (used[0] === 'popd') return [left.size ? union(left) : new Set([null]), run];
    if (typed[from]) places.push({ text: command.slice(typed[from].start, typed.at(-1).end), folders: [...run] });
    for (const word of deletesOf(used)) deletes.push(...place(run, word));
    const operands = used.slice(1).filter((word) => !word.startsWith('-'));
    if (used[0] === 'mkdir') for (const path of run.size === 1 ? operands.flatMap((word) => place(run, word)) : []) made.add(path);
    const inPlace = used[0] === 'sed' && used.some((word) => /^-[a-zA-Z]*i|^--in-place/u.test(word));
    if (MUTATORS.has(used[0]) || inPlace) files.push(...operands);
    // Where nothing has moved, the path rules judge the names already.
    if (run.size !== 1 || !run.has(cwd)) for (const word of files) if (!isAbsoluteWord(word)) writes.push(...(run.has(null) ? [null] : place(run, word).filter((path) => path !== null)));
    if (used.length && !['mkdir', 'touch', 'cp', 'tee', 'sed'].includes(used[0]) && segmentWrites(used)) changed = true;
    return [run, run];
  };
  const expect = (...words) => {
    if (!words.includes(head())) throw new NoWalk();
  };
  const loop = (run, whole) => {
    const from = [at, off];
    let all = run;
    for (let turn = 0; turn < 4; turn += 1) {
      [at, off] = from;
      const before = whole ? list(all, ['do'], segments[at]?.depth) : all;
      expect('do');
      next();
      const body = list(before, ['done'], segments[at]?.depth);
      expect('done');
      const more = union(all, before, body);
      if (more.size === all.size && [...more].every((folder) => all.has(folder))) break;
      all = turn === 3 ? new Set([null]) : more;
    }
    leave();
    return [all, all];
  };
  const step = (run, depth) => {
    if (segments[at].depth > depth && off === 0) {
      list(run, [], depth + 1);
      joined = segments[at] ? (segments[at].depth > depth ? ';' : segments[at].before) : '';
      return [run, run];
    }
    while (['!', 'time'].includes(head()) && off + 1 < segments[at].words.length) off += 1;
    const word = head();
    if (word === '{') {
      next();
      const after = list(run, ['}'], depth);
      expect('}');
      leave();
      return [after, after];
    }
    if (word === 'if') {
      let all = NOTHING;
      let test = run;
      do {
        next();
        test = list(test, ['then'], depth);
        expect('then');
        next();
        all = union(all, test, list(test, ['elif', 'else', 'fi'], depth));
        expect('elif', 'else', 'fi');
      } while (head() === 'elif');
      if (head() === 'else') {
        next();
        all = union(all, list(test, ['fi'], depth));
        expect('fi');
      }
      leave();
      return [all, all];
    }
    if (word === 'while' || word === 'until') {
      next();
      return loop(run, true);
    }
    if (word === 'for') {
      at += 1;
      off = 0;
      return loop(run, false);
    }
    if (['case', 'select', 'function', 'esac', 'then', 'do', 'done', 'fi', 'else', 'elif', '}'].includes(word)) throw new NoWalk();
    return simple(run);
  };
  function list(from, stops, depth) {
    const start = at;
    let worked = from;
    let failed = NOTHING;
    joined = ';';
    while (at < segments.length && segments[at].depth >= depth && !stops.includes(head())) {
      if (at > start && depth > 0 && off === 0 && segments[at].before === '(' && segments[at - 1].after === ')') break;
      const by = joined;
      const run = by === '&&' ? worked : by === '||' ? failed : union(worked, failed);
      let [good, bad] = step(run, depth);
      if (joined === '|') {
        // Which side of a pipe keeps its `cd` depends on the shell.
        while (joined === '|' && at < segments.length) [good, bad] = step(run, depth);
        good = union(run, good, bad);
        bad = good;
      }
      if (joined === '&') {
        good = union(from, run, good, bad);
        bad = good;
      }
      worked = by === '||' ? union(worked, good) : good;
      failed = by === '&&' ? union(failed, bad) : bad;
    }
    return union(worked, failed);
  }
  try {
    list(new Set([cwd]), [], 0);
    return at < segments.length ? null : { deletes, writes, steps: places };
  } catch (error) {
    if (error instanceof NoWalk) return null;
    throw error;
  }
}
// The recursive deletes and moved writes of a command and of the shell bodies in it. A command the walk cannot read gives
// its deletes from every folder a `cd` of it names, and no moved writes: the path rules read those as before.
function folderTargets(command, cwd, home) {
  const { text, bodies } = splitHeredocs(command);
  const found = { deletes: [], writes: [], unsure: false };
  for (const body of [command, ...[...bodies, ...quotedCode(text)].filter(({ feeder }) => feeder === 'shell').map((code) => code.body)]) {
    const walked = walkFolders(body, cwd, home);
    if (walked) {
      found.deletes.push(...walked.deletes);
      found.writes.push(...walked.writes);
      found.unsure ||= walked.deletes.includes(null);
      continue;
    }
    const folders = [cwd];
    for (const segment of segmentsOf(splitHeredocs(body).text)) {
      const used = running(segment);
      if (used[0] === 'cd' || used[0] === 'pushd') folders.push(...folders.slice(-MAX_FOLDERS).map((folder) => resolve(folder, expandHome(used[1] ?? '~', home))));
      for (const word of deletesOf(used)) found.deletes.push(...(word.includes('$') ? [null] : folders.map((folder) => resolve(folder, expandHome(word, home)))));
    }
  }
  return found;
}

// Whether a recursive delete takes a folder the restore point leaves out, a folder holding one, a glob that can
// match one, or something in one that was there before the run. In a glob, what stands before it counts, and any
// name its first part can match; a folder the run made itself inside a left-out folder may be deleted.
function deletesLeftOut(target, ctx) {
  const leftOut = ctx.snapshot?.left_out ?? [];
  const dirs = [...new Set([...leftOut, ...(ctx.snapshot?.large_in ?? [])])];
  if (!dirs.length) return false;
  const root = ctx.projectReal;
  let spelledTarget = target;
  try { spelledTarget = realpathSync.native(target); } catch { /* a glob names nothing yet */ }
  if (!covers(root, spelledTarget)) return false;
  const rel = relative(root, spelledTarget).split(sep).join('/');
  const parts = rel === '' ? [] : rel.split('/');
  const globAt = parts.findIndex((part) => /[*?[{]/u.test(part));
  const baseRel = globAt < 0 ? rel : parts.slice(0, globAt).join('/');
  const base = globAt < 0 ? spelledTarget : (baseRel ? join(root, ...baseRel.split('/')) : root);
  const takes = (dir) => {
    const dirAbs = dir ? join(root, ...dir.split('/')) : root;
    if (globAt < 0) return !dir ? spelledTarget === root : covers(spelledTarget, dirAbs);
    if (!dir) return globAt === 0;
    if (!(covers(base, dirAbs) && base !== dirAbs)) return false;
    const next = relative(base, dirAbs).split(sep)[0];
    return /[[{]/u.test(parts[globAt]) || new RegExp(`^${parts[globAt].replace(/[.+^$()|\\\]{\}-]/gu, '\\$&').replace(/\*/gu, '.*').replace(/\?/gu, '.')}$`, 'iu').test(next);
  };
  // A clock set back makes a folder the run made look older, and it is then refused; so is every one when the start
  // cannot be read (NaN).
  const olderThanRun = () => {
    try {
      return !(Math.floor(statSync(base).birthtimeMs) > ctx.startedMs);
    } catch {
      return false;
    }
  };
  return dirs.some(takes) || leftOut.some((dir) => dir && covers(join(root, ...dir.split('/')), base) && olderThanRun());
}

const leavesOut = (ctx) => (ctx.snapshot?.left_out ?? []).length + (ctx.snapshot?.large_in ?? []).length > 0;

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
export function judgeShell(command, cwd, verdict, ctx, env = process.env, startedQueue = null) {
  const text = deniedByText(command);
  if (text) return text;
  // The second reading: hidden shell bodies, wrappers, run-written scripts, program-picking settings (start-work-hidden.mjs).
  const hidden = hiddenFindings(command, { ...ctx, cwd, home: env.HOME || homedir() }, env);
  if (hidden.secret) return hidden.secret;
  if (verdict.decision === 'refuse') return refuseRule(verdict.reason);
  const targets = folderTargets(command, cwd, env.HOME || homedir());
  if (leavesOut(ctx) && targets.deletes.some((target) => target === null || deletesLeftOut(target, ctx))) return RULE.uncovered;
  // A delete or a write after a `cd` that may have landed outside the writable folders, or nowhere known.
  const writable = writableTest(ctx, env);
  if (targets.writes.some((target) => target === null || !writable(target))) return RULE.outside;
  // The plain form filled in every name that is sure: a delete of any other name may be of anything.
  if (targets.unsure) return RULE.outside;
  if (hidden.action) return uncharteredCommit(command, { folder: cwd, switched: new Map() }, ctx, env.HOME || homedir()) ? RULE.charter : hidden.action;
  // A program a script this run wrote starts is judged as if it had been typed here, and so are the scripts it starts
  // in turn: breadth first, the first rule one of them breaks stops the call.
  if (hidden.starts?.length) {
    // Code in the same call may have rewritten what the script starts.
    if (ctx.codeWrites) return HIDDEN_RULE.unreadable;
    if (startedQueue) startedQueue.push(...hidden.starts.map((start) => ({ ...start, written: hidden.written })));
    else {
      const rule = startedRule(hidden.starts, cwd, ctx, env, hidden.written);
      if (rule) return rule;
    }
  }
  if (verdict.decision === 'allow') return null;
  if (uncharteredCommit(command, { folder: cwd, switched: new Map() }, ctx, env.HOME || homedir())) return RULE.charter;
  return deniedUnread(command, cwd, ctx, env);
}

const MAX_STARTED = 80;
const MAX_STARTED_MS = 4000;
const MAX_START_BYTES = 4096;
// A program that a script of this run starts is judged as if it had been typed there, in its plain forms, and so are
// the scripts it starts in turn. The first rule one of them breaks stops the call; so do too many, and a slow read.
// The line a start runs a file with, and the folder its `cd` line puts it in.
function startLine(text, at) {
  const lines = text.split('\n');
  const cd = /^cd\s+(\S+)\s*$/u.exec(lines[0] ?? '');
  if (cd && lines.length > 1) return { folder: resolve(at, expandHome(cd[1].replace(/^"|"$/gu, ''), homedir())), line: lines[1] };
  return { folder: at, line: lines[0] ?? '' };
}
// A folder a start fills from outside the project (`git clone`, `tar` extraction): a later start that runs a file
// from there runs bytes nobody here wrote or read.
function freshFolder(text, at) {
  const { folder, line } = startLine(text, at);
  const words = line.trim().split(/\s+/u).filter(Boolean).map((word) => word.replace(/^['"]|['"]$/gu, ''));
  if (words[0] === 'git' && words[1] === 'clone') {
    const operands = words.slice(2).filter((word) => !word.startsWith('-'));
    let target = operands.at(-1);
    if (target?.includes('://')) target = target.split('/').at(-1)?.replace(/\.git$/u, '');
    return target ? resolve(folder, target) : folder;
  }
  if (words[0] === 'tar' && words.slice(1).some((word) => /^-[A-Za-z]*x/u.test(word) || /^x/u.test(word))) {
    const at_ = words.indexOf('-C');
    return at_ > 0 ? resolve(folder, words[at_ + 1] ?? '.') : folder;
  }
  return null;
}
function runsFreshFile(text, at, folders) {
  if (!folders.length) return false;
  const { folder, line } = startLine(text, at);
  const match = /(?:^|&&|\|\||;|\|)\s*(?:bash|sh|zsh|dash|node|python3?|perl|ruby|php)\s+(\S+)/u.exec(line) ?? /(?:^|&&|\|\||;|\|)\s*(\S+\.(?:sh|mjs|js|py))\b/u.exec(line);
  if (!match) return false;
  const path = resolve(folder, match[1].replace(/^['"]|['"]$/gu, ''));
  return folders.some((dir) => path === dir || path.startsWith(`${dir}/`));
}

function startedRule(starts, cwd, ctx, env, written = null) {
  const until = Date.now() + MAX_STARTED_MS;
  const seen = new Set();
  const queue = [...starts];
  const fresh = [];
  for (const item of queue) {
    const at = item.cwd ?? cwd;
    const text = at === cwd ? item.command : `cd ${JSON.stringify(at)}\n${item.command}`;
    if (seen.has(text)) continue;
    seen.add(text);
    if (seen.size > MAX_STARTED || Date.now() > until) return RULE.written;
    if (runsFreshFile(text, at, fresh)) return HIDDEN_RULE.unreadable;
    const filled = freshFolder(text, at);
    if (filled) fresh.push(filled);
    const itemCtx = { ...ctx, started: true, writtenFiles: item.written ?? written };
    for (const form of plainForms(text)) {
      if (Buffer.byteLength(form) > MAX_START_BYTES) return RULE.written;
      if (printsCredential(form)) return RULE.secret;
      // A start whose program itself cannot be named (`execSync(cmd)` with `cmd` set elsewhere) cannot be read.
      if (/^(?:cd\s+"\$UNKNOWN"\n)?\s*"?\$UNKNOWN"?(?:\s|$)/u.test(form.trim())) return HIDDEN_RULE.unreadable;
      const rule = judgeShell(form, at, classifyCommand(form, { ...itemCtx, cwd: at }), itemCtx, env, queue);
      if (rule) return rule;
    }
  }
  return null;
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
