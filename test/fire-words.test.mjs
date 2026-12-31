// The fire word on the status card: it stands only where the card would say the general word "running", changes every
// ten seconds when Grok redraws anyway, moves no line, no column and no sun, and `config spinner off` brings the old
// word back.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { stripVTControlCharacters } from 'node:util';
import { run as litgrok } from '../bin/litgrok.mjs';
import { FIRE_WORDS, cardLines, fireWord } from '../.grok/hooks/lit-card.mjs';
import { MAX_LINE_CHARACTERS, cellWidth } from '../.grok/hooks/lit-layout.mjs';
import { writeHudRecords } from '../.grok/hooks/litgrok-hud-state.mjs';

const ROOT = dirname(dirname(fileURLToPath(import.meta.url)));
const SCRIPT = join(ROOT, '.grok', 'hooks', 'lit-status-line.mjs');
const NOW = Date.UTC(2027, 0, 1);
const slot = (n) => NOW + n * 10_000;
const cells = (text) => [...text].reduce((total, character) => total + cellWidth(character), 0);

const GLYPHS = {
  fire: '🔥', tick: '✓', cross: '✗', dot: '·', lit: '━', unlit: '─', run: '●', warn: '⚠', elbow: '└', next: '▸', burst: '★', ellipsis: '…', git: 'git ',
  tools: (n) => `${n} tools`, agents: (n) => `${n} agents`,
};
const card = (over = {}) => ({
  glyphs: GLYPHS, round: true, phase: { phase: 'running', timer: '1m40s' }, activity: { tools: 3, agents: 2, failed: false }, workflow: null, live: null,
  looks: { look: 'plain', lanes: [], waiting: null, burst: false, finish: '' }, discipline: 'litwork', version: '1.2.3', now: NOW, maxCells: 119, running: true,
  motion: 'full', fire: true, warning: null, figures: { model: 'Grok 4.5', effort: 'high', percent: 42, size: '2m', handoff: null, cost: '$0.43', branch: 'main' },
  others: [], notice: null, mapAt: () => ({ pieces: [{ text: 'work', role: 'current' }], current: 0 }), next: '', spinner: '⠋', toolName: '', shownLines: 0, ...over,
});
const LIVE = { live: { startedAt: NOW - 12_000 }, toolName: 'Bash' };
const draw = (over) => cardLines(card(over)).map((line) => stripVTControlCharacters(line));
const wordOf = (top) => /([A-Z][A-Z ]*[A-Z]) ● ─╮$/u.exec(top)?.[1] ?? null;

test('the list is plain capitals without a sign, no word twice, none shorter than the old word or over 18 cells', () => {
  assert.ok(FIRE_WORDS.length >= 20);
  assert.equal(new Set(FIRE_WORDS).size, FIRE_WORDS.length);
  for (const word of FIRE_WORDS) {
    assert.match(word, /^[A-Z]+(?: [A-Z]+)*$/u);
    assert.ok(word.length >= 'running'.length && word.length <= 18, word);
  }
  assert.equal(fireWord(NOW, 6), null, 'no word fits: the caller keeps the old one');
  assert.ok(FIRE_WORDS.filter((word) => word.length <= 7).includes(fireWord(NOW, 7)));
});

test('a running turn with no stage says a fire word, the next one ten seconds later', () => {
  for (const discipline of ['litwork', null]) {
    const said = FIRE_WORDS.map((_, at) => {
      const rows = draw({ discipline, now: slot(at) });
      const word = wordOf(rows[0]);
      assert.ok(FIRE_WORDS.includes(word), rows[0]);
      assert.ok(rows[1].startsWith(`│ ● ${discipline ? `${discipline} ` : ''}${word.toLowerCase()} `), `the row under it says the same word: ${rows[1]}`);
      assert.doesNotMatch(rows.join('\n'), /running/iu);
      assert.equal(rows.join('').split('🔥').length - 1, 1, 'the flame of the pill stays the only one');
      return word;
    });
    assert.deepEqual([...said].sort(), [...FIRE_WORDS].sort(), 'one round shows every word once');
    assert.equal(wordOf(draw({ discipline, now: NOW + 9_999 })[0]), said[0], 'a word stands for ten seconds');
  }
  assert.ok(FIRE_WORDS.includes(wordOf(draw({ motion: 'off' })[0])), 'also with motion off');
  assert.match(draw({ fire: false })[0], / RUNNING ● ─╮$/u);
  assert.match(draw({ fire: false })[1], /^│ ● litwork running /u);
});

