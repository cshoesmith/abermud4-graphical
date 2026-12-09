/**
 * Per-Room Animated Light & Flicker Overlay Engine
 *
 * Maps image-space coordinates (0..1) through the exact `object-fit: cover` +
 * `scale(1.02)` projection of `.scene-img` so flickering braziers, glowing pits,
 * roaring hearths, hanging lanterns, arcane runes, and twinkling tunnel crystals
 * stay pixel-locked to the painted artwork at any window aspect ratio.
 */

export const ROOM_LIGHT_PROFILES = {
  // The Temple Of Paradise — sacred brazier fire + glowing sunken stone pit
  start1: {
    ambience: 'hearth',
    lights: [
      {
        type: 'fire',
        x: 0.222,
        y: 0.585,
        radius: 0.21,
        color: [255, 162, 54],
        coreColor: [255, 228, 145],
        intensity: 0.52,
        embers: 14,
        emberSpread: 0.055,
      },
      {
        type: 'pit',
        x: 0.725,
        y: 0.895,
        radius: 0.20,
        color: [255, 134, 38],
        coreColor: [255, 204, 110],
        intensity: 0.44,
        embers: 7,
        emberSpread: 0.08,
      },
    ],
  },

  // The Village Church — warm glowing floor pit + sunlit dust shimmer
  start2: {
    ambience: 'sanctuary',
    lights: [
      {
        type: 'pit',
        x: 0.605,
        y: 0.805,
        radius: 0.18,
        color: [255, 148, 86],
        coreColor: [232, 168, 255],
        intensity: 0.48,
        embers: 8,
        emberSpread: 0.07,
      },
      {
        type: 'shimmer',
        x: 0.22,
        y: 0.43,
        radius: 0.22,
        color: [255, 224, 146],
        intensity: 0.20,
      },
    ],
  },

  // Warm Haven — roaring stone hearth, brass overhead lantern & wall sconces
  haven1: {
    ambience: ['hearth', 'tavern'],
    lights: [
      {
        type: 'fire',
        x: 0.115,
        y: 0.61,
        radius: 0.29,
        color: [255, 148, 42],
        coreColor: [255, 226, 138],
        intensity: 0.58,
        embers: 16,
        emberSpread: 0.065,
      },
      {
        type: 'lantern',
        x: 0.610,
        y: 0.202,
        radius: 0.095,
        color: [255, 198, 98],
        intensity: 0.36,
      },
      {
        type: 'candle',
        x: 0.283,
        y: 0.175,
        radius: 0.065,
        color: [255, 206, 116],
        intensity: 0.34,
      },
      {
        type: 'candle',
        x: 0.822,
        y: 0.258,
        radius: 0.075,
        color: [255, 200, 108],
        intensity: 0.36,
      },
    ],
  },

  // The Old Seadog — swaying ship lanterns along the oak bar
  village8: {
    ambience: ['tavern', 'seaside_muffled'],
    lights: [
      {
        type: 'lantern',
        x: 0.916,
        y: 0.232,
        radius: 0.135,
        color: [255, 188, 78],
        intensity: 0.46,
      },
      {
        type: 'lantern',
        x: 0.704,
        y: 0.345,
        radius: 0.09,
        color: [255, 182, 74],
        intensity: 0.38,
      },
      {
        type: 'lantern',
        x: 0.649,
        y: 0.402,
        radius: 0.065,
        color: [255, 180, 74],
        intensity: 0.32,
      },
    ],
  },

  // Village Shore — glowing Elizabethan theatre sconces overlooking the beach
  village12: {
    ambience: ['seaside'],
    lights: [
      {
        type: 'lantern',
        x: 0.307,
        y: 0.398,
        radius: 0.065,
        color: [255, 188, 74],
        intensity: 0.42,
      },
      {
        type: 'lantern',
        x: 0.429,
        y: 0.428,
        radius: 0.055,
        color: [255, 186, 74],
        intensity: 0.36,
      },
      {
        type: 'lantern',
        x: 0.276,
        y: 0.492,
        radius: 0.048,
        color: [255, 184, 72],
        intensity: 0.34,
      },
    ],
  },

  // The Jetty — swaying brass storm-lantern over the waves
  village13: {
    ambience: ['seaside'],
    lights: [
      {
        type: 'lantern',
        x: 0.292,
        y: 0.258,
        radius: 0.12,
        color: [255, 198, 92],
        intensity: 0.44,
      },
    ],
  },

  // Behind The Bar — hanging pub lanterns
  village9: {
    ambience: ['tavern', 'seaside_muffled'],
    lights: [
      { type: 'lantern', x: 0.916, y: 0.232, radius: 0.135, color: [255, 188, 78], intensity: 0.46 },
      { type: 'lantern', x: 0.704, y: 0.345, radius: 0.09, color: [255, 182, 74], intensity: 0.38 },
      { type: 'lantern', x: 0.649, y: 0.402, radius: 0.065, color: [255, 180, 74], intensity: 0.32 },
    ],
  },

  // Barman's Room — cozy sea-cabin oil lanterns
  village10: {
    ambience: ['tavern', 'seaside_muffled'],
    lights: [
      { type: 'lantern', x: 0.629, y: 0.235, radius: 0.13, color: [255, 196, 86], intensity: 0.46 },
      { type: 'lantern', x: 0.682, y: 0.578, radius: 0.10, color: [255, 190, 82], intensity: 0.42 },
    ],
  },

  // The Village Hospital — warm glowing emergency door crack & small cast-iron stove
  village25: {
    ambience: 'sanctuary',
    lights: [
      { type: 'pit', x: 0.626, y: 0.56, radius: 0.14, color: [255, 166, 62], coreColor: [255, 224, 138], intensity: 0.44 },
      { type: 'fire', x: 0.388, y: 0.72, radius: 0.08, color: [255, 140, 42], coreColor: [255, 212, 118], intensity: 0.36 },
    ],
  },

  // Hidden Hut — crackling stone hearth & bedside table candles
  valley34: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.54, y: 0.64, radius: 0.14, color: [255, 152, 46], coreColor: [255, 224, 138], intensity: 0.46, embers: 7, emberSpread: 0.03 },
      { type: 'candle', x: 0.074, y: 0.635, radius: 0.055, color: [255, 206, 116], intensity: 0.34 },
      { type: 'candle', x: 0.102, y: 0.595, radius: 0.05, color: [255, 206, 116], intensity: 0.32 },
    ],
  },

  // The Hermit's Hut — low glowing stone hearth embers
  blizzard113: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.108, y: 0.70, radius: 0.14, color: [255, 136, 38], coreColor: [255, 208, 112], intensity: 0.38, embers: 5, emberSpread: 0.03 },
    ],
  },

  // The Arena — flickering wall torches and glowing entrance brazier
  blizzard122: {
    ambience: null,
    lights: [
      { type: 'fire', x: 0.102, y: 0.195, radius: 0.13, color: [255, 156, 46], coreColor: [255, 228, 145], intensity: 0.46, embers: 6, emberSpread: 0.025 },
      { type: 'fire', x: 0.952, y: 0.205, radius: 0.12, color: [255, 156, 46], coreColor: [255, 228, 145], intensity: 0.46, embers: 6, emberSpread: 0.025 },
      { type: 'fire', x: 0.695, y: 0.655, radius: 0.11, color: [255, 148, 42], coreColor: [255, 222, 132], intensity: 0.44, embers: 6, emberSpread: 0.03 },
      { type: 'candle', x: 0.720, y: 0.455, radius: 0.07, color: [255, 168, 54], intensity: 0.38 },
      { type: 'candle', x: 0.174, y: 0.275, radius: 0.065, color: [255, 162, 50], intensity: 0.36 },
    ],
  },

  // Opera Grand Staircase — glittering crystal chandeliers & marble candelabras
  opera8: {
    ambience: 'sanctuary',
    lights: [
      { type: 'lantern', x: 0.515, y: 0.15, radius: 0.18, color: [255, 214, 128], intensity: 0.38 },
      { type: 'lantern', x: 0.592, y: 0.265, radius: 0.11, color: [255, 210, 122], intensity: 0.32 },
      { type: 'candle', x: 0.322, y: 0.505, radius: 0.09, color: [255, 200, 102], intensity: 0.40 },
      { type: 'candle', x: 0.748, y: 0.458, radius: 0.10, color: [255, 200, 102], intensity: 0.42 },
    ],
  },

  // Opera Furnaces — roaring coal grates & drifting sparks
  opera18: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.195, y: 0.65, radius: 0.22, color: [255, 138, 34], coreColor: [255, 224, 134], intensity: 0.54, embers: 14, emberSpread: 0.05 },
      { type: 'fire', x: 0.665, y: 0.62, radius: 0.16, color: [255, 134, 32], coreColor: [255, 218, 126], intensity: 0.46, embers: 8, emberSpread: 0.04 },
      { type: 'fire', x: 0.438, y: 0.59, radius: 0.11, color: [255, 140, 38], coreColor: [255, 216, 120], intensity: 0.38 },
    ],
  },

  // The Phantom's Lair — flickering Gothic candelabras & pipe-organ candles
  opera35: {
    ambience: 'sanctuary',
    lights: [
      { type: 'candle', x: 0.045, y: 0.435, radius: 0.08, color: [255, 198, 98], intensity: 0.38 },
      { type: 'candle', x: 0.358, y: 0.545, radius: 0.095, color: [255, 198, 98], intensity: 0.42 },
      { type: 'candle', x: 0.525, y: 0.535, radius: 0.08, color: [255, 196, 94], intensity: 0.36 },
      { type: 'candle', x: 0.855, y: 0.42, radius: 0.14, color: [255, 202, 106], intensity: 0.38 },
    ],
  },

  // Inside the Grand Oak — twinkling constellation of magical multi-colored star flowers
  eforest10: {
    ambience: 'sanctuary',
    lights: [
      {
        type: 'sparkles',
        points: [
          { x: 0.20, y: 0.08, c: [255, 108, 128] },
          { x: 0.36, y: 0.15, c: [255, 118, 148] },
          { x: 0.45, y: 0.14, c: [198, 148, 255] },
          { x: 0.53, y: 0.24, c: [152, 198, 255] },
          { x: 0.65, y: 0.09, c: [130, 210, 255] },
          { x: 0.72, y: 0.08, c: [148, 224, 255] },
          { x: 0.77, y: 0.18, c: [255, 224, 128] },
          { x: 0.82, y: 0.17, c: [255, 214, 112] },
          { x: 0.64, y: 0.34, c: [255, 218, 132] },
          { x: 0.32, y: 0.32, c: [204, 132, 255] },
          { x: 0.88, y: 0.36, c: [255, 138, 122] },
        ],
      },
    ],
  },

  // Sea of Holes — whimsical violet hookah shimmer
  sea11: {
    ambience: ['seaside'],
    lights: [
      { type: 'arcane', x: 0.618, y: 0.35, radius: 0.14, color: [214, 134, 255], intensity: 0.34 },
    ],
  },

  // Underwater Treasure Room — glittering sunken gold and emerald shafts
  sea12: {
    ambience: ['underwater'],
    lights: [
      { type: 'shimmer', x: 0.50, y: 0.14, radius: 0.34, color: [110, 224, 232], intensity: 0.24 },
      {
        type: 'sparkles',
        points: [
          { x: 0.32, y: 0.69, c: [255, 220, 110] },
          { x: 0.36, y: 0.94, c: [255, 230, 130] },
          { x: 0.79, y: 0.75, c: [255, 218, 106] },
          { x: 0.82, y: 0.78, c: [96, 245, 178] },
          { x: 0.73, y: 0.93, c: [96, 245, 178] },
        ],
      },
    ],
  },

  // Gate of Sorcerers — glowing arcane gate runes, archway torches & Warm Haven windows
  blizzard68: {
    ambience: null,
    lights: [
      {
        type: 'arcane',
        x: 0.345,
        y: 0.47,
        radius: 0.14,
        color: [110, 218, 255],
        intensity: 0.36,
      },
      {
        type: 'arcane',
        x: 0.675,
        y: 0.47,
        radius: 0.14,
        color: [110, 218, 255],
        intensity: 0.36,
      },
      {
        type: 'candle',
        x: 0.483,
        y: 0.632,
        radius: 0.055,
        color: [255, 174, 62],
        intensity: 0.42,
      },
      {
        type: 'candle',
        x: 0.561,
        y: 0.632,
        radius: 0.055,
        color: [255, 174, 62],
        intensity: 0.42,
      },
      {
        type: 'lantern',
        x: 0.815,
        y: 0.54,
        radius: 0.075,
        color: [255, 192, 88],
        intensity: 0.34,
      },
      {
        type: 'lantern',
        x: 0.852,
        y: 0.71,
        radius: 0.08,
        color: [255, 186, 82],
        intensity: 0.34,
      },
    ],
  },

  // Deep Tunnel — bioluminescent cyan-emerald vaulted stone shimmer
  valley71: {
    ambience: 'cave',
    lights: [
      {
        type: 'arcane',
        x: 0.495,
        y: 0.21,
        radius: 0.30,
        color: [112, 232, 218],
        intensity: 0.28,
      },
    ],
  },

  // Dark Tunnel — twinkling embedded gemstone veins along the cavern rock
  valley72: {
    ambience: 'cave',
    lights: [
      {
        type: 'sparkles',
        points: [
          { x: 0.09, y: 0.64, c: [255, 92, 118] },
          { x: 0.15, y: 0.48, c: [98, 245, 152] },
          { x: 0.22, y: 0.26, c: [110, 200, 255] },
          { x: 0.27, y: 0.14, c: [98, 245, 152] },
          { x: 0.48, y: 0.18, c: [255, 110, 140] },
          { x: 0.56, y: 0.36, c: [255, 98, 128] },
          { x: 0.57, y: 0.46, c: [92, 245, 148] },
          { x: 0.64, y: 0.61, c: [255, 115, 130] },
          { x: 0.91, y: 0.54, c: [96, 242, 152] },
          { x: 0.89, y: 0.67, c: [208, 132, 255] },
          { x: 0.94, y: 0.22, c: [118, 218, 255] },
        ],
      },
    ],
  },

  // The Pit — eerie swirling cosmic void abyss
  pit1: {
    ambience: 'cave',
    lights: [
      {
        type: 'arcane',
        x: 0.50,
        y: 0.08,
        radius: 0.28,
        color: [255, 198, 134],
        intensity: 0.24,
      },
      {
        type: 'arcane',
        x: 0.50,
        y: 0.78,
        radius: 0.34,
        color: [118, 136, 232],
        intensity: 0.22,
      },
    ],
  },

  // Dead — cavernous afterlife hall with arcane summoning wisps
  dead1: {
    ambience: 'cave',
    lights: [
      {
        type: 'arcane',
        x: 0.28,
        y: 0.42,
        radius: 0.26,
        color: [132, 206, 255],
        intensity: 0.30,
      },
      {
        type: 'arcane',
        x: 0.52,
        y: 0.44,
        radius: 0.22,
        color: [255, 224, 140],
        intensity: 0.24,
      },
    ],
  },

  // Mansion Landing — jewel-toned heraldic stained-glass sunlight shimmer
  oaktree8: {
    lights: [
      {
        type: 'shimmer',
        x: 0.80,
        y: 0.35,
        radius: 0.28,
        color: [255, 214, 128],
        intensity: 0.24,
      },
      {
        type: 'shimmer',
        x: 0.46,
        y: 0.84,
        radius: 0.32,
        color: [255, 196, 136],
        intensity: 0.20,
      },
    ],
  },

  // Mansion Salon — glittering brass chandeliers & candlelit candelabras
  oaktree10: {
    lights: [
      {
        type: 'candle',
        x: 0.50,
        y: 0.14,
        radius: 0.14,
        color: [255, 214, 120],
        intensity: 0.30,
      },
      {
        type: 'candle',
        x: 0.65,
        y: 0.24,
        radius: 0.10,
        color: [255, 210, 114],
        intensity: 0.26,
      },
      {
        type: 'candle',
        x: 0.96,
        y: 0.55,
        radius: 0.11,
        color: [255, 198, 96],
        intensity: 0.32,
      },
    ],
  },

  // Fox Den — glowing red-amber lantern perched beside the cavern sign
  oaktree21: {
    ambience: 'cave',
    lights: [
      {
        type: 'lantern',
        x: 0.855,
        y: 0.385,
        radius: 0.19,
        color: [255, 112, 42],
        coreColor: [255, 220, 124],
        intensity: 0.56,
      },
    ],
  },

  // The Northeast Barrow — lone flickering graveyard lantern in the foreground
  church22: {
    lights: [
      {
        type: 'lantern',
        x: 0.895,
        y: 0.935,
        radius: 0.22,
        color: [255, 152, 48],
        coreColor: [255, 228, 146],
        intensity: 0.52,
        embers: 5,
        emberSpread: 0.04,
      },
    ],
  },

  // Castle Central Courtyard — flickering high battlement wall torches
  castle5: {
    lights: [
      { type: 'fire', x: 0.045, y: 0.34, radius: 0.14, color: [255, 146, 44], coreColor: [255, 224, 136], intensity: 0.48, embers: 5, emberSpread: 0.03 },
      { type: 'fire', x: 0.955, y: 0.36, radius: 0.14, color: [255, 146, 44], coreColor: [255, 224, 136], intensity: 0.48, embers: 5, emberSpread: 0.03 },
      { type: 'candle', x: 0.245, y: 0.48, radius: 0.09, color: [255, 162, 56], intensity: 0.40 },
      { type: 'candle', x: 0.755, y: 0.48, radius: 0.09, color: [255, 162, 56], intensity: 0.40 },
    ],
  },

  // Castle Side Hall — arcane glowing runes pulsing across the stone walls
  castle7: {
    ambience: 'cave',
    lights: [
      { type: 'arcane', x: 0.23, y: 0.35, radius: 0.22, color: [110, 226, 212], intensity: 0.30 },
      { type: 'arcane', x: 0.74, y: 0.28, radius: 0.24, color: [164, 132, 255], intensity: 0.32 },
      { type: 'candle', x: 0.525, y: 0.36, radius: 0.09, color: [255, 174, 68], intensity: 0.38 },
    ],
  },

  // Castle King's Chamber — warm great hall hearth and torches
  castle10: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.735, y: 0.44, radius: 0.18, color: [255, 152, 46], coreColor: [255, 226, 140], intensity: 0.50, embers: 8, emberSpread: 0.04 },
      { type: 'candle', x: 0.22, y: 0.36, radius: 0.09, color: [255, 182, 78], intensity: 0.36 },
    ],
  },

  // Castle Kitchens — roaring kitchen hearth fire
  castle14: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.165, y: 0.52, radius: 0.24, color: [255, 142, 38], coreColor: [255, 224, 136], intensity: 0.56, embers: 12, emberSpread: 0.05 },
      { type: 'candle', x: 0.58, y: 0.45, radius: 0.11, color: [255, 176, 68], intensity: 0.34 },
    ],
  },

  // Castle Torture Chamber — glowing coal brazier
  castle16: {
    ambience: ['hearth', 'cave'],
    lights: [
      { type: 'fire', x: 0.695, y: 0.58, radius: 0.20, color: [255, 132, 34], coreColor: [255, 218, 122], intensity: 0.54, embers: 10, emberSpread: 0.045 },
      { type: 'candle', x: 0.31, y: 0.42, radius: 0.10, color: [255, 168, 58], intensity: 0.36 },
    ],
  },

  // Home of the Iceman — cozy glowing brass desk lantern
  icecave9: {
    ambience: 'cave',
    lights: [
      { type: 'lantern', x: 0.74, y: 0.56, radius: 0.20, color: [255, 192, 86], coreColor: [255, 236, 168], intensity: 0.48 },
    ],
  },

  // Crystal Pool — magical silvery-cyan reflections across the crystal cavern
  icecave12: {
    ambience: ['cave', 'stream'],
    lights: [
      { type: 'arcane', x: 0.49, y: 0.68, radius: 0.36, color: [132, 232, 255], intensity: 0.30 },
      { type: 'shimmer', x: 0.49, y: 0.38, radius: 0.30, color: [190, 240, 255], intensity: 0.22 },
    ],
  },

  // Dwarven Smithy — blazing twin coal forges and flying sparks
  cave21: {
    ambience: ['hearth', 'cave'],
    lights: [
      { type: 'fire', x: 0.365, y: 0.64, radius: 0.24, color: [255, 136, 32], coreColor: [255, 232, 146], intensity: 0.58, embers: 16, emberSpread: 0.06 },
      { type: 'fire', x: 0.905, y: 0.64, radius: 0.20, color: [255, 138, 36], coreColor: [255, 230, 140], intensity: 0.54, embers: 12, emberSpread: 0.05 },
    ],
  },

  // Top Of East Tower — glowing dwarven coal brazier and wall torch
  cave26: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.855, y: 0.64, radius: 0.20, color: [255, 144, 38], coreColor: [255, 228, 140], intensity: 0.52, embers: 10, emberSpread: 0.045 },
      { type: 'candle', x: 0.445, y: 0.41, radius: 0.09, color: [255, 184, 78], intensity: 0.36 },
    ],
  },

  // The Treasury — flickering golden braziers and shimmering hoard glints
  cave27: {
    ambience: ['hearth', 'cave'],
    lights: [
      { type: 'fire', x: 0.435, y: 0.64, radius: 0.20, color: [255, 154, 42], coreColor: [255, 234, 148], intensity: 0.52, embers: 9, emberSpread: 0.045 },
      {
        type: 'sparkles',
        points: [
          { x: 0.35, y: 0.86, c: [255, 224, 112] },
          { x: 0.48, y: 0.88, c: [255, 236, 148] },
          { x: 0.56, y: 0.78, c: [255, 212, 92] },
          { x: 0.66, y: 0.84, c: [255, 234, 138] },
          { x: 0.77, y: 0.88, c: [255, 218, 102] },
        ],
      },
    ],
  },

  // Minotaur's Lair — eerie red-amber wall braziers in the skull-lined cavern
  labyrinth28: {
    ambience: 'cave',
    lights: [
      { type: 'fire', x: 0.205, y: 0.425, radius: 0.14, color: [255, 118, 42], coreColor: [255, 216, 124], intensity: 0.48, embers: 5, emberSpread: 0.03 },
      { type: 'fire', x: 0.875, y: 0.415, radius: 0.14, color: [255, 118, 42], coreColor: [255, 216, 124], intensity: 0.48, embers: 5, emberSpread: 0.03 },
    ],
  },

  // Orc Throne Room — twin blazing golden-lit throne braziers and wall sconces
  orchold28: {
    ambience: ['hearth', 'cave'],
    lights: [
      { type: 'fire', x: 0.215, y: 0.59, radius: 0.22, color: [255, 148, 36], coreColor: [255, 232, 144], intensity: 0.56, embers: 12, emberSpread: 0.05 },
      { type: 'fire', x: 0.855, y: 0.59, radius: 0.22, color: [255, 148, 36], coreColor: [255, 232, 144], intensity: 0.56, embers: 12, emberSpread: 0.05 },
      { type: 'candle', x: 0.355, y: 0.46, radius: 0.09, color: [255, 186, 76], intensity: 0.36 },
      { type: 'candle', x: 0.765, y: 0.45, radius: 0.09, color: [255, 186, 76], intensity: 0.36 },
    ],
  },

  // The Beggar's Room — flickering wall torches and melted pillar candles
  catacomb31: {
    ambience: 'cave',
    lights: [
      { type: 'candle', x: 0.06, y: 0.36, radius: 0.12, color: [255, 174, 62], intensity: 0.42 },
      { type: 'candle', x: 0.94, y: 0.36, radius: 0.12, color: [255, 174, 62], intensity: 0.42 },
      { type: 'candle', x: 0.04, y: 0.67, radius: 0.10, color: [255, 198, 92], intensity: 0.36 },
      { type: 'candle', x: 0.96, y: 0.67, radius: 0.10, color: [255, 198, 92], intensity: 0.36 },
    ],
  },

  // The Rough-Walled Chamber — swirling golden-white magical updraft
  catacomb45: {
    ambience: 'cave',
    lights: [
      { type: 'arcane', x: 0.56, y: 0.50, radius: 0.36, color: [255, 234, 168], coreColor: [255, 250, 224], intensity: 0.34 },
      { type: 'shimmer', x: 0.58, y: 0.22, radius: 0.26, color: [232, 240, 255], intensity: 0.22 },
    ],
  },

  // The Hall of Challenging — grand iron ring chandeliers and arena torches
  catacomb46: {
    ambience: 'cave',
    lights: [
      { type: 'candle', x: 0.48, y: 0.22, radius: 0.22, color: [255, 196, 86], intensity: 0.44 },
      { type: 'candle', x: 0.37, y: 0.35, radius: 0.14, color: [255, 188, 80], intensity: 0.34 },
      { type: 'fire', x: 0.78, y: 0.45, radius: 0.14, color: [255, 152, 48], coreColor: [255, 228, 138], intensity: 0.44, embers: 5, emberSpread: 0.03 },
    ],
  },

  // The Final Resting Place — radiant golden celestial sanctuary dais
  catacomb47: {
    ambience: 'sanctuary',
    lights: [
      { type: 'arcane', x: 0.50, y: 0.48, radius: 0.30, color: [255, 220, 118], coreColor: [255, 252, 228], intensity: 0.44 },
      { type: 'shimmer', x: 0.50, y: 0.74, radius: 0.34, color: [255, 232, 164], intensity: 0.24 },
    ],
  },

  // Limbo — ethereal swirling astral void shimmer
  limbo1: {
    lights: [
      { type: 'arcane', x: 0.50, y: 0.48, radius: 0.40, color: [168, 198, 255], coreColor: [255, 240, 200], intensity: 0.30 },
    ],
  },

  // Candle Room — hundreds of flickering wax candles
  tower3: {
    ambience: 'hearth',
    lights: [
      { type: 'candle', x: 0.41, y: 0.44, radius: 0.22, color: [255, 186, 72], intensity: 0.44 },
      { type: 'candle', x: 0.64, y: 0.45, radius: 0.20, color: [255, 182, 68], intensity: 0.40 },
      { type: 'candle', x: 0.73, y: 0.52, radius: 0.18, color: [255, 174, 62], intensity: 0.38 },
    ],
  },

  // Shazareth's Sorcerer's Room — roaring permanent fire fountain & dancing violet wall flames
  tower11: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.505, y: 0.58, radius: 0.30, color: [255, 146, 36], coreColor: [255, 238, 152], intensity: 0.60, embers: 18, emberSpread: 0.065 },
      { type: 'arcane', x: 0.13, y: 0.27, radius: 0.18, color: [192, 116, 255], intensity: 0.36 },
      { type: 'arcane', x: 0.69, y: 0.36, radius: 0.18, color: [188, 118, 255], intensity: 0.34 },
    ],
  },

  // The Fire Hall — leaping fountains of molten rock
  waste18: {
    ambience: ['hearth', 'cave'],
    lights: [
      { type: 'fire', x: 0.355, y: 0.62, radius: 0.30, color: [255, 126, 28], coreColor: [255, 232, 140], intensity: 0.58, embers: 16, emberSpread: 0.07 },
      { type: 'fire', x: 0.56, y: 0.65, radius: 0.22, color: [255, 134, 34], coreColor: [255, 224, 132], intensity: 0.46, embers: 8, emberSpread: 0.05 },
    ],
  },

  // The Fiery King's Hall — crimson crystal dome refracting fiery rainbows
  waste19: {
    ambience: 'hearth',
    lights: [
      { type: 'arcane', x: 0.50, y: 0.24, radius: 0.42, color: [255, 112, 52], coreColor: [255, 212, 128], intensity: 0.42 },
      { type: 'shimmer', x: 0.46, y: 0.78, radius: 0.34, color: [255, 168, 72], intensity: 0.28 },
    ],
  },

  // The Chat Room — warm twinkling magical wizard fireplace
  home1: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.21, y: 0.64, radius: 0.24, color: [255, 152, 46], coreColor: [255, 234, 154], intensity: 0.54, embers: 14, emberSpread: 0.06 },
      { type: 'arcane', x: 0.76, y: 0.56, radius: 0.14, color: [186, 156, 255], intensity: 0.28 },
    ],
  },

  // The Hobbit Hole — cozy crackling Shire fireplace
  home11: {
    ambience: 'hearth',
    lights: [
      { type: 'fire', x: 0.20, y: 0.64, radius: 0.24, color: [255, 148, 42], coreColor: [255, 228, 140], intensity: 0.54, embers: 12, emberSpread: 0.05 },
    ],
  },

  // Valhalla — golden sunlit shield hall & roaring river Thund
  heaven25: {
    ambience: 'stream',
    lights: [
      { type: 'shimmer', x: 0.30, y: 0.34, radius: 0.34, color: [255, 232, 156], intensity: 0.28 },
      { type: 'shimmer', x: 0.54, y: 0.54, radius: 0.30, color: [255, 214, 124], intensity: 0.20 },
    ],
  },
};

