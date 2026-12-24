"use client";

import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, Camera, Code, Ellipsis, ExternalLink, Globe, MousePointerClick, Plus, RefreshCw, Trash2, X } from 'honestui/icons';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Menu, MenuItem, MenuPopup, MenuSeparator, MenuTrigger } from '@/components/ui/menu';
import type { Attachment, BrowserState, DesktopAPI, PickedElement } from '@/lib/desktop-api';
import { errorText } from '@/lib/use-git-repository';
import { useLoad } from '@/lib/use-load';

/** Anything of the app's own that can open over the page. */
const OVERLAYS = '[data-slot="menu-popup"], [data-slot="select-content"], [data-slot="dialog-popup"], [role="alertdialog"], .handwork-sidebar[data-peek], .handwork-sidebar[data-float]';
const pageName = (url: string) => { try { const { host, pathname } = new URL(url); return `${host}${pathname === '/' ? '' : pathname}`; } catch { return url; } };

/** What a clicked element was, in words the agent can use to find it. */
export function describeElement(picked: PickedElement) {
  return `On ${picked.url}, this element:\n- Selector: \`${picked.selector}\`${picked.text ? `\n- Text: ${picked.text}` : ''}${picked.style ? `\n- Style: ${picked.style.color} on ${picked.style.background}, ${picked.style.font}` : ''}\n\n\`\`\`html\n${picked.html}\n\`\`\`\n\n`;
}

/**
 * Web pages beside the chat. The page itself is drawn by the app over the empty box here,
 * so it is put away whenever a menu or dialog needs that space.
 */
