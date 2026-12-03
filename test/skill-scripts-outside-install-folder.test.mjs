import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

// The skill scripts the model runs write `.grok/litgrok` state under the folder they start in. When that
// folder is one LitGrok installed, the next install stops on the foreign file, so the scripts refuse before
// the first write and say where to run them instead.
const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SKILLS = join(PRODUCT_ROOT, '.grok', 'skills');
const GOAL_PROPOSE = join(SKILLS, 'lit-plan', 'scripts', 'goal-propose.mjs');
const REWIND = join(SKILLS, 'lit-adhd', 'scripts', 'rewind.mjs');

function withTemp(fn) {
  const directory = realpathSync(mkdtempSync(join(tmpdir(), 'litgrok-script-guard-')));
  try {
    fn(directory);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}

function skillFolder(parent, id) {
  const folder = join(parent, '.grok', 'skills', id);
  mkdirSync(folder, { recursive: true });
  writeFileSync(join(folder, 'SKILL.md'), 'x');
  return folder;
}

function userSkillFolder(directory) {
  return skillFolder(join(directory, 'home'), 'lit-plan');
}

function packageFolder(directory) {
  const folder = join(directory, 'cache', 'node_modules', '@litfamily', 'litgrok');
  mkdirSync(folder, { recursive: true });
  return folder;
}

function run(directory, script, args, cwd) {
  const env = { PATH: process.env.PATH, HOME: join(directory, 'home') };
  return spawnSync(process.execPath, [script, ...args], { cwd, env, encoding: 'utf8' });
}

function seedPlan(folder) {
  mkdirSync(join(folder, 'plans'), { recursive: true });
  writeFileSync(join(folder, 'plans', 'p.md'), '# p\n');
}

function seedFailingTest(folder) {
  writeFileSync(join(folder, 'package.json'), JSON.stringify({ name: 'demo', scripts: { test: 'node -e "process.exit(1)"' } }));
}

const exists =(path) => {
  try {
    statSync(path);
    return true;
  } catch {
    return false;
  }
};

const invocations = [
  ['lit-plan goal-propose', GOAL_PROPOSE, ['plans/p.md'], join('.grok', 'litgrok', 'goal'), seedPlan],
  ['lit-plan goal-propose --loop', GOAL_PROPOSE, ['--loop', '--check', 'npm test', 'fix', 'it'], join('.grok', 'litgrok', 'goal'), seedFailingTest],
  ['lit-adhd rewind --verdict', REWIND, ['--verdict', '--en'], join('.grok', 'litgrok', 'adhd'), () => {}],
];

for (const [label, script, args, stateName, seed] of invocations) {
  test(`${label} refuses inside a user skill folder and the package folder, and leaves nothing behind`, () => {
    withTemp((directory) => {
      for (const folder of [userSkillFolder(directory), packageFolder(directory)]) {
        seed(folder);
        const before = readdirSync(folder).sort();
        const result = run(directory, script, args, folder);
        assert.notEqual(result.status, 0, `${folder}: ${result.stdout}`);
        assert.match(result.stderr, /install folder/u, result.stderr);
        assert.match(result.stderr, /project folder/u, result.stderr);
        assert.deepEqual(readdirSync(folder).sort(), before, folder);
        assert.equal(exists(join(folder, stateName)), false, folder);
        assert.equal(exists(join(folder, '.grok')), false, folder);
      }
    });
  });

  test(`${label} refuses inside a project skill folder that has no project root above it`, () => {
    withTemp((directory) => {
      const folder = skillFolder(join(directory, 'project'), 'lit-adhd');
      seed(folder);
      const result = run(directory, script, args, folder);
      assert.notEqual(result.status, 0, result.stdout);
      assert.match(result.stderr, /install folder/u, result.stderr);
      assert.equal(exists(join(folder, '.grok')), false);
    });
  });
}

for (const [label, script, args, stateName, seed] of invocations) {
  test(`${label} in an ordinary project still writes its state there`, () => {
    withTemp((directory) => {
      const project = join(directory, 'project');
      mkdirSync(join(project, '.git'), { recursive: true });
      seed(project);
      const result = run(directory, script, args, project);
      assert.equal(result.status, 0, result.stderr);
      assert.equal(exists(join(project, stateName)), true, result.stdout);
    });
  });
}

test('lit-adhd rewind --verdict in a project copy of the skill with a Git root above it writes in the project, not the skill folder', () => {
  withTemp((directory) => {
    const project = join(directory, 'project');
    mkdirSync(join(project, '.git'), { recursive: true });
    const folder = skillFolder(project, 'lit-adhd');
    const before = readdirSync(folder).sort();
    const result = run(directory, REWIND, ['--verdict', '--en'], folder);
    assert.equal(result.status, 0, result.stderr);
    assert.deepEqual(readdirSync(folder).sort(), before);
    assert.equal(exists(join(project, '.grok', 'litgrok', 'adhd')), true);
  });
});

test('the lit-adhd session nudge writes no marker for a state root inside an install folder, and does in a project', async () => {
  const { adhdSuggestion } = await import(pathToFileURL(join(SKILLS, 'lit-adhd', 'scripts', 'lib', 'suggest.mjs')).href);
  withTemp((directory) => {
    const project = join(directory, 'project');
    mkdirSync(join(project, '.git'), { recursive: true });
    for (const [root, expected] of [[userSkillFolder(directory), null], [packageFolder(directory), null], [project, 'string']]) {
      const storeDir = join(directory, 'store', encodeURIComponent(root));
      mkdirSync(join(storeDir, encodeURIComponent(root), 'other-session'), { recursive: true });
      const nudge = adhdSuggestion({ storeDir, projectRoot: root, sessionId: 'this-session', stateRoot: root });
      if (expected === null) {
        assert.equal(nudge, null, root);
        assert.equal(exists(join(root, '.grok', 'litgrok')), false, root);
      } else {
        assert.equal(typeof nudge, 'string');
        assert.equal(exists(join(root, '.grok', 'litgrok', 'adhd', 'suggested.json')), true);
      }
    }
  });
});
