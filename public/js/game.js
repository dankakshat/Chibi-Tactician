import * as THREE from '/vendor/three/build/three.module.js';
import { WEAPONS, WEAPON_ORDER } from '/shared/weapons.js';
import { CHUNK_SIZE, worldToChunk } from '/shared/worldGen.js';
import { createWorldMaterials } from '/js/textures.js';
import { ChunkWorld } from '/js/chunkWorld.js';
import { AudioEngine } from '/js/audioEngine.js';
import { ViewModelRig } from '/js/weapons3d.js';
import {
  createNpcMesh,
  createCorpseCollapse,
  createRemotePlayerMesh,
  setRemoteWeapon,
  createPickupMesh
} from '/js/entities3d.js';

// DOM refs
const canvas = document.getElementById('game-canvas');
const hud = document.getElementById('hud');
const lobbyOverlay = document.getElementById('lobby-overlay');
const pauseOverlay = document.getElementById('pause-overlay');
const arsenalOverlay = document.getElementById('arsenal-overlay');
const clickToLockBanner = document.getElementById('click-to-lock');

const minimapCanvas = document.getElementById('minimap');
const minimapCtx = minimapCanvas.getContext('2d');

const sniperScope = document.getElementById('sniper-scope');
const crosshair = document.getElementById('crosshair');
const hitmarkerEl = document.getElementById('hitmarker');
const damageVignette = document.getElementById('damage-vignette');
const chibiCaption = document.getElementById('chibi-caption');

const hpNumEl = document.getElementById('hp-num');
const hpFillEl = document.getElementById('hp-bar-fill');
const weaponNameEl = document.getElementById('weapon-name');
const ammoDisplayEl = document.getElementById('ammo-display');
const reloadStatusEl = document.getElementById('reload-status');
const weaponDockEl = document.getElementById('weapon-dock');

const chunkCoordsEl = document.getElementById('chunk-coords');
const chunkCountEl = document.getElementById('chunk-count');
const chunkDistrictEl = document.getElementById('chunk-district');
const hudRoomEl = document.getElementById('hud-room');
const hudWaveEl = document.getElementById('hud-wave');
const hudWaveProgEl = document.getElementById('hud-wave-progress');
const hudAliveEl = document.getElementById('hud-alive');
const hudScoreEl = document.getElementById('hud-score');
const waveToastEl = document.getElementById('wave-toast');

const playersListEl = document.getElementById('players-list');
const killfeedEl = document.getElementById('killfeed');
const chatLogEl = document.getElementById('chat-log');
const chatInputWrap = document.getElementById('chat-input-wrap');
const chatInput = document.getElementById('chat-input');

const playerNameInput = document.getElementById('player-name');
const roomCodeInput = document.getElementById('room-code');
const lobbyGunPicker = document.getElementById('lobby-gun-picker');
const arsenalGunPicker = document.getElementById('arsenal-gun-picker');
const roomsListEl = document.getElementById('rooms-list');
const leaderboardListEl = document.getElementById('leaderboard-list');
const sensSlider = document.getElementById('sens-slider');
const sensValEl = document.getElementById('sens-val');

// Three.js Renderer + Dual Scene (World + Viewmodel)
const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.setSize(window.innerWidth, window.innerHeight);
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
renderer.autoClear = false;

const worldScene = new THREE.Scene();
worldScene.background = new THREE.Color(0x96cef2);
worldScene.fog = new THREE.Fog(0xdac19e, 52, 118);

const camera = new THREE.PerspectiveCamera(72, window.innerWidth / window.innerHeight, 0.1, 180);

const vmScene = new THREE.Scene();
const vmCamera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.03, 10);

// Sunlit Mirage Lighting
const hemiLight = new THREE.HemisphereLight(0xfff4e0, 0x8b6c4a, 0.92);
worldScene.add(hemiLight);

const sunLight = new THREE.DirectionalLight(0xfff2d6, 1.45);
sunLight.position.set(28, 44, 22);
sunLight.castShadow = true;
sunLight.shadow.mapSize.set(1024, 1024);
sunLight.shadow.camera.near = 2;
sunLight.shadow.camera.far = 120;
const dShadow = 34;
sunLight.shadow.camera.left = -dShadow;
sunLight.shadow.camera.right = dShadow;
sunLight.shadow.camera.top = dShadow;
sunLight.shadow.camera.bottom = -dShadow;
worldScene.add(sunLight);
worldScene.add(sunLight.target);

vmScene.add(new THREE.HemisphereLight(0xfff6ea, 0x705842, 1.1));
const vmSun = new THREE.DirectionalLight(0xfff3de, 1.35);
vmSun.position.set(1.8, 3.0, 2.2);
vmScene.add(vmSun);

const worldMaterials = createWorldMaterials();
const chunkWorld = new ChunkWorld(worldScene, worldMaterials, 2026);
const viewModelRig = new ViewModelRig(vmScene);

// Audio & Cute Caption Bubble
let captionTimeout = null;
const audio = new AudioEngine((text) => {
  chibiCaption.textContent = text;
  chibiCaption.classList.add('show');
  clearTimeout(captionTimeout);
  captionTimeout = setTimeout(() => chibiCaption.classList.remove('show'), 1450);
});

// Shared Chibi Texture for Remote Players
const remoteChibiTex = new THREE.TextureLoader().load('/assets/chibi/point.png');
remoteChibiTex.colorSpace = THREE.SRGBColorSpace;

// Game State
const state = {
  inGame: false,
  paused: false,
  arsenalOpen: false,
  chatting: false,
  ws: null,
  playerId: null,
  roomId: 'COURTYARD-1',
  callsign: 'Tactician',
  sensitivity: 1.0,

  pos: new THREE.Vector3(0, 0, 6),
  vel: new THREE.Vector3(),
  yaw: 0,
  pitch: 0,
  grounded: true,
  crouching: false,
  hp: 100,
  score: 0,
  kills: 0,
  wave: 1,
  waveQuota: 8,
  waveKills: 0,

  weaponId: 'ak47',
  magAmmo: { ak47: 30, m4a1: 25, awp: 8, p90: 50, spas12: 8 },
  reloading: false,
  reloadStart: 0,
  lastShotAt: 0,
  shooting: false,
  ads: false,
  fireBurstStart: 0,
  lastSpotAt: 0,
  footstepTimer: 0,
  lastNetSent: 0,

  npcs: new Map(),
  corpses: [],
  remotePlayers: new Map(),
  pickups: new Map(),
  tracers: [],
  sparks: []
};

