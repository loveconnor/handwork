"use client";

import { useEffect, useState } from 'react';
import { ChevronDown } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from '@/components/ui/dialog';
import { HandworkDialogCloth } from './HandworkDialogCloth';
import { ChangeCounts, DEFAULT_CONTEXT, DiffSections, splitPath } from './HandworkDiff';
import type { Checkpoint, DesktopAPI } from '@/lib/desktop-api';
import { errorText } from '@/lib/use-git-repository';
import { useLoad } from '@/lib/use-load';

export type CheckpointRequest = { checkpoint: Checkpoint; mode: 'review' | 'reply' | 'before' };

function FileDiff({ api, session, id, path }: { api: DesktopAPI; session: string; id: string; path: string }) {
  const [context, setContext] = useState(DEFAULT_CONTEXT);
  const diff = useLoad(`${id}:${path}:${context}`, () => api.checkpointFileDiff(session, id, path, context));
  return <div className="handwork-gh-diff"><DiffSections detail={diff.data} error={diff.error} path={path} wrap={false} context={context} onContext={setContext} showLabels={false} /></div>;
}

/** What one reply changed, file by file, and the way to take it back. */
export function HandworkCheckpointDialog({ api, session, request, onClose, onRestored, onMode }: {
  api: DesktopAPI; session: string; request?: CheckpointRequest; onClose: () => void; onRestored: (result: { files: number; undo?: string }) => void; onMode: (mode: CheckpointRequest['mode']) => void;
}) {
  const [open, setOpen] = useState<string>(); const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const id = request?.checkpoint.id;
  const details = useLoad(id ? `${session}:${id}` : undefined, () => api.checkpointDetails(session, id!));
  useEffect(() => { setOpen(undefined); setError(''); }, [id]);
  useEffect(() => { setError(''); }, [request?.mode]);
  const mode = request?.mode;
  const restore = () => {
    if (!id || !mode || mode === 'review') return;
    setBusy(true); setError('');
    void api.restoreCheckpoint(session, id, mode).then(result => { onClose(); onRestored(result); }).catch(cause => setError(errorText(cause))).finally(() => setBusy(false));
  };
  return <Dialog open={!!request} onOpenChange={value => { if (!value && !busy) onClose(); }}><DialogPopup className="handwork-chat-dialog handwork-checkpoint" finalFocus={() => document.querySelector<HTMLElement>('[data-slot="prompt-bar-input"]')} data-mode={mode}>
    <DialogHeader><HandworkDialogCloth /><DialogTitle>{mode === 'before' ? 'Restore files to before this?' : mode === 'reply' ? 'Undo these changes?' : 'Changed by this reply'}</DialogTitle>
      <DialogDescription>{mode === 'before' ? 'Every file in the project goes back to how it was before this message, including edits made since by you or other chats. The conversation stays. You can undo this.'
        : mode === 'reply' ? 'Takes back only what this reply changed. If any of those lines have changed since, nothing is touched. You can undo this.' : 'Includes files changed by commands it ran.'}</DialogDescription></DialogHeader>
    <DialogBody>
      {(error || details.error) && <p role="alert" className="handwork-gh-error">{error || details.error}</p>}
      {mode !== 'before' && <>{!details.data && !details.error && <p role="status" className="handwork-changes-empty">Loading files…</p>}
        <ul className="handwork-gh-files">{details.data?.changes.map(file => { const { name, directory } = splitPath(file.path); return <li key={file.path} data-open={open === file.path || undefined}>
          <button type="button" className="handwork-gh-file" aria-expanded={open === file.path} title={file.path} onClick={() => setOpen(open === file.path ? undefined : file.path)}><ChevronDown aria-hidden /><span>{name}</span>{directory && <small>{directory}</small>}{file.binary ? <small>Binary</small> : <ChangeCounts added={file.added} removed={file.removed} />}</button>
          {open === file.path && <FileDiff api={api} session={session} id={id!} path={file.path} />}</li>; })}</ul></>}
    </DialogBody>
    <DialogFooter><Button type="button" variant="ghost" disabled={busy} onClick={onClose}>{mode === 'review' ? 'Close' : 'Cancel'}</Button>
      {mode === 'review' ? <Button type="button" onClick={() => onMode('reply')}>Undo changes…</Button> : <Button type="button" disabled={busy} onClick={restore}>{busy ? 'Restoring…' : mode === 'before' ? 'Restore files' : 'Undo changes'}</Button>}</DialogFooter>
  </DialogPopup></Dialog>;
}
