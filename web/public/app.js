/* AberMUD IV Graphical & Text Web Client (with Real-Time GMCP Telemetry) */
import { createAmbientAudio } from './audio.js';
import { createSceneLightEngine, getRoomAmbience, getSceneCoverRect } from './scene-fx.js';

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
  objectsById: new Map(),
  objectArt: { files: {}, byId: {}, byName: {} },
  examineCapture: null, // { active, buffer, startedAt, baseDesc }
  activeUsers: [], // [{ name, self, invis, level, room?, roomKey? }]
  usersPopoutFilter: '',
  helpData: null, // cached /api/help payload
  helpMode: 'help', // 'help' | 'wizhelp'
  suggestions: [],
  suggestionsFilter: 'all', // 'all' | 'enhancement' | 'bug'
  suggestionsOpenReplyId: null,
  suggestionsConfirmDeleteId: null,
  suggestionsConfirmTimer: null,
  lastSessions: [],
  messages: [], // Session message store: [{ id, time, sender, recipient, text, kind, remote, unread }]
  nextMessageId: 1,
  actorBubbles: new Map(), // lowercase sender -> { sender, text, kind, createdAt, expiresAt }
  mobTracker: new Map(), // slot -> { slot, name, isMob, hp, maxHp, fighting, roomId }
  fallenMobs: new Map(), // slot -> { slot, name, isMob, maxHp, roomId, expiresAt, fading }
  lastRoomId: null,
  lastScore: null,
  lastOppSlot: null,
  currentRoom: null,
  visitedKeys: new Set(), // canonical room keys visited by current character
  zoneMapZoom: 1,
  zoneMapSelectedZone: null,
  zoneMapCurrentPos: null,
  lastMoveDir: null,
  liveWeatherMode: null,
  maskDebugOpen: false,
  maskWeatherOverride: null,
  gmcpActive: false,
  inGame: false,
  lastGmcp: null,
  lastLiveExitsJson: '',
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
  activeUsersWrap: document.getElementById('activeUsersWrap'),
  btnActiveUsers: document.getElementById('btnActiveUsers'),
  activeUsersCount: document.getElementById('activeUsersCount'),
  usersPopout: document.getElementById('usersPopout'),
  usersPopoutTitle: document.getElementById('usersPopoutTitle'),
  btnCloseUsersPopout: document.getElementById('btnCloseUsersPopout'),
  usersPopoutList: document.getElementById('usersPopoutList'),
  btnMessages: document.getElementById('btnMessages'),
  messagesBadge: document.getElementById('messagesBadge'),
  messagesPopout: document.getElementById('messagesPopout'),
  messagesPopoutTitle: document.getElementById('messagesPopoutTitle'),
  btnClearMessages: document.getElementById('btnClearMessages'),
  btnCloseMessagesPopout: document.getElementById('btnCloseMessagesPopout'),
  messagesPopoutList: document.getElementById('messagesPopoutList'),
  msgToastStack: document.getElementById('msgToastStack'),
  connBadge: document.getElementById('connBadge'),
  connText: document.getElementById('connText'),
  btnReconnect: document.getElementById('btnReconnect'),
  btnZoneMap: document.getElementById('btnZoneMap'),
  btnAudioToggle: document.getElementById('btnAudioToggle'),
  audioVolume: document.getElementById('audioVolume'),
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
  vPostureStatus: document.getElementById('vPostureStatus'),
  vPostureStatusVal: document.getElementById('vPostureStatusVal'),
  vPostureBtn: document.getElementById('vPostureBtn'),
  vPosture: document.getElementById('vPosture'),
  combatBanner: document.getElementById('combatBanner'),
  combatOppName: document.getElementById('combatOppName'),
  combatOppHp: document.getElementById('combatOppHp'),
  btnFlee: document.getElementById('btnFlee'),
  // Room Scene & Overlays
  sceneFrame: document.getElementById('sceneFrame'),
  sceneLightCanvas: document.getElementById('sceneLightCanvas'),
  weatherAmbient: document.getElementById('weatherAmbient'),
  weatherLayer: document.getElementById('weatherLayer'),
  weatherTint: document.getElementById('weatherTint'),
  weatherCanvas: document.getElementById('weatherCanvas'),
  btnMaskDebug: document.getElementById('btnMaskDebug'),
  maskDebugOverlay: document.getElementById('maskDebugOverlay'),
  maskDebugFill: document.getElementById('maskDebugFill'),
  maskDebugGrid: document.getElementById('maskDebugGrid'),
  maskDebugInfo: document.getElementById('maskDebugInfo'),
  maskDebugCursor: document.getElementById('maskDebugCursor'),
  chkMaskGrid: document.getElementById('chkMaskGrid'),
  maskWxGroup: document.getElementById('maskWxGroup'),
  btnCloseMaskDebug: document.getElementById('btnCloseMaskDebug'),
  sceneStatusAura: document.getElementById('sceneStatusAura'),
  sceneFightingBox: document.getElementById('sceneFightingBox'),
  sceneFightingTarget: document.getElementById('sceneFightingTarget'),
  sceneCombatSpells: document.getElementById('sceneCombatSpells'),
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
  btnHelp: document.getElementById('btnHelp'),
  btnWizHelp: document.getElementById('btnWizHelp'),
  terminalOutput: document.getElementById('terminalOutput'),
  terminalContent: document.getElementById('terminalContent'),
  cmdForm: document.getElementById('cmdForm'),
  cmdInput: document.getElementById('cmdInput'),
  chkAutoScroll: document.getElementById('chkAutoScroll'),
  btnClearLog: document.getElementById('btnClearLog'),
  // Interactive Help / WizHelp Modal
  helpModal: document.getElementById('helpModal'),
  helpModalTitle: document.getElementById('helpModalTitle'),
  helpModalSubtitle: document.getElementById('helpModalSubtitle'),
  helpModeTabs: document.getElementById('helpModeTabs'),
  tabHelpGeneral: document.getElementById('tabHelpGeneral'),
  tabHelpWiz: document.getElementById('tabHelpWiz'),
  btnCloseHelpModal: document.getElementById('btnCloseHelpModal'),
  helpGridView: document.getElementById('helpGridView'),
  helpFilterInput: document.getElementById('helpFilterInput'),
  helpGridBody: document.getElementById('helpGridBody'),
  helpCommandView: document.getElementById('helpCommandView'),
  helpCmdName: document.getElementById('helpCmdName'),
  helpCmdSyntax: document.getElementById('helpCmdSyntax'),
  helpCmdDesc: document.getElementById('helpCmdDesc'),
  helpExampleBox: document.getElementById('helpExampleBox'),
  helpCmdExample: document.getElementById('helpCmdExample'),
  helpCmdForm: document.getElementById('helpCmdForm'),
  helpCmdInput: document.getElementById('helpCmdInput'),
  btnHelpBack: document.getElementById('btnHelpBack'),
  btnHelpCancel: document.getElementById('btnHelpCancel'),
  btnSuggestions: document.getElementById('btnSuggestions'),
  suggestionsCount: document.getElementById('suggestionsCount'),
  suggestionsModal: document.getElementById('suggestionsModal'),
  btnNewSuggestion: document.getElementById('btnNewSuggestion'),
  btnCloseSuggestions: document.getElementById('btnCloseSuggestions'),
  suggTabAll: document.getElementById('suggTabAll'),
  suggTabEnh: document.getElementById('suggTabEnh'),
  suggTabBug: document.getElementById('suggTabBug'),
  suggestionsRoleHint: document.getElementById('suggestionsRoleHint'),
  suggestionsFeedback: document.getElementById('suggestionsFeedback'),
  suggestionsForm: document.getElementById('suggestionsForm'),
  suggKind: document.getElementById('suggKind'),
  suggRoomTag: document.getElementById('suggRoomTag'),
  suggTitle: document.getElementById('suggTitle'),
  suggBody: document.getElementById('suggBody'),
  btnCancelSuggestion: document.getElementById('btnCancelSuggestion'),
  suggestionsList: document.getElementById('suggestionsList'),
  btnLastLogins: document.getElementById('btnLastLogins'),
  lastModal: document.getElementById('lastModal'),
  btnRefreshLast: document.getElementById('btnRefreshLast'),
  btnCloseLast: document.getElementById('btnCloseLast'),
  lastFilterInput: document.getElementById('lastFilterInput'),
  lastTableBody: document.getElementById('lastTableBody'),
  // Explored Per-Zone Game Map Modal
  zoneMapModal: document.getElementById('zoneMapModal'),
  btnCloseZoneMap: document.getElementById('btnCloseZoneMap'),
  zoneMapSubtitle: document.getElementById('zoneMapSubtitle'),
  zoneMapSelect: document.getElementById('zoneMapSelect'),
  btnMapZoomOut: document.getElementById('btnMapZoomOut'),
  btnMapZoomIn: document.getElementById('btnMapZoomIn'),
  zoneMapZoomLabel: document.getElementById('zoneMapZoomLabel'),
  btnMapCenter: document.getElementById('btnMapCenter'),
  zoneMapViewport: document.getElementById('zoneMapViewport'),
  zoneMapSvg: document.getElementById('zoneMapSvg'),
};

const ambientAudio = createAmbientAudio();
const sceneLights = createSceneLightEngine({
  canvas: el.sceneLightCanvas,
  frameEl: el.sceneFrame,
  getActiveImage: () => (state.activeImgSlot === 'A' ? el.sceneImgA : el.sceneImgB),
});

function syncAudioMix() {
  ambientAudio.updateState({
    inGame: state.inGame,
    weatherMode: weatherFx.mode,
    exposure: weatherFx.exposure,
    roomAmbience: getRoomAmbience(state.currentRoom),
  });
}

function updateAudioUi() {
  if (!el.btnAudioToggle) return;
  const on = ambientAudio.isEnabled();
  el.btnAudioToggle.classList.toggle('is-active', on);
  el.btnAudioToggle.textContent = on ? '🔊 Ambience' : '🔇 Sound';
  if (el.audioVolume) {
    el.audioVolume.hidden = !on;
    el.audioVolume.value = String(Math.round(ambientAudio.getVolume() * 100));
  }
}

/* ---------------- World Loading ---------------- */

async function loadWorld({ silent = false } = {}) {
  const res = await fetch('/api/world', { cache: 'no-store' });
  if (!res.ok) {
    if (!silent) throw new Error('Failed to load /api/world');
    return;
  }
  const world = await res.json();
  const prevImg = state.currentRoom?.image || null;
  const prevMask = state.currentRoom?.weatherMask || null;
  const prevMobArtJson = JSON.stringify(state.mobArt || {});
  const prevObjArtCount = Object.keys(state.objectArt?.files || {}).length;

  state.world = world;
  state.roomsById.clear();
  state.roomsByKey.clear();
  state.roomsByTitle.clear();
  state.mobsByName.clear();
  state.objectsById.clear();
  state.mobArt = world.mobArt || {};
  state.objectArt = world.objectArt || { files: {}, byId: {}, byName: {} };

  for (const m of world.mobiles || []) {
    if (m.name) state.mobsByName.set(m.name.trim().toLowerCase(), m);
  }
  for (const o of world.objects || []) {
    state.objectsById.set(o.id, o);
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

  // If already in-game and artwork/masks/sprites were just added on disk, update live immediately
  if (state.inGame && state.currentRoom) {
    const updated = state.roomsById.get(state.currentRoom.id) || state.roomsByKey.get(state.currentRoom.key);
    if (updated) {
      state.currentRoom = updated;
      if (updated.image !== prevImg || updated.weatherMask !== prevMask) {
        renderRoomScene(updated);
      }
    }
    if (JSON.stringify(state.mobArt) !== prevMobArtJson && state.lastGmcp) {
      renderMobStage(state.lastGmcp.mobs || [], {
        roomId: state.lastGmcp.room?.id ?? null,
        score: state.lastGmcp.vitals?.score ?? null,
        oppSlot: state.lastGmcp.vitals?.opponent?.slot ?? null,
      });
    }
    if (Object.keys(state.objectArt?.files || {}).length !== prevObjArtCount && state.lastGmcp) {
      renderEntityOverlays(state.lastGmcp.objects || []);
      renderInventory(state.lastGmcp.inventory || []);
    }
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
    state.activeUsers = [];
    state.messages = [];
    state.suggestions = [];
    state.lastSessions = [];
    state.actorBubbles.clear();
    if (el.msgToastStack) el.msgToastStack.innerHTML = '';
    if (el.btnLastLogins) el.btnLastLogins.hidden = true;
    closeSuggestionsModal();
    closeLastModal();
    renderSuggestionsBadge();
    renderActiveUsers();
    renderMessagesBadge();
    closeUsersPopout();
    closeMessagesPopout();
    closeHelpModal();
    hidePopover();
    el.vitalsBar.classList.remove('in-combat');
    el.combatBanner.hidden = true;
    if (el.btnFlee) el.btnFlee.hidden = true;
    if (el.btnMessages) el.btnMessages.hidden = true;
    if (el.btnHelp) el.btnHelp.hidden = true;
    if (el.btnWizHelp) el.btnWizHelp.hidden = true;
    el.zoneMapModal.hidden = true;
    state.visitedKeys.clear();
    if (el.sceneMobStage) {
      el.sceneMobStage.innerHTML = '';
      el.sceneMobStage.hidden = true;
    }
    updateSceneStatusAura({ peaceful: null, inCombat: false, opponent: null });
    state.liveWeatherMode = null;
    if (el.btnMaskDebug) el.btnMaskDebug.hidden = true;
    if (state.maskDebugOpen) toggleMaskDebug(false);
    setWeatherMode(null);
    sceneLights.setRoom(null, false);
  }
  syncAudioMix();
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
    const exitsJson = JSON.stringify({
      exits: data.room.exits || null,
      secretExits: data.room.secretExits || null,
    });
    if (room && (!state.currentRoom || state.currentRoom.id !== room.id)) {
      state.lastLiveExitsJson = exitsJson;
      hidePopover();
      renderRoomScene(room);
    } else if (room && exitsJson !== state.lastLiveExitsJson) {
      // Live exits changed while staying in the same room (e.g. push mirror, open door, light torch)
      state.lastLiveExitsJson = exitsJson;
      renderCompass(room);
      renderMiniMap(room);
    }
  }

  // 2. Real-time Character Vitals & Combat HUD
  if (data.vitals) {
    const v = data.vitals;
    el.vName.textContent = v.name || 'Adventurer';
    el.vLevel.textContent = `Lv ${v.level}`;
    el.vScore.textContent = Number(v.score || 0).toLocaleString();
    const canMask = isArchWizard();
    if (el.btnMessages) el.btnMessages.hidden = !state.inGame;
    if (el.btnHelp) el.btnHelp.hidden = !state.inGame;
    if (el.btnWizHelp) el.btnWizHelp.hidden = !(state.inGame && isWizard());
    if (el.btnLastLogins) el.btnLastLogins.hidden = !(state.inGame && isWizard());
    if (el.btnMaskDebug) el.btnMaskDebug.hidden = !canMask;
    if (!canMask && state.maskDebugOpen) toggleMaskDebug(false);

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
    if (el.vPostureStatus) {
      el.vPostureStatus.classList.toggle('is-sitting', sitting);
      el.vPostureStatus.classList.toggle('in-combat-danger', sitting && Boolean(v.inCombat));
    }
    if (el.vPostureStatusVal) {
      el.vPostureStatusVal.textContent = sitting ? 'Sitting' : 'Standing';
    }
    if (el.vPostureBtn) {
      el.vPostureBtn.classList.toggle('is-sitting', sitting);
      el.vPostureBtn.classList.toggle('in-combat-danger', sitting && Boolean(v.inCombat));
      el.vPostureBtn.setAttribute('aria-pressed', sitting ? 'true' : 'false');
      el.vPostureBtn.title = sitting
        ? (v.inCombat ? 'You are sitting in combat — click to stand up!' : 'Currently sitting — click to stand up')
        : 'Currently standing — click to sit down';
    }
    if (el.vPosture) {
      el.vPosture.textContent = sitting
        ? (v.inCombat ? 'Stand!' : 'Stand')
        : 'Sit';
    }

    if (v.inCombat && v.opponent) {
      el.vitalsBar.classList.add('in-combat');
      el.combatBanner.hidden = false;
      if (el.btnFlee) el.btnFlee.hidden = false;
      el.combatOppName.textContent = v.opponent.name;
      el.combatOppHp.textContent = `HP ${v.opponent.hp} • Dmg ${v.opponent.damage}`;
    } else {
      el.vitalsBar.classList.remove('in-combat');
      el.combatBanner.hidden = true;
      if (el.btnFlee) el.btnFlee.hidden = true;
    }
  }

  // 3. Peaceful (blue) / Aggressive-Mob (narrow red) / Fighting (heavy red) edge aura & live Weather FX
  const roomPeaceful =
    typeof data.room?.peaceful === 'boolean'
      ? data.room.peaceful
      : Boolean((state.currentRoom?.lflags || []).includes('Peaceful'));
  const hasAggressiveMob = (data.mobs || []).some((m) => m.isMob && Boolean(m.aggressive));
  updateSceneStatusAura({
    peaceful: roomPeaceful,
    hasAggressiveMob,
    inCombat: Boolean(data.vitals?.inCombat),
    opponent: data.vitals?.opponent || null,
  });
  renderCombatSpellsBar();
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

  // 6. Active Online Players (Header Stat + Popout)
  if (Array.isArray(data.users)) {
    state.activeUsers = data.users;
    renderActiveUsers();
  }
}

function renderActiveUsers() {
  const users = state.activeUsers || [];
  if (el.activeUsersCount) {
    el.activeUsersCount.textContent = state.inGame ? String(users.length) : '—';
  }
  if (el.btnActiveUsers) {
    el.btnActiveUsers.classList.toggle('has-users', state.inGame && users.length > 0);
  }
  if (el.usersPopout && !el.usersPopout.hidden) {
    renderUsersPopoutList();
  }
}

function renderUsersPopoutList() {
  if (!el.usersPopoutList) return;
  const wiz = isWizard();
  if (el.usersPopout) el.usersPopout.classList.toggle('is-wizard', wiz);
  const filter = (state.usersPopoutFilter || '').trim().toLowerCase();
  const allUsers = state.activeUsers || [];
  const filtered = filter
    ? allUsers.filter((u) => String(u.name || '').toLowerCase().includes(filter))
    : allUsers;

  if (el.usersPopoutTitle) {
    el.usersPopoutTitle.textContent = filter
      ? `Users matching "${state.usersPopoutFilter.trim()}"`
      : `Active Users (${allUsers.length})`;
  }

  el.usersPopoutList.innerHTML = '';
  if (!state.inGame) {
    el.usersPopoutList.innerHTML = '<li class="users-popout-empty">Log in to see active players.</li>';
    return;
  }
  if (!filtered.length) {
    el.usersPopoutList.innerHTML = filter
      ? '<li class="users-popout-empty">No matching player online.</li>'
      : '<li class="users-popout-empty">No active players found.</li>';
    return;
  }

  for (const u of filtered) {
    const li = document.createElement('li');
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'users-popout-item';
    const pStyle = getPlayerLevelStyle(u.level);
    const iconHtml = pStyle.isWizard
      ? `<span class="user-lvl-badge" style="color:${pStyle.stroke};text-shadow:0 0 6px ${pStyle.glow}" aria-hidden="true">✦</span>`
      : `<span class="user-lvl-dot" style="background:${pStyle.stroke};box-shadow:0 0 6px ${pStyle.glow}" aria-hidden="true"></span>`;
    if (wiz && (u.room || u.roomKey)) {
      const roomTitle = u.room || 'Unknown';
      const roomKey = u.roomKey ? String(u.roomKey).toUpperCase() : '';
      btn.innerHTML = `
        <span class="users-popout-row">
          <span class="users-popout-name">${iconHtml}<span>${escapeXml(u.name)}</span></span>
          ${roomKey ? `<span class="users-popout-key">${escapeXml(roomKey)}</span>` : ''}
        </span>
        <span class="users-popout-loc">${escapeXml(roomTitle)}</span>
      `;
    } else {
      btn.innerHTML = `<span class="users-popout-name">${iconHtml}<span>${escapeXml(u.name)}</span></span>`;
    }
    btn.title = u.self ? `${u.name} (you)` : `Click to send a tell to ${u.name}`;
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      closeUsersPopout();
      if (!u.self && el.cmdInput) {
        el.cmdInput.value = `tell ${u.name} `;
        el.cmdInput.focus();
      }
    });
    li.appendChild(btn);
    el.usersPopoutList.appendChild(li);
  }
}

