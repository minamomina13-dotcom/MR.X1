import type {
  DogBreedDef,
  ShopItem,
  MissionDef,
  AchievementDef,
  SupporterPack,
  DifficultyLevel,
  PowerupUpgradeDef,
  PowerupUpgradeId,
} from '../types/game';

export const DOG_BREEDS: DogBreedDef[] = [
  { id: 'golden', coat: '#E59A38', belly: '#FCE4B8', ear: '#B46918', muzzle: '#FFF4DC', price: 0 },
  { id: 'corgi', coat: '#D97724', belly: '#FFFFFF', ear: '#B45309', muzzle: '#FFFFFF', price: 150 },
  { id: 'shiba', coat: '#EA7B2D', belly: '#FEF3C7', ear: '#9A3412', muzzle: '#FFFBEB', price: 250 },
  { id: 'dalmatian', coat: '#F8FAFC', belly: '#FFFFFF', ear: '#1E293B', muzzle: '#F1F5F9', spots: true, price: 350 },
  { id: 'husky', coat: '#64748B', belly: '#F8FAFC', ear: '#334155', muzzle: '#FFFFFF', price: 450 },
  { id: 'shepherd', coat: '#A16207', belly: '#FDE68A', ear: '#292524', muzzle: '#292524', price: 550 },
];

export const SHOP_ITEMS: ShopItem[] = [
  // Collars
  { id: 'collar_red', category: 'collar', price: 0, color: '#EF4444' },
  { id: 'collar_amber', category: 'collar', price: 80, color: '#F59E0B' },
  { id: 'collar_teal', category: 'collar', price: 120, color: '#14B8A6' },
  { id: 'collar_indigo', category: 'collar', price: 160, color: '#6366F1' },
  { id: 'collar_emerald', category: 'collar', price: 220, color: '#10B981' },

  // Accessories
  { id: 'acc_none', category: 'accessory', price: 0, color: '#94A3B8' },
  { id: 'acc_bandana', category: 'accessory', price: 100, color: '#F43F5E' },
  { id: 'acc_shades', category: 'accessory', price: 180, color: '#0F172A', accent: '#38BDF8' },
  { id: 'acc_cap', category: 'accessory', price: 240, color: '#2563EB', accent: '#FBBF24' },
  { id: 'acc_cape', category: 'accessory', price: 350, color: '#DC2626', accent: '#F59E0B' },
  { id: 'acc_crown', category: 'accessory', price: 600, color: '#FBBF24', accent: '#FEF08A' },

  // Trails
  { id: 'trail_dust', category: 'trail', price: 0, color: '#E2E8F0' },
  { id: 'trail_gold', category: 'trail', price: 150, color: '#FBBF24' },
  { id: 'trail_leaf', category: 'trail', price: 200, color: '#34D399' },
  { id: 'trail_comet', category: 'trail', price: 320, color: '#38BDF8' },
  { id: 'trail_rainbow', category: 'trail', price: 500, color: '#F472B6' },
];

export const DIFFICULTY_CONFIG: Record<
  DifficultyLevel,
  {
    baseSpeed: number;
    maxSpeed: number;
    speedRamp: number;
    spawnIntervalMin: number;
    spawnIntervalMax: number;
    scoreMultiplier: number;
    flyingObstacleChance: number;
    defaultBiome: 'park' | 'canyon' | 'night';
  }
> = {
  easy: {
    baseSpeed: 370,
    maxSpeed: 580,
    speedRamp: 5,
    spawnIntervalMin: 1.25,
    spawnIntervalMax: 1.95,
    scoreMultiplier: 1.0,
    flyingObstacleChance: 0.12,
    defaultBiome: 'park',
  },
  normal: {
    baseSpeed: 450,
    maxSpeed: 740,
    speedRamp: 8,
    spawnIntervalMin: 0.95,
    spawnIntervalMax: 1.55,
    scoreMultiplier: 1.35,
    flyingObstacleChance: 0.22,
    defaultBiome: 'park',
  },
  hard: {
    baseSpeed: 540,
    maxSpeed: 880,
    speedRamp: 11,
    spawnIntervalMin: 0.78,
    spawnIntervalMax: 1.28,
    scoreMultiplier: 1.8,
    flyingObstacleChance: 0.3,
    defaultBiome: 'canyon',
  },
  extreme: {
    baseSpeed: 640,
    maxSpeed: 1020,
    speedRamp: 14,
    spawnIntervalMin: 0.62,
    spawnIntervalMax: 1.05,
    scoreMultiplier: 2.5,
    flyingObstacleChance: 0.38,
    defaultBiome: 'night',
  },
};

export const DAILY_REWARDS = [
  { day: 1, bones: 75 },
  { day: 2, bones: 120 },
  { day: 3, bones: 175 },
  { day: 4, bones: 225 },
  { day: 5, bones: 300 },
  { day: 6, bones: 400 },
  { day: 7, bones: 600 },
];

export const STREAK_MILESTONES = [
  { day: 3, bonusBones: 50 },
  { day: 7, bonusBones: 250 },
  { day: 14, bonusBones: 500 },
  { day: 30, bonusBones: 1000 },
];

export function getStreakMultiplier(streakDay: number): number {
  if (streakDay >= 22) return 2.0;
  if (streakDay >= 15) return 1.5;
  if (streakDay >= 8) return 1.25;
  return 1.0;
}

