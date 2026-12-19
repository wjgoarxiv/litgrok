<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/cover-motion.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. LitGrok's round-cornered status card frames the screen with its stage map, task gauge, skills row and context gauge, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of seven product names lights LITGROK, and a Grok Build prompt types a request at the bottom." /></picture></p>

<div align="center"><table>
<tr><th colspan="2">LitGrok Bot · the Grok Bot cover</th></tr>
<tr><td align="center" width="240"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/mascot-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/readme/mascot.webp" /><img src="./docs/assets/readme/mascot.webp" width="220" alt="LitGrok mascot loop: a round plum character with two slanted cream eyes that glow amber when lit walks the lit loop in quick beats. It blinks while idle, glances up to plan, narrows its eyes as a small orange flame pops on its head during work, squints to review, and hops with happy eyes and a bigger flame when the work is done." /></picture></td><td>This round fellow is the cover for Grok Bot. It runs the lit loop in quick beats: it blinks while idle, glances up to plan, lights a small flame to work, squints to review and hops when the work is done.<br /><br />LitGrok brings the same skills into Grok Bot through Cursor. <a href="#use-litgrok-in-grok-bot-and-cursor">Use LitGrok in Grok Bot →</a></td></tr>
</table></div>

<h1 align="center">LitGrok</h1>
<p align="center"><strong>Keep the work lit.</strong></p>
<p align="center">LitGrok is an add-on for xAI's Grok Build. It makes Grok check its own work before it says "done", and leaves a note so the next session starts where this one stopped.</p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/v/@litfamily/litgrok?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/dm/@litfamily/litgrok?color=D7F75B" alt="npm downloads per month" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litgrok/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litgrok?style=flat" alt="GitHub stars" /></a>
</p>

You ask Grok Build for a feature. It writes the code and says it is finished, and a day later you find the tests
never ran. You open a new session and explain the whole project again.

With LitGrok you start the same request with `lit`. Grok first writes down what "finished" means for this task, adds
a test that fails, makes it pass, and ends by telling you what it checked and what it could not. When you stop, type
`handoff`. Grok saves a note, and the next session reads it before it carries on.

Grok Build still runs the session and picks the model. LitGrok adds the way of working, as plain files in your
project's `.grok/` folder.

<p align="center"><a href="#install-in-30-seconds">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#what-you-can-make">Showcase</a> &nbsp; <a href="./docs/guide.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> Guide</a> &nbsp; <a href="./docs/skills.md">Skills</a> &nbsp; <a href="./docs/guide.md#watch-it-in-motion"><img src="./docs/assets/readme/lucide-play.svg" width="16" alt="" /> Film</a> &nbsp; <a href="./docs/guide.md#safety-and-uninstall"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> Safety</a> &nbsp; <a href="./docs/reference.md">Reference</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo.webp" width="960" alt="A silent loop of a Grok Build session with LitGrok. The prompt &quot;lit add a --shout flag that prints the greeting in capitals, with a test&quot; grows the status line into a framed card: the LIT pill and litwork on the top edge, the stage map, a task gauge at 0/3 with the next task named, and context, model, branch and version on the bottom edge. Each tool ticks the count on the top edge; the card shows tests ✗ 1, then tests ✓ 2 once node greet.js --shout Ada prints HELLO, ADA!, switches to its review lanes, ends on DONE ★ with a green frame, and later rests under a dimmed sunset. It redraws in steps of about 300 ms." /></p>

<p align="center"><sub>The status line is LitGrok's own output, run on sample session records; the Grok Build screen around it is redrawn.</sub></p>

<details>
<summary>Why LitGrok, and who it suits</summary>

Grok Build is quick to start: you type a line and it gets to work. The trouble comes later. A long session fills its
context and gets compacted, the next session starts without what the last one knew, and "done" often just means the
model said so, so you end up explaining again where you were and checking by hand what actually works.

LitGrok gives each session a routine to follow. A bigger change gets a written plan before the first edit, the work is
checked against that plan, and anything nobody could check is marked as unverified. Before you stop, a handoff file
records what was built, what was checked and what is left, so the next session can read it and carry on.

It suits Grok Build work that runs longer than one sitting: a feature spread over a few days, a bug you want a test to
prove fixed, a refactor you want reviewed before it merges. It also builds editable slide decks and Word reports, draws
diagrams and equipment schematics, and cleans up stiff English or Korean prose. LitGrok itself needs no account or
sign-in.

The loop above is one request from start to finish: you type the first line, the hooks answer with the second, and the
status row walks the third as the work happens. Stripped down to three lines, it goes like this:

```text
you typed   lit add a --shout flag that prints the greeting in capitals, with a test
it did      wrote the test first, changed greet.js, re-ran the tests and the CLI
it ended    node greet.js --shout Ada prints HELLO, ADA!   litwork complete · 35s · 2 tools
```

</details>

## Two ways to use it

**The easy way.** Start your request with `lit` and write the rest as usual:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

Grok sets the goal, writes a failing test, fixes the bug, checks the result and tells you what it checked. Most tasks
need nothing more.

Grok Build starts this a little differently from other agents. It does not pass a prompt hook's reply on to the model,
so no hook can switch `lit` on for you. Instead, Grok reads LitGrok's project rule on every turn. The rule treats
`lit` at the start of a prompt as the signal, and Grok then picks the matching skill itself; for a code change that is
usually `litwork`, as in the film above. When you want to be sure which skill runs, type its name as a slash command:
`/litwork fix the date parsing bug in src/dates.js, with a test` does the same job.

The word can also come last, as in `fix the date parsing bug in src/dates.js lit` or `로그인 버튼 고쳐줘 lit`. LitGrok's
hooks read that as the start of a run, the same as a leading `lit`: in a project with a test command, the first turn
asks the goal question `Set goal for this lit-loop: /goal <condition>? (yes / no)`, with the words before `lit` as the
finish line. A trailing `litwork` or `lit-loop` works the same way, and `lit-loop <task>` at the start counts as a run
too. A bare `lit`, or `lit.` with only punctuation after it, asks nothing. The project rule still looks for `lit` at the
start when it picks the skill, so put it first, or use `/litwork`, when you want to be sure which skill runs.

A prompt without `lit` stays an ordinary Grok Build turn, and LitGrok adds nothing to it. The one exception is a
request to make a diagram, a data figure, an equipment drawing or a film: the turn's first tool call then offers that
skill beside "none", and nothing loads until you choose. The offer waits for a tool call because Grok Build drops the
prompt hook's output.

**The full workflow.** For a bigger job, go one step at a time. Each step hands its result to the next, and you can
skip any step you do not need. Every step is a skill you call by name with a slash.

| Step | Type | What happens |
| --- | --- | --- |
| 1. Explore | `/lit-brainstorm <question>` | Many options, scored, cut to a short list you pick from |
| 2. Clarify | `/deep-interview <idea>` | Grok asks questions until the goal is clear |
| 3. Plan | `/lit-crucible <approach>` or `/lit-plan <task>` | Crucible attacks the approach first and hands what survives to planning; lit-plan writes the steps to `plans/` and waits for your yes |
| 4. Build | `yes` to the plan, or `/litwork <task>` | An exact `yes` starts `/start-work` on the plan, and `yes goal` also sets its finish line as the goal; `/litwork` runs a task that has no plan, with tests and checks |
| 5. Review | `/review-work` | Read-only review lanes, findings first |
| 6. Hand off | `handoff` or `/lit-handoff` | What was built, checked and left, saved to `.handoff/HANDOFF.md` |

