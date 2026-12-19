# LitGrok guide

[README](../README.md) · [한국어](./guide_ko-KR.md) · [All skills](./skills.md) · [Reference](./reference.md)

This page holds the details behind the [README](../README.md): what LitGrok prints on screen, the other ways to install it, and how each feature behaves. If you have not installed LitGrok yet, start with the README.

## Carry the spark into the next session

> **A spark has been placed in your hands. Put it to work.**
>
> A bug you want fixed. A screen you want built. A project you want to finish.
>
> Starting takes a line. When the session changes, the harder part is finding where you left off. LIT guides you through leaving a goal, a plan, a checked result, and a next step with your project.
>
> **Leave something the next session can pick up.**

```text
Plan → Build → Verify → Hand off
```

When you end a session with `/lit-handoff` (see the [quick start](../README.md#quick-start)), it tells you where it saved the handoff. In the next session, give Grok Build that path and ask it to read the handoff and check the current files before continuing. The handoff goes to `.handoff/HANDOFF.md` in a new Git project, or to `HANDOFF.md` in a folder without Git. If a root handoff already exists, it is reused. [Where handoffs go](../.grok/skills/lit-handoff/SKILL.md).

If something breaks while you work, paste the actual error back into the session.

All of this happens inside your session, with the skills guiding each step, and LitGrok runs nothing in the background. When the session ends, the work waits there until you, or the next session, pick it up from the handoff.

## What you will see on screen

The pictures below show what LitGrok prints in your terminal, so you can see it before you install anything. Each one is output from LitGrok's own installer, SessionStart hook, prompt hook and status-line command, run on an empty demo project with a temporary home folder. Only the path of that home folder is shortened to `~`. Each one is drawn as a dark terminal card on a mint-to-sky background, in the style of carbon.now.sh, and looks the same on a light or a dark page; your own terminal will use its own fonts and colors. The version number, the file count and the timings inside a picture belong to the run they were captured from.

The installer opens with the LIT mark and the package version, then says where the files will go and how many there are. Scope names the folder (here the demo project's `.grok` folder; `--user` would pick your home folder) and Payload counts the files, which are byte-identical copies. The MODEL ROUTE card tells you Grok Build keeps choosing the model, so the installer asks no model question and writes no model keys. The mark itself is now the synthwave LIT scene in LitGrok's lilac-to-violet chrome, sized to the terminal's width, and `uninstall` and `--help` open with it too. A narrow terminal, one that cannot draw block glyphs, or output to a pipe or a log gets the single line `LIT · grok build`.

<p align="center"><img src="./assets/screens/install-plan-dark.webp" width="960" alt="Terminal card titled demo — litgrok install. After ~/demo $ litgrok install --yes, the synthwave LIT mark: the letters LIT in lilac to violet over a half-sunk orange and pink sun, a pink grid below, and the line litgrok · Grok Build skills, project rules, and hooks. Then INSTALL with 01 · Scope project scope → /private/tmp/lgpics-inst/home/demo/.grok (use --user for user scope), 02 · Payload 408 files · byte-identical copies only, whole packaged .grok tree, byte-identical copies only, and MODEL ROUTE, Model selection: host-owned, Grok Build owns model and effort; the installer writes no model keys." /></p>

*Captured from the installer.*

Add `--dry-run` and you get the same plan followed by the line DRY RUN — no files written, and then one line for every file the installer would copy. The picture stops after the first three of those lines; the Payload line of your own run gives the total. Every other preview case listed under [Safety and uninstall](#safety-and-uninstall) prints the same kind of output, and its no-files-written line names the reason.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-dry-run-dark.webp" /><img src="./assets/screens/install-dry-run-light.webp" width="960" alt="Terminal card titled demo — litgrok install --dry-run. INSTALL with 01 · Scope project scope → /private/tmp/lgpics-inst/home/demo/.grok (use --user for user scope), 02 · Payload 408 files · byte-identical copies only, whole packaged .grok tree, byte-identical copies only, MODEL ROUTE, Model selection: host-owned, Grok Build owns model and effort; the installer writes no model keys, then DRY RUN — no files written and the first would install lines: would install /private/tmp/lgpics-inst/home/demo/.grok/.cursor-plugin/plugin.json, would install /private/tmp/lgpics-inst/home/demo/.grok/agents/litgrok-executor.md, would install /private/tmp/lgpics-inst/home/demo/.grok/agents/litgrok-korean-prose-editor.md." /></picture></p>

*Captured from the installer with `--dry-run`.*

A real install works through four checks. Payload counts the files, Safety confirms the install path is clear, Ownership compares every file with what is already on disk (a fresh project has none, so nothing conflicts), and Write copies them. At a terminal the four checks stand in one card that folds to a row when they are done, and a closing card says LitGrok is installed and lists what stays with you: project hooks need a trusted Git root, so it points to `/hooks-trust`, and it says the installer never runs `git init` or changes trust. Its last line tells you to restart Grok Build. A refused file leaves the checks on screen, with every refused path printed in full, and closes with a red card that names the stage and the reason.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-done-dark.webp" /><img src="./assets/screens/install-done-light.webp" width="960" alt="Terminal card titled demo — litgrok install. A dim line: Installs into ~/demo/.grok, project scope (--user for user scope). 408 files, byte-identical copies. A check row: Install steps 4 of 4 checked. The closing card: LitGrok is installed. Installed: Scope ~/demo/.grok (project scope; use --user for user scope), Files 408 written · 0 already-current · 0 owned. Settings: Model route host-owned; the installer writes no model keys, Model picker host limit — Grok Build owns session selection; no model keys are written, Output styles host limit — Grok Build exposes no output-style selector; the installer writes no style keys. Next: Hooks project hooks require trust from a Git project root, Trust use /hooks-trust or, on Grok Build 1.0.13, grok --trust inspect --json, Left to you Installer never runs git init or changes trust, Restart restart Grok Build." /></picture></p>

*Captured from the installer.*

A `--user` install asks one question first, whether LitGrok may add its short ground rules to your user rule. The question is a card: `y` or `n` answers at once, the arrow keys or Tab move between the two buttons, and Enter takes the filled one, which starts on No. Esc never answers, and Ctrl+C leaves with nothing written. Once answered, the card folds into one row.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/install-card-dark.webp" /><img src="./assets/screens/install-card-light.webp" width="960" alt="Terminal card titled demo — litgrok install --user. A dim line: Installs into ~/.grok, user scope (--project for project scope). 408 files, byte-identical copies. A card: LIT 1/1 · Ground rules [y/N], Adds a short LitGrok section to your user rule, ~/.grok/rules/00-litgrok.md; No leaves it out, and later installs stop asking (litgrok ground on adds it). Buttons Yes and No (default). Agent? See npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --agent. y / n answer, arrows switch, Enter = No, Ctrl+C stop." /></picture></p>

*Captured from the installer with `--user`.*

The cards are for a person at a terminal. With `--yes`, `CI` or a preset `LITGROK_GROUND`, in a pipe, with `TERM=dumb`, or in a window under 40 columns or 12 rows, the installer prints the plain INSTALL STEPS and INSTALL RECEIPT lines, ending in `Status: Ready`, so scripts and agents read what they always read. A terminal without UTF-8 gets the same cards in plain ASCII. The pill and the filled button have round ends where the status row's would be round, by [the same rule](#an-optional-status-row), and square ones elsewhere.

When a session starts in a trusted project, the SessionStart hook prints the LIT mark and one line saying the payload is present. If you see it, the hooks are loaded in that session; if it never appears, start with [Hooks do not show up](#hooks-do-not-show-up). The hook writes plain characters, so this mark has no colors; the installer banner above is the colored one.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/session-start-dark.webp" /><img src="./assets/screens/session-start-light.webp" width="960" alt="Terminal card titled demo — SessionStart hook. The small synthwave LIT sunset mark in plain characters, and under it the line LitGrok payload present: skills, project rules, hooks, and the npx installer." /></picture></p>

*Captured from the SessionStart hook.*

The optional [status row](#an-optional-status-row) is a card that Grok keeps at the bottom of the screen. Until a prompt names a LitGrok skill it is four lines: a flame `🔥 LIT` pill and the state on the top edge, a line that says whether a turn is running with a small sun beside it and the sea below, and the context gauge, the model with its reasoning effort, the session's cost and the Git branch on the bottom edge. Once a prompt starts a skill, here `/litwork`, it grows to five. The top edge adds the skill and the turn's time, the tool calls so far and the subagents still running, with the stage as the state at the right. Inside, the stage map shows plan passed and work in progress with three of the plan's seven tasks checked, and the shell command in flight for 12 seconds; the next line has the task gauge and the next open task; the one under it the skill as a pill and the last test run. The sun, the stars and the sea stand in cells none of those words use. The window shows both states: the prompt hook was given an ordinary question first, then a `/lit-plan` prompt whose turn saved a seven-task plan and stopped, then a `/litwork` prompt. LitGrok's tool and subagent hooks logged three tool calls, one of them a real `node --test` run of three passing tests, and two subagents, one of them finished; then a shell command started, and the status-line command answered 12 seconds later. The model name, the effort, the 42%, the 2m window, the cost, the branch and the 1m42s turn are sample values passed in as input, since Grok supplies the real ones. The spinner in front of Bash turns at every redraw, and the sunset takes a step. The hooks ran as an installed copy, so the mark shows its version.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/status-row-dark.webp" /><img src="./assets/screens/status-row-light.webp" width="960" alt="Terminal card titled demo — grok status line. Above, the status row between workflows, a four-line ready card: the blue-to-pink Tokyo Night gradient pill 🔥 LIT · ready, IDLE on the right, ● ready, and the bottom edge ctx 42%, 2m, Grok 4.5 [high], git main. Below, during a /litwork turn, a five-line card: 🔥 LIT · litwork 5s, 1 tool, WORK ●; the stage map plan, work 1/3 lit, review, done; task 1/3, next ▸ 2. Fix the misspelling in notes.txt.; skills litwork; Bash · 0:05; the bottom edge ctx 42%, 2m, Grok 4.5 [high], $0.42, git main. Both cards carry the half-sunk sun in cyan, blue and purple." /></picture></p>

*Captured from the prompt, tool and subagent hooks and the status-line command.*

## Watch it in motion

This film follows one spark for about twenty-two seconds. The lime dot on the LIT mark lights the mark when you type a line, hops through Plan, Build, Verify and Hand off, lights the status row, rides a handoff card into a fresh terminal and comes home to relight the mark.

<p align="center"><a href="./assets/promo/promo.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/promo/promo-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./assets/promo/promo-preview.webp" /><img src="./assets/promo/promo-preview.webp" width="880" alt="LitGrok promo film. A charcoal block LIT mark sits in the dark with one glowing lime dot. A typed litwork line lights the mark and shows the LIT IGNITED line. The mark shrinks to the corner and its dot travels a rail across the words Plan, Build, Verify and Hand off. A status row switches from LIT to LIT IGNITED with litwork. A card with Built, Checked and Remains hands the work to a fresh terminal that types Pick up where we left off. The dot returns to relight the mark beside Keep the work lit., For Grok Build and the install command." /></picture></a></p>

The film is animated artwork made with LitGrok's own film skill and set in Pretendard. The terminals and the status row show strings LitGrok really prints. The sample prompt, the card rows and the fresh terminal's line are illustrations, and the flames are drawn shapes. No Grok session was recorded for it. With reduced motion switched on you see a still frame. [Watch the MP4](./assets/promo/promo.mp4) to hear its generated music bed.

## Install options

The plain install in the [README](../README.md#install-in-30-seconds) is enough for most people. This section covers the other ways in, the optional status row, and what the installer checks before it writes or removes anything.

### Try a local package

To install from a package file instead of the npm registry, put its real absolute path in a variable, then run these two lines separately:

```bash
LITGROK_PACK='/absolute/path/to/the-provided-package.tgz'
npm exec --yes --package "$LITGROK_PACK" -- litgrok install
```

### An optional status row

LitGrok can also keep a status row on screen in Grok: which LitGrok skill your last prompt started, the model, and how much of the context is used. It lives in your user settings, so you switch it on with a user install:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --user --status-line
```

This adds a `[ui.status_line]` entry to `~/.grok/config.toml` that refreshes every two seconds. LitGrok backs the file up before changing it, and if you already have a status line of your own, it leaves the file alone. Uninstalling with `--user` later removes only what LitGrok added, and only if you haven't edited it since.

Grok reads this setting only from user or administrator configuration, never from a project or a plugin, which is why a project install can't turn it on ([status-line docs](https://docs.x.ai/build/features/status-line), [settings reference](https://docs.x.ai/build/settings/reference)).

Add `--notify` to the same command for a finish alert. It writes a `[ui.notifications]` table that has Grok raise its own terminal notification when a turn completes, needs your approval or fails, even while the terminal has focus. Grok's default notifies only while you are looking elsewhere. If you already have notification settings, LitGrok leaves them alone, and a user uninstall removes only the unchanged table it added.

<details>
<summary>What the row shows</summary>

In a truecolor or 256-colour terminal on a dark background the row is a framed card. When no LitGrok skill is active it has four lines: `🔥 LIT · ready` on the top edge, the state inside beside a two-row sun over a line of sea, and `ctx 42%` with its gauge, the size of the window, the model with its reasoning effort (shown only when Grok reports one), the session's cost so far and the Git branch on the bottom edge. The top-edge pill carries the installed version (`🔥 LIT v<version>`) and gives it up first when the row is narrow. The context gauge stays orange until 70%, turns yellow there and red at 90%. A value Grok does not send shows as `?` or is left out. With 16 colours or none, on a light background, or in a row under 35 cells the same facts are one unframed line, like `[🔥LIT vX.Y.Z] | Grok 4.5 [high] │ ctx [█▎░] 42%/2m │ $0.42 │ git main`.

The label comes from your latest prompt. LitGrok looks for the first of these names that appears in it: `lit-scientific-visualization`, `lit-handoff`, `lit-brainstorm`, `lit-adhd`, `lit-rewind`, `autoconference`, `autoresearch`, `lit-plan`, `litwork` or `review-work`. A bare `lit` shows as `litwork`. Names inside inline or fenced code don't count, so pasting a snippet won't change the row.

Once a prompt starts a skill, the row grows into the LIT card, which always takes the five lines Grok shows, so it does not jump while work runs. Its top edge reads `🔥 LIT · litwork 1m42s` with the tool calls, the subagents still running and the state at the right: the stage (`WORK ●`) while a turn runs, a green `DONE ✓` for twenty seconds after it finishes, `YOUR TURN` with the reason when Grok waits for you, `ERROR ✗` after a turn that failed, or `IDLE ○`. The frame says the same by colour: pink through violet to LitGrok's flame orange (`#FF6337`) at work, amber for your turn, red for an error, green when done, and faded when idle. Inside are the stage map with the tool in flight, the task gauge with the next open task, and the skill as a pill with the last test verdict, a warning, and other sessions of the same workspace when there are any. With 16 colours or none the card is four unframed lines with a bar down the left edge and the chips in one flat colour. A 256-colour terminal keeps the framed card. Truecolor, bold and emoji all displayed correctly in the status row on Grok Build 1.0.13.

Ends are one shape everywhere. Every pill and gauge of the row, and every pill and button of the installer, is round, or every one is square; the two never mix. `litgrok install --glyphs round` or `square` saves your choice in `~/.grok/litgrok-hud.json`, where later installs and SSH sessions keep it, and `--glyphs auto` takes it back. `LITGROK_HUD_GLYPHS=round` (or `nerd`, which also adds small icons) makes them round for one environment, `square`, `basic` or `ascii` makes them square, and `auto` passes over the saved choice. On auto they are round in Windows Terminal, the VS Code terminal, WezTerm, Ghostty and kitty, which draw round ends themselves; square over SSH, where the fonts on this machine are not the ones on screen; and otherwise round when a font file on this machine is named like a Nerd Font. LitGrok reads only the file names, and keeps the answer for a day in its temporary folder.

An installed icon font is one half: the terminal has to use it too. `litgrok install --round` adds `SymbolsNerdFontMono-Regular.ttf` (the symbols-only Nerd Font v3.5.1) with its license to `~/Library/Fonts` on macOS or `${XDG_DATA_HOME:-~/.local/share}/fonts` on Linux, when no icon font is there yet. It downloads one archive with a pinned SHA-256, or reads the copy named in `LITGROK_ICON_FONT_ARCHIVE`; a failure leaves the install as it is and says why, and `uninstall` removes only the files it added and you left unchanged. Every install and `litgrok doctor` end with a `ROUND_ENDS:` line: `shown`, `ready`, `check` or `square`, with the reason and one fix. For `check`, look at the pill that `litgrok install --agent` prints: if both ends are round, rerun the install with `--glyphs round`; if you see boxes, set a full Nerd Font in your terminal or the symbols font as its fallback. Terminal.app has no fallback setting, so it needs a full Nerd Font.

A short terminal shows fewer of the card's lines. Grok says how many, and the card then drops lines from its middle and keeps its frame closed; when the window grows it grows back.

The sunset fills what is left. In the framed card, the three inner lines carry a half-sunk sun with stars over it and a sea that runs outward along the last of them, all in cells no text uses; the four-line card between workflows gets a two-row sun. Grok redraws the row about every 300 ms while a turn runs, and each redraw draws the scene for its moment: light ripples over the sun, the stars twinkle and the sea travels by changing colour or an ASCII mark, and every nine seconds a shooting star crosses. It is a stepped picture rather than a smooth film, because a status command draws only when Grok asks it to. Between turns it stands still, and it fades once the card is idle. It never moves or covers a word and never makes the card taller; a long row sends it down to a one-row sun, and where that has no room either it stays away. `lit-adhd` gives the sun its rewind colours, and `YOUR TURN` turns it amber.

The card shows a yellow warning when something needs you: the plan gate held a planning turn that hasn't saved its plan, automatic handoff asked for a handoff, or the context is close to your handoff percent. The top edge says which in a few words, and the skills line says it in full, such as `⚠ plan gate: save plans/<slug>.md`. Grok's own numbers give the timer; the counts come from LitGrok's session log, and anything LitGrok can't read is left out rather than guessed. On a narrow screen the card gives up the counts first, and the skill name, the current stage and the context gauge stay to the end.

A few switches change how it draws. For a row with no color at all, set `NO_COLOR` (an empty value works too) or `LITGROK_HUD_COLOR=0` in Grok's environment; the chips become brackets such as `(🔥 LIT)`. If your terminal shows fewer colors, `LITGROK_HUD_COLOR=256` draws the same framed card and sunset with the nearest 256 colours and square ends, and `LITGROK_HUD_COLOR=16` picks the nearest 16 and draws the plain unframed rows. `LITGROK_HUD_MOTION=off` (or `subtle`) holds the sunset still. A terminal that reports a light background in `COLORFGBG` gets the unframed rows; Grok does not tell the row its theme, so if you use a light theme and your terminal sets no `COLORFGBG`, choose 16 for the plain rows. `LITGROK_HUD_GLYPHS=round` draws round ends and `LITGROK_HUD_GLYPHS=nerd` adds small icons to them, which need a Nerd Font in your terminal; `LITGROK_HUD_GLYPHS=basic` keeps square ends, and `LITGROK_HUD_GLYPHS=ascii` keeps to plain ASCII for fonts that lack emoji, box or braille characters. `LITGROK_HUD_LINES=1` keeps the status row to its one line, where an active skill shows as `🔥 LIT IGNITED · litwork 🔥`.

Once a prompt names a workflow skill, the card adds a map of where the session is in the LIT workflow, such as `plan ✓ ━━ work 3/7 ━━ review · ── done ·` with `⠹ Bash · 0:31` at its right edge, and under it a line like `└ task 3/7` with a gauge and `next ▸ 4. README demo GIF`. In the unframed rows the current stage is `[work 3/7]`, the gauge `▮▮▮▯▯▯▯`, and the test verdict and the tool stand on that second line. `deep-interview` starts the interview stage, `lit-plan` (or `lit plan` as the first words) the plan, `start-work`, `litwork` or a bare `lit` the work, and `review-work` (or `lit review`) the review; interview appears only when the session went through it. `lit brainstorm`, `lit ideation` and `lit idea` open `lit-brainstorm`, which shows on the status row and leaves the stage where it was. A later bare `lit` in the same session keeps the stage it is in, the task count and the test badge; only a named skill moves the stage, and `lit new` or `lit restart` as the first words of a prompt starts the line over. Stages behind are grey with a tick, the current stage is the filled block, and while working it counts the checked tasks of the newest plan in `plans/` and names the first one still open. Done lights up when a review turn ends with every task in that plan checked. While a turn runs, the rail into the current stage carries a pink cell that moves one step at each redraw, and the tool in flight is named with its time so far. The test badge is the verdict of the last command that called a test runner, with the passing count, or the failing count when it failed. LitGrok keeps only stage names, task counts, the open task's title and that verdict; never the prompt, a command or its output. On a narrow screen the rails get shorter first, then the stage names give way, and the current stage always stays.

The row runs as a status command, so the hook count stays at twelve.

</details>

### Safety and uninstall

To see every destination before anything is written, add `--dry-run`:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --dry-run
```

Before it upgrades or removes a file, the installer checks that the file is one it put there. If you edited the file, it belongs to something else, or the path looks unsafe (a symlink, say), the installer stops before writing anything and names the file it refused.

Some runs only preview. The installer lists what it would do, prints `no files written`, and stops; its last line says nothing was installed. That happens in these cases, even if you pass `--yes`:

- `--dry-run`: you asked to see the plan first.
- `--no-color`: a preview without color.
- `CI` in the environment. A CI job always gets a preview.

Without `--yes`, a run that has no terminal attached, such as a script or a pipe, is a preview too, and so is one with `NO_COLOR` in the environment, even empty. Add `--yes` when a script should really install; it then works without a terminal, and `NO_COLOR` only takes the color away, as long as none of the cases above apply.

To remove LitGrok, uninstall the way you installed it: plain for a project install, with `--user` for a user install.

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall --user
```

If you installed from a local package, remove it with the same package in the same project:

```bash
npm exec --yes --package "$LITGROK_PACK" -- litgrok uninstall
```

A user uninstall backs up `~/.grok/config.toml`, then takes out only the status-line keys LitGrok wrote and you left unchanged. Your other settings stay as they are. To update LitGrok, run `install` again.

A few things stay with you. Trusting hooks, creating the Git root, signing in and choosing a model all happen in Grok Build, and the installer leaves them, and your API keys, untouched. One hook, the hedge guard, stops vague hedging wording before it is written into a deliverable; if the host has an error, it steps aside and lets the write through (it is fail-open). The package tests check the files we ship. To see what your own session loaded, open it from the repository root and check `/hooks` and `grok inspect --json`. [Host boundaries and verification](./reference.md#verify).

## The routes you will use most

Day to day, most work goes through the commands below. Each one hands Grok Build a skill's instructions; your session shows what the model actually does with them.

| Type this | What happens |
| --- | --- |
| `/litwork` | Starts the shipped work checklist for a bounded task. |
| `handoff` or `/lit-handoff` | Carries the checked result and the next step into another session. |
| `/lit-brainstorm` | Opens a question into many options and a short list to pick from. |
| `ultra-brainstorm <topic>` | Runs the idea hunt with a hundred or more cheap agents in one workflow, after one question about how many and what it costs. |
| `/lit-plan` | Writes a plan with concrete checks; `yes` to its approval question starts the work, and `yes goal` also sets its `Done when` check as the goal. |
| `/start-work <approved-plan>` | Executes a plan you approved. |
| `/review-work` | Reviews a plan before work or a change after it, with its evidence. |
| `/litresearch` | Runs bounded, source-traceable research without overstating the evidence. |
| `lit team <goal>` | Makes this session the orchestrator: it splits the work, launches the team, watches it, merges and re-verifies. |
| `lit adhd` | Answers "where was I" in six lines; `lit adhd detail` shows the board and `lit adhd recap` draws a journey map: finished plans, what runs, what waits on you, the north star and one next step. |

A `lit` prompt that fits several skills gets a one-line plan: `litwork` or the named lead first, then up to eight more skills, each cut named; `lit +viz +ui <task>` names them yourself. The plan reaches the model through the project rule, the first tool call and one turn-end check, since Grok Build drops what a prompt hook prints.

### The plan run: no questions, or asking

A plan run starts when you answer a `lit-plan` approval question with `yes`, `yes goal` or `go`, or type `start-work`. The run lives in `.grok/litgrok/start-work/run.json`. By default it asks nothing.

- **The restore point.** Before the first step LitGrok records your project in a private store, `.grok/litgrok/start-work/snapshots.git`, without touching your own Git. It leaves out `.env` and key files, `node_modules`, files over 5 MB and folders with their own git repository, skips a project over 500 MB or past fifty thousand files, and keeps the last five runs. `litgrok start-work restore <run id>` puts the files back as they were; `--exact` also removes the files made since. The end report prints that line with the run id.
- **What runs and what is refused.** Every local call runs. Refused, never parked: a push, tag, publish, version bump or release; a commit the plan's `Run charter:` line did not name; git calls that destroy history; secrets, settings and real host homes; writes into `.git`, the run state or outside the project (a `Scope roots:` line in the plan opens a folder for the actions it names); a download piped into a shell; and `sudo`. A command that prints a credential is refused in both modes. Each refusal is listed in `run.json` (`skippedSteps`) and in one end report.
- **How it ends.** When every row is ticked and the plan's `## Done when` check passes, the run closes itself and Grok says so in one line. A row you can unblock carries an indented `BLOCKED:` line; one nobody can do carries `IMPOSSIBLE:`. A check LitGrok cannot run is handed to the model once, and the run then closes saying it was not run.
- **The asking run.** `litgrok start-work autonomy ask` (or `litgrok config autonomy ask`) parks those steps instead and shows one list at the end of the turn, answered by typing `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause` or `lit resume`. `zero-touch` brings the default back. A folder without Git, a project too large to snapshot, or a failed snapshot also runs in ask mode and says so once. `litgrok start-work autonomy` alone prints the current mode.
- **Pausing, cancelling, watching.** `pause`, `stop here`, `잠깐` or `멈춰` as the whole prompt stops the run in both modes, and `lit resume` or a typed `start-work` goes on. `lit cancel` ends the project's run from any session. Another session may read a live run but not change it. `lit check-back` reports where it stands without starting a model turn.
- **After a compaction.** A Grok Build hook cannot start `/compact` or type a prompt. With automatic handoff on, the model saves the handoff and the current row, and the first turn end after the compaction resumes the run. After a `/compact` you ran on an idle session, type `continue`.

### Skills and helpers on a `lit` prompt

A `lit` prompt gets the key steps of the skills that fit. Seven skills carry them: `debugging`, `refactor`, `structural-search`, `litresearch`, `lit-humanizer`, `lit-crucible` and `review-work`. The model names its choice before its first file change, as `Skills: debugging use` or `<skill> skip: <reason>`. Type `lit +debug`, `lit +refactor` or `lit +viz +ui <task>` to choose yourself; one name is enough. Helpers sit on a ladder of five rungs picked from your words: `single` (most tasks), `explore` (a read-only explorer for a repository-wide read), `parallel` (one helper per named package, a worktree for each writer), `fan-out` (many similar items; it asks first, with the size and cost) and `review` (a fresh reviewer for a risky change, with a limit of about five minutes in its brief). `litgrok why "<prompt>"` shows the rung and the plan. A prompt without `lit` gets none of this; only a request for a diagram, a data figure, an equipment drawing or a film is offered that skill with the turn's first tool call, beside "none".

### Project hooks

The twelve hook registrations live in [`hooks/hooks.json`](../hooks/hooks.json). They show the LitGrok mark when a session starts, keep the optional status row current, check deliverable wording before it is written, and log the order of events. Like any project hook, they run only in a trusted Git root (see [Quick start](../README.md#quick-start)).

### The first line of an activated reply

Several LitGrok skills, `/litwork` among them, ask the model to open an activated reply with one line before anything else. For `/litwork` it looks like this:

🔥 **LIT IGNITED · litwork** 🔥

If you see it, the work has started. The line is a request to the model, so check the result itself before you trust it.

## Automatic handoff in detail

The [README](../README.md#automatic-handoff) has the short version. Here is the full set of switches and what happens on each step.

A long session eventually fills the context window, and Grok then compacts the conversation and drops detail. LitGrok can ask for a handoff before that happens: once the context reaches a percent you choose, the model writes one while it still remembers everything. The feature is off until you turn it on, and the percent is always yours. LitGrok has no built-in default.

Turn it on from the project root and pick your own number:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

- `auto-handoff on <percent>` turns it on at that percent, a whole number from 1 to 99. Plain `auto-handoff on` brings back the percent you used last, and asks for one if you never chose.
- `auto-handoff off` turns it off and remembers the percent for next time.
- `auto-handoff status` shows whether it is on, where each setting came from, and any warning.
- `LITGROK_AUTO_HANDOFF=1` turns it on for every session started from that environment, and `0` keeps it off there. `LITGROK_AUTO_HANDOFF_PERCENT=60` sets the percent and wins over the saved one. A percent outside 1 to 99 leaves the feature off, and `status` tells you why.

The choice is saved in `.grok/litgrok/auto-handoff.json` in the project. Here is what happens once it is on, and which steps LitGrok does for you on Grok Build:

| Step | On Grok Build |
| --- | --- |
| Reading how full the context is | Automatic, but only through the status row from [An optional status row](#an-optional-status-row). Grok gives hooks no other view of the percent, so without the row nothing happens. |
| Asking for the handoff | Automatic. When a turn ends at or above your percent, the Stop hook keeps the model working and tells it to write the handoff with the `lit-handoff` procedure. It asks once per crossing, and the model still has to follow the request. While a `start-work` run or a `lit` goal is going, it asks for the handoff and then the current row, and the turn does not stop for `/compact`. |
| Compacting | Yours to run, or Grok's. Grok lets no hook start a compaction, so outside a run the model ends with one plain line, "Handoff saved. Run /compact now." During a run it says the run goes on: Grok compacts at its own point, and the first turn end after that resumes the run. If you run `/compact` yourself on an idle session, type `continue`. Grok compacts by itself at 85 percent unless you changed that, so pick a percent below it. `status` warns when yours is not. |
| Bringing the handoff back | A reminder. While a plan row is open or a workflow stage is running, the `PreCompact` hook also saves a short note (stage, plan position, current row, last test verdict) before each compaction, and the first tool call afterwards returns it once. After the compaction, the next turn end asks the model to read the handoff this session saved. Grok discards what a prompt hook prints, so the reminder cannot arrive any sooner. LitGrok skips a handoff that is older than the request or that another session wrote. |

After you compact and the context grows past your percent again, the cycle starts over. Like every project hook, this one runs only in a trusted Git root (`/hooks-trust`, see [Quick start](../README.md#quick-start)). The context figure lives in the temporary status-row folder described in the [reference](./reference.md#persistent-status-line-opt-in), and each step is noted in the session ledger.

## Where LitGrok keeps its state

Once trusted, the hooks log the order of events in `.grok/litgrok/session-ledger/`. To continue in a new session, give it the handoff path.

That ledger records session ids, folders and tool names, so the `.grok/litgrok/` folder that holds it (and the automatic-handoff setting) gets its own `.gitignore` containing `*` the first time LitGrok writes there. Committing your installed `.grok` skills, rules and hooks then leaves this runtime state behind.

[Checklist and hook boundaries](../.grok/skills/litwork/SKILL.md) · [Handoff destinations](../.grok/skills/lit-handoff/SKILL.md) · [Install details](./reference.md#install)

## Pages, slides, documents and prose

Use `/frontend-ui-ux <surface and outcome>` to build and inspect an interface you are allowed to change. With a clear brief it goes straight to working code; when something important is unclear, it asks one focused question first. If you only ask for a review or a plan, it changes no files. frontend-ui-ux and visual-qa now ship in wjgoarxiv-skills; without it, `/frontend-ui-ux` asks one yes/no question, installs it on a yes (`litgrok extensions install frontend-ui-ux --yes`, which runs `grok plugin install --trust`) and builds nothing on a no. The manual line is `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/frontend-ui-ux" --trust`.

For concept and technical diagrams, use the `lit-diagram-drawer` skill. Its slash route, `/lit-diagram-drawer`, hasn't been confirmed in a live Grok Build session yet, so find it through `/skills`. Ordinary interfaces go to `/frontend-ui-ux`, and plots of measured data go to `/lit-scientific-visualization`. For drawings of real equipment — a P&ID, an equipment layout, a journal apparatus figure or an isometric cutaway — use the `lit-schematic` skill. All three drawing skills now ship in wjgoarxiv-skills; in LitGrok each name asks one yes/no question until the plugin is installed and installs it on a yes; the manual line is `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`. To port someone else's published technique into your skill or system, use the `lit-hijack` skill: it captures with provenance, gates the licence, and proves parity on the real surface.

For slides, use `lit-pptx`; for reports and Word documents, use `lit-docx`; for Excel workbooks, use `lit-xlsx`. All three now ship in wjgoarxiv-skills; in LitGrok each name asks one yes/no question and installs it on a yes; the manual line, kept as a fallback, is such as `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust`. If you type a bare `lit` and describe what you want, the project rule asks Grok Build to choose one or more of them from your wording, and your session shows which one it picked. 
Neither skill starts from one fixed look. Before it writes a slide or a page, it reads the request for the things that shape a design: who reads the file, whether it is presented or sent ahead, how much of it is tables, pictures or steps. Then it picks a direction for that job. The reply names the direction, gives the reason in a sentence and mentions two others that would also suit, so you can switch with one word. A bare `lit` request gets all of this without a single question.

Decks have thirteen directions, each with its own colours, title placements and slide layouts: a dense numbers review, a pitch with one idea per slide, a picture-led deck, a teaching deck, a research talk, a Korean briefing deck, an editorial layout, a dark keynote, an engineering review, a loud launch pitch, a Bauhaus design lecture, a risograph community programme and a newsroom data story. Slide titles name the topic, and the claim sits in the body with the basis and source of its figures, so the slides use the whole page. Documents have six restrained directions: report, brief, manual, proposal, memo and journal. They share one quiet print page with ink headings and plain ruled tables, and they differ in structure: the first page, the summary, the heading numbers, the few components each allows and the running head. Korean documents follow Korean conventions for dates, table captions and numbering. Publisher profiles (Elsevier, ACS, IEEE, Nature, korean-generic) and the older AZURE and BOILERPLATE deck templates still work when you ask for them by name. Pretendard is the typeface throughout.

Both skills bring their engines, templates and QA scripts with them. The first time you use one, it installs its pinned dependencies into its own cache. Slides need Node.js 20.9 or newer; Word documents and the base installer don't depend on that. Each skill page lists its commands and the optional render tools.

`/readme-studio <repository and outcome>` and `/lit-typographic-motion` now come from wjgoarxiv-skills. In LitGrok each name asks one yes/no question and installs the plugin on a yes (the manual line is `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`); it makes nothing until the plugin is installed. [The readme-studio note](../.grok/skills/readme-studio/SKILL.md).

Use `lit-humanizer` for longer edits or a careful Korean review. Separately, a guard reads new text before Grok writes it into a reader-facing file. Clear problems have to be rewritten before the file is saved; milder ones come back as suggestions. Word and PowerPoint files are read right after they are created, and PDFs too when `pdftotext` is installed. If it can't read a file, it leaves the file as it is and tells you what it skipped.

### Browser automation

The `browser-drive` skill drives pages through [agent-browser](https://github.com/vercel-labs/agent-browser), a command-line browser engine that LitGrok doesn't install for you. Check for it with `npm run probe:browser-drive`. If the probe says it's missing, run `npm install -g agent-browser` and then `agent-browser install`.

### Scientific figures

`lit-scientific-visualization` and the scientific-visualization source it follows moved to wjgoarxiv-skills; LitGrok no longer ships `.grok/vendor/`. Once it is installed, the note hands the request to it, and you can also start it with `/lit-scientific-visualization:lit-scientific-visualization <request>`.

## CLI commands and settings

- `litgrok config [<key> [<value>]]` — lists all LitGrok settings (`autonomy`, `receiptGate`, `verifyNudge`, `mark`, `agentFile`, `attribution`, `notify`, `glyphs`, `motion`, `look`, `club`, `band`, `autoUpdate`, `permissionMode`) or changes one. The choices and defaults are `autonomy` `zero-touch` or `ask`; `receiptGate` `off`, `shadow` (default) or `enforce`; `verifyNudge` `on` or `off` (default); `notify` `off` (default), `finish` or `finish+sound`; `glyphs` `auto`, `round` or `square`; `motion` `full`, `subtle` or `off`; `autoUpdate` `on` or `off`; `permissionMode` `safe`, `balanced` or `yolo`. `attribution` (`keep` or `off`) is a saved preference that nothing reads yet; Grok Build has no documented key for it. `mark`, `look`, `club` and `band` are saved display choices of LitGrok's own that no card reads yet. Everything lives in files under `~/.grok/` that LitGrok owns, and none of it edits Grok Build's own `config.toml`.
- `litgrok start-work autonomy [ask|zero-touch]` — prints or sets how a plan run behaves; the same switch as `config autonomy`. `litgrok start-work restore <run id> [--exact]` puts the project back as it was when a run began. `litgrok start-work lane-finalize [--session-id <id>]` closes a helper lane whose stop never arrived. [The plan run, step by step](#the-plan-run-no-questions-or-asking).
- `litgrok why "<prompt>"` — prints the workflow, the rule that chose it, the runner-up, the rung and the skill plan a prompt takes, from the same code the prompt hook uses. It reads and writes no state.
- `litgrok evidence` — prints each goal criterion with its text and evidence note, the helper lanes `laneState` reads from the session ledger, and the quality-gate signals that ledger already holds. It does not change those files. An empty section says `empty`.
- `litgrok style eli5|eli5-ko|off` — prints a short plain-language reminder in English or Korean, or clears it. Grok Build has no output-style selector, so this does not change how the host writes.
- `litgrok prune [--json] [--root <dir>]` — read-only report on always-loaded files (`AGENTS.md`, `.grok/rules/*.md`), token estimates, and lines that restate the repository or belong in a test/lint.
- `litgrok sessions [--json]` — read-only list of live sessions in the current project, newest first.
- `litgrok invite [@<github-id>] [--json]` — records an inviter locally (nothing sent over the network) and stores the `club` choice (`litgrok config club off`), which no card reads yet.
- `litgrok public-read <url> [--json]` — SSRF-safe public reader with structured fetch verdicts (`strong`, `auth-required`, `not-found`, `rate-limited`, `blocked`, `fetch-error`).
- `litgrok wikify capture|save|review|query|config` — cooperative project-local knowledge store under `.grok/litgrok/wikify/`.
- `litgrok workflow-check [--json]` and `litgrok workflow-stage <family> <stage>` — read-only readiness check and session stage updates.
- `litgrok start-work-next [--session-id <id>]` — prints the next active start-work continuation line.
- `litgrok litgoal create-goals|status|criteria|record-evidence|checkpoint|steer|record-review-blockers|complete|unknown|native-worker` — manages durable goal criteria, evidence, checkpoints, review blockers, steering, and unknowns.
- `litgrok update [--no-auto-update]` — prints the registry's latest version, then runs the install again with the flags you pass; `--no-auto-update` also saves `autoUpdate off`. LitGrok starts no update by itself: `litgrok doctor` names a newer version and the command that installs it, prints an update receipt when one exists, and prints `OFFICIAL_BUILD:` with a warning for a renamed copy.
- `litgrok path` — prints the installed `.grok` folder (the user install first, then this project's); it stops with the install line when nothing is installed.
- `litgrok run [--dry-run] -- <args>` — starts Grok Build with the given arguments, only after an install exists; `--dry-run` prints the `grok` command and starts nothing.
- `litgrok extensions prune-versions [--yes] [--dry-run]` — lists old cached extension versions and deletes them only with `--yes`.
- `litgrok install --permission-mode safe|balanced|yolo` (or `--yolo`) — records the chosen permission mode and prints Grok Build's launch guidance without modifying undocumented host config keys.

## When something does not work

### Hooks do not show up

Grok Build runs project hooks only from a trusted Git project root. In a plain folder, the installed skills and rules still load, and the hooks stay off.

For a new practice project, run `git init` yourself, then trust it. For an existing repository, open Grok Build from its real root. The installer never runs `git init` or changes trust.

On Grok Build 1.0.13, `grok --trust inspect --json` trusted and inspected the project in one step, even though `grok --help` doesn't list `--trust`. Other versions may behave differently.

### The installer only previews

Read the installer's output. If it says `no files written`, the same line names the reason: `DRY RUN`, `NO COLOR` or `NON-INTERACTIVE`. The cases behind each one are listed under [Safety and uninstall](#safety-and-uninstall); fix that one, run again, and wait for real writes before you continue.

### The status row is missing

Grok reads the row from user or administrator configuration, not from a project or plugin, so add it with a user install: `install --user --status-line`. See the [status-line reference](https://docs.x.ai/build/features/status-line).

For host limits and current verification steps, see the [operational reference](./reference.md#verify).
