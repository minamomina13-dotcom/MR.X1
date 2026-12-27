import React, { useEffect, useState } from 'react';
import {
  ArrowUp,
  Bone,
  CheckCircle2,
  Clock,
  Flame,
  Gift,
  MapPin,
  Shield,
  Sparkles,
  Target,
  Trophy,
  X,
  Zap,
} from 'lucide-react';
import {
  DYNAMIC_DAILY_ALL_CLEAR_BONUS,
  getDynamicAllClearToken,
  getDynamicMissionCurrentValue,
  getMsUntilNextUtcMidnight,
} from '../data/dynamicMissions';
import { t } from '../i18n/translations';
import type {
  DynamicDailyProgress,
  DynamicMissionDef,
  LanguageCode,
  PlayerProgress,
} from '../types/game';
import { BackButton } from './BackButton';

interface DailyMissionsPanelProps {
  open: boolean;
  onClose: () => void;
  lang: LanguageCode;
  todayIso: string;
  missions: DynamicMissionDef[];
  dailyProgress: DynamicDailyProgress;
  progress: PlayerProgress;
  onClaimMission: (mission: DynamicMissionDef) => void;
  onClaimAllClearBonus: () => void;
}

function formatCountdown(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatMissionLabel(lang: LanguageCode, mission: DynamicMissionDef): string {
  const tpl = t(lang, `dm_${mission.kind}`);
  const biomeLabel = mission.biome ? t(lang, `biome_${mission.biome}`) : '';
  return tpl
    .replace('{n}', mission.target.toLocaleString())
    .replace('{biome}', biomeLabel);
}

function getMissionIcon(kind: DynamicMissionDef['kind']) {
  switch (kind) {
    case 'single_run_jumps':
      return <ArrowUp className="w-5 h-5 text-sky-400" />;
    case 'biome_bones':
    case 'total_bones':
      return <Bone className="w-5 h-5 text-amber-400" />;
    case 'biome_obstacles':
    case 'total_obstacles':
      return <Shield className="w-5 h-5 text-emerald-400" />;
    case 'single_run_max_combo':
      return <Flame className="w-5 h-5 text-orange-400" />;
    case 'bosses_survived':
      return <Zap className="w-5 h-5 text-rose-400" />;
    case 'single_run_score':
      return <Trophy className="w-5 h-5 text-amber-300" />;
    default:
      return <Sparkles className="w-5 h-5 text-cyan-400" />;
  }
}

function getBiomeBadgeClass(biome: NonNullable<DynamicMissionDef['biome']>): string {
  if (biome === 'canyon') return 'border-orange-500/40 bg-orange-500/15 text-orange-300';
  if (biome === 'night') return 'border-indigo-400/40 bg-indigo-500/15 text-indigo-300';
  return 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300';
}

function getTierBadgeClass(tier: DynamicMissionDef['tier']): string {
  if (tier === 'elite') return 'text-fuchsia-300 border-fuchsia-500/40 bg-fuchsia-500/10';
  if (tier === 'pro') return 'text-amber-300 border-amber-500/40 bg-amber-500/10';
  return 'text-slate-300 border-slate-700 bg-slate-800/60';
}

export const DailyMissionsPanel: React.FC<DailyMissionsPanelProps> = ({
  open,
  onClose,
  lang,
  todayIso,
  missions,
  dailyProgress,
  progress,
  onClaimMission,
  onClaimAllClearBonus,
}) => {
  const [countdown, setCountdown] = useState(() => formatCountdown(getMsUntilNextUtcMidnight()));

  useEffect(() => {
    if (!open) return;
    setCountdown(formatCountdown(getMsUntilNextUtcMidnight()));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(getMsUntilNextUtcMidnight()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  if (!open) return null;

  const claimedCount = missions.filter((m) => progress.completedMissions.includes(m.token)).length;
  const readyCount = missions.filter((m) => {
    const claimed = progress.completedMissions.includes(m.token);
    return !claimed && getDynamicMissionCurrentValue(m, dailyProgress) >= m.target;
  }).length;
  const allClaimed = missions.length > 0 && claimedCount === missions.length;
  const allClearToken = getDynamicAllClearToken(todayIso);
  const allClearClaimed = progress.completedMissions.includes(allClearToken);
  const canClaimAllClear = allClaimed && !allClearClaimed;
  const totalRewardPool =
    missions.reduce((acc, m) => acc + m.rewardBones, 0) + DYNAMIC_DAILY_ALL_CLEAR_BONUS;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-3 sm:p-4">
      <div className="w-full max-w-3xl max-h-[94%] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800 bg-slate-950/50">
          <div className="flex items-center gap-3 min-w-0">
            <BackButton lang={lang} onClick={onClose} />
            <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 hidden sm:flex items-center justify-center shrink-0">
              <Target className="w-5 h-5 text-amber-400" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base sm:text-xl font-extrabold text-white truncate">
                {t(lang, 'dailyPanelTitle')}
              </h2>
              <p className="text-[11px] sm:text-xs text-slate-400 truncate">{t(lang, 'dailyPanelSubtitle')}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white transition-colors shrink-0"
            aria-label={t(lang, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Summary & Reset Strip */}
        <div className="px-5 sm:px-6 py-3 border-b border-slate-800/80 bg-slate-950/35 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <span className="font-mono-num font-bold text-white">
              {claimedCount} / {missions.length} {t(lang, 'completed')}
            </span>
            {readyCount > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-amber-300 font-bold">
                {readyCount} {t(lang, 'readyToClaim')}
              </span>
            )}
            <span className="text-slate-400 font-mono-num">
              {t(lang, 'bones')}: <strong className="text-amber-400">+{totalRewardPool}</strong>
            </span>
          </div>
          <div className="inline-flex items-center gap-1.5 text-slate-300 font-mono-num">
            <Clock className="w-3.5 h-3.5 text-sky-400" />
            <span>{t(lang, 'resetsIn')}:</span>
            <strong className="text-sky-300">{countdown}</strong>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-4">
          {/* Dynamic Mission Cards */}
          <div className="space-y-3">
            {missions.map((mission) => {
              const current = getDynamicMissionCurrentValue(mission, dailyProgress);
              const pct = Math.min(100, Math.round((current / Math.max(1, mission.target)) * 100));
              const claimed = progress.completedMissions.includes(mission.token);
              const ready = !claimed && current >= mission.target;

              return (
                <div
                  key={mission.token}
                  className={`p-4 rounded-xl border transition-colors ${
                    ready
                      ? 'border-amber-400/70 bg-amber-500/10'
                      : claimed
                        ? 'border-emerald-500/40 bg-emerald-500/5'
                        : 'border-slate-800 bg-slate-950/60'
                  }`}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0 flex-1">
                      <div className="w-10 h-10 rounded-xl bg-slate-900 border border-slate-800 flex items-center justify-center shrink-0">
                        {getMissionIcon(mission.kind)}
                      </div>
                      <div className="min-w-0 flex-1 space-y-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-bold text-white">
                            {formatMissionLabel(lang, mission)}
                          </span>
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-bold border ${getTierBadgeClass(mission.tier)}`}
                          >
                            {t(lang, `dmTier_${mission.tier}`)}
                          </span>
                          {mission.biome && (
                            <span
                              className={`px-2 py-0.5 rounded text-[10px] font-bold border inline-flex items-center gap-1 ${getBiomeBadgeClass(mission.biome)}`}
                            >
                              <MapPin className="w-2.5 h-2.5" />
                              {t(lang, `biome_${mission.biome}`)}
                            </span>
                          )}
                        </div>

                        <div className="space-y-1">
                          <div className="flex items-center justify-between text-[11px] font-mono-num">
                            <span className={ready || claimed ? 'text-emerald-300 font-bold' : 'text-slate-400'}>
                              {Math.min(current, mission.target).toLocaleString()} / {mission.target.toLocaleString()}
                            </span>
                            <span className="text-amber-400 font-bold">
                              +{mission.rewardBones} {t(lang, 'bones')}
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full transition-all duration-300 ${
                                claimed
                                  ? 'bg-emerald-500'
                                  : ready
                                    ? 'bg-gradient-to-r from-amber-400 to-yellow-200'
                                    : 'bg-amber-500'
                              }`}
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="sm:shrink-0 flex justify-end">
                      {claimed ? (
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/15 border border-emerald-500/40 text-xs font-bold text-emerald-300">
                          <CheckCircle2 className="w-4 h-4" />
                          {t(lang, 'claimedLabel')}
                        </span>
                      ) : ready ? (
                        <button
                          type="button"
                          onClick={() => onClaimMission(mission)}
                          className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 text-xs font-extrabold whitespace-nowrap shadow-lg shadow-amber-500/20 transition-all"
                        >
                          {t(lang, 'claimMissionBonus')} (+{mission.rewardBones})
                        </button>
                      ) : (
                        <span className="px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 text-xs font-mono-num font-bold text-slate-400">
                          {pct}%
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* All-Clear Bonus Chest */}
          <div
            className={`p-4 sm:p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              canClaimAllClear
                ? 'border-amber-400 bg-gradient-to-r from-amber-500/20 via-orange-500/15 to-amber-500/20'
                : allClearClaimed
                  ? 'border-emerald-500/40 bg-emerald-500/10'
                  : 'border-slate-800 bg-slate-950/60'
            }`}
          >
            <div className="flex items-start gap-3">
              <div className="w-11 h-11 rounded-xl bg-amber-500/20 border border-amber-400/50 flex items-center justify-center shrink-0">
                <Gift className="w-5 h-5 text-amber-300" />
              </div>
              <div>
                <div className="text-sm sm:text-base font-extrabold text-white">
                  {t(lang, 'allClearBonusTitle')}
                </div>
                <p className="text-xs text-slate-300 mt-0.5">{t(lang, 'allClearBonusDesc')}</p>
              </div>
            </div>

            {allClearClaimed ? (
              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/20 border border-emerald-500/40 text-xs font-bold text-emerald-300 whitespace-nowrap shrink-0">
                <CheckCircle2 className="w-4 h-4" />
                {t(lang, 'allClearClaimed')}
              </span>
            ) : (
              <button
                type="button"
                disabled={!canClaimAllClear}
                onClick={onClaimAllClearBonus}
                className={`px-4 py-2.5 rounded-xl text-xs font-extrabold whitespace-nowrap shrink-0 transition-colors ${
                  canClaimAllClear
                    ? 'bg-amber-400 hover:bg-amber-300 text-slate-950 shadow-lg shadow-amber-500/25'
                    : 'bg-slate-800 text-slate-400 cursor-not-allowed'
                }`}
              >
                {t(lang, 'claimAllClearBonus')} (+{DYNAMIC_DAILY_ALL_CLEAR_BONUS})
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
