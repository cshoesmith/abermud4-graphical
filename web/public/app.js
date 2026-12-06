/* AberMUD IV Graphical & Text Web Client (with Real-Time GMCP Telemetry) */

const ANSI_COLORS = {
  30: '#2d2926',
  31: '#e06c75',
  32: '#6ec98a',
  33: '#e5c07b',
  34: '#61afef',
  35: '#c678dd',
  36: '#56d4e5',
  37: '#e4dac8',
  90: '#7a7267',
  91: '#ff7b86',
  92: '#89e8a6',
  93: '#ffd97d',
  94: '#7ec4ff',
  95: '#e09eff',
  96: '#7ef0ff',
  97: '#ffffff',
};

const DIR_ALIASES = {
  n: 'north', north: 'north',
  e: 'east', east: 'east',
  s: 'south', south: 'south',
  w: 'west', west: 'west',
  u: 'up', up: 'up',
  d: 'down', down: 'down',
};

const state = {
  world: null,
  roomsById: new Map(),
  roomsByKey: new Map(),
  roomsByTitle: new Map(),
  mobsByName: new Map(),
  mobArt: {},
  mobTracker: new Map(), // slot -> { slot, name, isMob, hp, maxHp, fighting, roomId }
  fallenMobs: new Map(), // slot -> { slot, name, isMob, maxHp, roomId, expiresAt, fading }
  lastRoomId: null,
  lastScore: null,
  lastOppSlot: null,
  currentRoom: null,
  visitedIds: new Set(),
  lastMoveDir: null,
  gmcpActive: false,
  inGame: false,
  lastGmcp: null,
  ws: null,
  connected: false,
  passwordMode: false,
  activeImgSlot: 'A',
  currentImageUrl: null,
  ansiTail: '',
  ansiColor: null,
  ansiBold: false,
  lineTail: '',
  recentLines: [],
  history: [],
  histPos: 0,
  histDraft: '',
};

const el = {
  worldStats: document.getElementById('worldStats'),
  connBadge: document.getElementById('connBadge'),
  connText: document.getElementById('connText'),
  btnReconnect: document.getElementById('btnReconnect'),
  btnGallery: document.getElementById('btnGallery'),
  // Vitals HUD
  vitalsBar: document.getElementById('vitalsBar'),
  vName: document.getElementById('vName'),
  vLevel: document.getElementById('vLevel'),
  vHpText: document.getElementById('vHpText'),
  vHpFill: document.getElementById('vHpFill'),
  vScore: document.getElementById('vScore'),
  vAttack: document.getElementById('vAttack'),
  vWeapon: document.getElementById('vWeapon'),
  vArmour: document.getElementById('vArmour'),
  vHitChance: document.getElementById('vHitChance'),
  vPostureBtn: document.getElementById('vPostureBtn'),
  vPosture: document.getElementById('vPosture'),
  vPostureSub: document.getElementById('vPostureSub'),
  combatBanner: document.getElementById('combatBanner'),
  combatOppName: document.getElementById('combatOppName'),
  combatOppHp: document.getElementById('combatOppHp'),
  btnFlee: document.getElementById('btnFlee'),
  // Room Scene & Overlays
  sceneFrame: document.getElementById('sceneFrame'),
  weatherAmbient: document.getElementById('weatherAmbient'),
  weatherLayer: document.getElementById('weatherLayer'),
  weatherTint: document.getElementById('weatherTint'),
  weatherCanvas: document.getElementById('weatherCanvas'),
  sceneStatusAura: document.getElementById('sceneStatusAura'),
  sceneFightingBox: document.getElementById('sceneFightingBox'),
  sceneFightingTarget: document.getElementById('sceneFightingTarget'),
  sceneImgA: document.getElementById('sceneImgA'),
  sceneImgB: document.getElementById('sceneImgB'),
  scenePlaceholder: document.getElementById('scenePlaceholder'),
  placeholderZone: document.getElementById('placeholderZone'),
  placeholderTitle: document.getElementById('placeholderTitle'),
  placeholderDesc: document.getElementById('placeholderDesc'),
  promptBox: document.getElementById('promptBox'),
  promptFilename: document.getElementById('promptFilename'),
  promptText: document.getElementById('promptText'),
  btnCopyPrompt: document.getElementById('btnCopyPrompt'),
  hudZone: document.getElementById('hudZone'),
  hudFlags: document.getElementById('hudFlags'),
  hudTitle: document.getElementById('hudTitle'),
  hudMeta: document.getElementById('hudMeta'),
  hudWeather: document.getElementById('hudWeather'),
  sceneMobStage: document.getElementById('sceneMobStage'),
  mobOverlayGroup: document.getElementById('mobOverlayGroup'),
  mobBoxes: document.getElementById('mobBoxes'),
  objOverlayGroup: document.getElementById('objOverlayGroup'),
  objBoxes: document.getElementById('objBoxes'),
  entityPopover: document.getElementById('entityPopover'),
  // Nav deck
  miniMap: document.getElementById('miniMap'),
  invCount: document.getElementById('invCount'),
  invList: document.getElementById('invList'),
  // Terminal
  termHeaderTitle: document.getElementById('termHeaderTitle'),
  terminalOutput: document.getElementById('terminalOutput'),
  terminalContent: document.getElementById('terminalContent'),
  cmdForm: document.getElementById('cmdForm'),
  cmdInput: document.getElementById('cmdInput'),
  chkAutoScroll: document.getElementById('chkAutoScroll'),
  btnClearLog: document.getElementById('btnClearLog'),
  // Atlas Modal
  atlasModal: document.getElementById('atlasModal'),
  btnCloseAtlas: document.getElementById('btnCloseAtlas'),
  atlasControls: document.getElementById('atlasControls'),
  atlasSearch: document.getElementById('atlasSearch'),
  atlasZone: document.getElementById('atlasZone'),
  atlasOnlyArt: document.getElementById('atlasOnlyArt'),
  atlasGrid: document.getElementById('atlasGrid'),
  atlasDetail: document.getElementById('atlasDetail'),
  atlasSubtitle: document.getElementById('atlasSubtitle'),
};

/* ---------------- World Loading ---------------- */

async function loadWorld() {
  const res = await fetch('/api/world');
  if (!res.ok) throw new Error('Failed to load /api/world');
  const world = await res.json();
  state.world = world;
  state.roomsById.clear();
  state.roomsByKey.clear();
  state.roomsByTitle.clear();
  state.mobsByName.clear();
  state.mobArt = world.mobArt || {};

  for (const m of world.mobiles || []) {
    if (m.name) state.mobsByName.set(m.name.trim().toLowerCase(), m);
  }

  for (const r of world.rooms) {
    state.roomsById.set(r.id, r);
    state.roomsByKey.set(r.key, r);
    const tKey = r.title.trim().toLowerCase();
    if (!state.roomsByTitle.has(tKey)) state.roomsByTitle.set(tKey, []);
    state.roomsByTitle.get(tKey).push(r);
  }

  el.worldStats.innerHTML = [
    `<span class="stat-pill"><strong>${world.stats.illustratedRooms}</strong> / ${world.stats.rooms} Rooms Illustrated</span>`,
    `<span class="stat-pill"><strong>${world.stats.zones}</strong> Zones</span>`,
    `<span class="stat-pill"><strong>${world.stats.objects}</strong> Objects</span>`,
    `<span class="stat-pill"><strong>${world.stats.mobiles}</strong> Mobiles</span>`,
  ].join('');

  el.atlasSubtitle.textContent = `${world.stats.illustratedRooms} illustrated rooms ready • ${world.stats.rooms} total rooms across ${world.stats.zones} zones`;

  el.atlasZone.innerHTML = '<option value="ALL">All Zones</option>';
  for (const z of world.zones) {
    const opt = document.createElement('option');
    opt.value = z.name;
    opt.textContent = z.name;
    el.atlasZone.appendChild(opt);
  }
}

function setInGameMode(active) {
  state.inGame = Boolean(active);
  document.body.classList.toggle('login-mode', !state.inGame);
  if (el.termHeaderTitle) {
    el.termHeaderTitle.textContent = state.inGame
      ? 'Chronicle & Command Log'
      : 'AberMUD IV — Login';
  }
  if (!state.inGame) {
    state.currentRoom = null;
    state.mobTracker.clear();
    state.fallenMobs.clear();
    state.lastRoomId = null;
    state.lastScore = null;
    state.lastOppSlot = null;
    hidePopover();
    el.vitalsBar.classList.remove('in-combat');
    el.combatBanner.hidden = true;
    el.atlasModal.hidden = true;
    if (el.sceneMobStage) {
      el.sceneMobStage.innerHTML = '';
      el.sceneMobStage.hidden = true;
    }
    updateSceneStatusAura({ peaceful: null, inCombat: false, opponent: null });
    setWeatherMode(null);
  }
  if (!state.passwordMode) {
    el.cmdInput.placeholder = state.inGame
      ? 'Enter command (Up/Down for history)…'
      : 'Type your response and press Enter…';
  }
  el.cmdInput.focus();
}

