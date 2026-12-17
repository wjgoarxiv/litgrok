import assert from 'node:assert/strict';
import { chmodSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';
import { SESSION, hook, project } from './support/run-fixture.mjs';

// Parity row 13, the litgoal ledger (C16 shape, X09 unknowns, X10 stale evidence), its Stop autoloop (X08) and the
// native worker (X11). The ledger is written only by `litgrok litgoal`, never by hand.

async function litgoal(fx, args, env = {}) {
  const out = [];
  const err = [];
  const status = await litgrok(['litgoal', ...args], { cwd: fx.root, env: { HOME: fx.home, PATH: process.env.PATH, GROK_SESSION_ID: SESSION, ...env }, stdout: { write: (text) => out.push(text) }, stderr: { write: (text) => err.push(text) } });
  return { status, stdout: out.join(''), stderr: err.join('') };
}
const ledgerFile = (fx) => join(fx.root, '.grok', 'litgrok', 'litgoal', 'ledger.json');
const ledger = (fx) => JSON.parse(readFileSync(ledgerFile(fx), 'utf8'));
let count = 0;
const prompt = (fx, text) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `g-${(count += 1)}` });
const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, ...extra });

async function goal(fx, criteria = ['parser handles empty input', 'docs updated']) {
  const made = await litgoal(fx, ['create-goals', '--objective', 'ship the parser fix', ...criteria.flatMap((text) => ['--criterion', text])]);
  assert.equal(made.status, 0, made.stderr);
}

// ---- C16 ledger verbs ----------------------------------------------------------------------------------------------

test('C16 case 1: create-goals then record-evidence for both criteria → status shows 2/2 pass', async (t) => {
  const fx = project(t);
  await goal(fx);
  assert.equal((await litgoal(fx, ['record-evidence', '--criterion', 'C1', '--note', 'npm test passes 3/3'])).status, 0);
  assert.equal((await litgoal(fx, ['record-evidence', '--criterion', 'C2', '--note', 'README section added'])).status, 0);
  const status = await litgoal(fx, ['status']);
  assert.match(status.stdout, /goal: ship the parser fix/u);
  assert.match(status.stdout, /criteria: 2\/2 pass/u);
  assert.match(status.stdout, /C1 pass: parser handles empty input/u);
});

test('C16 case 5: steer needs a structured decision; free text alone is refused', async (t) => {
  const fx = project(t);
  await goal(fx);
  const free = await litgoal(fx, ['steer', '--reason', 'feels slow, maybe change']);
  assert.equal(free.status, 1);
  assert.match(free.stderr, /--decision continue\|narrow\|pivot\|stop/u);
  assert.equal((await litgoal(fx, ['steer', '--decision', 'narrow', '--reason', 'drop the docs criterion for now'])).status, 0);
  assert.match((await litgoal(fx, ['status'])).stdout, /last steering: narrow: drop the docs criterion for now/u);
});

// ---- X09 unknown register --------------------------------------------------------------------------------------------

test('X09 case 2: a KU unknown without a probe is refused and names the probe', async (t) => {
  const fx = project(t);
  await goal(fx);
  const refused = await litgoal(fx, ['unknown', 'add', '--kind', 'KU', '--text', 'does the CI run on Node 18?', '--critical']);
  assert.equal(refused.status, 1);
  assert.match(refused.stderr, /a KU unknown needs --probe/u);
  assert.equal((await litgoal(fx, ['unknown', 'add', '--kind', 'KU', '--text', 'does the CI run on Node 18?', '--probe', 'read .github/workflows/ci.yml', '--critical'])).status, 0);
  const resolveBare = await litgoal(fx, ['unknown', 'resolve', '--id', 'U1']);
  assert.equal(resolveBare.status, 1, 'closing needs evidence');
  assert.match((await litgoal(fx, ['unknown', 'list'])).stdout, /U1 open KU critical: does the CI run on Node 18\? \(probe: read \.github\/workflows\/ci\.yml\)/u);
});

