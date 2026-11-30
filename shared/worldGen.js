export const CHUNK_SIZE = 32;
export const WORLD_HALF_CHUNKS = 64; // 129 x 129 chunks => 4,128m x 4,128m explorable world

export const DISTRICTS = [
  { id: 'courtyard', name: 'Mirage Sun Courtyard', accent: '#d99b52', groundTint: '#e3c08d' },
  { id: 'bazaar', name: 'Saffron Bazaar Alleys', accent: '#3ba99c', groundTint: '#dfb984' },
  { id: 'depot', name: 'Desert Cargo Yard', accent: '#4d7c8a', groundTint: '#d5b07c' },
  { id: 'citadel', name: 'Old Citadel Bastion', accent: '#c97b63', groundTint: '#dcb47e' },
  { id: 'aqueduct', name: 'Sunken Aqueduct Ruins', accent: '#7fa99b', groundTint: '#e7c697' }
];

// Fast deterministic PRNG (Mulberry32)
export function hash2D(x, z, seed = 2026) {
  let h = Math.imul(x ^ 0x9e3779b9, 0x85ebca6b) ^ Math.imul(z ^ seed, 0xc2b2ae35);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  return h >>> 0;
}

export function createRng(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function getDistrictForChunk(cx, cz, seed = 2026) {
  if (Math.abs(cx) <= 1 && Math.abs(cz) <= 1) {
    return DISTRICTS[0];
  }
  const macroX = Math.floor(cx / 3);
  const macroZ = Math.floor(cz / 3);
  const idx = hash2D(macroX, macroZ, seed + 77) % DISTRICTS.length;
  return DISTRICTS[idx];
}

export function worldToChunk(x, z) {
  return {
    cx: Math.floor((x + CHUNK_SIZE * 0.5) / CHUNK_SIZE),
    cz: Math.floor((z + CHUNK_SIZE * 0.5) / CHUNK_SIZE)
  };
}

export function chunkKey(cx, cz) {
  return `${cx},${cz}`;
}

/**
 * Generates deterministic geometry + collision boxes + NPC spawn anchors for chunk (cx, cz).
 * Every box: { x, y, z, w, h, d, mat } where (x, y, z) is center of the box, y=h/2 rests on ground.
 */
export function getChunkData(cx, cz, seed = 2026) {
  const rng = createRng(hash2D(cx, cz, seed));
  const district = getDistrictForChunk(cx, cz, seed);
  const originX = cx * CHUNK_SIZE;
  const originZ = cz * CHUNK_SIZE;

  const boxes = [];
  const props = []; // non-colliding visuals: arches, awnings, palm trees, lamps, decals
  const spawnPoints = [];

  const addBox = (lx, ly, lz, w, h, d, mat = 'sandstone') => {
    boxes.push({
      x: originX + lx,
      y: ly,
      z: originZ + lz,
      w,
      h,
      d,
      mat
    });
  };

  const addCrateStack = (lx, lz, style = 'crate') => {
    const baseW = 1.45;
    addBox(lx, baseW * 0.5, lz, baseW, baseW, baseW, style);
    if (rng() > 0.35) {
      addBox(lx + 1.55, baseW * 0.5, lz + (rng() - 0.5) * 0.25, baseW, baseW, baseW, style);
    }
    if (rng() > 0.45) {
      addBox(lx + 0.35, baseW * 1.5, lz + 0.1, baseW * 0.9, baseW * 0.9, baseW * 0.9, style);
    }
  };

  // Keep spawn chunk (0,0) super recognizable: Mirage-like sunlit sandstone courtyard with clear avenues!
  if (cx === 0 && cz === 0) {
    // Corner sandstone walls leaving wide 10m+ central lanes on N/S/E/W
    addBox(-11.5, 3.0, -11.5, 7, 6.0, 2.2, 'sandstone');
    addBox(-14.0, 3.0, -7.5, 2.2, 6.0, 7.0, 'sandstone');

    addBox(11.5, 3.0, -11.5, 7, 6.0, 2.2, 'sandstone');
    addBox(14.0, 3.0, -7.5, 2.2, 6.0, 7.0, 'sandstone');

    addBox(-11.5, 3.0, 11.5, 7, 6.0, 2.2, 'sandstone');
    addBox(11.5, 3.0, 11.5, 7, 6.0, 2.2, 'sandstone');

    // Tactical crate cover clusters (matching the video's stacked crates!)
    addBox(-5.8, 0.75, -6.2, 1.5, 1.5, 1.5, 'crate');
    addBox(-4.2, 0.75, -6.2, 1.5, 1.5, 1.5, 'crate');
    addBox(-5.0, 2.15, -6.2, 1.35, 1.3, 1.35, 'crate');

    addBox(6.2, 0.75, -5.5, 1.5, 1.5, 1.5, 'crate');
    addBox(6.2, 0.75, -3.9, 1.5, 1.5, 1.5, 'crate');
    addBox(6.2, 2.15, -4.7, 1.35, 1.3, 1.35, 'crate');

    addBox(-6.5, 0.75, 6.4, 1.5, 1.5, 1.5, 'crate');
    addBox(6.5, 0.75, 6.4, 1.5, 1.5, 1.5, 'crate');

    // Decorative arches & awnings & palms
    props.push({ type: 'arch', x: originX, z: originZ - 13.5, rotY: 0, width: 5.5, height: 5.2 });
    props.push({ type: 'awning', x: originX - 11.5, z: originZ - 9.8, rotY: 0, color: '#d96b43' });
    props.push({ type: 'awning', x: originX + 11.5, z: originZ - 9.8, rotY: 0, color: '#2b8a89' });
    props.push({ type: 'palm', x: originX + 11.0, z: originZ + 8.0, scale: 1.1 });
    props.push({ type: 'palm', x: originX - 11.5, z: originZ + 7.5, scale: 0.95 });

    // Only distant edge spawn points in chunk (0,0) so enemies don't pop right on player spawn
    spawnPoints.push({ x: originX - 9, y: 0, z: originZ - 9 });
    spawnPoints.push({ x: originX + 9, y: 0, z: originZ - 9 });
    return { cx, cz, originX, originZ, district, boxes, props, spawnPoints };
  }

  // Border gate walls along some edges, always keeping at least a 9m wide central thoroughfare on every edge!
  const wallH = district.id === 'citadel' ? 6.5 : 4.8;
  const edgeStyle = district.id === 'citadel' ? 'citadelWall' : 'sandstone';

  if (rng() > 0.25) {
    // North edge split walls (gap in middle [-5..5] always open)
    const segW = 7 + rng() * 3.5;
    addBox(-11.5, wallH * 0.5, -14.8, segW, wallH, 1.8, edgeStyle);
    addBox(11.5, wallH * 0.5, -14.8, segW, wallH, 1.8, edgeStyle);
    if (rng() > 0.45) {
      props.push({ type: 'arch', x: originX, z: originZ - 14.8, rotY: 0, width: 6.4, height: wallH });
    }
  }
  if (rng() > 0.30) {
    // West edge split walls
    const segD = 7 + rng() * 3.5;
    addBox(-14.8, wallH * 0.5, -11.5, 1.8, wallH, segD, edgeStyle);
    addBox(-14.8, wallH * 0.5, 11.5, 1.8, wallH, segD, edgeStyle);
  }

  // District interior architecture (4 quadrants around open central crossroads)
  const quadrants = [
    [-7.5, -7.5],
    [7.5, -7.5],
    [-7.5, 7.5],
    [7.5, 7.5]
  ];

  for (const [qx, qz] of quadrants) {
    const roll = rng();
    if (district.id === 'depot') {
      if (roll < 0.48) {
        // Shipping container
        const rotated = rng() > 0.5;
        const colorMat = rng() > 0.5 ? 'containerTeal' : 'containerRust';
        addBox(qx, 1.6, qz, rotated ? 2.6 : 6.2, 3.2, rotated ? 6.2 : 2.6, colorMat);
        // Climbable crate step next to container
        addBox(qx + (rotated ? 2.2 : 0), 0.7, qz + (rotated ? 0 : 2.2), 1.4, 1.4, 1.4, 'crate');
      } else if (roll < 0.82) {
        addCrateStack(qx, qz, 'crate');
      }
    } else if (district.id === 'bazaar') {
      if (roll < 0.42) {
        // Market stall / sandstone booth
        addBox(qx, 2.2, qz, 4.4, 4.4, 3.4, 'sandstone');
        props.push({
          type: 'awning',
          x: originX + qx,
          z: originZ + qz + 2.4,
          rotY: 0,
          color: rng() > 0.5 ? '#d96b43' : (rng() > 0.5 ? '#2b8a89' : '#e0a938')
        });
      } else if (roll < 0.85) {
        addCrateStack(qx, qz, 'crate');
      } else {
        props.push({ type: 'palm', x: originX + qx, z: originZ + qz, scale: 0.9 + rng() * 0.4 });
      }
    } else if (district.id === 'citadel') {
      if (roll < 0.45) {
        // Tall stepped bastion tower
        addBox(qx, 3.1, qz, 4.6, 6.2, 4.6, 'citadelWall');
        addBox(qx, 0.55, qz + 3.0, 2.6, 1.1, 1.4, 'sandstone');
      } else if (roll < 0.78) {
        addBox(qx, 1.4, qz, 3.6, 2.8, 1.4, 'citadelWall');
      } else {
        addCrateStack(qx, qz, 'crate');
      }
    } else if (district.id === 'aqueduct') {
      if (roll < 0.45) {
        // Pillar pair + bridge arch
        addBox(qx - 2.0, 2.7, qz, 1.4, 5.4, 1.4, 'ruinStone');
        addBox(qx + 2.0, 2.7, qz, 1.4, 5.4, 1.4, 'ruinStone');
        addBox(qx, 4.9, qz, 5.4, 1.1, 1.4, 'ruinStone');
      } else if (roll < 0.76) {
        addCrateStack(qx, qz, 'crate');
      } else {
        props.push({ type: 'palm', x: originX + qx, z: originZ + qz, scale: 1.0 + rng() * 0.4 });
      }
    } else {
      // Courtyard default
      if (roll < 0.36) {
        addBox(qx, 2.4, qz, 4.6, 4.8, 2.4, 'sandstone');
        props.push({ type: 'awning', x: originX + qx, z: originZ + qz + 1.9, rotY: 0, color: '#d96b43' });
      } else if (roll < 0.78) {
        addCrateStack(qx, qz, 'crate');
      } else if (roll < 0.9) {
        props.push({ type: 'palm', x: originX + qx, z: originZ + qz, scale: 1.0 });
      }
    }
  }

  // Center low cover (optional) so streets stay exciting
  if (rng() > 0.52) {
    addBox((rng() - 0.5) * 3.0, 0.72, (rng() - 0.5) * 3.0, 1.45, 1.44, 1.45, 'crate');
  }

  // Generate clean non-colliding NPC spawn points along streets/plazas in this chunk
  const candidates = [
    [0, 0], [-4.5, 0], [4.5, 0], [0, -5.5], [0, 5.5], [-11, 0], [11, 0]
  ];
  for (const [sx, sz] of candidates) {
    const wx = originX + sx;
    const wz = originZ + sz;
    if (!pointHitsBoxes(wx, wz, 0.9, boxes)) {
      spawnPoints.push({ x: wx, y: 0, z: wz });
    }
  }
  if (spawnPoints.length === 0) {
    spawnPoints.push({ x: originX, y: 0, z: originZ });
  }

  return { cx, cz, originX, originZ, district, boxes, props, spawnPoints };
}

export function pointHitsBoxes(x, z, radius, boxes) {
  for (let i = 0; i < boxes.length; i++) {
    const b = boxes[i];
    if (b.y - b.h * 0.5 > 1.8) continue; // overhead bridge is walkable underneath!
    const hw = b.w * 0.5 + radius;
    const hd = b.d * 0.5 + radius;
    if (Math.abs(x - b.x) < hw && Math.abs(z - b.z) < hd) {
      return true;
    }
  }
  return false;
}
