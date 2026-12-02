import test from 'node:test';
import assert from 'node:assert/strict';
import { fileKind, fileTag, splitName } from '../../lib/file-kind.ts';

test('a file is known by its ending, then by its type', () => {
  assert.equal(fileKind('homework12.PDF'), 'pdf');
  assert.equal(fileKind('page.tsx', 'application/octet-stream'), 'code');
  assert.equal(fileKind('data', 'text/plain'), 'text');
  assert.equal(fileKind('blob', 'image/png'), 'image');
  assert.equal(fileKind('LICENSE'), 'other');
});

test('its tab holds at most four letters', () => {
  assert.equal(fileTag('report.xlsx'), 'XLSX');
  assert.equal(fileTag('notes.markdown'), 'TXT');
  assert.equal(fileTag('Makefile'), 'FILE');
});

test('a long name keeps its ending, and a dotfile has none', () => {
  assert.deepEqual(splitName('a.tar.gz'), { stem: 'a.tar', extension: 'gz' });
  assert.deepEqual(splitName('.gitignore'), { stem: '.gitignore', extension: '' });
  assert.deepEqual(splitName('v2. The whole plan'), { stem: 'v2. The whole plan', extension: '' });
});
