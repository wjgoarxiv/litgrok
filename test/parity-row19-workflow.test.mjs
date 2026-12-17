import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { startRun } from '../.grok/hooks/start-work-run.mjs';
import { run as litgrok } from '../bin/litgrok.mjs';

function makeEnv(t) {
  const base = mkdtempSync(join(tmpdir(), 'litgrok-r19-wf-'));
  const home = join(base, 'home');
  const root = join(base, 'proj');
  mkdirSync(home, { recursive: true });
  mkdirSync(root, { recursive: true });
  t.after(() => rmSync(base, { recursive: true, force: true }));
  return { base, home, root };
}

async function cli(fx, args, extraEnv = {}) {
  const out = [];
  const err = [];
  const status = await litgrok(args, {
    cwd: fx.root,
    env: { HOME: fx.home, PATH: process.env.PATH, LANG: 'C', LC_ALL: 'C', TERM: 'dumb', ...extraEnv },
    stdin: { isTTY: false },
    stdout: { isTTY: false, write: (text) => { out.push(String(text)); return true; } },
    stderr: { isTTY: false, write: (text) => { err.push(String(text)); return true; } },
  });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

// ---- C10: wikify -----------------------------------------------------------------------------------------------------

test('C10: wikify capture, save, review, query (accepted-only), and config work end-to-end', async (t) => {
  const fx = makeEnv(t);
  const cap = await cli(fx, ['wikify', 'capture', '--event-json', JSON.stringify({ kind: 'decision', title: 'Use ESM', summary: 'Keep all scripts ESM' }), '--json']);
  assert.equal(cap.status, 0, cap.stderr);
  const rec = JSON.parse(cap.stdout);
  assert.equal(rec.state, 'review-needed');
  assert.ok(rec.id);

  // Query before acceptance returns no accepted records.
  const qBefore = await cli(fx, ['wikify', 'query', '--text', 'ESM']);
  assert.equal(qBefore.status, 0, qBefore.stderr);
  assert.doesNotMatch(qBefore.stdout, /Use ESM/u);

  // Save promotes to accepted.
  const saved = await cli(fx, ['wikify', 'save', '--id', rec.id, '--json']);
  assert.equal(saved.status, 0, saved.stderr);
  assert.equal(JSON.parse(saved.stdout).state, 'accepted');

  // Query now returns the accepted record.
  const qAfter = await cli(fx, ['wikify', 'query', '--text', 'ESM', '--budget', '500']);
  assert.equal(qAfter.status, 0, qAfter.stderr);
  assert.match(qAfter.stdout, /Use ESM/u);

  // Review marks stale; query excludes it again.
  const rev = await cli(fx, ['wikify', 'review', '--id', rec.id, '--state', 'stale', '--json']);
  assert.equal(rev.status, 0, rev.stderr);
  assert.equal(JSON.parse(rev.stdout).state, 'stale');
  const qStale = await cli(fx, ['wikify', 'query', '--text', 'ESM']);
  assert.doesNotMatch(qStale.stdout, /Use ESM/u);

  // Config capture off blocks new captures.
  const cfgOff = await cli(fx, ['wikify', 'config', '--capture', 'off', '--json']);
  assert.equal(cfgOff.status, 0, cfgOff.stderr);
  assert.equal(JSON.parse(cfgOff.stdout).capture, 'off');
  const capBlocked = await cli(fx, ['wikify', 'capture', '--event-json', JSON.stringify({ kind: 'fact', title: 'X', summary: 'Y' })]);
  assert.equal(capBlocked.status, 1);
});

// ---- C12: workflow-check and workflow-stage --------------------------------------------------------------------------

test('C12: workflow-check reports pass/fail read-only; workflow-stage updates session snapshot without paths or prompts', async (t) => {
  const fx = makeEnv(t);
  // Missing hooks/rules/skills -> FAIL
  const failRes = await cli(fx, ['workflow-check']);
  assert.equal(failRes.status, 1);
  assert.match(failRes.stdout, /WORKFLOW_CHECK_FAIL/u);
  assert.match(failRes.stdout, /missing=/u);

  // Install into project -> PASS
  await cli(fx, ['install', '--yes']);
  const passRes = await cli(fx, ['workflow-check']);
  assert.equal(passRes.status, 0, passRes.stderr);
  assert.match(passRes.stdout, /WORKFLOW_CHECK_PASS/u);

  // workflow-stage valid
  const stg = await cli(fx, ['workflow-stage', 'loop', 'RED', '--n', '1', '--total', '3', '--session', 'sess-wf-1']);
  assert.equal(stg.status, 0, stg.stderr);
  const hash = createHash('sha256').update('sess-wf-1').digest('hex').slice(0, 32);
  const wfFile = join(fx.root, '.grok', 'litgrok', 'session-ledger', `${hash}.workflow.json`);
  const savedText = readFileSync(wfFile, 'utf8');
  const saved = JSON.parse(savedText);
  assert.equal(saved.stage, 'work');
  assert.equal(saved.detail?.family, 'loop');
  assert.equal(saved.detail?.phase, 'RED');
  assert.doesNotMatch(savedText, new RegExp(fx.root.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&'), 'u'), 'stage record must not store file paths');

  // workflow-stage invalid
  const bad = await cli(fx, ['workflow-stage', 'loop', 'NOPE', '--session', 'sess-wf-1']);
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /RED/u);
});

// ---- C16: litgoal checkpoint, record-review-blockers, --reviewed -----------------------------------------------------

test('C16: litgoal checkpoint, record-review-blockers and --reviewed work on the ledger', async (t) => {
  const fx = makeEnv(t);
  writeFileSync(join(fx.root, 'report.md'), 'draft 1\n');
  assert.equal((await cli(fx, ['litgoal', 'create-goals', '--objective', 'ship v1', '--criterion', 'report checked'])).status, 0);

  const cp = await cli(fx, ['litgoal', 'checkpoint', '--note', 'halfway done']);
  assert.equal(cp.status, 0, cp.stderr);
  assert.match((await cli(fx, ['litgoal', 'status'])).stdout, /halfway done/u);

  const ev = await cli(fx, ['litgoal', 'record-evidence', '--criterion', 'C1', '--note', 'verified', '--reviewed', 'report.md']);
  assert.equal(ev.status, 0, ev.stderr);

  const blk = await cli(fx, ['litgoal', 'record-review-blockers', '--blocker', 'missing edge test']);
  assert.equal(blk.status, 0, blk.stderr);
  const blockedComplete = await cli(fx, ['litgoal', 'complete']);
  assert.equal(blockedComplete.status, 1);
  assert.match(blockedComplete.stderr, /missing edge test/u);

  const clr = await cli(fx, ['litgoal', 'record-review-blockers', '--clear']);
  assert.equal(clr.status, 0, clr.stderr);
  assert.equal((await cli(fx, ['litgoal', 'complete'])).status, 0);
});

// ---- Y02: start-work-next --------------------------------------------------------------------------------------------

test('Y02: start-work-next prints next active continuation line and is silent when no run is active', async (t) => {
  const fx = makeEnv(t);
  const none = await cli(fx, ['start-work-next']);
  assert.equal(none.status, 0, none.stderr);
  assert.equal(none.stdout, '');

  mkdirSync(join(fx.root, 'plans'), { recursive: true });
  writeFileSync(join(fx.root, 'plans', 'demo.md'), '# Demo Plan\n\n## Todos\n- [x] 1. First step\n- [ ] 2. Skipped step\n  BLOCKED: waits on a key\n- [ ] 3. Wire parser\n');
  // The run file comes from the hook's own writer, so the test sees the shape a real run stores.
  startRun({ projectRoot: fx.root, sessionId: 'sess-sw-1', planPath: 'plans/demo.md', env: { HOME: fx.home } });

  const next = await cli(fx, ['start-work-next', '--session-id', 'sess-sw-1']);
  assert.equal(next.status, 0, next.stderr);
  assert.match(next.stdout, /plans\/demo\.md/u);
  assert.match(next.stdout, /3\. Wire parser/u);
  assert.doesNotMatch(next.stdout, /Skipped step/u);

  const anyone = await cli(fx, ['start-work-next']);
  assert.match(anyone.stdout, /3\. Wire parser/u);
  const other = await cli(fx, ['start-work-next', '--session-id', 'sess-other']);
  assert.equal(other.stdout, '');
});
