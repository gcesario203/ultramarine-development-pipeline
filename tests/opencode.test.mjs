import test from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import plugin from '../plugins/ultramarine/opencode/index.js';
import { DEFAULT_MODEL } from '../bench/opencode.mjs';

const ROOT = fileURLToPath(new URL('../plugins/ultramarine/', import.meta.url));
const GO = { light: 'opencode-go/deepseek-v4.1-flash', standard: 'opencode-go/deepseek-v4.1-flash', strong: 'opencode-go/kimi-k3.1-pro' };
const offered = (...names) => names.map((name) => ({ providerID: name.slice(0, name.indexOf('/')), id: name.slice(name.indexOf('/') + 1), enabled: true }));

// The part of the plugin API of OpenCode 2.7.0 that the adapter uses.
async function load({ options = {}, models = offered(...Object.values(GO)), answer = 'allow', from = plugin } = {}) {
  const skills = new Map();
  const agents = new Map();
  const hooks = {};
  const asked = [];
  await from.setup({
    options,
    location: { directory: process.cwd() },
    shell: { hook: async (name, run) => { hooks[name] = run; } },
    model: { list: async () => { if (models instanceof Error) throw models; return { data: models }; } },
    skill: { transform: async (change) => change({ add: (skill) => skills.set(skill.id, skill) }) },
    agent: { transform: async (change) => change({ update: (id, edit) => { const agent = agents.get(id) ?? { id, mode: 'primary', permissions: [{ action: '*', resource: '*', effect: 'allow' }] }; edit(agent); agents.set(id, agent); } }) },
    permission: { hook: async (name, run) => { hooks[name] = run; },
      // As OpenCode does: a deny of the agent is final, the hook may change any other effect, and --auto approves what asks, unless it is required.
      assert: async (request) => {
        const evaluation = { ...request, effect: agents.has(request.agent) ? effect(agents.get(request.agent), request.action, request.resources[0]) : 'allow' };
        if (evaluation.effect !== 'deny') hooks.evaluate(evaluation);
        asked.push(evaluation);
        const approved = evaluation.effect === 'allow' || (evaluation.effect === 'ask' && (answer === 'allow' || (answer === 'auto' && evaluation.metadata?.required !== true)));
        if (!approved) throw new Error('rejected');
      },
    },
    tool: { hook: async (name, run) => { hooks[name] = run; } },
  });
  const run = (input, tool = 'shell', agent = 'build') => hooks['execute.before']({ tool, input, sessionID: 's', agent, messageID: 'm', id: 'c' });
  return { skills, agents, hooks, asked, run, note: skills.get('ultramarine:start')?.content.split('\n\n---\n\n')[0] };
}
const modelOf = (agent) => agent.model && `${agent.model.providerID}/${agent.model.id}${agent.model.variant ? `#${agent.model.variant}` : ''}`;
const source = (path) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
// The last rule that matches wins, as in OpenCode.
const effect = (agent, action, resource = 'x') => agent.permissions.findLast((rule) => ['*', action].includes(rule.action)
  && new RegExp(`^${rule.resource.replace(/[.+^${}()|[\]\\]/g, '\\$&').replaceAll('*', '.*')}$`).test(resource)).effect;

test('OpenCode gets every skill, with its own text and the paths of the plugin resolved', async () => {
  const { skills } = await load();
  assert.deepEqual([...skills.keys()].sort(), readdirSync(join(ROOT, 'skills')).map((name) => `ultramarine:${name}`).sort());
  assert.equal(skills.size, 9);
  const root = ROOT.replaceAll('\\', '/').replace(/\/$/, '');
  for (const [id, { content, description, path }] of skills) {
    const text = source(`skills/${id.split(':')[1]}/SKILL.md`);
    const [, front, body] = text.match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
    assert.ok(content.endsWith(body.replaceAll('${CLAUDE_PLUGIN_ROOT}', root).trim()), `${id}: the text changed`);
    assert.ok(front.includes(`description: ${description}`), id);
    assert.ok(existsSync(path), path);
    const [, ...rest] = content.split('\n\n---\n\n');
    assert.ok(!rest.join('').includes('${CLAUDE_PLUGIN_ROOT}'), id);
    for (const [, cited] of rest.join('').matchAll(new RegExp(`${root.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}/([\\w./-]*\\w)`, 'g')))
      assert.ok(existsSync(join(ROOT, cited)), `${id}: ${cited} does not exist`);
  }
});

