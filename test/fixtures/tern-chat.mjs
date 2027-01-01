// Stands in for a Grok chat in a Tern pane: sends events through the real LitGrok hooks and then stays until it is stopped.
// The pane number is an argument, because a Tern without a window sets no TERN_PANE; the real one does.
// Usage: tern-chat.mjs <home> <project> <mood> <pane> [chat name]
import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const [home, project, mood, pane, name] = process.argv.slice(2);
const hooks = fileURLToPath(new URL('../../.grok/hooks/', import.meta.url));
const file = join(home, '.grok', 'litgrok-tern', `${pane}.json`);
const session = `${mood}-${process.pid}`;
const send = (script, name, fields = {}) => spawnSync(process.execPath, [join(hooks, `${script}.mjs`)], {
  cwd: project,
  env: { ...process.env, TERN_PANE: pane, HOME: home, USERPROFILE: home, GROK_HOOK_EVENT: name, GROK_HOOK_NAME: script, GROK_SESSION_ID: session, GROK_WORKSPACE_ROOT: project },
  input: JSON.stringify({ hookEventName: name, sessionId: session, cwd: project, workspaceRoot: project, ...fields }),
});

// The titles of the real Grok: a turning sign and the phase at work, and the chat's name once it has one.
process.stdout.write(`\u001b]0;${[...(mood === 'work' ? ['⠋', 'Waiting for response…'] : []), ...(name ? [name] : []), 'grok'].join(' - ')}\u0007`);
send('session-start', 'SessionStart');
if (mood !== 'rest') send('user-prompt-submit', 'UserPromptSubmit', { prompt: mood === 'work' ? 'lit plan the export' : 'look at the parser' });
if (mood === 'work') {
  send('post-tool-use', 'PostToolUse', { toolName: 'Edit', toolInput: {} });
  send('subagent-start', 'SubagentStart', { subagentType: 'explore' });
}
if (mood === 'ask') send('stop', 'Stop', { reason: 'end_turn', lastAssistantMessage: 'Shall I remove the old parser as well?' });
// A chat with a nearly full context: the status line, which knows the percent, does not run here.
if (mood === 'ask') writeFileSync(file, JSON.stringify({ ...JSON.parse(readFileSync(file, 'utf8')), context: 91 }));
process.stdout.write(`chat ${pane} is up, file ${existsSync(file)}\n`);
// Grok asks this at its start, and from then on Tern says of the pane that it stands at the shell's prompt, while Grok runs.
process.stdout.write('\u001b]7501;?\u0007');
// These end while another tab is in front; an end in front of the user counts as seen.
setTimeout(() => {
  // A chat that is killed leaves the other screen on and the cursor hidden; then Tern sees no prompt when the shell is back.
  if (mood === 'killed') process.stdout.write('\u001b[?1049h\u001b[?25l\u001b[40;1H', () => process.kill(process.pid, 'SIGKILL'));
  if (mood === 'done') send('stop', 'Stop', { reason: 'end_turn', lastAssistantMessage: 'The parser is clean.' });
  if (mood === 'failed') send('stop-failure', 'StopFailure');
}, 2000);
setInterval(() => {}, 1000);
