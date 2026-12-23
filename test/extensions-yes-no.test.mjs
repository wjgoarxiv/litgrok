import assert from 'node:assert/strict';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import test from 'node:test';
import { run } from '../bin/litgrok.mjs';
import { IDS, OLD_IDS, THREE_D, answering, plugins, sandbox, terminal } from './support/extension-fakes.mjs';

// One y/N answer is enough: in a terminal `litgrok extensions install|update|remove` shows its plan and asks
// `Install now? [y/N]` (Update now, Remove now); the end of `litgrok install` offers the whole pack with one question,
// and a No is remembered in ~/.grok/litgrok-extensions-offer.json. --yes, --dry-run, CI and any run without a terminal
// never wait, and the product's own --yes is not consent to the pack. Every fake here is the same fake grok and git
// as test/extensions-manager.test.mjs, in a throwaway HOME.
const OFFER_FILE = (context) => join(context.home, '.grok', 'litgrok-extensions-offer.json');
const grokCalls = (context) => (existsSync(join(context.home, 'grok-calls.log')) ? readFileSync(join(context.home, 'grok-calls.log'), 'utf8') : '');

function ext(context, args, io, extraEnv = {}) {
  return () => run(['extensions', ...args], { stdin: io.stdin, stdout: io.stdout, stderr: io.stderr, cwd: context.project, env: { ...context.env, ...extraEnv } });
}

function productInstall(context, args, io, extraEnv = {}) {
  return () => run(['install', ...args], { stdin: io.stdin, stdout: io.stdout, stderr: io.stderr, cwd: context.project, env: { ...context.env, ...extraEnv } });
}

// --- B: the terminal verbs ---------------------------------------------------------------------------------------