function openUsersPopout(filter = '') {
  if (!el.usersPopout) return;
  closeMessagesPopout();
  state.usersPopoutFilter = filter;
  renderUsersPopoutList();
  el.usersPopout.hidden = false;
  if (el.btnActiveUsers) el.btnActiveUsers.setAttribute('aria-expanded', 'true');
}

function closeUsersPopout() {
  if (!el.usersPopout) return;
  el.usersPopout.hidden = true;
  state.usersPopoutFilter = '';
  if (el.btnActiveUsers) el.btnActiveUsers.setAttribute('aria-expanded', 'false');
}

/* ---------------- Session Message Store, Speech Bubbles & Remote Notifications ---------------- */

function lookupPlayerLevel(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return 0;
  const user = (state.activeUsers || []).find((u) => String(u.name || '').trim().toLowerCase() === key);
  if (user && typeof user.level === 'number') return user.level;
  const mob = (state.lastGmcp?.mobs || []).find((m) => !m.isMob && String(m.name || '').trim().toLowerCase() === key);
  if (mob && typeof mob.level === 'number') return mob.level;
  return 0;
}

function findRoomActorByName(name) {
  const key = String(name || '').trim().toLowerCase();
  if (!key) return null;
  const mobs = state.lastGmcp?.mobs || [];
  return (
    mobs.find((m) => String(m.name || '').trim().toLowerCase() === key) ||
    mobs.find((m) => mobTarget(m.name).toLowerCase() === key) ||
    null
  );
}

function formatMsgTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
}

function renderMessagesBadge() {
  const unread = state.messages.filter((m) => m.unread).length;
  if (el.messagesBadge) {
    el.messagesBadge.textContent = String(unread);
    el.messagesBadge.hidden = unread === 0;
  }
  if (el.btnMessages) {
    el.btnMessages.classList.toggle('has-unread', unread > 0);
  }
  if (el.messagesPopout && !el.messagesPopout.hidden) {
    renderMessagesPopoutList();
  }
}

function renderMessagesPopoutList() {
  if (!el.messagesPopoutList) return;
  const msgs = state.messages || [];
  if (el.messagesPopoutTitle) {
    el.messagesPopoutTitle.textContent = `Messages (${msgs.length})`;
  }
  el.messagesPopoutList.innerHTML = '';
  if (!msgs.length) {
    el.messagesPopoutList.innerHTML = '<div class="users-popout-empty">No messages yet during this login.</div>';
    return;
  }

  // Newest first for quick review
  for (let i = msgs.length - 1; i >= 0; i--) {
    const m = msgs[i];
    const item = document.createElement('div');
    const isOutgoing = m.kind === 'tell_out';
    const isTell = m.kind === 'tell';
    item.className = 'msg-history-item' + (isTell ? ' is-tell' : '') + (isOutgoing ? ' is-outgoing' : '');

    const displayName = isOutgoing ? `To ${m.recipient}` : m.sender;
    const pStyle = getPlayerLevelStyle(lookupPlayerLevel(isOutgoing ? m.recipient : m.sender));
    const iconHtml = m.isActorPlayer !== false
      ? (pStyle.isWizard
        ? `<span class="user-lvl-badge" style="color:${pStyle.stroke}" aria-hidden="true">✦</span>`
        : `<span class="user-lvl-dot" style="background:${pStyle.stroke}" aria-hidden="true"></span>`)
      : '';

    const kindLabel = isOutgoing
      ? 'Sent'
      : m.kind === 'tell'
        ? (m.remote ? 'Remote Tell' : 'Tell')
        : m.kind === 'shout'
          ? 'Shout'
          : 'Room';

    const canReply = !isOutgoing && m.sender && !/^someone$|^a voice$/i.test(m.sender) && m.isActorPlayer !== false;
    item.innerHTML = `
      <div class="msg-history-meta">
        <span class="msg-history-sender">${iconHtml}<span>${escapeXml(displayName)}</span></span>
        <span class="msg-history-right">
          <span class="msg-kind-tag">${escapeXml(kindLabel)}</span>
          <span>${escapeXml(formatMsgTime(m.time))}</span>
        </span>
      </div>
      <div class="msg-history-text">${escapeXml(m.text)}</div>
      ${canReply ? '<div class="msg-history-actions"><button type="button" class="msg-reply-link">Reply</button></div>' : ''}
    `;

    if (canReply) {
      item.querySelector('.msg-reply-link')?.addEventListener('click', (ev) => {
        ev.stopPropagation();
        closeMessagesPopout();
        if (el.cmdInput) {
          el.cmdInput.value = `tell ${m.sender} `;
          el.cmdInput.focus();
        }
      });
    }
    el.messagesPopoutList.appendChild(item);
  }
}

function openMessagesPopout() {
  if (!el.messagesPopout) return;
  closeUsersPopout();
  for (const m of state.messages) m.unread = false;
  renderMessagesBadge();
  renderMessagesPopoutList();
  el.messagesPopout.hidden = false;
  if (el.btnMessages) {
    el.btnMessages.setAttribute('aria-expanded', 'true');
    const r = el.btnMessages.getBoundingClientRect();
    const popW = el.messagesPopout.offsetWidth || 340;
    const pad = 12;
    const left = Math.max(pad, Math.min(window.innerWidth - popW - pad, r.right - popW));
    const top = Math.min(window.innerHeight - 120, r.bottom + 8);
    el.messagesPopout.style.left = `${Math.round(left)}px`;
    el.messagesPopout.style.top = `${Math.round(top)}px`;
  }
}

function closeMessagesPopout() {
  if (!el.messagesPopout) return;
  el.messagesPopout.hidden = true;
  if (el.btnMessages) el.btnMessages.setAttribute('aria-expanded', 'false');
}

function recordSessionMessage({ sender, recipient = '', text, kind = 'tell', remote = false, isActorPlayer = true }) {
  const popoutOpen = Boolean(el.messagesPopout && !el.messagesPopout.hidden);
  const entry = {
    id: state.nextMessageId++,
    time: Date.now(),
    sender,
    recipient,
    text,
    kind,
    remote,
    isActorPlayer,
    unread: kind !== 'tell_out' && !popoutOpen,
  };
  state.messages.push(entry);
  if (state.messages.length > 200) state.messages.shift();
  renderMessagesBadge();
  return entry;
}

function showRemoteMessageToast({ sender, text, kind = 'tell' }) {
  if (!el.msgToastStack) return;
  const pStyle = getPlayerLevelStyle(lookupPlayerLevel(sender));
  const isShout = kind === 'shout';
  const verb = isShout ? 'shouts' : 'tells you';
  const badgeText = isShout ? '📢 Shout' : '💬 Remote Tell';
  const canReply = sender && !/^someone$|^a voice$/i.test(sender);

  const toast = document.createElement('div');
  toast.className = 'msg-toast' + (isShout ? ' is-shout' : '');
  const dotHtml = pStyle.isWizard
    ? `<span style="color:${pStyle.stroke}" aria-hidden="true">✦</span>`
    : `<span class="user-lvl-dot" style="background:${pStyle.stroke}" aria-hidden="true"></span>`;

  toast.innerHTML = `
    <div class="msg-toast-head">
      <span class="msg-toast-badge">${dotHtml}<span>${badgeText}</span></span>
      <span class="msg-toast-controls">
        ${canReply ? '<button type="button" class="msg-reply-link">Reply</button>' : ''}
        <button type="button" class="msg-toast-close" aria-label="Dismiss">✕</button>
      </span>
    </div>
    <div class="msg-toast-body"><span class="msg-toast-sender" style="color:${pStyle.stroke}">${escapeXml(sender)}</span> ${verb}: ${escapeXml(text)}</div>
  `;

  let dismissTimer = null;
  const dismiss = () => {
    if (dismissTimer) clearTimeout(dismissTimer);
    if (!toast.isConnected) return;
    toast.classList.add('fading-out');
    setTimeout(() => toast.remove(), 360);
  };

  const duration = Math.min(13000, Math.max(7000, 5200 + text.length * 55));
  const armTimer = (ms) => {
    if (dismissTimer) clearTimeout(dismissTimer);
    dismissTimer = setTimeout(dismiss, ms);
  };
  armTimer(duration);

  toast.addEventListener('mouseenter', () => {
    if (dismissTimer) clearTimeout(dismissTimer);
  });
  toast.addEventListener('mouseleave', () => armTimer(3500));
  toast.querySelector('.msg-toast-close')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    dismiss();
  });
  if (canReply) {
    toast.querySelector('.msg-reply-link')?.addEventListener('click', (ev) => {
      ev.stopPropagation();
      dismiss();
      if (el.cmdInput) {
        el.cmdInput.value = `tell ${sender} `;
        el.cmdInput.focus();
      }
    });
  }

  el.msgToastStack.appendChild(toast);
  while (el.msgToastStack.children.length > 4) {
    el.msgToastStack.firstElementChild.remove();
  }
}

function buildActorBubbleMarkup(bubble) {
  if (!bubble || Date.now() >= bubble.expiresAt) return '';
  const isTell = bubble.kind === 'tell';
  return `
    <div class="actor-speech-bubble${isTell ? ' is-tell' : ''}">
      <span>${escapeXml(bubble.text)}</span>
    </div>
  `;
}

function triggerOverheadSpeechBubble(actor, { sender, text, kind }) {
  const key = String(actor.name || sender).trim().toLowerCase();
  const now = Date.now();
  const duration = Math.min(12000, Math.max(6500, 4800 + text.length * 55));
  const bubble = { sender: actor.name || sender, text, kind, createdAt: now, expiresAt: now + duration };
  state.actorBubbles.set(key, bubble);

  // Attach immediately to live actor DOM node if mounted
  const actorEl = el.sceneMobStage?.querySelector(`[data-mob-slot="${actor.slot}"]`);
  if (actorEl) {
    actorEl.querySelector('.actor-speech-bubble')?.remove();
    actorEl.insertAdjacentHTML('afterbegin', buildActorBubbleMarkup(bubble));
  }

  setTimeout(() => {
    const cur = state.actorBubbles.get(key);
    if (!cur || cur.createdAt !== bubble.createdAt) return;
    const node = el.sceneMobStage?.querySelector(`[data-mob-slot="${actor.slot}"] .actor-speech-bubble`);
    if (node) node.classList.add('fading-out');
  }, Math.max(400, duration - 400));

  setTimeout(() => {
    const cur = state.actorBubbles.get(key);
    if (!cur || cur.createdAt !== bubble.createdAt) return;
    state.actorBubbles.delete(key);
    const node = el.sceneMobStage?.querySelector(`[data-mob-slot="${actor.slot}"] .actor-speech-bubble`);
    if (node) node.remove();
  }, duration + 40);
}

