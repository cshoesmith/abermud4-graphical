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
const mapHistoryPath = process.env.MAP_HISTORY_PATH || path.join(rootDir, 'mud', 'DATA', 'player', 'map_history.json');

const WEB_HOST = process.env.WEB_HOST || '127.0.0.1';
const HTTP_PORT = parseInt(process.env.WEB_PORT || '6780', 10);
const MUD_HOST = process.env.MUD_HOST || '127.0.0.1';
const MUD_PORT = parseInt(process.env.MUD_PORT || '6715', 10);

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

function getAvailableRoomArt() {
  const map = {};
  if (!fs.existsSync(roomsDir)) return map;
  for (const file of fs.readdirSync(roomsDir)) {
    const ext = path.extname(file).toLowerCase();
    if (!['.png', '.jpg', '.jpeg', '.webp'].includes(ext)) continue;
    const key = path.basename(file, ext).toLowerCase();
    map[key] = `/rooms/${file}`;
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
    map[key] = `/rooms/masks/${file}`;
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
    map[slug][state] = `/mobs/${file}`;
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
      files[slug] = `/objects/${file}`;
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

function serveFile(res, filePath) {
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    return false;
  }
  const ext = path.extname(filePath).toLowerCase();
  const isImage = ['.png', '.jpg', '.jpeg', '.webp', '.svg', '.ico'].includes(ext);
  res.writeHead(200, {
    'Content-Type': MIME[ext] || 'application/octet-stream',
    'Cache-Control': isImage ? 'public, max-age=300' : 'no-cache',
  });
  fs.createReadStream(filePath).pipe(res);
  return true;
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath === '/api/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, mudHost: MUD_HOST, mudPort: MUD_PORT }));
    return;
  }

  if (urlPath === '/api/art') {
    res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
    res.end(JSON.stringify(getAvailableRoomArt()));
    return;
  }

  if (urlPath === '/api/world') {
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
      res.writeHead(200, { 'Content-Type': 'application/json', 'Cache-Control': 'no-cache' });
      res.end(JSON.stringify(world));
      return;
    }
    res.writeHead(404, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ error: 'world.json not generated yet. Run: npm run extract' }));
    return;
  }

  // Serve room art, static data, and web client directly from web/public
  const safeRel = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '').replace(/^[/\\]+/, '');
  const pubTarget = safeRel || 'index.html';
  if (serveFile(res, path.join(webPublicDir, pubTarget))) return;

  // Fallback to web/dist if present
  if (serveFile(res, path.join(webDistDir, pubTarget))) return;
  if (serveFile(res, path.join(webDistDir, 'index.html'))) return;

  res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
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
        } else {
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
          sbBuf.push(255);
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

server.on('upgrade', (req, socket) => {
  const urlPath = (req.url || '/').split('?')[0];
  if (urlPath !== '/ws') {
    socket.destroy();
    return;
  }

  const key = req.headers['sec-websocket-key'];
  if (!key) {
    socket.destroy();
    return;
  }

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

  const mud = net.createConnection({ host: MUD_HOST, port: MUD_PORT });
  let lastHistoryPlayer = null;
  const filterTelnet = createTelnetFilter(mud, (rawJson) => {
    try {
      const data = JSON.parse(rawJson);
      wsSendJson(socket, { type: 'gmcp', data });

      // Persist & sync per-character exploration history using canonical room keys
      const playerName = data?.vitals?.name;
      const roomKey = data?.room?.key;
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
    wsSendJson(socket, { type: 'status', connected: true, host: MUD_HOST, port: MUD_PORT });
  });

  mud.on('data', (chunk) => {
    const text = filterTelnet(chunk);
    if (text.length > 0) {
      wsSendJson(socket, { type: 'output', data: text });
    }
  });

  mud.on('error', (err) => {
    wsSendJson(socket, {
      type: 'error',
      message: `Cannot reach AberMUD IV server at ${MUD_HOST}:${MUD_PORT} (${err.message}). Make sure ./start-server.sh is running in WSL Ubuntu.`,
    });
  });

  mud.on('close', () => {
    wsSendJson(socket, { type: 'status', connected: false });
    if (!socket.destroyed) socket.end();
  });

  let rxBuf = Buffer.alloc(0);
  socket.on('data', (chunk) => {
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
        payloadLen = Number(rxBuf.readBigUInt64BE(2));
        offset = 10;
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
            mud.write(msg.data, 'utf8');
          } else if (msg.type === 'command' && typeof msg.text === 'string' && !mud.destroyed) {
            mud.write(msg.text + '\r\n', 'utf8');
          }
        } catch {
          // Ignore malformed client frames
        }
      }
    }
  });

  socket.on('close', () => {
    if (!mud.destroyed) mud.end();
  });

  socket.on('error', () => {
    if (!mud.destroyed) mud.destroy();
  });
});

server.listen(HTTP_PORT, WEB_HOST, () => {
  console.log(`AberMUD IV Graphical Bridge listening on http://${WEB_HOST}:${HTTP_PORT}`);
  console.log(`Bridging WebSocket /ws -> AberMUD IV TCP ${MUD_HOST}:${MUD_PORT}`);
});

for (const sig of ['SIGTERM', 'SIGINT']) {
  process.on(sig, () => {
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000).unref();
  });
}
