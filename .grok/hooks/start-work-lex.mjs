// A small shell reader for the start-work run guard (start-work-hidden.mjs). It reads a command string the way a
// shell would split it, without running or expanding anything: quotes (single, double, ANSI-C `$'..'`), adjacent pieces,
// backslash escapes, line continuations, comments, `;` `&&` `||` `|` `&` and newlines, redirects, here-docs and
// here-strings, `$(..)`, backticks and `<(..)` (read again as commands of their own), and plain variables the same text
// set before (`D=notes; cd $D`). A part it cannot settle is marked, not guessed: a word with `exp` still holds an
// expansion, and a text it cannot close sets `bad`. The judge treats a marked word in a program or verb position as
// refused. Nothing here reads a file or the environment.

export const SAFE_VARS = new Set(['HOME', 'PWD', 'OLDPWD', 'PATH', 'USER', 'LOGNAME', 'SHELL', 'TMPDIR', 'LANG', 'LC_ALL', 'TERM', 'NODE_ENV', 'CI', 'HOSTNAME', 'RANDOM', 'UID', 'EUID', 'PPID', 'SECONDS', 'LINENO', 'OPTIND', 'REPLY', 'BASH_SOURCE', 'FUNCNAME']);
const ASSIGN = /^([A-Za-z_][A-Za-z0-9_]*)(\+?)=/u;
const MAX_DEPTH = 8;
const MAX_COMMANDS = 4000;

const ANSI_SIMPLE = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };

/** Decodes the inside of `$'..'`. The text stops at the first NUL, as the shell stops it. */
export function decodeAnsiC(body) {
  let out = '';
  for (let at = 0; at < body.length; at += 1) {
    const ch = body[at];
    if (ch !== '\\') {
      out += ch;
      continue;
    }
    const next = body[at + 1];
    if (next === undefined) {
      out += '\\';
      break;
    }
    at += 1;
    if (next in ANSI_SIMPLE) out += ANSI_SIMPLE[next];
    else if (next === 'x' && /^[0-9A-Fa-f]{1,2}/u.test(body.slice(at + 1))) {
      const hex = /^[0-9A-Fa-f]{1,2}/u.exec(body.slice(at + 1))[0];
      out += String.fromCharCode(parseInt(hex, 16));
      at += hex.length;
    } else if (/[0-7]/u.test(next)) {
      const oct = /^[0-7]{1,3}/u.exec(body.slice(at))[0];
      out += String.fromCharCode(parseInt(oct, 8) & 255);
      at += oct.length - 1;
    } else if (next === 'u' || next === 'U') {
      const hex = new RegExp(`^[0-9A-Fa-f]{1,${next === 'u' ? 4 : 8}}`, 'u').exec(body.slice(at + 1))?.[0];
      if (hex) {
        out += String.fromCodePoint(parseInt(hex, 16));
        at += hex.length;
      } else out += `\\${next}`;
    } else if (next === 'c' && body[at + 1] !== undefined) {
      out += String.fromCharCode(body[at + 1].charCodeAt(0) & 31);
      at += 1;
    } else out += `\\${next}`;
    if (out.includes('\0')) return out.slice(0, out.indexOf('\0'));
  }
  return out;
}

const newCommand = (pipeFrom = null) => ({ words: [], redirs: [], here: [], pipeFrom, sub: false });

// The index after the `close` that matches an already read `open`, quotes and nesting read; -1 when unpaired.
function matching(src, from, open, close) {
  let depth = 1;
  for (let at = from; at < src.length; at += 1) {
    const ch = src[at];
    if (ch === '\\') at += 1;
    else if (ch === "'" && open !== '`') {
      const end = src.indexOf("'", at + 1);
      if (end < 0) return -1;
      at = end;
    } else if (ch === '"') {
      for (at += 1; at < src.length && src[at] !== '"'; at += 1) if (src[at] === '\\') at += 1;
    } else if (ch === open && open !== close) depth += 1;
    else if (ch === close) {
      depth -= 1;
      if (depth === 0) return at + 1;
    }
  }
  return -1;
}

/**
 * Reads `src` into commands. `scope` carries what earlier text set: `vars` (a Map of name to a literal text, or null
 * for a name set to something unknown), `home` and `cwd` (placeholders for `$HOME` and `$PWD`). Returns
 * `{ commands, bad }`; every `$(..)`, backtick and `<(..)` body is read again and its commands follow in the list.
 */
