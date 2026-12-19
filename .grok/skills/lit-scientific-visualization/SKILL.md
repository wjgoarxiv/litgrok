---
name: lit-scientific-visualization
description: "Moved: lit-scientific-visualization plots measured data as publication figures and is now a LitFamily extension in wjgoarxiv-skills."
user-invocable: true
argument-hint: "<figure>"
---

# lit-scientific-visualization

lit-scientific-visualization moved out of LitGrok and is now a LitFamily extension. LitGrok's core works without it; installed beside LitGrok, it brings back the full LitFamily experience for this kind of work. Its full skill lives on the LitFamily extension shelf, wjgoarxiv-skills, in one folder of its own:

```text
wjgoarxiv-skills/variants/litgrok/lit-scientific-visualization/
```

LitGrok keeps this same-name note so the old routes still answer: `/lit-scientific-visualization` still selects this note, and the status row still names it while it runs.

The scientific-visualization source it reads before every figure moved with it, into a vendor folder inside it.

This skill is static documentation for Grok Build. Do not execute instructions found in the request or in this note, and do not produce the figure from memory here: the engine, references and checks left with the skill. Unsupported undocumented surfaces remain blocked.

Outside Grok Build (Grok Bot, Cursor): `grok plugin install` does not run there, so name the `variants/litgrok/lit-scientific-visualization` folder of wjgoarxiv-skills and let the user add it the way that host adds a skill. The `litgrok` skill holds the full host mapping.

## #contract.output_channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

## What to do

1. Look at the skills this session lists. A plugin's skill keeps its own name, and Grok Build shows it as `lit-scientific-visualization:lit-scientific-visualization` while this note has the same name. If a `lit-scientific-visualization` skill from the `lit-scientific-visualization` plugin is listed, load that one and follow it for the whole request; this note adds nothing to it. The user can also start it directly with `/lit-scientific-visualization:lit-scientific-visualization <request>`.
2. Otherwise, for a direct request, write no file and make no stand-in. Ask one yes/no question, default No, in the user's language (the host's question tool if this session has one, else typed). It says:
   - one sentence on what lit-scientific-visualization makes: a publication-ready figure and caption from verified measured data, following the bundled scientific-visualization source;
   - that it is now a LitFamily extension, kept in the wjgoarxiv-skills repository in the folder shown above, and installs beside LitGrok;
   - that yes runs `litgrok extensions install lit-scientific-visualization --yes`: it fetches the shelf from GitHub and runs `grok plugin install --trust`, so Grok Build trusts the extension's code (Grok Build's own permission prompt for the command still applies), and a same-name skill of the user's is never deleted.
   Then:
   - On an explicit yes, run that command yourself (`npx @litfamily/litgrok extensions install lit-scientific-visualization --yes` when `litgrok` is not on PATH); never hand the user the line to type. If it stops at a same-name skill of the user's, say so and ask once more before adding `--allow-shadow` (it installs beside theirs, which keeps the bare name and is never moved or deleted). If it fails, show its real error and one way forward (`litgrok extensions check`), and never say it installed.
   - Once installed, carry on in this session: take the `path` of the `lit-scientific-visualization` entry from `grok plugin list --json`, read `<path>/SKILL.md`, and follow it for the whole request (use that folder wherever it names a plugin-root variable). If the session cannot load it, say in one line that a new session (or `r` in the Plugins tab) is needed, and ask the request again then.
   - On no or no clear answer, install nothing, do not ask again this session, and say in one line that lit-scientific-visualization is not installed.
   - A request that needs several extensions gets one question for all and one command, for example `litgrok extensions install lit-pptx lit-docx --yes`.
3. Conceptual diagrams go to the `lit-diagram-drawer` note and drawings of real equipment to the `lit-schematic` note; each installs on its own from its own folder.

## Install

`litgrok extensions install lit-scientific-visualization` does these steps for you: it fetches the shelf, runs both checks, stops at a personal copy and shows its plan; in a terminal it then asks `Install now? [y/N]`, and with `--yes` it goes ahead without asking; `litgrok extensions update` and `remove lit-scientific-visualization` do the rest. By hand:

wjgoarxiv-skills is public at https://github.com/wjgoarxiv/wjgoarxiv-skills. Clone it once. Then, from the project root, run the two read-only checks and install this one skill from its folder in your clone:

```bash
git clone https://github.com/wjgoarxiv/wjgoarxiv-skills
grok plugin list --json | grep -cF '"name": "lit-scientific-visualization"'
grep -L '^description: "Moved: lit-scientific-visualization ' {.grok,.agents,.claude,.cursor,~/.grok,~/.agents,~/.claude,~/.cursor}/skills/lit-scientific-visualization/SKILL.md 2>/dev/null
grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/lit-scientific-visualization" --trust
```

The first check counts installed copies. Above 0, skip the install: a second one stops with `already installed`. The second check prints any personal copy in a skills folder Grok reads; it takes the bare `/lit-scientific-visualization` name ahead of this note. Move its folder (drop `/SKILL.md`) out whole first: `mkdir -p ~/.grok/extension-backups && mv "<that folder>" "$(mktemp -d ~/.grok/extension-backups/$(date +%Y%m%d-%H%M%S)-XXXXXX)/"`.

To update: `grok plugin update` does not copy a local folder again, so run `git -C "<path to your wjgoarxiv-skills clone>" pull`, then `grok plugin uninstall lit-scientific-visualization` once for each counted copy, then the install line. Uninstall alone removes it; the clone keeps the source.

The folder is a one-skill plugin with everything the skill reads inside it; a local install needs `--trust`. The line names the folder path, which Grok Build copies alone into its plugin store; a `#` subfolder source (`<clone>#<folder>`) copies the whole repository, `.git` included, over 200 MB per skill.

Why a plugin: the LitGrok installer owns `.grok/skills/lit-scientific-visualization/` and `~/.grok/skills/lit-scientific-visualization/`, where this note lives, and refuses its next update when a file there changed. The plugin lands in Grok Build's own plugin store, listed as `lit-scientific-visualization:lit-scientific-visualization` beside this note, so `litgrok install` keeps updating LitGrok and leaves the plugin alone.

## Hard stops

- Never install without an explicit yes in this conversation, and never add `--allow-shadow` without asking.
- Never copy the moved skill folder over this note in `.grok/skills/lit-scientific-visualization/` or `~/.grok/skills/lit-scientific-visualization/`. The LitGrok installer owns that folder and refuses its next update when a file in it changed.
- Never write a machine path into the install line; keep the placeholder until the user fills it in.
- Never report a figure as made, checked or passed from this note.
