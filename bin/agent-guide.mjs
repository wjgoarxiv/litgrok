// The text of `litgrok install --agent`: how a coding agent installs LitGrok for its user, in steps the user can read
// too. It only prints. test/agent-guide.test.mjs holds it, the parser's flags and both README prompts together.

import { EXTENSION_IDS, SHELF_URL } from './extensions.mjs';

export const COMMAND = 'npm exec --yes --package @litfamily/litgrok@latest -- litgrok';
export const AGENT_COMMAND = `${COMMAND} install --agent`;
export const AGENT_POINTER = `Agent? See ${AGENT_COMMAND}.`;
// Under the cards the short form stands in where the whole command does not fit.
export const AGENT_HINTS = Object.freeze([AGENT_POINTER, 'Agent? See litgrok install --agent.']);

// A CI variable in the agent's shell would turn the install into a preview, so the lines clear it themselves.
const RUN = `env -u CI ${COMMAND}`;
export const STEPS = Object.freeze({
  preview: `${COMMAND} install --dry-run`,
  install: `${RUN} install --yes`,
  windows: `cmd /c "set CI=&& ${COMMAND} install --yes"`,
  surface: `${RUN} install --yes --user --status-line`,
  doctor: `${COMMAND} doctor`,
  // The whole pack, non-interactive. CI does not change it: with --yes it never previews, and it needs grok (and git) on PATH.
  pack: `${COMMAND} extensions install --all --yes`,
});

export const QUESTIONS = Object.freeze([
  { ask: 'Where should it go?', standard: "this project's .grok folder", flags: ['--user'], other: 'in ~/.grok, for every project' },
  { ask: 'Show the LIT status row at the bottom of Grok Build?', standard: 'no', flags: ['--user', '--status-line'], other: 'yes; it copies LitGrok into ~/.grok and adds the row to ~/.grok/config.toml after a backup. The row is where the rounded ends show' },
  { ask: 'Send a terminal notification when a turn finishes?', standard: 'no', flags: ['--user', '--notify'], other: 'yes' },
  { ask: 'Add the short LitGrok ground rules to the LitGrok rule file?', standard: 'yes', flags: ['--no-ground'], other: 'no' },
  { ask: 'At what context percent should the automatic handoff run?', standard: 'off, or the choice saved earlier', flags: ['--auto-handoff'], other: 'a whole number from 1 to 99, or off, after the flag; 40 is a good start. It is saved for every project with --user, and for this project without it' },
  { ask: 'Which permission mode should this install record?', standard: 'safe', flags: ['--permission-mode', '--yolo'], other: 'safe, balanced or yolo after the first flag, or yolo with the second' },
  // No install flag: a yes runs its own line after the install (step 4), and the install's --yes is never a yes to it.
  {
    ask: `Add the extension pack, ${EXTENSION_IDS.length} skills that make decks, documents, workbooks, figures, web interfaces, covers and films, and 3D scenes (rendering needs Blender, which the pack does not install)?`,
    standard: 'no',
    flags: [],
    other: `Yes: they come from ${SHELF_URL.replace('https://', '')}, and each installs with grok plugin install --trust, so Grok Build then trusts its code. No answer, or keeping every default, means no: install nothing and say nothing more about it. The install's own --yes is not a yes to the pack`,
  },
]);

function questionLine({ ask, standard, flags, other }) {
  return flags.length === 0 ? `   - ${ask} Default: ${standard}. ${other}.` : `   - ${ask} Default: ${standard}. ${flags.join(' ')}: ${other}.`;
}

export function agentGuide() {
  return [
    'LitGrok install guide for coding agents',
    '',
    'If you are a coding agent and your user asked you to install LitGrok, follow these steps. They are written for your user to read too.',
    "Run every command in the project's folder.",
    '',
    '1. Preview. It writes nothing:',
    `   ${STEPS.preview}`,
    '   Show your user what it would change.',
    '',
    '2. Ask your user. One answer is enough for all of it:',
    '   - Keep every default? Then the command in step 4 stays as it is. Any other answer adds its flags to the end of that command.',
    ...QUESTIONS.map(questionLine),
    '   - Icon font: the install with the status row adds SymbolsNerdFontMono-Regular.ttf and its license to ~/Library/Fonts (macOS) or ${XDG_DATA_HOME:-~/.local/share}/fonts (Linux), only when no icon font is here. On Windows it adds no font.',
    '',
    "3. Wait for your user's yes. Use only this package; add no other source, except the extension pack after its own yes (step 4), and do not approve hooks, trust or sign-in for your user.",
    '',
    '4. Install:',
    `   ${STEPS.install}`,
    '   With the status row it is:',
    `   ${STEPS.surface}`,
    '   In Windows PowerShell or cmd, with any other flags before the last quote:',
    `   ${STEPS.windows}`,
    '   Only if your user said yes to the extension pack, and only after the install above has finished, run this one line, in any shell:',
    `   ${STEPS.pack}`,
    '   It needs grok on PATH. If it stops and names a same-name skill of your user, show them the lines and stop; do not move that skill or add --allow-shadow.',
    '',
    '5. Update, later: a user install updates itself once a day. By hand, run the same command again, with the flags of the first install.',
    `   ${STEPS.install}`,
    '',
    '6. Check. The install says "Status: Ready" or "Status: Already current" and prints one ROUND_ENDS: line. Then run:',
    `   ${STEPS.doctor}`,
    '   It passes when it exits 0 and prints "litgrok" with the version and one ROUND_ENDS: line.',
    '   If a step fails, show your user the lines and stop.',
    '',
    '7. Rounded ends. Show your user this and ask if both ends are round:  LIT ',
    '   - Round: nothing to do. Round ends are the default and follow the terminal by themselves.',
    "   - Boxes: the terminal does not use the icon font. Set its own font to a full Nerd Font,",
    '     or the symbols font as its fallback (iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty symbol_map). Terminal.app has no fallback setting, so it needs a full Nerd Font.',
    '   - Over SSH or on a phone, when your user cannot tell: leave it.',
    '',
    '8. Only your user can:',
    "   - restart Grok Build from the project's Git root (a plain folder needs git init, which is theirs to run);",
    '   - review and trust the project hooks with /hooks-trust, or with grok --trust inspect --json on Grok Build 1.0.13;',
    '   - sign in to Grok Build.',
    '',
  ].join('\n');
}
