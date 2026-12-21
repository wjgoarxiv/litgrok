// Whether LitGrok's pills, gauges and buttons end in round caps (U+E0B6, U+E0B4). Every surface asks here, so one
// terminal shows one shape.
//
// The user's LITGROK_HUD_GLYPHS decides first, then the choice `litgrok install --glyphs` saved. Otherwise they are
// round in a terminal known to draw the caps itself, or when a font on this machine has them, told by font file names
// alone. Over SSH the fonts here are not the ones on screen.

import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { isAbsolute, join } from 'node:path';

const FONT_FILE = /\.(?:ttf|otf|ttc)$/iu;
const ICON_FONT = /[Nn]erd[ _-]?[Ff]ont|[A-Za-z0-9 _-]NF[MP]?[ _.-]/u;
// Font folders hold hundreds of files; a folder with more than this is not searched to its end.
const MAX_NAMES = 4000;
const MAX_DEPTH = 3;
const OWN_CAPS = new Set(['vscode', 'wezterm', 'ghostty']);
const MAX_SETTINGS_BYTES = 4096;
const SETTING_WORDS = Object.freeze({ auto: 'auto', round: 'round', nerd: 'round', square: 'square', basic: 'square', ascii: 'square' });

export const GLYPH_CHOICES = Object.freeze(['auto', 'round', 'square']);
export const HUD_SETTINGS_SCHEMA = 'litgrok.hud/v1';

export function hudSettingsPath(env = process.env) {
  return join(env.HOME || env.USERPROFILE || homedir(), '.grok', 'litgrok-hud.json');
}

export const HUD_DEPTHS = Object.freeze(['truecolor', '256']);

/** What the installer saved for the status row. A missing or unreadable file reads as auto and no recorded depth. */
export function readHudSettings(env = process.env) {
  const settings = { glyphs: 'auto', fontCheckedAt: null, depth: null };
  try {
    const path = hudSettingsPath(env);
    const status = lstatSync(path);
    if (!status.isFile() || status.size > MAX_SETTINGS_BYTES) return settings;
    const saved = JSON.parse(readFileSync(path, 'utf8'));
    if (saved?.schema !== HUD_SETTINGS_SCHEMA) return settings;
    if (GLYPH_CHOICES.includes(saved.glyphs)) settings.glyphs = saved.glyphs;
    if (Number.isFinite(Date.parse(saved.fontCheckedAt))) settings.fontCheckedAt = saved.fontCheckedAt;
    if (HUD_DEPTHS.includes(saved.depth)) settings.depth = saved.depth;
  } catch {
    return { glyphs: 'auto', fontCheckedAt: null, depth: null };
  }
  return settings;
}

function fontFolders(env, platform) {
  const home = env.HOME || env.USERPROFILE || homedir();
  if (platform === 'darwin') return [join(home, 'Library', 'Fonts'), '/Library/Fonts'];
  if (platform === 'win32') {
    return [[env.LOCALAPPDATA, 'Microsoft', 'Windows', 'Fonts'], [env.WINDIR, 'Fonts']].flatMap(([base, ...rest]) => (base ? [join(base, ...rest)] : []));
  }
  return [join(isAbsolute(env.XDG_DATA_HOME ?? '') ? env.XDG_DATA_HOME : join(home, '.local', 'share'), 'fonts'), join(home, '.fonts'), '/usr/local/share/fonts', '/usr/share/fonts'];
}

