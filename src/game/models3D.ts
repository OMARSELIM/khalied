import * as THREE from 'three';

export interface WarriorRig3D {
  group: THREE.Group;
  kind: 'foot' | 'mounted';
  leftLegPivot: THREE.Group;
  rightLegPivot: THREE.Group;
  backLeftLegPivot?: THREE.Group;
  backRightLegPivot?: THREE.Group;
  neckPivot?: THREE.Group;
  tailPivot?: THREE.Group;
  weaponArmPivot: THREE.Group;
  shieldGroup?: THREE.Group;
  bannerMesh?: THREE.Mesh;
  hitMaterials: THREE.MeshStandardMaterial[];
}

export interface FirstPersonHorseRig {
  root: THREE.Group;
  horseHeadGroup: THREE.Group;
  leftEar: THREE.Mesh;
  rightEar: THREE.Mesh;
  swordArmPivot: THREE.Group;
  slashArcMesh: THREE.Mesh;
  slashArcMat: THREE.MeshBasicMaterial;
}

export interface SharedAssets3D {
  geometries: THREE.BufferGeometry[];
  materials: THREE.Material[];
  textures: THREE.Texture[];
  shadowDiscGeo: THREE.CircleGeometry;
  shadowDiscMat: THREE.MeshBasicMaterial;
  // Shared warrior geometries
  bootGeo: THREE.CylinderGeometry;
  legGeo: THREE.CylinderGeometry;
  torsoGeo: THREE.CylinderGeometry;
  cuirassGeo: THREE.BoxGeometry;
  beltGeo: THREE.BoxGeometry;
  capeGeo: THREE.BoxGeometry;
  headGeo: THREE.SphereGeometry;
  beardGeo: THREE.ConeGeometry;
  turbanGeo: THREE.TorusGeometry;
  helmetDomeGeo: THREE.SphereGeometry;
  helmetSpikeGeo: THREE.ConeGeometry;
  armGeo: THREE.CylinderGeometry;
  scimitarGeo: THREE.ExtrudeGeometry;
  hiltGeo: THREE.BoxGeometry;
  spearShaftGeo: THREE.CylinderGeometry;
  spearTipGeo: THREE.ConeGeometry;
  bowArcGeo: THREE.TorusGeometry;
  quiverGeo: THREE.CylinderGeometry;
  shieldGeo: THREE.CylinderGeometry;
  shieldBossGeo: THREE.SphereGeometry;
  // Horse geometries
  horseBarrelGeo: THREE.CapsuleGeometry;
  horseNeckGeo: THREE.CylinderGeometry;
  horseHeadGeo: THREE.BoxGeometry;
  horseSnoutGeo: THREE.BoxGeometry;
  horseEarGeo: THREE.ConeGeometry;
  horseManeGeo: THREE.BoxGeometry;
  horseTailGeo: THREE.ConeGeometry;
  horseLegGeo: THREE.CylinderGeometry;
  saddleClothGeo: THREE.BoxGeometry;
  bannerPoleGeo: THREE.CylinderGeometry;
  bannerClothGeo: THREE.PlaneGeometry;
  // Shared materials cache
  skinMat: THREE.MeshStandardMaterial;
  beardMat: THREE.MeshStandardMaterial;
  bootMat: THREE.MeshStandardMaterial;
  steelBladeMat: THREE.MeshStandardMaterial;
  goldTrimMat: THREE.MeshStandardMaterial;
  woodMat: THREE.MeshStandardMaterial;
  dispose: () => void;
}

function createScimitarGeometry(): THREE.ExtrudeGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.06, 0.35, 0.01, 0.72);
  shape.quadraticCurveTo(-0.07, 0.88, -0.14, 0.96);
  shape.quadraticCurveTo(-0.03, 0.78, -0.02, 0.42);
  shape.lineTo(-0.03, 0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.018,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
    curveSegments: 10,
  });
  geo.center();
  // Shift bottom hilt near y=0
  geo.translate(0, 0.45, 0);
  return geo;
}

function createContactShadowTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
    g.addColorStop(0, 'rgba(15, 10, 6, 0.65)');
    g.addColorStop(0.6, 'rgba(15, 10, 6, 0.28)');
    g.addColorStop(1, 'rgba(15, 10, 6, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, 64, 64);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function createSharedAssets3D(): SharedAssets3D {
  const geometries: THREE.BufferGeometry[] = [];
  const materials: THREE.Material[] = [];
  const textures: THREE.Texture[] = [];

  const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
    geometries.push(g);
    return g;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    materials.push(m);
    return m;
  };

  const shadowTex = createContactShadowTexture();
  textures.push(shadowTex);

  const shadowDiscGeo = trackGeo(new THREE.CircleGeometry(0.62, 16));
  shadowDiscGeo.rotateX(-Math.PI / 2);
  const shadowDiscMat = trackMat(
    new THREE.MeshBasicMaterial({
      map: shadowTex,
      transparent: true,
      depthWrite: false,
      opacity: 0.72,
    }),
  );

  const bootGeo = trackGeo(new THREE.CylinderGeometry(0.08, 0.09, 0.42, 7));
  const legGeo = trackGeo(new THREE.CylinderGeometry(0.09, 0.08, 0.45, 7));
  const torsoGeo = trackGeo(new THREE.CylinderGeometry(0.24, 0.2, 0.66, 9));
  const cuirassGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.44, 0.34));
  const beltGeo = trackGeo(new THREE.BoxGeometry(0.47, 0.09, 0.35));
  const capeGeo = trackGeo(new THREE.BoxGeometry(0.46, 0.74, 0.04));
  const headGeo = trackGeo(new THREE.SphereGeometry(0.16, 10, 8));
  const beardGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.16, 7));
  const turbanGeo = trackGeo(new THREE.TorusGeometry(0.165, 0.048, 7, 14));
  const helmetDomeGeo = trackGeo(
    new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
  );
  const helmetSpikeGeo = trackGeo(new THREE.ConeGeometry(0.04, 0.16, 6));
  const armGeo = trackGeo(new THREE.CylinderGeometry(0.065, 0.06, 0.46, 7));
  const scimitarGeo = trackGeo(createScimitarGeometry());
  const hiltGeo = trackGeo(new THREE.BoxGeometry(0.16, 0.04, 0.05));
  const spearShaftGeo = trackGeo(new THREE.CylinderGeometry(0.025, 0.028, 2.25, 6));
  const spearTipGeo = trackGeo(new THREE.ConeGeometry(0.055, 0.24, 6));
  const bowArcGeo = trackGeo(new THREE.TorusGeometry(0.42, 0.028, 6, 12, Math.PI * 0.92));
  const quiverGeo = trackGeo(new THREE.CylinderGeometry(0.075, 0.06, 0.46, 7));
  const shieldGeo = trackGeo(new THREE.CylinderGeometry(0.34, 0.34, 0.045, 12));
  const shieldBossGeo = trackGeo(new THREE.SphereGeometry(0.09, 8, 6));

  // Warhorse shared parts (forward is -Z)
  const horseBarrelGeo = trackGeo(new THREE.CapsuleGeometry(0.36, 0.95, 6, 10));
  horseBarrelGeo.rotateX(Math.PI / 2);
  const horseNeckGeo = trackGeo(new THREE.CylinderGeometry(0.17, 0.27, 0.76, 8));
  const horseHeadGeo = trackGeo(new THREE.BoxGeometry(0.24, 0.26, 0.48));
  const horseSnoutGeo = trackGeo(new THREE.BoxGeometry(0.18, 0.18, 0.24));
  const horseEarGeo = trackGeo(new THREE.ConeGeometry(0.048, 0.16, 5));
  const horseManeGeo = trackGeo(new THREE.BoxGeometry(0.08, 0.62, 0.12));
  const horseTailGeo = trackGeo(new THREE.ConeGeometry(0.11, 0.78, 6));
  const horseLegGeo = trackGeo(new THREE.CylinderGeometry(0.085, 0.055, 0.88, 7));
  const saddleClothGeo = trackGeo(new THREE.BoxGeometry(0.76, 0.36, 0.68));
  const bannerPoleGeo = trackGeo(new THREE.CylinderGeometry(0.026, 0.03, 2.75, 6));
  const bannerClothGeo = trackGeo(new THREE.PlaneGeometry(0.86, 0.48, 3, 2));

  const skinMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xc99366, roughness: 0.78, metalness: 0.02 }),
  );
  const beardMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x1e1712, roughness: 0.92, metalness: 0.0 }),
  );
  const bootMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x2b1e15, roughness: 0.86, metalness: 0.05 }),
  );
  const steelBladeMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.18, metalness: 0.92 }),
  );
  const goldTrimMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.24, metalness: 0.88 }),
  );
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({ color: 0x5e4026, roughness: 0.82, metalness: 0.05 }),
  );

  return {
    geometries,
    materials,
    textures,
    shadowDiscGeo,
    shadowDiscMat,
    bootGeo,
    legGeo,
    torsoGeo,
    cuirassGeo,
    beltGeo,
    capeGeo,
    headGeo,
    beardGeo,
    turbanGeo,
    helmetDomeGeo,
    helmetSpikeGeo,
    armGeo,
    scimitarGeo,
    hiltGeo,
    spearShaftGeo,
    spearTipGeo,
    bowArcGeo,
    quiverGeo,
    shieldGeo,
    shieldBossGeo,
    horseBarrelGeo,
    horseNeckGeo,
    horseHeadGeo,
    horseSnoutGeo,
    horseEarGeo,
    horseManeGeo,
    horseTailGeo,
    horseLegGeo,
    saddleClothGeo,
    bannerPoleGeo,
    bannerClothGeo,
    skinMat,
    beardMat,
    bootMat,
    steelBladeMat,
    goldTrimMat,
    woodMat,
    dispose: () => {
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      textures.forEach((t) => t.dispose());
    },
  };
}