test('the agents are subagents, with one marine for each tier, and each can do only what its role needs', async () => {
  const { agents } = await load();
  assert.deepEqual([...agents.keys()].sort(), ['marine', 'marine-light', 'marine-strong', 'reviewer', 'security-auditor', 'security-reviewer'].map((name) => `ultramarine:${name}`));
  for (const [id, agent] of agents) {
    assert.equal(agent.mode, 'subagent', id);
    assert.ok(agent.description && agent.system.length > 200, id);
    assert.ok(!agent.system.includes('${CLAUDE_PLUGIN_ROOT}'), id);
  }
  const can = (name, ...actions) => actions.filter((action) => effect(agents.get(`ultramarine:${name}`), action) === 'allow');
  const all = ['read', 'glob', 'grep', 'shell', 'edit', 'subagent', 'webfetch', 'some_mcp_tool'];
  for (const name of ['reviewer', 'security-reviewer']) assert.deepEqual(can(name, ...all), ['read', 'glob', 'grep', 'shell'], name);
  assert.deepEqual(can('security-auditor', ...all), ['read', 'glob', 'grep']);
  assert.ok(can('marine', 'edit').length && can('marine', 'shell').length);
  for (const [id, agent] of agents) assert.equal(effect(agent, 'question'), 'deny', `${id} cannot ask the user`);
  for (const name of ['reviewer', 'security-reviewer', 'security-auditor']) {
    const agent = agents.get(`ultramarine:${name}`);
    for (const secret of ['.env', 'api/.env', '.env.local']) assert.equal(effect(agent, 'read', secret), 'deny', `${name} ${secret}`);
    assert.equal(effect(agent, 'read', '.env.example'), 'allow');
    // The checklist is outside the project under review.
    assert.equal(effect(agent, 'external_directory', join(ROOT, 'skills/security-guard/*').replaceAll('\\', '/')), 'allow', name);
  }
  assert.match(agents.get('ultramarine:security-auditor').system, /no count mode[\s\S]*suspicion/);
});

test('the permissions of the user, which OpenCode puts after the ones of the agents, give no agent more than its role', async () => {
  const { agents, hooks } = await load();
  // As OpenCode does: the last rule wins, and the hook may change anything but a deny.
  const decide = (name, action, resource, user) => {
    const agent = agents.get(`ultramarine:${name}`);
    const event = { agent: agent.id, action, resources: [resource], effect: effect({ permissions: [...agent.permissions, ...user] }, action, resource) };
    if (event.effect !== 'deny') hooks.evaluate(event);
    return event.effect;
  };
  for (const user of [[{ action: '*', resource: '*', effect: 'allow' }], ['edit', 'shell', 'read', 'question', 'some_mcp_tool', 'webfetch'].map((action) => ({ action, resource: '*', effect: 'allow' })), [{ action: '*', resource: '*', effect: 'ask' }]]) {
    for (const name of ['reviewer', 'security-reviewer', 'security-auditor']) {
      for (const action of ['edit', 'question', 'some_mcp_tool', 'webfetch', 'subagent']) assert.equal(decide(name, action, 'src/a.mjs', user), 'deny', `${name} ${action}`);
      for (const secret of ['.env', 'api/.env', 'api\\\\.ENV', '.env.local']) assert.equal(decide(name, 'read', secret, user), 'deny', `${name} ${secret}`);
      for (const [action, resource] of [['read', 'src/a.mjs'], ['read', '.env.example'], ['grep', 'x']]) assert.notEqual(decide(name, action, resource, user), 'deny', `${name} ${action} ${resource}`);
    }
    assert.equal(decide('security-auditor', 'shell', 'ls', user), 'deny');
    assert.notEqual(decide('reviewer', 'shell', 'git diff', user), 'deny');
    assert.equal(decide('marine', 'question', '*', user), 'deny');
    assert.notEqual(decide('marine', 'edit', 'src/a.mjs', user), 'deny');
  }
  // One file out of several is enough to refuse, and a stricter rule of the user stays.
  const several = { agent: 'ultramarine:reviewer', action: 'read', resources: ['src/a.mjs', '.env'], effect: 'allow' };
  hooks.evaluate(several);
  assert.equal(several.effect, 'deny');
  assert.equal(decide('reviewer', 'shell', 'ls', [{ action: 'shell', resource: '*', effect: 'ask' }]), 'ask');
  const main = { agent: 'build', action: 'edit', resources: ['src/a.mjs'], effect: 'allow' };
  hooks.evaluate(main);
  assert.equal(main.effect, 'allow');
});

