import * as THREE from '/vendor/three/build/three.module.js';
import { WEAPONS } from '/shared/weapons.js';
import { buildGunModel } from '/js/weapons3d.js';

const CLASS_STYLE = {
  trooper: { body: 0x2f343d, vest: 0x454a54, helmet: 0x21242b, visor: 0xff9f43, scale: 1.0 },
  rusher: { body: 0x3f2930, vest: 0x62343d, helmet: 0x261a1e, visor: 0xff4757, scale: 0.94 },
  heavy: { body: 0x2a3936, vest: 0x475c55, helmet: 0x1d2624, visor: 0x38bdf8, scale: 1.18 },
  marksman: { body: 0x4f4636, vest: 0x6c6049, helmet: 0x3a3327, visor: 0x4ade80, scale: 0.98 }
};

export function createNpcMesh(npcData) {
  const st = CLASS_STYLE[npcData.cls] || CLASS_STYLE.trooper;
  const root = new THREE.Group();
  root.scale.setScalar(st.scale);

  const bodyMat = new THREE.MeshStandardMaterial({ color: st.body, roughness: 0.78 });
  const vestMat = new THREE.MeshStandardMaterial({ color: st.vest, roughness: 0.65 });
  const helmMat = new THREE.MeshStandardMaterial({ color: st.helmet, roughness: 0.55 });
  const visorMat = new THREE.MeshBasicMaterial({ color: st.visor });

  const leftLeg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.74, 0.22), bodyMat);
  leftLeg.position.set(-0.14, 0.37, 0);
  leftLeg.castShadow = true;

  const rightLeg = new THREE.Mesh(new THREE.BoxGeometry(0.20, 0.74, 0.22), bodyMat);
  rightLeg.position.set(0.14, 0.37, 0);
  rightLeg.castShadow = true;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.50, 0.68, 0.28), vestMat);
  torso.position.set(0, 1.08, 0);
  torso.castShadow = true;
  torso.userData = { npcId: npcData.id, isHead: false };

  const armL = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.16), bodyMat);
  armL.position.set(-0.33, 1.05, 0.14);
  armL.rotation.x = -0.6;

  const armR = new THREE.Mesh(new THREE.BoxGeometry(0.15, 0.56, 0.16), bodyMat);
  armR.position.set(0.31, 1.05, 0.18);
  armR.rotation.x = -0.8;

  const gun = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.10, 0.58), new THREE.MeshStandardMaterial({ color: 0x16181d }));
  gun.position.set(0.12, 1.07, 0.42);

  const head = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.34, 0.34), helmMat);
  head.position.set(0, 1.62, 0);
  head.castShadow = true;
  head.userData = { npcId: npcData.id, isHead: true };

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.05), visorMat);
  visor.position.set(0, 1.63, 0.17);
  visor.userData = { npcId: npcData.id, isHead: true };

  root.add(leftLeg, rightLeg, torso, armL, armR, gun, head, visor);

  // Floating HP bar
  const hpGroup = new THREE.Group();
  hpGroup.position.set(0, 2.02, 0);
  const bg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.7, 0.09),
    new THREE.MeshBasicMaterial({ color: 0x111111, side: THREE.DoubleSide })
  );
  const fg = new THREE.Mesh(
    new THREE.PlaneGeometry(0.66, 0.06),
    new THREE.MeshBasicMaterial({ color: 0xff5a76, side: THREE.DoubleSide })
  );
  fg.position.z = 0.005;
  hpGroup.add(bg, fg);
  root.add(hpGroup);

  return {
    root,
    leftLeg,
    rightLeg,
    hpGroup,
    hpFill: fg,
    hitMeshes: [torso, head, visor],
    targetPos: new THREE.Vector3(npcData.x, npcData.y, npcData.z),
    targetYaw: npcData.yaw,
    stride: Math.random() * 6,
    hp: npcData.hp,
    maxHp: npcData.maxHp,
    cls: npcData.cls
  };
}

export function createCorpseCollapse(x, y, z, yaw, cls) {
  const st = CLASS_STYLE[cls] || CLASS_STYLE.trooper;
  const group = new THREE.Group();
  group.position.set(x, y, z);
  group.rotation.y = yaw;
  group.scale.setScalar(st.scale);

  const bodyMat = new THREE.MeshStandardMaterial({ color: st.body, roughness: 0.85, transparent: true, opacity: 1 });
  const vestMat = new THREE.MeshStandardMaterial({ color: st.vest, roughness: 0.8, transparent: true, opacity: 1 });
  const helmMat = new THREE.MeshStandardMaterial({ color: st.helmet, roughness: 0.7, transparent: true, opacity: 1 });

  const pivot = new THREE.Group();
  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.72, 0.22), bodyMat);
  legs.position.set(0, 0.36, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.66, 0.28), vestMat);
  torso.position.set(0, 1.05, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), helmMat);
  head.position.set(0, 1.56, 0);
  pivot.add(legs, torso, head);
  group.add(pivot);

  return { group, pivot, age: 0, mats: [bodyMat, vestMat, helmMat] };
}

export function createRemotePlayerMesh(pdata, chibiTex) {
  const root = new THREE.Group();
  const suitMat = new THREE.MeshStandardMaterial({ color: 0x3b82f6, roughness: 0.7 });
  const armorMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xffd7c2, roughness: 0.7 });

  const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.74, 0.22), armorMat);
  legs.position.set(0, 0.37, 0);
  const torso = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.66, 0.28), suitMat);
  torso.position.set(0, 1.07, 0);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.32, 0.32), skinMat);
  head.position.set(0, 1.60, 0);

  const gunMount = new THREE.Group();
  gunMount.position.set(0.24, 1.18, -0.18);
  root.add(legs, torso, head, gunMount);

  const chibiSprite = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: chibiTex, transparent: true, alphaTest: 0.05 })
  );
  gunMount.add(chibiSprite);

  const obj = {
    root,
    gunMount,
    gunModel: null,
    chibiSprite,
    weaponId: null,
    targetPos: new THREE.Vector3(pdata.x, pdata.y, pdata.z),
    targetYaw: pdata.yaw
  };
  setRemoteWeapon(obj, pdata.weaponId || 'ak47');
  return obj;
}

export function setRemoteWeapon(remoteObj, weaponId) {
  if (remoteObj.weaponId === weaponId) return;
  remoteObj.weaponId = weaponId;
  if (remoteObj.gunModel) {
    remoteObj.gunMount.remove(remoteObj.gunModel);
  }
  const { root } = buildGunModel(weaponId, false);
  root.rotation.y = Math.PI; // face forward (+Z in local avatar or rotated with root)
  remoteObj.gunModel = root;
  remoteObj.gunMount.add(root);
  const w = WEAPONS[weaponId] || WEAPONS.ak47;
  remoteObj.chibiSprite.position.set(w.worldSeat.x, w.worldSeat.y, -w.worldSeat.z);
  remoteObj.chibiSprite.scale.set(w.worldSeat.scale, w.worldSeat.scale, 1);
}

export function createPickupMesh(pk) {
  const group = new THREE.Group();
  group.position.set(pk.x, 0.55, pk.z);
  const isHeal = pk.kind === 'heal';
  const box = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.45, 0.55),
    new THREE.MeshStandardMaterial({
      color: isHeal ? 0x34d399 : 0xfbbf24,
      emissive: isHeal ? 0x059669 : 0xb45309,
      emissiveIntensity: 0.45
    })
  );
  const cross = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.50, 0.14),
    new THREE.MeshBasicMaterial({ color: 0xffffff })
  );
  group.add(box, cross);
  return group;
}