export interface FactionPalette3D {
  tunic: number;
  armor: number;
  cape: number;
  helmet: number;
  turban: number;
  shield: number;
  horse: number;
  mane: number;
  saddle: number;
  banner: number;
}

export function createPaletteMaterials(
  assets: SharedAssets3D,
  pal: FactionPalette3D,
): {
  tunicMat: THREE.MeshStandardMaterial;
  armorMat: THREE.MeshStandardMaterial;
  capeMat: THREE.MeshStandardMaterial;
  helmetMat: THREE.MeshStandardMaterial;
  turbanMat: THREE.MeshStandardMaterial;
  shieldMat: THREE.MeshStandardMaterial;
  horseMat: THREE.MeshStandardMaterial;
  maneMat: THREE.MeshStandardMaterial;
  saddleMat: THREE.MeshStandardMaterial;
  bannerMat: THREE.MeshStandardMaterial;
} {
  const reg = <T extends THREE.Material>(m: T): T => {
    assets.materials.push(m);
    return m;
  };
  return {
    tunicMat: reg(new THREE.MeshStandardMaterial({ color: pal.tunic, roughness: 0.8, metalness: 0.05 })),
    armorMat: reg(new THREE.MeshStandardMaterial({ color: pal.armor, roughness: 0.34, metalness: 0.72 })),
    capeMat: reg(new THREE.MeshStandardMaterial({ color: pal.cape, roughness: 0.88, metalness: 0.02 })),
    helmetMat: reg(new THREE.MeshStandardMaterial({ color: pal.helmet, roughness: 0.25, metalness: 0.88 })),
    turbanMat: reg(new THREE.MeshStandardMaterial({ color: pal.turban, roughness: 0.85, metalness: 0.02 })),
    shieldMat: reg(new THREE.MeshStandardMaterial({ color: pal.shield, roughness: 0.45, metalness: 0.35 })),
    horseMat: reg(new THREE.MeshStandardMaterial({ color: pal.horse, roughness: 0.68, metalness: 0.06 })),
    maneMat: reg(new THREE.MeshStandardMaterial({ color: pal.mane, roughness: 0.9, metalness: 0.02 })),
    saddleMat: reg(new THREE.MeshStandardMaterial({ color: pal.saddle, roughness: 0.65, metalness: 0.15 })),
    bannerMat: reg(
      new THREE.MeshStandardMaterial({
        color: pal.banner,
        roughness: 0.72,
        metalness: 0.08,
        side: THREE.DoubleSide,
      }),
    ),
  };
}

