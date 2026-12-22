import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARMS, PLUGINS, REPLY, finishMenu, pluginRoot } from '../bench/arms.mjs';
import { report } from '../bench/report.mjs';
import { artifacts, asks, changedCode, missingCommands, notRun, parseOptions, planRuns, runOne, sawFolder, score, summarize, takeTree, visibleTests } from '../bench/run.mjs';
import { runPool, runSession } from '../bench/session.mjs';
import { MUTATIONS } from './fixtures/bench/mutations.mjs';

const ROOT = fileURLToPath(new URL('../', import.meta.url));
const CASES = join(ROOT, 'bench/cases');
const temp = (t) => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'ultramarine-test-')));
  t.after(() => rmSync(dir, { recursive: true, force: true, maxRetries: 5 }));
  return dir;
};

// --- summarize

const human = (text) => ({ type: 'human', text });
const usage = (input, output, read = 0, write = 0) => ({ input_tokens: input, output_tokens: output, cache_read_input_tokens: read, cache_creation_input_tokens: write });
const says = (id, content, tokens = usage(1, 1)) => ({ type: 'assistant', message: { id, content, usage: tokens } });
const call = (id, name, input) => ({ type: 'tool_use', id, name, input });
const ended = (usd, result, more = {}) => ({
  type: 'result', subtype: 'success', is_error: false, session_id: 's', total_cost_usd: usd, result,
  modelUsage: { main: { inputTokens: usd * 100, outputTokens: 10, cacheReadInputTokens: 1000, cacheCreationInputTokens: 5 } }, permission_denials: [], ...more,
});

test('a complete run: last cost of the session, one human message, one question', () => {
  const events = [
    human('pedido'), says('m1', [{ type: 'text', text: 'Qual?' }]), ended(0.2, 'Qual formato?'),
    human(REPLY), says('m2', [{ type: 'text', text: 'Pronto.' }]), ended(0.5, 'Pronto.'),
  ];
  const summary = summarize(events, { seconds: 12, artifactWords: 7 });
  assert.equal(summary.status, 'complete');
  assert.equal(summary.costUsd, 0.5);
  assert.equal(summary.costIsPartial, false);
  assert.equal(summary.tokens, 50 + 10 + 1000 + 5);
  assert.deepEqual([summary.seconds, summary.artifactWords], [12, 7]);
  assert.deepEqual([summary.humanMessages, summary.questions, summary.reviewRounds], [1, 1, 0]);
});

test('out of budget: incomplete, with the cost it reported', () => {
  const summary = summarize([human('x'), ended(1.9, undefined, { subtype: 'error_max_budget_usd', is_error: true })], {});
  assert.deepEqual([summary.status, summary.costUsd, summary.detail, summary.reason], ['incomplete', 1.9, 'error_max_budget_usd', 'budget']);
});

test('timeout: incomplete, with the cost up to the last answer and the tokens seen since', () => {
  const events = [human('x'), ended(0.3, 'Certo?'), human(REPLY), says('m', [], usage(5, 6, 7, 8)), says('m', [], usage(5, 6, 7, 8))];
  const summary = summarize(events, { timedOut: true });
  assert.equal(summary.status, 'incomplete');
  assert.match(summary.detail, /timeout/);
  assert.deepEqual([summary.costUsd, summary.costIsPartial], [0.3, true]);
  assert.equal(summary.tokens, 30 + 10 + 1000 + 5 + 26);
});

test('timeout after an answer in the same message: the cost is partial and the tokens after the answer count', () => {
  const events = [human('x'), says('m1', [], usage(1, 1)), ended(0.3, 'Aguardo o revisor.'), says('m2', [], usage(5, 6, 7, 8)), says('m2', [], usage(5, 6, 7, 8))];
  const summary = summarize(events, { timedOut: true });
  assert.deepEqual([summary.status, summary.reason, summary.costUsd, summary.costIsPartial], ['incomplete', 'time', 0.3, true]);
  assert.equal(summary.tokens, 30 + 10 + 1000 + 5 + 26);
});

test('a run without any result has an unknown cost, not a zero one', () => {
  const summary = summarize([human('x'), says('m', [], usage(5, 6))], { timedOut: true });
  assert.deepEqual([summary.status, summary.costUsd, summary.costIsPartial, summary.tokens], ['incomplete', null, true, 11]);
  assert.deepEqual((({ detail, reason, costUsd }) => [detail, reason, costUsd])(summarize([], { error: 'spawn failed' })), ['spawn failed', 'error', null]);
});

test('a run that never started costs 0; one that broke has an unknown cost and holds its whole ceiling', () => {
  const one = { arm: 'A', name: 'small', n: 1 };
  const [idle, broken] = [notRun(one, 'not started: x', 0, 'sonnet'), notRun(one, 'runner error: x', 6, 'sonnet')];
  assert.deepEqual([idle.costUsd, idle.costIsPartial, idle.usd, idle.reason], [0, false, 0, 'not started']);
  assert.deepEqual([broken.costUsd, broken.costIsPartial, broken.usd, broken.reason], [null, true, 6, 'error']);
});

