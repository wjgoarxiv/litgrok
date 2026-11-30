// Redaction for everything the QA scripts save: host transcripts, screens, a copy of the product's project state and the
// plans a model wrote. The host runs under a signed-in account, so a saved file may carry a token, an account address or a
// home path; none of that belongs in an evidence folder. Used by qa-host.mjs and qa-hud.mjs only.
import { lstatSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const MAX_TEXT_BYTES = 8 * 1024 * 1024;

// Each rule keeps what is safe to keep (the key name, the separator) and replaces the value.
const RULES = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z ]*PRIVATE KEY-----/gu, '[redacted private key]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{4,}/gu, '[redacted jwt]'],
  [/\b(?:sk|xai|gsk|ghp|gho|ghu|ghs|github_pat|npm|pk|rk)[-_][A-Za-z0-9_-]{16,}/gu, '[redacted token]'],
  [/\bAKIA[0-9A-Z]{16}\b/gu, '[redacted token]'],
  [/(\bBearer\s+)[A-Za-z0-9._~+/=-]{12,}/giu, '$1[redacted]'],
  [/((?:api[_-]?key|access[_-]?token|auth[_-]?token|token|secret|password|passwd|authorization|cookie)["']?\s*[:=]\s*["']?)[^\s"',;&]{6,}/giu, '$1[redacted]'],
  [/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/gu, '[email]'],
  [/\/Users\/[^/\s"']+/gu, '/Users/[user]'],
  [/\/home\/[^/\s"']+/gu, '/home/[user]'],
];

const PATH_RULES = new Set([RULES.length - 2, RULES.length - 1]);

/** The text with token-shaped strings, email addresses and home folders replaced (`paths: false` keeps the folders). */
export function redact(text, { paths = true } = {}) {
  return RULES.reduce((value, [pattern, replacement], index) => (paths || !PATH_RULES.has(index) ? value.replace(pattern, replacement) : value), String(text));
}

/** Writes `redact(text)` to `path`. */
export function writeRedacted(path, text) {
  writeFileSync(path, redact(text));
}

/** Writes a run-summary file: secrets and addresses are removed, the absolute paths the main session reads stay. */
export function writeJsonRedacted(path, value) {
  writeFileSync(path, redact(`${JSON.stringify(value, null, 2)}\n`, { paths: false }));
}

/** Copies a folder, redacting every text file (a symlink, a file with a NUL byte or one over 8 MiB is skipped, never copied). */
export function copyRedacted(source, destination, { filter = () => true } = {}) {
  mkdirSync(destination, { recursive: true });
  for (const name of readdirSync(source)) {
    const from = join(source, name);
    if (!filter(from)) continue;
    const to = join(destination, name);
    const status = lstatSync(from);
    if (status.isSymbolicLink()) continue;
    if (status.isDirectory()) copyRedacted(from, to, { filter });
    else if (status.isFile() && status.size <= MAX_TEXT_BYTES) {
      const buffer = readFileSync(from);
      if (!buffer.includes(0)) writeFileSync(to, redact(buffer.toString('utf8')));
    }
  }
}
