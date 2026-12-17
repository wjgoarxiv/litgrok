import assert from 'node:assert/strict';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';

import { run as litgrok } from '../bin/litgrok.mjs';
import { addedCommentLines } from '../.grok/hooks/skill-plan.mjs';
import { hook, project } from './support/run-fixture.mjs';

// Parity row 13, quality cells: the receipt gate and verify reminder (Q01, Q02), the interface-probe gate (Q03), the
// added-comment hand-off (Q05) and the post-edit note that names only the checks an edit earned (X22).

let count = 0;
const prompt = (fx, text) => {
  const result = hook(fx, 'user-prompt-submit', { hookEventName: 'UserPromptSubmit', prompt: text, promptId: `q-${(count += 1)}` });
  // A lit prompt in a project with a test command gets the goal question at its first stop; that is shown and passed
  // here, so the gates are what the next stops meet.
  if (/^lit /u.test(text)) {
    hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } });
    hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false });
  }
  return result;
};
const stop = (fx, extra = {}) => hook(fx, 'stop', { hookEventName: 'Stop', reason: 'end_turn', stopHookActive: false, ...extra });
const edit = (fx, path, oldText = 'a', newText = 'b') => hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'search_replace', toolInput: { file_path: path, old_string: oldText, new_string: newText }, toolResult: 'ok' });
const check = (fx, pass = true) => hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'run_terminal_command', toolInput: { command: 'npm test' }, toolResult: { stdout: pass ? '# pass 3\n# fail 0\n' : '# pass 2\n# fail 1\n', exit_code: pass ? 0 : 1 } });
const probe = (fx, pass = true) => hook(fx, 'post-tool-use', { hookEventName: 'PostToolUse', toolName: 'run_terminal_command', toolInput: { command: 'npx playwright test' }, toolResult: { stdout: pass ? 'Approve' : 'BLOCKED', exit_code: pass ? 0 : 1 } });
const nextCall = (fx) => hook(fx, 'pre-tool-use', { hookEventName: 'PreToolUse', toolName: 'read_file', toolInput: { target_file: 'f.txt' } }).json?.hookSpecificOutput?.additionalContext ?? '';

async function config(fx, args) {
  const out = [];
  const err = [];
  const status = await litgrok(['config', ...args], { cwd: fx.root, env: { HOME: fx.home }, stdout: { write: (text) => out.push(text) }, stderr: { write: (text) => err.push(text) } });
  return { status, stdout: out.join(''), stderr: err.join('') };
}

// ---- Q01 receipt gate ----------------------------------------------------------------------------------------------

test('Q01 config: receiptGate defaults to shadow and verifyNudge to off; bad values are refused', async (t) => {
  const fx = project(t);
  const listed = (await config(fx, [])).stdout;
  assert.match(listed, /^receiptGate\s+shadow\s+\(off, shadow, enforce\)/mu);
  assert.match(listed, /^verifyNudge\s+off\s+\(on, off\)/mu);
  assert.equal((await config(fx, ['receiptGate', 'enforce'])).status, 0);
  assert.match((await config(fx, ['receiptGate'])).stdout, /receiptGate: enforce/u);
  const bad = await config(fx, ['receiptGate', 'loud']);
  assert.equal(bad.status, 64);
  assert.match(bad.stderr, /off, shadow, enforce/u);
});

test('Q01 case 1: shadow warns once that code changed after the last passing check; the turn ends', (t) => {
  const fx = project(t);
  prompt(fx, 'lit fix the parser');
  edit(fx, 'src/a.mjs');
  const first = stop(fx);
  assert.equal(first.json, null, 'shadow never holds');
  assert.match(first.stderr, /code changed after the last passing check; run `npm test`/u);
});

test('Q01 case 2: enforce holds the turn until the named check passes', async (t) => {
  const fx = project(t);
  await config(fx, ['receiptGate', 'enforce']);
  prompt(fx, 'lit fix the parser');
  edit(fx, 'src/a.mjs');
  assert.match(stop(fx).json.reason, /Run `npm test`/u);
  check(fx);
  assert.equal(stop(fx).json, null);
});

test('Q01 case 3: enforce holds at most twice per prompt and never a re-entered stop', async (t) => {
  const fx = project(t);
  await config(fx, ['receiptGate', 'enforce']);
  prompt(fx, 'lit fix the parser');
  edit(fx, 'src/a.mjs');
  assert.equal(stop(fx, { stopHookActive: true }).json, null, 'a re-entered stop passes');
  assert.equal(stop(fx).json.decision, 'block');
  check(fx, false);
  assert.equal(stop(fx).json.decision, 'block');
  check(fx, false);
  const third = stop(fx);
  assert.equal(third.json, null, 'never a third hold');
  assert.match(third.stderr, /held twice/u);
});

test('Q01 case 4: a README-only edit, an ordinary session or a project with no check stays silent', async (t) => {
  const fx = project(t);
  await config(fx, ['receiptGate', 'enforce']);
  prompt(fx, 'lit fix the readme');
  edit(fx, 'README.md');
  assert.equal(stop(fx).json, null);
  const plain = project(t);
  await config(plain, ['receiptGate', 'enforce']);
  prompt(plain, 'fix the parser');
  edit(plain, 'src/a.mjs');
  assert.equal(stop(plain).json, null, 'not a lit work session');
  const bare = project(t);
  writeFileSync(join(bare.root, 'package.json'), '{"name":"x"}\n');
  await config(bare, ['receiptGate', 'enforce']);
  prompt(bare, 'lit fix the parser');
  edit(bare, 'src/a.mjs');
  assert.equal(stop(bare).json, null, 'no check to name');
});

