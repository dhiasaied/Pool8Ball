import { ChangeDetectionStrategy, Component, input } from '@angular/core';

/** Small line icons drawn on a 24-unit grid. */
export const ICONS = {
  play: 'M7 4.5v15l12-7.5z',
  menu: 'M4 7h16M4 12h16M4 17h16',
  close: 'M6 6l12 12M18 6L6 18',
  robot: 'M5 9h14v10H5zM12 9V5M9 13.5h.01M15 13.5h.01M10 16.5h4M2.5 12.5v3M21.5 12.5v3',
  person: 'M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4.5 20a7.5 7.5 0 0 1 15 0',
  people: 'M9 11.5a3.5 3.5 0 1 0 0-7 3.5 3.5 0 0 0 0 7zM2.5 19.5a6.5 6.5 0 0 1 13 0M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14a6.5 6.5 0 0 1 3.5 5.5',
  cue: 'M4 20L20 4M16.5 5.5l2 2',
  overhead: 'M3 7h18v10H3zM12 7v1.5M12 15.500V17',
  broadcast: 'M4 17l3-9h10l3 9zM12 3v2',
  sound: 'M4 9.500v5h4l5 4v-13l-5 4zM16.500 9a4.500 4.500 0 0 1 0 6M19 6.500a8 8 0 0 1 0 11',
  mute: 'M4 9.500v5h4l5 4v-13l-5 4zM17 9.500l5 5M22 9.500l-5 5',
  undo: 'M8 5L4 9l4 4M4 9h10a5.500 5.500 0 0 1 0 11h-4',
  arrow: 'M5 12h14M13 6l6 6-6 6',
  check: 'M5 12.500l4.500 4.500L19 7.500',
} as const;

export type IconName = keyof typeof ICONS;

@Component({
  selector: 'app-icon',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<svg viewBox="0 0 24 24" aria-hidden="true"><path [attr.d]="paths[name()]" [class.solid]="name() === 'play'" /></svg>`,
  styles: `
    :host { display: inline-flex; width: 1.25em; height: 1.25em; flex: none; }
    svg { width: 100%; height: 100%; }
    path { fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
    .solid { fill: currentColor; }
  `,
})
export class IconComponent {
  readonly name = input.required<IconName>();
  protected readonly paths = ICONS;
}
