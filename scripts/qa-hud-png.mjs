// Terminal screenshots for the HUD captures: the ANSI text a real tmux pane drew becomes a cell grid, then HTML, then a
// PNG from headless Chrome (started with a mock keychain and a basic password store, so no keychain dialog can appear).
// Block, box and cap glyphs are drawn as shapes, so they tile without gaps at any line height. Used by qa-hud.mjs only.
import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

export const CHROME = process.env.QA_HUD_CHROME || '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FONT_DIR = process.env.QA_HUD_FONT_DIR || join(homedir(), 'Library/Fonts');
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

const THEME = {
  window: '#1a1124', bar: '#231732', edge: '#3b2953', title: '#a593bd', fg: '#e9e0f5', bg: '#1a1124',
  rail: ['#ff2d95', '#b48cff', '#00e5ff'], dots: ['#ff5f8f', '#ffc66b', '#5fe1a0'],
  ansi: ['#2b2039', '#ff5c8a', '#4fe0a5', '#ffcc66', '#7aa2ff', '#d18cff', '#5fe1ff', '#d9cfe6',
    '#6f5d86', '#ff86a8', '#82f3c6', '#ffe08a', '#a3c0ff', '#e3b0ff', '#93efff', '#ffffff'],
};

const CUBE = [0, 95, 135, 175, 215, 255];
const hex = (r, g, b) => `#${[r, g, b].map((value) => value.toString(16).padStart(2, '0')).join('')}`;
function color256(n) {
  if (n < 16) return THEME.ansi[n];
  if (n < 232) { const i = n - 16; return hex(CUBE[Math.floor(i / 36)], CUBE[Math.floor(i / 6) % 6], CUBE[i % 6]); }
  const level = 8 + (n - 232) * 10;
  return hex(level, level, level);
}

const ZERO = (cp) => (cp >= 0x300 && cp <= 0x36f) || cp === 0x200d || (cp >= 0xfe00 && cp <= 0xfe0f) || (cp >= 0x1f3fb && cp <= 0x1f3ff) || cp === 0x200b;
const WIDE = (cp) => (cp >= 0x1100 && cp <= 0x115f) || (cp >= 0x2e80 && cp <= 0x303e) || (cp >= 0x3041 && cp <= 0x33ff) || (cp >= 0x3400 && cp <= 0x4dbf)
  || (cp >= 0x4e00 && cp <= 0x9fff) || (cp >= 0xac00 && cp <= 0xd7a3) || (cp >= 0xff00 && cp <= 0xff60) || (cp >= 0x1f300 && cp <= 0x1f64f)
  || (cp >= 0x1f680 && cp <= 0x1f6ff) || (cp >= 0x1f900 && cp <= 0x1f9ff) || (cp >= 0x1fa70 && cp <= 0x1faff) || (cp >= 0x20000 && cp <= 0x3fffd);
const cellWidth = (cp) => (ZERO(cp) ? 0 : WIDE(cp) ? 2 : 1);

const fresh = () => ({ fg: null, bg: null, bold: false, dim: false, italic: false, underline: false, inverse: false });

