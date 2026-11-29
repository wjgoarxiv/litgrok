import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const TEST_DIRECTORY = dirname(fileURLToPath(import.meta.url));
const PRODUCT_ROOT = dirname(TEST_DIRECTORY);
const SKILLS_DIRECTORY = join(PRODUCT_ROOT, '.grok', 'skills');
const OUTPUT_CHANNELS = new Map([
  ['client_deliverable', 'reply'],
  ['audit_report', 'methodology_paragraph'],
  ['internal_analysis', new Set(['designated_section', 'reply'])],
  ['working_note', new Set(['inline', 'reply'])],
  ['no_artifact', 'reply'],
]);

function topLevelYamlValues(source, label) {
  const values = new Map();
  for (const [index, line] of source.split('\n').entries()) {
    if (line.trim() === '' || line.trimStart().startsWith('#') || /^\s/.test(line)) continue;
    const match = line.match(/^([A-Za-z][A-Za-z0-9_-]*):\s*(.*?)\s*$/);
    assert.ok(match, `${label}:${index + 1} is not a supported top-level YAML field`);
    assert.ok(match[2], `${label}:${index + 1} must have a scalar value`);
    values.set(match[1], match[2]);
  }
  return values;
}

function unquote(value) {
  const match = value.match(/^(['"])(.*)\1$/);
  return match ? match[2] : value;
}

test('every packaged skill has valid Grok frontmatter and an output-channel contract', () => {
  const skillDirectories = readdirSync(SKILLS_DIRECTORY, { withFileTypes: true }).filter((entry) => entry.isDirectory());
  assert.ok(skillDirectories.length > 0, 'expected at least one packaged skill');

  for (const directory of skillDirectories) {
    const filePath = join(SKILLS_DIRECTORY, directory.name, 'SKILL.md');
    const label = relative(PRODUCT_ROOT, filePath);
    const content = readFileSync(filePath, 'utf8');
    const frontmatter = content.match(/^---\n([\s\S]*?)\n---(?:\n|$)/);
    assert.ok(frontmatter, `${label} must start with YAML frontmatter`);

    const fields = topLevelYamlValues(frontmatter[1], `${label} frontmatter`);
    assert.equal(unquote(fields.get('name') ?? ''), directory.name, `${label} name must match its directory`);
    assert.ok(unquote(fields.get('description') ?? '').trim(), `${label} must have a description`);
    assert.equal(fields.get('user-invocable'), 'true', `${label} user-invocable must be the literal true`);

    const contract = content.match(/## #contract\.output_channels\s*\n+```ya?ml\s*\n([\s\S]*?)\n```/i);
    assert.ok(contract, `${label} must have a YAML #contract.output_channels block`);
    const output = topLevelYamlValues(contract[1], `${label} output contract`);
    const genre = unquote(output.get('artifact_genre') ?? '');
    assert.ok(OUTPUT_CHANNELS.has(genre), `${label} has an invalid artifact_genre`);
    const expectedChannel = OUTPUT_CHANNELS.get(genre);
    const actualChannel = unquote(output.get('limitations_channel') ?? '');
    assert.ok(
      expectedChannel instanceof Set ? expectedChannel.has(actualChannel) : actualChannel === expectedChannel,
      `${label} limitations_channel must match its artifact_genre`,
    );
  }
});

const skillText = (id) => readFileSync(join(SKILLS_DIRECTORY, id, 'SKILL.md'), 'utf8');
const section = (text, heading) => {
  const start = text.indexOf(`\n${heading}\n`);
  assert.ok(start >= 0, `missing ${heading}`);
  const level = heading.match(/^#+/u)[0].length;
  const rest = text.slice(start + heading.length + 2);
  const end = rest.search(new RegExp(`^#{1,${level}} `, 'mu'));
  return end === -1 ? rest : rest.slice(0, end);
};

test('review-work plan review audits orchestration the way the plan check enforces it, and five entries open it', async () => {
  const { MATRIX_COLUMNS, ORCHESTRATION_PARTS, SINGLE_LANE_LINE } = await import('../.grok/skills/lit-plan/scripts/scaffold-plan.mjs');
  const text = skillText('review-work');
  for (const entry of ['review-plan <plan>', '/review-plan <plan>', 'lit review plan', 'lit plan review', 'lit 계획 리뷰']) {
    assert.ok(text.includes(`\`${entry}`), `review-work names the entry ${entry}`);
  }
  const checklist = section(text, '## Plan review checklist');
  assert.match(checklist, /^6\. Orchestration\b/mu, 'orchestration is the sixth audit');
  assert.equal((checklist.match(/^\d\. /gmu) ?? []).length, 6, 'six audits, numbered');
  for (const part of ORCHESTRATION_PARTS) assert.ok(checklist.includes(`### ${part}`), `the audit names the part ${part}`);
  for (const column of MATRIX_COLUMNS) assert.ok(checklist.includes(column), `the audit names the matrix column ${column}`);
  assert.ok(checklist.includes(SINGLE_LANE_LINE), 'a one-lane plan passes with the single-lane line');
  for (const executor of ['main session', 'spawn_subagent', 'workflow', 'lit-team', 'herdr pane', 'HERDR_ENV=1', 'the user']) assert.ok(checklist.includes(executor), `Grok Build executor ${executor}`);
  assert.match(checklist, /scaffold-plan\.mjs --check/u, 'the audit runs the same check the plan was written against');
  assert.match(checklist, /missing[^\n]*`ITERATE`/u, 'a missing part returns ITERATE');
  assert.match(section(text, '### Plan review'), /`PASS`[^\n]*`ITERATE`[^\n]*`FAIL`[^\n]*`BLOCKED:`/u, 'plan review can end ITERATE');

  const work = section(text, '### Work review');
  assert.match(work, /followed its plan/u);
  assert.match(work, /hand-back file/u);
  assert.match(work, /no lane committed/iu);
  assert.match(work, /courier row[^\n]*answered or carried forward with a date/u);
  assert.match(work, /taken over[^\n]*says so/u);

  const rule = readFileSync(join(PRODUCT_ROOT, '.grok', 'rules', '00-litgrok.md'), 'utf8');
  const reentry = rule.split('\n').find((line) => line.startsWith('- A named discipline'));
  assert.match(reentry, /`review-plan`/u, 'the re-entry line names review-plan');
  const aliases = section(rule, '## One-release invocation aliases');
  assert.match(aliases, /`review-plan <plan>`[^\n]*`lit plan review`[^\n]*`lit 계획 리뷰`[^\n]*plan review/u, 'the aliases section says the entries are no renamed skill');

  assert.match(section(skillText('lit-plan'), '## Output'), /second look first[^\n]*`review-plan plans\/<slug>\.md`/u, 'lit-plan offers the second look before the question');
});
