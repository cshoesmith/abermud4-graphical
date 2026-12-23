#!/usr/bin/env node
/**
 * AberMUD IV Graphical Bridge Server
 * - Zero external dependencies (Node 18+ built-ins only)
 * - Serves the graphical web client & room artwork over HTTP (default port 6780)
 * - Bridges browser WebSocket sessions <-> live AberMUD IV TCP server (default 127.0.0.1:6715)
 * - Speaks RFC 854 Telnet negotiation cleanly with abermudd/abermud
 */
import http from 'node:http';
import net from 'node:net';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');
const webDistDir = path.join(rootDir, 'web', 'dist');
const webPublicDir = path.join(rootDir, 'web', 'public');
const roomsDir = path.join(webPublicDir, 'rooms');
const masksDir = path.join(roomsDir, 'masks');
const mobsDir = path.join(webPublicDir, 'mobs');
const objectsDir = path.join(webPublicDir, 'objects');
const dataDir = path.join(webPublicDir, 'data');
const infoDir = path.join(rootDir, 'mud', 'DATA', 'info');
const mapHistoryPath = process.env.MAP_HISTORY_PATH || path.join(rootDir, 'mud', 'DATA', 'player', 'map_history.json');
const suggestionsPath = process.env.SUGGESTIONS_PATH || path.join(rootDir, 'mud', 'DATA', 'player', 'suggestions.json');
const loginHistoryPath = process.env.LOGIN_HISTORY_PATH || path.join(rootDir, 'mud', 'DATA', 'player', 'login_history.json');

const WEB_HOST = process.env.WEB_HOST || '127.0.0.1';
const HTTP_PORT = parseInt(process.env.WEB_PORT || '6780', 10);
const MUD_HOST = process.env.MUD_HOST || '127.0.0.1';
const MUD_PORT = parseInt(process.env.MUD_PORT || '6715', 10);

// Defensive network limits (configurable via env)
const MAX_WS_CONNS = parseInt(process.env.MAX_WS_CONNS || '40', 10);
const MAX_WS_PER_IP = parseInt(process.env.MAX_WS_PER_IP || '6', 10);
const MAX_WS_RATE_PER_MIN = parseInt(process.env.MAX_WS_RATE_PER_MIN || '20', 10);
const MAX_WS_FRAME_BYTES = 16 * 1024;
const MAX_GMCP_BYTES = 64 * 1024;
const WS_IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const WORLD_CACHE_MS = 3000;
const ALLOWED_ORIGINS = new Set(
  (process.env.ALLOWED_ORIGINS || '')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean)
);

const BASE_SECURITY_HEADERS = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
};

const CSP_HTTP =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' ws: wss:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'";
const CSP_HTTPS =
  "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' wss:; font-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'";

function getForwardedProto(req) {
  if (!isTrustedProxyIp(req.socket?.remoteAddress)) return '';
  const xfp = String(req.headers['x-forwarded-proto'] || '').split(',')[0].trim().toLowerCase();
  if (xfp === 'http' || xfp === 'https') return xfp;
  const cfVisitor = req.headers['cf-visitor'];
  if (typeof cfVisitor === 'string') {
    try {
      const scheme = String(JSON.parse(cfVisitor)?.scheme || '').toLowerCase();
      if (scheme === 'http' || scheme === 'https') return scheme;
    } catch {
      // Ignore malformed header
    }
  }
  return '';
}

function getSecurityHeaders(req) {
  const isHttps = getForwardedProto(req) === 'https';
  if (isHttps) {
    return {
      ...BASE_SECURITY_HEADERS,
      'Strict-Transport-Security': 'max-age=31536000',
      'Content-Security-Policy': CSP_HTTPS,
    };
  }
  return {
    ...BASE_SECURITY_HEADERS,
    'Content-Security-Policy': CSP_HTTP,
  };
}

let worldCache = { expiresAt: 0, json: null };
let artCache = { expiresAt: 0, json: null };
let helpCache = null;

function parseFullHelpEntries() {
  const entries = {};
  const fhPath = path.join(infoDir, 'fullhelp');
  if (!fs.existsSync(fhPath)) return entries;
  const raw = fs.readFileSync(fhPath, 'utf8');
  const chunks = raw.split('^');
  for (const chunk of chunks) {
    const trimmed = chunk.trim();
    if (!trimmed) continue;
    const lines = trimmed.split(/\r?\n/);
    const syntaxLines = [];
    let bodyStart = 0;
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i].trim();
      if (!l) {
        bodyStart = i + 1;
        break;
      }
      syntaxLines.push(l);
      bodyStart = i + 1;
    }
    const description = lines.slice(bodyStart).join('\n').trim();
    if (!syntaxLines.length || !description) continue;
    const syntax = syntaxLines.join('\n');
    for (const sl of syntaxLines) {
      const firstWord = sl.split(/\s+/)[0].toUpperCase();
      if (/^[A-Z!][A-Z0-9!_-]*$/.test(firstWord)) {
        if (!entries[firstWord]) {
          entries[firstWord] = { syntax, description };
        }
      }
    }
  }
  return entries;
}

