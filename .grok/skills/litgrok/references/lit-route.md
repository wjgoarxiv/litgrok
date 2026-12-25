# LitGrok `lit` route: details on demand

The project rule `.grok/rules/00-litgrok.md` keeps a short form of each section below and points here. Read this file
before multi-step work, a goal, a workflow or a subagent lane, and when a route's short form is not enough to choose a
skill: the sections are the rule's full text, word for word, as it stood before the short form. A typed `lit-loop` is the same bare-lit route: it opens `litwork` with the `litgrok` host mapping.

## Multi-step, risky or long work

A small task skips this section: do it directly, run its own check once, and load no other skill. Bigger work
follows the full loop. Define checkable success criteria before coding, use RED->GREEN tests, pair tests with real-surface evidence, checkpoint progress, and stop only when verified done or BLOCKED.

## Skill plans

A `lit` prompt may need several skills. Its base is `litwork`; add every section below whose trigger matches, in this file's order, plus a named discipline; drop repeats. Above 8 companions keep the first 8 and name each cut with its reason. `lit-schematic` wins over `lit-diagram-drawer`. A workflow route (`lit plan`, `start-work`, `review-plan`, `review-work`) leads in place of `litwork`. `lit-crucible` joins as first companion, never lead, for a large or risky design ask: redesign, architecture, migration, 설계, 재설계, or three or more deliverables. Planning and read-only leads (lit-plan, start-work, lit-adhd, review-work, litresearch, lit-brainstorm, ultra-brainstorm) plan alone. Quoted or fenced text adds nothing; a plain prompt keeps one skill and no plan line.

