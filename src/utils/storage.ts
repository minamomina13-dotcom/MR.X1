import { ACHIEVEMENTS, DAILY_MISSIONS } from '../data/catalog';
import type {
  AppSettings,
  LeaderboardEntry,
  LiveChallengeResponse,
  PlayerProgress,
  WeeklyEventProgress,
} from '../types/game';

const PROGRESS_KEY = 'pawdash_progress_v1';
const SETTINGS_KEY = 'pawdash_settings_v1';
const LOCAL_LEADERBOARD_KEY = 'pawdash_offline_leaderboard_v1';
const WEEKLY_EVENT_CACHE_KEY = 'pawdash_weekly_event_cache_v1';
const WEEKLY_EVENT_PROGRESS_KEY = 'pawdash_weekly_event_progress_v1';

export function getTodayIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function getYesterdayIsoDate(todayIso: string): string {
  const [y, m, d] = todayIso.split('-').map(Number);
  const dt = new Date(Date.UTC(y, (m || 1) - 1, (d || 1) - 1));
  return dt.toISOString().slice(0, 10);
}

export function getDailyStreakState(
  lastDailyClaimDate: string,
  storedStreak: number,
  todayIso: string = getTodayIsoDate()
): {
  claimedToday: boolean;
  isConsecutive: boolean;
  missedDay: boolean;
  effectiveStreak: number;
  nextStreakDay: number;
  weekNumber: number;
} {
  const claimedToday = lastDailyClaimDate === todayIso;
  const yesterdayIso = getYesterdayIsoDate(todayIso);
  const isConsecutive = Boolean(lastDailyClaimDate) && lastDailyClaimDate === yesterdayIso;
  const missedDay = Boolean(lastDailyClaimDate) && !claimedToday && !isConsecutive && storedStreak > 0;
  const effectiveStreak = claimedToday || isConsecutive ? Math.max(0, storedStreak) : 0;
  const nextStreakDay = claimedToday ? Math.max(1, effectiveStreak) : effectiveStreak + 1;
  const weekNumber = Math.floor((nextStreakDay - 1) / 7) + 1;
  return {
    claimedToday,
    isConsecutive,
    missedDay,
    effectiveStreak,
    nextStreakDay,
    weekNumber,
  };
}

export function createDefaultProgress(): PlayerProgress {
  const today = getTodayIsoDate();
  return {
    displayName: 'بطل باو',
    bones: 120,
    bestScore: 0,
    bestDistance: 0,
    bestByDifficulty: { easy: 0, normal: 0, hard: 0, extreme: 0 },
    totalRuns: 0,
    totalJumps: 0,
    totalObstaclesCleared: 0,
    selectedBreed: 'golden',
    selectedCollar: 'collar_red',
    selectedAccessory: 'acc_none',
    selectedTrail: 'trail_dust',
    unlockedItems: ['golden', 'collar_red', 'acc_none', 'trail_dust'],
    achievements: [],
    completedMissions: [],
    dailyMissionStats: {
      date: today,
      jumps: 0,
      obstacles: 0,
      bones: 0,
      runs: 0,
      bestRunScore: 0,
    },
    dailyStreak: 0,
    lastDailyClaimDate: '',
    adFreeUnlocked: false,
    supporterTier: 'free',
    lastSyncedAt: null,
  };
}

export function createDefaultSettings(): AppSettings {
  return {
    language: 'ar',
    masterVolume: 0.75,
    sfxVolume: 0.85,
    musicVolume: 0.45,
    muted: false,
    graphicsQuality: 'high',
    reducedMotion: false,
    difficulty: 'normal',
    autoRestartOnLoss: true,
  };
}

export function loadLocalProgress(): PlayerProgress {
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) return createDefaultProgress();
    const parsed = JSON.parse(raw) as Partial<PlayerProgress>;
    const base = createDefaultProgress();
    const today = getTodayIsoDate();
    const missionStats =
      parsed.dailyMissionStats && parsed.dailyMissionStats.date === today
        ? parsed.dailyMissionStats
        : base.dailyMissionStats;
    const completedMissions =
      parsed.dailyMissionStats?.date === today && Array.isArray(parsed.completedMissions)
        ? parsed.completedMissions
        : [];
    return {
      ...base,
      ...parsed,
      bestByDifficulty: { ...base.bestByDifficulty, ...(parsed.bestByDifficulty || {}) },
      dailyMissionStats: missionStats,
      completedMissions,
    };
  } catch {
    return createDefaultProgress();
  }
}