function parseHelpGridFile(filename) {
  const filePath = path.join(infoDir, filename);
  if (!fs.existsSync(filePath)) return { title: '', rows: [] };
  const raw = fs.readFileSync(filePath, 'utf8')
    .replace(/\x01A\x1b\[[0-9;]*m\x02?/g, '')
    .replace(/\x1b\[[0-9;]*m/g, '')
    .replace(/[\x01\x02]/g, '');
  const lines = raw.split(/\r?\n/);
  let title = '';
  const rows = [];
  let current = null;

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (!line.trim()) continue;
    if (/^\s*---.*---\s*$/.test(line)) {
      title = line.replace(/^\s*---\s*|\s*---\s*$/g, '').trim();
      continue;
    }
    if (/^[-=]{10,}$/.test(line.trim())) {
      if (current) {
        rows.push(current);
        current = null;
      }
      continue;
    }
    if (line.includes('|')) {
      const [leftPart, rightPart] = line.split('|');
      const leftTrim = leftPart.trim();
      const rightTrim = (rightPart || '').trim();
      if (!current) {
        current = {
          left: { heading: leftTrim, commands: [] },
          right: { heading: rightTrim, commands: [] },
        };
      } else {
        const leftCmds = leftTrim ? leftTrim.split(/\s+/).filter(Boolean) : [];
        const rightCmds = rightTrim ? rightTrim.split(/\s+/).filter(Boolean) : [];
        current.left.commands.push(...leftCmds);
        current.right.commands.push(...rightCmds);
      }
    }
  }
  if (current) rows.push(current);
  return { title, rows };
}

function parseHelpListFile(filename) {
  const filePath = path.join(infoDir, filename);
  if (!fs.existsSync(filePath)) return { title: '', items: [] };
  const lines = fs.readFileSync(filePath, 'utf8').split(/\r?\n/);
  let title = '';
  const items = [];
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;
    if (/^---.*---$/.test(line)) {
      title = line.replace(/^---\s*|\s*---$/g, '').trim();
      continue;
    }
    const m = rawLine.trim().match(/^([A-Z][A-Za-z0-9 <>\[\]]+?)(?:\s*\t+\s*| {2,})(.+)$/);
    if (m) {
      const syntax = m[1].trim();
      const description = m[2].trim();
      const parts = syntax.split(/\s+/);
      const cmd = parts[0] === 'CHANGE' && parts[1] ? `${parts[0]} ${parts[1]}` : parts[0];
      items.push({ cmd, syntax, description });
    }
  }
  return { title, items };
}

function buildHelpPayload() {
  const entries = parseFullHelpEntries();
  const help1 = parseHelpGridFile('help1');
  const help2 = parseHelpGridFile('help2');
  const help3 = parseHelpListFile('help3');
  const help4 = parseHelpListFile('help4');
  for (const list of [help3.items, help4.items]) {
    for (const it of list) {
      if (!entries[it.cmd]) {
        entries[it.cmd] = { syntax: it.syntax, description: it.description };
      }
    }
  }
  return JSON.stringify({ help1, help2, help3, help4, entries });
}

let activeWsCount = 0;
const activeWsByIp = new Map();
const wsConnectTimestampsByIp = new Map();

function isTrustedProxyIp(rawIp) {
  const ip = String(rawIp || '').replace(/^::ffff:/i, '');
  if (!ip) return false;
  if (ip === '127.0.0.1' || ip === '::1') return true;
  if (/^10\./.test(ip)) return true;
  if (/^192\.168\./.test(ip)) return true;
  const m172 = ip.match(/^172\.(\d+)\./);
  if (m172) {
    const second = Number(m172[1]);
    if (second >= 16 && second <= 31) return true;
  }
  return false;
}

function getClientIp(req) {
  const remoteIp = String(req.socket?.remoteAddress || 'unknown');
  if (isTrustedProxyIp(remoteIp)) {
    const cfIp = req.headers['cf-connecting-ip'];
    if (typeof cfIp === 'string' && cfIp.trim()) {
      return cfIp.trim();
    }
    const xff = req.headers['x-forwarded-for'];
    if (typeof xff === 'string' && xff.trim()) {
      const first = xff.split(',')[0].trim();
      if (first) return first;
    }
  }
  return remoteIp;
}

