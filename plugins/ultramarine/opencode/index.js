// Ultramarine on OpenCode 2: reads the skills and agents written for Claude Code and registers them, translated, when OpenCode opens.
import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { classify } from '../hooks/guard.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url)).replaceAll('\\', '/').replace(/\/$/, '');
const DEFAULTS = { light: 'opencode-go/deepseek-v4.1-flash', standard: 'opencode-go/deepseek-v4.1-flash', strong: 'opencode-go/kimi-k3.1-pro' };
const TIERS = Object.keys(DEFAULTS);
// The model that an agent declares for Claude Code gives its tier here.
const TIER_OF = { haiku: 'light', sonnet: 'standard', opus: 'strong' };
const SESSION = 'the model of this session';

const GUARD = 'ultramarine_guard';
const rule = (action, resource, effect) => ({ action, resource, effect });
const ACTION_OF = { Read: 'read', Grep: 'grep', Glob: 'glob', Bash: 'shell' };
// An agent that declares its tools gets only them. The last rule that matches wins.
const permissionsFor = (tools) => [
  rule('*', '*', 'deny'),
  rule(GUARD, '*', 'ask'), // or its dangerous command would be refused without asking anyone
  ...tools.map((tool) => rule(ACTION_OF[tool], '*', 'allow')),
  rule('read', '*.env', 'deny'), rule('read', '*.env.*', 'deny'), rule('read', '*.env.example', 'allow'),
  rule('external_directory', `${ROOT}/*`, 'allow'), // its checklist
];

const matches = (pattern, text) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replaceAll('*', '[^]*')}$`, 'i').test(text.replaceAll('\\', '/'));
const denies = (rules, action, resource) => rules.findLast((one) => matches(one.action, action) && matches(one.resource, resource))?.effect === 'deny';

function readPart(path) {
  const [, front, body] = readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n').match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const field = (key) => front.match(new RegExp(`^${key}: *(.+)$`, 'm'))?.[1].trim();
  return { field, body: body.replaceAll('${CLAUDE_PLUGIN_ROOT}', ROOT).trim() };
}

const quote = (value) => { const text = JSON.stringify(value) ?? String(value); return text.length > 80 ? `${text.slice(0, 80)}...` : text; };
const parse = (value) => { const [, providerID, id, variant] = (typeof value === 'string' && value.match(/^([^/\s#]+)\/([^\s#]+)(?:#([^\s#]+))?$/)) || []; return id && { providerID, id, ...(variant && { variant }) }; };

// The model of each tier, undefined for the one of the session, the tiers that fell there, and what is wrong in the options.
function chooseModels(given, available) {
  const isOffered = (ref) => available.some((model) => model.providerID === ref.providerID && model.id === ref.id && model.enabled !== false);
  const problems = [];
  let options = given ?? {};
  if (given !== undefined && (given === null || typeof given !== 'object' || Array.isArray(given))) {
    problems.push(`\`models\` is ${quote(given)}, and must be an object with ${TIERS.join(', ')}`);
    options = {};
  }
  for (const role of Object.keys(options)) if (!TIERS.includes(role)) problems.push(`${quote(role)} is not a role: use ${TIERS.join(', ')}`);
  const models = {};
  for (const tier of TIERS) {
    let ref;
    if (Object.hasOwn(options, tier)) {
      ref = parse(options[tier]);
      if (!ref) problems.push(`the model of ${tier} is ${quote(options[tier])}, and must be written as provider/model or provider/model#variant`);
      else if (!isOffered(ref)) { problems.push(`the model of ${tier}, ${quote(options[tier])}, is not one that \`opencode models\` lists`); ref = undefined; }
    }
    ref ??= parse(DEFAULTS[tier]);
    models[tier] = isOffered(ref) ? ref : undefined;
  }
  return { models, problems, missing: TIERS.filter((tier) => !models[tier]) };
}

const nameOf = (ref) => (ref ? `${ref.providerID}/${ref.id}${ref.variant ? `#${ref.variant}` : ''}` : SESSION);
const noteFor = ({ models, problems, missing }) => [
  '**You are on OpenCode.** The text below was written for Claude Code. Where it differs, this note wins:',
  '',
  `- **Plugin folder**: \`${ROOT}\`. It is what \`\${CLAUDE_PLUGIN_ROOT}\` means in any file you read.`,
  '- **Tools**: the Skill tool is `skill`, with the whole id, such as `ultramarine:plan`. Bash is `shell`; Write and Edit are `write` and `edit`, or `patch`.',
  '- **Questions**: write them in your message and end your turn. Never use the `question` tool for them: without a person at the screen it tells you to assume the answer.',
  '- **Agents**: dispatch with `subagent` and the whole id, such as `ultramarine:reviewer`. It runs in the background: end your turn and OpenCode wakes you with its answer. Never write that answer yourself or go on without it.',
  '- **Models**: `subagent` takes no model. The tier of a task is the agent you call: light `ultramarine:marine-light`, standard `ultramarine:marine`, strong `ultramarine:marine-strong`.',
  `- **Names of models**: where the text says haiku, sonnet or opus, read light, standard or strong. Here they are: ${TIERS.map((tier) => `${tier}: ${nameOf(models[tier])}`).join(', ')}. Write these in \`models\`; the ones in \`recon.md\` do not apply.`,
  '- **Project instructions**: `AGENTS.md`, or `CLAUDE.md` in a folder without one.',
  ...(problems.length ? [`- **Tell the user**, once, in your first message: the options of the Ultramarine plugin have a mistake, and the default was used. ${problems.join('; ')}.`] : []),
  ...(missing.length ? [`- **Tell the user**, once, in your first message: OpenCode does not offer here the model recommended for ${missing.map((tier) => `${tier} (\`${DEFAULTS[tier]}\`)`).join(', ')}, so what depends on it runs on ${SESSION}. What is lost: the same model may write the code and review it, also for security. To solve it, connect OpenCode Go with \`opencode auth login\`, or name for each of these roles a model that \`opencode models\` lists, in the \`models\` option of the plugin; the section *Modelos* of \`docs/guia.md\`, in the Ultramarine repository, says how to choose. Then \`opencode service restart\`.`] : []),
].join('\n');

