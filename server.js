import express from 'express';
import http from 'http';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { WebSocketServer } from 'ws';
import {
  CHUNK_SIZE,
  WORLD_HALF_CHUNKS,
  getChunkData,
  worldToChunk,
  chunkKey,
  pointHitsBoxes
} from './shared/worldGen.js';
import { WEAPONS } from './shared/weapons.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = process.env.PORT || 3000;
const DATA_DIR = path.join(__dirname, 'data');
const LEADERBOARD_FILE = path.join(DATA_DIR, 'leaderboard.json');

fs.mkdirSync(DATA_DIR, { recursive: true });
if (!fs.existsSync(LEADERBOARD_FILE)) {
  fs.writeFileSync(
    LEADERBOARD_FILE,
    JSON.stringify([
      { name: 'DeniaTactician', score: 4200, kills: 28, wave: 4, date: '2026-11-30' },
      { name: 'SakuraAK', score: 2950, kills: 21, wave: 3, date: '2026-11-30' },
      { name: 'MochiSniper', score: 1850, kills: 14, wave: 2, date: '2026-11-30' }
    ], null, 2)
  );
}

function readLeaderboard() {
  try {
    return JSON.parse(fs.readFileSync(LEADERBOARD_FILE, 'utf-8'));
  } catch {
    return [];
  }
}

function saveScore(entry) {
  const list = readLeaderboard();
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  const trimmed = list.slice(0, 20);
  fs.writeFileSync(LEADERBOARD_FILE, JSON.stringify(trimmed, null, 2));
  return trimmed;
}

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/shared', express.static(path.join(__dirname, 'shared')));
app.use('/vendor/three', express.static(path.join(__dirname, 'node_modules', 'three')));

const rooms = new Map();

const NPC_CLASSES = {
  trooper: {
    cls: 'trooper',
    hp: 100,
    speed: 4.1,
    fireInterval: 1150,
    damage: 9,
    range: 46,
    score: 100
  },
  rusher: {
    cls: 'rusher',
    hp: 75,
    speed: 6.4,
    fireInterval: 850,
    damage: 7,
    range: 28,
    score: 130
  },
  heavy: {
    cls: 'heavy',
    hp: 210,
    speed: 2.7,
    fireInterval: 1350,
    damage: 14,
    range: 40,
    score: 220
  },
  marksman: {
    cls: 'marksman',
    hp: 85,
    speed: 3.4,
    fireInterval: 1950,
    damage: 16,
    range: 72,
    score: 170
  }
};

function createRoom(roomId, isPublic = true) {
  const cleanId = (roomId || 'COURTYARD-1').toUpperCase().replace(/[^A-Z0-9_-]/g, '').slice(0, 18) || 'COURTYARD-1';
  if (rooms.has(cleanId)) return rooms.get(cleanId);

  const seed = 2026 + cleanId.split('').reduce((acc, c) => acc + c.charCodeAt(0) * 31, 0);
  const room = {
    id: cleanId,
    isPublic,
    seed,
    players: new Map(),
    npcs: new Map(),
    pickups: new Map(),
    chunkCache: new Map(),
    nextNpcId: 1,
    nextPickupId: 1,
    wave: 1,
    waveQuota: 8,
    waveSpawned: 0,
    waveKills: 0,
    nextSpawnAt: Date.now() + 1200,
    wavePauseUntil: 0,
    lastTick: Date.now(),
    sectorCursor: 0
  };
  rooms.set(cleanId, room);
  return room;
}

function getRoomChunk(room, cx, cz) {
  const key = chunkKey(cx, cz);
  let cached = room.chunkCache.get(key);
  if (!cached) {
    cached = getChunkData(cx, cz, room.seed);
    room.chunkCache.set(key, cached);
    // Cap server chunk cache to keep memory small
    if (room.chunkCache.size > 400) {
      const firstKey = room.chunkCache.keys().next().value;
      room.chunkCache.delete(firstKey);
    }
  }
  return cached;
}

function getBoxesNear(room, x, z, radius = 1) {
  const { cx, cz } = worldToChunk(x, z);
  const out = [];
  for (let dx = -radius; dx <= radius; dx++) {
    for (let dz = -radius; dz <= radius; dz++) {
      const c = getRoomChunk(room, cx + dx, cz + dz);
      for (let i = 0; i < c.boxes.length; i++) out.push(c.boxes[i]);
    }
  }
  return out;
}