function handleIncomingSpeechLine(rawLine) {
  if (!state.inGame || !rawLine) return;
  const cleaned = rawLine.replace(/^(?:(?:[\[\(]?[\w\s/-]{0,16})?[>:]\s*)+/, '').trim();
  if (!cleaned) return;

  // 1. "<Sender> tells you '<message>'"
  let m = cleaned.match(/^([A-Za-z][A-Za-z0-9 _'-]{0,28})\s+tells you\s+'(.*)'$/);
  if (m) {
    const sender = m[1].trim();
    const text = m[2];
    const roomActor = findRoomActorByName(sender);
    const isRemote = !roomActor;
    recordSessionMessage({
      sender,
      text,
      kind: 'tell',
      remote: isRemote,
      isActorPlayer: roomActor ? !roomActor.isMob : true,
    });
    if (roomActor) {
      triggerOverheadSpeechBubble(roomActor, { sender, text, kind: 'tell' });
    } else {
      showRemoteMessageToast({ sender, text, kind: 'tell' });
    }
    return;
  }

  // 2. "<Sender> says '<message>'" (same room player or NPC)
  m = cleaned.match(/^([A-Za-z][A-Za-z0-9 _'-]{0,28})\s+says\s+'(.*)'$/);
  if (m) {
    const sender = m[1].trim();
    const text = m[2];
    if (/^you$/i.test(sender)) return;
    const roomActor = findRoomActorByName(sender);
    recordSessionMessage({
      sender,
      text,
      kind: 'say',
      remote: false,
      isActorPlayer: roomActor ? !roomActor.isMob : true,
    });
    if (roomActor) {
      triggerOverheadSpeechBubble(roomActor, { sender, text, kind: 'say' });
    } else {
      showRemoteMessageToast({ sender, text, kind: 'say' });
    }
    return;
  }

  // 3. "<Sender> shouts '<message>'"
  m = cleaned.match(/^([A-Za-z][A-Za-z0-9 _'-]{0,28})\s+shouts\s+'(.*)'$/);
  if (m) {
    const sender = m[1].trim();
    const text = m[2];
    if (/^you$/i.test(sender)) return;
    const roomActor = findRoomActorByName(sender);
    recordSessionMessage({
      sender,
      text,
      kind: 'shout',
      remote: !roomActor,
      isActorPlayer: !/^a voice$/i.test(sender),
    });
    if (roomActor) {
      triggerOverheadSpeechBubble(roomActor, { sender, text, kind: 'say' });
    } else {
      showRemoteMessageToast({ sender, text, kind: 'shout' });
    }
  }
}

function maybeRecordOutgoingTell(commandText) {
  if (!state.inGame || !commandText) return;
  const trimmed = commandText.trim();
  const explicit = trimmed.match(/^t(?:e(?:l(?:l)?)?)?\s+([A-Za-z][A-Za-z0-9_-]*)\s+(.+)$/i);
  if (explicit) {
    const targetName = explicit[1];
    const msgText = explicit[2].trim();
    const matchUser = (state.activeUsers || []).find(
      (u) => !u.self && String(u.name || '').toLowerCase().startsWith(targetName.toLowerCase()),
    );
    if (matchUser && msgText) {
      recordSessionMessage({
        sender: state.lastGmcp?.vitals?.name || 'You',
        recipient: matchUser.name,
        text: msgText,
        kind: 'tell_out',
        remote: !findRoomActorByName(matchUser.name),
        isActorPlayer: true,
      });
    }
    return;
  }

  // Shorthand "<username> <message>" supported by AberMUD parse.c
  const shortMatch = trimmed.match(/^([A-Za-z][A-Za-z0-9_-]*)\s+(.+)$/);
  if (shortMatch) {
    const firstWord = shortMatch[1].toLowerCase();
    const msgText = shortMatch[2].trim();
    const matchUser = (state.activeUsers || []).find(
      (u) => !u.self && String(u.name || '').toLowerCase() === firstWord,
    );
    if (matchUser && msgText) {
      recordSessionMessage({
        sender: state.lastGmcp?.vitals?.name || 'You',
        recipient: matchUser.name,
        text: msgText,
        kind: 'tell_out',
        remote: !findRoomActorByName(matchUser.name),
        isActorPlayer: true,
      });
    }
  }
}

function maybeTriggerUsersPopup(commandText) {
  if (!state.inGame || !commandText) return;
  const trimmed = commandText.trim();
  const m = trimmed.match(/^us(?:e(?:r(?:s)?)?)?(?:\s+(.+))?$/i);
  if (!m) return;
  openUsersPopout((m[1] || '').trim());
}

function updateSceneStatusAura({ peaceful, hasAggressiveMob = false, inCombat, opponent }) {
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
    if (el.sceneCombatSpells) {
      el.sceneCombatSpells.hidden = true;
      el.sceneCombatSpells.innerHTML = '';
    }
    if (peaceful === true) {
      el.sceneStatusAura.classList.add('status-peaceful');
    } else if (hasAggressiveMob) {
      el.sceneStatusAura.classList.add('status-war');
    }
  }
}

/* ---------------- Combat Spells (Level + Inventory-Aware, per mud/magic.c) ---------------- */

const POWERSTONE_IDS = new Set([111, 121, 163]);
const SULPHUR_IDS = new Set([203, 399]);
const LODESTONE_ID = 247;
const WINTERGREEN_ID = 238;
const POTION_ID = 80;

function getAvailableCombatSpells(targetName, { isTargetMob = true } = {}) {
  const vitals = state.lastGmcp?.vitals;
  if (!vitals || !targetName) return { spells: [], blockedReason: null };
  const lv = Number(vitals.level || 0);
  const hp = Number(vitals.hp || 0);
  const wiz = lv >= 12;
  const inv = state.lastGmcp?.inventory || [];
  const noMagic = !wiz && (state.currentRoom?.lflags || []).includes('NoMagic');

  let powerstones = 0;
  let hasSulphur = false;
  let hasLodestone = false;
  let hasWintergreen = false;
  let hasPotion = false;

  for (const item of inv) {
    const id = Number(item.id);
    if (POWERSTONE_IDS.has(id)) powerstones++;
    if (SULPHUR_IDS.has(id)) hasSulphur = true;
    if (id === LODESTONE_ID) hasLodestone = true;
    if (id === WINTERGREEN_ID) hasWintergreen = true;
    if (id === POTION_ID) hasPotion = true;
  }

  const spells = [];
  if (!noMagic && lv >= 1) {
    const tooWeak = !wiz && hp < 10;
    const offPct = wiz ? 100 : Math.min(100, (5 + powerstones) * lv);
    const hexPct = wiz ? 100 : Math.min(100, (4 + powerstones) * lv);
    const psNote = powerstones > 0 && !wiz ? ` (+${powerstones * lv}% Powerstone)` : '';
    const weakNote = tooWeak ? ' — Too weak (need HP ≥ 10)' : '';

    spells.push(
      {
        label: '✨ Missile',
        cmd: `missile ${targetName}`,
        spell: true,
        disabled: tooWeak,
        title: `Cast Magic Missile (${offPct}% chance${psNote})${weakNote}`,
      },
      {
        label: hasSulphur ? '🔥 Fireball ★' : '🔥 Fireball',
        cmd: `fireball ${targetName}`,
        spell: true,
        empowered: hasSulphur,
        disabled: tooWeak,
        title: `Cast Fireball (${offPct}% chance${psNote})${hasSulphur ? ' • Boosted by Sulphur!' : ''}${weakNote}`,
      },
      {
        label: hasLodestone ? '⚡ Shock ★' : '⚡ Shock',
        cmd: `shock ${targetName}`,
        spell: true,
        empowered: hasLodestone,
        disabled: tooWeak,
        title: `Cast Shock (${offPct}% chance${psNote})${hasLodestone ? ' • Boosted by Lodestone!' : ''}${weakNote}`,
      },
      {
        label: hasWintergreen ? '❄ Frost ★' : '❄ Frost',
        cmd: `frost ${targetName}`,
        spell: true,
        empowered: hasWintergreen,
        disabled: tooWeak,
        title: `Cast Frost (${offPct}% chance${psNote})${hasWintergreen ? ' • Boosted by Wintergreen!' : ''}${weakNote}`,
      },
    );

    if (!isTargetMob) {
      spells.push(
        {
          label: '⛓ Cripple',
          cmd: `cripple ${targetName}`,
          spell: true,
          disabled: tooWeak,
          title: `Cast Cripple (${hexPct}% chance${psNote} — reflects if fumbled!)${weakNote}`,
        },
        {
          label: '👁 Blind',
          cmd: `blind ${targetName}`,
          spell: true,
          disabled: tooWeak,
          title: `Cast Blind (${hexPct}% chance${psNote} — reflects if fumbled!)${weakNote}`,
        },
      );
    }

    if (wiz) {
      spells.push(
        {
          label: '🌩 Zap',
          cmd: `zap ${targetName}`,
          spell: true,
          danger: true,
          title: 'Wizard Zap — annihilates target',
        },
        {
          label: '💚 Heal',
          cmd: `heal ${vitals.name || 'me'}`,
          spell: true,
          title: 'Wizard Heal — restore full HP',
        },
      );
    }
  }

  if (hasPotion) {
    spells.push({
      label: '🧪 Potion',
      cmd: 'eat potion',
      spell: true,
      empowered: true,
      title: 'Drink Healing Potion — restores full HP',
    });
  }

  return {
    spells,
    blockedReason: noMagic ? 'No Magic here' : null,
  };
}

function renderCombatSpellsBar() {
  if (!el.sceneCombatSpells) return;
  const vitals = state.lastGmcp?.vitals;
  if (!state.inGame || !vitals?.inCombat || !vitals.opponent) {
    el.sceneCombatSpells.hidden = true;
    el.sceneCombatSpells.innerHTML = '';
    return;
  }

  const opp = vitals.opponent;
  const oppActor = (state.lastGmcp?.mobs || []).find((m) => m.slot === opp.slot);
  const isTargetMob = oppActor ? Boolean(oppActor.isMob) : true;
  const target = mobTarget(opp.name);
  const { spells, blockedReason } = getAvailableCombatSpells(target, { isTargetMob });

  el.sceneCombatSpells.innerHTML = '';
  if (!spells.length && !blockedReason) {
    el.sceneCombatSpells.hidden = true;
    return;
  }

  const label = document.createElement('span');
  label.className = 'combat-spells-label';
  label.textContent = blockedReason && !spells.length ? `✦ ${blockedReason}` : '✦ Spells';
  el.sceneCombatSpells.appendChild(label);

  for (const sp of spells) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-mini' + (sp.danger ? ' btn-danger' : ' btn-spell') + (sp.empowered ? ' is-empowered' : '');
    b.textContent = sp.label;
    if (sp.title) b.title = sp.title;
    if (sp.disabled) b.disabled = true;
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      if (b.disabled) return;
      sendCommand(sp.cmd);
    });
    el.sceneCombatSpells.appendChild(b);
  }

  el.sceneCombatSpells.hidden = false;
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

function getPlayerLevelStyle(level) {
  const lv = Number(level || 0);
  if (lv >= 68000) {
    return {
      stroke: '#fff2b2',
      fill: 'rgba(74, 54, 14, 0.66)',
      glow: 'rgba(255, 232, 130, 0.78)',
      accent: '#ffcf4d',
      tag: 'God',
      isWizard: true,
      isArch: true,
      isGod: true,
    };
  }
  if (lv >= 10000) {
    return {
      stroke: '#74f2ff',
      fill: 'rgba(14, 46, 58, 0.64)',
      glow: 'rgba(116, 242, 255, 0.72)',
      accent: '#ffd66b',
      tag: 'Arch-Wiz',
      isWizard: true,
      isArch: true,
      isGod: false,
    };
  }
  if (lv >= 12) {
    return {
      stroke: '#ffd66b',
      fill: 'rgba(60, 40, 12, 0.62)',
      glow: 'rgba(255, 214, 107, 0.68)',
      accent: '#ffeaa8',
      tag: 'Wizard',
      isWizard: true,
      isArch: false,
      isGod: false,
    };
  }
  if (lv >= 10) {
    return { stroke: '#ff7aa8', fill: 'rgba(62, 18, 36, 0.56)', glow: 'rgba(255, 122, 168, 0.58)', accent: '#ffc2d8', tag: 'Player', isWizard: false };
  }
  if (lv >= 8) {
    return { stroke: '#c67dff', fill: 'rgba(46, 20, 66, 0.56)', glow: 'rgba(198, 125, 255, 0.58)', accent: '#e7c6ff', tag: 'Player', isWizard: false };
  }
  if (lv >= 6) {
    return { stroke: '#8d92ff', fill: 'rgba(26, 28, 66, 0.56)', glow: 'rgba(141, 146, 255, 0.56)', accent: '#c9ccff', tag: 'Player', isWizard: false };
  }
  if (lv >= 4) {
    return { stroke: '#64b5ff', fill: 'rgba(16, 36, 62, 0.56)', glow: 'rgba(100, 181, 255, 0.56)', accent: '#b8deff', tag: 'Player', isWizard: false };
  }
  if (lv >= 2) {
    return { stroke: '#6be6b6', fill: 'rgba(14, 44, 34, 0.56)', glow: 'rgba(107, 230, 182, 0.56)', accent: '#b7f7de', tag: 'Player', isWizard: false };
  }
  return { stroke: '#b8c7d9', fill: 'rgba(34, 42, 54, 0.56)', glow: 'rgba(184, 199, 217, 0.50)', accent: '#e0eaf5', tag: 'Player', isWizard: false };
}

function buildWizardSpriteSvg(visualState, style) {
  const stroke =
    visualState === 'aggressive' ? '#ff6b5e'
    : visualState === 'injured' ? '#ffa246'
    : visualState === 'dead' ? '#c96b6b'
    : style.stroke;
  const fill =
    visualState === 'aggressive' ? 'rgba(92, 16, 16, 0.58)'
    : visualState === 'injured' ? 'rgba(84, 34, 12, 0.58)'
    : visualState === 'dead' ? 'rgba(32, 20, 22, 0.60)'
    : style.fill;
  const orb = visualState === 'dead' ? '#7a4a4a' : (visualState === 'aggressive' ? '#ffdf7e' : style.accent);
  const halo = (visualState === 'peaceful' && style.isArch)
    ? `<circle cx="56" cy="36" r="22" fill="none" stroke="${style.accent}" stroke-width="${style.isGod ? 2 : 1.4}" stroke-dasharray="${style.isGod ? '' : '4 4'}" opacity="0.72" />`
    : '';

  if (visualState === 'dead') {
    return `
      <svg class="mob-sprite-svg" viewBox="0 0 140 90" width="134" height="86" aria-hidden="true">
        <path d="M22 68 Q46 52 82 56 L118 68 Q98 78 62 78 Q34 78 22 68 Z"
              fill="${fill}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round" />
        <circle cx="38" cy="58" r="9.5" fill="${fill}" stroke="${stroke}" stroke-width="2.2" />
        <path d="M12 62 L28 46 L34 64 Z" fill="${fill}" stroke="${stroke}" stroke-width="2" stroke-linejoin="round" />
        <path d="M8 64 Q22 60 36 66" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
        <path d="M62 74 L120 40" stroke="${stroke}" stroke-width="2.4" stroke-linecap="round" />
        <circle cx="122" cy="39" r="4.5" fill="${orb}" stroke="${stroke}" stroke-width="1.5" opacity="0.75" />
      </svg>`;
  }

  if (visualState === 'injured') {
    return `
      <svg class="mob-sprite-svg" viewBox="0 0 124 146" width="118" height="138" aria-hidden="true">
        <path d="M40 34 L56 10 L70 36 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round" />
        <path d="M31 36 Q55 30 78 39" fill="none" stroke="${stroke}" stroke-width="2.6" stroke-linecap="round" />
        <circle cx="55" cy="46" r="10.5" fill="${fill}" stroke="${stroke}" stroke-width="2.2" />
        <path d="M34 64 Q54 54 74 64 L82 132 L30 132 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <path d="M74 68 L94 78 L88 134" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
        <circle cx="95" cy="64" r="6" fill="${orb}" stroke="${stroke}" stroke-width="1.6" />
        <path d="M22 58 L28 50 M24 68 L32 64" stroke="#ff6b5e" stroke-width="2" stroke-linecap="round" />
      </svg>`;
  }

  if (visualState === 'aggressive') {
    return `
      <svg class="mob-sprite-svg" viewBox="0 0 128 146" width="122" height="138" aria-hidden="true">
        <path d="M36 32 L52 6 L68 32 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.4" stroke-linejoin="round" />
        <path d="M27 33 Q52 27 76 34" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
        <circle cx="52" cy="43" r="10.5" fill="${fill}" stroke="${stroke}" stroke-width="2.3" />
        <path d="M48 42 L51 43 M56 42 L53 43" stroke="#fff0c4" stroke-width="1.9" stroke-linecap="round" />
        <path d="M30 58 Q52 48 74 58 L84 132 L24 132 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.5" stroke-linejoin="round" />
        <path d="M70 64 L96 48 L102 128" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
        <circle cx="98" cy="36" r="7.5" fill="${orb}" stroke="${stroke}" stroke-width="1.8" />
        <path d="M105 32 L117 22 L112 31 L123 27" fill="none" stroke="#ffe57f" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" />
        <path d="M104 42 L118 46 L111 51 L122 56" fill="none" stroke="#ff9d5c" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" />
      </svg>`;
  }

  return `
    <svg class="mob-sprite-svg" viewBox="0 0 126 148" width="120" height="140" aria-hidden="true">
      ${halo}
      <path d="M38 34 L56 6 L74 34 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round" />
      <path d="M44 26 Q56 29 68 26" fill="none" stroke="${orb}" stroke-width="1.8" stroke-linecap="round" />
      <path d="M28 35 Q56 29 84 35" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
      <circle cx="56" cy="45" r="10.5" fill="${fill}" stroke="${stroke}" stroke-width="2.2" />
      <path d="M51 44 L53 44 M59 44 L61 44" stroke="${orb}" stroke-width="2" stroke-linecap="round" />
      <path d="M48 52 L56 66 L64 52" fill="${fill}" stroke="${stroke}" stroke-width="1.9" stroke-linejoin="round" />
      <path d="M34 58 Q56 50 78 58 L88 134 Q56 140 24 134 Z" fill="${fill}" stroke="${stroke}" stroke-width="2.3" stroke-linejoin="round" />
      <path d="M56 66 L56 134" fill="none" stroke="${stroke}" stroke-width="1.4" opacity="0.65" />
      <path d="M36 62 L24 94 L33 98 M76 62 L90 80" fill="none" stroke="${stroke}" stroke-width="2.2" stroke-linecap="round" />
      <path d="M96 36 L92 135" fill="none" stroke="${stroke}" stroke-width="2.8" stroke-linecap="round" />
      <circle cx="96" cy="29" r="7" fill="${orb}" stroke="${stroke}" stroke-width="1.8" />
      <circle cx="96" cy="29" r="11" fill="none" stroke="${orb}" stroke-width="1.1" stroke-dasharray="2 3" opacity="0.8" />
      <path d="M20 46 L24 46 M22 44 L22 48 M108 18 L112 18 M110 16 L110 20" stroke="${orb}" stroke-width="1.6" stroke-linecap="round" opacity="0.85" />
    </svg>`;
}

function buildOutlineSpriteSvg(visualState, isMob, level = 0) {
  const playerStyle = !isMob ? getPlayerLevelStyle(level) : null;
  if (playerStyle && playerStyle.isWizard) {
    return buildWizardSpriteSvg(visualState, playerStyle);
  }

  const stroke =
    visualState === 'aggressive' ? '#ff6b5e'
    : visualState === 'injured' ? '#ffa246'
    : visualState === 'dead' ? '#c96b6b'
    : (isMob ? '#ecd39c' : playerStyle.stroke);
  const fill =
    visualState === 'aggressive' ? 'rgba(92, 16, 16, 0.56)'
    : visualState === 'injured' ? 'rgba(84, 34, 12, 0.56)'
    : visualState === 'dead' ? 'rgba(32, 20, 22, 0.58)'
    : (isMob ? 'rgba(26, 20, 14, 0.54)' : playerStyle.fill);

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
            level: prev.level || 0,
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
      level: m.level || 0,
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
    actor.dataset.mobSlot = String(m.slot);
    const playerStyle = !m.isMob ? getPlayerLevelStyle(m.level) : null;
    actor.className = `mob-sprite-actor state-${visualState}` + (imgUrl ? ' has-art' : '') + (m.isMob ? '' : ' is-player') + (playerStyle?.isWizard ? ' is-wizard-player' : '') + (dmgTaken > 0 ? ' hit-flash' : '');
    if (playerStyle) {
      actor.style.setProperty('--player-color', playerStyle.stroke);
      actor.style.setProperty('--player-glow', playerStyle.glow);
    }
    actor.title = `${m.name} — ${stateLabels[visualState]} (HP ${m.hp}/${maxHp}) • Click for actions`;

    const spriteMarkup = imgUrl
      ? `<img class="mob-sprite-img" src="${escapeXml(imgUrl)}" alt="${escapeXml(m.name)}" />`
      : buildOutlineSpriteSvg(visualState, m.isMob, m.level);

    const plateTag = m.isMob
      ? stateLabels[visualState]
      : (visualState === 'peaceful' ? (playerStyle?.tag || 'Player') : stateLabels[visualState]);

    const activeBubble = state.actorBubbles.get(String(m.name || '').trim().toLowerCase());
    const bubbleMarkup = buildActorBubbleMarkup(activeBubble);

    actor.innerHTML = `
      ${bubbleMarkup}
      ${dmgTaken > 0 ? `<div class="mob-dmg-pop">-${dmgTaken}</div>` : ''}
      <div class="mob-sprite-figure">
        <div class="mob-sprite-shadow"></div>
        ${spriteMarkup}
      </div>
      <div class="mob-plate">
        <div class="mob-plate-head">
          <span>${escapeXml(m.name)}</span>
          <span class="mob-state-tag">${plateTag}</span>
        </div>
        <div class="mob-hp-track">
          <div class="mob-hp-fill ${hpCls}" style="width: ${pct}%"></div>
        </div>
        <div class="mob-hp-num">HP ${m.hp} / ${maxHp}</div>
      </div>
    `;

    actor.addEventListener('click', (ev) => {
      ev.stopPropagation();
      const inFightWithActor = Boolean(m.fighting || state.lastGmcp?.vitals?.opponent?.slot === m.slot);
      const combatSpellData = inFightWithActor
        ? getAvailableCombatSpells(target, { isTargetMob: Boolean(m.isMob) })
        : { spells: [], blockedReason: null };
      showEntityPopover(
        actor,
        m.name,
        [
          {
            label: 'Examine',
            onClick: () => {
              showMobInspectCard(actor, m, { captureLive: true });
              sendCommand(`examine ${target}`, { skipExaminePopup: true });
            },
          },
          { label: '⚔ Attack', cmd: `kill ${target}`, danger: true },
          ...(m.isMob ? [] : [{ label: 'Tell', prefill: `tell ${target} ` }]),
        ],
        combatSpellData.spells,
      );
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
      : buildOutlineSpriteSvg('dead', fallen.isMob, fallen.level);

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

function getObjectSpriteUrl(obj) {
  if (!obj) return null;
  const art = state.objectArt || {};
  const files = art.files || {};
  if (obj.id !== undefined && obj.id !== null) {
    const idSlug = art.byId?.[String(obj.id)];
    if (idSlug && files[idSlug]) return files[idSlug];
  }
  const nameSlug = String(obj.name || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_|_$/g, '');
  const mappedSlug = art.byName?.[nameSlug] || nameSlug;
  if (mappedSlug && files[mappedSlug]) return files[mappedSlug];
  return null;
}

function getObjectInspectMeta(obj) {
  const def = obj?.id !== undefined ? state.objectsById.get(obj.id) : null;
  const st = typeof obj?.state === 'number' ? obj.state : 0;
  const roomDesc =
    (def?.descriptions && (def.descriptions[st] || def.descriptions.find((d) => d && d.trim()))) || '';
  const examineText = (def?.examine || '').trim();
  return {
    def,
    roomDesc: roomDesc.replace(/\s+/g, ' ').trim(),
    examineText: examineText.replace(/\s+/g, ' ').trim(),
    value: def?.value || 0,
  };
}

function buildObjectActions(obj, source = 'room') {
  const actions = [];
  if (source === 'room') {
    if (!obj.fixed) actions.push({ label: 'Get', cmd: `get ${obj.name}` });
    if (obj.weapon) actions.push({ label: 'Wield', cmd: `wield ${obj.name}` });
    if (obj.armour || obj.wearable) actions.push({ label: 'Wear', cmd: `wear ${obj.name}` });
    if (obj.food) actions.push({ label: 'Eat', cmd: `eat ${obj.name}` });
    if (obj.openable) {
      actions.push({ label: 'Open', cmd: `open ${obj.name}` });
      actions.push({ label: 'Close', cmd: `close ${obj.name}` });
    }
    if (obj.lightable && !obj.lit) actions.push({ label: 'Light', cmd: `light ${obj.name}` });
    if (obj.lit) actions.push({ label: 'Extinguish', cmd: `unlight ${obj.name}` });
  } else {
    if (obj.weapon && !obj.wielded) actions.push({ label: 'Wield', cmd: `wield ${obj.name}` });
    if ((obj.armour || obj.wearable) && !obj.worn) actions.push({ label: 'Wear', cmd: `wear ${obj.name}` });
    if (obj.worn) actions.push({ label: 'Remove', cmd: `remove ${obj.name}` });
    if (obj.food) actions.push({ label: 'Eat', cmd: `eat ${obj.name}` });
    if (obj.lightable && !obj.lit) actions.push({ label: 'Light', cmd: `light ${obj.name}` });
    if (obj.lit) actions.push({ label: 'Extinguish', cmd: `unlight ${obj.name}` });
    actions.push({ label: 'Drop', cmd: `drop ${obj.name}`, danger: true });
  }
  return actions;
}

function isWizard() {
  return Number(state.lastGmcp?.vitals?.level || 0) >= 12;
}

function isArchWizard() {
  return Number(state.lastGmcp?.vitals?.level || 0) >= 10000;
}

function isGod() {
  return Number(state.lastGmcp?.vitals?.level || 0) >= 68000;
}

function buildObjectBadges(obj, meta, source = 'room') {
  const badges = [];
  if (isWizard()) {
    if (obj.destroyed) badges.push(`<span class="inspect-pill wiz-invis">👻 Destroyed (Invis)</span>`);
    else if (obj.invisible) badges.push(`<span class="inspect-pill wiz-invis">👁 Invisible (State ${obj.state ?? '?'})</span>`);
    if (obj.weapon) badges.push(`<span class="inspect-pill">⚔ ATK ${obj.dmg}</span>`);
    if (obj.armour) badges.push(`<span class="inspect-pill">🛡 AC ${obj.ac}</span>`);
  }
  if (obj.wielded) badges.push(`<span class="inspect-pill accent">Wielded</span>`);
  if (obj.worn) badges.push(`<span class="inspect-pill accent">Worn</span>`);
  if (obj.lit) badges.push(`<span class="inspect-pill accent">🔥 Lit</span>`);
  if (obj.food) badges.push(`<span class="inspect-pill">🍖 Food</span>`);
  if (obj.fixed) badges.push(`<span class="inspect-pill muted">Fixed</span>`);
  else if (source === 'room') badges.push(`<span class="inspect-pill">Carryable</span>`);
  if (meta.value > 0) badges.push(`<span class="inspect-pill gold">✦ ${meta.value} pts</span>`);
  return badges;
}

function findInspectAnchor(hit) {
  if (!hit) return null;
  if (hit.kind === 'object') {
    const container = hit.source === 'inventory' ? el.invList : el.objBoxes;
    if (container && hit.item?.id !== undefined) {
      const btn = container.querySelector(`[data-obj-id="${hit.item.id}"]`);
      if (btn) return btn;
    }
  } else if (hit.kind === 'mob' && el.sceneMobStage && hit.item?.slot !== undefined) {
    const btn = el.sceneMobStage.querySelector(`[data-mob-slot="${hit.item.slot}"]`);
    if (btn) return btn;
  }
  return null;
}

function showMobInspectCard(anchorEl, mob, { captureLive = false } = {}) {
  if (!mob) return;
  const pop = el.entityPopover;
  const def = state.mobsByName.get(String(mob.name || '').trim().toLowerCase());
  const tracked = state.mobTracker.get(mob.slot);
  const maxHp = tracked?.maxHp || def?.strength || mob.hp || 1;
  const pose = mob.fighting
    ? (mob.hp / Math.max(1, maxHp) <= 0.4 ? 'injured' : 'aggressive')
    : 'peaceful';
  const spriteUrl = resolveMobImageUrl(mob.name, pose);
  const playerStyle = !mob.isMob ? getPlayerLevelStyle(mob.level) : null;
  const stageMarkup = spriteUrl
    ? `<div class="inspect-art-stage"><img class="inspect-art-img" src="${escapeXml(spriteUrl)}" alt="${escapeXml(mob.name)}" /></div>`
    : (!mob.isMob
      ? `<div class="inspect-art-stage">${buildOutlineSpriteSvg(pose, false, mob.level)}</div>`
      : '');
  const baseDesc = (def?.examine || def?.description || `${mob.name} stands here.`).replace(/\s+/g, ' ').trim();

  const pills = [];
  if (typeof mob.hp === 'number') pills.push(`<span class="inspect-pill">♥ HP ${mob.hp} / ${maxHp}</span>`);
  if (mob.fighting) pills.push(`<span class="inspect-pill accent">⚔ Fighting</span>`);
  else pills.push(`<span class="inspect-pill">${mob.isMob ? 'Peaceful' : (playerStyle?.tag || 'Player')}</span>`);

  const target = mobTarget(mob.name);
  const inFightWithActor = Boolean(mob.fighting || state.lastGmcp?.vitals?.opponent?.slot === mob.slot);
  const combatSpells = inFightWithActor
    ? getAvailableCombatSpells(target, { isTargetMob: Boolean(mob.isMob) }).spells
    : [];
  const actions = [
    { label: '⚔ Attack', cmd: `kill ${target}`, danger: true },
    ...(mob.isMob ? [] : [{ label: 'Tell', prefill: `tell ${target} ` }]),
  ];

  pop.classList.add('inspect-card');
  pop.innerHTML = `
    <div class="inspect-header">
      <div class="popover-title">${escapeXml(mob.name)}</div>
      <button type="button" class="inspect-close" aria-label="Close">✕</button>
    </div>
    ${stageMarkup}
    ${pills.length ? `<div class="inspect-pills">${pills.join('')}</div>` : ''}
    <div class="inspect-desc">${escapeXml(baseDesc)}</div>
    ${actions.length ? '<div class="popover-actions"></div>' : ''}
    ${combatSpells.length ? '<div class="popover-spells-section"><div class="popover-spells-title">✦ Combat Spells</div><div class="popover-actions popover-spell-actions"></div></div>' : ''}
  `;

  pop.querySelector('.inspect-close')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    hidePopover();
  });

  const row = pop.querySelector('.popover-actions');
  if (row) {
    for (const act of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-mini' + (act.danger ? ' btn-danger' : ' btn-gold');
      b.textContent = act.label;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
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
  }

  const spellRow = pop.querySelector('.popover-spell-actions');
  if (spellRow) {
    for (const sp of combatSpells) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-mini' + (sp.danger ? ' btn-danger' : ' btn-spell') + (sp.empowered ? ' is-empowered' : '');
      b.textContent = sp.label;
      if (sp.title) b.title = sp.title;
      if (sp.disabled) b.disabled = true;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (b.disabled) return;
        hidePopover();
        sendCommand(sp.cmd);
      });
      spellRow.appendChild(b);
    }
  }

  state.examineCapture = captureLive
    ? { active: true, buffer: '', startedAt: Date.now(), baseDesc }
    : null;

  positionPopoverFixed(anchorEl, pop);
}

function matchExamineTarget(rawTarget) {
  const query = String(rawTarget || '')
    .trim()
    .toLowerCase()
    .replace(/^(the|a|an)\s+/i, '')
    .trim();
  if (!query) return null;

  const inv = state.lastGmcp?.inventory || [];
  const objs = (state.lastGmcp?.objects || []).filter((o) => {
    const n = String(o.name || '').toLowerCase();
    return n && n !== 'weather' && n !== 'nothing';
  });
  const mobs = state.lastGmcp?.mobs || [];

  const matchesObj = (o, mode) => {
    const def = o.id !== undefined ? state.objectsById.get(o.id) : null;
    const names = [o.name, def?.altName].filter(Boolean).map((s) => String(s).toLowerCase().trim());
    if (mode === 'exact') return names.includes(query);
    return names.some((n) => n.startsWith(query));
  };

  const matchesMob = (m, mode) => {
    const full = String(m.name || '').toLowerCase().trim();
    const shortName = mobTarget(m.name).toLowerCase().trim();
    const parts = full.split(/\s+/);
    if (mode === 'exact') return full === query || shortName === query || parts.includes(query);
    return full.startsWith(query) || shortName.startsWith(query) || parts.some((p) => p.startsWith(query));
  };

  // Exact match priority: inventory -> room objects -> room mobs
  for (const mode of ['exact', 'prefix']) {
    const hitInv = inv.find((o) => matchesObj(o, mode));
    if (hitInv) return { kind: 'object', item: hitInv, source: 'inventory' };
    const hitRoom = objs.find((o) => matchesObj(o, mode));
    if (hitRoom) return { kind: 'object', item: hitRoom, source: 'room' };
    const hitMob = mobs.find((m) => matchesMob(m, mode));
    if (hitMob) return { kind: 'mob', item: hitMob, source: 'room' };
  }
  return null;
}

function maybeTriggerExaminePopup(commandText) {
  if (!state.inGame || !commandText) return;
  const trimmed = commandText.trim();
  const m = trimmed.match(/^(?:ex(?:a(?:m(?:i(?:n(?:e)?)?)?)?)?|look\s+at|l\s+at)\s+(.+)$/i);
  if (!m) return;
  const hit = matchExamineTarget(m[1]);
  if (!hit) return;
  const anchorEl = findInspectAnchor(hit);
  if (hit.kind === 'object') {
    showObjectInspectCard(anchorEl, hit.item, buildObjectActions(hit.item, hit.source), hit.source, { captureLive: true });
  } else if (hit.kind === 'mob') {
    showMobInspectCard(anchorEl, hit.item, { captureLive: true });
  }
}

function renderEntityOverlays(objects) {
  // Objects in Room (mortals only see visible items; Wizards+ also see invisible/destroyed objects)
  el.objBoxes.innerHTML = '';
  const wiz = isWizard();
  const visible = (objects || []).filter((o) => {
    const n = String(o.name || '').toLowerCase();
    if (!n || n === 'weather' || n === 'nothing') return false;
    if (!wiz && (o.invisible || o.destroyed || (typeof o.state === 'number' && o.state > 3))) return false;
    return true;
  });

  if (visible.length > 0) {
    el.objOverlayGroup.hidden = false;
    for (const o of visible) {
      const isInvis = Boolean(o.invisible || o.destroyed);
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.objId = String(o.id);
      btn.className = 'entity-box obj-box' + (isInvis ? ' is-invisible' : '');
      let icon = '📦';
      let badge = '';
      if (o.weapon) { icon = '⚔'; }
      else if (o.armour) { icon = '🛡'; }
      else if (o.lit) { icon = '🔥'; badge = 'LIT'; }
      else if (o.food) { icon = '🍖'; }
      else if (o.openable) { icon = '🚪'; }

      if (wiz && isInvis) {
        badge = o.destroyed ? 'INVIS · --' : 'INVIS';
      }

      const spriteUrl = getObjectSpriteUrl(o);
      const artHtml = spriteUrl
        ? `<img class="obj-thumb" src="${escapeXml(spriteUrl)}" alt="" loading="lazy" />`
        : `<span class="obj-emoji">${icon}</span>`;

      btn.innerHTML = `${artHtml}<span class="obj-label">${escapeXml(o.name)}</span>${badge ? `<span class="entity-badge">${badge}</span>` : ''}`;
      if (wiz && isInvis) {
        btn.title = o.destroyed
          ? `${o.name} (Wizard sight: destroyed/hidden from mortals)`
          : `${o.name} (Wizard sight: invisible/marker state ${o.state ?? '?'})`;
      }
      btn.addEventListener('click', (ev) => {
        ev.stopPropagation();
        showObjectInspectCard(btn, o, buildObjectActions(o, 'room'), 'room');
      });
      el.objBoxes.appendChild(btn);
    }
  } else {
    el.objOverlayGroup.hidden = true;
  }
}

function positionPopoverFixed(anchorEl, pop) {
  pop.classList.add('is-fixed');
  pop.hidden = false;
  const pw = pop.offsetWidth || 260;
  const ph = pop.offsetHeight || 220;
  const pad = 12;

  let left;
  let top;
  if (anchorEl && anchorEl.isConnected) {
    const btnRect = anchorEl.getBoundingClientRect();
    // Prefer above the anchor; if clipped at top, place to the left or below
    left = btnRect.left;
    top = btnRect.top - ph - 10;
    if (top < pad) {
      if (btnRect.left - pw - 12 >= pad) {
        left = btnRect.left - pw - 10;
        top = Math.max(pad, Math.min(window.innerHeight - ph - pad, btnRect.top - 20));
      } else {
        top = Math.min(window.innerHeight - ph - pad, btnRect.bottom + 8);
      }
    }
  } else if (el.sceneFrame) {
    const sr = el.sceneFrame.getBoundingClientRect();
    left = sr.left + 20;
    top = sr.top + Math.max(20, (sr.height - ph) / 2);
  } else {
    left = (window.innerWidth - pw) / 2;
    top = (window.innerHeight - ph) / 2;
  }
  left = Math.max(pad, Math.min(window.innerWidth - pw - pad, left));
  top = Math.max(pad, Math.min(window.innerHeight - ph - pad, top));
  pop.style.left = `${Math.round(left)}px`;
  pop.style.top = `${Math.round(top)}px`;
}

function showObjectInspectCard(anchorEl, obj, actions, source = 'room', { captureLive = false } = {}) {
  const pop = el.entityPopover;
  const spriteUrl = getObjectSpriteUrl(obj);
  const meta = getObjectInspectMeta(obj);
  const badges = buildObjectBadges(obj, meta, source);

  const descText = meta.examineText || meta.roomDesc || 'You see nothing special.';

  pop.classList.add('inspect-card');
  pop.innerHTML = `
    <div class="inspect-header">
      <div class="popover-title">${escapeXml(obj.name)}</div>
      <button type="button" class="inspect-close" aria-label="Close">✕</button>
    </div>
    ${spriteUrl ? `<div class="inspect-art-stage"><img class="inspect-art-img" src="${escapeXml(spriteUrl)}" alt="${escapeXml(obj.name)}" /></div>` : ''}
    ${badges.length ? `<div class="inspect-pills">${badges.join('')}</div>` : ''}
    <div class="inspect-desc">${escapeXml(descText)}</div>
    ${actions.length ? '<div class="popover-actions"></div>' : ''}
  `;

  pop.querySelector('.inspect-close')?.addEventListener('click', (ev) => {
    ev.stopPropagation();
    hidePopover();
  });

  const row = pop.querySelector('.popover-actions');
  if (row) {
    for (const act of actions) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-mini' + (act.danger ? ' btn-danger' : ' btn-gold');
      b.textContent = act.label;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        hidePopover();
        if (act.onClick) {
          act.onClick();
        } else if (act.prefill) {
          el.cmdInput.value = act.prefill;
          el.cmdInput.focus();
        } else {
          sendCommand(act.cmd);
        }
      });
      row.appendChild(b);
    }
  }

  state.examineCapture = captureLive
    ? { active: true, buffer: '', startedAt: Date.now(), baseDesc: descText }
    : null;

  positionPopoverFixed(anchorEl, pop);
}

function showEntityPopover(anchorBtn, title, actions, combatSpells = []) {
  const pop = el.entityPopover;
  pop.classList.remove('inspect-card');
  pop.innerHTML = `
    <div class="popover-title">${escapeXml(title)}</div>
    <div class="popover-actions"></div>
    ${combatSpells.length ? '<div class="popover-spells-section"><div class="popover-spells-title">✦ Combat Spells</div><div class="popover-actions popover-spell-actions"></div></div>' : ''}
  `;
  const row = pop.querySelector('.popover-actions');
  for (const act of actions) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'btn btn-mini' + (act.danger ? ' btn-danger' : ' btn-gold');
    b.textContent = act.label;
    b.addEventListener('click', (ev) => {
      ev.stopPropagation();
      hidePopover();
      if (act.onClick) {
        act.onClick();
      } else if (act.prefill) {
        el.cmdInput.value = act.prefill;
        el.cmdInput.focus();
      } else {
        sendCommand(act.cmd);
      }
    });
    row.appendChild(b);
  }

  const spellRow = pop.querySelector('.popover-spell-actions');
  if (spellRow) {
    for (const sp of combatSpells) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'btn btn-mini' + (sp.danger ? ' btn-danger' : ' btn-spell') + (sp.empowered ? ' is-empowered' : '');
      b.textContent = sp.label;
      if (sp.title) b.title = sp.title;
      if (sp.disabled) b.disabled = true;
      b.addEventListener('click', (ev) => {
        ev.stopPropagation();
        if (b.disabled) return;
        hidePopover();
        sendCommand(sp.cmd);
      });
      spellRow.appendChild(b);
    }
  }

  positionPopoverFixed(anchorBtn, pop);
}

function hidePopover() {
  el.entityPopover.hidden = true;
  el.entityPopover.classList.remove('inspect-card', 'is-fixed');
  state.examineCapture = null;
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
    btn.dataset.objId = String(item.id);
    btn.className = 'exit-pill inv-item-pill';
    let tag = '';
    const wiz = isWizard();
    if (item.wielded) tag = wiz ? ` ⚔${item.dmg}` : ' (wielded)';
    else if (item.worn) tag = (wiz && item.armour) ? ` 🛡${item.ac}` : ' (worn)';
    else if (wiz && item.weapon) tag = ` [ATK ${item.dmg}]`;
    else if (wiz && item.armour) tag = ` [AC ${item.ac}]`;

    const spriteUrl = getObjectSpriteUrl(item);
    const artHtml = spriteUrl
      ? `<img class="inv-thumb" src="${escapeXml(spriteUrl)}" alt="" loading="lazy" />`
      : '';

    btn.innerHTML = `${artHtml}<strong>${escapeXml(item.name)}</strong>${escapeXml(tag)}`;
    btn.title = 'Click to inspect, equip, use, or drop';
    btn.addEventListener('click', (ev) => {
      ev.stopPropagation();
      showObjectInspectCard(btn, item, buildObjectActions(item, 'inventory'), 'inventory');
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
  const activeImg = state.activeImgSlot === 'A' ? el.sceneImgA : el.sceneImgB;
  if (state.currentImageUrl === url && activeImg.classList.contains('visible')) return;
  state.currentImageUrl = url;

  const incoming = state.activeImgSlot === 'A' ? el.sceneImgB : el.sceneImgA;
  const outgoing = state.activeImgSlot === 'A' ? el.sceneImgA : el.sceneImgB;
  state.activeImgSlot = state.activeImgSlot === 'A' ? 'B' : 'A';

  const reveal = () => {
    incoming.classList.add('visible');
    outgoing.classList.remove('visible');
    sceneLights.resize();
    if (state.maskDebugOpen) drawMaskDebugGrid();
  };

  if (incoming.getAttribute('src') === url && incoming.complete && incoming.naturalWidth > 0) {
    reveal();
  } else {
    incoming.onload = reveal;
    incoming.src = url;
  }
}

function renderRoomScene(room) {
  if (!room) return;
  state.currentRoom = room;
  if (room.key) state.visitedKeys.add(room.key.toLowerCase());

  el.hudZone.textContent = `${room.zone}${room.zoneIndex}  [${room.id}]`;
  el.hudTitle.textContent = room.title;
  el.hudMeta.hidden = true;
  el.hudMeta.textContent = '';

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
  sceneLights.setRoom(room, state.inGame);
  if (state.maskDebugOpen) renderMaskDebugOverlay();
  syncAudioMix();
  if (!state.gmcpActive) {
    updateSceneStatusAura({
      peaceful: (room.lflags || []).includes('Peaceful'),
      inCombat: false,
      opponent: null,
    });
  }
  if (!el.zoneMapModal.hidden) {
    refreshZoneMapSelect();
    renderZoneMap(state.zoneMapSelectedZone || room.zone);
  }
}

function getActiveExits(room) {
  if (!room) return {};
  if (
    state.gmcpActive &&
    state.lastGmcp?.room?.id === room.id &&
    state.lastGmcp.room.exits &&
    typeof state.lastGmcp.room.exits === 'object'
  ) {
    return state.lastGmcp.room.exits;
  }
  // Fallback before GMCP arrives: never reveal closed/untriggered door or special exits (> 0)
  const visible = {};
  for (const [dir, target] of Object.entries(room.exits || {})) {
    if (typeof target === 'number' && target < 0) visible[dir] = target;
  }
  return visible;
}

function getWizardSecretExits(room) {
  if (!room || !isWizard()) return {};
  if (
    state.gmcpActive &&
    state.lastGmcp?.room?.id === room.id &&
    state.lastGmcp.room.secretExits &&
    typeof state.lastGmcp.room.secretExits === 'object'
  ) {
    return state.lastGmcp.room.secretExits;
  }
  return {};
}

function renderCompass(room) {
  const exits = getActiveExits(room);
  const secretExits = getWizardSecretExits(room);
  document.querySelectorAll('.dir-btn[data-dir]').forEach((btn) => {
    const dir = btn.dataset.dir;
    const target = exits[dir];
    const secretTarget = !target ? secretExits[dir] : null;
    if (target) {
      btn.classList.add('active');
      btn.classList.remove('secret-exit');
      const destRoom = target < 0 ? state.roomsById.get(target) : null;
      const known = destRoom && state.visitedKeys.has(destRoom.key.toLowerCase());
      btn.title = known
        ? `${dir.toUpperCase()} → ${destRoom.title} (${destRoom.key.toUpperCase()})`
        : `${dir.toUpperCase()} → Unexplored`;
    } else if (secretTarget) {
      btn.classList.remove('active');
      btn.classList.add('secret-exit');
      const destRoom = secretTarget < 0 ? state.roomsById.get(secretTarget) : null;
      btn.title = destRoom
        ? `${dir.toUpperCase()} (Wizard sight: closed/secret) → ${destRoom.title} (${destRoom.key.toUpperCase()})`
        : `${dir.toUpperCase()} (Wizard sight: closed/secret exit)`;
    } else {
      btn.classList.remove('active');
      btn.classList.remove('secret-exit');
      btn.title = `${dir.toUpperCase()} (No exit)`;
    }
  });
}

function renderMiniMap(room) {
  const svg = el.miniMap;
  const cx = 180;
  const cy = 74;
  const offsets = {
    north: [0, -48],
    south: [0, 48],
    east: [120, 0],
    west: [-120, 0],
    up: [116, -44],
    down: [116, 44],
  };

  let markup = '';
  const exits = getActiveExits(room);
  const secretExits = getWizardSecretExits(room);

  for (const [dir, target] of Object.entries(exits)) {
    const [dx, dy] = offsets[dir] || [0, 0];
    const x2 = cx + dx;
    const y2 = cy + dy;
    const dashed = dir === 'up' || dir === 'down' ? 'stroke-dasharray="4 3"' : '';
    const lineColor = dir === 'up' || dir === 'down' ? 'rgba(110,212,229,0.6)' : 'rgba(228,184,94,0.48)';
    markup += `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="${lineColor}" stroke-width="1.6" ${dashed} />`;
  }

  for (const [dir] of Object.entries(secretExits)) {
    if (exits[dir]) continue;
    const [dx, dy] = offsets[dir] || [0, 0];
    const x2 = cx + dx;
    const y2 = cy + dy;
    markup += `<line x1="${cx}" y1="${cy}" x2="${x2}" y2="${y2}" stroke="rgba(167,139,250,0.65)" stroke-width="1.5" stroke-dasharray="4 3" />`;
  }

  for (const [dir, target] of Object.entries(exits)) {
    const [dx, dy] = offsets[dir] || [0, 0];
    const nx = cx + dx;
    const ny = cy + dy;
    const dest = target < 0 ? state.roomsById.get(target) : null;
    const dirLetter = dir[0].toUpperCase();
    const visited = Boolean(dest && state.visitedKeys.has(dest.key.toLowerCase()));
    const rawName = visited ? dest.title : 'Unexplored';
    const shortName = rawName.length > 13 ? rawName.slice(0, 12) + '…' : rawName;
    const fullTitle = visited
      ? `${dir.toUpperCase()} → ${dest.title} (${dest.key.toUpperCase()})`
      : `${dir.toUpperCase()} → Unexplored`;
    const fill = visited ? '#2c2419' : '#15120e';
    const stroke = visited ? '#e4b85e' : 'rgba(228,184,94,0.28)';
    const textFill = visited ? '#e7dcc8' : '#8d806c';

    markup += `
      <g class="map-node" data-dir="${dir}" style="cursor:pointer">
        <title>${escapeXml(fullTitle)}</title>
        <rect x="${nx - 55}" y="${ny - 15}" width="110" height="30" rx="6" fill="${fill}" stroke="${stroke}" stroke-width="${visited ? 1.4 : 1}" />
        <text x="${nx}" y="${ny + 3.5}" text-anchor="middle" fill="${textFill}" font-size="10.2" font-family="system-ui,sans-serif"><tspan fill="#f8d88a" font-weight="700">${dirLetter}:</tspan> ${escapeXml(shortName)}</text>
      </g>
    `;
  }

  for (const [dir, target] of Object.entries(secretExits)) {
    if (exits[dir]) continue;
    const [dx, dy] = offsets[dir] || [0, 0];
    const nx = cx + dx;
    const ny = cy + dy;
    const dest = target < 0 ? state.roomsById.get(target) : null;
    const dirLetter = dir[0].toUpperCase();
    const rawName = dest ? dest.title : 'Secret';
    const shortName = rawName.length > 11 ? rawName.slice(0, 10) + '…' : rawName;
    const fullTitle = dest
      ? `${dir.toUpperCase()} (Wizard sight: closed/secret) → ${dest.title} (${dest.key.toUpperCase()})`
      : `${dir.toUpperCase()} (Wizard sight: closed/secret exit)`;

    markup += `
      <g class="map-node is-secret" data-dir="${dir}" style="cursor:pointer">
        <title>${escapeXml(fullTitle)}</title>
        <rect x="${nx - 55}" y="${ny - 15}" width="110" height="30" rx="6" fill="rgba(42,27,68,0.68)" stroke="rgba(167,139,250,0.75)" stroke-width="1.2" stroke-dasharray="4 3" />
        <text x="${nx}" y="${ny + 3.5}" text-anchor="middle" fill="#d8c8ff" font-size="10" font-family="system-ui,sans-serif"><tspan fill="#c4b5fd" font-weight="700">${dirLetter}✦:</tspan> ${escapeXml(shortName)}</text>
      </g>
    `;
  }

  const centerTitle = room.title.length > 16 ? room.title.slice(0, 15) + '…' : room.title;
  markup += `
    <g>
      <rect x="${cx - 57}" y="${cy - 18}" width="114" height="36" rx="6" fill="#3a2a12" stroke="#f8d88a" stroke-width="2" />
      <text x="${cx}" y="${cy - 2}" text-anchor="middle" fill="#f8d88a" font-size="11.2" font-weight="700" font-family="system-ui,sans-serif">${escapeXml(centerTitle)}</text>
      <text x="${cx}" y="${cy + 12}" text-anchor="middle" fill="#c7b593" font-size="9.5" font-family="system-ui,sans-serif">${escapeXml(room.key.toUpperCase())}</text>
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
  return String(str).replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&#39;' }[c]));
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

    handleIncomingSpeechLine(trimmed);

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

    // Periodic lightning flash in storms (synced with procedural rolling thunder)
    if (mode === 'stormy') {
      weatherFx.nextLightning -= dt;
      if (weatherFx.nextLightning <= 0) {
        weatherFx.lightningAlpha = 0.52 + Math.random() * 0.25;
        weatherFx.nextLightning = 3.2 + Math.random() * 5.8;
        ambientAudio.triggerThunder();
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
  syncAudioMix();
}

function setWeatherMode(rawType, { fromOverride = false } = {}) {
  const cleanMode = rawType && WEATHER_META[rawType] ? rawType : null;
  if (!fromOverride) {
    state.liveWeatherMode = cleanMode;
    if (state.maskWeatherOverride) {
      return;
    }
  }
  const mode = cleanMode;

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
    syncAudioMix();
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

  syncAudioMix();

  if (weatherFx.exposure === 'sheltered') {
    el.hudWeather.hidden = true;
    return;
  }

  el.hudWeather.hidden = false;
  el.hudWeather.textContent = state.maskWeatherOverride ? `${meta.label} (Preview)` : meta.label;

  if (state.inGame && !weatherFx.rafId) {
    weatherFx.lastTime = 0;
    weatherFx.rafId = requestAnimationFrame(tickWeatherCanvas);
  }
}

/* ---------------- Dev / Wizard Visual Weather-Mask Preview Overlay ---------------- */

function drawMaskDebugGrid() {
  if (!el.maskDebugGrid || !el.sceneFrame) return;
  const show = state.maskDebugOpen && Boolean(el.chkMaskGrid?.checked);
  el.maskDebugGrid.hidden = !show;
  if (!show) return;

  const fw = Math.max(1, Math.round(el.sceneFrame.clientWidth));
  const fh = Math.max(1, Math.round(el.sceneFrame.clientHeight));
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  el.maskDebugGrid.width = Math.round(fw * dpr);
  el.maskDebugGrid.height = Math.round(fh * dpr);
  const ctx = el.maskDebugGrid.getContext('2d');
  if (!ctx) return;
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, fw, fh);

  const imgEl = state.activeImgSlot === 'A' ? el.sceneImgA : el.sceneImgB;
  const rect = getSceneCoverRect(el.sceneFrame, imgEl);

  ctx.font = '600 10px ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';
  ctx.textBaseline = 'top';

  for (let pct = 10; pct < 100; pct += 10) {
    const x = rect.drawX + (pct / 100) * rect.drawW;
    const y = rect.drawY + (pct / 100) * rect.drawH;
    const major = pct % 20 === 0;

    ctx.strokeStyle = major ? 'rgba(0, 240, 255, 0.36)' : 'rgba(255, 255, 255, 0.16)';
    ctx.lineWidth = major ? 1 : 0.75;
    ctx.setLineDash(major ? [] : [4, 4]);

    if (x >= 0 && x <= fw) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, fh);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(x + 2, fh - 19, 24, 14);
        ctx.fillStyle = '#8ef5ff';
        ctx.fillText(`${pct}%`, x + 4, fh - 17);
      }
    }

    if (y >= 0 && y <= fh) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(fw, y);
      ctx.stroke();
      if (major) {
        ctx.fillStyle = 'rgba(0, 0, 0, 0.72)';
        ctx.fillRect(4, y + 2, 24, 14);
        ctx.fillStyle = '#8ef5ff';
        ctx.fillText(`${pct}%`, 6, y + 4);
      }
    }
  }
  ctx.setLineDash([]);
}

function renderMaskDebugOverlay() {
  if (!el.maskDebugOverlay || !el.maskDebugFill) return;
  el.maskDebugOverlay.hidden = !state.maskDebugOpen;
  if (el.btnMaskDebug) el.btnMaskDebug.classList.toggle('is-active', state.maskDebugOpen);
  if (!state.maskDebugOpen) return;

  const room = state.currentRoom;
  el.maskDebugFill.className = 'mask-debug-fill';
  el.maskDebugFill.style.maskImage = 'none';
  el.maskDebugFill.style.webkitMaskImage = 'none';

  if (!room) {
    el.maskDebugInfo.textContent = 'No active room';
    drawMaskDebugGrid();
    return;
  }

  if (room.weatherMask) {
    el.maskDebugFill.classList.add('mode-masked');
    const url = `url("${room.weatherMask}")`;
    el.maskDebugFill.style.maskImage = url;
    el.maskDebugFill.style.webkitMaskImage = url;
    el.maskDebugInfo.textContent = `${room.key} • MASKED (${room.weatherMask})`;
  } else if (room.isOutdoors || (room.lflags || []).includes('Outdoors')) {
    el.maskDebugFill.classList.add('mode-outdoors');
    el.maskDebugInfo.textContent = `${room.key} • OUTDOORS (full-frame weather)`;
  } else {
    el.maskDebugFill.classList.add('mode-sheltered');
    el.maskDebugInfo.textContent = `${room.key} • SHELTERED / UNMASKED INDOOR`;
  }

  drawMaskDebugGrid();
}

function setMaskWeatherOverride(wx) {
  const next = wx && wx !== 'live' && WEATHER_META[wx] ? wx : null;
  state.maskWeatherOverride = next;

  if (el.maskWxGroup) {
    el.maskWxGroup.querySelectorAll('.mask-wx-btn').forEach((btn) => {
      const target = btn.dataset.wx;
      btn.classList.toggle('active', next ? target === next : target === 'live');
    });
  }

  if (next) {
    setWeatherMode(next, { fromOverride: true });
  } else {
    setWeatherMode(state.liveWeatherMode, { fromOverride: true });
  }
}

function toggleMaskDebug(force) {
  const next = typeof force === 'boolean' ? force : !state.maskDebugOpen;
  state.maskDebugOpen = next;
  if (!next && state.maskWeatherOverride) {
    setMaskWeatherOverride('live');
  }
  if (!next && el.maskDebugCursor) {
    el.maskDebugCursor.hidden = true;
  }
  renderMaskDebugOverlay();
}

window.addEventListener('resize', () => {
  if (weatherFx.mode) {
    resizeWeatherCanvas();
    seedWeatherParticles(weatherFx.mode);
  }
  sceneLights.resize();
  if (state.maskDebugOpen) drawMaskDebugGrid();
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

  // Feed live MUD examine output into the open Inspect Card popup
  if (state.examineCapture?.active && el.entityPopover && !el.entityPopover.hidden) {
    if (Date.now() - state.examineCapture.startedAt > 1200) {
      state.examineCapture.active = false;
    } else {
      const plain = stream
        .replace(/\x1b\[[0-9;?]*[A-Za-z]/g, '')
        .replace(/\x08 \x08/g, '')
        .replace(/[\x00-\x08\x0b\x0c\x0e-\x1f\x7f]/g, '');
      state.examineCapture.buffer += plain;
      const cleanedLines = state.examineCapture.buffer
        .split('\n')
        .map((l) => l.trimEnd())
        .filter((l) => {
          const t = l.trim();
          if (!t) return false;
          if (/^[-=*_]{3,}$/.test(t)) return false;
          if (/^[<>:\s]*$/.test(t)) return false;
          if (/^[\[\(]?[\w\s/-]*[>:]$/.test(t) && t.length <= 16) return false;
          return true;
        });
      const liveText = cleanedLines.join('\n').trim();
      const descEl = el.entityPopover.querySelector('.inspect-desc');
      if (descEl && liveText && !/^you see nothing special/i.test(liveText) && !/^there is no /i.test(liveText) && !/^i see no /i.test(liveText)) {
        descEl.textContent = liveText;
      }
    }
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
  setConnStatus(false, 'Connecting to game server…');
  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}/ws`);
  state.ws = ws;

  ws.addEventListener('message', (ev) => {
    if (state.ws !== ws) return;
    try {
      const msg = JSON.parse(ev.data);
      if (msg.type === 'output') {
        appendAnsi(msg.data);
        processCleanLines(msg.data);
      } else if (msg.type === 'gmcp') {
        handleGmcp(msg.data);
      } else if (msg.type === 'map_history' && Array.isArray(msg.visited)) {
        state.visitedKeys = new Set(msg.visited.map((k) => String(k).toLowerCase()));
        if (state.currentRoom) {
          renderCompass(state.currentRoom);
          renderMiniMap(state.currentRoom);
        }
        if (!el.zoneMapModal.hidden) {
          refreshZoneMapSelect();
          renderZoneMap(state.zoneMapSelectedZone || state.currentRoom?.zone);
        }
      } else if (msg.type === 'suggestions_list' && Array.isArray(msg.items)) {
        state.suggestions = msg.items;
        renderSuggestionsBadge();
        if (el.suggestionsModal && !el.suggestionsModal.hidden) {
          renderSuggestionsList();
        }
      } else if (msg.type === 'suggestions_ack') {
        if (!msg.ok && msg.error) {
          showSuggestionsFeedback(msg.error, true);
        } else if (msg.ok && msg.action === 'add') {
          if (el.suggestionsForm) el.suggestionsForm.hidden = true;
          if (el.suggTitle) el.suggTitle.value = '';
          if (el.suggBody) el.suggBody.value = '';
          showSuggestionsFeedback('Suggestion sent to the Gods!', false);
        } else if (msg.ok && msg.action === 'respond') {
          state.suggestionsOpenReplyId = null;
          showSuggestionsFeedback('Response posted.', false);
          renderSuggestionsList();
        } else if (msg.ok && msg.action === 'delete') {
          state.suggestionsConfirmDeleteId = null;
          showSuggestionsFeedback('Entry deleted.', false);
        }
      } else if (msg.type === 'last_list' && Array.isArray(msg.sessions)) {
        state.lastSessions = msg.sessions;
        if (el.lastModal && !el.lastModal.hidden) {
          renderLastTable();
        }
      } else if (msg.type === 'status') {
        if (msg.connected) {
          setConnStatus(true, `Game server UP (${msg.host}:${msg.port})`);
        } else {
          setConnStatus(false, 'Connection closed by AberMUD IV server');
          appendSystem('\n[Connection closed by AberMUD IV server.]\n');
        }
      } else if (msg.type === 'error') {
        setConnStatus(false, msg.message || 'Game server unreachable');
        appendSystem(`\n[Bridge Error] ${msg.message}\n`, true);
      }
    } catch {
      appendAnsi(String(ev.data));
    }
  });

  ws.addEventListener('close', () => {
    if (state.ws !== ws) return;
    setConnStatus(false, 'Disconnected from game server');
    setInGameMode(false);
  });
}

function setConnStatus(isUp, detail = '') {
  state.connected = Boolean(isUp);
  el.connBadge.className = `conn-badge ${state.connected ? 'online' : 'offline'}`;
  el.connText.textContent = state.connected ? 'UP' : 'DOWN';
  if (detail) el.connBadge.title = detail;
}

function sendCommand(text, { recordHistory = true, skipExaminePopup = false } = {}) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    appendSystem('[Not connected — click Reconnect.]\n', true);
    return;
  }
  const trimmed = text.trim();
  const moveDir = DIR_ALIASES[trimmed.toLowerCase()];
  if (moveDir) state.lastMoveDir = moveDir;
  if (!skipExaminePopup) state.examineCapture = null;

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
  if (!skipExaminePopup) maybeTriggerExaminePopup(trimmed);
  maybeTriggerUsersPopup(trimmed);
  maybeRecordOutgoingTell(trimmed);
  el.cmdInput.focus();
}

/* ---------------- Explored Per-Zone Game Map (Visited Rooms Only) ---------------- */

const MAP_DIR_VECTORS = {
  north: [0, -1],
  south: [0, 1],
  east: [1, 0],
  west: [-1, 0],
  up: [1, -1],
  down: [-1, 1],
};

function getVisitedRoomsByZone() {
  const byZone = new Map();
  if (!state.world) return byZone;
  for (const r of state.world.rooms) {
    if (!state.visitedKeys.has(r.key.toLowerCase())) continue;
    if (!byZone.has(r.zone)) byZone.set(r.zone, []);
    byZone.get(r.zone).push(r);
  }
  return byZone;
}

function refreshZoneMapSelect() {
  const byZone = getVisitedRoomsByZone();
  const zones = [...byZone.keys()].sort((a, b) => a.localeCompare(b));
  const totalVisited = state.visitedKeys.size;
  el.zoneMapSubtitle.textContent = `${totalVisited} room${totalVisited === 1 ? '' : 's'} explored across ${zones.length} zone${zones.length === 1 ? '' : 's'} — visited rooms only`;

  const prev = state.zoneMapSelectedZone;
  el.zoneMapSelect.innerHTML = '';
  for (const z of zones) {
    const opt = document.createElement('option');
    opt.value = z;
    const count = byZone.get(z).length;
    const isHere = state.currentRoom?.zone === z;
    opt.textContent = `${z} (${count} visited)${isHere ? ' • You are here' : ''}`;
    el.zoneMapSelect.appendChild(opt);
  }

  if (prev && byZone.has(prev)) {
    el.zoneMapSelect.value = prev;
  } else if (state.currentRoom && byZone.has(state.currentRoom.zone)) {
    state.zoneMapSelectedZone = state.currentRoom.zone;
    el.zoneMapSelect.value = state.currentRoom.zone;
  } else if (zones.length > 0) {
    state.zoneMapSelectedZone = zones[0];
    el.zoneMapSelect.value = zones[0];
  } else {
    state.zoneMapSelectedZone = null;
  }
}

function findFreeCell(occupied, prefX, prefY, dirX, dirY) {
  const key = (x, y) => `${x},${y}`;
  if (!occupied.has(key(prefX, prefY))) return [prefX, prefY];
  // Step further in the preferred direction first, then spiral out cleanly
  for (let step = 1; step <= 12; step++) {
    const sx = prefX + dirX * step;
    const sy = prefY + dirY * step;
    if (!occupied.has(key(sx, sy))) return [sx, sy];
  }
  for (let rad = 1; rad <= 12; rad++) {
    for (let dy = -rad; dy <= rad; dy++) {
      for (let dx = -rad; dx <= rad; dx++) {
        if (Math.abs(dx) !== rad && Math.abs(dy) !== rad) continue;
        if (!occupied.has(key(prefX + dx, prefY + dy))) {
          return [prefX + dx, prefY + dy];
        }
      }
    }
  }
  return [prefX, prefY];
}

function layoutVisitedZone(rooms) {
  const roomById = new Map(rooms.map((r) => [r.id, r]));
  const positions = new Map(); // id -> { x, y }
  const occupied = new Set();
  const key = (x, y) => `${x},${y}`;

  // Order seeds with currentRoom first so the map anchors around where you are
  const seeds = [...rooms].sort((a, b) => {
    if (state.currentRoom?.id === a.id) return -1;
    if (state.currentRoom?.id === b.id) return 1;
    return a.zoneIndex - b.zoneIndex;
  });

  let islandOffsetX = 0;

  for (const seed of seeds) {
    if (positions.has(seed.id)) continue;

    // BFS connected component of visited rooms inside this zone
    const compPos = new Map();
    const compOcc = new Set();
    compPos.set(seed.id, { x: 0, y: 0 });
    compOcc.add(key(0, 0));

    const queue = [seed];
    while (queue.length > 0) {
      const cur = queue.shift();
      const pos = compPos.get(cur.id);
      for (const [dir, target] of Object.entries(cur.exits || {})) {
        if (target >= 0) continue;
        const next = roomById.get(target);
        if (!next || compPos.has(next.id)) continue;
        const [dx, dy] = MAP_DIR_VECTORS[dir] || [1, 0];
        const [nx, ny] = findFreeCell(compOcc, pos.x + dx, pos.y + dy, dx, dy);
        compPos.set(next.id, { x: nx, y: ny });
        compOcc.add(key(nx, ny));
        queue.push(next);
      }
    }

    // Shift component into global non-overlapping band
    let minX = Infinity, maxX = -Infinity;
    for (const p of compPos.values()) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
    }
    const shiftX = islandOffsetX - minX;
    for (const [id, p] of compPos.entries()) {
      const gx = p.x + shiftX;
      const gy = p.y;
      positions.set(id, { x: gx, y: gy });
      occupied.add(key(gx, gy));
    }
    islandOffsetX += (maxX - minX + 2);
  }

  return positions;
}

