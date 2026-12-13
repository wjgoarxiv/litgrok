// The hook half of the project rule's "Skill plans" section. Grok Build drops an allowing prompt hook's output, so the
// plan reaches the model three ways: the rule itself (every turn), the first tool call of the turn (`PreToolUse`
// `additionalContext`, once) and one `Stop` block naming each planned skill neither loaded nor skipped.
//
// The prompt hook computes the plan from the visible prompt (relayed agent text, fences, inline code and quoted lines
// removed) and writes it to `.grok/litgrok/skill-plan/<session key>.json`, the key the session ledger uses. A plan
// lives for one turn; the same file also keeps, for the whole session, every skill whose `SKILL.md` `PostToolUse` saw
// read, so a skill read in an earlier turn counts as loaded. A moved skill's same-name note (its description starts
// `Moved: <id> `) never counts: only the extension's own SKILL.md does. A `lit …` prompt that continues a running
// workflow row does not ask for the `litwork` lead again. The Stop check blocks at most once per turn and is never
// asked during this session's start-work run. The reply text it reads for SKIP lines and a closing question,
// `lastAssistantMessage`, is a host field no Grok Build document names; without it only an `ask_user_question` call
// counts as ending on a question, and no SKIP line is seen.
import { existsSync, lstatSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { visiblePromptText } from './record-passive-event.mjs';

const SKILLS_DIRECTORY = join(dirname(dirname(fileURLToPath(import.meta.url))), 'skills');
const SCHEMA = 'litgrok.skill-plan/v1';
export const SKILL_PLAN_SIGNAL = 'skill-plan-check';
const MAX_COMPANIONS = 8;
const MAX_PLAN_BYTES = 64 * 1024;
const MAX_LOADED = 64;
const READ_TOOLS = /^(?:read_file|read|view|view_file|open_file)$/iu;
const SHELL_TOOLS = /^(?:run_terminal_command|bash|shell|run_command)$/iu;
const SKILL_FILE = /(?:^|[\\/])([a-z0-9][a-z0-9-]*)[\\/]SKILL\.md$/iu;
const SHELL_SKILL_FILE = /[^\s'"`;|&<>]*[\\/]([a-z0-9][a-z0-9-]*)[\\/]SKILL\.md(?=$|[\s'"`;|&<>])/giu;

// Words of one group. An ASCII word matches whole; a Korean word matches inside a longer word, and a one-syllable
// Korean word only when no Hangul syllable precedes it (so `덱` never matches inside `인덱스`).
function words(list) {
  return list.map((word) => {
    const escaped = word.replace(/[.*+?^${}()|[\]\\]/gu, '\\$&').replace(/ /gu, '\\s*');
    if (/^[\x20-\x7e]+$/u.test(word)) return new RegExp(`(?<![a-z0-9])${escaped}(?![a-z0-9])`, 'iu');
    return [...word].length === 1 ? new RegExp(`(?<![가-힣])${escaped}`, 'u') : new RegExp(escaped, 'u');
  });
}
const hits = (patterns, text) => patterns.filter((pattern) => pattern.test(text)).length;

const FILM_VERBS = words(['만들', '제작', '뽑아', '렌더', '작성', 'make', 'create', 'render', 'produce', 'build', 'design', 'turn']);
const FILM_COMPOUNDS = words(['모션그래픽', '타이포 모션', '키네틱 타이포', '타이포그래피 영상', '가사 영상', '리릭 비디오', '뮤직비디오', '오프닝 타이틀', '타이틀 시퀀스', '인트로 영상', 'motion graphics', 'kinetic typography', 'kinetic type', 'typographic motion', 'lyric video', 'music video', 'title sequence', 'opening titles', 'intro video']);
const FILM_NOUNS = words(['영상', '비디오', '클립', 'video', 'clip']);
const FILM_EXCLUSIONS = [
  words(['편집', '자막', '색보정', '트리밍', '잘라', 'edit', 'caption', 'trim', 'crop', 'color-grade', 'colour-grade']),
  words(['스크립트', '대본', '썸네일', '요약', '기획안', 'script', 'transcript', 'thumbnail', 'summary', 'storyboard']),
];
const EMBED = words(['넣', '삽입', 'embed', 'insert', '배경 영상', 'background video']);
const INTERFACE = words(['페이지', '웹사이트', '랜딩', '화면', '컴포넌트', '버튼', 'page', 'website', 'landing', 'screen', 'component', 'button']);
const CONTAINERS = [...INTERFACE, ...words(['발표자료', '슬라이드', 'PPT', '덱', '보고서', '문서', 'slides', 'deck', 'pptx', 'report', 'document'])];
// The nouns of a document or a figure are also code words (a doc comment, a dependency graph, 키워드), so those
// sections plan their skill only beside a verb that makes, writes or draws one.
const MAKE_VERBS = words(['만들', '작성', '그려', '그리기', '그릴', '제작', '뽑아', '정리', '써', 'make', 'create', 'write', 'draft', 'draw', 'plot', 'build', 'produce', 'render', 'generate', 'prepare', 'design', 'turn']);
const PLAIN_TEXT_FILE = /\.(?:md|markdown|txt)(?![a-z0-9])|markdown|마크다운|plain text/iu;
const SCHEMATIC = words(['P&ID', 'PFD', 'BFD', '공정도', '계장도', '장치도', '모식도', '배치도', '계통도', '단면도', 'apparatus', 'isometric cutaway', 'equipment layout']);
const BARE_PRESENTATION = words(['발표']);
const PPTX = words(['slides', 'slide', 'deck', 'presentation', 'PPT', 'pptx', '발표자료', '발표', '슬라이드', '덱', '피피티']);

function filmRequest(text) {
  if (!hits(FILM_VERBS, text) || !(hits(FILM_COMPOUNDS, text) || hits(FILM_NOUNS, text))) return false;
  if (FILM_EXCLUSIONS.some((group) => hits(group, text))) return false;
  // A video player or a clipboard button is interface work unless the prompt names a kind of film.
  if (hits(INTERFACE, text) && !hits(FILM_COMPOUNDS, text)) return false;
  if (hits(EMBED, text) && hits(CONTAINERS, text)) return false;
  return !hits(SCHEMATIC, text);
}

/**
 * The one trigger table: each row is a section of `.grok/rules/00-litgrok.md` after "Skill plans", in the rule's
 * order, and the words it names. `test/skill-plan-gate.test.mjs` checks every id is a shipped skill.
 */
export const SKILL_TRIGGERS = Object.freeze([
  { id: 'lit-typographic-motion', section: 'New film selection', match: filmRequest },
  { id: 'lit-schematic', section: 'Equipment drawings', patterns: SCHEMATIC },
  { id: 'lit-scientific-visualization', section: 'Equipment drawings', made: true, patterns: words(['그래프', '플롯', '차트', '산점도', '히스토그램', 'plot', 'plots', 'graph', 'graphs', 'chart', 'charts', 'scatter plot', 'histogram']) },
  { id: 'lit-diagram-drawer', section: 'Equipment drawings', patterns: words(['다이어그램', '구성도', '도식', '흐름도', '순서도', '개념도', 'diagram', 'diagrams', 'flowchart']) },
  { id: 'lit-adhd', section: 'Brief over sessions', patterns: words(['adhd', 'rewind', 'where was i', 'catch up', '어디까지', '브리핑']) },
  { id: 'lit-hijack', section: 'Mechanism ports', patterns: words(['hijack', 'hijacking', '하이재킹', '하이잭']) },
  { id: 'lit-docx', section: 'Office output selection', office: true, made: true, patterns: words(['report', 'reports', 'doc', 'docx', 'Word', '보고서', '리포트', '기획서', '제안서', '문서', '워드']) },
  { id: 'lit-xlsx', section: 'Office output selection', office: true, made: true, patterns: words(['spreadsheet', 'spreadsheets', 'Excel', 'workbook', '엑셀', '스프레드시트', '예산표', '재무모델']) },
  { id: 'lit-pptx', section: 'Office output selection', office: true, patterns: PPTX },
  { id: 'frontend-ui-ux', section: 'Interface modes', patterns: words(['웹페이지', '웹사이트', '홈페이지', '랜딩 페이지', '대시보드', '웹앱', '웹 앱', 'website', 'web page', 'webpage', 'landing page', 'web app', 'dashboard', 'UI', 'frontend']) },
]);

// Workflow routes and named disciplines that lead in place of `litwork`, read from the words after `lit`.
const LEADS = [
  // A Korean word runs on with its ending, so 리뷰 counts only before a space, punctuation or the end, as the workflow
  // row reads it: `lit 계획 리뷰해줘` is ordinary work.
  [/^(?:(?:review[\s-]+plan|plan[\s-]+review)(?![\w-])|계획\s*리뷰(?=$|[\s.,:;!?。]))/iu, 'review-work'],
  [/^review(?:[\s-]+work)?(?![\w-])/iu, 'review-work'],
  [/^(?:plan|lit-plan)(?![\w-])/iu, 'lit-plan'],
  [/^(?:start-work|start)(?![\w-])/iu, 'start-work'],
  [/^ultra-brainstorm(?![\w-])/iu, 'ultra-brainstorm'],
  [/^(?:brainstorm|brainstorming|ideation|ideate|idea|ideas)(?![\w-])/iu, 'lit-brainstorm'],
  [/^(?:adhd|rewind|recap)(?![\w-])/iu, 'lit-adhd'],
  [/^research(?![\w-])/iu, 'litresearch'],
  [/^team(?![\w-])/iu, 'lit-team'],
];
// A planning or read-only lead plans alone: the companions belong to the later work, and a planning turn must end
// on its approval question.
const ALONE = new Set(['lit-plan', 'start-work', 'lit-adhd', 'review-work', 'litresearch', 'lit-brainstorm', 'ultra-brainstorm']);
const CRUCIBLE = words(['redesign', 'architecture', 'migration', '설계', '재설계', '아키텍처']);
const ALIASES = Object.freeze({
  viz: 'lit-scientific-visualization', plot: 'lit-scientific-visualization', ui: 'frontend-ui-ux', design: 'frontend-ui-ux',
  qa: 'visual-qa', crucible: 'lit-crucible', plan: 'lit-plan', research: 'litresearch', review: 'review-work',
  debug: 'debugging', deck: 'lit-pptx', slides: 'lit-pptx', doc: 'lit-docx', xlsx: 'lit-xlsx', excel: 'lit-xlsx', diagram: 'lit-diagram-drawer',
  schematic: 'lit-schematic', video: 'lit-typographic-motion', motion: 'lit-typographic-motion', readme: 'readme-studio',
  brainstorm: 'lit-brainstorm', ultra: 'ultra-brainstorm', humanize: 'lit-humanizer', commit: 'lit-commit',
  refactor: 'refactor', ast: 'structural-search',
});

/** A skill whose shipped SKILL.md is the same-name note left when it moved to an extension. */
export function movedSkill(id) {
  return isMovedNote(join(SKILLS_DIRECTORY, id, 'SKILL.md'), id);
}

function isMovedNote(path, id) {
  try {
    return readFileSync(path, 'utf8').slice(0, 4096).split('\n').some((line) => line.startsWith(`description: "Moved: ${id} `));
  } catch {
    return false;
  }
}

function visibleText(prompt) {
  return visiblePromptText(prompt).split('\n').map((line) => (/^[\t ]{0,3}>/u.test(line) ? '' : line)).join('\n');
}

/** The plan the rule describes for a prompt, or null when it keeps one skill (or is no `lit` prompt). */
export function planSkills(prompt) {
  if (typeof prompt !== 'string') return null;
  const match = /^\s*\/?lit(?=\s|$)([\s\S]*)$/iu.exec(visibleText(prompt));
  if (!match) return null;
  const rest = match[1].trim();
  const cuts = [];
  let ids;
  if (/^\+/u.test(rest)) {
    ids = [];
    for (const alias of rest.match(/^(?:\+[\w-]+\s*)+/u)[0].trim().split(/\s+/u).map((word) => word.slice(1).toLowerCase())) {
      if (Object.hasOwn(ALIASES, alias)) ids.push(ALIASES[alias]);
      else cuts.push({ id: alias, reason: 'unknown alias' });
    }
  } else {
    const lead = LEADS.find(([pattern]) => pattern.test(rest))?.[1] ?? 'litwork';
    const plainText = PLAIN_TEXT_FILE.test(rest);
    const film = filmRequest(rest);
    const made = hits(MAKE_VERBS, rest) > 0;
    let found = SKILL_TRIGGERS.filter((trigger) => (trigger.match ? trigger.match(rest) : hits(trigger.patterns, rest) > 0))
      .filter((trigger) => !(trigger.office && plainText) && !(trigger.made && !made))
      .map(({ id }) => id);
    if (found.includes('lit-schematic')) found = found.filter((id) => id !== 'lit-diagram-drawer');
    if (film && hits(PPTX, rest) === hits(BARE_PRESENTATION, rest)) found = found.filter((id) => id !== 'lit-pptx');
    const crucible = hits(CRUCIBLE, rest) > 0 || found.length >= 3 ? ['lit-crucible'] : [];
    ids = ALONE.has(lead) ? [lead] : [lead, ...crucible, ...found];
  }
  ids = ids.filter((id, index) => ids.indexOf(id) === index);
  for (const id of ids.slice(1 + MAX_COMPANIONS)) cuts.push({ id, reason: `over ${MAX_COMPANIONS} companions` });
  ids = ids.slice(0, 1 + MAX_COMPANIONS);
  if (ids.length < 2) return null;
  return { skills: ids.map((id) => ({ id, moved: movedSkill(id) })), cuts };
}

// The suggestion tier: a prompt without `lit` that matches one of these rules is offered the skill on the turn's first
// tool call, with "none", and the model decides. Each rule is a noun together with a verb that makes one (and, for a
// data figure, a data cue), never a bare noun, so code work that names a chart or a diagram offers nothing. The
// rules are the plan table's own words made stricter; the near-miss and recall floor is held by
// test/skill-plan-gate.test.mjs. Only these four skills have a rule; the rest stay on the rule file's catalog line.
const KNOWLEDGE_QUESTION = /^\s*(?:what\s+(?:is|are|does)|what's|how\s+(?:does|do)|explain|define)\b|\b(?:explain|difference\s+between|definition)\b|뭐야|뭔지|무슨\s?뜻|뜻이|설명해|설명만|차이가?\s?뭐/iu;
const WEB_ARTIFACT = words(['react', 'component', 'web app', 'website', 'dashboard', 'landing page', '컴포넌트', '웹앱', '웹사이트', '대시보드']);
const DATA_CUE = words(['data', 'dataset', 'csv', 'xlsx', 'tsv', 'results', 'measurement', 'measured', 'experiment', 'isotherm', 'xrd', '데이터', '측정', '실험', '결과']);
const EQUIPMENT_DRAWING = words(['P&ID', 'PFD', 'BFD', '공정도', '계장도', '장치도', '모식도', '배치도', '계통도', '단면도', 'isometric cutaway', 'equipment layout']);
const FIGURE_NOUNS = words(['그래프', '플롯', '차트', '산점도', '히스토그램', 'plot', 'plots', 'graph', 'graphs', 'chart', 'charts', 'scatter plot', 'histogram']);
const DIAGRAM_NOUNS = words(['다이어그램', '구성도', '도식', '흐름도', '순서도', '개념도', 'diagram', 'diagrams', 'flowchart']);
const SUGGESTION_RULES = Object.freeze([
  ['lit-typographic-motion', (text) => filmRequest(text)],
  ['lit-schematic', (text) => hits(EQUIPMENT_DRAWING, text) > 0 && hits(MAKE_VERBS, text) > 0],
  ['lit-scientific-visualization', (text) => hits(FIGURE_NOUNS, text) > 0 && hits(MAKE_VERBS, text) > 0 && hits(DATA_CUE, text) > 0
    && !hits(WEB_ARTIFACT, text) && !hits(DIAGRAM_NOUNS, text) && !hits(EQUIPMENT_DRAWING, text)],
  ['lit-diagram-drawer', (text) => hits(DIAGRAM_NOUNS, text) > 0 && hits(MAKE_VERBS, text) > 0 && !hits(EQUIPMENT_DRAWING, text) && !hits(WEB_ARTIFACT, text)],
]);
// A prompt that opens with `lit`, a named lit entry or a slash command is routed, never offered.
const ROUTED_PROMPT = /^\s*\/?(?:lit(?![a-z0-9])|start-work(?![\w-])|review-(?:plan|work)(?![\w-])|ultra-brainstorm(?![\w-]))|^\s*\//iu;

/** The skills whose suggestion rule fires for a prompt without `lit`, in rule order, or [] (also for a lit prompt). */
export function suggestSkills(prompt) {
  if (typeof prompt !== 'string') return [];
  const text = visibleText(prompt);
  if (!text.trim() || ROUTED_PROMPT.test(text) || KNOWLEDGE_QUESTION.test(text)) return [];
  return SUGGESTION_RULES.filter(([, fires]) => fires(text)).map(([id]) => ({ id, moved: movedSkill(id) }));
}

function planPath(ledgerFile) {
  return join(dirname(dirname(ledgerFile)), 'skill-plan', `${basename(ledgerFile, '.jsonl')}.json`);
}

function readPlan(ledgerFile, sessionId) {
  const path = planPath(ledgerFile);
  const status = lstatSync(path, { throwIfNoEntry: false });
  if (!status?.isFile() || status.size > MAX_PLAN_BYTES) return null;
  try {
    const plan = JSON.parse(readFileSync(path, 'utf8'));
    return plan?.schema === SCHEMA && plan.sessionId === sessionId && Array.isArray(plan.skills) ? plan : null;
  } catch {
    return null;
  }
}

function writePlan(ledgerFile, plan) {
  const path = planPath(ledgerFile);
  const directory = dirname(path);
  if (!existsSync(directory)) mkdirSync(directory, { mode: 0o700 });
  const status = lstatSync(directory);
  if (!status.isDirectory() || status.isSymbolicLink()) throw new Error('SKILL_PLAN_DIRECTORY_UNSAFE');
  const temporary = `${path}.${process.pid}.tmp`;
  writeFileSync(temporary, `${JSON.stringify(plan)}\n`, { mode: 0o600 });
  renameSync(temporary, path);
}

// A record with no plan for this turn: it only keeps the skills this session has read.
const noPlan = (sessionId, loaded) => ({ schema: SCHEMA, sessionId, skills: [], cuts: [], loaded, told: true, checked: true });

/**
 * The prompt hook: write this turn's plan, or drop the last one (keeping the session's loaded skills). `continues`
 * is true when the prompt continues a running workflow row, so the `litwork` lead is already active. Prints nothing.
 */
export function recordSkillPlan({ ledgerFile, sessionId, prompt, runActive, continues = false }) {
  const loaded = readPlan(ledgerFile, sessionId)?.loaded ?? [];
  const plan = runActive ? null : planSkills(prompt);
  if (plan === null) {
    const suggest = runActive ? [] : suggestSkills(prompt);
    if (suggest.length > 0) {
      writePlan(ledgerFile, { ...noPlan(sessionId, loaded), suggest, told: false });
      return null;
    }
    if (loaded.length > 0) writePlan(ledgerFile, noPlan(sessionId, loaded));
    else rmSync(planPath(ledgerFile), { force: true });
    return null;
  }
  const active = continues && plan.skills[0].id === 'litwork' ? ['litwork'] : [];
  writePlan(ledgerFile, { schema: SCHEMA, sessionId, ...plan, loaded, active, told: false, checked: false });
  return plan;
}

function planLine(plan) {
  return `Skill plan: ${plan.skills.map(({ id }, index) => `${index + 1} ${id}${index === 0 ? ' (lead)' : ''}`).join(' → ')}`;
}

/** The first tool call of the turn: the plan line for `additionalContext`, once. */
export function takeSkillPlanLine({ ledgerFile, sessionId }) {
  const plan = readPlan(ledgerFile, sessionId);
  if (plan === null || plan.told || plan.skills.length === 0) return null;
  writePlan(ledgerFile, { ...plan, told: true });
  const moved = plan.skills.filter(({ moved }) => moved).map(({ id }) => `\`${id}:${id}\``);
  return [
    `LitGrok skill plan for this turn (the project rule's Skill plans section): ${planLine(plan)}.`,
    'Load each planned skill when its part starts, or write one line `SKIP <id>: <reason>`.',
    moved.length > 0 ? `Moved skills count only as ${moved.join(', ')} from the installed extension, never the same-name note in .grok/skills/.` : '',
    plan.cuts.length > 0 ? `Cut: ${plan.cuts.map(({ id, reason }) => `${id} (${reason})`).join(', ')}.` : '',
  ].filter(Boolean).join(' ');
}

export const SKILL_SUGGEST_SIGNAL = 'skill-suggest';

/**
 * The first tool call of a turn whose prompt matched a suggestion rule: the offer for `additionalContext`, once, with
 * the ids it names so the caller can record it. Never a plan: Stop does not check it and a skill may be declined.
 */
export function takeSkillSuggestion({ ledgerFile, sessionId }) {
  // Read then write, as the plan line does: two tool calls that start at the same moment can both offer it.
  const plan = readPlan(ledgerFile, sessionId);
  if (plan === null || plan.told || !Array.isArray(plan.suggest)) return null;
  const offered = plan.suggest.filter((entry) => typeof entry?.id === 'string' && /^[a-z0-9][a-z0-9-]*$/u.test(entry.id));
  if (offered.length === 0) return null;
  writePlan(ledgerFile, { ...plan, told: true });
  const moved = offered.filter(({ moved: isMoved }) => isMoved).map(({ id }) => `\`${id}:${id}\``);
  return {
    ids: offered.map(({ id }) => id),
    text: [
      `LitGrok skill suggestion for this turn (the project rule's skills that often fit a prompt without \`lit\`): the hook matched ${offered.map(({ id }) => id).join('; ')}; none.`,
      'Decide yes or no for each: load a fitting one before the work, or work without a skill. Nothing loads by itself.',
      moved.length > 0 ? `Moved skills count only as ${moved.join(', ')} from the installed extension, never the same-name note in .grok/skills/; when one is not installed, say its \`litgrok extensions install <id> --yes\` line once and go on.` : '',
    ].filter(Boolean).join(' '),
  };
}

function readPaths(event) {
  const input = event?.toolInput;
  if (!input || typeof input !== 'object') return [];
  if (READ_TOOLS.test(event.toolName ?? '')) {
    return [input.path, input.file_path, input.filePath, input.target_file].filter((value) => typeof value === 'string');
  }
  const command = input.command ?? input.cmd;
  if (SHELL_TOOLS.test(event.toolName ?? '') && typeof command === 'string') return [...command.matchAll(SHELL_SKILL_FILE)].map((found) => found[0]);
  return [];
}

/** `PostToolUse`: a read of a skill's SKILL.md marks it loaded for this session; a moved skill's note never does. */
export function noteSkillLoad({ ledgerFile, sessionId, event }) {
  const paths = readPaths(event);
  if (paths.length === 0) return null;
  const plan = readPlan(ledgerFile, sessionId) ?? noPlan(sessionId, []);
  const cwd = typeof event.cwd === 'string' && isAbsolute(event.cwd) ? event.cwd : event.workspaceRoot;
  const loaded = new Set(plan.loaded);
  for (const raw of paths) {
    const id = SKILL_FILE.exec(raw)?.[1];
    if (!id || loaded.has(id)) continue;
    const path = resolve(cwd, raw);
    if (movedSkill(id) && (!existsSync(path) || isMovedNote(path, id))) continue;
    loaded.add(id);
  }
  if (loaded.size === plan.loaded.length) return null;
  writePlan(ledgerFile, { ...plan, loaded: [...loaded].slice(-MAX_LOADED) });
  return [...loaded];
}

function endsOnQuestion(event, records) {
  if (typeof event.lastAssistantMessage === 'string' && /[?？]\s*$/u.test(event.lastAssistantMessage)) return true;
  let start = -1;
  records.forEach((record, index) => { if (record.event === 'UserPromptSubmit') start = index; });
  const calls = records.slice(start + 1).filter((record) => record.event === 'PreToolUse');
  return calls.at(-1)?.tool?.name === 'ask_user_question';
}

/** `Stop`: one block per turn naming each planned skill neither loaded nor skipped. */
export function skillPlanTurnEnd({ ledgerFile, sessionId, event, records = [] }) {
  if (event.reason !== undefined && event.reason !== 'end_turn') return { block: false };
  if (event.subagentType !== undefined) return { block: false };
  const plan = readPlan(ledgerFile, sessionId);
  if (plan === null || plan.checked || plan.skills.length === 0) return { block: false };
  if (endsOnQuestion(event, records)) return { block: false };
  const skipped = new Set(typeof event.lastAssistantMessage === 'string'
    ? [...event.lastAssistantMessage.matchAll(/^\s*SKIP ([a-z0-9][a-z0-9-]*):/gmu)].map((found) => found[1])
    : []);
  const active = Array.isArray(plan.active) ? plan.active : [];
  const missing = plan.skills.filter(({ id }) => !plan.loaded.includes(id) && !active.includes(id) && !skipped.has(id));
  // The check is spent before it blocks, so a failed write can never turn it into a loop.
  writePlan(ledgerFile, { ...plan, checked: true });
  if (missing.length === 0) return { block: false };
  const names = missing.map(({ id, moved }) => (moved ? `${id} (as \`${id}:${id}\` from its installed extension, never the same-name note in .grok/skills/)` : id));
  return {
    block: true,
    missing: missing.map(({ id }) => id),
    reason: `LitGrok skill plan check: this turn's ${planLine(plan)} has skills neither loaded nor skipped: ${names.join('; ')}. `
      + 'For each one, load its SKILL.md and do its part now, or write one line `SKIP <id>: <reason>`; then finish the turn. This check runs once per turn.',
  };
}
