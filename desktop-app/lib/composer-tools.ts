import type { Attachment } from './desktop-api';

/** Pasted text at least this long becomes an attachment, so the message stays readable. */
export const LARGE_PASTE = 32 * 1024;
export const isLargePaste = (text: string) => text.length >= LARGE_PASTE || new TextEncoder().encode(text).length >= LARGE_PASTE;

const bytes = (text: string) => new TextEncoder().encode(text).length;
/** Text that travels with a message as a file rather than in it. */
export function textAttachment(name: string, text: string, mimeType = 'text/plain'): Attachment {
  return { name, mimeType, size: bytes(text), uri: `attachment:///${crypto.randomUUID()}/${encodeURIComponent(name)}`, text };
}

/** Selected reply text as a Markdown quote, ready to answer under. */
export function quoteText(text: string): string {
  return `${text.trim().split('\n').map(line => `> ${line}`.trimEnd()).join('\n')}\n\n`;
}

/** Notes on diff lines, as one message the agent can act on. */
export type DiffComment = { id: string; path: string; line: number; side: 'added' | 'removed' | 'context'; code: string; text: string };
export function reviewMessage(comments: DiffComment[]): string {
  const files = new Map<string, DiffComment[]>();
  for (const comment of comments) files.set(comment.path, [...files.get(comment.path) ?? [], comment]);
  // Sent as an ordinary message, so it has to read well without Markdown.
  return `Please address ${comments.length === 1 ? 'this review note' : 'these review notes'}:\n\n${[...files].flatMap(([path, items]) => [...items].sort((a, b) => a.line - b.line)
    .map(item => `${path}, ${item.side === 'removed' ? 'removed line' : 'line'} ${item.line}${item.code.trim() ? `\n> ${item.code.trim().slice(0, 160)}` : ''}\n${item.text.trim()}`)).join('\n\n')}`;
}

/** Drafts set aside for later, newest first. Kept on this computer only. */
export type StashedDraft = { id: string; text: string; at: number };
export const MAX_STASH = 20;
export function readStash(value: string | null): StashedDraft[] {
  try {
    const parsed: unknown = JSON.parse(value ?? '[]');
    return Array.isArray(parsed) ? parsed.filter((item): item is StashedDraft => !!item && typeof item.id === 'string' && typeof item.text === 'string' && !!item.text.trim() && Number.isFinite(item.at)).slice(0, MAX_STASH) : [];
  } catch { return []; }
}
export const addToStash = (stash: StashedDraft[], text: string, at: number, id: string) =>
  [{ id, text, at }, ...stash.filter(item => item.text !== text)].slice(0, MAX_STASH);

/** Moves a queued message one place. */
export function moveItem<T extends { id: string }>(items: T[], id: string, by: 1 | -1): T[] {
  const from = items.findIndex(item => item.id === id), to = from + by;
  if (from < 0 || to < 0 || to >= items.length) return items;
  const next = [...items];
  [next[from], next[to]] = [next[to], next[from]];
  return next;
}
