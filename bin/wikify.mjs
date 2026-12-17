// C10: `litgrok wikify <capture|save|review|query|config>` — cooperative project-local knowledge store.
// Stored under `.grok/litgrok/wikify/` inside the project root. Same uid is not a tamper-proof boundary.

import { randomUUID } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, unlinkSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';

const VALID_KINDS = new Set(['fact', 'decision', 'failure', 'risk', 'rule', 'checkpoint']);
const VALID_STATES = new Set(['accepted', 'rejected', 'stale']);

const WIKIFY_USAGE = [
  'Usage: litgrok wikify <capture|save|review|query|config> [...args]',
  '  capture --event-json \'<json>\' [--root <dir>] [--json]',
  '  save --id <id> [--root <dir>] [--json]',
  '  review --id <id> --state <accepted|rejected|stale> [--root <dir>] [--json]',
  '  query [--text <query>] [--budget <chars>] [--root <dir>]',
  '  config --capture <on|off> [--root <dir>] [--json]',
  '',
].join('\n');

function storeDir(root) {
  return join(root, '.grok', 'litgrok', 'wikify');
}

function readJson(path, fallback) {
  if (!existsSync(path)) return fallback;
  try {
    const stat = lstatSync(path);
    if (!stat.isFile() || stat.isSymbolicLink()) return fallback;
    return JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    return fallback;
  }
}

function writeJsonAtomic(path, data) {
  const dir = dirname(path);
  mkdirSync(dir, { recursive: true });
  const stat = lstatSync(path, { throwIfNoEntry: false });
  if (stat?.isSymbolicLink() || (stat && !stat.isFile())) {
    throw new Error(`Refusing unsafe path: ${path}`);
  }
  const tmp = join(dir, `.${basename(path)}.${randomUUID()}.tmp`);
  try {
    writeFileSync(tmp, `${JSON.stringify(data, null, 2)}\n`, { flag: 'wx', mode: 0o600 });
    renameSync(tmp, path);
  } catch (error) {
    try { unlinkSync(tmp); } catch { /* ignore */ }
    throw error;
  }
}

function parseOpts(args) {
  const opts = { json: false };
  for (let i = 0; i < args.length; i += 1) {
    const arg = args[i];
    if (arg === '--json') opts.json = true;
    else if (arg.startsWith('--')) {
      const val = args[i + 1];
      if (val === undefined || val.startsWith('--')) return null;
      opts[arg.slice(2)] = val;
      i += 1;
    } else return null;
  }
  return opts;
}

export function runWikify(args, { cwd = process.cwd(), stdout = process.stdout, stderr = process.stderr } = {}) {
  const [verb, ...rest] = args;
  if (!verb || verb === '--help' || verb === '-h') {
    stdout.write(WIKIFY_USAGE);
    return 0;
  }
  const opts = parseOpts(rest);
  if (!opts) {
    stderr.write(WIKIFY_USAGE);
    return 64;
  }
  const root = opts.root ? resolve(cwd, opts.root) : cwd;
  const dir = storeDir(root);
  const recordsFile = join(dir, 'records.json');
  const configFile = join(dir, 'config.json');

  if (verb === 'config') {
    if (!['on', 'off'].includes(opts.capture)) {
      stderr.write('litgrok wikify config requires --capture on|off\n');
      return 64;
    }
    const cfg = { schema: 'litgrok.wikify-config/v1', capture: opts.capture };
    writeJsonAtomic(configFile, cfg);
    stdout.write(opts.json ? `${JSON.stringify(cfg, null, 2)}\n` : `wikify capture: ${cfg.capture}\n`);
    return 0;
  }

  if (verb === 'capture') {
    const cfg = readJson(configFile, { capture: 'on' });
    if (cfg.capture === 'off') {
      stderr.write('litgrok wikify capture: capture is off (enable with: litgrok wikify config --capture on)\n');
      return 1;
    }
    let event;
    try {
      event = JSON.parse(opts['event-json'] ?? '');
    } catch {
      stderr.write('litgrok wikify capture: invalid --event-json\n');
      return 64;
    }
    if (!event || typeof event !== 'object' || !VALID_KINDS.has(event.kind) || typeof event.title !== 'string' || !event.title.trim()) {
      stderr.write(`litgrok wikify capture: event requires kind (${[...VALID_KINDS].join('|')}) and non-empty title\n`);
      return 64;
    }
    const records = readJson(recordsFile, []);
    const record = {
      id: `W${records.length + 1}`,
      kind: event.kind,
      title: event.title.trim(),
      summary: typeof event.summary === 'string' ? event.summary.trim() : '',
      source: typeof event.source === 'string' ? event.source.trim() : null,
      state: 'review-needed',
      capturedAt: new Date().toISOString(),
    };
    records.push(record);
    writeJsonAtomic(recordsFile, records);
    stdout.write(opts.json ? `${JSON.stringify(record, null, 2)}\n` : `captured ${record.id} (${record.state}): ${record.title}\n`);
    return 0;
  }

  if (verb === 'save' || verb === 'review') {
    if (!opts.id) {
      stderr.write(`litgrok wikify ${verb} requires --id <id>\n`);
      return 64;
    }
    const targetState = verb === 'save' ? 'accepted' : opts.state;
    if (!VALID_STATES.has(targetState)) {
      stderr.write(`litgrok wikify review requires --state ${[...VALID_STATES].join('|')}\n`);
      return 64;
    }
    const records = readJson(recordsFile, []);
    const found = records.find((item) => item.id === opts.id);
    if (!found) {
      stderr.write(`litgrok wikify ${verb}: no record ${opts.id}\n`);
      return 1;
    }
    found.state = targetState;
    found.reviewedAt = new Date().toISOString();
    writeJsonAtomic(recordsFile, records);
    stdout.write(opts.json ? `${JSON.stringify(found, null, 2)}\n` : `${found.id} -> ${found.state}\n`);
    return 0;
  }

  if (verb === 'query') {
    const budget = opts.budget !== undefined ? Number.parseInt(opts.budget, 10) : 2000;
    if (!Number.isFinite(budget) || budget <= 0) {
      stderr.write('litgrok wikify query: --budget must be a positive integer\n');
      return 64;
    }
    const needle = typeof opts.text === 'string' ? opts.text.trim().toLowerCase() : '';
    const records = readJson(recordsFile, []).filter((item) => item.state === 'accepted');
    const matched = needle
      ? records.filter((item) => `${item.title} ${item.summary} ${item.kind}`.toLowerCase().includes(needle))
      : records;
    let output = '';
    for (const item of matched) {
      const line = `- [${item.id}] (${item.kind}) ${item.title}${item.summary ? `: ${item.summary}` : ''}\n`;
      if (output.length + line.length > budget) break;
      output += line;
    }
    stdout.write(output);
    return 0;
  }

  stderr.write(WIKIFY_USAGE);
  return 64;
}
