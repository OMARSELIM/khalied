import { WORLD_HEIGHT, WORLD_WIDTH } from './campaignData';
import type { BattleSquad, BattleState, EnemySquad, TerrainTheme, Vec2 } from './types';

interface TerrainPalette {
  groundA: string;
  groundB: string;
  ridge: string;
  ridgeStroke: string;
}

const TERRAIN_PALETTES: Record<TerrainTheme, TerrainPalette> = {
  desert: {
    groundA: '#C7A977',
    groundB: '#B08D57',
    ridge: '#8C6B3F',
    ridgeStroke: '#5F4524',
  },
  riverbank: {
    groundA: '#A99C6E',
    groundB: '#8C8153',
    ridge: '#6B623F',
    ridgeStroke: '#4B442A',
  },
  hills: {
    groundA: '#8E9362',
    groundB: '#73794A',
    ridge: '#5A5E3B',
    ridgeStroke: '#3F4228',
  },
  fortress: {
    groundA: '#9D8E75',
    groundB: '#82745D',
    ridge: '#635746',
    ridgeStroke: '#42392E',
  },
  canyon: {
    groundA: '#B08D63',
    groundB: '#916F47',
    ridge: '#6F5033',
    ridgeStroke: '#4B341E',
  },
  oasis: {
    groundA: '#6E9452',
    groundB: '#53773B',
    ridge: '#665E46',
    ridgeStroke: '#453E2C',
  },
};

export function screenToWorld(
  canvas: HTMLCanvasElement,
  clientX: number,
  clientY: number,
): Vec2 {
  const rect = canvas.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) {
    return { x: WORLD_WIDTH / 2, y: WORLD_HEIGHT / 2 };
  }
  const x = ((clientX - rect.left) / rect.width) * WORLD_WIDTH;
  const y = ((clientY - rect.top) / rect.height) * WORLD_HEIGHT;
  return {
    x: Math.max(0, Math.min(WORLD_WIDTH, x)),
    y: Math.max(0, Math.min(WORLD_HEIGHT, y)),
  };
}

let cachedTerrainKey = '';
let terrainCacheCanvas: HTMLCanvasElement | null = null;

