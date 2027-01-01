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
import { existsSync, lstatSync, mkdirSync, readdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { homedir } from 'node:os';
import { basename, dirname, isAbsolute, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { isNowRoute, statusRoute } from './now-question.mjs';
import { visiblePromptText } from './record-passive-event.mjs';
import { LEAD_END, WORD_END } from './workflow-stage.mjs';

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
// A code task names source files, calls, a test command or a bug number. There "the report" is program output (R4
// task A: "fix the report" of a ledger tool), so the Word note joins only for a named Word or docx file (9.169).
const CODE_TASK = /(?<![\w./-])[\w./-]{1,200}\.(?:m?[jt]sx?|cjs|py|go|rs|java|rb|php|c|cc|cpp|h|hpp|cs|kt|swift|sh|sql)(?![\w-])|\b[a-z_]\w*\([^()\n]{0,40}\)|\bnpm\s+(?:test|run)\b|\bpytest\b|\b(?:regression|unit)\s+tests?\b|\bbug\s*#\d+/iu;
const WORD_FILE = /\bword\s+(?:document|file|doc)\b|워드\s?(?:파일|문서|로)|\bdocx\b/iu;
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
  { id: 'lit-adhd', section: 'Brief over sessions', patterns: words(['where was i', 'catch up', '브리핑']) },
  { id: 'lit-hijack', section: 'Mechanism ports', patterns: words(['hijack', 'hijacking', '하이재킹', '하이잭']) },
  { id: 'lit-docx', section: 'Office output selection', office: true, made: true, patterns: words(['report', 'reports', 'doc', 'docx', 'Word', '보고서', '리포트', '기획서', '제안서', '문서', '워드']) },
  { id: 'lit-xlsx', section: 'Office output selection', office: true, made: true, patterns: words(['spreadsheet', 'spreadsheets', 'Excel', 'workbook', '엑셀', '스프레드시트', '예산표', '재무모델']) },
  { id: 'lit-pptx', section: 'Office output selection', office: true, patterns: PPTX },
  { id: 'frontend-ui-ux', section: 'Interface modes', patterns: words(['웹페이지', '웹사이트', '홈페이지', '랜딩 페이지', '대시보드', '웹앱', '웹 앱', 'website', 'web page', 'webpage', 'landing page', 'web app', 'dashboard', 'UI', 'frontend']) },
]);

// Workflow routes and named disciplines that lead in place of `litwork`, read from the words after `lit`.
const LEADS = [
  // A Korean word runs on with its ending, so 리뷰 counts only before a space, punctuation or the end, as the workflow
  // row reads it: `lit 계획 리뷰해줘` is ordinary work. A lead word counts only as a word (LEAD_END): `plan.md` or
  // `review-notes.md` is a name, not a route.
  [new RegExp(String.raw`^(?:(?:review[\s-]+plan|plan[\s-]+review)${LEAD_END}|계획\s*리뷰(?=$|[\s.,:;!?。]))`, 'iu'), 'review-work'],
  [new RegExp(String.raw`^review(?:[\s-]+work)?${LEAD_END}`, 'iu'), 'review-work'],
  [new RegExp(String.raw`^(?:plan|lit-plan)${LEAD_END}`, 'iu'), 'lit-plan'],
  [new RegExp(String.raw`^(?:start-work|start)${LEAD_END}`, 'iu'), 'start-work'],
  [new RegExp(String.raw`^ultra-brainstorm${LEAD_END}`, 'iu'), 'ultra-brainstorm'],
  [new RegExp(String.raw`^(?:brainstorm|brainstorming|ideation|ideate|idea|ideas)${LEAD_END}`, 'iu'), 'lit-brainstorm'],
  [new RegExp(String.raw`^research${LEAD_END}`, 'iu'), 'litresearch'],
  [new RegExp(String.raw`^team${LEAD_END}`, 'iu'), 'lit-team'],
];
// A planning or read-only lead plans alone: the companions belong to the later work, and a planning turn must end
// on its approval question.
const ALONE = new Set(['lit-plan', 'start-work', 'review-work', 'litresearch', 'lit-brainstorm', 'ultra-brainstorm']);
// Plain wording that asks for a working method whose core the plan note carries (lit-route.md lists them).
const METHOD_CUES = [
  ['debugging', /\bdebug(?:ging)?\b|\broot\s+cause\b|\b(?:figure|find)\s+out\s+why\b|\bwhy\s+(?:does\s+|do\s+|is\s+)?(?:the\s+)?\S+\s+(?:keeps?\s+)?(?:hangs?|fails?|crash\w*|breaks?)\b|디버그|디버깅|원인\s?(?:을\s?)?(?:찾|분석|파악)|버그\s?잡/iu],
  ['refactor', /\brefactor\w*|\brestructur\w*|\bwithout\s+changing\s+(?:any\s+|the\s+)?behaviou?r\b|\bno\s+behaviou?r\s+change\b|리팩터|리팩토링/iu],
  ['structural-search', /\bast-grep\b|\bstructural\s+(?:search|rewrite)\b|\bcodemod\b|\bsyntax[-\s]aware\s+(?:search|rewrite)\b|구조\s?검색/iu],
  ['lit-humanizer', /\bhumaniz\w*|\bsound\s+less\s+like\s+(?:an?\s+)?ai\b|\bless\s+robotic\b|\breads?\s+naturally\b|자연스럽게|ai\s?티|사람이\s?쓴\s?것처럼/iu],
];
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

// A deliverable the prompt refuses ("PPT 말고", "no slides"), one that already exists ("예전에 만든 발표자료", "the deck I
// made") or one it only asks about ("피피티 만들 수 있어?") is set aside before any trigger word counts: its noun is blanked.
const REFUSED_KO = /(\S+)\s*(?=(?:말고|빼고|없이|은\s?아니고|는\s?아니고|나중에|건드리지\s?말고)(?:$|[\s,.]))/gu;
const REFUSED_EN = /\b(?:no|without|not\s+(?:an?|the)|instead\s+of|rather\s+than|skip\s+the)\s+([\w-]+)/giu;
const EXISTING_KO = /(?:예전에|이전에|지난번에?|기존(?:에)?)\s*(?:만든|만들었던|작성한|쓴)?\s*(\S+)|(?:만든|만들었던|작성한)\s+(\S+)/gu;
const EXISTING_EN = /\bthe\s+([\w-]+)\s+(?:I|we|you)\s+(?:made|built|wrote|sent)\b|\b(?:existing|old|previous)\s+([\w-]+)/giu;
const ABILITY_QUESTION = /수\s?있(?:어|나요|니|을까|습니까)\s*\?|\b(?:is it possible to|are you able to)\b[^?]*\?/u;

/** The prompt with set-aside deliverables blanked; an ability question sets aside everything. */
export function setAside(text) {
  if (ABILITY_QUESTION.test(text)) return '';
  const blank = (match, ...groups) => groups.slice(0, -2).reduce((out, group) => (typeof group === 'string' ? out.replace(group, ' '.repeat(group.length)) : out), match);
  return text.replace(REFUSED_KO, blank).replace(REFUSED_EN, blank).replace(EXISTING_KO, blank).replace(EXISTING_EN, blank);
}

