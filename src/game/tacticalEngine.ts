import {
  INITIAL_CAMPAIGN_SAVE,
  RECRUIT_OPTIONS,
  TERRITORIES,
  UPGRADE_COSTS,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from './campaignData';
import type {
  ArmyRoster,
  BattleAudioEvent,
  BattleObstacle,
  BattleOutcomeStats,
  BattleSquad,
  BattleState,
  CampaignSave,
  DeploymentPreset,
  EnemySquad,
  FloatingCallout,
  OrderType,
  Particle,
  ParticleKind,
  Projectile,
  TerrainTheme,
  Territory,
  Vec2,
} from './types';

const PARTICLE_POOL_SIZE = 300;
const PROJECTILE_POOL_SIZE = 48;
const CALLOUT_POOL_SIZE = 24;
const MAX_CONCURRENT_WINDUP_TOKENS = 3;
const STORAGE_KEY = 'khalid_conquest_save_v1';

export function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

export function dist(a: Vec2, b: Vec2): number {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  return Math.hypot(dx, dy);
}

export function normalize(dx: number, dy: number): Vec2 {
  const len = Math.hypot(dx, dy);
  if (len < 1e-6) return { x: 0, y: 0 };
  return { x: dx / len, y: dy / len };
}

export function computeFlankMultiplier(
  attackerPos: Vec2,
  defenderPos: Vec2,
  defenderFacing: number,
): { multiplier: number; isFlank: boolean } {
  const toAttacker = normalize(attackerPos.x - defenderPos.x, attackerPos.y - defenderPos.y);
  const facingDir = { x: Math.cos(defenderFacing), y: Math.sin(defenderFacing) };
  const dot = toAttacker.x * facingDir.x + toAttacker.y * facingDir.y;
  // dot < 0 means rear hemisphere; dot < 0.28 includes side flanks
  if (dot < -0.15) {
    return { multiplier: 1.75, isFlank: true };
  }
  if (dot < 0.28) {
    return { multiplier: 1.45, isFlank: true };
  }
  return { multiplier: 1.0, isFlank: false };
}

export function isTerritoryUnlocked(save: CampaignSave, territoryId: string): boolean {
  const territory = TERRITORIES.find((t) => t.id === territoryId);
  if (!territory) return false;
  if (!territory.prerequisiteId) return true;
  return (
    save.conqueredIds.includes(territory.prerequisiteId) ||
    save.conqueredIds.includes(territoryId)
  );
}

export function getNextUnlockedTerritory(save: CampaignSave): Territory {
  for (const territory of TERRITORIES) {
    if (!save.conqueredIds.includes(territory.id) && isTerritoryUnlocked(save, territory.id)) {
      return territory;
    }
  }
  return TERRITORIES[TERRITORIES.length - 1];
}

export function getWeaponUpgradeCost(currentLevel: number): number {
  return UPGRADE_COSTS.weaponBase + (currentLevel - 1) * 95;
}

export function getArmorUpgradeCost(currentLevel: number): number {
  return UPGRADE_COSTS.armorBase + (currentLevel - 1) * 95;
}

export function recruitTroops(
  save: CampaignSave,
  unitType: 'infantry' | 'archers' | 'cavalry',
): { save: CampaignSave; success: boolean; reason?: string } {
  const opt = RECRUIT_OPTIONS[unitType];
  if (save.spoils < opt.cost) {
    return { save, success: false, reason: 'الغنائم غير كافية' };
  }
  const current =
    unitType === 'infantry'
      ? save.roster.infantryCount
      : unitType === 'archers'
        ? save.roster.archersCount
        : save.roster.cavalryCount;

  if (current >= opt.max) {
    return { save, success: false, reason: 'اكتمل نصاب هذه الفرقة' };
  }

  const nextVal = Math.min(opt.max, current + opt.amount);
  const nextRoster: ArmyRoster = {
    ...save.roster,
    infantryCount: unitType === 'infantry' ? nextVal : save.roster.infantryCount,
    archersCount: unitType === 'archers' ? nextVal : save.roster.archersCount,
    cavalryCount: unitType === 'cavalry' ? nextVal : save.roster.cavalryCount,
  };

  return {
    save: {
      ...save,
      spoils: save.spoils - opt.cost,
      roster: nextRoster,
    },
    success: true,
  };
}

export function upgradeEquipment(
  save: CampaignSave,
  kind: 'weapon' | 'armor',
): { save: CampaignSave; success: boolean; reason?: string } {
  const currentLevel = kind === 'weapon' ? save.roster.weaponLevel : save.roster.armorLevel;
  if (currentLevel >= UPGRADE_COSTS.maxLevel) {
    return { save, success: false, reason: 'بلغت الترقية حدها الأقصى' };
  }
  const cost = kind === 'weapon' ? getWeaponUpgradeCost(currentLevel) : getArmorUpgradeCost(currentLevel);
  if (save.spoils < cost) {
    return { save, success: false, reason: 'الغنائم غير كافية' };
  }
  return {
    save: {
      ...save,
      spoils: save.spoils - cost,
      roster: {
        ...save.roster,
        weaponLevel: kind === 'weapon' ? currentLevel + 1 : save.roster.weaponLevel,
        armorLevel: kind === 'armor' ? currentLevel + 1 : save.roster.armorLevel,
      },
    },
    success: true,
  };
}

export function applyBattleVictory(save: CampaignSave, outcome: BattleOutcomeStats): CampaignSave {
  if (!outcome.victory) {
    return {
      ...save,
      spoils: save.spoils + (outcome.retreated ? outcome.spoilsEarned : 0),
      totalEnemyDefeated: save.totalEnemyDefeated + outcome.enemyDefeated,
    };
  }
  const conqueredIds = save.conqueredIds.includes(outcome.territoryId)
    ? save.conqueredIds
    : [...save.conqueredIds, outcome.territoryId];

  return {
    ...save,
    spoils: save.spoils + outcome.spoilsEarned,
    conqueredIds,
    battlesWon: save.battlesWon + 1,
    totalEnemyDefeated: save.totalEnemyDefeated + outcome.enemyDefeated,
  };
}

export function loadCampaignSave(): CampaignSave {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return structuredClone(INITIAL_CAMPAIGN_SAVE);
    }
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return structuredClone(INITIAL_CAMPAIGN_SAVE);
    const parsed = JSON.parse(raw) as Partial<CampaignSave>;
    return {
      spoils: typeof parsed.spoils === 'number' ? parsed.spoils : INITIAL_CAMPAIGN_SAVE.spoils,
      conqueredIds: Array.isArray(parsed.conqueredIds) ? parsed.conqueredIds : [],
      roster: {
        infantryCount: parsed.roster?.infantryCount ?? INITIAL_CAMPAIGN_SAVE.roster.infantryCount,
        archersCount: parsed.roster?.archersCount ?? INITIAL_CAMPAIGN_SAVE.roster.archersCount,
        cavalryCount: parsed.roster?.cavalryCount ?? INITIAL_CAMPAIGN_SAVE.roster.cavalryCount,
        armorLevel: parsed.roster?.armorLevel ?? 1,
        weaponLevel: parsed.roster?.weaponLevel ?? 1,
      },
      battlesWon: parsed.battlesWon ?? 0,
      totalEnemyDefeated: parsed.totalEnemyDefeated ?? 0,
    };
  } catch {
    return structuredClone(INITIAL_CAMPAIGN_SAVE);
  }
}

