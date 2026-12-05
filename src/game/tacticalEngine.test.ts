import test from 'node:test';
import assert from 'node:assert/strict';
import { INITIAL_CAMPAIGN_SAVE, TERRITORIES } from './campaignData';
import {
  applyBattleVictory,
  computeFlankMultiplier,
  createBattleState,
  isTerritoryUnlocked,
  issueSquadOrder,
  moveSquadInPrep,
  recruitTroops,
  setDeploymentPreset,
  setKhalidMoveInput,
  setKhalidRiderInput,
  applyKhalidLook,
  startBattleFromPrep,
  stepBattle,
  triggerBattleCry,
  triggerKhalidSlash,
  upgradeEquipment,
} from './tacticalEngine';

test('flank multiplier rewards side and rear attacks over frontal attacks', () => {
  const defenderPos = { x: 500, y: 300 };
  const frontAttacker = { x: 650, y: 300 };
  const sideAttacker = { x: 500, y: 150 };
  const rearAttacker = { x: 350, y: 300 };

  assert.equal(computeFlankMultiplier(frontAttacker, defenderPos, 0).isFlank, false);
  assert.equal(computeFlankMultiplier(frontAttacker, defenderPos, 0).multiplier, 1.0);

  const side = computeFlankMultiplier(sideAttacker, defenderPos, 0);
  assert.equal(side.isFlank, true);
  assert.ok(side.multiplier > 1.2);

  const rear = computeFlankMultiplier(rearAttacker, defenderPos, 0);
  assert.equal(rear.isFlank, true);
  assert.ok(rear.multiplier > side.multiplier);
});

test('campaign recruitment and equipment upgrades deduct spoils and respect caps', () => {
  const initial = structuredClone(INITIAL_CAMPAIGN_SAVE);
  const res1 = recruitTroops(initial, 'infantry');
  assert.equal(res1.success, true);
  assert.equal(res1.save.roster.infantryCount, initial.roster.infantryCount + 12);
  assert.equal(res1.save.spoils, initial.spoils - 90);

  const res2 = recruitTroops(res1.save, 'cavalry');
  assert.equal(res2.success, false);
  assert.equal(res2.save.spoils, res1.save.spoils);

  const richSave = { ...initial, spoils: 500 };
  const upg = upgradeEquipment(richSave, 'weapon');
  assert.equal(upg.success, true);
  assert.equal(upg.save.roster.weaponLevel, 2);
  assert.equal(upg.save.spoils, 500 - 140);
});

test('territory unlock progression unlocks sequential conquests after victory', () => {
  const save = structuredClone(INITIAL_CAMPAIGN_SAVE);
  assert.equal(isTerritoryUnlocked(save, 'yamama'), true);
  assert.equal(isTerritoryUnlocked(save, 'chains'), true);
  assert.equal(isTerritoryUnlocked(save, 'madhar'), false);

  const afterWin = applyBattleVictory(save, {
    victory: true,
    territoryId: 'chains',
    territoryName: 'كاظمة (ذات السلاسل)',
    elapsedSeconds: 42,
    friendlyRemaining: 120,
    friendlyInitial: 153,
    enemyDefeated: 90,
    enemyInitial: 90,
    spoilsEarned: 280,
    rating: 'حاسم',
  });

  assert.equal(afterWin.conqueredIds.includes('chains'), true);
  assert.equal(isTerritoryUnlocked(afterWin, 'madhar'), true);
  assert.equal(isTerritoryUnlocked(afterWin, 'hira'), false);
  assert.equal(afterWin.spoils, INITIAL_CAMPAIGN_SAVE.spoils + 280);
});

test('prep phase lets player adjust army formation before starting battle', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster);
  assert.equal(state.status, 'prep');

  // Enemy stays still during prep
  const enemyStartX = state.enemySquads[0].pos.x;
  stepBattle(state, 0.05);
  assert.equal(state.enemySquads[0].pos.x, enemyStartX);

  setDeploymentPreset(state, 'wedge');
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid')!;
  assert.ok(khalid.pos.x >= 380);

  moveSquadInPrep(state, 'archers', { x: 900, y: 120 }); // clamped to friendly half
  const archers = state.friendlySquads.find((s) => s.id === 'archers')!;
  assert.ok(archers.pos.x <= state.worldWidth * 0.45);

  startBattleFromPrep(state);
  assert.equal(state.status, 'active');
});

test('mounted Khalid moves directly via horse input and cleaves enemies with sword slash', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid')!;
  const startX = khalid.pos.x;

  setKhalidMoveInput(state, 1, 0);
  for (let i = 0; i < 15; i++) {
    stepBattle(state, 0.05);
  }
  assert.ok(khalid.pos.x > startX + 80);

  // Move Khalid within sword range of first enemy and slash
  const enemy = state.enemySquads[0];
  khalid.pos = { x: enemy.pos.x - 50, y: enemy.pos.y };
  const initialEnemyHp = enemy.hp;
  const slashed = triggerKhalidSlash(state);
  assert.equal(slashed, true);
  assert.ok(enemy.hp < initialEnemyHp);
  assert.ok(state.khalidSlashArcTimer > 0);
});

