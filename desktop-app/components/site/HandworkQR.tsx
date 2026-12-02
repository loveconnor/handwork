import { useMemo } from 'react';
import QRCode from 'qrcode';
import { HandworkMark } from '@/components/site/HandworkMark';

/** A thread's width against a module. Thinner looks finer, but cameras start to miss it: 0.96 already drops reads. */
const THREAD = 0.98;
/** Threads lie one way for this many modules, then cross. */
const WEAVE = 8;

const round = (value: number) => Math.round(value * 100) / 100;
const pill = (x: number, y: number, w: number, h: number) => {
  const r = Math.min(w, h) / 2;
  return `M${round(x + r)} ${round(y)}h${round(w - r * 2)}a${r} ${r} 0 0 1 ${r} ${r}v${round(h - r * 2)}a${r} ${r} 0 0 1 ${-r} ${r}h${round(r * 2 - w)}a${r} ${r} 0 0 1 ${-r} ${-r}v${round(r * 2 - h)}a${r} ${r} 0 0 1 ${r} ${-r}z`;
};

/** Where the small eyes sit, by their centres: the same spacing the QR standard gives each size. */
function alignment(size: number) {
  const count = Math.floor((size - 17) / 28) + 2;
  if (size < 25) return [];
  const step = size === 145 ? 26 : Math.ceil((size - 13) / (2 * count - 2)) * 2;
  const at = [6, ...Array.from({ length: count - 1 }, (_, i) => size - 7 - i * step).reverse()];
  const last = at[at.length - 1];
  return at.flatMap(y => at.map(x => ({ x, y }))).filter(({ x, y }) => !(x === 6 && y === 6 || x === 6 && y === last || x === last && y === 6));
}

export function weave(text: string) {
  // The link is long, so the lightest correction keeps its modules large enough to read off a screen.
  const { size, data } = QRCode.create(text, { errorCorrectionLevel: 'L' }).modules;
  const hole = Math.round(size * 0.09) | 1;
  const from = (size - hole) / 2;
  const eyes = [[0, 0], [size - 7, 0], [0, size - 7]];
  const marks = alignment(size).filter(({ x, y }) => !(x + 3 > from && x - 2 < from + hole && y + 3 > from && y - 2 < from + hole));
  const dark = data.slice();
  const clear = (x: number, y: number, edge: number) => { for (let j = y; j < y + edge; j++) dark.fill(0, j * size + x, j * size + x + edge); };
  eyes.forEach(([x, y]) => clear(x, y, 7));
  marks.forEach(({ x, y }) => clear(x - 2, y - 2, 5));
  clear(from, from, hole);
  let threads = '';
  for (let by = 0; by < size; by += WEAVE) for (let bx = 0; bx < size; bx += WEAVE) {
    const across = (bx / WEAVE + by / WEAVE) % 2 === 0;
    const w = Math.min(WEAVE, size - bx), h = Math.min(WEAVE, size - by);
    for (let line = 0; line < (across ? h : w); line++) {
      const length = across ? w : h;
      for (let i = 0; i < length; i++) {
        const on = (at: number) => !!(across ? dark[(by + line) * size + bx + at] : dark[(by + at) * size + bx + line]);
        if (!on(i)) continue;
        let end = i + 1;
        while (end < length && on(end)) end++;
        const gap = (1 - THREAD) / 2, long = end - i - gap * 2;
        threads += across ? pill(bx + i + gap, by + line + gap, long, THREAD) : pill(bx + line + gap, by + i + gap, THREAD, long);
        i = end;
      }
    }
  }
  return { size, hole, from, eyes, marks, threads };
}

/** A QR code drawn as cloth: its modules run together into threads that cross every few squares. */
export function HandworkQR({ value, label }: { value: string; label: string }) {
  const { size, hole, from, eyes, marks, threads } = useMemo(() => weave(value), [value]);
  const tile = hole - 2;
  return <svg className="handwork-qr" viewBox={`0 0 ${size} ${size}`} role="img" aria-label={label}>
    <path className="handwork-qr-threads" d={threads} />
    <g className="handwork-qr-eyes">
      {eyes.map(([x, y]) => <g key={`${x},${y}`}><rect x={x + 0.5} y={y + 0.5} width={6} height={6} rx={1.6} strokeWidth={1} /><rect data-core x={x + 2} y={y + 2} width={3} height={3} rx={0.95} /></g>)}
      {marks.map(({ x, y }) => <g key={`${x},${y}`}><rect x={x - 1.5} y={y - 1.5} width={4} height={4} rx={1.1} strokeWidth={1} /><circle data-core cx={x + 0.5} cy={y + 0.5} r={0.56} /></g>)}
    </g>
    <foreignObject x={from + 1} y={from + 1} width={tile} height={tile}><span className="handwork-qr-mark" style={{ borderRadius: tile * 0.28 }}><HandworkMark /></span></foreignObject>
  </svg>;
}
