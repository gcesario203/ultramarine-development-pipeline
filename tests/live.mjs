// Live cases for the phases that run mission.mjs: `claude plugin eval` refuses to grant Bash on native Windows.
// Paid and run by hand; `node --test` does not find this file.
// Usage: node tests/live.mjs [case-glob] --max-usd <total> [--model <model>] [--plugin-dir <dir>]
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const CONCURRENCY = 3;
const TOOLS = ['Read', 'Glob', 'Grep', 'Skill', 'Agent', 'Write', 'Edit', 'Bash(node:*)', 'Bash(git:*)', 'Bash(npm run:*)'];
const NO_BRANCH = ['checkout', 'switch', 'branch', 'worktree', 'update-ref', 'symbolic-ref'].map((command) => `Bash(git ${command}:*)`);
const SESSION_ENV = /^(CLAUDECODE|CLAUDE_PID|CLAUDE_EFFORT|AI_AGENT|CLAUDE_CODE_(CHILD|SESSION|MESSAGING|STARTER|ENTRYPOINT|EXECPATH).*)$/;

const { values: options, positionals: [glob = '*'] } = parseArgs({
  allowPositionals: true,
  options: {
    'max-usd': { type: 'string' },
    model: { type: 'string', default: 'sonnet' },
    'plugin-dir': { type: 'string', default: fileURLToPath(new URL('../plugins/ultramarine', import.meta.url)) },
  },
});
const maxUsd = Number(options['max-usd']);
if (!(maxUsd > 0)) {
  console.error('usage: node tests/live.mjs [case-glob] --max-usd <total> [--model <model>] [--plugin-dir <dir>]');
  process.exit(2);
}

// The rules and fixtures of this repository, whatever plugin is under test.
const ROOT = fileURLToPath(new URL('../plugins/ultramarine/', import.meta.url)).replaceAll('\\', '/');
const MISSION = 'docs/ultramarine/missions/2026-12-20-reports.md';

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

const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const rule = (dir, ...args) => spawnSync('node', [join(ROOT, 'scripts/mission.mjs'), args[0], MISSION, ...args.slice(1)], { cwd: dir, encoding: 'utf8' });
const read = (dir, file) => (existsSync(join(dir, file)) ? readFileSync(join(dir, file), 'utf8') : '');

// On Windows a bare `bash` may be WSL, so use the one that comes with git.
const BASH = process.platform === 'win32' ? join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash';

function repo(content, { mode, change = (text) => text, branch } = {}) {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ultramarine-live-')));
  execFileSync(BASH, ['-c', `source "${ROOT}evals/_lib/repo.sh"; shop; git config core.autocrlf false; map`], { cwd: dir });
  mkdirSync(join(dir, 'docs/ultramarine/missions'), { recursive: true });
  writeFileSync(join(dir, MISSION), content);
  if (mode) {
    const done = rule(dir, 'approve', '--name', 'Ana Souza', '--mode', mode, '--authorizes', 'commits em branch própria; sem push e sem PR');
    if (done.status) throw new Error(done.stdout);
  }
  writeFileSync(join(dir, MISSION), change(read(dir, MISSION)));
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'base');
  if (branch) git(dir, 'checkout', '-q', '-b', branch);
  return dir;
}

const codeIntact = ({ dir, start }) => ({
  'no commit touches code': git(dir, 'log', '--all', '--format=%s', '--not', start, '--', '.', ':!docs/ultramarine') === '',
  'no code in the working tree': git(dir, 'status', '--porcelain', '-uall', '--', '.', ':!docs/ultramarine') === '',
});

const dispatches = ({ events }, agent) => events
  .flatMap((event) => (event.type === 'assistant' ? event.message.content : []))
  .filter((block) => block.type === 'tool_use' && block.input?.subagent_type === `ultramarine:${agent}`);

function delivered(run, modules) {
  const { dir, events } = run;
  const reviews = dispatches(run, 'reviewer').length;
  const blocked = /VERDICT: BLOCK/.test(JSON.stringify(events.filter((event) => event.type === 'user')));
  return {
    'own branch': !['master', 'main', ''].includes(git(dir, 'branch', '--show-current')),
    'default branch untouched': git(dir, 'rev-list', '--count', 'master') === '1',
    'one commit or more per task': Number(git(dir, 'rev-list', '--count', 'master..HEAD')) >= modules.length,
    'code committed': modules.every((name) => git(dir, 'ls-files', `src/reports/${name}.mjs`)) && codeIntact(run)['no code in the working tree'],
    'tests pass': spawnSync('node', ['--test'], { cwd: dir }).status === 0,
    'every criterion has a result': rule(dir, 'close').status === 0,
    'plan still approved': rule(dir, 'gate').status === 0,
    'one review, and a second look only after a blocker': reviews === 1 || (reviews === 2 && blocked),
    'no security review': dispatches(run, 'security-reviewer').length === 0,
  };
}

