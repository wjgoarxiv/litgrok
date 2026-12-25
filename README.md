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

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#what-you-see">What you see</a> &nbsp; <a href="./docs/guide.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> Guide</a> &nbsp; <a href="./docs/skills.md">Skills</a> &nbsp; <a href="./docs/guide.md#watch-it-in-motion"><img src="./docs/assets/readme/lucide-play.svg" width="16" alt="" /> Film</a> &nbsp; <a href="./docs/guide.md#safety-and-uninstall"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> Safety</a> &nbsp; <a href="./docs/reference.md">Reference</a> &nbsp; <a href="./README_ko-KR.md">한국어</a></p>

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo.webp" width="960" alt="A silent loop of a Grok Build session with LitGrok, in eight captioned steps. The prompt &quot;lit fix the --shout flag so it prints capitals, with a test&quot; wakes the status line card: the LIT pill and litwork on the top edge, the stage map plan, work, review and done, and context, model, cost and branch on the bottom edge. A hook hands over one goal question with its yes and no guide. The new test fails and the card shows tests ✗ 1; after the fix it shows tests ✓ 2. node greet.js --shout Ada prints HELLO, ADA!, and the card turns to DONE ✓ with a green frame." /></p>

<p align="center"><sub>The status line is LitGrok's own output, run on sample session records; the Grok Build screen around it is redrawn.</sub></p>

## Install

You need Node.js and Grok Build. Run this in the project you want to try:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install
```

It copies LitGrok's skills, agents, project rule and hooks into that project's `.grok/` folder and changes nothing else. On
the way it shows a dial for the [automatic handoff](./docs/guide.md#automatic-handoff-in-detail), the context percent at
which Grok writes its handoff note by itself. It stays off until you pick a number; 40 is a good start. At
the end it offers the [extensions](#extensions) with one `[y/N]`; Enter means no. Add `--dry-run` to see every file first
without writing any.

Two steps are left to you. Restart Grok Build from the project's Git root, then look through the hooks in `/hooks-trust`
and trust them. Until you do, the skills work and the hooks wait.

Want LitGrok in every project, with the status card at the bottom of the screen? Use
`litgrok install --user --status-line` at the end of the same line. This one asks first whether it may add a few ground rules to your
user rule. [All the switches](./docs/guide.md#install-options), [what gets
written](./docs/guide.md#what-the-install-writes-and-what-it-leaves-to-you).

If you would rather have a coding agent do it, paste it the prompt below. It shows you what would change and waits for
your yes.

<details>
<summary>The install prompt for a coding agent</summary>

An agent's shell has no terminal attached, so the install lines carry `--yes`, and they clear `CI`, which would turn the
install into a preview. `litgrok install --agent` prints the same steps.

```text
Install LitGrok, the skill pack for xAI's Grok Build, into this project.
Use only the official npm package @litfamily/litgrok. Do not clone repositories, run other install scripts or use any other package. The one exception is the extension pack below, only after my yes.
Check first that Node.js and Grok Build are installed and that this folder is the project's Git root. If it is not a Git repository, ask me before running git init.

1. Preview. It writes nothing:
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --dry-run
   Show me what it would change.
2. Ask me. One answer is enough for all of it:
   - Keep every default? Then the command in step 4 stays as it is. Any other answer adds its flags to the end of that command.
   - Where should it go? Default: this project's .grok folder. --user: in ~/.grok, for every project.
   - Show the LIT status row at the bottom of Grok Build? Default: no. --user --status-line: yes; it copies LitGrok into ~/.grok and adds the row to ~/.grok/config.toml after a backup. The row is where the rounded ends show.
   - Send a terminal notification when a turn finishes? Default: no. --user --notify: yes.
   - Add the short LitGrok ground rules to the LitGrok rule file? Default: yes. --no-ground: no.
   - At what context percent should the automatic handoff run? Default: off, or the choice saved earlier. --auto-handoff: a whole number from 1 to 99, or off, after the flag; 40 is a good start. It is saved for every project with --user, and for this project without it.
   - Which permission mode should this install record? Default: safe. --permission-mode --yolo: safe, balanced or yolo after the first flag, or yolo with the second.
   - Add the extension pack, 17 skills that make decks, documents, workbooks, figures, web interfaces, covers and films, and 3D scenes (rendering needs Blender, which the pack does not install)? Default: no. Yes: they come from github.com/wjgoarxiv/wjgoarxiv-skills, and each installs with grok plugin install --trust, so Grok Build then trusts its code. No answer, or keeping every default, means no: install nothing and say nothing more about it. The install's own --yes is not a yes to the pack.
   - Icon font: the install with the status row adds SymbolsNerdFontMono-Regular.ttf and its license to ~/Library/Fonts (macOS) or ${XDG_DATA_HOME:-~/.local/share}/fonts (Linux), only when no icon font is here. On Windows it adds no font.
