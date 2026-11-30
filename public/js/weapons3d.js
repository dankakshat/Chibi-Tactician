import * as THREE from '/vendor/three/build/three.module.js';
import { WEAPONS } from '/shared/weapons.js';

const POSES = ['point', 'duck', 'shout', 'dizzy', 'cheer'];

function box(w, h, d, color, roughness = 0.55) {
  const geo = new THREE.BoxGeometry(w, h, d);
  const mat = new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.25 });
  return new THREE.Mesh(geo, mat);
}

function cyl(rt, rb, len, color, segs = 12) {
  const geo = new THREE.CylinderGeometry(rt, rb, len, segs);
  geo.rotateX(Math.PI / 2);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.35, metalness: 0.6 });
  return new THREE.Mesh(geo, mat);
}

export function buildGunModel(weaponId, includeHands = true) {
  const root = new THREE.Group();

  // Tactician dark blue/charcoal sleeve & gloved hands holding the gun (just like the reference video!)
  if (includeHands) {
    const sleeveMat = new THREE.MeshStandardMaterial({ color: 0x263144, roughness: 0.8 });
    const gloveMat = new THREE.MeshStandardMaterial({ color: 0x1d2026, roughness: 0.7 });

    const rightArm = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.085, 0.32), sleeveMat);
    rightArm.position.set(0.055, -0.10, 0.24);
    rightArm.rotation.set(0.28, -0.16, 0);
    root.add(rightArm);

    const rightHand = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.072, 0.08), gloveMat);
    rightHand.position.set(0.0, -0.055, 0.08);
    root.add(rightHand);

    const leftArm = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.08, 0.34), sleeveMat);
    leftArm.position.set(-0.12, -0.105, -0.04);
    leftArm.rotation.set(0.18, 0.42, 0.12);
    root.add(leftArm);

    const leftHand = new THREE.Mesh(new THREE.BoxGeometry(0.062, 0.062, 0.085), gloveMat);
    leftHand.position.set(-0.018, -0.032, -0.20);
    root.add(leftHand);
  }

  let muzzleZ = -0.56;

  if (weaponId === 'ak47') {
    const steel = 0x2a2d33;
    const wood = 0x8f4e27;
    const rec = box(0.052, 0.072, 0.28, steel);
    rec.position.set(0, 0.0, 0);
    root.add(rec);

    const dustCover = box(0.046, 0.025, 0.22, 0x383c44);
    dustCover.position.set(0, 0.042, 0.01);
    root.add(dustCover);

    const handguard = box(0.054, 0.058, 0.22, wood, 0.7);
    handguard.position.set(0, 0.005, -0.24);
    root.add(handguard);

    const stock = box(0.046, 0.078, 0.22, wood, 0.7);
    stock.position.set(0, -0.02, 0.22);
    stock.rotation.x = 0.08;
    root.add(stock);

    const grip = box(0.036, 0.10, 0.044, 0x6b3a1b, 0.7);
    grip.position.set(0, -0.07, 0.075);
    grip.rotation.x = -0.32;
    root.add(grip);

    const mag = box(0.034, 0.17, 0.062, 0x22252b);
    mag.position.set(0, -0.11, -0.055);
    mag.rotation.x = 0.28;
    root.add(mag);

    const barrel = cyl(0.012, 0.013, 0.36, 0x1e2026);
    barrel.position.set(0, 0.012, -0.44);
    root.add(barrel);

    const gasTube = cyl(0.010, 0.010, 0.18, 0x2d3038);
    gasTube.position.set(0, 0.034, -0.26);
    root.add(gasTube);

    const frontSight = box(0.012, 0.035, 0.018, steel);
    frontSight.position.set(0, 0.034, -0.56);
    root.add(frontSight);
    muzzleZ = -0.63;
  } else if (weaponId === 'm4a1') {
    const dark = 0x22262e;
    const slate = 0x384152;
    const rec = box(0.05, 0.07, 0.27, dark);
    root.add(rec);

    const rail = box(0.052, 0.055, 0.24, slate);
    rail.position.set(0, 0.006, -0.24);
    root.add(rail);

    const optic = box(0.042, 0.042, 0.075, 0x181b22);
    optic.position.set(0, 0.056, -0.02);
    root.add(optic);

    const lens = box(0.032, 0.024, 0.008, 0x5be7ff, 0.1);
    lens.position.set(0, 0.058, 0.018);
    root.add(lens);

    const stock = box(0.042, 0.075, 0.21, slate);
    stock.position.set(0, -0.01, 0.23);
    root.add(stock);

    const mag = box(0.032, 0.15, 0.058, 0x2b303a);
    mag.position.set(0, -0.10, -0.05);
    mag.rotation.x = 0.08;
    root.add(mag);

    const suppressor = cyl(0.022, 0.022, 0.24, 0x1b1d23);
    suppressor.position.set(0, 0.008, -0.49);
    root.add(suppressor);
    muzzleZ = -0.62;
  } else if (weaponId === 'awp') {
    const olive = 0x4b6043;
    const steel = 0x1e2229;
    const body = box(0.056, 0.072, 0.44, olive, 0.65);
    body.position.set(0, -0.005, -0.04);
    root.add(body);

    const stock = box(0.048, 0.08, 0.24, olive, 0.65);
    stock.position.set(0, -0.015, 0.24);
    root.add(stock);

    const barrel = cyl(0.014, 0.016, 0.56, steel);
    barrel.position.set(0, 0.022, -0.44);
    root.add(barrel);

    // Big telescopic scope on top (where the chibi sits!)
    const scopeTube = cyl(0.026, 0.022, 0.30, 0x161920);
    scopeTube.position.set(0, 0.076, -0.08);
    root.add(scopeTube);

    const scopeFront = cyl(0.033, 0.026, 0.08, 0x161920);
    scopeFront.position.set(0, 0.076, -0.22);
    root.add(scopeFront);

    const mount1 = box(0.025, 0.038, 0.025, 0x2c303a);
    mount1.position.set(0, 0.045, -0.02);
    const mount2 = mount1.clone();
    mount2.position.z = -0.15;
    root.add(mount1, mount2);

    const mag = box(0.036, 0.085, 0.07, 0x202328);
    mag.position.set(0, -0.07, -0.06);
    root.add(mag);
    muzzleZ = -0.73;
  } else if (weaponId === 'p90') {
    const poly = 0x3b4252;
    const accent = 0xff9ec4; // cute subtle sakura accent stripe!
    const body = box(0.058, 0.11, 0.40, poly, 0.55);
    body.position.set(0, -0.01, -0.04);
    root.add(body);

    const topMag = box(0.048, 0.026, 0.25, 0x89a8b8, 0.25);
    topMag.position.set(0, 0.058, -0.10);
    root.add(topMag);

    const arch = box(0.046, 0.045, 0.14, 0x262a34);
    arch.position.set(0, 0.072, -0.05);
    root.add(arch);

    const stripe = box(0.061, 0.014, 0.22, accent);
    stripe.position.set(0, 0.01, -0.08);
    root.add(stripe);

    const barrel = cyl(0.014, 0.014, 0.14, 0x1e2027);
    barrel.position.set(0, 0.005, -0.29);
    root.add(barrel);
    muzzleZ = -0.37;
  } else {
    // SPAS-12 shotgun
    const dark = 0x262930;
    const rec = box(0.056, 0.078, 0.30, dark);
    root.add(rec);

    const shroud = box(0.052, 0.056, 0.32, 0x3b3f49, 0.45);
    shroud.position.set(0, 0.022, -0.30);
    root.add(shroud);

    const pump = box(0.058, 0.048, 0.18, 0x191b20, 0.75);
    pump.position.set(0, -0.022, -0.25);
    root.add(pump);

    const barrel = cyl(0.017, 0.017, 0.42, 0x1a1d22);
    barrel.position.set(0, 0.022, -0.37);
    root.add(barrel);

    const tube = cyl(0.014, 0.014, 0.38, 0x2f333c);
    tube.position.set(0, -0.018, -0.34);
    root.add(tube);
    muzzleZ = -0.59;
  }

  return { root, muzzleZ };
}