/** ANSI text to rows of cells `{ ch, w, fg, bg, bold, ... }`, hard-wrapped at `cols` like a terminal of that width. */
export function parseAnsi(source, { cols = 0 } = {}) {
  const text = source.replace(/\r\n/gu, '\n');
  const lines = [[]];
  let style = fresh();
  let col = 0;
  const line = () => lines[lines.length - 1];
  const newline = () => { lines.push([]); col = 0; };
  const sgr = (params) => {
    const p = params.length ? params.split(/[;:]/u).map((value) => (value === '' ? 0 : Number(value))) : [0];
    for (let i = 0; i < p.length; i += 1) {
      const c = p[i];
      if (c === 0) style = fresh();
      else if (c === 1) style.bold = true;
      else if (c === 2) style.dim = true;
      else if (c === 3) style.italic = true;
      else if (c === 4) style.underline = true;
      else if (c === 7) style.inverse = true;
      else if (c === 22) { style.bold = false; style.dim = false; }
      else if (c === 23) style.italic = false;
      else if (c === 24) style.underline = false;
      else if (c === 27) style.inverse = false;
      else if (c >= 30 && c <= 37) style.fg = THEME.ansi[c - 30];
      else if (c >= 90 && c <= 97) style.fg = THEME.ansi[c - 90 + 8];
      else if (c >= 40 && c <= 47) style.bg = THEME.ansi[c - 40];
      else if (c >= 100 && c <= 107) style.bg = THEME.ansi[c - 100 + 8];
      else if (c === 39) style.fg = null;
      else if (c === 49) style.bg = null;
      else if (c === 38 || c === 48) {
        let value = null;
        if (p[i + 1] === 5) { value = color256(p[i + 2] ?? 0); i += 2; } else if (p[i + 1] === 2) { value = hex(p[i + 2] ?? 0, p[i + 3] ?? 0, p[i + 4] ?? 0); i += 4; }
        if (c === 38) style.fg = value; else style.bg = value;
      }
    }
  };
  const put = (ch, w) => {
    if (cols && col + w > cols) newline();
    const row = line();
    while (row.length < col) row.push({ ch: ' ', w: 1, ...fresh() });
    row.splice(col, w, { ch, w, ...style }, ...(w === 2 ? [{ ch: '', w: 0, ...style }] : []));
    col += w;
  };
  for (let i = 0; i < text.length;) {
    const c = text[i];
    if (c === '\u001b') {
      const rest = text.slice(i);
      let found = /^\u001b\[([0-9;:?]*)([@-~])/u.exec(rest);
      if (found) {
        if (found[2] === 'm') sgr(found[1]);
        else if (found[2] === 'G') col = Math.max(0, Number(found[1] || 1) - 1);
        else if (found[2] === 'C') col += Number(found[1] || 1);
        else if (found[2] === 'K') line().length = Math.min(line().length, col);
        i += found[0].length;
        continue;
      }
      found = /^\u001b\][^\u0007\u001b]*(?:\u0007|\u001b\\)/u.exec(rest);
      i += found ? found[0].length : 2;
      continue;
    }
    if (c === '\n') { newline(); i += 1; continue; }
    if (c === '\r') { col = 0; i += 1; continue; }
    const cp = text.codePointAt(i);
    const ch = String.fromCodePoint(cp);
    i += ch.length;
    if (cp < 0x20) continue;
    const w = cellWidth(cp);
    if (w === 0) {
      const row = line();
      const prev = row[col - 1]?.w === 0 ? row[col - 2] : row[col - 1];
      if (prev) prev.ch += ch;
      continue;
    }
    put(ch, w);
  }
  while (lines.length > 1 && lines[lines.length - 1].length === 0) lines.pop();
  return lines;
}

const esc = (value) => value.replace(/&/gu, '&amp;').replace(/</gu, '&lt;').replace(/>/gu, '&gt;');
const BLOCK = { '█': 'inset:0', '▀': 'left:0;right:0;top:0;bottom:50%', '▄': 'left:0;right:0;top:50%;bottom:0', '▌': 'left:0;right:50%;top:0;bottom:0', '▐': 'left:50%;right:0;top:0;bottom:0' };
[...'▁▂▃▄▅▆▇'].forEach((ch, i) => { BLOCK[ch] = `left:0;right:0;bottom:0;height:${((i + 1) / 8) * 100}%`; });
[...'▏▎▍▌▋▊▉'].forEach((ch, i) => { BLOCK[ch] = `left:0;top:0;bottom:0;width:${((i + 1) / 8) * 100}%`; });
const SHADE = { '░': 0.25, '▒': 0.5, '▓': 0.75 };
const CAPS = {
  '': 'left:8%;right:0;top:12%;bottom:12%;border-radius:100% 0 0 100% / 50% 0 0 50%',
  '': 'left:0;right:8%;top:12%;bottom:12%;border-radius:0 100% 100% 0 / 0 50% 50% 0',
  '': 'inset:0;clip-path:polygon(0 0,100% 50%,0 100%)',
  '': 'inset:0;clip-path:polygon(100% 0,0 50%,100% 100%)',
};
const ARMS = { '│': '1010', '─': '0101', '┌': '0110', '┐': '0011', '└': '1100', '┘': '1001', '├': '1110', '┤': '1011', '┬': '0111', '┴': '1101', '┼': '1111', '━': '0101', '┃': '1010' };
const HALF = 'calc(50% - var(--t)/2)';
const ROUND = {
  '╭': `left:${HALF};top:${HALF};right:0;bottom:0;border-width:var(--t) 0 0 var(--t);border-top-left-radius:5px`,
  '╮': `left:0;right:${HALF};top:${HALF};bottom:0;border-width:var(--t) var(--t) 0 0;border-top-right-radius:5px`,
  '╰': `left:${HALF};top:0;right:0;bottom:${HALF};border-width:0 0 var(--t) var(--t);border-bottom-left-radius:5px`,
  '╯': `left:0;right:${HALF};top:0;bottom:${HALF};border-width:0 var(--t) var(--t) 0;border-bottom-right-radius:5px`,
};
function armsHtml(code, fg, heavy) {
  const [u, r, d, l] = [...code].map((value) => value === '1');
  const t = heavy ? 'calc(var(--t) * 2)' : 'var(--t)';
  const centre = `calc(50% - ${t}/2)`;
  const vertical = (top, bottom) => `<i class="b" style="left:${centre};width:${t};top:${top};bottom:${bottom};background:${fg}"></i>`;
  const horizontal = (left, right) => `<i class="b" style="top:${centre};height:${t};left:${left};right:${right};background:${fg}"></i>`;
  return [u && vertical('0', centre), d && vertical(centre, '0'), l && horizontal('0', centre), r && horizontal(centre, '0')].filter(Boolean).join('');
}

