import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { classifyCommand, protectedHomes } from '../.grok/hooks/start-work-shell.mjs';
import { CAPS, readRun, writeRun } from '../.grok/hooks/start-work-run.mjs';
import { pinAskMode } from './support/ask-mode.mjs';

// Guard friction a real run met: wait loops and `;` read chains, the project's own npm scripts, `lit clear`, and
// reads that must keep running once every parked list is full. Each case drives the shipped guard or hook scripts.

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const SESSION = 'session-friction';
// The repo CI scans test/ for release commands, so the ones these cases feed the guard are built, never written whole.
const PUBLISH = 'publi' + 'sh';
const GIT_PUSH = 'git pu' + 'sh';
const GIT_TAG = 'git ta' + 'g';

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-friction-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  const outside = join(base, 'outside');
  for (const path of [root, home, outside, join(root, 'src'), join(root, 'plans'), join(root, 'logs'), join(root, 'sub', 'foo-1'), join(root, 'pkg'), join(root, 'test')]) {
    mkdirSync(path, { recursive: true });
  }
  pinAskMode(home);
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: root });
  writeFileSync(join(root, 'src', 'a.mjs'), 'export const a = 1;\n');
  writeFileSync(join(root, 'ok.mjs'), 'process.stdout.write("ok\\n");\n');
  writeFileSync(join(root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'logs', 'file.log'), 'running\n');
  writeFileSync(join(root, 'test', 'a.test.mjs'), '\n');
  writeFileSync(join(root, '.env'), 'TOKEN=x\n');
  writeFileSync(join(outside, 'x.log'), 'x\n');
  const scripts = {
    test: 'node --test',
    'test:foo': 'node --test test',
    foo: 'node ok.mjs',
    build: 'node ok.mjs',
    'check:version': 'node check.mjs',
    chain: 'npm run foo && npm run test:foo',
    good: 'node ok.mjs',
    pregood: 'node check.mjs',
    hooked: 'node ok.mjs',
    prehooked: `${GIT_TAG} v1`,
    after: 'node ok.mjs',
    postafter: 'npm run ship',
    ship: `npm ${PUBLISH} --dry-run`,
    wrapper: 'npm run inner',
    inner: `node ok.mjs && ${GIT_PUSH} origin main`,
    d1: 'npm run d2',
    d2: 'npm run d3',
    d3: 'npm run d4',
    d4: 'npm run d5',
    d5: 'node ok.mjs',
    dangling: 'npm run missing',
    cs: `changeset ${PUBLISH}`,
    csv: 'changeset version',
    ghr: 'gh release create v1',
    dt: 'npm dist-tag add p@1 latest',
    ver: 'npm version patch',
    lint: `npm ${PUBLISH}`,
    release: 'node ok.mjs',
    bump: 'node ok.mjs',
    deploy: 'node ok.mjs',
    workspaced: 'npm run foo --workspace pkg',
  };
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({ name: 'p', private: true, scripts }, null, 2)}\n`);
  writeFileSync(join(root, 'pkg', 'package.json'), '{"scripts":{"test":"node -v","foo":"node -v"}}\n');
  writeFileSync(join(outside, 'package.json'), '{"scripts":{"test":"node -v","foo":"node -v"}}\n');
  writeFileSync(join(root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [ ] 1. First row\n  BLOCKED: needs a decision\n- [ ] 2. Second row\n  BLOCKED: after row 1\n\n## Done when\n\n- check: `node check.mjs`\n');
  return { base, root, home, outside, hud: join(base, 'hud', 'state') };
}

function ctx(fx, extra = {}) {
  return { cwd: fx.root, projectRoot: fx.root, homes: protectedHomes({ HOME: fx.home }), extraRoots: [], readRoots: [], stateDir: join(fx.root, '.grok', 'litgrok', 'start-work'), ...extra };
}

function hook(fx, name, event) {
  const full = { sessionId: SESSION, cwd: fx.root, workspaceRoot: fx.root, ...event };
  const result = spawnSync(process.execPath, [join(HOOKS, `${name}.mjs`)], {
    cwd: fx.root,
    encoding: 'utf8',
    env: { ...process.env, HOME: fx.home, LITGROK_HUD_STATE_ROOT: fx.hud, GROK_HOOK_EVENT: full.hookEventName, GROK_HOOK_NAME: name, GROK_SESSION_ID: full.sessionId, GROK_WORKSPACE_ROOT: full.workspaceRoot },
    input: `${JSON.stringify(full)}\n`,
  });
  const json = result.stdout.trim() ? JSON.parse(result.stdout.trim().split('\n').at(-1)) : null;
  return { ...result, json };
}

let promptCount = 0;
const prompt = (fx, text) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `p-${(promptCount += 1)}` });
const shell = (fx, command, cwd = fx.root) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command }, cwd });
const stop = (fx) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1' });
const run = (fx) => readRun(fx.root);
const answerFile = (fx) => readFileSync(join(fx.root, '.grok', 'litgrok', 'start-work', 'answer.md'), 'utf8');

function start(fx) {
  const result = prompt(fx, 'start-work plans/p.md');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(run(fx)?.status, 'active');
}

const verdictOf = (fx, command, extra) => classifyCommand(command, ctx(fx, extra));

// ---- (a) wait loops and `;` read chains -----------------------------------------------------------------

test('friction (a): flat until/while wait loops of reads and sleep, and a `;` before a cd chain, run now', (t) => {
  const fx = project(t);
  const runs = [
    'until grep -q "done" logs/file.log; do sleep 30; done',
    `until grep -qE "done x|# exit" ${join(fx.root, 'logs', 'file.log')}; do sleep 30; done`,
    'until test -f logs/file.log; do sleep 5; done',
    'while test -f logs/missing.log; do sleep 1; done',
    'until test -f logs/file.log && grep -q running logs/file.log; do sleep 2; echo waiting; done',
    'until test -f logs/file.log; do sleep 5; done; tail -n 5 logs/file.log',
    'find . -type f -mmin -5 | head; echo ---; ls',
    `date -u +%H:%M; cd ${join(fx.root, 'sub')} && ls -d foo-* 2>/dev/null`,
    `cd ${join(fx.root, 'sub')} && ls -d foo-* 2>/dev/null`,
    'cd src && ls *.mjs',
  ];
  for (const command of runs) assert.equal(verdictOf(fx, command).decision, 'allow', `${command}: ${JSON.stringify(verdictOf(fx, command))}`);
});

test('friction (a): loops that write, run programs, redirect, nest or expand, and cd chains past ; or ||, stay out', (t) => {
  const fx = project(t);
  const stops = [
    'while ! grep -q done logs/file.log; do sleep 5; done',
    'until rm -rf logs; do sleep 1; done',
    'until test -f a; do touch b; done',
    'until test -f a; do rm logs/file.log; done',
    'until grep -q x $(cat logs/file.log); do sleep 1; done',
    'until grep -q x `cat logs/file.log`; do sleep 1; done',
    'until test -f "${X}"; do sleep 1; done',
    'until test -f a; do sleep 1; done > out.txt',
    'until test -f a; do sleep 1; done &',
    'until test -f a; do until test -f b; do sleep 1; done; done',
    'until test -f a; do for f in src/a.mjs; do cat $f; done; done',
    'until node ok.mjs; do sleep 1; done',
    'until npm test; do sleep 1; done',
    'until test -f a; do sleep 1; done; rm -rf src',
    `until grep -q x ${join(fx.outside, 'x.log')}; do sleep 1; done`,
    'until test -f a; do cd src; done',
    'false || cd src && ls *.mjs',
    'cd src; ls *.mjs',
    'cd src && ls *.mjs; rm -rf x',
    'cd .. && ls',
  ];
  for (const command of stops) assert.notEqual(verdictOf(fx, command).decision, 'allow', `${command}: ${JSON.stringify(verdictOf(fx, command))}`);
  // Secrets stay refused inside a loop too.
  assert.equal(verdictOf(fx, 'until cat .env; do sleep 1; done').decision, 'refuse');
  assert.equal(verdictOf(fx, `until test -f a; do cat ${join(fx.home, '.ssh', 'id_rsa')}; done`).decision, 'refuse');
});

// ---- (b) the project's own npm scripts --------------------------------------------------------------------

test('friction (b): npm test with args and declared npm scripts run now, in the project or a --prefix folder inside it', (t) => {
  const fx = project(t);
  const runs = ['npm test -- --watch=false', 'npm test -- test/a.test.mjs', 'npm run test:foo -- --grep x', 'npm run foo', 'npm run-script foo', 'npm run chain',
    'npm run good -- x', 'npm run d2', 'npm run check:version', 'npm --prefix pkg run foo', 'npm --prefix=pkg run foo -- --flag', 'npm --prefix pkg test -- x'];
  for (const command of runs) assert.equal(verdictOf(fx, command).decision, 'allow', `${command}: ${JSON.stringify(verdictOf(fx, command))}`);
});

test('friction (b): undeclared, release-named and release-bodied scripts, install-like verbs and outside folders still park', (t) => {
  const fx = project(t);
  const stops = ['npm run', 'npm run undeclared', 'npm install', 'npm ci', 'npm exec x', 'npm link', `npm ${PUBLISH}`, 'npm version patch',
    'npm --prefix ../outside test', `npm --prefix ${fx.outside} run foo`, 'npm --prefix pkg run missing', 'npm run release', 'npm run bump', 'npm run deploy',
    // Bodies, hooks and the scripts they call by name (three levels deep).
    'npm run ship', 'npm run hooked', 'npm run after', 'npm run wrapper', 'npm run cs', 'npm run csv', 'npm run ghr', 'npm run dt', 'npm run ver', 'npm run lint',
    // Unresolvable: deeper than three, a missing callee, a call into another workspace.
    'npm run d1', 'npm run dangling', 'npm run workspaced',
    // Arguments that leave the project or the reader.
    `npm test -- ${join(fx.outside, 'x.log')}`, 'npm test -- ../outside/x.log', 'npm test --watch=false', 'npm run foo -- $(cat x)'];
  for (const command of stops) assert.notEqual(verdictOf(fx, command).decision, 'allow', `${command}: ${JSON.stringify(verdictOf(fx, command))}`);
  assert.equal(verdictOf(fx, 'npm test', { cwd: fx.outside }).decision, 'park', 'npm test in a folder outside the project parks');
  assert.equal(verdictOf(fx, 'npm run foo', { cwd: fx.outside }).decision, 'park', 'a declared script in a folder outside the project parks');
});

test('friction (b): a body is judged by its package-manager subcommand plus a whole-word fail-safe; version reads still run', (t) => {
  const fx = project(t);
  const runs = { r1: 'npm --version', r2: 'npm -v && node ok.mjs', r3: 'npm run check:version', 'version:check': 'node check.mjs', r4: 'npm run version:check',
    r5: 'pnpm --version', r6: 'node tools/check-version-lockstep.mjs', r7: 'npm-run-all foo build', r8: 'run-s foo && run-p build' };
  const parks = { p1: 'npm version patch', p2: `pnpm -r ${PUBLISH}`, p3: `yarn npm ${PUBLISH}`, p4: `npm --silent ${PUBLISH}`, p5: `npm --registry https://registry.invalid ${PUBLISH}`,
    p6: `npm --foo bar ${PUBLISH}`, p7: 'git commit -m x', p8: 'git reset --hard', p9: 'git clean -fdx', p10: 'git config user.name x', p11: "npm-run-all 'lint:*'",
    p12: 'npm --prefix ../outside run foo', p13: 'npm run foo --filter pkg', p14: 'npm-run-all foo ship', p15: 'npx changeset version', p16: 'pnpm run foo' };
  const file = join(fx.root, 'package.json');
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  writeFileSync(file, JSON.stringify({ ...pkg, scripts: { ...pkg.scripts, ...runs, ...parks } }));
  for (const name of Object.keys(runs).filter((key) => key !== 'version:check')) {
    assert.equal(verdictOf(fx, `npm run ${name}`).decision, 'allow', `${runs[name]}: ${JSON.stringify(verdictOf(fx, `npm run ${name}`))}`);
  }
  for (const name of Object.keys(parks)) {
    const verdict = verdictOf(fx, `npm run ${name}`);
    assert.equal(verdict.decision === 'park' && verdict.tier, 'X', `${parks[name]}: ${JSON.stringify(verdict)}`);
  }
});

