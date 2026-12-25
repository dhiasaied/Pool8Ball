import { Injectable, inject } from '@angular/core';
import { SettingsService } from './settings.service';

/** Every sound is synthesised, so there are no audio files to load. */
@Injectable({ providedIn: 'root' })
export class AudioService {
  private readonly settings = inject(SettingsService);
  private context?: AudioContext;
  private noise?: AudioBuffer;
  private lastClick = 0;

  /** Browsers only allow sound after a user gesture. */
  unlock(): void {
    if (!this.settings.sound()) return;
    this.context ??= new AudioContext();
    if (this.context.state === 'suspended') void this.context.resume();
    if (!this.noise) {
      this.noise = this.context.createBuffer(1, this.context.sampleRate * 0.5, this.context.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
  }

  click(speed: number): void {
    const now = performance.now();
    if (now - this.lastClick < 12) return;
    this.lastClick = now;
    const level = Math.min(1, speed / 4);
    this.tone(2300 + level * 900, 0.045, 0.05 + level * 0.3, 'triangle');
    this.hiss(3800, 0.02, level * 0.35);
  }

  cushion(speed: number): void {
    const level = Math.min(1, speed / 5);
    this.tone(120, 0.13, level * 0.4, 'sine');
    this.hiss(420, 0.07, level * 0.3);
  }

  pocket(): void {
    this.tone(88, 0.24, 0.4, 'sine');
    this.hiss(300, 0.2, 0.3);
    this.hiss(900, 0.08, 0.14, 0.14);
  }

  strike(power: number): void {
    this.tone(760, 0.05, 0.12 + power * 0.25, 'triangle');
    this.hiss(1500, 0.035, 0.12 + power * 0.3);
  }

  win(): void {
    [392, 494, 587, 784].forEach((pitch, i) => this.tone(pitch, 0.32, 0.12, 'triangle', i * 0.11));
  }

  private get ready(): AudioContext | null {
    return this.settings.sound() && this.context?.state === 'running' ? this.context : null;
  }

  private tone(pitch: number, length: number, level: number, type: OscillatorType, delay = 0): void {
    const context = this.ready;
    if (!context || level < 0.005) return;
    const start = context.currentTime + delay;
    const wave = context.createOscillator();
    wave.type = type;
    wave.frequency.setValueAtTime(pitch, start);
    wave.frequency.exponentialRampToValueAtTime(pitch * 0.7, start + length);
    wave.connect(this.envelope(context, start, length, level));
    wave.start(start);
    wave.stop(start + length);
  }

  private hiss(pitch: number, length: number, level: number, delay = 0): void {
    const context = this.ready;
    if (!context || !this.noise || level < 0.005) return;
    const start = context.currentTime + delay;
    const source = context.createBufferSource();
    source.buffer = this.noise;
    const filter = context.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = pitch;
    source.connect(filter).connect(this.envelope(context, start, length, level));
    source.start(start, Math.random() * 0.2, length);
  }

  private envelope(context: AudioContext, start: number, length: number, level: number): GainNode {
    const gain = context.createGain();
    gain.gain.setValueAtTime(level, start);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
    gain.connect(context.destination);
    return gain;
  }
}
