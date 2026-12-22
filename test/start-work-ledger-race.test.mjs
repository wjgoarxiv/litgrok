import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { readRun, stateDirectory } from '../.grok/hooks/start-work-run.mjs';
import { pinAskMode } from './support/ask-mode.mjs';

// Overlapping hooks share `start-work/run.json`. Each case starts real hook processes at once, as Grok Build does
// when calls overlap, and checks that no parked step, id or cancel is lost to a read-modify-write race.

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS = join(PRODUCT_ROOT, '.grok', 'hooks');
const SESSION = 'session-ledger-race';

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-ledger-race-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [root, home, join(root, 'plans')]) mkdirSync(path, { recursive: true });
  pinAskMode(home);
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: root });
  writeFileSync(join(root, 'ok.mjs'), 'process.stdout.write("ok\\n");\n');
  writeFileSync(join(root, 'check.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [ ] 1. First row\n- [ ] 2. Second row\n\n## Done when\n\n- check: `node check.mjs`\n');
  return { base, root, home, hud: join(base, 'hud', 'state') };
}

function hook(fx, name, event) {
  const full = { sessionId: SESSION, cwd: fx.root, workspaceRoot: fx.root, ...event };
  return new Promise((resolve, reject) => {
    const child = spawn(process.execPath, [join(HOOKS, `${name}.mjs`)], {
      cwd: fx.root,
      env: {
        ...process.env,
        HOME: fx.home,
        LITGROK_HUD_STATE_ROOT: fx.hud,
        GROK_HOOK_EVENT: full.hookEventName,
        GROK_HOOK_NAME: name,
        GROK_SESSION_ID: full.sessionId,
        GROK_WORKSPACE_ROOT: full.workspaceRoot,
      },
    });
    let stdout = '';
    let stderr = '';
    child.stdout.on('data', (chunk) => { stdout += chunk; });
    child.stderr.on('data', (chunk) => { stderr += chunk; });
    child.on('error', reject);
    child.on('close', (status) => resolve({ status, stdout, stderr }));
    child.stdin.end(`${JSON.stringify(full)}\n`);
  });
}

const prompt = (fx, text) => hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `p-${text}` });
const park = (fx, index) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command: `touch ok.mjs race-${index}.txt` }, cwd: fx.root });

async function startRun(fx) {
  const started = await prompt(fx, 'start-work plans/p.md');
  assert.equal(started.status, 0, started.stderr);
  assert.equal(readRun(fx.root)?.status, 'active');
}

test('concurrent PreToolUse parks keep every step with a unique id', async (t) => {
  const fx = project(t);
  await startRun(fx);
  const contenders = 16;
  const results = await Promise.all(Array.from({ length: contenders }, (_, index) => park(fx, index)));
  for (const result of results) {
    assert.equal(result.status, 2, result.stderr);
    assert.match(JSON.parse(result.stdout.trim().split('\n').at(-1)).reason, /parked this shell call/u);
  }
  const run = readRun(fx.root);
  assert.equal(run.parked.length, contenders, 'every parked step is in the run');
  const ids = run.parked.map((step) => step.id);
  assert.equal(new Set(ids).size, contenders, `ids stay unique: ${ids.join(',')}`);
  assert.deepEqual([...ids].sort((a, b) => a - b), Array.from({ length: contenders }, (_, index) => index + 1));
  assert.equal(run.nextId, contenders + 1);
  const commands = new Set(run.parked.map((step) => step.command));
  for (let index = 0; index < contenders; index += 1) assert.ok(commands.has(`touch ok.mjs race-${index}.txt`), `step ${index} kept`);
  // The lock is released and leaves no residue beside the run.
  assert.deepEqual(readdirSync(stateDirectory(fx.root)).filter((name) => /lock|\.tmp$/u.test(name)), []);
});

