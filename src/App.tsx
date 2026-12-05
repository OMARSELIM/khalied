import { useCallback, useEffect, useState } from 'react';
import { BattleView } from './components/BattleView';
import { CampaignMap } from './components/CampaignMap';
import { TitleScreen } from './components/TitleScreen';
import { TERRITORIES } from './game/campaignData';
import {
  applyBattleVictory,
  getNextUnlockedTerritory,
  loadCampaignSave,
  recruitTroops,
  resetCampaignSave,
  saveCampaignSave,
  upgradeEquipment,
} from './game/tacticalEngine';
import type { BattleOutcomeStats, CampaignSave, GamePhase, Territory } from './game/types';

function shouldAutostart(): boolean {
  if (typeof window === 'undefined') return false;
  const params = new URLSearchParams(window.location.search);
  return params.get('autostart') === '1';
}

export default function App() {
  const [save, setSave] = useState<CampaignSave>(() => loadCampaignSave());
  const [phase, setPhase] = useState<GamePhase>(() => (shouldAutostart() ? 'playing' : 'title'));
  const [mapInitialTab, setMapInitialTab] = useState<'operations' | 'army'>('operations');
  const [selectedTerritoryId, setSelectedTerritoryId] = useState<string>(() =>
    getNextUnlockedTerritory(loadCampaignSave()).id,
  );
  const [activeTerritory, setActiveTerritory] = useState<Territory>(() =>
    getNextUnlockedTerritory(loadCampaignSave()),
  );
  const [battleNonce, setBattleNonce] = useState(0);

  useEffect(() => {
    document.body.dataset.state = phase;
  }, [phase]);

  useEffect(() => {
    saveCampaignSave(save);
  }, [save]);

  const handleStartCampaign = useCallback(() => {
    setSelectedTerritoryId(getNextUnlockedTerritory(save).id);
    setMapInitialTab('operations');
    setPhase('campaign');
  }, [save]);

  const handleStartNewCampaign = useCallback(() => {
    const fresh = resetCampaignSave();
    setSave(fresh);
    setSelectedTerritoryId(TERRITORIES[0].id);
    setMapInitialTab('operations');
    setPhase('campaign');
  }, []);

  useEffect(() => {
    if (phase !== 'title') return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        handleStartCampaign();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [phase, handleStartCampaign]);

  const handleLaunchBattle = (territory: Territory) => {
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    setActiveTerritory(territory);
    setBattleNonce((n) => n + 1);
    setPhase('playing');
  };

  const handleRecruit = (unitType: 'infantry' | 'archers' | 'cavalry') => {
    setSave((prev) => recruitTroops(prev, unitType).save);
  };

  const handleUpgrade = (kind: 'weapon' | 'armor') => {
    setSave((prev) => upgradeEquipment(prev, kind).save);
  };

  const handleOutcome = useCallback((outcome: BattleOutcomeStats) => {
    setSave((prev) => {
      const updated = applyBattleVictory(prev, outcome);
      if (outcome.victory) {
        setSelectedTerritoryId(getNextUnlockedTerritory(updated).id);
      }
      return updated;
    });
    setPhase('gameover');
  }, []);

  const handleOrganizeAfterBattle = useCallback(() => {
    setMapInitialTab('army');
    setPhase('campaign');
  }, []);

  const handlePauseToggle = useCallback((paused: boolean) => {
    setPhase(paused ? 'paused' : 'playing');
  }, []);

  const currentIndex = TERRITORIES.findIndex((t) => t.id === activeTerritory.id);
  const nextTerritory =
    currentIndex >= 0 && currentIndex + 1 < TERRITORIES.length
      ? TERRITORIES[currentIndex + 1]
      : null;

  if (phase === 'title') {
    return (
      <TitleScreen
        save={save}
        onStartCampaign={handleStartCampaign}
        onStartNewCampaign={handleStartNewCampaign}
      />
    );
  }

  if (phase === 'campaign') {
    return (
      <CampaignMap
        key={`map_${mapInitialTab}_${save.battlesWon}`}
        save={save}
        selectedTerritoryId={selectedTerritoryId}
        initialTab={mapInitialTab}
        onSelectTerritory={setSelectedTerritoryId}
        onLaunchBattle={handleLaunchBattle}
        onRecruit={handleRecruit}
        onUpgrade={handleUpgrade}
        onBackToTitle={() => setPhase('title')}
        onResetCampaign={handleStartNewCampaign}
      />
    );
  }

  return (
    <BattleView
      key={`${activeTerritory.id}_${battleNonce}`}
      territory={activeTerritory}
      roster={save.roster}
      spoils={save.spoils}
      isPaused={phase === 'paused'}
      onPauseToggle={handlePauseToggle}
      onRecruitInPrep={handleRecruit}
      onOutcome={handleOutcome}
      onOrganizeAfterBattle={handleOrganizeAfterBattle}
      onExitToMap={() => {
        setMapInitialTab('operations');
        setPhase('campaign');
      }}
      onBackToTitle={() => setPhase('title')}
      onRestartRequested={() => setPhase('playing')}
      hasNextTerritory={Boolean(nextTerritory)}
      onAdvanceNextTerritory={() => {
        if (nextTerritory) {
          handleLaunchBattle(nextTerritory);
        } else {
          setMapInitialTab('army');
          setPhase('campaign');
        }
      }}
    />
  );
}