test('battle survives opening seconds without input and responds to player orders', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });

  for (let i = 0; i < 60; i++) {
    stepBattle(state, 0.05);
  }
  assert.equal(state.status, 'active');
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid')!;
  assert.ok(khalid.hp > 0);

  const cav = state.friendlySquads.find((s) => s.id === 'cavalry')!;
  const startX = cav.pos.x;
  issueSquadOrder(state, ['cavalry'], 'move', { x: 600, y: 500 });
  assert.equal(cav.order, 'move');

  const cried = triggerBattleCry(state);
  assert.equal(cried, true);
  assert.ok(state.battleCryCooldown > 0);

  for (let i = 0; i < 20; i++) {
    stepBattle(state, 0.05);
  }
  assert.ok(cav.pos.x > startX);
});

test('enemy skirmisher kites away when friendly cavalry closes distance', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });
  const skirmisher = state.enemySquads.find((e) => e.archetype === 'skirmisher')!;
  const cav = state.friendlySquads.find((s) => s.id === 'cavalry')!;

  cav.pos = { x: skirmisher.pos.x - 80, y: skirmisher.pos.y };
  const initialSkirmisherX = skirmisher.pos.x;
  stepBattle(state, 0.05);
  assert.equal(skirmisher.aiState, 'kite');
  assert.ok(skirmisher.pos.x >= initialSkirmisherX);
});

test('victory and defeat conditions are both cleanly reachable without hidden HP floor', () => {
  const winState = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });
  for (const e of winState.enemySquads) {
    e.hp = 0;
    e.soldiers = 0;
  }
  for (let i = 0; i < 15; i++) {
    stepBattle(winState, 0.05);
  }
  assert.equal(winState.status, 'victory');
  assert.equal(winState.outcome?.victory, true);

  const loseState = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });
  const khalid = loseState.friendlySquads.find((s) => s.id === 'khalid')!;
  khalid.hp = 0;
  khalid.soldiers = 0;
  for (let i = 0; i < 15; i++) {
    stepBattle(loseState, 0.05);
  }
  assert.equal(loseState.status, 'defeat');
  assert.equal(loseState.outcome?.victory, false);
});

test('soldier orders switch cleanly after prep and regroup dynamically follows mounted Khalid', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster);
  // Select only Khalid during prep, then start battle -> combat squads auto-selected for orders
  state.selectedSquadIds = ['khalid'];
  startBattleFromPrep(state);
  assert.equal(state.selectedSquadIds.includes('infantry'), true);
  assert.equal(state.selectedSquadIds.includes('archers'), true);
  assert.equal(state.selectedSquadIds.includes('cavalry'), true);

  // Issue shield_wall, then regroup while Khalid rides forward
  issueSquadOrder(state, ['infantry'], 'shield_wall');
  assert.equal(state.friendlySquads.find((s) => s.id === 'infantry')!.order, 'shield_wall');

  issueSquadOrder(state, ['infantry'], 'regroup');
  const inf = state.friendlySquads.find((s) => s.id === 'infantry')!;
  const infStartX = inf.pos.x;

  setKhalidMoveInput(state, 1, 0);
  for (let i = 0; i < 30; i++) {
    stepBattle(state, 0.05);
  }
  assert.ok(inf.pos.x > infStartX + 20);

  // Issue hold -> stops movement
  issueSquadOrder(state, ['infantry'], 'hold');
  assert.equal(inf.order, 'hold');
});

test('first-person rider controls steer and gallop strictly along Khalid heading', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });
  const khalid = state.friendlySquads.find((s) => s.id === 'khalid')!;
  const startFacing = khalid.facing;
  const startX = khalid.pos.x;
  const startY = khalid.pos.y;

  // Turn right and gallop forward
  setKhalidRiderInput(state, 1, 1);
  for (let i = 0; i < 12; i++) {
    stepBattle(state, 0.05);
  }
  assert.ok(khalid.facing > startFacing + 0.5);
  assert.ok(khalid.pos.x > startX);
  assert.ok(khalid.pos.y > startY);

  const facingBeforeLook = khalid.facing;
  applyKhalidLook(state, -0.4);
  assert.ok(Math.abs(khalid.facing - (facingBeforeLook - 0.4)) < 1e-6);
});

test('squad clashes and successful archer volleys emit typed 3D particle effects', () => {
  const state = createBattleState(TERRITORIES[0], INITIAL_CAMPAIGN_SAVE.roster, { startActive: true });
  const inf = state.friendlySquads.find((s) => s.id === 'infantry')!;
  const archers = state.friendlySquads.find((s) => s.id === 'archers')!;
  const enemy = state.enemySquads[0];

  // Trigger melee clash between infantry and enemy
  inf.pos = { x: enemy.pos.x - 36, y: enemy.pos.y };
  inf.order = 'charge';
  inf.attackCooldown = 0;
  stepBattle(state, 0.05);
  assert.ok(state.particles.some((p) => p.active && p.kind === 'clash'));

  // Clear particles and position archers within range of stationary enemy
  for (const p of state.particles) p.active = false;
  archers.pos = { x: enemy.pos.x - 120, y: enemy.pos.y };
  archers.attackCooldown = 0;
  enemy.speed = 0;
  for (let i = 0; i < 20; i++) {
    stepBattle(state, 0.05);
  }
  assert.ok(state.particles.some((p) => p.active && p.kind === 'arrow_hit'));
});