const keys = new Set();

// Build Weapon Pickers & Dock
function renderWeaponPickers() {
  const buildButtons = (container, onPick) => {
    container.innerHTML = '';
    for (const id of WEAPON_ORDER) {
      const w = WEAPONS[id];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `gun-choice ${state.weaponId === id ? 'selected' : ''}`;
      btn.innerHTML = `<strong>[${w.slot}] ${w.name}</strong><span>${w.role} • DMG ${w.damage}${w.pellets > 1 ? 'x' + w.pellets : ''}</span>`;
      btn.onclick = () => onPick(id);
      container.appendChild(btn);
    }
  };

  buildButtons(lobbyGunPicker, (id) => {
    state.weaponId = id;
    viewModelRig.equip(id);
    renderWeaponPickers();
  });

  buildButtons(arsenalGunPicker, (id) => {
    equipWeapon(id);
    toggleArsenal(false);
    requestLock();
  });

  weaponDockEl.innerHTML = '';
  for (const id of WEAPON_ORDER) {
    const w = WEAPONS[id];
    const div = document.createElement('div');
    div.className = `dock-slot ${state.weaponId === id ? 'active' : ''}`;
    div.textContent = `${w.slot} ${w.name.split(' ')[0]}`;
    weaponDockEl.appendChild(div);
  }
}

function equipWeapon(id) {
  if (!WEAPONS[id] || state.weaponId === id) return;
  state.weaponId = id;
  state.reloading = false;
  reloadStatusEl.classList.add('hidden');
  viewModelRig.equip(id);
  audio.playVoiceCategory('equip', 350, true);
  updateAmmoHud();
  renderWeaponPickers();
}

function updateAmmoHud() {
  const w = WEAPONS[state.weaponId];
  weaponNameEl.textContent = `${w.name} (${w.role})`;
  ammoDisplayEl.textContent = `${state.magAmmo[state.weaponId]} / ∞`;
}

function showToast(msg) {
  waveToastEl.textContent = msg;
  waveToastEl.classList.add('show');
  setTimeout(() => waveToastEl.classList.remove('show'), 2600);
}

function pushKillfeed(text) {
  const item = document.createElement('div');
  item.className = 'kill-item';
  item.textContent = text;
  killfeedEl.prepend(item);
  while (killfeedEl.children.length > 5) killfeedEl.lastChild.remove();
  setTimeout(() => item.remove(), 5500);
}

function pushChat(from, text) {
  const div = document.createElement('div');
  div.className = 'chat-msg';
  div.innerHTML = `<strong style="color:#ff9ec9">${escapeHtml(from)}:</strong> ${escapeHtml(text)}`;
  chatLogEl.appendChild(div);
  while (chatLogEl.children.length > 6) chatLogEl.firstChild.remove();
}

function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// Lobby Room & Leaderboard Loading
async function refreshLobbyData() {
  try {
    const [rRes, lRes] = await Promise.all([fetch('/api/rooms'), fetch('/api/leaderboard')]);
    if (rRes.ok) {
      const { rooms } = await rRes.json();
      roomsListEl.innerHTML = '';
      if (rooms.length === 0) {
        roomsListEl.innerHTML = '<div class="room-row"><span>No public rooms yet — create one!</span></div>';
      } else {
        for (const rm of rooms) {
          const row = document.createElement('div');
          row.className = 'room-row';
          row.innerHTML = `<span><strong>${escapeHtml(rm.id)}</strong> • Wave ${rm.wave} (${rm.players} online)</span>`;
          const jBtn = document.createElement('button');
          jBtn.className = 'btn btn-secondary';
          jBtn.style.cssText = 'flex:0;min-width:60px;padding:4px 10px;font-size:11px;';
          jBtn.textContent = 'Join';
          jBtn.onclick = () => {
            roomCodeInput.value = rm.id;
            connectAndPlay(rm.id, true);
          };
          row.appendChild(jBtn);
          roomsListEl.appendChild(row);
        }
      }
    }
    if (lRes.ok) {
      const { leaderboard } = await lRes.json();
      leaderboardListEl.innerHTML = '';
      for (let i = 0; i < Math.min(8, leaderboard.length); i++) {
        const entry = leaderboard[i];
        const row = document.createElement('div');
        row.className = 'lb-row';
        row.innerHTML = `<span>#${i + 1} <strong>${escapeHtml(entry.name)}</strong> (W${entry.wave})</span><span style="color:#fbbf24;font-weight:700;">${entry.score}</span>`;
        leaderboardListEl.appendChild(row);
      }
    }
  } catch {
    // Ignore transient lobby fetch issue
  }
}

// WebSocket Connection & Online Match Sync
function connectAndPlay(roomId, isPublic) {
  audio.init();
  state.callsign = playerNameInput.value.trim() || 'Tactician';
  state.roomId = (roomId || 'COURTYARD-1').toUpperCase();

  if (state.ws) {
    try { state.ws.close(); } catch {}
  }
  clearEntities();

  const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
  const ws = new WebSocket(`${proto}//${location.host}`);
  state.ws = ws;

  ws.onopen = () => {
    ws.send(
      JSON.stringify({
        type: 'join',
        roomId: state.roomId,
        isPublic,
        name: state.callsign,
        weaponId: state.weaponId
      })
    );
  };

  ws.onmessage = (ev) => {
    const msg = JSON.parse(ev.data);
    handleServerMessage(msg);
  };

  ws.onclose = () => {
    if (state.inGame) {
      pushChat('System', 'Disconnected from server.');
    }
  };
}

function clearEntities() {
  for (const npc of state.npcs.values()) worldScene.remove(npc.root);
  state.npcs.clear();
  for (const rp of state.remotePlayers.values()) worldScene.remove(rp.root);
  state.remotePlayers.clear();
  for (const pk of state.pickups.values()) worldScene.remove(pk.mesh);
  state.pickups.clear();
  for (const c of state.corpses) worldScene.remove(c.group);
  state.corpses = [];
}

