// Usage: node bench/report.mjs <results.jsonl> [<more.jsonl> ...]   prints a Markdown report
import { readFileSync, realpathSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { ARMS } from './arms.mjs';

const HISTORY = JSON.parse(readFileSync(new URL('./fredo-history.json', import.meta.url), 'utf8'));

function median(values) {
  const sorted = [...values].sort((a, b) => a - b);
  const middle = sorted.length / 2;
  return sorted.length % 2 ? sorted[Math.floor(middle)] : (sorted[middle - 1] + sorted[middle]) / 2;
}
const plain = (value) => String(Math.round(value * 10) / 10);
// Median, then every value in the order of the runs.
function cell(values, show = plain, unit = '') {
  if (!values.length) return '—';
  return `${show(median(values))}${unit}${values.length > 1 ? ` (${values.map(show).join(', ')})` : ''}`;
}
const count = (names) => [...names.reduce((seen, name) => seen.set(name, (seen.get(name) ?? 0) + 1), new Map())].map(([name, times]) => (times > 1 ? `${name} ×${times}` : name));
const unique = (values) => [...new Set(values)];

const REASONS = { budget: 'por orçamento', time: 'por tempo', stalled: 'por parar perguntando', 'no change': 'por não mudar código', error: 'por erro', 'not started': 'sem começar' };
// Why the runs outside the median are outside, and what they cost.
const left = (runs) => Object.entries(REASONS).flatMap(([reason, title]) => {
  const group = runs.filter((one) => one.status !== 'complete' && (one.reason ?? 'error') === reason);
  if (!group.length) return [];
  const known = group.reduce((sum, { costUsd }) => sum + (costUsd ?? 0), 0);
  const cost = group.every(({ costUsd }) => costUsd === null) ? 'custo desconhecido' : `${group.some(({ costIsPartial }) => costIsPartial) ? 'pelo menos ' : ''}US$ ${known.toFixed(2)}`;
  return `${group.length} ${title} (${cost})`;
}).join('; ') || 'nenhuma';

const COLUMNS = {
  'Testes escondidos': (runs) => cell(runs.map(({ score }) => score.passed), plain, `/${runs[0]?.score.total}`),
  'Testes que o repositório já tinha': (runs) => cell(runs.map(({ visible }) => visible?.passed ?? 0), plain, `/${runs[0]?.visible?.total}`),
  'Tokens (mil)': (runs) => cell(runs.map(({ tokens }) => tokens / 1000), (value) => String(Math.round(value))),
  'Entrada / saída / leitura / escrita de cache (mil)': (runs) => ['input', 'output', 'cacheRead', 'cacheWrite'].map((part) => plain(median(runs.map(({ tokenParts }) => tokenParts[part] / 1000)))).join(' / '),
  'US$': (runs) => cell(runs.map(({ costUsd }) => costUsd), (value) => value.toFixed(2)),
  Minutos: (runs) => cell(runs.map(({ seconds }) => seconds / 60)),
  'Ciclos de revisão': (runs) => cell(runs.map(({ reviewRounds }) => reviewRounds)),
  'Mensagens humanas após o pedido': (runs) => cell(runs.map(({ humanMessages }) => humanMessages)),
  'Paradas para perguntar': (runs) => cell(runs.map(({ questions }) => questions)),
  'Palavras de artefato': (runs) => cell(runs.map(({ artifactWords }) => artifactWords)),
  'Permissões negadas': (runs) => cell(runs.map(({ denials }) => denials.length)),
};

export function report(results) {
  const id = ({ arm, case: name, run }) => `${arm} ${name} ${run}`;
  const lines = [`| Caso | Braço | Completas | Fora da mediana | ${Object.keys(COLUMNS).join(' | ')} |`, `|${'---|'.repeat(4 + Object.keys(COLUMNS).length)}`];
  for (const name of unique(results.map((one) => one.case)))
    for (const arm of Object.keys(ARMS)) {
      const all = results.filter((one) => one.case === name && one.arm === arm);
      const runs = all.filter(({ status }) => status === 'complete');
      if (all.length) lines.push(`| ${name} | ${arm} | ${runs.length}/${all.length} | ${left(all)} | ${Object.values(COLUMNS).map((show) => (runs.length ? show(runs) : '—')).join(' | ')} |`);
    }
  const section = (title, items) => { if (items.length) lines.push('', `**${title}**`, '', ...items.map((item) => `- ${item}`)); };

  if (results.some((one) => one.case === 'payout-timeout')) lines.push('', 'Atenção: `payout-timeout` trata do mesmo assunto que o guia de integrações do Ultramarine (escrita sem idempotência e resposta perdida). O resultado desse caso tende a favorecer o braço C.');
  section('Execuções incompletas, fora das medianas', results.filter(({ status }) => status !== 'complete')
    .map((one) => `${id(one)}: ${one.detail}; custo ${one.costUsd === null ? 'desconhecido' : `${one.costIsPartial ? 'de pelo menos ' : ''}US$ ${one.costUsd.toFixed(2)}`}${one.score ? `; testes escondidos no ponto em que parou: ${one.score.passed}/${one.score.total}` : ''}`));
  const done = results.filter(({ score }) => score);
  section('Nota 0 porque o módulo não carregou', done.filter(({ score }) => !score.loaded).map(id));
  section('Testes escondidos que falharam', done.filter(({ status, score }) => status === 'complete' && score.loaded && score.passed < score.total)
    .map((one) => `${id(one)}: ${Object.entries(one.score.tests ?? {}).filter(([, ok]) => !ok).map(([test]) => test).join('; ')}`));
  section('Testes escondidos que já passam no repositório sem mudança', unique(done.filter(({ baseline }) => baseline).map((one) => `${one.case}: ${one.baseline.passed}/${one.baseline.total}`)));
  section('Ainda perguntava depois de 6 respostas na mesma etapa', done.filter(({ steps }) => steps.some(({ stillAsking }) => stillAsking)).map(id));
  section('A sessão passou pela pasta deste repositório: conferir se leu os testes escondidos', done.filter(({ sawCheckout }) => sawCheckout).map(id));
  section('O que contou como revisão', done.filter(({ reviewNames }) => reviewNames.length).map((one) => `${id(one)}: ${count(one.reviewNames).join('; ')}`));
  section('Permissões negadas', done.filter(({ denials }) => denials.length).map((one) => `${id(one)}: ${count(one.denials.map(({ tool }) => tool)).join('; ')}`));
  section('Árvore avaliada fora do diretório principal', done.filter(({ tree }) => tree && !tree.chosen.main)
    .map((one) => `${id(one)}: ${one.tree.chosen.branch}`));
  section('Versões', unique(results.map((one) => [`modelo da sessão principal: ${one.model}`, one.cliVersion, ...Object.entries(one.plugins ?? {}).map(([plugin, version]) => `${plugin} ${version}`)].filter(Boolean).join('; '))));
  lines.push('', '**Como ler**', '',
    '- Cada célula traz a mediana das execuções completas e, entre parênteses, cada valor.',
    '- Tokens somam entrada, saída, leitura e escrita de cache, com os subagentes. Custo e tokens valem para a sessão inteira.',
    '- Palavras de artefato: arquivos .md, .markdown e .txt que não existiam no primeiro commit, fora de pastas de teste, em qualquer diretório de trabalho do repositório. Arquivo apagado pelo próprio fluxo não entra.',
    '- Ciclos de revisão: chamadas de skill ou de agente com review, challenge, conform, guard ou egm no nome. Várias seguidas, sem edição, outro agente ou mensagem da pessoa entre elas, são um ciclo só. O comando que a pessoa digita não conta, só os agentes que ele dispara.',
    '- Fora da mediana: execuções que acabaram sem terminar o trabalho. Compare a mediana só depois de olhar quantas são e o que custaram.',
    '- Testes que o repositório já tinha: na versão original, mesmo que o fluxo os tenha mudado. Não entram na nota.',
    '- O tempo não inclui o que uma pessoa levaria para ler e responder.',
    '', `**Histórico do Fredo (braço D), contagem parcial de ${HISTORY.date}**`, '',
    `- ${HISTORY.tickets} tickets reais, de outros tamanhos: serve de contexto, não de comparação direta.`,
    `- ${HISTORY.stoppedAtRequirements} pararam no requirements.md; ${HISTORY.sizedLarge} foram classificados como grandes e ${HISTORY.sizedSmall} como pequenos.`,
    `- Vereditos negativos: challenge, ${HISTORY.challengeNegativeVerdicts} em ${HISTORY.challengeTickets} tickets; conform, ${HISTORY.conformNegativeVerdicts}.`,
    `- Mediana de cerca de ${HISTORY.medianArtifactWordsPerLargeTicket.toLocaleString('pt-BR')} palavras de artefato por ticket grande.`);
  return lines.join('\n');
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const files = process.argv.slice(2);
  if (!files.length) {
    console.error('usage: node bench/report.mjs <results.jsonl> [<more.jsonl> ...]');
    process.exit(2);
  }
  console.log(report(files.flatMap((file) => readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line)))));
}