function cellHtml(cell) {
  let fg = cell.fg ?? THEME.fg;
  let bg = cell.bg;
  if (cell.inverse) { const swap = fg; fg = bg ?? THEME.bg; bg = swap; }
  const css = [`color:${fg}`];
  if (cell.bold) css.push('font-weight:700');
  if (cell.dim) css.push('opacity:.55');
  if (cell.italic) css.push('font-style:italic');
  if (cell.underline) css.push('text-decoration:underline', 'text-underline-offset:3px');
  const back = bg ? `<i class="b" style="background:${bg}"></i>` : '';
  const wrap = (inner) => `<b class="c w1" style="${css.join(';')}">${back}${inner}</b>`;
  if (ARMS[cell.ch]) return wrap(armsHtml(ARMS[cell.ch], fg, cell.ch === '━' || cell.ch === '┃'));
  if (ROUND[cell.ch]) return wrap(`<i class="b" style="${ROUND[cell.ch]};border-style:solid;border-color:${fg};box-sizing:border-box"></i>`);
  const shape = BLOCK[cell.ch] ?? CAPS[cell.ch];
  if (shape) return wrap(`<i class="b" style="inset:auto;${shape};background:${fg}"></i>`);
  if (SHADE[cell.ch]) return wrap(`<i class="b" style="inset:0;background:${fg};opacity:${SHADE[cell.ch] * 0.6}"></i>`);
  if (cell.ch.length === 1 && cell.ch.charCodeAt(0) < 0x7f && !bg) return null;
  const emoji = /\p{Extended_Pictographic}/u.test(cell.ch) && cell.w === 2;
  return `<b class="c w${cell.w}${emoji ? ' e' : ''}" style="${css.join(';')}">${back}<span>${esc(cell.ch)}</span></b>`;
}

function lineHtml(cells) {
  let out = '';
  let run = null;
  const flush = () => { if (run) { out += `<span style="${run.css}">${esc(run.text)}</span>`; run = null; } };
  for (const cell of cells) {
    if (cell.w === 0) continue;
    const shaped = cellHtml(cell);
    if (shaped !== null) { flush(); out += shaped; continue; }
    const css = `color:${cell.inverse ? THEME.bg : cell.fg ?? THEME.fg}${cell.bold ? ';font-weight:700' : ''}${cell.dim ? ';opacity:.55' : ''}${cell.italic ? ';font-style:italic' : ''}${cell.underline ? ';text-decoration:underline' : ''}`;
    if (run && run.css === css) run.text += cell.ch;
    else { flush(); run = { css, text: cell.ch }; }
  }
  flush();
  return `<div class="l">${out || ' '}</div>`;
}