test('each role runs on the Go model chosen for it', async () => {
  const { agents, note } = await load();
  const models = Object.fromEntries([...agents].map(([id, agent]) => [id.split(':')[1], modelOf(agent)]));
  assert.deepEqual(models, { marine: GO.standard, 'marine-light': GO.light, 'marine-strong': GO.strong, reviewer: GO.standard, 'security-auditor': GO.strong, 'security-reviewer': GO.strong });
  for (const name of Object.values(GO)) assert.ok(note.includes(name), name);
  assert.doesNotMatch(note, /Tell the user/);
});

test('the options change the model of any role, with its variant', async () => {
  const { agents, note } = await load({ options: { models: { strong: 'other/org/big#high' } }, models: offered(...Object.values(GO), 'other/org/big') });
  assert.equal(modelOf(agents.get('ultramarine:security-reviewer')), 'other/org/big#high');
  assert.equal(modelOf(agents.get('ultramarine:reviewer')), GO.standard);
  assert.doesNotMatch(note, /Tell the user/);
});

test('without Go, a role runs on the model of the session, and the note says so', async () => {
  for (const models of [offered('opencode/free'), new Error('no catalog')]) {
    const { agents, skills, note } = await load({ models });
    for (const [id, agent] of agents) assert.equal(agent.model, undefined, id);
    assert.equal(skills.size, 9);
    assert.match(note, /light: the model of this session, standard: the model of this session, strong: the model of this session/);
    const told = note.slice(note.indexOf('Tell the user'));
    for (const tier of Object.keys(GO)) assert.ok(told.includes(`${tier} (\`${GO[tier]}\`)`), tier);
    for (const piece of ['review', 'opencode auth login', 'opencode models', '`models`', 'docs/guia.md']) assert.ok(told.includes(piece), piece);
  }
});

test('only the roles without their model are told, and naming models that exist ends the notice', async () => {
  const some = await load({ models: offered(GO.light) });
  assert.match(some.note, /recommended for strong \(`opencode-go\/kimi-k3\.1-pro`\), so/);
  const own = await load({ models: offered('mine/a'), options: { models: { light: 'mine/a', standard: 'mine/a', strong: 'mine/a' } } });
  assert.doesNotMatch(own.note, /Tell the user/);
});

test('a wrong option keeps the default and is told to the user with what was written and what is accepted', async () => {
  const wrong = { models: { strnog: 'a/b', light: 'glm', standard: 42, strong: 'opencode-go/kimi-k9' } };
  const { agents, note } = await load({ options: wrong });
  assert.equal(modelOf(agents.get('ultramarine:marine-light')), GO.light);
  assert.equal(modelOf(agents.get('ultramarine:marine')), GO.standard);
  assert.equal(modelOf(agents.get('ultramarine:marine-strong')), GO.strong);
  const told = note.slice(note.indexOf('Tell the user'));
  for (const piece of ['"strnog"', 'light, standard, strong', '"glm"', '42', '"opencode-go/kimi-k9"', 'provider/model', 'opencode models']) assert.ok(told.includes(piece), piece);
  for (const options of [{ models: 'opencode-go/glm-5.3' }, { models: ['x'] }, { models: null }]) {
    const loaded = await load({ options });
    assert.equal(modelOf(loaded.agents.get('ultramarine:marine')), GO.standard);
    assert.ok(loaded.note.includes(JSON.stringify(options.models)), JSON.stringify(options));
  }
  const long = await load({ options: { models: { light: 'x'.repeat(500) } } });
  assert.ok(!long.note.includes('x'.repeat(100)), 'a long value is shortened');
});

test('every skill starts with the note that translates what belongs to Claude Code', async () => {
  const { skills, agents, note } = await load();
  for (const [id, { content }] of skills) assert.ok(content.startsWith(note), id);
  for (const word of ['`skill`', '`shell`', '`subagent`', '`edit`', '`question`', 'background', 'AGENTS.md', 'CLAUDE.md', 'recon.md', 'haiku', 'sonnet', 'opus', '${CLAUDE_PLUGIN_ROOT}'])
    assert.ok(note.includes(word), word);
  const cited = [...note.matchAll(/`(ultramarine:[\w-]+)`/g)].map(([, id]) => id);
  assert.ok(['light', 'strong'].every((tier) => cited.includes(`ultramarine:marine-${tier}`)));
  for (const id of cited) assert.ok(agents.has(id) || skills.has(id), id);
});

const DANGEROUS = { 'git merge feat/x': /^Merge/, 'git push --force': /^This push/, 'npm publish': /^Deploy/, 'psql -c "DELETE FROM users"': /^Database/, 'rm -rf src': /^Destructive/ };

