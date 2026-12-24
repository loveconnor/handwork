"use client";

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { Plus, SquareTerminal, X } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { HandworkTerminal } from './HandworkTerminal';
import { ResizeHandle, useStoredSize } from './HandworkResizeHandle';
import type { DesktopAPI } from '@/lib/desktop-api';

type Shell = { key: string; id?: string; title: string; command?: string; ended?: boolean };
/** A command to run in a new terminal: a project action the person clicked. */
export type TerminalRun = { command: string; title: string; workspace: string; at: number };
/** Each project's terminals. Hiding the drawer or changing chats leaves them running. */
const shells = new Map<string, { list: Shell[]; active: string }>();
let handled = 0;

export function HandworkTerminalDrawer({ api, workspace, request, onClose, onError }: {
  api: DesktopAPI; workspace: string; request?: TerminalRun; onClose: () => void; onError: (message: string) => void;
}) {
  const [, redraw] = useState(0);
  const [height, setHeight] = useStoredSize('handwork.terminalHeight');
  const drawer = useRef<HTMLElement>(null);
  const state = shells.get(workspace) ?? { list: [], active: '' };
  const save = (list: Shell[], active: string) => { shells.set(workspace, { list, active }); redraw(value => value + 1); };
  const change = (key: string, patch: Partial<Shell>) => { const now = shells.get(workspace); if (now) save(now.list.map(item => item.key === key ? { ...item, ...patch } : item), now.active); };
  const open = (title: string, command?: string) => {
    const now = shells.get(workspace) ?? { list: [], active: '' };
    const shell: Shell = { key: crypto.randomUUID(), title, command };
    save([...now.list, shell], shell.key);
  };
  useEffect(() => {
    if (request && request.workspace === workspace && request.at > handled) { handled = request.at; open(request.title, request.command); }
    else if (!shells.get(workspace)?.list.length) open('Terminal');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [workspace, request]);
  function close(shell: Shell) {
    if (shell.id && !shell.ended) void api.closeTerminal(shell.id).catch(() => {});
    const list = state.list.filter(item => item.key !== shell.key);
    if (!list.length) { shells.delete(workspace); onClose(); return; }
    save(list, state.active === shell.key ? list[Math.max(0, state.list.indexOf(shell) - 1)].key : state.active);
  }
  const active = state.list.find(item => item.key === state.active) ?? state.list[0];
  return <section ref={drawer} className="handwork-drawer" aria-label="Terminal" style={height ? { '--handwork-drawer-height': `${height}px` } as CSSProperties : undefined}>
    <ResizeHandle className="handwork-drawer-resize" orientation="horizontal" direction={-1} label="Resize terminal" min={120} max={() => (drawer.current?.parentElement?.clientHeight ?? 700) - 260} measure={() => drawer.current?.getBoundingClientRect().height} onResize={setHeight} />
    <header><div role="tablist" aria-label="Terminals" className="handwork-drawer-tabs">{state.list.map(shell => <div key={shell.key} className="handwork-browser-tab" data-active={shell === active || undefined} data-ended={shell.ended || undefined}>
      <button type="button" role="tab" aria-selected={shell === active} title={shell.command || shell.title} onClick={() => save(state.list, shell.key)}><SquareTerminal aria-hidden />{shell.title}</button>
      <button type="button" aria-label={`Close ${shell.title}`} title={shell.ended ? 'Close' : 'Stop and close'} onClick={() => close(shell)}><X aria-hidden /></button></div>)}
      <Button size="icon-sm" variant="ghost" aria-label="New terminal" title="New terminal" onClick={() => open('Terminal')}><Plus aria-hidden /></Button></div>
      <Button size="icon-sm" variant="ghost" aria-label="Hide terminal" title="Hide. Terminals keep running." onClick={onClose}><X aria-hidden /></Button></header>
    <div className="handwork-drawer-body">{active && <HandworkTerminal key={active.key} api={api} workspace={workspace} terminalId={active.id} focused
      onOpened={(id, shell) => {
        change(active.key, { id, ...(active.command ? {} : { title: shell }) });
        // Typed into the person's own shell, so it reads and behaves as if they had run it.
        if (active.command) void api.writeTerminal(id, `${active.command}\r`).catch(cause => onError(String(cause)));
      }}
      onExit={() => change(active.key, { ended: true })} onError={onError} />}</div>
  </section>;
}