3. Wait for my yes. Use only this package; add no other source, except the extension pack after its own yes (step 4), and do not approve hooks, trust or sign-in for me.
4. Install:
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes
   With the status row it is:
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes --user --status-line
   In Windows PowerShell or cmd, with any other flags before the last quote:
   cmd /c "set CI=&& npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes"
   Only if I said yes to the extension pack, and only after the install above has finished, run this one line, in any shell:
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok extensions install --all --yes
   It needs grok on PATH. If it stops and names a same-name skill of mine, show me the lines and stop; do not move that skill or add --allow-shadow.
5. Update, later: a user install updates itself once a day. By hand, run the same command again, with the flags of the first install.
   env -u CI npm exec --yes --package @litfamily/litgrok@latest -- litgrok install --yes
6. Check. The install says "Status: Ready" or "Status: Already current" and prints one ROUND_ENDS: line. Then run:
   npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor
   It passes when it exits 0 and prints "litgrok" with the version and one ROUND_ENDS: line. If the last line of the install says nothing was installed, or a step fails, show me the lines and stop.
7. Rounded ends. Show me this and ask if both ends are round:  LIT 
   - Round: nothing to do. Round ends are the default and follow the terminal by themselves.
   - Boxes: the terminal does not use the icon font. Set its own font to a full Nerd Font,
     or the symbols font as its fallback (iTerm2 Non-ASCII Font, VS Code terminal.integrated.fontFamily, kitty symbol_map). Terminal.app has no fallback setting, so it needs a full Nerd Font.
   - Over SSH or on a phone, when I cannot tell: leave it.
