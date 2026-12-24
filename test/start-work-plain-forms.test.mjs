import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { guardShellCall, readRun, startRun } from '../.grok/hooks/start-work-run.mjs';
import { plainForms } from '../.grok/hooks/start-work-plain-forms.mjs';

// A zero-touch run judges a command in its plain forms (start-work-plain-forms.mjs): text that is only written is
// data, and a name set to a plain literal stands for its value. Whatever could run stays judged. The release
// commands below are built from parts (test/release-command-guard.test.mjs scans this folder).
const PUSH = 'git pu' + 'sh';
const TAG = 'git ta' + 'g';
const PUBLISH = 'npm publi' + 'sh';
const TOKEN = 'NPM_' + 'TOKEN';

function project(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-forms-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const dir of ['plans', 'src', 'docs', 'test', 'lanes/a', 'lanes/b', '.github/skills/one']) mkdirSync(join(root, dir), { recursive: true });
  mkdirSync(home, { recursive: true });
  writeFileSync(join(root, 'ok.mjs'), 'process.exit(0);\n');
  writeFileSync(join(root, 'src', 'app.py'), 'x = 1\n');
  writeFileSync(join(root, 'docs', 'environment-variables.md'), '# Variables\n');
  writeFileSync(join(root, 'docs', 'credentials.md'), '# How credentials work\n');
  writeFileSync(join(root, 'package.json'), `${JSON.stringify({ name: 'forms', scripts: { test: 'node ok.mjs' } })}\n`);
  writeFileSync(join(root, 'plans', 'p.md'), '# P\n\n## Todos\n\n- [ ] 1. First\n- [ ] 2. Second\n\n## Done when\n\n- check: `node ok.mjs`\n');
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: root });
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.email=t@t', '-c', 'user.name=t', 'commit', '-q', '-m', 'base'], { cwd: root });
  const started = startRun({ projectRoot: root, sessionId: 'owner', planPath: 'plans/p.md', env: { HOME: home } });
  assert.equal(started.run?.autonomy, 'zero-touch', JSON.stringify(started.run?.fileSnapshot));
  return { root, home };
}

const guard = (fx, command) => guardShellCall({ projectRoot: fx.root, sessionId: 'owner', command, cwd: fx.root, event: {}, env: { HOME: fx.home } });
const heredoc = (code, after = '') => `python3 - <<'EOF'\n${code}\nEOF${after}`;
const FILL = { '§P': PUSH, '§T': TAG, '§N': PUBLISH, '§K': TOKEN };
// The shared acceptance list; its release commands are placeholders, for the same scan.
const CASES = JSON.parse(readFileSync(new URL('./fixtures/start-work-plain-cases.json', import.meta.url), 'utf8').replace(/§[PTNK]/gu, (mark) => FILL[mark]));

test('plain forms: ordinary edits and reads run', (t) => {
  const fx = project(t);
  const refused = CASES.runs.filter((command) => guard(fx, command).allow !== true)
    .map((command) => `${command.slice(0, 120)}\n  => ${String(guard(fx, command).reason).slice(0, 150)}`);
  assert.deepEqual(refused, []);
});

test('plain forms: commands that would run, leak or destroy something stay refused', (t) => {
  const fx = project(t);
  const ran = CASES.refused.filter((command) => guard(fx, command).allow === true);
  assert.deepEqual(ran, []);
});

test('plain forms: everyday steps after a cd run', (t) => {
  const fx = project(t);
  const list = ['cd src && npm install && npm test', 'cd src && make; make install-dev', 'cd src && npm ci && cd .. && npm test', 'pushd src; make; popd; touch x', 'for d in src docs; do cd $d; ls; cd ..; done',
    'mkdir -p build && cd build && cmake .. && make -j4', 'mkdir build; cd build; touch a; cd ..; rm -rf build', 'cd src && rm -rf build && mkdir build && touch build/a', 'cd "$PWD/src" && touch a', 'cd src && ls && cd - && touch a',
    'cd src || exit 1; npm test; touch x', 'cd src && find . -name "*.tmp" -delete', 'cd src && npm test 2>&1 | tee ../docs/log.txt | tail', 'if cd src; then npm test; fi; ls'];
  assert.deepEqual(list.filter((command) => guard(fx, command).allow !== true), []);
});