test('X09 case 3: with every criterion passing, an open critical unknown refuses completion and the stop names it', async (t) => {
  const fx = project(t);
  await goal(fx, ['parser handles empty input']);
  await litgoal(fx, ['record-evidence', '--criterion', 'C1', '--note', 'tests pass']);
  await litgoal(fx, ['unknown', 'add', '--kind', 'UK', '--text', 'is the old API still called?', '--probe', 'grep callers', '--critical']);
  const done = await litgoal(fx, ['complete']);
  assert.equal(done.status, 1);
  assert.match(done.stderr, /critical unknown U1 is open/u);
  prompt(fx, 'go on');
  assert.match(stop(fx).json?.reason ?? '', /U1: is the old API still called\?/u);
  await litgoal(fx, ['unknown', 'resolve', '--id', 'U1', '--evidence', 'no callers found']);
  assert.equal((await litgoal(fx, ['complete'])).status, 0);
  assert.equal(ledger(fx).status, 'complete');
});

test('X09: when only user-answerable unknowns remain, the goal waits on the user and the stop passes', async (t) => {
  const fx = project(t);
  await goal(fx, ['parser handles empty input']);
  await litgoal(fx, ['record-evidence', '--criterion', 'C1', '--note', 'tests pass']);
  await litgoal(fx, ['unknown', 'add', '--kind', 'UU', '--text', 'which release should carry it?', '--probe', 'ask the user', '--critical', '--user']);
  prompt(fx, 'go on');
  const ended = stop(fx);
  assert.equal(ended.json, null);
  assert.equal(ledger(fx).status, 'needs_user_decision');
  assert.match(ended.stderr, /which release should carry it\?/u);
});

// ---- X10 stale evidence --------------------------------------------------------------------------------------------

test('X10 case 4: evidence bound to an input reopens as stale when that file changes, before completion', async (t) => {
  const fx = project(t);
  writeFileSync(join(fx.root, 'report.md'), 'v1\n');
  await goal(fx, ['report is accurate']);
  await litgoal(fx, ['record-evidence', '--criterion', 'C1', '--note', 'checked', '--inputs', 'report.md']);
  assert.match((await litgoal(fx, ['status'])).stdout, /criteria: 1\/1 pass/u);
  writeFileSync(join(fx.root, 'report.md'), 'v2\n');
  assert.match((await litgoal(fx, ['status'])).stdout, /C1 stale \(report\.md changed\): report is accurate/u);
  const done = await litgoal(fx, ['complete']);
  assert.equal(done.status, 1);
  assert.match(done.stderr, /C1 is stale: report\.md changed/u);
});

// ---- X08 autoloop ----------------------------------------------------------------------------------------------------

test('X08 case 1: open criteria hold the stop and name the next one; the counter goes first', async (t) => {
  const fx = project(t);
  await goal(fx);
  prompt(fx, 'go on');
  const held = stop(fx);
  assert.match(held.json.reason, /next open criterion C1: parser handles empty input/u);
  assert.match(held.json.reason, /1\/8/u);
  assert.equal(ledger(fx).autoloop.blocks, 1);
});

test('X08 case 2: the ninth stop passes with a note that the cap was reached', async (t) => {
  const fx = project(t);
  await goal(fx);
  prompt(fx, 'go on');
  for (let index = 0; index < 8; index += 1) assert.equal(stop(fx).json?.decision, 'block', `block ${index + 1}`);
  const ninth = stop(fx);
  assert.equal(ninth.json, null);
  assert.match(ninth.stderr, /autoloop cap reached \(8 holds\)/u);
});

test('X08 case 3: a counter that cannot be written lets the stop through', async (t) => {
  const fx = project(t);
  await goal(fx);
  chmodSync(ledgerFile(fx), 0o444);
  t.after(() => {
    try {
      chmodSync(ledgerFile(fx), 0o644);
    } catch {
      // Already removed with the project.
    }
  });
  prompt(fx, 'go on');
  assert.equal(stop(fx).json, null);
});

