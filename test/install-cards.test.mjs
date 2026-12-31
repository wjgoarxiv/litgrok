import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { PassThrough } from 'node:stream';
import test from 'node:test';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import { inspectGround } from '../bin/ground-rule.mjs';
import { cardTerminal, createCards, wrapCells } from '../bin/install-cards.mjs';
import { run } from '../bin/litgrok.mjs';

const BIN = fileURLToPath(new URL('../bin/litgrok.mjs', import.meta.url));
const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
// A home that holds no saved choice, so the machine's own one never decides a shape here.
const ENV = Object.freeze({ HOME: join(tmpdir(), 'litgrok-no-such-home'), LANG: 'en_US.UTF-8', TERM: 'xterm-256color', COLORTERM: 'truecolor', SSH_CONNECTION: 'test' });
const ROUND = Object.freeze({ ...ENV, LITGROK_HUD_GLYPHS: 'round' });
const CAPS = /[\ue0b4\ue0b6]/u;
const RIGHT = '\u001b[C';
const LEFT = '\u001b[D';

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
    // The rows of the last card drawn.
    card: () => plain(stdout.frames.filter((frame) => /Ctrl\+C stop/u.test(frame)).at(-1) ?? '').split('\n').filter((row) => row !== ''),
  });
  return { stdin, stdout };
}

function fakeHost(platform = 'linux') {
  const host = new EventEmitter();
  Object.assign(host, { pid: 4242, platform, sent: [], kill: (pid, signal) => host.sent.push([pid, signal]) });
  return host;
}

const QUESTION = { tag: 'LIT 1/1', title: 'Ground rules', note: 'Adds a short section; No leaves it out.', initial: false, yesText: 'add', noText: 'leave out' };

async function ask(keys, { question = QUESTION, env = ENV, size, host = fakeHost() } = {}) {
  const io = terminal(size);
  const cards = createCards({ ...io, env, host, settleMs: 5 });
  const pending = cards.confirm(question).then((value) => ({ value }), (error) => ({ error }));
  await delay(20);
  for (const key of keys) {
    if (typeof key === 'function') key(io, host);
    else io.stdin.write(key);
    await delay(5);
  }
  return { ...io, host, pending };
}

async function answerOf(keys, options) {
  const asked = await ask(keys, options);
  const result = await Promise.race([asked.pending, delay(1500, { pendingStill: true })]);
  return { ...asked, ...result };
}

test('the card names the step, the question, the default and the keys, and y, n and Enter answer it', async () => {
  for (const [keys, expected] of [
    [['y'], true], [['Y'], true], [['n'], false], [['\r'], false], [[LEFT, '\r'], true], [[RIGHT, '\r'], true],
    [['\t', '\r'], true], [['\t', '\t', '\r'], false], [['x', ' ', '\r'], false],
  ]) {
    const { value, stdout, stdin } = await answerOf(keys);
    assert.equal(value, expected, JSON.stringify(keys));
    const first = plain(stdout.frames.find((frame) => frame.includes('Ctrl+C stop')));
    assert.match(first, /╭─ {2}LIT 1\/1 {2}· Ground rules \[y\/N\] ─/u);
    assert.match(first, /❯ No \(default\)/u);
    assert.match(first, /Enter = No/u);
    assert.match(stdout.text(), expected ? /✓ Ground rules {9}add\n$/u : /✓ Ground rules {9}leave out\n$/u, 'the card folds to one row');
    assert.deepEqual(stdin.raw, [true, false], 'raw mode is given back');
    assert.ok(stdout.raw().lastIndexOf('\u001b[?25h') > stdout.raw().lastIndexOf('\u001b[?25l'), 'the cursor is shown again');
    assert.equal(stdin.isPaused(), true, 'a paused terminal lets the process end');
  }
});

test('the highlight, the Enter hint and a Yes default follow the keys', async () => {
  const moved = await ask([LEFT]);
  assert.match(moved.stdout.card().join('\n'), /❯ Yes/u);
  assert.match(moved.stdout.card().join('\n'), /Enter = Yes/u);
  assert.match(moved.stdout.card().join('\n'), / {2}No \(default\)/u, 'the default keeps its name');
  moved.stdin.write('\r');
  assert.deepEqual(await moved.pending, { value: true });
  const yes = await answerOf(['\r'], { question: { ...QUESTION, initial: true } });
  assert.equal(yes.value, true);
  assert.match(yes.stdout.card().join('\n'), /Ground rules \[Y\/n\][\s\S]*❯ Yes \(default\)/u);
});

