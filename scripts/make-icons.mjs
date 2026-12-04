// Genera los iconos PNG de la PWA sin dependencias (rasterizador mínimo + PNG con zlib).
import { writeFileSync, mkdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deflateSync } from 'node:zlib';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outDir = join(root, 'public', 'icons');
mkdirSync(outDir, { recursive: true });

const BG = [15, 118, 110]; // #0f766e
const FG = [255, 255, 255];
const ACC = [245, 158, 11]; // #f59e0b

// Coordenadas normalizadas 0..1. scale < 1 deja margen (icono "maskable").
function shade(x, y, scale, rounded) {
  if (rounded) {
    const r = 0.22, cx = Math.min(Math.max(x, r), 1 - r), cy = Math.min(Math.max(y, r), 1 - r);
    if ((x - cx) ** 2 + (y - cy) ** 2 > r * r) return null;
  }
  const u = (x - 0.5) / scale + 0.5, v = (y - 0.5) / scale + 0.5;
  // Chincheta: círculo + punta triangular
  const cx = 0.5, cy = 0.42, R = 0.24;
  const d = Math.hypot(u - cx, v - cy);
  const tipY = 0.86;
  let inPin = d <= R;
  if (!inPin && v > cy && v <= tipY) {
    const half = R * (1 - (v - cy) / (tipY - cy)) * 0.92;
    inPin = Math.abs(u - cx) <= half;
  }
  if (inPin) {
    if (d <= R * 0.42) return ACC;
    return FG;
  }
  return BG;
}

function render(size, { scale = 1, rounded = false } = {}) {
  const S = 4; // supersampling 4x4
  const px = Buffer.alloc(size * size * 4);
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0;
      for (let sy = 0; sy < S; sy++)
        for (let sx = 0; sx < S; sx++) {
          const c = shade((x + (sx + 0.5) / S) / size, (y + (sy + 0.5) / S) / size, scale, rounded);
          if (c) { r += c[0]; g += c[1]; b += c[2]; a++; }
        }
      const i = (y * size + x) * 4;
      if (a) { px[i] = r / a; px[i + 1] = g / a; px[i + 2] = b / a; }
      px[i + 3] = (a / (S * S)) * 255;
    }
  return png(size, size, px);
}

const CRC = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
const crc32 = (buf) => {
  let c = -1;
  for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
};
function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const td = Buffer.concat([Buffer.from(type), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
  return Buffer.concat([len, td, crc]);
}
function png(w, h, rgba) {
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8 bits, RGBA
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4);
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ]);
}

writeFileSync(join(outDir, 'icon-192.png'), render(192, { rounded: true }));
writeFileSync(join(outDir, 'icon-512.png'), render(512, { rounded: true }));
writeFileSync(join(outDir, 'maskable-512.png'), render(512, { scale: 0.75 }));
writeFileSync(join(outDir, 'apple-touch-icon.png'), render(180, { scale: 0.85 }));
writeFileSync(
  join(root, 'public', 'favicon.svg'),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#0f766e"/><path d="M50 86 L28 48 A24 24 0 1 1 72 48 Z" fill="#fff"/><circle cx="50" cy="42" r="10" fill="#f59e0b"/></svg>`,
);
console.log('Iconos generados en public/icons');
