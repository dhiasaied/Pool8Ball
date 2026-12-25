import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { NgtCanvas } from 'angular-three/dom';
import { SceneComponent } from './scene/scene.component';
import { GameService } from './services/game.service';
import { QualityService } from './services/quality.service';
import { StageService } from './services/stage.service';
import { TableService } from './services/table.service';
import { LandingComponent } from './ui/landing/landing.component';
import { LogoComponent } from './ui/logo.component';
import { MatchComponent } from './ui/match/match.component';

function hasWebGL(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

@Component({
  selector: 'app-root',
  imports: [NgtCanvas, SceneComponent, LandingComponent, LogoComponent, MatchComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (!supported) {
      <div class="notice"><app-logo /><p>Pool8Ball draws its table with WebGL 2, and this browser has it turned off. Turn on hardware acceleration or try another browser.</p></div>
    } @else if (fonts()) {
      <div class="canvas" aria-hidden="true">
        <ngt-canvas shadows="percentage" [dpr]="quality.dpr()" [gl]="{ antialias: true, powerPreference: 'high-performance', toneMappingExposure: 1.05 }">
          <app-scene *canvasContent />
        </ngt-canvas>
      </div>
      @if (stage.playing()) { <app-match /> } @else { <app-landing /> }
      <div class="veil" [class.gone]="stage.ready()" aria-hidden="true"><app-logo /></div>
    }
  `,
  styles: `
    .canvas { position: fixed; inset: 0; height: 100lvh; }
    .veil { position: fixed; inset: 0; z-index: 9; display: grid; place-items: center; background: var(--ink); transition: opacity 0.7s 0.15s, visibility 0.7s 0.15s; }
    .veil app-logo { font-size: 3.4rem; }
    .gone { opacity: 0; visibility: hidden; }
    .notice { min-height: 100svh; display: grid; place-content: center; justify-items: center; gap: 1rem; padding: 2rem; text-align: center; }
    .notice p { max-width: 40ch; }
  `,
})
export class AppComponent {
  protected readonly stage = inject(StageService);
  protected readonly quality = inject(QualityService);
  protected readonly supported = hasWebGL();
  /** The ball numbers and the cloth print need the display font before they are painted. */
  protected readonly fonts = signal(false);

  constructor() {
    // Handles for browser tests. The production build drops this block.
    if (import.meta.env.DEV) Object.assign(globalThis, { __pool: { game: inject(GameService), table: inject(TableService), stage: this.stage, quality: this.quality } });
    const load = Promise.all([document.fonts.load('800 40px "Sofia Sans Extra Condensed"', '0123456789 POOL')]);
    const limit = new Promise((done) => setTimeout(done, 2500));
    void Promise.race([load, limit]).then(() => this.fonts.set(true));
  }
}
