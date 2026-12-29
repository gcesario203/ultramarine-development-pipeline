import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../plugins/ultramarine/', import.meta.url));
const PHASES = ['intermission', 'define', 'plan', 'execute', 'finish'];
const MAX_WORDS = 1500;
const REPEATED_WORDS = 40;

const words = (text) => text.trim().split(/\s+/);
const skillsDir = join(ROOT, 'skills');
const skills = (existsSync(skillsDir) ? readdirSync(skillsDir) : []).map((name) => {
  const text = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  return { name, text, front: text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '' };
});

const citedPathsExist = (text) => {
  for (const [, path] of text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]*\w)/g))
    assert.ok(existsSync(join(ROOT, path)), `${path} does not exist`);
};

test('the entry skill exists', () => {
  assert.ok(skills.some(({ name }) => name === 'start'));
});

for (const { name, text, front } of skills) {
  test(`${name}: frontmatter and size`, () => {
    assert.equal(front.match(/^name: *(.+)$/m)?.[1].trim(), name);
    assert.match(front, /^description: *\S/m);
    assert.ok(words(text).length <= MAX_WORDS, `${words(text).length} words: the limit is ${MAX_WORDS}`);
  });

  test(`${name}: every plugin path it cites exists`, () => citedPathsExist(text));
}

const AGENTS = { marine: 'sonnet', reviewer: 'sonnet', 'security-auditor': 'opus', 'security-reviewer': 'opus' };
const TOOLS = {
  reviewer: 'Read, Grep, Glob, Bash',
  'security-auditor': 'Read, Grep, Glob',
  'security-reviewer': 'Read, Grep, Glob, Bash',
};
const agentsDir = join(ROOT, 'agents');
const agents = (existsSync(agentsDir) ? readdirSync(agentsDir) : []).map((file) => {
  const text = readFileSync(join(agentsDir, file), 'utf8').replace(/\r\n/g, '\n');
  return { name: file.replace(/\.md$/, ''), text, front: text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '' };
});

test('the agents are the ones the skills dispatch', () => {
  assert.deepEqual(agents.map(({ name }) => name).sort(), Object.keys(AGENTS));
});

for (const { name, text, front } of agents)
  test(`agent ${name}: name, description, model and tools`, () => {
    const field = (key) => front.match(new RegExp(`^${key}: *(.+)$`, 'm'))?.[1].trim();
    assert.equal(field('name'), name);
    assert.ok(field('description'), 'no description');
    assert.equal(field('model'), AGENTS[name]);
    citedPathsExist(text);
    assert.equal(field('tools'), TOOLS[name]);
  });

test(`no paragraph of ${REPEATED_WORDS} words or more is repeated across skills and agents`, () => {
  const seen = new Map();
  for (const { name, text } of [...skills, ...agents])
    for (const paragraph of text.split(/\n\s*\n/)) {
      const key = words(paragraph).join(' ');
      if (words(key).length < REPEATED_WORDS) continue;
      assert.ok(!seen.has(key) || seen.get(key) === name, `${name} repeats ${seen.get(key)}: ${key.slice(0, 80)}`);
      seen.set(key, name);
    }
});

test('start cites every phase skill that exists', () => {
  const start = skills.find(({ name }) => name === 'start')?.text ?? '';
  for (const { name } of skills.filter(({ name }) => PHASES.includes(name)))
    assert.ok(start.includes(`ultramarine:${name}`), `start does not cite ultramarine:${name}`);
});

const GUIDE_SECTIONS = ['Use when', 'Do not use when', 'Rules', 'How to prove it'];
const MAX_GUIDE_WORDS = 700;
const guidesDir = join(ROOT, 'skills', 'system-design', 'references');
const guideFiles = existsSync(guidesDir) ? readdirSync(guidesDir) : [];
const guideText = (file) => readFileSync(join(guidesDir, file), 'utf8').replace(/\r\n/g, '\n');
const MOVED = ['code-design', 'hexagonal', 'modularization', 'integrations', 'saga', 'outbox', 'expensive-reads'].map((name) => `${name}.md`);

test('the voice file is cited by the opening and the closing, and is turned off with the words of the hook', () => {
  const voice = readFileSync(join(ROOT, 'references/voice.md'), 'utf8');
  for (const name of ['start', 'finish'])
    assert.ok(skills.find((skill) => skill.name === name).text.includes('${CLAUDE_PLUGIN_ROOT}/references/voice.md'), name);
  const hook = readFileSync(join(ROOT, 'hooks/register.tsx'), 'utf8');
  for (const words of ['(sem|no) roleplay', '(com|with) roleplay']) assert.ok(hook.includes(words), words);
  const readme = readFileSync(join(ROOT, '../../README.md'), 'utf8');
  for (const phrase of ['no roleplay', 'sem roleplay', 'with roleplay', 'com roleplay']) assert.ok(voice.includes(`"${phrase}"`), phrase);
  for (const phrase of ['sem roleplay', 'com roleplay']) assert.ok(readme.includes(`"${phrase}"`), phrase);
});

// YAML cannot share a pattern, so a new nickname must reach every copy.
test('every eval of the voice looks for the same names', () => {
  const NAMES = 'Bibliotec[áa]ri|Capel[ãa]o|Codex|\\\\bMarines?\\\\b';
  const evals = join(ROOT, 'evals');
  const files = readdirSync(evals).map((name) => join(evals, name, 'case.yaml')).filter(existsSync);
  const texts = files.map((file) => readFileSync(file, 'utf8')).filter((text) => text.includes('Bibliotec'));
  assert.equal(texts.length, 5);
  for (const text of [...texts, readFileSync(join(ROOT, '../../tests/live.mjs'), 'utf8')])
    for (const line of text.split('\n').filter((one) => one.includes('Bibliotec') && one.includes('Codex')))
      assert.ok(line.includes(NAMES), line);
});

