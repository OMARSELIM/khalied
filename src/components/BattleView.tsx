import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Crosshair,
  Eye,
  Flag,
  Flame,
  Pause,
  Play,
  RotateCcw,
  Shield,
  ShieldCheck,
  Swords,
  TrendingDown,
  Users,
  Volume2,
  VolumeX,
  X,
  type LucideIcon,
} from 'lucide-react';
import { RECRUIT_OPTIONS } from '../game/campaignData';
import { audioEngine } from '../game/audio';
import {
  BattleScene3D,
  type CameraPerspective,
  type CompassBlip,
} from '../game/battleScene3D';
import {
  applyKhalidLook,
  createBattleState,
  issueSquadOrder,
  selectSquads,
  setDeploymentPreset,
  setKhalidRiderInput,
  startBattleFromPrep,
  stepBattle,
  triggerBattleCry,
  triggerKhalidSlash,
} from '../game/tacticalEngine';
import type {
  ArmyRoster,
  BattleChronicleStage,
  BattleOutcomeStats,
  BattleState,
  DeploymentPreset,
  OrderType,
  Territory,
} from '../game/types';

interface BattleViewProps {
  territory: Territory;
  roster: ArmyRoster;
  spoils: number;
  isPaused: boolean;
  onPauseToggle: (paused: boolean) => void;
  onRecruitInPrep: (unitType: 'infantry' | 'archers' | 'cavalry') => void;
  onOutcome: (outcome: BattleOutcomeStats) => void;
  onOrganizeAfterBattle: () => void;
  onExitToMap: () => void;
  onBackToTitle: () => void;
  onRestartRequested: () => void;
  hasNextTerritory: boolean;
  onAdvanceNextTerritory: () => void;
}

interface HudSnapshot {
  elapsed: number;
  status: BattleState['status'];
  deploymentPreset: DeploymentPreset;
  friendlySoldiers: number;
  friendlyMaxSoldiers: number;
  friendlyMorale: number;
  enemySoldiers: number;
  enemyMaxSoldiers: number;
  enemyMorale: number;
  battleCryCooldown: number;
  battleCryActiveTimer: number;
  khalidSlashCooldown: number;
  khalidAlive: boolean;
  selectedSquadIds: string[];
  squads: {
    id: string;
    name: string;
    soldiers: number;
    maxSoldiers: number;
    hpRatio: number;
    morale: number;
    order: OrderType;
    alive: boolean;
  }[];
  compassBlips: CompassBlip[];
  latestCallout: string | null;
  outcome: BattleOutcomeStats | null;
}

type MoraleMilestoneId = 'cry' | 'shaken' | 'enemy_rout';

interface ActiveNarrationCard {
  kind: 'history' | 'morale';
  stage?: BattleChronicleStage;
  moraleId?: MoraleMilestoneId;
  title: string;
  text: string;
}

interface MoraleVisual {
  label: string;
  shortLabel: string;
  Icon: LucideIcon;
  textColor: string;
  barColor: string;
  badgeBg: string;
  badgeBorder: string;
}

function getMoraleVisual(
  morale: number,
  side: 'friendly' | 'enemy',
  boosted = false,
): MoraleVisual {
  if (side === 'friendly') {
    if (boosted && morale > 0) {
      return {
        label: 'حماس الصيحة',
        shortLabel: 'متقدة',
        Icon: Flame,
        textColor: 'text-[#F4C95D]',
        barColor: 'bg-[#F4C95D]',
        badgeBg: 'bg-[#2C2213]',
        badgeBorder: 'border-[#C99738]',
      };
    }
    if (morale >= 85) {
      return {
        label: 'معنويات عالية',
        shortLabel: 'عالية',
        Icon: Flame,
        textColor: 'text-[#6EE7B7]',
        barColor: 'bg-[#10B981]',
        badgeBg: 'bg-[#143025]',
        badgeBorder: 'border-[#1F6F54]',
      };
    }
    if (morale >= 60) {
      return {
        label: 'صفوف ثابتة',
        shortLabel: 'ثابتة',
        Icon: ShieldCheck,
        textColor: 'text-[#A7F3D0]',
        barColor: 'bg-[#1F6F54]',
        badgeBg: 'bg-[#16261F]',
        badgeBorder: 'border-[#2B5946]',
      };
    }
    if (morale >= 35) {
      return {
        label: 'تزعزع الصفوف',
        shortLabel: 'متزعزعة',
        Icon: AlertTriangle,
        textColor: 'text-[#FBBF24]',
        barColor: 'bg-[#D97706]',
        badgeBg: 'bg-[#2E2110]',
        badgeBorder: 'border-[#B45309]',
      };
    }
    return {
      label: 'معنويات منهارة',
      shortLabel: 'منهارة',
      Icon: TrendingDown,
      textColor: 'text-[#FCA5A5]',
      barColor: 'bg-[#DC2626]',
      badgeBg: 'bg-[#361515]',
      badgeBorder: 'border-[#991B1B]',
    };
  }

  if (morale >= 80) {
    return {
      label: 'صفوف متماسكة',
      shortLabel: 'متماسك',
      Icon: Swords,
      textColor: 'text-[#FCA5A5]',
      barColor: 'bg-[#B91C1C]',
      badgeBg: 'bg-[#321515]',
      badgeBorder: 'border-[#7F1D1D]',
    };
  }
  if (morale >= 55) {
    return {
      label: 'مشتبك بثبات',
      shortLabel: 'مشتبك',
      Icon: Shield,
      textColor: 'text-[#FDBA74]',
      barColor: 'bg-[#9E2A2B]',
      badgeBg: 'bg-[#2B1A14]',
      badgeBorder: 'border-[#7C2D12]',
    };
  }
  if (morale >= 30) {
    return {
      label: 'ارتباك وتزعزع',
      shortLabel: 'مضطرب',
      Icon: AlertTriangle,
      textColor: 'text-[#FBBF24]',
      barColor: 'bg-[#D97706]',
      badgeBg: 'bg-[#2E2110]',
      badgeBorder: 'border-[#B45309]',
    };
  }
  return {
    label: 'تصدّع وانهيار',
    shortLabel: 'منهار',
    Icon: TrendingDown,
    textColor: 'text-[#D6C7AA]',
    barColor: 'bg-[#6B7280]',
    badgeBg: 'bg-[#231D17]',
    badgeBorder: 'border-[#574B3E]',
  };
}

const MORALE_CHRONICLE_NOTES: Record<MoraleMilestoneId, { title: string; text: string }> = {
  cry: {
    title: 'صيحة القائد ترفع المعنويات',
    text: 'تكبير خالد بن الوليد في قلب الصفوف يجدد بأس المقاتلين ويرد إلى الكتائب ثباتها في الميدان.',
  },
  shaken: {
    title: 'تزعزع في معنويات الجيش',
    text: 'اشتداد القتال يضغط على الكتائب؛ أطلق صيحة القائد أو اجمع الصفوف بأمر اتبعني لاستعادة الثبات.',
  },
  enemy_rout: {
    title: 'تصدّع معنويات العدو',
    text: 'تراجعت معنويات خصومك تحت وقع الالتفاف والاشتباك، وهي لحظة الحسم بالهجوم الشامل.',
  },
};

const CHRONICLE_STAGE_LABELS: Record<BattleChronicleStage, string> = {
  prep: '١ · التمهيد والاستعداد',
  start: '٢ · بداية الاشتباك',
  mid: '٣ · نقطة التحول',
  climax: '٤ · لحظة الحسم',
};

const ORDER_LABELS: Record<OrderType, string> = {
  hold: 'ثبات',
  move: 'تحرك',
  attack: 'اشتباك',
  charge: 'هجوم شامل',
  shield_wall: 'تثبيت الدرع',
  flank: 'التفاف',
  regroup: 'اتبع القائد',
};

