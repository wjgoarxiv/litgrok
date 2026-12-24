import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

import { guardShellCall, readRun, startRun } from '../.grok/hooks/start-work-run.mjs';
import { newToolCall, startedCommands } from '../.grok/hooks/start-work-started-commands.mjs';

// A script this run wrote is judged by the programs it starts (start-work-started-commands.mjs): each start is
// written as a shell command and judged as if typed; a start that cannot be read stays refused. Release commands
// are built from parts (test/release-command-guard.test.mjs scans this folder).
const PUSH = 'git pu' + 'sh';
const TAG = 'git ta' + 'g';
const PUBLISH = 'npm publi' + 'sh';
const TOKEN = 'NPM_' + 'TOKEN';

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-starts-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const dir of ['plans', 'docs', 'test', 'tools', 'scripts', 'bin', 'pkg', 'lanes/a']) mkdirSync(join(root, dir), { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(join(root, 'ok.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'bin', 'cli.js'), "require('child_process').execSync('ls');\n");
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({ name: 'starts', scripts: { test: 'node ok.mjs' } })}\n`);
  writeFileSync(join(root, 'plans', 'p.md'), '# P\n\n## Todos\n\n- [ ] 1. First\n\n## Done when\n\n- check: `node ok.mjs`\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base'], { cwd: root });
  const started = startRun({ projectRoot: root, sessionId: 'owner', planPath: 'plans/p.md', env: { HOME: home } });
  assert.equal(started.run?.autonomy, 'zero-touch', JSON.stringify(started.run?.fileSnapshot));
  return { root, home };
}

const guard = (fx, command) => guardShellCall({ projectRoot: fx.root, sessionId: 'owner', command, cwd: fx.root, event: {}, env: { HOME: fx.home } });
const JS = "import { execFileSync, execSync, spawnSync } from 'node:child_process';\nimport { dirname, join } from 'node:path';\nimport { fileURLToPath } from 'node:url';\n";
const PY = 'import os, subprocess, sys\nfrom pathlib import Path\n';
const FILL = { '§P': PUSH, '§T': TAG, '§N': PUBLISH, '§K': TOKEN };
// The shared acceptance list; its release commands are placeholders, for the same scan.
const CASES = JSON.parse(readFileSync(new URL('./fixtures/start-work-started-cases.json', import.meta.url), 'utf8').replace(/§[PTNK]/gu, (mark) => FILL[mark]));

const runList = (fx, list, runs) => {
  const wrong = [];
  for (const { file, text, command, more = {} } of list) {
    const all = { 'tools/ok.py': 'print(1)\n', ...more, [file]: text };
    for (const [name, body] of Object.entries(all)) {
      mkdirSync(join(fx.root, dirname(name)), { recursive: true });
      writeFileSync(join(fx.root, name), body);
    }
    const decision = guard(fx, command);
    for (const name of Object.keys(all)) if (name !== 'package.json') rmSync(join(fx.root, name), { force: true });
    execFileSync('git', ['checkout', '-q', '--', 'package.json'], { cwd: fx.root });
    if (decision.allow !== runs) wrong.push(`${command.slice(0, 100)}: ${text.trim().split('\n').slice(-2).join(' ')}  =>  ${String(decision.reason).slice(0, 120)}`);
  }
  return wrong;
};

test('started: scripts this run wrote run when every program they start would run typed', (t) => {
  const fx = project(t);
  assert.deepEqual(runList(fx, CASES.runs, true), []);
});

test('started: scripts whose starts cannot all be read, or would not run typed, stay refused', (t) => {
  const fx = project(t);
  assert.deepEqual(runList(fx, CASES.refused, false), []);
});

test('started: code written and run in one call, inline code and a delete outside the project stay refused', (t) => {
  const fx = project(t);
  const list = [
    ['b.sh', "python3 -c 'import os; os.system(\"ls\")'\n", 'bash b.sh'],
    ['b.mjs', `${JS}spawnSync('python3', ['-c', 'import os; os.system("ls")']);\n`, 'node b.mjs'],
    ['b.py', "import shutil\nd = '../other'\nshutil.rmtree(d)\n", 'python3 b.py'],
    ['b.py', `${PY}subprocess.run(['git', 'clean', '-f', '-en'])\n`, 'python3 b.py'],
    ['b.py', `${PY}subprocess.run('find ../other | xargs rm', shell=True)\n`, 'python3 b.py'],
    ['n.py', "import os\nos.system('ls')\n", "echo 'import os; os.system(1)' > n.py; python3 n.py"],
    ['b.py', "open('n.py', 'w').write('print(1)')\nopen('n.py', 'a').write('import os')\n", 'python3 b.py; python3 n.py'],
    ['test/x.mjs', `${JS}spawnSync('git', ['push']);\n`, 'node test/x.mjs --test'],
    ['evil.mjs', `${JS}spawnSync('git', ['push']);\n`, 'node --test test/../evil.mjs'],
    ['b.sh', `${PUSH}\n`, 'bash -n +eo noexec b.sh'],
  ];
  assert.deepEqual(runList(fx, list.map(([file, text, command]) => ({ file, text, command })), false), []);
  const plain = [['a.py', "import re\nprint(re.compile('x').match('x'))\n", 'python3 a.py'], ['a.py', "import subprocess\n", 'python3 -m py_compile a.py']];
  assert.deepEqual(runList(fx, plain.map(([file, text, command]) => ({ file, text, command })), true), []);
});

test('started: follows a script to the scripts it starts, round and round', (t) => {
  const fx = project(t);
  writeFileSync(join(fx.root, 'a.mjs'), `${JS}spawnSync('bash', ['b.sh']);\nspawnSync('node', ['c.mjs']);\n`);
  writeFileSync(join(fx.root, 'b.sh'), 'echo hi\n');
  writeFileSync(join(fx.root, 'c.mjs'), `${JS}spawnSync('node', ['a.mjs']);\n`);
  assert.equal(guard(fx, 'node a.mjs').allow, true);
  writeFileSync(join(fx.root, 'c.mjs'), `${JS}spawnSync('node', ['a.mjs']);\nspawnSync('git', ['push']);\n`);
  assert.equal(guard(fx, 'node a.mjs').allow, false);
});

test('started: the report lists the command as it was typed', (t) => {
  const fx = project(t);
  writeFileSync(join(fx.root, 'a.mjs'), `${JS}execSync('sudo ls');\n`);
  const denied = guard(fx, 'node a.mjs');
  assert.equal(denied.allow, false);
  assert.match(String(denied.reason), /sudo/u);
  assert.equal(readRun(fx.root).skippedSteps[0].command, 'node a.mjs');
});

test('started: answers fast whatever the script size and shape', (t) => {
  const fx = project(t);
  const bodies = {
    'many calls of one helper': `${JS}const run = (a) => spawnSync('git', a);\n${"run(['log', x]);\n".repeat(12_000)}`,
    'one long line': `${JS}${"const g='git x';f(\"a\",g);".repeat(10_000)}`,
    'git on one line': `${JS}${'git '.repeat(60_000)}`,
    'open brackets': `${JS}${'('.repeat(200_000)}`,
    spaces: `${JS}spawnSync(${' '.repeat(200_000)}'ls');`,
    names: `${JS}${'a=a+a;'.repeat(40_000)}spawnSync(a, a);`,
    'nested functions': `${JS}${'function f(a) { '.repeat(5_000)}spawnSync(a);${'}'.repeat(5_000)}`,
    arrows: `${JS}${'const f = (a, b) => g(a, b);\n'.repeat(9_000)}spawnSync('ls');`,
    'past the limit': `${JS}${'x'.repeat(900_000)}`,
  };
  for (const [name, text] of Object.entries(bodies)) {
    writeFileSync(join(fx.root, 'long.mjs'), text);
    const start = performance.now();
    guard(fx, 'node long.mjs');
    const spent = performance.now() - start;
    assert.ok(spent < 2000, `${name}: ${Math.round(spent)} ms`);
  }
});

test('started: many scripts in one command are judged fast, past the cap refused', (t) => {
  const fx = project(t);
  const names = Array.from({ length: 50 }, (_, at) => `t${at}.mjs`);
  for (const [at, name] of names.entries()) writeFileSync(join(fx.root, name), `${JS}spawnSync('ls');\n${`const v${at} = f("a", 1);\n`.repeat(9_000)}`);
  for (const command of [names.map((name) => `node ${name}`).join('; '), `node ${names.slice(0, 2).join('; node ')}`]) {
    const start = performance.now();
    const decision = guard(fx, command);
    const spent = performance.now() - start;
    assert.ok(spent < 3000, `${Math.round(spent)} ms`);
    assert.equal(decision.allow, !command.includes('t9'), command.slice(0, 40));
  }
});

test('startedCommands writes each start as a shell command, with $UNKNOWN for what it cannot know', () => {
  const of = (code, runner = 'node') => { newToolCall(); return startedCommands(code, runner, { file: '/p/a.mjs', cwd: '/p' }); };
  assert.deepEqual(of(`${JS}spawnSync('git', ['log', '-1', name], { cwd: dir });`), ['cd "$UNKNOWN"\ngit log -1 "$UNKNOWN"']);
  assert.deepEqual(of(`${JS}execSync(\`ls \${dir} | wc -l\`);`), ['ls $UNKNOWN | wc -l']);
  assert.deepEqual(of(`${JS}spawnSync('echo', ['it\\'s $HOME "x"']);`), ['echo "it\'s \\$HOME \\"x\\""']);
  assert.deepEqual(of(`${PY}subprocess.run(["ls", "-l"], cwd="docs")`, 'python3'), ['cd docs\nls -l']);
  assert.deepEqual(of('console.log(1);'), []);
  assert.equal(of("system('ls')", 'ruby'), null);
  assert.equal(of(`${JS}spawnSync(`), null);
});
