// How the sidebar list gets into Tern and out of it: one y/N question at the end of an install, `litgrok tern`, update and
// uninstall. Every run has a throwaway home and a stand-in for `tern`; one test asks the real Tern with settings of its own.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

import { digestOf } from '../bin/tern-list.mjs';
import { run } from '../bin/litgrok.mjs';
import { answering, terminal } from './support/extension-fakes.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const OWN = join(ROOT, 'tern');
const QUESTION = /sidebar of Tern\?.*\[y\/N\]/su;
const posix = { skip: process.platform === 'win32' ? 'the stand-in is a shell script' : false };

const FAKE_TERN = `#!${process.execPath}
const { appendFileSync, cpSync, existsSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const [group, verb, target, force] = process.argv.slice(2);
const dir = join(process.env.HOME, 'tern-settings', 'plugins');
if (group !== 'plugin') process.exit(2);
if (verb === 'dir') { process.stdout.write(JSON.stringify({ dir })); process.exit(0); }
appendFileSync(join(process.env.HOME, 'tern-calls.log'), [verb, force].filter(Boolean).join(' ') + '\\n');
if (process.env.TERN_BROKEN) { process.stderr.write('the disk is full\\n'); process.exit(1); }
const at = join(dir, 'litgrok');
if (verb === 'install') {
  if (existsSync(at) && force !== '--force') { process.stderr.write('litgrok is already installed\\n'); process.exit(1); }
  rmSync(at, { recursive: true, force: true });
  cpSync(target, at, { recursive: true });
} else if (verb === 'remove') rmSync(at, { recursive: true, force: true });
else process.exit(2);
`;

