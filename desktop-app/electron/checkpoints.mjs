import { randomUUID } from 'node:crypto';
import { copyFile, mkdtemp, rm, lstat, stat, utimes } from 'node:fs/promises';
import { readFileSync, readdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { runGit } from './git-service.mjs';
import { writeJson } from './blob-store.mjs';

const MAX_CHECKPOINTS = 100;
const MAX_UNTRACKED = 5000;
const MAX_UNTRACKED_BYTES = 200 * 1024 * 1024;
const SNAPSHOT_TIMEOUT = 12000;
const MAX_PATCH = 64 * 1024 * 1024;
const refName = (id, side) => `refs/handwork/checkpoints/${id}/${side}`;
const validSession = id => /^[a-zA-Z0-9_.:-]{1,256}$/.test(id) && !/^\.+$/.test(id);
export const checkpointText = text => String(text ?? '').replace(/\s+/g, ' ').trim().slice(0, 300);

/**
 * The project's files before and after each reply. Snapshots are Git trees written with a
 * private index and kept alive by refs under refs/handwork, so branches, the person's
 * index, and history are never changed. Projects without Git have no checkpoints.
 */
export class Checkpoints {
  constructor({ directory, git = runGit } = {}) {
    this.directory = directory;
    this.git = git;
    this.memory = new Map();
    this.restoring = new Set();
    // Repositories too large to snapshot promptly are skipped, so they never delay a prompt twice.
    this.skipped = new Set();
  }

  file(sessionId) {
    if (!validSession(sessionId)) throw new Error('Invalid chat');
    return this.directory ? path.join(this.directory, `${sessionId.replaceAll(':', '_')}.json`) : null;
  }
  list(sessionId) {
    const file = this.file(sessionId);
    if (!file) return structuredClone(this.memory.get(sessionId) ?? []);
    try { const data = JSON.parse(readFileSync(file, 'utf8')); return data?.version === 1 && Array.isArray(data.checkpoints) ? data.checkpoints : []; }
    catch { return []; }
  }
  save(sessionId, checkpoints) {
    const file = this.file(sessionId);
    this.memory.set(sessionId, structuredClone(checkpoints));
    if (file) writeJson(file, { version: 1, checkpoints });
  }

  async repository(workspace) {
    if (!workspace) return null;
    try { return (await this.git(workspace, ['rev-parse', '--show-toplevel'], { timeout: 5000 })).stdout.trim() || null; }
    catch { return null; }
  }

  /** Records every tracked and unignored file as a tree; null when that would be too much to read. */
  async snapshot(repository) {
    const untracked = (await this.git(repository, ['ls-files', '--others', '--exclude-standard', '-z'], { timeout: SNAPSHOT_TIMEOUT })).stdout.split('\0').filter(Boolean);
    if (untracked.length > MAX_UNTRACKED) return null;
    let bytes = 0;
    for (const file of untracked) {
      bytes += (await lstat(path.join(repository, file)).catch(() => null))?.size ?? 0;
      if (bytes > MAX_UNTRACKED_BYTES) return null;
    }
    const scratch = await mkdtemp(path.join(tmpdir(), 'handwork-index-'));
    const index = path.join(scratch, 'index');
    try {
      const current = path.resolve(repository, (await this.git(repository, ['rev-parse', '--git-path', 'index'])).stdout.trim());
      // Starting from the real index lets Git skip files that haven't changed. Git compares the
      // index's own time with each file's to catch edits made in the same moment, so keep it.
      try {
        const { mtimeMs } = await stat(current);
        await copyFile(current, index);
        await utimes(index, Math.floor(mtimeMs / 1000), Math.floor(mtimeMs / 1000));
      } catch { await rm(index, { force: true }); }
      await this.git(repository, ['add', '--all', '--', '.'], { index, timeout: SNAPSHOT_TIMEOUT });
      return (await this.git(repository, ['write-tree'], { index, timeout: SNAPSHOT_TIMEOUT })).stdout.trim();
    } finally { await rm(scratch, { recursive: true, force: true }); }
  }

  /** Call before a prompt; the returned function records the checkpoint once the reply ends. */
  async begin(sessionId, workspace, text, kind = 'reply') {
    const repository = await this.repository(workspace);
    if (!repository || !validSession(sessionId) || this.skipped.has(repository)) return null;
    let before;
    try { before = await this.snapshot(repository); }
    catch (error) { if (error.code === 'ETIMEDOUT') this.skipped.add(repository); throw error; }
    if (!before) { this.skipped.add(repository); return null; }
    const id = randomUUID();
    const at = Date.now();
    await this.git(repository, ['update-ref', refName(id, 'before'), before]);
    const finish = async () => {
      const after = await this.snapshot(repository).catch(() => null);
      if (!after) { await this.release([{ id, repository }]); return null; }
      await this.git(repository, ['update-ref', refName(id, 'after'), after]);
      const checkpoint = { id, at, kind, text: checkpointText(text), repository, before, after, ...await this.stat(repository, before, after) };
      const all = [...this.list(sessionId), checkpoint];
      const dropped = all.slice(0, Math.max(0, all.length - MAX_CHECKPOINTS));
      this.save(sessionId, all.slice(-MAX_CHECKPOINTS));
      await this.release(dropped);
      return checkpoint;
    };
    finish.discard = () => this.release([{ id, repository }]);
    return finish;
  }

  async stat(repository, before, after) {
    if (before === after) return { files: 0, added: 0, removed: 0 };
    const rows = await this.changes(repository, before, after);
    return { files: rows.length, added: rows.reduce((sum, row) => sum + row.added, 0), removed: rows.reduce((sum, row) => sum + row.removed, 0) };
  }

  async changes(repository, before, after) {
    const args = ['--no-ext-diff', '--no-textconv', '--no-renames', '-z', before, after];
    const [stats, names] = await Promise.all([
      this.git(repository, ['diff', '--numstat', ...args]), this.git(repository, ['diff', '--name-status', ...args]),
    ]);
    const status = new Map();
    const fields = names.stdout.split('\0').filter(Boolean);
    for (let index = 0; index + 1 < fields.length; index += 2) status.set(fields[index + 1], fields[index]);
    return stats.stdout.split('\0').filter(Boolean).map(row => {
      const [added, removed, ...rest] = row.split('\t');
      const file = rest.join('\t');
      return { path: file, status: status.get(file) ?? 'M', added: Number(added) || 0, removed: Number(removed) || 0, binary: added === '-' };
    });
  }

  find(sessionId, id) {
    const checkpoint = this.list(sessionId).find(item => item.id === id);
    if (!checkpoint) throw new Error('That checkpoint is no longer available.');
    return checkpoint;
  }

  async details(sessionId, id) {
    const { repository, before, after, ...rest } = this.find(sessionId, id);
    return { ...rest, repository, changes: await this.changes(repository, before, after) };
  }

  async fileDiff(sessionId, id, file, context = 3) {
    const { repository, before, after } = this.find(sessionId, id);
    try {
      const { stdout } = await this.git(repository, ['diff', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', `--unified=${context}`, before, after, '--', file], { maxBuffer: 2 * 1024 * 1024 });
      return { workspace: repository, path: file, context, sections: [{ label: 'This reply', patch: stdout, ...(stdout ? {} : { note: 'No text changes.' }) }] };
    } catch (error) {
      if (error.code === 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER') return { workspace: repository, path: file, context, sections: [{ label: 'This reply', note: 'This diff exceeds the 2 MB preview limit.' }] };
      throw error;
    }
  }

  /**
   * `reply` undoes what one reply changed and refuses if those lines were edited since.
   * `before` returns every file to how it was before the reply. Either is recorded as its
   * own checkpoint, so it can be undone.
   */
  async restore(sessionId, id, mode) {
    const { repository, before, after } = this.find(sessionId, id);
    if (this.restoring.has(repository)) throw new Error('Files in this project are already being restored.');
    this.restoring.add(repository);
    try {
      const current = await this.snapshot(repository);
      if (!current) throw new Error('This project has too many untracked files to restore safely.');
      const [from, to] = mode === 'before' ? [current, before] : [after, before];
      const { stdout: patch } = await this.git(repository, ['diff', '--binary', '--full-index', '--no-color', '--no-ext-diff', '--no-textconv', '--no-renames', from, to], { raw: true, maxBuffer: MAX_PATCH, timeout: SNAPSHOT_TIMEOUT });
      if (!patch.length) return { files: 0 };
      const finish = await this.begin(sessionId, repository, '', 'restore');
      // git apply checks the whole patch first: it changes every file or none.
      try { await this.git(repository, ['apply', '--whitespace=nowarn', '-'], { input: patch, timeout: SNAPSHOT_TIMEOUT }); }
      catch (error) {
        await finish?.discard();
        const files = [...new Set([...String(error.stderr).matchAll(/error: (?:patch failed: )?(.+?)(?::\d+)?(?:: (?:patch does not apply|already exists in working directory|does not exist in working directory|No such file or directory))?$/gm)].map(match => match[1]))];
        throw new Error(`These files changed after the reply, so nothing was undone: ${files.slice(0, 4).join(', ')}${files.length > 4 ? ` and ${files.length - 4} more` : ''}.`);
      }
      const saved = await finish?.();
      return { files: saved?.files ?? 0, undo: saved?.id };
    } finally { this.restoring.delete(repository); }
  }

  /** An edited or retried chat keeps the checkpoints of the turns it still shares. */
  copy(from, to) { const checkpoints = this.list(from); if (checkpoints.length) this.save(to, checkpoints); }

  sessions() {
    if (!this.directory) return [...this.memory.values()];
    try { return readdirSync(this.directory).filter(name => name.endsWith('.json')).map(name => { try { return JSON.parse(readFileSync(path.join(this.directory, name), 'utf8')).checkpoints ?? []; } catch { return []; } }); }
    catch { return []; }
  }
  async release(checkpoints) {
    if (!checkpoints.length) return;
    const used = new Set(this.sessions().flat().map(item => item?.id));
    for (const { id, repository } of checkpoints) {
      if (used.has(id)) continue;
      for (const side of ['before', 'after']) await this.git(repository, ['update-ref', '-d', refName(id, side)]).catch(() => {});
    }
  }
  async remove(sessionId) {
    const checkpoints = this.list(sessionId);
    const file = this.file(sessionId);
    this.memory.delete(sessionId);
    if (file) try { unlinkSync(file); } catch (error) { if (error.code !== 'ENOENT') throw error; }
    await this.release(checkpoints);
  }
}