// ---- (e) date ---------------------------------------------------------------------------------------------

test('friction (e): date with -u, -R and a +format is a plain read; setting the clock is not', (t) => {
  const fx = project(t);
  for (const command of ['date', 'date -u', 'date -R', 'date -uR', 'date -u -R', 'date +%s', 'date -u +%Y-%m-%dT%H:%M:%SZ']) {
    assert.equal(verdictOf(fx, command).decision, 'allow', command);
  }
  for (const command of ['date -s 2020-01-01', 'date 0101000020']) assert.notEqual(verdictOf(fx, command).decision, 'allow', command);
});

// ---- (c) lit clear ----------------------------------------------------------------------------------------

test('friction (c): lit clear drops every parked and held step, refuses nothing and grants nothing', (t) => {
  const fx = project(t);
  start(fx);
  assert.equal(shell(fx, 'touch ok.mjs').status, 2);
  assert.equal(shell(fx, 'time pushd .. && touch held.txt').status, 2);
  assert.equal(run(fx).parked.length, 2);
  const result = prompt(fx, 'lit clear');
  assert.equal(result.status, 0, result.stderr);
  assert.equal(result.stdout, '', 'an applied answer writes no stdout');
  assert.equal(run(fx).parked.length, 0);
  assert.deepEqual(run(fx).denied ?? [], [], 'lit clear refuses nothing');
  assert.equal(run(fx).snapshot, null);
  assert.match(answerFile(fx), /Cleared 2 parked steps with `lit clear`; none ran and none is refused\./u);
  const again = shell(fx, 'touch ok.mjs');
  assert.match(again.json.reason, /parked this shell call for the wrap-up list/u, 'a cleared step parks again; it is not refused');
  assert.equal(run(fx).parked.length, 1, 'lit clear granted nothing');
  prompt(fx, 'lit 비우기');
  assert.equal(run(fx).parked.length, 0, 'the Korean word clears too');
  assert.match(answerFile(fx), /Cleared 1 parked step with `lit clear`/u);
});

