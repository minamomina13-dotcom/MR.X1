import React, { useEffect, useState } from 'react';
import { Award, Calendar, CheckCircle2, Clock, Crown, Flame, Gift, X } from 'lucide-react';
import {
  ACHIEVEMENTS,
  DAILY_MISSIONS,
  DAILY_REWARDS,
  STREAK_MILESTONES,
  getDailyLoginReward,
} from '../data/catalog';
import { getMsUntilNextUtcMidnight } from '../data/dynamicMissions';
import { soundEngine } from '../audio/soundEngine';
import { t } from '../i18n/translations';
import {
  getDailyStreakState,
  getTodayIsoDate,
  getWeeklyEventClaimToken,
  getWeeklyEventTarget,
  loadCachedLiveChallenge,
  loadWeeklyEventProgress,
  pruneEventTokens,
  saveCachedLiveChallenge,
} from '../utils/storage';
import type {
  LanguageCode,
  LiveChallengeResponse,
  PlayerProgress,
  WeeklyEventProgress,
} from '../types/game';
import { BackButton } from './BackButton';

function formatCountdown(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

interface MissionsRewardsModalProps {
  open: boolean;
  onClose: () => void;
  lang: LanguageCode;
  progress: PlayerProgress;
  onUpdateProgress: (updater: (prev: PlayerProgress) => PlayerProgress) => void;
  liveChallenge?: LiveChallengeResponse | null;
  weeklyEventProgress?: WeeklyEventProgress | null;
  onClaimWeeklyEvent?: (challenge: LiveChallengeResponse) => void;
}

export const MissionsRewardsModal: React.FC<MissionsRewardsModalProps> = ({
  open,
  onClose,
  lang,
  progress,
  onUpdateProgress,
  liveChallenge: propChallenge,
  weeklyEventProgress: propEventProgress,
  onClaimWeeklyEvent,
}) => {
  const [fallbackChallenge, setFallbackChallenge] = useState<LiveChallengeResponse | null>(() =>
    loadCachedLiveChallenge()
  );
  const [countdown, setCountdown] = useState(() => formatCountdown(getMsUntilNextUtcMidnight()));

  useEffect(() => {
    if (!open || propChallenge) return;
    fetch('/api/live-challenges')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: LiveChallengeResponse | null) => {
        if (data) {
          saveCachedLiveChallenge(data);
          setFallbackChallenge(data);
        }
      })
      .catch(() => {});
  }, [open, propChallenge]);

  useEffect(() => {
    if (!open) return;
    setCountdown(formatCountdown(getMsUntilNextUtcMidnight()));
    const timer = window.setInterval(() => {
      setCountdown(formatCountdown(getMsUntilNextUtcMidnight()));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [open]);

  const liveChallenge = propChallenge ?? fallbackChallenge;

  if (!open) return null;

  const today = getTodayIsoDate();
  const streakState = getDailyStreakState(progress.lastDailyClaimDate, progress.dailyStreak, today);
  const canClaimDaily = !streakState.claimedToday;
  const activeReward = getDailyLoginReward(streakState.nextStreakDay);
  const weekStartStreakDay = (streakState.weekNumber - 1) * 7 + 1;
  const milestoneMax = STREAK_MILESTONES[STREAK_MILESTONES.length - 1].day;
  const displayedStreak = streakState.claimedToday
    ? streakState.effectiveStreak
    : streakState.effectiveStreak;
  const milestonePct = Math.min(100, Math.round((displayedStreak / milestoneMax) * 100));

  const handleClaimDaily = () => {
    if (!canClaimDaily) return;
    soundEngine.playReward();
    onUpdateProgress((prev) => {
      const liveState = getDailyStreakState(prev.lastDailyClaimDate, prev.dailyStreak, today);
      if (liveState.claimedToday) return prev;
      const grant = getDailyLoginReward(liveState.nextStreakDay);
      return {
        ...prev,
        bones: prev.bones + grant.totalBones,
        dailyStreak: grant.day,
        lastDailyClaimDate: today,
      };
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/80 p-4">
      <div className="w-full max-w-3xl max-h-[94%] flex flex-col rounded-2xl bg-slate-900 border border-slate-800 text-slate-100 shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3.5 sm:py-4 border-b border-slate-800">
          <div className="flex items-center gap-2.5 min-w-0">
            <BackButton lang={lang} onClick={onClose} />
            <Gift className="w-5 h-5 text-amber-400 shrink-0" />
            <h2 className="text-lg sm:text-xl font-bold text-white truncate">{t(lang, 'navRewards')}</h2>
          </div>
          <button
            onClick={onClose}
            className="min-h-[40px] min-w-[40px] flex items-center justify-center rounded-lg border border-slate-700 text-slate-300 hover:bg-slate-800 hover:text-white"
            aria-label={t(lang, 'close')}
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-6 space-y-6">
          {/* Consecutive Daily Login Streak Bonus Tracker */}
          <section className="p-5 rounded-xl bg-slate-950/70 border border-slate-800 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-amber-500/15 border border-amber-500/40 flex items-center justify-center shrink-0">
                  <Calendar className="w-4 h-4 text-amber-400" />
                </div>
                <div>
                  <h3 className="text-base font-extrabold text-white">{t(lang, 'dailyRewardsTitle')}</h3>
                  <div className="text-[11px] text-slate-400">
                    {t(lang, 'streakWeekLabel')} {streakState.weekNumber} · {t(lang, 'streakLabel')}:{' '}
                    <strong className="font-mono-num text-amber-300">{displayedStreak}</strong>{' '}
                    {t(lang, 'consecutiveDaysLabel')}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-lg bg-amber-500/15 border border-amber-500/40 font-mono-num font-extrabold text-amber-300 inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5" />
                  {t(lang, 'streakMultiplierLabel')} x{activeReward.multiplier.toFixed(2).replace(/\.00$/, '')}
                </span>
                {!canClaimDaily && (
                  <span className="px-2.5 py-1 rounded-lg bg-slate-900 border border-slate-800 font-mono-num text-sky-300 inline-flex items-center gap-1">
                    <Clock className="w-3.5 h-3.5" />
                    {countdown}
                  </span>
                )}
              </div>
            </div>

            {streakState.missedDay && (
              <div className="px-3.5 py-2 rounded-lg bg-rose-500/15 border border-rose-500/40 text-xs font-medium text-rose-200">
                {t(lang, 'streakMissedReset')}
              </div>
            )}

            {/* 7-Day Escalating Cycle Cards */}
            <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
              {DAILY_REWARDS.map((r, idx) => {
                const absDay = weekStartStreakDay + idx;
                const dayReward = getDailyLoginReward(absDay);
                const isTodayClaim = idx === activeReward.cycleDayIndex && canClaimDaily;
                const isDone =
                  absDay <= streakState.effectiveStreak ||
                  (!canClaimDaily && idx === activeReward.cycleDayIndex);
                const isBigDay = r.day === 7 || dayReward.milestoneBonus > 0;

                return (
                  <div
                    key={r.day}
                    className={`relative p-2.5 rounded-xl border text-center transition-colors ${
                      isTodayClaim
                        ? 'border-amber-400 bg-amber-500/20 shadow-lg shadow-amber-500/15'
                        : isDone
                          ? 'border-emerald-500/45 bg-emerald-500/10'
                          : isBigDay
                            ? 'border-amber-500/35 bg-slate-900/90'
                            : 'border-slate-800 bg-slate-900/60'
                    }`}
                  >
                    {isBigDay && !isDone && (
                      <Crown className="w-3 h-3 text-amber-400 absolute top-1.5 end-1.5" />
                    )}
                    {isDone && (
                      <CheckCircle2 className="w-3 h-3 text-emerald-400 absolute top-1.5 end-1.5" />
                    )}
                    <div className="text-[10px] font-semibold text-slate-400">
                      {t(lang, 'dayLabel')} {absDay}
                    </div>
                    <div className="mt-1 text-xs font-mono-num font-extrabold text-amber-300">
                      +{dayReward.totalBones}
                    </div>
                    {dayReward.milestoneBonus > 0 ? (
                      <div className="mt-0.5 text-[9px] font-mono-num text-emerald-300 font-bold">
                        +{dayReward.milestoneBonus}★
                      </div>
                    ) : dayReward.multiplier > 1 ? (
                      <div className="mt-0.5 text-[9px] font-mono-num text-sky-300">
                        x{dayReward.multiplier}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>

            {/* Consecutive Milestone Bonus Track */}
            <div className="p-3 rounded-xl bg-slate-900/70 border border-slate-800/80 space-y-2.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="font-bold text-slate-200">{t(lang, 'streakMilestonesTitle')}</span>
                <span className="font-mono-num text-slate-400">
                  {Math.min(displayedStreak, milestoneMax)} / {milestoneMax}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 via-yellow-400 to-emerald-400 transition-all duration-300"
                  style={{ width: `${milestonePct}%` }}
                />
              </div>
              <div className="grid grid-cols-4 gap-2 text-center">
                {STREAK_MILESTONES.map((ms) => {
                  const reached = displayedStreak >= ms.day;
                  return (
                    <div
                      key={ms.day}
                      className={`py-1.5 px-2 rounded-lg border text-[10px] font-mono-num ${
                        reached
                          ? 'border-emerald-500/45 bg-emerald-500/15 text-emerald-300 font-bold'
                          : 'border-slate-800 bg-slate-950/60 text-slate-400'
                      }`}
                    >
                      <div>
                        {t(lang, 'dayLabel')} {ms.day}
                      </div>
                      <div className={reached ? 'text-emerald-300' : 'text-amber-300 font-bold'}>
                        +{ms.bonusBones}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>

            <button
              disabled={!canClaimDaily}
              onClick={handleClaimDaily}
              className={`w-full py-2.5 px-4 rounded-xl text-sm font-extrabold transition-colors ${
                canClaimDaily
                  ? 'bg-amber-500 hover:bg-amber-400 text-slate-950 shadow-lg shadow-amber-500/20'
                  : 'bg-slate-800 text-slate-400 cursor-not-allowed'
              }`}
            >
              {canClaimDaily
                ? `${t(lang, 'claimReward')} (+${activeReward.totalBones} ${t(lang, 'bones')}${
                    activeReward.milestoneBonus > 0
                      ? ` · +${activeReward.milestoneBonus} ${t(lang, 'milestoneBonusLabel')}`
                      : ''
                  })`
                : `${t(lang, 'claimedToday')} · ${t(lang, 'nextClaimIn')} ${countdown}`}
            </button>
          </section>

          {/* Periodic Live Challenge */}
          {liveChallenge && (() => {
            const targetInfo = getWeeklyEventTarget(liveChallenge);
            const evProgress = propEventProgress ?? loadWeeklyEventProgress(liveChallenge);
            const currentVal = evProgress?.progress ?? 0;
            const pct = Math.min(100, Math.round((currentVal / Math.max(1, targetInfo.target)) * 100));
            const claimToken = getWeeklyEventClaimToken(liveChallenge);
            const alreadyClaimed = progress.achievements.includes(claimToken);
            const canClaimEvent = !alreadyClaimed && currentVal >= targetInfo.target;
            const goalKey =
              targetInfo.kind === 'obstacles'
                ? 'eventProgressObstacles'
                : targetInfo.kind === 'distance'
                  ? 'eventProgressDistance'
                  : 'eventProgressScore';

            const handleClaimEvent = () => {
              if (!canClaimEvent) return;
              if (onClaimWeeklyEvent) {
                onClaimWeeklyEvent(liveChallenge);
                return;
              }
              soundEngine.playReward();
              onUpdateProgress((prev) => ({
                ...prev,
                bones: prev.bones + liveChallenge.activeEvent.rewardBones,
                achievements: pruneEventTokens(prev.achievements, claimToken),
              }));
            };

            return (
              <section
                className={`p-4 rounded-xl border space-y-3 ${
                  canClaimEvent
                    ? 'bg-amber-500/10 border-amber-500/60'
                    : 'bg-slate-950/60 border-slate-800'
                }`}
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="text-xs text-amber-400 flex items-center gap-1.5">
                      <Flame className="w-3.5 h-3.5" />
                      <span>
                        {t(lang, 'liveEventTitle')} · {liveChallenge.patchVersion}
                      </span>
                    </div>
                    <div className="mt-1 text-base font-bold text-white">
                      {t(lang, liveChallenge.activeEvent.titleKey)}
                    </div>
                    <div className="mt-0.5 text-xs text-slate-400">
                      {t(lang, goalKey).replace('{n}', targetInfo.target.toLocaleString())}
                    </div>
                  </div>
                  <div className="text-sm font-mono-num font-bold text-emerald-400">
                    +{liveChallenge.activeEvent.rewardBones} {t(lang, 'bones')}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs font-mono-num">
                    <span className="text-slate-400">{t(lang, `biome_${liveChallenge.activeEvent.biome}`)}</span>
                    <span className={alreadyClaimed || canClaimEvent ? 'text-emerald-400 font-bold' : 'text-amber-300'}>
                      {Math.min(currentVal, targetInfo.target).toLocaleString()} / {targetInfo.target.toLocaleString()}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-300 ${
                        alreadyClaimed ? 'bg-emerald-500' : canClaimEvent ? 'bg-amber-400' : 'bg-amber-500'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>

                {alreadyClaimed ? (
                  <div className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-400">
                    <CheckCircle2 className="w-4 h-4" /> {t(lang, 'eventClaimed')}
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={!canClaimEvent}
                    onClick={handleClaimEvent}
                    className={`w-full py-2.5 px-4 rounded-xl text-sm font-bold transition-colors ${
                      canClaimEvent
                        ? 'bg-amber-500 hover:bg-amber-400 text-slate-950'
                        : 'bg-slate-800/70 text-slate-400 cursor-not-allowed'
                    }`}
                  >
                    {canClaimEvent
                      ? `${t(lang, 'claimEventReward')} (+${liveChallenge.activeEvent.rewardBones} ${t(lang, 'bones')})`
                      : `${pct}% · ${t(lang, 'claimEventReward')}`}
                  </button>
                )}
              </section>
            );
          })()}

          {/* Daily Missions */}
          <section className="space-y-3">
            <h3 className="text-base font-bold text-white">{t(lang, 'dailyMissionsTitle')}</h3>
            <div className="space-y-2.5">
              {DAILY_MISSIONS.map((m) => {
                const done = progress.completedMissions.includes(m.id);
                let current = 0;
                if (m.type === 'jumps') current = progress.dailyMissionStats.jumps;
                if (m.type === 'obstacles') current = progress.dailyMissionStats.obstacles;
                if (m.type === 'bones') current = progress.dailyMissionStats.bones;
                if (m.type === 'score') current = progress.dailyMissionStats.bestRunScore;
                if (m.type === 'runs') current = progress.dailyMissionStats.runs;
                const pct = Math.min(100, Math.round((current / m.target) * 100));

                return (
                  <div
                    key={m.id}
                    className="p-3.5 rounded-xl border border-slate-800 bg-slate-950/50 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-3">
                      <span className="text-sm font-medium text-white">{t(lang, m.id)}</span>
                      <span className="text-xs font-mono-num text-amber-400 shrink-0">
                        {done ? (
                          <span className="inline-flex items-center gap-1 text-emerald-400">
                            <CheckCircle2 className="w-3.5 h-3.5" /> {t(lang, 'completed')}
                          </span>
                        ) : (
                          `${Math.min(current, m.target)} / ${m.target} · +${m.rewardBones}`
                        )}
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${done ? 'bg-emerald-500' : 'bg-amber-500'}`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Achievements */}
          <section className="space-y-3">
            <div className="flex items-center gap-2">
              <Award className="w-4 h-4 text-amber-400" />
              <h3 className="text-base font-bold text-white">{t(lang, 'achievementsTitle')}</h3>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {ACHIEVEMENTS.map((a) => {
                const unlocked = progress.achievements.includes(a.id);
                return (
                  <div
                    key={a.id}
                    className={`p-3.5 rounded-xl border flex items-center justify-between gap-3 ${
                      unlocked
                        ? 'border-emerald-500/50 bg-emerald-500/10'
                        : 'border-slate-800 bg-slate-950/50'
                    }`}
                  >
                    <span className="text-xs font-semibold text-white">{t(lang, a.id)}</span>
                    <span
                      className={`text-xs font-mono-num shrink-0 ${
                        unlocked ? 'text-emerald-400 font-bold' : 'text-slate-400'
                      }`}
                    >
                      {unlocked ? t(lang, 'completed') : `+${a.rewardBones}`}
                    </span>
                  </div>
                );
              })}
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