/** One user with a home, a project and, unless told otherwise, a Tern on the PATH. */
function user(t, { found = true, env: more = {}, windows } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-tern-install-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const [home, project, bin] = ['home', 'project', 'bin'].map((name) => join(root, name));
  for (const folder of [home, project, bin]) mkdirSync(folder);
  if (found) writeFileSync(join(bin, 'tern'), FAKE_TERN, { mode: 0o755 });
  const env = { HOME: home, PATH: bin, XDG_CACHE_HOME: join(root, 'cache'), ...more };
  const plugin = join(home, 'tern-settings', 'plugins', 'litgrok');
  const files = join(home, '.grok', 'litgrok-tern');
  const record = join(home, '.grok', 'litgrok-tern-list.json');
  const go = async (args, { tty = false, answer, also = {} } = {}) => {
    const io = terminal({ tty });
    const work = () => run(args, { stdin: io.stdin, stdout: io.stdout, stderr: io.stderr, cwd: project, env: { ...env, ...also }, ...(windows ? { windows } : {}) });
    const { result, asked } = answer === undefined
      ? { result: await Promise.race([work(), new Promise((resolve) => { setTimeout(() => resolve('waited'), 30_000).unref(); })]), asked: false }
      : await answering(io, work, answer);
    return { code: result, asked, text: io.text() + io.errors() };
  };
  return {
    home, project, env, plugin, files, record, go,
    answer: () => (existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')).answer : null),
    calls: () => (existsSync(join(home, 'tern-calls.log')) ? readFileSync(join(home, 'tern-calls.log'), 'utf8').trim().split('\n') : []),
  };
}
const INSTALL = ['install', '--project', '--auto-handoff', 'off'];
const read = (folder) => Object.fromEntries(readdirSync(folder).sort().map((name) => [name, readFileSync(join(folder, name), 'utf8')]));
const isOurs = (plugin) => assert.deepEqual(read(plugin), read(OWN));

test('an install asks once where Tern is found, Enter is No, and the No is kept', posix, async (t) => {
  for (const answer of ['\n', 'n\n']) {
    const one = user(t);
    const first = await one.go(INSTALL, { tty: true, answer });
    assert.equal(first.code, 0, first.text);
    assert.match(first.text, QUESTION);
    assert.match(first.text, /litgrok tern on/u, 'it says how to add the list later');
    assert.equal(one.answer(), 'no');
    assert.equal(existsSync(one.files), false, 'no folder for the hooks');
    const again = await one.go(INSTALL, { tty: true });
    assert.equal(again.code, 0, again.text);
    assert.doesNotMatch(again.text, /Tern/u);
    assert.deepEqual(one.calls(), []);
  }
});

test('a yes puts the list in, a second install leaves it, and uninstall takes it and its files out', posix, async (t) => {
  const one = user(t);
  const first = await one.go(INSTALL, { tty: true, answer: 'y\n' });
  assert.equal(first.code, 0, first.text);
  isOurs(one.plugin);
  assert.equal(one.answer(), 'yes');
  assert.equal(statSync(one.files).mode & 0o077, 0, 'the folder is for the user only');
  const again = await one.go(INSTALL, { tty: true });
  assert.equal(again.code, 0, again.text);
  assert.deepEqual(one.calls(), ['install']);
  writeFileSync(join(one.files, '7.json'), '{}');
  const preview = await one.go(['uninstall', '--project', '--dry-run']);
  assert.match(preview.text, /would take the list of chats out of Tern/u);
  assert.equal(existsSync(one.plugin), true);
  const out = await one.go(['uninstall', '--project', '--yes']);
  assert.equal(out.code, 0, out.text);
  assert.match(out.text, /list of chats is out of Tern/u);
  assert.deepEqual([one.plugin, one.files, one.record].map(existsSync), [false, false, false]);
});

test('no Tern: no question and no word about it', posix, async (t) => {
  const one = user(t, { found: false });
  const { code, text } = await one.go(INSTALL, { tty: true });
  assert.equal(code, 0, text);
  assert.doesNotMatch(text, /Tern/u);
  assert.equal(one.answer(), null);
  const status = await one.go(['tern', 'status']);
  assert.equal(status.code, 0);
  assert.match(status.text, /Tern was not found/u);
  const on = await one.go(['tern', 'on']);
  assert.equal(on.code, 1);
  assert.match(on.text, /Tern was not found/u);
  assert.equal(one.answer(), null);
});

test('--yes is no answer to the question, and --dry-run, CI and a run without a terminal never wait', posix, async (t) => {
  const one = user(t);
  for (const [args, how] of [
    [[...INSTALL, '--dry-run'], { tty: true }], [INSTALL, { tty: true, also: { CI: '1' } }], [INSTALL, {}],
    [[...INSTALL, '--yes'], { tty: true }], [[...INSTALL, '--yes'], {}],
  ]) {
    const { code, text } = await one.go(args, how);
    assert.equal(code, 0, text);
    assert.doesNotMatch(text, QUESTION);
  }
  assert.deepEqual([one.calls(), one.answer(), existsSync(one.files)], [[], null, false]);
});

test('an update renews the copy LitGrok made without a question', posix, async (t) => {
  const one = user(t);
  await one.go(['tern', 'on']);
  // What an older release put there, as its record tells.
  writeFileSync(join(one.plugin, 'plugin.toml'), 'id = "litgrok"\nversion = "0"\n');
  const { digestOf } = await import('../bin/tern-list.mjs');
  writeFileSync(one.record, JSON.stringify({ ...JSON.parse(readFileSync(one.record, 'utf8')), digest: digestOf(one.plugin) }));
  assert.match((await one.go(['tern', 'status'])).text, /older/u);
  const { code, text } = await one.go([...INSTALL, '--yes']);
  assert.equal(code, 0, text);
  assert.doesNotMatch(text, QUESTION);
  assert.deepEqual(one.calls(), ['install', 'install --force']);
  isOurs(one.plugin);
  const settled = await one.go([...INSTALL, '--yes']);
  assert.equal(settled.code, 0);
  assert.equal(one.calls().length, 2);
});

test('a list the user took out in Tern stays out, and the hooks stop writing for it', posix, async (t) => {
  const one = user(t);
  await one.go(['tern', 'on']);
  rmSync(one.plugin, { recursive: true });
  const { code, text } = await one.go([...INSTALL, '--yes']);
  assert.equal(code, 0, text);
  assert.deepEqual([one.calls(), one.answer(), existsSync(one.files)], [['install'], 'no', false]);
});

test('a linked, edited or foreign plugin of the same name stays, and it is said', posix, async (t) => {
  const cases = {
    linked: ({ plugin }) => { mkdirSync(dirname(plugin), { recursive: true }); writeFileSync(`${plugin}.path`, '/work/my-list'); },
    foreign: ({ plugin }) => { mkdirSync(plugin, { recursive: true }); writeFileSync(join(plugin, 'plugin.toml'), 'id = "litgrok"\n'); },
    link: ({ home, plugin }) => { const mine = join(home, 'mine'); cpSync(OWN, mine, { recursive: true }); mkdirSync(dirname(plugin), { recursive: true }); symlinkSync(mine, plugin); },
    edited: async ({ go, plugin }) => { await go(['tern', 'on']); appendFileSync(join(plugin, 'list.css'), '.head { color: red; }\n'); },
  };
  for (const [name, put] of Object.entries(cases)) {
    const one = user(t);
    await put(one);
    const look = () => (existsSync(one.plugin) ? read(one.plugin) : null);
    const [before, calls] = [look(), one.calls()];
    const stays = async (args, how) => {
      const { code, text } = await one.go(args, how);
      assert.doesNotMatch(text, QUESTION, name);
      assert.match(text, /plugin litgrok in Tern .*stays as it is/u, `${name}: ${args.join(' ')}`);
      assert.deepEqual([look(), one.calls()], [before, calls], `${name}: ${args.join(' ')}`);
      return code;
    };
    await stays(INSTALL, { tty: true });
    assert.equal(await stays(['tern', 'on']), 1);
    assert.equal(await stays(['tern', 'status']), 0);
    if (name === 'edited') {
      assert.equal(await stays(['uninstall', '--project', '--yes']), 0);
      assert.deepEqual([one.answer(), existsSync(one.files)], [null, false]);
    }
    assert.equal(await stays(['tern', 'off']), 1);
    assert.deepEqual([one.answer(), existsSync(one.files)], ['no', false], 'nothing is written after a no');
  }
});

test('the command puts the list in, takes it out and tells how it stands', posix, async (t) => {
  const one = user(t);
  assert.match((await one.go(['tern'])).text, /is not in Tern.*litgrok tern on/su);
  const on = await one.go(['tern', 'on']);
  assert.equal(on.code, 0, on.text);
  isOurs(one.plugin);
  assert.match((await one.go(['tern', 'status'])).text, /is in the sidebar of Tern.*litgrok tern off/su);
  assert.equal((await one.go(['tern', 'on'])).code, 0);
  writeFileSync(join(one.files, '7.json'), '{}');
  writeFileSync(join(one.files, 'notes.txt'), 'mine');
  const off = await one.go(['tern', 'off']);
  assert.equal(off.code, 0, off.text);
  assert.equal(existsSync(one.plugin), false);
  assert.deepEqual(readdirSync(one.files), ['notes.txt'], 'only files of LitGrok go');
  assert.equal(one.answer(), 'no');
  assert.deepEqual(one.calls(), ['install', 'remove']);
  assert.doesNotMatch((await one.go(INSTALL, { tty: true })).text, QUESTION, 'who took it out is not asked');
  const wrong = await one.go(['tern', 'fly']);
  assert.equal(wrong.code, 64);
  assert.match(wrong.text, /Usage: litgrok tern on\|off\|status/u);
});

test('what Tern refuses is told and never called done', posix, async (t) => {
  const one = user(t);
  const on = await one.go(['tern', 'on'], { also: { TERN_BROKEN: '1' } });
  assert.equal(on.code, 1);
  assert.match(on.text, /was not added: the disk is full/u);
  assert.deepEqual([one.answer(), existsSync(one.files)], [null, false]);
  await one.go(['tern', 'on']);
  const off = await one.go(['tern', 'off'], { also: { TERN_BROKEN: '1' } });
  assert.equal(off.code, 1);
  assert.match(off.text, /still in Tern: the disk is full/u);
  assert.deepEqual([existsSync(one.plugin), one.answer(), existsSync(one.files)], [true, 'no', false], 'the no holds all the same');
  assert.match((await one.go(['tern', 'status'])).text, /writes nothing for it/u);
  assert.equal((await one.go(['tern', 'off'])).code, 0);
  assert.equal(existsSync(one.plugin), false);
});

test('taking LitGrok out of one project keeps the list while a user install needs it', posix, async (t) => {
  const one = user(t);
  await one.go(['install', '--user', '--yes', '--no-ground']);
  await one.go([...INSTALL, '--yes']);
  await one.go(['tern', 'on']);
  await one.go(['uninstall', '--project', '--yes']);
  assert.equal(existsSync(one.plugin), true);
  await one.go(['uninstall', '--user', '--yes']);
  assert.equal(existsSync(one.plugin), false);
  assert.equal(one.answer(), null);
});

// WSL: the window that shows the chats is Tern for Windows, which reads its own plugins only. The stand-ins for `tern.exe`
// and `wslpath` take and give Windows paths as the real ones do.
function wslUser(t, { own = true } = {}) {
  const one = user(t, { found: own, windows: { wsl: true, users: '/nowhere' } });
  const bin = one.env.PATH;
  writeFileSync(join(bin, 'wslpath'), `#!/bin/sh
case "$1" in
  -w) [ -e "$2" ] || { echo "wslpath: $2" >&2; exit 1; }; printf '%s\\n' "//wsl.localhost/Test$2" | /usr/bin/tr / '\\\\' ;;
  -u) printf '%s\\n' "$2" | /usr/bin/sed 's/^C://' ;;
esac
`, { mode: 0o755 });
  writeFileSync(join(bin, 'tern.exe'), `#!${process.execPath}
const { appendFileSync, cpSync, existsSync, rmSync } = require('node:fs');
const { join } = require('node:path');
const [, verb, target, force] = process.argv.slice(2);
const dir = join(process.env.HOME, 'windows', 'plugins');
if (verb === 'dir') { process.stdout.write(JSON.stringify({ dir: 'C:' + dir })); process.exit(0); }
appendFileSync(join(process.env.HOME, 'windows-calls.log'), [verb, force].filter(Boolean).join(' ') + '\\n');
if (process.env.WINDOWS_BROKEN) { process.stderr.write('access denied\\n'); process.exit(1); }
const at = join(dir, 'litgrok');
if (verb === 'install') {
  if (!target.startsWith('//wsl.localhost/Test/')) { process.stderr.write('no such folder in Windows\\n'); process.exit(1); }
  if (existsSync(at) && force !== '--force') { process.stderr.write('litgrok is already installed\\n'); process.exit(1); }
  rmSync(at, { recursive: true, force: true });
  cpSync(target.slice('//wsl.localhost/Test'.length), at, { recursive: true });
} else if (verb === 'remove') rmSync(at, { recursive: true, force: true });
`, { mode: 0o755 });
  const there = join(one.home, 'windows', 'plugins', 'litgrok');
  return {
    ...one, there,
    windowsCalls: () => (existsSync(join(one.home, 'windows-calls.log')) ? readFileSync(join(one.home, 'windows-calls.log'), 'utf8').trim().split('\n') : []),
    isThere: () => {
      const { 'config.json': config, ...files } = read(there);
      assert.deepEqual(files, read(OWN));
      assert.deepEqual(JSON.parse(config), { folder: `//wsl.localhost/Test${one.files}`, wsl: true });
    },
  };
}

test('in WSL one yes puts the list into Tern for Windows too, and off and uninstall take it out of both', posix, async (t) => {
  const one = wslUser(t);
  const first = await one.go(INSTALL, { tty: true, answer: 'y\n' });
  assert.equal(first.code, 0, first.text);
  assert.match(first.text, /Tern for Windows.*WSL tabs you open from now on/su);
  isOurs(one.plugin);
  one.isThere();
  const again = await one.go(INSTALL, { tty: true });
  assert.doesNotMatch(again.text, /Tern/u);
  assert.match((await one.go(['tern', 'status'])).text, /sidebar of Tern\. .*sidebar of Tern for Windows\./su);
  assert.deepEqual([one.calls(), one.windowsCalls()], [['install'], ['install']]);
  const off = await one.go(['tern', 'off']);
  assert.equal(off.code, 0, off.text);
  assert.deepEqual([one.plugin, one.there, one.files].map(existsSync), [false, false, false]);
  await one.go(['tern', 'on']);
  one.isThere();
  await one.go(['uninstall', '--project', '--yes']);
  assert.deepEqual([one.plugin, one.there, one.files, one.record].map(existsSync), [false, false, false, false]);
});

test('in WSL without a Tern of its own, Tern for Windows alone gets the list', posix, async (t) => {
  const one = wslUser(t, { own: false });
  const { code, text } = await one.go(INSTALL, { tty: true, answer: 'y\n' });
  assert.equal(code, 0, text);
  assert.match(text, QUESTION);
  one.isThere();
  assert.equal(one.answer(), 'yes');
  assert.match((await one.go(['tern', 'status'])).text, /sidebar of Tern for Windows/u);
});

test('an update brings the list to Tern for Windows for who has it, renews it there, and leaves it out once it was taken out', posix, async (t) => {
  const one = wslUser(t);
  await one.go(['tern', 'on']);
  // A yes from a release that knew only the Tern in WSL.
  rmSync(one.there, { recursive: true });
  const { windows, ...older } = JSON.parse(readFileSync(one.record, 'utf8'));
  assert.ok(windows);
  writeFileSync(one.record, JSON.stringify(older));
  const update = () => one.go([...INSTALL, '--yes']);
  assert.match((await update()).text, /Tern for Windows/u);
  one.isThere();
  writeFileSync(join(one.there, 'plugin.toml'), 'id = "litgrok"\nversion = "0"\n');
  writeFileSync(one.record, JSON.stringify({ ...JSON.parse(readFileSync(one.record, 'utf8')), windows: digestOf(one.there) }));
  assert.match((await update()).text, /Tern for Windows was renewed/u);
  one.isThere();
  rmSync(one.there, { recursive: true });
  assert.doesNotMatch((await update()).text, /Tern/u);
  assert.deepEqual([existsSync(one.there), existsSync(one.plugin), one.answer()], [false, true, 'yes']);
});

test('a plugin of someone else in Tern for Windows stays, and what Tern for Windows refuses is told', posix, async (t) => {
  const foreign = wslUser(t);
  mkdirSync(foreign.there, { recursive: true });
  writeFileSync(join(foreign.there, 'plugin.toml'), 'id = "litgrok"\n');
  const kept = await foreign.go(['tern', 'on']);
  assert.match(kept.text, /plugin litgrok in Tern for Windows .*stays as it is/u);
  assert.deepEqual([foreign.windowsCalls(), readdirSync(foreign.there)], [[], ['plugin.toml']]);
  isOurs(foreign.plugin);
  const broken = wslUser(t);
  const on = await broken.go(['tern', 'on'], { also: { WINDOWS_BROKEN: '1' } });
  assert.equal(on.code, 1);
  assert.match(on.text, /was not added to Tern for Windows: access denied/u);
  isOurs(broken.plugin);
  assert.equal(broken.answer(), 'yes');
});

test('the real Tern takes the list and gives it back', async (t) => {
  const app = '/Applications/Tern.app/Contents/MacOS';
  const folder = existsSync(join(app, 'tern')) ? app : (process.env.PATH ?? '').split(delimiter).find((one) => existsSync(join(one, 'tern')));
  if (!folder || process.platform === 'win32') return t.skip('Tern is not installed');
  const one = user(t, { found: false });
  const settings = join(one.home, 'c');
  Object.assign(one.env, { TERN_EXE: join(folder, 'tern'), TERN_CONFIG_DIR: settings, TERN_DAEMON_SOCKET: join(one.home, 'd.sock') });
  const { dir } = JSON.parse(spawnSync(join(folder, 'tern'), ['plugin', 'dir', '--json'], { env: one.env, encoding: 'utf8' }).stdout);
  assert.ok(dir.startsWith(settings), 'never the settings of the user');
  const on = await one.go(['tern', 'on']);
  assert.equal(on.code, 0, on.text);
  isOurs(join(dir, 'litgrok'));
  assert.match((await one.go(['tern', 'status'])).text, /is in the sidebar of Tern/u);
  const off = await one.go(['tern', 'off']);
  assert.equal(off.code, 0, off.text);
  assert.equal(existsSync(join(dir, 'litgrok')), false);
});
