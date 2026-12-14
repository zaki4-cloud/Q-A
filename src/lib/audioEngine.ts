import { AudioUrls, ThemeId } from '../types';

class GameAudioEngine {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private bgAudio: HTMLAudioElement | null = null;
  private currentPlayingUrl: string | null = null;
  private isMuted = false;
  private volume = 0.5;
  private customUrls: AudioUrls = {};

  private ensureContext(): AudioContext | null {
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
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
    const ctx = this.ensureContext();
    if (ctx) {
      try {
        const buf = ctx.createBuffer(1, 1, 22050);
        const src = ctx.createBufferSource();
        src.buffer = buf;
        src.connect(ctx.destination);
        src.start(0);
      } catch {}
    }
    // אם מוזיקת הרקע הושהתה ע"י הדפדפן לפני מגע, המשך ניגון מאותה נקודה
    if (this.bgAudio && this.currentPlayingUrl && this.bgAudio.paused && !this.isMuted) {
      this.bgAudio.play().catch(() => {});
    }
  }

  private withReadyContext(fn: (ctx: AudioContext) => void) {
    if (this.isMuted) return;
    const ctx = this.ensureContext();
    if (!ctx) return;
    if (ctx.state === 'suspended') {
      ctx.resume().then(() => fn(ctx)).catch(() => {});
    } else {
      fn(ctx);
    }
  }

  public setCustomUrls(urls?: AudioUrls) {
    this.customUrls = urls || {};
  }

  public setVolume(v: number) {
    this.volume = Math.max(0, Math.min(1, v));
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.isMuted ? 0 : this.volume, this.ctx.currentTime, 0.05);
    }
    if (this.bgAudio) {
      this.bgAudio.volume = this.isMuted ? 0 : this.volume;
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
    const url = (this.customUrls[themeId] || '').trim();
    if (!url) {
      this.stopMusic();
      return;
    }

    // שומר על נגן יחיד ורציף לאותה אווירה - לעולם לא מאתחל מ-0:00 בזמן המשחק
    if (this.bgAudio && this.currentPlayingUrl === url) {
      this.bgAudio.volume = this.isMuted ? 0 : this.volume;
      if (this.bgAudio.paused && !this.isMuted) {
        this.bgAudio.play().catch(() => {});
      }
      return;
    }

    this.stopMusic();
    try {
      this.currentPlayingUrl = url;
      this.bgAudio = new Audio(url);
      this.bgAudio.loop = true;
      this.bgAudio.volume = this.isMuted ? 0 : this.volume;
      this.bgAudio.play().catch(() => {});
    } catch {
      this.currentPlayingUrl = null;
    }
  }

  public stopMusic() {
    if (this.bgAudio) {
      this.bgAudio.pause();
      this.bgAudio.src = '';
      this.bgAudio = null;
    }
    this.currentPlayingUrl = null;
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

  public playCountdownBeep(count: number) {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      if (count > 0) {
        const baseFreq = count === 3 ? 440 : count === 2 ? 523.25 : 659.25;
        this.playTone(baseFreq, 'triangle', 0.16, 0.34, now);
        this.playTone(baseFreq * 1.5, 'sine', 0.1, 0.16, now + 0.25);
        this.playTone(baseFreq * 1.25, 'sine', 0.1, 0.14, now + 0.5);
        this.playTone(baseFreq * 1.5, 'sine', 0.08, 0.12, now + 0.75);
      } else {
        [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
          this.playTone(f, 'triangle', 0.28, 0.3, now + i * 0.04);
        });
      }
    });
  }

  public playCorrect() {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        this.playTone(f, 'triangle', 0.16, 0.26, now + i * 0.07);
      });
    });
  }

  public playWrong() {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      this.playTone(330, 'sine', 0.18, 0.18, now);
      this.playTone(260, 'sine', 0.26, 0.16, now + 0.15);
    });
  }

  public playPowerUp() {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      [440, 554.37, 659.25, 880].forEach((f, i) => {
        this.playTone(f, 'sine', 0.12, 0.22, now + i * 0.045);
      });
    });
  }

  public playFanfare() {
    this.withReadyContext((ctx) => {
      const now = ctx.currentTime;
      const notes = [523.25, 523.25, 523.25, 659.25, 783.99, 1046.5];
      const times = [0, 0.12, 0.24, 0.36, 0.5, 0.68];
      notes.forEach((f, i) => this.playTone(f, 'triangle', 0.24, 0.28, now + times[i]));
    });
  }
}

export const audioEngine = new GameAudioEngine();
