export type GamePhase = 'title' | 'campaign' | 'playing' | 'paused' | 'gameover';

export type SquadType = 'commander' | 'infantry' | 'archers' | 'cavalry';

export type OrderType = 'hold' | 'move' | 'attack' | 'charge' | 'shield_wall' | 'flank' | 'regroup';

export type DeploymentPreset = 'crescent' | 'wedge' | 'shield_line';

export type EnemyArchetype = 'phalanx' | 'skirmisher' | 'cataphract' | 'commander_guard';

export type TerrainTheme = 'desert' | 'riverbank' | 'hills' | 'fortress' | 'canyon' | 'oasis';

export type CampaignFront = 'arabia' | 'persia' | 'rome';

export interface Vec2 {
  x: number;
  y: number;
}

export type BattleChronicleStage = 'prep' | 'start' | 'mid' | 'climax';

export interface BattleChronicle {
  stage: BattleChronicleStage;
  title: string;
  text: string;
}

export interface Territory {
  id: string;
  orderIndex: number;
  front: CampaignFront;
  frontOrder: number;
  prerequisiteId?: string;
  name: string;
  region: string;
  battleTitle: string;
  historicalNote: string;
  tacticalTip: string;
  enemyFaction: string;
  mapPos: { xPct: number; yPct: number };
  terrain: TerrainTheme;
  rewardSpoils: number;
  difficultyLabel: string;
  chronicles?: BattleChronicle[];
  enemyForces: {
    archetype: EnemyArchetype;
    name: string;
    soldiers: number;
    hpPerSoldier: number;
    attack: number;
    armor: number;
    speed: number;
    range: number;
    x: number;
    y: number;
  }[];
}

export interface ArmyRoster {
  infantryCount: number;
  archersCount: number;
  cavalryCount: number;
  armorLevel: number;
  weaponLevel: number;
}

export interface CampaignSave {
  spoils: number;
  conqueredIds: string[];
  roster: ArmyRoster;
  battlesWon: number;
  totalEnemyDefeated: number;
}

export interface BattleSquad {
  id: string;
  type: SquadType;
  name: string;
  hotkey: string;
  side: 'friendly';
  pos: Vec2;
  vel: Vec2;
  targetPos: Vec2;
  facing: number; // radians
  order: OrderType;
  targetEnemyId: string | null;
  soldiers: number;
  maxSoldiers: number;
  hp: number;
  maxHp: number;
  morale: number; // 0..100
  attack: number;
  armor: number;
  speed: number;
  range: number;
  attackCooldown: number;
  attackInterval: number;
  attackSwingTimer: number;
  walkPhase: number;
  radius: number;
  hitFlashTimer: number;
  koTimer: number;
  orderTimer: number;
  flankSide: 1 | -1;
}

export interface EnemySquad {
  id: string;
  archetype: EnemyArchetype;
  name: string;
  side: 'enemy';
  pos: Vec2;
  vel: Vec2;
  targetPos: Vec2;
  facing: number;
  soldiers: number;
  maxSoldiers: number;
  hp: number;
  maxHp: number;
  morale: number;
  attack: number;
  armor: number;
  speed: number;
  range: number;
  attackCooldown: number;
  attackInterval: number;
  attackSwingTimer: number;
  walkPhase: number;
  radius: number;
  hitFlashTimer: number;
  koTimer: number;
  windupTimer: number;
  windupMax: number;
  windupTargetPos: Vec2 | null;
  hasAttackToken: boolean;
  aiState: 'advance' | 'engage' | 'kite' | 'windup' | 'charging' | 'routed';
}

export interface Projectile {
  active: boolean;
  side: 'friendly' | 'enemy';
  start: Vec2;
  pos: Vec2;
  target: Vec2;
  progress: number;
  duration: number;
  damage: number;
  aoeRadius: number;
}

export type ParticleKind = 'spark' | 'dust' | 'arrow_hit' | 'clash';

export interface Particle {
  active: boolean;
  x: number;
  y: number;
  height: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
  kind: ParticleKind;
}

export interface FloatingCallout {
  active: boolean;
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface BattleObstacle {
  x: number;
  y: number;
  rx: number;
  ry: number;
  kind: 'ridge' | 'water' | 'palisade';
}

export interface BattleAudioEvent {
  kind: 'clash' | 'arrow' | 'charge' | 'horn' | 'hit_heavy' | 'victory' | 'defeat';
}

export interface BattleOutcomeStats {
  victory: boolean;
  retreated?: boolean;
  territoryId: string;
  territoryName: string;
  elapsedSeconds: number;
  friendlyRemaining: number;
  friendlyInitial: number;
  enemyDefeated: number;
  enemyInitial: number;
  spoilsEarned: number;
  rating: 'حاسم' | 'مظفر' | 'صامد' | 'منسحب';
}

export interface BattleState {
  territoryId: string;
  territoryName: string;
  front: CampaignFront;
  terrain: TerrainTheme;
  worldWidth: number;
  worldHeight: number;
  elapsed: number;
  status:
    | 'prep'
    | 'active'
    | 'victory_pending'
    | 'defeat_pending'
    | 'retreat_pending'
    | 'victory'
    | 'defeat';
  deploymentPreset: DeploymentPreset;
  endDelayTimer: number;
  hitstopTimer: number;
  cameraShake: number;
  battleCryCooldown: number;
  battleCryActiveTimer: number;
  khalidMoveInput: Vec2;
  khalidRiderInput: { forward: number; turn: number };
  khalidSlashCooldown: number;
  khalidSlashArcTimer: number;
  khalidSlashAngle: number;
  selectedSquadIds: string[];
  friendlySquads: BattleSquad[];
  enemySquads: EnemySquad[];
  obstacles: BattleObstacle[];
  projectiles: Projectile[];
  particles: Particle[];
  particleCursor: number;
  callouts: FloatingCallout[];
  calloutCursor: number;
  audioEvents: BattleAudioEvent[];
  outcome: BattleOutcomeStats | null;
  rewardSpoils: number;
}