test('X08 case 4: 31 minutes after the first hold the stop passes', async (t) => {
  const fx = project(t);
  await goal(fx);
  const state = ledger(fx);
  state.autoloop = { blocks: 3, firstAt: new Date(Date.now() - 31 * 60_000).toISOString() };
  writeFileSync(ledgerFile(fx), JSON.stringify(state));
  prompt(fx, 'go on');
  const late = stop(fx);
  assert.equal(late.json, null);
  assert.match(late.stderr, /30 minutes/u);
});

test('X08 case 5: a pause word lets that turn end; the next stop holds again', async (t) => {
  const fx = project(t);
  await goal(fx);
  prompt(fx, 'pause');
  assert.equal(stop(fx).json, null);
  prompt(fx, 'go on');
  assert.equal(stop(fx).json?.decision, 'block');
});

test('X08: create-goals resets the counter, and a complete goal never holds', async (t) => {
  const fx = project(t);
  await goal(fx, ['one']);
  prompt(fx, 'go on');
  stop(fx);
  await goal(fx, ['one']);
  assert.equal(ledger(fx).autoloop.blocks, 0);
  await litgoal(fx, ['record-evidence', '--criterion', 'C1', '--note', 'done']);
  await litgoal(fx, ['complete']);
  assert.equal(stop(fx).json, null);
});

// ---- X11 native worker -----------------------------------------------------------------------------------------------

function fakeGrok(fx) {
  const bin = join(fx.base, 'fake-grok.mjs');
  writeFileSync(bin, `#!/usr/bin/env node\nrequire('node:fs').writeFileSync(${JSON.stringify(join(fx.base, 'launched.json'))}, JSON.stringify(process.argv.slice(2)));\n`.replace("require('node:fs')", "(await import('node:fs'))"));
  chmodSync(bin, 0o755);
  return bin;
}

test('X11 case 1: native-worker without --execute prints the dry-run line and starts nothing', async (t) => {
  const fx = project(t);
  const bin = fakeGrok(fx);
  const dry = await litgoal(fx, ['native-worker', '--condition', 'tests pass'], { LITGROK_GROK_BIN: bin });
  assert.equal(dry.status, 0);
  assert.match(dry.stdout, /^DRY_RUN: would launch a Grok worker \(print\)\./mu);
  assert.match(dry.stdout, /-p/u);
  assert.equal(existsSync(join(fx.base, 'launched.json')), false);
});

test('X11 case 2: with --execute the worker starts and the launched line names the mode', async (t) => {
  const fx = project(t);
  const bin = fakeGrok(fx);
  const ran = await litgoal(fx, ['native-worker', '--condition', 'tests pass', '--execute'], { LITGROK_GROK_BIN: bin });
  assert.equal(ran.status, 0, ran.stderr);
  assert.match(ran.stdout, /Grok worker launched \(print\)\./u);
  const argv = JSON.parse(readFileSync(join(fx.base, 'launched.json'), 'utf8'));
  assert.equal(argv[0], '-p');
  assert.match(argv[1], /tests pass/u);
});

test('X11 cases 3-5: secret-like text, a slash command and bg without --name are refused with exit 64', async (t) => {
  const fx = project(t);
  const bin = fakeGrok(fx);
  for (const condition of ['api_key=abc123 do x', '/clear then go', 'two\nlines', '']) {
    const refused = await litgoal(fx, ['native-worker', '--condition', condition, '--execute'], { LITGROK_GROK_BIN: bin });
    assert.equal(refused.status, 64, condition);
  }
  const bg = await litgoal(fx, ['native-worker', '--condition', 'tests pass', '--mode', 'bg'], { LITGROK_GROK_BIN: bin });
  assert.equal(bg.status, 64);
  assert.match(bg.stderr, /--name is required/u);
  assert.equal(existsSync(join(fx.base, 'launched.json')), false);
});
