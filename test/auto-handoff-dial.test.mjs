// The install dial for the automatic handoff percent: the card, its keys, the flag, where the choice is kept, and the
// order in which hooks, the status line, doctor and `litgrok auto-handoff status` read it.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { parseChoice } from '../bin/auto-handoff-choice.mjs';
import { createCards } from '../bin/install-cards.mjs';
import { run } from '../bin/litgrok.mjs';
import { doctorLine, resolveAutoHandoff, userDefaultFile } from '../.grok/hooks/auto-handoff.mjs';

const RIGHT = '\u001b[C';
const LEFT = '\u001b[D';
const UP = '\u001b[A';
const DOWN = '\u001b[B';
const ENTER = '\r';
const CLEARED = ['CI', 'NO_COLOR', 'FORCE_COLOR', 'LITGROK_AUTO_HANDOFF', 'LITGROK_AUTO_HANDOFF_PERCENT', 'LITGROK_GROUND', 'GROK_HOME'];
const plain = (text) => text.replace(/\u001b\[[0-9;?]*[a-zA-Z]/gu, '').replace(/\r/gu, '');
const cells = (text) => [...text].length;

function terminal({ columns = 80, rows = 40 } = {}) {
  const stdin = new PassThrough();
  stdin.isTTY = true;
  stdin.raw = [];
  stdin.setRawMode = (on) => stdin.raw.push(on);
  const stdout = new EventEmitter();
  Object.assign(stdout, {
    isTTY: true,
    columns,
    rows,
    frames: [],
    write(chunk) {
      stdout.frames.push(String(chunk));
      return true;
    },
    text: () => plain(stdout.frames.join('')),
    raw: () => stdout.frames.join(''),
    card: () => plain(stdout.frames.filter((frame) => /Ctrl\+C stop/u.test(frame)).at(-1) ?? '').split('\n').filter((row) => row !== ''),
  });
  return { stdin, stdout };
}

function fakeHost() {
  const host = new EventEmitter();
  Object.assign(host, { pid: 4242, platform: 'linux', sent: [], kill: (pid, signal) => host.sent.push([pid, signal]) });
  return host;
}

const ENV = Object.freeze({ HOME: join(tmpdir(), 'litgrok-no-such-home'), LANG: 'en_US.UTF-8', TERM: 'xterm-256color', COLORTERM: 'truecolor', SSH_CONNECTION: 'test' });
const BASE = { tag: 'LIT 2/2', title: 'Auto handoff', note: 'When the chat fills up, LIT writes a handoff note. At how much context?', info: 'A hook cannot start /compact.' };

async function dial(keys, { initial = null, env = ENV, size, warn, open = false } = {}) {
  const io = terminal(size);
  const host = fakeHost();
  const cards = createCards({ ...io, env, host, settleMs: 5 });
  const pending = cards.dial({ ...BASE, initial, ...(warn ? { warn } : {}) }).then((value) => ({ value }), (error) => ({ error }));
  await delay(20);
  for (const key of keys) {
    io.stdin.write(key);
    await delay(5);
  }
  // `open` leaves the card on screen for the caller; every other run waits for its answer.
  const settled = open ? {} : await Promise.race([pending, delay(1500, { pendingStill: true })]);
  return { ...io, host, pending, ...settled };
}

test('the keys move the knob: Left and Right by 5 points, Up and Down by 1, digits set a value, o turns it off', async () => {
  const cases = [
    [null, [], null], [null, [ENTER], null], [null, [RIGHT], 10], [null, [RIGHT, RIGHT], 15], [null, [UP], 1], [null, [UP, UP, UP], 3],
    [80, [], 80], [80, [LEFT], 75], [80, [UP, UP], 82], [80, [DOWN], 79], [80, ['o'], null], [80, ['O'], null],
    [12, [RIGHT], 15], [12, [LEFT], 10], [10, [LEFT], null], [7, [LEFT], null], [7, [RIGHT], 10], [96, [LEFT], 95],
    [null, ['6', '0'], 60], [null, ['6'], 6], [null, ['9', '9'], 99], [null, ['1', '2', '3'], 3], [null, ['0'], null], [80, ['5', '5'], 55],
    [80, ['x', ' ', 'q'], 80],
  ];
  for (const [initial, keys, expected] of cases) {
    const { value, stdin, stdout } = await dial([...keys, ...(keys.at(-1) === ENTER ? [] : [ENTER])], { initial });
    assert.equal(value, expected, JSON.stringify([initial, keys]));
    assert.deepEqual(stdin.raw, [true, false], 'raw mode is given back');
    assert.match(stdout.text(), expected === null ? /✓ Auto handoff +off\n$/u : new RegExp(`✓ Auto handoff +${expected}%\\n$`, 'u'), 'the card folds to one row');
  }
});

test('the knob clamps at both ends and never wraps', async () => {
  const wall = (key, times) => Array.from({ length: times }, () => key);
  assert.equal((await dial([...wall(RIGHT, 30), ENTER], { initial: null })).value, 95);
  assert.equal((await dial([...wall(UP, 120), ENTER], { initial: null })).value, 99);
  assert.equal((await dial([...wall(LEFT, 30), ENTER], { initial: 80 })).value, null);
  assert.equal((await dial([...wall(DOWN, 120), ENTER], { initial: 80 })).value, null);
  assert.equal((await dial([...wall(LEFT, 5), RIGHT, ENTER], { initial: null })).value, 10, 'off to the left stays off, then one step right');
});

test('the card names the step, the question, the value and the keys, and follows the knob', async () => {
  const start = await dial([], { initial: 80, open: true });
  const first = start.stdout.card().join('\n');
  assert.match(first, /╭─ {2}LIT 2\/2 {2}· Auto handoff ─/u);
  assert.match(first, /◂ {2}off [━─●]+ 95 {2}▸/u);
  assert.match(first, /80%/u);
  assert.match(first, /←\/→ 5 points {3}↑\/↓ 1 point {3}type a number {3}o off {3}Enter keeps this/u);
  // A key press redraws the rows that changed, so the newest track row is the last one drawn.
  const lastTrack = (stdout) => stdout.text().split('\n').filter((row) => row.includes('◂')).at(-1) ?? '';
  const filled = (row) => (/off (━*)●/u.exec(row) ?? [])[1]?.length ?? -1;
  const at80 = filled(lastTrack(start.stdout));
  assert.ok(at80 > 10, `the track is filled up to the knob (${at80})`);
  start.stdin.write(LEFT);
  await delay(10);
  assert.match(start.stdout.text(), /75%/u);
  assert.ok(filled(lastTrack(start.stdout)) < at80, 'the knob moved left and the fill shrank');
  start.stdin.write('o');
  await delay(10);
  assert.match(lastTrack(start.stdout), /off ●─/u);
  assert.match(start.stdout.text().split('\n').filter((row) => /│ +off +│/u.test(row)).at(-1) ?? '', /│ +off +│/u, 'the value under the knob says off');
  start.stdin.write(ENTER);
  assert.equal((await start.pending).value, null);
});

test('a dial at or above Grok\'s own compaction point warns, and a lower one does not', async () => {
  const warn = (now) => (now !== null && now >= 85 ? 'Grok compacts first.' : null);
  const high = await dial([], { initial: 90, warn, open: true });
  assert.match(high.stdout.card().join('\n'), /Grok compacts first\./u);
  const low = await dial([], { initial: 60, warn, open: true });
  assert.doesNotMatch(low.stdout.card().join('\n'), /compacts first/u);
  for (let index = 0; index < 5; index += 1) low.stdin.write(RIGHT);
  await delay(20);
  assert.match(low.stdout.text().split('\n').filter((row) => row.includes('compacts first')).at(-1) ?? '', /Grok compacts first\./u, 'moving past the point shows it');
});

test('Ctrl+C gives the terminal back and stops the job; Ctrl+D and a closed terminal reject; nothing is answered', async () => {
  const stopped = await dial(['\u0003']);
  assert.match(stopped.error.message, /nothing was changed/u);
  assert.deepEqual(stopped.host.sent, [[0, 'SIGINT']]);
  assert.deepEqual(stopped.stdin.raw, [true, false]);
  assert.match(stopped.stdout.text(), /✗ Auto handoff +stopped\n$/u);
  for (const key of ['\u0004']) assert.match((await dial([key])).error.message, /nothing was changed/u);
});

test('every row fits every window from 40 to 120 columns, in ASCII and with no colour', async () => {
  for (const columns of [40, 60, 80, 120]) {
    for (const rows of [12, 16, 40]) {
      for (const [name, env] of [['unicode', ENV], ['ascii', { ...ENV, LC_ALL: 'C' }], ['none', { LC_ALL: 'C', TERM: 'xterm-256color' }]]) {
        for (const initial of [null, 80, 99]) {
          const { stdout, stdin, pending } = await dial([], { initial, env, size: { columns, rows }, open: true });
          const lines = stdout.text().split('\n');
          for (const line of lines) assert.ok(cells(line) < columns, `${name} ${columns}x${rows} ${initial}: ${line}`);
          const card = stdout.card();
          assert.ok(card.some((line) => /Enter/u.test(line)), `${name} ${columns}x${rows}: the keys are shown`);
          if (name !== 'unicode') assert.match(stdout.text(), /^[\x20-\x7e\n]*$/u, `${name}: nothing but ASCII`);
          if (name === 'none') assert.doesNotMatch(stdout.raw(), /\u001b\[[0-9;]*m/u, 'no colour');
          if (name === 'ascii') assert.match(card.join('\n'), /Left\/Right/u);
          stdin.write(ENTER);
          await pending;
        }
      }
    }
  }
});

test('the flag takes a whole number from 1 to 99 or off, and nothing else', () => {
  assert.deepEqual(parseChoice('1'), { value: 1 });
  assert.deepEqual(parseChoice('99'), { value: 99 });
  assert.deepEqual(parseChoice('OFF'), { value: null });
  for (const bad of ['0', '100', '05', '-5', '5.5', '50%', 'on', '', ' ', undefined]) assert.equal(parseChoice(bad), null, String(bad));
});

// ---- the installer -------------------------------------------------------------------------------------------------

function box(t) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-dial-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const work = join(root, 'work');
  mkdirSync(home);
  mkdirSync(work);
  const env = { ...ENV, HOME: home, LITGROK_HUD_STATE_ROOT: join(root, 'state') };
  return { root, home, work, env };
}

const userFile = (b) => join(b.home, '.grok', 'litgrok-auto-handoff.json');
const projectFile = (b) => join(b.work, '.grok', 'litgrok', 'auto-handoff.json');
const read = (path) => JSON.parse(readFileSync(path, 'utf8'));

async function cli(b, args, { cwd = b.work, env = b.env, stdin = { isTTY: false }, tty = false, fetch } = {}) {
  let stdout = '';
  let stderr = '';
  const code = await run(args, {
    cwd,
    env,
    stdin,
    stdout: { isTTY: tty, write(value) { stdout += String(value); return true; } },
    stderr: { isTTY: false, write(value) { stderr += String(value); return true; } },
    fetch,
  });
  return { code, stdout, stderr };
}

async function install(b, args, keys, { cwd = b.work } = {}) {
  const { stdin, stdout } = terminal();
  let stderr = '';
  const pending = run(args, { cwd, env: b.env, stdin, stdout, stderr: { isTTY: true, write: (chunk) => { stderr += chunk; return true; } } });
  for (const [wait, key] of keys) {
    const stop = Date.now() + 10_000;
    while (!wait.test(stdout.text()) && Date.now() < stop) await delay(10);
    await delay(10);
    stdin.write(key);
  }
  return { code: await pending, out: stdout.text(), stderr };
}

const ASKED = /o off {3}Enter keeps this/u;

test('a user install asks the ground rules, then the dial; a typed number is saved as the user default', async (t) => {
  const b = box(t);
  const { code, out, stderr } = await install(b, ['install', '--user'], [[/Ground rules \[y\/N\]/u, 'y'], [ASKED, '8'], [/80%[\s\S]*Enter keeps/u, '0'], [/80%/u, ENTER]]);
  assert.equal(code, 0, stderr);
  assert.match(out, /LIT 1\/2 {2}· Ground rules/u);
  assert.match(out, /LIT 2\/2 {2}· Auto handoff/u);
  assert.match(out, /✓ Auto handoff +80%\n/u, 'the card folds');
  assert.match(out, /Auto handoff +80%/u, 'the closing card shows the same line');
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 80 });
  assert.equal(existsSync(projectFile(b)), false, 'a user install writes no project file');
  assert.deepEqual(readdirSync(join(b.home, '.grok')).filter((name) => name.endsWith('.tmp')), [], 'no temporary file is left');
});

