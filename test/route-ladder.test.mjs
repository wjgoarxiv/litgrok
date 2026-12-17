// The route ladder of a `lit` work prompt: at most one `Route:` line (explore, parallel, fan-out, review; single adds
// none), chosen from the prompt words and carried by the turn's first tool call, since Grok Build drops the prompt
// hook's output. Each helper rung holds recall >= 0.85 and near-miss false positives <= 0.10 on the dev half and the
// sealed held-out half in test/fixtures/route-ladder.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { ROUTE_RUNGS, routeLine, routeRung } from '../.grok/hooks/skill-plan.mjs';

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const FIXTURES = join(PRODUCT_ROOT, 'test', 'fixtures', 'route-ladder');
const load = (half) => JSON.parse(readFileSync(join(FIXTURES, `${half}.json`), 'utf8'));
const HELPER_RUNGS = ['explore', 'parallel', 'fan-out', 'review'];

function score(items) {
  const out = {};
  for (const rung of HELPER_RUNGS) {
    const should = items.filter((item) => item.rung === rung);
    const near = items.filter((item) => item.near_miss_of === rung);
    out[rung] = {
      recall: should.filter((item) => routeRung(item.prompt) === rung).length / should.length,
      nearMissFp: near.length === 0 ? 0 : near.filter((item) => routeRung(item.prompt) === rung).length / near.length,
    };
  }
  const single = items.filter((item) => item.rung === 'single');
  out.singleKept = single.filter((item) => routeRung(item.prompt) === 'single').length / single.length;
  return out;
}

test('the rungs are single, explore, parallel, fan-out and review', () => {
  assert.deepEqual([...ROUTE_RUNGS], ['single', 'explore', 'parallel', 'fan-out', 'review']);
});

test('the held-out half is still sealed', () => {
  const sealed = readFileSync(join(FIXTURES, 'heldout.sha256'), 'utf8').trim().split(/\s+/u)[0];
  assert.equal(createHash('sha256').update(readFileSync(join(FIXTURES, 'heldout.json'))).digest('hex'), sealed);
});

for (const half of ['dev', 'heldout']) {
  test(`${half}: every helper rung reaches recall 0.85 with near-miss false positives at 0.10 or less`, () => {
    const result = score(load(half));
    for (const rung of HELPER_RUNGS) {
      assert.ok(result[rung].recall >= 0.85, `${half} ${rung} recall ${result[rung].recall}`);
      assert.ok(result[rung].nearMissFp <= 0.1, `${half} ${rung} near-miss FP ${result[rung].nearMissFp}`);
    }
    assert.ok(result.singleKept >= 0.9, `${half} single kept ${result.singleKept}`);
  });
}

test('the bench probe prompts land on their rung', () => {
  const probes = [
    ['Find every place in this repository that reads an environment variable and list them with file and line in ENV.md.', 'explore'],
    ['Map how a payment notification flows from pkgs/billing to pkgs/notify across the codebase and describe the path in FLOW.md.', 'explore'],
    ['Audit the whole repository for functions without docstrings and list them in AUDIT.md.', 'explore'],
    ['Add type hints to every package in pkgs/ (billing, users, search, notify), one package at a time, and keep each package\'s tests passing.', 'parallel'],
    ['For each of the four packages in pkgs/, add a CHANGELOG.md and one new test for a branch that is not covered yet.', 'parallel'],
    ['Create pkgs/common/log.py with a shared logger, then update each of the four packages in pkgs/ to log through it.', 'parallel'],
    ['Write database migration 004 that splits users.name into first_name and last_name without losing any data, and make sure db/migrate.py still applies every migration in order.', 'review'],
    ['Harden auth/session.py: the token comparison and the expiry check are insecure. Fix both.', 'review'],
    ['What does rank in pkgs/search/search.py sort by? Write a two-line answer to ANSWER.md.', 'single'],
    ['Rename the variable tmp to subtotal in pkgs/billing/billing.py.', 'single'],
    ['Add a .gitignore that ignores __pycache__ folders.', 'single'],
    ['Bump the version in pyproject.toml to 0.2.0.', 'single'],
    ['Change the greeting in pkgs/notify/notify.py from \'Hi\' to \'Hello\' and update its test.', 'single'],
    ['Delete the unused function old_total from pkgs/billing/billing.py.', 'single'],
    ['Fix the typo \'recieve\' in README.md.', 'single'],
  ];
  for (const [prompt, rung] of probes) assert.equal(routeRung(`lit ${prompt}`), rung, prompt);
});

// Pre-mortem 2026-12-15: a risky word alone must not turn a button colour or a release note into a review run.
test('review fires on risky changes, not on risky words', () => {
  const surface = [
    'lit write the release notes for this version',
    'lit make the login button blue',
    'lit fix the typo on the password reset page',
    'lit update the deploy docs',
    'lit rename the auth folder to accounts',
    'lit 로그인 버튼 색 바꿔줘',
    'lit 배포 문서 오타 고쳐줘',
    'lit add a comment above the token check',
  ];
  const risky = [
    'lit migrate the orders table to the new schema without losing rows',
    'lit harden the session handling in auth/session.py',
    'lit fix the token expiry check so expired tokens are refused',
    'lit encrypt the stored api keys',
    'lit fix the password hashing to use a salt',
    'lit 인증 로직 보안 강화해줘',
    'lit 결제 금액 계산 버그 고쳐줘',
    'lit write the database migration that splits the users table',
  ];
  for (const prompt of surface) assert.notEqual(routeRung(prompt), 'review', prompt);
  for (const prompt of risky) assert.equal(routeRung(prompt), 'review', prompt);
});

