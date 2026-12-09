#!/usr/bin/env node
/**
 * Builds the smart-deduplicated object sprite manifest for AberMUD IV.
 * - Outputs web/public/data/object-sprites.json (id -> slug & name -> slug lookup)
 * - Outputs scripts/object-catalog.json (unique sprite list + 2x2 sheet groupings)
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const worldPath = path.join(rootDir, 'web', 'public', 'data', 'world.json');
const world = JSON.parse(fs.readFileSync(worldPath, 'utf8'));

function clean(s) {
  return String(s || '').replace(/\s+/g, ' ').trim();
}

function baseSlug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
}

/**
 * Determine a smart deduplicated sprite slug for a given object.
 * Merges identical copies (44 doors, 9 cakes, 9 tuxedos, 7 pillows...)
 * while splitting visually distinct color/material variants.
 */
function pickSlug(obj) {
  const name = clean(obj.name).toLowerCase();
  const slug = baseSlug(name);
  const d0 = clean((obj.descriptions || [])[0]).toLowerCase();
  const ex = clean(obj.examine).toLowerCase();
  const txt = `${d0} ${ex}`;

  if (!slug || slug === 'weather' || slug === 'nothing') return null;
  if (!d0 && !ex && obj.fixed) return null;

  // Color / material variant splits for iconic multi-variant items
  if (slug === 'candle') {
    if (/\bred\b/.test(txt)) return 'candle_red';
    if (/\bblue\b/.test(txt)) return 'candle_blue';
    if (/\bgreen\b/.test(txt)) return 'candle_green';
  }
  if (slug === 'coins') {
    if (/\bsilver\b/.test(txt)) return 'coins_silver';
    if (/\bplatinum\b/.test(txt)) return 'coins_platinum';
    if (/\bcopper\b/.test(txt)) return 'coins_copper';
    return 'coins_gold';
  }
  if (slug === 'key') {
    if (/\bsilver\b/.test(txt)) return 'key_silver';
    if (/\brusty|iron\b/.test(txt)) return 'key_iron';
    if (/\bbrass|gold\b/.test(txt)) return 'key_brass';
    return 'key_long';
  }
  if (slug === 'shield') {
    if (/\bsilver|coat of arms\b/.test(txt)) return 'shield_silver';
    if (/\bblack\b/.test(txt)) return 'shield_black';
    if (/\bpainted\b/.test(txt)) return 'shield_painted';
    return 'shield_wood';
  }
  if (slug === 'robe') {
    if (/\bblack|lightning\b/.test(txt)) return 'robe_black';
    if (/\bscarlet|red\b/.test(txt)) return 'robe_scarlet';
    if (/\bregal|gold|royal\b/.test(txt)) return 'robe_regal';
    return 'robe_worn';
  }
  if (slug === 'staff') {
    if (/\bgolden|hellish|red\b/.test(txt)) return 'staff_gold';
    if (/\bruned|strange markings\b/.test(txt)) return 'staff_runed';
    return 'staff_wood';
  }
  if (slug === 'orb') {
    if (/\bplatinum\b/.test(txt)) return 'orb_platinum';
    if (/\bwhite|glowing\b/.test(txt)) return 'orb_white';
    return 'orb_gold';
  }
  if (slug === 'dagger') {
    if (/\bicy|ice\b/.test(txt)) return 'dagger_ice';
    return 'dagger';
  }
  if (slug === 'sceptre') {
    if (/\bsilver\b/.test(txt)) return 'sceptre_silver';
    return 'sceptre_gold';
  }
  if (slug === 'plate') {
    if (/\bgold\b/.test(txt)) return 'plate_gold';
    return 'plate_silver';
  }
  if (slug === 'wand') {
    if (/\bred\b/.test(txt)) return 'wand_red';
    return 'wand';
  }
  if (slug === 'bracelet') {
    if (/\bplatinum\b/.test(txt)) return 'bracelet_platinum';
    return 'bracelet_gold';
  }
  if (slug === 'cup') {
    if (/\bchina|tea\b/.test(txt)) return 'cup_china';
    return 'cup_stone';
  }
  if (slug === 'pick') {
    if (/\bice\b/.test(txt)) return 'pick_ice';
    return 'pick';
  }
  if (slug === 'ring') {
    if (/\bdiamond\b/.test(txt)) return 'ring_diamond';
    return 'ring_gold';
  }
  if (slug === 'ball') {
    if (/\bcrystal\b/.test(txt)) return 'ball_crystal';
    if (/\blight\b/.test(txt)) return 'ball_light';
    return 'ball';
  }
  if (slug === 'door') {
    if (/\biron|metal|steel|maiden\b/.test(txt)) return 'door_iron';
    return 'door';
  }
  if (slug === 'book') {
    if (/\bmusic\b/.test(txt)) return 'book_music';
    if (/\biron\b/.test(txt)) return 'book_iron';
    return 'book';
  }
  if (slug === 'knife') {
    if (/\bsurgeon|curved\b/.test(txt)) return 'knife_curved';
    return 'knife';
  }
  if (slug === 'gem') {
    if (/\borange\b/.test(txt)) return 'gem_orange';
    return 'gem';
  }
  if (slug === 'throne') {
    if (/\bice|icy\b/.test(txt)) return 'throne_ice';
    return 'throne';
  }
  if (slug === 'disc') {
    if (/\bmithril\b/.test(txt)) return 'disc_mithril';
    return 'disc';
  }
  if (slug === 'ale') {
    if (/\bskin\b/.test(txt)) return 'ale_skin';
    return 'ale_bottle';
  }
  if (slug === 'sword') {
    if (/\bgold|golden\b/.test(txt)) return 'sword_gold';
    if (/\bfire|flaming\b/.test(txt)) return 'sword_fire';
    return 'sword';
  }
  return slug;
}

