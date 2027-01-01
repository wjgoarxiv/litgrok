// Runs the sidebar list in a Tern without a window (`tern plugin test`), with a home and settings of its own, so the
// user's Tern is not touched; skipped where Tern is not installed. LITGROK_TERN_SHOTS keeps the pictures in a folder.
// Tern numbers the panes 2, 4, 6 and so on.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const APP = '/Applications/Tern.app/Contents/MacOS/tern';
const tern = existsSync(APP) ? APP : 'tern';
const missing = process.platform === 'win32' || spawnSync(tern, ['--version']).status !== 0;
const real = { skip: missing ? 'Tern is not installed' : false, timeout: 120_000 };
const NOT_OURS = /^(?:TERN_|GROK_|TMUX|STY$|ZELLIJ|HERDR_)/u;

/** Plays a scene. CHAT(mood, pane) or CHAT(mood, pane, name) in it starts a stand-in chat. */
function play(t, name, scene, { before, edit, homes, plan = '# Plan\n\n## Todos\n\n- [x] 1. One\n- [ ] 2. Two\n' } = {}) {
  const dir = mkdtempSync('/tmp/lg-tern-');
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const home = join(dir, 'home');
  const project = join(dir, 'parser');
  const files = join(home, '.grok', 'litgrok-tern');
  for (const path of [files, join(project, 'plans'), join(dir, 'config'), join(dir, 'scenes')]) mkdirSync(path, { recursive: true });
  writeFileSync(join(home, '.grok', 'litgrok-tern-list.json'), JSON.stringify({ schema: 'litgrok.tern-list/v1', answer: 'yes' }));
  writeFileSync(join(project, 'plans', 'a.md'), plan);
  before?.(files);
  const plugin = join(dir, 'plugin');
  cpSync(join(ROOT, 'tern'), plugin, { recursive: true });
  edit?.(plugin);
  const start = (_, mood, pane, name) => {
    const words = [process.execPath, join(ROOT, 'test', 'fixtures', 'tern-chat.mjs'), home, project, mood, pane, ...(name ? [name] : [])];
    return `run "${words.map((word) => `'${word}'`).join(' ')}"\nexpect "chat ${pane} is up, file true"`;
  };
  writeFileSync(join(dir, 'scenes', `${name}.txt`), `size 1200 780\nready\ntabs vertical\n${scene.replace(/CHAT\((\w+), (\d+)(?:, ([^)]+))?\)/gu, start)}`);
  const out = process.env.LITGROK_TERN_SHOTS || join(dir, 'shots');
  const env = { ...process.env, HOME: home, USERPROFILE: home };
  for (const key of Object.keys(env)) if (NOT_OURS.test(key)) delete env[key];
  Object.assign(env, { TERN_CONFIG_DIR: join(dir, 'config'), TERN_DAEMON_SOCKET: join(dir, 'd.sock') }, homes?.(home));
  const run = spawnSync(tern, ['plugin', 'test', plugin, join(dir, 'scenes'), '--out', out], { encoding: 'utf8', env, cwd: dir });
  assert.equal(run.status, 0, `${run.stdout}\n${run.stderr}\nfiles: ${readdirSync(files).join(' ')}`);
  assert.doesNotMatch(run.stdout + run.stderr, /style sheet has errors|plugin handler failed/u);
  return {
    files: readdirSync(files).sort(),
    rows: (shot) => JSON.parse(readFileSync(join(out, name, `${shot}.layout.json`), 'utf8')).elements
      .filter(({ path, visible }) => visible && path.startsWith('aside#sidebar'))
      .map(({ path }) => path.split('>').at(-1))
      .filter((node) => /^button.*\.chat\b/u.test(node)),
    boxes: (shot, part) => JSON.parse(readFileSync(join(out, name, `${shot}.layout.json`), 'utf8')).elements
      .filter(({ path }) => path.startsWith('aside#sidebar') && new RegExp(`^span\\.${part}\\b`, 'u').test(path.split('>').at(-1)))
      .map(({ rect: [left, top, width] }) => ({ left, top, width, right: left + width })),
  };
}
test('in Tern for Windows the list reads the files in WSL, and a WSL shell learns the number of its pane', real, (t) => {
  const inWindows = (plugin) => writeFileSync(join(plugin, 'config.json'), JSON.stringify({ folder: join(plugin, '..', 'home', '.grok', 'litgrok-tern'), wsl: true }));
  play(t, 'wsl', `CHAT(ask, 2)
wait 2500
expect-node ".chat.ask[title='parser waits for you: Shall I remove the old parser as well?']"
`, { edit: inWindows, homes: (home) => ({ HOME: join(home, 'windows'), USERPROFILE: join(home, 'windows') }) });
  // Without a window Tern takes the shell of SHELL; this one notes what it was given.
  // One shell stands ready before Tern has read the plugin, so only some of them can know.
  const given = (shell, edit) => {
    let note;
    play(t, `given-${shell}`, 'tab new\nready\n', { edit, homes: (home) => {
      note = join(home, 'given');
      writeFileSync(join(home, shell), `#!/bin/sh\necho "$WSLENV" >> '${note}'\nexec /bin/sh "$@"\n`, { mode: 0o755 });
      return { SHELL: join(home, shell), WSLENV: 'COLORTERM/u' };
    } });
    return readFileSync(note, 'utf8');
  };
  assert.match(given('wsl.exe', inWindows), /^TERN_PANE\/u:COLORTERM\/u\b/mu);
  for (const plain of [given('other.exe', inWindows), given('wsl.exe')]) assert.doesNotMatch(plain, /TERN_PANE/u);
});

