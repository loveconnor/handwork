"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowUp, MessagesSquare, RotateCcw, Square } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { HandworkApproval } from './HandworkApproval';
import { HandworkProse } from './HandworkProse';
import { applyUpdate, emptyConversation, permissionFromEvent, record, text, type Conversation, type Permission } from '@/lib/desktop-state';
import type { DesktopAPI } from '@/lib/desktop-api';
import { errorText } from '@/lib/use-git-repository';

/** The side chat each chat last had, so closing the panel doesn't lose it. */
const remembered = new Map<string, string>();
/** Side chats that are replying. They keep going while the panel is closed. */
const running = new Set<string>();
const watchers = new Set<() => void>();
export function setSideChatRunning(id: string, value: boolean) {
  if (running.has(id) === value) return;
  if (value) running.add(id); else running.delete(id);
  for (const watcher of watchers) watcher();
}
const watch = (callback: () => void) => { watchers.add(callback); return () => { watchers.delete(callback); }; };
type Incoming = { method: string; params: Record<string, unknown>; event: Record<string, unknown> };

/**
 * A question asked beside the main chat. It knows what was said so far, runs in Ask mode, and
 * never adds to the main conversation. It is saved as a chat of its own.
 */
/** The last question handed over, so switching chats doesn't ask it again. */
let taken = 0;

