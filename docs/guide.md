# LitGrok guide

[README](../README.md) · [한국어](./guide_ko-KR.md) · [All skills](./skills.md) · [Reference](./reference.md)

Everything the [README](../README.md) keeps short is here in full: what LitGrok prints on screen, every way to install it, how each route behaves, the settings and the extensions. If you have not installed LitGrok yet, start with the README.

## Contents

- [Carry the spark into the next session](#carry-the-spark-into-the-next-session)
- [Why LitGrok, and who it suits](#why-litgrok-and-who-it-suits)
- [Your first session](#your-first-session)
- [How a request starts](#how-a-request-starts)
- [The routes you will use most](#the-routes-you-will-use-most)
- [What you will see on screen](#what-you-will-see-on-screen)
- [More screens](#more-screens)
- [Watch it in motion](#watch-it-in-motion)
- [Install options](#install-options)
- [The LIT status row](#the-lit-status-row)
- [Automatic handoff in detail](#automatic-handoff-in-detail)
- [The ground rules in your user rule](#the-ground-rules-in-your-user-rule)
- [CLI commands and settings](#cli-commands-and-settings)
- [Extensions](#extensions)
- [Pages, slides, documents and prose](#pages-slides-documents-and-prose)
- [Grok Build and Grok Bot, side by side](#grok-build-and-grok-bot-side-by-side)
- [How it works](#how-it-works)
- [Where LitGrok keeps its state](#where-litgrok-keeps-its-state)
- [Check, update and remove](#check-update-and-remove)
- [When something does not work](#when-something-does-not-work)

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

When you end a session with `/lit-handoff` (see the [quick start](#your-first-session)), it tells you where it saved the handoff. In the next session, give Grok Build that path and ask it to read the handoff and check the current files before continuing. The handoff goes to `.handoff/HANDOFF.md` in a new Git project, or to `HANDOFF.md` in a folder without Git. If a root handoff already exists, it is reused. [Where handoffs go](../.grok/skills/lit-handoff/SKILL.md).

If something breaks while you work, paste the actual error back into the session.

All of this happens inside your session, with the skills guiding each step, and LitGrok runs nothing in the background. When the session ends, the work waits there until you, or the next session, pick it up from the handoff.

## Why LitGrok, and who it suits

Grok Build is quick to start: you type a line and it gets to work. The trouble comes later. A long session fills its
context and gets compacted, the next session starts without what the last one knew, and "done" often just means the
model said so, so you end up explaining again where you were and checking by hand what actually works.

LitGrok gives each session a routine to follow. A bigger change gets a written plan before the first edit, the work is
checked against that plan, and anything nobody could check is marked as unverified. Before you stop, a handoff file
records what was built, what was checked and what is left, so the next session can read it and carry on.

It suits Grok Build work that runs longer than one sitting: a feature spread over a few days, a bug you want a test to
prove fixed, a refactor you want reviewed before it merges. It also cleans up stiff English or Korean
prose. Slide decks, Word reports and drawings come from the [extensions](#extensions). LitGrok itself needs no account or
sign-in.

The film in the [README](../README.md#what-you-see) is one request from start to finish: you type a line, Grok does the
work, and the status row follows along. Stripped down to three lines, it goes like this:

```text
you typed   lit add a --shout flag that prints the greeting in capitals, with a test
it did      wrote the test first, changed greet.js, re-ran the tests and the CLI
it ended    node greet.js --shout Ada prints HELLO, ADA!   litwork complete · 35s · 2 tools
```

## Your first session

1. Open (or restart) Grok Build from the project's Git root. In a plain folder, run `git init`
   yourself first: without a Git root the skills and rules load, but the hooks stay off. Grok
   runs project hooks only after you trust them, so review and trust them in `/hooks-trust`.
   [Other ways to trust them, and what to check when hooks don't show up](#hooks-do-not-show-up).
2. Check that `/skills` lists the LitGrok skills and `/hooks` lists the hook registrations.
3. Send a small first task that needs no external service:

```text
/litwork Build a to-do list in one index.html with no external dependencies. Implement add, complete, and delete. Leave the checks performed and the next step. Do not open a browser automatically; give me the steps to check it myself.
```

4. Open `index.html` yourself and add, complete and delete an item. That click-through is the real test, and anything
   you didn't get to try stays marked unverified.

The reply to `/litwork` is asked to open with 🔥 **LIT IGNITED · litwork** 🔥, work
through the checklist, and end with what it checked and what comes next.
[Pictures of what LitGrok prints](#what-you-will-see-on-screen).

You can also begin a message with plain `lit` and describe the task. The project rule asks Grok Build to pick the
matching skill, and your session shows which one it picked. Before you stop for the day, ask for a handoff:

```text
/lit-handoff Record what we built, what we checked, and what remains. Tell me where you saved the handoff.
```

In the next session, give Grok Build the path it returned and ask it to read the handoff and check the current files
before continuing. A new Git project keeps it at `.handoff/HANDOFF.md`.
[Where handoffs go](../.grok/skills/lit-handoff/SKILL.md).

## How a request starts

**The easy way.** Start your request with `lit` and write the rest as usual:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

Grok sets the goal, writes a failing test, fixes the bug, checks the result and tells you what it checked. Most tasks
need nothing more.

Grok Build starts this a little differently from other agents. It does not pass a prompt hook's reply on to the model,
so no hook can switch `lit` on for you. Instead, Grok reads LitGrok's project rule on every turn. The rule treats
`lit` at the start of a prompt as the signal, and Grok then picks the matching skill itself; for a code change that is
usually `litwork`, as in the README's film. When you want to be sure which skill runs, type its name as a slash command:
`/litwork fix the date parsing bug in src/dates.js, with a test` does the same job.

The word can also come last, as in `fix the date parsing bug in src/dates.js lit` or `로그인 버튼 고쳐줘 lit`. LitGrok's
hooks read that as the start of a run, the same as a leading `lit`: in a project with a test command, the first turn
asks the goal question `Set goal for this lit-loop: /goal <condition>? (yes / no)`, with the words before `lit` as the
finish line. A trailing `litwork` or `lit-loop` works the same way, and `lit-loop <task>` at the start counts as a run
too. A bare `lit`, or `lit.` with only punctuation after it, asks nothing. The project rule still looks for `lit` at the
start when it picks the skill, so put it first, or use `/litwork`, when you want to be sure which skill runs.

A prompt without `lit` stays an ordinary Grok Build turn, and LitGrok adds nothing to it, with two exceptions. A prompt
that only asks where things stand, such as "What's next?", gets the `lit now` answer. And after a request to make a
diagram, a data figure, an equipment drawing or a film, the turn's first tool call offers that skill beside "none", and nothing loads until you choose. The offer waits for a tool call because Grok Build drops the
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

`lit crucible` also judges a plan you already have, and it says which of its three modes it is in on the first line. With no plan it makes the planning packet as before. With a plan and no ticked row it is a premortem: up to five likely causes of failure, each with its plan row and one small check, where the run would wait for you, and what should make you stop. During a run, or once a row is ticked, it answers `CONTINUE`, `FIX` (only the plan lines to change) or `STOP` (the one decision you need to make, written as a `BLOCKED:` line under the row), judged by a fresh read-only `explore` helper that is given file paths and the raw `git` output rather than the session's own summary. `lit crucible plans/<name>.md` names the plan; with several open plans and no path it asks which one. Grok Build drops the output of a prompt hook, so the skill text chooses the mode. The one thing a hook does is the `Stop` hook's second nudge for a row that has not moved, which mentions the check once for that row. Two cases no hook can see are named in the `start-work` text: right before a step that is hard to undo, and when a fact the plan relied on proves wrong. `lit-plan` offers the premortem on the line above the last one (the approval question) for a plan of eight or more rows, or one with a push, publish, migration or delete row.

## The routes you will use most

It ships 43 skills, 11 agents, one project rule, and thirteen hook registrations, and most days you type a handful of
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
| `lit now` | Tells you where this session stands and what you have to do; in a fresh session, a six-line card over your recent sessions, where `go` takes the step. `lit adhd` is the same. |
| `lit now detail` | Shows every recent session, plan and open question on one board. |
| `lit team <goal>` | Turns this session into the orchestrator of a team it splits, launches, watches and re-checks. |

[All 43 skills, with a picture of what each one gives you](./skills.md).

Paste one into Grok Build to try a route:

```text
/litwork Fix the date parsing bug in src/dates.js and add a test that fails without the fix.
/lit-plan Add CSV export to the reports page, with tests.
/start-work <the plan path it printed>
/review-work the changes on this branch
/litresearch Which SQLite settings matter most for write speed in a small web app? Cite your sources.
lit hijack https://example.com/post and docs/paper.pdf into .grok/skills/lit-humanizer
/lit-humanizer docs/intro.md
lit now
lit now detail
go
```

### How each route works

- **`/litwork`** follows its checklist to the end, so you can see what was done and what was only assumed.
- **`/lit-plan` and `/start-work`** suit a larger change: you read and approve the plan before `/start-work` runs it.
  You can then walk away. At each turn end LitGrok checks the plan and keeps Grok going while a row is open; when every
  row is ticked and the plan's `## Done when` check passes, the run closes itself and Grok tells you so in one line.
  By default the run asks nothing: it saves a snapshot first, runs every local call, and refuses only the few actions
  [listed further down](#the-plan-run-no-questions-or-asking). A refused step, such as a push, is listed in the end report with the `litgrok start-work restore <run id>`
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
- **`lit now`** is the one word to remember when you look back at the screen or come back after a break. `lit adhd` is the
  same, and so are `lit rewind`, `lit 지금`, `lit 현황` and `lit 어디까지`. If this session has work, it answers in about 25 lines:
  one sentence on where it stands, a line per stage with a bar for what was counted, what is happening now, and the exact
  words to type or "nothing, you can wait". A time appears only if it was measured. In a fresh session it reads every recent
  agent session of this repository and gives a card of about six lines: what finished and what started waiting since you last
  looked, the one thing to do now with the exact text to type, why, what waits after it, and how many sessions it could read.
  The card counts only what the records prove (a ticked plan, a commit), never a session's own claim, and a push or a release
  only ever appears as a question for you. If the step is what you want, type `go`.
  `lit now` changes nothing, answers no question that waits for your `yes`, and running work goes on after the answer. The
  plain question works too when it is the whole message ("What's next?", "Current status?", "현재 상황은?"). Grok Build lets no
  prompt hook add text for the model, so LitGrok's rule file and the skill's description carry all of this, and Grok decides;
  if it misses one, type `lit now`. With a task after the word (`lit now fix the login bug`) it is an ordinary `lit` task.
- **The board** is one word away, from any session: `lit now detail` shows how much is done, in progress, waiting on you and
  left, each plan as a milestone with a progress bar, and one card per session. `--here`, `--since 7d` and `--max 5` open the
  card with a narrower range.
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

### The plan run: no questions, or asking

A plan run starts when you answer a `lit-plan` approval question with `yes`, `yes goal` or `go`, or type `start-work`. The run lives in `.grok/litgrok/start-work/run.json`. By default it asks nothing.

- **The restore point.** Before the first step LitGrok records your project in a private store, `.grok/litgrok/start-work/snapshots.git`, without touching your own Git. It leaves out `.env` and key files, `node_modules`, files over 5 MB and folders with their own git repository. In a project over 500 MB or past fifty thousand files it leaves out the largest folders until the rest fits (the start note and the end report name them; a change or a delete in there cannot be undone, and the run refuses to delete those folders whole), and keeps the last five runs. `litgrok start-work restore <run id>` puts the files back as they were and deletes nothing: what it replaces or removes is first moved into `.grok/litgrok/restored-over/<run id>-<time>/` under the same names. `--exact` also takes away the files made since, into that same folder. The end report prints that line with the run id.
- **What runs and what is refused.** Every local call runs. Refused, never parked: a push, tag, publish, version bump or release; a commit the plan's `Run charter:` line did not name; git calls that destroy history; secrets, settings and real host homes; writes into `.git`, the run state or outside the project (a `Scope roots:` line in the plan opens a folder for the actions it names); a download piped into a shell; and `sudo`. A command that prints a credential is refused in both modes. Each refusal is listed in `run.json` (`skippedSteps`) and in one end report. An ordinary edit written as a loop over named values, or a small Python/sed/awk edit, is judged after the guard reads it plainly (data and comments taken out, one form per loop value); every plain form must pass, and a read-only edit is judged as reading the files it names. A script this run wrote is judged by the programs it starts, each start read as a shell command and judged as if typed, following scripts into the scripts they start within set caps; a start that cannot be read stays refused. In ask mode such a script still parks as `[X]`.
- **How it ends.** When every row is ticked and the plan's `## Done when` check passes, the run closes itself and Grok says so in one line. A row you can unblock carries an indented `BLOCKED:` line; one nobody can do carries `IMPOSSIBLE:`. A check LitGrok cannot run is handed to the model once, and the run then closes saying it was not run.
- **The asking run.** `litgrok start-work autonomy ask` (or `litgrok config autonomy ask`) parks those steps instead and shows one list at the end of the turn, answered by typing `lit approve`, `lit approve x`, `lit deny`, `lit clear`, `lit skip-row [N]`, `lit pause` or `lit resume`. `zero-touch` brings the default back. A folder without Git, or a snapshot that cannot be taken, also runs in ask mode and says so once. `litgrok start-work autonomy` alone prints the current mode.
- **Pausing, cancelling, watching.** `pause`, `stop here`, `잠깐` or `멈춰` as the whole prompt stops the run in both modes, and `lit resume` or a typed `start-work` goes on. `lit cancel` ends the project's run from any session. Another session may read a live run but not change it. `lit check-back` reports where it stands without starting a model turn.
- **After a compaction.** A Grok Build hook cannot start `/compact` or type a prompt. With automatic handoff on, the model saves the handoff and the current row, and the first turn end after the compaction resumes the run. After a `/compact` you ran on an idle session, type `continue`.

### Skills and helpers on a `lit` prompt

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

### Project hooks

The thirteen hook registrations live in [`hooks/hooks.json`](../hooks/hooks.json). They keep the optional status row current, check deliverable wording before it is written, and log the order of events. Like any project hook, they run only in a trusted Git root (see [Quick start](#your-first-session)).

### The first line of an activated reply

Several LitGrok skills, `/litwork` among them, ask the model to open an activated reply with one line before anything else. For `/litwork` it looks like this:

🔥 **LIT IGNITED · litwork** 🔥

If you see it, the work has started. The line is a request to the model, so check the result itself before you trust it.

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

When a session starts in a trusted project, the SessionStart hook prints the LIT mark and one line saying the payload is present. Grok Build ignores what this hook prints, so don't wait for it in the session: `/hooks` is where you see whether the hooks are loaded, and [Hooks do not show up](#hooks-do-not-show-up) helps when they are not. The picture is the hook's own output. It writes plain characters, so this mark has no colors; the installer banner above is the colored one.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/session-start-dark.webp" /><img src="./assets/screens/session-start-light.webp" width="960" alt="Terminal card titled demo — SessionStart hook. The small synthwave LIT sunset mark in plain characters, and under it the line LitGrok payload present: skills, project rules, hooks, and the npx installer." /></picture></p>

*Captured from the SessionStart hook.*

The optional [status row](#an-optional-status-row) is a card that Grok keeps at the bottom of the screen. Until a prompt names a LitGrok skill it is four lines: a flame `🔥 LIT` pill and the state on the top edge, a line that says whether a turn is running with a small sun beside it and the sea below, and the context gauge, the model with its reasoning effort, the session's cost and the Git branch on the bottom edge. Once a prompt starts a skill, here `/litwork`, it grows to five. The top edge adds the skill and the turn's time, the tool calls so far and the subagents still running, with the stage as the state at the right. Inside, the stage map shows plan passed and work in progress with three of the plan's seven tasks checked, and the shell command in flight for 12 seconds; the next line has the task gauge and the next open task; the one under it the skill as a pill and the last test run. The sun, the stars and the sea stand in cells none of those words use. The window shows both states: the prompt hook was given an ordinary question first, then a `/lit-plan` prompt whose turn saved a seven-task plan and stopped, then a `/litwork` prompt. LitGrok's tool and subagent hooks logged three tool calls, one of them a real `node --test` run of three passing tests, and two subagents, one of them finished; then a shell command started, and the status-line command answered 12 seconds later. The model name, the effort, the 42%, the 2m window, the cost, the branch and the 1m42s turn are sample values passed in as input, since Grok supplies the real ones. The spinner in front of Bash turns at every redraw, and the sunset takes a step. The hooks ran as an installed copy, so the mark shows its version.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/screens/status-row-dark.webp" /><img src="./assets/screens/status-row-light.webp" width="960" alt="Terminal card titled demo — grok status line. Above, the status row between workflows, a four-line ready card: the blue-to-pink Tokyo Night gradient pill 🔥 LIT · ready, IDLE on the right, ● ready, and the bottom edge ctx 42%, 2m, Grok 4.5 [high], git main. Below, during a /litwork turn, a five-line card: 🔥 LIT · litwork 5s, 1 tool, WORK ●; the stage map plan, work 1/3 lit, review, done; task 1/3, next ▸ 2. Fix the misspelling in notes.txt.; skills litwork; Bash · 0:05; the bottom edge ctx 42%, 2m, Grok 4.5 [high], $0.42, git main. Both cards carry the half-sunk sun in cyan, blue and purple." /></picture></p>

*Captured from the prompt, tool and subagent hooks and the status-line command.*

## More screens

LitGrok on its own makes no slides, reports or drawings. What it changes is what your Grok Build session shows while
the work goes on, and what you find when you come back. Every picture below is a real output of LitGrok's own code (the
installer, the status line, the hooks and the lit-adhd collector), captured from a throwaway project.

### Install, and see what it did

`litgrok install` opens with the sunset mark and asks one question on a `--user` install: whether to add a short
ground-rules section to your user rule. A project install skips it. When it is done, the steps fold to one row and a closing card lists what was written, which settings
stay with Grok Build (the model route, the model picker, the output style), and what is left to you: trusting the project's hooks
and restarting. After that card, one `[y/N]` offers the [extensions](#extensions) you do not have yet.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/install-banner.webp" width="820" alt="litgrok install in a terminal: the pixel LIT mark over a striped sunset, the line litgrok with Grok Build skills, project rules, and hooks, the intro Installs into ~/.grok, user scope, byte-identical copies, and a card titled LIT 1/1 Ground rules with the buttons Yes and No (default), and the keys y / n answer, arrows switch, Enter = No." /><br /><b>litgrok install</b> · the first question</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/install-done.webp" width="820" alt="The closing card: LitGrok is installed. Installed: scope ~/.grok, files written, status line configured, ground rules in your user rule. Settings: model route host-owned, model picker and output styles left to Grok Build. Next: project hooks require trust from a Git project root; restart Grok Build." /><br /><b>litgrok install</b> · the receipt</td></tr>
</table>

### Watch the work

The status line is a framed card under the prompt. It shows the stage map (plan, work, review, done), the task gauge with
the next task named, the skills and tests, how many agents run, the tool running now, and context, model and branch on
the bottom edge. The sunset in the free space changes with the state: gold while it waits for you, dimmed when idle.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-working.webp" width="820" alt="The LitGrok status card: the LIT pill with the installed version and litwork 5s on the top edge, WORK at the right; the stage map with work 1/3 lit; task 1/3 with a gauge and the next task, 2. Fix the quoted-field reader; the skill litwork; Bash running for 5 seconds; context 42% of a 2m window, Grok 4.5 [high], $0.42 and branch main on the bottom edge; a striped half-sunk sun with stars at the right." /><br /><b>Status line</b> · a task in progress</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-your-turn.webp" width="820" alt="The same card with YOUR TURN and question on the top edge, Ask running for 3 seconds, work 3/7 on the stage map, 4. Document the flag as the next task, and a gold frame and sun." /><br /><b>Status line</b> · a question waits for you</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-handoff.webp" width="820" alt="The same card with a warning, context 54% at or above 50%, on the top edge and on the skills row, and handoff@50% on the bottom edge." /><br /><b>Status line</b> · context past the handoff point</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/hud-done.webp" width="820" alt="The card for review-work at the end: review and done ticked on the stage map, task 7/7 with a full gauge, the review lanes behavior, test, safety, integration, documentation and regression, DONE with a star on the top edge, and a green edge on the right." /><br /><b>Status line</b> · done</td></tr>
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
`litgrok start-work restore <run id>` puts the files back as they were when the run began and deletes nothing:
what it replaces or removes is first moved into `.grok/litgrok/restored-over/<run id>-<time>/`. `--exact` also takes
away the files made since, into that same folder. The snapshot leaves out `.env` and key files, `node_modules`, files
over 5 MB and folders with their own git repository; in a project over the limits it leaves out the largest folders
instead of skipping the snapshot, and names them in the start note and the end report. It keeps the last five runs. When every row is ticked and the plan's own check passes,
the run closes itself.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/end-report.webp" width="820" alt="The end report of a start-work run: plans/p.md ended by itself and nothing waits for an answer. Done, 3 of 4 rows: write the failing test, fix the quoted-field reader, run the whole suite. Blocked: publish the new version, because publishing needs you. Skipped, not run: git push origin main and npm publish --access public. Last, the litgrok start-work restore line that puts the project back, and --exact to also remove files made since." /><br /><b>start-work</b> · the report of a run that asked nothing</td></tr>
</table>

To be asked instead, run `litgrok start-work autonomy ask` (or `litgrok config autonomy ask`); `zero-touch` brings the
default back. A folder without Git, or a snapshot that cannot be taken, runs in ask mode and says so once. In
ask mode those steps are parked, and you get one list with each step in full and the few answers that settle it, as
shown here.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/goal-question.webp" width="820" alt="After typing lit loop make the CSV parser keep commas inside quoted fields: Set goal for this lit-loop: /goal npm test exits 0 and this is done: make the CSV parser keep commas inside quoted fields (yes / no); yes arms the goal and gives you the /goal line to paste, no keeps working without a goal." /><br /><b>lit loop</b> · the goal question<br /><code>lit loop make the CSV parser keep commas inside quoted fields</code></td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/inbox.webp" width="820" alt="End-of-run list: the plan is waiting on you; waiting row 4, bump, tag and publish (BLOCKED: the bump, tag, publish and push wait for the user); four parked steps newest first, git push origin main --tags, npm publish --access public, git tag v0.3.1 and npm version patch, with an answer running them in the order they were parked; answers lit approve x, lit deny, lit clear, lit skip-row and lit pause." /><br /><b>start-work</b> · the list of a run in ask mode</td></tr>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/done.webp" width="820" alt="The plan is complete: every row is ticked and node ok.mjs passed. The user's last answer, lit deny, cleared the 4 parked steps; none ran, and those exact commands stay refused for this run." /><br /><b>start-work</b> · the run closes itself</td></tr>
</table>

### Come back after a break

Type `lit now`. In a fresh session it reads your sessions, plans and Git and answers in a few lines: what changed since you
last looked, the one thing to do now, what to type, and why. It uses the language you are answered in; add `--en` or write
`in English` for the English card.

<table>
<tr><td colspan="2" valign="top"><img src="./assets/showcase/adhd-verdict-en.webp" width="820" alt="lit adhd --en: First look, nothing to compare with; Do now: in proj, answer: Which window should I start with?; Type: nothing, answer in proj yourself; Why: that session waits for your answer; If not: that session keeps waiting; Read 2/2 sessions." /><br /><b>lit now</b> · the verdict card in English<br /><code>lit adhd --en</code>, the same as <code>lit now --en</code></td></tr>
</table>

## Watch it in motion

This film follows one spark for about twenty-two seconds. The lime dot on the LIT mark lights the mark when you type a line, hops through Plan, Build, Verify and Hand off, lights the status row, rides a handoff card into a fresh terminal and comes home to relight the mark.

<p align="center"><a href="./assets/promo/promo.mp4"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./assets/promo/promo-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./assets/promo/promo-preview.webp" /><img src="./assets/promo/promo-preview.webp" width="880" alt="LitGrok promo film. A charcoal block LIT mark sits in the dark with one glowing lime dot. A typed litwork line lights the mark and shows the LIT IGNITED line. The mark shrinks to the corner and its dot travels a rail across the words Plan, Build, Verify and Hand off. A status row switches from LIT to LIT IGNITED with litwork. A card with Built, Checked and Remains hands the work to a fresh terminal that types Pick up where we left off. The dot returns to relight the mark beside Keep the work lit., For Grok Build and the install command." /></picture></a></p>

The film is animated artwork made with LitGrok's own film skill and set in Pretendard. The terminals and the status row show strings LitGrok really prints. The sample prompt, the card rows and the fresh terminal's line are illustrations, and the flames are drawn shapes. No Grok session was recorded for it. With reduced motion switched on you see a still frame. [Watch the MP4](./assets/promo/promo.mp4) to hear its generated music bed.

The cover shows LitGrok's status lines in the sunset look under the LITFAMILY wordmark. The cover is brand motion made with the LitFamily motion skill: animated artwork, with no Grok session recorded in it. If your system asks for reduced motion, you see a still frame instead. The film near the top of the README shows the status line at work: the line is LitGrok's own output and the Grok Build screen around it is redrawn.

## Install options

The plain install in the [README](../README.md#install) is enough for most people. This section covers the other ways in, the optional status row, and what the installer checks before it writes or removes anything.

### The switches

A global `npm install -g @litfamily/litgrok` only downloads the package and sets nothing up; its postinstall prints the `litgrok install` line, but a default npm run hides postinstall output (add `--foreground-scripts` to see it), so run the line above yourself.

`npx @litfamily/litgrok@latest install` and `npm exec --yes --package @litfamily/litgrok@latest -- litgrok install` start the
same installer. The README uses the short one; the long one never stops to ask whether npm may download the package.

The installer copies LitGrok's skills, agents, project rule and hooks into `<project>/.grok/` and changes nothing else.
Its last card should say `LitGrok <version> is installed` (`Status: Ready` with `--yes`) and names the two steps only you can take, which
[Quick start](#your-first-session) step 1 covers. Running the same command later updates LitGrok.

| Switch | What it does | When to use it |
| --- | --- | --- |
| `--dry-run` | Prints every destination and writes nothing | You want to look first |
| `--user` | Installs under `~/.grok/`, so the skills and rule are in every project | You want LitGrok everywhere |
| `--status-line`, added to `--user` | Adds the LIT status row, and a small icon font for its round ends when none is here | Grok reads the row only from user settings |
| `--package @litfamily/litgrok@1.1.29` in place of `@latest` | Pins this release | A team wants everyone on the same files |

<details>
<summary>Where the same package can live: this project, your user account or Grok Bot</summary>

| Place | How you add it | Where it lives |
| --- | --- | --- |
| Grok Build, this project | The [install line](#install-options) | `<project>/.grok/` |
| Grok Build, your user account | `litgrok install --user`, with `--status-line` for the status row | `~/.grok/` |
| Grok Bot, through Cursor | Add Marketplace, From GitHub Repository, then Connect apps | `.cursor-plugin/plugin.json` in this repository |

</details>

### What the install writes, and what it leaves to you

After gathering its files from the package, the installer checks that every folder on the way into `.grok/` is real
and compares each file with `.litgrok-install-manifest.json`, the hashes kept from the last install. A new file is
written, and LitGrok's own unchanged file is replaced or, when current, left alone. A file you edited stops the run
before anything is written, and the installer names it.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/installer.en.dark.png" /><img src="./assets/readme/diagrams/installer.en.light.png" width="960" alt="Flowchart titled What litgrok install writes, and what it leaves to you. litgrok install (add --dry-run to look first) runs PAYLOAD (skills, agents, rules, hooks from the package's .grok/), then SAFETY (every folder on the path is real, a symlink is refused), then OWNERSHIP, which compares each file with the manifest. Not there yet leads to Written. LitGrok's, unchanged leads to Replaced or left alone. Changed since install leads to Stops before writing, with the message Refusing to overwrite different existing file: path. Written and replaced files go to WRITE, then the receipt: Status: Ready, with .litgrok-install-manifest.json recording each file's hash. A side card says it writes to project/.grok/ by default and to ~/.grok/ with --user. Next: restart Grok Build leads to two steps the installer leaves to you: open Grok Build from the Git root (in a plain folder, run git init yourself) and trust the hooks with /hooks-trust, since project hooks stay off until you do. The installer never runs git init or changes trust." /></picture></p>

The last two boxes are where people trip: the installer leaves both to you, and until you do them the skills and the
rule work while the hooks wait. [Quick start](#your-first-session) step 1 walks through them.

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

In a truecolor or 256-colour terminal on a dark background the row is a framed card. When no LitGrok skill is active it has four lines: `🔥 LIT · ready` on the top edge, the state inside beside a two-row sun over a line of sea, and `ctx 42%` with its gauge, the size of the window, the model with its reasoning effort (shown only when Grok reports one), the session's cost so far and the Git branch on the bottom edge. The top-edge pill carries the installed version (`🔥 LIT v<version>`) and gives it up first when the row is narrow. The context gauge stays orange until 70%, turns yellow there and red at 90%. A value Grok does not send shows as `?` or is left out. With 16 colours or none, on a light background, or in a row under 35 cells the same facts are one unframed line, like `[🔥LIT vX.Y.Z] | Grok 4.5 [high] │ ctx █▎░ 42%/2m │ $0.42 │ git main`.

The label comes from your latest prompt. LitGrok looks for the first of these names that appears in it: `lit-scientific-visualization`, `lit-handoff`, `lit-brainstorm`, `lit-adhd`, `lit-rewind`, `autoconference`, `autoresearch`, `lit-plan`, `litwork` or `review-work`. A bare `lit` shows as `litwork`. The `lit-adhd` skill shows as `lit-now`. Names inside inline or fenced code don't count, so pasting a snippet won't change the row.

Once a prompt starts a skill, the row grows into the LIT card, which always takes the five lines Grok shows, so it does not jump while work runs. Its top edge reads `🔥 LIT · litwork 1m42s` with the tool calls, the subagents still running and the state at the right: the stage (`WORK ●`) while a turn runs, a green `DONE ✓` for twenty seconds after it finishes, `YOUR TURN` with the reason when Grok waits for you, `ERROR ✗` after a turn that failed, or `IDLE ○`. The frame says the same by colour: pink through violet to LitGrok's flame orange (`#FF6337`) at work, amber for your turn, red for an error, green when done, and faded when idle. Inside are the stage map with the tool in flight, the task gauge with the next open task, and the skill as a pill with the last test verdict, a warning, and other sessions of the same workspace when there are any. With 16 colours or none the card is four unframed lines with a bar down the left edge and the chips in one flat colour. A 256-colour terminal keeps the framed card. Truecolor, bold and emoji all displayed correctly in the status row on Grok Build 1.0.13.

Ends are one shape everywhere. Every pill and gauge of the row, and every pill and button of the installer, is round, or every one is square; the two never mix. Round is the default, and there is no switch to pick it. `LITGROK_HUD_GLYPHS=square` (or `basic` or `ascii`) makes them square for one environment, `round` (or `nerd`, which also adds small icons) makes them round, and `auto` leaves the choice to the terminal. A choice an earlier `--glyphs` saved is read as auto. On auto they are round in Windows Terminal, the VS Code terminal, WezTerm, Ghostty and kitty, which draw round ends themselves; square over SSH, where the fonts on this machine are not the ones on screen; and otherwise round when a font file on this machine is named like a Nerd Font. LitGrok reads only the file names, and keeps the answer for a day in its temporary folder.

An installed icon font is one half: the terminal has to use it too. `litgrok install --user --status-line` adds `SymbolsNerdFontMono-Regular.ttf` (the symbols-only Nerd Font v3.5.1) with its license to `~/Library/Fonts` on macOS or `${XDG_DATA_HOME:-~/.local/share}/fonts` on Linux, when no icon font is there yet. It downloads one archive with a pinned SHA-256, or reads the copy named in `LITGROK_ICON_FONT_ARCHIVE`; a failure, or no network, leaves the install as it is and says to run `litgrok update` later, and `uninstall` removes only the files it added and you left unchanged. Every install and `litgrok doctor` end with a `ROUND_ENDS:` line: `shown`, `ready`, `check` or `square`, with the reason and one fix. For `check`, look at the pill that `litgrok install --agent` prints: if both ends are round, there is nothing to do; if you see boxes, set a full Nerd Font in your terminal or the symbols font as its fallback. Terminal.app has no fallback setting, so it needs a full Nerd Font.

A short terminal shows fewer of the card's lines. Grok says how many, and the card then drops lines from its middle and keeps its frame closed; when the window grows it grows back.

The sunset fills what is left. In the framed card, the three inner lines carry a half-sunk sun with stars over it and a sea that runs outward along the last of them, all in cells no text uses; the four-line card between workflows gets a two-row sun. Grok redraws the row about every 300 ms while a turn runs, and each redraw draws the scene for its moment: light ripples over the sun, the stars twinkle and the sea travels by changing colour or an ASCII mark, and every nine seconds a shooting star crosses. It is a stepped picture rather than a smooth film, because a status command draws only when Grok asks it to. Between turns it stands still, and it fades once the card is idle. It never moves or covers a word and never makes the card taller; a long row sends it down to a one-row sun, and where that has no room either it stays away. `lit-adhd` gives the sun its rewind colours, and `YOUR TURN` turns it amber.

The card shows a yellow warning when something needs you: the plan gate held a planning turn that hasn't saved its plan, automatic handoff asked for a handoff, or the context is close to your handoff percent. The top edge says which in a few words, and the skills line says it in full, such as `⚠ plan gate: save plans/<slug>.md`. Grok's own numbers give the timer; the counts come from LitGrok's session log, and anything LitGrok can't read is left out rather than guessed. On a narrow screen the card gives up the counts first, and the skill name, the current stage and the context gauge stay to the end.

A few switches change how it draws. For a row with no color at all, set `NO_COLOR` (an empty value works too) or `LITGROK_HUD_COLOR=0` in Grok's environment; the chips become brackets such as `(🔥 LIT)`. If your terminal shows fewer colors, `LITGROK_HUD_COLOR=256` draws the same framed card and sunset with the nearest 256 colours and square ends, and `LITGROK_HUD_COLOR=16` picks the nearest 16 and draws the plain unframed rows. `LITGROK_HUD_MOTION=off` (or `subtle`) holds the sunset still. A terminal that reports a light background in `COLORFGBG` gets the unframed rows; Grok does not tell the row its theme, so if you use a light theme and your terminal sets no `COLORFGBG`, choose 16 for the plain rows. `LITGROK_HUD_GLYPHS=round` draws round ends and `LITGROK_HUD_GLYPHS=nerd` adds small icons to them, which need a Nerd Font in your terminal; `LITGROK_HUD_GLYPHS=basic` keeps square ends, and `LITGROK_HUD_GLYPHS=ascii` keeps to plain ASCII for fonts that lack emoji, box or braille characters. `LITGROK_HUD_LINES=1` keeps the status row to its one line, where an active skill shows as `🔥 LIT IGNITED · litwork 🔥`.

Once a prompt names a workflow skill, the card adds a map of where the session is in the LIT workflow, such as `plan ✓ ━━ work 3/7 ━━ review · ── done ·` with `⠹ Bash · 0:31` at its right edge, and under it a line like `└ task 3/7` with a gauge and `next ▸ 4. README demo GIF`. In the unframed rows the current stage is `[work 3/7]`, the gauge `▮▮▮▯▯▯▯`, and the test verdict and the tool stand on that second line. `deep-interview` starts the interview stage, `lit-plan` (or `lit plan` as the first words) the plan, `start-work`, `litwork` or a bare `lit` the work, and `review-work` (or `lit review`) the review; interview appears only when the session went through it. `lit brainstorm`, `lit ideation` and `lit idea` open `lit-brainstorm`, which shows on the status row and leaves the stage where it was. A later bare `lit` in the same session keeps the stage it is in, the task count and the test badge; only a named skill moves the stage, and `lit new` or `lit restart` as the first words of a prompt starts the line over. Stages behind are grey with a tick, the current stage is the filled block, and while working it counts the checked tasks of the newest plan in `plans/` and names the first one still open. When open tasks are marked `BLOCKED` or `IMPOSSIBLE`, the framed card says how many, such as `18 blocked`, where there is room. Done lights up when a review turn ends with every task in that plan checked. While a turn runs, the rail into the current stage carries a pink cell that moves one step at each redraw, and the tool in flight is named with its time so far. The test badge is the verdict of the last command that called a test runner, with the passing count, or the failing count when it failed. LitGrok keeps only stage names, task counts, the open task's title and that verdict; never the prompt, a command or its output. On a narrow screen the rails get shorter first, then the stage names give way, and the current stage always stays.

The row runs as a status command, so the hook count stays at thirteen.

</details>

### Your chats in the sidebar of Tern

With a few Grok chats open in different tabs, it is easy to miss the one that has stopped and waits for you. If you use the Tern terminal, LitGrok can keep a list of them in its sidebar. A chat that asks stands on top with its question and how long it has waited, and a click takes you there.

When an install finds Tern on your computer, it asks once whether you want the list. Enter means no, and LitGrok remembers that. You can change your mind at any time:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok tern on
npm exec --yes --package @litfamily/litgrok@latest -- litgrok tern off
```

Below the chats that ask stand those that broke off or have finished, then those at work with their skill, stage and plan count, then those at rest. A mark such as `91%` warns that a chat's context is nearly full; LitGrok knows it only while the [status row](#an-optional-status-row) and [automatic handoff](#automatic-handoff-in-detail) are both on. Click the heading to fold the list. The command **Next Grok chat that needs me** in Tern's palette goes from one waiting chat to the next.

The list knows your chats from small files that LitGrok's hooks write, so the hooks must be [trusted](#your-first-session). A chat inside tmux, screen, Zellij or herdr is not in the list. The list is for Tern on this computer, not for Tern on a phone. In WSL it also goes into Tern for Windows, and shows in the WSL tabs you open from then on. The [reference](./reference.md#chat-list-in-tern-opt-in) says what the files hold and when they go.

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

A user uninstall backs up `~/.grok/config.toml`, then takes out only the status-line keys LitGrok wrote and you left unchanged. Your other settings stay as they are. An uninstall also takes the [list of chats](#your-chats-in-the-sidebar-of-tern) out of Tern and removes its files; a project uninstall leaves them while LitGrok is still in `~/.grok`. To update LitGrok, run `install` again.

A few things stay with you. Trusting hooks, creating the Git root, signing in and choosing a model all happen in Grok Build, and the installer leaves them, and your API keys, untouched. One hook, the hedge guard, stops vague hedging wording before it is written into a deliverable; if the host has an error, it steps aside and lets the write through (it is fail-open). The package tests check the files we ship. To see what your own session loaded, open it from the repository root and check `/hooks` and `grok inspect --json`. [Host boundaries and verification](./reference.md#verify).

## The LIT status row

While you work, Grok can keep one LitGrok line at the bottom of the screen, so you can follow the session without
scrolling back through it. It is optional and lives in your user settings, so you switch it on with a user install
(`litgrok install --user --status-line`).

Until a prompt names a LitGrok skill, the row stays a small quiet card with how much of the context is used, the model and
its effort, the session's cost and the Git branch. Once a prompt starts a skill, here `/litwork`, it grows into the five-line
LIT card. Read it from top to bottom:

- **Top edge:** the skill and how long the turn has run, the tool calls and subagents so far, and the turn's state, such as
  `WORK ●`, `DONE ✓` or `YOUR TURN`. Subagents that are still running stay counted after the turn ends. With no stage to name,
  a running turn shows a fire word such as `KINDLING ●`, a new one every ten seconds; `litgrok config spinner off` shows
  `RUNNING ●` instead.
- **Map:** the stages of the work, such as `plan ✓ ━━ work 3/7 ━━ review · ── done ·`; stages behind you carry a tick, and
  the one you are in is lit with the plan tasks checked so far. The tool running right now is at the right.
- **Task:** how far the plan is, as a gauge, and the next open task.
- **Skills:** the skill as a pill, how the last test run went, and any warning.
- **Bottom edge:** the context gauge, the model, the cost and the branch. The gauge's filling cell moves at
  every percent; without colour or in ASCII the printed percent gives the exact value.

That is the card of a truecolor terminal on a dark background. The LIT pill runs through the Tokyo Night colours and carries
the installed version; a narrow row drops the version first. Pills and gauges have round ends there when your terminal or an installed Nerd Font can
draw them, and square ones otherwise. A 256-colour
terminal gets the same card with the nearest colours and square ends. Terminals with 16 colours or none, a light
background and narrow rows get the same facts in plain unframed rows.

There is a sunset too. In truecolor, the part of the card no text uses shows a half-sunk sun, a few stars and a sea that
glitters away from it. It moves a step at each of Grok's redraws while a turn runs, so a glance tells you work is going on,
and it stands still between turns. It never covers a word and adds no line; on a narrow screen it gets smaller or
stays away. `LITGROK_HUD_MOTION=off` holds it still, and `litgrok config motion off` saves that choice. For plain rows on
a light theme, set `LITGROK_HUD_COLOR=16`. The [guide](#an-optional-status-row) has the picture and the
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
[Pictures of the row idle and at work, and the switches for colour and glyphs](#what-you-will-see-on-screen).

## Automatic handoff in detail

A long session slowly fills Grok's context window. When it is nearly full, Grok compacts the conversation, and the details of what you were in the middle of get squeezed out. Automatic handoff has the model write its handoff while it still remembers everything, so after the compaction it can pick up exactly where it was.

- **A short save is already on.** When the session has a plan row left or a running workflow stage, the `PreCompact` hook writes `.grok/litgrok/handoff/<session key>.md` before every compaction: the stage, the plan position, the current row and the last test verdict. The first tool call after the compaction gets it back once. `LITGROK_COMPACT_HANDOFF=0` turns it off.
- **The fuller handoff waits for you.** The model-written handoff below stays off until you turn it on, and the percent is always your choice.
- **Your default, and each project's own.** The installer's dial saves your percent in `~/.grok/litgrok-auto-handoff.json`, and every project follows it. A project that sets its own with `auto-handoff on` or `off` lives in `.grok/litgrok/auto-handoff.json`, and that file wins there, including a plain `off`.
- **Status row first.** Grok shares how full the context is with the status row and with no hook, so add [the row](#the-lit-status-row) first; it lives in your user settings and only needs doing once.
- **Trusted hooks.** The Stop hook that does the asking is a project hook like the others, so it runs in a trusted Git root (`/hooks-trust`).

Run it inside the project; from a subfolder it finds the Git root on its own:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

`auto-handoff status` then reads the setting back, says where each part of it came from, and warns you about anything that would keep it from working.

You can also pick the percent while you install. `litgrok install` shows a dial after the ground rules question: Left and Right move 5 points, Up and Down move 1, a typed number sets it, `o` turns it off and Enter keeps what you see. A `--user` install saves the choice as your default for every project, and a project install saves it for that project. Scripts and agents pass `--auto-handoff <percent|off>`, which skips the card. `--yes`, `--dry-run`, CI and pipes never ask and leave the setting as it is. To change it later, run the install again or use `auto-handoff on <percent>` in a project.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-on-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-on-light.webp" width="960" alt="Terminal card titled demo — zsh. The command litgrok auto-handoff on 60 prints Automatic handoff is ON at 60 percent for this project., When a turn ends with the context at or above that percent, the model is asked to write a handoff and then to tell you to run /compact.; during a start-work run or lit-loop goal it writes the handoff and goes on. Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json. Note: no Git root above /private/tmp/lgpics-auto/home/demo, so this setting belongs to that folder alone. Then litgrok auto-handoff status prints Automatic handoff: ON at 60 percent, Set by: .grok/litgrok/auto-handoff.json, Percent: 60, from .grok/litgrok/auto-handoff.json, Grok's own auto-compact point: not reported yet (the status line reports it while automatic handoff is ON; Grok's documented default is 85 percent), It needs the LitGrok status line (litgrok install --user --status-line) to see how full the context is. Without it, nothing happens., Compaction and resume: a Grok Build hook cannot start a compaction or submit a prompt, and Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json." /></picture></p>

### What you see in a session

Once the context comes within ten points of your percent, the status row shows a yellow warning with how close it is. When a turn ends at or above your percent, the Stop hook keeps the model going for one more step and asks it, once, to write the handoff with the `lit-handoff` procedure; the card reads `⚠ handoff requested`.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-session-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-session-light.webp" width="960" alt="Terminal card titled demo — grok status line. Three framed status cards during a /litwork turn, each with a pink-to-violet-to-orange frame and, on its top edge, a blue-to-pink Tokyo Night gradient pill 🔥 LIT, · litwork 1m40s, 1 tool and WORK ● at the right. Inside, the stage map plan ✓, work, review, done with work lit, and the skill litwork as a pink-to-violet pill; on the bottom edge ctx 54% or 61% with a gauge, 2m, Grok 4.5 [high] and handoff@60%. A half-sunk sun in cyan, blue and purple stands at the right with stars and a dotted sea. At 54% the warning reads ctx 54% → handoff at 60%. At 61% it reads ctx 61% ≥ handoff at 60%. After the Stop hook asks for the handoff it reads handoff requested." /></picture></p>

When the packet is saved, the model ends with one plain line: "Handoff saved. Run /compact now." Type `/compact` then, since Grok lets no hook start a compaction; the next time a turn ends, LitGrok points the model at the saved handoff and asks it to check the current files and continue from its next steps.

Grok also compacts on its own at 85 percent unless you changed that, so choose a percent below it.

### Turning it off, or deciding per shell

`auto-handoff off` stops it for the project and keeps your percent, so a plain `auto-handoff on` later brings back the same number.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-off-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-off-light.webp" width="960" alt="Terminal card titled demo — zsh. The command litgrok auto-handoff off prints Automatic handoff is OFF for this project., 60 percent is remembered for the next &quot;on&quot;. and Saved in /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json." /></picture></p>

You can also decide from the environment you start Grok Build in, which is handy for a single shell or a script:

- **`LITGROK_AUTO_HANDOFF=1`** turns the feature on for every session started from that environment, and `0` keeps it off there.
- **`LITGROK_AUTO_HANDOFF_PERCENT`** sets the percent and wins over the saved one.
- **`status`** tells you when the environment is overriding the project file.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/auto-handoff/auto-handoff-env-dark.webp" /><img src="./assets/auto-handoff/auto-handoff-env-light.webp" width="960" alt="Terminal card titled demo — zsh. After export LITGROK_AUTO_HANDOFF=1 LITGROK_AUTO_HANDOFF_PERCENT=50, the command litgrok auto-handoff status prints Automatic handoff: ON at 50 percent, Set by: LITGROK_AUTO_HANDOFF, Percent: 50, from LITGROK_AUTO_HANDOFF_PERCENT, LITGROK_AUTO_HANDOFF in this environment overrides .grok/litgrok/auto-handoff.json., then the auto-compact, status line and compaction notes and Project file: /private/tmp/lgpics-auto/home/demo/.grok/litgrok/auto-handoff.json." /></picture></p>

### Every switch and step

Turn it on from the project root and pick your own number:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok auto-handoff on 60
```

- `auto-handoff on <percent>` turns it on at that percent, a whole number from 1 to 99. Plain `auto-handoff on` brings back the percent you used last, and asks for one if you never chose.
- `auto-handoff off` turns it off and remembers the percent for next time.
- `auto-handoff status` shows whether it is on, where each setting came from, and any warning.
- `LITGROK_AUTO_HANDOFF=1` turns it on for every session started from that environment, and `0` keeps it off there. `LITGROK_AUTO_HANDOFF_PERCENT=60` sets the percent and wins over the saved one. A percent outside 1 to 99 leaves the feature off, and `status` tells you why.

A project's own choice is saved in `.grok/litgrok/auto-handoff.json`, and the installer's default in `~/.grok/litgrok-auto-handoff.json` (or in `GROK_HOME` when you set it). The order is the environment, then the project file, then your default, then off. An uninstall with `--user` removes the default. Here is what happens once it is on, and which steps LitGrok does for you on Grok Build:

| Step | On Grok Build |
| --- | --- |
| Reading how full the context is | Automatic, but only through the status row from [An optional status row](#an-optional-status-row). Grok gives hooks no other view of the percent, so without the row nothing happens. |
| Asking for the handoff | Automatic. When a turn ends at or above your percent, the Stop hook keeps the model working and tells it to write the handoff with the `lit-handoff` procedure. It asks once per crossing, and the model still has to follow the request. While a `start-work` run or a `lit` goal is going, it asks for the handoff and then the current row, and the turn does not stop for `/compact`. |
| Compacting | Yours to run, or Grok's. Grok lets no hook start a compaction, so outside a run the model ends with one plain line, "Handoff saved. Run /compact now." During a run it says the run goes on: Grok compacts at its own point, and the first turn end after that resumes the run. If you run `/compact` yourself on an idle session, type `continue`. Grok compacts by itself at 85 percent unless you changed that, so pick a percent below it. `status` warns when yours is not. |
| Bringing the handoff back | A reminder. While a plan row is open or a workflow stage is running, the `PreCompact` hook also saves a short note (stage, plan position, current row, last test verdict) before each compaction, and the first tool call afterwards returns it once. After the compaction, the next turn end asks the model to read the handoff this session saved. Grok discards what a prompt hook prints, so the reminder cannot arrive any sooner. LitGrok skips a handoff that is older than the request or that another session wrote. |

After you compact and the context grows past your percent again, the cycle starts over. Like every project hook, this one runs only in a trusted Git root (`/hooks-trust`, see [Quick start](#your-first-session)). The context figure lives in the temporary status-row folder described in the [reference](./reference.md#persistent-status-line-opt-in), and each step is noted in the session ledger.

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

## CLI commands and settings

Most of LitGrok needs no command: you type `lit` and work. These commands look after the rest. Run each one from the
project folder, as `npm exec --yes --package @litfamily/litgrok@latest -- litgrok <command>`, or as plain
`litgrok <command>` when the package is installed globally.

- `litgrok config [<key> [<value>]]` — lists all LitGrok settings (`autonomy`, `receiptGate`, `verifyNudge`, `mark`, `agentFile`, `attribution`, `notify`, `glyphs`, `motion`, `spinner`, `look`, `club`, `band`, `autoUpdate`, `permissionMode`) or changes one. The choices and defaults are `autonomy` `zero-touch` or `ask`; `receiptGate` `off`, `shadow` (default) or `enforce`; `verifyNudge` `on` or `off` (default); `notify` `off` (default), `finish` or `finish+sound`; `glyphs` `auto`, `round` or `square`; `motion` `full`, `subtle` or `off`; `spinner` `on` (default) or `off`, the fire words on the status card; `autoUpdate` `on` or `off`; `permissionMode` `safe`, `balanced` or `yolo`. `attribution` (`keep` or `off`) is a saved preference that nothing reads yet; Grok Build has no documented key for it. `mark`, `look`, `club` and `band` are saved display choices of LitGrok's own that no card reads yet. Everything lives in files under `~/.grok/` that LitGrok owns, and none of it edits Grok Build's own `config.toml`.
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
- `litgrok update [--no-auto-update]` — prints the registry's latest version, then runs the install again with the flags you pass; `--no-auto-update` also saves `autoUpdate off`. A user install also updates itself once a day; `LITGROK_NO_AUTO_UPDATE=1` or `litgrok config autoUpdate off` stops that. `litgrok doctor` names a newer version and the command that installs it, prints an update receipt when one exists, and prints `OFFICIAL_BUILD:` with a warning for a renamed copy.
- `litgrok tern on|off|status` — puts the list of your chats into the sidebar of the Tern terminal, takes it out, or tells how it stands. [Your chats in the sidebar of Tern](#your-chats-in-the-sidebar-of-tern).
- `litgrok path` — prints the installed `.grok` folder (the user install first, then this project's); it stops with the install line when nothing is installed.
- `litgrok run [--dry-run] -- <args>` — starts Grok Build with the given arguments, only after an install exists; `--dry-run` prints the `grok` command and starts nothing.
- `litgrok extensions prune-versions [--yes] [--dry-run]` — lists old cached extension versions and deletes them only with `--yes`.
- `litgrok install --permission-mode safe|balanced|yolo` (or `--yolo`) — records the chosen permission mode and prints Grok Build's launch guidance without modifying undocumented host config keys.


In a session you can also type a few whole-prompt words. `go` answers a plan's approval question like `yes` for two
hours. `lit approve`, `lit approve x`, `lit deny`, `lit clear` and `lit skip-row` answer a list in ask mode. `lit pause`
and `lit resume` (also `pause`, `stop here`, `잠깐`, `멈춰`) stop and go on. `lit cancel` ends the project's run from any
session, and `lit check-back` reports where it stands. `lit-handoff auto on 60` turns on automatic handoff.

## Extensions

LitGrok's core is complete and works on its own: planning, building, review, research, handoff and the rest of the lit
workflow need nothing else. Seventeen skills that make finished files, such as decks, documents, spreadsheets, figures, design work,
video covers and 3D scenes, are LitFamily extensions on the LitFamily extension shelf,
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). Ten of them moved out of LitGrok and keep a note here; the
seven 3D scenes skills (`3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant`) were never in
LitGrok and have no note. Install the ones you use beside LitGrok for the full LitFamily experience, and leave out the rest.
Rendering a 3D scene needs Blender, which the extensions do not install.

`litgrok install` still copies 43 skill folders: the 33 core skills and a short note under each extension's old name.
A request for one, by its slash name, a bare `lit` prompt or an agent that preloads it, still reaches that note, which
asks one yes/no question and, on a yes, installs it for you; nobody has to type the install command. The picture shows which skills sit where and the four steps `litgrok extensions install` takes
to bring one back.

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/core-extensions.en.dark.png" /><img src="./assets/readme/diagrams/core-extensions.en.light.png" width="960" alt="Diagram titled Core and extensions in LitGrok. litgrok install copies 43 skill folders into .grok/skills. On the left, the core, 33 skills complete on its own, in five groups. Plan, build and review: litwork, lit-plan, start-work, review-work, deep-interview, lit-brainstorm, lit-crucible, litgoal, lit-team, ultra-brainstorm. Research: litresearch, autoresearch, autoconference, lit-hijack, browser-drive, lit-comprehend. Code: lit-code, lit-commit, debugging, refactor, structural-search, lsp, lsp-setup, comment-checker, lit-burnoff, lit-burnoff-file, lit-init, rules. Carrying work over: lit-handoff, lit-adhd, wikify. Prose and the host: lit-humanizer, litgrok. In the middle, ten same-name notes, each pointing with an arrow to its folder under wjgoarxiv-skills variants/litgrok/: lit-pptx, lit-docx, lit-diagram-drawer, lit-schematic, lit-scientific-visualization, frontend-ui-ux, visual-qa, lit-typographic-motion, readme-studio, lit-xlsx. Under them, seven more folders without a note: 3d-director, 3d-build, 3d-lookdev, 3d-assets, 3d-web, 3d-review and 3d-plant, added with extensions install --family 3dscenes. Below, bringing one extension back with litgrok extensions install skill --yes, in four steps: 1, check: grok plugin list --json and the eight skills folders, and a personal copy stops it; 2, move aside: each store copy, whole, into a dated folder under ~/.grok/extension-backups; 3, copy: grok plugin uninstall, then grok plugin install folder --trust; 4, receipt: Grok Build's registry.json, read back by grok plugin list --json, with source, store path and time. Notes: the other verbs are litgrok extensions list, check, update, remove and prune-backups; by hand, each note keeps the git clone and install lines." /></picture></p>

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
| `litgrok extensions list` | Shows the seventeen extensions and what is installed, from which folder and when. |
| `litgrok extensions check` | Reports duplicates, competing same-name skills, copies whose source folder is gone and the backups with their size, with the line that fixes each; exits 1 while something needs action. |
| `litgrok extensions update` | Pulls the shelf and reinstalls only the extensions that differ from it. |
| `litgrok extensions remove lit-pptx` | Backs up and uninstalls a copy that came from a shelf folder, and refuses a plugin of that name from anywhere else. |
| `litgrok extensions prune-backups --older-than 30` | Lists the backups with their size and deletes them only with `--yes`. |

Pick several at once with `--family decks|documents|sheets|figures|design|video-covers|3dscenes` or `--all`. `litgrok doctor` prints a
one-line summary of the check.

At the end of `litgrok install` and `litgrok update` in a terminal, one `[y/N]` offers every extension you do not have
yet (a same-name skill of yours is left alone and named; someone who has the first ten is offered only the missing seven 3D scenes skills). Enter is No, and a No is remembered in
`~/.grok/litgrok-extensions-offer.json`, so the next update does not ask. LitGrok's own `--yes` is not consent to the
pack; a run without a terminal prints one line and asks nothing. Inside a Grok Build session, a request for a
missing extension that has a note gets the same question once, and a yes runs `litgrok extensions install <skill> --yes` for you.
A coding agent that installs LitGrok for you (`litgrok install --agent`) asks about the whole pack as one question with the default No, and runs
`litgrok extensions install --all --yes` only after your explicit yes. If the shelf copy LitGrok keeps in `~/.cache/litgrok/extensions-src` is older than
the 3D editions, `--yes` pulls it first.

Films and README covers come from two of the extensions: `lit-typographic-motion` (a treatment first, then a short film
checked by a QA gate, or a silent README cover loop) and `readme-studio`. Each one sets up its
own engine.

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
that preload these skills still answer: the note says the skill is a LitFamily extension now and asks
once whether to install it. The install line names the skill's folder path, so Grok Build copies only that folder, a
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
<summary>The install line for each of the seventeen extensions</summary>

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
| `3d-director` | `variants/litgrok/3d-director/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-director" --trust` |
| `3d-build` | `variants/litgrok/3d-build/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-build" --trust` |
| `3d-lookdev` | `variants/litgrok/3d-lookdev/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-lookdev" --trust` |
| `3d-assets` | `variants/litgrok/3d-assets/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-assets" --trust` |
| `3d-web` | `variants/litgrok/3d-web/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-web" --trust` |
| `3d-review` | `variants/litgrok/3d-review/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-review" --trust` |
| `3d-plant` | `variants/litgrok/3d-plant/` | `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/3d-plant" --trust` |

</details>

<details>
<summary>What the installer tells you about extensions</summary>

The installer tells you this when you install or update, and when it finds a same-name copy of an
extension in a skills folder it adds one line that points at `litgrok extensions check`. On an update from 1.0.34 or older it also
names the old engine caches still on disk (`office-docs` and the old
film engine's folder in `~/.cache/litgrok/`, under `$XDG_CACHE_HOME` if you set it); nothing reads them now,
because the extensions keep their own cache, so you can delete them.

If you use the LIT status row, it
adds a one-line reminder for the first session after. Grok Build ignores what a session-start hook
prints, so without the status row the install output is the only place you see it.

</details>

Prompts like these reach the extension skills in the last row:

```text
/lit-pptx A six-slide update on this quarter's support tickets for Monday's team meeting.
lit write a two-page proposal for the new onboarding flow, as a Word file
lit draw a P&ID of a hypochlorite dosing skid with duty and standby pumps
lit 논문용 흡착 실험 장치 모식도 그려줘
```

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

## Grok Build and Grok Bot, side by side

You can use the same planning and review habits inside Grok Bot, without a separate Grok Build install. The
Cursor-format manifest at `.cursor-plugin/plugin.json`, which Grok Bot and Cursor both read, points them at the 43
skills in `.grok/skills`. Ask with the folder name and the job, such as "lit-plan this change" or "litwork the to-do
list", and the bot reads that skill and works with the tools it already has.

LitGrok has no separate small edition for an app. This skills-only manifest is the one other way in: it loads the same
skills, and everything that needs a hook stays with Grok Build, as the table below shows.

The three steps that add it are in the [README](../README.md#use-litgrok-in-grok-bot-and-cursor). Grok Bot reads
marketplaces when it starts, and it may ask you to connect GitHub.

The hooks, the project rule, the status row and the LIT mark stay with Grok Build: Grok Bot shows only the skills and
connectors a plugin brings, and hooks are started by Grok Build itself. Skills that run a bundled script, such as
lit-adhd, need Node.js on the computer that runs them. Slides and documents are [extensions](#extensions): in Grok Bot or Cursor
you add the skill's folder from wjgoarxiv-skills the way that app adds a skill.

<details>
<summary>What loads in Grok Build and what loads in Grok Bot</summary>

| Piece | Grok Build | Grok Bot |
| --- | --- | --- |
| Skills | The install copies the 43 folders into `.grok/skills`, and you call one by name. | The plugin points at those folders, and you call one by its folder name in the message. |
| Agents | Eleven definitions in `.grok/agents` take a bounded job, such as a plan or a review. | No agent definitions load; the bot does the work with the tools it already has. |
| Hooks | The thirteen registrations run after you trust the project with `/hooks-trust`. | None run: the plugin declares skills only, and hook commands are started by Grok Build. |
| Project rule | `.grok/rules/00-litgrok.md` is the guidance the session reads. | The working habits are written into the skill files, so the bot reads them there. |
| Status row and LIT mark | `--status-line` on a user install draws the row, and the installer draws the LIT mark. | Neither appears; Connect apps lists the plugin's skills. |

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
| Hooks | Keep the status row current, check deliverable wording before it is written, log the order of events |

<p align="center"><picture><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/diagrams/route.en.dark.png" /><img src="./assets/readme/diagrams/route.en.light.png" width="960" alt="Diagram titled What happens when you type lit. You type lit task or /litwork task; a prompt goes to the project rule .grok/rules/00-litgrok.md, which matches your words to a skill and picks start-work. start-work hands a bounded job to the agents, .grok/agents/litgrok-*.md, 11 definitions such as planner, executor and verifier. The workflow skills sit in a row, one stage each: deep-interview (interview), lit-plan (plan), start-work with litwork (work), review-work (review) and done (all rows checked). Below them are the trusted hooks from hooks/hooks.json. When a plan turn ends, Stop's plan gate holds the planning turn until plans/slug.md is saved, and asks for the project files plans/slug.md and .handoff/HANDOFF.md. On each Edit or Write, PreToolUse runs deliverable-hedge-guard, which denies a hedged deliverable with exit 2, so the deliverable is checked by lit-humanizer rules before the file is written. UserPromptSubmit records the stage your prompt names, routes nothing and prints nothing, and appends a line to the session ledger .grok/litgrok/session-ledger/, which the LIT status row reads." /></picture></p>

Once you trust the hooks, they log the order of events in `.grok/litgrok/session-ledger/`. Nothing runs in the
background: when the session ends, the work waits in the handoff until you, or the next session, pick it up.
[Where LitGrok keeps its state](#where-litgrok-keeps-its-state) and
[what goes over the network](./privacy.md).

### The same route, drawn as a plant

If you think in process diagrams, this is the same session as a small plant: the prompt comes in on the left, each
workflow skill is a vessel, and the hooks are the instruments on the lines between them.

<p align="center"><picture><source media="(prefers-reduced-motion: reduce) and (prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-plant.en.dark.png" /><source media="(prefers-reduced-motion: reduce)" srcset="./assets/readme/schematic/lit-plant.en.png" /><source media="(prefers-color-scheme: dark)" srcset="./assets/readme/schematic/lit-plant-loop.en.dark.webp" /><img src="./assets/readme/schematic/lit-plant-loop.en.webp" width="900" alt="Looping process-flow drawing of the lit workflow in Grok Build, with flow marching along the lines. A Prompt enters the header labelled project rule 00-litgrok.md, metered by instrument FQR-101 for UserPromptSubmit, which signals the session ledger. The header feeds four vessels in series: deep-interview, lit-plan, start-work and review-work. Between lit-plan and start-work, analyser AIC-102 (Stop, plan gate) works a control valve, and a side stream takes plans/slug.md off the plan line. Between start-work and review-work, AIC-103 (PreToolUse, hedge guard) works a second valve. After review-work, AIC-104 (review-work verdict) works a three-way valve: Checked work leaves on the right, and a red findings line, stream 6, runs back into start-work. A stream table lists stages interview, plan, work and review, what each line carries (answered questions, an approved plan, the change and its tests, the change to judge, findings) and what gates it. The key reads Prompt, Work in progress, Saved or checked, Findings back to work, Hook signal." /></picture></p>

<details>
<summary>What each part of the plant stands for</summary>

The project rule is the header that feeds the prompt to whichever stage your words named. The `UserPromptSubmit` meter
records every prompt into the session ledger, the `Stop` plan gate holds the plan line until `plans/<slug>.md` is saved,
and the `PreToolUse` guard closes the work line on a hedged deliverable. At the end, `review-work` is a three-way valve:
checked work leaves on the right, and findings run back to the work vessel for another pass.

The tags on the instruments and the stream numbers belong to the drawing. The names on the vessels, the
hooks and the files are the real ones from this repository.

</details>

## Where LitGrok keeps its state

Once trusted, the hooks log the order of events in `.grok/litgrok/session-ledger/`. To continue in a new session, give it the handoff path.

That ledger records session ids, folders and tool names, so the `.grok/litgrok/` folder that holds it (and the automatic-handoff setting) gets its own `.gitignore` containing `*` the first time LitGrok writes there. Committing your installed `.grok` skills, rules and hooks then leaves this runtime state behind.

Only if you took the [list of chats in Tern](#your-chats-in-the-sidebar-of-tern), the hooks also keep one small file for each open chat in `~/.grok/litgrok-tern/`. It goes when the chat ends.

[Checklist and hook boundaries](../.grok/skills/litwork/SKILL.md) · [Handoff destinations](../.grok/skills/lit-handoff/SKILL.md) · [Install details](./reference.md#install)

## Check, update and remove

You need Node.js and Grok Build. Among the extensions, slides need Node.js 20.9 or
newer, and the office skills install their pinned tools into their own cache the first time you use them.

A user install updates itself once a day. Set `LITGROK_NO_AUTO_UPDATE=1` or run `litgrok config autoUpdate off` to stop that.
To update by hand, run the [install line](#install-options) again. Two more commands look after an install:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
```

- **`doctor` only reads:** it prints the installed version and the `GROUND:` line, and when npm has a newer version, the command that installs it, leaving the choice to you.
- **`uninstall` removes only what it put there:** it takes the scope you installed with (add `--user` for a user install), and if you edited a file, it stops before removing anything and names that file.
- **A user uninstall** also takes out the status-line keys LitGrok wrote, if you left them unchanged.
- **The LIT mark:** `install`, `uninstall` and `--help` open with the synthwave LIT mark, sized to your terminal's width.
  A narrow terminal, a terminal that cannot draw block glyphs, or output that goes to a pipe or a log gets the single
  line `LIT · grok build` instead, and `--no-color` or `NO_COLOR` draws the mark with no colour.

The installer never runs `git init`, trusts hooks, signs in or picks a model for you; those
steps, and your API keys, stay with you in Grok Build.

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