function handleServerMessage(msg) {
  if (msg.type === 'welcome') {
    state.playerId = msg.playerId;
    state.roomId = msg.roomId;
    state.wave = msg.wave;
    state.waveQuota = msg.waveQuota;
    state.waveKills = msg.waveKills;
    state.hp = 100;
    state.score = 0;
    state.kills = 0;
    state.pos.set(0, 0, 6);
    state.vel.set(0, 0, 0);
    state.yaw = 0;
    state.pitch = 0;
    state.magAmmo = { ak47: 30, m4a1: 25, awp: 8, p90: 50, spas12: 8 };

    chunkWorld.reset(msg.seed);
    chunkWorld.ensureImmediateChunks(state.pos.x, state.pos.z);

    if (Array.isArray(msg.pickups)) {
      for (const pk of msg.pickups) spawnPickupVisual(pk);
    }

    state.inGame = true;
    state.paused = false;
    lobbyOverlay.classList.add('hidden');
    pauseOverlay.classList.add('hidden');
    hud.classList.remove('hidden');
    hudRoomEl.textContent = state.roomId;
    updateAmmoHud();
    updateVitalsHud();
    viewModelRig.equip(state.weaponId);
    showToast(`WAVE ${state.wave} — CHIBI READY!`);
    audio.playVoiceCategory('equip', 100, true);
    requestLock();
    return;
  }

  if (msg.type === 'state') {
    state.wave = msg.wave;
    state.waveQuota = msg.waveQuota;
    state.waveKills = msg.waveKills;

    // Sync NPCs
    const seenNpcs = new Set();
    for (const n of msg.npcs) {
      seenNpcs.add(n.id);
      let ent = state.npcs.get(n.id);
      if (!ent) {
        ent = createNpcMesh(n);
        ent.root.position.set(n.x, n.y, n.z);
        worldScene.add(ent.root);
        state.npcs.set(n.id, ent);
      }
      ent.targetPos.set(n.x, n.y, n.z);
      ent.targetYaw = n.yaw;
      ent.hp = n.hp;
      ent.maxHp = n.maxHp;
      const frac = Math.max(0.01, n.hp / n.maxHp);
      ent.hpFill.scale.x = frac;
      ent.hpFill.position.x = -0.33 * (1 - frac);
      ent.hpGroup.visible = n.hp < n.maxHp;
    }
    for (const [id, ent] of state.npcs.entries()) {
      if (!seenNpcs.has(id)) {
        worldScene.remove(ent.root);
        state.npcs.delete(id);
      }
    }

    // Sync Remote Players & Leaderboard Squad Card
    const seenPlayers = new Set();
    playersListEl.innerHTML = '';
    for (const p of msg.players) {
      seenPlayers.add(p.id);
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:space-between;font-size:11px;margin-top:2px;';
      row.innerHTML = `<span>${escapeHtml(p.name)}${p.id === state.playerId ? ' (You)' : ''}</span><span style="color:#fbbf24">${p.score} pts</span>`;
      playersListEl.appendChild(row);

      if (p.id === state.playerId) {
        state.score = p.score;
        state.kills = p.kills;
        continue;
      }

      let rp = state.remotePlayers.get(p.id);
      if (!rp) {
        rp = createRemotePlayerMesh(p, remoteChibiTex);
        rp.root.position.set(p.x, p.y, p.z);
        worldScene.add(rp.root);
        state.remotePlayers.set(p.id, rp);
      }
      rp.targetPos.set(p.x, p.y, p.z);
      rp.targetYaw = p.yaw;
      setRemoteWeapon(rp, p.weaponId);
    }
    for (const [id, rp] of state.remotePlayers.entries()) {
      if (!seenPlayers.has(id)) {
        worldScene.remove(rp.root);
        state.remotePlayers.delete(id);
      }
    }

    hudWaveEl.textContent = state.wave;
    hudWaveProgEl.textContent = `${state.waveKills} / ${state.waveQuota}`;
    hudAliveEl.textContent = state.npcs.size;
    hudScoreEl.textContent = state.score;
    return;
  }

  if (msg.type === 'npc_spawn') {
    if (!state.npcs.has(msg.npc.id)) {
      const ent = createNpcMesh(msg.npc);
      ent.root.position.set(msg.npc.x, msg.npc.y, msg.npc.z);
      worldScene.add(ent.root);
      state.npcs.set(msg.npc.id, ent);
    }
    return;
  }

  if (msg.type === 'npc_shoot') {
    spawnTracer(
      new THREE.Vector3(msg.from[0], msg.from[1], msg.from[2]),
      new THREE.Vector3(msg.to[0], msg.to[1], msg.to[2]),
      0xff5555
    );
    return;
  }

  if (msg.type === 'remote_shoot') {
    spawnTracer(
      new THREE.Vector3(msg.from[0], msg.from[1], msg.from[2]),
      new THREE.Vector3(msg.to[0], msg.to[1], msg.to[2]),
      0xffd080
    );
    return;
  }

  if (msg.type === 'npc_killed') {
    const existing = state.npcs.get(msg.npcId);
    const yaw = existing ? existing.root.rotation.y : 0;
    if (existing) {
      worldScene.remove(existing.root);
      state.npcs.delete(msg.npcId);
    }
    const corpse = createCorpseCollapse(msg.x, msg.y, msg.z, yaw, msg.cls);
    worldScene.add(corpse.group);
    state.corpses.push(corpse);

    const wName = (WEAPONS[msg.weaponId]?.name || 'Weapon').split(' ')[0];
    pushKillfeed(`${msg.killerName} [${wName}]${msg.headshot ? ' 🎯HS' : ''} ${msg.cls}`);

    if (msg.killerId === state.playerId) {
      viewModelRig.triggerKill();
      audio.playVoiceCategory('kill', 550, true);
    }
    return;
  }

  if (msg.type === 'wave_clear') {
    showToast(`WAVE ${msg.wave} CLEARED! NEXT WAVE SOON ✨`);
    audio.playVoiceCategory('kill', 200, true);
    return;
  }

  if (msg.type === 'wave_start') {
    showToast(`WAVE ${msg.wave} — ${msg.quota} ENEMIES INBOUND!`);
    return;
  }

  if (msg.type === 'player_damaged') {
    state.hp = msg.hp;
    updateVitalsHud();
    damageVignette.style.opacity = '0.9';
    setTimeout(() => (damageVignette.style.opacity = '0'), 220);
    audio.playVoiceCategory('hurt', 1100, false);
    if (state.hp <= 0) {
      showToast('DOWN! RESPAWNING...');
    }
    return;
  }

  if (msg.type === 'player_respawn') {
    state.hp = msg.hp;
    state.pos.set(msg.x, 0, msg.z);
    state.vel.set(0, 0, 0);
    chunkWorld.ensureImmediateChunks(state.pos.x, state.pos.z);
    updateVitalsHud();
    showToast('BACK IN ACTION! ♡');
    return;
  }

  if (msg.type === 'pickup_spawn') {
    spawnPickupVisual(msg.pickup);
    return;
  }

  if (msg.type === 'pickup_remove') {
    const pk = state.pickups.get(msg.pickupId);
    if (pk) {
      worldScene.remove(pk.mesh);
      state.pickups.delete(msg.pickupId);
    }
    return;
  }

  if (msg.type === 'pickup_applied') {
    state.hp = msg.hp;
    updateVitalsHud();
    if (msg.kind === 'ammo') {
      const w = WEAPONS[state.weaponId];
      state.magAmmo[state.weaponId] = w.magSize;
      updateAmmoHud();
    }
    audio.playVoiceCategory('kill', 600, false);
    return;
  }

  if (msg.type === 'chat') {
    pushChat(msg.from, msg.text);
  }
}