test('a dangerous command asks a human with the reason, and runs only with a yes', async () => {
  for (const [command, reason] of Object.entries(DANGEROUS)) {
    const yes = await load();
    await yes.run({ command });
    assert.equal(yes.asked.length, 1, command);
    assert.equal(yes.asked[0].effect, 'ask');
    assert.deepEqual(yes.asked[0].resources, [command]);
    assert.match(yes.asked[0].message, reason);
    const no = await load({ answer: 'reject' });
    await assert.rejects(no.run({ command }), /rejected/, command);
  }
});

test('every agent asks too, instead of being refused in silence', async () => {
  const { run, asked, agents } = await load();
  for (const id of agents.keys()) await run({ command: 'git merge x' }, 'shell', id);
  assert.deepEqual(asked.map(({ agent, effect: result }) => [agent, result]), [...agents.keys()].map((id) => [id, 'ask']));
});

test('--auto does not answer for the human', async () => {
  const { run, asked } = await load({ answer: 'auto' });
  for (const command of Object.keys(DANGEROUS)) await assert.rejects(run({ command }), /rejected/, command);
  assert.equal(asked.length, 5);
});

test('a common command, another tool and the permission of anything else pass untouched', async () => {
  const { run, asked, hooks } = await load({ answer: 'reject' });
  for (const command of ['git status', 'git push origin feat/x', 'npm test', 'rm -rf dist', 'node --test']) await run({ command });
  await run({ command: 'git merge x' }, 'read');
  assert.deepEqual(asked, []);
  const other = { action: 'shell', resources: ['git status'], effect: 'allow' };
  hooks.evaluate(other);
  assert.deepEqual(other, { action: 'shell', resources: ['git status'], effect: 'allow' });
});

test('a command that the guard cannot read asks instead of passing', async () => {
  for (const input of [undefined, null, {}, { command: 42 }, { command: 'git status', workdir: 7 }]) {
    const { run, asked } = await load({ answer: 'reject' });
    await assert.rejects(run(input), /rejected/, JSON.stringify(input));
    assert.match(asked[0].message, /could not read the command/);
  }
});

test('the command is read as the shell in use reads it, and as both before the first one', async () => {
  const command = 'rm -r /tmp/guard-x'; // a temporary folder in Git Bash, a folder of the current drive in PowerShell
  const asks = async (shell) => {
    const { run, asked, hooks } = await load();
    if (shell) hooks['create.before']({ shell });
    await run({ command });
    return asked.length === 1;
  };
  assert.equal(await asks(), true);
  assert.equal(await asks('C:\\Windows\\System32\\WindowsPowerShell\\v1.0\\powershell.exe'), true);
  assert.equal(await asks('/usr/bin/pwsh'), true);
  assert.equal(await asks('C:\\Program Files\\Git\\usr\\bin\\bash.exe'), false);
});

test('a plugin that cannot read its skills keeps the guard on and says what happened', async () => {
  const folder = mkdtempSync(join(tmpdir(), 'ultramarine-'));
  const { error: log } = console;
  try {
    for (const part of ['opencode', 'hooks/guard.mjs']) cpSync(join(ROOT, part), join(folder, part), { recursive: true });
    const logged = [];
    console.error = (...args) => logged.push(args);
    const { default: broken } = await import(pathToFileURL(join(folder, 'opencode/index.js')).href);
    const { run, skills } = await load({ from: broken, answer: 'auto' });
    await assert.rejects(run({ command: 'git merge x' }), /rejected/);
    assert.match(skills.get('ultramarine:start').content, /could not read its own files \(ENOENT[\s\S]*cloning its folder again/);
    assert.equal(logged.length, 1);
  } finally {
    console.error = log;
    rmSync(folder, { recursive: true, force: true });
  }
});

test('the guide gives the models in use, the folder that OpenCode loads and how to check the guard', () => {
  const guide = readFileSync(join(ROOT, '../../docs/guia.md'), 'utf8').replace(/\r\n/g, '\n');
  const part = guide.slice(guide.indexOf('\n## OpenCode\n'), guide.indexOf('\n## Uso\n'));
  for (const [tier, name] of Object.entries(GO)) assert.match(part, new RegExp(`\\| \\\`${tier}\\\` \\|.*\\\`${name}\\\` \\|`), tier);
  assert.match(part, new RegExp(`\\| Sessão \\|.*\\\`${DEFAULT_MODEL}\\\` \\|`), 'the session has its recommendation too');
  assert.ok(part.includes('plugins/ultramarine/opencode"'));
  for (const text of ['ultramarine_guard', '--auto', 'opencode service restart', 'opencode plugin list', 'git pull', '"models"']) assert.ok(part.includes(text), text);
  assert.match(readFileSync(join(ROOT, '../../README.md'), 'utf8'), /docs\/guia\.md#opencode/);
});
