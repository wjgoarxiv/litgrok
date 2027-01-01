<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion.webp" /><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. LitGrok's round-cornered status card frames the screen with its stage map, task gauge, skills row and context gauge, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of eight product names lights LITGROK, and a Grok Build prompt types a request at the bottom." /></picture></p>

<h1 align="center">LitGrok</h1>
<p align="center"><strong>Keep the work lit.</strong></p>

LitGrok is an add-on for Grok Build, xAI's coding agent: start a request with `lit`, and Grok checks its own work, then tells you what it checked and what it could not.

Run this in the folder of the project you want to use it in:

```bash
npx @litfamily/litgrok@latest install
```

To look first, add `--dry-run`; it writes nothing. To take it out, write `uninstall` in place of `install`. Then restart Grok Build from the project's Git root, type `/hooks-trust` and trust the LitGrok hooks. Until you do, the skills work, but nothing stops a push during a long run.

**[Full README on GitHub](https://github.com/wjgoarxiv/litgrok#readme)** · [Guide](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide.md) · [All skills](https://github.com/wjgoarxiv/litgrok/blob/main/docs/skills.md) · [한국어](https://github.com/wjgoarxiv/litgrok/blob/main/README_ko-KR.md) · [Install](#install-in-30-seconds) · [Reference](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/reference.md)

<p align="center">
<a href="#install-in-30-seconds"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/badge-version.svg" alt="1.1.29" /></a>
<a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/LICENSE"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/badge-license.svg" alt="MIT license" /></a>
</p>

<p align="center"><a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/reference.md"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> Docs</a> &nbsp; <a href="#install-in-30-seconds">Install</a> &nbsp; <a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/cover-motion.webp"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/lucide-play.svg" width="16" alt="" /> Cover motion</a> &nbsp; <a href="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/LICENSE"><img src="https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> MIT</a></p>

You ask Grok Build for a feature. It writes the code and says it is finished, and a day later you find the tests never ran. You open a new session and explain the whole project again.

With LitGrok you start the same request with `lit`. Grok first writes down what "finished" means for this task, adds a test that fails, makes it pass, and ends by telling you what it checked and what it could not. When you stop, type `handoff`, and Grok saves what was done and the next step to a file. When you come back, `lit now` tells you what to do next, or you ask Grok to read that file and carry on.

It ships 43 skills, 11 agents, one project rule, and hooks for thirteen moments of a session. Grok Build still runs the session and chooses the model.

## Two ways to use it

**The easy way.** Start your request with `lit` and write the rest as usual:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

Grok sets the goal, writes a failing test, fixes the bug, checks the result and tells you what it checked. Most tasks need nothing more.

Grok Build starts this a little differently from other agents. It does not pass a prompt hook's reply on to the model, so no hook can switch `lit` on for you. Instead, Grok reads LitGrok's project rule on every turn. The rule treats `lit` at the start of a prompt as the signal, and Grok then picks the matching skill itself; for a code change that is usually `litwork`. When a prompt needs several skills, the reply's first line names the skill plan, and the turn end blocks once while a planned skill was neither loaded nor skipped with `SKIP <id>: <reason>`. When you want to be sure which skill runs, type its name as a slash command: `/litwork fix the date parsing bug in src/dates.js, with a test` does the same job.

The word can also come last, as in `fix the date parsing bug in src/dates.js lit`. LitGrok's hooks read that as the start of a run too: in a project with a test command, the first turn asks the goal question with the words before `lit` as the finish line. A trailing `litwork` or `lit-loop` works the same way. The project rule still looks for `lit` at the start when it picks the skill, so put it first, or use `/litwork`, when you want to be sure.

**The full workflow.** For a bigger job, go one step at a time. Each step hands its result to the next, and you can skip any step you do not need. Every step is a skill you call by name with a slash.

| Step | Type | What happens |
| --- | --- | --- |
| 1. Explore | `/lit-brainstorm <question>` | Many options, scored, cut to a short list you pick from |
| 2. Clarify | `/deep-interview <idea>` | Grok asks questions until the goal is clear |
| 3. Plan | `/lit-crucible <approach>` or `/lit-plan <task>` | Crucible attacks the approach first and hands what survives to planning; lit-plan writes the steps to `plans/` and waits for your yes |
| 4. Build | `yes` to the plan, or `/litwork <task>` | An exact `yes` starts `/start-work` on the plan, and `yes goal` also sets its finish line as the goal; `/litwork` runs a task that has no plan, with tests and checks |
| 5. Review | `/review-work` | Read-only review lanes, findings first |
| 6. Hand off | `handoff` or `/lit-handoff` | What was built, checked and left, saved to `.handoff/HANDOFF.md` |

## Install in 30 seconds

You need Node.js 18 or later and Grok Build. This is the long form of the line at the top. In an interactive terminal, from the project you want to try:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

The files land in `<project>/.grok/`. Add `--user` to install under `~/.grok/` instead, or use `--package @litfamily/litgrok@1.1.29` to pin this release. Add `--dry-run` to see every destination before anything is written. At the end the installer offers the extension skills with one `[y/N]`; Enter means no.

Trying a local package instead? Put its real absolute path in a variable, then run these two lines separately:

```bash
LITGROK_PACK='/absolute/path/to/the-provided-package.tgz'
npm exec --yes --package "$LITGROK_PACK" -- litgrok install
```

## The first thing to type

Open (or restart) Grok Build from the project's Git root. Grok runs project hooks only after you trust them, so review and trust them in `/hooks-trust`; on some earlier Grok Build releases, `grok --trust inspect --json` did the same. In a plain folder without Git, the skills and rules load but the hooks stay off. Then send:

```text
/litwork Build a to-do list in one index.html with no external dependencies. Implement add, complete, and delete. Leave the checks performed and the next step. Do not open a browser automatically; give me the steps to check it myself.
```

Then open `index.html` yourself and add, complete and delete an item. That click-through is the real test; anything you didn't try stays marked unverified.

## Carry the work into the next session

For a larger change, start with `/lit-plan`, read the plan it saves, and answer `yes`. LitGrok saves a copy of your project files, and Grok works through the plan without asking you anything. A push, a publish, a tag, a version bump or a write outside the project is skipped and listed in one report at the end, with the line that puts your files back. `litgrok start-work autonomy ask` brings back a run that asks. Before you stop, ask:

```text
/lit-handoff Record what we built, what we checked, and what remains. Tell me where you saved the handoff.
```

Next time, give Grok Build the path it returned and ask it to read the handoff and check the current files before it continues.

Long sessions can write their own handoff. Turn on automatic handoff with `litgrok auto-handoff on <percent>` or with the dial in `litgrok install`, choosing the percent yourself, and LitGrok asks the model for a handoff when the context reaches it. It stays off until you do, and it needs trusted hooks and the status card from `install --user --status-line`. [What runs by itself and what you run](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide.md#automatic-handoff-in-detail)

## Routes people use

| Type this | What happens |
| --- | --- |
| `/litwork` | Starts the shipped work checklist for a bounded task. |
| `handoff` or `/lit-handoff` | Carries the checked result and the next step into another session. |
| `/lit-brainstorm` | Opens a question into many options and a short list to pick from. |
| `/lit-plan` | Writes a plan with concrete checks and edits nothing until you answer `yes`. |
| `/start-work <approved-plan>` | Runs a plan you approved row by row without asking, then gives one report. |
| `lit now` | Says where things stand and what you have to do; in a fresh session, one card over your recent sessions. `lit adhd` is the same (skill `lit-adhd`). |
| `lit now detail` | Shows every recent session on one board. |
| `lit crucible` | Before a plan runs, names how it could fail and where it would wait for you; during a run, answers `CONTINUE`, `FIX` or `STOP`. |
| `/review-work` | Reviews a plan before work or a change after it, with its evidence. |
| `/litresearch` | Runs bounded, source-traceable research without overstating the evidence. |

`/skills` lists everything your session loaded. The [skills gallery on GitHub](https://github.com/wjgoarxiv/litgrok/blob/main/docs/skills.md) shows all 43 with a picture of each result.

Beyond code, seventeen extension skills on the [wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) shelf make slide decks (`lit-pptx`), Word documents (`lit-docx`), Excel workbooks (`lit-xlsx`), web pages (`/frontend-ui-ux`), READMEs (`/readme-studio`), equipment drawings (`lit-schematic`), diagrams, data plots, short films and 3D scenes (`3d-director` and six more; rendering needs Blender, which they do not install). Ask for one, and Grok asks once whether to install it; after your yes it installs the skill and goes on with your request. The 3D scenes skills are offered at the end of `litgrok install` instead. In the core, `lit-humanizer` rewrites stiff English or Korean prose, `lit-hijack` ports a published technique into your own skill without copying its text, `ultra-brainstorm` runs a hundred or more cheap idea agents as one workflow after showing the cost, and `lit team <goal>` turns the session into the orchestrator of its own team.

## What changes after install

The installer copies the skills, agents, project rule, and hooks into `.grok/`. The hooks in [`hooks/hooks.json`](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/hooks/hooks.json) run only in a trusted Git root, and they log the order of events in `.grok/litgrok/session-ledger/`. Everything runs inside your Grok session, and nothing runs in the background; when the session ends, the work waits for the next one.

If you'd like a status row showing the active LitGrok skill, the model and how much context is used, add it with `install --user --status-line`. It writes `[ui.status_line]` into `~/.grok/config.toml` and backs up an existing file first. Once a prompt starts a workflow skill, the row also shows the workflow stage, the tool running now and the last test result. Add `--notify` for Grok's terminal notification when a turn finishes. In a truecolor or 256-colour terminal on a dark background the row is one framed card with a flame pill that carries the installed version, a stage map, a task gauge and the context gauge, which moves at every percent, on its bottom edge, and a sunset fills the part no text uses: it moves a step at each redraw while a turn runs and stands still between turns. Ends are round by default, and the same install adds a small icon font when none is here. `LITGROK_HUD_GLYPHS=square` makes them square. `LITGROK_HUD_MOTION=off` holds the scene still and `LITGROK_HUD_COLOR=16` draws the plain unframed rows.

`install`, `uninstall` and `--help` open with the synthwave LIT mark, sized to the terminal. A narrow terminal, one that cannot draw block glyphs, or output to a pipe or a log gets the single line `LIT · grok build`.

## Safety and uninstall

Before it upgrades or removes a file, the installer checks that the file is one it put there. If any file was edited, belongs to something else or looks unsafe, it stops before writing anything and names that file.

Some runs only preview: the installer lists what it would do, prints `no files written`, and stops, even with `--yes`. That happens with:

- `--dry-run`, when you want to see the plan first;
- `--no-color` (with `--yes`, `NO_COLOR` in the environment only takes the color away);
- `CI` in the environment, so CI jobs always get a preview.

Without `--yes`, a run with no terminal attached, such as a script, is a preview too.

Uninstall with the same scope you installed with:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall --user
```

The installer never runs `git init`, trusts hooks, signs in or picks a model for you; those steps, and your API keys, stay with you in Grok Build. The package tests check the files we ship. To see what your own session loaded, open it from the repository root and check `/hooks` and `grok inspect --json`.

## If something does not work

If the hooks don't show up, check where Grok Build was opened. Grok runs hooks only from a trusted Git project root, so in a new project run `git init` yourself and then trust it, and in an existing one open Grok Build from its real root.

If the installer wrote nothing, the output says `no files written` and names the reason: `DRY RUN`, `NO COLOR` or `NON-INTERACTIVE`. Fix that case from the list above and run the install again.

If the status row is missing, add it with `install --user --status-line`. Grok reads the row only from user or administrator configuration, which is why a project install can't turn it on.

---

**[Guide with screenshots, install options and troubleshooting on GitHub →](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide.md)**

If LitGrok saves you some re-explaining, a [star on GitHub](https://github.com/wjgoarxiv/litgrok) helps other Grok Build users find it.

[Reference](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/reference.md) · [Changelog](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/CHANGELOG.md) · [Privacy](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/docs/privacy.md) · [MIT license](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/LICENSE) · [Trademark policy](https://cdn.jsdelivr.net/npm/@litfamily/litgrok@1.1.29/TRADEMARK.md)

The cover is brand motion made with the LitFamily motion skill: animated artwork, with no Grok session recorded in it.