test('a lit cancel that overlaps parking hooks is never overwritten', async (t) => {
  for (let round = 0; round < 3; round += 1) {
    const fx = project(t);
    await startRun(fx);
    const parks = Array.from({ length: 12 }, (_, index) => park(fx, index));
    const cancel = prompt(fx, 'lit cancel');
    const results = await Promise.all([...parks, cancel]);
    const run = readRun(fx.root);
    assert.equal(run.status, 'cancelled', `round ${round}: the cancel survived`);
    assert.deepEqual(run.parked, [], `round ${round}: a step parked after the cancel would be lost state, not a live one`);
    // A park that ran after the cancel saw no active run and let the call through; one before it was cleared.
    for (const result of results.slice(0, -1)) assert.ok(result.status === 0 || result.status === 2, result.stderr);
  }
});

test('a park during a slow Done-when check is stored at once and both outcomes survive', async (t) => {
  const fx = project(t);
  await startRun(fx);
  const marker = join(fx.root, 'check-started');
  writeFileSync(join(fx.root, 'check.mjs'), `import { writeFileSync } from 'node:fs';\nwriteFileSync(${JSON.stringify(marker)}, '');\nsetTimeout(() => process.exit(0), 4000);\n`);
  writeFileSync(join(fx.root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [x] 1. First row\n- [x] 2. Second row\n\n## Done when\n\n- check: `node check.mjs`\n');
  let stopped = false;
  const stopping = hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1' }).then((result) => {
    stopped = true;
    return result;
  });
  const deadline = Date.now() + 15_000;
  while (!existsSync(marker)) {
    assert.ok(Date.now() < deadline, 'the Done-when check started');
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
  const began = Date.now();
  const parked = await park(fx, 'during-check');
  assert.equal(stopped, false, 'the park returned while the check was still running');
  assert.ok(Date.now() - began < 2000, 'the park did not wait for the check');
  assert.equal(parked.status, 2, parked.stderr);
  assert.match(JSON.parse(parked.stdout.trim().split('\n').at(-1)).reason, /parked this shell call/u);
  const stop = await stopping;
  assert.equal(stop.status, 0, stop.stderr);
  const run = readRun(fx.root);
  assert.equal(run.status, 'completed', 'the passing check closed the run');
  assert.deepEqual([...run.parked, ...(run.setAside ?? [])].map((step) => step.command), ['touch ok.mjs race-during-check.txt'], 'the step parked during the check is kept');
});

// Two slow [X] steps (`node slow.mjs a --write`, `… b --write`: a script asked to write parks), each writing a marker
// when it starts, armed by a wrap-up list. A declared npm script now runs at once, so it no longer serves here.
async function slowReplay(t) {
  const fx = project(t);
  writeFileSync(join(fx.root, 'slow.mjs'), "import { writeFileSync } from 'node:fs';\nwriteFileSync(`started-${process.argv[2]}`, '');\nsetTimeout(() => {}, 3000);\n");
  await startRun(fx);
  for (const command of ['node slow.mjs a --write', 'node slow.mjs b --write']) {
    const parked = await hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command }, cwd: fx.root });
    assert.match(JSON.parse(parked.stdout.trim().split('\n').at(-1)).reason, /parked this shell call .*\[X\]/u);
  }
  writeFileSync(join(fx.root, 'plans', 'p.md'), '# p\n\n## Todos\n\n- [ ] 1. First row\n  BLOCKED: needs the slow steps\n- [ ] 2. Second row\n  BLOCKED: after row 1\n\n## Done when\n\n- check: `node check.mjs`\n');
  const stop = await hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, promptId: 'turn-1' });
  assert.equal(stop.status, 0, stop.stderr);
  assert.equal(readRun(fx.root).snapshot.steps.length, 2, 'the wrap-up list armed both steps');
  return fx;
}