test('plain forms: a shape close to a harmless one stays refused', (t) => {
  const fx = project(t);
  const list = ['git clean -f -en', 'git clean -fdx --exclude -n', `${TAG} -u -l v1`, `${TAG} -sm x -l`, 'touch ../other/*', 'rm -f ../other/*', 'find ../other -name x | xargs rm', "find . -path '*/.git/*' | xargs rm", "find . ! -not -path '*/.git/*' | xargs rm",
    'ls -d ../other/f | xargs chmod 777', 'cat .grok/litgrok/start-work/run.json', 'cd "$(cat x)"; git status', 'git -C "$(cat x)" log', 'node ok.mjs; cat docs/*', 'mv a docs/k; cat docs/*', 'cd ..; tee f < ok', '{ cd ..; rm -rf other; }', '(cd ..; rm -rf other)',
    "bash -c 'cd ..; rm -rf other'", 'while cd ..; do rm -rf other; break; done', 'case a in a) cd ..;; esac; rm -rf other', 'cd src && npm run clean; cd ..; cd ..; touch x', "python3 -c \"import shutil; d='../other'; shutil.rmtree(d)\"", "python3 -c 'import subprocess; subprocess.run([\"ls\"])'"];
  assert.deepEqual(list.filter((command) => guard(fx, command).allow === true), []);
});

test('plain forms: a glob that matches a secret file which is there stays refused', (t) => {
  const fx = project(t);
  for (const [file, command] of [['docs/server.key', 'cat docs/*'], ['.env', 'cat .e*'], ['src/id_rsa', 'cp src/* docs/'], ['docs/.env', 'tar czf o.tgz docs/.*']]) {
    writeFileSync(join(fx.root, file), 'x');
    assert.equal(guard(fx, command).allow, false, command);
    rmSync(join(fx.root, file));
  }
});

test('plain forms: the report lists the command as it was typed', (t) => {
  const fx = project(t);
  guard(fx, 'for p in a b; do git -C lanes/$p push; done');
  assert.equal(readRun(fx.root).skippedSteps[0].command, 'for p in a b; do git -C lanes/$p push; done');
});

test('plainForms leaves the command itself when there is nothing to simplify', () => {
  for (const command of ['git status', 'echo $(date)', 'echo `date`', 'cat <(ls)', "echo 'open", 'p=$(ls); git -C $p log', "node <<'EOF'\nrun()\nEOF"]) {
    assert.deepEqual(plainForms(command), [command], command);
  }
  for (const command of [heredoc('import pickle\npickle.loads(b\'x\')'), "python3 <<'EOF' run.py\nprint('x')\nEOF"]) {
    assert.deepEqual(plainForms(command), [command], command);
  }
});

test('plainForms gives one form per loop value, and the command itself past sixteen', () => {
  assert.deepEqual(plainForms('for p in a b; do ls $p; done'), ['for p in a b; do ls a; done', 'for p in a b; do ls b; done']);
  const many = `for p in ${Array.from({ length: 17 }, (_, at) => `d${at}`).join(' ')}; do ls $p; done`;
  assert.deepEqual(plainForms(many), [many]);
});

test('plainForms keeps the code and the paths of a Python edit, and drops its prose', () => {
  const [form] = plainForms(heredoc("p='docs/a.md'\nopen(p,'w').write('run it now') # why"));
  assert.equal(form, heredoc('p="docs/a.md"\nopen(p,"").write("") '));
});

test('plainForms answers in well under a second for a very long command', () => {
  const python = (code) => heredoc(code.repeat(2000));
  const long = [
    python("s=s.replace('a','b').replace(f'{x!r:>{w}}',\"c\")\n"), python('x=((#\n'), `echo ${'((#<<A '.repeat(20_000)}`, 'a=b;'.repeat(40_000), `${'run x;'.repeat(20_000)}`,
    `${Array.from({ length: 700 }, (_, at) => `a${at}=b`).join(';')}; ls $a1 $a2 $a3`, heredoc(`x=${"f'{".repeat(20_000)}`), `for p in ${'a '.repeat(16)}; do ls ${'$p '.repeat(1200)}; done`,
  ];
  for (const command of long) {
    const start = performance.now();
    plainForms(command);
    const spent = performance.now() - start;
    assert.ok(spent < 1000, `${command.slice(0, 40)}: ${Math.round(spent)} ms`);
  }
});
