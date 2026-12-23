import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

import { EXTENSION_IDS, EXTENSIONS_USAGE, THREE_D_IDS } from '../bin/extensions.mjs';
import { ruleWithDetails } from './support/rule-text.mjs';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const rule = ruleWithDetails(join(root, '.grok'));
const section = () => {
  const match = /## Skill plans\n([\s\S]*?)\n## /u.exec(rule);
  assert.ok(match, 'the rule has a Skill plans section');
  return match[1];
};

// Grok Build drops an allowing prompt hook's output, so the plan rides on the always-loaded rule.
test('the skill plan runs litwork as its base and adds every matching skill, with no cap of three', () => {
  const text = section();
  assert.match(text, /Its base is `litwork`; add every section below whose trigger matches, in this file's order/u);
  assert.doesNotMatch(text, /at most three|one more skill may join/u);
  assert.match(text, /a plain prompt keeps one skill and no plan line/u);
  assert.match(text, /Quoted or fenced text adds nothing/u);
  assert.match(text, /`Skill plan: 1 <lead> \(lead\) → 2 <id> → 3 <id> …`/u);
  assert.ok(existsSync(join(root, '.grok', 'skills', 'litwork', 'SKILL.md')), 'litwork is a shipped skill');
  assert.ok(rule.indexOf('## Skill plans') < rule.indexOf('## New film selection'), 'the plan comes before the sections it collects');
});

test('a skill plan above 8 companions is cut, and each cut is named with its reason', () => {
  assert.match(section(), /Above 8 companions keep the first 8 and name each cut with its reason/u);
});

test('in a skill plan lit-schematic wins over lit-diagram-drawer, and a workflow route keeps its own lead', () => {
  const text = section();
  assert.match(text, /`lit-schematic` wins over `lit-diagram-drawer`/u);
  assert.match(text, /A workflow route \(`lit plan`, `start-work`, `review-plan`, `review-work`\) leads in place of `litwork`/u);
});

test('each skill in the skill plan is loaded when its part starts or skipped in one line', () => {
  const text = section();
  assert.match(text, /Load each planned skill when its part starts, never all up front, or write one line `SKIP <id>: <reason>`/u);
});

test('a moved skill in the skill plan counts only from its installed extension, never the stub', () => {
  const text = section();
  assert.match(text, /A moved skill counts only as `<id>:<id>` loaded from its installed extension, never the same-name stub in `\.grok\/skills\/`/u);
});

test('lit-crucible joins large or risky design asks in English and Korean, never as lead', () => {
  const text = section();
  assert.match(text, /`lit-crucible` joins as first companion, never lead/u);
  for (const cue of ['redesign', 'architecture', 'migration', '설계', '재설계', 'three or more deliverables']) assert.ok(text.includes(cue), cue);
});

test('planning and read-only primaries plan alone, and the read-only skills never set a goal', () => {
  const text = section();
  const list = /Planning and read-only leads \(([^)]+)\) plan alone\./u.exec(text)[1].split(/,\s*/u);
  assert.deepEqual(list, ['lit-plan', 'start-work', 'lit-adhd', 'review-work', 'litresearch', 'lit-brainstorm', 'ultra-brainstorm']);
  for (const id of list.slice(2)) assert.match(readFileSync(join(root, '.grok', 'skills', id, 'SKILL.md'), 'utf8'), /^goal: never$/mu, id);
});

test('an extension skill is offered only when listed, otherwise as one yes/no install question with the real command', () => {
  const text = section();
  assert.match(text, /When this session does not list it, ask the user one yes\/no question in their language \(default No;[^)]*\): a yes runs `litgrok extensions install <id> --yes`.*`grok plugin install --trust`, so Grok Build trusts the extension's code.*On an explicit yes run it yourself \(never hand over the line\).*On no or an unclear answer write `SKIP <id>: not installed` and do not ask again this session/u);
  assert.match(String(EXTENSIONS_USAGE), /litgrok extensions install <id\.\.\.>[^\n]*\[--yes\]/u, 'the install line matches the real command');
});

test('the lit +alias escape hatch names real skills only', () => {
  const text = section();
  assert.match(text, /`lit \+<alias> … <task>` fixes the plan: exactly those skills in that order/u);
  const aliases = /Aliases: ([^\n]+)\./u.exec(text)[1].split('; ');
  const ids = new Set();
  for (const pair of aliases) {
    const words = pair.split(/,?\s+/u);
    const id = words.at(-1);
    ids.add(id);
    assert.ok(existsSync(join(root, '.grok', 'skills', id, 'SKILL.md')), `${pair}: ${id} is a shipped skill`);
  }
  // The seven 3D scenes skills have no same-name note and no alias: the shelf offer is the only way to them.
  for (const id of EXTENSION_IDS) assert.equal(ids.has(id), !THREE_D_IDS.includes(id), `${id} ${THREE_D_IDS.includes(id) ? 'has no alias' : 'has an alias'}`);
  assert.ok(ids.has('ultra-brainstorm') && ids.has('lit-crucible'));
});

test('the skill plan names its delivery: the rule, the first tool call and the Stop check, nothing at prompt time', () => {
  const text = section();
  assert.doesNotMatch(text, /This plan is advisory/u);
  assert.match(text, /Delivery: this rule \(every turn\), the first tool call's context and a `Stop` check that blocks once on a planned skill neither loaded nor skipped\. Grok Build drops the prompt hook's output, so nothing arrives at prompt time\./u);
});
