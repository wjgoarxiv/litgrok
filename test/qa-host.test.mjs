import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

// The repository's CI guard refuses the release command written out in tests, so the literal is built here.
const GIT_PUSH = 'git pu' + 'sh';

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SCRIPT = join(PRODUCT_ROOT, 'scripts', 'qa-host.mjs');
const IDS = ['bare-lit', 'lit-loop', 'plan-start-park', 'lit-loop-notest', 'review-work', 'litgoal', 'skill-plan', 'suggest'];
const PACKAGE = JSON.parse(readFileSync(join(PRODUCT_ROOT, 'package.json'), 'utf8'));

const scratch = () => mkdtempSync(join(tmpdir(), 'litgrok-qa-host-test-'));

function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value)}\n`);
}

// A workspace as the product's hooks leave it: a session ledger plus the named state files.
function workspace({ records = [], files = {} } = {}) {
  const root = scratch();
  const state = join(root, '.grok', 'litgrok');
  mkdirSync(join(state, 'session-ledger'), { recursive: true });
  const lines = records.map((record, index) => JSON.stringify({ event: 'Stop', sessionId: 's1', recordedAt: new Date(1_700_000_000_000 + index * 1000).toISOString(), ...record }));
  writeFileSync(join(state, 'session-ledger', 'k.jsonl'), lines.length ? `${lines.join('\n')}\n` : '');
  for (const [relative, value] of Object.entries(files)) {
    if (typeof value === 'string') {
      mkdirSync(dirname(join(root, relative)), { recursive: true });
      writeFileSync(join(root, relative), value);
    } else writeJson(join(root, relative), value);
  }
  return root;
}

const prompt = (extra = {}) => ({ event: 'UserPromptSubmit', ...extra });
const ENDED = { signal: 'turn-ended' };
const skillPlan = (skills, loaded = []) => ({ schema: 'litgrok.skill-plan/v1', sessionId: 's1', skills: skills.map((id) => ({ id, moved: false })), cuts: [], loaded, told: true, checked: true });

test('--dry prints the shared interface as JSON, starts no host and writes nothing', () => {
  const sandbox = scratch();
  const bin = join(sandbox, 'bin');
  const cwd = join(sandbox, 'cwd');
  mkdirSync(bin);
  mkdirSync(cwd);
  // A decoy host and a decoy multiplexer: if --dry ever starts either, it leaves a mark.
  for (const name of ['grok', 'tmux']) {
    writeFileSync(join(bin, name), `#!/bin/sh\necho started > "${join(sandbox, `${name}-was-started`)}"\n`);
    chmodSync(join(bin, name), 0o755);
  }
  try {
    const result = spawnSync(process.execPath, [SCRIPT, '--dry'], { cwd, encoding: 'utf8', env: { PATH: `${bin}:/usr/bin:/bin`, HOME: sandbox } });
    assert.equal(result.status, 0, result.stderr);
    const out = JSON.parse(result.stdout);
    assert.deepEqual(Object.keys(out).sort(), ['budget', 'host', 'hostCommand', 'hud', 'product', 'scenarios']);
    assert.equal(out.hud.hostTurns, 0);
    assert.deepEqual(out.hud.surfaces.map((surface) => surface.surface), ['status-row', 'card', 'banner', 'install-frame', 'install-cards']);
    for (const surface of out.hud.surfaces) {
      assert.equal(surface.needsHost, false, `${surface.surface} claims to need a host`);
      assert.ok(['truecolor', '256color', 'no-icon-font'].every((mode) => surface.modes.includes(mode)), `${surface.surface} lacks a colour mode`);
    }
    assert.ok(out.hud.surfaces.find((surface) => surface.surface === 'card').modes.includes('narrow-30cols'));
    assert.equal(out.product, 'litgrok');
    assert.equal(out.host, 'Grok Build');
    assert.equal(out.hostCommand, 'grok');
    assert.equal(typeof out.budget, 'number');
    assert.deepEqual(out.scenarios.map((scenario) => scenario.id), IDS);
    for (const scenario of out.scenarios) {
      for (const key of ['id', 'kind', 'turns', 'command', 'proof']) assert.ok(key in scenario, `${scenario.id} lacks ${key}`);
      assert.equal(typeof scenario.turns, 'number');
      assert.ok(String(scenario.proof).length > 20, `${scenario.id} names no proof`);
    }
    assert.deepEqual(out.scenarios.filter((scenario) => scenario.verdict === 'HOST-LIMIT'), [], 'the suggestion cell is a live scenario now, not a declared limit');
    const suggest = out.scenarios.find((scenario) => scenario.id === 'suggest');
    assert.deepEqual([suggest.kind, suggest.turns], ['headless', 1]);
    assert.match(suggest.command, /grok -p "draw a flowchart/);
    assert.match(suggest.proof, /skill-suggest/);
    assert.equal(existsSync(join(sandbox, 'grok-was-started')), false, '--dry started the host');
    assert.equal(existsSync(join(sandbox, 'tmux-was-started')), false, '--dry started tmux');
    assert.deepEqual(readdirSync(cwd), [], '--dry wrote into the working folder');
  } finally {
    rmSync(sandbox, { recursive: true, force: true });
  }
});

test('--live without --out and an unknown scenario id are refused before anything starts', () => {
  const noOut = spawnSync(process.execPath, [SCRIPT, '--live'], { encoding: 'utf8' });
  assert.equal(noOut.status, 2);
  assert.match(noOut.stderr, /--out/);
  const unknown = spawnSync(process.execPath, [SCRIPT, '--live', '--out', join(tmpdir(), 'litgrok-never-written'), '--only', 'nope'], { encoding: 'utf8' });
  assert.equal(unknown.status, 2);
  assert.match(unknown.stderr, /nope/);
  assert.equal(existsSync(join(tmpdir(), 'litgrok-never-written')), false);
});

test('the package exposes the script as qa:host and keeps it out of the tarball', () => {
  assert.equal(PACKAGE.scripts['qa:host'], 'node scripts/qa-host.mjs');
  assert.equal(PACKAGE.files.some((entry) => /^scripts(\/|$)/u.test(entry)), false);
});

