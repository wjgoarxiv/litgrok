import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

import { classifyCommand, protectedHomes } from '../.grok/hooks/start-work-shell.mjs';

// B-PYTEST: the start-work guard parked a Python project's own test run (`python -m pytest -q tests`, bare `pytest`)
// as X, so a plan whose Done-when check is pytest could never be checked. pytest now runs like `node --test`: inside
// the project, on the paths it names. `python --version` is a read; inline code, other modules, a missing script and
// a path outside the project still do not run.

function fixture(t) {
  const base = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-python-')));
  t.after(() => rmSync(base, { recursive: true, force: true }));
  const root = join(base, 'project');
  const home = join(base, 'home');
  for (const path of [join(root, 'tests'), join(root, 'plans'), home]) mkdirSync(path, { recursive: true });
  spawnSync('git', ['init', '-q', '-b', 'feat/qa'], { cwd: root });
  writeFileSync(join(root, 'app.py'), "print('ok')\n");
  writeFileSync(join(root, 'tests', 'test_a.py'), 'def test_one():\n    assert True\n');
  const ctx = { cwd: root, projectRoot: root, homes: protectedHomes({ HOME: home }), extraRoots: [], readRoots: [], stateDir: join(root, '.grok', 'litgrok', 'start-work') };
  return { base, root, ctx };
}

test('B-PYTEST a Python project runs its own pytest and scripts inside the project', (t) => {
  const { root, ctx } = fixture(t);
  const allowed = [
    'python -m pytest -q tests',
    `python -m pytest -q ${root}/tests`,
    'python3 -m pytest -q -p no:cacheprovider tests',
    'python -m pytest -q tests/test_a.py::test_one -x',
    'pytest -q tests/test_a.py::test_one',
    `pytest -q ${root}/tests`,
    'pytest',
    'python -m pytest -q',
    'python --version',
    'python3 -V',
    'python app.py config',
    `python3 ${root}/app.py --verbose`,
  ];
  const wrong = allowed.filter((command) => classifyCommand(command, ctx).decision !== 'allow');
  assert.deepEqual(wrong, [], 'each of these must run');
});

test('B-PYTEST inline code, other modules, a missing script and outside paths still do not run', (t) => {
  const { base, ctx } = fixture(t);
  const refused = [
    'python -c "import os"',
    'pytest -q /etc',
    `python -m pytest -q --rootdir=${base}`,
    'pytest --confcutdir ../x',
    'pytest --basetemp/../x',
    'python missing.py',
    'python -m pip install requests',
    'python3 -m http.server',
  ];
  const wrong = refused.filter((command) => classifyCommand(command, ctx).decision === 'allow');
  assert.deepEqual(wrong, [], 'none of these may run');
});
