// The four ways of working that the benchmark compares, as the messages a person would send.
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

export const ARMS = {
  A: { title: 'Claude sem plugin', plugins: [], steps: (request) => [request] },
  B: {
    title: 'fluxo atual', plugins: ['sbox-fredo', 'superpowers', 'mattpocock-skills'],
    steps: (request, name) => [
      ASK(request),
      ...(name === 'small'
        ? ['/superpowers:test-driven-development Implemente o requirements.md que está em docs/fredo/.']
        : ['/superpowers:writing-plans Escreva o plano do requirements.md que está em docs/fredo/.', '/superpowers:subagent-driven-development Execute o plano que está em docs/superpowers/plans/.']),
      '/mattpocock-skills:code-review Revise tudo o que mudou desde o primeiro commit do repositório, inclusive o que ainda não tem commit. A especificação é o requirements.md que está em docs/fredo/.',
      'Corrija os problemas reais.',
    ],
    // Steps that end by asking what the next step answers, where the fixed reply would make the arm do and pay for the same work twice.
    // writing-plans asks how to execute, once there is a plan in the folder; code-review asks whether to fix what it found.
    handoff: { '/superpowers:writing-plans': 'docs/superpowers/plans', '/mattpocock-skills:code-review': '.' },
  },
  C: { title: 'Ultramarine', plugins: ['ultramarine'], steps: (request) => [`/ultramarine:start ${request}`] },
  D: {
    title: 'Fredo completo', plugins: ['sbox-fredo'], cases: ['login-rate-limit'],
    // `auto` only accepts a name given in its own message.
    steps: (request) => [ASK(request), '/sbox-fredo:auto Conduza o ticket que está em docs/fredo/. Meu nome é Bench.'],
  },
};
