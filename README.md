<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/cover-motion-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/cover-motion.webp" /><img src="./docs/assets/cover-motion.webp" width="100%" alt="LitFamily motion cover: a terminal in a sunset look. LitGrok's round-cornered status card frames the screen with its stage map, task gauge, skills row and context gauge, a pixel LITFAMILY wordmark and a striped half-sunk sun fill the middle, the row of eight product names lights LITGROK, and a Grok Build prompt types a request at the bottom." /></picture></p>

<h1 align="center">LitGrok</h1>
<p align="center">LitGrok is an add-on for Grok Build, xAI's coding agent: start a request with <code>lit</code>, and Grok checks its own work, then tells you what it checked and what it could not. <a href="./README_ko-KR.md">한국어</a></p>

## Install

Run this in the folder of the project you want to use it in:

```bash
npx @litfamily/litgrok@latest install
```

**Look first:** add `--dry-run` to the end. It lists every file it would add and writes nothing.
**Take it out:** write `uninstall` in place of `install`.

You need Node.js 18 or later and Grok Build. If npm asks whether to go on, press Enter. Everything lands in the project's `.grok/` folder, as plain files you can
read. On the way the installer asks about two extras, a note that is saved by itself and more skills. Press Enter at both
and they stay off.

### Then do this

1. Quit Grok Build and open it again from the project's Git root, the folder that holds `.git`.
2. Type `/hooks-trust`, look through the LitGrok hooks and trust them. Hooks are small scripts that Grok Build starts at
   certain moments, for example before it runs a command.

`lit` and all the skills work as soon as Grok Build has restarted. Grok can also work through a written plan while
you are away. Three things for that stay off until you trust the hooks: the stop before a push, the copy of your files made before
it starts, and the automatic note for the next session. So trust them before you leave Grok alone with a plan. In a folder without Git the hooks stay off; run `git init`
there first if you want them.

### With the status card, in every project

The pictures below show a card at the bottom of Grok Build. The plain install leaves it out, because Grok Build reads it only
from your user settings. This line adds the card and puts LitGrok in `~/.grok/`, for all your projects:

```bash
npx @litfamily/litgrok@latest install --user --status-line
```

