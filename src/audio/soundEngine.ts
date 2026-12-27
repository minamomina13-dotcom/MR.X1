import type { AppSettings, DifficultyLevel } from '../types/game';

class SoundEngine {
  private ctx: AudioContext | null = null;
  private musicTimer: number | null = null;
  private stepIdx = 0;
  private settings: AppSettings = {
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
  private activeBiome: 'park' | 'canyon' | 'night' = 'park';
  private activeDifficulty: DifficultyLevel = 'normal';

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public updateSettings(next: AppSettings) {
    this.settings = next;
    if (next.muted || next.musicVolume <= 0.01) {
      this.stopMusic();
    }
  }

  public setLevelMood(difficulty: DifficultyLevel, biome: 'park' | 'canyon' | 'night') {
    this.activeDifficulty = difficulty;
    this.activeBiome = biome;
  }

  private getSfxGain(): number {
    if (this.settings.muted) return 0;
    return this.settings.masterVolume * this.settings.sfxVolume;
  }

  private getMusicGain(): number {
    if (this.settings.muted) return 0;
    return this.settings.masterVolume * this.settings.musicVolume;
  }

  private playTone(
    freqStart: number,
    freqEnd: number,
    duration: number,
    type: OscillatorType,
    gainPeak: number,
    delay = 0
  ) {
    const ctx = this.ensureContext();
    if (!ctx || gainPeak <= 0.001) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, now);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), now + duration);
    }
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  public playJump(biomePitch = 1) {
    const g = this.getSfxGain() * 0.22;
    this.playTone(260 * biomePitch, 560 * biomePitch, 0.14, 'triangle', g);
  }

  public playDoubleJump() {
    const g = this.getSfxGain() * 0.24;
    this.playTone(420, 780, 0.13, 'sine', g);
    this.playTone(620, 980, 0.11, 'triangle', g * 0.7, 0.04);
  }

  public playSlide() {
    const g = this.getSfxGain() * 0.14;
    this.playTone(240, 110, 0.12, 'sawtooth', g);
  }

  public playBoneCollect(combo = 1) {
    const g = this.getSfxGain() * 0.2;
    const mult = Math.min(1.5, 1 + (combo - 1) * 0.06);
    this.playTone(660 * mult, 880 * mult, 0.09, 'sine', g);
    this.playTone(990 * mult, 1320 * mult, 0.12, 'triangle', g * 0.75, 0.045);
  }

  private playElectricBurst(duration: number, gainPeak: number, delay = 0, freqStart = 1200, freqEnd = 3600) {
    const ctx = this.ensureContext();
    if (!ctx || gainPeak <= 0.001) return;
    const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < sampleCount; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / sampleCount);
    }
    const now = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.setValueAtTime(3.2, now);
    filter.frequency.setValueAtTime(freqStart, now);
    filter.frequency.exponentialRampToValueAtTime(Math.max(200, freqEnd), now + duration);
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    src.start(now);
    src.stop(now + duration + 0.02);
  }

  public playComboMilestone(tier: 3 | 5 | 10) {
    const g = this.getSfxGain() * (tier === 10 ? 0.28 : tier === 5 ? 0.24 : 0.2);
    if (g <= 0.001) return;
    if (tier === 3) {
      [587.33, 739.99, 880].forEach((f, i) => {
        this.playTone(f, f * 1.03, 0.14, 'triangle', g, i * 0.04);
      });
    } else if (tier === 5) {
      [659.25, 830.61, 987.77, 1318.51].forEach((f, i) => {
        this.playTone(f, f * 1.06, 0.18, 'triangle', g, i * 0.038);
        this.playTone(f * 2, f * 2.04, 0.11, 'sine', g * 0.45, i * 0.038 + 0.01);
      });
      this.playTone(220, 880, 0.19, 'sawtooth', g * 0.35, 0.01);
      this.playElectricBurst(0.18, g * 0.4, 0.02, 1400, 4200);
    } else {
      [523.25, 659.25, 783.99, 1046.5, 1318.51, 1567.98].forEach((f, i) => {
        this.playTone(f, f * 1.07, 0.24, 'triangle', g, i * 0.036);
        this.playTone(f * 2, f * 2.05, 0.14, 'sine', g * 0.5, i * 0.036 + 0.012);
      });
      this.playTone(180, 1120, 0.28, 'sawtooth', g * 0.42, 0.01);
      this.playElectricBurst(0.28, g * 0.5, 0.015, 1100, 5200);
      this.playElectricBurst(0.16, g * 0.35, 0.14, 2400, 6200);
    }
  }

  public playPowerup() {
    const g = this.getSfxGain() * 0.22;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      this.playTone(freq, freq * 1.04, 0.14, 'triangle', g, i * 0.05);
    });
  }

  public playHit(shielded = false) {
    const g = this.getSfxGain() * 0.3;
    if (shielded) {
      this.playTone(540, 220, 0.18, 'triangle', g);
      return;
    }
    this.playTone(170, 52, 0.28, 'sawtooth', g);
    this.playTone(110, 40, 0.24, 'square', g * 0.55, 0.02);
  }

  public playWarning() {
    const g = this.getSfxGain() * 0.28;
    if (g <= 0.001) return;
    // Urgent dual-tone hazard alert siren
    this.playTone(740, 980, 0.11, 'triangle', g, 0);
    this.playTone(740, 980, 0.11, 'square', g * 0.35, 0);
    this.playTone(880, 1240, 0.13, 'triangle', g * 1.05, 0.13);
    this.playTone(880, 1240, 0.13, 'square', g * 0.35, 0.13);
  }

  public playDash() {
    const g = this.getSfxGain() * 0.26;
    if (g <= 0.001) return;
    this.playTone(180, 880, 0.16, 'sawtooth', g * 0.65, 0);
    this.playTone(420, 1180, 0.22, 'triangle', g, 0.02);
  }

  public playSmash() {
    const g = this.getSfxGain() * 0.25;
    if (g <= 0.001) return;
    this.playTone(260, 75, 0.14, 'square', g * 0.7, 0);
    this.playTone(520, 960, 0.11, 'triangle', g * 0.75, 0.03);
  }

  public playBounce() {
    const g = this.getSfxGain() * 0.24;
    if (g <= 0.001) return;
    this.playTone(210, 780, 0.19, 'sine', g, 0);
    this.playTone(320, 1020, 0.16, 'triangle', g * 0.65, 0.04);
  }

  public playFeverStart(combo = 0) {
    const isHigh = combo >= 5;
    const isUltra = combo >= 10;
    const g = this.getSfxGain() * (isUltra ? 0.3 : isHigh ? 0.28 : 0.25);
    if (g <= 0.001) return;
    // Energetic sparkling chime arpeggio
    const notes = isUltra
      ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98, 2093.0]
      : isHigh
        ? [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98]
        : [523.25, 659.25, 783.99, 1046.5, 1318.5];
    notes.forEach((f, i) => {
      this.playTone(f, f * 1.06, 0.2, 'triangle', g, i * 0.04);
      this.playTone(f * 2, f * 2.02, 0.14, 'sine', g * 0.45, i * 0.04 + 0.01);
    });
    // Electric power-up sweep + crisp zap crackle
    this.playTone(160, isUltra ? 1320 : 980, 0.26, 'sawtooth', g * 0.48, 0);
    this.playTone(isUltra ? 880 : 660, isUltra ? 1760 : 1320, 0.18, 'square', g * 0.24, 0.08);
    this.playElectricBurst(isUltra ? 0.3 : 0.22, g * 0.55, 0.01, 1000, isUltra ? 5800 : 4400);
    if (isHigh) {
      this.playElectricBurst(0.18, g * 0.4, 0.13, 2200, 6400);
    }
  }

  public playBark() {
    const ctx = this.ensureContext();
    const g = this.getSfxGain() * 0.3;
    if (!ctx || g <= 0.001) return;
    // Playful dual-envelope "WOOF!" bark
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const filter = ctx.createBiquadFilter();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(480, now + 0.055);
    osc.frequency.exponentialRampToValueAtTime(165, now + 0.17);
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(1900, now);
    filter.frequency.exponentialRampToValueAtTime(520, now + 0.18);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(g, now + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.19);
    osc.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.2);

    // Quick sonic ring punch + second mini-yip harmonic
    this.playTone(340, 680, 0.11, 'triangle', g * 0.55, 0.01);
    this.playTone(620, 1240, 0.16, 'sine', g * 0.35, 0.04);
    this.playElectricBurst(0.14, g * 0.28, 0.015, 700, 2600);
  }

  public playBossIncoming() {
    const g = this.getSfxGain() * 0.3;
    if (g <= 0.001) return;
    this.playTone(150, 95, 0.32, 'sawtooth', g * 0.7, 0);
    this.playTone(480, 320, 0.24, 'square', g * 0.4, 0.08);
    this.playTone(180, 90, 0.34, 'sawtooth', g * 0.7, 0.28);
  }

  public playBossDefeated() {
    const g = this.getSfxGain() * 0.26;
    if (g <= 0.001) return;
    [392.0, 523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, f, 0.19, 'triangle', g, i * 0.06);
    });
  }

  public playReward() {
    const g = this.getSfxGain() * 0.22;
    [440, 554.37, 659.25, 880].forEach((f, idx) => {
      this.playTone(f, f, 0.18, 'sine', g, idx * 0.07);
    });
  }

  public playClick() {
    const g = this.getSfxGain() * 0.1;
    this.playTone(480, 620, 0.045, 'sine', g);
  }

  public startMusic() {
    this.stopMusic();
    if (this.getMusicGain() <= 0.01) return;

    const tempoMs =
      this.activeDifficulty === 'extreme'
        ? 150
        : this.activeDifficulty === 'hard'
          ? 175
          : this.activeDifficulty === 'normal'
            ? 205
            : 235;

    const scales: Record<'park' | 'canyon' | 'night', number[]> = {
      park: [261.63, 329.63, 392.0, 440.0, 523.25, 392.0, 329.63, 293.66],
      canyon: [220.0, 261.63, 329.63, 392.0, 440.0, 392.0, 329.63, 246.94],
      night: [196.0, 246.94, 293.66, 369.99, 392.0, 369.99, 293.66, 220.0],
    };

    const waveMap: Record<'park' | 'canyon' | 'night', OscillatorType> = {
      park: 'sine',
      canyon: 'triangle',
      night: 'triangle',
    };

    this.musicTimer = window.setInterval(() => {
      const gain = this.getMusicGain() * 0.085;
      if (gain <= 0.001) return;
      const pattern = scales[this.activeBiome];
      const note = pattern[this.stepIdx % pattern.length];
      this.playTone(note, note, 0.14, waveMap[this.activeBiome], gain);
      if (this.stepIdx % 4 === 0) {
        this.playTone(note / 2, note / 2, 0.18, 'sine', gain * 0.85);
      }
      this.stepIdx++;
    }, tempoMs);
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }
}

export const soundEngine = new SoundEngine();
