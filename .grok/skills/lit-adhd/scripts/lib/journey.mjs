// The lit-adhd recap as a journey map (`lit adhd recap`): finished plans become stations on one route in
// date order, the route turns dotted at what runs now and ends at the north star ★. Under it: what runs
// now, what waits on the user, the distance to the north star and one next step in a heavy frame. Code
// reads the records (the parse* functions, buildJourney) and draws the text (renderJourney, and
// renderJourneyMarkdown for a chat reply), so the model only copies it. Every count comes from a record;
// a gauge appears only when both of its numbers are recorded, and anything not on record reads as
// unknown. Plan titles and HANDOFF lines stay as recorded: a plan's `Summary-ko:` line is its Korean
// name, and nothing is translated here. This file reads nothing from disk: collect.mjs hands it records.

import { lastQuestion, plain } from "./brief.mjs";
import { clipToWidth, displayWidth } from "./gauge.mjs";
import { planLinesOutsideFences } from "./plan-task-rows.mjs";

const DAY_MS = 86_400_000;
const STALE_DAYS = 3;
const STATIONS_DONE_MAX = 8;
const WIDE = 100;

const known = (value) => Number.isInteger(value) && value >= 0;
const flat = (text) => String(text ?? "").replace(/[\u0000-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069]/gu, " ").replace(/\s+/gu, " ").trim();
const baseName = (path) => String(path ?? "").split("/").filter(Boolean).at(-1) ?? "";

// ---------------------------------------------------------------------------------------------
// Readers: text in, records out
// ---------------------------------------------------------------------------------------------

// The first 40 lines of a plan outside code fences: where its header facts live.
const headLines = (text) => planLinesOutsideFences(text).filter(({ index }) => index < 40).map(({ line }) => line);

/** `dropped` (or `abandoned`, `superseded`, `cancelled`) when a plan's header holds such a `Status:` line, else null. */
export const droppedStatusOf = (text) => {
  for (const line of headLines(text)) {
    const word = /^\s*(?:[-*>]\s+)?(?:\*\*)?Status:?(?:\*\*)?:?\s*(?:\*\*)?(dropped|abandoned|superseded|cancell?ed)\b/iu.exec(line)?.[1];
    if (word) return word.toLowerCase().replace("canceled", "cancelled");
  }
  return null;
};

/** A plan's `Summary-ko: …` line within its first 40 lines, or null. */
export const summaryKoOf = (text) => {
  for (const line of headLines(text)) {
    const summary = /^\s*(?:[-*]\s+)?(?:\*\*)?Summary-ko:(?:\*\*)?\s*(.+?)\s*$/u.exec(line)?.[1];
    if (summary) return flat(summary);
  }
  return null;
};

const cellsOf = (line) => line.trim().replace(/^\|/u, "").replace(/\|$/u, "").split("|").map((cell) => cell.trim());
const isRuleRow = (cells) => cells.every((cell) => /^:?-{2,}:?$/u.test(cell));
const unquote = (cell) => /`([^`]+)`/u.exec(cell)?.[1] ?? cell;

// Around a NOT MET / BLOCKED / PASS marker: one plain word before it and the clause after it.
const MARKER = /NOT MET|BLOCKED|PASS/u;
const markerExcerpt = (line) => {
  const found = line.search(MARKER);
  const before = /([A-Za-z]+)\s+$/u.exec(line.slice(0, found))?.[1];
  const rest = line.slice(found);
  const end = rest.search(/\s\(|\.\s|\.$|;/u);
  return flat(`${before ? `${before} ` : ""}${end > 0 ? rest.slice(0, end) : rest}`);
};

/**
 * A plan's north-star section (a heading naming "north star" or "북극성") read from its first table: each
 * measure, its bar, the plan row that measures it (`row N`) and whether that row is ticked (`met` is true,
 * false, or null when no row is named or found), plus the last NOT MET / BLOCKED / PASS line under each
 * open measuring row. Null without such a table.
 */
export const parseNorthStar = (text, rows = []) => {
  const lines = planLinesOutsideFences(text);
  const start = lines.findIndex(({ line }) => /^#{1,6}\s+.*(?:north[\s-]?star|북극성)/iu.test(line));
  if (start < 0) return null;
  const level = /^(#+)/u.exec(lines[start].line)[1].length;
  const table = [];
  for (const { line } of lines.slice(start + 1)) {
    const heading = /^(#+)\s/u.exec(line);
    if (heading && heading[1].length <= level) break;
    if (line.trim().startsWith("|")) table.push(cellsOf(line));
    else if (table.length) break;
  }
  if (table.length < 2) return null;
  const [head, ...body] = table;
  const column = (pattern) => head.findIndex((cell, at) => at > 0 && pattern.test(cell));
  const barAt = column(/\bbar\b|기준|target/iu);
  const howAt = column(/how|measured|측정/iu);
  const rowFor = (ref) => rows.find((row) => new RegExp(`^(?:\\*\\*)?${ref}[.)]\\s`, "u").test(row.text)) ?? null;
  const measures = body.filter((cells) => !isRuleRow(cells) && cells[0]).map((cells) => {
    const how = howAt >= 0 ? cells[howAt] ?? "" : cells.slice(1).join(" ");
    const ref = /\brows?\s+(\d+[a-z]?)\b/iu.exec(how)?.[1] ?? null;
    const row = ref ? rowFor(ref) : null;
    return { name: flat(cells[0]), bar: flat(barAt >= 0 ? cells[barAt] ?? "" : ""), row: ref, met: row ? row.checked : null };
  });
  if (!measures.length) return null;
  const all = text.split(/\r?\n/u);
  const notes = [];
  for (const ref of new Set(measures.map((measure) => measure.row).filter(Boolean))) {
    const row = rowFor(ref);
    if (!row || row.checked || !Number.isInteger(row.index)) continue;
    let last = null;
    for (let at = row.index + 1; at < all.length && /^(?:[ \t]+\S|$)/u.test(all[at]); at += 1) if (MARKER.test(all[at])) last = all[at];
    if (last) notes.push({ row: ref, date: /\b(\d{4}-\d{2}-\d{2})\b/u.exec(last)?.[1] ?? null, text: markerExcerpt(last) });
  }
  return { heading: flat(lines[start].line.replace(/^#+\s+/u, "")), measures, notes };
};

// An item already marked done (✅, ✓, [x], struck through, DONE, SHIPPED) is history, not a step.
const DONE_ITEM = /✅|✓|^\[[xX]\]|^~~|\b(?:DONE|SHIPPED)\b/u;

/**
 * What the journey reads from a HANDOFF: its title (date stripped), the lanes table under `## Current State`
 * (a table with a Report column; a `.../` report path borrows the prefix of an earlier full path in the same
 * table), the top-level `## Next` or `## Next Steps` items, and a `north-star: plans/<file>.md` pointer.
 */
