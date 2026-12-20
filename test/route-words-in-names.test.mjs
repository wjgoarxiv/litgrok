// A route word picks a route only as a word of its own. Inside a path, a file name, a URL or a name joined with a
// hyphen, underscore or dot it picks nothing (9.200, 9.202): `lit continue <path>/2026-12-19-recap-readme/RESUME.md`
// continues, `lit fix docs/review-notes.md` is a plain run, and the documented bare forms keep working.
import assert from 'node:assert/strict';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { after, describe, it } from 'node:test';

import { offerLoopGoal } from '../.grok/hooks/lit-goal.mjs';
import { planSkills } from '../.grok/hooks/skill-plan.mjs';
import { startChoice } from '../.grok/hooks/start-work-run.mjs';
import { entryFromPrompt, planPathFromPrompt } from '../.grok/hooks/workflow-stage.mjs';
import { project as runProject } from './support/run-fixture.mjs';

const PLAIN = { stage: 'work', entry: 'continue' };
const temps = [];
after(() => temps.forEach((path) => rmSync(path, { recursive: true, force: true })));
function project() {
  const cwd = mkdtempSync(join(tmpdir(), 'litgrok-route-names-'));
  temps.push(cwd);
  mkdirSync(join(cwd, '.grok', 'litgrok'), { recursive: true });
  writeFileSync(join(cwd, 'package.json'), JSON.stringify({ name: 'demo', scripts: { test: 'node -e "process.exit(1)"' } }));
  return cwd;
}
const offered = (prompt) => offerLoopGoal({ workspaceRoot: project(), sessionId: 's1', prompt, entry: entryFromPrompt(prompt), before: null }).did;
// The figure words make a plain run plan `litwork` with a companion; a route word at the lead replaces `litwork`, or
// (for the leads that plan alone) leaves no plan at all.
const COMPANION = ' 데이터 그래프 만들어줘';
const leadIsPlainRun = (rest) => planSkills(`lit ${rest}${COMPANION}`)?.skills[0].id === 'litwork';

describe('a route word inside a name picks no route', () => {
  it('lit continue keeps its path as an argument and stays a continue', () => {
    for (const prompt of ['lit continue /x/2026-12-19-recap-readme/RESUME.md', 'lit continue HANDOFF.md', 'lit continue plans/lit-plan.md', 'lit continue /tmp/start-work/notes.md']) {
      assert.deepEqual(entryFromPrompt(prompt), { stage: 'work', entry: 'continue' }, prompt);
      assert.equal(offered(prompt), 'asked', prompt);
    }
  });

  it('a dot, slash or backslash that runs into a word keeps the route word from counting', () => {
    for (const prompt of ['lit plan.md 고쳐줘', 'lit review.md 고쳐줘', 'lit review/notes.md 고쳐줘', 'lit adhd.md 고쳐줘', 'lit start.mjs 고쳐줘', 'lit brainstorm.md 고쳐줘', 'lit plan\\notes.md 고쳐줘']) {
      assert.deepEqual(entryFromPrompt(prompt), { stage: 'work', entry: 'continue' }, prompt);
      assert.equal(offered(prompt), 'asked', prompt);
    }
    for (const rest of ['plan.md', 'review.md', 'adhd.md', 'recap.md', 'research.md', 'team.md', 'start.mjs', 'brainstorm.md']) assert.ok(leadIsPlainRun(rest), rest);
  });

  it('a skill name at the start of a line or after a slash counts only as a word', () => {
    for (const prompt of ['lit-plan.md 고쳐줘', 'start-work.mjs 고쳐줘', '/start-work/notes.md 고쳐줘', 'review-work.md 고쳐줘', 'litwork.md 고쳐줘', 'lit-loop.md 고쳐줘', 'lit-brainstorm.md 고쳐줘']) {
      assert.equal(entryFromPrompt(prompt), null, prompt);
    }
  });

  it('a hyphenated name or a name run into Korean text picks no route', () => {
    assert.equal(entryFromPrompt('recap-oc2닫아줘'), null);
    assert.equal(planSkills('recap-oc2닫아줘'), null);
    assert.equal(entryFromPrompt('lit fix docs/review-notes.md')?.stage, 'work');
    assert.equal(offered('lit fix docs/review-notes.md'), 'asked');
    assert.ok(leadIsPlainRun('review-notes.md'));
  });
});

