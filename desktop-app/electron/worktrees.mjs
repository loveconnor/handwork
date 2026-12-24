import { createHash, randomBytes } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, realpath, rmdir } from 'node:fs/promises';
import path from 'node:path';
import { runGit, validRefName, redact } from './git-service.mjs';
import { JsonStore } from './json-store.mjs';

const CREATE_TIMEOUT = 5 * 60000;
const words = ['linen', 'cedar', 'harbor', 'ember', 'willow', 'copper', 'meadow', 'indigo', 'maple', 'canvas', 'river', 'saffron', 'granite', 'thistle', 'amber', 'juniper'];

/** A readable branch name for a worktree the person didn't name. */
export const suggestBranch = () => `handwork/${words[randomBytes(1)[0] % words.length]}-${randomBytes(3).toString('hex')}`;
const slug = value => value.replace(/[^A-Za-z0-9._-]+/g, '-').replace(/^[-.]+|[-.]+$/g, '').slice(0, 60) || 'worktree';
const reason = error => redact(String(error?.stderr || error?.message || '')).trim().split('\n').map(line => line.replace(/^(fatal|error):\s*/, '')).filter(Boolean).at(-1) || 'Git stopped without an explanation.';

/**
 * Separate checkouts of a project, so chats can work side by side without editing the
 * same files. Handwork only lists and removes worktrees it created.
 */
export class Worktrees {
  constructor({ file, directory, git = runGit } = {}) {
    this.store = new JsonStore(file, []);
    this.directory = directory;
    this.git = git;
  }

  records() { return this.store.read().filter(item => item && typeof item.path === 'string' && path.isAbsolute(item.path) && typeof item.project === 'string'); }
  /** Whether this exact folder is a worktree Handwork made. */
  owns(folder) { return this.records().some(item => item.path === folder); }
  record(folder) { return this.records().find(item => item.path === folder); }

  async text(cwd, args, options) { return (await this.git(cwd, args, options)).stdout.trim(); }

  async list(projects) {
    const records = this.records().filter(item => !projects || projects.includes(item.project));
    return Promise.all(records.map(async item => {
      if (!existsSync(item.root)) return { ...item, missing: true, changes: 0, ahead: 0 };
      const [status, branch, ahead] = await Promise.all([
        this.text(item.root, ['status', '--porcelain', '--untracked-files=normal']).catch(() => ''),
        this.text(item.root, ['symbolic-ref', '--short', '-q', 'HEAD']).catch(() => ''),
        this.text(item.root, ['rev-list', '--count', `${item.baseOid}..HEAD`]).catch(() => '0'),
      ]);
      return { ...item, branch: branch || item.branch, missing: false, changes: status ? status.split('\n').length : 0, ahead: Number(ahead) || 0 };
    }));
  }

  async create(project, { branch, base } = {}) {
    if (!this.directory) throw new Error('Worktrees are unavailable in this preview.');
    const name = branch || suggestBranch();
    if (!validRefName(name) || (base && !validRefName(base))) throw new Error('Use a valid branch name.');
    const folder = await realpath(project);
    let top;
    try { top = await this.text(folder, ['rev-parse', '--show-toplevel']); }
    catch { throw new Error('Worktrees need a Git repository. Run git init in this project first.'); }
    let baseOid;
    try { baseOid = await this.text(top, ['rev-parse', '--verify', '--end-of-options', `${base || 'HEAD'}^{commit}`]); }
    catch { throw new Error(base ? `Couldn’t find ${base} in this repository.` : 'Make a first commit before creating a worktree.'); }
    const baseName = base || await this.text(top, ['symbolic-ref', '--short', '-q', 'HEAD']).catch(() => baseOid.slice(0, 8));
    const parent = path.join(this.directory, `${slug(path.basename(top))}-${createHash('sha256').update(top).digest('hex').slice(0, 8)}`);
    await mkdir(parent, { recursive: true, mode: 0o700 });
    let root = path.join(await realpath(parent), slug(name));
    if (existsSync(root)) root += `-${randomBytes(2).toString('hex')}`;
    const exists = await this.text(top, ['rev-parse', '--verify', '--quiet', `refs/heads/${name}`]).then(() => true, () => false);
    // Reusing a branch keeps its commits; the chosen base applies only to a new one.
    const args = exists ? ['worktree', 'add', root, name] : ['worktree', 'add', '--no-track', '-b', name, root, baseOid];
    try { await this.git(top, args, { timeout: CREATE_TIMEOUT }); }
    catch (error) {
      const message = reason(error);
      if (/already (checked out|used by worktree)/.test(message)) throw new Error(`${name} is already checked out in another folder. Choose a different branch name.`);
      throw new Error(`Couldn’t create the worktree: ${message}`);
    }
    // Chats start in the same folder of the repository that the project points at.
    const inside = path.join(root, path.relative(await realpath(top), folder));
    const record = { path: existsSync(inside) ? inside : root, root, project, repository: top, branch: name, base: baseName, baseOid: exists ? await this.text(top, ['merge-base', baseOid, name]).catch(() => baseOid) : baseOid, createdBranch: !exists, createdAt: Date.now() };
    this.store.write([...this.records().filter(item => item.path !== record.path), record]);
    return record;
  }

  async remove(folder, { force = false, deleteBranch = false } = {}) {
    const record = this.record(folder);
    if (!record) throw new Error('This worktree was not created by Handwork.');
    if (existsSync(record.root)) {
      try { await this.git(record.repository, ['worktree', 'remove', ...(force ? ['--force'] : []), record.root], { timeout: CREATE_TIMEOUT }); }
      catch (error) {
        const message = reason(error);
        if (/modified or untracked|use --force/.test(message)) throw new Error('This worktree has uncommitted changes. Commit them, or remove it and discard them.');
        throw new Error(`Couldn’t remove the worktree: ${message}`);
      }
    } else await this.git(record.repository, ['worktree', 'prune']).catch(() => {});
    this.store.write(this.records().filter(item => item.path !== folder));
    // The folder that grouped this repository's worktrees goes once it is empty.
    await rmdir(path.dirname(record.root)).catch(() => {});
    let branchKept;
    if (deleteBranch && record.createdBranch) {
      // Only a merged branch is deleted, so removing a worktree can never lose commits.
      try { await this.git(record.repository, ['branch', '-d', '--', record.branch]); }
      catch { branchKept = `${record.branch} has commits that aren’t merged, so the branch was kept.`; }
    }
    return { removed: true, ...(branchKept ? { branchKept } : {}) };
  }
}
