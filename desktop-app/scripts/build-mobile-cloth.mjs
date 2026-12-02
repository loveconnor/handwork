// The frayed edge of the phone's cloth: the desktop's plain weave (lib/cloth.ts), drawn once as an alpha the app
// tints in its theme's colour. Each strip repeats sideways without a seam.
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const out = path.join(root, 'mobile', 'assets', 'images');
const SCALE = 3, COLS = 100;

const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;
const mod = (a, n) => ((a % n) + n) % n;
const hash = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1) ^ 0x27d4eb2d; h = Math.imul(h ^ (h >>> 15), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
/** Value noise that comes round again every `period` across. */
const noise = (x, y, period) => {
  const ix = Math.floor(x), iy = Math.floor(y), fx = smooth(0, 1, x - ix), fy = smooth(0, 1, y - iy);
  const at = (a, b) => hash(mod(a, period), b + 57);
  return mix(mix(at(ix, iy), at(ix + 1, iy), fx), mix(at(ix, iy + 1), at(ix + 1, iy + 1), fx), fy);
};
const thread = (x, y, long, thin) => Math.hypot(Math.max(Math.abs(x) - long, 0), y) - thin;

async function strip(name, { cell, height, edge, fray, fold, seed }) {
  const width = COLS * cell, w = width * SCALE, h = height * SCALE;
  const data = Buffer.alloc(w * h * 4, 255);
  const px = 0.5 / SCALE + 0.12;
  const k = cell / 6;
  const edgeAt = x => { const u = x / width * Math.PI * 2; return edge + fold * (Math.sin(u * 2 + seed) * 0.6 + Math.sin(u * 5 + seed * 2.3) * 0.4); };
  for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) / SCALE, y = (j + 0.5) / SCALE;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const lx = x - (cx + 0.5) * cell, ly = y - (cy + 0.5) * cell;
    const ax = (cx + 0.5) * cell, ay = (cy + 0.5) * cell;
    const depth = (edgeAt(ax) - ay) / fray;
    const ragged = (noise(cx * 0.11, cy * 0.11 + seed, 11) - 0.5) * 0.9 + (noise(cx * 0.37, cy * 0.37 + seed, 37) - 0.5) * 0.55;
    const whole = smooth(-1, 1, depth + ragged * 0.7);
    const roll = hash(cx + 7, cy + 11 + Math.round(seed * 10));
    const here = roll <= whole * 1.04 - 0.02;
    const faint = smooth(-1.9, 0.5, depth + ragged) * 0.6;
    const there = hash(cx + 31, cy + 3 + Math.round(seed * 10)) + 0.004 <= faint;
    const grow = mix(0.5, 1, smooth(0.1, 0.95, whole));
    const weft = mod(cx + cy, 2) === 1;
    const [u, v] = weft ? [lx, ly] : [ly, lx];
    const ink = 1 - smooth(-px, px, thread(u, v, 1.9 * k * grow, mix(0.9, 1.75, whole) * k));
    const solid = smooth(0.55, 1.9, (edgeAt(x) - y) / fray + ragged * 0.25);
    const strand = weft ? 1 : 0.86;
    let alpha = Math.max(here ? ink * strand : 0, there ? ink * 0.3 : 0);
    alpha = Math.max(alpha, here ? smooth(0.35, 1, whole) * 0.34 : 0);
    alpha = mix(alpha, 1, solid);
    if (y < 1.5) alpha = 1;
    data[(j * w + i) * 4 + 3] = Math.round(alpha * 255);
  }
  await sharp(data, { raw: { width: w, height: h, channels: 4 } }).png({ compressionLevel: 9, palette: false }).toFile(path.join(out, `${name}@3x.png`));
}

await mkdir(out, { recursive: true });
// Under a header, and under the landing's whole sheet.
await strip('cloth-fringe', { cell: 5, height: 40, edge: 17, fray: 8, fold: 3.2, seed: 1.7 });
await strip('cloth-hem', { cell: 6, height: 150, edge: 74, fray: 32, fold: 15, seed: 0.6 });