test('Enter on an untouched dial changes nothing, and a stored default is where the knob starts', async (t) => {
  const b = box(t);
  const first = await install(b, ['install', '--user'], [[/Ground rules \[y\/N\]/u, 'n'], [ASKED, ENTER]]);
  assert.equal(first.code, 0, first.stderr);
  assert.equal(existsSync(userFile(b)), false, 'an untouched dial writes no file');
  assert.match(first.out, /✓ Auto handoff +off\n/u);
  assert.match(first.out, /40% is a good start\./u);
  mkdirSync(join(b.home, '.grok'), { recursive: true });
  writeFileSync(userFile(b), `${JSON.stringify({ enabled: true, percent: 65 })}\n`);
  const second = await install(b, ['install', '--user'], [[ASKED, ENTER]]);
  assert.equal(second.code, 0, second.stderr);
  assert.match(second.out, /LIT 1\/1 {2}· Auto handoff/u, 'a stored ground answer leaves the dial as the only step');
  assert.match(second.out, /✓ Auto handoff +65%\n/u);
  assert.doesNotMatch(second.out, /good start/u);
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 65 });
  const off = await install(b, ['install', '--user'], [[ASKED, 'o'], [/off/u, ENTER]]);
  assert.equal(off.code, 0, off.stderr);
  assert.deepEqual(read(userFile(b)), { enabled: false, percent: 65 }, 'off keeps the percent for the next on');
});