/* ---------------- Real-Time GMCP State Handler ---------------- */

function handleGmcp(data) {
  state.gmcpActive = true;
  state.lastGmcp = data;

  // 1. Exact Room sync & transition out of text-only login mode
  if (data.room && typeof data.room.id === 'number') {
    if (!state.inGame) setInGameMode(true);
    const room = state.roomsById.get(data.room.id) || state.roomsByKey.get(data.room.key);
    if (room && (!state.currentRoom || state.currentRoom.id !== room.id)) {
      hidePopover();
      renderRoomScene(room);
    }
  }

  // 2. Real-time Character Vitals & Combat HUD
  if (data.vitals) {
    const v = data.vitals;
    el.vName.textContent = v.name || 'Adventurer';
    el.vLevel.textContent = `Lv ${v.level}`;
    el.vScore.textContent = Number(v.score || 0).toLocaleString();

    const hp = Math.max(0, Number(v.hp || 0));
    const maxHp = Math.max(1, Number(v.maxHp || 1));
    const pct = Math.max(0, Math.min(100, Math.round((hp / maxHp) * 100)));
    el.vHpText.textContent = `${hp} / ${maxHp} (${pct}%)`;
    el.vHpFill.style.width = `${pct}%`;
    el.vHpFill.className = 'hp-fill' + (pct <= 30 ? ' low' : pct <= 60 ? ' mid' : '');

    el.vAttack.textContent = `${v.attack}`;
    el.vWeapon.textContent = v.weapon ? v.weapon : 'Unarmed';
    el.vArmour.textContent = `${v.armour}`;
    el.vHitChance.textContent = `Hit ${Math.min(100, v.hitChance)}%`;

    const sitting = Boolean(v.sitting);
    el.vPostureBtn.classList.toggle('is-sitting', sitting);
    el.vPostureBtn.classList.toggle('in-combat-danger', sitting && Boolean(v.inCombat));
    el.vPosture.textContent = sitting ? 'Sitting' : 'Standing';
    el.vPostureSub.textContent = sitting
      ? (v.inCombat ? 'Stand to flee!' : 'Click to stand')
      : 'Click to sit';

    if (v.inCombat && v.opponent) {
      el.vitalsBar.classList.add('in-combat');
      el.combatBanner.hidden = false;
      el.combatOppName.textContent = v.opponent.name;
      el.combatOppHp.textContent = `HP ${v.opponent.hp} • Dmg ${v.opponent.damage}`;
    } else {
      el.vitalsBar.classList.remove('in-combat');
      el.combatBanner.hidden = true;
    }
  }

  // 3. Peaceful / War / Fighting graphics aura layer & live Weather FX
  const roomPeaceful =
    typeof data.room?.peaceful === 'boolean'
      ? data.room.peaceful
      : Boolean((state.currentRoom?.lflags || []).includes('Peaceful'));
  updateSceneStatusAura({
    peaceful: roomPeaceful,
    inCombat: Boolean(data.vitals?.inCombat),
    opponent: data.vitals?.opponent || null,
  });
  if (data.room?.weather) {
    setWeatherMode(data.room.weather);
  }

  // 4. Room Mobs (4-state in-scene sprites) & Objects Overlays
  renderMobStage(data.mobs || [], {
    roomId: data.room?.id ?? null,
    score: data.vitals?.score ?? null,
    oppSlot: data.vitals?.opponent?.slot ?? null,
  });
  renderEntityOverlays(data.objects || []);

  // 5. Inventory & Equipped Gear tab
  renderInventory(data.inventory || []);
}

function updateSceneStatusAura({ peaceful, inCombat, opponent }) {
  if (!el.sceneStatusAura) return;
  el.sceneStatusAura.classList.remove('status-peaceful', 'status-war', 'status-fighting');
  el.sceneFrame.classList.toggle('is-fighting', Boolean(inCombat));

  if (inCombat) {
    el.sceneStatusAura.classList.add('status-fighting');
    el.sceneFightingBox.hidden = false;
    el.sceneFightingTarget.textContent = opponent
      ? `${opponent.name} • HP ${opponent.hp}`
      : '';
  } else {
    el.sceneFightingBox.hidden = true;
    el.sceneFightingTarget.textContent = '';
    if (peaceful === true) {
      el.sceneStatusAura.classList.add('status-peaceful');
    } else if (peaceful === false) {
      el.sceneStatusAura.classList.add('status-war');
    }
  }
}

