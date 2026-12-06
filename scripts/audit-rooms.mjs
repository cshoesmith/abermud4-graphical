#!/usr/bin/env node
/**
 * Audits all illustrated rooms in web/public/rooms/ to make sure every indoor
 * room photo has been reviewed for a weather alpha mask (or explicitly listed
 * under "sheltered" in scripts/weather-masks.json).
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const worldPath = path.join(rootDir, 'web', 'public', 'data', 'world.json');
const roomsDir = path.join(rootDir, 'web', 'public', 'rooms');
const masksDir = path.join(roomsDir, 'masks');
const maskConfigPath = path.join(__dirname, 'weather-masks.json');

const world = JSON.parse(fs.readFileSync(worldPath, 'utf8'));
const maskConfig = fs.existsSync(maskConfigPath)
  ? JSON.parse(fs.readFileSync(maskConfigPath, 'utf8'))
  : { sheltered: [], rooms: {} };

const byKey = new Map(world.rooms.map((r) => [r.key, r]));
const sheltered = new Set((maskConfig.sheltered || []).map((k) => k.toLowerCase()));
const artFiles = fs.existsSync(roomsDir)
  ? fs.readdirSync(roomsDir).filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f)).sort()
  : [];

let needsReview = 0;

console.log(`AberMUD IV Room Art & Weather Mask Audit (${artFiles.length} illustrated rooms)\n`);

for (const file of artFiles) {
  const key = path.basename(file, path.extname(file)).toLowerCase();
  const room = byKey.get(key);
  const title = room?.title || 'Unknown Room';
  const isOutdoors = Boolean(room?.lflags?.includes('Outdoors'));
  const maskFile = path.join(masksDir, `${key}.png`);
  const hasMask = fs.existsSync(maskFile);

  if (hasMask) {
    console.log(`  [OK]     ${key.padEnd(12)} ${title.padEnd(28)} -> Masked (${key}.png)`);
  } else if (isOutdoors) {
    console.log(`  [OK]     ${key.padEnd(12)} ${title.padEnd(28)} -> Outdoors (full-frame weather)`);
  } else if (sheltered.has(key)) {
    console.log(`  [OK]     ${key.padEnd(12)} ${title.padEnd(28)} -> Sheltered (no outdoor openings)`);
  } else {
    needsReview++;
    console.log(`  [TODO]   ${key.padEnd(12)} ${title.padEnd(28)} -> NEEDS WEATHER MASK REVIEW (add to scripts/weather-masks.json)`);
  }
}

console.log('');
if (needsReview > 0) {
  console.log(`Action needed: ${needsReview} indoor room photo(s) need weather-mask review.`);
  process.exitCode = 1;
} else {
  console.log('All illustrated rooms are accounted for (outdoors, masked, or marked sheltered).');
}