export class ViewModelRig {
  constructor(scene) {
    this.scene = scene;
    this.anchor = new THREE.Group();
    this.scene.add(this.anchor);

    this.gunHolder = new THREE.Group();
    this.anchor.add(this.gunHolder);

    // Muzzle flash mesh + light
    const flashGeo = new THREE.PlaneGeometry(0.24, 0.24);
    const flashMat = new THREE.MeshBasicMaterial({
      color: 0xffd27a,
      transparent: true,
      opacity: 0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide
    });
    this.flashMesh = new THREE.Mesh(flashGeo, flashMat);
    this.gunHolder.add(this.flashMesh);

    this.muzzleLight = new THREE.PointLight(0xffaa44, 0, 3.5);
    this.gunHolder.add(this.muzzleLight);

    // Chibi companion plane anchored inside gunHolder so it moves & recoils with the gun!
    this.chibiGroup = new THREE.Group();
    this.gunHolder.add(this.chibiGroup);

    this.textures = {};
    this.loader = new THREE.TextureLoader();
    for (const p of POSES) {
      const tex = this.loader.load(`/assets/chibi/${p}.png`);
      tex.colorSpace = THREE.SRGBColorSpace;
      this.textures[p] = tex;
    }

    const chibiGeo = new THREE.PlaneGeometry(1, 1);
    this.chibiMat = new THREE.MeshBasicMaterial({
      map: this.textures.point,
      transparent: true,
      alphaTest: 0.04,
      side: THREE.DoubleSide,
      depthTest: true,
      color: new THREE.Color(0xffffff)
    });
    this.chibiMesh = new THREE.Mesh(chibiGeo, this.chibiMat);
    this.chibiMesh.renderOrder = 15;
    this.chibiGroup.add(this.chibiMesh);

    // Animation state
    this.currentWeaponId = 'ak47';
    this.gunMeshGroup = null;
    this.recoilZ = 0;
    this.recoilPitch = 0;
    this.swapTimer = 0;
    this.reloadProgress = 0;
    this.isReloading = false;
    this.flashTimer = 0;
    this.bobPhase = 0;

    // Companion emotional state
    this.pose = 'point';
    this.poseTimer = 0;
    this.fireHoldTime = 0;
    this.wasFiring = false;
    this.squash = 0;
    this.adsBlend = 0;
    this.aimHintYaw = 0;

    this.equip('ak47');
  }

