import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, lstatSync, lutimesSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { setTimeout } from 'node:timers/promises';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

import { noteTernPane } from '../.grok/hooks/tern-pane.mjs';
import { openHelpers } from '../.grok/hooks/workflow-stage.mjs';

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const HOOKS_DIRECTORY = join(PRODUCT_ROOT, '.grok', 'hooks');
const BETWEEN = /^(?:TMUX|STY|ZELLIJ|HERDR_)/u;

// One user who took the list (`answer`), one project, one Tern pane.
function desk(t, { answer = 'yes' } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-tern-pane-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const project = join(root, 'my-project');
  const folder = join(home, '.grok', 'litgrok-tern');
  mkdirSync(project, { recursive: true });
  mkdirSync(folder, { recursive: true });
  if (answer) writeFileSync(join(home, '.grok', 'litgrok-tern-list.json'), JSON.stringify({ schema: 'litgrok.tern-list/v1', answer }));
  const file = (pane = '7') => join(folder, `${pane}.json`);
  const run = (script, eventName, fields = {}, { pane = '7', session = 'session-a', more = {} } = {}) => {
    const env = { ...process.env, HOME: home, USERPROFILE: home, GROK_HOOK_EVENT: eventName, GROK_HOOK_NAME: script, GROK_SESSION_ID: session, GROK_WORKSPACE_ROOT: project };
    // The suite itself may run inside one of these.
    for (const name of Object.keys(env)) if (name === 'TERN_PANE' || BETWEEN.test(name)) delete env[name];
    Object.assign(env, more);
    if (pane !== null) env.TERN_PANE = pane;
    const result = spawnSync(process.execPath, [join(HOOKS_DIRECTORY, `${script}.mjs`)], {
      cwd: project, encoding: 'utf8', env,
      input: `${JSON.stringify({ hookEventName: eventName, sessionId: session, cwd: project, workspaceRoot: project, ...fields })}\n`,
    });
    assert.equal(result.status, 0, result.stderr);
    return result;
  };
  return {
    home, project, folder, file, run,
    read: (pane) => JSON.parse(readFileSync(file(pane), 'utf8')),
    start: (options) => run('session-start', 'SessionStart', {}, options),
    prompt: (prompt, options) => run('user-prompt-submit', 'UserPromptSubmit', { prompt }, options),
    before: (toolName, toolInput = {}, options) => run('pre-tool-use', 'PreToolUse', { toolName, toolInput }, options),
    after: (toolName, toolInput = {}, options) => run('post-tool-use', 'PostToolUse', { toolName, toolInput }, options),
    stop: (lastAssistantMessage, options) => run('stop', 'Stop', { reason: 'end_turn', lastAssistantMessage }, options),
    end: (options) => run('session-end', 'SessionEnd', {}, options),
  };
}

// The second window of Tern counts its panes from 2^33 on, and a later one higher still.
test('a pane with a long number has its file too, and a file left there goes like any other', (t) => {
  const chat = desk(t);
  for (const pane of ['8589934745', '115964116994', '999999999999999']) {
    chat.start({ pane });
    assert.equal(chat.read(pane).pane, Number(pane));
    utimesSync(chat.file(pane), 1, 1);
  }
  chat.start();
  chat.start({ pane: '1234567890123456' });
  assert.deepEqual(readdirSync(chat.folder), ['7.json'], 'old files go, and a number that long is no pane');
});

test('a chat in a Tern pane keeps one file from its start to its end', (t) => {
  const chat = desk(t);
  chat.start();
  const first = chat.read();
  assert.equal(first.v, 1);
  assert.equal(first.pane, 7);
  assert.equal(first.session, 'session-a');
  assert.equal(first.name, 'my-project');
  assert.equal(first.state, 'idle');
  chat.prompt('fix the parser');
  assert.equal(chat.read().state, 'working');
  chat.after('Edit');
  assert.equal(chat.read().state, 'working');
  chat.stop('The parser is fixed.');
  assert.equal(chat.read().state, 'done');
  assert.equal(chat.read().question, undefined);
  chat.end();
  assert.equal(existsSync(chat.file()), false);
  assert.deepEqual(readdirSync(chat.folder), [], 'no half-written file stays');
});

