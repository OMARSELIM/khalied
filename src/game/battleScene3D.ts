import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import {
  buildFirstPersonHorseRig,
  buildFootSoldier3D,
  buildMountedWarrior3D,
  createPaletteMaterials,
  createSharedAssets3D,
  type FactionPalette3D,
  type FirstPersonHorseRig,
  type SharedAssets3D,
  type WarriorRig3D,
} from './models3D';
import type {
  BattleSquad,
  BattleState,
  CampaignFront,
  EnemySquad,
  TerrainTheme,
} from './types';

export type CameraPerspective = 'first_person' | 'shoulder';

export interface CompassBlip {
  id: string;
  label: string;
  side: 'friendly' | 'enemy';
  angleOffsetRad: number; // -PI..PI relative to Khalid's heading (0 = straight ahead)
  distanceMeters: number;
  selected: boolean;
  soldiers: number;
}

const SIM_SCALE = 0.1; // 10 simulation units = 1 meter -> 120m x 70m field
const _camGoalPos = new THREE.Vector3();
const _camGoalLook = new THREE.Vector3();
const _camCurrentLook = new THREE.Vector3();
const _dummy = new THREE.Object3D();
const _partColor = new THREE.Color();
const _partDir = new THREE.Vector3();
const _partAxisZ = new THREE.Vector3(0, 0, 1);
const _partQuat = new THREE.Quaternion();

export function simToWorldX(simX: number): number {
  return (simX - 600) * SIM_SCALE;
}

export function simToWorldZ(simY: number): number {
  return (simY - 350) * SIM_SCALE;
}

export function groundHeightAt(wx: number, wz: number, terrain: TerrainTheme): number {
  // Subtle natural rolling height inside playable valley, rising gently at far perimeter
  const edgeDist = Math.max(0, Math.hypot(wx * 0.72, wz * 1.15) - 52);
  const rimRise = Math.min(12, edgeDist * 0.18);

  if (terrain === 'riverbank') {
    const riverDip = -1.15 * Math.exp(-(wx * wx) / 48);
    const bankWave = Math.sin(wz * 0.08) * 0.35 + Math.cos(wx * 0.06) * 0.25;
    return riverDip + bankWave + rimRise;
  }
  if (terrain === 'hills') {
    return (
      Math.sin(wx * 0.055 + 0.5) * 0.85 +
      Math.cos(wz * 0.075) * 0.75 +
      Math.sin((wx + wz) * 0.04) * 0.4 +
      rimRise * 1.15
    );
  }
  if (terrain === 'canyon') {
    const wallRise = Math.max(0, Math.abs(wz) - 27) * 0.55;
    return Math.sin(wx * 0.05) * 0.3 + wallRise + rimRise * 0.7;
  }
  if (terrain === 'fortress') {
    const approachSlope = THREE.MathUtils.clamp((wx - 12) * 0.045, 0, 1.8);
    return approachSlope + Math.sin(wz * 0.07) * 0.2 + rimRise * 0.8;
  }
  if (terrain === 'oasis') {
    return Math.sin(wx * 0.045) * 0.28 + Math.cos(wz * 0.055) * 0.3 + rimRise * 0.9;
  }
  // desert dunes
  return Math.sin(wx * 0.05) * 0.42 + Math.cos(wz * 0.065) * 0.38 + rimRise;
}

export function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

interface TerrainVisualConfig {
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  groundBase: string;
  groundAccent: string;
  rockColor: number;
}

const TERRAIN_CONFIG: Record<TerrainTheme, TerrainVisualConfig> = {
  desert: {
    skyTop: 0x3b6088,
    skyHorizon: 0xd8b17c,
    fogColor: 0xd2ac79,
    groundBase: '#C5A068',
    groundAccent: '#AD854D',
    rockColor: 0x8b6940,
  },
  riverbank: {
    skyTop: 0x3f6f96,
    skyHorizon: 0xcab896,
    fogColor: 0xc5b28f,
    groundBase: '#9F9463',
    groundAccent: '#7F7848',
    rockColor: 0x6c6548,
  },
  hills: {
    skyTop: 0x3b6c9c,
    skyHorizon: 0xc2c9a6,
    fogColor: 0xbac29e,
    groundBase: '#728A48',
    groundAccent: '#586E34',
    rockColor: 0x62604b,
  },
  oasis: {
    skyTop: 0x2d6996,
    skyHorizon: 0xd0dfb8,
    fogColor: 0xc4d4ad,
    groundBase: '#5D8742',
    groundAccent: '#466B30',
    rockColor: 0x665e46,
  },
  fortress: {
    skyTop: 0x485874,
    skyHorizon: 0xc69f74,
    fogColor: 0xbf996e,
    groundBase: '#A68D6A',
    groundAccent: '#866F50',
    rockColor: 0x70604c,
  },
  canyon: {
    skyTop: 0x4a5572,
    skyHorizon: 0xce9669,
    fogColor: 0xc89064,
    groundBase: '#B58152',
    groundAccent: '#946239',
    rockColor: 0x7d4c2c,
  },
};

function createTerrainTextures(
  cfg: TerrainVisualConfig,
  maxAnisotropy: number,
): { map: THREE.CanvasTexture; bumpMap: THREE.CanvasTexture } {
  const colorCanvas = document.createElement('canvas');
  colorCanvas.width = 512;
  colorCanvas.height = 512;
  const cctx = colorCanvas.getContext('2d');
  if (cctx) {
    cctx.fillStyle = cfg.groundBase;
    cctx.fillRect(0, 0, 512, 512);

    // Wind-blown sand/soil waves
    cctx.strokeStyle = cfg.groundAccent;
    cctx.globalAlpha = 0.28;
    cctx.lineWidth = 8;
    for (let y = 0; y < 512; y += 32) {
      cctx.beginPath();
      cctx.moveTo(0, y);
      cctx.bezierCurveTo(170, y - 14, 340, y + 14, 512, y);
      cctx.stroke();
    }
    // Fine pebbles & grain
    cctx.globalAlpha = 0.22;
    for (let i = 0; i < 650; i++) {
      const px = (i * 197 + 13) % 512;
      const py = (i * 313 + 71) % 512;
      cctx.fillStyle = i % 2 === 0 ? '#3E2D1A' : '#E7D1AA';
      cctx.fillRect(px, py, (i % 3) + 1, (i % 2) + 1);
    }
  }

  const map = new THREE.CanvasTexture(colorCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(22, 22);
  map.anisotropy = maxAnisotropy;

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = 256;
  bumpCanvas.height = 256;
  const bctx = bumpCanvas.getContext('2d');
  if (bctx) {
    bctx.fillStyle = '#808080';
    bctx.fillRect(0, 0, 256, 256);
    for (let y = 0; y < 256; y += 16) {
      bctx.fillStyle = y % 32 === 0 ? '#969696' : '#6c6c6c';
      bctx.fillRect(0, y, 256, 5);
    }
    for (let i = 0; i < 420; i++) {
      const px = (i * 97) % 256;
      const py = (i * 151) % 256;
      bctx.fillStyle = i % 2 === 0 ? '#a8a8a8' : '#585858';
      bctx.fillRect(px, py, 2, 2);
    }
  }
  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = THREE.RepeatWrapping;
  bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(22, 22);

  return { map, bumpMap };
}

function createSkyDomeTexture(topHex: number, horizonHex: number): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const top = new THREE.Color(topHex);
    const hor = new THREE.Color(horizonHex);
    const grad = ctx.createLinearGradient(0, 0, 0, 256);
    grad.addColorStop(0, `#${top.getHexString()}`);
    grad.addColorStop(0.54, `#${top.clone().lerp(hor, 0.55).getHexString()}`);
    grad.addColorStop(0.8, `#${hor.getHexString()}`);
    grad.addColorStop(1, `#${hor.getHexString()}`);
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 256);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function buildPalmTreeGroup(
  trunkMat: THREE.Material,
  frondMat: THREE.Material,
  geometries: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>,
): THREE.Group {
  const g = new THREE.Group();
  const segGeo = new THREE.CylinderGeometry(0.18, 0.26, 2.2, 7);
  const frondGeo = new THREE.BoxGeometry(0.32, 0.05, 2.4);
  geometries.push(segGeo, frondGeo);

  for (let s = 0; s < 3; s++) {
    const seg = new THREE.Mesh(segGeo, trunkMat);
    seg.position.set(s * 0.14, 1.05 + s * 2.0, 0);
    seg.rotation.z = -0.07 * s;
    g.add(seg);
  }
  for (let f = 0; f < 6; f++) {
    const frond = new THREE.Mesh(frondGeo, frondMat);
    const ang = (f / 6) * Math.PI * 2;
    frond.position.set(0.3 + Math.cos(ang) * 0.9, 6.2, Math.sin(ang) * 0.9);
    frond.rotation.y = -ang + Math.PI / 2;
    frond.rotation.x = 0.42;
    g.add(frond);
  }
  return g;
}