/** Whether a font file named like an icon font is installed. No link is followed and no font is opened. */
export function hasIconFont(env = process.env, { platform = process.platform, folders = fontFolders(env, platform), limit = MAX_NAMES } = {}) {
  let left = limit;
  let level = folders;
  for (let depth = 0; depth <= MAX_DEPTH && level.length > 0; depth += 1) {
    const below = [];
    for (const folder of level) {
      let entries;
      try {
        entries = readdirSync(folder, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        if (left <= 0) return false;
        left -= 1;
        if (entry.isDirectory()) below.push(join(folder, entry.name));
        else if (entry.isFile() && FONT_FILE.test(entry.name) && ICON_FONT.test(entry.name)) return true;
      }
    }
    level = below;
  }
  return false;
}

/** The choice in force and where it comes from: 'environment', 'saved' or 'auto'. */
export function glyphChoice(env = process.env) {
  const setting = env.LITGROK_HUD_GLYPHS;
  if (Object.hasOwn(SETTING_WORDS, setting ?? '')) return { choice: SETTING_WORDS[setting], from: 'environment' };
  // Round is the look: a choice an older install saved reads as auto, and only the variable above turns it off.
  return { choice: 'auto', from: 'auto' };
}

/** The narrowest terminal that draws the card; below it the status command draws its one-line row. */
export const MIN_CARD_CELLS = 35;

// Terminal programmes that draw 24-bit colour; most set COLORTERM too, and a host may pass on only part of the environment.
const TRUECOLOR_PROGRAMS = new Set(['iterm.app', 'wezterm', 'ghostty', 'vscode', 'hyper']);

/** Whether the environment says the terminal draws 24-bit colour: COLORTERM, or a programme or TERM known to. */
export function announcesTruecolor(env = process.env) {
  return /truecolor|24bit/iu.test(env.COLORTERM ?? '') || Boolean(env.WT_SESSION) || Boolean(env.KITTY_WINDOW_ID)
    || TRUECOLOR_PROGRAMS.has((env.TERM_PROGRAM ?? '').toLowerCase()) || /(?:^|-)(?:direct|truecolor|kitty|ghostty)$/u.test(env.TERM ?? '');
}

/**
 * The colour depth of the status command: 0 for none, else 16, 256 or 24.
 *   1. LITGROK_HUD_COLOR forces a depth (0, 16, 256, 24 or truecolor), and NO_COLOR means none.
 *   2. A terminal that announces truecolor gets 24-bit colour.
 *   3. `recorded` is what `install --user --status-line` saw in the user's real terminal ('256' or 'truecolor'). Grok
 *      Build runs the status command and may pass on little of the environment, so the install is the one place that
 *      can tell a 256-colour terminal from the others.
 *   4. Otherwise the command cannot tell, and draws what it always drew: 24-bit colour. TERM saying 256 colours is not
 *      proof, since truecolor terminals say that too.
 */
export function hudDepth(env = process.env, recorded = null) {
  const setting = env.LITGROK_HUD_COLOR;
  if (setting === '0' || Object.hasOwn(env, 'NO_COLOR')) return 0;
  if (setting === '16') return 16;
  if (setting === '256') return 256;
  if (setting === '24' || setting === 'truecolor') return 24;
  if (announcesTruecolor(env)) return 24;
  return recorded === '256' ? 256 : 24;
}

/**
 * Terminal.app's default profile is light and it is 256-only, yet it names no background. A 256-colour depth that was
 * only recorded or defaulted there keeps the plain rows; LITGROK_HUD_COLOR=256 or a COLORFGBG that says dark (any
 * COLORFGBG: a light one already gets the plain rows) is the user's opt-in to the card. A value the product does not
 * know is no opt-in.
 */
export function plainOnAppleTerminal(env = process.env, depth = hudDepth(env)) {
  return depth === 256 && env.LITGROK_HUD_COLOR !== '256' && env.TERM_PROGRAM === 'Apple_Terminal' && !env.COLORFGBG;
}

/** A terminal known to draw the round ends itself, whatever its font. */
export function drawsOwnCaps(env = process.env) {
  return Boolean(env.WT_SESSION) || OWN_CAPS.has((env.TERM_PROGRAM ?? '').toLowerCase())
    || env.TERM === 'xterm-kitty' || Boolean(env.KITTY_WINDOW_ID);
}

export function drawsRoundCaps(env = process.env, iconFont = () => hasIconFont(env)) {
  const { choice } = glyphChoice(env);
  if (choice !== 'auto') return choice === 'round';
  if (drawsOwnCaps(env)) return true;
  return !env.SSH_CONNECTION && iconFont();
}
