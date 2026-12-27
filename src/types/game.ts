export type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';

export type DifficultyLevel = 'easy' | 'normal' | 'hard' | 'extreme';

export type LanguageCode = 'ar' | 'en' | 'fr' | 'es';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type DogBreedId = 'golden' | 'husky' | 'shiba' | 'dalmatian' | 'corgi' | 'shepherd';

export type ShopCategory = 'breed' | 'collar' | 'accessory' | 'trail';

export type BiomeId = 'park' | 'canyon' | 'night';

export type PowerupUpgradeId = 'magnet' | 'shield' | 'dash' | 'fever';

export interface PowerupUpgradeDef {
  id: PowerupUpgradeId;
  maxLevel: number;
  costs: number[]; // index 0 = Lv 1 cost, 1 = Lv 2 cost, 2 = Lv 3 cost
}

export interface DogBreedDef {
  id: DogBreedId;
  coat: string;
  belly: string;
  ear: string;
  muzzle: string;
  spots?: boolean;
  price: number;
}

export interface ShopItem {
  id: string;
  category: ShopCategory;
  price: number;
  color: string;
  accent?: string;
}

export interface MissionDef {
  id: string;
  type: 'jumps' | 'obstacles' | 'bones' | 'score' | 'runs';
  target: number;
  rewardBones: number;
}

export interface AchievementDef {
  id: string;
  metric: 'bestScore' | 'totalRuns' | 'totalJumps' | 'totalObstaclesCleared' | 'unlockedCount' | 'dailyStreak';
  threshold: number;
  rewardBones: number;
}

export interface SupporterPack {
  id: string;
  priceUsd: number;
  bones: number;
  adFree: boolean;
  tier: string;
}

export interface DailyMissionStats {
  date: string;
  jumps: number;
  obstacles: number;
  bones: number;
  runs: number;
  bestRunScore: number;
}

export type DynamicMissionKind =
  | 'single_run_jumps'
  | 'biome_bones'
  | 'biome_obstacles'
  | 'single_run_score'
  | 'single_run_distance'
  | 'single_run_max_combo'
  | 'bosses_survived'
  | 'total_bones'
  | 'total_obstacles';

export interface DynamicMissionDef {
  id: string;
  token: string;
  kind: DynamicMissionKind;
  target: number;
  rewardBones: number;
  biome?: BiomeId;
  tier: 'standard' | 'pro' | 'elite';
}

export interface DynamicDailyProgress {
  date: string;
  maxRunJumps: number;
  maxRunScore: number;
  maxRunDistance: number;
  maxRunCombo: number;
  totalBones: number;
  totalObstacles: number;
  bossesSurvived: number;
  bonesByBiome: Record<BiomeId, number>;
  obstaclesByBiome: Record<BiomeId, number>;
}

export interface PlayerProgress {
  displayName: string;
  bones: number;
  bestScore: number;
  bestDistance: number;
  bestByDifficulty: Record<DifficultyLevel, number>;
  totalRuns: number;
  totalJumps: number;
  totalObstaclesCleared: number;
  selectedBreed: DogBreedId;
  selectedCollar: string;
  selectedAccessory: string;
  selectedTrail: string;
  unlockedItems: string[];
  achievements: string[];
  completedMissions: string[];
  dailyMissionStats: DailyMissionStats;
  dailyStreak: number;
  lastDailyClaimDate: string;
  adFreeUnlocked: boolean;
  supporterTier: string;
  lastSyncedAt: string | null;
}

export interface AppSettings {
  language: LanguageCode;
  masterVolume: number;
  sfxVolume: number;
  musicVolume: number;
  muted: boolean;
  graphicsQuality: GraphicsQuality;
  reducedMotion: boolean;
  difficulty: DifficultyLevel;
  autoRestartOnLoss: boolean;
}

export interface RunSummary {
  score: number;
  distance: number;
  bonesEarned: number;
  obstaclesCleared: number;
  jumpsCount: number;
  bossesSurvived?: number;
  difficulty: DifficultyLevel;
  isNewRecord: boolean;
  newlyCompletedMissions: string[];
  newlyUnlockedAchievements: string[];
  weeklyEventReady?: boolean;
}

export interface WeeklyEventProgress {
  weekNumber: number;
  eventId: string;
  progress: number;
  updatedAt: string;
}

export interface UnlockToast {
  id: string;
  kind: 'record' | 'mission' | 'achievement' | 'event' | 'boss';
  title: string;
  subtitle?: string;
}

export interface LeaderboardEntry {
  id: string;
  uid: string;
  playerName: string;
  score: number;
  distance: number;
  difficulty: DifficultyLevel;
  breed: string;
  accessory: string;
  shareQuote: string;
  updatedAt?: string;
  isLocal?: boolean;
}

export interface LiveChallengeResponse {
  patchVersion: string;
  weekNumber: number;
  activeEvent: {
    id: string;
    titleKey: string;
    rewardBones: number;
    targetScore?: number;
    targetObstacles?: number;
    targetDistance?: number;
    biome: 'park' | 'canyon' | 'night';
  };
  nextRotationIso: string;
}

export interface SupportTicket {
  id: string;
  uid: string;
  subject: string;
  message: string;
  category: 'billing' | 'technical' | 'sync' | 'gameplay' | 'other';
  severity: 'low' | 'medium' | 'high' | 'critical';
  urgentEscalation: boolean;
  status: 'open' | 'auto_triaged' | 'resolved';
  triageSummary: string;
  createdAt?: string;
}