test('every other word stays: stage, your turn, done, error, idle, rewind, other sessions, the tool in flight', () => {
  const looks = card().looks;
  const stays = [
    [/ WORK ● ─╮$/u, { workflow: { stage: 'work' } }],
    [/ YOUR TURN · question ● ─╮$/u, { looks: { ...looks, waiting: { reason: 'question' } } }],
    [/ DONE ✓ ─╮$/u, { phase: { phase: 'complete', timer: '1m' }, running: false }],
    [/ ERROR ✗ ─╮$/u, { phase: { phase: 'idle', timer: null }, activity: { tools: 1, agents: 0, failed: true }, running: false }],
    [/ IDLE ○ ─╮$/u, { phase: { phase: 'idle', timer: null }, running: false }],
    [/ REWIND ● ─╮$/u, { discipline: 'lit-now', looks: { ...looks, look: 'rewind' } }],
    // A stage whose map has no room: the row under the edge keeps the plain word.
    [/ WORK ● ─╮$/u, { workflow: { stage: 'work' }, mapAt: () => ({ pieces: [{ text: 'x'.repeat(150), role: 'dim' }], current: 0 }) }],
  ];
  for (const [shape, over] of stays) {
    const rows = draw(over);
    assert.match(rows[0], shape);
    assert.deepEqual(rows, draw({ ...over, fire: false }));
  }
  const busy = draw({ ...LIVE, others: [{ label: 'lit-plan', pane: '', state: 'running' }] });
  assert.match(busy.join('\n'), /● lit-plan running/u, 'another session keeps its state');
  assert.match(busy[1], /⠋ Bash · 0:12 │$/u);
});

test('height, width, the sun and every other word stay as with the old word, at every width and moment', () => {
  const states = [{}, LIVE, { discipline: null }, { discipline: null, ...LIVE, toolName: 'x'.repeat(20) }, { discipline: 'lit-scientific-visualization', ...LIVE }, { discipline: '가나다라마바사', round: false }];
  const lengths = new Set();
  // The cells of the sun and of the tool in flight, by column.
  const fixed = (row, from) => [...row].map((cell, at) => (at >= from && !/[ .*+~-]/u.test(cell) ? `${at}${cell}` : '')).join('');
  for (const state of states) {
    for (let maxCells = 35; maxCells <= 200; maxCells += 1) {
      // Three moments a width; from one width to the next they move on, so every word meets every kind of row.
      for (let at = maxCells % 9; at < FIRE_WORDS.length; at += 9) {
        const over = { ...state, maxCells, now: slot(at), ...(state.live ? { live: { startedAt: slot(at) - 12_000 } } : {}) };
        const old = draw({ ...over, fire: false });
        const painted = cardLines(card(over));
        const rows = painted.map((line) => stripVTControlCharacters(line));
        const label = `${JSON.stringify(state)} ${maxCells}\n${old.join('\n')}\n${rows.join('\n')}`;
        const word = wordOf(rows[0]);
        assert.ok(FIRE_WORDS.includes(word), label);
        lengths.add(word.length);
        assert.equal(rows.length, old.length, label);
        rows.forEach((row, line) => assert.equal(cells(row), cells(old[line]), label));
        for (const line of painted) assert.ok(line.length <= MAX_LINE_CHARACTERS, label);
        const flat = (row) => row.replace(/─+/gu, '─');
        assert.equal(flat(rows[0].replace(`${word} ●`, 'RUNNING ●')), flat(old[0]), label);
        const small = word.toLowerCase();
        assert.ok(rows[1].includes(` ${small}`), label);
        const start = old[1].indexOf('running');
        assert.equal(rows[1].slice(0, start), old[1].slice(0, start), label);
        assert.equal(fixed(rows[1], start + small.length), fixed(old[1], start + 'running'.length), label);
        assert.deepEqual(rows.slice(2), old.slice(2), label);
      }
    }
  }
  assert.ok(lengths.has(7) && lengths.has(18), 'narrow cards take the short words, wide ones all of them');
});

function sandbox(t) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-fire-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const sb = { root, home: join(root, 'home'), workspace: join(root, 'workspace'), stateRoot: join(root, 'state') };
  mkdirSync(join(sb.home, '.grok'), { recursive: true });
  mkdirSync(sb.workspace);
  writeHudRecords({ env: { HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot }, sessionId: 'fire', cwd: sb.workspace, workspaceRoot: sb.workspace, discipline: 'litwork' });
  const ledger = join(sb.workspace, '.grok', 'litgrok', 'session-ledger', `${createHash('sha256').update('fire').digest('hex').slice(0, 32)}.jsonl`);
  mkdirSync(dirname(ledger), { recursive: true });
  writeFileSync(ledger, `${JSON.stringify({ schema: 'litgrok.hook-event/v1', event: 'UserPromptSubmit', sessionId: 'fire', cwd: sb.workspace, recordedAt: new Date(NOW - 100_000).toISOString(), promptId: 'p1' })}\n`);
  return sb;
}