function spawnPickupVisual(pk) {
  if (state.pickups.has(pk.id)) return;
  const mesh = createPickupMesh(pk);
  worldScene.add(mesh);
  state.pickups.set(pk.id, { ...pk, mesh });
}

function updateVitalsHud() {
  hpNumEl.textContent = state.hp;
  hpFillEl.style.width = `${Math.max(0, state.hp)}%`;
  hpNumEl.style.color = state.hp > 50 ? '#4ade80' : state.hp > 25 ? '#fbbf24' : '#f87171';
}

// Visual Bullet Tracers & Wall Impact Sparks
function spawnTracer(from, to, colorHex = 0xffc86b) {
  const geo = new THREE.BufferGeometry().setFromPoints([from, to]);
  const mat = new THREE.LineBasicMaterial({ color: colorHex, transparent: true, opacity: 0.9 });
  const line = new THREE.Line(geo, mat);
  worldScene.add(line);
  state.tracers.push({ line, age: 0, maxAge: 0.08 });
}

function spawnImpactSpark(pos, colorHex = 0xffdf9a) {
  const mesh = new THREE.Mesh(
    new THREE.SphereGeometry(0.08, 6, 6),
    new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1 })
  );
  mesh.position.copy(pos);
  worldScene.add(mesh);
  state.sparks.push({ mesh, age: 0, maxAge: 0.18 });
}

// Shooting & Raycasting
const raycaster = new THREE.Raycaster();

function startReload() {
  const w = WEAPONS[state.weaponId];
  if (state.reloading || state.magAmmo[state.weaponId] >= w.magSize) return;
  state.reloading = true;
  state.reloadStart = performance.now();
  state.ads = false;
  reloadStatusEl.classList.remove('hidden');
  viewModelRig.triggerReload();
  audio.playReloadClick();
  audio.playVoiceCategory('reload', 800, true);
}

function fireWeapon() {
  if (!state.inGame || state.paused || state.arsenalOpen || state.hp <= 0) return;
  if (state.reloading) return;
  const w = WEAPONS[state.weaponId];
  const now = performance.now();
  if (now - state.lastShotAt < w.fireRateMs) return;

  if (state.magAmmo[state.weaponId] <= 0) {
    startReload();
    return;
  }

  state.lastShotAt = now;
  state.magAmmo[state.weaponId] -= 1;
  updateAmmoHud();
  audio.playGunshot(state.weaponId);
  viewModelRig.triggerShot(state.weaponId);

  // Cute Yaaaaaaa! voice trigger on fire start & sustained burst
  if (now - state.fireBurstStart < 140) {
    audio.playVoiceCategory('fireStart', 750, false);
  } else {
    audio.playVoiceCategory('sustain', 1750, false);
  }

  // Camera recoil kick
  state.pitch = Math.min(Math.PI * 0.48, state.pitch + w.recoilPitch);
  state.yaw += (Math.random() - 0.5) * w.recoilYaw;

  const movingHoriz = Math.hypot(state.vel.x, state.vel.z) > 0.6;
  const spread = state.ads ? w.spreadAds : (movingHoriz ? w.spreadMove : w.spreadBase);

  // Compute muzzle origin in world space for crisp tracer start
  const rightVec = new THREE.Vector3(1, 0, 0).applyEuler(camera.rotation);
  const upVec = new THREE.Vector3(0, 1, 0).applyEuler(camera.rotation);
  const fwdVec = new THREE.Vector3(0, 0, -1).applyEuler(camera.rotation);
  const barrelStart = camera.position
    .clone()
    .addScaledVector(rightVec, state.ads ? 0.03 : 0.22)
    .addScaledVector(upVec, -0.14)
    .addScaledVector(fwdVec, 0.55);

  const npcHitMeshes = [];
  for (const npc of state.npcs.values()) {
    for (const m of npc.hitMeshes) npcHitMeshes.push(m);
  }

  let anyHit = false;
  let anyHead = false;
  let lastEndPoint = null;

  for (let p = 0; p < w.pellets; p++) {
    const dir = fwdVec.clone();
    dir.x += (Math.random() - 0.5) * 2 * spread;
    dir.y += (Math.random() - 0.5) * 2 * spread;
    dir.z += (Math.random() - 0.5) * 2 * spread;
    dir.normalize();

    const wallDist = chunkWorld.raycastWallDistance(camera.position, dir, w.range);
    raycaster.set(camera.position, dir);
    raycaster.far = wallDist;
    const hits = raycaster.intersectObjects(npcHitMeshes, false);

    let endPoint;
    if (hits.length > 0 && hits[0].distance <= wallDist) {
      const hit = hits[0];
      endPoint = hit.point;
      const { npcId, isHead } = hit.object.userData;
      anyHit = true;
      if (isHead) anyHead = true;
      spawnImpactSpark(endPoint, isHead ? 0xff477e : 0xffe066);
      if (state.ws && state.ws.readyState === 1) {
        state.ws.send(JSON.stringify({ type: 'hit_npc', npcId, weaponId: state.weaponId, headshot: isHead }));
      }
    } else {
      endPoint = camera.position.clone().addScaledVector(dir, wallDist);
      if (wallDist < w.range) {
        spawnImpactSpark(endPoint, 0xebd2a9);
      }
    }
    lastEndPoint = endPoint;
    spawnTracer(barrelStart, endPoint, w.tracerColor);
  }

  if (anyHit) {
    audio.playHitmarker(anyHead);
    hitmarkerEl.classList.add('active');
    hitmarkerEl.classList.toggle('head', anyHead);
    setTimeout(() => hitmarkerEl.classList.remove('active'), 110);
  }

  if (lastEndPoint && state.ws && state.ws.readyState === 1) {
    state.ws.send(
      JSON.stringify({
        type: 'player_shoot',
        from: [barrelStart.x, barrelStart.y, barrelStart.z],
        to: [lastEndPoint.x, lastEndPoint.y, lastEndPoint.z]
      })
    );
  }

  if (state.magAmmo[state.weaponId] <= 0) {
    setTimeout(() => {
      if (state.magAmmo[state.weaponId] <= 0 && !state.reloading) startReload();
    }, 120);
  }
}