function isOriginAllowed(req) {
  const origin = req.headers.origin;
  const trustedProxy = isTrustedProxyIp(req.socket?.remoteAddress);
  const isProxiedPublic =
    trustedProxy &&
    Boolean(req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for'] || req.headers['x-forwarded-host']);
  if (!origin) {
    // Reject Origin-less WebSocket upgrades on public/proxied connections or when ALLOWED_ORIGINS is enforced.
    // Direct local non-browser clients (without proxy headers or ALLOWED_ORIGINS) remain allowed.
    return !isProxiedPublic && ALLOWED_ORIGINS.size === 0;
  }
  let parsed;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') return false;
  if (ALLOWED_ORIGINS.size > 0 && ALLOWED_ORIGINS.has(parsed.origin.toLowerCase())) {
    return true;
  }
  const originHost = parsed.host.toLowerCase();
  const reqHost = String(req.headers.host || '').trim().toLowerCase();
  if (reqHost && originHost === reqHost) return true;

  // Support local / Docker reverse proxies (Cloudflare Tunnel, Tailscale, Caddy, Nginx)
  if (trustedProxy) {
    const fwdHost = String(req.headers['x-forwarded-host'] || '').split(',')[0].trim().toLowerCase();
    if (fwdHost && originHost === fwdHost) return true;
  }
  return false;
}

function checkWsRateLimit(ip) {
  const now = Date.now();
  const windowStart = now - 60_000;
  const list = (wsConnectTimestampsByIp.get(ip) || []).filter((ts) => ts > windowStart);
  if (list.length >= MAX_WS_RATE_PER_MIN) {
    wsConnectTimestampsByIp.set(ip, list);
    return false;
  }
  list.push(now);
  wsConnectTimestampsByIp.set(ip, list);
  return true;
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function assetVersionTag(filePath) {
  try {
    const st = fs.statSync(filePath);
    return `${st.size.toString(36)}-${Math.floor(st.mtimeMs / 1000).toString(36)}`;
  } catch {
    return '0';
  }
}

function getAvailableRoomArt() {
  const map = {};
  if (!fs.existsSync(roomsDir)) return map;
  for (const file of fs.readdirSync(roomsDir)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) continue;
    const key = path.basename(file, ext).toLowerCase();
    const v = assetVersionTag(path.join(roomsDir, file));
    map[key] = `/rooms/${file}?v=${v}`;
  }
  return map;
}

function getAvailableWeatherMasks() {
  const map = {};
  if (!fs.existsSync(masksDir)) return map;
  for (const file of fs.readdirSync(masksDir)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.png', '.webp', '.svg'].includes(ext)) continue;
    const key = path.basename(file, ext).toLowerCase();
    const v = assetVersionTag(path.join(masksDir, file));
    map[key] = `/rooms/masks/${file}?v=${v}`;
  }
  return map;
}

function getAvailableMobArt() {
  const map = {};
  if (!fs.existsSync(mobsDir)) return map;
  const states = ['peaceful', 'aggressive', 'injured', 'dead'];
  for (const file of fs.readdirSync(mobsDir)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.png', '.webp', '.svg'].includes(ext)) continue;
    const base = path.basename(file, ext).toLowerCase();
    let slug = base;
    let state = 'peaceful';
    for (const st of states) {
      if (base.endsWith(`_${st}`)) {
        slug = base.slice(0, -(st.length + 1));
        state = st;
        break;
      }
    }
    if (!map[slug]) map[slug] = {};
    const v = assetVersionTag(path.join(mobsDir, file));
    map[slug][state] = `/mobs/${file}?v=${v}`;
  }
  return map;
}

function getAvailableObjectArt() {
  const files = {};
  if (fs.existsSync(objectsDir)) {
    for (const file of fs.readdirSync(objectsDir)) {
      const ext = path.extname(file).toLowerCase();
      if (!['.png', '.webp', '.svg'].includes(ext)) continue;
      const slug = path.basename(file, ext).toLowerCase();
      const v = assetVersionTag(path.join(objectsDir, file));
      files[slug] = `/objects/${file}?v=${v}`;
    }
  }
  let byId = {};
  let byName = {};
  const mapPath = path.join(dataDir, 'object-sprites.json');
  if (fs.existsSync(mapPath)) {
    try {
      const parsed = JSON.parse(fs.readFileSync(mapPath, 'utf8'));
      byId = parsed.byId || {};
      byName = parsed.byName || {};
    } catch {
      // Ignore malformed manifest
    }
  }
  return { files, byId, byName };
}

function serveFileSafe(req, res, baseDir, relPath) {
  const resolvedBase = path.resolve(baseDir);
  const resolved = path.resolve(resolvedBase, relPath);
  if (resolved !== resolvedBase && !resolved.startsWith(resolvedBase + path.sep)) {
    return false;
  }
  if (!fs.existsSync(resolved) || fs.statSync(resolved).isDirectory()) {
    return false;
  }
  const ext = path.extname(resolved).toLowerCase();
  const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico'].includes(ext);

  // Inject cache-busting ?v= tags into index.html so Cloudflare/browser caches
  // never serve stale styles.css or app.js after a deploy.
  if (ext === '.html' && path.basename(resolved) === 'index.html') {
    const dir = path.dirname(resolved);
    const cssV = assetVersionTag(path.join(dir, 'styles.css'));
    const jsV = assetVersionTag(path.join(dir, 'app.js'));
    const html = fs.readFileSync(resolved, 'utf8')
      .replace(/href="\/styles\.css(?:\?[^"]*)?"/g, `href="/styles.css?v=${cssV}"`)
      .replace(/src="\/app\.js(?:\?[^"]*)?"/g, `src="/app.js?v=${jsV}"`);
    res.writeHead(200, {
      ...getSecurityHeaders(req),
      'Content-Type': MIME[ext],
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    });
    res.end(html);
    return true;
  }

  res.writeHead(200, {
    ...getSecurityHeaders(req),
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isImage ? 'public, max-age=300' : 'no-store, no-cache, must-revalidate',
  });
  fs.createReadStream(resolved).pipe(res);
  return true;
}

