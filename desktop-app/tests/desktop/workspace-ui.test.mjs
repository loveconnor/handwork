import assert from 'node:assert/strict';
import { test } from 'node:test';
import { matchCheckpoints } from '../../lib/checkpoint-match.ts';
import { KEY_COMMANDS, chordOf, chordProblem, resolveKey, bindingOf } from '../../lib/keybindings.ts';
import { addToStash, isLargePaste, moveItem, quoteText, readStash, reviewMessage, textAttachment } from '../../lib/composer-tools.ts';
import { githubMarkdown } from '../../lib/github-text.ts';
import { step, visit } from '../../lib/chat-history-nav.ts';
import { isSettled, isSnoozed, snoozeChoices, UNTIL_ACTIVITY } from '../../lib/snooze.ts';
import { chatStatus } from '../../lib/sidebar-chats.ts';
import { validateArguments } from '../../electron/ipc.mjs';

const press = (key, code, held = {}) => ({ key, code, metaKey: false, ctrlKey: false, altKey: false, shiftKey: false, ...held });

test('each turn finds its own checkpoint, even when prompts repeat', () => {
  const made = (id, text, kind = 'reply') => ({ id, at: 1, kind, text, repository: '/r', files: 1, added: 1, removed: 0 });
  const matched = matchCheckpoints(['before', 'fix it', 'continue', 'continue', 'a\n\n b'], [made('1', 'fix it'), made('2', 'continue'), made('r', '', 'restore'), made('3', 'continue'), made('4', 'a b')]);
  assert.deepEqual([...matched].map(([turn, item]) => [turn, item.id]).sort(), [[1, '1'], [2, '2'], [3, '3'], [4, '4']]);
  // A turn from another version of the chat is skipped without costing the older ones theirs.
  assert.deepEqual([...matchCheckpoints(['fix it', 'new wording'], [made('1', 'fix it'), made('2', 'old wording')])].map(([turn, item]) => [turn, item.id]), [[0, '1']]);
  assert.equal(matchCheckpoints(['hello'], []).size, 0);
});

test('default shortcuts are unique, and changing one frees its old keys', () => {
  const chords = KEY_COMMANDS.map(command => bindingOf(command));
  assert.equal(new Set(chords).size, chords.length);
  for (const command of KEY_COMMANDS) assert.match(command.id, /^[a-z][a-z0-9-]{0,40}$/);
  // Built-in shortcuts stay with the page's own handler until they are changed.
  assert.deepEqual(resolveKey('Mod+N'), {});
  assert.deepEqual(resolveKey('Mod+N', { 'new-chat': 'Mod+Alt+N' }), { block: true });
  assert.deepEqual(resolveKey('Mod+Alt+N', { 'new-chat': 'Mod+Alt+N' }), { run: 'new-chat' });
  assert.deepEqual(resolveKey('Mod+Shift+B', { browser: '' }), {});
  assert.deepEqual(resolveKey('Mod+N', { 'new-chat': '', browser: 'Mod+N' }), { run: 'browser' });
  // The editor keeps its own keys in the code view.
  assert.deepEqual(resolveKey('Mod+S', {}, { code: true }), {});
  assert.deepEqual(resolveKey('Mod+S'), { run: 'stash' });
});

test('key presses read the same on every platform and layout', () => {
  assert.equal(chordOf(press('k', 'KeyK', { metaKey: true }), true), 'Mod+K');
  assert.equal(chordOf(press('k', 'KeyK', { ctrlKey: true }), false), 'Mod+K');
  assert.equal(chordOf(press('å', 'KeyA', { altKey: true, metaKey: true }), true), 'Mod+Alt+A');
  assert.equal(chordOf(press('a', 'KeyQ', { ctrlKey: true }), false), 'Mod+A');
  assert.equal(chordOf(press('}', 'BracketRight', { metaKey: true, shiftKey: true }), true), 'Mod+Shift+]');
  assert.equal(chordOf(press('Shift', 'ShiftLeft', { shiftKey: true }), true), '');
  assert.match(chordProblem('K', 'browser'), /modifier/);
  assert.match(chordProblem('Shift+K', 'browser'), /modifier/);
  assert.match(chordProblem('Mod+C', 'browser'), /already uses/);
  assert.match(chordProblem('Mod+K', 'browser'), /Search chats/);
  assert.equal(chordProblem('F9', 'browser'), '');
  assert.equal(chordProblem('Mod+Alt+B', 'browser'), '');
});