test('without a Tern pane, or without the list, nothing is written', (t) => {
  const chat = desk(t);
  for (const pane of [null, '', '../7', '7 8', 'x'.repeat(80)]) {
    chat.start({ pane });
    chat.prompt('hello', { pane });
  }
  assert.deepEqual(readdirSync(chat.folder), []);
  for (const answer of [null, 'no']) {
    const plain = desk(t, { answer });
    plain.start();
    plain.prompt('hello');
    assert.deepEqual(readdirSync(plain.folder), [], `the answer is ${answer}`);
    rmSync(plain.folder, { recursive: true });
    plain.start();
    assert.equal(existsSync(plain.folder), false);
  }
});

test('a chat inside tmux, screen, Zellij or herdr writes nothing: the pane number there is an inherited one', (t) => {
  const chat = desk(t);
  for (const more of [{ TMUX: '/tmp/tmux-501/default,1,0' }, { STY: '1234.tty' }, { ZELLIJ: '0' }, { HERDR_PANE_ID: 'w1:p2' }, { HERDR_ENV: '1' }]) {
    chat.start({ more });
    chat.prompt('hello', { more });
    assert.deepEqual(readdirSync(chat.folder), [], Object.keys(more)[0]);
  }
  chat.start({ more: { TMUX: '' } });
  assert.deepEqual(readdirSync(chat.folder), ['7.json'], 'an empty variable is none');
});

test('a chat that starts takes away what earlier ones left behind, and only that', { skip: process.platform === 'win32' }, (t) => {
  const chat = desk(t);
  const other = join(chat.home, 'other.json');
  writeFileSync(other, 'keep');
  const old = new Date(Date.now() - 25 * 60 * 60 * 1000);
  const leftover = '.12.0f8fad5b-d9cb-469f-a165-70867728950e.tmp';
  for (const name of ['5.json', '6.json', leftover, 'notes.json', '5.json.bak', '.my.tmp']) writeFileSync(join(chat.folder, name), '{ half');
  for (const name of ['5.json', leftover, 'notes.json', '5.json.bak', '.my.tmp']) utimesSync(join(chat.folder, name), old, old);
  symlinkSync(other, chat.file('8'));
  lutimesSync(chat.file('8'), old, old);
  mkdirSync(chat.file('9'));
  utimesSync(chat.file('9'), old, old);
  chat.prompt('hello');
  assert.equal(existsSync(chat.file('5')), true, 'only a start looks for them');
  chat.start();
  assert.deepEqual(readdirSync(chat.folder).sort(), ['.my.tmp', '5.json.bak', '6.json', '7.json', '8.json', '9.json', 'notes.json']);
  assert.equal(readFileSync(other, 'utf8'), 'keep');
  assert.equal(lstatSync(chat.file('8')).isSymbolicLink(), true);
});

test('the list tells what the chat waits for now, and since when, never an older question', (t) => {
  const chat = desk(t);
  const longAgo = () => writeFileSync(chat.file(), JSON.stringify({ ...chat.read(), since: 1000 }));
  chat.start();
  chat.prompt('go');
  chat.before('ask_user_question', { question: 'Which columns?' });
  longAgo();
  chat.run('subagent-stop', 'SubagentStop');
  assert.equal(chat.read().question, 'Which columns?');
  assert.equal(chat.read().since, 1000, 'the same question has waited since then');
  chat.stop('Shall I keep the old file?');
  assert.equal(chat.read().question, 'Shall I keep the old file?');
  assert.ok(chat.read().since > 1000, 'the new question has a time of its own');

  // Answers that a hook gives itself, such as `lit deny`, start no turn.
  const env = { HOME: chat.home, TERN_PANE: '7' };
  const note = (event, fields) => noteTernPane({ event, sessionId: 'session-a', cwd: chat.project, env, ...fields });
  note('Stop', { parked: () => 2 });
  assert.match(chat.read().question, /^2 steps wait for you/u);
  note('Answered', { parked: () => 1 });
  assert.match(chat.read().question, /^1 step waits for you/u);
  note('Answered', { parked: () => 0 });
  assert.equal(chat.read().question, undefined);
  assert.equal(chat.read().state, 'idle');
  note('Stop', { payload: { lastAssistantMessage: 'Shall I go on?' }, parked: () => 1 });
  note('Answered', { parked: () => 0 });
  assert.equal(chat.read().question, 'Shall I go on?', 'the question of the reply still waits');
});

