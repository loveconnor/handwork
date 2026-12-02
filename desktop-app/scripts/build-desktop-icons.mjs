import { execFile } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import sharp from 'sharp';

const exec = promisify(execFile);
const root = fileURLToPath(new URL('..', import.meta.url));
const assets = path.join(root, 'electron', 'assets');
// The cloth at the icon's foot: a plain weave that thickens as it goes down and stays clear of the mark.
function cloth() {
  const size = 1024, cell = 52, mark = { size: 572, lift: -42 };
  const scale = mark.size / 520, left = (size - mark.size) / 2, clear = 12 + cell / 2;
  const random = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1) ^ 0x5bf03635; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  const count = 2 * Math.ceil(size / cell / 2) + 1, start = (size - count * cell) / 2;
  let threads = '';
  for (let y = 0; y < count; y++) for (let x = 0; x < count; x++) {
    const cx = start + (x + 0.5) * cell, cy = start + (y + 0.5) * cell;
    const depth = (cy - (730 + 20 * Math.cos((cx - 512) / size * Math.PI * 1.9 + 1.2))) / 200;
    if (depth < 0 || depth < random(x, y) * 0.28 - 0.02) continue;
    const post = at => cx > left + at * scale - clear && cx < left + (at + 146) * scale + clear;
    if ((post(12) || post(362)) && cy < left + mark.lift + 512 * scale + clear) continue;
    const long = cell * 0.97, thin = Math.min(cell * 0.7, cell * (0.36 + 0.44 * Math.min(1, depth)));
    const [w, h] = (x + y) % 2 ? [thin, long] : [long, thin];
    threads += `<rect x="${(cx - w / 2).toFixed(1)}" y="${(cy - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(thin / 2).toFixed(1)}"/>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${size} ${size}"><g fill="#fff">${threads}</g></svg>`;
}
await writeFile(path.join(assets, 'Handwork.icon', 'Assets', 'cloth.svg'), cloth());
// The menu bar takes the mark alone, as a template it can tint.
const mark = (await readFile(path.join(assets, 'Handwork.icon', 'Assets', 'handwork.svg'), 'utf8')).replace('#fff', '#000');
for (const [edge, name] of [[18, 'trayTemplate.png'], [36, 'trayTemplate@2x.png']]) {
  const glyph = await sharp(Buffer.from(mark), { density: 288 }).trim().resize(Math.round(edge * 0.78), Math.round(edge * 0.78), { fit: 'inside' }).toBuffer({ resolveWithObject: true });
  await sharp({ create: { width: edge, height: edge, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: glyph.data }]).png().toFile(path.join(assets, name));
}
const { stdout } = await exec('xcode-select', ['-p']);
const tool = path.resolve(stdout.trim(), '../Applications/Icon Composer.app/Contents/Executables/ictool');
const temporary = await mkdtemp(path.join(os.tmpdir(), 'handwork-icons-'));
try {
  for (const [rendition, filename] of [['Default', 'handwork.png'], ['Dark', 'handwork-dark.png']]) {
    const rendered = path.join(temporary, filename);
    await exec(tool, [path.join(assets, 'Handwork.icon'), '--export-image', '--output-file', rendered,
      '--platform', 'macOS', '--rendition', rendition, '--width', '824', '--height', '824', '--scale', '1']);
    // Electron's development host needs a flattened icon with the legacy macOS safe area.
    await sharp(rendered).extend({ top: 100, bottom: 100, left: 100, right: 100,
      background: { r: 0, g: 0, b: 0, alpha: 0 } }).png().toFile(path.join(assets, filename));
  }
} finally {
  await rm(temporary, { recursive: true, force: true });
}