async function untilExists(path) {
  const deadline = Date.now() + 15_000;
  while (!existsSync(path)) {
    assert.ok(Date.now() < deadline, `${path} appeared`);
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

test('a park during a slow approved replay is stored at once and survives the replay', async (t) => {
  const fx = await slowReplay(t);
  let answered = false;
  const approving = prompt(fx, 'lit approve x').then((result) => {
    answered = true;
    return result;
  });
  await untilExists(join(fx.root, 'started-a'));
  const began = Date.now();
  const parked = await park(fx, 'during-replay');
  assert.equal(answered, false, 'the park returned while the replay was still running');
  assert.ok(Date.now() - began < 2000, 'the park did not wait for the replay');
  assert.equal(parked.status, 2, parked.stderr);
  assert.match(JSON.parse(parked.stdout.trim().split('\n').at(-1)).reason, /parked this shell call/u);
  const answer = await approving;
  assert.equal(answer.status, 0, answer.stderr);
  const run = readRun(fx.root);
  assert.equal(run.status, 'active');
  assert.deepEqual(run.parked.map((step) => step.command), ['touch ok.mjs race-during-replay.txt'], 'both replayed steps left the queue and the new park stayed');
  assert.equal(run.parked[0].id, 3, 'the new step took the next id');
  assert.match(run.answer.text, /ran 2 of 2 listed \[X\] steps/u);
  assert.equal(run.taken, undefined);
});

test('an approved step runs once at most, also when the run record cannot be saved', { skip: process.platform === 'win32' }, async (t) => {
  const fx = await slowReplay(t);
  const folder = stateDirectory(fx.root);
  const marks = join(fx.root, 'runs.txt');
  const runs = () => (existsSync(marks) ? readFileSync(marks, 'utf8') : '');
  const shown = (result) => JSON.parse(result.stdout.trim().split('\n').at(-1)).reason;
  // Each step itself makes the state folder read-only, so what it did cannot be saved after it.
  writeFileSync(join(fx.root, 'slow.mjs'), `import { appendFileSync, chmodSync } from 'node:fs';\nappendFileSync('runs.txt', process.argv[2]);\nchmodSync(${JSON.stringify(folder)}, 0o500);\n`);
  // The steps name the script, so an edit of it would drop them as stale: keep the stored stamp in step with the file.
  const file = join(folder, 'run.json');
  const run = JSON.parse(readFileSync(file, 'utf8'));
  for (const step of run.parked) step.targets = [];
  writeFileSync(file, JSON.stringify(run));
  try {
    chmodSync(folder, 0o500);
    assert.match(shown(await prompt(fx, 'lit approve x')), /nothing ran/u);
    assert.equal(runs(), '', 'no step runs while its record cannot be saved');
    chmodSync(folder, 0o700);
    const reply = shown(await prompt(fx, 'lit approve x'));
    assert.match(reply, /could not save this answer/u);
    assert.match(reply, /ran 1 of 2 listed \[X\] steps/u);
    assert.equal(runs(), 'a');
    chmodSync(folder, 0o700);
    assert.deepEqual(readRun(fx.root).parked.map((step) => step.command), ['node slow.mjs b --write'], 'the step that ran is off the list, the one not reached stays');
  } finally {
    if (existsSync(folder)) chmodSync(folder, 0o700);
  }
});

test('a failed approved step goes back to its place, and `lit clear` meanwhile keeps the list empty', async (t) => {
  const fx = await slowReplay(t);
  writeFileSync(join(fx.root, 'slow.mjs'), "import { writeFileSync } from 'node:fs';\nwriteFileSync(`started-${process.argv[2]}`, '');\nsetTimeout(() => process.exit(3), 1500);\n");
  const file = join(stateDirectory(fx.root), 'run.json');
  const run = JSON.parse(readFileSync(file, 'utf8'));
  for (const step of run.parked) step.targets = [];
  writeFileSync(file, JSON.stringify(run));
  const approving = prompt(fx, 'lit approve x');
  await untilExists(join(fx.root, 'started-a'));
  await park(fx, 'meanwhile');
  await approving;
  assert.deepEqual(readRun(fx.root).parked.map((step) => [step.id, step.lastResult]), [[1, 'exit 3'], [2, undefined], [3, undefined]]);

  const again = await slowReplay(t);
  const approvingAgain = prompt(again, 'lit approve x');
  await untilExists(join(again.root, 'started-a'));
  await prompt(again, 'lit clear');
  await approvingAgain;
  assert.deepEqual(readRun(again.root).parked, []);
});

test('a lit cancel during a slow approved replay stops the steps after it', async (t) => {
  const fx = await slowReplay(t);
  const approving = prompt(fx, 'lit approve x');
  await untilExists(join(fx.root, 'started-a'));
  const began = Date.now();
  const cancel = await prompt(fx, 'lit cancel');
  assert.ok(Date.now() - began < 2000, 'the cancel did not wait for the replay');
  assert.match(JSON.parse(cancel.stdout.trim().split('\n').at(-1)).reason, /cancelled the run/u);
  const answer = await approving;
  assert.equal(answer.status, 0, answer.stderr);
  assert.equal(existsSync(join(fx.root, 'started-b')), false, 'no step ran after the cancel');
  const run = readRun(fx.root);
  assert.equal(run.status, 'cancelled', 'the cancel survived the replay');
  assert.deepEqual(run.parked, []);
  assert.equal(run.answer.kind, 'cancel', "the cancel's answer is the one kept");
});

// Grok Build stops a hook at its timeout and lets the call through, so the guard has to refuse well before that.
const GUARD_TIMEOUT_MS = JSON.parse(readFileSync(join(HOOKS, 'pre-tool-use.json'), 'utf8')).hooks.PreToolUse[0].hooks[0].timeout * 1000;

async function refusedInTime(fx) {
  const began = Date.now();
  const result = await hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'run_terminal_command', toolInput: { command: 'git pu' + 'sh' }, cwd: fx.root });
  const took = Date.now() - began;
  assert.equal(result.status, 2, result.stderr);
  assert.equal(JSON.parse(result.stdout.trim().split('\n').at(-1)).decision, 'deny');
  assert.ok(took < GUARD_TIMEOUT_MS - 1000, `refused after ${took} ms; the host lets the call through at ${GUARD_TIMEOUT_MS} ms`);
}

