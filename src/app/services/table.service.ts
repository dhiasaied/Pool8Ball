import { Injectable, inject } from '@angular/core';
import gsap from 'gsap';
import { Quaternion, Vector3 } from 'three';
import { TIME_STEP } from '../engine/constants';
import { Vec } from '../engine/geometry';
import { Ball, Shot, Simulation, TableEvent } from '../engine/physics';
import { rack } from '../engine/rack';
import { AudioService } from './audio.service';

/** The one table of the site. The landing page and the matches both drive it. */
@Injectable({ providedIn: 'root' })
export class TableService {
  private readonly audio = inject(AudioService);
  readonly sim = new Simulation();

  /** Rotation of each ball, and how far it is drawn from its simulated place while it is being set up. */
  readonly spins = Array.from({ length: 16 }, () => new Quaternion().random());
  readonly offsets = Array.from({ length: 16 }, () => ({ x: 0, y: 0, z: 0 }));

  readonly cue = { angle: 0, pull: 0.03, lift: 0, show: 0, spin: { x: 0, y: 0 } };
  /** Chalk dots left by the cue ball in the spin lesson. */
  readonly trail = { on: false, points: [] as Vec[] };
  /** Raised by anything that changes shadows. */
  dirty = true;
  audible = false;

  private backlog = 0;
  private read = 0;
  private settled: (() => void) | null = null;
  private motion: gsap.core.Timeline | null = null;
  private setup: gsap.core.Tween | null = null;
  private readonly axis = new Vector3();
  private readonly turn = new Quaternion();

  constructor() {
    this.sim.set(rack('eight', 8));
    this.faceUp();
  }

  tick(delta: number): void {
    const sim = this.sim;
    if (this.motion?.isActive() || this.setup?.isActive()) this.dirty = true;
    if (!sim.moving) return;
    this.dirty = true;
    this.backlog += Math.min(delta, 0.05);
    const cueBall = sim.ball(0);
    while (this.backlog >= TIME_STEP) {
      sim.step(TIME_STEP);
      this.backlog -= TIME_STEP;
      if (this.trail.on && cueBall && cueBall.state === 'moving') this.mark(cueBall);
    }
    for (const ball of sim.balls) this.rotate(ball, Math.min(delta, 0.05));
    while (this.read < sim.events.length) this.play(sim.events[this.read++]);
    if (!sim.moving) {
      this.backlog = 0;
      const done = this.settled;
      this.settled = null;
      done?.();
    }
  }

  /** Puts a new set of balls on the table. They glide or drop into place. */
  arrange(balls: Ball[], duration = 0.8): Promise<void> {
    this.halt();
    const before = new Map(this.sim.balls.map((ball) => [ball.id, { ...ball }]));
    this.sim.set(balls.map((ball) => ({ ...ball })));
    this.trail.points = [];
    this.faceUp();
    for (const ball of this.sim.balls) {
      const old = before.get(ball.id);
      const lost = !old || old.state === 'gone' || old.state === 'falling';
      const offset = this.offsets[ball.id];
      offset.x = lost ? 0 : old.x + offset.x - ball.x;
      offset.z = lost ? 0 : old.z + offset.z - ball.z;
      offset.y = lost ? 0.5 : 0;
    }
    return new Promise((resolve) => {
      this.setup = gsap.to(
        this.sim.balls.map((ball) => this.offsets[ball.id]),
        { x: 0, y: 0, z: 0, duration, ease: 'power3.inOut', stagger: duration * 0.02, onComplete: resolve },
      );
    });
  }

  /** Moves one ball straight away, used for ball in hand and for spotting. */
  put(id: number, spot: Vec): void {
    const ball = this.sim.ball(id);
    if (!ball) return;
    Object.assign(ball, { x: spot.x, y: 0, z: spot.z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, state: 'still', pocket: -1 });
    this.dirty = true;
  }

  /** Swings the cue, plays the shot and calls back when every ball has stopped. */
  strike(shot: Shot, onSettled: () => void, onContact?: () => void): void {
    const cue = this.cue;
    cue.angle = shot.angle;
    cue.spin = { ...shot.spin };
    const draw = 0.05 + shot.power * 0.27;
    this.motion?.kill();
    this.motion = gsap
      .timeline()
      .to(cue, { show: 1, duration: 0.15 }, 0)
      .to(cue, { pull: draw, duration: cue.pull > draw * 0.8 ? 0.08 : 0.42, ease: 'power2.out' }, 0)
      .to(cue, { pull: 0.001, duration: 0.17 - shot.power * 0.09, ease: 'power2.in' })
      .add(() => {
        this.read = 0;
        this.backlog = 0;
        this.settled = onSettled;
        this.sim.strike(shot);
        if (this.audible) this.audio.strike(shot.power);
        onContact?.();
      })
      .to(cue, { pull: -0.05 - shot.power * 0.06, duration: 0.12, ease: 'power2.out' })
      .to(cue, { show: 0, lift: 0.12, duration: 0.35, ease: 'power1.in' }, '+=0.12')
      .set(cue, { pull: 0.03, lift: 0 });
  }

  /** Stops the balls and the cue without telling anyone. */
  halt(): void {
    this.motion?.kill();
    this.setup?.kill();
    this.settled = null;
    this.cue.lift = 0;
    this.cue.pull = 0.03;
    for (const ball of this.sim.balls) {
      if (ball.state === 'moving') ball.state = 'still';
      if (ball.state === 'falling') ball.state = 'gone';
    }
  }

  private play(event: TableEvent): void {
    if (!this.audible) return;
    if (event.type === 'ball') this.audio.click(event.speed);
    else if (event.type === 'cushion') this.audio.cushion(event.speed);
    else this.audio.pocket();
  }

  private mark(ball: Ball): void {
    const last = this.trail.points.at(-1);
    if (!last || Math.hypot(last.x - ball.x, last.z - ball.z) > 0.032) this.trail.points.push({ x: ball.x, z: ball.z });
  }

  private rotate(ball: Ball, dt: number): void {
    const speed = Math.hypot(ball.wx, ball.wy, ball.wz);
    if (speed < 1e-4) return;
    this.axis.set(ball.wx / speed, ball.wy / speed, ball.wz / speed);
    this.spins[ball.id].premultiply(this.turn.setFromAxisAngle(this.axis, speed * dt)).normalize();
  }

  /** Turns the numbers towards the ceiling, with a little disorder. */
  private faceUp(): void {
    const up = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), Math.PI / 2);
    for (const spin of this.spins) {
      const tilt = new Vector3(Math.random() - 0.5, (Math.random() - 0.5) * 1.4, Math.random() - 0.5);
      spin.setFromAxisAngle(tilt.normalize(), 0.75).multiply(up);
    }
  }
}
