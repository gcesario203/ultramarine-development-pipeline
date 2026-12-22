// Comparative benchmark: the same requests through four ways of working (bench/arms.mjs). Paid and run by hand.
// Usage: node bench/run.mjs --max-usd <total> [--arm A,B,C,D] [--case <glob>] [--runs <n>] [--model <model>]
// Then:  node bench/report.mjs bench/results/<file>.jsonl
import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob, relative, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ARMS, REPLY, pluginRoot } from './arms.mjs';
import { CLAUDE, copyPlugin, runPool, runSession, sessionArgs } from './session.mjs';

const CASES = fileURLToPath(new URL('./cases/', import.meta.url));
const CHECKOUT = fileURLToPath(new URL('../', import.meta.url));
const RESULTS = fileURLToPath(new URL('./results/', import.meta.url));
const CONCURRENCY = 2;
const MAX_REPLIES = 6; // per step
// The same for every arm. The CLI may compare the budget with the cost of the whole session, so a run may stop from half of it on.
const CEILINGS = { small: { usd: 6, minutes: 40 } };
const DEFAULT_CEILING = { usd: 25, minutes: 120 };
const SHELL = ['node', 'npm test', 'npm run', 'git', 'ls', 'cat', 'head', 'tail', 'wc', 'grep', 'mkdir', 'pwd', 'cd', 'echo', 'date', 'test', 'basename', 'dirname'];
const NOT_OFFERED = ['PowerShell', 'WebFetch', 'WebSearch'];
const REVIEW = /review|challenge|conform|guard/i;

// --- what a run says about itself

const TOKEN_FIELDS = {
  input: ['inputTokens', 'input_tokens'], output: ['outputTokens', 'output_tokens'],
  cacheRead: ['cacheReadInputTokens', 'cache_read_input_tokens'], cacheWrite: ['cacheCreationInputTokens', 'cache_creation_input_tokens'],
};
const addTokens = (parts, usage) => { for (const [part, names] of Object.entries(TOKEN_FIELDS)) parts[part] += usage[names[0]] ?? usage[names[1]] ?? 0; };

// `events` are the ones of the session, with a { type: 'human', text } before each message that was sent.
export function summarize(events, { timedOut = false, error, seconds = 0, artifactWords = 0 } = {}) {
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
  if (!last) {
    const unfinished = new Map((turns.at(-1) ?? []).filter(({ type }) => type === 'assistant').map(({ message }) => [message.id, message.usage ?? {}]));
    for (const usage of unfinished.values()) addTokens(parts, usage);
  }

  const calls = new Map(events.filter(({ type }) => type === 'assistant').flatMap(({ message }) => message.content)
    .filter(({ type }) => type === 'tool_use').map((block) => [block.id, block]));
  const skills = [...calls.values()].filter(({ name }) => name === 'Skill').map(({ input }) => input.skill);
  const agents = [...calls.values()].filter(({ name }) => ['Agent', 'Task'].includes(name))
    .map(({ input }) => [input.subagent_type ?? 'general-purpose', input.description].filter(Boolean).join(': '));
  const reviewNames = [...skills, ...agents].filter((name) => REVIEW.test(name));
  const denials = [...new Map(results.flatMap((event) => event.permission_denials ?? [])
    .map(({ tool_use_id: id, tool_name: tool, tool_input: input }) => [id, { tool, input: JSON.stringify(input ?? {}).slice(0, 300) }])).values()];
  return {
    status: complete ? 'complete' : 'incomplete',
    detail: complete ? undefined : timedOut ? 'timeout' : error ?? (last ? (last.subtype === 'success' ? String(last.result).slice(0, 300) : last.subtype) : 'no result'),
    tokens: Object.values(parts).reduce((sum, count) => sum + count, 0),
    tokenParts: parts,
    models: known?.modelUsage ?? {},
    costUsd: known?.total_cost_usd ?? null,
    costIsPartial: !last,
    seconds,
    reviewRounds: reviewNames.length,
    reviewNames,
    skills,
    agents,
    questions: answers.filter((answer) => asks(answer?.result ?? '')).length,
    humanMessages: Math.max(0, turns.length - 1),
    artifactWords,
    denials,
  };
}

