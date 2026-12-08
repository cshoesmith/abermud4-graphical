#!/usr/bin/env node
/**
 * AberMUD IV Graphical Edition — Neighbor-Aware Zone Room Generator
 *
 * Generates missing 16:9 1980s fantasy book-cover oil paintings for a zone (or
 * explicit room keys) using `gemini-nano-banana-2.1` via `@google/genai`,
 * injecting surrounding-room descriptions across all directional exits
 * (N/S/E/W/U/D) for strong architectural, terrain, and lighting continuity.
 *
 * Usage:
 *   node scripts/generate-zone-rooms.mjs --zone VILLAGE [--concurrency 4] [--dry-run]
 *   node scripts/generate-zone-rooms.mjs --keys village9,village25 [--ref-map village9=web/public/rooms/village8.jpg]
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const worldPath = path.join(rootDir, 'web', 'public', 'data', 'world.json');
const roomsDir = path.join(rootDir, 'web', 'public', 'rooms');

const PRICING = {
  inputPerM: 1.50,
  textThoughtOutPerM: 7.50,
  imageOutPerM: 30.00,
};

const ZONE_ART_DIRECTION = {
  VILLAGE:
    'Cozy rustic medieval coastal fantasy village (Tolkien Shire meets Terry Pratchett Discworld charm): weathered limestone and plaster cottages, crooked half-timbered eaves, salt-washed oak planks, misty Atlantic sea air, mossy cobbles, and smugglers\' timber-shored earth tunnels beneath the town.',
  VALLEY:
    'Lush 1980s High Fantasy woodland valley (Alan Lee & John Howe Tolkien forest elegance): ancient moss-draped oaks and pines, sunlit glades, tumbling clear mountain streams, weathered grey limestone cliffs and stone ruins, winding dirt tracks, and mysterious shadowed cave mouths.',
  BLIZZARD:
    'Dramatic 1980s High Fantasy & Sword-and-Sorcery mountain realm (Keith Parkinson, John Howe, Larry Elmore): windswept snowbound alpine passes, frosted granite cliffs, ancient rune-carved stone corridors, torchlit underground crypts, vaulted arcane libraries, guardrooms, and weathered mountain timber.',
  SEA:
    'Dramatic 1980s maritime fantasy oil painting (Turner-inspired sea drama meets Keith Parkinson & Terry Pratchett whimsy): rolling dark turquoise-slate ocean swells, foaming whitecaps, salt spray, wooden rowboat prow foreground, misty volcanic/coastal horizons, and sweeping stormy or sunlit nautical skies.',
  FOREST:
    'Deep ancient 1980s High Fantasy woodland (Alan Lee, John Howe, Brian Froud): towering gnarled pines and mossy oaks, thick ferns and tangled brambles, dappled shafts of emerald-gold sunlight piercing deep forest shadow, winding pine-needle and muddy tracks, fallen ancient trunks, and dark rocky troll-cave outcrops.',
  OPERA:
    'Opulent, haunting 1980s Gothic fantasy oil painting (Phantom of the Opera meets Alan Lee, John Howe & Keith Parkinson): grand 19th-century marble lobbies, crimson velvet stage curtains, gilded box seats, flickering crystal chandeliers, dusty timber backstage rigging, glowing brick basement furnaces, and candlelit subterranean catacombs and misty underground lakes beneath the opera house.',
  EFOREST:
    'Classic 1980s High Fantasy & Sword-and-Sorcery oil painting (Alan Lee, John Howe, Larry Elmore, Keith Parkinson): ancient Tolkien elven woodlands corrupted by dark magic, descending into volcanic Hades caverns, Gothic undead cathedral halls, and vast Underdark Dark Elf and bioluminescent fungoid caverns.',
  START:
    'Mythic ancient high-fantasy sanctuary with warm painterly stone and timber craftsmanship.',
  HAVEN:
    'Warm firelit alpine tavern sanctuary sheltered from snowy mountain peaks.',
};

function loadApiKey() {
  if (process.env.GEMINI_API_KEY) return process.env.GEMINI_API_KEY.trim();
  const envPath = path.join(rootDir, '.env');
  if (fs.existsSync(envPath)) {
    const raw = fs.readFileSync(envPath, 'utf8');
    for (const line of raw.split(/\r?\n/)) {
      const m = line.match(/^\s*(?:export\s+)?GEMINI_API_KEY\s*=\s*(.+?)\s*$/);
      if (m) return m[1].replace(/^["']|["']$/g, '').trim();
    }
  }
  return '';
}

function parseArgs(argv) {
  const args = {
    zone: '',
    keys: [],
    concurrency: 4,
    dryRun: false,
    model: 'gemini-nano-banana-2.1',
    refMap: {},
    limit: 0,
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--zone') args.zone = argv[++i].toUpperCase();
    else if (a === '--keys') args.keys = argv[++i].split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
    else if (a === '--concurrency') args.concurrency = Math.max(1, parseInt(argv[++i], 10) || 4);
    else if (a === '--limit') args.limit = Math.max(0, parseInt(argv[++i], 10) || 0);
    else if (a === '--model') args.model = argv[++i];
    else if (a === '--dry-run') args.dryRun = true;
    else if (a === '--ref-map') {
      const pairs = argv[++i].split(',');
      for (const p of pairs) {
        const [k, v] = p.split('=');
        if (k && v) args.refMap[k.trim().toLowerCase()] = v.trim();
      }
    } else {
      throw new Error(`Unknown argument: ${a}`);
    }
  }
  return args;
}

function cleanText(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function summarizeDesc(s, maxLen = 175) {
  const t = cleanText(s);
  if (t.length <= maxLen) return t;
  const cut = t.slice(0, maxLen);
  const idx = Math.max(cut.lastIndexOf('.'), cut.lastIndexOf(','), cut.lastIndexOf(' '));
  return (idx > 60 ? cut.slice(0, idx) : cut).trim() + '…';
}

function buildNeighborContinuity(room, roomsById, objectsById) {
  const lines = [];
  const dirOrder = ['north', 'south', 'east', 'west', 'up', 'down'];
  for (const dir of dirOrder) {
    const target = room.exits?.[dir];
    if (!target) continue;
    if (target < 0) {
      const nb = roomsById.get(target);
      if (!nb) continue;
      const nbOut = (nb.lflags || []).includes('Outdoors') ? 'Outdoors' : 'Indoor';
      const nbFlags = (nb.lflags || []).filter((f) => f !== 'Outdoors').join(', ');
      const tag = nbFlags ? `${nbOut}, ${nbFlags}` : nbOut;
      lines.push(`- ${dir.toUpperCase()} -> "${nb.title}" (${tag}): ${summarizeDesc(nb.description, 150)}`);
    } else if (target >= 1000 && objectsById) {
      const obj = objectsById.get(target - 1000);
      if (obj) {
        lines.push(`- ${dir.toUpperCase()} -> passes through door/barrier (${obj.name})`);
      }
    }
  }
  return lines;
}

function classifyLightingGuidance(room, neighborLines) {
  const flags = new Set(room.lflags || []);
  const text = `${room.title} ${room.description}`.toLowerCase();
  const isOutdoors = flags.has('Outdoors');
  const isCold = flags.has('Cold');
  const isDark = flags.has('Dark');

  if (isOutdoors) {
    return isCold
      ? 'OUTDOOR COLD / ALPINE SCENE: Full open wintry sky, snow-dusted rocks/terrain, crisp icy atmosphere matching adjacent mountain passes.'
      : 'OUTDOOR SCENE: Full open painterly sky and natural daylight matching the surrounding zone terrain.';
  }

  if (room.zone === 'OPERA') {
    if (flags.has('OnWater')) {
      return 'SUBTERRANEAN UNDERGROUND OPERA LAKE (SEALED CAVERN): Completely underground beneath the fifth cellar of the opera house — vaulted dark wet stone cavern roof overhead, ZERO outdoor sky, silent black waters shrouded in eerie luminous mist glowing softly from within, viewed from a wooden skiff prow.';
    }
    if (/furnace/i.test(room.title)) {
      return 'SUBTERRANEAN BRICK FURNACE CHAMBER: Enclosed deep underground brick-and-iron boiler cellar beneath the opera house, blazing orange firelight glowing from heavy iron furnace grates, coal heaps, iron pipes, and soot-darkened vaults — ZERO outdoor windows.';
    }
    return 'ENCLOSED GOTHIC OPERA HOUSE INTERIOR / SUBTERRANEAN CELLAR: Completely enclosed grand theatre hall, backstage corridor, catacomb cellar, or Phantom lair lit dramatically by warm crystal chandeliers, brass wall sconces, footlights, or flickering candles — ZERO outdoor sky or exterior windows.';
  }

  if (room.zone === 'EFOREST') {
    if (room.key === 'eforest4') {
      return 'COZY ELVEN COTTAGE INTERIOR WITH ONE CLEAR WINDOW: Simple, serene wooden elven king\'s dwelling with ivy climbing the inside walls, hanging potted forest plants, rustic bed, table, and chair, warm sunlit atmosphere, and ONE clearly defined leaded wooden cottage window looking straight out into lush sunlit green elven forest trees.';
    }
    if (room.key === 'eforest10') {
      return 'ENCLOSED HOLLOW GRAND OAK CATHEDRAL: Completely enclosed inside an awe-inspiring vaulted hollow ancient oak trunk; hanging vines covered in tiny glowing multi-colored star-like flowers (red, violet, blue, gold, white) cast radiant magical illumination across the arched wooden walls — ZERO exterior sky or windows.';
    }
    if (room.key === 'eforest19' || room.key === 'eforest38') {
      return 'DARK CAVE ENTRANCE WITH CLEAR CAVE MOUTH: Standing inside the shadowed, foreboding rocky mouth of a dark underground cavern descending into evil depths, with a clearly framed rugged cave mouth opening showing glimpses of the twisted darkened forest outside.';
    }
    if (room.zoneIndex >= 19 && room.zoneIndex <= 37) {
      return 'SUBTERRANEAN VOLCANIC HADES / DEMONIC HALL (SEALED UNDERGROUND): Completely enclosed deep underworld basalt cavern, crimson-glowing lava hall, or opulent demonic museum/throne chamber lit by hellish magma radiance, iron braziers, and sulfurous shadows — ZERO outdoor sky or exterior windows.';
    }
    if (room.zoneIndex >= 38 && room.zoneIndex <= 54) {
      return 'SUBTERRANEAN GOTHIC UNDEAD CATHEDRAL & LICH PRISON (SEALED UNDERGROUND): Completely enclosed towering dark-stone underground cathedral, iron-barred dungeon cells, guardrooms, and necromantic halls lit by flickering wall torches and cold eerie blue-violet lichlight — ZERO outdoor sky or exterior windows.';
    }
    if (room.zoneIndex >= 55) {
      return 'VAST UNDERDARK DARK ELF & FUNGOID CAVERNS (SEALED UNDERGROUND): Completely enclosed colossal subterranean cavern, obsidian Dark Elf temple glowing with unholy violet-black radiance, or surreal cavern carpeted in glowing bioluminescent emerald/violet giant mushrooms — ZERO outdoor sky or exterior windows.';
    }
  }

  if (flags.has('OnWater')) {
    if (room.key === 'sea11') {
      return 'SURREAL OPEN-SKY PSYCHEDELIC SEA: Looking across an eerie, whimsical 1980s fantasy sea dotted with strange dark floating holes under a dramatic dreamlike sky, with distant colourful undersea oddities glimpsed dimly beneath translucent water (classic psychedelic 1980s book-cover fantasy painting, zero text).';
    }
    return 'OPEN-OCEAN MARITIME SCENE (OUTDOORS ON WATER): Sweeping open sky and dramatic rolling ocean waves viewed from the timber bow of a small wooden boat/craft riding the swells — completely open to the sky and sea air.';
  }
  if (flags.has('InWater') || room.key === 'sea12') {
    return 'SUBMERGED UNDERWATER CHAMBER: Completely underwater deep beneath the sea with murky blue-green shafts of dim water light, sunken timber wreckage, ancient skeletal remains, and scattered glinting gold coins/chests on the seabed — ZERO open air or windows.';
  }
  if (room.key === 'forest1') {
    return 'CRAMPED HOLLOW TREE INTERIOR: Enclosed completely inside the claustrophobic dark gnarled woody interior of a massive hollow tree trunk squeezing inward with twisted bark, roots, and splinters — ZERO windows or sky openings.';
  }
  if (room.key === 'forest34') {
    return 'TROLL CAVE WITH CLEAR SUNLIT CAVE MOUTH: Large, foul, damp rocky woodland cave littered with old gnawed bones and mossy boulders, with a single clearly framed rugged stone cave mouth on the far north wall opening straight out into bright sunlit green forest trees.';
  }

  // Indoor room: distinguish open-air/windowed interiors vs sealed underground caves/crypts/tunnels
  const hasExplicitOpening =
    /\b(window|sunlight|daylight|sky|cave\s*mouth|cavemouth|looking upwards towards the light|cove|balcony|open door|doorway leading outside|sea\s*cave)\b/.test(
      text
    );
  const isHospitalOrHut = /\b(hospital|waiting room|barman's room|hermit's hut|temple|church|pub|inn|tavern|cottage|hut|house|shop|shed)\b/.test(
    text
  );
  const isClearlyUnderground =
    isDark ||
    /\b(tunnel|cellar|crypt|dungeon|vault|mine|sewer|pit|grotto|underground|dark passage|narrow passage|slanted passage|dim chamber|passage end|guard room|store room|corridor|hallway|stair|catacomb)\b/.test(
      text
    );

  if (room.key === 'village24') {
    return 'OPEN-AIR SECRET COVE: High dark coastal crags enclosing a hidden pebble cove open to the sky and sea waves, with a dark narrow sea-cave mouth leading west into the cliff.';
  }
  if (room.key === 'village15' || room.key === 'village14') {
    return 'WELL SHAFT INTERIOR: Looking inside a damp mossy circular stone village well shaft; a bright round opening of overcast daylight sky glows high above at the well rim while dark water glimmers far below.';
  }
  if (room.key === 'village25') {
    return 'COZY QUIRKY INDOOR WAITING ROOM WITH CLEAR WINDOWS: Warm timber-beamed medieval village hospital waiting room with wooden benches, apothecary shelves, a closed heavy double operating door on the far wall with bright warm light spilling underneath (NO readable letters/words — use a simple painted cross/serpent emblem plaque), and TWO clearly defined rectangular leaded-glass cottage windows on the left stone wall looking cleanly out to the village lane.';
  }
  if (room.key === 'village9') {
    return 'TAVERN INTERIOR BEHIND THE BAR (matches The Old Seadog): Standing behind the pitted weathered oak bar counter looking across the dim coastal pub interior, wooden shelves of ale barrels and pewter tankards, swaying brass lanterns, and the pub\'s leaded-glass windows & ajar door visible in the background.';
  }
  if (room.key === 'village10') {
    return 'SMALL CLUTTERED SEA-CABIN BACKROOM WITH ONE CLEAR PORTHOLE WINDOW: Cramped, cluttered, wood-paneled barman\'s private room tucked behind the tavern, covered in battered naval memorabilia, old sea charts, casks, warm oil lantern light, and ONE clearly defined round brass ship\'s porthole window looking out to the overcast coastal sky/sea.';
  }
  if (room.key === 'village23') {
    return 'COASTAL SEA CAVE WITH CLEAR CAVE MOUTH: Low, reasonably dry weathered limestone sea cave with damp sandy rock floor, barnacled boulders, and a clearly framed rugged cave mouth opening out onto bright foaming sea waves and overcast sky.';
  }

  if (isClearlyUnderground && !hasExplicitOpening) {
    return 'SEALED UNDERGROUND / WINDOWLESS INTERIOR: Completely enclosed subterranean stone, timber, or earthen interior with ZERO windows and ZERO exterior sky openings. Lit only by dim atmospheric torchlight, lantern glow, or subtle ambient subterranean gloom.';
  }

  if (hasExplicitOpening || isHospitalOrHut) {
    return 'INDOOR ROOM WITH CLEAN OUTDOOR OPENING: Warm atmospheric medieval interior; if a window, doorway, or cave mouth looks outside, paint it with crisp, clearly defined edges so exterior light and sky read cleanly.';
  }

  return 'ENCLOSED MEDIEVAL INTERIOR: Stone and heavy timber architecture lit by warm torches, candles, braziers, or subtle stone-corridor shadows — NO accidental modern windows.';
}

function getZoneDirection(room) {
  if (room.zone === 'EFOREST') {
    if (room.zoneIndex <= 18) {
      return 'Ancient Tolkien Elven woodland transitioning into darkly corrupted, warped, blackened forest glades, mossy rocky mountain crests, and rustic elven timber cottages (Alan Lee & John Howe 1980s fantasy book-cover oil painting).';
    }
    if (room.zoneIndex <= 37) {
      return 'Subterranean volcanic Hades underworld and Asmodeus\'s infernal basalt halls, boiling lakes, eerie demonic art galleries, and sulfurous brimstone caverns (1980s Keith Parkinson & Larry Elmore dark Sword & Sorcery oil painting).';
    }
    if (room.zoneIndex <= 54) {
      return 'Subterranean Gothic Cathedral of the Undead and Lich\'s Prison — soaring vaulted grey-black stone arches, rusted iron portcullises, torchlit guardrooms, interrogation cells, and ancient necromantic chambers (1980s John Howe & AD&D fantasy cover oil painting).';
    }
    return 'Colossal Underdark caverns of the Dark Elves — obsidian unholy temples radiating eldritch violet-black light, dark-elven barracks, emerald-glowing subterranean passages, and towering surreal bioluminescent fungoid caverns (1980s High Fantasy book-cover oil painting).';
  }
  return ZONE_ART_DIRECTION[room.zone] || 'Classic 1980s High Fantasy paperback cover oil painting.';
}

function buildPrompt(room, world, roomsById, objectsById, hasVisualRef) {
  const zoneDir = getZoneDirection(room);
  const neighbors = buildNeighborContinuity(room, roomsById, objectsById);
  const lighting = classifyLightingGuidance(room, neighbors);
  const mobsHere = (world.mobiles || []).filter((m) => m.startRoom === room.id).map((m) => m.name);

  const parts = [
    `Traditional 1980s hand-painted oil-on-canvas fantasy paperback book cover illustration (inspired by Alan Lee, John Howe, Keith Parkinson, Larry Elmore, and subtle Terry Pratchett / Josh Kirby charm).`,
    `Zone atmosphere (${room.zone}): ${zoneDir}`,
    ``,
    `First-person adventurer view of "${room.title}" (${room.key}):`,
    cleanText(room.description),
    ``,
    `Lighting & architecture: ${lighting}`,
  ];

  if (neighbors.length > 0) {
    parts.push(
      ``,
      `Surrounding connected rooms (maintain visual, architectural, terrain, and lighting continuity across exits without copying another room's exact layout):`,
      ...neighbors
    );
  }

  if (hasVisualRef) {
    parts.push(
      ``,
      `Visual reference continuity: Match the exact wood grain, weathered stonework, color palette, and 1980s painterly brushwork of the attached adjacent room painting, viewed from this room's distinct new vantage point.`
    );
  }

  const exclusions = [
    `NO people, adventurers, or humanoid characters in the scene`,
    mobsHere.length > 0
      ? `do NOT paint ${mobsHere.join(', ')} (those creatures are rendered separately as live layered sprites)`
      : null,
    `NO readable text, words, letters, or modern signage anywhere (use purely pictorial emblems if a sign is mentioned)`,
    `NO modern 3D CGI look, NO borders, NO frames, NO UI, NO watermarks`,
  ].filter(Boolean);

  parts.push(``, `Strict art rules:`, ...exclusions.map((e) => `- ${e}.`));
  return parts.join('\n');
}

function estimateCostUsd(usage) {
  const inTokens = Number(usage?.total_input_tokens || 0);
  const thoughtTokens = Number(usage?.total_thought_tokens || 0);
  let imageOutTokens = 1120;
  let textOutTokens = 0;
  if (Array.isArray(usage?.output_tokens_by_modality) && usage.output_tokens_by_modality.length > 0) {
    imageOutTokens = 0;
    for (const item of usage.output_tokens_by_modality) {
      const mod = String(item.modality || '').toLowerCase();
      const cnt = Number(item.tokens || 0);
      if (mod.includes('image')) imageOutTokens += cnt;
      else textOutTokens += cnt;
    }
  }
  const inputUsd = (inTokens / 1_000_000) * PRICING.inputPerM;
  const textThoughtUsd = ((textOutTokens + thoughtTokens) / 1_000_000) * PRICING.textThoughtOutPerM;
  const imageUsd = (imageOutTokens / 1_000_000) * PRICING.imageOutPerM;
  return Number((inputUsd + textThoughtUsd + imageUsd).toFixed(6));
}

async function generateOne(ai, model, room, prompt, outPath, refPath) {
  let input = prompt;
  if (refPath && fs.existsSync(refPath)) {
    const ext = path.extname(refPath).toLowerCase();
    const mime = ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    input = [
      { type: 'image', mime_type: mime, data: fs.readFileSync(refPath).toString('base64') },
      { type: 'text', text: prompt },
    ];
  }

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const t0 = Date.now();
      const interaction = await ai.interactions.create({
        model,
        input,
        response_format: {
          type: 'image',
          aspect_ratio: '16:9',
          image_size: '1K',
          mime_type: 'image/jpeg',
        },
        store: false,
      });
      const outImg = interaction.output_image;
      if (!outImg || !outImg.data) {
        throw new Error(`No image returned (status=${interaction.status})`);
      }
      const bytes = Buffer.from(outImg.data, 'base64');
      fs.writeFileSync(outPath, bytes);
      const costUsd = estimateCostUsd(interaction.usage);
      return {
        ok: true,
        key: room.key,
        title: room.title,
        elapsedMs: Date.now() - t0,
        bytes: bytes.length,
        costUsd,
      };
    } catch (err) {
      const status = err?.status || 0;
      const msg = String(err?.message || err);
      const isTransient = status === 500 || status === 502 || status === 503 || status === 504 || /fetch failed|ECONNRESET|ETIMEDOUT/i.test(msg);
      if (attempt === 1 && isTransient) {
        console.warn(`[RETRY] ${room.key} transient error (${msg}), retrying once in 3s...`);
        await new Promise((r) => setTimeout(r, 3000));
        continue;
      }
      return { ok: false, key: room.key, title: room.title, error: msg, status };
    }
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const world = JSON.parse(fs.readFileSync(worldPath, 'utf8'));
  const roomsById = new Map(world.rooms.map((r) => [r.id, r]));
  const objectsById = new Map((world.objects || []).map((o) => [o.id, o]));

  const existing = new Set(
    fs.existsSync(roomsDir)
      ? fs.readdirSync(roomsDir).filter((f) => /\.(jpg|jpeg|png|webp)$/i.test(f)).map((f) => path.basename(f, path.extname(f)).toLowerCase())
      : []
  );

  let targets = world.rooms.filter((r) => {
    const k = r.key.toLowerCase();
    if (existing.has(k)) return false;
    if (args.keys.length > 0) return args.keys.includes(k);
    if (args.zone) return r.zone === args.zone;
    return false;
  });

  if (args.limit > 0) targets = targets.slice(0, args.limit);

  console.log(`Target rooms to generate: ${targets.length}${args.zone ? ` (zone ${args.zone})` : ''}`);
  if (targets.length === 0) return;

  if (args.dryRun) {
    for (const r of targets.slice(0, 3)) {
      const refPath = args.refMap[r.key.toLowerCase()] ? path.resolve(rootDir, args.refMap[r.key.toLowerCase()]) : null;
      console.log(`\n========== ${r.key} (${r.title}) ==========`);
      console.log(buildPrompt(r, world, roomsById, objectsById, Boolean(refPath)));
    }
    return;
  }

  const apiKey = loadApiKey();
  if (!apiKey) {
    console.error('ERROR: GEMINI_API_KEY not found in env or abermud4-graphical/.env');
    process.exit(2);
  }

  const ai = new GoogleGenAI({ apiKey, apiVersion: 'v1beta' });
  fs.mkdirSync(roomsDir, { recursive: true });

  let cursor = 0;
  let aborted = false;
  const results = [];
  let totalUsd = 0;

  async function worker() {
    while (cursor < targets.length && !aborted) {
      const room = targets[cursor++];
      const refRel = args.refMap[room.key.toLowerCase()];
      const refPath = refRel ? path.resolve(rootDir, refRel) : null;
      const prompt = buildPrompt(room, world, roomsById, objectsById, Boolean(refPath));
      const outPath = path.join(roomsDir, `${room.key.toLowerCase()}.jpg`);
      const res = await generateOne(ai, args.model, room, prompt, outPath, refPath);
      results.push(res);
      if (res.ok) {
        totalUsd += res.costUsd;
        console.log(
          `[OK]   ${res.key.padEnd(12)} ${res.title.padEnd(28)} $${res.costUsd.toFixed(4)} (${(res.elapsedMs / 1000).toFixed(1)}s)`
        );
      } else {
        console.error(`[FAIL] ${res.key.padEnd(12)} ${res.title}: ${res.error}`);
        if (res.status === 402 || res.status === 403 || res.status === 429 || /RESOURCE_EXHAUSTED|quota|billing|credit/i.test(res.error || '')) {
          aborted = true;
          console.error('[ABORT] Credit/quota error detected — stopping remaining rooms cleanly without retrying.');
        }
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(args.concurrency, targets.length) }, () => worker()));

  const ok = results.filter((r) => r.ok);
  const fail = results.filter((r) => !r.ok);
  console.log(`\nSUMMARY: ${ok.length}/${targets.length} succeeded, ${fail.length} failed, total est. cost: $${totalUsd.toFixed(4)}`);
  if (fail.length > 0) process.exit(1);
}

main().catch((err) => {
  console.error('FATAL:', err?.message || err);
  process.exit(1);
});
