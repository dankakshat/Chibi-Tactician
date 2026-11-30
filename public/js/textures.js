import * as THREE from '/vendor/three/build/three.module.js';

function makeCanvas(w, h, draw) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  draw(ctx, w, h);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  return tex;
}

export function createWorldMaterials() {
  // Warm Mirage-like sandstone tile floor
  const floorTex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#dfc194';
    ctx.fillRect(0, 0, w, h);
    const tile = 64;
    for (let y = 0; y < h; y += tile) {
      for (let x = 0; x < w; x += tile) {
        const shade = ((x * 7 + y * 13) % 19) - 9;
        ctx.fillStyle = `rgb(${224 + shade}, ${191 + shade}, ${145 + shade})`;
        ctx.fillRect(x + 2, y + 2, tile - 4, tile - 4);
        ctx.strokeStyle = 'rgba(165,128,82,0.45)';
        ctx.lineWidth = 2;
        ctx.strokeRect(x + 1, y + 1, tile - 2, tile - 2);
      }
    }
    // Subtle sand grain speckles
    for (let i = 0; i < 400; i++) {
      const gx = (i * 73) % w;
      const gy = (i * 139) % h;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(255,245,220,0.22)' : 'rgba(140,100,58,0.16)';
      ctx.fillRect(gx, gy, 2, 2);
    }
  });
  floorTex.repeat.set(6, 6);

  // Classic warm sandstone masonry wall
  const sandstoneTex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#cfa672';
    ctx.fillRect(0, 0, w, h);
    const rows = 8;
    const rh = h / rows;
    for (let r = 0; r < rows; r++) {
      const offset = (r % 2) * 32;
      for (let c = -1; c < 5; c++) {
        const bx = c * 64 + offset;
        const by = r * rh;
        const v = ((r * 17 + c * 29) % 18) - 9;
        ctx.fillStyle = `rgb(${212 + v}, ${170 + v}, ${118 + v})`;
        ctx.fillRect(bx + 2, by + 2, 60, rh - 4);
        ctx.fillStyle = 'rgba(255,236,198,0.18)';
        ctx.fillRect(bx + 2, by + 2, 60, 4);
      }
    }
  });

  // Wooden military/bazaar crate
  const crateTex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#9c7144';
    ctx.fillRect(0, 0, w, h);
    // Plank lines
    for (let y = 0; y < h; y += 32) {
      ctx.fillStyle = y % 64 === 0 ? '#a87c4f' : '#946a3f';
      ctx.fillRect(0, y, w, 30);
      ctx.fillStyle = '#5f3f21';
      ctx.fillRect(0, y + 30, w, 2);
    }
    // Outer frame + diagonal brace
    ctx.strokeStyle = '#6c4926';
    ctx.lineWidth = 18;
    ctx.strokeRect(9, 9, w - 18, h - 18);
    ctx.beginPath();
    ctx.moveTo(16, 16);
    ctx.lineTo(w - 16, h - 16);
    ctx.stroke();
    ctx.strokeStyle = '#c49866';
    ctx.lineWidth = 3;
    ctx.strokeRect(18, 18, w - 36, h - 36);
  });

  // Citadel terracotta stone
  const citadelTex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#b97b5d';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 6; r++) {
      const rh = h / 6;
      const off = (r % 2) * 42;
      for (let c = -1; c < 4; c++) {
        const v = ((r * 13 + c * 31) % 16) - 8;
        ctx.fillStyle = `rgb(${188 + v}, ${126 + v}, ${95 + v})`;
        ctx.fillRect(c * 84 + off + 2, r * rh + 2, 80, rh - 4);
      }
    }
  });

  // Ruin pale limestone
  const ruinTex = makeCanvas(256, 256, (ctx, w, h) => {
    ctx.fillStyle = '#c9bca3';
    ctx.fillRect(0, 0, w, h);
    for (let r = 0; r < 4; r++) {
      const rh = h / 4;
      const off = (r % 2) * 48;
      for (let c = -1; c < 4; c++) {
        const v = ((r * 19 + c * 11) % 14) - 7;
        ctx.fillStyle = `rgb(${205 + v}, ${193 + v}, ${169 + v})`;
        ctx.fillRect(c * 96 + off + 3, r * rh + 3, 90, rh - 6);
      }
    }
  });

  // Shipping containers (corrugated steel)
  const makeContainerTex = (baseHex, stripeHex) =>
    makeCanvas(256, 256, (ctx, w, h) => {
      ctx.fillStyle = baseHex;
      ctx.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 16) {
        ctx.fillStyle = (x / 16) % 2 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.12)';
        ctx.fillRect(x, 0, 8, h);
      }
      ctx.strokeStyle = stripeHex;
      ctx.lineWidth = 10;
      ctx.strokeRect(5, 5, w - 10, h - 10);
    });

  return {
    floor: new THREE.MeshLambertMaterial({ map: floorTex }),
    sandstone: new THREE.MeshLambertMaterial({ map: sandstoneTex }),
    crate: new THREE.MeshLambertMaterial({ map: crateTex }),
    citadelWall: new THREE.MeshLambertMaterial({ map: citadelTex }),
    ruinStone: new THREE.MeshLambertMaterial({ map: ruinTex }),
    containerTeal: new THREE.MeshLambertMaterial({ map: makeContainerTex('#2d6e75', '#1d4c52') }),
    containerRust: new THREE.MeshLambertMaterial({ map: makeContainerTex('#9b4d37', '#6c3222') }),
    trunk: new THREE.MeshLambertMaterial({ color: 0x7c5534 }),
    foliage: new THREE.MeshLambertMaterial({ color: 0x4f8a48, side: THREE.DoubleSide })
  };
}