export function saveLocalProgress(progress: PlayerProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota failures
  }
}

export function loadLocalSettings(): AppSettings {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (!raw) return createDefaultSettings();
    return { ...createDefaultSettings(), ...JSON.parse(raw) };
  } catch {
    return createDefaultSettings();
  }
}

export function saveLocalSettings(settings: AppSettings): void {
  try {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // ignore
  }
}

export function loadOfflineLeaderboard(): LeaderboardEntry[] {
  try {
    const raw = localStorage.getItem(LOCAL_LEADERBOARD_KEY);
    if (!raw) return [];
    return JSON.parse(raw) as LeaderboardEntry[];
  } catch {
    return [];
  }
}

export function saveOfflineLeaderboardEntry(entry: LeaderboardEntry): LeaderboardEntry[] {
  const current = loadOfflineLeaderboard();
  const next = [entry, ...current]
    .sort((a, b) => b.score - a.score)
    .slice(0, 20);
  try {
    localStorage.setItem(LOCAL_LEADERBOARD_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

export function mergeCloudAndLocalProgress(
  local: PlayerProgress,
  cloud: Partial<PlayerProgress> | null
): PlayerProgress {
  if (!cloud) return local;
  const unlockedSet = new Set([
    ...local.unlockedItems,
    ...(cloud.unlockedItems ?? []),
  ]);
  const achSet = new Set([...local.achievements, ...(cloud.achievements ?? [])]);
  const missionSet = new Set([
    ...local.completedMissions,
    ...(cloud.completedMissions ?? []),
  ]);
  return {
    ...local,
    displayName: cloud.displayName || local.displayName,
    bones: Math.max(local.bones, cloud.bones ?? 0),
    bestScore: Math.max(local.bestScore, cloud.bestScore ?? 0),
    bestDistance: Math.max(local.bestDistance, cloud.bestDistance ?? 0),
    totalRuns: Math.max(local.totalRuns, cloud.totalRuns ?? 0),
    totalJumps: Math.max(local.totalJumps, cloud.totalJumps ?? 0),
    totalObstaclesCleared: Math.max(
      local.totalObstaclesCleared,
      cloud.totalObstaclesCleared ?? 0
    ),
    selectedBreed: local.selectedBreed || cloud.selectedBreed || 'golden',
    selectedCollar: local.selectedCollar || cloud.selectedCollar || 'collar_red',
    selectedAccessory: local.selectedAccessory || cloud.selectedAccessory || 'acc_none',
    selectedTrail: local.selectedTrail || cloud.selectedTrail || 'trail_dust',
    unlockedItems: Array.from(unlockedSet),
    achievements: Array.from(achSet),
    completedMissions: Array.from(missionSet),
    dailyStreak: Math.max(local.dailyStreak, cloud.dailyStreak ?? 0),
    lastDailyClaimDate:
      (cloud.lastDailyClaimDate ?? '') > local.lastDailyClaimDate
        ? (cloud.lastDailyClaimDate ?? '')
        : local.lastDailyClaimDate,
    adFreeUnlocked: local.adFreeUnlocked || Boolean(cloud.adFreeUnlocked),
    supporterTier:
      local.supporterTier !== 'free' ? local.supporterTier : cloud.supporterTier || 'free',
    lastSyncedAt: new Date().toISOString(),
  };
}

export function evaluateMissionsAndAchievements(progress: PlayerProgress): {
  updated: PlayerProgress;
  newlyCompletedMissions: string[];
  newlyUnlockedAchievements: string[];
  bonusBones: number;
} {
  let bonusBones = 0;
  const newlyCompletedMissions: string[] = [];
  const newlyUnlockedAchievements: string[] = [];
  const completedMissions = new Set(progress.completedMissions);
  const achievements = new Set(progress.achievements);

  for (const m of DAILY_MISSIONS) {
    if (completedMissions.has(m.id)) continue;
    let val = 0;
    if (m.type === 'jumps') val = progress.dailyMissionStats.jumps;
    if (m.type === 'obstacles') val = progress.dailyMissionStats.obstacles;
    if (m.type === 'bones') val = progress.dailyMissionStats.bones;
    if (m.type === 'score') val = progress.dailyMissionStats.bestRunScore;
    if (m.type === 'runs') val = progress.dailyMissionStats.runs;
    if (val >= m.target) {
      completedMissions.add(m.id);
      newlyCompletedMissions.push(m.id);
      bonusBones += m.rewardBones;
    }
  }

  for (const a of ACHIEVEMENTS) {
    if (achievements.has(a.id)) continue;
    let val = 0;
    if (a.metric === 'totalRuns') val = progress.totalRuns;
    if (a.metric === 'totalJumps') val = progress.totalJumps;
    if (a.metric === 'totalObstaclesCleared') val = progress.totalObstaclesCleared;
    if (a.metric === 'bestScore') val = progress.bestScore;
    if (a.metric === 'unlockedCount') {
      val = progress.unlockedItems.filter((id) => !id.startsWith('upg_')).length;
    }
    if (a.metric === 'dailyStreak') val = progress.dailyStreak;
    if (val >= a.threshold) {
      achievements.add(a.id);
      newlyUnlockedAchievements.push(a.id);
      bonusBones += a.rewardBones;
    }
  }

  return {
    updated: {
      ...progress,
      bones: progress.bones + bonusBones,
      completedMissions: Array.from(completedMissions),
      achievements: Array.from(achievements),
    },
    newlyCompletedMissions,
    newlyUnlockedAchievements,
    bonusBones,
  };
}

export function getWeeklyEventClaimToken(event: LiveChallengeResponse): string {
  return `ev_${event.weekNumber}_${event.activeEvent.id}`;
}

export function getWeeklyEventTarget(event: LiveChallengeResponse): {
  kind: 'score' | 'obstacles' | 'distance';
  target: number;
} {
  if (typeof event.activeEvent.targetObstacles === 'number') {
    return { kind: 'obstacles', target: event.activeEvent.targetObstacles };
  }
  if (typeof event.activeEvent.targetDistance === 'number') {
    return { kind: 'distance', target: event.activeEvent.targetDistance };
  }
  return { kind: 'score', target: event.activeEvent.targetScore ?? 1200 };
}

export function loadCachedLiveChallenge(): LiveChallengeResponse | null {
  try {
    const raw = localStorage.getItem(WEEKLY_EVENT_CACHE_KEY);
    return raw ? (JSON.parse(raw) as LiveChallengeResponse) : null;
  } catch {
    return null;
  }
}

export function saveCachedLiveChallenge(challenge: LiveChallengeResponse): void {
  try {
    localStorage.setItem(WEEKLY_EVENT_CACHE_KEY, JSON.stringify(challenge));
  } catch {
    // ignore
  }
}

export function loadWeeklyEventProgress(challenge: LiveChallengeResponse | null): WeeklyEventProgress | null {
  try {
    const raw = localStorage.getItem(WEEKLY_EVENT_PROGRESS_KEY);
    const parsed = raw ? (JSON.parse(raw) as WeeklyEventProgress) : null;
    if (!challenge) return parsed;
    if (
      parsed &&
      parsed.weekNumber === challenge.weekNumber &&
      parsed.eventId === challenge.activeEvent.id
    ) {
      return parsed;
    }
    return {
      weekNumber: challenge.weekNumber,
      eventId: challenge.activeEvent.id,
      progress: 0,
      updatedAt: new Date().toISOString(),
    };
  } catch {
    return null;
  }
}

export function saveWeeklyEventProgress(state: WeeklyEventProgress): void {
  try {
    localStorage.setItem(WEEKLY_EVENT_PROGRESS_KEY, JSON.stringify(state));
  } catch {
    // ignore
  }
}

export function pruneEventTokens(achievements: string[], keepLatestToken: string): string[] {
  const normal = achievements.filter((id) => !id.startsWith('ev_'));
  const evs = achievements.filter((id) => id.startsWith('ev_') && id !== keepLatestToken);
  return [...normal, ...evs.slice(-6), keepLatestToken].slice(0, 40);
}