export function saveCampaignSave(save: CampaignSave): void {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function resetCampaignSave(): CampaignSave {
  const fresh = structuredClone(INITIAL_CAMPAIGN_SAVE);
  saveCampaignSave(fresh);
  return fresh;
}

function createObstaclesForTerrain(terrain: TerrainTheme): BattleObstacle[] {
  if (terrain === 'riverbank') {
    return [
      { x: 600, y: 120, rx: 70, ry: 85, kind: 'water' },
      { x: 600, y: 580, rx: 70, ry: 85, kind: 'water' },
    ];
  }
  if (terrain === 'hills') {
    return [
      { x: 520, y: 210, rx: 65, ry: 42, kind: 'ridge' },
      { x: 690, y: 490, rx: 70, ry: 45, kind: 'ridge' },
    ];
  }
  if (terrain === 'fortress') {
    return [
      { x: 760, y: 130, rx: 32, ry: 80, kind: 'palisade' },
      { x: 760, y: 570, rx: 32, ry: 80, kind: 'palisade' },
    ];
  }
  if (terrain === 'canyon') {
    return [
      { x: 580, y: 80, rx: 140, ry: 42, kind: 'ridge' },
      { x: 580, y: 620, rx: 140, ry: 42, kind: 'ridge' },
    ];
  }
  if (terrain === 'oasis') {
    return [
      { x: 590, y: 155, rx: 62, ry: 52, kind: 'water' },
      { x: 640, y: 545, rx: 62, ry: 52, kind: 'water' },
    ];
  }
  return [
    { x: 590, y: 250, rx: 58, ry: 32, kind: 'ridge' },
  ];
}

function createParticlePool(): Particle[] {
  return Array.from({ length: PARTICLE_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    height: 0.6,
    vx: 0,
    vy: 0,
    vz: 0,
    life: 0,
    maxLife: 0.4,
    size: 3,
    color: '#D4AF37',
    kind: 'spark',
  }));
}

function createProjectilePool(): Projectile[] {
  return Array.from({ length: PROJECTILE_POOL_SIZE }, () => ({
    active: false,
    side: 'friendly',
    start: { x: 0, y: 0 },
    pos: { x: 0, y: 0 },
    target: { x: 0, y: 0 },
    progress: 0,
    duration: 0.5,
    damage: 0,
    aoeRadius: 34,
  }));
}

function createCalloutPool(): FloatingCallout[] {
  return Array.from({ length: CALLOUT_POOL_SIZE }, () => ({
    active: false,
    x: 0,
    y: 0,
    vy: -28,
    text: '',
    color: '#F2E9D8',
    life: 0,
    maxLife: 0.9,
  }));
}

export function spawnParticleBurst(
  state: BattleState,
  x: number,
  y: number,
  count: number,
  color: string,
  speedRange: [number, number] = [30, 120],
  sizeRange: [number, number] = [2, 5],
  lifeRange: [number, number] = [0.22, 0.52],
  options?: {
    kind?: ParticleKind;
    height?: number;
    vzRange?: [number, number];
  },
): void {
  const kind: ParticleKind = options?.kind ?? 'spark';
  const baseHeight = options?.height ?? (kind === 'dust' ? 0.35 : 1.35);
  const vzRange: [number, number] =
    options?.vzRange ?? (kind === 'dust' ? [0.7, 1.9] : [1.8, 5.2]);

  for (let i = 0; i < count; i++) {
    const p = state.particles[state.particleCursor];
    state.particleCursor = (state.particleCursor + 1) % state.particles.length;
    const angle = (i / Math.max(1, count)) * Math.PI * 2 + (i % 3) * 0.41;
    const spd = speedRange[0] + (((i * 37) % 100) / 100) * (speedRange[1] - speedRange[0]);
    const life = lifeRange[0] + (((i * 53) % 100) / 100) * (lifeRange[1] - lifeRange[0]);
    const size = sizeRange[0] + (((i * 29) % 100) / 100) * (sizeRange[1] - sizeRange[0]);
    const vz = vzRange[0] + (((i * 43) % 100) / 100) * (vzRange[1] - vzRange[0]);
    p.active = true;
    p.x = x;
    p.y = y;
    p.height = baseHeight;
    p.vx = Math.cos(angle) * spd;
    p.vy = Math.sin(angle) * spd;
    p.vz = vz;
    p.life = life;
    p.maxLife = life;
    p.size = size;
    p.color = color;
    p.kind = kind;
  }
}

export function spawnCallout(state: BattleState, x: number, y: number, text: string, color: string): void {
  const c = state.callouts[state.calloutCursor];
  state.calloutCursor = (state.calloutCursor + 1) % state.callouts.length;
  c.active = true;
  c.x = x;
  c.y = y;
  c.vy = -26;
  c.text = text;
  c.color = color;
  c.life = 0.85;
  c.maxLife = 0.85;
}

function pushAudio(state: BattleState, kind: BattleAudioEvent['kind']): void {
  if (state.audioEvents.length < 12) {
    state.audioEvents.push({ kind });
  }
}

export function createBattleState(
  territory: Territory,
  roster: ArmyRoster,
  options?: { startActive?: boolean },
): BattleState {
  const wBonus = (roster.weaponLevel - 1) * 2.2;
  const aBonus = (roster.armorLevel - 1) * 1.6;

  const commanderSoldiers = 18;
  const commanderHpPer = 42 + aBonus * 4;
  const infHpPer = 22 + aBonus * 3;
  const arcHpPer = 15 + aBonus * 2;
  const cavHpPer = 26 + aBonus * 3;

  const friendlySquads: BattleSquad[] = [
    {
      id: 'khalid',
      type: 'commander',
      name: 'خالد بن الوليد (القائد)',
      hotkey: '1',
      side: 'friendly',
      pos: { x: 355, y: 280 },
      vel: { x: 0, y: 0 },
      targetPos: { x: 355, y: 280 },
      facing: 0,
      order: 'hold',
      targetEnemyId: null,
      soldiers: commanderSoldiers,
      maxSoldiers: commanderSoldiers,
      hp: commanderSoldiers * commanderHpPer,
      maxHp: commanderSoldiers * commanderHpPer,
      morale: 100,
      attack: 18 + wBonus,
      armor: 8 + aBonus,
      speed: 158,
      range: 64,
      attackCooldown: 0,
      attackInterval: 0.72,
      attackSwingTimer: 0,
      walkPhase: 0,
      radius: 36,
      hitFlashTimer: 0,
      koTimer: 0,
      orderTimer: 0,
      flankSide: -1,
    },
    {
      id: 'infantry',
      type: 'infantry',
      name: 'كتيبة المشاة',
      hotkey: '2',
      side: 'friendly',
      pos: { x: 345, y: 375 },
      vel: { x: 0, y: 0 },
      targetPos: { x: 345, y: 375 },
      facing: 0,
      order: 'hold',
      targetEnemyId: null,
      soldiers: roster.infantryCount,
      maxSoldiers: roster.infantryCount,
      hp: roster.infantryCount * infHpPer,
      maxHp: roster.infantryCount * infHpPer,
      morale: 95,
      attack: 10 + wBonus * 0.85,
      armor: 6 + aBonus,
      speed: 62,
      range: 46,
      attackCooldown: 0,
      attackInterval: 0.92,
      attackSwingTimer: 0,
      walkPhase: 0,
      radius: 40,
      hitFlashTimer: 0,
      koTimer: 0,
      orderTimer: 0,
      flankSide: 1,
    },
    {
      id: 'archers',
      type: 'archers',
      name: 'رماة السهام',
      hotkey: '3',
      side: 'friendly',
      pos: { x: 170, y: 225 },
      vel: { x: 0, y: 0 },
      targetPos: { x: 170, y: 225 },
      facing: 0,
      order: 'hold',
      targetEnemyId: null,
      soldiers: roster.archersCount,
      maxSoldiers: roster.archersCount,
      hp: roster.archersCount * arcHpPer,
      maxHp: roster.archersCount * arcHpPer,
      morale: 90,
      attack: 11 + wBonus * 0.9,
      armor: 2 + aBonus * 0.5,
      speed: 64,
      range: 275,
      attackCooldown: 0.3,
      attackInterval: 1.35,
      attackSwingTimer: 0,
      walkPhase: 0,
      radius: 34,
      hitFlashTimer: 0,
      koTimer: 0,
      orderTimer: 0,
      flankSide: -1,
    },
    {
      id: 'cavalry',
      type: 'cavalry',
      name: 'فرسان الطليعة',
      hotkey: '4',
      side: 'friendly',
      pos: { x: 240, y: 525 },
      vel: { x: 0, y: 0 },
      targetPos: { x: 240, y: 525 },
      facing: 0,
      order: 'hold',
      targetEnemyId: null,
      soldiers: roster.cavalryCount,
      maxSoldiers: roster.cavalryCount,
      hp: roster.cavalryCount * cavHpPer,
      maxHp: roster.cavalryCount * cavHpPer,
      morale: 96,
      attack: 14 + wBonus,
      armor: 4 + aBonus * 0.8,
      speed: 116,
      range: 52,
      attackCooldown: 0,
      attackInterval: 0.84,
      attackSwingTimer: 0,
      walkPhase: 0,
      radius: 36,
      hitFlashTimer: 0,
      koTimer: 0,
      orderTimer: 0,
      flankSide: 1,
    },
  ];

  const enemySquads: EnemySquad[] = territory.enemyForces.map((ef, index) => ({
    id: `enemy_${index}`,
    archetype: ef.archetype,
    name: ef.name,
    side: 'enemy',
    pos: { x: ef.x, y: ef.y },
    vel: { x: 0, y: 0 },
    targetPos: { x: ef.x, y: ef.y },
    facing: Math.PI,
    soldiers: ef.soldiers,
    maxSoldiers: ef.soldiers,
    hp: ef.soldiers * ef.hpPerSoldier,
    maxHp: ef.soldiers * ef.hpPerSoldier,
    morale: 92,
    attack: ef.attack,
    armor: ef.armor,
    speed: ef.speed,
    range: ef.range,
    attackCooldown: 0.35 + index * 0.12,
    attackInterval: ef.archetype === 'skirmisher' ? 1.3 : ef.archetype === 'cataphract' ? 1.0 : 0.88,
    attackSwingTimer: 0,
    walkPhase: 0,
    radius: ef.archetype === 'phalanx' ? 40 : 34,
    hitFlashTimer: 0,
    koTimer: 0,
    windupTimer: 0,
    windupMax: 0.6,
    windupTargetPos: null,
    hasAttackToken: false,
    aiState: 'advance',
  }));

  const state: BattleState = {
    territoryId: territory.id,
    territoryName: territory.name,
    front: territory.front,
    terrain: territory.terrain,
    worldWidth: WORLD_WIDTH,
    worldHeight: WORLD_HEIGHT,
    elapsed: 0,
    status: options?.startActive ? 'active' : 'prep',
    deploymentPreset: 'crescent',
    endDelayTimer: 0,
    hitstopTimer: 0,
    cameraShake: 0,
    battleCryCooldown: 0,
    battleCryActiveTimer: 0,
    khalidMoveInput: { x: 0, y: 0 },
    khalidRiderInput: { forward: 0, turn: 0 },
    khalidSlashCooldown: 0,
    khalidSlashArcTimer: 0,
    khalidSlashAngle: 0,
    selectedSquadIds: ['infantry', 'archers', 'cavalry'],
    friendlySquads,
    enemySquads,
    obstacles: createObstaclesForTerrain(territory.terrain),
    projectiles: createProjectilePool(),
    particles: createParticlePool(),
    particleCursor: 0,
    callouts: createCalloutPool(),
    calloutCursor: 0,
    audioEvents: options?.startActive ? [{ kind: 'horn' }] : [],
    outcome: null,
    rewardSpoils: territory.rewardSpoils,
  };

  return state;
}

