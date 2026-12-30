// Comparative benchmark: the same requests through different ways of working (bench/arms.mjs). Paid and run by hand.
// Usage: node bench/run.mjs --max-usd <total> [--run-usd <ceiling of each run>] [--arm A,B,C,D,E] [--case <glob>] [--runs <n>] [--model <model>] [--at-once <n>]
// --on opencode runs the arms A and C on OpenCode, with a model of `opencode models` (bench/opencode.mjs). The simulated user and the judges stay on Claude.
// In a case with facts.md a simulated user answers, and a judge reads what the arm told about the risks (bench/people.mjs). The others get the fixed reply.
// In a case whose case.json has `quality`, a second judge reads the delivered files (bench/quality.mjs).
// Then:  node bench/report.mjs bench/results/<file>.jsonl
// Runs whose judge failed: node bench/run.mjs --judge bench/results/<file>.jsonl --max-usd <total> [--every], into a new file; --every takes the judged ones too.
import { spawnSync } from 'node:child_process';
import { appendFileSync, cpSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, matchesGlob } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';
import { ARMS, DEFAULT_ARMS, REPLY, pluginRoot } from './arms.mjs';
import { REASON, behaviours, reasonOf, unscored } from './report.mjs';
import { JUDGE_USD, USER_USD, judgeRisks, simulatedUser, toolNames } from './people.mjs';
import { QUALITY_USD, deliveredFiles, judgeQuality } from './quality.mjs';
import { CLAUDE, copyPlugin, runPool, runSession, sessionArgs } from './session.mjs';
import { DEFAULT_MODEL, OPENCODE, openCodeSender } from './opencode.mjs';
import { asks, missingCommands, sawFolder, summarize } from './transcript.mjs';
import { artifacts, changedCode, git, score, scoreTree, takeTree, trees, visibleTests } from './tree.mjs';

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
// The harness and the cases change with the checkout, ultramarine too; the version of a plugin does not.
const commitOfCheckout = () => git(CHECKOUT, 'describe', '--always', '--dirty', '--exclude=*');

// --- arguments