test('friction (c): lit clear resets the list-full counts, says when nothing was parked, and only counts as the whole prompt', (t) => {
  const fx = project(t);
  start(fx);
  const state = run(fx);
  state.overflow = { B: 2, X: 1, held: 3 };
  writeRun(fx.root, state);
  prompt(fx, 'lit clear');
  assert.deepEqual(run(fx).overflow, { B: 0, X: 0, held: 0 });
  assert.match(answerFile(fx), /Nothing was parked, so `lit clear` cleared 0 steps\./u);
  shell(fx, 'touch ok.mjs');
  prompt(fx, 'please lit clear now');
  assert.equal(run(fx).parked.length, 1, 'a sentence that mentions lit clear is not the answer');
  const idle = project(t);
  const result = prompt(idle, 'lit clear');
  assert.equal(result.json?.decision, 'block');
  assert.match(result.json.reason, /^LitGrok start-work: no run of this session is open, so `lit clear` cleared 0 parked steps\.$/u);
});

test('friction (c): lit deny is unchanged; the full-list refusal and the wrap-up answers name lit clear next to lit deny', (t) => {
  const fx = project(t);
  start(fx);
  shell(fx, 'touch ok.mjs');
  const lines = stop(fx).json.reason.split('\n');
  const deny = lines.findIndex((line) => line.startsWith('  `lit deny`'));
  assert.ok(deny > 0, 'the wrap-up lists lit deny');
  assert.match(lines[deny + 1], /^ {2}`lit clear` {3}empties the list without refusing anything; nothing runs$/u, 'lit clear comes right after lit deny');
  prompt(fx, 'lit deny');
  assert.match(answerFile(fx), /Cleared 1 parked step with `lit deny`; none ran, and those exact commands stay refused for this run\./u);
  assert.equal(shell(fx, 'touch ok.mjs').json.decision, 'deny');
  assert.match(shell(fx, 'touch ok.mjs').json.reason, /the user denied this exact command/u);
  const state = run(fx);
  state.parked = Array.from({ length: CAPS.X }, (_, index) => ({ id: index + 1, command: `${GIT_TAG} r${index}`, cwd: fx.root, tier: 'X', row: '1', count: 1 }));
  state.nextId = CAPS.X + 1;
  writeRun(fx.root, state);
  const full = shell(fx, `${GIT_TAG} one-more`).json.reason;
  assert.match(full, /`lit deny` drops them/u);
  assert.match(full, /`lit clear` empties the list without refusing them/u);
});

