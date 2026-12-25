import { ChangeDetectionStrategy, Component, ElementRef, computed, inject } from '@angular/core';
import { GameService } from '../../services/game.service';

/** Pull the cue down and let go to shoot. Sliding back to the top cancels the shot. */
@Component({
  selector: 'app-power-slider',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    role: 'slider',
    tabindex: '0',
    'aria-label': 'Shot power. Use the arrow keys, then Enter to shoot',
    'aria-orientation': 'vertical',
    'aria-valuemin': '0',
    'aria-valuemax': '100',
    '[attr.aria-valuenow]': 'percent()',
    '[attr.aria-disabled]': '!game.canAim()',
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up()',
    '(pointercancel)': 'cancel()',
    '(keydown)': 'key($event)',
  },
  template: `
    <div class="track"><i [style.transform]="'scaleY(' + game.power() + ')'"></i></div>
    <div class="cue" [style.transform]="'translateY(' + game.power() * 62 + '%)'"><b></b></div>
    <output aria-hidden="true">{{ percent() }}</output>
  `,
  styles: `
    :host { position: relative; display: block; width: 4rem; height: 100%; touch-action: none; cursor: grab; transition: opacity 0.25s; }
    :host:active { cursor: grabbing; }
    :host([aria-disabled='true']) { opacity: 0.35; pointer-events: none; }
    .track { position: absolute; inset: 0 0.55rem 2.2rem; border-radius: 0.7rem; background: var(--navy); border: 1px solid var(--line); overflow: hidden; }
    .track::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(to bottom, transparent 0 calc(10% - 1px), rgb(242 239 230 / 0.16) calc(10% - 1px) 10%); }
    .track i { position: absolute; inset: 0; background: var(--gold); transform-origin: top; }
    .cue { position: absolute; inset: 0.4rem 0 2.6rem; pointer-events: none; }
    .cue::before { content: ''; position: absolute; left: 50%; top: 0; width: 0.62rem; height: 38%; margin-left: -0.31rem; border-radius: 0.3rem; background: #dcb37c; border-top: 0.45rem solid #3f8fd8; box-shadow: 0 0 0 2px var(--ink); }
    .cue b { position: absolute; left: 50%; top: 22%; width: 0.9rem; height: 16%; margin-left: -0.45rem; border-radius: 0.3rem; background: var(--blue); box-shadow: 0 0 0 2px var(--ink); }
    output { position: absolute; inset: auto 0 0; text-align: center; font: 800 1.5rem/1.6rem var(--display); }
  `,
})
export class PowerSliderComponent {
  protected readonly game = inject(GameService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  protected readonly percent = computed(() => Math.round(this.game.power() * 100));
  private origin: number | null = null;

  protected down(event: PointerEvent): void {
    if (!this.game.canAim()) return;
    this.host.setPointerCapture(event.pointerId);
    this.origin = event.clientY;
  }

  protected move(event: PointerEvent): void {
    if (this.origin === null) return;
    const room = this.host.clientHeight * 0.72;
    this.game.setPower(Math.max(0, Math.min(1, (event.clientY - this.origin) / room)));
  }

  protected up(): void {
    if (this.origin === null) return;
    this.origin = null;
    if (this.game.power() < 0.02) this.game.setPower(0);
    else this.game.shoot(this.game.power());
  }

  protected cancel(): void {
    this.origin = null;
    this.game.setPower(0);
  }

  protected key(event: KeyboardEvent): void {
    const change = { ArrowDown: 0.02, ArrowRight: 0.02, ArrowUp: -0.02, ArrowLeft: -0.02, PageDown: 0.1, PageUp: -0.1 }[event.key];
    if (change) {
      event.preventDefault();
      this.game.setPower(Math.max(0, Math.min(1, this.game.power() + change)));
    } else if (event.key === 'Enter' && !event.repeat) {
      this.game.shoot(this.game.power());
    }
  }
}
