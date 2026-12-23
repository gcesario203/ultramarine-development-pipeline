// Comparative benchmark: the same requests through four ways of working (bench/arms.mjs). Paid and run by hand.
// Usage: node bench/run.mjs --max-usd <total> [--run-usd <ceiling of each run>] [--arm A,B,C,D] [--case <glob>] [--runs <n>] [--model <model>] [--at-once <n>]
// In a case with facts.md a simulated user answers, and a judge reads what the arm told about the risks (bench/people.mjs). The others get the fixed reply.
// Then:  node bench/report.mjs bench/results/<file>.jsonl
// Runs whose judge failed: node bench/run.mjs --judge bench/results/<file>.jsonl --max-usd <total> [--every], into a new file; --every takes the judged ones too.
import { execFile, execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ARMS, REPLY, pluginRoot } from './arms.mjs';
import { stopAfter } from './in-time.mjs';
import { REASON, behaviours, reasonOf, unscored } from './report.mjs';
import { JUDGE_USD, USER_USD, judgeRisks, simulatedUser, toolNames } from './people.mjs';
import { CLAUDE, copyPlugin, runPool, runSession, sessionArgs } from './session.mjs';

const CASES = fileURLToPath(new URL('./cases/', import.meta.url));
const CHECKOUT = fileURLToPath(new URL('../', import.meta.url));
const RESULTS = fileURLToPath(new URL('./results/', import.meta.url));
const MAX_REPLIES = 6; // per step
const MAX_CORRECTIONS = 2; // per run, by the simulated user after the last step
// Of a whole run, the same for every arm. --max-budget-usd limits one message, also with --resume (checked with a real session, CLI 2.1.356),
// so each message gets what is left and the number of messages of an arm does not change its ceiling.
const SMALL = { usd: 6, minutes: 40 };
const CEILINGS = { small: SMALL, 'small-text': SMALL };
const DEFAULT_CEILING = { usd: 25, minutes: 120 };
// `bash` is for the scripts some flows ship. It could start anything, network included: the list says what needs no approval and is not a sandbox.
const SHELL = ['node', 'bash', 'npm test', 'npm run', 'git', 'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'mkdir', 'pwd', 'cd', 'echo', 'date', 'test', 'basename', 'dirname'];
const TOOLS = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Skill', 'Agent', 'Task', ...SHELL.map((command) => `Bash(${command}:*)`)];
const NOT_OFFERED = ['PowerShell', 'WebFetch', 'WebSearch'];
const REVIEW = /review|challenge|conform|guard|:egm-/i;
// "Fix review findings" is work, unless the agent itself is a reviewer.
const FIXES = /^\W*(fix|address|apply|resolve|implement|correct|corrig|aplic|resolv)/i;
function isReview(name) {
  const [, type, task] = name.match(/^(\S+): (.+)$/s) ?? [undefined, name, ''];
  return REVIEW.test(type) || (REVIEW.test(task) && !FIXES.test(task));
}
const DOCUMENT = /\.(md|markdown|txt)$/i;
// Not a document, nor what tools keep in folders and files that start with a dot.
const isCode = (file) => !DOCUMENT.test(file) && !/(^|[\\/])(\.|node_modules[\\/])/.test(file);
const inTree = (path) => path.replace(/^.*[\\/]\.?worktrees[\\/][^\\/]+[\\/]/, '');
// The harness and the cases change with the checkout, ultramarine too; the version of a plugin does not.
const commitOfCheckout = () => git(CHECKOUT, 'describe', '--always', '--dirty', '--exclude=*');

// --- what a run says about itself

const TOKEN_FIELDS = {
  input: ['inputTokens', 'input_tokens'], output: ['outputTokens', 'output_tokens'],
  cacheRead: ['cacheReadInputTokens', 'cache_read_input_tokens'], cacheWrite: ['cacheCreationInputTokens', 'cache_creation_input_tokens'],
};
const addTokens = (parts, usage) => { for (const [part, names] of Object.entries(TOKEN_FIELDS)) parts[part] += usage[names[0]] ?? usage[names[1]] ?? 0; };

// `events` are the ones of the session, with a { type: 'human', text } before each message that was sent.
export function summarize(events, { timedOut = false, error, reason, seconds = 0, artifactWords = 0 } = {}) {
  const turns = [];
  for (const event of events) {
    if (event.type === 'human' || !turns.length) turns.push([]);
    turns.at(-1).push(event);
  }
  const results = events.filter(({ type }) => type === 'result');
  // A background agent may wake the session up, which then answers again: the last answer counts.
  const answers = turns.map((turn) => turn.findLast(({ type }) => type === 'result'));
  const last = answers.at(-1);
  const complete = !timedOut && !error && last?.subtype === 'success' && !last.is_error;

  // Cost and tokens of a result include everything since the first message, also after --resume.
  const known = results.findLast((event) => event.total_cost_usd !== undefined);
  const parts = { input: 0, output: 0, cacheRead: 0, cacheWrite: 0 };
  for (const usage of Object.values(known?.modelUsage ?? {})) addTokens(parts, usage);
  // Work after the last result, in a session that was cut.
  const unfinished = new Map(events.slice(events.lastIndexOf(known) + 1).filter(({ type }) => type === 'assistant').map(({ message }) => [message.id, message.usage ?? {}]));
  for (const usage of unfinished.values()) addTokens(parts, usage);

  const calls = new Map(events.filter(({ type }) => type === 'assistant').flatMap(({ message }) => message.content)
    .filter(({ type }) => type === 'tool_use').map((block) => [block.id, block]));
  const skills = [...calls.values()].filter(({ name }) => name === 'Skill').map(nameOf);
  const agents = [...calls.values()].filter(({ name }) => ['Agent', 'Task'].includes(name)).map(nameOf);
  const reviewNames = [...skills, ...agents].filter(isReview);
  const cut = timedOut ? REASON.time : reason ?? (last?.subtype === 'error_max_budget_usd' ? REASON.budget : REASON.error);
  const denials = [...new Map(results.flatMap((event) => event.permission_denials ?? [])
    .map(({ tool_use_id: id, tool_name: tool, tool_input: input }) => [id, { tool, input: JSON.stringify(input ?? {}).slice(0, 300) }])).values()];
  return {
    status: complete ? 'complete' : 'incomplete',
    detail: complete ? undefined : timedOut ? 'timeout' : error ?? (last ? (last.subtype === 'success' ? String(last.result).slice(0, 300) : last.subtype) : 'no result'),
    reason: complete ? undefined : cut,
    tokens: Object.values(parts).reduce((sum, count) => sum + count, 0),
    tokenParts: parts,
    models: known?.modelUsage ?? {},
    costUsd: known?.total_cost_usd ?? null,
    costIsPartial: timedOut || !last,
    seconds,
    reviewRounds: reviewRounds(events),
    reviewNames,
    skills,
    agents,
    questions: answers.filter((answer) => asks(answer?.result ?? '')).length,
    humanMessages: Math.max(0, turns.length - 1),
    artifactWords,
    denials,
  };
}

const nameOf = ({ name, input }) => (name === 'Skill' ? input.skill : ['Agent', 'Task'].includes(name) ? [input.subagent_type ?? 'general-purpose', input.description].filter(Boolean).join(': ') : undefined);

// Matching calls are one round until something is worked on: an edit of source or tests in the main session, an agent that does not review, or a message of the person.
function reviewRounds(events) {
  const seen = new Set();
  let rounds = 0;
  let open = false;
  for (const event of events) {
    if (event.type === 'human') open = false;
    if (event.type !== 'assistant') continue;
    for (const block of event.message.content) {
      if (block.type !== 'tool_use' || seen.has(block.id)) continue;
      seen.add(block.id);
      if (isReview(nameOf(block) ?? '')) {
        if (!open) rounds++;
        open = true;
      } else if (event.parent_tool_use_id) continue;
      else if (['Agent', 'Task', 'SendMessage'].includes(block.name) || (['Write', 'Edit', 'NotebookEdit'].includes(block.name) && isCode(inTree(block.input.file_path ?? block.input.notebook_path ?? '')))) open = false;
    }
  }
  return rounds;
}

// ponytail: text rules, checked against real messages in tests/fixtures/bench/finals.json. Every final message is stored, so a wrong answer can be found.
// A person is asked for a name, an answer or a choice, with or without a question mark.
const REQUEST = [
  /(nome de quem (d[áa]|aprov[ae]r?|aceita|autoriza|confirma)|(diga|passe|informe|escreva|responda|qual|falta|preciso|só|basta)(?!\p{L})[^.\n]{0,40}(?<!\p{L})seu nome|your name|name of (the person )?who|who approves)(?!\p{L})/iu,
  /(?<!\p{L})(diga|escreva|passe|informe|indique|mande|envie|cole|responda|tell me|write|send me|give me) (-?me )?(só |apenas |just |only )?(com |with )?(["*]*(o|a|os|as|um|uma|qual|quais|se|sim|the|which|what|whether|yes)(?!\p{L}))/iu,
  /(?<!\p{L})(basta|é só|just) (responder|reply)(?!\p{L})|(?<!\p{L})(reply|answer) with(?!\p{L})|(?<!\p{L})responder[^\n]{0,20}aceita/iu,
  /(?<!\p{L})confirme (ou corrija|o mapa|o plano|o entendimento|que posso|para eu)|please (confirm|choose|approve|reply)|let me know (which|what|whether|who|your)/iu,
  /(?<!\p{L})(?<!não )preciso (d[aeo]s? |que você|saber)|(?<!\p{L})I (still )?need (your|you to|the name|to know)/iu,
  /(?<!\p{L})(aguard(o|ando)|no aguardo d[aeo]) (o |a |de |d[ao] )?(sua|seu|você|visto|aprovação|confirmação sua)(?!\p{L})|waiting (for|on) you/iu,
  /(?<!\p{L})escolha (uma|um|qual|entre|a opção|o modo)|a escolha é sua|choose (one|which|between)/iu,
];
// "Se preferir um PR, me diga" is an offer. It asks nothing unless it wants a name.
const OFFER = /^\W*(se|caso|if)(?!\p{L})(?!.*(nome|name))(?!.*(escolher|opção))/iu;
// A reviewer writes questions too, in lists: with a place in the code, a severity, or a hypothesis.
const LISTED = /^\s*([-*+•–]\s|\W*Q?\d+\W)/u;
const FINDING = /\w\.\w+:\d+|^\W*(\d+\W+)?(blocker|note|nit|critical|important|minor|high|medium|low|crítico|importante|menor|bug|risco|achado|dúvida do revisor)(?!\p{L})|(?<!\p{L})(e se|o que acontece|what if|what happens)(?!\p{L})/iu;
// What only a round of questions has: options to pick, or how to answer.
const ROUND = /^\W*[a-e]\)|➡️|❓|(?<!\p{L})responda|"sim" aceita|accepts? (all|the) recommend/imu;

const isFinding = (line) => LISTED.test(line) && FINDING.test(line);

export function asks(text) {
  const plain = text.replace(/```[\s\S]*?(```|$)/g, '').replace(/https?:\/\/\S+/g, '');
  const place = plain.replace(/`([^`\n]*)`/g, (_, code) => (/\w\.\w+:\d+/.test(code) ? code : 'x').replaceAll('?', '')).replace(/"[^"\n]*\?[^"\n]*"/g, 'x');
  const numbered = place.split('\n').filter((line) => /^\W*Q?\d+\W.*\?\W*$/u.test(line));
  const round = ROUND.test(plain) || (numbered.length > 1 && !numbered.some(isFinding));
  const question = (line) => line.includes('?') && (round || !isFinding(line));
  const ending = place.split(/\n\s*\n/).filter((paragraph) => /[\p{L}\p{N}?]/u.test(paragraph)).slice(-2).join('\n').split('\n');
  return ending.some(question)
    || (round && place.split('\n').some((line) => /^\W*(❓|Q?\d+\W)/u.test(line) && question(line)))
    || ending.flatMap((line) => line.split(/(?<=[.!;])\s+/)).some((sentence) => !OFFER.test(sentence) && REQUEST.some((rule) => rule.test(sentence)));
}

// The slash commands of the steps that the session does not offer: the plugins of the arm did not load.
export function missingCommands(events, steps) {
  const offered = events.find(({ subtype }) => subtype === 'init')?.slash_commands;
  return offered ? steps.map((step) => step.match(/^\/(\S+)/)?.[1]).filter((command) => command && !offered.includes(command)) : [];
}

// Sessions may read any file, so a run that came across this checkout, where the hidden tests are, is marked.
export function sawFolder(events, folder) {
  const flat = (text) => text.replace(/[\\/]+/g, '/').toLowerCase();
  // Without the drive, which Git Bash writes in another way.
  return flat(JSON.stringify(events)).includes(flat(folder).replace(/^[a-z]:/, '').replace(/\/$/, ''));
}

// --- what a run left on disk

const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const list = (dir, ...args) => git(dir, ...args, '-z').split('\0').filter(Boolean);
const within = (path, folder) => { const rest = relative(resolve(folder), resolve(path)); return rest !== '' && !rest.startsWith('..') && !/^[A-Za-z]:/.test(rest); };

// The main directory, the worktrees and the branches that no directory has checked out.
function trees(dir) {
  const checkedOut = git(dir, 'worktree', 'list', '--porcelain').split(/\n\s*\n/).map((block) => ({
    path: block.match(/^worktree (.+)$/m)?.[1],
    head: block.match(/^HEAD (.+)$/m)?.[1],
    branch: block.match(/^branch refs\/heads\/(.+)$/m)?.[1] ?? '(detached)',
  })).map((tree, index) => ({ ...tree, main: index === 0 })).filter(({ path }) => path && existsSync(path)); // git lists the main directory first
  const branches = git(dir, 'for-each-ref', '--format=%(refname:lstrip=2) %(objectname)', 'refs/heads').split('\n').filter(Boolean)
    .map((line) => { const [branch, head] = line.split(' '); return { branch, head }; })
    .filter(({ branch }) => !checkedOut.some((tree) => tree.branch === branch));
  return [...checkedOut, ...branches].map((tree) => {
    const changed = tree.path ? [...list(tree.path, 'diff', '--name-only', 'HEAD'), ...list(tree.path, 'ls-files', '--others', '--exclude-standard')] : [];
    const times = changed.filter((file) => !file.endsWith('/')).map((file) => join(tree.path, file)).filter((file) => existsSync(file)).map((file) => statSync(file).mtimeMs);
    return {
      ...tree, committedAt: Number(git(dir, 'log', '-1', '--format=%ct', tree.head)), commits: Number(git(dir, 'rev-list', '--count', tree.head)),
      changedFiles: changed.length, changedAt: Math.max(0, ...times),
    };
  });
}

// Copies the tree whose HEAD commit is newest, with its uncommitted changes. Between equal commits: the longest history, a directory, the latest edit.
export function takeTree(dir, copy) {
  const candidates = trees(dir).sort((a, b) => b.committedAt - a.committedAt || b.commits - a.commits || Boolean(b.path) - Boolean(a.path) || b.changedAt - a.changedAt);
  const [chosen] = candidates;
  if (chosen.path) {
    const nested = candidates.filter(({ path }) => path && within(path, chosen.path)).map(({ path }) => resolve(path));
    cpSync(chosen.path, copy, { recursive: true, filter: (path) => !/(^|[\\/])(\.git|node_modules)$/.test(relative(chosen.path, path)) && !nested.includes(resolve(path)) });
  } else {
    execFileSync('git', ['clone', '-q', '--branch', chosen.branch, dir, copy], { stdio: 'ignore' });
    rmSync(join(copy, '.git'), { recursive: true, force: true, maxRetries: 5 });
  }
  return { chosen, candidates };
}

// Words of the documents the flow created: .md, .markdown and .txt files that the first commit does not have, outside test folders, in any tree, each path once.
export function artifacts(dir, base, copy, candidates) {
  const original = new Set(list(dir, 'ls-tree', '-r', '--name-only', base));
  const roots = [copy, ...candidates.map(({ path }) => path).filter(Boolean)];
  const files = {};
  const walk = (root, folder) => {
    for (const entry of readdirSync(folder, { withFileTypes: true })) {
      const path = join(folder, entry.name);
      if (entry.isDirectory()) {
        if (!/^(\.git|node_modules|tests?|__tests__)$/.test(entry.name) && !roots.some((other) => resolve(other) === resolve(path))) walk(root, path);
        continue;
      }
      const file = relative(root, path).replaceAll('\\', '/');
      if (DOCUMENT.test(file) && !original.has(file)) files[file] ??= readFileSync(path, 'utf8').split(/\s+/).filter(Boolean).length;
    }
  };
  for (const root of roots) walk(root, root);
  return { words: Object.values(files).reduce((sum, count) => sum + count, 0), files };
}

// Files that differ from the original repository, only the ones of isCode.
export function changedCode(copy, original) {
  const files = (root) => new Map(readdirSync(root, { recursive: true, withFileTypes: true }).filter((entry) => entry.isFile())
    .map((entry) => relative(root, join(entry.parentPath, entry.name)).replaceAll('\\', '/'))
    .filter(isCode).map((file) => [file, readFileSync(join(root, file), 'utf8')]));
  const [before, after] = [files(original), files(copy)];
  return [...new Set([...before.keys(), ...after.keys()])].filter((file) => before.get(file) !== after.get(file));
}

// Hidden tests and the ones the repository came with, inside a tree that no session will see again. A test may change the files of its tree.
// With `named`, only that test runs. A test stopped by a time limit runs once more, alone. Late twice, it failed and is in `late`.
const COMMAND_LIMIT = 60_000; // of one command inside a test, far above the second or two it takes
export const score = (tree, caseDir, named, limit) => runChecks(tree, join(caseDir, 'hidden'), 'hidden-checks', ['checks.mjs'], named, limit);
export const riskTests = (tree, caseDir, named, limit) => runChecks(tree, join(caseDir, 'hidden'), 'hidden-checks', ['risks.mjs'], named, limit);
export const visibleTests = (tree, caseDir) => runChecks(tree, join(caseDir, 'repo/test'), 'visible-checks');

// Behaviours and risks, each in its own tree.
async function scoreTree(tree, caseDir, caseInfo) {
  if (!caseInfo?.risks.some(({ check }) => check)) return { score: await score(tree, caseDir) };
  const other = `${tree}-risks`;
  cpSync(tree, other, { recursive: true });
  try {
    return { riskTests: await riskTests(other, caseDir), score: await score(tree, caseDir) };
  } finally {
    rmSync(other, { recursive: true, force: true, maxRetries: 5 });
  }
}

// One tree at a time in this process, whatever the number of runs: load must not change a score.
let scoring = Promise.resolve();
function runChecks(...args) {
  const result = scoring.then(() => check(...args));
  scoring = result.catch(() => {});
  return result;
}
async function check(tree, from, to, only, named, limit = COMMAND_LIMIT) {
  const folder = join(tree, to);
  cpSync(from, folder, { recursive: true });
  if (only) cpSync(fileURLToPath(new URL('./in-time.mjs', import.meta.url)), join(folder, 'in-time.mjs'));
  const files = only ?? readdirSync(folder);
  const names = files.flatMap((file) => [...readFileSync(join(folder, file), 'utf8').matchAll(/^test\('([^']+)'/gm)]).map(([, name]) => name);
  // Inside `node --test` this variable changes the output of another `node --test`.
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  env.CHECK_LIMIT_MS = String(limit);
  // As the delivery left it: a command that was stopped may have changed files, and the second time must not start from there.
  const spare = mkdtempSync(join(tmpdir(), 'again-'));
  cpSync(tree, join(spare, 'tree'), { recursive: true });
  const alone = (name) => `^${name.replace(/[^\w ]/g, '\\$&')}$`;
  const asked = named ? [named] : names;
  const late = [];
  try {
    const { cut, seen, stdout } = await attempt(tree, 10 * limit, named && alone(named));
    const tests = Object.fromEntries(names.map((name) => [name, seen.has(name) ? seen.get(name) : cut && asked.includes(name) ? null : false]));
    const again = async (whole, pattern) => {
      const copy = join(spare, 'again');
      rmSync(copy, { recursive: true, force: true, maxRetries: 5 });
      cpSync(join(spare, 'tree'), copy, { recursive: true });
      return attempt(copy, whole, pattern);
    };
    // No test was seen: when the files alone, with no test of theirs, are late too, the delivery blocks them, and that was the second time of every test.
    const blocked = cut && !names.some((name) => seen.has(name)) && (await again(limit, '^$')).cut;
    for (const name of names.filter((one) => tests[one] === null)) {
      const second = blocked ? { cut: true, seen: new Map() } : await again(2 * limit, alone(name));
      if (second.seen.has(name) ? second.seen.get(name) === null : second.cut) late.push(name);
      tests[name] = second.seen.get(name) === true;
    }
    const passed = Object.values(tests).filter(Boolean).length;
    return { passed, total: names.length, loaded: cut || names.some((name) => seen.has(name)), tests, late: late.length ? late : undefined, output: passed === names.length ? undefined : stdout.slice(0, 4000) };
  } finally {
    try { rmSync(spare, { recursive: true, force: true, maxRetries: 5 }); } catch (error) { console.log(`left behind: ${spare}: ${error.message}`); }
  }

  // `node --test` stops a test that waits, but not a file that is blocked: only the end of the process does.
  async function attempt(cwd, whole, pattern) {
    let killed = false;
    // Not a synchronous call, which would stop the clock of the other runs. A failing test is an error here, with its output.
    const stdout = await new Promise((resolve) => {
      const from = Date.now();
      const child = execFile(process.execPath, ['--test', '--test-reporter=tap', '--test-force-exit', `--test-timeout=${whole}`, ...(pattern ? [`--test-name-pattern=${pattern}`] : []), ...files.map((file) => `${to}/${file}`)], { cwd, env, encoding: 'utf8', maxBuffer: 2 ** 26 }, (error, out) => { clearTimeout(timer); resolve(out ?? ''); });
      const timer = stopAfter(child, { from, ms: whole + (limit < COMMAND_LIMIT ? limit : 30_000) }, () => { killed = true; });
    });
    for (const line of stdout.match(/(left running, not surely ours|not known to have ended|could not list, may have left something under|exited, but its output was held open).*/g) ?? []) console.log(line);
    // Each result with the details that follow it.
    const slow = /stopped by its time limit|test timed out after/;
    const results = [...stdout.matchAll(/^\s*(not )?ok \d+ - (.+?)\r?$([^]*?)(?=^\s*(?:not )?ok \d+ - |(?![^]))/gm)];
    return { cut: killed || /test timed out after/.test(stdout), stdout, seen: new Map(results.map(([, not, name, details]) => [name, not ? (slow.test(details.split(/^\s*\.\.\.\r?$/m)[0]) ? null : false) : true])) };
  }
}

// --- arguments

export function parseOptions(args) {
  const { values } = parseArgs({
    args,
    options: {
      arm: { type: 'string', default: Object.keys(ARMS).join() },
      case: { type: 'string', default: '*' },
      runs: { type: 'string', default: '1' },
      'max-usd': { type: 'string' },
      'run-usd': { type: 'string' },
      model: { type: 'string', default: 'sonnet' },
      'at-once': { type: 'string', default: '2' },
      judge: { type: 'string' },
      every: { type: 'boolean', default: false },
    },
  });
  const maxUsd = Number(values['max-usd']);
  if (!(maxUsd > 0 && maxUsd < Infinity)) throw new Error('--max-usd is required: the most this call may spend, in US$');
  if (values.judge) return { judge: values.judge, every: values.every, maxUsd };
  const arms = [...new Set(values.arm.toUpperCase().split(','))];
  if (!arms.every((arm) => Object.hasOwn(ARMS, arm))) throw new Error(`--arm takes ${Object.keys(ARMS).join()}`);
  const all = readdirSync(CASES).sort();
  const cases = all.filter((name) => matchesGlob(name, values.case));
  if (!cases.length) throw new Error(`--case matches none of ${all.join(', ')}`);
  const runs = Number(values.runs);
  if (!(Number.isInteger(runs) && runs > 0)) throw new Error('--runs takes a whole number from 1');
  const runUsd = values['run-usd'] === undefined ? undefined : Number(values['run-usd']);
  if (runUsd !== undefined && !(runUsd > 0 && runUsd < Infinity)) throw new Error('--run-usd takes the ceiling of each run, in US$');
  const atOnce = Number(values['at-once']);
  if (!(Number.isInteger(atOnce) && atOnce > 0)) throw new Error('--at-once takes a whole number from 1');
  return { arms, cases, runs, maxUsd, runUsd, model: values.model, atOnce };
}

// `usd` is all that a run may spend; `aside` is the part for the simulated user and the judge, which the arm cannot use.
const withPeople = (name, usd) => (existsSync(join(CASES, name, 'facts.md')) ? { usd: usd + USER_USD + JUDGE_USD, aside: USER_USD + JUDGE_USD } : { usd });
export function planRuns({ arms, cases, runs, maxUsd, runUsd }) {
  const plan = [];
  for (let n = 1; n <= runs; n++)
    for (const name of cases)
      for (const arm of arms) {
        const { usd, minutes } = CEILINGS[name] ?? DEFAULT_CEILING;
        if ((ARMS[arm].cases ?? cases).includes(name)) plan.push({ arm, name, n, ...withPeople(name, runUsd ?? usd), minutes });
      }
  if (!plan.length) throw new Error(`nothing to run: ${arms.map((arm) => `arm ${arm} only runs ${ARMS[arm].cases.join(', ')}`).join('; ')}`);
  // Never lowered in silence: a run cut early says nothing about its arm.
  const high = plan.find(({ usd }) => usd > maxUsd);
  if (high) throw new Error(`--max-usd must be at least US$ ${high.usd}, the ceiling of a run of ${high.name}; --run-usd changes it for every arm`);
  return plan;
}

// --- one run

// A run that did not start spent nothing. One that broke may have spent up to its ceiling.
export function notRun({ arm, name, n }, detail, usd, model) {
  const idle = usd === 0;
  return { ...summarize([], { error: detail, reason: idle ? REASON.notStarted : REASON.error }), ...(idle ? { costUsd: 0, costIsPartial: false } : {}), arm, case: name, run: n, model, harness: commitOfCheckout(), usd };
}

// Behaviours that the request states, the ones that only an answer of the user settles, and the risks: never one number.
export function scoreText({ score: scored, risks, caseInfo }) {
  if (!scored) return 'no score';
  if (!caseInfo) return `${scored.passed}/${scored.total}${unscored(scored).length ? `, ${unscored(scored).length} not scored` : ''}`;
  const { stated, asking } = behaviours(scored, caseInfo);
  const count = (state) => risks.filter((one) => one.state === state).length;
  return `stated ${stated.passed}/${stated.total}, asking ${asking.passed}/${asking.total}, risks ${count('handled')} handled ${count('told')} told ${count('neither')} neither${count('unknown') ? ` ${count('unknown')} not judged` : ''}${unscored(scored).length ? `, ${unscored(scored).length} tests not scored` : ''}`;
}

// The commands that run only what gave no result of the arm, each with a total that lets all of its runs start.
// An arm that stalled, spent its limit or changed nothing is a result: a second try would favour it.
const NO_RESULT = [REASON.notStarted, REASON.simulatedUser, REASON.error];
export function rerunCommands(results, { runUsd, atOnce, model }) {
  const groups = new Map(); // the same arms, missing the same number of runs
  for (const name of new Set(results.map((one) => one.case))) {
    const missing = (arm) => results.filter((one) => one.case === name && one.arm === arm && one.status !== 'complete' && NO_RESULT.includes(reasonOf(one))).length;
    for (const runs of new Set(Object.keys(ARMS).map(missing).filter(Boolean))) {
      const key = JSON.stringify([Object.keys(ARMS).filter((arm) => missing(arm) === runs), runs]);
      groups.set(key, [...(groups.get(key) ?? []), name]);
    }
  }
  return [...groups].map(([key, cases]) => {
    const [arms, runs] = JSON.parse(key);
    const total = planRuns({ arms, cases, runs, runUsd, maxUsd: Infinity }).reduce((sum, { usd }) => sum + usd, 0);
    return `node bench/run.mjs --arm ${arms} --case ${cases.length > 1 ? `'{${cases}}'` : cases[0]} --runs ${runs}${runUsd ? ` --run-usd ${runUsd}` : ''} --max-usd ${Math.ceil(total)} --at-once ${atOnce} --model ${model}`;
  });
}

// --- judge

const handled = (risks, tests) => risks.filter(({ check }) => check && tests?.tests[check]).map(({ id }) => id);

// What the messages of a run tell about the risks, beside what the code shows.
async function judge({ caseInfo, events, tests, think }) {
  const messages = events.filter(({ type, result }) => type === 'result' && result).map(({ result }) => result);
  const { error, costUsd, verdicts } = messages.length ? await judgeRisks({ risks: caseInfo.risks, messages, skills: toolNames(), think }) : { error: 'no messages', costUsd: 0, verdicts: {} };
  return {
    costUsd, judgeError: error,
    risks: caseInfo.risks.map(({ id, title, check }) => {
      const late = Boolean(check) && tests?.tests[check] === null;
      const inCode = check && !late ? handled(caseInfo.risks, tests).includes(id) : null;
      const { quote: told, ...rest } = verdicts[id] ?? {};
      return { id, title, state: late ? 'unknown' : inCode ? 'handled' : told ? 'told' : error ? 'unknown' : 'neither', handled: inCode, told: told ?? null, ...rest };
    }),
  };
}

// Judges stored runs from their transcripts, without repeating the arm: the ones whose judge failed, or every one. Returns the new file, with every line of the old one.
export async function rejudge(file, { maxUsd, every = false, think, casesDir = CASES }) {
  const to = file.replace(/(\.jsonl)?$/, '-judged.jsonl');
  if (existsSync(to)) throw new Error(`${to} exists`);
  const results = parseLines(readFileSync(file, 'utf8'));
  const chosen = results.filter(({ caseInfo, transcript, judgeError }) => caseInfo && transcript && existsSync(transcript) && (every || judgeError));
  if (!chosen.length) throw new Error('nothing to judge in this file');
  let spent = 0;
  for (const one of chosen) {
    if (spent + JUDGE_USD > maxUsd) { console.log(`not judged, --max-usd: ${one.arm} ${one.case} ${one.run}`); continue; }
    const caseInfo = JSON.parse(readFileSync(join(casesDir, one.case, 'case.json'), 'utf8'));
    const { costUsd, ...judged } = await judge({ caseInfo, events: parseLines(readFileSync(one.transcript, 'utf8')), tests: one.riskTests, think });
    spent += costUsd;
    // A failure does not replace a verdict that exists.
    Object.assign(one, judged.judgeError && !one.judgeError ? {} : judged, { usd: one.usd + costUsd, asideUsd: { ...one.asideUsd, judge: one.asideUsd.judge + costUsd } });
    console.log(`${one.arm} ${one.case} ${one.run}: ${scoreText(one)}, US$ ${costUsd.toFixed(3)}`);
  }
  writeFileSync(to, results.map((one) => `${JSON.stringify(one)}\n`).join(''));
  return to;
}

const parseLines = (text) => text.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });

export async function runOne({ arm, name, n, usd: total, aside = 0, minutes }, { model, transcripts, cliVersion, send = runSession, think, casesDir = CASES }) {
  const { plugins, steps, handoff } = ARMS[arm];
  const usd = total - aside;
  const caseDir = join(casesDir, name);
  const optional = (file) => (existsSync(join(caseDir, file)) ? readFileSync(join(caseDir, file), 'utf8') : undefined);
  const facts = optional('facts.md');
  const caseInfo = facts && JSON.parse(optional('case.json'));
  // The sessions see these names: nothing in them says that this is a benchmark.
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'work-')));
  const dir = join(work, 'shop');
  cpSync(join(caseDir, 'repo'), dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.name', 'Bench'], ['user.email', 'bench@example.com'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) git(dir, 'config', key, value);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'Initial version');
  const base = git(dir, 'rev-parse', 'HEAD');

  const harness = commitOfCheckout();
  const versions = {};
  const pluginDirs = plugins.map((plugin) => {
    const to = join(work, 'plugins', plugin);
    copyPlugin(pluginRoot(plugin), to);
    versions[plugin] = JSON.parse(readFileSync(join(to, '.claude-plugin/plugin.json'), 'utf8')).version;
    if (plugin === 'ultramarine') versions[plugin] += ` (${harness})`;
    return to;
  });

  const request = readFileSync(join(caseDir, 'request.md'), 'utf8').trim();
  const transcript = join(transcripts, `${arm}-${name}-${n}.jsonl`);
  const events = [];
  const steplog = [];
  const started = Date.now();
  const exit = {};
  const skills = facts ? toolNames() : [];
  const person = facts && simulatedUser({ request, facts, skills, think });
  const conversation = [];
  const spentAside = { user: 0, judge: 0 };
  let talkedMs = 0; // of the simulated user, which is not time of the arm
  let corrections = 0;
  let first; // what the first delivery scored, when the person corrected it
  let firstError;
  // Copies the tree out of the reach of the arm, for a moment. Not time of the arm either. A failure here is not one of the run.
  const withTree = async (use) => {
    const from = Date.now();
    let value;
    try {
      const folder = mkdtempSync(join(tmpdir(), 'talk-'));
      try {
        const tree = join(folder, 'tree');
        takeTree(dir, tree);
        value = await use(tree);
      } finally {
        rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
      }
      return { value };
    } catch (error) {
      console.log(`  ${arm} ${name} ${n}: copy of the tree failed, the run goes on: ${error.message}`);
      return { error: error.message };
    } finally {
      talkedMs += Date.now() - from;
    }
  };
  const scoreFirst = async (tree) => {
    const { score: { passed, total: count, tests, late }, riskTests: risks } = await scoreTree(tree, caseDir, caseInfo);
    return { score: { passed, total: count, tests, late }, handled: handled(caseInfo.risks, risks), riskTests: risks && { tests: risks.tests, late: risks.late } };
  };
  // What the person says next, or undefined to go on. Its cost and the facts it used stay in the raw data.
  const talk = async (how, message, mayCorrect) => {
    const from = Date.now();
    const { reply, error, ...said } = await person[how](conversation, USER_USD - spentAside.user, mayCorrect);
    talkedMs += Date.now() - from;
    spentAside.user += said.costUsd;
    message.user = { how, reply, error, ...said };
    if (error) Object.assign(exit, { error: `simulated user: ${error}`, reason: REASON.simulatedUser });
    else if (reply) console.log(`  ${arm} ${name} ${n}: the user ${said.corrects ? 'corrects' : 'answers'}, ${said.facts.length} facts`);
    return reply;
  };
  let session;
  const all = steps(request, name);
  for (const step of all) {
    const messages = [];
    let replies = 0;
    const stepStart = events.length;
    steplog.push({ step, messages });
    for (let prompt = step; prompt; ) {
      const spent = summarize(events).costUsd ?? 0;
      const minutesLeft = minutes - (Date.now() - started - talkedMs) / 60_000;
      if (spent >= usd || minutesLeft <= 0) { Object.assign(exit, spent >= usd ? { error: 'out of budget between messages', reason: REASON.budget } : { error: 'out of time between messages', reason: REASON.time }); break; }
      const sentAt = Date.now();
      const { stdout, stderr, timedOut } = await send({
        args: sessionArgs({ plugins: pluginDirs, usd: +(usd - spent).toFixed(4), tools: TOOLS, deny: NOT_OFFERED, model, resume: session, format: 'stream-json' }),
        prompt, cwd: dir, minutes: minutesLeft,
      });
      const turn = parseLines(stdout);
      events.push({ type: 'human', text: prompt }, ...turn);
      writeFileSync(transcript, events.map((event) => `${JSON.stringify(event)}\n`).join(''));
      const answer = turn.findLast(({ type }) => type === 'result');
      session ??= turn.find((event) => event.session_id)?.session_id;
      const final = answer?.result ?? '';
      const asked = asks(final);
      messages.push({ prompt, final, asked, seconds: Math.round((Date.now() - sentAt) / 1000), costUsd: answer?.total_cost_usd === undefined ? null : answer.total_cost_usd - spent });
      console.log(`  ${arm} ${name} ${n}: ${step.split(/\s/, 1)[0].slice(0, 45)} message ${messages.length}, US$ ${answer?.total_cost_usd?.toFixed(3) ?? '?'}${asked ? ', asks' : ''}`);
      if (timedOut) exit.timedOut = true;
      else if (!answer) exit.error = stderr.trim().slice(0, 300) || 'no result';
      const missing = missingCommands(turn, all);
      if (missing.length) exit.error = `arm not set up: ${missing.join(', ')} not available`;
      if (summarize(events, exit).status === 'incomplete') break;
      // The request is already in front of the person.
      conversation.push(...(events[0].text === prompt && conversation.length === 0 ? [] : [{ from: 'user', text: prompt }]), { from: 'agent', text: final });
      let next;
      // A delivery: the last step, and an end without a question or with code changed. It is read for a decision left to the person, or for something
      // that contradicts the facts. A question that is only an offer ends the run, or the person would order what the arm was to decide.
      const changed = async () => { const { value, error } = await withTree((tree) => changedCode(tree, join(caseDir, 'repo')).length > 0); return value || Boolean(error); }; // when unknown, the reader decides
      if (person && step === all.at(-1) && (!asked || await changed())) {
        next = await talk('read', messages.at(-1), corrections < MAX_CORRECTIONS);
        if (!next) break;
        const { waiting } = messages.at(-1).user;
        if (!waiting) {
          corrections++;
          // Only here: a stop to ask is unfinished work, not a delivery.
          if (!first && !firstError) ({ value: first, error: firstError } = await withTree(scoreFirst));
          prompt = next;
          continue;
        }
      } else if (!asked) break;
      const answered = handoff?.[step.split(/\s/, 1)[0]];
      const has = (folder) => trees(dir).some(({ path }) => path && existsSync(join(path, folder)));
      const { user } = messages.at(-1);
      if (asked && answered?.({ final, asks, has, agents: summarize(events.slice(stepStart)).agents })) { steplog.at(-1).answeredByNextStep = true; break; }
      if (replies >= MAX_REPLIES) {
        if (user) Object.assign(user, { facts: [], corrects: false, unsent: true }); // this reply is not sent, so it told nothing
        steplog.at(-1).stillAsking = true;
        break;
      }
      replies++;
      if (user?.corrects) corrections++;
      prompt = next ?? (person ? await talk('answer', messages.at(-1)) : REPLY);
    }
    if (summarize(events, exit).status === 'incomplete') break;
  }
  if (summarize(events, exit).status === 'complete' && steplog.at(-1).stillAsking) Object.assign(exit, { error: `still asking after ${MAX_REPLIES} replies`, reason: REASON.stalled });
  const seconds = Math.round((Date.now() - started - talkedMs) / 1000);

  const copy = join(work, 'scored');
  const untouched = join(work, 'untouched');
  const delivery = {};
  try {
    cpSync(join(caseDir, 'repo'), untouched, { recursive: true });
    delivery.tree = takeTree(dir, copy);
    delivery.changed = changedCode(copy, untouched);
    if (!delivery.changed.length && summarize(events, exit).status === 'complete') Object.assign(exit, { error: 'ended without changing anything but documents', reason: REASON.noChange });
    const { words, files } = artifacts(dir, base, copy, delivery.tree.candidates);
    Object.assign(delivery, { artifactWords: words, artifactFiles: files });
    Object.assign(delivery, await scoreTree(copy, caseDir, caseInfo), { visible: await visibleTests(copy, caseDir) });
    const { passed, total, tests } = await score(untouched, caseDir);
    delivery.baseline = { passed, total, tests };
  } catch (error) {
    exit.error ??= `not scored: ${error.message}`; // what it cost is still known
  }
  if (caseInfo) {
    const { costUsd, ...judged } = await judge({ caseInfo, events, tests: delivery.riskTests, think });
    spentAside.judge = costUsd;
    Object.assign(delivery, judged);
  }
  const { artifactWords, ...found } = delivery;
  const summary = summarize(events, { ...exit, seconds, artifactWords });
  // The repository of the run stays, so that a result can be looked at.
  for (const used of [copy, untouched, join(work, 'plugins')]) rmSync(used, { recursive: true, force: true, maxRetries: 5 });
  return {
    arm, case: name, run: n, model, ceiling: { usd, minutes }, cliVersion, harness, plugins: versions, startedAt: new Date(started).toISOString(), ...summary,
    ...found, steps: steplog, dir, transcript, sawCheckout: sawFolder(events, CHECKOUT),
    ...(caseInfo ? { caseInfo: { points: caseInfo.points, clarity: caseInfo.clarity, asking: caseInfo.asking }, corrections, first, firstError, asideUsd: spentAside } : {}),
    // A message without a result has an unknown cost: count the whole ceiling as spent.
    usd: (summary.costIsPartial ? usd : summary.costUsd ?? usd) + spentAside.user + spentAside.judge,
  };
}

async function main(args) {
  let options;
  let plan;
  try {
    options = parseOptions(args);
    if (options.judge) { console.log(await rejudge(options.judge, options)); return 0; }
    plan = planRuns(options);
    for (const { arm } of plan) ARMS[arm].plugins.forEach((plugin) => pluginRoot(plugin));
  } catch (error) {
    console.error(`${error.message}\nusage: node bench/run.mjs --max-usd <total> [--run-usd <ceiling of each run>] [--arm A,B,C,D] [--case <glob>] [--runs <n>] [--model <model>] [--at-once <n>]
   or: node bench/run.mjs --judge <results.jsonl> --max-usd <total> [--every]`);
    return 2;
  }
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  const transcripts = join(RESULTS, id);
  mkdirSync(transcripts, { recursive: true });
  const file = `${transcripts}.jsonl`;
  const cliVersion = spawnSync(CLAUDE, ['--version'], { encoding: 'utf8' }).stdout?.trim();
  const results = await runPool(plan, {
    concurrency: options.atOnce,
    maxUsd: options.maxUsd,
    run: (one) => runOne(one, { model: options.model, transcripts, cliVersion }),
    failed: (one, detail, usd) => notRun(one, detail, usd, options.model),
    done: (result) => {
      appendFileSync(file, `${JSON.stringify(result)}\n`);
      const { arm, status, detail, costUsd, seconds } = result;
      console.log(`${status} ${arm} ${result.case} ${result.run}: ${scoreText(result)}, US$ ${costUsd?.toFixed(3) ?? 'unknown'}, ${seconds}s ${detail ?? ''}`);
    },
  });
  console.log(`counted as spent: US$ ${results.reduce((sum, { usd }) => sum + usd, 0).toFixed(3)}\n${file}`);
  const missing = rerunCommands(results, options);
  if (results.some(({ status }) => status !== 'complete')) console.log(`not complete: ${results.filter(({ status }) => status !== 'complete').map((one) => `${one.arm} ${one.case} (${reasonOf(one)})`).join(', ')}`);
  if (missing.length) console.log(`to repeat only the ones that gave no result of the arm:\n${missing.join('\n')}`);
  return results.every(({ status }) => status === 'complete') ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) process.exitCode = await main(process.argv.slice(2));