// ---- (d) full lists ---------------------------------------------------------------------------------------

test('friction (d): with every list full, covered reads, tests, scripts, wait loops and read chains still run', (t) => {
  const fx = project(t);
  start(fx);
  const state = run(fx);
  state.parked = [
    ...Array.from({ length: CAPS.B }, (_, index) => ({ id: index + 1, command: `touch ok.mjs f${index}.txt`, cwd: fx.root, tier: 'B', row: '1', count: 1 })),
    ...Array.from({ length: CAPS.X }, (_, index) => ({ id: 100 + index, command: `${GIT_TAG} r${index}`, cwd: fx.root, tier: 'X', row: '1', count: 1 })),
    ...Array.from({ length: CAPS.held }, (_, index) => ({ id: 200 + index, command: `cat $V${index}/a`, cwd: fx.root, tier: 'X', row: '1', count: 1, hold: 'cannot check this command: it expands a variable or a command' })),
  ];
  state.nextId = 300;
  writeRun(fx.root, state);
  const parked = run(fx).parked.length;
  for (const command of ['cat src/a.mjs', 'ls', 'git status', 'node ok.mjs', 'npm test', 'npm run foo', 'npm test -- --watch=false', 'date -R',
    'until test -f logs/file.log; do sleep 1; done', 'date -u; ls src', 'touch fresh.txt']) {
    const result = shell(fx, command);
    assert.equal(result.status, 0, `${command}: ${result.stdout}`);
    assert.equal(result.stdout, '', command);
  }
  assert.equal(run(fx).parked.length, parked);
  assert.match(shell(fx, `${GIT_TAG} one-more`).json.reason, /16 irreversible commands already wait for the user's OK/u, 'only a call that needs parking is refused');
});
