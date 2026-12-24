"use client";

import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from '@/components/ui/dialog';
import { HandworkDialogCloth } from './HandworkDialogCloth';
import type { DesktopAPI, ProjectAction, Worktree } from '@/lib/desktop-api';
import { projectName } from '@/lib/project-name';
import { errorText } from '@/lib/use-git-repository';

/** A second checkout of the project on its own branch, so chats can work side by side. */
export function NewWorktreeDialog({ api, project, onClose, onCreated }: { api: DesktopAPI; project?: string; onClose: () => void; onCreated: (worktree: Worktree, setup: ProjectAction[]) => void }) {
  const [branch, setBranch] = useState(''); const [base, setBase] = useState('');
  const [setup, setSetup] = useState<ProjectAction[]>([]); const [run, setRun] = useState(true);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => {
    if (!project) return;
    let active = true;
    setBranch(''); setBase(''); setSetup([]); setRun(true); setError('');
    void api.listProjectActions(project).then(result => { if (active) setSetup(result.actions.filter(action => action.setup)); }).catch(() => {});
    return () => { active = false; };
  }, [api, project]);
  return <Dialog open={!!project} onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogPopup className="handwork-chat-dialog handwork-form-dialog" finalFocus={() => document.querySelector<HTMLElement>('[data-slot="prompt-bar-input"]')} initialFocus={() => document.getElementById('handwork-worktree-branch')}>
    <form onSubmit={event => { event.preventDefault(); if (!project) return; setBusy(true); setError(''); void api.createWorktree(project, { ...(branch.trim() ? { branch: branch.trim() } : {}), ...(base.trim() ? { base: base.trim() } : {}) }).then(worktree => { onClose(); onCreated(worktree, run ? setup : []); }).catch(cause => setError(errorText(cause))).finally(() => setBusy(false)); }}>
      <DialogHeader><HandworkDialogCloth /><DialogTitle>New worktree</DialogTitle><DialogDescription>A separate copy of {project ? projectName(project) : 'the project'} on its own branch. Chats there can’t touch the files you’re working on.</DialogDescription></DialogHeader>
      <DialogBody className="handwork-form-fields">
        <label>Branch<Input id="handwork-worktree-branch" className="handwork-form-mono" value={branch} maxLength={200} placeholder="Named for you if left empty" spellCheck={false} disabled={busy} onChange={event => setBranch(event.target.value)} /></label>
        <label>Start from<Input className="handwork-form-mono" value={base} maxLength={200} placeholder="The current commit" spellCheck={false} disabled={busy} onChange={event => setBase(event.target.value)} /></label>
        {setup.length > 0 && <label className="handwork-gh-check"><Checkbox checked={run} onCheckedChange={value => setRun(value === true)} /><span>Then run {setup.map((action, index) => <span key={action.id}>{index > 0 && ', '}<code>{action.command}</code></span>)}</span></label>}
        {error && <p role="alert" className="handwork-gh-error">{error}</p>}
      </DialogBody>
      <DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy}>{busy ? 'Creating…' : 'Create and open'}</Button></DialogFooter>
    </form>
  </DialogPopup></Dialog>;
}

/** Removing a worktree says what would be lost first, and only discards edits when told to. */
export function RemoveWorktreeDialog({ api, worktree, onClose, onRemoved }: { api: DesktopAPI; worktree?: Worktree; onClose: () => void; onRemoved: (worktree: Worktree, branchKept?: string) => void }) {
  const [deleteBranch, setDeleteBranch] = useState(true);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => { setDeleteBranch(true); setError(''); }, [worktree?.path]);
  const dirty = worktree?.changes ?? 0;
  return <Dialog open={!!worktree} onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogPopup className="handwork-chat-dialog" finalFocus={() => document.querySelector<HTMLElement>('[data-slot="prompt-bar-input"]')} data-tone="danger">
    <DialogHeader><HandworkDialogCloth /><DialogTitle>Remove worktree?</DialogTitle><DialogDescription>{dirty ? `Its folder is deleted, with ${dirty} uncommitted ${dirty === 1 ? 'change' : 'changes'} that can’t be recovered. Its chats leave the sidebar.` : 'Its folder is deleted. Commits on its branch stay in the project unless you delete the branch too. Its chats leave the sidebar.'}</DialogDescription></DialogHeader>
    <DialogBody className="handwork-form-fields"><div className="handwork-dialog-slip"><strong>{worktree?.branch}</strong><code>{worktree?.path}</code></div>
      <label className="handwork-gh-check"><Checkbox checked={deleteBranch} onCheckedChange={value => setDeleteBranch(value === true)} />Delete its branch too, if it’s merged</label>
      {error && <p role="alert" className="handwork-gh-error">{error}</p>}</DialogBody>
    <DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="button" variant="destructive" data-dangerous="" disabled={busy} onClick={() => { if (!worktree) return; setBusy(true); setError(''); void api.removeWorktree(worktree.path, { force: dirty > 0, deleteBranch }).then(result => { onClose(); onRemoved(worktree, result.branchKept); }).catch(cause => setError(errorText(cause))).finally(() => setBusy(false)); }}>{busy ? 'Removing…' : dirty ? 'Discard and remove' : 'Remove'}</Button></DialogFooter>
  </DialogPopup></Dialog>;
}

/** Copies a repository into a folder the person picks, and opens it as a project. */
export function CloneDialog({ api, open, step, onClose, onCloned }: { api: DesktopAPI; open: boolean; step: string; onClose: () => void; onCloned: (path: string) => void }) {
  const [address, setAddress] = useState(''); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  useEffect(() => { if (open) { setAddress(''); setError(''); } }, [open]);
  return <Dialog open={open} onOpenChange={value => { if (!value && !busy) onClose(); }}><DialogPopup className="handwork-chat-dialog handwork-form-dialog" finalFocus={() => document.querySelector<HTMLElement>('[data-slot="prompt-bar-input"]')} initialFocus={() => document.getElementById('handwork-clone-address')}>
    <form onSubmit={event => { event.preventDefault(); setBusy(true); setError(''); void api.cloneProject(address.trim()).then(result => { if (result) { onClose(); onCloned(result.path); } }).catch(cause => setError(errorText(cause))).finally(() => setBusy(false)); }}>
      <DialogHeader><HandworkDialogCloth /><DialogTitle>Clone a repository</DialogTitle><DialogDescription>Uses the Git sign-in already on this computer. You’ll choose where it goes next.</DialogDescription></DialogHeader>
      <DialogBody className="handwork-form-fields"><label>Repository<Input id="handwork-clone-address" className="handwork-form-mono" value={address} required maxLength={1000} spellCheck={false} placeholder="owner/repository or a Git address" disabled={busy} onChange={event => setAddress(event.target.value)} /></label>
        {busy && <p role="status" className="handwork-settings-note">{step || 'Choose a folder…'}</p>}{error && <p role="alert" className="handwork-gh-error">{error}</p>}</DialogBody>
      <DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button><Button type="submit" disabled={busy || !address.trim()}>{busy ? 'Cloning…' : 'Choose folder and clone'}</Button></DialogFooter>
    </form>
  </DialogPopup></Dialog>;
}