function mobSlug(name) {
  return String(name || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function getMobMaxHp(mob, prev) {
  const meta = state.mobsByName.get(String(mob.name || '').trim().toLowerCase());
  const base = meta && meta.strength > 0 ? meta.strength : 0;
  return Math.max(1, base, prev?.maxHp || 0, Number(mob.hp || 0));
}

function computeMobVisualState(mob, maxHp) {
  const hp = Math.max(0, Number(mob.hp || 0));
  const ratio = hp / Math.max(1, maxHp);
  if (hp <= 0) return 'dead';
  if (ratio <= 0.40 && (mob.fighting || hp < maxHp)) return 'injured';
  if (mob.fighting) return 'aggressive';
  return 'peaceful';
}

function resolveMobImageUrl(name, visualState) {
  const art = state.mobArt[mobSlug(name)];
  if (!art) return null;
  if (art[visualState]) return art[visualState];
  if (visualState === 'injured' && art.aggressive) return art.aggressive;
  return art.peaceful || null;
}

function buildOutlineSpriteSvg(visualState, isMob) {
  const stroke =
    visualState === 'aggressive' ? '#ff6b5e'
    : visualState === 'injured' ? '#ffa246'
    : visualState === 'dead' ? '#c96b6b'
    : (isMob ? '#ecd39c' : '#6be6b6');
  const fill =
    visualState === 'aggressive' ? 'rgba(92, 16, 16, 0.56)'
    : visualState === 'injured' ? 'rgba(84, 34, 12, 0.56)'
    : visualState === 'dead' ? 'rgba(32, 20, 22, 0.58)'
    : (isMob ? 'rgba(26, 20, 14, 0.54)' : 'rgba(14, 38, 32, 0.54)');

  if (visualState === 'dead') {
    return `
      <svg class="mob-sprite-svg" viewBox="0 0 140 90" width="134" height="86" aria-hidden="true">
        <path d="M18 68 Q34 52 56 54 L88 58 Q108 60 122 72 Q102 78 68 78 Q34 78 18 68 Z"
              fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <circle cx="34" cy="58" r="10" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
        <path d="M30 55 L34 59 M34 55 L30 59 M36 55 L40 59 M40 55 L36 59" stroke="${stroke}" stroke-width="1.6" stroke-linecap="round" />
        <path d="M84 54 L118 36 M108 36 L116 44" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" opacity="0.8" />
        <path d="M58 46 L74 30 M74 46 L58 30" stroke="${stroke}" stroke-width="1.8" stroke-linecap="round" stroke-dasharray="3 3" opacity="0.7" />
      </svg>`;
  }

  if (visualState === 'injured') {
    return `
      <svg class="mob-sprite-svg" viewBox="0 0 120 140" width="114" height="132" aria-hidden="true">
        <circle cx="58" cy="36" r="13" fill="${fill}" stroke="${stroke}" stroke-width="2.4" />
        <path d="M34 62 Q54 48 76 58 L84 92 L72 96 L64 128 L50 128 L48 98 L36 124 L25 120 L36 86 Z"
              fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <path d="M76 62 L94 74 L92 100 L76 106 L68 84 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.2" stroke-linejoin="round" />
        <path d="M78 72 L84 82 L79 90 L86 98" fill="none" stroke="#ffd28a" stroke-width="1.8" stroke-linecap="round" />
        <path d="M22 54 L28 46 M26 62 L34 58 M96 46 L102 38" stroke="#ff6b5e" stroke-width="2" stroke-linecap="round" />
      </svg>`;
  }

  if (visualState === 'aggressive') {
    return `
      <svg class="mob-sprite-svg" viewBox="0 0 120 140" width="116" height="134" aria-hidden="true">
        <circle cx="58" cy="28" r="13" fill="${fill}" stroke="${stroke}" stroke-width="2.5" />
        <path d="M34 50 Q58 40 80 50 L86 88 L74 92 L82 130 L67 130 L58 96 L46 130 L31 130 L42 88 Z"
              fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M78 52 L100 32 L108 10" fill="none" stroke="${stroke}" stroke-width="3.2" stroke-linecap="round" />
        <path d="M93 26 L107 38" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" />
        <path d="M18 56 L36 52 L38 86 L24 94 L16 78 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <path d="M52 25 L56 27 M64 25 L60 27" stroke="#ffd4ce" stroke-width="1.8" stroke-linecap="round" />
      </svg>`;
  }

  return `
    <svg class="mob-sprite-svg" viewBox="0 0 120 140" width="114" height="132" aria-hidden="true">
      <circle cx="60" cy="28" r="13" fill="${fill}" stroke="${stroke}" stroke-width="2.3" />
      <path d="M38 48 Q60 40 82 48 L88 94 L76 96 L74 130 L62 130 L60 98 L58 130 L46 130 L44 96 L32 94 Z"
            fill="${fill}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round" />
      <path d="M40 52 L28 84 L36 88 M80 52 L92 84 L84 88" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
      <path d="M48 48 Q60 60 72 48" fill="none" stroke="${stroke}" stroke-width="1.6" opacity="0.7" />
    </svg>`;
}

function renderMobStage(mobs, { roomId, score, oppSlot }) {
  if (!el.sceneMobStage) return;
  const now = Date.now();
  const roomChanged = state.lastRoomId !== null && roomId !== null && state.lastRoomId !== roomId;

  if (roomChanged) {
    state.mobTracker.clear();
    state.fallenMobs.clear();
  }

  const currentSlots = new Set(mobs.map((m) => m.slot));
  const scoreRose = state.lastScore !== null && score !== null && score > state.lastScore;

  // Detect any combatant who just died in the same room and preserve a fallen 'dead' sprite briefly
  if (!roomChanged) {
    for (const [slot, prev] of state.mobTracker.entries()) {
      if (!currentSlots.has(slot)) {
        const likelySlain =
          prev.fighting ||
          slot === state.lastOppSlot ||
          (scoreRose && prev.isMob) ||
          prev.hp <= 15;
        if (likelySlain) {
          state.fallenMobs.set(slot, {
            slot,
            name: prev.name,
            isMob: prev.isMob,
            maxHp: prev.maxHp,
            roomId,
            expiresAt: now + 5500,
            fading: false,
          });
          setTimeout(() => {
            const f = state.fallenMobs.get(slot);
            if (f && Date.now() >= f.expiresAt - 1200) {
              f.fading = true;
              const node = el.sceneMobStage?.querySelector(`[data-dead-slot="${slot}"]`);
              if (node) node.classList.add('fading-out');
            }
          }, 4400);
          setTimeout(() => {
            if (state.fallenMobs.has(slot)) {
              state.fallenMobs.delete(slot);
              const node = el.sceneMobStage?.querySelector(`[data-dead-slot="${slot}"]`);
              if (node) node.remove();
              if (el.sceneMobStage && !el.sceneMobStage.children.length) {
                el.sceneMobStage.hidden = true;
              }
            }
          }, 5600);
        }
      }
    }
  }

  for (const [slot, fallen] of state.fallenMobs.entries()) {
    if (now >= fallen.expiresAt || currentSlots.has(slot)) {
      state.fallenMobs.delete(slot);
    }
  }

  const nextTracker = new Map();
  const hitDeltas = new Map();

  for (const m of mobs) {
    const prev = state.mobTracker.get(m.slot);
    const maxHp = getMobMaxHp(m, prev);
    if (prev && prev.hp > m.hp) {
      hitDeltas.set(m.slot, prev.hp - m.hp);
    }
    nextTracker.set(m.slot, {
      slot: m.slot,
      name: m.name,
      isMob: m.isMob,
      hp: m.hp,
      maxHp,
      fighting: Boolean(m.fighting),
      roomId,
    });
  }

  state.mobTracker = nextTracker;
  state.lastRoomId = roomId;
  state.lastScore = score;
  state.lastOppSlot = oppSlot;

  // Hide legacy flat mob box strip now that sprites live on #sceneMobStage
  el.mobOverlayGroup.hidden = true;
  el.mobBoxes.innerHTML = '';

  const totalActors = mobs.length + state.fallenMobs.size;
  el.sceneMobStage.innerHTML = '';
  if (totalActors === 0) {
    el.sceneMobStage.hidden = true;
    return;
  }
  el.sceneMobStage.hidden = false;

  const stateLabels = {
    peaceful: 'Idle',
    aggressive: 'Fighting',
    injured: 'Injured',
    dead: '☠ Slain',
  };

  for (const m of mobs) {
    const tracked = state.mobTracker.get(m.slot);
    const maxHp = tracked?.maxHp || Math.max(1, m.hp);
    const visualState = computeMobVisualState(m, maxHp);
    const pct = Math.max(0, Math.min(100, Math.round((Math.max(0, m.hp) / maxHp) * 100)));
    const hpCls = pct <= 35 ? 'low' : pct <= 65 ? 'mid' : '';
    const imgUrl = resolveMobImageUrl(m.name, visualState);
    const dmgTaken = hitDeltas.get(m.slot) || 0;
    const target = mobTarget(m.name);

    const actor = document.createElement('button');
    actor.type = 'button';
    actor.className = `mob-sprite-actor state-${visualState}` + (imgUrl ? ' has-art' : '') + (m.isMob ? '' : ' is-player') + (dmgTaken > 0 ? ' hit-flash' : '');
    actor.title = `${m.name} — ${stateLabels[visualState]} (HP ${m.hp}/${maxHp}) • Click for actions`;

    const spriteMarkup = imgUrl
      ? `<img class="mob-sprite-img" src="${escapeXml(imgUrl)}" alt="${escapeXml(m.name)}" />`
      : buildOutlineSpriteSvg(visualState, m.isMob);

    actor.innerHTML = `
      ${dmgTaken > 0 ? `<div class="mob-dmg-pop">-${dmgTaken}</div>` : ''}
      <div class="mob-sprite-figure">
        <div class="mob-sprite-shadow"></div>
        ${spriteMarkup}
      </div>
      <div class="mob-plate">
        <div class="mob-plate-head">
          <span>${escapeXml(m.name)}</span>
          <span class="mob-state-tag">${m.isMob ? stateLabels[visualState] : (visualState === 'peaceful' ? 'Player' : stateLabels[visualState])}</span>
        </div>
        <div class="mob-hp-track">
          <div class="mob-hp-fill ${hpCls}" style="width: ${pct}%"></div>
        </div>
        <div class="mob-hp-num">HP ${m.hp} / ${maxHp}</div>
      </div>
    `;

    actor.addEventListener('click', (ev) => {
      ev.stopPropagation();
      showEntityPopover(actor, m.name, [
        { label: 'Examine', cmd: `examine ${target}` },
        { label: '⚔ Attack', cmd: `kill ${target}`, danger: true },
        ...(m.isMob ? [] : [{ label: 'Tell', prefill: `tell ${target} ` }]),
      ]);
    });

    el.sceneMobStage.appendChild(actor);
  }

  for (const fallen of state.fallenMobs.values()) {
    const imgUrl = resolveMobImageUrl(fallen.name, 'dead');
    const actor = document.createElement('div');
    actor.dataset.deadSlot = String(fallen.slot);
    actor.className = 'mob-sprite-actor state-dead' + (imgUrl ? ' has-art' : '') + (fallen.fading ? ' fading-out' : '');

    const spriteMarkup = imgUrl
      ? `<img class="mob-sprite-img" src="${escapeXml(imgUrl)}" alt="${escapeXml(fallen.name)} defeated" />`
      : buildOutlineSpriteSvg('dead', fallen.isMob);

    actor.innerHTML = `
      <div class="mob-sprite-figure">
        <div class="mob-sprite-shadow"></div>
        ${spriteMarkup}
      </div>
      <div class="mob-plate">
        <div class="mob-plate-head">
          <span>${escapeXml(fallen.name)}</span>
          <span class="mob-state-tag">☠ Slain</span>
        </div>
        <div class="mob-hp-track">
          <div class="mob-hp-fill low" style="width: 0%"></div>
        </div>
        <div class="mob-hp-num">Defeated</div>
      </div>
    `;

    el.sceneMobStage.appendChild(actor);
  }
}

function mobTarget(name) {
  return String(name || '').replace(/^(the|a|an)\s+/i, '').trim() || name;
}

function renderEntityOverlays(objects) {
  // Objects
  el.objBoxes.innerHTML = '';
  if (objects.length > 0) {
    el.objOverlayGroup.hidden = false;
    for (const o of objects) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'entity-box obj-box';
      let icon = '📦';
      let badge = '';
      if (o.weapon) { icon = '⚔'; badge = `ATK ${o.dmg}`; }
      else if (o.armour) { icon = '🛡'; badge = `AC ${o.ac}`; }
      else if (o.lit) { icon = '🔥'; badge = 'LIT'; }
      else if (o.food) { icon = '🍖'; badge = 'FOOD'; }
      else if (o.openable) { icon = '🚪'; }

      btn.innerHTML = `<span>${icon}</span><span>${escapeXml(o.name)}</span>${badge ? `<span class="entity-badge">${badge}</span>` : ''}`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        const actions = [{ label: 'Examine', cmd: `examine ${o.name}` }];
        if (!o.fixed) actions.push({ label: 'Get', cmd: `get ${o.name}` });
        if (o.weapon) actions.push({ label: 'Wield', cmd: `wield ${o.name}` });
        if (o.armour || o.wearable) actions.push({ label: 'Wear', cmd: `wear ${o.name}` });
        if (o.food) actions.push({ label: 'Eat', cmd: `eat ${o.name}` });
        if (o.openable) {
          actions.push({ label: 'Open', cmd: `open ${o.name}` });
          actions.push({ label: 'Close', cmd: `close ${o.name}` });
        }
        if (o.lightable && !o.lit) actions.push({ label: 'Light', cmd: `light ${o.name}` });
        if (o.lit) actions.push({ label: 'Extinguish', cmd: `unlight ${o.name}` });
        showEntityPopover(btn, o.name, actions);
      });
      el.objBoxes.appendChild(btn);
    }
  } else {
    el.objOverlayGroup.hidden = true;
  }
}

