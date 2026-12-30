// Runs a session of the benchmark on OpenCode instead of Claude Code: the `send` of runOne, for `node bench/run.mjs --on opencode`.
// It takes the arguments of a Claude Code session and answers with the same events, so that nothing else of the benchmark changes.
// OPENCODE_HOME is the folder with bin/, config/, data/, cache/ and state/ of OpenCode; Go must be connected there.
import { mkdirSync, mkdtempSync, readdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { runSession } from './session.mjs';

const HOME = process.env.OPENCODE_HOME ?? 'D:/opencode';
export const OPENCODE = join(HOME, 'bin', process.platform === 'win32' ? 'opencode.exe' : 'opencode');
export const DEFAULT_MODEL = 'opencode-go/deepseek-v4.1-flash';
const PRICES = 'https://opencode.ai/inference/go/v1/models';
// What the sessions on Claude Code are not offered either.
const NOT_OFFERED = ['webfetch', 'websearch', 'browser', 'generate_image'];

const after = (args, flag) => args.flatMap((arg, i) => (args[i - 1] === flag ? [arg] : []));
const parseLines = (text) => text.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });

// The configuration of one side: only the plugins of the arm, by their OpenCode part.
export const configFor = (pluginDirs) => ({
  plugins: pluginDirs.map((dir) => join(dir, 'opencode').replaceAll('\\', '/')),
  permissions: NOT_OFFERED.map((action) => ({ action, resource: '*', effect: 'deny' })),
});
// The one of the user stays out: their configuration, and what OpenCode reads of Claude Code.
export const envFor = (configHome) => ({
  XDG_CONFIG_HOME: configHome, XDG_DATA_HOME: join(HOME, 'data'), XDG_CACHE_HOME: join(HOME, 'cache'), XDG_STATE_HOME: join(HOME, 'state'),
  OPENCODE_DISABLE_CLAUDE_CODE: '1', OPENCODE_DISABLE_CLAUDE_CODE_PROMPT: '1',
});

const TOOLS = {
  skill: ({ id }) => ['Skill', { skill: id }],
  subagent: ({ agent, description, prompt }) => ['Agent', { subagent_type: agent, description, prompt }],
  shell: (input) => ['Bash', input],
  edit: ({ path, ...rest }) => ['Edit', { file_path: path, ...rest }],
  write: ({ path, ...rest }) => ['Write', { file_path: path, ...rest }],
  read: ({ path, ...rest }) => ['Read', { file_path: path, ...rest }],
};

// The events of `opencode run --format json` as the ones of Claude Code. `usage` is the one of the whole session since its first message.
export function translate(events, { usage, commands }) {
  const session = events.find((event) => event.sessionID)?.sessionID;
  const texts = events.filter(({ type }) => type === 'text').map(({ part }) => part);
  const last = texts.at(-1)?.messageID;
  const calls = events.filter(({ type }) => type === 'tool_use').map(({ part }) => {
    const [name, input] = TOOLS[part.tool]?.(part.state.input ?? {}) ?? [part.tool, part.state.input ?? {}];
    return { id: part.id, name, input, refused: part.state.status === 'error' && /cannot ask the user for permission/.test(part.state.error ?? '') };
  });
  const failed = events.findLast(({ type }) => type === 'error');
  const ended = events.findLast(({ type }) => type === 'step_finish')?.part.reason === 'stop';
  return [
    { type: 'system', subtype: 'init', session_id: session, slash_commands: commands },
    ...calls.map(({ id, name, input }) => ({ type: 'assistant', session_id: session, message: { id: `call-${id}`, content: [{ type: 'tool_use', id, name, input }] } })),
    ...(session && ended && !failed ? [{
      type: 'result', subtype: 'success', is_error: false, session_id: session, result: texts.filter(({ messageID }) => messageID === last).map(({ text }) => text).join('\n'),
      total_cost_usd: Object.values(usage).reduce((sum, { costUSD }) => sum + costUSD, 0), modelUsage: usage,
      permission_denials: calls.filter(({ refused }) => refused).map(({ id, name, input }) => ({ tool_use_id: id, tool_name: name, tool_input: input })),
    }] : []),
  ];
}

