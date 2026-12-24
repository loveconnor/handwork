"use client";

import { useEffect, useState } from 'react';
import { Bug, ChevronDown, FlaskConical, Hammer, ListChecks, Pencil, Play, Plus, Wrench } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Menu, MenuGroup, MenuGroupLabel, MenuItem, MenuPopup, MenuSeparator, MenuSub, MenuSubPopup, MenuSubTrigger, MenuTrigger } from '@/components/ui/menu';
import { Dialog, DialogBody, DialogDescription, DialogFooter, DialogHeader, DialogPopup, DialogTitle } from '@/components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { HandworkDialogCloth } from './HandworkDialogCloth';
import type { ActionIcon, DesktopAPI, ProjectAction } from '@/lib/desktop-api';
import { errorText } from '@/lib/use-git-repository';

export const ACTION_ICONS: Record<ActionIcon, { icon: typeof Play; label: string }> = {
  play: { icon: Play, label: 'Run' }, test: { icon: FlaskConical, label: 'Test' }, lint: { icon: ListChecks, label: 'Check' },
  configure: { icon: Wrench, label: 'Set up' }, build: { icon: Hammer, label: 'Build' }, debug: { icon: Bug, label: 'Debug' } };
const lastKey = (workspace: string) => `handwork.lastAction:${workspace}`;
const readLast = (workspace: string) => { try { return localStorage.getItem(lastKey(workspace)) ?? ''; } catch { return ''; } };

/** One click runs the project's usual command; the arrow lists the rest. Nothing runs by itself. */
export function ProjectActionsButton({ actions, workspace, onRun, onEdit }: { actions: ProjectAction[]; workspace: string; onRun: (action: ProjectAction) => void; onEdit: (action?: ProjectAction) => void }) {
  const [last, setLast] = useState(() => readLast(workspace));
  useEffect(() => { setLast(readLast(workspace)); }, [workspace]);
  if (!actions.length) return null;
  const first = actions.find(action => action.id === last) ?? actions.find(action => !action.setup) ?? actions[0];
  const run = (action: ProjectAction) => { setLast(action.id); try { localStorage.setItem(lastKey(workspace), action.id); } catch { /* Storage is optional. */ } onRun(action); };
  const Icon = ACTION_ICONS[first.icon].icon;
  const own = actions.filter(action => action.source === 'local');
  return <div className="handwork-run" role="group" aria-label="Project actions">
    <Button size="xs" variant="ghost" title={first.command} onClick={() => run(first)}><Icon aria-hidden width={13} height={13} />{first.name}</Button>
    <Menu>
      <MenuTrigger render={<Button size="icon-sm" variant="ghost" aria-label="More actions" title="More actions" />}><ChevronDown aria-hidden width={13} height={13} /></MenuTrigger>
      <MenuPopup align="end" sideOffset={6} className="handwork-header-menu">
        <MenuGroup><MenuGroupLabel>Run in the terminal</MenuGroupLabel>{actions.map(action => { const Item = ACTION_ICONS[action.icon].icon; return <MenuItem key={action.id} title={action.command} onClick={() => run(action)}><Item aria-hidden />{action.name}</MenuItem>; })}</MenuGroup>
        <MenuSeparator />
        <MenuItem onClick={() => onEdit()}><Plus aria-hidden />Add an action…</MenuItem>
        {own.length > 0 && <MenuSub><MenuSubTrigger><Pencil aria-hidden />Edit</MenuSubTrigger><MenuSubPopup>{own.map(action => <MenuItem key={action.id} onClick={() => onEdit(action)}>{action.name}</MenuItem>)}</MenuSubPopup></MenuSub>}
      </MenuPopup>
    </Menu>
  </div>;
}

/** Adds or edits an action kept on this computer. Shared ones live in the project's handwork.json. */
export function ProjectActionDialog({ api, workspace, editing, onClose, onSaved }: { api: DesktopAPI; workspace: string; editing?: { action?: ProjectAction }; onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState(''); const [command, setCommand] = useState(''); const [preview, setPreview] = useState('');
  const [icon, setIcon] = useState<ActionIcon>('play'); const [setup, setSetup] = useState(false);
  const [busy, setBusy] = useState(false); const [error, setError] = useState('');
  const action = editing?.action;
  useEffect(() => { if (!editing) return; setName(action?.name ?? ''); setCommand(action?.command ?? ''); setPreview(action?.previewUrl ?? ''); setIcon(action?.icon ?? 'play'); setSetup(action?.setup ?? false); setError(''); }, [editing]); // eslint-disable-line react-hooks/exhaustive-deps
  const finish = async (task: () => Promise<unknown>) => { setBusy(true); setError(''); try { await task(); onSaved(); onClose(); } catch (cause) { setError(errorText(cause)); } finally { setBusy(false); } };
  return <Dialog open={!!editing} onOpenChange={open => { if (!open && !busy) onClose(); }}><DialogPopup className="handwork-chat-dialog handwork-form-dialog" finalFocus={() => document.querySelector<HTMLElement>('[data-slot="prompt-bar-input"]')}>
    <form onSubmit={event => { event.preventDefault(); void finish(() => api.saveProjectAction(workspace, { ...(action ? { id: action.id } : {}), name: name.trim(), command: command.trim(), icon, setup, previewUrl: preview.trim() })); }}>
      <DialogHeader><HandworkDialogCloth /><DialogTitle>{action ? 'Edit action' : 'Add an action'}</DialogTitle><DialogDescription>A command you run often, one click away. It runs in the project’s terminal, only when you click it.</DialogDescription></DialogHeader>
      <DialogBody className="handwork-form-fields">
        <label>Name<Input value={name} maxLength={80} required placeholder="Start the app" onChange={event => setName(event.target.value)} /></label>
        <label>Command<Input className="handwork-form-mono" value={command} maxLength={2000} required placeholder="npm run dev" spellCheck={false} onChange={event => setCommand(event.target.value)} /></label>
        <label>Kind<Select value={icon} onValueChange={value => { if (value) setIcon(value as ActionIcon); }}><SelectTrigger size="sm" aria-label="Kind"><SelectValue>{ACTION_ICONS[icon].label}</SelectValue></SelectTrigger><SelectContent>{Object.entries(ACTION_ICONS).map(([id, item]) => <SelectItem key={id} value={id}>{item.label}</SelectItem>)}</SelectContent></Select></label>
        <label>Page to open afterwards<Input type="url" value={preview} placeholder="Optional, such as http://localhost:3000" onChange={event => setPreview(event.target.value)} /></label>
        <label className="handwork-gh-check"><Checkbox checked={setup} onCheckedChange={value => setSetup(value === true)} />Offer it when making a worktree</label>
        {error && <p role="alert" className="handwork-gh-error">{error}</p>}
      </DialogBody>
      <DialogFooter>{action ? <Button type="button" variant="ghost" disabled={busy} onClick={() => void finish(() => api.deleteProjectAction(workspace, action.id))}>Delete</Button> : <Button type="button" variant="ghost" disabled={busy} onClick={onClose}>Cancel</Button>}<Button type="submit" disabled={busy || !name.trim() || !command.trim()}>{busy ? 'Saving…' : 'Save'}</Button></DialogFooter>
    </form>
  </DialogPopup></Dialog>;
}