export const parseHandoffJourney = (text) => {
  const lines = planLinesOutsideFences(text).map(({ line }) => line);
  const titleLine = lines.find((line) => /^#\s+/u.test(line));
  const title = titleLine
    ? flat(titleLine.replace(/^#\s+/u, "").replace(/^HANDOFF:?\s*/iu, "").replace(/^\d{4}-\d{2}-\d{2}\s*(?:[—–:-]\s*)?/u, "")) || null
    : null;
  const section = (pattern) => {
    const begin = lines.findIndex((line) => pattern.test(line.trim()));
    if (begin < 0) return [];
    const end = lines.findIndex((line, at) => at > begin && /^#{1,2}\s/u.test(line));
    return lines.slice(begin + 1, end < 0 ? undefined : end);
  };
  const lanes = [];
  const table = section(/^#{2,3}\s+Current State\b/iu).filter((line) => line.trim().startsWith("|")).map(cellsOf);
  const reportAt = table[0]?.findIndex((cell) => /report|보고서/iu.test(cell)) ?? -1;
  if (reportAt >= 0) {
    const laneAt = Math.max(0, table[0].findIndex((cell) => /lane|레인/iu.test(cell)));
    const workAt = table[0].findIndex((cell) => /work|task|작업/iu.test(cell));
    const full = [];
    for (const cells of table.slice(1).filter((row) => !isRuleRow(row))) {
      let report = unquote(cells[reportAt] ?? "").trim() || null;
      if (report && /^(?:\/|~\/)/u.test(report)) full.push(report);
      else if (report && /^(?:\.\.\.|…)\//u.test(report)) {
        const rest = report.replace(/^(?:\.\.\.|…)\//u, "");
        const segment = `/${rest.split("/")[0]}/`;
        const prefix = full.find((path) => path.includes(segment));
        report = prefix ? `${prefix.slice(0, prefix.indexOf(segment))}/${rest}` : null;
      }
      lanes.push({ id: flat(cells[laneAt]), work: flat(workAt >= 0 ? cells[workAt] : ""), report });
    }
  }
  const steps = [];
  for (const line of section(/^#{2,3}\s+Next(?:\s+Steps)?\s*$/iu)) {
    const item = /^(?:(\d+)[.)]|[-*+])\s+(.*)$/u.exec(line);
    const sub = /^\s+(?:[-*+]|\d+[.)])\s+(.*)$/u.exec(line);
    if (item) steps.push({ n: item[1] ? Number(item[1]) : steps.length + 1, text: flat(item[2]) });
    // An item that ends in a colon carries its sub-items: "For each report: re-run it; check it."
    else if (sub && steps.length && /[:;]$/u.test(steps.at(-1).text)) steps.at(-1).text = flat(`${steps.at(-1).text} ${sub[1].replace(/[.;]+$/u, "")};`);
    else if (!sub && steps.length && /^\s+\S/u.test(line)) steps.at(-1).text = flat(`${steps.at(-1).text} ${line}`);
  }
  return {
    title,
    lanes,
    steps: steps.map((step) => ({ ...step, text: step.text.replace(/;$/u, "."), done: DONE_ITEM.test(step.text.replace(/^\*\*/u, "")) })),
    northStarPointer: /^\s*(?:[-*]\s+)?north-star:\s*`?(plans\/[A-Za-z0-9._-]+\.md)`?/imu.exec(lines.join("\n"))?.[1] ?? null,
  };
};

// ---------------------------------------------------------------------------------------------
// The journey record (what --json carries under `journey`)
// ---------------------------------------------------------------------------------------------

const stemOf = (path) => baseName(path).replace(/\.md$/u, "");
// The plan's own `# ` title without the scaffold's ` — Work Plan` suffix and a leading date, else its file name.
const titleOf = (plan) => (String(plan?.fullTitle ?? plan?.title ?? "").replace(/\s+[—–-]+\s+Work Plan\s*$/iu, "").trim() || stemOf(plan?.plan)).replace(/^\d{4}-\d{2}-\d{2}-(?=\S)/u, "");
const countOf = (progress) => ({ done: known(progress?.done) ? progress.done : null, total: known(progress?.total) && progress.total > 0 ? progress.total : null });

/**
 * The journey from the collector's records. `plans` are this folder's plans changed in the window (with
 * `complete`, `impossibleOnly`, `summaryKo`, `progress`, `changedMs`), `run` the running start-work run or
 * null, `cancelled` the run the user cancelled or null, `handoff` what parseHandoffJourney read (its lanes
 * carry `report: true|false|null`), `northStar` a plan's parsed north-star section, `pushes` the worktrees
 * with unpushed commits, `sessions` the redacted session list and `next` the collector's next step.
 */
export const buildJourney = ({
  folder = "unknown", now = Date.now(), since = "7d", sinceMs = 7 * DAY_MS, plans = [], droppedPlans = [], run = null, cancelled = null,
  handoff = null, handoffChangedMs = null, northStar = null, pushes = [], sessions = [], herdr = null, next = null, sources = {},
} = {}) => {
  const named = (plan) => ({ plan: plan.plan, title: titleOf(plan), summaryKo: plan.summaryKo ?? null });
  const byPath = (path) => plans.find((plan) => plan.plan === path) ?? null;
  const isOpen = (plan) => !plan.complete && !plan.impossibleOnly;

  // Stations: finished plans (✓) and plans with only IMPOSSIBLE rows left (◐), oldest first.
  const finished = plans.filter((plan) => !isOpen(plan) && Number.isFinite(plan.changedMs)).sort((a, b) => a.changedMs - b.changedMs)
    .map((plan) => ({ mark: plan.complete ? "done" : "impossible", kind: "plan", ...named(plan), atMs: plan.changedMs, ...countOf(plan.progress), ...(plan.impossible ? { impossible: plan.impossible } : {}) }));
  const shownDone = finished.slice(-STATIONS_DONE_MAX);
  const runPlan = run ? byPath(run.plan) : null;
  const now_ = run ? [{ mark: "now", kind: "run", plan: run.plan, title: runPlan ? titleOf(runPlan) : stemOf(run.plan), summaryKo: runPlan?.summaryKo ?? null, atMs: now, ...countOf(runPlan?.progress) }] : [];
  const lanes = handoff?.lanes ?? [];
  const reports = lanes.filter((lane) => lane.report === true).length;
  if (lanes.length) now_.push({ mark: "now", kind: "lanes", plan: null, title: null, atMs: handoffChangedMs, lanes: lanes.length, reports, done: null, total: null });
  // A cancelled run whose plan is still open asks whether to start it again.
  const cancelledPlan = cancelled ? byPath(cancelled.plan) : null;
  const restarts = cancelled && cancelled.plan !== run?.plan && !(cancelledPlan && !isOpen(cancelledPlan))
    ? [{ plan: cancelled.plan, title: cancelledPlan ? titleOf(cancelledPlan) : stemOf(cancelled.plan), atMs: cancelled.atMs }]
    : [];
  // The next plan: the open plan changed most recently that is not running.
  const nextPlan = plans.filter((plan) => isOpen(plan) && plan.plan !== run?.plan && Number.isFinite(plan.changedMs)).sort((a, b) => b.changedMs - a.changedMs)[0];
  const restartOfNext = nextPlan ? restarts.find((item) => item.plan === nextPlan.plan) : null;
  const upNext = nextPlan ? [{ mark: "next", kind: "plan", ...named(nextPlan), atMs: nextPlan.changedMs, ...countOf(nextPlan.progress), ...(restartOfNext ? { cancelledAtMs: restartOfNext.atMs } : {}) }] : [];

  // The herdr agents the wait step counts (as next-step.mjs counts them), once per lane and less those already listed as sessions.
  const listed = new Set(sessions.filter((session) => ["active", "waiting-on-user"].includes(session.status)).map((session) => session.id8));
  const seen = new Set();
  const agents = (herdr?.agents ?? []).filter((agent, index) => {
    if (!agent || agent.self || !["working", "blocked"].includes(agent.status) || listed.has(agent.id8)) return false;
    const key = agent.id8 || agent.pane || `herdr-${index}`;
    return !seen.has(key) && seen.add(key);
  });
  const self = sessions.find((session) => session.self) ?? null;
  const running = {
    self: self ? { title: flat(self.title ?? "unknown"), skill: null, stage: null } : null,
    sessions: [
      ...sessions.filter((session) => !session.self && session.status === "active").map((session) => flat(session.title ?? "unknown")),
      ...agents.map((agent) => flat([agent.agent, agent.title].filter(Boolean).join(" · "))),
    ].slice(0, 3),
    runs: now_.filter((station) => station.kind === "run").map(({ plan, title, summaryKo, done, total }) => ({ plan, title, summaryKo, done, total })),
    lanes: lanes.length ? { total: lanes.length, reports, unknown: lanes.filter((lane) => lane.report === null).length, names: lanes.map((lane) => lane.work || lane.id) } : null,
    cancelled: restarts,
  };
  // What waits on the user: only facts a record holds, and irreversible steps only as questions.
  const waiting = {
    sessions: sessions.filter((session) => !session.self && session.status === "waiting-on-user").map((session) => ({ title: flat(session.title ?? "unknown"), question: lastQuestion(session.result, (text) => text) })),
    parked: run && run.parked > 0 ? [{ plan: run.plan, title: runPlan ? titleOf(runPlan) : stemOf(run.plan), count: run.parked }] : [],
    pushes,
    asks: (handoff?.steps ?? []).filter((step) => !step.done && /^(?:\*\*)?(?:ask\b|물어)/iu.test(step.text)).map((step) => step.text),
    restarts,
  };
  const waitingCount = waiting.sessions.length + waiting.parked.length + waiting.pushes.length + waiting.asks.length + waiting.restarts.length;

  // The north star counts a measure as met only when its measuring row is ticked.
  const star = northStar ? {
    plan: northStar.plan, title: titleOf(northStar), heading: northStar.heading, measures: northStar.measures,
    met: northStar.measures.filter((measure) => measure.met === true).length, total: northStar.measures.length,
    known: northStar.measures.every((measure) => measure.met !== null), notes: northStar.notes,
  } : null;

  // The roadmap: ticked rows over all rows of the open plans of this folder, when every total is recorded.
  const open = plans.filter((plan) => !plan.complete);
  const roadTotal = open.every((plan) => known(plan.progress?.total)) ? open.reduce((sum, plan) => sum + plan.progress.total, 0) : null;
  const roadDone = open.reduce((sum, plan) => sum + (known(plan.progress?.done) ? plan.progress.done : 0), 0);

  // The one next step: a parked step first, then the collector's own next step, then this folder's HANDOFF
  // Next Steps. A first item that only asks for the lane reports is met when every report file exists.
  let step;
  const ladder = next?.kind && next.kind !== "none" ? next : null;
  if (waiting.parked.length) {
    step = { source: "ladder", kind: "approve-boundary", say: "lit approve", skill: null, stage: null, title: waiting.parked[0].title, text: null, skipped: null };
  } else if (ladder) {
    const target = ladder.target?.plan ? byPath(ladder.target.plan) : null;
    step = { source: "ladder", kind: ladder.kind, say: ladder.say ?? null, skill: ladder.target?.skill ?? null, stage: ladder.target?.stage ?? null, title: target ? titleOf(target) : ladder.target?.plan ? stemOf(ladder.target.plan) : null, text: null, skipped: null };
  } else if (next?.wait?.lanes) {
    step = { source: "wait", lanes: next.wait.lanes, text: null, skipped: null };
  } else {
    const items = (handoff?.steps ?? []).filter((item) => !item.done);
    let first = items[0] ?? null;
    let skipped = null;
    if (first && /report/iu.test(first.text) && lanes.length && reports === lanes.length) {
      skipped = { step: first.n, reports };
      first = items[1] ?? null;
    }
    step = first ? { source: "handoff", step: first.n, text: first.text, skipped } : { source: "none", text: null, skipped };
  }

  return {
    version: 1,
    folder,
    generatedAt: new Date(now).toISOString(),
    since,
    summary: { title: handoff?.title ?? null, finished: finished.filter((station) => station.mark === "done").length, nearly: finished.filter((station) => station.mark === "impossible").length, waiting: waitingCount },
    stations: [...shownDone, ...now_, ...upNext],
    stationsOmitted: finished.length - shownDone.length,
    running,
    waiting,
    northStar: star,
    roadmap: { done: roadTotal !== null && roadTotal > 0 ? roadDone : null, total: roadTotal !== null && roadTotal > 0 ? roadTotal : null },
    stalePlans: open.filter((plan) => Number.isFinite(plan.changedMs) && now - plan.changedMs >= STALE_DAYS * DAY_MS && now - plan.changedMs <= sinceMs)
      .map((plan) => ({ name: stemOf(plan.plan).replace(/^\d{4}-\d{2}-\d{2}-/u, ""), ...countOf(plan.progress), days: Math.floor((now - plan.changedMs) / DAY_MS) })),
    next: step,
    dropped: droppedPlans.map((plan) => ({ plan: plan.plan, title: titleOf(plan), status: plan.dropped })),
    unread: Object.entries(sources).filter(([, status]) => status !== "ok").map(([name]) => name),
  };
};

// ---------------------------------------------------------------------------------------------
// Words
// ---------------------------------------------------------------------------------------------

const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const sinceKo = (since) => String(since).replace(/^(\d+)d$/u, "$1일").replace(/^(\d+)h$/u, "$1시간").replace(/^(\d+)m$/u, "$1분");

const WORDS = {
  ko: {
    where: "어디까지 왔나", whereShort: "어디까지", oneLine: "한 줄 요약",
    counts: ({ since, finished, nearly, waiting }) => `최근 ${sinceKo(since)}: 끝난 계획 ${finished}개 · 거의 끝(◐) ${nearly}개 · 나를 기다리는 것 ${waiting}건`,
    countsShort: ({ finished, nearly, waiting }) => `끝난 계획 ${finished}개 · ◐ ${nearly}개 · 기다리는 것 ${waiting}건`,
    road: "① 지나온 길 · 끝난 계획을 날짜순으로", next: "다음", star: "북극성", start: "출발",
    lanes: (n) => `레인 ${n}개`, reports: (k, n) => `보고서 ${k}/${n} 있음`, reportsShort: (k, n) => `보고서 ${k}/${n}`,
    noGauge: "게이지 없음", nowTag: "(지금)", cancelledShort: (when) => `(실행 ${when} 취소됨)`,
    omitted: (n) => `…앞서 끝난 계획 ${n}개 더`, impossible: (reason) => `◐ = 남은 줄은 모두 "할 수 없음" 기록: ${reason}`,
    noStations: "이 기간에 끝나거나 진행 중인 계획이 없어요",
    running: "② 지금 돌아가는 것 ●", waiting: "③ 나를 기다리는 것 ⏳", nowBox: "지금",
    self: (title) => `● 이 세션: ${title}`, stage: (text) => `  단계: ${text}`, other: (title) => `● 다른 세션: ${title}`,
    run: (title, count) => `● 실행 중: ${title}${count}`, lanesRun: (n, k) => `● 레인 ${n}개 → 보고서 ${k}/${n} 있음`, lanesShort: (n, k) => `● 레인 ${n}개: 보고서 ${k}/${n}`,
    cancelled: (title, when) => `✕ ${when} 실행 취소: ${title}`, nothingRunning: "돌아가는 것 없음",
    push: (n) => `⏳ push 허락 ${n}건 (하나씩 따로 yes)`, pushShort: (n) => `push 허락 ${n}건`, commits: "커밋",
    session: (title) => `⏳ 세션이 답을 기다려요: ${title}`,
    parked: (n, title) => `⏳ 멈춘 단계 ${n}개: ${title} (lit approve / lit deny)`, parkedShort: (n) => `멈춘 단계 ${n}개`,
    restart: (title) => `⏳ 취소된 실행을 다시 시작할지: ${title}`, restartShort: (n) => `취소된 실행 ${n}개`,
    asksShort: (n) => `HANDOFF 질문 ${n}개`, sessionShort: (n) => `답을 기다리는 세션 ${n}개`,
    cannot: "(push·출시는 내가 대신 못 하는 일)", nothingWaiting: "기다리는 것 없음",
    starTitle: "④ 북극성까지", starShort: "북극성까지", starLine: "북극성",
    met: "기준 통과 기록", metShort: "기준", metHint: "← 측정 줄이 체크된 기준", metUnknown: (n) => `모름 — 측정 줄이 적히지 않은 기준 ${n}개`,
    road2: "로드맵 줄", road2Short: "줄", roadHint: "← 열린 계획 체크 줄 합", unknownTotal: "모름 — 총량 기록 없음",
    ticked: (row) => `${row}번 줄 체크됨`, open: (row) => `${row}번 줄 열림`, noRow: "측정 줄 없음",
    note: (row, date, text) => `${row}번 줄 마지막 메모${date ? ` (${date})` : ""}: "${text}"`,
    stale: (n, list) => `${STALE_DAYS}일 넘게 손 안 댄 열린 계획 ${n}개: ${list}`, dropped: (n, list) => `그만둔 계획 ${n}개: ${list}`,
    noStar: '북극성 기록 없음 — 계획에 "north star" 절도, HANDOFF에 north-star: 줄도 없어요', noStarShort: "북극성 기록 없음",
    remaining: (names) => `남은 기준: ${names}`, roadStar: (k, n) => `로드맵 ${k}/${n}`, metStar: (k, n) => `기준 통과 기록 ${k}/${n}`,
    nextTitle: "⑤ 다음 한 걸음", nextShort: "다음 한 걸음",
    skipped: (s, n, to) => `(HANDOFF 다음 ${s}번은 이미 충족: 보고서 파일 ${n}개 있음 → ${to}번부터)`,
    noAuto: "저절로 실행되지 않아요.", type: (say) => `"${say}"라고 입력하면 이어가요.`,
    wait: (n) => `다른 세션 ${n}개가 작업 중: 끝날 때까지 기다리기`, noNext: "기록된 다음 단계가 없어요",
    kinds: {
      "resume-frame": ({ skill, stage }) => `멈춘 ${skill}(${stage}) 이어가기`, "approve-boundary": ({ title }) => `${title}의 멈춘 단계 승인 또는 거절`,
      "continue-work": ({ title }) => `${title} 계속 실행`, "start-plan": ({ title }) => `start-work로 "${title}" 시작`,
    },
    unread: (list) => `못 읽음: ${list}`, allRead: "모든 기록 읽음", window: (since) => `기간: 최근 ${sinceKo(since)}`,
  },
  en: {
    where: "where you are", whereShort: "where", oneLine: "In one line",
    counts: ({ since, finished, nearly, waiting }) => `Last ${since}: ${plural(finished, "plan", "plans")} finished · ${nearly} nearly (◐) · ${waiting} waiting on you`,
    countsShort: ({ finished, nearly, waiting }) => `${finished} finished · ◐ ${nearly} · ${waiting} waiting`,
    road: "① The road so far · finished plans by date", next: "next", star: "north star", start: "start",
    lanes: (n) => plural(n, "lane", "lanes"), reports: (k, n) => `reports ${k}/${n} present`, reportsShort: (k, n) => `reports ${k}/${n}`,
    noGauge: "no gauge", nowTag: "(now)", cancelledShort: (when) => `(run cancelled ${when})`,
    omitted: (n) => `…${plural(n, "earlier finished plan", "earlier finished plans")} not shown`, impossible: (reason) => `◐ = every row left is marked IMPOSSIBLE: ${reason}`,
    noStations: "No plan finished or running in this window",
    running: "② Running now ●", waiting: "③ Waiting on you ⏳", nowBox: "Now",
    self: (title) => `● This session: ${title}`, stage: (text) => `  step: ${text}`, other: (title) => `● Another session: ${title}`,
    run: (title, count) => `● Running: ${title}${count}`, lanesRun: (n, k) => `● ${plural(n, "lane", "lanes")} → reports ${k}/${n} present`, lanesShort: (n, k) => `● ${plural(n, "lane", "lanes")}: reports ${k}/${n}`,
    cancelled: (title, when) => `✕ run cancelled ${when}: ${title}`, nothingRunning: "Nothing running",
    push: (n) => `⏳ ${plural(n, "push", "pushes")} to allow (one yes each)`, pushShort: (n) => plural(n, "push", "pushes"), commits: "commits",
    session: (title) => `⏳ A session waits for your answer: ${title}`,
    parked: (n, title) => `⏳ ${plural(n, "parked step", "parked steps")}: ${title} (lit approve / lit deny)`, parkedShort: (n) => plural(n, "parked step", "parked steps"),
    restart: (title) => `⏳ Start the cancelled run again? ${title}`, restartShort: (n) => plural(n, "cancelled run", "cancelled runs"),
    asksShort: (n) => plural(n, "HANDOFF ask", "HANDOFF asks"), sessionShort: (n) => `${plural(n, "session asks", "sessions ask")} you`,
    cannot: "(pushes and releases are yours to run)", nothingWaiting: "Nothing waits on you",
    starTitle: "④ To the north star", starShort: "To the north star", starLine: "North star",
    met: "Bars with a pass", metShort: "bars", metHint: "← measuring row ticked", metUnknown: (n) => `unknown — ${plural(n, "bar names", "bars name")} no measuring row`,
    road2: "Roadmap rows", road2Short: "rows", roadHint: "← ticked rows of the open plans", unknownTotal: "unknown — no total on record",
    ticked: (row) => `row ${row} ticked`, open: (row) => `row ${row} open`, noRow: "no measuring row",
    note: (row, date, text) => `Last note on row ${row}${date ? ` (${date})` : ""}: "${text}"`,
    stale: (n, list) => `${plural(n, "open plan", "open plans")} untouched for ${STALE_DAYS}+ days: ${list}`, dropped: (n, list) => `${plural(n, "dropped plan", "dropped plans")}: ${list}`,
    noStar: 'No north star on record — no plan has a "north star" section and HANDOFF has no north-star: line', noStarShort: "No north star on record",
    remaining: (names) => `bars left: ${names}`, roadStar: (k, n) => `roadmap ${k}/${n}`, metStar: (k, n) => `bars passed ${k}/${n}`,
    nextTitle: "⑤ One next step", nextShort: "One next step",
    skipped: (s, n, to) => `(HANDOFF next ${s} is already met: ${plural(n, "report file exists", "report files exist")} → from ${to})`,
    noAuto: "Nothing runs on its own.", type: (say) => `Type "${say}" to continue.`,
    wait: (n) => `${plural(n, "other session is", "other sessions are")} working: wait until done`, noNext: "No next step on record",
    kinds: {
      "resume-frame": ({ skill, stage }) => `Resume the paused ${skill} at ${stage}`, "approve-boundary": ({ title }) => `Approve or deny the parked steps of ${title}`,
      "continue-work": ({ title }) => `Keep running ${title}`, "start-plan": ({ title }) => `Start ${title} with start-work`,
    },
    unread: (list) => `Not read: ${list}`, allRead: "Every record read", window: (since) => `window: last ${since}`,
  },
};

// ---------------------------------------------------------------------------------------------
// Layout primitives
// ---------------------------------------------------------------------------------------------

const two = (n) => String(n).padStart(2, "0");
const day = (ms) => (Number.isFinite(ms) ? `${two(new Date(ms).getMonth() + 1)}-${two(new Date(ms).getDate())}` : "  ·  ");
const clock = (ms) => (Number.isFinite(ms) ? `${two(new Date(ms).getHours())}:${two(new Date(ms).getMinutes())}` : "");
const padRight = (text, width) => `${text}${" ".repeat(Math.max(0, width - displayWidth(text)))}`;
const padLeft = (text, width) => `${" ".repeat(Math.max(0, width - displayWidth(text)))}${text}`;
const fit = (text, width) => padRight(clipToWidth(text, Math.max(1, width)), width);
const countText = (done, total) => (known(done) && known(total) && total > 0 ? `${done}/${total}` : null);

// `█████░░░░░`: floored cells, one cell for any progress, never full before the end.
const bar = (done, total, cells) => {
  if (!known(done) || !known(total) || total === 0) return null;
  const k = Math.min(done, total);
  let filled = Math.floor((k * cells) / total);
  if (k > 0 && filled === 0) filled = 1;
  if (k < total && filled === cells) filled = cells - 1;
  return `${"█".repeat(filled)}${"░".repeat(cells - filled)}`;
};

// Word wrap by display width; a word longer than a line is clipped; at most `max` lines, the last one clipped.
const wrap = (text, width, max = 3) => {
  const lines = [];
  let current = "";
  for (const word of flat(text).split(" ").filter(Boolean)) {
    const joined = current ? `${current} ${word}` : word;
    if (displayWidth(joined) <= width) current = joined;
    else {
      if (current) lines.push(current);
      current = clipToWidth(word, width);
    }
  }
  if (current) lines.push(current);
  if (lines.length > max) {
    const kept = lines.slice(0, max);
    kept[max - 1] = clipToWidth(`${kept[max - 1]} ${lines.slice(max).join(" ")}`, width);
    return kept;
  }
  return lines.length ? lines : [""];
};
const hang = (lines, indent) => lines.map((line, at) => (at ? `${indent}${line}` : line));

// Whole items joined with " · ", as many per line as fit; what is left is counted on the last line.
const pack = (items, width, max) => {
  const lines = [];
  for (const [at, item] of items.entries()) {
    const joined = lines.length ? `${lines.at(-1)} · ${item}` : null;
    if (joined && displayWidth(joined) <= width) lines[lines.length - 1] = joined;
    else if (lines.length < max) lines.push(clipToWidth(item, width));
    else {
      lines[max - 1] = clipToWidth(`${lines[max - 1]} …(+${items.length - at})`, width);
      break;
    }
  }
  return lines;
};

const FRAMES = { light: ["─", "╭", "╮", "│", "╰", "╯"], heavy: ["━", "┏", "┓", "┃", "┗", "┛"] };
const box = (title, right, body, width, heavy = false) => {
  const [h, tl, tr, side, bl, br] = FRAMES[heavy ? "heavy" : "light"];
  let head = `${tl}${h} ${title} `;
  let tail = right ? ` ${right} ${h}${tr}` : tr;
  if (displayWidth(head) + displayWidth(tail) + 1 > width) tail = tr;
  if (displayWidth(head) + displayWidth(tail) + 1 > width) head = `${tl}${h} ${clipToWidth(title, Math.max(1, width - 6))} `;
  return [
    `${head}${h.repeat(Math.max(0, width - displayWidth(head) - displayWidth(tail)))}${tail}`,
    ...body.map((line) => `${side} ${fit(line, width - 4)} ${side}`),
    `${bl}${h.repeat(width - 2)}${br}`,
  ];
};

const glyph = { done: "✓", impossible: "◐", now: "●", next: "○" };
const nameIn = (item, lang) => (lang === "ko" && item?.summaryKo ? item.summaryKo : item?.title ?? "unknown");
const stationTitle = (station, w, lang) => (station.kind === "lanes" ? w.lanes(station.lanes) : nameIn(station, lang));

// The step for the heavy frame and what to type, from the journey's `next`.
const stepLines = (next, w) => {
  if (next.source === "ladder") {
    const describe = w.kinds[next.kind];
    return { text: describe ? describe({ skill: next.skill, stage: next.stage, title: next.title ?? "unknown" }) : w.noNext, tail: next.say ? w.type(next.say) : w.noAuto };
  }
  if (next.source === "wait") return { text: w.wait(next.lanes), tail: w.noAuto };
  if (next.source === "handoff") return { text: next.text, tail: w.noAuto, skipped: next.skipped ? w.skipped(next.skipped.step, next.skipped.reports, next.step) : null };
  return { text: w.noNext, tail: w.noAuto };
};

const headerBox = (journey, w, width, short) => {
  const at = Date.parse(journey.generatedAt);
  const right = short ? `${day(at)} ${clock(at)}` : `${journey.folder} · ${day(at)} ${clock(at)}`;
  const inner = width - 4;
  const counts = (short ? w.countsShort : w.counts)({ since: journey.since, ...journey.summary });
  const body = [];
  if (short) {
    if (journey.summary.title) body.push(...wrap(journey.summary.title, inner, 2));
    body.push(...wrap(counts, inner, 2));
  } else {
    const label = `${w.oneLine}  `;
    const lines = [...(journey.summary.title ? wrap(journey.summary.title, inner - displayWidth(label), 2) : []), ...wrap(counts, inner - displayWidth(label), 2)];
    body.push(...lines.map((line, at2) => `${at2 ? " ".repeat(displayWidth(label)) : label}${line}`));
  }
  return box(`🔥 LIT · lit adhd · ${short ? w.whereShort : w.where}`, right, body, width);
};

const footerLine = (journey, w, width) => [clipToWidth(`  ${[journey.unread.length ? w.unread(journey.unread.join(", ")) : w.allRead, w.window(journey.since)].join(" · ")}`, width)];

// ---- 100 columns ------------------------------------------------------------------------------

// The route line, the station numbers under it and, with room, the dates; the line is solid up to what runs now.
const routeLines = (stations, w, inner) => {
  const seg = Math.max(2, Math.min(10, Math.floor((inner - 2) / stations.length)));
  const solidAfter = (station, following) => following && following.mark !== "next" && station.mark !== "next" && !(station.mark === "now" && following.mark !== "now");
  let route = "";
  for (const [at, station] of stations.entries()) route += glyph[station.mark] + (solidAfter(station, stations[at + 1]) ? "━" : "┄").repeat(seg - 1);
  const place = (labels) => {
    let out = "";
    for (const [at, label] of labels.entries()) {
      const column = at * seg;
      if (!label || displayWidth(out) > column || (at < labels.length - 1 && displayWidth(label) >= seg)) continue;
      out = `${padRight(out, column)}${label}`;
    }
    return out;
  };
  return [
    `${route}★`,
    place([...stations.map((_, at) => String(at + 1)), ""]),
    ...(seg >= 7 ? [place([...stations.map((station) => (station.mark === "next" ? w.next : day(station.atMs))), w.star])] : []),
  ];
};

const roadBox = (journey, w, lang, width) => {
  const inner = width - 4;
  const { stations } = journey;
  if (!stations.length) return box(w.road, null, [w.noStations], width);
  const body = [...routeLines(stations, w, inner), ""];
  const numberWidth = String(stations.length).length;
  const right = (station) => {
    if (station.kind === "lanes") return `${w.reports(station.reports, station.lanes)} · ${w.noGauge}`;
    const k = countText(station.done, station.total);
    return k ? `${padLeft(k, 7)}  ${bar(station.done, station.total, 10)}` : `${padLeft("·", 7)}  ${w.noGauge}`;
  };
  const rightWidth = Math.max(19, ...stations.map((station) => displayWidth(right(station))));
  for (const [at, station] of stations.entries()) {
    const left = `${padLeft(String(at + 1), numberWidth)} ${glyph[station.mark]} ${padRight(station.mark === "next" ? w.next : day(station.atMs), 5)}  `;
    body.push(`${left}${fit(stationTitle(station, w, lang), inner - displayWidth(left) - rightWidth - 2)}  ${right(station)}`);
  }
  if (journey.stationsOmitted) body.push(w.omitted(journey.stationsOmitted));
  const impossible = stations.find((station) => station.impossible);
  if (impossible) body.push("", ...wrap(w.impossible(impossible.impossible), inner, 2));
  return box(w.road, null, body, width);
};

const runningLines = (journey, w, lang, inner) => {
  const out = [];
  const { running } = journey;
  if (running.self) {
    out.push(clipToWidth(w.self(running.self.title), inner));
    const stage = [running.self.skill, running.self.stage].filter(Boolean).join(" · ");
    if (stage) out.push(w.stage(stage));
  }
  for (const title of running.sessions) out.push(clipToWidth(w.other(title), inner));
  for (const run of running.runs) {
    const k = countText(run.done, run.total);
    out.push(clipToWidth(w.run(nameIn(run, lang), k ? ` ${k}` : ""), inner));
  }
  if (running.lanes) {
    out.push(w.lanesRun(running.lanes.total, running.lanes.reports));
    out.push(...pack(running.lanes.names.map((name) => clipToWidth(flat(name), 26)), inner - 2, 3).map((line) => `  ${line}`));
  }
  for (const run of running.cancelled) out.push(...hang(wrap(w.cancelled(run.title, `${day(run.atMs)} ${clock(run.atMs)}`), inner - 2, 2), "  "));
  return out.length ? out : [w.nothingRunning];
};

const waitingLines = (journey, w, inner) => {
  const out = [];
  const { waiting } = journey;
  if (waiting.pushes.length) {
    out.push(w.push(waiting.pushes.length));
    out.push(...wrap(`${waiting.pushes.map((item) => `${item.name} ${item.ahead}`).join(" · ")} ${w.commits}`, inner - 3, 3).map((line) => `   ${line}`));
  }
  for (const session of waiting.sessions) {
    out.push(clipToWidth(w.session(session.title), inner));
    if (session.question) out.push(clipToWidth(`   “${session.question}”`, inner));
  }
  for (const item of waiting.parked) out.push(...hang(wrap(w.parked(item.count, item.title), inner - 3, 2), "   "));
  for (const ask of waiting.asks) out.push(...hang(wrap(`⏳ ${ask}`, inner - 3, 2), "   "));
  for (const run of waiting.restarts) out.push(...hang(wrap(w.restart(run.title), inner - 3, 2), "   "));
  if (!out.length) return [w.nothingWaiting];
  if (waiting.pushes.length) out.push("", w.cannot);
  return out;
};

const PANEL_LEFT = Math.floor((WIDE - 7) / 2);
const PANEL_SPLIT = 2 + PANEL_LEFT + 1;
const twoPanels = (leftTitle, left, rightTitle, right, width) => {
  const leftInner = Math.floor((width - 7) / 2);
  const rightInner = width - 7 - leftInner;
  const top = (title, inner, corner) => {
    const head = `─ ${clipToWidth(title, inner - 2)} `;
    return `${head}${"─".repeat(Math.max(0, inner + 2 - displayWidth(head)))}${corner}`;
  };
  const lines = [`╭${top(leftTitle, leftInner, "┬")}${top(rightTitle, rightInner, "╮")}`];
  for (let at = 0; at < Math.max(left.length, right.length); at += 1) lines.push(`│ ${fit(left[at] ?? "", leftInner)} │ ${fit(right[at] ?? "", rightInner)} │`);
  lines.push(`╰${"─".repeat(leftInner + 2)}┴${"─".repeat(rightInner + 2)}╯`);
  return lines;
};

const labelWidth = (w) => Math.max(displayWidth(w.met), displayWidth(w.road2));
const metLine = (star, w, cells, short) => {
  const label = short ? padRight(w.metShort, 5) : padRight(w.met, labelWidth(w));
  const gap = short ? "" : " ";
  if (!star.known) return `${label} ${gap}${w.metUnknown(star.measures.filter((measure) => measure.met === null).length)}`;
  return `${label} ${gap}${bar(star.met, star.total, cells)}  ${short ? `${star.met}/${star.total}` : `${padRight(`${star.met}/${star.total}`, 13)}${w.metHint}`}`;
};
const roadLine = (road, w, cells, short) => {
  const label = short ? padRight(w.road2Short, 5) : padRight(w.road2, labelWidth(w));
  const gap = short ? "" : " ";
  const k = countText(road.done, road.total);
  if (!k) return `${label} ${gap}${w.unknownTotal}`;
  const text = `${k} (${Math.floor((road.done * 100) / road.total)}%)`;
  return `${label} ${gap}${bar(road.done, road.total, cells)}  ${short ? text : `${padRight(text, 13)}${w.roadHint}`}`;
};

const starBox = (journey, w, width) => {
  const inner = width - 4;
  const star = journey.northStar;
  const body = [];
  if (star) {
    const sentence = star.measures.map((measure) => [measure.name, measure.bar].filter(Boolean).join(" ")).join(" · ");
    const label = `${w.starLine}: `;
    body.push(...hang(wrap(sentence, inner - displayWidth(label), 2), " ".repeat(displayWidth(label))).map((line, at) => (at ? line : `${label}${line}`)));
    body.push("", metLine(star, w, 30, false), roadLine(journey.roadmap, w, 30, false), "");
    const nameWidth = Math.floor((inner - 2) / 2) - 4 - 16;
    const cells = star.measures.map((measure) => {
      const mark = measure.met === true ? "✓" : measure.met === false ? "○" : "?";
      const state = measure.met === true ? w.ticked(measure.row) : measure.met === false ? w.open(measure.row) : w.noRow;
      return `${mark} ${fit(measure.name, nameWidth)} ${state}`;
    });
    const half = Math.ceil(cells.length / 2);
    const column = Math.floor((inner - 2) / 2);
    for (let at = 0; at < half; at += 1) body.push(`  ${fit(cells[at], column - 2)}${cells[half + at] ? `  ${clipToWidth(cells[half + at], column - 2)}` : ""}`);
    for (const note of star.notes) body.push(clipToWidth(`  ${w.note(note.row, note.date ? note.date.slice(5) : null, note.text)}`, inner));
  } else {
    body.push(...wrap(w.noStar, inner, 2), "", roadLine(journey.roadmap, w, 30, false));
  }
  const withCount = (plan) => `${plan.name}${countText(plan.done, plan.total) ? ` ${countText(plan.done, plan.total)}` : ""}`;
  if (journey.stalePlans.length) body.push(...hang(wrap(w.stale(journey.stalePlans.length, journey.stalePlans.map(withCount).join(" · ")), inner - 4, 3), "  ").map((line) => `  ${line}`));
  if (journey.dropped?.length) body.push(...hang(wrap(w.dropped(journey.dropped.length, journey.dropped.map((plan) => plan.title).join(" · ")), inner - 4, 2), "  ").map((line) => `  ${line}`));
  return box(star ? `${w.starTitle} · ${star.title}` : w.starTitle, null, body, width);
};

const nextBox = (journey, w, width, short) => {
  const inner = width - 4;
  const step = stepLines(journey.next, w);
  const body = wrap(step.text, inner - 2, short ? 2 : 3).map((line, at) => `${at ? "  " : "▶ "}${line}`);
  if (step.skipped && !short) body.push(...wrap(step.skipped, inner - 2, 2).map((line) => `  ${line}`));
  body.push(`  ${step.tail}`);
  return box(short ? w.nextShort : w.nextTitle, null, body, width, true);
};

// Each drawn line carries the section it belongs to, so the painter can colour its frame.
const tagged = (tag, lines, extra = {}) => lines.map((text) => ({ text, tag, ...extra }));

const renderWide = (journey, w, lang) => {
  const left = PANEL_LEFT;
  return [
    ...tagged("header", headerBox(journey, w, WIDE, false)),
    ...tagged("road", roadBox(journey, w, lang, WIDE)),
    ...tagged("panels", twoPanels(w.running, runningLines(journey, w, lang, left), w.waiting, waitingLines(journey, w, WIDE - 7 - left), WIDE), { split: PANEL_SPLIT }),
    ...tagged("star", starBox(journey, w, WIDE)),
    ...tagged("next", nextBox(journey, w, WIDE, false)),
    ...tagged("footer", footerLine(journey, w, WIDE)),
  ];
};

// ---- narrower: the route turns vertical ---------------------------------------------------------

const renderNarrow = (journey, w, lang, width) => {
  const out = [...tagged("header", headerBox(journey, w, width, true))];
  const { stations, northStar: star, roadmap, running, waiting } = journey;
  const road = [];
  if (stations.length) {
    road.push(` ${w.start}`);
    for (const [at, station] of stations.entries()) {
      const k = countText(station.done, station.total);
      const right = station.kind === "lanes" ? w.reportsShort(station.reports, station.lanes) : k ? `${padLeft(k, 5)} ${bar(station.done, station.total, 8)}` : "";
      const left = `  ${glyph[station.mark]} ${padRight(station.mark === "next" ? w.next : day(station.atMs), 5)}  `;
      const title = `${stationTitle(station, w, lang)}${station.mark === "now" ? ` ${w.nowTag}` : ""}`;
      road.push(right ? `${left}${fit(title, width - displayWidth(left) - displayWidth(right) - 1)} ${right}` : clipToWidth(`${left}${title}`, width));
      if (station.cancelledAtMs) road.push(clipToWidth(`  ┆        ${w.cancelledShort(clock(station.cancelledAtMs))}`, width));
      const following = stations[at + 1];
      // Solid up to what runs now, dotted from there to the star.
      const solid = following && following.mark !== "next" && station.mark !== "next" && !(station.mark === "now" && following.mark !== "now");
      if (following || !station.cancelledAtMs) road.push(`  ${solid ? "│" : "┆"}`);
    }
    const met = star?.known ? w.metStar(star.met, star.total) : null;
    const roadText = countText(roadmap.done, roadmap.total) ? w.roadStar(roadmap.done, roadmap.total) : null;
    const together = [star ? met : w.noStarShort, roadText].filter(Boolean).join(" · ");
    road.push(clipToWidth(`  ★ ${w.star}  ${star ? together || w.noStarShort : together}`, width));
  } else {
    road.push(` ${w.noStations}`);
  }
  out.push(...tagged("vroute", road));

  const inner = width - 4;
  const now = [];
  if (running.self) now.push(clipToWidth(`${w.self(running.self.title)}${running.self.stage ? ` (${running.self.stage})` : ""}`, inner));
  for (const title of running.sessions.slice(0, 1)) now.push(clipToWidth(w.other(title), inner));
  for (const run of running.runs) now.push(clipToWidth(w.run(nameIn(run, lang), countText(run.done, run.total) ? ` ${countText(run.done, run.total)}` : ""), inner));
  if (running.lanes) now.push(w.lanesShort(running.lanes.total, running.lanes.reports));
  for (const run of running.cancelled.slice(0, 1)) now.push(clipToWidth(w.cancelled(run.title, clock(run.atMs)), inner));
  const asks = [
    waiting.pushes.length ? w.pushShort(waiting.pushes.length) : null,
    waiting.sessions.length ? w.sessionShort(waiting.sessions.length) : null,
    waiting.parked.length ? w.parkedShort(waiting.parked.reduce((sum, item) => sum + item.count, 0)) : null,
    waiting.asks.length ? w.asksShort(waiting.asks.length) : null,
    waiting.restarts.length ? w.restartShort(waiting.restarts.length) : null,
  ].filter(Boolean);
  if (asks.length) now.push(...hang(wrap(`⏳ ${asks.join(" · ")}`, inner - 3, 3), "   "));
  out.push(...tagged("now", box(w.nowBox, null, now.length ? now : [w.nothingRunning, w.nothingWaiting], width)));

  const cells = Math.max(4, Math.min(20, width - 30));
  const starBody = [];
  if (star) {
    const line = metLine(star, w, cells, true);
    const passed = star.measures.filter((measure) => measure.met === true).map((measure) => `${clipToWidth(measure.name, 14)} ✓`).join(" ");
    starBody.push(clipToWidth(displayWidth(`${line}  ${passed}`) <= inner ? `${line}  ${passed}` : line, inner), roadLine(roadmap, w, cells, true));
    const left = star.measures.filter((measure) => measure.met !== true);
    if (left.length) starBody.push(...wrap(w.remaining(left.map((measure) => measure.name).join(" · ")), inner, 2));
  } else {
    starBody.push(w.noStarShort, roadLine(roadmap, w, cells, true));
  }
  out.push(...tagged("star", box(w.starShort, null, starBody, width)));
  out.push(...tagged("next", nextBox(journey, w, width, true)));
  out.push(...tagged("footer", footerLine(journey, w, width)));
  return out;
};

// ---------------------------------------------------------------------------------------------
// Colour: the LIT look (the Tokyo Night stops of the HUD's pill), only on laid-out characters
// ---------------------------------------------------------------------------------------------

const TN = {
  cyan: [125, 207, 255], blue: [122, 162, 247], magenta: [187, 154, 247], red: [247, 118, 142], green: [158, 206, 106],
  amber: [224, 175, 104], orange: [255, 158, 100], yellow: [255, 215, 95], ink: [192, 202, 245], dim: [86, 95, 137], faint: [59, 66, 97], dark: [26, 27, 38],
};
const PILL_STOPS = [TN.cyan, TN.blue, TN.magenta, TN.red];
const mix = (a, b, t) => a.map((value, at) => Math.round(value + (b[at] - value) * Math.max(0, Math.min(1, t))));
const pillStop = (t) => {
  const scaled = Math.max(0, Math.min(1, t)) * (PILL_STOPS.length - 1);
  const at = Math.min(PILL_STOPS.length - 2, Math.floor(scaled));
  return mix(PILL_STOPS[at], PILL_STOPS[at + 1], scaled - at);
};
const SECTION = { header: TN.magenta, road: TN.cyan, star: TN.amber, now: TN.blue, footer: TN.dim };
const FRAME = /[╭╮╰╯─│┬┴┏┓┗┛━┃]/u;
const LEVELS = [0, 95, 135, 175, 215, 255];

// The xterm palette entry (16-255) nearest to an RGB colour: the 6x6x6 cube or the grey ramp.
const nearest256 = ([red, green, blue]) => {
  const level = (value) => LEVELS.reduce((best, step, at) => (Math.abs(step - value) < Math.abs(LEVELS[best] - value) ? at : best), 0);
  const cube = 16 + 36 * level(red) + 6 * level(green) + level(blue);
  const grey = 232 + Math.max(0, Math.min(23, Math.round(((red + green + blue) / 3 - 8) / 10)));
  const away = (code) => {
    const target = code >= 232 ? Array(3).fill(8 + (code - 232) * 10) : [LEVELS[Math.floor((code - 16) / 36)], LEVELS[Math.floor((code - 16) / 6) % 6], LEVELS[(code - 16) % 6]];
    return target.reduce((sum, value, at) => sum + (value - [red, green, blue][at]) ** 2, 0);
  };
  return away(grey) < away(cube) ? grey : cube;
};

const escapeFor = (style, depth) => {
  const codes = [];
  if (style.bold) codes.push("1");
  const rgb = (colour, base) => (depth === "truecolor" ? `${base};2;${colour.join(";")}` : `${base};5;${nearest256(colour)}`);
  if (style.fg) codes.push(rgb(style.fg, 38));
  if (style.bg) codes.push(rgb(style.bg, 48));
  return codes.length ? `\x1b[${codes.join(";")}m` : "";
};

// Character index ranges of every match of `pattern` in the characters of a line.
const spansOf = (chars, pattern) => {
  const text = chars.join("");
  return [...text.matchAll(pattern)].map((match) => {
    const from = [...text.slice(0, match.index)].length;
    return [from, from + [...match[0]].length];
  });
};

// One laid-out line in the LIT colours: escapes wrap whole characters and never change the text.
const paintLine = ({ text, tag, split }, width, depth) => {
  const chars = [...text];
  const style = chars.map(() => ({}));
  const columns = [];
  let column = 0;
  for (const ch of chars) {
    columns.push(column);
    column += displayWidth(ch);
  }
  const apply = (from, to, patch) => { for (let at = from; at < to; at += 1) Object.assign(style[at], patch); };
  const finish = () => {
    let out = "";
    let run = "";
    let current = "";
    const flush = () => {
      if (run) out += current ? `${current}${run}\x1b[0m` : run;
      run = "";
    };
    chars.forEach((ch, at) => {
      const code = ch === " " && !style[at].bg ? "" : escapeFor(style[at], depth);
      if (code !== current) {
        flush();
        current = code;
      }
      run += ch;
    });
    flush();
    return out;
  };
  if (tag === "footer") {
    apply(0, chars.length, { fg: TN.dim });
    return finish();
  }
  const sectionAt = (at) => {
    if (tag === "panels") return columns[at] < split ? TN.blue : TN.orange;
    if (tag === "next" || tag === "header") return pillStop(columns[at] / Math.max(1, width - 1));
    return SECTION[tag] ?? TN.cyan;
  };
  const opening = /^[╭╰┏┗]/u.test(text);
  const frame = new Set();
  if (opening) chars.forEach((ch, at) => { if (FRAME.test(ch)) frame.add(at); });
  else if (/^[│┃]/u.test(text)) {
    frame.add(0);
    frame.add(chars.length - 1);
    if (tag === "panels") chars.forEach((ch, at) => { if (ch === "│" && columns[at] === split) frame.add(at); });
  }
  if (/^[╭┏]/u.test(text)) {
    // Titles are bold in their section's colour; the header's `🔥 LIT` is the HUD's pill.
    for (const [from, to] of spansOf(chars, /[─━] [^─━]+? (?=[─━])/gu)) apply(from + 2, to - 1, { bold: true, fg: sectionAt(from + 2) });
    const [pill] = spansOf(chars, / 🔥 LIT /gu);
    if (pill) for (let at = pill[0]; at < pill[1]; at += 1) Object.assign(style[at], { bold: true, bg: pillStop((at - pill[0]) / Math.max(1, pill[1] - pill[0] - 1)), fg: TN.dark });
    for (const [from, to] of spansOf(chars, /\d\d-\d\d \d\d:\d\d/gu)) apply(from, to, { bold: false, fg: TN.dim });
  } else {
    const [route] = tag === "road" ? spansOf(chars, /[✓◐●○━┄★]{4,}/gu) : [];
    if (route && text.includes("★")) {
      // The finished part of the route is a green-to-cyan gradient, now is bright, the future is dim, the star is amber.
      const nowAt = chars.findIndex((ch, at) => at >= route[0] && (ch === "●" || ch === "○"));
      const end = nowAt < 0 ? route[1] : nowAt;
      for (let at = route[0]; at < route[1]; at += 1) {
        if (at < end) Object.assign(style[at], { fg: mix(TN.green, TN.cyan, (at - route[0]) / Math.max(1, end - route[0])), bold: chars[at] !== "━" });
        else if (chars[at] === "●") Object.assign(style[at], { bold: true, fg: TN.yellow });
        else if (chars[at] === "★") Object.assign(style[at], { bold: true, fg: TN.amber });
        else Object.assign(style[at], { fg: TN.faint });
      }
    } else {
      chars.forEach((ch, at) => {
        if (frame.has(at)) return;
        if (ch === "✓") Object.assign(style[at], { bold: true, fg: TN.green });
        else if (ch === "◐" || ch === "★") Object.assign(style[at], { bold: true, fg: TN.amber });
        else if (ch === "●") Object.assign(style[at], { bold: true, fg: TN.yellow });
        else if (ch === "○") Object.assign(style[at], { fg: TN.dim });
        else if (ch === "┄" || ch === "┆" || ch === "░") Object.assign(style[at], { fg: TN.faint });
        else if (ch === "│" && tag === "vroute") Object.assign(style[at], { fg: TN.green });
        else if (ch === "▶") Object.assign(style[at], { bold: true, fg: TN.red });
      });
      // A waiting item or a cancel colours the rest of its cell.
      for (const [mark, colour] of [["⏳", TN.orange], ["✕", TN.red]]) {
        chars.forEach((ch, at) => {
          if (ch !== mark) return;
          let end = at;
          while (end < chars.length && !frame.has(end)) end += 1;
          apply(at, end, { fg: colour });
          style[at].bold = true;
        });
      }
      for (const [from, to] of spansOf(chars, /█+/gu)) for (let at = from; at < to; at += 1) style[at].fg = mix(TN.green, TN.cyan, (at - from) / Math.max(1, to - from - 1));
      for (const [from, to] of spansOf(chars, /\d+\/\d+(?: \(\d+%\))?/gu)) apply(from, to, { bold: true, fg: TN.ink });
      for (const [from, to] of spansOf(chars, /(?<![\d/-])\d\d-\d\d(?: \d\d:\d\d)?(?![\d/-])/gu)) apply(from, to, { fg: TN.dim });
      for (const [from, to] of spansOf(chars, /← [^│┃]*/gu)) apply(from, to, { fg: TN.dim });
    }
  }
  frame.forEach((at) => Object.assign(style[at], { fg: sectionAt(at), bold: false }));
  return finish();
};

// ---- ASCII: for terminals without UTF-8, every glyph keeps its display width -------------------------

const ASCII = new Map(Object.entries({
  "✓": "v", "◐": "~", "●": "*", "○": "o", "★": "*", "━": "=", "┄": ".", "█": "#", "░": ".", "✕": "x", "▶": ">", "┆": ":",
  "╭": "+", "╮": "+", "╰": "+", "╯": "+", "┬": "+", "┴": "+", "┏": "+", "┓": "+", "┗": "+", "┛": "+", "─": "-", "│": "|", "┃": "|",
  "①": "1", "②": "2", "③": "3", "④": "4", "⑤": "5", "←": "<", "→": ">", "…": ".", "·": "-", "≤": "<", "≥": ">", "“": "\"", "”": "\"", "‘": "'", "’": "'", "—": "-", "–": "-",
  "⏳": "! ", "🔥": "**",
}));
const toAscii = (text) => [...text].map((ch) => {
  if (ASCII.has(ch)) return ASCII.get(ch);
  if (ch.codePointAt(0) < 0x80 || ch === "\n" || /\p{Script=Hangul}/u.test(ch)) return ch;
  return "?".repeat(displayWidth(ch));
}).join("");

/**
 * The journey as text. `width` is the terminal's: 100 columns or more draws the 100-column map, anything
 * narrower the vertical route; no line is wider than `width`. `color` adds the LIT colours (`depth` is
 * `truecolor` or `256`) as escapes around laid-out characters only; `glyphs: "ascii"` swaps every box and
 * status glyph for ASCII of the same width.
 */
export const renderJourney = (journey, { lang = "ko", width = WIDE, color = false, depth = "truecolor", glyphs = "unicode" } = {}) => {
  const w = WORDS[lang] ?? WORDS.en;
  const columns = Number.isInteger(width) && width > 0 ? width : WIDE;
  const drawn = Math.min(columns, WIDE);
  const lines = (columns >= WIDE ? renderWide(journey, w, lang) : renderNarrow(journey, w, lang, columns)).map((line) => ({ ...line, text: clipToWidth(line.text, drawn) }));
  const text = `${(color ? lines.map((line) => paintLine(line, drawn, depth)) : lines.map((line) => line.text)).join("\n")}\n`;
  return glyphs === "ascii" ? toAscii(text) : text;
};

// ---------------------------------------------------------------------------------------------
// Markdown: the same five sections for a chat reply
// ---------------------------------------------------------------------------------------------

const MD = {
  ko: {
    date: "날짜", plan: "계획", progress: "진행", self: "이 세션", other: "다른 세션", run: "실행 중", cancelled: "실행 취소",
    push: (n) => `push 허락 ${n}건`, pushNote: "(하나씩 따로 yes)", session: "답을 기다리는 세션", parked: (n) => `멈춘 단계 ${n}개`, restart: "취소된 실행을 다시 시작할지:",
    measure: "기준", bar: "목표", row: "측정 줄", state: "상태", ticked: "체크됨", open: "열림", rowLabel: (row) => `${row}번 줄`,
  },
  en: {
    date: "date", plan: "plan", progress: "progress", self: "This session", other: "Another session", run: "Running", cancelled: "Run cancelled",
    push: (n) => plural(n, "push to allow", "pushes to allow"), pushNote: "(one yes each)", session: "A session waits for your answer", parked: (n) => plural(n, "parked step", "parked steps"), restart: "Start the cancelled run again?",
    measure: "bar", bar: "target", row: "measured by", state: "state", ticked: "ticked", open: "open", rowLabel: (row) => `row ${row}`,
  },
};
const MD_STATUS = { done: "✅", impossible: "🟡", now: "🔵", next: "⚪" };
const mdBar = (done, total, cells) => (bar(done, total, cells) ? `\`${bar(done, total, cells)}\`` : null);

/** The journey as GitHub markdown. Every record string is escaped, so it cannot open markup or break a table. */
export const renderJourneyMarkdown = (journey, { lang = "ko" } = {}) => {
  const w = WORDS[lang] ?? WORDS.en;
  const m = MD[lang] ?? MD.en;
  const at = Date.parse(journey.generatedAt);
  const out = [`## 🔥 LIT · lit adhd — ${w.where}`, `<sub>${plain(journey.folder)} · ${day(at)} ${clock(at)} · ${w.window(journey.since)}</sub>`, ""];
  out.push(journey.summary.title ? `> **${w.oneLine}** ${plain(journey.summary.title)}  ` : `> **${w.oneLine}**  `, `> ${plain(w.counts({ since: journey.since, ...journey.summary }))}`, "");

  out.push(`### ${w.road}`, "");
  const star = journey.northStar;
  const road = journey.roadmap;
  if (journey.stations.length) {
    out.push("```text", ...routeLines(journey.stations, w, 76), "```", "");
    out.push(`| # | | ${m.date} | ${m.plan} | ${m.progress} |`, "|---:|:---:|:---:|---|---|");
    journey.stations.forEach((station, index) => {
      const k = countText(station.done, station.total);
      const progress = station.kind === "lanes" ? `${w.reports(station.reports, station.lanes)} · ${w.noGauge}` : k ? `${mdBar(station.done, station.total, 10)} **${k}**` : w.noGauge;
      const name = plain(stationTitle(station, w, lang)) + (station.cancelledAtMs ? ` <sub>${plain(w.cancelledShort(`${day(station.cancelledAtMs)} ${clock(station.cancelledAtMs)}`))}</sub>` : "");
      out.push(`| ${index + 1} | ${MD_STATUS[station.mark]} | ${station.mark === "next" ? w.next : day(station.atMs)} | ${name} | ${progress} |`);
    });
    const met = star?.known ? w.metStar(star.met, star.total) : null;
    const roadText = countText(road.done, road.total) ? w.roadStar(road.done, road.total) : null;
    out.push(`| | ⭐ | | **${w.star}** | ${plain([star ? met : w.noStarShort, roadText].filter(Boolean).join(" · ") || w.noStarShort)} |`);
    if (journey.stationsOmitted) out.push("", `_${plain(w.omitted(journey.stationsOmitted))}_`);
    const impossible = journey.stations.find((station) => station.impossible);
    if (impossible) out.push("", `> ${plain(w.impossible(impossible.impossible))}`);
  } else {
    out.push(`_${plain(w.noStations)}_`);
  }
  out.push("", `### ${w.running}`, "");

  const { running, waiting } = journey;
  const items = [];
  if (running.self) items.push(`- 🔵 **${m.self}**: ${plain(running.self.title)}${running.self.skill ? ` · \`${[running.self.skill, running.self.stage].filter(Boolean).join(" · ").replace(/`/gu, "'")}\`` : ""}`);
  for (const title of running.sessions) items.push(`- 🔵 **${m.other}**: ${plain(title)}`);
  for (const run of running.runs) items.push(`- 🔵 **${m.run}**: ${plain(nameIn(run, lang))}${countText(run.done, run.total) ? ` ${mdBar(run.done, run.total, 10)} **${countText(run.done, run.total)}**` : ""}`);
  if (running.lanes) items.push(`- 🔵 **${plain(w.lanes(running.lanes.total))}**: ${plain(w.reports(running.lanes.reports, running.lanes.total))} — ${running.lanes.names.map((name) => plain(name)).join(" · ")}`);
  for (const run of running.cancelled) items.push(`- ❌ **${m.cancelled}** ${day(run.atMs)} ${clock(run.atMs)}: ${plain(run.title)}`);
  out.push(...(items.length ? items : [`_${w.nothingRunning}_`]), "", `### ${w.waiting}`, "");

  const waits = [];
  if (waiting.pushes.length) waits.push(`- ⏳ **${m.push(waiting.pushes.length)}** ${m.pushNote}: ${waiting.pushes.map((item) => `${plain(item.name)} **${item.ahead}**`).join(" · ")} ${w.commits}`);
  for (const session of waiting.sessions) waits.push(`- ⏳ **${m.session}**: ${plain(session.title)}${session.question ? ` — “${plain(session.question)}”` : ""}`);
  for (const item of waiting.parked) waits.push(`- ⏳ **${m.parked(item.count)}**: ${plain(item.title)} (\`lit approve\` / \`lit deny\`)`);
  for (const ask of waiting.asks) waits.push(`- ⏳ ${plain(ask)}`);
  for (const run of waiting.restarts) waits.push(`- ⏳ **${m.restart}** ${plain(run.title)}`);
  out.push(...(waits.length ? waits : [`_${w.nothingWaiting}_`]));
  if (waiting.pushes.length) out.push("", `<sub>${w.cannot}</sub>`);

  out.push("", `### ${w.starTitle}${star ? ` · ${plain(star.title)}` : ""}`, "");
  if (star) {
    out.push(`| ${m.measure} | ${m.bar} | ${m.row} | ${m.state} |`, "|---|---|---|---|");
    for (const measure of star.measures) {
      const state = measure.met === true ? `✅ ${m.ticked}` : measure.met === false ? `⚪ ${m.open}` : `❔ ${w.noRow}`;
      out.push(`| ${plain(measure.name)} | ${plain(measure.bar)} | ${measure.row ? m.rowLabel(measure.row) : "—"} | ${state} |`);
    }
    out.push("", star.known ? `**${w.met}** ${mdBar(star.met, star.total, 20)} **${star.met}/${star.total}**  ` : `**${w.met}** ${plain(w.metUnknown(star.measures.filter((measure) => measure.met === null).length))}  `);
  } else {
    out.push(`_${plain(w.noStar)}_`, "");
  }
  out.push(countText(road.done, road.total) ? `**${w.road2}** ${mdBar(road.done, road.total, 20)} **${countText(road.done, road.total)} (${Math.floor((road.done * 100) / road.total)}%)**` : `**${w.road2}** ${w.unknownTotal}`);
  for (const note of star?.notes ?? []) out.push("", `> ${plain(w.note(note.row, note.date ? note.date.slice(5) : null, note.text))}`);
  const withCount = (plan) => `${plan.name}${countText(plan.done, plan.total) ? ` ${countText(plan.done, plan.total)}` : ""}`;
  if (journey.stalePlans.length) out.push("", `_${plain(w.stale(journey.stalePlans.length, journey.stalePlans.map(withCount).join(" · ")))}_`);
  if (journey.dropped?.length) out.push("", `_${plain(w.dropped(journey.dropped.length, journey.dropped.map((plan) => plan.title).join(" · ")))}_`);

  const step = stepLines(journey.next, w);
  out.push("", `### ${w.nextTitle}`, "", `> **▶ ${plain(step.text)}**  `);
  if (step.skipped) out.push(`> ${plain(step.skipped)}  `);
  out.push(`> _${plain(step.tail)}_`, "", `<sub>${plain(journey.unread.length ? w.unread(journey.unread.join(", ")) : w.allRead)} · ${plain(w.window(journey.since))}</sub>`);
  return `${out.join("\n")}\n`;
};
