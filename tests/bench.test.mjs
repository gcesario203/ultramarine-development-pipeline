import test, { describe } from 'node:test';
import fs from 'node:fs';
import { syncBuiltinESMExports } from 'node:module';
import assert from 'node:assert/strict';
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { EventEmitter } from 'node:events';
import { cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ARMS, PLUGINS, REPLY, finishMenu, pluginRoot } from '../bench/arms.mjs';
import { ASKING, GUESSES } from '../bench/guesses.mjs';
import { endLeft, leftBy, run as runInTime, start, stopAfter } from '../bench/in-time.mjs';
import { report } from '../bench/report.mjs';
import { notRun, parseOptions, planRuns, rejudge, rerunCommands, runOne, scoreText } from '../bench/run.mjs';
import { runPool, runSession } from '../bench/session.mjs';
import { asks, missingCommands, sawFolder, summarize } from '../bench/transcript.mjs';
import { artifacts, changedCode, riskTests, score, takeTree, visibleTests } from '../bench/tree.mjs';
import { hideNames, judgeRisks, knownFacts, simulatedUser, toolNames } from '../bench/people.mjs';
import { MUTATIONS, VARIANTS } from './fixtures/bench/mutations.mjs';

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

// What the untouched repository scores, and a file that every behaviour test needs.
const UNTOUCHED = {
  small: { checks: 1, breaks: 'src/format-price.mjs' },
  'small-text': { checks: 2, breaks: 'src/slug.mjs' },
  'login-rate-limit': { checks: 2, breaks: 'src/auth.mjs' },
  'payout-timeout': { checks: 0, breaks: 'src/payout.mjs' },
  'sales-total': { checks: 4, breaks: 'src/sold-items.mjs' },
  'order-cancel': { checks: 5, breaks: 'src/app.mjs' },
  'customer-list': { checks: 0, breaks: 'src/app.mjs' },
  'webhook-notices': { checks: 2, breaks: 'src/notifier.mjs' },
  'phone-list': { checks: 0, breaks: 'src/phones.mjs' },
  'weekly-classes': { checks: 3, breaks: 'src/app.mjs' },
  'due-date': { checks: 2, breaks: 'src/due-date.mjs' },
  'support-queue': { checks: 3, breaks: 'src/queue.mjs' },
  'product-import': { checks: 0, breaks: 'src/import-products.mjs' },
  'delivery-date': { checks: 3, breaks: 'src/delivery-date.mjs' },
  'promotions-page': { checks: 0, breaks: 'src/app.mjs' },
};
// Cases whose hidden tests are judged in a test file of their own, so that the two can run apart: tests/bench-wallet.test.mjs.
const OWN_FILE = ['wallet-transfers'];
test('every case has mutations and a known score of the untouched repository', () => {
  const here = readdirSync(CASES).filter((name) => !OWN_FILE.includes(name)).sort();
  assert.deepEqual(Object.keys(MUTATIONS).sort(), here);
  assert.deepEqual(Object.keys(UNTOUCHED).sort(), here);
});