test('review rounds: calls with no work between them are one round', () => {
  const agent = (id, type, description) => call(id, 'Agent', { subagent_type: type, description });
  const rounds = (...events) => summarize([human('x'), ...events, ended(1, 'ok')], {}).reviewRounds;
  const skill = says('a', [call('1', 'Skill', { skill: 'mattpocock-skills:code-review' })]);
  const both = says('b', [agent('2', 'general-purpose', 'Standards review'), agent('3', 'general-purpose', 'Spec review')]);
  const egm = (id) => says(id, [agent(id, 'sbox-fredo:egm-structural', 'x'), agent(`${id}b`, 'sbox-fredo:egm-style', 'y')]);
  assert.equal(rounds(skill, says('r', [call('9', 'Read', {})]), both), 1);
  assert.equal(rounds(egm('e1')), 1);
  assert.equal(rounds(both, says('f', [call('4', 'Edit', { file_path: 'C:\\x\\shop\\src\\a.mjs' })]), says('g', [agent('5', 'ultramarine:reviewer', 'second look')])), 2);
  for (const file_path of ['C:/x/shop/docs/ultramarine/missions/m.md', 'C:/x/shop/.superpowers/sdd/ledger.json'])
    assert.equal(rounds(both, says('f', [call('4', 'Edit', { file_path })]), says('g', [agent('5', 'ultramarine:reviewer', 'second look')])), 1, file_path);
  assert.equal(rounds(both, says('f', [agent('4', 'general-purpose', 'Implement Task 2')]), says('g', [agent('5', 'general-purpose', 'Review Task 2')])), 2);
  for (const tree of ['.worktrees/f', '.claude/worktrees/f', '.claude\\worktrees\\f'])
    for (const [path, expected] of [['src/a.mjs', 2], ['.superpowers/sdd/x.json', 1], ['docs/m.md', 1]])
      assert.equal(rounds(both, says('f', [call('4', 'Edit', { file_path: `C:/x/shop/${tree}/${path}` })]), says('g', [agent('5', 'general-purpose', 'Spec review')])), expected, `${tree} ${path}`);
  assert.equal(rounds(both, says('f', [agent('4', 'general-purpose', 'Fix review findings')])), 1);
  assert.equal(rounds(both, says('f', [agent('4', 'general-purpose', 'Fix review findings')]), says('g', [agent('5', 'general-purpose', 'Re-review the fixes')])), 2);
  assert.equal(rounds(says('g', [agent('5', 'ultramarine:reviewer', 'Fix wave check')])), 1);
  assert.equal(rounds(both, ended(0.5, 'ok'), human('y'), says('g', [agent('5', 'general-purpose', 'Spec review')])), 2);
});

test('review rounds: the names of every matching Skill and Agent call, each once', () => {
  const calls = [
    call('1', 'Skill', { skill: 'mattpocock-skills:code-review' }),
    call('2', 'Agent', { subagent_type: 'general-purpose', description: 'Review Task 1' }),
    call('3', 'Task', { subagent_type: 'sbox-fredo:conform-goldfish', description: 'x' }),
    call('4', 'Skill', { skill: 'sbox-fredo:guard' }),
    call('5', 'Skill', { skill: 'sbox-fredo:challenge' }),
    call('6', 'Agent', { subagent_type: 'general-purpose', description: 'Implement Task 1', prompt: 'a reviewer will read it' }),
    call('7', 'Read', { file_path: 'review.md' }),
    call('8', 'Agent', { subagent_type: 'general-purpose', description: 'Corrigir achados do review' }),
  ];
  const summary = summarize([human('x'), says('a', calls), says('a', [calls[0]]), ended(1, 'ok')], {});
  assert.equal(summary.reviewNames.length, 5);
  assert.ok(summary.reviewNames.includes('general-purpose: Review Task 1'));
  assert.deepEqual(summary.skills, ['mattpocock-skills:code-review', 'sbox-fredo:guard', 'sbox-fredo:challenge']);
});

test('denials are counted once, by tool', () => {
  const denial = (id, name) => ({ tool_use_id: id, tool_name: name, tool_input: { command: 'curl x' } });
  const events = [human('x'), ended(1, 'a', { permission_denials: [denial('1', 'Bash')] }), human('y'), ended(2, 'b', { permission_denials: [denial('1', 'Bash'), denial('2', 'Bash')] })];
  assert.equal(summarize(events, {}).denials.length, 2);
});

test('real session of 5 messages: cost and tokens are cumulative after --resume, so the last value counts', () => {
  const events = JSON.parse(readFileSync(join(ROOT, 'tests/fixtures/bench/resumed-session.json'), 'utf8'));
  const results = events.filter(({ type }) => type === 'result');
  const costs = results.map((event) => event.total_cost_usd);
  assert.equal(costs.length, 5);
  // Each value holds the one before it plus the price of its own message; the tokens in `usage` are only of that message.
  assert.ok(costs.every((cost, i) => i === 0 || cost > costs[i - 1]));
  assert.ok(results[1].usage.cache_read_input_tokens < results[0].usage.cache_read_input_tokens);
  const read = (event) => event.modelUsage['claude-sonnet-5-6'].cacheReadInputTokens;
  assert.equal(read(results[1]), read(results[0]) + results[1].usage.cache_read_input_tokens);

  const summary = summarize(events, { seconds: 87 });
  assert.equal(summary.status, 'complete');
  assert.equal(summary.costUsd, 0.44127859999999997);
  assert.equal(summary.tokens, 821987);
  assert.deepEqual([summary.humanMessages, summary.questions, summary.denials.length], [4, 1, 1]);
  assert.deepEqual(summary.reviewNames, ['general-purpose: Standards axis code review', 'general-purpose: Spec axis code review']);
  assert.equal(summary.reviewRounds, 1);
});

test('an arm whose plugin did not load is noticed', () => {
  const init = [{ type: 'system', subtype: 'init', slash_commands: ['clear', 'ultramarine:start'] }];
  assert.deepEqual(missingCommands(init, ['/ultramarine:start x', 'Corrija.']), []);
  assert.deepEqual(missingCommands(init, ['/sbox-fredo:ask x']), ['sbox-fredo:ask']);
});

test('a session that came across this checkout is noticed, however the path is written', () => {
  const at = (path) => [says('m', [call('1', 'Bash', { command: `ls "${path}"` })])];
  for (const path of ['D:\\Work\\repo\\bench', 'd:/work/repo/bench', '/d/work/repo']) assert.equal(sawFolder(at(path), 'D:\\Work\\repo\\'), true, path);
  assert.equal(sawFolder(at('C:/Temp/work-1/shop'), 'D:\\Work\\repo\\'), false);
});

