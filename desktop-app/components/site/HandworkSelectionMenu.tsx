"use client";

import { useEffect, useState } from 'react';
import { MessagesSquare, Quote } from 'honestui/icons';

/** Selecting words in the conversation offers to quote them, or to ask about them on the side. */
export function HandworkSelectionMenu({ onQuote, onAside }: { onQuote: (text: string) => void; onAside?: (text: string) => void }) {
  const [place, setPlace] = useState<{ text: string; x: number; y: number }>();
  useEffect(() => {
    const read = () => {
      const selection = window.getSelection();
      const text = selection && !selection.isCollapsed ? selection.toString().trim() : '';
      const node = selection?.anchorNode, element = node instanceof Element ? node : node?.parentElement;
      if (!text || text.length > 20_000 || !element?.closest('.handwork-transcript') || element.closest('textarea, input, [contenteditable="true"]')) { setPlace(undefined); return; }
      const rect = selection!.getRangeAt(0).getBoundingClientRect();
      if (!rect.width && !rect.height) { setPlace(undefined); return; }
      setPlace({ text, x: Math.min(window.innerWidth - 110, Math.max(110, rect.left + rect.width / 2)), y: Math.max(64, rect.top - 8) });
    };
    // Shown once the selection is made, not while it is being dragged out.
    const settle = () => setTimeout(read, 0);
    const changed = () => { if (window.getSelection()?.isCollapsed) setPlace(undefined); };
    const away = () => setPlace(undefined);
    document.addEventListener('pointerup', settle); document.addEventListener('keyup', settle);
    document.addEventListener('selectionchange', changed); document.addEventListener('scroll', away, true); window.addEventListener('blur', away);
    return () => { document.removeEventListener('pointerup', settle); document.removeEventListener('keyup', settle); document.removeEventListener('selectionchange', changed); document.removeEventListener('scroll', away, true); window.removeEventListener('blur', away); };
  }, []);
  if (!place) return null;
  const use = (action: (text: string) => void) => { action(place.text); window.getSelection()?.removeAllRanges(); setPlace(undefined); };
  return <div className="handwork-selection-menu" role="toolbar" aria-label="Selected text" style={{ left: place.x, top: place.y }} onPointerDown={event => event.preventDefault()}>
    <button type="button" onClick={() => use(onQuote)}><Quote aria-hidden />Quote</button>
    {onAside && <button type="button" onClick={() => use(onAside)}><MessagesSquare aria-hidden />Ask on the side</button>}
  </div>;
}
