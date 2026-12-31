import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import test from 'node:test';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';
import { run } from '../bin/litgrok.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const SCREENS = join(ROOT, 'docs/assets/screens');
const read = (path) => readFileSync(join(ROOT, path), 'utf8');

// Carbon-style window cards of LitGrok's own installer, SessionStart hook, prompt hook and status-line command.
// The card is the same on both page themes, so each -dark/-light pair holds the same picture.
const screens = {
  'install-card-dark.webp': 'e0594f3685eb50dd444b889f9458258f8f1007fa6a74292c88752beb9faf4b58',
  'install-card-light.webp': 'e0594f3685eb50dd444b889f9458258f8f1007fa6a74292c88752beb9faf4b58',
  'install-done-dark.webp': 'f8ec296d933d7db359c77e46cbb2a45f973f41008c0cd11e3f665808053bced0',
  'install-done-light.webp': 'f8ec296d933d7db359c77e46cbb2a45f973f41008c0cd11e3f665808053bced0',
  'install-dry-run-dark.webp': 'f721a9165d525237e5fafb2c904efbd26f6bf54da56d7c05ad962a16b55caccf',
  'install-dry-run-light.webp': 'f721a9165d525237e5fafb2c904efbd26f6bf54da56d7c05ad962a16b55caccf',
  'install-plan-dark.webp': '5e7c32f6c91b1f1dc9cf82ebe0ece4c0711f1e5917e268ee1ee97b2f377e364d',
  'session-start-dark.webp': '96cd5c242d8487726ba63ae058bfc82a551f931ca0205b9aae24342f8257f6af',
  'session-start-light.webp': '96cd5c242d8487726ba63ae058bfc82a551f931ca0205b9aae24342f8257f6af',
  'status-row-dark.webp': 'e8fc44f523c628aabf8c439c172adc4192d0828fd6d8caf2456f4b3a98b14415',
  'status-row-light.webp': 'e8fc44f523c628aabf8c439c172adc4192d0828fd6d8caf2456f4b3a98b14415',
};
const MAX_SCREEN_BYTES = 245_760;

// What each picture must quote in its alt text, in the language of the page.
const quotes = {
  'install-plan': ['litgrok install --yes', 'Grok Build skills, project rules, and hooks', '02 · Payload', '408 files · byte-identical copies only', 'MODEL ROUTE', 'Model selection: host-owned', 'Grok Build owns model and effort; the installer writes no model keys', 'project scope → /private/tmp/lgpics-inst/home/demo/.grok (use --user for user scope)'],
  'install-dry-run': ['INSTALL', '01 · Scope', 'project scope → /private/tmp/lgpics-inst/home/demo/.grok (use --user for user scope)', '02 · Payload', '408 files · byte-identical copies only', 'MODEL ROUTE', 'Grok Build owns model and effort; the installer writes no model keys', 'DRY RUN — no files written', 'would install /private/tmp/lgpics-inst/home/demo/.grok/agents/litgrok-executor.md'],
  'install-card': ['Installs into ~/.grok, user scope (--project for project scope). 408 files, byte-identical copies.', 'Ground rules [y/N]', 'litgrok ground on adds it', 'Agent? See npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --agent.', 'y / n answer', 'Ctrl+C stop'],
  'install-done': ['Installs into ~/demo/.grok, project scope (--user for user scope). 408 files, byte-identical copies.', '4 of 4 checked', 'LitGrok is installed', '408 written · 0 already-current · 0 owned', 'host limit — Grok Build owns session selection; no model keys are written', 'Installer never runs git init or changes trust', 'restart Grok Build'],
  'session-start': ['LitGrok payload present: skills, project rules, hooks, and the npx installer.'],
  'status-row': ['ready', 'IDLE', 'Grok 4.5 [high]', 'git main', 'litwork 5s', '1 tool', 'WORK', 'work 1/3', 'task 1/3', 'next ▸ 2. Fix the misspelling in notes.txt.', 'Bash · 0:05', 'ctx 42%', '2m', '$0.42'],
};
// The install plan was always a single picture; the other five keep their themed pair.
const themedNames = ['install-card', 'install-done', 'session-start', 'install-dry-run', 'status-row'];
const singleNames = ['install-plan'];

test('screen captures are the approved small lossless WebP files', () => {
  assert.deepEqual(readdirSync(SCREENS).sort(), Object.keys(screens).sort());
  for (const [name, expected] of Object.entries(screens)) {
    const path = join(SCREENS, name);
    assert.ok(lstatSync(path).isFile(), `${name} must be a regular file`);
    const bytes = readFileSync(path);
    assert.ok(bytes.length <= MAX_SCREEN_BYTES, `${name} must stay under 240 KiB`);
    assert.equal(bytes.subarray(0, 4).toString(), 'RIFF');
    assert.equal(bytes.subarray(8, 12).toString(), 'WEBP');
    assert.ok(!bytes.includes(Buffer.from('ANIM')), `${name} is a still picture`);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, name);
  }
});