const server = http.createServer((req, res) => {
  const secHeaders = getSecurityHeaders(req);

  // Defense-in-depth: redirect plaintext HTTP behind a reverse proxy to HTTPS
  if (getForwardedProto(req) === 'http') {
    const rawHost = String(req.headers['x-forwarded-host'] || req.headers.host || '').split(',')[0].trim();
    if (/^[a-z0-9.-]+(?::\d{1,5})?$/i.test(rawHost)) {
      const targetUrl = typeof req.url === 'string' && req.url.startsWith('/') ? req.url : '/';
      res.writeHead(301, { ...secHeaders, Location: `https://${rawHost}${targetUrl}` });
      res.end();
      return;
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { ...secHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Method Not Allowed');
    return;
  }

  let urlPath;
  try {
    urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
  } catch {
    res.writeHead(400, { ...secHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }
  if (urlPath.includes('\0')) {
    res.writeHead(400, { ...secHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Bad Request');
    return;
  }

  if (urlPath === '/api/health') {
    res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify({ ok: true }));
    return;
  }

  if (urlPath === '/api/help') {
    if (!helpCache) helpCache = buildHelpPayload();
    res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    res.end(helpCache);
    return;
  }

  if (urlPath === '/api/art') {
    const now = Date.now();
    if (!artCache.json || now >= artCache.expiresAt) {
      artCache = { expiresAt: now + WORLD_CACHE_MS, json: JSON.stringify(getAvailableRoomArt()) };
    }
    res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    res.end(artCache.json);
    return;
  }

  if (urlPath === '/api/world') {
    const now = Date.now();
    if (worldCache.json && now < worldCache.expiresAt) {
      res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      res.end(worldCache.json);
      return;
    }
    const worldPath = path.join(dataDir, 'world.json');
    if (fs.existsSync(worldPath)) {
      const world = JSON.parse(fs.readFileSync(worldPath, 'utf8'));
      const art = getAvailableRoomArt();
      const masks = getAvailableWeatherMasks();
      let count = 0;
      for (const room of world.rooms) {
        room.image = art[room.key] || art[`room_${room.absId}`] || null;
        room.weatherMask = masks[room.key] || masks[`room_${room.absId}`] || null;
        room.isOutdoors = Array.isArray(room.lflags) && room.lflags.includes('Outdoors');
        if (room.image) count++;
      }
      world.stats.illustratedRooms = count;
      world.mobArt = getAvailableMobArt();
      world.objectArt = getAvailableObjectArt();
      const serialized = JSON.stringify(world);
      worldCache = { expiresAt: now + WORLD_CACHE_MS, json: serialized };
      res.writeHead(200, { ...secHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      res.end(serialized);
      return;
    }
    res.writeHead(404, { ...secHeaders, 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'world.json not generated yet. Run: npm run extract' }));
    return;
  }

  // Serve room art, static data, and web client with strict directory containment
  const relPath = urlPath.replace(/^[/\\]+/, '') || 'index.html';
  if (serveFileSafe(req, res, webPublicDir, relPath)) return;

  // Fallback to web/dist if present
  if (serveFileSafe(req, res, webDistDir, relPath)) return;
  if (serveFileSafe(req, res, webDistDir, 'index.html')) return;

  res.writeHead(404, { ...secHeaders, 'Content-Type': 'text/plain; charset=utf-8' });
  res.end('Not Found');
});

/* ---------------- Persistent Per-User Location History ---------------- */

function loadMapHistoryStore() {
  try {
    if (fs.existsSync(mapHistoryPath)) {
      const parsed = JSON.parse(fs.readFileSync(mapHistoryPath, 'utf8'));
      if (parsed && typeof parsed.players === 'object') return parsed;
    }
  } catch {
    // Fallback to empty store on corrupt file
  }
  return { schemaVersion: 1, players: {} };
}

let mapHistoryStore = loadMapHistoryStore();

function saveMapHistoryStore() {
  try {
    fs.mkdirSync(path.dirname(mapHistoryPath), { recursive: true });
    fs.writeFileSync(mapHistoryPath, JSON.stringify(mapHistoryStore, null, 2), 'utf8');
  } catch {
    // Non-fatal
  }
}

function recordPlayerVisit(playerName, roomKey) {
  if (!playerName || !roomKey) return { changed: false, visited: [] };
  const pKey = String(playerName).trim().toLowerCase();
  const rKey = String(roomKey).trim().toLowerCase();
  if (!pKey || !rKey) return { changed: false, visited: [] };

  let entry = mapHistoryStore.players[pKey];
  if (!entry || !Array.isArray(entry.visited)) {
    entry = { visited: [], updatedAt: new Date().toISOString() };
    mapHistoryStore.players[pKey] = entry;
  }

  let changed = false;
  if (!entry.visited.includes(rKey)) {
    entry.visited.push(rKey);
    entry.updatedAt = new Date().toISOString();
    changed = true;
    saveMapHistoryStore();
  }
  return { changed, visited: entry.visited };
}

/* ---------------- Persistent Global Suggestions & Bug Reports ---------------- */

const MAX_SUGGESTIONS = 200;
const MAX_SUGGESTION_TITLE = 120;
const MAX_SUGGESTION_BODY = 800;
const MAX_RESPONSES_PER_ITEM = 20;
const SUGGESTION_RATE_WINDOW_MS = 10 * 60 * 1000;
const SUGGESTION_RATE_MAX = 5;
const wsClients = new Set();

function loadSuggestionsStore() {
  try {
    if (fs.existsSync(suggestionsPath)) {
      const parsed = JSON.parse(fs.readFileSync(suggestionsPath, 'utf8'));
      if (parsed && Array.isArray(parsed.items)) {
        const nextId = Number.isInteger(parsed.nextId) && parsed.nextId > 0
          ? parsed.nextId
          : parsed.items.reduce((m, it) => Math.max(m, Number(it.id) || 0), 0) + 1;
        return { schemaVersion: 1, nextId, items: parsed.items };
      }
    }
  } catch {
    // Fallback to empty store on corrupt file
  }
  return { schemaVersion: 1, nextId: 1, items: [] };
}

let suggestionsStore = loadSuggestionsStore();

function saveSuggestionsStore() {
  try {
    fs.mkdirSync(path.dirname(suggestionsPath), { recursive: true });
    const tmpPath = `${suggestionsPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(suggestionsStore, null, 2), 'utf8');
    fs.renameSync(tmpPath, suggestionsPath);
  } catch {
    // Fallback direct write if rename fails across mounts
    try {
      fs.writeFileSync(suggestionsPath, JSON.stringify(suggestionsStore, null, 2), 'utf8');
    } catch {
      // Non-fatal
    }
  }
}

function broadcastSuggestions() {
  const payload = JSON.stringify({ type: 'suggestions_list', items: suggestionsStore.items });
  for (const client of wsClients) {
    if (client.playerName && !client.socket.destroyed) {
      wsSendText(client.socket, payload);
    }
  }
}

function handleSuggestionMessage(client, msg) {
  const sendAck = (action, ok, extra = {}) => {
    wsSendJson(client.socket, { type: 'suggestions_ack', action, ok, ...extra });
  };

  if (!client.playerName) {
    sendAck(msg.type, false, { error: 'Please log into the game first.' });
    return;
  }

  const isStaff = client.playerLevel >= 12;

  if (msg.type === 'suggestions_get') {
    wsSendJson(client.socket, { type: 'suggestions_list', items: suggestionsStore.items });
    return;
  }

  if (msg.type === 'suggestions_add') {
    const kind = msg.kind === 'bug' ? 'bug' : 'enhancement';
    const title = String(msg.title || '').replace(/[\r\n\x00]/g, ' ').trim().slice(0, MAX_SUGGESTION_TITLE);
    const body = String(msg.body || '').replace(/\x00/g, '').trim().slice(0, MAX_SUGGESTION_BODY);
    if (title.length < 3) {
      sendAck('add', false, { error: 'Please enter a title (at least 3 characters).' });
      return;
    }
    if (suggestionsStore.items.length >= MAX_SUGGESTIONS) {
      sendAck('add', false, { error: 'The suggestion list is currently full. Ask a Wizard to clear old items.' });
      return;
    }
    if (!isStaff) {
      const now = Date.now();
      client.addTimestamps = client.addTimestamps.filter((ts) => now - ts < SUGGESTION_RATE_WINDOW_MS);
      if (client.addTimestamps.length >= SUGGESTION_RATE_MAX) {
        sendAck('add', false, { error: 'Please wait a few minutes before submitting another suggestion.' });
        return;
      }
      client.addTimestamps.push(now);
    }
    const item = {
      id: suggestionsStore.nextId++,
      kind,
      title,
      body,
      author: client.playerName,
      authorLevel: client.playerLevel,
      roomKey: client.roomKey || null,
      createdAt: new Date().toISOString(),
      responses: [],
    };
    suggestionsStore.items.unshift(item);
    saveSuggestionsStore();
    broadcastSuggestions();
    sendAck('add', true, { id: item.id });
    return;
  }

  if (msg.type === 'suggestions_respond') {
    if (!isStaff) {
      sendAck('respond', false, { error: 'Only Wizards and above can respond to suggestions.' });
      return;
    }
    const id = Number(msg.id);
    const text = String(msg.text || '').replace(/\x00/g, '').trim().slice(0, MAX_SUGGESTION_BODY);
    const item = suggestionsStore.items.find((it) => it.id === id);
    if (!item) {
      sendAck('respond', false, { error: 'Suggestion not found.' });
      return;
    }
    if (!text) {
      sendAck('respond', false, { error: 'Please enter a response message.' });
      return;
    }
    if (!Array.isArray(item.responses)) item.responses = [];
    if (item.responses.length >= MAX_RESPONSES_PER_ITEM) {
      sendAck('respond', false, { error: 'Maximum responses reached for this entry.' });
      return;
    }
    item.responses.push({
      id: item.responses.reduce((m, r) => Math.max(m, Number(r.id) || 0), 0) + 1,
      author: client.playerName,
      authorLevel: client.playerLevel,
      text,
      createdAt: new Date().toISOString(),
    });
    saveSuggestionsStore();
    broadcastSuggestions();
    sendAck('respond', true, { id: item.id });
    return;
  }

  if (msg.type === 'suggestions_delete') {
    if (!isStaff) {
      sendAck('delete', false, { error: 'Only Wizards and above can delete suggestions.' });
      return;
    }
    const id = Number(msg.id);
    const idx = suggestionsStore.items.findIndex((it) => it.id === id);
    if (idx === -1) {
      sendAck('delete', false, { error: 'Suggestion not found.' });
      return;
    }
    suggestionsStore.items.splice(idx, 1);
    saveSuggestionsStore();
    broadcastSuggestions();
    sendAck('delete', true, { id });
  }
}

/* ---------------- Persistent Wizard+ Login History (`last`) ---------------- */

const MAX_LOGIN_SESSIONS = 250;

function loadLoginHistoryStore() {
  try {
    if (fs.existsSync(loginHistoryPath)) {
      const parsed = JSON.parse(fs.readFileSync(loginHistoryPath, 'utf8'));
      if (parsed && Array.isArray(parsed.sessions)) {
        let dirty = false;
        const nowIso = new Date().toISOString();
        for (const s of parsed.sessions) {
          if (!s.logoutAt) {
            // Close any session left open by a prior server restart
            s.logoutAt = s.lastSeenAt || s.loginAt || nowIso;
            const startMs = Date.parse(s.loginAt || s.logoutAt);
            const endMs = Date.parse(s.logoutAt);
            s.durationMs = Number.isFinite(startMs) && Number.isFinite(endMs) ? Math.max(0, endMs - startMs) : 0;
            dirty = true;
          }
        }
        const nextId = Number.isInteger(parsed.nextId) && parsed.nextId > 0
          ? parsed.nextId
          : parsed.sessions.reduce((m, it) => Math.max(m, Number(it.id) || 0), 0) + 1;
        const store = { schemaVersion: 1, nextId, sessions: parsed.sessions.slice(0, MAX_LOGIN_SESSIONS) };
        if (dirty) {
          try {
            fs.mkdirSync(path.dirname(loginHistoryPath), { recursive: true });
            fs.writeFileSync(loginHistoryPath, JSON.stringify(store, null, 2), 'utf8');
          } catch {
            // Non-fatal
          }
        }
        return store;
      }
    }
  } catch {
    // Fallback to empty store
  }
  return { schemaVersion: 1, nextId: 1, sessions: [] };
}

let loginHistoryStore = loadLoginHistoryStore();

function saveLoginHistoryStore() {
  try {
    fs.mkdirSync(path.dirname(loginHistoryPath), { recursive: true });
    const tmpPath = `${loginHistoryPath}.tmp`;
    fs.writeFileSync(tmpPath, JSON.stringify(loginHistoryStore, null, 2), 'utf8');
    fs.renameSync(tmpPath, loginHistoryPath);
  } catch {
    try {
      fs.writeFileSync(loginHistoryPath, JSON.stringify(loginHistoryStore, null, 2), 'utf8');
    } catch {
      // Non-fatal
    }
  }
}

function formatDurationShort(ms) {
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

function getSerializedLoginSessions() {
  const now = Date.now();
  return loginHistoryStore.sessions.map((s) => {
    const active = !s.logoutAt;
    const startMs = Date.parse(s.loginAt);
    const durationMs = active
      ? (Number.isFinite(startMs) ? Math.max(0, now - startMs) : 0)
      : Number(s.durationMs || 0);
    return {
      id: s.id,
      name: s.name,
      level: s.level,
      ip: s.ip,
      loginAt: s.loginAt,
      logoutAt: s.logoutAt || null,
      active,
      durationMs,
    };
  });
}

function startLoginSession(wsClient, name, level) {
  if (wsClient.loginSession) endLoginSession(wsClient);
  const nowIso = new Date().toISOString();
  const entry = {
    id: loginHistoryStore.nextId++,
    name,
    level: Number(level || 0),
    ip: String(wsClient.clientIp || 'unknown').replace(/^::ffff:/i, ''),
    loginAt: nowIso,
    lastSeenAt: nowIso,
    logoutAt: null,
    durationMs: 0,
  };
  loginHistoryStore.sessions.unshift(entry);
  if (loginHistoryStore.sessions.length > MAX_LOGIN_SESSIONS) {
    loginHistoryStore.sessions.length = MAX_LOGIN_SESSIONS;
  }
  wsClient.loginSession = entry;
  saveLoginHistoryStore();
}

function endLoginSession(wsClient) {
  const entry = wsClient.loginSession;
  if (!entry || entry.logoutAt) {
    wsClient.loginSession = null;
    return;
  }
  const now = Date.now();
  entry.logoutAt = new Date(now).toISOString();
  entry.lastSeenAt = entry.logoutAt;
  const startMs = Date.parse(entry.loginAt);
  entry.durationMs = Number.isFinite(startMs) ? Math.max(0, now - startMs) : 0;
  wsClient.loginSession = null;
  saveLoginHistoryStore();
}

function formatLastTerminalOutput(filter = '') {
  const q = String(filter || '').trim().toLowerCase();
  const all = getSerializedLoginSessions();
  const rows = (q
    ? all.filter((s) => s.name.toLowerCase().includes(q) || s.ip.toLowerCase().includes(q))
    : all
  ).slice(0, 30);

  const lines = [];
  lines.push('');
  lines.push(q ? `--- Recent Logins matching "${filter}" ---` : '--- Recent Logins (last) ---');
  if (!rows.length) {
    lines.push('  No matching login records yet.');
  } else {
    lines.push(`${'Player'.padEnd(16)} ${'Lvl'.padEnd(6)} ${'IP Address'.padEnd(20)} ${'Logged In (UTC)'.padEnd(20)} Duration`);
    lines.push('-'.repeat(78));
    for (const r of rows) {
      const when = r.loginAt ? r.loginAt.replace('T', ' ').slice(0, 16) : '-';
      const dur = r.active
        ? `still logged in (${formatDurationShort(r.durationMs)})`
        : formatDurationShort(r.durationMs);
      lines.push(
        `${String(r.name).slice(0, 15).padEnd(16)} ${String(r.level).padEnd(6)} ${String(r.ip).slice(0, 19).padEnd(20)} ${when.padEnd(20)} ${dur}`
      );
    }
  }
  lines.push('');
  return lines.join('\r\n');
}

/* ---------------- Minimal RFC 6455 WebSocket helpers ---------------- */

function wsSendText(socket, text) {
  if (socket.destroyed) return;
  const payload = Buffer.from(text, 'utf8');
  const len = payload.length;
  let header;
  if (len < 126) {
    header = Buffer.from([0x81, len]);
  } else if (len < 65536) {
    header = Buffer.alloc(4);
    header[0] = 0x81;
    header[1] = 126;
    header.writeUInt16BE(len, 2);
  } else {
    header = Buffer.alloc(10);
    header[0] = 0x81;
    header[1] = 127;
    header.writeBigUInt64BE(BigInt(len), 2);
  }
  socket.write(Buffer.concat([header, payload]));
}

function wsSendJson(socket, obj) {
  wsSendText(socket, JSON.stringify(obj));
}

function wsSendPong(socket, payload) {
  if (socket.destroyed) return;
  const len = Math.min(payload.length, 125);
  const frame = Buffer.alloc(2 + len);
  frame[0] = 0x8a;
  frame[1] = len;
  payload.copy(frame, 2, 0, len);
  socket.write(frame);
}

/* ---------------- Telnet (RFC 854) stream filter ---------------- */

function createTelnetFilter(mudSocket, onGmcp) {
  let state = 0; // 0=normal, 1=IAC, 2=opt, 3=SB_OPT, 4=SB_DATA, 5=SB_IAC
  let cmd = 0;
  let sbOpt = 0;
  let sbBuf = [];

  return function filter(chunk) {
    const out = [];
    for (let i = 0; i < chunk.length; i++) {
      const b = chunk[i];
      if (state === 0) {
        if (b === 255) {
          state = 1;
        } else {
          out.push(b);
        }
      } else if (state === 1) {
        if (b === 255) {
          out.push(255);
          state = 0;
        } else if (b === 250) {
          sbOpt = 0;
          sbBuf = [];
          state = 3;
        } else if (b >= 251 && b <= 254) {
          cmd = b;
          state = 2;
        } else {
          state = 0;
        }
      } else if (state === 2) {
        // Accept WILL ECHO (1), WILL SGA (3), and WILL GMCP (201) with DO
        if (cmd === 251 && (b === 1 || b === 3 || b === 201)) {
          mudSocket.write(Buffer.from([255, 253, b]));
        } else if (cmd === 251) {
          mudSocket.write(Buffer.from([255, 254, b])); // DONT
        } else if (cmd === 253) {
          mudSocket.write(Buffer.from([255, 252, b])); // WONT
        }
        state = 0;
      } else if (state === 3) {
        sbOpt = b;
        state = 4;
      } else if (state === 4) {
        if (b === 255) {
          state = 5;
        } else if (sbBuf.length < MAX_GMCP_BYTES) {
          sbBuf.push(b);
        }
      } else if (state === 5) {
        if (b === 240) {
          if (sbOpt === 201 && onGmcp) {
            onGmcp(Buffer.from(sbBuf).toString('utf8'));
          }
          sbBuf = [];
          state = 0;
        } else if (b === 255) {
          if (sbBuf.length < MAX_GMCP_BYTES) sbBuf.push(255);
          state = 4;
        } else {
          state = 4;
        }
      }
    }
    return Buffer.from(out).toString('utf8');
  };
}

/* ---------------- WebSocket Upgrade -> TCP 6715 Bridge ---------------- */

function rejectUpgrade(socket, statusLine) {
  if (!socket.destroyed) {
    socket.write(`HTTP/1.1 ${statusLine}\r\nConnection: close\r\n\r\n`);
    socket.destroy();
  }
}

server.on('upgrade', (req, socket) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath !== '/ws') {
    rejectUpgrade(socket, '404 Not Found');
    return;
  }

  if (getForwardedProto(req) === 'http') {
    rejectUpgrade(socket, '403 Forbidden');
    return;
  }

  if (!isOriginAllowed(req)) {
    rejectUpgrade(socket, '403 Forbidden');
    return;
  }

  const key = req.headers['sec-websocket-key'];
  if (!key || typeof key !== 'string' || key.length > 64) {
    rejectUpgrade(socket, '400 Bad Request');
    return;
  }

  const clientIp = getClientIp(req);
  if (activeWsCount >= MAX_WS_CONNS) {
    rejectUpgrade(socket, '503 Service Unavailable');
    return;
  }
  const ipActive = activeWsByIp.get(clientIp) || 0;
  if (ipActive >= MAX_WS_PER_IP || !checkWsRateLimit(clientIp)) {
    rejectUpgrade(socket, '429 Too Many Requests');
    return;
  }

  activeWsCount++;
  activeWsByIp.set(clientIp, ipActive + 1);
  let released = false;
  const releaseSlot = () => {
    if (released) return;
    released = true;
    activeWsCount = Math.max(0, activeWsCount - 1);
    const cur = (activeWsByIp.get(clientIp) || 1) - 1;
    if (cur <= 0) activeWsByIp.delete(clientIp);
    else activeWsByIp.set(clientIp, cur);
  };

  const accept = crypto
    .createHash('sha1')
    .update(key + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
    .digest('base64');

  socket.write(
    [
      'HTTP/1.1 101 Switching Protocols',
      'Upgrade: websocket',
      'Connection: Upgrade',
      `Sec-WebSocket-Accept: ${accept}`,
      '',
      '',
    ].join('\r\n')
  );

  socket.setTimeout(WS_IDLE_TIMEOUT_MS, () => {
    if (!mud.destroyed) mud.end();
    if (!socket.destroyed) socket.end();
  });

  const mud = net.createConnection({ host: MUD_HOST, port: MUD_PORT });
  const wsClient = {
    socket,
    clientIp,
    playerName: null,
    playerLevel: 0,
    roomKey: null,
    loginSession: null,
    addTimestamps: [],
  };
  wsClients.add(wsClient);

  let lastHistoryPlayer = null;
  const filterTelnet = createTelnetFilter(mud, (rawJson) => {
    try {
      const data = JSON.parse(rawJson);
      wsSendJson(socket, { type: 'gmcp', data });

      // Persist & sync per-character exploration history using canonical room keys
      const playerName = data?.vitals?.name;
      const roomKey = data?.room?.key;
      if (playerName) {
        const cleanName = String(playerName).trim();
        const level = Number(data?.vitals?.level || 0);
        const prevName = wsClient.playerName;
        wsClient.playerName = cleanName;
        wsClient.playerLevel = level;
        if (roomKey) wsClient.roomKey = String(roomKey).trim().toLowerCase();

        if (!prevName || prevName.toLowerCase() !== cleanName.toLowerCase()) {
          startLoginSession(wsClient, cleanName, level);
          wsSendJson(socket, { type: 'suggestions_list', items: suggestionsStore.items });
        } else if (wsClient.loginSession) {
          wsClient.loginSession.level = level;
          wsClient.loginSession.lastSeenAt = new Date().toISOString();
        }
      }
      if (playerName && roomKey) {
        const pNorm = String(playerName).trim().toLowerCase();
        const { changed, visited } = recordPlayerVisit(playerName, roomKey);
        if (changed || lastHistoryPlayer !== pNorm) {
          lastHistoryPlayer = pNorm;
          wsSendJson(socket, { type: 'map_history', player: playerName, visited });
        }
      }
    } catch {
      // Ignore malformed GMCP JSON
    }
  });

  mud.on('connect', () => {
    wsSendJson(socket, { type: 'status', connected: true });
  });

  mud.on('data', (chunk) => {
    const text = filterTelnet(chunk);
    if (text.length > 0) {
      wsSendJson(socket, { type: 'output', data: text });
    }
  });

  mud.on('error', () => {
    wsSendJson(socket, {
      type: 'error',
      message: 'Game server is currently unreachable. Please try reconnecting shortly.',
    });
  });

  mud.on('close', () => {
    endLoginSession(wsClient);
    wsSendJson(socket, { type: 'status', connected: false });
    if (!socket.destroyed) socket.end();
  });

  let rxBuf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
    if (rxBuf.length + chunk.length > MAX_WS_FRAME_BYTES) {
      if (!mud.destroyed) mud.destroy();
      socket.write(Buffer.from([0x88, 0x02, 0x03, 0xf1])); // WS Close 1009 (Message Too Big)
      socket.destroy();
      return;
    }
    rxBuf = Buffer.concat([rxBuf, chunk]);
    while (rxBuf.length >= 2) {
      const opcode = rxBuf[0] & 0x0f;
      const masked = (rxBuf[1] & 0x80) !== 0;
      let payloadLen = rxBuf[1] & 0x7f;
      let offset = 2;

      if (payloadLen === 126) {
        if (rxBuf.length < 4) return;
        payloadLen = rxBuf.readUInt16BE(2);
        offset = 4;
      } else if (payloadLen === 127) {
        if (rxBuf.length < 10) return;
        const bigLen = rxBuf.readBigUInt64BE(2);
        if (bigLen > BigInt(MAX_WS_FRAME_BYTES)) {
          if (!mud.destroyed) mud.destroy();
          socket.write(Buffer.from([0x88, 0x02, 0x03, 0xf1]));
          socket.destroy();
          return;
        }
        payloadLen = Number(bigLen);
        offset = 10;
      }

      if (payloadLen > MAX_WS_FRAME_BYTES) {
        if (!mud.destroyed) mud.destroy();
        socket.write(Buffer.from([0x88, 0x02, 0x03, 0xf1]));
        socket.destroy();
        return;
      }

      const maskLen = masked ? 4 : 0;
      if (rxBuf.length < offset + maskLen + payloadLen) return;

      const mask = masked ? rxBuf.subarray(offset, offset + 4) : null;
      const payload = Buffer.from(rxBuf.subarray(offset + maskLen, offset + maskLen + payloadLen));
      if (mask) {
        for (let i = 0; i < payload.length; i++) payload[i] ^= mask[i % 4];
      }
      rxBuf = rxBuf.subarray(offset + maskLen + payloadLen);

      if (opcode === 0x8) {
        mud.end();
        socket.end();
        return;
      }
      if (opcode === 0x9) {
        wsSendPong(socket, payload);
        continue;
      }
      if (opcode === 0x1) {
        try {
          const msg = JSON.parse(payload.toString('utf8'));
          if (msg.type === 'input' && typeof msg.data === 'string' && !mud.destroyed) {
            const cleanInput = msg.data.replace(/[\x00\u00ff]/g, '').slice(0, 1024);
            if (cleanInput) mud.write(cleanInput, 'utf8');
          } else if (msg.type === 'command' && typeof msg.text === 'string' && !mud.destroyed) {
            const cleanCmd = msg.text.replace(/[\r\n\x00\u00ff]/g, ' ').slice(0, 1024);
            const lastMatch = wsClient.playerLevel >= 12 ? cleanCmd.trim().match(/^last(?:\s+(\S+))?$/i) : null;
            if (lastMatch) {
              wsSendJson(socket, { type: 'output', data: formatLastTerminalOutput(lastMatch[1] || '') });
              wsSendJson(socket, { type: 'last_list', sessions: getSerializedLoginSessions() });
            } else {
              mud.write(cleanCmd + '\r\n', 'utf8');
            }
          } else if (msg.type === 'last_get') {
            if (wsClient.playerName && wsClient.playerLevel >= 12) {
              wsSendJson(socket, { type: 'last_list', sessions: getSerializedLoginSessions() });
            } else {
              wsSendJson(socket, { type: 'last_error', error: 'Only Wizards and above can view login history.' });
            }
          } else if (typeof msg.type === 'string' && msg.type.startsWith('suggestions_')) {
            handleSuggestionMessage(wsClient, msg);
          }
        } catch {
          // Ignore malformed client frames
        }
      }
    }
  });

  socket.on('close', () => {
    endLoginSession(wsClient);
    wsClients.delete(wsClient);
    releaseSlot();
    if (!mud.destroyed) mud.end();
  });

  socket.on('error', () => {
    endLoginSession(wsClient);
    wsClients.delete(wsClient);
    releaseSlot();
    if (!mud.destroyed) mud.destroy();
  });
});

server.listen(HTTP_PORT, WEB_HOST, () => {
  console.log(`AberMUD IV Graphical Bridge listening on http://${WEB_HOST}:${HTTP_PORT}`);
  console.log(`Bridging WebSocket /ws -> AberMUD IV TCP ${MUD_HOST}:${MUD_PORT}`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    for (const c of wsClients) endLoginSession(c);
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
