import test from 'node:test';
import assert from 'node:assert/strict';
import { excerpt, rowAt, weaveRows } from '../../lib/selvedge.ts';

test('a short chat has a short edge, a long one shares out the room', () => {
  assert.equal(weaveRows([], 440, 100).rows.length, 20);
  const long = weaveRows([], 50_000, 100);
  assert.equal(long.rows.length, 100);
  assert.equal(long.per, 500);
});
test('what was asked stands out even when a reply shares its row', () => {
  const { rows, per } = weaveRows([{ top: 0, bottom: 40, kind: 'user' }, { top: 50, bottom: 10_000, kind: 'reply' }, { top: 5_010, bottom: 5_040, kind: 'user' }], 10_000, 50);
  assert.equal(rows[0], 5);
  assert.equal(rows[Math.floor(5_010 / per)], 5);
  assert.ok(rows.every(row => row >= 1 && row <= 5));
});
test('finds the turn at a point', () => {
  assert.equal(rowAt([0, 100, 200], 150), 1);
  assert.equal(rowAt([50, 100], 0), 0);
});
test('cuts at a word', () => { assert.equal(excerpt('one two three', 9), 'one two…'); });