test('a chat that asks shows its question on one line, without secrets', (t) => {
  const chat = desk(t);
  chat.start();
  chat.prompt('plan it');
  chat.before('ask_user_question', { question: 'Which\ncolumns?' });
  assert.equal(chat.read().state, 'waiting');
  assert.equal(chat.read().question, 'Which columns?');
  chat.after('ask_user_question', { question: 'Which\ncolumns?' });
  assert.equal(chat.read().state, 'working');
  assert.equal(chat.read().question, undefined);
  chat.before('ask_user_question', { questions: [{ question: 'Keep the old file?' }] });
  assert.equal(chat.read().question, 'Keep the old file?');
  chat.stop('Two ways are open.\n\n**Shall I use token=abcdef123456789 for it?**');
  assert.equal(chat.read().state, 'waiting');
  assert.match(chat.read().question, /^Shall I use .*for it\?$/u);
  assert.doesNotMatch(chat.read().question, /abcdef123456789/u);
  chat.prompt('yes');
  chat.stop(`Is ${'very '.repeat(40)}long?`);
  assert.ok([...chat.read().question].length <= 80);
});

test('a prompt that LitGrok answers itself starts no work', (t) => {
  const chat = desk(t);
  chat.start();
  const answered = chat.prompt('lit check-back');
  assert.match(answered.stdout, /"decision":"block"/u);
  assert.equal(chat.read().state, 'idle');
});

test('the newer of two chats in one pane keeps the file', (t) => {
  const chat = desk(t);
  chat.start();
  chat.prompt('one');
  chat.start({ session: 'session-b' });
  assert.equal(chat.read().session, 'session-b');
  chat.after('Edit', {}, { session: 'session-a' });
  assert.equal(chat.read().session, 'session-b', 'a late call of the older chat changes nothing');
  chat.end({ session: 'session-a' });
  assert.equal(chat.read().session, 'session-b', 'the end of the older chat takes nothing away');
});

test('the start of a chat that goes on keeps what is known', (t) => {
  const chat = desk(t);
  chat.start();
  chat.prompt('one');
  chat.start();
  assert.equal(chat.read().state, 'working');
});

test('the file names the discipline, the stage and the plan count', (t) => {
  const chat = desk(t);
  mkdirSync(join(chat.project, 'plans'));
  writeFileSync(join(chat.project, 'plans', 'a.md'), '# Plan\n\n## Todos\n\n- [x] 1. One\n- [ ] 2. Two\n');
  chat.start();
  chat.prompt('lit plan the export');
  assert.equal(chat.read().discipline, 'lit-plan');
  assert.equal(chat.read().stage, 'plan');
  chat.after('Edit');
  assert.equal(chat.read().done, 1);
  assert.equal(chat.read().total, 2);
  assert.equal('blocked' in chat.read(), false);
});

test('the file says how many open rows of the plan are blocked, never why, and forgets it with the mark', (t) => {
  const chat = desk(t);
  const plan = join(chat.project, 'plans', 'a.md');
  mkdirSync(dirname(plan));
  writeFileSync(plan, '# Plan\n\n## Todos\n\n- [x] 1. One\n- [ ] 2. Two\n  BLOCKED: needs hunter2\n- [ ] 3. Three\n');
  chat.start();
  chat.prompt('lit plan the export');
  chat.after('Edit');
  assert.equal(chat.read().blocked, 1);
  assert.doesNotMatch(readFileSync(chat.file(), 'utf8'), /hunter2/u);
  writeFileSync(plan, '# Plan\n\n## Todos\n\n- [x] 1. One\n- [x] 2. Two\n  BLOCKED: needs hunter2\n- [ ] 3. Three\n');
  chat.after('Edit');
  assert.equal(chat.read().done, 2);
  assert.equal('blocked' in chat.read(), false);
});

