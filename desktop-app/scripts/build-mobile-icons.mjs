// The phone's icons, from the desktop's: the same cloth and mark, in the shapes iOS and Android ask for.
import { cp, readFile, rm } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = fileURLToPath(new URL('..', import.meta.url));
const source = path.join(root, 'electron', 'assets', 'Handwork.icon');
const images = path.join(root, 'mobile', 'assets', 'images');
const bundle = path.join(root, 'mobile', 'assets', 'app.icon');

await rm(bundle, { recursive: true, force: true });
await cp(source, bundle, { recursive: true, filter: file => !path.basename(file).startsWith('.DS_') });

const inner = async name => (await readFile(path.join(source, 'Assets', name), 'utf8')).replace(/<\?xml[^>]*>/, '');
const cloth = await inner('cloth.svg');
const mark = await inner('handwork.svg');
/** Both drawings are on the same square, so they stack. */
const nest = (svg, x, y, size) => svg.replace('<svg', `<svg x="${x}" y="${y}" width="${size}" height="${size}"`);
const threads = cloth.replace('fill="#fff"', 'fill="url(#thread)"');
const square = (edge, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${edge}" height="${edge}" viewBox="0 0 1024 1024"><defs>
<linearGradient id="sea" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#4682ff"/><stop offset="1" stop-color="#184ae0"/></linearGradient>
<linearGradient id="thread" x1="0" y1="0.7" x2="0" y2="1"><stop stop-color="#8cb8ff"/><stop offset="1" stop-color="#70a4ff"/></linearGradient></defs>${body}</svg>`;
const sea = '<rect width="1024" height="1024" fill="url(#sea)"/>';
// The gradient has to live in the same document as the threads that use it.
const draw = (edge, body) => sharp(Buffer.from(square(edge, body)), { density: 72 }).resize(edge, edge);
const save = (image, name) => image.png({ compressionLevel: 9 }).toFile(path.join(images, name));
const centred = (svg, size) => nest(svg, (1024 - size) / 2, (1024 - size) / 2, size);

/** A wider cloth than the desktop's, so there is more of it wherever the layer slides. */
function weave(cell, top) {
  const random = (x, y) => { let h = Math.imul(x * 374761393 + y * 668265263, 1) ^ 0x5bf03635; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
  let out = '';
  for (let y = 0; y * cell < 1024 - top + cell * 2; y++) for (let x = -1; x * cell < 1024; x++) {
    const cx = (x + 0.5) * cell, cy = top + (y + 0.5) * cell;
    const depth = (cy - (top + 14 * Math.cos(cx / 1024 * Math.PI * 4.2 + 0.6))) / 150;
    if (depth < 0 || depth < random(x, y) * 0.42 - 0.02) continue;
    const long = cell * 0.97, thin = Math.min(cell * 0.7, cell * (0.36 + 0.44 * Math.min(1, depth)));
    const [w, h] = (x + y) % 2 ? [thin, long] : [long, thin];
    out += `<rect x="${(cx - w / 2).toFixed(1)}" y="${(cy - h / 2).toFixed(1)}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" rx="${(thin / 2).toFixed(1)}"/>`;
  }
  return `<g fill="#7fadff">${out}</g>`;
}

// Opaque to its corners: the stores and older launchers round it themselves.
await save(draw(1024, sea + threads + mark).flatten({ background: '#2563ff' }), 'icon.png');
// Android crops to the middle two thirds, and shifts the layers apart as it moves.
await save(draw(512, sea + weave(38, 712)).flatten({ background: '#2563ff' }), 'android-icon-background.png');
await save(draw(512, centred(mark, 728)), 'android-icon-foreground.png');
await save(draw(432, centred(mark, 728)), 'android-icon-monochrome.png');
await save(draw(48, `<rect width="1024" height="1024" rx="232" fill="url(#sea)"/>${centred(mark, 1220)}`), 'favicon.png');
// The mark fills its frame: the splash screen gives it its size.
const drawn = await draw(1024, mark).png().toBuffer();
const glyph = await sharp(drawn).trim().resize(456, 456, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } }).toBuffer();
await save(sharp(glyph), 'splash-icon.png');