  equip(weaponId) {
    this.currentWeaponId = weaponId;
    if (this.gunMeshGroup) {
      this.gunHolder.remove(this.gunMeshGroup);
    }
    const { root, muzzleZ } = buildGunModel(weaponId, true);
    this.gunMeshGroup = root;
    this.gunHolder.add(root);

    this.flashMesh.position.set(0, 0.015, muzzleZ - 0.06);
    this.muzzleLight.position.set(0, 0.05, muzzleZ);
    this.swapTimer = 0.28;
    this.setPose('cheer', 0.55);
  }

  setPose(pose, duration = 0) {
    if (this.pose !== pose) {
      this.pose = pose;
      if (this.textures[pose]) {
        this.chibiMat.map = this.textures[pose];
        this.chibiMat.needsUpdate = true;
      }
    }
    this.poseTimer = duration;
  }

  triggerShot(weaponId) {
    const w = WEAPONS[weaponId];
    this.recoilZ = Math.min(0.16, this.recoilZ + w.recoilKickZ);
    this.recoilPitch = Math.min(0.24, this.recoilPitch + w.recoilPitch * 2.2);
    this.flashTimer = 0.055;
    this.flashMesh.rotation.z = Math.random() * Math.PI * 2;
    this.flashMesh.scale.setScalar(0.85 + Math.random() * 0.45);
    this.squash = 1.0;

    if (this.fireHoldTime > 0.25 || weaponId === 'spas12' || weaponId === 'awp') {
      this.setPose(Math.random() > 0.42 ? 'shout' : 'duck', 0.26);
    } else {
      this.setPose('duck', 0.24);
    }
  }

  triggerKill() {
    this.setPose('cheer', 0.85);
    this.squash = -0.5;
  }

  triggerReload() {
    this.isReloading = true;
    this.reloadProgress = 0;
    this.setPose('cheer', 0.65);
  }