export function setDeploymentPreset(state: BattleState, preset: DeploymentPreset): void {
  if (state.status !== 'prep') return;
  state.deploymentPreset = preset;

  const coords: Record<DeploymentPreset, Record<string, Vec2>> = {
    crescent: {
      khalid: { x: 355, y: 280 },
      infantry: { x: 345, y: 375 },
      archers: { x: 190, y: 235 },
      cavalry: { x: 265, y: 505 },
    },
    wedge: {
      khalid: { x: 405, y: 350 },
      cavalry: { x: 325, y: 245 },
      infantry: { x: 325, y: 455 },
      archers: { x: 175, y: 350 },
    },
    shield_line: {
      infantry: { x: 375, y: 350 },
      archers: { x: 205, y: 350 },
      khalid: { x: 290, y: 215 },
      cavalry: { x: 280, y: 530 },
    },
  };

  const targetMap = coords[preset];
  for (const sq of state.friendlySquads) {
    const p = targetMap[sq.id];
    if (p) {
      sq.pos = { ...p };
      sq.targetPos = { ...p };
      resolveObstaclePush(sq.pos, sq.radius, state.obstacles);
    }
  }
}

export function moveSquadInPrep(state: BattleState, squadId: string, pos: Vec2): void {
  if (state.status !== 'prep') return;
  const sq = state.friendlySquads.find((s) => s.id === squadId);
  if (!sq) return;
  sq.pos = {
    x: clamp(pos.x, 60, state.worldWidth * 0.44),
    y: clamp(pos.y, 65, state.worldHeight - 65),
  };
  resolveObstaclePush(sq.pos, sq.radius, state.obstacles);
  sq.targetPos = { ...sq.pos };
}

export function setBattleTerrain(state: BattleState, terrain: TerrainTheme): void {
  if (state.status !== 'prep') return;
  state.terrain = terrain;
  state.obstacles = createObstaclesForTerrain(terrain);
  for (const sq of state.friendlySquads) {
    resolveObstaclePush(sq.pos, sq.radius, state.obstacles);
    sq.targetPos = { ...sq.pos };
  }
  for (const eq of state.enemySquads) {
    resolveObstaclePush(eq.pos, eq.radius, state.obstacles);
    eq.targetPos = { ...eq.pos };
  }
}

export function startBattleFromPrep(state: BattleState): void {
  if (state.status !== 'prep') return;
  state.status = 'active';
  const combatIds = state.friendlySquads
    .filter((s) => s.id !== 'khalid' && s.hp > 0)
    .map((s) => s.id);
  const hasCombatSelected = state.selectedSquadIds.some((id) => combatIds.includes(id));
  if (!hasCombatSelected && combatIds.length > 0) {
    state.selectedSquadIds = combatIds;
  }
  pushAudio(state, 'horn');
  spawnCallout(state, 580, 140, 'بدأت المعركة!', '#F4C95D');
}

export function retreatBattle(state: BattleState): boolean {
  if (state.status !== 'active') return false;
  state.status = 'retreat_pending';
  state.endDelayTimer = 0.45;
  state.khalidRiderInput = { forward: 0, turn: 0 };
  state.khalidMoveInput = { x: 0, y: 0 };
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid');
  if (khalid) {
    spawnCallout(state, khalid.pos.x, khalid.pos.y - 42, 'انسحاب تكتيكي منظم!', '#F4C95D');
  }
  for (const sq of state.friendlySquads) {
    if (sq.hp > 0) {
      sq.order = 'regroup';
      sq.targetEnemyId = null;
    }
  }
  pushAudio(state, 'horn');
  return true;
}

export function setKhalidMoveInput(state: BattleState, dx: number, dy: number): void {
  const len = Math.hypot(dx, dy);
  if (len > 1) {
    state.khalidMoveInput = { x: dx / len, y: dy / len };
  } else {
    state.khalidMoveInput = { x: dx, y: dy };
  }
}

export function setKhalidRiderInput(state: BattleState, forward: number, turn: number): void {
  state.khalidRiderInput = {
    forward: clamp(forward, -1, 1),
    turn: clamp(turn, -1, 1),
  };
}

export function applyKhalidLook(state: BattleState, deltaYaw: number): void {
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid' && s.hp > 0);
  if (!khalid) return;
  khalid.facing += deltaYaw;
}

export function triggerKhalidSlash(state: BattleState, aimPos?: Vec2): boolean {
  if (state.status !== 'active' || state.khalidSlashCooldown > 0) return false;
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid' && s.hp > 0);
  if (!khalid) return false;

  if (aimPos) {
    khalid.facing = Math.atan2(aimPos.y - khalid.pos.y, aimPos.x - khalid.pos.x);
  } else if (Math.hypot(state.khalidMoveInput.x, state.khalidMoveInput.y) > 0.1) {
    khalid.facing = Math.atan2(state.khalidMoveInput.y, state.khalidMoveInput.x);
  }

  state.khalidSlashCooldown = 0.45;
  state.khalidSlashArcTimer = 0.38;
  state.khalidSlashAngle = khalid.facing;
  khalid.attackSwingTimer = 0.38;

  const cleaveRadius = 112;
  const fwdX = Math.cos(khalid.facing);
  const fwdY = Math.sin(khalid.facing);
  let hitCount = 0;
  for (const enemy of state.enemySquads) {
    if (enemy.hp <= 0) continue;
    const d = dist(khalid.pos, enemy.pos);
    if (d <= cleaveRadius + enemy.radius) {
      const dir = normalize(enemy.pos.x - khalid.pos.x, enemy.pos.y - khalid.pos.y);
      const dot = dir.x * fwdX + dir.y * fwdY;
      // Hit enemies in front wide cleave arc or directly adjacent
      if (dot > -0.25 || d <= 68) {
        const dmg = khalid.attack * 3.1;
        dealDamageToEnemy(state, khalid, enemy, dmg, false);
        hitCount++;
      }
    }
  }

  const slashTipX = khalid.pos.x + fwdX * 48;
  const slashTipY = khalid.pos.y + fwdY * 48;
  spawnParticleBurst(
    state,
    slashTipX,
    slashTipY,
    hitCount > 0 ? 18 : 8,
    '#FDE047',
    [65, 185],
    [2.6, 5.2],
    [0.2, 0.4],
    { kind: 'clash', height: 1.45, vzRange: [2.0, 5.4] },
  );
  if (hitCount > 0) {
    spawnParticleBurst(state, slashTipX, slashTipY, 5, '#C9AD7F', [25, 75], [2.2, 4], [0.22, 0.4], {
      kind: 'dust',
      height: 0.35,
    });
    state.cameraShake = Math.max(state.cameraShake, 0.24);
    spawnCallout(state, khalid.pos.x, khalid.pos.y - 42, 'ضربة سيف!', '#F4C95D');
  } else {
    pushAudio(state, 'clash');
  }
  return true;
}

