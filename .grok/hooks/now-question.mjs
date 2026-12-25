// `lit now`, and the same question without `lit` ("현재 상황은?", "내가 뭐하면 돼?", "What's next?"): does the whole prompt ask
// only where this session stands or what the user has to do? Every sentence must be covered from end to end by the
// question parts and the language or form parts below. One word they do not cover ("현재 상황 표를 README에 넣어줘") makes it a
// task. The raw prompt is read, so a quote mark, a backtick or a host tag is an uncovered character as well.
const MAX_CHARACTERS = 160;
const oneOf = (...patterns) => `(?:${patterns.join('|')})`;

const NOW = '(?:지금|현재|이제)(?:은|는)?';
const OPENING = `(?:${oneOf(NOW, '(?:그\\s*)?다음(?:은|에는|엔|에)?', '내가', '나는', '난', '제가', '저는', '전', '그럼', '그러면')}\\s*)*`;
const HAVE_TO = oneOf('하면\\s*(?:돼|되|될|됩|됨)', '해야\\s*(?:돼|되|될|됩|됨|해|하|할|함|합)');
const ASKING_END = `${oneOf('는\\s*(?:지|거야|거니|건가요?)', '는가', '니까', '나요?', '까요?', '려나', '요', '니', '냐', '닝', '지', '죠')}?`;
const WHAT_IS_IT = `(?:\\s*${oneOf('뭐야', '뭐지', '뭐니', '뭐예요', '뭔가요', '무엇인가요', '있나요?', '있어', '있지', '없나요?', '없어', '없지')})?`;
const STATE = oneOf('(?:진행\\s*중인\\s*)?(?:(?:진행|작업|진척)\\s*)?(?:상황|현황|상태)', '진행\\s*(?:률|율|도)', '진척도');

const QUESTIONS = [
  `(?:${NOW}\\s*|현\\s*)?(?:전체(?:적인)?\\s*)?${STATE}[은는이을를]?(?:\\s*${oneOf('어때', '어떤가요?', '어떻게\\s*(?:돼|되나요?|됐어)', '뭐야')})?`,
  `(?:${NOW}\\s*)?(?:어떤|무슨)\\s*(?:상황|상태)(?:이야|이지|이에요|인가요?|이니)?`,
  `${OPENING}(?:뭐를?|머|뭘|무엇을|무얼)\\s*${HAVE_TO}${ASKING_END}(?:\\s*${OPENING})?`,
  "(?:(?:how|what)(?:'s|\\s+is)\\s+|(?:show|give|tell|check)\\s+(?:me\\s+)?)?(?:(?:the|our)\\s+)?(?:(?:current|overall|latest)\\s+)?(?:progress\\s+status|status|progress)(?:\\s+(?:update|now|so\\s+far))?",
  "how(?:'s|\\s+is)\\s+it\\s+(?:going|now|looking)(?:\\s+now)?",
  'where\\s+(?:are\\s+we|do\\s+we\\s+stand)(?:\\s+now)?',
  'eta',
  'what\\s+(?:(?:should|can|must)\\s+i|do\\s+i\\s+(?:need|have)\\s+to)\\s+do(?:\\s+(?:now|next))?',
  "what(?:'s|\\s+is)\\s+(?:next|left|remaining)(?:\\s+(?:now|to\\s+do))?",
];
// The same words are also a statement or an order ("기다려", "지금은"), so alone they count only in a sentence that has a
// question mark or asks to be told or shown.
const NEEDS_ASKING = [
  '(?:지금은|현재는)',
  `(?:${NOW}\\s*)?어디까지\\s*(?:진행\\s*)?(?:됐|되었|왔)(?:어요?|나요?|니|지|습니까)`,
  '아직도?\\s*(?:작업|진행|실행)\\s*중(?:이야|인가요?|이에요|이니)?',
  '(?:앞으로\\s*)?얼마나\\s*(?:더\\s*)?(?:남았|걸려|걸릴까|걸리)(?:어요?|나요?|니|지|요|죠)?',
  '언제\\s*쯤?\\s*(?:다\\s*)?끝(?:나|날까)(?:요|나요|니)?',
  `${OPENING}(?:해야\\s*(?:할|하는|될|되는)|할)\\s*(?:것|거|게|일)[은이는]?${WHAT_IS_IT}`,
  `${OPENING}(?:그냥\\s*)?${oneOf(`기다리면\\s*(?:돼|되|될|됩)${ASKING_END}`, '기다려(?:야\\s*(?:해|돼|하나|되나)요?)?', '기다릴까요?')}`,
  `${OPENING}남은\\s*(?:작업|일|할\\s*일|것|거|건|게|단계)[은이는]?${WHAT_IS_IT}`,
  'how\\s+(?:much|long)\\s+(?:(?:more\\s+)?time\\s+(?:is\\s+)?left|is\\s+left|more|longer)',
  'when\\s+(?:will|does)\\s+(?:it|this)\\s+(?:be\\s+(?:done|finished)|finish|end)',
  '(?:should|do)\\s+i\\s+(?:just\\s+)?(?:(?:need|have)\\s+to\\s+)?wait',
];
const TELL = oneOf('(?:좀\\s*)?(?:알려|보여|말해|설명해|요약해|정리해)\\s*(?:줘요?|주세요|줄래요?|봐)', '(?:inform|tell|show)\\s+me');
const FORMS = [
  TELL,
  `(?:(?:아주|더|좀)\\s*)?${oneOf('(?:알기|이해하기|보기)\\s*쉽게', '쉽게', '간단히', '간단하게', '간략히', '간략하게', '짧게', '자세히', '자세하게', '한눈에')}`,
  '(?:한국말|한국어|한글|영어|우리말)(?:로)?',
  '(?:in\\s+)?(?:ko-kr|en-us|korean|english)(?:\\s*으?로)?',
  'eli5(?:\\s*으?로)?',
  '(?:in\\s+)?(?:an?\\s+)?ascii(?:\\s*(?:형태|형식|그림|도표|format|art|chart))?(?:\\s*으?로)?',
  '(?:표|그림|도표)로',
  '(?:with\\s+)?(?:progress|gauge)\\s*bar(?:\\s*(?:으?로|expression))?',
  oneOf('please', 'plz', 'briefly', 'simply', '좀', '그럼', '혹시', '다시'),
];

