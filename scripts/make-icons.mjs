#!/usr/bin/env node
// Generates the app's PNG icons (for installing on phones and desktops) without any
// image libraries: draws a cardamom pod on a green tile and encodes PNGs with node:zlib.
//
//   node scripts/make-icons.mjs        → public/icons/*.png
//
// Output is committed; re-run only if the design changes.

import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'icons');

const BG = [47, 107, 58]; // deep cardamom green
const POD = [181, 222, 132]; // pale green pod
const RIDGE = [111, 160, 62];
const SHINE = [230, 246, 210];
const STEM = [233, 243, 222];

// --- PNG encoding -----------------------------------------------------------------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(buf) {
  let c = 0xffffffff;
  for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}

function encodePng(size, rgba) {
  const header = Buffer.alloc(13);
  header.writeUInt32BE(size, 0);
  header.writeUInt32BE(size, 4);
  header[8] = 8; // bit depth
  header[9] = 6; // RGBA
  const raw = Buffer.alloc((size * 4 + 1) * size);
  for (let y = 0; y < size; y++) {
    raw[y * (size * 4 + 1)] = 0; // filter: none
    rgba.copy(raw, y * (size * 4 + 1) + 1, y * size * 4, (y + 1) * size * 4);
  }
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// --- Drawing (unit coordinates: 0..1 across the icon) -----------------------------

/** Pod: a lens (intersection of two circles), tilted. Returns a colour or null. */
function podColour(u, v, scale) {
  // Rotate around the centre by -28°.
  const a = (-28 * Math.PI) / 180;
  const cx = u - 0.5;
  const cy = v - 0.52;
  const x = (cx * Math.cos(a) - cy * Math.sin(a)) / scale;
  const y = (cx * Math.sin(a) + cy * Math.cos(a)) / scale;

  // Stem above the pod.
  if (Math.abs(x) < 0.018 && y < -0.3 && y > -0.4) return STEM;

  const halfLen = 0.32; // pod tip to centre
  const halfWidth = 0.13;
  const r = (halfLen * halfLen + halfWidth * halfWidth) / (2 * halfWidth);
  const d = r - halfWidth;
  const inside = (x - d) ** 2 + y * y < r * r && (x + d) ** 2 + y * y < r * r;
  if (!inside) return null;

  // Two ridges following the pod's curve, and a soft highlight.
  const ridgeOffset = halfWidth * 0.45 * Math.sqrt(Math.max(0, 1 - (y / halfLen) ** 2));
  if (Math.abs(Math.abs(x) - ridgeOffset) < 0.009) return RIDGE;
  if (x < -0.035 && x > -0.075 && Math.abs(y) < halfLen * 0.55) return SHINE;
  return POD;
}

/** Rounded-square tile (or full bleed for maskable icons). */
function insideTile(u, v, radius) {
  if (radius <= 0) return true;
  const dx = Math.max(radius - u, 0, u - (1 - radius));
  const dy = Math.max(radius - v, 0, v - (1 - radius));
  return dx * dx + dy * dy <= radius * radius;
}

function render(size, { radius, podScale }) {
  const SS = 4; // supersampling per axis
  const out = Buffer.alloc(size * size * 4);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      let r = 0;
      let g = 0;
      let b = 0;
      let alpha = 0;
      for (let sy = 0; sy < SS; sy++) {
        for (let sx = 0; sx < SS; sx++) {
          const u = (px + (sx + 0.5) / SS) / size;
          const v = (py + (sy + 0.5) / SS) / size;
          if (!insideTile(u, v, radius)) continue;
          const c = podColour(u, v, podScale) ?? BG;
          r += c[0];
          g += c[1];
          b += c[2];
          alpha += 1;
        }
      }
      const i = (py * size + px) * 4;
      if (alpha > 0) {
        out[i] = Math.round(r / alpha);
        out[i + 1] = Math.round(g / alpha);
        out[i + 2] = Math.round(b / alpha);
      }
      out[i + 3] = Math.round((alpha / (SS * SS)) * 255);
    }
  }
  return encodePng(size, out);
}

const ICONS = [
  // Regular icons: rounded tile, pod fills most of it.
  { file: 'icon-192.png', size: 192, radius: 0.22, podScale: 1 },
  { file: 'icon-512.png', size: 512, radius: 0.22, podScale: 1 },
  // Maskable: full-bleed background, pod inside the 80% safe zone (the OS crops the shape).
  { file: 'icon-maskable-512.png', size: 512, radius: 0, podScale: 0.78 },
  // iOS home screen: square (iOS rounds it), no transparency.
  { file: 'apple-touch-icon.png', size: 180, radius: 0, podScale: 0.9 },
];

await mkdir(OUT, { recursive: true });
for (const icon of ICONS) {
  const png = render(icon.size, icon);
  await writeFile(path.join(OUT, icon.file), png);
  console.log(`${icon.file}  ${icon.size}×${icon.size}  ${png.length.toLocaleString()} bytes`);
}