It also asks whether it may add a few ground rules to your user rule; Enter means no. [All the switches](./docs/guide.md#install-options) ·
[what gets written](./docs/guide.md#what-the-install-writes-and-what-it-leaves-to-you)

Would you rather have a coding agent do it? Paste it the prompt below. It shows you what would change and waits for your yes.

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

<p align="center"><picture><source media="(prefers-reduced-motion: reduce)" srcset="./docs/assets/readme/mascot-still.webp" /><source media="(prefers-reduced-motion: no-preference)" srcset="./docs/assets/readme/mascot.webp" /><img src="./docs/assets/readme/mascot.webp" width="200" alt="LitGrok mascot loop: a round plum character with two slanted cream eyes that glow amber when lit walks the lit loop in quick beats. It blinks while idle, glances up to plan, narrows its eyes as a small orange flame pops on its head during work, squints to review, and hops with happy eyes and a bigger flame when the work is done." /></picture></p>
<p align="center">This is the LitGrok mascot. Its name is LitGrok Bot. It plans, works and reviews, and hops when the work is done.<br /><strong>Keep the work lit.</strong></p>

<p align="center">
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/v/@litfamily/litgrok?color=FF6337&amp;label=npm" alt="npm version" /></a>
<a href="https://www.npmjs.com/package/@litfamily/litgrok"><img src="https://img.shields.io/npm/dm/@litfamily/litgrok?color=D7F75B" alt="npm downloads per month" /></a>
<a href="./LICENSE"><img src="https://img.shields.io/badge/license-MIT-blue" alt="MIT license" /></a>
<a href="https://github.com/wjgoarxiv/litgrok/stargazers"><img src="https://img.shields.io/github/stars/wjgoarxiv/litgrok?style=flat" alt="GitHub stars" /></a>
</p>

<p align="center"><a href="#install">Install</a> &nbsp; <a href="#what-you-see">What you see</a> &nbsp; <a href="#quick-start">Quick start</a> &nbsp; <a href="#limits">Limits</a> &nbsp; <a href="./docs/guide.md"><img src="./docs/assets/readme/lucide-book-open.svg" width="16" alt="" /> Guide</a> &nbsp; <a href="./docs/skills.md">Skills</a> &nbsp; <a href="./docs/guide.md#watch-it-in-motion"><img src="./docs/assets/readme/lucide-play.svg" width="16" alt="" /> Short film</a> &nbsp; <a href="./docs/guide.md#safety-and-uninstall"><img src="./docs/assets/readme/lucide-shield-check.svg" width="16" alt="" /> Safety</a> &nbsp; <a href="./docs/reference.md">Reference</a></p>

## What changes

**Before.** You ask Grok Build for a feature. It writes the code and says it is finished, and a day later you find that the
tests never ran. In a new session you explain the whole project again.

**After.** You put `lit` in front of the same request. Grok first writes down what "finished" means for this task. It adds a test
that fails, makes it pass, and ends by telling you what it checked and what it could not. When you hand it a whole plan, you get
one report at the end:

<p align="center"><img src="./docs/assets/showcase/end-report.webp" width="820" alt="The end report of a start-work run: plans/p.md ended by itself and nothing waits for an answer. Done, 3 of 4 rows: write the failing test, fix the quoted-field reader, run the whole suite. Blocked: publish the new version, because publishing needs you. Skipped, not run: git push origin main and npm publish --access public. Last, the litgrok start-work restore line that puts the project back, and --exact to also remove files made since." /></p>

Three steps of this plan are done. Publishing was left to the user, and so was a push. The last line puts the project files back as
they were before the run.

## What you see

Here is one small fix, from the request to the finished test:

<!-- demo-gif --><p align="center"><img src="./docs/assets/demo.webp" width="960" alt="A silent loop of a Grok Build session with LitGrok, in eight captioned steps. The prompt &quot;lit fix the --shout flag so it prints capitals, with a test&quot; wakes the status line card: the LIT pill and litwork on the top edge, the stage map plan, work, review and done, and context, model, cost and branch on the bottom edge. A hook hands over one goal question with its yes and no guide. The new test fails and the card shows tests ✗ 1; after the fix it shows tests ✓ 2. node greet.js --shout Ada prints HELLO, ADA!, and the card turns to DONE ✓ with a green frame." /></p>

<p align="center"><sub>The card is LitGrok's own output, run on sample session records; the Grok Build screen around it is redrawn. You get the card after an install with <code>--user --status-line</code>.</sub></p>

**While it works,** the card shows the step you are in, the next task, the tool that is running and how full the conversation is
(`ctx`). In these pictures it follows an example project.

<p align="center"><img src="./docs/assets/showcase/hud-working.webp" width="820" alt="The LitGrok status card: the LIT pill with the installed version and litwork 5s on the top edge, WORK at the right; the stage map with work 1/3 lit; task 1/3 with a gauge and the next task, 2. Fix the quoted-field reader; the skill litwork; Bash running for 5 seconds; context 42% of a 2m window, Grok 4.5 [high], $0.42 and branch main on the bottom edge; a striped half-sunk sun with stars at the right." /></p>

**When a question waits for you,** the card turns gold.

<p align="center"><img src="./docs/assets/showcase/hud-your-turn.webp" width="820" alt="The same card with YOUR TURN and question on the top edge, Ask running for 3 seconds, work 3/7 on the stage map, 4. Document the flag as the next task, and a gold frame and sun." /></p>

[More screens: the installer, the goal question, the card you get after a break](./docs/guide.md#more-screens)

## Quick start

Open Grok Build in the project and write your request the way you always do, with `lit` in front:

```text
lit fix the date parsing bug in src/dates.js, with a test
```

If the project has a test command, Grok may first ask whether passing tests should be the goal. Answer `yes` or `no`; the work goes
on either way. After a `yes` it gives you a line that starts with `/goal`, and you paste it, because Grok Build takes that command
only from you.

These four are enough for most days:

| Type | What you get |
| --- | --- |
| `lit <task>` | A test that fails first, the fix, the check, and a short report |
| `lit plan <task>` | A written plan in `plans/`. The work starts when you answer `yes` |
| `handoff` | You stop for now. What was done and the next step go into a file |
| `lit now` | You come back. It says where things stand and what you do next |

A request without `lit` is ordinary Grok Build, with two exceptions. If you only ask where things stand, such as "What's next?", you
get the `lit now` answer. If you ask for a diagram, a data figure, an equipment drawing or a film, Grok may offer you the skill for
it. [A first task to try, step by step](./docs/guide.md#your-first-session)

## What you get

### You know what was checked

The report at the end names the checks that ran and marks what nobody could check. Do open the result yourself as well. The checking
is still Grok's own work, and LitGrok gives it the steps to follow.

### A plan can run while you are away

Write a plan with `lit plan <task>` and answer `yes`. Grok works through it and stops asking you things. A push, a release, a tag and
a new version number are left to you, and so is a commit the plan did not announce. Reading secrets and writing outside the project
are refused too. Each refused step is in the report, ready for you to run yourself. All of this needs the hooks you trusted with
`/hooks-trust`. [How a run works, and the run that asks first](./docs/guide.md#the-plan-run-no-questions-or-asking)

### You can put the files back

Before the first step of a run, LitGrok copies your project files. If you don't like the result, the last line of the report brings
them back. That line starts with `litgrok`. If your terminal does not know the word, type the rest of the line after this:

```bash
npx @litfamily/litgrok@latest start-work restore <run id>
```

What it replaces is kept in `.grok/litgrok/restored-over/`. Files such as `.env` and keys, `node_modules` and files over 5 MB are not in
the copy, so keep using Git as you do now.

### You come back without explaining it all again

Type `handoff` before you stop. Grok writes down what was built, what was checked and what is left, and tells you where the file is.
Next time, type `lit now` to see the one thing to do next, or ask Grok to read that file and carry on.

Grok can also write this note by itself when the conversation gets long. You choose at how many percent; 40 is a good start. It is off
until then, and it needs the status card and trusted hooks.
[How the automatic note works](./docs/guide.md#automatic-handoff-in-detail)

## It also does

| Type | What you get |
| --- | --- |
| `yes goal`, to a plan | The same run, with the plan's finish line set as its goal |
| `/deep-interview <idea>` | Questions until a vague idea has a clear goal |
| `/lit-brainstorm <question>` | Many options, scored and cut to a short list |
| `lit crucible` | How a plan could fail, before you run it. During a run it answers `CONTINUE`, `FIX` or `STOP` |
| `/review-work` | A review of a plan or a change, problems first. It edits nothing |
| `/litresearch` | An answer to your question, with its sources |
| `lit now detail` | Every recent session on one board |

`lit adhd` is another name for `lit now`. It ships 43 skills. [See them all, with pictures](./docs/skills.md) ·
[how each one works](./docs/guide.md#how-each-route-works) · [commands and settings](./docs/guide.md#cli-commands-and-settings)

## If you use the Tern terminal

[Tern](https://docs.stencil.so/tern/) is a terminal with a sidebar, and LitGrok can list your Grok chats there. The chat that asks stands on top with its question, and a click takes you to it. The others follow with their skill, stage and plan count.

<p align="center"><img src="./docs/assets/showcase/tern-list.webp" width="820" alt="A Tern window with three tabs, bakery, travel-blog and recipe-api, and the LitGrok list under them: 1 for you. Add a photo to the Jeju post asks Which one should come first? Add a search by ingredient has a green check. What is left? is at work, litwork, 3/6. The open bakery tab shows the prompt lit start work plans/order-page.md, Create message.test.js, Ran the new test, Created message.js, and the LitGrok card: litwork, work 3/6, next 4. Send the baker a message, tests with a check mark, ctx 19%, local-lab, git order-page." /></p>

<p align="center"><sub>Three Grok chats in Tern. The answers come from a stand-in model on the same computer.</sub></p>

The install asks once whether you want the list. You can add it later with:

```bash
npm exec --yes --package @litfamily/litgrok@latest -- litgrok tern on
```

[How the list works](./docs/guide.md#your-chats-in-the-sidebar-of-tern)

## Extensions

Slides, Word reports, Excel sheets, figures, web pages, short films and 3D scenes come from 17 extra skills in
[wjgoarxiv-skills](https://github.com/wjgoarxiv/wjgoarxiv-skills). Ask for a deck, and Grok asks once whether to install the skill.
After your yes it installs it and makes the deck.

<table>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/pid-reactor-feed.webp" width="390" alt="P&amp;ID of a reactor feed train with parts drawn as their real shapes: feed tank TK-101, pump P-101, heater E-101, stirred reactor R-101, control valves TV-201 and LV-101, relief valve PSV-101, a legend on the right and a title block at the bottom." /><br />An equipment drawing, example from the pack</td><td width="50%" valign="top"><img src="./docs/assets/showcase/deck-night.webp" width="390" alt="Contact sheet of ten dark navy slides with amber accents from a Q3 mobile banking app data review: a KPI title slide, line and bar charts, a retention cohort table, a section divider, metric definitions, an Android and iOS comparison and a Q4 release timeline." /><br />Ten slides</td></tr>
<tr><td width="50%" valign="top"><img src="./docs/assets/showcase/docx-report.webp" width="390" alt="The first three pages of a Korean Word report on the first year of a rooftop solar installation: a bold title block, a key-figure strip, section headings and ruled data tables." /><br />A Korean Word report</td><td width="50%" valign="top"><img src="./docs/assets/showcase/page.webp" width="390" alt="Landing page built by frontend-ui-ux: hero with install command, how-it-works steps, pricing tiers and FAQ, shown at phone width with no sideways scroll." /><br />A landing page</td></tr>
</table>

<p align="center"><img src="./docs/assets/showcase/3d-lab-rig.webp" width="820" alt="Photoreal render of a gas hydrate lab rig on a bench: a red gas cylinder, a syringe pump, a gas chromatograph, a view cell in a glass water bath, and a chiller on the floor joined to the bath by two black hoses." /><br />A lab rig in 3D, built from its own equipment drawing, example from the pack</p>

- **Slides, documents, sheets:** `lit-pptx`, `lit-docx`, `lit-xlsx`
- **Figures:** `lit-diagram-drawer`, `lit-schematic`, `lit-scientific-visualization`
- **Web pages, and a check of a finished one:** `frontend-ui-ux`, `visual-qa`
- **Short films and README covers:** `lit-typographic-motion`, `readme-studio`
- **3D scenes:** seven skills. Grok does not offer these when you ask, so say yes to the extra skills at the end of the install, or add
  them later as [the guide](./docs/guide.md#extensions) shows. Rendering needs Blender, which you install yourself.

## Use LitGrok in Grok Bot and Cursor

Grok Bot is a different program from Grok Build. The same skills work there, and you do not need Grok Build for it. Grok Bot and Cursor both read `.cursor-plugin/plugin.json` in this repository, and
Grok Bot's **Connect apps** finds what you add in Cursor:

1. In Cursor, open **Customize**, choose **Add Marketplace**, pick **From GitHub Repository** and paste `https://github.com/wjgoarxiv/litgrok`.
2. In the marketplace section Cursor then shows with LitGrok in it, press **Add**.
3. In Grok Bot, open **Connect apps**, find LitGrok under **Your plugins** and add it. If it is not listed yet, restart Grok Bot.

Then name the skill and the job: "litwork the to-do list". The hooks, the project rule, the status card and the runs that finish by
themselves work only in Grok Build. [What loads where](./docs/guide.md#grok-build-and-grok-bot-side-by-side)

## Limits

Some of these come from Grok Build itself.

- **`lit` is a request to Grok, and Grok can miss it.** Grok reads LitGrok's rule file on every turn and picks the skill itself; Grok
  Build gives a hook no way to do that for it. Type `/litwork <task>` when you want to be sure.
- **The guard reads commands as text.** It is a careful helper during a run. It is no sandbox, and it works only with trusted hooks.
- **You run `/compact` yourself.** No hook can start it or type for you. When Grok shortens a long conversation on its own, a run goes on
  afterwards. If you ran `/compact` in a quiet session, type `continue`.
- **Nothing runs in the background.** When you close the session, the work waits for the next one.

LitGrok needs no account of its own. Grok Build still runs the session, picks the model and holds your sign-in.

## Check, update, remove

Put one of these words after `npx @litfamily/litgrok@latest`:

| Word | What it does |
| --- | --- |
| `doctor` | Checks the install and tells you when a newer version is out |
| `install` | Updates it. If a new version changed a hook, trust the hooks again |
| `uninstall` | Takes out what LitGrok put there |

Did you install with `--user`? Add it to the last two as well. That kind of install updates itself once a day; `litgrok config autoUpdate off`
stops it. A file you edited is never overwritten or deleted: the command stops and names it.
[More on all three](./docs/guide.md#check-update-and-remove) · [when something does not work](./docs/guide.md#when-something-does-not-work)

## Learn more

| Page | What it covers |
| --- | --- |
| [Guide](./docs/guide.md) | Every install option, more screens, each command, settings, extensions, fixes for common problems |
| [All skills](./docs/skills.md) | One row and one picture per skill |
| [Reference](./docs/reference.md) | Hooks, terminal output, payload checks and where things come from |
| [Privacy](./docs/privacy.md) | What stays on your machine and what goes over the network |
| [Project rule](./.grok/rules/00-litgrok.md), [skill folders](./.grok/skills) | The files Grok reads |
| [Changelog](./CHANGELOG.md), [old npm name](./docs/reference.md#npm-package-migration) | What changed per version, and moving from `litgrok-ai` |

## LITFAMILY

The eight LitFamily products each work on their own in their own host, so install just the one you use:
[LitClaude](https://github.com/wjgoarxiv/litclaude), [LitHermes](https://github.com/wjgoarxiv/lithermes),
[LitCodex](https://github.com/wjgoarxiv/litcodex), [LitOpenCode](https://github.com/wjgoarxiv/litopencode), LitGrok,
[LitMuse](https://github.com/wjgoarxiv/litmuse), [LitGravity](https://github.com/wjgoarxiv/litgravity) and
[LitPi](https://github.com/wjgoarxiv/litpi) (for pi and oh-my-pi). The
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

To contribute, start with a small issue or pull request; the [contributing guide](./CONTRIBUTING.md) lists the checks to run first. See also [security](./SECURITY.md), the [code of conduct](./CODE_OF_CONDUCT.md) and [support](./SUPPORT.md). LitGrok is an independent project, not made by or affiliated with xAI. It is released under the [MIT license](./LICENSE); the name and logos follow the [trademark policy](./TRADEMARK.md).
