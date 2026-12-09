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
  PIT:
    'Surreal 1980s High Fantasy cosmic abyss oil painting (Michael Whelan & Keith Parkinson): vertigo-inducing endless starless chasm and swirling mist-wreathed stone void.',
  DEAD:
    'Haunting mythic 1980s Dark Fantasy oil painting (Michael Whelan, Alan Lee, John Howe): cavernous obsidian afterlife halls of swirling arcane mists, leviathan nautical perils, and surreal shadowed chambers of shattered dreams.',
  MOOR:
    'Atmospheric 1980s British/Celtic High Fantasy oil painting (Alan Lee, John Howe, Rodney Matthews): sweeping windswept misty moorlands, tangled flowering gorse and rust-brown bracken, lichen-crusted dry-stone walls, crumbling roofless stone farmhouses, jagged ancient standing stones in silent hollows, and heavy silver-grey highland skies.',
  ISLAND:
    'Dramatic 1980s Adventure Fantasy oil painting (Keith Parkinson, Larry Elmore, classic N.C. Wyeth adventure): remote volcanic island with lonely golden-grey sandy coves, jagged black basalt lava flows, jungle-choked ancient classical stone amphitheatre & harbour ruins, high sea-swept crags, and a rumbling smoking volcanic crater.',
  OAKTREE:
    'Enchanting 18th-century Mediterranean High Fantasy oil painting inspired by Italo Calvino\'s Baron in the Trees (Alan Lee, Brian Froud, classic sunlit Italianate pastoral): vast sunlit Ligurian canopy of ancient oaks, elms, mulberries, blooming white magnolias, olive groves, and coastal cliffs overlooking a limpid azure sea; an opulent sunlit Italianate aristocratic villa with white marble porches, stained glass, and gilt salons; plus earthy root-tangled fox burrows deep beneath the great oak.',
  CHURCH:
    'Atmospheric 1980s Gothic Fantasy oil painting (John Howe, Alan Lee, classic Hammer Horror meets AD&D): crumbling moss-draped medieval stone abbey and rain-streaked churchyard, rotting oak pews beneath gaping broken timber roofs, damp spiral belfry stairs and tarnished bronze bells, misty hilltop ancient turf barrows, weathered uninscribed tombstones, and treacherous boggy marshes.',
  CASTLE:
    'Dramatic 1980s Sword-and-Sorcery & High Fantasy fortress oil painting (Keith Parkinson, Larry Elmore, John Howe): looming storm-weathered medieval grey stone castle crowned by a crackling black arcane tower, torchlit stone courtyards and portcullis archways, shredded royal tapestries, ransacked banquet halls and guardrooms, timber stables, smoky medieval kitchens, and grim dungeon torture chambers.',
  ICECAVE:
    'Luminous 1980s High Fantasy glacial oil painting (Alan Lee, Keith Parkinson, Rodney Matthews): glittering subterranean ice caverns and vaulted translucent blue-cyan ice palace halls dripping with prismatic icicles, Norse mythological ice reliefs, mirror-still magical crystal pools with gentle glowing waters, a cozy warm hidden study, and a quirky grimy smoky tavern-like gambling den tucked inside the ice.',
  QUARRY:
    'Gritty 1980s Dark Fantasy highland mining oil painting (John Howe, Larry Elmore, classic British adventure gamebook art): terraced rain-washed grey-slate open-air mountain quarry cliffs, weathered stone workmen\'s huts, and claustrophobic timber-shored mine tunnels with slippery wet vertical wooden ladders plunging deep into cold flooded shafts.',
  CAVE:
    'Monumental 1980s Tolkien High Fantasy dwarven stronghold oil painting (Alan Lee & John Howe Moria/Khazad-dûm grandeur with hints of Terry Pratchett whimsy): massive fan-vaulted subterranean dwarven stone halls, rune-carved pillars, roaring forge smithies, domed banquet halls with stone gargoyles, gleaming precious-metal inlaid throne rooms, vast iron gatehalls, narrow earthy lair caves, and mist-shrouded descending spiral staircases.',
  LABYRINTH:
    'Haunting 1980s Mythic High Fantasy subterranean oil painting (Alan Lee, John Howe, classic Greek-meets-Tolkien underground ruins): endless soaring monolithic stone columns fading into dense silver-grey subterranean gloom, worn cracked flagstone floors, drifting low mist, ancient weathered Minoan-dwarven relief carvings, and a shadowy skull-lined labyrinthine lair deep underground.',
  ORCHOLD:
    'Gritty 1980s Dark Fantasy & Comic Fantasy stronghold oil painting (Larry Elmore, Keith Parkinson, Terry Pratchett satirical contrast): steep trampled alpine mountain paths leading into crooked, damp, crude orc-carved rock tunnels lit by smoky iron wall sconces, dripping stalactites, cluttered filthy guardrooms, mold-fringed velvet waiting halls, and a hilariously gaudy gold-plated Orc Throne Room.',
  CATACOMB:
    'Atmospheric 1980s Gothic & Mythic High Fantasy oil painting (John Howe, Alan Lee, Michael Whelan): ancient subterranean burial catacombs lined with recessed stone tombs and flickering tallow candles, echoing vaulted ossuary corridors, bottomless underground chasms crossed by mystical unseen forces, a tapestry-draped oval dueling arena, and a radiant twelve-pillared marble celestial sanctuary.',
  LIMBO:
    'Surreal 1980s Cosmic Fantasy oil painting (Michael Whelan, Rodney Matthews): ethereal shadowless astral void of swirling iridescent violet, gold, and cyan stardust mist fading seamlessly into infinite darkness.',
  TREEHOUSE:
    'Enchanting 1980s Tolkien Elven Woodland Fantasy oil painting (Alan Lee, Brian Froud): organic carved living-oak treehouse platforms woven gracefully into towering forest boughs, arched wooden doorways, sunlit emerald canopy vistas, and cozy woodland quilt alcoves.',
  LEDGE:
    'Dramatic 1980s High Fantasy cliffside adventure oil painting (John Howe, Keith Parkinson): vertiginous narrow grey granite cliff ledges high above endless pine forests, shadowed cliff cavemouths, unstable crumbling rubble tunnels, ancient silent subterranean shrines, and sheer open rock pits.',
  DUNGEON:
    'Grim 1980s Sword-and-Sorcery castle dungeon oil painting (Larry Elmore, Keith Parkinson): ancient damp torchlit royal dungeon stone corridors, heavy rusted iron cell bars, damp straw-strewn prison cells, and a crude lantern-lit dungeon guardroom.',
  TOWER:
    'Dramatic 1980s Dark Sorcery Fantasy oil painting (Michael Whelan, Keith Parkinson, Larry Elmore): soaring obsidian-black wizard\'s tower crackling with violet-gold arcane energy — cluttered alchemical apothecaries, candle-choked chambers, scorched fireball rooms, spectral crypts, roaring permanent fire fountains, glittering forbidden treasuries, and dizzying high storm-swept window ledges.',
  PIRATE:
    'Swashbuckling 1980s Nautical Adventure Fantasy oil painting (N.C. Wyeth, Howard Pyle, Keith Parkinson): towering weathered wooden pirate galleon floating in a glittering tropical turquoise bay — sunlit timber decks, lofty crow\'s nest, cannon-lined foredeck, plank over shark-stalked waters, smoky porthole-lit mess hall, cramped copper-pot galley, carved crew bunks, powder barrels, and an opulent stern-windowed Captain\'s Quarters.',
  WASTE:
    'Epic 1980s Elemental Fire-Plane Fantasy oil painting (Michael Whelan, Keith Parkinson, Rodney Matthews): windswept obsidian-black volcanic dust plains beneath swirling fiery crimson skies, colossal blood-gold flaming gates flanked by rivers of molten magma, sulfur-crusted fiery halls, crystalline rainbow-refracting lava chambers, gleaming golden staircases, and the crystal-domed Fiery King\'s Hall.',
  HOME:
    'Warm eclectic 1980s Fantasy Wizard Sanctum oil painting (Alan Lee, Keith Parkinson, classic Michael Whelan pulp cover art): cozy firelit arch-mage studies, round-doored Tolkien hobbit holes, knight\'s sparring workrooms, serene alpine mountain clearings, shimmering golden desert oases, retro brushed-silver sci-fi scoutship cabins, and pristine sunlit marble halls.',
  HEAVEN:
    'Luminous 1980s Mythic Fantasy & Norse Mythology oil painting (Michael Whelan, Alan Lee, John Howe, Rodney Matthews): glowing pearly gates upon radiant white cloud banks, lush Edenic gardens, rainbow-refracting diamond palaces, silver seas, golden-bright Norse Valhalla halls roofed with shields and spear rafters, and sweeping mythic northern tundras, maple groves, redwoods, and sun-baked plains.',
  ZORK:
    'Iconic 1980s Infocom Adventure Fantasy paperback cover oil painting (classic Don Maitz, Larry Elmore, Alan Lee): weathered New England colonial White House with boarded windows and red mailbox in a sunlit meadow, towering pine forests, misty rocky river canyons with rainbows, colossal stone-and-concrete Flood Control Dam #3, cozy timber house interiors, and sprawling torchlit caverns of the Great Underground Empire.',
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

  if (room.zone === 'PIT') {
    return 'INFINITE COSMIC VOID (SEALED): Dramatic downward plunge through swirling twilight mists and sheer disappearing abyssal stone into an endless starry-dark void — ZERO architectural walls or windows.';
  }
  if (room.zone === 'DEAD') {
    if (room.key === 'dead2') {
      return 'INSIDE AN ENORMOUS WHALE GULLET (SEALED): Surreal dark painterly fantasy view sliding down the cavernous ribbed moist throat of a colossal leviathan whale with faint glowing sea-mist far behind — ZERO windows or sky.';
    }
    if (room.key === 'dead3') {
      return 'SURREAL SHADOW CHAMBER OF SHATTERED DREAMS (SEALED): Oppressive dim gothic fantasy chamber strewn with shattered gilt mirrors, wilted roses, broken crowns, and drifting violet-grey shadow mists — ZERO windows or sky.';
    }
    return 'BLACK CAVERNOUS AFTERLIFE HALL (SEALED): Colossal dim obsidian cavern hall of waiting spirits and swirling pale blue-gold wizardly summoning mists, ancient rune-carved monoliths, ZERO outdoor sky or windows.';
  }
  if (room.zone === 'ISLAND' && room.key === 'island12') {
    return 'OUTDOOR VOLCANIC LAVA WASTELAND: Full open sweeping ocean-island sky above a vast rugged expanse of cracked black basalt lava fields dotted with hardy coastal scrub and stunted windswept bushes.';
  }
  if (room.zone === 'OAKTREE') {
    if (room.key === 'oaktree9') {
      return 'OPEN-AIR CANOPY PAVILION (IN THE ILEX TREE): High amidst dense sunlit dark-green ilex leaves with open Mediterranean sky peeking through the branches, a whimsical hanging cloth pavilion with wind-billowed linen curtains, fringed parasol, and fluttering silk ribbons.';
    }
    if (room.key === 'oaktree12') {
      return 'OPEN-AIR WHITE MARBLE MANSION PORCH: Sunlit white stone portico open to the sky and fresh garden air, white balustrade and marble stairs descending west into exotic lush villa gardens, grand carved mansion double door to the east.';
    }
    if (room.key === 'oaktree7') {
      return 'SUNLIT ARISTOCRATIC GIRL\'S BEDROOM WITH ONE CLEAR GARDEN WINDOW: Charming 18th-century villa bedroom with white taffeta drapes, ornate Persian rug, tiny canopied bed with pale yellow damask cushions and roses, warm arched east doorway, and ONE clearly defined tall wooden-mullioned window looking out onto sunlit magnolia leaves and blue sky.';
    }
    if (room.key === 'oaktree8') {
      return 'GRAND MANSION MARBLE LANDING WITH STAINED GLASS: Sweeping curved marble staircase and polished stone landing flooded in jewel-toned colored sunlight pouring through a vast, sealed south-facing heraldic stained-glass window depicting a leaping golden leopard.';
    }
    if (room.key === 'oaktree10') {
      return 'OPULENT 18TH-CENTURY MANSION SALON WITH CLEAR TALL WINDOWS: Grand aristocratic drawing room with gleaming silver, glowing dark lacquer, carved gilt chairs, swan-neck sofas resting on lion paws, spiraling golden dust motes in sunbeams streaming through TWO clearly defined tall arched parlor windows overlooking sunlit villa gardens.';
    }
    if (room.zoneIndex >= 19) {
      return 'CRAMPED SUBTERRANEAN FOX BURROW (SEALED UNDERGROUND): Claustrophobic earthy dirt tunnel tangled with thick twisted oak roots descending into deep subterranean darkness (and a vast unseen black cavern mouth in the den) — ZERO outdoor sky or windows.';
    }
  }
  if (room.zone === 'CHURCH') {
    if (room.key === 'church1') {
      return 'OUTDOOR OVERGROWN CHURCHYARD: Full overcast misty sky above a weed-choked ancient churchyard with mossy leaning gravestones (NO readable text), crumbling stone paths, and the looming decaying Gothic stone church rising to the east.';
    }
    if (room.key === 'church19') {
      return 'OUTDOOR TREACHEROUS MARSH: Full gloomy misty sky over a treacherous waterlogged bog and dark reeds beside the graveyard path, bubbling murky peat water pulling downward.';
    }
    if (room.key === 'church22') {
      return 'EERIE SHADOW-SHROUDED BARROW MOUND: Overgrown ancient turf burial mound and weathered leaning uninscribed tombstone engulfed in heavy supernatural twilight darkness, twisted weeds, and eerie creeping mist under a brooding near-black sky.';
    }
    if (room.key === 'church2') {
      return 'DECAYING GOTHIC ARCHED CHURCH ENTRY WITH OPEN EXTERIOR ARCHWAY: Standing inside a grand carved mossy stone Gothic porch with shattered rotting oak doors on the wet flagstones and a clearly framed tall pointed stone archway opening directly out onto the misty overcast churchyard sky.';
    }
    if (room.key === 'church5' || room.key === 'church10' || room.key === 'church21') {
      return 'RUINED CHURCH INTERIOR WITH CLEAR GAPING ROOF HOLES TO THE SKY: Damp, moss-draped dilapidated medieval stone church nave with rotting wooden pews/altar/pulpit, rainwater glistening on worn flagstones, and clearly defined jagged gaping holes in the broken timber roof directly showing overcast grey sky overhead.';
    }
    if (room.key === 'church11' || room.key === 'church12') {
      return 'HIGH GOTHIC BELFRY TOWER CHAMBER WITH ARCHED LOUVER OPENINGS: Timber-and-stone upper church tower chamber (packed with massive tarnished bronze bells and hanging hemp ropes in the bell chamber), with clearly defined tall pointed Gothic arched stone window openings showing misty overcast sky outside.';
    }
    if (room.key === 'church20') {
      return 'CRUMBLING HOLLOW STONE TOWER SHAFT (SEALED): Dizzying dramatic view inside a dark mossy hollow medieval church tower as rotten wooden and wet stone stairs splinter away into the abyss below — ZERO exterior windows.';
    }
    if (room.key === 'church17') {
      return 'SEALED SUBTERRANEAN BARROW TOMB: Claustrophobic pitch-dark ancient stone burial chamber buried beneath the northern barrow, crumbling dusty relics and cobwebbed stone alcoves lit only by faint eerie gloom — ZERO windows or sky.';
    }
    return 'DAMP DECAYING MEDIEVAL CHURCH INTERIOR (SEALED): Cold, wet, moss-stained stone room, sagging rotten timber beams, dripping damp walls and slippery worn stone tower stairs lit by dim atmospheric gloom — ZERO exterior sky openings.';
  }
  if (room.zone === 'CASTLE') {
    if (room.key === 'castle2') {
      return 'OPEN-AIR RUINED STONE WATCHTOWER: Burnt-out roofless medieval watchtower rim with soot-blackened mossy battlements completely open to the dramatic outdoor sky, winding stone steps descending east.';
    }
    if (room.key === 'castle5') {
      return 'OPEN-AIR CASTLE CENTRAL COURTYARD: Vast cobbled medieval fortress courtyard completely open to the dramatic sky above, flickering iron wall torches casting warm reddish glow across ancient stone battlements and a massive carved north archway, with the dark arcane tower looming high overhead.';
    }
    if (room.key === 'castle11') {
      return 'CASTLE PORTCULLIS GATEHOUSE ARCHWAY WITH OPEN EXTERIOR VIEW: Standing beneath a massive medieval stone gatehouse vault with raised heavy iron portcullis spikes and overhead wooden pulley gears, looking straight through the wide pointed archway out onto the open sunlit/windy mountain path and sky.';
    }
    if (room.key === 'castle12') {
      return 'CASTLE STABLES WITH CLEAR OPEN WEST DOORWAY: Timber-and-stone medieval horse stables with fresh straw, wooden stalls, and tack, with a clearly defined wide open wooden doorway on the west wall looking directly out into the open stone castle courtyard and sky.';
    }
    if (room.key === 'castle18') {
      return 'INSIDE THE IRON MAIDEN (SEALED): Claustrophobic first-person view looking out from inside a dark riveted medieval iron coffin lined with forged iron spikes, with only thin vertical dark metal slits — ZERO outdoor sky.';
    }
    return 'TORCHLIT MEDIEVAL CASTLE INTERIOR (SEALED): Atmospheric heavy-stone fortress hall, ransacked royal chamber, kitchen, storeroom, secret passage, or dungeon lit dramatically by high iron wall torches, hearth embers, or faint magical stone wall radiance — ZERO exterior windows or sky.';
  }
  if (room.zone === 'ICECAVE') {
    if (room.key === 'icecave1') {
      return 'GLITTERING SNOW CAVE WITH CLEAR EAST CAVE MOUTH: Subterranean ice-and-snow cavern with deep untracked snow floor and glistening crystalline walls, featuring a clearly framed rugged snowy cave mouth opening on the east wall straight out into bright wintry alpine sky and snow peaks.';
    }
    if (room.key === 'icecave9') {
      return 'COZY WARM HIDDEN ICE STUDY (SEALED): Surprisingly warm, snug personal sanctuary carved inside the ice caverns — glowing brass desk lamp, wooden bookshelves, hanging wizardly robes and ornate weapons on the wall, warm rugs contrasting with frosted translucent blue ice arches — ZERO outdoor windows.';
    }
    if (room.key === 'icecave12') {
      return 'SUBTERRANEAN MAGICAL CRYSTAL POOL CAVERN (SEALED): Vast awe-inspiring ice-and-crystal cavern dominated by a mirror-still luminous silvery-azure pool reflecting glowing crystalline walls and gentle whimsical fantasy manatees gliding peacefully beneath the clear surface — ZERO outdoor sky.';
    }
    if (room.key === 'icecave13') {
      return 'SMOKY GRIMY FANTASY GAMBLING DEN (SEALED): Tacky, dimly lit subterranean gambling chamber contrasting sharply with the ice caves — smoky haze, cheap faded wall hangings, battered wooden mechanical gaming cabinets/tables, scattered playing cards, dice, and broken tankards — ZERO readable text, ZERO outdoor windows.';
    }
    return 'SUBTERRANEAN GLACIAL ICE CAVERN / PALACE (SEALED): Completely enclosed underground translucent blue-cyan ice hall, dripping icicle corridor, carved Norse saga hall, or cobwebbed shrine lit by luminous refracted glacial light and magical crystalline glow — ZERO outdoor sky or exterior windows.';
  }
  if (room.zone === 'QUARRY') {
    if (room.key === 'quarry1' || room.key === 'quarry2' || room.key === 'quarry3') {
      return 'OUTDOOR OPEN-AIR MOUNTAIN STONE QUARRY: Full sweeping dramatic sky above a rugged terraced grey-stone mountain quarry with stepped excavated cliff walls, loose scree, weathered timber mining gear, and (in quarry2) a small battered stone workmen\'s hut to the east.';
    }
    if (room.key === 'quarry8') {
      return 'FLOODED DARK MINESHAFT PLUNGE (SEALED): Dramatic vertigo-inducing view plunging downward inside a sheer wet black rock mine shaft past splintered broken wooden ladder rungs toward freezing black subterranean water far below — ZERO outdoor sky.';
    }
    return 'SEALED UNDERGROUND MINE TUNNEL / VERTICAL LADDER SHAFT: Completely enclosed claustrophobic rough-hewn dark rock mine passage, damp wooden-shored drift, or dripping vertical rock shaft with slippery rotting wooden ladder rungs lit only by faint lantern/torch glow — ZERO outdoor sky or windows.';
  }
  if (room.zone === 'CAVE') {
    if (room.key === 'cave31') {
      return 'TOP OF DWARVEN WEST TOWER WITH WIDE PANORAMIC ARCHED WINDOW: Small vaulted carved-stone lookout chamber high atop the dwarven west tower, featuring a clearly defined wide arched stone lookout window framing a sweeping sunlit fantasy panorama of the lush valley, distant golden desert, and the crackling black castle tower on the horizon.';
    }
    if (room.key === 'cave21') {
      return 'ROARING DWARVEN SMITHY FORGE (SEALED): Grand subterranean stone dwarven forge lit brilliantly by blazing orange-gold coal furnaces, glowing white-hot iron on massive steel anvils, tongs, bellows, and racks of masterwork hammers — ZERO outdoor windows.';
    }
    if (room.key === 'cave27') {
      return 'OPULENT DWARVEN TREASURY VAULT (SEALED): Vast vaulted subterranean dwarven stone treasury piled high with glinting gold coins, jeweled goblets, ornate ironbound chests, and a dramatic soot-blackened scorch silhouette burned onto the stone wall — ZERO outdoor windows.';
    }
    if (room.key === 'cave107' || room.key === 'cave108' || room.key === 'cave109') {
      return 'MIST-SHROUDED SUBTERRANEAN SPIRAL STAIRCASE (SEALED): Atmospheric carved stone spiral staircase descending into dense luminous silver-grey subterranean mist and (at cave109) opening toward an endless dimly lit underground labyrinth of colossal stone columns — ZERO outdoor sky.';
    }
    return 'SEALED SUBTERRANEAN DWARVEN FORTRESS / CAVERN: Completely enclosed underground carved dwarven stone hall, fan-vaulted chamber, low-ceilinged guardroom, pantry, kitchen, cellars, or narrow earthy cave lair lit by warm flickering wall sconces, iron braziers, or dim underground gloom — ZERO outdoor sky or exterior windows.';
  }
  if (room.zone === 'LABYRINTH') {
    const idx = room.zoneIndex || 0;
    if (room.key === 'labyrinth28') {
      return 'SUBTERRANEAN MINOTAUR\'S LAIR (SEALED): Colossal vaulted underground stone chamber deep beneath the labyrinth; eerie weathered ancient skulls, tarnished warrior helms, and shadowed alcoves line the brooding dark stonework around a mist-veiled stone floor lit by dim red-amber wall braziers — ZERO outdoor sky or windows.';
    }
    if (room.key === 'labyrinth26' || room.key === 'labyrinth27') {
      return 'SUBTERRANEAN LABYRINTH SPIRAL STAIRWAY (SEALED): Ancient carved stone spiral staircase plunging downward through eerie drifting grey mist past dramatic weathered stone bas-relief faces carved into the damp rock walls — ZERO outdoor sky.';
    }
    const mazeVariants = [
      'viewed along a diagonal colonnade of massive cracked fluted stone pillars disappearing into swirling ankle-deep silver mist',
      'centered on a shadowy four-way intersection of towering carved stone columns with a collapsed broken pillar drum resting on mossy flagstones',
      'looking down a receding row of colossal moss-streaked ancient columns draped with wispy cobwebs and faint distant amber torch-glow',
      'framing a narrow corridor between leaning rune-chiseled monolithic pillars with shallow dark water puddles reflecting dim vaulted arches above',
      'featuring an ancient weathered Minotaur-horn stone relief carved high on a central square pillar amid drifting subterranean fog',
      'looking across a sunken stepped stone floor surrounded by massive shadowed cylindrical columns fading into deep blue-grey cavern darkness',
    ];
    const variant = mazeVariants[idx % mazeVariants.length];
    return `SUBTERRANEAN PILLARED LABYRINTH (SEALED UNDERGROUND): Completely enclosed dark underground maze of towering ancient stone columns, ${variant}. Lit only by dim eerie subterranean gloom and faint distant glow — ZERO outdoor sky, ZERO windows, ZERO readable text.`;
  }
  if (room.zone === 'ORCHOLD') {
    if (room.key === 'orchold29') {
      return 'SECRET ESCAPE TUNNEL WITH CLEAR NORTH DAYLIGHT EXIT: Narrow rough-hewn stone escape passage leading out of the orc stronghold, with a clearly defined rugged vine-draped tunnel mouth on the north wall opening straight out to bright mountain daylight and sky.';
    }
    if (room.key === 'orchold28') {
      return 'GAUDY GOLD-PLATED ORC THRONE ROOM (SEALED UNDERGROUND): Completely enclosed subterranean royal chamber in glaring tacky contrast to the crude tunnels — hammered gold-plated walls, massive gaudy jewel-crusted throne on a dais at the north end, heavy crimson-and-gold curtains to the south, blazing iron braziers — ZERO outdoor windows.';
    }
    const idx = room.zoneIndex || 0;
    const orcVariants = [
      'crooked damp rough-hewn rock passage with dripping limestone stalactites and a smoky sputtering iron wall sconce',
      'jagged poorly-chiseled underground tunnel shored up with crooked splintered timber beams and scattered gnawed bones on wet flagstones',
      'sloping damp orc corridor with crude rusted iron wall brackets, puddles of murky water, and claw-scratched rock walls',
      'low jagged subterranean hallway curving around rough boulder outcrops with tattered orcish hide banners and flickering dim torchlight',
    ];
    const variant = orcVariants[idx % orcVariants.length];
    return `SEALED SUBTERRANEAN ORC STRONGHOLD: Completely enclosed underground orc compound (${variant}) — ZERO outdoor sky or exterior windows.`;
  }
  if (room.zone === 'CATACOMB') {
    if (room.key === 'catacomb47') {
      return 'THE FINAL RESTING PLACE — RADIANT MARBLE SANCTUARY (SEALED UNDERGROUND): Vast serene subterranean rectangular hall with polished gleaming white-and-grey marble floors, twelve tall fluted marble pillars lining the eastern and western walls, and a warm golden-white celestial sanctuary glow radiating from the northern altar — ZERO outdoor sky.';
    }
    if (room.key === 'catacomb46') {
      return 'THE HALL OF CHALLENGING — OVAL DUELING ARENA (SEALED UNDERGROUND): Grand soaring oval subterranean stone chamber hung with rich medieval tapestries depicting knights in single combat, gleaming racks of antique swords, shields, and armor lining the curved walls, lit by grand iron ring chandeliers — ZERO outdoor sky.';
    }
    if (room.key === 'catacomb45') {
      return 'SPHERICAL CARVED STONE UPDRAFT CHAMBER (SEALED UNDERGROUND): Eerie smoothly carved spherical subterranean rock chamber bathed in luminous silvery-gold magical light with swirling visible ribbons of upward rushing wind mist — ZERO outdoor sky.';
    }
    if (room.zoneIndex >= 38 && room.zoneIndex <= 44) {
      return 'SUBTERRANEAN BOTTOMLESS CHASM & STONE LEDGE (SEALED UNDERGROUND): Awe-inspiring dark underground abyss where sheer wet black cliff walls vanish both upward and downward into fathomless gloom, with a narrow ancient stone ledge / carved rock archway and faint eerie mystical blue-white light illuminating the void — ZERO outdoor sky.';
    }
    if (room.key === 'catacomb31') {
      return 'THE BEGGAR\'S ROOM — FOUR-ARCHWAY SANCTUM (SEALED UNDERGROUND): Large solemn rectangular carved-stone subterranean chamber with four grand stone archways (N/E/S/W) each crowned by a distinct sculpted symbolic bas-relief emblem (chalice, radiant sun, laurel wreath, crossed keys — NO readable English text), warm torch sconces, and a humble woven mat on the center flagstones — ZERO outdoor sky.';
    }
    const idx = room.zoneIndex || 0;
    const cataVariants = [
      'narrow vaulted stone burial corridor lined with deep recessed stone tomb niches, weathered effigies, and dripping tallow candles',
      'cobwebbed ancient subterranean crypt junction with arched stone coffins tucked into alcoves and faint drifting cool grave mist',
      'damp mossy Gothic catacomb passage with crumbling carved ossuary stonework, flickering iron wall sconces, and dark arched doorways',
      'low barrel-vaulted underground tomb gallery with recessed stone sarcophagi, ancient urns, and shadowy arched turns receding into gloom',
    ];
    const variant = cataVariants[idx % cataVariants.length];
    return `SEALED SUBTERRANEAN ANCIENT CATACOMBS: Completely enclosed underground burial labyrinth (${variant}) — ZERO outdoor sky or exterior windows.`;
  }
  if (room.zone === 'LIMBO') {
    return 'FORMLESS ASTRAL VOID (SEALED): Shadowless infinite expanse of swirling luminous opal, cyan, violet, and golden stardust light dissolving gently into deep velvet darkness — ZERO floors, ZERO walls, ZERO text.';
  }
  if (room.zone === 'TREEHOUSE') {
    if (room.key === 'treehouse1' || room.key === 'treehouse3') {
      return 'OPEN-AIR ELVEN TREEHOUSE PORCH / BALCONY: High amidst sunlit emerald forest treetops on a gracefully carved living-wood elven treehouse deck completely open to the golden-blue forest sky and sweeping woodland vista.';
    }
    if (room.key === 'treehouse2') {
      return 'ELVEN TREEHOUSE INTERIOR WITH CLEAR ARCHED CANOPY OPENINGS: Warm organically carved hollow-oak elven treehouse central hall with curved living timber walls and clearly defined arched branch doorways opening out onto bright sunlit green forest canopy.';
    }
    return 'COZY ENCLOSED ELVEN TREEHOUSE SLEEPING ALCOVE (SEALED): Warm curved carved-wood hollow tree sleeping chamber filled with thick layered woodland quilts, soft furs, and warm amber lantern glow — ZERO outdoor windows.';
  }
  if (room.zone === 'LEDGE') {
    if (room.key === 'ledge5') {
      return 'NARROW CLIFF CAVE WITH CLEAR SOUTH CAVEMOUTH: Long narrow rocky cliff cave with pale daylight streaming in through a clearly framed rugged cavemouth opening on the south wall showing bright misty sky and distant treetops.';
    }
    return 'SEALED DEEP UNDERGROUND TUNNEL / FORGOTTEN SANCTUM: Completely enclosed dark rocky subterranean tunnel with loose crumbling scree (ledge6) or placid ancient carved cavern radiating quiet primordial mystery (ledge7) — ZERO outdoor sky or windows.';
  }
  if (room.zone === 'DUNGEON') {
    const idx = room.zoneIndex || 0;
    if (room.key === 'dungeon10') {
      return 'ROYAL DUNGEON GUARDS ROOM (SEALED): Enclosed damp stone guardroom beneath the castle with a rumpled wooden cot against the south wall, rough timber table with three crude chairs, iron key rack, and a warm hanging oil lantern — ZERO exterior windows.';
    }
    if (/cell/i.test(room.title)) {
      const cellDetails = [
        'damp moldy straw pallet in the corner, rusted iron wall manacles, and heavy iron-barred cell door',
        'cracked stone flagstones, an overturned wooden bucket, faint tally scratches on the damp wall, and heavy iron cell bars',
        'narrow crumbling stone bench, a tin bowl, dripping moss on dark vaulted walls, and iron-barred prison door',
        'dark grim stone prison cell with tangled chains anchored to the floor, scattered straw, and dim corridor torchlight filtering through iron bars',
      ];
      return `SEALED MEDIEVAL CASTLE DUNGEON CELL: Claustrophobic windowless stone prison cell with ${cellDetails[idx % cellDetails.length]} — ZERO exterior windows or sky.`;
    }
    return 'SEALED TORCHLIT ROYAL DUNGEON CORRIDOR: Damp weathered medieval castle dungeon hallway lined with heavy iron-barred cell doors on both sides, flickering wall torches, and warm light seeping beneath a wooden guardroom door ahead — ZERO outdoor windows.';
  }
  if (room.zone === 'TOWER') {
    if (room.key === 'tower13') {
      return 'OUTDOOR PRECARIOUS BLACK TOWER WINDOW LEDGE: Dizzying open-air stone ledge high on the sheer crackling obsidian-black exterior wall of the Sorcerer\'s Tower, looking dramatically down into the tiny torchlit castle courtyard far below under brooding storm clouds.';
    }
    if (room.key === 'tower3') {
      return 'CANDLE-CHOKED SORCERER CHAMBER (SEALED): Surreal gothic stone tower room overflowing with hundreds of flickering wax candles of every shape, size, and color dripping cascades of wax across stone ledges and tables — ZERO exterior windows.';
    }
    if (room.key === 'tower9') {
      return 'PITCH-BLACK LEVITATION CHAMBER (SEALED): Eerie seamless matte-obsidian void room inside the black tower where even faint light barely clings to smooth curved black walls, with a single dimly glowing circular opening high overhead in the ceiling — ZERO windows.';
    }
    if (room.key === 'tower11') {
      return 'SHAZARETH\'S GRAND SORCERER\'S ROOM (SEALED): Vast vaulted obsidian-and-gold arcane sanctum crackling with sorcery — shimmering magical flames dancing along the carved walls and a magnificent permanent fountain of blazing golden-orange fire erupting from the center stone basin — ZERO exterior windows.';
    }
    return 'SEALED BLACK TOWER ARCANE CHAMBER: Enclosed dark obsidian-stone wizard tower room glowing with crackling violet-gold sorcery, spell shelves, scroll racks, scorched fireball walls, shadowy crypt mists, or guarded arcane treasure — ZERO outdoor sky or exterior windows.';
  }
  if (room.zone === 'PIRATE') {
    if (room.key === 'pirate14' || room.key === 'pirate16' || room.key === 'pirate17') {
      return 'OUTDOOR SUNLIT PIRATE NAUTICAL SCENE: Sweeping sunlit turquoise tropical sea and bright sky — viewed from the weathered timber aft deck with cabin stairs (pirate14), the raised quarterdeck helm with giant spoked wooden ship\'s wheel (pirate16), or a glittering white sandy tropical beach with the anchored wooden pirate galleon floating peacefully in the bay (pirate17).';
    }
    if (room.key === 'pirate9') {
      return 'PIRATE SHIP\'S MESS WITH CLEAR ROUND PORTHOLES: Dim timber-planked below-deck ship mess hall with long scarred wooden tables, sawdust-strewn floor, hanging lanterns, and THREE clearly defined round brass ship portholes along the hull wall showing bright sunlit ocean sky outside.';
    }
    if (room.key === 'pirate15') {
      return 'OPULENT PIRATE CAPTAIN\'S QUARTERS WITH CLEAR STERN WINDOWS: Rich wood-paneled galleon captain\'s cabin with red velvet drapes, brass astrolabes, a large polished oak table covered with an unrolled hand-drawn ocean map (NO readable text), and a wide clearly defined row of ornate wooden-mullioned stern gallery windows looking straight out over the sunlit sparkling sea and sky.';
    }
    return 'SEALED BELOW-DECK WOODEN PIRATE SHIP INTERIOR: Cramped atmospheric timber-planked pirate ship hold, copper-pot galley with iron stove, narrow creaking deck hallway, knife-carved crew bunkroom, or barrel-packed gunpowder magazine lit by swaying brass ship lanterns — ZERO exterior windows.';
  }
  if (room.zone === 'WASTE') {
    if (['waste1', 'waste2', 'waste6', 'waste7', 'waste8', 'waste9', 'waste11', 'waste12'].includes(room.key)) {
      return 'ELEMENTAL VOLCANIC WASTE OPEN-AIR FIRE SKY: Sweeping dramatic fiery crimson-and-amber volcanic sky arching over vast black volcanic ash plains, blood-gold flaming gates flanked by molten lava rivers (waste2), boiling magma cracks (waste9), rolled-gold open gardens reflecting molten pools (waste11), or a high golden crater ledge over erupting flames (waste12).';
    }
    if (room.key === 'waste5' || room.key === 'waste19') {
      return 'RADIANT CRYSTAL FIRE PALACE HALL (SEALED): Awe-inspiring subterranean hall carved of glittering multifaceted crystals (and crowned by a massive fiery crimson glass dome in waste19) refracting molten orange, gold, and ruby light in dazzling prismatic rainbows — ZERO outdoor weather openings.';
    }
    return 'SEALED VOLCANIC FIRE-PLANE HALL / GOLDEN STAIRS: Enclosed blazing subterranean lava-lit hall, sulfur-caked volcanic tunnel, precarious iron catwalk over leaping molten fire pits (waste4), gleaming golden staircases reflecting fiery crimson radiance, or molten-fountain grand Fire Hall (waste18) — ZERO cool outdoor sky.';
  }
  if (room.zone === 'HOME') {
    if (room.key === 'home5') {
      return 'OUTDOOR SACRED ALPINE CLEARING: Full sunlit misty-mountain sky above a serene amphitheatre clearing carved into living alpine granite rock, with a simple graceful carved stone ceremonial podium at center.';
    }
    if (room.key === 'home6') {
      return 'OUTDOOR SHIMMERING DESERT OASIS: Full blazing golden desert sky over a lush tranquil emerald oasis pool fringed by tall date palms and rippling golden sand dunes stretching to the shimmering horizon.';
    }
    if (room.key === 'home11') {
      return 'COZY TOLKIEN HOBBIT HOLE WITH ONE ROUND SUNLIT WINDOW: Warm round-timbered Shire hobbit study with a crackling brick fireplace on the left, plush overstuffed velvet armchair facing the hearth, floor-to-ceiling wooden bookshelves on the right, and ONE clearly defined round wooden Shire window looking out onto sunlit green hills.';
    }
    if (room.key === 'home9') {
      return 'RETRO-1980S SCI-FI FANTASY SCOUTSHIP CABIN (SEALED): Classic Michael Whelan / E.E. Doc Smith pulp space-opera starship cabin with brushed silver control consoles, amber glowing indicator gauges, curved viewport showing distant starry deep space — ZERO readable text or modern Earth windows.';
    }
    if (room.key === 'home19') {
      return 'HALL OF THE ANCIENTS — COLOSSAL SUN-SHAFT CAVERN (SEALED): Vast awe-inspiring subterranean carved rock hall where dramatic golden sunbeams slant down through long narrow sky-slots cut high in the soaring stone ceiling.';
    }
    if (room.key === 'home20') {
      return 'SPOTLESS WHITE WIZARD CLEAN ROOM (SEALED): Surreal minimalist gleaming white alabaster/ceramic wizard sanctuary chamber with soft overhead light, faint shimmering air currents descending to a finely perforated white floor, and a sleek white counter — ZERO readable text.';
    }
    if (room.zoneIndex >= 12 && room.zoneIndex <= 17) {
      const emptyVars = [
        'quiet unfurnished medieval wizard tower stone room with arched vaulted ceiling and warm dust motes',
        'bare ancient stone chamber with sweeping curved granite walls, polished flagstone floor, and a lone unlit iron sconce',
        'unfurnished timber-beamed sanctuary room awaiting a wizard\'s furnishings, warm atmospheric shadows',
        'simple octagonal carved-stone chamber with geometric floor tiles and serene golden ambient light',
      ];
      return `SEALED UNFURNISHED WIZARD CHAMBER: ${emptyVars[room.zoneIndex % emptyVars.length]} — ZERO exterior windows.`;
    }
    return 'COZY ENCLOSED WIZARD SANCTUM (SEALED): Atmospheric fireside wizard parlor, oak-desk arch-mage study, grand heroic painting gallery, knight\'s training workroom, subterranean crystal heart cavern, or marble raised-dais chamber lit by warm hearth fires and candles — ZERO exterior windows, ZERO readable text.';
  }
  if (room.zone === 'HEAVEN') {
    if (['heaven3', 'heaven13', 'heaven14', 'heaven17', 'heaven21', 'heaven22', 'heaven23', 'heaven25', 'heaven36'].includes(room.key)) {
      return 'MYTHIC HEAVENLY / NORSE HALL INTERIOR (SEALED): Grand mythic interior — vast sunlit canvas Tabernacle tent (heaven3), dazzling rainbow-refracting crystalline Diamond Palace (heaven13), cozy humble Cloud 13 room (heaven14), solemn medieval hall of relics (heaven17), silver-thatched Hall of the Slain Valaskjalf (heaven21), lapping crystal-water Sokkvabekk with two golden chairs (heaven22), towering mountain hall Thrymheim (heaven23), or monumental golden Valhalla roofed with shields and spear-rafters (heaven25) — ZERO readable text.';
    }
    return 'SWEEPING MYTHIC OPEN-SKY PARADISE / NORSE REALM / WILDERNESS: Vast luminous open sky matching the room\'s biome — glowing golden cloud banks & Pearly Gates, lush Eden gardens, Seventh Heaven with blue moon & golden sun, silver sea, glowing Alfheim glades, sunlit snowy tundra, maple & redwood forests, golden plains, or twilight bayou swamp — ZERO readable text.';
  }
  if (room.zone === 'ZORK') {
    const idx = room.zoneIndex || 0;
    const zorkOutdoors = new Set([2,3,4,5,6,7,8,9,10,11,12,13,14,15,16,17,18,19,20,22,31,32,54,55,56,57,64]);
    if (zorkOutdoors.has(idx)) {
      if (idx === 10) {
        return 'OUTDOOR ICONIC ZORK WEST OF HOUSE: Sunlit New England meadow facing the front of a charming weathered white colonial wooden house with boarded-up windows, a rustic red mailbox standing beside the dirt path, framed by lush pine woods under a bright painterly blue sky — ZERO readable text.';
      }
      if (idx === 22) {
        return 'OUTDOOR END OF RAINBOW RIVER CANYON: Narrow rocky beach along the sparkling Frigid River beneath towering sunlit white limestone cliffs, with a vivid luminous painterly rainbow arching right down to the rocky river shore under bright open sky.';
      }
      const forestVars = [
        'winding pine-needle trail flanked by towering mossy hemlocks and dappled golden shafts of sunlight',
        'dense ancient woodland clearing ringed by gnarled oaks, wild ferns, and drifting forest mist',
        'dimly lit deep timber forest path with mossy fallen logs and thick emerald undergrowth',
        'sun-dappled woodland track where high pine boughs arch overhead toward distant rocky ridges',
      ];
      const extra = /forest|clearing/i.test(room.title) ? ` (${forestVars[idx % forestVars.length]})` : '';
      return `OUTDOOR CLASSIC ZORK OVERWORLD SCENE${extra}: Full sweeping painterly sky and natural daylight matching the White House meadow, ancient New England forest, Aragain Falls canyon, Flood Control Dam #3, or White Cliffs shoreline — ZERO readable text.`;
    }
    if (idx === 21) {
      return 'WHITE HOUSE KITCHEN WITH ONE CLEAR AJAR EAST WINDOW: Cozy weathered colonial wooden kitchen with scrubbed timber prep table, dark brick chimney flue, dark wooden stairs rising up, and ONE clearly defined small wooden sash window slightly ajar on the east wall looking out into sunlit green forest trees.';
    }
    if (idx === 24) {
      return 'ICONIC ZORK LIVING ROOM (SEALED): Atmospheric colonial wooden parlor with a gleaming glass-fronted trophy case on the wall, rich crimson-and-gold oriental rug centered on plank floors, a heavy nailed-shut gothic wooden door on the west wall (carved arcane emblem, NO readable text), and warm oil-lamp glow — ZERO exterior windows.';
    }
    if (idx === 50) {
      return 'ZORK MIRROR ROOM (SEALED): Tall square subterranean carved-stone chamber whose entire south wall is a colossal ornate antique silvered mirror reflecting the torchlit cavern back into infinity — ZERO exterior windows.';
    }
    if (idx === 53) {
      return 'ZORK ENTRANCE TO HADES (SEALED): Foreboding dark subterranean stone cavern standing before a towering iron-and-basalt underworld archway glowing with eerie sulfurous crimson haze and swirling ghostly mists beyond — ZERO readable text, ZERO outdoor sky.';
    }
    if (idx === 58) {
      return 'ZORK TORCH ROOM (SEALED): Grand domed subterranean circular stone chamber with a circular wooden gallery railing 20 feet up around the dome rim and a pristine glowing white marble pedestal standing dramatically in the center — ZERO outdoor sky.';
    }
    const mazeVars = [
      'low twisting hand-hewn limestone tunnel curving sharply around mossy rock outcrops',
      'narrow rugged underground crawlway with damp stalactites and weathered torch soot on the ceiling',
      'cramped branching cavern passage with scattered loose scree and shadowy dark alcoves',
      'irregular subterranean stone passage lit by faint warm lantern glow vanishing around a tight bend',
    ];
    const extra = /maze|passage|cave|dead end/i.test(room.title) ? ` (${mazeVars[idx % mazeVars.length]})` : '';
    return `SEALED GREAT UNDERGROUND EMPIRE INTERIOR (ZORK)${extra}: Completely enclosed subterranean cavern, attic, cellar, art gallery, 69-color paint-splattered studio, troll room, reservoir shore, Egyptian tomb, ancient temple, or dam maintenance room — ZERO outdoor sky or exterior windows, ZERO readable text.`;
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
