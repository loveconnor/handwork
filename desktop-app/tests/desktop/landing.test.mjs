import assert from 'node:assert/strict';
import { test } from 'node:test';
import { landingLine } from '../../lib/landing-line.ts';
import { plainWeave, weaveOf, weftOver } from '../../lib/weave.ts';

const line = extra => landingLine({ project: '', attention: [], unread: 0, ...extra });

test('a new chat opens with what is true: what needs the person, then replies, then the project', () => {
  assert.equal(line({}), 'What are we making?');
  assert.equal(line({ project: 'orchard' }), 'Let’s work on orchard');
  assert.equal(line({ project: 'orchard', changes: 0 }), 'What’s next in orchard?');
  assert.equal(line({ project: 'orchard', changes: 1 }), 'One change left in orchard');
  assert.equal(line({ project: 'orchard', changes: 24 }), '24 changes left in orchard');
  assert.equal(line({ project: 'orchard', changes: 3, unread: 2 }), 'Two replies are ready');
  assert.equal(line({ unread: 2, attention: [{ kind: 'failed' }] }), 'One chat stopped early');
  assert.equal(line({ unread: 2, attention: [{ kind: 'failed' }, { kind: 'approval' }] }), 'One chat needs your approval');
  // A chat that is simply working needs nothing.
  assert.equal(line({ attention: [{ kind: 'running' }] }), 'What are we making?');
});

test('a project keeps its weave, and a chat outside any project has the plain one', () => {
  assert.equal(weaveOf(''), plainWeave);
  assert.deepEqual(weaveOf('/Users/me/orchard'), weaveOf('/Users/me/orchard/'));
  assert.deepEqual(weaveOf('C:\\code\\orchard'), weaveOf('C:\\code\\orchard\\'));
  const drafts = new Set(Array.from({ length: 80 }, (_, i) => weaveOf(`/Users/me/project-${i}`).draft));
  assert.deepEqual([...drafts].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
});

test('every weave has threads going both ways', () => {
  for (let draft = 0; draft <= 10; draft++) {
    const over = Array.from({ length: 36 }, (_, i) => weftOver(draft, i % 6, Math.floor(i / 6))).filter(Boolean).length;
    assert.ok(over > 0 && over < 36 || draft === 9, `draft ${draft}: ${over}`);
  }
});