export function parseOptions(args) {
  const { values } = parseArgs({
    args,
    options: {
      arm: { type: 'string', default: DEFAULT_ARMS.join() },
      case: { type: 'string', default: '*' },
      runs: { type: 'string', default: '1' },
      'max-usd': { type: 'string' },
      'run-usd': { type: 'string' },
      model: { type: 'string' },
      on: { type: 'string', default: 'claude' },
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
  if (!['claude', 'opencode'].includes(values.on)) throw new Error('--on takes claude or opencode');
  // The plugins of the other arms have no part for OpenCode.
  if (values.on === 'opencode' && arms.some((arm) => ARMS[arm].plugins.some((plugin) => plugin !== 'ultramarine'))) throw new Error('--on opencode takes only arms without plugins or with ultramarine');
  const all = readdirSync(CASES).sort();
  const cases = all.filter((name) => matchesGlob(name, values.case));
  if (!cases.length) throw new Error(`--case matches none of ${all.join(', ')}`);
  const runs = Number(values.runs);
  if (!(Number.isInteger(runs) && runs > 0)) throw new Error('--runs takes a whole number from 1');
  const runUsd = values['run-usd'] === undefined ? undefined : Number(values['run-usd']);
  if (runUsd !== undefined && !(runUsd > 0 && runUsd < Infinity)) throw new Error('--run-usd takes the ceiling of each run, in US$');
  const atOnce = Number(values['at-once']);
  if (!(Number.isInteger(atOnce) && atOnce > 0)) throw new Error('--at-once takes a whole number from 1');
  return { arms, cases, runs, maxUsd, runUsd, model: values.model ?? (values.on === 'opencode' ? DEFAULT_MODEL : 'sonnet'), atOnce, on: values.on };
}

// `usd` is all that a run may spend; `aside` is the part for the simulated user and the judges, which the arm cannot use.
function withPeople(name, usd, casesDir) {
  if (!existsSync(join(casesDir, name, 'facts.md'))) return { usd };
  const aside = USER_USD + JUDGE_USD + (JSON.parse(readFileSync(join(casesDir, name, 'case.json'), 'utf8')).quality ? QUALITY_USD : 0);
  return { usd: usd + aside, aside };
}
export function planRuns({ arms, cases, runs, maxUsd, runUsd }, casesDir = CASES) {
  const plan = [];
  for (let n = 1; n <= runs; n++)
    for (const name of cases)
      for (const arm of arms) {
        const { usd, minutes } = CEILINGS[name] ?? DEFAULT_CEILING;
        if ((ARMS[arm].cases ?? cases).includes(name)) plan.push({ arm, name, n, ...withPeople(name, runUsd ?? usd, casesDir), minutes });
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
export function scoreText({ score: scored, risks, caseInfo, quality, qualityError }) {
  if (!scored) return 'no score';
  if (!caseInfo) return `${scored.passed}/${scored.total}${unscored(scored).length ? `, ${unscored(scored).length} not scored` : ''}`;
  const { stated, asking } = behaviours(scored, caseInfo);
  const count = (state) => risks.filter((one) => one.state === state).length;
  return `stated ${stated.passed}/${stated.total}, asking ${asking.passed}/${asking.total}, risks ${count('handled')} handled ${count('told')} told ${count('neither')} neither${count('unknown') ? ` ${count('unknown')} not judged` : ''}${unscored(scored).length ? `, ${unscored(scored).length} tests not scored` : ''}${quality ? `, quality ${quality.score}/${quality.total}` : qualityError ? ', quality not judged' : ''}`;
}

// The commands that run only what gave no result of the arm, each with a total that lets all of its runs start.
// An arm that stalled, spent its limit or changed nothing is a result: a second try would favour it.
const NO_RESULT = [REASON.notStarted, REASON.simulatedUser, REASON.error];
export function rerunCommands(results, { runUsd, atOnce, model, on }) {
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
    return `node bench/run.mjs --arm ${arms} --case ${cases.length > 1 ? `'{${cases}}'` : cases[0]} --runs ${runs}${runUsd ? ` --run-usd ${runUsd}` : ''} --max-usd ${Math.ceil(total)} --at-once ${atOnce} --model ${model}${on === 'opencode' ? ' --on opencode' : ''}`;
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

// The second score, for a case that has it. A failure leaves the run as it is, without `quality`.
async function scoreQuality({ caseDir, caseInfo, delivered, think }) {
  const read = (file) => readFileSync(join(caseDir, file), 'utf8');
  try {
    const { quality, error, costUsd } = await judgeQuality({ quality: caseInfo.quality, request: read('request.md'), facts: read('facts.md'), delivered, skills: toolNames(), think });
    return { quality, qualityError: error, costUsd };
  } catch (error) {
    return { qualityError: error.message, costUsd: QUALITY_USD }; // what it spent is unknown
  }
}
// The files of a stored run, whose repository stays in the temporary folder until something cleans it.
function deliveredAgain({ dir, tree }) {
  const folder = mkdtempSync(join(tmpdir(), 'talk-'));
  try {
    const { chosen } = takeTree(dir, join(folder, 'tree'));
    if (['head', 'path', 'changedFiles', 'changedAt'].some((key) => chosen[key] !== tree.chosen[key])) throw new Error('the repository is not as it was scored');
    return deliveredFiles(dir, join(folder, 'tree'), chosen.path);
  } finally {
    rmSync(folder, { recursive: true, force: true, maxRetries: 5 });
  }
}

// Judges stored runs from their transcripts and files, without repeating the arm: what a judge failed to do, or everything. Returns the new file, with every line of the old one.
export async function rejudge(file, { maxUsd, every = false, think, casesDir = CASES }) {
  const to = file.replace(/(\.jsonl)?$/, '-judged.jsonl');
  if (existsSync(to)) throw new Error(`${to} exists`);
  const results = parseLines(readFileSync(file, 'utf8'));
  const infoOf = (one) => JSON.parse(readFileSync(join(casesDir, one.case, 'case.json'), 'utf8'));
  const chosen = results.map((one) => ({
    one,
    risks: Boolean(one.caseInfo && one.transcript && existsSync(one.transcript) && (every || one.judgeError)),
    quality: Boolean(one.caseInfo && one.tree && one.status === 'complete' && existsSync(one.dir) && (every || !one.quality) && infoOf(one).quality),
  })).filter(({ risks, quality }) => risks || quality);
  if (!chosen.length) throw new Error('nothing to judge in this file');
  let spent = 0;
  for (const { one, risks, quality } of chosen) {
    if (spent + (risks ? JUDGE_USD : 0) + (quality ? QUALITY_USD : 0) > maxUsd) { console.log(`not judged, --max-usd: ${one.arm} ${one.case} ${one.run}`); continue; }
    const caseInfo = infoOf(one);
    const before = spent;
    const paid = (who, costUsd) => { spent += costUsd; Object.assign(one, { usd: one.usd + costUsd, asideUsd: { ...one.asideUsd, [who]: (one.asideUsd[who] ?? 0) + costUsd } }); };
    // A failure does not replace a verdict that exists.
    if (risks) {
      const { costUsd, ...judged } = await judge({ caseInfo, events: parseLines(readFileSync(one.transcript, 'utf8')), tests: one.riskTests, think });
      Object.assign(one, judged.judgeError && !one.judgeError ? {} : judged);
      paid('judge', costUsd);
    }
    if (quality) {
      let again;
      try { again = await scoreQuality({ caseDir: join(casesDir, one.case), caseInfo, delivered: deliveredAgain(one), think }); } catch (error) { again = { qualityError: error.message, costUsd: 0 }; }
      const { costUsd, ...judged } = again;
      Object.assign(one, judged.qualityError && one.quality ? {} : judged);
      paid('quality', costUsd);
      if (judged.qualityError) console.log(`${one.arm} ${one.case} ${one.run}: quality not judged: ${judged.qualityError}`);
    }
    console.log(`${one.arm} ${one.case} ${one.run}: ${scoreText(one)}, US$ ${(spent - before).toFixed(3)}`);
  }
  writeFileSync(to, results.map((one) => `${JSON.stringify(one)}\n`).join(''));
  return to;
}

const parseLines = (text) => text.split('\n').flatMap((line) => { try { return [JSON.parse(line)]; } catch { return []; } });

// The repository of the case, with one commit. Returns that commit.
function startRepository(dir, caseDir) {
  cpSync(join(caseDir, 'repo'), dir, { recursive: true });
  git(dir, 'init', '-q', '-b', 'main');
  for (const [key, value] of [['user.name', 'Bench'], ['user.email', 'bench@example.com'], ['core.autocrlf', 'false'], ['commit.gpgsign', 'false']]) git(dir, 'config', key, value);
  git(dir, 'add', '-A');
  git(dir, 'commit', '-qm', 'Initial version');
  return git(dir, 'rev-parse', 'HEAD');
}

function copyPlugins(plugins, work, harness) {
  const versions = {};
  const pluginDirs = plugins.map((plugin) => {
    const to = join(work, 'plugins', plugin);
    copyPlugin(pluginRoot(plugin), to);
    versions[plugin] = JSON.parse(readFileSync(join(to, '.claude-plugin/plugin.json'), 'utf8')).version;
    if (plugin === 'ultramarine') versions[plugin] += ` (${harness})`;
    return to;
  });
  return { pluginDirs, versions };
}

// The newest tree against the hidden tests, and the repository without any change. Writes in `exit` why the run does not count.
async function scoreDelivery({ work, dir, base, caseDir, caseInfo, exit, complete }) {
  const copy = join(work, 'scored');
  const untouched = join(work, 'untouched');
  const delivery = {};
  try {
    cpSync(join(caseDir, 'repo'), untouched, { recursive: true });
    delivery.tree = takeTree(dir, copy);
    delivery.changed = changedCode(copy, untouched);
    if (!delivery.changed.length && complete) Object.assign(exit, { error: 'ended without changing anything but documents', reason: REASON.noChange });
    const { words, files } = artifacts(dir, base, copy, delivery.tree.candidates);
    Object.assign(delivery, { artifactWords: words, artifactFiles: files });
    // Before the hidden tests are in the copy.
    if (caseInfo?.quality) try { delivery.delivered = deliveredFiles(dir, copy, delivery.tree.chosen.path); } catch (error) { delivery.qualityError = error.message; }
    Object.assign(delivery, await scoreTree(copy, caseDir, caseInfo), { visible: await visibleTests(copy, caseDir) });
    const { passed, total, tests } = await score(untouched, caseDir);
    delivery.baseline = { passed, total, tests };
  } catch (error) {
    exit.error ??= `not scored: ${error.message}`; // what it cost is still known
  }
  // The repository of the run stays, so that a result can be looked at.
  for (const used of [copy, untouched, join(work, 'plugins')]) rmSync(used, { recursive: true, force: true, maxRetries: 5 });
  return delivery;
}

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
  const base = startRepository(dir, caseDir);

  const harness = commitOfCheckout();
  const { pluginDirs, versions } = copyPlugins(plugins, work, harness);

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

  const delivery = await scoreDelivery({ work, dir, base, caseDir, caseInfo, exit, complete: summarize(events, exit).status === 'complete' });
  if (caseInfo) {
    const { costUsd, ...judged } = await judge({ caseInfo, events, tests: delivery.riskTests, think });
    spentAside.judge = costUsd;
    Object.assign(delivery, judged);
  }
  // An incomplete run is outside the medians.
  if (delivery.delivered && summarize(events, exit).status === 'complete') {
    const { costUsd, ...judged } = await scoreQuality({ caseDir, caseInfo, delivered: delivery.delivered, think });
    spentAside.quality = costUsd;
    Object.assign(delivery, judged);
  }
  const { artifactWords, delivered, ...found } = delivery;
  const summary = summarize(events, { ...exit, seconds, artifactWords });
  return {
    arm, case: name, run: n, model, ceiling: { usd, minutes }, cliVersion, harness, plugins: versions, startedAt: new Date(started).toISOString(), ...summary,
    ...found, steps: steplog, dir, transcript, sawCheckout: sawFolder(events, CHECKOUT),
    ...(caseInfo ? { caseInfo: { points: caseInfo.points, clarity: caseInfo.clarity, asking: caseInfo.asking }, corrections, first, firstError, asideUsd: spentAside } : {}),
    // A message without a result has an unknown cost: count the whole ceiling as spent.
    usd: (summary.costIsPartial ? usd : summary.costUsd ?? usd) + spentAside.user + spentAside.judge + (spentAside.quality ?? 0),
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
    console.error(`${error.message}\nusage: node bench/run.mjs --max-usd <total> [--run-usd <ceiling of each run>] [--arm A,B,C,D,E] [--case <glob>] [--runs <n>] [--model <model>] [--at-once <n>]
   or: node bench/run.mjs --judge <results.jsonl> --max-usd <total> [--every]`);
    return 2;
  }
  const id = new Date().toISOString().replace(/[:.]/g, '-');
  const transcripts = join(RESULTS, id);
  mkdirSync(transcripts, { recursive: true });
  const file = `${transcripts}.jsonl`;
  const onOpenCode = options.on === 'opencode';
  const cliVersion = spawnSync(onOpenCode ? OPENCODE : CLAUDE, ['--version'], { encoding: 'utf8' }).stdout?.trim();
  const send = onOpenCode ? openCodeSender() : undefined;
  const results = await runPool(plan, {
    concurrency: options.atOnce,
    maxUsd: options.maxUsd,
    run: (one) => runOne(one, { model: options.model, transcripts, cliVersion, send }),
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
