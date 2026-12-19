/** Return source lines that are outside Markdown code fences, preserving line indexes. */
export const planLinesOutsideFences = (text) => {
  const visible = [];
  let fence = null;
  const lines = text.split(/\r?\n/u);
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const fenceMatch = /^ {0,3}(`{3,}|~{3,})(.*)$/u.exec(line);
    if (!fence && fenceMatch) {
      fence = { marker: fenceMatch[1][0], length: fenceMatch[1].length };
      continue;
    }
    if (
      fence
      && fenceMatch
      && fenceMatch[1][0] === fence.marker
      && fenceMatch[1].length >= fence.length
      && fenceMatch[2].trim() === ""
    ) {
      fence = null;
      continue;
    }
    if (!fence) visible.push({ line, index });
  }
  return visible;
};

// `IMPOSSIBLE: <reason>` says no answer from the user can unblock a row. It counts on the row's own line, on an
// indented body line that starts with it, or after a finished sentence ("Checked. IMPOSSIBLE: ..."), and never
// inside inline code, so a mention in backticks is not a marker.
const withoutCode = (line) => line.replace(/`[^`]*`/gu, "");
const impossibleReason = (line) => /\bIMPOSSIBLE:[ \t]*(.*)$/u.exec(withoutCode(line))?.[1]?.trim() || null;
const impossibleBodyLine = (line) => {
  const visible = withoutCode(line);
  return /^[ \t]+(?:[-*][ \t]+)?IMPOSSIBLE:/u.test(visible) || /^[ \t]+\S.*?(?<!\b(?:e\.g|i\.e|etc|cf|vs))(?:[.;!?]|\.\))[ \t]+IMPOSSIBLE:/u.test(visible);
};

/** Parse the exact column-zero checkbox grammar consumed by start-work; a row carries `impossible` (its reason) when marked. */
export const parsePlanTaskRows = (text) => {
  const visible = planLinesOutsideFences(text);
  return visible.flatMap(({ line, index }, at) => {
    const match = /^- \[([ xX])\]\s+(.+?)\s*$/u.exec(line);
    if (!match) return [];
    let impossible = impossibleReason(match[2]);
    for (let next = at + 1; !impossible && next < visible.length && /^(?:[ \t]|$)/u.test(visible[next].line); next += 1) {
      if (impossibleBodyLine(visible[next].line)) impossible = impossibleReason(visible[next].line);
    }
    return [{ checked: match[1].toLowerCase() === "x", text: match[2], line, index, ...(impossible ? { impossible } : {}) }];
  });
};
