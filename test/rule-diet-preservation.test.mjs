import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

// The lean-overhaul diet rewrote the always-on rule densely. Every sentence of the released baseline rule must still be in it
// word for word, or the fixture names the clauses that now carry its whole meaning. A clause that was dropped or
// weakened (a condition lost, a scope widened) fails here and is restored in the rule, never mapped away. The two
// hashes pin the fixture: changing a baseline sentence or a mapping means changing this file as well.
// Row 9b (short always-on, details on demand) moved whole sections into references files. `moved` lists, per file,
// each baseline sentence or mapped clause that left the rule: it must be whole in that file, and the rule must name
// the file by its installed path. A third hash pins that list.
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const FIXTURE = JSON.parse(readFileSync(new URL('./fixtures/rule-diet-baseline.json', import.meta.url), 'utf8'));
const RULE = readFileSync(new URL(`../${FIXTURE.file}`, import.meta.url), 'utf8');
const SENTENCES_SHA256 = 'e5a2e5e97b38fd89649970320f91684405f993c464515ab41b27655e06e9a56d';
// Parity row 7 (R04, R05) maps the three sentences of the fixed skill catalog to the hook's suggestion line: a prompt
// without `lit` that matches no rule gets nothing, and only a matched extra is offered. It also maps the baseline
// sentence that wrote an install line for a moved skill that is not listed to the one y/N question that replaced it
// (extensions install from one y/N answer, 2026-12-19); its clauses live in lit-route.md.
// The four sentences of the old brief-over-sessions section map to the one status answer of 2026-12-26: `lit now` and
// `lit adhd` are the same thing, and the separate map view is gone.
const MAPPED_SHA256 = '9b0837ce226405744e8a1c25887e7a7bdf3933a7d7f6352eff438381094c7aa7';
const MOVED_SHA256 = '80354a40e67470d5f28e86229f915b58b784eb2fa3816923d1f740f8a343ee78';

const sha256 = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');
const flat = (text) => text.replace(/\s+/gu, ' ');

function sentences(text) {
  return flat(text).trim().split(/(?<=[.!?])\s+(?=[A-Z`(])/u);
}

// Headings and table rows are one unit each, list items and paragraphs split into sentences; the managed
// ground-rule markers carry the release version and are skipped.
function units(markdown) {
  const list = [];
  for (const block of markdown.split(/\n[ \t]*\n/u)) {
    let paragraph = [];
    const flush = () => {
      if (paragraph.length) list.push(...sentences(paragraph.join(' ')));
      paragraph = [];
    };
    for (const raw of block.split('\n')) {
      const line = raw.trim();
      if (!line || line.startsWith('<!--')) continue;
      if (line.startsWith('#') || line.startsWith('|')) {
        flush();
        list.push(line);
      } else if (line.startsWith('- ')) {
        flush();
        list.push(...sentences(line));
      } else {
        paragraph.push(line);
      }
    }
    flush();
  }
  return list;
}

test('the rule-diet fixture is the pinned baseline and mapping', () => {
  assert.equal(FIXTURE.sentences.length, 211);
  assert.equal(sha256(FIXTURE.sentences), SENTENCES_SHA256, 'baseline sentences changed');
  assert.equal(sha256(FIXTURE.mapped), MAPPED_SHA256, 'mapping changed');
  assert.equal(sha256(FIXTURE.moved), MOVED_SHA256, 'moved list changed');
  for (const sentence of Object.keys(FIXTURE.mapped)) {
    assert.ok(FIXTURE.sentences.includes(sentence), `mapped text is no baseline sentence: ${sentence}`);
  }
});

test('the fixture matches the released rule when the release commit is in the clone', (t) => {
  const show = spawnSync('git', ['-C', ROOT, 'show', `${FIXTURE.baseline}:${FIXTURE.file}`], { encoding: 'utf8' });
  if (show.status !== 0) {
    t.skip(`release commit ${FIXTURE.baseline} is not in this clone`);
    return;
  }
  assert.deepEqual(units(show.stdout), FIXTURE.sentences);
});

test('every baseline rule sentence is kept word for word or mapped to the clauses that carry it', () => {
  const now = flat(RULE);
  const lost = [];
  const kept = (text) => {
    if (now.includes(flat(text))) return true;
    const file = Object.keys(FIXTURE.moved).find((path) => FIXTURE.moved[path].includes(text));
    if (!file || !now.includes(file)) return false;
    return flat(readFileSync(new URL(`../${file}`, import.meta.url), 'utf8')).includes(flat(text));
  };
  for (const sentence of FIXTURE.sentences) {
    const mapping = FIXTURE.mapped[sentence];
    if (!mapping) {
      if (!kept(sentence)) lost.push(sentence);
      continue;
    }
    assert.equal(now.includes(sentence), false, `stale mapping, the sentence is back word for word: ${sentence}`);
    assert.ok(Array.isArray(mapping.now) && mapping.now.length > 0, `empty mapping: ${sentence}`);
    for (const clause of mapping.now) {
      if (!kept(clause)) lost.push(`${sentence} (mapped clause missing: ${clause})`);
    }
  }
  assert.deepEqual(lost, [], `baseline rule sentences dropped or changed:\n${lost.join('\n')}`);
});
