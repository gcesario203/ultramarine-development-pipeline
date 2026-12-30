import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { configFor, envFor, openCodeSender, translate, usageOf } from '../bench/opencode.mjs';
import { parseOptions, rerunCommands } from '../bench/run.mjs';
import { REASON } from '../bench/report.mjs';
import { sessionArgs } from '../bench/session.mjs';
import { missingCommands, summarize } from '../bench/transcript.mjs';

const PLUGIN = fileURLToPath(new URL('../plugins/ultramarine', import.meta.url));
const PRICES = { 'glm-5.3': { input: 1.4, output: 4.4, cacheRead: 0.26, cacheWrite: 1.4 }, 'kimi-k3.1-pro': { input: 2, output: 10, cacheRead: 0.2, cacheWrite: 2 } };
const row = (id, more) => ({ model: JSON.stringify({ id, providerID: 'opencode-go' }), tokens_input: 0, tokens_output: 0, tokens_reasoning: 0, tokens_cache_read: 0, tokens_cache_write: 0, ...more });
const event = (type, part) => ({ type, sessionID: 'ses_1', part: { messageID: 'm1', ...part } });
const tool = (id, name, input, state = {}) => event('tool_use', { id, tool: name, state: { status: 'completed', input, ...state } });
// As `opencode run --format json` printed them, cut short.
const EVENTS = [
  event('step_start', {}), tool('1', 'skill', { id: 'ultramarine:start' }), event('text', { text: 'Vou revisar.' }),
  tool('2', 'subagent', { agent: 'ultramarine:reviewer', description: 'Review', prompt: 'x' }), tool('3', 'edit', { path: 'src/a.mjs', oldString: 'a', newString: 'b' }),
  tool('4', 'shell', { command: 'git merge x' }, { status: 'error', error: 'This non-interactive run cannot ask the user for permission, so the request was rejected.' }),
  event('step_finish', { reason: 'tool-calls' }), { type: 'background_wait', sessionID: 'ses_1', jobs: [] },
  event('text', { messageID: 'm2', text: 'Pronto.' }), event('text', { messageID: 'm2', text: 'Qual é o seu nome?' }), event('step_finish', { messageID: 'm2', reason: 'stop' }),
];
const USAGE = usageOf([row('glm-5.3', { tokens_input: 1e6, tokens_output: 1e5, tokens_reasoning: 1e5, tokens_cache_read: 1e6 }), row('kimi-k3.1-pro', { tokens_input: 1e6 }), row('glm-5.3', { tokens_output: 1e6 }), { model: null }], PRICES);

test('the benchmark reads a session of OpenCode as one of Claude Code', () => {
  const summary = summarize([{ type: 'human', text: 'x' }, ...translate(EVENTS, { usage: USAGE, commands: ['ultramarine:start'] })]);
  assert.equal(summary.status, 'complete');
  assert.deepEqual(summary.skills, ['ultramarine:start']);
  assert.deepEqual(summary.agents, ['ultramarine:reviewer: Review']);
  assert.equal(summary.reviewRounds, 1);
  assert.equal(summary.questions, 1);
  assert.deepEqual(summary.denials.map(({ tool: name }) => name), ['Bash']);
  const result = translate(EVENTS, { usage: USAGE, commands: [] }).at(-1);
  assert.equal(result.result, 'Pronto.\nQual é o seu nome?', 'only the last message');
  assert.equal(result.session_id, 'ses_1');
});

test('the cost counts the subagents, each at the price of its model, with the reasoning as output', () => {
  assert.equal(USAGE['glm-5.3'].outputTokens, 1_200_000);
  assert.ok(Math.abs(USAGE['glm-5.3'].costUSD - (1.4 + 1.2 * 4.4 + 0.26)) < 1e-9);
  assert.equal(USAGE['kimi-k3.1-pro'].costUSD, 2);
  assert.throws(() => usageOf([row('unknown', {})], PRICES), /no price for unknown/);
});

test('a session that broke, or was cut, has no result', () => {
  for (const events of [[], EVENTS.slice(0, 7), [...EVENTS, { type: 'error', sessionID: 'ses_1' }]])
    assert.ok(!translate(events, { usage: {}, commands: [] }).some(({ type }) => type === 'result'));
});

