# Changelog

## 1.1.29 — 2027-01-02

- After Ctrl+C and `Stop running`, the status card and the list in Tern no longer keep saying `1 agent` or `1 helper`. Grok Build reports the end of a helper you stop in another way than one that finishes, and LitGrok did not hear it. A helper you let run on is still counted until it ends.
- For the same reason a `start-work` run no longer waits for a helper you stopped.
- In WSL the list of chats now also goes into Tern for Windows. That program draws the WSL tabs but loads only the plugins of Windows, so the list never showed there, and a chat in WSL did not learn which pane it is in. Now one yes puts it into both, and an update brings it to those who already have the list. Open a new WSL tab to see it. `litgrok tern off`, `tern status` and `uninstall` cover both places.

## 1.1.28 — 2027-01-01

- `/litgrok:lit-team` and the other skills now also run when you type `litgrok:` before the name. Grok Build knows them only as `/lit-team`, so before, the card lit up while Grok never saw the skill's text. Now LitGrok has Grok read the skill first, and `/litgrok:start-work` and `/litgrok:lit-plan` do what the short names do.
- With two chats in one folder, each status card now shows the skill of its own chat. Before, both showed the skill used last in that folder, and a new chat began with the skill of the chat before it.

## 1.1.27 — 2027-01-01

- After Ctrl+C or a declined permission, the list in Tern and the status card now say at once that the chat rests. Before, the chat counted as at work until your next prompt, and after 15 minutes the list said `no sign for 15m`.
- The card also no longer shows `WORK` after a command that LitGrok answers itself, such as `lit check-back`.

## 1.1.26 — 2027-01-01

- The list in Tern's sidebar now also shows chats in Tern's second and later windows. Their panes have long numbers, which LitGrok did not take.

## 1.1.25 — 2027-01-01

- The status card now lights for every LitGrok skill you call by name, such as `/lit-team` or `/litresearch`, and shows that skill's name. Before, only some names did.
- In a terminal that draws round ends, the one-line status row keeps the model's name and the whole word `lit-now` while `lit now` runs. Its colours made the row too long for Grok Build, so both were cut.
- While Grok works and no stage is known, the status card now says a fire word such as `KINDLING` or `BLAZING` where it said `RUNNING`, a new one every ten seconds. Stage names, `YOUR TURN`, `DONE` and `ERROR` stay. `litgrok config spinner off` brings `RUNNING` back.
- The line in the end report that puts your project back now works after an install with `npm exec`: it begins with `npm exec --yes --package @litfamily/litgrok@latest`. Before, it named a command that such an install does not put on your computer.
- If you use the Tern terminal, its sidebar can now list your Grok chats. A chat that waits for you stands first, with its question and how long it has waited, and a click leads there. The install asks once whether you want the list, and Enter means no. `litgrok tern on`, `off` and `status` do the same later.
- While the list is on, LitGrok keeps one small file for each open chat in `~/.grok/litgrok-tern`. The file goes when the chat ends, and `litgrok tern off` removes them all. Chats inside tmux, screen, Zellij or herdr are not listed.
- When open rows of a plan are marked `BLOCKED` or `IMPOSSIBLE`, the framed status card and the list in Tern now say how many, such as `18 blocked`. Before, a run that waited on you could look as if it had hardly begun. Where the card has little room it leaves the number out first, and a plan without such rows looks as before.
- The status card no longer shows `1 agent` after a helper has finished. Grok Build sends the end of a helper under another session than its start, so LitGrok never saw it. Each end now finds its own start, also with several helpers at once or one in the background.
- For the same reason a `start-work` run with a finished helper could say that lanes are still running, and stop without being marked as done. It now sees that the helper has ended.

## 1.1.24 — 2026-12-30

- The writing check now acts in Grok Build. It waited for the event under another name than the one Grok Build sends, so it let every write through. Now a write or edit that adds a drafting leftover such as `**Evidence:** checked output` to a document is refused, and Grok words it again. Text that was already in the file, code, plans and notes are left alone.
- When a command makes a Word, PowerPoint or PDF file with such a leftover, Grok now gets a note about it. A file the command only read gets none.

## 1.1.23 — 2026-12-30

- Grok Build no longer shows a `post_tool_use hook … failed` line after a command or a file change. The writing check answered in a form that Grok does not take at that point.

## 1.1.22 — 2026-12-30

- The automatic handoff no longer takes its setting from another project. When your project had no setting of its own and the shell had moved into a project that had one, that project's percent could make Grok write a handoff in yours.

## 1.1.21 — 2026-12-28

- `lit now` now sees a question the assistant closed with when it is set in bold or italics (`**Shall I push it?**`). Before, that session did not count as waiting for you. The skill check at the end of a turn lets such a question pass too.

## 1.1.20 — 2026-12-28

- `lit now` in a new session no longer names a question from days ago as the one thing to do. After a day without an answer the question moves to the "next waiting" line with its age, and its session no longer counts as another one at work. A step that waits for `lit approve` stays on top however old it is.
- The `lit now` card shows the question itself when it stands at the end of a long answer. Before, it often said only "answer its question".

## 1.1.19 — 2026-12-27

- On Windows, when a step you approved or the check that ends a run takes too long, everything it started now stops with it, also behind `npm test` or a `bash` script. Before, some of it could go on in the background.

## 1.1.18 — 2026-12-27

- On Windows, a start-work run now also reads a script it wrote when `PATH` leads to it, when it has the name of a known program (`own/npm test`), and when its path is written the way Git Bash does (`/c/work/ship`). A push or publish inside such a script used to run there. `cat /proc/self/environ` is refused there too.
- The script that makes the plan file for `lit plan` runs on Windows. It stopped at once with `ENOENT … 'C:\C:'`.
- In a project folder whose name holds a space, a `~` or a letter outside A-Z, a run no longer refuses harmless commands such as `own/make all` as outside the project.
- A start-work run now also reads a script the run wrote when its name is one that every JavaScript object has, such as `constructor` or `toString`. Before, a push or publish inside `own/constructor` could pass.
- A start-work run now also reads a script the run wrote when a `cd` before it does not last, such as `(cd src); own/ship`, and when the same command gives it a new path with `ln`, or by copying or moving its folder. Before, a push or publish inside it could pass.
- On Windows, `start-work plans/<plan>.md` starts the run. Before, a plan named that way was never found, so no run started and its guard was off. The check that ends a run now works there too, `npm test` included, and so does the status line's record of what is active.
- When the status line's record cannot be written, a `lit` prompt or a `yes` to a plan still counts.
- On Windows, a step you approved with `lit approve` or `lit approve x` now runs, in the `sh` that comes with Git for Windows. Before, it ended with "exit 127" and stayed on the list. Without Git for Windows it still stays there, and the answer says why.
- On Windows with some Node versions (seen on 22.15), a session record that is full moves aside as it should. Before, the hooks of that session stopped with `LEDGER_FILE_UNSAFE`.

## 1.1.17 — 2026-12-26

- A plan now says what a new command could overwrite or delete of yours, the program's own data file included, and its check tries that case. A plan review asks for it too.
- A work review keeps lost data at its highest level even when you, the author or the plan already knew about it. It stays listed as `known` until the code prevents it or you say to leave it.
- One word for "where are we, and what do I do?": `lit now`. `lit adhd` is now the same thing, and so are `lit rewind`, `lit 지금`, `lit 현황`, `lit 어디까지` and the plain question. In a session with work they all answer about that work; in a fresh session they all show the card over your recent sessions. `lit adhd` used to show the card everywhere; add `--here`, `--since 7d` or `--max 5` to get it from any session.
- `lit now detail` (or `lit now 자세히`) opens the board with one card per session, from any session. It is what `lit adhd detail` showed.
- `lit recap` is gone, with its journey map and session replay: type `lit now` instead of `lit recap`. `lit recap` and a status word with a task after it (`lit adhd fix the login bug`) are ordinary `lit` tasks now.
- A bare `lit adhd` answers in the language you are answered in; before, it was always Korean. `--en`, `--ko` or the words in your prompt still decide.
- An update removes the old map's file. If you edited that file yourself, the update stops and names it, as it does for every edited file.
- When the computer's clock is set back during a start-work run, the guard no longer takes a script the run has just written for an old one: from then on it reads every script the run starts, unless its text is the one from the start. Before, a `git push` inside such a script could pass.
- The restore point a run takes at its start stays when older ones carry a later time, from a clock that ran ahead and was put right. Before, with five such older ones, the new one was deleted at once and the run still said it had one.
- A run without questions no longer refuses a command only because one of its steps lists or reads something outside the project (`npm test; ls ..`). It still refuses when another step could use the names from that list, and secret files stay closed. A delete that gets its names from a here-document (`xargs rm <<E`) is now checked like any other.
- A run without questions refuses to read outside the project after a command points `PATH` at a folder the run can fill (`PATH=$PWD/bin:$PATH ls ~/notes`), since `ls` may then be the run's own program. Folders of the system, of tool installers and `node_modules/.bin` stay fine.
- In a run without questions, a script the run wrote is read before it runs when `PATH` or `hash` leads to it by name (`PATH=$PWD/bin:$PATH ship`), as it is when called by its path. A push or publish inside it stops the command.
- A script the run wrote is also read when it carries the name of a known program and is called by its path (`bin/npm test`, `bin/git status`). It used to be taken for the real program.
- A run without questions no longer stops `export PATH="/opt/homebrew/bin:$PATH"; npm test`. Setting PATH to program folders writes to none of them.
- An inline script (`python3 -c`, or a script typed after `<<`) can no longer write outside the project through a path kept in a variable, such as `p='/other/a.md'; open(p, 'w')`.
- `node $PWD/x.mjs` is read like `node ./x.mjs`: it runs when the script is harmless and stops when the script pushes or publishes.

## 1.1.16 — 2026-12-25

- `lit now` (also `lit 지금` and `lit 현황`) answers the two questions people ask most: where are we, and what do I have to do? In a session with work it gives one bold sentence, a small progress picture, what is happening now and the exact thing to do next, in about 25 lines. In a fresh session it shows the `lit adhd` card, in the language you are answered in. You never pick which. It changes nothing, answers no waiting approval, and running work goes on afterwards.
- The same question works without `lit` when it is the whole message: "현재 상황은?", "내가 뭐하면 돼?", "What's next?". Grok Build gives a prompt hook no way to add text, so the project rule and the `lit-adhd` description carry this and the model decides; the turn's first tool call repeats it. `lit now <a task>` is still an ordinary `lit` task, and `lit adhd` and `lit recap` work as before.
- A question like this no longer drops the goal question of a `lit` run that waits for your `yes`, and it is never held at the end of the turn to ask for a plan file.

## 1.1.15 — 2026-12-25

- A run without questions is stopped less often by mistake. Writing or editing text that mentions `git push` is no push, a name set to a plain value is read as that value, and a Node or Python script the run wrote is judged by the programs it starts. What was refused for a reason stays refused, and several ways around the guard that used to work are now refused too.
- A project over 500 MB or 50,000 files now gets a restore point: it leaves out the largest folders. The run names them at the start and in the report, because changes in there cannot be undone, and it refuses to delete them whole.
- `litgrok start-work restore` deletes nothing. What it replaces or removes is moved to `.grok/litgrok/restored-over/` and named. It writes only the files that differ, byte for byte, and `--exact` leaves files older than the restore point alone. Before, `--exact` could remove saved files in folders with Korean names on a Mac.
- In an asking run, a shown list of only `git push` and `git tag` steps still counts after 30 minutes when nothing they send has changed. A step whose file changed after it parked is shown once more and then runs. A held step and a plain `git fetch` or `npm view` no longer keep a finished run open.
- In an asking run, one file you name by its full path in your prompt may be read without a question. A secret file or a folder is never opened this way.

## 1.1.14 — 2026-12-23

- The skill pack now carries seven 3D scenes skills (`3d-director`, `3d-build`, `3d-lookdev`, `3d-assets`, `3d-web`, `3d-review`, `3d-plant`), 17 skills in all. The question at the end of `install` names them and still defaults to No. Someone who has the ten and never said no is asked only about the seven. Rendering 3D needs Blender, which the pack does not install.
- `install --agent` and the install prompts tell an agent to ask its user about the skill pack. No answer means No, and only an explicit yes installs it, after LitGrok itself is installed.
- `extensions install` gets the newest shelf first when the copy on this computer lacks a skill you asked for. Before, an old copy could stop the install.

## 1.1.13 — 2026-12-23

- `install` stops when the copy that runs is older than the installed LitGrok, says so and changes nothing. Before, `npx` could pick an old global copy and put it over a newer install. `--allow-downgrade` installs the older one on purpose.

## 1.1.12 — 2026-12-22

- An abandoned start-work lock is taken over by one waiting process only, so two sessions no longer write the run record at the same time.
- A step you approve with `lit approve` or `lit approve x` runs once at most: it leaves the list before it runs, and nothing runs when the run record cannot be saved. An answer that could not be saved says so.
- The one-line status row draws its context gauge without square brackets, in 16 colours, without colour and on a light background too: `ctx █▎░ 42%`.

