// The lit-adhd record collector behind `node scripts/rewind.mjs`. It reads what is on disk for
// every worktree of this repo (plan rows, handoff headings and `## Next`, Grok Build session records
// with LitGrok's liveness records, git log, and herdr when HERDR_ENV=1) and returns one redacted,
// capped JSON brief. A source that is not
// there reads `unknown`; nothing is inferred. Its one write is the verdict cursor (when the user
// last looked) under `.grok/litgrok/adhd/`; `go` re-collects the brief and continues the offered step. There is no litgoal ledger, workflow stack or start-work state file
// in Grok Build, so those sources stay `unknown` and the next step degrades to plans.

import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { closeSync, constants, fstatSync, lstatSync, openSync, readSync, readdirSync } from "node:fs";
import { homedir } from "node:os";
import { basename, isAbsolute, join, relative, resolve } from "node:path";

import { planLinesOutsideFences, parsePlanTaskRows } from "./plan-task-rows.mjs";
import { insideInstallFolder, resolveProjectStateRoot } from "./project-state-root.mjs";
import { buildBoard, renderBoard } from "./board.mjs";
import { renderBrief } from "./brief.mjs";
import { readCursor, writeCursor } from "./suggest.mjs";
import { nextCursor, renderVerdict } from "./verdict.mjs";
import { aggregateProgress, clipToWidth, displayWidth, progressOf } from "./gauge.mjs";
import { buildJourney, droppedStatusOf, parseHandoffJourney, parseNorthStar, renderJourney, renderJourneyMarkdown, summaryKoOf } from "./journey.mjs";
import { chooseNextStep } from "./next-step.mjs";
import { makeRedactor } from "./redact.mjs";
import { findSessions, makeBudget, readJsonlHeadTail, sessionRecord } from "./transcripts.mjs";

const SMALL_FILE_BYTES = 1024 * 1024;
const HERDR_TIMEOUT_MS = 2000;
const GIT_TIMEOUT_MS = 5000;
const DEFAULT_SINCE = "7d";
const DEFAULT_MAX = 12;
const NAME_MAX = 90;
const PLAN_LIMIT = 8;
const STALE_MS = 7 * 86_400_000;
const STALE_READS = 6;
const TITLE_MAX = 48;

/** `7d`, `12h`, `30m` in milliseconds, or null. */
export const parseSince = (text) => {
  const match = /^(\d{1,4})([dhm])$/u.exec(String(text ?? ""));
  if (!match) return null;
  return Number(match[1]) * { d: 86_400_000, h: 3_600_000, m: 60_000 }[match[2]];
};

const readSmallFile = (path, budget) => {
  let fd;
  try {
    if (!lstatSync(path).isFile()) return null;
    fd = openSync(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0));
    const { size } = fstatSync(fd);
    const length = Math.min(size, SMALL_FILE_BYTES, budget.limit - budget.used);
    if (length < size) budget.exhausted = budget.exhausted || length < Math.min(size, SMALL_FILE_BYTES);
    const buffer = Buffer.alloc(Math.max(0, length));
    const read = length > 0 ? readSync(fd, buffer, 0, length, 0) : 0;
    budget.used += read;
    return buffer.subarray(0, read).toString("utf8");
  } catch {
    return null;
  } finally {
    if (fd !== undefined) closeSync(fd);
  }
};
const entries = (directory) => {
  try {
    return readdirSync(directory, { withFileTypes: true });
  } catch {
    return null;
  }
};