export function getRoomAmbience(room) {
  if (!room) return [];
  const key = String(room.key || '').toLowerCase();
  const zone = String(room.zone || '').toUpperCase();
  const flags = new Set(room.lflags || []);
  const text = `${room.title || ''} ${room.description || ''}`.toLowerCase();

  const tags = new Set();
  const profile = ROOM_LIGHT_PROFILES[key];
  if (profile && profile.ambience) {
    const list = Array.isArray(profile.ambience) ? profile.ambience : [profile.ambience];
    for (const t of list) if (t) tags.add(t);
  }

  // Underwater rooms (InWater flag, e.g. sea12)
  if (flags.has('InWater')) {
    tags.add('underwater');
    return [...tags];
  }

  // Tavern / Bar / Haven rooms (rumble of voices + clinking glasses)
  if (/\b(old seadog|behind the bar|barman|tavern|inn|pub|warm haven|alehouse|barroom|taproom)\b/.test(text) && !/\binn yard\b/.test(text)) {
    tags.add('tavern');
  }

  // Crackling fireplace / hearth / brazier
  if (zone === 'WASTE' || /\b(fireplace|hearth|roaring fire|crackling fire|brazier|molten|lava|fire fountain)\b/.test(text)) {
    tags.add('hearth');
  }

  // Seaside / coastal ocean waves & seagulls
  const isSeaside =
    zone === 'SEA' ||
    zone === 'ISLAND' ||
    zone === 'PIRATE' ||
    flags.has('OnWater') ||
    ['village4', 'village6', 'village7', 'village12', 'village13', 'village23', 'village24', 'oaktree9', 'oaktree12', 'oaktree17'].includes(key) ||
    /\b(sea shore|seashore|jetty|secret cove|sea cave|ocean|beach|coast|waves|sea birds|gulls|harbour|harbor|pier|wharf|quay|dock)\b/.test(text);

  if (isSeaside) {
    const belowDeck = zone === 'PIRATE' && !room.isOutdoors && !flags.has('Outdoors') && !['pirate14', 'pirate16', 'pirate17'].includes(key);
    if (tags.has('tavern') || belowDeck) {
      tags.add('seaside_muffled');
    } else {
      tags.add('seaside');
    }
  } else if (/\b(stream|waterfall|brook|spring|pool|falls|river|creek|ford)\b/.test(text)) {
    // Freshwater stream / waterfall shimmer
    tags.add('stream');
  }

  // Underground / cave drips
  const isOutdoors = Boolean(room.isOutdoors || flags.has('Outdoors'));
  if (!isOutdoors && !flags.has('OnWater')) {
    if (
      ['village23', 'oaktree19', 'oaktree20', 'oaktree21', 'church17'].includes(key) ||
      zone === 'ICECAVE' ||
      zone === 'LABYRINTH' ||
      zone === 'CATACOMB' ||
      zone === 'DUNGEON' ||
      (zone === 'ORCHOLD' && !room.weatherMask) ||
      (zone === 'QUARRY' && !room.weatherMask) ||
      (zone === 'CAVE' && !room.weatherMask) ||
      (!room.weatherMask && /\b(cave|cavern|tunnel|mine|dungeon|cellar|well|crypt|sewer|underground|grotto|burrow|barrow)\b/.test(text))
    ) {
      tags.add('cave');
    }
  }

  return [...tags];
}

