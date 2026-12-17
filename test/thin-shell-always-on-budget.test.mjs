import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// Grok Build reads `.grok/rules/*.md` in full and lists every skill's name and description on every turn, and it drops
// the prompt hook's stdout, so those two are LitGrok's always-on text. Row 9b (2026-12-15) cut them to short forms and
// moved the detail, whole, into two references files the rule names. Measured after the cut: rule 9,884 B, skill
// listing 4,896 B, total 14,780 B (before: 23,058 + 8,895 = 31,953 B). The ceilings below are those values plus ~5%.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const RULE_PATH = join(ROOT, '.grok', 'rules', '00-litgrok.md');
const RULE_CEILING = 10_380;
const TOTAL_CEILING = 15_520;
const ROUTE_REFERENCE = '.grok/skills/litgrok/references/lit-route.md';
const READER_REFERENCE = '.grok/skills/litgrok/references/reader-contract.md';
const TEST_FIRST = 'Define checkable success criteria before coding, use RED->GREEN tests, pair tests with real-surface evidence, checkpoint progress, and stop only when verified done or BLOCKED.';

const flat = (text) => text.replace(/\s+/gu, ' ');
const rule = () => readFileSync(RULE_PATH, 'utf8');

function skillListingBytes() {
  let bytes = 0;
  for (const id of readdirSync(join(ROOT, '.grok', 'skills'))) {
    const text = readFileSync(join(ROOT, '.grok', 'skills', id, 'SKILL.md'), 'utf8');
    const front = /^---\n([\s\S]*?)\n---/u.exec(text)?.[1] ?? '';
    for (const key of ['name', 'description']) bytes += Buffer.byteLength(new RegExp(`^${key}:\\s*(.*)$`, 'mu').exec(front)?.[1] ?? '');
  }
  return bytes;
}

test('the always-on text stays within the row 9b budget', () => {
  const ruleBytes = Buffer.byteLength(rule());
  const listing = skillListingBytes();
  assert.ok(ruleBytes <= RULE_CEILING, `rule is ${ruleBytes} B; ceiling ${RULE_CEILING}`);
  assert.ok(ruleBytes + listing <= TOTAL_CEILING, `rule + skill listing is ${ruleBytes + listing} B; ceiling ${TOTAL_CEILING}`);
});

test('the rule keeps the small-task contract and points to the full loop by installed path', () => {
  const text = flat(rule());
  assert.match(text, /A small `lit` task is done directly: run its own check once, load no other skill, and stop only when verified done or BLOCKED\./u);
  assert.ok(text.includes(`Before multi-step work, a goal, a workflow or a subagent lane, read \`${ROUTE_REFERENCE}\`.`));
  assert.equal(text.includes(TEST_FIRST), false, 'the full test-first sentence lives in the references file');
  assert.ok(flat(readFileSync(join(ROOT, ROUTE_REFERENCE), 'utf8')).includes(TEST_FIRST));
});

test('the activation word and the publish boundary stay always on, word for word', () => {
  const text = rule();
  assert.ok(text.includes('- A prompt that starts with `lit` is LitGrok\'s activation word.'));
  assert.ok(text.includes('- Never push, publish, tag or bump a version unless the user explicitly says yes to that action.'));
});

test('each moved block is whole in a references file the rule names and the package ships', () => {
  const text = flat(rule());
  // The pre-cut rule; its managed ground block stays in the rule and is not a moved section.
  const before = flat(readFileSync(join(ROOT, 'test', 'fixtures', 'rule-row9b-moved.md'), 'utf8').split('<!-- litfamily:')[0]);
  const moved = {
    [ROUTE_REFERENCE]: ['Skill plans', 'New film selection', 'Equipment drawings', 'Brief over sessions', 'Mechanism ports', 'Office output selection', 'Interface modes', 'One-release invocation aliases'],
    [READER_REFERENCE]: ['Output channels', 'Reader-facing communication', 'Enforcement boundary', 'Safe handling'],
  };
  const pack = spawnSync('npm', ['pack', '--dry-run', '--json', '--ignore-scripts'], { cwd: ROOT, encoding: 'utf8' });
  assert.equal(pack.status, 0, pack.stderr);
  const shipped = new Set(JSON.parse(pack.stdout)[0].files.map(({ path }) => path));
  for (const [file, headings] of Object.entries(moved)) {
    assert.ok(text.includes(file), `the rule names ${file}`);
    assert.ok(shipped.has(file), `${file} ships in the package`);
    const reference = flat(readFileSync(join(ROOT, file), 'utf8'));
    for (const heading of headings) {
      const start = before.indexOf(`## ${heading} `);
      assert.ok(start >= 0, `fixture lacks ${heading}`);
      const next = before.indexOf(' ## ', start + 3);
      const section = before.slice(start, next < 0 ? undefined : next).trim();
      assert.ok(reference.includes(section), `${file} holds the whole ${heading} section`);
      assert.ok(text.includes(`## ${heading} `), `the rule keeps a short ${heading} section`);
    }
  }
});