test('both guide pages show every capture with alt text that quotes what it shows', () => {
  for (const [file, heading, label, follows] of [
    ['docs/guide.md', '## What you will see on screen', 'Captured from', '## Watch it in motion'],
    ['docs/guide_ko-KR.md', '## 화면에 나오는 모습', '에서 캡처', '## 움직임으로 보기'],
  ]) {
    const content = read(file);
    assert.equal(content.split('\n').filter((line) => line === heading).length, 1, `${file} has one screens section`);
    const start = content.indexOf(heading);
    const section = content.slice(start, content.indexOf('\n## ', start + 4));
    const shown = new Set([...section.matchAll(/assets\/screens\/([\w.-]+\.webp)/gu)].map((match) => match[1]));
    assert.deepEqual([...shown].sort(), Object.keys(screens).sort(), `${file} must use exactly the shipped captures`);
    const pictures = [...section.matchAll(/<p align="center">(<picture>[\s\S]*?<\/picture>|<img [^>]*>)<\/p>/gu)].map((match) => match[1]);
    assert.equal(pictures.length, themedNames.length + singleNames.length, `${file} shows six pictures`);
    for (const html of pictures) assertCapture(file, html, './assets/screens/');
    assert.equal(section.split(label).length - 1, pictures.length, `${file}: every picture is labelled as a capture`);
    assert.ok(content.indexOf(heading) < content.indexOf(`\n${follows}\n`), `${file}: the captures come before the film`);
    for (const [, target] of section.matchAll(/(?:src|srcset)="(\.\/[^"]+)"/gu)) {
      const path = join(ROOT, 'docs', target);
      assert.ok(existsSync(path) && lstatSync(path).isFile(), `screen target must exist: ${target}`);
    }
  }
});

test('both GitHub pages show the session film between the install section and the first commands, and the captures live in the guide', () => {
  const opening = { 'README.md': 'A silent loop of a Grok Build session with LitGrok', 'README_ko-KR.md': 'LitGrok을 쓰는 Grok Build 세션의 무음 반복 영상입니다' };
  const films = { 'README.md': 'demo.webp', 'README_ko-KR.md': 'demo-ko.webp' };
  for (const file of ['README.md', 'README_ko-KR.md']) {
    const content = read(file);
    const slots = content.split('\n').filter((line) => line.startsWith('<!-- demo-gif -->'));
    assert.equal(slots.length, 1, `${file} has one demo slot`);
    const [install, commands] = file === 'README.md' ? ['## Install', '## Quick start'] : ['## 설치', '## 빠른 시작'];
    const slot = content.indexOf(slots[0]);
    assert.ok(slot > content.indexOf(`\n${install}\n`) && slot < content.indexOf(`\n${commands}\n`), `${file}: the film comes after the install section and before the first commands`);
    assert.match(content.slice(slot, content.indexOf('\n\n**', slot)), /<sub>.*--user --status-line.*<\/sub>/u, `${file}: the note under the film names the switch for the card`);
    const alt = new RegExp(`^<!-- demo-gif --><p align="center"><img src="\\./docs/assets/${films[file]}" width="960" alt="([^"]+)" /></p>$`, 'u').exec(slots[0])?.[1] ?? '';
    assert.ok(alt.startsWith(opening[file]), `${file}: the demo slot shows the session film with an honest alt`);
    for (const quote of ['--shout', 'litwork', 'tests ✗ 1', 'tests ✓ 2', 'DONE ✓', 'HELLO, ADA!']) assert.ok(alt.includes(quote), `${file}: the film alt quotes "${quote}"`);
    assert.ok(alt.length <= 800, `${file}: the demo slot keeps its alt short`);
    assert.doesNotMatch(content, /<sub>[^<]*(?:recorded|replayed|녹화|재생)/u, `${file}: no method caption under the demo`);
    assert.equal([...content.matchAll(/assets\/screens\//gu)].length, 0, `${file}: the captures live in the guide`);
  }
});

test('the README demo films are animated WebP loops that stay out of the package and off the npm cards', () => {
  const files = JSON.parse(read('package.json')).files;
  for (const name of ['demo.webp', 'demo-ko.webp']) {
    const film = readFileSync(join(ROOT, 'docs/assets', name));
    assert.equal(film.subarray(0, 4).toString('latin1'), 'RIFF', `${name} is a RIFF container`);
    assert.equal(film.subarray(8, 12).toString('latin1'), 'WEBP', `${name} is a WebP`);
    assert.ok(film.includes(Buffer.from('ANIM')), `${name} is animated`);
    assert.ok(film.length <= 8 * 1024 * 1024, `${name} stays within 8 MiB (${film.length} bytes)`);
    const path = `docs/assets/${name}`;
    assert.ok(!files.some((entry) => !entry.startsWith('!') && (path === entry || path.startsWith(`${entry.replace(/\/$/u, '')}/`))), `package.json files never ships ${name}`);
  }
  for (const card of ['docs/npm/README.md', 'docs/npm/README_ko-KR.md']) assert.doesNotMatch(read(card), /demo(?:-ko)?\.(?:gif|webp)/u, `${card} does not embed the demo film`);
});

function assertCapture(file, html, base, quoteSet = quotes) {
  const alt = /alt="([^"]+)"/u.exec(html)?.[1] ?? '';
  const name = /assets\/screens\/([\w-]+?)(?:-dark|-light)?\.webp/u.exec(html)?.[1];
  assert.ok(quoteSet[name], `${file}: unknown picture ${html.slice(0, 80)}`);
  assert.ok(alt.length > 60, `${file}: ${name} needs descriptive alt text`);
  for (const quote of quoteSet[name]) assert.ok(alt.includes(quote), `${file}: alt of ${name} must quote "${quote}"`);
  assert.match(html, /width="\d{3,4}"/u, `${file}: ${name} keeps its natural width`);
  if (themedNames.includes(name)) {
    assert.ok(html.includes('<picture>'), `${file}: ${name} follows the page theme`);
    assert.ok(html.includes(`srcset="${base}${name}-dark.webp"`), `${file}: dark source for ${name}`);
    assert.ok(html.includes(`src="${base}${name}-light.webp"`), `${file}: light fallback for ${name}`);
  } else {
    assert.ok(html.includes(`src="${base}${name}-dark.webp"`), `${file}: ${name} is a single dark picture`);
  }
}

test('screen captures stay out of the npm tarball and off the npm cards', () => {
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.files.some((entry) => !entry.startsWith('!') && /docs\/assets\/screens|docs\/assets$|^docs$/u.test(entry)), false);
  for (const card of ['docs/npm/README.md', 'docs/npm/README_ko-KR.md']) assert.doesNotMatch(read(card), /assets\/screens/u);
});