function renderZoneMap(zoneName, { center = false } = {}) {
  const byZone = getVisitedRoomsByZone();
  const rooms = zoneName ? (byZone.get(zoneName) || []) : [];
  const svg = el.zoneMapSvg;
  state.zoneMapCurrentPos = null;

  if (!rooms.length) {
    svg.setAttribute('width', '600');
    svg.setAttribute('height', '220');
    svg.setAttribute('viewBox', '0 0 600 220');
    svg.innerHTML = `<text x="300" y="110" text-anchor="middle" fill="#9f927d" font-size="14" font-family="system-ui,sans-serif">Explore rooms in the world to build your map.</text>`;
    return;
  }

  const positions = layoutVisitedZone(rooms);
  let minGx = Infinity, maxGx = -Infinity, minGy = Infinity, maxGy = -Infinity;
  for (const p of positions.values()) {
    if (p.x < minGx) minGx = p.x;
    if (p.x > maxGx) maxGx = p.x;
    if (p.y < minGy) minGy = p.y;
    if (p.y > maxGy) maxGy = p.y;
  }

  const cellW = 236;
  const cellH = 120;
  const boxW = 172;
  const boxH = 58;
  const padX = 156;
  const padY = 114;

  const baseW = Math.max(760, (maxGx - minGx + 1) * cellW + padX * 2);
  const baseH = Math.max(460, (maxGy - minGy + 1) * cellH + padY * 2);

  const toPx = (gx, gy) => ({
    x: padX + (gx - minGx) * cellW + cellW / 2,
    y: padY + (gy - minGy) * cellH + cellH / 2,
  });

  const roomById = new Map(rooms.map((r) => [r.id, r]));
  let edgesMarkup = '';
  let jumpsMarkup = '';
  let nodesMarkup = '';

  const drawnPairs = new Set();

  // 1. Draw N/S/E/W/U/D edges strictly between visited rooms
  for (const r of rooms) {
    const p1 = positions.get(r.id);
    const c1 = toPx(p1.x, p1.y);

    for (const [dir, target] of Object.entries(r.exits || {})) {
      if (target >= 0) continue;
      const destInZone = roomById.get(target);

      if (destInZone) {
        const p2 = positions.get(destInZone.id);
        const c2 = toPx(p2.x, p2.y);
        const revDirs = { north: 'south', south: 'north', east: 'west', west: 'east', up: 'down', down: 'up' };
        const isTwoWay = destInZone.exits?.[revDirs[dir]] === r.id;
        const pairKey = isTwoWay
          ? `${Math.min(r.id, destInZone.id)}-${Math.max(r.id, destInZone.id)}-${dir === 'up' || dir === 'down' ? 'v' : 'h'}`
          : `${r.id}->${destInZone.id}:${dir}`;
        if (drawnPairs.has(pairKey)) continue;
        drawnPairs.add(pairKey);

        const isVert = dir === 'up' || dir === 'down';
        const stroke = isVert ? '#6ed4e5' : 'rgba(228,184,94,0.72)';
        const dash = isVert ? 'stroke-dasharray="5 4"' : '';
        const gridDist = Math.abs(p2.x - p1.x) + Math.abs(p2.y - p1.y);

        // Curve long or non-adjacent links slightly so they never cut flat through other room boxes
        const mx = (c1.x + c2.x) / 2;
        const my = (c1.y + c2.y) / 2;
        let pathD;
        let lx = mx;
        let ly = my;
        if (gridDist > 1) {
          const bend = isVert ? -36 : 38;
          const dx = c2.x - c1.x;
          const dy = c2.y - c1.y;
          const len = Math.hypot(dx, dy) || 1;
          const qx = mx - (dy / len) * bend;
          const qy = my + (dx / len) * bend;
          pathD = `M ${c1.x} ${c1.y} Q ${qx} ${qy} ${c2.x} ${c2.y}`;
          lx = (c1.x + 2 * qx + c2.x) / 4;
          ly = (c1.y + 2 * qy + c2.y) / 4;
        } else {
          pathD = `M ${c1.x} ${c1.y} L ${c2.x} ${c2.y}`;
        }

        const labelText = isTwoWay
          ? (isVert ? 'U/D' : (dir === 'north' || dir === 'south' ? 'N/S' : 'E/W'))
          : `${dir[0].toUpperCase()}→`;

        edgesMarkup += `
          <path d="${pathD}" fill="none" stroke="${stroke}" stroke-width="${isVert ? 1.8 : 2}" ${dash} />
          <g transform="translate(${lx}, ${ly})">
            <rect x="-17" y="-10" width="34" height="19" rx="4" fill="#13100c" stroke="${stroke}" stroke-width="0.9" />
            <text x="0" y="3.5" text-anchor="middle" fill="${isVert ? '#9befff' : '#f8d88a'}" font-size="9.5" font-weight="700" font-family="system-ui,sans-serif">${labelText}</text>
          </g>
        `;
      } else {
        // Cross-zone portal: ONLY show if the destination room in the other zone was ALSO visited!
        const destOther = state.roomsById.get(target);
        if (destOther && destOther.zone !== zoneName && state.visitedKeys.has(destOther.key.toLowerCase())) {
          const [dx, dy] = MAP_DIR_VECTORS[dir] || [1, 0];
          const jx = c1.x + dx * (boxW / 2 + 46);
          const jy = c1.y + dy * (boxH / 2 + 26);
          const dirLetter = dir[0].toUpperCase();
          jumpsMarkup += `
            <line x1="${c1.x}" y1="${c1.y}" x2="${jx}" y2="${jy}" stroke="rgba(110,212,229,0.55)" stroke-width="1.5" stroke-dasharray="3 3" />
            <g class="zmap-jump-pill" data-jump-zone="${escapeXml(destOther.zone)}" transform="translate(${jx}, ${jy})">
              <title>Jump to explored zone ${escapeXml(destOther.zone)} (${escapeXml(destOther.title)})</title>
              <rect x="-50" y="-13" width="100" height="26" rx="13" fill="#182026" stroke="#6ed4e5" stroke-width="1.2" />
              <text x="0" y="4" text-anchor="middle" fill="#a8e8f5" font-size="10" font-weight="700" font-family="system-ui,sans-serif">${dirLetter} → ${escapeXml(destOther.zone)}</text>
            </g>
          `;
        }
      }
    }
  }

  // 2. Draw visited room blocks
  for (const r of rooms) {
    const p = positions.get(r.id);
    const c = toPx(p.x, p.y);
    const isCurrent = state.currentRoom?.id === r.id;
    const isPeaceful = (r.lflags || []).includes('Peaceful');
    if (isCurrent) state.zoneMapCurrentPos = c;

    const fill = isCurrent ? '#3d2a10' : isPeaceful ? '#142235' : '#1b1610';
    const stroke = isCurrent ? '#f8d88a' : isPeaceful ? '#68b4ff' : 'rgba(228,184,94,0.55)';
    const sw = isCurrent ? 2.6 : 1.4;
    const titleShort = r.title.length > 20 ? r.title.slice(0, 19) + '…' : r.title;
    const exitsSummary = Object.keys(r.exits || {})
      .map((d) => d[0].toUpperCase())
      .join(' ');

    nodesMarkup += `
      <g transform="translate(${c.x - boxW / 2}, ${c.y - boxH / 2})">
        <title>${escapeXml(r.title)} (${escapeXml(r.key.toUpperCase())})${exitsSummary ? ` • Exits: ${exitsSummary}` : ''}</title>
        ${isCurrent ? `<rect x="-4" y="-4" width="${boxW + 8}" height="${boxH + 8}" rx="10" fill="none" stroke="rgba(248,216,138,0.42)" stroke-width="3" />` : ''}
        <rect x="0" y="0" width="${boxW}" height="${boxH}" rx="8" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" />
        <text x="${boxW / 2}" y="24" text-anchor="middle" fill="${isCurrent ? '#ffe7a6' : '#efe3cb'}" font-size="13" font-weight="700" font-family="Georgia,serif">${escapeXml(titleShort)}</text>
        <text x="${boxW / 2}" y="42" text-anchor="middle" fill="${isCurrent ? '#e4b85e' : '#9f927d'}" font-size="10.5" font-family="system-ui,sans-serif">${escapeXml(r.key.toUpperCase())}${exitsSummary ? `  •  ${exitsSummary}` : ''}</text>
      </g>
    `;
  }

  const zoom = state.zoneMapZoom;
  svg.setAttribute('viewBox', `0 0 ${baseW} ${baseH}`);
  svg.setAttribute('width', String(Math.round(baseW * zoom)));
  svg.setAttribute('height', String(Math.round(baseH * zoom)));
  svg.innerHTML = `${edgesMarkup}${jumpsMarkup}${nodesMarkup}`;

  svg.querySelectorAll('.zmap-jump-pill').forEach((g) => {
    g.addEventListener('click', () => {
      const targetZone = g.getAttribute('data-jump-zone');
      if (targetZone) {
        state.zoneMapSelectedZone = targetZone;
        el.zoneMapSelect.value = targetZone;
        renderZoneMap(targetZone, { center: true });
      }
    });
  });

  if (center) {
    requestAnimationFrame(() => centerZoneMap(baseW, baseH));
  }
}