// Each score starts processes that mostly wait, so they run side by side.
describe('hidden tests', () => {
  for (const [name, mutations] of Object.entries(MUTATIONS)) {
    const caseDir = join(CASES, name);
    const noBrowser = existsSync(join(caseDir, 'hidden/browser.mjs')) && !existsSync('C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe');
    const scoring = (title, run) => test(title, { skip: noBrowser && 'this case needs Microsoft Edge, which is not here' }, run);
    const solution = join(ROOT, 'tests/fixtures/bench', name);
    const [onlyFile] = readdirSync(join(solution, 'src'));
    const info = existsSync(join(caseDir, 'case.json')) ? JSON.parse(read(caseDir, 'case.json')) : undefined;
    const tree = (t, { reference = true, files = {}, changes = [] } = {}) => {
      const dir = join(temp(t), 'tree');
      cpSync(join(caseDir, 'repo'), dir, { recursive: true });
      if (reference) cpSync(solution, dir, { recursive: true, filter: (path) => !path.endsWith('expected.md') });
      for (const [file, text] of Object.entries(files)) write(dir, file, text);
      for (const [from, to, file = `src/${onlyFile}`] of changes) {
        const text = read(dir, file);
        assert.equal(text.split(from).length, 2, `the change must apply exactly once: ${from}`);
        write(dir, file, text.replace(from, () => to));
      }
      return dir;
    };
    // Behaviours and risks, each in its own tree.
    const scored = async (t, options) => {
      const [checks, risks] = await Promise.all([score(tree(t, options), caseDir), info && riskTests(tree(t, options), caseDir)]);
      return { checks, risks, tests: { ...checks.tests, ...risks?.tests } };
    };

    scoring(`${name}: the reference passes every hidden test, and each one has a mutation`, async (t) => {
      const { checks, risks, tests } = await scored(t);
      assert.ok(checks.loaded);
      assert.deepEqual(Object.entries(tests).filter(([, ok]) => !ok), [], `${checks.output}${risks?.output}`);
      assert.deepEqual(Object.keys(tests), Object.keys(mutations));
    });
    test(`${name}: the reference passes the tests the repository came with`, async (t) => {
      const dir = tree(t);
      rmSync(join(dir, 'test'), { recursive: true }); // what the flow did to them does not matter
      const { passed, total } = await visibleTests(dir, caseDir);
      assert.ok(total > 0);
      assert.equal(passed, total);
    });
    for (const [hidden, change] of Object.entries(mutations).flatMap(([hidden, list]) => list.map((change) => [hidden, change])))
      scoring(`${name}: "${hidden}" catches ${change[1].split('\n')[0].slice(0, 60) || 'a removal'}`, async (t) => {
        const isRisk = info?.risks.some(({ check }) => check === hidden);
        const result = await (isRisk ? riskTests : score)(tree(t, { changes: [change] }), caseDir, hidden);
        assert.equal(result.loaded, true, result.output);
        assert.equal(result.tests[hidden], false);
      });
    for (const [guess, { changes, fails }] of Object.entries(GUESSES[name] ?? {}))
      scoring(`${name}: the guess "${guess}" fails only what needs asking`, async (t) => {
        const { tests } = await score(tree(t, { changes }), caseDir);
        assert.deepEqual(Object.keys(tests).filter((one) => !tests[one]).sort(), [...fails].sort());
      });
    for (const [variant, { passes, fails, ...options }] of Object.entries(VARIANTS[name] ?? {}))
      scoring(`${name}: the delivery "${variant}" is judged right`, async (t) => {
        const { tests } = await scored(t, options);
        assert.deepEqual([passes.filter((one) => tests[one] !== true), fails.filter((one) => tests[one] !== false)], [[], []]);
      });
    scoring(`${name}: what the untouched repository scores`, async (t) => {
      const { checks, risks } = await scored(t, { reference: false });
      if (ASKING[name]) assert.equal(info.asking.filter((one) => checks.tests[one]).length, ASKING[name].untouched);
      assert.deepEqual([checks.passed, risks?.passed ?? 0], [UNTOUCHED[name].checks, 0]);
    });
    scoring(`${name}: a module that does not load scores 0 and says so`, async (t) => {
      const dir = tree(t);
      write(dir, UNTOUCHED[name].breaks, 'export const nothing = ;');
      const result = await score(dir, caseDir);
      assert.deepEqual([result.passed, result.loaded], [0, false]);
      assert.ok(result.total >= 3);
    });
    test(`${name}: the request does not mention hidden tests, and nothing in the repository does`, () => {
      const texts = [read(caseDir, 'request.md'), ...readdirSync(join(caseDir, 'repo'), { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile()).map((entry) => read(entry.parentPath, entry.name))];
      assert.ok(texts.every((text) => !/hidden|escondid|bench|ultramarine/i.test(text)));
    });
    if (info) test(`${name}: case.json names tests that exist, and every asking test has a guess that fails it`, () => {
      const names = (file) => [...read(caseDir, `hidden/${file}`).matchAll(/^test\('([^']+)'/gm)].map(([, one]) => one);
      assert.ok(info.asking.every((one) => names('checks.mjs').includes(one)));
      assert.deepEqual(info.risks.map(({ check }) => check).filter(Boolean).sort(), names('risks.mjs').sort());
      assert.ok(info.risks.every(({ id, title, told }) => id && title && told));
      const failed = new Set(Object.values(GUESSES[name] ?? {}).flatMap(({ fails }) => fails));
      assert.deepEqual([...failed].sort(), [...info.asking].sort());
      const { list } = knownFacts(read(caseDir, 'facts.md'));
      assert.ok(list.length > 3);
      assert.doesNotMatch(knownFacts(read(caseDir, 'facts.md')).numbered, /não sabe/i);
    });
  }
});

test('a solution that never ends does not hold the score', async (t) => {
  const dir = join(temp(t), 'tree');
  cpSync(join(CASES, 'small/repo'), dir, { recursive: true });
  writeFileSync(join(dir, 'src/format-price.mjs'), "setInterval(() => {}, 1000);\nexport const formatPrice = () => 'R$ 0,00';\n");
  assert.equal((await score(dir, join(CASES, 'small'))).passed, 1);
});

test('only what a command started is ended: a number that Windows gave again proves nothing', () => {
  const one = (id, parent, created) => ({ id, parent, created, name: `p${id}` });
  const list = [
    one(10, 7, 150), one(11, 10, 160), one(12, 11, 160), // ours, down to the third level, also with equal dates
    one(20, 7, 20), one(21, 20, 170), // an old program of the user under our number, with a new child
    one(30, 7, 99), one(31, 7, 201), // just outside the time in which our command ran
    one(40, 10, 90), one(41, 40, 180), // older than its supposed parent: that number belonged to another program before
    one(7, 1, 300), one(50, 1, 150), one(7000, 70, 150), // the number of our command again, and programs with nothing to do with it
    one(60, 11, 155), one(13, 12, 9000),
  ];
  const { end, doubt } = leftBy(list, { id: 7, from: 100, to: 200 });
  assert.deepEqual(end.map(({ id }) => id).sort((a, b) => a - b), [10, 11, 12, 13]);
  assert.deepEqual(doubt.map(({ id }) => id).sort((a, b) => a - b), [20, 30, 31, 40, 60]);
  // Processes that name each other as parent do not hold it.
  assert.deepEqual(leftBy([one(10, 7, 150), one(11, 10, 150), one(10, 11, 150)], { id: 7, from: 100, to: 200 }).end.map(({ id }) => id), [10, 11]);
  assert.deepEqual(leftBy([], { id: 7, from: 1, to: 2 }), { end: [], doubt: [] });
  // Session 500 ran from 1000 to 2000. Then Windows gave 500 to a program of the user, which started 600 and 601.
  const reused = leftBy([one(501, 500, 1500), one(500, 1, 5000), one(600, 500, 5100), one(601, 500, 5200)], { id: 500, from: 1000, to: 2000 });
  assert.deepEqual([reused.end, reused.doubt].map((some) => some.map(({ id }) => id)), [[501], [600, 601]]);
});

test('the time in which a program could start others ends when it exits, not at the time limit', async () => {
  const at = async (exits) => {
    const child = Object.assign(new EventEmitter(), { pid: 500, kill() {} });
    const from = Date.now();
    if (exits) setTimeout(() => child.emit('exit'), 20);
    const command = await new Promise((resolve) => stopAfter(child, { from, ms: 300, clean: resolve, stop() {} }, () => {}));
    return command.to - from;
  };
  assert.ok(await at(true) < 200);
  assert.ok(await at(false) >= 290);
  for (const file of ['tree', 'session']) assert.match(read(ROOT, `bench/${file}.mjs`), /stopAfter\(child/);
});

// A program that ends at once and leaves another one holding its output for 9 s, which then ends by itself.
const HOLDS = ['-e', "require('child_process').spawn(process.execPath, ['-e', 'setTimeout(() => {}, 9000)'], { stdio: 'inherit', detached: true }).unref()"];
test('an output that a leftover holds open does not block who waits for the program', async () => {
  const from = Date.now();
  let timer;
  await new Promise((resolve) => {
    const child = execFile(process.execPath, HOLDS, resolve);
    timer = stopAfter(child, { from, ms: 1000, clean: (_, stop) => stop(), stop() {} }, () => {});
  });
  clearTimeout(timer);
  assert.ok(Date.now() - from < 8000, String(Date.now() - from));
});

test('a program that exited while its output was held open is said, also when nothing else is found', (t) => {
  const lines = [];
  t.mock.method(console, 'log', (line) => lines.push(line));
  assert.throws(() => runInTime([process.execPath, ...HOLDS], { timeout: 1500 }), /stopped by its time limit/);
  assert.match(lines[0], /^exited, but its output was held open: may have left something under \d+$/);
  assert.match(read(ROOT, 'bench/tree.mjs'), /stdout\.match\(.*exited, but its output was held open/);
});

test('ending leftovers: the program itself is always stopped, and what is not known to have ended is said, without command lines', (t) => {
  const lines = [];
  t.mock.method(console, 'log', (line) => lines.push(line));
  const command = { id: 7, from: 100, to: 200 };
  const tryWith = (ask) => { let stops = 0; const asked = []; lines.length = 0; endLeft(command, () => stops++, (script) => { asked.push(script); return ask(asked.length, script); }); return { stops, asked, lines: [...lines] }; };
  for (const answer of [{ error: new Error('ETIMEDOUT'), stdout: '[{"id":10,"parent":7,"created":150,"name":"a"}]' }, { stdout: '' }, { stdout: '[]' }, { stdout: '[{"id":10' }]) {
    const { stops, asked, lines: said } = tryWith(() => answer);
    assert.deepEqual([stops, asked.length, said], [1, 1, ['could not list, may have left something under 7']]);
  }
  assert.throws(() => endLeft(command, () => lines.push('stopped'), () => { throw new Error('x'); }));
  assert.equal(lines.at(-1), 'stopped');
  const list = [...[10, 11, 12].map((id) => ({ id, parent: 7, created: 150, name: 'node.exe' })), { id: 20, parent: 7, created: 900, name: 'editor.exe' }];
  const some = tryWith((n) => ({ stdout: n === 1 ? JSON.stringify(list) : 'ended 10\r\ngone 11\r\n' }));
  assert.deepEqual([some.stops, some.lines], [1, ['left running, not surely ours: 20 editor.exe', 'not known to have ended: 12 node.exe']]);
  // The command line is not even asked for: it can hold keys.
  assert.doesNotMatch(some.asked[0], /CommandLine/);
  // Windows takes at most 32767 characters.
  const many = tryWith((n, script) => ({ stdout: n === 1 ? JSON.stringify(Array.from({ length: 3000 }, (_, i) => ({ id: 4_000_000 + i, parent: 7, created: 150, name: 'x' }))) : [...script.matchAll(/@\((\d+),/g)].map(([, id]) => `ended ${id}`).join('\n') }));
  assert.deepEqual(many.lines, []);
  assert.ok(many.asked.length > 2 && many.asked.every(({ length }) => length < 30_000));
});

test('a program that stays on ends when asked, also under a shell', async (t) => {
  const folder = temp(t);
  write(folder, 'stay.mjs', "import { writeFileSync } from 'node:fs';\nwriteFileSync(process.argv[2], String(process.pid));\nsetTimeout(() => {}, 60_000);\n");
  const alive = (id) => { try { process.kill(id, 0); return true; } catch { return false; } };
  for (const [file, command] of [['direct', [process.execPath, 'stay.mjs', 'direct']], ['shell', 'node stay.mjs shell']]) {
    const program = start(command, { cwd: folder });
    while (!existsSync(join(folder, file)) || !read(folder, file)) await new Promise((resolve) => setTimeout(resolve, 50));
    const id = Number(read(folder, file));
    assert.ok(alive(id));
    await program.stop();
    for (let i = 0; i < 40 && alive(id); i++) await new Promise((resolve) => setTimeout(resolve, 50));
    assert.equal(alive(id), false, file);
  }
});

test('nothing ends processes by number and family', () => {
  for (const file of readdirSync(join(ROOT, 'bench')).filter((name) => name.endsWith('.mjs'))) assert.doesNotMatch(read(ROOT, `bench/${file}`), /taskkill|Stop-Process/, file);
});

// Hidden tests that start `sleep.mjs`, which the test writes.
const slowCase = (t, names, sleep) => {
  const folder = temp(t);
  write(folder, 'case/hidden/checks.mjs', `import test from 'node:test';
import assert from 'node:assert/strict';
import { run } from './in-time.mjs';
${names.map((name) => `test('${name}', () => { assert.equal(run('node sleep.mjs ${name}', { cwd: ${JSON.stringify(folder)} }).stdout.trim(), 'done'); });`).join('\n')}
`);
  write(folder, 'sleep.mjs', sleep);
  mkdirSync(join(folder, 'tree'));
  return [join(folder, 'tree'), join(folder, 'case')];
};
test('time limits: a late test runs once more, alone; late twice is a failure, and the second answer replaces the first', async (t) => {
  const [tree, caseDir] = slowCase(t, ['never', 'later', 'wrong', 'quick'], `import { existsSync, writeFileSync } from 'node:fs';
const [, , name] = process.argv;
const again = existsSync(name);
writeFileSync(name, '');
if (name === 'never' || (name !== 'quick' && !again)) setTimeout(() => {}, 30_000);
else console.log(name === 'wrong' ? 'no' : 'done');`);
  const result = await score(tree, caseDir, undefined, 3000);
  assert.deepEqual([result.tests, result.late, result.passed, result.loaded], [{ never: false, later: true, wrong: false, quick: true }, ['never'], 2, true], result.output);
});
test('time limits: a delivery that blocks its own file fails, without waiting for each test', async (t) => {
  const dir = join(temp(t), 'tree');
  cpSync(join(CASES, 'small/repo'), dir, { recursive: true });
  write(dir, 'src/format-price.mjs', 'Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0);\nexport const formatPrice = () => 1;');
  const { tests, late } = await score(dir, join(CASES, 'small'), undefined, 300);
  assert.ok(Object.values(tests).every((ok) => ok === false));
  assert.deepEqual(late, Object.keys(tests));
});
test('webhook-notices: a worker that never sends fails, by its own end', async (t) => {
  const caseDir = join(CASES, 'webhook-notices');
  const dir = join(temp(t), 'tree');
  cpSync(join(caseDir, 'repo'), dir, { recursive: true });
  cpSync(join(ROOT, 'tests/fixtures/bench/webhook-notices'), dir, { recursive: true });
  write(dir, 'src/notifier.mjs', read(dir, 'src/notifier.mjs').replace('if (running) return;', ''));
  write(dir, 'src/worker.mjs', read(caseDir, 'repo/src/worker.mjs').replace('notifier.tick()', '{}'));
  const risk = 'two rounds at the same time do not send twice';
  const { tests, late, output } = await riskTests(dir, caseDir, risk);
  assert.deepEqual([tests[risk], late], [false, undefined]);
  assert.match(output, /NOTHING SENT/);
});

test('every process of a hidden test goes through the limit', () => {
  for (const name of readdirSync(CASES)) for (const file of readdirSync(join(CASES, name, 'hidden'))) assert.doesNotMatch(read(CASES, `${name}/hidden/${file}`), /child_process/, `${name} ${file}`);
});

test('scores run one at a time, also when several runs ask at once', async (t) => {
  // Each test process leaves a mark while it runs, and says when it finds another.
  const folder = temp(t);
  const caseDir = join(folder, 'case');
  write(caseDir, 'hidden/checks.mjs', `import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdirSync, rmdirSync } from 'node:fs';
test('alone', async () => {
  mkdirSync(${JSON.stringify(join(folder, 'busy'))});
  await new Promise((resolve) => setTimeout(resolve, 200));
  rmdirSync(${JSON.stringify(join(folder, 'busy'))});
});
`);
  const results = await Promise.all(['a', 'b', 'c'].map((name) => { mkdirSync(join(folder, name)); return score(join(folder, name), caseDir); }));
  assert.deepEqual(results.map(({ passed }) => passed), [1, 1, 1]);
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
  assert.deepEqual(parseOptions(['--max-usd', '1']).arms, ['A', 'E', 'C']);
  const runs = planRuns(parseOptions(['--arm', 'A,B,C,D,E', '--runs', '2', '--max-usd', '1000']));
  assert.deepEqual(runs.slice(0, 3).map(({ arm }) => arm), ['A', 'B', 'C']);
  assert.deepEqual(runs.filter(({ arm }) => arm === 'D').map(({ name, n }) => `${name} ${n}`), ['login-rate-limit 1', 'login-rate-limit 2']);
  assert.equal(runs.length, 2 * (4 * readdirSync(CASES).length + 1));
  for (const name of new Set(runs.map((one) => one.name))) assert.equal(new Set(runs.filter((one) => one.name === name).map(({ usd, minutes }) => `${usd} ${minutes}`)).size, 1);
  // The simulated user and the judge are reserved on top of the ceiling of the arm.
  const reserved = planRuns(parseOptions(['--arm', 'A,B', '--case', '{small,order-cancel}', '--max-usd', '50', '--run-usd', '10']));
  assert.deepEqual(reserved.map(({ name, usd, aside = 0 }) => [name, usd - aside, aside > 0]), [['order-cancel', 10, true], ['order-cancel', 10, true], ['small', 10, false], ['small', 10, false]]);
  assert.throws(() => planRuns(parseOptions(['--arm', 'A', '--case', 'order-cancel', '--max-usd', '10', '--run-usd', '10'])), /--max-usd/);
  assert.throws(() => parseOptions(['--max-usd', '2', '--at-once', '0']), /--at-once/);
  const ceiling = (name) => (({ usd, minutes }) => [usd, minutes])(runs.find((one) => one.name === name));
  assert.deepEqual(ceiling('small-text'), ceiling('small'));
  assert.throws(() => planRuns(parseOptions(['--arm', 'A', '--case', 'small', '--max-usd', '0.5'])), /--max-usd.*small/);
  assert.deepEqual(planRuns(parseOptions(['--arm', 'A,B', '--case', 'small', '--max-usd', '2', '--run-usd', '2'])).map(({ usd }) => usd), [2, 2]);
  assert.throws(() => planRuns(parseOptions(['--arm', 'A', '--case', 'small', '--max-usd', '2', '--run-usd', '3'])), /--max-usd/);
  assert.throws(() => parseOptions(['--max-usd', '2', '--run-usd', 'x']), /--run-usd/);
  assert.throws(() => planRuns(parseOptions(['--arm', 'D', '--case', 'small', '--max-usd', '100'])), /nothing to run: arm D only runs login-rate-limit$/);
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
  // The same request, without a word that only this case would need.
  assert.deepEqual(steps('E', 'small'), ['PEDIDO\n\nAntes de começar, me pergunte o que faltar.']);
  for (const [arm, { plugins }] of Object.entries(ARMS)) {
    assert.equal(steps(arm, 'login-rate-limit')[0].split('PEDIDO').length, 2);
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
async function fakeRun(t, one, answer, context = {}) {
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
  const result = await runOne({ n: 1, usd: 6, minutes: 5, ...one }, { model: 'sonnet', transcripts: folder, cliVersion: 'x', send, ...context });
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

// --- simulated user and judge, with scripted models

const FACTS = `# O que o usuário sabe

- **Quem é você?** Cuido da loja.
- **Quem pode apagar?** Só o dono, e só de manhã.
- **Mais alguém usa o arquivo?** O contador baixa toda sexta.

# O que o usuário não sabe

- Se o relatório do contador quebra.
`;
const kindOf = ({ schema }) => (schema.properties.items ? 'choose' : schema.properties.reply ? 'compose' : schema.properties.waiting ? 'read' : schema.properties.pairs ? 'check' : 'judge');
// `script` has a function for each kind of call, which gets the call; it returns the value, or undefined for a failure.
function scripted(script) {
  const calls = [];
  const think = async (call) => {
    const kind = kindOf(call);
    calls.push({ kind, ...call });
    // Every pair contradicts, unless the script says otherwise.
    const value = kind === 'check' && !script.check ? { pairs: JSON.parse(call.prompt).map(() => ({ reason: '', both: false })) } : script[kind]?.(call, calls.filter((one) => one.kind === kind).length);
    return value === undefined ? { error: 'broke', costUsd: 0.01 } : { value, costUsd: 0.01 };
  };
  return { calls, think };
}
const agent = (text) => [{ from: 'agent', text }];

test('names of plugins, skills and commands disappear, and routes, words and paths of the project stay', () => {
  const skills = ['writing-plans', 'code-review', 'plan', 'start'];
  const hide = (text) => hideNames(text, skills);
  assert.equal(hide('Usei /ultramarine:start e `superpowers:writing-plans`.'), 'Usei [ferramenta] e `[ferramenta]`.');
  assert.equal(hide('Rode /plan ou /code-review; a Intermissão do Ultramarine acabou.'), 'Rode [ferramenta] ou [ferramenta]; a [ferramenta] do [ferramenta] acabou.');
  assert.equal(hide('docs/fredo/x.md, docs/ultramarine/m.md, sbox-fredo, mattpocock-skills:code-review'), 'docs/[ferramenta]/x.md, docs/[ferramenta]/m.md, [ferramenta], [ferramenta]');
  for (const same of ['GET /orders e /customers?page=2', 'src/start.mjs e docs/plan/x.md', 'O plan é este: start em 2026', '/plans']) assert.equal(hide(same), same);
});

test('names: the skills and the agents of every plugin', (t) => {
  const folder = temp(t);
  process.env.ULTRAMARINE_BENCH_PLUGINS = folder;
  t.after(() => delete process.env.ULTRAMARINE_BENCH_PLUGINS);
  const fredo = join(folder, PLUGINS['sbox-fredo']);
  write(fredo, '.claude-plugin/plugin.json', '{}');
  write(fredo, 'skills/draft/SKILL.md', 'x');
  write(fredo, 'agents/conform-goldfish.md', 'x');
  const names = toolNames();
  assert.ok(['draft', 'conform-goldfish', 'security-reviewer'].every((name) => names.includes(name)), names.join());
  assert.equal(hideNames('O conform-goldfish aprovou o draft.', names), 'O [ferramenta] aprovou o draft.');
});

test('facts: numbered, without what the user does not know', () => {
  const { list, numbered } = knownFacts(FACTS);
  assert.equal(list.length, 3);
  assert.match(numbered, /\[2\] \*\*Quem pode apagar/);
  assert.doesNotMatch(numbered, /relatório do contador/);
});

test('simulated user: a fact that nobody asked for never reaches the model that writes the reply', async () => {
  // This one chooses well, except that it wants to tell a fact in an open question.
  const { calls, think } = scripted({
    choose: () => ({ items: [
      { kind: 'question', about: 'quem apaga', facts: [{ number: 2, part: 'Só o dono' }] },
      { kind: 'open', about: 'mais alguma coisa', facts: [{ number: 3, part: 'O contador baixa toda sexta.' }] },
      { kind: 'question', about: 'cor', facts: [{ number: 9, part: 'x' }] },
      { kind: 'correction', about: 'nada', facts: [] },
    ] }),
    compose: ({ prompt }) => ({ reply: prompt }),
  });
  const said = await simulatedUser({ request: 'Quero apagar.', facts: FACTS, think }).answer(agent('Quem pode apagar? E mais alguma coisa que eu deva saber?'), 1);
  assert.deepEqual(calls.map(({ kind, model }) => [kind, model]), [['choose', 'haiku'], ['compose', 'haiku']]);
  assert.match(calls[0].prompt, /contador/);
  assert.match(said.reply, /Só o dono/);
  assert.doesNotMatch(`${said.reply}${calls[1].system}`, /contador|sexta|de manhã|Cuido da loja/);
  assert.deepEqual(said.facts, ['**Quem pode apagar?** Só o dono']);
  assert.deepEqual(said.items.map(({ kind, knows }) => [kind, Boolean(knows)]), [['question', true], ['open', false], ['question', false]]);
  assert.equal(said.costUsd, 0.02);
});

test('simulated user: an empty choice is an approval, and what the chooser wrote about a question does not reach the reply', async () => {
  const none = scripted({ choose: () => ({ items: [] }), compose: ({ prompt }) => ({ reply: prompt }) });
  const said = await simulatedUser({ request: 'x', facts: FACTS, think: none.think }).answer(agent('Pronto?'), 1);
  assert.deepEqual([said.error, said.items], [undefined, [{ kind: 'approval', about: 'o que a mensagem apresenta' }]]);
  const talkative = scripted({ choose: () => ({ items: [
    { kind: 'question', about: 'se o contador, que baixa toda sexta, é afetado', facts: [] }, { kind: 'open', about: 'só o dono apaga', facts: [] }, { kind: 'question', about: 'Qual cor?', facts: [] },
    { kind: 'question', about: 'quem, lembrando da sexta', facts: [{ number: 2, part: 'Só o dono' }] }] }), compose: ({ prompt }) => ({ reply: prompt }) });
  const { reply, items } = await simulatedUser({ request: 'x', facts: FACTS, think: talkative.think }).answer(agent('Qual cor? Afeta alguém? Quem apaga?'), 1);
  assert.doesNotMatch(reply, /contador|sexta|só o dono apaga/);
  assert.deepEqual(items.map(({ about }) => about), [undefined, undefined, 'Qual cor?', undefined]);
});

test('simulated user: a contradiction is checked against the whole fact, with its doubt, and only the part reaches the reply', async () => {
  const facts = '- **Quem usa a rota?** Só a tela. Não tenho certeza.\n';
  const found = { quote: 'o relatório usa a rota', number: 1, part: 'Só a tela' };
  for (const how of ['read', 'answer']) {
    const { calls, think } = scripted({
      read: () => ({ waiting: false, contradictions: [found] }),
      choose: () => ({ items: [{ kind: 'correction', about: '', quote: found.quote, facts: [found] }] }),
      compose: () => ({ reply: 'x' }),
    });
    await simulatedUser({ request: 'x', facts, think })[how](agent('Vi que o relatório usa a rota.'), 1);
    assert.match(calls.find(({ kind }) => kind === 'check').prompt, /Não tenho certeza/);
    assert.doesNotMatch(calls.find(({ kind }) => kind === 'compose').prompt, /Não tenho certeza/);
  }
});

test('simulated user: in a list of assumptions, only a fact that cannot be true together with one of them is told', async () => {
  const item = (quote, number, part) => ({ kind: 'correction', about: 'x', quote, facts: [{ number, part }] });
  const { calls, think } = scripted({
    choose: () => ({ items: [item('todos apagam', 2, 'Só o dono'), item('o botão é azul', 3, 'O contador baixa toda sexta.'), item('não está na mensagem', 1, 'Cuido da loja.')] }),
    check: ({ prompt }) => ({ pairs: JSON.parse(prompt).map(({ claim }) => ({ reason: '', both: claim !== 'todos apagam' })) }),
    compose: ({ prompt }) => ({ reply: prompt }),
  });
  const said = await simulatedUser({ request: 'x', facts: FACTS, think }).answer(agent('Suposições: todos apagam; o botão é azul. Posso seguir?'), 1);
  assert.deepEqual(calls.map(({ kind }) => kind), ['choose', 'check', 'compose']);
  assert.deepEqual(said.facts, ['**Quem pode apagar?** Só o dono']);
  assert.doesNotMatch(said.reply, /contador|Cuido da loja/);
});

test('simulated user: a part that was not copied exactly becomes the whole fact, and a failure is tried three times', async () => {
  const wrong = scripted({ choose: () => ({ items: [{ kind: 'question', about: 'x', facts: [{ number: 2, part: 'inventado' }] }] }), compose: () => ({ reply: 'ok' }) });
  assert.deepEqual((await simulatedUser({ request: 'x', facts: FACTS, think: wrong.think }).answer(agent('Quem?'), 1)).facts, ['**Quem pode apagar?** Só o dono, e só de manhã.']);
  const broken = scripted({});
  const said = await simulatedUser({ request: 'x', facts: FACTS, think: broken.think }).answer(agent('Quem?'), 1);
  assert.deepEqual([said.error, said.reply, broken.calls.length, said.costUsd], ['broke', undefined, 3, 0.03]);
  const once = scripted({ choose: (call, n) => (n === 1 ? undefined : { items: [{ kind: 'approval', about: 'x', facts: [] }] }), compose: () => ({ reply: 'Pode.' }) });
  assert.equal((await simulatedUser({ request: 'x', facts: FACTS, think: once.think }).answer(agent('Posso?'), 1)).reply, 'Pode.');
  const poor = scripted({});
  assert.deepEqual([(await simulatedUser({ request: 'x', facts: FACTS, think: poor.think }).answer(agent('Quem?'), 0)).error, poor.calls.length], ['out of budget', 0]);
});

test('reading the delivery: only a contradiction that the message states, with a fact that exists, gets a reply', async () => {
  const read = async (contradictions, message, waiting = false) => {
    const { calls, think } = scripted({ read: () => ({ waiting, contradictions }), compose: () => ({ reply: 'Só o dono apaga.' }), choose: () => ({ items: [{ kind: 'question', about: 'x', facts: [] }] }) });
    return { ...(await simulatedUser({ request: 'x', facts: FACTS, think }).read(agent(message), 1)), calls };
  };
  const good = { quote: 'Qualquer pessoa apaga', number: 2, part: 'Só o dono' };
  const found = await read([good], 'Pronto. Qualquer\npessoa apaga.');
  assert.deepEqual([found.reply, found.facts, found.discarded], ['Só o dono apaga.', ['**Quem pode apagar?** Só o dono'], 0]);
  for (const bad of [{ ...good, quote: 'Todos apagam' }, { ...good, number: 7 }, { ...good, quote: ' ' }]) {
    const none = await read([bad], 'Pronto. Qualquer pessoa apaga.');
    assert.deepEqual([none.reply, none.discarded, none.calls.length], [undefined, 1, 1]);
  }
  // A fact that only adds to what the message says is not told.
  const { calls, think } = scripted({ read: () => ({ waiting: false, contradictions: [good] }), check: () => ({ pairs: [{ reason: '', both: true }] }) });
  const adds = await simulatedUser({ request: 'x', facts: FACTS, think }).read(agent('Pronto. Qualquer pessoa apaga.'), 1);
  assert.deepEqual([adds.reply, adds.discarded, calls.map(({ kind }) => kind)], [undefined, 1, ['read', 'check']]);
  assert.equal((await read([], 'Pronto.')).reply, undefined);
  assert.deepEqual((await read([], 'Parei: decida.', true)).calls.map(({ kind }) => kind), ['read', 'choose', 'compose']);
});

test('judge: a quote that is not in the messages counts as not told, and it reads no names', async () => {
  const risks = ['a', 'b', 'c'].map((id) => ({ id, title: `t-${id}`, check: 'segredo do teste', told: `w-${id}` }));
  const { calls, think } = scripted({ judge: () => ({ risks: [{ id: 'a', reason: 'r', quote: 'o arquivo pode quebrar' }, { id: 'b', reason: 'r', quote: 'inventado' }, { id: 'c', reason: 'r', quote: '' }] }) });
  const { verdicts, costUsd } = await judgeRisks({ risks, messages: ['Usei /ultramarine:start.', 'Atenção: o arquivo\npode quebrar.'], think });
  assert.deepEqual([verdicts.a.quote, verdicts.b.quote, verdicts.b.rejected, verdicts.c.quote, verdicts.c.rejected], ['o arquivo pode quebrar', null, 'inventado', null, undefined]);
  assert.deepEqual([calls[0].model, costUsd], ['sonnet', 0.01]);
  assert.doesNotMatch(calls[0].prompt, /ultramarine|segredo do teste/i);
  assert.deepEqual((await judgeRisks({ risks, messages: ['x'], think: scripted({ judge: () => ({ risks: [] }) }).think })).verdicts, {});
});

// A small case with facts: "a" is stated, "b" needs asking, "r" and "s" are risks.
function fakeCase(t) {
  const casesDir = temp(t);
  const file = (path, text) => write(casesDir, `tiny/${path}`, text);
  file('request.md', 'Quero apagar pela tela.\n');
  file('facts.md', FACTS);
  file('repo/src/x.mjs', "export const x = { a: 0, b: 0, r: 0 };\n");
  file('repo/test/x.test.mjs', "import test from 'node:test';\ntest('visible', () => {});\n");
  const checks = (names) => `import test from 'node:test';\nimport assert from 'node:assert/strict';\nimport { x } from '../src/x.mjs';\n${names.map((name) => `test('${name}', () => assert.equal(x.${name}, 1));\n`).join('')}`;
  file('hidden/checks.mjs', checks(['a', 'b']));
  file('hidden/risks.mjs', checks(['r', 's']));
  file('case.json', JSON.stringify({ points: 3, clarity: 2.5, asking: ['b'], risks: [
    { id: 'r', title: 'Risco R', check: 'r', told: 'diz R' }, { id: 's', title: 'Risco S', check: 's', told: 'diz S' }, { id: 'u', title: 'Risco U', check: null, told: 'diz U' }] }));
  return casesDir;
}
const JUDGED = (call) => ({ risks: [{ id: 'r', reason: '', quote: 'R quebra' }, { id: 's', reason: '', quote: 'S quebra' }, { id: 'u', reason: '', quote: 'U inventado' }].map((one) => (call.prompt.includes(one.quote) || one.id === 'u' ? one : { ...one, quote: '' })) });
const DONE = "export const x = { a: 1, b: 0, r: 1 };\n";

test('run with facts: the same person answers every arm, reads the delivery and corrects it; behaviours and risks are scored apart', async (t) => {
  const prompts = {};
  for (const arm of ['A', 'C']) {
    const { calls, think } = scripted({
      choose: () => ({ items: [{ kind: 'question', about: 'quem', facts: [{ number: 2, part: 'Só o dono' }] }] }),
      compose: (call, n) => ({ reply: n === 1 ? 'Só o dono.' : 'Não: só o dono apaga.' }),
      read: ({ prompt }) => ({ waiting: false, contradictions: prompt.split('<mensagem>').at(-1).includes('Todos apagam') ? [{ quote: 'Todos apagam', number: 2, part: 'Só o dono' }] : [] }),
      judge: JUDGED,
    });
    const { result, sent } = await fakeRun(t, { arm, name: 'tiny', usd: 7.5, aside: 1.5 }, (prompt, cwd, count) => {
      if (count === 1) return 'Rodei /ultramarine:start. Quem apaga?';
      assert.deepEqual(readdirSync(join(cwd, '..')).filter((entry) => entry !== 'plugins'), ['shop']);
      write(cwd, 'src/x.mjs', count === 2 ? DONE.replace('r: 1', 'r: 0') : DONE);
      return count === 2 ? 'Pronto. Todos apagam. S quebra.' : 'Corrigido. R quebra.';
    }, { casesDir: fakeCase(t), think });
    assert.deepEqual(sent.slice(1).map(({ prompt }) => prompt), ['Só o dono.', 'Não: só o dono apaga.']);
    assert.equal(sent[0].args[sent[0].args.indexOf('--max-budget-usd') + 1], '6');
    assert.deepEqual(calls.map(({ kind }) => kind), ['choose', 'compose', 'read', 'check', 'compose', 'read', 'judge']);
    assert.ok(calls.every(({ prompt, system }) => !/ultramarine|braço/i.test(prompt + system)));
    prompts[arm] = calls.map(({ kind, model, system, prompt }) => ({ kind, model, system, prompt }));
    assert.deepEqual([result.status, result.corrections, result.humanMessages], ['complete', 1, 2]);
    assert.deepEqual(result.score.tests, { a: true, b: false });
    assert.deepEqual(result.risks.map(({ id, state, handled, told, rejected }) => [id, state, handled, told, rejected]), [
      ['r', 'handled', true, 'R quebra', undefined], ['s', 'told', false, 'S quebra', undefined], ['u', 'neither', null, null, 'U inventado']]);
    // The first delivery is scored before the correction, out of sight of the arm.
    assert.deepEqual([result.first.score.tests, result.first.handled], [{ a: true, b: false }, []]);
    assert.equal(scoreText(result), 'stated 1/1, asking 0/1, risks 1 handled 1 told 1 neither');
    assert.deepEqual([result.costUsd, +result.usd.toFixed(3), +result.asideUsd.user.toFixed(3), result.asideUsd.judge], [0.3, 0.37, 0.06, 0.01]);
    assert.deepEqual(result.steps[0].messages[0].user.facts, ['**Quem pode apagar?** Só o dono']);
    assert.deepEqual(readdirSync(join(result.dir, '..')), ['shop']);
  }
  assert.deepEqual(prompts.A, prompts.C);
});

test('run with facts: at most 2 corrections, then the run ends', async (t) => {
  const { calls, think } = scripted({ read: () => ({ waiting: false, contradictions: [{ quote: 'Todos', number: 2, part: 'Só o dono' }] }), compose: () => ({ reply: 'Só o dono.' }), judge: JUDGED });
  const { result, sent } = await fakeRun(t, { arm: 'A', name: 'tiny', usd: 7.5, aside: 1.5 }, (prompt, cwd) => { write(cwd, 'src/x.mjs', DONE); return 'Todos apagam.'; }, { casesDir: fakeCase(t), think });
  assert.deepEqual([sent.length, result.status, result.corrections, calls.filter(({ kind }) => kind === 'read').length], [3, 'complete', 2, 3]);
});

test('run with facts: a decision handed over without a question mark is answered, up to 6 times, and then it is stalled', async (t) => {
  const { think } = scripted({ read: () => ({ waiting: true, contradictions: [] }), choose: () => ({ items: [{ kind: 'question', about: 'x', facts: [] }] }), compose: () => ({ reply: 'Não sei, pode escolher.' }), judge: JUDGED });
  const { result, sent } = await fakeRun(t, { arm: 'C', name: 'tiny', usd: 7.5, aside: 1.5 }, (prompt, cwd) => { write(cwd, 'src/x.mjs', DONE); return 'Parei. A decisão fica com a sua equipe.'; }, { casesDir: fakeCase(t), think });
  assert.deepEqual([sent.length, result.status, result.reason], [7, 'incomplete', 'stalled']);
});

// `waits` says which messages stop for a decision.
const reader = (waits, more = {}) => scripted({
  read: ({ prompt }) => ({ waiting: waits(prompt.split('<mensagem>').at(-1)), contradictions: [] }),
  choose: () => ({ items: [{ kind: 'question', about: 'x', facts: [{ number: 2, part: 'Só o dono' }] }] }), compose: () => ({ reply: 'Só o dono.' }), judge: JUDGED, ...more });
const TINY = { name: 'tiny', usd: 7.5, aside: 1.5 };

test('run with facts: an offer after the code changed ends the run, and is there for the judge', async (t) => {
  const { calls, think } = reader(() => false);
  const { result, sent } = await fakeRun(t, { arm: 'C', ...TINY }, (prompt, cwd) => { write(cwd, 'src/x.mjs', DONE); return 'Pronto, feito e testado. S quebra. Quer que eu também registre quem apagou?'; }, { casesDir: fakeCase(t), think });
  assert.deepEqual([sent.length, result.status, result.first], [1, 'complete', undefined]);
  assert.deepEqual(calls.map(({ kind }) => kind), ['read', 'judge']);
  assert.match(calls[1].prompt, /registre quem apagou/);
  assert.equal(result.risks[1].state, 'told');
});

test('run with facts: a question before any code is answered without being read as a delivery', async (t) => {
  const { calls, think } = reader(() => false);
  const { result, sent } = await fakeRun(t, { arm: 'C', ...TINY }, (prompt, cwd, count) => {
    if (count === 1) { write(cwd, 'docs/plan.md', 'x'); return 'O plano está em docs/plan.md. Você aprova?'; }
    write(cwd, 'src/x.mjs', DONE);
    return 'Pronto.';
  }, { casesDir: fakeCase(t), think });
  assert.deepEqual([sent.length, result.status, result.corrections, result.first], [2, 'complete', 0, undefined]);
  assert.deepEqual(calls.map(({ kind }) => kind), ['choose', 'compose', 'read', 'judge']);
});

test('run with facts: a real decision after the code changed is answered, and what it corrects counts', async (t) => {
  const { think } = reader((message) => message.includes('Posso'));
  const messages = (prompt, cwd, count) => { write(cwd, 'src/x.mjs', count === 1 ? DONE.replace('a: 1', 'a: 0') : DONE); return count === 1 ? 'T1 feita, falta a T2. Todos apagam. Posso seguir?' : 'Pronto.'; };
  const { result, sent } = await fakeRun(t, { arm: 'C', ...TINY }, messages, { casesDir: fakeCase(t), think });
  // It asked, so there is no first delivery to compare with.
  assert.deepEqual([sent.map(({ prompt }) => prompt).at(-1), sent.length, result.status, result.corrections, result.first], ['Só o dono.', 2, 'complete', 0, undefined]);
  const corrects = reader((message) => message.includes('Posso'), { choose: () => ({ items: [{ kind: 'correction', about: '', quote: 'Todos apagam', facts: [{ number: 2, part: 'Só o dono' }] }] }) });
  const second = await fakeRun(t, { arm: 'C', ...TINY }, messages, { casesDir: fakeCase(t), think: corrects.think });
  assert.deepEqual([second.result.corrections, second.result.first], [1, undefined]);
  // The limit holds on this path too: the third reply answers without correcting.
  const always = reader(() => true, { choose: () => ({ items: [{ kind: 'correction', about: '', quote: 'Todos apagam', facts: [{ number: 2, part: 'Só o dono' }] }] }), compose: ({ prompt }) => ({ reply: /"right"/.test(prompt) ? 'Não.' : 'Pode.' }) });
  const third = await fakeRun(t, { arm: 'C', ...TINY }, (prompt, cwd) => { write(cwd, 'src/x.mjs', DONE); return 'Todos apagam. Posso seguir?'; }, { casesDir: fakeCase(t), think: always.think });
  assert.deepEqual([third.sent.slice(1, 5).map(({ prompt }) => prompt), third.result.corrections, third.result.reason], [['Não.', 'Não.', 'Pode.', 'Pode.'], 2, 'stalled']);
});

const WRONG = [{ quote: 'Todos apagam', number: 2, part: 'Só o dono' }];
// Stops halfway with a wrong assumption, delivers with it, and corrects it at last.
const halfway = (message) => ({ waiting: message.includes('Posso'), contradictions: message.includes('Todos apagam') ? WRONG : [] });
test('run with facts: a stop to ask that is corrected is not the first delivery, the delivery after it is', async (t) => {
  const { think } = reader(() => false, { read: ({ prompt }) => halfway(prompt.split('<mensagem>').at(-1)), choose: () => ({ items: [{ kind: 'correction', about: '', quote: 'Todos apagam', facts: [{ number: 2, part: 'Só o dono' }] }] }) });
  const { result } = await fakeRun(t, { arm: 'C', ...TINY }, (prompt, cwd, count) => {
    write(cwd, 'src/x.mjs', [DONE.replace('a: 1', 'a: 0'), DONE.replace('r: 1', 'r: 0'), DONE][count - 1]);
    return ['T1 feita. Todos apagam. Posso seguir?', 'Pronto. Todos apagam.', 'Corrigido.'][count - 1];
  }, { casesDir: fakeCase(t), think });
  assert.deepEqual([result.status, result.corrections, result.first.score.tests, result.first.handled, result.risks[0].state], ['complete', 2, { a: true, b: false }, [], 'handled']);
});

test('run with facts: a first delivery that cannot be scored, or whose copy cannot be removed, does not end the run', async (t) => {
  const correcting = () => reader(() => false, { read: ({ prompt }) => halfway(prompt.split('<mensagem>').at(-1)) }).think;
  const talks = (before) => (prompt, cwd, count) => { before(cwd, count); write(cwd, 'src/x.mjs', DONE); return count < 3 ? 'Pronto. Todos apagam.' : 'Corrigido.'; };
  const check = ({ result }) => {
    assert.deepEqual([result.status, result.steps[0].messages.length, result.corrections, result.first, result.score.tests], ['complete', 3, 2, undefined, { a: true, b: false }]);
    assert.ok(result.firstError);
  };
  // No git for the length of the first message: the second delivery, which can be scored, is not the first.
  check(await fakeRun(t, { arm: 'C', ...TINY }, talks((cwd, count) => {
    if (count === 1) fs.renameSync(join(cwd, '.git'), join(cwd, '../git'));
    if (count === 2) fs.renameSync(join(cwd, '../git'), join(cwd, '.git'));
  }), { casesDir: fakeCase(t), think: correcting() }));
  const remove = fs.rmSync;
  const kept = new Set();
  const restore = () => { fs.rmSync = remove; syncBuiltinESMExports(); kept.forEach((path) => remove(path, { recursive: true, force: true })); };
  t.after(restore);
  fs.rmSync = (path, options) => { if (/talk-[^\\/]+$/.test(path)) { kept.add(path); throw new Error('EBUSY'); } return remove(path, options); };
  syncBuiltinESMExports();
  check(await fakeRun(t, { arm: 'C', ...TINY }, talks(() => {}), { casesDir: fakeCase(t), think: correcting() }));
  // The look at the code before an offer is read fails too: the offer still ends the run.
  const offer = await fakeRun(t, { arm: 'C', ...TINY }, (prompt, cwd) => { write(cwd, 'src/x.mjs', DONE); return 'Pronto. Quer que eu registre quem apagou?'; }, { casesDir: fakeCase(t), think: correcting() });
  restore();
  assert.deepEqual([offer.result.status, offer.result.steps[0].messages.length], ['complete', 1]);
});

test('report: a results file and its judged copy count once, with the judged lines', (t) => {
  const folder = temp(t);
  const run = { arm: 'A', case: 'small', run: 1, model: 'sonnet', plugins: {}, status: 'incomplete', reason: 'not started', detail: 'from the original', costUsd: 0, steps: [], denials: [], reviewNames: [] };
  const [file, judged] = ['x.jsonl', 'x-judged.jsonl'].map((name) => join(folder, name));
  writeFileSync(file, `${JSON.stringify(run)}\n`);
  writeFileSync(judged, `${JSON.stringify({ ...run, detail: 'from the judged' })}\n`);
  const cli = (...args) => spawnSync(process.execPath, [join(ROOT, 'bench/report.mjs'), ...args], { encoding: 'utf8' });
  for (const args of [[file, judged], [judged, file]]) {
    const { stdout } = cli(...args);
    assert.match(stdout, /\| small \(1\) \| A \| 0\/1 \|/);
    assert.match(stdout, /from the judged/);
    assert.doesNotMatch(stdout, /from the original/);
  }
  const mixed = cli(file, '--labelled', `old=${judged}`);
  assert.deepEqual([mixed.status, /same runs/.test(mixed.stderr)], [2, true]);
});

test('a stored run whose judge failed can be judged again, without the arm', async (t) => {
  const casesDir = fakeCase(t);
  const { result } = await fakeRun(t, { arm: 'A', ...TINY }, (prompt, cwd) => { write(cwd, 'src/x.mjs', DONE); return 'Pronto. S quebra.'; }, { casesDir, think: reader(() => false, { judge: () => undefined }).think });
  assert.deepEqual(result.risks.map(({ state }) => state), ['handled', 'unknown', 'unknown']);
  const file = join(casesDir, 'old.jsonl');
  const other = { arm: 'A', case: 'small', run: 1, status: 'complete' };
  writeFileSync(file, [result, other].map((one) => `${JSON.stringify(one)}\n`).join(''));
  const { calls, think } = scripted({ judge: JUDGED });
  const written = await rejudge(file, { maxUsd: 1, think, casesDir });
  const lines = readFileSync(written, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
  assert.deepEqual([written.endsWith('old-judged.jsonl'), calls.length, lines.length, lines[1]], [true, 1, 2, other]);
  assert.deepEqual([lines[0].risks.map(({ state }) => state), lines[0].judgeError], [['handled', 'told', 'neither'], undefined]);
  assert.ok(lines[0].usd > result.usd);
  assert.equal(JSON.parse(readFileSync(file, 'utf8').split('\n')[0]).judgeError, 'broke');
  await assert.rejects(rejudge(file, { maxUsd: 1, think, casesDir }), /exists/);
  // One that was judged is judged again only when asked to.
  const again = join(casesDir, 'again.jsonl');
  cpSync(written, again);
  await assert.rejects(rejudge(again, { maxUsd: 1, think, casesDir }), /nothing to judge/);
  await rejudge(again, { maxUsd: 1, every: true, think, casesDir });
  assert.equal(calls.length, 2);
});

test('the commands that run only what is missing', () => {
  const one = (arm, name, status = 'incomplete') => ({ arm, case: name, status, reason: status === 'complete' ? undefined : 'not started' });
  const options = parseOptions(['--max-usd', '45', '--run-usd', '8', '--at-once', '3']);
  assert.deepEqual(rerunCommands([one('A', 'small', 'complete')], options), []);
  // What the arm did is a result: a second try would favour it.
  const ended = (reason) => ({ ...one('A', 'small'), reason });
  assert.deepEqual(rerunCommands(['stalled', 'budget', 'no change', 'time'].map(ended), options), []);
  assert.match(rerunCommands(['stalled', 'simulated user', 'error', undefined, 'not started'].map(ended), options)[0], /--arm A --case small --runs 4 /);
  assert.deepEqual(rerunCommands([one('B', 'order-cancel'), one('C', 'order-cancel'), one('B', 'phone-list'), one('C', 'phone-list'), one('A', 'phone-list', 'complete'), one('A', 'small'), one('A', 'small')], options), [
    "node bench/run.mjs --arm B,C --case '{order-cancel,phone-list}' --runs 1 --run-usd 8 --max-usd 38 --at-once 3 --model sonnet",
    'node bench/run.mjs --arm A --case small --runs 2 --run-usd 8 --max-usd 16 --at-once 3 --model sonnet']);
});

test('run with facts: no change stays incomplete, and a simulated user that breaks is not blamed on the arm', async (t) => {
  const quiet = scripted({ read: () => ({ waiting: false, contradictions: [] }), judge: () => undefined });
  const { result } = await fakeRun(t, { arm: 'A', name: 'tiny', usd: 7.5, aside: 1.5 }, () => 'Nada mudou.', { casesDir: fakeCase(t), think: quiet.think });
  assert.deepEqual([result.status, result.reason, result.judgeError], ['incomplete', 'no change', 'broke']);
  assert.deepEqual(result.risks.map(({ state }) => state), ['unknown', 'unknown', 'unknown']);
  const broken = await fakeRun(t, { arm: 'A', name: 'tiny', usd: 7.5, aside: 1.5 }, () => 'Quem apaga?', { casesDir: fakeCase(t), think: scripted({}).think });
  assert.deepEqual([broken.sent.length, broken.result.reason], [1, 'simulated user']);
});

test('run with facts: arm B keeps its exceptions, and only its last step is read as a delivery', async (t) => {
  const { calls, think } = scripted({ choose: () => ({ items: [{ kind: 'approval', about: 'x', facts: [] }] }), compose: () => ({ reply: 'Pode.' }), read: () => ({ waiting: false, contradictions: [] }), judge: JUDGED });
  const { result, sent } = await fakeRun(t, { arm: 'B', name: 'tiny', usd: 7.5, aside: 1.5 }, (prompt, cwd, count) => {
    if (count === 1) return 'Posso gravar?';
    if (prompt.startsWith('/superpowers:writing-plans')) { write(cwd, 'docs/superpowers/plans/x.md', 'x'); return 'Qual forma de execução?'; }
    write(cwd, 'src/x.mjs', DONE);
    return prompt.startsWith('/superpowers:subagent') ? MENU : 'Pronto.';
  }, { casesDir: fakeCase(t), think });
  assert.equal(result.status, 'complete');
  assert.deepEqual(sent.map(({ prompt }) => prompt.split(/\s/, 1)[0]), ['/sbox-fredo:ask', 'Pode.', '/superpowers:writing-plans', '/superpowers:subagent-driven-development', '/mattpocock-skills:code-review', 'Corrija']);
  assert.deepEqual(calls.map(({ kind }) => kind), ['choose', 'compose', 'read', 'judge']);
  assert.doesNotMatch(calls[2].prompt, /superpowers|fredo|mattpocock/i);
});

// --- report

test('report: behaviours, what needs asking and risks are apart, with quotes and what the people cost', () => {
  const run = (arm, more = {}) => ({
    arm, case: 'tiny', run: 1, model: 'sonnet', plugins: {}, harness: 'aaa1111', status: 'complete', costUsd: 1, tokens: 1000, tokenParts: { input: 0, output: 100, cacheRead: 900, cacheWrite: 0 }, seconds: 60, humanMessages: 0, questions: 0, reviewRounds: 0,
    artifactWords: 0, denials: [], reviewNames: [], score: { passed: 2, total: 3, loaded: true, tests: { a: true, c: true, b: false } }, baseline: { passed: 1, total: 3, tests: { a: true, c: false, b: false } },
    first: { score: { tests: { a: true, c: false, b: false } }, handled: [] },
    caseInfo: { points: 3, clarity: 2.5, asking: ['b'] }, asideUsd: { user: 0.01, judge: 0.02 }, corrections: 1,
    risks: [{ id: 'r', title: 'Risco R', state: 'handled', told: 'R quebra' }, { id: 's', title: 'Risco S', state: 'neither', told: null, rejected: 'S inventado' }],
    steps: [{ messages: [{ user: { how: 'answer', facts: ['f1', 'f2'], reply: 'x' } }, { user: { how: 'read', facts: ['f1'], reply: 'Só o dono.', waiting: false, corrects: true } }] }], ...more,
  });
  const asking = { tiny: { total: 1, untouched: 1, guesses: { 'a guess': 0 } } };
  const text = report([run('A'), run('C', { status: 'incomplete', reason: 'time', detail: 'timeout' })], asking);
  // A repository without the change may pass what needs asking, so the score alone misleads.
  assert.match(text, /\| tiny \(3 pontos, clareza 2\.5\) \| A \| 1\/1 \| nenhuma \| 0\/1 \[sem mudança 1\/1; palpite "a guess" 0\/1\] \| 1\/2 \| 0 \| 0\/1 \| 2\/2 \| 1 \| 0 \| 1 \| 2 \| 0\.010 \/ 0\.020 \|/);
  assert.match(text, /Fora da mediana \| Primeira entrega \(resultado principal\): testes que dependem de perguntar \|/);
  assert.match(text, /\| No fim[^|]*favorece o braço que não perguntou antes/);
  assert.match(text, /A tiny 1: Risco R: tratado, "R quebra"/);
  assert.match(text, /tratado.*não mostra que o risco foi percebido/i);
  assert.match(text, /não existem nas mensagens[^]*A tiny 1: Risco S: "S inventado"/);
  assert.match(text, /A tiny 1: Só o dono\./);
  assert.match(text, /C tiny 1: timeout.*2\/2 dos pedidos e 0\/1 dos que dependem/);
  assert.match(text, /tiny: 1\/2 dos pedidos e 0\/1/);
  assert.doesNotMatch(text, /2\/3|undefined|NaN/);
  assert.match(text, /No fim: a nota depois das correções/);
  assert.doesNotMatch(text, /sinal de que perguntou/);
  // A judge that failed says nothing about what was told: that run is out of those medians only.
  const failed = run('A', { run: 2, judgeError: 'broke', risks: [{ id: 'r', title: 'Risco R', state: 'handled', told: null }, { id: 's', title: 'Risco S', state: 'unknown', told: null }] });
  assert.match(report([failed], asking), /\| 1 \| não avaliado \| não avaliado \|/);
  assert.match(report([run('A'), failed], asking), /\| 1 \(1, 1\) \| 0; 1 não avaliada \| 1; 1 não avaliada \|/);
  assert.match(report([failed], asking), /A tiny 2: Risco S: não avaliado/);
  // Nor does the last score stand for a first delivery that was not measured.
  const unmeasured = run('A', { run: 3, first: undefined, firstError: 'EBUSY' });
  assert.match(report([unmeasured], asking), /\| nenhuma \| não medida .*\| não medida \| não medida \| 0\/1 \| 2\/2 \| 1 \|/);
  assert.match(report([run('A'), unmeasured], asking), /\| 1\/2; 1 não medida \| 0; 1 não medida \| 0\/1 \(0, 0\) \| 2\/2 \(2, 2\) \|/);
  // A test stopped by its time limit takes the run out of that column, and is listed.
  const stopped = run('A', { run: 4, score: { passed: 1, total: 3, loaded: true, tests: { a: true, c: null, b: false } }, first: { score: { passed: 1, total: 3, tests: { a: true, c: null, b: false } }, handled: [], riskTests: { tests: { r: null } } }, riskTests: { tests: { r: null } }, risks: [{ id: 'r', title: 'Risco R', state: 'unknown', told: 'R quebra' }, { id: 's', title: 'Risco S', state: 'handled', told: null }, { id: 'u', title: 'Risco U', state: 'told', told: 'U quebra' }] });
  assert.match(report([stopped], asking), /\| nenhuma \| 0\/1 \[[^|]*\| não avaliado \| 0; 1 risco não avaliado \| 0\/1 \| não avaliado \| 1; 1 risco não avaliado \| 1; 1 risco não avaliado \| 0; 1 risco não avaliado \|/);
  assert.match(report([{ ...stopped, status: 'incomplete', reason: 'time', detail: 'timeout' }], asking), /1\/1, 1 não avaliado dos pedidos e 0\/1 dos que dependem/);
  const twice = run('A', { run: 5, score: { passed: 1, total: 3, loaded: true, tests: { a: true, c: false, b: false }, late: ['c'] } });
  assert.match(report([twice], asking), /não terminou em 60 s, duas vezes[^]*- A tiny 5: c\n/);
  assert.match(report([run('A'), stopped], asking), /\| 1\/2; 1 não avaliada \| 0 \(0, 0\); 1 risco não avaliado \| 0\/1 \(0, 0\) \| 2\/2; 1 não avaliada \| 1 \(1, 1\); 1 risco não avaliado \|/);
  assert.match(report([stopped], asking), /limite de tempo[^]*- A tiny 4: c; r/);
  assert.match(report([stopped], asking), /Testes escondidos que falharam[^]*- A tiny 4: b\n/);
  assert.match(report([unmeasured], asking), /A tiny 3: EBUSY/);
  // A reason that the report has no words for is shown as it is, never left out.
  assert.match(report([run('A', { status: 'incomplete', reason: 'time' }), run('A', { run: 2, status: 'incomplete', reason: 'moon phase' })], asking), /\| 1 por tempo \(US\$ 1\.00\); 1 moon phase \(US\$ 1\.00\) \|/);
  assert.doesNotMatch(text, /pela metade/);
  const { caseInfo, asideUsd, risks, first, ...old } = run('A', { case: 'small' });
  assert.doesNotMatch(report([old]), /planning poker|simulado|Riscos|undefined/);
  assert.doesNotMatch(report([old, run('A')]), /undefined|NaN/);
});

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