// The start screen's mark, woven: whole at the top, its weft coming out row by row toward the foot until only the
// warp is left. The app hangs each of those threads on from where this stops (WovenMark.tsx has the same numbers).
async function wovenMark({ cells, unpick, size }) {
  const w = size * SCALE, cell = size / cells, k = cell / 6, px = 0.5 / SCALE + 0.1;
  const shape = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 520 520" width="${w}" height="${w}"><rect x="12" y="8" width="146" height="640" rx="43"/><rect x="362" y="8" width="146" height="640" rx="43"/><path d="M 138 164 C 193 164, 226 160, 266 181 C 311 204, 316 246, 329 270 C 340 291, 349 298, 382 298 L 382 367 C 329 367, 293 349, 270 313 C 244 273, 235 231, 194 231 C 171 231, 153 238, 138 251 Z"/></svg>`;
  const inside = await sharp(Buffer.from(shape)).ensureAlpha().extractChannel(3).raw().toBuffer();
  const data = Buffer.alloc(w * w * 4, 255);
  for (let j = 0; j < w; j++) for (let i = 0; i < w; i++) {
    const x = (i + 0.5) / SCALE, y = (j + 0.5) / SCALE;
    const cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const lx = x - (cx + 0.5) * cell, ly = y - (cy + 0.5) * cell;
    // How far down the unpicked part this row is, and whether this stitch of weft has gone.
    const out = smooth(unpick[0], unpick[1], cy + (noise(cx * 0.3, cy * 0.3 + 5, 17) - 0.5) * 9);
    const gone = hash(cx + 3, cy + 71) < out;
    const held = inside[j * w + i] / 255;
    const weft = mod(cx + cy, 2) === 1;
    let alpha = 0;
    if (held) {
      const over = 1 - smooth(-px, px, thread(lx, ly, 2.0 * k, 1.9 * k));
      const up = 1 - smooth(-px, px, thread(ly, lx, 2.0 * k, mix(1.9, 1.0, smooth(0.35, 1, out)) * k));
      // Where the weft is out, the warp runs on straight, drawn thinner.
      const bare = 1 - smooth(-px, px, Math.abs(lx) - mix(1.5, 1.0, out) * k);
      const ink = mix(0.8, 0.92, out);
      alpha = weft ? (gone ? bare * ink : over) : up * ink;
      if (!weft && out > 0.3) alpha = Math.max(alpha, bare * ink);
      // The cloth's body, between the threads.
      if (!(weft && gone)) alpha = Math.max(alpha, 0.34 * Math.pow(1 - out, 2));
      alpha *= held;
    }
    data[(j * w + i) * 4 + 3] = Math.round(alpha * 255);
  }
  await sharp(data, { raw: { width: w, height: w, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(out, 'woven-mark@3x.png'));
}
await wovenMark({ cells: 52, unpick: [34, 49], size: 360 });

// The sheet it is woven into: one repeat of plain weave.
{
  const cell = 6, n = cell * 2 * SCALE, data = Buffer.alloc(n * n * 4, 255), px = 0.28;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i + 0.5) / SCALE, y = (j + 0.5) / SCALE, cx = Math.floor(x / cell), cy = Math.floor(y / cell);
    const lx = x - (cx + 0.5) * cell, ly = y - (cy + 0.5) * cell;
    const weft = (cx + cy) % 2 === 1;
    data[(j * n + i) * 4 + 3] = Math.round(255 * (1 - smooth(-px, px, thread(weft ? lx : ly, weft ? ly : lx, 1.9, 1.5))) * (weft ? 1 : 0.6));
  }
  await sharp(data, { raw: { width: n, height: n, channels: 4 } }).png({ compressionLevel: 9 }).toFile(path.join(out, 'cloth-ground@3x.png'));
}
