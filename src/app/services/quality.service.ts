import { Injectable, signal } from '@angular/core';

/** Lowers the pixel density when frames take too long, and never raises it above what the screen needs. */
@Injectable({ providedIn: 'root' })
export class QualityService {
  private readonly best = Math.min(devicePixelRatio || 1, matchMedia('(pointer: coarse)').matches ? 1.6 : 1.75);
  readonly dpr = signal(this.best);
  private total = 0;
  private count = 0;

  private skip = 150;
  private slow = 0;

  sample(delta: number): void {
    // Shaders are still being prepared during the first frames.
    if (this.skip-- > 0) return;
    // A long gap is a hidden tab or a loading pause, not a slow frame.
    if (delta > 0.25) return;
    this.total += delta;
    if (++this.count < 90) return;
    const average = this.total / this.count;
    this.total = this.count = 0;
    this.slow = average > 1 / 40 ? this.slow + 1 : 0;
    if (this.slow < 2 || this.dpr() <= 0.75) return;
    this.slow = 0;
    this.dpr.update((dpr) => Math.max(0.75, dpr * 0.85));
  }
}
