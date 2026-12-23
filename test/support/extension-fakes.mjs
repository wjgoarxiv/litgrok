import { mkdirSync, mkdtempSync, rmSync, writeFileSync, existsSync, readFileSync } from 'node:fs';
import { EventEmitter } from 'node:events';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stripVTControlCharacters } from 'node:util';

// Fakes for the yes/no extension tests: the same fake `grok` and `git` as test/extensions-manager.test.mjs, a shelf of
// seventeen one-skill plugin folders, and a terminal whose stdin the test types into once a question is on screen.
export const IDS = ['lit-pptx', 'lit-docx', 'lit-scientific-visualization', 'lit-diagram-drawer', 'lit-schematic', 'frontend-ui-ux', 'visual-qa', 'readme-studio', 'lit-typographic-motion', 'lit-xlsx', '3d-director', '3d-build', '3d-lookdev', '3d-assets', '3d-web', '3d-review', '3d-plant'];
export const OLD_IDS = IDS.slice(0, 10);
export const THREE_D = IDS.slice(10);

const FAKE_GROK = `#!${process.execPath}
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { join } from 'node:path';
const store = join(process.env.HOME, '.grok', 'installed-plugins');
const registryPath = join(store, 'registry.json');
const read = () => (existsSync(registryPath) ? JSON.parse(readFileSync(registryPath, 'utf8')) : { version: 1, repos: {} });
const save = (registry) => { mkdirSync(store, { recursive: true }); writeFileSync(registryPath, JSON.stringify(registry, null, 2)); };
const log = (line) => writeFileSync(join(process.env.HOME, 'grok-calls.log'), line + '\\n', { flag: 'a' });
const [group, verb, target] = process.argv.slice(2);
log(process.argv.slice(2).join(' '));
if (group !== 'plugin') process.exit(2);
const registry = read();
if (verb === 'list') {
  const rows = Object.entries(registry.repos).map(([key, repo]) => ({ status: 'installed', name: Object.keys(repo.plugins)[0], repo_key: key, version: '0.1.0', path: repo.path, source: repo.kind.source_path, marketplace: null }));
  process.stdout.write(JSON.stringify(rows, null, 2) + '\\n');
} else if (verb === 'install') {
  if (!existsSync(target) || !statSync(target).isDirectory()) { process.stderr.write('Error: install failed: local path is not a directory: ' + target + '\\n'); process.exit(1); }
  const name = JSON.parse(readFileSync(join(target, '.grok-plugin', 'plugin.json'), 'utf8')).name;
  const key = name + '-' + createHash('sha256').update(target).digest('hex').slice(0, 8);
  if (registry.repos[key]) { process.stderr.write("Error: repo '" + key + "' already installed\\n"); process.exit(1); }
  const path = join(store, key);
  cpSync(target, path, { recursive: true });
  const now = new Date().toISOString();
  registry.repos[key] = { kind: { type: 'Local', source_path: target }, installed_at: now, updated_at: now, path, plugins: { [name]: { version: '0.1.0' } } };
  save(registry);
  process.stdout.write('Installed 1 plugin(s) from ' + target + ': ' + name + '\\n');
} else if (verb === 'uninstall') {
  const entry = Object.entries(registry.repos).find(([, repo]) => Object.keys(repo.plugins)[0] === target);
  if (!entry) { process.stderr.write('Error: plugin not installed: ' + target + '\\n'); process.exit(1); }
  rmSync(entry[1].path, { recursive: true, force: true });
  delete registry.repos[entry[0]];
  save(registry);
  process.stdout.write('Uninstalled 1 plugin(s): ' + target + '\\n');
} else process.exit(2);
`;

