# Executable plan schema

This is the LitGrok document format shared by `lit-plan` and `start-work`. It is a workflow artifact, not a Grok Build host schema. A plan must be detailed enough to execute but must not pretend that approval or implementation has occurred.

## Record

```yaml
objective: string
scope:
  included: [path-or-surface]
  excluded: [path-or-surface]
constraints: [string]
evidence:
  baseline: [receipt]
  unknowns: [question]
steps:
  - id: string
    outcome: string
    paths: [path]
    method: string
    dependencies: [step-id]
    verification: [command-or-observation]
    rollback: string
verification:
  focused: [command-or-probe]
  full: [command-or-probe]
  real_surface: [probe]
approval_state: draft | approved | superseded | blocked
```

## Field rules

For mechanical validation, serialize this same record as JSON without changing its keys or value types, then run `scripts/validate-plan.mjs <plan.json>` from the `lit-plan` directory. JSON is the checker's interchange format; it is not a Grok Build configuration schema.

`objective` states one observable end condition. It does not describe activity such as “improve code.” `scope.included` names authorized repository paths or host surfaces. `scope.excluded` captures nearby work that must remain untouched. `constraints` preserves explicit safety, compatibility, release, and evidence boundaries.

`evidence.baseline` records current behavior, relevant tests, dirty-tree state, and host facts. `evidence.unknowns` contains only questions that can materially change the method or scope. Resolve cheap read-only questions during planning; leave only genuine decisions.

Each step owns one outcome. `paths` must be precise enough to prevent sibling or unrelated edits. `method` describes the minimum viable approach without embedding a large speculative patch. `dependencies` form an acyclic order. `verification` proves that step's outcome. `rollback` names a safe reversal or explains why the step is non-mutating.

The top-level `verification` separates fast feedback, full product gates, and the real host surface the user touches. Do not treat a unit test as a substitute for installation, pack, rendering, or runtime evidence when the plan changes those paths.

`approval_state` is authoritative for execution. `draft` waits for the user: a typed `start-work` or `yes` approves it. `approved` permits only the recorded scope. `superseded` points to a newer plan. `blocked` names the missing authority or external state.

## Invariants

- The objective, scope, and constraints do not contradict one another.
- Every included path belongs to the authorized product.
- Every step changes or verifies something necessary to the objective.
- Every mutation has a focused check and a cleanup or rollback story.
- A step that adds a way to write, replace, or delete says in `method` (`What to do` in a Markdown row) what user data it can destroy and what the program does then: its own data file as the target (also by another path or a link), a file that already exists, a write cut short. Its `verification` tries the own-data case. A force option never covers the program's own data. When losing data is the purpose, the step and the closing message say what is lost. A backup, question, or option nobody asked for is offered in the closing message, not planned.
- Destructive, publishing, trust, credential, or host-config actions require explicit authority even if a plan mentions them.
- A dirty working tree is preserved and classified before overlapping edits.
- Unsupported host schemas are blockers, not implementation opportunities.
- Approval covers the recorded plan revision only.

## Example

```yaml
objective: "Install the packaged tree idempotently into a temporary project"
scope:
  included: ["bin/installer.mjs", "test/installer.test.mjs"]
  excluded: ["registry publish", "user host config"]
constraints:
  - "preserve foreign files"
  - "dry-run must not mutate"
evidence:
  baseline:
    - "focused installer test exit 1 on missing whole-tree behavior"
  unknowns: []
steps:
  - id: "installer-tree"
    outcome: "walk every packaged payload file"
    paths: ["bin/installer.mjs", "test/installer.test.mjs"]
    method: "reuse the existing payload walk and conflict preflight"
    dependencies: []
    verification: ["node --test test/installer.test.mjs"]
    rollback: "revert the two scoped files"
verification:
  focused: ["node --test test/installer.test.mjs"]
  full: ["npm test"]
  real_surface: ["install into validated temporary project and inventory files"]
approval_state: approved
```

## Validation

### Scope roots

A todo may name an absolute path outside the project only when a column-zero line of the form `Scope roots: <path> (<actions>)` covers it, for example `Scope roots: /srv/shared/fixtures (read)`. `<path>` is an existing folder and `<actions>` is a comma list such as `read`, `write` or `execute`; ask the user for anything beyond `read`. `node scripts/scaffold-plan.mjs --check plans/<slug>.md` lists every uncovered outside folder with the exact line to paste, and the Stop plan gate blocks a plan written this turn on the same finding (within its two-block cap). Paths inside fenced blocks and commands quoted in inline code (a span holding a space) do not count; a span that is one path does. When the nearest existing folder is the filesystem root, a top-level folder or the home folder, the check names a problem instead of a line: pick a narrower folder.

### Orchestration

A plan states who runs each row before the run starts. It is delegating when it has a `## Orchestration` section or a row's `Parallelization:` line hands the row to a `spawn_subagent` child, a `workflow` run, `lit-team` or a herdr pane. Rows that share a wave stay with the main session, which may run them one after another, and so does a row the user answers. A plan the main session runs alone keeps the skeleton's single line `Orchestration: single lane`. The check applies only to delegating plans and single-lane lines, so a plan written before this rule passes as it did, and `start-work` starts it as before.

A delegating plan carries two parts:

- The `Dependency matrix` table (under `### Dependency matrix` in the execution strategy, or its own `## Dependency matrix`) with the columns `Row | Needs first | Same lane as | Runs with | Who else must act` and a line for every row. A `Row` cell may name a list or a range (`2, 3`, `rows 4 to 6`, `F1–F4`); a range wider than 200 rows is ignored. Two rows with the same `Same lane as` value (one checkout, one real host) run one after the other.
- A `## Orchestration` section with seven `###` parts, each with content (`none` is an answer):
  - `Executors`: a table `Row | Executor | Why | Fallback` covering every row. The executors Grok Build has are the main session; a `spawn_subagent` child (general-purpose, explore, plan or a `.grok/agents/<name>.md` definition; depth one, so the child runs its row itself); one `workflow` run, whose line says it runs only on the user's own word; `lit-team`; a herdr pane, whose line says it applies only when `HERDR_ENV=1`; and the user. Every row handed to a child, a workflow, `lit-team` or a pane names a fallback that is itself one of these executors, usually the main session.
  - `Isolation`: which checkout or worktree each lane writes, and which paths stay off limits.
  - `Concurrency`: what may run at the same time; one test suite per checkout at a time.
  - `Hand-back`: how each result returns (a child's summary through `get_command_or_subagent_output`, a file path) and where the main session saves it.
  - `Watchdog`: how long a quiet member waits, the one `resume_from` nudge, and who takes the row over.
  - `Courier rows`: `none`, or a table with at least `Row | Question | Answer file | Default` (add `Where to ask` and `Meanwhile` when they help) for a row that waits on someone outside the session; the default is what happens when nobody answers.
  - `Guard notes`: what every member is forbidden to do (commit, push, print the environment) and which rows need the user.

`node scripts/scaffold-plan.mjs --check plans/<slug>.md` prints one line per gap, naming the missing part and the fix.

Before presenting the plan, check that each referenced path exists or is explicitly marked to be created, each command has a working directory, each count has a source, and each real-surface probe avoids external side effects. The plan subagent has no shell and no edits, so its claims must come from supplied evidence or read/list/search inspection rather than invented command output.