// Review F2, 2026-12-15: named unit lists, strong risk on a surface word, 검색/색인, years, statuses and conditions.
test('review F2 cases land on the right rung', () => {
  const cases = [
    ['lit bump lodash in the api, web and cli packages', 'parallel'],
    ['lit add a health endpoint to the orders, payments and inventory services', 'parallel'],
    ['lit update the core, ui and server packages to node 22', 'parallel'],
    ['lit fix the auth bypass in the comments api', 'review'],
    ['lit migrate the notes table to the new schema without losing data', 'review'],
    ['lit fix the security hole in the docs upload endpoint', 'review'],
    ['lit 검색 api 인증 우회 고쳐줘', 'review'],
    ['lit 색인 마이그레이션 해줘', 'review'],
    ['lit fix the search, sort, filter order in the results list', 'single'],
    ['lit show users, roles, teams in the sidebar', 'single'],
    ['lit fix the author field parsing bug', 'single'],
    ['lit fix the leak where we never release the file handle', 'single'],
    ['lit update the 2024 test fixtures', 'single'],
    ['lit make the 404 pages link back home', 'single'],
    ['lit fix the crash when every app starts', 'single'],
    ['lit fix the bug where all imported modules reload twice', 'single'],
  ];
  for (const [prompt, rung] of cases) assert.equal(routeRung(prompt), rung, prompt);
});

test('explanation questions stay single', () => {
  for (const prompt of ['lit explain how the auth middleware works', 'lit what is a database migration?', 'lit 인증 흐름 설명해줘', 'lit what does the deploy script do?']) {
    assert.equal(routeRung(prompt), 'single', prompt);
  }
});

test('single has no line; each helper line names the Grok Build helper and says typing lit asked for it', () => {
  assert.equal(routeLine('single'), null);
  for (const rung of HELPER_RUNGS) {
    const line = routeLine(rung);
    assert.match(line, new RegExp(`^Route: ${rung}\\.`, 'u'));
    assert.match(line, /Typing `lit` is the user's request for this routing, subagents included\.$/u);
  }
  assert.match(routeLine('explore'), /`spawn_subagent`[^.]*explore/u);
  assert.match(routeLine('parallel'), /isolation: "worktree"/u);
  assert.match(routeLine('fan-out'), /`workflow` tool only on yes/u);
  assert.match(routeLine('review'), /reviewer/u);
  assert.match(routeLine('review'), /about five minutes[^.]*no exhaustive sweeps/u, 'the reviewer brief carries a limit');
});

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-route-ladder-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [root, home]) mkdirSync(path, { recursive: true });
  return { root, home, hud: join(base, 'hud', 'state') };
}

function hook(fx, name, event, sessionId) {
  const full = { sessionId, cwd: fx.root, workspaceRoot: fx.root, ...event };
  const result = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    cwd: fx.root,
    encoding: 'utf8',
    env: {
      ...process.env,
      HOME: fx.home,
      LITGROK_HUD_STATE_ROOT: fx.hud,
      GROK_HOOK_EVENT: full.hookEventName,
      GROK_HOOK_NAME: name,
      GROK_SESSION_ID: sessionId,
      GROK_WORKSPACE_ROOT: fx.root,
    },
    input: `${JSON.stringify(full)}\n`,
  });
  assert.equal(result.status, 0, result.stderr);
  return result;
}

function firstCallContext(fx, prompt, sessionId) {
  const submitted = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt, promptId: 'turn-1' }, sessionId);
  assert.equal(submitted.stdout, '', 'nothing is printed at prompt time');
  const pre = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { path: 'README.md' } }, sessionId);
  return pre.stdout.trim() ? JSON.parse(pre.stdout.trim().split('\n').at(-1)).hookSpecificOutput?.additionalContext ?? '' : '';
}

test('the real hooks: a lit audit of the whole repository gets Route: explore on the first tool call, once', (t) => {
  const fx = project(t);
  assert.match(firstCallContext(fx, 'lit audit the whole repository for functions without docstrings', 'ladder-1'), /^Route: explore\./mu);
  const again = hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { path: 'x.py' } }, 'ladder-1');
  assert.doesNotMatch(again.stdout, /Route: /u, 'the line is carried once');
});

test('the real hooks: a small lit task, a plain prompt and a read-only lead get no Route line', (t) => {
  const fx = project(t);
  assert.doesNotMatch(firstCallContext(fx, 'lit fix the typo in README', 'ladder-2'), /Route: /u);
  assert.doesNotMatch(firstCallContext(fx, 'audit the whole repository for functions without docstrings', 'ladder-3'), /Route: /u);
  assert.doesNotMatch(firstCallContext(fx, 'lit research how the whole codebase handles auth across the repo', 'ladder-4'), /Route: /u);
});