function rayHitsBoxes(room, ax, ay, az, bx, by, bz) {
  const dx = bx - ax;
  const dy = by - ay;
  const dz = bz - az;
  const dist = Math.hypot(dx, dy, dz);
  if (dist < 0.01) return false;
  const boxes = getBoxesNear(room, (ax + bx) * 0.5, (az + bz) * 0.5, 2);
  const steps = Math.min(48, Math.ceil(dist / 0.9));
  for (let s = 1; s < steps; s++) {
    const t = s / steps;
    const px = ax + dx * t;
    const py = ay + dy * t;
    const pz = az + dz * t;
    for (let i = 0; i < boxes.length; i++) {
      const box = boxes[i];
      if (
        Math.abs(px - box.x) < box.w * 0.5 &&
        Math.abs(pz - box.z) < box.d * 0.5 &&
        py >= box.y - box.h * 0.5 &&
        py <= box.y + box.h * 0.5
      ) {
        return true;
      }
    }
  }
  return false;
}

function pickSpawnInDifferentArea(room) {
  const alivePlayers = [...room.players.values()].filter((p) => p.hp > 0);
  const anchor = alivePlayers[0] || { x: 0, z: 0, yaw: 0 };
  const baseChunk = worldToChunk(anchor.x, anchor.z);

  // Rotate systematically across different chunk rings & angles so enemies spawn in varied map sectors!
  const offsets = [
    [1, 0], [0, -1], [-1, 0], [0, 1],
    [1, -1], [-1, -1], [-1, 1], [1, 1],
    [2, 0], [0, -2], [-2, 0], [0, 2],
    [2, -1], [-2, -1], [1, -2], [-1, 2]
  ];
  for (let attempt = 0; attempt < offsets.length; attempt++) {
    const idx = (room.sectorCursor + attempt) % offsets.length;
    const [ox, oz] = offsets[idx];
    const cx = Math.max(-WORLD_HALF_CHUNKS, Math.min(WORLD_HALF_CHUNKS, baseChunk.cx + ox));
    const cz = Math.max(-WORLD_HALF_CHUNKS, Math.min(WORLD_HALF_CHUNKS, baseChunk.cz + oz));
    const chunk = getRoomChunk(room, cx, cz);
    const pt = chunk.spawnPoints[Math.floor(Math.random() * chunk.spawnPoints.length)];
    if (!pt) continue;
    const tooClose = alivePlayers.some((p) => Math.hypot(p.x - pt.x, p.z - pt.z) < 22);
    if (!tooClose) {
      room.sectorCursor = (idx + 3) % offsets.length;
      return { x: pt.x, z: pt.z, cx, cz, district: chunk.district.name };
    }
  }

  // Fallback spawn at 26m away
  const angle = Math.random() * Math.PI * 2;
  return {
    x: anchor.x + Math.cos(angle) * 28,
    z: anchor.z + Math.sin(angle) * 28,
    cx: baseChunk.cx,
    cz: baseChunk.cz,
    district: 'Outskirts'
  };
}

function chooseNpcClass(wave) {
  const r = Math.random();
  if (wave === 1) return r < 0.72 ? 'trooper' : 'rusher';
  if (wave === 2) {
    if (r < 0.48) return 'trooper';
    if (r < 0.78) return 'rusher';
    return 'marksman';
  }
  if (r < 0.38) return 'trooper';
  if (r < 0.64) return 'rusher';
  if (r < 0.84) return 'marksman';
  return 'heavy';
}

function broadcast(room, msg, excludeId = null) {
  const raw = JSON.stringify(msg);
  for (const [pid, player] of room.players.entries()) {
    if (pid === excludeId) continue;
    if (player.ws.readyState === 1) {
      player.ws.send(raw);
    }
  }
}

function spawnNpc(room) {
  const spot = pickSpawnInDifferentArea(room);
  const clsName = chooseNpcClass(room.wave);
  const tpl = NPC_CLASSES[clsName];
  const scaleHp = Math.round(tpl.hp * (1 + (room.wave - 1) * 0.14));
  const dmgScale = room.wave === 1 ? 0.55 : (room.wave === 2 ? 0.78 : 1.0);
  const id = `npc_${room.nextNpcId++}`;
  const npc = {
    id,
    cls: clsName,
    x: spot.x,
    y: 0,
    z: spot.z,
    yaw: Math.random() * Math.PI * 2,
    hp: scaleHp,
    maxHp: scaleHp,
    speed: tpl.speed,
    fireInterval: Math.max(700, tpl.fireInterval + (room.wave === 1 ? 450 : -(room.wave - 2) * 35)),
    damage: Math.max(4, Math.round(tpl.damage * dmgScale)),
    range: tpl.range,
    score: tpl.score,
    strafeDir: Math.random() > 0.5 ? 1 : -1,
    strafeUntil: Date.now() + 1800,
    lastShotAt: Date.now() + 1800,
    sector: spot.district,
    cx: spot.cx,
    cz: spot.cz
  };
  room.npcs.set(id, npc);
  room.waveSpawned++;
  broadcast(room, {
    type: 'npc_spawn',
    npc: {
      id: npc.id,
      cls: npc.cls,
      x: npc.x,
      y: npc.y,
      z: npc.z,
      yaw: npc.yaw,
      hp: npc.hp,
      maxHp: npc.maxHp,
      sector: npc.sector
    }
  });
}

