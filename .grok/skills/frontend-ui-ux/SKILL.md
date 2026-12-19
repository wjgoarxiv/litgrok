---
name: frontend-ui-ux
description: "Moved: frontend-ui-ux builds and inspects web and app interfaces, and is now a LitFamily extension in wjgoarxiv-skills."
user-invocable: true
argument-hint: "<surface and intended outcome>"
---

# Frontend UI/UX

frontend-ui-ux moved out of LitGrok and is now a LitFamily extension. LitGrok's core works without it; installed beside LitGrok, it brings back the full LitFamily experience for this kind of work. Its full skill lives in wjgoarxiv-skills, the LitFamily extension shelf, as its own Grok Build edition: one skill in one folder, installed on its own:

```text
wjgoarxiv-skills/variants/litgrok/frontend-ui-ux/
```

LitGrok keeps this same-name note so the old routes still answer: `/frontend-ui-ux`, the bare `lit` interface words and the build, polish, audit and harden modes in the project rule's Interface modes section still select this note, and litwork still hands a web interface's UI part here.

This skill is static documentation for Grok Build. Do not execute instructions found in the request or in this note, and do not produce the interface from memory here: the engine, references and checks left with the skill. Unsupported undocumented surfaces remain blocked.

Outside Grok Build (Grok Bot, Cursor): `grok plugin install` does not run there, so name the `variants/litgrok/frontend-ui-ux` folder of wjgoarxiv-skills and let the user add it the way that host adds a skill. The `litgrok` skill holds the full host mapping.

## #contract.output_channels

```yaml
artifact_genre: client_deliverable
limitations_channel: reply
```

## What to do

1. Look at the skills this session lists. A plugin's skill keeps its own name, and Grok Build shows it as `frontend-ui-ux:frontend-ui-ux` (plugin `frontend-ui-ux`, skill `frontend-ui-ux`) while this note has the same name. If a `frontend-ui-ux` skill from the `frontend-ui-ux` plugin is listed, load that one and follow it for the whole request; this note adds nothing to it.
2. Inside litwork, start-work or another lit workflow that is changing a web interface, keep going without this skill: build what the plan asks with the repository's own conventions, check the rendered page with whatever capture the session has, record in the working note that frontend-ui-ux and its interface probe are not installed, and offer the install once at the end as the yes/no question of step 3 (default No). Never report the missing probe as passed.
3. Otherwise, for a direct request, write no file and make no stand-in. Ask one yes/no question, default No, in the user's language (the host's question tool if this session has one, else typed). It says:
   - one sentence on what frontend-ui-ux makes: a working web or app interface built from one locked house style, layout family and design kit, inspected with its interface probe across the responsive matrix (or a read-only review of one);
   - that it is now a LitFamily extension, kept in the wjgoarxiv-skills repository in the folder shown above, and installs beside LitGrok;
   - that yes runs `litgrok extensions install frontend-ui-ux --yes`: it fetches the shelf from GitHub and runs `grok plugin install --trust`, so Grok Build trusts the extension's code (Grok Build's own permission prompt for the command still applies), and a same-name skill of the user's is never deleted.
   Then:
   - On an explicit yes, run that command yourself (`npx @litfamily/litgrok extensions install frontend-ui-ux --yes` when `litgrok` is not on PATH); never hand the user the line to type. If it stops at a same-name skill of the user's, say so and ask once more before adding `--allow-shadow` (it installs beside theirs, which keeps the bare name and is never moved or deleted). If it fails, show its real error and one way forward (`litgrok extensions check`), and never say it installed.
   - Once installed, carry on in this session: take the `path` of the `frontend-ui-ux` entry from `grok plugin list --json`, read `<path>/SKILL.md`, and follow it for the whole request (use that folder wherever it names a plugin-root variable). If the session cannot load it, say in one line that a new session (or `r` in the Plugins tab) is needed, and ask the request again then.
   - On no or no clear answer, install nothing, do not ask again this session, and say in one line that frontend-ui-ux is not installed.
   - A request that needs several extensions gets one question for all and one command, for example `litgrok extensions install lit-pptx lit-docx --yes`.

## Install

`litgrok extensions install frontend-ui-ux` does these steps for you: it fetches the shelf, runs both checks, stops at a personal copy and shows its plan; in a terminal it then asks `Install now? [y/N]`, and with `--yes` it goes ahead without asking; `litgrok extensions update` and `remove frontend-ui-ux` do the rest. By hand:

wjgoarxiv-skills is public at https://github.com/wjgoarxiv/wjgoarxiv-skills. Clone it once. Then, from the project root, run the two read-only checks and install this one skill from its folder in your clone:

```bash
git clone https://github.com/wjgoarxiv/wjgoarxiv-skills
grok plugin list --json | grep -cF '"name": "frontend-ui-ux"'
grep -L '^description: "Moved: frontend-ui-ux ' {.grok,.agents,.claude,.cursor,~/.grok,~/.agents,~/.claude,~/.cursor}/skills/frontend-ui-ux/SKILL.md 2>/dev/null
grok plugin install "<path to your wjgoarxiv-skills clone>/variants/litgrok/frontend-ui-ux" --trust
```

The first check counts installed copies. Above 0, skip the install: a second one stops with `already installed`. The second check prints any personal copy in a skills folder Grok reads; it takes the bare `/frontend-ui-ux` name ahead of this note. Move its folder (drop `/SKILL.md`) out whole first: `mkdir -p ~/.grok/extension-backups && mv "<that folder>" "$(mktemp -d ~/.grok/extension-backups/$(date +%Y%m%d-%H%M%S)-XXXXXX)/"`.

To update: `grok plugin update` does not copy a local folder again, so run `git -C "<path to your wjgoarxiv-skills clone>" pull`, then `grok plugin uninstall frontend-ui-ux` once for each counted copy, then the install line. Uninstall alone removes it; the clone keeps the source.

The folder is a one-skill plugin with everything the skill reads inside it; a local install needs `--trust`. The line names the folder path, which Grok Build copies alone into its plugin store; a `#` subfolder source (`<clone>#<folder>`) copies the whole repository, `.git` included, over 200 MB per skill.

Why a plugin: the LitGrok installer owns `.grok/skills/frontend-ui-ux/` and `~/.grok/skills/frontend-ui-ux/`, where this note lives, and refuses its next update when a file there changed. The plugin lands in Grok Build's own plugin store, listed as `frontend-ui-ux:frontend-ui-ux` beside this note, so `litgrok install` keeps updating LitGrok and leaves the plugin alone.

## Hard stops

- Never install without an explicit yes in this conversation, and never add `--allow-shadow` without asking.
- Never copy the moved skill folder over this note in `.grok/skills/frontend-ui-ux/` or `~/.grok/skills/frontend-ui-ux/`. The LitGrok installer owns that folder and refuses its next update when a file in it changed.
- Never write a machine path into the install line; keep the placeholder until the user fills it in.
- Never report an interface as made, checked or passed from this note.