const HOW_TO_ASK = '*How to ask* in `${CLAUDE_PLUGIN_ROOT}/references/questions.md`';
const questionsText = readFileSync(join(ROOT, 'references/questions.md'), 'utf8').replace(/\r\n/g, '\n');
const section = (text, title) => {
  const start = text.indexOf(`\n${title}\n`);
  assert.ok(start >= 0, `no section "${title}"`);
  // Up to the next heading of the same or a higher level.
  const level = title.match(/^#+/)[0].length;
  const next = text.slice(start + 1).search(new RegExp(`\\n#{1,${level}} `));
  return text.slice(start, next < 0 ? undefined : start + 1 + next);
};

test('the rules about questions live in one file, read by every skill that asks', () => {
  for (const name of ['intermission', 'define'])
    assert.ok(skills.find((skill) => skill.name === name).text.includes('${CLAUDE_PLUGIN_ROOT}/references/questions.md'), name);
  // Outside the two phases that read it whole, only the shared section, by name.
  for (const name of ['start', 'system-design', 'execute'])
    assert.ok(skills.find((skill) => skill.name === name).text.includes(HOW_TO_ASK), name);
  for (const { name, text } of skills)
    assert.doesNotMatch(text, /options and a recommendation|recommend one;|give the options/, name);
  // What "yes" means is said once, in How to ask.
  for (const name of ['start', 'system-design', 'execute'])
    assert.doesNotMatch(skills.find((skill) => skill.name === name).text, /"yes" (to everything leaves|does not answer|accepts)/i, name);
});

test('outside a Mission, questions.md gives only how to ask: plan, rounds and Mission file sit under For a Mission', () => {
  assert.deepEqual([...questionsText.matchAll(/^## (.+)$/gm)].map(([, title]) => title), ['How to ask', 'For a Mission']);
  const mission = section(questionsText, '## For a Mission');
  for (const title of ['### Ask in proportion', '### Rounds', '### How it enters the Mission file']) assert.ok(mission.includes(`\n${title}\n`), title);
  assert.doesNotMatch(section(questionsText, '## How to ask'), /\bplan\b|\brounds?\b|Mission file/i);
});

test('a business question lets the user say what they know before any recommendation, and a bare yes settles it not', () => {
  const how = section(questionsText, '## How to ask');
  const rule = how.match(/^- \*\*Business choice or fact\*\*: (.+)$/m)?.[1] ?? '';
  assert.ok(rule.search(/openly|in their words/) >= 0 && rule.search(/openly|in their words/) < rule.search(/recommend/), rule);
  assert.match(rule, /A fact gets no value/);
  assert.match(how, /^- \*\*Technical choice\*\*.*recommend/m);
  assert.match(how, /"yes".*settles a technical choice.*business choice.*unconfirmed/);
  assert.match(questionsText, /answered only by "yes"[^\n]*`Decision: \(yes only\)`/);
  assert.doesNotMatch(section(questionsText, '### How it enters the Mission file'), /\*\*Decision (answered|skipped)/);
  const plan = skills.find(({ name }) => name === 'plan').text;
  assert.match(plan, /^1\. At the top, [^\n]*`\(new\)`[^\n]*`\(yes only\)`/m);
});

test('a Patrol reads first, asks what only the user knows, and leaves no scratch file in the repository', () => {
  const start = skills.find(({ name }) => name === 'start').text;
  const patrol = start.slice(start.indexOf('## 2. Patrol'), start.indexOf('## 3.'));
  for (const rule of ['Create no pipeline file', 'call no reviewer', 'First read', 'only the user knows', 'up to 3', HOW_TO_ASK,
    'wait before answering', 'at most one question', 'Mark in the answer', 'bare "yes"', 'temporary folder', 'nothing was'])
    assert.ok(patrol.includes(rule), rule);
  // A rule for every Patrol, not a third kind of Patrol.
  assert.doesNotMatch(patrol, /^- \*\*Scratch/m);
});

const readRef = (path) => readFileSync(join(ROOT, path), 'utf8').replace(/\r\n/g, '\n');
const skillText = (name) => skills.find((skill) => skill.name === name).text;
const patrolOf = () => { const start = skillText('start'); return start.slice(start.indexOf('## 2. Patrol'), start.indexOf('## 3.')); };

test('How to ask has an Assumptions rule every level cites', () => {
  const how = section(questionsText, '## How to ask');
  assert.match(how, /### Assumptions/);
  assert.match(how, /the user can correct/i);
  const cites = /Assumptions[^.\n]*How to ask|How to ask[^.\n]*Assumptions/;
  assert.match(patrolOf(), cites);
  assert.match(skillText('start').slice(skillText('start').indexOf('## 5. Campaign')), cites);
  for (const name of ['start', 'intermission', 'define']) assert.match(skillText(name), cites, name);
});

const MAP = '${CLAUDE_PLUGIN_ROOT}/references/map.md';
test('recon lives in intermission, which writes the map as references/map.md says', () => {
  assert.ok(!existsSync(new URL('../plugins/ultramarine/skills/recon/SKILL.md', import.meta.url)));
  for (const { name, text } of skills) assert.doesNotMatch(text, /ultramarine:recon/, name);
  assert.ok(skillText('intermission').includes('docs/ultramarine/recon.md'));
  assert.match(skillText('intermission'), /only to map the project/);
  assert.doesNotMatch(skillText('intermission'), /^## The map$/m);
  for (const name of ['intermission', 'define', 'start']) {
    assert.ok(skillText(name).includes(MAP), name);
    assert.doesNotMatch(skillText(name), /\*The map\*/, name);
  }
  const text = readRef('references/map.md');
  assert.ok(text.includes('docs/ultramarine/recon.md'));
  for (const heading of ['Structure', 'Commands', 'Main routines', 'Existing documentation', 'Risks', 'Models by role'])
    assert.ok(text.includes(`## ${heading}`), heading);
  assert.match(text, /not verified/);
  assert.match(text, /it is not a round of questions/);
  assert.match(text, /would change those questions/);
});

test('a recommendation never throws information away', () => {
  assert.match(section(questionsText, '## How to ask'), /never .*(drops|throws away|loses) information/i);
});

test('a review against a written request lists what it leaves open and waits', () => {
  const patrol = patrolOf();
  assert.match(patrol, /review/i);
  assert.match(patrol, /written request/i);
  assert.match(patrol, /wait/i);
  const sentence = patrol.split(/(?<=\.) /).find((one) => one.includes('written request')) ?? '';
  assert.ok(sentence && !sentence.includes('repository does not settle'), sentence);
});

test('a one-line question keeps at most one question', () => {
  assert.match(patrolOf(), /at most one question/);
});

test('the guides live with system-design, which names each with its trigger', () => {
  assert.ok(!existsSync(join(ROOT, 'references', 'guides')), 'references/guides still exists');
  assert.deepEqual([...guideFiles].sort(), [...MOVED].sort());
  const design = skillText('system-design');
  for (const file of MOVED) {
    const row = design.split('\n').find((line) => line.startsWith('|') && line.includes(`references/${file}`));
    assert.ok(row && row.split('|')[1].trim(), `system-design has no trigger for ${file}`);
  }
});

test('no skill, agent or eval points to the old guides folder or its index', () => {
  const evals = join(ROOT, 'evals');
  const files = readdirSync(evals).map((name) => join(evals, name, 'case.yaml')).filter(existsSync).map((file) => readFileSync(file, 'utf8'));
  for (const text of [...skills.map((s) => s.text), ...agents.map((a) => a.text), ...files])
    assert.doesNotMatch(text, /guides[\\/]|INDEX\.md/);
});

test('each rule that was a guide sits in the piece that runs when it applies', () => {
  const plan = skillText('plan');
  assert.match(plan, /Proof[^.\n]*each criterion a test can prove has one that fails if the behavior is missing[^.\n]*observation only where no test can/);
  assert.doesNotMatch(plan, /behaviour/);
  assert.match(plan.slice(plan.indexOf('**Rules**'), plan.indexOf('**Risks**')), /Method[^.\n]*TDD, BDD or contract first, the tasks follow it; otherwise one test per criterion/);
  assert.match(plan, /Dependencies[^.\n]*no new package for what a few lines do[^.\n]*already in the project is used as the project uses it/);
  assert.match(plan, /Repetition[^.\n]*can arrive twice or at once is made idempotent or locked/);
  assert.match(plan, /Logs and metrics[^.\n]*only when a criterion or the user asks[^.\n]*production problem could not be explained/);
  // One place: the direct route cites the rule instead of restating it.
  assert.match(skillText('intermission'), /Method[^.\n]*\*Rules\* of `ultramarine:plan`/);
  assert.doesNotMatch(skillText('intermission'), /TDD, BDD/);
  assert.match(skillText('finish'), /Branching and versions[^.\n]*branch and PR are settled[^.\n]*Mission of its own/);
  assert.match(agents.find(({ name }) => name === 'security-reviewer').text, /repetition[^.\n]*risk floor|risk floor[^.\n]*repetition/i);
  assert.doesNotMatch(skillText('intermission'), /`strong` for planning and review/);
});

for (const file of guideFiles)
  test(`guide ${file}: sections and size`, () => {
    const text = guideText(file);
    assert.deepEqual([...text.matchAll(/^## (.+)$/gm)].map(([, title]) => title.trim()), GUIDE_SECTIONS);
    assert.ok(words(text).length <= MAX_GUIDE_WORDS, `${words(text).length} words: the limit is ${MAX_GUIDE_WORDS}`);
  });

test('the README counts the guides that exist', () => {
  const readme = readFileSync(join(ROOT, '..', '..', 'README.md'), 'utf8');
  assert.equal(Number(readme.match(/São (\d+) textos curtos em `plugins\/ultramarine\/skills\/system-design\/references\/`/)?.[1]), guideFiles.length);
});

const DECISION_LINE = 'Technical decision: <choice> — instead of <simpler alternative> — costs <cost> — change when <sign>';

test('a technical choice is one justified line before the sign-off', () => {
  assert.ok(readRef('references/mission-template.md').includes(DECISION_LINE));
  const plan = skillText('plan');
  assert.ok(!plan.includes('— instead of'), 'plan restates the form of the decision line');
  assert.match(plan, /`Technical decision:`[^.\n]*form of the template/);
  assert.match(plan, /Technical decision[^.\n]*sign-off request|sign-off request[^.\n]*Technical decision/);
  const integrations = guideText('integrations.md');
  assert.doesNotMatch(integrations, /idempotent or locked/);
  assert.match(integrations, /\*Repetition\*[^.\n]*`ultramarine:plan`/);
});

test('a technical decision costs in the unit of the requirement, and a performance number gets its test', () => {
  const template = readRef('references/mission-template.md');
  assert.match(template, /<cost> is in the unit of the requirement it touches \(latency, memory, throughput, size\), estimated or measured, next to the user's number if one was given/);
  assert.match(template, /a decision that touches no such requirement states its cost in plain words, without an invented number/);
  const rules = skillText('plan').match(/\*\*Rules\*\*[\s\S]*?\n\*\*Risks\*\*/)?.[0] ?? '';
  assert.match(rules, /\*\*Performance\*\*: when the user gave a size, time or rate[^.\n]*test at that size or the largest the machine can run[^.\n]*reason/);
  const performance = rules.split('\n').find((line) => line.includes('**Performance**')) ?? '';
  assert.match(performance, /cost[^\n]*`Technical decision:` line of `\$\{CLAUDE_PLUGIN_ROOT\}\/references\/mission-template\.md`/);
  assert.doesNotMatch(performance, /invented number/);
});

test('a performance criterion is proven by something delivered', () => {
  const rules = skillText('plan').match(/\*\*Rules\*\*[\s\S]*?\n\*\*Risks\*\*/)?.[0] ?? '';
  const performance = rules.split('\n').find((line) => line.includes('**Performance**')) ?? '';
  assert.match(performance, /^- \*\*Performance\*\*: when the user gave a size, time or rate/);
  assert.match(performance, /test at that size or the largest the machine can run[^.\n]*reason/);
  assert.match(performance, /its proof as `ultramarine:execute`'s \*Result\* says/);
  assert.doesNotMatch(performance, /in the repository/);
  const result = section(skillText('execute'), '## Result');
  assert.match(result, /size, time or rate[^.\n]*test or script in the repository/i);
  assert.match(result, /outside the repository[^.\n]*`partial`/);
});

test('the README says the Finalização updates the project README', () => {
  const readme = readFileSync(join(ROOT, '..', '..', 'README.md'), 'utf8');
  assert.match(readme, /Finaliza(ção|r)[^.\n]*README do projeto/);
});

test('finish brings the project README up to date before the Lessons', () => {
  const text = skillText('finish');
  assert.ok(text.indexOf('## Close') < text.indexOf('\n## README\n'));
  assert.ok(text.indexOf('\n## README\n') < text.indexOf('## Lessons'));
  const docs = section(text, '## README');
  assert.match(docs, /what changed for who uses it/i);
  assert.match(docs, /size, time or rate[^.\n]*number from the Result[^.\n]*test or script in the repository that measured it/i);
  assert.match(docs, /any other limit is written as not measured/i);
  assert.match(docs, /`Technical decision:` line still in effect[^.\n]*its cost from the Result if it measured it, otherwise as the line has it[^.\n]*when to change/i);
  assert.match(docs, /leaves none of these writes nothing/i);
  assert.match(docs, /create `README\.md` only when there is something to write/i);
  assert.match(docs, /in its language, or the user's if the README is new/i);
  assert.match(docs, /add or change only these lines[^.\n]*leave the rest of the README as it is/i);
  assert.match(docs, /only what the Result shows as `resolved`[^.\n]*`partial` or `failed`[^.\n]*pending/i);
  assert.match(docs, /An ADR only if the user asks, through `ultramarine:system-design`/);
  assert.match(section(text, '## Report'), /whether the README changed/);
});

test('finish commits the README with the Mission and updates it on resume', () => {
  const text = skillText('finish');
  assert.match(section(text, '## Deliver'), /commit the Mission file, the README if this Mission changed it/i);
  const resume = text.split('\n').find((line) => line.startsWith('- **`done` or `partial`**')) ?? '';
  assert.match(resume, /do the README and the Lessons first/);
});

test('Q55 points to Q60, which completes it', () => {
  const records = readFileSync(join(ROOT, '..', '..', 'docs/fredo/ultramarine-pipeline/requirements.md'), 'utf8');
  const q55 = records.split('\n').find((line) => line.startsWith('- Q55 ')) ?? '';
  assert.match(q55.trimEnd(), /na Q60$/);
});

test('system-design runs in a Mission only when the design changes', () => {
  const text = skillText('intermission');
  assert.match(text, /`ultramarine:system-design`[^.\n]*creates a new service or module, or changes how parts connect/);
  const at = (s) => text.indexOf(s);
  assert.ok(at('ultramarine:system-design') > at('## The direct route'));
  assert.match(section(text, '## Design and security in a Mission'), /answers, then the Mission file[^.\n]*, then this, then `ultramarine:plan`/);
  assert.match(skillText('define'), /Design and security in a Mission[^.\n]*`ultramarine:plan`/);
  assert.match(skillText('plan'), /system-design's, or one you write here/);
  assert.match(skillText('security-guard'), /Inside a Mission[^.\n]*a finding becomes a criterion only when/);
  assert.match(text, /no technical alternative[^.\n]*does not invoke|does not invoke[^.\n]*no technical alternative/);
  const design = skillText('system-design');
  assert.match(design, /inside a Mission[^.\n]*Mission file/i);
  assert.match(design, /ADR[^.\n]*only if (the user )?asks?|only if asked[^.\n]*ADR/i);
  assert.match(design, /smallest design that meets the numbers/);
});

test('security-guard runs in a Mission on the risk floor', () => {
  const text = skillText('intermission');
  assert.match(text, /`ultramarine:security-guard`[^.\n]*touches authentication, money, personal data or a migration/);
  assert.match(text, /security-guard[^.\n]*(files|part)[^.\n]*Mission (will )?change/);
  assert.match(text, /security-guard's own rule decides which findings become criteria[^.\n]*notes under \*Assumptions\*[^.\n]*before the plan/);
  assert.doesNotMatch(text.split('\n').find((line) => line.includes('security-guard\'s own rule')) ?? '', /blocking/);
  assert.match(skills.find((s) => s.name === 'security-guard').front, /Mission/);
});

test('a small Mission file is short', () => {
  const plan = skillText('plan');
  assert.match(plan, /small Mission[^.\n]*at most 3 tasks/);
  assert.match(plan, /600 words/);
  assert.match(readRef('references/mission-template.md'), /omit in a small Mission/);
});

test('risks found while reading become criteria', () => {
  assert.match(skillText('plan'), /each risk[^.\n]*becomes a criterion[^.\n]*test that proves it/);
});

const FLOOR = 'authentication, money, personal data or a migration';
test('one risk floor, named in the glossary and listed the same way where it applies', () => {
  const context = readFileSync(join(ROOT, '..', '..', 'CONTEXT.md'), 'utf8');
  assert.match(context, /^\*\*Piso de risco\*\*:\n[^\n]*autenticação, dinheiro, dados pessoais ou migração/m);
  for (const name of ['start', 'intermission', 'security-guard', 'execute']) assert.ok(skillText(name).includes(FLOOR), name);
  assert.ok(agents.find((a) => a.name === 'security-reviewer').front.includes(FLOOR));
  assert.match(skillText('execute'), /money counts when the change affects how it is calculated, charged, moved or stored, not when it only displays amounts/);
  // The security reviewer runs on the floor and also on an upload or an exposed endpoint.
  assert.match(skillText('execute'), /`ultramarine:security-reviewer` only if[^.\n]*risk floor \(authentication, money, personal data or a migration\), an upload or an exposed endpoint/);
});

test('a short file keeps the security steps', () => {
  assert.match(skillText('plan'), /small Mission on the risk floor still runs `ultramarine:security-guard` and the security reviewer/);
});

test('the reviewer runs on sonnet and blocks a criterion without its test', () => {
  const reviewer = agents.find((a) => a.name === 'reviewer');
  assert.match(reviewer.front, /^model: sonnet$/m);
  assert.match(reviewer.text, /for each criterion[^.\n]*name the test that proves it/i);
  assert.match(reviewer.text, /criterion (with|that has) no test[^.\n]*BLOCKER/);
  assert.match(reviewer.text, /finding against it[^.\n]*BLOCKER/);
  assert.match(agents.find((a) => a.name === 'security-reviewer').front, /^model: opus$/m);
  const execute = skillText('execute');
  assert.match(execute, /criterion[^.\n]*(no test|its test)[^.\n]*stops the delivery like any other blocker/);
  assert.doesNotMatch(execute, /Pass them the `strong` model/);
  assert.match(execute, /Pass the security reviewer the `strong` model/);
});

test('skills use literal commands and change a state only with the state command', () => {
  for (const { name, text } of skills) {
    assert.doesNotMatch(text, /sed -i|\$\([^)]*\)[^\n]*mission\.mjs|\$\w+[^\n]*mission\.mjs/, name);
    assert.doesNotMatch(text, /\bset\b[^.\n]*`state\b/i, `${name}: a state set by hand`);
  }
  for (const name of ['execute', 'finish', 'intermission'])
    assert.match(skillText(name), /mission\.mjs" state "<file>" (executing|stopped|done|partial|draft)/, name);
});

// Final review of 1.2.
test('inside a Mission, system-design asks no round of its own and hands back to the flow', () => {
  const design = skillText('system-design');
  const inside = design.slice(design.indexOf('## Inside a Mission'), design.indexOf('## 1.'));
  assert.ok(inside.length > 20, 'system-design has no Inside a Mission section before section 1');
  assert.match(inside, /Ask no round of your own[^.\n]*no approval or name/);
  assert.match(inside, /missing number[^.\n]*becomes an assumption/);
  assert.match(inside, /risk[^.\n]*How to prove it[^.\n]*criterion/);
  assert.match(inside, /never invoke `ultramarine:start`/);
  assert.match(inside, /return to the flow[^.\n]*`ultramarine:plan`/);
  assert.match(design, /Outside a Mission, end by asking which option the user approves/);
  assert.doesNotMatch(design, /belongs to an open Mission/);
  assert.match(skills.find((s) => s.name === 'system-design').front, /a Mission invokes it when/);
  assert.doesNotMatch(questionsText.split('\n').find((line) => line.startsWith('For every skill')), /system-design/);
  assert.match(skillText('plan'), /each risk found while reading the code or reported by system-design becomes a criterion/);
  const guard = skillText('security-guard');
  assert.match(guard, /Inside a Mission[^.\n]*offers no fix/);
  assert.match(guard, /no Mission invoked[^.\n]*offer to fix them through `ultramarine:start`/);
});

test('inside a Mission a security finding becomes a criterion only when it would let money be wrong, data leak, access be bypassed or data be lost', () => {
  const guard = skillText('security-guard');
  assert.equal(guard.match(/Inside a Mission/g).length, 1, 'one Inside a Mission sentence');
  assert.match(guard, /Inside a Mission it changes nothing and offers no fix[^.\n]*a finding becomes a criterion only when/);
  assert.match(guard, /a finding becomes a criterion only when it would let money be wrong, data leak, access be bypassed or data be lost/);
  assert.match(guard, /every other finding is a note under \*Assumptions\*/);
  assert.match(skillText('plan'), /security-guard's findings follow the rule in `ultramarine:security-guard`/);
});

test('changing a field of an existing module is not a new module', () => {
  assert.match(section(skillText('intermission'), '## Design and security in a Mission'), /field of an existing module is not a new module/);
});

test('a criterion proven by an observation needs no test, and a test that proves nothing is never a note', () => {
  const reviewer = agents.find((a) => a.name === 'reviewer').text;
  assert.match(reviewer, /observation[^.\n]*needs no test[^.\n]*only where no test can prove/);
  assert.match(reviewer, /if a test could, it is a BLOCKER/);
  assert.doesNotMatch(reviewer, /weak test over code that is right/);
  const execute = skillText('execute');
  assert.match(execute, /unless its row names an observation[^.\n]*finding against it, is a BLOCKER/);
  assert.doesNotMatch(execute, /finding against its test/);
  assert.match(skillText('define'), /observation[^.\n]*only where no test can prove/);
});

test('a small Mission is short where its file is written', () => {
  for (const name of ['intermission', 'define'])
    assert.match(skillText(name), /small Mission \(`ultramarine:plan`, \*Size of the file\*\)[^.\n]*approach[^.\n]*empty/, name);
  const plan = skillText('plan');
  assert.match(plan, /\*\*Approach\*\* \(not in a small Mission\)/);
  assert.match(plan, /\*\*Rejected alternative\*\* \(not in a small Mission\)/);
  assert.match(plan, /keeps only Assumptions \(with its decision lines\), Criteria and Tasks/);
});

test('the assumptions shown to the user are about the business; technical choices are decision lines', () => {
  const message = section(questionsText, '### The message');
  assert.doesNotMatch(message, /\(technical\)|or technical\b/);
  assert.match(message, /technical choice[^.\n]*`Technical decision:`[^.\n]*Mission file/i);
  assert.doesNotMatch(section(questionsText, '### What is a question'), /a technical choice, which is an assumption/);
});

test('the map and the records describe the flow of 1.2', () => {
  const intermission = skillText('intermission');
  assert.match(intermission, /each risk that no criterion can close/);
  assert.match(readRef('references/map.md'), /the general reviewer runs on sonnet/);
  const readme = readFileSync(join(ROOT, '..', '..', 'README.md'), 'utf8');
  assert.doesNotMatch(readme, /segue por Reconhecimento/);
  const context = readFileSync(join(ROOT, '..', '..', 'CONTEXT.md'), 'utf8');
  assert.doesNotMatch(context, /seis fases|São seis|passa por Reconhecimento/);
  assert.match(context, /São cinco/);
  assert.doesNotMatch(context, /^\*\*Guia\*\*:/m);
  assert.match(context, /^\*\*Referência de arquitetura\*\*:\n[^\n]*`system-design`/m);
  const voice = readRef('references/voice.md');
  assert.doesNotMatch(voice, /Guides|on demand/);
  assert.match(voice, /\| Codex \| Codex \| the architecture references of `ultramarine:system-design`/);
  assert.match(readme, /\| Codex \| Referências de arquitetura \|/);
  const adr = readFileSync(join(ROOT, '..', '..', 'docs', 'adr', '0002-poucas-skills-e-guias-sob-demanda.md'), 'utf8');
  assert.match(adr.split('\n').find((line) => line.startsWith('> ')) ?? '', /Reconhecimento[^.\n]*Intermissão/);
});

test('a review sends only its questions first, with no verdict', () => {
  const patrol = patrolOf();
  const sentence = patrol.match(/A review of work[^\n]*?written request[^\n]*?never assumed\./i)?.[0];
  assert.ok(sentence, 'Patrol has a review sentence');
  assert.match(sentence, /only the questions/i);
  assert.match(sentence, /no verdict/i);
  assert.match(sentence, /wait/i);
  assert.doesNotMatch(sentence, /as assumptions/);
  assert.match(sentence, /without its closing block of what stays open and what you will assume/);
  assert.match(sentence, /without what you will do without an answer/);
  assert.match(sentence, /not reviewed[^.\n]*never assumed/);
  assert.match(patrol, /Mark in the answer \(outside a review\)/);
});

test('a review\'s first message has its own name, and every other Patrol asks in the full form of How to ask', () => {
  const patrol = patrolOf();
  assert.match(patrol, /\*a review's first message\*: only the questions(?:[^.\n]|\.md)*\*How to ask\*(?:[^.\n]|\.md)*no verdict, findings or assumed items; then stop/);
  assert.match(patrol, /Any other Patrol:[^.\n]*each in the full form \*How to ask\* gives/);
  assert.doesNotMatch(patrol, /the same way/);
});

test('the verdict of a review carries no Assumptions list; an unanswered question is never assumed', () => {
  const patrol = patrolOf();
  assert.match(patrol, /verdict comes after the answers and carries no \*Assumptions\* list/);
  assert.match(patrol, /still unanswered is asked once more[^.\n]*"not reviewed", never assumed/);
});

test('a review with nothing open gives its verdict at once', () => {
  const patrol = patrolOf();
  assert.match(patrol, /nothing (is )?open[^.\n]*verdict/i);
  assert.match(patrol, /at most one question/);
  assert.match(patrol, /Before a change, list/);
});

test('a written contract does not make the wanted result unknown; chapter needs 8+ tasks', () => {
  assert.match(skillText('intermission'), /written contract, spec or issue does not count as "the wanted result cannot be told" unless an answer still could not settle it; one that names the routes, files or modules also settles the area/);
  const plan = skillText('plan');
  assert.match(plan, /Recommend `chapter` with 8\+ tasks, at least 3 independent, with no common file; otherwise `individual`/);
});

test('a small Mission cites the matching lessons under Assumptions, in one place; the README lists the same risk floor', () => {
  assert.match(skillText('plan'), /Lessons[^\n]*in a small Mission[^.\n]*under \*Assumptions\*/);
  assert.doesNotMatch(skillText('intermission'), /small Mission cites them on the task/);
  const readme = readFileSync(join(ROOT, '..', '..', 'README.md'), 'utf8');
  assert.match(readme, /autenticação, dinheiro, dados pessoais ou migração/);
});

test('a recommendation serves who uses the result, and silence is no reason for it', () => {
  const how = section(questionsText, '## How to ask');
  assert.match(how, /in front of the people the result reaches and the user who answers for it, and its reason names what they gain or avoid/);
  assert.match(how, /is silent, or does not forbid it, is never the reason/);
  assert.match(how, /best option costs more to build, recommend it still and say the cost/);
  assert.match(how, /does not turn over a recommendation about another, unless it makes that one wrong: then change it and say so/);
  assert.match(how, /A fact gets no value/);
  assert.match(questionsText, /I recommend only finance, so that/);
});

const planRule = (name) => section(skillText('plan'), '## Write').split('\n').find((line) => line.startsWith(`- **${name}**:`)) ?? '';

test('an accepted recommendation is the least a criterion promises; what is added is named, and a new ability is not added', () => {
  const rule = planRule('Accepted recommendation');
  assert.match(rule, /: the least the result must do; an accepted limit is exact/);
  assert.match(rule, /criterion says what the person can do with the result/);
  assert.match(rule, /each addition is a `Decision: \(new\)`/);
  assert.match(rule, /A new ability is a question or stays out/);
});

test('a message about a failure lets the person act, and reveals nothing that is not theirs', () => {
  const rule = planRule('Messages');
  assert.match(rule, /each failure the Mission adds or changes has, in its criterion, a message/);
  assert.match(rule, /what happened, where, the stretch the person gave that caused it, quoted \(a line, column or field alone is not enough; its test looks for the stretch\), and what is accepted or what to do next/);
  assert.match(rule, /never internals, nor whether another person's account or data exists/);
  assert.match(rule, /may see again what they gave, except a secret; a record, or a message that others read, has no personal data or secret/);
  assert.match(rule, /If nothing given caused it, quote nothing; name anything missing\. Shorten a long stretch/);
  assert.match(rule, /internal failure is also recorded/);
  assert.match(planRule('Logs and metrics'), /for an internal failure \(\*Messages\*\)/);
});

test('a plan written by the Intermission goes through the Rules too', () => {
  assert.match(skillText('plan'), /with the plan written\*\*: apply the \*Rules\* to its criteria and tasks, then start at "Gaps the change opens"/);
});

test('a review separates what blocks the merge from what can wait, most harmful first', () => {
  const review = patrolOf().split('\n').find((line) => line.startsWith('- **Review**:')) ?? '';
  assert.match(review, /two groups, most harmful first in each/);
  assert.match(review, /What blocks the merge breaks what was asked, makes money wrong, lets someone past an access, loses or exposes data, or stops someone from using what they use today/);
  assert.match(review, /missing or weak test can wait, unless it is what was asked/);
  assert.match(review, /If nothing can wait, say so/);
});

test('inside a Mission a fix that could refuse who uses the project today is the user\'s to decide, and a real hole is not recommended open', () => {
  const guard = skillText('security-guard');
  assert.match(guard, /a finding becomes a criterion only when it would let money be wrong, data leak, access be bypassed or data be lost/);
  assert.match(guard, /could refuse someone who today reaches or uses what already exists[^.\n]*, the user decides/);
  assert.match(guard, /a question only in the full flow with a round left; otherwise `Decision: \(new\)` with who could be refused/);
  assert.match(guard, /a hole or gap that \*A correction\* in \*How to ask\* of `[^`]*questions\.md` says is no rare case, recommend closing it, in the way that refuses the fewest people/);
  assert.match(guard, /Otherwise recommend leaving access as it is/);
  assert.match(guard, /Refusing only malformed or hostile input is not such a barrier/);
  assert.match(guard, /access rule that the user or the project already states is applied/);
  assert.match(skillText('intermission'), /decides which findings become criteria or a decision of the user/);
});

test('a record completed or changed by a later one points to it', () => {
  const requirements = readFileSync(join(ROOT, '..', '..', 'docs', 'fredo', 'ultramarine-pipeline', 'requirements.md'), 'utf8').split(/\r?\n/);
  for (const [from, to] of [['Q54', 'Q64'], ['Q56', 'Q65'], ['Q61', 'Q67'], ['Q63', 'Q68'], ['Q64', 'Q66'], ['Q65', 'Q67'], ['Q35', 'Q69'], ['Q67', 'Q71'], ['Q67', 'Q79'], ['Q70', 'Q72'], ['Q71', 'Q75'], ['Q4', 'Q74']]) {
    assert.match(requirements.find((line) => line.startsWith(`- ${from} `)) ?? '', new RegExp(`na ${to}(?: e na Q\\d+)*$`));
    assert.ok(requirements.some((line) => line.startsWith(`- ${to} `)), to);
  }
});

test('each finding of a review says where it is and how to see it', () => {
  const review = patrolOf().split('\n').find((line) => line.startsWith('- **Review**:')) ?? '';
  assert.match(review, /Each finding, in both groups, names its place/);
  assert.match(review, /file and function or line/);
  assert.match(review, /something missing[^.\n]*where it should be/);
  assert.match(review, /the input or steps[^.\n]*what happens and what should/);
});

test('a correction keeps what was asked before it, and still closes a real hole', () => {
  const how = section(questionsText, '## How to ask');
  assert.match(how, /would cost something the user asked for, recommend what keeps both in every case the project's documents and code allow/);
  assert.match(how, /leave open only the rare case, and say what would have to happen for it and the harm it would do/);
  assert.match(how, /Never give up the ordinary case for one that someone would have to build on purpose, nor narrow a format the project says is free/);
  assert.match(how, /only another system or team can close is told, and built only if the user asks/);
  assert.match(how, /reaches data, money or actions that are not theirs, or a gap that in ordinary use leaves money wrong or loses data, is no rare case: recommend closing it, in the way that costs the least of what was asked/);
  assert.match(how, /if the user still chooses to close the rest, build it/);
  assert.match(how, /A recommendation never drops information/);
  assert.match(questionsText, /beside it: the plan closes it, keeping what was asked, as \*A correction\* above says/);
});

test('the plan and the Patrol correct by the same rule as a recommendation', () => {
  assert.match(section(skillText('plan'), '## Gaps the change opens'), /the plan closes the gap, keeping what was asked \(\*How to ask\* of `[^`]*questions\.md`\), with a criterion that proves it\. One left open, or closed at the cost of something asked, is a `Decision: \(new\)`, with its consequence and what closing costs/);
  assert.match(patrolOf(), /A fix you recommend or make keeps what was asked before it, as \*A correction\* in \*How to ask\* of `[^`]*questions\.md` says: read it first/);
});

test('a fact the result depends on is asked again at the sign-off, and what is delivered works without it', () => {
  const entries = section(questionsText, '### How it enters the Mission file');
  const rule = entries.split('\n').find((line) => line.startsWith('- **Fact still missing that the result depends on**')) ?? '';
  assert.match(rule, /not answered, answered only in part or never asked, without which the result is wrong or does not work in ordinary use: `Unanswered: \(ask again\)` under Assumptions/);
  assert.match(rule, /Every sign-off request asks for exactly what is missing, which is not a round, until the user answers, "I do not know" included, or signs without answering: then the marker stays, and it is not asked again/);
  assert.match(rule, /The request says the value you will use otherwise, which respects what they did answer, and what goes wrong if it is another/);
  assert.match(rule, /Build with that value: never leave it for someone to set before the first use\. The delivery says it again/);
  assert.match(entries, /^  - Only a secret, or a value that points to a real account, person, e-mail or web address and that nothing you read gives, gets no value; being unsure of any other value is not this case/m);
  assert.match(entries, /Say then what will not work until it is set, keep the rest working, and never ask for the secret itself/);
  assert.match(entries, /^- \*\*Fact not answered\*\*, when the next line does not apply/m);
  assert.match(entries, /`Unanswered: \(new\)` for a fact the result does not depend on/);
  assert.match(entries, /^- \*\*Fact answered with "I do not know"\*\*[^\n]*If the result depends on it, build with that value, as the line on `\(ask again\)` says/m);
  const plan = skillText('plan');
  assert.match(plan, /^1\. At the top, [^\n]*each `\(ask again\)` as a direct question/m);
  assert.match(plan, /Set apart, unless named above, each `Decision:`, which the user decides by signing, each `Unanswered:`, still open/);
  assert.match(plan, /^5\. Ask the \*\*name\*\* of who approves/m);
  assert.match(plan, /^- \*\*A change\*\*, a fact's value included, or one you made after showing the plan: edit it, show what changed and ask again/m);
  assert.match(section(skillText('finish'), '## Report'), /each fact the result depends on that is still `\(ask again\)` or got "I do not know", with the value used, or what does not work until it is set, and where to change it/);
});

test('the sign-off request shows what the Mission will not do', () => {
  const not = section(questionsText, '### What the Mission will not do');
  assert.match(not, /each item the file puts out of scope/);
  assert.match(not, /needs a restart or a manual step to change/);
  assert.match(not, /leaves no record/);
  assert.match(not, /who or what is turned away: name each field, file or value that does it when missing or wrong, and what then happens to who depends on it/);
  assert.match(not, /names with the same effect may share one/);
  assert.match(not, /When the user corrects one for a reason that would hold for others, the next request names those others and asks whether they change too/);
  assert.match(not, /never softened, reduced to a technical term or left only in the file/);
  assert.match(not, /also in a small Mission/);
  assert.match(not, /Each is also in the file: under \*Out of scope\*, or under Assumptions where the Mission leaves that section empty/);
  assert.match(not, /nobody was asked about and that would change the result is a `Decision: \(new\)`/);
  assert.match(not, /Leave out what the request itself excluded and what nobody would expect/);
  assert.match(skillText('plan'), /^2\. [^\n]*\*What the Mission will not do\* of `[^`]*questions\.md`/m);
});

test('what cannot be done here is told once and does not hold the sign-off', () => {
  const rule = section(questionsText, '### What cannot be done here');
  assert.match(rule, /^What no work in this project can do, whatever it costs, is explained once, with the reason, what stays uncovered and who could cover it, and written under Assumptions; each later sign-off request names it in one line/m);
  const bullet = (start) => rule.split('\n').find((line) => line.startsWith(`- **${start}`)) ?? '';
  const again = bullet('Asked for again');
  assert.match(again, /also as "approved, as long as it does that"/);
  assert.match(again, /the plan does not change for it: add no part for it, read no new rule into the words/);
  assert.match(rule, /If a part built here would help another system cover it, offer that part in the same explanation, with its cost, and build it only if the user picks it/);
  assert.match(again, /Ask one question, once: go on without it, with the part you offered, if any, or stop\?/);
  assert.match(bullet('Another change in the same answer'), /follows \*A change\* of `ultramarine:plan`/);
  assert.match(bullet('Approved with the name'), /^[^\n]*after that question[^\n]*signs the plan, even if it asks for it again, unless it also changes something else/);
  assert.match(bullet('Approval that depends on it'), /after that question[^\n]*no approval: set the Mission `stopped`, with the reason in the Log/);
  assert.match(bullet('Only asked for again'), /after that question[^\n]*do not ask it again: say that the work waits for the name or for a stop/);
  assert.match(rule, /`authorizes:` names it, and the delivery says it again/);
  // The rule for outside a Mission points here instead of saying something else.
  assert.match(section(questionsText, '## How to ask'), /What only another system or team can close is told, and built only if the user asks; inside a Mission, as \*What cannot be done here\* says/);
  assert.match(skillText('plan'), /^- \*\*A change\*\*[^\n]*show what changed and ask again; \*What cannot be done here\* of `questions\.md` is another case/m);
  assert.match(section(skillText('finish'), '## Report'), /each thing told to the user as \*What cannot be done here\* of `[^`]*questions\.md`/);
});

test('a new sign-off for a Mission with code says first that the code exists', () => {
  assert.match(skillText('plan'), /ask for a new one; say first any code already written, and write no more before the answer/);
});

test('the number the user gave is the requirement, and a margin of its own is only a warning', () => {
  const performance = skillText('plan').split('\n').find((line) => line.startsWith('- **Performance**')) ?? '';
  assert.match(performance, /a criterion with that number, no tighter,/);
  const result = section(skillText('execute'), '## Result');
  assert.match(result, /A tighter margin of your own, or a number nobody gave, fails no test, leaves no criterion `partial` and stops nothing: report what was measured beside it/);
});

test('closing a hole does not stop what is in use while another way closes it', () => {
  const how = section(questionsText, '## How to ask');
  assert.match(how, /For a hole through which someone reaches what is not theirs, a way that stops what people or another system use today, or breaks a written contract they follow, is recommended only when no other way closes it/);
  assert.match(how, /that also counts one outside this project that cannot be checked from here/);
  assert.match(how, /who must do it, how to check it, and what anyone can do until then: all three with the recommendation, under Assumptions and again in the delivery/);
  assert.match(section(skillText('finish'), '## Report'), /each hole left for someone outside this project to close, with who must do it, how to check it and what anyone can do until then, as Assumptions says/);
  assert.match(skillText('security-guard'), /in the way that refuses the fewest people, and, when someone reaches what is not theirs, never one that stops what is in use while another closes it/);
});

test('a gap is closed whole in one round, and the rare case left is told, not asked', () => {
  const review = section(skillText('execute'), '## Review once');
  assert.match(review, /each in every form its input can take, by the simplest rule that covers them all, not only the examples given/);
  assert.match(review, /asking whether it is solved and, if not, which input still breaks it, whether ordinary use brings that input, what harm it does, and who gets data, money or access that is not theirs, a reader of a log included/);
  assert.match(review, /no second round of your own/);
  assert.match(review, /only an input someone would have to build on purpose still breaks it, and that nobody gets data, money or access that is not theirs, it is no blocker: log that answer, mark the criterion `partial`, with the input and the harm in its evidence, and go on/);
  assert.match(section(skillText('finish'), '## Close'), /one left `partial` as a rare case by `ultramarine:execute`'s \*Review once\* is told, never asked/);
});

test('the reviewer knows the number the user gave, and a tighter one is no blocker', () => {
  assert.match(section(skillText('execute'), '## Review once'), /^- for a criterion of size, time or rate, the number the user gave, or that nobody gave one$/m);
  const reviewer = agents.find(({ name }) => name === 'reviewer').text;
  assert.match(reviewer, /You receive a diff, the criteria, the number the user gave for each one of size, time or rate, and the decisions already accepted/);
  assert.match(reviewer, /Missing only a number tighter than the user's, or one that nobody gave, is a NOTE, also when the criterion or its test has it/);
});

test('what the user asks for and already signed is corrected without a new sign-off', () => {
  const execute = skillText('execute');
  const again = section(execute, '## Correction the user asks for');
  assert.match(again, /after a stop or the delivery/);
  assert.match(again, /what a signed criterion already promises/);
  assert.match(again, /no new sign-off/);
  assert.match(again, /[Ll]eave everything above the marker as it is/);
  assert.match(again, /mission\.mjs" correction "<file>" <<'EOF'\n<who asked, and for what>\nEOF/);
  assert.match(again, /one round, as in \*Review once\*/);
  assert.match(again, /to the reviewer that raised it or, if none did, to `ultramarine:reviewer`, and to `ultramarine:security-reviewer` when the fix touches what calls for it/);
  assert.match(again, /do the correction first/);
  assert.match(again, /goes to `ultramarine:plan` or, if the Mission is `done`, to a new one by `ultramarine:start`/);
  assert.match(again, /already told as \*What cannot be done here\*[^\n]*say it again in one line and ask nothing/);
  // Nothing before that section sends the user back to the plan, and whoever resumes sees the correction.
  const gateStep = section(execute, '## Sign-off and branch');
  assert.match(gateStep, /If only the state fails and the user asks for what a signed criterion already promises, go to \*Correction the user asks for\*/);
  assert.match(gateStep, /count only if they come after the last `sign-off:` or `correction asked:` line\. After a `correction asked:` line, the work is that correction: it is done when its fix and the review of that fix are logged/);
  assert.match(section(execute, '## When to stop'), /the ways on: \*Correction the user asks for\*; `ultramarine:plan` and a new sign-off; or, for a blocker, a person who gives their name accepts it/);
  const finish = skillText('finish');
  assert.match(finish, /read the Log after its last `sign-off:` or `correction asked:` line/);
  assert.match(finish, /- \*\*`executing`\*\*: go on if all tasks are done, the reviews are logged, the correction asked for, if any, included/);
  assert.match(finish, /- \*\*`stopped`\*\*:[^\n]*the ways on of \*When to stop\* in `ultramarine:execute`/);
  assert.match(finish, /If it failed, mark the criterion `failed`, commit and ask whether to correct it: `ultramarine:execute`, \*Correction the user asks for\*/);
  assert.match(finish, /asks for what a signed criterion already promises\*\*: invoke `ultramarine:execute`, \*Correction the user asks for\*/);
  assert.match(finish, /ask first: accept it, or correct it \(`ultramarine:execute`, \*Correction the user asks for\*\)\?/);
  const start = skillText('start');
  assert.match(start, /^- `stopped`:[^\n]*the ways on of \*When to stop\* in `ultramarine:execute`/m);
  assert.match(start, /^- \*\*Something a delivered Mission already promised\*\*[^\n]*`ultramarine:execute`, \*Correction the user asks for\*/m);
});

test('a protection is taken out to see its test fail, before the task is committed', () => {
  const tasks = section(skillText('execute'), '## Tasks');
  const step = tasks.split('\n').find((line) => line.includes('take the protection out')) ?? '';
  assert.match(step, /what must never happen, a lock or an order, or what a log or message says/);
  assert.match(step, /see its test fail/);
  // The task is not committed yet: git would throw the work away with the protection.
  assert.match(step, /put it back by hand, never with git/);
  assert.match(step, /\(in `chapter` mode, wait until no marine works\)/);
  assert.match(step, /If it still passes, correct the test/);
  assert.ok(tasks.indexOf('take the protection out') < tasks.indexOf('Commit only the files of that task'), 'before the commit');
  assert.match(tasks, /Log it, with what the check printed and which test failed without which protection/);
});

test('a run that proves several criteria is written once, and each row still names its test', () => {
  assert.match(section(readRef('references/mission-template.md'), '## Result'), /A run that proves several criteria is written once, here, as `E1: <command, commit, what it printed>`; each row cites it and names its own test/);
  assert.match(section(skillText('execute'), '## Result'), /a run that proves several is written once, as `[^`]*mission-template\.md` shows/);
  // The PR body copies the results, so it needs what they cite.
  assert.match(skillText('finish'), /<criteria and results, with each `E1` line they cite>/);
});

test('a large Mission is offered a division once, and the name alone keeps it whole', () => {
  const rule = section(questionsText, '### Dividing a large Mission');
  assert.match(rule, /more than 8 tasks or more than 15 criteria/);
  assert.match(rule, /offers, once,/);
  assert.match(rule, /which criteria and tasks each part takes, which depends on which/);
  assert.match(rule, /more sign-offs, PRs and reviews/);
  assert.match(rule, /only work together[^.\n]*recommend keeping it whole/);
  assert.match(rule, /The name alone signs it whole/);
  assert.match(rule, /own draft Mission file[^.\n]*criteria, tasks and decisions/);
  assert.match(rule, /ask for the sign-off of the first again/);
  assert.match(skillText('plan'), /^2\. [^\n]*questions\.md` and its \*Dividing a large Mission\*/m);
  assert.match(rule, /Before that request, write under Assumptions that the division was offered: a Mission with that line is not offered it again/);
  assert.match(rule, /under Assumptions, the part it depends on/);
  assert.match(rule, /The parts are Missions, not a Campaign: write no index/);
  assert.match(rule, /signs it whole, in the mode recommended for the whole/);
});