export function lex(src, scope, depth = 0) {
  const result = { commands: [], bad: null };
  if (depth > MAX_DEPTH) return { commands: [], bad: 'it nests too deep to read' };
  const s = String(src);
  const vars = scope.vars;
  let i = 0;
  let current = newCommand();
  const pending = [];

  const fail = (why) => {
    result.bad ??= why;
  };
  const nested = (text, sub = true) => {
    const inner = lex(text, { ...scope, vars: new Map(vars) }, depth + 1);
    if (inner.bad) fail(inner.bad);
    for (const command of inner.commands) result.commands.push({ ...command, sub });
  };
  const finish = (pipeTo = false) => {
    const done = current;
    current = newCommand(pipeTo ? done : null);
    if (done.words.length === 0 && done.redirs.length === 0 && done.here.length === 0) {
      // A newline after `|` (its here-doc bodies stand between) does not end the pipeline.
      if (pipeTo || done.pipeFrom) current.pipeFrom = done.pipeFrom;
      return;
    }
    result.commands.push(done);
    if (result.commands.length > MAX_COMMANDS) fail('it has too many commands to read');
    settle(done);
  };
  // What a finished command does to the names the rest of the text can use.
  const settle = (command) => {
    const first = command.words[0]?.text;
    const set = (name, word) => vars.set(name, word && !word.exp ? word.text : null);
    if (first === undefined) return;
    if (['export', 'declare', 'typeset', 'local', 'readonly'].includes(first)) {
      for (const word of command.words.slice(1)) {
        const found = ASSIGN.exec(word.text);
        if (found) set(found[1], { text: word.text.slice(found[0].length), exp: word.exp });
        else if (/^[A-Za-z_]\w*$/u.test(word.text)) vars.set(word.text, vars.get(word.text) ?? null);
      }
      return;
    }
    if (first === 'for' && command.words[1]) vars.set(command.words[1].text, null);
    if (['read', 'readarray', 'mapfile', 'getopts'].includes(first)) for (const word of command.words.slice(1)) if (/^[A-Za-z_]\w*$/u.test(word.text)) vars.set(word.text, null);
    if (first === 'printf') {
      const at = command.words.findIndex((word) => word.text === '-v');
      if (at > 0 && command.words[at + 1]) vars.set(command.words[at + 1].text, null);
    }
    // Plain assignments with no program after them last for the rest of the text.
    let at = 0;
    while (at < command.words.length && ASSIGN.test(command.words[at].raw)) at += 1;
    if (at === command.words.length) {
      for (const word of command.words) {
        const found = ASSIGN.exec(word.raw);
        const value = { text: word.text.slice(word.text.indexOf('=') + 1), exp: word.exp };
        if (found[2] === '+') vars.set(found[1], null);
        else set(found[1], value);
      }
    }
  };

  // One expansion starting at s[i] === '$' (outside or inside double quotes). Appends to the word state `w`.
  const dollar = (w, inQuote) => {
    const next = s[i + 1];
    if (next === '(') {
      if (s[i + 2] === '(') {
        const end = matching(s, i + 3, '(', ')');
        if (end < 0) {
          fail('an arithmetic expansion is not closed');
          i = s.length;
          return;
        }
        w.text += s.slice(i, end);
        w.exp = true;
        i = end;
        return;
      }
      const end = matching(s, i + 2, '(', ')');
      if (end < 0) {
        fail('a $( ) is not closed');
        i = s.length;
        return;
      }
      nested(s.slice(i + 2, end - 1));
      w.text += s.slice(i, end);
      w.exp = true;
      w.subst = true;
      i = end;
      return;
    }
    if (next === '{') {
      const end = matching(s, i + 2, '{', '}');
      if (end < 0) {
        fail('a ${ } is not closed');
        i = s.length;
        return;
      }
      const body = s.slice(i + 2, end - 1);
      const plain = /^([A-Za-z_]\w*)$/u.exec(body);
      const defaults = /^([A-Za-z_]\w*):?=/u.exec(body);
      if (defaults) vars.set(defaults[1], null);
      if (plain) {
        variable(w, plain[1], inQuote, s.slice(i, end));
      } else {
        w.text += s.slice(i, end);
        w.exp = true;
        if (/^!\w+(?:[:#%/^,+=?-]|$)|^\([^)]*P[^)]*\)/u.test(body)) w.indirect = true;
        if (/^\([^)]*e[^)]*\)|^~|^=~|@P$/u.test(body)) w.runs = true;
        for (const name of body.match(/[A-Za-z_]\w*/gu) ?? []) w.vars.push(name);
      }
      i = end;
      return;
    }
    const name = /^(?:[A-Za-z_]\w*|\d|[@*#?$!-])/u.exec(s.slice(i + 1, i + 200))?.[0];
    if (name === undefined) {
      w.text += '$';
      i += 1;
      return;
    }
    variable(w, name, inQuote, s.slice(i, i + 1 + name.length));
    i += 1 + name.length;
  };
  const variable = (w, name, inQuote, rawText) => {
    w.vars.push(name);
    if (vars.has(name) && vars.get(name) !== null) {
      w.text += vars.get(name);
      w.fromVar = true;
      if (!inQuote) w.split = true;
    } else if (SAFE_VARS.has(name) || /^[\d@*#?$!-]$/u.test(name)) {
      w.text += name === 'HOME' ? (scope.home ?? '/home') : name === 'PWD' ? (scope.cwd ?? '/pwd') : name === 'PATH' ? '/usr/bin' : 'x';
    } else {
      w.text += rawText;
      w.exp = true;
      w.fromVar = true;
    }
  };

  const doubleQuoted = (w) => {
    i += 1;
    for (;;) {
      if (i >= s.length) {
        fail('a double quote is not closed');
        return;
      }
      const ch = s[i];
      if (ch === '"') {
        i += 1;
        return;
      }
      if (ch === '\\') {
        const next = s[i + 1];
        if (next === '\n') i += 2;
        else if (next !== undefined && '$`"\\'.includes(next)) {
          w.text += next;
          i += 2;
        } else {
          w.text += '\\';
          i += 1;
        }
      } else if (ch === '$') dollar(w, true);
      else if (ch === '`') backtick(w);
      else {
        w.text += ch;
        i += 1;
      }
    }
  };
  const backtick = (w) => {
    let end = i + 1;
    while (end < s.length && s[end] !== '`') end += s[end] === '\\' ? 2 : 1;
    if (end >= s.length) {
      fail('a backtick is not closed');
      i = s.length;
      return;
    }
    nested(s.slice(i + 1, end).replace(/\\`/gu, '`'));
    w.text += s.slice(i, end + 1);
    w.exp = true;
    w.subst = true;
    i = end + 1;
  };

  const isBreak = (ch) => ch === undefined || /[\s;&|()<>]/u.test(ch);
  const readWord = () => {
    const start = i;
    const w = { runs: false, text: '', raw: '', exp: false, quoted: false, glob: false, vars: [], fromVar: false, split: false, subst: false, indirect: false, qual: null, procsub: false, bare: '' };
    let first = true;
    while (i < s.length) {
      const ch = s[i];
      if (ch === '\\') {
        if (s[i + 1] === '\n') {
          i += 2;
          continue;
        }
        if (s[i + 1] === undefined) {
          i += 1;
          break;
        }
        w.text += s[i + 1];
        w.quoted = true;
        i += 2;
      } else if (ch === "'") {
        const end = s.indexOf("'", i + 1);
        if (end < 0) {
          fail('a single quote is not closed');
          i = s.length;
          break;
        }
        w.text += s.slice(i + 1, end);
        w.quoted = true;
        i = end + 1;
      } else if (ch === '"') {
        w.quoted = true;
        doubleQuoted(w);
      } else if (ch === '$' && s[i + 1] === "'") {
        const end = (() => {
          for (let at = i + 2; at < s.length; at += 1) {
            if (s[at] === '\\') at += 1;
            else if (s[at] === "'") return at;
          }
          return -1;
        })();
        if (end < 0) {
          fail('an ANSI-C quote is not closed');
          i = s.length;
          break;
        }
        w.text += decodeAnsiC(s.slice(i + 2, end));
        w.quoted = true;
        w.ansi = true;
        i = end + 1;
      } else if (ch === '$' && s[i + 1] === '"') {
        i += 1;
        w.quoted = true;
        doubleQuoted(w);
      } else if (ch === '$') {
        dollar(w, false);
        w.bare += '$';
      } else if (ch === '`') {
        backtick(w);
        w.bare += '`';
      } else if ((ch === '<' || ch === '>') && s[i + 1] === '(') {
        const end = matching(s, i + 2, '(', ')');
        if (end < 0) {
          fail('a process substitution is not closed');
          i = s.length;
          break;
        }
        nested(s.slice(i + 2, end - 1));
        w.text += s.slice(i, end);
        w.exp = true;
        w.procsub = true;
        i = end;
      } else if (isBreak(ch)) {
        // A zsh glob qualifier, `*(e:..:)`, is read as one word, so the code in it is seen.
        if (ch === '(' && w.glob && !w.quoted) {
          const end = matching(s, i + 1, '(', ')');
          if (end > 0) {
            w.qual = s.slice(i + 1, end - 1);
            w.text += s.slice(i, end);
            w.glob = true;
            i = end;
            continue;
          }
        }
        break;
      } else {
        w.text += ch;
        w.bare += ch;
        if (ch === '*' || ch === '?') w.glob = true;
        i += 1;
      }
      first = false;
    }
    void first;
    w.raw = s.slice(start, i);
    // A glob pattern a variable brings in (`x='*(e:..:)'; ls $x`) is read by zsh when it expands the word unquoted.
    if (w.fromVar && !w.quoted && /[*?\]]\(/u.test(w.text) && w.qual === null) w.qual = w.text.slice(w.text.indexOf('(') + 1);
    if (/\[[^\]\s]+\]/u.test(w.bare)) w.glob = true;
    if (/\{[^{}\s]*(?:,|\.\.)[^{}\s]*\}/u.test(w.bare)) w.exp = true;
    return w;
  };
  const push = (w) => {
    if (w.split && !w.quoted && /\s/u.test(w.text.trim()) && !w.subst) {
      for (const part of w.text.trim().split(/\s+/u)) current.words.push({ ...w, text: part, split: false });
      return;
    }
    if (w.split && w.text.trim() === '' && !w.quoted && !w.exp) return;
    current.words.push(w);
  };

  const readHeredocs = () => {
    while (pending.length) {
      const { command, delimiter, strip, quoted } = pending.shift();
      const lines = [];
      for (;;) {
        if (i >= s.length) break;
        let end = s.indexOf('\n', i);
        if (end < 0) end = s.length;
        const line = s.slice(i, end);
        i = Math.min(end + 1, s.length);
        if ((strip ? line.replace(/^\t+/u, '') : line) === delimiter) break;
        lines.push(strip ? line.replace(/^\t+/u, '') : line);
        if (end >= s.length) break;
      }
      command.here.push({ kind: 'doc', text: lines.join('\n'), quoted });
    }
  };

  const redirect = (fd) => {
    let op = '';
    for (const candidate of ['<<<', '<<-', '<<', '<&', '<>', '<', '>>', '>&', '>|', '>']) {
      if (s.startsWith(candidate, i)) {
        op = candidate;
        break;
      }
    }
    i += op.length;
    while (s[i] === ' ' || s[i] === '\t') i += 1;
    if ((op === '>&' || op === '<&') && /^(?:\d+|-)/u.test(s.slice(i))) {
      i += /^(?:\d+|-)/u.exec(s.slice(i))[0].length;
      return;
    }
    if (isBreak(s[i]) && !(s[i] === '<' && s[i + 1] === '(')) return;
    const target = readWord();
    if (op === '<<' || op === '<<-') {
      pending.push({ command: current, delimiter: target.text, strip: op === '<<-', quoted: target.quoted });
      current.redirs.push({ op, fd, target });
      return;
    }
    if (op === '<<<') current.here.push({ kind: 'string', text: target.text, quoted: target.quoted, exp: target.exp });
    current.redirs.push({ op, fd, target });
  };

  while (i < s.length) {
    const ch = s[i];
    if (ch === ' ' || ch === '\t' || ch === '\r') {
      i += 1;
    } else if (ch === '\\' && s[i + 1] === '\n') {
      i += 2;
    } else if (ch === '\n') {
      finish();
      i += 1;
      readHeredocs();
    } else if (ch === '#' && (i === 0 || /[\s;&|()]/u.test(s[i - 1]))) {
      while (i < s.length && s[i] !== '\n') i += 1;
    } else if (ch === ';') {
      finish();
      i += s[i + 1] === ';' || s[i + 1] === '&' ? 2 : 1;
    } else if (ch === '&') {
      if (s[i + 1] === '>') {
        i += 1;
        const fdLess = true;
        void fdLess;
        redirect(null);
      } else {
        finish();
        i += s[i + 1] === '&' ? 2 : 1;
      }
    } else if (ch === '|') {
      const both = s[i + 1] === '&';
      finish(s[i + 1] !== '|');
      i += s[i + 1] === '|' || both ? 2 : 1;
    } else if (ch === '(' || ch === ')') {
      finish();
      i += 1;
    } else if ((ch === '<' || ch === '>') && s[i + 1] !== '(') {
      redirect(null);
    } else {
      const w = readWord();
      if (w.raw === '' && !w.text) {
        i += 1;
        continue;
      }
      // `2>file`, `0< file`: a bare number right before a redirect is its descriptor.
      if (/^\d+$/u.test(w.raw) && (s[i] === '<' || s[i] === '>') && s[i + 1] !== '(') {
        redirect(Number(w.raw));
        continue;
      }
      push(w);
    }
  }
  finish();
  readHeredocs();
  return result;
}

/** A fresh scope for `lex`: `home` and `cwd` fill `$HOME` and `$PWD`. */
export const newScope = ({ home = null, cwd = null } = {}) => ({ vars: new Map(), home, cwd });