function tickRoom(room, now) {
  const dt = Math.min(0.1, (now - room.lastTick) / 1000);
  room.lastTick = now;
  if (room.players.size === 0) return;

  // Wave progression & staggered spawning
  if (room.wavePauseUntil > 0) {
    if (now >= room.wavePauseUntil) {
      room.wavePauseUntil = 0;
      room.wave += 1;
      room.waveQuota = 6 + room.wave * 4;
      room.waveSpawned = 0;
      room.waveKills = 0;
      room.nextSpawnAt = now + 800;
      broadcast(room, {
        type: 'wave_start',
        wave: room.wave,
        quota: room.waveQuota
      });
    }
  } else {
    const maxConcurrent = Math.min(12, 3 + room.wave);
    if (room.waveSpawned < room.waveQuota && room.npcs.size < maxConcurrent && now >= room.nextSpawnAt) {
      spawnNpc(room);
      const stagger = Math.max(1050, 2900 - room.wave * 170) + Math.random() * 900;
      room.nextSpawnAt = now + stagger;
    } else if (room.waveSpawned >= room.waveQuota && room.npcs.size === 0) {
      room.wavePauseUntil = now + 3800;
      broadcast(room, {
        type: 'wave_clear',
        wave: room.wave,
        nextWave: room.wave + 1
      });
    }
  }

  // Update NPCs
  const alivePlayers = [...room.players.values()].filter((p) => p.hp > 0);
  for (const npc of room.npcs.values()) {
    if (alivePlayers.length === 0) break;

    let target = alivePlayers[0];
    let bestDist = Math.hypot(target.x - npc.x, target.z - npc.z);
    for (let i = 1; i < alivePlayers.length; i++) {
      const p = alivePlayers[i];
      const d = Math.hypot(p.x - npc.x, p.z - npc.z);
      if (d < bestDist) {
        bestDist = d;
        target = p;
      }
    }

    // Relocate far-away stranded NPCs smoothly if player sprinted chunks away
    if (bestDist > 110) {
      const relocated = pickSpawnInDifferentArea(room);
      npc.x = relocated.x;
      npc.z = relocated.z;
      bestDist = Math.hypot(target.x - npc.x, target.z - npc.z);
    }

    const dx = target.x - npc.x;
    const dz = target.z - npc.z;
    npc.yaw = Math.atan2(dx, dz);

    const hasLos = bestDist < npc.range && !rayHitsBoxes(room, npc.x, 1.4, npc.z, target.x, 1.4, target.z);

    if (now > npc.strafeUntil) {
      npc.strafeDir = Math.random() > 0.5 ? 1 : -1;
      npc.strafeUntil = now + 1200 + Math.random() * 1400;
    }

    // Movement: approach if far or no LOS, strafe tactically when in combat range
    let moveX = 0;
    let moveZ = 0;
    const len = Math.max(0.001, bestDist);
    const nx = dx / len;
    const nz = dz / len;
    const preferredMin = npc.cls === 'rusher' ? 4.5 : (npc.cls === 'marksman' ? 22 : 12);

    if (!hasLos || bestDist > preferredMin + 4) {
      moveX += nx;
      moveZ += nz;
    } else if (bestDist < preferredMin - 2) {
      moveX -= nx * 0.5;
      moveZ -= nz * 0.5;
    }
    if (hasLos && bestDist < 36) {
      moveX += -nz * 0.65 * npc.strafeDir;
      moveZ += nx * 0.65 * npc.strafeDir;
    }

    const mLen = Math.hypot(moveX, moveZ);
    if (mLen > 0.05) {
      const step = npc.speed * dt;
      const sx = (moveX / mLen) * step;
      const sz = (moveZ / mLen) * step;
      const boxes = getBoxesNear(room, npc.x, npc.z, 1);
      if (!pointHitsBoxes(npc.x + sx, npc.z, 0.55, boxes)) {
        npc.x += sx;
      } else {
        npc.strafeDir *= -1;
      }
      if (!pointHitsBoxes(npc.x, npc.z + sz, 0.55, boxes)) {
        npc.z += sz;
      } else {
        npc.strafeDir *= -1;
      }
    }

    // Shooting
    if (hasLos && now >= npc.lastShotAt) {
      npc.lastShotAt = now + npc.fireInterval + Math.random() * 450;
      const hitChance = Math.max(0.18, Math.min(0.65, 0.58 - bestDist * 0.008));
      const didHit = Math.random() < hitChance;
      if (didHit && target.hp > 0) {
        target.hp = Math.max(0, target.hp - npc.damage);
        if (target.ws.readyState === 1) {
          target.ws.send(
            JSON.stringify({
              type: 'player_damaged',
              hp: target.hp,
              damage: npc.damage,
              fromX: npc.x,
              fromZ: npc.z
            })
          );
        }
        if (target.hp <= 0) {
          broadcast(room, {
            type: 'player_down',
            playerId: target.id,
            name: target.name
          });
          setTimeout(() => {
            if (room.players.has(target.id)) {
              target.hp = 100;
              target.x = (Math.random() - 0.5) * 6;
              target.z = 6;
              if (target.ws.readyState === 1) {
                target.ws.send(JSON.stringify({ type: 'player_respawn', hp: 100, x: target.x, z: target.z }));
              }
            }
          }, 2600);
        }
      }
      broadcast(room, {
        type: 'npc_shoot',
        npcId: npc.id,
        from: [npc.x, 1.42, npc.z],
        to: [target.x + (Math.random() - 0.5) * 0.8, 1.35 + (Math.random() - 0.5) * 0.4, target.z + (Math.random() - 0.5) * 0.8],
        hit: didHit
      });
    }
  }

  // Broadcast snapshot at 20Hz
  const snapshot = {
    type: 'state',
    t: now,
    wave: room.wave,
    waveQuota: room.waveQuota,
    waveKills: room.waveKills,
    players: [...room.players.values()].map((p) => ({
      id: p.id,
      name: p.name,
      x: p.x,
      y: p.y,
      z: p.z,
      yaw: p.yaw,
      pitch: p.pitch,
      weaponId: p.weaponId,
      shooting: p.shooting,
      crouch: p.crouch,
      hp: p.hp,
      kills: p.kills,
      score: p.score
    })),
    npcs: [...room.npcs.values()].map((n) => ({
      id: n.id,
      cls: n.cls,
      x: n.x,
      y: n.y,
      z: n.z,
      yaw: n.yaw,
      hp: n.hp,
      maxHp: n.maxHp,
      sector: n.sector
    }))
  };
  broadcast(room, snapshot);
}