/**
 * Composite 10-part Articulated 3D Foot Soldier (bottom-center pivot y=0, forward -Z)
 */
export function buildFootSoldier3D(
  assets: SharedAssets3D,
  mats: ReturnType<typeof createPaletteMaterials>,
  role: 'infantry' | 'archers' | 'spear',
  castShadow: boolean,
): WarriorRig3D {
  const group = new THREE.Group();

  // Ground contact shadow
  const shadow = new THREE.Mesh(assets.shadowDiscGeo, assets.shadowDiscMat);
  shadow.position.y = 0.025;
  group.add(shadow);

  // Left & Right Leg Pivots (hip height = 0.82)
  const leftLegPivot = new THREE.Group();
  leftLegPivot.position.set(-0.12, 0.82, 0);
  const lThigh = new THREE.Mesh(assets.legGeo, mats.tunicMat);
  lThigh.position.y = -0.22;
  const lBoot = new THREE.Mesh(assets.bootGeo, assets.bootMat);
  lBoot.position.y = -0.61;
  leftLegPivot.add(lThigh, lBoot);

  const rightLegPivot = new THREE.Group();
  rightLegPivot.position.set(0.12, 0.82, 0);
  const rThigh = new THREE.Mesh(assets.legGeo, mats.tunicMat);
  rThigh.position.y = -0.22;
  const rBoot = new THREE.Mesh(assets.bootGeo, assets.bootMat);
  rBoot.position.y = -0.61;
  rightLegPivot.add(rThigh, rBoot);
  group.add(leftLegPivot, rightLegPivot);

  // Tunic + Lamellar Cuirass + Belt + Flowing Cape
  const torso = new THREE.Mesh(assets.torsoGeo, mats.tunicMat);
  torso.position.y = 1.15;
  const cuirass = new THREE.Mesh(assets.cuirassGeo, mats.armorMat);
  cuirass.position.y = 1.22;
  const belt = new THREE.Mesh(assets.beltGeo, assets.bootMat);
  belt.position.y = 0.96;
  const cape = new THREE.Mesh(assets.capeGeo, mats.capeMat);
  cape.position.set(0, 1.14, 0.22);
  cape.rotation.x = 0.14;
  group.add(torso, cuirass, belt, cape);

  // Head + Beard + Turban Wrap + Pointed Helmet
  const head = new THREE.Mesh(assets.headGeo, assets.skinMat);
  head.position.y = 1.65;
  const beard = new THREE.Mesh(assets.beardGeo, assets.beardMat);
  beard.position.set(0, 1.54, -0.1);
  beard.rotation.x = Math.PI;
  const turban = new THREE.Mesh(assets.turbanGeo, mats.turbanMat);
  turban.position.y = 1.71;
  turban.rotation.x = Math.PI / 2;
  const helmet = new THREE.Mesh(assets.helmetDomeGeo, mats.helmetMat);
  helmet.position.y = 1.69;
  const spike = new THREE.Mesh(assets.helmetSpikeGeo, assets.goldTrimMat);
  spike.position.y = 1.91;
  group.add(head, beard, turban, helmet, spike);

  // Weapon Arm Pivot (right shoulder)
  const weaponArmPivot = new THREE.Group();
  weaponArmPivot.position.set(0.29, 1.38, -0.02);
  const rArm = new THREE.Mesh(assets.armGeo, mats.armorMat);
  rArm.position.y = -0.2;
  rArm.rotation.x = -0.55;
  weaponArmPivot.add(rArm);

  let shieldGroup: THREE.Group | undefined;

  if (role === 'archers') {
    // Quiver on back + Curved Composite Bow
    const quiver = new THREE.Mesh(assets.quiverGeo, assets.woodMat);
    quiver.position.set(-0.14, 1.28, 0.22);
    quiver.rotation.z = -0.35;
    group.add(quiver);

    const bow = new THREE.Mesh(assets.bowArcGeo, assets.goldTrimMat);
    bow.position.set(-0.24, 1.32, -0.36);
    bow.rotation.y = Math.PI / 2;
    bow.rotation.z = -Math.PI * 0.45;
    group.add(bow);

    const arrow = new THREE.Mesh(assets.hiltGeo, assets.steelBladeMat);
    arrow.scale.set(0.25, 0.5, 9);
    arrow.position.set(0, -0.28, -0.26);
    weaponArmPivot.add(arrow);
  } else {
    // Left Shield Arm + Round Bossed War Shield
    shieldGroup = new THREE.Group();
    shieldGroup.position.set(-0.32, 1.2, -0.18);
    const shield = new THREE.Mesh(assets.shieldGeo, mats.shieldMat);
    shield.rotation.x = Math.PI / 2;
    shield.rotation.z = 0.25;
    const boss = new THREE.Mesh(assets.shieldBossGeo, assets.goldTrimMat);
    boss.position.z = -0.03;
    shieldGroup.add(shield, boss);
    group.add(shieldGroup);

    if (role === 'spear') {
      const shaft = new THREE.Mesh(assets.spearShaftGeo, assets.woodMat);
      shaft.rotation.x = -Math.PI * 0.38;
      shaft.position.set(0, -0.05, -0.55);
      const tip = new THREE.Mesh(assets.spearTipGeo, assets.steelBladeMat);
      tip.rotation.x = -Math.PI * 0.38;
      tip.position.set(0, 0.38, -1.48);
      weaponArmPivot.add(shaft, tip);
    } else {
      const hilt = new THREE.Mesh(assets.hiltGeo, assets.goldTrimMat);
      hilt.position.set(0, -0.32, -0.22);
      const blade = new THREE.Mesh(assets.scimitarGeo, assets.steelBladeMat);
      blade.scale.setScalar(0.85);
      blade.position.set(0, -0.32, -0.24);
      blade.rotation.x = -Math.PI * 0.42;
      blade.rotation.y = Math.PI / 2;
      weaponArmPivot.add(hilt, blade);
    }
  }

  group.add(weaponArmPivot);

  if (castShadow) {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== shadow) {
        obj.castShadow = true;
      }
    });
  }

  return {
    group,
    kind: 'foot',
    leftLegPivot,
    rightLegPivot,
    weaponArmPivot,
    shieldGroup,
    hitMaterials: [mats.tunicMat, mats.armorMat, mats.helmetMat],
  };
}

