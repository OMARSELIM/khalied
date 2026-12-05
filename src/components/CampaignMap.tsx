import { useState } from 'react';
import { Check, Coins, Lock, RotateCcw, Shield, Swords, Users } from 'lucide-react';
import { RECRUIT_OPTIONS, TERRITORIES, UPGRADE_COSTS } from '../game/campaignData';
import {
  getArmorUpgradeCost,
  getWeaponUpgradeCost,
  isTerritoryUnlocked,
} from '../game/tacticalEngine';
import type { CampaignSave, Territory } from '../game/types';

interface CampaignMapProps {
  save: CampaignSave;
  selectedTerritoryId: string;
  initialTab?: 'operations' | 'army';
  onSelectTerritory: (id: string) => void;
  onLaunchBattle: (territory: Territory) => void;
  onRecruit: (unitType: 'infantry' | 'archers' | 'cavalry') => void;
  onUpgrade: (kind: 'weapon' | 'armor') => void;
  onBackToTitle: () => void;
  onResetCampaign: () => void;
}

export function CampaignMap({
  save,
  selectedTerritoryId,
  initialTab = 'operations',
  onSelectTerritory,
  onLaunchBattle,
  onRecruit,
  onUpgrade,
  onBackToTitle,
  onResetCampaign,
}: CampaignMapProps) {
  const [activeTab, setActiveTab] = useState<'operations' | 'army'>(initialTab);
  const [portraitFailed, setPortraitFailed] = useState(false);

  const selectedTerritory =
    TERRITORIES.find((t) => t.id === selectedTerritoryId) ?? TERRITORIES[0];
  const isSelectedUnlocked = isTerritoryUnlocked(save, selectedTerritory.id);
  const isSelectedConquered = save.conqueredIds.includes(selectedTerritory.id);
  const allConquered = save.conqueredIds.length === TERRITORIES.length;

  const totalEnemySoldiers = selectedTerritory.enemyForces.reduce(
    (sum, f) => sum + f.soldiers,
    0,
  );
  const totalFriendlySoldiers =
    18 + save.roster.infantryCount + save.roster.archersCount + save.roster.cavalryCount;

  const weaponCost = getWeaponUpgradeCost(save.roster.weaponLevel);
  const armorCost = getArmorUpgradeCost(save.roster.armorLevel);

  return (
    <main className="flex h-full min-h-screen w-full flex-col bg-[#14110E] text-[#F2E9D8] lg:flex-row lg:overflow-hidden">
      {/* Right Sidebar in RTL: War Council & Army Management */}
      <aside className="flex w-full shrink-0 flex-col border-b border-[#3A2E21] bg-[#1A1510] lg:h-full lg:w-[410px] lg:border-b-0 lg:border-l">
        {/* Commander Identity Header */}
        <div className="flex items-center gap-4 border-b border-[#3A2E21] p-5">
          <div className="h-16 w-16 shrink-0 overflow-hidden rounded-md border border-[#C99738]/50 bg-[#261E16]">
            {!portraitFailed ? (
              <img
                src="/src/assets/images/khalid_portrait_1796406627716.jpg"
                alt="القائد خالد بن الوليد"
                referrerPolicy="no-referrer"
                onError={() => setPortraitFailed(true)}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full w-full items-center justify-center text-[#D4AF37]">
                <Swords className="h-7 w-7" />
              </div>
            )}
          </div>

          <div className="min-w-0 flex-1">
            <h1 className="font-display text-2xl font-bold text-[#F2E9D8]">
              خالد بن الوليد
            </h1>
            <div className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[#D6C7AA] tabular-nums">
              <span>الفتح: {save.conqueredIds.length} / {TERRITORIES.length} أقاليم</span>
              <span aria-hidden="true">·</span>
              <span className="inline-flex items-center gap-1 font-bold text-[#F4C95D]">
                <Coins className="h-3.5 w-3.5" aria-hidden="true" />
                {save.spoils} غنيمة
              </span>
            </div>
          </div>
        </div>

        {/* Council Mode Tabs */}
        <div className="grid grid-cols-2 gap-1.5 border-b border-[#3A2E21] bg-[#14110E]/60 p-2">
          <button
            type="button"
            onClick={() => setActiveTab('operations')}
            className={`cursor-pointer rounded px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
              activeTab === 'operations'
                ? 'bg-[#C99738] text-[#14110E]'
                : 'text-[#D6C7AA] hover:bg-[#261E16] hover:text-[#F2E9D8]'
            }`}
          >
            غرفة العمليات
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('army')}
            className={`cursor-pointer rounded px-3 py-2 text-sm font-bold transition-colors whitespace-nowrap ${
              activeTab === 'army'
                ? 'bg-[#C99738] text-[#14110E]'
                : 'text-[#D6C7AA] hover:bg-[#261E16] hover:text-[#F2E9D8]'
            }`}
          >
            تجنيد وعتاد الجيش
          </button>
        </div>

        {/* Tab Body */}
        <div className="flex-1 overflow-y-auto p-5">
          {activeTab === 'operations' ? (
            <div className="flex flex-col gap-5">
              <div>
                <div className="flex items-center justify-between text-xs text-[#C99738]">
                  <span>{selectedTerritory.region}</span>
                  <span>المستوى: {selectedTerritory.difficultyLabel}</span>
                </div>
                <h2 className="font-display mt-1 text-3xl font-bold text-[#F2E9D8]">
                  {selectedTerritory.name}
                </h2>
                <p className="mt-1 text-sm font-semibold text-[#D6C7AA]">
                  {selectedTerritory.battleTitle} · ضد {selectedTerritory.enemyFaction}
                </p>
                <p className="mt-3 text-sm leading-relaxed text-[#B8A88C]">
                  {selectedTerritory.historicalNote}
                </p>
              </div>

              {/* Force Comparison */}
              <div className="grid grid-cols-2 gap-3 border-y border-[#3A2E21] py-4 tabular-nums">
                <div>
                  <div className="text-xs text-[#A8987C]">جيش خالد</div>
                  <div className="mt-1 text-2xl font-bold text-[#6EE7B7]">
                    {totalFriendlySoldiers} مقاتل
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#A8987C]">حامية العدو</div>
                  <div className="mt-1 text-2xl font-bold text-[#FCA5A5]">
                    {totalEnemySoldiers} مقاتل
                  </div>
                </div>
              </div>

              {/* Enemy Garrison Breakdown */}
              <div>
                <h3 className="text-sm font-bold text-[#E8DCC4]">تشكيل العدو المتوقع</h3>
                <ul className="mt-2.5 space-y-2 text-sm">
                  {selectedTerritory.enemyForces.map((ef, idx) => (
                    <li
                      key={`${selectedTerritory.id}_ef_${idx}`}
                      className="flex items-center justify-between text-[#D6C7AA]"
                    >
                      <span>{ef.name}</span>
                      <span className="font-bold text-[#F2E9D8] tabular-nums">
                        {ef.soldiers} جندي
                      </span>
                    </li>
                  ))}
                </ul>
              </div>

              {/* Tactical Advice */}
              <div className="rounded-md border border-[#3A2E21] bg-[#14110E] p-3.5 text-sm leading-relaxed text-[#D6C7AA]">
                <span className="font-bold text-[#F4C95D]">خطة القائد: </span>
                {selectedTerritory.tacticalTip}
              </div>

              <div className="flex items-center justify-between text-sm text-[#D6C7AA] tabular-nums">
                <span>غنيمة النصر المتوقعة</span>
                <span className="font-bold text-[#F4C95D]">
                  +{selectedTerritory.rewardSpoils} غنيمة
                </span>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-5">
              <div>
                <h2 className="font-display text-2xl font-bold text-[#F2E9D8]">
                  تعزيز كتائب الجيش
                </h2>
                <p className="mt-1 text-xs text-[#A8987C]">
                  استخدم الغنائم لزيادة أعداد المشاة والرماة وفرسان الطليعة.
                </p>

                <div className="mt-4 space-y-2.5">
                  {(
                    [
                      {
                        key: 'infantry' as const,
                        title: 'كتيبة المشاة',
                        count: save.roster.infantryCount,
                      },
                      {
                        key: 'archers' as const,
                        title: 'رماة السهام',
                        count: save.roster.archersCount,
                      },
                      {
                        key: 'cavalry' as const,
                        title: 'فرسان الطليعة',
                        count: save.roster.cavalryCount,
                      },
                    ] as const
                  ).map((unit) => {
                    const opt = RECRUIT_OPTIONS[unit.key];
                    const maxed = unit.count >= opt.max;
                    const canAfford = save.spoils >= opt.cost && !maxed;
                    return (
                      <div
                        key={unit.key}
                        className="flex items-center justify-between gap-3 rounded-md border border-[#3A2E21] bg-[#14110E] p-3"
                      >
                        <div>
                          <div className="text-sm font-bold text-[#F2E9D8]">{unit.title}</div>
                          <div className="text-xs text-[#A8987C] tabular-nums">
                            العدد الحالي: {unit.count} / {opt.max}
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={!canAfford}
                          onClick={() => onRecruit(unit.key)}
                          className="min-h-[40px] cursor-pointer rounded bg-[#2B2219] px-3.5 py-2 text-xs font-bold text-[#F4C95D] transition-colors hover:bg-[#C99738] hover:text-[#14110E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 tabular-nums"
                        >
                          {maxed ? 'مكتمل' : `+${opt.amount} (${opt.cost})`}
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="border-t border-[#3A2E21] pt-4">
                <h3 className="font-display text-xl font-bold text-[#F2E9D8]">
                  ترقية العتاد والدروع
                </h3>
                <div className="mt-3 space-y-2.5">
                  <div className="flex items-center justify-between gap-3 rounded-md border border-[#3A2E21] bg-[#14110E] p-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-[#F2E9D8]">
                        <Swords className="h-4 w-4 text-[#D4AF37]" aria-hidden="true" />
                        السيوف والرماح
                      </div>
                      <div className="text-xs text-[#A8987C] tabular-nums">
                        المستوى {save.roster.weaponLevel} / {UPGRADE_COSTS.maxLevel}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        save.roster.weaponLevel >= UPGRADE_COSTS.maxLevel ||
                        save.spoils < weaponCost
                      }
                      onClick={() => onUpgrade('weapon')}
                      className="min-h-[40px] cursor-pointer rounded bg-[#2B2219] px-3.5 py-2 text-xs font-bold text-[#F4C95D] transition-colors hover:bg-[#C99738] hover:text-[#14110E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 tabular-nums"
                    >
                      {save.roster.weaponLevel >= UPGRADE_COSTS.maxLevel
                        ? 'أقصى مستوى'
                        : `ترقية (${weaponCost})`}
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-3 rounded-md border border-[#3A2E21] bg-[#14110E] p-3">
                    <div>
                      <div className="flex items-center gap-1.5 text-sm font-bold text-[#F2E9D8]">
                        <Shield className="h-4 w-4 text-[#6EE7B7]" aria-hidden="true" />
                        الدروع والتروس
                      </div>
                      <div className="text-xs text-[#A8987C] tabular-nums">
                        المستوى {save.roster.armorLevel} / {UPGRADE_COSTS.maxLevel}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={
                        save.roster.armorLevel >= UPGRADE_COSTS.maxLevel ||
                        save.spoils < armorCost
                      }
                      onClick={() => onUpgrade('armor')}
                      className="min-h-[40px] cursor-pointer rounded bg-[#2B2219] px-3.5 py-2 text-xs font-bold text-[#F4C95D] transition-colors hover:bg-[#C99738] hover:text-[#14110E] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap shrink-0 tabular-nums"
                    >
                      {save.roster.armorLevel >= UPGRADE_COSTS.maxLevel
                        ? 'أقصى مستوى'
                        : `ترقية (${armorCost})`}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Bottom Primary CTA Footer */}
        <div className="border-t border-[#3A2E21] bg-[#14110E] p-4">
          <button
            type="button"
            data-start="true"
            disabled={!isSelectedUnlocked}
            onClick={() => onLaunchBattle(selectedTerritory)}
            className="min-h-[48px] w-full cursor-pointer rounded-md bg-[#C99738] px-6 py-3 text-base font-bold text-[#14110E] transition-colors hover:bg-[#DBAA4A] disabled:cursor-not-allowed disabled:bg-[#3A2E21] disabled:text-[#8C7A60] whitespace-nowrap"
          >
            {!isSelectedUnlocked
              ? 'افتح الإقليم السابق أولاً'
              : isSelectedConquered
                ? `إعادة معركة ${selectedTerritory.name}`
                : `خوض معركة ${selectedTerritory.name}`}
          </button>

          <div className="mt-3 flex items-center justify-between text-xs text-[#A8987C]">
            <button
              type="button"
              onClick={onBackToTitle}
              className="cursor-pointer py-1 hover:text-[#F2E9D8]"
            >
              الشاشة الرئيسية
            </button>
            <button
              type="button"
              onClick={onResetCampaign}
              className="inline-flex cursor-pointer items-center gap-1 py-1 hover:text-[#FCA5A5]"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              إعادة ضبط الحملة
            </button>
          </div>
        </div>
      </aside>

      {/* Left/Main Viewport: Interactive Historical Conquest Map */}
      <section className="relative flex flex-1 flex-col overflow-hidden bg-[#1D1610] p-4 lg:p-6">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl font-bold text-[#F2E9D8]">
              خريطة الفتوحات الإسلامية
            </h2>
            <p className="text-xs text-[#B8A88C]">
              اختر الإقليم المستهدف من الخريطة لقيادة الجيش وخوض المعركة
            </p>
          </div>

          <div className="flex items-center gap-4 text-xs text-[#D6C7AA] tabular-nums">
            <span className="inline-flex items-center gap-1.5">
              <Users className="h-4 w-4 text-[#6EE7B7]" aria-hidden="true" />
              قوام الجيش: {totalFriendlySoldiers}
            </span>
            <span aria-hidden="true">·</span>
            <span>الانتصارات: {save.battlesWon}</span>
          </div>
        </div>

        {allConquered && (
          <div className="mb-3 rounded-md border border-[#D4AF37]/60 bg-[#2A2212] px-4 py-2.5 text-sm font-bold text-[#F4C95D]">
            نصر عظيم! لقد أتممت فتح جميع الأقاليم ({TERRITORIES.length}) بقيادة خالد بن الوليد في جميع الجبهات.
          </div>
        )}

        {/* Map Canvas Frame */}
        <div className="relative min-h-[380px] flex-1 overflow-hidden rounded-md border border-[#4A3B2B] bg-[#261E16] shadow-2xl">
          <img
            src="/src/assets/images/map_parchment_bg_1796406627429.jpg"
            alt="خريطة الجزيرة العربية والعراق وبلاد الشام"
            referrerPolicy="no-referrer"
            className="h-full w-full object-cover"
          />

          {/* Subtle dark vignette for pin contrast */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 bg-radial from-transparent via-transparent to-[#14110E]/55"
          />

          {/* SVG Conquest Route Lines */}
          <svg
            viewBox="0 0 100 100"
            preserveAspectRatio="none"
            className="pointer-events-none absolute inset-0 h-full w-full"
            aria-hidden="true"
          >
            {TERRITORIES.map((t) => {
              if (!t.prerequisiteId) return null;
              const prev = TERRITORIES.find((item) => item.id === t.prerequisiteId);
              if (!prev) return null;
              const conquered = save.conqueredIds.includes(prev.id);
              return (
                <line
                  key={`route_${prev.id}_${t.id}`}
                  x1={prev.mapPos.xPct}
                  y1={prev.mapPos.yPct}
                  x2={t.mapPos.xPct}
                  y2={t.mapPos.yPct}
                  stroke={conquered ? '#1F6F54' : '#5C4630'}
                  strokeWidth={conquered ? '0.65' : '0.45'}
                  strokeDasharray={conquered ? undefined : '1.4 1.2'}
                  opacity="0.88"
                />
              );
            })}
          </svg>

          {/* Interactive Territory Pins */}
          {TERRITORIES.map((territory) => {
            const unlocked = isTerritoryUnlocked(save, territory.id);
            const conquered = save.conqueredIds.includes(territory.id);
            const isSelected = territory.id === selectedTerritory.id;

            return (
              <button
                key={territory.id}
                type="button"
                onClick={() => onSelectTerritory(territory.id)}
                style={{
                  left: `${territory.mapPos.xPct}%`,
                  top: `${territory.mapPos.yPct}%`,
                }}
                aria-label={`${territory.name} - ${
                  conquered ? 'مفتوح' : unlocked ? 'متاح للفتح' : 'مغلق'
                }`}
                className={`absolute -translate-x-1/2 -translate-y-1/2 cursor-pointer transition-transform duration-150 ${
                  isSelected ? 'z-20 scale-110' : 'z-10 hover:scale-105'
                }`}
              >
                <div
                  className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-xs font-bold shadow-lg whitespace-nowrap ${
                    isSelected
                      ? 'border-[#F4C95D] bg-[#14110E] text-[#F4C95D]'
                      : conquered
                        ? 'border-[#34D399]/70 bg-[#123829]/95 text-[#E8F8F0]'
                        : unlocked
                          ? 'border-[#D4AF37]/80 bg-[#2A1F14]/95 text-[#F2E9D8]'
                          : 'border-[#5C4B3B]/70 bg-[#1D1813]/85 text-[#9C8B72]'
                  }`}
                >
                  {conquered ? (
                    <Check className="h-3.5 w-3.5 text-[#34D399]" aria-hidden="true" />
                  ) : unlocked ? (
                    <Swords className="h-3.5 w-3.5 text-[#F4C95D]" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 text-[#9C8B72]" aria-hidden="true" />
                  )}
                  <span>{territory.name}</span>
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </main>
  );
}