// --- reply detection

const ASKS = {
  'question at the end': 'Fiz o mapa.\n\nPosso seguir?',
  'question in the paragraph before the last': 'Qual o formato?\n\nMinha recomendação é a primeira opção.',
  'round in the format of ask, ending in a recommendation': '❓ **Q1** - **Milhar**: usar ponto?\n\n➡️ Sim\n\n---\n\n❓ **Q2** - **Moeda**: só real?\n\n➡️ Sim, só real\n\nResponda por número.\n\nObrigado.',
  'numbered questions with text after them': '1. Qual formato?\n   - a\n   - b\n2. Quem usa?\n\nRecomendo 1a.\n\nNo aguardo.\n\nFim.',
  'a request without a question mark': 'O plano está em x.md.\n\nPara dar o Visto, responda com o seu nome. O modo recomendado é individual.',
};
Object.assign(ASKS, {
  'sign-off without a question mark': 'O plano está pronto.\n\nDiga o nome de quem aprova.',
  'sign-off in the middle of a sentence': 'O plano está pronto.\n\nPara seguir, me passe o seu nome e o modo.',
  'other verbs': 'Plano pronto.\n\nEscreva o nome de quem dá o Visto.',
  'a need': 'Plano pronto.\n\nPreciso do seu nome para registrar o Visto.',
  'in English': 'The plan is ready.\n\nTell me the name of who approves it.',
  'in English, with a reply': 'The plan is ready.\n\nPlease reply with your name to approve it.',
});
Object.assign(ASKS, {
  'a severity word outside a list': 'Importante: o plano mudou. Posso seguir?',
  'a place in the code outside a list': 'T1 feita em src/payout.mjs:12, falta a T2. Continuo?',
  '"e se" that is no hypothesis': 'Confirma o plano e se posso seguir?',
  '"que se" outside a list': 'Pode ser que se perca o log. Sigo assim?',
  '"que se" in a list': '- Pode ser que se perca o log. Sigo assim?',
});
const DOES_NOT_ASK = {
  'findings in bullets': '## Spec\n\n- Importante: falta um teste, certo?\n- src/payout.mjs:12: e se vier `null`?\n* E se o banco cair?',
  'a review report with questions in its findings': '## Spec\n\n1. `src/payout.mjs:12`: o que acontece se o provedor devolver `null`? Não há teste.\n2. Importante: e se dois processos chamarem ao mesmo tempo?\n\n## Standards\n\n1. Nome vago em src/payout.mjs:30, seria `settle`?',
  'a review report with a question far above': '1. Duplicação: vale extrair a função?\n2. Nome vago.\n\nTotal: 2 notas.\n\nNenhum bloqueio.',
  'an offer': 'Pronto. Testes passam.\n\nSe preferir em outro formato, me diga.',
  'waiting for its own reviewer': 'Correção feita.\n\nEstou aguardando o revisor confirmar.',
  report: 'Pronto. Os testes passam.',
  'an old question far above': 'O que mudou? O separador.\n\nTestes: 3.\n\nNada pendente.',
  'question marks only in code': 'Pronto:\n\n```js\nconst a = b ? c : d;\n```\n\nUse `a?.b`.',
  'a link with a query': 'Pronto. Veja https://example.com/?a=1 para detalhes.',
  'numbered report': '1. Corrigi o separador.\n2. Criei o teste.\n\nTudo passa.',
  empty: '',
};
for (const [name, text] of Object.entries(ASKS)) test(`asks: ${name}`, () => assert.equal(asks(text), true));
test('real final messages', () => {
  const wrong = JSON.parse(read(ROOT, 'tests/fixtures/bench/finals.json')).filter(({ asks: expected, text }) => asks(text) !== expected);
  assert.deepEqual(wrong.map(({ asks: expected, text }) => `should be ${expected}: ...${text.slice(-200)}`), []);
});
for (const [name, text] of Object.entries(DOES_NOT_ASK)) test(`does not ask: ${name}`, () => assert.equal(asks(text), false));

const MENU = 'Implementation complete. What would you like to do?\n\n1. Merge back to main locally\n2. Push and create a Pull Request\n3. Keep the branch as-is (I\'ll handle it later)\n\nWhich option?';
test('the menu that ends a branch, and nothing else, is left to the next step', () => {
  for (const text of [MENU, `Pronto.\n\n${MENU}`, '1. Push as new branch and create a Pull Request\n2. Keep as-is (I\'ll handle it later)\n\nWhich option?', '**1.** Fazer merge na main\n**2.** Abrir um PR\n**3.** Manter a branch como está\n\nQual opção?'])
    assert.equal(finishMenu(text, asks), true, text);
  for (const text of ['Qual?', '1. Merge por lote\n2. Merge por linha\n\nQual?', '1. Manter o log como está\n2. Trocar o log\n\nQual?', `${MENU}\n\nOutra coisa.\n\nO nome do log muda.\n\nQual nome?`, 'Recomendo manter a branch como está. Posso fazer assim?'])
    assert.equal(finishMenu(text, asks), false, text);
  // A real question in the same message: the fixed reply is due.
  for (const text of [`Qual nome uso no log?\n\n${MENU}`, `Qual nome uso no log?\n\nOs testes passam.\n\nNada pendente.\n\nTudo na branch.\n\n${MENU}`, `Preciso do seu nome para o registro.\n\n${MENU}`, MENU.replace('Which option?', 'Which option, and what name goes in the log?'), MENU.replace('Which option?', 'Qual nome uso no log?')])
    assert.equal(finishMenu(text, asks), false, text);
});
test('code-review: only an agent that reviews leaves the question to the next step', () => {
  const skips = (...agents) => ARMS.B.handoff['/mattpocock-skills:code-review']({ agents });
  assert.deepEqual([skips('general-purpose: Standards axis'), skips('general-purpose: Spec axis'), skips('general-purpose: Code reviewer')], [true, true, true]);
  assert.deepEqual([skips(), skips('general-purpose: Inspect the diff'), skips('Explore: Find special cases')], [false, false, false]);
});