// clone and pull copy the folder named by FAKE_SHELF; without it they fail the way git does offline.
const FAKE_GIT = `#!${process.execPath}
import { cpSync, mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
const args = process.argv.slice(2);
writeFileSync(join(process.env.HOME, 'git-calls.log'), args.join(' ') + '\\n', { flag: 'a' });
const offline = () => { process.stderr.write("fatal: unable to access 'https://github.com/wjgoarxiv/wjgoarxiv-skills/': Could not resolve host: github.com\\n"); process.exit(128); };
if (args[0] === 'clone') {
  if (!process.env.FAKE_SHELF) offline();
  const destination = args[args.length - 1];
  cpSync(process.env.FAKE_SHELF, destination, { recursive: true });
  mkdirSync(join(destination, '.git'), { recursive: true });
} else if (args[0] === '-C' && args[2] === 'sparse-checkout') {
  process.exit(0);
} else if (args[0] === '-C' && args[2] === 'pull') {
  if (!process.env.FAKE_SHELF) offline();
  cpSync(process.env.FAKE_SHELF, args[1], { recursive: true });
} else process.exit(2);
`;


export function writeShelf(root, ids = IDS) {
  for (const id of ids) {
    const folder = join(root, 'variants', 'litgrok', id);
    mkdirSync(join(folder, '.grok-plugin'), { recursive: true });
    writeFileSync(join(folder, '.grok-plugin', 'plugin.json'), `${JSON.stringify({ name: id, version: '0.1.0', skills: ['./'] })}\n`);
    writeFileSync(join(folder, 'SKILL.md'), `---\nname: ${id}\ndescription: "the full ${id} skill"\n---\n\n# ${id}\n`);
  }
  return root;
}

/** A throwaway HOME, project, PATH of fake tools and shelf. `offline` leaves FAKE_SHELF unset, so git fails like offline. */
export function sandbox(t, { offline = false } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'litgrok-yesno-'));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const home = join(root, 'home');
  const project = join(root, 'project');
  const bin = join(root, 'bin');
  for (const folder of [home, project, bin]) mkdirSync(folder);
  writeFileSync(join(bin, 'grok'), FAKE_GROK, { mode: 0o755 });
  writeFileSync(join(bin, 'git'), FAKE_GIT, { mode: 0o755 });
  const shelf = writeShelf(join(root, 'shelf'));
  const env = { HOME: home, PATH: bin, XDG_CACHE_HOME: join(root, 'cache'), ...(offline ? {} : { FAKE_SHELF: shelf }) };
  return { root, home, project, shelf, env, backups: join(home, '.grok', 'extension-backups') };
}

export function plugins(context) {
  const path = join(context.home, '.grok', 'installed-plugins', 'registry.json');
  if (!existsSync(path)) return [];
  return Object.values(JSON.parse(readFileSync(path, 'utf8')).repos).map((repo) => ({ name: Object.keys(repo.plugins)[0], path: repo.path, source: repo.kind.source_path }));
}

/** stdin and stdout of a terminal (`tty: false` for a pipe). `type(text)` is what the person types. */
export function terminal({ tty = true } = {}) {
  let out = '';
  let err = '';
  const stdin = Object.assign(new EventEmitter(), { isTTY: tty, resume() {}, pause() {} });
  const stdout = { isTTY: tty, columns: 100, rows: 40, write(chunk) { out += String(chunk); return true; } };
  const stderr = { isTTY: tty, write(chunk) { err += String(chunk); return true; } };
  return {
    stdin,
    stdout,
    stderr,
    text: () => stripVTControlCharacters(out),
    errors: () => stripVTControlCharacters(err),
    type: (text) => stdin.emit('data', text),
    close: () => stdin.emit('end'),
  };
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Start `work`, wait until the terminal shows `[y/N]`, type `answer`, and return what `work` returns. `asked` says whether a question appeared. */
export async function answering(io, work, answer, { timeout = 30000 } = {}) {
  let finished = false;
  const pending = work().finally(() => { finished = true; });
  const started = Date.now();
  let asked = false;
  while (!finished && Date.now() - started < timeout) {
    if (io.text().includes('[y/N]')) {
      asked = true;
      if (answer === null) io.close();
      else io.type(answer);
      break;
    }
    await sleep(10);
  }
  const result = await Promise.race([pending, sleep(timeout).then(() => { throw new Error(`still waiting after the answer\n${io.text()}`); })]);
  return { result, asked };
}