describe('the bare route words keep working', () => {
  it('lit adhd recap and its spaced forms still lead lit-adhd', () => {
    assert.equal(entryFromPrompt('lit adhd recap')?.discipline, 'lit-adhd');
    assert.equal(entryFromPrompt('lit adhd recap en')?.discipline, 'lit-adhd');
    assert.equal(entryFromPrompt('lit adhd.')?.discipline, 'lit-adhd');
    assert.equal(entryFromPrompt('lit-adhd')?.discipline, 'lit-adhd');
  });

  it('a route word followed by a space, punctuation or Korean text is still a word', () => {
    for (const rest of ['recap', 'recap 보여줘', 'recap해줘', 'recap.', 'review', 'review.', 'plan', 'plan.', 'adhd', 'start', 'team', 'research', 'brainstorm']) assert.equal(leadIsPlainRun(rest), false, rest);
    assert.equal(entryFromPrompt('lit plan.')?.discipline, 'lit-plan');
    assert.equal(entryFromPrompt('lit review.')?.discipline, 'review-work');
    assert.equal(entryFromPrompt('lit plan review')?.discipline, 'review-work');
    assert.equal(entryFromPrompt('lit-plan.')?.stage, 'plan');
    assert.equal(entryFromPrompt('start-work plans/p.md')?.stage, 'work');
    assert.equal(entryFromPrompt('/start-work')?.stage, 'work');
    assert.equal(entryFromPrompt('lit new')?.entry, 'restart');
    assert.equal(offered('lit recap'), 'none');
    assert.equal(offered('lit review'), 'none');
    assert.equal(offered('lit recap.'), 'none');
  });
});

describe('start-work starts a run only from its own words', () => {
  it('a name that begins with start or start-work starts nothing; the typed forms still start the one open plan', (t) => {
    const fx = runProject(t);
    for (const prompt of ['lit start.mjs 고쳐줘', 'start-work.md 고쳐줘', 'lit start/notes.md', '/start-work/notes.md']) assert.equal(startChoice(fx.root, prompt), null, prompt);
    for (const prompt of ['start-work plans/p.md', 'lit start plans/p.md', 'start-work', 'lit start', 'lit start.']) assert.equal(startChoice(fx.root, prompt)?.plan, 'plans/p.md', prompt);
  });
});

describe('the plan a start prompt names', () => {
  it('is read only after the start words, not after a name that begins with them', () => {
    assert.equal(planPathFromPrompt('lit start plans/p.md'), 'plans/p.md');
    assert.equal(planPathFromPrompt('start-work plans/p.md'), 'plans/p.md');
    assert.equal(planPathFromPrompt('fix src/start-work.mjs and plans/p.md'), null);
    assert.equal(planPathFromPrompt('fix src/start-work/run.mjs and plans/p.md'), null);
  });
});

