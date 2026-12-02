/**
 * Every project has a weave of its own, drawn from its folder's path: the same
 * folder always comes out the same, so a glance at the cloth says where you are.
 */
export type Weave = {
  /** Which threads pass over: an index into the drafts below. */
  draft: number;
  /** How the edge folds: three phases and a lean. */
  fold: readonly [number, number, number, number];
};

const DRAFTS = 11;
/** The plain weave of a chat outside any project. */
export const plainWeave: Weave = { draft: 0, fold: [0, 0, 0, 0] };

function hash(text: string) {
  let value = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 0x01000193);
  // Short paths differ by a letter or two; mix so that they land far apart.
  value = Math.imul(value ^ (value >>> 15), 0x85ebca6b);
  value = Math.imul(value ^ (value >>> 13), 0xc2b2ae35);
  return (value ^ (value >>> 16)) >>> 0;
}

export function weaveOf(project: string): Weave {
  const path = project.replace(/[\\/]+$/, '');
  if (!path) return plainWeave;
  const value = hash(path);
  const turn = (shift: number) => ((value >>> shift) & 255) / 255 * Math.PI * 2;
  return { draft: 1 + value % (DRAFTS - 1), fold: [turn(3), turn(11), turn(19), ((value >>> 24) / 255 - 0.5) * 1.2] };
}

const wrap = (value: number, size: number) => ((value % size) + size) % size;

/** Whether the thread lying along x passes over at this crossing. The cloth's shader draws the same drafts. */
export function weftOver(draft: number, x: number, y: number) {
  switch (draft) {
    // Twill: each row steps one along, so the cloth runs in diagonals.
    case 1: return wrap(x + y, 4) < 2;
    // Herringbone: a twill that turns back every eight threads.
    case 2: return wrap((wrap(x, 16) < 8 ? x : 15 - x) + y, 4) < 2;
    // Basket: two threads travel together.
    case 3: return wrap(Math.floor(x / 2) + Math.floor(y / 2), 2) === 0;
    // Diamonds: a twill turned in both directions.
    case 4: return wrap(Math.abs(wrap(x, 10) - 5) + Math.abs(wrap(y, 10) - 5), 4) < 2;
    // Rib: long floats in pairs of rows.
    case 5: return wrap(x + 3 * Math.floor(y / 2), 6) < 4;
    // Steep twill: three over, one under, climbing the other way.
    case 6: return wrap(x - y, 4) < 3;
    // Herringbone on its side.
    case 7: return wrap((wrap(y, 16) < 8 ? y : 15 - y) + x, 6) < 3;
    // A wide basket.
    case 8: return wrap(Math.floor(x / 4) + Math.floor(y / 4), 2) === 0;
    // Great diamonds.
    case 9: return wrap(Math.abs(wrap(x, 18) - 9) + Math.abs(wrap(y, 18) - 9), 6) < 3;
    // Rib on its side.
    case 10: return wrap(y + 3 * Math.floor(x / 2), 6) >= 4;
    default: return wrap(x + y, 2) === 0;
  }
}