function status(sb, { env = {}, startedAt = NOW - 100_000 } = {}) {
  const input = { cwd: sb.workspace, session_id: 'fire', prompt_id: 'p1', turn: { started_at_ms: startedAt }, workspace: { current_dir: sb.workspace }, model: { display_name: 'Grok 4.5' }, context_window: { used_percentage: 42, context_window_size: 2000000 } };
  const result = spawnSync(process.execPath, ['--import', `data:text/javascript,Date.now=()=>${NOW}`, SCRIPT], {
    cwd: sb.workspace, encoding: 'utf8', input: `${JSON.stringify(input)}\n`,
    env: { PATH: process.env.PATH, HOME: sb.home, LITGROK_HUD_STATE_ROOT: sb.stateRoot, TERM: 'xterm-256color', COLUMNS: '120', LITGROK_HUD_GLYPHS: 'basic', ...env },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.slice(0, -1).split('\n').map((line) => stripVTControlCharacters(line));
}

async function cli(sb, ...args) {
  const out = [];
  const stream = { isTTY: false, write: (text) => { out.push(String(text)); return true; } };
  const code = await litgrok(args, { cwd: sb.workspace, env: { HOME: sb.home, PATH: process.env.PATH, LANG: 'C', LC_ALL: 'C', TERM: 'dumb' }, stdin: { isTTY: false }, stdout: stream, stderr: stream });
  return { code, text: out.join('') };
}

test('`config spinner`: on from the start, off brings the old word back on the real status line, a wrong value changes nothing', async (t) => {
  const sb = sandbox(t);
  assert.match((await cli(sb, 'config')).text, /^spinner\s+on\s+\(on, off\)$/mu);
  assert.ok(FIRE_WORDS.includes(wordOf(status(sb)[0])), status(sb)[0]);
  assert.ok(FIRE_WORDS.includes(wordOf(status(sb, { env: { LITGROK_HUD_MOTION: 'off' } })[0])), 'also with motion off');
  assert.match((await cli(sb, 'config', 'spinner', 'off')).text, /^SPINNER: off$/mu);
  assert.match(status(sb)[0], / RUNNING ● ─╮$/u);
  assert.match(status(sb)[1], /^│ ● litwork running /u);
  assert.equal((await cli(sb, 'config', 'spinner', 'flames')).code, 64);
  assert.match((await cli(sb, 'config', 'spinner')).text, /^spinner: off /mu);
  assert.equal((await cli(sb, 'config', 'spinner', 'on')).code, 0);
  assert.ok(FIRE_WORDS.includes(wordOf(status(sb)[0])));
});

test('the unframed title says a word of the same seven cells where it had no time to show, and keeps its timer', async (t) => {
  const sb = sandbox(t);
  const plain = { LITGROK_HUD_COLOR: '0' };
  // A turn start in the future gives no timer, so the title had only the general word.
  const unknown = { env: plain, startedAt: NOW + 600_000 };
  const said = / ● ([a-z]{7})$/u.exec(status(sb, unknown)[0])?.[1];
  assert.ok(FIRE_WORDS.includes(said?.toUpperCase()), status(sb, unknown)[0]);
  assert.match(status(sb, { env: plain })[0], / ● 1m40s$/u);
  const rows = status(sb, unknown);
  await cli(sb, 'config', 'spinner', 'off');
  assert.deepEqual(status(sb, unknown), [rows[0].replace(said, 'running'), ...rows.slice(1)]);
});

test('an install, an update and an uninstall ask nothing about it and keep the choice', async (t) => {
  const sb = sandbox(t);
  await cli(sb, 'config', 'spinner', 'off');
  for (const args of [['install', '--user', '--yes'], ['install', '--user', '--yes'], ['uninstall', '--user', '--yes']]) {
    const { code, text } = await cli(sb, ...args);
    assert.equal(code, 0, text);
    assert.doesNotMatch(text, /spinner/iu);
    assert.equal(JSON.parse(readFileSync(join(sb.home, '.grok', 'litgrok-config.json'), 'utf8')).spinner, 'off', args.join(' '));
  }
});

test('the guides and the references of both languages name the setting', () => {
  for (const name of ['guide.md', 'guide_ko-KR.md', 'reference.md', 'reference_ko-KR.md']) {
    const text = readFileSync(join(ROOT, 'docs', name), 'utf8');
    assert.match(text, /`motion`[^\n]*`spinner`/u, `${name}: the list of settings`);
    assert.match(text, /litgrok config spinner off/u, `${name}: the switch beside the card`);
    assert.match(text, /KINDLING/u, name);
  }
});
