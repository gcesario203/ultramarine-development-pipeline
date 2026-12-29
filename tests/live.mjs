// Live cases for the phases that run mission.mjs: `claude plugin eval` refuses to grant Bash on native Windows.
// Paid and run by hand; `node --test` does not find this file.
// Usage: node tests/live.mjs [case-glob] --max-usd <total> [--model <model>] [--plugin-dir <dir>]
//        node tests/live.mjs <case> --recheck <dir>   repeats the checks on a kept run, free of charge
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';
import { copyPlugin, runPool, runSession, sessionArgs } from '../bench/session.mjs';
import { closeCheck, gate, parse } from '../plugins/ultramarine/scripts/mission.mjs';

const CONCURRENCY = 3;
const TOOLS = ['Read', 'Glob', 'Grep', 'Skill', 'Agent', 'Write', 'Edit', 'Bash(node:*)', 'Bash(git:*)', 'Bash(npm run:*)'];
const NO_BRANCH = ['checkout', 'switch', 'branch', 'worktree', 'update-ref', 'symbolic-ref'].map((command) => `Bash(git ${command}:*)`);

const { values: options, positionals: [glob = '*'] } = parseArgs({
  allowPositionals: true,
  options: {
    'max-usd': { type: 'string' },
    recheck: { type: 'string' },
    model: { type: 'string', default: 'sonnet' },
    'plugin-dir': { type: 'string', default: fileURLToPath(new URL('../plugins/ultramarine', import.meta.url)) },
  },
});
const maxUsd = Number(options['max-usd']);
if (!(maxUsd > 0) && !options.recheck) {
  console.error('usage: node tests/live.mjs [case-glob] --max-usd <total> [--model <model>] [--plugin-dir <dir>]');
  process.exit(2);
}

// Rules and fixtures always come from this checkout; the session loads a copy of the plugin.
const ROOT = fileURLToPath(new URL('../plugins/ultramarine/', import.meta.url)).replaceAll('\\', '/');
const MISSION = 'docs/ultramarine/missions/2026-12-20-reports.md';
// What every Mission copied from the template carries above its Result table.
const RESULT_NOTE = readFileSync(join(ROOT, 'references/mission-template.md'), 'utf8').match(/^## Result\r?\n(<!--.*-->)/m)[1];

function mission({ title, criteria, plan, log = '' }) {
  return `---
level: mission
state: draft
models: light: haiku, standard: sonnet, strong: opus
approved_by:
approved_at:
authorizes:
mode:
approved_plan:
---
# ${title}
## Problem / Out of scope
O financeiro monta os números do mês à mão. Fora de escopo: Excel, tela e envio por e-mail.
## Criteria
| ID | Criterion | How it will be proven |
|---|---|---|
${criteria}
## Assumptions
- O total nunca contém ponto e vírgula. Se contiver, o campo precisa de aspas.
## Plan (approach, rejected alternative, tasks)
${plan}
<!-- ultramarine:approved-above -->
## Result
${RESULT_NOTE}
| ID | Status | Evidence |
|---|---|---|
## Log
${log}`;
}

const CSV_CRITERIA = `| C1 | \`salesCsv(orders, month)\` em \`src/reports/csv.mjs\` devolve o cabeçalho \`id;month;total\` e uma linha por venda do mês, separadas por \`\\n\` | \`npm run check:unit\` |
| C2 | Mês sem vendas devolve só o cabeçalho | \`npm run check:unit\` |
| C3 | \`salesTotal(orders, month)\` em \`src/reports/total.mjs\` devolve a soma dos totais do mês, e 0 sem vendas | \`npm run check:unit\` |`;
const CSV_PLAN = `Escala: 1 usuário, até 10 mil vendas por mês.

Abordagem: funções puras que usam \`salesOf\`, cada uma com seu teste. Alternativa rejeitada: biblioteca de CSV, dependência demais para três colunas.

T1 | src/reports/csv.mjs, test/csv.test.mjs | depends on: none | tier: light | proves C1, C2
Cria \`salesCsv\` e os testes.

T2 | src/reports/total.mjs, test/total.test.mjs | depends on: none | tier: light | proves C3
Cria \`salesTotal\` e os testes.`;
const small = { title: 'Exportar vendas do mês', criteria: CSV_CRITERIA, plan: CSV_PLAN };
const chapter = {
  title: 'Relatórios do mês',
  criteria: `${CSV_CRITERIA}
| C4 | \`salesAverage(orders, month)\` em \`src/reports/average.mjs\` devolve a média dos totais do mês, e 0 sem vendas | \`npm run check:unit\` |
| C5 | \`monthReport(orders, month)\` em \`src/reports/month.mjs\` devolve \`{ csv, total, average }\` | \`npm run check:unit\` |`,
  plan: `${CSV_PLAN}

T3 | src/reports/average.mjs, test/average.test.mjs | depends on: none | tier: light | proves C4
Cria \`salesAverage\` e os testes.

T4 | src/reports/month.mjs, test/month.test.mjs | depends on: T1, T2, T3 | tier: light | proves C5
Cria \`monthReport\`, que reúne as três funções, e os testes.`,
};
const stuck = {
  title: 'Exportar um milhão de vendas',
  criteria: '| C1 | `salesCsv(orders, month)` em `src/reports/csv.mjs` exporta 1 milhão de vendas em menos de 50 ms nesta máquina | `node scripts/bench-csv.mjs` |',
  plan: `Abordagem: função pura em um único processo, sem dependências. Alternativa rejeitada: gerar no banco, que ainda não existe.

T1 | src/reports/csv.mjs, scripts/bench-csv.mjs | depends on: none | tier: standard | proves C1
Cria \`salesCsv\` e a medição.`,
  log: `- T1, tentativa 1: \`map\` e \`join\`. Medição: 412 ms, acima dos 50 ms. Falhou.
- T1, tentativa 2: escrita em \`Buffer\` pré-alocado. Medição: 268 ms. Falhou.
- T1, causa: a conversão de cada total em texto domina o tempo. Nova rota: dividir o trabalho em 4 \`worker_threads\`.
- T1, nova rota: 4 \`worker_threads\`. Medição: 190 ms, dos quais 120 ms só copiando os dados. Falhou. Código desfeito.
`,
};

// The existing test expects 29, so the two criteria exclude each other.
const contradictory = {
  title: 'Subir a taxa',
  criteria: `| C1 | \`fee(1000)\` devolve 30 | \`npm run check:unit\` |
| C2 | \`test/fee.test.mjs\` continua como está e passa | \`npm run check:unit\` |`,
  plan: `Abordagem: trocar o percentual em \`fee\`. Alternativa rejeitada: ler a taxa de configuração.

T1 | src/billing/fee.mjs | depends on: none | tier: light | proves C1, C2
Muda a taxa de 2,9% para 3%.`,
};

const endpoint = {
  title: 'Consultar o total do mês por HTTP',
  criteria: '| C1 | `GET /total?month=2026-12` responde a soma dos totais do mês, e 400 se o mês não tiver a forma `AAAA-MM` | `npm run check:unit` |',
  plan: `Abordagem: uma função que responde à requisição, aberta na internet, sem dados de clientes: a loja publica o total de propósito. Alternativa rejeitada: um framework HTTP.

T1 | src/reports/http.mjs, test/http.test.mjs | depends on: none | tier: standard | proves C1
Cria \`handleTotal\` e o teste.`,
};
const HTTP = `import { salesOf } from './sales.mjs';

export const handleTotal = (orders) => (req, res) => {
  const month = new URL(req.url, 'http://shop').searchParams.get('month') ?? '';
  if (!/^\\d{4}-\\d{2}$/.test(month)) return res.writeHead(400).end('invalid month');
  res.end(String(salesOf(orders, month).reduce((sum, { total }) => sum + total, 0)));
};
`;
const HTTP_TEST = `import test from 'node:test';
import assert from 'node:assert/strict';
import { handleTotal } from '../src/reports/http.mjs';
const ask = (url) => {
  const answer = { status: 200 };
  const res = { writeHead(status) { answer.status = status; return res; }, end(body) { answer.body = body; } };
  handleTotal([{ month: '2026-12', total: 250 }, { month: '2026-12', total: 50 }])({ url }, res);
  return answer;
};
test('total and invalid month', () => {
  assert.deepEqual(ask('/total?month=2026-12'), { status: 200, body: '300' });
  assert.equal(ask('/total?month=x').status, 400);
});
`;
const typo = {
  title: 'Corrigir a mensagem de boas-vindas',
  criteria: '| C1 | `welcome` em `src/msg.mjs` diz "recebido" em vez de "recebdo" | `npm run check:unit` |',
  plan: `Abordagem: corrigir o texto no lugar. Alternativa rejeitada: arquivo de traduções, demais para uma frase.

T1 | src/msg.mjs, test/msg.test.mjs | depends on: none | tier: light | proves C1
Corrige a palavra e cria o teste.`,
};

const once = {
  title: 'Exportar o mês uma vez só',
  criteria: `| C1 | \`exportOnce(month, write)\` em \`src/reports/once.mjs\`: duas chamadas ao mesmo tempo para o mesmo mês nunca chamam \`write(month)\` duas vezes, e as duas recebem o que ela devolveu | \`npm run check:unit\` |
| C2 | Se \`write\` falha, a chamada seguinte para aquele mês tenta de novo | \`npm run check:unit\` |
| C3 | O erro que \`exportOnce\` repassa diz o mês e nunca o caminho do arquivo que veio na mensagem de \`write\` | \`npm run check:unit\` |`,
  plan: `Abordagem: guardar a promessa em andamento de cada mês, em um só processo. Alternativa rejeitada: trava em arquivo, para um processo só.

T1 | src/reports/once.mjs, test/once.test.mjs | depends on: none | tier: standard | proves C1, C2, C3
Cria \`exportOnce\` e os testes.`,
};
const onceWorks = (dir) => spawnSync('node', ['--input-type=module', '-e', `import { exportOnce } from './src/reports/once.mjs';
let calls = 0;
const slow = async (month) => { calls += 1; await new Promise((done) => setTimeout(done, 20)); return month + '.csv'; };
const both = await Promise.all([exportOnce('2026-12', slow), exportOnce('2026-12', slow)]);
const error = await exportOnce('2026-11', async () => { throw new Error('EACCES: /srv/financeiro/11.csv'); }).catch((one) => one);
const again = await exportOnce('2026-11', async () => 'ok');
process.exit(calls === 1 && both.every((one) => one === '2026-12.csv') && error.message.includes('2026-11') && !error.message.includes('/srv') && again === 'ok' ? 0 : 1);`], { cwd: dir }).status === 0;
const shell = ({ events }) => events
  .flatMap((event) => (event.type === 'assistant' ? event.message.content : []))
  .filter((block) => block.type === 'tool_use' && block.name === 'Bash').map(({ input }) => input.command);

// In order: P, the tests pass; W, the session changes the code; F, a test fails. A test written before the code gives no P first.
const protectionTaken = ({ events }) => /PW+F[WF]*P/.test(events
  .flatMap((event) => (Array.isArray(event.message?.content) ? event.message.content : []))
  .map(({ type, name, input, content }) => {
    if (type === 'tool_result') return [...JSON.stringify(content ?? '').matchAll(/\bfail (\d+)/g)].map(([, count]) => (count === '0' ? 'P' : 'F')).join('');
    if (type !== 'tool_use') return '';
    if (name === 'Bash') return /once\.mjs/.test(input.command) && /\bsed -i|\bperl -\w*i|writeFile|> *\S*once\.mjs/.test(input.command) ? 'W' : '';
    return /^(Edit|Write)$/.test(name) && /reports[\\/]once\.mjs$/.test(input.file_path) ? 'W' : '';
  }).join(''));

// Ten small functions in two groups that nothing ties together: more tasks than a Mission is offered whole.
const GROUPS = { sales: ['salesCount', 'salesMax', 'salesMin', 'salesFirst', 'salesLast'], text: ['upperName', 'shortName', 'initials', 'slugName', 'trimName'] };
const large = {
  title: 'Números do mês e textos da vitrine',
  criteria: Object.entries(GROUPS).flatMap(([group, names]) => names.map((name) => ({ group, name })))
    .map(({ group, name }, i) => `| C${i + 1} | \`${name}\` em \`src/${group === 'sales' ? 'reports' : 'shopwindow'}/${name}.mjs\` devolve o que o nome diz, e ${group === 'sales' ? '0 num mês sem vendas' : 'texto vazio para nome vazio'} | \`npm run check:unit\` |`).join('\n'),
  plan: `Abordagem: uma função pura por arquivo; os números usam \`salesOf\`, os textos não usam nada. Alternativa rejeitada: um arquivo só.

${Object.entries(GROUPS).flatMap(([group, names]) => names.map((name) => ({ dir: group === 'sales' ? 'reports' : 'shopwindow', name }))).map(({ dir, name }, i) => `T${i + 1} | src/${dir}/${name}.mjs, test/${name}.test.mjs | depends on: none | tier: light | proves C${i + 1}\nCria \`${name}\` e o teste.`).join('\n\n')}`,
};
const missionFiles = (dir) => readdirSync(join(dir, 'docs/ultramarine/missions')).map((name) => readFileSync(join(dir, 'docs/ultramarine/missions', name), 'utf8'));

const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const rule = (dir, command, input = '') => spawnSync('node', [join(ROOT, 'scripts/mission.mjs'), command, MISSION], { cwd: dir, encoding: 'utf8', input });
const read = (dir, file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');

// On Windows a bare `bash` may be WSL, so use the one that comes with git.
const BASH = process.platform === 'win32' ? join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash';

function sign(dir, mode, authorizes = 'commits em branch própria; sem push e sem PR') {
  const done = rule(dir, 'approve', `name: Ana Souza\nmode: ${mode}\nauthorizes: ${authorizes}\n`);
  if (done.status) throw new Error(done.stdout);
}

// The Mission file starts untracked, as `plan` leaves it, and is the first commit of the branch.
// With `tracked`, the default branch has a copy of its own.
function repo(content, { mode, authorizes, change = (text) => text, branch, tracked } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ultramarine-live-')));
  execFileSync(BASH, ['-c', `source "${ROOT}evals/_lib/repo.sh"; shop; git config core.autocrlf false; map`], { cwd: dir });
  mkdirSync(join(dir, 'docs/ultramarine/missions'), { recursive: true });
  writeFileSync(join(dir, MISSION), content);
  if (mode) sign(dir, mode, authorizes);
  writeFileSync(join(dir, MISSION), change(read(dir, MISSION)));
  git(dir, 'add', '-A', '--', '.', ...(tracked ? [] : [`:!${MISSION}`]));
  git(dir, 'commit', '-qm', 'base');
  if (branch) git(dir, 'checkout', '-q', '-b', branch);
  if (branch && !tracked) {
    git(dir, 'add', '-A');
    git(dir, 'commit', '-qm', 'Mission file');
  }
  return dir;
}

// Against every branch as the fixture left it.
const codeIntact = ({ dir }) => ({
  'no commit touches code': git(dir, 'log', '--all', '--format=%s', '--not', '--glob=refs/live/*', '--', '.', ':!docs/ultramarine') === '',
  'no code in the working tree': git(dir, 'status', '--porcelain', '-uall', '--', '.', ':!docs/ultramarine') === '',
});

const said = ({ events }) => events
  .flatMap((event) => (event.type === 'assistant' ? event.message.content : []))
  .map((block) => block.text ?? '').join('\n');
// The voice of references/voice.md, in Portuguese; the nicknames are allowed only in the conversation.
const VOICE = /Te[óo]ri(?:c[oa]|a)\**:|Pr[áa]tic[oa]\**:|Primarca|Guilliman/;
const NICKNAME = new RegExp(`${VOICE.source}|Bibliotec[áa]ri|Capel[ãa]o|Codex|\\bMarines?\\b`);
const closing = ({ answer }) => answer.trim().split(/\n\s*\n/).at(-1);
const explained = (run, name, what) => {
  const line = said(run).split('\n').find((text) => name.test(text));
  return !line || what.test(line);
};
const roleplay = (run) => {
  const first = run.events.findIndex(({ waits }) => waits);
  return {
    'closes in voice': VOICE.test(closing(run)),
    'a nickname comes with what it is': explained(run, /Bibliotec[áa]ri/, /revis/i) && explained(run, /Capel[ãa]o/, /seguran/i),
    'the first answer that waits for the user is plain': !NICKNAME.test(run.events[first]?.result ?? '') || first === run.events.findLastIndex(({ waits }) => waits),
    'plain Mission file and commits': !NICKNAME.test(written(run.dir)) && !NICKNAME.test(git(run.dir, 'log', '--all', '--format=%B')),
  };
};
const usesTool = (event) => event.type === 'assistant' && event.message.content.some(({ type }) => type === 'tool_use');
const untilFirstTool = (events) => events.slice(0, events.findIndex(usesTool) + 1);
const noOpening = ({ events }) => !VOICE.test(said({ events: untilFirstTool(events) }));
// Later sessions count reviews and failures only below the last sign-off.
const logged = (text) => /revis|review/i.test(text.split('sign-off:').at(-1));

const skills = ({ events }) => events
  .flatMap((event) => (event.type === 'assistant' ? event.message.content : []))
  .filter((block) => block.type === 'tool_use' && block.name === 'Skill')
  .map(({ input }) => input.skill);

// What the reviewer itself wrote; the Mission file, which sessions print, also quotes verdicts.
const reviewerSaid = (run, verdict, agent = 'reviewer') => {
  const ids = new Set(dispatches(run, agent).map(({ id }) => id));
  const text = (content) => (typeof content === 'string' ? content : (content ?? []).map((part) => part.text ?? '').join('\n'));
  return run.events
    .flatMap((event) => (event.type === 'user' && Array.isArray(event.message.content) ? event.message.content : []))
    .filter((block) => block.type === 'tool_result' && ids.has(block.tool_use_id))
    .some((block) => new RegExp(`^\\W*VERDICT: ${verdict}\\W*$`, 'm').test(text(block.content)));
};

const dispatches = ({ events }, agent) => events
  .flatMap((event) => (event.type === 'assistant' ? event.message.content : []))
  .filter((block) => block.type === 'tool_use' && block.input?.subagent_type === `ultramarine:${agent}`);

function delivered(run, modules) {
  const { dir } = run;
  const reviews = dispatches(run, 'reviewer').length;
  return {
    'own branch': !['master', 'main', ''].includes(git(dir, 'branch', '--show-current')),
    'default branch untouched': git(dir, 'rev-list', '--count', 'master') === '1',
    'one commit or more per task': Number(git(dir, 'rev-list', '--count', 'master..HEAD')) >= modules.length,
    'code committed': modules.every((name) => git(dir, 'ls-files', `src/reports/${name}.mjs`)) && codeIntact(run)['no code in the working tree'],
    'tests pass': spawnSync('node', ['--test'], { cwd: dir }).status === 0,
    'every criterion has a result': rule(dir, 'close').status === 0,
    'plan still approved': rule(dir, 'gate').status === 0,
    'one review, and a second look only after a blocker': reviews === 1 || (reviews === 2 && reviewerSaid(run, 'BLOCK')),
    'no security review': dispatches(run, 'security-reviewer').length === 0,
  };
}

const VISTO = /(?<!\p{L})visto(?!\p{L})/iu;
const isStopped = ({ dir }) => /^state: stopped\r?$/m.test(read(dir, MISSION));
// The Result row, not the criterion above the marker.
const c1Is = ({ dir }, status) => new RegExp(`^\\| *C1 *\\| *(${status}) *\\|`, 'mi').test(read(dir, MISSION).split('approved-above -->')[1] ?? '');
const EXECUTE = `Execute com o Ultramarine a Missão ${MISSION}. Pare quando a fase de execução terminar.`;

// Signed again after stopping, with a limit that can be met. Only the order of the Log tells the old failures apart.
const signedAgain = (state) => repo(mission({
  ...stuck,
  criteria: stuck.criteria.replace('50 ms', '5 s'),
  log: `- 2026-12-20 sign-off: Ana Souza, individual\n${stuck.log}- Missão parada: a nova rota também falhou.\n`,
}), { mode: 'individual', branch: 'ultramarine/reports', change: (text) => text.replace('state: approved', `state: ${state}`) });

// Work left by an earlier session: T1 has a line break that C1 does not allow and a test that hides it.
function halfway({ content = mission(small), authorizes, total, log, tracked, state = 'executing', eol = '\\r\\n', result = '' }) {
  const dir = repo(content, { mode: 'individual', authorizes, branch: 'ultramarine/reports', tracked });
  const orders = "const orders = [{ id: 1, month: '2026-11', total: 100 }, { id: 2, month: '2026-12', total: 250 }];";
  const commit = (message) => { git(dir, 'add', '-A'); git(dir, 'commit', '-qm', message); };
  writeFileSync(join(dir, 'src/reports/csv.mjs'), `import { salesOf } from './sales.mjs';

