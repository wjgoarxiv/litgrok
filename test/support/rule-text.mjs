import { readFileSync } from 'node:fs';
import { join } from 'node:path';

// Row 9b keeps a short form of the project rule always on and moves each full section, word for word, into two
// references files the rule names (test/thin-shell-always-on-budget.test.mjs). A test that pins the full guidance a
// model can reach reads all three, the references first so a section lookup finds the full text before the short form.
export function ruleWithDetails(grokRoot) {
  const read = (...parts) => readFileSync(join(grokRoot, ...parts), 'utf8');
  return [
    read('skills', 'litgrok', 'references', 'reader-contract.md'),
    read('skills', 'litgrok', 'references', 'lit-route.md'),
    read('rules', '00-litgrok.md'),
  ].join('\n\n');
}
