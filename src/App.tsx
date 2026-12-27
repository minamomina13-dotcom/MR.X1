import React, { Component, useCallback, useEffect, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  ArrowDown,
  ArrowUp,
  Award,
  CheckCircle2,
  Download,
  Flame,
  Gift,
  LifeBuoy,
  Magnet,
  Pause,
  Play,
  Radio,
  RotateCcw,
  Settings,
  Shield,
  ShoppingBag,
  Smartphone,
  Sparkles,
  Target,
  Trophy,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  Zap,
} from 'lucide-react';
import { DIFFICULTY_CONFIG, getAffordableUpgradesCount } from './data/catalog';
import {
  auth,
  loadCloudProfile,
  saveCloudProfile,
  signInWithGoogle,
  signOutUser,
  testFirestoreConnection,
} from './firebase';
import { soundEngine } from './audio/soundEngine';
import { t } from './i18n/translations';
import { useOnlineStatus } from './hooks/useOnlineStatus';
import { usePWAInstall } from './hooks/usePWAInstall';
import {
  evaluateMissionsAndAchievements,
  getTodayIsoDate,
  getWeeklyEventClaimToken,
  getWeeklyEventTarget,
  loadCachedLiveChallenge,
  loadLocalProgress,
  loadLocalSettings,
  loadWeeklyEventProgress,
  mergeCloudAndLocalProgress,
  pruneEventTokens,
  saveCachedLiveChallenge,
  saveLocalProgress,
  saveLocalSettings,
  saveOfflineLeaderboardEntry,
  saveWeeklyEventProgress,
} from './utils/storage';
import {
  DYNAMIC_DAILY_ALL_CLEAR_BONUS,
  getDailyDynamicMissions,
  getDynamicAllClearToken,
  getDynamicMissionCurrentValue,
  loadDynamicDailyProgress,
  pruneDynamicMissionTokens,
  saveDynamicDailyProgress,
} from './data/dynamicMissions';
import type {
  AppSettings,
  BiomeId,
  DifficultyLevel,
  DynamicDailyProgress,
  DynamicMissionDef,
  GameState,
  LiveChallengeResponse,
  PlayerProgress,
  RunSummary,
  UnlockToast,
  WeeklyEventProgress,
} from './types/game';
import { DogPreviewSVG } from './components/DogPreviewSVG';
import { RunnerCanvas, type LiveHudSnapshot } from './components/RunnerCanvas';
import { BackButton } from './components/BackButton';
import { CustomizeShopModal, type ShopTabId } from './components/CustomizeShopModal';
import { DailyMissionsPanel } from './components/DailyMissionsPanel';
import { LeaderboardShareModal } from './components/LeaderboardShareModal';
import { MissionsRewardsModal } from './components/MissionsRewardsModal';
import { SettingsModal } from './components/SettingsModal';
import { SupportModal } from './components/SupportModal';
import { NonIntrusiveAdBanner } from './components/NonIntrusiveAdBanner';

const TITLE_BACKDROP_SRC = '/src/assets/images/pawdash_title_coastal_1796916939084.jpg';