const compile = (patterns) => patterns.map((pattern) => new RegExp(pattern, 'uy'));
const forms = compile(FORMS);
const questions = [...forms, ...compile(QUESTIONS)];
const allQuestions = [...questions, ...compile(NEEDS_ASKING)];
const TELLS = new RegExp(TELL, 'u');
const LATIN = /[a-z0-9]/u;

// Whether the parts cover the words from end to end. Each place is tried once, so the time stays short for any text.
function covered(words, parts) {
  const open = [0];
  const tried = new Set();
  while (open.length > 0) {
    let at = open.pop();
    while (words[at] === ' ') at += 1;
    if (at >= words.length) return true;
    if (tried.has(at)) continue;
    tried.add(at);
    for (const part of parts) {
      part.lastIndex = at;
      const end = at + (part.exec(words)?.[0].trimEnd().length ?? 0);
      // `status` inside `statusline` is not the word.
      if (end > at && !(LATIN.test(words[end - 1]) && LATIN.test(words[end] ?? ''))) open.push(end);
    }
  }
  return false;
}

function sentences(text) {
  const plain = text.toLowerCase().normalize('NFC').replaceAll('’', "'");
  return [...plain.replace(/[ \t]+/gu, ' ').matchAll(/([^?？!.,…~\r\n]+)([?？!.,…~\r\n ]*)/gu)]
    .map(([, words, end]) => ({ words: words.trim(), asked: /[?？]/u.test(end) }))
    .filter(({ words }) => words !== '');
}

/** The whole prompt, typed without `lit`, asks where things stand or what the user has to do. */
export function isStatusQuestion(prompt) {
  if (typeof prompt !== 'string' || prompt.length > MAX_CHARACTERS) return false;
  const all = sentences(prompt);
  return all.every(({ words, asked }) => covered(words, asked || TELLS.test(words) ? allQuestions : questions))
    && all.some(({ words }) => !covered(words, forms));
}

/** `lit now`, `lit 지금` or `lit 현황` as the whole prompt, with nothing after it but such a question or words about language or form. */
export function isNowRoute(prompt) {
  if (typeof prompt !== 'string' || prompt.length > MAX_CHARACTERS) return false;
  const rest = /^\s*\/?lit\s+(?:now|지금|현황)(?:은|는)?(?![a-z0-9_-])([\s\S]*)$/iu.exec(prompt)?.[1];
  return rest !== undefined && sentences(rest).every(({ words }) => covered(words, allQuestions));
}

export const isStatusAsk = (prompt) => isNowRoute(prompt) || isStatusQuestion(prompt);