describe('ordinary compound words keep the route they had before names stopped routing', () => {
  // Each route is what the prompt got at the commit this change started from.
  it('hyphenated compounds and Korean slash alternatives stay a plain run', () => {
    for (const prompt of ['lit code-review this PR', 'lit self-review my diff', 'lit re-plan this', 'lit 코드-리뷰 해줘', 'lit 리뷰/수정해줘', 'lit 계획/리뷰 해줘']) {
      assert.deepEqual(entryFromPrompt(prompt), PLAIN, prompt);
      assert.equal(planSkills(`${prompt}${' 데이터 그래프 만들어줘'}`)?.skills[0].id, 'litwork', prompt);
    }
  });

  it('a slash token right after lit keeps the route of its first word, whatever the other parts are', () => {
    const plan = { stage: 'plan', entry: 'switch', discipline: 'lit-plan' };
    const review = { stage: 'review', entry: 'switch', discipline: 'review-work' };
    for (const [prompt, route] of [['lit plan/review this', plan], ['lit plan/design this', plan], ['lit review/plan 해줘', review], ['lit review/fix this', review], ['lit review/tidy this', review], ['lit review/fix해줘', review], ['lit review/fix.', review]]) {
      assert.deepEqual(entryFromPrompt(prompt), route, prompt);
    }
    assert.equal(planSkills('lit plan/review this 데이터 그래프 만들어줘'), null, 'plans alone, as a bare lit plan does');
    assert.equal(planSkills('lit review/tidy this 데이터 그래프 만들어줘'), null);
    assert.equal(planSkills('lit team/plan this 데이터 그래프 만들어줘')?.skills[0].id, 'lit-team');
    assert.equal(offered('lit review/tidy this'), 'none', 'a review route asks no goal question, as at HEAD');
  });

  it('a path with an extension, a URL, a backslash or an empty part never routes', () => {
    for (const prompt of ['lit review/notes.md', 'lit plan/x.md', 'lit review//x', 'lit review/ this', 'lit review/a\\b', 'lit review/http://x.y', 'lit plan/dir/x.ts']) {
      assert.deepEqual(entryFromPrompt(prompt), PLAIN, prompt);
      assert.ok(leadIsPlainRun(prompt.slice(4)), prompt);
    }
  });

  it('names stay names', () => {
    for (const prompt of ['lit docs/review', 'lit fix docs/review', 'lit src/plan/index.ts', 'lit fix src/plan/index.ts', 'lit plan-b.md', 'lit my_review_notes', 'lit https://x.y/review', 'lit plan/index.ts']) {
      assert.deepEqual(entryFromPrompt(prompt), PLAIN, prompt);
    }
    assert.equal(entryFromPrompt('recap-oc2'), null);
    assert.equal(planSkills('recap-oc2'), null);
    for (const prompt of ['review/fix this', '/start-work/notes.md', 'start-work/notes']) assert.equal(entryFromPrompt(prompt), null, `${prompt}: only the token right after lit takes a slash list`);
  });
});

describe('a dot joins a name only when an ASCII letter, digit, underscore or hyphen follows it', () => {
  it('Korean text, punctuation and more dots after a route word keep the route they had', (t) => {
    const fx = runProject(t);
    const plan = { stage: 'plan', entry: 'switch', discipline: 'lit-plan' };
    const review = { stage: 'review', entry: 'switch', discipline: 'review-work' };
    assert.deepEqual(entryFromPrompt('lit review.고쳐줘'), review);
    assert.deepEqual(entryFromPrompt('lit plan.그리고 고쳐줘'), plan);
    assert.deepEqual(entryFromPrompt('lit plan... 고쳐줘'), plan);
    assert.deepEqual(entryFromPrompt('lit review/fix.고쳐줘'), review);
    assert.equal(entryFromPrompt('lit adhd.고쳐줘')?.discipline, 'lit-adhd');
    assert.equal(planSkills('lit team.고쳐줘 데이터 그래프 만들어줘')?.skills[0].id, 'lit-team');
    assert.equal(planSkills('lit recap.고쳐줘 데이터 그래프 만들어줘'), null);
    assert.equal(startChoice(fx.root, 'lit start.고쳐줘')?.plan, 'plans/p.md');
  });

  it('hyphen compounds keep their route, recap-oc2 never routes, an extension, slash or underscore is a name', () => {
    for (const rest of ['review-and-fix', 'plan-only', 'plan-b', 'q3-plan', 'post-merge-review']) assert.ok(leadIsPlainRun(rest), rest);
    assert.equal(planSkills('recap-oc2 데이터 그래프 만들어줘'), null);
    assert.deepEqual(entryFromPrompt('lit review(src/a.ts)'), { stage: 'review', entry: 'switch', discipline: 'review-work' });
    assert.deepEqual(entryFromPrompt('lit review:src/a.ts'), { stage: 'review', entry: 'switch', discipline: 'review-work' });
    assert.deepEqual(entryFromPrompt('lit src/a.ts리뷰해줘'), PLAIN);
    assert.deepEqual(entryFromPrompt('lit API/DB계획 세워줘'), PLAIN);
    for (const rest of ['review_notes', 'review/notes.md', '리캡.md']) assert.ok(leadIsPlainRun(rest), rest);
  });
});
