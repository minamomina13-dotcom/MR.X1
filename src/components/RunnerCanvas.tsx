import React, { useEffect, useRef } from 'react';
import { DIFFICULTY_CONFIG, DOG_BREEDS, SHOP_ITEMS, getPowerupStats } from '../data/catalog';
import { soundEngine } from '../audio/soundEngine';
import type {
  AppSettings,
  DifficultyLevel,
  GameState,
  PlayerProgress,
} from '../types/game';

const BIOME_IMAGES: Record<'park' | 'canyon' | 'night', string> = {
  park: '/src/assets/images/pawdash_biome_coastal_1796916939685.jpg',
  canyon: '/src/assets/images/pawdash_biome_oasis_1796916940028.jpg',
  night: '/src/assets/images/pawdash_biome_aurora_1796916940881.jpg',
};

export interface LiveHudSnapshot {
  score: number;
  distance: number;
  bones: number;
  combo: number;
  obstaclesCleared: number;
  biome: 'park' | 'canyon' | 'night';
  hasShield: boolean;
  shieldCharges: number;
  magnetTime: number;
  fever: number;
  feverActive: boolean;
  dashCooldownPct: number;
  dashing: boolean;
  barkCooldownPct: number;
  barking: boolean;
  bossActive: boolean;
  bossTimeRatio: number;
}

interface RunnerCanvasProps {
  gameState: GameState;
  difficulty: DifficultyLevel;
  progress: PlayerProgress;
  settings: AppSettings;
  runKey: number;
  isRotatedLandscape?: boolean;
  onHudUpdate: (hud: LiveHudSnapshot) => void;
  onBossSurvived?: () => void;
  onGameOver: (result: {
    score: number;
    distance: number;
    bonesEarned: number;
    obstaclesCleared: number;
    jumpsCount: number;
    bossesSurvived: number;
    bonesByBiome: Record<'park' | 'canyon' | 'night', number>;
    obstaclesByBiome: Record<'park' | 'canyon' | 'night', number>;
    maxCombo: number;
  }) => void;
  onPauseRequest: () => void;
  controlBridgeRef: React.MutableRefObject<{
    triggerJump: () => void;
    setSlide: (active: boolean) => void;
    triggerDash: () => void;
    triggerBark: () => void;
  } | null>;
}

interface Obstacle {
  x: number;
  y: number;
  w: number;
  h: number;
  kind: 'hurdle' | 'prop' | 'barrel' | 'double_hurdle' | 'frisbee' | 'laser_wave';
  passed: boolean;
  rot: number;
  warnTimer: number;
  hint: 'jump' | 'slide' | 'dash';
}

interface Platform {
  x: number;
  y: number;
  w: number;
  h: number;
  passed: boolean;
}

interface SpringPad {
  x: number;
  y: number;
  w: number;
  h: number;
  compress: number;
}

interface Collectible {
  x: number;
  y: number;
  r: number;
  kind: 'bone' | 'shield' | 'magnet' | 'star_bone';
  collected: boolean;
  bobOffset: number;
}

interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  life: number;
  maxLife: number;
  color: string;
  shape: 'circle' | 'star' | 'rect' | 'diamond' | 'spark';
  gravity?: number;
  drag?: number;
  rot?: number;
  vrot?: number;
  neon?: boolean;
}

interface BarkWave {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
  delay: number;
}

interface ComboRing {
  x: number;
  y: number;
  radius: number;
  maxRadius: number;
  life: number;
  maxLife: number;
  color: string;
  lineWidth: number;
}

interface FloatingComboText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  stroke: string;
  size: number;
  life: number;
  maxLife: number;
  tier: 3 | 5 | 10;
}

interface WeatherMote {
  x: number;
  y: number;
  vx: number;
  vy: number;
  size: number;
  alpha: number;
  phase: number;
}

interface SpeedLine {
  x: number;
  y: number;
  len: number;
  speed: number;
  alpha: number;
}