function showEntityPopover(anchorBtn, title, actions) {
  const frameRect = el.sceneFrame.getBoundingClientRect();
  const btnRect = anchorBtn.getBoundingClientRect();
  const pop = el.entityPopover;

  pop.innerHTML = `<div class="popover-title">${escapeXml(title)}</div><div class="popover-actions"></div>`;
  const row = pop.querySelector('.popover-actions');
  for (const act of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-mini' + (act.danger ? ' btn-danger' : ' btn-gold');
    b.textContent = act.label;
    b.addEventListener('click', () => {
      hidePopover();
      if (act.prefill) {
        el.cmdInput.value = act.prefill;
        el.cmdInput.focus();
      } else {
        sendCommand(act.cmd);
      }
    });
    row.appendChild(b);
  }

  pop.hidden = false;
  const left = Math.max(10, Math.min(frameRect.width - 210, btnRect.left - frameRect.left));
  const top = Math.max(10, btnRect.top - frameRect.top - pop.offsetHeight - 8);
  pop.style.left = `${left}px`;
  pop.style.top = `${top}px`;
}

function hidePopover() {
  el.entityPopover.hidden = true;
}

function renderInventory(items) {
  el.invCount.textContent = String(items.length);
  el.invList.innerHTML = '';
  if (!items.length) {
    el.invList.innerHTML = '<span class="muted">Carrying nothing.</span>';
    return;
  }
  for (const item of items) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'exit-pill';
    let tag = '';
    if (item.wielded) tag = ` ⚔${item.dmg}`;
    else if (item.worn) tag = item.armour ? ` 🛡${item.ac}` : ' (worn)';
    else if (item.weapon) tag = ` [ATK ${item.dmg}]`;
    else if (item.armour) tag = ` [AC ${item.ac}]`;

    btn.innerHTML = `<strong>${escapeXml(item.name)}</strong>${escapeXml(tag)}`;
    btn.title = 'Click to wield/wear/eat or drop';
    btn.addEventListener('click', () => {
      if (item.weapon && !item.wielded) sendCommand(`wield ${item.name}`);
      else if ((item.armour || item.wearable) && !item.worn) sendCommand(`wear ${item.name}`);
      else if (item.food) sendCommand(`eat ${item.name}`);
      else sendCommand(`examine ${item.name}`);
    });
    el.invList.appendChild(btn);
  }
}

/* ---------------- Scene Renderer ---------------- */

function crossfadeImage(url) {
  if (!url) {
    el.sceneImgA.classList.remove('visible');
    el.sceneImgB.classList.remove('visible');
    state.currentImageUrl = null;
    return;
  }
  if (state.currentImageUrl === url) return;
  state.currentImageUrl = url;

  const incoming = state.activeImgSlot === 'A' ? el.sceneImgB : el.sceneImgA;
  const outgoing = state.activeImgSlot === 'A' ? el.sceneImgA : el.sceneImgB;
  state.activeImgSlot = state.activeImgSlot === 'A' ? 'B' : 'A';

  incoming.onload = () => {
    incoming.classList.add('visible');
    outgoing.classList.remove('visible');
  };
  incoming.src = url;
}

function renderRoomScene(room, { preview = false } = {}) {
  if (!room) return;
  state.currentRoom = room;
  if (!preview) state.visitedIds.add(room.id);

  el.hudZone.textContent = `${room.zone}${room.zoneIndex}  [${room.id}]`;
  el.hudTitle.textContent = room.title;
  if (preview) {
    el.hudMeta.hidden = false;
    el.hudMeta.textContent = 'Atlas Preview';
  } else {
    el.hudMeta.hidden = true;
    el.hudMeta.textContent = '';
  }

  el.hudFlags.innerHTML = '';
  for (const flag of room.lflags || []) {
    const pill = document.createElement('span');
    pill.className = 'lflag-pill' + (flag === 'Death' || flag === 'Dark' ? ' danger' : '');
    pill.textContent = flag;
    el.hudFlags.appendChild(pill);
  }

  if (room.image) {
    el.scenePlaceholder.classList.add('hidden');
    crossfadeImage(room.image);
  } else {
    crossfadeImage(null);
    el.scenePlaceholder.classList.remove('hidden');
    el.placeholderZone.textContent = `${room.zone} ZONE • ROOM ${room.key.toUpperCase()}`;
    el.placeholderTitle.textContent = room.title;
    el.placeholderDesc.textContent = room.description;
    el.promptBox.hidden = false;
    el.promptFilename.textContent = `web/public/rooms/${room.key}.jpg`;
    el.promptText.textContent = room.artPrompt;
  }

  renderCompass(room);
  renderMiniMap(room);
  applyWeatherExposure(room);
  if (preview || !state.gmcpActive) {
    updateSceneStatusAura({
      peaceful: (room.lflags || []).includes('Peaceful'),
      inCombat: false,
      opponent: null,
    });
  }
}

function renderCompass(room) {
  const exits = room.exits || {};
  document.querySelectorAll('.dir-btn[data-dir]').forEach((btn) => {
    const dir = btn.dataset.dir;
    const target = exits[dir];
    if (target) {
      btn.classList.add('active');
      const destRoom = target < 0 ? state.roomsById.get(target) : null;
      btn.title = destRoom
        ? `${dir.toUpperCase()} → ${destRoom.title} (${destRoom.key.toUpperCase()})`
        : `${dir.toUpperCase()} (Door / Special Exit)`;
    } else {
      btn.classList.remove('active');
      btn.title = `${dir.toUpperCase()} (No exit)`;
    }
  });
}