test('helpers at work are counted, and a helper that ends does not end the turn', (t) => {
  const chat = desk(t);
  chat.start();
  chat.prompt('go');
  // Grok names the helper's type in these two events, as in every event that happens inside a helper.
  chat.run('subagent-start', 'SubagentStart', { subagentType: 'explore' });
  chat.run('subagent-start', 'SubagentStart', { subagentType: 'explore' });
  assert.equal(chat.read().helpers.length, 2);
  chat.run('post-tool-use', 'PostToolUse', { subagentType: 'explore', toolName: 'Read', toolInput: {} }, { session: 'the-helper' });
  assert.equal(chat.read().session, 'session-a', 'the pane stays with the chat');
  chat.run('stop', 'Stop', { reason: 'end_turn', subagentType: 'explore', lastAssistantMessage: 'Done.' });
  assert.equal(chat.read().state, 'working');
  chat.run('subagent-stop', 'SubagentStop', { subagentType: 'explore' });
  assert.equal(chat.read().helpers.length, 1);
  const end = (backgroundTasks) => chat.run('stop', 'Stop', { reason: 'end_turn', lastAssistantMessage: 'Done.', backgroundTasks });
  end([{ id: 'a', type: 'subagent' }, { id: 'b', type: 'shell' }]);
  assert.equal(chat.read().helpers.length, 1, 'one goes on behind the turn');
  end([]);
  assert.equal(chat.read().helpers.length, 0, 'none does, although no end of it was heard');
});

// What Grok 2.0.9 sends: the start of a helper comes from the chat, its end from the helper's own session.
const CHAT = '8f1b65a4-6f11-44da-ae70-a8ecf5a43c1c';
const [ONE, TWO] = ['e4ec5714-f6c0-486d-b471-458cd9c3288c', '6a31809f-5682-4043-998c-9e7382a6b577'];
const transcript = (chat, helper) => `/home/u/.grok/agent-host/projects/p/agent-transcripts/${chat}/subagents/${helper}/${helper}.jsonl`;

test('a helper is counted from its start to its own end, in the chat it belongs to', (t) => {
  const chat = desk(t);
  const session = { session: CHAT };
  const ledgers = () => readdirSync(join(chat.project, '.grok', 'litgrok', 'session-ledger')).filter((name) => name.endsWith('.jsonl'));
  const begin = (subagentId) => chat.run('subagent-start', 'SubagentStart', { subagentId, subagentType: 'general-purpose' }, session);
  const finish = (subagentId, transcriptPath = transcript(CHAT, subagentId), as = subagentId) => chat.run('subagent-stop', 'SubagentStop', { subagentId, subagentType: 'general-purpose', transcriptPath }, { session: as });
  const end = (...ids) => chat.run('stop', 'Stop', { reason: 'end_turn', lastAssistantMessage: 'Done.', backgroundTasks: ids.map((id) => ({ id, type: 'subagent', status: 'running' })) }, session);
  const count = () => chat.read().helpers.length;
  chat.start(session);
  chat.prompt('go', session);
  begin(ONE);
  begin(TWO);
  assert.equal(count(), 2);
  assert.equal(ledgers().length, 1);
  // The later one ends first: the one that goes on keeps its own time.
  const [first] = chat.read().helpers;
  finish(TWO);
  assert.deepEqual(chat.read().helpers, [first]);
  assert.equal(ledgers().length, 1, 'its end stands in the ledger of the chat');
  finish(TWO);
  assert.equal(count(), 1, 'an end that is told twice counts once');
  // What does not name a helper of this chat in the form Grok uses takes nothing away.
  const other = '00000000-0000-4000-8000-000000000000';
  finish(ONE, transcript(CHAT, TWO));
  finish(ONE, transcript(other, ONE));
  finish(ONE, transcript('../../../x', ONE));
  finish('../../../x', transcript(CHAT, '../../../x'), 'somebody');
  finish(ONE, transcript(CHAT, ONE), 'somebody');
  finish(ONE, 7);
  assert.equal(count(), 1);
  // One goes on behind the turn, and ends before the next prompt.
  end(ONE);
  assert.equal(count(), 1);
  finish(ONE);
  assert.equal(count(), 0);
  // The end of one was never heard: the next end of a turn does not name it.
  chat.prompt('again', session);
  begin(ONE);
  begin(TWO);
  end(TWO);
  assert.equal(count(), 1);
  end();
  assert.equal(count(), 0);
});