function buildHudSnapshot(state: BattleState, scene3d: BattleScene3D | null): HudSnapshot {
  const friendlySoldiers = state.friendlySquads.reduce((s, q) => s + q.soldiers, 0);
  const friendlyMaxSoldiers = state.friendlySquads.reduce((s, q) => s + q.maxSoldiers, 0);
  const livingFriendly = state.friendlySquads.filter((q) => q.hp > 0);
  const friendlyMorale =
    livingFriendly.length > 0
      ? Math.round(livingFriendly.reduce((s, q) => s + q.morale, 0) / livingFriendly.length)
      : 0;

  const enemySoldiers = state.enemySquads.reduce((s, q) => s + q.soldiers, 0);
  const enemyMaxSoldiers = state.enemySquads.reduce((s, q) => s + q.maxSoldiers, 0);
  const livingEnemies = state.enemySquads.filter((q) => q.hp > 0);
  const enemyMorale =
    livingEnemies.length > 0
      ? Math.round(livingEnemies.reduce((s, q) => s + q.morale, 0) / livingEnemies.length)
      : 0;

  const khalidAlive = state.friendlySquads.some((q) => q.id === 'khalid' && q.hp > 0);

  let latestCallout: string | null = null;
  let bestLife = -1;
  for (const c of state.callouts) {
    if (c.active && c.life > bestLife) {
      bestLife = c.life;
      latestCallout = c.text;
    }
  }

  return {
    elapsed: Math.floor(state.elapsed),
    status: state.status,
    deploymentPreset: state.deploymentPreset,
    friendlySoldiers,
    friendlyMaxSoldiers,
    friendlyMorale,
    enemySoldiers,
    enemyMaxSoldiers,
    enemyMorale,
    battleCryCooldown: state.battleCryCooldown,
    battleCryActiveTimer: state.battleCryActiveTimer,
    khalidSlashCooldown: state.khalidSlashCooldown,
    khalidAlive,
    selectedSquadIds: [...state.selectedSquadIds],
    squads: state.friendlySquads.map((q) => ({
      id: q.id,
      name: q.name,
      soldiers: q.soldiers,
      maxSoldiers: q.maxSoldiers,
      hpRatio: q.maxHp > 0 ? q.hp / q.maxHp : 0,
      morale: Math.round(q.morale),
      order: q.order,
      alive: q.hp > 0,
    })),
    compassBlips: scene3d ? scene3d.getCompassBlips(state) : [],
    latestCallout,
    outcome: state.outcome,
  };
}