export function selectSquads(state: BattleState, squadIds: string[]): void {
  const living = squadIds.filter((id) => state.friendlySquads.some((s) => s.id === id && s.hp > 0));
  if (living.length > 0) {
    state.selectedSquadIds = living;
  }
}

export function issueSquadOrder(
  state: BattleState,
  squadIds: string[],
  order: OrderType,
  targetPos?: Vec2,
  targetEnemyId?: string | null,
): void {
  if (state.status !== 'active') return;
  const targets = state.friendlySquads.filter((s) => s.hp > 0 && squadIds.includes(s.id));
  if (targets.length === 0) return;

  const livingEnemies = state.enemySquads.filter((e) => e.hp > 0);
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid' && s.hp > 0);

  targets.forEach((sq, idx) => {
    sq.order = order;
    sq.orderTimer = order === 'charge' || order === 'flank' ? 5.5 : 0;

    if (order === 'hold') {
      sq.targetEnemyId = null;
      sq.targetPos = { ...sq.pos };
      if (idx === 0) {
        spawnCallout(state, sq.pos.x, sq.pos.y - 34, 'ثبات في الموقع!', '#D6C7AA');
      }
      return;
    }

    if (order === 'shield_wall') {
      sq.targetEnemyId = null;
      sq.targetPos = { ...sq.pos };
      spawnCallout(state, sq.pos.x, sq.pos.y - 34, 'تشكيل الدرع!', '#E8DCC4');
      return;
    }

    if (order === 'regroup') {
      sq.targetEnemyId = null;
      const anchor = khalid ? khalid.pos : { x: 220, y: 350 };
      const offsetY = (idx - (targets.length - 1) / 2) * 58;
      sq.targetPos = {
        x: clamp(anchor.x - (sq.type === 'archers' ? 75 : 25), 70, state.worldWidth - 70),
        y: clamp(anchor.y + offsetY, 70, state.worldHeight - 70),
      };
      sq.morale = clamp(sq.morale + 10, 0, 100);
      spawnCallout(state, sq.pos.x, sq.pos.y - 34, 'اتبعوا القائد!', '#8CE0B3');
      return;
    }

    if (order === 'move' && targetPos) {
      sq.targetEnemyId = null;
      const spreadY = (idx - (targets.length - 1) / 2) * 55;
      const spreadX = ((idx % 2) - 0.5) * 32;
      sq.targetPos = {
        x: clamp(targetPos.x + spreadX, 60, state.worldWidth - 60),
        y: clamp(targetPos.y + spreadY, 60, state.worldHeight - 60),
      };
      if (idx === 0) {
        spawnCallout(state, targetPos.x, targetPos.y - 18, 'تقدّموا إلى هنا!', '#6EE7B7');
      }
      return;
    }

    if ((order === 'attack' || order === 'charge' || order === 'flank') && livingEnemies.length > 0) {
      let chosenEnemy = targetEnemyId
        ? livingEnemies.find((e) => e.id === targetEnemyId)
        : undefined;

      if (!chosenEnemy) {
        chosenEnemy = livingEnemies.reduce((best, e) =>
          dist(sq.pos, e.pos) < dist(sq.pos, best.pos) ? e : best,
        );
      }

      sq.targetEnemyId = chosenEnemy.id;

      if (order === 'flank') {
        sq.flankSide = sq.pos.y < chosenEnemy.pos.y ? -1 : 1;
        const flankX = clamp(chosenEnemy.pos.x + 85, 80, state.worldWidth - 70);
        const flankY = clamp(chosenEnemy.pos.y + sq.flankSide * 135, 70, state.worldHeight - 70);
        sq.targetPos = { x: flankX, y: flankY };
        spawnCallout(state, sq.pos.x, sq.pos.y - 36, 'التفاف سريع!', '#F4C95D');
      } else {
        sq.targetPos = { ...chosenEnemy.pos };
        if (order === 'charge') {
          spawnCallout(state, sq.pos.x, sq.pos.y - 36, 'هجوم شامل!', '#F4C95D');
        } else if (order === 'attack' && idx === 0) {
          spawnCallout(state, chosenEnemy.pos.x, chosenEnemy.pos.y - 36, 'اشتباك!', '#FCA5A5');
        }
      }
    }
  });

  if (order === 'charge' || order === 'flank') {
    pushAudio(state, 'charge');
  }
}

export function triggerBattleCry(state: BattleState): boolean {
  if (state.status !== 'active' || state.battleCryCooldown > 0) return false;
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid' && s.hp > 0);
  if (!khalid) return false;

  state.battleCryCooldown = 14;
  state.battleCryActiveTimer = 6;
  state.cameraShake = Math.max(state.cameraShake, 0.32);

  for (const sq of state.friendlySquads) {
    if (sq.hp <= 0) continue;
    if (dist(khalid.pos, sq.pos) <= 380) {
      sq.morale = clamp(sq.morale + 20, 0, 100);
    }
  }

  spawnParticleBurst(state, khalid.pos.x, khalid.pos.y, 24, '#F4C95D', [80, 210], [3, 6], [0.35, 0.7], {
    kind: 'spark',
    height: 1.6,
    vzRange: [2.6, 6.4],
  });
  spawnCallout(state, khalid.pos.x, khalid.pos.y - 44, 'الله أكبر! ثبات وهجوم', '#F4C95D');
  pushAudio(state, 'horn');
  return true;
}

function updateSoldiersCount<T extends { hp: number; maxHp: number; maxSoldiers: number; soldiers: number }>(
  unit: T,
): void {
  if (unit.hp <= 0) {
    unit.hp = 0;
    unit.soldiers = 0;
    return;
  }
  unit.soldiers = Math.max(1, Math.ceil((unit.hp / unit.maxHp) * unit.maxSoldiers));
}

function resolveObstaclePush(pos: Vec2, radius: number, obstacles: BattleObstacle[]): void {
  for (const obs of obstacles) {
    const dx = pos.x - obs.x;
    const dy = pos.y - obs.y;
    const nx = dx / (obs.rx + radius * 0.55);
    const ny = dy / (obs.ry + radius * 0.55);
    const dSq = nx * nx + ny * ny;
    if (dSq < 1 && dSq > 1e-6) {
      const scale = 1 / Math.sqrt(dSq);
      pos.x = obs.x + dx * scale;
      pos.y = obs.y + dy * scale;
    }
  }
}

function fireProjectile(
  state: BattleState,
  side: 'friendly' | 'enemy',
  start: Vec2,
  target: Vec2,
  damage: number,
): void {
  const slot = state.projectiles.find((p) => !p.active);
  if (!slot) return;
  const d = dist(start, target);
  slot.active = true;
  slot.side = side;
  slot.start = { ...start };
  slot.pos = { ...start };
  slot.target = { ...target };
  slot.progress = 0;
  slot.duration = clamp(d / 430, 0.25, 0.78);
  slot.damage = damage;
  slot.aoeRadius = 38;
  spawnParticleBurst(
    state,
    start.x,
    start.y,
    3,
    side === 'friendly' ? '#E8DCC4' : '#D6B4A1',
    [22, 55],
    [1.6, 2.8],
    [0.16, 0.28],
    { kind: 'dust', height: 1.55, vzRange: [0.4, 1.2] },
  );
  pushAudio(state, 'arrow');
}

