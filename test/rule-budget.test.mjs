import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { run } from '../bin/litgrok.mjs';

// Grok Build loads every installed `.grok/rules/*.md` file in full on every turn, and it discards
// the stdout of an allowing UserPromptSubmit hook. So the per-turn text LitGrok adds is the rule
// file plus nothing from the prompt hook, whatever the prompt says. The ceiling keeps the rule
// from growing back; raise it only together with a measured reason. 15,600 held the Re-entry
// section, which stops a repeated `lit` from reloading and restarting an active mode; 15,800 adds the
// brainstorm route and the `lit review plan|work` spelling (199 bytes), with the depth kept in the skills;
// 15,880 adds the film section's pointer to the README cover loop commands (73 bytes); 15,960 adds
// the line that puts a Markdown report's figures in a table and its decisions in a numbered list (89 bytes);
// 16,160 adds the reader-facing line on when a reply's results belong in a short table (195 bytes);
// 16,840 adds the equipment-drawing route to lit-schematic and the film exclusion that sends such a drawing there (682 bytes);
// 17,516 adds the mechanism-port route to lit-hijack with its triggers, owners and precedence (676 bytes);
// 17,985 adds the brief-over-sessions route to lit-adhd with its triggers and scope (469 bytes);
// 18,073 adds the re-entry line that sends a bare `go` after a saved plan to start-work (88 bytes);
// 18,954 adds the ground-rules section: plans, handoff, no publish without a yes, and how to turn it off (881 bytes);
// 19,021 says lit-adhd prints its KPI board as given and that `lit adhd detail` adds the session cards (67 bytes);
// 20,948 adds the skill-plan section (several fitting skills, cap three, aliases, installed-only extensions), the
// ultra-brainstorm and lit team routes, and the lit-adhd verdict, recap and lit-recap alias lines (1,927 bytes);
// 20,951 says the old recap words call the collector with --moved, which prints the moved note first (3 bytes);
// 21,895 adds the start-work run section (the answer words the hook applies and where their outcome arrives, since
// the prompt hook's stdout is dropped) and the one-line skill catalog for prompts without `lit` (944 bytes);
// 21,911 says to tick a row whose parked step ran after an answer, since real Grok left it BLOCKED (16 bytes);
// 22,123 names `review-plan` and the four other plan-review entries, which are no renamed skill (212 bytes);
// 22,692 makes `litwork` the skill plan's base with every fitting skill (cut above 8 companions), load-or-SKIP,
// stub-proof moved skills and the rule, first-call and Stop delivery, and adds five offers to the catalog line (569 bytes);
// 22,707 says planning leads (lit-plan, start-work) plan alone like the read-only ones, so a planning turn ends on its
// approval question (15 bytes);
// 23,068 tells a start-work run to make a push, tag, publish or bump row's call so the guard parks it, and says the
// first tool call lists a skill whose suggestion rule matched a prompt without `lit` (361 bytes);
// 22,481 is the lean-overhaul dense rewrite of the reply, prose, enforcement and safety sections, every routing line kept (−587 bytes);
// 22,956 puts back the clauses that rewrite dropped or weakened, which test/rule-diet-preservation.test.mjs now pins:
// finding gaps stays required, the gap and citation conditions, review and durable state, one mode, requested
// results, important risks, the filter step for skill output lists, and when a warning is revised (475 bytes);
// 23,065 says a code task takes lit-docx only for a named Word or docx file, as the skill plan does (109 bytes);
// 9,884 is row 9b, short always-on and details on demand: the reply, enforcement and safe-handling sections and the
// skill-plan, route and old-name sections keep a short form and move whole into two references files the rule names
// (test/thin-shell-always-on-budget.test.mjs), and a Lit work section adds the small-task contract (−13,174 bytes).
// 9,982 adds lit-xlsx to the short Office section, merged from the 1.0.56 release (98 bytes);
// 10,214 adds `lit now` and the plain status questions to the brief section: a prompt hook cannot add context here, so
// the rule has to carry them (305 bytes; the answer's instructions stay in lit-adhd's references/now.md).
// 10,212 makes every status word one answer (`lit now`, `lit adhd` and the rest) and drops the separate map view.
const RULE_BUDGET_BYTES = 10_212;
const ROUTES = {
  'lit, English': 'lit fix the failing date parser',
  'lit, Korean': 'lit 날짜 파서 버그 고쳐줘',
  'lit-loop': 'lit-loop finish the migration',
  'lit-plan': 'lit-plan plan the cache rewrite',
  'lit-brainstorm': 'lit brainstorm a name for my app',
  'lit-schematic': 'lit draw a P&ID of the reactor loop',
  'lit-hijack': 'lit hijack the review-lane technique from this post into my skill',
  'lit-adhd': 'lit adhd brief me on every recent session',
  'lit now': 'lit now',
  'plain status question': '현재 상황은?',
  'plain, English': 'what does this function return?',
  'plain, Korean': '이 함수는 무엇을 반환하나요?',
  'slash': '/lit-plan plan the cache rewrite',
};

function quietTty() {
  const sink = { isTTY: true, write() { return true; } };
  return { stdin: { isTTY: true }, stdout: sink, stderr: sink };
}

test('every route adds at most the rule budget to a turn, and the rule leads with reply rules', async () => {
  const scratch = mkdtempSync(join(tmpdir(), 'litgrok-rule-budget-'));
  try {
    const env = { ...process.env, HOME: join(scratch, 'home') };
    delete env.CI;
    delete env.NO_COLOR;
    assert.equal(await run(['install'], { ...quietTty(), cwd: scratch, env }), 0);
    const installed = join(scratch, '.grok');
    const rule = readFileSync(join(installed, 'rules', '00-litgrok.md'));
    assert.ok(rule.length <= RULE_BUDGET_BYTES, `installed rule is ${rule.length} bytes; budget ${RULE_BUDGET_BYTES}`);

    for (const [route, prompt] of Object.entries(ROUTES)) {
      const event = { hookEventName: 'UserPromptSubmit', sessionId: 'session-rule-budget', promptId: route, cwd: scratch, workspaceRoot: scratch, prompt };
      const hook = spawnSync(process.execPath, [join(installed, 'hooks', 'user-prompt-submit.mjs')], {
        cwd: scratch,
        encoding: 'utf8',
        env: { ...env, GROK_HOOK_EVENT: 'UserPromptSubmit', GROK_HOOK_NAME: 'user-prompt-submit', GROK_SESSION_ID: event.sessionId, GROK_WORKSPACE_ROOT: scratch },
        input: `${JSON.stringify(event)}\n`,
      });
      assert.equal(hook.status, 0, `${route}: ${hook.stderr}`);
      assert.equal(Buffer.byteLength(hook.stdout) + rule.length <= RULE_BUDGET_BYTES, true, `${route} adds ${hook.stdout.length} hook bytes`);
    }

    const text = rule.toString('utf8');
    const at = (heading) => {
      const index = text.indexOf(`\n## ${heading}\n`);
      assert.ok(index > 0, `missing section ${heading}`);
      return index;
    };
    for (const replyRule of ['Output channels', 'Reader-facing communication', 'Enforcement boundary', 'Prose review']) {
      for (const routing of ['New film selection', 'Office output selection', 'Interface modes', 'One-release invocation aliases']) {
        assert.ok(at(replyRule) < at(routing), `${replyRule} must come before ${routing}`);
      }
    }
  } finally {
    rmSync(scratch, { recursive: true, force: true });
  }
});