function drawTerrainToCtx(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const pal = TERRAIN_PALETTES[state.terrain];

  const grad = ctx.createLinearGradient(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
  grad.addColorStop(0, pal.groundA);
  grad.addColorStop(1, pal.groundB);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  // Subtle topographic contour lines & dry desert shrubs/stones
  ctx.save();
  ctx.strokeStyle = 'rgba(40, 28, 16, 0.12)';
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 6; i++) {
    ctx.beginPath();
    const yBase = 85 + i * 110;
    ctx.moveTo(0, yBase);
    ctx.bezierCurveTo(320, yBase - 26, 780, yBase + 28, WORLD_WIDTH, yBase - 12);
    ctx.stroke();
  }

  // Scattered ground pebbles & dry grass tufts for scale
  ctx.fillStyle = 'rgba(55, 40, 24, 0.18)';
  for (let i = 0; i < 28; i++) {
    const px = ((i * 197 + 43) % (WORLD_WIDTH - 100)) + 50;
    const py = ((i * 131 + 71) % (WORLD_HEIGHT - 80)) + 40;
    ctx.fillRect(px, py, 4, 2);
  }

  if (state.terrain === 'fortress') {
    ctx.fillStyle = '#5B5144';
    ctx.fillRect(WORLD_WIDTH - 48, 0, 48, WORLD_HEIGHT);
    ctx.fillStyle = '#3C342A';
    for (let y = 20; y < WORLD_HEIGHT; y += 54) {
      ctx.fillRect(WORLD_WIDTH - 54, y, 16, 28);
    }
  }

  if (state.terrain === 'riverbank') {
    ctx.fillStyle = 'rgba(46, 98, 114, 0.35)';
    ctx.fillRect(555, 0, 90, WORLD_HEIGHT);
  }
  ctx.restore();

  for (const obs of state.obstacles) {
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(obs.x, obs.y, obs.rx, obs.ry, 0, 0, Math.PI * 2);
    if (obs.kind === 'water') {
      ctx.fillStyle = '#326373';
      ctx.fill();
      ctx.strokeStyle = '#92BDC9';
      ctx.lineWidth = 2;
      ctx.stroke();
    } else if (obs.kind === 'palisade') {
      ctx.fillStyle = '#4B3624';
      ctx.fill();
      ctx.strokeStyle = '#2A1D12';
      ctx.lineWidth = 3;
      ctx.stroke();
    } else {
      ctx.fillStyle = pal.ridge;
      ctx.fill();
      ctx.strokeStyle = pal.ridgeStroke;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.restore();
  }
}

function drawTerrain(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const key = `${state.territoryId}:${state.terrain}:${state.obstacles.length}`;
  if (typeof document !== 'undefined') {
    if (!terrainCacheCanvas) {
      terrainCacheCanvas = document.createElement('canvas');
      terrainCacheCanvas.width = WORLD_WIDTH;
      terrainCacheCanvas.height = WORLD_HEIGHT;
    }
    if (cachedTerrainKey !== key) {
      const cacheCtx = terrainCacheCanvas.getContext('2d');
      if (cacheCtx) {
        drawTerrainToCtx(cacheCtx, state);
        cachedTerrainKey = key;
      }
    }
    if (cachedTerrainKey === key) {
      ctx.drawImage(terrainCacheCanvas, 0, 0);
      return;
    }
  }
  drawTerrainToCtx(ctx, state);
}

interface WarriorStyle {
  tunic: string;
  armor: string;
  cape: string;
  helmet: string;
  turban: string;
  shield: string;
  shieldRim: string;
  horseBody: string;
  horseMane: string;
  saddle: string;
}

function getWarriorStyle(sq: BattleSquad | EnemySquad): WarriorStyle {
  if (sq.hitFlashTimer > 0) {
    return {
      tunic: '#FFFFFF',
      armor: '#FFFFFF',
      cape: '#F8FAFC',
      helmet: '#FFFFFF',
      turban: '#FFFFFF',
      shield: '#FFFFFF',
      shieldRim: '#FFFFFF',
      horseBody: '#F1F5F9',
      horseMane: '#FFFFFF',
      saddle: '#FFFFFF',
    };
  }
  if (sq.side === 'friendly') {
    const f = sq as BattleSquad;
    if (f.type === 'commander') {
      return {
        tunic: '#144D3A',
        armor: '#D4AF37',
        cape: '#1A5E47',
        helmet: '#C99738',
        turban: '#1C6E52',
        shield: '#D4AF37',
        shieldRim: '#FFF3C4',
        horseBody: '#2A1D17',
        horseMane: '#120C09',
        saddle: '#C99738',
      };
    }
    if (f.type === 'archers') {
      return {
        tunic: '#23634D',
        armor: '#7A6345',
        cape: '#194A39',
        helmet: '#8F7A5B',
        turban: '#E8DCC4',
        shield: '#6E5233',
        shieldRim: '#C99738',
        horseBody: '#5A3D28',
        horseMane: '#2B1B11',
        saddle: '#1C6E52',
      };
    }
    if (f.type === 'cavalry') {
      return {
        tunic: '#17543F',
        armor: '#B08D57',
        cape: '#114030',
        helmet: '#9CA3AF',
        turban: '#1C6E52',
        shield: '#1C6E52',
        shieldRim: '#D4AF37',
        horseBody: '#69442A',
        horseMane: '#24160D',
        saddle: '#1C6E52',
      };
    }
    return {
      tunic: '#1C6E52',
      armor: '#8E887D',
      cape: '#144D3A',
      helmet: '#9CA3AF',
      turban: '#E8DCC4',
      shield: '#1C6E52',
      shieldRim: '#D4AF37',
      horseBody: '#5C3C24',
      horseMane: '#24160D',
      saddle: '#1C6E52',
    };
  }

  const e = sq as EnemySquad;
  if (e.archetype === 'skirmisher') {
    return {
      tunic: '#8F3926',
      armor: '#5E4638',
      cape: '#5C2218',
      helmet: '#78716C',
      turban: '#C7A977',
      shield: '#7A3224',
      shieldRim: '#A8987C',
      horseBody: '#4B3629',
      horseMane: '#1E140E',
      saddle: '#7A2525',
    };
  }
  if (e.archetype === 'cataphract') {
    return {
      tunic: '#701A22',
      armor: '#64748B',
      cape: '#4C1117',
      helmet: '#94A3B8',
      turban: '#9E2A2B',
      shield: '#7A1C24',
      shieldRim: '#CBD5E1',
      horseBody: '#3B3638',
      horseMane: '#1B1819',
      saddle: '#8C1D24',
    };
  }
  if (e.archetype === 'commander_guard') {
    return {
      tunic: '#5B1A41',
      armor: '#C99738',
      cape: '#431130',
      helmet: '#D4AF37',
      turban: '#6B1D4A',
      shield: '#6B1D4A',
      shieldRim: '#F4C95D',
      horseBody: '#302329',
      horseMane: '#140D10',
      saddle: '#D4AF37',
    };
  }
  return {
    tunic: '#9E2A2B',
    armor: '#6E747E',
    cape: '#6B1D1E',
    helmet: '#8A919C',
    turban: '#7F1D1D',
    shield: '#8B2324',
    shieldRim: '#D4AF37',
    horseBody: '#4A3228',
    horseMane: '#211510',
    saddle: '#8B2324',
  };
}

/**
 * Draws an articulated medieval foot soldier (legs, cloak, armor torso, helmeted head with face/beard, shield & sword/spear/bow)
 */
function drawFootSoldier(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  scale: number,
  style: WarriorStyle,
  role: 'infantry' | 'archers',
  walkPhase: number,
  swingRatio: number,
  shieldWall: boolean,
): void {
  const stride = Math.sin(walkPhase) * 3.4;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, 11, 7.5, 3, 0, 0, Math.PI * 2);
  ctx.fill();

  // Back leg & Front leg (articulated stride + boots)
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.strokeStyle = '#2A1F18';
  ctx.beginPath();
  ctx.moveTo(-1.5, 3);
  ctx.lineTo(-2 - stride, 10);
  ctx.stroke();

  ctx.strokeStyle = '#3B2B20';
  ctx.beginPath();
  ctx.moveTo(1.5, 3);
  ctx.lineTo(2 + stride, 10);
  ctx.stroke();

  // Flowing cloak behind back
  ctx.fillStyle = style.cape;
  ctx.beginPath();
  ctx.moveTo(-2, -6);
  ctx.lineTo(-8 - Math.abs(stride) * 0.4, 5);
  ctx.lineTo(-1, 5);
  ctx.closePath();
  ctx.fill();

  // Armored torso / tunic
  ctx.fillStyle = style.tunic;
  ctx.beginPath();
  ctx.moveTo(-4, -6);
  ctx.lineTo(4, -6);
  ctx.lineTo(4.5, 4.5);
  ctx.lineTo(-4.5, 4.5);
  ctx.closePath();
  ctx.fill();

  // Lamellar chestplate & belt
  ctx.fillStyle = style.armor;
  ctx.fillRect(-3.5, -5.5, 7, 6.5);
  ctx.fillStyle = '#3A2818';
  ctx.fillRect(-4.2, 1, 8.4, 1.8);

  // Head + Face + Beard + Pointed War Helmet
  ctx.fillStyle = '#D29B6E';
  ctx.beginPath();
  ctx.ellipse(0.5, -9.5, 3.2, 3.6, 0, 0, Math.PI * 2);
  ctx.fill();

  // Beard
  ctx.fillStyle = '#1E1712';
  ctx.beginPath();
  ctx.arc(1.2, -8, 2.4, 0, Math.PI);
  ctx.fill();

  // Helmet dome + pointed tip + nasal guard + turban wrap
  ctx.fillStyle = style.helmet;
  ctx.beginPath();
  ctx.arc(0, -10.8, 3.7, Math.PI, 0);
  ctx.lineTo(0, -16);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = style.turban;
  ctx.fillRect(-3.6, -11.5, 7.2, 2.1);

  if (role === 'archers') {
    // Quiver with arrow fletchings on back
    ctx.strokeStyle = '#5C3D24';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-3.5, -5);
    ctx.lineTo(-6.5, -10);
    ctx.stroke();

    // Composite curved bow held forward
    const drawPull = swingRatio > 0 ? Math.sin(swingRatio * Math.PI) * 3 : 0;
    ctx.strokeStyle = '#C99738';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(4, -2, 7.5, -Math.PI * 0.44, Math.PI * 0.44);
    ctx.stroke();

    // Bowstring & nocked arrow
    ctx.strokeStyle = '#E8DCC4';
    ctx.lineWidth = 0.9;
    ctx.beginPath();
    ctx.moveTo(6.2, -9.2);
    ctx.lineTo(5.5 - drawPull, -2);
    ctx.lineTo(6.2, 5.2);
    ctx.stroke();

    ctx.strokeStyle = '#F2E9D8';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(5.5 - drawPull, -2);
    ctx.lineTo(13 - drawPull * 0.3, -2);
    ctx.stroke();
  } else {
    // Shield in front hand (raised in shield wall)
    const shieldX = shieldWall ? 6.2 : 4.5;
    const shieldY = shieldWall ? -2.5 : -1;
    ctx.fillStyle = style.shield;
    ctx.beginPath();
    ctx.ellipse(shieldX, shieldY, 3.2, 6.2, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = style.shieldRim;
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Central shield boss
    ctx.fillStyle = style.shieldRim;
    ctx.beginPath();
    ctx.arc(shieldX + 0.8, shieldY, 1.3, 0, Math.PI * 2);
    ctx.fill();

    // Right arm + Sword or Spear thrust/slash animation
    const swingAngle = swingRatio > 0 ? Math.sin(swingRatio * Math.PI) * 1.15 : 0;
    ctx.save();
    ctx.translate(1.5, -4);
    ctx.rotate(-0.45 + swingAngle);
    // Curved scimitar blade
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.quadraticCurveTo(6, -6, 12, -3);
    ctx.stroke();
    // Gold hilt
    ctx.strokeStyle = '#D4AF37';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-1.5, 1.5);
    ctx.lineTo(2.5, -1.5);
    ctx.stroke();
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Draws an articulated warhorse with 4 galloping legs, arched neck, head, tail, and armored rider
 */
function drawMountedWarrior(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  dir: 1 | -1,
  scale: number,
  style: WarriorStyle,
  walkPhase: number,
  swingRatio: number,
  isCommander: boolean,
): void {
  const gallopA = Math.sin(walkPhase) * 4.5;
  const gallopB = Math.sin(walkPhase + Math.PI) * 4.5;
  const bobY = Math.abs(Math.sin(walkPhase)) * -1.8;

  ctx.save();
  ctx.translate(x, y);
  ctx.scale(dir * scale, scale);

  // Ground shadow beneath horse
  ctx.fillStyle = 'rgba(0,0,0,0.32)';
  ctx.beginPath();
  ctx.ellipse(0, 13, 13.5, 4.2, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.translate(0, bobY);

  // Flowing horse tail
  ctx.strokeStyle = style.horseMane;
  ctx.lineWidth = 2.6;
  ctx.lineCap = 'round';
  ctx.beginPath();
  ctx.moveTo(-10, -2);
  ctx.quadraticCurveTo(-16, 1 + gallopA * 0.25, -17, 7);
  ctx.stroke();

  // Back-side legs (darker)
  ctx.strokeStyle = '#1E140E';
  ctx.lineWidth = 2.3;
  ctx.beginPath();
  ctx.moveTo(-7, 2);
  ctx.lineTo(-9 + gallopB * 0.7, 11.5);
  ctx.moveTo(6, 2);
  ctx.lineTo(7 + gallopA * 0.7, 11.5);
  ctx.stroke();

  // Horse torso & barrel
  ctx.fillStyle = style.horseBody;
  ctx.beginPath();
  ctx.ellipse(0, 0, 11.5, 5.4, 0, 0, Math.PI * 2);
  ctx.fill();

  // Arched horse neck & sculpted head
  ctx.beginPath();
  ctx.moveTo(6.5, -2.5);
  ctx.lineTo(12, -10.5);
  ctx.lineTo(17.5, -8.5);
  ctx.lineTo(16, -5.5);
  ctx.lineTo(11, -3);
  ctx.lineTo(9, 2.5);
  ctx.closePath();
  ctx.fill();

  // Horse mane & bridle
  ctx.strokeStyle = style.horseMane;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(7.5, -3.5);
  ctx.lineTo(11.5, -10.5);
  ctx.stroke();

  // Horse ears
  ctx.fillStyle = style.horseBody;
  ctx.beginPath();
  ctx.moveTo(11.5, -10.5);
  ctx.lineTo(12.2, -13.2);
  ctx.lineTo(13.4, -10.2);
  ctx.fill();

  // Near-side horse legs
  ctx.strokeStyle = style.horseBody;
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.moveTo(-6, 3);
  ctx.lineTo(-7 + gallopA, 12.2);
  ctx.moveTo(6.5, 3);
  ctx.lineTo(8 + gallopB, 12.2);
  ctx.stroke();

  // Saddle cloth (Caparison)
  ctx.fillStyle = style.saddle;
  ctx.beginPath();
  ctx.moveTo(-5.5, -4.5);
  ctx.lineTo(4.5, -4.5);
  ctx.lineTo(5.5, 3);
  ctx.lineTo(-6, 3);
  ctx.closePath();
  ctx.fill();
  if (isCommander) {
    ctx.strokeStyle = '#FFF3C4';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Commander tall banner pole behind saddle
  if (isCommander) {
    ctx.strokeStyle = '#2B1F16';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.moveTo(-5, -2);
    ctx.lineTo(-7, -26);
    ctx.stroke();

    ctx.fillStyle = '#1C6E52';
    ctx.beginPath();
    ctx.moveTo(-7, -26);
    ctx.lineTo(-20, -21 + Math.sin(walkPhase * 1.4) * 1.5);
    ctx.lineTo(-7, -16);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#F4C95D';
    ctx.lineWidth = 1;
    ctx.stroke();
  }

  // Rider cape fluttering back
  ctx.fillStyle = style.cape;
  ctx.beginPath();
  ctx.moveTo(-2, -12);
  ctx.lineTo(-12 - Math.abs(gallopA) * 0.4, -4);
  ctx.lineTo(-3, -3);
  ctx.closePath();
  ctx.fill();

  // Rider armored torso
  ctx.fillStyle = style.tunic;
  ctx.fillRect(-3.8, -13, 7.6, 8.5);
  ctx.fillStyle = style.armor;
  ctx.fillRect(-3.2, -12.5, 6.4, 6);

  // Rider stirrup leg
  ctx.strokeStyle = '#2A1F18';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(0, -4.5);
  ctx.lineTo(1.5, 3.5);
  ctx.stroke();

  // Rider head + beard + helmet + keffiyeh wrap
  ctx.fillStyle = '#D29B6E';
  ctx.beginPath();
  ctx.ellipse(0.6, -16.2, 3, 3.4, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#1E1712';
  ctx.beginPath();
  ctx.arc(1.2, -14.8, 2.2, 0, Math.PI);
  ctx.fill();

  ctx.fillStyle = style.helmet;
  ctx.beginPath();
  ctx.arc(0, -17.3, 3.5, Math.PI, 0);
  ctx.lineTo(0, -22.5);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = style.turban;
  ctx.fillRect(-3.4, -18, 6.8, 2);

  // Rider sword arm + sweeping scimitar
  const swingAngle = swingRatio > 0 ? Math.sin(swingRatio * Math.PI) * 1.55 : 0;
  ctx.save();
  ctx.translate(2, -10.5);
  ctx.rotate(-0.65 + swingAngle);
  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = isCommander ? 2.5 : 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.quadraticCurveTo(7, -8, 15, -4);
  ctx.stroke();
  ctx.strokeStyle = '#D4AF37';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(-1.5, 1.5);
  ctx.lineTo(2.5, -1.5);
  ctx.stroke();
  ctx.restore();

  ctx.restore();
}

function drawOrderVectors(ctx: CanvasRenderingContext2D, state: BattleState): void {
  const dashOffset = -(state.elapsed * 26) % 24;
  for (const sq of state.friendlySquads) {
    if (sq.hp <= 0 || sq.type === 'commander') continue;
    const isSelected = state.selectedSquadIds.includes(sq.id);
    if (sq.order === 'hold' || sq.order === 'shield_wall') continue;

    let dest = sq.targetPos;
    if (sq.targetEnemyId) {
      const en = state.enemySquads.find((e) => e.id === sq.targetEnemyId && e.hp > 0);
      if (en) dest = en.pos;
    }

    if (Math.hypot(dest.x - sq.pos.x, dest.y - sq.pos.y) < 18) continue;

    ctx.save();
    ctx.beginPath();
    ctx.setLineDash([8, 6]);
    ctx.lineDashOffset = dashOffset;
    ctx.moveTo(sq.pos.x, sq.pos.y);

    if (sq.order === 'flank') {
      const ctrlX = (sq.pos.x + dest.x) * 0.5;
      const ctrlY = dest.y + sq.flankSide * 135;
      ctx.quadraticCurveTo(ctrlX, ctrlY, dest.x, dest.y);
      ctx.strokeStyle = isSelected ? 'rgba(244, 201, 93, 0.92)' : 'rgba(244, 201, 93, 0.45)';
    } else if (sq.order === 'regroup') {
      ctx.lineTo(dest.x, dest.y);
      ctx.strokeStyle = isSelected ? 'rgba(110, 231, 183, 0.85)' : 'rgba(110, 231, 183, 0.4)';
    } else {
      ctx.lineTo(dest.x, dest.y);
      ctx.strokeStyle =
        sq.order === 'attack' || sq.order === 'charge'
          ? isSelected
            ? 'rgba(220, 76, 70, 0.92)'
            : 'rgba(220, 76, 70, 0.45)'
          : isSelected
            ? 'rgba(52, 211, 153, 0.9)'
            : 'rgba(52, 211, 153, 0.42)';
    }
    ctx.lineWidth = isSelected ? 2.5 : 1.5;
    ctx.stroke();

    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.arc(dest.x, dest.y, 7, 0, Math.PI * 2);
    ctx.fillStyle = ctx.strokeStyle;
    ctx.fill();
    ctx.restore();
  }
}

function drawSquadFormation(
  ctx: CanvasRenderingContext2D,
  sq: BattleSquad | EnemySquad,
  elapsed: number,
): void {
  const isFriendly = sq.side === 'friendly';
  const style = getWarriorStyle(sq);
  const dir: 1 | -1 = Math.cos(sq.facing) >= -0.05 ? 1 : -1;
  const swingRatio = sq.attackSwingTimer > 0 ? 1 - sq.attackSwingTimer / 0.24 : 0;

  // Khalid: prominent central horseman + 4 escort riders
  if (isFriendly && (sq as BattleSquad).type === 'commander') {
    const escortOffsets: Vec2[] = [
      { x: -24, y: -18 },
      { x: -24, y: 18 },
      { x: 18, y: -22 },
      { x: 18, y: 22 },
    ];
    for (let i = 0; i < escortOffsets.length; i++) {
      if (sq.soldiers <= i * 3 + 2) continue;
      const off = escortOffsets[i];
      drawMountedWarrior(
        ctx,
        sq.pos.x + off.x,
        sq.pos.y + off.y,
        dir,
        0.92,
        style,
        sq.walkPhase + i * 0.7,
        swingRatio,
        false,
      );
    }
    // Hero Khalid himself in center at larger scale
    drawMountedWarrior(
      ctx,
      sq.pos.x,
      sq.pos.y,
      dir,
      1.32,
      style,
      sq.walkPhase,
      swingRatio,
      true,
    );
    return;
  }

  const isMounted =
    (isFriendly && (sq as BattleSquad).type === 'cavalry') ||
    (!isFriendly && (sq as EnemySquad).archetype === 'cataphract');
  const isArchers =
    (isFriendly && (sq as BattleSquad).type === 'archers') ||
    (!isFriendly && (sq as EnemySquad).archetype === 'skirmisher');
  const isShieldWall = isFriendly && (sq as BattleSquad).order === 'shield_wall';

  const warriorsToDraw = Math.min(isMounted ? 6 : 8, Math.max(1, Math.ceil(sq.soldiers / 7)));
  const cols = isMounted ? 2 : 3;
  const spacingX = isMounted ? 26 : 19;
  const spacingY = isMounted ? 20 : 18;
  const rows = Math.ceil(warriorsToDraw / cols);

  for (let i = 0; i < warriorsToDraw; i++) {
    const r = Math.floor(i / cols);
    const c = i % cols;
    const ox = (c - (cols - 1) / 2) * spacingX;
    const oy = (r - (rows - 1) / 2) * spacingY;
    const phase = sq.walkPhase + i * 0.85 + (elapsed * 0.01);

    if (isMounted) {
      drawMountedWarrior(
        ctx,
        sq.pos.x + ox,
        sq.pos.y + oy,
        dir,
        1.0,
        style,
        phase,
        swingRatio,
        false,
      );
    } else {
      drawFootSoldier(
        ctx,
        sq.pos.x + ox,
        sq.pos.y + oy,
        dir,
        1.05,
        style,
        isArchers ? 'archers' : 'infantry',
        phase,
        swingRatio,
        isShieldWall,
      );
    }
  }
}

function getShortUnitTag(sq: BattleSquad | EnemySquad): string {
  if (sq.side === 'friendly') {
    const f = sq as BattleSquad;
    if (f.type === 'commander') return 'خالد بن الوليد';
    if (f.type === 'infantry') return 'المشاة';
    if (f.type === 'archers') return 'الرماة';
    return 'الفرسان';
  }
  const e = sq as EnemySquad;
  if (e.archetype === 'skirmisher') return 'رماة العدو';
  if (e.archetype === 'cataphract') return 'فرسان العدو';
  if (e.archetype === 'commander_guard') return 'حرس القائد';
  return 'مشاة العدو';
}

const ORDER_TAG_SHORT: Record<BattleSquad['order'], string> = {
  hold: '',
  move: 'تحرك',
  attack: 'اشتباك',
  charge: 'هجوم',
  shield_wall: 'درع',
  flank: 'التفاف',
  regroup: 'اتبعني',
};

function drawSquadOverlay(
  ctx: CanvasRenderingContext2D,
  sq: BattleSquad | EnemySquad,
  isSelected: boolean,
  battleCryActive: boolean,
  isPrep: boolean,
): void {
  const isFriendly = sq.side === 'friendly';
  const alpha = sq.hp <= 0 ? Math.max(0, sq.koTimer / 0.45) : 1;
  if (alpha <= 0) return;

  ctx.save();
  ctx.globalAlpha = alpha;

  // Selection ring (or highlighted prep placement ring)
  if (isFriendly && isSelected && sq.hp > 0) {
    ctx.beginPath();
    ctx.ellipse(sq.pos.x, sq.pos.y + 6, sq.radius + 10, (sq.radius + 10) * 0.72, 0, 0, Math.PI * 2);
    ctx.strokeStyle = '#F4C95D';
    ctx.lineWidth = isPrep ? 3 : 2.5;
    if (isPrep) ctx.setLineDash([6, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // Defensive shield wall arc in front of squad
  if (isFriendly && !isPrep && (sq as BattleSquad).order === 'shield_wall' && sq.hp > 0) {
    ctx.beginPath();
    ctx.arc(sq.pos.x, sq.pos.y, sq.radius + 7, sq.facing - 0.9, sq.facing + 0.9);
    ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    ctx.stroke();
  }

  if (isFriendly && (sq as BattleSquad).type === 'commander' && battleCryActive && sq.hp > 0) {
    ctx.beginPath();
    ctx.arc(sq.pos.x, sq.pos.y, 78, 0, Math.PI * 2);
    ctx.strokeStyle = 'rgba(244, 201, 93, 0.55)';
    ctx.lineWidth = 3;
    ctx.stroke();
  }

  // Cataphract windup lance telegraph lane
  if (!isFriendly) {
    const enemy = sq as EnemySquad;
    if (enemy.aiState === 'windup' && enemy.windupTargetPos) {
      const progress = 1 - enemy.windupTimer / Math.max(0.1, enemy.windupMax);
      ctx.save();
      ctx.beginPath();
      ctx.moveTo(enemy.pos.x, enemy.pos.y);
      ctx.lineTo(enemy.windupTargetPos.x, enemy.windupTargetPos.y);
      ctx.strokeStyle = `rgba(220, 38, 38, ${0.35 + progress * 0.55})`;
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(enemy.windupTargetPos.x, enemy.windupTargetPos.y, 26 * (1 - progress * 0.35), 0, Math.PI * 2);
      ctx.strokeStyle = '#EF4444';
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.restore();
    }
  }

  if (sq.hp > 0) {
    const barW = 52;
    const barH = 5;
    const bx = sq.pos.x - barW / 2;
    const by = sq.pos.y + sq.radius + 8;
    const hpRatio = Math.max(0, Math.min(1, sq.hp / sq.maxHp));

    ctx.fillStyle = 'rgba(20, 17, 14, 0.88)';
    ctx.fillRect(bx - 1, by - 1, barW + 2, barH + 2);
    ctx.fillStyle = isFriendly
      ? (sq as BattleSquad).type === 'commander'
        ? '#F4C95D'
        : '#22C55E'
      : '#EF4444';
    ctx.fillRect(bx, by, barW * hpRatio, barH);

    ctx.font = '700 12px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 3.5;
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.95)';
    const orderSuffix =
      isFriendly && !isPrep && (sq as BattleSquad).type !== 'commander'
        ? ORDER_TAG_SHORT[(sq as BattleSquad).order]
        : '';
    const label = orderSuffix
      ? `${getShortUnitTag(sq)} (${sq.soldiers}) · ${orderSuffix}`
      : `${getShortUnitTag(sq)} (${sq.soldiers})`;
    ctx.strokeText(label, sq.pos.x, by + 18);
    ctx.fillStyle = isFriendly
      ? (sq as BattleSquad).type === 'commander'
        ? '#F4C95D'
        : '#F2E9D8'
      : '#FECACA';
    ctx.fillText(label, sq.pos.x, by + 18);
  }

  ctx.restore();
}

export function renderBattleCanvas(ctx: CanvasRenderingContext2D, state: BattleState): void {
  ctx.save();
  ctx.clearRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);

  if (state.cameraShake > 0.01) {
    const mag = state.cameraShake * state.cameraShake * 14;
    const sx = Math.sin(state.elapsed * 55) * mag;
    const sy = Math.cos(state.elapsed * 48) * mag;
    ctx.translate(sx, sy);
  }

  drawTerrain(ctx, state);

  // Prep deployment boundary & guidance
  if (state.status === 'prep') {
    const boundaryX = WORLD_WIDTH * 0.45;
    ctx.save();
    ctx.fillStyle = 'rgba(28, 110, 82, 0.09)';
    ctx.fillRect(0, 0, boundaryX, WORLD_HEIGHT);

    ctx.setLineDash([10, 8]);
    ctx.strokeStyle = 'rgba(244, 201, 93, 0.65)';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(boundaryX, 20);
    ctx.lineTo(boundaryX, WORLD_HEIGHT - 20);
    ctx.stroke();
    ctx.setLineDash([]);

    ctx.font = '700 15px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.9)';
    const prepText = 'منطقة تجهيز الجيش — انقر على كتيبة ثم انقر هنا لتغيير موضعها';
    ctx.strokeText(prepText, boundaryX * 0.5, 36);
    ctx.fillStyle = '#F4C95D';
    ctx.fillText(prepText, boundaryX * 0.5, 36);
    ctx.restore();
  }

  drawOrderVectors(ctx, state);

  // Draw enemy & friendly formations (with KO topple animation)
  for (const enemy of state.enemySquads) {
    if (enemy.hp <= 0 && enemy.koTimer <= 0) continue;
    ctx.save();
    if (enemy.hp <= 0) {
      ctx.globalAlpha = Math.max(0, enemy.koTimer / 0.4);
      ctx.translate(enemy.pos.x, enemy.pos.y);
      ctx.rotate(0.45);
      ctx.translate(-enemy.pos.x, -enemy.pos.y);
    }
    drawSquadFormation(ctx, enemy, state.elapsed);
    ctx.restore();
    drawSquadOverlay(ctx, enemy, false, false, false);
  }

  for (const sq of state.friendlySquads) {
    if (sq.hp <= 0 && sq.koTimer <= 0) continue;
    ctx.save();
    if (sq.hp <= 0) {
      ctx.globalAlpha = Math.max(0, sq.koTimer / 0.45);
      ctx.translate(sq.pos.x, sq.pos.y);
      ctx.rotate(-0.45);
      ctx.translate(-sq.pos.x, -sq.pos.y);
    }
    drawSquadFormation(ctx, sq, state.elapsed);
    ctx.restore();
    drawSquadOverlay(
      ctx,
      sq,
      state.selectedSquadIds.includes(sq.id),
      state.battleCryActiveTimer > 0,
      state.status === 'prep',
    );
  }

  // Khalid's Golden Sword Cleave Arc Effect
  if (state.khalidSlashArcTimer > 0) {
    const khalid = state.friendlySquads.find((s) => s.id === 'khalid' && s.hp > 0);
    if (khalid) {
      const progress = 1 - state.khalidSlashArcTimer / 0.24;
      ctx.save();
      ctx.globalAlpha = Math.max(0, 1 - progress * 0.85);
      ctx.translate(khalid.pos.x, khalid.pos.y);
      ctx.beginPath();
      ctx.arc(
        0,
        0,
        66 + progress * 16,
        state.khalidSlashAngle - 1.05,
        state.khalidSlashAngle + 1.05,
      );
      ctx.strokeStyle = '#FDE68A';
      ctx.lineWidth = 10 * (1 - progress * 0.5);
      ctx.lineCap = 'round';
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(
        0,
        0,
        54 + progress * 12,
        state.khalidSlashAngle - 0.9,
        state.khalidSlashAngle + 0.9,
      );
      ctx.strokeStyle = '#D4AF37';
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.restore();
    }
  }

  // Draw arrow volleys
  for (const proj of state.projectiles) {
    if (!proj.active) continue;
    const shadowX = proj.start.x + (proj.target.x - proj.start.x) * proj.progress;
    const shadowY = proj.start.y + (proj.target.y - proj.start.y) * proj.progress;
    ctx.fillStyle = 'rgba(0,0,0,0.25)';
    ctx.beginPath();
    ctx.ellipse(shadowX, shadowY, 3, 1.5, 0, 0, Math.PI * 2);
    ctx.fill();

    const dx = proj.target.x - proj.start.x;
    const dy = proj.target.y - proj.start.y;
    const angle = Math.atan2(dy, dx);
    ctx.save();
    ctx.translate(proj.pos.x, proj.pos.y);
    ctx.rotate(angle);
    ctx.strokeStyle = proj.side === 'friendly' ? '#F4C95D' : '#F87171';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-8, 0);
    ctx.lineTo(8, 0);
    ctx.stroke();
    ctx.restore();
  }

  // Draw pooled particles
  for (const p of state.particles) {
    if (!p.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
    ctx.fillStyle = p.color;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // Draw floating tactical callouts
  for (const c of state.callouts) {
    if (!c.active) continue;
    ctx.save();
    ctx.globalAlpha = Math.min(1, (c.life / c.maxLife) * 1.4);
    ctx.font = '800 14px Cairo, sans-serif';
    ctx.textAlign = 'center';
    ctx.lineWidth = 4;
    ctx.strokeStyle = 'rgba(18, 14, 10, 0.92)';
    ctx.strokeText(c.text, c.x, c.y);
    ctx.fillStyle = c.color;
    ctx.fillText(c.text, c.x, c.y);
    ctx.restore();
  }

  ctx.restore();
}