const defaultExec = (file, args, options) => execFileSync(file, args, { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"], ...options });

const worktreesOf = (cwd, exec) => {
  try {
    const out = exec("git", ["worktree", "list", "--porcelain"], { cwd, timeout: GIT_TIMEOUT_MS });
    const paths = out.split("\n").filter((line) => line.startsWith("worktree ")).map((line) => line.slice(9).trim()).filter(Boolean);
    return paths.length ? paths : null;
  } catch {
    return null;
  }
};

// A plan scaffold nobody filled in: a row that is still a `<placeholder>`, or every row the same.
// A `<version>` inside inline code is the plan's own text, not a placeholder.
const isTemplate = (rows) => rows.some((row) => /<[^<>]{1,40}>/u.test(row.text.replace(/`[^`]*`/gu, ""))) || (rows.length > 1 && new Set(rows.map((row) => row.text.trim())).size === 1);
const mtimeOf = (path) => {
  try {
    return lstatSync(path).mtimeMs;
  } catch {
    return null;
  }
};

// A plan's name for a reader: its first `# ` heading, else its file name without the date and dashes.
const planTitle = (text, fileName, redact, max = TITLE_MAX) => {
  const heading = planLinesOutsideFences(text).map(({ line }) => /^#\s+(.+?)\s*#*\s*$/u.exec(line)?.[1]).find(Boolean);
  const fallback = fileName.replace(/\.md$/u, "").replace(/^\d{4}-\d{2}-\d{2}[-_]?/u, "").replace(/[-_]+/gu, " ").trim();
  return clipToWidth(redact(heading || fallback || fileName), max);
};

const redactNorthStar = (star, redact) => ({
  heading: clipToWidth(redact(star.heading), NAME_MAX),
  measures: star.measures.map((measure) => ({ ...measure, name: clipToWidth(redact(measure.name), 40), bar: clipToWidth(redact(measure.bar), 40) })),
  notes: star.notes.map((note) => ({ ...note, text: clipToWidth(redact(note.text), 60) })),
});

// Every plan changed inside the window, open or finished; a finished one has no current item. A plan
// outside the window stays out of the roadmap, and one the read budget cannot cover is not read
// either: both are counted in `skipped` so the brief can say so. A few plans outside the window are
// still read for one fact, whether rows are left in them, so the board can say which plan stalled.
const plansIn = (root, budget, redact, local, sinceMs, now) => {
  const list = entries(join(root, "plans"));
  if (!list) return null;
  let skipped = 0;
  const outside = [];
  const plans = list.filter((entry) => entry.isFile() && entry.name.endsWith(".md")).sort((a, b) => a.name.localeCompare(b.name)).flatMap((entry) => {
    const path = join(root, "plans", entry.name);
    const changedMs = mtimeOf(path);
    if (changedMs === null || now - changedMs > sinceMs || budget.used >= budget.limit) {
      skipped += 1;
      if (changedMs !== null && now - changedMs <= sinceMs) budget.exhausted = true;
      else if (changedMs !== null) outside.push({ path, name: entry.name, changedMs });
      return [];
    }
    const text = readSmallFile(path, budget);
    if (text === null) return [];
    const rows = parsePlanTaskRows(text);
    if (!rows.length || isTemplate(rows)) return [];
    const open = rows.filter((row) => !row.checked);
    const done = rows.length - open.length;
    const summaryKo = summaryKoOf(text);
    const dropped = droppedStatusOf(text);
    const northStar = parseNorthStar(text, rows);
    return [{
      worktree: redact(root),
      plan: `plans/${entry.name}`,
      title: planTitle(text, entry.name, redact),
      // The journey map's name for the plan: the same heading, long enough to keep a scaffold's ` — Work Plan` whole so it can be dropped.
      fullTitle: planTitle(text, entry.name, redact, NAME_MAX),
      summaryKo: summaryKo ? clipToWidth(redact(summaryKo), NAME_MAX) : null,
      // A plan whose `Status:` line says it was dropped is history, not open work.
      ...(dropped ? { dropped } : {}),
      // Only rows marked `IMPOSSIBLE:` left open: nothing the user can answer moves this plan.
      ...(open.length && open.every((row) => row.impossible) ? { impossibleOnly: true, impossible: clipToWidth(redact(open[0].impossible), NAME_MAX) } : {}),
      ...(northStar ? { northStar: redactNorthStar(northStar, redact) } : {}),
      local,
      changedMs,
      complete: open.length === 0,
      rows: rows.map((row) => ({ checked: row.checked, title: clipToWidth(redact(row.text), NAME_MAX) })),
      current: open.length ? clipToWidth(redact(open[0].text), NAME_MAX) : null,
      progress: progressOf(done, rows.length, open.map((row) => clipToWidth(redact(row.text), NAME_MAX))),
    }];
  });
  // Newest first, so the plans that stalled most recently are the ones read.
  const stale = outside.sort((a, b) => b.changedMs - a.changedMs).slice(0, STALE_READS).flatMap(({ path, name, changedMs }) => {
    if (budget.used >= budget.limit) return [];
    const text = readSmallFile(path, budget);
    const rows = text === null ? [] : parsePlanTaskRows(text);
    if (!rows.length || isTemplate(rows) || droppedStatusOf(text)) return [];
    const open = rows.filter((row) => !row.checked).length;
    return open ? [{ worktree: redact(root), plan: `plans/${name}`, title: planTitle(text, name, redact), local, changedMs, open }] : [];
  });
  return { plans, skipped, stale };
};

// The items under a `## Next` heading of a handoff, the fallback next step when no plan has one.
const nextItemsOf = (text, redact) => {
  const lines = text.split("\n");
  const start = lines.findIndex((line) => /^#{2,3} Next\s*$/iu.test(line.trim()));
  if (start === -1) return [];
  const items = [];
  for (const line of lines.slice(start + 1)) {
    if (/^#{1,3} /u.test(line)) break;
    const item = /^\s*(?:[-*]|\d+\.)\s+(.+)$/u.exec(line)?.[1]?.trim();
    if (item) items.push(clipToWidth(redact(item), NAME_MAX));
    if (items.length === 5) break;
  }
  return items;
};

// A session's liveness record, written by LitGrok's hooks under `.grok/litgrok/liveness/`.
const LIVENESS_STALE_MS = 15 * 60_000;
const livenessOf = (roots, sessionId, budget) => {
  const key = createHash("sha256").update(sessionId).digest("hex").slice(0, 32);
  for (const root of roots) {
    const text = readSmallFile(join(root, ".grok", "litgrok", "liveness", `${key}.json`), budget);
    if (text === null) continue;
    try {
      const record = JSON.parse(text);
      if (record?.sessionId === sessionId && ["alive", "idle", "ended"].includes(record.state) && Number.isFinite(Date.parse(record.at))) {
        return { state: record.state, atMs: Date.parse(record.at) };
      }
    } catch {
      // A torn or foreign record says nothing.
    }
  }
  return null;
};

// Grok Build handoff policy: `.handoff/HANDOFF.md`, else a root `HANDOFF.md` on explicit request,
// else a root `HANDOFF*.md` for compatibility.
const handoffsOf = (root, budget, redact, local) => {
  const candidates = [join(root, ".handoff", "HANDOFF.md"), join(root, "HANDOFF.md")];
  const found = [];
  for (const path of candidates) {
    const text = readSmallFile(path, budget);
    if (text !== null) found.push({ file: path.slice(root.length + 1), text });
  }
  if (!found.length) {
    for (const entry of entries(root) ?? []) {
      if (entry.isFile() && /^HANDOFF.*\.md$/u.test(entry.name)) {
        const text = readSmallFile(join(root, entry.name), budget) ?? "";
        found.push({ file: entry.name, text });
      }
    }
  }
  return found.map(({ file, text }) => {
    const headings = text.split("\n").slice(0, 40).filter((line) => /^#{1,3} /u.test(line)).map((line) => clipToWidth(redact(line), 100));
    return { worktree: redact(root), file, local, headings, next: local ? nextItemsOf(text, redact) : [] };
  });
};

const commitsOf = (root, sinceMs, now, exec, redact) => {
  try {
    const since = new Date(now - sinceMs).toISOString();
    const branch = exec("git", ["rev-parse", "--abbrev-ref", "HEAD"], { cwd: root, timeout: GIT_TIMEOUT_MS }).trim();
    const out = exec("git", ["log", `--since=${since}`, "--max-count=20", "--format=%H%x09%cI%x09%s"], { cwd: root, timeout: GIT_TIMEOUT_MS });
    return out.split("\n").filter(Boolean).map((line) => {
      const [hash, at, ...subject] = line.split("\t");
      return { worktree: redact(root), branch: redact(branch), hash: hash.slice(0, 7), at, atMs: Date.parse(at), subject: clipToWidth(redact(subject.join("\t")), 100) };
    });
  } catch {
    return null;
  }
};

// Changes nobody committed yet and commits not pushed to the upstream, per worktree. A count git
// cannot give (no repository, no upstream) is null, never zero.
const gitCount = (exec, root, args) => {
  try {
    return exec("git", args, { cwd: root, timeout: GIT_TIMEOUT_MS });
  } catch {
    return null;
  }
};
const worktreeStateOf = (root, exec, redact, local) => {
  const status = gitCount(exec, root, ["status", "--porcelain=v1", "--untracked-files=normal"]);
  const ahead = gitCount(exec, root, ["rev-list", "--count", "@{upstream}..HEAD"]);
  return {
    worktree: redact(root),
    local,
    uncommitted: status === null ? null : status.split("\n").filter((line) => line.trim()).length,
    unpushed: ahead === null || !/^\d+\s*$/u.test(ahead) ? null : Number(ahead.trim()),
  };
};

const herdrAgent = (agent, env, redact) => ({
  status: typeof agent?.agent_status === "string" ? agent.agent_status : "unknown",
  pane: typeof agent?.pane_id === "string" ? clipToWidth(redact(agent.pane_id), 40) : "unknown",
  id8: typeof agent?.agent_session?.value === "string" ? agent.agent_session.value.slice(0, 8) : null,
  // The name and pane title are what the journey map's "running" section shows for an agent it counts.
  agent: typeof agent?.agent === "string" ? clipToWidth(redact(agent.agent), 40) : null,
  title: typeof agent?.terminal_title_stripped === "string" ? clipToWidth(redact(agent.terminal_title_stripped), NAME_MAX) : null,
  self: Boolean(env.HERDR_PANE_ID) && agent?.pane_id === env.HERDR_PANE_ID,
});

// herdr lists every agent on the machine; only one whose working folder sits inside this repository's
// worktrees belongs to this brief. An agent with no readable folder, or a line herdr did not give as JSON, is
// left out, so another project's work never counts as "running here".
const insideRoots = (folder, roots) => typeof folder === "string" && folder !== "" && roots.some((root) => {
  const away = relative(resolve(root), resolve(folder));
  return away === "" || (!away.startsWith("..") && !isAbsolute(away));
});

const herdrOf = (env, exec, redact, roots) => {
  if (env.HERDR_ENV !== "1") return { status: "unknown", agents: [] };
  try {
    const out = exec("herdr", ["agent", "list"], { timeout: HERDR_TIMEOUT_MS });
    let listed;
    try {
      listed = JSON.parse(out)?.result?.agents;
    } catch {
      listed = null;
    }
    if (!Array.isArray(listed)) return { status: "ok", agents: [] };
    const here = listed.filter((agent) => insideRoots(agent?.cwd, roots) || insideRoots(agent?.foreground_cwd, roots));
    return { status: "ok", agents: here.slice(0, 20).map((agent) => herdrAgent(agent, env, redact)) };
  } catch {
    return { status: "unknown", agents: [] };
  }
};

const known = (list) => (list === null ? "unknown" : "ok");
const statusRank = { "waiting-on-user": 0, active: 1, idle: 2, done: 3, ended: 4, unknown: 5 };

// A SessionEnd record is a stop record, so that session reads `done` at any age. A fresh record also
// says whether the session is working (`active`) or waiting at a turn end (`idle`); a question the
// session asked still wins, and an old record leaves the transcript's own reading.
const statusFrom = (status, live, now) => {
  if (!live || status === "waiting-on-user") return status;
  if (live.state === "ended") return "done";
  if (now - live.atMs > LIVENESS_STALE_MS) return status;
  return live.state === "idle" ? "idle" : "active";
};

// The project's start-work run, from `.grok/litgrok/start-work/run.json` (one file, the last run). An
// active run is what runs now, with the steps parked under it; a run the user cancelled inside the window
// is a question: start it again? Anything else (completed, ended, another schema) is not on the map.
const RUN_SCHEMA = "litgrok.start-work-run/v1";
const runOf = (roots, budget, now, sinceMs) => {
  for (const root of roots) {
    const text = readSmallFile(join(root, ".grok", "litgrok", "start-work", "run.json"), budget);
    if (text === null) continue;
    let state;
    try {
      state = JSON.parse(text);
    } catch {
      continue;
    }
    if (state?.schema !== RUN_SCHEMA || typeof state.plan !== "string" || !state.plan) continue;
    const plan = `plans/${basename(state.plan)}`;
    if (state.status === "active") return { run: { plan, parked: Array.isArray(state.parked) ? state.parked.length : 0, paused: state.paused === true }, cancelled: null };
    const atMs = Date.parse(state.cancelledAt);
    if (state.status === "cancelled" && Number.isFinite(atMs) && now - atMs <= sinceMs) return { run: null, cancelled: { plan, atMs } };
    return { run: null, cancelled: null };
  }
  return { run: null, cancelled: null };
};

// The HANDOFF the journey reads: `.handoff/HANDOFF.md`, else a root `HANDOFF.md` (Grok Build's handoff policy).
// A lane's report is only checked for existence, never read.
const reportExists = (path) => {
  try {
    return lstatSync(path).isFile();
  } catch {
    return false;
  }
};
const handoffOf = (start, budget, redact, home) => {
  for (const file of [join(start, ".handoff", "HANDOFF.md"), join(start, "HANDOFF.md")]) {
    const text = readSmallFile(file, budget);
    if (text === null) continue;
    const parsed = parseHandoffJourney(text);
    const handoff = {
      title: parsed.title ? clipToWidth(redact(parsed.title), 160) : null,
      steps: parsed.steps.map((step) => ({ ...step, text: clipToWidth(redact(step.text), 160) })),
      lanes: parsed.lanes.map((lane) => {
        const path = lane.report ? (lane.report.startsWith("~/") ? join(home, lane.report.slice(2)) : isAbsolute(lane.report) ? lane.report : join(start, lane.report)) : null;
        return { id: clipToWidth(redact(lane.id), 8), work: clipToWidth(redact(lane.work), 40), report: path ? reportExists(path) : null };
      }),
    };
    return { text, pointer: parsed.northStarPointer, handoff, changedMs: mtimeOf(file) };
  }
  return null;
};

// Commits a worktree holds that its upstream does not: every worktree read above, plus each `.worktrees/<dir>`
// the HANDOFF names that holds its own `.git`, so a folder that is not a repository still sees its lanes' commits.
// Read with `rev-list` only, never `status`, so no index lock is taken in a worktree another session uses.
const WORKTREE_MENTION = /(?<![A-Za-z0-9_/-])(\.?worktrees\/[A-Za-z0-9_-][A-Za-z0-9._-]{0,79})/gu;
const PUSH_MENTIONS_MAX = 24;
const pushesOf = (start, worktreeState, handoffText, exec, redact) => {
  const seen = new Set();
  const out = [];
  for (const item of worktreeState) {
    const name = clipToWidth(redact(basename(item.worktree)), 40);
    seen.add(name);
    if (item.unpushed > 0) out.push({ name, ahead: item.unpushed });
  }
  const mentions = handoffText ? [...new Set([...handoffText.matchAll(WORKTREE_MENTION)].map((match) => match[1].replace(/\.+$/u, "")))].slice(0, PUSH_MENTIONS_MAX) : [];
  for (const mention of mentions) {
    const tree = join(start, mention);
    const name = clipToWidth(redact(basename(tree)), 40);
    if (seen.has(name)) continue;
    seen.add(name);
    if (mtimeOf(join(tree, ".git")) === null) continue;
    const ahead = Number.parseInt(gitCount(exec, tree, ["rev-list", "--count", "@{upstream}..HEAD"]) ?? "", 10);
    if (ahead > 0) out.push({ name, ahead });
  }
  return out;
};

/**
 * Collects the brief. Options: `cwd`, `here` (cwd only), `since` (`7d`), `max` (12), `sessionId`
 * (this session, for the next step and waiting state), `env`, `now`, `exec` (git/herdr runner).
 */
export const collectRewind = ({
  cwd = process.cwd(),
  here = false,
  since = DEFAULT_SINCE,
  max = DEFAULT_MAX,
  sessionId = null,
  env = process.env,
  now = Date.now(),
  exec = defaultExec,
  budgetBytes = undefined,
} = {}) => {
  // Grok Build hands every tool shell this session's id, so the session drawing the card knows itself.
  if (!sessionId && /^[A-Za-z0-9._:-]{1,160}$/u.test(env.GROK_SESSION_ID ?? "")) sessionId = env.GROK_SESSION_ID;
  const home = env.HOME || homedir();
  const redact = makeRedactor({ env, home });
  const budget = makeBudget(budgetBytes);
  const sinceMs = parseSince(since) ?? parseSince(DEFAULT_SINCE);
  const limit = Number.isInteger(max) && max > 0 ? Math.min(max, 50) : DEFAULT_MAX;
  const start = resolve(cwd);
  const stateRoot = resolveProjectStateRoot(start);
  const listed = here ? null : worktreesOf(start, exec);
  const roots = [...new Set([start, ...(here ? [] : listed ?? [stateRoot])])];
  const isLocal = (root) => resolve(root) === stateRoot || resolve(root) === start;

  const collectEach = (read) => {
    const results = roots.map(read);
    return results.every((value) => value === null) ? null : results.flatMap((value) => value ?? []);
  };
  // Plans and handoffs are small and say what is left, so they are read before any transcript can
  // spend the read budget.
  const planReads = roots.map((root) => plansIn(root, budget, redact, isLocal(root), sinceMs, now));
  const allPlans = planReads.every((read) => read === null) ? null : planReads.flatMap((read) => read?.plans ?? []);
  // A dropped plan is not open work: it leaves the roadmap and the stale reminders, and the map lists it once.
  const plans = allPlans === null ? null : allPlans.filter((plan) => !plan.dropped || plan.complete);
  const plansSkipped = planReads.reduce((sum, read) => sum + (read?.skipped ?? 0), 0);
  const staleOutside = planReads.flatMap((read) => read?.stale ?? []);
  const handoffs = roots.flatMap((root) => handoffsOf(root, budget, redact, isLocal(root)));

  const storeDir = join(env.GROK_CONFIG_DIR || join(home, ".grok"), "sessions");
  const found = findSessions(storeDir, roots);
  const sessions = [];
  // Coverage: every session folder found is either read, outside the window, or not read for a
  // named reason, so the verdict never says "nothing to do" over records it did not open.
  const notRead = { budget: 0, limit: 0, unreadable: 0 };
  for (const [index, dir] of found.dirs.entries()) {
    if (sessions.length >= limit || budget.exhausted) {
      // Folders older than the window would not have been listed anyway; count only the rest.
      notRead[budget.exhausted ? "budget" : "limit"] += found.dirs.slice(index).filter((path) => {
        const changed = mtimeOf(path);
        return changed === null || now - changed <= sinceMs;
      }).length;
      break;
    }
    const session = sessionRecord(dir, { redact, now, budget });
    if (!session) {
      notRead.unreadable += 1;
      continue;
    }
    if (session.lastMs !== null && now - session.lastMs > sinceMs) continue;
    if (here && session.cwd && resolve(session.cwd).normalize("NFC") !== start.normalize("NFC")) continue;
    session.status = statusFrom(session.status, livenessOf(roots, session.sessionId, budget), now);
    sessions.push(session);
  }

  const commits = collectEach((root) => commitsOf(root, sinceMs, now, exec, redact));
  const worktreeState = roots.map((root) => worktreeStateOf(root, exec, redact, isLocal(root)));
  const herdr = herdrOf(env, exec, redact, roots);

  // A session waits on the user when it asked something.
  for (const session of sessions) {
    session.progress = progressOf(null, null);
    session.done.commits = (commits ?? [])
      .filter((commit) => session.lastMs !== null && Date.parse(session.started) <= commit.atMs && commit.atMs <= session.lastMs + 5 * 60_000
        && (session.branch === "unknown" || commit.branch === session.branch))
      .slice(0, 5)
      .map(({ hash, subject }) => ({ hash, subject }));
  }
  sessions.sort((a, b) => statusRank[a.status] - statusRank[b.status] || (b.lastMs ?? 0) - (a.lastMs ?? 0));

  // Plans touched inside the window are listed, this worktree's first, open before finished, then the
  // most recently changed, up to a short cap; plansIn already left out every plan outside the window.
  // The roadmap gauge counts this worktree only, since a sum over unrelated branches measures nothing.
  const droppedPlans = (allPlans ?? []).filter((plan) => plan.dropped && !plan.complete && plan.local).map(({ plan, title, dropped }) => ({ plan, title, dropped }));
  const orderedPlans = (plans ?? []).sort((a, b) => Number(b.local) - Number(a.local) || Number(a.complete) - Number(b.complete) || (b.changedMs ?? 0) - (a.changedMs ?? 0));
  const shownPlans = orderedPlans.slice(0, PLAN_LIMIT);
  const roadmapItems = orderedPlans.filter((plan) => plan.local).map((plan) => plan.progress);
  const data = {
    version: 1,
    generatedAt: new Date(now).toISOString(),
    scope: { here, since: sinceMs === parseSince(since) ? since : DEFAULT_SINCE, max: limit, worktrees: roots.map(redact) },
    sources: {
      transcripts: found.status,
      plans: known(plans),
      handoffs: handoffs.length ? "ok" : "unknown",
      git: known(commits),
      herdr: herdr.status,
    },
    budget: { bytesRead: budget.used, limit: budget.limit, exhausted: budget.exhausted },
    coverage: { found: found.dirs.length, notRead },
    summary: {
      sessions: sessions.length,
      waitingOnUser: sessions.filter((session) => session.status === "waiting-on-user").length,
      active: sessions.filter((session) => session.status === "active").length,
      idle: sessions.filter((session) => session.status === "idle").length,
      done: sessions.filter((session) => session.status === "done").length,
    },
    sessions: sessions.map(({ cwd: _cwd, lastMs: _lastMs, sessionId: id, ...rest }) => ({ ...rest, self: Boolean(sessionId) && id === sessionId })),
    roadmap: {
      plans: shownPlans,
      plansOmitted: orderedPlans.length - shownPlans.length,
      plansDone: orderedPlans.filter((plan) => plan.complete).length,
      plansSkipped,
      // Plans with rows left that nobody touched for a week, inside the window or outside it.
      stalePlans: [
        ...orderedPlans.filter((plan) => !plan.complete && now - plan.changedMs >= STALE_MS)
          .map(({ worktree, plan, title, local, changedMs, progress }) => ({ worktree, plan, title, local, changedMs, open: progress.total - progress.done })),
        ...staleOutside.filter((plan) => now - plan.changedMs >= STALE_MS),
      ].sort((a, b) => a.changedMs - b.changedMs).map(({ changedMs, ...plan }) => ({ ...plan, changedMs, days: Math.floor((now - changedMs) / 86_400_000) })),
      litgoal: [],
      progress: roadmapItems.length ? aggregateProgress(roadmapItems) : progressOf(null, null),
    },
    workflows: [],
    startWork: [],
    handoffs,
    commits: (commits ?? []).slice(0, 20).map(({ atMs: _atMs, ...commit }) => commit),
    worktreeState,
    herdr,
  };
  // `go` re-collects the brief and continues this step; no record is written, because the model
  // has no documented way to learn its session id and no hook could hand the record back to it.
  data.next = chooseNextStep(data, sessionId);

  // The journey map's records: the start-work run, the HANDOFF, the north-star plan and the unpushed commits.
  const localPlans = orderedPlans.filter((plan) => plan.local);
  const handed = handoffOf(start, budget, redact, home);
  const { run, cancelled } = runOf([...new Set([stateRoot, start])], budget, now, sinceMs);
  // A dropped or superseded plan sets no star; one that is also fully ticked stays in `orderedPlans`, so it is left out here.
  const starPlans = localPlans.filter((plan) => !plan.dropped && plan.northStar);
  const pointed = handed?.pointer ? starPlans.find((plan) => plan.plan === handed.pointer) : null;
  const starPlan = pointed ?? [...starPlans].sort((a, b) => (b.changedMs ?? 0) - (a.changedMs ?? 0))[0] ?? null;
  const northStar = starPlan ? { plan: starPlan.plan, title: starPlan.title, ...starPlan.northStar } : null;
  for (const plan of orderedPlans) delete plan.northStar;
  // A herdr that is not running is not a source that failed to read.
  const journeySources = Object.fromEntries(Object.entries(data.sources).filter(([name]) => name !== "herdr" || env.HERDR_ENV === "1"));
  data.journey = buildJourney({
    folder: redact(basename(start)),
    now,
    since: data.scope.since,
    sinceMs,
    plans: localPlans,
    droppedPlans,
    run,
    cancelled,
    handoff: handed?.handoff ?? null,
    handoffChangedMs: handed?.changedMs ?? null,
    northStar,
    pushes: pushesOf(start, worktreeState, handed?.text ?? null, exec, redact),
    sessions: data.sessions,
    herdr: data.herdr,
    next: data.next,
    sources: journeySources,
  });
  // The KPI board's facts (buckets, counts, bars, reminders), computed here so the board is the
  // same for every reader and the model only shows it.
  data.board = buildBoard(data);
  return data;
};

const line = (text, width) => clipToWidth(text, width);
const remainingLine = (names, width) => {
  if (!names.length || (names.length === 1 && names[0] === "unknown")) return null;
  let out = "  left:";
  for (const [index, name] of names.entries()) {
    const piece = ` ${name}${index < names.length - 1 ? "," : ""}`;
    if (displayWidth(out + piece) > width - 4) return `${out} …(+${names.length - index})`;
    out += piece;
  }
  return out;
};

// A gauge with its leading space, or nothing: an unknown total has no gauge to print.
const shown = (progress) => (progress?.gauge ? ` ${progress.gauge}` : "");

/** Plain-text rendering: every gauge with its remaining names under it, clipped to `width`. */
export const renderRewind = (data, width = 100) => {
  const out = [];
  const push = (text) => out.push(line(text, width));
  push(`lit-adhd: ${data.summary.sessions} session(s), ${data.summary.waitingOnUser} waiting on you, ${data.summary.active} active`);
  push(`roadmap here${shown(data.roadmap.progress)}`);
  for (const plan of data.roadmap.plans) {
    push(`  ${plan.local ? "" : `${basename(plan.worktree)}: `}${plan.plan}${shown(plan.progress)} ${plan.complete ? "done" : `now: ${plan.current}`}`);
    const left = remainingLine(plan.progress.remaining, width);
    if (left) push(`  ${left}`);
  }
  if (data.roadmap.plansOmitted) push(`  …(+${data.roadmap.plansOmitted} more open plans)`);
  for (const session of data.sessions) {
    push(`${session.id8} ${session.status}${shown(session.progress)} ${session.title}`);
    const left = remainingLine(session.progress.remaining, width);
    if (left) push(left);
  }
  push(`next: ${data.next.kind}${data.next.say ? ` (say "${data.next.say}")` : ""}`);
  const unknown = Object.entries(data.sources).filter(([, status]) => status !== "ok").map(([name]) => name);
  if (unknown.length) push(`unknown: ${unknown.join(", ")}`);
  return `${out.join("\n")}\n`;
};

/**
 * `rewind [--verdict | --brief [--detail] | --recap [<session>] [--moved] [--format md|text] [--glyphs ascii|unicode] | --json] [--en | --ko | --lang ko|en] [--here] [--since 7d] [--max 12] [--session <id>] [--width N]`.
 * `--verdict` prints the six-line card the lit-adhd skill shows by default and then moves the
 * user's cursor; `--brief` the KPI board, with `--detail` the per-session brief under it;
 * `--recap` the journey map (finished plans on one route, what runs and waits, the north star, one next
 * step) as text, or as markdown with `--format md`; `--recap <session>` the per-session brief alone (that
 * session when its id or first eight characters follow); `--json` the data, with the board text in `board.text` and the card in `verdict`.
 */
// The card is Korean unless the user asked for English in so many words: `--en`, "in English", 영어로 or `recap en`.
// An English-looking prompt alone stays Korean. The skill turns this into the exact flag it passes.
export const langForPrompt = (text) => {
  const prompt = String(text ?? "");
  if (/(?:^|\s)--en(?=\s|$)|\bin english\b|영어로/iu.test(prompt)) return "en";
  // `lit adhd recap en`: a language word counts only when nothing but language words and at most one id follows `recap`.
  const tail = /\brecap\b([^\n]*)$/iu.exec(prompt)?.[1]?.replace(/[.!?。]+\s*$/u, "").trim().split(/\s+/u).filter(Boolean) ?? [];
  const words = tail.map((word) => RECAP_LANGUAGE_WORDS.get(word.toLowerCase()) ?? null);
  const ids = tail.filter((word, index) => words[index] === null && /\d/u.test(word) && /^[A-Za-z0-9][A-Za-z0-9._:-]{3,159}$/u.test(word));
  return tail.length > 0 && ids.length <= 1 && words.every((lang, index) => lang !== null || ids.includes(tail[index])) && words.includes("en") ? "en" : "ko";
};

// The colour of the journey map on a terminal: none with NO_COLOR, TERM=dumb or LITGROK_HUD_COLOR=0; truecolor
// when the environment says so (LITGROK_HUD_COLOR=24, COLORTERM, a known terminal programme); else 256 colours.
const journeyDepth = (env) => {
  if (Object.hasOwn(env, "NO_COLOR") || /^dumb$/iu.test(env.TERM ?? "") || env.LITGROK_HUD_COLOR === "0") return "plain";
  if (env.LITGROK_HUD_COLOR === "24" || env.LITGROK_HUD_COLOR === "truecolor") return "truecolor";
  if (env.LITGROK_HUD_COLOR === "16" || env.LITGROK_HUD_COLOR === "256") return "256";
  const truecolor = /truecolor|24bit/iu.test(env.COLORTERM ?? "") || Boolean(env.WT_SESSION) || Boolean(env.KITTY_WINDOW_ID)
    || ["iterm.app", "wezterm", "ghostty", "vscode", "hyper"].includes((env.TERM_PROGRAM ?? "").toLowerCase()) || /(?:^|-)(?:direct|truecolor|kitty|ghostty)$/u.test(env.TERM ?? "");
  return truecolor ? "truecolor" : "256";
};

// The words after `lit adhd recap` that name the card's language, not a session.
const RECAP_LANGUAGE_WORDS = new Map([["en", "en"], ["english", "en"], ["영어로", "en"], ["영어", "en"], ["ko", "ko"], ["korean", "ko"], ["한국어로", "ko"], ["한국어", "ko"]]);

export const RECAP_MOVED_NOTE = "lit-recap moved into lit-adhd (lit adhd recap).";

export const runRewindCli = (args, cwd = process.cwd(), { env = process.env, stdout = process.stdout, stderr = process.stderr } = {}) => {
  const options = { cwd, env, here: false, since: DEFAULT_SINCE, max: DEFAULT_MAX, sessionId: null };
  let json = false;
  let brief = false;
  let detail = false;
  let verdict = false;
  let recap = false;
  let recapId = null;
  let moved = false;
  let lang = "ko";
  let format = "text";
  let glyphs = null;
  let width = Number(stdout.columns) || Number.parseInt(env.COLUMNS ?? "", 10) || 100;
  const usage = "Usage: rewind [--verdict | --brief [--detail] | --recap [<session>] [--moved] [--format md|text] [--glyphs ascii|unicode] | --json] [--en | --ko | --lang ko|en] [--here] [--since 7d] [--max 12] [--session <id>] [--width N]";
  if (args.some((arg) => arg === "--help" || arg === "-h")) {
    stdout.write(`${usage}\n`);
    return 0;
  }
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === "--json") json = true;
    else if (arg === "--brief") brief = true;
    else if (arg === "--detail") detail = true;
    else if (arg === "--verdict") verdict = true;
    else if (arg === "--moved") moved = true;
    else if (arg === "--recap") {
      recap = true;
      // Up to two words follow, in either order: a language word (`lit adhd recap en`) and a session id. A language
      // word is never a session id.
      for (let taken = 0; taken < 2; taken += 1) {
        const next = args[index + 1] ?? "";
        if (RECAP_LANGUAGE_WORDS.has(next.toLowerCase())) lang = RECAP_LANGUAGE_WORDS.get(next.toLowerCase());
        else if (recapId === null && /^[A-Za-z0-9][A-Za-z0-9._:-]{3,159}$/u.test(next)) recapId = next;
        else break;
        index += 1;
      }
    }
    else if (arg === "--lang" && ["ko", "en"].includes(args[index + 1])) lang = args[++index];
    else if (arg === "--en") lang = "en";
    else if (arg === "--ko") lang = "ko";
    else if (arg === "--format" && ["md", "text"].includes(args[index + 1])) format = args[++index];
    else if (arg === "--glyphs" && ["ascii", "unicode"].includes(args[index + 1])) glyphs = args[++index];
    else if (arg === "--here") options.here = true;
    else if (arg === "--since" && parseSince(args[index + 1])) options.since = args[++index];
    else if (arg === "--max" && /^\d{1,2}$/u.test(args[index + 1] ?? "")) options.max = Number(args[++index]);
    else if (arg === "--session" && /^[A-Za-z0-9._:-]{1,160}$/u.test(args[index + 1] ?? "")) options.sessionId = args[++index];
    else if (arg === "--width" && /^\d{2,3}$/u.test(args[index + 1] ?? "")) width = Number(args[++index]);
    else {
      stderr.write(`rewind: unknown argument ${JSON.stringify(basename(String(arg)))}. ${usage}\n`);
      return 64;
    }
  }
  const data = collectRewind(options);
  const now = Date.parse(data.generatedAt);
  const stateRoot = resolveProjectStateRoot(resolve(cwd));
  if (verdict && insideInstallFolder(stateRoot)) {
    stderr.write(`rewind: refusing to write state in ${stateRoot}: it is inside LitGrok's own install folder; run it from your project folder\n`);
    return 65;
  }
  if (json) {
    data.board.text = renderBoard(data, { lang, now });
    data.verdict = renderVerdict(data, { lang, cursor: readCursor(stateRoot) }).verdict;
    stdout.write(`${JSON.stringify(data, null, 2)}\n`);
  } else if (verdict) {
    // The cursor moves only after the card was drawn, so the next look compares with this one.
    const card = renderVerdict(data, { lang, cursor: readCursor(stateRoot) });
    stdout.write(card.text);
    writeCursor(stateRoot, nextCursor(card.verdict, now));
  } else if (recap && !recapId) {
    // `lit adhd recap`: the journey map, as markdown for a chat reply, or as text. Text gets the LIT colours only
    // on a terminal that allows them, and ASCII glyphs with `--glyphs ascii` or a locale that is not UTF-8.
    const note = moved ? `${RECAP_MOVED_NOTE}\n\n` : "";
    if (format === "md") {
      stdout.write(`${note}${renderJourneyMarkdown(data.journey, { lang })}`);
      return 0;
    }
    const depth = journeyDepth(env);
    const locale = env.LC_ALL || env.LC_CTYPE || env.LANG || "";
    stdout.write(`${note}${renderJourney(data.journey, { lang, width, color: Boolean(stdout.isTTY) && depth !== "plain", depth, glyphs: glyphs ?? (locale && !/utf-?8/iu.test(locale) ? "ascii" : "unicode") })}`);
  } else if (recap) {
    const sessions = recapId ? data.sessions.filter((session) => session.id8 === recapId.slice(0, 8)) : data.sessions;
    if (recapId && !sessions.length) {
      stderr.write(`rewind: no recent session matches ${JSON.stringify(recapId.slice(0, 8))}\n`);
      return 66;
    }
    // Reached through the old lit-recap words: the moved note is the first line of the output.
    stdout.write(`${moved ? `${RECAP_MOVED_NOTE}\n\n` : ""}${renderBrief({ ...data, sessions }, { lang, now })}`);
  } else if (brief) {
    // The board is the answer; the per-session brief is the detail a reader asks for.
    stdout.write(detail ? `${renderBoard(data, { lang, now })}\n---\n\n${renderBrief(data, { lang, now })}` : renderBoard(data, { lang, now }));
  } else {
    stdout.write(renderRewind(data, width));
  }
  return 0;
};
