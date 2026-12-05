#!/usr/bin/env node
/**
 * Extracts AberMUD IV (4.100.4) world data from mud/DATA/system/*
 * into web/public/data/world.json and generates cohesive 1980s fantasy
 * art-direction prompts for every room.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const sysDir = path.join(rootDir, 'mud', 'DATA', 'system');
const roomsArtDir = path.join(rootDir, 'web', 'public', 'rooms');
const outFile = path.join(rootDir, 'web', 'public', 'data', 'world.json');

const DIRS = ['north', 'east', 'south', 'west', 'up', 'down'];

const LFLAG_NAMES = [
  'Death', '', '', 'NoSummon', 'NoMobiles', 'NoMagic', 'Peaceful',
  'Soundproof', 'OnePerson', 'Party', 'Private', 'OnWater', 'InWater',
  'Cold', 'Outdoors', 'Dark',
];

const ZONE_FLAVOR = {
  START: 'iconic Tolkien high-fantasy sanctuary with subtle 1980s British fantasy whimsy',
  VILLAGE: 'cozy Tolkien Shire meets Terry Pratchett Discworld rustic half-timbered village',
  VALLEY: 'misty Tolkien-inspired primeval valley, ancient trees, sunlit glades and stone bridges',
  FOREST: 'deep enchanted primeval forest in the style of Alan Lee and John Howe',
  EFOREST: 'ethereal elven woodland bathed in silver-gold light and ancient magic',
  BLIZZARD: 'dramatic snow-swept alpine mountain passes and frozen crags under brooding storm clouds',
  ICECAVE: 'glittering crystalline glacial caverns and frozen subterranean palace halls',
  CAVE: 'classic 1980s Sword & Sorcery torchlit subterranean caverns and dwarven tunnels',
  LABYRINTH: 'claustrophobic ancient carved stone maze lit by eerie flickering torches',
  CASTLE: 'towering gothic medieval stone fortress with banners, battlements, and flickering sconces',
  TOWER: 'arcane wizard spire filled with mystic runes, alchemy, and crackling eldritch energy',
  CHURCH: 'atmospheric overgrown gothic abbey and misty crumbling churchyard',
  CATACOMB: 'shadowy vaulted ancient crypts with cobwebs, carved sarcophagi, and ghostly mist',
  ORCHOLD: 'gritty Sword & Sorcery orc stronghold with iron-bound doors, rough timber, and smoky braziers',
  DUNGEON: 'classic 1980s AD&D dungeon stonework, iron grates, chains, and treasure-hunter atmosphere',
  PIRATE: 'swashbuckling fantasy cove, weathered timber shipwrecks, lanterns, and sea spray',
  SEA: 'dramatic painted fantasy ocean swells, rocky shoals, and misty horizon',
  ISLAND: 'mysterious volcanic and forested fantasy island rising from misty seas',
  MOOR: 'haunting windswept highland moors with heather, standing stones, and rolling fog',
  QUARRY: 'sun-baked tiered medieval stone quarry with wooden cranes and rough-hewn rock',
  OAKTREE: 'whimsical colossal hollow oak tree interior with winding wooden stairways',
  TREEHOUSE: 'playful rustic treetop wooden hideout high in the canopy',
  HAVEN: 'warm firelit medieval wayside inn and safe travelers haven with Pratchett-esque charm',
  XANADU: 'opulent mythic palace of pleasure domes, gardens, and gilded stonework',
  OPERA: 'ornate baroque candlelit opera house with velvet curtains and phantom mystery',
  ZORK: 'classic 1980s interactive-fiction adventure landscape with nostalgic fantasy mystery',
  HEAVEN: 'luminous celestial cloudscape, marble pillars, and radiant golden light',
  WASTE: 'desolate mythic wasteland of cracked earth, twisted ruins, and ominous twilight skies',
  LEDGE: 'vertiginous windswept mountain cliff ledge overlooking sweeping fantasy valleys',
};

function readLines(filePath) {
  return fs.readFileSync(filePath, 'utf8').replace(/\r\n/g, '\n').split('\n');
}

function parseZones() {
  const lines = readLines(path.join(sysDir, 'zones')).map((l) => l.trim()).filter(Boolean);
  const count = parseInt(lines[0], 10);
  const zones = [];
  let prevMax = 0;
  for (let i = 1; i <= count && i < lines.length; i++) {
    const parts = lines[i].split(/\s+/);
    const name = parts[0];
    const maxId = parseInt(parts[1], 10);
    zones.push({ name, minId: prevMax + 1, maxId });
    prevMax = maxId;
  }
  return zones;
}

function findZone(absId, zones) {
  let prevMax = 0;
  for (const z of zones) {
    if (absId <= z.maxId) {
      return { zone: z.name, index: absId - prevMax, key: `${z.name}${absId - prevMax}`.toLowerCase() };
    }
    prevMax = z.maxId;
  }
  return { zone: 'UNKNOWN', index: absId, key: `room${absId}` };
}

function parseLocations(zones) {
  let raw = '';
  for (let i = 1; i <= 6; i++) {
    const p = path.join(sysDir, `locations.${i}`);
    if (fs.existsSync(p)) {
      raw += fs.readFileSync(p, 'utf8').replace(/\r\n/g, '\n');
    }
  }

  // Skip first line (room count header)
  const firstNl = raw.indexOf('\n');
  let pos = firstNl >= 0 ? firstNl + 1 : 0;
  const rooms = [];

  const skipWs = () => {
    while (pos < raw.length && /\s/.test(raw[pos])) pos++;
  };

  const readToken = () => {
    skipWs();
    const start = pos;
    while (pos < raw.length && !/\s/.test(raw[pos])) pos++;
    return raw.slice(start, pos);
  };

  const readCaretString = () => {
    // Advance past a single leading newline if immediately following flags line
    if (raw[pos] === '\n') pos++;
    const start = pos;
    const end = raw.indexOf('^', pos);
    if (end === -1) {
      pos = raw.length;
      return raw.slice(start).trim();
    }
    const str = raw.slice(start, end);
    pos = end + 1;
    if (raw[pos] === '\n') pos++;
    return str;
  };

  while (pos < raw.length) {
    skipWs();
    if (pos >= raw.length) break;
    const idTok = readToken();
    if (!idTok) break;
    const absId = parseInt(idTok, 10);
    if (Number.isNaN(absId)) break;

    const exitsRaw = [];
    for (let d = 0; d < 6; d++) {
      exitsRaw.push(parseInt(readToken(), 10));
    }
    const flagBits = readToken();
    let flagMask = 0;
    for (const ch of flagBits) {
      if (ch === '0' || ch === '1') {
        flagMask = (flagMask << 1) | (ch === '1' ? 1 : 0);
      }
    }
    const lflags = [];
    for (let b = 0; b < LFLAG_NAMES.length; b++) {
      if (LFLAG_NAMES[b] && (flagMask & (1 << b))) {
        lflags.push(LFLAG_NAMES[b]);
      }
    }

    const title = readCaretString().trim();
    const description = readCaretString().trim();

    const zInfo = findZone(absId, zones);
    const exits = {};
    for (let d = 0; d < 6; d++) {
      if (exitsRaw[d] !== 0) {
        exits[DIRS[d]] = exitsRaw[d];
      }
    }

    // Check if an illustration already exists in web/public/rooms/
    let image = null;
    for (const candidate of [`${zInfo.key}.png`, `${zInfo.key}.webp`, `${zInfo.key}.jpg`, `room_${absId}.png`]) {
      if (fs.existsSync(path.join(roomsArtDir, candidate))) {
        image = `/rooms/${candidate}`;
        break;
      }
    }

    const flavor = ZONE_FLAVOR[zInfo.zone] || 'classic 1980s high fantasy and sword & sorcery paperback adventure';
    const artPrompt = [
      `1980s classic fantasy paperback cover oil painting (${flavor}).`,
      `First-person adventurer view of "${title}" (${zInfo.zone} zone): ${description.replace(/\s+/g, ' ')}`,
      lflags.length ? `Atmosphere cues: ${lflags.join(', ')}.` : '',
      'Rich traditional oil-on-canvas brushwork inspired by Alan Lee, John Howe, Keith Parkinson, Larry Elmore, and subtle Terry Pratchett / Josh Kirby whimsy. Dramatic lighting, painterly depth, no text, no UI, no watermarks.',
    ].filter(Boolean).join(' ');

    rooms.push({
      id: -absId,
      absId,
      key: zInfo.key,
      zone: zInfo.zone,
      zoneIndex: zInfo.index,
      title,
      description,
      exits,
      lflags,
      image,
      artPrompt,
    });
  }

  return rooms;
}

function parseMobiles() {
  const raw = fs.readFileSync(path.join(sysDir, 'mobiles'), 'utf8').replace(/\r\n/g, '\n');
  const firstNl = raw.indexOf('\n');
  let pos = firstNl >= 0 ? firstNl + 1 : 0;
  const mobiles = [];

  const readCaret = () => {
    while (pos < raw.length && (raw[pos] === '\n' || raw[pos] === ' ' || raw[pos] === '\t')) pos++;
    const end = raw.indexOf('^', pos);
    if (end === -1) return null;
    const s = raw.slice(pos, end).trim();
    pos = end + 1;
    return s;
  };

  let idx = 0;
  while (pos < raw.length) {
    const name = readCaret();
    if (!name) break;
    while (pos < raw.length && /\s/.test(raw[pos])) pos++;
    const nl = raw.indexOf('\n', pos);
    const statLine = (nl === -1 ? raw.slice(pos) : raw.slice(pos, nl)).trim();
    pos = nl === -1 ? raw.length : nl + 1;
    const [locStr, strStr, flagsStr, levStr] = statLine.split(/\s+/);
    const desc = readCaret() || '';
    mobiles.push({
      index: idx++,
      name,
      startRoom: parseInt(locStr, 10),
      strength: parseInt(strStr, 10),
      flagsOctal: flagsStr,
      level: parseInt(levStr, 10),
      description: desc,
    });
  }
  return mobiles;
}

function parseObjects() {
  const raw = fs.readFileSync(path.join(sysDir, 'objects'), 'utf8').replace(/\r\n/g, '\n');
  const firstNl = raw.indexOf('\n');
  let pos = firstNl >= 0 ? firstNl + 1 : 0;
  const objects = [];

  const readCaret = () => {
    const end = raw.indexOf('^', pos);
    if (end === -1) return '';
    const s = raw.slice(pos, end).trim();
    pos = end + 1;
    if (raw[pos] === '\n') pos++;
    return s;
  };

  let idx = 0;
  while (pos < raw.length) {
    while (pos < raw.length && /\s/.test(raw[pos])) pos++;
    if (pos >= raw.length) break;
    const nl = raw.indexOf('\n', pos);
    const header = (nl === -1 ? raw.slice(pos) : raw.slice(pos, nl)).trim();
    pos = nl === -1 ? raw.length : nl + 1;
    if (!header) break;
    const parts = header.split(/\s+/);
    const name = parts[0];
    const altName = parts[1] === '<null>' ? null : parts[1];
    const maxState = parseInt(parts[2], 10);
    const value = parseInt(parts[3], 10);
    const flannel = parseInt(parts[4], 10);
    const descriptions = [readCaret(), readCaret(), readCaret(), readCaret()].filter(Boolean);
    const examine = readCaret();
    objects.push({
      id: idx++,
      name,
      altName,
      maxState,
      value,
      fixed: flannel !== 0,
      descriptions,
      examine,
    });
  }
  return objects;
}

const zones = parseZones();
const rooms = parseLocations(zones);
const mobiles = parseMobiles();
const objects = parseObjects();

const illustratedCount = rooms.filter((r) => r.image).length;
const world = {
  generatedAt: new Date().toISOString(),
  stats: {
    zones: zones.length,
    rooms: rooms.length,
    illustratedRooms: illustratedCount,
    objects: objects.length,
    mobiles: mobiles.length,
  },
  zones,
  rooms,
  mobiles,
  objects,
};

fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, JSON.stringify(world, null, 2), 'utf8');
console.log(`Extracted AberMUD IV world -> ${outFile}`);
console.log(world.stats);
