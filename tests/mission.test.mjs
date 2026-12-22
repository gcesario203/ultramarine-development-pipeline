import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse, planHash, approve, gate, closeCheck, lessonsCheck } from '../plugins/ultramarine/scripts/mission.mjs';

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
test('gate blocks a plan edited after approval', () =>
  assert.match(gate(approve(MISSION, OK).replace('C2', 'C9')).join(), /changed after approval/));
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
test('approve keeps CRLF in the sign-off line of a re-approval', () => {
  const out = approve(`${approve(MISSION.replace(/\n/g, '\r\n'), OK)}- T1: failed`, OK);
  assert.doesNotMatch(out, /(?<!\r)\n/);
  assert.ok(out.endsWith('- T1: failed\r\n- 2026-12-22 sign-off: Test Person, individual\r\n'));
  assert.deepEqual(gate(out), []);
});
test('approve records the values, colons included', () => {
  const { meta } = parse(approve(MISSION, OK));
  assert.equal(meta.approved_by, OK.name);
  assert.equal(meta.approved_at, OK.date);
  assert.equal(meta.authorizes, OK.authorizes);
  assert.equal(meta.mode, 'individual');
  assert.equal(meta.state, 'approved');
  assert.equal(meta.approved_plan, planHash(MISSION));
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
test('close lists criteria without status or evidence', () =>
  assert.deepEqual(closeCheck(MISSION + '| C1 | resolvido | npm test: 12 pass |\n| C2 | resolved | |'), ['C2']));
test('close rejects unknown status and missing row, and flags no criteria', () => {
  assert.deepEqual(closeCheck(MISSION + '| C1 | ok | log |'), ['C1', 'C2']);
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
  try {
    writeFileSync(file, MISSION);
    const blocked = run('gate', file);
    assert.equal(blocked.status, 1);
    assert.ok(blocked.stdout.trim().split('\n').length > 1);
    assert.equal(run('approve', file, '--name', OK.name, '--mode', 'chapter', '--authorizes', OK.authorizes).status, 0);
    assert.match(parse(readFileSync(file, 'utf8')).meta.approved_at, /^\d{4}-\d{2}-\d{2}$/);
    assert.equal(run('gate', file).status, 0);
    assert.equal(run('close', file).status, 1);
    assert.equal(run('approve', file, '--mode', 'chapter', '--authorizes', 'x').status, 1);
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