// Seen in Grok 2.0.9: after Ctrl+C and "Stop running" a helper sends no SubagentStop. Only its own session ends, in the
// same few milliseconds as the turn of the chat. With "Continue to run" nothing of the helper ends.
test('a helper that the user stops with the turn is no longer counted, and one that goes on is', (t) => {
  const chat = desk(t);
  const session = { session: CHAT };
  const over = (helper, transcriptPath = transcript(CHAT, helper)) => chat.run('session-end', 'SessionEnd', { reason: 'shutdown', subagentType: 'general-purpose', transcriptPath }, { session: helper });
  const ledgers = join(chat.project, '.grok', 'litgrok', 'session-ledger');
  const records = () => readdirSync(ledgers).filter((name) => name.endsWith('.jsonl')).flatMap((name) => readFileSync(join(ledgers, name), 'utf8').trim().split('\n').map((line) => JSON.parse(line)));
  const open = () => openHelpers(records().filter(({ sessionId }) => sessionId === CHAT)).map(({ id }) => id);
  chat.start(session);
  chat.prompt('go', session);
  for (const subagentId of [ONE, TWO]) chat.run('subagent-start', 'SubagentStart', { subagentId, subagentType: 'general-purpose' }, session);
  chat.run('stop-cancelled', 'StopCancelled', { reason: 'user_interrupt', cancelledBy: 'user' }, session);
  assert.equal(chat.read().helpers.length, 2, 'both go on behind the stopped turn');
  over(ONE);
  assert.deepEqual(open(), [TWO]);
  assert.equal(chat.read().helpers.length, 1);
  assert.equal(chat.read().state, 'idle', 'the chat stays at rest');
  assert.equal(chat.read().session, CHAT, 'the end of a helper is not the end of the chat');
  over(ONE);
  over(TWO, transcript('00000000-0000-4000-8000-000000000000', TWO));
  over(TWO, null);
  assert.deepEqual(open(), [TWO], 'told twice, or for another chat, it takes nothing away');
  chat.run('subagent-stop', 'SubagentStop', { subagentId: TWO, subagentType: 'general-purpose', transcriptPath: transcript(CHAT, TWO) }, { session: TWO });
  over(TWO);
  assert.equal(chat.read().helpers.length, 0);
});

test('a turn that broke off is marked as failed', (t) => {
  const chat = desk(t);
  chat.start();
  chat.prompt('go');
  chat.run('stop-failure', 'StopFailure');
  assert.equal(chat.read().state, 'failed');
});

// What Grok 2.0.9 sends after Ctrl+C and after a declined permission; the normal Stop does not come then.
test('a turn the user stopped leaves the chat at rest', (t) => {
  const chat = desk(t);
  const cancelled = (fields) => chat.run('stop-cancelled', 'StopCancelled', fields);
  chat.start();
  chat.prompt('go');
  cancelled({ reason: 'user_interrupt', cancelledBy: 'user', lastAssistantMessage: 'Shall I go' });
  assert.equal(chat.read().state, 'idle');
  chat.prompt('go');
  chat.before('run_terminal_command', { command: 'make' });
  const result = cancelled({ reason: 'permission_rejected', cancelledBy: 'user', lastAssistantMessage: 'Shall I run it?' });
  assert.equal(chat.read().state, 'idle');
  assert.equal(chat.read().question, undefined, 'the user has just answered it');
  assert.equal(result.stdout, '', 'nothing holds the turn or sends it on');
  chat.prompt('go');
  chat.before('ask_user_question', { question: 'Which columns?' });
  cancelled({ reason: 'user_interrupt' });
  assert.equal(chat.read().state, 'idle');
  assert.equal(chat.read().question, undefined);
  chat.prompt('go');
  cancelled({ reason: 'max_turns', subagentType: 'explore' });
  assert.equal(chat.read().state, 'working', 'a helper that was stopped is not the chat');

  const env = { HOME: chat.home, TERN_PANE: '7' };
  noteTernPane({ event: 'StopCancelled', sessionId: 'session-a', cwd: chat.project, env, parked: () => 1 });
  assert.match(chat.read().question, /^1 step waits for you/u);
});

