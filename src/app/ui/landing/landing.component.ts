import { AfterViewInit, ChangeDetectionStrategy, Component, ElementRef, OnDestroy, computed, inject, signal } from '@angular/core';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import Lenis from 'lenis';
import { Lesson } from '../../engine/lessons';
import { GameMode } from '../../engine/rack';
import { RobotLevel } from '../../engine/robot';
import { DirectorService } from '../../services/director.service';
import { GameService, LEVEL_NAMES, Rival } from '../../services/game.service';
import { CLOTHS, CUES, FRAMES, SettingsService } from '../../services/settings.service';
import { StageService } from '../../services/stage.service';
import { IconComponent } from '../icon.component';
import { LogoComponent } from '../logo.component';
import { formatTime } from '../format';

gsap.registerPlugin(ScrollTrigger);

const clamp = (value: number) => Math.max(0, Math.min(1, value));

/** The page around the table. Each section moves the camera to another part of the same 3D scene. */
@Component({
  selector: 'app-landing',
  imports: [IconComponent, LogoComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './landing.component.html',
  styleUrl: './landing.component.css',
})
export class LandingComponent implements AfterViewInit, OnDestroy {
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;
  private readonly stage = inject(StageService);
  private readonly game = inject(GameService);
  protected readonly director = inject(DirectorService);
  protected readonly settings = inject(SettingsService);

  protected readonly cloths = CLOTHS;
  protected readonly frames = FRAMES;
  protected readonly cues = CUES;
  protected readonly step = signal(0);
  protected readonly scrolled = signal(false);
  protected readonly rival = signal<Rival>('robot');
  protected readonly level = signal<RobotLevel>('regular');
  protected readonly best = computed(() => (this.settings.best() === null ? null : formatTime(this.settings.best()!)));

  protected readonly steps = [
    { title: 'Balls that obey physics', text: 'They slide, grip the cloth and roll. Spin bends the path, cushions take their share, and no shot is scripted.' },
    { title: 'A robot that says so', text: 'Your opponent is always labelled. It plays shots in its head first, then aims with a human wobble that depends on its level.' },
    { title: 'Two players, one screen', text: 'Sit next to a friend and pass the mouse or the phone. The table keeps the rules, the groups and the shot clock.' },
    { title: 'Rack up in seconds', text: 'No account and no download. Your table style and your best time stay in this browser.' },
  ];

  protected readonly games: { mode: GameMode; name: string; players: string; text: string }[] = [
    { mode: 'eight', name: 'Eight-ball', players: '2 players', text: 'Solids or stripes. Clear your seven, then sink the 8.' },
    { mode: 'nine', name: 'Nine-ball', players: '2 players', text: 'Hit the lowest number first. Whoever drops the 9 wins.' },
    { mode: 'speed', name: 'Speed run', players: '1 player', text: 'Fifteen balls, any order, one clock. A foul costs ten seconds.' },
    { mode: 'practice', name: 'Practice', players: '1 player', text: 'No clock and no opponent. Take back any shot and try again.' },
  ];

  protected readonly levels = (Object.keys(LEVEL_NAMES) as RobotLevel[]).map((id) => ({ id, name: LEVEL_NAMES[id] }));

  protected readonly lessons: { id: Lesson; name: string; x: number; y: number; text: string }[] = [
    { id: 'follow', name: 'Follow', x: 0, y: -0.62, text: 'Hit above the centre. The cue ball keeps rolling forward after contact.' },
    { id: 'stop', name: 'Stop', x: 0, y: 0.16, text: 'Hit just below the centre. All the speed goes into the other ball and the cue ball stays put.' },
    { id: 'draw', name: 'Draw', x: 0, y: 0.62, text: 'Hit low. Backspin grips the cloth and pulls the cue ball back to you.' },
    { id: 'left', name: 'Left side', x: -0.6, y: 0, text: 'Hit left of the centre. The path stays straight until the cushion, then breaks to the left.' },
    { id: 'right', name: 'Right side', x: 0.6, y: 0, text: 'Hit right of the centre. Same line, same speed, and the cushion sends it the other way.' },
  ];
  protected readonly lesson = computed(() => this.lessons.find((item) => item.id === this.director.lesson())!);

  private lenis?: Lenis;
  private context?: gsap.Context;
  private readonly frame = (time: number) => this.lenis?.raf(time * 1000);
  private readonly measure = () => this.read();

  ngAfterViewInit(): void {
    scrollTo(0, 0);
    if (!this.settings.calm) {
      this.lenis = new Lenis({ lerp: 0.11 });
      this.lenis.on('scroll', ScrollTrigger.update);
      gsap.ticker.add(this.frame);
      gsap.ticker.lagSmoothing(0);
      this.context = gsap.context(() => this.animate(), this.host);
    }
    addEventListener('scroll', this.measure, { passive: true });
    addEventListener('resize', this.measure);
    this.read();
  }

  ngOnDestroy(): void {
    removeEventListener('scroll', this.measure);
    removeEventListener('resize', this.measure);
    gsap.ticker.remove(this.frame);
    this.lenis?.destroy();
    this.context?.revert();
    this.director.stop();
  }

  protected quickPlay(): void {
    this.begin('eight', 'robot');
  }

  protected playChoice(): void {
    this.begin(this.director.mode(), this.rival());
  }

  protected get versus(): boolean {
    return this.director.mode() === 'eight' || this.director.mode() === 'nine';
  }

  protected go(event: Event, id: string): void {
    event.preventDefault();
    const target = this.host.querySelector<HTMLElement>(`#${id}`);
    if (!target) return;
    if (this.lenis) this.lenis.scrollTo(target, { duration: 1.6 });
    else target.scrollIntoView();
    target.focus({ preventScroll: true });
  }

  private begin(mode: GameMode, rival: Rival): void {
    void this.game.start({ mode, rival, level: this.level() });
  }

  /** Turns the scroll position into a place on the camera path. */
  private read(): void {
    const height = innerHeight;
    const enter = (element: Element) => clamp((height * 0.85 - element.getBoundingClientRect().top) / (height * 0.7));
    const sections = [...this.host.querySelectorAll('[data-scene]')];
    const steps = [...this.host.querySelectorAll('[data-step]')];
    this.stage.progress = sections.slice(1).reduce((sum, section) => sum + enter(section), 0);
    this.stage.orbitStep = steps.slice(1).reduce((sum, item) => sum + enter(item), 0);
    this.step.set(Math.round(this.stage.orbitStep));
    this.scrolled.set(scrollY > 40);
    this.director.show(Math.round(this.stage.progress));
  }

  private animate(): void {
    gsap.from('.hero [data-in]', { y: 36, autoAlpha: 0, duration: 0.9, ease: 'power3.out', stagger: 0.09, delay: 0.25 });
    for (const block of this.host.querySelectorAll('[data-reveal]')) {
      gsap.from(block.children, {
        y: 34,
        autoAlpha: 0,
        duration: 0.7,
        ease: 'power3.out',
        stagger: 0.07,
        scrollTrigger: { trigger: block, start: 'top 82%' },
      });
    }
  }
}

