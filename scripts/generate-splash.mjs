import { deflateSync } from "node:zlib";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = join(root, "public/splash");
mkdirSync(outDir, { recursive: true });

const crcTable = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  crcTable[i] = c >>> 0;
}
function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}
function chunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, "ascii");
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

// Minimal 5x7 bitmap glyphs for 'C' and 'L'
const GLYPH_C = ["01110", "10001", "10000", "10000", "10000", "10001", "01110"];
const GLYPH_L = ["10000", "10000", "10000", "10000", "10000", "10000", "11111"];

function renderSplashPng(width, height) {
  // Use indexed/RGB PNG (colorType 2 = RGB, 3 bytes/px) for tiny deterministic output
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  const bgR = 0x10, bgG = 0x12, bgB = 0x0f;
  const fillR = 0x29, fillG = 0x33, fillB = 0x18; // ~14% #c6ff4a over #10120f
  const accR = 0xc6, accG = 0xff, accB = 0x4a;
  const borderR = 0x43, borderG = 0x54, borderB = 0x1f;

  // Fill background
  for (let y = 0; y < height; y++) {
    const rowStart = y * rowSize;
    raw[rowStart] = 0;
    for (let x = 0; x < width; x++) {
      const i = rowStart + 1 + x * 3;
      raw[i] = bgR;
      raw[i + 1] = bgG;
      raw[i + 2] = bgB;
    }
  }

  const boxSize = Math.round(Math.min(width, height) * 0.14);
  const radius = Math.round(boxSize * 0.24);
  const borderW = Math.max(2, Math.round(boxSize * 0.03));
  const cx = Math.floor(width / 2);
  const cy = Math.floor(height / 2);
  const left = cx - Math.floor(boxSize / 2);
  const top = cy - Math.floor(boxSize / 2);
  const right = left + boxSize;
  const bottom = top + boxSize;

  const setPx = (x, y, r, g, b) => {
    if (x < 0 || x >= width || y < 0 || y >= height) return;
    const i = y * rowSize + 1 + x * 3;
    raw[i] = r;
    raw[i + 1] = g;
    raw[i + 2] = b;
  };

  for (let y = top; y < bottom; y++) {
    for (let x = left; x < right; x++) {
      const dx = Math.max(left + radius - x, 0, x - (right - 1 - radius));
      const dy = Math.max(top + radius - y, 0, y - (bottom - 1 - radius));
      const dist = Math.hypot(dx, dy);
      if (dist > radius) continue;
      const isBorder = dist >= radius - borderW || x - left < borderW || right - 1 - x < borderW || y - top < borderW || bottom - 1 - y < borderW;
      if (isBorder) setPx(x, y, borderR, borderG, borderB);
      else setPx(x, y, fillR, fillG, fillB);
    }
  }

  // Draw centered "CL" monogram inside the badge
  const scale = Math.max(2, Math.floor(boxSize / 18));
  const glyphW = 5 * scale;
  const glyphH = 7 * scale;
  const gap = scale * 2;
  const totalW = glyphW * 2 + gap;
  const startX = cx - Math.floor(totalW / 2);
  const startY = cy - Math.floor(glyphH / 2);

  const drawGlyph = (glyph, ox, oy) => {
    for (let gy = 0; gy < 7; gy++) {
      for (let gx = 0; gx < 5; gx++) {
        if (glyph[gy][gx] !== "1") continue;
        for (let sy = 0; sy < scale; sy++) {
          for (let sx = 0; sx < scale; sx++) {
            setPx(ox + gx * scale + sx, oy + gy * scale + sy, accR, accG, accB);
          }
        }
      }
    }
  };
  drawGlyph(GLYPH_C, startX, startY);
  drawGlyph(GLYPH_L, startX + glyphW + gap, startY);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 2; // RGB
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", ihdr),
    chunk("IDAT", deflateSync(raw, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}

const specs = [
  [1206, 2622, "splash-1206x2622.png"],
  [2622, 1206, "splash-2622x1206.png"],
  [1320, 2868, "splash-1320x2868.png"],
  [1179, 2556, "splash-1179x2556.png"],
  [1290, 2796, "splash-1290x2796.png"],
  [1170, 2532, "splash-1170x2532.png"],
  [750, 1334, "splash-750x1334.png"],
];

for (const [w, h, file] of specs) {
  const buf = renderSplashPng(w, h);
  writeFileSync(join(outDir, file), buf);
  console.log(`Generated ${file} (${w}x${h}, ${buf.length} B)`);
}
