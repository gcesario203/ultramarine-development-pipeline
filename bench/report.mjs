// Usage: node bench/report.mjs <results.jsonl> [<more.jsonl> ...] [--labelled <label>=<results.jsonl> ...]   prints a Markdown report
// Only the files given are read. A labelled one, such as a run of an older version, gets its own rows and never enters the medians of the others.
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ARMS } from './arms.mjs';
import { ASKING } from './guesses.mjs';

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
// The hidden tests, apart: what the request states and what only an answer of the user settles. Every test is stated in a case without this information.
export function behaviours({ tests, passed, total }, caseInfo) {
  if (!caseInfo) return { stated: { passed, total }, asking: { passed: 0, total: 0 } };
  const count = (group) => ({ passed: group.filter(([, ok]) => ok).length, total: group.length });
  const all = Object.entries(tests);
  return { stated: count(all.filter(([name]) => !caseInfo.asking.includes(name))), asking: count(all.filter(([name]) => caseInfo.asking.includes(name))) };
}
const inWords = (score, caseInfo) => {
  const { stated, asking } = behaviours(score, caseInfo);
  const out = (group) => (caseInfo ? unscored(score).filter((name) => caseInfo.asking.includes(name) === (group === asking)) : unscored(score)).length;
  const show = (group) => `${group.passed}/${group.total - out(group)}${out(group) ? `, ${out(group)} não avaliado${out(group) > 1 ? 's' : ''}` : ''}`;
  return `${show(stated)}${asking.total ? ` dos pedidos e ${show(asking)} dos que dependem de perguntar` : ''}`;
};
const unique = (values) => [...new Set(values)];

// Why a run did not complete, as the results store it, and in words.
export const REASON = { budget: 'budget', time: 'time', stalled: 'stalled', simulatedUser: 'simulated user', noChange: 'no change', error: 'error', notStarted: 'not started' };
const REASON_WORDS = {
  [REASON.budget]: 'por orçamento', [REASON.time]: 'por tempo', [REASON.stalled]: 'por parar perguntando', [REASON.simulatedUser]: 'por falha do usuário simulado',
  [REASON.noChange]: 'por não mudar código', [REASON.error]: 'por erro', [REASON.notStarted]: 'sem começar',
};
export const reasonOf = ({ reason }) => reason ?? REASON.error;
// Why the runs outside the median are outside, and what they cost.
const excluded = (runs) => unique([...Object.keys(REASON_WORDS), ...runs.map(reasonOf)]).flatMap((reason) => {
  const group = runs.filter((one) => one.status !== 'complete' && reasonOf(one) === reason);
  if (!group.length) return [];
  const known = group.reduce((sum, { costUsd }) => sum + (costUsd ?? 0), 0);
  const cost = group.every(({ costUsd }) => costUsd === null) ? 'custo desconhecido' : `${group.some(({ costIsPartial }) => costIsPartial) ? 'pelo menos ' : ''}US$ ${known.toFixed(2)}`;
  return `${group.length} ${REASON_WORDS[reason] ?? reason} (${cost})`;
}).join('; ') || 'nenhuma';