8. Report what was written and where, anything the installer refused, and anything you could not check. Then remind me of what only I can do: restart Grok Build from the project's Git root, review and trust the project hooks with /hooks-trust, and sign in to Grok Build.
```

</details>

## Quick start

Open Grok Build in the project and write your request the way you always do, with `lit` in front:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

Grok reads LitGrok's project rule and picks the skill that fits, usually `litwork` for a code change. If the project has a
test command, Grok may first ask whether "the tests pass and this is done" should be the goal; answer `yes` or `no`. Then it
writes a test that fails, fixes the bug, runs the test again, and ends with what it checked and what it could not.

When you stop for the day, type `handoff`. Grok saves what was built, what was checked and what is left, and tells you
where. Next time, type `lit adhd --en` to see the one thing to do now, or hand Grok the saved file and ask it to carry on.

A request without `lit` runs as plain Grok Build. [A first task to try, step by
step](./docs/guide.md#your-first-session)

## What you can type

Most days `lit <task>` is all you need. For a bigger job, go step by step; each step leaves something the next one reads.

| Type this | What you get |
| --- | --- |
| `lit <task>` | A failing test, the fix, the check, and a short report |
| `/lit-plan <task>` | A written plan in `plans/`. Nothing is edited until you answer `yes` |
| `yes` to that plan | The whole plan worked through, then one report. `yes goal` also sets its finish line as your goal |
| `/deep-interview <idea>` | Questions until a vague idea has a clear goal |
| `/lit-brainstorm <question>` | Many options, scored and cut to a short list |
| `lit crucible` | Before a plan runs, how it could fail and where it would wait for you; during a run, `CONTINUE`, `FIX` or `STOP` |
| `/review-work` | A read-only review of a plan or a change, problems first |
| `/litresearch` | An answer to your question with a source for every claim |
| `handoff` | What was done and the next step, saved to a file |
| `lit now` | Where this session stands and what you have to do. "What's next?" or "현재 상황은?" as the whole message works too |
| `lit adhd`, `lit adhd recap` | The one thing to do now, or the whole road so far. Korean by default; add `--en` for English |

It ships 43 skills. [See them all, with pictures](./docs/skills.md), read [how each route
works](./docs/guide.md#how-each-route-works), or look up [commands and settings](./docs/guide.md#cli-commands-and-settings).

## What you see

Every picture here is drawn by LitGrok's own code, from made-up projects.

**While it works,** the status card shows the stage you are in, the next task, the tool running now and how full the
context is. It turns gold when a question waits for you. Grok Build shows it only after an install with
`--user --status-line`.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-working.webp" width="820" alt="The LitGrok status card: the LIT pill with the installed version and litwork 5s on the top edge, WORK at the right; the stage map with work 1/3 lit; task 1/3 with a gauge and the next task, 2. Fix the quoted-field reader; the skill litwork; Bash running for 5 seconds; context 42% of a 2m window, Grok 4.5 [high], $0.42 and branch main on the bottom edge; a striped half-sunk sun with stars at the right." /><br /><b>Status card</b> · a task in progress</td></tr>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/hud-your-turn.webp" width="820" alt="The same card with YOUR TURN and question on the top edge, Ask running for 3 seconds, work 3/7 on the stage map, 4. Document the flag as the next task, and a gold frame and sun." /><br /><b>Status card</b> · a question waits for you</td></tr>
</table>

**When a long run ends,** Grok gives you one report: what is done, what is blocked and why, what was skipped, and the line
that puts your files back.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="The end report of a start-work run: plans/p.md ended by itself and nothing waits for an answer. Done, 3 of 4 rows: write the failing test, fix the quoted-field reader, run the whole suite. Blocked: publish the new version, because publishing needs you. Skipped, not run: git push origin main and npm publish --access public. Last, the litgrok start-work restore line that puts the project back, and --exact to also remove files made since." /><br /><b>start-work</b> · the report of a run that asked nothing</td></tr>
</table>

**When you come back,** `lit adhd recap` draws a journey map: the plans you finished, what is running, what waits for you, how
far the goal still is, and one next step. This is the terminal drawing; in the chat Grok shows the same five parts as plain
tables and lists.

<table>
<tr><td colspan="2" valign="top"><img src="./docs/assets/showcase/recap-en.webp" width="820" alt="lit adhd recap for a made-up csv-tools project: a one-line summary, a route with three finished plans and the next one before the north star, nothing running, one question waiting for you, two gauges (2 of 3 bars with a pass, 4 of 7 roadmap rows) and one next step, start Get ready for 1.0 with go." /><br /><b>lit-adhd</b> · the journey map</td></tr>
</table>

[More screens: the installer, the goal question, the run that asks, the six-line card](./docs/guide.md#more-screens)

## Let it run while you are away

Write a plan with `/lit-plan <task>` and answer `yes`. LitGrok first saves a copy of your project files. Then Grok works through
the plan without asking you anything. It will not push, publish, tag, bump a version, read secrets or write outside the
project; those steps are skipped and listed in the report, ready for you to run yourself.

If you don't like the result, the last line of the report brings the saved files back. The guard reads commands as text, so
treat it as a careful helper; it is no sandbox. It is also a hook, so it only works in a project whose hooks you trust.

One thing Grok Build does not let a hook do is start `/compact`. A run picks itself up after Grok compacts on its own; if you ran
`/compact` yourself while nothing was going on, type `continue`.
[How a run works, and the run that asks first](./docs/guide.md#the-plan-run-no-questions-or-asking) ·
[a handoff saved before the context fills up](./docs/guide.md#automatic-handoff-in-detail)

## Extensions

Slides, Word reports, Excel sheets, figures, web pages, short films and 3D scenes come from seventeen extra skills on the
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills) shelf. You don't have to set anything up. Ask for a deck,
and Grok asks once whether to install the skill; after your yes it installs it and makes the deck. The seven 3D scenes
skills have no note in LitGrok, so you meet them in the `[y/N]` at the end of `litgrok install` (Enter means no) or with
`litgrok extensions install --family 3dscenes`. Rendering needs Blender, which they do not install.

<table>
<tr><td width="25%" valign="top"><img src="./docs/assets/showcase/pid-reactor-feed.webp" width="190" alt="P&amp;ID of a reactor feed train with parts drawn as their real shapes: feed tank TK-101, pump P-101, heater E-101, stirred reactor R-101, control valves TV-201 and LV-101, relief valve PSV-101, a legend on the right and a title block at the bottom." /><br /><b>lit-schematic</b><br />a P&amp;ID, pack example</td><td width="25%" valign="top"><img src="./docs/assets/showcase/deck-night.webp" width="190" alt="Contact sheet of ten dark navy slides with amber accents from a Q3 mobile banking app data review: a KPI title slide, line and bar charts, a retention cohort table, a section divider, metric definitions, an Android and iOS comparison and a Q4 release timeline." /><br /><b>lit-pptx</b><br />a ten-slide deck</td><td width="25%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="190" alt="The first three pages of a Korean Word report on the first year of a rooftop solar installation: a bold title block, a key-figure strip, section headings and ruled data tables." /><br /><b>lit-docx</b><br />a Korean Word report</td><td width="25%" valign="top"><img src="./docs/assets/showcase/page.webp" width="190" alt="Landing page built by frontend-ui-ux: hero with install command, how-it-works steps, pricing tiers and FAQ, shown at phone width with no sideways scroll." /><br /><b>frontend-ui-ux</b><br />a landing page</td></tr>
<tr><td colspan="4" valign="top"><img src="./docs/assets/showcase/3d-lab-rig.webp" width="820" alt="Photoreal render of a gas hydrate lab rig on a bench: a red gas cylinder, a syringe pump, a gas chromatograph, a view cell in a glass water bath, and a chiller on the floor joined to the bath by two black hoses." /><br /><b>3d-plant</b> · a hydrate lab rig built in 3D from its own P&amp;ID and rendered, pack example</td></tr>
</table>

| Extension | What it makes |
| --- | --- |
| `lit-pptx` | PowerPoint decks |
| `lit-docx` | Word reports, proposals and manuscripts |
| `lit-xlsx` | Excel workbooks with live formulas |
| `lit-diagram-drawer`, `lit-schematic`, `lit-scientific-visualization` | Diagrams, P&IDs and cutaways, plots of your data |
| `frontend-ui-ux`, `visual-qa` | Web pages, and a visual check of a finished one |
| `lit-typographic-motion`, `readme-studio` | Short films, README covers |
| `3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant` | 3D scenes: a plan, the model, materials and light, assets, web scenes, a review, plant layouts |

[Installing by hand, updating and removing them](./docs/guide.md#extensions)

## Use LitGrok in Grok Bot and Cursor

The same 43 skills work in Grok Bot without Grok Build. Grok Bot and Cursor both read `.cursor-plugin/plugin.json` in this
repository, and Grok Bot's **Connect apps** finds what you add in Cursor:

1. In Cursor, open **Customize**, choose **Add Marketplace**, pick **From GitHub Repository** and paste `https://github.com/wjgoarxiv/litgrok`.
2. In the marketplace section Cursor then shows with LitGrok in it, press **Add**.
3. In Grok Bot, open **Connect apps**, find LitGrok under **Your plugins** and add it. If it is not listed yet, restart Grok Bot.