// ponytail: a text rule. A wrong yes costs one more fixed reply, a wrong no cuts the flow short; every final message is stored so both can be audited.
export function asks(text) {
  const prose = text.replace(/```[\s\S]*?(```|$)/g, '').replace(/`[^`\n]*`/g, '').replace(/https?:\/\/\S+/g, '');
  const ending = prose.split(/\n\s*\n/).filter((paragraph) => /[\p{L}\p{N}?]/u.test(paragraph)).slice(-2).join('\n');
  return ending.includes('?')
    || /^\W*(❓|Q?\d+\W).*\?/mu.test(prose) || prose.includes('❓')
    || /(?<!\p{L})(responda|confirme|informe|me diga|aguard(o|ando)|reply with|please confirm|waiting for your)(?!\p{L})/iu.test(ending);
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
      if (/\.(md|markdown|txt)$/i.test(file) && !original.has(file)) files[file] ??= readFileSync(path, 'utf8').split(/\s+/).filter(Boolean).length;
    }
  };
  for (const root of roots) walk(root, root);
  return { words: Object.values(files).reduce((sum, count) => sum + count, 0), files };
}

// Runs the hidden tests of the case inside a tree that no session will see again.
export function score(tree, caseDir) {
  const folder = join(tree, 'hidden-checks');
  cpSync(join(caseDir, 'hidden'), folder, { recursive: true });
  const names = [...readFileSync(join(folder, 'checks.mjs'), 'utf8').matchAll(/^test\('([^']+)'/gm)].map(([, name]) => name);
  // Inside `node --test` this variable changes the output of another `node --test`.
  const { NODE_TEST_CONTEXT, ...env } = process.env;
  const { stdout } = spawnSync(process.execPath, ['--test', '--test-reporter=tap', '--test-force-exit', '--test-timeout=10000', 'hidden-checks/checks.mjs'], { cwd: tree, env, encoding: 'utf8', timeout: 60_000 });
  const seen = new Map([...(stdout ?? '').matchAll(/^\s*(not )?ok \d+ - (.+?)\r?$/gm)].map(([, not, name]) => [name, !not]));
  const tests = Object.fromEntries(names.map((name) => [name, seen.get(name) === true]));
  const passed = Object.values(tests).filter(Boolean).length;
  return { passed, total: names.length, loaded: names.some((name) => seen.has(name)), tests, output: passed === names.length ? undefined : (stdout ?? '').slice(0, 4000) };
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
      model: { type: 'string', default: 'sonnet' },
    },
  });
  const maxUsd = Number(values['max-usd']);
  if (!(maxUsd > 0 && maxUsd < Infinity)) throw new Error('--max-usd is required: the most this call may spend, in US$');
  const arms = [...new Set(values.arm.toUpperCase().split(','))];
  if (!arms.every((arm) => Object.hasOwn(ARMS, arm))) throw new Error(`--arm takes ${Object.keys(ARMS).join()}`);
  const all = readdirSync(CASES).sort();
  const cases = all.filter((name) => matchesGlob(name, values.case));
  if (!cases.length) throw new Error(`--case matches none of ${all.join(', ')}`);
  const runs = Number(values.runs);
  if (!(Number.isInteger(runs) && runs > 0)) throw new Error('--runs takes a whole number from 1');
  return { arms, cases, runs, maxUsd, model: values.model };
}

export function planRuns({ arms, cases, runs, maxUsd }) {
  const plan = [];
  for (let n = 1; n <= runs; n++)
    for (const name of cases)
      for (const arm of arms) {
        const { usd, minutes } = CEILINGS[name] ?? DEFAULT_CEILING;
        if ((ARMS[arm].cases ?? cases).includes(name)) plan.push({ arm, name, n, usd: Math.min(usd, maxUsd), minutes });
      }
  if (!plan.length) throw new Error('nothing to run: arm D only runs login-rate-limit');
  return plan;
}

// --- one run

const parseLines = (text) => text.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });

export async function runOne({ arm, name, n, usd, minutes }, { model, transcripts, cliVersion, send = runSession }) {
  const { plugins, steps, handoff } = ARMS[arm];
  // The sessions see these names: nothing in them says that this is a benchmark.
  const work = realpathSync(mkdtempSync(join(tmpdir(), 'work-')));
  const dir = join(work, 'shop');
  cpSync(join(CASES, name, 'repo'), dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.name', 'Bench'], ['user.email', 'bench@example.com'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) git(dir, 'config', key, value);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'Initial version');
  const base = git(dir, 'rev-parse', 'HEAD');

  const versions = {};
  const pluginDirs = plugins.map((plugin) => {
    const to = join(work, 'plugins', plugin);
    copyPlugin(pluginRoot(plugin), to);
    versions[plugin] = JSON.parse(readFileSync(join(to, '.claude-plugin/plugin.json'), 'utf8')).version;
    // Its version does not change with each commit.
    if (plugin === 'ultramarine') versions[plugin] += ` (${git(CHECKOUT, 'describe', '--always', '--dirty', '--exclude=*')})`;
    return to;
  });
  // Some flows ship shell scripts. Only the ones in the plugin copies may run, whichever way the path is written.
  const folder = join(work, 'plugins').replaceAll('\\', '/');
  const scripts = [folder, folder.replace(/^([A-Za-z]):/, (_, drive) => `/${drive.toLowerCase()}`)].flatMap((path) => [`bash ${path}/`, `bash "${path}/`, `${path}/`, `"${path}/`]);
  const tools = ['Read', 'Write', 'Edit', 'Glob', 'Grep', 'Skill', 'Agent', 'Task', ...SHELL.map((command) => `Bash(${command}:*)`), ...scripts.map((prefix) => `Bash(${prefix}*)`)];

  const request = readFileSync(join(CASES, name, 'request.md'), 'utf8').trim();
  const transcript = join(transcripts, `${arm}-${name}-${n}.jsonl`);
  const events = [];
  const steplog = [];
  const started = Date.now();
  const exit = {};
  let session;
  for (const step of steps(request, name)) {
    const messages = [];
    steplog.push({ step, messages });
    for (let prompt = step; ; prompt = REPLY) {
      const spent = summarize(events).costUsd ?? 0;
      const left = minutes - (Date.now() - started) / 60_000;
      if (spent >= usd || left <= 0) { exit.error = spent >= usd ? 'out of budget between messages' : 'out of time between messages'; break; }
      const sentAt = Date.now();
      const { stdout, stderr, timedOut } = await send({
        args: sessionArgs({ plugins: pluginDirs, usd: +(usd - spent).toFixed(4), tools, deny: NOT_OFFERED, model, resume: session, format: 'stream-json' }),
        prompt, cwd: dir, minutes: left,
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
      const missing = missingCommands(turn, steps(request, name));
      if (missing.length) exit.error = `arm not set up: ${missing.join(', ')} not available`;
      if (summarize(events, exit).status === 'incomplete' || !asked) break;
      if (step.startsWith(`${handoff?.step} `) && trees(dir).some(({ path }) => path && existsSync(join(path, handoff.folder)))) { steplog.at(-1).answeredByNextStep = true; break; }
      if (messages.length > MAX_REPLIES) { steplog.at(-1).stillAsking = true; break; }
    }
    if (summarize(events, exit).status === 'incomplete') break;
  }
  const seconds = Math.round((Date.now() - started) / 1000);

  const copy = join(work, 'scored');
  const untouched = join(work, 'untouched');
  const left = {};
  try {
    left.tree = takeTree(dir, copy);
    const { words, files } = artifacts(dir, base, copy, left.tree.candidates);
    Object.assign(left, { artifactWords: words, artifactFiles: files, score: score(copy, join(CASES, name)) });
    cpSync(join(CASES, name, 'repo'), untouched, { recursive: true });
    const { passed, total } = score(untouched, join(CASES, name));
    left.baseline = { passed, total };
  } catch (error) {
    exit.error ??= `not scored: ${error.message}`; // what it cost is still known
  }
  const { artifactWords, ...found } = left;
  const summary = summarize(events, { ...exit, seconds, artifactWords });
  // The repository of the run stays, so that a result can be looked at.
  for (const used of [copy, untouched, join(work, 'plugins')]) rmSync(used, { recursive: true, force: true, maxRetries: 5 });
  return {
    arm, case: name, run: n, model, ceiling: { usd, minutes }, cliVersion, plugins: versions, startedAt: new Date(started).toISOString(), ...summary,
    ...found, steps: steplog, dir, transcript, sawCheckout: sawFolder(events, CHECKOUT),
    // A message without a result has an unknown cost: count the whole ceiling as spent.
    usd: summary.costIsPartial ? usd : summary.costUsd ?? usd,
  };
}

async function main(args) {
  let options;
  let plan;
  try {
    options = parseOptions(args);
    plan = planRuns(options);
    for (const { arm } of plan) ARMS[arm].plugins.forEach((plugin) => pluginRoot(plugin));
  } catch (error) {
    console.error(`${error.message}\nusage: node bench/run.mjs --max-usd <total> [--arm A,B,C,D] [--case <glob>] [--runs <n>] [--model <model>]`);
    return 2;
  }
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  const transcripts = join(RESULTS, id);
  mkdirSync(transcripts, { recursive: true });
  const file = `${transcripts}.jsonl`;
  const cliVersion = spawnSync(CLAUDE, ['--version'], { encoding: 'utf8' }).stdout?.trim();
  const results = await runPool(plan, {
    concurrency: CONCURRENCY,
    maxUsd: options.maxUsd,
    run: (one) => runOne(one, { model: options.model, transcripts, cliVersion }),
    failed: ({ arm, name, n }, detail, usd) => ({ ...summarize([], { error: detail }), arm, case: name, run: n, model: options.model, usd }),
    done: (result) => {
      appendFileSync(file, `${JSON.stringify(result)}\n`);
      const { arm, score: scored, status, detail, costUsd, seconds } = result;
      console.log(`${status} ${arm} ${result.case} ${result.run}: ${scored ? `${scored.passed}/${scored.total}` : 'no score'}, US$ ${costUsd?.toFixed(3) ?? 'unknown'}, ${seconds}s ${detail ?? ''}`);
    },
  });
  console.log(`counted as spent: US$ ${results.reduce((sum, { usd }) => sum + usd, 0).toFixed(3)}\n${file}`);
  return results.every(({ status }) => status === 'complete') ? 0 : 1;
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) process.exitCode = await main(process.argv.slice(2));
