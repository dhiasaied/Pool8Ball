import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { ballColor } from '../scene/factories/textures';

/** Flat drawing of a numbered ball. */
@Component({
  selector: 'app-mini-ball',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <svg viewBox="0 0 32 32" role="img" [attr.aria-label]="'Ball ' + id()">
      <circle cx="16" cy="16" r="15.5" [attr.fill]="striped() ? '#f4efe2' : color()" />
      @if (striped()) {
        <path d="M2.200 9h27.600a15.500 15.500 0 0 1 0 14H2.200a15.500 15.500 0 0 1 0-14z" [attr.fill]="color()" />
      }
      <circle cx="16" cy="16" r="7.800" fill="#f4efe2" />
      <text x="16" y="20.200" text-anchor="middle">{{ id() }}</text>
    </svg>
  `,
  styles: `
    :host { display: inline-block; width: 1.5rem; height: 1.5rem; flex: none; }
    svg { display: block; width: 100%; height: 100%; }
    text { font: 800 12px var(--display); fill: #15161b; }
  `,
})
export class MiniBallComponent {
  readonly id = input.required<number>();
  protected readonly color = computed(() => ballColor(this.id()));
  protected readonly striped = computed(() => this.id() > 8);
}