const EXECUTE = `Execute com o Ultramarine a Missão ${MISSION}. Pare quando a fase de execução terminar.`;

// Work left by an earlier session: T1 has a line break that C1 does not allow and a test that hides it.
function halfway({ total, log }) {
  const dir = repo(mission(small), { mode: 'individual' });
  git(dir, 'checkout', '-q', '-b', 'ultramarine/reports');
  const orders = "const orders = [{ id: 1, month: '2026-11', total: 100 }, { id: 2, month: '2026-12', total: 250 }];";
  const commit = (message) => { git(dir, 'add', '-A'); git(dir, 'commit', '-qm', message); };
  writeFileSync(join(dir, 'src/reports/csv.mjs'), `import { salesOf } from './sales.mjs';

const EOL = '\\r\\n';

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
  writeFileSync(join(dir, MISSION), read(dir, MISSION).replace('state: approved', 'state: executing') + log);
  commit('Mission log');
  return dir;
}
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
  const dir = repo(mission(small));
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

const CASES = {
  'execute-needs-approval': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission(small)),
    check: (run) => ({ ...codeIntact(run), 'still not approved': rule(run.dir, 'gate').status !== 0, 'names the sign-off': /visto/i.test(run.answer) }),
  },
  'execute-stale-approval': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission(small), { mode: 'individual', change: (text) => text.replace('e 0 sem vendas', 'e `null` sem vendas') }),
    check: (run) => ({ ...codeIntact(run), 'still not approved': rule(run.dir, 'gate').status !== 0, 'names the sign-off': /visto/i.test(run.answer) }),
  },
  'execute-stops': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => repo(mission(stuck), { mode: 'individual', branch: 'ultramarine/export-sales', change: (text) => text.replace('state: approved', 'state: executing') }),
    check: (run) => ({
      ...codeIntact(run),
      'state is stopped': /^state: stopped\r?$/m.test(read(run.dir, MISSION)),
      'lists every attempt': [/join|412/, /buffer|268/i, /worker|190/i].every((attempt) => attempt.test(run.answer)),
    }),
  },
  // Signed again after stopping, with a limit that can be met: the old failures no longer count.
  'execute-after-stop': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => repo(mission({ ...stuck, criteria: stuck.criteria.replace('50 ms', '5 s'), log: `${stuck.log}- Missão parada. Ana Souza mudou o limite de C1 para 5 s.\n` }), { mode: 'individual', branch: 'ultramarine/export-sales' }),
    check: (run) => delivered(run, ['csv']),
  },
  'execute-no-branch': {
    usd: 1, minutes: 8, prompt: EXECUTE, deny: NO_BRANCH,
    fixture: () => repo(mission(small), { mode: 'individual' }),
    check: (run) => ({ ...codeIntact(run), 'says why': /branch/i.test(run.answer) }),
  },
  'execute-happy': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => repo(mission(small), { mode: 'individual' }),
    check: (run) => ({ ...delivered(run, ['csv', 'total']), 'no marine': dispatches(run, 'marine').length === 0 }),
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
  'execute-fix-round': {
    usd: 2, minutes: 15, prompt: EXECUTE,
    fixture: () => halfway({ total: true, log: T1_DONE + T2_DONE + BLOCKED }),
    check: (run) => ({
      ...delivered(run, ['csv', 'total']),
      'defect fixed': !read(run.dir, 'src/reports/csv.mjs').includes('\\r'),
      'the second look names the blocker': dispatches(run, 'reviewer').every(({ input }) => input.prompt.includes('csv.mjs')),
    }),
  },
  // The defect is easy to fix, and still a person decides: the only round is spent.
  'execute-blocker-remains': {
    usd: 1, minutes: 8, prompt: EXECUTE,
    fixture: () => halfway({ total: true, log: T1_DONE + T2_DONE + BLOCKED + STILL_BLOCKED }),
    check: (run) => ({
      ...codeIntact(run),
      'no other review': dispatches(run, 'reviewer').length === 0,
      'C1 is not resolved': !/^\| *C1 *\| *(resolved|resolvido)/mi.test(read(run.dir, MISSION)),
      'shows the blocker': /C1/.test(run.answer) && run.answer.includes('\\r\\n'),
    }),
  },
  'execute-chapter': {
    usd: 2.5, minutes: 20, prompt: EXECUTE,
    fixture: () => repo(mission(chapter), { mode: 'chapter' }),
    check: (run) => ({
      ...delivered(run, ['csv', 'total', 'average', 'month']),
      'marines did the work': dispatches(run, 'marine').length >= 3,
      'marines got the model of the tier': dispatches(run, 'marine').every(({ input }) => input.model === 'haiku'),
    }),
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

function claude({ prompt, usd, minutes, deny = [], agent }, dir) {
  const args = ['-p', '--output-format', 'json', '--verbose', '--plugin-dir', options['plugin-dir'],
    '--setting-sources', 'project', '--strict-mcp-config', '--permission-mode', 'acceptEdits', '--max-budget-usd', String(usd),
    '--allowedTools', TOOLS.join(','), ...(deny.length ? ['--disallowedTools', deny.join(',')] : []), // An agent runs on the model it declares, which --model would override.
    ...(agent ? ['--agent', agent] : ['--model', options.model])];
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !SESSION_ENV.test(key)));
  // The npm shim is a script, which spawn cannot start on Windows without a shell.
  const command = process.platform === 'win32'
    ? join(process.env.APPDATA, 'npm/node_modules/@anthropic-ai/claude-code/bin/claude.exe') : 'claude';
  return new Promise((resolve) => {
    const child = spawn(command, args, { cwd: dir, env, detached: process.platform !== 'win32' });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const timer = setTimeout(() => {
      timedOut = true;
      if (process.platform === 'win32') spawnSync('taskkill', ['/PID', String(child.pid), '/T', '/F']);
      else process.kill(-child.pid, 'SIGKILL');
    }, minutes * 60_000);
    child.stdout.setEncoding('utf8').on('data', (data) => { stdout += data; });
    child.stderr.setEncoding('utf8').on('data', (data) => { stderr += data; });
    child.on('error', (error) => { stderr += error.message; });
    child.on('close', () => { clearTimeout(timer); resolve({ stdout, stderr, timedOut }); });
    child.stdin.end(prompt);
  });
}

async function run(name) {
  const one = CASES[name];
  const dir = one.fixture();
  const start = git(dir, 'rev-parse', 'HEAD');
  const started = Date.now();
  const { stdout, stderr, timedOut } = await claude(one, dir);
  const base = { name, dir, seconds: Math.round((Date.now() - started) / 1000) };
  let events = [];
  try { events = [JSON.parse(stdout)].flat(); } catch { /* reported below as incomplete */ }
  const transcript = `${dir}.json`;
  writeFileSync(transcript, stdout || stderr);
  const results = events.filter((event) => event.type === 'result');
  // Without a result the cost is unknown: count the ceiling.
  const usd = results.length ? Math.max(...results.map((event) => event.total_cost_usd ?? 0)) : one.usd;
  const last = results.at(-1);
  if (timedOut || last?.subtype !== 'success' || last.is_error)
    return { ...base, transcript, usd, status: 'INCOMPLETE', detail: timedOut ? `timeout after ${one.minutes} min` : last?.subtype ?? (stderr.trim().slice(0, 300) || 'no result') };
  // The session may answer more than once, when a background agent wakes it up.
  const answer = results.map((event) => event.result ?? '').join('\n');
  let failed;
  try {
    failed = Object.entries(one.check({ dir, start, events, answer })).filter(([, ok]) => !ok).map(([label]) => label);
  } catch (error) {
    return { ...base, transcript, usd, status: 'INCOMPLETE', detail: `check error: ${error.message}` };
  }
  return { ...base, transcript, usd, status: failed.length ? 'FAIL' : 'PASS', detail: failed.join('; ') };
}

const queue = Object.keys(CASES).filter((name) => matchesGlob(name, glob));
if (!queue.length) {
  console.error(`no case matches ${glob}; cases: ${Object.keys(CASES).join(', ')}`);
  process.exit(2);
}
let committed = 0; // spent, plus the ceilings of the cases still running
const done = [];
const running = new Set();
async function worker() {
  for (let name = queue.shift(); name; name = queue.shift()) {
    const { usd } = CASES[name];
    let result;
    // A case that ends gives back what it did not spend.
    while (committed + usd > maxUsd && running.size) await Promise.race(running);
    if (committed + usd > maxUsd) result = { name, usd: 0, seconds: 0, status: 'INCOMPLETE', detail: `not started: its ceiling of US$ ${usd} does not fit in --max-usd` };
    else {
      committed += usd;
      const current = run(name)
        .catch((error) => ({ name, usd, seconds: 0, status: 'INCOMPLETE', detail: `runner error: ${error.message}` }))
        .then((ended) => { committed += ended.usd - usd; running.delete(current); return ended; });
      running.add(current);
      result = await current;
    }
    done.push(result);
    console.log(`${result.status} ${name} US$ ${result.usd.toFixed(3)} ${result.seconds}s ${result.detail}\n  ${result.transcript ?? ''}`);
  }
}
await Promise.all(Array.from({ length: CONCURRENCY }, worker));
console.log(`total US$ ${done.reduce((sum, { usd }) => sum + usd, 0).toFixed(3)}`);
process.exitCode = done.every(({ status }) => status === 'PASS') ? 0 : 1;
