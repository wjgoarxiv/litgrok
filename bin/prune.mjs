// C01: `litgrok prune [--json] [--root <dir>]` — read-only report on always-loaded agent-facing files.
// Never creates, edits, or deletes any file.

import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, relative, resolve } from 'node:path';

const CJK_RE = /[\u3000-\u9FFF\uAC00-\uD7AF\uF900-\uFAFF]/gu;
const LIST_OR_TABLE_RE = /^\s*(?:[-*+]|\d+\.|\|)\s+/u;
const PATH_TOKEN_RE = /(?:^|[\s(`"'|])((?:[A-Za-z0-9._-]+\/)+[A-Za-z0-9._-]+(?:\.[A-Za-z0-9]+)?)(?=$|[\s)`"',:|;])/gu;
const CHECK_RULE_RE = /\b(?:eslint|prettier|biome|ruff|mypy|pyright|tsc|typecheck|linter|lint|formatter|npm test|pytest|cargo test|go test|unit test)\b/iu;

/** Estimate tokens without a tokenizer: 1 per CJK char, 1 per 4 other chars. */
export function estimateTokens(text) {
  if (typeof text !== 'string' || text.length === 0) return 0;
  const cjk = (text.match(CJK_RE) ?? []).length;
  const other = text.length - cjk;
  return cjk + Math.ceil(other / 4);
}

function collectCandidateFiles(root, env) {
  const candidates = [];
  for (const name of ['AGENTS.md', 'GROK.md']) {
    const full = join(root, name);
    if (lstatSync(full, { throwIfNoEntry: false })) candidates.push({ path: full, label: name, scope: 'project' });
  }
  const rulesDir = join(root, '.grok', 'rules');
  const rulesStat = lstatSync(rulesDir, { throwIfNoEntry: false });
  if (rulesStat && rulesStat.isDirectory() && !rulesStat.isSymbolicLink()) {
    for (const entry of readdirSync(rulesDir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name))) {
      if (entry.name.endsWith('.md')) {
        const full = join(rulesDir, entry.name);
        candidates.push({ path: full, label: relative(root, full).replaceAll('\\', '/'), scope: 'project-rule' });
      }
    }
  }
  const home = env.HOME || env.USERPROFILE || homedir();
  const userRule = join(home, '.grok', 'rules', '00-litgrok.md');
  if (lstatSync(userRule, { throwIfNoEntry: false })) {
    candidates.push({ path: userRule, label: '~/.grok/rules/00-litgrok.md', scope: 'user-rule' });
  }
  return candidates;
}

function inspectFile(candidate, root) {
  const stat = lstatSync(candidate.path, { throwIfNoEntry: false });
  if (!stat || stat.isSymbolicLink() || !stat.isFile()) {
    return { path: candidate.label, scope: candidate.scope, unreadable: true, reason: stat?.isSymbolicLink() ? 'symlink' : 'not a regular file', tokens: 0, lines: 0, restatesRepo: [], betterAsCheck: [] };
  }
  let text;
  try {
    text = readFileSync(candidate.path, 'utf8');
  } catch {
    return { path: candidate.label, scope: candidate.scope, unreadable: true, reason: 'unreadable', tokens: 0, lines: 0, restatesRepo: [], betterAsCheck: [] };
  }
  const lines = text.split(/\r?\n/u);
  const restatesRepo = [];
  const betterAsCheck = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    if (LIST_OR_TABLE_RE.test(line)) {
      const matchedPaths = [];
      for (const match of line.matchAll(PATH_TOKEN_RE)) {
        const token = match[1];
        if (existsSync(join(root, token))) matchedPaths.push(token);
      }
      if (matchedPaths.length > 0) restatesRepo.push({ line: i + 1, paths: matchedPaths, text: line.trim() });
    }
    if (CHECK_RULE_RE.test(line)) {
      betterAsCheck.push({ line: i + 1, text: line.trim() });
    }
  }
  return {
    path: candidate.label,
    scope: candidate.scope,
    unreadable: false,
    tokens: estimateTokens(text),
    lines: lines.length,
    restatesRepo,
    betterAsCheck,
  };
}

export function runPrune(args, { env = process.env, cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {}) {
  let json = false;
  let root = cwd;
  for (let i = 0; i < args.length; i += 1) {
    if (args[i] === '--json') {
      json = true;
    } else if (args[i] === '--root' && args[i + 1]) {
      root = resolve(cwd, args[i + 1]);
      i += 1;
    } else {
      stderr.write('Usage: litgrok prune [--json] [--root <dir>]\n');
      return 64;
    }
  }
  const files = collectCandidateFiles(root, env).map((candidate) => inspectFile(candidate, root));
  const totalTokens = files.reduce((sum, item) => sum + item.tokens, 0);
  const report = {
    root,
    readOnly: true,
    totalTokens,
    files,
    ablationHint: 'Run an A/B/C ablation check on remaining lines: keep only instructions that change real outcomes.',
  };
  if (json) {
    stdout.write(`${JSON.stringify(report, null, 2)}\n`);
    return 0;
  }
  stdout.write(`litgrok prune (read-only) — ${files.length} always-loaded file(s), ~${totalTokens} tokens\n`);
  for (const file of files) {
    if (file.unreadable) {
      stdout.write(`  ${file.path}  unreadable (${file.reason})\n`);
      continue;
    }
    stdout.write(`  ${file.path}  ~${file.tokens} tokens (${file.lines} lines)\n`);
    for (const item of file.restatesRepo) {
      stdout.write(`    L${item.line} [restates-repo: ${item.paths.join(', ')}] ${item.text}\n`);
    }
    for (const item of file.betterAsCheck) {
      stdout.write(`    L${item.line} [better-as-test-or-lint] ${item.text}\n`);
    }
  }
  stdout.write(`Next: ${report.ablationHint}\n`);
  return 0;
}