class ErrorBoundary extends Component<
  { children: React.ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }
  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }
  render() {
    if (this.state.hasError) {
      return (
        <div className="h-[100dvh] w-screen bg-slate-950 text-slate-100 flex flex-col items-center justify-center p-6 text-center">
          <h1 className="text-xl font-bold text-amber-400">PawDash</h1>
          <p className="mt-2 text-sm text-slate-400 max-w-md">{this.state.message}</p>
          <button
            onClick={() => window.location.reload()}
            className="mt-4 px-4 py-2 rounded-lg bg-amber-500 text-slate-950 text-sm font-bold"
          >
            Reload
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

type ModalType = 'shop' | 'missions' | 'leaderboard' | 'rewards' | 'settings' | 'support' | null;

function PawDashApp() {
  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [runKey, setRunKey] = useState(1);
  const [progress, setProgress] = useState<PlayerProgress>(() => loadLocalProgress());
  const [settings, setSettings] = useState<AppSettings>(() => loadLocalSettings());
  const [activeModal, setActiveModal] = useState<ModalType>(null);
  const [shopInitialTab, setShopInitialTab] = useState<ShopTabId>('breed');
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [hud, setHud] = useState<LiveHudSnapshot>({
    score: 0,
    distance: 0,
    bones: 0,
    combo: 0,
    obstaclesCleared: 0,
    biome: 'park',
    hasShield: false,
    shieldCharges: 0,
    magnetTime: 0,
    fever: 0,
    feverActive: false,
    dashCooldownPct: 0,
    dashing: false,
    barkCooldownPct: 0,
    barking: false,
    bossActive: false,
    bossTimeRatio: 0,
  });

  const [liveChallenge, setLiveChallenge] = useState<LiveChallengeResponse | null>(() =>
    loadCachedLiveChallenge()
  );
  const [weeklyEventProgress, setWeeklyEventProgress] = useState<WeeklyEventProgress | null>(() =>
    loadWeeklyEventProgress(loadCachedLiveChallenge())
  );
  const [todayIso, setTodayIso] = useState<string>(() => getTodayIsoDate());
  const [dynamicDailyProgress, setDynamicDailyProgress] = useState<DynamicDailyProgress>(() =>
    loadDynamicDailyProgress(getTodayIsoDate())
  );
  const dynamicMissions = getDailyDynamicMissions(todayIso);
  const [unlockToasts, setUnlockToasts] = useState<UnlockToast[]>([]);
  const toastTimersRef = useRef<number[]>([]);

  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, install: installPWA } = usePWAInstall();

  // Horizontal / Landscape orientation state
  const [viewportInfo, setViewportInfo] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight : 720,
    isPortrait: typeof window !== 'undefined' ? window.innerHeight > window.innerWidth : false,
    isCoarse:
      typeof window !== 'undefined' ? window.matchMedia('(pointer: coarse)').matches : false,
  }));
  const [landscapeOverride, setLandscapeOverride] = useState<'auto' | 'on' | 'off'>('auto');

  useEffect(() => {
    const updateViewport = () => {
      setViewportInfo({
        width: window.innerWidth,
        height: window.innerHeight,
        isPortrait: window.innerHeight > window.innerWidth,
        isCoarse: window.matchMedia('(pointer: coarse)').matches,
      });
    };
    window.addEventListener('resize', updateViewport);
    window.addEventListener('orientationchange', updateViewport);
    return () => {
      window.removeEventListener('resize', updateViewport);
      window.removeEventListener('orientationchange', updateViewport);
    };
  }, []);

  const isRotatedLandscape =
    viewportInfo.isPortrait &&
    (landscapeOverride === 'on' || (landscapeOverride === 'auto' && viewportInfo.isCoarse));

  // Auto-restart gameplay upon loss
  const [autoRetryActive, setAutoRetryActive] = useState(false);
  const autoRetryTimerRef = useRef<number | null>(null);
  const lossTimestampRef = useRef<number>(0);

  const controlBridgeRef = useRef<{
    triggerJump: () => void;
    setSlide: (active: boolean) => void;
    triggerDash: () => void;
    triggerBark: () => void;
  } | null>(null);

  const lang = settings.language;

  // Sync HTML dir/lang with chosen language
  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  }, [lang]);

  // Persist local settings & update audio engine
  useEffect(() => {
    saveLocalSettings(settings);
    soundEngine.updateSettings(settings);
  }, [settings]);

  // Persist local progress
  useEffect(() => {
    saveLocalProgress(progress);
  }, [progress]);

  // Fetch & cache live weekly challenge
  useEffect(() => {
    if (!isOnline) return;
    fetch('/api/live-challenges')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: LiveChallengeResponse | null) => {
        if (!data) return;
        saveCachedLiveChallenge(data);
        setLiveChallenge(data);
        setWeeklyEventProgress(loadWeeklyEventProgress(data));
      })
      .catch(() => {});
  }, [isOnline]);

  useEffect(() => {
    return () => {
      toastTimersRef.current.forEach((id) => window.clearTimeout(id));
      toastTimersRef.current = [];
    };
  }, []);

  const pushToast = useCallback((toast: UnlockToast) => {
    setUnlockToasts((prev) => {
      if (prev.some((item) => item.id === toast.id)) return prev;
      return [...prev.slice(-3), toast];
    });
    const timer = window.setTimeout(() => {
      setUnlockToasts((prev) => prev.filter((item) => item.id !== toast.id));
    }, 3600);
    toastTimersRef.current.push(timer);
  }, []);

  // Boot Firestore connection check & Auth listener
  useEffect(() => {
    testFirestoreConnection().catch(() => {});
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthReady(true);
      if (nextUser && navigator.onLine) {
        try {
          setSyncing(true);
          const cloud = await loadCloudProfile(nextUser.uid);
          setProgress((prev) => {
            const merged = mergeCloudAndLocalProgress(
              {
                ...prev,
                displayName:
                  prev.displayName === 'بطل باو' && nextUser.displayName
                    ? nextUser.displayName.slice(0, 32)
                    : prev.displayName,
              },
              cloud
            );
            saveCloudProfile(nextUser.uid, merged).catch(() => {});
            return merged;
          });
        } catch {
          // stay resilient in offline/restricted mode
        } finally {
          setSyncing(false);
        }
      }
    });
    return unsub;
  }, []);

  // Debounced cloud sync whenever progress mutates while signed in & online
  const syncTimeoutRef = useRef<number | null>(null);
  const scheduleCloudSync = useCallback(
    (nextProgress: PlayerProgress) => {
      if (!authReady || !user || !isOnline) return;
      if (syncTimeoutRef.current) clearTimeout(syncTimeoutRef.current);
      syncTimeoutRef.current = window.setTimeout(() => {
        saveCloudProfile(user.uid, nextProgress)
          .then(() => {
            setProgress((p) => ({ ...p, lastSyncedAt: new Date().toISOString() }));
          })
          .catch(() => {});
      }, 1200);
    },
    [authReady, user, isOnline]
  );

  const updateProgress = useCallback(
    (updater: (prev: PlayerProgress) => PlayerProgress) => {
      setProgress((prev) => {
        const next = updater(prev);
        scheduleCloudSync(next);
        return next;
      });
    },
    [scheduleCloudSync]
  );

  const updateSettings = useCallback((updater: (prev: AppSettings) => AppSettings) => {
    setSettings((prev) => updater(prev));
  }, []);

  const clearAutoRetryTimer = useCallback(() => {
    if (autoRetryTimerRef.current !== null) {
      window.clearTimeout(autoRetryTimerRef.current);
      autoRetryTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => clearAutoRetryTimer();
  }, [clearAutoRetryTimer]);

  const startRun = useCallback(() => {
    clearAutoRetryTimer();
    setAutoRetryActive(false);
    soundEngine.playClick();
    // Try locking device orientation to landscape when supported (e.g. Android PWA)
    try {
      const orientationApi = screen.orientation as unknown as {
        lock?: (o: string) => Promise<void>;
      };
      orientationApi?.lock?.('landscape')?.catch?.(() => {});
    } catch {
      // ignore if unsupported
    }
    const cfg = DIFFICULTY_CONFIG[settings.difficulty];
    soundEngine.setLevelMood(settings.difficulty, cfg.defaultBiome);
    soundEngine.startMusic();
    setRunSummary(null);
    setHud({
      score: 0,
      distance: 0,
      bones: 0,
      combo: 0,
      obstaclesCleared: 0,
      biome: cfg.defaultBiome,
      hasShield: false,
      shieldCharges: 0,
      magnetTime: 0,
      fever: 0,
      feverActive: false,
      dashCooldownPct: 0,
      dashing: false,
      barkCooldownPct: 0,
      barking: false,
      bossActive: false,
      bossTimeRatio: 0,
    });
    setRunKey((k) => k + 1);
    setActiveModal(null);
    setGameState('PLAYING');
  }, [settings.difficulty, clearAutoRetryTimer]);

  const handlePause = useCallback(() => {
    clearAutoRetryTimer();
    setAutoRetryActive(false);
    soundEngine.stopMusic();
    setGameState('PAUSED');
  }, [clearAutoRetryTimer]);

  const handleResume = useCallback(() => {
    soundEngine.playClick();
    soundEngine.startMusic();
    setGameState('PLAYING');
  }, []);

  const handleReturnTitle = useCallback(() => {
    clearAutoRetryTimer();
    setAutoRetryActive(false);
    soundEngine.stopMusic();
    soundEngine.playClick();
    setGameState('TITLE_MENU');
  }, [clearAutoRetryTimer]);

  const handleStopAutoRetryToMenu = useCallback(() => {
    clearAutoRetryTimer();
    setAutoRetryActive(false);
    soundEngine.playClick();
  }, [clearAutoRetryTimer]);

  // Enter / Space shortcut on Title Menu & Game Over (only when no modal is open)
  useEffect(() => {
    if ((gameState !== 'TITLE_MENU' && gameState !== 'GAME_OVER') || activeModal !== null) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.code === 'Space') {
        if (gameState === 'GAME_OVER' && performance.now() - lossTimestampRef.current < 350) {
          return;
        }
        e.preventDefault();
        startRun();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [gameState, activeModal, startRun]);

  const handleClaimWeeklyEvent = useCallback(
    (challenge: LiveChallengeResponse) => {
      const claimToken = getWeeklyEventClaimToken(challenge);
      if (progress.achievements.includes(claimToken)) return;
      soundEngine.playReward();
      updateProgress((prev) => ({
        ...prev,
        bones: prev.bones + challenge.activeEvent.rewardBones,
        achievements: pruneEventTokens(prev.achievements, claimToken),
      }));
      pushToast({
        id: `ev_claimed_${claimToken}`,
        kind: 'event',
        title: t(lang, 'eventClaimed'),
        subtitle: `+${challenge.activeEvent.rewardBones} ${t(lang, 'bones')}`,
      });
    },
    [progress.achievements, updateProgress, pushToast, lang]
  );

  const handleBossSurvived = useCallback(() => {
    pushToast({
      id: `boss_${Date.now()}`,
      kind: 'boss',
      title: t(lang, 'bossSurvived'),
    });
  }, [pushToast, lang]);

  const handleClaimDynamicMission = useCallback(
    (mission: DynamicMissionDef) => {
      if (progress.completedMissions.includes(mission.token)) return;
      const current = getDynamicMissionCurrentValue(mission, dynamicDailyProgress);
      if (current < mission.target) return;
      soundEngine.playReward();
      updateProgress((prev) => ({
        ...prev,
        bones: prev.bones + mission.rewardBones,
        completedMissions: pruneDynamicMissionTokens(prev.completedMissions, todayIso, mission.token),
      }));
      pushToast({
        id: `dm_claimed_${mission.token}`,
        kind: 'mission',
        title: t(lang, 'claimedLabel'),
        subtitle: `+${mission.rewardBones} ${t(lang, 'bones')}`,
      });
    },
    [progress.completedMissions, dynamicDailyProgress, todayIso, updateProgress, pushToast, lang]
  );

  const handleClaimDynamicAllClear = useCallback(() => {
    const allClearToken = getDynamicAllClearToken(todayIso);
    if (progress.completedMissions.includes(allClearToken)) return;
    const allDone =
      dynamicMissions.length > 0 &&
      dynamicMissions.every((m) => progress.completedMissions.includes(m.token));
    if (!allDone) return;
    soundEngine.playReward();
    updateProgress((prev) => ({
      ...prev,
      bones: prev.bones + DYNAMIC_DAILY_ALL_CLEAR_BONUS,
      completedMissions: pruneDynamicMissionTokens(prev.completedMissions, todayIso, allClearToken),
    }));
    pushToast({
      id: `dm_all_claimed_${todayIso}`,
      kind: 'event',
      title: t(lang, 'allClearClaimed'),
      subtitle: `+${DYNAMIC_DAILY_ALL_CLEAR_BONUS} ${t(lang, 'bones')}`,
    });
  }, [dynamicMissions, progress.completedMissions, todayIso, updateProgress, pushToast, lang]);

  const handleGameOver = useCallback(
    (result: {
      score: number;
      distance: number;
      bonesEarned: number;
      obstaclesCleared: number;
      jumpsCount: number;
      bossesSurvived: number;
      bonesByBiome: Record<BiomeId, number>;
      obstaclesByBiome: Record<BiomeId, number>;
      maxCombo: number;
    }) => {
      soundEngine.stopMusic();
      const today = getTodayIsoDate();
      if (today !== todayIso) {
        setTodayIso(today);
      }
      const activeDynamicMissions = getDailyDynamicMissions(today);
      const prevDyn = loadDynamicDailyProgress(today);
      const nextDyn: DynamicDailyProgress = {
        date: today,
        maxRunJumps: Math.max(prevDyn.maxRunJumps, result.jumpsCount),
        maxRunScore: Math.max(prevDyn.maxRunScore, result.score),
        maxRunDistance: Math.max(prevDyn.maxRunDistance, result.distance),
        maxRunCombo: Math.max(prevDyn.maxRunCombo, result.maxCombo),
        totalBones: prevDyn.totalBones + result.bonesEarned,
        totalObstacles: prevDyn.totalObstacles + result.obstaclesCleared,
        bossesSurvived: prevDyn.bossesSurvived + result.bossesSurvived,
        bonesByBiome: {
          park: (prevDyn.bonesByBiome.park || 0) + (result.bonesByBiome.park || 0),
          canyon: (prevDyn.bonesByBiome.canyon || 0) + (result.bonesByBiome.canyon || 0),
          night: (prevDyn.bonesByBiome.night || 0) + (result.bonesByBiome.night || 0),
        },
        obstaclesByBiome: {
          park: (prevDyn.obstaclesByBiome.park || 0) + (result.obstaclesByBiome.park || 0),
          canyon: (prevDyn.obstaclesByBiome.canyon || 0) + (result.obstaclesByBiome.canyon || 0),
          night: (prevDyn.obstaclesByBiome.night || 0) + (result.obstaclesByBiome.night || 0),
        },
      };
      saveDynamicDailyProgress(nextDyn);
      setDynamicDailyProgress(nextDyn);

      const newlyReadyDynamic = activeDynamicMissions.filter((m) => {
        if (progress.completedMissions.includes(m.token)) return false;
        const before = getDynamicMissionCurrentValue(m, prevDyn);
        const after = getDynamicMissionCurrentValue(m, nextDyn);
        return before < m.target && after >= m.target;
      });

      let computedSummary: RunSummary | null = null;
      let weeklyEventReady = false;

      if (liveChallenge) {
        const targetInfo = getWeeklyEventTarget(liveChallenge);
        const currentEv = loadWeeklyEventProgress(liveChallenge) ?? {
          weekNumber: liveChallenge.weekNumber,
          eventId: liveChallenge.activeEvent.id,
          progress: 0,
          updatedAt: new Date().toISOString(),
        };
        const prevVal = currentEv.progress;
        const nextVal =
          targetInfo.kind === 'score'
            ? Math.max(prevVal, result.score)
            : targetInfo.kind === 'obstacles'
              ? prevVal + result.obstaclesCleared
              : prevVal + result.distance;

        const nextEvState: WeeklyEventProgress = {
          ...currentEv,
          progress: nextVal,
          updatedAt: new Date().toISOString(),
        };
        saveWeeklyEventProgress(nextEvState);
        setWeeklyEventProgress(nextEvState);

        const claimToken = getWeeklyEventClaimToken(liveChallenge);
        if (!progress.achievements.includes(claimToken) && prevVal < targetInfo.target && nextVal >= targetInfo.target) {
          weeklyEventReady = true;
        }
      }

      const runStamp = Date.now();
      setProgress((prev) => {
        const isNewRecord = result.score > prev.bestScore;
        const dailyStats =
          prev.dailyMissionStats.date === today
            ? {
                date: today,
                jumps: prev.dailyMissionStats.jumps + result.jumpsCount,
                obstacles: prev.dailyMissionStats.obstacles + result.obstaclesCleared,
                bones: prev.dailyMissionStats.bones + result.bonesEarned,
                runs: prev.dailyMissionStats.runs + 1,
                bestRunScore: Math.max(prev.dailyMissionStats.bestRunScore, result.score),
              }
            : {
                date: today,
                jumps: result.jumpsCount,
                obstacles: result.obstaclesCleared,
                bones: result.bonesEarned,
                runs: 1,
                bestRunScore: result.score,
              };

        const baseNext: PlayerProgress = {
          ...prev,
          bones: prev.bones + result.bonesEarned,
          bestScore: Math.max(prev.bestScore, result.score),
          bestDistance: Math.max(prev.bestDistance, result.distance),
          bestByDifficulty: {
            ...prev.bestByDifficulty,
            [settings.difficulty]: Math.max(
              prev.bestByDifficulty[settings.difficulty] || 0,
              result.score
            ),
          },
          totalRuns: prev.totalRuns + 1,
          totalJumps: prev.totalJumps + result.jumpsCount,
          totalObstaclesCleared: prev.totalObstaclesCleared + result.obstaclesCleared,
          dailyMissionStats: dailyStats,
          completedMissions: prev.dailyMissionStats.date === today ? prev.completedMissions : [],
        };

        const { updated, newlyCompletedMissions, newlyUnlockedAchievements, bonusBones } =
          evaluateMissionsAndAchievements(baseNext);

        if (bonusBones > 0 || weeklyEventReady) {
          soundEngine.playReward();
        }

        computedSummary = {
          score: result.score,
          distance: result.distance,
          bonesEarned: result.bonesEarned + bonusBones,
          obstaclesCleared: result.obstaclesCleared,
          jumpsCount: result.jumpsCount,
          bossesSurvived: result.bossesSurvived,
          difficulty: settings.difficulty,
          isNewRecord,
          newlyCompletedMissions,
          newlyUnlockedAchievements,
          weeklyEventReady,
        };

        saveOfflineLeaderboardEntry({
          id: `local_${runStamp}`,
          uid: user?.uid || 'local',
          playerName: updated.displayName,
          score: result.score,
          distance: result.distance,
          difficulty: settings.difficulty,
          breed: updated.selectedBreed,
          accessory: updated.selectedAccessory,
          shareQuote: '',
          isLocal: true,
        });

        scheduleCloudSync(updated);
        return updated;
      });

      if (computedSummary) {
        const s = computedSummary as RunSummary;
        setRunSummary(s);
        if (s.isNewRecord) {
          pushToast({
            id: `rec_${runStamp}`,
            kind: 'record',
            title: t(lang, 'newRecord'),
            subtitle: s.score.toLocaleString(),
          });
        }
        s.newlyCompletedMissions.forEach((mId) =>
          pushToast({
            id: `mis_${mId}_${today}`,
            kind: 'mission',
            title: t(lang, mId),
            subtitle: t(lang, 'completed'),
          })
        );
        s.newlyUnlockedAchievements.forEach((aId) =>
          pushToast({
            id: `ach_${aId}`,
            kind: 'achievement',
            title: t(lang, aId),
            subtitle: t(lang, 'completed'),
          })
        );
        if (s.weeklyEventReady && liveChallenge) {
          pushToast({
            id: `ev_ready_${getWeeklyEventClaimToken(liveChallenge)}`,
            kind: 'event',
            title: t(lang, 'weeklyEventComplete'),
            subtitle: `+${liveChallenge.activeEvent.rewardBones} ${t(lang, 'bones')}`,
          });
        }
        newlyReadyDynamic.forEach((dm) =>
          pushToast({
            id: `dm_ready_${dm.token}`,
            kind: 'mission',
            title: t(lang, 'missionReadyToast'),
            subtitle: `+${dm.rewardBones} ${t(lang, 'bones')}`,
          })
        );
      }

      lossTimestampRef.current = performance.now();
      setGameState('GAME_OVER');

      if (settings.autoRestartOnLoss) {
        clearAutoRetryTimer();
        setAutoRetryActive(true);
        autoRetryTimerRef.current = window.setTimeout(() => {
          startRun();
        }, 1500);
      } else {
        setAutoRetryActive(false);
      }
    },
    [
      settings.difficulty,
      settings.autoRestartOnLoss,
      user?.uid,
      liveChallenge,
      todayIso,
      progress.achievements,
      progress.completedMissions,
      scheduleCloudSync,
      clearAutoRetryTimer,
      startRun,
      pushToast,
      lang,
    ]
  );

  const handleSignIn = async () => {
    try {
      await signInWithGoogle();
    } catch {
      // popup cancelled or blocked
    }
  };

  const handleSignOut = async () => {
    await signOutUser().catch(() => {});
  };

  const handleManualSync = async () => {
    if (!user || !isOnline) return;
    setSyncing(true);
    try {
      const cloud = await loadCloudProfile(user.uid);
      const merged = mergeCloudAndLocalProgress(progress, cloud);
      await saveCloudProfile(user.uid, merged);
      setProgress(merged);
    } catch {
      // ignore
    } finally {
      setSyncing(false);
    }
  };

  const toggleLandscapeMode = () => {
    soundEngine.playClick();
    setLandscapeOverride((prev) => {
      const currentlyRotated =
        prev === 'on' || (prev === 'auto' && viewportInfo.isCoarse);
      return currentlyRotated ? 'off' : 'on';
    });
  };

  const isCompactLandscape =
    isRotatedLandscape || (!viewportInfo.isPortrait && viewportInfo.height <= 500);

  const showTouchButtons =
    viewportInfo.isCoarse || isRotatedLandscape || viewportInfo.width < 1024;

  const eventReadyToClaim = (() => {
    if (!liveChallenge) return false;
    const token = getWeeklyEventClaimToken(liveChallenge);
    if (progress.achievements.includes(token)) return false;
    const targetInfo = getWeeklyEventTarget(liveChallenge);
    const val = weeklyEventProgress?.progress ?? 0;
    return val >= targetInfo.target;
  })();

  const containerStyle: React.CSSProperties | undefined = isRotatedLandscape
    ? {
        position: 'fixed',
        top: 0,
        left: '100vw',
        width: '100dvh',
        height: '100vw',
        transform: 'rotate(90deg)',
        transformOrigin: 'top left',
      }
    : undefined;

  return (
    <div dir="ltr" className="fixed inset-0 overflow-hidden bg-slate-950">
      <div
        dir={lang === 'ar' ? 'rtl' : 'ltr'}
        style={containerStyle}
        className="relative h-full w-full overflow-hidden bg-slate-950 text-slate-50 select-none"
      >
      {/* TITLE SCREEN (Horizontal Landscape-First Widescreen Layout) */}
      {gameState === 'TITLE_MENU' && (
        <div className="relative h-full w-full flex flex-col justify-between overflow-hidden">
          <img
            src={TITLE_BACKDROP_SRC}
            alt="PawDash park backdrop"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-b from-slate-950/80 via-slate-950/40 to-slate-950/90" />

          {/* Top Edge Minimal Perimeter Utilities */}
          <div
            className={`relative z-10 flex items-center justify-between gap-2 shrink-0 ${
              isCompactLandscape ? 'px-3 pt-2' : 'px-4 sm:px-7 pt-3'
            }`}
          >
            <div
              className={`flex items-center gap-2 text-slate-200 font-medium min-w-0 ${
                isCompactLandscape ? 'text-[11px]' : 'text-xs'
              }`}
            >
              <span className="inline-flex items-center gap-1 shrink-0">
                {isOnline ? (
                  <Wifi className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                ) : (
                  <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                )}
                {!isCompactLandscape && (
                  <span className="hidden sm:inline">
                    {isOnline ? t(lang, 'onlineStatus') : t(lang, 'offlineStatus')}
                  </span>
                )}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-mono-num tabular-nums whitespace-nowrap">
                {t(lang, 'best')}: {progress.bestScore.toLocaleString()}
              </span>
              <span aria-hidden="true" className="text-slate-500">·</span>
              <span className="font-mono-num tabular-nums text-amber-300 font-semibold whitespace-nowrap">
                {progress.bones.toLocaleString()} {t(lang, 'bones')}
              </span>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {viewportInfo.isPortrait && (
                <button
                  onClick={toggleLandscapeMode}
                  className={`${
                    isCompactLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
                  } rounded-lg border font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors ${
                    isRotatedLandscape
                      ? 'bg-amber-500 text-slate-950 border-amber-400'
                      : 'bg-slate-900/80 border-slate-700/80 text-slate-100 hover:bg-slate-800'
                  }`}
                  title={t(lang, 'landscapeMode')}
                >
                  <Smartphone className="w-3.5 h-3.5 rotate-90 shrink-0" />
                  <span>{t(lang, 'landscapeMode')}</span>
                </button>
              )}
              <button
                onClick={() =>
                  updateSettings((p) => ({
                    ...p,
                    language: p.language === 'ar' ? 'en' : p.language === 'en' ? 'fr' : p.language === 'fr' ? 'es' : 'ar',
                  }))
                }
                className={`${
                  isCompactLandscape ? 'h-8 px-2.5 text-[11px]' : 'h-9 px-3 text-xs'
                } rounded-lg bg-slate-900/80 border border-slate-700/80 font-bold text-slate-100 hover:bg-slate-800 shrink-0 transition-colors`}
              >
                {lang.toUpperCase()}
              </button>
              <button
                onClick={() => updateSettings((p) => ({ ...p, muted: !p.muted }))}
                className={`${
                  isCompactLandscape ? 'h-8 w-8' : 'h-9 w-9'
                } flex items-center justify-center rounded-lg bg-slate-900/80 border border-slate-700/80 text-slate-100 hover:bg-slate-800 shrink-0 transition-colors`}
                aria-label={t(lang, 'muteAll')}
              >
                {settings.muted ? (
                  <VolumeX className="w-4 h-4 text-rose-400 shrink-0" />
                ) : (
                  <Volume2 className="w-4 h-4 text-amber-400 shrink-0" />
                )}
              </button>
            </div>
          </div>

          {/* Horizontal Widescreen Two-Column Stage */}
          <div
            className={`relative z-10 flex-1 w-full mx-auto min-h-0 flex items-center justify-center ${
              isCompactLandscape
                ? 'flex-row justify-between gap-4 px-5 max-w-4xl overflow-hidden'
                : 'flex-col sm:flex-row gap-4 sm:gap-10 px-5 sm:px-10 max-w-5xl'
            }`}
          >
            {/* Start Column: Title + Difficulty + Start CTA */}
            <div
              className={`flex flex-col min-w-0 ${
                isCompactLandscape
                  ? 'items-start text-start flex-1'
                  : 'items-center sm:items-start text-center sm:text-start'
              }`}
            >
              <div className={`flex items-center ${isCompactLandscape ? 'gap-2.5 mb-2' : 'gap-3 mb-2.5'}`}>
                <svg
                  viewBox="0 0 64 64"
                  className={isCompactLandscape ? 'w-9 h-9 shrink-0' : 'w-11 h-11 sm:w-12 sm:h-12 shrink-0'}
                  aria-hidden="true"
                >
                  <rect width="64" height="64" rx="16" fill="#0F172A" stroke="#F59E0B" strokeWidth="2.5" />
                  <circle cx="32" cy="38" r="11" fill="#F59E0B" />
                  <ellipse cx="18" cy="25" rx="4.5" ry="6" transform="rotate(-16 18 25)" fill="#F59E0B" />
                  <ellipse cx="27" cy="18" rx="4.2" ry="6" transform="rotate(-6 27 18)" fill="#F59E0B" />
                  <ellipse cx="37" cy="18" rx="4.2" ry="6" transform="rotate(6 37 18)" fill="#F59E0B" />
                  <ellipse cx="46" cy="25" rx="4.5" ry="6" transform="rotate(16 46 25)" fill="#F59E0B" />
                </svg>
                <div className="text-start min-w-0">
                  <h1
                    className={`font-extrabold tracking-tight text-white drop-shadow-md leading-tight ${
                      isCompactLandscape ? 'text-2xl' : 'text-3xl sm:text-5xl'
                    }`}
                  >
                    {t(lang, 'appTitle')}
                  </h1>
                  <p
                    className={`text-slate-200 font-medium drop-shadow truncate ${
                      isCompactLandscape ? 'text-[11px]' : 'text-xs sm:text-base'
                    }`}
                  >
                    {t(lang, 'appSubtitle')}
                  </p>
                </div>
              </div>

              {/* Difficulty Selector */}
              <div
                className={`flex items-center p-1 bg-slate-900/85 border border-slate-700/80 rounded-xl ${
                  isCompactLandscape
                    ? 'gap-1 mb-2.5 flex-nowrap'
                    : 'gap-1.5 mb-3 sm:mb-4 flex-wrap justify-center sm:justify-start'
                }`}
              >
                {(['easy', 'normal', 'hard', 'extreme'] as DifficultyLevel[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => {
                      soundEngine.playClick();
                      updateSettings((p) => ({ ...p, difficulty: d }));
                    }}
                    className={`${
                      isCompactLandscape ? 'h-7 px-2.5 text-[11px]' : 'px-3 py-1.5 text-xs'
                    } rounded-lg font-bold whitespace-nowrap shrink-0 transition-colors ${
                      settings.difficulty === d
                        ? 'bg-amber-500 text-slate-950'
                        : 'text-slate-200 hover:bg-slate-800'
                    }`}
                  >
                    {t(lang, `diff_${d}`)}
                  </button>
                ))}
              </div>

              {/* Primary Start CTA + Optional Compact Live Event Chip */}
              <div className={`flex items-center gap-2.5 ${isCompactLandscape ? 'flex-wrap' : 'flex-col sm:items-start'}`}>
                <button
                  onClick={startRun}
                  className={`${
                    isCompactLandscape
                      ? 'h-10 px-6 text-sm rounded-xl gap-2'
                      : 'px-9 py-3 sm:py-3.5 text-base sm:text-lg rounded-2xl gap-3'
                  } bg-amber-500 hover:bg-amber-400 active:scale-[0.98] text-slate-950 font-extrabold shadow-xl shadow-amber-500/25 inline-flex items-center shrink-0 transition-all`}
                >
                  <Play className={isCompactLandscape ? 'w-4 h-4 fill-current shrink-0' : 'w-5 h-5 fill-current shrink-0'} />
                  <span>{t(lang, 'startRun')}</span>
                </button>

                {liveChallenge && (() => {
                  const targetInfo = getWeeklyEventTarget(liveChallenge);
                  const val = weeklyEventProgress?.progress ?? 0;
                  const pct = Math.min(100, Math.round((val / Math.max(1, targetInfo.target)) * 100));
                  const claimed = progress.achievements.includes(getWeeklyEventClaimToken(liveChallenge));
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        soundEngine.playClick();
                        setActiveModal('rewards');
                      }}
                      className={`${
                        isCompactLandscape ? 'h-8 px-2.5 text-[11px] gap-1.5' : 'px-3 py-1.5 text-xs gap-2'
                      } rounded-xl border inline-flex items-center transition-colors max-w-full ${
                        eventReadyToClaim
                          ? 'bg-amber-500/20 border-amber-400 text-amber-200 hover:bg-amber-500/30'
                          : 'bg-slate-900/75 border-slate-700/80 text-slate-200 hover:bg-slate-800/80'
                      }`}
                    >
                      <Flame className={`w-3.5 h-3.5 shrink-0 ${eventReadyToClaim ? 'text-amber-300' : 'text-amber-500'}`} />
                      <span className="truncate max-w-[140px] sm:max-w-[230px]">
                        {t(lang, liveChallenge.activeEvent.titleKey)}
                      </span>
                      <span className="font-mono-num text-[10px] font-bold text-emerald-300 shrink-0 whitespace-nowrap">
                        {claimed ? t(lang, 'eventClaimed') : eventReadyToClaim ? t(lang, 'claimEventReward') : `${pct}%`}
                      </span>
                    </button>
                  );
                })()}
              </div>

              {!isCompactLandscape && (
                <p className="mt-2.5 text-[11px] sm:text-xs text-slate-200/90 font-medium">
                  {t(lang, 'controlHint')}
                </p>
              )}
            </div>

            {/* End Column: Live Hero Dog on Horizontal Runner Track */}
            <div className="relative flex flex-col items-center justify-center shrink-0">
              <div
                className={`relative rounded-2xl bg-slate-900/55 border border-slate-700/60 ${
                  isCompactLandscape ? 'px-4 pt-1.5 pb-2.5' : 'px-6 pt-2 pb-3'
                }`}
              >
                <DogPreviewSVG
                  breedId={progress.selectedBreed}
                  collarId={progress.selectedCollar}
                  accessoryId={progress.selectedAccessory}
                  className={isCompactLandscape ? 'w-32 h-24 drop-shadow-2xl' : 'w-36 h-28 sm:w-52 sm:h-40 drop-shadow-2xl'}
                />
                <div className="h-1.5 w-full rounded-full bg-gradient-to-r from-emerald-500 via-amber-400 to-emerald-500 opacity-85" />
              </div>
            </div>
          </div>

          {/* Bottom Horizontal Action Dock */}
          {(() => {
            const readyDyn = dynamicMissions.filter(
              (m) =>
                !progress.completedMissions.includes(m.token) &&
                getDynamicMissionCurrentValue(m, dynamicDailyProgress) >= m.target
            ).length;
            const allDone =
              dynamicMissions.length > 0 &&
              dynamicMissions.every((m) => progress.completedMissions.includes(m.token));
            const chestReady =
              allDone && !progress.completedMissions.includes(getDynamicAllClearToken(todayIso));
            const missionsBadge = readyDyn + (chestReady ? 1 : 0);
            const rewardsReady = eventReadyToClaim || progress.lastDailyClaimDate !== todayIso;
            const upgradesBadge = getAffordableUpgradesCount(progress.unlockedItems, progress.bones);

            const dockBtnClass = isCompactLandscape
              ? 'relative h-9 px-2.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-[11px] font-semibold text-white inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors'
              : 'relative min-h-[40px] px-3.5 py-1.5 rounded-xl bg-slate-900/90 hover:bg-slate-800 border border-slate-700/80 text-xs sm:text-sm font-semibold text-white inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors';
            const iconClass = isCompactLandscape ? 'w-3.5 h-3.5 shrink-0' : 'w-4 h-4 shrink-0';

            return (
              <div
                className={`relative z-10 shrink-0 ${
                  isCompactLandscape
                    ? 'w-full overflow-x-auto px-3 pb-2 pt-1'
                    : 'flex flex-wrap items-center justify-center gap-2 px-4 pb-3 sm:pb-4'
                }`}
              >
                <div
                  className={
                    isCompactLandscape
                      ? 'flex flex-nowrap items-center gap-1.5 mx-auto w-max'
                      : 'contents'
                  }
                >
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setShopInitialTab('breed');
                    setActiveModal('shop');
                  }}
                  className={dockBtnClass}
                >
                  <ShoppingBag className={`${iconClass} text-amber-400`} />
                  <span>{t(lang, 'navShop')}</span>
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setShopInitialTab('upgrades');
                    setActiveModal('shop');
                  }}
                  className={dockBtnClass}
                >
                  <Zap className={`${iconClass} text-sky-400`} />
                  <span>{t(lang, 'navUpgrades')}</span>
                  {upgradesBadge > 0 && (
                    <span
                      className={`min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                        isCompactLandscape
                          ? 'ms-0.5'
                          : 'absolute -top-1.5 -end-1.5 ring-2 ring-slate-950'
                      }`}
                    >
                      {upgradesBadge}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveModal('leaderboard');
                  }}
                  className={dockBtnClass}
                >
                  <Trophy className={`${iconClass} text-amber-400`} />
                  <span>{t(lang, 'navLeaderboard')}</span>
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveModal('missions');
                  }}
                  className={dockBtnClass}
                >
                  <Target className={`${iconClass} text-emerald-400`} />
                  <span>{t(lang, 'navMissions')}</span>
                  {missionsBadge > 0 && (
                    <span
                      className={`min-w-[16px] h-[16px] px-1 rounded-full bg-amber-400 text-slate-950 text-[9px] font-extrabold inline-flex items-center justify-center shrink-0 ${
                        isCompactLandscape
                          ? 'ms-0.5'
                          : 'absolute -top-1.5 -end-1.5 ring-2 ring-slate-950'
                      }`}
                    >
                      {missionsBadge}
                    </span>
                  )}
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveModal('rewards');
                  }}
                  className={dockBtnClass}
                >
                  <Gift className={`${iconClass} text-amber-400`} />
                  <span>{t(lang, 'navRewards')}</span>
                  {rewardsReady && (
                    <span
                      className={`w-2 h-2 rounded-full bg-amber-400 shrink-0 ${
                        isCompactLandscape
                          ? ''
                          : 'absolute -top-0.5 -end-0.5 ring-2 ring-slate-950'
                      }`}
                    />
                  )}
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveModal('settings');
                  }}
                  className={dockBtnClass}
                >
                  <Settings className={`${iconClass} text-sky-400`} />
                  <span>{t(lang, 'navSettings')}</span>
                </button>
                <button
                  onClick={() => {
                    soundEngine.playClick();
                    setActiveModal('support');
                  }}
                  className={dockBtnClass}
                >
                  <LifeBuoy className={`${iconClass} text-emerald-400`} />
                  <span>{t(lang, 'navSupport')}</span>
                </button>
                {!isInstalled && isInstallable && (
                  <button
                    onClick={() => {
                      soundEngine.playClick();
                      installPWA();
                    }}
                    className={
                      isCompactLandscape
                        ? 'h-9 px-2.5 rounded-xl bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-[11px] font-bold inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors'
                        : 'min-h-[40px] px-3.5 py-1.5 rounded-xl bg-emerald-500/90 hover:bg-emerald-400 text-slate-950 text-xs sm:text-sm font-bold inline-flex items-center gap-2 whitespace-nowrap shrink-0 transition-colors'
                    }
                  >
                    <Download className={iconClass} />
                    <span>{t(lang, 'installApp')}</span>
                  </button>
                )}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ACTIVE PLAYFIELD & HUD */}
      {gameState !== 'TITLE_MENU' && (
        <div className="relative h-full w-full">
          <RunnerCanvas
            gameState={gameState}
            difficulty={settings.difficulty}
            progress={progress}
            settings={settings}
            runKey={runKey}
            isRotatedLandscape={isRotatedLandscape}
            onHudUpdate={setHud}
            onBossSurvived={handleBossSurvived}
            onGameOver={handleGameOver}
            onPauseRequest={handlePause}
            controlBridgeRef={controlBridgeRef}
          />

          {/* Low-Occlusion Perimeter HUD (pointer-events-none wrapper, NO backdrop-filter over canvas) */}
          <div className="pointer-events-none absolute inset-x-0 top-0 p-3 sm:p-4 flex items-start justify-between gap-3">
            <div className="flex flex-col gap-1.5">
              <div className="bg-slate-950/75 border border-slate-800/80 rounded-xl px-3.5 py-2 flex items-center gap-3 text-slate-100">
                <div>
                  <div className="text-[10px] text-slate-400">{t(lang, 'score')}</div>
                  <div className="text-base sm:text-xl font-mono-num font-bold tabular-nums text-white">
                    {hud.score.toLocaleString()}
                  </div>
                </div>
                <span aria-hidden="true" className="text-slate-600">/</span>
                <div>
                  <div className="text-[10px] text-slate-400">{t(lang, 'distance')}</div>
                  <div className="text-base sm:text-xl font-mono-num font-bold tabular-nums text-sky-300">
                    {hud.distance}m
                  </div>
                </div>
                <span aria-hidden="true" className="text-slate-600 hidden sm:inline">/</span>
                <div className="hidden sm:block">
                  <div className="text-[10px] text-slate-400">{t(lang, `biome_${hud.biome}`)}</div>
                  <div className="text-xs font-semibold text-amber-300">
                    {t(lang, `diff_${settings.difficulty}`)}
                    {hud.combo > 1 ? ` · x${hud.combo}` : ''}
                  </div>
                </div>
              </div>

              {/* Compact Fever Gauge & Active Powerup Status */}
              <div className="flex items-center gap-2">
                <div className="w-36 sm:w-44 bg-slate-950/75 border border-slate-800/80 rounded-lg px-2.5 py-1.5 space-y-1">
                  <div className="flex items-center justify-between text-[10px] font-bold">
                    <span className={hud.feverActive ? 'text-amber-300 animate-pulse' : 'text-slate-300'}>
                      {hud.feverActive ? t(lang, 'feverActive') : t(lang, 'feverLabel')}
                    </span>
                    <span className="font-mono-num text-amber-400">
                      {Math.round(Math.max(0, Math.min(100, hud.fever)))}%
                    </span>
                  </div>
                  <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full transition-all duration-150 ${
                        hud.feverActive
                          ? 'bg-gradient-to-r from-amber-300 via-yellow-200 to-rose-400'
                          : 'bg-gradient-to-r from-amber-500 to-orange-400'
                      }`}
                      style={{ width: `${Math.max(0, Math.min(100, hud.fever))}%` }}
                    />
                  </div>
                </div>
                {hud.hasShield && (
                  <div className="bg-sky-500/20 border border-sky-400/50 rounded-lg px-2 py-1.5 text-sky-300 inline-flex items-center gap-1 text-[10px] font-mono-num font-bold">
                    <Shield className="w-3.5 h-3.5" />
                    {hud.shieldCharges > 1 && <span>x{hud.shieldCharges}</span>}
                  </div>
                )}
                {hud.magnetTime > 0 && (
                  <div className="bg-emerald-500/20 border border-emerald-400/50 rounded-lg px-2 py-1.5 text-emerald-300 inline-flex items-center gap-1 text-[10px] font-mono-num font-bold">
                    <Magnet className="w-3.5 h-3.5" />
                    {Math.ceil(hud.magnetTime)}s
                  </div>
                )}
              </div>
            </div>

            <div className="pointer-events-auto flex items-center gap-1.5 sm:gap-2">
              <div className="bg-slate-950/75 border border-slate-800/80 rounded-xl px-2.5 sm:px-3 py-1.5 sm:py-2 text-xs sm:text-sm font-mono-num font-bold tabular-nums text-amber-400 whitespace-nowrap">
                +{hud.bones} {t(lang, 'bones')}
              </div>
              {viewportInfo.isPortrait && (
                <button
                  onClick={toggleLandscapeMode}
                  className="h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl bg-slate-950/75 border border-slate-800/80 text-slate-100 hover:bg-slate-900 shrink-0"
                  aria-label={t(lang, 'landscapeMode')}
                  title={t(lang, 'landscapeMode')}
                >
                  <Smartphone className="w-4 h-4 rotate-90 text-sky-400" />
                </button>
              )}
              <button
                onClick={() => updateSettings((p) => ({ ...p, muted: !p.muted }))}
                className="h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl bg-slate-950/75 border border-slate-800/80 text-slate-100 hover:bg-slate-900 shrink-0"
                aria-label={t(lang, 'muteAll')}
              >
                {settings.muted ? <VolumeX className="w-4 h-4 text-rose-400" /> : <Volume2 className="w-4 h-4 text-amber-400" />}
              </button>
              {gameState === 'PLAYING' && (
                <button
                  onClick={handlePause}
                  className="h-9 w-9 sm:h-10 sm:w-10 flex items-center justify-center rounded-xl bg-slate-950/75 border border-slate-800/80 text-slate-100 hover:bg-slate-900 shrink-0"
                  aria-label={t(lang, 'pause')}
                >
                  <Pause className="w-4 h-4" />
                </button>
              )}
              <BackButton lang={lang} variant="hud" onClick={handleReturnTitle} />
            </div>
          </div>

          {/* Boss Drone Chase Bar */}
          {gameState === 'PLAYING' && hud.bossActive && (
            <div className="pointer-events-none absolute top-16 sm:top-5 left-1/2 -translate-x-1/2 w-52 sm:w-64 bg-rose-950/85 border border-rose-500/70 rounded-xl px-3 py-1.5 shadow-lg">
              <div className="flex items-center justify-between text-[11px] font-bold text-rose-200 mb-1">
                <span className="inline-flex items-center gap-1">
                  <Flame className="w-3.5 h-3.5 text-rose-400 animate-pulse" />
                  {t(lang, 'bossIncoming')}
                </span>
                <span className="font-mono-num text-rose-300">
                  {Math.round(Math.max(0, Math.min(1, hud.bossTimeRatio)) * 100)}%
                </span>
              </div>
              <div className="h-1.5 rounded-full bg-slate-900 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-rose-500 to-amber-400 transition-all duration-100"
                  style={{ width: `${Math.max(0, Math.min(1, hud.bossTimeRatio)) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Horizontal Touch & Action Buttons */}
          {gameState === 'PLAYING' && showTouchButtons && (
            <div
              dir="ltr"
              className="pointer-events-none absolute inset-x-0 bottom-0 p-3 sm:p-4 flex items-end justify-between gap-2"
            >
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    controlBridgeRef.current?.setSlide(true);
                  }}
                  onPointerUp={(e) => {
                    e.stopPropagation();
                    controlBridgeRef.current?.setSlide(false);
                  }}
                  onPointerCancel={() => controlBridgeRef.current?.setSlide(false)}
                  onPointerLeave={() => controlBridgeRef.current?.setSlide(false)}
                  className="pointer-events-auto min-h-[48px] px-4 sm:px-5 rounded-2xl bg-slate-950/80 border border-slate-700 text-white text-sm font-bold inline-flex items-center gap-1.5 active:scale-95"
                >
                  <ArrowDown className="w-4 h-4 text-sky-400" />
                  <span>{t(lang, 'slideBtn')}</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    controlBridgeRef.current?.triggerBark();
                  }}
                  className={`pointer-events-auto relative overflow-hidden min-h-[48px] px-4 rounded-2xl border text-sm font-extrabold inline-flex items-center gap-1.5 active:scale-95 transition-colors ${
                    hud.barking
                      ? 'bg-cyan-300 text-slate-950 border-white shadow-lg shadow-cyan-400/50'
                      : hud.barkCooldownPct <= 0.01
                        ? 'bg-cyan-500/90 text-slate-950 border-cyan-200 shadow-lg shadow-cyan-500/25'
                        : 'bg-slate-950/85 text-slate-300 border-slate-700'
                  }`}
                >
                  {hud.barkCooldownPct > 0.01 && !hud.barking && (
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 bg-cyan-400/25"
                      style={{ width: `${Math.round((1 - hud.barkCooldownPct) * 100)}%` }}
                    />
                  )}
                  <Radio className="relative w-4 h-4" />
                  <span className="relative">{t(lang, 'barkBtn')}</span>
                </button>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    controlBridgeRef.current?.triggerDash();
                  }}
                  className={`pointer-events-auto relative overflow-hidden min-h-[48px] px-3.5 sm:px-4 rounded-2xl border text-sm font-extrabold inline-flex items-center gap-1.5 active:scale-95 transition-colors ${
                    hud.dashing
                      ? 'bg-cyan-400 text-slate-950 border-cyan-200 shadow-lg shadow-cyan-500/35'
                      : hud.dashCooldownPct <= 0.01
                        ? 'bg-sky-500/90 text-slate-950 border-sky-300 shadow-lg shadow-sky-500/25'
                        : 'bg-slate-950/85 text-slate-300 border-slate-700'
                  }`}
                >
                  {hud.dashCooldownPct > 0.01 && !hud.dashing && (
                    <span
                      className="pointer-events-none absolute inset-y-0 left-0 bg-sky-500/25"
                      style={{ width: `${Math.round((1 - hud.dashCooldownPct) * 100)}%` }}
                    />
                  )}
                  <Zap className="relative w-4 h-4" />
                  <span className="relative">{t(lang, 'dashBtn')}</span>
                </button>
                <button
                  type="button"
                  onPointerDown={(e) => {
                    e.stopPropagation();
                    controlBridgeRef.current?.triggerJump();
                  }}
                  className="pointer-events-auto min-h-[48px] px-5 sm:px-6 rounded-2xl bg-amber-500/90 text-slate-950 text-sm font-extrabold inline-flex items-center gap-1.5 active:scale-95 shadow-lg shadow-amber-500/25"
                >
                  <ArrowUp className="w-4 h-4" />
                  <span>{t(lang, 'jumpBtn')}</span>
                </button>
              </div>
            </div>
          )}

          {/* Compact Desktop Bark & Dash Status Indicators */}
          {gameState === 'PLAYING' && !showTouchButtons && (
            <div className="absolute bottom-4 end-4 flex items-center gap-2">
              <button
                type="button"
                onClick={() => controlBridgeRef.current?.triggerBark()}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition-colors ${
                  hud.barking
                    ? 'bg-cyan-300 text-slate-950 border-white'
                    : hud.barkCooldownPct <= 0.01
                      ? 'bg-slate-950/85 text-cyan-300 border-cyan-500/60 hover:bg-slate-900'
                      : 'bg-slate-950/70 text-slate-400 border-slate-800'
                }`}
              >
                <Radio className="w-3.5 h-3.5" />
                <span>
                  {hud.barkCooldownPct <= 0.01
                    ? `${t(lang, 'barkBtn')} · ${t(lang, 'barkReady')}`
                    : `${t(lang, 'barkBtn')} ${Math.round((1 - hud.barkCooldownPct) * 100)}%`}
                </span>
              </button>
              <button
                type="button"
                onClick={() => controlBridgeRef.current?.triggerDash()}
                className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-bold inline-flex items-center gap-2 transition-colors ${
                  hud.dashing
                    ? 'bg-cyan-400 text-slate-950 border-cyan-200'
                    : hud.dashCooldownPct <= 0.01
                      ? 'bg-slate-950/85 text-sky-300 border-sky-500/60 hover:bg-slate-900'
                      : 'bg-slate-950/70 text-slate-400 border-slate-800'
                }`}
              >
                <Zap className="w-3.5 h-3.5" />
                <span>
                  {hud.dashCooldownPct <= 0.01
                    ? `${t(lang, 'dashBtn')} · ${t(lang, 'dashReady')}`
                    : `${t(lang, 'dashBtn')} ${Math.round((1 - hud.dashCooldownPct) * 100)}%`}
                </span>
              </button>
            </div>
          )}

          {/* PAUSE MODAL */}
          {gameState === 'PAUSED' && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
              <div className="w-full max-w-md max-h-[92%] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-5 text-center shadow-2xl space-y-3.5">
                <h2 className="text-xl sm:text-2xl font-bold text-white">{t(lang, 'pausedTitle')}</h2>
                <div className="flex flex-col gap-2">
                  <button
                    onClick={handleResume}
                    className="w-full py-2.5 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-bold text-sm inline-flex items-center justify-center gap-2"
                  >
                    <Play className="w-4 h-4 fill-current" /> {t(lang, 'resume')}
                  </button>
                  <button
                    onClick={startRun}
                    className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-white font-semibold text-sm inline-flex items-center justify-center gap-2"
                  >
                    <RotateCcw className="w-4 h-4" /> {t(lang, 'playAgain')}
                  </button>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      onClick={() => setActiveModal('settings')}
                      className="py-2 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800 text-xs font-semibold"
                    >
                      {t(lang, 'navSettings')}
                    </button>
                    <button
                      onClick={() => setActiveModal('support')}
                      className="py-2 rounded-xl border border-slate-700 text-slate-200 hover:bg-slate-800 text-xs font-semibold"
                    >
                      {t(lang, 'navSupport')}
                    </button>
                  </div>
                  <button
                    onClick={handleReturnTitle}
                    className="w-full py-2 rounded-xl border border-slate-800 text-slate-400 hover:text-white text-xs font-semibold"
                  >
                    {t(lang, 'backToTitle')}
                  </button>
                </div>
                <NonIntrusiveAdBanner
                  lang={lang}
                  adFreeUnlocked={progress.adFreeUnlocked}
                  onGrantReward={(b) => updateProgress((p) => ({ ...p, bones: p.bones + b }))}
                />
              </div>
            </div>
          )}

          {/* AUTO-RESTART COMPACT BANNER UPON LOSS */}
          {gameState === 'GAME_OVER' && runSummary && autoRetryActive && (
            <div className="fixed inset-x-0 top-1/2 -translate-y-1/2 z-40 flex justify-center px-4 pointer-events-none">
              <div className="pointer-events-auto w-full max-w-xl rounded-2xl bg-slate-900/95 border border-amber-500/50 p-4 sm:p-5 shadow-2xl space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Zap className="w-5 h-5 text-amber-400" />
                    <span className="text-base sm:text-lg font-extrabold text-white">
                      {t(lang, 'restartingIn')}
                    </span>
                    {runSummary.isNewRecord && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-500/20 border border-amber-400/50 text-[11px] font-bold text-amber-300">
                        {t(lang, 'newRecord')}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-3 text-xs sm:text-sm font-mono-num font-bold tabular-nums">
                    <span className="text-white">{runSummary.score.toLocaleString()}</span>
                    <span className="text-sky-400">{runSummary.distance}m</span>
                    <span className="text-amber-400">+{runSummary.bonesEarned}</span>
                  </div>
                </div>

                {/* Animated 1.5s Countdown Bar */}
                <div className="h-2 w-full rounded-full bg-slate-800 overflow-hidden">
                  <div className="h-full w-full bg-gradient-to-r from-amber-500 to-emerald-400 animate-retry-bar" />
                </div>

                <div className="flex items-center justify-end gap-2">
                  <button
                    onClick={handleStopAutoRetryToMenu}
                    className="px-3.5 py-2 rounded-xl border border-slate-700 bg-slate-800/80 hover:bg-slate-700 text-xs font-semibold text-slate-200"
                  >
                    {t(lang, 'stopAndMenu')}
                  </button>
                  <button
                    onClick={startRun}
                    className="px-4 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-extrabold inline-flex items-center gap-1.5"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>{t(lang, 'tapToRetryNow')}</span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* FULL GAME OVER MODAL (when auto-restart paused to inspect Menu/Shop or disabled) */}
          {gameState === 'GAME_OVER' && runSummary && !autoRetryActive && (
            <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/80 p-4">
              <div className="w-full max-w-2xl max-h-[92%] overflow-y-auto rounded-2xl bg-slate-900 border border-slate-800 p-5 text-center shadow-2xl space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-start">
                    <h2 className="text-xl sm:text-2xl font-extrabold text-white">{t(lang, 'gameOverTitle')}</h2>
                    {runSummary.isNewRecord && (
                      <p className="text-xs sm:text-sm font-bold text-amber-400">{t(lang, 'newRecord')}</p>
                    )}
                  </div>
                  <div className="grid grid-cols-3 gap-3 px-4 py-2.5 rounded-xl bg-slate-950/70 border border-slate-800">
                    <div>
                      <div className="text-[11px] text-slate-400">{t(lang, 'score')}</div>
                      <div className="text-lg font-mono-num font-bold tabular-nums text-white">
                        {runSummary.score.toLocaleString()}
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">{t(lang, 'distance')}</div>
                      <div className="text-lg font-mono-num font-bold tabular-nums text-sky-400">
                        {runSummary.distance}m
                      </div>
                    </div>
                    <div>
                      <div className="text-[11px] text-slate-400">{t(lang, 'bones')}</div>
                      <div className="text-lg font-mono-num font-bold tabular-nums text-amber-400">
                        +{runSummary.bonesEarned}
                      </div>
                    </div>
                  </div>
                </div>

                {(runSummary.newlyCompletedMissions.length > 0 ||
                  runSummary.newlyUnlockedAchievements.length > 0) && (
                  <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex flex-wrap justify-center gap-x-4 gap-y-1">
                    {runSummary.newlyCompletedMissions.map((id) => (
                      <span key={id}>{t(lang, id)} — {t(lang, 'completed')}</span>
                    ))}
                    {runSummary.newlyUnlockedAchievements.map((id) => (
                      <span key={id}>{t(lang, id)} — {t(lang, 'completed')}</span>
                    ))}
                  </div>
                )}

                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  <button
                    onClick={startRun}
                    className="col-span-2 sm:col-span-1 py-3 px-3 rounded-xl bg-amber-500 hover:bg-amber-400 text-slate-950 font-extrabold text-sm inline-flex items-center justify-center gap-1.5"
                  >
                    <RotateCcw className="w-4 h-4" /> {t(lang, 'playAgain')}
                  </button>
                  <button
                    onClick={() => setActiveModal('missions')}
                    className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Target className="w-3.5 h-3.5 text-emerald-400" /> {t(lang, 'navMissions')}
                  </button>
                  <button
                    onClick={() => setActiveModal('leaderboard')}
                    className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Trophy className="w-3.5 h-3.5 text-amber-400" /> {t(lang, 'navLeaderboard')}
                  </button>
                  <button
                    onClick={() => setActiveModal('shop')}
                    className="py-3 px-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <ShoppingBag className="w-3.5 h-3.5 text-amber-400" /> {t(lang, 'navShop')}
                  </button>
                  <button
                    onClick={handleReturnTitle}
                    className="py-3 px-3 rounded-xl border border-slate-700 text-slate-300 hover:text-white text-xs font-semibold"
                  >
                    {t(lang, 'backToTitle')}
                  </button>
                </div>

                <NonIntrusiveAdBanner
                  lang={lang}
                  adFreeUnlocked={progress.adFreeUnlocked}
                  onGrantReward={(b) => updateProgress((p) => ({ ...p, bones: p.bones + b }))}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* Floating Unlock Toasts (persist seamlessly across 1.5s auto-restart) */}
      {unlockToasts.length > 0 && (
        <div className="pointer-events-none fixed top-20 sm:top-16 left-1/2 -translate-x-1/2 z-50 flex flex-col items-center gap-2 w-[90%] max-w-sm">
          {unlockToasts.map((toast) => {
            const style =
              toast.kind === 'record'
                ? 'border-amber-400/80 bg-amber-950/90 text-amber-100'
                : toast.kind === 'boss'
                  ? 'border-sky-400/80 bg-sky-950/90 text-sky-100'
                  : toast.kind === 'event'
                    ? 'border-orange-400/80 bg-orange-950/90 text-orange-100'
                    : 'border-emerald-400/80 bg-emerald-950/90 text-emerald-100';
            const icon =
              toast.kind === 'record' ? (
                <Trophy className="w-4 h-4 text-amber-300 shrink-0" />
              ) : toast.kind === 'achievement' ? (
                <Award className="w-4 h-4 text-emerald-300 shrink-0" />
              ) : toast.kind === 'event' ? (
                <Flame className="w-4 h-4 text-orange-300 shrink-0" />
              ) : toast.kind === 'boss' ? (
                <Sparkles className="w-4 h-4 text-sky-300 shrink-0" />
              ) : (
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
              );

            return (
              <div
                key={toast.id}
                className={`w-full px-3.5 py-2 rounded-xl border shadow-xl flex items-center gap-2.5 text-xs font-bold ${style}`}
              >
                {icon}
                <span className="truncate flex-1">{toast.title}</span>
                {toast.subtitle && (
                  <span className="font-mono-num text-[11px] opacity-90 shrink-0">
                    {toast.subtitle}
                  </span>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* MODALS */}
      <CustomizeShopModal
        open={activeModal === 'shop'}
        onClose={() => setActiveModal(null)}
        lang={lang}
        progress={progress}
        userId={user?.uid ?? null}
        initialTab={shopInitialTab}
        onUpdateProgress={updateProgress}
      />

      <LeaderboardShareModal
        open={activeModal === 'leaderboard'}
        onClose={() => setActiveModal(null)}
        lang={lang}
        progress={progress}
        currentDifficulty={settings.difficulty}
        userId={user?.uid ?? null}
        isOnline={isOnline}
        onSignInRequest={handleSignIn}
      />

      <DailyMissionsPanel
        open={activeModal === 'missions'}
        onClose={() => setActiveModal(null)}
        lang={lang}
        todayIso={todayIso}
        missions={dynamicMissions}
        dailyProgress={dynamicDailyProgress}
        progress={progress}
        onClaimMission={handleClaimDynamicMission}
        onClaimAllClearBonus={handleClaimDynamicAllClear}
      />

      <MissionsRewardsModal
        open={activeModal === 'rewards'}
        onClose={() => setActiveModal(null)}
        lang={lang}
        progress={progress}
        onUpdateProgress={updateProgress}
        liveChallenge={liveChallenge}
        weeklyEventProgress={weeklyEventProgress}
        onClaimWeeklyEvent={handleClaimWeeklyEvent}
      />

      <SettingsModal
        open={activeModal === 'settings'}
        onClose={() => setActiveModal(null)}
        settings={settings}
        onUpdateSettings={updateSettings}
        progress={progress}
        userEmail={user?.email ?? null}
        userId={user?.uid ?? null}
        isOnline={isOnline}
        syncing={syncing}
        onSignIn={handleSignIn}
        onSignOut={handleSignOut}
        onSyncNow={handleManualSync}
      />

      <SupportModal
        open={activeModal === 'support'}
        onClose={() => setActiveModal(null)}
        lang={lang}
        userId={user?.uid ?? null}
        isOnline={isOnline}
        onSignInRequest={handleSignIn}
      />
      </div>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <PawDashApp />
    </ErrorBoundary>
  );
}