// Go charges no money by token: the cost is what the same tokens are worth in its price list, the unit of its monthly allowance.
export function usageOf(rows, prices) {
  const usage = {};
  for (const { model, tokens_input: input, tokens_output: output, tokens_reasoning: reasoning, tokens_cache_read: cacheRead, tokens_cache_write: cacheWrite } of rows) {
    if (!model) continue;
    const { id } = JSON.parse(model);
    const price = prices[id];
    if (!price) throw new Error(`no price for ${id}`);
    const one = usage[id] ??= { inputTokens: 0, outputTokens: 0, cacheReadInputTokens: 0, cacheCreationInputTokens: 0, costUSD: 0 };
    one.inputTokens += input;
    one.outputTokens += output + reasoning;
    one.cacheReadInputTokens += cacheRead;
    one.cacheCreationInputTokens += cacheWrite;
    one.costUSD += (input * price.input + (output + reasoning) * price.output + cacheRead * price.cacheRead + cacheWrite * price.cacheWrite) / 1e6;
  }
  return usage;
}

async function readPrices() {
  const answer = await fetch(PRICES);
  if (!answer.ok) throw new Error(`price list of Go: HTTP ${answer.status}`);
  return Object.fromEntries((await answer.json()).data.filter(({ cost }) => cost?.text?.input && cost.text.output).map(({ id, cost: { text: { input, output } } }) => [id, {
    input: input.price, output: output.price, cacheRead: input.cache?.read ?? input.price, cacheWrite: input.cache?.write ?? input.price,
  }]));
}

// The session and every subagent below it.
async function readRows(session) {
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(join(HOME, 'data/opencode/opencode.db'), { readOnly: true });
  try {
    return db.prepare(`WITH RECURSIVE tree(id) AS (SELECT ? UNION SELECT s.id FROM session_v2 s JOIN tree ON s.parent_id = tree.id)
      SELECT model, tokens_input, tokens_output, tokens_reasoning, tokens_cache_read, tokens_cache_write FROM session_v2 WHERE id IN tree`).all(session);
  } finally { db.close(); }
}

export function openCodeSender({ session = runSession, rowsOf = readRows, prices } = {}) {
  const configs = new Map(); // one for each set of plugins
  return async ({ args, prompt, cwd, minutes }) => {
    const pluginDirs = after(args, '--plugin-dir');
    const key = pluginDirs.join('|');
    if (!configs.has(key)) {
      const home = mkdtempSync(join(tmpdir(), 'config-'));
      mkdirSync(join(home, 'opencode'));
      writeFileSync(join(home, 'opencode/opencode.json'), JSON.stringify(configFor(pluginDirs)));
      configs.set(key, home);
    }
    const env = envFor(configs.get(key));
    const run = (more, text, limit) => session({ command: OPENCODE, args: more, prompt: text, cwd, minutes: limit, env });
    const [resume] = after(args, '--resume');
    // The agents, not `plugin list`: that one does not wait for the plugins to load.
    const loaded = resume ? pluginDirs.length > 0 : /"id": *"ultramarine:/.test((await run(['debug', 'agents', '--standalone'], '', 1)).stdout);
    if (loaded && !pluginDirs.length) throw new Error('the arm without plugins loaded one');
    const commands = loaded ? pluginDirs.flatMap((dir) => readdirSync(join(dir, 'skills'))).map((name) => `ultramarine:${name}`) : [];
    const answer = await run(['run', '--standalone', '--format', 'json', '--model', after(args, '--model')[0], ...(resume ? ['--session', resume] : [])], prompt, minutes);
    const events = parseLines(answer.stdout);
    const id = events.find((event) => event.sessionID)?.sessionID;
    prices ??= await readPrices();
    const translated = translate(events, { usage: id ? usageOf(await rowsOf(id), prices) : {}, commands });
    return { ...answer, stdout: translated.map((event) => `${JSON.stringify(event)}\n`).join('') };
  };
}