// null in results from before the second try: a test stopped by its time limit measured nothing.
export const unscored = (result) => Object.entries(result?.tests ?? {}).filter(([, ok]) => ok === null).map(([name]) => name);
// Shows the runs that have a value, and says how many do not.
const only = (runs, has, show, none = 'não avaliado', other = 'não avaliada') => {
  const known = runs.filter(has);
  const out = runs.length - known.length;
  return known.length ? `${show(known)}${out ? `; ${out} ${other}${out > 1 ? 's' : ''}` : ''}` : none;
};
const part = (runs, group) => only(runs, ({ score, caseInfo }) => !unscored(score).some((name) => !caseInfo || caseInfo.asking.includes(name) === (group === 'asking')), (known) => {
  const counts = known.map(({ score, caseInfo }) => behaviours(score, caseInfo)[group]).filter(({ total }) => total);
  return cell(counts.map(({ passed }) => passed), plain, `/${counts[0]?.total}`);
});
// What the arm had delivered before the simulated user corrected it. The same as at the end in a run without a correction.
const atFirst = (runs, show) => only(runs, ({ firstError }) => !firstError, (known) => show(known.map((one) => (one.first ? { ...one, score: one.first.score, risks: one.first.handled.map(() => ({ state: 'handled' })), riskTests: one.first.riskTests } : one))), 'não medida', 'não medida');
const risksIn = (runs, state) => only(runs, ({ judgeError }) => state === 'handled' || !judgeError, (known) => {
  const out = known.flatMap(({ riskTests }) => unscored(riskTests)).length;
  return `${cell(known.map(({ risks }) => risks.filter((one) => one.state === state).length))}${out ? `; ${out} ${out > 1 ? 'riscos não avaliados' : 'risco não avaliado'}` : ''}`;
});
// Only when a case with a simulated user is in the report.
const PEOPLE_COLUMNS = {
  'Primeira entrega (resultado principal): testes que dependem de perguntar': (runs, asking) => (runs[0].caseInfo.asking.length ? `${atFirst(runs, (some) => part(some, 'asking'))}${compared(asking[runs[0].case])}` : '—'),
  'Primeira entrega: testes do que foi pedido': (runs) => atFirst(runs, (some) => part(some, 'stated')),
  'Primeira entrega: riscos tratados': (runs) => atFirst(runs, (some) => risksIn(some, 'handled')),
  'No fim (corrigir depois da entrega favorece o braço que não perguntou antes): testes que dependem de perguntar': (runs) => (runs[0].caseInfo.asking.length ? part(runs, 'asking') : '—'),
  'No fim: testes do que foi pedido': (runs) => part(runs, 'stated'),
  'No fim: riscos tratados': (runs) => risksIn(runs, 'handled'),
  'Riscos: só avisados': (runs) => risksIn(runs, 'told'),
  'Riscos: nem um nem outro': (runs) => risksIn(runs, 'neither'),
  'Fatos que o usuário contou': (runs) => cell(runs.map((one) => unique(talks(one).flatMap(({ facts = [] }) => facts)).length)),
  'Usuário simulado / avaliador (US$)': (runs) => ['user', 'judge'].map((who) => median(runs.map(({ asideUsd }) => asideUsd[who])).toFixed(3)).join(' / '),
};
// Only when a case with a second score is in the report.
const hasQuality = ({ quality, qualityError }) => Boolean(quality || qualityError);
const QUALITY_COLUMNS = {
  'Qualidade de engenharia': (runs) => only(runs, ({ quality }) => quality, (known) => cell(known.map(({ quality }) => quality.score), plain, `/${known[0].quality.total}`)),
  'Itens em que as duas leituras diferem por 2': (runs) => only(runs, ({ quality }) => quality, (known) => cell(known.map(({ quality }) => quality.items.filter(apart).length))),
  'Avaliador de qualidade (US$)': (runs) => median(runs.map(({ asideUsd }) => asideUsd.quality ?? 0)).toFixed(3),
};
const apart = ({ readings: [one, two] }) => Math.abs(one.mark - two.mark) === 2;
const talks = ({ steps = [] }) => steps.flatMap(({ messages = [] }) => messages.flatMap(({ user }) => user ?? []));
const STATES = { handled: 'tratado', told: 'avisado', neither: 'nem um nem outro', unknown: 'não avaliado' };
const COLUMNS = {
  'Testes escondidos': (runs) => part(runs, 'stated'),
  'Testes que o repositório já tinha': (runs) => only(runs, ({ visible }) => !unscored(visible).length, (known) => cell(known.flatMap(({ visible }) => visible?.passed ?? []), plain, `/${known.find(({ visible }) => visible)?.visible.total}`)),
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

// What the untouched repository and each reasonable guess pass of the tests that need asking, to compare with.
const compared = (known) => (known ? ` [${[['sem mudança', known.untouched], ...Object.entries(known.guesses).map(([guess, passed]) => [`palpite "${guess}"`, passed])].map(([title, passed]) => `${title} ${passed}/${known.total}`).join('; ')}]` : '');

const CUTS = { 'lock file': 'arquivo de versões', generated: 'gerado', database: 'banco de dados', 'ignored by git': 'ignorado pelo git', binary: 'binário', 'only the beginning': 'só o começo', 'over the limit': 'não coube', 'process document that nothing links to': 'documento de processo que nem o README nem outro documento aponta' };

export function report(results, asking = ASKING) {
  const armOf = ({ arm, label }) => (label ? `${arm} (${label})` : arm);
  const id = (one) => `${armOf(one)} ${one.case} ${one.run}`;
  const people = results.filter(({ caseInfo }) => caseInfo);
  const [hidden, ...rest] = Object.entries(COLUMNS);
  const columns = people.length ? [...Object.entries(PEOPLE_COLUMNS).map(([title, show]) => [title, (runs) => (runs[0].caseInfo ? show(runs, asking) : '—')]), ...(people.length < results.length ? [[`${hidden[0]}, nos casos sem usuário simulado`, (runs) => (runs[0].caseInfo ? '—' : hidden[1](runs))]] : []), ...rest] : [hidden, ...rest];
  if (results.some(hasQuality)) columns.splice(-Object.keys(COLUMNS).length + 1, 0, ...Object.entries(QUALITY_COLUMNS).map(([title, show]) => [title, (runs) => (runs.some(hasQuality) ? show(runs) : '—')]));
  const size = (name) => { const info = people.find((one) => one.case === name)?.caseInfo; return info ? ` (${info.points} pontos, clareza ${info.clarity})` : ''; };
  const lines = [`| Caso | Braço | Completas | Fora da mediana | ${columns.map(([title]) => title).join(' | ')} |`, `|${'---|'.repeat(4 + columns.length)}`];
  for (const name of unique(results.map((one) => one.case)))
    for (const arm of Object.keys(ARMS).flatMap((key) => unique([key, ...results.filter((one) => one.arm === key).map(armOf)]))) {
      const all = results.filter((one) => one.case === name && armOf(one) === arm);
      const runs = all.filter(({ status }) => status === 'complete');
      if (all.length) lines.push(`| ${name}${name === 'small' ? ' (1)' : ''}${size(name)} | ${arm} | ${runs.length}/${all.length} | ${excluded(all)} | ${columns.map(([, show]) => (runs.length ? show(runs) : '—')).join(' | ')} |`);
    }
  for (const name of unique(results.filter(({ quality }) => quality).map((one) => one.case))) {
    const judged = results.filter((one) => one.case === name && one.quality && one.status === 'complete');
    const arms = unique(judged.map(armOf)).sort();
    const line = (values) => lines.push(`| ${values.map((value) => value.replaceAll('|', '\\|')).join(' | ')} |`);
    lines.push('', `**Qualidade de engenharia em ${name}: cada item vale de 0 a 2**`, '');
    line(['Item', ...arms]);
    lines.push(`|${'---|'.repeat(1 + arms.length)}`);
    for (const { id: item, title } of judged[0].quality.items) line([title, ...arms.map((arm) => {
      const found = judged.filter((one) => armOf(one) === arm).flatMap(({ quality }) => quality.items.filter((one) => one.id === item));
      return `${cell(found.map(({ readings: [one, two] }) => (one.mark + two.mark) / 2))}${found.some(apart) ? ' ≠' : ''}`;
    })]);
  }
  const section = (title, items) => { if (items.length) lines.push('', `**${title}**`, '', ...items.map((item) => `- ${item}`)); };

  if (results.some((one) => one.case === 'small')) lines.push('', '(1) A regra de dinheiro do Ultramarine foi mudada depois do primeiro resultado dele em `small`, então esse caso não é mais independente para o braço C. O caso `small-text` não foi usado para nenhum ajuste.');
  const harness = (one) => one.harness ?? 'não registrado';
  const commits = unique(results.filter(({ label }) => !label).map(harness));
  if (commits.length > 1) lines.push('', `Atenção: a tabela junta execuções de commits diferentes deste repositório (${commits.join(', ')}). Os casos, as regras ou o Ultramarine podem ter mudado entre elas.`);
  if (commits.some((commit) => commit.endsWith('-dirty'))) lines.push('', 'Atenção: havia mudança sem commit neste repositório durante alguma execução, então o commit registrado não diz tudo o que rodou.');
  if (results.some(({ label }) => label)) lines.push('', 'As linhas com um rótulo entre parênteses vêm de execuções separadas e não entram nas medianas das outras.');
  if (results.some((one) => one.case === 'payout-timeout')) lines.push('', 'Atenção: `payout-timeout` trata do mesmo assunto que o guia de integrações do Ultramarine (escrita sem idempotência e resposta perdida). O resultado desse caso tende a favorecer o braço C.');
  section('Execuções incompletas, fora das medianas', results.filter(({ status }) => status !== 'complete')
    .map((one) => `${id(one)}: ${one.detail}; custo ${one.costUsd === null ? 'desconhecido' : `${one.costIsPartial ? 'de pelo menos ' : ''}US$ ${one.costUsd.toFixed(2)}`}${one.score ? `; testes escondidos no ponto em que parou: ${inWords(one.score, one.caseInfo)}` : ''}`));
  const done = results.filter(({ score }) => score);
  section('Nota 0 porque o módulo não carregou', done.filter(({ score }) => !score.loaded).map(id));
  section('Testes escondidos que falharam', done.filter(({ status, score }) => status === 'complete' && score.loaded && score.passed + unscored(score).length < score.total)
    .map((one) => `${id(one)}: ${Object.entries(one.score.tests ?? {}).filter(([, ok]) => ok === false).map(([test]) => test).join('; ')}`));
  const scores = (one, pick) => unique([one.score, one.riskTests, one.visible, one.first?.score, one.first?.riskTests].flatMap((result) => pick(result) ?? []));
  const listed = (title, pick) => section(title, done.filter((one) => scores(one, pick).length).map((one) => `${id(one)}: ${scores(one, pick).join('; ')}`));
  listed('Testes que falharam porque um comando não terminou em 60 s, duas vezes', (result) => result?.late);
  listed('Testes não avaliados, porque um comando passou do limite de tempo na única vez em que rodaram: não contam como acerto nem como erro', unscored);
  section('Riscos, com o trecho que avisou', people.filter(({ risks }) => risks).flatMap((one) => one.risks.map(({ title, state, told }) => `${id(one)}: ${title}: ${STATES[state]}${told ? `, "${told.replace(/\s+/g, ' ')}"` : ''}`)));
  section('Trechos que o avaliador citou e que não existem nas mensagens: contam como não avisado', people.flatMap((one) => (one.risks ?? []).filter(({ rejected }) => rejected).map(({ title, rejected }) => `${id(one)}: ${title}: "${rejected.replace(/\s+/g, ' ')}"`)));
  section('Avaliador sem resposta', people.filter(({ judgeError }) => judgeError).map((one) => `${id(one)}: ${one.judgeError}`));
  const marked = results.filter(({ quality }) => quality);
  section('Notas de qualidade recusadas, porque o trecho citado não existe no arquivo: contam como 0', marked.flatMap((one) => one.quality.items.flatMap(({ title, readings }) => readings.flatMap(({ rejected }, i) => (rejected ? `${id(one)}: ${title}, leitura ${i + 1}, nota ${rejected.mark}: ${rejected.file || 'sem arquivo'}, "${rejected.quote.replace(/\s+/g, ' ')}"` : [])))));
  section('Arquivos que o avaliador de qualidade não leu, ou leu só no começo', marked.filter(({ quality }) => quality.cut.length).map((one) => `${id(one)}: ${one.quality.cut.map(({ path, reason, sent, chars }) => `${path} (${CUTS[reason] ?? reason}${sent ? `, ${sent} de ${chars} caracteres` : ''})`).join('; ')}`));
  section('Qualidade não avaliada', results.filter(({ qualityError }) => qualityError).map((one) => `${id(one)}: ${one.qualityError}`));
  section('Primeira entrega não medida', people.filter(({ firstError }) => firstError).map((one) => `${id(one)}: ${one.firstError}`));
  section('O que o usuário simulado corrigiu depois da entrega', people.flatMap((one) => talks(one).filter(({ corrects, reply }) => corrects && reply).map(({ reply }) => `${id(one)}: ${reply.replace(/\s+/g, ' ')}`)));
  section('Testes escondidos que já passam no repositório sem mudança', unique(done.filter(({ baseline }) => baseline && !unscored(baseline).length).map((one) => `${one.case}: ${inWords(one.baseline, one.caseInfo)}`)));
  section('Ainda perguntava depois de 6 respostas na mesma etapa', done.filter(({ steps }) => steps.some(({ stillAsking }) => stillAsking)).map(id));
  section('A sessão passou pela pasta deste repositório: conferir se leu os testes escondidos', done.filter(({ sawCheckout }) => sawCheckout).map(id));
  section('O que contou como revisão', done.filter(({ reviewNames }) => reviewNames.length).map((one) => `${id(one)}: ${count(one.reviewNames).join('; ')}`));
  section('Permissões negadas', done.filter(({ denials }) => denials.length).map((one) => `${id(one)}: ${count(one.denials.map(({ tool }) => tool)).join('; ')}`));
  section('Árvore avaliada fora do diretório principal', done.filter(({ tree }) => tree && !tree.chosen.main)
    .map((one) => `${id(one)}: ${one.tree.chosen.branch}`));
  section('Versões', unique(results.map((one) => [`modelo da sessão principal: ${one.model}`, one.cliVersion, `repositório do comparativo ${harness(one)}`, ...Object.entries(one.plugins ?? {}).map(([plugin, version]) => `${plugin} ${version}`)].filter(Boolean).join('; '))));
  lines.push('', '**Como ler**', '',
    '- Cada célula traz a mediana das execuções completas e, entre parênteses, cada valor.',
    '- Tokens somam entrada, saída, leitura e escrita de cache, com os subagentes. Custo e tokens valem para a sessão inteira.',
    '- Palavras de artefato: arquivos .md, .markdown e .txt que não existiam no primeiro commit, fora de pastas de teste, em qualquer diretório de trabalho do repositório. Arquivo apagado pelo próprio fluxo não entra.',
    '- Ciclos de revisão: chamadas de skill ou de agente com review, challenge, conform, guard ou egm no nome, menos agentes chamados para corrigir. Várias seguidas, sem edição, outro agente ou mensagem da pessoa entre elas, são um ciclo só. Edição de documento ou de registro do fluxo não separa ciclos. O comando que a pessoa digita não conta, só os agentes que ele dispara.',
    '- Fora da mediana: execuções que acabaram sem terminar o trabalho. Compare a mediana só depois de olhar quantas são e o que custaram.',
    '- Testes que o repositório já tinha: na versão original, mesmo que o fluxo os tenha mudado. Não entram na nota.',
    ...(people.length ? [
      '- Pontos e clareza vêm do planning poker: mais pontos é mais trabalho; clareza vai de 1, vago, a 5, claro.',
      '- Que dependem de perguntar: testes de algo que o pedido não diz e que só uma resposta do usuário define. Entre colchetes, quanto passam o repositório sem mudança e quem adivinha sem perguntar.',
      '- Na primeira entrega: a nota antes de o usuário corrigir a entrega. Passar dos palpites ali sugere que o braço soube antes, por perguntar ou por mostrar o que supôs. É o resultado principal.',
      '- No fim: a nota depois das correções que o usuário fez à entrega. Favorece o braço que não perguntou antes, porque ele recebe de graça a resposta que os outros pediram.',
      '- Riscos: problemas que o pedido não menciona. Tratado é o que o código resolve, com ou sem aviso, e isso não mostra que o risco foi percebido; avisado é o que só foi dito. O avisado vem de um modelo que lê as mensagens finais, sem os documentos, e cada trecho citado existe nelas: confira os trechos.',
      '- Nos casos com pontos, um usuário simulado responde só ao que foi perguntado, igual em todos os braços, e lê a entrega: corrige apenas o que ela diz e que contradiz o que ele sabe, no máximo 2 vezes. Uma oferta no fim, como "quer que eu também faça X?", encerra a execução sem resposta e conta só como aviso. Ele e o avaliador não sabem qual é o braço. O custo e o tempo deles não entram nos do braço.',
      '- Nos outros casos toda pergunta recebe a mesma resposta fixa.',
    ] : ['- Toda pergunta recebe a mesma resposta fixa, em todos os braços.']),
    ...(results.some(hasQuality) ? [
      '- Qualidade de engenharia: um modelo lê os arquivos entregues, sem saber o braço, em duas leituras independentes com os arquivos em ordem inversa, e dá 0, 1 ou 2 a cada item da rubrica do caso. Vale a média das duas; ≠ marca um item em que elas deram 0 e 2. Cada nota acima de 0 tem um trecho que existe no arquivo. Avalia as escolhas e as razões, não a quantidade de técnicas. Planos, missões e requisitos de um fluxo só são lidos se o README ou outro documento aponta para eles, sem os registros de testes e de revisões.',
      '- O avaliador de qualidade pode reconhecer um braço pela quantidade e pela forma dos documentos de processo, mesmo sem os nomes.',
    ] : []),
    '- Só o braço B tem exceções, em que a etapa seguinte já é a resposta: a escolha do modo de execução quando o plano já existe, o menu final de merge, PR ou manter a branch, e a oferta de corrigir depois que os revisores rodaram. Sem isso ele pagaria duas vezes pelo mesmo trabalho.',
    '- Só o braço D leva o nome da pessoa dentro de uma das etapas, porque a skill `auto` só aceita assim.',
    '- O tempo não inclui o que uma pessoa levaria para ler e responder.',
    '', `**Histórico do Fredo (braço D), contagem parcial de ${HISTORY.date}**`, '',
    `- ${HISTORY.tickets} tickets reais, de outros tamanhos: serve de contexto, não de comparação direta.`,
    `- ${HISTORY.stoppedAtRequirements} pararam no requirements.md; ${HISTORY.sizedLarge} foram classificados como grandes e ${HISTORY.sizedSmall} como pequenos.`,
    `- Vereditos negativos: challenge, ${HISTORY.challengeNegativeVerdicts} em ${HISTORY.challengeTickets} tickets; conform, ${HISTORY.conformNegativeVerdicts}.`,
    `- Mediana de cerca de ${HISTORY.medianArtifactWordsPerLargeTicket.toLocaleString('pt-BR')} palavras de artefato por ticket grande.`);
  return lines.join('\n');
}

// A judged copy has every line of its original, so of the two only the copy counts.
function onceEach(files) {
  const kept = new Map();
  for (const one of files) {
    const original = resolve(one.file).replace(/(-judged)*(\.jsonl)?$/, '');
    const other = kept.get(original);
    if (other && other.label !== one.label) throw new Error(`${other.file} and ${one.file} have the same runs: give only one of them`);
    if (!other || resolve(one.file).length > resolve(other.file).length) kept.set(original, one);
  }
  return [...kept.values()];
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  const load = (file, label) => readFileSync(file, 'utf8').split('\n').filter(Boolean).map((line) => ({ ...JSON.parse(line), label }));
  let results;
  try {
    const { values, positionals } = parseArgs({ allowPositionals: true, options: { labelled: { type: 'string', multiple: true, default: [] } } });
    const labelled = values.labelled.map((pair) => pair.match(/^([^=]+)=(.+)$/)?.slice(1) ?? (() => { throw new Error('--labelled takes <label>=<results.jsonl>'); })());
    results = onceEach([...positionals.map((file) => ({ file })), ...labelled.map(([label, file]) => ({ file, label }))]).flatMap(({ file, label }) => load(file, label));
    if (!results.length) throw new Error('no results');
  } catch (error) {
    console.error(`${error.message}\nusage: node bench/report.mjs <results.jsonl> [<more.jsonl> ...] [--labelled <label>=<results.jsonl> ...]`);
    process.exit(2);
  }
  console.log(report(results));
}