  update(dt, { movingSpeed, isFiring, isAds, isGrounded, strafeInput, reloadFrac = 0, reloading = false, enemyHintAngle = 0 }) {
    const w = WEAPONS[this.currentWeaponId];
    this.isReloading = reloading;
    this.reloadProgress = reloadFrac;

    // ADS blend
    const targetAds = isAds && !reloading ? 1 : 0;
    this.adsBlend += (targetAds - this.adsBlend) * Math.min(1, dt * 14);

    // Base viewmodel offset (bottom right -> centers smoothly on ADS)
    const baseX = THREE.MathUtils.lerp(0.26, 0.0, this.adsBlend);
    const baseY = THREE.MathUtils.lerp(-0.22, -0.155, this.adsBlend);
    const baseZ = THREE.MathUtils.lerp(-0.44, -0.34, this.adsBlend);

    if (movingSpeed > 0.4 && isGrounded) {
      this.bobPhase += dt * (4.5 + movingSpeed * 0.9);
    } else {
      this.bobPhase += dt * 1.9;
    }

    const bobX = Math.cos(this.bobPhase) * (movingSpeed > 0.4 ? 0.011 : 0.002) * (1 - this.adsBlend * 0.75);
    const bobY = Math.abs(Math.sin(this.bobPhase)) * (movingSpeed > 0.4 ? 0.013 : 0.0025) * (1 - this.adsBlend * 0.75);

    this.recoilZ = THREE.MathUtils.lerp(this.recoilZ, 0, Math.min(1, dt * 16));
    this.recoilPitch = THREE.MathUtils.lerp(this.recoilPitch, 0, Math.min(1, dt * 14));
    this.swapTimer = Math.max(0, this.swapTimer - dt);
    const swapDrop = this.swapTimer > 0 ? Math.sin((this.swapTimer / 0.28) * Math.PI * 0.5) * 0.22 : 0;
    const reloadDrop = reloading ? Math.sin(reloadFrac * Math.PI) * 0.16 : 0;

    this.anchor.position.set(baseX + bobX, baseY - bobY - swapDrop - reloadDrop, baseZ + this.recoilZ);
    this.anchor.rotation.set(
      this.recoilPitch - (reloading ? Math.sin(reloadFrac * Math.PI) * 0.35 : 0),
      THREE.MathUtils.lerp(0.065, 0.0, this.adsBlend),
      -strafeInput * 0.035 * (1 - this.adsBlend)
    );

    // Muzzle flash
    if (this.flashTimer > 0) {
      this.flashTimer -= dt;
      this.flashMesh.material.opacity = Math.max(0, (this.flashTimer / 0.055) * 0.92);
      this.muzzleLight.intensity = 3.2 * (this.flashTimer / 0.055);
      this.chibiMat.color.setRGB(1.0, 0.92, 0.80);
    } else {
      this.flashMesh.material.opacity = 0;
      this.muzzleLight.intensity = 0;
      this.chibiMat.color.setRGB(1, 1, 1);
    }

    // Companion pose state transitions
    if (isFiring) {
      this.fireHoldTime += dt;
      this.wasFiring = true;
    } else {
      if (this.wasFiring && this.fireHoldTime > 0.08 && this.pose !== 'cheer') {
        this.setPose('dizzy', 0.95);
      }
      this.wasFiring = false;
      this.fireHoldTime = 0;
    }

    if (this.poseTimer > 0) {
      this.poseTimer -= dt;
      if (this.poseTimer <= 0 && !isFiring) {
        this.setPose('point', 0);
      }
    }

    // Position the chibi cleanly on top of the selected gun's seat!
    this.squash = THREE.MathUtils.lerp(this.squash, 0, Math.min(1, dt * 12));
    const isDucking = this.pose === 'duck' || this.pose === 'shout';
    const duckY = isDucking ? -w.seat.duckDrop : 0;
    const hopY = this.pose === 'cheer' ? Math.abs(Math.sin(performance.now() * 0.012)) * 0.028 : 0;
    const idleFloat = Math.sin(performance.now() * 0.0045) * 0.004;
    const jiggleX = isDucking ? (Math.random() - 0.5) * 0.008 : 0;
    const jiggleZ = isDucking ? (Math.random() - 0.5) * 0.008 : 0;

    // When ADS, slide her gracefully just slightly aside so she never blocks your iron/holographic sight!
    const adsShiftX = this.adsBlend * w.seat.adsOffsetX;
    const adsShiftY = this.adsBlend * w.seat.adsOffsetY;

    this.chibiGroup.position.set(
      w.seat.x + adsShiftX + jiggleX,
      w.seat.y + duckY + hopY + idleFloat + adsShiftY,
      w.seat.z + jiggleZ
    );

    this.aimHintYaw = THREE.MathUtils.lerp(this.aimHintYaw, THREE.MathUtils.clamp(enemyHintAngle * 0.25, -0.22, 0.22), Math.min(1, dt * 6));
    this.chibiGroup.rotation.set(
      isDucking ? 0.08 : 0,
      0.34 + this.aimHintYaw,
      this.squash * -0.08 + Math.sin(performance.now() * 0.003) * 0.025
    );

    const sx = w.seat.scale * (1 + this.squash * 0.08);
    const sy = w.seat.scale * (1 - this.squash * 0.11);
    this.chibiMesh.scale.set(sx, sy, 1);

    // Hide companion overlay completely only during full sniper scope overlay
    this.chibiGroup.visible = !(w.isSniper && this.adsBlend > 0.78);
  }
}
