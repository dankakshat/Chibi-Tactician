import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { WebSocket } from 'ws';
import { getChunkData, worldToChunk, CHUNK_SIZE, WORLD_HALF_CHUNKS } from '../shared/worldGen.js';
import { WEAPONS, WEAPON_ORDER } from '../shared/weapons.js';

function testWorldGen() {
  const c0 = getChunkData(0, 0, 2026);
  assert.equal(c0.cx, 0);
  assert.equal(c0.cz, 0);
  assert.ok(c0.boxes.length > 5, 'Spawn chunk should have cover geometry');
  assert.ok(c0.spawnPoints.length >= 2, 'Spawn chunk should have spawn points');

  // Verify far chunks across the huge 4km map are deterministic and distinct
  const cFarA = getChunkData(42, -37, 2026);
  const cFarA2 = getChunkData(42, -37, 2026);
  const cFarB = getChunkData(-60, 58, 2026);
  assert.deepEqual(cFarA.boxes, cFarA2.boxes, 'Chunk generation must be deterministic');
  assert.notDeepEqual(cFarA.boxes, cFarB.boxes, 'Different chunks should vary');
  assert.ok(cFarA.spawnPoints.length >= 1, 'Far chunks must expose walkable spawn points');

  const mapped = worldToChunk(CHUNK_SIZE * 10 + 4, -CHUNK_SIZE * 5 - 1);
  assert.deepEqual(mapped, { cx: 10, cz: -5 });
  assert.deepEqual(worldToChunk(0, 6), { cx: 0, cz: 0 });
  assert.ok(WORLD_HALF_CHUNKS >= 64, 'World must span >= 129x129 chunks');
  console.log('✓ Deterministic chunk world tests passed');
}

function testWeapons() {
  assert.equal(WEAPON_ORDER.length, 5);
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    assert.ok(w && w.damage > 0 && w.magSize > 0, `Invalid weapon ${id}`);
    assert.ok(w.seat && typeof w.seat.y === 'number', `Missing chibi seat config on ${id}`);
  }
  console.log('✓ 5-weapon & companion seat config tests passed');
}

async function testServerAndMultiplayer() {
  const port = 3456;
  const srv = spawn('node', ['server.js'], {
    cwd: process.cwd(),
    env: { ...process.env, PORT: String(port) },
    stdio: ['ignore', 'pipe', 'pipe']
  });

  await new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Server startup timeout')), 6000);
    srv.stdout.on('data', (d) => {
      if (d.toString().includes('listening')) {
        clearTimeout(timer);
        resolve();
      }
    });
    srv.stderr.on('data', (d) => {
      console.error('Server err:', d.toString());
    });
  });

  try {
    const health = await fetch(`http://localhost:${port}/api/health`).then((r) => r.json());
    assert.equal(health.ok, true);

    const ws1 = new WebSocket(`ws://localhost:${port}`);
    const ws2 = new WebSocket(`ws://localhost:${port}`);

    const waitMsg = (ws, pred) =>
      new Promise((resolve, reject) => {
        const to = setTimeout(() => reject(new Error('WS message timeout')), 6000);
        const handler = (raw) => {
          const msg = JSON.parse(raw.toString());
          if (pred(msg)) {
            clearTimeout(to);
            ws.off('message', handler);
            resolve(msg);
          }
        };
        ws.on('message', handler);
      });

    await Promise.all([
      new Promise((r) => ws1.once('open', r)),
      new Promise((r) => ws2.once('open', r))
    ]);

    const p1Welcome = waitMsg(ws1, (m) => m.type === 'welcome');
    const p2Welcome = waitMsg(ws2, (m) => m.type === 'welcome');

    ws1.send(JSON.stringify({ type: 'join', roomId: 'TEST-ROOM', name: 'Alice', weaponId: 'ak47' }));
    ws2.send(JSON.stringify({ type: 'join', roomId: 'TEST-ROOM', name: 'Bob', weaponId: 'awp' }));

    const [w1, w2] = await Promise.all([p1Welcome, p2Welcome]);
    assert.equal(w1.roomId, 'TEST-ROOM');
    assert.equal(w2.roomId, 'TEST-ROOM');
    assert.notEqual(w1.playerId, w2.playerId);

    // Wait for a state snapshot showing 2 players and >= 1 spawned NPC
    const snap = await waitMsg(ws1, (m) => m.type === 'state' && m.players.length === 2 && m.npcs.length >= 1);
    const targetNpc = snap.npcs[0];
    assert.ok(targetNpc.id.startsWith('npc_'));

    // Player 2 kills NPC with AWP headshot
    const killedPromise = waitMsg(ws1, (m) => m.type === 'npc_killed' && m.npcId === targetNpc.id);
    ws2.send(JSON.stringify({ type: 'hit_npc', npcId: targetNpc.id, weaponId: 'awp', headshot: true }));
    const killed = await killedPromise;
    assert.equal(killed.killerName, 'Bob');
    assert.equal(killed.headshot, true);

    // Verify rooms API reports active TEST-ROOM
    const roomsRes = await fetch(`http://localhost:${port}/api/rooms`).then((r) => r.json());
    assert.ok(roomsRes.rooms.some((r) => r.id === 'TEST-ROOM' && r.players === 2));

    ws1.close();
    ws2.close();
    console.log('✓ Live WebSocket co-op, NPC spawning & kill sync tests passed');
  } finally {
    srv.kill();
  }
}

await (async () => {
  testWorldGen();
  testWeapons();
  await testServerAndMultiplayer();
  console.log('ALL TESTS PASSED!');
})();