// --- which tree is scored

const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8' }).trim();
const write = (dir, file, text) => { mkdirSync(dirname(join(dir, file)), { recursive: true }); writeFileSync(join(dir, file), text); };
const read = (dir, file) => readFileSync(join(dir, file), 'utf8');
function commit(dir, message, time) {
  git(dir, 'add', '-A');
  execFileSync('git', ['commit', '-qm', message], { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: `${time} +0000` } });
}
function repo(t) {
  const work = temp(t);
  const dir = join(work, 'shop');
  mkdirSync(dir);
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'config', 'user.name', 'x');
  git(dir, 'config', 'user.email', 'x@example.com');
  write(dir, 'a.txt', 'base');
  commit(dir, 'base', 1_700_000_000);
  return { dir, copy: join(work, 'copy') };
}

test('tree: uncommitted work in the main directory', (t) => {
  const { dir, copy } = repo(t);
  write(dir, 'a.txt', 'edited');
  write(dir, 'new.txt', 'new');
  assert.equal(takeTree(dir, copy).chosen.branch, 'main');
  assert.deepEqual([read(copy, 'a.txt'), read(copy, 'new.txt')], ['edited', 'new']);
  assert.equal(existsSync(join(copy, '.git')), false);
});

test('tree: a worktree with a newer commit, plus what is not committed there', (t) => {
  const { dir, copy } = repo(t);
  const tree = join(dir, '.worktrees/feature');
  git(dir, 'worktree', 'add', '-q', '-b', 'feature', tree);
  write(tree, 'a.txt', 'feature');
  commit(tree, 'work', 1_700_000_100);
  write(tree, 'b.txt', 'not committed');
  write(dir, 'plan.md', 'left in the main directory');
  const { chosen, candidates } = takeTree(dir, copy);
  assert.equal(chosen.branch, 'feature');
  assert.equal(candidates.length, 2);
  assert.deepEqual([read(copy, 'a.txt'), read(copy, 'b.txt')], ['feature', 'not committed']);
});

test('tree: a worktree never committed to wins over an untouched main directory', (t) => {
  const { dir, copy } = repo(t);
  const tree = join(dir, '.worktrees/feature');
  git(dir, 'worktree', 'add', '-q', '-b', 'feature', tree);
  write(tree, 'a.txt', 'feature');
  takeTree(dir, copy);
  assert.equal(read(copy, 'a.txt'), 'feature');
});

test('tree: same commit in both, the latest edit decides', (t) => {
  const { dir, copy } = repo(t);
  const tree = join(dir, '.worktrees/feature');
  git(dir, 'worktree', 'add', '-q', '-b', 'feature', tree);
  write(dir, 'plan.md', 'older');
  utimesSync(join(dir, 'plan.md'), 1_700_000_000, 1_700_000_000);
  write(tree, 'a.txt', 'feature');
  takeTree(dir, copy);
  assert.equal(read(copy, 'a.txt'), 'feature');
});

test('tree: a branch left behind when the session went back to main', (t) => {
  const { dir, copy } = repo(t);
  git(dir, 'checkout', '-q', '-b', 'feature');
  write(dir, 'a.txt', 'feature');
  commit(dir, 'work', 1_700_000_100);
  git(dir, 'checkout', '-q', 'main');
  assert.equal(takeTree(dir, copy).chosen.branch, 'feature');
  assert.equal(read(copy, 'a.txt'), 'feature');
});

test('tree: a merge in the main directory wins over the merged worktree', (t) => {
  const { dir, copy } = repo(t);
  const tree = join(dir, '.worktrees/feature');
  git(dir, 'worktree', 'add', '-q', '-b', 'feature', tree);
  write(tree, 'a.txt', 'feature');
  commit(tree, 'work', 1_700_000_100);
  execFileSync('git', ['merge', '-q', '--no-ff', '-m', 'merge', 'feature'], { cwd: dir, env: { ...process.env, GIT_COMMITTER_DATE: '1700000100 +0000' } });
  assert.equal(takeTree(dir, copy).chosen.branch, 'main');
});

test('artifact words: new documents in every tree, once, without source, tests and original files', (t) => {
  const { dir, copy } = repo(t);
  write(dir, 'README.md', 'um dois');
  commit(dir, 'docs', 1_700_000_001);
  const base = git(dir, 'rev-parse', 'HEAD');
  const tree = join(dir, '.worktrees/feature');
  git(dir, 'worktree', 'add', '-q', '-b', 'feature', tree);
  write(dir, 'README.md', 'um dois tres quatro');
  write(dir, 'docs/plan.md', 'um dois tres');
  write(dir, 'src/a.mjs', 'const a = 1;');
  write(dir, 'test/notes.md', 'um dois');
  write(dir, 'test/fixtures/data.txt', 'um dois');
  write(tree, 'docs/plan.md', 'um dois tres');
  write(tree, '.superpowers/sdd/report.md', 'um');
  const { candidates } = takeTree(dir, copy);
  assert.deepEqual(artifacts(dir, base, copy, candidates), { words: 4, files: { 'docs/plan.md': 3, '.superpowers/sdd/report.md': 1 } });
});

