import test from 'node:test';
import assert from 'node:assert/strict';
import { stepRuns, toolLabel, toolStep } from '../../lib/transcript-activity.ts';

const tool = (title, input, extra = {}) => ({ id: title + Math.random(), kind: 'tool', text: '', title, status: 'completed', input: JSON.stringify(input), ...extra });

test('Claude Code tools say what they did', () => {
  assert.equal(toolLabel(tool('Bash', { command: 'npm run build', description: 'Build the site' })), 'Build the site');
  assert.equal(toolLabel(tool('Bash', { command: 'npm test\nnpm run lint' })), 'Run npm test');
  assert.equal(toolLabel(tool('Read', { file_path: '/a/b/header.tsx' })), 'Read header.tsx');
  assert.equal(toolLabel(tool('Grep', { pattern: 'basePath' })), 'Search basePath');
  assert.equal(toolLabel(tool('TodoWrite', { todos: [] })), 'Update the plan');
  assert.equal(toolStep(tool('TodoWrite', {})).kind, 'other');
});

test('titles that already read well are left alone', () => {
  assert.equal(toolLabel(tool('Edit settle.ts', { path: 'tests/settle.ts' })), 'Edit settle.ts');
  assert.equal(toolLabel(tool('Read', {})), 'Read');
  assert.equal(toolLabel({ ...tool('Read', {}), input: 'not json' }), 'Read');
  assert.equal(toolLabel(tool('toString', {})), 'toString');
});

test('three or more reads and searches in a row become one step', () => {
  const read = name => tool('Read', { file_path: name });
  assert.deepEqual(stepRuns([read('a'), read('b'), tool('Grep', { pattern: 'x' }), tool('Bash', { command: 'ls' }), read('c'), read('d')]).map(run => run.kind), ['looked', 'one', 'one', 'one']);
  assert.deepEqual(stepRuns([read('a'), { ...read('b'), status: 'failed' }, read('c')]).map(run => run.kind), ['one', 'one', 'one']);
});
