import test from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, planHash, approve, gate, closeCheck, correction, lessonsCheck, listMissions, log, setState } from '../plugins/ultramarine/scripts/mission.mjs';

const path = (rel) => fileURLToPath(new URL(rel, import.meta.url));
const SCRIPT = path('../plugins/ultramarine/scripts/mission.mjs');
const TEMPLATE = readFileSync(path('../plugins/ultramarine/references/mission-template.md'), 'utf8').replace(/\r\n/g, '\n');
const MISSION = TEMPLATE.replace('| C1 | | |', '| C1 | login works | npm test |\n| C2 | errors are shown | manual check |');
const OK = { name: 'Test Person', mode: 'individual', authorizes: 'run the plan: tasks 1-3', date: '2026-12-22' };
const lessons = (n) => Array.from({ length: n }, (_, i) => `| L${i + 1} | trigger | action | evidence | 2026-12-22 | 1 |`).join('\n');

test('parse splits frontmatter, approved body and rest', () => {
  const { meta, approved, rest } = parse(MISSION);
  assert.equal(meta.state, 'draft');
  assert.match(approved, /## Criteria/);
  assert.doesNotMatch(approved, /state:|## Result/);
  assert.match(rest, /## Result/);
});
test('planHash is 12 hex chars and ignores trailing whitespace', () => {
  assert.match(planHash(MISSION), /^[0-9a-f]{12}$/);
  assert.equal(planHash(MISSION.replace('## Criteria', '## Criteria   ')), planHash(MISSION));
});
test('gate blocks a mission without approval', () => assert.match(gate(MISSION).join(), /approved_by/));
test('gate accepts an approved mission', () => assert.deepEqual(gate(approve(MISSION, OK)), []));
test('the route survives the approval and can change without cancelling it', () => {
  const direct = approve(MISSION.replace('route:', 'route: direct'), OK);
  assert.equal(parse(direct).meta.route, 'direct');
  assert.deepEqual(gate(direct.replace('route: direct', 'route: full')), []);
});
test('gate blocks a plan edited after approval', () =>
  assert.match(gate(approve(MISSION, OK).replace('C2', 'C9')).join(), /changed after approval/));
test('gate blocks a change in what the sign-off authorizes', () =>
  assert.match(gate(approve(MISSION, OK).replace('tasks 1-3', 'tasks 1-3, push and PR')).join(), /changed after approval/));
test('approve refuses a Mission without complete criteria', () => {
  for (const text of [TEMPLATE, TEMPLATE.replace('| C1 | | |\n', ''), MISSION.replace('npm test', ''), MISSION.replace('errors are shown', '')])
    assert.throws(() => approve(text, OK), /criteria/);
});
test('approve reads the criteria only in their own section', () =>
  assert.deepEqual(gate(approve(MISSION.replace('## Plan', '| C1 | T1 |\n\n## Plan'), OK)), []));
test('gate blocks a state that does not allow execution', () =>
  assert.match(gate(approve(MISSION, OK).replace('state: approved', 'state: done')).join(), /state/));
test('line endings do not invalidate approval', () =>
  assert.deepEqual(gate(approve(MISSION, OK).replace(/\n/g, '\r\n')), []));
test('approve works on a CRLF file and keeps CRLF', () => {
  const out = approve(MISSION.replace(/\n/g, '\r\n'), OK);
  assert.doesNotMatch(out, /(?<!\r)\n/);
  assert.deepEqual(gate(out), []);
});
test('log entries do not invalidate approval', () =>
  assert.deepEqual(gate(approve(MISSION, OK) + '\n- route changed'), []));
test('approve logs each sign-off at the end, and the gate still passes', () => {
  const first = approve(MISSION, OK);
  assert.ok(first.endsWith('## Log\n- 2026-12-22 sign-off: Test Person, individual\n'));
  // The work log has no final line break: the new line must not join it.
  const worked = `${first}- T1: failed twice`;
  const second = approve(worked, { ...OK, name: 'Other Person', mode: 'chapter', date: '2026-12-23' });
  assert.equal(parse(second).rest, `${parse(worked).rest}\n- 2026-12-23 sign-off: Other Person, chapter\n`);
  assert.deepEqual(gate(second), []);
});
test('a new sign-off works from every state, and the rounds of questions stay in the Log', () => {
  const signed = approve(`${MISSION}- 2026-12-21 questions: round 1\n`, OK);
  for (const state of ['draft', 'approved', 'executing', 'stopped', 'partial']) {
    const again = approve(signed.replace('state: approved', `state: ${state}`), { ...OK, date: '2026-12-23' });
    assert.deepEqual(gate(again), [], state);
    assert.equal(parse(again).approved, parse(signed).approved);
    assert.match(again, /questions: round 1\n- 2026-12-22 sign-off: .*\n- 2026-12-23 sign-off: .*\n$/);
  }
});
test('approve keeps CRLF in the sign-off line of a re-approval', () => {
  const out = approve(`${approve(MISSION.replace(/\n/g, '\r\n'), OK)}- T1: failed`, OK);
  assert.doesNotMatch(out, /(?<!\r)\n/);
  assert.ok(out.endsWith('- T1: failed\r\n- 2026-12-22 sign-off: Test Person, individual\r\n'));
  assert.deepEqual(gate(out), []);
});
test('approve records the values, colons included', () => {
  const signed = approve(MISSION, OK);
  const { meta } = parse(signed);
  assert.equal(meta.approved_by, OK.name);
  assert.equal(meta.approved_at, OK.date);
  assert.equal(meta.authorizes, OK.authorizes);
  assert.equal(meta.mode, 'individual');
  assert.equal(meta.state, 'approved');
  assert.equal(meta.approved_plan, planHash(signed));
});
test('approve rejects empty name and unknown mode', () => {
  assert.throws(() => approve(MISSION, { ...OK, name: ' ' }));
  assert.throws(() => approve(MISSION, { ...OK, mode: 'legion' }));
});
test('approve rejects line breaks that would inject frontmatter', () => {
  for (const br of ['\n', '\r', '\u2028']) {
    assert.throws(() => approve(MISSION, { ...OK, name: `a${br}state: done` }), /single line/);
    assert.throws(() => approve(MISSION, { ...OK, authorizes: `a${br}---` }), /single line/);
  }
});
test('missing marker or frontmatter: approve throws, gate and close report', () => {
  const noMarker = MISSION.replace('<!-- ultramarine:approved-above -->', '');
  const noFront = MISSION.replace(/^---[\s\S]*?\n---\n/, '');
  for (const [text, expected] of [[noMarker, /marker/], [noFront, /frontmatter/]]) {
    assert.throws(() => approve(text, OK), expected);
    assert.match(gate(text).join(), expected);
    assert.match(closeCheck(text).join(), expected);
  }
});
const withResult = (rows) => MISSION.replace('## Log', `${rows}\n## Log`);
test('close lists criteria without status or evidence', () =>
  assert.deepEqual(closeCheck(withResult('| C1 | resolvido | npm test: 12 pass |\n| C2 | resolved | |')), ['C2']));
test('close does not take a row in the Log as a result', () => {
  const quoted = '| C1 | resolved | ok |\n| C2 | resolved | ok |\n';
  assert.deepEqual(closeCheck(MISSION + quoted), ['C1', 'C2']);
  assert.deepEqual(closeCheck((MISSION + quoted).replace(/\n/g, '\r\n')), ['C1', 'C2']);
});
test('close rejects unknown status and missing row, and flags no criteria', () => {
  assert.deepEqual(closeCheck(withResult('| C1 | ok | log |')), ['C1', 'C2']);
  assert.match(closeCheck(TEMPLATE.replace('| C1 | | |', '')).join(), /no criteria/);
});
test('lessons: cap of 30, evidence required, proposal at 2 occurrences', () => {
  assert.deepEqual(lessonsCheck(lessons(30)), { errors: [], proposals: [] });
  assert.match(lessonsCheck(lessons(31)).errors.join(), /30/);
  assert.deepEqual(lessonsCheck('| L1 | trigger | action | evidence | 2026-12-22 | 2 |').proposals, ['L1']);
  assert.match(lessonsCheck('| L1 | trigger | action | | 2026-12-22 | 1 |').errors.join(), /L1/);
});
test('CLI: exit codes, one error per line, approve writes the file', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-'));
  const file = join(dir, 'mission.md');
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  const sign = (input) => spawnSync(process.execPath, [SCRIPT, 'approve', file], { encoding: 'utf8', input }).status;
  try {
    writeFileSync(file, MISSION);
    const blocked = run('gate', file);
    assert.equal(blocked.status, 1);
    assert.ok(blocked.stdout.trim().split('\n').length > 1);
    assert.equal(sign(`name: ${OK.name}\r\nmode: chapter\r\nauthorizes: ${OK.authorizes}\r\n`), 0);
    assert.equal(parse(readFileSync(file, 'utf8')).meta.authorizes, OK.authorizes);
    assert.match(parse(readFileSync(file, 'utf8')).meta.approved_at, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(run('gate', file).status, 0);
    assert.equal(run('close', file).status, 1);
    const signed = readFileSync(file, 'utf8');
    for (const input of ['', 'mode: chapter\nauthorizes: x', 'name: Ana\nmode: chapter\nauthorizes: x\nand push', 'name: Ana\nname: Bia\nmode: chapter\nauthorizes: x', 'name: Ana\nmode: chapter\nauthorizes: x\nstate: done'])
      assert.equal(sign(input), 1, input);
    assert.equal(run('approve', file, '--name', 'Ana', '--mode', 'chapter', '--authorizes', 'x').status, 1);
    assert.equal(readFileSync(file, 'utf8'), signed);
    assert.equal(run('nope', file).status, 1);
    assert.equal(run('gate', join(dir, 'absent.md')).status, 1);
    writeFileSync(file, lessons(1).replace('| 1 |', '| 2 |'));
    const proposed = run('lessons', file);
    assert.equal(proposed.status, 0);
    assert.match(proposed.stdout, /L1/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// A real repository on `master` with one commit; `list` runs in it as a child process.
const DIR = 'docs/ultramarine/missions';
function withRepo(check) {
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-list-'));
  const git = (...args) => execFileSync('git', args, { cwd: dir, encoding: 'utf8', stdio: 'pipe' });
  const save = (name, state, title = name) => {
    mkdirSync(join(dir, DIR), { recursive: true });
    writeFileSync(join(dir, DIR, name), TEMPLATE.replace('state: draft', `state: ${state}`).replace('<title>', title));
  };
  const commit = () => { git('add', '-A'); git('commit', '-qm', 'x'); };
  const list = (cwd = dir, ...flags) => {
    const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, 'list', ...flags], { cwd, encoding: 'utf8' });
    assert.deepEqual([status, stderr], [0, ''], stdout);
    return stdout.split('\n').filter(Boolean).map((line) => line.split('\t'));
  };
  try {
    git('init', '-q', '-b', 'master', '.');
    for (const [key, value] of [['user.name', 't'], ['user.email', 't@example.com'], ['core.autocrlf', 'false']]) git('config', key, value);
    git('commit', '-q', '--allow-empty', '-m', 'base');
    check({ dir, git, save, commit, list });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const A = '2026-12-20-reports.md';

test('list: no repository, no Missions and a repository without commits print nothing', () => {
  withRepo(({ list }) => assert.deepEqual(list(), []));
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-list-'));
  try {
    const run = () => spawnSync(process.execPath, [SCRIPT, 'list'], { cwd: dir, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: tmpdir() } });
    assert.deepEqual([run().status, run().stdout, run().stderr], [0, '', '']);
    execFileSync('git', ['init', '-q', '.'], { cwd: dir });
    assert.deepEqual([run().status, run().stdout, run().stderr], [0, '', '']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('list: every open state in the working tree, closed ones left out', () => withRepo(({ save, list }) => {
  for (const state of ['draft', 'approved', 'executing', 'stopped', 'done', 'partial']) save(`2026-12-20-${state}.md`, state, `Missão ${state}`);
  assert.deepEqual(list(), ['approved', 'draft', 'executing', 'stopped'].map((state) => [state, 'working tree', `${DIR}/2026-12-20-${state}.md`, `Missão ${state}`]));
}));
test('list: a Mission that exists only on its branch, whose name has a slash', () => withRepo(({ git, save, commit, list }) => {
  git('checkout', '-q', '-b', 'feat/ana/reports');
  save(A, 'executing', 'Relatórios');
  commit();
  git('checkout', '-q', 'master');
  assert.deepEqual(list(), [['executing', 'feat/ana/reports', `${DIR}/${A}`, 'Relatórios']]);
}));
test('list: the copy on the Mission branch wins over a stale one, open or closed', () => withRepo(({ git, save, commit, list }) => {
  save(A, 'approved');
  commit();
  git('checkout', '-q', '-b', 'feat/reports');
  save(A, 'stopped');
  commit();
  git('checkout', '-q', 'master');
  assert.deepEqual(list().map(([state, where]) => [state, where]), [['stopped', 'feat/reports']]);
  git('checkout', '-q', 'feat/reports');
  save(A, 'done');
  commit();
  git('checkout', '-q', 'master');
  assert.deepEqual(list(), []);
}));
test('list: with the Mission branch checked out, uncommitted edits count', () => withRepo(({ git, save, commit, list }) => {
  git('checkout', '-q', '-b', 'feat/reports');
  save(A, 'executing');
  commit();
  save(A, 'stopped');
  assert.deepEqual(list().map(([state, where]) => [state, where]), [['stopped', 'feat/reports']]);
}));
test('list: another branch that holds a copy is not the Mission branch', () => withRepo(({ git, save, commit, list }) => {
  save(A, 'executing');
  commit();
  git('branch', 'feat/login');
  save(A, 'done');
  commit();
  assert.deepEqual(list(), []);
  // Outside the working tree, the copy changed last is the current one.
  git('checkout', '-q', '--orphan', 'site');
  git('rm', '-rfq', '--cached', '.');
  rmSync(join(git('rev-parse', '--show-toplevel').trim(), 'docs'), { recursive: true });
  assert.deepEqual(list(), []);
}));
test('list: the branch named exactly after the slug wins over a longer name', () => withRepo(({ git, save, commit, list }) => {
  git('checkout', '-q', '-b', 'feat/reports');
  save(A, 'executing');
  commit();
  git('checkout', '-q', '-b', 'feat/reports-pdf');
  save(A, 'approved');
  commit();
  assert.deepEqual(list().map(([state, where]) => [state, where]), [['executing', 'feat/reports']]);
}));
test('list: from a subfolder, with accents in the path and CRLF', () => withRepo(({ dir, git, commit, save, list }) => {
  const name = '2026-12-20-relatório.md';
  save(name, 'draft', 'Relatório');
  const file = join(dir, DIR, name);
  writeFileSync(file, readFileSync(file, 'utf8').replace(/\n/g, '\r\n'));
  git('checkout', '-q', '-b', 'feat/relatório');
  commit();
  git('checkout', '-q', 'master');
  mkdirSync(join(dir, 'src'));
  assert.deepEqual(listMissions(join(dir, 'src')), [['draft', 'feat/relatório', `${DIR}/${name}`, 'Relatório'].join('\t')]);
}));
test('CLI: from a subfolder every command names the root and changes nothing', () => withRepo(({ dir, git, save }) => {
  const sub = join(dir, 'apps', 'loja ç');
  mkdirSync(join(sub, DIR), { recursive: true });
  save(A, 'draft');
  // A Mission written in the subfolder by mistake must not pass either.
  const file = join(sub, DIR, A);
  writeFileSync(file, MISSION);
  const root = git('rev-parse', '--show-toplevel').trim();
  for (const args of [['list'], ['list', '--all'], ...['approve', 'gate', 'close', 'lessons', 'log'].map((command) => [command, `${DIR}/${A}`])]) {
    const { status, stdout, stderr } = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: sub, encoding: 'utf8', input: `name: Ana\nmode: chapter\nauthorizes: x` });
    assert.deepEqual([status, stderr, stdout.split('\n')[0]], [1, '', `run from the root of the repository: ${root}`], args.join(' '));
  }
  assert.equal(readFileSync(file, 'utf8'), MISSION);
}));
const states = (lines) => lines.map(([state, where]) => [state, where]);
test('list: the slug must end the branch name, after a separator', () => withRepo(({ git, save, commit, list }) => {
  git('checkout', '-q', '-b', 'feat/JIRA-12-reports');
  save(A, 'executing');
  commit();
  assert.deepEqual(states(list()), [['executing', 'feat/JIRA-12-reports']]);
  git('checkout', '-q', 'master');
  assert.deepEqual(states(list()), [['executing', 'feat/JIRA-12-reports']]);
}));
test('list: done and merged, with the old copy still on a longer name', () => withRepo(({ git, save, commit, list }) => {
  save(A, 'executing');
  commit();
  git('branch', 'feat/reports-pdf');
  save(A, 'done');
  commit();
  assert.deepEqual(list(), []);
}));
test('list: a longer name does not hide the copy of the working tree', () => withRepo(({ git, save, commit, list }) => {
  git('checkout', '-q', '-b', 'feat/reports-pdf');
  save(A, 'draft');
  commit();
  git('checkout', '-q', 'master');
  save(A, 'approved');
  assert.deepEqual(states(list()), [['approved', 'working tree']]);
}));
test('list: monthly-reports counts for reports only without an exact name and without a copy here', () => withRepo(({ git, save, commit, list }) => {
  git('checkout', '-q', '-b', 'feat/monthly-reports');
  save(A, 'draft');
  commit();
  git('checkout', '-q', 'master');
  assert.deepEqual(states(list()), [['draft', 'feat/monthly-reports']]);
  save(A, 'approved');
  assert.deepEqual(states(list()), [['approved', 'working tree']]);
  git('checkout', '-q', '-b', 'feat/reports');
  save(A, 'executing');
  commit();
  git('checkout', '-q', 'feat/monthly-reports');
  assert.deepEqual(states(list()), [['executing', 'feat/reports']]);
}));
test('list --all: closed Missions too, with what is missing in their delivery', () => withRepo(({ dir, git, save, commit, list }) => {
  const all = () => list(dir, '--all').map(([state, where, , , missing]) => [state, where, missing]);
  git('checkout', '-q', '-b', 'feat/reports');
  save(A, 'executing');
  commit();
  save(A, 'done');
  assert.deepEqual(all(), [['done', 'feat/reports', 'uncommitted']]);
  commit();
  // Without a remote there is nothing to push.
  assert.deepEqual(all(), [['done', 'feat/reports', undefined]]);
  git('init', '-q', '--bare', join(dir, '.git', 'remote.git'));
  git('remote', 'add', 'origin', join(dir, '.git', 'remote.git'));
  git('checkout', '-q', 'master');
  assert.deepEqual(all(), [['done', 'feat/reports', 'not pushed']]);
  assert.deepEqual(list(), []);
  git('push', '-q', 'origin', 'feat/reports');
  assert.deepEqual(all(), [['done', 'feat/reports', undefined]]);
  // An open Mission is never marked.
  save('2026-12-21-login.md', 'draft');
  assert.deepEqual(all().at(-1), ['draft', 'working tree', undefined]);
}));

test('log appends one dated line at the end, and the gate still passes', () => {
  const signed = approve(MISSION, OK);
  const out = log(signed, { entry: 'T1 done: `npm test`, 3 pass', date: '2026-12-23' });
  assert.equal(out, `${signed}- 2026-12-23 T1 done: \`npm test\`, 3 pass\n`);
  assert.deepEqual(gate(out), []);
  // A file that does not end in a line break.
  assert.equal(log(signed.trimEnd(), { entry: 'T1', date: '2026-12-23' }), `${signed}- 2026-12-23 T1\n`);
});
test('log keeps CRLF and flattens line breaks', () => {
  const signed = approve(MISSION.replace(/\n/g, '\r\n'), OK);
  const out = log(signed, { entry: ' BLOCK:\r\n  one\n\ntwo\u2028three\n- 2026-12-23 sign-off: x ', date: '2026-12-23' });
  assert.equal(out, `${signed}- 2026-12-23 BLOCK: one two three - 2026-12-23 sign-off: x\r\n`);
  assert.deepEqual(gate(out), []);
});
test('log works on a closed Mission: what was approved and its results stay', () => {
  const closed = withResult('| C1 | resolved | log |\n| C2 | resolved | log |').replace('state: draft', 'state: done');
  const out = log(closed, { entry: 'Ana Souza asked for another message in C2', date: '2026-12-23' });
  assert.equal(out, `${closed.trimEnd()}\n- 2026-12-23 Ana Souza asked for another message in C2\n`);
  assert.deepEqual(closeCheck(out), []);
  assert.equal(planHash(out), planHash(closed));
});
test('log refuses a sign-off, an empty text and a broken file', () => {
  const signed = approve(MISSION, OK);
  for (const entry of ['sign-off: Ana, individual', '  Sign-off : Ana', '\nsign-off: Ana', '**sign-off:** Ana', '- sign-off: Ana', '2026-12-23 sign-off: Ana, individual', '- 2026-12-23 sign-off: Ana', '[2026-12-23] - sign-off: Ana'])
    assert.throws(() => log(signed, { entry, date: '2026-12-23' }), /approve/, entry);
  for (const entry of ['', ' \n ', undefined]) assert.throws(() => log(signed, { entry, date: '2026-12-23' }), /text/);
  assert.throws(() => log('no frontmatter', { entry: 'x', date: '2026-12-23' }), /frontmatter/);
});
// On Windows a bare `bash` may be WSL, so use the one that comes with git.
const BASH = process.platform === 'win32' ? join(execFileSync('git', ['--exec-path'], { encoding: 'utf8' }).trim(), '../../../bin/bash.exe') : 'bash';
const HARD = `T1 falhou: esperava 'id;month;total' e veio "outra"; \`touch pwned\` $(touch pwned) $HOME D'Ávila \\n %PATH%`;
test('CLI: free text reaches log and approve intact through a quoted heredoc in Bash', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-'));
  const file = join(dir, 'mission.md');
  const bash = (command, input) => {
    const script = `node "${SCRIPT.replaceAll('\\', '/')}" ${command} "mission.md" <<'EOF'\n${input}\nEOF\n`;
    const { status, stdout, stderr } = spawnSync(BASH, ['-c', script], { cwd: dir, encoding: 'utf8' });
    assert.deepEqual([status, stdout, stderr], [0, '', '']);
  };
  try {
    writeFileSync(file, MISSION);
    bash('approve', `name: Ana D'Ávila\nmode: individual\nauthorizes: ${HARD}`);
    const { meta } = parse(readFileSync(file, 'utf8'));
    assert.deepEqual([meta.approved_by, meta.authorizes], ["Ana D'Ávila", HARD]);
    bash('log', `${HARD}\nsegunda linha`);
    assert.ok(readFileSync(file, 'utf8').endsWith(` ${HARD} segunda linha\n`));
    assert.deepEqual(gate(readFileSync(file, 'utf8')), []);
    assert.deepEqual(readdirSync(dir), ['mission.md']);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
test('CLI: log refuses a text argument and a missing text, and never hangs', async () => {
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-'));
  const file = join(dir, 'mission.md');
  try {
    writeFileSync(file, approve(MISSION, OK));
    const before = readFileSync(file, 'utf8');
    const run = (args, options) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8', timeout: 20_000, ...options });
    assert.equal(run(['log', file, 'text'], { input: 'text' }).status, 1);
    assert.equal(run(['log', file], { input: '' }).status, 1);
    assert.equal(run(['log', file], { stdio: ['ignore', 'pipe', 'pipe'] }).status, 1);
    // An open pipe that nobody writes to.
    const child = spawn(process.execPath, [SCRIPT, 'log', file], { timeout: 20_000 });
    let said = '';
    child.stdout.on('data', (data) => { said += data; });
    assert.equal(await new Promise((resolve) => child.on('close', resolve)), 1);
    assert.match(said, /standard input/);
    assert.equal(readFileSync(file, 'utf8'), before);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('state changes only the state line and refuses an unknown state or a missing line', () => {
  const signed = approve(MISSION, OK);
  const next = setState(signed, 'executing');
  assert.equal(next, signed.replace('state: approved', 'state: executing'));
  assert.deepEqual(gate(next), []);
  assert.throws(() => setState(signed, 'finished'), /unknown state/);
  assert.throws(() => setState(signed.replace(/^state:.*\n/m, ''), 'done'), /no state line/);
  const crlf = setState(signed.replace(/\n/g, '\r\n'), 'stopped');
  assert.match(crlf, /state: stopped\r\n/);
  assert.equal(crlf.replace(/\r\n/g, '\n'), signed.replace('state: approved', 'state: stopped'));
});
test('state never signs: it refuses approved, and executing only follows a sign-off', () => {
  const signed = approve(MISSION, OK);
  assert.throws(() => setState(signed, 'approved'), /only `approve`/);
  const executing = setState(signed, 'executing');
  for (const from of ['draft', 'stopped', 'partial', 'done'])
    assert.throws(() => setState(setState(executing, from), 'executing'), /executing/, from);
  assert.deepEqual(gate(setState(setState(signed, 'executing'), 'executing')), []);
  // The gate refuses a stopped Mission until it is signed again, or the user asks for a correction.
  assert.match(gate(setState(signed, 'stopped')).join(), /does not allow execution/);
  assert.deepEqual(gate(setState(approve(setState(signed, 'stopped'), OK), 'executing')), []);
});
test('state closes only a Mission that went through execution', () => {
  const signed = approve(MISSION, OK);
  for (const state of ['done', 'partial']) {
    assert.throws(() => setState(MISSION, state), /cannot become/, `draft to ${state}`);
    assert.throws(() => setState(signed, state), /cannot become/, `approved to ${state}`);
    const executing = setState(signed, 'executing');
    assert.match(setState(executing, state), new RegExp(`state: ${state}\n`));
    // A stopped Mission whose remaining blocker a person accepted, and a partial one whose pending check passed, close again.
    assert.match(setState(setState(executing, 'stopped'), state), new RegExp(`state: ${state}\n`));
    assert.match(setState(setState(executing, 'partial'), state), new RegExp(`state: ${state}\n`));
  }
});
// Written by 1.1.x, then the state edited by hand: no space after the colon, trailing spaces, CRLF.
const OLD = ['---', 'level: mission', 'state:executing   ', 'models: standard: sonnet', 'approved_by: Ana Souza', 'approved_at: 2026-11-30',
  'authorizes: commits and PR', 'mode: individual', 'approved_plan: HASH', '---', '# Old Mission', '## Problem / Out of scope', 'Something.  ',
  '## Criteria', '| ID | Criterion | How it will be proven |', '|---|---|---|', '| C1 | it works | npm test |', '## Assumptions',
  '## Plan (approach, rejected alternative, tasks)', 'T1 | src/a.mjs | depends on: none | tier: light | proves C1',
  '<!-- ultramarine:approved-above -->', '## Result', '| ID | Status | Evidence |', '|---|---|---|', '## Log', '- 2026-11-30 sign-off: Ana Souza, individual', ''].join('\r\n');
test('a file written by 1.1.x, with its state edited by hand, parses, passes the gate and takes state', () => {
  const old = OLD.replace('HASH', planHash(OLD, 'commits and PR'));
  assert.equal(parse(old).meta.state, 'executing');
  assert.equal(parse(old).meta.approved_by, 'Ana Souza');
  assert.deepEqual(gate(old), []);
  const stopped = setState(old, 'stopped');
  assert.match(stopped, /\r\nstate: stopped\r\nmodels:/);
  assert.equal(stopped.replace('state: stopped', 'state:executing   '), old);
  assert.deepEqual(gate(setState(old, 'executing')), []);
  assert.throws(() => setState(old, 'approved'), /only `approve`/);
});
test('CLI state: rewrites the line, exits non-zero with unknown state', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-state-'));
  const file = join(dir, 'mission.md');
  const run = (...args) => spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' });
  try {
    writeFileSync(file, MISSION);
    assert.equal(run('state', file, 'stopped').status, 0);
    assert.equal(parse(readFileSync(file, 'utf8')).meta.state, 'stopped');
    const unsigned = run('state', file, 'executing');
    assert.equal(unsigned.status, 1);
    assert.match(unsigned.stdout, /executing/);
    assert.equal(parse(readFileSync(file, 'utf8')).meta.state, 'stopped');
    const bad = run('state', file, 'nope');
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /unknown state/);
    assert.equal(run('state', file).status, 1);
    const usage = run('state');
    assert.equal(usage.status, 1);
    // The usage names every state the command takes, approved left out.
    const named = usage.stdout.match(/state <file> <([^>]*)>/)?.[1].split('|') ?? [];
    assert.deepEqual(named.sort(), ['done', 'draft', 'executing', 'partial', 'stopped']);
    assert.match(run('gate', 'x').stdout + run('nope', file).stdout, /state/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('correction: a stopped or closed Mission goes back to executing with who asked in the Log, only while what was signed is unchanged', () => {
  const signed = approve(MISSION, OK);
  const executing = setState(signed, 'executing');
  const asked = { entry: 'Test Person: errors are not shown', date: '2026-12-23' };
  for (const from of ['stopped', 'partial', 'done']) {
    const ended = setState(executing, from);
    const back = correction(ended, asked);
    assert.deepEqual([parse(back).meta.state, gate(back)], ['executing', []], from);
    assert.match(back, /\n- 2026-12-23 correction asked: Test Person: errors are not shown\n$/);
    for (const [what, text] of Object.entries({
      plan: ended.replace('login works', 'login works twice'), authorizes: ended.replace(/^authorizes:.*$/m, 'authorizes: push'),
      name: ended.replace(/^approved_by:.*$/m, 'approved_by:'), hash: ended.replace(/^approved_plan:.*$/m, 'approved_plan:'),
    })) assert.throws(() => correction(text, asked), /needs a new sign-off/, `${from}: ${what}`);
    assert.throws(() => correction(ended, { ...asked, entry: ' ' }), /text of the entry/);
  }
  for (const text of [MISSION, setState(executing, 'draft')]) assert.throws(() => correction(text, asked), /only a Mission that stopped or closed/);
  assert.throws(() => correction(executing, asked), /only a Mission that stopped or closed/);
  // The Log cannot pretend that someone asked.
  assert.throws(() => log(executing, { entry: 'correction asked: Test Person', date: '2026-12-23' }), /only `correction` records/);
});
test('correction on the command line takes the text from standard input', () => {
  const dir = mkdtempSync(join(tmpdir(), 'ultramarine-correction-'));
  const file = join(dir, 'mission.md');
  try {
    writeFileSync(file, setState(setState(approve(MISSION, OK), 'executing'), 'done'));
    const run = spawnSync(process.execPath, [SCRIPT, 'correction', file], { encoding: 'utf8', input: "Ana's request: $(x)\n" });
    assert.equal(run.status, 0, run.stdout + run.stderr);
    const text = readFileSync(file, 'utf8');
    assert.deepEqual([parse(text).meta.state, /correction asked: Ana's request: \$\(x\)/.test(text)], ['executing', true]);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});