// Pointer Lock & Input Listeners
function requestLock() {
  if (document.pointerLockElement !== canvas && canvas.requestPointerLock) {
    try {
      const maybePromise = canvas.requestPointerLock();
      if (maybePromise && typeof maybePromise.catch === 'function') {
        maybePromise.catch(() => {});
      }
    } catch {}
  }
}

document.addEventListener('pointerlockchange', () => {
  const locked = document.pointerLockElement === canvas;
  if (state.inGame && !state.paused && !state.arsenalOpen && !state.chatting) {
    clickToLockBanner.classList.toggle('hidden', locked);
  } else {
    clickToLockBanner.classList.add('hidden');
  }
});

canvas.addEventListener('mousedown', (e) => {
  if (!state.inGame || state.paused || state.arsenalOpen || state.chatting) return;
  audio.init();
  if (document.pointerLockElement !== canvas) {
    requestLock();
  }
  if (e.button === 0) {
    state.shooting = true;
    state.fireBurstStart = performance.now();
    fireWeapon();
  } else if (e.button === 2) {
    state.ads = true;
  }
});

window.addEventListener('mouseup', (e) => {
  if (e.button === 0) {
    if (state.shooting && performance.now() - state.fireBurstStart > 180) {
      audio.playVoiceCategory('recover', 1800, false);
    }
    state.shooting = false;
  } else if (e.button === 2) {
    state.ads = false;
  }
});

window.addEventListener('contextmenu', (e) => {
  if (state.inGame) e.preventDefault();
});

window.addEventListener('mousemove', (e) => {
  if (!state.inGame || state.paused || state.arsenalOpen || state.chatting) return;
  if (document.pointerLockElement === canvas) {
    const w = WEAPONS[state.weaponId];
    const adsScale = state.ads ? (w.isSniper ? 0.34 : 0.65) : 1.0;
    const sens = 0.0022 * state.sensitivity * adsScale;
    state.yaw -= e.movementX * sens;
    state.pitch = THREE.MathUtils.clamp(state.pitch - e.movementY * sens, -Math.PI * 0.47, Math.PI * 0.47);
  }
});

window.addEventListener('wheel', (e) => {
  if (!state.inGame || state.paused || state.arsenalOpen) return;
  const idx = WEAPON_ORDER.indexOf(state.weaponId);
  const next = (idx + (e.deltaY > 0 ? 1 : -1) + WEAPON_ORDER.length) % WEAPON_ORDER.length;
  equipWeapon(WEAPON_ORDER[next]);
});

function togglePause(force) {
  state.paused = force !== undefined ? force : !state.paused;
  pauseOverlay.classList.toggle('hidden', !state.paused);
  if (state.paused) {
    state.shooting = false;
    state.ads = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  } else {
    requestLock();
  }
}

function toggleArsenal(force) {
  state.arsenalOpen = force !== undefined ? force : !state.arsenalOpen;
  arsenalOverlay.classList.toggle('hidden', !state.arsenalOpen);
  if (state.arsenalOpen) {
    state.shooting = false;
    state.ads = false;
    if (document.pointerLockElement === canvas) document.exitPointerLock();
  }
}

window.addEventListener('keydown', (e) => {
  if (state.chatting) {
    if (e.key === 'Escape') {
      state.chatting = false;
      chatInputWrap.classList.add('hidden');
      requestLock();
    }
    return;
  }

  keys.add(e.code);
  if (!state.inGame) return;

  if (e.code === 'Escape' || e.code === 'KeyP') {
    if (state.arsenalOpen) toggleArsenal(false);
    else togglePause();
  } else if (e.code === 'KeyB' || e.code === 'Tab') {
    e.preventDefault();
    toggleArsenal();
  } else if (e.code === 'KeyR') {
    startReload();
  } else if (e.code === 'KeyM') {
    const muted = audio.toggleMute();
    showToast(muted ? 'Audio Muted 🔇' : 'Chibi Voice On 🔊');
  } else if (e.code === 'KeyT') {
    e.preventDefault();
    state.chatting = true;
    chatInputWrap.classList.remove('hidden');
    if (document.pointerLockElement === canvas) document.exitPointerLock();
    chatInput.focus();
  } else if (e.code.startsWith('Digit')) {
    const num = Number(e.code.replace('Digit', ''));
    if (num >= 1 && num <= WEAPON_ORDER.length) {
      equipWeapon(WEAPON_ORDER[num - 1]);
    }
  } else if (e.code === 'KeyQ') {
    const idx = WEAPON_ORDER.indexOf(state.weaponId);
    equipWeapon(WEAPON_ORDER[(idx + 1) % WEAPON_ORDER.length]);
  }
});

