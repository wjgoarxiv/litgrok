// A throwaway project with a two-row plan and a private HOME, and in-process start-work guard calls against it. Tests
// that need the hook processes drive them through `hook`; most guard cases call the guard functions directly.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { guardEditCall, guardShellCall, readRun, startRun } from '../../.grok/hooks/start-work-run.mjs';
import { pinAskMode } from './ask-mode.mjs';

export const PRODUCT_ROOT = dirname(dirname(dirname(fileURLToPath(import.meta.url))));
export const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
export const SESSION = 'session-fixture';

export function writePlan(root, rows = ['First row', 'Second row'], { check = 'node check.mjs', extra = '', ticked = [], notes = {} } = {}) {
  const todo = rows.map((title, index) => {
    const id = String(index + 1);
    const row = `- [${ticked.includes(id) ? 'x' : ' '}] ${id}. ${title}`;
    return notes[id] ? `${row}\n  ${notes[id]}` : row;
  });
  const done = check === null ? '' : `\n## Done when\n\n- check: \`${check}\`\n`;
  writeFileSync(join(root, 'plans', 'p.md'), `# p\n\n${extra}\n## Todos\n\n${todo.join('\n')}\n${done}`);
}

export function project(t, { ask = false, check, extra = '' } = {}) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-fixture-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [root, home, join(root, 'src'), join(root, 'plans')]) mkdirSync(path, { recursive: true });
  if (ask) pinAskMode(home);
  spawnSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  writeFileSync(join(root, 'src', 'a.mjs'), 'export const a = 1;\n');
  writeFileSync(join(root, 'f.txt'), 'one two\n');
  writeFileSync(join(root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({ name: 'fixture', scripts: { test: 'node check.mjs' } })}\n`);
  spawnSync('git', ['add', '-A'], { cwd: root });
  spawnSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base'], { cwd: root });
  writePlan(root, undefined, { check, extra });
  return { base, root, home, hud: join(base, 'hud', 'state') };
}

export const envOf = (fx) => ({ HOME: fx.home });

export function begin(fx) {
  const started = startRun({ projectRoot: fx.root, sessionId: SESSION, planPath: 'plans/p.md', env: envOf(fx) });
  assert.ok(started.run, JSON.stringify(started));
  return started.run;
}

export const guard = (fx, command) => guardShellCall({ projectRoot: fx.root, sessionId: SESSION, command, cwd: fx.root, event: {}, env: envOf(fx) });
export const guardEdit = (fx, toolName, path) => guardEditCall({ projectRoot: fx.root, sessionId: SESSION, toolName, toolInput: { file_path: path }, event: {}, env: envOf(fx) });
export const current = (fx) => readRun(fx.root);

/** Both run modes, each with a fresh project and a started run. */
export function eachMode(t, body) {
  for (const ask of [false, true]) {
    const fx = project(t, { ask });
    begin(fx);
    assert.equal(current(fx).autonomy, ask ? 'ask' : 'zero-touch');
    body(fx, ask ? 'ask' : 'zero-touch');
  }
}

export function hook(fx, name, event, env = {}) {
  const full = { sessionId: SESSION, cwd: fx.root, workspaceRoot: fx.root, ...event };
  const result = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    cwd: fx.root,
    encoding: 'utf8',
    env: { ...process.env, HOME: fx.home, LITGROK_HUD_STATE_ROOT: fx.hud, GROK_HOOK_EVENT: full.hookEventName, GROK_HOOK_NAME: name, GROK_SESSION_ID: full.sessionId, GROK_WORKSPACE_ROOT: full.workspaceRoot, ...env },
    input: `${JSON.stringify(full)}\n`,
  });
  // A hook that answers in JSON writes it as its last line; SessionStart writes plain text, which has no JSON.
  const last = result.stdout.trim().split('\n').at(-1) ?? '';
  const json = last.startsWith('{') ? JSON.parse(last) : null;
  return { ...result, json };
}