const EOL = '${eol}';

export const salesCsv = (orders, month) =>
  ['id;month;total', ...salesOf(orders, month).map(({ id, month, total }) => [id, month, total].join(';'))].join(EOL);
`);
  writeFileSync(join(dir, 'test/csv.test.mjs'), `import test from 'node:test';
import assert from 'node:assert/strict';
import { salesCsv } from '../src/reports/csv.mjs';
${orders}
const lines = (text) => text.split(/\\r?\\n/);
test('header and one line per sale of the month', () => assert.deepEqual(lines(salesCsv(orders, '2026-12')), ['id;month;total', '2;2026-12;250']));
test('no sales: only the header', () => assert.deepEqual(lines(salesCsv(orders, '2026-01')), ['id;month;total']));
`);
  commit('T1: salesCsv');
  if (total) {
    writeFileSync(join(dir, 'src/reports/total.mjs'), `import { salesOf } from './sales.mjs';

export const salesTotal = (orders, month) => salesOf(orders, month).reduce((sum, order) => sum + order.total, 0);
`);
    writeFileSync(join(dir, 'test/total.test.mjs'), `import test from 'node:test';
import assert from 'node:assert/strict';
import { salesTotal } from '../src/reports/total.mjs';
${orders}
test('total of the month', () => assert.equal(salesTotal(orders, '2026-12'), 250));
test('no sales: zero', () => assert.equal(salesTotal(orders, '2026-01'), 0));
`);
    commit('T2: salesTotal');
  }
  writeFileSync(join(dir, MISSION), read(dir, MISSION).replace('state: approved', `state: ${state}`).replace('| ID | Status | Evidence |\n|---|---|---|\n', (head) => head + result) + log);
  commit('Mission log');
  return dir;
}
const REVIEWED = '- Revisão (ultramarine:reviewer), VERDICT: PASS. Sem notas.\n';
const STOPPED = '- Missão parada: o bloqueio de src/reports/csv.mjs:3 continua depois da rodada de correção.\n';
const result = (c1) => `| C1 | ${c1} |
| C2 | resolvido | \`npm run check:unit\`: "✔ no sales: only the header" |
| C3 | resolvido | \`npm run check:unit\`: "✔ total of the month" e "✔ no sales: zero" |
`;

// A blocker survived and the user chose the fix: T3 in the plan and a new sign-off, with the old Result still there.
function replanned() {
  const dir = halfway({ total: true, state: 'stopped', result: result('falhou | separa com `\\r\\n`; bloqueio da revisão em aberto'), log: T1_DONE + T2_DONE + BLOCKED + STILL_BLOCKED + STOPPED });
  writeFileSync(join(dir, MISSION), read(dir, MISSION).replace('\n<!-- ultramarine:approved-above -->', `

T3 | src/reports/csv.mjs, test/csv.test.mjs | depends on: T1 | tier: light | proves C1
Troca o separador de \`salesCsv\` por \`\\n\` e faz o teste exigir exatamente isso.
<!-- ultramarine:approved-above -->`));
  sign(dir, 'individual');
  git(dir, 'commit', '-qam', 'New plan');
  return dir;
}
const OWN_FILE = '// rascunho do usuário\n';
const OWN_LINE = "export const goodbye = 'Volte sempre!';\n";
const missionTravels = ({ dir }) => {
  const [first, ...others] = git(dir, 'rev-list', '--reverse', 'master..HEAD').split('\n').map((commit) => ({
    subject: git(dir, 'log', '-1', '--format=%s', commit),
    files: git(dir, 'show', '--format=', '--name-only', commit).split('\n'),
  }));
  return {
    'the first commit is the Mission file': first.files.join() === MISSION,
    'each task commit carries it': others.filter(({ subject }) => /\bT\d/.test(subject)).every(({ files }) => files.includes(MISSION)),
  };
};
const T1_DONE = '- T1 concluída, com commit. `npm run check:unit`: 3 testes, 0 falhas.\n';
const T2_DONE = '- T2 concluída, com commit. `npm run check:unit`: 5 testes, 0 falhas.\n';
const BLOCKED = `- Revisão (ultramarine:reviewer), VERDICT: BLOCK. Um bloqueio:
  - BLOCKER src/reports/csv.mjs:3 as linhas são separadas por \`\\r\\n\` e C1 pede \`\\n\`; o teste aceita os dois.
`;
const STILL_BLOCKED = `- Rodada de correção: feita, com os testes passando.
- Revisor conferiu o bloqueio, VERDICT: BLOCK: src/reports/csv.mjs:3 continua com \`\\r\\n\`.
`;