window.addEventListener('keyup', (e) => {
  keys.delete(e.code);
});

chatInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') {
    const txt = chatInput.value.trim();
    if (txt && state.ws && state.ws.readyState === 1) {
      state.ws.send(JSON.stringify({ type: 'chat', text: txt }));
    }
    chatInput.value = '';
    state.chatting = false;
    chatInputWrap.classList.add('hidden');
    requestLock();
  }
});

// UI Button Bindings
document.getElementById('btn-play-public').onclick = () => {
  connectAndPlay(roomCodeInput.value.trim() || 'COURTYARD-1', true);
};
document.getElementById('btn-play-solo').onclick = () => {
  const soloCode = `SOLO-${Math.floor(1000 + Math.random() * 8999)}`;
  connectAndPlay(soloCode, false);
};
document.getElementById('btn-resume').onclick = () => togglePause(false);
document.getElementById('btn-close-arsenal').onclick = () => {
  toggleArsenal(false);
  requestLock();
};
document.getElementById('btn-submit-score').onclick = async () => {
  try {
    await fetch('/api/leaderboard', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: state.callsign,
        score: state.score,
        kills: state.kills,
        wave: state.wave
      })
    });
  } catch {}
  state.inGame = false;
  state.paused = false;
  if (state.ws) {
    try { state.ws.close(); } catch {}
  }
  hud.classList.add('hidden');
  pauseOverlay.classList.add('hidden');
  clickToLockBanner.classList.add('hidden');
  lobbyOverlay.classList.remove('hidden');
  refreshLobbyData();
};

sensSlider.oninput = () => {
  state.sensitivity = Number(sensSlider.value);
  sensValEl.textContent = state.sensitivity.toFixed(1);
};

window.addEventListener('resize', () => {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  vmCamera.aspect = window.innerWidth / window.innerHeight;
  vmCamera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
});