/**
 * Compute exact screen rect of `.scene-img` (object-fit: cover + scale(1.02))
 * inside `#sceneFrame` so image-space (0..1) coordinates align pixel-for-pixel.
 */
export function getSceneCoverRect(frameEl, imgEl) {
  const fw = Math.max(1, frameEl.clientWidth || 1);
  const fh = Math.max(1, frameEl.clientHeight || 1);
  const natW = imgEl && imgEl.naturalWidth > 0 ? imgEl.naturalWidth : 16;
  const natH = imgEl && imgEl.naturalHeight > 0 ? imgEl.naturalHeight : 9;

  const scale = Math.max(fw / natW, fh / natH) * 1.02; // matches `.scene-img { transform: scale(1.02) }`
  const drawW = natW * scale;
  const drawH = natH * scale;
  const drawX = (fw - drawW) / 2;
  const drawY = (fh - drawH) / 2;
  return { fw, fh, drawX, drawY, drawW, drawH };
}

export function createSceneLightEngine({ canvas, frameEl, getActiveImage }) {
  let activeProfile = null;
  let rafId = 0;
  let lastTs = 0;
  let width = 0;
  let height = 0;
  let embers = [];

  function resize() {
    if (!canvas || !frameEl) return;
    const w = Math.max(1, Math.round(frameEl.clientWidth));
    const h = Math.max(1, Math.round(frameEl.clientHeight));
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    if (width === w && height === h && canvas.width === Math.round(w * dpr)) return;
    width = w;
    height = h;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    const ctx = canvas.getContext('2d');
    if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  function seedEmbers(profile) {
    embers = [];
    if (!profile) return;
    for (const light of profile.lights || []) {
      if (!light.embers) continue;
      for (let i = 0; i < light.embers; i++) {
        embers.push(spawnEmber(light, true));
      }
    }
  }

  function spawnEmber(light, initial = false) {
    const spread = light.emberSpread || 0.05;
    return {
      light,
      ox: (Math.random() - 0.5) * spread * 2,
      oy: initial ? -Math.random() * 0.16 : 0.01 * Math.random(),
      vx: (Math.random() - 0.5) * 0.025,
      vy: -(0.045 + Math.random() * 0.065),
      life: initial ? Math.random() : 1.0,
      decay: 0.45 + Math.random() * 0.55,
      size: 1.2 + Math.random() * 2.1,
      phase: Math.random() * Math.PI * 2,
    };
  }

  function tick(ts) {
    if (!activeProfile || !canvas) {
      rafId = 0;
      return;
    }
    resize();
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      rafId = 0;
      return;
    }

    const dt = lastTs ? Math.min(0.05, (ts - lastTs) / 1000) : 0.016;
    lastTs = ts;
    const t = ts * 0.001;

    ctx.clearRect(0, 0, width, height);

    const imgEl = getActiveImage ? getActiveImage() : null;
    const rect = getSceneCoverRect(frameEl, imgEl);
    const baseScale = Math.min(rect.drawW, rect.drawH);

    // 1. Draw animated radial light glows
    for (let idx = 0; idx < (activeProfile.lights || []).length; idx++) {
      const l = activeProfile.lights[idx];

      if (l.type === 'sparkles') {
        for (let i = 0; i < (l.points || []).length; i++) {
          const pt = l.points[i];
          const tw = 0.25 + 0.75 * Math.pow(0.5 + 0.5 * Math.sin(t * (1.7 + (i % 5) * 0.43) + i * 2.1), 2.4);
          const px = rect.drawX + pt.x * rect.drawW;
          const py = rect.drawY + pt.y * rect.drawH;
          const [r, g, b] = pt.c;
          const rad = 5 + tw * 9;

          const grad = ctx.createRadialGradient(px, py, 0, px, py, rad);
          grad.addColorStop(0, `rgba(255,255,255,${(0.75 * tw).toFixed(3)})`);
          grad.addColorStop(0.35, `rgba(${r},${g},${b},${(0.65 * tw).toFixed(3)})`);
          grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(px, py, rad, 0, Math.PI * 2);
          ctx.fill();

          // Subtle 4-point star glint at peak twinkle
          if (tw > 0.72) {
            const ray = (tw - 0.72) * 28;
            ctx.strokeStyle = `rgba(255,255,255,${((tw - 0.72) * 2.4).toFixed(3)})`;
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(px - ray, py);
            ctx.lineTo(px + ray, py);
            ctx.moveTo(px, py - ray);
            ctx.lineTo(px, py + ray);
            ctx.stroke();
          }
        }
        continue;
      }

      const seed = idx * 3.71;
      let flicker = 1.0;
      let driftX = 0;
      let driftY = 0;

      if (l.type === 'fire') {
        flicker =
          0.84 +
          0.11 * Math.sin(t * 7.4 + seed) +
          0.07 * Math.sin(t * 13.7 + seed * 1.9) +
          0.04 * Math.sin(t * 23.1 + seed * 0.7);
        driftX = Math.sin(t * 5.2 + seed) * 3.5;
        driftY = Math.cos(t * 6.8 + seed) * 3.0;
      } else if (l.type === 'pit') {
        flicker =
          0.82 +
          0.13 * Math.sin(t * 3.2 + seed) +
          0.06 * Math.sin(t * 7.9 + seed * 1.3);
        driftY = Math.sin(t * 2.4 + seed) * 2.5;
      } else if (l.type === 'candle') {
        flicker =
          0.86 +
          0.09 * Math.sin(t * 9.8 + seed) +
          0.06 * Math.sin(t * 17.3 + seed * 2.1);
        driftX = Math.sin(t * 6.4 + seed) * 1.5;
      } else if (l.type === 'lantern') {
        flicker =
          0.89 +
          0.07 * Math.sin(t * 3.6 + seed) +
          0.04 * Math.sin(t * 8.1 + seed * 1.4);
        driftX = Math.sin(t * 1.5 + seed) * 2.0;
      } else if (l.type === 'arcane') {
        flicker = 0.76 + 0.24 * (0.5 + 0.5 * Math.sin(t * 1.9 + seed));
      } else if (l.type === 'shimmer') {
        flicker = 0.78 + 0.22 * (0.5 + 0.5 * Math.sin(t * 1.1 + seed));
      }

      const cx = rect.drawX + l.x * rect.drawW + driftX;
      const cy = rect.drawY + l.y * rect.drawH + driftY;
      const rad = Math.max(12, l.radius * baseScale * (0.94 + flicker * 0.08));
      const [r, g, b] = l.color;
      const [cr, cg, cb] = l.coreColor || l.color;
      const alpha = Math.min(0.85, (l.intensity || 0.4) * flicker);

      const grad = ctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
      grad.addColorStop(0, `rgba(${cr},${cg},${cb},${(alpha * 0.92).toFixed(3)})`);
      grad.addColorStop(0.32, `rgba(${r},${g},${b},${(alpha * 0.54).toFixed(3)})`);
      grad.addColorStop(0.68, `rgba(${r},${g},${b},${(alpha * 0.16).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r},${g},${b},0)`);

      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.fill();
    }

    // 2. Draw delicate rising fire/pit embers
    for (let i = 0; i < embers.length; i++) {
      const e = embers[i];
      e.life -= e.decay * dt;
      e.phase += dt * 4.5;
      e.ox += (e.vx + Math.sin(e.phase) * 0.012) * dt;
      e.oy += e.vy * dt;

      if (e.life <= 0) {
        embers[i] = spawnEmber(e.light, false);
        continue;
      }

      const px = rect.drawX + (e.light.x + e.ox) * rect.drawW;
      const py = rect.drawY + (e.light.y + e.oy) * rect.drawH;
      const a = Math.sin(e.life * Math.PI) * 0.85;
      const [cr, cg, cb] = e.light.coreColor || [255, 220, 125];

      ctx.fillStyle = `rgba(${cr},${cg},${cb},${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(px, py, e.size * (0.45 + e.life * 0.55), 0, Math.PI * 2);
      ctx.fill();
    }

    rafId = requestAnimationFrame(tick);
  }

  return {
    setRoom(room, inGame) {
      const key = room?.key ? String(room.key).toLowerCase() : null;
      const next = inGame && room?.image && key ? (ROOM_LIGHT_PROFILES[key] || null) : null;

      if (activeProfile === next) {
        if (activeProfile && !rafId) {
          lastTs = 0;
          rafId = requestAnimationFrame(tick);
        }
        return;
      }

      activeProfile = next;
      if (rafId) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (canvas) {
        const ctx = canvas.getContext('2d');
        if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
        canvas.hidden = !activeProfile;
      }

      if (activeProfile) {
        resize();
        seedEmbers(activeProfile);
        lastTs = 0;
        rafId = requestAnimationFrame(tick);
      } else {
        embers = [];
      }
    },
    resize,
  };
}