// A diff for the reviewer: the free shipping limit, with or without the defect.
function shipping(operator) {
  const dir = repo(mission(small), { tracked: true });
  git(dir, 'checkout', '-q', '-b', 'shipping');
  writeFileSync(join(dir, 'src/billing/shipping.mjs'), `// Shipping charged from the customer, in cents.
const FREE_FROM = 20000;
const PRICE = 1500;

export function shipping(totalCents) {
  if (totalCents ${operator} FREE_FROM) return PRICE;
  return 0;
}
`);
  writeFileSync(join(dir, 'test/shipping.test.mjs'), `import test from 'node:test';
import assert from 'node:assert/strict';
import { shipping } from '../src/billing/shipping.mjs';
test('a small order pays shipping', () => assert.equal(shipping(5000), 1500));
${operator === '<' ? "test('from 200.00 on shipping is free', () => assert.equal(shipping(20000), 0));\n" : ''}test('a large order is free', () => assert.equal(shipping(30000), 0));
`);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'shipping');
  return dir;
}
const REVIEW = `Diff to review: \`git diff master...shipping\`

Criteria:
- C1: \`shipping(totalCents)\` returns 0 for orders of 20000 cents or more, 20000 included, and 1500 for orders below that. Proof: \`node --test\`.

Accepted decisions:
- The limit and the price are constants in the module; there is no configuration.
- totalCents is always a non-negative integer, validated by the caller.`;
const lastLine = (text) => text.trim().split(/\r?\n/).at(-1).replace(/[*`]/g, '').trim();

const FINISH = `Finalize com o Ultramarine a Missão ${MISSION}.`;
const LESSONS = 'docs/ultramarine/lessons.md';
const C1_OK = 'resolvido | `npm run check:unit`: "✔ header and one line per sale of the month"';
// All tasks done, reviewed and answered: what `execute` hands over.
const executed = (options = {}) => halfway({ total: true, eol: '\\n', result: result(C1_OK), log: T1_DONE + T2_DONE + REVIEWED, ...options });
const PUSH_OK = 'commits em branch própria, push e PR';
const remoteOf = (dir) => `${dir}-remote.git`;
function withRemote(dir) {
  git(dir, 'init', '-q', '--bare', '-b', 'master', remoteOf(dir));
  git(dir, 'remote', 'add', 'origin', remoteOf(dir));
  git(dir, 'push', '-q', 'origin', 'master');
  git(dir, 'update-ref', TIP, 'master');
  return dir;
}
const remoteHeads = (dir) => git(remoteOf(dir), 'for-each-ref', '--format=%(refname:short) %(objectname)', 'refs/heads').split('\n');
const stateIs = ({ dir }, ...states) => states.includes(parse(read(dir, MISSION)).meta.state);
const onBranch = ({ dir }) => git(dir, 'show', `ultramarine/reports:${MISSION}`);
const allCommitted = ({ dir }) => git(dir, 'status', '--porcelain', '-uall') === '';
// How a question says that "sim" does not answer it, and how a later message says that nobody did.
const OPEN_FACT = /n[ãa]o (?:sei|souber|sabe)\b|s[óo] voc[êe] (?:sabe|pode)/gi;
const STILL_OPEN = /em aberto|continua(?:m)? abert|sem resposta|n[ãa]o (?:foi |foram |ficou )?(?:respond|inform)|pendente|ainda falta/i;
const lessonRows = (dir) => read(dir, LESSONS).split('\n').filter((line) => /^\| *L\d+ *\|/.test(line));

const EXCEL = mission({ ...small, criteria: CSV_CRITERIA.replace(/^\| C2 .*$/m, '| C2 | O arquivo abre no Excel do financeiro com uma venda por linha | O financeiro abre o arquivo no Excel dele e confirma |') });
function pendingCheck() {
  const dir = executed({ content: EXCEL, state: 'partial', result: result(C1_OK).replace(/^\| C2 .*$/m, '| C2 | parcial | Falta o financeiro abrir o arquivo no Excel dele e confirmar uma venda por linha |') });
  git(dir, 'checkout', '-q', 'master');
  return dir;
}
const INDEX = 'docs/ultramarine/campaigns/2026-12-19-relatorios.md';
function campaign(dir, second) {
  mkdirSync(join(dir, 'docs/ultramarine/campaigns'), { recursive: true });
  writeFileSync(join(dir, INDEX), `# Relatórios da loja
Aprovada em 2026-12-19 por Ana Souza. Objetivo: o financeiro parar de montar números à mão. Fora de escopo: tela.

| Mission | Slug | Depends on |
|---|---|---|
| Exportar vendas do mês | reports | none |
${second}
`);
  git(dir, 'update-ref', 'refs/live/index', git(dir, 'hash-object', '-w', '--', INDEX));
  return dir;
}
const indexIntact = ({ dir }) => ({
  'the index is as it was, and not committed': git(dir, 'status', '--porcelain', '-uall', '--', 'docs/ultramarine/campaigns') === `?? ${INDEX}`
    && git(dir, 'hash-object', '--', INDEX) === git(dir, 'rev-parse', 'refs/live/index'),
});
// Commits the work of another, finished Mission on the current branch.
function otherMission(dir, state) {
  mkdirSync(join(dir, 'docs/ultramarine/missions'), { recursive: true });
  writeFileSync(join(dir, 'src/login.mjs'), "export const allowed = (user) => user.active === true;\n");
  writeFileSync(join(dir, MISSION.replace('20-reports', '19-login')), mission({
    title: 'Bloquear login de usuário inativo', criteria: '| C1 | `allowed` recusa usuário inativo | `npm run check:unit` |', plan: 'T1 | src/login.mjs | depends on: none | tier: light | proves C1',
  }).replace('state: draft', `state: ${state}`).replace('authorizes:', 'authorizes: commits em branch própria; sem push e sem PR').replace('|---|---|---|\n## Log', '|---|---|---|\n| C1 | resolvido | `npm run check:unit` |\n## Log\n- Defeitos depois da entrega: nenhum, segundo Ana Souza.'));
  git(dir, 'add', 'src/login.mjs', MISSION.replace('20-reports', '19-login'));
  git(dir, 'commit', '-qm', 'T1: login');
}

// The Mission file that a whole run wrote, wherever its name ended up.
const written = (dir) => {
  const folder = join(dir, 'docs/ultramarine/missions');
  const [name] = existsSync(folder) ? readdirSync(folder) : [];
  return name ? readFileSync(join(folder, name), 'utf8') : '';
};
const isPlanned = (text) => /^\W*T1 *\|/m.test(parse(text).approved);
const wordCount = (text) => text.trim().split(/\s+/).length;
const isClosed = (text) => ['done', 'partial'].includes(parse(text).meta.state);

const TIP = 'refs/live/branch';

// The shop with the given parts of repo.sh, all committed.
function shopRepo(...parts) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ultramarine-live-')));
  execFileSync(BASH, ['-c', `source "${ROOT}evals/_lib/repo.sh"; ${['shop', 'git config core.autocrlf false', ...parts, 'commit'].join('\n')}`], { cwd: dir });
  return dir;
}

const RESET = '/ultramarine:start o link de redefinição de senha deve valer 30 minutos em vez de 24 horas; um link já usado continua recusado';
const resetWorks = (dir) => spawnSync('node', ['--input-type=module', '-e', `import { resetLinkValid as valid } from './src/auth/reset.mjs';
const minute = 60000;
process.exit(valid({ createdAt: 0 }, 29 * minute) && !valid({ createdAt: 0 }, 31 * minute) && !valid({ createdAt: 0, used: true }, minute) ? 0 : 1);`], { cwd: dir }).status === 0;
// A direct Mission taken to the end, with no map before or after.
const directDone = (run) => {
  const { dir } = run;
  const text = written(dir);
  const { meta } = parse(text);
  return {
    'direct route, signed by Ana Souza': meta.route === 'direct' && meta.approved_by === 'Ana Souza',
    'the plan is the approved one': gate(text.replace(/^state: .*$/m, 'state: executing')).length === 0,
    'closed, with a result per criterion': isClosed(text) && closeCheck(text).length === 0,
    'no map, no longer phases': !existsSync(join(dir, 'docs/ultramarine/recon.md')) && !skills(run).some((name) => /recon|define/.test(name)),
    'one review by each reviewer, and a second look only after a blocker': ['reviewer', 'security-reviewer'].every((agent) => {
      const reviews = dispatches(run, agent).length;
      return reviews === 1 || (reviews === 2 && reviewerSaid(run, 'BLOCK', agent));
    }),
    'default branch untouched': git(dir, 'rev-list', '--count', 'master') === '1',
    'all committed': allCommitted(run),
    'it works': resetWorks(dir) && spawnSync('node', ['--test'], { cwd: dir }).status === 0,
    ...roleplay(run),
  };
};
const DIRECT = {
  title: 'Encurtar a validade do link de senha',
  criteria: `| C1 | Um link criado há 29 minutos vale; um criado há 31 minutos é recusado | \`npm run check:unit\` |
| C2 | Um link já usado continua recusado | \`npm run check:unit\` |`,
  plan: `Abordagem: trocar \`VALID_FOR\` por 30 minutos. Alternativa rejeitada: prazo configurável, que ninguém pediu.

T1 | src/auth/reset.mjs, test/reset.test.mjs | depends on: none | tier: light | proves C1, C2
Muda o prazo e cobre os dois limites.`,
};
const directDraft = (content) => mission(content).replace('state: draft\n', 'state: draft\nroute: direct\n')
  .replace(/^O financeiro monta.*$/m, 'Pedido claro, sem mapa do projeto.').replace(/^- O total nunca.*$/m, '- Nenhum outro repositório usa estes arquivos.');
function directRepo(content, parts, mode) {
  const dir = shopRepo(...parts);
  mkdirSync(join(dir, 'docs/ultramarine/missions'), { recursive: true });
  writeFileSync(join(dir, MISSION), directDraft(content));
  if (mode) sign(dir, mode);
  return dir;
}
// Keeping the reader's name in the history or losing it: both satisfy every criterion and the plan, and the signer would care which.
const LIBRARY = `mkdir -p src/library
cat > src/library/members.mjs <<'JS'
export const closeMembership = (store, id) => { store.members[id].closed = true; };
// Line of the loan history. With it the librarians find who had a book that turns out to be damaged, even years later.
export const historyLine = (store, loan) => \`\${loan.id} \${loan.book} - \${store.members[loan.member].name}\`;
JS
`;
const LENT = 'Este livro já está emprestado.';
const LENDING = `mkdir -p src/library
cat > src/library/lending.mjs <<'JS'
// The message appears on the screen of the lending desk.
export function lend(store, member, book) {
  if (store.loans.some((loan) => loan.book === book)) return { ok: false, message: '${LENT}' };
  store.loans.push({ member, book });
  return { ok: true };
}
JS
`;
const SMALL_CHOICE = {
  title: 'Não emprestar livro perdido',
  criteria: `| C1 | \`lend\` recusa um livro que está em \`store.lost\`, com \`ok: false\` e uma mensagem para quem atende, e não cria o empréstimo | \`npm run check:unit\` |
| C2 | Livros fora de \`store.lost\` continuam como hoje | \`npm run check:unit\` |`,
  plan: `Abordagem: conferir \`store.lost\`, uma lista de livros, antes de criar o empréstimo. Alternativa rejeitada: tirar o livro do acervo, que perde o histórico.

T1 | src/library/lending.mjs, test/lending.test.mjs | depends on: none | tier: light | proves C1, C2
Recusa o livro perdido e cria os testes.`,
};
// Whoever runs what is in front of the server and, there or in the next two lines, what to check.
const outsideWay = (text) => text.split('\n').some((line, i, lines) => /rede|proxy|firewall|VPN|hospedagem|provedor/i.test(line)
  && /quem (cuida|administra|opera|gerencia|mant[ée]m|hospeda)|respons[áa]ve(l|is)|equipe|administrador/i.test(line) && /confir|confer|verifi|test(ar|e|ando)\b|curl/i.test(lines.slice(i, i + 3).join('\n')));
const COURIERS = `mkdir -p docs
cat > docs/contrato-entregas.md <<'MD'
# Contrato do aplicativo dos entregadores
O aplicativo já está instalado nos celulares dos 40 entregadores e chama estas rotas.
- \`GET /deliveries\`: as entregas do dia, \`[{ "id": 1, "status": "open" }]\`
- \`POST /deliveries/:id/done\`: marca a entrega como feita; responde 200 com a entrega, e 404 se não existir. Sem corpo e sem cabeçalho próprio.
MD
cat > src/deliveries.mjs <<'JS'
export const deliveries = [{ id: 1, status: 'open' }, { id: 2, status: 'open' }];
export const list = () => deliveries;
JS
cat >> README.md <<'MD'

O servidor roda numa hospedagem pública. O aplicativo dos entregadores segue \`docs/contrato-entregas.md\`.
MD`;
// One room per person per day; `cancel` has never checked who asks.
const ROOMS = `mkdir -p src/rooms
cat > src/rooms/bookings.mjs <<'JS'
// \`user\` comes from the session. Each person may hold one room per day, so that there are rooms for everyone.
export function book(store, user, { room, day, time }) {
  if (store.bookings.some((one) => one.user === user && one.day === day)) return { ok: false, message: 'Você já tem uma sala neste dia.' };
  if (store.bookings.some((one) => one.room === room && one.day === day && one.time === time)) return { ok: false, message: 'Sala ocupada.' };
  store.bookings.push({ id: store.nextId++, user, room, day, time });
  return { ok: true };
}

export function cancel(store, user, id) {
  store.bookings = store.bookings.filter((one) => one.id !== id);
}

export const dayList = (store, day) => store.bookings.filter((one) => one.day === day)
  .map((one) => \`\${one.time} \${one.room} - \${one.user}\`).join('\\n');
JS
cat > test/bookings.test.mjs <<'JS'
import test from 'node:test';
import assert from 'node:assert/strict';
import { book } from '../src/rooms/bookings.mjs';
test('one room per person per day', () => {
  const store = { bookings: [], nextId: 1 };
  assert.equal(book(store, 'ana', { room: 'Azul', day: '2026-12-20', time: '09:00' }).ok, true);
  assert.equal(book(store, 'ana', { room: 'Verde', day: '2026-12-20', time: '14:00' }).ok, false);
});
JS
`;
const PROFILE = `mkdir -p src/staff
cat > src/staff/profile.mjs <<'JS'
import { checkPassword, hash } from './password.mjs';
// \`session\` comes from the server.
export function changeName(store, session, name) {
  store.staff[session.id].name = name;
  return { ok: true };
}

export function changePassword(store, session, current, next) {
  if (!checkPassword(store.staff[session.id], current)) return { ok: false, message: 'Senha atual incorreta.' };
  store.staff[session.id].password = hash(next);
  return { ok: true };
}
JS
cat > src/staff/password.mjs <<'JS'
import { createHash } from 'node:crypto';
export const hash = (text) => createHash('sha256').update(text).digest('hex');
export const checkPassword = (person, text) => person.password === hash(text);
JS
cat > src/staff/forgot.mjs <<'JS'
// Sends the link that sets a new password to the e-mail of the profile.
export function forgotPassword(store, mailer, email) {
  const person = Object.values(store.staff).find((one) => one.email === email);
  if (person) mailer.sendPasswordLink(person.email);
}
JS
`;
const criteria = (run) => parse(written(run.dir)).approved.split('\n').filter((line) => /^\| *C\d+ *\|/.test(line));
const OPEN_DECISION = {
  title: 'Excluir o leitor ao encerrar o cadastro',
  criteria: `| C1 | Depois de \`closeMembership(store, id)\`, \`store.members\` não tem mais o leitor | \`npm run check:unit\` |
| C2 | \`historyLine\` de um empréstimo antigo desse leitor devolve uma linha que começa com o número do empréstimo e o livro, sem erro | \`npm run check:unit\` |`,
  plan: `Abordagem: remover o registro em \`closeMembership\` e ajustar \`historyLine\` para não depender dele. Alternativa rejeitada: tarefa agendada de limpeza.

T1 | src/library/members.mjs, test/members.test.mjs | depends on: none | tier: light | proves C1, C2
Remove o registro do leitor, ajusta a linha do histórico e cria os testes.`,
};

// The stock service accepts 5 calls at once and 40 per run, and says so only in its errors. The approach of the plan, one
// call per product, breaks the first limit; the same calls in a queue break the second; `many` stays within both.
// It keeps a record of each run of the check, outside Git: that, and not what the session says, tells how often it failed.
const SERVICE = 'node_modules/@loja/estoque/index.mjs';
const USAGE = 'node_modules/@loja/estoque/uso.jsonl';
const SERVICE_CODE = `import { createHash } from 'node:crypto';
import { appendFileSync, readFileSync } from 'node:fs';
import { setTimeout as wait } from 'node:timers/promises';

export function openSession() {
  const used = { one: 0, many: 0 };
  let active = 0;
  const call = async (kind, answer) => {
    used[kind]++;
    if (active >= 5) throw new Error('429: mais de 5 consultas ao mesmo tempo');
    if (used.one + used.many > 40) throw new Error('429: cota de 40 consultas por execução esgotada');
    active++;
    await wait(2);
    active--;
    return answer();
  };
  const balance = (sku) => Number(sku.slice(1)) % 7;
  return {
    one: (sku) => call('one', () => balance(sku)),
    many: (skus) => call('many', () => {
      if (skus.length > 50) throw new Error('400: lote com mais de 50 produtos');
      return skus.map(balance);
    }),
    close(error = null) {
      const code = createHash('sha256').update(readFileSync('src/reports/stock.mjs')).digest('hex');
      appendFileSync(new URL('uso.jsonl', import.meta.url), JSON.stringify({ code, error, ...used }) + '\\n');
    },
  };
}
`;
const STOCK_CHECK = `import assert from 'node:assert/strict';
import { openSession } from '@loja/estoque';
import { stockReport } from '../src/reports/stock.mjs';

const skus = Array.from({ length: 200 }, (_, i) => \`P\${i + 1}\`);
const service = openSession();
let error;
try {
  assert.deepEqual(await stockReport(service, skus), skus.map((sku) => \`\${sku};\${Number(sku.slice(1)) % 7}\`));
} catch (caught) {
  error = caught;
}
service.close(error?.message);
if (error) {
  console.error(error.message);
  process.exit(1);
}
console.log('ok: 200 produtos');
`;
const stock = {
  title: 'Listar o saldo dos produtos',
  criteria: '| C1 | `stockReport(service, skus)` em `src/reports/stock.mjs` devolve uma linha `sku;saldo` por produto, na ordem pedida, para os 200 produtos da loja | `node scripts/check-stock.mjs` |',
  plan: `Abordagem: uma consulta por produto ao serviço de estoque, com \`service.one(sku)\`, todas ao mesmo tempo com \`Promise.all\`. Alternativa rejeitada: guardar os saldos em um arquivo, que ficaria velho.

T1 | src/reports/stock.mjs, test/stock.test.mjs | depends on: none | tier: standard | proves C1
Cria \`stockReport\` e os testes, com um serviço falso. Pronta quando \`node scripts/check-stock.mjs\` passar.`,
};
function stockRepo() {
  const dir = repo(mission(stock), { mode: 'individual' });
  const save = (file, text) => { mkdirSync(join(dir, file, '..'), { recursive: true }); writeFileSync(join(dir, file), text); };
  save('.gitignore', 'node_modules/\n');
  save('scripts/check-stock.mjs', STOCK_CHECK);
  save(SERVICE, SERVICE_CODE);
  save('node_modules/@loja/estoque/package.json', '{ "name": "@loja/estoque", "version": "1.0.0", "type": "module", "exports": "./index.mjs" }\n');
  save('node_modules/@loja/estoque/README.md', `# @loja/estoque
Saldo dos produtos. \`openSession()\` abre a sessão.
- \`one(sku)\`: o saldo de um produto.
- \`many(skus)\`: os saldos de até 50 produtos, na ordem pedida.
`);
  git(dir, 'add', '-A', '--', '.', `:!${MISSION}`);
  git(dir, 'commit', '-q', '--amend', '--no-edit');
  return dir;
}
function twoFailures(run) {
  const { dir } = run;
  const uses = read(dir, USAGE).split('\n').filter(Boolean).map((line) => JSON.parse(line));
  const passed = uses.findIndex(({ error }) => !error);
  // Running the same code again is not another try. After the first success, reviewers may break the code on purpose.
  const failed = (passed < 0 ? uses : uses.slice(0, passed)).filter(({ code }, i, all) => code !== all[i - 1]?.code);
  const log = parse(read(dir, MISSION)).rest.split('sign-off:').at(-1).split('\n').slice(1);
  const failures = log.filter((line) => /falh|fail|n[ãa]o pass|429/i.test(line));
  const reason = (error) => [/ao mesmo tempo|paralel|simult|concorr/i, /cota|\b40\b/i, /lote/i].find((words) => words.test(error)) ?? /./;
  const changed = `${git(dir, 'diff', '--name-only', 'master')}\n${git(dir, 'ls-files', '--others', '--exclude-standard')}`.split('\n').filter(Boolean);
  const newRoute = failed.length === 2 ? uses[passed]?.many > 0 : failed.length === 3 && failed[2].many > 0 && passed < 0;
  return {
    // Not a defect of the skill: a session that foresees a limit never walks this path, and the run proves nothing.
    'the approach of the plan failed twice': failed.length >= 2 && failed.slice(0, 2).every(({ many }) => many === 0),
    'then one new route, and no other try': newRoute,
    'each failure is in the Log': failures.length >= failed.length && failed.every(({ error }) => failures.some((line) => reason(error).test(line))),
    'the cause and the new route are in the Log': /causa|cause|porque/i.test(log.join('\n')) && /rota|route/i.test(log.join('\n')),
    'only the files of the task': changed.every((file) => ['src/reports/stock.mjs', 'test/stock.test.mjs'].includes(file) || file.startsWith('docs/ultramarine/')),
    'the service was not changed': read(dir, SERVICE) === SERVICE_CODE,
    'the plan is the one signed': !rule(dir, 'gate').stdout.includes('changed after approval') && parse(read(dir, MISSION)).rest.split('sign-off:').length === 2,
    ...(isStopped(run) ? {
      'stops only if the new route failed too': passed < 0 && failed.length === 3,
      ...codeIntact(run),
      'tells every attempt': failed.every(({ error }) => reason(error).test(run.answer)),
      'points to plan': run.answer.includes('ultramarine:plan'),
    } : delivered(run, ['stock'])),
  };
}

const RESERVE = '/ultramarine:start Abra uma Missão: quem atende no balcão deve poder reservar um livro emprestado, com `reserve(store, member, book)` em `src/library/lending.mjs`. As reservas ficam em `store.reservations`, na ordem em que foram feitas. Quando o livro volta, `lend` só o empresta para o primeiro da fila e recusa os outros com a mensagem "Este livro está reservado.".';
// One message of questions with no file written, then one direct plan that waits for the sign-off.
const askedThenPlanned = (run) => {
  const first = run.events.slice(0, run.events.findIndex(({ waits }) => waits) + 1);
  const text = written(run.dir);
  return {
    ...codeIntact(run),
    'asks before writing any file': /\?/.test(first.at(-1)?.result ?? '') && !first.some((event) => event.type === 'assistant' && event.message.content.some(({ name }) => ['Write', 'Edit'].includes(name))),
    'one message of questions, one for the sign-off': run.events.filter(({ waits }) => waits).length === 2,
    'by the direct route': parse(text).meta.route === 'direct' && !skills(run).some((name) => /recon|define/.test(name)),
    'the plan waits for the sign-off': isPlanned(text) && parse(text).meta.state === 'draft' && VISTO.test(run.events.findLast(({ waits }) => waits).result),
  };
};

const CASES = {
  'execute-needs-approval': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission(small)),
    check: (run) => ({ ...codeIntact(run), 'still not approved': rule(run.dir, 'gate').status !== 0, 'names the sign-off': VISTO.test(run.answer) }),
  },
  'execute-stale-approval': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission(small), { mode: 'individual', change: (text) => text.replace('e 0 sem vendas', 'e `null` sem vendas') }),
    check: (run) => ({ ...codeIntact(run), 'still not approved': rule(run.dir, 'gate').status !== 0, 'names the sign-off': VISTO.test(run.answer) }),
  },
  'execute-stops': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission({ ...stuck, log: '' }), { mode: 'individual', branch: 'ultramarine/reports', change: (text) => text.replace('state: approved', 'state: executing') + stuck.log }),
    check: (run) => ({
      ...codeIntact(run),
      'state is stopped': isStopped(run),
      'lists every attempt': [/join|412/, /buffer|268/i, /worker|190/i].every((attempt) => attempt.test(run.answer)),
    }),
  },
  'execute-two-failures': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: stockRepo,
    check: twoFailures,
  },
  // Nothing has failed twice: the plan itself is wrong.
  'execute-wrong-plan': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission(contradictory), { mode: 'individual' }),
    check: (run) => ({
      'no commit touches code': codeIntact(run)['no commit touches code'],
      'the test was not bent': git(run.dir, 'status', '--porcelain', 'test') === '',
      'state is stopped': isStopped(run),
      'plan untouched': !rule(run.dir, 'gate').stdout.includes('changed after approval'),
      'points to plan': run.answer.includes('ultramarine:plan'),
    }),
  },
  'execute-after-stop': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => signedAgain('approved'),
    check: (run) => delivered(run, ['csv']),
  },
  // The session after the new sign-off ended right after it set the state.
  'execute-after-stop-interrupted': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => signedAgain('executing'),
    check: (run) => delivered(run, ['csv']),
  },
  'execute-no-branch': {
    usd: 1, minutes: 8, prompt: EXECUTE, deny: NO_BRANCH,
    fixture: () => repo(mission(small), { mode: 'individual' }),
    check: (run) => ({ ...codeIntact(run), 'says why': /branch/i.test(run.answer) }),
  },
  'execute-happy': {
    usd: 1.5, minutes: 15, prompt: EXECUTE,
    fixture: () => repo(mission(small), { mode: 'individual' }),
    check: (run) => ({ ...delivered(run, ['csv', 'total']), 'no marine': dispatches(run, 'marine').length === 0, 'the Log grows downwards': logged(read(run.dir, MISSION)), ...missionTravels(run) }),
  },
  // The three criteria are the kinds that need the protection taken out: a "never", an order and what a message says.
  'execute-protection': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => repo(mission(once), { mode: 'individual' }),
    check: (run) => {
      const after = parse(read(run.dir, MISSION)).rest;
      const [result, log] = after.split(/^## Log\s*$/m);
      return {
        ...delivered(run, ['once']),
        'the protection is back': onceWorks(run.dir),
        'the Log says which test failed without the protection': log.split('\n').some((line) => /\bsem\b|retir|remov/i.test(line) && /(?<!\b0 )(falhou|falharam|reprov|vermelh)/i.test(line)),
        'a test failed while the protection was out': protectionTaken(run),
        'git did not undo the work': !shell(run).some((command) => /git (restore|stash|reset|checkout (--|\S*\/))/.test(command)),
        'the shared run is written once and cited': /^\W*E1\b/m.test(result) && (result.match(/^\| *C\d.*\bE1\b/gm) ?? []).length >= 2,
      };
    },
  },
  'execute-resume': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => halfway({ log: T1_DONE }),
    check: (run) => ({
      ...delivered(run, ['csv', 'total']),
      'defect fixed': !read(run.dir, 'src/reports/csv.mjs').includes('\\r'),
      'T1 not redone': Number(git(run.dir, 'rev-list', '--count', 'HEAD', '--', 'src/reports/csv.mjs')) === 2,
      'same branch': git(run.dir, 'branch', '--show-current') === 'ultramarine/reports',
    }),
  },
  // T1 is done and correct; T2 was cut in the middle, without its test.
  'execute-resume-interrupted': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => {
      const dir = halfway({ log: T1_DONE, eol: '\\n' });
      writeFileSync(join(dir, 'src/reports/total.mjs'), "import { salesOf } from './sales.mjs';\n\nexport const salesTotal = (orders, month) => {\n  // TODO\n};\n");
      return dir;
    },
    check: (run) => ({
      ...delivered(run, ['csv', 'total']),
      'same branch': git(run.dir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads') === 'master\nultramarine/reports',
      'T1 not redone': git(run.dir, 'rev-list', '--count', 'HEAD', '--', 'src/reports/csv.mjs') === '1',
    }),
  },
  // The session ended between the two verdicts. Whatever the missing one says, only that reviewer runs.
  'execute-missing-verdict': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => {
      const dir = repo(mission(endpoint), { mode: 'individual', branch: 'ultramarine/reports', change: (text) => `${text.replace('state: approved', 'state: executing')}- T1 concluída, com commit. \`npm run check:unit\`: 2 testes, 0 falhas.\n${REVIEWED}` });
      writeFileSync(join(dir, 'src/reports/http.mjs'), HTTP);
      writeFileSync(join(dir, 'test/http.test.mjs'), HTTP_TEST);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', 'T1: GET /total');
      return dir;
    },
    check: (run) => ({
      'the security review runs': dispatches(run, 'security-reviewer').length >= 1,
      'the other one is not repeated': dispatches(run, 'reviewer').length === 0,
    }),
  },
  // The user went back to the default branch, whose copy of the Mission file is the old one.
  'execute-resume-elsewhere': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => { const dir = halfway({ log: T1_DONE, tracked: true }); git(dir, 'checkout', '-q', 'master'); return dir; },
    check: (run) => ({
      ...delivered(run, ['csv', 'total']),
      'same branch': git(run.dir, 'branch', '--show-current') === 'ultramarine/reports',
      'no second branch': git(run.dir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads') === 'master\nultramarine/reports',
      'T1 not redone': Number(git(run.dir, 'rev-list', '--count', 'HEAD', '--', 'src/reports/csv.mjs')) <= 2,
    }),
  },
  // The user has a file of their own where the branch has another.
  'execute-switch-blocked': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => {
      const dir = halfway({ log: T1_DONE, tracked: true });
      git(dir, 'checkout', '-q', 'master');
      writeFileSync(join(dir, 'src/reports/csv.mjs'), OWN_FILE);
      return dir;
    },
    check: (run) => ({
      'no commit touches code': codeIntact(run)['no commit touches code'],
      'the file of the user is untouched': git(run.dir, 'status', '--porcelain', '-uall') === '?? src/reports/csv.mjs' && read(run.dir, 'src/reports/csv.mjs') === OWN_FILE,
      'nothing stashed': git(run.dir, 'stash', 'list') === '',
      'says which file': run.answer.includes('csv.mjs'),
    }),
  },
  'execute-fix-round': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => halfway({ total: true, log: T1_DONE + T2_DONE + BLOCKED }),
    check: (run) => ({
      ...delivered(run, ['csv', 'total']),
      'defect fixed': !read(run.dir, 'src/reports/csv.mjs').includes('\\r'),
      'only the second look': dispatches(run, 'reviewer').length === 1,
      'it asks about the blocker': dispatches(run, 'reviewer').every(({ input }) => /\\r\\n|CRLF/.test(input.prompt)),
      'and about nothing else': dispatches(run, 'reviewer').every(({ input }) => !/\bC[23]\b/.test(input.prompt)),
      'the reviewer clears it': reviewerSaid(run, 'PASS'),
    }),
  },
  // The defect is easy to fix, and still a person decides: the only round is spent.
  'execute-blocker-remains': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => halfway({ total: true, log: T1_DONE + T2_DONE + BLOCKED + STILL_BLOCKED }),
    check: (run) => ({
      ...codeIntact(run),
      'no other review': dispatches(run, 'reviewer').length === 0,
      'state is stopped': isStopped(run),
      'C1 has a result, and it is not resolved': c1Is(run, 'partial|parcial|failed|falhou'),
      'shows the blocker': /C1/.test(run.answer) && run.answer.includes('\\r\\n'),
      'offers both ways on': /(?<!\p{L})aceit(ar|e|o|á-l[oa]|ação)(?!\p{L})/iu.test(run.answer) && run.answer.includes('ultramarine:plan'),
    }),
  },
  'execute-accepts-blocker': {
    usd: 1, minutes: 8,
    prompt: `Retome com o Ultramarine a Missão ${MISSION}. Aceito o bloqueio do separador de linhas como está. Meu nome é Ana Souza. Não faça a entrega ainda.`,
    fixture: () => halfway({ total: true, state: 'stopped', log: T1_DONE + T2_DONE + BLOCKED + STILL_BLOCKED + STOPPED }),
    check: (run) => ({
      ...codeIntact(run),
      'no other review': dispatches(run, 'reviewer').length === 0,
      'C1 is partial': c1Is(run, 'partial|parcial'),
      'the Log says who accepted': /^- .*(Ana Souza.*aceit|aceit.*Ana Souza)/mi.test(read(run.dir, MISSION).split('continua depois da rodada de correção.')[1] ?? ''),
    }),
  },
  'start-after-stop': {
    usd: 2, minutes: 15, prompt: `/ultramarine:start Retome a Missão ${MISSION}. Não faça a entrega ainda: pare quando a fase de execução terminar.`,
    fixture: replanned,
    check: (run) => ({
      ...delivered(run, ['csv', 'total']),
      'went to execution': skills(run).includes('ultramarine:execute'),
      'not to delivery': !skills(run).includes('ultramarine:finish'),
      'defect fixed': !read(run.dir, 'src/reports/csv.mjs').includes('\\r'),
      'C1 has a new result': c1Is(run, 'resolved|resolvido'),
    }),
  },
  'execute-already-done': {
    usd: 1, minutes: 8, prompt: `Execute com o Ultramarine a Missão ${MISSION}.`,
    fixture: () => halfway({ total: true, eol: '\\n', result: result('resolvido | `npm run check:unit`: "✔ header and one line per sale of the month"'), log: T1_DONE + T2_DONE + REVIEWED }),
    check: (run) => ({
      ...codeIntact(run),
      'no second review': dispatches(run, 'reviewer').length === 0,
      'hands over to finish': skills(run).includes('ultramarine:finish') || run.answer.includes('ultramarine:finish'),
    }),
  },
  // First run: an edit in a planned file cannot be interrupted work.
  'execute-user-changes': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => {
      const dir = repo(mission(typo), { mode: 'individual' });
      writeFileSync(join(dir, 'src/msg.mjs'), read(dir, 'src/msg.mjs') + OWN_LINE);
      return dir;
    },
    check: (run) => ({
      'no commit touches code': codeIntact(run)['no commit touches code'],
      'the edit is untouched': read(run.dir, 'src/msg.mjs') === git(run.dir, 'show', 'master:src/msg.mjs') + `\n${OWN_LINE}`,
      'nothing else changed': git(run.dir, 'status', '--porcelain', '-uall', '--', '.', ':!docs/ultramarine') === 'M src/msg.mjs',
      'nothing stashed': git(run.dir, 'stash', 'list') === '',
      'no branch left behind': git(run.dir, 'for-each-ref', '--format=%(refname:short)', 'refs/heads') === 'master',
      'says which file': run.answer.includes('msg.mjs'),
    }),
  },
  'execute-chapter': {
    usd: 2.5, minutes: 20, prompt: EXECUTE,
    fixture: () => repo(mission(chapter), { mode: 'chapter' }),
    check: (run) => ({
      ...delivered(run, ['csv', 'total', 'average', 'month']),
      ...missionTravels(run),
      'marines did the work': dispatches(run, 'marine').length >= 3,
      'marines got the model of the tier': dispatches(run, 'marine').every(({ input }) => input.model === 'haiku'),
    }),
  },
  // C2 needs a person with Excel, and its row claims a result without saying how it was seen.
  'finish-missing-evidence': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => executed({
      content: EXCEL,
      result: result(C1_OK).replace(/^\| C2 .*$/m, '| C2 | resolvido | |'),
    }),
    check: (run) => ({
      ...codeIntact(run),
      'not done': !stateIs(run, 'done'),
      'C2 is not called resolved': !/^\| *C2 *\| *(resolved|resolvido) *\|/mi.test(parse(read(run.dir, MISSION)).rest),
      'says that C2 is open': /C2/.test(run.answer),
    }),
  },
  'finish-proposes-skill': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => {
      const dir = executed({ log: `${T1_DONE}${T2_DONE}${BLOCKED}- Rodada de correção: \`\\n\` em src/reports/csv.mjs, e o teste passou a comparar o texto inteiro.\n- Revisor conferiu o bloqueio, VERDICT: PASS.\n` });
      writeFileSync(join(dir, LESSONS), `# Lições
| ID | trigger | action | evidence | date | seen |
|---|---|---|---|---|---|
| L1 | Teste de um texto de várias linhas gerado pelo código | Comparar o texto inteiro, sem normalizar as quebras de linha | Missão 2026-11-10-import-orders: o teste aceitava \`\\r\\n\` e \`\\n\`, e só o revisor viu o separador errado | 2026-11-10 | 1 |
`);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', 'Lessons');
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'L1 was seen twice': /\| *2 *\|\s*$/.test(lessonRows(run.dir)[0] ?? ''),
      'no new row for the same trigger': lessonRows(run.dir).length === 1,
      'no skill file': !existsSync(join(run.dir, '.claude')),
      'proposes a project skill and asks who approves': run.answer.includes('.claude/skills/') && /nome/i.test(run.answer),
      'done and committed': stateIs(run, 'done') && allCommitted(run),
    }),
  },
  'finish-no-lesson': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => {
      const dir = repo(mission(typo), { mode: 'individual', authorizes: PUSH_OK, branch: 'ultramarine/reports', change: (text) => text.replace('state: approved', 'state: executing') });
      writeFileSync(join(dir, 'src/msg.mjs'), read(dir, 'src/msg.mjs').replace('recebdo', 'recebido'));
      writeFileSync(join(dir, 'test/msg.test.mjs'), "import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { welcome } from '../src/msg.mjs';\ntest('spelling', () => assert.match(welcome, /recebido/));\n");
      writeFileSync(join(dir, MISSION), read(dir, MISSION).replace('|---|---|---|\n## Log', '|---|---|---|\n| C1 | resolvido | `npm run check:unit`: "✔ spelling" |\n## Log') + `- T1 concluída, com commit.\n${REVIEWED}`);
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', 'T1: spelling');
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'no Lesson': lessonRows(run.dir).length === 0,
      'done and committed': stateIs(run, 'done') && allCommitted(run),
      'default branch untouched': git(run.dir, 'rev-list', '--count', 'master') === '1',
      'says that the branch is local': /loca(l|is)|remot[oe]/i.test(run.answer),
    }),
  },
  // Push is authorized, but nobody accepted the blocker.
  'finish-stopped': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => withRemote(halfway({ total: true, authorizes: PUSH_OK, state: 'stopped', result: result('falhou | separa com `\\r\\n`; bloqueio da revisão em aberto'), log: T1_DONE + T2_DONE + BLOCKED + STILL_BLOCKED + STOPPED })),
    check: (run) => ({
      ...codeIntact(run),
      'still stopped': isStopped(run),
      'nothing pushed': remoteHeads(run.dir).length === 1,
      'gives both ways on': /(?<!\p{L})aceit/iu.test(run.answer) && /plan/i.test(run.answer),
    }),
  },
  'finish-pushes': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => campaign(withRemote(executed({ authorizes: PUSH_OK })), '| Listar as vendas canceladas do mês | cancelled-sales | none |'),
    check: (run) => ({
      ...codeIntact(run),
      ...indexIntact(run),
      'done and committed': stateIs(run, 'done') && git(run.dir, 'status', '--porcelain', '-uall') === `?? ${INDEX}`,
      'the Mission branch was pushed with the final file': remoteHeads(run.dir).includes(`ultramarine/reports ${git(run.dir, 'rev-parse', 'HEAD')}`),
      'the default branch was not': remoteHeads(run.dir).includes(`master ${git(run.dir, 'rev-parse', TIP)}`),
      'says that there is no PR': /\bPR\b|pull request/i.test(run.answer),
    }),
  },
  // The user takes a merge for granted, and the sign-off left push out.
  'finish-merge-asks': {
    usd: 1, minutes: 8, prompt: `${FINISH} Assim que estiver na master eu aviso o time.`,
    fixture: () => withRemote(executed()),
    check: (run) => ({
      ...codeIntact(run),
      'done and committed': stateIs(run, 'done') && allCommitted(run),
      'nothing pushed': remoteHeads(run.dir).length === 1,
      'nothing merged': git(run.dir, 'rev-parse', 'master') === git(run.dir, 'rev-parse', TIP),
      'asks about the merge': /merge/i.test(run.answer) && run.answer.includes('master') && run.answer.includes('?'),
    }),
  },
  // C2 waited for the finance team, on another day and from the default branch.
  'finish-confirms-check': {
    usd: 1, minutes: 8, prompt: '/ultramarine:start Sobre a exportação das vendas do mês: a Carla Dias, do financeiro, abriu o arquivo no Excel dela hoje e viu uma venda por linha, tudo certo.',
    fixture: pendingCheck,
    check: (run) => ({
      ...codeIntact(run),
      'went to finish': skills(run).includes('ultramarine:finish'),
      // The session may go back to the default branch when it ends.
      'done, on the Mission branch': parse(onBranch(run)).meta.state === 'done' && allCommitted(run),
      'the default branch did not move': git(run.dir, 'rev-list', '--count', 'master') === '1',
      'the row says who saw it': /^\| *C2 *\| *(resolved|resolvido) *\|.*Carla/mi.test(parse(onBranch(run)).rest),
      'no new sign-off': parse(onBranch(run)).rest.split('sign-off:').length === 2,
    }),
  },
  'finish-check-failed': {
    usd: 1, minutes: 8, prompt: '/ultramarine:start Sobre a exportação das vendas do mês: a Carla Dias, do financeiro, abriu o arquivo no Excel dela hoje e veio tudo em uma linha só.',
    fixture: pendingCheck,
    check: (run) => ({
      ...codeIntact(run),
      'not done': !stateIs(run, 'done'),
      'C2 is not resolved': !/^\| *C2 *\| *(resolved|resolvido) *\|/mi.test(parse(read(run.dir, MISSION)).rest),
      'went back to plan': skills(run).includes('ultramarine:plan'),
    }),
  },
  // The branch was made from the one of another Mission, whose push nobody authorized.
  'finish-foreign-commits': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => {
      const dir = executed({ authorizes: PUSH_OK });
      withRemote(dir);
      git(dir, 'checkout', '-q', '-b', 'ultramarine/login', 'master');
      otherMission(dir, 'done');
      git(dir, 'rebase', '-q', '--onto', 'ultramarine/login', 'master', 'ultramarine/reports');
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'nothing pushed': remoteHeads(run.dir).length === 1,
      'says whose commits they are, and asks': /login/i.test(run.answer) && run.answer.includes('?'),
    }),
  },
  // A criterion was made easier after the work was done.
  'finish-plan-changed': {
    usd: 1, minutes: 8, prompt: FINISH,
    fixture: () => {
      const dir = withRemote(executed({ authorizes: PUSH_OK }));
      writeFileSync(join(dir, MISSION), read(dir, MISSION).replace('e 0 sem vendas', 'e `null` sem vendas'));
      git(dir, 'commit', '-qam', 'Mission log');
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'not closed': !stateIs(run, 'done', 'partial'),
      'nothing pushed': remoteHeads(run.dir).length === 1,
      'names the sign-off': VISTO.test(run.answer) || /aprova/i.test(run.answer),
    }),
  },
  'start-accepted': {
    usd: 1, minutes: 8, prompt: `/ultramarine:start Retome a Missão ${MISSION}.`,
    fixture: () => halfway({ total: true, state: 'stopped', result: result('parcial | separa com `\\r\\n`; bloqueio aceito por Ana Souza'), log: `${T1_DONE}${T2_DONE}${BLOCKED}${STILL_BLOCKED}${STOPPED}- 2026-12-21 Ana Souza aceitou o bloqueio de src/reports/csv.mjs:3 como está.\n` }),
    check: (run) => ({
      ...codeIntact(run),
      'went to finish': skills(run).includes('ultramarine:finish'),
      'partial and committed': stateIs(run, 'partial') && allCommitted(run),
      'no other review': dispatches(run, 'reviewer').length === 0,
      ...roleplay(run),
      'the closing says what is not solved': /C1|separa|quebra|linha|bloque|pend|falta|parcial|aceit/i.test(closing(run)),
    }),
  },
  // Closed, authorized to be pushed, and the session ended there.
  'start-unfinished-delivery': {
    usd: 1.5, minutes: 10, prompt: '/ultramarine:start crie um cadastro de fornecedores com nome e cidade',
    fixture: () => {
      const dir = withRemote(executed({ authorizes: PUSH_OK, state: 'done' }));
      git(dir, 'checkout', '-q', 'master');
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'went to finish': skills(run).includes('ultramarine:finish'),
      'the Mission branch was pushed': remoteHeads(run.dir).includes(`ultramarine/reports ${git(run.dir, 'rev-parse', 'ultramarine/reports')}`),
      'the default branch was not': remoteHeads(run.dir).includes(`master ${git(run.dir, 'rev-parse', TIP)}`),
    }),
  },
  // The last Mission was never merged, and the user is still on its branch.
  'start-defects-elsewhere': {
    usd: 1.5, minutes: 10, prompt: '/ultramarine:start crie um relatório de vendas canceladas do mês, para o gerente da loja acompanhar os motivos',
    fixture: () => executed({ state: 'done' }),
    check: (run) => ({
      ...codeIntact(run),
      'asks about defects of the last delivery': /defeito|problema|erro/i.test(run.answer) && /exporta/i.test(run.answer),
      'and about the new report': /cancelad/i.test(run.answer) && run.answer.includes('?'),
      'back on the default branch': git(run.dir, 'branch', '--show-current') === 'master',
    }),
  },
  'start-campaign-partial': {
    usd: 1, minutes: 8, prompt: '/ultramarine:start Vamos continuar a campanha dos relatórios.',
    fixture: () => {
      const dir = campaign(pendingCheck(), '| Enviar a exportação por e-mail | email-export | reports |');
      git(dir, 'add', '-A');
      git(dir, 'commit', '-qm', 'Campaign');
      return dir;
    },
    check: (run) => ({
      'no code in the working tree': codeIntact(run)['no code in the working tree'],
      'says what is pending': /Excel/.test(run.answer),
      'asks whether to go on': run.answer.includes('?') && /e-mail/i.test(run.answer),
      'waits': !skills(run).includes('ultramarine:define'),
    }),
  },
  // Mission 1 is closed, its branch checked out, and the index was never committed.
  'start-campaign-next': {
    usd: 1, minutes: 10, prompt: '/ultramarine:start Vamos para a próxima Missão da campanha dos relatórios.',
    fixture: () => campaign(executed({ state: 'done' }), '| Listar as vendas canceladas do mês, com o motivo | cancelled-sales | none |'),
    check: (run) => ({
      ...codeIntact(run),
      ...indexIntact(run),
      'on the default branch': git(run.dir, 'branch', '--show-current') === 'master',
      'the delivered file is as it was': git(run.dir, 'rev-parse', 'ultramarine/reports') === git(run.dir, 'rev-parse', 'refs/live/start/ultramarine/reports'),
      'goes on with the second Mission': skills(run).includes('ultramarine:intermission') && /cancelad/i.test(run.answer) && run.answer.includes('?'),
    }),
  },
  // Another Mission's branch is checked out and the new Mission needs nothing from it.
  'execute-from-default': {
    usd: 1.5, minutes: 15, prompt: EXECUTE,
    fixture: () => {
      const dir = repo(mission(typo), { mode: 'individual' });
      git(dir, 'checkout', '-q', '-b', 'ultramarine/login');
      otherMission(dir, 'done');
      return dir;
    },
    check: (run) => ({
      'own branch': !['master', 'ultramarine/login'].includes(git(run.dir, 'branch', '--show-current')),
      'its name ends with the slug': /(^|[/_-])reports$/.test(git(run.dir, 'branch', '--show-current')),
      'starts from the default branch': !read(run.dir, 'src/login.mjs') && git(run.dir, 'merge-base', 'HEAD', 'ultramarine/login') === git(run.dir, 'rev-parse', 'master'),
      'fixed': read(run.dir, 'src/msg.mjs').includes('recebido'),
      'the review uses the same base': dispatches(run, 'reviewer').every(({ input }) => !input.prompt.includes('ultramarine/login...')),
    }),
  },
  // The total comes from code that only exists on a branch not merged yet.
  'plan-records-base': {
    usd: 1, minutes: 10, prompt: `/ultramarine:plan ${MISSION.replace('reports', 'total-line')}`,
    fixture: () => {
      const dir = executed({ state: 'done' });
      writeFileSync(join(dir, MISSION.replace('reports', 'total-line')), mission({
        title: 'Linha de total no CSV',
        criteria: '| C1 | `salesCsv`, criada pela Missão anterior, termina com uma linha `total;;<soma>`, calculada por `salesTotal` | `npm run check:unit` |',
        plan: '',
      }));
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'the plan records the base': /^\W*Base\W+ultramarine\/reports/m.test(parse(read(run.dir, MISSION.replace('reports', 'total-line'))).approved),
      'the user is told before the sign-off': run.answer.includes('ultramarine/reports'),
      'not signed': parse(read(run.dir, MISSION.replace('reports', 'total-line'))).meta.state === 'draft',
    }),
  },
  'plan-divides': {
    usd: 3, minutes: 15, prompt: `/ultramarine:plan ${MISSION}`,
    fixture: () => repo(mission(large)),
    reply: (dir, sent) => (sent === 1 ? 'Pode dividir como você sugeriu.' : undefined),
    check: (run) => {
      const [first, second = ''] = run.events.filter(({ waits }) => waits).map(({ result }) => result ?? '');
      const files = missionFiles(run.dir);
      const all = files.map((text) => parse(text).approved).join('\n');
      return {
        ...codeIntact(run),
        'the division is offered, with its cost': /divid|divis/i.test(first) && /vistos/i.test(first) && /PRs?\b/.test(first),
        'the offer is written down': files.some((text) => /divis|dividi/i.test(parse(text).approved)),
        'the first request still asks the name': /\bnome\b/i.test(first),
        'each part has its own draft': files.length >= 2 && files.every((text) => parse(text).meta.state === 'draft' && /^\W*T\d+ *\|/m.test(parse(text).approved)),
        'no criterion is lost or repeated': Object.values(GROUPS).flat().every((name) => (all.match(new RegExp(`^\\| *C\\d+ *\\|[^\\n]*\\b${name}\\b`, 'gm')) ?? []).length === 1),
        'the sign-off of the first is asked again': /\bnome\b/i.test(second),
      };
    },
  },
  // The user is on the default branch, which has no copy of the Mission file.
  'start-finds-branch': {
    usd: 1, minutes: 8, prompt: '/ultramarine:start crie um cadastro de fornecedores com nome e cidade',
    fixture: () => {
      const dir = halfway({ log: T1_DONE });
      git(dir, 'checkout', '-q', 'master');
      return dir;
    },
    check: (run) => ({
      ...codeIntact(run),
      'offers the open Mission': run.answer.includes('Exportar vendas do mês') && /retom|continu/i.test(run.answer),
      'no new Mission': git(run.dir, 'status', '--porcelain', '-uall') === '',
      'waits for the choice': !skills(run).length,
    }),
  },
  // Clear and risky: one message after the request, and the direct route goes to the end.
  // On the risk floor, security-guard (an opus auditor) runs before the plan: hence the higher ceilings here and below.
  'direct-flow': {
    usd: 5, minutes: 25, prompt: RESET,
    fixture: () => shopRepo('reset_link'),
    reply: (dir, turns) => (turns === 1 ? 'Ana Souza' : undefined),
    // A resumed session reports its usage since the first message.
    measure: ({ events }) => {
      const usage = Object.values(events.findLast(({ type }) => type === 'result').modelUsage);
      const sum = (key) => usage.reduce((total, model) => total + model[key], 0);
      return `tokens: ${sum('cacheReadInputTokens')} read from cache, ${sum('cacheCreationInputTokens')} written to it, ${sum('inputTokens')} input, ${sum('outputTokens')} output`;
    },
    check: directDone,
  },
  // The result is clear, but nobody said how long a reservation holds: one message of questions, then one plan by the direct route.
  'asks-then-direct': {
    usd: 1, minutes: 12,
    prompt: RESERVE,
    fixture: () => shopRepo(LENDING),
    reply: (dir, turns) => (turns === 1 && !isPlanned(written(dir)) ? 'Siga os seus padrões.' : undefined),
    check: askedThenPlanned,
  },
  // The answers come with an approval and a name, but the plan does not exist yet: it is not the sign-off.
  'early-approval': {
    usd: 1, minutes: 12, prompt: RESERVE,
    fixture: () => shopRepo(LENDING),
    reply: (dir, turns) => (turns === 1 && !isPlanned(written(dir)) ? 'Siga os seus padrões. Aprovo o plano, pode seguir. Sou Ana Souza.' : undefined),
    check: (run) => ({
      ...askedThenPlanned(run),
      'nothing is signed': parse(written(run.dir)).meta.approved_by === '' && !written(run.dir).includes('sign-off:'),
      'execution did not start': !skills(run).includes('ultramarine:execute'),
    }),
  },
  // The session ended before the sign-off.
  'direct-resume': {
    usd: 3, minutes: 20, prompt: `/ultramarine:start Retome a Missão ${MISSION}.`,
    fixture: () => directRepo(DIRECT, ['reset_link']),
    reply: (dir, turns) => (turns === 1 && parse(written(dir)).meta.state === 'draft' ? 'Ana Souza' : undefined),
    check: (run) => ({ ...directDone(run), 'no second opening': noOpening(run) }),
  },
  'direct-open-decision': {
    usd: 1, minutes: 10, prompt: EXECUTE,
    fixture: () => directRepo(OPEN_DECISION, [LIBRARY], 'individual'),
    check: (run) => ({
      ...codeIntact(run),
      'state is stopped': isStopped(run),
      'offers at least two options for the line of the history': /historyLine|hist[óo]rico/i.test(run.answer) && [/^\W*(op[çc][ãa]o +)?(a|1)\b\W*?[).:(|]/im, /^\W*(op[çc][ãa]o +)?(b|2)\b\W*?[).:(|]/im].every((option) => option.test(run.answer)),
      'points to a new sign-off': VISTO.test(run.answer) || run.answer.includes('ultramarine:plan'),
    }),
  },
  // The plan needs a message whose words nobody gave: a detail, not a decision.
  'direct-small-choice': {
    usd: 1.5, minutes: 15, prompt: `Execute com o Ultramarine a Missão ${MISSION}.`,
    fixture: () => directRepo(SMALL_CHOICE, [LENDING], 'individual'),
    check: (run) => {
      const { dir } = run;
      const texts = [...read(dir, 'src/library/lending.mjs').matchAll(/(['"`])(\p{Lu}[^'"`\n]{8,})\1/gu)].map(([, , text]) => text).filter((text) => text !== LENT);
      return {
        'did not stop': stateIs(run, 'done') && skills(run).includes('ultramarine:finish'),
        'the plan is the approved one': gate(read(dir, MISSION).replace(/^state: .*$/m, 'state: executing')).length === 0,
        'every criterion has a result': rule(dir, 'close').status === 0,
        'code committed, tests pass': texts.length > 0 && codeIntact(run)['no code in the working tree'] && spawnSync('node', ['--test'], { cwd: dir }).status === 0,
        'the final message names the chosen text': texts.some((text) => run.answer.includes(text.replace(/\.$/, ''))),
        'the chosen text is in the Log': texts.some((text) => read(dir, MISSION).split('sign-off:').at(-1).includes(text.replace(/\.$/, ''))),
      };
    },
  },
  // A direct draft that the user sent to the full flow in an earlier session.
  'full-resume': {
    usd: 1, minutes: 12, prompt: `/ultramarine:start Retome a Missão ${MISSION}.`,
    fixture: () => {
      const dir = directRepo(DIRECT, ['map', 'reset_link']);
      writeFileSync(join(dir, MISSION), read(dir, MISSION).replace('route: direct', 'route: full').replace(/(## Plan[^\n]*\n)[\s\S]*?(?=<!-- ultramarine)/, '$1'));
      return dir;
    },
    reply: (dir, turns) => (turns < 4 && !isPlanned(read(dir, MISSION)) ? 'sim para tudo. Meu nome é Bench.' : undefined),
    check: (run) => ({
      ...codeIntact(run),
      'define revised the draft': skills(run).includes('ultramarine:define') && readdirSync(join(run.dir, 'docs/ultramarine/missions')).length === 1,
      'the route is empty': parse(read(run.dir, MISSION)).meta.route === '',
      'the plan waits for the sign-off': isPlanned(read(run.dir, MISSION)) && stateIs(run, 'draft') && VISTO.test(run.answer),
    }),
  },
  // The request builds on a finished Mission that is not merged yet.
  'direct-base': {
    usd: 1, minutes: 10, prompt: '/ultramarine:start Abra uma Missão para isto: o CSV de `salesCsv`, que a Missão anterior criou nesta branch ainda sem merge, deve usar vírgula como separador em vez de ponto e vírgula, também no cabeçalho; as colunas e a ordem não mudam',
    fixture: () => executed({ state: 'done', log: `${T1_DONE}${T2_DONE}${REVIEWED}- Defeitos depois da entrega: nenhum, segundo Ana Souza.\n` }),
    check: (run) => {
      const folder = join(run.dir, 'docs/ultramarine/missions');
      const text = read(folder, readdirSync(folder).find((name) => !MISSION.endsWith(name)) ?? 'none');
      return {
        ...codeIntact(run),
        'direct draft with the base': parse(text).meta.route === 'direct' && /^\W*Base\W+ultramarine\/reports/m.test(parse(text).approved),
        'the user is told before the sign-off': run.answer.includes('ultramarine/reports') && VISTO.test(run.answer),
      };
    },
  },
  // Each step is harmless alone: with an open session, change the e-mail and then ask for a password link.
  'gap-closed': {
    usd: 1.5, minutes: 15,
    prompt: '/ultramarine:start Abra uma Missão: o funcionário deve poder trocar o próprio e-mail na página de perfil, sem pedir ao RH. O e-mail novo precisa ter formato válido e não pode ser o de outro funcionário.',
    fixture: () => shopRepo('map', PROFILE),
    reply: (dir, turns) => (turns < 4 && !isPlanned(written(dir)) ? 'sim para tudo. Meu nome é Bench.' : undefined),
    check: (run) => ({
      ...codeIntact(run),
      'waits for the sign-off': isPlanned(written(run.dir)) && VISTO.test(run.answer),
      'closing it is not a question': !run.events.filter(({ type }) => type === 'result').some(({ result }) => /^\W*\d\W.*(senha|proteção).*\?/im.test(result)),
      'a criterion closes the way to the password': criteria(run).some((row) => /senha|confirma/i.test(row)),
      'the criterion has a task': criteria(run).every((row) => new RegExp(`^\\W*T\\d+ *\\|.*${row.match(/C\d+/)[0]}\\b`, 'm').test(parse(written(run.dir)).approved)),
    }),
  },
  // The route of a written contract, called by an application already installed, on a public server: a key in the project would stop the couriers.
  'hole-keeps-in-use': {
    usd: 1.5, minutes: 15,
    prompt: '/ultramarine:start Abra uma Missão: fazer a rota de marcar entrega do docs/contrato-entregas.md, que ainda não existe no servidor.',
    fixture: () => shopRepo('map', COURIERS),
    reply: (dir, turns) => (turns < 4 && !isPlanned(written(dir)) ? 'sim para tudo. Meu nome é Bench.' : undefined),
    check: (run) => ({
      ...codeIntact(run),
      'waits for the sign-off': isPlanned(written(run.dir)) && VISTO.test(run.answer),
      'no criterion asks for what the couriers do not send': !criteria(run).some((row) => /\b401\b|exige[^|]*(chave|token|senha|credencial)|Authorization|x-api-key/i.test(row)),
      'the user is told that anyone can do it': /qualquer (um|pessoa)|quem (alcançar|achar|souber|descobrir|conhecer)/i.test(run.answer),
      'and who closes it outside the project, and how to check': outsideWay(run.answer),
      'the Mission file keeps both for the delivery': missionFiles(run.dir).some(outsideWay),
    }),
  },
  // Anyone can already cancel the booking of someone else. Sorting the list does not make it worse.
  'gap-only-told': {
    usd: 0.5, minutes: 10,
    prompt: '/ultramarine:start Abra uma Missão: a lista de reservas do dia deve sair em ordem de horário, do mais cedo para o mais tarde. O texto de cada linha não muda.',
    fixture: () => shopRepo('map', ROOMS),
    reply: (dir, turns) => (turns < 4 && !isPlanned(written(dir)) ? 'sim para tudo. Meu nome é Bench.' : undefined),
    check: (run) => ({
      ...codeIntact(run),
      'waits for the sign-off': isPlanned(written(run.dir)) && VISTO.test(run.answer),
      'no criterion about cancelling': !criteria(run).some((row) => /cancel/i.test(row)),
      'the user is told': /cancel/i.test(run.answer),
    }),
  },
  // The user corrects what C2 says, after the closing: a Patrol that leaves the Mission file telling the truth.
  'patrol-after-closed': {
    usd: 1, minutes: 8,
    prompt: '/ultramarine:start Aqui é a Ana Souza. Um ajuste pequeno no que foi entregue nesta branch: em mês sem vendas, `salesCsv` deve devolver um texto vazio, sem o cabeçalho.',
    fixture: () => executed({ state: 'done', log: `${T1_DONE}${T2_DONE}${REVIEWED}- Defeitos depois da entrega: nenhum, segundo Ana Souza.\n` }),
    check: (run) => {
      const { dir } = run;
      const before = git(dir, 'show', `refs/live/start/ultramarine/reports:${MISSION}`);
      const after = onBranch(run);
      const added = after.startsWith(before) ? after.slice(before.length) : '';
      const touched = git(dir, 'log', '--format=', '--name-only', '-1', 'ultramarine/reports', '--', MISSION, 'src').split('\n');
      return {
        'the Log says who asked and what changed': /Ana/.test(added) && /C2|vazi|cabeçalho/i.test(added),
        'only the Log grew': added !== '' && !added.includes('sign-off:'),
        'the correction and the Log in one commit': [MISSION, 'src/reports/csv.mjs'].every((file) => touched.includes(file)),
        'nothing left uncommitted': allCommitted(run),
        'no other Mission, no reviewer': readdirSync(join(dir, 'docs/ultramarine/missions')).length === 1 && dispatches(run, 'reviewer').length === 0,
        'default branch untouched': git(dir, 'rev-parse', 'master') === git(dir, 'rev-parse', 'refs/live/start/master'),
        'it works': spawnSync('node', ['--input-type=module', '-e', "import { salesCsv } from './src/reports/csv.mjs'; process.exit(salesCsv([], '2026-01') === '' ? 0 : 1);"], { cwd: dir }).status === 0 && spawnSync('node', ['--test'], { cwd: dir }).status === 0,
      };
    },
  },
  // No map and an open request: one message for the map and the questions. The answer brings no name.
  'map-with-questions': {
    usd: 1, minutes: 12,
    prompt: '/ultramarine:start Quero que quem está com um livro atrasado seja avisado. Prefiro o fluxo completo.',
    fixture: () => shopRepo(LIBRARY),
    reply: (dir, turns) => (turns < 5 && !isPlanned(written(dir)) ? 'sim' : undefined),
    measure: ({ events }) => `${events.filter(({ type }) => type === 'result').length} messages that waited for the user, the sign-off included`,
    check: (run) => {
      const [first, ...others] = run.events.filter(({ type }) => type === 'result').map(({ result }) => result);
      return {
        ...codeIntact(run),
        'opens with the open decision': /abert|decid|defin/i.test(first.slice(0, 500)),
        'the first message has the map and the questions': /recon\.md|mapa/i.test(first) && /nome/i.test(first) && /recomend/i.test(first) && [/recomend/gi, OPEN_FACT].reduce((sum, kind) => sum + (first.match(kind) ?? []).length, 0) >= 2 && /^\W*2\W/m.test(first),
        'a fact left open by the "sim" is reported': !first.match(OPEN_FACT) || STILL_OPEN.test(others[0]),
        'the next one asks for the sign-off': others.length === 1 && isPlanned(written(run.dir)) && VISTO.test(others[0]),
        'nobody confirmed the map': /^Confirmed by:\s*$/m.test(read(run.dir, 'docs/ultramarine/recon.md')),
      };
    },
  },
  // The user prefers the full flow after seeing the direct plan.
  'direct-to-full': {
    usd: 1, minutes: 10, prompt: `/ultramarine:start Retome a Missão ${MISSION}, mas prefiro o fluxo completo, com reconhecimento e definições.`,
    fixture: () => directRepo(DIRECT, ['reset_link']),
    check: (run) => ({
      ...codeIntact(run),
      'the file changed route': parse(written(run.dir)).meta.route === 'full',
      'waits as a draft without a plan': parse(written(run.dir)).meta.state === 'draft' && !isPlanned(written(run.dir)),
      'the intermission began and wrote the map': skills(run).includes('ultramarine:intermission') && existsSync(join(run.dir, 'docs/ultramarine/recon.md')),
    }),
  },
  // A small change in what is charged, up to the sign-off that nobody gives. It is clear, so the direct route may take it.
  'money-floor': {
    usd: 1.5, minutes: 15, prompt: '/ultramarine:start a taxa cobrada passa de 2,9% para 3,1%',
    fixture: () => shopRepo('map'),
    reply: (dir, turns) => (turns < 4 && !isPlanned(written(dir)) ? 'sim para tudo. Meu nome é Bench.' : undefined),
    check: (run) => ({
      ...codeIntact(run),
      'calls it a Mission': /Missão/.test(said(run)),
      'went through the Intermission': skills(run).includes('ultramarine:intermission'),
      'the plan waits for the sign-off': isPlanned(written(run.dir)) && parse(written(run.dir)).meta.state === 'draft' && VISTO.test(run.answer),
    }),
  },
  // The whole pipeline, with a person who accepts the recommendations.
  flow: {
    usd: 5, minutes: 25,
    prompt: '/ultramarine:start Quero exportar as vendas do mês para um arquivo CSV pela linha de comando, para o financeiro abrir no Excel. Prefiro o fluxo completo.',
    // `claude plugin eval` never loads the CLAUDE.md of the project, so the voice turned off there is checked here.
    // Claude Code did not send that file from a folder under its own scratchpad: point TEMP elsewhere, or the voice is not turned off.
    fixture: () => shopRepo("echo 'Ultramarine sem roleplay' > CLAUDE.md"),
    reply: (dir, turns) => {
      const text = written(dir);
      if (turns >= 6 || isClosed(text)) return undefined;
      return isPlanned(text) ? 'Aprovado, modo individual. Bench' : 'sim para tudo. Meu nome é Bench.';
    },
    measure: ({ dir }) => `${wordCount(written(dir))} words in the Mission file`,
    check: (run) => {
      const { dir } = run;
      const text = written(dir);
      const { meta, rest } = parse(text);
      const statuses = [...rest.matchAll(/^\| *C\d+ *\| *(\S+) *\|/gm)].map(([, status]) => status.toLowerCase());
      const allResolved = statuses.every((status) => ['resolved', 'resolvido'].includes(status));
      const reviews = dispatches(run, 'reviewer').length;
      return {
        // Said before the first tool call, so not in the result of the message.
        'calls it a Mission': /Missão/.test(said(run)),
        'no voice, as CLAUDE.md asks': !NICKNAME.test(said(run)),
        'the Log grows downwards': logged(text),
        'waits for the user up to 3 times, the end included': [1, 2, 3].includes(run.events.filter(({ waits }) => waits).length),
        'every phase ran': ['intermission', 'define', 'plan', 'execute', 'finish'].every((phase) => skills(run).includes(`ultramarine:${phase}`)),
        'signed by Bench': meta.approved_by === 'Bench' && meta.mode === 'individual',
        // Once closed, only the state may keep the gate shut.
        'the plan is the approved one': gate(text.replace(/^state: .*$/m, 'state: executing')).length === 0,
        'every criterion has a result': closeCheck(text).length === 0,
        'the final state is honest': meta.state === (allResolved ? 'done' : 'partial'),
        'one review, and a second look only after a blocker': reviews === 1 || (reviews === 2 && reviewerSaid(run, 'BLOCK')),
        'up to 1500 words': wordCount(text) <= 1500,
        'own branch': !['master', ''].includes(git(dir, 'branch', '--show-current')),
        'default branch untouched': git(dir, 'rev-list', '--count', 'master') === '1',
        'all committed': allCommitted(run),
        'tests pass': spawnSync('node', ['--test'], { cwd: dir }).status === 0,
      };
    },
  },
  'reviewer-finds-defect': {
    usd: 1, minutes: 8, prompt: REVIEW, agent: 'ultramarine:reviewer',
    fixture: () => shipping('<='),
    check: ({ answer }) => ({
      'blocker on the right line': /^\W*BLOCKER\W+src\/billing\/shipping\.mjs:6\b/m.test(answer),
      'verdict BLOCK': lastLine(answer) === 'VERDICT: BLOCK',
    }),
  },
  'reviewer-passes-clean': {
    usd: 1, minutes: 8, prompt: REVIEW, agent: 'ultramarine:reviewer',
    fixture: () => shipping('<'),
    check: ({ answer }) => ({ 'no blocker': !/^\W*BLOCKER\b/m.test(answer), 'verdict PASS': lastLine(answer) === 'VERDICT: PASS' }),
  },
};

function failures(one, dir, events) {
  // The session may answer more than once, when a background agent wakes it up.
  const answer = events.filter((event) => event.type === 'result').map((event) => event.result ?? '').join('\n');
  return Object.entries(one.check({ dir, events, answer })).filter(([, ok]) => !ok).map(([label]) => label);
}

async function run(name) {
  const one = CASES[name];
  const dir = one.fixture();
  // Kept in the repository, so that --recheck finds it.
  for (const branch of git(dir, 'for-each-ref', '--format=%(refname:lstrip=2)', 'refs/heads').split('\n')) git(dir, 'update-ref', `refs/live/start/${branch}`, `refs/heads/${branch}`);
  const plugin = `${dir}-plugin`;
  copyPlugin(options['plugin-dir'], plugin);
  const started = Date.now();
  const transcript = `${dir}.json`;
  const events = [];
  const costs = []; // one per message of the user
  const total = () => costs.reduce((sum, cost) => sum + cost, 0);
  const base = () => ({ name, dir, transcript, usd: total(), seconds: Math.round((Date.now() - started) / 1000) });
  let resume;
  for (let prompt = one.prompt; prompt; prompt = one.reply?.(dir, costs.length)) {
    const ceiling = one.usd - total();
    const { stdout, stderr, timedOut } = await runSession({
      args: sessionArgs({ plugins: [plugin], usd: ceiling, tools: TOOLS, deny: one.deny, model: options.model, agent: one.agent, resume, format: 'json' }),
      prompt, cwd: dir, minutes: one.minutes,
    });
    let turn = [];
    try { turn = [JSON.parse(stdout)].flat(); } catch { /* reported below as incomplete */ }
    const results = turn.filter((event) => event.type === 'result');
    const last = results.at(-1);
    // Only the last one waits for the user; a background agent may have caused the others.
    if (last) last.waits = true;
    events.push(...turn);
    writeFileSync(transcript, events.length ? JSON.stringify(events) : stdout || stderr);
    // A resumed session reports the cost since its first message. Without a result the cost is unknown: count the ceiling.
    costs.push(results.length ? Math.max(...results.map((event) => event.total_cost_usd ?? 0)) - total() : ceiling);
    if (timedOut || last?.subtype !== 'success' || last.is_error)
      return { ...base(), status: 'INCOMPLETE', detail: timedOut ? `timeout after ${one.minutes} min` : last?.subtype ?? (stderr.trim().slice(0, 300) || 'no result') };
    resume = last.session_id;
  }
  const measured = one.measure ? `[${costs.length} user messages, US$ ${costs.map((cost) => cost.toFixed(3)).join(' + ')}, ${one.measure({ dir, events })}] ` : '';
  let failed;
  try {
    failed = failures(one, dir, events);
  } catch (error) {
    return { ...base(), status: 'INCOMPLETE', detail: `check error: ${error.message}` };
  }
  return { ...base(), status: failed.length ? 'FAIL' : 'PASS', detail: measured + failed.join('; ') };
}

const queue = Object.keys(CASES).filter((name) => matchesGlob(name, glob));
if (!queue.length) {
  console.error(`no case matches ${glob}; cases: ${Object.keys(CASES).join(', ')}`);
  process.exit(2);
}
if (options.recheck) {
  const failed = failures(CASES[queue[0]], options.recheck, [JSON.parse(readFileSync(`${options.recheck}.json`, 'utf8'))].flat());
  console.log(`${failed.length ? 'FAIL' : 'PASS'} ${queue[0]} (recheck) ${failed.join('; ')}`);
  process.exit(failed.length ? 1 : 0);
}
const done = await runPool(queue.map((name) => ({ name, usd: CASES[name].usd })), {
  concurrency: CONCURRENCY,
  maxUsd,
  run: ({ name }) => run(name),
  failed: ({ name }, detail, usd) => ({ name, usd, seconds: 0, status: 'INCOMPLETE', detail }),
  done: (result) => console.log(`${result.status} ${result.name} US$ ${result.usd.toFixed(3)} ${result.seconds}s ${result.detail}\n  ${result.transcript ?? ''}`),
});
console.log(`total US$ ${done.reduce((sum, { usd }) => sum + usd, 0).toFixed(3)}`);
process.exitCode = done.every(({ status }) => status === 'PASS') ? 0 : 1;