export const RunnerCanvas: React.FC<RunnerCanvasProps> = ({
  gameState,
  difficulty,
  progress,
  settings,
  runKey,
  isRotatedLandscape = false,
  onHudUpdate,
  onBossSurvived,
  onGameOver,
  onPauseRequest,
  controlBridgeRef,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const gameStateRef = useRef(gameState);
  const settingsRef = useRef(settings);
  const progressRef = useRef(progress);
  const difficultyRef = useRef(difficulty);
  const rotatedRef = useRef(isRotatedLandscape);
  const onBossSurvivedRef = useRef(onBossSurvived);
  const loadedImgsRef = useRef<Partial<Record<'park' | 'canyon' | 'night', HTMLImageElement>>>({});

  gameStateRef.current = gameState;
  settingsRef.current = settings;
  progressRef.current = progress;
  difficultyRef.current = difficulty;
  rotatedRef.current = isRotatedLandscape;
  onBossSurvivedRef.current = onBossSurvived;

  useEffect(() => {
    (['park', 'canyon', 'night'] as const).forEach((b) => {
      if (loadedImgsRef.current[b]) return;
      const img = new Image();
      img.src = BIOME_IMAGES[b];
      img.onload = () => {
        loadedImgsRef.current[b] = img;
      };
    });
  }, []);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const loadedImgs = loadedImgsRef.current;
    const cfg = DIFFICULTY_CONFIG[difficultyRef.current];
    const upg = getPowerupStats(progressRef.current.unlockedItems);

    let cssWidth = canvas.clientWidth || window.innerWidth;
    let cssHeight = canvas.clientHeight || window.innerHeight;
    let viewScale = 1;
    let width = cssWidth;
    let height = cssHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      cssWidth = canvas.clientWidth || window.innerWidth;
      cssHeight = canvas.clientHeight || window.innerHeight;
      viewScale = Math.min(1, Math.max(0.45, Math.min(cssWidth / 920, cssHeight / 340)));
      width = cssWidth / viewScale;
      height = cssHeight / viewScale;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(cssWidth * dpr);
      canvas.height = Math.floor(cssHeight * dpr);
    };
    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(canvas);
    window.addEventListener('resize', resize);

    const getGroundY = () => Math.floor(height * 0.78);

    // Pre-seed ambient weather motes & speed lines
    const weather: WeatherMote[] = Array.from({ length: 28 }, () => ({
      x: Math.random() * width,
      y: Math.random() * (height * 0.78),
      vx: -40 - Math.random() * 80,
      vy: 18 + Math.random() * 35,
      size: 2 + Math.random() * 3.5,
      alpha: 0.25 + Math.random() * 0.45,
      phase: Math.random() * Math.PI * 2,
    }));

    const speedLines: SpeedLine[] = Array.from({ length: 16 }, () => ({
      x: Math.random() * width,
      y: Math.random() * (height * 0.76),
      len: 45 + Math.random() * 90,
      speed: 900 + Math.random() * 650,
      alpha: 0.16 + Math.random() * 0.3,
    }));

    // Simulation state
    const sim = {
      speed: cfg.baseSpeed,
      distancePx: 0,
      score: 0,
      bonusScore: 0,
      bones: 0,
      combo: 0,
      maxCombo: 0,
      comboTimer: 0,
      obstaclesCleared: 0,
      bonesByBiome: { park: 0, canyon: 0, night: 0 } as Record<'park' | 'canyon' | 'night', number>,
      obstaclesByBiome: { park: 0, canyon: 0, night: 0 } as Record<'park' | 'canyon' | 'night', number>,
      jumpsCount: 0,
      bossesSurvived: 0,
      biome: cfg.defaultBiome as 'park' | 'canyon' | 'night',
      bgScroll: 0,
      midScroll: 0,
      groundScroll: 0,
      spawnTimer: 1.0,
      hitstop: 0,
      shakeTime: 0,
      shakeMaxTime: 0.32,
      shakeIntensity: 0,
      hitFlash: 0,
      feverFlash: 0,
      comboFlash: 0,
      comboFlashColor: '#FBBF24',
      hasShield: upg.startWithShield,
      shieldCharges: upg.startWithShield ? upg.shieldMaxHits : 0,
      invulnTime: 0,
      magnetTime: 0,
      // Combo Fever Mode
      fever: 0,
      feverActive: false,
      feverTimer: 0,
      // Speed Dash Burst
      dashTimer: 0,
      dashCooldown: 0,
      // Sonic Bark Wave
      barkTimer: 0,
      barkCooldown: 0,
      barkWaves: [] as BarkWave[],
      // Camera tilt (radians)
      cameraTilt: 0,
      // Mini-boss Drone Chase
      boss: {
        active: false,
        x: width + 180,
        y: getGroundY() - 120,
        timer: 0,
        duration: 9.5,
        fireTimer: 1.6,
        nextTriggerMeters: difficultyRef.current === 'hard' || difficultyRef.current === 'extreme' ? 120 : 145,
        retreating: false,
        shotsFired: 0,
      },
      hudTick: 0,
      ended: false,
      dog: {
        x: Math.min(185, Math.max(120, width * 0.16)),
        y: getGroundY(),
        vy: 0,
        w: 62,
        h: 46,
        onGround: true,
        onPlatform: false,
        jumpsUsed: 0,
        coyoteTimer: 0,
        jumpBuffer: 0,
        sliding: false,
        runCycle: 0,
        scaleX: 1,
        scaleY: 1,
        earFlop: 0,
        blinkTimer: 2.2,
      },
      obstacles: [] as Obstacle[],
      platforms: [] as Platform[],
      springs: [] as SpringPad[],
      collectibles: [] as Collectible[],
      particles: [] as Particle[],
      comboRings: [] as ComboRing[],
      comboTexts: [] as FloatingComboText[],
      trailTimer: 0,
    };

    const getParticleCap = () => {
      const qual = settingsRef.current.graphicsQuality;
      return qual === 'low' ? 45 : qual === 'medium' ? 95 : 160;
    };

    const spawnParticles = (
      x: number,
      y: number,
      count: number,
      color: string,
      speedScale = 1,
      shape: Particle['shape'] = 'circle'
    ) => {
      const qual = settingsRef.current.graphicsQuality;
      const mult = qual === 'low' ? 0.35 : qual === 'medium' ? 0.65 : 1;
      const cap = getParticleCap();
      const total = Math.max(1, Math.round(count * mult));
      for (let i = 0; i < total; i++) {
        if (sim.particles.length >= cap) break;
        const angle = Math.random() * Math.PI * 2;
        const spd = (50 + Math.random() * 200) * speedScale;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 60,
          size: 3 + Math.random() * 4.5,
          life: 0.35 + Math.random() * 0.35,
          maxLife: 0.7,
          color,
          shape,
        });
      }
    };

    const triggerShake = (duration: number, intensity: number) => {
      if (sim.shakeTime <= 0.02) {
        sim.shakeTime = duration;
        sim.shakeMaxTime = duration;
        sim.shakeIntensity = intensity;
      } else if (intensity >= sim.shakeIntensity) {
        sim.shakeTime = Math.max(sim.shakeTime, duration);
        sim.shakeMaxTime = Math.max(sim.shakeMaxTime, sim.shakeTime);
        sim.shakeIntensity = intensity;
      } else {
        sim.shakeTime = Math.max(sim.shakeTime, duration * 0.75);
      }
    };

    const spawnFloatingBurst = (
      x: number,
      y: number,
      count: number,
      colors: string[],
      speedScale: number,
      shapes: Particle['shape'][]
    ) => {
      const qual = settingsRef.current.graphicsQuality;
      const mult = qual === 'low' ? 0.45 : qual === 'medium' ? 0.75 : 1;
      const cap = getParticleCap() + 40;
      const total = Math.max(4, Math.round(count * mult));
      for (let i = 0; i < total; i++) {
        if (sim.particles.length >= cap) break;
        const angle = (Math.PI * 2 * i) / total + (Math.random() - 0.5) * 0.45;
        const spd = (80 + Math.random() * 210) * speedScale;
        const maxLife = 0.65 + Math.random() * 0.45;
        sim.particles.push({
          x,
          y,
          vx: Math.cos(angle) * spd,
          vy: Math.sin(angle) * spd - 95 * speedScale,
          size: 4 + Math.random() * 5.5,
          life: maxLife,
          maxLife,
          color: colors[i % colors.length],
          shape: shapes[i % shapes.length],
          gravity: -18 + Math.random() * 90,
          drag: 0.94,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 9,
        });
      }
    };

    const triggerComboMilestone = (tier: 3 | 5 | 10, originX: number, originY: number) => {
      const cx = (originX + sim.dog.x) * 0.5;
      const cy = Math.min(originY, sim.dog.y - 34);
      soundEngine.playComboMilestone(tier);

      if (tier === 3) {
        triggerShake(0.22, 6.5);
        sim.comboFlash = 0.16;
        sim.comboFlashColor = '#FBBF24';
        sim.comboRings.push({
          x: cx,
          y: cy,
          radius: 14,
          maxRadius: 95,
          life: 0.46,
          maxLife: 0.46,
          color: '#FBBF24',
          lineWidth: 4,
        });
        spawnFloatingBurst(
          cx,
          cy,
          20,
          ['#FBBF24', '#FDE047', '#F97316'],
          0.95,
          ['star', 'diamond', 'circle']
        );
        sim.comboTexts.push({
          x: cx,
          y: cy - 20,
          vy: -68,
          text: 'x3!',
          color: '#FEF08A',
          stroke: '#B45309',
          size: 28,
          life: 0.95,
          maxLife: 0.95,
          tier: 3,
        });
      } else if (tier === 5) {
        triggerShake(0.32, 10.5);
        sim.comboFlash = 0.24;
        sim.comboFlashColor = '#38BDF8';
        sim.comboRings.push(
          {
            x: cx,
            y: cy,
            radius: 18,
            maxRadius: 135,
            life: 0.54,
            maxLife: 0.54,
            color: '#38BDF8',
            lineWidth: 5,
          },
          {
            x: cx,
            y: cy,
            radius: 8,
            maxRadius: 98,
            life: 0.42,
            maxLife: 0.42,
            color: '#FBBF24',
            lineWidth: 3.5,
          }
        );
        spawnFloatingBurst(
          cx,
          cy,
          30,
          ['#38BDF8', '#FBBF24', '#FDE047', '#FFFFFF'],
          1.2,
          ['star', 'diamond', 'rect']
        );
        sim.comboTexts.push({
          x: cx,
          y: cy - 26,
          vy: -78,
          text: 'x5!',
          color: '#E0F2FE',
          stroke: '#0369A1',
          size: 36,
          life: 1.1,
          maxLife: 1.1,
          tier: 5,
        });
      } else {
        triggerShake(0.45, 15);
        sim.comboFlash = 0.34;
        sim.comboFlashColor = '#F472B6';
        sim.comboRings.push(
          {
            x: cx,
            y: cy,
            radius: 22,
            maxRadius: 195,
            life: 0.68,
            maxLife: 0.68,
            color: '#FBBF24',
            lineWidth: 6,
          },
          {
            x: cx,
            y: cy,
            radius: 12,
            maxRadius: 145,
            life: 0.55,
            maxLife: 0.55,
            color: '#F472B6',
            lineWidth: 5,
          },
          {
            x: cx,
            y: cy,
            radius: 6,
            maxRadius: 105,
            life: 0.45,
            maxLife: 0.45,
            color: '#38BDF8',
            lineWidth: 4,
          }
        );
        spawnFloatingBurst(
          cx,
          cy,
          44,
          ['#FBBF24', '#F472B6', '#38BDF8', '#34D399', '#FEF08A'],
          1.45,
          ['star', 'diamond', 'rect', 'circle']
        );
        sim.comboTexts.push({
          x: cx,
          y: cy - 32,
          vy: -88,
          text: 'x10!!',
          color: '#FEF08A',
          stroke: '#BE185D',
          size: 46,
          life: 1.3,
          maxLife: 1.3,
          tier: 10,
        });
      }
    };

    const addFever = (amount: number) => {
      if (sim.feverActive || sim.ended) return;
      sim.fever = Math.min(100, sim.fever + amount * upg.feverChargeMult);
      if (sim.fever >= 100) {
        sim.feverActive = true;
        sim.feverTimer = upg.feverDuration;
        sim.feverFlash = 0.34;
        triggerShake(0.28, sim.combo >= 5 ? 10 : 7.5);
        soundEngine.playFeverStart(sim.combo);
        spawnParticles(sim.dog.x, sim.dog.y - 26, 26, '#FBBF24', 1.45, 'star');
        spawnParticles(sim.dog.x, sim.dog.y - 26, 18, '#22D3EE', 1.4, 'diamond');
      }
    };

    const performJump = () => {
      if (gameStateRef.current !== 'PLAYING' || sim.ended) return;
      const dog = sim.dog;
      const canGroundJump = dog.onGround || dog.coyoteTimer > 0;

      if (canGroundJump) {
        dog.vy = -720;
        dog.onGround = false;
        dog.onPlatform = false;
        dog.coyoteTimer = 0;
        dog.jumpsUsed = 1;
        dog.sliding = false;
        dog.scaleX = 0.82;
        dog.scaleY = 1.24;
        sim.jumpsCount++;
        const pitch = sim.biome === 'night' ? 1.08 : sim.biome === 'canyon' ? 1.04 : 1;
        soundEngine.playJump(pitch);
        spawnParticles(dog.x, dog.y, 7, '#E2E8F0', 0.7);
      } else if (dog.jumpsUsed < 2) {
        dog.vy = -660;
        dog.jumpsUsed = 2;
        dog.sliding = false;
        dog.scaleX = 0.84;
        dog.scaleY = 1.22;
        sim.jumpsCount++;
        soundEngine.playDoubleJump();
        spawnParticles(dog.x, dog.y - 10, 11, '#FBBF24', 0.9, 'star');
      } else {
        dog.jumpBuffer = 0.14;
      }
    };

    const setSlide = (active: boolean) => {
      if (gameStateRef.current !== 'PLAYING' || sim.ended) return;
      const dog = sim.dog;
      if (active && !dog.onGround) {
        dog.vy = Math.max(dog.vy, 780);
      }
      if (active && dog.onGround && !dog.sliding) {
        soundEngine.playSlide();
        dog.scaleX = 1.25;
        dog.scaleY = 0.72;
      }
      dog.sliding = active;
    };

    const BARK_COOLDOWN = 5.5;

    const spawnNeonSparks = (x: number, y: number, count: number, speedMult = 1) => {
      const cap =
        settingsRef.current.graphicsQuality === 'low'
          ? 28
          : settingsRef.current.graphicsQuality === 'medium'
            ? 85
            : 150;
      const palette = ['#22D3EE', '#38BDF8', '#F472B6', '#FEF08A', '#A855F7'];
      for (let i = 0; i < count; i++) {
        if (sim.particles.length >= cap) break;
        const speed = (220 + Math.random() * 340) * speedMult;
        const ang = Math.PI + (Math.random() - 0.5) * 0.85;
        const life = 0.24 + Math.random() * 0.28;
        sim.particles.push({
          x: x + (Math.random() - 0.5) * 14,
          y: y + (Math.random() - 0.5) * 26,
          vx: Math.cos(ang) * speed,
          vy: Math.sin(ang) * speed * 0.65,
          size: 2.2 + Math.random() * 2.6,
          life,
          maxLife: life,
          color: palette[Math.floor(Math.random() * palette.length)],
          shape: 'spark',
          gravity: 40,
          drag: 0.94,
          neon: true,
        });
      }
    };

    const performDash = () => {
      if (gameStateRef.current !== 'PLAYING' || sim.ended) return;
      if (sim.dashCooldown > 0 || sim.dashTimer > 0) return;
      sim.dashTimer = upg.dashDuration;
      sim.dashCooldown = upg.dashCooldown;
      sim.dog.sliding = false;
      sim.dog.scaleX = 1.32;
      sim.dog.scaleY = 0.78;
      triggerShake(0.18, 6);
      soundEngine.playDash();
      spawnNeonSparks(sim.dog.x - 14, sim.dog.y - 24, 18, 1.25);
      spawnParticles(sim.dog.x - 10, sim.dog.y - 24, 12, '#38BDF8', 1.35, 'diamond');
      spawnParticles(sim.dog.x - 10, sim.dog.y - 24, 8, '#FBBF24', 1.15, 'star');
    };

    const performBark = () => {
      if (gameStateRef.current !== 'PLAYING' || sim.ended) return;
      if (sim.barkCooldown > 0) return;
      sim.barkCooldown = BARK_COOLDOWN;
      sim.barkTimer = 0.42;
      const mouthX = sim.dog.x + 30;
      const mouthY = sim.dog.y - (sim.dog.sliding ? 18 : 34);
      sim.dog.scaleX = 1.24;
      sim.dog.scaleY = 0.88;
      triggerShake(0.16, 5.5);
      soundEngine.playBark();

      // Staggered directional sonic bark wave arcs
      sim.barkWaves.push(
        {
          x: mouthX,
          y: mouthY,
          radius: 14,
          maxRadius: 195,
          life: 0.38,
          maxLife: 0.38,
          color: '#22D3EE',
          lineWidth: 6,
          delay: 0,
        },
        {
          x: mouthX,
          y: mouthY,
          radius: 10,
          maxRadius: 270,
          life: 0.46,
          maxLife: 0.46,
          color: '#FBBF24',
          lineWidth: 4.5,
          delay: 0.055,
        },
        {
          x: mouthX,
          y: mouthY,
          radius: 8,
          maxRadius: 345,
          life: 0.54,
          maxLife: 0.54,
          color: '#E0F2FE',
          lineWidth: 3.5,
          delay: 0.11,
        }
      );

      spawnParticles(mouthX + 8, mouthY, 12, '#22D3EE', 1.1, 'star');
      spawnParticles(mouthX + 12, mouthY, 8, '#FBBF24', 0.95, 'diamond');
      sim.comboTexts.push({
        x: mouthX + 34,
        y: mouthY - 24,
        vy: -56,
        text: 'WOOF!',
        color: '#E0F2FE',
        stroke: '#0284C7',
        size: 24,
        life: 0.65,
        maxLife: 0.65,
        tier: 3,
      });

      // Clear small nearby flying bats/frisbees and ground hurdles within sonic range
      let cleared = 0;
      for (let i = sim.obstacles.length - 1; i >= 0; i--) {
        const o = sim.obstacles[i];
        const distAhead = o.x - sim.dog.x;
        const canClear =
          o.kind === 'frisbee' ||
          o.kind === 'prop' ||
          o.kind === 'barrel' ||
          o.kind === 'hurdle';
        if (canClear && distAhead > -40 && distAhead < 380) {
          spawnParticles(o.x + o.w / 2, o.y - o.h / 2, 16, '#22D3EE', 1.25, 'star');
          spawnParticles(o.x + o.w / 2, o.y - o.h / 2, 8, '#FBBF24', 1.0, 'diamond');
          sim.obstacles.splice(i, 1);
          sim.obstaclesCleared++;
          sim.obstaclesByBiome[sim.biome] = (sim.obstaclesByBiome[sim.biome] || 0) + 1;
          sim.bonusScore += 30;
          addFever(8);
          cleared++;
        }
      }
      if (cleared > 0) {
        soundEngine.playSmash();
        triggerShake(0.2, 7.5);
      }
    };

    controlBridgeRef.current = {
      triggerJump: performJump,
      setSlide,
      triggerDash: performDash,
      triggerBark: performBark,
    };

    const heldKeys = new Set<string>();
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && gameStateRef.current === 'PLAYING') {
        e.preventDefault();
        onPauseRequest();
        return;
      }
      if (gameStateRef.current !== 'PLAYING') return;
      if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (!heldKeys.has(e.code)) {
          heldKeys.add(e.code);
          performJump();
        }
      } else if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        e.preventDefault();
        heldKeys.add(e.code);
        setSlide(true);
      } else if (e.code === 'ShiftLeft' || e.code === 'ShiftRight' || e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        performDash();
      } else if (e.code === 'KeyB' || e.code === 'KeyE') {
        e.preventDefault();
        performBark();
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      heldKeys.delete(e.code);
      if (e.code === 'ArrowDown' || e.code === 'KeyS') {
        setSlide(false);
      }
    };

    const onBlur = () => {
      heldKeys.clear();
      setSlide(false);
    };

    let touchStartX = 0;
    let touchStartY = 0;
    const onPointerDown = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      touchStartX = e.clientX;
      touchStartY = e.clientY;
      performJump();
    };
    const onPointerMove = (e: PointerEvent) => {
      if (gameStateRef.current !== 'PLAYING') return;
      if (e.buttons > 0) {
        const swipeDownDelta = rotatedRef.current
          ? touchStartX - e.clientX
          : e.clientY - touchStartY;
        const swipeRightDelta = rotatedRef.current
          ? e.clientY - touchStartY
          : e.clientX - touchStartX;
        if (swipeDownDelta > 36) {
          setSlide(true);
        } else if (swipeRightDelta > 62) {
          performDash();
        }
      }
    };
    const onPointerUp = () => {
      setSlide(false);
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', onBlur);
    canvas.addEventListener('pointerdown', onPointerDown);
    canvas.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    const spawnPattern = () => {
      const groundY = getGroundY();
      const startX = width + 90;
      const roll = Math.random();

      // Skip normal heavy patterns while mini-boss drone is actively firing waves
      if (sim.boss.active && !sim.boss.retreating) {
        if (roll < 0.45) {
          // Helpful bone line or powerup during chase
          for (let i = 0; i < 3; i++) {
            sim.collectibles.push({
              x: startX + i * 38,
              y: groundY - (roll < 0.2 ? 32 : 112),
              r: 12,
              kind: 'bone',
              collected: false,
              bobOffset: i * 0.5,
            });
          }
        }
        return;
      }

      // Elevated Platform + Spring Pad combo pattern
      if (roll > 0.77 && sim.distancePx > 500) {
        const platW = 200 + Math.random() * 80;
        const platY = groundY - 122;
        sim.springs.push({
          x: startX - 42,
          y: groundY,
          w: 44,
          h: 18,
          compress: 0,
        });
        sim.platforms.push({
          x: startX + 35,
          y: platY,
          w: platW,
          h: 20,
          passed: false,
        });
        // Bonus bones along elevated deck + one high-value star bone
        for (let i = 0; i < 4; i++) {
          sim.collectibles.push({
            x: startX + 65 + i * 48,
            y: platY - 26,
            r: i === 3 ? 14 : 12,
            kind: i === 3 ? 'star_bone' : 'bone',
            collected: false,
            bobOffset: i * 0.6,
          });
        }
        // Optional hurdle underneath for exciting upper/lower path choice
        if (Math.random() < 0.7) {
          sim.obstacles.push({
            x: startX + 95,
            y: groundY,
            w: 36,
            h: 50,
            kind: 'hurdle',
            passed: false,
            rot: 0,
            warnTimer: 0,
            hint: 'jump',
          });
        }
        return;
      }

      // Dynamic Hazard Wave (double rhythm sequence)
      if (roll > 0.66 && sim.distancePx > 1400) {
        const o1: Obstacle = {
          x: startX,
          y: groundY,
          w: 36,
          h: 50,
          kind: 'hurdle',
          passed: false,
          rot: 0,
          warnTimer: 0,
          hint: 'jump',
        };
        const o2: Obstacle = {
          x: startX + 215,
          y: groundY - 62,
          w: 54,
          h: 22,
          kind: 'frisbee',
          passed: false,
          rot: 0,
          warnTimer: 0.75,
          hint: 'slide',
        };
        sim.obstacles.push(o1, o2);
        soundEngine.playWarning();
        for (let i = 0; i < 2; i++) {
          sim.collectibles.push({
            x: startX + 18,
            y: groundY - 122,
            r: 12,
            kind: 'bone',
            collected: false,
            bobOffset: i,
          });
        }
        return;
      }

      let obs: Obstacle;
      if (roll < cfg.flyingObstacleChance) {
        obs = {
          x: startX + 80,
          y: groundY - 62,
          w: 54,
          h: 22,
          kind: 'frisbee',
          passed: false,
          rot: 0,
          warnTimer: 0.85,
          hint: 'slide',
        };
        soundEngine.playWarning();
        for (let i = 0; i < 3; i++) {
          sim.collectibles.push({
            x: startX + 55 + i * 36,
            y: groundY - 22,
            r: 12,
            kind: 'bone',
            collected: false,
            bobOffset: i * 0.7,
          });
        }
      } else if (roll < cfg.flyingObstacleChance + 0.22) {
        obs = {
          x: startX,
          y: groundY,
          w: 44,
          h: 44,
          kind: 'barrel',
          passed: false,
          rot: 0,
          warnTimer: 0.55,
          hint: 'jump',
        };
        soundEngine.playWarning();
        sim.collectibles.push({
          x: startX + 22,
          y: groundY - 120,
          r: 12,
          kind: 'bone',
          collected: false,
          bobOffset: 0,
        });
      } else if (roll < cfg.flyingObstacleChance + 0.39 && sim.distancePx > 950) {
        obs = {
          x: startX,
          y: groundY,
          w: 76,
          h: 48,
          kind: 'double_hurdle',
          passed: false,
          rot: 0,
          warnTimer: 0.45,
          hint: 'dash',
        };
        for (let i = -1; i <= 1; i++) {
          sim.collectibles.push({
            x: startX + 38 + i * 34,
            y: groundY - 135 + Math.abs(i) * 14,
            r: 12,
            kind: i === 0 ? 'star_bone' : 'bone',
            collected: false,
            bobOffset: i,
          });
        }
      } else if (roll < 0.56) {
        obs = {
          x: startX,
          y: groundY,
          w: 36,
          h: 52,
          kind: 'hurdle',
          passed: false,
          rot: 0,
          warnTimer: 0,
          hint: 'jump',
        };
        for (let i = -1; i <= 1; i++) {
          sim.collectibles.push({
            x: startX + 18 + i * 32,
            y: groundY - 118 + Math.abs(i) * 12,
            r: 12,
            kind: 'bone',
            collected: false,
            bobOffset: i,
          });
        }
      } else {
        obs = {
          x: startX,
          y: groundY,
          w: 34,
          h: 46,
          kind: 'prop',
          passed: false,
          rot: 0,
          warnTimer: 0,
          hint: 'jump',
        };
        sim.collectibles.push({
          x: startX + 17,
          y: groundY - 115,
          r: 12,
          kind: 'bone',
          collected: false,
          bobOffset: 0.4,
        });
      }

      sim.obstacles.push(obs);

      // Occasional powerup spawn
      const pRoll = Math.random();
      if (pRoll < 0.09 && sim.shieldCharges < upg.shieldMaxHits) {
        sim.collectibles.push({
          x: startX + 185,
          y: groundY - 95,
          r: 15,
          kind: 'shield',
          collected: false,
          bobOffset: 0,
        });
      } else if (pRoll > 0.91 && sim.magnetTime <= 0) {
        sim.collectibles.push({
          x: startX + 185,
          y: groundY - 100,
          r: 15,
          kind: 'magnet',
          collected: false,
          bobOffset: 1,
        });
      }
    };

    const drawMidground = (groundY: number) => {
      if (settingsRef.current.graphicsQuality === 'low') return;
      ctx.save();
      const gap = 220;
      const offset = sim.midScroll % gap;
      if (sim.biome === 'canyon') {
        ctx.fillStyle = 'rgba(124, 45, 18, 0.32)';
        for (let x = -offset - gap; x < width + gap; x += gap) {
          // Stylized mesa arches & ridges
          ctx.beginPath();
          ctx.moveTo(x, groundY);
          ctx.lineTo(x + 35, groundY - 58);
          ctx.lineTo(x + 125, groundY - 64);
          ctx.lineTo(x + 165, groundY);
          ctx.closePath();
          ctx.fill();
        }
      } else if (sim.biome === 'night') {
        ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        for (let x = -offset - gap; x < width + gap; x += gap) {
          // Pine clusters + warm glowing lamp posts
          ctx.beginPath();
          ctx.moveTo(x + 20, groundY);
          ctx.lineTo(x + 42, groundY - 68);
          ctx.lineTo(x + 64, groundY);
          ctx.closePath();
          ctx.fill();
          ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
          ctx.fillRect(x + 135, groundY - 54, 4, 54);
          ctx.fillStyle = 'rgba(253, 224, 71, 0.72)';
          ctx.beginPath();
          ctx.arc(x + 137, groundY - 56, 6, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(15, 23, 42, 0.55)';
        }
      } else {
        ctx.fillStyle = 'rgba(21, 128, 61, 0.28)';
        for (let x = -offset - gap; x < width + gap; x += gap) {
          ctx.beginPath();
          ctx.arc(x + 60, groundY, 52, Math.PI, 0);
          ctx.arc(x + 130, groundY, 38, Math.PI, 0);
          ctx.fill();
        }
      }
      ctx.restore();
    };

    const drawPlatform = (p: Platform) => {
      ctx.save();
      if (sim.biome === 'canyon') {
        ctx.fillStyle = '#B45309';
        ctx.strokeStyle = '#451A03';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F59E0B';
        ctx.fillRect(p.x + 4, p.y + 2, p.w - 8, 5);
      } else if (sim.biome === 'night') {
        ctx.fillStyle = '#1E293B';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#38BDF8';
        ctx.fillRect(p.x + 6, p.y + 2, p.w - 12, 4);
      } else {
        ctx.fillStyle = '#92400E';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(p.x, p.y, p.w, p.h, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#22C55E';
        ctx.fillRect(p.x + 2, p.y, p.w - 4, 6);
      }
      // Subtle support struts down toward horizon
      ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
      ctx.fillRect(p.x + 14, p.y + p.h, 6, 26);
      ctx.fillRect(p.x + p.w - 20, p.y + p.h, 6, 26);
      ctx.restore();
    };

    const drawSpringPad = (s: SpringPad) => {
      ctx.save();
      const squeeze = s.compress > 0 ? 0.45 : 1;
      const topY = s.y - s.h * squeeze;
      // Base
      ctx.fillStyle = '#334155';
      ctx.fillRect(s.x, s.y - 6, s.w, 6);
      // Coils
      ctx.strokeStyle = '#F59E0B';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(s.x + 8, s.y - 6);
      ctx.lineTo(s.x + s.w - 8, topY + 6);
      ctx.moveTo(s.x + s.w - 8, s.y - 6);
      ctx.lineTo(s.x + 8, topY + 6);
      ctx.stroke();
      // Top bounce cap
      ctx.fillStyle = sim.biome === 'night' ? '#38BDF8' : '#10B981';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(s.x - 2, topY, s.w + 4, 9, 4);
      ctx.fill();
      ctx.stroke();
      // Up arrow badge
      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 12px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('▲', s.x + s.w / 2, topY - 6);
      ctx.restore();
    };

    const drawBossDrone = (timeSec: number) => {
      if (!sim.boss.active) return;
      const bx = sim.boss.x;
      const by = sim.boss.y + Math.sin(timeSec * 5.2) * 10;
      ctx.save();
      ctx.translate(bx, by);

      // Hover glow thruster
      const glow = ctx.createRadialGradient(0, 28, 4, 0, 28, 36);
      glow.addColorStop(0, 'rgba(244, 63, 94, 0.7)');
      glow.addColorStop(1, 'rgba(244, 63, 94, 0)');
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(0, 28, 36, 0, Math.PI * 2);
      ctx.fill();

      // Propeller arms
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(-46, -12);
      ctx.lineTo(46, -12);
      ctx.stroke();
      const rotorW = 14 + Math.sin(timeSec * 45) * 8;
      ctx.fillStyle = '#38BDF8';
      ctx.fillRect(-46 - rotorW / 2, -20, rotorW, 4);
      ctx.fillRect(46 - rotorW / 2, -20, rotorW, 4);

      // Main chassis
      ctx.fillStyle = sim.biome === 'night' ? '#1E293B' : '#334155';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(-34, -22, 68, 42, 16);
      ctx.fill();
      ctx.stroke();

      // Glowing aggressive visor
      const flash = Math.floor(timeSec * 6) % 2 === 0;
      ctx.fillStyle = flash ? '#F43F5E' : '#F59E0B';
      ctx.beginPath();
      ctx.roundRect(-24, -8, 32, 12, 6);
      ctx.fill();
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(-20, -5, 10, 3);

      // Cannon barrel pointing left toward dog
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(-48, 2, 18, 12);
      ctx.fillStyle = '#F43F5E';
      ctx.fillRect(-50, 4, 4, 8);

      ctx.restore();
    };

    const drawDog = (groundY: number, timeSec: number) => {
      const dog = sim.dog;
      const breed = DOG_BREEDS.find((b) => b.id === progressRef.current.selectedBreed) ?? DOG_BREEDS[0];
      const collar = SHOP_ITEMS.find((i) => i.id === progressRef.current.selectedCollar) ?? SHOP_ITEMS[0];
      const accId = progressRef.current.selectedAccessory;

      // Ground shadow
      const heightRatio = Math.max(0.32, 1 - (groundY - dog.y) / 240);
      if (settingsRef.current.graphicsQuality !== 'low') {
        ctx.fillStyle = `rgba(2, 6, 23, ${0.32 * heightRatio})`;
        ctx.beginPath();
        ctx.ellipse(dog.x, groundY + 4, 34 * heightRatio, 7 * heightRatio, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Blink if brief post-shield invulnerability
      if (sim.invulnTime > 0 && Math.floor(timeSec * 16) % 2 === 0) {
        ctx.save();
        ctx.globalAlpha = 0.55;
      } else {
        ctx.save();
      }

      ctx.translate(dog.x, dog.y);

      const crouchScaleY = dog.sliding ? 0.6 : 1;
      const crouchScaleX = dog.sliding ? 1.2 : 1;
      ctx.scale(dog.scaleX * crouchScaleX, dog.scaleY * crouchScaleY);

      const cycleSpeed = sim.dashTimer > 0 ? 28 : sim.feverActive ? 22 : 16;
      const stride = dog.onGround ? Math.sin(dog.runCycle * cycleSpeed) : 0.85;
      const bob = dog.onGround && !dog.sliding ? Math.abs(Math.cos(dog.runCycle * cycleSpeed)) * -4.5 : 0;
      ctx.translate(0, bob);

      // Dash streak aura
      if (sim.dashTimer > 0) {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.beginPath();
        ctx.ellipse(-18, -26, 56, 26, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      // Fever golden rainbow aura
      if (sim.feverActive) {
        const pulse = 1 + Math.sin(timeSec * 16) * 0.1;
        ctx.strokeStyle = '#FBBF24';
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(4, -26, 48 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Shield aura (double ring when reinforced 2-hit shield is active)
      if (sim.shieldCharges > 0) {
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.fillStyle = sim.shieldCharges >= 2 ? 'rgba(56, 189, 248, 0.2)' : 'rgba(56, 189, 248, 0.14)';
        ctx.lineWidth = sim.shieldCharges >= 2 ? 3.2 : 2.8;
        ctx.beginPath();
        ctx.arc(4, -26, 44, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (sim.shieldCharges >= 2) {
          ctx.strokeStyle = 'rgba(186, 230, 253, 0.85)';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(4, -26, 51, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Hero cape
      if (accId === 'acc_cape' || sim.feverActive) {
        ctx.fillStyle = sim.feverActive ? '#F59E0B' : '#DC2626';
        ctx.strokeStyle = sim.feverActive ? '#FEF08A' : '#F59E0B';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(-4, -36);
        ctx.quadraticCurveTo(-38, -44 + stride * 8, -50, -14 + stride * 7);
        ctx.quadraticCurveTo(-24, -10, -4, -20);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Expressive wagging tail
      const tailWag = Math.sin(timeSec * (sim.feverActive || sim.dashTimer > 0 ? 28 : 14)) * 9;
      ctx.strokeStyle = '#0F172A';
      ctx.fillStyle = breed.coat;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(-24, -26);
      ctx.quadraticCurveTo(-40, -42 + tailWag, -33, -52 + tailWag * 0.8);
      ctx.quadraticCurveTo(-24, -44, -19, -30);
      ctx.fill();
      ctx.stroke();

      // Back legs (articulated knee tilt)
      ctx.fillStyle = breed.ear;
      ctx.beginPath();
      ctx.roundRect(-22 + stride * 12, -18, 9, 18, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(10 - stride * 12, -18, 9, 18, 4);
      ctx.fill();
      ctx.stroke();

      // Body
      ctx.fillStyle = breed.coat;
      ctx.beginPath();
      ctx.ellipse(0, -25, 28, 16, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Belly
      ctx.fillStyle = breed.belly;
      ctx.beginPath();
      ctx.ellipse(4, -19, 18, 8, 0, 0, Math.PI * 2);
      ctx.fill();

      // Dalmatian spots
      if (breed.spots) {
        ctx.fillStyle = '#1E293B';
        ctx.beginPath();
        ctx.arc(-10, -29, 3.8, 0, Math.PI * 2);
        ctx.arc(4, -33, 3, 0, Math.PI * 2);
        ctx.arc(14, -25, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      // Front legs
      ctx.fillStyle = breed.coat;
      ctx.beginPath();
      ctx.roundRect(-14 - stride * 13, -16, 9, 17, 4);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.roundRect(16 + stride * 13, -16, 9, 17, 4);
      ctx.fill();
      ctx.stroke();

      // Collar
      ctx.strokeStyle = collar.color;
      ctx.lineWidth = 6;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(13, -39);
      ctx.quadraticCurveTo(21, -30, 18, -20);
      ctx.stroke();
      ctx.fillStyle = '#FBBF24';
      ctx.strokeStyle = '#0F172A';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(21, -20, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Bandana
      if (accId === 'acc_bandana') {
        ctx.fillStyle = '#F43F5E';
        ctx.beginPath();
        ctx.moveTo(10, -34);
        ctx.lineTo(27, -27);
        ctx.lineTo(14, -15);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // Head
      ctx.fillStyle = breed.coat;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.arc(24, -44, 17, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Happy tongue during Fever / Dash
      if (sim.feverActive || sim.dashTimer > 0) {
        ctx.fillStyle = '#FB7185';
        ctx.beginPath();
        ctx.ellipse(39, -32, 4.5, 6, 0.25, 0, Math.PI * 2);
        ctx.fill();
      }

      // Muzzle
      ctx.fillStyle = breed.muzzle;
      ctx.beginPath();
      ctx.ellipse(36, -39, 10, 7.5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Nose
      ctx.fillStyle = '#0F172A';
      ctx.beginPath();
      ctx.ellipse(44, -42, 4, 3, 0, 0, Math.PI * 2);
      ctx.fill();

      // Ears with vertical velocity flop animation
      const flop = Math.max(-0.5, Math.min(0.65, dog.vy / 1100));
      ctx.save();
      ctx.translate(14, -52);
      ctx.rotate(flop);
      ctx.fillStyle = breed.ear;
      if (breed.id === 'corgi' || breed.id === 'husky' || breed.id === 'shepherd' || breed.id === 'shiba') {
        ctx.beginPath();
        ctx.moveTo(-1, -3);
        ctx.lineTo(3, -19);
        ctx.lineTo(11, -6);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.ellipse(-1, 8, 6.5, 12, 0.25, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();

      // Eye with natural blink
      const isBlinking = dog.blinkTimer < 0.08;
      if (isBlinking) {
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(26, -48);
        ctx.lineTo(32, -48);
        ctx.stroke();
      } else {
        ctx.fillStyle = '#0F172A';
        ctx.beginPath();
        ctx.arc(29, -48, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#FFFFFF';
        ctx.beginPath();
        ctx.arc(30, -49, 1, 0, Math.PI * 2);
        ctx.fill();
      }

      // Sunglasses
      if (accId === 'acc_shades') {
        ctx.fillStyle = '#0F172A';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.roundRect(22, -53, 13, 8, 2);
        ctx.fill();
        ctx.stroke();
      }

      // Cap
      if (accId === 'acc_cap') {
        ctx.fillStyle = '#2563EB';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.arc(24, -55, 13, Math.PI, 0);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(24, -56, 19, 3.5);
      }

      // Crown
      if (accId === 'acc_crown') {
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.moveTo(14, -58);
        ctx.lineTo(17, -70);
        ctx.lineTo(22, -63);
        ctx.lineTo(25, -72);
        ctx.lineTo(29, -63);
        ctx.lineTo(34, -70);
        ctx.lineTo(35, -58);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      ctx.restore();
    };

    const drawObstacle = (o: Obstacle) => {
      // Large, high-visibility warning alert + action cue arrow before fast incoming hazards
      if (o.warnTimer > 0 && o.x > width - 85) {
        const alertY = o.y - o.h / 2;
        const alertX = width - 58;
        const pulse = 1 + Math.sin(performance.now() * 0.025) * 0.14;
        const flashOn = Math.floor(performance.now() / 110) % 2 === 0;

        ctx.save();
        ctx.strokeStyle = flashOn ? 'rgba(239, 68, 68, 0.6)' : 'rgba(245, 158, 11, 0.5)';
        ctx.lineWidth = 3.2;
        ctx.setLineDash([14, 10]);
        ctx.beginPath();
        ctx.moveTo(sim.dog.x + 36, alertY);
        ctx.lineTo(alertX - 42, alertY);
        ctx.stroke();
        ctx.setLineDash([]);

        ctx.fillStyle = flashOn ? 'rgba(239, 68, 68, 0.3)' : 'rgba(245, 158, 11, 0.25)';
        ctx.beginPath();
        ctx.arc(alertX, alertY, 42 * pulse, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = flashOn ? '#EF4444' : '#F59E0B';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(alertX, alertY, 28 * pulse, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        ctx.fillStyle = '#FFFFFF';
        ctx.font = '900 28px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        const symbol = o.hint === 'slide' ? '↓' : o.hint === 'dash' ? '⚡' : '↑';
        ctx.fillText(symbol, alertX, alertY + 1);

        ctx.fillStyle = flashOn ? '#FCA5A5' : '#FDE68A';
        ctx.font = 'bold 20px sans-serif';
        ctx.fillText('«', alertX - 40, alertY + 1);
        ctx.restore();
      }

      ctx.save();
      if (o.kind === 'hurdle' || o.kind === 'double_hurdle') {
        ctx.fillStyle = sim.biome === 'night' ? '#334155' : sim.biome === 'canyon' ? '#92400E' : '#78350F';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.fillRect(o.x, o.y - o.h, 8, o.h);
        ctx.strokeRect(o.x, o.y - o.h, 8, o.h);
        ctx.fillRect(o.x + o.w - 8, o.y - o.h, 8, o.h);
        ctx.strokeRect(o.x + o.w - 8, o.y - o.h, 8, o.h);

        const bars = o.kind === 'double_hurdle' ? [o.y - o.h + 4, o.y - o.h + 22] : [o.y - o.h + 4];
        for (const by of bars) {
          ctx.fillStyle = sim.biome === 'night' ? '#E0F2FE' : '#FFFFFF';
          ctx.fillRect(o.x - 2, by, o.w + 4, 10);
          ctx.fillStyle = sim.biome === 'night' ? '#0EA5E9' : sim.biome === 'canyon' ? '#F59E0B' : '#EF4444';
          for (let sx = 0; sx < o.w; sx += 16) {
            ctx.fillRect(o.x + sx, by, 8, 10);
          }
          ctx.strokeRect(o.x - 2, by, o.w + 4, 10);
        }
      } else if (o.kind === 'prop') {
        if (sim.biome === 'canyon') {
          ctx.fillStyle = '#15803D';
          ctx.strokeStyle = '#052E16';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(o.x + 10, o.y - o.h, 14, o.h, 6);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.roundRect(o.x, o.y - o.h + 14, 12, 8, 4);
          ctx.fill();
          ctx.stroke();
          ctx.beginPath();
          ctx.roundRect(o.x + 22, o.y - o.h + 10, 11, 8, 4);
          ctx.fill();
          ctx.stroke();
        } else if (sim.biome === 'night') {
          ctx.fillStyle = '#475569';
          ctx.strokeStyle = '#38BDF8';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(o.x, o.y);
          ctx.lineTo(o.x + 8, o.y - o.h);
          ctx.lineTo(o.x + o.w - 6, o.y - o.h + 8);
          ctx.lineTo(o.x + o.w, o.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#E2E8F0';
          ctx.beginPath();
          ctx.ellipse(o.x + o.w / 2, o.y - o.h + 6, 12, 5, 0, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = '#DC2626';
          ctx.strokeStyle = '#0F172A';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.roundRect(o.x + 5, o.y - o.h + 8, o.w - 10, o.h - 8, 5);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#991B1B';
          ctx.beginPath();
          ctx.arc(o.x + o.w / 2, o.y - o.h + 10, 12, Math.PI, 0);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = '#E2E8F0';
          ctx.fillRect(o.x, o.y - o.h + 20, o.w, 8);
          ctx.strokeRect(o.x, o.y - o.h + 20, o.w, 8);
        }
      } else if (o.kind === 'barrel') {
        const cx = o.x + o.w / 2;
        const cy = o.y - o.h / 2;
        ctx.translate(cx, cy);
        ctx.rotate(o.rot);
        ctx.fillStyle = sim.biome === 'night' ? '#0F172A' : sim.biome === 'canyon' ? '#92400E' : '#B45309';
        ctx.strokeStyle = sim.biome === 'night' ? '#38BDF8' : '#0F172A';
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, o.w / 2, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = sim.biome === 'night' ? '#22D3EE' : '#FDE68A';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-o.w / 3, 0);
        ctx.lineTo(o.w / 3, 0);
        ctx.moveTo(0, -o.h / 3);
        ctx.lineTo(0, o.h / 3);
        ctx.stroke();
      } else if (o.kind === 'laser_wave') {
        ctx.fillStyle = '#F43F5E';
        ctx.strokeStyle = '#FFE4E6';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.roundRect(o.x, o.y - o.h, o.w, o.h, o.h / 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#FFFFFF';
        ctx.fillRect(o.x + 8, o.y - o.h / 2 - 2, o.w - 16, 4);
      } else if (o.kind === 'frisbee') {
        ctx.fillStyle = sim.biome === 'night' ? '#A855F7' : '#38BDF8';
        ctx.strokeStyle = '#0F172A';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(o.x + o.w / 2, o.y - o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F43F5E';
        ctx.beginPath();
        ctx.ellipse(o.x + o.w / 2, o.y - o.h / 2 - 2, o.w / 3, o.h / 4, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    };

    const drawCollectible = (c: Collectible, timeSec: number) => {
      const bobY = c.y + Math.sin(timeSec * 5 + c.bobOffset) * 5;
      ctx.save();
      ctx.translate(c.x, bobY);
      if (c.kind === 'bone' || c.kind === 'star_bone') {
        const isStar = c.kind === 'star_bone';
        if (isStar) {
          ctx.fillStyle = 'rgba(251, 191, 36, 0.28)';
          ctx.beginPath();
          ctx.arc(0, 0, 17, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.fillStyle = isStar ? '#F59E0B' : '#FDE68A';
        ctx.strokeStyle = isStar ? '#FEF08A' : '#B45309';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(-10, -4, 20, 8, 3);
        ctx.fill();
        ctx.stroke();
        [
          [-10, -4],
          [-10, 4],
          [10, -4],
          [10, 4],
        ].forEach(([bx, by]) => {
          ctx.beginPath();
          ctx.arc(bx, by, 4.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        });
      } else if (c.kind === 'shield') {
        ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#E0F2FE';
        ctx.beginPath();
        ctx.moveTo(0, -8);
        ctx.lineTo(7, -4);
        ctx.lineTo(5, 6);
        ctx.lineTo(0, 9);
        ctx.lineTo(-5, 6);
        ctx.lineTo(-7, -4);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillStyle = 'rgba(244, 63, 94, 0.25)';
        ctx.strokeStyle = '#FB7185';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.arc(0, 0, 15, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = '#FFE4E6';
        ctx.lineWidth = 3.5;
        ctx.beginPath();
        ctx.arc(0, 2, 7, Math.PI, 0);
        ctx.stroke();
      }
      ctx.restore();
    };

    let lastTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0.001), 0.05);
      const groundY = getGroundY();
      const timeSec = now / 1000;

      if (gameStateRef.current === 'PLAYING' && !sim.ended) {
        if (sim.hitstop > 0) {
          sim.hitstop -= dt;
        } else {
          // Cooldowns & timers
          if (sim.dashCooldown > 0) sim.dashCooldown = Math.max(0, sim.dashCooldown - dt);
          if (sim.dashTimer > 0) sim.dashTimer = Math.max(0, sim.dashTimer - dt);
          if (sim.barkCooldown > 0) sim.barkCooldown = Math.max(0, sim.barkCooldown - dt);
          if (sim.barkTimer > 0) sim.barkTimer = Math.max(0, sim.barkTimer - dt);
          if (sim.invulnTime > 0) sim.invulnTime = Math.max(0, sim.invulnTime - dt);
          if (sim.magnetTime > 0) sim.magnetTime = Math.max(0, sim.magnetTime - dt);
          if (sim.shakeTime > 0) {
            sim.shakeTime = Math.max(0, sim.shakeTime - dt);
            if (sim.shakeTime === 0) {
              sim.shakeIntensity = 0;
              sim.shakeMaxTime = 0.32;
            }
          }
          if (sim.hitFlash > 0) sim.hitFlash = Math.max(0, sim.hitFlash - dt);
          if (sim.feverFlash > 0) sim.feverFlash = Math.max(0, sim.feverFlash - dt);
          if (sim.comboFlash > 0) sim.comboFlash = Math.max(0, sim.comboFlash - dt);

          if (sim.feverActive) {
            sim.feverTimer -= dt;
            sim.fever = Math.max(0, (sim.feverTimer / upg.feverDuration) * 100);
            if (sim.feverTimer <= 0) {
              sim.feverActive = false;
              sim.fever = 0;
            }
          }

          // Speed ramp with Dash & Fever multipliers
          sim.speed = Math.min(cfg.maxSpeed, sim.speed + cfg.speedRamp * dt);
          const speedBoost = sim.dashTimer > 0 ? 1.72 : sim.feverActive ? 1.24 : 1;
          const activeSpeed = sim.speed * speedBoost;
          const dx = activeSpeed * dt;
          sim.distancePx += dx;
          const distMeters = Math.floor(sim.distancePx / 38);

          const nextBiome: 'park' | 'canyon' | 'night' =
            cfg.defaultBiome === 'night'
              ? 'night'
              : distMeters >= 700
                ? 'night'
                : distMeters >= 320 || cfg.defaultBiome === 'canyon'
                  ? 'canyon'
                  : 'park';
          if (nextBiome !== sim.biome) {
            sim.biome = nextBiome;
            soundEngine.setLevelMood(difficultyRef.current, nextBiome);
          }

          const feverMult = sim.feverActive ? 2 : 1;
          sim.score =
            Math.floor(distMeters * 2.5 * cfg.scoreMultiplier) * feverMult +
            sim.bones * 15 * feverMult +
            sim.obstaclesCleared * 10 * feverMult +
            sim.bonusScore;

          sim.bgScroll += dx * 0.14;
          sim.midScroll += dx * 0.42;
          sim.groundScroll += dx;

          if (sim.comboTimer > 0) {
            sim.comboTimer -= dt;
            if (sim.comboTimer <= 0) sim.combo = 0;
          }

          // Smooth camera tilt based on vertical velocity / dash
          const targetTilt =
            sim.dashTimer > 0
              ? -0.025
              : !sim.dog.onGround
                ? Math.max(-0.028, Math.min(0.028, sim.dog.vy / 22000))
                : 0;
          sim.cameraTilt += (targetTilt - sim.cameraTilt) * Math.min(1, dt * 10);

          // Mini-boss Drone Chase trigger & attack loop
          if (!sim.boss.active && distMeters >= sim.boss.nextTriggerMeters) {
            sim.boss.active = true;
            sim.boss.retreating = false;
            sim.boss.x = width + 140;
            sim.boss.y = groundY - 125;
            sim.boss.timer = 0;
            sim.boss.fireTimer = 1.4;
            sim.boss.shotsFired = 0;
            soundEngine.playBossIncoming();
          }

          if (sim.boss.active) {
            sim.boss.timer += dt;
            if (!sim.boss.retreating) {
              const targetX = width - 92;
              sim.boss.x += (targetX - sim.boss.x) * Math.min(1, dt * 4);
              sim.boss.fireTimer -= dt;
              if (sim.boss.fireTimer <= 0 && sim.boss.shotsFired < 4) {
                sim.boss.shotsFired++;
                const isHigh = sim.boss.shotsFired % 2 === 0;
                const projY = isHigh ? groundY - 58 : groundY - 10;
                sim.obstacles.push({
                  x: sim.boss.x - 40,
                  y: projY,
                  w: 62,
                  h: 22,
                  kind: 'laser_wave',
                  passed: false,
                  rot: 0,
                  warnTimer: 0.72,
                  hint: isHigh ? 'slide' : 'jump',
                });
                soundEngine.playWarning();
                sim.boss.fireTimer = 2.05;
              }
              if (sim.boss.timer >= sim.boss.duration || (sim.boss.shotsFired >= 4 && sim.boss.fireTimer < -0.2)) {
                sim.boss.retreating = true;
                sim.bossesSurvived++;
                sim.bonusScore += 250;
                addFever(25);
                soundEngine.playBossDefeated();
                spawnParticles(sim.boss.x, sim.boss.y, 24, '#FBBF24', 1.4, 'star');
                onBossSurvivedRef.current?.();
              }
            } else {
              sim.boss.x += 420 * dt;
              if (sim.boss.x > width + 180) {
                sim.boss.active = false;
                sim.boss.nextTriggerMeters = distMeters + 210;
              }
            }
          }

          // Dog physics (supports elevated platforms + ground)
          const dog = sim.dog;
          dog.x = Math.min(185, Math.max(120, width * 0.16)) + (sim.dashTimer > 0 ? 44 : 0);
          dog.runCycle += dt * (activeSpeed / 420);
          dog.scaleX += (1 - dog.scaleX) * Math.min(1, dt * 14);
          dog.scaleY += (1 - dog.scaleY) * Math.min(1, dt * 14);
          dog.blinkTimer -= dt;
          if (dog.blinkTimer <= 0) dog.blinkTimer = 2.6 + Math.random() * 2.4;

          const prevY = dog.y;
          if (dog.onGround) {
            // Check if walked off an elevated platform edge
            if (dog.onPlatform) {
              const supported = sim.platforms.some(
                (p) => dog.x + 16 > p.x && dog.x - 16 < p.x + p.w && Math.abs(dog.y - p.y) < 12
              );
              if (!supported) {
                dog.onGround = false;
                dog.onPlatform = false;
                dog.coyoteTimer = 0.09;
              }
            } else {
              dog.y = groundY;
              dog.coyoteTimer = 0.09;
            }
          } else {
            dog.coyoteTimer = Math.max(0, dog.coyoteTimer - dt);
            dog.vy += 1960 * dt;
            dog.y += dog.vy * dt;

            // One-way elevated platform landing check
            if (dog.vy >= 0) {
              for (const p of sim.platforms) {
                if (
                  dog.x + 18 > p.x &&
                  dog.x - 18 < p.x + p.w &&
                  prevY <= p.y + 8 &&
                  dog.y >= p.y
                ) {
                  dog.y = p.y;
                  dog.vy = 0;
                  dog.onGround = true;
                  dog.onPlatform = true;
                  dog.jumpsUsed = 0;
                  dog.scaleX = 1.18;
                  dog.scaleY = 0.84;
                  if (!p.passed) {
                    p.passed = true;
                    addFever(10);
                    sim.bonusScore += 30;
                  }
                  spawnParticles(dog.x, p.y, 5, '#FBBF24', 0.55, 'star');
                  break;
                }
              }
            }

            if (!dog.onGround && dog.y >= groundY) {
              dog.y = groundY;
              dog.vy = 0;
              dog.onGround = true;
              dog.onPlatform = false;
              dog.jumpsUsed = 0;
              dog.scaleX = 1.2;
              dog.scaleY = 0.82;
              spawnParticles(dog.x, groundY, 5, '#CBD5E1', 0.55);
              if (dog.jumpBuffer > 0) {
                dog.jumpBuffer = 0;
                performJump();
              }
            }
          }
          if (dog.jumpBuffer > 0) dog.jumpBuffer = Math.max(0, dog.jumpBuffer - dt);

          // Richer trail particles
          sim.trailTimer -= dt;
          if (sim.trailTimer <= 0 && (dog.onGround || sim.dashTimer > 0 || sim.feverActive || progressRef.current.selectedTrail !== 'trail_dust')) {
            sim.trailTimer = sim.dashTimer > 0 ? 0.018 : sim.feverActive ? 0.032 : progressRef.current.selectedTrail === 'trail_dust' ? 0.09 : 0.045;
            const trailItem = SHOP_ITEMS.find((i) => i.id === progressRef.current.selectedTrail);
            let tColor = trailItem?.color ?? '#E2E8F0';
            let tShape: Particle['shape'] = 'circle';
            if (sim.dashTimer > 0) {
              // Glowing neon trail sparks stream during speed dash burst
              spawnNeonSparks(dog.x - 22, dog.y - 22, 3, 1.0);
              tColor = Math.floor(timeSec * 30) % 2 === 0 ? '#22D3EE' : '#F472B6';
              tShape = 'diamond';
            } else if (sim.feverActive || progressRef.current.selectedTrail === 'trail_rainbow') {
              const palette = ['#F43F5E', '#F59E0B', '#10B981', '#38BDF8', '#A855F7'];
              tColor = palette[Math.floor(timeSec * 14) % palette.length];
              tShape = 'star';
            } else if (progressRef.current.selectedTrail === 'trail_gold' || progressRef.current.selectedTrail === 'trail_comet') {
              tShape = 'star';
            }
            spawnParticles(dog.x - 24, dog.y - 12, 1, tColor, 0.35, tShape);
          }

          // Spawn obstacles / platforms / springs / waves
          sim.spawnTimer -= dt;
          if (sim.spawnTimer <= 0) {
            spawnPattern();
            const speedFactor = cfg.baseSpeed / sim.speed;
            sim.spawnTimer =
              (cfg.spawnIntervalMin + Math.random() * (cfg.spawnIntervalMax - cfg.spawnIntervalMin)) *
              Math.max(0.72, speedFactor);
          }

          // Update platforms
          for (let i = sim.platforms.length - 1; i >= 0; i--) {
            sim.platforms[i].x -= dx;
            if (sim.platforms[i].x + sim.platforms[i].w < -120) {
              sim.platforms.splice(i, 1);
            }
          }

          // Update spring bounce pads
          for (let i = sim.springs.length - 1; i >= 0; i--) {
            const s = sim.springs[i];
            s.x -= dx;
            if (s.compress > 0) s.compress = Math.max(0, s.compress - dt);
            if (
              dog.x + 20 > s.x &&
              dog.x - 16 < s.x + s.w &&
              dog.y >= s.y - s.h - 10 &&
              dog.y <= s.y + 6 &&
              dog.vy >= 0
            ) {
              dog.vy = -960;
              dog.onGround = false;
              dog.onPlatform = false;
              dog.jumpsUsed = 1;
              dog.scaleX = 0.78;
              dog.scaleY = 1.3;
              s.compress = 0.25;
              soundEngine.playBounce();
              addFever(8);
              spawnParticles(s.x + s.w / 2, s.y - s.h, 14, '#10B981', 1.25, 'star');
            }
            if (s.x + s.w < -100) sim.springs.splice(i, 1);
          }

          // Dog hitbox
          const dogH = dog.sliding ? 26 : 42;
          const dogLeft = dog.x - 20;
          const dogRight = dog.x + 24;
          const dogTop = dog.y - dogH;
          const dogBottom = dog.y - 3;

          // Update obstacles
          for (let i = sim.obstacles.length - 1; i >= 0; i--) {
            const o = sim.obstacles[i];
            if (o.warnTimer > 0) {
              o.warnTimer -= dt;
              continue;
            }
            const extraSpeed =
              o.kind === 'laser_wave' ? 1.48 : o.kind === 'barrel' ? 1.15 : o.kind === 'frisbee' ? 1.25 : 1;
            o.x -= dx * extraSpeed;
            if (o.kind === 'barrel') {
              o.rot -= dt * 7.5;
            }

            if (!o.passed && o.x + o.w < dogLeft) {
              o.passed = true;
              sim.obstaclesCleared++;
              sim.obstaclesByBiome[sim.biome] = (sim.obstaclesByBiome[sim.biome] || 0) + 1;
              addFever(o.kind === 'laser_wave' ? 14 : 5);
            }

            const oLeft = o.x + 5;
            const oRight = o.x + o.w - 5;
            const oTop = o.y - o.h + 4;
            const oBottom = o.y - 2;

            if (dogRight > oLeft && dogLeft < oRight && dogBottom > oTop && dogTop < oBottom) {
              if (sim.dashTimer > 0 || sim.feverActive) {
                // Smash right through obstacles!
                sim.obstaclesCleared++;
                sim.obstaclesByBiome[sim.biome] = (sim.obstaclesByBiome[sim.biome] || 0) + 1;
                sim.bonusScore += sim.dashTimer > 0 ? upg.dashSmashBonus : 40;
                triggerShake(0.16, 7);
                addFever(10);
                soundEngine.playSmash();
                spawnParticles(o.x + o.w / 2, o.y - o.h / 2, 18, '#FBBF24', 1.45, 'diamond');
                sim.obstacles.splice(i, 1);
                continue;
              }
              if (sim.invulnTime > 0) {
                continue;
              }
              if (sim.shieldCharges > 0) {
                sim.shieldCharges -= 1;
                sim.hasShield = sim.shieldCharges > 0;
                sim.invulnTime = upg.shieldInvulnAfterBreak;
                sim.hitstop = 0.055;
                triggerShake(0.24, 10);
                soundEngine.playHit(true);
                spawnParticles(dog.x, dog.y - 24, 24, '#38BDF8', 1.45, 'star');
                if (upg.shieldShockwave) {
                  // Lv 2+ shockwave clears nearby obstacles on screen
                  for (let j = sim.obstacles.length - 1; j >= 0; j--) {
                    if (sim.obstacles[j].x < dog.x + 360) {
                      spawnParticles(sim.obstacles[j].x, sim.obstacles[j].y - 20, 8, '#38BDF8', 1.1);
                      sim.obstacles.splice(j, 1);
                    }
                  }
                } else {
                  sim.obstacles.splice(i, 1);
                }
                continue;
              } else {
                sim.ended = true;
                sim.hitstop = 0.075;
                triggerShake(0.32, 13);
                sim.hitFlash = 0.28;
                soundEngine.playHit(false);
                spawnParticles(dog.x, dog.y - 22, 28, '#F43F5E', 1.55);
                const finalDist = Math.floor(sim.distancePx / 38);
                onHudUpdate({
                  score: sim.score,
                  distance: finalDist,
                  bones: sim.bones,
                  combo: sim.combo,
                  obstaclesCleared: sim.obstaclesCleared,
                  biome: sim.biome,
                  hasShield: sim.shieldCharges > 0,
                  shieldCharges: sim.shieldCharges,
                  magnetTime: sim.magnetTime,
                  fever: sim.fever,
                  feverActive: sim.feverActive,
                  dashCooldownPct: upg.dashCooldown > 0 ? sim.dashCooldown / upg.dashCooldown : 0,
                  dashing: sim.dashTimer > 0,
                  barkCooldownPct: sim.barkCooldown / BARK_COOLDOWN,
                  barking: sim.barkTimer > 0,
                  bossActive: sim.boss.active,
                  bossTimeRatio: sim.boss.active ? Math.min(1, sim.boss.timer / sim.boss.duration) : 0,
                });
                onGameOver({
                  score: sim.score,
                  distance: finalDist,
                  bonesEarned: sim.bones,
                  obstaclesCleared: sim.obstaclesCleared,
                  jumpsCount: sim.jumpsCount,
                  bossesSurvived: sim.bossesSurvived,
                  bonesByBiome: { ...sim.bonesByBiome },
                  obstaclesByBiome: { ...sim.obstaclesByBiome },
                  maxCombo: sim.maxCombo,
                });
                break;
              }
            }

            if (o.x + o.w < -140) {
              sim.obstacles.splice(i, 1);
            }
          }

          // Update collectibles (Magnet pull + auto-pull during Fever)
          const magnetActive = sim.magnetTime > 0 || sim.feverActive;
          const pullRadius = sim.feverActive ? 420 : upg.magnetRadius;
          for (let i = sim.collectibles.length - 1; i >= 0; i--) {
            const c = sim.collectibles[i];
            c.x -= dx;

            if (magnetActive && (c.kind === 'bone' || c.kind === 'star_bone')) {
              const distToDog = Math.hypot(dog.x - c.x, dog.y - 25 - c.y);
              if (distToDog < pullRadius) {
                c.x += (dog.x - c.x) * Math.min(1, dt * 12);
                c.y += (dog.y - 25 - c.y) * Math.min(1, dt * 12);
              }
            }

            const d = Math.hypot(dog.x - c.x, dog.y - 25 - c.y);
            if (d < 36) {
              if (c.kind === 'bone' || c.kind === 'star_bone') {
                const value = c.kind === 'star_bone' ? 3 : 1;
                sim.bones += value;
                sim.bonesByBiome[sim.biome] = (sim.bonesByBiome[sim.biome] || 0) + value;
                sim.combo++;
                if (sim.combo > sim.maxCombo) sim.maxCombo = sim.combo;
                sim.comboTimer = 2.4;
                addFever(c.kind === 'star_bone' ? 14 : 7);
                soundEngine.playBoneCollect(sim.combo);
                spawnParticles(c.x, c.y, c.kind === 'star_bone' ? 12 : 7, '#FBBF24', 0.9, 'star');
                if (sim.combo === 3 || sim.combo === 5 || sim.combo === 10) {
                  triggerComboMilestone(sim.combo, c.x, c.y);
                }
              } else if (c.kind === 'shield') {
                sim.shieldCharges = upg.shieldMaxHits;
                sim.hasShield = true;
                soundEngine.playPowerup();
                spawnParticles(c.x, c.y, 14, '#38BDF8', 1.1, 'star');
              } else if (c.kind === 'magnet') {
                sim.magnetTime = upg.magnetDuration;
                soundEngine.playPowerup();
                spawnParticles(c.x, c.y, 14, '#FB7185', 1.1, 'star');
              }
              sim.collectibles.splice(i, 1);
              continue;
            }
            if (c.x < -60) sim.collectibles.splice(i, 1);
          }

          // Update particles
          for (let i = sim.particles.length - 1; i >= 0; i--) {
            const p = sim.particles[i];
            if (p.drag) {
              const factor = Math.pow(p.drag, dt * 60);
              p.vx *= factor;
              p.vy *= factor;
            }
            p.x += p.vx * dt;
            p.y += p.vy * dt;
            p.vy += (p.gravity ?? 320) * dt;
            if (p.rot !== undefined && p.vrot !== undefined) {
              p.rot += p.vrot * dt;
            }
            p.life -= dt;
            if (p.life <= 0) sim.particles.splice(i, 1);
          }

          // Update combo shockwave rings
          for (let i = sim.comboRings.length - 1; i >= 0; i--) {
            const r = sim.comboRings[i];
            r.life -= dt;
            const progress = 1 - Math.max(0, r.life / r.maxLife);
            const eased = 1 - Math.pow(1 - progress, 3);
            r.radius = r.maxRadius * eased;
            if (r.life <= 0) sim.comboRings.splice(i, 1);
          }

          // Update directional sonic bark waves
          for (let i = sim.barkWaves.length - 1; i >= 0; i--) {
            const w = sim.barkWaves[i];
            if (w.delay > 0) {
              w.delay -= dt;
              continue;
            }
            w.life -= dt;
            const prog = 1 - Math.max(0, w.life / w.maxLife);
            const eased = 1 - Math.pow(1 - prog, 2.6);
            w.radius = 12 + (w.maxRadius - 12) * eased;
            w.x += sim.speed * 0.25 * dt;
            if (w.life <= 0) sim.barkWaves.splice(i, 1);
          }

          // Update floating combo texts
          for (let i = sim.comboTexts.length - 1; i >= 0; i--) {
            const ft = sim.comboTexts[i];
            ft.y += ft.vy * dt;
            ft.vy *= Math.pow(0.95, dt * 60);
            ft.life -= dt;
            if (ft.life <= 0) sim.comboTexts.splice(i, 1);
          }

          // Update ambient weather motes
          if (settingsRef.current.graphicsQuality !== 'low') {
            for (const m of weather) {
              m.x += (m.vx - activeSpeed * 0.25) * dt;
              m.y += (m.vy + Math.sin(timeSec * 2 + m.phase) * 14) * dt;
              if (m.x < -20) m.x = width + 20;
              if (m.y > groundY) m.y = -10;
            }
          }

          // Update speed lines
          if (settingsRef.current.graphicsQuality !== 'low' && (sim.dashTimer > 0 || sim.feverActive || sim.speed > cfg.baseSpeed + 120)) {
            for (const l of speedLines) {
              l.x -= l.speed * (sim.dashTimer > 0 ? 1.8 : 1) * dt;
              if (l.x + l.len < 0) {
                l.x = width + 40;
                l.y = Math.random() * groundY;
              }
            }
          }

          // Throttled HUD snapshot
          sim.hudTick += dt;
          if (sim.hudTick >= 0.08) {
            sim.hudTick = 0;
            onHudUpdate({
              score: sim.score,
              distance: distMeters,
              bones: sim.bones,
              combo: sim.combo,
              obstaclesCleared: sim.obstaclesCleared,
              biome: sim.biome,
              hasShield: sim.shieldCharges > 0,
              shieldCharges: sim.shieldCharges,
              magnetTime: sim.magnetTime,
              fever: sim.fever,
              feverActive: sim.feverActive,
              dashCooldownPct: upg.dashCooldown > 0 ? sim.dashCooldown / upg.dashCooldown : 0,
              dashing: sim.dashTimer > 0,
              barkCooldownPct: sim.barkCooldown / BARK_COOLDOWN,
              barking: sim.barkTimer > 0,
              bossActive: sim.boss.active,
              bossTimeRatio: sim.boss.active ? Math.min(1, sim.boss.timer / sim.boss.duration) : 0,
            });
          }
        }
      } else if (sim.ended) {
        if (sim.shakeTime > 0) sim.shakeTime = Math.max(0, sim.shakeTime - dt);
        if (sim.hitFlash > 0) sim.hitFlash = Math.max(0, sim.hitFlash - dt);
        if (sim.comboFlash > 0) sim.comboFlash = Math.max(0, sim.comboFlash - dt);
        for (let i = sim.particles.length - 1; i >= 0; i--) {
          const p = sim.particles[i];
          if (p.drag) {
            const factor = Math.pow(p.drag, dt * 60);
            p.vx *= factor;
            p.vy *= factor;
          }
          p.x += p.vx * dt;
          p.y += p.vy * dt;
          p.vy += (p.gravity ?? 320) * dt;
          if (p.rot !== undefined && p.vrot !== undefined) p.rot += p.vrot * dt;
          p.life -= dt;
          if (p.life <= 0) sim.particles.splice(i, 1);
        }
        for (let i = sim.comboRings.length - 1; i >= 0; i--) {
          const r = sim.comboRings[i];
          r.life -= dt;
          const progress = 1 - Math.max(0, r.life / r.maxLife);
          r.radius = r.maxRadius * (1 - Math.pow(1 - progress, 3));
          if (r.life <= 0) sim.comboRings.splice(i, 1);
        }
        for (let i = sim.comboTexts.length - 1; i >= 0; i--) {
          const ft = sim.comboTexts[i];
          ft.y += ft.vy * dt;
          ft.vy *= Math.pow(0.95, dt * 60);
          ft.life -= dt;
          if (ft.life <= 0) sim.comboTexts.splice(i, 1);
        }
      }

      // Render frame
      ctx.save();
      ctx.scale(dpr * viewScale, dpr * viewScale);

      // Gentle camera tilt (high quality only, respects reducedMotion)
      if (!settingsRef.current.reducedMotion && settingsRef.current.graphicsQuality === 'high' && Math.abs(sim.cameraTilt) > 0.001) {
        ctx.translate(width / 2, height / 2);
        ctx.rotate(sim.cameraTilt);
        ctx.translate(-width / 2, -height / 2);
      }

      if (sim.shakeTime > 0 && !settingsRef.current.reducedMotion) {
        const denom = Math.max(0.18, sim.shakeMaxTime);
        const mag = sim.shakeIntensity * Math.min(1, sim.shakeTime / denom);
        ctx.translate((Math.random() - 0.5) * mag * 2, (Math.random() - 0.5) * mag * 2);
      }

      // Far parallax backdrop
      const biomeImg = loadedImgs[sim.biome];
      if (biomeImg && biomeImg.complete && biomeImg.naturalWidth > 0) {
        const scale = Math.max(width / biomeImg.width, groundY / biomeImg.height);
        const drawW = biomeImg.width * scale;
        const drawH = biomeImg.height * scale;
        const offset = (sim.bgScroll * 0.5) % drawW;
        ctx.drawImage(biomeImg, -offset, 0, drawW, drawH);
        ctx.drawImage(biomeImg, drawW - offset - 1, 0, drawW, drawH);
        ctx.fillStyle = sim.biome === 'night' ? 'rgba(2, 6, 23, 0.25)' : 'rgba(15, 23, 42, 0.09)';
        ctx.fillRect(0, 0, width, groundY);
      } else {
        const sky = ctx.createLinearGradient(0, 0, 0, groundY);
        if (sim.biome === 'canyon') {
          sky.addColorStop(0, '#7C2D12');
          sky.addColorStop(1, '#FDBA74');
        } else if (sim.biome === 'night') {
          sky.addColorStop(0, '#0F172A');
          sky.addColorStop(1, '#312E81');
        } else {
          sky.addColorStop(0, '#38BDF8');
          sky.addColorStop(1, '#BAE6FD');
        }
        ctx.fillStyle = sky;
        ctx.fillRect(0, 0, width, groundY);
      }

      // Midground silhouette parallax layer
      drawMidground(groundY);

      // Ambient weather motes (medium & high quality)
      if (settingsRef.current.graphicsQuality !== 'low') {
        ctx.save();
        for (const m of weather) {
          ctx.globalAlpha = m.alpha;
          ctx.fillStyle =
            sim.biome === 'canyon' ? '#FDE68A' : sim.biome === 'night' ? '#E0F2FE' : '#FCE7F3';
          if (sim.biome === 'canyon') {
            ctx.fillRect(m.x, m.y, m.size * 3.5, 1.5);
          } else {
            ctx.beginPath();
            ctx.arc(m.x, m.y, m.size, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Horizontal speed lines during Dash, Fever, or high velocity
      if (
        settingsRef.current.graphicsQuality !== 'low' &&
        !settingsRef.current.reducedMotion &&
        (sim.dashTimer > 0 || sim.feverActive || sim.speed > cfg.baseSpeed + 120)
      ) {
        ctx.save();
        ctx.strokeStyle = sim.dashTimer > 0 ? '#38BDF8' : sim.feverActive ? '#FBBF24' : '#FFFFFF';
        ctx.lineWidth = sim.dashTimer > 0 ? 2.5 : 1.6;
        for (const l of speedLines) {
          ctx.globalAlpha = sim.dashTimer > 0 || sim.feverActive ? l.alpha * 1.3 : l.alpha * 0.6;
          ctx.beginPath();
          ctx.moveTo(l.x, l.y);
          ctx.lineTo(l.x + l.len, l.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Ground track
      const groundGrad = ctx.createLinearGradient(0, groundY, 0, height);
      if (sim.biome === 'canyon') {
        groundGrad.addColorStop(0, '#B45309');
        groundGrad.addColorStop(0.15, '#78350F');
        groundGrad.addColorStop(1, '#451A03');
      } else if (sim.biome === 'night') {
        groundGrad.addColorStop(0, '#CBD5E1');
        groundGrad.addColorStop(0.14, '#334155');
        groundGrad.addColorStop(1, '#0F172A');
      } else {
        groundGrad.addColorStop(0, '#4ADE80');
        groundGrad.addColorStop(0.14, '#D97706');
        groundGrad.addColorStop(1, '#78350F');
      }
      ctx.fillStyle = groundGrad;
      ctx.fillRect(0, groundY, width, height - groundY);

      ctx.fillStyle = sim.biome === 'canyon' ? '#F59E0B' : sim.biome === 'night' ? '#38BDF8' : '#22C55E';
      ctx.fillRect(0, groundY - 4, width, 8);

      // Scrolling track dashes
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      const dashGap = 90;
      const dashOffset = sim.groundScroll % dashGap;
      for (let x = -dashOffset; x < width; x += dashGap) {
        ctx.fillRect(x, groundY + 26, 36, 4);
      }

      // Horizontal distance milestone flags every 50m
      const pxPer50m = 50 * 38;
      const firstMarkerPx = Math.max(pxPer50m, Math.floor((sim.distancePx - 200) / pxPer50m) * pxPer50m);
      for (let mPx = firstMarkerPx; mPx <= sim.distancePx + width + 100; mPx += pxPer50m) {
        const mx = sim.dog.x + (mPx - sim.distancePx);
        if (mx < -40 || mx > width + 40) continue;
        const metersLabel = Math.round(mPx / 38);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.65)';
        ctx.fillRect(mx - 2, groundY - 34, 4, 34);
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.roundRect(mx - 18, groundY - 52, 42, 18, 5);
        ctx.fill();
        ctx.fillStyle = '#0F172A';
        ctx.font = 'bold 10px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(`${metersLabel}m`, mx + 3, groundY - 43);
      }

      // Draw entities in depth order
      for (const p of sim.platforms) drawPlatform(p);
      for (const s of sim.springs) drawSpringPad(s);
      for (const c of sim.collectibles) drawCollectible(c, timeSec);
      for (const o of sim.obstacles) drawObstacle(o);
      drawBossDrone(timeSec);
      drawDog(groundY, timeSec);

      // Expanding combo shockwave rings
      for (const r of sim.comboRings) {
        const alpha = Math.max(0, r.life / r.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.9;
        ctx.strokeStyle = r.color;
        ctx.lineWidth = r.lineWidth * (0.4 + alpha * 0.8);
        ctx.beginPath();
        ctx.arc(r.x, r.y, Math.max(2, r.radius), 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Directional sonic bark wave arcs
      for (const w of sim.barkWaves) {
        if (w.delay > 0) continue;
        const alpha = Math.max(0, w.life / w.maxLife);
        ctx.save();
        ctx.globalAlpha = alpha * 0.92;
        ctx.strokeStyle = w.color;
        ctx.lineCap = 'round';
        ctx.lineWidth = w.lineWidth * (0.45 + alpha * 0.85);
        if (settingsRef.current.graphicsQuality !== 'low') {
          ctx.shadowColor = w.color;
          ctx.shadowBlur = 12;
        }
        ctx.beginPath();
        ctx.arc(w.x, w.y, Math.max(4, w.radius), -Math.PI * 0.38, Math.PI * 0.38);
        ctx.stroke();
        ctx.restore();
      }

      for (const p of sim.particles) {
        ctx.save();
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        if (p.shape === 'spark') {
          const speed = Math.hypot(p.vx, p.vy) || 1;
          const tailLen = Math.min(34, Math.max(10, speed * 0.055));
          const tx = p.x - (p.vx / speed) * tailLen;
          const ty = p.y - (p.vy / speed) * tailLen;
          ctx.lineCap = 'round';
          if (p.neon && settingsRef.current.graphicsQuality !== 'low') {
            ctx.shadowColor = p.color;
            ctx.shadowBlur = 14;
          }
          // Outer neon streak
          ctx.strokeStyle = p.color;
          ctx.lineWidth = p.size * (p.neon ? 2.1 : 1.4);
          ctx.beginPath();
          ctx.moveTo(tx, ty);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
          // White-hot inner core
          ctx.strokeStyle = '#FFFFFF';
          ctx.globalAlpha = alpha * 0.95;
          ctx.lineWidth = Math.max(1.2, p.size * 0.72);
          ctx.beginPath();
          ctx.moveTo((tx + p.x) * 0.5, (ty + p.y) * 0.5);
          ctx.lineTo(p.x, p.y);
          ctx.stroke();
        } else if (p.shape === 'diamond') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot ?? Math.PI / 4);
          ctx.fillRect(-p.size / 2, -p.size / 2, p.size, p.size);
        } else if (p.shape === 'rect') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot ?? 0);
          ctx.fillRect(-p.size * 0.7, -p.size * 0.32, p.size * 1.4, p.size * 0.64);
        } else if (p.shape === 'star') {
          ctx.translate(p.x, p.y);
          ctx.rotate(p.rot ?? 0);
          const outer = p.size * 1.15;
          const inner = p.size * 0.48;
          ctx.beginPath();
          for (let k = 0; k < 10; k++) {
            const rad = k % 2 === 0 ? outer : inner;
            const ang = (Math.PI / 5) * k - Math.PI / 2;
            if (k === 0) ctx.moveTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
            else ctx.lineTo(Math.cos(ang) * rad, Math.sin(ang) * rad);
          }
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      // Floating combo milestone callouts (x3!, x5!, x10!!)
      for (const ft of sim.comboTexts) {
        const lifeRatio = Math.max(0, ft.life / ft.maxLife);
        const age = 1 - lifeRatio;
        const popScale =
          age < 0.16
            ? 0.6 + (age / 0.16) * 0.85
            : age < 0.3
              ? 1.45 - ((age - 0.16) / 0.14) * 0.45
              : 1.0;
        const fade = lifeRatio < 0.35 ? lifeRatio / 0.35 : 1;
        ctx.save();
        ctx.globalAlpha = fade;
        ctx.translate(ft.x, ft.y);
        ctx.scale(popScale, popScale);
        if (ft.tier >= 5 && !settingsRef.current.reducedMotion) {
          ctx.rotate(Math.sin(age * 16) * (ft.tier === 10 ? 0.1 : 0.05));
        }
        ctx.font = `900 ${ft.size}px system-ui, -apple-system, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.lineWidth = ft.tier === 10 ? 6 : 4.5;
        ctx.lineJoin = 'round';
        ctx.strokeStyle = ft.stroke;
        ctx.strokeText(ft.text, 0, 0);
        ctx.fillStyle = ft.color;
        ctx.fillText(ft.text, 0, 0);
        ctx.restore();
      }

      if (sim.comboFlash > 0 && !settingsRef.current.reducedMotion) {
        ctx.save();
        ctx.globalAlpha = sim.comboFlash * 0.45;
        ctx.fillStyle = sim.comboFlashColor;
        ctx.fillRect(0, 0, width, height);
        ctx.restore();
      }
      if (sim.feverFlash > 0) {
        ctx.fillStyle = `rgba(251, 191, 36, ${sim.feverFlash * 0.45})`;
        ctx.fillRect(0, 0, width, height);
      }
      if (sim.hitFlash > 0) {
        ctx.fillStyle = `rgba(244, 63, 94, ${sim.hitFlash * 0.65})`;
        ctx.fillRect(0, 0, width, height);
      }

      ctx.restore();
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('resize', resize);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
      window.removeEventListener('blur', onBlur);
      canvas.removeEventListener('pointerdown', onPointerDown);
      canvas.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [runKey]);

  return (
    <canvas
      ref={canvasRef}
      className="block w-full h-full touch-none select-none cursor-pointer"
      aria-label="PawDash runner game canvas"
    />
  );
};
