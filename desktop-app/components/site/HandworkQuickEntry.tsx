"use client";

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { ArrowUp, SquareDashedMousePointer, X } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { HandworkMark } from '@/components/site/HandworkMark';
import { applyAppearance, savedAppearance } from '@/lib/appearance';
import { ClothView, textures, type ClothPose, type Texture } from '@/lib/cloth';
import { weaveOf } from '@/lib/weave';
import type { Attachment } from '@/lib/desktop-api';
import { isMac } from '@/lib/saved-prompts';

const MAX_HEIGHT = 200;
/** The band of cloth the composer hangs from, as the dialogs do: whole behind the name, fraying into the card. */
const REST: ClothPose = { edge: 58, fray: 14, fold: 5, busy: 0 };
const errorText = (cause: unknown) => (cause instanceof Error ? cause.message : String(cause)).replace(/^Error invoking remote method '[^']+': (Error: )?/, '');

/** The compact composer shown by the global quick entry shortcut. */
export default function HandworkQuickEntry() {
  const api = typeof window !== 'undefined' ? window.handwork : undefined;
  const [text, setText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [capturing, setCapturing] = useState(false);
  const [error, setError] = useState('');
  const card = useRef<HTMLFormElement>(null);
  const input = useRef<HTMLTextAreaElement>(null);
  const cloth = useRef<HTMLDivElement>(null);
  const view = useRef<ClothView | null>(null);
  const [texture, setTexture] = useState<Texture | null>(null);

  // The cloth follows the main window's pattern and colour, and is rebuilt when either changes.
  useEffect(() => {
    const read = () => { const value = document.documentElement.dataset.backdrop ?? 'weave'; setTexture((textures as readonly string[]).includes(value) ? value as Texture : null); };
    read();
    const observer = new MutationObserver(read);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['data-backdrop'] });
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    const element = cloth.current, canvas = element?.querySelector('canvas');
    if (!texture || !element || !canvas) return;
    const colors = () => { const style = getComputedStyle(element); return { sea: style.getPropertyValue('--sea').trim(), deep: style.getPropertyValue('--sea-deep').trim() }; };
    try { view.current = new ClothView(canvas, { texture, ...colors(), pose: { ...REST, edge: 10 }, weave: weaveOf(''), interactive: true, seed: 7, onLost: () => element.removeAttribute('data-live') }); }
    catch { return; }
    element.setAttribute('data-live', '');
    view.current.set(REST);
    const recolor = new MutationObserver(() => requestAnimationFrame(() => { const { sea, deep } = colors(); view.current?.recolor(texture, sea, deep); }));
    recolor.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] });
    return () => { recolor.disconnect(); view.current?.destroy(); view.current = null; element.removeAttribute('data-live'); };
  }, [texture]);
  /** A beat of light from the hem: where the caret is while writing, the middle when it opens. */
  const beat = (force: number, across?: number) => {
    const width = cloth.current?.clientWidth ?? 0;
    view.current?.beat(across ?? width / 2, REST.edge, force);
  };

  useEffect(() => {
    document.documentElement.classList.add('handwork-quick-root');
    const sync = () => applyAppearance(savedAppearance());
    sync();
    // The main window owns appearance settings; storage events carry its changes here.
    window.addEventListener('storage', sync);
    const media = window.matchMedia('(prefers-color-scheme: dark)');
    media.addEventListener('change', sync);
    const unsubscribe = api?.onEvent(event => {
      if (event.method !== 'quick/show') return;
      sync(); setError('');
      view.current?.set({ ...REST, edge: 10 }, true);
      requestAnimationFrame(() => { input.current?.focus(); input.current?.select(); view.current?.set(REST); beat(1.1); });
    });
    input.current?.focus();
    return () => { window.removeEventListener('storage', sync); media.removeEventListener('change', sync); unsubscribe?.(); };
  }, [api]);

  useLayoutEffect(() => {
    const field = input.current;
    if (!field) return;
    field.style.height = '0px';
    field.style.height = `${Math.min(field.scrollHeight, MAX_HEIGHT)}px`;
    field.style.overflowY = field.scrollHeight > MAX_HEIGHT ? 'auto' : 'hidden';
  }, [text]);
  useEffect(() => {
    const element = card.current;
    if (!element || !api?.quickResize) return;
    const observer = new ResizeObserver(() => { void api.quickResize(element.getBoundingClientRect().height + 32).catch(() => {}); });
    observer.observe(element);
    return () => observer.disconnect();
  }, [api]);

  const canSend = !!api && !capturing && (text.trim().length > 0 || files.length > 0);
  async function submit() {
    if (!canSend) return;
    view.current?.set({ ...REST, busy: 1 });
    try { await api!.quickSubmit(text.trim(), files); setText(''); setFiles([]); setError(''); }
    catch (cause) { setError(errorText(cause)); }
    finally { view.current?.set(REST); }
  }
  async function capture() {
    if (!api || capturing) return;
    setCapturing(true); setError('');
    try { const shot = await api.quickCapture(); if (shot) setFiles(current => [...current, shot].slice(0, 10)); }
    catch (cause) { setError(errorText(cause)); }
    finally { setCapturing(false); requestAnimationFrame(() => input.current?.focus()); }
  }

  return <form ref={card} className="handwork-quick" aria-label="Quick entry" onSubmit={event => { event.preventDefault(); void submit(); }}
    onKeyDown={event => { if (event.key === 'Escape') { event.preventDefault(); void api?.quickDismiss(); } }}>
    <div ref={cloth} className="handwork-quick-cloth" aria-hidden><canvas /></div>
    <div className="handwork-quick-brand app-drag" aria-hidden><span className="handwork-quick-mark"><HandworkMark /></span><span>Handwork</span><span className="handwork-quick-where">New chat</span></div>
    <textarea ref={input} rows={1} value={text} aria-label="Ask Handwork" placeholder="Ask Handwork anything…" spellCheck
      onChange={event => {
        const grew = event.target.value.length - text.length;
        setText(event.target.value);
        // Each keystroke beats the loom, from roughly above the caret.
        const width = cloth.current?.clientWidth ?? 0, line = event.target.value.slice(0, event.target.selectionStart).split('\n').pop() ?? '';
        if (grew) beat(grew < 0 ? 0.35 : 0.8, Math.min(20 + line.length * 9.4, width - 30));
      }}
      onKeyDown={event => { if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) { event.preventDefault(); void submit(); } }} />
    {files.length > 0 && <ul className="handwork-quick-files" aria-label="Attachments">{files.map((file, index) => <li key={`${file.name}-${index}`}>
      {file.data && file.mimeType.startsWith('image/') && <img src={`data:${file.mimeType};base64,${file.data}`} alt="" />}
      <span>{file.name}</span>
      <Button variant="ghost" size="icon-sm" aria-label={`Remove ${file.name}`} onClick={() => setFiles(current => current.filter((_, position) => position !== index))}><X aria-hidden width={12} height={12} /></Button>
    </li>)}</ul>}
    {error && <p role="alert" className="handwork-quick-error">{error}</p>}
    <div className="handwork-quick-controls">
      <Button type="button" variant="ghost" size="sm" disabled={!api || capturing} onClick={() => void capture()}><SquareDashedMousePointer aria-hidden width={15} height={15} />{capturing ? 'Capturing…' : 'Screenshot'}</Button>
      <span className="handwork-quick-hint"><kbd>↵</kbd> opens a new chat · <kbd>Esc</kbd> closes</span>
      <Button type="submit" size="icon" className="handwork-quick-send" aria-label="Send to Handwork" title={isMac ? 'Send (↵)' : 'Send (Enter)'} disabled={!canSend}><ArrowUp aria-hidden strokeWidth={2} /></Button>
    </div>
  </form>;
}
