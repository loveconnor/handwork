import test from 'node:test';
import assert from 'node:assert/strict';
import { modelRows, isNeutral } from '../../lib/model-index.ts';
import { modelDisplayName } from '../../lib/model-presentation.ts';

const rows = names => modelRows(names.map(name => ({ value: name, name })), modelDisplayName);

test('one numbered family prints each version once, in the engine order', () => {
  const list = rows(['gpt-6.2-sol', 'gpt-6.2-astra', 'gpt-6.1-sol', 'gpt-6-luna']);
  assert.deepEqual(list.map(row => [row.version, row.name, row.opens]), [['6.2', 'Sol', true], ['6.2', 'Astra', false], ['6.1', 'Sol', true], ['6', 'Luna', true]]);
  assert.equal(list[0].label, 'GPT 6.2 Sol');
});

test('a name that does not fit keeps the whole list plain', () => {
  for (const names of [['gpt-6.2-sol', 'gpt-6.2'], ['Opus 5.5', 'Sonnet 5.5'], ['gpt-6-sol', 'qwen-3-coder'], ['gpt-6-sol']]) {
    for (const row of rows(names)) { assert.equal(row.version, undefined); assert.equal(row.name, row.label); }
  }
});

test('only the provider’s own choice sits off the effort scale', () => {
  assert.deepEqual(['auto', 'default', 'none', 'low'].map(value => isNeutral({ value })), [true, true, false, false]);
});