export function BattleView({
  territory,
  roster,
  spoils,
  isPaused,
  onPauseToggle,
  onRecruitInPrep,
  onOutcome,
  onOrganizeAfterBattle,
  onExitToMap,
  onBackToTitle,
  onRestartRequested,
  hasNextTerritory,
  onAdvanceNextTerritory,
}: BattleViewProps) {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const scene3dRef = useRef<BattleScene3D | null>(null);
  const requestRenderRef = useRef<() => void>(() => {});
  const startActiveLoopRef = useRef<() => void>(() => {});

  const stateRef = useRef<BattleState>(createBattleState(territory, roster));
  const pausedRef = useRef(isPaused);
  const keysHeldRef = useRef<Set<string>>(new Set());
  const outcomeReportedRef = useRef(false);
  const onOutcomeRef = useRef(onOutcome);
  const onPauseToggleRef = useRef(onPauseToggle);
  const dragLookRef = useRef<{ active: boolean; lastX: number; lastY: number; movedDist: number }>({
    active: false,
    lastX: 0,
    lastY: 0,
    movedDist: 0,
  });

  const [hud, setHud] = useState<HudSnapshot>(() => buildHudSnapshot(stateRef.current, null));
  const [muted, setMuted] = useState(() => audioEngine.isMuted());
  const [narrationOn, setNarrationOn] = useState(() => audioEngine.isNarrationEnabled());
  const [readingSummary, setReadingSummary] = useState(false);
  const [activeChronicle, setActiveChronicle] = useState<ActiveNarrationCard | null>(null);
  const [perspective, setPerspective] = useState<CameraPerspective>('first_person');
  const [dockCollapsed, setDockCollapsed] = useState(false);

  const triggeredStagesRef = useRef<Set<BattleChronicleStage>>(new Set());
  const triggeredMoraleEventsRef = useRef<Set<MoraleMilestoneId>>(new Set());
  const activeChronicleRef = useRef<ActiveNarrationCard | null>(null);
  const lastChronicleAtRef = useRef<number>(0);
  const chronicleHideTimerRef = useRef<number>(0);
  const triggerChronicleRef = useRef<
    (stage: BattleChronicleStage, options?: { forceReplay?: boolean }) => void
  >(() => {});
  const triggerMoraleNoteRef = useRef<(id: MoraleMilestoneId) => void>(() => {});

  useEffect(() => {
    activeChronicleRef.current = activeChronicle;
  }, [activeChronicle]);

  triggerChronicleRef.current = (
    stage: BattleChronicleStage,
    options?: { forceReplay?: boolean },
  ) => {
    const item = territory.chronicles?.find((c) => c.stage === stage);
    if (!item) return;
    if (!options?.forceReplay && triggeredStagesRef.current.has(stage)) return;

    triggeredStagesRef.current.add(stage);
    lastChronicleAtRef.current = performance.now();
    const card: ActiveNarrationCard = {
      kind: 'history',
      stage: item.stage,
      title: item.title,
      text: item.text,
    };
    activeChronicleRef.current = card;
    setActiveChronicle(card);

    window.clearTimeout(chronicleHideTimerRef.current);
    chronicleHideTimerRef.current = window.setTimeout(() => {
      setActiveChronicle((cur) =>
        cur?.kind === 'history' && cur.stage === item.stage ? null : cur,
      );
    }, 13000);

    if (audioEngine.isNarrationEnabled() && !audioEngine.isMuted()) {
      audioEngine.speakHistoricalFact(item.text);
    }
  };

  triggerMoraleNoteRef.current = (id: MoraleMilestoneId) => {
    if (triggeredMoraleEventsRef.current.has(id)) return;
    if (stateRef.current.status !== 'active' || stateRef.current.outcome) return;
    const sinceLastMs = performance.now() - lastChronicleAtRef.current;
    // Never interrupt an active historical chronicle card or ongoing speech
    if (activeChronicleRef.current?.kind === 'history' && sinceLastMs < 11000) return;
    if (audioEngine.isSpeaking()) return;

    triggeredMoraleEventsRef.current.add(id);
    lastChronicleAtRef.current = performance.now();
    const note = MORALE_CHRONICLE_NOTES[id];
    const card: ActiveNarrationCard = {
      kind: 'morale',
      moraleId: id,
      title: note.title,
      text: note.text,
    };
    activeChronicleRef.current = card;
    setActiveChronicle(card);

    window.clearTimeout(chronicleHideTimerRef.current);
    chronicleHideTimerRef.current = window.setTimeout(() => {
      setActiveChronicle((cur) => (cur?.kind === 'morale' && cur.moraleId === id ? null : cur));
    }, 9000);

    if (audioEngine.isNarrationEnabled() && !audioEngine.isMuted()) {
      audioEngine.speakHistoricalFact(note.text);
    }
  };

  useEffect(() => {
    pausedRef.current = isPaused;
    if (isPaused) {
      audioEngine.pauseNarration();
    } else {
      audioEngine.resumeNarration();
    }
    if (!isPaused && stateRef.current.status === 'active') {
      startActiveLoopRef.current();
    } else {
      requestRenderRef.current();
    }
  }, [isPaused]);

  useEffect(() => {
    onOutcomeRef.current = onOutcome;
  }, [onOutcome]);

  useEffect(() => {
    onPauseToggleRef.current = onPauseToggle;
  }, [onPauseToggle]);

  // Initialize Three.js Scene per territory mount with clean GPU disposal & software-WebGL pacing
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const initial = createBattleState(territory, roster);
    stateRef.current = initial;
    outcomeReportedRef.current = false;
    keysHeldRef.current.clear();
    triggeredStagesRef.current.clear();
    triggeredMoraleEventsRef.current.clear();
    lastChronicleAtRef.current = 0;

    const scene3d = new BattleScene3D(container, initial);
    scene3dRef.current = scene3d;
    setPerspective(scene3d.getPerspective());
    setHud(buildHudSnapshot(initial, scene3d));
    triggerChronicleRef.current('prep');

    const isSoftware = scene3d.isSoftwareMode();
    let frameId = 0;
    let pollTimeoutId = 0;
    let disposed = false;
    let renderBusy = false;
    let renderDirty = false;
    let activeLoopRunning = false;
    let lastTime = performance.now();
    let hudSyncAccum = 0;

    const cancelAllFrames = () => {
      window.cancelAnimationFrame(frameId);
      window.clearTimeout(frameId);
      window.clearTimeout(pollTimeoutId);
      activeLoopRunning = false;
    };

    const afterDraw = (cb: () => void) => {
      if (disposed) return;
      const gl = scene3d.getGlContext();
      if (!gl || typeof gl.fenceSync !== 'function') {
        frameId = window.setTimeout(cb, 80);
        return;
      }
      const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
      gl.flush();
      const poll = () => {
        if (disposed) {
          if (sync) gl.deleteSync(sync);
          return;
        }
        const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
        if (status === gl.UNSIGNALED) {
          pollTimeoutId = window.setTimeout(poll, 5);
        } else {
          if (sync) gl.deleteSync(sync);
          frameId = window.setTimeout(cb, 80);
        }
      };
      pollTimeoutId = window.setTimeout(poll, 5);
    };

    const requestRender = () => {
      if (disposed) return;
      if (renderBusy) {
        renderDirty = true;
        return;
      }
      renderBusy = true;
      frameId = window.requestAnimationFrame(() => {
        if (disposed) return;
        renderDirty = false;
        scene3d.syncState(stateRef.current, 0.016);
        scene3d.render();
        const done = () => {
          renderBusy = false;
          if (renderDirty && !disposed && stateRef.current.status !== 'active') {
            requestRender();
          }
        };
        if (isSoftware) afterDraw(done);
        else done();
      });
    };

    const activeTick = () => {
      if (disposed) return;
      const sim = stateRef.current;
      if (pausedRef.current || sim.outcome || sim.status === 'prep') {
        activeLoopRunning = false;
        requestRender();
        return;
      }

      const now = performance.now();
      const elapsedSec = Math.min(Math.max((now - lastTime) / 1000, 0.008), 0.15);
      lastTime = now;

      // Sub-step simulation so software WebGL paced frames stay at real-time speed
      let remaining = elapsedSec;
      while (remaining > 0.0001) {
        const step = Math.min(remaining, 0.05);
        stepBattle(sim, step);
        remaining -= step;
      }

      if (sim.audioEvents.length > 0) {
        audioEngine.playEvents(sim.audioEvents);
        sim.audioEvents.length = 0;
      }

      scene3d.syncState(sim, elapsedSec);
      scene3d.render();

      if (sim.outcome && !outcomeReportedRef.current) {
        outcomeReportedRef.current = true;
        keysHeldRef.current.clear();
        setKhalidRiderInput(sim, 0, 0);
        audioEngine.stopNarration();
        setActiveChronicle(null);
        onOutcomeRef.current(sim.outcome);
        setHud(buildHudSnapshot(sim, scene3d));
        activeLoopRunning = false;
        return;
      }

      hudSyncAccum += elapsedSec;
      if (hudSyncAccum >= 0.16) {
        hudSyncAccum = 0;
        const snap = buildHudSnapshot(sim, scene3d);
        setHud(snap);

        if (sim.status === 'active' && !pausedRef.current) {
          const enemyRatio =
            snap.enemyMaxSoldiers > 0 ? snap.enemySoldiers / snap.enemyMaxSoldiers : 1;
          const sinceLastMs = performance.now() - lastChronicleAtRef.current;

          if (
            !triggeredStagesRef.current.has('mid') &&
            (enemyRatio <= 0.72 || sim.elapsed >= 15) &&
            sinceLastMs >= 8500
          ) {
            triggerChronicleRef.current('mid');
          } else if (
            triggeredStagesRef.current.has('mid') &&
            !triggeredStagesRef.current.has('climax') &&
            (enemyRatio <= 0.36 || sim.elapsed >= 32) &&
            sinceLastMs >= 9500
          ) {
            triggerChronicleRef.current('climax');
          } else if (
            snap.friendlyMorale > 0 &&
            snap.friendlyMorale <= 45 &&
            sinceLastMs >= 11000
          ) {
            triggerMoraleNoteRef.current('shaken');
          } else if (
            snap.enemyMorale > 0 &&
            snap.enemyMorale <= 35 &&
            sinceLastMs >= 11000
          ) {
            triggerMoraleNoteRef.current('enemy_rout');
          }
        }
      }

      if (isSoftware) {
        afterDraw(activeTick);
      } else {
        frameId = window.requestAnimationFrame(activeTick);
      }
    };

    const startActiveLoop = () => {
      if (disposed || activeLoopRunning) return;
      if (pausedRef.current || stateRef.current.status === 'prep' || stateRef.current.outcome) {
        requestRender();
        return;
      }
      activeLoopRunning = true;
      lastTime = performance.now();
      if (isSoftware) {
        afterDraw(activeTick);
      } else {
        frameId = window.requestAnimationFrame(activeTick);
      }
    };

    requestRenderRef.current = requestRender;
    startActiveLoopRef.current = startActiveLoop;

    const handleResize = () => {
      if (!container || disposed) return;
      scene3d.resize(container.clientWidth, container.clientHeight);
      if (stateRef.current.status === 'prep' || pausedRef.current) {
        requestRender();
      }
    };
    window.addEventListener('resize', handleResize);

    // Initial on-demand paint for 'prep' phase
    requestRender();

    return () => {
      disposed = true;
      window.removeEventListener('resize', handleResize);
      window.clearTimeout(chronicleHideTimerRef.current);
      audioEngine.stopNarration();
      cancelAllFrames();
      scene3d.dispose();
      scene3dRef.current = null;
    };
  }, [territory]);

  // Sync reinforcement counts during 'prep' when recruiting troops on the field
  useEffect(() => {
    const s = stateRef.current;
    if (s.status !== 'prep') return;
    const inf = s.friendlySquads.find((q) => q.id === 'infantry');
    const arc = s.friendlySquads.find((q) => q.id === 'archers');
    const cav = s.friendlySquads.find((q) => q.id === 'cavalry');
    const aBonus = (roster.armorLevel - 1) * 1.6;
    if (inf && inf.maxSoldiers !== roster.infantryCount) {
      const hpPer = 22 + aBonus * 3;
      inf.soldiers = roster.infantryCount;
      inf.maxSoldiers = roster.infantryCount;
      inf.hp = roster.infantryCount * hpPer;
      inf.maxHp = roster.infantryCount * hpPer;
    }
    if (arc && arc.maxSoldiers !== roster.archersCount) {
      const hpPer = 15 + aBonus * 2;
      arc.soldiers = roster.archersCount;
      arc.maxSoldiers = roster.archersCount;
      arc.hp = roster.archersCount * hpPer;
      arc.maxHp = roster.archersCount * hpPer;
    }
    if (cav && cav.maxSoldiers !== roster.cavalryCount) {
      const hpPer = 26 + aBonus * 3;
      cav.soldiers = roster.cavalryCount;
      cav.maxSoldiers = roster.cavalryCount;
      cav.hp = roster.cavalryCount * hpPer;
      cav.maxHp = roster.cavalryCount * hpPer;
    }
    setHud(buildHudSnapshot(s, scene3dRef.current));
    requestRenderRef.current();
  }, [roster]);

  const syncKhalidRiderFromKeys = () => {
    const keys = keysHeldRef.current;
    let forward = 0;
    let turn = 0;
    if (keys.has('w') || keys.has('arrowup')) forward += 1;
    if (keys.has('s') || keys.has('arrowdown')) forward -= 1;
    if (keys.has('a') || keys.has('arrowleft')) turn -= 1;
    if (keys.has('d') || keys.has('arrowright')) turn += 1;
    setKhalidRiderInput(stateRef.current, forward, turn);
  };

  const toggleCameraPerspective = () => {
    const sc = scene3dRef.current;
    if (!sc) return;
    const next: CameraPerspective =
      sc.getPerspective() === 'first_person' ? 'shoulder' : 'first_person';
    sc.setPerspective(next);
    setPerspective(next);
    requestRenderRef.current();
  };

  // Unified Keyboard Input (WASD/Arrows ride Khalid, Space slashes, 1-4 squads, Q/E/R/T/X/F orders, V camera, H dock)
  useEffect(() => {
    const clearKeys = () => {
      keysHeldRef.current.clear();
      setKhalidRiderInput(stateRef.current, 0, 0);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();

      if (key === 'escape' || key === 'p') {
        if (stateRef.current.status === 'active' || stateRef.current.status === 'prep') {
          e.preventDefault();
          clearKeys();
          onPauseToggleRef.current(!pausedRef.current);
        }
        return;
      }

      if (key === 'm') {
        setMuted(audioEngine.toggleMute());
        return;
      }

      if (key === 'n') {
        const next = audioEngine.toggleNarration();
        setNarrationOn(next);
        if (next) {
          const fallbackStage: BattleChronicleStage =
            stateRef.current.status === 'prep'
              ? 'prep'
              : triggeredStagesRef.current.has('climax')
                ? 'climax'
                : triggeredStagesRef.current.has('mid')
                  ? 'mid'
                  : 'start';
          triggerChronicleRef.current(fallbackStage, { forceReplay: true });
        }
        return;
      }

      if (key === 'v') {
        toggleCameraPerspective();
        return;
      }

      if (key === 'h') {
        setDockCollapsed((prev) => !prev);
        return;
      }

      if (pausedRef.current) return;
      const s = stateRef.current;

      if (s.status === 'prep') {
        if (key === 'enter' || key === ' ') {
          e.preventDefault();
          startBattleFromPrep(s);
          setHud(buildHudSnapshot(s, scene3dRef.current));
          triggerChronicleRef.current('start');
          startActiveLoopRef.current();
        } else if (key === 'a' || key === 'arrowleft') {
          e.preventDefault();
          applyKhalidLook(s, -0.08);
          requestRenderRef.current();
        } else if (key === 'd' || key === 'arrowright') {
          e.preventDefault();
          applyKhalidLook(s, 0.08);
          requestRenderRef.current();
        }
        return;
      }

      if (s.status !== 'active') return;

      if (
        key === 'w' ||
        key === 'a' ||
        key === 's' ||
        key === 'd' ||
        key === 'arrowup' ||
        key === 'arrowdown' ||
        key === 'arrowleft' ||
        key === 'arrowright'
      ) {
        e.preventDefault();
        keysHeldRef.current.add(key);
        syncKhalidRiderFromKeys();
        return;
      }

      if (key === ' ') {
        e.preventDefault();
        if (!e.repeat) {
          triggerKhalidSlash(s);
          setHud(buildHudSnapshot(s, scene3dRef.current));
        }
        return;
      }

      if (key === '1') {
        selectSquads(s, ['infantry']);
      } else if (key === '2') {
        selectSquads(s, ['archers']);
      } else if (key === '3') {
        selectSquads(s, ['cavalry']);
      } else if (key === '4') {
        selectSquads(s, ['infantry', 'archers', 'cavalry']);
      } else if (key === 'q') {
        issueSquadOrder(s, s.selectedSquadIds, 'charge');
      } else if (key === 'e') {
        issueSquadOrder(s, s.selectedSquadIds, 'shield_wall');
      } else if (key === 'r') {
        issueSquadOrder(s, s.selectedSquadIds, 'flank');
      } else if (key === 't') {
        issueSquadOrder(s, s.selectedSquadIds, 'regroup');
      } else if (key === 'x') {
        issueSquadOrder(s, s.selectedSquadIds, 'hold');
      } else if (key === 'f') {
        const hadCooldown = s.battleCryCooldown > 0;
        triggerBattleCry(s);
        if (!hadCooldown && s.battleCryActiveTimer > 0) {
          triggerMoraleNoteRef.current('cry');
        }
      } else {
        return;
      }
      setHud(buildHudSnapshot(s, scene3dRef.current));
    };

    const onKeyUp = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (keysHeldRef.current.has(key)) {
        keysHeldRef.current.delete(key);
        syncKhalidRiderFromKeys();
      }
    };

    const onVisibilityChange = () => {
      if (document.hidden) clearKeys();
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', clearKeys);
    document.addEventListener('visibilitychange', onVisibilityChange);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', clearKeys);
      document.removeEventListener('visibilitychange', onVisibilityChange);
    };
  }, []);

  // Mouse Drag to Look Around + Quick Click to Swing Khalid's Sword
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (pausedRef.current) return;
    dragLookRef.current = {
      active: true,
      lastX: e.clientX,
      lastY: e.clientY,
      movedDist: 0,
    };
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragLookRef.current.active || pausedRef.current) return;
    const dx = e.clientX - dragLookRef.current.lastX;
    const dy = e.clientY - dragLookRef.current.lastY;
    dragLookRef.current.lastX = e.clientX;
    dragLookRef.current.lastY = e.clientY;
    dragLookRef.current.movedDist += Math.hypot(dx, dy);

    applyKhalidLook(stateRef.current, dx * 0.0052);
    scene3dRef.current?.adjustPitch(-dy * 0.0038);
    if (stateRef.current.status === 'prep') {
      requestRenderRef.current();
    }
  };

  const handleCanvasPointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragLookRef.current.active) return;
    const moved = dragLookRef.current.movedDist;
    dragLookRef.current.active = false;
    if (e.button === 0 && moved < 6 && stateRef.current.status === 'active' && !pausedRef.current) {
      triggerKhalidSlash(stateRef.current);
      setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
    }
  };

  const handleSelectSquad = (id: string) => {
    selectSquads(stateRef.current, [id]);
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
  };

  const handleSelectAllCombatSquads = () => {
    selectSquads(stateRef.current, ['infantry', 'archers', 'cavalry']);
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
  };

  const handleOrder = (order: OrderType) => {
    issueSquadOrder(stateRef.current, stateRef.current.selectedSquadIds, order);
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
  };

  const handleBattleCry = () => {
    const hadCooldown = stateRef.current.battleCryCooldown > 0;
    triggerBattleCry(stateRef.current);
    if (!hadCooldown && stateRef.current.battleCryActiveTimer > 0) {
      triggerMoraleNoteRef.current('cry');
    }
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
  };

  const handleKhalidSlash = () => {
    triggerKhalidSlash(stateRef.current);
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
  };

  const handlePreset = (preset: DeploymentPreset) => {
    setDeploymentPreset(stateRef.current, preset);
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
    requestRenderRef.current();
  };

  const handleToggleNarration = () => {
    const next = audioEngine.toggleNarration();
    setNarrationOn(next);
    if (next) {
      const stageToSpeak: BattleChronicleStage =
        (activeChronicle?.kind === 'history' ? activeChronicle.stage : undefined) ??
        (stateRef.current.status === 'prep'
          ? 'prep'
          : triggeredStagesRef.current.has('climax')
            ? 'climax'
            : triggeredStagesRef.current.has('mid')
              ? 'mid'
              : 'start');
      triggerChronicleRef.current(stageToSpeak, { forceReplay: true });
    }
  };

  const handleToggleSummaryNarration = () => {
    if (readingSummary) {
      audioEngine.stopNarration();
      setReadingSummary(false);
      return;
    }
    if (audioEngine.isMuted()) {
      audioEngine.setMuted(false);
      setMuted(false);
    }
    if (!audioEngine.isNarrationEnabled()) {
      audioEngine.setNarrationEnabled(true);
      setNarrationOn(true);
    }
    const timelineText = (territory.chronicles ?? [])
      .map((item) => `${item.title}. ${item.text}`)
      .join(' ');
    const fullText = `${territory.battleTitle}. ${territory.historicalNote} ${timelineText}`.trim();
    audioEngine.speakHistoricalFact(fullText, {
      onStart: () => setReadingSummary(true),
      onEnd: () => setReadingSummary(false),
    });
  };

  const handleStartBattle = () => {
    startBattleFromPrep(stateRef.current);
    setHud(buildHudSnapshot(stateRef.current, scene3dRef.current));
    triggerChronicleRef.current('start');
    startActiveLoopRef.current();
  };

  const handleRestartBattle = () => {
    const fresh = createBattleState(territory, roster);
    stateRef.current = fresh;
    outcomeReportedRef.current = false;
    keysHeldRef.current.clear();
    triggeredStagesRef.current.clear();
    triggeredMoraleEventsRef.current.clear();
    lastChronicleAtRef.current = 0;
    setReadingSummary(false);
    audioEngine.stopNarration();
    onPauseToggle(false);
    setHud(buildHudSnapshot(fresh, scene3dRef.current));
    triggerChronicleRef.current('prep');
    requestRenderRef.current();
    onRestartRequested();
  };

  const friendlyPct =
    hud.friendlyMaxSoldiers > 0
      ? Math.round((hud.friendlySoldiers / hud.friendlyMaxSoldiers) * 100)
      : 0;
  const enemyPct =
    hud.enemyMaxSoldiers > 0
      ? Math.round((hud.enemySoldiers / hud.enemyMaxSoldiers) * 100)
      : 0;

  const isPrep = hud.status === 'prep';
  const isBattleCryBoosted = hud.battleCryActiveTimer > 0;
  const friendlyMoraleMeta = getMoraleVisual(hud.friendlyMorale, 'friendly', isBattleCryBoosted);
  const enemyMoraleMeta = getMoraleVisual(hud.enemyMorale, 'enemy');
  const FriendlyMoraleIcon = friendlyMoraleMeta.Icon;
  const EnemyMoraleIcon = enemyMoraleMeta.Icon;

  const combatSquads = hud.squads.filter((q) => q.id !== 'khalid');
  const khalidSquad = hud.squads.find((q) => q.id === 'khalid');
  const selectedCombatSquads = combatSquads.filter(
    (q) => q.alive && hud.selectedSquadIds.includes(q.id),
  );
  const sharedActiveOrder: OrderType | null =
    selectedCombatSquads.length > 0 &&
    selectedCombatSquads.every((q) => q.order === selectedCombatSquads[0].order)
      ? selectedCombatSquads[0].order
      : null;

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#14110E] text-[#F2E9D8] select-none">
      {/* Isolated Full-Viewport Three.js Mount Container (zero React children inside) */}
      <div
        ref={mountRef}
        onPointerDown={handleCanvasPointerDown}
        onPointerMove={handleCanvasPointerMove}
        onPointerUp={handleCanvasPointerUp}
        onPointerLeave={handleCanvasPointerUp}
        onContextMenu={(e) => e.preventDefault()}
        className="absolute inset-0 cursor-crosshair"
      />

      {/* Top Perimeter HUD Bar (solid dark bronze surface, zero backdrop-blur over WebGL) */}
      <header className="pointer-events-auto relative z-20 flex flex-wrap items-center justify-between gap-4 border-b border-[#3A2E21] bg-[#1A1510]/95 px-4 py-2">
        <div className="flex min-w-[220px] flex-1 items-center gap-3">
          <div className="flex-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span className="font-bold text-[#6EE7B7]">
                جيش خالد ({hud.friendlySoldiers})
              </span>
              <div className="flex items-center gap-1.5 tabular-nums">
                {isPrep && (
                  <span className="hidden sm:inline text-[11px] text-[#A8987C]">
                    الغنائم: {spoils}
                  </span>
                )}
                <span
                  title={`الحالة المعنوية لجيش خالد: ${friendlyMoraleMeta.label} (${hud.friendlyMorale}%)`}
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-bold ${friendlyMoraleMeta.badgeBorder} ${friendlyMoraleMeta.badgeBg} ${friendlyMoraleMeta.textColor}`}
                >
                  <FriendlyMoraleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{friendlyMoraleMeta.label}</span>
                  <span>{hud.friendlyMorale}%</span>
                  {isBattleCryBoosted && (
                    <span className="text-[10px] text-[#FDE68A]">
                      +{Math.ceil(hud.battleCryActiveTimer)}ث
                    </span>
                  )}
                </span>
              </div>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-sm bg-[#2B2219]">
              <div className="h-full bg-[#1F6F54]" style={{ width: `${friendlyPct}%` }} />
            </div>
            <div className="mt-1 flex items-center gap-1.5" aria-label={`معنويات جيش خالد ${hud.friendlyMorale}%`}>
              <FriendlyMoraleIcon
                className={`h-3 w-3 shrink-0 ${friendlyMoraleMeta.textColor}`}
                aria-hidden="true"
              />
              <div className="h-1 flex-1 overflow-hidden rounded-sm bg-[#2B2219]">
                <div
                  className={`h-full transition-all duration-200 ${friendlyMoraleMeta.barColor}`}
                  style={{ width: `${hud.friendlyMorale}%` }}
                />
              </div>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-center px-3 text-center">
          <div className="font-display text-lg font-bold leading-none text-[#F4C95D]">
            {territory.battleTitle}
          </div>
          <div className="mt-1 text-xs text-[#A8987C] tabular-nums">
            {isPrep
              ? `${territory.name} · تجهيز الجيش من صهوة الجواد`
              : `${territory.name} · ${Math.floor(hud.elapsed / 60)}:${String(
                  hud.elapsed % 60,
                ).padStart(2, '0')}`}
          </div>
        </div>

        <div className="flex min-w-[220px] flex-1 items-center justify-end gap-3">
          <div className="flex-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <span
                title={`الحالة المعنوية للعدو: ${enemyMoraleMeta.label} (${hud.enemyMorale}%)`}
                className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[11px] font-bold tabular-nums ${enemyMoraleMeta.badgeBorder} ${enemyMoraleMeta.badgeBg} ${enemyMoraleMeta.textColor}`}
              >
                <EnemyMoraleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>{enemyMoraleMeta.label}</span>
                <span>{hud.enemyMorale}%</span>
              </span>
              <span className="font-bold text-[#FCA5A5]">العدو ({hud.enemySoldiers})</span>
            </div>
            <div className="mt-1 h-2 w-full overflow-hidden rounded-sm bg-[#2B2219]">
              <div className="h-full bg-[#9E2A2B]" style={{ width: `${enemyPct}%` }} />
            </div>
            <div className="mt-1 flex items-center gap-1.5" aria-label={`معنويات العدو ${hud.enemyMorale}%`}>
              <div className="h-1 flex-1 overflow-hidden rounded-sm bg-[#2B2219]">
                <div
                  className={`h-full transition-all duration-200 ${enemyMoraleMeta.barColor}`}
                  style={{ width: `${hud.enemyMorale}%` }}
                />
              </div>
              <EnemyMoraleIcon
                className={`h-3 w-3 shrink-0 ${enemyMoraleMeta.textColor}`}
                aria-hidden="true"
              />
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            <button
              type="button"
              tabIndex={-1}
              aria-label="تبديل المنظور [V]"
              onClick={(e) => {
                e.currentTarget.blur();
                toggleCameraPerspective();
              }}
              className="flex h-9 cursor-pointer items-center gap-1.5 rounded border border-[#3A2E21] bg-[#14110E] px-2.5 text-xs font-bold text-[#F4C95D] hover:border-[#C99738]"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {perspective === 'first_person' ? 'منظور خالد' : 'منظور الكتف'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={narrationOn ? 'إيقاف الراوي التاريخي [N]' : 'تشغيل الراوي التاريخي [N]'}
              onClick={(e) => {
                e.currentTarget.blur();
                handleToggleNarration();
              }}
              className={`flex h-9 cursor-pointer items-center gap-1.5 rounded border px-2.5 text-xs font-bold transition-colors ${
                narrationOn && !muted
                  ? 'border-[#C99738] bg-[#2C2316] text-[#F4C95D]'
                  : 'border-[#3A2E21] bg-[#14110E] text-[#A8987C] hover:border-[#C99738]'
              }`}
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              <span className="hidden md:inline">
                {narrationOn ? 'الراوي التاريخي' : 'الراوي صامت'}
              </span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={muted ? 'تشغيل الصوت [M]' : 'كتم الصوت [M]'}
              onClick={(e) => {
                e.currentTarget.blur();
                setMuted(audioEngine.toggleMute());
              }}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738] hover:text-[#F4C95D]"
            >
              {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label={isPaused ? 'استئناف المعركة [P]' : 'إيقاف مؤقت [P]'}
              onClick={(e) => {
                e.currentTarget.blur();
                onPauseToggle(!isPaused);
              }}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738] hover:text-[#F4C95D]"
            >
              {isPaused ? <Play className="h-4 w-4" /> : <Pause className="h-4 w-4" />}
            </button>

            <button
              type="button"
              tabIndex={-1}
              aria-label="إعادة المعركة"
              onClick={(e) => {
                e.currentTarget.blur();
                handleRestartBattle();
              }}
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded border border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738] hover:text-[#F4C95D]"
            >
              <RotateCcw className="h-4 w-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Slim Top Battlefield Compass Bar (shows friendly squads & enemies relative to Khalid's gaze) */}
      <div className="pointer-events-none relative z-10 mx-auto mt-2 flex w-[min(640px,92vw)] flex-col items-center gap-1.5">
        <div
          aria-hidden="true"
          className="relative h-7 w-full overflow-hidden rounded border border-[#C99738]/40 bg-[#14110E]/82"
        >
          <div className="absolute top-0 bottom-0 left-1/2 w-px bg-[#F4C95D]/55" />
          {(() => {
            const placed = hud.compassBlips
              .map((blip) => {
                const norm = Math.max(-1, Math.min(1, blip.angleOffsetRad / (Math.PI * 0.65)));
                return { blip, leftPct: 50 + norm * 42 };
              })
              .sort((a, b) => a.leftPct - b.leftPct);

            const minGap = 11.5;
            for (let i = 1; i < placed.length; i++) {
              if (placed[i].leftPct - placed[i - 1].leftPct < minGap) {
                placed[i].leftPct = placed[i - 1].leftPct + minGap;
              }
            }
            for (let i = placed.length - 1; i >= 0; i--) {
              if (placed[i].leftPct > 93) {
                placed[i].leftPct = 93;
              }
              if (i > 0 && placed[i].leftPct - placed[i - 1].leftPct < minGap) {
                placed[i - 1].leftPct = Math.max(7, placed[i].leftPct - minGap);
              }
            }

            return placed.map(({ blip, leftPct }) => (
              <div
                key={blip.id}
                style={{ left: `${leftPct}%` }}
                className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded px-1.5 py-0.5 text-[10px] font-bold whitespace-nowrap tabular-nums ${
                  blip.side === 'friendly'
                    ? blip.selected
                      ? 'bg-[#1F6F54] text-[#FFF3C4] ring-1 ring-[#F4C95D]'
                      : 'bg-[#164234]/90 text-[#6EE7B7]'
                    : 'bg-[#7F1D1D]/90 text-[#FECACA]'
                }`}
              >
                {blip.label} {blip.distanceMeters}م
              </div>
            ));
          })()}
        </div>

        {hud.latestCallout && (
          <div className="rounded border border-[#C99738]/70 bg-[#1A1510]/90 px-3.5 py-1 text-xs font-bold text-[#F4C95D]">
            {hud.latestCallout}
          </div>
        )}

        {activeChronicle && !hud.outcome && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-auto w-full rounded-md border border-[#C99738]/65 bg-[#1A1510]/94 px-3.5 py-2 text-right shadow-xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-[#F4C95D]">
                {activeChronicle.kind === 'history' ? (
                  <BookOpen className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                ) : (
                  <FriendlyMoraleIcon
                    className={`h-3.5 w-3.5 shrink-0 ${friendlyMoraleMeta.textColor}`}
                    aria-hidden="true"
                  />
                )}
                <span>{activeChronicle.title}</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-bold tabular-nums ${friendlyMoraleMeta.badgeBorder} ${friendlyMoraleMeta.badgeBg} ${friendlyMoraleMeta.textColor}`}
                >
                  <FriendlyMoraleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>{friendlyMoraleMeta.shortLabel} {hud.friendlyMorale}%</span>
                </span>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="إعادة سماع المعلومة الصوتية"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    if (!narrationOn) {
                      audioEngine.setNarrationEnabled(true);
                      setNarrationOn(true);
                    }
                    if (activeChronicle.kind === 'history' && activeChronicle.stage) {
                      triggerChronicleRef.current(activeChronicle.stage, { forceReplay: true });
                    } else if (!audioEngine.isMuted()) {
                      audioEngine.speakHistoricalFact(activeChronicle.text);
                    }
                  }}
                  className="inline-flex h-6 cursor-pointer items-center gap-1 rounded border border-[#3A2E21] bg-[#14110E] px-2 text-[11px] font-semibold text-[#D6C7AA] hover:border-[#C99738] hover:text-[#F4C95D]"
                >
                  {narrationOn && !muted ? (
                    <Volume2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <VolumeX className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>سماع</span>
                </button>
                <button
                  type="button"
                  tabIndex={-1}
                  aria-label="إغلاق البطاقة التاريخية"
                  onClick={(e) => {
                    e.currentTarget.blur();
                    window.clearTimeout(chronicleHideTimerRef.current);
                    setActiveChronicle(null);
                  }}
                  className="flex h-6 w-6 cursor-pointer items-center justify-center rounded border border-[#3A2E21] bg-[#14110E] text-[#A8987C] hover:border-[#C99738] hover:text-[#F2E9D8]"
                >
                  <X className="h-3 w-3" aria-hidden="true" />
                </button>
              </div>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-[#F2E9D8]">{activeChronicle.text}</p>
          </div>
        )}
      </div>

      {/* Subtle Center Aim Reticle in First-Person Active Combat */}
      {!isPrep && !isPaused && !hud.outcome && perspective === 'first_person' && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed top-1/2 left-1/2 z-10 h-3 w-3 -translate-x-1/2 -translate-y-1/2 rounded-full border border-[#F4C95D]/55"
        />
      )}

      {/* Collapsible Unified Bottom Command Dock (Zero Center Occlusion) */}
      <div
        className={`pointer-events-auto fixed bottom-3 left-1/2 z-20 w-[min(1260px,96vw)] -translate-x-1/2 transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        <div className="flex justify-center">
          <button
            type="button"
            tabIndex={-1}
            onClick={(e) => {
              e.currentTarget.blur();
              setDockCollapsed((prev) => !prev);
            }}
            className="inline-flex cursor-pointer items-center gap-1 rounded-t border border-b-0 border-[#3A2E21] bg-[#1A1510]/95 px-3 py-1 text-[11px] font-semibold text-[#D6C7AA] hover:text-[#F4C95D]"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                إظهار أوامر القائد [H]
              </>
            ) : (
              <>
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                إخفاء الأوامر [H]
              </>
            )}
          </button>
        </div>

        <footer className="rounded-md border border-[#3A2E21] bg-[#1A1510]/94 px-3 py-2 shadow-2xl">
          {isPrep ? (
            <div className="flex flex-wrap items-center justify-between gap-2 xl:flex-nowrap">
              <div className="text-xs text-[#D6C7AA]">
                <span className="font-bold text-[#F4C95D]">اختر تشكيل الجيش</span> أو اسحب بالماوس لتتفقد الميدان من صهوة جوادك
              </div>

              <div className="flex flex-wrap items-center gap-1.5 xl:flex-nowrap">
                {(
                  [
                    { id: 'crescent', label: 'تشكيل الهلال' },
                    { id: 'wedge', label: 'رأس الحربة' },
                    { id: 'shield_line', label: 'حائط الدروع' },
                  ] as const
                ).map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={(e) => {
                      if (e.detail > 0) e.currentTarget.blur();
                      handlePreset(preset.id);
                    }}
                    className={`min-h-[42px] cursor-pointer rounded border px-3 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                      hud.deploymentPreset === preset.id
                        ? 'border-[#C99738] bg-[#2C2316] text-[#F4C95D]'
                        : 'border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738]/60'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}

                <button
                  type="button"
                  disabled={
                    spoils < RECRUIT_OPTIONS.infantry.cost ||
                    roster.infantryCount >= RECRUIT_OPTIONS.infantry.max
                  }
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    onRecruitInPrep('infantry');
                  }}
                  className="min-h-[42px] cursor-pointer rounded border border-[#3A2E21] bg-[#14110E] px-2.5 py-1.5 text-xs font-bold text-[#6EE7B7] hover:border-[#6EE7B7] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap tabular-nums"
                >
                  +12 مشاة ({RECRUIT_OPTIONS.infantry.cost})
                </button>

                <button
                  type="button"
                  disabled={
                    spoils < RECRUIT_OPTIONS.cavalry.cost ||
                    roster.cavalryCount >= RECRUIT_OPTIONS.cavalry.max
                  }
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    onRecruitInPrep('cavalry');
                  }}
                  className="min-h-[42px] cursor-pointer rounded border border-[#3A2E21] bg-[#14110E] px-2.5 py-1.5 text-xs font-bold text-[#6EE7B7] hover:border-[#6EE7B7] disabled:cursor-not-allowed disabled:opacity-40 whitespace-nowrap tabular-nums"
                >
                  +8 فرسان ({RECRUIT_OPTIONS.cavalry.cost})
                </button>

                <button
                  type="button"
                  data-start-battle="true"
                  onClick={handleStartBattle}
                  className="min-h-[42px] cursor-pointer rounded bg-[#C99738] px-5 py-1.5 text-sm font-bold text-[#14110E] transition-colors hover:bg-[#DBAA4A] whitespace-nowrap"
                >
                  ابدأ المعركة [Enter]
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-2 xl:flex-nowrap">
              {/* Khalid Rider Status + Soldier Battalion Target Selectors */}
              <div className="flex flex-wrap items-center gap-1.5 xl:flex-nowrap">
                {khalidSquad && (() => {
                  const khalidMoraleMeta = getMoraleVisual(
                    khalidSquad.morale,
                    'friendly',
                    isBattleCryBoosted,
                  );
                  const KhalidMoraleIcon = khalidMoraleMeta.Icon;
                  return (
                    <div className="flex min-h-[42px] min-w-[142px] flex-col justify-center rounded border border-[#C99738]/80 bg-[#271F12] px-2.5 py-1 text-right">
                      <div className="flex items-center justify-between gap-1.5 text-xs font-bold text-[#F4C95D]">
                        <span>خالد (WASD)</span>
                        <span
                          title={`معنويات القائد: ${khalidMoraleMeta.label}`}
                          className={`inline-flex items-center gap-0.5 text-[10px] tabular-nums ${khalidMoraleMeta.textColor}`}
                        >
                          <KhalidMoraleIcon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span>{khalidSquad.morale}%</span>
                        </span>
                      </div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-sm bg-[#14110E]">
                        <div
                          className="h-full bg-[#F4C95D]"
                          style={{ width: `${Math.round(khalidSquad.hpRatio * 100)}%` }}
                        />
                      </div>
                    </div>
                  );
                })()}

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleSelectAllCombatSquads();
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    hud.selectedSquadIds.length >= 3
                      ? 'border-[#C99738] bg-[#2C2316] text-[#F4C95D]'
                      : 'border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738]/60'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Users className="h-3.5 w-3.5" aria-hidden="true" />
                    الجنود [4]
                  </span>
                </button>

                {combatSquads.map((sq, idx) => {
                  const selected = hud.selectedSquadIds.includes(sq.id);
                  const keyNum = idx + 1;
                  const sqMoraleMeta = getMoraleVisual(
                    sq.morale,
                    'friendly',
                    sq.alive && isBattleCryBoosted,
                  );
                  const SqMoraleIcon = sqMoraleMeta.Icon;
                  return (
                    <button
                      key={sq.id}
                      type="button"
                      disabled={!sq.alive}
                      onClick={(e) => {
                        if (e.detail > 0) e.currentTarget.blur();
                        handleSelectSquad(sq.id);
                      }}
                      className={`min-h-[42px] min-w-[118px] cursor-pointer rounded border px-2 py-1 text-right transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
                        selected && sq.alive
                          ? 'border-[#F4C95D] bg-[#2D2417] text-[#F2E9D8]'
                          : 'border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738]/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-bold">
                        <span className="truncate">{sq.name}</span>
                        <span className="text-[#F4C95D] tabular-nums">[{keyNum}]</span>
                      </div>
                      <div className="mt-0.5 flex items-center justify-between gap-1.5 text-[10px] text-[#A8987C] tabular-nums">
                        <span>{sq.alive ? `${sq.soldiers}` : 'سقطت'}</span>
                        {sq.alive ? (
                          <span
                            title={`معنويات ${sq.name}: ${sqMoraleMeta.label}`}
                            className={`inline-flex items-center gap-0.5 font-semibold ${sqMoraleMeta.textColor}`}
                          >
                            <SqMoraleIcon className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                            <span>{sq.morale}%</span>
                          </span>
                        ) : null}
                        <span>{ORDER_LABELS[sq.order]}</span>
                      </div>
                      <div className="mt-0.5 h-0.5 w-full overflow-hidden rounded-sm bg-[#2B2219]">
                        <div
                          className={`h-full ${sq.alive ? sqMoraleMeta.barColor : 'bg-[#4B5563]'}`}
                          style={{ width: `${sq.alive ? sq.morale : 0}%` }}
                        />
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Direct Sword Strike + Soldier Voice Orders */}
              <div className="flex flex-wrap items-center gap-1.5 xl:flex-nowrap">
                <button
                  type="button"
                  disabled={!hud.khalidAlive || hud.khalidSlashCooldown > 0}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleKhalidSlash();
                  }}
                  className="min-h-[42px] cursor-pointer rounded bg-[#C99738] px-3 py-1.5 text-xs font-bold text-[#14110E] transition-colors hover:bg-[#DBAA4A] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap"
                >
                  <span className="inline-flex items-center gap-1">
                    <Swords className="h-3.5 w-3.5" aria-hidden="true" />
                    ضربة السيف [Space]
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleOrder('charge');
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    sharedActiveOrder === 'charge'
                      ? 'border-[#F87171] bg-[#7F1D1D] text-white'
                      : 'border-[#9E2A2B]/80 bg-[#4A1718] text-[#F2E9D8] hover:bg-[#6E2022]'
                  }`}
                >
                  هجوم [Q]
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleOrder('shield_wall');
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    sharedActiveOrder === 'shield_wall'
                      ? 'border-[#6EE7B7] bg-[#164234] text-[#F2E9D8]'
                      : 'border-[#3A2E21] bg-[#241E17] text-[#E8DCC4] hover:border-[#C99738]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Shield className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                    درع [E]
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleOrder('flank');
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    sharedActiveOrder === 'flank'
                      ? 'border-[#F4C95D] bg-[#45341A] text-[#FDE68A]'
                      : 'border-[#C99738]/70 bg-[#2C2213] text-[#F4C95D] hover:bg-[#3F301A]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Crosshair className="h-3.5 w-3.5" aria-hidden="true" />
                    التفاف [R]
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleOrder('regroup');
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    sharedActiveOrder === 'regroup'
                      ? 'border-[#6EE7B7] bg-[#164234] text-[#F2E9D8]'
                      : 'border-[#3A2E21] bg-[#241E17] text-[#E8DCC4] hover:border-[#6EE7B7]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Flag className="h-3.5 w-3.5 text-[#6EE7B7]" aria-hidden="true" />
                    اتبعني [T]
                  </span>
                </button>

                <button
                  type="button"
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleOrder('hold');
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors whitespace-nowrap ${
                    sharedActiveOrder === 'hold'
                      ? 'border-[#D6C7AA] bg-[#362C22] text-[#F2E9D8]'
                      : 'border-[#3A2E21] bg-[#14110E] text-[#D6C7AA] hover:border-[#C99738]'
                  }`}
                >
                  ثبات [X]
                </button>

                <button
                  type="button"
                  disabled={hud.battleCryCooldown > 0}
                  onClick={(e) => {
                    if (e.detail > 0) e.currentTarget.blur();
                    handleBattleCry();
                  }}
                  className={`min-h-[42px] cursor-pointer rounded border px-2.5 py-1.5 text-xs font-bold transition-colors disabled:cursor-not-allowed disabled:opacity-55 whitespace-nowrap tabular-nums ${
                    isBattleCryBoosted
                      ? 'border-[#F4C95D] bg-[#3F301A] text-[#FDE68A]'
                      : 'border-[#C99738] bg-[#2C2213] text-[#F4C95D] hover:bg-[#3F301A]'
                  }`}
                >
                  <span className="inline-flex items-center gap-1">
                    <Flame className="h-3.5 w-3.5" aria-hidden="true" />
                    {isBattleCryBoosted
                      ? `حماس نشط (${Math.ceil(hud.battleCryActiveTimer)}ث)`
                      : hud.battleCryCooldown > 0
                        ? `صيحة (${hud.battleCryCooldown.toFixed(0)}ث)`
                        : 'صيحة [F]'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </footer>
      </div>

      {/* Pause Modal */}
      {isPaused && !hud.outcome && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="إيقاف المعركة مؤقتاً"
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
        >
          <div className="w-full max-w-md rounded-md border border-[#C99738]/60 bg-[#1A1510] p-6 text-center shadow-2xl">
            <h2 className="font-display text-3xl font-bold text-[#F4C95D]">
              تم إيقاف المعركة مؤقتاً
            </h2>
            <p className="mt-2 text-sm text-[#D6C7AA]">
              {territory.battleTitle} · {territory.name}
            </p>

            <div className="mt-6 flex flex-col gap-3">
              <button
                type="button"
                onClick={() => onPauseToggle(false)}
                className="min-h-[44px] cursor-pointer rounded-md bg-[#C99738] px-5 py-2.5 text-sm font-bold text-[#14110E] hover:bg-[#DBAA4A]"
              >
                استئناف القتال
              </button>
              <button
                type="button"
                onClick={handleRestartBattle}
                className="min-h-[44px] cursor-pointer rounded-md border border-[#3A2E21] bg-[#14110E] px-5 py-2.5 text-sm font-bold text-[#F2E9D8] hover:border-[#C99738]"
              >
                إعادة تجهيز المعركة
              </button>
              <button
                type="button"
                onClick={onExitToMap}
                className="min-h-[44px] cursor-pointer rounded-md border border-[#3A2E21] bg-[#14110E] px-5 py-2.5 text-sm font-semibold text-[#D6C7AA] hover:border-[#C99738]"
              >
                تنظيم الجيش وخريطة الفتوحات
              </button>
              <button
                type="button"
                onClick={onBackToTitle}
                className="min-h-[40px] cursor-pointer text-xs text-[#A8987C] hover:text-[#F2E9D8]"
              >
                القائمة الرئيسية
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Victory / Defeat Outcome Modal with Integrated Historical Events Summary */}
      {hud.outcome && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={hud.outcome.victory ? 'نصر وفتح الإقليم' : 'نتيجة المعركة'}
          className="fixed inset-0 z-40 flex items-center justify-center overflow-y-auto bg-black/80 p-3 sm:p-5"
        >
          <div className="my-auto w-full max-w-4xl max-h-[92vh] overflow-y-auto rounded-md border border-[#C99738]/70 bg-[#1A1510] p-5 sm:p-6 shadow-2xl">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              {/* Battle Result Summary & Next Actions */}
              <div className="flex flex-col justify-between text-center lg:col-span-5">
                <div>
                  <h2
                    className={`font-display text-3xl sm:text-4xl font-bold ${
                      hud.outcome.victory ? 'text-[#F4C95D]' : 'text-[#FCA5A5]'
                    }`}
                  >
                    {hud.outcome.victory ? `تم فتح ${hud.outcome.territoryName}!` : 'تراجع الجيش'}
                  </h2>
                  <p className="mt-2 text-sm text-[#D6C7AA]">
                    {hud.outcome.victory
                      ? `نصر ${hud.outcome.rating} بقيادة خالد بن الوليد في ${territory.battleTitle}`
                      : 'سقطت القيادة في الميدان؛ نظّم صفوف جيشك وأعد الكرّة.'}
                  </p>

                  <div className="mt-5 grid grid-cols-3 gap-2.5 border-y border-[#3A2E21] py-4 tabular-nums">
                    <div>
                      <div className="text-xs text-[#A8987C]">الجنود الباقون</div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-[#6EE7B7]">
                        {hud.outcome.friendlyRemaining} / {hud.outcome.friendlyInitial}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#A8987C]">قتلى العدو</div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-[#FCA5A5]">
                        {hud.outcome.enemyDefeated} / {hud.outcome.enemyInitial}
                      </div>
                    </div>
                    <div>
                      <div className="text-xs text-[#A8987C]">الغنائم</div>
                      <div className="mt-1 text-lg sm:text-xl font-bold text-[#F4C95D]">
                        +{hud.outcome.spoilsEarned}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="mt-5 flex flex-col gap-2.5">
                  <button
                    type="button"
                    data-start="true"
                    onClick={() => {
                      setReadingSummary(false);
                      audioEngine.stopNarration();
                      onOrganizeAfterBattle();
                    }}
                    className="min-h-[46px] cursor-pointer rounded-md bg-[#C99738] px-5 py-2.5 text-sm sm:text-base font-bold text-[#14110E] hover:bg-[#DBAA4A]"
                  >
                    {hud.outcome.victory
                      ? 'تنظيم الجيش والعتاد للمعركة التالية'
                      : 'تنظيم الجيش وإعادة المحاولة'}
                  </button>

                  {hud.outcome.victory && hasNextTerritory ? (
                    <button
                      type="button"
                      onClick={() => {
                        setReadingSummary(false);
                        audioEngine.stopNarration();
                        onAdvanceNextTerritory();
                      }}
                      className="min-h-[42px] cursor-pointer rounded-md border border-[#3A2E21] bg-[#14110E] px-5 py-2 text-sm font-bold text-[#F2E9D8] hover:border-[#C99738]"
                    >
                      دخول معركة الإقليم التالي مباشرة
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={handleRestartBattle}
                      className="min-h-[42px] cursor-pointer rounded-md border border-[#3A2E21] bg-[#14110E] px-5 py-2 text-sm font-bold text-[#F2E9D8] hover:border-[#C99738]"
                    >
                      إعادة المعركة
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => {
                      setReadingSummary(false);
                      audioEngine.stopNarration();
                      onExitToMap();
                    }}
                    className="min-h-[38px] cursor-pointer text-xs text-[#A8987C] hover:text-[#F2E9D8]"
                  >
                    خريطة الفتوحات
                  </button>
                </div>
              </div>

              {/* Educational Historical Events Summary Panel */}
              <section
                aria-label="ملخص الأحداث التاريخية للمعركة"
                className="flex flex-col rounded-md border border-[#3A2E21] bg-[#14110E] p-4 sm:p-5 text-right lg:col-span-7"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-[#3A2E21] pb-3">
                  <div>
                    <div className="flex items-center gap-1.5 text-sm font-bold text-[#F4C95D]">
                      <BookOpen className="h-4 w-4 shrink-0" aria-hidden="true" />
                      <span>ملخص الأحداث التاريخية للمعركة</span>
                    </div>
                    <div className="mt-1 text-xs text-[#A8987C]">
                      {territory.battleTitle} · {territory.region} · الخصم: {territory.enemyFaction}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleToggleSummaryNarration}
                    className={`inline-flex h-8 cursor-pointer items-center gap-1.5 rounded border px-2.5 text-xs font-bold transition-colors ${
                      readingSummary
                        ? 'border-[#C99738] bg-[#2C2316] text-[#F4C95D]'
                        : 'border-[#3A2E21] bg-[#1A1510] text-[#D6C7AA] hover:border-[#C99738] hover:text-[#F4C95D]'
                    }`}
                  >
                    {readingSummary ? (
                      <>
                        <VolumeX className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>إيقاف القراءة</span>
                      </>
                    ) : (
                      <>
                        <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>سماع الملخص</span>
                      </>
                    )}
                  </button>
                </div>

                <div className="mt-3 rounded border border-[#2B2219] bg-[#1A1510] p-3">
                  <div className="text-[11px] font-bold text-[#C99738]">السياق التاريخي</div>
                  <p className="mt-1 text-xs sm:text-sm leading-relaxed text-[#F2E9D8]">
                    {territory.historicalNote}
                  </p>
                </div>

                {territory.chronicles && territory.chronicles.length > 0 && (
                  <div className="mt-3.5">
                    <div className="text-[11px] font-bold text-[#C99738]">
                      تسلسل وقائع المعركة
                    </div>
                    <ol className="mt-2 space-y-2.5 border-r-2 border-[#C99738]/40 pr-3">
                      {territory.chronicles.map((event) => (
                        <li key={event.stage} className="relative">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="rounded border border-[#3A2E21] bg-[#1A1510] px-1.5 py-0.5 text-[10px] font-bold text-[#F4C95D]">
                              {CHRONICLE_STAGE_LABELS[event.stage]}
                            </span>
                            <span className="text-xs font-bold text-[#F2E9D8]">
                              {event.title}
                            </span>
                          </div>
                          <p className="mt-1 text-xs leading-relaxed text-[#D6C7AA]">
                            {event.text}
                          </p>
                        </li>
                      ))}
                    </ol>
                  </div>
                )}

                <div className="mt-3.5 rounded border border-[#1F6F54]/50 bg-[#13241D] p-2.5 text-xs leading-relaxed text-[#A7F3D0]">
                  <span className="font-bold text-[#6EE7B7]">الدلالة التكتيكية: </span>
                  {territory.tacticalTip}
                </div>
              </section>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