test('composer tools: stash, quotes, review notes, queue order and large pastes', () => {
  let stash = [];
  for (let index = 0; index < 25; index++) stash = addToStash(stash, `draft ${index}`, index, String(index));
  assert.equal(stash.length, 20);
  assert.equal(stash[0].text, 'draft 24');
  assert.deepEqual(readStash(JSON.stringify([stash[0], { id: 1 }, null])), [stash[0]]);
  assert.deepEqual(readStash('not json'), []);
  assert.equal(quoteText('one\n\ntwo '), '> one\n>\n> two\n\n');
  const items = [{ id: 'a' }, { id: 'b' }, { id: 'c' }];
  assert.deepEqual(moveItem(items, 'c', -1).map(item => item.id), ['a', 'c', 'b']);
  assert.equal(moveItem(items, 'a', -1), items);
  assert.ok(isLargePaste('x'.repeat(40_000)));
  assert.ok(isLargePaste('é'.repeat(20_000)));
  assert.ok(!isLargePaste('short'));
  const message = reviewMessage([
    { id: '2', path: 'a.ts', line: 9, side: 'added', code: '  const x = `1`', text: 'rename' },
    { id: '1', path: 'a.ts', line: 3, side: 'removed', code: '', text: 'keep this' },
    { id: '3', path: 'b.ts', line: 1, side: 'context', code: 'y', text: 'why' }]);
  assert.ok(message.indexOf('keep this') < message.indexOf('rename'));
  assert.match(message, /^Please address these review notes:\n\na\.ts, removed line 3\nkeep this/);
  assert.match(message, /b\.ts, line 1\n> y\nwhy$/);
  // What the composer makes is accepted by the desktop bridge.
  assert.doesNotThrow(() => validateArguments('prompt', ['hello', [textAttachment('Pasted text.txt', 'é'.repeat(40_000))], 'session']));
});

test('GitHub text loses its HTML but keeps what it said, and code is untouched', () => {
  assert.equal(githubMarkdown('Hi<!-- hidden -->\n<details><summary><strong><img src="x"> Files: 2</strong></summary>\n\n- `Array<b>`\n</details>'), 'Hi\n\n**Files: 2**\n\n- `Array<b>`');
  assert.equal(githubMarkdown('```ts\nconst x: Array<p> = "<br>"\n```'), '```ts\nconst x: Array<p> = "<br>"\n```');
  assert.equal(githubMarkdown('<a href="https://x.dev/a"><b>link</b></a> Map<string, i> <a href="javascript:alert(1)">no</a>'), '[link](https://x.dev/a) Map<string, i> no');
});

test('chat history goes back and forward past chats that are gone', () => {
  let history = { ids: [], index: -1 };
  for (const id of ['a', 'b', 'b', 'c']) history = visit(history, id);
  assert.deepEqual(history, { ids: ['a', 'b', 'c'], index: 2 });
  const back = step(history, -1, id => id !== 'b');
  assert.equal(back.index, 0);
  assert.equal(step(back, -1, () => true), undefined);
  assert.deepEqual(visit(back, 'd'), { ids: ['a', 'd'], index: 1 });
});

test('snoozed and settled chats come back when something new happens', () => {
  const now = new Date(2026, 11, 24, 10).getTime(), before = new Date(now - 1000).toISOString(), after = new Date(now + 1000).toISOString();
  const choices = snoozeChoices(now);
  assert.ok(choices.every(choice => choice.until === UNTIL_ACTIVITY || choice.until > now));
  assert.equal(new Date(choices.find(choice => choice.label === 'Monday morning').until).getDay(), 1);
  const preference = { snoozedAt: now, snoozedUntil: now + 5000 };
  assert.ok(isSnoozed(preference, before, now));
  assert.ok(!isSnoozed(preference, after, now));
  assert.ok(!isSnoozed(preference, before, now + 6000));
  assert.ok(isSnoozed({ snoozedAt: now, snoozedUntil: UNTIL_ACTIVITY }, before, now + 1e12));
  assert.ok(isSettled({ settledAt: now }, before));
  assert.ok(!isSettled({ settledAt: now }, after));
  const chat = { id: 'x', updatedAt: new Date(now - 2 * 86400_000).toISOString() };
  assert.equal(chatStatus(chat, { now }), 'settled');
  assert.equal(chatStatus(chat, { now, settleDays: 3 }), 'active');
  assert.equal(chatStatus(chat, { now, settleDays: 0 }), 'active');
  assert.equal(chatStatus({ ...chat, pinned: true }, { now, settled: new Set(['x']) }), 'settled');
});
