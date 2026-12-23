// What a run left on disk: its newest tree, its documents and code, and the tests that score it.
import { execFile, execFileSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { stopAfter } from './in-time.mjs';

const DOCUMENT = /\.(md|markdown|txt)$/i;
// Not a document, nor what tools keep in folders and files that start with a dot.
export const isCode = (file) => !DOCUMENT.test(file) && !/(^|[\\/])(\.|node_modules[\\/])/.test(file);

export const git = (dir, ...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();
const list = (dir, ...args) => git(dir, ...args, '-z').split('\0').filter(Boolean);
const within = (path, folder) => { const rest = relative(resolve(folder), resolve(path)); return rest !== '' && !rest.startsWith('..') && !/^[A-Za-z]:/.test(rest); };

// The main directory, the worktrees and the branches that no directory has checked out.
export function trees(dir) {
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
export async function scoreTree(tree, caseDir, caseInfo) {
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