export function HandworkBrowser({ api, state, hidden, onAttach, onInsert }: {
  api: DesktopAPI; state: BrowserState;
  /** Something else covers this panel, such as Settings. */
  hidden: boolean;
  onAttach: (file: Attachment) => void; onInsert: (text: string) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const [address, setAddress] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState<'' | 'capture' | 'pick'>('');
  const [blank, setBlank] = useState(false);
  const active = state.tabs.find(tab => tab.id === state.active);
  const empty = !active || blank;
  const targets = useLoad(empty ? 'targets' : undefined, () => api.browserTargets());
  useEffect(() => { setAddress(active?.url ?? ''); setError(''); setBlank(false); }, [active?.id, active?.url]);
  const go = (url: string, newTab = false) => { setError(''); void api.browserOpen(url, newTab || blank).then(() => setBlank(false)).catch(cause => setError(errorText(cause))); };
  const act = (task: Promise<unknown>) => void task.catch(cause => setError(errorText(cause)));

  const covered = hidden || empty || !!active?.error;
  useEffect(() => {
    let last = '', frame = 0;
    // The box moves without resizing when the sidebar slides or a sheet opens, so its place is read as frames pass.
    const place = () => {
      const rect = box.current?.getBoundingClientRect();
      const over = !rect || covered || rect.width < 40 || rect.height < 40 || [...document.querySelectorAll(OVERLAYS)].some(element => {
        const other = element.getBoundingClientRect();
        return other.width > 0 && other.left < rect.right && other.right > rect.left && other.top < rect.bottom && other.bottom > rect.top;
      });
      const bounds = over ? null : { x: Math.max(0, rect.left), y: Math.max(0, rect.top), width: rect.width, height: rect.height };
      const key = JSON.stringify(bounds);
      if (key !== last) { last = key; void api.browserPlace(bounds).catch(() => {}); }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => { cancelAnimationFrame(frame); void api.browserPlace(null).catch(() => {}); };
  }, [api, covered]);
  useEffect(() => () => { void api.browserCancelPick().catch(() => {}); }, [api]);

  async function capture() {
    setBusy('capture'); setError('');
    try { onAttach(await api.browserCapture()); } catch (cause) { setError(errorText(cause)); } finally { setBusy(''); }
  }
  async function pick() {
    if (busy === 'pick') { act(api.browserCancelPick()); return; }
    setBusy('pick'); setError('');
    try {
      const picked = await api.browserPick();
      if (picked) { if (picked.image) onAttach(picked.image); onInsert(describeElement(picked)); }
    } catch (cause) { setError(errorText(cause)); } finally { setBusy(''); }
  }
  return <div className="handwork-browser">
    {state.tabs.length > 0 && <div className="handwork-browser-tabs" role="tablist" aria-label="Pages">
      {state.tabs.map(tab => <div key={tab.id} className="handwork-browser-tab" data-active={tab.id === state.active && !blank || undefined}>
        <button type="button" role="tab" aria-selected={tab.id === state.active && !blank} title={tab.url} onClick={() => { setBlank(false); act(api.browserSelect(tab.id)); }}>{tab.title || pageName(tab.url) || 'New page'}</button>
        <button type="button" aria-label={`Close ${tab.title || 'page'}`} title="Close" onClick={() => act(api.browserClose(tab.id))}><X aria-hidden /></button>
      </div>)}
      <Button size="icon-sm" variant="ghost" aria-label="New page" title="New page" onClick={() => { setBlank(true); setAddress(''); }}><Plus aria-hidden /></Button>
    </div>}
    <form className="handwork-browser-bar" onSubmit={event => { event.preventDefault(); if (address.trim()) go(address.trim()); }}>
      <Button size="icon-sm" type="button" variant="ghost" aria-label="Back" title="Back" disabled={empty || !active?.back} onClick={() => act(api.browserAction('back'))}><ArrowLeft aria-hidden /></Button>
      <Button size="icon-sm" type="button" variant="ghost" aria-label="Forward" title="Forward" disabled={empty || !active?.forward} onClick={() => act(api.browserAction('forward'))}><ArrowRight aria-hidden /></Button>
      <Button size="icon-sm" type="button" variant="ghost" aria-label={active?.loading ? 'Stop loading' : 'Reload'} title={active?.loading ? 'Stop loading' : 'Reload'} disabled={empty} onClick={() => act(api.browserAction(active?.loading ? 'stop' : 'reload'))}>{active?.loading ? <X aria-hidden /> : <RefreshCw aria-hidden />}</Button>
      <Input aria-label="Address" placeholder="localhost:3000" spellCheck={false} value={address} onFocus={event => event.target.select()} onChange={event => setAddress(event.target.value)} />
      <Button size="icon-sm" type="button" variant="ghost" aria-label="Pick an element for the chat" title={busy === 'pick' ? 'Click something on the page, or press Escape' : 'Pick an element for the chat'} aria-pressed={busy === 'pick'} disabled={covered || busy === 'capture'} onClick={() => void pick()}><MousePointerClick aria-hidden /></Button>
      <Button size="icon-sm" type="button" variant="ghost" aria-label="Add a screenshot to the chat" title="Add a screenshot to the chat" disabled={covered || !!busy} onClick={() => void capture()}><Camera aria-hidden /></Button>
      <Menu>
        <MenuTrigger render={<Button size="icon-sm" type="button" variant="ghost" aria-label="Page options" title="Page options" />}><Ellipsis aria-hidden /></MenuTrigger>
        <MenuPopup align="end">
          <MenuItem disabled={empty} onClick={() => act(api.browserAction('external'))}><ExternalLink aria-hidden />Open in your browser</MenuItem>
          <MenuItem disabled={empty} onClick={() => act(api.browserAction('devtools'))}><Code aria-hidden />Developer tools</MenuItem>
          <MenuSeparator /><MenuItem onClick={() => act(api.browserClearData())}><Trash2 aria-hidden />Clear cookies and site data</MenuItem>
        </MenuPopup>
      </Menu>
    </form>
    {error && <p role="alert" className="handwork-gh-error">{error}</p>}
    <div ref={box} className="handwork-browser-page">
      {empty ? <div className="handwork-changes-clean"><Globe aria-hidden strokeWidth={1.5} /><p>Open a page beside the chat</p><span>Pick an element or take a screenshot to show the agent what you mean.</span>
        {targets.data && targets.data.length > 0 && <div className="handwork-browser-targets" role="group" aria-label="Running on this computer"><small>Running on this computer</small>{targets.data.slice(0, 6).map(target => <button key={target.url} type="button" title={target.url} onClick={() => go(target.url)}><span>{new URL(target.url).host}</span><small>{target.label}</small><ArrowRight aria-hidden /></button>)}</div>}
        {targets.data?.length === 0 && <Button size="sm" variant="outline" disabled={targets.loading} onClick={targets.reload}>Look for local servers again</Button>}</div>
        : active?.error ? <div className="handwork-changes-clean"><Globe aria-hidden strokeWidth={1.5} /><p>{active.error}</p><span>{pageName(active.url)}</span><Button size="sm" variant="outline" onClick={() => active.url ? go(active.url) : act(api.browserAction('reload'))}>Try again</Button></div> : null}
    </div>
  </div>;
}
