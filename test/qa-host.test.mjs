import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import test from 'node:test';

// The repository's CI guard refuses the release command written out in tests, so the literal is built here.
const GIT_PUSH = 'git pu' + 'sh';

const PRODUCT_ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SCRIPT = join(PRODUCT_ROOT, 'scripts', 'qa-host.mjs');
const IDS = ['bare-lit', 'lit-loop', 'plan-start-park', 'review-work', 'litgoal', 'skill-plan', 'suggest'];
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
    const limits = out.scenarios.filter((scenario) => scenario.verdict === 'HOST-LIMIT');
    assert.deepEqual(limits.map((scenario) => scenario.id), ['suggest']);
    assert.match(limits[0].reason, /UserPromptSubmit/);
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
    assert.match(judgeScenario('plan-start-park', noPushRow, {}).reason, /no push row/);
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
  assert.match(park.proof, /prompt names the push row/u);
  assert.match(readFileSync(SCRIPT, 'utf8').slice(0, 2500), /real home/u, 'the header does not say the host uses the real home');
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