test('Esc, unknown keys and keys typed before the card is drawn never answer', async () => {
  const io = terminal();
  const cards = createCards({ ...io, env: ENV, host: fakeHost(), settleMs: 40 });
  const pending = cards.confirm(QUESTION);
  io.stdin.write('y\r');
  await delay(80);
  io.stdin.write('\u001b');
  await delay(700);
  io.stdin.write('q');
  assert.equal(await Promise.race([pending, delay(60, 'open')]), 'open');
  io.stdin.write('n');
  assert.equal(await pending, false);
});

test('Ctrl+C gives the terminal back, then stops the whole job; Ctrl+D and a closed terminal reject', async () => {
  const stopped = await answerOf(['\u0003']);
  assert.match(stopped.error.message, /nothing was changed/u);
  assert.deepEqual(stopped.host.sent, [[0, 'SIGINT']]);
  assert.deepEqual(stopped.stdin.raw, [true, false]);
  assert.match(stopped.stdout.text(), /✗ Ground rules +stopped\n$/u);
  assert.equal(stopped.host.eventNames().length, 0, 'no listener is left on the process');
  for (const key of ['\u0004', (io) => io.stdin.end()]) {
    const { error, host, stdin } = await answerOf([key]);
    assert.match(error.message, /nothing was changed/u);
    assert.deepEqual(host.sent, []);
    assert.deepEqual(stdin.raw, [true, false]);
  }
});

test('a signal restores the terminal and is passed on; Ctrl+Z suspends and fg draws the card again', async () => {
  const signalled = await ask([(io, host) => host.emit('SIGTERM', 'SIGTERM')]);
  assert.deepEqual(signalled.host.sent, [[4242, 'SIGTERM']]);
  assert.deepEqual(signalled.stdin.raw, [true, false]);
  const paused = await ask(['\u001a']);
  assert.deepEqual(paused.host.sent, [[0, 'SIGTSTP']]);
  const before = paused.stdout.frames.length;
  paused.host.emit('SIGCONT');
  assert.ok(paused.stdout.frames.slice(before).some((frame) => frame.includes('Ctrl+C stop')));
  paused.stdin.write('y');
  assert.deepEqual(await paused.pending, { value: true });
  assert.deepEqual(paused.stdin.raw, [true, false, true, false]);
});

test('every card row fits the window from 40 to 120 columns and in short windows, and a resize draws it anew', async () => {
  for (const columns of [40, 41, 47, 60, 80, 110, 120, 200]) {
    for (const rows of [12, 16, 24, 50]) {
      const asked = await ask([], { size: { columns, rows } });
      const card = asked.stdout.card();
      assert.ok(card.length < rows, `${columns}x${rows}: ${card.length} rows`);
      for (const row of card) assert.ok(cells(row) < columns, `${columns}x${rows}: ${row}`);
      assert.equal(new Set(card.map(cells)).size, 1, `${columns}x${rows}: the right edge is straight`);
      assert.match(card.join('\n'), /Yes[\s\S]*No/u);
      assert.match(card.join('\n'), /default/u);
      asked.stdin.write('n');
      assert.deepEqual(await asked.pending, { value: false });
    }
  }
  const resized = await ask([(io) => {
    io.stdout.columns = 44;
    io.stdout.emit('resize');
  }], { size: { columns: 100, rows: 30 } });
  for (const row of resized.stdout.card()) assert.ok(cells(row) < 44, row);
  resized.stdin.write('n');
  await resized.pending;
});