test('Q01: an unreadable config lets the stop through', (t) => {
  const fx = project(t);
  mkdirSync(join(fx.home, '.grok'), { recursive: true });
  writeFileSync(join(fx.home, '.grok', 'litgrok-config.json'), '{not json');
  prompt(fx, 'lit fix the parser');
  edit(fx, 'src/a.mjs');
  assert.equal(stop(fx).json, null);
});

// ---- Q02 verify reminder -------------------------------------------------------------------------------------------

test('Q02 case 5: verifyNudge on holds once per code edit in any session; a failing check counts as a check', async (t) => {
  const fx = project(t);
  await config(fx, ['receiptGate', 'off']);
  await config(fx, ['verifyNudge', 'on']);
  prompt(fx, 'fix the parser');
  edit(fx, 'src/a.mjs');
  assert.match(stop(fx).json.reason, /no check ran since the last code edit/u);
  assert.equal(stop(fx).json, null, 'the same edit is not nudged twice');
  edit(fx, 'src/a.mjs', 'b', 'c');
  check(fx, false);
  assert.equal(stop(fx).json, null, 'a failing check is a check');
  edit(fx, 'src/a.mjs', 'c', 'd');
  assert.equal(stop(fx).json.decision, 'block', 'a later edit earns one more');
});

// ---- Q03 interface-probe gate --------------------------------------------------------------------------------------

test('Q03 cases 1 and 2: a lit turn that edits index.html is held until a probe passes after the edit', (t) => {
  const fx = project(t);
  prompt(fx, 'lit restyle the landing page');
  edit(fx, 'index.html');
  assert.match(stop(fx).json.reason, /Interface limitation: <why>/u);
  probe(fx);
  assert.equal(stop(fx).json, null);
});

test('Q03 case 3: a backend file under app/ is never held', (t) => {
  const fx = project(t);
  prompt(fx, 'lit fix the endpoint');
  edit(fx, 'app/server/api.ts');
  check(fx);
  assert.equal(stop(fx).json, null);
});

test('Q03 cases 4 and 5: the re-entered stop passes with a warning, and never a third hold in a turn', (t) => {
  const fx = project(t);
  prompt(fx, 'lit restyle the landing page');
  edit(fx, 'src/App.tsx');
  assert.equal(stop(fx).json.decision, 'block');
  const reentered = stop(fx, { stopHookActive: true });
  assert.equal(reentered.json, null);
  assert.match(reentered.stderr, /interface probe did not pass/u);
  probe(fx, false);
  assert.equal(stop(fx).json.decision, 'block');
  assert.equal(stop(fx).json, null, 'held twice, then it passes');
});

// ---- Q05 and X22 post-edit note ------------------------------------------------------------------------------------

test('Q05 extractor: whole-line comments that are new, by extension; trailing comments are not', () => {
  assert.deepEqual(addedCommentLines('a.js', 'const a = 1;', 'const a = 1;\n// sets x\nconst x = 2; // trailing'), ['// sets x']);
  assert.deepEqual(addedCommentLines('a.js', '// keep\nx();', '// keep\nx();\ny();'), []);
  assert.deepEqual(addedCommentLines('a.py', 'x = 1', 'x = 1\n# note'), ['# note']);
  assert.deepEqual(addedCommentLines('a.css', '', '/* block\n * more\n */'), ['/* block', '* more', '*/']);
  assert.deepEqual(addedCommentLines('notes.bin', '', '# not code'), []);
});

test('X22 cases 1-4 and Q05: the next call names only the checks the edit earned', (t) => {
  const fx = project(t);
  prompt(fx, 'lit fix the parser');
  edit(fx, 'src/a.mjs', 'x', 'y');
  const code = nextCall(fx);
  assert.match(code, /code check \(`npm test`\)/u);
  assert.doesNotMatch(code, /interface probe|comment/u);
  edit(fx, 'index.html');
  assert.match(nextCall(fx), /interface probe/u);
  edit(fx, 'src/a.mjs', 'y', 'y\n// sets y\nconst z = 1; // trailing');
  const comments = nextCall(fx);
  assert.match(comments, /comment-checker/u);
  assert.match(comments, /\/\/ sets y/u);
  assert.doesNotMatch(comments, /trailing/u);
  assert.match(comments, /whole-line comments only; comments after code are not listed/u);
  assert.doesNotMatch(comments, /\b(?:good|bad|fine|wrong|unnecessary)\b/iu, 'no verdict in the hook');
  edit(fx, 'README.md');
  assert.equal(nextCall(fx), '', 'a README edit earns nothing');
});

test('X22 case 5: a very large comment hand-off is replaced by an omission receipt', (t) => {
  const fx = project(t);
  prompt(fx, 'lit fix the parser');
  const many = Array.from({ length: 400 }, (_, index) => `// note ${index} ${'x'.repeat(40)}`).join('\n');
  edit(fx, 'src/a.mjs', 'x', many);
  const note = nextCall(fx);
  assert.match(note, /400 new comment lines in 1 file; too many to list/u);
  assert.ok(note.length < 2000);
});