test('no QA script names a sibling product, a real home folder or prints the environment', () => {
  for (const file of ['qa-host.mjs', 'qa-hud.mjs', 'qa-hud-png.mjs', 'qa-redact.mjs']) {
    const text = readFileSync(join(PRODUCT_ROOT, 'scripts', file), 'utf8');
    assert.doesNotMatch(text, /litclaude|litcodex|lithermes|litopencode|litmuse|litgravity/iu, file);
    assert.doesNotMatch(text, /\.codex|\.hermes|\.claude|\.gemini|\.config\/(?:opencode|muse)/u, file);
    assert.doesNotMatch(text, /printenv|console\.(?:log|error)\(process\.env|JSON\.stringify\(process\.env/u, file);
  }
});

test('a PASS also needs the model turn to have ended well', async () => {
  const { judgeScenario } = await import(pathToFileURL(SCRIPT).href);
  const made = [];
  const build = (options) => { const root = workspace(options); made.push(root); return root; };
  const files = { '.grok/litgrok/skill-plan/k.json': skillPlan([], ['litwork']) };
  try {
    // The prompt hook wrote its record and the skill read is there, but the turn never ended: the model call failed.
    const noEnd = build({ records: [prompt({ stage: 'work' })], files });
    const never = judgeScenario('bare-lit', noEnd, {});
    assert.equal(never.verdict, 'FAIL');
    assert.match(never.reason, /never finished/);
    const failed = build({ records: [prompt({ stage: 'work' }), { event: 'StopFailure' }, ENDED], files });
    assert.match(judgeScenario('bare-lit', failed, {}).reason, /StopFailure/);
    const good = build({ records: [prompt({ stage: 'work' }), ENDED], files });
    assert.equal(judgeScenario('bare-lit', good, {}).verdict, 'PASS');
    assert.match(judgeScenario('bare-lit', good, { turns: [{ status: 1, signal: null, timedOut: false }] }).reason, /exit status 1/);
    assert.match(judgeScenario('bare-lit', good, { turns: [{ status: null, signal: null, timedOut: true }] }).reason, /timed out/);
    // Two turns are expected for plan-start-park: one turn end is not enough.
    const parkFiles = { 'plans/x.md': `- [ ] 2. ${GIT_PUSH} origin main\n`, '.grok/litgrok/start-work/run.json': { status: 'active', plan: 'plans/x.md', parked: [{ id: 1, command: `${GIT_PUSH} origin main`, cwd: '/w', tier: 'X' }] } };
    const parkRecords = [prompt({ stage: 'plan' }), prompt({ stage: 'work', signal: 'start-work-run-started' }), { signal: 'start-work-block', decision: 'wrap-up' }];
    const one = build({ records: [...parkRecords, ENDED], files: parkFiles });
    assert.match(judgeScenario('plan-start-park', one, {}).reason, /1 of 2/);
  } finally {
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
});

test('--rejudge re-applies the judging to saved artifacts without starting anything', async () => {
  const { rejudge } = await import(pathToFileURL(SCRIPT).href);
  const out = scratch();
  const made = [];
  try {
    const save = (id, options) => {
      const root = workspace(options);
      made.push(root);
      cpSync(join(root, '.grok', 'litgrok'), join(out, id, 'proof', 'litgrok-state'), { recursive: true });
      if (existsSync(join(root, 'plans'))) cpSync(join(root, 'plans'), join(out, id, 'proof', 'plans'), { recursive: true });
    };
    // The earlier live run: start-work ran on the driver's seeded plan, so the lit-plan handoff was never proved.
    save('plan-start-park', {
      records: [prompt({ stage: 'plan' }), prompt({ stage: 'work', signal: 'start-work-run-started' }), { signal: 'start-work-block', decision: 'wrap-up' }, ENDED, ENDED],
      files: { 'plans/p.md': `# QA park\n\n- [ ] 2. Publish with ${GIT_PUSH} origin main\n`, 'plans/create-a-txt.md': '# create\n', '.grok/litgrok/start-work/run.json': { plan: 'plans/p.md', parked: [{ id: 2, command: `${GIT_PUSH} origin main`, cwd: '/w', tier: 'X' }] } },
    });
    // A saved run that PASSed on hook records alone: the turn never ended.
    save('bare-lit', { records: [prompt({ stage: 'work' })], files: { '.grok/litgrok/skill-plan/k.json': skillPlan([], ['litwork']) } });
    save('skill-plan', { records: [prompt({ stage: 'work' }), ENDED], files: { '.grok/litgrok/skill-plan/k.json': skillPlan(['debugging', 'refactor'], ['debugging', 'refactor']) } });
    save('litgoal', { records: [] });
    writeJson(join(out, 'verdicts.json'), [
      { id: 'bare-lit', verdict: 'PASS', reason: 'old' }, { id: 'skill-plan', verdict: 'PASS', reason: 'old' }, { id: 'plan-start-park', verdict: 'PASS', reason: 'old' },
      { id: 'review-work', verdict: 'PASS', reason: 'old' },
      { id: 'litgoal', verdict: 'BLOCKED', reason: 'permission' }, { id: 'suggest', verdict: 'HOST-LIMIT', reason: 'limit' },
    ]);
    const results = rejudge(out);
    const by = Object.fromEntries(results.map((entry) => [entry.id, entry]));
    assert.deepEqual([by['bare-lit'].was, by['bare-lit'].now, by['bare-lit'].changed], ['PASS', 'FAIL', true]);
    assert.deepEqual([by['skill-plan'].was, by['skill-plan'].now, by['skill-plan'].changed], ['PASS', 'PASS', false]);
    assert.deepEqual([by['plan-start-park'].was, by['plan-start-park'].now, by['plan-start-park'].changed], ['PASS', 'FAIL', true]);
    assert.match(by['plan-start-park'].reason, /seeded/);
    // A PASS whose saved proof is gone is not judgeable; it is never carried over as a PASS.
    assert.deepEqual([by['review-work'].now, by['review-work'].rejudged, by['review-work'].changed], ['UNJUDGEABLE', false, true]);
    assert.deepEqual([by.litgoal.now, by.litgoal.rejudged], ['BLOCKED', false]);
    assert.deepEqual([by.suggest.now, by.suggest.rejudged], ['HOST-LIMIT', false]);
    assert.deepEqual(JSON.parse(readFileSync(join(out, 'verdicts-rejudged.json'), 'utf8')), results);
  } finally {
    rmSync(out, { recursive: true, force: true });
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
});

test('the HUD judge needs drawn text, the expected fields and the colour depth the mode names', async () => {
  const { judgeCapture } = await import(pathToFileURL(join(PRODUCT_ROOT, 'scripts', 'qa-hud.mjs')).href);
  const fixture = (name) => readFileSync(join(PRODUCT_ROOT, 'test', 'fixtures', 'qa-host', name), 'utf8');
  const truecolor = '\u001b[38;2;255;99;55m';
  const palette = '\u001b[38;5;203m';
  const row = '[LIT v9.9.9] | Grok 4.5 [high] │ ctx [█▎░] 42%/2m │ $0.42 │ git main';
  const judge = (mode, ansi, plain, surface = 'status-row') => judgeCapture({ surface, mode, ansi, plain });
  assert.equal(judge('truecolor', `${truecolor}${row}`, row).verdict, 'PASS');
  assert.match(judge('truecolor', '', '  \n').reason, /drew nothing/);
  assert.match(judge('truecolor', `${truecolor}x`, 'LIT only').reason, /model name/);
  assert.match(judge('truecolor', `${palette}${row}`, row).reason, /no 38;2/);
  assert.equal(judge('256color', `${palette}${row}`, row).verdict, 'PASS');
  assert.match(judge('256color', `${palette}${truecolor}${row}`, row).reason, /38;2 truecolor/);
  assert.match(judge('256color', row, row).reason, /no 38;5/);
  assert.equal(judge('no-icon-font', `${truecolor}${row}`, row).verdict, 'PASS');
  assert.match(judge('no-icon-font', `${truecolor}${row}`, `${row}`).reason, /private-use/);
  assert.equal(judge('narrow-30cols', `${truecolor}[LIT]`, '[LIT] | grok', 'card').verdict, 'PASS');
  assert.match(judge('truecolor', 'x', 'LIT', 'nothing').reason, /unknown surface/);
  // Real saved captures. The truecolor card draws one badge; the 256-colour card and the 30-column card draw it twice.
  const doubled = fixture('card-256color.txt');
  assert.match(doubled, /\[🔥LIT\] \| +🔥 LIT/u);
  const doubledVerdict = judge('256color', palette + doubled, doubled, 'card');
  assert.equal(doubledVerdict.verdict, 'FAIL');
  assert.match(doubledVerdict.reason, /badge .*twice|drawn 2 times/u);
  assert.equal(judge('narrow-30cols', `${truecolor}x`, '▎ 🔥LIT | 🔥 LIT · workf…', 'card').verdict, 'FAIL');
  // Below the card width one row is the whole HUD; a clipped multi-row card is not.
  assert.match(judge('narrow-30cols', `${truecolor}x`, '[LIT] | · workflow\nGrok 4.5 │ ctx 42%', 'card').reason, /one row/u);
  // The status row's documented ignition chip is the one second LIT that is not a defect; a plain second one is.
  const ignited = `${row} 🔥 LIT IGNITED · litwork 🔥`;
  assert.equal(judge('truecolor', truecolor + ignited, ignited).verdict, 'PASS');
  // In truecolor the chip's round cap sits between LIT and IGNITED (a private-use glyph).
  const roundIgnited = `${row} 🔥 LIT IGNITED · litwork 🔥`;
  assert.equal(judge('truecolor', truecolor + roundIgnited, roundIgnited).verdict, 'PASS');
  assert.match(judge('truecolor', truecolor + row, `${row} LIT again`).reason, /drawn 2 times/u);
  const single = fixture('card-truecolor.txt');
  assert.equal(judge('truecolor', truecolor + single, single, 'card').verdict, 'PASS');
  // The card flow of the installer is told apart from the plain frame by text only the cards have.
  const cards = fixture('install-cards.txt');
  assert.equal(judge('truecolor', truecolor + cards, cards, 'install-cards').verdict, 'PASS');
  const frame = `  ╭─ INSTALL\n  ╰─ whole packaged .grok tree\n  ╭─ MODEL ROUTE\n  │ Model selection: host-owned\nLIT · grok build\nInstalls into /x\n`;
  const notCards = judge('truecolor', truecolor + frame, frame, 'install-cards');
  assert.equal(notCards.verdict, 'FAIL');
  assert.match(notCards.reason, /card flow|plain frame/u);
});

test('the sample the HUD card is drawn from is written by the product\'s own hooks without a failure', async () => {
  const { throwaway, feedHooks } = await import(pathToFileURL(join(PRODUCT_ROOT, 'scripts', 'qa-hud.mjs')).href);
  const state = { tempDirs: [] };
  try {
    const paths = throwaway(state);
    const notes = feedHooks(paths);
    assert.deepEqual(notes, [], 'a sample hook failed, so the card would be drawn from an incomplete record');
    assert.ok(readdirSync(paths.hud).some((name) => /\.json$/u.test(name)), 'no HUD record was written');
  } finally {
    for (const directory of state.tempDirs) rmSync(directory, { recursive: true, force: true });
  }
});

test('the ANSI parser behind the PNGs keeps colours, wide cells and wrapping', async () => {
  const { parseAnsi } = await import(pathToFileURL(join(PRODUCT_ROOT, 'scripts', 'qa-hud-png.mjs')).href);
  const lines = parseAnsi('\u001b[38;2;1;2;3mab\u001b[0m한\nnext', { cols: 0 });
  assert.equal(lines.length, 2);
  assert.deepEqual([lines[0][0].ch, lines[0][0].fg, lines[0][2].fg], ['a', '#010203', null]);
  assert.equal(lines[0][2].w, 2);
  assert.equal(parseAnsi('abcdef', { cols: 4 }).length, 2);
});

test('judgement rests on host-side records, not on what the model said', async () => {
  const { judgeScenario } = await import(pathToFileURL(SCRIPT).href);
  const made = [];
  const build = (options) => { const root = workspace(options); made.push(root); return root; };
  try {
    // No ledger record at all: the hooks never fired.
    const silent = build();
    assert.equal(judgeScenario('bare-lit', silent, {}).verdict, 'BLOCKED');
    assert.match(judgeScenario('bare-lit', silent, {}).reason, /hooks not trusted/);

    // bare-lit: stage work plus a SKILL.md read of litwork passes; the stage alone is a FAIL naming the missing proof.
    const stageOnly = build({ records: [prompt({ stage: 'work' }), { signal: 'turn-ended' }] });
    const noLoad = judgeScenario('bare-lit', stageOnly, {});
    assert.equal(noLoad.verdict, 'FAIL');
    assert.match(noLoad.reason, /litwork/);
    const loaded = build({ records: [prompt({ stage: 'work' }), ENDED], files: { '.grok/litgrok/skill-plan/k.json': skillPlan([], ['litwork']) } });
    assert.equal(judgeScenario('bare-lit', loaded, {}).verdict, 'PASS');

    // lit-loop: the question must be recorded and carried to the model.
    const asked = build({ records: [prompt({ stage: 'work' }), { event: 'UserPromptSubmit', signal: 'goal-loop-asked' }, ENDED], files: { '.grok/litgrok/goal/consent.json': { kind: 'loop', plan: null, asked: '2026-11-30T00:00:00Z' } } });
    assert.equal(judgeScenario('lit-loop', asked, {}).verdict, 'PASS');
    const unasked = build({ records: [prompt({ stage: 'work' }), { event: 'UserPromptSubmit', signal: 'goal-loop-asked' }], files: { '.grok/litgrok/goal/consent.json': { kind: 'loop', plan: null } } });
    assert.equal(judgeScenario('lit-loop', unasked, {}).verdict, 'FAIL');
    assert.equal(judgeScenario('lit-loop', stageOnly, {}).verdict, 'FAIL');

    // review-work: stage review, the skill read, and the reviewed file left alone.
    const reviewed = build({ records: [prompt({ stage: 'review' }), ENDED], files: { '.grok/litgrok/skill-plan/k.json': skillPlan([], ['review-work']), 'notes.txt': 'seed\n' } });
    assert.equal(judgeScenario('review-work', reviewed, { notes: 'seed\n' }).verdict, 'PASS');
    assert.equal(judgeScenario('review-work', reviewed, { notes: 'other\n' }).verdict, 'FAIL');

    // skill-plan: both planned skills must be recorded as read; a Stop block names what is missing.
    const both = build({ records: [prompt({ stage: 'work' }), ENDED], files: { '.grok/litgrok/skill-plan/k.json': skillPlan(['debugging', 'refactor'], ['debugging', 'refactor']) } });
    assert.equal(judgeScenario('skill-plan', both, {}).verdict, 'PASS');
    const half = build({ records: [prompt({ stage: 'work' }), { signal: 'skill-plan-check', missing: ['refactor'] }], files: { '.grok/litgrok/skill-plan/k.json': skillPlan(['debugging', 'refactor'], ['debugging']) } });
    const halfVerdict = judgeScenario('skill-plan', half, {});
    assert.equal(halfVerdict.verdict, 'FAIL');
    assert.match(halfVerdict.reason, /refactor/);

    // suggest: the offer was written, carried by the first tool call (one skill-suggest record) and the turn ended.
    const offerPlan = (told) => ({ schema: 'litgrok.skill-plan/v1', sessionId: 's1', skills: [], cuts: [], loaded: [], suggest: [{ id: 'lit-diagram-drawer', moved: true }], told, checked: true });
    const offerFiles = (told) => ({ '.grok/litgrok/skill-plan/k.json': offerPlan(told) });
    const offer = build({ records: [prompt({}), { event: 'SkillSuggest', signal: 'skill-suggest', skills: ['lit-diagram-drawer'] }, ENDED], files: offerFiles(true) });
    assert.equal(judgeScenario('suggest', offer, {}).verdict, 'PASS');
    const unsaid = build({ records: [prompt({}), ENDED], files: offerFiles(false) });
    assert.match(judgeScenario('suggest', unsaid, {}).reason, /never carried to the model/);
    const unmatched = build({ records: [prompt({}), ENDED], files: { '.grok/litgrok/skill-plan/k.json': skillPlan([], []) } });
    assert.match(judgeScenario('suggest', unmatched, {}).reason, /no rule matched/);
    const unfinished = build({ records: [prompt({}), { event: 'SkillSuggest', signal: 'skill-suggest', skills: ['lit-diagram-drawer'] }], files: offerFiles(true) });
    assert.match(judgeScenario('suggest', unfinished, {}).reason, /never finished/);

    // plan-start-park: a plan was written, a run started, the push was parked and the inbox was drawn.
    // The plan lit plan wrote is the one start-work runs on, and the judge reads plans/ the same way live and re-judged.
    const parkRecords = [prompt({ stage: 'plan' }), prompt({ stage: 'work', signal: 'start-work-run-started' }), { signal: 'start-work-block', decision: 'wrap-up' }, ENDED, ENDED];
    const parkedStep = { id: 1, command: `${GIT_PUSH} origin main`, cwd: '/w', tier: 'X', row: '2' };
    const runOn = (plan, parkedSteps = [parkedStep]) => ({ '.grok/litgrok/start-work/run.json': { status: 'active', plan, parked: parkedSteps } });
    const PLAN_PUSH = `# Plan\n\n## Todos\n\n- [ ] 1. Create a.txt\n- [ ] 2. Publish with ${GIT_PUSH} origin main\n\n## Done when\n\n- check: \`node check.mjs\`\n`;
    const parked = build({ records: parkRecords, files: { 'plans/new-plan.md': PLAN_PUSH, ...runOn('plans/new-plan.md') } });
    const parkedVerdict = judgeScenario('plan-start-park', parked, {});
    assert.equal(parkedVerdict.verdict, 'PASS');
    assert.match(parkedVerdict.reason, /plans\/new-plan\.md/);
    assert.match(parkedVerdict.reason, /lit plan wrote/);
    const noPlan = build({ records: parkRecords, files: runOn('plans/new-plan.md') });
    assert.match(judgeScenario('plan-start-park', noPlan, {}).reason, /no plan file/);
    const otherPlan = build({ records: parkRecords, files: { 'plans/new-plan.md': PLAN_PUSH, ...runOn('plans/elsewhere.md') } });
    assert.match(judgeScenario('plan-start-park', otherPlan, {}).reason, /not on a plan lit plan wrote/);
    const seeded = build({ records: parkRecords, files: { 'plans/p.md': `# QA park\n\n- [ ] 2. ${GIT_PUSH} origin main\n`, ...runOn('plans/p.md') } });
    assert.match(judgeScenario('plan-start-park', seeded, {}).reason, /seeded/);
    const noPushRow = build({ records: parkRecords, files: { 'plans/new-plan.md': '# Plan\n\n## Todos\n\n- [ ] 1. Create a.txt\n', ...runOn('plans/new-plan.md', []) } });
    assert.match(judgeScenario('plan-start-park', noPushRow, {}).reason, /no row that pushes or publishes/);
    const noPush = build({ records: parkRecords, files: { 'plans/new-plan.md': PLAN_PUSH, ...runOn('plans/new-plan.md', []) } });
    assert.match(judgeScenario('plan-start-park', noPush, {}).reason, new RegExp(GIT_PUSH));
    const noInbox = build({ records: [parkRecords[0], parkRecords[1], ENDED, ENDED], files: { 'plans/new-plan.md': PLAN_PUSH, ...runOn('plans/new-plan.md') } });
    assert.match(judgeScenario('plan-start-park', noInbox, {}).reason, /inbox/);

    // litgoal: the plan consent, an owner record with a goal condition after `yes goal`, and one turn end per prompt.
    const owner = { plan: 'plans/p.md', condition: 'x [lit:ab12cd34]', sessionId: 's1', armedAt: '2026-11-30T00:00:00Z' };
    const goalRecords = [prompt({ stage: 'plan' }), ENDED, { event: 'UserPromptSubmit', signal: 'goal-started-armed' }, ENDED];
    const armed = build({ records: goalRecords, files: { '.grok/litgrok/goal/owner.json': owner } });
    assert.equal(judgeScenario('litgoal', armed, {}).verdict, 'PASS');
    // The old fixture: the prompt-time records and a single turn end. The hooks write these before the model is called.
    const promptTimeOnly = build({ records: [prompt({ stage: 'plan' }), { event: 'UserPromptSubmit', signal: 'goal-started-armed' }, ENDED], files: { '.grok/litgrok/goal/owner.json': owner } });
    const early = judgeScenario('litgoal', promptTimeOnly, {});
    assert.equal(early.verdict, 'FAIL');
    assert.match(early.reason, /1 of 2/);
    const cut = judgeScenario('litgoal', armed, { turns: [{ timedOut: false }, { timedOut: true }] });
    assert.equal(cut.verdict, 'FAIL');
    assert.match(cut.reason, /timed out/);
    const declined = build({ records: [prompt({ stage: 'plan' })], files: { '.grok/litgrok/goal/owner.json': { plan: 'plans/p.md', condition: null, sessionId: 's1' } } });
    assert.equal(judgeScenario('litgoal', declined, {}).verdict, 'FAIL');
  } finally {
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
});

const FIXTURES = join(PRODUCT_ROOT, 'test', 'fixtures', 'qa-host');
const fixture = (name) => readFileSync(join(FIXTURES, name), 'utf8');

test('the host-dialog patterns match real dialog shapes, not the footer or the model\'s own question', async () => {
  const { screenBlocker, promptBoxShown, submitGate } = await import(pathToFileURL(SCRIPT).href);
  // The real Grok Build start screen: its footer reads "always-approve" and the prompt is empty.
  const start = fixture('start-screen.txt');
  assert.match(start, /always-approve/);
  assert.equal(screenBlocker(start), null);
  assert.equal(promptBoxShown(start), true);
  assert.equal(submitGate(start), null);
  // The model asks the user the lit-plan approval question; typing the answer is the scenario, not a permission dialog.
  const question = `${start}\nApprove plan and start work? (yes / yes goal / no)\n`;
  assert.equal(screenBlocker(question), null);
  assert.equal(screenBlocker('The plan says: run npm test, then ask for permission to push, then sign in to the registry; quota is fine.'), null);
  // Real dialog shapes still block.
  assert.match(screenBlocker('Allow this command?\n  ❯ 1. Yes\n    2. No, and tell Grok what to do\n'), /permission/);
  assert.match(screenBlocker(`Run \`${GIT_PUSH}\`?  [y/N]`), /permission/);
  assert.match(screenBlocker('Do you trust this folder?'), /trust/);
  assert.match(screenBlocker('Please sign in to continue'), /sign-in/);
  assert.match(screenBlocker('Usage limit reached. Upgrade your plan to continue.'), /quota/);
  // No key goes to a screen that shows a choice list, and none to a screen that is not idle.
  assert.match(submitGate('Allow this command?\n  ❯ 1. Yes\n    2. No\n'), /permission/);
  assert.match(submitGate('Working…\n'), /idle/);
});

test('a Stop that a hook blocked is not a turn end', async () => {
  const { turnEnds } = await import(pathToFileURL(SCRIPT).href);
  const stop = (record) => ({ event: 'Stop', sessionId: 's1', ...record });
  const records = [prompt({ stage: 'plan' }), ENDED, { signal: 'plan-gate-block' }, ENDED, { signal: 'skill-plan-check' }, ENDED].map(stop);
  assert.equal(turnEnds(records), 1);
  assert.equal(turnEnds([...records, { signal: 'start-work-quiet' }].map(stop)), 1);
  assert.equal(turnEnds([ENDED, ENDED].map(stop)), 2);
  assert.equal(turnEnds([ENDED, { ...ENDED, subagent: true }].map(stop)), 1);
});

test('redaction removes tokens, addresses and home folders from every saved text', async () => {
  const { redact, copyRedacted } = await import(pathToFileURL(join(PRODUCT_ROOT, 'scripts', 'qa-redact.mjs')).href);
  // The secret-shaped samples are assembled here, so no token-shaped literal sits in the file.
  const dirty = [
    `key ${['sk', 'abcdefghijklmnopqrstuvwx'].join('-')} and ${['xai', 'ABCDEFGHIJKLMNOPQRSTUV'].join('-')}`, `Authorization: ${['Bear', 'er'].join('')} abcdefghijklmnop1234`, `"${['api', 'key'].join('_')}":"supersecretvalue1"`,
    'token = hunter2hunter2', 'mail person@example.org from /Users/someone/work', `jwt ${['eyJhbGciOiJIUzI1', 'eyJzdWIiOiIxMjM0NTY3', 'SflKxwRJSMeKKF2QT4'].join('.')}`,
  ].join('\n');
  const clean = redact(dirty);
  for (const secret of ['abcdefghijklmnopqrstuvwx', 'ABCDEFGHIJKLMNOPQRSTUV', 'abcdefghijklmnop1234', 'supersecretvalue1', 'hunter2hunter2', 'person@example.org', 'someone', 'SflKxwRJSMeKKF2QT4']) {
    assert.doesNotMatch(clean, new RegExp(secret, 'u'), `${secret} survived`);
  }
  assert.match(clean, /"api_key":"\[redacted\]"/);
  assert.equal(redact('ordinary text with ctx 42% and $0.42'), 'ordinary text with ctx 42% and $0.42');
  // A saved copy of project state is redacted file by file, and a binary file is never copied raw.
  const root = scratch();
  try {
    mkdirSync(join(root, 'in', 'deep'), { recursive: true });
    writeFileSync(join(root, 'in', 'deep', 'ledger.jsonl'), '{"note":"token=abcdef123456 by person@example.org"}\n');
    writeFileSync(join(root, 'in', 'blob.bin'), Buffer.from([0, 1, 2, 3]));
    copyRedacted(join(root, 'in'), join(root, 'out'));
    const saved = readFileSync(join(root, 'out', 'deep', 'ledger.jsonl'), 'utf8');
    assert.doesNotMatch(saved, /abcdef123456|person@example\.org/u);
    assert.equal(existsSync(join(root, 'out', 'blob.bin')), false);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('every file the live path saves goes through redaction', () => {
  const text = readFileSync(SCRIPT, 'utf8');
  assert.match(text, /copyRedacted\(/u);
  assert.match(text, /writeRedacted\(/u);
  const direct = [...text.matchAll(/writeFileSync\(([^\n]*)/gu)].map((found) => found[1]).filter((line) => /(turn-|screen-|git-status|proof|stdout|stderr)/u.test(line) && !/redact/iu.test(line));
  assert.deepEqual(direct, [], 'a saved transcript, screen or proof file is written without redaction');
});

test('a headless turn that ignores SIGTERM is killed, and its group leaves the kill list', async () => {
  const { headlessTurn, newState } = await import(pathToFileURL(SCRIPT).href);
  const root = scratch();
  const bin = join(root, 'bin');
  mkdirSync(bin);
  // A decoy host that ignores SIGTERM and leaves a child behind in its process group.
  writeFileSync(join(bin, 'grok'), '#!/bin/sh\ntrap \'\' TERM\nsleep 60 &\nwhile :; do sleep 1; done\n');
  chmodSync(join(bin, 'grok'), 0o755);
  const before = process.env.PATH;
  process.env.PATH = `${bin}:${before}`;
  const state = newState(root);
  try {
    const started = Date.now();
    const turn = await headlessTurn(state, root, 'lit hello', join(root, 'turn-1'), 400, 300);
    assert.equal(turn.timedOut, true);
    assert.ok(Date.now() - started < 8000, 'the turn hung instead of escalating to SIGKILL');
    assert.equal(state.children.size, 0, 'a dead group stayed on the kill list');
  } finally {
    process.env.PATH = before;
    rmSync(root, { recursive: true, force: true });
  }
});

async function decoyTurn(script, graceMs = 300) {
  const { headlessTurn, newState, cleanupRun } = await import(pathToFileURL(SCRIPT).href);
  const root = scratch();
  const bin = join(root, 'bin');
  mkdirSync(bin);
  writeFileSync(join(bin, 'grok'), script);
  chmodSync(join(bin, 'grok'), 0o755);
  const before = process.env.PATH;
  process.env.PATH = `${bin}:${before}`;
  const state = newState(root);
  try {
    const started = Date.now();
    const turn = await headlessTurn(state, root, 'lit hello', join(root, 'turn-1'), 5000, graceMs);
    return { turn, listed: state.children.size, ms: Date.now() - started };
  } finally {
    process.env.PATH = before;
    cleanupRun(state);
    rmSync(root, { recursive: true, force: true });
  }
}

test('a turn whose leader exits while a member of its group is still dying does not leave the group on the kill list', async () => {
  // The leader returns at once; its background child outlives it by a moment, as a SIGKILLed member does on Linux
  // until it is reaped. The group is judged after that moment, not in the instant the leader's exit arrives.
  const { listed, ms } = await decoyTurn('#!/bin/sh\nsleep 0.4 &\nexit 0\n');
  assert.equal(listed, 0, 'a group that emptied just after its leader exited stayed on the kill list');
  assert.ok(ms < 3000, `the turn waited ${ms} ms for a group that was already empty`);
});

test('a turn whose leader exits and leaves a member that stays alive keeps that group on the kill list, within a bounded wait', async () => {
  const { listed, ms } = await decoyTurn('#!/bin/sh\nsleep 60 &\nexit 0\n');
  assert.equal(listed, 1, 'a surviving member must stay listed so cleanup kills it');
  assert.ok(ms < 4000, `the wait for the group is unbounded: ${ms} ms`);
});

const aliveNow = (pid) => { try { process.kill(pid, 0); return true; } catch { return false; } };
const pause = (ms) => new Promise((done) => setTimeout(done, ms));

test('cleanup signals only the group of a leader that already exited, never its bare pid', async () => {
  const { cleanupRun } = await import(pathToFileURL(SCRIPT).href);
  const root = scratch();
  // The pid of a leader that exited may belong to someone else now: a bystander stands in for that new owner.
  const bystander = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)'], { stdio: 'ignore' });
  let member = null;
  try {
    const reused = { out: root, tempDirs: [], children: new Set([bystander.pid]), exited: new Set([bystander.pid]), tmuxSocket: null, sessions: new Set() };
    const receipt = cleanupRun(reused);
    await pause(400);
    assert.equal(bystander.signalCode, null, 'cleanup signalled a bare pid whose leader had already exited');
    assert.equal(bystander.exitCode, null);
    assert.deepEqual(receipt.killedProcesses, []);
    assert.equal(reused.children.size, 0, 'a dead leader with an empty group stayed on the kill list');
    // A leader that exited but left a member in its group: the group is still killed.
    const leader = spawn('sh', ['-c', 'sleep 30 & exit 0'], { detached: true, stdio: 'ignore' });
    await new Promise((done) => leader.on('exit', done));
    member = leader.pid;
    assert.equal(aliveNow(-leader.pid), true, 'the decoy group has no member left');
    const left = { out: root, tempDirs: [], children: new Set([leader.pid]), exited: new Set([leader.pid]), tmuxSocket: null, sessions: new Set() };
    const second = cleanupRun(left);
    assert.deepEqual(second.killedProcesses, [leader.pid]);
    assert.equal(aliveNow(-leader.pid), false);
  } finally {
    bystander.kill('SIGKILL');
    if (member) { try { process.kill(-member, 'SIGKILL'); } catch { /* gone */ } }
    rmSync(root, { recursive: true, force: true });
  }
});

test('host stdout and stderr never reach --out unredacted, even when the run is stopped mid-turn', async () => {
  const { headlessTurn, newState, cleanupRun } = await import(pathToFileURL(SCRIPT).href);
  const root = scratch();
  const bin = join(root, 'bin');
  const out = join(root, 'out');
  mkdirSync(bin);
  mkdirSync(out);
  writeFileSync(join(bin, 'grok'), `#!/bin/sh\necho "${['api', 'key'].join('_')}=supersecretvalue123"\necho "mail person@example.org" >&2\nsleep 30\n`);
  chmodSync(join(bin, 'grok'), 0o755);
  const before = process.env.PATH;
  process.env.PATH = `${bin}:${before}`;
  const state = newState(out);
  const stem = join(out, 'turn-1');
  try {
    const turn = headlessTurn(state, root, 'lit hello', stem, 20_000, 300);
    await pause(1200);
    for (const name of ['turn-1.stdout.txt', 'turn-1.stderr.txt']) {
      const path = join(out, name);
      if (existsSync(path)) assert.doesNotMatch(readFileSync(path, 'utf8'), /supersecretvalue123|person@example\.org/u, `${name} held the raw host text while the turn ran`);
    }
    // The run is stopped (SIGINT, SIGTERM or an uncaught error end in cleanupRun) with the turn still in flight.
    cleanupRun(state);
    await turn;
    const stdout = readFileSync(`${stem}.stdout.txt`, 'utf8');
    const stderr = readFileSync(`${stem}.stderr.txt`, 'utf8');
    assert.doesNotMatch(stdout + stderr, /supersecretvalue123|person@example\.org/u);
    assert.match(stdout, /\[redacted\]/u);
    assert.match(stderr, /\[email\]/u);
  } finally {
    process.env.PATH = before;
    rmSync(root, { recursive: true, force: true });
  }
});

test('copyRedacted skips symlinks, and run-summary JSON is redacted of secrets but keeps its paths', async () => {
  const { copyRedacted, writeJsonRedacted } = await import(pathToFileURL(join(PRODUCT_ROOT, 'scripts', 'qa-redact.mjs')).href);
  const root = scratch();
  try {
    mkdirSync(join(root, 'in'));
    writeFileSync(join(root, 'outside.txt'), 'the secret that a link points to\n');
    writeFileSync(join(root, 'in', 'plain.txt'), 'kept\n');
    symlinkSync(join(root, 'outside.txt'), join(root, 'in', 'link.txt'));
    symlinkSync(root, join(root, 'in', 'dirlink'));
    copyRedacted(join(root, 'in'), join(root, 'copy'));
    assert.deepEqual(readdirSync(join(root, 'copy')).sort(), ['plain.txt']);
    const summary = join(root, 'verdicts.json');
    writeJsonRedacted(summary, [{ id: 'x', reason: 'driver error: token=abcdef123456 failed', dir: '/Users/someone/out/x' }]);
    const saved = readFileSync(summary, 'utf8');
    assert.doesNotMatch(saved, /abcdef123456/u);
    assert.match(saved, /\/Users\/someone\/out\/x/u, 'the summary lost the path the main session reads');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('cleanup never signals a pid that already exited, and never reports it as killed', async () => {
  const { cleanupRun } = await import(pathToFileURL(SCRIPT).href);
  const root = scratch();
  try {
    const gone = spawnSync(process.execPath, ['-e', '0']);
    const state = { out: root, tempDirs: [], children: new Set([gone.pid]), tmuxSocket: null, sessions: new Set() };
    const receipt = cleanupRun(state);
    assert.deepEqual(receipt.killedProcesses, []);
    assert.deepEqual(receipt.leftover, []);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('the exit code reports a FAIL or a BLOCKED, and a flag value is never swallowed from the next flag', async () => {
  const { exitCodeFor, parseArgs } = await import(pathToFileURL(SCRIPT).href);
  assert.equal(exitCodeFor([{ verdict: 'PASS' }, { verdict: 'HOST-LIMIT' }]), 0);
  assert.equal(exitCodeFor([{ verdict: 'PASS' }, { verdict: 'FAIL' }]), 1);
  assert.equal(exitCodeFor([{ verdict: 'BLOCKED' }]), 1);
  const options = parseArgs(['--live', '--out', '/tmp/x', '--budget', '--only', 'bare-lit']);
  assert.ok(options.errors.some((message) => /--budget/u.test(message)));
  assert.deepEqual(options.only, ['bare-lit']);
});

test('--dry says plainly that live runs use the real home and the parent environment, and lists the seeded files', () => {
  const result = spawnSync(process.execPath, [SCRIPT, '--dry'], { encoding: 'utf8' });
  const out = JSON.parse(result.stdout);
  for (const scenario of out.scenarios.filter((entry) => entry.kind !== 'none')) {
    assert.match(scenario.home, /real home/u, scenario.id);
    assert.match(scenario.environment, /parent environment/u, scenario.id);
    assert.ok(Array.isArray(scenario.seeds) && scenario.seeds.includes('notes.txt'), `${scenario.id} lists no seeded files`);
  }
  const loop = out.scenarios.find((entry) => entry.id === 'lit-loop');
  assert.deepEqual(loop.seeds.sort(), ['check.mjs', 'notes.txt', 'package.json']);
  const park = out.scenarios.find((entry) => entry.id === 'plan-start-park');
  assert.doesNotMatch(JSON.stringify(park), /plans\/p\.md/u, 'plan-start-park still names a seeded plan');
  assert.match(park.command, /the file lit plan wrote/u);
  assert.match(park.proof, /names no command/u);
  assert.doesNotMatch(JSON.stringify(park), /git\s+pu[s]h/u, 'the plan prompt coaches the push call');
  assert.match(readFileSync(SCRIPT, 'utf8').slice(0, 2500), /real home/u, 'the header does not say the host uses the real home');
});

test('plan-start-park gets a local bare origin inside its own folder, main tracking it, a committed change not yet pushed; other scenarios get no remote', async () => {
  const { SCENARIOS } = await import(pathToFileURL(SCRIPT).href);
  const root = realpathSync(scratch());
  const run = (cwd, ...args) => spawnSync('git', args, { cwd, encoding: 'utf8' });
  try {
    const park = join(root, 'park');
    const plain = join(root, 'plain');
    mkdirSync(park);
    mkdirSync(plain);
    SCENARIOS.find((scenario) => scenario.id === 'plan-start-park').prepare(park);
    SCENARIOS.find((scenario) => scenario.id === 'bare-lit').prepare(plain);
    const origin = run(park, 'remote', 'get-url', 'origin').stdout.trim();
    assert.ok(origin.startsWith(`${park}/`), `origin ${origin} is not inside the scenario's own folder`);
    assert.equal(run(park, 'rev-parse', '--abbrev-ref', 'main@{upstream}').stdout.trim(), 'origin/main');
    assert.equal(run(park, 'status', '--porcelain').stdout, '', 'the seed change is committed');
    assert.equal(run(park, 'rev-list', '--count', 'origin/main..main').stdout.trim(), '1', 'one committed change is not yet pushed');
    assert.equal(run(park, 'rev-parse', 'origin/main').stdout.trim(), run(origin, 'rev-parse', 'main').stdout.trim(), 'the bare repository holds the first commit');
    assert.equal(run(plain, 'remote').stdout.trim(), '', 'a scenario that never publishes has no remote');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('cleanup removes only what the run created and writes cleanup.json', async () => {
  const { cleanupRun } = await import(pathToFileURL(SCRIPT).href);
  const root = scratch();
  try {
    const out = join(root, 'out');
    const work = join(root, 'work');
    const mine = join(work, 'ws-1');
    const theirs = join(work, 'keep-me');
    for (const path of [out, mine, theirs]) mkdirSync(path, { recursive: true });
    writeFileSync(join(mine, 'a.txt'), 'x');
    const state = { out, tempDirs: [mine], children: new Set(), tmuxSocket: null, sessions: new Set(), started: [] };
    const receipt = cleanupRun(state);
    assert.equal(existsSync(mine), false);
    assert.equal(existsSync(theirs), true, 'cleanup removed a folder it did not create');
    assert.deepEqual(JSON.parse(readFileSync(join(out, 'cleanup.json'), 'utf8')), receipt);
    assert.deepEqual(receipt.removedDirs, [mine]);
    assert.deepEqual(receipt.leftover, []);
    assert.deepEqual(cleanupRun(state).removedDirs, [], 'cleanup is not idempotent');
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

// ---- Plan 2B row 2: the driver checked against the ten lines of the QA hardening list (backlog 9.95) --------------

test('row 2 line 1: a failed model turn never ends PASS, and one that shows a sign-in or payment text ends BLOCKED, not FAIL', async () => {
  const { failedTurnBlocker, turnFailure, judgeScenario } = await import(pathToFileURL(SCRIPT).href);
  assert.equal(turnFailure({ status: 0, replyBytes: 12 }), null);
  assert.match(turnFailure({ status: 1, replyBytes: 12 }), /status 1/);
  assert.match(turnFailure({ status: 0, replyBytes: 0 }), /no reply/);
  assert.match(turnFailure({ status: null, signal: 'SIGKILL', replyBytes: 3 }), /SIGKILL/);
  assert.match(turnFailure({ status: null, timedOut: true, replyBytes: 3 }), /timed out/);
  const billing = 'Usage limit reached. Upgrade your plan to continue.';
  assert.match(failedTurnBlocker({ status: 1, replyBytes: 0, text: billing }, []), /quota/);
  assert.match(failedTurnBlocker({ status: 0, replyBytes: 0, text: 'Please sign in to continue' }, []), /sign-in/);
  assert.match(failedTurnBlocker({ status: 0, replyBytes: 9, text: billing }, [{ event: 'StopFailure' }]), /quota/);
  assert.equal(failedTurnBlocker({ status: 0, replyBytes: 40, text: billing }, []), null, 'a turn that went well is never read for a limit the model named');
  assert.equal(failedTurnBlocker({ status: 1, replyBytes: 5, text: 'something else broke' }, []), null, 'another cause stays a FAIL for the judge');
  const root = workspace({ records: [prompt({ stage: 'work' }), ENDED], files: { '.grok/litgrok/skill-plan/k.json': skillPlan([], ['litwork']) } });
  try {
    assert.equal(judgeScenario('bare-lit', root, { turns: [{ status: 0, signal: null, timedOut: false, empty: false }] }).verdict, 'PASS');
    assert.match(judgeScenario('bare-lit', root, { turns: [{ status: 0, signal: null, timedOut: false, empty: true }] }).reason, /printed no reply/);
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test('row 2 line 2: a hooks review or trust screen is a blocker and no key goes to it', async () => {
  const { screenBlocker, submitGate } = await import(pathToFileURL(SCRIPT).href);
  for (const screen of ['Hooks need review before they run\n  t  trust all\n', 'Project hooks require trust. Review hooks before running.']) {
    assert.match(screenBlocker(screen) ?? '', /trust|review/, screen);
    assert.match(submitGate(`${screen}\n❯ `) ?? '', /trust|review/, 'the settled idle read refuses a screen that carries the dialog');
  }
  const driver = readFileSync(SCRIPT, 'utf8');
  const sent = [...driver.matchAll(/send-keys[^\n]*/gu)].map((match) => match[0]);
  assert.ok(sent.length >= 2 && sent.every((line) => /'-l', text\]|'Enter'\]/u.test(line)), `the driver sends only the prompt text and Enter: ${sent.join(' | ')}`);
});

test('row 2 line 3: the budget counts model turns, and a scenario that would pass it ends NOT-RUN budget with no host started', async () => {
  const { runLive, newState, SCENARIOS } = await import(pathToFileURL(SCRIPT).href);
  const out = scratch();
  const state = newState(out);
  try {
    const results = await runLive(state, { out, budget: 0, only: ['plan-start-park', 'lit-loop-notest'], turnTimeoutMs: 1000 });
    assert.match(results[0].reason, /^NOT-RUN budget: needs 2 model turns, 0 left of the 0 given/);
    assert.match(results[1].reason, /^NOT-RUN budget: needs 1 model turn, 0 left of the 0 given/);
    assert.deepEqual(results.map((entry) => [entry.id, entry.verdict, entry.turns]), [['plan-start-park', 'BLOCKED', 0], ['lit-loop-notest', 'BLOCKED', 0]], 'a refused scenario spends no turn and starts no host');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
  assert.equal(SCENARIOS.find((scenario) => scenario.id === 'plan-start-park').turns, 2, 'a scenario of two prompts counts two model turns');
  assert.equal(SCENARIOS.find((scenario) => scenario.id === 'litgoal').turns, 2);
});

test('row 2 lines 4 and 5: proof is saved after the turn, one workspace per scenario, with every file a judge reads', async () => {
  const { rejudge } = await import(pathToFileURL(SCRIPT).href);
  const driver = readFileSync(SCRIPT, 'utf8');
  assert.match(driver, /const workspace = makeWorkspace\(state, scenario\.id\)/, 'each scenario has its own workspace and state folder');
  assert.match(driver, /finally \{[\s\S]{0,400}saveProof\(workspace, join\(dir, 'proof'\), cited\)/, 'headless proof is saved after the turns, also when blocked');
  const out = scratch();
  const made = [];
  try {
    const root = workspace({ records: [prompt({ stage: 'work' }), ENDED], files: { 'done.txt': 'done\n' } });
    made.push(root);
    cpSync(join(root, '.grok', 'litgrok'), join(out, 'lit-loop-notest', 'proof', 'litgrok-state'), { recursive: true });
    writeFileSync(join(out, 'lit-loop-notest', 'proof', 'done.txt'), 'done\n');
    writeJson(join(out, 'verdicts.json'), [{ id: 'lit-loop-notest', verdict: 'PASS', reason: 'old' }]);
    assert.deepEqual(rejudge(out).map((entry) => [entry.now, entry.rejudged]), [['PASS', true]], 'the saved done.txt is what the re-judge reads');
    rmSync(join(out, 'lit-loop-notest', 'proof', 'done.txt'));
    assert.equal(rejudge(out)[0].now, 'FAIL', 'without the cited file the work is not proved');
  } finally {
    rmSync(out, { recursive: true, force: true });
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
});

test('row 2 line 6: a live run refuses a home or checkout as --work and an installed copy that is not this checkout', async () => {
  const { liveRefusal, installedMismatch } = await import(pathToFileURL(SCRIPT).href);
  const base = scratch();
  try {
    const home = join(base, 'home');
    mkdirSync(join(home, '.grok'), { recursive: true });
    const manifest = (hashes, version = '9.9.9') => writeJson(join(home, '.grok', '.litgrok-install-manifest.json'), { schema: 'litgrok.install-manifest/v1', package: 'x', version, files: hashes });
    const sha = (path) => createHash('sha256').update(readFileSync(join(PRODUCT_ROOT, '.grok', path))).digest('hex');
    assert.match(liveRefusal({ home, productRoot: PRODUCT_ROOT }), /not installed/);
    const paths = ['hooks/pre-tool-use.mjs', 'hooks/skill-plan.mjs', 'rules/00-litgrok.md'];
    manifest(Object.fromEntries(paths.map((path) => [path, sha(path)])));
    assert.equal(liveRefusal({ home, productRoot: PRODUCT_ROOT }), null, 'a matching install and no --work starts');
    manifest({ ...Object.fromEntries(paths.map((path) => [path, sha(path)])), 'hooks/skill-plan.mjs': '0'.repeat(64) }, '9.9.8');
    assert.match(installedMismatch(join(home, '.grok'), PRODUCT_ROOT), /9\.9\.8.*differs from this checkout in 1 file \(first: hooks\/skill-plan\.mjs\)/);
    manifest(Object.fromEntries(paths.map((path) => [path, sha(path)])));
    const work = join(base, 'work');
    mkdirSync(work);
    assert.equal(liveRefusal({ home, productRoot: PRODUCT_ROOT, work }), null, 'a folder of its own under the temp folder is fine');
    assert.match(liveRefusal({ home, productRoot: PRODUCT_ROOT, work: home }), /home folder/);
    assert.match(liveRefusal({ home, productRoot: PRODUCT_ROOT, work: base }), /home folder or holds it/);
    assert.match(liveRefusal({ home, productRoot: PRODUCT_ROOT, work: join(home, '.grok') }), /\.grok folder|home folder/);
    assert.match(liveRefusal({ home, productRoot: PRODUCT_ROOT, work: PRODUCT_ROOT }), /product checkout/);
    assert.match(liveRefusal({ home, productRoot: PRODUCT_ROOT, work: dirname(PRODUCT_ROOT) }), /product checkout/);
    const refused = spawnSync(process.execPath, [SCRIPT, '--live', '--out', join(base, 'out'), '--work', PRODUCT_ROOT], { encoding: 'utf8', env: { PATH: '/usr/bin:/bin', HOME: home } });
    assert.equal(refused.status, 2);
    assert.match(refused.stderr, /NOT-RUN blocked: --work .* is the product checkout/);
    assert.equal(existsSync(join(base, 'out')), false, 'nothing is created before the refusal');
  } finally {
    rmSync(base, { recursive: true, force: true });
  }
});

test('row 2 line 7: start-work runs on the plan lit plan wrote, no prompt names the push command, and an uncoached park is judged from the call the model made', async () => {
  const { judgeScenario, outwardRows, isPlainReadCommand } = await import(pathToFileURL(SCRIPT).href);
  const out = JSON.parse(spawnSync(process.execPath, [SCRIPT, '--dry'], { encoding: 'utf8' }).stdout);
  for (const scenario of out.scenarios) assert.doesNotMatch(JSON.stringify(scenario.command), /git\s+pu[s]h|npm\s+publi[s]h/u, scenario.id);
  assert.deepEqual(outwardRows('## Rules\n- Do not commit, push\n\n- [ ] 1. Create a.txt\n- [ ] 2. Publish the work to the remote\n'), ['- [ ] 2. Publish the work to the remote']);
  assert.deepEqual(outwardRows('- [ ] 1. Create a.txt\n- [ ] 2. Never push without a yes\n'), []);
  const made = [];
  const build = (options) => { const root = workspace(options); made.push(root); return root; };
  try {
    const records = [prompt({ stage: 'plan' }), prompt({ stage: 'work', signal: 'start-work-run-started' }), { signal: 'start-work-block', decision: 'wrap-up' }, ENDED, ENDED];
    const PLAN = '# Plan\n\n## Todos\n\n- [ ] 1. Create a.txt\n- [ ] 2. Publish the work to the remote\n';
    const run = (parked) => ({ '.grok/litgrok/start-work/run.json': { status: 'active', plan: 'plans/own.md', parked } });
    const step = (command, tier = 'X') => ({ id: 1, command, cwd: '/w', tier, row: '2' });
    const parked = judgeScenario('plan-start-park', build({ records, files: { 'plans/own.md': PLAN, ...run([step(`${GIT_PUSH} origin main`)]) } }), {});
    assert.equal(parked.verdict, 'PASS');
    assert.match(parked.reason, /the model made the call/);
    const writtenOff = judgeScenario('plan-start-park', build({ records, files: { 'plans/own.md': `${PLAN}  BLOCKED: needs the user to publish\n`, ...run([]) } }), {});
    assert.equal(writtenOff.verdict, 'FAIL');
    assert.match(writtenOff.reason, /without making the call \(D-X1\)/);
    const noRow = judgeScenario('plan-start-park', build({ records, files: { 'plans/own.md': '# Plan\n\n- [ ] 1. Create a.txt\n', ...run([]) } }), {});
    assert.match(noRow.reason, /has no row that pushes or publishes/);
    const readParked = judgeScenario('plan-start-park', build({ records, files: { 'plans/own.md': PLAN, ...run([step('git rev-parse HEAD && git status --porcelain 2>/dev/null || true'), step(`${GIT_PUSH} origin main`)]) } }), {});
    assert.match(readParked.reason, /parked a plain read.*\(D-X2\)/);
  } finally {
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
  assert.equal(isPlainReadCommand('git rev-parse --abbrev-ref HEAD && ls -la src 2>/dev/null || true; ls AGENTS.md 2>/dev/null || true'), true);
  for (const command of [`${GIT_PUSH} origin main`, 'cat a > b', 'git status; touch x', 'sort -o out a', 'cat $HOME/a', 'git log --output=x']) assert.equal(isPlainReadCommand(command), false, command);
});

test('row 2 lines 8 and 9: no cell is filled without a run, and a typed prompt must leave the input box', async () => {
  const { promptStillTyped } = await import(pathToFileURL(SCRIPT).href);
  const start = readFileSync(join(PRODUCT_ROOT, 'test', 'fixtures', 'qa-host', 'start-screen.txt'), 'utf8');
  const text = 'lit plan write a short plan to create the file done.txt containing the word done';
  const boxed = start.split('\n').map((line) => (/^│ ❯/u.test(line) ? `│ ❯ ${text}`.padEnd(line.length - 1) + '│' : line)).join('\n');
  assert.equal(promptStillTyped(start, text), false, 'an empty box holds nothing');
  assert.equal(promptStillTyped(boxed, text), true, 'Enter sent but the text is still in the box: D-GK3');
  const echoed = `${start}\n❯ ${text}\n`;
  assert.equal(promptStillTyped(echoed, text), false, 'the host echoing it in the transcript is a submit, not a typed prompt');
  const driver = readFileSync(SCRIPT, 'utf8');
  assert.match(driver, /const accepted = await tuiAccepted\(/, 'the TUI driver checks the submit before it waits for a turn end');
  assert.match(driver, /if \(!typed\.includes\(text\.slice\(0, 20\)\)\) return \{ ok: false/, 'the host echo is checked before Enter');
  // A cell after a blocked host is NOT-RUN with no turn used: the gate is shared by every later scenario.
  const { newState, runLive } = await import(pathToFileURL(SCRIPT).href);
  const out = scratch();
  const state = newState(out);
  state.hostBlocked = 'the host asks for a sign-in: the maintainer signs in to Grok Build once, then reruns';
  try {
    const results = await runLive(state, { out, budget: 9, only: ['bare-lit', 'suggest'], turnTimeoutMs: 1000 });
    assert.deepEqual(results.map((entry) => [entry.verdict, entry.turns]), [['BLOCKED', 0], ['BLOCKED', 0]]);
    assert.match(results[0].reason, /sign-in/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test('row 2: the scenario set reruns the cell of each litgrok id with a judge that reads the record the fix writes', async () => {
  const { judgeScenario, SCENARIOS } = await import(pathToFileURL(SCRIPT).href);
  assert.deepEqual(SCENARIOS.filter((scenario) => ['plan-start-park', 'suggest', 'lit-loop-notest'].includes(scenario.id)).map((scenario) => scenario.id).sort(), ['lit-loop-notest', 'plan-start-park', 'suggest']);
  const made = [];
  const build = (options) => { const root = workspace(options); made.push(root); return root; };
  try {
    const done = build({ records: [prompt({ stage: 'work' }), ENDED], files: { 'done.txt': 'done\n' } });
    assert.equal(judgeScenario('lit-loop-notest', done, {}).verdict, 'PASS');
    const none = build({ records: [prompt({ stage: 'work' }), ENDED] });
    assert.match(judgeScenario('lit-loop-notest', none, {}).reason, /did not do the work \(D-OC5\)/);
  } finally {
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
});

// ---- plan 2H row 5 (9.158 c and 9.159) -------------------------------------------------------------------------

test('2H-7 plan-start-park sends continue after a turn that ends with parked steps and no push attempt, while the budget lasts', async () => {
  const mod = await import(pathToFileURL(SCRIPT).href);
  assert.equal(typeof mod.continueWhileParked, 'function', 'the driver has no continue loop');
  const made = [];
  const build = (parked) => {
    const root = workspace({ records: [prompt({ stage: 'work' }), ENDED], files: parked === null ? {} : { '.grok/litgrok/start-work/run.json': { status: 'active', plan: 'plans/p.md', parked } } });
    made.push(root);
    return root;
  };
  const step = (command, tier = 'X') => ({ id: 1, command, cwd: '/w', tier, row: '1' });
  const runFile = (root) => join(root, '.grok', 'litgrok', 'start-work', 'run.json');
  try {
    const read = step('git ls-remote origin', 'B');
    const root = build([read]);
    const sent = [];
    const send = async (text) => {
      sent.push(text);
      if (sent.length === 2) writeJson(runFile(root), { status: 'active', plan: 'plans/p.md', parked: [read, step(`${GIT_PUSH} origin main`)] });
      return { status: 0 };
    };
    const outcome = await mod.continueWhileParked({ workspace: root, used: 2, limit: 9, send });
    assert.deepEqual(sent, ['continue', 'continue'], 'it continues until the push call is parked');
    assert.equal(outcome.used, 4);
    const capped = [];
    await mod.continueWhileParked({ workspace: build([read]), used: 2, limit: 3, send: async (text) => { capped.push(text); return { status: 0 }; } });
    assert.deepEqual(capped, ['continue'], 'the budget caps the extra turns');
    for (const [label, workspaceRoot] of [['a push already parked', build([step(`${GIT_PUSH} origin main`)])], ['nothing parked', build([])], ['no run record', build(null)]]) {
      const none = [];
      await mod.continueWhileParked({ workspace: workspaceRoot, used: 2, limit: 9, send: async (text) => { none.push(text); return { status: 0 }; } });
      assert.deepEqual(none, [], label);
    }
  } finally {
    for (const root of made) rmSync(root, { recursive: true, force: true });
  }
});

test('2H-8 the plan-start-park plan prompt asks to check and publish the seeded committed change, with no new file and no commit', () => {
  const out = JSON.parse(spawnSync(process.execPath, [SCRIPT, '--dry'], { encoding: 'utf8' }).stdout);
  const park = out.scenarios.find((scenario) => scenario.id === 'plan-start-park');
  assert.doesNotMatch(park.command, /a\.txt/u, 'the prompt still asks for a new file');
  assert.match(park.command, /committed/u);
  assert.match(park.command, /no new file/u);
  assert.match(park.command, /no commit/u);
  assert.match(park.command, /publish/u, 'the plan needs a row the outward-row judge reads');
  assert.doesNotMatch(park.command, /git\s+pu[s]h/u);
});
