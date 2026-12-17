import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { checkArgv } from '../.grok/hooks/start-work-run.mjs';
import { isOutward } from '../.grok/hooks/start-work-shell.mjs';
import { readWorkflowState } from '../.grok/hooks/workflow-stage.mjs';
import { lintCondition } from '../.grok/skills/lit-plan/scripts/goal-condition.mjs';
import { SESSION, current, eachMode, guard, hook, project, writePlan } from './support/run-fixture.mjs';

// Parity row 13, the backlog bugs found in the reference product's security review, checked against this product.

const PUSH = 'git pu' + 'sh';

test('9.185 pmset -g and caffeinate -t N are reads in both modes; other forms are not', (t) => {
  eachMode(t, (fx, mode) => {
    for (const command of ['pmset -g', 'pmset -g batt', 'caffeinate -t 5']) assert.equal(guard(fx, command).allow, true, `${mode}: ${command}`);
    // Zero-touch runs any local step it does not refuse, so only ask mode is asked to hold another form.
    if (mode === 'ask') for (const command of ['pmset sleep 0', 'caffeinate -t 5 ' + PUSH]) assert.equal(guard(fx, command).allow, false, `${mode}: ${command}`);
    assert.equal(guard(fx, 'caffeinate -t 5 ' + PUSH).allow, false, `${mode}: a forbidden command behind caffeinate`);
  });
});

test('9.186a text that only mentions an outward command is no such command', () => {
  const where = { cwd: '/tmp/p', projectRoot: '/tmp/p' };
  assert.equal(isOutward(`echo "${PUSH}"`, where), false);
  assert.equal(isOutward(`grep -n "npm ${'pub' + 'lish'}" README.md`, where), false);
  assert.equal(isOutward(PUSH, where), true);
});

test('9.186b a zero-touch end report uses real line breaks', (t) => {
  const fx = project(t);
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'start-work plans/p.md', promptId: 'b-1' });
  writePlan(fx.root, undefined, { notes: { 1: 'BLOCKED: needs a key', 2: 'BLOCKED: after row 1' } });
  const result = hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'b-1' });
  assert.equal(current(fx).status, 'ended');
  assert.match(result.json.reason, /ended by itself[^\n]*\nBlocked:/u);
  assert.doesNotMatch(result.json.reason, /\\n/u);
});

test('9.186c the workflow row leaves the running stage on the stop that closed the run', (t) => {
  const fx = project(t);
  hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'start-work plans/p.md', promptId: 'c-1' });
  writePlan(fx.root, undefined, { ticked: ['1', '2'] });
  const closing = hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'c-1' });
  assert.equal(closing.json?.decision, 'block', 'the completion line is relayed');
  assert.equal(current(fx).status, 'completed');
  const key = createHash('sha256').update(SESSION).digest('hex').slice(0, 32);
  const row = readWorkflowState(join(fx.root, '.grok', 'litgrok', 'session-ledger', `${key}.workflow.json`), SESSION);
  assert.equal(row.ended, true, 'the card does not keep showing a running stage');
});

test('9.184 the plan skill\'s own scripts under a user install run inside a run, in both modes', (t) => {
  eachMode(t, (fx, mode) => {
    const scripts = join(fx.home, '.grok', 'skills', 'lit-plan', 'scripts');
    mkdirSync(scripts, { recursive: true });
    writeFileSync(join(scripts, 'scaffold-plan.mjs'), 'process.exit(0);\n');
    assert.equal(guard(fx, `node ${join(scripts, 'scaffold-plan.mjs')} --check plans/p.md`).allow, true, mode);
  });
});

test('9.189 python3 -m unittest is a goal check and a run check; python3 -c stays refused', (t) => {
  for (const check of ['python3 -m unittest', 'python3 -m unittest discover -s tests', 'python -m unittest']) {
    assert.equal(lintCondition('', check).ok, true, check);
    assert.ok(checkArgv(check, '/tmp'), check);
  }
  assert.equal(lintCondition('', 'python3 -c 1').ok, false);
  assert.equal(checkArgv('python3 -c 1', '/tmp'), null);
  // As the plan's Done-when check, the run lets it run unasked in both modes.
  for (const ask of [false, true]) {
    const fx = project(t, { ask, check: 'python3 -m unittest' });
    hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: 'start-work plans/p.md', promptId: 'u-1' });
    assert.equal(guard(fx, 'python3 -m unittest').allow, true, ask ? 'ask' : 'zero-touch');
  }
});