function buildWarTentGroup(
  clothMat: THREE.Material,
  trimMat: THREE.Material,
  woodMat: THREE.Material,
  geometries: Array<THREE.BufferGeometry | THREE.Material | THREE.Texture>,
): THREE.Group {
  const g = new THREE.Group();
  const baseGeo = new THREE.CylinderGeometry(1.9, 2.2, 1.8, 6);
  const roofGeo = new THREE.ConeGeometry(2.3, 1.5, 6);
  const finialGeo = new THREE.SphereGeometry(0.16, 8, 6);
  const poleGeo = new THREE.CylinderGeometry(0.06, 0.06, 3.8, 6);
  geometries.push(baseGeo, roofGeo, finialGeo, poleGeo);

  const base = new THREE.Mesh(baseGeo, clothMat);
  base.position.y = 0.9;
  const roof = new THREE.Mesh(roofGeo, trimMat);
  roof.position.y = 2.55;
  const pole = new THREE.Mesh(poleGeo, woodMat);
  pole.position.y = 1.9;
  const finial = new THREE.Mesh(finialGeo, trimMat);
  finial.position.y = 3.4;
  g.add(base, roof, pole, finial);
  return g;
}

function getPaletteForSquad(
  sq: BattleSquad | EnemySquad,
  front: CampaignFront,
): FactionPalette3D {
  if (sq.side === 'friendly') {
    const f = sq as BattleSquad;
    if (f.type === 'commander') {
      return {
        tunic: 0x144d3a,
        armor: 0xd4af37,
        cape: 0x1a5e47,
        helmet: 0xc99738,
        turban: 0x1c6e52,
        shield: 0xd4af37,
        horse: 0x221712,
        mane: 0x0e0907,
        saddle: 0xc99738,
        banner: 0x1c6e52,
      };
    }
    if (f.type === 'archers') {
      return {
        tunic: 0x23634d,
        armor: 0x7a6345,
        cape: 0x194a39,
        helmet: 0x8f7a5b,
        turban: 0xe8dcc4,
        shield: 0x6e5233,
        horse: 0x5a3d28,
        mane: 0x2b1b11,
        saddle: 0x1c6e52,
        banner: 0x2b8464,
      };
    }
    if (f.type === 'cavalry') {
      return {
        tunic: 0x17543f,
        armor: 0xb08d57,
        cape: 0x114030,
        helmet: 0x9ca3af,
        turban: 0x1c6e52,
        shield: 0x1c6e52,
        horse: 0x69442a,
        mane: 0x24160d,
        saddle: 0x1c6e52,
        banner: 0xd4af37,
      };
    }
    return {
      tunic: 0x1c6e52,
      armor: 0x8e887d,
      cape: 0x144d3a,
      helmet: 0x9ca3af,
      turban: 0xe8dcc4,
      shield: 0x1c6e52,
      horse: 0x5c3c24,
      mane: 0x24160d,
      saddle: 0x1c6e52,
      banner: 0x1f6f54,
    };
  }

  const e = sq as EnemySquad;
  if (front === 'persia') {
    if (e.archetype === 'skirmisher') {
      return {
        tunic: 0x6f235b,
        armor: 0xb0883f,
        cape: 0x451238,
        helmet: 0xc99738,
        turban: 0xd9b36c,
        shield: 0x5c1d4c,
        horse: 0x4b3629,
        mane: 0x1e140e,
        saddle: 0x6f235b,
        banner: 0x86286e,
      };
    }
    if (e.archetype === 'cataphract' || e.archetype === 'commander_guard') {
      return {
        tunic: 0x531347,
        armor: 0xd4a348,
        cape: 0x3b0b32,
        helmet: 0xe0b653,
        turban: 0x6b1d5e,
        shield: 0x6b1d5e,
        horse: 0x30262e,
        mane: 0x151014,
        saddle: 0xd4a348,
        banner: 0x7c1f6b,
      };
    }
    return {
      tunic: 0x661c56,
      armor: 0xb88f46,
      cape: 0x48103c,
      helmet: 0xc49a45,
      turban: 0x7c2368,
      shield: 0x5c1a4d,
      horse: 0x4a3228,
      mane: 0x211510,
      saddle: 0x7c2368,
      banner: 0x7c2368,
    };
  }

  if (front === 'rome') {
    if (e.archetype === 'skirmisher') {
      return {
        tunic: 0x992626,
        armor: 0x8c7355,
        cape: 0x691616,
        helmet: 0xb45309,
        turban: 0xc7a977,
        shield: 0x8c2323,
        horse: 0x523a2c,
        mane: 0x1e140e,
        saddle: 0x992626,
        banner: 0xb91c1c,
      };
    }
    if (e.archetype === 'cataphract' || e.archetype === 'commander_guard') {
      return {
        tunic: 0x7f1d1d,
        armor: 0x94a3b8,
        cape: 0x5c1111,
        helmet: 0xd97706,
        turban: 0x991b1b,
        shield: 0xb45309,
        horse: 0x3b3638,
        mane: 0x1b1819,
        saddle: 0x991b1b,
        banner: 0xb91c1c,
      };
    }
    return {
      tunic: 0x9e1c1c,
      armor: 0x8a919c,
      cape: 0x6b1414,
      helmet: 0xb45309,
      turban: 0x7f1d1d,
      shield: 0x9e1c1c,
      horse: 0x4a3228,
      mane: 0x211510,
      saddle: 0x9e1c1c,
      banner: 0xb91c1c,
    };
  }

  if (e.archetype === 'skirmisher') {
    return {
      tunic: 0x8f3926,
      armor: 0x5e4638,
      cape: 0x5c2218,
      helmet: 0x78716c,
      turban: 0xc7a977,
      shield: 0x7a3224,
      horse: 0x4b3629,
      mane: 0x1e140e,
      saddle: 0x7a2525,
      banner: 0x9e3d28,
    };
  }
  return {
    tunic: 0x9e2a2b,
    armor: 0x6e747e,
    cape: 0x6b1d1e,
    helmet: 0x8a919c,
    turban: 0x7f1d1d,
    shield: 0x8b2324,
    horse: 0x4a3228,
    mane: 0x211510,
    saddle: 0x8b2324,
    banner: 0x9e2a2b,
  };
}

