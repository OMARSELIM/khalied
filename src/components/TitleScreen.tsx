import { TERRITORIES } from '../game/campaignData';
import type { CampaignSave } from '../game/types';

interface TitleScreenProps {
  save: CampaignSave;
  onStartCampaign: () => void;
  onStartNewCampaign: () => void;
}

export function TitleScreen({ save, onStartCampaign, onStartNewCampaign }: TitleScreenProps) {
  const hasProgress = save.conqueredIds.length > 0 || save.battlesWon > 0;

  return (
    <main className="relative h-full w-full overflow-hidden bg-[#14110E] text-[#F2E9D8]">
      {/* Illustrated Key-Art Backdrop */}
      <img
        src="/src/assets/images/title_bg_1796406627292.jpg"
        alt="خالد بن الوليد يقود الفرسان عند الغسق"
        referrerPolicy="no-referrer"
        className="absolute inset-0 h-full w-full object-cover object-left"
      />

      {/* Measured contrast scrim placing 40% dark negative space on the right for RTL Arabic typography */}
      <div
        aria-hidden="true"
        className="absolute inset-0 bg-gradient-to-l from-[#120E0A]/95 via-[#120E0A]/75 to-[#120E0A]/25"
      />

      <div className="relative z-10 flex h-full flex-col justify-between px-6 py-8 md:px-14 md:py-12">
        {/* Top subtle historical crest */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3 text-sm text-[#D6C7AA]">
            <svg
              viewBox="0 0 64 40"
              className="h-9 w-14 text-[#D4AF37]"
              fill="none"
              aria-hidden="true"
            >
              <path
                d="M12 32C24 26 36 16 48 6L52 9C41 21 29 30 16 36L12 32Z"
                fill="currentColor"
              />
              <path
                d="M52 32C40 26 28 16 16 6L12 9C23 21 35 30 48 36L52 32Z"
                fill="currentColor"
                opacity="0.82"
              />
              <path
                d="M32 5C28.5 8.5 28.5 14 32 17.5C29.8 14 29.8 8.5 32 5Z"
                fill="#F2E9D8"
              />
              <circle cx="32" cy="11.5" r="2.2" fill="#F2E9D8" />
            </svg>
            <span className="font-semibold tracking-wide text-[#E8DCC4]">
              سجل الفتوحات الإسلامية
            </span>
          </div>
        </div>

        {/* Focal Title Lockup on Right-Side Negative Space */}
        <div className="max-w-xl self-start">
          <h1 className="font-display text-4xl font-bold leading-tight text-[#F2E9D8] md:text-6xl" style={{ textWrap: 'balance' }}>
            سيف الله: فتوحات خالد بن الوليد
          </h1>

          <p className="mt-4 max-w-lg text-base leading-relaxed text-[#D6C7AA] md:text-lg">
            قد جيشك في ميدان المعركة، أصدر الأوامر للمشاة والرماة وفرسان الطليعة، وافتح الأقاليم من اليمامة حتى اليرموك.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-4">
            <button
              type="button"
              data-start="true"
              onClick={onStartCampaign}
              className="min-h-[48px] cursor-pointer rounded-md bg-[#C99738] px-8 py-3 text-base font-bold text-[#14110E] shadow-lg transition-transform duration-150 hover:bg-[#DBAA4A] active:scale-[0.98] whitespace-nowrap shrink-0"
            >
              {hasProgress ? 'متابعة الفتوحات' : 'ابدأ الحملة'}
            </button>

            {hasProgress && (
              <button
                type="button"
                onClick={onStartNewCampaign}
                className="min-h-[48px] cursor-pointer rounded-md border border-[#D4AF37]/45 bg-[#1D1813]/85 px-6 py-3 text-base font-semibold text-[#E8DCC4] transition-colors duration-150 hover:border-[#D4AF37] hover:bg-[#2A221B] whitespace-nowrap shrink-0"
              >
                حملة جديدة ({save.conqueredIds.length} / {TERRITORIES.length} مفتوحة)
              </button>
            )}
          </div>
        </div>

        {/* Clean single-line bottom control hint */}
        <div className="text-xs text-[#A8987C] md:text-sm">
          W/S/A/D قيادة حصان خالد · السحب للنظر · Space أو النقر ضربة السيف · ١-٤ اختيار الجنود · Q/E/R/T أوامر
        </div>
      </div>
    </main>
  );
}
