import type { BattleAudioEvent } from './types';

class TacticalAudioEngine {
  private ctx: AudioContext | null = null;
  private muted = false;
  private narrationEnabled = true;
  private activeUtterance: SpeechSynthesisUtterance | null = null;
  private narrationToken = 0;

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) {
      this.stopNarration();
    }
  }

  public toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.muted) {
      this.stopNarration();
    }
    return this.muted;
  }

  public isNarrationEnabled(): boolean {
    return this.narrationEnabled;
  }

  public setNarrationEnabled(enabled: boolean): void {
    this.narrationEnabled = enabled;
    if (!enabled) {
      this.stopNarration();
    }
  }

  public toggleNarration(): boolean {
    this.narrationEnabled = !this.narrationEnabled;
    if (!this.narrationEnabled) {
      this.stopNarration();
    }
    return this.narrationEnabled;
  }

  private ensureContext(): AudioContext | null {
    if (this.muted || typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  private playChronicleCue(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    // Soft warm bronze bell / oud fifth cue before narration
    [293.66, 440.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.09);
      gain.gain.setValueAtTime(0.001, now + i * 0.09);
      gain.gain.linearRampToValueAtTime(0.045, now + i * 0.09 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.09 + 0.36);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now + i * 0.09);
      osc.stop(now + i * 0.09 + 0.38);
    });
  }

  private pickArabicVoice(synth: SpeechSynthesis): SpeechSynthesisVoice | null {
    const voices = synth.getVoices();
    if (!voices || voices.length === 0) return null;
    const exact = voices.find((v) => v.lang.toLowerCase() === 'ar-sa');
    if (exact) return exact;
    const anyAr = voices.find((v) => v.lang.toLowerCase().startsWith('ar'));
    return anyAr ?? null;
  }

  public speakHistoricalFact(
    text: string,
    options?: { onStart?: () => void; onEnd?: () => void },
  ): void {
    if (this.muted || !this.narrationEnabled || typeof window === 'undefined') {
      return;
    }

    this.playChronicleCue();

    const synth = window.speechSynthesis;
    if (!synth || typeof SpeechSynthesisUtterance === 'undefined') {
      return;
    }

    try {
      this.narrationToken += 1;
      const myToken = this.narrationToken;
      synth.cancel();

      const utter = new SpeechSynthesisUtterance(text);
      utter.lang = 'ar-SA';
      utter.rate = 0.96;
      utter.pitch = 0.95;
      utter.volume = 0.92;

      const voice = this.pickArabicVoice(synth);
      if (voice) {
        utter.voice = voice;
        utter.lang = voice.lang;
      }

      utter.onstart = () => {
        if (this.narrationToken === myToken) {
          options?.onStart?.();
        }
      };
      utter.onend = () => {
        if (this.narrationToken === myToken) {
          this.activeUtterance = null;
          options?.onEnd?.();
        }
      };
      utter.onerror = () => {
        if (this.narrationToken === myToken) {
          this.activeUtterance = null;
          options?.onEnd?.();
        }
      };

      this.activeUtterance = utter;
      synth.speak(utter);
    } catch {
      this.activeUtterance = null;
    }
  }

  public pauseNarration(): void {
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      if (window.speechSynthesis.speaking && !window.speechSynthesis.paused) {
        window.speechSynthesis.pause();
      }
    } catch {
      // Ignore browser SpeechSynthesis quirks
    }
  }

  public resumeNarration(): void {
    if (this.muted || !this.narrationEnabled) return;
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      if (window.speechSynthesis.paused) {
        window.speechSynthesis.resume();
      }
    } catch {
      // Ignore browser SpeechSynthesis quirks
    }
  }

  public isSpeaking(): boolean {
    if (typeof window === 'undefined' || !window.speechSynthesis) return false;
    try {
      return window.speechSynthesis.speaking || this.activeUtterance !== null;
    } catch {
      return false;
    }
  }

  public stopNarration(): void {
    this.narrationToken += 1;
    this.activeUtterance = null;
    if (typeof window === 'undefined' || !window.speechSynthesis) return;
    try {
      window.speechSynthesis.cancel();
    } catch {
      // Ignore cancel errors
    }
  }

  public playEvents(events: BattleAudioEvent[]): void {
    if (this.muted || events.length === 0) return;
    const ctx = this.ensureContext();
    if (!ctx) return;

    // Limit simultaneous FX per frame to avoid clipping
    const slice = events.slice(0, 3);
    for (const ev of slice) {
      this.trigger(ctx, ev.kind);
    }
  }

  private trigger(ctx: AudioContext, kind: BattleAudioEvent['kind']): void {
    const now = ctx.currentTime;
    const pitchJitter = 0.92 + Math.random() * 0.16;

    if (kind === 'clash') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(640 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(210, now + 0.08);
      gain.gain.setValueAtTime(0.06, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.09);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.095);
    } else if (kind === 'arrow') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(420 * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(140, now + 0.11);
      gain.gain.setValueAtTime(0.04, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.12);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.125);
    } else if (kind === 'charge' || kind === 'hit_heavy') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime((kind === 'charge' ? 145 : 110) * pitchJitter, now);
      osc.frequency.exponentialRampToValueAtTime(52, now + 0.18);
      gain.gain.setValueAtTime(0.08, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.19);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    } else if (kind === 'horn') {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(196, now);
      osc.frequency.linearRampToValueAtTime(246.94, now + 0.18);
      osc.frequency.linearRampToValueAtTime(220, now + 0.45);
      gain.gain.setValueAtTime(0.001, now);
      gain.gain.linearRampToValueAtTime(0.08, now + 0.06);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(now);
      osc.stop(now + 0.52);
    } else if (kind === 'victory') {
      [261.63, 329.63, 392.0, 523.25].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.08);
        gain.gain.setValueAtTime(0.07, now + i * 0.08);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.45);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.08);
        osc.stop(now + i * 0.08 + 0.46);
      });
    } else if (kind === 'defeat') {
      [220, 196, 164.81].forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.07, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.14 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.36);
      });
    }
  }
}

export const audioEngine = new TacticalAudioEngine();