test('a call that cannot get the run lock is refused before the host stops the hook', async (t) => {
  const fx = project(t);
  await startRun(fx);
  writeFileSync(join(stateDirectory(fx.root), 'run.lock'), `${process.pid} live-owner ${Date.now()}\n`);
  await refusedInTime(fx);
});

test('a call behind a dead lock another hook is taking over is refused before the host stops the hook', async (t) => {
  const fx = project(t);
  await startRun(fx);
  const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
  writeFileSync(join(stateDirectory(fx.root), 'run.lock'), `${dead.stdout} stale-owner ${Date.now()}\n`);
  writeFileSync(join(stateDirectory(fx.root), 'run.lock.takeover'), '');
  await refusedInTime(fx);
});

test('a lock left by a dead hook process is taken over', async (t) => {
  const fx = project(t);
  await startRun(fx);
  const dead = spawnSync(process.execPath, ['-e', 'process.stdout.write(String(process.pid))'], { encoding: 'utf8' });
  writeFileSync(join(stateDirectory(fx.root), 'run.lock'), `${dead.stdout} stale-owner ${Date.now()}\n`);
  const result = await park(fx, 'stale');
  assert.equal(result.status, 2, result.stderr);
  assert.match(JSON.parse(result.stdout.trim().split('\n').at(-1)).reason, /parked this shell call/u);
  assert.equal(readRun(fx.root).parked.length, 1);
  assert.equal(existsSync(join(stateDirectory(fx.root), 'run.lock')), false);
});