function centerZoneMap(baseW, baseH) {
  const vp = el.zoneMapViewport;
  if (!vp) return;
  const zoom = state.zoneMapZoom;
  const target = state.zoneMapCurrentPos || { x: (baseW || 760) / 2, y: (baseH || 460) / 2 };
  vp.scrollLeft = Math.max(0, target.x * zoom - vp.clientWidth / 2);
  vp.scrollTop = Math.max(0, target.y * zoom - vp.clientHeight / 2);
}

function openZoneMap() {
  if (!state.world) return;
  state.zoneMapSelectedZone = state.currentRoom?.zone || state.zoneMapSelectedZone;
  refreshZoneMapSelect();
  el.zoneMapModal.hidden = false;
  el.zoneMapZoomLabel.textContent = `${Math.round(state.zoneMapZoom * 100)}%`;
  renderZoneMap(state.zoneMapSelectedZone, { center: true });
}

/* ---------------- Interactive Help & WizHelp Popup Modal ---------------- */

const HELP_ALIAS_MAP = {
  N: 'NORTH',
  E: 'EAST',
  S: 'SOUTH',
  W: 'WEST',
  U: 'UP',
  D: 'DOWN',
  INVEN: 'INVENTORY',
  UNLIGHT: 'EXTINGUISH',
  MAXUSER: 'MAXUSERS',
};

