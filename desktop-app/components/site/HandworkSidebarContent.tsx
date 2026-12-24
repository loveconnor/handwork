"use client";
import { HoverTooltip } from "@/components/ui/tooltip";
import { useEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Archive, ArchiveRestore, ChevronDown, CornerDownRight, LoaderCircle, Plus, Ellipsis, Pencil, Pin, X, Trash2, AlarmClock, CheckCheck, Download, GitBranch, GitBranchPlus, GitFork, MailOpen, Sparkles, Undo2 } from 'honestui/icons';
import { WeaveSwatch } from '@/components/site/HandworkHeadline';
import { Button } from '@/components/ui/button';
import type { AttentionKind } from '@/lib/attention';
import { Menu, MenuTrigger, MenuPopup, MenuItem, MenuSeparator, MenuSub, MenuSubPopup, MenuSubTrigger } from '@/components/ui/menu';
import { CHAT_STATUSES, chatStatus, orderSidebarChats, readSidebarKeys, sidebarChatTime, visibleSidebarChats, type ChatStatus } from '@/lib/sidebar-chats';
import { isSettled, isSnoozed, snoozeChoices } from '@/lib/snooze';
import type { ChatPreference, Worktree } from '@/lib/desktop-api';

function storedKeys(key: string) {
  try { return readSidebarKeys(localStorage.getItem(key)); } catch { return []; }
}

type Chat = { id: string; label: string; workspace?: string; updatedAt?: string; pinned?: boolean; archived?: boolean };
const ROW_SELECTOR = '.handwork-chat-row, .handwork-recents-heading, .handwork-project-name, .handwork-show-more, .handwork-status-add';
const projectName = (project: string) => project.split(/[\\/]/).filter(Boolean).pop() || project;

function CollapsibleChats({ open, children }: { open: boolean; children: ReactNode }) {
  return <div className="handwork-sidebar-collapse" data-open={open} aria-hidden={!open} inert={!open}>
    <div className="handwork-sidebar-collapse-content">{children}</div>
  </div>;
}