const moods = (rows) => rows.map((node) => /\.(ask|failed|done|work|rest)\b/u.exec(node)?.[1]);
const TAB = 'tab new\nready\n';
const REAL_PAUSE = 'run "sleep 3; echo $((40 + 2))x"\nexpect "42x"\n'; // a scene's own wait takes no real time

function change(plugin, name, from, to) {
  const text = readFileSync(join(plugin, name), 'utf8');
  assert.ok(text.includes(from), from);
  writeFileSync(join(plugin, name), text.replaceAll(from, to));
}

test('the sidebar lists the Grok chats of every tab, who asks first, and names, folds and leads to them', real, (t) => {
  const { rows } = play(t, 'chats', `CHAT(rest, 2, Login - part two)
${TAB}CHAT(done, 4)
${TAB}CHAT(failed, 6)
${TAB}CHAT(work, 8, Export of the invoices)
${TAB}CHAT(ask, 10)
${TAB}${REAL_PAUSE}wait 2500
shot list
expect-node ".chat.ask[title='parser waits for you: Shall I remove the old parser as well?'] .full"
expect-node ".chat.failed[title^='parser broke off']"
expect-node ".chat.done[title^='parser has finished']"
expect-node ".chat.work[title='Export of the invoices works: lit-plan · plan · 1 helper']"
expect-node ".chat.rest[title^='Login - part two rests']"
plugins run plugin.litgrok.next
wait 1500
shot next
expect "chat 10 is up"
click ".head"
wait 1500
shot folded
click ".head"
appearance light
wait 1500
shot light
key Control+c
${REAL_PAUSE}wait 2500
shot left
`);
  assert.deepEqual(moods(rows('list')), ['ask', 'failed', 'done', 'work', 'rest']);
  assert.match(rows('next')[0], /\.here\b/u, 'the command leads to the chat that asks');
  assert.deepEqual(rows('folded'), []);
  assert.deepEqual(moods(rows('light')), ['ask', 'failed', 'done', 'work', 'rest']);
  assert.deepEqual(moods(rows('left')), ['failed', 'done', 'work', 'rest'], 'a chat that is gone leaves the list, though no hook told of its end');
});

test('the command goes round every chat that waits, a click leads to a chat, and what was seen or folded lives over a reload', real, (t) => {
  play(t, 'visit', `CHAT(ask, 2)
${TAB}CHAT(ask, 4)
${TAB}CHAT(ask, 6)
${TAB}CHAT(done, 8)
${TAB}${REAL_PAUSE}wait 2500
plugins run plugin.litgrok.next
wait 1500
expect "chat 2 is up"
plugins run plugin.litgrok.next
wait 1500
expect "chat 4 is up"
plugins run plugin.litgrok.next
wait 1500
expect "chat 6 is up"
click ".chat.done"
wait 2500
expect "chat 8 is up"
expect-node ".chat.rest.here"
click ".head"
wait 1500
palette "Reload plugins"
key Enter
wait 4000
expect-node ".head[aria-expanded=false]:last-child"
click ".head"
wait 1500
expect-node ".chat.ask + .chat.ask + .chat.ask + .chat.rest"
`);
});