const HELP_FALLBACKS = {
  N: { syntax: 'N (NORTH)', desc: 'Move north to the adjacent room.', example: 'north', prefill: 'north' },
  E: { syntax: 'E (EAST)', desc: 'Move east to the adjacent room.', example: 'east', prefill: 'east' },
  S: { syntax: 'S (SOUTH)', desc: 'Move south to the adjacent room.', example: 'south', prefill: 'south' },
  W: { syntax: 'W (WEST)', desc: 'Move west to the adjacent room.', example: 'west', prefill: 'west' },
  U: { syntax: 'U (UP)', desc: 'Climb or move upward.', example: 'up', prefill: 'up' },
  D: { syntax: 'D (DOWN)', desc: 'Descend or move downward.', example: 'down', prefill: 'down' },
  GO: { example: 'go window', prefill: 'go ' },
  JUMP: { example: 'jump', prefill: 'jump' },
  LOOK: { example: 'look', prefill: 'look' },
  EXITS: { example: 'exits', prefill: 'exits' },
  SIT: { example: 'sit', prefill: 'sit' },
  STAND: { example: 'stand', prefill: 'stand' },
  MSG: { syntax: 'MSG [player]', desc: 'Read your in-game mail messages, or compose a message to another player.', example: 'msg', prefill: 'msg' },
  SAY: { example: 'say Hello everyone!', prefill: 'say ' },
  SHOUT: { example: 'shout Anyone near the village?', prefill: 'shout ' },
  TELL: { example: 'tell seamas Meet me at the temple', prefill: 'tell ' },
  WISH: { example: 'wish Help, I am stuck in the pit!', prefill: 'wish ' },
  CONVERSE: { example: 'converse', prefill: 'converse' },
  GET: { example: 'get umbrella', prefill: 'get ' },
  DROP: { example: 'drop umbrella', prefill: 'drop ' },
  WEAR: { example: 'wear shield', prefill: 'wear ' },
  REMOVE: { example: 'remove shield', prefill: 'remove ' },
  GIVE: { example: 'give umbrella to seamas', prefill: 'give ' },
  STEAL: { example: 'steal coins from seamas', prefill: 'steal ' },
  INVEN: { syntax: 'INVEN (INVENTORY)', desc: 'List every item you are currently carrying, wielding, or wearing.', example: 'inven', prefill: 'inven' },
  PUT: { example: 'put coins in bag', prefill: 'put ' },
  EXAMINE: { example: 'examine umbrella', prefill: 'examine ' },
  LIGHT: { example: 'light torch', prefill: 'light ' },
  UNLIGHT: { syntax: 'UNLIGHT <item>', desc: 'Extinguish a burning light source such as a torch or candle.', example: 'unlight torch', prefill: 'unlight ' },
  PLAY: { example: 'play pipes', prefill: 'play ' },
  PUSH: { example: 'push shelf', prefill: 'push ' },
  TURN: { example: 'turn wheel', prefill: 'turn ' },
  OPEN: { example: 'open door', prefill: 'open ' },
  CLOSE: { example: 'close door', prefill: 'close ' },
  LOCK: { example: 'lock door', prefill: 'lock ' },
  UNLOCK: { example: 'unlock door', prefill: 'unlock ' },
  EAT: { example: 'eat loaf', prefill: 'eat ' },
  EMPTY: { example: 'empty bag', prefill: 'empty ' },
  ACTIONS: { example: 'actions', prefill: 'actions' },
  COUPLES: { syntax: 'COUPLES', desc: 'Display the list of married couples in AberMUD IV.', example: 'couples', prefill: 'couples' },
  CREDITS: { example: 'credits', prefill: 'credits' },
  HELP: { example: 'help fireball', prefill: 'help ' },
  INFO: { example: 'info', prefill: 'info' },
  LEVELS: { example: 'levels', prefill: 'levels' },
  MAXUSER: { syntax: 'MAXUSER', desc: 'Show the maximum number of simultaneous players allowed on the server.', example: 'maxusers', prefill: 'maxusers' },
  MUDLIST: { syntax: 'MUDLIST', desc: 'Display the classic AberMUD directory list.', example: 'mudlist', prefill: 'mudlist' },
  NEWS: { example: 'news', prefill: 'news' },
  PN: { example: 'pn', prefill: 'pn' },
  USERS: { example: 'users', prefill: 'users' },
  VALUE: { example: 'value umbrella', prefill: 'value ' },
  VERSION: { example: 'version', prefill: 'version' },
  WHO: { example: 'who', prefill: 'who' },
  WIZLIST: { syntax: 'WIZLIST', desc: 'List the Wizards, Arch-Wizards, and Gods of the realm.', example: 'wizlist', prefill: 'wizlist' },
  FLEE: { example: 'flee north', prefill: 'flee ' },
  KILL: { example: 'kill yeti', prefill: 'kill ' },
  WIELD: { example: 'wield umbrella', prefill: 'wield ' },
  '!': { example: '!', prefill: '!' },
  BECOME: { example: 'become <name>', prefill: 'become ' },
  BUG: { example: 'bug Door in village8 stays locked', prefill: 'bug ' },
  COLOR: { example: 'color', prefill: 'color' },
  QUIT: { example: 'quit', prefill: 'quit' },
  PROMPT: { syntax: 'PROMPT <text>', desc: 'Change your personal command prompt string.', example: 'prompt > ', prefill: 'prompt ' },
  SAVE: { example: 'save', prefill: 'save' },
  SCORE: { example: 'score', prefill: 'score' },
  SYSTAT: { example: 'systat', prefill: 'systat' },
  TIME: { example: 'time', prefill: 'time' },
  TYPO: { example: 'typo Missing comma in village1', prefill: 'typo ' },
  UPDATE: { example: 'update', prefill: 'update' },
  // Wizard Commands
  ALIAS: { example: 'alias yeti', prefill: 'alias ' },
  CHANGE: { example: 'change strength merlin 100', prefill: 'change ' },
  EMOTE: { example: 'emote conjures a ring of golden sparks.', prefill: 'emote ' },
  EMOTETO: { example: 'emoteto seamas nods solemnly.', prefill: 'emoteto ' },
  EXORCISE: { example: 'exorcise <player>', prefill: 'exorcise ' },
  IN: { example: 'in start1 look', prefill: 'in ' },
  NOSHOUT: { example: 'noshout <player>', prefill: 'noshout ' },
  QUIET: { example: 'quiet', prefill: 'quiet' },
  RESET: { example: 'reset', prefill: 'reset' },
  RESURRECT: { example: 'resurrect umbrella', prefill: 'resurrect ' },
  SET: { example: 'set door 0', prefill: 'set ' },
  SNOOP: { example: 'snoop <player>', prefill: 'snoop ' },
  STOP: { example: 'stop', prefill: 'stop' },
  TRACE: { example: 'trace yeti', prefill: 'trace ' },
  PEACE: { example: 'peace', prefill: 'peace' },
  WIZLOCK: { example: 'wizlock', prefill: 'wizlock' },
  WIZUNLOCK: { example: 'wizunlock', prefill: 'wizunlock' },
  ZAP: { example: 'zap yeti', prefill: 'zap ' },
  SETIN: { example: 'setin strides into the room in a shimmer of light.', prefill: 'setin ' },
  SETOUT: { example: 'setout vanishes %s in a trail of embers.', prefill: 'setout ' },
  SETPROMPT: { example: 'setprompt Wiz> ', prefill: 'setprompt ' },
  SETMIN: { example: 'setmin steps out of a swirling portal.', prefill: 'setmin ' },
  SETMOUT: { example: 'setmout dissolves into a cloud of mist.', prefill: 'setmout ' },
  REVIEW: { example: 'review', prefill: 'review' },
  SETVIN: { example: 'setvin fades gently into view.', prefill: 'setvin ' },
  SETVOUT: { example: 'setvout shimmers and disappears.', prefill: 'setvout ' },
  LFLAGS: { example: 'lflags', prefill: 'lflags' },
  LOCATIONS: { example: 'locations village', prefill: 'locations ' },
  MOBILES: { example: 'mobiles village', prefill: 'mobiles ' },
  MWHO: { example: 'mwho', prefill: 'mwho' },
  OBJECTS: { syntax: 'OBJECTS [zone]', desc: 'List objects in the specified zone (or all zones) with their IDs and locations.', example: 'objects start', prefill: 'objects ' },
  PRIVS: { example: 'privs', prefill: 'privs' },
  TREASURES: { syntax: 'TREASURES', desc: 'List all remaining un-pitted treasure objects in the world and where they are located.', example: 'treasures', prefill: 'treasures' },
  SHOW: { example: 'show umbrella', prefill: 'show ' },
  STATS: { example: 'stats yeti', prefill: 'stats ' },
  ZONES: { example: 'zones', prefill: 'zones' },
  WIZ: { example: 'wiz Hello fellow wizards!', prefill: 'wiz ' },
  BANG: { example: 'bang', prefill: 'bang' },
  BLIND: { syntax: 'BLIND <target>', desc: 'Cast a blinding spell on a player (reflects back on caster if fumbled by mortals).', example: 'blind <player>', prefill: 'blind ' },
  CRIPPLE: { syntax: 'CRIPPLE <target>', desc: 'Cast a crippling spell preventing a player from moving (reflects if fumbled by mortals).', example: 'cripple <player>', prefill: 'cripple ' },
  CURE: { example: 'cure <player>', prefill: 'cure ' },
  DEAFEN: { syntax: 'DEAFEN <target>', desc: 'Cast a deafening spell on a player so they cannot hear speech (reflects if fumbled).', example: 'deafen <player>', prefill: 'deafen ' },
  FIREBALL: { syntax: 'FIREBALL <target>', desc: 'Hurl a blazing fireball at an opponent in your room (2× level dmg, boosted to 3× with Sulphur, 6× vs Yeti/Guardian).', example: 'fireball yeti', prefill: 'fireball ' },
  FROST: { syntax: 'FROST <target>', desc: 'Blast an opponent in your room with freezing frost (2× level dmg, boosted to 3× with Wintergreen, 6× vs Flame/Efreet/Lavaman).', example: 'frost flame', prefill: 'frost ' },
  GOTO: { example: 'goto start1', prefill: 'goto ' },
  HEAL: { example: 'heal <player>', prefill: 'heal ' },
  INVIS: { example: 'invis', prefill: 'invis' },
  MISSILE: { syntax: 'MISSILE <target>', desc: 'Launch a magic missile at an opponent in your room (2× level damage).', example: 'missile yeti', prefill: 'missile ' },
  MUTE: { syntax: 'MUTE <target>', desc: 'Silence a player so they cannot speak (reflects back on caster if fumbled).', example: 'mute <player>', prefill: 'mute ' },
  POSE: { example: 'pose 1', prefill: 'pose ' },
  SHOCK: { syntax: 'SHOCK <target>', desc: 'Strike an opponent in your room with an electric shock (2× level dmg, boosted to 3× with Lodestone).', example: 'shock yeti', prefill: 'shock ' },
  SUMMON: { example: 'summon yeti', prefill: 'summon ' },
  TRANS: { syntax: 'TRANS <player|mob>', desc: 'Transport a player or mobile directly to your current room (Necromancer / Wizard+).', example: 'trans seamas', prefill: 'trans ' },
  VIS: { example: 'vis', prefill: 'vis' },
  WHERE: { syntax: 'WHERE <object|mob|player>', desc: 'Locate any object, mobile, or player across the entire world.', example: 'where umbrella', prefill: 'where ' },
  SUN: { example: 'sun', prefill: 'sun' },
  RAIN: { example: 'rain', prefill: 'rain' },
  STORM: { example: 'storm', prefill: 'storm' },
  SNOW: { example: 'snow', prefill: 'snow' },
  HAIL: { example: 'hail', prefill: 'hail' },
  BLIZZARD: { example: 'blizzard', prefill: 'blizzard' },
  // Arch-Wizard & God Commands
  AWIZ: { example: 'awiz Server check complete.', prefill: 'awiz ' },
  AWIZLOCK: { example: 'awizlock', prefill: 'awizlock' },
  AWIZUNLOCK: { example: 'awizunlock', prefill: 'awizunlock' },
  CRASH: { example: 'crash', prefill: 'crash' },
  ECHO: { example: 'echo A distant bell tolls across the valley.', prefill: 'echo ' },
  ECHOALL: { example: 'echoall The skies shimmer with arcane light.', prefill: 'echoall ' },
  ECHOTO: { example: 'echoto <player> A gentle breeze whispers past.', prefill: 'echoto ' },
  PFLAGS: { example: 'pflags <player> 12 1', prefill: 'pflags ' },
  RAW: { example: 'raw Server restart in 5 minutes.', prefill: 'raw ' },
  SPAWN: { example: 'spawn', prefill: 'spawn' },
  'CHANGE TITLE': { example: 'change title merlin %s the Wise', prefill: 'change title ' },
  'CHANGE PASSWD': { example: 'change passwd <player>', prefill: 'change passwd ' },
  MAXUSERS: { example: 'maxusers 32', prefill: 'maxusers ' },
  SHUTDOWN: { example: 'shutdown Scheduled maintenance', prefill: 'shutdown ' },
};

