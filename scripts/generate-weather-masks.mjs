#!/usr/bin/env node
/**
 * Zero-dependency RGBA PNG Weather Mask Generator for AberMUD IV Graphical Edition.
 * Reads normalized polygon regions from scripts/weather-masks.json and renders
 * feathered alpha-mask PNGs into web/public/rooms/masks/<roomKey>.png.
 *
 * White/opaque alpha = outdoor opening (weather visible)
 * Transparent alpha  = solid wall/roof/interior (weather blocked)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const configPath = path.join(__dirname, 'weather-masks.json');
const masksOutDir = path.join(rootDir, 'web', 'public', 'rooms', 'masks');

fs.mkdirSync(masksOutDir, { recursive: true });

/* ---------------- Minimal PNG Encoder (RGBA 8-bit) ---------------- */

const crcTable = new Uint32Array(256);
for (let n = 0; n < 256; n++) {
  let c = n;
  for (let k = 0; k < 8; k++) {
    c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
  }
  crcTable[n] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c = crcTable[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function pngChunk(type, data) {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crcBuf]);
}

function encodeRgbaPng(width, height, alphaGrid) {
  const sig = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 6; // RGBA
  ihdr[10] = 0;
  ihdr[11] = 0;
  ihdr[12] = 0;

  const stride = 1 + width * 4;
  const raw = Buffer.alloc(stride * height);
  for (let y = 0; y < height; y++) {
    const rowOff = y * stride;
    raw[rowOff] = 0; // filter: None
    for (let x = 0; x < width; x++) {
      const a = Math.max(0, Math.min(255, Math.round(alphaGrid[y * width + x] * 255)));
      const p = rowOff + 1 + x * 4;
      raw[p] = 255;
      raw[p + 1] = 255;
      raw[p + 2] = 255;
      raw[p + 3] = a;
    }
  }

  const idat = zlib.deflateSync(raw, { level: 9 });
  return Buffer.concat([
    sig,
    pngChunk('IHDR', ihdr),
    pngChunk('IDAT', idat),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
}

/* ---------------- Polygon Rasterizer + Box Feather ---------------- */

function pointInPolygon(px, py, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const xi = poly[i][0], yi = poly[i][1];
    const xj = poly[j][0], yj = poly[j][1];
    const intersect = ((yi > py) !== (yj > py)) &&
      (px < ((xj - xi) * (py - yi)) / (yj - yi + 1e-12) + xi);
    if (intersect) inside = !inside;
  }
  return inside;
}

function boxBlur(src, width, height, radius) {
  if (radius <= 0) return src;
  const tmp = new Float32Array(width * height);
  const dst = new Float32Array(width * height);
  const win = radius * 2 + 1;

  // Horizontal pass
  for (let y = 0; y < height; y++) {
    const row = y * width;
    for (let x = 0; x < width; x++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sx = Math.max(0, Math.min(width - 1, x + k));
        sum += src[row + sx];
      }
      tmp[row + x] = sum / win;
    }
  }
  // Vertical pass
  for (let x = 0; x < width; x++) {
    for (let y = 0; y < height; y++) {
      let sum = 0;
      for (let k = -radius; k <= radius; k++) {
        const sy = Math.max(0, Math.min(height - 1, y + k));
        sum += tmp[sy * width + x];
      }
      dst[y * width + x] = sum / win;
    }
  }
  return dst;
}

function buildMask(def) {
  const width = def.width || 688;
  const height = def.height || 384;
  const feather = def.feather ?? 2;
  let alpha = new Float32Array(width * height);

  // 2x2 supersampling for crisp anti-aliased edges
  const offsets = [
    [0.25, 0.25],
    [0.75, 0.25],
    [0.25, 0.75],
    [0.75, 0.75],
  ];

  for (const reg of def.regions || []) {
    const regAlpha = reg.alpha ?? 1.0;
    const poly = reg.points.map(([xp, yp]) => [(xp / 100) * width, (yp / 100) * height]);
    let minX = width, minY = height, maxX = 0, maxY = 0;
    for (const [x, y] of poly) {
      if (x < minX) minX = x;
      if (y < minY) minY = y;
      if (x > maxX) maxX = x;
      if (y > maxY) maxY = y;
    }
    const x0 = Math.max(0, Math.floor(minX) - 1);
    const x1 = Math.min(width - 1, Math.ceil(maxX) + 1);
    const y0 = Math.max(0, Math.floor(minY) - 1);
    const y1 = Math.min(height - 1, Math.ceil(maxY) + 1);

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        let hits = 0;
        for (const [ox, oy] of offsets) {
          if (pointInPolygon(x + ox, y + oy, poly)) hits++;
        }
        if (hits > 0) {
          const val = (hits / offsets.length) * regAlpha;
          const idx = y * width + x;
          if (val > alpha[idx]) alpha[idx] = val;
        }
      }
    }
  }

  if (feather > 0) {
    alpha = boxBlur(alpha, width, height, feather);
  }

  return encodeRgbaPng(width, height, alpha);
}

const config = JSON.parse(fs.readFileSync(configPath, 'utf8'));
for (const [key, def] of Object.entries(config.rooms || {})) {
  const png = buildMask(def);
  const outPath = path.join(masksOutDir, `${key.toLowerCase()}.png`);
  fs.writeFileSync(outPath, png);
  console.log(`Generated weather mask: ${path.relative(rootDir, outPath)} (${png.length} bytes, ${def.regions.length} region(s))`);
}