interface SquadVisual3D {
  id: string;
  side: 'friendly' | 'enemy';
  isCommander: boolean;
  isMounted: boolean;
  warriors: WarriorRig3D[];
  heroKhalid?: WarriorRig3D;
  bannerGroup: THREE.Group;
  bannerCloth: THREE.Mesh;
  selectionRing?: THREE.Mesh;
  shieldWallArc?: THREE.Mesh;
  windupRing?: THREE.Mesh;
  mats: ReturnType<typeof createPaletteMaterials>;
}

export class BattleScene3D {
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private assets: SharedAssets3D;
  private terrain: TerrainTheme;
  private isSoftwareGl: boolean;
  private pmremEnv: THREE.Texture | null = null;
  private extraDisposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];
  private envGroup = new THREE.Group();
  private envDisposables: (THREE.BufferGeometry | THREE.Material | THREE.Texture)[] = [];

  private squadVisuals = new Map<string, SquadVisual3D>();
  private firstPersonRig: FirstPersonHorseRig;
  private arrowMeshes: THREE.Mesh[] = [];
  private sparkInstanced: THREE.InstancedMesh;
  private dustInstanced: THREE.InstancedMesh;
  private particleCount: number;
  private prevParticleLives: Float32Array;
  private impactRings: {
    mesh: THREE.Mesh;
    mat: THREE.MeshBasicMaterial;
    life: number;
    maxLife: number;
    maxScale: number;
  }[] = [];
  private ringCursor = 0;

  private perspective: CameraPerspective = 'first_person';
  private lookPitch = -0.06;
  private camInitialized = false;
  private disposed = false;

  constructor(container: HTMLElement, initialState: BattleState) {
    this.isSoftwareGl = detectSoftwareWebGL();
    this.terrain = initialState.terrain;
    this.particleCount = Math.max(1, initialState.particles.length);
    this.prevParticleLives = new Float32Array(this.particleCount);

    const width = Math.max(320, container.clientWidth || 1280);
    const height = Math.max(240, container.clientHeight || 720);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2),
    );
    this.renderer.setSize(width, height);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.dataset.testid = 'battlefield-3d-canvas';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    const cfg = TERRAIN_CONFIG[initialState.terrain];
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, 0.0052);

    // Mandatory Studio PBR environment reflection on all devices
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.pmremEnv = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = this.pmremEnv;
    pmrem.dispose();

    this.camera = new THREE.PerspectiveCamera(64, width / height, 0.12, 420);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.camera);

    this.assets = createSharedAssets3D();
    this.scene.add(this.envGroup);

    // Lighting Rig (warm sun + cool/ground hemisphere + rim)
    const hemi = new THREE.HemisphereLight(0x9bc8f5, 0x8b673c, 0.95);
    this.scene.add(hemi);

    const sun = new THREE.DirectionalLight(0xffe1b0, 2.1);
    sun.position.set(42, 62, -28);
    if (!this.isSoftwareGl) {
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      sun.shadow.camera.near = 5;
      sun.shadow.camera.far = 165;
      sun.shadow.camera.left = -64;
      sun.shadow.camera.right = 64;
      sun.shadow.camera.top = 52;
      sun.shadow.camera.bottom = -52;
      sun.shadow.bias = -0.0005;
      sun.shadow.normalBias = 0.02;
    }
    this.scene.add(sun);

    const rimLight = new THREE.DirectionalLight(0xffcfa0, 0.55);
    rimLight.position.set(-48, 28, 36);
    this.scene.add(rimLight);

    // Build Terrain, Sky, Landmarks, Obstacles, Squads, First-Person Rig, Pools
    this.rebuildEnvironment(initialState);
    this.buildSquads(initialState);

    this.firstPersonRig = buildFirstPersonHorseRig(this.assets);
    this.camera.add(this.firstPersonRig.root);

    // Pooled 3D Arrows
    const arrowGeo = new THREE.CylinderGeometry(0.03, 0.03, 1.35, 5);
    arrowGeo.rotateX(Math.PI / 2);
    const friendlyArrowMat = new THREE.MeshBasicMaterial({ color: 0xf4c95d });
    const enemyArrowMat = new THREE.MeshBasicMaterial({ color: 0xf87171 });
    this.extraDisposables.push(arrowGeo, friendlyArrowMat, enemyArrowMat);

    for (let i = 0; i < initialState.projectiles.length; i++) {
      const m = new THREE.Mesh(arrowGeo, i < 24 ? friendlyArrowMat : enemyArrowMat);
      m.visible = false;
      this.scene.add(m);
      this.arrowMeshes.push(m);
    }

    // Pooled 3D Sparks (Clashes & Archer Hits) + Dust Plumes via InstancedMesh
    const sparkGeo = new THREE.OctahedronGeometry(0.18, 0);
    const sparkMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.sparkInstanced = new THREE.InstancedMesh(sparkGeo, sparkMat, this.particleCount);
    this.sparkInstanced.frustumCulled = false;

    const dustGeo = new THREE.DodecahedronGeometry(0.24, 0);
    const dustMat = new THREE.MeshBasicMaterial({
      color: 0xffffff,
      transparent: true,
      opacity: 0.65,
      depthWrite: false,
    });
    this.dustInstanced = new THREE.InstancedMesh(dustGeo, dustMat, this.particleCount);
    this.dustInstanced.frustumCulled = false;

    this.extraDisposables.push(sparkGeo, sparkMat, dustGeo, dustMat);
    _partColor.setHex(0xffffff);
    for (let i = 0; i < this.particleCount; i++) {
      _dummy.position.set(0, -100, 0);
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(0.001);
      _dummy.updateMatrix();
      this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
      this.sparkInstanced.setColorAt(i, _partColor);
      this.dustInstanced.setMatrixAt(i, _dummy.matrix);
      this.dustInstanced.setColorAt(i, _partColor);
    }
    this.sparkInstanced.instanceMatrix.needsUpdate = true;
    if (this.sparkInstanced.instanceColor) this.sparkInstanced.instanceColor.needsUpdate = true;
    this.dustInstanced.instanceMatrix.needsUpdate = true;
    if (this.dustInstanced.instanceColor) this.dustInstanced.instanceColor.needsUpdate = true;
    this.scene.add(this.sparkInstanced, this.dustInstanced);

    // Pooled Impact Shockwave Rings for Squad Clashes & Successful Archer Strikes
    const ringGeo = new THREE.RingGeometry(0.45, 0.78, 20);
    ringGeo.rotateX(-Math.PI / 2);
    this.extraDisposables.push(ringGeo);
    for (let i = 0; i < 12; i++) {
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf4c95d,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      this.extraDisposables.push(ringMat);
      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.visible = false;
      this.scene.add(ringMesh);
      this.impactRings.push({
        mesh: ringMesh,
        mat: ringMat,
        life: 0,
        maxLife: 0.36,
        maxScale: 2.6,
      });
    }

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.syncState(initialState, 0.016);
  }

  public rebuildEnvironment(state: BattleState): void {
    if (this.disposed) return;
    this.terrain = state.terrain;
    while (this.envGroup.children.length > 0) {
      this.envGroup.remove(this.envGroup.children[0]);
    }
    this.envDisposables.forEach((d) => d.dispose());
    this.envDisposables.length = 0;

    const cfg = TERRAIN_CONFIG[state.terrain];
    this.scene.fog = new THREE.FogExp2(cfg.fogColor, 0.0052);

    const skyTex = createSkyDomeTexture(cfg.skyTop, cfg.skyHorizon);
    const skyGeo = new THREE.SphereGeometry(260, 20, 14);
    const skyMat = new THREE.MeshBasicMaterial({ map: skyTex, side: THREE.BackSide, fog: false });
    this.envDisposables.push(skyTex, skyGeo, skyMat);
    this.envGroup.add(new THREE.Mesh(skyGeo, skyMat));

    this.buildTerrainAndLandmarks(state, cfg);
  }

  private buildTerrainAndLandmarks(state: BattleState, cfg: TerrainVisualConfig): void {
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    const { map, bumpMap } = createTerrainTextures(cfg, maxAniso);
    const groundGeo = new THREE.PlaneGeometry(340, 340, 68, 68);
    groundGeo.rotateX(-Math.PI / 2);

    const posAttr = groundGeo.attributes.position;
    for (let i = 0; i < posAttr.count; i++) {
      const x = posAttr.getX(i);
      const z = posAttr.getZ(i);
      posAttr.setY(i, groundHeightAt(x, z, state.terrain));
    }
    posAttr.needsUpdate = true;
    groundGeo.computeVertexNormals();

    const groundMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map,
      bumpMap,
      bumpScale: 0.24,
      roughness: 0.92,
      metalness: 0.02,
    });
    const groundMesh = new THREE.Mesh(groundGeo, groundMat);
    groundMesh.receiveShadow = !this.isSoftwareGl;
    this.envDisposables.push(map, bumpMap, groundGeo, groundMat);
    this.envGroup.add(groundMesh);

    // Instanced Perimeter Boulders & Distant Ridge Outcrops (no flat floating box!)
    const rockGeo = new THREE.DodecahedronGeometry(1.4, 0);
    const rockMat = new THREE.MeshStandardMaterial({
      color: cfg.rockColor,
      roughness: 0.88,
      metalness: 0.04,
    });
    const rockCount = 54;
    const rockMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
    const tint = new THREE.Color();
    for (let i = 0; i < rockCount; i++) {
      const ang = (i / rockCount) * Math.PI * 2 + (i % 3) * 0.11;
      const rad = i < 30 ? 64 + (i % 5) * 8 : 92 + (i % 6) * 10;
      const rx = Math.cos(ang) * rad;
      const rz = Math.sin(ang) * rad * 0.72;
      const sy = i < 30 ? 0.9 + (i % 4) * 0.55 : 2.6 + (i % 5) * 1.4;
      const sx = 1.6 + (i % 4) * 0.8;
      _dummy.position.set(rx, groundHeightAt(rx, rz, state.terrain) + sy * 0.3, rz);
      _dummy.rotation.set((i % 5) * 0.2, ang, (i % 3) * 0.15);
      _dummy.scale.set(sx, sy, sx * 0.85);
      _dummy.updateMatrix();
      rockMesh.setMatrixAt(i, _dummy.matrix);
      tint.setHex(cfg.rockColor).offsetHSL(0, 0, ((i % 5) - 2) * 0.03);
      rockMesh.setColorAt(i, tint);
    }
    rockMesh.instanceMatrix.needsUpdate = true;
    if (rockMesh.instanceColor) rockMesh.instanceColor.needsUpdate = true;
    rockMesh.computeBoundingSphere();
    this.envDisposables.push(rockGeo, rockMat);
    this.envGroup.add(rockMesh);

    // Palm Groves & Command Pavilions behind friendly camp & scattered flanks
    const trunkMat = new THREE.MeshStandardMaterial({ color: 0x6e4e2e, roughness: 0.9 });
    const frondMat = new THREE.MeshStandardMaterial({ color: 0x2d6a3e, roughness: 0.78 });
    const tentClothMat = new THREE.MeshStandardMaterial({ color: 0x1c5942, roughness: 0.85 });
    const tentTrimMat = new THREE.MeshStandardMaterial({ color: 0xc99738, roughness: 0.45, metalness: 0.4 });
    this.envDisposables.push(trunkMat, frondMat, tentClothMat, tentTrimMat);

    const palmCoords: [number, number][] =
      state.terrain === 'oasis'
        ? [
            [-52, -26],
            [-48, 28],
            [-16, -34],
            [18, 33],
            [44, -30],
            [50, 28],
            [-3, -24],
            [10, 23],
          ]
        : [
            [-52, -26],
            [-48, 28],
            [-16, -34],
            [18, 33],
            [44, -30],
            [50, 28],
          ];
    for (const [px, pz] of palmCoords) {
      const palm = buildPalmTreeGroup(trunkMat, frondMat, this.envDisposables);
      palm.position.set(px, groundHeightAt(px, pz, state.terrain), pz);
      this.envGroup.add(palm);
    }

    // Two friendly command tents behind Khalid's starting camp
    const tentPositions: [number, number][] = [
      [-50, -14],
      [-52, 16],
    ];
    for (const [tx, tz] of tentPositions) {
      const tent = buildWarTentGroup(tentClothMat, tentTrimMat, trunkMat, this.envDisposables);
      tent.position.set(tx, groundHeightAt(tx, tz, state.terrain), tz);
      this.envGroup.add(tent);
    }

    // Terrain-specific Hero Landmarks visible downrange (+X)
    if (state.terrain === 'fortress') {
      const wallMat = new THREE.MeshStandardMaterial({ color: 0x9c8666, roughness: 0.85 });
      const towerGeo = new THREE.BoxGeometry(5.5, 13, 5.5);
      const wallGeo = new THREE.BoxGeometry(3.2, 7.5, 22);
      const merlonGeo = new THREE.BoxGeometry(1.4, 1.4, 1.8);
      this.envDisposables.push(wallMat, towerGeo, wallGeo, merlonGeo);

      const wallPositions = [-22, 0, 22];
      for (const wz of wallPositions) {
        const w = new THREE.Mesh(wallGeo, wallMat);
        const yBase = groundHeightAt(54, wz, state.terrain);
        w.position.set(54, yBase + 3.6, wz);
        this.envGroup.add(w);
      }
      for (const tz of [-13, 13, -34, 34]) {
        const tower = new THREE.Mesh(towerGeo, wallMat);
        const yBase = groundHeightAt(53, tz, state.terrain);
        tower.position.set(53, yBase + 6.4, tz);
        this.envGroup.add(tower);
        const merlon = new THREE.Mesh(merlonGeo, tentTrimMat);
        merlon.position.set(53, yBase + 13.5, tz);
        this.envGroup.add(merlon);
      }
    } else if (state.terrain === 'riverbank') {
      const riverGeo = new THREE.PlaneGeometry(11, 160);
      riverGeo.rotateX(-Math.PI / 2);
      const riverMat = new THREE.MeshStandardMaterial({
        color: 0x2b6e82,
        roughness: 0.16,
        metalness: 0.35,
      });
      this.envDisposables.push(riverGeo, riverMat);
      const river = new THREE.Mesh(riverGeo, riverMat);
      river.position.set(0, -0.55, 0);
      this.envGroup.add(river);
    } else if (state.terrain === 'hills') {
      // Distant Roman / frontier stone watchtowers on ridge flanks
      const stoneMat = new THREE.MeshStandardMaterial({ color: 0x9a917c, roughness: 0.84 });
      const watchGeo = new THREE.CylinderGeometry(2.1, 2.6, 8.5, 8);
      const capGeo = new THREE.ConeGeometry(2.7, 2.2, 8);
      this.envDisposables.push(stoneMat, watchGeo, capGeo);
      for (const [wx, wz] of [
        [48, -28],
        [52, 27],
      ]) {
        const yBase = groundHeightAt(wx, wz, state.terrain);
        const tower = new THREE.Mesh(watchGeo, stoneMat);
        tower.position.set(wx, yBase + 4.1, wz);
        const cap = new THREE.Mesh(capGeo, tentTrimMat);
        cap.position.set(wx, yBase + 9.2, wz);
        this.envGroup.add(tower, cap);
      }
    }

    // Simulation Obstacles (ridges, water pools, wooden palisades)
    for (const obs of state.obstacles) {
      const ox = simToWorldX(obs.x);
      const oz = simToWorldZ(obs.y);
      const oy = groundHeightAt(ox, oz, state.terrain);
      const rx = obs.rx * SIM_SCALE;
      const rz = obs.ry * SIM_SCALE;

      if (obs.kind === 'water') {
        const geo = new THREE.CircleGeometry(1, 20);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshStandardMaterial({
          color: 0x2a6678,
          roughness: 0.18,
          metalness: 0.3,
        });
        this.envDisposables.push(geo, mat);
        const m = new THREE.Mesh(geo, mat);
        m.scale.set(rx, 1, rz);
        m.position.set(ox, oy + 0.06, oz);
        this.envGroup.add(m);
      } else if (obs.kind === 'palisade') {
        const palGroup = new THREE.Group();
        const stakeGeo = new THREE.ConeGeometry(0.28, 2.6, 6);
        this.envDisposables.push(stakeGeo);
        for (let k = -3; k <= 3; k++) {
          const stake = new THREE.Mesh(stakeGeo, trunkMat);
          stake.position.set((k % 2) * 0.4, 1.15, (k / 3.5) * rz);
          stake.rotation.z = 0.25;
          palGroup.add(stake);
        }
        palGroup.position.set(ox, oy, oz);
        this.envGroup.add(palGroup);
      } else {
        const ridgeGeo = new THREE.ConeGeometry(1, 2.8, 7);
        this.envDisposables.push(ridgeGeo);
        const ridge = new THREE.Mesh(ridgeGeo, rockMat);
        ridge.scale.set(rx, 1, rz);
        ridge.position.set(ox, oy + 1.0, oz);
        this.envGroup.add(ridge);
      }
    }
  }

  private buildSquads(state: BattleState): void {
    const castShadow = !this.isSoftwareGl;

    const createForSquad = (sq: BattleSquad | EnemySquad) => {
      const mats = createPaletteMaterials(this.assets, getPaletteForSquad(sq, state.front));
      const isCommander = sq.side === 'friendly' && (sq as BattleSquad).type === 'commander';
      const isMounted =
        isCommander ||
        (sq.side === 'friendly' && (sq as BattleSquad).type === 'cavalry') ||
        (sq.side === 'enemy' && (sq as EnemySquad).archetype === 'cataphract');
      const isArchers =
        (sq.side === 'friendly' && (sq as BattleSquad).type === 'archers') ||
        (sq.side === 'enemy' && (sq as EnemySquad).archetype === 'skirmisher');
      const isPhalanx = sq.side === 'enemy' && (sq as EnemySquad).archetype === 'phalanx';

      const maxVisuals = isCommander ? 0 : isMounted ? 5 : 7;
      const warriors: WarriorRig3D[] = [];

      for (let i = 0; i < maxVisuals; i++) {
        const rig = isMounted
          ? buildMountedWarrior3D(this.assets, mats, false, castShadow)
          : buildFootSoldier3D(
              this.assets,
              mats,
              isArchers ? 'archers' : isPhalanx ? 'spear' : 'infantry',
              castShadow,
            );
        this.scene.add(rig.group);
        warriors.push(rig);
      }

      let heroKhalid: WarriorRig3D | undefined;
      if (isCommander) {
        heroKhalid = buildMountedWarrior3D(this.assets, mats, true, castShadow);
        heroKhalid.group.scale.setScalar(1.14);
        this.scene.add(heroKhalid.group);
      }

      // Battalion Standard Banner Pole
      const bannerGroup = new THREE.Group();
      const pole = new THREE.Mesh(this.assets.bannerPoleGeo, this.assets.woodMat);
      pole.position.y = 2.6;
      const bannerCloth = new THREE.Mesh(this.assets.bannerClothGeo, mats.bannerMat);
      bannerCloth.scale.set(1.45, 1.35, 1);
      bannerCloth.position.set(0.62, 3.65, 0);
      bannerGroup.add(pole, bannerCloth);
      this.scene.add(bannerGroup);

      let selectionRing: THREE.Mesh | undefined;
      let shieldWallArc: THREE.Mesh | undefined;
      let windupRing: THREE.Mesh | undefined;

      if (sq.side === 'friendly' && !isCommander) {
        const selGeo = new THREE.RingGeometry(sq.radius * SIM_SCALE * 0.85, sq.radius * SIM_SCALE * 0.98, 28);
        selGeo.rotateX(-Math.PI / 2);
        const selMat = new THREE.MeshBasicMaterial({
          color: 0xf4c95d,
          transparent: true,
          opacity: 0.72,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.extraDisposables.push(selGeo, selMat);
        selectionRing = new THREE.Mesh(selGeo, selMat);
        this.scene.add(selectionRing);

        const swGeo = new THREE.RingGeometry(
          sq.radius * SIM_SCALE * 0.95,
          sq.radius * SIM_SCALE * 1.12,
          18,
          1,
          -Math.PI * 0.35,
          Math.PI * 0.7,
        );
        swGeo.rotateX(-Math.PI / 2);
        const swMat = new THREE.MeshBasicMaterial({
          color: 0x6ee7b7,
          transparent: true,
          opacity: 0.85,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.extraDisposables.push(swGeo, swMat);
        shieldWallArc = new THREE.Mesh(swGeo, swMat);
        shieldWallArc.visible = false;
        this.scene.add(shieldWallArc);
      }

      if (sq.side === 'enemy' && (sq as EnemySquad).archetype === 'cataphract') {
        const wGeo = new THREE.RingGeometry(1.8, 2.3, 24);
        wGeo.rotateX(-Math.PI / 2);
        const wMat = new THREE.MeshBasicMaterial({
          color: 0xef4444,
          transparent: true,
          opacity: 0.8,
          side: THREE.DoubleSide,
          depthWrite: false,
        });
        this.extraDisposables.push(wGeo, wMat);
        windupRing = new THREE.Mesh(wGeo, wMat);
        windupRing.visible = false;
        this.scene.add(windupRing);
      }

      this.squadVisuals.set(sq.id, {
        id: sq.id,
        side: sq.side,
        isCommander,
        isMounted,
        warriors,
        heroKhalid,
        bannerGroup,
        bannerCloth,
        selectionRing,
        shieldWallArc,
        windupRing,
        mats,
      });
    };

    state.friendlySquads.forEach(createForSquad);
    state.enemySquads.forEach(createForSquad);
  }

  public setPerspective(mode: CameraPerspective): void {
    this.perspective = mode;
  }

  public getPerspective(): CameraPerspective {
    return this.perspective;
  }

  public adjustPitch(deltaPitch: number): void {
    this.lookPitch = THREE.MathUtils.clamp(this.lookPitch + deltaPitch, -0.45, 0.38);
  }

  public isSoftwareMode(): boolean {
    return this.isSoftwareGl;
  }

  public resize(width: number, height: number): void {
    if (this.disposed || width <= 0 || height <= 0) return;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
  }

  public getCompassBlips(state: BattleState): CompassBlip[] {
    const khalid = state.friendlySquads.find((s) => s.id === 'khalid');
    if (!khalid) return [];
    const blips: CompassBlip[] = [];

    const pushSquad = (sq: BattleSquad | EnemySquad) => {
      if (sq.hp <= 0) return;
      if (sq.id === 'khalid') return;
      const dx = sq.pos.x - khalid.pos.x;
      const dy = sq.pos.y - khalid.pos.y;
      const targetAngle = Math.atan2(dy, dx);
      let diff = targetAngle - khalid.facing;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;

      blips.push({
        id: sq.id,
        label:
          sq.side === 'friendly'
            ? sq.id === 'infantry'
              ? 'المشاة'
              : sq.id === 'archers'
                ? 'الرماة'
                : 'الفرسان'
            : 'عدو',
        side: sq.side,
        angleOffsetRad: diff,
        distanceMeters: Math.round(Math.hypot(dx, dy) * SIM_SCALE),
        selected: sq.side === 'friendly' && state.selectedSquadIds.includes(sq.id),
        soldiers: sq.soldiers,
      });
    };

    state.friendlySquads.forEach(pushSquad);
    state.enemySquads.forEach(pushSquad);
    return blips;
  }

  public syncState(state: BattleState, dt: number): void {
    if (this.disposed) return;

    const allSquads: (BattleSquad | EnemySquad)[] = [
      ...state.friendlySquads,
      ...state.enemySquads,
    ];

    for (const sq of allSquads) {
      const vis = this.squadVisuals.get(sq.id);
      if (!vis) continue;

      const alive = sq.hp > 0;
      const koProgress = alive ? 0 : 1 - Math.max(0, sq.koTimer / 0.45);
      const visibleBase = alive || sq.koTimer > 0;
      const squadWX = simToWorldX(sq.pos.x);
      const squadWZ = simToWorldZ(sq.pos.y);
      const squadWY = groundHeightAt(squadWX, squadWZ, state.terrain);

      const swingRatio = sq.attackSwingTimer > 0 ? 1 - sq.attackSwingTimer / 0.24 : 0;
      const flashEmissive = sq.hitFlashTimer > 0 ? 0.85 : 0;

      // Update emissive flash cleanly on squad materials
      for (const m of [vis.mats.tunicMat, vis.mats.armorMat, vis.mats.horseMat]) {
        m.emissive.setHex(flashEmissive > 0 ? 0xffffff : 0x000000);
        m.emissiveIntensity = flashEmissive;
      }

      // Banner standard
      vis.bannerGroup.visible = alive && !vis.isCommander;
      if (vis.bannerGroup.visible) {
        vis.bannerGroup.position.set(squadWX, squadWY, squadWZ);
        vis.bannerCloth.rotation.y = Math.sin(state.elapsed * 4.5 + squadWX) * 0.22;
      }

      // Ground selection & shield-wall indicators
      if (vis.selectionRing) {
        vis.selectionRing.visible =
          alive && state.status === 'active' && state.selectedSquadIds.includes(sq.id);
        vis.selectionRing.position.set(squadWX, squadWY + 0.08, squadWZ);
      }
      if (vis.shieldWallArc) {
        vis.shieldWallArc.visible =
          alive && state.status === 'active' && (sq as BattleSquad).order === 'shield_wall';
        vis.shieldWallArc.position.set(squadWX, squadWY + 0.1, squadWZ);
        vis.shieldWallArc.rotation.y = -sq.facing;
      }
      if (vis.windupRing) {
        const en = sq as EnemySquad;
        vis.windupRing.visible = alive && en.aiState === 'windup' && Boolean(en.windupTargetPos);
        if (vis.windupRing.visible && en.windupTargetPos) {
          const tx = simToWorldX(en.windupTargetPos.x);
          const tz = simToWorldZ(en.windupTargetPos.y);
          vis.windupRing.position.set(tx, groundHeightAt(tx, tz, state.terrain) + 0.12, tz);
        }
      }

      // Khalid Hero Mesh (hidden in first-person saddle view, visible in over-the-shoulder view)
      if (vis.heroKhalid) {
        vis.heroKhalid.group.visible = visibleBase && this.perspective === 'shoulder';
        if (vis.heroKhalid.group.visible) {
          vis.heroKhalid.group.position.set(squadWX, squadWY, squadWZ);
          vis.heroKhalid.group.rotation.y = -sq.facing - Math.PI / 2;
          vis.heroKhalid.group.rotation.z = alive ? 0 : koProgress * 1.1;
          this.animateRig(vis.heroKhalid, sq.walkPhase, swingRatio, false, state.elapsed);
        }
      }

      // Formation Warriors
      const ratio = sq.maxSoldiers > 0 ? sq.soldiers / sq.maxSoldiers : 0;
      const activeCount = alive ? Math.max(1, Math.ceil(ratio * vis.warriors.length)) : vis.warriors.length;
      const cols = vis.isCommander ? 1 : vis.isMounted ? 2 : 3;
      const spacingX = vis.isMounted ? 2.4 : 1.75;
      const spacingZ = vis.isMounted ? 2.8 : 1.85;
      const isShieldWall =
        sq.side === 'friendly' && (sq as BattleSquad).order === 'shield_wall';

      const cosF = Math.cos(sq.facing);
      const sinF = Math.sin(sq.facing);

      for (let i = 0; i < vis.warriors.length; i++) {
        const rig = vis.warriors[i];
        const show = visibleBase && (alive ? i < activeCount : koProgress < 1);
        rig.group.visible = show;
        if (!show) continue;

        let localForward = 0;
        let localRight = 0;
        if (vis.isCommander) {
          // Two mounted escort bodyguards slightly behind Khalid's shoulders
          localForward = -2.2;
          localRight = i === 0 ? -2.3 : 2.3;
        } else {
          const r = Math.floor(i / cols);
          const c = i % cols;
          const rows = Math.ceil(activeCount / cols);
          localRight = (c - (cols - 1) / 2) * spacingX;
          localForward = ((rows - 1) / 2 - r) * spacingZ;
        }

        // Convert local forward (+cosF, +sinF) & local right (-sinF, +cosF) to world XZ
        const wx = squadWX + localForward * cosF - localRight * sinF;
        const wz = squadWZ + localForward * sinF + localRight * cosF;
        const wy = groundHeightAt(wx, wz, state.terrain);

        rig.group.position.set(wx, wy, wz);
        rig.group.rotation.y = -sq.facing - Math.PI / 2;
        rig.group.rotation.z = alive ? 0 : koProgress * 1.15;
        this.animateRig(rig, sq.walkPhase + i * 0.75, swingRatio, isShieldWall, state.elapsed);
      }
    }

    // Sync Pooled 3D Arrows
    for (let i = 0; i < state.projectiles.length; i++) {
      const p = state.projectiles[i];
      const mesh = this.arrowMeshes[i];
      if (!mesh) continue;
      mesh.visible = p.active;
      if (!p.active) continue;

      const t = p.progress;
      const sx = simToWorldX(p.start.x);
      const sz = simToWorldZ(p.start.y);
      const tx = simToWorldX(p.target.x);
      const tz = simToWorldZ(p.target.y);
      const px = THREE.MathUtils.lerp(sx, tx, t);
      const pz = THREE.MathUtils.lerp(sz, tz, t);
      const groundY = groundHeightAt(px, pz, state.terrain);
      const arcY = Math.sin(t * Math.PI) * 5.2 + 1.4;
      mesh.position.set(px, groundY + arcY, pz);
      mesh.lookAt(tx, groundHeightAt(tx, tz, state.terrain) + 1.2, tz);
    }

    // Sync Pooled 3D Spark Shards, Dust Plumes, and Impact Shockwave Rings
    let ringsSpawnedThisStep = 0;
    let lastRingX = -9999;
    let lastRingZ = -9999;

    for (let i = 0; i < this.particleCount; i++) {
      const p = state.particles[i];
      if (!p || !p.active) {
        this.prevParticleLives[i] = 0;
        _dummy.position.set(0, -100, 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
        this.dustInstanced.setMatrixAt(i, _dummy.matrix);
        continue;
      }

      const isFreshSpawn = p.life > this.prevParticleLives[i] + 0.02;
      this.prevParticleLives[i] = p.life;

      const px = simToWorldX(p.x);
      const pz = simToWorldZ(p.y);
      const py = groundHeightAt(px, pz, state.terrain) + p.height;
      const lifeRatio = Math.max(0.05, p.life / Math.max(0.01, p.maxLife));
      _partColor.set(p.color);

      if (
        isFreshSpawn &&
        ringsSpawnedThisStep < 2 &&
        (p.kind === 'arrow_hit' || p.kind === 'clash') &&
        Math.hypot(px - lastRingX, pz - lastRingZ) > 2.2
      ) {
        ringsSpawnedThisStep += 1;
        lastRingX = px;
        lastRingZ = pz;
        const ring = this.impactRings[this.ringCursor];
        this.ringCursor = (this.ringCursor + 1) % this.impactRings.length;
        ring.life = p.kind === 'arrow_hit' ? 0.36 : 0.3;
        ring.maxLife = ring.life;
        ring.maxScale = p.kind === 'arrow_hit' ? 3.1 : 2.35;
        ring.mat.color.copy(_partColor);
        ring.mesh.position.set(px, groundHeightAt(px, pz, state.terrain) + (p.kind === 'arrow_hit' ? 0.95 : 0.45), pz);
        ring.mesh.visible = true;
      }

      if (p.kind === 'dust') {
        // Hide spark slot
        _dummy.position.set(0, -100, 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.sparkInstanced.setMatrixAt(i, _dummy.matrix);

        // Render expanding dust puff
        const puffScale = p.size * 0.28 * (0.65 + (1 - lifeRatio) * 0.95) * Math.min(1, lifeRatio * 2.2);
        _dummy.position.set(px, py, pz);
        _dummy.rotation.set(i * 0.4, state.elapsed * 1.4 + i, i * 0.25);
        _dummy.scale.setScalar(puffScale);
        _dummy.updateMatrix();
        this.dustInstanced.setMatrixAt(i, _dummy.matrix);
        this.dustInstanced.setColorAt(i, _partColor);
      } else {
        // Hide dust slot
        _dummy.position.set(0, -100, 0);
        _dummy.rotation.set(0, 0, 0);
        _dummy.scale.setScalar(0.001);
        _dummy.updateMatrix();
        this.dustInstanced.setMatrixAt(i, _dummy.matrix);

        // Orient elongated spark/splinter shard along 3D velocity
        _partDir.set(p.vx * SIM_SCALE, p.vz, p.vy * SIM_SCALE);
        if (_partDir.lengthSq() > 1e-4) {
          _partDir.normalize();
          _partQuat.setFromUnitVectors(_partAxisZ, _partDir);
        } else {
          _partQuat.identity();
        }
        const s = p.size * (p.kind === 'arrow_hit' ? 0.34 : 0.3) * Math.sqrt(lifeRatio);
        _dummy.position.set(px, py, pz);
        _dummy.quaternion.copy(_partQuat);
        _dummy.scale.set(s * 0.62, s * 0.62, s * 2.25);
        _dummy.updateMatrix();
        this.sparkInstanced.setMatrixAt(i, _dummy.matrix);
        this.sparkInstanced.setColorAt(i, _partColor);
      }
    }

    this.sparkInstanced.instanceMatrix.needsUpdate = true;
    if (this.sparkInstanced.instanceColor) this.sparkInstanced.instanceColor.needsUpdate = true;
    this.dustInstanced.instanceMatrix.needsUpdate = true;
    if (this.dustInstanced.instanceColor) this.dustInstanced.instanceColor.needsUpdate = true;

    // Update Impact Shockwave Rings
    for (let i = 0; i < this.impactRings.length; i++) {
      const ring = this.impactRings[i];
      if (ring.life <= 0) {
        ring.mesh.visible = false;
        continue;
      }
      ring.life = Math.max(0, ring.life - dt);
      const t = 1 - ring.life / Math.max(0.01, ring.maxLife);
      const sc = 0.55 + t * ring.maxScale;
      ring.mesh.scale.set(sc, 1, sc);
      ring.mat.opacity = (1 - t) * 0.78;
      if (ring.life <= 0) {
        ring.mesh.visible = false;
      }
    }

    // Update Khalid Camera & First-Person Saddle Rig
    this.updateCameraAndFirstPersonRig(state, dt);
  }

  private animateRig(
    rig: WarriorRig3D,
    walkPhase: number,
    swingRatio: number,
    shieldWall: boolean,
    elapsed: number,
  ): void {
    const stride = Math.sin(walkPhase);
    if (rig.kind === 'foot') {
      rig.leftLegPivot.rotation.x = stride * 0.45;
      rig.rightLegPivot.rotation.x = -stride * 0.45;
      if (rig.shieldGroup) {
        rig.shieldGroup.position.z = shieldWall ? -0.34 : -0.18;
        rig.shieldGroup.position.x = shieldWall ? -0.18 : -0.32;
      }
    } else {
      const gallopB = Math.sin(walkPhase + Math.PI * 0.85);
      rig.leftLegPivot.rotation.x = stride * 0.55;
      rig.rightLegPivot.rotation.x = stride * 0.42;
      if (rig.backLeftLegPivot) rig.backLeftLegPivot.rotation.x = gallopB * 0.52;
      if (rig.backRightLegPivot) rig.backRightLegPivot.rotation.x = gallopB * 0.4;
      if (rig.neckPivot) rig.neckPivot.rotation.x = stride * 0.08;
      if (rig.tailPivot) rig.tailPivot.rotation.x = Math.sin(elapsed * 5) * 0.14;
    }

    const swingAngle = swingRatio > 0 ? Math.sin(swingRatio * Math.PI) * 1.35 : 0;
    rig.weaponArmPivot.rotation.x = -swingAngle;
    rig.weaponArmPivot.rotation.z = swingRatio > 0 ? -swingAngle * 0.45 : 0;
  }

  private updateCameraAndFirstPersonRig(state: BattleState, dt: number): void {
    const khalid = state.friendlySquads.find((s) => s.id === 'khalid') ?? state.friendlySquads[0];
    if (!khalid) return;

    const kx = simToWorldX(khalid.pos.x);
    const kz = simToWorldZ(khalid.pos.y);
    const ky = groundHeightAt(kx, kz, state.terrain);
    const speedMag = Math.hypot(khalid.vel.x, khalid.vel.y);
    const ridingBob = speedMag > 5 ? Math.abs(Math.sin(khalid.walkPhase)) * 0.09 : Math.sin(state.elapsed * 2) * 0.015;
    const fwdX = Math.cos(khalid.facing);
    const fwdZ = Math.sin(khalid.facing);

    if (this.perspective === 'first_person') {
      this.firstPersonRig.root.visible = true;
      _camGoalPos.set(kx, ky + 2.38 + ridingBob, kz);

      if (!this.camInitialized) {
        this.camera.position.copy(_camGoalPos);
        this.camInitialized = true;
      } else {
        const smooth = 1 - Math.exp(-18 * Math.max(dt, 0.016));
        this.camera.position.lerp(_camGoalPos, smooth);
      }

      // Trauma rotational shake
      const trauma = state.cameraShake * state.cameraShake;
      const shakeYaw = trauma * Math.sin(state.elapsed * 52) * 0.045;
      const shakePitch = trauma * Math.cos(state.elapsed * 46) * 0.035;

      this.camera.rotation.y = -khalid.facing - Math.PI / 2 + shakeYaw;
      this.camera.rotation.x = this.lookPitch + shakePitch;
      this.camera.rotation.z = -state.khalidRiderInput.turn * 0.035;

      // Animate First-Person Horse Neck/Ears + Khalid's Scimitar Arm
      this.firstPersonRig.horseHeadGroup.position.y = -0.88 - ridingBob * 0.38;
      this.firstPersonRig.horseHeadGroup.rotation.x =
        speedMag > 5 ? Math.sin(khalid.walkPhase) * 0.06 : Math.sin(state.elapsed * 1.8) * 0.015;
      this.firstPersonRig.leftEar.rotation.x = Math.sin(state.elapsed * 3.1) * 0.08;
      this.firstPersonRig.rightEar.rotation.x = Math.cos(state.elapsed * 2.7) * 0.08;

      if (state.khalidSlashArcTimer > 0) {
        const p = 1 - Math.min(1, state.khalidSlashArcTimer / 0.38);
        const arc = Math.sin(p * Math.PI);
        this.firstPersonRig.swordArmPivot.position.set(
          0.46 - arc * 0.74,
          -0.44 + arc * 0.2,
          -0.5 - arc * 0.18,
        );
        this.firstPersonRig.swordArmPivot.rotation.set(-0.55 - arc * 0.75, p * 1.85, 0.8 + p * 0.95);
        this.firstPersonRig.slashArcMesh.visible = true;
        this.firstPersonRig.slashArcMesh.rotation.z = -0.65 + p * 1.95;
        this.firstPersonRig.slashArcMat.opacity = (1 - p) * 0.92;
      } else {
        this.firstPersonRig.swordArmPivot.position.set(
          0.46,
          -0.44 - ridingBob * 0.22,
          -0.5,
        );
        this.firstPersonRig.swordArmPivot.rotation.set(0.06 * Math.sin(khalid.walkPhase), 0, -0.06);
        this.firstPersonRig.slashArcMesh.visible = false;
      }
    } else {
      // Over-the-Shoulder Mounted View
      this.firstPersonRig.root.visible = false;
      const rightX = -fwdZ;
      const rightZ = fwdX;
      _camGoalPos.set(
        kx - fwdX * 4.6 + rightX * 0.85,
        ky + 3.15 + ridingBob * 0.4,
        kz - fwdZ * 4.6 + rightZ * 0.85,
      );
      _camGoalLook.set(kx + fwdX * 8, ky + 1.85 + this.lookPitch * 4.5, kz + fwdZ * 8);

      if (!this.camInitialized) {
        this.camera.position.copy(_camGoalPos);
        _camCurrentLook.copy(_camGoalLook);
        this.camInitialized = true;
      } else {
        const smooth = 1 - Math.exp(-11 * Math.max(dt, 0.016));
        this.camera.position.lerp(_camGoalPos, smooth);
        _camCurrentLook.lerp(_camGoalLook, smooth);
      }
      this.camera.lookAt(_camCurrentLook);
    }
  }

  public render(): void {
    if (this.disposed) return;
    this.renderer.render(this.scene, this.camera);
  }

  public getGlContext(): WebGL2RenderingContext | null {
    return this.renderer.getContext() as WebGL2RenderingContext | null;
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.assets.dispose();
    this.envDisposables.forEach((d) => d.dispose());
    this.extraDisposables.forEach((d) => d.dispose());
    this.pmremEnv?.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
    this.renderer.dispose();
  }
}
