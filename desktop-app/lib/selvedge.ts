/** A stretch of the page, in pixels from the top of the conversation. */
export type Stretch = { top: number; bottom: number; kind: 'user' | 'reply' | 'work' };

/** At least this much page to a row, so a short chat has a short edge. */
const LEAST = 22;

/**
 * Lays the conversation out as rows of stitches: how many each row holds, and
 * how much of the page a row stands for. Long chats share out the room there is.
 */
export function weaveRows(stretches: Stretch[], total: number, room: number): { rows: number[]; per: number } {
  const per = Math.max(LEAST, total / Math.max(room, 1));
  const rows = new Array<number>(Math.max(Math.ceil(total / per - 0.001), 1)).fill(1); // Never bare: the hem runs its whole length.
  const fill = (stretch: Stretch, length: (row: number) => number) => {
    const last = Math.min(Math.max(Math.ceil(stretch.bottom / per) - 1, Math.floor(stretch.top / per)), rows.length - 1);
    for (let row = Math.max(Math.floor(stretch.top / per), 0); row <= last; row++) rows[row] = Math.max(rows[row], length(row));
  };
  for (const stretch of stretches) {
    if (stretch.kind === 'reply') fill(stretch, row => 2 + ((row * 7 + 3) % 5 < 2 ? 1 : 0));
  }
  // Last, so what was asked is never lost among the replies.
  for (const stretch of stretches) if (stretch.kind === 'user') fill(stretch, () => 5);
  return { rows, per };
}

/** The last of some ascending positions at or above a point; the first when none is. */
export function rowAt(tops: number[], point: number): number {
  let found = 0;
  tops.forEach((top, index) => { if (top <= point) found = index; });
  return found;
}

export function excerpt(text: string, limit: number): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  if (clean.length <= limit) return clean;
  const cut = clean.slice(0, limit), space = cut.lastIndexOf(' ');
  return `${cut.slice(0, space > limit * 0.65 ? space : limit).trim()}…`;
}
