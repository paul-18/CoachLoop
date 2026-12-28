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

// The dumbbell of public/favicon.svg, as [x, y, width, height] on its 64-point grid.
const DUMBBELL = [[13, 26, 7, 12], [20, 21, 6, 22], [26, 29, 12, 6], [38, 21, 6, 22], [44, 26, 7, 12]];

function renderSplashPng(width, height) {
  // Use indexed/RGB PNG (colorType 2 = RGB, 3 bytes/px) for tiny deterministic output
  const rowSize = 1 + width * 3;
  const raw = Buffer.alloc(rowSize * height);
  const bgR = 0x10, bgG = 0x12, bgB = 0x0f;
  const fillR = 0xc6, fillG = 0xff, fillB = 0x4a;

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

  // The same size as the small dumbbell index.html starts its animation with: 42% of a drawing 38 points wide on 30% of the screen.
  const unit = (Math.min(width, height) * 0.3 * 0.42) / 38;
  const atX = (x) => Math.round(width / 2 + (x - 32) * unit);
  const atY = (y) => Math.round(height / 2 + (y - 32) * unit);
  for (const [x, y, w, h] of DUMBBELL) {
    for (let py = atY(y); py < atY(y + h); py++) {
      for (let px = atX(x); px < atX(x + w); px++) {
        const i = py * rowSize + 1 + px * 3;
        raw[i] = fillR;
        raw[i + 1] = fillG;
        raw[i + 2] = fillB;
      }
    }
  }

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
