import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import { Seat, groupOf } from '../../engine/rules';
import { GameService, LEVEL_NAMES } from '../../services/game.service';
import { IconComponent } from '../icon.component';
import { MiniBallComponent } from '../mini-ball.component';

const SOLIDS = [1, 2, 3, 4, 5, 6, 7];
const STRIPES = [9, 10, 11, 12, 13, 14, 15];

/** Name plate of one player, with the balls that still have to go down. */
@Component({
  selector: 'app-player-plate',
  imports: [IconComponent, MiniBallComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { '[class.active]': 'active()', '[class.flip]': 'seat() === 1' },
  template: `
    <span class="face"><app-icon [name]="player().robot ? 'robot' : 'person'" /></span>
    <div>
      <strong>{{ player().name }}@if (level()) {<small>{{ level() }}</small>}</strong>
      <div class="balls">
        @if (balls().length) {
          @for (id of balls(); track id) {
            <app-mini-ball [id]="id" [class.down]="!left().includes(id)" />
          }
        } @else {
          <span class="open">{{ game.setup().mode === 'nine' ? 'Lowest ball first' : 'Open table' }}</span>
        }
      </div>
    </div>
  `,
  styles: `
    :host { display: flex; align-items: center; gap: 0.75rem; min-width: 0; padding: 0.5rem 1.1rem 0.5rem 0.55rem; border-radius: 0.8rem; background: var(--navy); border: 2px solid var(--line); transition: border-color 0.3s; }
    :host(.active) { border-color: var(--gold); }
    :host(.flip) { flex-direction: row-reverse; text-align: right; padding: 0.5rem 0.55rem 0.5rem 1.1rem; }
    .face { display: grid; place-items: center; width: 2.9rem; height: 2.9rem; flex: none; border-radius: 0.55rem; background: var(--line); font-size: 1.25rem; transition: background 0.3s, color 0.3s; }
    :host(.active) .face { background: var(--gold); color: #1a1200; }
    strong { display: block; font: 800 1.4rem/1.1 var(--display); letter-spacing: 0.01em; white-space: nowrap; }
    small { margin-left: 0.4rem; font: 500 0.85rem/1 'Figtree Variable', sans-serif; color: var(--mist); }
    .balls { display: flex; gap: 0.16rem; min-height: 1.35rem; align-items: center; margin-top: 0.15rem; }
    :host(.flip) .balls { justify-content: flex-end; }
    app-mini-ball { width: 1.3rem; height: 1.3rem; transition: opacity 0.4s; }
    .down { opacity: 0.16; }
    .open { font-size: 0.88rem; color: var(--mist); white-space: nowrap; }
    @media (max-width: 860px) {
      :host, :host(.flip) { gap: 0.45rem; padding: 0.35rem 0.5rem; }
      .face { width: 1.9rem; height: 1.9rem; font-size: 0.95rem; }
      strong { font-size: 1.15rem; }
      small { display: none; }
      app-mini-ball { width: 0.95rem; height: 0.95rem; }
      .balls { gap: 0.06rem; min-height: 1rem; }
      .open { font-size: 0.78rem; }
    }
    @media (max-width: 480px) { .face { display: none; } }
  `,
})
export class PlayerPlateComponent {
  protected readonly game = inject(GameService);
  readonly seat = input.required<Seat>();
  protected readonly player = computed(() => this.game.players()[this.seat()]);
  protected readonly level = computed(() => (this.player().robot ? LEVEL_NAMES[this.player().robot!] : ''));
  protected readonly active = computed(() => this.game.turn() === this.seat() && this.game.phase() !== 'over');
  protected readonly balls = computed(() => {
    const group = this.game.groups()[this.seat()];
    return group ? [...(group === 'solids' ? SOLIDS : STRIPES), 8] : [];
  });
  /** Balls of this player that are still on the table. */
  protected readonly left = computed(() => this.game.onTable().filter((id) => id === 8 || groupOf(id) === this.game.groups()[this.seat()]));
}
