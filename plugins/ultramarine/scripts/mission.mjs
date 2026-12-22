// Rules of the Mission file: approval, execution gate, closing and lessons.
import { createHash } from 'node:crypto';
import { readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const MARKER = /^<!-- ultramarine:approved-above -->[ \t]*\r?$/gm;
const MODES = ['individual', 'chapter'];
const OPEN_STATES = ['approved', 'executing'];
const STATUSES = ['resolved', 'partial', 'failed', 'resolvido', 'parcial', 'falhou'];
const MAX_LESSONS = 30;

export function parse(text) {
  const front = text.match(FRONTMATTER);
  const meta = {};
  for (const line of front?.[1].split(/\r?\n/) ?? []) {
    const pair = line.match(/^([\w-]+):(.*)$/);
    if (pair) meta[pair[1]] = pair[2].trim();
  }
  const body = text.slice(front?.[0].length ?? 0);
  const [approved, ...below] = body.split(MARKER);
  return { meta, approved, rest: below.join('') };
}

export function planHash(text) {
  const plan = parse(text).approved.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trimEnd();
  return createHash('sha256').update(plan).digest('hex').slice(0, 12);
}

function structureErrors(text) {
  const errors = [];
  if (!FRONTMATTER.test(text)) errors.push('missing frontmatter block');
  if (text.match(MARKER)?.length !== 1) errors.push('expected exactly one <!-- ultramarine:approved-above --> marker line');
  return errors;
}

export function approve(text, { name, mode, authorizes, date }) {
  const broken = structureErrors(text);
  if (broken.length) throw new Error(broken.join('; '));
  if (!MODES.includes(mode)) throw new Error(`mode must be one of: ${MODES.join(', ')}`);
  const values = { approved_by: name, approved_at: date, authorizes, mode, approved_plan: planHash(text), state: 'approved' };
  for (const [key, value] of Object.entries(values)) {
    if (!value?.trim()) throw new Error(`${key} is required`);
    if (/[\r\n\u2028\u2029]/.test(value)) throw new Error(`${key} must be a single line`);
  }

  const [front, block] = text.match(FRONTMATTER);
  const eol = front.includes('\r\n') ? '\r\n' : '\n';
  const kept = block.split(/\r?\n/).filter((line) => !Object.hasOwn(values, line.split(':')[0]));
  const lines = [...kept, ...Object.entries(values).map(([key, value]) => `${key}: ${value.trim()}`)];
  // The Log is the last section. Execution counts failures and reviews only after the last of these lines.
  const signOff = `- ${date.trim()} sign-off: ${name.trim()}, ${mode}${eol}`;
  const body = text.slice(front.length);
  return ['---', ...lines, '---', ''].join(eol) + body + (body.endsWith('\n') ? '' : eol) + signOff;
}

export function gate(text) {
  const errors = structureErrors(text);
  if (errors.length) return errors;
  const { meta } = parse(text);
  for (const key of ['approved_by', 'approved_at', 'authorizes', 'approved_plan'])
    if (!meta[key]) errors.push(`${key} is empty: the mission is not approved`);
  if (!MODES.includes(meta.mode)) errors.push(`mode must be one of: ${MODES.join(', ')}`);
  if (!OPEN_STATES.includes(meta.state)) errors.push(`state "${meta.state ?? ''}" does not allow execution`);
  if (meta.approved_plan && meta.approved_plan !== planHash(text))
    errors.push('the plan changed after approval: approve it again');
  return errors;
}

// Cells of every table row whose first cell is an ID such as C1 or L1.
function rows(text, prefix) {
  const id = new RegExp(`^${prefix}\\d+$`);
  return text.split(/\r?\n/)
    .map((line) => line.trim().split(/(?<!\\)\|/).slice(1).map((cell) => cell.trim()))
    .filter((cells) => id.test(cells[0]));
}

export function closeCheck(text) {
  const errors = structureErrors(text);
  if (errors.length) return errors;
  const { approved, rest } = parse(text);
  const declared = new Set(rows(approved, 'C').map(([id]) => id));
  if (!declared.size) return ['no criteria declared above the marker'];
  // The last row of an ID wins.
  const results = new Map(rows(rest, 'C').map(([id, status, evidence]) => [id, { status, evidence }]));
  return [...declared].filter((id) => {
    const result = results.get(id);
    return !STATUSES.includes(result?.status?.toLowerCase()) || !result.evidence;
  });
}

// Row: | ID | trigger | action | evidence | date | occurrences |
export function lessonsCheck(text) {
  const lessons = rows(text, 'L');
  const errors = lessons.filter((cells) => !cells[3]).map(([id]) => `${id} has no evidence`);
  if (lessons.length > MAX_LESSONS) errors.push(`${lessons.length} lessons: the limit is ${MAX_LESSONS}`);
  const proposals = lessons.filter((cells) => Number(cells[5]) >= 2).map(([id]) => id);
  return { errors, proposals };
}

function today() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

function main(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { name: { type: 'string' }, mode: { type: 'string' }, authorizes: { type: 'string' } },
  });
  const [command, file] = positionals;
  if (!['approve', 'gate', 'close', 'lessons'].includes(command) || !file)
    throw new Error('usage: mission.mjs approve <file> --name <n> --mode individual|chapter --authorizes <text> | gate|close|lessons <file>');
  const text = readFileSync(file, 'utf8');
  if (command === 'approve') {
    writeFileSync(file, approve(text, { ...values, date: today() }));
    return [];
  }
  if (command === 'gate') return gate(text);
  if (command === 'close') return closeCheck(text);
  const { errors, proposals } = lessonsCheck(text);
  for (const id of proposals) console.log(`proposal: ${id}`);
  return errors;
}

if (process.argv[1] && pathToFileURL(realpathSync(process.argv[1])).href === import.meta.url) {
  try {
    const errors = main(process.argv.slice(2));
    for (const error of errors) console.log(error);
    process.exitCode = errors.length ? 1 : 0;
  } catch (error) {
    console.log(error.message);
    process.exitCode = 1;
  }
}