const fontFace = (family, weight, file) => (existsSync(join(FONT_DIR, file)) ? `@font-face{font-family:${family};font-weight:${weight};src:url("${pathToFileURL(join(FONT_DIR, file)).href}")}` : '');

/** One page holding every job as a terminal window, in a wrapping row layout. */
export function pageHtml(jobs, { fontSize = 15 } = {}) {
  const lh = Math.round(fontSize * 1.42);
  const windows = jobs.map((job, n) => {
    const width = Math.max(44, job.cols || 0, ...job.lines.map((row) => row.length));
    const body = job.lines.map(lineHtml).join('');
    const bar = `<div class="bar"><i style="background:${THEME.dots[0]}"></i><i style="background:${THEME.dots[1]}"></i><i style="background:${THEME.dots[2]}"></i><div class="t">${esc(job.title || '')}</div></div>`;
    return `<section id="w${n}" class="win" style="--cols:${width}"><div class="rail"></div>${bar}<div class="term">${body}</div></section>`;
  }).join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
${fontFace('TermMono', 400, 'JetBrainsMonoNerdFontMono-Regular.ttf')}
${fontFace('TermMono', 700, 'JetBrainsMonoNerdFontMono-Bold.ttf')}
${fontFace('TermKo', 400, 'D2CodingLigatureNerdFontMono-Regular.ttf')}
${fontFace('TermKo', 700, 'D2CodingLigatureNerdFontMono-Bold.ttf')}
html,body{margin:0;background:#0d0814}
body{padding:28px;display:flex;flex-wrap:wrap;align-items:flex-start;gap:28px}
#sheet{display:flex;flex-wrap:wrap;align-items:flex-start;gap:28px;width:max-content;max-width:2600px}
.win{position:relative;border-radius:12px;background:${THEME.window};border:1px solid ${THEME.edge};overflow:hidden}
.rail{height:2px;background:linear-gradient(90deg,${THEME.rail.join(',')})}
.bar{height:34px;display:flex;align-items:center;gap:8px;padding:0 14px;background:${THEME.bar};border-bottom:1px solid ${THEME.edge};position:relative}
.bar i{width:12px;height:12px;border-radius:50%;display:block;opacity:.9}
.bar .t{position:absolute;left:0;right:0;text-align:center;font:600 12.5px/34px TermMono,monospace;color:${THEME.title};letter-spacing:.04em}
.term{font-family:TermMono,TermKo,"Apple SD Gothic Neo","Apple Color Emoji",monospace;font-size:${fontSize}px;line-height:${lh}px;color:${THEME.fg};padding:16px 22px;
  font-variant-ligatures:none;-webkit-font-smoothing:antialiased;width:calc(var(--cols) * 1ch);box-sizing:content-box;--t:1.3px}
.l{white-space:pre;height:${lh}px}
.c{position:relative;display:inline-block;height:${lh}px;vertical-align:top;text-align:center}
.c.w1{width:1ch}.c.w2{width:2ch}
.c span{position:relative}
.c.w2:not(.e){display:inline-flex;align-items:center;justify-content:center}
.c.e span{font-family:"Apple Color Emoji";font-size:.92em}
.b{position:absolute;inset:0;display:block}
</style></head><body><div id="sheet">${windows}</div></body></html>`;
}

async function openChrome(profileDir) {
  mkdirSync(profileDir, { recursive: true });
  const portFile = join(profileDir, 'DevToolsActivePort');
  rmSync(portFile, { force: true });
  const proc = spawn(CHROME, ['--headless=new', '--use-mock-keychain', '--password-store=basic', `--user-data-dir=${profileDir}`, '--remote-debugging-port=0',
    '--no-first-run', '--no-default-browser-check', '--hide-scrollbars', '--allow-file-access-from-files', '--font-render-hinting=none', 'about:blank'], { stdio: 'ignore' });
  let port;
  let path;
  for (let i = 0; i < 400 && !(port && path); i += 1) {
    if (existsSync(portFile)) [port, path] = readFileSync(portFile, 'utf8').trim().split('\n');
    if (!(port && path)) await sleep(50);
  }
  if (!port || !path) { proc.kill(); throw new Error('Chrome reported no DevTools port'); }
  const socket = new WebSocket(`ws://127.0.0.1:${port}${path}`);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let counter = 0;
  const waiting = new Map();
  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (!message.id || !waiting.has(message.id)) return;
    const { done, fail } = waiting.get(message.id);
    waiting.delete(message.id);
    if (message.error) fail(new Error(JSON.stringify(message.error))); else done(message.result);
  };
  const send = (method, params = {}, sessionId) => new Promise((done, fail) => {
    counter += 1;
    waiting.set(counter, { done, fail });
    socket.send(JSON.stringify({ id: counter, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  return {
    pid: proc.pid,
    async page(url, { width, height, scale }) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const call = (method, params) => send(method, params, sessionId);
      await call('Page.enable');
      await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
      await call('Page.navigate', { url });
      for (let i = 0; i < 200; i += 1) {
        const state = await call('Runtime.evaluate', { expression: 'document.readyState', returnByValue: true });
        if (state.result.value === 'complete') break;
        await sleep(50);
      }
      return {
        async eval(expression) {
          const result = await call('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
          if (result.exceptionDetails) throw new Error(JSON.stringify(result.exceptionDetails).slice(0, 400));
          return result.result.value;
        },
        async shot(clip) {
          const result = await call('Page.captureScreenshot', { format: 'png', captureBeyondViewport: true, clip: { ...clip, scale: 1 } });
          return Buffer.from(result.data, 'base64');
        },
      };
    },
    async close() {
      try { await send('Browser.close'); } catch { /* already gone */ }
      socket.close();
      proc.kill();
      await sleep(300);
      // A Chrome that ignored the polite stop is ended for good, so it is never left behind untracked.
      try { process.kill(proc.pid, 0); proc.kill('SIGKILL'); await sleep(200); } catch { /* already gone */ }
    },
  };
}

/**
 * Renders each job `{ text, cols, title, out }` to its own PNG (2x) and, when `sheet` is given, every job into one labelled
 * sheet (1x). `work` is a folder this call may fill and the caller removes. Returns `{ files, sheet }` or throws.
 */
export async function renderPngs(jobs, { work, sheet = null, fontSize = 15, onChrome = () => {}, onClosed = () => {} }) {
  const prepared = jobs.map((job) => ({ ...job, lines: parseAnsi(job.text, { cols: job.cols }) }));
  mkdirSync(work, { recursive: true });
  const html = join(work, 'page.html');
  writeFileSync(html, pageHtml(prepared, { fontSize }));
  if (!existsSync(CHROME)) throw new Error(`Chrome not found at ${CHROME} (set QA_HUD_CHROME)`);
  const chrome = await openChrome(join(work, 'profile'));
  onChrome(chrome.pid);
  try {
    const files = [];
    const single = await chrome.page(pathToFileURL(html).href, { width: 2800, height: 1400, scale: 2 });
    await single.eval('document.fonts.ready.then(() => new Promise((done) => setTimeout(done, 150)))');
    for (const [n, job] of prepared.entries()) {
      const box = await single.eval(`(() => { const r = document.getElementById("w${n}").getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }; })()`);
      mkdirSync(dirname(resolve(job.out)), { recursive: true });
      writeFileSync(job.out, await single.shot({ x: box.x, y: box.y, width: box.w, height: box.h }));
      files.push(job.out);
    }
    if (sheet) {
      const flat = await chrome.page(pathToFileURL(html).href, { width: 2800, height: 1400, scale: 1 });
      await flat.eval('document.fonts.ready.then(() => new Promise((done) => setTimeout(done, 150)))');
      const box = await flat.eval('(() => { const r = document.getElementById("sheet").getBoundingClientRect(); return { x: r.x + scrollX, y: r.y + scrollY, w: r.width, h: r.height }; })()');
      writeFileSync(sheet, await flat.shot({ x: Math.max(0, box.x - 28), y: Math.max(0, box.y - 28), width: box.w + 56, height: box.h + 56 }));
    }
    return { files, sheet };
  } finally {
    await chrome.close();
    // The pid is gone now and may be reused, so it leaves the caller's kill list before anything can signal it.
    onClosed(chrome.pid);
    rmSync(join(work, 'profile'), { recursive: true, force: true });
  }
}