async function loadHelpData() {
  if (state.helpData) return state.helpData;
  const res = await fetch('/api/help', { cache: 'no-store' });
  if (!res.ok) throw new Error('Failed to load /api/help');
  state.helpData = await res.json();
  return state.helpData;
}

function resolveHelpCommandInfo(rawCmd) {
  const key = String(rawCmd || '').trim().toUpperCase();
  const entries = state.helpData?.entries || {};
  const aliasKey = HELP_ALIAS_MAP[key] || key;
  const official = entries[key] || entries[aliasKey] || null;
  const fb = HELP_FALLBACKS[key] || {};

  const syntax = fb.syntax || official?.syntax || key;
  const desc = official?.description || fb.desc || `Run the ${key.toLowerCase()} command in AberMUD IV.`;
  const hasArgs = /[\[<]/.test(syntax) || (fb.prefill && fb.prefill.endsWith(' '));
  const defaultBase = key.toLowerCase();
  const prefill = fb.prefill !== undefined ? fb.prefill : (hasArgs ? `${defaultBase} ` : defaultBase);
  const example = fb.example || prefill.trim();
  return { key, syntax, desc, example, prefill };
}

function showHelpGridView() {
  if (el.helpCommandView) el.helpCommandView.hidden = true;
  if (el.helpGridView) el.helpGridView.hidden = false;
  if (el.helpModalSubtitle) {
    el.helpModalSubtitle.textContent = 'Click any command to see usage, an example, and run it';
  }
}

function renderHelpCommandDesc(cmdKey, desc) {
  if (!el.helpCmdDesc) return;
  el.helpCmdDesc.classList.remove('is-pre-tabular', 'has-table');

  if (cmdKey === 'PFLAGS' || cmdKey === 'PRIVS') {
    const lines = String(desc || '').split(/\r?\n/);
    const introLines = [];
    const flags = [];
    for (const line of lines) {
      // Match one or two "<num>\t<label>" columns on each line
      const pairMatches = [...line.matchAll(/(?:^|\t+)(\d{1,2})\t+([^\t]+)/g)];
      if (pairMatches.length > 0 && /^\s*\d{1,2}\t/.test(line)) {
        for (const pm of pairMatches) {
          flags.push({ num: Number(pm[1]), label: pm[2].trim() });
        }
      } else if (flags.length === 0) {
        introLines.push(line);
      }
    }

    if (flags.length > 0) {
      flags.sort((a, b) => a.num - b.num);
      const half = Math.ceil(flags.length / 2);
      const left = flags.slice(0, half);
      const right = flags.slice(half);
      const introText = introLines.join('\n').trim();

      let rowsHtml = '';
      for (let i = 0; i < half; i++) {
        const l = left[i];
        const r = right[i];
        rowsHtml += `
          <tr>
            <td class="flag-num flag-clickable" data-flag-num="${l.num}" title="Click to insert flag ${l.num}">${l.num}</td>
            <td class="flag-label flag-clickable" data-flag-num="${l.num}" title="Click to insert flag ${l.num}">${escapeXml(l.label)}</td>
            ${r
              ? `<td class="flag-num flag-sep flag-clickable" data-flag-num="${r.num}" title="Click to insert flag ${r.num}">${r.num}</td>
                 <td class="flag-label flag-clickable" data-flag-num="${r.num}" title="Click to insert flag ${r.num}">${escapeXml(r.label)}</td>`
              : `<td class="flag-num flag-sep"></td><td class="flag-label"></td>`}
          </tr>
        `;
      }

      el.helpCmdDesc.classList.add('has-table');
      el.helpCmdDesc.innerHTML = `
        ${introText ? `<p class="help-desc-intro">${escapeXml(introText)}</p>` : ''}
        <table class="help-flag-table" aria-label="PFLAGS reference table">
          <thead>
            <tr>
              <th>#</th>
              <th>Privilege</th>
              <th class="flag-sep">#</th>
              <th>Privilege</th>
            </tr>
          </thead>
          <tbody>${rowsHtml}</tbody>
        </table>
      `;

      el.helpCmdDesc.querySelectorAll('[data-flag-num]').forEach((cell) => {
        cell.addEventListener('click', () => {
          const num = cell.getAttribute('data-flag-num');
          if (!el.helpCmdInput || !num) return;
          const cur = el.helpCmdInput.value.trim();
          const parts = cur.split(/\s+/);
          const verb = parts[0] || cmdKey.toLowerCase();
          const player = parts[1] && !/^\d+$/.test(parts[1]) ? parts[1] : '<player>';
          const val = parts[3] === '0' ? '0' : '1';
          el.helpCmdInput.value = `${verb} ${player} ${num} ${val}`;
          el.helpCmdInput.focus();
        });
      });
      return;
    }
  }

  if (/\t/.test(desc)) {
    el.helpCmdDesc.classList.add('is-pre-tabular');
  }
  el.helpCmdDesc.textContent = desc;
}

function showHelpCommandView(rawCmd) {
  const info = resolveHelpCommandInfo(rawCmd);
  if (el.helpCmdName) el.helpCmdName.textContent = info.key;
  if (el.helpCmdSyntax) el.helpCmdSyntax.textContent = info.syntax;
  renderHelpCommandDesc(info.key, info.desc);
  if (el.helpCmdExample) {
    el.helpCmdExample.textContent = info.example;
    el.helpCmdExample.dataset.example = info.example;
  }
  if (el.helpModalSubtitle) {
    el.helpModalSubtitle.textContent = `Complete the ${info.key} command below, or cancel`;
  }
  if (el.helpGridView) el.helpGridView.hidden = true;
  if (el.helpCommandView) el.helpCommandView.hidden = false;
  if (el.helpCmdInput) {
    el.helpCmdInput.value = info.prefill;
    el.helpCmdInput.focus();
    const len = el.helpCmdInput.value.length;
    el.helpCmdInput.setSelectionRange(len, len);
  }
}

function renderHelpGrid() {
  if (!el.helpGridBody || !state.helpData) return;
  const mode = state.helpMode === 'wizhelp' && isWizard() ? 'wizhelp' : 'help';
  const query = (el.helpFilterInput?.value || '').trim().toLowerCase();
  const data = state.helpData;
  const grid = mode === 'wizhelp' ? data.help2 : data.help1;

  if (el.helpModalTitle) {
    el.helpModalTitle.textContent = mode === 'wizhelp'
      ? (grid.title || 'Wizard Commands')
      : (grid.title || 'General User Commands');
  }
  if (el.helpModeTabs) {
    el.helpModeTabs.hidden = !isWizard();
  }
  if (el.tabHelpGeneral) el.tabHelpGeneral.classList.toggle('is-active', mode === 'help');
  if (el.tabHelpWiz) el.tabHelpWiz.classList.toggle('is-active', mode === 'wizhelp');

  el.helpGridBody.innerHTML = '';

  const matchCmd = (cmd) => {
    if (!query) return true;
    const info = resolveHelpCommandInfo(cmd);
    return (
      cmd.toLowerCase().includes(query) ||
      info.syntax.toLowerCase().includes(query) ||
      info.desc.toLowerCase().includes(query)
    );
  };

  let totalShown = 0;

  for (const row of grid.rows || []) {
    const leftCmds = (row.left?.commands || []).filter(matchCmd);
    const rightCmds = (row.right?.commands || []).filter(matchCmd);
    if (!leftCmds.length && !rightCmds.length) continue;

    const pairEl = document.createElement('div');
    pairEl.className = 'help-pair-row';

    for (const [col, cmds] of [[row.left, leftCmds], [row.right, rightCmds]]) {
      const colEl = document.createElement('div');
      colEl.className = 'help-col';
      const head = document.createElement('div');
      head.className = 'help-col-heading' + (/kill mortals/i.test(col.heading) ? ' is-warn' : '');
      head.textContent = col.heading || '';
      colEl.appendChild(head);

      const cmdGrid = document.createElement('div');
      cmdGrid.className = 'help-cmd-grid';
      for (const cmd of cmds) {
        totalShown++;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'help-cmd-btn';
        btn.textContent = cmd;
        btn.addEventListener('click', () => showHelpCommandView(cmd));
        cmdGrid.appendChild(btn);
      }
      colEl.appendChild(cmdGrid);
      pairEl.appendChild(colEl);
    }

    el.helpGridBody.appendChild(pairEl);
  }

  // Append Arch-Wizard & God tables inside WizHelp when player rank qualifies
  if (mode === 'wizhelp' && isArchWizard() && data.help3?.items?.length) {
    const awItems = data.help3.items.filter((it) => matchCmd(it.cmd));
    if (awItems.length) {
      const block = document.createElement('div');
      block.className = 'help-tier-block';
      block.innerHTML = `<div class="help-col-heading">${escapeXml(data.help3.title || 'Arch-Wizard Commands')}</div>`;
      const list = document.createElement('div');
      list.className = 'help-tier-list';
      for (const it of awItems) {
        totalShown++;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'help-tier-btn';
        b.innerHTML = `<strong>${escapeXml(it.syntax)}</strong><span>${escapeXml(it.description)}</span>`;
        b.addEventListener('click', () => showHelpCommandView(it.cmd));
        list.appendChild(b);
      }
      block.appendChild(list);
      el.helpGridBody.appendChild(block);
    }
  }

  if (mode === 'wizhelp' && isGod() && data.help4?.items?.length) {
    const godItems = data.help4.items.filter((it) => matchCmd(it.cmd));
    if (godItems.length) {
      const block = document.createElement('div');
      block.className = 'help-tier-block';
      block.innerHTML = `<div class="help-col-heading is-warn">${escapeXml(data.help4.title || 'God Commands')}</div>`;
      const list = document.createElement('div');
      list.className = 'help-tier-list';
      for (const it of godItems) {
        totalShown++;
        const b = document.createElement('button');
        b.type = 'button';
        b.className = 'help-tier-btn';
        b.innerHTML = `<strong>${escapeXml(it.syntax)}</strong><span>${escapeXml(it.description)}</span>`;
        b.addEventListener('click', () => showHelpCommandView(it.cmd));
        list.appendChild(b);
      }
      block.appendChild(list);
      el.helpGridBody.appendChild(block);
    }
  }

  if (totalShown === 0) {
    el.helpGridBody.innerHTML = '<div class="users-popout-empty">No matching commands found.</div>';
  }
}

async function openHelpModal(mode = 'help') {
  if (!el.helpModal || !state.inGame) return;
  closeUsersPopout();
  closeMessagesPopout();
  hidePopover();
  state.helpMode = mode === 'wizhelp' && isWizard() ? 'wizhelp' : 'help';
  if (el.helpFilterInput) el.helpFilterInput.value = '';
  showHelpGridView();
  el.helpModal.hidden = false;
  try {
    await loadHelpData();
    renderHelpGrid();
    el.helpFilterInput?.focus();
  } catch (err) {
    if (el.helpGridBody) {
      el.helpGridBody.innerHTML = `<div class="users-popout-empty">Unable to load help commands (${escapeXml(err.message)}).</div>`;
    }
  }
}

function closeHelpModal() {
  if (!el.helpModal) return;
  el.helpModal.hidden = true;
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
  const exits = Object.entries(getActiveExits(state.currentRoom));
  const openExit = exits.find(([, target]) => target < 0) || exits[0];
  sendCommand(openExit ? `flee ${openExit[0]}` : 'flee');
});
el.btnReconnect.addEventListener('click', () => {
  loadWorld({ silent: true }).finally(connect);
});
window.addEventListener('focus', () => {
  loadWorld({ silent: true });
});
el.btnClearLog.addEventListener('click', () => { el.terminalContent.innerHTML = ''; });

// Ambient Audio Controls
if (el.btnAudioToggle) {
  el.btnAudioToggle.addEventListener('click', () => {
    ambientAudio.toggle();
    updateAudioUi();
    syncAudioMix();
  });
}
if (el.audioVolume) {
  el.audioVolume.addEventListener('input', () => {
    ambientAudio.setVolume(Number(el.audioVolume.value) / 100);
  });
}
updateAudioUi();

// Archwizard+ Visual Weather-Mask Preview Controls & Shortcut (Ctrl+Shift+M / Alt+M)
if (el.btnMaskDebug) {
  el.btnMaskDebug.addEventListener('click', () => {
    if (!state.inGame || !isArchWizard()) return;
    toggleMaskDebug();
  });
}
if (el.btnCloseMaskDebug) {
  el.btnCloseMaskDebug.addEventListener('click', () => toggleMaskDebug(false));
}
if (el.chkMaskGrid) {
  el.chkMaskGrid.addEventListener('change', drawMaskDebugGrid);
}
if (el.maskWxGroup) {
  el.maskWxGroup.querySelectorAll('.mask-wx-btn').forEach((btn) => {
    btn.addEventListener('click', () => setMaskWeatherOverride(btn.dataset.wx));
  });
}
if (el.sceneFrame) {
  el.sceneFrame.addEventListener('mousemove', (ev) => {
    if (!state.maskDebugOpen || !el.maskDebugCursor) return;
    const frameRect = el.sceneFrame.getBoundingClientRect();
    const mx = ev.clientX - frameRect.left;
    const my = ev.clientY - frameRect.top;
    const imgEl = state.activeImgSlot === 'A' ? el.sceneImgA : el.sceneImgB;
    const cover = getSceneCoverRect(el.sceneFrame, imgEl);
    const ix = ((mx - cover.drawX) / cover.drawW) * 100;
    const iy = ((my - cover.drawY) / cover.drawH) * 100;
    if (ix >= 0 && ix <= 100 && iy >= 0 && iy <= 100) {
      el.maskDebugCursor.hidden = false;
      el.maskDebugCursor.textContent = `x:${ix.toFixed(1)}% y:${iy.toFixed(1)}%`;
    } else {
      el.maskDebugCursor.hidden = true;
    }
  });
  el.sceneFrame.addEventListener('mouseleave', () => {
    if (el.maskDebugCursor) el.maskDebugCursor.hidden = true;
  });
}
window.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape') {
    if (el.helpModal && !el.helpModal.hidden) {
      if (el.helpCommandView && !el.helpCommandView.hidden) {
        showHelpGridView();
        el.helpFilterInput?.focus();
      } else {
        closeHelpModal();
        el.cmdInput.focus();
      }
      return;
    }
    if (el.messagesPopout && !el.messagesPopout.hidden) {
      closeMessagesPopout();
      el.cmdInput.focus();
      return;
    }
    if (el.usersPopout && !el.usersPopout.hidden) {
      closeUsersPopout();
      el.cmdInput.focus();
      return;
    }
    if (!el.zoneMapModal.hidden) {
      el.zoneMapModal.hidden = true;
      el.cmdInput.focus();
      return;
    }
    if (!el.entityPopover.hidden) {
      hidePopover();
      el.cmdInput.focus();
      return;
    }
  }
  if (!state.inGame || !isArchWizard()) return;
  const isCtrlShiftM = (ev.ctrlKey || ev.metaKey) && ev.shiftKey && ev.key.toLowerCase() === 'm';
  const isAltM = ev.altKey && !ev.ctrlKey && !ev.metaKey && ev.key.toLowerCase() === 'm';
  if (isCtrlShiftM || isAltM) {
    ev.preventDefault();
    toggleMaskDebug();
  }
});

if (el.btnActiveUsers) {
  el.btnActiveUsers.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (el.usersPopout && !el.usersPopout.hidden && !state.usersPopoutFilter) {
      closeUsersPopout();
    } else {
      openUsersPopout('');
    }
  });
}
if (el.btnCloseUsersPopout) {
  el.btnCloseUsersPopout.addEventListener('click', (ev) => {
    ev.stopPropagation();
    closeUsersPopout();
    el.cmdInput.focus();
  });
}
if (el.usersPopout) {
  el.usersPopout.addEventListener('click', (ev) => ev.stopPropagation());
}
if (el.btnMessages) {
  el.btnMessages.addEventListener('click', (ev) => {
    ev.stopPropagation();
    if (el.messagesPopout && !el.messagesPopout.hidden) {
      closeMessagesPopout();
    } else {
      openMessagesPopout();
    }
  });
}
if (el.btnCloseMessagesPopout) {
  el.btnCloseMessagesPopout.addEventListener('click', (ev) => {
    ev.stopPropagation();
    closeMessagesPopout();
    el.cmdInput.focus();
  });
}
if (el.btnClearMessages) {
  el.btnClearMessages.addEventListener('click', (ev) => {
    ev.stopPropagation();
    state.messages = [];
    renderMessagesBadge();
    renderMessagesPopoutList();
  });
}
if (el.messagesPopout) {
  el.messagesPopout.addEventListener('click', (ev) => ev.stopPropagation());
}

el.entityPopover.addEventListener('click', (ev) => ev.stopPropagation());
document.addEventListener('click', () => {
  hidePopover();
  closeUsersPopout();
  closeMessagesPopout();
});

