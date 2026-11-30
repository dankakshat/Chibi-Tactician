import * as THREE from '/vendor/three/build/three.module.js';
import {
  CHUNK_SIZE,
  WORLD_HALF_CHUNKS,
  getChunkData,
  worldToChunk,
  chunkKey
} from '/shared/worldGen.js';

const LOAD_RADIUS = 3;   // 7x7 = 49 active chunks live around player
const UNLOAD_RADIUS = 4; // unload beyond 9x9 radius

// Merge an array of BufferGeometries (positions + normals + uvs) into one fast geometry
function mergeGeometries(geos) {
  if (geos.length === 0) return null;
  let totalVerts = 0;
  let totalIndices = 0;
  for (const g of geos) {
    totalVerts += g.attributes.position.count;
    totalIndices += g.index ? g.index.count : g.attributes.position.count;
  }

  const positions = new Float32Array(totalVerts * 3);
  const normals = new Float32Array(totalVerts * 3);
  const uvs = new Float32Array(totalVerts * 2);
  const indices = new Uint32Array(totalIndices);

  let vOff = 0;
  let iOff = 0;
  for (const g of geos) {
    const pos = g.attributes.position;
    const norm = g.attributes.normal;
    const uv = g.attributes.uv;
    positions.set(pos.array, vOff * 3);
    normals.set(norm.array, vOff * 3);
    if (uv) uvs.set(uv.array, vOff * 2);

    if (g.index) {
      const idxArr = g.index.array;
      for (let i = 0; i < idxArr.length; i++) {
        indices[iOff + i] = idxArr[i] + vOff;
      }
      iOff += idxArr.length;
    } else {
      for (let i = 0; i < pos.count; i++) {
        indices[iOff + i] = vOff + i;
      }
      iOff += pos.count;
    }
    vOff += pos.count;
    g.dispose();
  }

  const merged = new THREE.BufferGeometry();
  merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
  merged.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  merged.setIndex(new THREE.BufferAttribute(indices, 1));
  return merged;
}

export class ChunkWorld {
  constructor(scene, materials, seed = 2026) {
    this.scene = scene;
    this.materials = materials;
    this.seed = seed;
    this.loaded = new Map(); // key -> { cx, cz, data, group, geometries }
    this.queue = [];
    this.queuedKeys = new Set();
    this.currentCenter = { cx: 99999, cz: 99999 };
    this.lastDistrictName = 'Mirage Sun Courtyard';
    this.totalChunksBuilt = 0;
  }

  reset(seed) {
    for (const key of [...this.loaded.keys()]) {
      this.unloadChunk(key);
    }
    this.queue = [];
    this.queuedKeys.clear();
    this.seed = seed;
    this.currentCenter = { cx: 99999, cz: 99999 };
  }