export function HandworkSideChat({ api, parent, seed, disabled, onTurn, onOpenChat }: {
  api: DesktopAPI; parent: string; seed?: { text: string; at: number; send?: boolean }; disabled: boolean;
  /** A follow-up began (with its question) or ended (null), so the rest of the app can keep up. */
  onTurn: (id: string, question: string | null) => void; onOpenChat: (id: string) => void;
}) {
  const [id, setId] = useState(() => remembered.get(parent) ?? '');
  const [conversation, setConversation] = useState<Conversation>(emptyConversation);
  const [permissions, setPermissions] = useState<Permission[]>([]);
  const [draft, setDraft] = useState('');
  const replying = useSyncExternalStore(watch, () => running.has(id));
  const [sending, setSending] = useState(false);
  const busy = replying || sending;
  const [error, setError] = useState('');
  const [answering, setAnswering] = useState(false);
  const session = useRef(id);
  const early = useRef<Incoming[]>([]);
  const starting = useRef(false);
  const end = useRef<HTMLDivElement>(null);
  const field = useRef<HTMLTextAreaElement>(null);

  const receive = ({ method, params, event }: Incoming) => {
    if (params.sessionId !== session.current) return;
    if (method === 'session/update') { const update = record(params.update); if (update.sessionUpdate !== 'user_message_chunk') setConversation(current => applyUpdate(current, update)); }
    else if (method === 'session/request_permission') { const permission = permissionFromEvent(event); if (permission) setPermissions(current => [...current.filter(item => item.id !== permission.id), permission]); }
    else if (method === 'engine/permissions_cleared') setPermissions([]);
    else if (method === 'desktop/background-run' && params.running === false) { setSideChatRunning(session.current, false); setPermissions([]); }
  };
  useEffect(() => {
    if (session.current) void api.readSession(session.current).then(saved => setConversation(current => current.entries.length ? current : saved.updates.reduce<Conversation>((value, update) => applyUpdate(value, record(update)), emptyConversation()))).catch(() => {});
    return api.onEvent(raw => {
      const event = record(raw), incoming = { method: text(event.method), params: record(event.params), event };
      // The reply can begin before this panel hears which chat it belongs to.
      if (!session.current) { if (starting.current && incoming.params.sessionId) early.current.push(incoming); return; }
      receive(incoming);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [api]);
  useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [conversation, permissions.length]);
  useEffect(() => {
    field.current?.focus();
    if (!seed?.text || seed.at === taken) return;
    taken = seed.at;
    if (seed.send && !busy && !disabled) void ask(seed.text); else setDraft(seed.text);
  }, [seed]); // eslint-disable-line react-hooks/exhaustive-deps

  async function ask(text = draft) {
    const question = text.trim();
    if (!question || busy || disabled) return;
    setDraft(''); setSending(true); setError('');
    setConversation(current => ({ ...current, entries: [...current.entries, { id: `side-${crypto.randomUUID()}`, kind: 'user', text: question }] }));
    try {
      if (!session.current) {
        starting.current = true; early.current = [];
        const started = await api.startSideChat(parent, question);
        session.current = started.sessionId; setId(started.sessionId); remembered.set(parent, started.sessionId); setSideChatRunning(started.sessionId, true);
        for (const incoming of early.current.splice(0)) receive(incoming);
      } else {
        const target = session.current;
        onTurn(target, question);
        try { await api.prompt(question, [], target); } finally { onTurn(target, null); setPermissions([]); }
      }
    } catch (cause) { setError(errorText(cause)); setDraft(current => current || question); setConversation(current => ({ ...current, entries: current.entries.slice(0, current.entries.at(-1)?.kind === 'user' ? -1 : undefined) })); }
    finally { starting.current = false; setSending(false); }
  }
  async function answer(permissionId: string | number, option: string | null) {
    setAnswering(true);
    try { await api.respondPermission(permissionId, option, session.current); setPermissions(current => current.filter(item => item.id !== permissionId)); }
    catch (cause) { setError(errorText(cause)); } finally { setAnswering(false); }
  }
  function reset() {
    remembered.delete(parent); session.current = ''; setId(''); setConversation(emptyConversation()); setPermissions([]); setError(''); field.current?.focus();
  }
  const working = conversation.entries.findLast(entry => entry.kind === 'tool' && entry.status !== 'completed' && entry.status !== 'failed');
  return <div className="handwork-side">
    {id && <div className="handwork-side-bar"><Button size="xs" variant="ghost" disabled={busy} onClick={reset}><RotateCcw aria-hidden />Start over</Button><Button size="xs" variant="ghost" onClick={() => onOpenChat(id)}>Open as a full chat</Button></div>}
    <div className="handwork-side-log" role="log" aria-label="Side chat">
      {!conversation.entries.length && !busy && <div className="handwork-changes-clean"><MessagesSquare aria-hidden strokeWidth={1.5} /><p>Ask something on the side</p><span>It knows this chat so far, and won’t add to it or change files without asking.</span></div>}
      {conversation.entries.map(entry => entry.kind === 'user' ? <p key={entry.id} className="handwork-side-question">{entry.text}</p> : entry.kind === 'assistant' && entry.text ? <HandworkProse key={entry.id} text={entry.text} /> : null)}
      {permissions.map(permission => <HandworkApproval key={permission.id} permission={permission} answering={answering} onAnswer={option => void answer(permission.id, option)} />)}
      {busy && !permissions.length && <p role="status" className="handwork-side-status">{working?.title || (conversation.entries.at(-1)?.kind === 'assistant' ? 'Writing…' : 'Thinking…')}</p>}
      {error && <p role="alert" className="handwork-gh-error">{error}</p>}
      <div ref={end} />
    </div>
    <form className="handwork-side-form" onSubmit={event => { event.preventDefault(); void ask(); }}>
      <Textarea ref={field} aria-label="Ask on the side" placeholder={disabled ? 'Open a chat first' : 'Ask on the side…'} rows={2} value={draft} disabled={disabled} onChange={event => setDraft(event.target.value)} onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void ask(); } }} />
      {busy && id ? <Button type="button" size="icon-sm" aria-label="Stop" title="Stop" onClick={() => void api.cancel(id).catch(cause => setError(errorText(cause)))}><Square aria-hidden fill="currentColor" /></Button> : <Button type="submit" size="icon-sm" aria-label="Ask" title="Ask" disabled={!draft.trim() || busy || disabled}><ArrowUp aria-hidden /></Button>}
    </form>
  </div>;
}
