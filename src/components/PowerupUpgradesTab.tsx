import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bone,
  Check,
  Flame,
  Lock,
  Magnet,
  Shield,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  POWERUP_UPGRADES,
  getPowerupLevel,
  getPowerupStatsAtLevels,
} from '../data/catalog';
import { t } from '../i18n/translations';
import type { LanguageCode, PlayerProgress, PowerupUpgradeId } from '../types/game';

interface PowerupUpgradesTabProps {
  lang: LanguageCode;
  progress: PlayerProgress;
  onUpgrade: (id: PowerupUpgradeId) => void;
}

interface StatRow {
  label: string;
  current: string;
  next?: string;
}

export const PowerupUpgradesTab: React.FC<PowerupUpgradesTabProps> = ({
  lang,
  progress,
  onUpgrade,
}) => {
  const [justUpgraded, setJustUpgraded] = useState<PowerupUpgradeId | null>(null);
  const isRtl = lang === 'ar';
  const ArrowIcon = isRtl ? ArrowLeft : ArrowRight;

  const levels = {
    dashLv: getPowerupLevel(progress.unlockedItems, 'dash'),
    shieldLv: getPowerupLevel(progress.unlockedItems, 'shield'),
    magnetLv: getPowerupLevel(progress.unlockedItems, 'magnet'),
    feverLv: getPowerupLevel(progress.unlockedItems, 'fever'),
  };

  const totalLevels = levels.dashLv + levels.shieldLv + levels.magnetLv + levels.feverLv;
  const maxTotalLevels = POWERUP_UPGRADES.reduce((acc, u) => acc + u.maxLevel, 0);
  const overallPct = Math.round((totalLevels / maxTotalLevels) * 100);

  const handleBuy = (id: PowerupUpgradeId) => {
    onUpgrade(id);
    setJustUpgraded(id);
    window.setTimeout(() => {
      setJustUpgraded((curr) => (curr === id ? null : curr));
    }, 1100);
  };

  const getVisuals = (id: PowerupUpgradeId) => {
    switch (id) {
      case 'magnet':
        return {
          icon: <Magnet className="w-5 h-5 text-emerald-300" />,
          iconBox: 'border-emerald-500/40 bg-emerald-500/15',
          bar: 'bg-emerald-400',
          borderActive: 'border-emerald-500/45',
          perkColor: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/30',
        };
      case 'shield':
        return {
          icon: <Shield className="w-5 h-5 text-sky-300" />,
          iconBox: 'border-sky-500/40 bg-sky-500/15',
          bar: 'bg-sky-400',
          borderActive: 'border-sky-500/45',
          perkColor: 'text-sky-300 bg-sky-500/10 border-sky-500/30',
        };
      case 'dash':
        return {
          icon: <Zap className="w-5 h-5 text-amber-300" />,
          iconBox: 'border-amber-500/40 bg-amber-500/15',
          bar: 'bg-amber-400',
          borderActive: 'border-amber-500/45',
          perkColor: 'text-amber-300 bg-amber-500/10 border-amber-500/30',
        };
      case 'fever':
        return {
          icon: <Flame className="w-5 h-5 text-orange-300" />,
          iconBox: 'border-orange-500/40 bg-orange-500/15',
          bar: 'bg-orange-400',
          borderActive: 'border-orange-500/45',
          perkColor: 'text-orange-300 bg-orange-500/10 border-orange-500/30',
        };
    }
  };

  const getStatRowsAndPerk = (id: PowerupUpgradeId, lv: number): { rows: StatRow[]; perk?: string } => {
    const maxed = lv >= 3;
    const curStats = getPowerupStatsAtLevels({
      dashLv: id === 'dash' ? lv : levels.dashLv,
      shieldLv: id === 'shield' ? lv : levels.shieldLv,
      magnetLv: id === 'magnet' ? lv : levels.magnetLv,
      feverLv: id === 'fever' ? lv : levels.feverLv,
    });
    const nextStats = maxed
      ? curStats
      : getPowerupStatsAtLevels({
          dashLv: id === 'dash' ? lv + 1 : levels.dashLv,
          shieldLv: id === 'shield' ? lv + 1 : levels.shieldLv,
          magnetLv: id === 'magnet' ? lv + 1 : levels.magnetLv,
          feverLv: id === 'fever' ? lv + 1 : levels.feverLv,
        });

    if (id === 'magnet') {
      return {
        rows: [
          {
            label: t(lang, 'statDuration'),
            current: `${curStats.magnetDuration.toFixed(1)}s`,
            next: maxed ? undefined : `${nextStats.magnetDuration.toFixed(1)}s`,
          },
          {
            label: t(lang, 'statRadius'),
            current: `${curStats.magnetRadius}px`,
            next: maxed ? undefined : `${nextStats.magnetRadius}px`,
          },
        ],
        perk: t(lang, 'perkAutoPull'),
      };
    }

    if (id === 'shield') {
      const curHits =
        curStats.shieldMaxHits > 1
          ? `${curStats.shieldMaxHits} ${t(lang, 'statHitsUnit')}`
          : `1 ${t(lang, 'statHitSingle')}`;
      const nextHits =
        nextStats.shieldMaxHits > 1
          ? `${nextStats.shieldMaxHits} ${t(lang, 'statHitsUnit')}`
          : `1 ${t(lang, 'statHitSingle')}`;
      const perk =
        lv >= 3 || (!maxed && lv === 2)
          ? t(lang, 'perkReinforcedShield')
          : lv === 1
            ? t(lang, 'perkStartShield')
            : t(lang, 'perkShockwave');
      return {
        rows: [
          {
            label: t(lang, 'statShieldHits'),
            current: curHits,
            next: maxed || curHits === nextHits ? undefined : nextHits,
          },
          {
            label: t(lang, 'statGrace'),
            current: `${curStats.shieldInvulnAfterBreak.toFixed(1)}s`,
            next: maxed ? undefined : `${nextStats.shieldInvulnAfterBreak.toFixed(1)}s`,
          },
        ],
        perk,
      };
    }

    if (id === 'dash') {
      return {
        rows: [
          {
            label: t(lang, 'statCooldown'),
            current: `${curStats.dashCooldown.toFixed(1)}s`,
            next: maxed ? undefined : `${nextStats.dashCooldown.toFixed(1)}s`,
          },
          {
            label: t(lang, 'statDuration'),
            current: `${curStats.dashDuration.toFixed(2)}s`,
            next: maxed ? undefined : `${nextStats.dashDuration.toFixed(2)}s`,
          },
          {
            label: t(lang, 'statSmashBonus'),
            current: `+${curStats.dashSmashBonus}`,
            next: maxed ? undefined : `+${nextStats.dashSmashBonus}`,
          },
        ],
        perk: t(lang, 'perkFastSmash'),
      };
    }

    return {
      rows: [
        {
          label: t(lang, 'statDuration'),
          current: `${curStats.feverDuration.toFixed(1)}s`,
          next: maxed ? undefined : `${nextStats.feverDuration.toFixed(1)}s`,
        },
        {
          label: t(lang, 'statChargeRate'),
          current: `x${curStats.feverChargeMult.toFixed(2)}`,
          next: maxed ? undefined : `x${nextStats.feverChargeMult.toFixed(2)}`,
        },
      ],
      perk: t(lang, 'perkFeverDouble'),
    };
  };

  return (
    <div className="space-y-4">
      {/* Workshop Summary Header */}
      <div className="rounded-xl border border-slate-800 bg-gradient-to-br from-slate-950 via-slate-900/90 to-slate-950 p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-amber-400 shrink-0" />
            <h3 className="text-sm font-bold text-white truncate">
              {t(lang, 'upgradesWorkshopTitle')}
            </h3>
          </div>
          <p className="mt-0.5 text-xs text-slate-400">
            {t(lang, 'upgradesWorkshopDesc')}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="min-w-[120px]">
            <div className="flex items-center justify-between text-[11px] font-semibold mb-1">
              <span className="text-slate-400">{t(lang, 'totalPowerLabel')}</span>
              <span className="font-mono-num text-amber-300">
                {totalLevels}/{maxTotalLevels}
              </span>
            </div>
            <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
              <div
                className="h-full rounded-full bg-gradient-to-r from-amber-500 via-yellow-300 to-emerald-400 transition-all duration-300"
                style={{ width: `${overallPct}%` }}
              />
            </div>
          </div>
        </div>
      </div>

      {/* 2x2 Permanent Upgrades Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {POWERUP_UPGRADES.map((u) => {
          const lv = getPowerupLevel(progress.unlockedItems, u.id);
          const maxed = lv >= u.maxLevel;
          const cost = maxed ? 0 : u.costs[lv];
          const canAfford = !maxed && progress.bones >= cost;
          const vis = getVisuals(u.id);
          const { rows, perk } = getStatRowsAndPerk(u.id, lv);
          const flashed = justUpgraded === u.id;

          return (
            <div
              key={u.id}
              className={`rounded-xl border p-4 flex flex-col gap-3 transition-all duration-200 bg-slate-950/70 ${
                flashed
                  ? 'border-emerald-400 ring-1 ring-emerald-400/50 bg-emerald-950/20'
                  : maxed
                    ? 'border-emerald-500/35'
                    : canAfford
                      ? `${vis.borderActive} hover:bg-slate-950`
                      : 'border-slate-800'
              }`}
            >
              {/* Card Header */}
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-xl border flex items-center justify-center shrink-0 ${vis.iconBox}`}
                  >
                    {vis.icon}
                  </div>
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-sm font-bold text-white">
                        {t(lang, `upg_${u.id}_title`)}
                      </span>
                      {perk && (
                        <span
                          className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md border ${vis.perkColor}`}
                        >
                          {perk}
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-400 leading-snug">
                      {t(lang, `upg_${u.id}_desc`)}
                    </p>
                  </div>
                </div>
              </div>

              {/* Level Pips */}
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 flex-1">
                  {[1, 2, 3].map((step) => (
                    <span
                      key={step}
                      className={`h-2 flex-1 rounded-full transition-colors duration-300 ${
                        step <= lv ? vis.bar : 'bg-slate-800'
                      }`}
                    />
                  ))}
                </div>
                <span className="text-[11px] font-mono-num font-bold text-slate-300 shrink-0">
                  {t(lang, 'levelLabel')} {lv}/{u.maxLevel}
                </span>
              </div>

              {/* Before -> After Stat Rows */}
              <div className="rounded-lg bg-slate-900/80 border border-slate-800/90 px-3 py-2 space-y-1.5">
                {rows.map((row) => (
                  <div
                    key={row.label}
                    className="flex items-center justify-between gap-2 text-[11px]"
                  >
                    <span className="text-slate-400 truncate">{row.label}</span>
                    <span className="inline-flex items-center gap-1.5 font-mono-num font-bold shrink-0">
                      <span className={row.next ? 'text-slate-300' : 'text-emerald-300'}>
                        {row.current}
                      </span>
                      {row.next && (
                        <>
                          <ArrowIcon className="w-3 h-3 text-slate-500" />
                          <span className="text-emerald-400">{row.next}</span>
                        </>
                      )}
                    </span>
                  </div>
                ))}
              </div>

              {/* CTA */}
              <div className="mt-auto pt-0.5">
                <button
                  type="button"
                  disabled={maxed || !canAfford}
                  onClick={() => handleBuy(u.id)}
                  className={`w-full min-h-[38px] px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors ${
                    flashed
                      ? 'bg-emerald-500 text-slate-950'
                      : maxed
                        ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/35 cursor-default'
                        : canAfford
                          ? 'bg-amber-500 text-slate-950 hover:bg-amber-400 active:scale-[0.98]'
                          : 'bg-slate-800/70 text-slate-400 border border-slate-700/60 cursor-not-allowed'
                  }`}
                >
                  {flashed ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{t(lang, 'upgradePurchased')}</span>
                    </>
                  ) : maxed ? (
                    <>
                      <Check className="w-3.5 h-3.5" />
                      <span>{t(lang, 'maxLevel')}</span>
                    </>
                  ) : canAfford ? (
                    <>
                      <span>{t(lang, 'upgradeBtn')}</span>
                      <span className="inline-flex items-center gap-1 font-mono-num opacity-90">
                        · <Bone className="w-3.5 h-3.5" /> {cost}
                      </span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-3.5 h-3.5" />
                      <span className="font-mono-num">{cost}</span>
                      <span className="opacity-80">{t(lang, 'bones')}</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};