export function getDailyLoginReward(streakDay: number): {
  day: number;
  cycleDayIndex: number;
  baseBones: number;
  multiplier: number;
  scaledBones: number;
  milestoneBonus: number;
  totalBones: number;
} {
  const safeDay = Math.max(1, streakDay);
  const cycleDayIndex = (safeDay - 1) % DAILY_REWARDS.length;
  const baseBones = DAILY_REWARDS[cycleDayIndex].bones;
  const multiplier = getStreakMultiplier(safeDay);
  const scaledBones = Math.round(baseBones * multiplier);
  const milestone = STREAK_MILESTONES.find((m) => m.day === safeDay);
  const milestoneBonus = milestone ? milestone.bonusBones : 0;
  return {
    day: safeDay,
    cycleDayIndex,
    baseBones,
    multiplier,
    scaledBones,
    milestoneBonus,
    totalBones: scaledBones + milestoneBonus,
  };
}

export const DAILY_MISSIONS: MissionDef[] = [
  { id: 'mission_jumps_25', type: 'jumps', target: 25, rewardBones: 80 },
  { id: 'mission_obstacles_20', type: 'obstacles', target: 20, rewardBones: 110 },
  { id: 'mission_bones_30', type: 'bones', target: 30, rewardBones: 130 },
  { id: 'mission_score_800', type: 'score', target: 800, rewardBones: 160 },
  { id: 'mission_runs_3', type: 'runs', target: 3, rewardBones: 120 },
];

export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'ach_first_run', metric: 'totalRuns', threshold: 1, rewardBones: 50 },
  { id: 'ach_jumper_100', metric: 'totalJumps', threshold: 100, rewardBones: 150 },
  { id: 'ach_hurdler_150', metric: 'totalObstaclesCleared', threshold: 150, rewardBones: 220 },
  { id: 'ach_score_1500', metric: 'bestScore', threshold: 1500, rewardBones: 300 },
  { id: 'ach_collector_5', metric: 'unlockedCount', threshold: 6, rewardBones: 250 },
  { id: 'ach_streak_3', metric: 'dailyStreak', threshold: 3, rewardBones: 200 },
];

export const SUPPORTER_PACKS: SupporterPack[] = [
  { id: 'pack_starter_bones', priceUsd: 1.99, bones: 600, adFree: false, tier: 'supporter' },
  { id: 'pack_adfree_vip', priceUsd: 4.99, bones: 1500, adFree: true, tier: 'vip' },
  { id: 'pack_champion_chest', priceUsd: 9.99, bones: 4500, adFree: true, tier: 'champion' },
];

export const POWERUP_UPGRADES: PowerupUpgradeDef[] = [
  { id: 'magnet', maxLevel: 3, costs: [130, 260, 460] },
  { id: 'shield', maxLevel: 3, costs: [160, 320, 560] },
  { id: 'dash', maxLevel: 3, costs: [140, 280, 500] },
  { id: 'fever', maxLevel: 3, costs: [150, 300, 520] },
];

export function getUpgradeToken(id: PowerupUpgradeId, level: number): string {
  return `upg_${id}_${level}`;
}

export function getPowerupLevel(unlockedItems: string[], id: PowerupUpgradeId): number {
  for (let lv = 3; lv >= 1; lv--) {
    if (unlockedItems.includes(getUpgradeToken(id, lv))) return lv;
  }
  return 0;
}

export function getPowerupStatsAtLevels(levels: {
  dashLv: number;
  shieldLv: number;
  magnetLv: number;
  feverLv: number;
}) {
  const dashLv = Math.max(0, Math.min(3, levels.dashLv));
  const shieldLv = Math.max(0, Math.min(3, levels.shieldLv));
  const magnetLv = Math.max(0, Math.min(3, levels.magnetLv));
  const feverLv = Math.max(0, Math.min(3, levels.feverLv));
  return {
    dashLv,
    shieldLv,
    magnetLv,
    feverLv,
    dashDuration: [0.75, 0.95, 1.15, 1.4][dashLv],
    dashCooldown: [8.5, 6.8, 5.4, 4.0][dashLv],
    dashSmashBonus: [35, 50, 65, 90][dashLv],
    shieldMaxHits: shieldLv >= 3 ? 2 : 1,
    shieldInvulnAfterBreak: [1.0, 1.5, 2.0, 2.6][shieldLv],
    shieldShockwave: shieldLv >= 1,
    startWithShield: shieldLv >= 2,
    magnetDuration: [6.5, 9.0, 11.5, 15.0][magnetLv],
    magnetRadius: [260, 330, 400, 480][magnetLv],
    feverDuration: [6.5, 8.0, 9.5, 11.5][feverLv],
    feverChargeMult: [1.0, 1.2, 1.4, 1.65][feverLv],
  };
}

export function getPowerupStats(unlockedItems: string[]) {
  return getPowerupStatsAtLevels({
    dashLv: getPowerupLevel(unlockedItems, 'dash'),
    shieldLv: getPowerupLevel(unlockedItems, 'shield'),
    magnetLv: getPowerupLevel(unlockedItems, 'magnet'),
    feverLv: getPowerupLevel(unlockedItems, 'fever'),
  });
}

export function getAffordableUpgradesCount(unlockedItems: string[], bones: number): number {
  let count = 0;
  for (const u of POWERUP_UPGRADES) {
    const lv = getPowerupLevel(unlockedItems, u.id);
    if (lv < u.maxLevel && bones >= u.costs[lv]) {
      count++;
    }
  }
  return count;
}
