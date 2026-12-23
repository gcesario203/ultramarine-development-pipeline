// What a run says about itself: cost, tokens, reviews and questions, from the events of its session.
import { REASON } from './report.mjs';
import { isCode } from './tree.mjs';

const REVIEW = /review|challenge|conform|guard|:egm-/i;
// "Fix review findings" is work, unless the agent itself is a reviewer.
const FIXES = /^\W*(fix|address|apply|resolve|implement|correct|corrig|aplic|resolv)/i;
function isReview(name) {
  const [, type, task] = name.match(/^(\S+): (.+)$/s) ?? [undefined, name, ''];
  return REVIEW.test(type) || (REVIEW.test(task) && !FIXES.test(task));
}
const inTree = (path) => path.replace(/^.*[\\/]\.?worktrees[\\/][^\\/]+[\\/]/, '');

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