Install with one line from your project's folder, then restart Grok Build from the Git root and trust the hooks in
`/hooks-trust` ([Quick start](#quick-start) has the full first run):

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

## Pick your path

| I want to… | Do this | Go to |
| --- | --- | --- |
| Try it in one project | Run one install line | [Install in 30 seconds](#install-in-30-seconds) |
| Run a first task | Restart, trust the hooks, send `/litwork` | [Quick start](#quick-start) |
| See real outputs | Drawings, decks, documents and pages | [What you can make](#what-you-can-make) |
| Pick the right route | Plan, build, review, research, brief | [What you get](#what-you-get) |
| Keep work across a compaction | Turn on automatic handoff | [Automatic handoff](#automatic-handoff) |
| Use it in Grok Bot | Add the Cursor marketplace | [Use LitGrok in Grok Bot and Cursor](#use-litgrok-in-grok-bot-and-cursor) |
| Make decks, documents or figures | Install an extension | [Extensions](#extensions) |
| Change a setting, or undo a run | `litgrok config`, `start-work restore` | [Commands and settings](#commands-and-settings) |
| Update or remove LitGrok | `doctor`, `install`, `uninstall` | [Requirements, update and uninstall](#requirements-update-and-uninstall) |

## Install in 30 seconds

You need Node.js and Grok Build. Run from the project you want to try, in an interactive terminal:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

A global `npm install -g @litfamily/litgrok` only downloads the package and sets nothing up; its postinstall prints the `litgrok install` line, but a default npm run hides postinstall output (add `--foreground-scripts` to see it), so run the line above yourself.

The installer copies LitGrok's skills, agents, project rule and hooks into `<project>/.grok/` and changes nothing else.
Its last card should say `LitGrok … is ready` (`Status: Ready` with `--yes`) and names the two steps only you can take, which
[Quick start](#quick-start) step 1 covers. Running the same command later updates LitGrok.

| Switch | What it does | When to use it |
| --- | --- | --- |
| `--dry-run` | Prints every destination and writes nothing | You want to look first |
| `--round` | Adds a small icon font when none is here, for round ends in the status row | The row draws square ends |
| `--user` | Installs under `~/.grok/`, so the skills and rule are in every project | You want LitGrok everywhere |
| `--status-line`, added to `--user` | Adds the LIT status row | Grok reads the row only from user settings |
| `--package @litfamily/litgrok@1.1.4` in place of `@latest` | Pins this release | A team wants everyone on the same files |

<details>
<summary>Where the same package can live: this project, your user account or Grok Bot</summary>

| Place | How you add it | Where it lives |
| --- | --- | --- |
| Grok Build, this project | The [install line](#install-in-30-seconds) | `<project>/.grok/` |
| Grok Build, your user account | `litgrok install --user`, with `--status-line` for the status row | `~/.grok/` |
| Grok Bot, through Cursor | Add Marketplace, From GitHub Repository, then Connect apps | `.cursor-plugin/plugin.json` in this repository |

[Every install option, local packages and the safety checks](./docs/guide.md#install-options).

</details>

### What the install writes, and what it leaves to you

After gathering its files from the package, the installer checks that every folder on the way into `.grok/` is real
and compares each file with `.litgrok-install-manifest.json`, the hashes kept from the last install. A new file is
written, and LitGrok's own unchanged file is replaced or, when current, left alone. A file you edited stops the run
before anything is written, and the installer names it.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/installer.en.dark.png" /><img src="./docs/assets/readme/diagrams/installer.en.light.png" width="960" alt="Flowchart titled What litgrok install writes, and what it leaves to you. litgrok install (add --dry-run to look first) runs PAYLOAD (skills, agents, rules, hooks from the package's .grok/), then SAFETY (every folder on the path is real, a symlink is refused), then OWNERSHIP, which compares each file with the manifest. Not there yet leads to Written. LitGrok's, unchanged leads to Replaced or left alone. Changed since install leads to Stops before writing, with the message Refusing to overwrite different existing file: path. Written and replaced files go to WRITE, then the receipt: Status: Ready, with .litgrok-install-manifest.json recording each file's hash. A side card says it writes to project/.grok/ by default and to ~/.grok/ with --user. Next: restart Grok Build leads to two steps the installer leaves to you: open Grok Build from the Git root (in a plain folder, run git init yourself) and trust the hooks with /hooks-trust, since project hooks stay off until you do. The installer never runs git init or changes trust." /></picture></p>

The last two boxes are where people trip: the installer leaves both to you, and until you do them the skills and the
rule work while the hooks wait. [Quick start](#quick-start) step 1 walks through them.

### Let a coding agent install it

Open the agent in the project folder and paste the prompt below. It asks the agent to show you its plan and wait for
your yes, to use only the official npm package, and to check the result before it reports back. It also offers the LIT
status row and a small icon font for its round ends.

<details>
<summary>The install prompt for a coding agent</summary>

An agent's shell has no terminal attached, so the install lines carry `--yes`, and they clear `CI`, which would turn the
install into a preview. `litgrok install --agent` prints the same steps.

```text
Install LitGrok, the skill pack for xAI's Grok Build, into this project.
Use only the official npm package @litfamily/litgrok. Do not clone repositories, run other install scripts or use any other package.
Check first that Node.js and Grok Build are installed and that this folder is the project's Git root. If it is not a Git repository, ask me before running git init.

1. Preview. It writes nothing:
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --dry-run --round
   Show me what it would change.
2. Ask me. One answer is enough for all of it:
   - Keep every default? Then the command in step 4 stays as it is. Any other answer adds its flags to the end of that command.
   - Where should it go? Default: this project's .grok folder. --user: in ~/.grok, for every project.
   - Show the LIT status row at the bottom of Grok Build? Default: no. --user --status-line: yes; it copies LitGrok into ~/.grok and adds the row to ~/.grok/config.toml after a backup. The row is where the rounded ends show.
   - Send a terminal notification when a turn finishes? Default: no. --user --notify: yes.
   - Add the short LitGrok ground rules to the LitGrok rule file? Default: yes. --no-ground: no.
   - Which ends should the status row draw? Default: auto, or the choice saved earlier. --glyphs: round, square or auto after the flag.
   - Which permission mode should this install record? Default: safe. --permission-mode --yolo: safe, balanced or yolo after the first flag, or yolo with the second.
   - Automatic handoff starts off; I can choose it later with npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on <percent>.
   - Icon font: --round adds SymbolsNerdFontMono-Regular.ttf and its license to ~/Library/Fonts (macOS) or ${XDG_DATA_HOME:-~/.local/share}/fonts (Linux), only when no icon font is here. On Windows it adds no font.
3. Wait for my yes. Use only this package; add no other source, and do not approve hooks, trust or sign-in for me.
4. Install:
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --round
   With the status row it is:
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --round --user --status-line
   In Windows PowerShell or cmd, with any other flags before the last quote:
   cmd /c "set CI=&& npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --round"
5. Update, later: the same command again, with the flags of the first install. The saved choice of ends stays.
6. Check. The install says "Status: Ready" or "Status: Already current" and prints one ROUND_ENDS: line. Then run:
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
   It passes when it exits 0 and prints "litgrok" with the version and one ROUND_ENDS: line. If the last line of the install says nothing was installed, or a step fails, show me the lines and stop.
7. Rounded ends. Show me this and ask if both ends are round:  LIT 
   - Round: run the install line again with --glyphs round added. The choice is saved. Undo it with --glyphs auto.
   - Boxes: run the install line again with --glyphs square added. Round ends then need the terminal's own font to be a full Nerd Font, or the symbols font as its fallback (iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty symbol_map). Terminal.app has no fallback setting, so it needs a full Nerd Font.
   - Over SSH or on a phone, when I cannot tell: leave it. --glyphs auto is the default.
8. Report what was written and where, anything the installer refused, and anything you could not check. Then remind me of what only I can do: restart Grok Build from the project's Git root, review and trust the project hooks with /hooks-trust, and sign in to Grok Build.
```

</details>

## Quick start

1. Open (or restart) Grok Build from the project's Git root. In a plain folder, run `git init`
   yourself first: without a Git root the skills and rules load, but the hooks stay off. Grok
   runs project hooks only after you trust them, so review and trust them in `/hooks-trust`.
   [Other ways to trust them, and what to check when hooks don't show up](./docs/guide.md#hooks-do-not-show-up).
2. Check that `/skills` lists the LitGrok skills and `/hooks` lists the hook registrations.
3. Send a small first task that needs no external service:

```text
/litwork Build a to-do list in one index.html with no external dependencies. Implement add, complete, and delete. Leave the checks performed and the next step. Do not open a browser automatically; give me the steps to check it myself.
```

4. Open `index.html` yourself and add, complete and delete an item. That click-through is the real test, and anything
   you didn't get to try stays marked unverified.

When the hooks are loaded, a new session opens with the small sunset LIT mark (without colour, since Grok reads a hook's
output through a pipe) and the line `LitGrok payload present: skills, project
rules, hooks, and the npx installer.` The reply to `/litwork` is asked to open with 🔥 **LIT IGNITED · litwork** 🔥, work
through the checklist, and end with what it checked and what comes next.
[Pictures of what LitGrok prints](./docs/guide.md#what-you-will-see-on-screen).

You can also begin a message with plain `lit` and describe the task. The project rule asks Grok Build to pick the
matching skill, and your session shows which one it picked. Before you stop for the day, ask for a handoff:

```text
/lit-handoff Record what we built, what we checked, and what remains. Tell me where you saved the handoff.
```

In the next session, give Grok Build the path it returned and ask it to read the handoff and check the current files
before continuing. A new Git project keeps it at `.handoff/HANDOFF.md`.
[Where handoffs go](./.grok/skills/lit-handoff/SKILL.md).

## What you can make

LitGrok on its own makes no slides, reports or drawings. What it changes is what your Grok Build session shows while
the work goes on, and what you find when you come back. Every picture below is a real output of LitGrok's own code (the
installer, the status line, the hooks and the lit-adhd collector), captured from a throwaway project.

### Install, and see what it did

`litgrok install` opens with the sunset mark and asks one question: whether to add a short ground-rules section to
your user rule. When it is done, the steps fold to one row and a closing card lists what was written, which settings
stay with Grok Build (the model route, the model picker, the output style), and what is left to you: trusting the project's hooks
and restarting.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/install-banner.webp" width="820" alt="litgrok install in a terminal: the pixel LIT mark over a striped sunset, the line litgrok with Grok Build skills, project rules, and hooks, the intro Installs into ~/.grok, user scope, 409 files, byte-identical copies, and a card titled LIT 1/1 Ground rules with the buttons Yes and No (default), and the keys y / n answer, arrows switch, Enter = No." /><br /><b>litgrok install</b> · the first question</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/install-done.webp" width="820" alt="The closing card: LitGrok is installed. Installed: scope ~/.grok, files 408 written, status line configured, ground rules in your user rule. Settings: model route host-owned, model picker and output styles left to Grok Build. Next: project hooks require trust from a Git project root; restart Grok Build." /><br /><b>litgrok install</b> · the receipt</td></tr>
</table>

### Watch the work

The status line is a framed card under the prompt. It shows the stage map (plan, work, review, done), the task gauge with
the next task named, the skills and tests, how many agents run, the tool running now, and context, model and branch on
the bottom edge. The sunset in the free space changes with the state: gold while it waits for you, dimmed when idle.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-working.webp" width="820" alt="The LitGrok status card in a Grok Build session: the blue-to-pink Tokyo Night gradient LIT pill and litwork 5s on the top edge, 1 tool and WORK; the stage map with work 1/3 lit; task 1/3 with next, 2. Fix the misspelling in notes.txt.; skills litwork; Bash 0:05; context 42%, 2m, Grok 4.5 [high], $0.42, git main; a half-sunk sun in cyan, blue and purple with stars at the right." /><br /><b>Status line</b> · a task in progress</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-your-turn.webp" width="820" alt="The same card with YOUR TURN and question on the top edge, Ask 0:03 as the running tool, and a gold sun." /><br /><b>Status line</b> · a question waits for you</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-handoff.webp" width="820" alt="The same card with a warning, context 54% at or above 50%, on the top edge and on the skills row, and handoff@50% on the bottom edge." /><br /><b>Status line</b> · context past the handoff point</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-done.webp" width="820" alt="The card for review-work at the end: plan, work, review and done all ticked, task 7/7, the review lanes behavior, test, safety, integration, documentation and regression, DONE with a star on the top edge, and a green frame." /><br /><b>Status line</b> · done</td></tr>
</table>

### Start with a goal, end with a list

Type `lit loop` and a task. In a project with a test command, LitGrok records one goal question: the tests pass and
the task is done. Grok Build drops what a prompt hook prints, so the question travels with the first tool call and
Grok shows it to you; `yes` arms the goal.

During a planned run (`lit plan`, then `yes`) Grok keeps going and asks you nothing. Before the first step LitGrok
saves a snapshot of the project in a private folder under `.grok/litgrok/`. Then every local call runs. A few things
are refused: a push, a tag, a publish or a version bump, a commit the plan never named, git calls that destroy history,
secrets and settings, writes into `.git` or outside the project, a download piped into a shell, and `sudo`. Each
refusal is listed in one report at the end, together with the line that undoes the run:
`litgrok start-work restore <run id>` puts the files back as they were when the run began, and `--exact` also removes
the files made since. The snapshot leaves out `.env` and key files, `node_modules`, files over 5 MB and folders with
their own git repository, and it keeps the last five runs. When every row is ticked and the plan's own check passes,
the run closes itself.

To be asked instead, run `litgrok start-work autonomy ask` (or `litgrok config autonomy ask`); `zero-touch` brings the
default back. A folder without Git, or a project over 500 MB or past fifty thousand files, runs in ask mode and says so once. In
ask mode those steps are parked, and you get one list with each step in full and the few answers that settle it, as
shown here.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/goal-question.webp" width="820" alt="After typing lit loop make the CSV parser keep commas inside quoted fields: Set goal for this lit-loop: /goal npm test exits 0 and this is done: make the CSV parser keep commas inside quoted fields (yes / no); yes arms the goal and gives you the /goal line to paste, no keeps working without a goal." /><br /><b>lit loop</b> · the goal question<br /><code>lit loop make the CSV parser keep commas inside quoted fields</code></td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/inbox.webp" width="820" alt="End-of-run list: the plan is waiting on you; waiting row 4, bump, tag and publish (BLOCKED: the bump, tag, publish and push wait for the user); four parked steps newest first, git push origin main --tags, npm publish --access public, git tag v0.3.1 and npm version patch, with an answer running them in the order they were parked; answers lit approve x, lit deny, lit clear, lit skip-row and lit pause." /><br /><b>start-work</b> · the end-of-run list</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/done.webp" width="820" alt="The plan is complete: every row is ticked and node ok.mjs passed. The user's last answer, lit deny, cleared the 4 parked steps; none ran, and those exact commands stay refused for this run." /><br /><b>start-work</b> · the run closes itself</td></tr>
</table>

### Come back after a break

`lit adhd` reads your sessions, plans and Git and answers in a few lines: what changed since you last looked, the one
thing to do now, what to type, and why. It answers in Korean by default; add `--en` or write `in English` for the English card.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/adhd-verdict-en.webp" width="820" alt="lit adhd --en: First look, nothing to compare with; Do now: in project, answer the question Should the reader pause when the consumer falls behind; Type: nothing, answer in project yourself; Why: that session waits for your answer; If not: that session keeps waiting; Read 2/2 sessions." /><br /><b>lit-adhd</b> · the verdict card in English<br /><code>lit adhd --en</code></td></tr>
</table>

### Made with the extension pack

LitGrok on its own does not make the four pictures below. They were made with the extension pack, [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). To add it, follow [Extensions](#extensions).

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/pid.webp" width="190" alt="A3 P&amp;ID of a hypochlorite dosing skid: tank, duty and standby metering pumps, relief valve, instruments and control loop, title block at the bottom." /><br /><b>lit-schematic</b><br />a P&amp;ID</td><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-night.webp" width="190" alt="Contact sheet of ten dark navy slides with amber accents from a Q3 mobile banking app data review: a KPI title slide, line and bar charts, a retention cohort table, a section divider, metric definitions, an Android and iOS comparison and a Q4 release timeline." /><br /><b>lit-pptx</b><br />a ten-slide deck</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="190" alt="The first three pages of a Korean Word report on the first year of a rooftop solar installation: a bold title block, a key-figure strip, section headings and ruled data tables." /><br /><b>lit-docx</b><br />a Korean Word report</td><td width="25%" valign="top"><img src="./docs/assets/showcase/page.webp" width="190" alt="Landing page built by frontend-ui-ux: hero with install command, how-it-works steps, pricing tiers and FAQ, shown at phone width with no sideways scroll." /><br /><b>frontend-ui-ux</b><br />a landing page</td></tr>
</table>

Prompts like these reach the extension skills in the last row:

```text
/lit-pptx A six-slide update on this quarter's support tickets for Monday's team meeting.
lit write a two-page proposal for the new onboarding flow, as a Word file
lit draw a P&ID of a hypochlorite dosing skid with duty and standby pumps
lit 논문용 흡착 실험 장치 모식도 그려줘
```

## What you get

It ships 43 skills, 11 agents, one project rule, and twelve hook registrations, and most days you type a handful of
the routes below.

| Type this | What happens |
| --- | --- |
| `/litwork` | Turns a bounded task into a checklist, recording each check and the next step. |
| `handoff` or `/lit-handoff` | Carries the checked result and the next step into another session. |
| `/lit-brainstorm` | Opens a question into many options and a short list to pick from. |
| `ultra-brainstorm <topic>` | Runs the same idea hunt with a hundred or more cheap agents, after you saw the cost. |
| `/lit-plan` | Writes a plan file of numbered rows with checks, and edits nothing yet; its finish check can become a `/goal`. |
| `/start-work <approved-plan>` | Runs the plan you approved row by row, ticking a row once its checks pass. |
| `/review-work` | Reviews a plan before work or a change after it, and changes no files. |
| `/litresearch` | Runs bounded research that ties every claim to a source. |
| `lit hijack <source> into <skill>` | Brings a technique you read about into your own skill, without copying the text. |
| `/lit-humanizer <file>` | Rewrites stiff English or Korean prose and keeps the facts. |
| `lit adhd` | Tells you in six lines what changed, the one thing to do now and what to type; `go` takes it. |
| `lit team <goal>` | Turns this session into the orchestrator of a team it splits, launches, watches and re-checks. |

[All 43 skills, with a picture of what each one gives you](./docs/skills.md).

Paste one into Grok Build to try a route:

```text
/litwork Fix the date parsing bug in src/dates.js and add a test that fails without the fix.
/lit-plan Add CSV export to the reports page, with tests.
/start-work <the plan path it printed>
/review-work the changes on this branch
/litresearch Which SQLite settings matter most for write speed in a small web app? Cite your sources.
lit hijack https://example.com/post and docs/paper.pdf into .grok/skills/lit-humanizer
/lit-humanizer docs/intro.md
lit adhd
go
```

<details>
<summary>How each route works</summary>

- **`/litwork`** follows its checklist to the end, so you can see what was done and what was only assumed.
- **`/lit-plan` and `/start-work`** suit a larger change: you read and approve the plan before `/start-work` runs it.
  You can then walk away. At each turn end LitGrok checks the plan and keeps Grok going while a row is open; when every
  row is ticked and the plan's `## Done when` check passes, the run closes itself and Grok tells you so in one line.
  By default the run asks nothing: it saves a snapshot first, runs every local call, and refuses only the few actions
  named above. A refused step, such as a push, is listed in the end report with the `litgrok start-work restore <run id>`
  line that puts the project back. In ask mode (`litgrok start-work autonomy ask`) such a step is held back, and when you
  return one short list shows what waits for you. Answer it with `lit approve` for the local steps, `lit approve x` (exactly that,
  on its own) for the outward ones, `lit deny` to drop them and keep them refused, `lit clear` to empty the list
  without refusing anything, `lit skip-row` for a row that cannot be done, or
  `lit pause` and `lit resume`. The list numbers only the steps an answer can run, local `[B]` before outward `[X]`, in
  the order they run. A call the guard stops says first that it stopped it on purpose, so it does not read like a crash.
  A `Run charter:` line may name a repository outside the project, and the run commits named files there on that branch.
  The whole prompt `lit check-back` reports where a run stands without starting a model turn. After a `/compact` on an
  idle session, type `continue`: Grok Build lets no hook start a compaction or type a prompt.
- **`/review-work`** picks the mode from what exists: a branch, a diff or ticked plan rows mean the change, and a plan
  with no ticked rows means the plan. `/review-work plan` or `/review-work work` forces one, and `review-plan <plan>` or
  `lit plan review` opens plan review. A change goes through six read-only lanes, the findings are ranked by the
  evidence behind each one, and fixing is a separate step. Plan review also checks who runs each row and how its result
  comes back, and answers `ITERATE` with the missing text when a plan edit would close the gap.
- **`/litresearch`** keeps the question bounded and says plainly when the evidence is thin, without overstating it.
- **`lit hijack`** is for a post, an article or a repository that does something your own skill does not. It records
  where each source came from, checks what its licence allows, writes a spec in its own words, has the change built
  through `lit-plan` and `start-work`, and proves it on the real surface against a baseline that cannot see the new
  work. The report says what was taken, what was left and why.
- **`lit adhd`** (or `lit rewind`) is for after a day of several sessions and interruptions. It reads every recent agent
  session of this repository and answers in about six lines: what finished and what started waiting since you last
  looked, the one thing to do now with the exact text to type, why and what happens if you leave it, what waits after
  it, and how many sessions it could read. It counts only what the records prove (a ticked plan, a commit), never a
  session's own claim, and a push or a release only ever appears as a question for you. If the step is what you want,
  type `go`. Nothing is changed.
- **The board** is one word away: `lit adhd detail` shows how much is done, in progress, waiting on you and left, each
  plan as a milestone with a progress bar, and one card per session. `lit adhd recap` draws a journey map: the
  plans you finished on one route in date order, what runs now, what waits on you (unpushed commits, parked steps, a
  cancelled run), the distance to the north star, and one next step. `lit adhd recap [session]` replays what one
  session did; the recap took over from the separate lit-recap skill, and `lit recap` still opens it.
- **A `lit` prompt that needs several skills** gets a short plan instead of one guess: `lit` starts from `litwork`, adds
  every skill that fits (at most eight beside it, each cut named), and says the plan in the reply's first line. Grok
  loads each skill when its part starts or writes `SKIP <id>: <reason>`. Grok Build drops what a prompt hook prints, so
  the plan reaches Grok through the project rule, the first tool call and one check at the end of the turn, which
  blocks once while a planned skill was neither loaded nor skipped. A risky redesign brings `lit-crucible` along first. To choose the skills yourself, type them: `lit +viz +ui make a dashboard of these runs`.
- **`ultra-brainstorm <topic>`** is for a question wide enough that one context would miss directions. It asks one
  thing first, how many idea agents to run, with the rough token cost, then runs them as one background workflow on
  the cheapest model; reducers cluster the ideas and a judge scores them with visible arithmetic. You pick from the top
  list.
- **`lit team <goal>`** hands the whole team to this session. It decides whether the work goes to subagents, one
  workflow, herdr panes or separate worktrees, says which in one line, writes each member's brief, wakes a member that
  stalls, merges and re-verifies, and reports once.
- **`/lit-plan` ends with one question that starts the work.** The plan closes with a check command, and the approval
  question reads `Approve plan and start work? (yes / yes goal / edit / no)`, with `Goal: /goal <condition>` under it.
  A bare `go` answers it like `yes` for two hours. An exact `yes` starts `start-work` on the plan with no goal; `yes goal` starts it and arms the finish line in the same
  step. Without a usable check it asks
  `Approve plan and start work? (yes / no)` and says why there is no goal. Grok Build takes `/goal` from you alone, so
  LitGrok hands you the line to paste and checks the same condition at the end of each turn. The line above the
  question offers `review-plan plans/<slug>.md` for a second look first. A plan that hands rows to subagents, a
  workflow, `lit-team` or herdr panes carries a dependency matrix and an orchestration section, and the plan check
  names any part that is missing.

</details>

## The LIT status row

While you work, Grok can keep one LitGrok line at the bottom of the screen, so you can follow the session without
scrolling back through it. It is optional and lives in your user settings, so you switch it on with a user install
(`litgrok install --user --status-line`).

Until a prompt names a LitGrok skill, the row stays a small quiet card with how much of the context is used, the model and
its effort, the session's cost and the Git branch. Once a prompt starts a skill, here `/litwork`, it grows into the five-line
LIT card. Read it from top to bottom:

- **Top edge:** the skill and how long the turn has run, the tool calls and subagents so far, and the turn's state, such as
  `WORK ●`, `DONE ✓` or `YOUR TURN`. Subagents that are still running stay counted after the turn ends.
- **Map:** the stages of the work, such as `plan ✓ ━━ work 3/7 ━━ review · ── done ·`; stages behind you carry a tick, and
  the one you are in is lit with the plan tasks checked so far. The tool running right now is at the right.
- **Task:** how far the plan is, as a gauge, and the next open task.
- **Skills:** the skill as a pill, how the last test run went, and any warning.
- **Bottom edge:** the context gauge, the model, the cost and the branch. The gauge's filling cell moves at
  every percent; without colour or in ASCII the printed percent gives the exact value.

That is the card of a truecolor terminal on a dark background. The LIT pill runs through the Tokyo Night colours and carries
the installed version; a narrow row drops the version first. Pills and gauges have round ends there when your terminal or an installed Nerd Font can
draw them, and square ones otherwise; `litgrok install --glyphs round` or `square` saves your choice. A 256-colour
terminal gets the same card with the nearest colours and square ends. Terminals with 16 colours or none, a light
background and narrow rows get the same facts in plain unframed rows.

There is a sunset too. In truecolor, the part of the card no text uses shows a half-sunk sun, a few stars and a sea that
glitters away from it. It moves a step at each of Grok's redraws while a turn runs, so a glance tells you work is going on,
and it stands still between turns. It never covers a word and adds no line; on a narrow screen it gets smaller or
stays away. `LITGROK_HUD_MOTION=off` holds it still, and `litgrok config motion off` saves that choice. For plain rows on
a light theme, set `LITGROK_HUD_COLOR=16`. The [guide](./docs/guide.md#an-optional-status-row) has the picture and the
other switches.

When the turn ends, the card stays and says `DONE ✓`, then dims to `IDLE ○`, and keeps where the work got to. It turns amber
when something needs you: a planning turn that has not saved its plan, a handoff request, a context close to your handoff
percent, or a run that parked steps (`YOUR TURN · 2 parked · lit approve`) or has only rows that wait on you. The card
approves nothing; you answer by typing. A helper silent for ten minutes or more shows `quiet for 12m`, with the minutes it has been silent, and
`restart to <version>` appears when the installed LitGrok is newer than the one this session loaded. The turn's token
weight and cache rate show on the card only when Grok sends token counts, which it does not yet.

Add `--notify` to the same install command if you also want Grok's terminal notification each time a turn finishes,
even while you are watching. Both stay off until you ask for them. `litgrok config notify finish` adds a `finished`
mark on the card after a turn of three minutes or more.
[Pictures of the row idle and at work, and the switches for colour and glyphs](./docs/guide.md#what-you-will-see-on-screen).

## Automatic handoff

A long session slowly fills Grok's context window. When it is nearly full, Grok compacts the conversation, and the details of what you were in the middle of get squeezed out. Automatic handoff has the model write its handoff while it still remembers everything, so after the compaction it can pick up exactly where it was.

- **A short save is already on.** When the session has a plan row left or a running workflow stage, the `PreCompact` hook writes `.grok/litgrok/handoff/<session key>.md` before every compaction: the stage, the plan position, the current row and the last test verdict. The first tool call after the compaction gets it back once. `LITGROK_COMPACT_HANDOFF=0` turns it off.
- **The fuller handoff waits for you.** The model-written handoff below stays off until you turn it on, and the percent is always your choice.
- **One project at a time.** The setting lives in that project's `.grok/litgrok/auto-handoff.json`.
- **Status row first.** Grok shares how full the context is with the status row and with no hook, so add [the row](#the-lit-status-row) first; it lives in your user settings and only needs doing once.
- **Trusted hooks.** The Stop hook that does the asking is a project hook like the others, so it runs in a trusted Git root (`/hooks-trust`).

Run it inside the project; from a subfolder it finds the Git root on its own:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

`auto-handoff status` then reads the setting back, says where each part of it came from, and warns you about anything that would keep it from working.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-on-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-on-light.webp" width="960" alt="Terminal card titled demo — zsh. The command litgrok auto-handoff on 60 prints Automatic handoff is ON at 60 percent for this project., When a turn ends with the context at or above that percent, the model is asked to write a handoff and then to tell you to run /compact.; during a start-work run or lit-loop goal it writes the handoff and goes on. Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json. Note: no Git root above /private/tmp/lgpics-auto/home/demo, so this setting belongs to that folder alone. Then litgrok auto-handoff status prints Automatic handoff: ON at 60 percent, Set by: .grok/litgrok/auto-handoff.json, Percent: 60, from .grok/litgrok/auto-handoff.json, Grok's own auto-compact point: not reported yet (the status line reports it while automatic handoff is ON; Grok's documented default is 85 percent), It needs the LitGrok status line (litgrok install --user --status-line) to see how full the context is. Without it, nothing happens., Compaction and resume: a Grok Build hook cannot start a compaction or submit a prompt, and Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json." /></picture></p>

### What you see in a session

Once the context comes within ten points of your percent, the status row shows a yellow warning with how close it is. When a turn ends at or above your percent, the Stop hook keeps the model going for one more step and asks it, once, to write the handoff with the `lit-handoff` procedure; the card reads `⚠ handoff requested`.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-session-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-session-light.webp" width="960" alt="Terminal card titled demo — grok status line. Three framed status cards during a /litwork turn, each with a pink-to-violet-to-orange frame and, on its top edge, a blue-to-pink Tokyo Night gradient pill 🔥 LIT, · litwork 1m40s, 1 tool and WORK ● at the right. Inside, the stage map plan ✓, work, review, done with work lit, and the skill litwork as a pink-to-violet pill; on the bottom edge ctx 54% or 61% with a gauge, 2m, Grok 4.5 [high] and handoff@60%. A half-sunk sun in cyan, blue and purple stands at the right with stars and a dotted sea. At 54% the warning reads ctx 54% → handoff at 60%. At 61% it reads ctx 61% ≥ handoff at 60%. After the Stop hook asks for the handoff it reads handoff requested." /></picture></p>

When the packet is saved, the model ends with one plain line: "Handoff saved. Run /compact now." Type `/compact` then, since Grok lets no hook start a compaction; the next time a turn ends, LitGrok points the model at the saved handoff and asks it to check the current files and continue from its next steps.

Grok also compacts on its own at 85 percent unless you changed that, so choose a percent below it.

### Turning it off, or deciding per shell

`auto-handoff off` stops it for the project and keeps your percent, so a plain `auto-handoff on` later brings back the same number.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-off-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-off-light.webp" width="960" alt="Terminal card titled demo — zsh. The command litgrok auto-handoff off prints Automatic handoff is OFF for this project., 60 percent is remembered for the next &quot;on&quot;. and Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json." /></picture></p>

You can also decide from the environment you start Grok Build in, which is handy for a single shell or a script:

- **`LITGROK_AUTO_HANDOFF=1`** turns the feature on for every session started from that environment, and `0` keeps it off there.
- **`LITGROK_AUTO_HANDOFF_PERCENT`** sets the percent and wins over the saved one.
- **`status`** tells you when the environment is overriding the project file.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/auto-handoff/auto-handoff-env-dark.webp" /><img src="./docs/assets/auto-handoff/auto-handoff-env-light.webp" width="960" alt="Terminal card titled demo — zsh. After export LITGROK_AUTO_HANDOFF=1 LITGROK_AUTO_HANDOFF_PERCENT=50, the command litgrok auto-handoff status prints Automatic handoff: ON at 50 percent, Set by: LITGROK_AUTO_HANDOFF, Percent: 50, from LITGROK_AUTO_HANDOFF_PERCENT, LITGROK_AUTO_HANDOFF in this environment overrides .grok/litgrok/auto-handoff.json., then the auto-compact, status line and compaction notes and Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json." /></picture></p>

[Every step in detail, including what happens when a handoff is stale or written by another session](./docs/guide.md#automatic-handoff-in-detail).

## The ground rules in your user rule

A user install also leaves a short ground-rules section at the end of `~/.grok/rules/00-litgrok.md`, so every Grok Build
session on your machine knows the basics before any skill loads: a prompt starting with `lit` is LitGrok's activation
word, plans live in `plans/` and the handoff in `.handoff/HANDOFF.md`, and a push, a publish, a tag or a version bump
waits for your explicit yes.

The section is LitGrok's own, and you decide whether it stays. `litgrok doctor` and `litgrok ground status` print a
`GROUND:` line with its presence and version; `ground off` takes it out and keeps it out, and `ground on` puts it back.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok ground status
npm exec --yes --package @litfamily/litgrok@latest -- litgrok ground off
npm exec --yes --package @litfamily/litgrok@latest -- litgrok ground on
```

`install --no-ground` skips it for that one run. For a single repository, an approved lit-init can add the same agreement
as its own project file, `.grok/rules/10-litgrok-ground.md`, by running `litgrok ground project`.

## Skills and helpers, on their own

Start a prompt with `lit`, and LitGrok picks the skills that fit and gives Grok the key steps of each, so the model
does not have to open every skill file first. Seven skills travel this way: `debugging`, `refactor`,
`structural-search`, `litresearch`, `lit-humanizer`, `lit-crucible` and `review-work`. Before its first file change,
Grok names its choice in one line, such as `Skills: debugging use`, or writes `<skill> skip: <reason>`, and follows it.
Plain wording is enough ("find the root cause", "refactor this without changing behaviour"). To choose yourself, type
the skills after `lit`: `lit +debug the login crash`, `lit +refactor src/dates.js` or `lit +viz +ui make a dashboard`.
One name is enough, and a plan holds at most eight beside the lead.

When the task is big or risky, Grok also calls helpers. The choice comes from your words alone and sits on a ladder of
five rungs:

- `single`: a small fix stays a single pass.
- `explore`: a whole-repository audit starts with a read-only explorer.
- `parallel`: work across several named packages gets one helper per package, and each helper that writes files gets
  its own worktree.
- `fan-out`: for dozens of similar items, Grok first asks you once, with the size and cost.
- `review`: a risky change (migrations, login or token code, releases) gets a fresh reviewer before Grok calls it done.
  The reviewer's brief carries a limit of about five minutes and asks for the likeliest failures first.

`litgrok why "<prompt>"` prints the rung, the skill plan and the rule behind them for any prompt, and changes nothing.
A prompt without `lit` gets none of this. Grok Build hands these notes over on the turn's first tool call, so a reply
that uses no tool goes without them.

## Commands and settings

Most of LitGrok needs no command: you type `lit` and work. These commands look after the rest. Run each one from the
project folder, as `npm exec --yes --package @litfamily/litgrok@latest -- litgrok <command>`, or as plain
`litgrok <command>` when the package is installed globally.

| Command | What it does |
| --- | --- |
| `litgrok config` | Lists every setting with its value and choices. `litgrok config <key> <value>` changes one for the next turn or command. The keys are `autonomy`, `receiptGate`, `verifyNudge`, `mark`, `agentFile`, `attribution`, `notify`, `glyphs`, `motion`, `look`, `club`, `band`, `autoUpdate` and `permissionMode`. Today `autonomy`, `receiptGate`, `verifyNudge`, `notify`, `glyphs`, `motion` and `agentFile` change what LitGrok does; the others are saved choices that nothing reads yet. They live in LitGrok's own files under `~/.grok/`, and none of them changes Grok Build's own settings. |
| `litgrok start-work autonomy [ask or zero-touch]` | Shows or sets how a plan run behaves: no questions (default) or the asking run. Same switch as `config autonomy`. |
| `litgrok start-work restore <run id> [--exact]` | Puts the project back as it was when that run began. `--exact` also removes the files made since. |
| `litgrok start-work lane-finalize [--session-id <id>]` | Closes a helper whose stop never arrived and holds a run open. |
| `litgrok why "<prompt>"` | Shows which workflow, rule, rung and skill plan a prompt takes. Changes nothing. |
| `litgrok sessions` | Lists the live LitGrok sessions of this project, newest first. |
| `litgrok evidence` | Prints the goal criteria, the helper lanes and the quality-gate signals the session log holds. Changes nothing. |
| `litgrok prune` | Reports which lines in `AGENTS.md` and `.grok/rules/*.md` cost tokens and could go. Edits nothing. |
| `litgrok litgoal create-goals`, `status`, `criteria`, `record-evidence`, `checkpoint`, `steer`, `complete` and more | Keeps one goal per project with its criteria, evidence and open questions. The `litgoal` skill holds the verbs. |
| `litgrok wikify capture`, `save`, `review`, `query`, `config` | A project-local knowledge store under `.grok/litgrok/wikify/`. |
| `litgrok public-read <url>` | Reads a public page with SSRF checks and says how reliable the fetch was (`strong`, `auth-required`, `not-found`, `rate-limited`, `blocked` or `fetch-error`). |
| `litgrok workflow-check`, `litgrok workflow-stage <family> <stage>` | Checks that hooks, rules and skills are in place, and moves the session's stage. |
| `litgrok update` | Prints the registry's latest version, then runs the install again with the flags you pass. LitGrok starts no update by itself; `litgrok doctor` names a newer version and the command that installs it. |
| `litgrok path`, `litgrok run -- <grok arguments>` | Print the installed `.grok` folder, or start Grok Build once an install exists (`--dry-run` only prints the command). |
| `litgrok style eli5`, `eli5-ko` or `off` | Prints a short plain-language reminder. Grok Build has no output-style switch, so this changes nothing in the host. |
| `litgrok invite [@<github-id>]` | Records an inviter on your machine. Nothing is sent. |
| `litgrok extensions prune-versions` | Lists old cached extension versions; deletes them only with `--yes`. |

In a session you can also type a few whole-prompt words. `go` answers a plan's approval question like `yes` for two
hours. `lit approve`, `lit approve x`, `lit deny`, `lit clear` and `lit skip-row` answer a list in ask mode. `lit pause`
and `lit resume` (also `pause`, `stop here`, `잠깐`, `멈춰`) stop and go on. `lit cancel` ends the project's run from any
session, and `lit check-back` reports where it stands. `lit-handoff auto on 60` turns on automatic handoff.
[Every verb, flag and result](./docs/guide.md#cli-commands-and-settings).

## Use LitGrok in Grok Bot and Cursor

You can use the same planning and review habits inside Grok Bot, without a separate Grok Build install. The
Cursor-format manifest at `.cursor-plugin/plugin.json`, which Grok Bot and Cursor both read, points them at the 43
skills in `.grok/skills`. Ask with the folder name and the job, such as "lit-plan this change" or "litwork the to-do
list", and the bot reads that skill and works with the tools it already has.

LitGrok has no separate small edition for an app. This skills-only manifest is the one other way in: it loads the same
skills, and everything that needs a hook stays with Grok Build, as the table below shows.

Grok Bot's **Connect apps** reads the Cursor Marketplace, so add LitGrok there from this repository:

1. In Cursor, open **Customize**, choose **Add Marketplace**, pick **From GitHub Repository** and paste `https://github.com/wjgoarxiv/litgrok`.
2. In the marketplace section Cursor then shows with LitGrok in it, press **Add**.
3. In Grok Bot, open **Connect apps**, find LitGrok under **Your plugins** and add it; connect GitHub if the Bot asks for it.

Grok Bot reads marketplaces when it starts, so if LitGrok is not listed yet, restart Grok Bot and look again.

The hooks, the project rule, the status row and the LIT mark stay with Grok Build: Grok Bot shows only the skills and
connectors a plugin brings, and hooks are started by Grok Build itself. Skills that run a bundled script, such as the
slide and document skills, need Node.js or Python on the computer that runs them.

<details>
<summary>What loads in Grok Build and what loads in Grok Bot</summary>

| Piece | Grok Build | Grok Bot |
| --- | --- | --- |
| Skills | The install copies the 43 folders into `.grok/skills`, and you call one by name. | The plugin points at those folders, and you call one by its folder name in the message. |
| Agents | Eleven definitions in `.grok/agents` take a bounded job, such as a plan or a review. | No agent definitions load; the bot does the work with the tools it already has. |
| Hooks | The twelve registrations run after you trust the project with `/hooks-trust`. | None run: the plugin declares skills only, and hook commands are started by Grok Build. |
| Project rule | `.grok/rules/00-litgrok.md` is the guidance the session reads. | The working habits are written into the skill files, so the bot reads them there. |
| Status row and LIT mark | `--status-line` on a user install draws the row, and a trusted session opens with the LIT mark. | Neither appears; Connect apps lists the plugin's skills. |

</details>

<details>
<summary>The 43 skill names you can call</summary>

`autoconference`, `autoresearch`, `browser-drive`, `comment-checker`, `debugging`, `deep-interview`, `frontend-ui-ux`, `lit-brainstorm`, `lit-burnoff`, `lit-burnoff-file`, `lit-code`, `lit-commit`, `lit-comprehend`, `lit-crucible`, `lit-diagram-drawer`, `lit-docx`, `lit-adhd`, `lit-handoff`, `lit-hijack`, `lit-humanizer`, `lit-init`, `lit-plan`, `lit-pptx`, `lit-schematic`, `lit-scientific-visualization`, `lit-team`, `lit-typographic-motion`, `lit-xlsx`, `litgoal`, `litgrok`, `litresearch`, `litwork`, `lsp`, `lsp-setup`, `readme-studio`, `refactor`, `review-work`, `rules`, `start-work`, `structural-search`, `ultra-brainstorm`, `visual-qa`, `wikify`.

</details>

## How it works

A `lit` prompt passes through three layers. The project rule picks the skill from your words, and the workflow skills
walk the stages one at a time: questions, plan, work, review, done. Underneath, the trusted hooks keep the record and
hold a turn when a check fails, so a planning turn cannot end until its plan is saved and a deliverable full of hedges
is refused before it is written.

| Piece | What it does |
| --- | --- |
| Skills | Instructions the session reads when you call one by name or start a prompt with `lit` |
| Agents in `.grok/agents` | Take a bounded job from a workflow skill, such as a plan, a review or a prose pass |
| Project rule `.grok/rules/00-litgrok.md` | Tells Grok Build which skill fits a request |
| Hooks | Show the LIT mark, keep the status row current, check deliverable wording before it is written, log the order of events |

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/route.en.dark.png" /><img src="./docs/assets/readme/diagrams/route.en.light.png" width="960" alt="Diagram titled What happens when you type lit. You type lit task or /litwork task; a prompt goes to the project rule .grok/rules/00-litgrok.md, which matches your words to a skill and picks start-work. start-work hands a bounded job to the agents, .grok/agents/litgrok-*.md, 11 definitions such as planner, executor and verifier. The workflow skills sit in a row, one stage each: deep-interview (interview), lit-plan (plan), start-work with litwork (work), review-work (review) and done (all rows checked). Below them are the trusted hooks from hooks/hooks.json. When a plan turn ends, Stop's plan gate holds the planning turn until plans/slug.md is saved, and asks for the project files plans/slug.md and .handoff/HANDOFF.md. On each Edit or Write, PreToolUse runs deliverable-hedge-guard, which denies a hedged deliverable with exit 2, so the deliverable is checked by lit-humanizer rules before the file is written. UserPromptSubmit records the stage your prompt names, routes nothing and prints nothing, and appends a line to the session ledger .grok/litgrok/session-ledger/, which the LIT status row reads." /></picture></p>

Once you trust the hooks, they log the order of events in `.grok/litgrok/session-ledger/`. Nothing runs in the
background: when the session ends, the work waits in the handoff until you, or the next session, pick it up.
[Where LitGrok keeps its state](./docs/guide.md#where-litgrok-keeps-its-state) and
[what goes over the network](./docs/privacy.md).

### The same route, drawn as a plant

If you think in process diagrams, this is the same session as a small plant: the prompt comes in on the left, each
workflow skill is a vessel, and the hooks are the instruments on the lines between them.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-plant.en.dark.png" /><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/schematic/lit-plant.en.png" /><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/schematic/lit-plant-loop.en.dark.webp" /><img src="./docs/assets/readme/schematic/lit-plant-loop.en.webp" width="900" alt="Looping process-flow drawing of the lit workflow in Grok Build, with flow marching along the lines. A Prompt enters the header labelled project rule 00-litgrok.md, metered by instrument FQR-101 for UserPromptSubmit, which signals the session ledger. The header feeds four vessels in series: deep-interview, lit-plan, start-work and review-work. Between lit-plan and start-work, analyser AIC-102 (Stop, plan gate) works a control valve, and a side stream takes plans/slug.md off the plan line. Between start-work and review-work, AIC-103 (PreToolUse, hedge guard) works a second valve. After review-work, AIC-104 (review-work verdict) works a three-way valve: Checked work leaves on the right, and a red findings line, stream 6, runs back into start-work. A stream table lists stages interview, plan, work and review, what each line carries (answered questions, an approved plan, the change and its tests, the change to judge, findings) and what gates it. The key reads Prompt, Work in progress, Saved or checked, Findings back to work, Hook signal." /></picture></p>

<details>
<summary>What each part of the plant stands for</summary>

The project rule is the header that feeds the prompt to whichever stage your words named. The `UserPromptSubmit` meter
records every prompt into the session ledger, the `Stop` plan gate holds the plan line until `plans/<slug>.md` is saved,
and the `PreToolUse` guard closes the work line on a hedged deliverable. At the end, `review-work` is a three-way valve:
checked work leaves on the right, and findings run back to the work vessel for another pass.

The tags on the instruments and the stream numbers belong to the drawing. The names on the vessels, the
hooks and the files are the real ones from this repository.

</details>

## Extensions

LitGrok's core is complete and works on its own: planning, building, review, research, handoff and the rest of the lit
workflow need nothing else. Ten skills that make finished files, such as decks, documents, spreadsheets, figures, design work and
video covers, are now LitFamily extensions on the LitFamily extension shelf,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). Install the ones you use beside LitGrok for
the full LitFamily experience, and leave out the rest.

`litgrok install` still copies 43 skill folders: the 33 core skills and a short note under each extension's old name.
A request for one, by its slash name, a bare `lit` prompt or an agent that preloads it, still reaches that note, which
asks one yes/no question and, on a yes, installs it for you; nobody has to type the install command. The picture shows which skills sit where and the four steps `litgrok extensions install` takes
to bring one back.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./docs/assets/readme/diagrams/core-extensions.en.dark.png" /><img src="./docs/assets/readme/diagrams/core-extensions.en.light.png" width="960" alt="Diagram titled Core and extensions in LitGrok. litgrok install copies 43 skill folders into .grok/skills. On the left, the core, 33 skills complete on its own, in five groups. Plan, build and review: litwork, lit-plan, start-work, review-work, deep-interview, lit-brainstorm, lit-crucible, litgoal, lit-team, ultra-brainstorm. Research: litresearch, autoresearch, autoconference, lit-hijack, browser-drive, lit-comprehend. Code: lit-code, lit-commit, debugging, refactor, structural-search, lsp, lsp-setup, comment-checker, lit-burnoff, lit-burnoff-file, lit-init, rules. Carrying work over: lit-handoff, lit-adhd, wikify. Prose and the host: lit-humanizer, litgrok. In the middle, ten same-name notes, each pointing with an arrow to its folder under wjgoarxiv-skills variants/litgrok/: lit-pptx, lit-docx, lit-diagram-drawer, lit-schematic, lit-scientific-visualization, frontend-ui-ux, visual-qa, lit-typographic-motion, readme-studio, lit-xlsx. Below, bringing one extension back with litgrok extensions install skill --yes, in four steps: 1, check: grok plugin list --json and the eight skills folders, and a personal copy stops it; 2, move aside: each store copy, whole, into a dated folder under ~/.grok/extension-backups; 3, copy: grok plugin uninstall, then grok plugin install folder --trust; 4, receipt: Grok Build's registry.json, read back by grok plugin list --json, with source, store path and time. Notes: the other verbs are litgrok extensions list, check, update, remove and prune-backups; by hand, each note keeps the git clone and install lines." /></picture></p>

For Grok Build each extension is its own folder under `variants/litgrok/`, a one-skill plugin with everything it reads
inside it. Run from the project root. In a terminal the command prints its plan and asks `Install now? [y/N]` (Enter is
No); the answer `y` does the whole install. `--yes` skips the question, and `--dry-run`, CI or a pipe stop after the plan:

```bash
litgrok extensions install lit-pptx
litgrok extensions install lit-pptx --yes
```

<details>
<summary>What <code>--yes</code> does, step by step</summary>

With `--yes` it fetches the shelf into its own cache folder
(`~/.cache/litgrok/extensions-src`, a shallow copy of `variants/litgrok/` only; `--from "<path to your
wjgoarxiv-skills clone>"` uses a clone you already have), runs the same two checks the manual route below
uses, and stops when a personal copy of the skill sits in a folder Grok reads. It names that folder and
the line that moves it aside, and never moves it itself; `--allow-shadow` installs beside it with a
warning instead. An installed copy that differs from the shelf, or a second copy from another clone, is
first copied whole into a dated folder under `~/.grok/extension-backups/`, then uninstalled, so exactly
one live copy is left. The install itself is `grok plugin install "<folder>" --trust`, and Grok Build's own
plugin list is the receipt: LitGrok writes no record of its own.

</details>

`update` and `remove` ask `Update now? [y/N]` and `Remove now? [y/N]` the same way; the question names `--trust` wherever
the extension is installed, because Grok Build then trusts the extension's code. `prune-backups` deletes only with `--yes`:

| Verb | What it does |
| --- | --- |
| `litgrok extensions list` | Shows the ten extensions and what is installed, from which folder and when. |
| `litgrok extensions check` | Reports duplicates, competing same-name skills, copies whose source folder is gone and the backups with their size, with the line that fixes each; exits 1 while something needs action. |
| `litgrok extensions update` | Pulls the shelf and reinstalls only the extensions that differ from it. |
| `litgrok extensions remove lit-pptx` | Backs up and uninstalls a copy that came from a shelf folder, and refuses a plugin of that name from anywhere else. |
| `litgrok extensions prune-backups --older-than 30` | Lists the backups with their size and deletes them only with `--yes`. |

Pick several at once with `--family decks|documents|figures|design|video-covers` or `--all`. `litgrok doctor` prints a
one-line summary of the check.

At the end of `litgrok install` and `litgrok update` in a terminal, one `[y/N]` offers every extension you do not have
yet (a same-name skill of yours is left alone and named). Enter is No, and a No is remembered in
`~/.grok/litgrok-extensions-offer.json`, so the next update does not ask. LitGrok's own `--yes` is not consent to the
pack; a run without a terminal prints one line and asks nothing. Inside a Grok Build session, a request for a
missing extension gets the same question once, and a yes runs `litgrok extensions install <skill> --yes` for you.

Films and README covers come from two of the extensions: `lit-typographic-motion` (a treatment first, then a short film
checked by a QA gate, or a silent README cover loop) and `readme-studio`. The `litgrok motion-runtime` command left with
the skill, and the plugin pre-warms its own engine.

<details>
<summary>Install an extension by hand</summary>

Clone the shelf once. Then, from the project root, run two
read-only checks and the install line for each skill you want (`lit-pptx` here):

```bash
git clone https://github.com/wjgoarxiv/wjgoarxiv-skills
grok plugin list --json | grep -cF '"name": "lit-pptx"'
grep -L '^description: "Moved: lit-pptx ' {.grok,.agents,.claude,.cursor,~/.grok,~/.agents,~/.claude,~/.cursor}/skills/lit-pptx/SKILL.md 2>/dev/null
grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust
```

LitGrok keeps a short note under each old name, so `/lit-pptx`, the bare `lit` routes and the agents
that preload these skills still answer: the note says the skill is a LitFamily extension now and gives
you its install line. The line names the skill's folder path, so Grok Build copies only that folder, a
few megabytes at most. A `#` subfolder source (`<clone>#<folder>` or `owner/repo#<folder>`) would copy
the whole repository, `.git` included, over 200 MB for each skill.

The plugin goes into Grok Build's own
plugin store, never into `.grok/skills/`, where LitGrok's installer keeps the note, so `litgrok install`
keeps updating LitGrok cleanly. Once it is installed, the skill answers as `<skill>:<skill>` beside the
note, and `grok plugin uninstall <skill>` removes it.

The checks are there because Grok Build keeps one copy per name and does not merge. The first counts
the plugin copies already installed; above 0, skip the install, because a second install of the same
folder stops with `already installed` and changes nothing. The second prints any personal `SKILL.md`
with that name in a skills folder Grok reads (project `.grok`, `.agents`, `.claude`, `.cursor`, and the
same four in your home), leaving out LitGrok's own note.

Such a copy takes the bare `/lit-pptx` name
ahead of the note, so move its folder (the printed path without `/SKILL.md`) out whole before you
install. The backup goes to a dated folder Grok does not scan, and nothing is deleted:

```bash
mkdir -p ~/.grok/extension-backups && mv "<that folder>" "$(mktemp -d ~/.grok/extension-backups/$(date +%Y%m%d-%H%M%S)-XXXXXX)/"
```

</details>

<details>
<summary>Update or remove an extension by hand</summary>

To update an extension, `grok plugin update` is no help: for a local folder it reports the plugin as
already live and copies nothing. Pull the clone, then uninstall and install again:

```bash
git -C "<path to your wjgoarxiv-skills clone>" pull
grok plugin uninstall lit-pptx
grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust
```

If the first check counted more than one copy (the same skill installed from two clones), run the
uninstall line once for each. `grok plugin uninstall <skill>` on its own removes an extension; your
clone keeps the source. `litgrok install` and its updates never touch Grok Build's plugin store.

</details>

<details>
<summary>The install line for each of the ten extensions</summary>

| Skill | Folder in wjgoarxiv-skills | Install line |
| --- | --- | --- |
| `frontend-ui-ux` | `variants/litgrok/frontend-ui-ux/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/frontend-ui-ux" --trust` |
| `visual-qa` | `variants/litgrok/visual-qa/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/visual-qa" --trust` |
| `lit-typographic-motion` | `variants/litgrok/lit-typographic-motion/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-typographic-motion" --trust` |
| `readme-studio` | `variants/litgrok/readme-studio/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/readme-studio" --trust` |
| `lit-diagram-drawer` | `variants/litgrok/lit-diagram-drawer/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-diagram-drawer" --trust` |
| `lit-schematic` | `variants/litgrok/lit-schematic/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-schematic" --trust` |
| `lit-scientific-visualization` | `variants/litgrok/lit-scientific-visualization/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-scientific-visualization" --trust` |
| `lit-docx` | `variants/litgrok/lit-docx/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-docx" --trust` |
| `lit-pptx` | `variants/litgrok/lit-pptx/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust` |
| `lit-xlsx` | `variants/litgrok/lit-xlsx/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-xlsx" --trust` |

</details>

<details>
<summary>What the installer tells you about extensions</summary>

The installer tells you this when you install or update, and when it finds a same-name copy of an
extension in a skills folder it adds one line that points at `litgrok extensions check`. On an update from 1.0.34 or older it also
names the old engine caches still on disk (`~/.cache/litgrok/office-docs` and
`~/.cache/litgrok/motion-runtime`, under `$XDG_CACHE_HOME` if you set it); nothing reads them now,
because the extensions keep their own cache, so you can delete them.

If you use the LIT status row, it
adds a one-line reminder for the first session after. Grok Build ignores what a session-start hook
prints, so without the status row the install output is the only place you see it.

</details>

## Requirements, update and uninstall

You need Node.js and Grok Build. Slides need Node.js 20.9 or
newer, and the office skills install their pinned tools into their own cache the first time you use them.

To update, run the [install line](#install-in-30-seconds) again. Two more commands look after an install:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
```

- **`doctor` only reads:** it prints the installed version and the `GROUND:` line, and when npm has a newer version, the command that installs it, leaving the choice to you.
- **`uninstall` removes only what it put there:** it takes the scope you installed with (add `--user` for a user install), and if you edited a file, it stops before removing anything and names that file.
- **A user uninstall** also takes out the status-line keys LitGrok wrote, if you left them unchanged.
- **The LIT mark:** `install`, `uninstall` and `--help` open with the synthwave LIT mark, sized to your terminal's width.
  A narrow terminal, a terminal that cannot draw block glyphs, or output that goes to a pipe or a log gets the single
  line `LIT · grok build` instead, and `--no-color` or `NO_COLOR` draws the mark with no colour. A new session opens
  with the same mark at its small size, without colour, because a hook's output is a pipe.

The installer never runs `git init`, trusts hooks, signs in or picks a model for you; those
steps, and your API keys, stay with you in Grok Build.

## Learn more

- [Guide](./docs/guide.md): pictures of what LitGrok prints, the promo film, install options and
  the status row, safety checks, automatic handoff in detail, slides and documents, and fixes for
  common problems.
- [All skills](./docs/skills.md): the 43 skills, one row each, with a picture of each.
- [Operational reference](./docs/reference.md): installation, hooks, terminal output, payload
  checks and source provenance.
- [Project rule](./.grok/rules/00-litgrok.md), [skill folders](./.grok/skills),
  [changelog](./CHANGELOG.md), [privacy and local data](./docs/privacy.md) and
  [migration from the old npm name](./docs/reference.md#npm-package-migration).
- [LitFamily](https://github.com/wjgoarxiv/litfamily): the same way of working for other coding agents.

## LITFAMILY

The cover shows LitGrok's status lines in the sunset look under the LITFAMILY wordmark, and the seven LitFamily products each work on their own in their own host: install just the one you use, and it needs none of the others.

The cover is brand motion made with the LitFamily motion skill: animated artwork, with no Grok session recorded in it. If your system asks for reduced motion, you see a still frame instead. The film near the top of this page shows the status line at work: the line is LitGrok's own output and the Grok Build screen around it is redrawn.

<p align="center"><img src="./docs/assets/readme/ascii-readme.svg" width="480" alt="LIT ASCII B mark — Grok" /></p>

<details>
<summary>Copy ASCII logo</summary>

```text
                             ▄▄▄▄
                   ▗███▌   ▗██████▖
 ▗▄▄▄▄▄          ▗▟████▌   ▝██████▘
 ▐█████        ▗▟██████▌    ▝▀▜█▀▘
 ▐█████      ▗▟███████▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄▄
 ▐█████    ▗▟█████████████████████████ ▐█▀
 ▐█████    ████████████████████████████▀
 ▐█████    ██▛▘   ▄ ▄▄▄▄▖▄▄▄▄▄▄▄▄▄▄▄▄▄▖
 ▐█████    ▀    ▄██ ████▌█████████████▌
 ▐█████       ▄████ ████▌█████████████▌
 ▐█████     ▄█████▛
 ▐█████  ▗▟█████▀▘       ▄▄▄▄▄     ▗▖
 ▐█████ ▐█████▀          █████     ▐▛▀
 ▐█████ ▐███▀            █████
 ▐█████ ▐█▀              █████
 ▐█████ ▝                █████
 ▐█████▄▄▄▄▄▄▄▖          █████
 ▐███████████▛           █████
 ▐██████████▀            █████


grok
```

</details>

If LitGrok saves you some re-explaining, a star on GitHub helps other Grok Build users find it.

To contribute, start with a small issue or pull request; the [contributing guide](./CONTRIBUTING.md) lists the checks to run first. See also [security](./SECURITY.md), the [code of conduct](./CODE_OF_CONDUCT.md) and [support](./SUPPORT.md). LitGrok is released under the [MIT license](./LICENSE); the name and logos follow the [trademark policy](./TRADEMARK.md).