/**
 * Composite 14-part Articulated 3D Warhorse + Armored Rider (bottom-center pivot y=0, forward -Z)
 */
export function buildMountedWarrior3D(
  assets: SharedAssets3D,
  mats: ReturnType<typeof createPaletteMaterials>,
  withBanner: boolean,
  castShadow: boolean,
): WarriorRig3D {
  const group = new THREE.Group();

  const shadow = new THREE.Mesh(assets.shadowDiscGeo, assets.shadowDiscMat);
  shadow.scale.set(1.45, 1, 2.2);
  shadow.position.y = 0.03;
  group.add(shadow);

  // Horse barrel
  const barrel = new THREE.Mesh(assets.horseBarrelGeo, mats.horseMat);
  barrel.position.set(0, 1.15, 0);
  group.add(barrel);

  // 4 Articulated Horse Legs
  const frontLeft = new THREE.Group();
  frontLeft.position.set(-0.22, 0.96, -0.52);
  const flMesh = new THREE.Mesh(assets.horseLegGeo, mats.horseMat);
  flMesh.position.y = -0.46;
  frontLeft.add(flMesh);

  const frontRight = new THREE.Group();
  frontRight.position.set(0.22, 0.96, -0.52);
  const frMesh = new THREE.Mesh(assets.horseLegGeo, mats.horseMat);
  frMesh.position.y = -0.46;
  frontRight.add(frMesh);

  const backLeft = new THREE.Group();
  backLeft.position.set(-0.22, 0.96, 0.56);
  const blMesh = new THREE.Mesh(assets.horseLegGeo, mats.horseMat);
  blMesh.position.y = -0.46;
  backLeft.add(blMesh);

  const backRight = new THREE.Group();
  backRight.position.set(0.22, 0.96, 0.56);
  const brMesh = new THREE.Mesh(assets.horseLegGeo, mats.horseMat);
  brMesh.position.y = -0.46;
  backRight.add(brMesh);

  group.add(frontLeft, frontRight, backLeft, backRight);

  // Neck + Head + Snout + Ears + Mane
  const neckPivot = new THREE.Group();
  neckPivot.position.set(0, 1.32, -0.62);
  const neck = new THREE.Mesh(assets.horseNeckGeo, mats.horseMat);
  neck.position.set(0, 0.28, -0.18);
  neck.rotation.x = 0.52;
  const mane = new THREE.Mesh(assets.horseManeGeo, mats.maneMat);
  mane.position.set(0, 0.34, -0.02);
  mane.rotation.x = 0.52;
  const hHead = new THREE.Mesh(assets.horseHeadGeo, mats.horseMat);
  hHead.position.set(0, 0.56, -0.45);
  hHead.rotation.x = 0.35;
  const snout = new THREE.Mesh(assets.horseSnoutGeo, mats.horseMat);
  snout.position.set(0, 0.45, -0.68);
  snout.rotation.x = 0.35;
  const lEar = new THREE.Mesh(assets.horseEarGeo, mats.horseMat);
  lEar.position.set(-0.08, 0.74, -0.32);
  const rEar = new THREE.Mesh(assets.horseEarGeo, mats.horseMat);
  rEar.position.set(0.08, 0.74, -0.32);
  neckPivot.add(neck, mane, hHead, snout, lEar, rEar);
  group.add(neckPivot);

  // Flowing Horse Tail
  const tailPivot = new THREE.Group();
  tailPivot.position.set(0, 1.24, 0.78);
  const tail = new THREE.Mesh(assets.horseTailGeo, mats.maneMat);
  tail.position.set(0, -0.32, 0.14);
  tail.rotation.x = -0.42;
  tailPivot.add(tail);
  group.add(tailPivot);

  // Caparison Saddle Cloth
  const saddle = new THREE.Mesh(assets.saddleClothGeo, mats.saddleMat);
  saddle.position.set(0, 1.34, 0.02);
  group.add(saddle);

  // Armored Mounted Rider
  const riderTorso = new THREE.Mesh(assets.torsoGeo, mats.tunicMat);
  riderTorso.position.set(0, 1.86, 0.04);
  const riderCuirass = new THREE.Mesh(assets.cuirassGeo, mats.armorMat);
  riderCuirass.position.set(0, 1.9, 0.04);
  const riderCape = new THREE.Mesh(assets.capeGeo, mats.capeMat);
  riderCape.position.set(0, 1.76, 0.34);
  riderCape.rotation.x = 0.36;
  const riderHead = new THREE.Mesh(assets.headGeo, assets.skinMat);
  riderHead.position.set(0, 2.34, 0.02);
  const riderBeard = new THREE.Mesh(assets.beardGeo, assets.beardMat);
  riderBeard.position.set(0, 2.24, -0.08);
  riderBeard.rotation.x = Math.PI;
  const riderTurban = new THREE.Mesh(assets.turbanGeo, mats.turbanMat);
  riderTurban.position.set(0, 2.4, 0.02);
  riderTurban.rotation.x = Math.PI / 2;
  const riderHelmet = new THREE.Mesh(assets.helmetDomeGeo, mats.helmetMat);
  riderHelmet.position.set(0, 2.38, 0.02);
  const riderSpike = new THREE.Mesh(assets.helmetSpikeGeo, assets.goldTrimMat);
  riderSpike.position.set(0, 2.6, 0.02);
  group.add(
    riderTorso,
    riderCuirass,
    riderCape,
    riderHead,
    riderBeard,
    riderTurban,
    riderHelmet,
    riderSpike,
  );

  // Rider weapon arm + scimitar
  const weaponArmPivot = new THREE.Group();
  weaponArmPivot.position.set(0.3, 2.06, 0.0);
  const rArm = new THREE.Mesh(assets.armGeo, mats.armorMat);
  rArm.position.y = -0.18;
  rArm.rotation.x = -0.55;
  const hilt = new THREE.Mesh(assets.hiltGeo, assets.goldTrimMat);
  hilt.position.set(0, -0.28, -0.22);
  const blade = new THREE.Mesh(assets.scimitarGeo, assets.steelBladeMat);
  blade.scale.setScalar(0.95);
  blade.position.set(0, -0.28, -0.24);
  blade.rotation.x = -Math.PI * 0.4;
  blade.rotation.y = Math.PI / 2;
  weaponArmPivot.add(rArm, hilt, blade);
  group.add(weaponArmPivot);

  let bannerMesh: THREE.Mesh | undefined;
  if (withBanner) {
    const pole = new THREE.Mesh(assets.bannerPoleGeo, assets.woodMat);
    pole.position.set(-0.34, 2.25, 0.25);
    bannerMesh = new THREE.Mesh(assets.bannerClothGeo, mats.bannerMat);
    bannerMesh.position.set(-0.34, 3.25, 0.68);
    bannerMesh.rotation.y = Math.PI / 2;
    group.add(pole, bannerMesh);
  }

  if (castShadow) {
    group.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh && obj !== shadow) {
        obj.castShadow = true;
      }
    });
  }

  return {
    group,
    kind: 'mounted',
    leftLegPivot: frontLeft,
    rightLegPivot: frontRight,
    backLeftLegPivot: backLeft,
    backRightLegPivot: backRight,
    neckPivot,
    tailPivot,
    weaponArmPivot,
    bannerMesh,
    hitMaterials: [mats.horseMat, mats.tunicMat, mats.armorMat, mats.helmetMat],
  };
}