test('extensions install in a terminal shows the plan, says --trust, and installs on one y', async (t) => {
  const context = sandbox(t);
  const io = terminal();
  const { result, asked } = await answering(io, ext(context, ['install', 'lit-pptx'], io), 'y\n');
  assert.equal(asked, true, io.text());
  assert.equal(result, 0, io.errors());
  assert.match(io.text(), /grok plugin install ".*lit-pptx" --trust/u, 'the plan names the command');
  assert.match(io.text(), /--trust for lit-pptx: Grok Build then trusts the extension's code/u, 'the question says what --trust means');
  assert.match(io.text(), /Install now\? \[y\/N\]/u);
  assert.doesNotMatch(io.text(), /DRY RUN|Add --yes to do this/u, 'a terminal plan is not called a dry run');
  assert.match(io.text(), /lit-pptx: installed/u);
  assert.deepEqual(plugins(context).map(({ name }) => name), ['lit-pptx']);
});

test('extensions install in a terminal installs nothing on n, on Enter, on anything unclear and on a closed input', async (t) => {
  for (const answer of ['n\n', '\n', 'maybe\n', 'yep\n', null]) {
    const context = sandbox(t);
    const io = terminal();
    const { result, asked } = await answering(io, ext(context, ['install', 'lit-pptx'], io), answer);
    assert.equal(asked, true);
    assert.equal(result, 0, io.errors());
    assert.match(io.text(), /Nothing was changed/u, JSON.stringify(answer));
    assert.deepEqual(plugins(context), [], `${JSON.stringify(answer)} installs nothing`);
    assert.doesNotMatch(grokCalls(context), /plugin install/u);
  }
});

test('extensions install never waits without a terminal, with --yes, --dry-run, CI or --json', async (t) => {
  const cases = [
    { name: 'a pipe', args: ['install', 'lit-pptx'], io: terminal({ tty: false }), installed: [] },
    { name: '--dry-run', args: ['install', 'lit-pptx', '--dry-run'], io: terminal(), installed: [] },
    { name: 'CI', args: ['install', 'lit-pptx'], io: terminal(), env: { CI: '1' }, installed: [] },
    { name: '--yes', args: ['install', 'lit-pptx', '--yes'], io: terminal(), installed: ['lit-pptx'] },
  ];
  for (const { name, args, io, env, installed } of cases) {
    const context = sandbox(t);
    const code = await Promise.race([ext(context, args, io, env)(), new Promise((resolve) => setTimeout(() => resolve('waited'), 30000))]);
    assert.equal(code, 0, `${name}: ${io.errors()}`);
    assert.doesNotMatch(io.text(), /\[y\/N\]/u, `${name} asks nothing`);
    assert.deepEqual(plugins(context).map(({ name: pluginName }) => pluginName), installed, name);
  }
  const context = sandbox(t);
  const io = terminal();
  const json = await Promise.race([ext(context, ['list', '--json'], io)(), new Promise((resolve) => setTimeout(() => resolve('waited'), 30000))]);
  assert.equal(json, 0);
  assert.doesNotMatch(io.text(), /\[y\/N\]/u);
  assert.doesNotThrow(() => JSON.parse(io.text()));
  const check = terminal();
  assert.equal(await Promise.race([ext(context, ['check', '--json'], check)(), new Promise((resolve) => setTimeout(() => resolve('waited'), 30000))]), 0);
  assert.doesNotMatch(check.text(), /\[y\/N\]/u);
});

test('a terminal install that has nothing to do, or is blocked, does not ask', async (t) => {
  const context = sandbox(t);
  const first = terminal();
  await answering(first, ext(context, ['install', 'lit-pptx'], first), 'y\n');
  const again = terminal();
  const code = await ext(context, ['install', 'lit-pptx'], again)();
  assert.equal(code, 0);
  assert.doesNotMatch(again.text(), /\[y\/N\]/u, 'an extension that is current needs no question');
  assert.match(again.text(), /lit-pptx: current/u);

  const personal = join(context.home, '.claude', 'skills', 'lit-docx');
  mkdirSync(personal, { recursive: true });
  writeFileSync(join(personal, 'SKILL.md'), '---\nname: lit-docx\ndescription: "my own docx skill"\n---\n');
  const blocked = terminal();
  assert.equal(await ext(context, ['install', 'lit-docx'], blocked)(), 1);
  assert.doesNotMatch(blocked.text(), /\[y\/N\]/u, 'a same-name skill of the user stops the run before any question');
  assert.ok(blocked.errors().includes('--allow-shadow'));
  assert.equal(existsSync(join(personal, 'SKILL.md')), true, 'the personal skill is never touched');
});

test('a failed install after a y shows the real error, one way forward, and never says installed', async (t) => {
  const context = sandbox(t, { offline: true });
  const io = terminal();
  const { result, asked } = await answering(io, ext(context, ['install', 'lit-pptx'], io), 'y\n');
  assert.equal(asked, true, io.text());
  assert.equal(result, 1);
  assert.match(io.errors(), /could not fetch the extensions: .*Could not resolve host/u, 'the real error');
  assert.match(io.errors(), /litgrok extensions install lit-pptx/u, 'one way forward');
  assert.doesNotMatch(io.text() + io.errors(), /lit-pptx: installed/u);
  assert.deepEqual(plugins(context), []);
});

test('extensions update asks Update now? and updates only on y', async (t) => {
  const context = sandbox(t);
  const seed = terminal();
  await answering(seed, ext(context, ['install', 'lit-pptx'], seed), 'y\n');
  assert.equal(plugins(context).length, 1);
  // A newer shelf folder: the cached shelf and the store copy now differ.
  writeFileSync(join(context.shelf, 'variants', 'litgrok', 'lit-pptx', 'SKILL.md'), '---\nname: lit-pptx\ndescription: "newer"\n---\n');
  const declined = terminal();
  const no = await answering(declined, ext(context, ['update'], declined), 'n\n');
  assert.equal(no.asked, true, declined.text());
  assert.match(declined.text(), /Update now\? \[y\/N\]/u);
  assert.match(declined.text(), /--trust/u);
  assert.doesNotMatch(readFileSync(join(plugins(context)[0].path, 'SKILL.md'), 'utf8'), /newer/u, 'n leaves the old copy');
  const accepted = terminal();
  const yes = await answering(accepted, ext(context, ['update'], accepted), 'y\n');
  assert.equal(yes.result, 0, accepted.errors());
  assert.match(accepted.text(), /lit-pptx: updated/u);
  assert.match(readFileSync(join(plugins(context)[0].path, 'SKILL.md'), 'utf8'), /newer/u);
});

test('extensions remove asks Remove now? and removes only on y; a missing extension asks nothing', async (t) => {
  const context = sandbox(t);
  const seed = terminal();
  await answering(seed, ext(context, ['install', 'lit-pptx'], seed), 'y\n');
  const declined = terminal();
  const no = await answering(declined, ext(context, ['remove', 'lit-pptx'], declined), '\n');
  assert.equal(no.asked, true, declined.text());
  assert.match(declined.text(), /Remove now\? \[y\/N\]/u);
  assert.equal(plugins(context).length, 1, 'Enter keeps it');
  const accepted = terminal();
  const yes = await answering(accepted, ext(context, ['remove', 'lit-pptx'], accepted), 'y\n');
  assert.equal(yes.result, 0, accepted.errors());
  assert.match(accepted.text(), /lit-pptx: removed/u);
  assert.deepEqual(plugins(context), []);
  const none = terminal();
  assert.equal(await ext(context, ['remove', 'lit-pptx'], none)(), 0);
  assert.doesNotMatch(none.text(), /\[y\/N\]/u);
  assert.match(none.text(), /lit-pptx: not installed/u);
});

// --- C: the end of `litgrok install` -----------------------------------------------------------------------------

test('litgrok install in a terminal offers the pack with one question and installs every extension on y', async (t) => {
  const context = sandbox(t);
  const io = terminal();
  const { result, asked } = await answering(io, productInstall(context, ['--project', '--auto-handoff', 'off'], io), 'y\n');
  assert.equal(asked, true, io.text());
  assert.equal(result, 0, io.errors());
  const shown = io.text();
  assert.match(shown, /LitFamily extensions/u);
  assert.match(shown, /--trust/u, 'the offer says it installs with --trust');
  assert.match(shown, /same-name skill of yours is never changed or deleted/u);
  assert.match(shown, /trusts their code/u);
  assert.match(shown, /Install the 17 LitFamily extensions now/u);
  assert.match(shown, /3D scenes skills render with Blender, which this does not install/u);
  assert.match(shown, /\[y\/N\]/u);
  assert.doesNotMatch(shown, /By hand|git clone/u, 'the command list is no longer the first thing the user sees');
  assert.deepEqual(plugins(context).map(({ name }) => name).sort(), [...IDS].sort(), 'one answer installed all seventeen');
  assert.equal(existsSync(OFFER_FILE(context)), false, 'a yes records nothing');
});

test('a No or Enter at the offer is remembered, so the next install and update do not ask', async (t) => {
  for (const answer of ['n\n', '\n']) {
    const context = sandbox(t);
    const io = terminal();
    const { result, asked } = await answering(io, productInstall(context, ['--project', '--auto-handoff', 'off'], io), answer);
    assert.equal(asked, true, io.text());
    assert.equal(result, 0, io.errors());
    assert.deepEqual(plugins(context), []);
    assert.match(io.text(), /litgrok extensions install --all/u, 'one line on how to add them later');
    assert.deepEqual(JSON.parse(readFileSync(OFFER_FILE(context), 'utf8')), { schema: 'litgrok.extensions-offer/v1', answer: 'no' });
    const next = terminal();
    const code = await Promise.race([productInstall(context, ['--project', '--auto-handoff', 'off'], next)(), new Promise((resolve) => setTimeout(() => resolve('waited'), 30000))]);
    assert.equal(code, 0, next.errors());
    assert.doesNotMatch(next.text(), /\[y\/N\]/u, 'a remembered No is not asked again');
  }
});

test('the product --yes is not consent to the pack: no question, no install, one line', async (t) => {
  const context = sandbox(t);
  const io = terminal();
  const code = await productInstall(context, ['--project', '--yes'], io)();
  assert.equal(code, 0, io.errors());
  assert.doesNotMatch(io.text(), /\[y\/N\]/u);
  assert.deepEqual(plugins(context), []);
  assert.equal(existsSync(OFFER_FILE(context)), false, 'not asking is not a No');
  const line = io.text().split('\n').filter((row) => /litgrok extensions install --all/u.test(row));
  assert.equal(line.length, 1, io.text());
  assert.doesNotMatch(io.text(), /By hand|git clone/u);
});

test('without a terminal the install prints one line and asks nothing', async (t) => {
  const context = sandbox(t);
  const io = terminal({ tty: false });
  const code = await productInstall(context, ['--project', '--yes'], io)();
  assert.equal(code, 0, io.errors());
  assert.doesNotMatch(io.text(), /\[y\/N\]/u);
  assert.deepEqual(plugins(context), []);
  assert.equal(io.text().split('\n').filter((row) => /litgrok extensions install --all/u.test(row)).length, 1);
});

test('a failed pack install after y shows the real error, installs nothing, and is not remembered as No', async (t) => {
  const context = sandbox(t, { offline: true });
  const io = terminal();
  const { result, asked } = await answering(io, productInstall(context, ['--project', '--auto-handoff', 'off'], io), 'y\n');
  assert.equal(asked, true, io.text());
  assert.equal(result, 0, 'the product itself installed');
  assert.match(io.errors(), /could not fetch the extensions/u);
  assert.match(io.errors(), /litgrok extensions install --all --yes|litgrok extensions install --all/u, 'one way forward');
  assert.doesNotMatch(io.text(), /: installed from/u);
  assert.deepEqual(plugins(context), []);
  assert.equal(existsSync(OFFER_FILE(context)), false);
});

test('the pack leaves a same-name skill of the user alone and says so', async (t) => {
  const context = sandbox(t);
  const personal = join(context.home, '.agents', 'skills', 'lit-schematic');
  mkdirSync(personal, { recursive: true });
  writeFileSync(join(personal, 'SKILL.md'), '---\nname: lit-schematic\ndescription: "my own"\n---\n');
  const io = terminal();
  const { result, asked } = await answering(io, productInstall(context, ['--project', '--auto-handoff', 'off'], io), 'y\n');
  assert.equal(asked, true, io.text());
  assert.equal(result, 0, io.errors());
  assert.deepEqual(plugins(context).map(({ name }) => name).sort(), IDS.filter((id) => id !== 'lit-schematic').sort());
  assert.ok(io.text().includes(personal), 'names the skill it left alone');
  assert.equal(readFileSync(join(personal, 'SKILL.md'), 'utf8').includes('my own'), true, 'never changed');
});

test('nothing is offered once every extension is installed', async (t) => {
  const context = sandbox(t);
  const first = terminal();
  await answering(first, productInstall(context, ['--project', '--auto-handoff', 'off'], first), 'y\n');
  assert.equal(plugins(context).length, IDS.length);
  const next = terminal();
  const code = await productInstall(context, ['--project', '--auto-handoff', 'off'], next)();
  assert.equal(code, 0);
  assert.doesNotMatch(next.text(), /\[y\/N\]/u);
});

test('a person who has the first ten and never said No is offered only the missing seven', async (t) => {
  const context = sandbox(t);
  const first = terminal();
  await answering(first, ext(context, ['install', ...OLD_IDS], first), 'y\n');
  assert.deepEqual(plugins(context).map(({ name }) => name).sort(), [...OLD_IDS].sort());
  const io = terminal();
  const { result, asked } = await answering(io, productInstall(context, ['--project', '--auto-handoff', 'off'], io), 'y\n');
  assert.equal(asked, true, io.text());
  assert.equal(result, 0, io.errors());
  assert.match(io.text(), /Install 7 of the 17 LitFamily extensions now \(3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review, 3d-plant\)\?/u);
  assert.match(io.text(), /--trust, so Grok Build trusts their code/u);
  assert.deepEqual(plugins(context).map(({ name }) => name).sort(), [...IDS].sort());
  assert.equal(existsSync(OFFER_FILE(context)), false);
});

test('a person who has the first ten and said No before is not asked about the 3D scenes', async (t) => {
  const context = sandbox(t);
  const first = terminal();
  await answering(first, ext(context, ['install', ...OLD_IDS], first), 'y\n');
  mkdirSync(join(context.home, '.grok'), { recursive: true });
  writeFileSync(OFFER_FILE(context), `${JSON.stringify({ schema: 'litgrok.extensions-offer/v1', answer: 'no' })}\n`);
  const io = terminal();
  const code = await Promise.race([productInstall(context, ['--project', '--auto-handoff', 'off'], io)(), new Promise((resolve) => setTimeout(() => resolve('waited'), 30000))]);
  assert.equal(code, 0, io.errors());
  assert.doesNotMatch(io.text(), /\[y\/N\]/u);
  assert.deepEqual(plugins(context).map(({ name }) => name).sort(), [...OLD_IDS].sort());
});

test('declining the 3D scenes offer installs none and records the No', async (t) => {
  const context = sandbox(t);
  const first = terminal();
  await answering(first, ext(context, ['install', ...OLD_IDS], first), 'y\n');
  const io = terminal();
  const { asked } = await answering(io, productInstall(context, ['--project', '--auto-handoff', 'off'], io), '\n');
  assert.equal(asked, true, io.text());
  assert.deepEqual(plugins(context).map(({ name }) => name).sort(), [...OLD_IDS].sort());
  assert.ok(!plugins(context).some(({ name }) => THREE_D.includes(name)));
  assert.deepEqual(JSON.parse(readFileSync(OFFER_FILE(context), 'utf8')), { schema: 'litgrok.extensions-offer/v1', answer: 'no' });
});