test('a project install asks the dial alone and saves the choice in the project file', async (t) => {
  const b = box(t);
  const { code, out, stderr } = await install(b, ['install'], [[ASKED, RIGHT], [/10%/u, RIGHT], [/15%/u, ENTER]]);
  assert.equal(code, 0, stderr);
  assert.match(out, /LIT 1\/1 {2}· Auto handoff/u);
  assert.deepEqual(read(projectFile(b)), { enabled: true, percent: 15 });
  assert.equal(existsSync(userFile(b)), false, 'a project install leaves the user default alone');
});

test('--auto-handoff answers the question: no card, one write, and the receipt says where', async (t) => {
  const b = box(t);
  const set = await cli(b, ['install', '--user', '--yes', '--auto-handoff', '70']);
  assert.equal(set.code, 0, set.stderr);
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 70 });
  assert.match(set.stdout, new RegExp(`AUTO_HANDOFF: 70% \\(your user default, in ${userFile(b).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  const off = await cli(b, ['install', '--user', '--yes', '--auto-handoff', 'off']);
  assert.equal(off.code, 0, off.stderr);
  assert.deepEqual(read(userFile(b)), { enabled: false, percent: 70 });
  assert.match(off.stdout, /AUTO_HANDOFF: off/u);
  const project = await cli(b, ['install', '--yes', '--auto-handoff', '55']);
  assert.equal(project.code, 0, project.stderr);
  assert.deepEqual(read(projectFile(b)), { enabled: true, percent: 55 });
  const { stdin, stdout } = terminal();
  const tty = await run(['install', '--user', '--auto-handoff', '40'], { cwd: b.work, env: { ...b.env, LITGROK_GROUND: 'off' }, stdin, stdout, stderr: stdout });
  assert.equal(tty, 0);
  assert.doesNotMatch(stdout.text(), /Ctrl\+C stop|or off \[/u, 'with the flag no question is shown at a terminal');
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 40 });
});

test('a bad --auto-handoff value exits before any change, like the other bad flags', async (t) => {
  const b = box(t);
  for (const value of ['0', '100', 'abc', '5%', '']) {
    const bad = await cli(b, ['install', '--user', '--yes', '--auto-handoff', value]);
    assert.equal(bad.code, 64, JSON.stringify(value));
    assert.match(bad.stderr, /Use a whole number from 1 to 99, or off; nothing was changed/u);
  }
  const missing = await cli(b, ['install', '--user', '--yes', '--auto-handoff']);
  assert.equal(missing.code, 64);
  const uninstall = await cli(b, ['uninstall', '--user', '--yes', '--auto-handoff', '50']);
  assert.equal(uninstall.code, 1, 'uninstall takes no such flag');
  assert.match(uninstall.stderr, /^Usage: /u);
  assert.deepEqual(readdirSync(b.home), [], 'nothing was written');
  assert.deepEqual(readdirSync(b.work), []);
  assert.match((await cli(b, ['--help'])).stdout, /--auto-handoff <percent>\|off/u, 'help lists the flag');
});

test('--yes, a preview, a pipe and CI never ask and never change the setting; a preview names what the flag would save', async (t) => {
  const b = box(t);
  mkdirSync(join(b.home, '.grok'));
  writeFileSync(userFile(b), `${JSON.stringify({ enabled: true, percent: 65 })}\n`);
  const before = readFileSync(userFile(b), 'utf8');
  for (const [args, extra] of [
    [['install', '--user', '--yes'], {}], [['install', '--user', '--dry-run'], {}], [['install', '--user'], {}], [['install', '--user'], { CI: '1' }],
  ]) {
    const result = await cli(b, args, { env: { ...b.env, ...extra } });
    assert.equal(result.code, 0, JSON.stringify([args, extra, result.stderr]));
    assert.doesNotMatch(result.stdout, /AUTO_HANDOFF|Auto handoff/u);
    assert.equal(readFileSync(userFile(b), 'utf8'), before);
  }
  const preview = await cli(b, ['install', '--user', '--dry-run', '--auto-handoff', '50']);
  assert.match(preview.stdout, new RegExp(`would save auto handoff 50% in ${userFile(b).replace(/[.*+?^${}()|[\]\\]/gu, '\\$&')}`, 'u'));
  assert.equal(readFileSync(userFile(b), 'utf8'), before, 'a preview writes nothing');
  assert.equal(existsSync(projectFile(b)), false);
});

test('update shares the flag with install', async (t) => {
  const b = box(t);
  const fetch = async () => new Response(JSON.stringify({ version: '0.0.1' }), { status: 200, headers: { 'content-type': 'application/json' } });
  const updated = await cli(b, ['update', '--user', '--yes', '--auto-handoff', '45'], { fetch });
  assert.equal(updated.code, 0, updated.stderr);
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 45 });
  const bad = await cli(b, ['update', '--user', '--yes', '--auto-handoff', 'x'], { fetch });
  assert.equal(bad.code, 64);
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 45 });
});

test('without cards a terminal gets one plain question with the default in brackets', async (t) => {
  const b = box(t);
  const answerWith = async (lines, env = {}) => {
    const stdin = new PassThrough();
    stdin.isTTY = true;
    const { stdout } = terminal();
    const pending = run(['install', '--user'], { cwd: b.work, env: { ...b.env, LITGROK_GROUND: 'off', ...env }, stdin, stdout, stderr: stdout });
    for (const line of lines) {
      const stop = Date.now() + 10_000;
      const shown = (stdout.text().match(/or off \[/gu) ?? []).length;
      while ((stdout.text().match(/: $/gmu) ?? []).length <= shown - 1 && !stdout.text().includes('or off [') && Date.now() < stop) await delay(10);
      await delay(15);
      stdin.write(line);
    }
    return { code: await pending, out: stdout.text(), stdin };
  };
  const number = await answerWith(['55\n']);
  assert.equal(number.code, 0);
  assert.match(number.out, /from 1 to 99, or off \[off\]: /u);
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 55 });
  const keep = await answerWith(['\n']);
  assert.match(keep.out, /or off \[55\]: /u, 'the stored value is the default');
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 55 });
  const off = await answerWith(['off\n']);
  assert.deepEqual(read(userFile(b)), { enabled: false, percent: 55 });
  assert.equal(off.stdin.isPaused(), true, 'the terminal is let go so the process can end');
  const retry = await answerWith(['abc\n', '40\n']);
  assert.match(retry.out, /"abc" is not a whole number from 1 to 99 or off\./u);
  assert.deepEqual(read(userFile(b)), { enabled: true, percent: 40 });
});

test('a user install writes through no link and a failed write is reported', async (t) => {
  const b = box(t);
  mkdirSync(join(b.home, '.grok'));
  const target = join(b.root, 'elsewhere.json');
  writeFileSync(target, 'mine\n');
  symlinkSync(target, userFile(b));
  const result = await cli(b, ['install', '--user', '--yes', '--auto-handoff', '50']);
  assert.equal(result.code, 1);
  assert.match(result.stderr, /Refusing a symbolic link or non-file/u);
  assert.equal(readFileSync(target, 'utf8'), 'mine\n');
});

test('uninstalling the user install removes the default with the other user settings; a project uninstall leaves it', async (t) => {
  const b = box(t);
  assert.equal((await cli(b, ['install', '--user', '--yes', '--auto-handoff', '60'])).code, 0);
  assert.equal((await cli(b, ['install', '--yes', '--auto-handoff', '30'])).code, 0);
  const preview = await cli(b, ['uninstall', '--user', '--dry-run']);
  assert.match(preview.stdout, /would remove the saved auto handoff default, if any, /u);
  assert.equal(existsSync(userFile(b)), true, 'a preview removes nothing');
  assert.equal((await cli(b, ['uninstall', '--yes'])).code, 0);
  assert.equal(existsSync(userFile(b)), true, 'a project uninstall keeps the user default');
  assert.equal(existsSync(projectFile(b)), true, 'the project file is the user\'s own setting and stays');
  assert.equal((await cli(b, ['uninstall', '--user', '--yes'])).code, 0);
  assert.equal(existsSync(userFile(b)), false);
});

// ---- who reads it, and in what order -------------------------------------------------------------------------------

function readers(t) {
  const b = box(t);
  mkdirSync(join(b.home, '.grok'), { recursive: true });
  const user = (value) => writeFileSync(userFile(b), typeof value === 'string' ? value : `${JSON.stringify(value)}\n`);
  const project = (value) => {
    mkdirSync(join(b.work, '.grok', 'litgrok'), { recursive: true });
    writeFileSync(projectFile(b), `${JSON.stringify(value)}\n`);
  };
  const resolve = (extra = {}) => resolveAutoHandoff({ env: { ...b.env, ...extra }, dirs: [b.work] });
  return { ...b, user, project, resolve };
}

test('precedence: environment, then the project file (an explicit off wins), then the user default, then off', (t) => {
  const r = readers(t);
  assert.deepEqual([r.resolve().active, r.resolve().source.enable], [false, 'default']);
  r.user({ enabled: true, percent: 80 });
  const fromUser = r.resolve();
  assert.deepEqual([fromUser.active, fromUser.percent, fromUser.userDefault, fromUser.source.enable, fromUser.source.percent], [true, 80, true, userFile(r), userFile(r)]);
  r.project({ enabled: true, percent: 50 });
  assert.deepEqual([r.resolve().percent, r.resolve().userDefault], [50, false]);
  r.project({ enabled: false, percent: null });
  const explicitOff = r.resolve();
  assert.deepEqual([explicitOff.active, explicitOff.enabled, explicitOff.source.enable], [false, false, '.grok/litgrok/auto-handoff.json'], 'a typed off beats the user default');
  r.project({ enabled: false, percent: 60 });
  assert.equal(r.resolve().active, false);
  rmSync(projectFile(r));
  assert.equal(r.resolve({ LITGROK_AUTO_HANDOFF: '0' }).active, false, 'the environment beats the user default');
  assert.deepEqual([r.resolve({ LITGROK_AUTO_HANDOFF_PERCENT: '40' }).percent, r.resolve({ LITGROK_AUTO_HANDOFF_PERCENT: '40' }).active], [40, true]);
  r.user({ enabled: false, percent: 80 });
  assert.equal(r.resolve({ LITGROK_AUTO_HANDOFF: '1' }).active, true);
  assert.equal(r.resolve({ LITGROK_AUTO_HANDOFF: '1' }).source.envOverridesFile, true);
});

test('a malformed, oversized, linked or foreign user file is ignored with a warning, and the project file still decides', (t) => {
  const r = readers(t);
  const symlinkTarget = join(r.root, 'real.json');
  writeFileSync(symlinkTarget, `${JSON.stringify({ enabled: true, percent: 80 })}\n`);
  for (const [name, write] of [
    ['not JSON', () => r.user('{nope')],
    ['oversized', () => r.user(`${JSON.stringify({ enabled: true, percent: 80 })}${' '.repeat(5000)}`)],
    ['wrong shape', () => r.user({ enabled: 'yes', percent: 80 })],
    ['percent out of range', () => r.user({ enabled: true, percent: 100 })],
    ['array', () => r.user('[1]')],
    ['symbolic link', () => { rmSync(userFile(r), { force: true }); symlinkSync(symlinkTarget, userFile(r)); }],
  ]) {
    rmSync(userFile(r), { force: true });
    write();
    const bad = r.resolve();
    assert.equal(bad.active, false, name);
    assert.equal(bad.invalid, false, `${name}: ignored, not poisoned`);
    assert.ok(bad.warnings.some((text) => text.includes(userFile(r)) && /ignored/u.test(text)), `${name}: ${JSON.stringify(bad.warnings)}`);
    r.project({ enabled: true, percent: 33 });
    assert.equal(r.resolve().percent, 33, `${name}: the project file still works`);
    assert.deepEqual(r.resolve().warnings, [], `${name}: a project file that decides never reads the user file`);
    rmSync(projectFile(r));
  }
  rmSync(userFile(r), { force: true });
  r.user({ enabled: true, percent: 80 });
  writeFileSync(projectFile(r), '{nope');
  const poisoned = r.resolve();
  assert.deepEqual([poisoned.active, poisoned.invalid], [false, true], 'a broken project file still fails closed');
});

test('GROK_HOME moves the user default the same way it moves the autonomy setting', (t) => {
  const r = readers(t);
  const elsewhere = join(r.root, 'grok-home');
  mkdirSync(elsewhere);
  assert.equal(userDefaultFile({ ...r.env, GROK_HOME: elsewhere }), join(elsewhere, 'litgrok-auto-handoff.json'));
  assert.equal(userDefaultFile({ ...r.env, GROK_HOME: 'relative' }), userFile(r), 'a relative GROK_HOME is ignored');
});

test('status, doctor and the typed command agree with the resolver and say where the value comes from', async (t) => {
  const r = readers(t);
  r.user({ enabled: true, percent: 80 });
  const status = await cli(r, ['auto-handoff', 'status']);
  assert.equal(status.code, 0, status.stderr);
  assert.match(status.stdout, /^Automatic handoff: ON at 80 percent$/mu);
  assert.ok(status.stdout.includes(`Set by: ${userFile(r)} (your user default)`), status.stdout);
  assert.ok(status.stdout.includes(`Percent: 80, from ${userFile(r)}`));
  assert.ok(status.stdout.includes(`User default file: ${userFile(r)}`));
  assert.equal(doctorLine({ env: r.env, cwd: r.work }), `AUTO_HANDOFF: 80% (set by ${userFile(r)})`);
  const doctor = await cli(r, ['doctor'], { fetch: async () => new Response(JSON.stringify({ version: '0.0.1' }), { status: 200 }) });
  assert.ok(doctor.stdout.includes(`AUTO_HANDOFF: 80% (set by ${userFile(r)})\nCOMPACTION: `), doctor.stdout);
  // `lit-handoff auto on` with no number reuses the default; a typed off in the project wins over it.
  const on = await cli(r, ['auto-handoff', 'on']);
  assert.match(on.stdout, /Automatic handoff is ON at 80 percent for this project\./u);
  assert.deepEqual(read(projectFile(r)), { enabled: true, percent: 80 });
  rmSync(projectFile(r));
  assert.equal((await cli(r, ['auto-handoff', 'off'])).code, 0);
  assert.deepEqual(read(projectFile(r)), { enabled: false, percent: null });
  const off = await cli(r, ['auto-handoff', 'status']);
  assert.match(off.stdout, /^Automatic handoff: OFF$/mu);
  assert.ok(off.stdout.includes(`Set by: ${projectFile(r).replace(`${r.work}/`, '')}`) || off.stdout.includes('Set by: .grok/litgrok/auto-handoff.json'), off.stdout);
  assert.equal(doctorLine({ env: { ...r.env, HOME: join(r.root, 'nobody') }, cwd: r.root }), null, 'nothing set, nothing said');
});
