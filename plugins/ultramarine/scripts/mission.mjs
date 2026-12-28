// Rules of the Mission file: approval, execution gate, closing and lessons. Also finds the open Missions.
import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, realpathSync, writeFileSync } from 'node:fs';
import { basename, join } from 'node:path';
import { text as readAll } from 'node:stream/consumers';
import { pathToFileURL } from 'node:url';
import { parseArgs } from 'node:util';

const FRONTMATTER = /^\uFEFF?---\r?\n([\s\S]*?)\r?\n---[ \t]*(?:\r?\n|$)/;
const MARKER = /^<!-- ultramarine:approved-above -->[ \t]*\r?$/gm;
const MODES = ['individual', 'chapter'];
const OPEN_STATES = ['approved', 'executing'];
const STATUSES = ['resolved', 'partial', 'failed', 'resolvido', 'parcial', 'falhou'];
const MAX_LESSONS = 30;
const MISSIONS = 'docs/ultramarine/missions';
const UNFINISHED = ['draft', 'approved', 'executing', 'stopped'];
const CLOSED = ['done', 'partial'];
const STATES = [...UNFINISHED, ...CLOSED];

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

// Covers what the person signed: the plan and what they authorized.
export function planHash(text, authorizes = parse(text).meta.authorizes ?? '') {
  const plan = parse(text).approved.replace(/\r\n/g, '\n').replace(/[ \t]+$/gm, '').trimEnd();
  return createHash('sha256').update(`${plan}\nauthorizes: ${authorizes.trim()}`).digest('hex').slice(0, 12);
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
  const criteria = rows(parse(text).approved.split(/^## Assumptions/m)[0], 'C');
  if (!criteria.length || criteria.some(([, criterion, proof]) => !criterion || !proof))
    throw new Error('fill in the criteria first: each one needs a text and how it will be proven');
  const values = { approved_by: name, approved_at: date, authorizes, mode, approved_plan: planHash(text, authorizes), state: 'approved' };
  for (const [key, value] of Object.entries(values)) {
    if (!value?.trim()) throw new Error(`${key} is required`);
    if (/[\r\n\u2028\u2029]/.test(value)) throw new Error(`${key} must be a single line`);
  }

  const [front, block] = text.match(FRONTMATTER);
  const eol = front.includes('\r\n') ? '\r\n' : '\n';
  const kept = block.split(/\r?\n/).filter((line) => !Object.hasOwn(values, line.split(':')[0]));
  const lines = [...kept, ...Object.entries(values).map(([key, value]) => `${key}: ${value.trim()}`)];
  // Execution counts failures and reviews only after the last of these lines.
  return append(['---', ...lines, '---', ''].join(eol) + text.slice(front.length), `${date.trim()} sign-off: ${name.trim()}, ${mode}`);
}

// The Log is the last section, so a new entry is always the last line of the file.
function append(text, entry) {
  const eol = text.match(FRONTMATTER)[0].includes('\r\n') ? '\r\n' : '\n';
  return `${text}${text.endsWith('\n') ? '' : eol}- ${entry}${eol}`;
}

function addEntry(text, { entry, date }, label = '') {
  const broken = structureErrors(text);
  if (broken.length) throw new Error(broken.join('; '));
  const line = (entry ?? '').replace(/\s*[\r\n\u2028\u2029]\s*/g, ' ').trim();
  if (!line) throw new Error('the text of the entry is required');
  const forged = line.match(/^[^\p{L}\p{N}]*(?:\d{4}-\d{2}-\d{2}[^\p{L}\p{N}]*)?(sign-off|correction asked)[^\p{L}\p{N}]*:/iu)?.[1].toLowerCase();
  if (forged) throw new Error(forged === 'sign-off' ? 'only `approve` records a sign-off' : 'only `correction` records who asked for one');
  return append(text, `${date} ${label}${line}`);
}

export const log = (text, given) => addEntry(text, given);

// Rewrites only the `state:` line of the frontmatter, keeping its line ending. It never stands in for a sign-off:
// `approved` comes only from `approve`, `executing` only follows it, and `done` or `partial` only follow execution:
// from `executing`, from `stopped` (a person accepted the remaining blocker) or from a closed state (a pending check came back).
export function setState(text, state) {
  if (!STATES.includes(state)) throw new Error(`unknown state "${state ?? ''}": use ${STATES.join(', ')}`);
  if (state === 'approved') throw new Error('only `approve` sets the state approved, after the sign-off');
  const broken = structureErrors(text);
  if (broken.length) throw new Error(broken.join('; '));
  const front = text.match(FRONTMATTER)[0];
  if (!/^state:/m.test(front)) throw new Error('no state line in the frontmatter');
  const current = parse(text).meta.state;
  if (state === 'executing' && !OPEN_STATES.includes(current))
    throw new Error(`state "${current}" cannot become executing: it needs a new sign-off (ultramarine:plan)`);
  if (CLOSED.includes(state) && !['executing', 'stopped', ...CLOSED].includes(current))
    throw new Error(`state "${current}" cannot become ${state}: only a Mission that went through execution closes`);
  return front.replace(/^state:.*?(\r?)$/m, `state: ${state}$1`) + text.slice(front.length);
}

// What the user asks for after a stop or the delivery, and a signed criterion already promises. It is the only way back to `executing` without a new
// sign-off: what was signed must be unchanged, and the Log keeps who asked. Execution counts reviews and rounds after this line too.
export function correction(text, entry) {
  const { state } = parse(text).meta;
  if (!['stopped', ...CLOSED].includes(state)) throw new Error(`state "${state ?? ''}": only a Mission that stopped or closed takes a correction`);
  const back = text.replace(/^state:.*?(\r?)$/m, 'state: executing$1');
  const errors = gate(back);
  if (errors.length) throw new Error(`it needs a new sign-off (ultramarine:plan): ${errors.join('; ')}`);
  return addEntry(back, entry, 'correction asked: ');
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
    errors.push('the plan or `authorizes` changed after approval: approve it again');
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
  // The last row of an ID wins. The Log may quote a table, so it does not count.
  const results = new Map(rows(rest.split(/^## Log\s*$/m)[0], 'C').map(([id, status, evidence]) => [id, { status, evidence }]));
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

// One line per open Mission: state, branch or "working tree", path from the root of the repository, title.
// With `all`, closed ones too, and a fifth column if the final file is `uncommitted` or `not pushed`.
export function listMissions(cwd, all = false) {
  let root = cwd;
  const git = (...args) => execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe', env: { ...process.env, LC_ALL: 'C' } });
  try {
    root = git('rev-parse', '--show-toplevel').trim();
  } catch (error) {
    if (/not a git repository/i.test(error.stderr ?? '')) return [];
    throw error;
  }

  const folder = join(root, MISSIONS);
  const here = new Set((existsSync(folder) ? readdirSync(folder) : []).map((name) => `${MISSIONS}/${name}`));
  const copies = git('for-each-ref', '--format=%(HEAD)%(refname:lstrip=2)', 'refs/heads').split('\n').filter(Boolean).flatMap((line) => {
    const branch = line.slice(1);
    return git('ls-tree', '-z', `refs/heads/${branch}`, `${MISSIONS}/`).split('\0').filter(Boolean).map((entry) => {
      const [, blob, path] = entry.match(/^\d+ \w+ (\w+)\t([\s\S]+)$/);
      return { branch, current: line[0] === '*', blob, path };
    });
  });
  const newest = (path, among) => {
    if (among.length < 2) return among[0];
    const commit = git('log', '-1', '--topo-order', '--diff-filter=d', '--format=%H', ...among.map(({ branch }) => `refs/heads/${branch}`), '--', path).trim();
    const blob = git('rev-parse', `${commit}:${path}`).trim();
    return among.find((copy) => copy.blob === blob) ?? among[0];
  };

  const paths = [...new Set([...here, ...copies.map(({ path }) => path)])].filter((path) => path.endsWith('.md')).sort();
  return paths.flatMap((path) => {
    const found = copies.filter((copy) => copy.path === path);
    // The Mission branch ends with the slug. `feat/JIRA-12-reports` may be the one of `reports`, but so may
    // `monthly-reports`: a name that is not exact counts only if it is checked out or there is no copy here.
    const slug = basename(path, '.md').replace(/^\d{4}-\d{2}-\d{2}-/, '');
    const ending = found.filter(({ branch }) => branch.endsWith(slug) && /^$|[/_-]$/.test(branch.slice(0, -slug.length)));
    const exact = ending.filter(({ branch }) => branch.split('/').pop() === slug);
    const own = exact.length ? newest(path, exact)
      : here.has(path) ? ending.find(({ current }) => current) : newest(path, ending);
    const copy = own ?? (here.has(path) ? undefined : newest(path, found));
    const fromDisk = here.has(path) && (!copy || copy.current);
    const { meta, approved } = parse(fromDisk ? readFileSync(join(root, path), 'utf8') : git('show', copy.blob));
    const closed = CLOSED.includes(meta.state);
    if (!UNFINISHED.includes(meta.state) && !(all && closed)) return [];
    const title = approved.match(/^# +(.+)$/m)?.[1].replace(/\s+/g, ' ').trim() ?? '';
    const line = [meta.state, copy?.branch ?? 'working tree', path, title];
    if (closed) {
      const blob = fromDisk ? git('hash-object', '--', path).trim() : copy.blob;
      // Every version of the file that a remote branch has had, so that a squash merge also counts.
      if (fromDisk && !git('ls-tree', '--full-tree', 'HEAD', '--', path).includes(blob)) line.push('uncommitted');
      else if (git('remote').trim() && !git('log', '--remotes', '-m', '--format=', '--raw', '--no-abbrev', '--', path).includes(blob)) line.push('not pushed');
    }
    return [line.join('\t')];
  });
}

// Missions live at the root of the repository. From a subfolder, an empty list or a missing file would mislead.
function subfolderError() {
  const { status, stdout } = spawnSync('git', ['rev-parse', '--show-prefix', '--show-toplevel'], { encoding: 'utf8' });
  const [prefix, root] = status === 0 ? stdout.split('\n') : [];
  return prefix ? [`run from the root of the repository: ${root}`, 'This says nothing about which Missions exist. Go to that folder, run this again there, and read and write docs/ultramarine there.'] : [];
}

function today() {
  const now = new Date();
  const two = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

// Free text never goes through a shell argument, where an apostrophe or a backtick could cut or run it.
async function input() {
  const { stdin } = process;
  const timer = setTimeout(() => stdin.destroy(new Error('nothing arrived on standard input')), 3000);
  try {
    const given = stdin.isTTY ? '' : await readAll(stdin);
    if (!given.trim()) throw new Error('the text must come on standard input');
    return given;
  } finally {
    clearTimeout(timer);
  }
}

// One `key: value` per line.
function signOffFields(given) {
  const fields = {};
  for (const line of given.split(/\r?\n/).filter((line) => line.trim())) {
    const [, key, value] = line.match(/^(name|mode|authorizes):(.*)$/) ?? [];
    if (!key || Object.hasOwn(fields, key)) throw new Error(`expected one line each of name:, mode: and authorizes:, got: ${line}`);
    fields[key] = value.trim();
  }
  return fields;
}

async function main(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: { all: { type: 'boolean' } },
  });
  const [command, file, ...extra] = positionals;
  const misplaced = subfolderError();
  if (misplaced.length) return misplaced;
  if (command === 'list') {
    for (const line of listMissions(process.cwd(), values.all)) console.log(line);
    return [];
  }
  if (!['approve', 'gate', 'close', 'lessons', 'log', 'correction', 'state'].includes(command) || !file || extra.length > (command === 'state' ? 1 : 0))
    throw new Error(`usage: mission.mjs approve <file> (name:, mode: and authorizes: lines on standard input) | log|correction <file> (text on standard input) | state <file> <${STATES.filter((state) => state !== 'approved').join('|')}> | gate|close|lessons <file> | list [--all]`);
  const text = readFileSync(file, 'utf8');
  if (command === 'approve') {
    writeFileSync(file, approve(text, { ...signOffFields(await input()), date: today() }));
    return [];
  }
  if (command === 'log' || command === 'correction') {
    writeFileSync(file, (command === 'log' ? log : correction)(text, { entry: await input(), date: today() }));
    return [];
  }
  if (command === 'state') {
    writeFileSync(file, setState(text, extra[0]));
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
    const errors = await main(process.argv.slice(2));
    for (const error of errors) console.log(error);
    process.exitCode = errors.length ? 1 : 0;
  } catch (error) {
    console.log(error.message);
    process.exitCode = 1;
  }
}