function renderMiniMap(room) {
  const svg = el.miniMap;
  const cx = 140;
  const cy = 74;
  const offsets = {
    north: [0, -48],
    south: [0, 48],
    east: [92, 0],
    west: [-92, 0],
    up: [78, -42],
    down: [78, 42],
  };

  let markup = '';
  const exits = room.exits || {};

  for (const [dir, target] of Object.entries(exits)) {
    const [dx, dy] = offsets[dir] || [0, 0];
    const x2 = cx + dx;
    const y2 = cy + dy;
    const dashed = target > 0 || dir === 'up' || dir === 'down' ? 'stroke-dasharray="4 3"' : '';
    markup += `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="rgba(228,184,94,0.48)" stroke-width="1.6" ${dashed} />`;
  }

  for (const [dir, target] of Object.entries(exits)) {
    const [dx, dy] = offsets[dir] || [0, 0];
    const nx = cx + dx;
    const ny = cy + dy;
    const dest = target < 0 ? state.roomsById.get(target) : null;
    const dirLetter = dir[0].toUpperCase();
    const shortName = dest ? dest.title.slice(0, 12) : 'Door';
    const fullTitle = dest ? `${dir.toUpperCase()} → ${dest.title}` : `${dir.toUpperCase()} → Door / Passage`;
    const hasArt = Boolean(dest?.image);
    const visited = dest && state.visitedIds.has(dest.id);
    const fill = visited ? '#2c2419' : '#191510';
    const stroke = hasArt ? '#f8d88a' : 'rgba(228,184,94,0.4)';

    markup += `
      <g class="map-node" data-dir="${dir}" style="cursor:pointer">
        <title>${escapeXml(fullTitle)}</title>
        <rect x="${nx - 42}" y="${ny - 13}" width="84" height="26" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${hasArt ? 1.5 : 1}" />
        <text x="${nx}" y="${ny + 3}" text-anchor="middle" fill="#e7dcc8" font-size="8.8" font-family="system-ui,sans-serif"><tspan fill="#f8d88a" font-weight="700">${dirLetter}:</tspan> ${escapeXml(shortName)}${hasArt ? ' ★' : ''}</text>
      </g>
    `;
  }

  markup += `
    <g>
      <rect x="${cx - 48}" y="${cy - 16}" width="96" height="32" rx="6" fill="#3a2a12" stroke="#f8d88a" stroke-width="2" />
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="#f8d88a" font-size="9.5" font-weight="700" font-family="system-ui,sans-serif">${escapeXml(room.title.slice(0, 15))}</text>
      <text x="${cx}" y="${cy + 10}" text-anchor="middle" fill="#c7b593" font-size="8" font-family="system-ui,sans-serif">${escapeXml(room.key.toUpperCase())}</text>
    </g>
  `;

  svg.innerHTML = markup;
  svg.querySelectorAll('.map-node').forEach((g) => {
    g.addEventListener('click', () => {
      if (!state.inGame) return;
      sendCommand(g.getAttribute('data-dir'));
    });
  });
}

