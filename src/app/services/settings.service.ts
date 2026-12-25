import { Injectable, effect, signal } from '@angular/core';

export interface Finish {
  id: string;
  name: string;
  color: string;
}

export const CLOTHS: Finish[] = [
  { id: 'midnight', name: 'Midnight', color: '#2b4a86' },
  { id: 'tournament', name: 'Tournament', color: '#1486a8' },
  { id: 'club', name: 'Club green', color: '#1d7a4b' },
  { id: 'claret', name: 'Claret', color: '#6b1d2c' },
  { id: 'plum', name: 'Plum', color: '#5b3a8f' },
  { id: 'graphite', name: 'Graphite', color: '#565d6b' },
];

export const FRAMES: Finish[] = [
  { id: 'ebony', name: 'Ebony', color: '#14151b' },
  { id: 'walnut', name: 'Walnut', color: '#5a3420' },
  { id: 'maple', name: 'Maple', color: '#b98a55' },
];

export const CUES: Finish[] = [
  { id: 'cobalt', name: 'Cobalt', color: '#2458d8' },
  { id: 'ember', name: 'Ember', color: '#c43a22' },
  { id: 'jade', name: 'Jade', color: '#11795a' },
  { id: 'ivory', name: 'Ivory', color: '#e6dcc4' },
];

const KEY = 'pool8ball.settings';

function restore(): Record<string, unknown> {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(KEY) ?? '{}');
    return saved && typeof saved === 'object' ? (saved as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** Table style and preferences, kept in this browser only. */
@Injectable({ providedIn: 'root' })
export class SettingsService {
  private readonly saved = restore();
  readonly cloth = signal(this.pick(CLOTHS, 'cloth'));
  readonly frame = signal(this.pick(FRAMES, 'frame'));
  readonly cue = signal(this.pick(CUES, 'cue'));
  readonly sound = signal(this.saved['sound'] !== false);
  readonly guide = signal(this.saved['guide'] !== false);
  readonly best = signal<number | null>(typeof this.saved['best'] === 'number' ? this.saved['best'] : null);
  readonly calm = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor() {
    effect(() => {
      const data = {
        cloth: this.cloth().id,
        frame: this.frame().id,
        cue: this.cue().id,
        sound: this.sound(),
        guide: this.guide(),
        best: this.best(),
      };
      try {
        localStorage.setItem(KEY, JSON.stringify(data));
      } catch {
        // Private windows may refuse storage. The game still works without it.
      }
    });
  }

  private pick(list: Finish[], key: string): Finish {
    return list.find((item) => item.id === this.saved[key]) ?? list[0];
  }
}