function needsMagentaChroma(slug, name, desc, examine) {
  const txt = `${slug} ${name} ${desc} ${examine}`.toLowerCase();
  return /\b(green|emerald|jade|olive|moss|ivy|leaf|leaves|clover|herb|herbs|apple|garland|wreath|evergreen|fern|vine|vines|bush|tree|plant|flower|flowers|rose|thorns|lily|mistletoe|cactus|seaweed|slime|acid|poison|frog|toad|lizard|goblin|orc|malachite|peridot|forest|turquoise|teal|mint|sage|pickle|lettuce|cabbage|pea|lime|cucumber|meadow|grass|broccoli|emerald)\b/.test(txt);
}

const byId = {};
const byName = {};
const catalogMap = new Map();

for (const obj of world.objects || []) {
  const slug = pickSlug(obj);
  if (!slug) continue;
  byId[obj.id] = slug;
  const nKey = baseSlug(obj.name);
  if (nKey && !byName[nKey]) byName[nKey] = slug;

  const d0 = clean((obj.descriptions || []).find((x) => clean(x)));
  const ex = clean(obj.examine);

  if (!catalogMap.has(slug)) {
    catalogMap.set(slug, {
      slug,
      name: clean(obj.name),
      fixed: Boolean(obj.fixed),
      sampleId: obj.id,
      desc: d0,
      examine: ex.slice(0, 220),
      chroma: needsMagentaChroma(slug, obj.name, d0, ex) ? 'magenta' : 'green',
      objectIds: [obj.id],
    });
  } else {
    const entry = catalogMap.get(slug);
    entry.objectIds.push(obj.id);
    if (!entry.desc && d0) entry.desc = d0;
    if (!entry.examine && ex) entry.examine = ex.slice(0, 220);
    if (needsMagentaChroma(slug, obj.name, d0, ex)) entry.chroma = 'magenta';
  }
}

const items = [...catalogMap.values()];

// Put 4 iconic starter items first so Sheet 1 is our instant visual test sheet!
const priority = ['umbrella', 'candlestick', 'fire', 'pit'];
items.sort((a, b) => {
  const pa = priority.indexOf(a.slug);
  const pb = priority.indexOf(b.slug);
  if (pa !== -1 || pb !== -1) return (pa === -1 ? 99 : pa) - (pb === -1 ? 99 : pb);
  if (a.chroma !== b.chroma) return a.chroma === 'green' ? -1 : 1;
  return a.slug.localeCompare(b.slug);
});

// Group into homogeneous 2x2 sheets (4 items per sheet, same chroma color per sheet)
const greenItems = items.filter((i) => i.chroma === 'green');
const magentaItems = items.filter((i) => i.chroma === 'magenta');

const sheets = [];
let sheetIdx = 1;
for (const [chroma, list] of [
  ['green', greenItems],
  ['magenta', magentaItems],
]) {
  for (let i = 0; i < list.length; i += 4) {
    sheets.push({
      id: `sheet_${String(sheetIdx++).padStart(3, '0')}`,
      chroma,
      items: list.slice(i, i + 4),
    });
  }
}

const mappingOut = path.join(rootDir, 'web', 'public', 'data', 'object-sprites.json');
fs.writeFileSync(
  mappingOut,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      totalObjectsMapped: Object.keys(byId).length,
      uniqueSprites: items.length,
      byId,
      byName,
    },
    null,
    2
  )
);

const catalogOut = path.join(__dirname, 'object-catalog.json');
fs.writeFileSync(
  catalogOut,
  JSON.stringify(
    {
      generatedAt: new Date().toISOString(),
      uniqueSprites: items.length,
      greenCount: greenItems.length,
      magentaCount: magentaItems.length,
      totalSheets: sheets.length,
      sheets,
    },
    null,
    2
  )
);

console.log({
  totalObjectsMapped: Object.keys(byId).length,
  uniqueSprites: items.length,
  greenSprites: greenItems.length,
  magentaSprites: magentaItems.length,
  total2x2Sheets: sheets.length,
  sheet1Preview: sheets[0].items.map((x) => `${x.slug} (${x.name})`),
});