function escapeXml(str) {
  return String(str).replace(/[<>&"]/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;' }[c]));
}

/* ---------------- Text Stream Fallback (Weather, Password Prompt & Non-GMCP Room Match) ---------------- */

function stripAnsi(s) {
  return s
    .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
    .replace(/\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)/g, '')
    .replace(/\x1b[@-Z\\-_]/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
}

function processCleanLines(rawChunk) {
  const clean = stripAnsi(rawChunk).replace(/\r/g, '');

  const tailCheck = (state.lineTail + clean).slice(-220).toLowerCase();
  const isPwd =
    tailCheck.includes('code word:') ||
    tailCheck.includes('password for this persona:') ||
    tailCheck.includes('password again:') ||
    tailCheck.includes('old password:') ||
    tailCheck.includes('enter password:') ||
    tailCheck.includes('verify password:');
  setPasswordMode(isPwd);

  // Return to classic text-only login/menu screen when quitting, dying, or re-authenticating
  if (
    state.inGame &&
    (tailCheck.includes('who do you want to be?') ||
      tailCheck.includes('welcome to abermud iv [unix]') ||
      tailCheck.includes('0]  exit abermud'))
  ) {
    setInGameMode(false);
  }

  const combined = state.lineTail + clean;
  const parts = combined.split('\n');
  state.lineTail = parts.pop() || '';

  for (const line of parts) {
    const trimmed = line.trim();
    if (!trimmed) continue;

    state.recentLines.push(trimmed);
    if (state.recentLines.length > 16) state.recentLines.shift();

    if (/^it is raining|^it has started to rain/i.test(trimmed)) setWeatherMode('rainy');
    else if (/^it is snowing|^it has started to snow/i.test(trimmed)) setWeatherMode('snowing');
    else if (/^a blizzard|blizzard sweeps/i.test(trimmed)) setWeatherMode('blizzard');
    else if (/^it is hailing|hailstones begin/i.test(trimmed)) setWeatherMode('hailing');
    else if (/^the skies are dark and stormy|heavy storm breaks|^a fierce storm/i.test(trimmed)) setWeatherMode('stormy');
    else if (/^the sun comes out|^the sun is shining/i.test(trimmed)) setWeatherMode('sunny');

    // If GMCP is active, room sync is already exact from the server
    if (state.gmcpActive) continue;

    const wizMatch = trimmed.match(/^[A-Z]+\d+\[\s*(-\d+)\s*\]$/);
    if (wizMatch) {
      const rid = parseInt(wizMatch[1], 10);
      const room = state.roomsById.get(rid);
      if (room) {
        renderRoomScene(room);
        state.lastMoveDir = null;
        continue;
      }
    }

    const candidates = state.roomsByTitle.get(trimmed.toLowerCase());
    if (candidates && candidates.length > 0) {
      let chosen = null;
      if (state.currentRoom && state.lastMoveDir) {
        const expectedId = state.currentRoom.exits?.[state.lastMoveDir];
        if (expectedId) chosen = candidates.find((c) => c.id === expectedId) || null;
      }
      if (!chosen && state.currentRoom) {
        const neighborIds = new Set(Object.values(state.currentRoom.exits || {}));
        chosen = candidates.find((c) => neighborIds.has(c.id)) || null;
      }
      if (!chosen && candidates.length === 1) chosen = candidates[0];
      if (!chosen) chosen = candidates.find((c) => c.image) || candidates[0];
      if (chosen) {
        renderRoomScene(chosen);
        state.lastMoveDir = null;
      }
    }
  }
}

const WEATHER_META = {
  sunny: { label: '☀ Sunny', cls: 'weather-sunny' },
  rainy: { label: '🌧 Raining', cls: 'weather-rainy' },
  stormy: { label: '⛈ Stormy', cls: 'weather-stormy' },
  snowing: { label: '❄ Snowing', cls: 'weather-snowing' },
  blizzard: { label: '🌨 Blizzard', cls: 'weather-blizzard' },
  hailing: { label: '🧊 Hailing', cls: 'weather-hailing' },
};

const weatherFx = {
  mode: null,
  exposure: 'sheltered', // 'outdoors' | 'masked' | 'sheltered'
  rafId: 0,
  lastTime: 0,
  width: 0,
  height: 0,
  particles: [],
  sparks: [],
  lightningAlpha: 0,
  nextLightning: 3.5,
};

function resizeWeatherCanvas() {
  if (!el.weatherCanvas || !el.sceneFrame) return;
  const rect = el.sceneFrame.getBoundingClientRect();
  const w = Math.max(1, Math.round(rect.width));
  const h = Math.max(1, Math.round(rect.height));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  if (weatherFx.width === w && weatherFx.height === h && el.weatherCanvas.width === Math.round(w * dpr)) {
    return;
  }
  weatherFx.width = w;
  weatherFx.height = h;
  el.weatherCanvas.width = Math.round(w * dpr);
  el.weatherCanvas.height = Math.round(h * dpr);
  const ctx = el.weatherCanvas.getContext('2d');
  if (ctx) ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

function seedWeatherParticles(mode) {
  const w = weatherFx.width || 640;
  const h = weatherFx.height || 360;
  const list = [];
  weatherFx.sparks = [];
  weatherFx.lightningAlpha = 0;
  weatherFx.nextLightning = 2.0 + Math.random() * 4.0;

  if (mode === 'sunny') {
    for (let i = 0; i < 28; i++) {
      list.push({
        x: Math.random() * w,
        y: Math.random() * h,
        r: 1.1 + Math.random() * 2.2,
        vx: -8 - Math.random() * 10,
        vy: 5 + Math.random() * 10,
        phase: Math.random() * Math.PI * 2,
        alpha: 0.25 + Math.random() * 0.45,
      });
    }
  } else if (mode === 'rainy' || mode === 'stormy') {
    const count = mode === 'stormy' ? 150 : 95;
    for (let i = 0; i < count; i++) {
      const speed = mode === 'stormy' ? 620 + Math.random() * 340 : 420 + Math.random() * 220;
      const wind = mode === 'stormy' ? -210 - Math.random() * 110 : -75 - Math.random() * 40;
      list.push({
        x: Math.random() * (w + 180) - 40,
        y: Math.random() * h,
        vx: wind,
        vy: speed,
        len: mode === 'stormy' ? 16 + Math.random() * 14 : 11 + Math.random() * 9,
        alpha: mode === 'stormy' ? 0.24 + Math.random() * 0.34 : 0.22 + Math.random() * 0.30,
      });
    }
  } else if (mode === 'snowing' || mode === 'blizzard') {
    const count = mode === 'blizzard' ? 185 : 85;
    for (let i = 0; i < count; i++) {
      list.push({
        x: Math.random() * (w + 140) - 40,
        y: Math.random() * h,
        r: mode === 'blizzard' ? 1.2 + Math.random() * 2.6 : 1.4 + Math.random() * 2.8,
        vx: mode === 'blizzard' ? -240 - Math.random() * 180 : -14 + Math.random() * 10,
        vy: mode === 'blizzard' ? 110 + Math.random() * 120 : 34 + Math.random() * 44,
        phase: Math.random() * Math.PI * 2,
        sway: mode === 'blizzard' ? 12 + Math.random() * 18 : 16 + Math.random() * 24,
        alpha: 0.45 + Math.random() * 0.45,
      });
    }
  } else if (mode === 'hailing') {
    for (let i = 0; i < 95; i++) {
      list.push({
        x: Math.random() * (w + 140) - 40,
        y: Math.random() * h,
        r: 1.8 + Math.random() * 2.0,
        vx: -115 - Math.random() * 65,
        vy: 560 + Math.random() * 260,
        alpha: 0.65 + Math.random() * 0.32,
      });
    }
  }
  weatherFx.particles = list;
}

function tickWeatherCanvas(ts) {
  if (!weatherFx.mode || !state.inGame || weatherFx.exposure === 'sheltered') {
    weatherFx.rafId = 0;
    return;
  }
  resizeWeatherCanvas();
  const ctx = el.weatherCanvas?.getContext('2d');
  if (!ctx) {
    weatherFx.rafId = 0;
    return;
  }

  const dt = weatherFx.lastTime ? Math.min(0.05, (ts - weatherFx.lastTime) / 1000) : 0.016;
  weatherFx.lastTime = ts;
  const w = weatherFx.width;
  const h = weatherFx.height;
  const mode = weatherFx.mode;

  ctx.clearRect(0, 0, w, h);

  if (mode === 'sunny') {
    // Soft golden sunbeams drifting from upper right
    const sway = Math.sin(ts * 0.0005) * 18;
    ctx.save();
    for (let i = 0; i < 3; i++) {
      const xTop = w * (0.62 + i * 0.14) + sway * (i % 2 ? 1 : -1);
      const grad = ctx.createLinearGradient(xTop, 0, xTop - h * 0.55, h * 0.85);
      grad.addColorStop(0, 'rgba(255, 232, 160, 0.14)');
      grad.addColorStop(0.55, 'rgba(255, 220, 130, 0.05)');
      grad.addColorStop(1, 'rgba(255, 220, 130, 0)');
      ctx.fillStyle = grad;
      ctx.beginPath();
      ctx.moveTo(xTop - 18, 0);
      ctx.lineTo(xTop + 42, 0);
      ctx.lineTo(xTop - h * 0.42 + 65, h * 0.85);
      ctx.lineTo(xTop - h * 0.42 - 35, h * 0.85);
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();

    for (const p of weatherFx.particles) {
      p.phase += dt * 1.4;
      p.x += (p.vx + Math.sin(p.phase) * 6) * dt;
      p.y += p.vy * dt;
      if (p.x < -10) p.x = w + 10;
      if (p.y > h + 10) { p.y = -10; p.x = Math.random() * w; }
      const twinkle = 0.55 + 0.45 * Math.sin(p.phase * 1.7);
      ctx.fillStyle = `rgba(255, 238, 178, ${(p.alpha * twinkle).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mode === 'rainy' || mode === 'stormy') {
    const boost = weatherFx.exposure === 'masked' ? 1.45 : 1.0;
    ctx.lineCap = 'round';
    ctx.lineWidth = mode === 'stormy' ? 1.55 : 1.25;
    for (const p of weatherFx.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > h + 20 || p.x < -40) {
        if (p.y > h - 10 && Math.random() < (mode === 'stormy' ? 0.28 : 0.16)) {
          weatherFx.sparks.push({ x: p.x, y: h - 4 - Math.random() * 14, r: 1, life: 0.25 });
        }
        p.x = Math.random() * (w + 200) - 20;
        p.y = -15 - Math.random() * 40;
      }
      const dx = (p.vx / p.vy) * p.len;
      const a = Math.min(0.92, p.alpha * boost);
      ctx.strokeStyle = mode === 'stormy'
        ? `rgba(205, 228, 252, ${a.toFixed(3)})`
        : `rgba(216, 236, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x + dx, p.y + p.len);
      ctx.stroke();
    }

    // Subtle rain splash ripples along bottom edge
    for (let i = weatherFx.sparks.length - 1; i >= 0; i--) {
      const s = weatherFx.sparks[i];
      s.life -= dt;
      s.r += dt * 18;
      if (s.life <= 0) {
        weatherFx.sparks.splice(i, 1);
        continue;
      }
      ctx.strokeStyle = `rgba(200, 228, 255, ${(s.life * 1.4).toFixed(3)})`;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.ellipse(s.x, s.y, s.r, s.r * 0.35, 0, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Periodic lightning flash in storms
    if (mode === 'stormy') {
      weatherFx.nextLightning -= dt;
      if (weatherFx.nextLightning <= 0) {
        weatherFx.lightningAlpha = 0.52 + Math.random() * 0.25;
        weatherFx.nextLightning = 3.2 + Math.random() * 5.8;
      }
      if (weatherFx.lightningAlpha > 0.01) {
        ctx.fillStyle = `rgba(225, 240, 255, ${weatherFx.lightningAlpha.toFixed(3)})`;
        ctx.fillRect(0, 0, w, h);
        weatherFx.lightningAlpha *= Math.pow(0.02, dt);
      }
    }
  } else if (mode === 'snowing' || mode === 'blizzard') {
    if (mode === 'blizzard') {
      // Drifting icy horizontal gust bands
      const bandShift = (ts * 0.14) % (w + 260);
      ctx.save();
      for (let i = 0; i < 3; i++) {
        const bx = w - ((bandShift + i * 240) % (w + 260));
        const by = h * (0.2 + i * 0.28);
        const grad = ctx.createRadialGradient(bx, by, 10, bx, by, 170);
        grad.addColorStop(0, 'rgba(220, 238, 255, 0.16)');
        grad.addColorStop(1, 'rgba(220, 238, 255, 0)');
        ctx.fillStyle = grad;
        ctx.fillRect(bx - 180, by - 55, 360, 110);
      }
      ctx.restore();
    }

    const snowBoost = weatherFx.exposure === 'masked' ? 1.3 : 1.0;
    for (const p of weatherFx.particles) {
      p.phase += dt * (mode === 'blizzard' ? 4.2 : 1.8);
      p.x += (p.vx + Math.sin(p.phase) * p.sway) * dt;
      p.y += p.vy * dt;
      if (p.y > h + 10 || p.x < -30) {
        p.x = Math.random() * (w + 180) - 10;
        p.y = -10 - Math.random() * 30;
      }
      const a = Math.min(0.98, p.alpha * snowBoost);
      ctx.fillStyle = `rgba(246, 252, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
  } else if (mode === 'hailing') {
    for (const p of weatherFx.particles) {
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.y > h + 12 || p.x < -30) {
        if (p.y > h - 12 && Math.random() < 0.45) {
          weatherFx.sparks.push({
            x: p.x,
            y: h - 5 - Math.random() * 12,
            vx: -35 + Math.random() * 70,
            vy: -55 - Math.random() * 55,
            life: 0.22,
          });
        }
        p.x = Math.random() * (w + 160) - 10;
        p.y = -12 - Math.random() * 40;
      }
      // Streak tail + bright icy pellet
      ctx.strokeStyle = `rgba(210, 236, 255, ${(p.alpha * 0.45).toFixed(3)})`;
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(p.x, p.y);
      ctx.lineTo(p.x - p.vx * 0.018, p.y - p.vy * 0.018);
      ctx.stroke();

      ctx.fillStyle = `rgba(238, 250, 255, ${p.alpha.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Bouncing hailstone glints
    for (let i = weatherFx.sparks.length - 1; i >= 0; i--) {
      const s = weatherFx.sparks[i];
      s.life -= dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.vy += 360 * dt;
      if (s.life <= 0) {
        weatherFx.sparks.splice(i, 1);
        continue;
      }
      ctx.fillStyle = `rgba(245, 252, 255, ${(s.life * 3.5).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, 1.4, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  weatherFx.rafId = requestAnimationFrame(tickWeatherCanvas);
}

function applyWeatherExposure(room) {
  if (!el.weatherLayer) return;
  const hasMask = Boolean(room?.weatherMask);
  const isOutdoors = Boolean(room?.isOutdoors || (room?.lflags || []).includes('Outdoors'));

  if (hasMask) {
    weatherFx.exposure = 'masked';
    if (el.weatherAmbient) el.weatherAmbient.hidden = false;
    el.weatherLayer.hidden = false;
    el.weatherLayer.classList.add('masked');
    const maskUrl = `url("${room.weatherMask}")`;
    el.weatherLayer.style.maskImage = maskUrl;
    el.weatherLayer.style.webkitMaskImage = maskUrl;
  } else if (isOutdoors) {
    weatherFx.exposure = 'outdoors';
    if (el.weatherAmbient) el.weatherAmbient.hidden = false;
    el.weatherLayer.hidden = false;
    el.weatherLayer.classList.remove('masked');
    el.weatherLayer.style.maskImage = 'none';
    el.weatherLayer.style.webkitMaskImage = 'none';
  } else {
    weatherFx.exposure = 'sheltered';
    if (el.weatherAmbient) el.weatherAmbient.hidden = true;
    el.weatherLayer.hidden = true;
    el.weatherLayer.classList.remove('masked');
    el.weatherLayer.style.maskImage = 'none';
    el.weatherLayer.style.webkitMaskImage = 'none';
    if (weatherFx.rafId) {
      cancelAnimationFrame(weatherFx.rafId);
      weatherFx.rafId = 0;
    }
  }

  // Refresh badge & animation loop for the new room exposure
  if (weatherFx.mode) {
    const meta = WEATHER_META[weatherFx.mode];
    if (weatherFx.exposure === 'sheltered') {
      el.hudWeather.hidden = true;
    } else if (meta) {
      el.hudWeather.hidden = false;
      el.hudWeather.textContent = meta.label;
      if (state.inGame && !weatherFx.rafId) {
        weatherFx.lastTime = 0;
        resizeWeatherCanvas();
        if (!weatherFx.particles.length) seedWeatherParticles(weatherFx.mode);
        weatherFx.rafId = requestAnimationFrame(tickWeatherCanvas);
      }
    }
  }
}

function setWeatherMode(rawType) {
  const mode = rawType && WEATHER_META[rawType] ? rawType : null;

  if (!mode) {
    weatherFx.mode = null;
    if (weatherFx.rafId) {
      cancelAnimationFrame(weatherFx.rafId);
      weatherFx.rafId = 0;
    }
    if (el.weatherAmbient) el.weatherAmbient.className = 'weather-ambient';
    if (el.weatherTint) el.weatherTint.className = 'weather-tint';
    if (el.weatherCanvas) {
      const ctx = el.weatherCanvas.getContext('2d');
      if (ctx) ctx.clearRect(0, 0, el.weatherCanvas.width, el.weatherCanvas.height);
    }
    el.hudWeather.hidden = true;
    return;
  }

  const meta = WEATHER_META[mode];
  if (el.weatherAmbient) {
    el.weatherAmbient.className = `weather-ambient ${meta.cls}`;
  }
  if (el.weatherTint) {
    el.weatherTint.className = `weather-tint ${meta.cls}`;
  }

  if (weatherFx.mode !== mode) {
    weatherFx.mode = mode;
    resizeWeatherCanvas();
    seedWeatherParticles(mode);
  }

  if (weatherFx.exposure === 'sheltered') {
    el.hudWeather.hidden = true;
    return;
  }

  el.hudWeather.hidden = false;
  el.hudWeather.textContent = meta.label;

  if (state.inGame && !weatherFx.rafId) {
    weatherFx.lastTime = 0;
    weatherFx.rafId = requestAnimationFrame(tickWeatherCanvas);
  }
}

window.addEventListener('resize', () => {
  if (weatherFx.mode) {
    resizeWeatherCanvas();
    seedWeatherParticles(weatherFx.mode);
  }
});

function setPasswordMode(enabled) {
  if (state.passwordMode === enabled) return;
  state.passwordMode = enabled;
  el.cmdInput.type = enabled ? 'password' : 'text';
  el.cmdInput.placeholder = enabled
    ? 'Enter password (hidden)…'
    : (state.inGame
      ? 'Enter command (Up/Down for history)…'
      : 'Type your response and press Enter…');
}

/* ---------------- ANSI Terminal Renderer ---------------- */

function appendAnsi(text) {
  let stream = state.ansiTail + text.replace(/\r\n/g, '\n').replace(/\r/g, '');
  state.ansiTail = '';

  // Hold back any incomplete trailing ANSI escape sequence for the next chunk
  const partialEsc = stream.match(/\x1b(?:\[[0-9;?]*)?$/);
  if (partialEsc) {
    state.ansiTail = partialEsc[0];
    stream = stream.slice(0, -partialEsc[0].length);
  }

  let frag = document.createDocumentFragment();
  const regex = /\x1b\[([0-9;?]*)([A-Za-z])|\x1b\][^\x07\x1b]*(?:\x07|\x1b\\)|\x1b[@-Z\\-_]|\f/g;
  let lastIndex = 0;
  let match;

  while ((match = regex.exec(stream)) !== null) {
    if (match.index > lastIndex) {
      const chunk = stream.slice(lastIndex, match.index);
      const node = makeSpan(chunk, state.ansiColor, state.ansiBold);
      if (node) frag.appendChild(node);
    }

    const seq = match[0];
    const params = match[1];
    const cmd = match[2];

    if (seq === '\f' || (cmd === 'J' && (params === '2' || params === '3' || params === ''))) {
      // Clear screen (e.g. \x1b[H\x1b[2J\x1b[3J) cleanly like a real terminal
      el.terminalContent.innerHTML = '';
      frag = document.createDocumentFragment();
      state.ansiColor = null;
      state.ansiBold = false;
    } else if (cmd === 'm') {
      const codes = (params || '0').split(';').map((n) => parseInt(n || '0', 10));
      for (const c of codes) {
        if (c === 0) { state.ansiColor = null; state.ansiBold = false; }
        else if (c === 1) { state.ansiBold = true; }
        else if (c === 22) { state.ansiBold = false; }
        else if (c === 39) { state.ansiColor = null; }
        else if (ANSI_COLORS[c]) { state.ansiColor = ANSI_COLORS[c]; }
      }
    }
    // All other non-SGR control codes (cursor home [H, erase line [K, etc.) are stripped

    lastIndex = regex.lastIndex;
  }

  if (lastIndex < stream.length) {
    const node = makeSpan(stream.slice(lastIndex), state.ansiColor, state.ansiBold);
    if (node) frag.appendChild(node);
  }

  if (frag.childNodes.length > 0) {
    el.terminalContent.appendChild(frag);
  }
  while (el.terminalContent.childNodes.length > 2500) {
    el.terminalContent.removeChild(el.terminalContent.firstChild);
  }
  if (el.chkAutoScroll.checked) {
    el.terminalOutput.scrollTop = el.terminalOutput.scrollHeight;
  }
}

function makeSpan(text, color, bold) {
  const clean = text
    .replace(/\x08 \x08/g, '')
    .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
  if (!clean) return null;
  if (!color && !bold) return document.createTextNode(clean);
  const span = document.createElement('span');
  if (color) span.style.color = color;
  if (bold) span.style.fontWeight = '700';
  span.textContent = clean;
  return span;
}

function appendSystem(text, isErr = false) {
  const div = document.createElement('div');
  div.className = isErr ? 'err-line' : 'sys-line';
  div.textContent = text;
  el.terminalContent.appendChild(div);
  if (el.chkAutoScroll.checked) {
    el.terminalOutput.scrollTop = el.terminalOutput.scrollHeight;
  }
}

/* ---------------- WebSocket Connection ---------------- */

function connect() {
  if (state.ws) {
    try { state.ws.close(); } catch {}
  }
  state.gmcpActive = false;
  state.ansiTail = '';
  state.ansiColor = null;
  state.ansiBold = false;
  state.lineTail = '';
  setInGameMode(false);
  setConnStatus('connecting', 'Connecting…');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}/ws`);
  state.ws = ws;

  ws.addEventListener('open', () => {
    setConnStatus('online', 'Connected');
  });

  ws.addEventListener('message', (ev) => {
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'output') {
        appendAnsi(msg.data);
        processCleanLines(msg.data);
      } else if (msg.type === 'gmcp') {
        handleGmcp(msg.data);
      } else if (msg.type === 'status') {
        if (msg.connected) {
          setConnStatus('online', `Live ${msg.host}:${msg.port}`);
        } else {
          setConnStatus('offline', 'Disconnected');
          appendSystem('\n[Connection closed by AberMUD IV server.]\n');
        }
      } else if (msg.type === 'error') {
        setConnStatus('offline', 'Server Offline');
        appendSystem(`\n[Bridge Error] ${msg.message}\n`, true);
      }
    } catch {
      appendAnsi(String(ev.data));
    }
  });

  ws.addEventListener('close', () => {
    setConnStatus('offline', 'Disconnected');
    setInGameMode(false);
  });
}

function setConnStatus(mode, label) {
  state.connected = mode === 'online';
  el.connBadge.className = `conn-badge ${mode}`;
  el.connText.textContent = label;
}

function sendCommand(text, { recordHistory = true } = {}) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    appendSystem('[Not connected — click Reconnect.]\n', true);
    return;
  }
  const trimmed = text.trim();
  const moveDir = DIR_ALIASES[trimmed.toLowerCase()];
  if (moveDir) state.lastMoveDir = moveDir;

  if (recordHistory && !state.passwordMode && trimmed) {
    if (state.history[state.history.length - 1] !== trimmed) {
      state.history.push(trimmed);
      if (state.history.length > 100) state.history.shift();
    }
    state.histPos = state.history.length;
    state.histDraft = '';
  }

  state.ws.send(JSON.stringify({ type: 'command', text }));
  if (state.passwordMode) setPasswordMode(false);
  el.cmdInput.focus();
}

/* ---------------- Atlas & Gallery Modal ---------------- */

function renderAtlas() {
  if (!state.world) return;
  const q = el.atlasSearch.value.trim().toLowerCase();
  const zone = el.atlasZone.value;
  const onlyArt = el.atlasOnlyArt.checked;

  const filtered = state.world.rooms.filter((r) => {
    if (onlyArt && !r.image) return false;
    if (zone !== 'ALL' && r.zone !== zone) return false;
    if (q) {
      const hay = `${r.key} ${r.zone} ${r.title} ${r.description}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  el.atlasGrid.innerHTML = '';
  const slice = filtered.slice(0, 120);
  for (const r of slice) {
    const card = document.createElement('div');
    card.className = 'atlas-card';
    card.innerHTML = `
      <div class="atlas-thumb">
        ${r.image
          ? `<img src="${r.image}" alt="${escapeXml(r.title)}" loading="lazy" />`
          : `<span class="no-art">NO ART YET • ${escapeXml(r.key.toUpperCase())}</span>`}
      </div>
      <div class="atlas-body">
        <div class="atlas-key">${escapeXml(r.key.toUpperCase())} &bull; ${escapeXml(r.zone)} [${r.id}]</div>
        <h3>${escapeXml(r.title)}</h3>
        <p>${escapeXml(r.description)}</p>
      </div>
    `;
    card.addEventListener('click', () => {
      openGalleryDetail(r);
    });
    el.atlasGrid.appendChild(card);
  }
  if (!slice.length) {
    el.atlasGrid.innerHTML = '<p class="muted">No rooms match this filter.</p>';
  }
}

function showGalleryGrid() {
  el.atlasDetail.hidden = true;
  el.atlasDetail.innerHTML = '';
  el.atlasControls.hidden = false;
  el.atlasGrid.hidden = false;
}

function openGalleryDetail(room) {
  el.atlasControls.hidden = true;
  el.atlasGrid.hidden = true;
  el.atlasDetail.hidden = false;

  const flagsHtml = (room.lflags || [])
    .map((f) => `<span class="lflag-pill${f === 'Death' || f === 'Dark' ? ' danger' : ''}">${escapeXml(f)}</span>`)
    .join('');

  el.atlasDetail.innerHTML = `
    <div class="atlas-detail-bar">
      <button type="button" class="btn btn-subtle" id="btnGalleryBack">← Back to Gallery</button>
      <div class="lflag-row">${flagsHtml}</div>
    </div>
    <div class="atlas-detail-art">
      ${room.image
        ? `<img src="${escapeXml(room.image)}" alt="${escapeXml(room.title)}" />`
        : `<span class="no-art">NO ART YET • ${escapeXml(room.key.toUpperCase())}</span>`}
    </div>
    <div class="atlas-detail-info">
      <div class="atlas-key">${escapeXml(room.key.toUpperCase())} &bull; ${escapeXml(room.zone)} [${room.id}]</div>
      <h3>${escapeXml(room.title)}</h3>
      <p>${escapeXml(room.description)}</p>
      ${!room.image && room.artPrompt
        ? `<div class="atlas-detail-prompt"><strong>Art Prompt (${escapeXml(room.key)}.jpg):</strong> ${escapeXml(room.artPrompt)}</div>`
        : ''}
    </div>
  `;

  el.atlasDetail.querySelector('#btnGalleryBack')?.addEventListener('click', showGalleryGrid);
}

/* ---------------- Event Listeners ---------------- */

el.cmdForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const val = el.cmdInput.value;
  el.cmdInput.value = '';
  sendCommand(val);
});

el.cmdInput.addEventListener('keydown', (ev) => {
  if (state.passwordMode) return;
  if (ev.key === 'ArrowUp') {
    ev.preventDefault();
    if (state.histPos > 0) {
      if (state.histPos === state.history.length) state.histDraft = el.cmdInput.value;
      state.histPos--;
      el.cmdInput.value = state.history[state.histPos] || '';
    }
  } else if (ev.key === 'ArrowDown') {
    ev.preventDefault();
    if (state.histPos < state.history.length) {
      state.histPos++;
      el.cmdInput.value =
        state.histPos === state.history.length ? state.histDraft : (state.history[state.histPos] || '');
    }
  }
});

document.querySelectorAll('.dir-btn[data-dir]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!state.inGame) return;
    sendCommand(btn.dataset.dir);
  });
});

document.querySelectorAll('[data-cmd]').forEach((btn) => {
  btn.addEventListener('click', () => {
    if (!state.inGame) return;
    sendCommand(btn.dataset.cmd);
  });
});

el.vPostureBtn.addEventListener('click', () => {
  if (!state.inGame) return;
  const sitting = Boolean(state.lastGmcp?.vitals?.sitting);
  sendCommand(sitting ? 'stand' : 'sit');
});

el.btnFlee.addEventListener('click', () => {
  if (!state.inGame) return;
  if (state.lastGmcp?.vitals?.sitting) {
    sendCommand('stand', { recordHistory: false });
  }
  const exits = Object.entries(state.currentRoom?.exits || {});
  const openExit = exits.find(([, target]) => target < 0) || exits[0];
  sendCommand(openExit ? `flee ${openExit[0]}` : 'flee');
});
el.btnReconnect.addEventListener('click', connect);
el.btnClearLog.addEventListener('click', () => { el.terminalContent.innerHTML = ''; });

document.addEventListener('click', () => hidePopover());

el.btnGallery.addEventListener('click', () => {
  showGalleryGrid();
  renderAtlas();
  el.atlasModal.hidden = false;
});
el.btnCloseAtlas.addEventListener('click', () => {
  showGalleryGrid();
  el.atlasModal.hidden = true;
});
el.atlasModal.addEventListener('click', (ev) => {
  if (ev.target === el.atlasModal) {
    showGalleryGrid();
    el.atlasModal.hidden = true;
  }
});
el.atlasSearch.addEventListener('input', renderAtlas);
el.atlasZone.addEventListener('change', renderAtlas);
el.atlasOnlyArt.addEventListener('change', renderAtlas);

el.btnCopyPrompt.addEventListener('click', async () => {
  if (!state.currentRoom) return;
  try {
    await navigator.clipboard.writeText(state.currentRoom.artPrompt);
    el.btnCopyPrompt.textContent = 'Copied!';
    setTimeout(() => { el.btnCopyPrompt.textContent = 'Copy 1980s Art Prompt'; }, 1500);
  } catch {
    el.btnCopyPrompt.textContent = 'Select & Copy Below';
  }
});

/* ---------------- Boot ---------------- */

loadWorld()
  .then(connect)
  .catch((err) => {
    appendSystem(`Startup error: ${err.message}\n`, true);
    connect();
  });