export function HandworkSidebarContent({ layout = 'projects', attention, projects, sessions, activeSession, runningSession, runningSessions, unreadSessions, queuedSessions, busy, connecting, disabled, chatDisabled, onAdd, onNewProjectChat, onDeleteProject, onChat, openSessions, onRename, onPin, onArchive, onClose, onDelete, onDismissIssue, preferences = {}, worktrees, settleDays, onSettle, onSnooze, onUnread, onRetitle, onFork, onNewWorktree, onRemoveWorktree, onClone }: {
  layout?: 'projects' | 'status'; attention?: Map<string, AttentionKind>; projects: string[]; sessions: Chat[]; activeSession: string; runningSession: string; runningSessions?: Set<string>; unreadSessions: Set<string>; queuedSessions?: Map<string, number>; busy: boolean; connecting: boolean; disabled: boolean; chatDisabled: boolean;
  onAdd: () => void; onChat: (chat: Chat) => void;
  onNewProjectChat: (project: string) => void;
  onDeleteProject: (project: string) => void;
  onDismissIssue: (id: string) => void;
  preferences?: Record<string, ChatPreference>;
  /** Worktrees by folder. Their chats are listed under the project they came from. */
  worktrees?: Map<string, Worktree>; settleDays?: number;
  onSettle: (chat: Chat, settled: boolean) => void; onSnooze: (chat: Chat, until: number | null) => void; onUnread: (chat: Chat) => void;
  onRetitle: (chat: Chat) => void; onFork: (chat: Chat) => void;
  onNewWorktree: (project: string) => void; onRemoveWorktree: (worktree: Worktree) => void; onClone: () => void;
  openSessions: string[]; onRename: (chat: Chat) => void; onPin: (chat: Chat) => void; onArchive: (chat: Chat, archived: boolean) => void; onClose: (id: string) => void; onDelete: (chat: Chat) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() => new Set(storedKeys('handwork-sidebar-collapsed-v1')));
  const order = useRef(storedKeys('handwork-sidebar-order-v1'));
  const ordered = orderSidebarChats(sessions, order.current);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);
  useEffect(() => {
    order.current = ordered.map(chat => chat.id);
    try { localStorage.setItem('handwork-sidebar-order-v1', JSON.stringify(order.current)); } catch { /* Storage is optional. */ }
  }, [sessions]);
  useEffect(() => {
    try { localStorage.setItem('handwork-sidebar-collapsed-v1', JSON.stringify([...collapsed])); } catch { /* Storage is optional. */ }
  }, [collapsed]);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());
  // Archived chats leave Chats and Projects but stay one click away, and in search.
  const [archivedOpen, setArchivedOpen] = useState(false);
  const recentsOpen = !collapsed.has('recents');
  const [snoozedOpen, setSnoozedOpen] = useState(false);
  const homeOf = (chat: Chat) => chat.workspace ? worktrees?.get(chat.workspace)?.project ?? chat.workspace : '';
  // A snoozed chat steps aside until its time, unless it is the one on screen or it needs the person first.
  const snoozed = ordered.filter(chat => !chat.archived && chat.id !== activeSession && isSnoozed(preferences[chat.id], chat.updatedAt, now) && !(attention?.has(chat.id)));
  const away = new Set(snoozed.map(chat => chat.id));
  const active = ordered.filter(chat => !chat.archived && !away.has(chat.id));
  const archived = ordered.filter(chat => chat.archived);
  const normalChats = active.filter(chat => !chat.workspace);
  const emptyLabel = (archivedCount: number, fallback: string) => archivedCount ? 'All chats here are archived' : fallback;
  const toggle = (setter: typeof setCollapsed, key: string) => setter(current => { const next = new Set(current); if (next.has(key)) next.delete(key); else next.add(key); return next; });
  const shownChats = (chats: Chat[], group: string) => visibleSidebarChats(chats, expanded.has(group), activeSession, attention, runningSessions);
  const groupSignal = (chats: Chat[]) => {
    const waiting = chats.filter(chat => { const kind = attention?.get(chat.id); return kind && kind !== 'running'; }).length;
    const working = chats.filter(chat => runningSessions?.has(chat.id)).length;
    const unread = chats.filter(chat => unreadSessions.has(chat.id)).length;
    if (!waiting && !working && !unread) return null;
    const label = waiting ? `${waiting} need${waiting === 1 ? 's' : ''} you` : working ? `${working} working` : `${unread} unread`;
    return <span className="handwork-group-signal" data-needs={!!waiting || undefined} aria-label={label} title={label}>{waiting || working || unread}<span className="handwork-group-mark" data-kind={waiting ? 'needs' : working ? 'working' : 'unread'} aria-hidden>{waiting ? '!' : null}</span></span>;
  };
  // Arrow keys walk the list as one column (headings, chats, Show more), skipping folded groups,
  // so the sidebar reads like a list rather than a long run of Tab stops.
  const walk = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key) || event.altKey || event.metaKey || event.ctrlKey) return;
    const from = event.target as HTMLElement;
    if (!from.matches(ROW_SELECTOR)) return;
    const rows = [...event.currentTarget.querySelectorAll<HTMLElement>(ROW_SELECTOR)].filter(row => !row.closest('[inert]') && !(row as HTMLButtonElement).disabled && row.offsetParent !== null);
    const index = rows.indexOf(from);
    const next = event.key === 'Home' ? rows[0] : event.key === 'End' ? rows.at(-1) : rows[index + (event.key === 'ArrowDown' ? 1 : -1)];
    if (!next) return;
    event.preventDefault();
    next.focus();
    next.scrollIntoView({ block: 'nearest' });
  };
  /** `status` rows sit under what they need rather than their project, so they carry the project's weave and say why they are waiting. */
  const chatRow = (chat: Chat, group: string, status = false) => {
    const current = activeSession === chat.id && (status || (group === 'recents' ? !chat.workspace : group === 'archived' || group === 'snoozed' || homeOf(chat) === group));
    const running = runningSessions ? runningSessions.has(chat.id) : busy && runningSession === chat.id;
    const queued = queuedSessions?.get(chat.id) ?? 0;
    // Approvals, failures, and paused replies each look different from plain activity.
    const needs = attention?.get(chat.id);
    const flagged = needs && needs !== 'running' ? needs : undefined;
    const flagLabel = flagged === 'approval' ? 'Needs you: waiting for approval' : flagged === 'failed' ? 'Reply failed' : flagged === 'queue' ? 'Queue paused' : 'Reply paused';
    const unread = unreadSessions.has(chat.id) && !current;
    const worktree = chat.workspace ? worktrees?.get(chat.workspace) : undefined;
    const settled = isSettled(preferences[chat.id], chat.updatedAt);
    const state = flagged ? flagLabel : running ? 'Working' : unread ? 'New response' : 'Read';
    const reason = status && (flagged === 'approval' ? 'Approve' : flagged === 'failed' ? 'Failed' : flagged === 'queue' ? 'Queued' : flagged ? 'Paused' : unread ? 'New' : '');
    return <div key={`${group}-${chat.id}`} className={`handwork-chat-item ${current ? 'is-active' : ''}`} data-needs={flagged === 'approval' || undefined} data-unread={unread || undefined}>
    <Button className="handwork-chat-row" variant="ghost" size="sm" disabled={chatDisabled} title={`${(group === 'archived' || status) && chat.workspace ? `${chat.label} · ${projectName(chat.workspace)}` : chat.label}${worktree ? ` · ${worktree.branch}` : ''}${flagged ? ` · ${flagLabel}` : ''}`} aria-description={chat.archived ? "Archived chat" : chat.pinned ? "Pinned chat" : undefined} aria-current={current ? 'page' : undefined} onClick={() => onChat(chat)}>
      {status && <span className="handwork-chat-weave" data-general={!chat.workspace || undefined} aria-hidden><WeaveSwatch project={chat.workspace || ''} size={13} /></span>}
      {!flagged && (running || (unread && !reason)) ? <HoverTooltip content={state}><span className="handwork-chat-status" data-kind={running ? 'running' : 'unread'} role="img" aria-label={state}>{running ? <LoaderCircle aria-hidden width={14} height={14} className="motion-safe:animate-spin" /> : <span className="handwork-chat-unread" aria-hidden />}</span></HoverTooltip> : <span className="handwork-chat-status" aria-hidden />}
      <span className="handwork-chat-label">{chat.label}</span>
      {worktree && <GitBranch className="handwork-chat-pin" aria-label={`Worktree on ${worktree.branch}`} width={11} height={11} />}
      {chat.pinned && !chat.archived && <Pin className="handwork-chat-pin" aria-label="Pinned" width={11} height={11} />}
      {queued > 0 && <span className="handwork-chat-queued" aria-label={`${queued} queued messages`}><CornerDownRight aria-hidden />{queued}</span>}
      {/* Anything waiting on the person is one small dot where the time goes; the tooltip and label carry the detail. */}
      {reason ? <span className="handwork-chat-reason" data-kind={flagged === 'failed' ? 'danger' : flagged ? 'warning' : 'unread'} aria-label={state}>{reason}</span> : <span className={flagged ? 'handwork-chat-time handwork-chat-dot' : 'handwork-chat-time'} data-status={flagged || running || undefined} data-kind={flagged ? (flagged === 'failed' ? 'danger' : 'warning') : undefined} role={flagged ? 'img' : undefined} aria-label={flagged ? flagLabel : undefined} title={!flagged && chat.updatedAt ? new Date(chat.updatedAt).toLocaleString() : undefined}>{flagged ? <span aria-hidden /> : running ? (status ? '' : 'Working') : sidebarChatTime(chat.updatedAt, now)}</span>}
    </Button>
    <Menu>
      <MenuTrigger render={<Button className="handwork-chat-menu-trigger" variant="ghost" size="icon-sm" aria-label={`Options for ${chat.label}`} title="Chat options" disabled={disabled} />}><Ellipsis aria-hidden width={16} height={16} /></MenuTrigger>
      <MenuPopup align="start" side="right" sideOffset={6} className="handwork-chat-menu" aria-label={`Options for ${chat.label}`}>
        <div className="handwork-menu-keys">
          <MenuItem onClick={() => onRename(chat)}><Pencil aria-hidden />Rename</MenuItem>
          {!chat.archived && <MenuItem onClick={() => onPin(chat)}><Pin aria-hidden />{chat.pinned ? 'Unpin' : 'Pin'}</MenuItem>}
          {chat.archived ? <MenuItem onClick={() => onArchive(chat, false)}><ArchiveRestore aria-hidden />Restore</MenuItem>
            : <MenuItem disabled={running} onClick={() => onArchive(chat, true)}><Archive aria-hidden />Archive</MenuItem>}
        </div>
        {openSessions.includes(chat.id) && <MenuItem onClick={() => onClose(chat.id)}><X aria-hidden />Close tab</MenuItem>}
        {(flagged === 'failed' || flagged === 'interrupted') && <MenuItem onClick={() => onDismissIssue(chat.id)}><X aria-hidden />Dismiss status</MenuItem>}
        {!chat.archived && <>
          {status && <MenuItem disabled={running} onClick={() => onSettle(chat, !settled)}>{settled ? <Undo2 aria-hidden /> : <CheckCheck aria-hidden />}{settled ? 'Move back to Active' : 'Settle'}</MenuItem>}
          {away.has(chat.id) ? <MenuItem onClick={() => onSnooze(chat, null)}><AlarmClock aria-hidden />Stop snoozing</MenuItem>
            : <MenuSub><MenuSubTrigger><AlarmClock aria-hidden />Snooze</MenuSubTrigger><MenuSubPopup>{snoozeChoices(now).map(choice => <MenuItem key={choice.label} onClick={() => onSnooze(chat, choice.until)}>{choice.label}</MenuItem>)}</MenuSubPopup></MenuSub>}
          {!unread && !running && <MenuItem onClick={() => onUnread(chat)}><MailOpen aria-hidden />Mark as unread</MenuItem>}
          <MenuItem disabled={running} onClick={() => onRetitle(chat)}><Sparkles aria-hidden />Write a new title</MenuItem>
        </>}
        <MenuItem disabled={running} onClick={() => onFork(chat)}><GitFork aria-hidden />Continue in a new chat</MenuItem>
        <MenuSeparator />
        <MenuItem variant="destructive" disabled={running} onClick={() => onDelete(chat)}><Trash2 aria-hidden />Delete</MenuItem>
      </MenuPopup>
    </Menu>
  </div>;
  };
  const archivedSection = <>
    {snoozed.length > 0 && <section aria-label="Snoozed chats" className="handwork-archived-section">
      <Button variant="ghost" size="sm" className="handwork-recents-heading" aria-expanded={snoozedOpen} onClick={() => setSnoozedOpen(value => !value)}>
        <span className="handwork-archived-heading"><AlarmClock aria-hidden width={13} height={13} />Snoozed<span className="handwork-archived-count">{snoozed.length}</span></span>
        <ChevronDown className="handwork-section-chevron" aria-hidden width={13} height={13} />
      </Button>
      <CollapsibleChats open={snoozedOpen}><div className="handwork-recent-chats">{snoozed.map(chat => chatRow(chat, 'snoozed'))}</div></CollapsibleChats>
    </section>}
    {archived.length > 0 && <section aria-label="Archived chats" className="handwork-archived-section">
      <Button variant="ghost" size="sm" className="handwork-recents-heading" aria-expanded={archivedOpen} onClick={() => setArchivedOpen(value => !value)}>
        <span className="handwork-archived-heading"><Archive aria-hidden width={13} height={13} />Archived<span className="handwork-archived-count">{archived.length}</span></span>
        <ChevronDown className="handwork-section-chevron" aria-hidden width={13} height={13} />
      </Button>
      <CollapsibleChats open={archivedOpen}><div className="handwork-recent-chats">{archived.slice(0, expanded.has('archived') ? undefined : 5).map(chat => chatRow(chat, 'archived'))}
        {archived.length > 5 && <Button variant="ghost" size="sm" className="handwork-show-more" onClick={() => toggle(setExpanded, 'archived')}>{expanded.has('archived') ? 'Show fewer' : 'Show more'}</Button>}
      </div></CollapsibleChats>
    </section>}
  </>;
  if (layout === 'status') {
    const state = { attention, running: runningSessions, unread: unreadSessions, open: openSessions, now, settleDays, settled: new Set(active.filter(chat => isSettled(preferences[chat.id], chat.updatedAt)).map(chat => chat.id)) };
    const statuses = new Map(active.map(chat => [chat.id, chatStatus(chat, state)]));
    // Most urgent first within "Needs you": approvals, then failures and pauses, then unread replies.
    const urgency = (chat: Chat) => { const kind = attention?.get(chat.id); return kind === 'approval' ? 0 : kind && kind !== 'running' ? 1 : 2; };
    const sections = CHAT_STATUSES.map(item => {
      const chats = active.filter(chat => statuses.get(chat.id) === item.id);
      return { ...item, chats: item.id === 'needs' ? [...chats].sort((a, b) => urgency(a) - urgency(b)) : chats };
    });
    const [needs, working] = sections;
    const calm = !needs.chats.length && !working.chats.length && active.length > 0;
    // Settled is folded until asked for; the others are open until folded.
    const isOpen = (id: ChatStatus) => id === 'settled' ? collapsed.has('status:settled:open') : !collapsed.has(`status:${id}`);
    const flip = (id: ChatStatus) => toggle(setCollapsed, id === 'settled' ? 'status:settled:open' : `status:${id}`);
    const titles: Record<ChatStatus, string> = { needs: 'Needs you', working: 'Working', active: 'Active', settled: 'Settled' };
    const hints: Record<ChatStatus, string> = { needs: 'Approvals, failed or paused replies, and replies you haven’t read', working: 'Replies being written now', active: 'Open in a tab, pinned, or used recently', settled: 'Everything else' };
    return <div className="handwork-sidebar-groups" data-layout="status" onKeyDown={walk}>
      {calm && <p className="handwork-status-calm" role="status"><span aria-hidden />Nothing needs you</p>}
      {sections.map(section => {
        // Needs you and Working only appear when something is in them; Active and Settled always have a place.
        if (!section.chats.length && (section.id === 'needs' || section.id === 'working')) return null;
        const open = isOpen(section.id);
        const key = `status:${section.id}`;
        const shown = shownChats(section.chats, key);
        return <section key={section.id} aria-label={titles[section.id]} className="handwork-status-section" data-status={section.id}>
          <Button variant="ghost" size="sm" className="handwork-recents-heading handwork-status-heading" aria-expanded={open} title={hints[section.id]} onClick={() => flip(section.id)}>
            <span className="handwork-status-mark" data-status={section.id} aria-hidden />
            <span className="handwork-status-title">{titles[section.id]}</span>
            <span className="handwork-status-count" data-empty={!section.chats.length || undefined}>{section.chats.length}</span>
            <ChevronDown className="handwork-section-chevron" aria-hidden width={13} height={13} />
          </Button>
          <CollapsibleChats open={open}><div className="handwork-recent-chats">
            {shown.map(chat => chatRow(chat, key, true))}
            {!section.chats.length && <p className="handwork-status-empty">{section.empty}</p>}
            {(shown.length < section.chats.length || expanded.has(key) && section.chats.length > 5) && <Button className="handwork-show-more" variant="ghost" size="sm" onClick={() => toggle(setExpanded, key)}>{expanded.has(key) ? 'Show fewer' : `Show ${section.chats.length - shown.length} more`}</Button>}
          </div></CollapsibleChats>
        </section>;
      })}
      {!active.length && <p className="handwork-status-empty">No chats yet. Start one, or add a project to work in.</p>}
      <Button variant="ghost" size="sm" className="handwork-status-add" disabled={disabled} onClick={onAdd}><Plus aria-hidden width={14} height={14} />Add project</Button>
      <Button variant="ghost" size="sm" className="handwork-status-add" disabled={disabled} onClick={onClone}><Download aria-hidden width={14} height={14} />Clone a repository</Button>
      {archivedSection}
    </div>;
  }
  return <div className="handwork-sidebar-groups" onKeyDown={walk}>
    <span className="sr-only" role="status" aria-label={connecting ? 'Connecting to Handwork' : busy ? 'Working' : activeSession ? 'Native Handwork' : 'Not connected'}>{connecting ? 'Connecting to Handwork' : busy ? 'Working' : activeSession ? 'Native Handwork' : 'Not connected'}</span>
    {(normalChats.length > 0 || projects.length === 0) && <section aria-label="General chats">
      <Button variant="ghost" size="sm" className="handwork-recents-heading" aria-expanded={recentsOpen} onClick={() => toggle(setCollapsed, 'recents')}><ChevronDown className="handwork-section-chevron" aria-hidden width={12} height={12} /><span>General</span>{!recentsOpen && groupSignal(normalChats)}</Button>
      <CollapsibleChats open={recentsOpen}><div className="handwork-recent-chats">{shownChats(normalChats, 'recents').map(chat => chatRow(chat, 'recents'))}
        {!normalChats.length && <span className="handwork-sidebar-empty">{emptyLabel(archived.filter(chat => !chat.workspace).length, 'No chats outside projects yet')}</span>}
        {(shownChats(normalChats, 'recents').length < normalChats.length || expanded.has('recents') && normalChats.length > 5) && <Button variant="ghost" size="sm" className="handwork-show-more" onClick={() => toggle(setExpanded, 'recents')}>{expanded.has('recents') ? 'Show fewer' : 'Show more'}</Button>}
      </div></CollapsibleChats>
    </section>}
    <div className="handwork-sidebar-section-heading"><span>Projects</span><Menu>
      <MenuTrigger render={<Button variant="ghost" size="icon-sm" aria-label="Add project" title="Add project" disabled={disabled} />}><Plus aria-hidden width={15} height={15} /></MenuTrigger>
      <MenuPopup align="start" side="right" sideOffset={6} className="handwork-chat-menu" aria-label="Add project"><MenuItem onClick={onAdd}><Plus aria-hidden />Open a folder…</MenuItem><MenuItem onClick={onClone}><Download aria-hidden />Clone a repository…</MenuItem></MenuPopup>
    </Menu></div>
    {!projects.length && <Button variant="ghost" size="sm" className="handwork-sidebar-add" disabled={disabled} onClick={onAdd}><Plus aria-hidden width={14} height={14} />Add a project</Button>}
    {projects.map(project => {
      const chats = active.filter(chat => homeOf(chat) === project);
      const copies = [...worktrees?.values() ?? []].filter(item => item.project === project);
      const open = !collapsed.has(project);
      const shown = shownChats(chats, project);
      return <section key={project} aria-label={projectName(project)}>
        <div className="handwork-project-heading">
          <Button variant="ghost" size="sm" className="handwork-project-name" title={project} aria-expanded={open} onClick={() => toggle(setCollapsed, project)}><ChevronDown className="handwork-section-chevron" aria-hidden width={12} height={12} /><span>{projectName(project)}</span>{!open && groupSignal(chats)}</Button>
          <Menu>
            <MenuTrigger render={<Button className="handwork-project-menu-trigger" variant="ghost" size="icon-sm" aria-label={`Options for project ${projectName(project)}`} title="Project options" disabled={disabled} />}><Ellipsis aria-hidden width={16} height={16} /></MenuTrigger>
            <MenuPopup align="start" side="right" sideOffset={6} className="handwork-chat-menu" aria-label="Project options">
              <MenuItem onClick={() => onNewWorktree(project)}><GitBranchPlus aria-hidden />New worktree…</MenuItem>
              {copies.length > 0 && <MenuSub><MenuSubTrigger><GitBranch aria-hidden />Worktrees</MenuSubTrigger><MenuSubPopup>{copies.map(copy => <MenuSub key={copy.path}><MenuSubTrigger>{copy.branch}</MenuSubTrigger><MenuSubPopup>
                {!copy.missing && <MenuItem onClick={() => onNewProjectChat(copy.path)}><Plus aria-hidden />New chat</MenuItem>}
                <MenuItem variant="destructive" onClick={() => onRemoveWorktree(copy)}><Trash2 aria-hidden />Remove…</MenuItem>
              </MenuSubPopup></MenuSub>)}</MenuSubPopup></MenuSub>}
              <MenuSeparator />
              <MenuItem variant="destructive" onClick={() => onDeleteProject(project)}><Trash2 aria-hidden />Delete project</MenuItem>
            </MenuPopup>
          </Menu>
          <Button variant="ghost" size="icon-sm" aria-label={`New chat in ${projectName(project)}`} title="New chat in project" disabled={chatDisabled} onClick={() => onNewProjectChat(project)}><Plus aria-hidden width={16} height={16} /></Button>
        </div>
        <CollapsibleChats open={open}><div className="handwork-project-chats">{shown.map(chat => chatRow(chat, project))}
          {!chats.length && <span className="handwork-sidebar-empty">{emptyLabel(archived.filter(chat => homeOf(chat) === project).length, 'No chats yet')}</span>}
          {(shown.length < chats.length || expanded.has(project) && chats.length > 5) && <Button className="handwork-show-more" variant="ghost" size="sm" onClick={() => toggle(setExpanded, project)}>{expanded.has(project) ? 'Show fewer' : 'Show more'}</Button>}
        </div></CollapsibleChats>
      </section>;
    })}
    {archivedSection}
  </div>;
}
