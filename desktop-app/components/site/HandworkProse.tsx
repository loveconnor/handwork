"use client";

import { Markdown } from 'honestui/ai/markdown';
import { sourceUrl } from '@/lib/reply-sources';

/** Markdown written by someone else, such as a pull request: links open in the browser, and images are named, not loaded. */
export function HandworkProse({ text }: { text: string }) {
  return <div className="handwork-prose" onClick={event => {
    const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (!anchor) return;
    event.preventDefault();
    const url = sourceUrl(anchor.getAttribute('href') ?? undefined);
    if (url) window.open(url, '_blank', 'noopener,noreferrer');
  }}><Markdown syntaxHighlighting syntaxPalette="violet" components={{ img: ({ alt }) => alt ? <span className="handwork-prose-image">{alt}</span> : null }}>{text}</Markdown></div>;
}
