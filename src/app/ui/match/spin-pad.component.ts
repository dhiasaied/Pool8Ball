import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from '@angular/core';
import { GameService } from '../../services/game.service';

/** Small cue ball that opens into a large one, where the player sets the contact point. */
@Component({
  selector: 'app-spin-pad',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (open()) {
      <div class="pad">
        <div class="face" role="slider" tabindex="0" aria-label="Contact point on the cue ball. Use the arrow keys" aria-valuemin="-100" aria-valuemax="100" [attr.aria-valuenow]="value()" [attr.aria-valuetext]="label()" (pointerdown)="down($event)" (pointermove)="move($event)" (keydown)="key($event)">
          <i [style.left.%]="50 + game.spin().x * 34" [style.top.%]="50 - game.spin().y * 34"></i>
        </div>
        <div class="foot"><span>{{ label() }}</span><button (click)="game.setSpin(0, 0)">Centre</button></div>
      </div>
    }
    <button class="ball" [attr.aria-expanded]="open()" aria-label="Spin" [disabled]="!game.canAim()" (click)="open.set(!open())">
      <i [style.left.%]="50 + game.spin().x * 34" [style.top.%]="50 - game.spin().y * 34"></i>
    </button>
  `,
  styles: `
    :host { position: relative; display: block; }
    .ball { position: relative; display: block; width: 3.6rem; height: 3.6rem; padding: 0; border: 3px solid var(--navy); border-radius: 50%; background: var(--bone); cursor: pointer; transition: opacity 0.25s; }
    .ball:disabled { opacity: 0.35; cursor: default; }
    .ball i { width: 0.8rem; height: 0.8rem; margin: -0.4rem; }
    i { position: absolute; border-radius: 50%; background: var(--blue); pointer-events: none; }
    .pad { position: absolute; left: 0; bottom: calc(100% + 0.8rem); padding: 1rem; border-radius: 1rem; background: var(--navy); border: 1px solid var(--line); }
    .face { position: relative; width: 11rem; height: 11rem; border-radius: 50%; background: var(--bone); touch-action: none; cursor: crosshair; }
    .face::before { content: ''; position: absolute; inset: 16%; border-radius: 50%; border: 2px dashed #a5abbb; }
    .face i { width: 1.5rem; height: 1.5rem; margin: -0.75rem; }
    .foot { display: flex; justify-content: space-between; align-items: center; margin-top: 0.7rem; font-size: 0.95rem; min-height: 2.2rem; }
    .foot button { min-height: 2.2rem; padding: 0 0.7rem; border: 1px solid var(--line); border-radius: 0.5rem; background: none; color: var(--bone); cursor: pointer; }
  `,
})
export class SpinPadComponent {
  protected readonly game = inject(GameService);
  protected readonly open = signal(false);
  protected readonly value = computed(() => Math.round(this.game.spin().y * 100));
  protected readonly label = computed(() => {
    const { x, y } = this.game.spin();
    const parts = [y > 0.12 ? 'Follow' : y < -0.12 ? 'Draw' : '', x > 0.12 ? 'right' : x < -0.12 ? 'left' : ''].filter(Boolean);
    const text = parts.join(', ');
    return text ? text[0].toUpperCase() + text.slice(1) : 'Centre ball';
  });

  constructor() {
    effect(() => {
      if (!this.game.canAim()) this.open.set(false);
    });
  }

  protected down(event: PointerEvent): void {
    (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
    this.set(event);
  }

  protected move(event: PointerEvent): void {
    if ((event.currentTarget as HTMLElement).hasPointerCapture(event.pointerId)) this.set(event);
  }

  protected key(event: KeyboardEvent): void {
    const { x, y } = this.game.spin();
    const step = { ArrowLeft: [-0.1, 0], ArrowRight: [0.1, 0], ArrowUp: [0, 0.1], ArrowDown: [0, -0.1] }[event.key];
    if (!step) return;
    event.preventDefault();
    this.game.setSpin(x + step[0], y + step[1]);
  }

  private set(event: PointerEvent): void {
    const box = (event.currentTarget as HTMLElement).getBoundingClientRect();
    const reach = box.width * 0.34;
    this.game.setSpin((event.clientX - box.left - box.width / 2) / reach, -(event.clientY - box.top - box.height / 2) / reach);
  }
}