/**
 * First-Person Saddle View Foreground Rig:
 * Displays Khalid's black warhorse neck, ears, mane, golden bridle & saddle pommel,
 * plus Khalid's armored right arm holding a curved Damascus scimitar!
 */
export function buildFirstPersonHorseRig(assets: SharedAssets3D): FirstPersonHorseRig {
  const root = new THREE.Group();

  const blackCoat = new THREE.MeshStandardMaterial({
    color: 0x221712,
    roughness: 0.62,
    metalness: 0.08,
  });
  const darkMane = new THREE.MeshStandardMaterial({
    color: 0x0e0907,
    roughness: 0.9,
    metalness: 0.02,
  });
  const leatherMat = new THREE.MeshStandardMaterial({
    color: 0x4c2e19,
    roughness: 0.78,
    metalness: 0.06,
  });
  const tunicArmMat = new THREE.MeshStandardMaterial({
    color: 0x16523e,
    roughness: 0.78,
    metalness: 0.05,
  });
  const bracerMat = new THREE.MeshStandardMaterial({
    color: 0xc99738,
    roughness: 0.26,
    metalness: 0.85,
  });
  assets.materials.push(blackCoat, darkMane, leatherMat, tunicArmMat, bracerMat);

  // Saddle Pommel at lower edge
  const pommel = new THREE.Mesh(
    new THREE.CylinderGeometry(0.095, 0.12, 0.16, 10),
    assets.goldTrimMat,
  );
  if (pommel.geometry) assets.geometries.push(pommel.geometry);
  pommel.position.set(0, -0.74, -0.58);
  pommel.rotation.x = 0.28;
  root.add(pommel);

  // Horse neck & head group (bobs with gallop stride, sits cleanly in bottom ~18% of view)
  const horseHeadGroup = new THREE.Group();
  horseHeadGroup.position.set(0, -0.88, -0.92);

  const neck = new THREE.Mesh(assets.horseNeckGeo, blackCoat);
  neck.scale.set(0.88, 0.96, 0.88);
  neck.position.set(0, 0.06, -0.16);
  neck.rotation.x = 0.72;

  const mane = new THREE.Mesh(assets.horseManeGeo, darkMane);
  mane.scale.set(0.95, 0.96, 1.0);
  mane.position.set(0, 0.16, -0.02);
  mane.rotation.x = 0.72;

  const head = new THREE.Mesh(assets.horseHeadGeo, blackCoat);
  head.scale.set(0.86, 0.88, 0.92);
  head.position.set(0, 0.24, -0.48);
  head.rotation.x = 0.45;

  const snout = new THREE.Mesh(assets.horseSnoutGeo, blackCoat);
  snout.scale.set(0.85, 0.85, 0.9);
  snout.position.set(0, 0.15, -0.7);
  snout.rotation.x = 0.45;

  const bridle = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.013, 6, 12),
    assets.goldTrimMat,
  );
  assets.geometries.push(bridle.geometry);
  bridle.position.set(0, 0.19, -0.6);
  bridle.rotation.x = 0.45;

  const leftEar = new THREE.Mesh(assets.horseEarGeo, blackCoat);
  leftEar.position.set(-0.075, 0.4, -0.36);
  const rightEar = new THREE.Mesh(assets.horseEarGeo, blackCoat);
  rightEar.position.set(0.075, 0.4, -0.36);

  // Left & Right Leather Reins leading back to saddle
  const lRein = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 5), leatherMat);
  assets.geometries.push(lRein.geometry);
  lRein.position.set(-0.12, 0.05, -0.25);
  lRein.rotation.x = Math.PI * 0.42;
  lRein.rotation.z = 0.2;

  const rRein = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.62, 5), leatherMat);
  assets.geometries.push(rRein.geometry);
  rRein.position.set(0.12, 0.05, -0.25);
  rRein.rotation.x = Math.PI * 0.42;
  rRein.rotation.z = -0.2;

  horseHeadGroup.add(neck, mane, head, snout, bridle, leftEar, rightEar, lRein, rRein);
  root.add(horseHeadGroup);

  // Khalid's Right Sword Arm + Gleaming Scimitar (framed cleanly on lower-right without clipping top edge)
  const swordArmPivot = new THREE.Group();
  swordArmPivot.position.set(0.46, -0.44, -0.5);

  const sleeve = new THREE.Mesh(assets.armGeo, tunicArmMat);
  sleeve.position.set(0.04, -0.08, 0.08);
  sleeve.rotation.x = Math.PI * 0.42;

  const bracer = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.25, 8), bracerMat);
  assets.geometries.push(bracer.geometry);
  bracer.position.set(0, -0.02, -0.13);
  bracer.rotation.x = Math.PI * 0.45;

  const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.14, 7), leatherMat);
  assets.geometries.push(grip.geometry);
  grip.position.set(-0.02, 0.03, -0.24);

  const guard = new THREE.Mesh(assets.hiltGeo, assets.goldTrimMat);
  guard.position.set(-0.02, 0.09, -0.24);
  guard.rotation.y = Math.PI / 2;

  const blade = new THREE.Mesh(assets.scimitarGeo, assets.steelBladeMat);
  blade.scale.set(0.66, 0.66, 0.66);
  blade.position.set(-0.02, 0.1, -0.24);
  blade.rotation.set(-0.32, Math.PI / 2, -0.28);

  swordArmPivot.add(sleeve, bracer, grip, guard, blade);
  root.add(swordArmPivot);

  // Golden Slash Crescent Arc when swinging
  const arcGeo = new THREE.RingGeometry(0.42, 0.84, 24, 1, -Math.PI * 0.4, Math.PI * 0.95);
  assets.geometries.push(arcGeo);
  const slashArcMat = new THREE.MeshBasicMaterial({
    color: 0xfde68a,
    transparent: true,
    opacity: 0,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  assets.materials.push(slashArcMat);
  const slashArcMesh = new THREE.Mesh(arcGeo, slashArcMat);
  slashArcMesh.position.set(0, -0.14, -0.84);
  slashArcMesh.rotation.x = -0.32;
  slashArcMesh.visible = false;
  root.add(slashArcMesh);

  return {
    root,
    horseHeadGroup,
    leftEar,
    rightEar,
    swordArmPivot,
    slashArcMesh,
    slashArcMat,
  };
}