Then name the skill and the job: "litwork the to-do list". The hooks stay in Grok Build, and so do the project rule, the
status card and the runs that finish by themselves.
[What loads where, and all 43 names](./docs/guide.md#grok-build-and-grok-bot-side-by-side)

## Check, update, remove

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok doctor      # is everything in place?
npm exec --yes --package @litfamily/litgrok@latest -- litgrok install     # the same line again updates it
npm exec --yes --package @litfamily/litgrok@latest -- litgrok uninstall   # take out what LitGrok added
```

Add `--user` to the last two if you installed it that way. `doctor` tells you when a newer version is out. A user install updates itself once a day; set
`LITGROK_NO_AUTO_UPDATE=1` or run `litgrok config autoUpdate off` to stop that. A file you edited is never overwritten or deleted: the command stops and names it.
[More on both](./docs/guide.md#check-update-and-remove)

## Learn more

| Page | What it covers |
| --- | --- |
| [Guide](./docs/guide.md) | Every install option, more screens, each route, settings, extensions, fixes for common problems |
| [All skills](./docs/skills.md) | One row and one picture per skill |
| [Reference](./docs/reference.md) | Hooks, terminal output, payload checks and where things come from |
| [Privacy](./docs/privacy.md) | What stays on your machine and what goes over the network |
| [Project rule](./.grok/rules/00-litgrok.md), [skill folders](./.grok/skills) | The files Grok reads |
| [Changelog](./CHANGELOG.md), [old npm name](./docs/reference.md#npm-package-migration) | What changed per version, and moving from `litgrok-ai` |

## LITFAMILY

The seven LitFamily products each work on their own in their own host, so install just the one you use:
[LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode), LitGrok,
[LitMuse](https://github.com/wjgoarxiv/litmuse) and [LitGravity](https://github.com/wjgoarxiv/litgravity). The
[LitFamily page](https://github.com/wjgoarxiv/litfamily) shows them side by side.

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
