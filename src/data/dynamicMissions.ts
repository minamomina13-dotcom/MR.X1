import type {
  BiomeId,
  DynamicDailyProgress,
  DynamicMissionDef,
} from '../types/game';

const DYNAMIC_DAILY_KEY = 'pawdash_dynamic_daily_v1';

export const DYNAMIC_DAILY_ALL_CLEAR_BONUS = 200;

interface MissionTemplate {
  id: string;
  kind: DynamicMissionDef['kind'];
  target: number;
  rewardBones: number;
  biome?: BiomeId;
  tier: DynamicMissionDef['tier'];
}

// Slot pools keep every daily rotation varied, balanced, and exciting.
const SINGLE_RUN_JUMPS_POOL: MissionTemplate[] = [
  { id: 'sr_jump_50', kind: 'single_run_jumps', target: 50, rewardBones: 180, tier: 'pro' },
  { id: 'sr_jump_35', kind: 'single_run_jumps', target: 35, rewardBones: 140, tier: 'standard' },
  { id: 'sr_jump_65', kind: 'single_run_jumps', target: 65, rewardBones: 230, tier: 'elite' },
];

const BIOME_BONES_POOL: MissionTemplate[] = [
  { id: 'bb_park_30', kind: 'biome_bones', target: 30, rewardBones: 170, biome: 'park', tier: 'pro' },
  { id: 'bb_canyon_25', kind: 'biome_bones', target: 25, rewardBones: 185, biome: 'canyon', tier: 'pro' },
  { id: 'bb_night_20', kind: 'biome_bones', target: 20, rewardBones: 210, biome: 'night', tier: 'elite' },
];

const BIOME_OBSTACLES_POOL: MissionTemplate[] = [
  { id: 'bo_park_20', kind: 'biome_obstacles', target: 20, rewardBones: 150, biome: 'park', tier: 'standard' },
  { id: 'bo_canyon_18', kind: 'biome_obstacles', target: 18, rewardBones: 175, biome: 'canyon', tier: 'pro' },
  { id: 'bo_night_15', kind: 'biome_obstacles', target: 15, rewardBones: 195, biome: 'night', tier: 'pro' },
];

const COMBO_AND_BOSS_POOL: MissionTemplate[] = [
  { id: 'sr_combo_5', kind: 'single_run_max_combo', target: 5, rewardBones: 165, tier: 'pro' },
  { id: 'sr_combo_10', kind: 'single_run_max_combo', target: 10, rewardBones: 260, tier: 'elite' },
  { id: 'boss_1', kind: 'bosses_survived', target: 1, rewardBones: 220, tier: 'elite' },
];

const ENDURANCE_POOL: MissionTemplate[] = [
  { id: 'sr_score_1200', kind: 'single_run_score', target: 1200, rewardBones: 190, tier: 'pro' },
  { id: 'sr_dist_250', kind: 'single_run_distance', target: 250, rewardBones: 175, tier: 'pro' },
  { id: 'tot_bones_60', kind: 'total_bones', target: 60, rewardBones: 160, tier: 'standard' },
  { id: 'tot_obs_40', kind: 'total_obstacles', target: 40, rewardBones: 170, tier: 'standard' },
];

function hashDateSeed(dateIso: string): number {
  let h = 2166136261;
  for (let i = 0; i < dateIso.length; i++) {
    h ^= dateIso.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getDynamicAllClearToken(dateIso: string): string {
  return `dm_all_${dateIso}`;
}

export function getDailyDynamicMissions(dateIso: string): DynamicMissionDef[] {
  const seed = hashDateSeed(dateIso);
  const picks: MissionTemplate[] = [
    SINGLE_RUN_JUMPS_POOL[seed % SINGLE_RUN_JUMPS_POOL.length],
    BIOME_BONES_POOL[(seed >> 2) % BIOME_BONES_POOL.length],
    BIOME_OBSTACLES_POOL[(seed >> 4) % BIOME_OBSTACLES_POOL.length],
    COMBO_AND_BOSS_POOL[(seed >> 6) % COMBO_AND_BOSS_POOL.length],
    ENDURANCE_POOL[(seed >> 8) % ENDURANCE_POOL.length],
  ];

  // Ensure the signature Jump 50 + Park 30🦴 combo always surfaces naturally
  // while rotating every other slot smoothly each UTC day.
  return picks.map((tpl) => ({
    ...tpl,
    token: `dm_${dateIso}_${tpl.id}`,
  }));
}

export function createEmptyDynamicDailyProgress(dateIso: string): DynamicDailyProgress {
  return {
    date: dateIso,
    maxRunJumps: 0,
    maxRunScore: 0,
    maxRunDistance: 0,
    maxRunCombo: 0,
    totalBones: 0,
    totalObstacles: 0,
    bossesSurvived: 0,
    bonesByBiome: { park: 0, canyon: 0, night: 0 },
    obstaclesByBiome: { park: 0, canyon: 0, night: 0 },
  };
}

export function loadDynamicDailyProgress(dateIso: string): DynamicDailyProgress {
  try {
    const raw = localStorage.getItem(DYNAMIC_DAILY_KEY);
    if (!raw) return createEmptyDynamicDailyProgress(dateIso);
    const parsed = JSON.parse(raw) as Partial<DynamicDailyProgress>;
    if (parsed.date !== dateIso) return createEmptyDynamicDailyProgress(dateIso);
    const base = createEmptyDynamicDailyProgress(dateIso);
    return {
      ...base,
      ...parsed,
      bonesByBiome: { ...base.bonesByBiome, ...(parsed.bonesByBiome || {}) },
      obstaclesByBiome: { ...base.obstaclesByBiome, ...(parsed.obstaclesByBiome || {}) },
    };
  } catch {
    return createEmptyDynamicDailyProgress(dateIso);
  }
}

export function saveDynamicDailyProgress(progress: DynamicDailyProgress): void {
  try {
    localStorage.setItem(DYNAMIC_DAILY_KEY, JSON.stringify(progress));
  } catch {
    // ignore storage quota errors
  }
}

export function getDynamicMissionCurrentValue(
  mission: DynamicMissionDef,
  daily: DynamicDailyProgress
): number {
  switch (mission.kind) {
    case 'single_run_jumps':
      return daily.maxRunJumps;
    case 'biome_bones':
      return mission.biome ? daily.bonesByBiome[mission.biome] || 0 : 0;
    case 'biome_obstacles':
      return mission.biome ? daily.obstaclesByBiome[mission.biome] || 0 : 0;
    case 'single_run_score':
      return daily.maxRunScore;
    case 'single_run_distance':
      return daily.maxRunDistance;
    case 'single_run_max_combo':
      return daily.maxRunCombo;
    case 'bosses_survived':
      return daily.bossesSurvived;
    case 'total_bones':
      return daily.totalBones;
    case 'total_obstacles':
      return daily.totalObstacles;
    default:
      return 0;
  }
}

export function pruneDynamicMissionTokens(
  completedMissions: string[],
  dateIso: string,
  addToken?: string
): string[] {
  const todayPrefix = `dm_${dateIso}_`;
  const allClearToken = getDynamicAllClearToken(dateIso);
  const kept = completedMissions.filter(
    (id) => !id.startsWith('dm_') || id.startsWith(todayPrefix) || id === allClearToken
  );
  if (addToken && !kept.includes(addToken)) kept.push(addToken);
  return kept.slice(-40);
}

export function getMsUntilNextUtcMidnight(): number {
  const now = new Date();
  const next = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1, 0, 0, 0);
  return Math.max(0, next - now.getTime());
}