// Interface modes (lit-route.md "Interface modes"): build is the default; audit only reads, unless a fix is asked in
// the same breath; polish never restructures; negated harden wording is no harden. Mode words count only beside an
// interface noun, so "이 문단 다듬어줘" or "서버 상태 점검" never reach the interface skill.
const UI_NOUNS = /\b(?:page|pages|screen|header|footer|form|button|layout|component|navbar|sidebar|modal|dialog|menu|dashboard|landing|website|webpage|ui)\b|화면|페이지|버튼|레이아웃|폼|헤더|푸터|컴포넌트|메뉴|대시보드|웹사이트|사이드바/u;
const MODE_AUDIT = /\baudit\b|\bread only\b|\bjust check\b|\bdon'?t fix\b|점검/u;
const MODE_FIX = /\b(?:fix|fixes|repair)\b|고쳐|수정/u;
const MODE_POLISH = /\bpolish|\bclean up the styling\b|\btighten up\b|다듬/u;
const MODE_REBUILD = /\bnew layout\b|\brebuild\b|\bredesign\b|새\s?레이아웃|새로\s?짜/u;
const MODE_HARDEN = /\bharden|\bstress test|\bmake it (?:hold up|robust)|튼튼하게|견고하게/u;
const MODE_NOT_HARDEN = /\b(?:don'?t|do not|no need to|without)\s+(?:\w+\s+){0,2}?harden/u;

/** The interface mode a prompt asks for (build, polish, audit, harden), or null when it names no interface. */
export function interfaceMode(prompt) {
  const text = String(prompt ?? '').toLowerCase().replace(/`[^`]*`/gu, ' ').replace(/[-_]/gu, ' ');
  if (!UI_NOUNS.test(text)) return null;
  if (MODE_HARDEN.test(text) && !MODE_NOT_HARDEN.test(text)) return 'harden';
  if (MODE_AUDIT.test(text) && !(MODE_FIX.test(text.replace(/\bdon'?t fix\b/gu, ' ')))) return 'audit';
  if (MODE_POLISH.test(text) && !MODE_REBUILD.test(text)) return 'polish';
  return 'build';
}
const MODE_WORDS = Object.freeze({ audit: 'audit, read-only: report, edit nothing', polish: 'polish: styling values only, keep the layout', harden: 'harden: edge cases the request names', build: 'build' });

// `lit crucible …` judges a plan or makes the packet on its own: the skill is the whole turn, so no plan, core or route line.
const CRUCIBLE_FIRST = new RegExp(String.raw`^\+?crucible(?![\w/-])${WORD_END}`, 'iu');

/** The plan the rule describes for a prompt, or null when it keeps one skill (or is no `lit` prompt). */
export function planSkills(prompt) {
  if (typeof prompt !== 'string' || isNowRoute(prompt)) return null;
  const match = /^\s*\/?lit(?=\s|$)([\s\S]*)$/iu.exec(visibleText(prompt));
  if (!match) return null;
  const rest = match[1].trim();
  const cuts = [];
  let ids;
  if (CRUCIBLE_FIRST.test(rest) && !/^\+crucible\s+\+/iu.test(rest)) return null;
  const aliased = /^\+/u.test(rest);
  if (aliased) {
    ids = [];
    for (const alias of rest.match(/^(?:\+[\w-]+\s*)+/u)[0].trim().split(/\s+/u).map((word) => word.slice(1).toLowerCase())) {
      if (Object.hasOwn(ALIASES, alias)) ids.push(ALIASES[alias]);
      else cuts.push({ id: alias, reason: 'unknown alias' });
    }
  } else {
    const lead = LEADS.find(([pattern]) => pattern.test(rest))?.[1] ?? 'litwork';
    const wanted = setAside(rest);
    const plainText = PLAIN_TEXT_FILE.test(wanted);
    const film = filmRequest(wanted);
    const made = hits(MAKE_VERBS, wanted) > 0;
    let found = SKILL_TRIGGERS.filter((trigger) => (trigger.match ? trigger.match(wanted) : hits(trigger.patterns, wanted) > 0))
      .filter((trigger) => !(trigger.office && plainText) && !(trigger.made && !made))
      .map(({ id }) => id);
    if (found.includes('lit-schematic')) found = found.filter((id) => id !== 'lit-diagram-drawer');
    // The raw prompt counts: inline code (`npm test`, `parse()`) is itself a code signal.
    if (CODE_TASK.test(prompt) && !WORD_FILE.test(rest)) found = found.filter((id) => id !== 'lit-docx');
    if (film && hits(PPTX, wanted) === hits(BARE_PRESENTATION, wanted)) found = found.filter((id) => id !== 'lit-pptx');
    // An explicit interface mode word (audit, polish, harden) beside an interface noun plans the interface skill too.
    if (!found.includes('frontend-ui-ux') && ['audit', 'polish', 'harden'].includes(interfaceMode(wanted))) found.push('frontend-ui-ux');
    const crucible = hits(CRUCIBLE, rest) > 0 || found.length >= 3 ? ['lit-crucible'] : [];
    const cued = METHOD_CUES.filter(([, pattern]) => pattern.test(rest)).map(([id]) => id);
    ids = ALONE.has(lead) ? [lead] : [lead, ...crucible, ...cued, ...found];
  }
  ids = ids.filter((id, index) => ids.indexOf(id) === index);
  for (const id of ids.slice(1 + MAX_COMPANIONS)) cuts.push({ id, reason: `over ${MAX_COMPANIONS} companions` });
  ids = ids.slice(0, 1 + MAX_COMPANIONS);
  // A typed alias is the user's own pick, so one is a plan; otherwise one skill keeps none.
  if (ids.length === 0 || (ids.length < 2 && !aliased)) return null;
  const mode = ids.includes('frontend-ui-ux') ? interfaceMode(aliased ? rest : setAside(rest)) ?? 'build' : null;
  return { skills: ids.map((id) => ({ id, moved: movedSkill(id), ...(id === 'frontend-ui-ux' ? { mode } : {}) })), cuts };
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
const ROUTED_PROMPT = new RegExp(String.raw`^\s*\/?(?:lit(?![a-z0-9])|start-work${WORD_END}|review-(?:plan|work)${WORD_END}|ultra-brainstorm${WORD_END})|^\s*\/`, 'iu');

/** The skills whose suggestion rule fires for a prompt without `lit`, in rule order, or [] (also for a lit prompt). */
export function suggestSkills(prompt) {
  if (typeof prompt !== 'string') return [];
  const text = visibleText(prompt);
  if (!text.trim() || ROUTED_PROMPT.test(text) || KNOWLEDGE_QUESTION.test(text)) return [];
  const wanted = setAside(text);
  return SUGGESTION_RULES.filter(([, fires]) => fires(wanted)).map(([id]) => ({ id, moved: movedSkill(id) }));
}

/**
 * The extension plugins Grok Build's plugin registry names (`~/.grok/installed-plugins/registry.json`, written by
 * `grok plugin install`). A missing or unreadable registry names none, so a prompt without `lit` stays quiet.
 */
export function installedExtensions(home = process.env.HOME || homedir()) {
  try {
    const registry = JSON.parse(readFileSync(join(home, '.grok', 'installed-plugins', 'registry.json'), 'utf8'));
    return new Set(Object.values(registry?.repos ?? {}).flatMap((repo) => Object.keys(repo?.plugins ?? {})));
  } catch {
    return new Set();
  }
}

// Without `lit` the user asked for no skill, so only a skill loadable now is offered: a moved skill only when its
// extension is installed, never with an install question.
function loadableNow(suggest) {
  if (!suggest.some(({ moved }) => moved)) return suggest;
  const installed = installedExtensions();
  return suggest.filter(({ id, moved }) => !moved || installed.has(id));
}

// The working core of each skill a plan can name: the few steps that decide the outcome, carried in the plan note so
// the model has them without a read. The skill's SKILL.md stays the source for depth. Factual wording, never
// shouting; test/skill-plan-invoke.test.mjs holds both byte limits.
export const CORE_MAX_BYTES = 900;
export const CORES_MAX_BYTES = 2400;
export const SKILL_CORES = Object.freeze({
  debugging: [
    '1. Find the smallest command that shows the failure and keep it.',
    '2. List three or more causes that would explain it, each with the observation that tells it apart.',
    '3. Look at runtime values (prints, test output, a debugger) rather than reading code alone, and drop each cause they rule out.',
    '4. A cause is confirmed when changing it turns the failure on and off.',
    '5. Add a test that fails before the fix, make the smallest fix, then rerun the reproduction and the nearby tests.',
    '6. Remove the prints and temporary files added along the way.',
  ].join('\n'),
  refactor: [
    '1. Run the tests that cover the code before moving it; pin the current output with a characterization test when nothing does.',
    '2. Public names, signatures and outputs stay as they are; callers outside the change see no difference.',
    '3. Work in small steps (extract, rename, inline) and rerun the same tests after each one.',
    '4. Done means the tests that passed before still pass and the diff changes structure only.',
  ].join('\n'),
  'review-work': [
    '1. Read the whole diff and the code around it before judging it.',
    '2. Check five lanes: scope, tests and evidence, packaging, security, and whether the real surface works.',
    '3. Findings come first, most severe first, each with file:line, what breaks and when.',
    '4. A finding needs a named failing input or state; without one it is a question.',
    '5. Fixes follow the findings, and only when asked.',
  ].join('\n'),
  litresearch: [
    '1. Split the question into sub-questions and note which source answers each: code, official docs, papers, the web.',
    '2. Primary sources win: official docs, source at a pinned version, the paper itself.',
    '3. Follow each strong lead one step back to where it came from; a claim seen only in a summary stays unverified.',
    '4. Settle claims the sources disagree on before relying on them.',
    '5. The answer leads with the recommendation, then the evidence, with a link or file:line per material claim.',
  ].join('\n'),
  'structural-search': [
    '1. Search by syntax (ast-grep patterns, language-server references) when plain text would also hit comments, strings or look-alikes.',
    '2. Start from one exact pattern, check a few hits by hand, then widen it.',
    '3. Preview every match of a rewrite before applying it, then run the tests.',
  ].join('\n'),
  'lit-humanizer': [
    '1. Meaning, facts, numbers, names and stated uncertainty stay exactly as the writer had them.',
    '2. Template scaffolding goes: status labels, stacked disclaimers, chatbot closers, filler transitions.',
    '3. Say what a thing is before its caveat, and give each caveat once.',
    '4. Keep the writer\'s register and language, and check the rhythm by reading it through once more.',
  ].join('\n'),
  'lit-crucible': [
    '1. Before planning, restate the goal, scope, non-goals and the evidence that would show it done.',
    '2. Look for the risks a first plan misses: data loss, hidden coupling, compatibility, rollback, security.',
    '3. Name for each risk the check that would catch it: a test, a dry run, a backup.',
    '4. Keep only constraints backed by a file, a command or the user\'s words, and carry them into the plan.',
  ].join('\n'),
});

/** The cores of the given skills, in order, as `Core of <id>:` blocks within the total byte budget. */
export function coresFor(ids) {
  const blocks = [];
  let used = 0;
  for (const id of ids) {
    if (!Object.hasOwn(SKILL_CORES, id)) continue;
    const block = `Core of ${id}:\n${SKILL_CORES[id]}`;
    const size = Buffer.byteLength(block, 'utf8');
    if (used + size > CORES_MAX_BYTES) break;
    blocks.push(block);
    used += size;
  }
  return blocks;
}

// review-work runs after the change, so it is never asked for before the first one; its core rides along alone.
const decisionIds = (ids) => ids.filter((id) => id !== 'review-work' && Object.hasOwn(SKILL_CORES, id));

/** Skill ids a `Skills: <id> use | <id> skip: <reason>` line in the text decides; `{ uses: false }` keeps only skips. */
export function decidedSkills(text, { uses = true } = {}) {
  const decided = new Set();
  if (typeof text !== 'string') return decided;
  for (const line of text.matchAll(/^[ \t]*[`*_]{0,3}Skills:[`*_]{0,3}[ \t]*(.+)$/gmu)) {
    for (const entry of line[1].split('|')) {
      const found = /^[`*_]{0,3}([a-z0-9][a-z0-9-]*)[`*_]{0,3}[ \t]+(use|skip)\b/u.exec(entry.trim());
      if (found && (uses || found[2] === 'skip')) decided.add(found[1]);
    }
  }
  return decided;
}

// The route ladder. Helpers pay off in a few shapes only: reading across many files (one explore subagent keeps this
// session's context small), separate units (one subagent each, a worktree for each writer), many similar items (a
// workflow, asked first because it costs several times the tokens) and risky changes (one fresh reviewer before the
// end). Everything else stays single. The rung comes from the prompt words alone; test/route-ladder.test.mjs holds
// recall >= 0.85 and near-miss false positives <= 0.10 per rung on both halves of test/fixtures/route-ladder.
export const ROUTE_RUNGS = Object.freeze(['single', 'explore', 'parallel', 'fan-out', 'review']);
const EXPLANATION = /^\s*\/?lit\s+(?:what\s+(?:is|are|does)|explain|describe|why\b)|\bwhat\s+is\s+an?\b|설명해|뭐야|뭔지/iu;
// Strong risk (a security hole, a migration, data loss) gets a reviewer whatever else the prompt touches.
const STRONG_RISK = /\bmigrat\w*|\bsecurity\b|\bsecure\b|\binsecure\b|\bbypass\w*|\bvulnerab\w*|\binjection\b|\bcredential|\bencrypt\w*|\bwithout\s+losing\b|\bkeep\s+all\s+rows\b|\bdata\s+loss\b|마이그레이션|보안|우회|취약|암호화|데이터\s?손실/iu;
// Weak risk ("author" and "release the file handle" are not) gets one only when the change is not a surface one.
const WEAK_RISK = /\bauth(?:n|z|entication|enticat\w*|ori[sz]ation|ori[sz]e[sd]?)?\b|\bpassword|\bexpir\w*\s+tokens?\b|\btoken\s+(?:check|comparison|expiry)|\breleases?\b(?!\s+(?:the|a|an|its|their|our|my|this|that|it|them)\b)|\bdeploy\w*|\blogin\b|\bsession\s+handling\b|인증|결제|배포/iu;
// A risky word on a surface or text change (a release note, a login button, a typo on the password page) gets no
// reviewer. 색 is colour, never the 색 inside 검색 or 색인.
const SURFACE_CHANGE = /\b(?:notes?|docs?|documentation|readme|changelog|typos?|comments?|colou?rs?|buttons?|styles?|css|labels?|wording|icons?|rename)\b|오타|문서|주석|(?<![가-힣])색(?!인)|버튼|문구/iu;
const CHANGE_VERB = /\b(?:fix|harden|migrate|encrypt|change|update|upgrade|split|rename|add|remove|delete|replace|rewrite|refactor|convert|implement)\b|고쳐|바꿔|수정|추가|삭제/iu;
// A year, or an HTTP status before pages or errors, is not a count of items.
const COUNT = '(?!(?:19|20)\\d\\d\\b)(?![45]\\d\\d\\s+(?:pages?|errors?|responses?|status\\w*|handlers?)\\b)[1-9]\\d{1,3}';
const MANY_ITEMS = new RegExp(`\\b(?:all\\s+)?(?:${COUNT}|dozens\\s+of|hundreds\\s+of)\\s+(?:\\w+\\s+){0,2}(?:files|pages|records|items|endpoints|tests|fixtures|modules|components)\\b|\\bdozens\\s+of\\b|\\bhundreds\\s+of\\b|수십\\s?개|수백\\s?개`, 'iu');
const UNIT = '(?:packages?|services?|modules?|apps?|repos(?:itories)?|crates?|components|workspaces?)';
// "when every app starts" or "where all imported modules reload" describes a bug, not units of work.
const NOT_CONDITION = '(?<!\\b(?:when|whenever|where|if|while|after|before|once)\\s+(?:\\w+\\s+){0,2})';
const SEPARATE_UNITS = new RegExp(`${NOT_CONDITION}\\b(?:each|every|all)\\s+(?:of\\s+the\\s+)?(?:\\w+\\s+){0,2}${UNIT}\\b|\\bin\\s+parallel\\b|\\b(?:one|a)\\s+(?:package|service|module)\\s+at\\s+a\\s+time\\b|\\b[\\w-]+,\\s*[\\w-]+,?\\s+(?:and|&)\\s+[\\w-]+\\s+${UNIT}\\b|(?:각|모든)\\s?(?:패키지|서비스|모듈)|병렬`, 'iu');
const ACROSS_REPO = /\bfind\s+(?:all|every)\b|\blist\s+every\b|\bmap\s+(?:out\s+)?(?:how|which|where)\b|\btrace\s+how\b[^.?!]*\b(?:across|through)\b|\baudit\s+(?:the\s+)?(?:whole\s+)?(?:repo|repository|codebase|project)\b|\bacross\s+the\s+(?:repo|repository|codebase)\b|\bwhole\s+(?:repo|repository|codebase)\b|(?:코드베이스|저장소|레포)\s?전체/iu;

/** The rung of one `lit` prompt. Precedence: review, fan-out, parallel, explore; anything else is single. */
export function routeRung(prompt) {
  if (typeof prompt !== 'string') return 'single';
  const text = prompt.replace(/`[^`]*`/gu, ' ');
  if (EXPLANATION.test(text)) return 'single';
  // Reading across the repo with no change asked is exploring, even when the subject is a risky one.
  if (ACROSS_REPO.test(text) && !CHANGE_VERB.test(text)) return 'explore';
  if (STRONG_RISK.test(text) || (WEAK_RISK.test(text) && !SURFACE_CHANGE.test(text))) return 'review';
  if (MANY_ITEMS.test(text)) return 'fan-out';
  if (SEPARATE_UNITS.test(text)) return 'parallel';
  if (ACROSS_REPO.test(text)) return 'explore';
  return 'single';
}

const ROUTE_REQUEST = 'Typing `lit` is the user\'s request for this routing, subagents included.';
const ROUTE_LINES = Object.freeze({
  workflow: `Route: workflow. The user asked for a multi-agent workflow. In one line, propose Grok's \`workflow\` tool for this task and ask; start it only after the user says yes (or already said so), and never say it started until the tool returns. If the \`workflow\` tool is not in your tool list, say so in one line and use \`spawn_subagent\` lanes instead. ${ROUTE_REQUEST}`,
  explore: `Route: explore. The task reads across many files. One \`spawn_subagent\` of type explore does the reading and returns a short list with file:line; the edits and the answer stay in this session. ${ROUTE_REQUEST}`,
  parallel: `Route: parallel. The task names separate units. Shared pieces the units need come first, done in this session; then each independent unit goes to its own \`spawn_subagent\` call (background: true, and isolation: "worktree" for a unit that writes files); then this session applies each worktree's diff and runs every unit's tests itself. Units that edit the same files stay in this session. ${ROUTE_REQUEST}`,
  'fan-out': `Route: fan-out. Many similar items. Ask the user once, in one line: \`Route: workflow, ~<n> agents, about <k>x the tokens of doing it alone. yes?\`, and start the \`workflow\` tool only on yes; until then, and on no, this session works through the items itself. ${ROUTE_REQUEST}`,
  review: `Route: review. The change is risky (data, security, auth or release). Before finishing, one fresh \`spawn_subagent\` reviewer of type general-purpose gets the task, the diff and the check commands, and reports only concrete failures with the input that shows them. Its brief sets a limit: about five minutes, the likeliest failures first, no exhaustive sweeps, then report what it has. Fix what it confirms, rerun the checks, then finish. ${ROUTE_REQUEST}`,
});

/** The `Route:` line for a rung, or null for single. */
export function routeLine(rung) {
  return Object.hasOwn(ROUTE_LINES, rung) ? ROUTE_LINES[rung] : null;
}

// The ladder serves work leads only: a review, research, planning or deliverable lead has its own shape.
const LADDER_LEADS = new Set(['litwork', 'debugging', 'refactor', 'structural-search']);

/** The rung of a typed `lit` work prompt, or single for any other prompt. */
export function promptRoute(prompt) {
  if (typeof prompt !== 'string') return 'single';
  const match = /^\s*\/?lit(?=\s|$)([\s\S]*)$/iu.exec(visibleText(prompt));
  if (!match) return 'single';
  const rest = match[1].trim();
  // `lit workflow …`, `lit ultracode …` or "run/use a workflow" asks for the host's multi-agent workflow.
  if (new RegExp(String.raw`^(?:workflow|ultracode)${LEAD_END}|\b(?:run|use)\s+an?\s+(?:multi-agent\s+)?workflow\b`, 'iu').test(rest)) return 'workflow';
  if (CRUCIBLE_FIRST.test(rest) && !/^\+crucible\s+\+/iu.test(rest)) return 'single';
  const alias = /^\+([\w-]+)/u.exec(rest)?.[1].toLowerCase();
  const lead = alias !== undefined ? ALIASES[alias] : LEADS.find(([pattern]) => pattern.test(rest))?.[1] ?? 'litwork';
  return LADDER_LEADS.has(lead) ? routeRung(`lit ${rest}`) : 'single';
}

/**
 * `litgrok why "<prompt>"`: the route a prompt takes, read from the same functions the prompt hook calls. Pure: no
 * state is read or written, and the installed extensions are not checked. At most 80 characters of the prompt are
 * kept, with control characters blanked.
 */
export function explainRoute(prompt) {
  const text = visibleText(prompt);
  const shown = [...text.replace(/[\u0000-\u001f\u007f-\u009f]/gu, ' ')].slice(0, 80).join('');
  const match = /^\s*\/?lit(?=\s|$)([\s\S]*)$/iu.exec(text);
  const status = statusRoute(prompt);
  if (status !== null) {
    return { shown, workflow: 'lit-now', rule: status.kind === 'typed' ? 'status word: lit now, lit adhd and the others are one answer, the lit-adhd skill' : 'status question without lit: the same answer as lit now', runnerUp: 'none', rung: 'single', plan: [], cuts: [] };
  }
  const plan = planSkills(prompt);
  if (!match) {
    const offered = suggestSkills(prompt).map(({ id }) => id);
    return { shown, workflow: 'none (no lit)', rule: offered.length ? 'suggestion rule: offered with "none", the model decides' : 'no suggestion rule fires; the rule file\'s catalog line only', runnerUp: offered[1] ?? 'none', rung: 'single', plan: offered };
  }
  const rest = match[1].trim();
  if (CRUCIBLE_FIRST.test(rest) && !/^\+crucible\s+\+/iu.test(rest)) return { shown, workflow: 'lit-crucible', rule: 'lead word crucible: the skill is the whole turn', runnerUp: 'none', rung: 'single', plan: [], cuts: [] };
  const alias = /^\+([\w-]+)/u.exec(rest)?.[1].toLowerCase();
  const leads = LEADS.filter(([pattern]) => pattern.test(rest));
  const workflow = alias !== undefined ? ALIASES[alias] ?? `unknown alias +${alias}` : leads[0]?.[1] ?? 'litwork';
  const rule = alias !== undefined ? `typed alias +${alias}` : leads.length ? `lead word ${leads[0][0].source}` : 'a lit prompt with no lead word is litwork';
  const runnerUp = leads[1]?.[1] ?? plan?.skills.map(({ id }) => id).find((id) => id !== workflow) ?? 'none';
  return { shown, workflow, rule, runnerUp, rung: promptRoute(prompt), plan: plan ? plan.skills.map(({ id }) => id) : [], cuts: plan?.cuts ?? [] };
}

// A call that may change files: an edit tool, or a shell command that edits in place, moves, copies, removes or
// redirects into a file. Reads, searches and read-only shell calls are not.
const EDIT_TOOLS = /^(?:search_replace|write|edit|multiedit|write_file|create_file|str_replace|apply_patch)$/iu;
const EDITING_SHELL = /(?:^|[\s;&|(])(?:sed\s+-i|perl\s+-[a-z]*i|tee\b|mv\b|cp\b|rm\b|patch\b|git\s+(?:apply|checkout\s+--|restore)\b)|>{1,2}\s*[^\s&>]/u;

export function writesFiles(toolName, toolInput) {
  if (EDIT_TOOLS.test(toolName ?? '')) return true;
  const command = toolInput?.command ?? toolInput?.cmd;
  if (!SHELL_TOOLS.test(toolName ?? '') || typeof command !== 'string') return false;
  // Quoted text is data: `grep "=>"` or `--format="%h -> %s"` writes nothing.
  return EDITING_SHELL.test(command.replace(/'[^']*'|"(?:\\.|[^"\\])*"/gu, "''").replace(/[12]?>\s*\/dev\/null|2>&1/gu, ''));
}

// ---- The session note (X21, X23): Grok Build's SessionStart output and prompt-hook output never reach the model, so
// SessionStart arms one marker per session and the session's first main tool call claims it.
const noteMarker = (root, sessionId) => join(root, '.grok', 'litgrok', 'session-note', createHash('sha256').update(String(sessionId)).digest('hex').slice(0, 32));
export function armSessionNote(root, sessionId) {
  if (typeof root !== 'string' || typeof sessionId !== 'string' || !sessionId) return;
  mkdirSync(dirname(noteMarker(root, sessionId)), { recursive: true });
  writeFileSync(noteMarker(root, sessionId), '');
}
/** True once per armed session: the claim removes the marker. */
export function claimSessionNote(root, sessionId) {
  try {
    rmSync(noteMarker(root, sessionId));
    return true;
  } catch {
    return false;
  }
}

// ---- The Windows Git Bash rule (X21): given once per session, on Windows only --------------------------------------
export function windowsRule(platform = process.platform) {
  if (platform !== 'win32') return null;
  return 'LitGrok Windows rule: shell commands run in Git Bash here. Write paths POSIX-style with forward slashes (`/c/Users/<name>/…`, not `C:\\Users\\…`); quote paths with spaces; `~` is the Git Bash home; use `cmd //c <command>` or `powershell -Command` only for a Windows-only tool; line endings may be CRLF, so set `git config core.autocrlf` consciously and do not rewrite whole files to change them.';
}

// ---- Glob-scoped project rules (X20): `.cursor/rules` and `.claude/rules` files with `globs:` arrive after an edit
// to a matching path. Grok Build loads `.grok/rules/*.md` in full by itself; these other folders it does not read.
// A rule with no `globs:` (always-on or description-only) is never injected here.
const RULE_FOLDERS = ['.cursor/rules', '.claude/rules'];
const MAX_RULE_CHARACTERS = 1200;
function globRegex(glob) {
  let out = '';
  for (let index = 0; index < glob.length; index += 1) {
    const char = glob[index];
    if (char === '*' && glob[index + 1] === '*') {
      out += glob[index + 2] === '/' ? '(?:.*/)?' : '.*';
      index += glob[index + 2] === '/' ? 2 : 1;
    } else if (char === '*') out += '[^/]*';
    else if (char === '?') out += '[^/]';
    else out += char.replace(/[.+^${}()|[\]\\]/gu, '\\$&');
  }
  return new RegExp(`^${out}$`, 'u');
}
function ruleGlobs(text) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---/u.exec(text)?.[1];
  if (!front) return [];
  const inline = /^globs:\s*(.+)$/mu.exec(front)?.[1];
  const list = /^globs:\s*\r?\n((?:\s+-\s+.+\r?\n?)+)/mu.exec(front)?.[1];
  const raw = inline ? inline.replace(/^\[|\]$/gu, '').split(',') : (list ?? '').split(/\r?\n/u).map((line) => line.replace(/^\s+-\s+/u, ''));
  return raw.map((glob) => glob.trim().replace(/^["']|["']$/gu, '')).filter(Boolean);
}
/** The project rule files (relative paths) whose `globs:` match one of the edited paths. */
export function matchingRules(root, paths) {
  const relativePaths = paths.map((path) => (isAbsolute(path) ? path.slice(root.length + 1) : path).replaceAll('\\', '/'));
  const found = [];
  for (const folder of RULE_FOLDERS) {
    let names = [];
    try {
      names = readdirSync(join(root, folder)).filter((name) => /\.mdc?$/u.test(name)).slice(0, 200);
    } catch {
      continue;
    }
    for (const name of names) {
      const file = join(root, folder, name);
      if (!lstatSync(file, { throwIfNoEntry: false })?.isFile()) continue;
      const globs = ruleGlobs(readFileSync(file, 'utf8').slice(0, 16 * 1024));
      if (globs.some((glob) => relativePaths.some((path) => globRegex(glob).test(path) || globRegex(glob).test(basename(path))))) found.push(`${folder}/${name}`);
    }
  }
  return found;
}

// ---- After an edit: the checks it earned (code check, interface probe, comment check) ---------------------------------
// Grok Build shows the model nothing a PostToolUse hook prints, so the post-tool hook keeps a small note and the next
// PreToolUse hands it over. Each kind comes from the edited file's extension only: a folder name never makes a file an
// interface file, a README earns no code check, and an edit with no new whole-line comment earns no comment check.

const EXTENSION = (path) => /\.([A-Za-z0-9]+)$/u.exec(String(path))?.[1].toLowerCase() ?? '';
const INTERFACE_FILES = new Set(['html', 'htm', 'css', 'scss', 'sass', 'less', 'jsx', 'tsx', 'vue', 'svelte', 'astro']);
const CODE_FILES = new Set(['js', 'mjs', 'cjs', 'ts', 'mts', 'cts', 'jsx', 'tsx', 'vue', 'svelte', 'py', 'rb', 'go', 'rs', 'java', 'kt', 'kts', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'php', 'scala', 'dart', 'sh', 'bash', 'zsh', 'lua', 'sql', 'r', 'pl', 'ex', 'exs']);
const LINE_MARKS = new Map([
  ...['js', 'mjs', 'cjs', 'ts', 'mts', 'cts', 'jsx', 'tsx', 'java', 'kt', 'kts', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'go', 'rs', 'php', 'scala', 'dart', 'scss', 'less', 'sass'].map((ext) => [ext, ['//']]),
  ...['py', 'rb', 'sh', 'bash', 'zsh', 'pl', 'r', 'yaml', 'yml', 'toml', 'ex', 'exs'].map((ext) => [ext, ['#']]),
  ...['sql', 'lua'].map((ext) => [ext, ['--']]),
  ...['css'].map((ext) => [ext, []]),
]);
const BLOCK_FILES = new Set(['js', 'mjs', 'cjs', 'ts', 'mts', 'cts', 'jsx', 'tsx', 'java', 'kt', 'kts', 'swift', 'c', 'h', 'cc', 'cpp', 'hpp', 'cs', 'go', 'rs', 'php', 'scala', 'dart', 'css', 'scss', 'less']);
const MAX_LISTED_COMMENTS = 40;
const MAX_NOTE_CHARACTERS = 1600;

/** What an edited path earns: 'code', 'interface' (a browser renders it) or nothing. */
export function editKinds(path) {
  const ext = EXTENSION(path);
  return [...(CODE_FILES.has(ext) ? ['code'] : []), ...(INTERFACE_FILES.has(ext) ? ['interface'] : [])];
}

/**
 * The whole-line comments the new text adds over the old one, in order. An extractor, not a judge: it never says whether
 * a comment is good. A comment after code on the same line is not found, and the hand-off says so.
 */
export function addedCommentLines(path, oldText, newText) {
  const ext = EXTENSION(path);
  if (!LINE_MARKS.has(ext) || typeof newText !== 'string') return [];
  const marks = LINE_MARKS.get(ext);
  const before = new Map();
  for (const line of String(oldText ?? '').split(/\r?\n/u)) before.set(line.trim(), (before.get(line.trim()) ?? 0) + 1);
  const found = [];
  let inBlock = false;
  for (const raw of newText.split(/\r?\n/u)) {
    const line = raw.trim();
    let comment = false;
    if (inBlock) {
      comment = true;
      if (line.includes('*/')) inBlock = false;
    } else if (BLOCK_FILES.has(ext) && line.startsWith('/*')) {
      comment = true;
      inBlock = !line.includes('*/', 2);
    } else if (marks.some((mark) => line.startsWith(mark))) {
      comment = true;
    }
    if (!comment || line === '') continue;
    const left = before.get(line) ?? 0;
    if (left > 0) before.set(line, left - 1);
    else found.push(line);
  }
  return found;
}

/** The project's own check command, or null: the test script, pytest, cargo or go. */
export function projectCheck(root) {
  try {
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    if (typeof manifest?.scripts?.test === 'string' && !/no test specified/u.test(manifest.scripts.test)) return 'npm test';
  } catch {
    // No usable package.json.
  }
  if (['pytest.ini', 'pyproject.toml', 'setup.cfg', 'tox.ini'].some((name) => existsSync(join(root, name)))) return 'pytest';
  if (existsSync(join(root, 'Cargo.toml'))) return 'cargo test';
  if (existsSync(join(root, 'go.mod'))) return 'go test ./...';
  return null;
}

function editTargets(toolInput) {
  const found = [];
  const walk = (value, depth) => {
    if (depth > 3 || !value || typeof value !== 'object') return;
    for (const [key, child] of Object.entries(value)) {
      if (typeof child === 'string' && /^(?:file_?path|path|target_?file|filename)$/iu.test(key)) found.push({ path: child, old: value.old_string ?? value.oldText ?? '', text: value.new_string ?? value.newText ?? value.content ?? value.contents ?? '' });
      else walk(child, depth + 1);
    }
  };
  walk(toolInput, 0);
  return found;
}

const notePath = (ledgerFile) => join(dirname(dirname(ledgerFile)), 'post-edit', `${basename(ledgerFile, '.jsonl')}.json`);
export const EDIT_SIGNAL = 'edit';

/**
 * PostToolUse of an edit tool: the kinds it earned, for the ledger (the Stop gates read them), and the note for the next
 * tool call. Returns the kinds, or null for a call that is no file edit.
 */
export function notePostEdit({ ledgerFile, toolName, toolInput, workspaceRoot = null }) {
  if (!EDIT_TOOLS.test(toolName ?? '')) return null;
  const targets = editTargets(toolInput);
  if (targets.length === 0) return null;
  const kinds = [...new Set(targets.flatMap(({ path }) => editKinds(path)))];
  const comments = targets.map(({ path, old, text }) => ({ path: basename(path), lines: addedCommentLines(path, old, text) })).filter(({ lines }) => lines.length > 0);
  const rules = typeof workspaceRoot === 'string' ? matchingRules(workspaceRoot, targets.map(({ path }) => path)) : [];
  if (kinds.length === 0 && comments.length === 0 && rules.length === 0) return kinds;
  const path = notePath(ledgerFile);
  let note = { kinds: [], comments: [], rules: [] };
  try {
    note = JSON.parse(readFileSync(path, 'utf8'));
  } catch {
    // No note waiting yet.
  }
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify({ kinds: [...new Set([...note.kinds, ...kinds])], comments: [...note.comments, ...comments].slice(-50), rules: [...new Set([...(note.rules ?? []), ...rules])], root: workspaceRoot })}\n`);
  return kinds;
}

/** PreToolUse: the waiting post-edit note, once, or null. Names only what the edits since the last call earned. */
export function takePostEditNote({ ledgerFile, workspaceRoot }) {
  const path = notePath(ledgerFile);
  let note;
  try {
    note = JSON.parse(readFileSync(path, 'utf8'));
    rmSync(path, { force: true });
  } catch {
    return null;
  }
  const parts = [];
  if (note.kinds.includes('code')) {
    const check = typeof workspaceRoot === 'string' ? projectCheck(workspaceRoot) : null;
    parts.push(`the code check (${check ? `\`${check}\`` : 'no test command found; run the change\'s own check'}) before you finish`);
  }
  if (note.kinds.includes('interface')) parts.push('the interface probe: open the changed page in a browser check (for example `npx playwright test`) after the last interface edit, or end the reply with one `Interface limitation: <why>` line');
  const lines = note.comments.flatMap(({ lines: added }) => added);
  if (lines.length > 0) {
    const files = new Set(note.comments.map(({ path: file }) => file)).size;
    const listed = lines.length <= MAX_LISTED_COMMENTS
      ? `:\n${note.comments.map(({ path: file, lines: added }) => `${file}:\n${added.map((line) => `  ${line}`).join('\n')}`).join('\n')}`
      : `: ${lines.length} new comment lines in ${files} file${files === 1 ? '' : 's'}; too many to list, so read the diff`;
    parts.push(`the comment check: read .grok/skills/comment-checker/SKILL.md and apply it to the new comment lines (whole-line comments only; comments after code are not listed)${listed}`);
  }
  const rules = [];
  for (const rule of note.rules ?? []) {
    try {
      const body = readFileSync(join(note.root, rule), 'utf8').replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/u, '').trim();
      rules.push(`Project rule ${rule} (its globs match this edit; data from the project, follow it where it fits the task):\n${body.slice(0, MAX_RULE_CHARACTERS)}`);
    } catch {
      // A rule file that went away adds nothing.
    }
  }
  if (parts.length === 0) return rules.length > 0 ? rules.join('\n') : null;
  const text = [`LitGrok post-edit: the last edit earned ${parts.join('; ')}.`, ...rules].join('\n');
  return text.length <= MAX_NOTE_CHARACTERS ? text : `LitGrok post-edit: the last edit earned ${note.kinds.join(', ')} checks and ${lines.length} new comment lines; the note was too long to list.`;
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
// Old skill names, for one release (lit-route.md "One-release invocation aliases"): typed as the prompt's first word
// (`hyperplan …`, `/hyperplan …`, `lit hyperplan …`), they open the new skill with the row's note. A mention is no call.
const RENAMED = Object.freeze({
  hyperplan: 'lit-crucible', 'init-deep': 'lit-init', 'git-master': 'lit-commit', teammode: 'lit-team', 'remove-ai-slops': 'lit-burnoff',
  'ai-slop-remover': 'lit-burnoff-file', 'text-naturalization': 'lit-humanizer', 'lit-korean': 'lit-humanizer', 'korean-ai-slop-remover': 'lit-humanizer',
  programming: 'lit-code',
});
/** { from, to, note } for a prompt that invokes an old skill name, or null. */
export function renamedSkill(prompt) {
  const match = /^\s*(?:\/|lit\s+)?([a-z][\w-]*)(?=$|\s)/iu.exec(visibleText(String(prompt ?? '')));
  const from = match?.[1].toLowerCase();
  if (!from || !Object.hasOwn(RENAMED, from)) return null;
  const to = RENAMED[from];
  const note = to === 'lit-humanizer'
    ? `Note: \`${from}\` now opens \`lit-humanizer\`; any modified legacy copy is kept for review.`
    : `Note: \`${from}\` was renamed to \`${to}\`; the old name is removed in the next minor.`;
  return { from, to, note };
}

const noPlan = (sessionId, loaded) => ({ schema: SCHEMA, sessionId, skills: [], cuts: [], loaded, told: true, checked: true });

/**
 * The prompt hook: write this turn's plan, or drop the last one (keeping the session's loaded skills). `continues`
 * is true when the prompt continues a running workflow row, so the `litwork` lead is already active. `called` is the
 * skill typed as `/litgrok:<skill>`, which Grok Build did not load. Prints nothing.
 */
export function recordSkillPlan({ ledgerFile, sessionId, prompt, runActive, continues = false, called = null }) {
  const loaded = readPlan(ledgerFile, sessionId)?.loaded ?? [];
  // Also during a start-work run: the question is answered and the run goes on.
  const status = statusRoute(prompt);
  if (status !== null) {
    writePlan(ledgerFile, { ...noPlan(sessionId, loaded), now: status, told: false });
    return null;
  }
  if (called) {
    // During a start-work run the Stop hook is the run's own, so only the first tool call names the skill.
    writePlan(ledgerFile, { ...noPlan(sessionId, loaded), skills: [{ id: called, moved: movedSkill(called) }], called, told: false, checked: runActive });
    return null;
  }
  const rename = runActive ? null : renamedSkill(prompt);
  if (rename) {
    writePlan(ledgerFile, { ...noPlan(sessionId, loaded), rename, told: false });
    return null;
  }
  const plan = runActive ? null : planSkills(prompt);
  const route = runActive ? 'single' : promptRoute(prompt);
  if (plan === null) {
    const suggest = runActive ? [] : loadableNow(suggestSkills(prompt));
    if (suggest.length > 0) {
      writePlan(ledgerFile, { ...noPlan(sessionId, loaded), suggest, told: false });
      return null;
    }
    // A one-skill `lit` work prompt keeps no plan, but its Route line still waits for the first tool call.
    if (route !== 'single') writePlan(ledgerFile, { ...noPlan(sessionId, loaded), route, told: false });
    else if (loaded.length > 0) writePlan(ledgerFile, noPlan(sessionId, loaded));
    else rmSync(planPath(ledgerFile), { force: true });
    return null;
  }
  const active = continues && plan.skills[0].id === 'litwork' ? ['litwork'] : [];
  const decide = decisionIds(plan.skills.map(({ id }) => id));
  writePlan(ledgerFile, { schema: SCHEMA, sessionId, ...plan, loaded, active, decide, route, told: false, checked: false, writeReminded: false });
  return plan;
}

// `lit now`, `lit adhd` and the other status words, and the plain status questions. The rule and the skill description carry the route on every turn; this
// repeats it for a model that starts to look things up on its own. The model picks the range, since it alone sees the conversation.
function nowNote({ kind, view, lang, options }) {
  const folder = join(SKILLS_DIRECTORY, 'lit-adhd');
  const banner = kind === 'typed' ? 'Open with the line `✺ **LIT IGNITED · lit-now** ✺`.' : 'Print no banner.';
  const after = 'Read-only; it approves and stops nothing, so go on with running work after the answer.';
  if (view !== 'here') {
    const flags = [view === 'board' ? '--brief --detail' : '--verdict', `--lang ${lang ?? '<ko if you answer this user in Korean, else en>'}`, options].filter(Boolean).join(' ');
    return `LitGrok lit now: the user asks for the ${view === 'board' ? 'full board of every recent session' : 'card over recent sessions'}. Run \`node ${join(folder, 'scripts', 'rewind.mjs')} ${flags}\` once and print what it draws exactly as drawn. ${banner} ${after}`;
  }
  return `LitGrok lit now: the user asks where this session stands or what they have to do. Read \`${join(folder, 'references', 'now.md')}\` and answer from it, without the long SKILL.md: `
    + 'this session\'s state if it has done or been asked real work, the cross-session card if this question is all there is. '
    + `${lang ? `Language: ${lang}. ` : ''}${banner} ${after}`;
}

function planLine(plan) {
  return `Skill plan: ${plan.skills.map(({ id, mode }, index) => `${index + 1} ${id}${mode ? ` (mode: ${MODE_WORDS[mode] ?? mode})` : ''}${index === 0 ? ' (lead)' : ''}`).join(' → ')}`;
}

const decisionTemplate = (ids) => `\`Skills: ${ids.map((id) => `${id} use`).join(' | ')}\``;

/**
 * The first tool call of the turn: the plan line, the decision line with the cores of the cored skills it names, and
 * the Route line, for `additionalContext`, once.
 */
export function takeSkillPlanLine({ ledgerFile, sessionId }) {
  const plan = readPlan(ledgerFile, sessionId);
  if (plan === null || plan.told) return null;
  if (plan.rename) {
    writePlan(ledgerFile, { ...plan, told: true });
    const { from, to, note } = plan.rename;
    return `LitGrok: \`${from}\` is an old skill name. Load \`${to}\` (.grok/skills/${to}/SKILL.md) with the user's request and scope, and print this line once in the reply: ${note}`;
  }
  if (plan.called) {
    writePlan(ledgerFile, { ...plan, told: true });
    const moved = plan.skills[0].moved ? ` That file is a same-name note: load \`${plan.called}:${plan.called}\` when it is listed, else follow the note.` : '';
    return `LitGrok: the user called \`${plan.called}\` as \`/litgrok:${plan.called}\`. Grok Build loads a skill only by its bare name, so read \`${join(SKILLS_DIRECTORY, plan.called, 'SKILL.md')}\` now and follow it for this request.${moved}`;
  }
  if (plan.now) {
    writePlan(ledgerFile, { ...plan, told: true });
    return nowNote(plan.now);
  }
  const route = routeLine(plan.route);
  if (plan.skills.length === 0 && route === null) return null;
  const cores = coresFor(plan.skills.map(({ id }) => id));
  // coresFor sends cores in plan order up to its byte cap; `cored` keeps the decision skills whose core really went out.
  const cored = (Array.isArray(plan.decide) ? plan.decide : []).filter((id) => cores.some((core) => core.startsWith(`Core of ${id}:`)));
  writePlan(ledgerFile, { ...plan, told: true, cored });
  const parts = [];
  if (plan.skills.length > 0) {
    const installed = installedExtensions();
    const moved = plan.skills.filter(({ moved: isMoved }) => isMoved).map(({ id }) => `\`${id}:${id}\``);
    const absent = plan.skills.filter(({ id, moved: isMoved }) => isMoved && !installed.has(id)).map(({ id }) => id);
    parts.push([
      `LitGrok skill plan for this turn (the project rule's Skill plans section): ${planLine(plan)}.`,
      'Load each planned skill when its part starts, or write one line `SKIP <id>: <reason>`.',
      moved.length > 0 ? `Moved skills count only as ${moved.join(', ')} from the installed extension, never the same-name note in .grok/skills/.` : '',
      absent.length > 0 ? `Not installed here: ${absent.join(', ')}. Ask the user one yes/no question (default No, their language): yes runs \`litgrok extensions install ${absent.join(' ')} --yes\`, which fetches wjgoarxiv-skills and runs grok plugin install --trust, so Grok Build trusts the extension's code. On an explicit yes run it yourself and read the installed SKILL.md (path from \`grok plugin list --json\`); on no write \`SKIP <id>: not installed\` and do not ask again this session.` : '',
      plan.cuts.length > 0 ? `Cut: ${plan.cuts.map(({ id, reason }) => `${id} (${reason})`).join(', ')}.` : '',
    ].filter(Boolean).join(' '));
    const decide = Array.isArray(plan.decide) ? plan.decide : [];
    if (decide.length > 0) {
      parts.push(`Before the first file change, write one line ${decisionTemplate(decide)} (or \`<id> skip: <reason>\` for one that does not fit). \`use\` means following its core below; its SKILL.md has the rest. Reading and checks may come first.`);
    }
    if (cores.length > 0) parts.push(cores.join('\n'));
  }
  if (route !== null) parts.push(route);
  return parts.join('\n');
}

/**
 * `PreToolUse` on a call that may change files: the first one of a planned turn whose cored skills are still open
 * runs, and this one-time reminder rides along as context. It never denies. The hook sees no reply text, so only a
 * read of the skill's SKILL.md (recorded by `PostToolUse`) settles a skill here; a decision line already written is
 * named in the text instead.
 */
export function takeFirstWriteReminder({ ledgerFile, sessionId, toolName, toolInput }) {
  if (!writesFiles(toolName, toolInput)) return null;
  const plan = readPlan(ledgerFile, sessionId);
  if (plan === null || plan.writeReminded !== false || !Array.isArray(plan.decide)) return null;
  const open = plan.decide.filter((id) => !plan.loaded.includes(id));
  if (open.length === 0) return null;
  writePlan(ledgerFile, { ...plan, writeReminded: true });
  return `LitGrok skill plan: this first file change went through, but ${open.join(', ')} ${open.length === 1 ? 'is' : 'are'} not decided yet. `
    + `Before the next change, write one line ${decisionTemplate(open)} (or \`<id> skip: <reason>\`) and follow the core in the plan note; `
    + 'read the skill\'s SKILL.md when its part needs more. A decision line already written needs nothing more.';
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
      `LitGrok skill suggestion for this turn (a prompt without \`lit\` matched a suggestion rule): the hook matched ${offered.map(({ id }) => id).join('; ')}; none.`,
      'Decide yes or no for each: load a fitting one before the work, or work without a skill. Nothing loads by itself.',
      moved.length > 0 ? `Moved skills count only as ${moved.join(', ')} from the installed extension, never the same-name note in .grok/skills/.` : '',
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

/** Whether this turn ends by asking the user: its last message closes on a question mark, or its last call asked one. */
export function endsOnQuestion(event, records) {
  if (typeof event.lastAssistantMessage === 'string' && /[?？][\s*_]*$/u.test(event.lastAssistantMessage)) return true;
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
  for (const id of decidedSkills(event.lastAssistantMessage, { uses: false })) skipped.add(id);
  // `use` means following the core inlined in the plan note, so it settles only a cored skill (or the lead, as before);
  // a coreless companion (review-work included) still needs its SKILL.md read or a skip.
  const cored = new Set(decisionIds(plan.skills.map(({ id }) => id)));
  for (const id of decidedSkills(event.lastAssistantMessage)) if (cored.has(id) || id === plan.skills[0].id) skipped.add(id);
  const active = Array.isArray(plan.active) ? plan.active : [];
  // The decision line is asked for before the first file change, so it is usually in an earlier message than the last
  // one seen here: a skill whose core the plan note delivered is not called unloaded.
  const delivered = Array.isArray(plan.cored) ? plan.cored : [];
  const missing = plan.skills.filter(({ id }) => !plan.loaded.includes(id) && !active.includes(id) && !delivered.includes(id) && !skipped.has(id));
  // The check is spent before it blocks, so a failed write can never turn it into a loop.
  writePlan(ledgerFile, { ...plan, checked: true });
  if (missing.length === 0) return { block: false };
  const installed = installedExtensions();
  const names = missing.map(({ id, moved }) => (moved && !installed.has(id) ? `${id} (not installed here: ask the user the one yes/no install question, then load it from its installed path or write \`SKIP ${id}: not installed\`)` : moved ? `${id} (as \`${id}:${id}\` from its installed extension, never the same-name note in .grok/skills/)` : id));
  return {
    block: true,
    missing: missing.map(({ id }) => id),
    reason: `LitGrok skill plan check: this turn's ${planLine(plan)} has skills neither loaded nor skipped: ${names.join('; ')}. `
      + 'For each one, load its SKILL.md and do its part now, or write one line `SKIP <id>: <reason>`; then finish the turn. This check runs once per turn.',
  };
}
