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
  mobOverlayGroup: document.getElementById('mobOverlayGroup'),
  mobBoxes: document.getElementById('mobBoxes'),
  objOverlayGroup: document.getElementById('objOverlayGroup'),
  objBoxes: document.getElementById('objBoxes'),
  entityPopover: document.getElementById('entityPopover'),
  // Nav deck
  miniMap: document.getElementById('miniMap'),
  tabExits: document.getElementById('tabExits'),
  tabGear: document.getElementById('tabGear'),
  invCount: document.getElementById('invCount'),
  exitList: document.getElementById('exitList'),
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
  atlasSearch: document.getElementById('atlasSearch'),
  atlasZone: document.getElementById('atlasZone'),
  atlasOnlyArt: document.getElementById('atlasOnlyArt'),
  atlasGrid: document.getElementById('atlasGrid'),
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
    hidePopover();
    el.vitalsBar.classList.remove('in-combat');
    el.combatBanner.hidden = true;
    el.atlasModal.hidden = true;
    updateSceneStatusAura({ peaceful: null, inCombat: false, opponent: null });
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

  // 3. Peaceful / War / Fighting graphics aura layer & on-scene FIGHTING box
  const roomPeaceful =
    typeof data.room?.peaceful === 'boolean'
      ? data.room.peaceful
      : Boolean((state.currentRoom?.lflags || []).includes('Peaceful'));
  updateSceneStatusAura({
    peaceful: roomPeaceful,
    inCombat: Boolean(data.vitals?.inCombat),
    opponent: data.vitals?.opponent || null,
  });

  // 4. Room Mobs & Objects Overlays
  renderEntityOverlays(data.mobs || [], data.objects || []);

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

function mobTarget(name) {
  return String(name || '').replace(/^(the|a|an)\s+/i, '').trim() || name;
}

function renderEntityOverlays(mobs, objects) {
  // Mobs
  el.mobBoxes.innerHTML = '';
  if (mobs.length > 0) {
    el.mobOverlayGroup.hidden = false;
    for (const m of mobs) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'entity-box mob-box' + (m.fighting ? ' fighting' : '');
      const icon = m.isMob ? (m.fighting ? '⚔' : '🐉') : '🧙';
      const target = mobTarget(m.name);
      btn.innerHTML = `<span>${icon}</span><span>${escapeXml(m.name)}</span><span class="entity-badge">HP ${m.hp}</span>`;
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        showEntityPopover(btn, m.name, [
          { label: 'Examine', cmd: `examine ${target}` },
          { label: '⚔ Attack', cmd: `kill ${target}`, danger: true },
          ...(m.isMob ? [] : [{ label: 'Tell', prefill: `tell ${target} ` }]),
        ]);
      });
      el.mobBoxes.appendChild(btn);
    }
  } else {
    el.mobOverlayGroup.hidden = true;
  }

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

  renderCompassAndExits(room);
  renderMiniMap(room);
  if (preview || !state.gmcpActive) {
    updateSceneStatusAura({
      peaceful: (room.lflags || []).includes('Peaceful'),
      inCombat: false,
      opponent: null,
    });
  }
}

function renderCompassAndExits(room) {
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

  el.exitList.innerHTML = '';
  const entries = Object.entries(exits);
  if (!entries.length) {
    el.exitList.innerHTML = '<span class="muted">No obvious exits.</span>';
    return;
  }
  for (const [dir, target] of entries) {
    const btn = document.createElement('button');
    btn.className = 'exit-pill';
    const dest = target < 0 ? state.roomsById.get(target) : null;
    const star = dest?.image ? ' ★' : '';
    btn.innerHTML = `<strong>${dir[0].toUpperCase()}</strong>${dest ? escapeXml(dest.title) + star : 'Door / Passage'}`;
    btn.addEventListener('click', () => sendCommand(dir));
    el.exitList.appendChild(btn);
  }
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
    const label = dest ? dest.title.slice(0, 14) : 'Door';
    const hasArt = Boolean(dest?.image);
    const visited = dest && state.visitedIds.has(dest.id);
    const fill = visited ? '#2c2419' : '#191510';
    const stroke = hasArt ? '#f8d88a' : 'rgba(228,184,94,0.4)';

    markup += `
      <g class="map-node" data-dir="${dir}" style="cursor:pointer">
        <rect x="${nx - 42}" y="${ny - 13}" width="84" height="26" rx="5" fill="${fill}" stroke="${stroke}" stroke-width="${hasArt ? 1.5 : 1}" />
        <text x="${nx}" y="${ny + 3}" text-anchor="middle" fill="#e7dcc8" font-size="9" font-family="system-ui,sans-serif">${escapeXml(label)}${hasArt ? ' ★' : ''}</text>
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
    g.addEventListener('click', () => sendCommand(g.getAttribute('data-dir')));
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

    if (/^it is raining/i.test(trimmed)) setWeather('🌧 Raining');
    else if (/^it is snowing/i.test(trimmed)) setWeather('❄ Snowing');
    else if (/^a blizzard/i.test(trimmed)) setWeather('🌨 Blizzard');
    else if (/^it is hailing/i.test(trimmed)) setWeather('⛈ Hailing');
    else if (/^a fierce storm|^thunder|^lightning/i.test(trimmed)) setWeather('⛈ Storm');
    else if (/^the sun is shining/i.test(trimmed)) setWeather('☀ Clear Sky');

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

function setWeather(label) {
  el.hudWeather.hidden = false;
  el.hudWeather.textContent = label;
}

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
      renderRoomScene(r, { preview: true });
      el.atlasModal.hidden = true;
    });
    el.atlasGrid.appendChild(card);
  }
  if (!slice.length) {
    el.atlasGrid.innerHTML = '<p class="muted">No rooms match this filter.</p>';
  }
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

el.tabExits.addEventListener('click', () => {
  el.tabExits.classList.add('active');
  el.tabGear.classList.remove('active');
  el.exitList.hidden = false;
  el.invList.hidden = true;
});

el.tabGear.addEventListener('click', () => {
  el.tabGear.classList.add('active');
  el.tabExits.classList.remove('active');
  el.invList.hidden = false;
  el.exitList.hidden = true;
});

document.addEventListener('click', () => hidePopover());

el.btnGallery.addEventListener('click', () => {
  renderAtlas();
  el.atlasModal.hidden = false;
});
el.btnCloseAtlas.addEventListener('click', () => { el.atlasModal.hidden = true; });
el.atlasModal.addEventListener('click', (ev) => {
  if (ev.target === el.atlasModal) el.atlasModal.hidden = true;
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
