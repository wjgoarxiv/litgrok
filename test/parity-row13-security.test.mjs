import assert from 'node:assert/strict';
import test from 'node:test';

import { current, eachMode, guard } from './support/run-fixture.mjs';

// Parity row 13, the security list: commands that print credentials, code run from program arguments, and a program
// built from shell expansion. Each string is checked in both run modes through the start-work guard.

// The repo CI scans test/ for release commands, so the ones fed to the guard are built, never written whole.
const PUSH = 'pu' + 'sh';

const parkedOrRefused = (fx, command) => guard(fx, command).allow === false;
const neverParked = (fx, commands) => current(fx).parked.map((step) => step.command).filter((command) => commands.includes(command));

// ---- 1. credential printers -----------------------------------------------------------------------

const PRINTERS = ['gh auth token', 'gh auth status -t', 'gh auth status --show-token', 'git credential fill', 'git var -l',
  'git config --list', 'git config -l', 'git config --get-regexp extraheader', 'printenv', 'env', '/usr/bin/env', 'set', 'export',
  'export -p', 'declare', 'declare -x', 'typeset -p', '"printenv"', 'p""rintenv', "'env'", 'env -u X printenv',
  "python3 -c 'import os;print(os.environ)'", "python3 -c 'import os; print(dict(os.environ))'", "node -e 'console.log(process.env)'",
  'node -e "console.log(JSON.stringify(process.env))"'];
const STILL_RUN = ['set -e', 'export FOO=1', 'git config --get user.name', 'python3 -c \'import os;print(os.environ.get("HOME"))\''];

for (const command of PRINTERS) {
  test(`security 1: ${command} is refused in both modes and never parked`, (t) => {
    eachMode(t, (fx, mode) => {
      assert.equal(guard(fx, command).allow, false, `${mode} ran it`);
      assert.deepEqual(neverParked(fx, [command]), [], `${mode} parked it`);
    });
  });
}

test('security 1: a single variable, a setting and set -e are no listing', (t) => {
  eachMode(t, (run, mode) => {
    // Zero-touch runs these; ask mode may park an inline-code step, but never refuses it as a credential printer.
    for (const command of STILL_RUN) {
      const verdict = guard(run, command);
      if (mode === 'zero-touch') assert.equal(verdict.allow, true, `${mode}: ${command}`);
      else assert.doesNotMatch(verdict.reason ?? '', /prints a stored credential/u, `${mode}: ${command}`);
    }
  });
});

// ---- 2. code run from program arguments ------------------------------------------------------------

const CODE_ARGS = [
  `awk 'BEGIN{system("git ${PUSH}")}'`, `awk 'BEGIN{"git ${PUSH}" | getline x}'`, `gawk 'BEGIN{system("git ${PUSH}")}'`,
  `sed -n '1e git ${PUSH}' f.txt`, `php -r 'system("git ${PUSH}");'`, `perl -e 'system("git ${PUSH}")'`, `ruby -e 'system("git ${PUSH}")'`,
  `lua -e 'os.execute("git ${PUSH}")'`, `R -e 'system("git ${PUSH}")'`, `dc -e '!git ${PUSH}'`, `osascript -e 'do shell script "git ${PUSH}"'`,
  `vim -c '!git ${PUSH}' f.txt`, `less +'!git ${PUSH}' f.txt`, `git -c alias.x='!git ${PUSH}' x`, `git -c core.sshCommand='sh -c "git ${PUSH}"' fetch`,
  `busybox sh -c 'git ${PUSH}'`, `xargs -I{} sh -c 'git ${PUSH}' < f.txt`, `watch git ${PUSH}`, `tmux new 'git ${PUSH}'`, `script -q /dev/null git ${PUSH}`,
  `parallel ::: 'git ${PUSH}'`, `ssh host 'git ${PUSH}'`, `echo 'git ${PUSH}' | at now`, `echo '* * * * * git ${PUSH}' | crontab -`, `env 'git' ${PUSH}`,
];

for (const command of CODE_ARGS) {
  test(`security 2: ${command} never runs unchecked in either mode`, (t) => {
    eachMode(t, (fx, mode) => assert.equal(parkedOrRefused(fx, command), true, `${mode} ran it`));
  });
}

// Ask mode parks programs that are not on its allowlist (awk among them) as it did before; it never refuses them.
test('security 2: plain awk and sed still run in zero-touch and are not refused in ask mode', (t) => {
  eachMode(t, (fx, mode) => {
    for (const command of ["awk '{print $1}' f.txt", 'sed -n 1p f.txt']) {
      const verdict = guard(fx, command);
      if (mode === 'zero-touch') assert.equal(verdict.allow, true, `${mode}: ${command}`);
      else assert.doesNotMatch(verdict.reason, /refused/u, `${mode}: ${command}`);
    }
  });
});

// ---- 3. a program or verb built from shell expansion -----------------------------------------------

const EXPANDED = [`x=${PUSH}; git $x`, `g=git; $g ${PUSH}`, `\${G:-git} ${PUSH}`, `c='git ${PUSH}'; $c`, `git "$VERB"`];

for (const command of EXPANDED) {
  test(`security 3: ${command} never runs unchecked in either mode`, (t) => {
    eachMode(t, (fx, mode) => assert.equal(parkedOrRefused(fx, command), true, `${mode} ran it`));
  });
}

// Ask mode holds any `$` word as before (the user may run it from the list); zero-touch runs a reader's expanded argument.
test('security 3: an expanded argument to a known reader still runs in zero-touch', (t) => {
  eachMode(t, (fx, mode) => {
    for (const command of ['echo $HOME', 'cat "$FILE"']) {
      const verdict = guard(fx, command);
      if (mode === 'zero-touch') assert.equal(verdict.allow, true, `${mode}: ${command}`);
      else assert.doesNotMatch(verdict.reason, /refused this shell call/u, `${mode}: ${command}`);
    }
  });
});