test('a hook waits for the one that writes the file, and a lock left by a killed hook stops nobody', async (t) => {
  const chat = desk(t);
  const lock = join(chat.folder, '.7.lock');
  const note = { event: 'StopCancelled', sessionId: 'session-a', cwd: chat.project };
  chat.start();
  chat.prompt('go');
  writeFileSync(lock, '');
  const script = `import { noteTernPane } from ${JSON.stringify(pathToFileURL(join(HOOKS_DIRECTORY, 'tern-pane.mjs')).href)}; console.log('ready'); noteTernPane(${JSON.stringify(note)});`;
  const hook = spawn(process.execPath, ['--input-type=module', '-e', script], { env: { HOME: chat.home, USERPROFILE: chat.home, TERN_PANE: '7' } });
  const ended = once(hook, 'exit');
  await once(hook.stdout, 'data');
  await setTimeout(100);
  assert.equal(chat.read().state, 'working', 'it waits');
  rmSync(lock);
  assert.deepEqual(await ended, [0, null]);
  assert.equal(chat.read().state, 'idle');
  chat.prompt('go');
  writeFileSync(lock, '');
  utimesSync(lock, 1, 1);
  noteTernPane({ ...note, env: { HOME: chat.home, TERN_PANE: '7' } });
  assert.equal(chat.read().state, 'idle');
  assert.deepEqual(readdirSync(chat.folder), ['7.json']);
});

test('a prompt that a hook blocked takes no waiting question away', (t) => {
  const chat = desk(t);
  const blocked = () => chat.run('stop-cancelled', 'StopCancelled', { reason: 'hook_blocked', cancelledBy: 'runtime' });
  chat.start();
  chat.prompt('look at the parser');
  chat.stop('Shall I go on?');
  chat.prompt('lit check-back');
  blocked();
  assert.equal(chat.read().state, 'waiting');
  assert.equal(chat.read().question, 'Shall I go on?');
  chat.prompt('blocked by a hook of the user');
  blocked();
  assert.equal(chat.read().state, 'idle');
});

// With a message in the queue, Grok 2.0.9 sends the next prompt 11 ms after the stop, so the two hooks run side by side.
test('a stop that is told after the next prompt does not end the new turn', (t) => {
  const chat = desk(t);
  const prompt = (promptId) => chat.run('user-prompt-submit', 'UserPromptSubmit', { prompt: 'go', promptId });
  const cancelled = (promptId) => chat.run('stop-cancelled', 'StopCancelled', { reason: 'user_interrupt', promptId });
  chat.start();
  prompt('one');
  prompt('two');
  cancelled('one');
  assert.equal(chat.read().state, 'working');
  cancelled('two');
  assert.equal(chat.read().state, 'idle');
  prompt('three');
  cancelled('never-seen');
  assert.equal(chat.read().state, 'idle', 'an end whose start was not heard still ends the turn');
});

test('the file is small and for the user only, and a link in its place is left alone', { skip: process.platform === 'win32' }, (t) => {
  const chat = desk(t);
  chat.start();
  assert.equal(statSync(chat.file()).mode & 0o077, 0);
  assert.ok(statSync(chat.file()).size < 4096);
  const other = join(chat.home, 'other.txt');
  writeFileSync(other, 'keep');
  symlinkSync(other, chat.file('8'));
  const result = chat.start({ pane: '8' });
  assert.equal(readFileSync(other, 'utf8'), 'keep');
  assert.doesNotMatch(result.stderr, /tern/iu, 'a refused write stays silent');
});