  update(playerX, playerZ, maxBuildPerFrame = 3) {
    const { cx, cz } = worldToChunk(playerX, playerZ);
    if (cx !== this.currentCenter.cx || cz !== this.currentCenter.cz) {
      this.currentCenter = { cx, cz };
      // Unload out-of-range chunks
      for (const [key, entry] of this.loaded.entries()) {
        if (Math.abs(entry.cx - cx) > UNLOAD_RADIUS || Math.abs(entry.cz - cz) > UNLOAD_RADIUS) {
          this.unloadChunk(key);
        }
      }
      // Queue missing chunks sorted nearest-first
      const needed = [];
      for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
        for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) {
          const ncx = cx + dx;
          const ncz = cz + dz;
          if (Math.abs(ncx) > WORLD_HALF_CHUNKS || Math.abs(ncz) > WORLD_HALF_CHUNKS) continue;
          const key = chunkKey(ncx, ncz);
          if (!this.loaded.has(key) && !this.queuedKeys.has(key)) {
            needed.push({ cx: ncx, cz: ncz, dist: dx * dx + dz * dz, key });
          }
        }
      }
      needed.sort((a, b) => a.dist - b.dist);
      for (const item of needed) {
        this.queue.push(item);
        this.queuedKeys.add(item.key);
      }
    }

    let built = 0;
    while (this.queue.length > 0 && built < maxBuildPerFrame) {
      const next = this.queue.shift();
      this.queuedKeys.delete(next.key);
      if (
        Math.abs(next.cx - this.currentCenter.cx) <= UNLOAD_RADIUS &&
        Math.abs(next.cz - this.currentCenter.cz) <= UNLOAD_RADIUS &&
        !this.loaded.has(next.key)
      ) {
        this.buildChunk(next.cx, next.cz);
        built++;
      }
    }

    const curEntry = this.loaded.get(chunkKey(cx, cz));
    if (curEntry) {
      this.lastDistrictName = curEntry.data.district.name;
    }
    return { cx, cz, loadedCount: this.loaded.size, district: this.lastDistrictName };
  }

  ensureImmediateChunks(playerX, playerZ) {
    this.update(playerX, playerZ, 64);
  }

  buildChunk(cx, cz) {
    const key = chunkKey(cx, cz);
    const data = getChunkData(cx, cz, this.seed);
    const group = new THREE.Group();
    const geosToDispose = [];

    // Ground plane for chunk
    const floorGeo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE);
    floorGeo.rotateX(-Math.PI / 2);
    const floorMesh = new THREE.Mesh(floorGeo, this.materials.floor);
    floorMesh.position.set(data.originX, 0, data.originZ);
    floorMesh.receiveShadow = true;
    group.add(floorMesh);
    geosToDispose.push(floorGeo);

    // Group boxes by material for batched geometry
    const buckets = new Map();
    const pushGeo = (matKey, g) => {
      if (!buckets.has(matKey)) buckets.set(matKey, []);
      buckets.get(matKey).push(g);
    };

    for (const b of data.boxes) {
      const g = new THREE.BoxGeometry(b.w, b.h, b.d);
      // Scale UVs roughly to world units so masonry doesn't stretch weirdly!
      const uv = g.attributes.uv;
      const norm = g.attributes.normal;
      for (let i = 0; i < uv.count; i++) {
        const nx = Math.abs(norm.getX(i));
        const ny = Math.abs(norm.getY(i));
        let su = b.w / 3.0;
        let sv = b.h / 3.0;
        if (nx > 0.5) {
          su = b.d / 3.0;
          sv = b.h / 3.0;
        } else if (ny > 0.5) {
          su = b.w / 3.0;
          sv = b.d / 3.0;
        }
        if (b.mat === 'crate' || b.mat.startsWith('container')) {
          su = 1;
          sv = 1;
        }
        uv.setXY(i, uv.getX(i) * su, uv.getY(i) * sv);
      }
      g.translate(b.x, b.y, b.z);
      pushGeo(b.mat, g);
    }

    // Visual props (arches with grounded pillars, awnings, palm trees)
    for (const p of data.props) {
      if (p.type === 'arch') {
        const pillarH = p.height - 1.3;
        const halfSpan = p.width * 0.5 + 0.6;
        const gTop = new THREE.BoxGeometry(p.width + 2.4, 1.35, 1.8);
        gTop.translate(p.x, p.height - 0.65, p.z);
        const gL = new THREE.BoxGeometry(1.2, pillarH, 1.8);
        gL.translate(p.x - halfSpan, pillarH * 0.5, p.z);
        const gR = new THREE.BoxGeometry(1.2, pillarH, 1.8);
        gR.translate(p.x + halfSpan, pillarH * 0.5, p.z);
        pushGeo('sandstone', gTop);
        pushGeo('sandstone', gL);
        pushGeo('sandstone', gR);
      } else if (p.type === 'awning') {
        const awGeo = new THREE.BoxGeometry(4.2, 0.12, 2.2);
        awGeo.rotateX(0.28);
        awGeo.translate(p.x, 3.25, p.z);
        const awMat = new THREE.MeshLambertMaterial({ color: p.color });
        const awMesh = new THREE.Mesh(awGeo, awMat);
        awMesh.castShadow = true;
        group.add(awMesh);
        geosToDispose.push(awGeo);
      } else if (p.type === 'palm') {
        const trunkH = 4.8 * p.scale;
        const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, trunkH, 7);
        trunkGeo.translate(p.x, trunkH * 0.5, p.z);
        pushGeo('trunk', trunkGeo);
        for (let k = 0; k < 6; k++) {
          const ang = (k / 6) * Math.PI * 2;
          const leafGeo = new THREE.ConeGeometry(0.55 * p.scale, 2.5 * p.scale, 4);
          leafGeo.rotateZ(1.18);
          leafGeo.rotateY(ang);
          leafGeo.translate(p.x + Math.cos(ang) * 0.9, trunkH - 0.1, p.z + Math.sin(ang) * 0.9);
          pushGeo('foliage', leafGeo);
        }
      }
    }

    for (const [matKey, list] of buckets.entries()) {
      const merged = mergeGeometries(list);
      if (!merged) continue;
      const mat = this.materials[matKey] || this.materials.sandstone;
      const mesh = new THREE.Mesh(merged, mat);
      mesh.castShadow = true;
      mesh.receiveShadow = true;
      group.add(mesh);
      geosToDispose.push(merged);
    }

    this.scene.add(group);
    this.loaded.set(key, { cx, cz, data, group, geometries: geosToDispose });
    this.totalChunksBuilt++;
  }

  unloadChunk(key) {
    const entry = this.loaded.get(key);
    if (!entry) return;
    this.scene.remove(entry.group);
    for (const g of entry.geometries) g.dispose();
    this.loaded.delete(key);
  }

  getNearbyBoxes(x, z, radiusChunks = 1) {
    const { cx, cz } = worldToChunk(x, z);
    const out = [];
    for (let dx = -radiusChunks; dx <= radiusChunks; dx++) {
      for (let dz = -radiusChunks; dz <= radiusChunks; dz++) {
        const entry = this.loaded.get(chunkKey(cx + dx, cz + dz));
        if (entry) {
          const boxes = entry.data.boxes;
          for (let i = 0; i < boxes.length; i++) out.push(boxes[i]);
        }
      }
    }
    return out;
  }

  resolvePlayerMovement(pos, vel, radius = 0.42, playerHeight = 1.7) {
    const boxes = this.getNearbyBoxes(pos.x, pos.z, 1);

    // Move X
    pos.x += vel.x;
    for (const b of boxes) {
      const bMinY = b.y - b.h * 0.5;
      const bMaxY = b.y + b.h * 0.5;
      if (pos.y + 0.35 >= bMaxY || pos.y + playerHeight <= bMinY) continue;
      const hw = b.w * 0.5 + radius;
      const hd = b.d * 0.5 + radius;
      if (Math.abs(pos.x - b.x) < hw && Math.abs(pos.z - b.z) < hd) {
        if (pos.x > b.x) pos.x = b.x + hw;
        else pos.x = b.x - hw;
      }
    }

    // Move Z
    pos.z += vel.z;
    for (const b of boxes) {
      const bMinY = b.y - b.h * 0.5;
      const bMaxY = b.y + b.h * 0.5;
      if (pos.y + 0.35 >= bMaxY || pos.y + playerHeight <= bMinY) continue;
      const hw = b.w * 0.5 + radius;
      const hd = b.d * 0.5 + radius;
      if (Math.abs(pos.x - b.x) < hw && Math.abs(pos.z - b.z) < hd) {
        if (pos.z > b.z) pos.z = b.z + hd;
        else pos.z = b.z - hd;
      }
    }

    // Vertical gravity & crate/ledge landing
    let groundY = 0;
    for (const b of boxes) {
      const hw = b.w * 0.5 + radius * 0.65;
      const hd = b.d * 0.5 + radius * 0.65;
      if (Math.abs(pos.x - b.x) < hw && Math.abs(pos.z - b.z) < hd) {
        const top = b.y + b.h * 0.5;
        if (pos.y >= top - 0.5 && top > groundY) {
          groundY = top;
        }
      }
    }

    return groundY;
  }

  // Exact ray-vs-AABB distance against nearby chunk geometry so bullets stop on walls/crates!
  raycastWallDistance(origin, dir, maxDist = 240) {
    const { cx, cz } = worldToChunk(origin.x, origin.z);
    let closest = maxDist;
    for (let dx = -LOAD_RADIUS; dx <= LOAD_RADIUS; dx++) {
      for (let dz = -LOAD_RADIUS; dz <= LOAD_RADIUS; dz++) {
        const entry = this.loaded.get(chunkKey(cx + dx, cz + dz));
        if (!entry) continue;
        // Quick chunk bounding check
        const boxes = entry.data.boxes;
        for (let i = 0; i < boxes.length; i++) {
          const b = boxes[i];
          const minX = b.x - b.w * 0.5;
          const maxX = b.x + b.w * 0.5;
          const minY = b.y - b.h * 0.5;
          const maxY = b.y + b.h * 0.5;
          const minZ = b.z - b.d * 0.5;
          const maxZ = b.z + b.d * 0.5;

          let tmin = 0;
          let tmax = closest;

          if (Math.abs(dir.x) < 1e-8) {
            if (origin.x < minX || origin.x > maxX) continue;
          } else {
            let t1 = (minX - origin.x) / dir.x;
            let t2 = (maxX - origin.x) / dir.x;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) continue;
          }

          if (Math.abs(dir.y) < 1e-8) {
            if (origin.y < minY || origin.y > maxY) continue;
          } else {
            let t1 = (minY - origin.y) / dir.y;
            let t2 = (maxY - origin.y) / dir.y;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) continue;
          }

          if (Math.abs(dir.z) < 1e-8) {
            if (origin.z < minZ || origin.z > maxZ) continue;
          } else {
            let t1 = (minZ - origin.z) / dir.z;
            let t2 = (maxZ - origin.z) / dir.z;
            if (t1 > t2) [t1, t2] = [t2, t1];
            tmin = Math.max(tmin, t1);
            tmax = Math.min(tmax, t2);
            if (tmin > tmax) continue;
          }

          if (tmin > 0.05 && tmin < closest) {
            closest = tmin;
          }
        }
      }
    }
    return closest;
  }
}