function dealDamageToEnemy(
  state: BattleState,
  attacker: BattleSquad,
  enemy: EnemySquad,
  rawDamage: number,
  isRanged: boolean,
): void {
  if (enemy.hp <= 0) return;

  const { multiplier: flankMult, isFlank } = isRanged
    ? { multiplier: 1.0, isFlank: false }
    : computeFlankMultiplier(attacker.pos, enemy.pos, enemy.facing);

  const phalanxFrontArmorBonus =
    enemy.archetype === 'phalanx' && !isFlank && !isRanged ? enemy.armor * 0.45 : 0;

  const effectiveArmor = enemy.armor + phalanxFrontArmorBonus;
  const damageAfterArmor = Math.max(4, rawDamage * flankMult - effectiveArmor * 0.65);

  enemy.hp -= damageAfterArmor;
  enemy.hitFlashTimer = 0.06;
  enemy.morale = clamp(enemy.morale - (isFlank ? 4.2 : 1.4), 0, 100);
  updateSoldiersCount(enemy);

  if (!isRanged) {
    const clashX = attacker.pos.x + (enemy.pos.x - attacker.pos.x) * 0.62;
    const clashY = attacker.pos.y + (enemy.pos.y - attacker.pos.y) * 0.62;
    const isCharge = attacker.order === 'charge';

    if (isFlank || isCharge) {
      spawnParticleBurst(
        state,
        clashX,
        clashY,
        15,
        '#FDE047',
        [60, 170],
        [2.7, 5.2],
        [0.24, 0.48],
        { kind: 'clash', height: 1.45, vzRange: [2.2, 5.6] },
      );
      spawnParticleBurst(state, clashX, clashY, 5, '#C4AA80', [25, 72], [2.2, 4.0], [0.24, 0.45], {
        kind: 'dust',
        height: 0.35,
      });
    } else {
      spawnParticleBurst(
        state,
        clashX,
        clashY,
        10,
        '#FFF3C4',
        [45, 130],
        [2.2, 4.2],
        [0.2, 0.4],
        { kind: 'clash', height: 1.35, vzRange: [1.8, 4.6] },
      );
      spawnParticleBurst(state, clashX, clashY, 4, '#C2A374', [20, 62], [2.0, 3.6], [0.22, 0.4], {
        kind: 'dust',
        height: 0.3,
      });
    }
  }

  if (isFlank) {
    if (Math.floor(state.elapsed * 10) % 4 === 0) {
      spawnCallout(state, enemy.pos.x, enemy.pos.y - 32, 'ضربة التفاف!', '#F4C95D');
    }
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.035);
    pushAudio(state, 'hit_heavy');
  } else {
    pushAudio(state, 'clash');
  }

  if (enemy.hp <= 0) {
    enemy.hp = 0;
    enemy.soldiers = 0;
    enemy.koTimer = 0.4;
    enemy.hasAttackToken = false;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.055);
    state.cameraShake = Math.max(state.cameraShake, 0.25);
    spawnParticleBurst(state, enemy.pos.x, enemy.pos.y, 20, '#D4AF37', [40, 160], [3, 6], [0.3, 0.6], {
      kind: 'clash',
      height: 1.5,
      vzRange: [2.4, 6.0],
    });
    spawnCallout(state, enemy.pos.x, enemy.pos.y - 36, 'انهار العدو!', '#8CE0B3');
  }
}

function dealDamageToFriendly(
  state: BattleState,
  enemyName: string,
  target: BattleSquad,
  rawDamage: number,
  isHeavy: boolean,
  attackerPos?: Vec2,
  isRanged = false,
): void {
  if (target.hp <= 0) return;

  const shieldReduction = target.order === 'shield_wall' ? 0.55 : 1.0;
  const effectiveArmor = target.armor * (target.order === 'shield_wall' ? 1.4 : 1.0);
  const dmg = Math.max(3, rawDamage * shieldReduction - effectiveArmor * 0.6);

  target.hp -= dmg;
  target.hitFlashTimer = 0.06;
  target.morale = clamp(target.morale - (isHeavy ? 4.5 : 1.3), 0, 100);
  updateSoldiersCount(target);

  if (!isRanged) {
    const clashX = attackerPos ? attackerPos.x + (target.pos.x - attackerPos.x) * 0.65 : target.pos.x;
    const clashY = attackerPos ? attackerPos.y + (target.pos.y - attackerPos.y) * 0.65 : target.pos.y;
    const blockedByShield = target.order === 'shield_wall';

    if (isHeavy) {
      state.hitstopTimer = Math.max(state.hitstopTimer, 0.04);
      state.cameraShake = Math.max(state.cameraShake, 0.28);
      spawnParticleBurst(state, clashX, clashY, 14, '#FB923C', [50, 155], [2.6, 5.0], [0.22, 0.46], {
        kind: 'clash',
        height: 1.4,
        vzRange: [2.0, 5.2],
      });
      spawnParticleBurst(state, clashX, clashY, 5, '#C4AA80', [25, 75], [2.2, 4.0], [0.22, 0.42], {
        kind: 'dust',
        height: 0.35,
      });
      spawnCallout(state, target.pos.x, target.pos.y - 34, `صدمة ${enemyName.split(' ')[0]}`, '#F87171');
      pushAudio(state, 'hit_heavy');
    } else {
      spawnParticleBurst(
        state,
        clashX,
        clashY,
        8,
        blockedByShield ? '#6EE7B7' : '#FCA5A5',
        [35, 110],
        [2.0, 3.8],
        [0.18, 0.36],
        { kind: 'clash', height: 1.35, vzRange: [1.6, 4.2] },
      );
      spawnParticleBurst(state, clashX, clashY, 3, '#C2A374', [18, 55], [1.8, 3.4], [0.2, 0.36], {
        kind: 'dust',
        height: 0.3,
      });
    }
  }

  if (target.hp <= 0) {
    target.hp = 0;
    target.soldiers = 0;
    target.koTimer = 0.45;
    state.hitstopTimer = Math.max(state.hitstopTimer, 0.06);
    state.cameraShake = Math.max(state.cameraShake, 0.35);
    spawnParticleBurst(state, target.pos.x, target.pos.y, 22, '#DC4C46', [40, 150], [3, 6], [0.3, 0.6], {
      kind: 'clash',
      height: 1.45,
      vzRange: [2.2, 5.5],
    });
  }
}

