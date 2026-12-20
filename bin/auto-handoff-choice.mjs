// The install question "at what context percent should the automatic handoff run?", the `--auto-handoff` flag and the
// saving of the answer. The answer is the user default (`litgrok-auto-handoff.json` in the Grok config home) for a user
// install and the project file (`.grok/litgrok/auto-handoff.json`) for a project install; hooks, the status line and
// `litgrok auto-handoff status` all read both through resolveAutoHandoff.

import { join } from 'node:path';
import { interactiveTerminal } from './extensions.mjs';

// The hook module is loaded when a choice is made or kept, so an install that never touches the setting loads nothing.
const hooks = () => import('../.grok/hooks/auto-handoff.mjs');

export const FLAG = '--auto-handoff';
const TITLE = 'Auto handoff';
const NOTE = 'When the chat fills up, LIT writes a handoff note so nothing is lost. At how much context?';
const START = 80;
const INFO = 'A Grok Build hook cannot start /compact, so LIT writes the note and asks you to run it; a start-work run writes it and goes on. Grok compacts by itself at 85% by default, so pick a lower point.';
const PLAIN = 'Auto handoff: at what context percent should LIT write a handoff note? A whole number from 1 to 99, or off';

/** `off`, or a whole number from 1 to 99: { value: null | number }, or null when the text is neither. */
export function parseChoice(text) {
  if (typeof text !== 'string') return null;
  if (/^off$/iu.test(text.trim())) return { value: null };
  return /^[1-9]\d?$/u.test(text.trim()) ? { value: Number(text.trim()) } : null;
}

export const choiceText = (value) => (value === null ? 'off' : `${value}%`);

/** The setting the install would leave alone: the project file, else the user default, else off. The environment is left out. */
export async function startingChoice({ options, env, cwd, home }) {
  const { ENABLE_VARIABLE, PERCENT_VARIABLE, resolveAutoHandoff } = await hooks();
  const look = { ...env, HOME: home };
  delete look[ENABLE_VARIABLE];
  delete look[PERCENT_VARIABLE];
  const resolved = resolveAutoHandoff({ env: look, dirs: options.scope === 'project' ? [cwd] : [] });
  return resolved.active ? resolved.percent : null;
}

function warning(value, host) {
  return value !== null && host !== null && value >= host
    ? `Grok's own auto-compact point is ${host}%. At ${value}% Grok compacts first, so the note may come too late.`
    : null;
}

function askLine(stdin, stdout, text) {
  stdout.write(text);
  return new Promise((done) => {
    let line = '';
    const finish = (answer) => {
      stdin.off('data', onData);
      stdin.off('end', onEnd);
      if (typeof stdin.pause === 'function') stdin.pause();
      done(answer);
    };
    const onData = (chunk) => {
      line += String(chunk);
      if (line.includes('\n')) finish(line.trim());
    };
    const onEnd = () => finish(line.trim());
    if (typeof stdin.resume === 'function') stdin.resume();
    stdin.on('data', onData);
    stdin.on('end', onEnd);
  });
}

async function askPlain({ stdin, stdout, initial }) {
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const answer = await askLine(stdin, stdout, `${PLAIN} [${initial === null ? 'off' : initial}]: `);
    if (answer === '') return initial;
    const parsed = parseChoice(answer);
    if (parsed) return parsed.value;
    stdout.write(`"${answer}" is not a whole number from 1 to 99 or off.\n`);
  }
  stdout.write(`Keeping ${choiceText(initial)}.\n`);
  return initial;
}

/**
 * What the install does about the setting: null when it leaves it alone (a plain `--yes`, a preview, a pipe, CI, an
 * uninstall), else { value, write, asked }. The flag is an answer, so no card is shown with it.
 */
export async function decideAutoHandoff({ options, env, cwd, home, stdin, stdout, cards, step = 1, of = 1 }) {
  if (options.command !== 'install') return null;
  if (options.autoHandoff) return { value: options.autoHandoff.value, write: true, asked: false };
  if (options.yes || options.dryRun) return null;
  if (!cards && !interactiveTerminal({ env, stdin, stdout })) return null;
  const initial = await startingChoice({ options, env, cwd, home });
  const host = (await hooks()).hostCompactPercent(env);
  const value = cards
    ? await cards.dial({
      tag: `LIT ${step}/${of}`,
      title: TITLE,
      note: initial === null ? `${NOTE} ${START}% is a good start.` : NOTE,
      info: INFO,
      warn: (now) => warning(now, host),
      initial,
    })
    : await askPlain({ stdin, stdout, initial });
  return { value, write: value !== initial, asked: true };
}

/** Saves the choice, atomically, where the install's scope keeps it. Off remembers the percent the file had. */
export async function applyAutoHandoff({ options, choice, env, cwd, home }) {
  if (!choice?.write) return null;
  const { readAutoHandoffFile, readUserAutoHandoff, writeAutoHandoffFile, writeUserAutoHandoff } = await hooks();
  const look = { ...env, HOME: home };
  const before = options.scope === 'project' ? readAutoHandoffFile(cwd) : readUserAutoHandoff(look);
  const remembered = before.found && before.valid ? before.percent : null;
  const next = choice.value === null ? { enabled: false, percent: remembered } : { enabled: true, percent: choice.value };
  return options.scope === 'project' ? writeAutoHandoffFile(cwd, next) : writeUserAutoHandoff(look, next);
}

/** Where the choice is kept, for the plan and the receipt. */
export async function whereKept({ options, cwd, home, env }) {
  return options.scope === 'project' ? join(cwd, '.grok', 'litgrok', 'auto-handoff.json') : (await hooks()).userDefaultFile({ ...env, HOME: home });
}

/** An uninstall of the user install removes the default with the other user settings. */
export async function removeAutoHandoffDefault({ options, env, home }) {
  return options.scope === 'user' ? (await hooks()).removeUserAutoHandoff({ ...env, HOME: home }) : false;
}