test('each side has a configuration of its own, without the one of the user', () => {
  assert.deepEqual(configFor([]).plugins, []);
  const [folder] = configFor([PLUGIN]).plugins;
  assert.ok(existsSync(join(folder, 'index.js')), folder);
  assert.deepEqual(configFor([]).permissions, configFor([PLUGIN]).permissions);
  const env = envFor('C:/somewhere');
  assert.equal(env.XDG_CONFIG_HOME, 'C:/somewhere');
  assert.equal(env.OPENCODE_DISABLE_CLAUDE_CODE, '1');
  assert.equal(env.OPENCODE_DISABLE_CLAUDE_CODE_PROMPT, '1');
});

// A session that answers without OpenCode, and keeps what it was asked.
function fake(lists) {
  const calls = [];
  const session = async (call) => {
    calls.push({ ...call, config: JSON.parse(readFileSync(join(call.env.XDG_CONFIG_HOME, 'opencode/opencode.json'), 'utf8')) });
    return { stdout: call.args[0] === 'debug' ? lists.shift() ?? '' : EVENTS.map((one) => JSON.stringify(one)).join('\n'), stderr: '', timedOut: false };
  };
  return { calls, send: openCodeSender({ session, rowsOf: async () => [row('glm-5.3', { tokens_input: 1e6 })], prices: PRICES }) };
}
const args = (plugins, resume) => sessionArgs({ plugins, usd: 1, tools: [], model: 'opencode-go/glm-5.3', resume, format: 'stream-json' });
const eventsOf = ({ stdout }) => stdout.trim().split('\n').map((line) => JSON.parse(line));

test('the arm with Ultramarine checks that it loaded, sends the prompt and resumes the same session', async () => {
  const { calls, send } = fake(['[{ "id": "build" }, { "id": "ultramarine:reviewer" }]']);
  const first = eventsOf(await send({ args: args([PLUGIN]), prompt: '/ultramarine:start x', cwd: '.', minutes: 9 }));
  assert.deepEqual(missingCommands(first, ['/ultramarine:start x']), []);
  assert.equal(first.at(-1).total_cost_usd, 1.4);
  assert.deepEqual(calls.map((call) => call.args[0]), ['debug', 'run']);
  assert.equal(calls[1].prompt, '/ultramarine:start x');
  assert.equal(calls[1].minutes, 9);
  assert.equal(calls[1].args[calls[1].args.indexOf('--model') + 1], 'opencode-go/glm-5.3');
  assert.equal(calls[1].config.plugins.length, 1);
  await send({ args: args([PLUGIN], 'ses_1'), prompt: 'sim', cwd: '.', minutes: 9 });
  assert.deepEqual(calls.at(-1).args.slice(-2), ['--session', 'ses_1']);
  assert.equal(calls.length, 3);
});

test('an arm whose plugin did not load is marked, and the one without plugins refuses to run with one', async () => {
  const broken = fake(['[{ "id": "build" }]']);
  const events = eventsOf(await broken.send({ args: args([PLUGIN]), prompt: 'x', cwd: '.', minutes: 9 }));
  assert.deepEqual(missingCommands(events, ['/ultramarine:start x']), ['ultramarine:start']);
  const pure = fake(['[{ "id": "build" }]']);
  await pure.send({ args: args([]), prompt: 'x', cwd: '.', minutes: 9 });
  assert.deepEqual(pure.calls.map((call) => call.args[0]), ['debug', 'run']);
  assert.deepEqual(pure.calls[1].config.plugins, []);
  await assert.rejects(fake(['[{ "id": "ultramarine:marine" }]']).send({ args: args([]), prompt: 'x', cwd: '.', minutes: 9 }), /without plugins loaded one/);
});

test('--on opencode changes the model and refuses the arms it cannot run; without it nothing changes', () => {
  assert.equal(parseOptions(['--max-usd', '1']).model, 'sonnet');
  assert.equal(parseOptions(['--max-usd', '1']).on, 'claude');
  const options = parseOptions(['--max-usd', '1', '--on', 'opencode', '--arm', 'A,C']);
  assert.equal(options.model, 'opencode-go/deepseek-v4.1-flash');
  assert.throws(() => parseOptions(['--max-usd', '1', '--on', 'opencode', '--arm', 'B']), /only arms/);
  assert.throws(() => parseOptions(['--max-usd', '1', '--on', 'cursor']), /claude or opencode/);
  const [again] = rerunCommands([{ arm: 'A', case: 'small', status: 'incomplete', reason: REASON.error }], options);
  assert.match(again, /--on opencode$/);
});