test('a row says under its count how many open rows of the plan are blocked, however long its name is', real, (t) => {
  const { boxes } = play(t, 'blocked', `CHAT(work, 2, That is all for now.)
${TAB}CHAT(work, 4, Export of the invoices and all of the letters)
${TAB}${REAL_PAUSE}wait 2500
shot list
expect-node ".chat .blocked"
run "cp home/.grok/litgrok-tern/2.json with.json"
run "sed 's/,.blocked.:1//' with.json > home/.grok/litgrok-tern/2.json"
wait 2500
shot gone
run "cp with.json home/.grok/litgrok-tern/2.json"
wait 2500
shot back
`, { plan: '# Plan\n\n## Todos\n\n- [x] 1. One\n- [ ] 2. Two\n  BLOCKED: a key is missing\n- [ ] 3. Three\n' });
  for (const at of [0, 1]) {
    const [name, facts, line, blocked] = ['name', 'facts', 'line', 'blocked'].map((part) => boxes('list', part)[at]);
    const seen = JSON.stringify({ name, facts, line, blocked });
    assert.ok(blocked.width > 40 && Math.abs(blocked.right - facts.right) < 1, `at the right edge: ${seen}`);
    assert.ok(blocked.top > name.top + 10 && blocked.left >= line.right && line.width > 60, `beside the line under the name: ${seen}`);
  }
  assert.deepEqual([boxes('gone', 'blocked').length, boxes('gone', 'name').length], [1, 2], 'the mark went from one row');
  assert.deepEqual(boxes('gone', 'name'), boxes('list', 'name'), 'the mark takes no room from the name');
  for (const part of ['name', 'count', 'blocked', 'line']) assert.deepEqual(boxes('back', part), boxes('list', part), `${part}: back in its place`);
  for (const [at, { top }] of boxes('gone', 'line').entries()) assert.ok(boxes('gone', 'name')[at].top < top);
});

test('a chat that was killed does not come back with the next program of its pane, and files left behind go', real, (t) => {
  const now = Math.floor(Date.now() / 1000);
  const left = (pane, at) => JSON.stringify({ v: 1, pane, session: 'old', name: 'old', state: 'working', since: at, at });
  const { files } = play(t, 'left', `CHAT(work, 2)
${TAB}CHAT(rest, 4)
wait 2500
expect-node ".chat.work + .chat.rest"
key Control+c
${REAL_PAUSE}wait 2500
run "sleep 60"
wait 2500
expect-node ".list > .chat.work:only-child"
wait 70000
`, { before(folder) {
    writeFileSync(join(folder, '900.json'), left(900, now - 25 * 60 * 60));
    writeFileSync(join(folder, '901.json'), left(901, now));
    writeFileSync(join(folder, 'notes.json'), left(1, 0));
  } });
  assert.deepEqual(files, ['2.json', '901.json', 'notes.json'], 'a fresh file may belong to another window, and another name to someone else');
});

test('a chat that was killed while it drew on the other screen leaves the list before another command runs', real, (t) => {
  const { files } = play(t, 'killed', `CHAT(killed, 2, Login)
${TAB}CHAT(rest, 4)
${TAB}${REAL_PAUSE}wait 2500
expect-node ".list > .chat.rest:only-child"
`);
  assert.deepEqual(files, ['4.json']);
});

test('where Tern cannot read what it kept, the list stands all the same, and folding and marks work until a reload', real, (t) => {
  play(t, 'store', `CHAT(done, 2)
${TAB}CHAT(ask, 4)
${REAL_PAUSE.replace('run', `${TAB}run`)}wait 2500
expect-node ".chat.ask + .chat.done"
click ".chat.done"
wait 2500
expect-node ".chat.ask + .chat.rest"
click ".head"
wait 1500
expect-node ".head[aria-expanded=false]:last-child"
`, { edit: (plugin) => change(plugin, 'window.luau', 'local chats = require("./chats")\n', 'local chats = require("./chats")\ntern.fs.write(tern.plugin.data .. "/kv.json", "{ half")\n') });
});

/** A list that cannot draw a single chat, tried again after 15 seconds. */
function failing(plugin) {
  change(plugin, 'list.luau', 'AGAIN_MS = 60 * 1000', 'AGAIN_MS = 15000');
  change(plugin, 'list.luau', 'row(list, chat)\n', 'row(list, chat)\n\t\t\t\tif #model.rows == 1 then error("no drawing") end\n');
}

test('a drawing that failed is tried once more after a while', real, (t) => {
  play(t, 'again', `CHAT(work, 2)
wait 2500
${TAB}CHAT(ask, 4)
wait 18000
expect-node ".chat.ask + .chat.work"
`, { edit: failing });
});

test('a drawing that failed is forgotten after a quiet time, so the next one is tried again too', real, (t) => {
  play(t, 'forgotten', `CHAT(work, 2)
wait 2500
${TAB}CHAT(ask, 4)
wait 18000
expect-node ".chat.ask + .chat.work"
wait 60000
key Control+c
${REAL_PAUSE}wait 2500
${TAB}CHAT(rest, 6)
wait 18000
expect-node ".chat.work + .chat.rest"
`, { edit(plugin) {
    failing(plugin);
    change(plugin, 'list.luau', 'FORGET_MS = 10 * 60 * 1000', 'FORGET_MS = 40000');
  } });
});

test('the list reads the folder the hooks write to: an empty HOME counts as none', real, (t) => {
  play(t, 'home', `CHAT(ask, 2)
wait 2500
expect-node ".chat.ask"
`, { homes: (home) => ({ HOME: '', USERPROFILE: home }) });
});
