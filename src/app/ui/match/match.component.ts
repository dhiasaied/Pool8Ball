import { AfterViewInit, ChangeDetectionStrategy, Component, DestroyRef, ElementRef, computed, effect, inject, viewChild } from '@angular/core';
import gsap from 'gsap';
import { GameService, MODE_NAMES } from '../../services/game.service';
import { SettingsService } from '../../services/settings.service';
import { CameraView, StageService } from '../../services/stage.service';
import { formatTime } from '../format';
import { IconComponent, IconName } from '../icon.component';
import { MiniBallComponent } from '../mini-ball.component';
import { AimSurfaceComponent } from './aim-surface.component';
import { PlayerPlateComponent } from './player-plate.component';
import { PowerSliderComponent } from './power-slider.component';
import { SpinPadComponent } from './spin-pad.component';

/** Everything on screen during a match. */
@Component({
  selector: 'app-match',
  imports: [IconComponent, MiniBallComponent, AimSurfaceComponent, PlayerPlateComponent, PowerSliderComponent, SpinPadComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './match.component.html',
  styleUrl: './match.component.css',
})
export class MatchComponent implements AfterViewInit {
  protected readonly game = inject(GameService);
  protected readonly stage = inject(StageService);
  protected readonly settings = inject(SettingsService);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly menu = viewChild.required<ElementRef<HTMLDialogElement>>('menu');
  private readonly end = viewChild.required<ElementRef<HTMLDialogElement>>('end');
  private readonly toast = viewChild<ElementRef<HTMLElement>>('toast');

  protected readonly modeName = computed(() => MODE_NAMES[this.game.setup().mode]);
  protected readonly time = computed(() => formatTime(this.game.elapsed()));
  protected readonly best = computed(() => (this.settings.best() === null ? null : formatTime(this.settings.best()!)));
  protected readonly views: { id: CameraView; name: string; icon: IconName }[] = [
    { id: 'overhead', name: 'Overhead view', icon: 'overhead' },
    { id: 'cue', name: 'Cue view', icon: 'cue' },
    { id: 'broadcast', name: 'Side view', icon: 'broadcast' },
  ];
  protected readonly hint = computed(() => {
    if (!this.game.canAim()) return '';
    if (this.game.ballInHand()) return this.game.broken() ? 'Drag the cue ball anywhere, then aim' : 'Drag the cue ball behind the line, then aim';
    return this.game.shots() < 2 ? 'Drag to aim, then pull the cue down and let go' : '';
  });
  protected readonly status = computed(() => {
    const name = this.game.players()[this.game.turn()].name;
    if (this.game.phase() === 'thinking') return 'Thinking';
    if (this.game.phase() === 'rolling') return 'Rolling';
    return name === 'You' ? 'Your shot' : name;
  });
  protected readonly title = computed(() => {
    const winner = this.game.winner();
    if (winner === null) return '';
    if (this.game.setup().mode === 'speed') return this.time();
    const player = this.game.players()[winner];
    return player.name === 'You' ? 'You win' : player.robot ? 'The robot wins' : `${player.name} wins`;
  });

  constructor() {
    document.body.classList.add('in-match');
    this.stage.view.set('overhead');
    const measure = () => this.measure();
    addEventListener('resize', measure);
    const hide = () => {
      if (document.hidden && this.game.phase() !== 'over') this.openMenu();
    };
    document.addEventListener('visibilitychange', hide);
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !this.menu().nativeElement.open && this.game.phase() !== 'over') {
        event.preventDefault();
        this.openMenu();
      }
    };
    addEventListener('keydown', escape);
    inject(DestroyRef).onDestroy(() => {
      document.body.classList.remove('in-match');
      removeEventListener('resize', measure);
      removeEventListener('keydown', escape);
      document.removeEventListener('visibilitychange', hide);
    });
    effect(() => {
      const over = this.game.phase() === 'over';
      const dialog = this.end().nativeElement;
      if (over && !dialog.open) {
        this.menu().nativeElement.close();
        dialog.showModal();
        if (!this.settings.calm) gsap.from(dialog, { y: 34, autoAlpha: 0, duration: 0.5, ease: 'power3.out', clearProps: 'all' });
      } else if (!over && dialog.open) dialog.close();
    });
    effect(() => {
      const box = this.toast()?.nativeElement;
      if (this.game.notice() && box && !this.settings.calm) {
        gsap.fromTo(box, { y: -18, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.35, ease: 'back.out(1.6)', overwrite: true });
      }
    });
  }

  ngAfterViewInit(): void {
    this.measure();
    if (!this.settings.calm) gsap.from(this.host.querySelectorAll('[data-in]'), { autoAlpha: 0, y: 14, duration: 0.6, stagger: 0.06, delay: 0.3, clearProps: 'all' });
  }

  protected openMenu(): void {
    if (this.menu().nativeElement.open) return;
    this.game.paused.set(true);
    this.menu().nativeElement.showModal();
  }

  protected resume(): void {
    this.menu().nativeElement.close();
  }

  protected restart(): void {
    this.resume();
    void this.game.start(this.game.setup());
  }

  protected leave(): void {
    this.resume();
    this.game.leave();
  }

  protected choose(view: CameraView): void {
    this.stage.view.set(view);
    this.stage.zoom = 1;
    this.stage.height = 0;
  }

  /** Tells the camera how much room the panels take. */
  private measure(): void {
    const top = this.host.querySelector('.top')!.getBoundingClientRect();
    const side = this.host.querySelector('.side')!.getBoundingClientRect();
    const low = this.host.querySelector('.low')!.getBoundingClientRect();
    const tall = innerHeight > innerWidth;
    this.stage.insets.top = top.bottom + 6;
    this.stage.insets.right = innerWidth - side.left;
    this.stage.insets.left = tall ? 4 : low.right;
    this.stage.insets.bottom = tall ? innerHeight - low.top : 10;
  }
}