export function stepBattle(state: BattleState, rawDt: number): void {
  const dt = Math.min(Math.max(rawDt, 0), 0.05);
  if (dt <= 0) return;

  // Always update visual particles, callouts, hit flashes, and camera shake in real dt
  state.cameraShake = Math.max(0, state.cameraShake - dt * 1.4);

  for (const p of state.particles) {
    if (!p.active) continue;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 0.92;
    p.vy *= 0.92;
    p.height = Math.max(0.08, p.height + p.vz * dt);
    if (p.kind !== 'dust') {
      p.vz -= 11.5 * dt;
    } else {
      p.vz *= 0.95;
    }
    p.life -= dt;
    if (p.life <= 0) p.active = false;
  }

  for (const c of state.callouts) {
    if (!c.active) continue;
    c.y += c.vy * dt;
    c.life -= dt;
    if (c.life <= 0) c.active = false;
  }

  for (const f of state.friendlySquads) {
    f.hitFlashTimer = Math.max(0, f.hitFlashTimer - dt);
    if (f.hp <= 0 && f.koTimer > 0) f.koTimer = Math.max(0, f.koTimer - dt);
  }
  for (const e of state.enemySquads) {
    e.hitFlashTimer = Math.max(0, e.hitFlashTimer - dt);
    if (e.hp <= 0 && e.koTimer > 0) e.koTimer = Math.max(0, e.koTimer - dt);
  }

  // Handle end-of-battle pending beat (0.45s transition before outcome screen)
  if (
    state.status === 'victory_pending' ||
    state.status === 'defeat_pending' ||
    state.status === 'retreat_pending'
  ) {
    state.endDelayTimer -= dt;
    if (state.endDelayTimer <= 0) {
      const victory = state.status === 'victory_pending';
      const retreated = state.status === 'retreat_pending';
      state.status = victory ? 'victory' : 'defeat';
      const friendlyInitial = state.friendlySquads.reduce((acc, s) => acc + s.maxSoldiers, 0);
      const friendlyRemaining = state.friendlySquads.reduce((acc, s) => acc + s.soldiers, 0);
      const enemyInitial = state.enemySquads.reduce((acc, s) => acc + s.maxSoldiers, 0);
      const enemyRemaining = state.enemySquads.reduce((acc, s) => acc + s.soldiers, 0);
      const enemyDefeated = Math.max(0, enemyInitial - enemyRemaining);

      const survivalRatio = friendlyInitial > 0 ? friendlyRemaining / friendlyInitial : 0;
      const rating: BattleOutcomeStats['rating'] = !victory
        ? 'منسحب'
        : survivalRatio >= 0.72
          ? 'حاسم'
          : survivalRatio >= 0.45
            ? 'مظفر'
            : 'صامد';

      const spoilsEarned = victory
        ? Math.round(state.rewardSpoils * (rating === 'حاسم' ? 1.25 : rating === 'مظفر' ? 1.1 : 1.0))
        : retreated
          ? Math.max(25, Math.round(enemyDefeated * 1.4))
          : Math.round(enemyDefeated * 1.2);

      state.outcome = {
        victory,
        retreated,
        territoryId: state.territoryId,
        territoryName: state.territoryName,
        elapsedSeconds: Math.round(state.elapsed),
        friendlyRemaining,
        friendlyInitial,
        enemyDefeated,
        enemyInitial,
        spoilsEarned,
        rating,
      };
      pushAudio(state, victory ? 'victory' : 'defeat');
    }
    return;
  }

  if (state.status !== 'active') return;

  // Hitstop freezes simulation physics briefly while visuals settle
  if (state.hitstopTimer > 0) {
    state.hitstopTimer = Math.max(0, state.hitstopTimer - dt);
    return;
  }

  state.elapsed += dt;
  state.battleCryCooldown = Math.max(0, state.battleCryCooldown - dt);
  state.battleCryActiveTimer = Math.max(0, state.battleCryActiveTimer - dt);
  state.khalidSlashCooldown = Math.max(0, state.khalidSlashCooldown - dt);
  state.khalidSlashArcTimer = Math.max(0, state.khalidSlashArcTimer - dt);

  const livingFriendly = state.friendlySquads.filter((s) => s.hp > 0);
  const livingEnemies = state.enemySquads.filter((e) => e.hp > 0);

  // Check victory / defeat conditions
  const khalidAlive = livingFriendly.some((s) => s.id === 'khalid');
  if (livingEnemies.length === 0) {
    state.status = 'victory_pending';
    state.endDelayTimer = 0.5;
    return;
  }
  if (!khalidAlive || livingFriendly.length === 0) {
    state.status = 'defeat_pending';
    state.endDelayTimer = 0.55;
    return;
  }

  const khalid = state.friendlySquads.find((s) => s.id === 'khalid' && s.hp > 0);
  const battleCryActive = state.battleCryActiveTimer > 0;

  // 1. Update Friendly Squads
  for (const sq of livingFriendly) {
    sq.attackCooldown = Math.max(0, sq.attackCooldown - dt);
    sq.attackSwingTimer = Math.max(0, sq.attackSwingTimer - dt);
    if (sq.orderTimer > 0) {
      sq.orderTimer = Math.max(0, sq.orderTimer - dt);
      if (sq.orderTimer === 0 && (sq.order === 'charge' || sq.order === 'flank')) {
        sq.order = 'attack';
      }
    }

    // Commander aura passive morale regen
    if (khalid && dist(sq.pos, khalid.pos) <= 220) {
      sq.morale = clamp(sq.morale + dt * 2.5, 0, 100);
    }

    // Resolve target enemy if attacking
    let targetEnemy = sq.targetEnemyId
      ? livingEnemies.find((e) => e.id === sq.targetEnemyId)
      : undefined;

    if ((sq.order === 'attack' || sq.order === 'charge' || sq.order === 'flank') && !targetEnemy) {
      targetEnemy = livingEnemies.reduce((best, e) =>
        dist(sq.pos, e.pos) < dist(sq.pos, best.pos) ? e : best,
      );
      sq.targetEnemyId = targetEnemy.id;
    }

    // Auto-acquire nearest enemy in range if holding or moving near enemy
    const nearestEnemy = livingEnemies.reduce((best, e) =>
      dist(sq.pos, e.pos) < dist(sq.pos, best.pos) ? e : best,
    );
    const combatTarget = targetEnemy ?? nearestEnemy;
    const distToCombatTarget = dist(sq.pos, combatTarget.pos);

    const hasDirectRider =
      sq.id === 'khalid' &&
      (Math.abs(state.khalidRiderInput.forward) > 0.01 || Math.abs(state.khalidRiderInput.turn) > 0.01);

    const hasDirectRide =
      sq.id === 'khalid' &&
      (Math.abs(state.khalidMoveInput.x) > 0.01 || Math.abs(state.khalidMoveInput.y) > 0.01);

    if (hasDirectRider) {
      sq.order = 'hold';
      sq.targetEnemyId = null;
      sq.facing += state.khalidRiderInput.turn * 1.55 * dt;
      const fwd = state.khalidRiderInput.forward;
      const moveSpeed = fwd >= 0 ? sq.speed * 1.08 * fwd : sq.speed * 0.52 * fwd;
      sq.vel.x = Math.cos(sq.facing) * moveSpeed;
      sq.vel.y = Math.sin(sq.facing) * moveSpeed;
      sq.pos.x += sq.vel.x * dt;
      sq.pos.y += sq.vel.y * dt;
      sq.walkPhase += Math.hypot(sq.vel.x, sq.vel.y) * dt * 0.095;
      if (Math.abs(fwd) > 0.1 && Math.floor(state.elapsed * 12) % 3 === 0) {
        spawnParticleBurst(state, sq.pos.x - Math.cos(sq.facing) * 14, sq.pos.y + 8, 2, '#C2A374', [12, 35], [2, 3.8], [0.2, 0.35]);
      }
    } else if (hasDirectRide) {
      sq.order = 'hold';
      sq.targetEnemyId = null;
      sq.vel.x = state.khalidMoveInput.x * sq.speed;
      sq.vel.y = state.khalidMoveInput.y * sq.speed;
      sq.pos.x += sq.vel.x * dt;
      sq.pos.y += sq.vel.y * dt;
      sq.facing = Math.atan2(sq.vel.y, sq.vel.x);
      sq.walkPhase += Math.hypot(sq.vel.x, sq.vel.y) * dt * 0.095;
      if (Math.floor(state.elapsed * 12) % 3 === 0) {
        spawnParticleBurst(state, sq.pos.x - Math.cos(sq.facing) * 14, sq.pos.y + 8, 2, '#C2A374', [12, 35], [2, 3.8], [0.2, 0.35], {
          kind: 'dust',
          height: 0.25,
        });
      }
    } else if (sq.id === 'khalid') {
      // Khalid is strictly player-controlled: he never auto-marches away on his own
      sq.vel.x = 0;
      sq.vel.y = 0;
    } else {
      // Determine desired movement destination
      let moveGoal: Vec2 | null = null;
      if (sq.order === 'regroup' && khalid && sq.id !== 'khalid') {
        const forwardDir = Math.cos(khalid.facing) >= 0 ? 1 : -1;
        const followOffsets: Record<string, Vec2> = {
          infantry: { x: 18 * forwardDir, y: -44 },
          archers: { x: -86 * forwardDir, y: 0 },
          cavalry: { x: -12 * forwardDir, y: 46 },
        };
        const off = followOffsets[sq.id] ?? { x: -35 * forwardDir, y: 0 };
        sq.targetPos = {
          x: clamp(khalid.pos.x + off.x, 65, state.worldWidth - 65),
          y: clamp(khalid.pos.y + off.y, 65, state.worldHeight - 65),
        };
        if (dist(sq.pos, sq.targetPos) > 16) {
          moveGoal = sq.targetPos;
        }
      } else if (sq.order === 'move' || sq.order === 'regroup') {
        if (dist(sq.pos, sq.targetPos) > 10) {
          moveGoal = sq.targetPos;
        } else if (sq.order === 'move') {
          sq.order = 'hold';
        }
      } else if (sq.order === 'flank' && targetEnemy) {
        // Phase 1: swing wide around flank point; Phase 2: converge on enemy rear/side
        const flankPt = {
          x: clamp(targetEnemy.pos.x + 85, 70, state.worldWidth - 70),
          y: clamp(targetEnemy.pos.y + sq.flankSide * 135, 70, state.worldHeight - 70),
        };
        if (dist(sq.pos, flankPt) > 48 && distToCombatTarget > sq.range + 26) {
          moveGoal = flankPt;
        } else if (distToCombatTarget > sq.range * 0.85) {
          moveGoal = targetEnemy.pos;
        }
      } else if ((sq.order === 'attack' || sq.order === 'charge') && targetEnemy) {
        if (distToCombatTarget > sq.range * 0.88) {
          moveGoal = targetEnemy.pos;
        }
      }

      // Move unit
      if (moveGoal) {
        const dir = normalize(moveGoal.x - sq.pos.x, moveGoal.y - sq.pos.y);
        const speedMult =
          sq.order === 'charge'
            ? 1.38
            : sq.order === 'flank'
              ? 1.45
              : sq.order === 'shield_wall'
                ? 0.4
                : 1.0;
        const moveSpeed = sq.speed * speedMult;
        sq.vel.x = dir.x * moveSpeed;
        sq.vel.y = dir.y * moveSpeed;
        sq.pos.x += sq.vel.x * dt;
        sq.pos.y += sq.vel.y * dt;
        sq.facing = Math.atan2(dir.y, dir.x);
        sq.walkPhase += Math.hypot(sq.vel.x, sq.vel.y) * dt * 0.095;
      } else {
        sq.vel.x = 0;
        sq.vel.y = 0;
        if (distToCombatTarget <= sq.range + 60) {
          sq.facing = Math.atan2(combatTarget.pos.y - sq.pos.y, combatTarget.pos.x - sq.pos.x);
        }
      }
    }

    // Soft separation between friendly squads so they don't stack on identical pixels
    for (const other of livingFriendly) {
      if (other.id === sq.id) continue;
      const d = dist(sq.pos, other.pos);
      const minD = (sq.radius + other.radius) * 0.72;
      if (d < minD && d > 0.1) {
        const push = normalize(sq.pos.x - other.pos.x, sq.pos.y - other.pos.y);
        const overlap = (minD - d) * 0.5;
        sq.pos.x += push.x * overlap * dt * 6;
        sq.pos.y += push.y * overlap * dt * 6;
      }
    }

    resolveObstaclePush(sq.pos, sq.radius, state.obstacles);
    sq.pos.x = clamp(sq.pos.x, 45, state.worldWidth - 45);
    sq.pos.y = clamp(sq.pos.y, 45, state.worldHeight - 45);

    // Attack if within effective range (for shield_wall/hold, engage enemies within melee reach)
    const effectiveRange = sq.type === 'archers' ? sq.range : sq.range + combatTarget.radius * 0.75;
    if (distToCombatTarget <= effectiveRange && sq.attackCooldown <= 0) {
      const crySpeedBonus = battleCryActive && khalid && dist(sq.pos, khalid.pos) <= 320 ? 0.72 : 1.0;
      sq.attackCooldown = sq.attackInterval * crySpeedBonus;
      sq.attackSwingTimer = 0.24;

      const soldierFactor = 0.45 + 0.55 * (sq.soldiers / Math.max(1, sq.maxSoldiers));
      const orderDamageMult =
        sq.order === 'charge' ? 1.35 : sq.order === 'flank' ? 1.25 : sq.order === 'shield_wall' ? 0.82 : 1.0;
      const cryDmgMult = battleCryActive && khalid && dist(sq.pos, khalid.pos) <= 320 ? 1.2 : 1.0;
      const moraleMult = 0.75 + (sq.morale / 100) * 0.3;
      const finalDamage = sq.attack * soldierFactor * orderDamageMult * cryDmgMult * moraleMult * 1.65;

      if (sq.type === 'archers') {
        fireProjectile(state, 'friendly', sq.pos, combatTarget.pos, finalDamage);
      } else {
        dealDamageToEnemy(state, sq, combatTarget, finalDamage, false);
      }
    }
  }

  // 2. Update Enemy Squads (4 Distinct AI Archetype Policies + Attack Token Pool)
  let activeWindupTokens = livingEnemies.filter((e) => e.hasAttackToken).length;
  const enemyGuard = livingEnemies.find((e) => e.archetype === 'commander_guard');

  for (const enemy of livingEnemies) {
    enemy.attackCooldown = Math.max(0, enemy.attackCooldown - dt);
    enemy.attackSwingTimer = Math.max(0, enemy.attackSwingTimer - dt);

    if (enemyGuard && dist(enemy.pos, enemyGuard.pos) <= 210) {
      enemy.morale = clamp(enemy.morale + dt * 2.2, 0, 100);
    }

    const nearestFriendly = livingFriendly.reduce((best, f) =>
      dist(enemy.pos, f.pos) < dist(enemy.pos, best.pos) ? f : best,
    );
    const dToTarget = dist(enemy.pos, nearestFriendly.pos);

    if (enemy.archetype === 'skirmisher') {
      // Kiter policy: flee if friendly melee approaches within 165px, otherwise volley from range
      const closestThreat = livingFriendly.reduce((best, f) =>
        dist(enemy.pos, f.pos) < dist(enemy.pos, best.pos) ? f : best,
      );
      const threatDist = dist(enemy.pos, closestThreat.pos);

      if (threatDist < 165 && enemy.pos.x < state.worldWidth - 75) {
        enemy.aiState = 'kite';
        const away = normalize(enemy.pos.x - closestThreat.pos.x, enemy.pos.y - closestThreat.pos.y);
        enemy.vel.x = away.x * enemy.speed;
        enemy.vel.y = away.y * enemy.speed;
        enemy.pos.x += enemy.vel.x * dt;
        enemy.pos.y += enemy.vel.y * dt;
        enemy.facing = Math.atan2(closestThreat.pos.y - enemy.pos.y, closestThreat.pos.x - enemy.pos.x);
      } else if (dToTarget > enemy.range * 0.92) {
        enemy.aiState = 'advance';
        const dir = normalize(nearestFriendly.pos.x - enemy.pos.x, nearestFriendly.pos.y - enemy.pos.y);
        enemy.vel.x = dir.x * enemy.speed * 0.85;
        enemy.vel.y = dir.y * enemy.speed * 0.85;
        enemy.pos.x += enemy.vel.x * dt;
        enemy.pos.y += enemy.vel.y * dt;
        enemy.facing = Math.atan2(dir.y, dir.x);
      } else {
        enemy.aiState = 'engage';
        enemy.vel.x = 0;
        enemy.vel.y = 0;
        enemy.facing = Math.atan2(nearestFriendly.pos.y - enemy.pos.y, nearestFriendly.pos.x - enemy.pos.x);
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = enemy.attackInterval;
          enemy.attackSwingTimer = 0.22;
          const factor = 0.5 + 0.5 * (enemy.soldiers / Math.max(1, enemy.maxSoldiers));
          fireProjectile(state, 'enemy', enemy.pos, nearestFriendly.pos, enemy.attack * factor * 1.68);
        }
      }
    } else if (enemy.archetype === 'cataphract') {
      // Heavy Charger policy with windup telegraph + attack token pool
      if (enemy.windupTimer > 0) {
        enemy.aiState = 'windup';
        enemy.vel.x = 0;
        enemy.vel.y = 0;
        enemy.windupTimer -= dt;
        if (enemy.windupTimer <= 0 && enemy.windupTargetPos) {
          enemy.aiState = 'charging';
          enemy.targetPos = { ...enemy.windupTargetPos };
        }
      } else if (enemy.aiState === 'charging' && enemy.windupTargetPos) {
        const dir = normalize(enemy.windupTargetPos.x - enemy.pos.x, enemy.windupTargetPos.y - enemy.pos.y);
        enemy.vel.x = dir.x * enemy.speed * 2.15;
        enemy.vel.y = dir.y * enemy.speed * 2.15;
        enemy.pos.x += enemy.vel.x * dt;
        enemy.pos.y += enemy.vel.y * dt;
        enemy.facing = Math.atan2(dir.y, dir.x);

        if (dToTarget <= enemy.range + nearestFriendly.radius * 0.8) {
          const factor = 0.55 + 0.45 * (enemy.soldiers / Math.max(1, enemy.maxSoldiers));
          dealDamageToFriendly(state, enemy.name, nearestFriendly, enemy.attack * factor * 2.45, true, enemy.pos);
          enemy.aiState = 'engage';
          enemy.attackCooldown = 1.45;
          enemy.hasAttackToken = false;
          enemy.windupTargetPos = null;
          activeWindupTokens = Math.max(0, activeWindupTokens - 1);
        } else if (dist(enemy.pos, enemy.windupTargetPos) < 22) {
          enemy.aiState = 'engage';
          enemy.attackCooldown = 1.2;
          enemy.hasAttackToken = false;
          enemy.windupTargetPos = null;
          activeWindupTokens = Math.max(0, activeWindupTokens - 1);
        }
      } else if (
        dToTarget <= 245 &&
        dToTarget > enemy.range + 40 &&
        enemy.attackCooldown <= 0 &&
        activeWindupTokens < MAX_CONCURRENT_WINDUP_TOKENS
      ) {
        enemy.hasAttackToken = true;
        activeWindupTokens += 1;
        enemy.aiState = 'windup';
        enemy.windupMax = 0.55;
        enemy.windupTimer = 0.55;
        enemy.windupTargetPos = { ...nearestFriendly.pos };
        enemy.facing = Math.atan2(nearestFriendly.pos.y - enemy.pos.y, nearestFriendly.pos.x - enemy.pos.x);
      } else if (dToTarget > enemy.range + nearestFriendly.radius * 0.7) {
        enemy.aiState = 'advance';
        const dir = normalize(nearestFriendly.pos.x - enemy.pos.x, nearestFriendly.pos.y - enemy.pos.y);
        enemy.vel.x = dir.x * enemy.speed;
        enemy.vel.y = dir.y * enemy.speed;
        enemy.pos.x += enemy.vel.x * dt;
        enemy.pos.y += enemy.vel.y * dt;
        enemy.facing = Math.atan2(dir.y, dir.x);
      } else {
        enemy.aiState = 'engage';
        enemy.vel.x = 0;
        enemy.vel.y = 0;
        enemy.facing = Math.atan2(nearestFriendly.pos.y - enemy.pos.y, nearestFriendly.pos.x - enemy.pos.x);
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = enemy.attackInterval;
          const factor = 0.5 + 0.5 * (enemy.soldiers / Math.max(1, enemy.maxSoldiers));
          dealDamageToFriendly(state, enemy.name, nearestFriendly, enemy.attack * factor * 1.75, false, enemy.pos);
        }
      }
    } else {
      // Phalanx & Commander Guard: steady disciplined advance & frontal melee
      const effectiveReach = enemy.range + nearestFriendly.radius * 0.72;
      if (dToTarget > effectiveReach) {
        enemy.aiState = 'advance';
        const dir = normalize(nearestFriendly.pos.x - enemy.pos.x, nearestFriendly.pos.y - enemy.pos.y);
        enemy.vel.x = dir.x * enemy.speed;
        enemy.vel.y = dir.y * enemy.speed;
        enemy.pos.x += enemy.vel.x * dt;
        enemy.pos.y += enemy.vel.y * dt;
        enemy.facing = Math.atan2(dir.y, dir.x);
      } else {
        enemy.aiState = 'engage';
        enemy.vel.x = 0;
        enemy.vel.y = 0;
        enemy.facing = Math.atan2(nearestFriendly.pos.y - enemy.pos.y, nearestFriendly.pos.x - enemy.pos.x);
        if (enemy.attackCooldown <= 0) {
          enemy.attackCooldown = enemy.attackInterval;
          enemy.attackSwingTimer = 0.22;
          const factor = 0.5 + 0.5 * (enemy.soldiers / Math.max(1, enemy.maxSoldiers));
          dealDamageToFriendly(state, enemy.name, nearestFriendly, enemy.attack * factor * 1.82, false, enemy.pos);
        }
      }
    }

    enemy.walkPhase += Math.hypot(enemy.vel.x, enemy.vel.y) * dt * 0.095;

    // Soft enemy separation
    for (const other of livingEnemies) {
      if (other.id === enemy.id) continue;
      const d = dist(enemy.pos, other.pos);
      const minD = (enemy.radius + other.radius) * 0.72;
      if (d < minD && d > 0.1) {
        const push = normalize(enemy.pos.x - other.pos.x, enemy.pos.y - other.pos.y);
        const overlap = (minD - d) * 0.5;
        enemy.pos.x += push.x * overlap * dt * 5;
        enemy.pos.y += push.y * overlap * dt * 5;
      }
    }

    resolveObstaclePush(enemy.pos, enemy.radius, state.obstacles);
    enemy.pos.x = clamp(enemy.pos.x, 45, state.worldWidth - 45);
    enemy.pos.y = clamp(enemy.pos.y, 45, state.worldHeight - 45);
  }

  // 3. Update Pooled Projectiles (Arrow Volleys)
  for (const proj of state.projectiles) {
    if (!proj.active) continue;
    proj.progress += dt / proj.duration;
    if (proj.progress >= 1) {
      proj.active = false;
      if (proj.side === 'friendly') {
        const hitEnemy = livingEnemies.find((e) => dist(proj.target, e.pos) <= proj.aoeRadius + e.radius);
        if (hitEnemy) {
          const archerSquad = state.friendlySquads.find((s) => s.type === 'archers') ?? state.friendlySquads[0];
          dealDamageToEnemy(state, archerSquad, hitEnemy, proj.damage, true);
          // Dedicated emerald & gold arrow-strike spark and splinter burst on successful archer hit
          spawnParticleBurst(
            state,
            hitEnemy.pos.x,
            hitEnemy.pos.y,
            9,
            '#6EE7B7',
            [55, 165],
            [2.6, 5.0],
            [0.24, 0.46],
            { kind: 'arrow_hit', height: 1.5, vzRange: [2.4, 6.0] },
          );
          spawnParticleBurst(
            state,
            hitEnemy.pos.x,
            hitEnemy.pos.y,
            6,
            '#F4C95D',
            [45, 140],
            [2.4, 4.4],
            [0.22, 0.42],
            { kind: 'arrow_hit', height: 1.45, vzRange: [2.0, 5.2] },
          );
          spawnParticleBurst(
            state,
            hitEnemy.pos.x,
            hitEnemy.pos.y,
            4,
            '#E6D5B8',
            [22, 68],
            [2.0, 3.8],
            [0.2, 0.38],
            { kind: 'dust', height: 0.65 },
          );
        } else {
          spawnParticleBurst(state, proj.target.x, proj.target.y, 4, '#C2A374', [20, 60], [1.6, 3.0], [0.18, 0.34], {
            kind: 'dust',
            height: 0.25,
          });
        }
      } else {
        const hitFriendly = livingFriendly.find((f) => dist(proj.target, f.pos) <= proj.aoeRadius + f.radius);
        if (hitFriendly) {
          dealDamageToFriendly(state, 'رماة العدو', hitFriendly, proj.damage, false, proj.start, true);
          const blocked = hitFriendly.order === 'shield_wall';
          spawnParticleBurst(
            state,
            hitFriendly.pos.x,
            hitFriendly.pos.y,
            10,
            blocked ? '#6EE7B7' : '#FCA5A5',
            [45, 145],
            [2.4, 4.6],
            [0.22, 0.44],
            { kind: 'arrow_hit', height: 1.45, vzRange: [2.0, 5.2] },
          );
          spawnParticleBurst(
            state,
            hitFriendly.pos.x,
            hitFriendly.pos.y,
            4,
            '#D6C7AA',
            [20, 60],
            [1.8, 3.4],
            [0.18, 0.34],
            { kind: 'dust', height: 0.55 },
          );
        } else {
          spawnParticleBurst(state, proj.target.x, proj.target.y, 4, '#C2A374', [20, 60], [1.6, 3.0], [0.18, 0.34], {
            kind: 'dust',
            height: 0.25,
          });
        }
      }
    } else {
      const t = proj.progress;
      const arcHeight = Math.sin(t * Math.PI) * 52;
      proj.pos.x = proj.start.x + (proj.target.x - proj.start.x) * t;
      proj.pos.y = proj.start.y + (proj.target.y - proj.start.y) * t - arcHeight;
    }
  }
}
