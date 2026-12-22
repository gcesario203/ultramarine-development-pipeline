import test from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = fileURLToPath(new URL('../plugins/ultramarine/', import.meta.url));
const PHASES = ['recon', 'define', 'plan', 'execute', 'finish'];
const MAX_WORDS = 1000;
const REPEATED_WORDS = 40;

const words = (text) => text.trim().split(/\s+/);
const skillsDir = join(ROOT, 'skills');
const skills = (existsSync(skillsDir) ? readdirSync(skillsDir) : []).map((name) => {
  const text = readFileSync(join(skillsDir, name, 'SKILL.md'), 'utf8').replace(/\r\n/g, '\n');
  return { name, text, front: text.match(/^---\n([\s\S]*?)\n---\n/)?.[1] ?? '' };
});

test('the entry skill exists', () => {
  assert.ok(skills.some(({ name }) => name === 'start'));
});

for (const { name, text, front } of skills) {
  test(`${name}: frontmatter and size`, () => {
    assert.equal(front.match(/^name: *(.+)$/m)?.[1].trim(), name);
    assert.match(front, /^description: *\S/m);
    assert.ok(words(text).length <= MAX_WORDS, `${words(text).length} words: the limit is ${MAX_WORDS}`);
  });

  test(`${name}: every plugin path it cites exists`, () => {
    for (const [, path] of text.matchAll(/\$\{CLAUDE_PLUGIN_ROOT\}\/([\w./-]*\w)/g))
      assert.ok(existsSync(join(ROOT, path)), `${path} does not exist`);
  });
}

test(`no paragraph of ${REPEATED_WORDS} words or more is repeated across skills`, () => {
  const seen = new Map();
  for (const { name, text } of skills)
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
const guidesDir = join(ROOT, 'references', 'guides');
const guideFiles = existsSync(guidesDir) ? readdirSync(guidesDir).filter((file) => file !== 'INDEX.md') : [];
const guideText = (file) => readFileSync(join(guidesDir, file), 'utf8').replace(/\r\n/g, '\n');

test('the guide index has exactly one row, with a trigger, per guide', () => {
  assert.ok(guideFiles.length, 'no guides');
  const rows = guideText('INDEX.md').split('\n')
    .map((line) => line.match(/^\| *(.*?) *\| *([\w-]+\.md) *\|$/))
    .filter(Boolean);
  assert.deepEqual(rows.map(([, , file]) => file).sort(), [...guideFiles].sort());
  for (const [, trigger, file] of rows) assert.ok(trigger, `${file} has no trigger`);
});

for (const file of guideFiles)
  test(`guide ${file}: sections and size`, () => {
    const text = guideText(file);
    assert.deepEqual([...text.matchAll(/^## (.+)$/gm)].map(([, title]) => title.trim()), GUIDE_SECTIONS);
    assert.ok(words(text).length <= MAX_GUIDE_WORDS, `${words(text).length} words: the limit is ${MAX_GUIDE_WORDS}`);
  });