test('README prose never states a payload count that differs from what the installer discovers', async (t) => {
  const project = mkdtempSync(join(tmpdir(), 'litgrok-readme-count-'));
  t.after(() => rmSync(project, { recursive: true, force: true }));
  let stdout = '';
  const env = { ...process.env, HOME: project };
  delete env.CI;
  const code = await run(['install', '--dry-run', '--no-color'], {
    cwd: project,
    env,
    stdin: { isTTY: false },
    stdout: { isTTY: false, write(value) { stdout += String(value); return true; } },
    stderr: { isTTY: false, write() { return true; } },
  });
  assert.equal(code, 0);
  const discovered = stdout.split('\n').filter((line) => line.startsWith('would install ')).length;
  assert.ok(discovered > 200, 'the dry run lists the payload');
  for (const file of ['README.md', 'README_ko-KR.md', 'docs/guide.md', 'docs/guide_ko-KR.md']) {
    // Picture alt text quotes the capture run, which the section labels as such; only prose is checked here.
    const prose = read(file).replace(/<p align="center">[\s\S]*?<\/p>/gu, '');
    for (const [phrase, count] of prose.matchAll(/(\d[\d,]{2,})\s*(?:lines|files|줄|개 파일)/gu)) {
      assert.equal(Number(count.replaceAll(',', '')), discovered, `${file}: "${phrase}" must match the ${discovered} files the installer discovers`);
    }
  }
});