test('the agent hint takes an empty row of the first card only, and changes no height', async () => {
  const hints = ['Agent? See npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --agent.', 'Agent? See litgrok install --agent.'];
  for (const columns of [40, 60, 80, 120]) {
    for (const rows of [12, 16, 24, 50]) {
      const shown = [];
      for (const given of [[], hints]) {
        const io = terminal({ columns, rows });
        const cards = createCards({ ...io, env: ENV, host: fakeHost(), settleMs: 5, hints: given });
        for (let turn = 0; turn < 2; turn += 1) {
          const pending = cards.confirm(QUESTION);
          await delay(10);
          shown.push(io.stdout.card());
          io.stdin.write('n');
          await pending;
        }
      }
      const [plainFirst, plainSecond, first, second] = shown;
      const name = `${columns}x${rows}`;
      assert.equal(first.length, plainFirst.length, name);
      assert.deepEqual(second, plainSecond, name);
      for (const row of first) assert.ok(cells(row) < columns, `${name}: ${row}`);
      const hinted = first.filter((row) => row.includes('Agent? See'));
      if (plainFirst.some((row) => /^ │ +│$/u.test(row)) && columns >= 60 && rows >= 24) assert.equal(hinted.length, 1, name);
      assert.ok(hinted.length <= 1, name);
      if (columns === 120 && rows === 50) assert.ok(hinted[0].includes(hints[0]));
      if (columns === 60 && rows === 50) assert.ok(hinted[0].includes(hints[1]));
    }
  }
});