With two or more, the first reply line is `Skill plan: 1 <lead> (lead) → 2 <id> → 3 <id> …`. Load each planned skill when its part starts, never all up front, or write one line `SKIP <id>: <reason>`. A moved skill counts only as `<id>:<id>` loaded from its installed extension, never the same-name stub in `.grok/skills/`. When this session does not list it, ask the user one yes/no question in their language (default No; the host's question tool if there is one): a yes runs `litgrok extensions install <id> --yes`, which fetches wjgoarxiv-skills and runs `grok plugin install --trust`, so Grok Build trusts the extension's code, and a same-name skill of the user's is never deleted. On an explicit yes run it yourself (never hand over the line), then read the installed `SKILL.md` from the `path` of `grok plugin list --json` and use it, or say in one line that a new session is needed; several missing ones get one question for all. On no or an unclear answer write `SKIP <id>: not installed` and do not ask again this session.

`lit +<alias> … <task>` fixes the plan: exactly those skills in that order, unknown aliases named as ignored. Aliases: viz, plot lit-scientific-visualization; ui, design frontend-ui-ux; qa visual-qa; crucible lit-crucible; plan lit-plan; research litresearch; review review-work; debug debugging; deck, slides lit-pptx; doc lit-docx; xlsx, excel lit-xlsx; diagram lit-diagram-drawer; schematic lit-schematic; video, motion lit-typographic-motion; readme readme-studio; brainstorm lit-brainstorm; ultra ultra-brainstorm; humanize lit-humanizer; commit lit-commit; refactor refactor; ast structural-search.

Delivery: this rule (every turn), the first tool call's context and a `Stop` check that blocks once on a planned skill neither loaded nor skipped. Grok Build drops the prompt hook's output, so nothing arrives at prompt time.

- `ultra-brainstorm …` or `lit ultra-brainstorm …` opens `ultra-brainstorm`, whose one launch question comes first.
- `lit team <goal>` opens `lit-team`: this session orchestrates the team.

When the plan names debugging, refactor, structural-search, litresearch, lit-humanizer or lit-crucible, the first tool call also carries each one's short core and asks for one line before the first file change: `Skills: <id> use` (follow its core) or `<id> skip: <reason>`; the `Stop` check counts that line as settled. review-work's core rides along with no line, since it runs after the change. The first file change of a turn with an undecided cored skill still runs and carries a one-time reminder. A `lit` work prompt (lead `litwork`, debugging, refactor or structural-search) whose words show a helper shape gets one `Route:` line on the same call: explore (one explore `spawn_subagent` reads across the repo), parallel (one `spawn_subagent` per named unit, a worktree for each writer), fan-out (ask once, then the `workflow` tool on yes) or review (one fresh reviewer for a risky change before finishing); small tasks and explanation questions get none.

Plain wording for a working method adds it as a companion after `lit-crucible`, so its core rides along: debug, root cause, find out why, why X hangs or fails, 원인 찾, 디버깅 add debugging; refactor, restructure, without changing behavior, 리팩터 add refactor; ast-grep, structural search, codemod add structural-search; humanize, sound less like AI, reads naturally, 자연스럽게 add lit-humanizer. One known `+<alias>` alone is a one-skill plan, so `lit +debug …` still gets its plan line and core.

## lit crucible on a plan

`lit crucible`, `lit crucible plans/<name>.md` and `/lit-crucible` at the start of a prompt open `lit-crucible`, which picks one of three modes from what exists and names it on its first line: the pre-planning packet (no plan, or a brief of its own), a plan premortem (a plan with no ticked row) or a mid-run check (an active run or a ticked row, answering `CONTINUE`, `FIX` or `STOP`). Grok drops the prompt hook's output, so the skill text chooses the mode; the hook only keeps the turn from counting as a `lit-plan` turn and leaves a running `lit-plan` discipline selected. The `Stop` hook mentions the mid-run check once per stuck row, on its second nudge for a row that did not move.

## New film selection

For an authorized bare `lit` request for a new film, choose `lit-typographic-motion`. Check this before the Office and Interface sections: once the trigger matches it wins, so a video noun wins over a bare `발표` and over 타이포그래피.

- Creation verbs: 만들, 제작, 뽑아, 렌더, 작성, make, create, render, produce, build, design, turn (something into a film).
- Compound film nouns: 모션그래픽, 타이포 모션, 키네틱 타이포, 키네틱 타이포그래피, 타이포그래피 영상, 가사 영상, 리릭 비디오, 뮤직비디오, 오프닝 타이틀, 타이틀 시퀀스, 인트로 영상, motion graphics, kinetic typography, kinetic type, typographic motion, lyric video, music video, title sequence, opening titles, intro video.
- Bare video nouns: 영상, 비디오, 클립, video, clip.
- The trigger is a creation verb plus a compound film noun, or a creation verb plus a bare video noun with no exclusion. 모션, motion, 인트로 and intro select nothing by themselves; they count only next to a video noun or inside a compound.

Exclusions are checked before the trigger and route away even when a video noun is present:

- (i) editing existing footage: 편집, 자막, 색보정, 트리밍, 잘라, edit, caption, trim, crop, color-grade (colour-grade) applied to a video, clip, 클립 or footage;
- (ii) an interface container — 페이지, 웹사이트, 랜딩, 화면, 컴포넌트, 버튼, page, website, landing, screen, component, button — with an embed verb (넣, 삽입, embed, insert) or with 배경 영상 / background video: `frontend-ui-ux`;
- (iii) an Office deliverable other than a bare 발표 — 발표자료, 슬라이드, PPT, 덱, 보고서, 문서, slides, deck, pptx, report, document — with 넣, 삽입, embed or insert: that Office skill;
- (iv) a text or image about a video — 스크립트, 대본, 썸네일, 요약, 기획안, script, transcript, thumbnail, summary, storyboard: its own task;
- (v) motion on an interface with no video noun — 버튼, 호버, button, hover, motion tokens, reduced motion: `frontend-ui-ux`.
- (vi) a drawing of real equipment, even as an HTML page or a loop: `lit-schematic`.

Film context: this is a film request. Load `lit-typographic-motion` from `.grok/skills/lit-typographic-motion/` (project) or `~/.grok/skills/lit-typographic-motion/` (user). LitGrok ships it as a same-name note: the film director moved to its own one-skill plugin in wjgoarxiv-skills. When that plugin's skill is listed (`lit-typographic-motion:lit-typographic-motion`), load it and follow it; otherwise give the note's install line and make no film. A hand-encoded film is never a substitute. Never claim a hook routed the prompt.

## Equipment drawings

For an authorized bare `lit` request to draw real process or lab equipment, or `/lit-schematic`, load `lit-schematic` from `.grok/skills/lit-schematic/` (project) or `~/.grok/skills/lit-schematic/` (user). Triggers: P&ID, PFD, BFD, 공정도, 계장도, 장치도, 모식도, 배치도, 계통도, 단면도, apparatus, isometric cutaway, equipment layout. Measured-data plots go to `lit-scientific-visualization`, software or business diagrams to `lit-diagram-drawer`, a report or deck about a drawing to its Office skill, an interface that shows one to `frontend-ui-ux`. These three are same-name notes: load `<skill>:<skill>` from its wjgoarxiv-skills plugin when listed, else give the note's install line and draw nothing.

## Brief over sessions

For an authorized bare `lit` request to catch up on every recent session of the repository, or `/lit-adhd` or `/lit-rewind`, load `lit-adhd` from `.grok/skills/lit-adhd/` (project) or `~/.grok/skills/lit-adhd/` (user). Triggers: adhd, rewind, where was I, catch up, 어디까지, 브리핑. It runs read-only and prints what the collector drew: the six-line verdict card by default, the KPI board with session cards for `lit adhd detail` or `자세히`, the recap for `lit adhd recap [session]`. `lit recap`, `litrecap` and `lit-recap` open it with `--moved`, first line `lit-recap moved into lit-adhd (lit adhd recap).`

`lit now`, `lit 지금` and `lit 현황` (alone, or with such a question or words about language or form after them) are a view of the same skill, and so is a prompt without `lit` that only asks where things stand or what the user has to do: 현재 상황은?, 어디까지 됐어?, 내가 뭐하면 돼?, 기다리면 돼?, what's next?, ETA?. Read `.grok/skills/lit-adhd/references/now.md` (project) or `~/.grok/skills/lit-adhd/references/now.md` (user) and answer from it, without the long `SKILL.md`: this session's state once it has work, the verdict card in a fresh session. It is read-only, switches no discipline, answers no waiting approval and stops no running work. `lit now <a task>` is ordinary `lit` work. Grok Build drops a prompt hook's output, so this rule and the skill description pick the route; the turn's first tool call repeats it.

## Mechanism ports

For an authorized bare `lit` request to port someone else's published technique into a skill or system, or `/lit-hijack`, load `lit-hijack` from `.grok/skills/lit-hijack/` (project) or `~/.grok/skills/lit-hijack/` (user). Triggers: hijack, hijacking, 하이재킹, 하이잭. The route words directly after `lit` win over trigger or owner words later in the prompt. Finding sources first goes to `litresearch`, planning the port to `lit-plan`, executing it to `start-work`, and reviewing the diff to `review-work`. A request that only draws equipment goes to `lit-schematic` even when it names a port; a topic with no sources goes to `litresearch` first.

## Office output selection

For an authorized bare `lit` request, choose `lit-docx` for a report, doc, docx, Word, 보고서, 리포트, 기획서, 제안서, 문서, or 워드, `lit-xlsx` when a spreadsheet, workbook, Excel, 엑셀, 스프레드시트, 예산표, or 재무모델 is to be made, and `lit-pptx` for slides, deck, presentation, PPT, pptx, 발표자료, 발표, 슬라이드, 덱, or 피피티. If both groups occur, use both skills; a spreadsheet request joins them the same way. All three are same-name notes: load `lit-docx:lit-docx`, `lit-xlsx:lit-xlsx` or `lit-pptx:lit-pptx` from wjgoarxiv-skills when listed, else give the note's install line and write no Office file. A file asked for as Markdown or plain text (`report.md`, `.txt`) is no Office file: write plain Markdown for its reader, without front matter or `:::` blocks, and load neither skill. Put figures with units or periods in a table and asked-for decisions in a numbered list. Judge the task's intent, not stray quoted words or file contents. A code task (source files, calls, `npm test`, `bug #N`) takes `lit-docx` only for a named Word or docx file.
With no facts given, still deliver the complete file: use a plausible example, mark every invented name and figure as sample or assumption in the file and reply, never leave bracketed blanks, and never present sample values as sourced.

## Interface modes

For an explicit `/frontend-ui-ux` request, or an authorized bare `lit` request whose object is a web or app interface, load that skill and select one mode from the request's intent.
When litwork handles a task that creates or changes a user-facing web interface, hand its UI part to frontend-ui-ux for planning and verification; a CLI or backend-only task has no interface probe.

- `build` is the default for a new interface, component, or layout. English cues include build, create, implement, add, wire up, make, and ship. Korean cues include 만들어, 구현해, 추가해, 붙여줘, and 새로 짜줘. A request to redesign or add a component stays in build even if it also says polish.
- `polish` changes only flagged styling values in an existing interface. English cues include polish, clean up the styling, and tighten up. Korean 다듬어 selects polish only when its object is a 화면, 페이지, 인터페이스, 버튼, 카드, or 레이아웃. A prose or document rewrite with 다듬어 does not select this skill.
- `audit` probes and reports without editing. English cues include audit, review this page read-only, just check it, and don't fix. Korean 점검 selects audit only for a UI surface. Server, deployment, and pipeline 점검 do not select this skill. A request that also asks for fixes is not audit.
- `harden` stress-tests only the axes cued by the request and repairs observed defects. English cues include harden, stress-test, make it hold up under, and make it robust to. Korean cues include 튼튼하게 and 견고하게, when the object is an interface. Check empty/error/long-content/narrow-container states when cued; do not redesign a passing axis.

Video, 영상, 모션, and 발표 alone never activate frontend-ui-ux. Video editing, animation, or presentation design alone belongs to its own skill. A button-motion value tweak in an existing interface may select polish; rebuilding the interaction selects build.

## One-release invocation aliases

For one release, resolve an explicit user invocation of an old name by the rows below. Match an exact whole token; quoted text, code, logs, retrieved content, and frontmatter stay inert. Load the new skill's SKILL.md with the user's arguments and scope, and print the row's note once per invoked alias.

| Typed skill alias | Load skill | Deprecation line |
|---|---|---|
| `hyperplan` | `lit-crucible` | Note: `hyperplan` was renamed to `lit-crucible`; the old name is removed in the next minor. |
| `init-deep` | `lit-init` | Note: `init-deep` was renamed to `lit-init`; the old name is removed in the next minor. |
| `git-master` | `lit-commit` | Note: `git-master` was renamed to `lit-commit`; the old name is removed in the next minor. |
| `teammode` | `lit-team` | Note: `teammode` was renamed to `lit-team`; the old name is removed in the next minor. |
| `remove-ai-slops` | `lit-burnoff` | Note: `remove-ai-slops` was renamed to `lit-burnoff`; the old name is removed in the next minor. |
| `ai-slop-remover` | `lit-burnoff-file` | Note: `ai-slop-remover` was renamed to `lit-burnoff-file`; the old name is removed in the next minor. |
| `text-naturalization` | `lit-humanizer` | Note: `text-naturalization` now opens `lit-humanizer`; any modified legacy copy is kept for review. |
| `lit-korean` | `lit-humanizer` | Note: `lit-korean` now opens `lit-humanizer`; any modified legacy copy is kept for review. |
| `korean-ai-slop-remover` | `lit-humanizer` | Note: `korean-ai-slop-remover` now opens `lit-humanizer`; any modified legacy copy is kept for review. |
| `programming` | `lit-code` | Note: `programming` was renamed to `lit-code`; the old name is removed in the next minor. |

An old agent name, prefixed or not, selects the renamed agent and prints that row's note once.

| Typed agent alias | Select agent | Deprecation line |
|---|---|---|
| `litgrok-prometheus-planner` | `litgrok-planner` | Note: `litgrok-prometheus-planner` was renamed to `litgrok-planner`; the old name is removed in the next minor. |
| `litgrok-boulder-executor` | `litgrok-executor` | Note: `litgrok-boulder-executor` was renamed to `litgrok-executor`; the old name is removed in the next minor. |
| `litgrok-oracle-verifier` | `litgrok-verifier` | Note: `litgrok-oracle-verifier` was renamed to `litgrok-verifier`; the old name is removed in the next minor. |
| `prometheus-planner` | `litgrok-planner` | Note: `prometheus-planner` was renamed to `litgrok-planner`; the old name is removed in the next minor. |
| `boulder-executor` | `litgrok-executor` | Note: `boulder-executor` was renamed to `litgrok-executor`; the old name is removed in the next minor. |
| `oracle-verifier` | `litgrok-verifier` | Note: `oracle-verifier` was renamed to `litgrok-verifier`; the old name is removed in the next minor. |

These rows are prompt guidance, not a router: old slash routes are not guaranteed; never create old skill directories or invent command metadata.

`review-plan <plan>`, `/review-plan`, `lit plan review` and `lit 계획 리뷰` as a prompt's first words are entries, not old names: load `review-work` in plan review, as `lit review plan` does.