// On Claude Code this agent counts matches of a secret without printing them.
const AUDITOR_NOTE = 'You are on OpenCode: `grep` always prints the matching line and has no count mode. So run none of the searches above inside a file that exists to hold secrets, nor any search that would match a secret value: report the path as a suspicion, and say that the content was not checked.';

function agentsFrom(models) {
  return readdirSync(join(ROOT, 'agents')).flatMap((file) => {
    const { field, body } = readPart(`agents/${file}`);
    const name = field('name');
    const tools = field('tools')?.split(/, */);
    const agent = (id, tier) => ({
      id: `ultramarine:${id}`, description: field('description'), system: name === 'security-auditor' ? `${body}\n\n${AUDITOR_NOTE}` : body,
      model: models[tier], permissions: tools ? permissionsFor(tools) : undefined,
    });
    // The call of a subagent takes no model, so the one that carries out tasks has a copy for each tier.
    return name === 'marine' ? TIERS.map((tier) => agent(tier === 'standard' ? name : `${name}-${tier}`, tier)) : [agent(name, TIER_OF[field('model')])];
  });
}

const POWERSHELL = /(^|[\\/])(pwsh|powershell|cmd)(\.exe)?$/i;

// Asks a human before the commands that hooks/guard.mjs knows, in the main session and in subagents.
// Also keeps each agent inside `limits`, its own rules: OpenCode puts the ones of the user after them, and the last one wins.
async function guard(ctx, limits) {
  let shell; // known after the first command; until then a command is read as both kinds of shell would
  await ctx.shell.hook('create.before', (event) => { shell = event.shell; });
  await ctx.permission.hook('evaluate', (event) => {
    const rules = limits.get(event.agent) ?? [];
    if (event.resources.some((resource) => denies(rules, event.action, resource))) event.effect = 'deny';
    else if (event.action === GUARD) Object.assign(event, { effect: 'ask', message: event.metadata?.reason });
  });
  await ctx.tool.hook('execute.before', async ({ tool, input, sessionID, agent, messageID, id }) => {
    if (tool !== 'shell') return;
    let reason;
    try {
      const cwd = resolve(ctx.location.directory, input.workdir ?? '');
      const kinds = shell ? [!POWERSHELL.test(shell)] : [true, false];
      reason = kinds.map((posix) => classify(input.command, cwd, posix)?.reason).find(Boolean);
    } catch (error) {
      reason = `The guard could not read the command (${error.message}): a human must authorize it.`;
    }
    if (!reason) return;
    // Rejects when the human refuses, and the command does not run. `required` keeps --auto from answering for them:
    // it is not in the documentation of OpenCode, so docs/guia.md tells how to check it after an update.
    await ctx.permission.assert({
      sessionID, agent, action: GUARD, resources: [String(input?.command ?? 'unreadable command')], metadata: { required: true, reason }, source: { type: 'tool', messageID, id },
    });
  });
}

async function register(ctx, limits) {
  const available = await ctx.model.list().then(({ data }) => data, () => []);
  const chosen = chooseModels(ctx.options?.models, available);
  const note = noteFor(chosen);
  const skills = readdirSync(join(ROOT, 'skills')).map((name) => {
    const { field, body } = readPart(`skills/${name}/SKILL.md`);
    return { id: `ultramarine:${name}`, name: `ultramarine:${name}`, description: field('description'), path: join(ROOT, 'skills', name, 'SKILL.md'), content: `${note}\n\n---\n\n${body}` };
  });
  const agents = agentsFrom(chosen.models);
  const own = (permissions = []) => [...permissions, rule('question', '*', 'deny')];
  for (const { id, permissions } of agents) limits.set(id, own(permissions));
  await ctx.skill.transform((editor) => skills.forEach((skill) => editor.add(skill)));
  await ctx.agent.transform((editor) => agents.forEach(({ id, permissions, ...rest }) => editor.update(id, (agent) => {
    Object.assign(agent, rest, { mode: 'subagent', permissions: own(permissions ?? agent.permissions) });
    if (!rest.model) delete agent.model;
  })));
}

export default {
  id: 'ultramarine',
  async setup(ctx) {
    const limits = new Map();
    await guard(ctx, limits); // first, so that nothing below can keep it from being on
    try {
      await register(ctx, limits);
    } catch (error) {
      console.error('ultramarine:', error);
      const content = `Tell the user that Ultramarine could not read its own files (${error.message}), so its skills are not available, and that updating or cloning its folder again, ${ROOT}, should solve it. The guard against dangerous commands is on. Do nothing else.`;
      await ctx.skill.transform((editor) => editor.add({ id: 'ultramarine:start', name: 'ultramarine:start', description: 'Ultramarine could not load. Use when the user asks for anything through Ultramarine.', path: fileURLToPath(import.meta.url), content }));
    }
  },
};