// Create default public room
createRoom('COURTYARD-1', true);

app.get('/api/health', (req, res) => {
  res.json({ ok: true, rooms: rooms.size });
});

app.get('/api/rooms', (req, res) => {
  const list = [...rooms.values()]
    .filter((r) => r.isPublic || r.players.size > 0)
    .map((r) => ({
      id: r.id,
      players: r.players.size,
      wave: r.wave,
      npcsAlive: r.npcs.size,
      isPublic: r.isPublic
    }));
  res.json({ rooms: list });
});

app.get('/api/leaderboard', (req, res) => {
  res.json({ leaderboard: readLeaderboard() });
});

app.post('/api/leaderboard', (req, res) => {
  const { name, score, kills, wave } = req.body || {};
  if (!name || typeof score !== 'number') {
    return res.status(400).json({ error: 'Invalid score payload' });
  }
  const cleanName = String(name).trim().slice(0, 20) || 'Tactician';
  const updated = saveScore({
    name: cleanName,
    score: Math.max(0, Math.floor(score)),
    kills: Math.max(0, Math.floor(kills || 0)),
    wave: Math.max(1, Math.floor(wave || 1)),
    date: new Date().toISOString().slice(0, 10)
  });
  res.json({ leaderboard: updated });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server });

let nextPlayerNum = 1;

