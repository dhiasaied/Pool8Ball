import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-logo',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<span class="sr-only">Pool8Ball</span>
    <span aria-hidden="true">Pool</span>
    <svg viewBox="0 0 64 64" aria-hidden="true">
      <circle cx="32" cy="32" r="29" fill="#10131f" stroke="#3d7bff" stroke-width="5" />
      <circle cx="32" cy="32" r="16" fill="#f2efe6" />
      <circle cx="32" cy="26.800" r="4.800" fill="none" stroke="#10131f" stroke-width="4" />
      <circle cx="32" cy="37" r="5.800" fill="none" stroke="#10131f" stroke-width="4" />
    </svg>
    <span aria-hidden="true">Ball</span>`,
  styles: `
    :host { display: inline-flex; align-items: center; gap: 0.12em; font: 800 1.9rem/1 var(--display); letter-spacing: 0.01em; text-transform: uppercase; color: var(--bone); }
    svg { width: 0.98em; height: 0.98em; }
  `,
})
export class LogoComponent {}