if (el.btnHelp) {
  el.btnHelp.addEventListener('click', () => openHelpModal('help'));
}
if (el.btnWizHelp) {
  el.btnWizHelp.addEventListener('click', () => openHelpModal('wizhelp'));
}
if (el.tabHelpGeneral) {
  el.tabHelpGeneral.addEventListener('click', () => {
    state.helpMode = 'help';
    showHelpGridView();
    renderHelpGrid();
  });
}
if (el.tabHelpWiz) {
  el.tabHelpWiz.addEventListener('click', () => {
    if (!isWizard()) return;
    state.helpMode = 'wizhelp';
    showHelpGridView();
    renderHelpGrid();
  });
}
if (el.btnCloseHelpModal) {
  el.btnCloseHelpModal.addEventListener('click', () => {
    closeHelpModal();
    el.cmdInput.focus();
  });
}
if (el.helpModal) {
  el.helpModal.addEventListener('click', (ev) => {
    if (ev.target === el.helpModal) {
      closeHelpModal();
      el.cmdInput.focus();
    }
  });
}
if (el.helpFilterInput) {
  el.helpFilterInput.addEventListener('input', () => renderHelpGrid());
}
if (el.btnHelpBack) {
  el.btnHelpBack.addEventListener('click', () => {
    showHelpGridView();
    el.helpFilterInput?.focus();
  });
}
if (el.btnHelpCancel) {
  el.btnHelpCancel.addEventListener('click', () => {
    closeHelpModal();
    el.cmdInput.focus();
  });
}
if (el.helpCmdExample) {
  el.helpCmdExample.addEventListener('click', () => {
    const ex = el.helpCmdExample.dataset.example || '';
    if (el.helpCmdInput && ex) {
      el.helpCmdInput.value = ex;
      el.helpCmdInput.focus();
    }
  });
}
if (el.helpCmdForm) {
  el.helpCmdForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const cmd = (el.helpCmdInput?.value || '').trim();
    if (!cmd) return;
    closeHelpModal();
    sendCommand(cmd);
  });
}

el.btnZoneMap.addEventListener('click', openZoneMap);
el.btnCloseZoneMap.addEventListener('click', () => { el.zoneMapModal.hidden = true; });
el.zoneMapModal.addEventListener('click', (ev) => {
  if (ev.target === el.zoneMapModal) el.zoneMapModal.hidden = true;
});
el.zoneMapSelect.addEventListener('change', () => {
  state.zoneMapSelectedZone = el.zoneMapSelect.value;
  renderZoneMap(state.zoneMapSelectedZone, { center: true });
});
el.btnMapZoomOut.addEventListener('click', () => {
  state.zoneMapZoom = Math.max(0.6, Number((state.zoneMapZoom - 0.15).toFixed(2)));
  el.zoneMapZoomLabel.textContent = `${Math.round(state.zoneMapZoom * 100)}%`;
  renderZoneMap(state.zoneMapSelectedZone);
});
el.btnMapZoomIn.addEventListener('click', () => {
  state.zoneMapZoom = Math.min(1.6, Number((state.zoneMapZoom + 0.15).toFixed(2)));
  el.zoneMapZoomLabel.textContent = `${Math.round(state.zoneMapZoom * 100)}%`;
  renderZoneMap(state.zoneMapSelectedZone);
});
el.btnMapCenter.addEventListener('click', () => {
  if (state.currentRoom && state.visitedKeys.has(state.currentRoom.key.toLowerCase())) {
    state.zoneMapSelectedZone = state.currentRoom.zone;
    el.zoneMapSelect.value = state.currentRoom.zone;
    renderZoneMap(state.zoneMapSelectedZone, { center: true });
  } else {
    centerZoneMap();
  }
});

// Drag-to-pan inside scrollable Zone Map viewport
{
  let dragging = false;
  let startX = 0, startY = 0, startLeft = 0, startTop = 0;
  el.zoneMapViewport.addEventListener('mousedown', (ev) => {
    if (ev.target.closest('.zmap-jump-pill')) return;
    dragging = true;
    startX = ev.clientX;
    startY = ev.clientY;
    startLeft = el.zoneMapViewport.scrollLeft;
    startTop = el.zoneMapViewport.scrollTop;
    el.zoneMapViewport.classList.add('dragging');
  });
  window.addEventListener('mousemove', (ev) => {
    if (!dragging) return;
    el.zoneMapViewport.scrollLeft = startLeft - (ev.clientX - startX);
    el.zoneMapViewport.scrollTop = startTop - (ev.clientY - startY);
  });
  window.addEventListener('mouseup', () => {
    if (!dragging) return;
    dragging = false;
    el.zoneMapViewport.classList.remove('dragging');
  });
}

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

/* ---------------- Global Suggestions to the Gods ---------------- */

let suggFeedbackTimer = null;

function showSuggestionsFeedback(message, isError = false) {
  if (!el.suggestionsFeedback) return;
  if (suggFeedbackTimer) clearTimeout(suggFeedbackTimer);
  el.suggestionsFeedback.textContent = message;
  el.suggestionsFeedback.className = 'suggestions-feedback' + (isError ? ' is-error' : ' is-ok');
  el.suggestionsFeedback.hidden = false;
  suggFeedbackTimer = setTimeout(() => {
    if (el.suggestionsFeedback) el.suggestionsFeedback.hidden = true;
  }, 4200);
}

function formatSuggestionDate(iso) {
  if (!iso) return '';
  try {
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    return d.toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch {
    return '';
  }
}

function renderSuggestionsBadge() {
  if (!el.suggestionsCount) return;
  const total = Array.isArray(state.suggestions) ? state.suggestions.length : 0;
  if (state.inGame && total > 0) {
    el.suggestionsCount.textContent = String(total);
    el.suggestionsCount.hidden = false;
  } else {
    el.suggestionsCount.hidden = true;
  }
}

function sendSuggestionWs(payload) {
  if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
    showSuggestionsFeedback('Not connected to the game server.', true);
    return false;
  }
  state.ws.send(JSON.stringify(payload));
  return true;
}

function renderSuggestionsList() {
  if (!el.suggestionsList) return;
  const items = Array.isArray(state.suggestions) ? state.suggestions : [];
  const enhCount = items.filter((it) => it.kind !== 'bug').length;
  const bugCount = items.filter((it) => it.kind === 'bug').length;

  if (el.suggTabAll) {
    el.suggTabAll.textContent = `All (${items.length})`;
    el.suggTabAll.classList.toggle('is-active', state.suggestionsFilter === 'all');
  }
  if (el.suggTabEnh) {
    el.suggTabEnh.textContent = `✨ Enhancements (${enhCount})`;
    el.suggTabEnh.classList.toggle('is-active', state.suggestionsFilter === 'enhancement');
  }
  if (el.suggTabBug) {
    el.suggTabBug.textContent = `🐞 Bugs (${bugCount})`;
    el.suggTabBug.classList.toggle('is-active', state.suggestionsFilter === 'bug');
  }

  const staff = isWizard();
  if (el.btnNewSuggestion) el.btnNewSuggestion.hidden = !state.inGame;
  if (el.suggestionsRoleHint) {
    el.suggestionsRoleHint.textContent = !state.inGame
      ? 'Log in to view or submit suggestions'
      : staff
        ? '✦ Wizard+ permissions: View, Add, Respond & Delete'
        : 'Player permissions: View & Add';
  }

  el.suggestionsList.innerHTML = '';

  if (!state.inGame) {
    el.suggestionsList.innerHTML =
      '<div class="users-popout-empty">Please log into AberMUD IV to view or submit suggestions to the Gods.</div>';
    return;
  }

  const filtered = items.filter((it) => {
    if (state.suggestionsFilter === 'bug') return it.kind === 'bug';
    if (state.suggestionsFilter === 'enhancement') return it.kind !== 'bug';
    return true;
  });

  if (!filtered.length) {
    el.suggestionsList.innerHTML =
      '<div class="users-popout-empty">No suggestions in this category yet. Click <strong>+ New Suggestion</strong> to send one to the Gods!</div>';
    return;
  }

  for (const item of filtered) {
    const isBug = item.kind === 'bug';
    const authorStyle = getPlayerLevelStyle(Number(item.authorLevel || 0));
    const responses = Array.isArray(item.responses) ? item.responses : [];
    const card = document.createElement('article');
    card.className = 'suggestion-card' + (isBug ? ' is-bug' : ' is-enhancement');

    const responsesHtml = responses.length
      ? `<div class="suggestion-responses">${responses
          .map((r) => {
            const rStyle = getPlayerLevelStyle(Number(r.authorLevel || 12));
            return `
              <div class="suggestion-response-item">
                <div class="suggestion-response-meta">
                  <span class="suggestion-staff-author" style="color:${rStyle.stroke}">✦ ${escapeXml(r.author || 'Wizard')}</span>
                  <span class="suggestion-time">${escapeXml(formatSuggestionDate(r.createdAt))}</span>
                </div>
                <div class="suggestion-response-text">${escapeXml(r.text || '')}</div>
              </div>
            `;
          })
          .join('')}</div>`
      : '';

    const roomBadge = item.roomKey
      ? `<span class="suggestion-room-badge">${escapeXml(String(item.roomKey).toUpperCase())}</span>`
      : '';

    card.innerHTML = `
      <div class="suggestion-card-head">
        <span class="suggestion-kind-pill ${isBug ? 'is-bug' : 'is-enhancement'}">${isBug ? '🐞 Bugfix' : '✨ Enhancement'}</span>
        <span class="suggestion-card-meta">
          <span class="suggestion-author" style="color:${authorStyle.stroke}">${escapeXml(item.author || 'Adventurer')}</span>
          ${roomBadge}
          <span class="suggestion-time">${escapeXml(formatSuggestionDate(item.createdAt))}</span>
        </span>
      </div>
      <div class="suggestion-card-title">${escapeXml(item.title || '')}</div>
      ${item.body ? `<div class="suggestion-card-body">${escapeXml(item.body)}</div>` : ''}
      ${responsesHtml}
      ${staff ? '<div class="suggestion-staff-actions"></div>' : ''}
    `;

    if (staff) {
      const actionsRow = card.querySelector('.suggestion-staff-actions');
      const replyOpen = state.suggestionsOpenReplyId === item.id;
      const confirmingDel = state.suggestionsConfirmDeleteId === item.id;

      const btnReply = document.createElement('button');
      btnReply.type = 'button';
      btnReply.className = 'btn btn-mini btn-gold';
      btnReply.textContent = replyOpen ? 'Close Reply' : 'Respond';
      btnReply.addEventListener('click', () => {
        state.suggestionsOpenReplyId = replyOpen ? null : item.id;
        renderSuggestionsList();
        if (!replyOpen) {
          el.suggestionsList.querySelector('.suggestion-reply-input')?.focus();
        }
      });

      const btnDel = document.createElement('button');
      btnDel.type = 'button';
      btnDel.className = 'btn btn-mini btn-danger';
      btnDel.textContent = confirmingDel ? 'Confirm Delete?' : 'Delete';
      btnDel.addEventListener('click', () => {
        if (state.suggestionsConfirmDeleteId === item.id) {
          if (state.suggestionsConfirmTimer) clearTimeout(state.suggestionsConfirmTimer);
          state.suggestionsConfirmDeleteId = null;
          sendSuggestionWs({ type: 'suggestions_delete', id: item.id });
        } else {
          state.suggestionsConfirmDeleteId = item.id;
          if (state.suggestionsConfirmTimer) clearTimeout(state.suggestionsConfirmTimer);
          state.suggestionsConfirmTimer = setTimeout(() => {
            if (state.suggestionsConfirmDeleteId === item.id) {
              state.suggestionsConfirmDeleteId = null;
              if (el.suggestionsModal && !el.suggestionsModal.hidden) renderSuggestionsList();
            }
          }, 4000);
          renderSuggestionsList();
        }
      });

      actionsRow.appendChild(btnReply);
      actionsRow.appendChild(btnDel);

      if (replyOpen) {
        const replyForm = document.createElement('form');
        replyForm.className = 'suggestion-reply-form';
        replyForm.innerHTML = `
          <textarea class="suggestions-textarea suggestion-reply-input" rows="2" maxlength="800" required placeholder="Write a response from the Gods…"></textarea>
          <div class="suggestions-form-actions">
            <button type="button" class="btn btn-mini btn-subtle btn-reply-cancel">Cancel</button>
            <button type="submit" class="btn btn-mini btn-gold">Post Response</button>
          </div>
        `;
        replyForm.querySelector('.btn-reply-cancel')?.addEventListener('click', () => {
          state.suggestionsOpenReplyId = null;
          renderSuggestionsList();
        });
        replyForm.addEventListener('submit', (ev) => {
          ev.preventDefault();
          const txt = (replyForm.querySelector('.suggestion-reply-input')?.value || '').trim();
          if (!txt) return;
          sendSuggestionWs({ type: 'suggestions_respond', id: item.id, text: txt });
        });
        card.appendChild(replyForm);
      }
    }

    el.suggestionsList.appendChild(card);
  }
}

function openSuggestionsModal() {
  if (!el.suggestionsModal) return;
  closeUsersPopout();
  closeMessagesPopout();
  closeHelpModal();
  hidePopover();
  state.suggestionsOpenReplyId = null;
  state.suggestionsConfirmDeleteId = null;
  if (el.suggestionsForm) el.suggestionsForm.hidden = true;
  if (el.suggestionsFeedback) el.suggestionsFeedback.hidden = true;
  if (el.suggRoomTag) {
    if (state.currentRoom?.key) {
      el.suggRoomTag.textContent = `Room: ${state.currentRoom.key.toUpperCase()}`;
      el.suggRoomTag.hidden = false;
    } else {
      el.suggRoomTag.hidden = true;
    }
  }
  el.suggestionsModal.hidden = false;
  if (state.inGame) {
    sendSuggestionWs({ type: 'suggestions_get' });
  }
  renderSuggestionsList();
}

function closeSuggestionsModal() {
  if (!el.suggestionsModal) return;
  el.suggestionsModal.hidden = true;
  state.suggestionsOpenReplyId = null;
  state.suggestionsConfirmDeleteId = null;
}

if (el.btnSuggestions) {
  el.btnSuggestions.addEventListener('click', openSuggestionsModal);
}
if (el.btnCloseSuggestions) {
  el.btnCloseSuggestions.addEventListener('click', () => {
    closeSuggestionsModal();
    el.cmdInput?.focus();
  });
}
if (el.suggestionsModal) {
  el.suggestionsModal.addEventListener('click', (ev) => {
    if (ev.target === el.suggestionsModal) {
      closeSuggestionsModal();
      el.cmdInput?.focus();
    }
  });
}
if (el.btnNewSuggestion) {
  el.btnNewSuggestion.addEventListener('click', () => {
    if (!state.inGame || !el.suggestionsForm) return;
    const willShow = el.suggestionsForm.hidden;
    el.suggestionsForm.hidden = !willShow;
    if (willShow) {
      if (el.suggRoomTag && state.currentRoom?.key) {
        el.suggRoomTag.textContent = `Room: ${state.currentRoom.key.toUpperCase()}`;
        el.suggRoomTag.hidden = false;
      }
      el.suggTitle?.focus();
    }
  });
}
if (el.btnCancelSuggestion) {
  el.btnCancelSuggestion.addEventListener('click', () => {
    if (el.suggestionsForm) el.suggestionsForm.hidden = true;
  });
}
if (el.suggestionsForm) {
  el.suggestionsForm.addEventListener('submit', (ev) => {
    ev.preventDefault();
    const kind = el.suggKind?.value === 'bug' ? 'bug' : 'enhancement';
    const title = (el.suggTitle?.value || '').trim();
    const body = (el.suggBody?.value || '').trim();
    if (title.length < 3) {
      showSuggestionsFeedback('Please enter a title (at least 3 characters).', true);
      el.suggTitle?.focus();
      return;
    }
    sendSuggestionWs({ type: 'suggestions_add', kind, title, body });
  });
}
for (const tab of [el.suggTabAll, el.suggTabEnh, el.suggTabBug]) {
  tab?.addEventListener('click', () => {
    state.suggestionsFilter = tab.dataset.suggFilter || 'all';
    renderSuggestionsList();
  });
}
document.addEventListener('keydown', (ev) => {
  if (ev.key === 'Escape' && el.suggestionsModal && !el.suggestionsModal.hidden) {
    closeSuggestionsModal();
    el.cmdInput?.focus();
  }
  if (ev.key === 'Escape' && el.lastModal && !el.lastModal.hidden) {
    closeLastModal();
    el.cmdInput?.focus();
  }
});

/* ---------------- Wizard+ Recent Logins (`last`) Modal ---------------- */

function formatSessionDuration(ms) {
  const totalSec = Math.max(0, Math.floor(Number(ms || 0) / 1000));
  const days = Math.floor(totalSec / 86400);
  const hrs = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (days > 0) return `${days}d ${hrs}h ${mins}m`;
  if (hrs > 0) return `${hrs}h ${mins}m`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

function renderLastTable() {
  if (!el.lastTableBody) return;
  const query = (el.lastFilterInput?.value || '').trim().toLowerCase();
  const rows = (state.lastSessions || []).filter((s) => {
    if (!query) return true;
    return (
      String(s.name || '').toLowerCase().includes(query) ||
      String(s.ip || '').toLowerCase().includes(query)
    );
  });

  if (!rows.length) {
    el.lastTableBody.innerHTML =
      '<tr><td colspan="4" class="last-empty-cell">No matching login records yet.</td></tr>';
    return;
  }

  el.lastTableBody.innerHTML = rows
    .map((s) => {
      const pStyle = getPlayerLevelStyle(Number(s.level || 0));
      const when = formatSuggestionDate(s.loginAt);
      const durText = formatSessionDuration(s.durationMs);
      const durHtml = s.active
        ? `<span class="last-active-badge"><span class="last-active-dot" aria-hidden="true"></span>Online · ${escapeXml(durText)}</span>`
        : escapeXml(durText);
      return `
        <tr>
          <td>
            <span class="last-player-name" style="color:${pStyle.stroke}">${escapeXml(s.name || 'Unknown')}</span>
            <span class="last-player-lvl">Lv ${escapeXml(String(s.level ?? 0))}</span>
          </td>
          <td class="last-ip-cell">${escapeXml(s.ip || 'unknown')}</td>
          <td class="last-time-cell">${escapeXml(when)}</td>
          <td class="last-dur-cell">${durHtml}</td>
        </tr>
      `;
    })
    .join('');
}

function openLastModal() {
  if (!el.lastModal || !state.inGame || !isWizard()) return;
  closeUsersPopout();
  closeMessagesPopout();
  closeHelpModal();
  closeSuggestionsModal();
  hidePopover();
  if (el.lastFilterInput) el.lastFilterInput.value = '';
  el.lastModal.hidden = false;
  if (state.ws && state.ws.readyState === WebSocket.OPEN) {
    state.ws.send(JSON.stringify({ type: 'last_get' }));
  }
  renderLastTable();
  el.lastFilterInput?.focus();
}

function closeLastModal() {
  if (!el.lastModal) return;
  el.lastModal.hidden = true;
}

if (el.btnLastLogins) {
  el.btnLastLogins.addEventListener('click', openLastModal);
}
if (el.btnRefreshLast) {
  el.btnRefreshLast.addEventListener('click', () => {
    if (state.ws && state.ws.readyState === WebSocket.OPEN) {
      state.ws.send(JSON.stringify({ type: 'last_get' }));
    }
  });
}
if (el.btnCloseLast) {
  el.btnCloseLast.addEventListener('click', () => {
    closeLastModal();
    el.cmdInput?.focus();
  });
}
if (el.lastModal) {
  el.lastModal.addEventListener('click', (ev) => {
    if (ev.target === el.lastModal) {
      closeLastModal();
      el.cmdInput?.focus();
    }
  });
}
if (el.lastFilterInput) {
  el.lastFilterInput.addEventListener('input', () => renderLastTable());
}

/* ---------------- Boot ---------------- */

loadWorld()
  .then(connect)
  .catch((err) => {
    appendSystem(`Startup error: ${err.message}\n`, true);
    connect();
  });