wss.on('connection', (ws) => {
  let currentRoom = null;
  let player = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (msg.type === 'join') {
      const room = createRoom(msg.roomId || 'COURTYARD-1', msg.isPublic !== false);
      currentRoom = room;
      const pid = `p_${nextPlayerNum++}`;
      player = {
        id: pid,
        name: String(msg.name || `Player${nextPlayerNum}`).trim().slice(0, 18) || 'Tactician',
        x: (Math.random() - 0.5) * 4,
        y: 0,
        z: 6 + (Math.random() - 0.5) * 2,
        yaw: 0,
        pitch: 0,
        weaponId: WEAPONS[msg.weaponId] ? msg.weaponId : 'ak47',
        shooting: false,
        crouch: false,
        hp: 100,
        kills: 0,
        score: 0,
        ws
      };
      room.players.set(pid, player);

      // Ensure immediate opening NPC so player sees action quickly!
      if (room.npcs.size === 0 && room.waveSpawned < room.waveQuota) {
        spawnNpc(room);
      }

      ws.send(
        JSON.stringify({
          type: 'welcome',
          playerId: pid,
          roomId: room.id,
          seed: room.seed,
          wave: room.wave,
          waveQuota: room.waveQuota,
          waveKills: room.waveKills,
          pickups: [...room.pickups.values()]
        })
      );
      return;
    }

    if (!currentRoom || !player) return;

    if (msg.type === 'player_update') {
      if (typeof msg.x === 'number') player.x = msg.x;
      if (typeof msg.y === 'number') player.y = msg.y;
      if (typeof msg.z === 'number') player.z = msg.z;
      if (typeof msg.yaw === 'number') player.yaw = msg.yaw;
      if (typeof msg.pitch === 'number') player.pitch = msg.pitch;
      if (msg.weaponId && WEAPONS[msg.weaponId]) player.weaponId = msg.weaponId;
      player.shooting = Boolean(msg.shooting);
      player.crouch = Boolean(msg.crouch);
      return;
    }

    if (msg.type === 'player_shoot') {
      broadcast(
        currentRoom,
        {
          type: 'remote_shoot',
          playerId: player.id,
          weaponId: player.weaponId,
          from: msg.from,
          to: msg.to
        },
        player.id
      );
      return;
    }

    if (msg.type === 'hit_npc') {
      const npc = currentRoom.npcs.get(msg.npcId);
      if (!npc) return;
      const w = WEAPONS[msg.weaponId] || WEAPONS[player.weaponId] || WEAPONS.ak47;
      const isHead = Boolean(msg.headshot);
      const dmg = Math.round(w.damage * (isHead ? w.headshotMult : 1));
      npc.hp -= dmg;

      if (npc.hp <= 0) {
        currentRoom.npcs.delete(npc.id);
        currentRoom.waveKills += 1;
        const pts = npc.score + (isHead ? 50 : 0);
        player.kills += 1;
        player.score += pts;

        // Drop cute tactical pickup occasionally
        if (Math.random() < 0.45) {
          const pk = {
            id: `pk_${currentRoom.nextPickupId++}`,
            kind: Math.random() < 0.55 ? 'heal' : 'ammo',
            x: npc.x,
            z: npc.z
          };
          currentRoom.pickups.set(pk.id, pk);
          broadcast(currentRoom, { type: 'pickup_spawn', pickup: pk });
        }

        broadcast(currentRoom, {
          type: 'npc_killed',
          npcId: npc.id,
          killerId: player.id,
          killerName: player.name,
          weaponId: w.id,
          headshot: isHead,
          points: pts,
          x: npc.x,
          y: npc.y,
          z: npc.z,
          cls: npc.cls
        });
      }
      return;
    }

    if (msg.type === 'collect_pickup') {
      const pk = currentRoom.pickups.get(msg.pickupId);
      if (!pk) return;
      currentRoom.pickups.delete(pk.id);
      if (pk.kind === 'heal') {
        player.hp = Math.min(100, player.hp + 28);
      }
      ws.send(JSON.stringify({ type: 'pickup_applied', kind: pk.kind, hp: player.hp }));
      broadcast(currentRoom, { type: 'pickup_remove', pickupId: pk.id });
      return;
    }

    if (msg.type === 'chat') {
      const text = String(msg.text || '').trim().slice(0, 120);
      if (text) {
        broadcast(currentRoom, {
          type: 'chat',
          from: player.name,
          text
        });
      }
    }
  });

  ws.on('close', () => {
    if (currentRoom && player) {
      currentRoom.players.delete(player.id);
      if (currentRoom.players.size === 0 && currentRoom.id !== 'COURTYARD-1') {
        rooms.delete(currentRoom.id);
      }
    }
  });
});

setInterval(() => {
  const now = Date.now();
  for (const room of rooms.values()) {
    tickRoom(room, now);
  }
}, 50);

server.listen(PORT, () => {
  console.log(`Chibi Tactician FPS server listening on http://localhost:${PORT}`);
});