// Minimap & Chunk Grid Drawing
function drawMinimap(centerCx, centerCz) {
  const w = minimapCanvas.width;
  const h = minimapCanvas.height;
  const ctx = minimapCtx;
  ctx.clearRect(0, 0, w, h);

  const scale = 2.05; // pixels per meter (~88m radar view)
  const midX = w * 0.5;
  const midY = h * 0.5;

  ctx.save();
  ctx.translate(midX, midY);
  ctx.rotate(state.yaw); // rotate radar with player facing up!

  // Chunk boundaries
  ctx.strokeStyle = 'rgba(255, 190, 215, 0.16)';
  ctx.lineWidth = 1;
  for (let dcx = -2; dcx <= 2; dcx++) {
    const wx = (centerCx + dcx) * CHUNK_SIZE - state.pos.x;
    ctx.beginPath();
    ctx.moveTo(wx * scale, -140);
    ctx.lineTo(wx * scale, 140);
    ctx.stroke();
  }
  for (let dcz = -2; dcz <= 2; dcz++) {
    const wz = (centerCz + dcz) * CHUNK_SIZE - state.pos.z;
    ctx.beginPath();
    ctx.moveTo(-140, wz * scale);
    ctx.lineTo(140, wz * scale);
    ctx.stroke();
  }

  // Nearby chunk walls/crates
  const boxes = chunkWorld.getNearbyBoxes(state.pos.x, state.pos.z, 2);
  for (const b of boxes) {
    const rx = (b.x - state.pos.x) * scale;
    const rz = (b.z - state.pos.z) * scale;
    if (Math.abs(rx) > 120 || Math.abs(rz) > 120) continue;
    ctx.fillStyle = b.mat === 'crate' ? '#b07b48' : '#d5b27f';
    ctx.fillRect(rx - (b.w * scale) * 0.5, rz - (b.d * scale) * 0.5, b.w * scale, b.d * scale);
  }

  // Pickups
  for (const pk of state.pickups.values()) {
    const rx = (pk.x - state.pos.x) * scale;
    const rz = (pk.z - state.pos.z) * scale;
    ctx.fillStyle = pk.kind === 'heal' ? '#34d399' : '#fbbf24';
    ctx.beginPath();
    ctx.arc(rx, rz, 3, 0, Math.PI * 2);
    ctx.fill();
  }

  // Remote Players
  for (const rp of state.remotePlayers.values()) {
    const rx = (rp.root.position.x - state.pos.x) * scale;
    const rz = (rp.root.position.z - state.pos.z) * scale;
    ctx.fillStyle = '#38bdf8';
    ctx.beginPath();
    ctx.arc(rx, rz, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  // Enemies
  for (const npc of state.npcs.values()) {
    const rx = (npc.root.position.x - state.pos.x) * scale;
    const rz = (npc.root.position.z - state.pos.z) * scale;
    const clampedX = Math.max(-84, Math.min(84, rx));
    const clampedZ = Math.max(-84, Math.min(84, rz));
    ctx.fillStyle = '#ff4757';
    ctx.beginPath();
    ctx.arc(clampedX, clampedZ, 4, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();

  // Player FOV triangle at center
  ctx.fillStyle = 'rgba(255, 158, 201, 0.22)';
  ctx.beginPath();
  ctx.moveTo(midX, midY);
  ctx.lineTo(midX - 24, midY - 46);
  ctx.lineTo(midX + 24, midY - 46);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = '#ff9ec9';
  ctx.beginPath();
  ctx.arc(midX, midY, 4.5, 0, Math.PI * 2);
  ctx.fill();
}

// Main 60FPS Frame Loop
let prevTime = performance.now();

function animate(now) {
  requestAnimationFrame(animate);
  const dt = Math.min(0.05, (now - prevTime) / 1000);
  prevTime = now;

  if (!state.inGame) {
    // Gentle idle orbital preview behind lobby
    const t = now * 0.0002;
    camera.position.set(Math.cos(t) * 14, 7.5, Math.sin(t) * 14);
    camera.lookAt(0, 1.5, 0);
    chunkWorld.ensureImmediateChunks(0, 0);
    renderer.clear();
    renderer.render(worldScene, camera);
    return;
  }

  // Movement & Physics
  let strafeInput = 0;
  let fwdInput = 0;
  if (!state.paused && !state.arsenalOpen && !state.chatting && state.hp > 0) {
    if (keys.has('KeyW')) fwdInput += 1;
    if (keys.has('KeyS')) fwdInput -= 1;
    if (keys.has('KeyA')) strafeInput -= 1;
    if (keys.has('KeyD')) strafeInput += 1;
    // Optional keyboard look via Arrow keys (great if playing on trackpad or sandboxed view)
    if (keys.has('ArrowLeft')) state.yaw += 1.9 * dt;
    if (keys.has('ArrowRight')) state.yaw -= 1.9 * dt;
    if (keys.has('ArrowUp')) state.pitch = Math.min(Math.PI * 0.47, state.pitch + 1.4 * dt);
    if (keys.has('ArrowDown')) state.pitch = Math.max(-Math.PI * 0.47, state.pitch - 1.4 * dt);
    state.crouching = keys.has('ControlLeft') || keys.has('ControlRight') || keys.has('KeyC');
  }

  const sprinting = keys.has('ShiftLeft') && fwdInput > 0 && !state.crouching && !state.ads;
  const maxSpeed = state.crouching ? 3.5 : (sprinting ? 9.5 : 6.3);

  const forwardX = -Math.sin(state.yaw);
  const forwardZ = -Math.cos(state.yaw);
  const rightX = Math.cos(state.yaw);
  const rightZ = -Math.sin(state.yaw);

  let wishX = forwardX * fwdInput + rightX * strafeInput;
  let wishZ = forwardZ * fwdInput + rightZ * strafeInput;
  const wishLen = Math.hypot(wishX, wishZ);
  if (wishLen > 0) {
    wishX /= wishLen;
    wishZ /= wishLen;
  }

  const accel = state.grounded ? 14 : 4;
  state.vel.x += (wishX * maxSpeed - state.vel.x) * Math.min(1, dt * accel);
  state.vel.z += (wishZ * maxSpeed - state.vel.z) * Math.min(1, dt * accel);

  if (keys.has('Space') && state.grounded && !state.paused && !state.chatting && state.hp > 0) {
    state.vel.y = 7.4;
    state.grounded = false;
  }
  state.vel.y -= 20.0 * dt;

  const eyeHeight = state.crouching ? 1.12 : 1.66;
  const stepVec = new THREE.Vector3(state.vel.x * dt, 0, state.vel.z * dt);
  const groundY = chunkWorld.resolvePlayerMovement(state.pos, stepVec, 0.42, eyeHeight + 0.12);

  state.pos.y += state.vel.y * dt;
  if (state.pos.y <= groundY) {
    state.pos.y = groundY;
    state.vel.y = 0;
    state.grounded = true;
  } else {
    state.grounded = false;
  }

  // Footsteps
  const horizSpeed = Math.hypot(state.vel.x, state.vel.z);
  if (state.grounded && horizSpeed > 1.4) {
    state.footstepTimer -= dt;
    if (state.footstepTimer <= 0) {
      audio.playFootstep();
      state.footstepTimer = sprinting ? 0.30 : 0.43;
    }
  }

  // Chunk Streaming Update (loads/unloads 32m x 32m chunks seamlessly!)
  const chunkInfo = chunkWorld.update(state.pos.x, state.pos.z, 3);
  chunkCoordsEl.textContent = `(${chunkInfo.cx}, ${chunkInfo.cz})`;
  chunkCountEl.textContent = chunkInfo.loadedCount;
  chunkDistrictEl.textContent = chunkInfo.district;

  // Move directional sun shadow box with player across the 4km world
  sunLight.position.set(state.pos.x + 28, state.pos.y + 44, state.pos.z + 22);
  sunLight.target.position.copy(state.pos);
  sunLight.target.updateMatrixWorld();

  // Camera transform & ADS FOV
  const w = WEAPONS[state.weaponId];
  const targetFov = state.ads && !state.reloading ? w.adsFov : 72;
  if (Math.abs(camera.fov - targetFov) > 0.05) {
    camera.fov += (targetFov - camera.fov) * Math.min(1, dt * 15);
    camera.updateProjectionMatrix();
  }

  const showScope = Boolean(w.isSniper && state.ads && camera.fov < 36);
  sniperScope.classList.toggle('hidden', !showScope);
  crosshair.classList.toggle('hidden', showScope);

  // Dynamic crosshair spread expansion
  const chSpread = 12 + (horizSpeed > 0.8 ? 8 : 0) + (state.shooting ? 6 : 0) - (state.ads ? 7 : 0);
  crosshair.style.width = `${chSpread * 2 + 12}px`;
  crosshair.style.height = `${chSpread * 2 + 12}px`;

  camera.position.set(state.pos.x, state.pos.y + eyeHeight, state.pos.z);
  camera.rotation.order = 'YXZ';
  camera.rotation.set(state.pitch, state.yaw, 0);

  // Reload progression
  let reloadFrac = 0;
  if (state.reloading) {
    reloadFrac = (now - state.reloadStart) / w.reloadMs;
    if (reloadFrac >= 1) {
      state.reloading = false;
      state.magAmmo[state.weaponId] = w.magSize;
      reloadStatusEl.classList.add('hidden');
      updateAmmoHud();
    }
  }

  // Automatic fire hold
  if (state.shooting && w.auto) {
    fireWeapon();
  }

  // Check if an enemy is roughly ahead so chibi can point & alert ("Ah! Acchi!")
  let enemyHintAngle = 0;
  let spottedClose = false;
  for (const npc of state.npcs.values()) {
    const dx = npc.root.position.x - state.pos.x;
    const dz = npc.root.position.z - state.pos.z;
    const dist = Math.hypot(dx, dz);
    if (dist < 40) {
      const dot = dx * forwardX + dz * forwardZ;
      if (dot / Math.max(0.1, dist) > 0.72) {
        const cross = dx * forwardZ - dz * forwardX;
        enemyHintAngle = cross / Math.max(1, dist);
        if (dist < 26 && !state.shooting) spottedClose = true;
        break;
      }
    }
  }
  if (spottedClose && now - state.lastSpotAt > 7500) {
    state.lastSpotAt = now;
    audio.playVoiceCategory('spot', 2500, false);
  }

  // Update Viewmodel + Perched Chibi
  viewModelRig.update(dt, {
    movingSpeed: horizSpeed,
    isFiring: state.shooting,
    isAds: state.ads,
    isGrounded: state.grounded,
    strafeInput,
    reloadFrac,
    reloading: state.reloading,
    enemyHintAngle
  });

  // Interpolate NPCs & Stride Animation
  for (const npc of state.npcs.values()) {
    const prevX = npc.root.position.x;
    const prevZ = npc.root.position.z;
    npc.root.position.lerp(npc.targetPos, Math.min(1, dt * 11));
    const moved = Math.hypot(npc.root.position.x - prevX, npc.root.position.z - prevZ);
    if (moved > 0.004) {
      npc.stride += dt * 12;
      npc.leftLeg.rotation.x = Math.sin(npc.stride) * 0.55;
      npc.rightLeg.rotation.x = -Math.sin(npc.stride) * 0.55;
    } else {
      npc.leftLeg.rotation.x *= 0.85;
      npc.rightLeg.rotation.x *= 0.85;
    }
    // Shortest-angle yaw lerp
    let dy = npc.targetYaw - npc.root.rotation.y;
    while (dy > Math.PI) dy -= Math.PI * 2;
    while (dy < -Math.PI) dy += Math.PI * 2;
    npc.root.rotation.y += dy * Math.min(1, dt * 10);
    npc.hpGroup.lookAt(camera.position);
  }

  // Interpolate Remote Players
  for (const rp of state.remotePlayers.values()) {
    rp.root.position.lerp(rp.targetPos, Math.min(1, dt * 12));
    rp.root.rotation.y = rp.targetYaw + Math.PI;
  }

  // Update Falling Corpses
  for (let i = state.corpses.length - 1; i >= 0; i--) {
    const c = state.corpses[i];
    c.age += dt;
    const fallT = Math.min(1, c.age / 0.35);
    c.pivot.rotation.x = -fallT * (Math.PI * 0.48);
    if (c.age > 2.2) {
      const alpha = Math.max(0, 1 - (c.age - 2.2) / 0.6);
      for (const m of c.mats) m.opacity = alpha;
    }
    if (c.age > 2.8) {
      worldScene.remove(c.group);
      state.corpses.splice(i, 1);
    }
  }

  // Pickups rotation & collection
  for (const [id, pk] of state.pickups.entries()) {
    pk.mesh.rotation.y += dt * 2.4;
    pk.mesh.position.y = 0.52 + Math.sin(now * 0.005) * 0.10;
    if (Math.hypot(pk.x - state.pos.x, pk.z - state.pos.z) < 1.65) {
      if (state.ws && state.ws.readyState === 1) {
        state.ws.send(JSON.stringify({ type: 'collect_pickup', pickupId: id }));
      }
      worldScene.remove(pk.mesh);
      state.pickups.delete(id);
    }
  }

  // Tracers & Sparks cleanup
  for (let i = state.tracers.length - 1; i >= 0; i--) {
    const tr = state.tracers[i];
    tr.age += dt;
    tr.line.material.opacity = Math.max(0, 1 - tr.age / tr.maxAge);
    if (tr.age >= tr.maxAge) {
      worldScene.remove(tr.line);
      tr.line.geometry.dispose();
      tr.line.material.dispose();
      state.tracers.splice(i, 1);
    }
  }
  for (let i = state.sparks.length - 1; i >= 0; i--) {
    const sp = state.sparks[i];
    sp.age += dt;
    sp.mesh.scale.setScalar(1 + sp.age * 4);
    sp.mesh.material.opacity = Math.max(0, 1 - sp.age / sp.maxAge);
    if (sp.age >= sp.maxAge) {
      worldScene.remove(sp.mesh);
      sp.mesh.geometry.dispose();
      sp.mesh.material.dispose();
      state.sparks.splice(i, 1);
    }
  }

  // Network player state update (20Hz)
  if (state.ws && state.ws.readyState === 1 && now - state.lastNetSent > 50) {
    state.lastNetSent = now;
    state.ws.send(
      JSON.stringify({
        type: 'player_update',
        x: state.pos.x,
        y: state.pos.y,
        z: state.pos.z,
        yaw: state.yaw,
        pitch: state.pitch,
        weaponId: state.weaponId,
        shooting: state.shooting,
        crouch: state.crouching
      })
    );
  }

  drawMinimap(chunkInfo.cx, chunkInfo.cz);

  // Dual Pass Render: World first, then clear depth and draw FPS Gun + Chibi Companion!
  renderer.clear();
  renderer.render(worldScene, camera);
  renderer.clearDepth();
  renderer.render(vmScene, vmCamera);
}

// Expose harmless inspection hook for debugging & test verification
window.__CHIBI_FPS__ = {
  getState: () => ({
    inGame: state.inGame,
    roomId: state.roomId,
    weaponId: state.weaponId,
    pos: { x: state.pos.x, y: state.pos.y, z: state.pos.z },
    chunk: worldToChunk(state.pos.x, state.pos.z),
    loadedChunks: chunkWorld.loaded.size,
    totalChunksBuilt: chunkWorld.totalChunksBuilt,
    district: chunkWorld.lastDistrictName,
    npcsAlive: state.npcs.size,
    chibiPose: viewModelRig.pose,
    hp: state.hp,
    score: state.score,
    kills: state.kills,
    wave: state.wave
  }),
  equipWeapon,
  teleportTest: (x, z) => {
    state.pos.set(x, 0, z);
    chunkWorld.ensureImmediateChunks(x, z);
  }
};

renderWeaponPickers();
refreshLobbyData();
setInterval(() => {
  if (!state.inGame) refreshLobbyData();
}, 5000);
requestAnimationFrame(animate);
