import { Injectable, inject, signal } from '@angular/core';
import gsap from 'gsap';
import { HEAD_X } from '../engine/constants';
import { Lesson, lessonSetup } from '../engine/lessons';
import { GameMode, rack } from '../engine/rack';
import { SettingsService } from './settings.service';
import { TableService } from './table.service';

/** Directs the table while the visitor scrolls: breaks in the hall, racks for the games, shots for the lesson. */
@Injectable({ providedIn: 'root' })
export class DirectorService {
  private readonly table = inject(TableService);
  private readonly calm = inject(SettingsService).calm;
  readonly lesson = signal<Lesson>('follow');
  readonly mode = signal<GameMode>('eight');
  private act = -1;
  private pending: gsap.core.Tween | null = null;

  /** Called with the section in view. Does nothing when the act has not changed. */
  show(section: number): void {
    const act = section <= 1 ? 0 : section;
    if (act === this.act) return;
    this.act = act;
    this.cut();
    if (act === 0) void this.breakShow();
    if (act === 2 || act === 4) void this.table.arrange(rack(this.mode()), 1);
    if (act === 3) void this.playLesson(this.lesson());
    if (act === 5) void this.lastCall();
  }

  /** Hands the table over. A second call must not touch it, because a match may already be racking. */
  stop(): void {
    if (this.act === -1) return;
    this.act = -1;
    this.cut();
  }

  chooseMode(mode: GameMode): void {
    this.mode.set(mode);
    if (this.act !== 2) return;
    this.cut();
    void this.table.arrange(rack(mode), 0.8);
  }

  async playLesson(lesson: Lesson): Promise<void> {
    this.lesson.set(lesson);
    this.cut();
    const { balls, shot } = lessonSetup(lesson);
    this.table.cue.angle = shot.angle;
    this.table.cue.spin = shot.spin;
    await this.table.arrange(balls, 0.6);
    if (this.act !== 3 || this.lesson() !== lesson) return;
    this.table.trail.on = true;
    gsap.to(this.table.cue, { show: 1, duration: 0.3 });
    this.pending = gsap.delayedCall(0.5, () =>
      this.table.strike(shot, () => {
        this.pending = gsap.delayedCall(4, () => void this.playLesson(lesson));
      }),
    );
  }

  private async breakShow(): Promise<void> {
    const balls = rack('eight', Math.floor(Math.random() * 1e6));
    const z = (Math.random() - 0.5) * 0.3;
    Object.assign(balls[0], { x: HEAD_X, z });
    const angle = Math.atan2(-z, 0.635 - HEAD_X) + (Math.random() - 0.5) * 0.006;
    this.table.cue.angle = angle;
    this.table.cue.spin = { x: 0, y: 0 };
    await this.table.arrange(balls, 1.1);
    if (this.act !== 0) return;
    gsap.to(this.table.cue, { show: 1, duration: 0.5 });
    if (this.calm) return;
    this.pending = gsap.delayedCall(1.1, () =>
      this.table.strike({ angle, power: 0.93, spin: { x: 0, y: 0 } }, () => {
        this.pending = gsap.delayedCall(2.4, () => void this.breakShow());
      }),
    );
  }

  private async lastCall(): Promise<void> {
    this.table.cue.angle = 0;
    this.table.cue.spin = { x: 0, y: 0 };
    await this.table.arrange(rack('eight'), 1);
    if (this.act === 5) gsap.to(this.table.cue, { show: 1, duration: 0.5 });
  }

  private cut(): void {
    this.pending?.kill();
    this.table.halt();
    this.table.trail.on = false;
    gsap.killTweensOf(this.table.cue);
    this.table.cue.show = 0;
  }
}
