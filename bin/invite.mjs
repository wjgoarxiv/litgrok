// C05: `litgrok invite [@<github-id>] [--json]` — local-only honour-system invite record + club look.
// Never sends anything over the network; never overwrites an existing inviter.

import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { basename, dirname, join } from 'node:path';

const GITHUB_ID_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/u;
const DISCUSSIONS_URL = 'https://github.com/wjgoarxiv/litgrok/discussions';

export function inviteFilePath(env = process.env) {
  return join(env.HOME || env.USERPROFILE || homedir(), '.grok', 'litgrok-invite.json');
}

export function readInviteRecord(env = process.env) {
  const path = inviteFilePath(env);
  if (!existsSync(path)) return null;
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink()) return null;
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    if (typeof parsed?.inviter === 'string' && GITHUB_ID_RE.test(parsed.inviter)) return parsed;
    return null;
  } catch {
    return null;
  }
}

export function runInvite(args, { env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) {
  let json = false;
  const positional = [];
  for (const arg of args) {
    if (arg === '--json') json = true;
    else if (arg.startsWith('--')) {
      stderr.write('Usage: litgrok invite [@<github-id>] [--json]\n');
      return 64;
    } else positional.push(arg);
  }
  if (positional.length > 1) {
    stderr.write('Usage: litgrok invite [@<github-id>] [--json]\n');
    return 64;
  }
  if (positional.length === 0) {
    const share = 'Share this line with a friend: litgrok invite @<your-github-id>';
    stdout.write(json ? `${JSON.stringify({ status: 'share', line: share, discussions: DISCUSSIONS_URL }, null, 2)}\n` : `${share}\n`);
    return 0;
  }
  const raw = positional[0].startsWith('@') ? positional[0].slice(1) : positional[0];
  if (!GITHUB_ID_RE.test(raw)) {
    const payload = { status: 'invalid', error: `Invalid GitHub id: ${positional[0]}` };
    if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else stderr.write(`${payload.error}\n`);
    return 2;
  }
  const home = env.HOME || env.USERPROFILE || homedir();
  const homeStat = lstatSync(home, { throwIfNoEntry: false });
  const grokDir = join(home, '.grok');
  const dirStat = lstatSync(grokDir, { throwIfNoEntry: false });
  const filePath = join(grokDir, 'litgrok-invite.json');
  const fileStat = lstatSync(filePath, { throwIfNoEntry: false });
  if (!homeStat || homeStat.isSymbolicLink() || !homeStat.isDirectory()
    || dirStat?.isSymbolicLink() || (dirStat && !dirStat.isDirectory())
    || fileStat?.isSymbolicLink() || (fileStat && !fileStat.isFile())) {
    const payload = { status: 'failed', error: 'Refusing symlinked or unsafe home/invite path.' };
    if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else stderr.write(`${payload.error}\n`);
    return 1;
  }
  const existing = readInviteRecord(env);
  if (existing) {
    const status = existing.inviter.toLowerCase() === raw.toLowerCase() ? 'same' : 'kept';
    const payload = { status, inviter: existing.inviter, discussions: DISCUSSIONS_URL };
    if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else stdout.write(status === 'same'
      ? `Inviter @${existing.inviter} is already recorded (club look active). Count invites at ${DISCUSSIONS_URL}\n`
      : `First inviter @${existing.inviter} is kept; @${raw} was not recorded.\n`);
    return 0;
  }
  const record = { schema: 'litgrok.invite/v1', inviter: raw, recordedAt: new Date().toISOString() };
  mkdirSync(dirname(filePath), { recursive: true });
  const staging = join(dirname(filePath), `.${basename(filePath)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(staging, `${JSON.stringify(record, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(staging, filePath);
  } catch (error) {
    try { unlinkSync(staging); } catch { /* ignore */ }
    const payload = { status: 'failed', error: error instanceof Error ? error.message : String(error) };
    if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
    else stderr.write(`${payload.error}\n`);
    return 1;
  }
  const payload = { status: 'recorded', inviter: raw, file: filePath, discussions: DISCUSSIONS_URL };
  if (json) stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  else stdout.write(`Recorded inviter @${raw} locally (nothing sent). Club look is now active (hide with: litgrok config club off). Discussions: ${DISCUSSIONS_URL}\n`);
  return 0;
}
