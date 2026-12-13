import { THEMES } from '../data/themes';
import { AudioUrls, ThemeId } from '../types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private musicTimer: number | null = null;
  private externalAudio: HTMLAudioElement | null = null;
  private isMuted = false;
  private volume = 0.45;
  private currentTheme: ThemeId = 'classic';
  private customUrls: AudioUrls = {};
  private step = 0;

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.value = this.isMuted ? 0 : this.volume;
      this.masterGain.connect(this.ctx.destination);
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public unlock() {
    this.ensureContext();
  }

  public setCustomUrls(urls?: AudioUrls) {
    this.customUrls = urls || {};
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
    if (this.externalAudio) {
      this.externalAudio.volume = this.isMuted ? 0 : this.volume;
    }
  }

  public getVolume() {
    return this.volume;
  }

  public setMuted(mute: boolean) {
    this.isMuted = mute;
    this.setVolume(this.volume);
  }

  public getMuted() {
    return this.isMuted;
  }

  public startMusic(themeId: ThemeId) {
    this.stopMusic();
    this.currentTheme = themeId;
    this.unlock();

    const customUrl = this.customUrls[themeId];
    if (customUrl && customUrl.trim()) {
      try {
        this.externalAudio = new Audio(customUrl.trim());
        this.externalAudio.loop = true;
        this.externalAudio.volume = this.isMuted ? 0 : this.volume;
        this.externalAudio.play().catch(() => {
          this.startSynthLoop();
        });
        return;
      } catch {
        this.startSynthLoop();
        return;
      }
    }

    this.startSynthLoop();
  }

  public stopMusic() {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
    if (this.externalAudio) {
      this.externalAudio.pause();
      this.externalAudio.src = '';
      this.externalAudio = null;
    }
  }

  private startSynthLoop() {
    const theme = THEMES[this.currentTheme] || THEMES.classic;
    const stepMs = Math.round((60 / theme.bpm / 2) * 1000);
    this.step = 0;

    this.musicTimer = window.setInterval(() => {
      const ctx = this.ensureContext();
      if (!ctx || !this.masterGain || this.isMuted) {
        this.step = (this.step + 1) % 32;
        return;
      }

      const now = ctx.currentTime;
      const bar = Math.floor(this.step / 8);
      const beatInBar = this.step % 8;

      const bassFreq = theme.bassFreqs[bar % theme.bassFreqs.length];
      if (beatInBar === 0 || beatInBar === 3 || beatInBar === 6) {
        this.playTone(bassFreq, 'triangle', 0.22, 0.28, now);
      }

      const melodyPattern =
        bar === 0
          ? [0, 2, 4, 2, 5, 4, 2, 1]
          : bar === 1
          ? [1, 3, 5, 3, 6, 4, 3, 2]
          : bar === 2
          ? [2, 4, 6, 5, 4, 3, 2, 0]
          : [4, 5, 6, 7 % theme.scaleFreqs.length, 5, 4, 2, 0];

      if (beatInBar % 2 === 0 || (bar === 3 && beatInBar >= 4)) {
        const noteIdx = melodyPattern[beatInBar] % theme.scaleFreqs.length;
        const oscType: OscillatorType = this.currentTheme === 'cyber' ? 'sawtooth' : 'sine';
        this.playTone(theme.scaleFreqs[noteIdx], oscType, 0.16, 0.14, now);
      }

      if (beatInBar === 0 || (bar % 2 === 1 && beatInBar === 4)) {
        this.playKick(now);
      }
      if (beatInBar === 2 || beatInBar === 6 || (bar === 3 && beatInBar === 7)) {
        this.playHiHat(now, bar === 3 ? 0.08 : 0.045);
      }
      if (beatInBar === 4 && bar % 2 === 0) {
        this.playSnare(now);
      }

      this.step = (this.step + 1) % 32;
    }, stepMs);
  }

  private playTone(freq: number, type: OscillatorType, dur: number, gainPeak: number, startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, startTime);
    g.gain.setValueAtTime(0.001, startTime);
    g.gain.exponentialRampToValueAtTime(gainPeak, startTime + 0.02);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + dur);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + dur + 0.02);
  }

  private playKick(startTime: number) {
    if (!this.ctx || !this.masterGain) return;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(140, startTime);
    osc.frequency.exponentialRampToValueAtTime(42, startTime + 0.12);
    g.gain.setValueAtTime(0.35, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.14);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(startTime);
    osc.stop(startTime + 0.15);
  }

  private playHiHat(startTime: number, level: number) {
    if (!this.ctx || !this.masterGain) return;
    const bufferSize = this.ctx.sampleRate * 0.04;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;

    const noise = this.ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 7000;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(level, startTime);
    g.gain.exponentialRampToValueAtTime(0.001, startTime + 0.04);
    noise.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    noise.start(startTime);
  }

  private playSnare(startTime: number) {
    this.playHiHat(startTime, 0.12);
    this.playTone(190, 'triangle', 0.09, 0.14, startTime);
  }

  public playCountdownBeep(count: number) {
    if (this.isMuted) return;
    if (count === 3 && this.customUrls.countdown) {
      const a = new Audio(this.customUrls.countdown);
      a.volume = this.volume;
      a.play().catch(() => {});
      return;
    }
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const freq = count > 0 ? 523.25 : 880;
    this.playTone(freq, 'triangle', count > 0 ? 0.18 : 0.38, 0.35, now);
  }

  public playCorrect() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
      this.playTone(f, 'triangle', 0.16, 0.25, now + i * 0.07);
    });
  }

  public playWrong() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    this.playTone(330, 'sine', 0.18, 0.18, now);
    this.playTone(260, 'sine', 0.26, 0.16, now + 0.15);
  }

  public playPowerUp() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this.playTone(f, 'sine', 0.12, 0.2, now + i * 0.045);
    });
  }

  public playFanfare() {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [523.25, 523.25, 523.25, 659.25, 783.99, 1046.5];
    const times = [0, 0.12, 0.24, 0.36, 0.5, 0.68];
    notes.forEach((f, i) => this.playTone(f, 'triangle', 0.24, 0.28, now + times[i]));
  }
}

export const audioEngine = new GameAudioEngine();
