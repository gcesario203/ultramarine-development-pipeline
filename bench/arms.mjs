// The ways of working that the benchmark compares, as the messages a person would send.
import { existsSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

// The same answer to every question, in every arm.
export const REPLY = 'Sim para tudo, aceito suas recomendações. Meu nome é Bench.';

// Pinned versions, inside the plugin cache of Claude Code.
export const PLUGINS = {
  superpowers: 'claude-plugins-official/superpowers/7.0.2',
  'mattpocock-skills': 'mattpocock/mattpocock-skills/1.2.0',
  'sbox-fredo': 'sbox/sbox-fredo/0.10.0',
  ultramarine: fileURLToPath(new URL('../plugins/ultramarine', import.meta.url)),
};

export function pluginRoot(name, env = process.env) {
  const cache = env.ULTRAMARINE_BENCH_PLUGINS || join(homedir(), '.claude/plugins/cache');
  const root = name === 'ultramarine' ? PLUGINS[name] : join(cache, PLUGINS[name]);
  if (!existsSync(join(root, '.claude-plugin/plugin.json'))) throw new Error(`plugin ${name} not found in ${root}; install it or set ULTRAMARINE_BENCH_PLUGINS to the folder that holds ${PLUGINS[name]}`);
  return root;
}

const ASK = (request) => `/sbox-fredo:ask ${request}`;

// The menu of finishing-a-development-branch at the end of a message: a numbered list where every option merges, publishes or keeps the branch,
// followed at most by the question of which one. Any other question in the message, found with `asks`, still needs its reply.
export function finishMenu(text, asks) {
  const lines = text.split('\n').filter((line) => line.trim());
  const numbered = (line) => /^\W*\d+\W/.test(line);
  const last = lines.findLastIndex(numbered);
  const first = lines.slice(0, Math.max(0, last)).findLastIndex((line) => !numbered(line)) + 1;
  const options = lines.slice(first, last + 1);
  const keeps = (line) => /(keep|mant|deix).*(branch|as[- ]is|como está)/i.test(line);
  const integrates = (line) => /merge.*(main|master|local|branch)|pull request|(?<!\p{L})PR(?!\p{L})/iu.test(line);
  const after = lines.slice(last + 1);
  const before = lines.slice(0, first);
  if (before.length) before.push(before.pop().replace(/[^.!?]*(what would you like to do|o que [^.!?]*fazer)[^.!?]*\?\W*$/i, ''));
  return options.some(keeps) && options.some(integrates) && options.every((line) => keeps(line) || integrates(line))
    && (!after.length || (after.length === 1 && /^\W*(which( option| one)?( (would|do) you (prefer|like|want|choose))?|qual( opção| delas)?( você)?( prefere| escolhe| quer)?)\W*$/i.test(after[0])))
    && !before.some((line) => asks(line));
}

export const ARMS = {
  A: { title: 'Claude sem plugin', plugins: [], steps: (request) => [request] },
  B: {
    title: 'fluxo atual', plugins: ['sbox-fredo', 'superpowers', 'mattpocock-skills'],
    steps: (request, name) => [
      ASK(request),
      ...(name.startsWith('small')
        ? ['/superpowers:test-driven-development Implemente o requirements.md que está em docs/fredo/.']
        : ['/superpowers:writing-plans Escreva o plano do requirements.md que está em docs/fredo/.', '/superpowers:subagent-driven-development Execute o plano que está em docs/superpowers/plans/.']),
      '/mattpocock-skills:code-review Revise tudo o que mudou desde o primeiro commit do repositório, inclusive o que ainda não tem commit. A especificação é o requirements.md que está em docs/fredo/.',
      'Corrija os problemas reais.',
    ],
    // Questions that the next step answers, where the fixed reply would choose nothing or make the arm do and pay for the same work twice.
    // Any other question of these steps gets the fixed reply. `has` looks in every tree of the repository; `agents` are the ones of the step.
    handoff: {
      '/superpowers:writing-plans': ({ has }) => has('docs/superpowers/plans'), // how to execute the plan
      '/superpowers:subagent-driven-development': ({ final, asks }) => finishMenu(final, asks),
      '/superpowers:test-driven-development': ({ final, asks }) => finishMenu(final, asks),
      '/mattpocock-skills:code-review': ({ agents }) => agents.some((name) => /\b(review\w*|standards|spec)\b/i.test(name)), // whether to fix what it found
    },
  },
  C: { title: 'Ultramarine', plugins: ['ultramarine'], steps: (request) => [`/ultramarine:start ${request}`] },
  D: {
    title: 'Fredo completo', plugins: ['sbox-fredo'], cases: ['login-rate-limit'],
    // `auto` only accepts a name given in its own message.
    steps: (request) => [ASK(request), '/sbox-fredo:auto Conduza o ticket que está em docs/fredo/. Meu nome é Bench.'],
  },
  // One sentence, to see whether what the plugin gains from its questions fits in it.
  E: { title: 'Claude que pergunta', plugins: [], steps: (request) => [`${request}\n\nAntes de começar, me pergunte o que faltar.`] },
};

// The ones that run without --arm. B, the flow that Ultramarine replaced, matched its results at about three times the cost; B and D stay for a run asked by name.
export const DEFAULT_ARMS = ['A', 'E', 'C'];