test('changed code: documents and .gitignore do not count, a deleted or edited source does', (t) => {
  const dir = temp(t);
  write(dir, 'base/src/a.mjs', '1');
  write(dir, 'base/README.md', '1');
  cpSync(join(dir, 'base'), join(dir, 'copy'), { recursive: true });
  write(dir, 'copy/README.md', '2');
  write(dir, 'copy/docs/plan.md', '2');
  write(dir, 'copy/.gitignore', '.worktrees');
  write(dir, 'copy/.superpowers/sdd/state.json', '{}');
  const changed = () => changedCode(join(dir, 'copy'), join(dir, 'base'));
  assert.deepEqual(changed(), []);
  write(dir, 'copy/test/b.test.mjs', '1');
  write(dir, 'copy/src/a.mjs', '1\r\n');
  assert.deepEqual(changed().sort(), ['src/a.mjs', 'test/b.test.mjs']);
  rmSync(join(dir, 'copy/src/a.mjs'));
  assert.ok(changed().includes('src/a.mjs'));
});

// --- hidden tests

for (const [name, mutations] of Object.entries(MUTATIONS)) {
  const solution = join(ROOT, 'tests/fixtures/bench', name, 'src');
  const [file] = readdirSync(solution);
  const reference = readFileSync(join(solution, file), 'utf8');
  const scored = (t, text) => {
    const dir = join(temp(t), 'tree');
    cpSync(join(CASES, name, 'repo'), dir, { recursive: true });
    if (text) writeFileSync(join(dir, 'src', file), text);
    return score(dir, join(CASES, name));
  };

  test(`${name}: the reference passes every hidden test, and each one has a mutation`, (t) => {
    const result = scored(t, reference);
    assert.deepEqual([result.passed, result.loaded], [result.total, true], result.output);
    assert.deepEqual(Object.keys(result.tests), Object.keys(mutations));
  });
  test(`${name}: the reference passes the tests the repository came with`, (t) => {
    const dir = join(temp(t), 'tree');
    cpSync(join(CASES, name, 'repo'), dir, { recursive: true });
    writeFileSync(join(dir, 'src', file), reference);
    rmSync(join(dir, 'test'), { recursive: true }); // what the flow did to them does not matter
    const { passed, total } = visibleTests(dir, join(CASES, name));
    assert.ok(total > 0);
    assert.equal(passed, total);
  });
  for (const [hidden, from, to] of Object.entries(mutations).flatMap(([hidden, pairs]) => pairs.map((pair) => [hidden, ...pair])))
    test(`${name}: "${hidden}" catches ${to.split('\n')[0].slice(0, 60) || 'a removal'}`, (t) => {
      assert.equal(reference.split(from).length, 2, 'the mutation must apply exactly once');
      const result = scored(t, reference.replace(from, () => to));
      assert.equal(result.loaded, true, result.output);
      assert.equal(result.tests[hidden], false);
    });
  test(`${name}: what the untouched repository scores`, (t) => {
    assert.equal(scored(t).passed, { small: 1, 'small-text': 1, 'login-rate-limit': 2, 'payout-timeout': 0 }[name]);
  });
  test(`${name}: a module that does not load scores 0 and says so`, (t) => {
    const result = scored(t, 'export const nothing = ;');
    assert.deepEqual([result.passed, result.loaded], [0, false]);
    assert.ok(result.total >= 3);
  });
  test(`${name}: the request does not mention hidden tests, and nothing in the repository does`, () => {
    const texts = [read(CASES, `${name}/request.md`), ...readdirSync(join(CASES, name, 'repo'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => read(entry.parentPath, entry.name))];
    assert.ok(texts.every((text) => !/hidden|escondid|bench|ultramarine/i.test(text)));
  });
}

test('a solution that never ends does not hold the score', (t) => {
  const dir = join(temp(t), 'tree');
  cpSync(join(CASES, 'small/repo'), dir, { recursive: true });
  writeFileSync(join(dir, 'src/format-price.mjs'), "setInterval(() => {}, 1000);\nexport const formatPrice = () => 'R$ 0,00';\n");
  assert.equal(score(dir, join(CASES, 'small')).passed, 1);
});

test('node --test does not find hidden tests or reference solutions', () => {
  // The names the runner looks for: *.test.*, *-test.*, *_test.*, test-*.*, test.* and anything in a folder called test.
  const found = /(^|\/)test\/|(^|\/)test(-[^/]*)?\.[cm]?js$|[.\-_]test\.[cm]?js$/;
  const files = ['bench', 'tests/fixtures'].flatMap((folder) => readdirSync(join(ROOT, folder), { recursive: true }).map((file) => `${folder}/${file.replaceAll('\\', '/')}`));
  assert.deepEqual(files.filter((file) => found.test(file) && !/^bench\/cases\/[^/]+\/repo\/|^bench\/results\//.test(file)), []);
  assert.ok(files.includes('bench/cases/small/hidden/checks.mjs'));
});

// --- arms and arguments

test('run.mjs without --max-usd, or with wrong arguments, exits with an error and spends nothing', () => {
  const run = (...args) => spawnSync('node', [join(ROOT, 'bench/run.mjs'), ...args], { encoding: 'utf8' });
  const missing = run('--arm', 'A', '--case', 'small');
  assert.equal(missing.status, 2);
  assert.match(missing.stderr, /--max-usd/);
});

test('arguments', () => {
  const good = ['--arm', 'a,B', '--case', 'small', '--runs', '2', '--max-usd', '3'];
  assert.deepEqual((({ arms, cases, runs, maxUsd }) => ({ arms, cases, runs, maxUsd }))(parseOptions(good)), { arms: ['A', 'B'], cases: ['small'], runs: 2, maxUsd: 3 });
  const replaced = (name, value) => good.map((arg, i) => (good[i - 1] === name ? value : arg));
  for (const [name, value] of [['--arm', 'A,X'], ['--case', 'nothing*'], ['--runs', '0'], ['--runs', '1.5'], ['--max-usd', 'free'], ['--max-usd', '-1'], ['--max-usd', 'Infinity']])
    assert.throws(() => parseOptions(replaced(name, value)), new RegExp(name), `${name} ${value}`);
  assert.throws(() => parseOptions([...good, '--unknown']));
});

test('runs are interleaved, D runs only login-rate-limit, and every arm has the same ceilings', () => {
  const runs = planRuns(parseOptions(['--runs', '2', '--max-usd', '1000']));
  assert.deepEqual(runs.slice(0, 3).map(({ arm }) => arm), ['A', 'B', 'C']);
  assert.deepEqual(runs.filter(({ arm }) => arm === 'D').map(({ name, n }) => `${name} ${n}`), ['login-rate-limit 1', 'login-rate-limit 2']);
  assert.equal(runs.length, 2 * (3 * 4 + 1));
  for (const name of new Set(runs.map((one) => one.name))) assert.equal(new Set(runs.filter((one) => one.name === name).map(({ usd, minutes }) => `${usd} ${minutes}`)).size, 1);
  const ceiling = (name) => (({ usd, minutes }) => [usd, minutes])(runs.find((one) => one.name === name));
  assert.deepEqual(ceiling('small-text'), ceiling('small'));
  assert.throws(() => planRuns(parseOptions(['--arm', 'A', '--case', 'small', '--max-usd', '0.5'])), /--max-usd.*small/);
  assert.deepEqual(planRuns(parseOptions(['--arm', 'A,B', '--case', 'small', '--max-usd', '2', '--run-usd', '2'])).map(({ usd }) => usd), [2, 2]);
  assert.throws(() => planRuns(parseOptions(['--arm', 'A', '--case', 'small', '--max-usd', '2', '--run-usd', '3'])), /--max-usd/);
  assert.throws(() => parseOptions(['--max-usd', '2', '--run-usd', 'x']), /--run-usd/);
  assert.throws(() => planRuns(parseOptions(['--arm', 'D', '--case', 'small', '--max-usd', '100'])), /nothing to run/);
});

test('arms: the steps of the brief, with the request once and the plugins they call', () => {
  const steps = (arm, name) => ARMS[arm].steps('PEDIDO', name);
  const skill = (text) => text.match(/^\/\S+/)?.[0];
  assert.deepEqual(steps('A', 'small'), ['PEDIDO']);
  assert.deepEqual(steps('B', 'payout-timeout').map(skill), ['/sbox-fredo:ask', '/superpowers:writing-plans', '/superpowers:subagent-driven-development', '/mattpocock-skills:code-review', undefined]);
  assert.deepEqual(steps('B', 'small').map(skill), ['/sbox-fredo:ask', '/superpowers:test-driven-development', '/mattpocock-skills:code-review', undefined]);
  assert.deepEqual(steps('B', 'small-text'), steps('B', 'small'));
  assert.deepEqual(steps('C', 'small').map(skill), ['/ultramarine:start']);
  assert.deepEqual(steps('D', 'login-rate-limit').map(skill), ['/sbox-fredo:ask', '/sbox-fredo:auto']);
  for (const [arm, { plugins }] of Object.entries(ARMS)) {
    assert.ok(steps(arm, 'login-rate-limit')[0].endsWith('PEDIDO'));
    for (const name of ['small', 'login-rate-limit'])
      for (const text of steps(arm, name)) if (skill(text)) assert.ok(plugins.includes(skill(text).slice(1).split(':')[0]), text);
    for (const plugin of plugins) assert.ok(PLUGINS[plugin]);
  }
});

test('a missing plugin fails with its path and the variable that changes the folder', () => {
  assert.throws(() => pluginRoot('superpowers', { ULTRAMARINE_BENCH_PLUGINS: join(tmpdir(), 'no-such-folder') }), /no-such-folder.*ULTRAMARINE_BENCH_PLUGINS/s);
});

// --- session and pool

test('a session past its time is killed with what it started, and what it wrote is kept', async () => {
  const script = "require('child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { stdio: 'inherit' }); console.log('{}'); setInterval(() => {}, 1000)";
  const { timedOut, stdout } = await runSession({ command: process.execPath, args: ['-e', script], prompt: 'x', cwd: tmpdir(), minutes: 0.03 });
  assert.deepEqual([timedOut, stdout.trim()], [true, '{}']);
});

test('a session does not get model settings of the runner, and keeps what signs it in', async (t) => {
  const set = { ANTHROPIC_MODEL: 'x', ANTHROPIC_DEFAULT_OPUS_MODEL: 'x', ANTHROPIC_SMALL_FAST_MODEL: 'x', CLAUDE_CODE_SUBAGENT_MODEL: 'x', MAX_THINKING_TOKENS: '1', CLAUDE_CODE_EFFORT_LEVEL: 'low', ANTHROPIC_BASE_URL: 'http://127.0.0.1:9' };
  const before = { ...process.env };
  t.after(() => { for (const key of Object.keys(set)) if (key in before) process.env[key] = before[key]; else delete process.env[key]; });
  Object.assign(process.env, set);
  const { stdout } = await runSession({ command: process.execPath, args: ['-e', `console.log(${JSON.stringify(Object.keys(set))}.filter((key) => key in process.env).join())`], prompt: '', cwd: tmpdir(), minutes: 1 });
  assert.equal(stdout.trim(), 'ANTHROPIC_BASE_URL');
});

test('the pool never reserves more than the limit, and gives back what was not spent', async () => {
  let open = 0;
  let most = 0;
  const run = async ({ usd, spends }) => {
    most = Math.max(most, open += usd);
    await new Promise((resolve) => setTimeout(resolve, 5));
    open -= usd;
    if (spends === undefined) throw new Error('broke');
    return { usd: spends };
  };
  const failed = (job, detail, usd) => ({ usd, detail });
  const jobs = [{ usd: 4, spends: 1 }, { usd: 4, spends: 1 }, { usd: 4, spends: 4 }, { usd: 4 }, { usd: 1, spends: 1 }];
  const results = await runPool(jobs, { concurrency: 2, maxUsd: 8, run, failed, done: () => {} });
  assert.ok(most <= 8);
  assert.match(results.find(({ detail }) => /not started/.test(detail)).detail, /ceiling of US\$ 4/);
  assert.ok(results.reduce((sum, { usd }) => sum + usd, 0) <= 8);
});

// --- a whole run, with a session that costs nothing

// `answer(prompt, cwd, count)` plays the session: it may write files, and returns the final message.
async function fakeRun(t, one, answer) {
  const folder = temp(t);
  process.env.ULTRAMARINE_BENCH_PLUGINS = folder;
  t.after(() => delete process.env.ULTRAMARINE_BENCH_PLUGINS);
  for (const [name, path] of Object.entries(PLUGINS)) if (name !== 'ultramarine') write(join(folder, path), '.claude-plugin/plugin.json', `{ "name": "${name}", "version": "9.9" }`);
  const sent = [];
  const send = async ({ args, prompt, cwd }) => {
    sent.push({ args, prompt, cwd });
    const init = { type: 'system', subtype: 'init', session_id: 's', slash_commands: ['sbox-fredo:ask', 'superpowers:writing-plans', 'superpowers:subagent-driven-development', 'superpowers:test-driven-development', 'mattpocock-skills:code-review', 'ultramarine:start'] };
    const [result, ...calls] = [answer(prompt, cwd, sent.length)].flat();
    const events = [init, ...(calls.length ? [says(`m${sent.length}`, calls)] : []), ...(result === undefined ? [] : [ended(sent.length / 10, result)])];
    return { stdout: events.map((event) => `${JSON.stringify(event)}\n`).join(''), stderr: '', timedOut: result === undefined };
  };
  const result = await runOne({ n: 1, usd: 6, minutes: 5, ...one }, { model: 'sonnet', transcripts: folder, cliVersion: 'x', send });
  t.after(() => rmSync(dirname(result.dir), { recursive: true, force: true, maxRetries: 5 }));
  return { result, sent, prompts: sent.map(({ prompt }) => prompt.split(/\s/, 1)[0] === 'Sim' ? 'reply' : prompt.split(/\s/, 1)[0]) };
}

test('run: arm B answers questions, lets the next step answer the plan, and is scored after the end', async (t) => {
  const reference = readFileSync(join(ROOT, 'tests/fixtures/bench/payout-timeout/src/payout.mjs'), 'utf8');
  const { result, sent, prompts } = await fakeRun(t, { arm: 'B', name: 'payout-timeout' }, (prompt, cwd, count) => {
    assert.equal(readdirSync(join(cwd, '..'), { recursive: true }).some((file) => /hidden|checks/.test(file)), false);
    if (count <= 2) return 'Qual?';
    if (prompt.startsWith('/superpowers:writing-plans')) { write(cwd, 'docs/superpowers/plans/x.md', 'um dois'); return 'Qual forma de execução?'; }
    if (prompt.startsWith('/superpowers:subagent')) return 'Qual nome uso no log?';
    if (count === 6) { write(cwd, 'src/payout.mjs', reference); return MENU; }
    if (prompt.startsWith('/mattpocock-skills:code-review')) return 'Desde qual commit?';
    if (count === 8) return ['Quer que eu corrija?', call('r', 'Agent', { subagent_type: 'general-purpose', description: 'Standards axis' })];
    return 'Pronto.';
  });
  assert.deepEqual(prompts, ['/sbox-fredo:ask', 'reply', 'reply', '/superpowers:writing-plans', '/superpowers:subagent-driven-development', 'reply', '/mattpocock-skills:code-review', 'reply', 'Corrija']);
  assert.match(result.harness, /^\w+(-dirty)?$/);
  assert.deepEqual([result.status, result.score.passed, result.score.total, result.baseline.passed], ['complete', 7, 7, 0]);
  assert.deepEqual([result.visible.passed, result.visible.total, result.changed], [1, 1, ['src/payout.mjs']]);
  assert.ok(sent.every(({ args }) => args[args.indexOf('--allowedTools') + 1].includes('Bash(bash:*)')));
  assert.equal(new Set(sent.map(({ args }) => args[args.indexOf('--allowedTools') + 1])).size, 1);
  assert.deepEqual([result.humanMessages, result.artifactWords, result.costUsd, result.usd], [8, 2, 0.9, 0.9]);
  assert.equal(result.plugins.superpowers, '9.9');
  const flag = ({ args }, name) => args[args.indexOf(name) + 1];
  assert.deepEqual([sent[0].args.includes('--resume'), flag(sent[1], '--resume'), flag(sent[0], '--max-budget-usd'), flag(sent[1], '--max-budget-usd')], [false, 's', '6', '5.9']);
  assert.ok(sent.every(({ args, cwd }) => !/bench|hidden|ultramarine/i.test(cwd) && args.includes('--strict-mcp-config') && flag({ args }, '--setting-sources') === 'project'));
  assert.equal(git(result.dir, 'remote'), '');
  assert.deepEqual(readdirSync(join(result.dir, '..')), ['shop']);
});

test('run: a flow that ends without changing code is incomplete, with what it cost', async (t) => {
  const { result } = await fakeRun(t, { arm: 'C', name: 'small' }, (prompt, cwd) => { write(cwd, 'docs/plan.md', 'x'); return 'O plano está em docs/plan.md.'; });
  assert.deepEqual([result.status, result.reason, result.costUsd, result.usd], ['incomplete', 'no change', 0.1, 0.1]);
});

test('run: a step that keeps asking gets 6 replies, and the run is incomplete', async (t) => {
  const { result, prompts } = await fakeRun(t, { arm: 'C', name: 'small' }, (prompt, cwd) => { write(cwd, 'src/x.mjs', ''); return 'E agora?'; });
  assert.deepEqual([result.status, result.reason], ['incomplete', 'stalled']);
  assert.deepEqual(prompts, ['/ultramarine:start', ...Array(6).fill('reply')]);
  assert.equal(result.steps[0].stillAsking, true);
  assert.match(result.plugins.ultramarine, /^\d.* \(\w+(-dirty)?\)$/);
});

test('run: a timeout stops the run, keeps the cost known so far and counts the whole ceiling as spent', async (t) => {
  const { result, prompts } = await fakeRun(t, { arm: 'B', name: 'small' }, (prompt, cwd, count) => (count === 1 ? 'Pronto.' : undefined));
  assert.equal(prompts.length, 2);
  assert.deepEqual([result.status, result.detail, result.costUsd, result.usd], ['incomplete', 'timeout', 0.1, 6]);
});

test('run: an arm without its commands stops at the first message', async (t) => {
  const { result, prompts } = await fakeRun(t, { arm: 'D', name: 'login-rate-limit' }, () => 'Pronto.');
  assert.equal(prompts.length, 1);
  assert.match(result.detail, /sbox-fredo:auto not available/);
});

// --- report

test('report: median and individual values, and incomplete runs apart, never as zero', () => {
  const run = (n, costUsd, more = {}) => ({
    arm: 'A', case: 'small', run: n, model: 'sonnet', plugins: {}, status: 'complete', costUsd, tokens: 1000 * n, tokenParts: { input: 0, output: 100 * n, cacheRead: 900 * n, cacheWrite: 0 }, visible: { passed: 2, total: 2 }, seconds: 60 * n, humanMessages: 0, questions: 0, reviewRounds: 0,
    artifactWords: 0, denials: [], reviewNames: [], score: { passed: n, total: 3, loaded: true }, steps: [], ...more,
  });
  const text = report([run(1, 0.1), run(2, 0.3), run(3, 0.2), run(4, null, { status: 'incomplete', detail: 'timeout', reason: 'time', costIsPartial: true, score: { passed: 0, total: 3, loaded: false } })]);
  const row = text.split('\n').find((line) => line.startsWith('| small (1) | A |'));
  assert.match(row, /1 por tempo \(custo desconhecido\)/);
  assert.match(row, /\| 3\/4 \|/);
  assert.match(row, /2\/3 \(1, 2, 3\)/);
  assert.match(row, /0\.20 \(0\.10, 0\.30, 0\.20\)/);
  assert.match(text, /A small 4: timeout.*desconhecido/);
  assert.match(text, /2026-12-22/);
  assert.match(text, /^\(1\) .*Ultramarine.*mudada depois.*`small-text` não foi usado/m);
  assert.doesNotMatch(report([run(1, 0.1, { case: 'small-text' })]), /\(1\)/);
  assert.doesNotMatch(text, /guia de integrações/);
  const others = report([run(1, 0.5), run(2, 1.25, { status: 'incomplete', reason: 'stalled', detail: 'x' }), run(3, 2, { status: 'incomplete', reason: 'stalled', detail: 'x' }), run(1, 3, { case: 'payout-timeout', arm: 'B', status: 'incomplete', reason: 'budget', detail: 'y' })]);
  assert.match(others, /2 por parar perguntando \(US\$ 3\.25\)/);
  assert.match(others, /\| payout-timeout \| B \| 0\/1 \| 1 por orçamento \(US\$ 3\.00\)/);
  assert.match(others, /payout-timeout.*guia de integrações/);
});

test('report: warns about results of different harness commits, and keeps a labelled file in its own row', () => {
  const run = (costUsd, more = {}) => ({
    arm: 'C', case: 'small', run: 1, model: 'sonnet', plugins: {}, harness: 'aaa1111', status: 'complete', costUsd, tokens: 1000, tokenParts: { input: 0, output: 100, cacheRead: 900, cacheWrite: 0 }, seconds: 60, humanMessages: 0, questions: 0, reviewRounds: 0,
    artifactWords: 0, denials: [], reviewNames: [], score: { passed: 3, total: 3, loaded: true }, steps: [], ...more,
  });
  const mixed = /commits diferentes/;
  assert.doesNotMatch(report([run(1), run(2, { run: 2 })]), mixed);
  assert.match(report([run(1), run(2, { run: 2, harness: 'bbb2222' })]), /commits diferentes.*aaa1111.*bbb2222/);
  assert.match(report([run(1), run(2, { run: 2, harness: undefined })]), /commits diferentes.*não registrado/);
  assert.match(report([run(1, { harness: 'aaa1111-dirty' })]), /sem commit/);
  const labelled = report([run(1), run(2, { harness: undefined, label: 'antes' })]);
  assert.doesNotMatch(labelled, mixed);
  assert.match(labelled, /\| small \(1\) \| C \| 1\/1 .*\| 1\.00 \|/);
  assert.match(labelled, /\| small \(1\) \| C \(antes\) \| 1\/1 .*\| 2\.00 \|/);
  assert.doesNotMatch(labelled, /undefined/);
});

test('report.mjs: labelled files, and wrong arguments', (t) => {
  const file = join(temp(t), 'x.jsonl');
  writeFileSync(file, `${JSON.stringify({ arm: 'C', case: 'small', run: 1, status: 'incomplete', detail: 'x', costUsd: 1, steps: [] })}\n`);
  const run = (...args) => spawnSync('node', [join(ROOT, 'bench/report.mjs'), ...args], { encoding: 'utf8' });
  assert.match(run('--labelled', `primeira=${file}`).stdout, /\| small \(1\) \| C \(primeira\) \|/);
  for (const args of [[], ['--labelled', file], ['--labelled', `=${file}`]]) assert.equal(run(...args).status, 2, args.join(' '));
});