// Captures of the `litgrok auto-handoff` command and of the status line around a Stop-hook handoff request.
const autoHandoff = {
  'auto-handoff-env-dark.webp': '5ad84caa74ca832198bdf940a65a7232ea1991512a515c36c5c835767c291900',
  'auto-handoff-env-light.webp': '5ad84caa74ca832198bdf940a65a7232ea1991512a515c36c5c835767c291900',
  'auto-handoff-off-dark.webp': 'a4285b0c8dafa354eae10690c38cca13b4a72fd452a166cc42e5d0427c44cc1c',
  'auto-handoff-off-light.webp': 'a4285b0c8dafa354eae10690c38cca13b4a72fd452a166cc42e5d0427c44cc1c',
  'auto-handoff-on-dark.webp': '784f2c9320ef2fd381ae0a0ca0604e76c8370e9752f7b57fed640777954c24d5',
  'auto-handoff-on-light.webp': '784f2c9320ef2fd381ae0a0ca0604e76c8370e9752f7b57fed640777954c24d5',
  'auto-handoff-session-dark.webp': 'f06cbf2f2eb9d15a8631a60696e2483be0580b48ee936f840d7fa81c5b3319c6',
  'auto-handoff-session-light.webp': 'f06cbf2f2eb9d15a8631a60696e2483be0580b48ee936f840d7fa81c5b3319c6',
};
const autoHandoffQuotes = {
  'auto-handoff-on': ['litgrok auto-handoff on 60', 'Automatic handoff is ON at 60 percent for this project.', 'litgrok auto-handoff status', 'Automatic handoff: ON at 60 percent', 'It needs the LitGrok status line (litgrok install --user --status-line)', 'Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json', 'Note: no Git root above /private/tmp/lgpics-auto/home/demo', 'Compaction and resume: a Grok Build hook cannot start a compaction or submit a prompt', 'Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json'],
  'auto-handoff-session': ['ctx 54% → handoff at 60%', 'ctx 61% ≥ handoff at 60%', 'handoff requested'],
  'auto-handoff-off': ['litgrok auto-handoff off', 'Automatic handoff is OFF for this project.', '60 percent is remembered for the next &quot;on&quot;.'],
  'auto-handoff-env': ['export LITGROK_AUTO_HANDOFF=1 LITGROK_AUTO_HANDOFF_PERCENT=50', 'Automatic handoff: ON at 50 percent', 'Percent: 50, from LITGROK_AUTO_HANDOFF_PERCENT', 'LITGROK_AUTO_HANDOFF in this environment overrides .grok/litgrok/auto-handoff.json.'],
};

test('both guide pages show every automatic-handoff capture in its section, themed and quoted', () => {
  const folder = join(ROOT, 'docs/assets/auto-handoff');
  assert.deepEqual(readdirSync(folder).sort(), Object.keys(autoHandoff).sort());
  for (const [name, expected] of Object.entries(autoHandoff)) {
    const bytes = readFileSync(join(folder, name));
    assert.ok(bytes.length <= MAX_SCREEN_BYTES, `${name} must stay under 240 KiB`);
    assert.equal(bytes.subarray(8, 16).toString(), 'WEBPVP8L', `${name} is a lossless WebP`);
    assert.equal(createHash('sha256').update(bytes).digest('hex'), expected, name);
  }
  for (const [file, heading] of [['docs/guide.md', '## Automatic handoff in detail'], ['docs/guide_ko-KR.md', '## 자동 핸드오프 자세히']]) {
    const content = read(file);
    const start = content.indexOf(`\n${heading}\n`);
    assert.ok(start > 0, `${file} has the section`);
    const section = content.slice(start, content.indexOf('\n## ', start + 4));
    const pictures = [...section.matchAll(/<p align="center">(<picture>[\s\S]*?<\/picture>)<\/p>/gu)].map((match) => match[1]);
    assert.deepEqual(pictures.map((html) => /auto-handoff\/([\w-]+)-light\.webp/u.exec(html)?.[1]), Object.keys(autoHandoffQuotes), `${file} shows the four captures in order`);
    for (const html of pictures) {
      const name = /auto-handoff\/([\w-]+)-light\.webp/u.exec(html)[1];
      assert.ok(html.includes(`srcset="./assets/auto-handoff/${name}-dark.webp"`), `${file}: dark source for ${name}`);
      const alt = /alt="([^"]+)"/u.exec(html)?.[1] ?? '';
      for (const quote of autoHandoffQuotes[name]) assert.ok(alt.includes(quote), `${file}: alt of ${name} must quote "${quote}"`);
    }
  }
  const pkg = JSON.parse(read('package.json'));
  assert.equal(pkg.files.some((entry) => !entry.startsWith('!') && /docs\/assets\/auto-handoff|docs\/assets$|^docs$/u.test(entry)), false, 'the captures stay out of the package');
  for (const card of ['docs/npm/README.md', 'docs/npm/README_ko-KR.md']) assert.doesNotMatch(read(card), /assets\/auto-handoff/u);
});

test('the guide names no removed command and quotes no stale payload count, in prose or in a picture', () => {
  for (const file of ['docs/guide.md', 'docs/guide_ko-KR.md']) {
    const content = read(file);
    for (const removed of [/motion-runtime/u, /pre-warm/u, /video tools/u, /영상 도구/u]) assert.doesNotMatch(content, removed, `${file}: ${removed}`);
    // The pictures were recaptured after the diet; no alt may fall back to the old file count.
    for (const [, alt] of content.matchAll(/alt="([^"]+)"/gu)) assert.doesNotMatch(alt, /\b1315\b/u, `${file}: an alt still quotes the 1315-file payload`);
  }
});
