"use client";

import type { AttentionKind } from '@/lib/attention';

export type ResumeItem = { id: string; label: string; detail: string; kind?: Exclude<AttentionKind, 'running'> | 'unread' | 'running' };

/** The last few chats, with whatever is waiting on the person first. */
export function HandworkResume({ items, disabled, onOpen }: { items: ResumeItem[]; disabled?: boolean; onOpen: (id: string) => void }) {
  if (!items.length) return null;
  return <nav className="handwork-resume" aria-labelledby="handwork-resume-title">
    <h3 id="handwork-resume-title">Pick up where you left off</h3>
    <ul>{items.map(item => <li key={item.id}>
      <button type="button" disabled={disabled} title={item.label} onClick={() => onOpen(item.id)}>
        <span className="handwork-resume-label">{item.label}</span>
        <span className="handwork-resume-detail" data-kind={item.kind}>{item.kind && <i aria-hidden />}<span>{item.detail}</span></span>
      </button>
    </li>)}</ul>
  </nav>;
}
