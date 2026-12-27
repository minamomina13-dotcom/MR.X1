import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { soundEngine } from '../audio/soundEngine';
import { t } from '../i18n/translations';
import type { LanguageCode } from '../types/game';

interface NonIntrusiveAdBannerProps {
  lang: LanguageCode;
  adFreeUnlocked: boolean;
  onGrantReward: (bones: number) => void;
}

export const NonIntrusiveAdBanner: React.FC<NonIntrusiveAdBannerProps> = ({
  lang,
  adFreeUnlocked,
  onGrantReward,
}) => {
  const [claimed, setClaimed] = useState(false);

  if (adFreeUnlocked) return null;

  const handleClaim = () => {
    if (claimed) return;
    setClaimed(true);
    soundEngine.playReward();
    onGrantReward(50);
  };

  return (
    <div className="mt-4 p-3.5 rounded-xl bg-slate-950/80 border border-slate-800 flex flex-wrap items-center justify-between gap-3 text-start">
      <div className="min-w-0">
        <div className="text-xs font-semibold text-slate-200 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-amber-400 shrink-0" />
          <span>{t(lang, 'sponsorCardTitle')}</span>
        </div>
        <p className="text-[11px] text-slate-400 mt-0.5">{t(lang, 'sponsorCardDesc')}</p>
      </div>
      <button
        type="button"
        disabled={claimed}
        onClick={handleClaim}
        className={`px-3 py-1.5 rounded-lg text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
          claimed
            ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/40'
            : 'bg-slate-800 hover:bg-slate-700 text-amber-400'
        }`}
      >
        {claimed ? t(lang, 'sponsorClaimed') : t(lang, 'claimSponsorBones')}
      </button>
    </div>
  );
};