## 1.1.11 — 2026-12-22

- A parked step that timed out on an earlier answer is held with that reason instead of running again, and the steps after it still run.
- A finished run whose `## Done when` check timed out at the stop says so once. At the next stop in the same state the run closes and asks you to run the check yourself, so it no longer stays open.

## 1.1.10 — 2026-12-21

- Round row ends are the look. `install --user --status-line` adds the icon font it needs without `--round`, a choice an earlier `--glyphs` saved is read as auto, and `--glyphs` stays accepted but saves nothing else. `LITGROK_HUD_GLYPHS=square` still turns the ends square. An offline install still succeeds and says to run `litgrok update` later.
- A user install now updates itself. Once a day, its SessionStart hook starts a detached check (`litgrok auto-update`) that adds a missing icon font and installs a newer release. The next session says what happened, once. `LITGROK_NO_AUTO_UPDATE=1`, `litgrok config autoUpdate off` and `CI` turn the check off.

## 1.1.9 — 2026-12-20

- A route word counts only as a word of its own. In a path, file name, URL or a name joined with a hyphen, underscore or dot (`lit continue .../2026-12-19-recap-readme/RESUME.md`, `lit fix docs/review-notes.md`, `lit plan.md`, `recap-oc2`) it no longer picks a route; a dot joins a name only before an ASCII letter, digit, `_` or `-`, so `lit review.고쳐줘` and `lit plan... fix` keep their route, and a slash list right after `lit` (`lit plan/review this`) keeps the first word's route, and a typed `start` or `start-work` inside a name starts no run.
- `lit adhd recap en`, `english`, `ko`, `korean`, `영어로` or `한국어로` (and `--ko`) picks the card's language instead of being read as a session id; a real session id still opens that session, alone or beside the language word. A language word counts only when nothing but language words and at most one id follows `recap`, so `lit recap english homework session` stays Korean.
- A start-work run whose plan has every row ticked, left open because the host stopped before the closing line, gives way when you start the next plan: it is recorded as finished (its `Done when` check is not run then, and the first tool call says so) and the new run starts. A run with an open row, a parked step, a helper lane at work or a failed or timed-out `Done when` check is still live and still refuses a start from another session (the same session's start replaces it); a start that names no plan, or a plan with no open row, closes nothing.
- `goal-propose.mjs --loop --check` no longer runs the named check before your `yes`, as the plan form already does. The model runs its own failing check as ordinary work, and a run whose work is already finished gets no goal question.
- The status line card counts one file edit as one tool, not two.
- `litgrok doctor` no longer shows an update receipt older than the version installed now.

## 1.1.8 — 2026-12-20

- `lit crucible` works on a plan you already have. Before the start it is a premortem: the likely causes of failure with the plan row each one hits, where the run would wait for you, and the signs that mean stop. While work is under way it answers `CONTINUE`, `FIX` or `STOP`, judged by a fresh read-only helper. With no plan it makes the planning packet as before, with several open plans it asks which one, and `lit crucible plans/<name>.md` names it. Grok Build drops the output of a prompt hook, so the skill text picks the mode.
- A start-work run mentions that check once per row, on the second nudge for a row that did not move. The `start-work` text names the two cases a hook cannot see, and `lit-plan` offers the premortem under a long plan or one that pushes, publishes, migrates or deletes.
- The install dial and the agent guide now suggest 40% as the starting point for the automatic handoff, down from 80%. It stays off until you choose, Enter on an untouched dial still changes nothing, and a saved percent still wins.

## 1.1.7 — 2026-12-20

- The ultra-brainstorm launch question launches only when your whole reply is a count or one of the offered options (`100`, `40 agents`, `300 (recommended)`). A refusal that names a number, such as `No, not 100 agents`, stops it, and any other sentence with a number in it asks again.
- Proposing a plan goal in lit-plan starts no command of your project. The check first runs after your `yes`. A plan whose rows are all ticked gets no goal offer (`<plan> has no open row`).

## 1.1.6 — 2026-12-20

- `litgrok install` asks at what context percent the automatic handoff should run, as a dial under the ground rules question: Left and Right move 5 points, Up and Down 1, a typed number sets it, `o` turns it off and Enter keeps what you see. A user install saves it as your default for every project (`litgrok-auto-handoff.json` in the Grok config home), a project install saves it for that project.
- `--auto-handoff <percent|off>` answers the question for scripts and agents on `install` and `update`. `--yes`, `--dry-run`, CI and pipes never ask and never change the setting.
- The percent is read in this order: the environment, the project file (a typed `off` there wins), your default, then off. `auto-handoff status` and `doctor` say where it comes from, and `uninstall --user` removes the default.
- After you update, Grok Build will ask you to review the hooks again. Run `/hooks-trust` and approve them: the text of the auto-handoff hook changed in this release.
- The demo film in the README is new, in English and Korean: one real request from the first word to the finished card.

## 1.1.5 — 2026-12-19

- `lit adhd recap` no longer takes its north star from a plan whose first lines say `Status: dropped` (or superseded, abandoned, cancelled), even when every row of it is ticked.
- "Running now" names the herdr agents at work in the project, so a next step that waits for another session always has a name. The Korean next step reads right after any plan title.
- The README is short now: install, first use, the real screens and the extensions, in English and Korean. The details moved to the [guide](https://github.com/wjgoarxiv/litgrok/blob/main/docs/guide.md), which opens with a list of contents. The npm page is up to date with the run that asks nothing, the extensions that install from one answer and the status card's version.
- Two sessions that start at the same moment in a new project no longer trip over the state folder that both create.

## 1.1.4 — 2026-12-19

- `lit adhd recap` now draws a journey map. The plans you finished sit on one route in date order, and the route turns dotted at what runs now and ends at the north star. Under it: what runs now, what waits on you (commits not pushed in the worktrees HANDOFF names, parked steps, a start-work run you cancelled, HANDOFF "Ask" items, a session that asked something), the distance to the north star read from the plan's own table, and one next step in a heavy frame, with a footer of what could not be read. A number appears only when a record holds it, and a north-star bar counts as passed only when the plan row it names is ticked; anything else stays unknown.
- The map follows `--lang ko|en`, fits 100 columns and turns into a vertical route below that, counts Hangul and emoji as two columns, and wears the LIT colours only on a colour terminal without `NO_COLOR` (`LITGROK_HUD_COLOR` picks the depth). `--glyphs ascii`, or a non-UTF-8 locale, swaps every glyph for ASCII of the same width. `--format md` draws the same five sections as markdown for a chat reply, and the skill tells the model to print it exactly as drawn. `lit adhd recap <session>` still draws that session's cards, and `lit recap` still opens the map with its moved note.
- A plan whose first lines say `Status: dropped` (or abandoned, superseded, cancelled) is no longer open work: it leaves the roadmap count and the stale list. A `Summary-ko:` line in a plan names it in the Korean recap, and the plan scaffold mentions the line. A `` `v<version>` `` in a plan row's inline code no longer makes the plan look like an unfilled scaffold. Emoji such as ⏳ and ✅ count as two columns in every lit-adhd view, as terminals draw them.
- The card's brand pill now shows the installed version (`🔥 LIT v1.1.4`); a narrow row, or a line near Grok's 1024-character cut, gives the version up before anything else, and a source run with no install manifest keeps `🔥 LIT`.
- A reply that starts with `WAITING-ON-USER:` while a plan row is `BLOCKED:` or a step is parked now ends the start-work continuation with the wrap-up, instead of being nudged to carry on.
- A plan question whose `yes` was refused because another session's run was open now survives the `lit cancel` that ends that run, so the same `yes` starts the plan afterwards.
- After you update to 1.1.4, Grok Build will ask you to review the hooks again. Run `/hooks-trust` and approve them: the text of the card, goal and start-work hooks changed in this release, and Grok Build asks for a new review whenever a hook's text changes. Nothing else is needed.

## 1.1.3 — 2026-12-19

- Extensions install from one y/N answer. In a Grok Build session, a request for a moved skill that is not installed now gets one yes/no question in your language (default No) instead of a command to copy; on a yes the agent runs `litgrok extensions install <skill> --yes` itself and carries on from the installed skill. The question says LitGrok installs with `--trust`, so Grok Build trusts the extension's code, and a same-name skill of yours is never deleted.
- In a terminal, `litgrok extensions install`, `update` and `remove` print their plan and ask `Install now? [y/N]` (`Update now?`, `Remove now?`); Enter is No. `--yes`, `--dry-run`, CI and runs without a terminal never wait.
- At the end of `litgrok install` and `litgrok update` in a terminal, one `[y/N]` offers every extension you do not have yet instead of listing commands. A No (or Enter) is remembered in `~/.grok/litgrok-extensions-offer.json`, so the next update does not ask; LitGrok's own `--yes` is not consent, and a run without a terminal prints one line. A failed install shows the real error and is never reported as installed. The manual lines stay in each note and in the docs.
- After you update to 1.1.3, Grok Build will ask you to review the hooks again. Run `/hooks-trust` and approve them: the text of the skill-plan hook changed in this release (it now asks the yes/no question for a skill that is not installed), and Grok Build asks for a new review whenever a hook's text changes. Nothing else is needed.

## 1.1.2 — 2026-12-18

- A `start-work` run no longer treats a tracked script as written by the run when git already held its exact text before the run began, so a worktree checked out during a run no longer blocks its own scripts. An edited or untracked script is still stopped.
- `git add <folder>` on the charter branch is now checked file by file, and it is refused when the folder holds a credential file.
- A `BLOCKED:` or `IMPOSSIBLE:` note after a finished sentence, or after `- `, under a plan row now marks the row in the run, the HUD and the compaction note.

## 1.1.1 — 2026-12-17

- With `lit-handoff auto on <N>`, the HUD's ctx percent and gauge now follow your handoff percent: yellow from N-10 and red from N, on the card, the one-line row and the light-background figures line. With automatic handoff off, the 70% and 90% bands stay as before. The `⚠ ctx` warning text and the handoff badge are unchanged.
- On a narrow row the handoff badge still gives way before ctx, so the context readout is the last thing to go.

## 1.1.0 — 2026-12-16

LitGrok 1.1.0 lets a plan run finish with nobody at the keyboard, hands the model the key steps of the skills a `lit` prompt needs, and adds the commands and card details that go with them. A prompt without `lit` stays an ordinary Grok Build turn.

### A plan run that asks nothing

- A `start-work` run is zero-touch by default. Before the first step it records the project in a private snapshot store, then runs every local call. It refuses only a push, tag, publish, version bump or release, a commit the plan never named, git calls that destroy history, secrets and settings, writes into `.git`, the run state or outside the project, a download piped into a shell, and `sudo`. A refusal is never parked. It is listed in `run.json` (`skippedSteps`) and in one end report, and a run with nothing left to do ends by itself with no answer word.
- The restore point: `litgrok start-work restore <run id>` puts the files back as they were when the run began, and `--exact` also removes the files made since. The snapshot leaves out `.env` and key files, `node_modules`, files over 5 MB and folders with their own git repository, and keeps the last five runs.
- The switch: `litgrok start-work autonomy ask` (or `litgrok config autonomy ask`) keeps the earlier asking run, with its parked steps and answer words, and `zero-touch` brings the default back. With no Git, a project over 500 MB or 50,000 files, or a failed snapshot, a run falls back to `ask` and says so once.
- A plan's `Scope roots:` line now opens its outside folder for the actions it names, and a `Run charter:` commit is checked for every commit of a call, also after a `cd`, a rebase or a branch switch in the same call.
- The run guard sees a forbidden command behind `env`, `nice`, `eval` or a full path. It refuses commands that print credentials or the environment (`git credential`, `git var -l`, `gh auth token`, `printenv`) in both modes, and `lit approve x` never runs one.
- A `## Done when` check LitGrok cannot run is handed to the model once, and the run then closes saying it was not run. Rows carry `BLOCKED:` when you can unblock them and `IMPOSSIBLE:` when nobody can.
- `pause`, `stop here`, `잠깐` or `멈춰` as the whole prompt pauses a running plan, and a typed `start-work` on that plan resumes it. `lit clear` empties the parked list without refusing anything. `lit cancel` and `lit 취소` end the project's run from any session. A `start-work` with no plan name starts the only open plan, and lists the plans when there are several. A state lock left by a crashed session clears itself.
- Another session may watch a live run but not change it. A run whose owner ended or sat idle for two hours can be taken over by typing its start route.
- The guard now refuses a call within about two seconds when another hook holds the run state. Before, it waited up to 15 seconds, Grok Build stopped the hook at 5, and the call ran unchecked. A refusal opens with "Not a crash", so the host's error label does not read as a failure.
- `go` answers a plan's approval question like `yes`, and it now works for two hours instead of thirty minutes. `go` with no plan waiting names the plan to type. The host's own `/goal` is armed only on `yes goal` or a `goal: native` line.
- `lit check-back` reports where a run stands without starting a model turn. `litgrok start-work lane-finalize` closes a helper whose stop never arrived. A parked step shows on the card as `YOUR TURN · 2 parked · lit approve`.
- Automatic handoff no longer stalls a `start-work` run or lit goal. With one going, the directive asks for the handoff and then the current row, and the first turn end after the compaction resumes the run once. A Grok Build hook cannot start a compaction or type a prompt, so after a `/compact` on an idle session you type `continue`; `litgrok auto-handoff status` and `litgrok doctor` (`COMPACTION:`) say so.

### Skills and helpers

- A `lit` prompt gets the key steps of the skills that fit, and the model names its choice before its first file change (`Skills: debugging use`). Seven skills carry them: `debugging`, `refactor`, `structural-search`, `litresearch`, `lit-humanizer`, `lit-crucible` and `review-work`. `lit +debug`, `lit +refactor` and `lit +viz +ui <task>` choose skills by hand, with one name or several, and a plan holds up to eight beside the lead.
- Helpers follow a ladder picked from your words: `single`, `explore`, `parallel`, `fan-out` and `review`. A risky task gets a fresh reviewer whose brief carries a limit of about five minutes. `litgrok why "<prompt>"` shows the rung, the skill plan and the rule behind them.
- Without `lit`, LitGrok stays quiet: a prompt gets nothing added. The rule carries no skill catalog line any more, and only a diagram, data figure, equipment drawing or film request offers its skill with the turn's first tool call, beside "none". A skill that is not installed gets its install line and a `SKIP` line instead of an unexplained hold.
- A `lit` run no longer writes a check script just to have a goal, and a read-only request gets no goal question. When a check cannot become a goal, the refusal names commands that can and says to go on without one. `yes` arms a goal only after its question was shown.
- Words that refuse a deliverable ("PPT 말고 보고서로") no longer plan the refused skill, a `lit` prompt that only lists words such as `search, sort, filter` no longer gets the parallel route, and `lit-docx` stays off code tasks. The turn-end skill check no longer asks for a skill whose core the plan note already delivered. An old skill name typed first (`hyperplan`, `lit-korean` and the rest) loads its new skill and prints one deprecation note.
- The reply to a `lit` prompt opens with one `LIT IGNITED · <route>` line naming the workflow that took it.

### Memory and quality

- The note saved before a compaction names the right current row of the run's own plan, skips `BLOCKED:` rows and names a fresh `HANDOFF.md` first. A helper's compaction no longer counts as the main session's. `lit-handoff auto on <percent>` turns on automatic handoff from the prompt.
- Quality gates for a `lit` turn: `receiptGate` (off, shadow, enforce) compares code edits with passing checks, `verifyNudge` asks once for a check after a code edit, a turn that edits a browser file waits for an interface probe or an `Interface limitation:` line, and the next tool call lists new whole-line comments. A planning turn that ends on a question is no longer held for a missing plan file.
- `litgoal` keeps a ledger of goals, evidence, checkpoints and steering. Its Stop hook sends the model back while criteria are open (at most 8 times or 30 minutes), `unknown` records open questions with a probe, evidence that went stale is reopened, and `native-worker` prints or starts a separate `grok -p` worker.
- The prose guard no longer denies an edit for wording that was already in your text. The `debugging` skill's cleanup ends only the processes and deletes only the files its journal lists, and no longer tells the model to run `git checkout <file>`, which also drops your own edits.
- The `litgrok-native-flow-reviewer` agent reviews the flow of Korean prose, as `lit-humanizer` says. `litgrok-polish-orchestrator` works from the findings the parent session hands it, since a Grok Build subagent cannot start other agents. The `lit-handoff` mode table shows its `blocked` row again.

### Commands, install and screen

- New commands: `litgrok config` lists and changes every setting (`autonomy`, `receiptGate`, `verifyNudge`, `mark`, `agentFile`, `attribution`, `notify`, `glyphs`, `motion`, `look`, `club`, `band`, `autoUpdate`, `permissionMode`), and `litgrok sessions`, `evidence`, `prune`, `style`, `invite`, `public-read`, `wikify`, `workflow-check`, `workflow-stage`, `litgoal`, `update`, `path`, `run`, `start-work-next` and `extensions prune-versions` each do one small job. [The guide](docs/guide.md#cli-commands-and-settings) lists them all.
- The installer records a permission mode (`--permission-mode safe`, `balanced` or `yolo`), exits 64 on a mistyped `--dry-run=`, stops with `INSTALL_OWNERSHIP_CONFLICT:` and a remedy when a file you edited is in the way, and `litgrok doctor` prints `OFFICIAL_BUILD:` with a warning for a renamed copy.
- 43 skill folders ship, and `lit-loop`, `lit-recap`, `lit-rewind`, `review-plan`, `init-deep`, `lit-korean` and `korean-ai-slop-remover` answer by typed name. Grok Build gives a slash only to a skill folder.
- The status pill takes the Tokyo Night gradient with tone-on-tone letters. Cards carry no version and skill chips no bolt, and the installer palette moves to Tokyo Night as well. A 256-colour terminal gets the framed card; 16 colours and a light background get plain rows.
- The card shows parked and waiting rows, `quiet for 12m` for a helper silent for ten minutes or more, `restart to <version>` when the installed copy is newer than the loaded one, `finished` after a long turn when `notify` is `finish`, the handoff percent, and a turn's token weight and cache rate when Grok sends them. Saved `motion` applies when `LITGROK_HUD_MOTION` is unset.
- The `start-work` run guard reads a shell call by what it does. Quoted dollar text, reader globs, flat reader loops, a `cd` joined by `&&` and new-path `touch`, `mkdir`, `cp` and `mv` inside the grants run without asking, and the run logs each one. Project checks and scripts (`pytest`, `npm --prefix`, nested scripts) run themselves instead of being handed to you.
- `go`, `lit approve`, `lit deny` and `lit cancel` do what they say, and `lit approve` with no run open starts nothing.
- The project rule and the skill references are lighter. The rule keeps every clause the router and the hooks depend on, and a preservation test fails if one goes missing.
- The README, guide and reference, in English and Korean, describe the zero-touch run, the restore point, the helper ladder and the new commands as they work now. LitGrok has no separate small edition for an app: the skills-only manifest for Grok Bot and Cursor is the one other way in.

## 1.0.56 — 2026-12-13

- lit-xlsx joins the LitFamily extensions as a same-name note behind a new `sheets` family. A request for an Excel workbook, `/lit-xlsx`, `lit +xlsx` or a bare `lit` spreadsheet request (spreadsheet, workbook, Excel, 엑셀, 스프레드시트, 예산표, 재무모델) now reaches the note and gives the install line (`grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-xlsx" --trust`); `litgrok extensions install lit-xlsx` and `--family sheets` install it. A bare `xlsx` file name alone does not route.

## 1.0.55 — 2026-12-04

## 1.0.54 — 2026-12-04

## 1.0.53 — 2026-12-03

- `litgrok --version` (and `-v`) now prints `litgrok <version>` and exits 0. Before, the flag fell through to the usage text and exit 1.
- The lit-run goal question is told to the model as "show it once, and do not repeat it in the closing reply", in the hook's notice and in the `litwork` skill. Before, a one-shot run could show the same question twice.
- During a `start-work` run the park reply now numbers the step (`step #N`) and asks for `BLOCKED: step #N: <reason>` under the row the step really served. `lit skip-row` drops a step named that way even when it was filed under the first open row, and the run nudges once when a row is ticked while a step is still parked under it.

- The opt-in status-line command (`install --user --status-line`) resolves each folder with one native `realpath` call instead of one `lstat` per path level, so each refresh of the line makes far fewer file-system calls (the saving is largest on slow disks such as WSL `/mnt/c`). What the line shows does not change.

## 1.0.52 — 2026-12-02

- During a `start-work` run, the plan helpers of a user install (`litgrok install --user`) now run: `scaffold-plan.mjs`, `goal-propose.mjs` and `validate-plan.mjs` of `lit-plan` and `check-lanes.mjs` of `review-work`, each by its exact path under `~/.grok/skills/<skill>/scripts/`. Before, the run guard refused them for naming the `~/.grok` host folder, so a user install stalled at the helper that `review-work` and `lit-plan` ask for. A copy of the same file elsewhere still parks, a skill folder that is a link out of the install is still refused, and a write flag or an argument into the host folder still stops. A project install already ran them. The hook registrations did not change.

## 1.0.51 — 2026-12-02

- A `start-work` plan row that needs a push, tag, publish or bump is now called, not skipped or marked `BLOCKED:` in advance. The run guard parks the call with its exact command and folder, the inbox lists it, and `lit approve x` runs it. The `start-work` skill, the project rule and its ground-rule line now say the same thing.
- During a `start-work` run a plain read is no longer parked because it discards errors with `2>/dev/null` or `2>&1`, or because reads are joined with `&&`, `||`, `;` or `|`. Every part must still be a plain read; a write, a program, a redirect to a file or a push still parks, and so does a reader that takes its file list from elsewhere (`file -f`, `find -files0-from`).
- `litgrok doctor` ends with a `HOOKS:` line: project hooks run only in a trusted Git project root (`/hooks-trust`), LitGrok cannot read Grok Build's trust record, and a release that changes a hook needs a new review. Before, only `install` said so.
- A prompt without `lit` that asks for a diagram, a data figure, an equipment drawing or a film now gets a skill suggestion with the turn's first tool call, with a "none" choice, and the ledger keeps one `skill-suggest` record of it. Grok Build drops the prompt hook's own output, so the first tool call carries it. Code work that only names a chart or a diagram, and a question such as "what is a flowchart" or "explain how the graph is built", offers nothing.
- For maintainers: `scripts/qa-host.mjs` (not packed) stops a scenario as BLOCKED when a failed model turn shows a sign-in or payment text, fails one whose turn printed no reply, checks that a typed prompt left the input box, refuses a live run whose installed LitGrok is not the checkout or whose `--work` folder is a home, a `.grok` folder or the checkout, judges the push scenario from the call the model made with no command named in the prompt, and gains a `lit-loop-notest` scenario.
- The `litwork` skill no longer ends a one-shot run on the goal question: after the failing check the model shows the question and goes on with the work, so the run still does the task.

## 1.0.50 — 2026-12-01

- `litgrok doctor` and `litgrok ground status` now say why the section is missing. `GROUND: off <path>` and `GROUND: absent <path>` are followed by a short reason in brackets: you left it out, or it was never added. The start of the line is the same as before.
- After a context compaction, the saved handoff is now handed to the model exactly once even when two tool calls start at the same moment. Before, both could claim it on macOS and the reload could arrive twice.
- `lit-humanizer` no longer skips a project just because it lives under a folder named `plans` or a dot folder (such as a scratch folder). The check for internal paths now starts at the project root, found by its `.git`, and looks only below it. Files inside the project's own `plans`, `evidence` and similar folders are still skipped.
- For maintainers: the release-command scan in CI fails when a folder it scans is missing or empty. The QA driver waits for a killed process group to be reaped before it judges it. Neither is packed.

## 1.0.49 — 2026-12-01

- The status card now draws in 256 colours on a terminal that only does 256 colours. It is the same card, with the same frame, sun, `LIT` badge and bars, in the nearest 256-colour values. Before, 256 colours (chosen with `LITGROK_HUD_COLOR=256`) drew plain rows without the frame. A terminal that announces truecolor still gets truecolor, and a terminal LitGrok cannot read keeps the truecolor card as before.
- The installer's own cards follow the terminal the same way: 24-bit colour only where the terminal announces it, 256-colour or 16-colour values elsewhere.
- `litgrok install --user --status-line` now remembers what your terminal told it, in `~/.grok/litgrok-hud.json`. It writes `truecolor` when the terminal announces it, and `256` only when `TERM` names 256 colours, nothing says more, you are at an interactive terminal, and the shell is not SSH, tmux or screen (their silence proves nothing). A plain `install --user` upgrade never writes or overwrites it, and the install prints a `HUD:` line whenever a depth was recorded or kept. `uninstall --user` removes the record.
- You can choose the colour yourself with `LITGROK_HUD_COLOR`: `24` (or `truecolor`), `256`, `16` or `0`; `NO_COLOR` still turns colour off. A value LitGrok does not know changes nothing.
- On Apple Terminal, whose default profile is light and 256-only and which names no background, a recorded 256 keeps the plain rows. Set `LITGROK_HUD_COLOR=256` or a dark `COLORFGBG` such as `15;0` to get the card; `litgrok doctor` says so in its `HUD:` line.
- Under 35 columns the status command draws one compact row with one `LIT` badge and the running skill's name clipped with an ellipsis, never wider than the terminal. The plain rows (16 colours, no colour, `ascii` glyphs, a light background) no longer draw the badge twice.
- `litgrok doctor` ends with `STATUS_LINE:` (whether your `~/.grok/config.toml` runs the status command, which is the only way Grok Build draws the row and card) and `HUD:` (the depth and size the card gets in this shell, and why). Every install prints the `STATUS_LINE:` line too.
- For maintainers: `scripts/qa-host.mjs` is a real-host QA driver for Grok Build with no-host HUD captures, redacted artifacts and a rejudge mode. It is not packed.

## 1.0.48 — 2026-11-29

- The lit-plan approval question offers the goal as a second answer: `Approve plan and start work? (yes / yes goal / edit / no)`, with the `/goal` line under it. `yes` starts `start-work` on the plan with no goal, and `yes goal` starts it and arms the finish line. Before, every `yes` armed the goal, and the only way to start without one was to delete the plan's `## Done when` block.
- During a `start-work` run more plain reads run at once: `git grep` with a short list of flags, a read after `git -C <folder>` inside the project, `ps` without the flags that print the environment (it still shows other processes' command lines, which can carry a token), the GitHub reads `gh api` (GET), `gh pr list|view` and `gh run view`, and a glob as the value of `grep --include=` or `rg --glob=`. A `..` after a link, in a read's path or a `git -C` folder, is checked where the OS lands, past the link.
- A `Run charter:` line can name a repository outside the project. The run commits named files there on that branch, also through `git -C <repo> add|commit`; `commit -a` there parks, since it would take changes nobody named. The start note warns once when that folder is not a Git root on that branch.
- The wrap-up list numbers only the steps an answer can run, local `[B]` before outward `[X]`, eight per tier at most, in the order the answer runs them. Held steps are one counted line, a step names its folder only when it is not the project root, and the answer's outcome opens with how many listed steps ran and why each other one did not. A closing line names three set-aside steps at most and leaves the rest in the run ledger.
- Every guard refusal and park reason opens with the line `Not a crash: LitGrok's start-work guard stopped this call on purpose.`, so a stopped call does not read like a broken tool.
- Another agent's message relayed into the session starts nothing, and `lit-plan` inside a sentence no longer marks a planning turn.
- lit-plan says who runs each row. A plan that hands rows to a `spawn_subagent` child, a `workflow` run, `lit-team` or a herdr pane carries a dependency matrix and an `## Orchestration` section of seven parts, and `scaffold-plan.mjs --check` names each missing part; a plan the main session runs alone keeps `Orchestration: single lane`. An older plan that hands no row off passes as before; one with an `## Orchestration` heading, or a Parallelization line that names a subagent, a workflow, lit-team or herdr, is now checked and fails when its tables use other column names.
- Plan review audits that orchestration and can answer `ITERATE` with the text that closes a gap. Work review checks that a run followed its plan from files. `review-plan <plan>`, `lit plan review` and `lit 계획 리뷰` open plan review, and lit-plan offers `review-plan plans/<slug>.md` on the line above its question.
- A `lit` prompt plans `litwork` plus every skill that fits, up to eight beside it with each cut named. Grok Build drops what an allowing prompt hook prints, so the plan reaches the model through the project rule, the first tool call's context and one `Stop` check that blocks once while a planned skill was neither loaded nor skipped with `SKIP <id>: <reason>`. A moved skill counts only when its installed extension's copy is read, and a skill read earlier in the session counts too. A planning or read-only lead (`lit plan`, `lit start`, `lit review` and the like) plans alone, a `lit …` prompt that continues a running stage does not ask for `litwork` again, and a document or figure word plans its skill only beside a verb that makes, writes or draws one. The check sees a `SKIP` line, and a reply that ends on a question, only if Grok Build passes the reply text to the hook; otherwise it blocks once and then passes, and only an `ask_user_question` call counts as a question.
- The context gauge moves at every percent: the cell being filled steps through its partial glyphs in five shades. Without colour or in ASCII the printed percent carries the exact value.
- The status card keeps the count of running subagents after the turn ends, until the last one stops.
- A new session opens with the sunset LIT mark at its small size. A hook's output is a pipe, so it is drawn without colour.

## 1.0.47 — 2026-11-27

- `start-work` can finish a run with nobody at the keyboard. A typed `start-work` or the approval `yes` starts a run. The `Stop` hook keeps the turn going while a plan row is open (at most twice per unchanged plan state, then one wrap-up list) and closes the run once every row is ticked and the plan's `## Done when` check passes. The `PreToolUse` hook, now also the run's shell guard, parks a call it will not run now with its exact command and folder instead of stopping the run; Grok Build 1.0.13 was probed to honour that deny. The `UserPromptSubmit` hook applies `lit approve`, `lit approve x` (only as the exact whole prompt), `lit deny`, `lit skip-row [N]`, `lit pause` and `lit resume`, and the next tool call or turn end tells the model what happened. A `Run charter: commit on <branch> in <repo>` plan line lets the run commit named files on that branch. No hook registration was added; the `Stop` and `UserPromptSubmit` timeouts rise to 120 s to cover the check and the replay.
- The `/goal` line the approval question offers now ends itself: its condition adds ", or the latest reply starts with WAITING-ON-USER:, or after 30 turns". Grok Build takes `/goal` only from the user, so LitGrok still never sets it.
- The rule file gains a short start-work section and one line listing skills that often fit a prompt without `lit`. Grok Build drops the stdout of an allowing `UserPromptSubmit` hook, so a per-prompt suggestion cannot reach the model; this static line is the Grok Build form.

## 1.0.46 — 2026-11-26

- `litgrok install --agent` prints the install steps for a coding agent and writes nothing. Help, the first card and a run without a person at the terminal point to it; the guide names the full `auto-handoff on <percent>` command.
- `install --glyphs round|square` saves the ends in `~/.grok/litgrok-hud.json`, where later installs and SSH sessions keep it; `--glyphs auto` takes it back, and `LITGROK_HUD_GLYPHS=auto` passes over it.
- Every install and `litgrok doctor` end with one `ROUND_ENDS:` line: `shown`, `ready`, `check` or `square`, with the reason and one fix.
- A preview's last line says nothing was installed. `NO_COLOR` with `--yes` only takes the colour away.

## 1.0.45 — 2026-11-25

- The status row is now one framed card, in a truecolor terminal on a dark background. The title stands on the top edge with a single flame `🔥 LIT` pill, the skill and its time, the tool calls, the subagents and the turn's state (`WORK ●`, `YOUR TURN`, `DONE ✓`, `ERROR ✗`, `IDLE ○`); inside are the stage map with the tool in flight, the task with a gauge and the next step, and the skill as a pill with the last test verdict and any warning; the bottom edge carries the context gauge, the model, the cost, the branch and the version. The frame runs from pink through violet to orange, and its colour says the state. While work is on the card always takes Grok's five lines, so the row does not jump; with no workflow it is four lines under a two-row sun. The three-row sun stands wherever the words leave room. A short terminal gets a shorter card with a closed frame, and a row under 35 cells keeps the earlier unframed rows.
- One rule decides every round end, on the status row and in the installer: pills, gauges, chips and buttons are all round, or all square, never mixed. `LITGROK_HUD_GLYPHS=round` (or `nerd`) says round, `basic` or `ascii` says square. Without it they are round in Windows Terminal, the VS Code terminal, WezTerm, Ghostty and kitty, square over SSH, and otherwise round when a font file on this machine is named like a Nerd Font. Only file names are read, at most 4,000, no font is opened, and the status row remembers the answer for a day in its temporary folder.
- Fixed: a row wider than 200 cells could spend Grok's 1,024 characters a line on colours, and a name with zero-width or combining characters could push the right edge out of line.
- The installer's cards follow the same look: the mark centred over the cards, a step pill on the border (`LIT 1/1`), round or square buttons with one filled chip, one blank row between blocks and every value in one column. The steps are one card that folds to `✓ Install steps  4 of 4 checked`; a step that stops leaves the card on screen above a red `INSTALL STOPPED` card. Warnings are counted in the folded row and printed in full under it. The closing card now says where a status line or a finish notice was configured, or that an existing setting of yours was left alone, paths in it start with `~`, and the extension commands stand whole on lines of their own.
- Unchanged: the question, its default and what it stores; `NO_COLOR`, 256 and 16 colours, ASCII and light-background rows of the status line, apart from chips and gauges that now share one kind of end; and, byte for byte, the installer's output in a pipe, in `CI`, with `--yes`, in a preview, with `TERM=dumb` or with a preset `LITGROK_GROUND`.
- The README cover is redrawn with the framed card round the whole screen, and the README demo with the new card.
- The guide's status-row and installer pictures and the automatic-handoff session picture are redrawn from the new output.

## 1.0.44 — 2026-11-25

- The README cover is a new loop: a terminal in the sunset look with a short conversation, a pixel LITFAMILY wordmark, a striped half-sunk sun and the status lines, in place of the seven robot panels. The still for reduced motion is its first frame; both files are smaller.
- The README demo is a new silent loop of one request on the status card (task bar, tests verdict, review lanes, the finish, the sunset), with a Korean copy for the Korean page; the Grok Build screen around the status line is redrawn.
- The installer asks and reports in cards when a person runs it at a terminal. The ground-rules question of `install --user` is a bordered card with one sentence on what it does and what No means, and two buttons with the default filled and named: `y` or `n` answers at once, the arrow keys or Tab switch, Enter takes the filled button, Esc never answers, and Ctrl+C stops with nothing written. The answered card folds into one row, each finished step is one row, and a closing card says what was installed, what stays with Grok Build and what to do next. A refused file closes with a red card, with every refused path still printed in full. The question, its default and what it stores are unchanged.
- Pipes, `CI`, `--yes`, previews, `TERM=dumb`, a preset `LITGROK_GROUND` and windows under 40 columns or 12 rows keep the earlier output byte for byte. Colour steps down to 256 and 16 colours, and a non-UTF-8 locale gets ASCII borders.
- Fixed: after the ground-rules question, `install --user` finished but never returned to the shell until Ctrl+C. The installer now lets go of the terminal, at the plain prompt as well.
- The guide shows the question card and the new closing card in both languages.

## 1.0.43 — 2026-11-25

- The status line has a sunset. In truecolor, a half-sunk sun in gold, orange and pink stands in the part of the rows no text uses, with stars above it and a sea of `~ - .` that runs outward from it. While a turn runs it moves in steps, one at each redraw (about every 300 ms), by colour and by ASCII marks only: light ripples over the sun, the stars twinkle, and every nine seconds a shooting star crosses. Between turns it stands still and faded. It never covers a word, changes no row, word or width, and adds no line: the card's last three rows carry it, and the single row between workflows gets a small sun on the horizon. Where it has no room it gets smaller or stays away, and the twenty seconds after a finished turn belong to `✓ complete`. `lit-adhd` gives the sun its rewind colours and `YOUR TURN` an amber one.
- With it, in truecolor: the `🔥 LIT` chip runs from orange to pink, the current-stage chip from violet to LitGrok's orange, and the bar down the card's left edge from pink through violet to orange. The context gauge takes round ends in place of its brackets, in the same cells, with `LITGROK_HUD_GLYPHS=nerd` and in Windows Terminal and the VS Code terminal, which draw them without a font.
- `NO_COLOR`, `LITGROK_HUD_COLOR=0`, `256` or `16`, `LITGROK_HUD_GLYPHS=ascii` and a terminal that reports a light background through `COLORFGBG` keep the rows exactly as they were. `LITGROK_HUD_MOTION=off` or `subtle` holds the scene still. Grok does not tell a status command its theme, so on a light theme in a terminal that sets no `COLORFGBG`, use `LITGROK_HUD_COLOR=256`.
- The guide's status-row picture and the automatic-handoff session picture are redrawn from the new output.

## 1.0.42 — 2026-11-24

- Both READMEs, the npm READMEs and the guide now explain the 1.0.41 changes: a request that ends with `lit`, `litwork` or `lit-loop` gets the goal question with the words before it, while the project rule still picks the skill from a leading `lit`; `install`, `uninstall` and `--help` open with the synthwave LIT mark, with the single line `LIT · grok build` on narrow terminals, without block glyphs, or in a pipe or log; and the status line's mark is a pill in truecolor.
- Correction to 1.0.41: `doctor` does not print the synthwave LIT mark; `install`, `uninstall` and `--help` do.

## 1.0.41 — 2026-11-24

- `install`, `uninstall`, `doctor` and `--help` now open with the synthwave LIT mark in LitGrok's lilac-to-violet chrome, sized to the terminal width, with the single line `LIT · grok build` on narrow terminals, without colour support, or when stdout is not a terminal. In truecolor the status line's `[🔥LIT v…]` mark becomes a gradient pill of the same width; other colour depths keep the bracketed mark.
- A request that ends with the activation word, such as `로그인 버튼 고쳐줘 lit` or `fix the login redirect litwork`, now gets the lit-loop goal question, with the words before `lit` as the objective. `lit-loop` as the first or last word now starts a run like `litwork`, so `lit-loop <task>` and `<task> lit-loop` also get the question. A bare `lit`, or `lit` with only punctuation after it (`lit.`, `lit!`), still asks nothing, and a mention inside a sentence (`what does lit-loop do?`) is still no route. The hook registrations did not change, so no new `/hooks-trust` is needed.

## 1.0.40 — 2026-11-22

- Each goal question now comes with a short answer guide under it, so a first-time user knows what to type. The plan question (`Approve plan, start work and set goal`), the plain start question (`Approve plan and start work?`) and the `lit` loop question (`Set goal for this lit-loop`) each print a small table of the answers they take and what each one does, with the goal line itself shown in a code span where there is one, ending with `Type the word alone.` The model shows the guide in your language and keeps the answer words (`yes`, `edit`, `no`) in English, since only those exact words count. `goal-propose.mjs` prints the guide under its line, and the first tool call of a `lit` loop turn carries it with the question. The `(yes / … / no)` choices in each question and the rows of its guide come from one list, so they always match. The hook registrations did not change, so no new `/hooks-trust` is needed.
- Both READMEs and the npm README now open with a plain one-line pitch and the problem it solves, then a "Two ways to use it" section: the easy way, a request that starts with `lit` (or the same task as `/litwork`, when you want to be sure which skill runs), and the full workflow, one skill per step from exploring and clarifying through planning, building, review and handoff. They also say why Grok Build starts `lit` from the project rule rather than from a prompt hook.

## 1.0.39 — 2026-11-21

- A `lit <objective>` run with no plan can now get a goal question too. On its first activation (not a repeat), in a project with a test command (`npm test` from `package.json`, `pytest`, `cargo test`, `go test ./...`) and no goal owned or waiting, the prompt hook records one question without running any test: `Set goal for this lit-loop: /goal <condition>? (yes / no)`, where the condition is `` `<check>` exits 0 and this is done: <objective> [lit:<id>] ``. Grok Build drops what a prompt hook prints, so the first tool call of the turn carries the exact line to the model as `additionalContext` (the `Stop` hook does it for a turn with no tool call), and the `litwork` skill tells the model to show it as written; that is advisory. Only the exact reply `yes` arms the same `goal/owner.json` record a plan's `yes` arms, with no start-work and no turn-end check, and hands you the `/goal` line to paste, since Grok Build takes `/goal` from you alone. `no`, `edit` or any other prompt drops the question. With no test command, `litwork` points the model at `goal-propose.mjs --loop --check "<check>" <objective>` after its failing check; the script refuses with `No goal set: <reason>` and records nothing when the check already passes, cannot run or is not an allowlisted test command. The hook registrations did not change, so no new `/hooks-trust` is needed.

## 1.0.38 — 2026-11-18

- `lit adhd` now answers in a six-line card instead of a board: what finished and what started waiting since you last looked, the one thing to do now with the exact text to type, why and what happens if you leave it, what waits after it, and how many sessions it could read. The step comes from a fixed order of checks (a parked approval, a session waiting on your answer, your own unfinished frame, and so on), counts as done only what a ticked plan or a commit proves, and never offers a push or a release except as a question in the queue. When some sessions could not be read it says so and holds back the all-clear. `lit adhd detail` (or `자세히`) still shows the full board. The card remembers what it last showed in `.grok/litgrok/adhd/cursor.json`, so the next one starts from what changed.
- `lit adhd` speaks Korean unless you ask for English: add `--en`, or say "in English" or 영어로. The collector itself defaults to Korean, so an English-looking prompt alone no longer switches the card to English.
- The `lit adhd` card counts only work in this repository: a herdr agent counts when its folder sits inside one of the repository's worktrees, so another project's lanes no longer make the card say "wait". The session drawing the card now knows itself from Grok Build's `GROK_SESSION_ID`, so it is never counted as another session at work.
- A start-work run now records the exact plan it runs. `/start-work plans/<name>.md`, `lit start plans/<name>.md` and a `yes` at plan approval keep that path on the session's workflow row, and the status row reads progress from it, so a finished plan reads finished even while a newer plan is open. An older row without a path still shows the newest plan. Another session's run whose plan is fully ticked no longer blocks a new start.
- lit-recap is gone; its job is the recap view of lit-adhd. `lit adhd recap [session]` replays the recent sessions, or one of them, from the same records as the card. `lit recap` and `litrecap` still open it, with `lit-recap moved into lit-adhd (lit adhd recap).` as the first line of the output, printed by the collector itself. Reinstall with `litgrok install` to remove the old skill folder.
- A `lit` prompt that fits several skills now gets a short plan: up to three skills in the rule's order, the first leading, said in the reply's first line as `Skill plan: 1 … (primary) → 2 …`. A large or risky design ask (redesign, architecture, migration, 설계) brings lit-crucible along first, read-only skills take only read-only companions, and an extension you have not installed is named once with its `litgrok extensions install <skill> --yes` line. `lit +viz +ui <task>` picks the skills yourself. Grok Build drops what a prompt hook prints, so the plan lives in the project rule and is advisory.
- New skill `ultra-brainstorm`: brainstorming at scale. It asks one question first, how many idea agents to run (100 recommended, 300, or your number), with a token range from its estimator, and launches nothing on silence; a plain `no` ends it at once. The estimator reads the reply on stdin only, never as an argument, so a picked option that comes back as its full label, such as `100 (recommended minimum)`, still runs 100, and `100 or 300?` is asked again. It then runs the idea agents on the cheapest model with low effort and no tools, about one reducer per 30 ideas and one judge, as a single run of Grok Build's `workflow` tool. Each agent gets one of 32 lenses, the judge scores with visible arithmetic, and the result and notes are saved under `.grok/litgrok/brainstorm/<slug>/`. Where the workflow tool is missing it stops and suggests `lit-brainstorm`.
- `lit team <goal>` makes the session the orchestrator. It picks the backend for you (background subagents, one workflow run, herdr panes when herdr is running, or separate worktrees), says which in one line, writes each member's brief, wakes a member that stalls, merges, re-verifies and reports once.
- `lit-plan` ends with one question that approves the plan, starts the work and sets the finish line. A plan now ends with a `## Done when` check command; after the plan is written, `goal-propose.mjs` turns it into one goal condition, checks that the condition is false now and asks `Approve plan, start work and set goal: /goal <condition>? (yes / edit / no)`. An exact `yes` does both in one step: the prompt hook moves the session to the work stage as `/start-work <plan>` would, writes `.grok/litgrok/goal/owner.json` and the one status line in `goal/answer.json`, and the `Stop` hook at the end of that turn hands the plan to `start-work`. When no goal can be set the question is `Approve plan and start work? (yes / no)` with the reason; when the start is refused (the plan is gone, another session's start-work is running) no goal is armed either. `edit` asks again; `no` or silence starts nothing. When every row is ticked the `Stop` hook asks once for the check and its result. Grok Build takes `/goal` only from you, so LitGrok hands you the line to paste and never sets or clears a goal itself. `lit cancel` closes it, and a goal left by a session that ended closes at the next session start. Skills that only read or advise are marked `goal: never`. The hook registrations did not change, so no new `/hooks-trust` is needed.

## 1.0.37 — 2026-11-16

- A handoff is saved before every compaction, and reloaded once after it, with no setting to turn on. When the session has a plan with an unchecked row or a running workflow stage, the `PreCompact` hook writes `.grok/litgrok/handoff/<session key>.md` (stage, plan position, the current row, the last test verdict; no prompt, command or tool output), `PostCompact` arms one reload, and the first tool call afterwards receives it as a `PreToolUse` `additionalContext`. Grok Build ignores the stdout of passive hooks such as `SessionStart`, so a tool call is the one model-bound channel a hook has without blocking. `LITGROK_COMPACT_HANDOFF=0` turns it off. `litgrok auto-handoff` is unchanged. The hook registrations did not change, so no new `/hooks-trust` is needed.
- The `lit adhd` nudge at session start is printed once per distinct sentence. `.grok/litgrok/notices.jsonl` keeps a hash and a time per notice, never its text; a missing, damaged, oversized or symlinked record behaves as before, with the nudge once a day.

## 1.0.36 — 2026-11-14

- `litgrok extensions` manages the nine LitFamily extensions for you, through Grok Build's own plugin commands. `install <skill>` (or `--family <name>`, `--all`) first prints what it would do and acts only with `--yes`. It fetches the shelf into `~/.cache/litgrok/extensions-src` as a shallow copy of `variants/litgrok/` only, or uses your clone with `--from "<path>"`; offline or without git it stops before changing anything and names `--from`. It then runs the two checks from the notes, stops when a same-name personal skill sits in one of the eight folders Grok reads (it names the folder and the line that moves it aside, and never moves it; `--allow-shadow` installs beside it with a warning), copies any installed copy that differs or is a duplicate whole into a dated folder under `~/.grok/extension-backups/`, uninstalls it and runs `grok plugin install "<folder>" --trust`, so one live copy is left. Grok Build's plugin list stays the record; LitGrok writes none of its own. `list` shows what is installed, from which folder and when; `check` reports duplicates, competing copies, earlier LitGrok copies, copies whose source is gone and the backups with their size, with a fix line for each, and exits 1 while something needs action; `update` pulls the shelf and reinstalls only what differs; `remove <skill>` backs up and uninstalls a copy that came from a shelf folder and refuses a plugin of that name from anywhere else; `prune-backups [--older-than <days>]` lists the backups and deletes them only with `--yes`. `litgrok doctor` adds one EXTENSIONS line with the check's summary, and the help lists the verbs.
- `litgrok extensions` now treats a plugin of an extension's name that you installed from your own folder the same way in every verb. `install` refuses it, names its folder and gives `grok plugin uninstall <skill>` as the manual step (until now it backed it up and replaced it); `--allow-shadow` does not change that. A bare `update` or `update --all` skips it with a note and updates the rest (until now one such plugin stopped the whole update), and `check` gives that uninstall line for a duplicate with such a copy. An install that stops on a check no longer fetches the shelf first, and LitGrok refuses a cache folder that is a link. An update dry run fetches nothing and says what it compared with: the cached copy (`--yes` pulls first, so the result may differ), or, before the first fetch, that the comparison happens after it. The `prune-backups` preview warns that a backup may also hold a same-name skill you moved there yourself. `litgrok doctor` waits at most 5 seconds for `grok plugin list` and otherwise prints `EXTENSIONS: host listing unavailable`. When an extension's recorded source folder is gone, `check` compares the installed copy with LitGrok's cache, or with your clone given as `check --from "<path>"`: a match is only a note (exit 0), and otherwise the fix line is `litgrok extensions install <skill> --yes`, which now reinstalls a copy recorded from another folder so Grok Build records the current one.
- The install card, the status row, every extension note and both READMEs now lead with `litgrok extensions install <skill>`; the git clone and `grok plugin install` lines stay as the manual route. When the install finds a same-name copy of an extension in a skills folder, the card adds one line pointing at `litgrok extensions check`. The README picture of the core and extensions now shows the four steps the verb takes (check, move aside, copy, receipt) and the other verbs.
- Each extension note now checks before it installs. Two read-only lines come first: `grok plugin list --json | grep -cF '"name": "<skill>"'` counts the plugin copies already installed (a second install of the same folder stops with `already installed`), and a `grep -L` over the eight skills folders Grok Build reads prints any personal copy of the same name, leaving out LitGrok's own note. Such a copy takes the bare `/<skill>` name ahead of the note, so the note gives one line that moves its folder whole into a dated folder under `~/.grok/extension-backups/`, which Grok Build does not scan; nothing is deleted.
- The notes, both READMEs and the install card now give the update route Grok Build supports: `git -C "<path to your wjgoarxiv-skills clone>" pull`, then `grok plugin uninstall <skill>` once for each installed copy, then the install line again. On Grok Build 1.0.13, `grok plugin update` reports a plugin installed from a local folder as already live and copies nothing, and installing the same skill from a second clone adds a second plugin of that name. `litgrok install` and its updates leave the plugin store alone.
- Both READMEs are rewritten as shorter, scannable landing pages: the story and the install line come first, and reference detail moved to `docs/reference.md` (and its Korean twin) or sits in collapsed sections.

## 1.0.35 — 2026-11-11

- The nine moved skills are LitFamily extensions now, and LitGrok tells you where you meet the change. LitGrok's core is complete and works on its own. The extensions live on the LitFamily extension shelf, wjgoarxiv-skills, and installing the ones you use beside LitGrok gives you the full LitFamily experience. `litgrok install` ends with a short LITFAMILY EXTENSIONS card that names the nine skills and gives the clone line and the plugin line; on an update from 1.0.34 or older it also names the old engine caches still on disk, which you can delete. If you use the LIT status row, it shows one extensions row for the first session after the install. Grok Build ignores what a SessionStart hook prints, so the status row is the only in-session reminder. Previews (`--dry-run`, `--no-color`, CI) and `uninstall` show no card. Each note now calls its skill a LitFamily extension, and the README section is called Extensions.
- An update now names a file it keeps beside a moved skill's note because LitGrok did not write it (`Warning: keeping <path> beside the <skill> note ...`); until now such a file stayed there without a word. `install --dry-run` and the other previews now also list what the real run would remove, refuse and keep, end with a `Preview:` count line, and say when the real run would stop before writing anything.
- Nine skills that make finished files moved out of LitGrok into wjgoarxiv-skills (https://github.com/wjgoarxiv/wjgoarxiv-skills, now public): frontend-ui-ux, visual-qa, lit-typographic-motion, readme-studio, lit-diagram-drawer, lit-schematic, lit-scientific-visualization, lit-docx and lit-pptx. LitGrok keeps a short note under each old name, so `/lit-pptx`, the bare `lit` routes and the agents that preload them still answer and tell you how to get the skill. To add one, clone the repository once (`git clone https://github.com/wjgoarxiv/wjgoarxiv-skills`), then run `grok plugin install "<path to your clone>/variants/litgrok/<skill>" --trust` for each skill you use, and start a new session (or press `r` in the Plugins tab). Removed with them: the office engine and its office cache installer, the motion engine, the `litgrok motion-runtime` command and the `.grok/vendor/` scientific-visualization source. After updating, run `litgrok install` again in the same scope; it removes the files those skills left behind unless you changed them. You can then delete the old engine caches, which nothing in LitGrok reads any more: `~/.cache/litgrok/office-docs` and `~/.cache/litgrok/motion-runtime` (under `$XDG_CACHE_HOME/litgrok/` if you set it). The hooks did not change, so no new `/hooks-trust` is needed. Each note now says the repository is public and gives the clone line before its install line.
- The nine moved skills now each install on their own: every note gives `grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`, which adds the Grok Build edition of that one skill from its own folder in wjgoarxiv-skills, with its scripts, references and fonts inside it, as a one-skill plugin named after the skill (`<skill>:<skill>` beside the note; `grok plugin uninstall <skill>` removes it). The plugin store keeps it away from `.grok/skills/<skill>/`, which the LitGrok installer owns, so `litgrok install` still updates cleanly. The line names the folder path, so Grok Build copies only that folder into its store; a `#` subfolder source would copy the whole repository, `.git` included, for each skill.
- lit-pptx moved to wjgoarxiv-skills behind a same-name note, with its engine, templates, fonts and office cache installer. A bare `lit` slides request and `/lit-pptx` still reach it and give the install line (`grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-pptx" --trust`). With this, LitGrok ships no office engine and no longer installs an office cache; the `office-documents` package keyword is gone.
- lit-docx moved to wjgoarxiv-skills behind a same-name note. A bare `lit` report request and `/lit-docx` still reach it and give the install line (`grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-docx" --trust`); a request for `report.md` is still written directly without either Office skill.
- lit-diagram-drawer, lit-schematic and lit-scientific-visualization moved to wjgoarxiv-skills behind same-name notes, with the scientific-visualization source that used to sit in `.grok/vendor/`. The equipment-drawing route in the project rule, the slash names and the status-row names are unchanged; each note gives the install line (`grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`). Once installed, the note hands a figure request to the moved skill, which also starts as `/lit-scientific-visualization:lit-scientific-visualization`.
- lit-typographic-motion and readme-studio moved to wjgoarxiv-skills behind same-name notes. A film request in the project rule and `/lit-typographic-motion` or `/readme-studio` still reach them and give the install line (`grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`). The `litgrok motion-runtime` command, its install-receipt line and the `qa:cover-recipes` script are gone; the moved skill pre-warms its own engine.
- frontend-ui-ux and visual-qa moved to wjgoarxiv-skills. LitGrok keeps a same-name note for each: `/frontend-ui-ux`, the interface routes in the project rule, litwork's hand-off and the reviewer agents' preload still reach it, and it gives the one line that installs it (`grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/<skill>" --trust`). Without the plugin, a lit workflow that changes an interface records that the probe is missing instead of claiming it ran, and a review gives no visual verdict. The canonical-corpus check left CI with the skill.
- An update or uninstall now also removes files an earlier install wrote that this release no longer ships, when they are still byte-identical to what was installed, and prunes the folders that leaves empty. Until now such files stayed behind after an update. A file you changed is kept and the update stops with its path. The shared process helper the skill scripts use moved from `lit-pptx` to the `litgrok` skill folder, so core skills no longer depend on the deck skill.

## 1.0.34 — 2026-11-11

- `lit adhd` now answers with a KPI board. It opens with the one thing to do now and the exact text to type, or the lane to wait for. Below that come four counts (done, in progress, waiting on you, left) with an overall progress bar, then each plan as a milestone with a ten-cell bar, up to five rows done lately and up to seven still to do. It closes with at most five reminders shaped as thing → what to do: a session waiting on your answer, uncommitted changes or unpushed commits, lanes still working, a plan nobody touched for a week, the handoff's next item. The collector computes every count, bar and reminder, and `--json` carries them with the board text. The board shows no session ids, commit hashes, status codes or internal paths. The per-session cards, roadmap and next-step box are still there with `lit adhd detail` (`--detail`), under the board. The next-step choice and `go` are unchanged.

## 1.0.33 — 2026-11-09

- Agent definitions use `permissionMode`, the key Grok reads. The old `permission_mode` spelling was ignored, so `plan` and `acceptEdits` never reached the host. Each agent's mode is unchanged: writers stay on `acceptEdits`, the QA runner stays on `default`, and the read-only reviewers and planner stay on `plan`.
- Language-server notes now describe `.grok/lsp.json` and `~/.grok/lsp.json`. A server loads when `command` is a string, `args` is a list, and `extensionToLanguage` maps extensions. A `command` written as an array is dropped. The TypeScript install pins `typescript@6`, because TypeScript 7 ships no `lib/tsserver.js` for `typescript-language-server` to load.

## 1.0.32 — 2026-11-04

- Dependency alerts cleared in the HyperFrames cover template: `@hono/node-server` 2.1.5 (was 2.1.1), and HyperFrames is now a development dependency of the template, as it is a render tool and never ships in an install. Its browser-driver chain still resolves zod 3.25.76, which GitHub now tracks as a development-scope dependency.

## 1.0.31 — 2026-11-01

- The motion skill's stage path can carry keyed overlay clips: real footage keyed on green screen outside the renderer into one RGBA PNG per frame, declared in `stage/clips/clips.json` (`id`, `dir`, `count`, `fps`). The page registers a clip once with `LitStage.overlay` and shows it from film time, so a cue is plain arithmetic and the flash audit, the determinism replay and the text checks still run on the final pixels. The scan holds clips to 12 per film, 360 frames each and 1500 in all, 40 MB each and 128 MB in all, 720 px on the long side and 30 fps, and refuses opaque or mixed-size frames with exit 17; an undeclared frame folder is still a flipbook, and cover mode takes no clips.

## 1.0.30 — 2026-10-31

- `lit-adhd` counts other work before it tells this session what to do. A paused frame here is not resumed, and this session's own run is not continued with `go`, while another session or a herdr agent is still working. A start-work approval is still offered. The session's own card does not show `lit continue` while that work runs.
- The user rule `~/.grok/rules/00-litgrok.md` now ends with a short ground-rules section: a prompt that starts with `lit` is LitGrok's activation word, plans live in `plans/`, the handoff lives in `.handoff/HANDOFF.md`, and a push, publish, tag or version bump waits for an explicit yes. `litgrok doctor` and `litgrok ground status` print whether that section is present and which version it is. `litgrok ground off` removes it and leaves it off; `litgrok ground on` restores it. `install --no-ground` skips it for that run. An approved lit-init can place the project copy with `litgrok ground project`, which writes `.grok/rules/10-litgrok-ground.md` and refuses a symlink, a non-directory path, or a file LitGrok does not own.
- Dependency alerts cleared: the audio runtime pins msgpack 1.2.3 (was 1.2.2) and the Remotion cover template pins zod 4.6.6 (was 4.5.4). The HyperFrames cover template still resolves zod 3.25.76 through its pinned browser-driver chain; that needs a HyperFrames upgrade, so it is left for a separate change.
- Releases are faster: the publish workflow no longer runs the test suite again. It checks with GitHub that CI already passed on the exact commit being released and stops if it did not. A publish from your own machine still runs the full suite first.

## 1.0.29 — 2026-10-28

- Releases are now built and published from GitHub Actions with npm trusted publishing, so each version carries a signed provenance statement that links the package to this repository and commit. Check it on the npm page (the green check by the version) or with `npm audit signatures`.
- A motion test that forces a render crash no longer fails on machines without libwebp, where the cover-encoder check stops the render first.

## 1.0.28 — 2026-10-28

- The status row now lists the other sessions open in the same project, one row each: running ones first, then idle ones, with the herdr pane when there is one. A finished start-work shows as done for a minute and then disappears. To make this work the hooks keep small liveness records and there is a new `SessionEnd` hook, so a project install now has twelve hook registrations. Run `/hooks-trust` in the project once after updating.
- After `lit-plan` saves a plan, typing `go` within 30 minutes starts it with start-work. If a plan's tasks touch a folder outside the project, the plan must list it on a `Scope roots:` line; `--check` and the plan gate tell you the exact line to add.
- `lit-adhd` starts with three lines: what is done, what is happening now and what comes next. It counts finished plans, marks sessions that ended as done and sessions waiting at the end of a turn as idle, reads plans before session files, says how many plans it skipped, falls back to the `## Next` list in HANDOFF.md, and never suggests a step that is already done.
- A message relayed from another session no longer switches on the plan gate.
- The repository now has a `TRADEMARK.md`: the code stays MIT, while the LitGrok and LitFamily names and logos are kept for the official project. It ships in the npm package next to the other policy files.

## 1.0.27 — 2026-10-27

- Three new skills bring LitGrok to 42. `lit-schematic` draws real equipment: a P&ID with ISA-5.1 tags and control loops, a PFD, an isometric cutaway or a journal figure of an apparatus, as editable SVG with PDF and PNG, checked by a QA script. `lit-hijack` ports a technique from a published project clean-room: it records where the source came from, checks the licence, and makes sure the new code does not copy it. `lit-adhd` catches you up on recent sessions: what each one asked, did and is waiting on, a progress gauge drawn only from real totals, and one next step.
- `lit-pptx` has five more design tonalities (thirteen in all), each with a worked deck, and its quality gate checks the same things across all of them. `frontend-ui-ux` ships its component kit, fonts and layouts, a design lock that keeps a chosen look consistent, and new interface probes. The motion skill keeps its house styles as data, shows a storyboard before the full render, rejects empty or text-only frames, writes a score for each film and can render through Blender.
- Design skills now ask which house style you want before they start, with the recommended one first.
- Drawings and charts are richer by default: `lit-diagram-drawer` aims for a dense diagram with three to five accent colours, and `lit-scientific-visualization` adds a light grid, direct labels and context panels unless you ask for a plain figure.
- The status row changes its look with the skill: a rainbow while `lit-adhd` runs, however you started it; the review lanes during `review-work`; a YOUR TURN marker while a plan gate or a question waits for you; and a short burst when work completes. With colour off, these appear as plain labels.
- The README has a "What you can make" gallery of real renders.
- Safer fetching: when `lit-hijack` or the motion skill downloads something, redirects stay on https, private and local addresses are refused, downloads are capped in size, and the connection goes to the exact address that passed the check, so a DNS change cannot point it elsewhere. Secrets are masked before collected text is shortened, control characters are removed, the session-start note no longer writes through symlinks, the bundled three.js build is checked by hash, and Blender renders stop at a deadline.

## 1.0.26 — 2026-10-26

- The motion skill's pinned dependencies pick up upstream fixes: `certifi` 2026.10.19 for the audio environment, and newer `hono` and `fast-uri` in the HyperFrames and Remotion template lockfiles. A fresh motion setup installs these versions; nothing else about how the skill runs changes.
- The README explains how LitGrok works inside Grok Bot, describes each state of the LIT status row, adds tables for install paths and supported hosts, and shows the LitGrok mascot under the cover.
- The repository now lets a Cursor directory scan find the same 39 skills. This marker stays out of the npm package, so an `npx` install is unchanged.

## 1.0.25 — 2026-10-22

- Grok Bot and Cursor can load the 39 LitGrok skills through the repository’s Cursor plugin and marketplace entry. Their setup is described in both READMEs. Grok Build continues to run the hooks, project rule and status line.
- A repeated `lit` picks up the selected discipline and preserves its workflow stage, checked tasks and test result. `lit new` and `lit restart` clear that progress for fresh work, while a bare `lit` can resume a plan already approved.
- `lit-brainstorm` turns an open question into options you can compare and choose from before planning. `litgoal` defines the finish line, and `review-work` selects either plan review or work review, with explicit commands for each.
- The status line shows a LIT card during work, with the current stage, live tool, next task, test result, model, context, cost and branch when Grok supplies them. It settles between turns, uses the family colours and supports an ASCII glyph mode.
- The motion skill now renders looping WebP covers with separate cover treatments, checked raster assets, decoded-animation gates and worked recipes. Any machine can be the hero. A missing asset or a cover page error stops the render promptly.
- Office setup finds Python 3.10–3.14; motion audio uses uv’s Python 3.12 or a supported Python 3.12 or 3.13 on PATH. A newer default Python is skipped, and an error names the interpreters tried when none fits.
- Windows launches support npm command shims, executable extensions and venv paths, keep child exit codes and find `ffmpeg.exe`. PDF conversion checks fonts and supports long tables. Status-line setup preserves an existing user-modified configuration block.
- Markdown reports place related figures with their units or periods in a table and decisions in a numbered list, with explanations in prose. Replies use the same structure when several results share fields.
- The README artwork now shows the seven-member LitFamily, and the automatic-handoff session pictures show the current status card.

## 1.0.24 — 2026-10-19

- Reports and decks no longer pile up sentences that define something by what it is not. The deliverable guard counts definitional negations such as `아닙니다`, `아님`, `is not` and `rather than` in each paragraph, list block or table column. Two Korean ones, or three in any language, make the `PreToolUse` hook deny the write with advice to say what the thing is first; two that are not both Korean only warn. Reworded forms that restate the same definition, such as `~로 읽을 수 없음`, `~을 뜻하지 않음`, `~와는 다르다`, `~로 읽으면 안 된다`, `should not be read as` and `does not mean`, count too, so swapping one negation for another no longer gets past the guard. A plain comparison such as `A와 B는 다르다` is still allowed.
- Code, quotes, internal paths and short table cells (12 characters or fewer, counted as characters, so an emoji status cell is skipped) are left out of the count.
- An Edit, a patch or a Write over an existing file is now judged in the context of the whole file, and only on the lines it changes. A change inside a code fence, a blockquote or inline code, or two paragraphs that each have one negation, is no longer refused by mistake, and a new file is still checked in full. The deny reason also goes to stderr as one line.
- The `lit-humanizer` skill and the always-on rule describe positive-first wording with a before-and-after example.

## 1.0.23 — 2026-10-18

- The GitHub and npm READMEs, in English and Korean, now say in their first lines what changes for a Grok Build user, show a real session as a short sketch, and name the kind of work LitGrok suits. Install comes sooner, and requirements and troubleshooting read as short paragraphs instead of bold-label lists. The images are unchanged.
- Leftover notes about the retired skill-hint feature are gone from the test that keeps such a hint from being added; the test is now `test/no-external-skill-hint.test.mjs` and still fails if a hint hook, its old switch or a call to its external API appears. No runtime behavior changed.

## 1.0.22 — 2026-10-18

- Asking for a Markdown or plain-text deliverable, such as `report.md` or `slides.md`, now gets plain Markdown. The project rule used to send these to `lit-docx` and `lit-pptx`, so renderer source like front matter and `::: callout` blocks landed in the reader's file and the run spent its time building Office files nobody asked for. Both skills now say their source format is renderer input only. Korean report prose keeps full sentences: the Brief tonality's 개조식 endings apply only when asked for, and the sentence-variance lint is no longer answered by cutting sentences into fragments.
- `.grok/rules/00-litgrok.md`, which Grok Build loads in full on every turn, drops from 18,323 to 15,469 bytes. The reply and reader-facing rules now come before the routing tables, and every trigger word, alias and route is unchanged. A test holds the installed rule to a 15,500-byte budget.
- New tests cover guard, status-row and installer paths that a deliberate break used to leave green, including symlinked manifests and payload files, a `.grok` path that is a file and a changelog that lost its release heading. Another test fails if a skill-hint hook, a `*_JEV` switch, a Typesafe call or any network call from the prompt hook is ever added. LitGrok never shipped such hints, so a leftover `TYPESAFE_API_KEY` or `*_JEV` variable in your shell is ignored and can be deleted.

## 1.0.21 — 2026-10-16

- The deliverable guard now refuses more of the lines that tell a reader what a document is not for, such as `This table is not a ranking.` or `이 문서는 제품을 비교하려는 것이 아닙니다.` These forms came from real sessions. Bold-label callouts such as `> **주의:** ...` are now read too, while ordinary quoted text is still skipped. Lines from manuals and lab reports that only look similar stay allowed.

## 1.0.20 — 2026-10-15

- Reports and decks no longer fill up with lines that tell the reader what the document is not for, such as `이 수치는 동일 조건의 독립 성능 비교로 쓰지 않음.` When the model writes one into a file, the `PreToolUse` hook denies the write and the model rewrites the line. Three new rules cover Korean self-referencing pledges, repeated disclaimers and the English forms. Legal and financial notices, safety warnings and real negative findings are left alone, and the rules finish in milliseconds even on very long runs of spaces.
- The `lit-docx` and `lit-pptx` skills now ask for a real limit once, written as a fact beside the number it affects. What a document is not for goes in the chat reply instead.

## 1.0.19 — 2026-10-13

- The status row shows where a session is in the LIT workflow. Once a prompt names `deep-interview`, `lit-plan`, `start-work`, `litwork`, a bare `lit` or `review-work`, a line such as `plan ✓ ━━━━ [WORK 3/7] ──── review · ──── done ·   ⠹ Bash · 0:31   tests ✓ 214` shows the stages passed, the current stage with the checked tasks of the newest plan, the tool running now and for how long, and the last test run. A command that only mentions a test runner inside a heredoc or a quoted string is not counted as a test run. LitGrok keeps only stage names, task counts and the test verdict, never a prompt, a command or its output.
- `litgrok install --user --notify` turns on Grok's own terminal notification for a finished turn, an approval request or an error, even while you are looking at the terminal. It is off until you ask for it, and a user uninstall removes only the unchanged table it added.
- The running ribbon and the live tool step now show in Grok Build 1.0.13, which sends the status line no turn start. LitGrok reads a turn in flight from its own session log instead, and stops showing it once the turn ends, fails or has been quiet for ten minutes.
- The bright cell that moves along the workflow rail is cyan, so it stays visible on a light terminal.

## 1.0.18 — 2026-10-12

- The README shows automatic handoff step by step. Each `litgrok auto-handoff` command (`on 60`, `status`, `off`) and the environment switches appear as terminal pictures with their real output, followed by the status row as the context nears your percent and the handoff is requested, and the `/compact` step that comes after.
- Install has a short prompt you can paste into a coding agent so it installs LitGrok for you. The agent shows its plan and waits for your yes, uses only the official npm package, passes `--yes` with `NO_COLOR` and `CI` cleared so a shell without a terminal really installs, asks before adding the status row, checks the result and reminds you to restart Grok Build. The prompt is in English and Korean.
- The GitHub page plays a new short film of the `--shout` session in seven numbered steps, from the bare `lit` request to the closing `litwork complete` status line, and the caption under it is gone.
- The slide runtime in `lit-pptx` and the readme-studio HyperFrames template pin sharp 0.35.5, and the HyperFrames and Remotion templates pin source-map-js 1.2.2. Slides still need Node.js 20.9 or newer.

## 1.0.17 — 2026-10-11

- The README is shorter and written for someone opening it for the first time: what LitGrok does, how to install it and what to type first. The detailed material moved, unchanged, into a guide and a skills page in English and Korean, and the GitHub page shows a short film of a real session as its demo.
- The optional status row is more compact. It reads like `[🔥LIT vX.Y.Z] | Grok 4.5 [high] │ ctx [█▎░] 42%/2m`, with the installed version, the model and its reasoning effort, and the context used out of the window size. A value Grok does not send is left out, and an unknown percent shows as `ctx ?`.
- While a LitGrok skill runs, a second line under the row shows the skill, how long the turn has run, the tool calls so far and the subagents still running. It reads `complete` for twenty seconds after the turn ends and then goes away, and it turns amber when the plan gate or automatic handoff needs you. `LITGROK_HUD_LINES=1` keeps the row to one line.
- The new `litgrok doctor` prints the installed version and, when npm has a newer one, the command that installs it. It only reads the registry and never installs anything.
- Long sessions and Korean input keep working. Hooks read Korean text over 64 KB without garbling it, and the session log survives a torn last line and rotates once it passes 8 MiB, keeping the two newest parts.
- `litgrok auto-handoff` uses the project's Git root when run from a subfolder and prints the file it used. The `.grok/litgrok/` runtime folder keeps itself out of Git.
- When `config.toml` already has an inline `ui` table, the status-line install leaves the file untouched and explains what to change. It used to add a second `ui` table that made the file invalid. Removing the status line now restores the original file byte for byte.
- The motion pre-warm command works. The installer and the motion skill pointed to a command name that was never published; they now print `npm exec --yes --package @litfamily/litgrok@<installed version> -- litgrok motion-runtime install`, pinned to the installed release.

## 1.0.16 — 2026-10-09

- The deck check in `lit-pptx` now finds placeholder text. It reads its placeholder words from a list that LitGrok had never shipped, so it found nothing, and a slide that still said "Lorem ipsum" or "[작성 중]" passed. The list now ships with the skill, and the installer copies it.
- The same check reads a one-word placeholder term such as "todo", "tbd", "fixme" or "placeholder" as a whole word. A slide that mentions "Mastodon" or a "photodocument" now passes, while "TODO:", "TODOs" and "(TBD)" still fail.
- The eight deck looks and six document looks no longer list settings the engine never applied, such as letter case, figure style, picture cropping and page fill targets, and their reference pages no longer promise them. Decks and documents come out the same as before.

## 1.0.15 — 2026-10-08

- `lit-pptx` now chooses how a deck should look before it builds anything. It reads who the deck is for, whether it is presented or sent ahead, and how much of it is tables, pictures or steps, then picks one of eight looks: a dense numbers review, a pitch with one idea per slide, a picture-led deck, a teaching deck, a research talk, a Korean briefing deck, an editorial layout or a dark keynote. The reply names the look, gives the reason in a sentence and mentions two others that would also suit; say one of their names to switch. The AZURE and BOILERPLATE templates still work when you ask for them by name.
- `lit-docx` does the same for documents, with six restrained looks: report, brief, manual, proposal, memo and journal. All six share one quiet print page with ink headings and plain ruled tables, and they differ in structure: the first page, the summary, the heading numbers, the few components each allows and the running head. Naming a publisher profile (Elsevier, ACS, IEEE, Nature or korean-generic) still uses that profile.
- New checks read every slide and page of the finished file and fail the build until the layout is fixed. They catch empty areas, a column much shorter than its neighbour, a heading stranded at the foot of a column or page, a short list split across pages and uneven columns on the last page. The document page checks need LibreOffice; without it, the reply says they did not run.
- `lit-pptx` ships the official, unmodified Pretendard Regular and Bold files and embeds them in decks, and `lit-typographic-motion` uses the same pair.

## 1.0.14 — 2026-10-01

- Automatic handoff now finds the handoff it asked for even when the model formats the marker line, for example as a bullet, in backticks or in bold. Before, some of these formats made the handoff look missing after the compaction. A handoff written by another session is still ignored.

## 1.0.13 — 2026-09-30

- Automatic handoff, off until you turn it on. Run `litgrok auto-handoff on <percent>` with a percent you choose; LitGrok has no built-in number. When a turn ends at or above that percent, the model is asked once to write a handoff while it still remembers the session. `auto-handoff off` and `auto-handoff status` turn it off and show its state, and `LITGROK_AUTO_HANDOFF` and `LITGROK_AUTO_HANDOFF_PERCENT` set it from the environment.
- On Grok Build the handoff is partly a reminder. Reading how full the context is needs the optional status row, and compacting stays yours: the model ends with "Handoff saved. Run /compact now." After the compaction, the next turn end asks the model to read the handoff this session saved. `status` warns when your percent is not below Grok's own compaction point.
- The GitHub pages, in English and Korean, show terminal pictures of what LitGrok prints (install, dry run, session start and the status row) and a new motion film set in Pretendard, with a Korean version. The pictures and films stay on GitHub, outside the npm package.

## 1.0.12 — 2026-09-30

- The GitHub pages, in English and Korean, gained a short motion film under "Watch it in motion": one working session in about twenty seconds, from typing a goal to handing the work to a fresh terminal. It is animated artwork, and the film files stay on GitHub, outside the npm package.

## 1.0.11 — 2026-09-29

- The READMEs and the npm install page, in English and Korean, are rewritten in plainer language, with the reason before each switch. The npm page stays a short install card that links to the full guide on GitHub.

## 1.0.10 — 2026-09-29

- lit-typographic-motion: the motion runtime now pins `ws` 8.22.0, which fixes a memory-exhaustion denial of service and an uninitialized-memory disclosure in 8.18.3. Run `litgrok-ai motion-runtime install` again after upgrading.
- The npm package no longer picks up Python bytecode (`__pycache__`, `.pyc`) left in the lit-pptx and lit-docx script folders.
- The READMEs are rewritten in plainer language, and GitHub and npmjs now get different pages: the full guide with the skills gallery stays on GitHub, and npmjs shows a shorter install-first page from `docs/npm/`, swapped in when the package is packed.

## 1.0.9 — 2026-09-28

- lit-pptx: the second rich render style id is now `green`.
- The repository no longer carries maintainer-only release tooling.

## 1.0.8

- Replace `lit-korean` with `lit-humanizer`, which revises model-written prose for its reader and adds a Korean deep review. Clear drafting residue in new reader-facing text must be fixed before saving; created DOCX and PPTX files, and PDFs when `pdftotext` is present, get advisory checks. Asking for `lit-korean` opens `lit-humanizer`, and an upgrade keeps any `lit-korean` copy you edited.
- Add `lit-pptx` for slide decks and `lit-docx` for reports and Word documents, with their engines, templates, QA scripts and pinned first-use installs into a LitGrok cache. Decks default to AZURE-PRO with Pretendard.
- The deck gate and the DOCX audit also flag layout faults such as misaligned numeric columns, overlong or cramped text, gradient text, glow, emoji bullets and empty table rows.
- Add `lit-diagram-drawer` for conceptual and technical diagrams, with the full diagram catalog, Node verifiers and importers. Its slash route stays a candidate until a Grok Build session confirms it. The visual verifier also checks group spacing, accent colours and label case.
- `frontend-ui-ux` now measures the built page in a browser across seven views, including dark, reduced motion and a 200% zoom reflow, and a remaining HIGH finding blocks "done". `litwork` hands interface work to this probe.
- Add frontend motion guidance and trim the affected guides while keeping their working decisions.
- Add the browser-drive probe, `npm run probe:browser-drive`, which checks for `agent-browser` and gives the install and first-use steps. LitGrok never installs it for you.
- Add `lit-typographic-motion`, which directs a finished film from a validated `treatment.json`. Films made of the words themselves use the type engine; other films, and every 9:16 film, are an authored page captured frame by frame on a virtual clock, with text QA and determinism replays.
- Every film gets a generated sound bed by default, and any planned track is muxed to the film's length. `look` records review rounds on the stills, and `verify` counts a film as done only after them. Pre-warm the runtime with `litgrok-ai motion-runtime install`.
- Lead both READMEs with a looping robot motion cover made with the LitFamily motion skill: five robot panels power on and the LitGrok robot wakes. Reduced motion shows the fully lit still. It replaces the line-animation hero and the static robot cover.
- Add a skills table to both READMEs, one row per skill with a snapshot of its result.
- Fix headless Chrome raising a macOS keychain dialog, a beat-grid film starting at its first beat instead of at zero, and a false determinism failure on pages with animated labels.

## 1.0.7

- Show the robot crew cover in a visible image under the motion hero in both READMEs instead of only near the LITFAMILY section, and remove the now-duplicate copy so it appears exactly once.
- Give a competing visual direction its own interview round in frontend-ui-ux and README Studio instead of an announced default, when the brief leaves it undecided.

## 1.0.6

- Add README Studio decoration patterns and the bounded multi-round design interview.
- Align both READMEs with the family layout and pin npm-rendered images and file links to this release.

## 1.0.5

- Route bare `lit` to `litwork` and show the first recognized visible discipline in the opt-in status row, while keeping session-ledger discipline limited to `lit-plan`.

## 1.0.4

- Add an opt-in Grok Build status line (`litgrok install --user --status-line`) that shows `🔥 LIT IGNITED · <discipline> 🔥` while a discipline is active.
- Paint the active status label with a bold per-character orange-to-pink-to-cyan truecolor gradient, leaving flames and model/context plain; `NO_COLOR` and `LITGROK_HUD_COLOR=0` stay escape-free.
- Update the five skill activation contracts to request one bold ignition line before response content, preserving each skill's existing discipline name;
  host display remains advisory.

## 1.0.3

- Add an animated README cover with a static option for reduced motion.
- Remove automatic skill review because it never completed a review in practice. Leftover `pending-review.json` and `skill-loop-state.json` files are inactive and may be deleted; no other state is affected.
- Refuse to publish when the test suite fails.
- Remove the retired `skill-observer` skill and its empty directories during upgrades while preserving user-owned files. If a user-owned file is inside the retired directory, installation refuses and names its path.
- List all 33 skills, 11 agents, and 11 hooks in the marketplace manifest so plugin scanners can find every component.
- Remove the private checkout path from the `litgoal` example.

## 1.0.2

- Add an explicit marketplace scanner manifest that enumerates all 34 skills, 11 agents, and the native hook manifest while preserving the existing Grok payload manifest.
- Make the optional cross-product payload freshness probe accept an injected family layout instead of embedding private checkout paths.
- Ignore local `.env` and `.npmrc` files so credentials and per-machine registry settings stay outside the product tree.

## 1.0.1

- Make the installer honor explicit `--yes` consent for piped, non-TTY
  invocations while keeping `CI`, `NO_COLOR`, and dry-run previews read-only.
- Remove empty payload directories during uninstall without touching user files,
  and retain the ownership checks that refuse modified or foreign content.
- Ship the native `hooks/hooks.json` aggregate so Grok Build discovers all eleven
  package-owned lifecycle registrations from the root plugin manifest.

## 1.0.0

- Release `@litfamily/litgrok` while retaining the `litgrok` and `litgrok-ai` executable aliases, native `.grok` paths, and existing ownership receipts.
- Preserve ownership-checked upgrades and removal, including refusal of modified, foreign, or unsafe files. Keep legacy skill and agent migration support.
- Align bilingual install and lifecycle references with the scoped package, document local data and support boundaries, and integrate the Ignition vector cover with editable installation commands in the READMEs.
- Use the selected Ignition B interlocking terminal mark with exact orange/lime/ivory cell colors in installer, help, SessionStart and README output. Preserve plain fallback, custom product labels, session suppression and functional progress colors; retain previous mark fixtures as history.
- Retain the shared terminal fallback policy, validated SessionStart mark suppression, and request-scoped reader/technical/audit guidance.
- Keep cover artwork and its generator out of the npm payload; ship the complete native skills, agents, rules, hooks, and vendor resources.

## 0.2.9 (pending) — 2026-09-03

- Add a shared, request-scoped `reader` / `technical` / `audit` communication
  contract across the project rule, conversational skills, and agent return
  packets. Reader replies now filter routine execution metadata while material
  failures remain visible and detailed evidence, ledgers, and handoffs stay
  intact.
- Cover the installed communication contract, parent/child projection,
  protected operational surfaces, and safe payload upgrades. LitGrok continues
  to label final-response enforcement as advisory because it does not ship a
  supported host response interceptor.

## 0.2.8 (pending) — 2026-09-02

- Move the scientific-visualization corpus to `.grok/vendor/` so the skill
  adapter stays a wrapper over the original files.
- Count vendor license, provenance, and NOTICE companions in family
  payload-parity so packed skills keep the material they name.

## 0.2.7 (pending) — 2026-09-02

- Repair payload upgrades across the ownership-manifest transition: installs now
  record a schema-checked `.grok/.litgrok-install-manifest.json` of SHA-256
  payload hashes, classify files matching recorded hashes as installer-owned,
  and atomically replace owned files during upgrades. Uninstall removes owned
  files and the manifest only after payload removal succeeds.
- Migrate a pristine manifest-free 0.2.5 payload through the bundled seven-file
  legacy hash snapshot, while malformed manifests and modified or unrecognized
  files still fail closed before payload writes.
- Add regression coverage for historical migration, legacy user edits,
  malformed ownership metadata, and manifest cleanup; enable full-history CI
  checkout for the historical archive fixture and document the ownership
  behavior in both READMEs.

## 0.2.6 (pending) — 2026-09-02

- Harden inode-reuse handling across skill-loop state locks and the
  autoconference/autoresearch output scaffolders: lock reclaim, failed-acquisition
  cleanup, and release stay bound to descriptor identity, ctime/birthtime, and
  exact bytes through tombstone checks, while opened output directories are
  revalidated against full stat identity before publication. Add same-inode race
  regressions and regenerate the affected canonical manifests so replacements fail
  closed while authorized rotations remain valid.

## 0.2.5 (pending) — 2026-09-01

- Add the shared stacked LitFamily ASCII wordmark to the installer and lead both
  READMEs with the version-free wordmark.
- Add a CI-enforced, manifest-driven version-lockstep guard for all eight release
  sites, counting both plain and escaped-regex pins.
- Report model-picker and output-style selection as Grok host limits rather than
  shipped surfaces: the installer writes no model or style keys, and
  `grok inspect --json` exposes no `model`, `outputStyles`, or `settings` keys.
- Add installer-depth coverage for explicit `--yes` consent, non-interactive
  no-write behavior, host-limit receipts, measured install phases, and isolated
  plugin validation.

## 0.2.4 (pending) — 2026-08-31

- Ship the Grok plugin manifest, eleven Grok-native agents, and complete reference
  corpora for `lit-scientific-visualization`, `lit-handoff`, `autoresearch`, and
  `autoconference` instead of single-entry skill stubs.
- Remove unsupported durable-goal-runtime claims from `litgoal` and `litwork`, and
  add packed-payload substance, cross-product parity, and referenced-path checks so
  installed skills retain the material they name.
- Refresh the canonical legal attribution metadata without changing the four
  upstream attributions it records. This candidate has not been published, tagged,
  or pushed.

## 0.2.3 (pending) — 2026-08-30

- Make the approved plan-file policy visible: `lit-plan` writes
  `plans/<slug>.md` and the planning turn is blocked until the file has
  executable checkbox tasks.
- Port the Grok-native `lsp-setup` skill with its 20 language references and
  expose it through the installer and `grok inspect --json` catalog.
- Add the shared install frame and explicit host-owned model-selection notice;
  this candidate has not been published, tagged, or pushed.
- Give the foreground review enough bounded time for the shipped four-turn model
  route while keeping export and model phases separately capped (5 seconds and
  60 seconds).

## 0.2.2 (pending)

- Keep the unpublished patch sequence explicit: `0.2.1` remains the first pending package version from the port-completion branch, and `0.2.2` is the subsequent pending skill-learning-loop patch. Publish `0.2.1` before `0.2.2`; this changelog does not claim that either version has been published.
- Add the user-invoked foreground skill learning loop: bounded session export and secret-scrubbed review, pending-only proposals, explicit apply/reject authority, a content-addressed decision ledger, rollback, and a deterministic archive-only curator.
- Route agent-owned skill writes only to `$HOME/.grok/skills/<name>/` with `metadata: { litgrokAgentGenerated: "true" }`, while refusing packaged, project-payload, unmarked, modified, and symlinked targets. Transcript content remains inert and `autoApply` remains false.
- Keep `Stop` and `SessionStart` model-free, preserve the existing SessionStart banner as the first line, and surface at most one pending-review line. Foreground review disables child tools, has a 30-second total budget, and fails closed on invalid or no-op proposals.
- Support the learning loop on macOS and Linux. On Windows, all learning-loop commands fail before subprocess, project learning-state, or user-skill access with `WINDOWS_SKILL_LOOP_UNSUPPORTED`; passive hooks and installation remain available while a native ACL and process-job helper is pending.
- Correct all eleven hook registrations to resolve commands from the hook configuration directory and normalize equivalent host event-name casing without accepting a different event.

## 0.2.1

- Prepare the 0.2.1 patch release with the manifest-pinned family-canon rule clarification: host-neutral references, schemas, datasets, legal files, focused references, and scripts may be carried byte-for-byte with provenance; contract prose is translated rather than copied verbatim.
- Carry the canonical frontend corpus and its legal/provenance records with verified aggregate SHA-256 `f6959eeeae02685102df9fbedafb2c437be4d51df8e102f9fcf32298f7674e7d7`, legal-tree SHA-256 `41b8726914b503469cb4f29410f911ccd9d963c63329bf3509e110c5cfafc7ec`, and dataset SHA-256 `a89011236a6ff14e12ec55fccbfab1bbd40ae34614cea5710c022121aa841bb8`. The reference volume is carried from the family canon rather than newly authored LitGrok prose.
- Add v1beta2 taste support for the `variance`, `motion`, and `density` dials, with schema, validator, query, and import checks.
- Carry programming, debugging, visual-qa, lit-comprehend, and browser-drive reference material, and deepen the review-work, start-work, and programming entry points with Grok-native routing and evidence contracts.
- Fresh Task 8 measurements record 426,524 reference-Markdown words and 38,029 SKILL.md words, versus Task 1's 20,042 and 29,088; review-work is 5,190 source / 3,715 target words, start-work is 4,027 / 2,743, programming is 5,225 / 3,881, and the skill spread is 10.16x versus Task 1's 4.4x. These counts describe carried corpus material and operational entry-point depth, not invented filler.

## 0.2.0

- Replace the two-file static package with a full Grok-native payload; `0.2.0` is a minor-version boundary because the installed product and runtime hook surface changed while the package remains pre-1.0.
- Ship 33 skills and the project rule at `.grok/rules/00-litgrok.md`.
- Add the bounded `SessionStart` payload announcement and the blocking `PreToolUse` deliverable-hedge guard.
- Widen the guard's Korean absent-evidence patterns after two isolated A/B evaluations showed that the original phrase list scored real limitation leaks as clean; the output-channel declaration is machine-readable guard metadata, not a claim that contract prose changes model behavior.
- Add recording-only `UserPromptSubmit`, `PostToolUse`, `PostToolUseFailure`, `Stop`, `StopFailure`, `SubagentStart`, `SubagentStop`, `PreCompact`, and `PostCompact` hooks backed by a package-owned session ledger.
- Widen the installer to discover, install, verify, and uninstall the whole packaged `.grok/` tree with its existing refusal and idempotency policy.
- Keep undocumented schemas blocked: LitGrok ships no plugin manifest, plugin-supplied LSP server configuration, or custom agent definition.

## 0.1.2

- Add `npx litgrok-ai install` / `npx litgrok install`.
- Family-style cover, English and Korean README, LICENSE.

## 0.1.1

- First public candidate: one Grok skill and one project-rule document.
- Static npm payload only. No host login, plugin, hook, MCP, or TUI claim.