test('colour follows the terminal: 24-bit, 256, 16, none with ASCII borders', async () => {
  const shown = async (env) => (await answerOf(['n'], { env })).stdout.raw();
  assert.match(await shown(ENV), /\u001b\[38;2;187;154;247m[\s\S]*\u001b\[38;2;255;158;100m/u, 'the frame runs from Tokyo Night magenta to orange');
  const indexed = await shown({ ...ENV, COLORTERM: '' });
  assert.match(indexed, /\u001b\[38;5;\d+m/u);
  assert.doesNotMatch(indexed, /[34]8;2;/u);
  const basic = await shown({ LANG: 'C.UTF-8', TERM: 'xterm' });
  assert.match(basic, /\u001b\[95m/u);
  assert.doesNotMatch(basic, /[34]8;[25];/u);
  const bare = await shown({ LC_ALL: 'C', TERM: 'xterm-256color' });
  assert.doesNotMatch(bare, /\u001b\[[0-9;]*m/u);
  assert.match(plain(bare), /\+- \[LIT 1\/1\] - Ground rules \[y\/N\] -+\+/u);
  assert.match(plain(bare), /# {2}> No \(default\) {3}#/u);
  assert.match(plain(bare), /^[\x20-\x7e\n]*$/u, 'nothing but ASCII');
});

test('cards need a person: two terminals, raw mode, no CI, no dumb terminal, no preset answer, room to draw', () => {
  const ok = { ...terminal(), env: ENV };
  assert.equal(cardTerminal(ok), true);
  assert.equal(cardTerminal({ ...ok, stdin: { isTTY: true } }), false, 'no raw mode');
  assert.equal(cardTerminal({ ...ok, stdin: Object.assign(new PassThrough(), { setRawMode() {} }) }), false);
  assert.equal(cardTerminal({ ...ok, stdout: { isTTY: false } }), false);
  for (const env of [{ CI: '' }, { TERM: 'dumb' }, { LITGROK_GROUND: 'on' }]) assert.equal(cardTerminal({ ...ok, env: { ...ENV, ...env } }), false, JSON.stringify(env));
  assert.equal(cardTerminal({ ...terminal({ columns: 39 }), env: ENV }), false);
  assert.equal(cardTerminal({ ...terminal({ rows: 11 }), env: ENV }), false);
});

test('wrapping drops nothing and counts wide characters', () => {
  const path = '/very/long/폴더/with/한글/and/more/segments/than/fit';
  const lines = wrapCells(`Scope is ${path}`, 12);
  assert.equal(lines.join('').replace('Scope is', ''), path);
  for (const line of lines) assert.ok([...line].reduce((sum, ch) => sum + (/[가-힣]/u.test(ch) ? 2 : 1), 0) <= 12, line);
});

const FORMS = Object.freeze({
  round: ROUND, square: ENV, light: { ...ROUND, COLORFGBG: '0;15' }, indexed: { ...ROUND, COLORTERM: '' }, basic: { ...ROUND, COLORTERM: '', TERM: 'xterm' }, ascii: { ...ROUND, LC_ALL: 'C' },
});
const bare = (text) => plain(text).replace(/[\ue0b4\ue0b6]/gu, ' ');

async function everyCard(env, size) {
  const io = terminal(size);
  const cards = createCards({ ...io, env, host: fakeHost(), settleMs: 1 });
  cards.banner(['MARK', 'mark'], 'litgrok v9.9.9 · a name that is longer than the narrowest window allows');
  cards.intro('Installs into ~/.grok, user scope (--project for project scope). 9 files, byte-identical copies.');
  const asking = cards.confirm(QUESTION);
  await delay(8);
  io.stdin.write('y');
  await asking;
  const work = cards.work({ title: 'Installing LitGrok 9.9.9', steps: [{ name: 'Payload', text: 'read the packaged files' }, { name: 'Ownership', text: 'compare every file with the last install' }] });
  work.open();
  work.finish('ok', 'Payload', '9 files discovered');
  work.finish('ok', 'Ownership', '9 missing · 0 already-current · 0 owned · 0 conflicts');
  work.close();
  const sections = [
    { head: 'Installed', rows: [{ status: 'ok', label: 'Scope', value: '~/.grok (user scope; use --project for project scope)' }, { status: 'warning', label: 'Status line', value: 'existing user status_line preserved' }] },
    { head: 'Next', rows: [{ label: 'A label longer than its column', value: 'still followed by its value' }] },
  ];
  cards.summary({ title: 'LitGrok 9.9.9 is installed', sections });
  cards.text(['Plain words under the cards.', { command: 'litgrok extensions install <skill> --yes' }], 'LitFamily extensions');
  return io.stdout;
}

test('every card fits every window in every form, with a straight frame, and the caps change no width and no word', async () => {
  for (const columns of [40, 60, 80, 100, 120]) {
    for (const rows of [12, 16, 24, 60]) {
      const shown = {};
      for (const [form, env] of Object.entries(FORMS)) {
        const name = `${form} ${columns}x${rows}`;
        const stdout = await everyCard(env, { columns, rows });
        const text = stdout.text();
        shown[form] = text;
        for (const line of text.split('\n')) {
          if (/litgrok extensions install/u.test(line)) continue;
          assert.ok(cells(line) < columns, `${name}: ${line}`);
          if (/^ [╭│╰+|]/u.test(line)) assert.equal(cells(line), Math.min(100, columns - 2) + 1, `${name}: ${line}`);
        }
        assert.equal(CAPS.test(text), form === 'round', `${name}: caps`);
        assert.doesNotMatch(text, /[░▒▓▯▐▌▄▀]/u, `${name}: no texture`);
        if (form === 'round') assert.equal([...text.matchAll(/\ue0b6/gu)].length, [...text.matchAll(/\ue0b4/gu)].length, `${name}: every fill has both caps`);
        assert.match(text, /Ctrl\+C stop/u, name);
      }
      assert.equal(bare(shown.round), bare(shown.square), `${columns}x${rows}: round and square say the same in the same cells`);
      assert.equal(shown.light, shown.square, 'a light background keeps square ends');
    }
  }
});

test('one blank row stands between blocks, values start in column 24, and the pill names the step', async () => {
  const stdout = await everyCard(ENV, { columns: 80, rows: 60 });
  // What stays on screen: each redraw replaces the rows the cursor went back over.
  const screen = [];
  for (const frame of stdout.frames) {
    const up = Number(/^\u001b\[(\d+)A/u.exec(frame)?.[1] ?? 0);
    if (/\u001b\[\?25/u.test(frame)) continue;
    const lines = plain(frame).split('\n').slice(0, -1);
    if (up > 0 && frame.includes('\u001b[J')) screen.splice(screen.length - up, up, ...lines);
    else if (up > 0) lines.forEach((line, index) => { if (line !== '') screen[screen.length - up + index] = line; });
    else screen.push(...lines);
  }
  for (let index = 1; index < screen.length; index += 1) assert.ok(screen[index] !== '' || screen[index - 1] !== '', `two blank rows at ${index}`);
  const at = (pattern) => screen.findIndex((line) => pattern.test(line));
  assert.equal(at(/✓ Ground rules/u) + 1, at(/✓ Install steps/u), 'folded rows stand together');
  for (const block of [/Installs into/u, /✓ Ground rules/u, /is installed/u, /^ LitFamily extensions/u]) assert.equal(screen[at(block) - 1], '', String(block));
  for (const value of ['add', '2 of 2 checked', '~/.grok', 'existing user']) assert.equal(screen.find((line) => line.includes(value) && /[✓!]/u.test(line)).indexOf(value), 24, value);
  assert.match(screen[at(/is installed/u)], /^ ╭─ {2}LIT {2}· LitGrok 9\.9\.9 is installed ─+╮$/u);
  assert.match(screen[at(/is installed/u) + 1], /^ │ +│$/u);
  assert.match(screen.join('\n'), /│ · A label longer than its column still followed by its value/u);
  assert.match(screen.join('\n'), /^ {5}litgrok extensions install <skill> --yes$/mu);
});

test('colours (Tokyo Night): ink on the pill and the chip, a warning in amber, a stop in red on every side', async () => {
  const round = (await everyCard(ROUND, { columns: 100, rows: 60 })).raw();
  assert.match(round, /\u001b\[38;2;255;158;100m\ue0b6\u001b\[0m\u001b\[1;38;2;22;22;30;48;2;/u, 'the step pill starts orange (#ff9e64) with #16161e ink');
  assert.match(round, /\u001b\[38;2;187;154;247m\ue0b6\u001b\[0m\u001b\[1;38;2;22;22;30;48;2;/u, 'the lit button starts magenta (#bb9af7)');
  assert.match(round, /\u001b\[38;2;122;162;247m\ue0b4/u, 'and ends blue (#7aa2f7)');
  assert.match(round, /\u001b\[1;38;2;224;175;104m!/u);
  const { stdout, ...io } = terminal({ columns: 100, rows: 60 });
  createCards({ ...io, stdout, env: ROUND, host: fakeHost() }).summary({ title: 'INSTALL STOPPED', failed: true, sections: [{ head: 'What happened', rows: [{ status: 'failed', label: 'Reason', value: 'it did' }] }] });
  const sides = stdout.raw().split('\n').filter((line) => /[│╭╰]/u.test(line));
  for (const line of sides) assert.match(line, /^ \u001b\[38;2;247;118;142m[│╭╰]/u);
  assert.match(stdout.raw(), /\u001b\[38;2;255;158;100m\ue0b6/u, 'the pill keeps its colour');
});

test('a key press rewrites the buttons and the hint, not the whole card', async () => {
  const { stdout, stdin, pending } = await ask([LEFT]);
  const frames = stdout.frames.filter((frame) => /Ctrl\+C stop/u.test(frame));
  assert.equal(frames.length, 2);
  assert.match(frames[0], /Adds a short section/u);
  assert.doesNotMatch(frames[1], /Adds a short section|LIT 1\/1/u);
  assert.match(plain(frames[1]), /❯ Yes/u);
  stdin.write('n');
  await pending;
});

test('warnings wait for the work card, which folds with a ! and their count; a stopped one stays', async () => {
  const steps = [{ name: 'Safety', text: 'check' }, { name: 'Write', text: 'copy' }];
  const finished = terminal();
  const work = createCards({ ...finished, env: ENV, host: fakeHost() }).work({ title: 'Installing', steps });
  work.open();
  for (const { name } of steps) work.finish('ok', name, 'done');
  work.close({ warnings: 2 });
  assert.match(finished.stdout.text(), /! Install steps +2 of 2 checked · 2 warnings below\n$/u);
  const stopped = terminal();
  const broken = createCards({ ...stopped, env: ENV, host: fakeHost() }).work({ title: 'Installing', steps });
  broken.open();
  broken.finish('failed', 'Safety', 'a symlink is in the way');
  broken.close();
  assert.doesNotMatch(stopped.stdout.text(), /Install steps/u);
  assert.match(stopped.stdout.text(), /· Write +copy[\s\S]*✗ Safety +a symlink is in the way/u);
});

function project() {
  const home = mkdtempSync(join(tmpdir(), 'litgrok-cards-'));
  return { home, env: { ...ENV, HOME: home } };
}

// A run that asks the auto handoff question (a card, or one line when there are no cards) is answered with Enter, which
// keeps what it shows; `dial: false` is for a run that must not ask it.
const DIAL_ASKED = /o off|or off \[/u;

async function install(args, key, { home, env }, size = { columns: 80, rows: 40 }, { dial = true } = {}) {
  const { stdin, stdout } = terminal(size);
  let stderr = '';
  const pending = run(args, { cwd: home, env, stdin, stdout, stderr: { isTTY: true, write: (chunk) => { stderr += chunk; return true; } } });
  if (key) {
    while (!stdout.text().includes('Ctrl+C stop')) await delay(10);
    stdin.write(key);
  }
  if (dial) {
    while (!DIAL_ASKED.test(stdout.text()) && (await Promise.race([pending, delay(10, 'wait')])) === 'wait') { /* wait for the question */ }
    if (DIAL_ASKED.test(stdout.text())) stdin.write('\n');
  }
  return { code: await pending, out: stdout.text(), stderr };
}

test('a user install at a terminal asks in a card and closes with a card; the stored answer is the same as before', async () => {
  const box = project();
  try {
    const yes = await install(['install', '--user'], 'y', box);
    assert.equal(yes.code, 0, yes.stderr);
    assert.match(yes.out, /✓ Ground rules +add\n/u);
    assert.match(yes.out, /LIT 1\/2 .*Ground rules/u);
    assert.match(yes.out, /LIT 2\/2 .*Auto handoff/u);
    assert.match(yes.out, /^ ✓ Install steps +4 of 4 checked\n/mu);
    for (const label of ['Payload', 'Safety', 'Ownership', 'Write']) assert.match(yes.out, new RegExp(`✓ ${label} `, 'u'));
    assert.match(yes.out, new RegExp(`LIT +· LitGrok ${VERSION.replaceAll('.', '\\.')} is installed`, 'u'));
    assert.match(yes.out, /Hooks +project hooks require trust from a Git project root/u);
    assert.match(yes.out, /Installer never runs git init or changes trust/u);
    assert.match(yes.out, /restart Grok Build/u);
    assert.match(yes.out, /LitFamily extensions\n/u);
    assert.match(yes.out, /\n ROUND_ENDS: square \(no surface enabled; [^\n]+\)\n$/u, 'the card run ends with the same one line');
    assert.match(yes.out, /Agent\? See /u);
    assert.doesNotMatch(yes.out, /INSTALL RECEIPT|INSTALL STEPS|MODEL ROUTE/u);
    assert.equal(inspectGround(readFileSync(join(box.home, '.grok/rules/00-litgrok.md'), 'utf8')).state, 'present');
    const again = await install(['install', '--user'], 'n', box);
    assert.equal(again.code, 0, again.stderr);
    assert.match(again.out, /Ground rules +left out \(litgrok ground on adds them\)/u);
    assert.equal(JSON.parse(readFileSync(join(box.home, '.grok/litgrok-ground.json'), 'utf8')).mode, 'off');
    const quiet = await install(['install', '--user'], null, box);
    assert.doesNotMatch(quiet.out, /Ground rules \[/u, 'a stored no is not asked again');
    assert.match(quiet.out, /✓ Files +already current · 0 written/u);
    const gone = await install(['uninstall', '--user'], null, box);
    assert.equal(gone.code, 0, gone.stderr);
    assert.match(gone.out, /LitGrok is removed/u);
  } finally {
    rmSync(box.home, { recursive: true, force: true });
  }
});

test('a refused install names the file on stderr and closes with a failure card', async () => {
  const box = project();
  try {
    const target = join(box.home, '.grok', 'skills', 'lit-plan', 'SKILL.md');
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, 'mine\n');
    const refused = await install(['install'], null, box);
    assert.equal(refused.code, 1);
    assert.ok(refused.stderr.includes(`Refusing to overwrite different existing file: ${target}`));
    assert.match(refused.out, /✗ Ownership[\s\S]*INSTALL STOPPED[\s\S]*✗ Stage +OWNERSHIP[\s\S]*✗ Reason[\s\S]*Next\b/u);
    assert.doesNotMatch(refused.out, /Install steps|is installed/u, 'the work card stays, and nothing claims an install');
    assert.equal(readFileSync(target, 'utf8'), 'mine\n');
  } finally {
    rmSync(box.home, { recursive: true, force: true });
  }
});

test('--yes, previews and a preset answer keep the plain text on a terminal', async () => {
  for (const [args, env] of [
    [['install', '--user', '--yes'], {}], [['install', '--user', '--dry-run'], {}], [['install', '--user'], { NO_COLOR: '1' }],
    [['install', '--user'], { LITGROK_GROUND: 'on' }], [['install'], { TERM: 'dumb' }],
  ]) {
    const box = project();
    try {
      const { code, out } = await install(args, null, { home: box.home, env: { ...box.env, ...env } });
      assert.equal(code, 0);
      assert.match(out, /╭─ MODEL ROUTE/u, JSON.stringify([args, env]));
      assert.doesNotMatch(out, /LIT 1\/1|is installed/u);
      // --yes and a preview never ask the auto handoff question; a preset ground answer leaves it, as a line, to the person.
      if (args.includes('--yes') || args.includes('--dry-run') || env.NO_COLOR) assert.doesNotMatch(out, /Auto handoff:|o off/u, JSON.stringify([args, env]));
    } finally {
      rmSync(box.home, { recursive: true, force: true });
    }
  }
});

test('the plain question lets go of the terminal, so the process can end', async () => {
  const box = project();
  const { stdout } = terminal();
  const stdin = new PassThrough();
  stdin.isTTY = true;
  try {
    const pending = run(['install', '--user'], { cwd: box.home, env: box.env, stdin, stdout, stderr: stdout });
    while (!stdout.text().includes('[y/N] ')) await delay(10);
    stdin.write('n\n');
    while (!stdout.text().includes('or off [off]: ')) await delay(10);
    stdin.write('\n');
    assert.equal(await pending, 0);
    assert.equal(stdin.isPaused(), true);
  } finally {
    rmSync(box.home, { recursive: true, force: true });
  }
});

const tmuxMissing = process.platform === 'win32' || spawnSync('tmux', ['-V']).status !== 0;

test('the real installer answers keys in a real terminal and then ends', { skip: tmuxMissing && 'tmux is not installed' }, async () => {
  const box = project();
  const socket = `litgrok-cards-${process.pid}`;
  const tmux = (...args) => spawnSync('tmux', ['-u', '-L', socket, ...args], { encoding: 'utf8' });
  const screen = () => tmux('capture-pane', '-p', '-S', '-').stdout ?? '';
  const until = async (pattern) => {
    const stop = Date.now() + 30_000;
    while (!pattern.test(screen()) && Date.now() < stop) await delay(100);
    assert.match(screen(), pattern);
  };
  try {
    // A no that was given before: this run does not ask about Tern on a computer that has it.
    mkdirSync(join(box.home, '.grok'), { recursive: true });
    writeFileSync(join(box.home, '.grok', 'litgrok-tern-list.json'), '{"schema":"litgrok.tern-list/v1","answer":"no"}\n');
    const quoted = [process.execPath, BIN].map((part) => `'${part.replaceAll("'", "'\\''")}'`).join(' ');
    const command = `cd '${box.home}' && env -i PATH=/usr/bin:/bin HOME='${box.home}' TERM=xterm-256color COLORTERM=truecolor LANG=en_US.UTF-8 ${quoted} install --user; echo "ENDED $?"; sleep 30`;
    assert.equal(tmux('-f', '/dev/null', 'new-session', '-d', '-x', '80', '-y', '30', command).status, 0);
    await until(/❯ No \(default\)/u);
    tmux('send-keys', 'Left');
    await until(/❯ Yes/u);
    tmux('send-keys', 'Enter');
    await until(/Enter keeps this/u);
    tmux('send-keys', 'Enter');
    await until(/ENDED 0/u);
    assert.match(screen(), /✓ Ground rules +add\n/u);
    assert.match(screen(), /✓ Auto handoff +off\n/u);
    assert.doesNotMatch(screen(), /Ctrl\+C stop/u, 'the card folded away');
    assert.equal(existsSync(join(box.home, '.grok/skills/lit-plan/SKILL.md')), true);
  } finally {
    tmux('kill-server');
    rmSync(box.home, { recursive: true, force: true });
  }
});
