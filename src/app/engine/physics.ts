import {
  BALL_DIAMETER as D,
  BALL_FRICTION,
  BALL_RADIUS as R,
  BALL_RESTITUTION,
  CUSHION_FRICTION,
  GRAVITY as G,
  HALF_LENGTH,
  HALF_WIDTH,
  MAX_SPEED,
  MAX_TIP_OFFSET,
  ROLL_FRICTION,
  SIDE_SPIN_DECAY,
  SLIDE_FRICTION,
  TIME_STEP,
} from './constants';
import { CUSHIONS, POCKETS, Vec, closestOnSegment } from './geometry';

export type BallState = 'still' | 'moving' | 'falling' | 'gone';

export interface Ball {
  id: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  wx: number;
  wy: number;
  wz: number;
  state: BallState;
  pocket: number;
}

export interface Shot {
  /** Direction of travel on the table, in radians. Zero points at the foot rail (+x). */
  angle: number;
  /** 0 to 1. */
  power: number;
  /** Cue-tip offset from -1 to 1. Positive x is right side, positive y is follow. */
  spin: { x: number; y: number };
}

export type TableEvent =
  | { type: 'ball'; a: number; b: number; speed: number; time: number }
  | { type: 'cushion'; ball: number; speed: number; time: number }
  | { type: 'pocket'; ball: number; pocket: number; speed: number; time: number };

export const powerToSpeed = (power: number) => 0.35 + (MAX_SPEED - 0.35) * Math.pow(power, 1.55);
export const speedToPower = (speed: number) => Math.pow(Math.max(0, speed - 0.35) / (MAX_SPEED - 0.35), 1 / 1.55);

export function createBall(id: number, x: number, z: number): Ball {
  return { id, x, y: 0, z, vx: 0, vy: 0, vz: 0, wx: 0, wy: 0, wz: 0, state: 'still', pocket: -1 };
}

/**
 * Event-free fixed-step billiard simulation. Balls slide, then roll; side spin decays on its own;
 * collisions are rewound to the moment of contact so results do not depend on the step size.
 */
export class Simulation {
  balls: Ball[] = [];
  events: TableEvent[] = [];
  time = 0;
  /** Set to false when nobody reads falling animations, which lets lookahead runs end sooner. */
  animateFalls = true;

  set(balls: Ball[]): void {
    this.balls = balls;
    this.events = [];
    this.time = 0;
  }

  clone(): Simulation {
    const copy = new Simulation();
    copy.balls = this.balls.map((ball) => ({ ...ball }));
    copy.animateFalls = false;
    return copy;
  }

  ball(id: number): Ball | undefined {
    return this.balls.find((ball) => ball.id === id);
  }

  get moving(): boolean {
    return this.balls.some((ball) => ball.state === 'moving' || (this.animateFalls && ball.state === 'falling'));
  }

  strike(shot: Shot): void {
    const cue = this.ball(0);
    if (!cue) return;
    const speed = powerToSpeed(shot.power);
    const dx = Math.cos(shot.angle);
    const dz = Math.sin(shot.angle);
    const reach = Math.hypot(shot.spin.x, shot.spin.y);
    const limit = (reach > 1 ? 1 / reach : 1) * MAX_TIP_OFFSET;
    const follow = shot.spin.y * limit;
    const side = shot.spin.x * limit;
    const turn = (2.5 * speed) / R;
    cue.vx = dx * speed;
    cue.vz = dz * speed;
    cue.wx = dz * turn * follow;
    cue.wz = -dx * turn * follow;
    cue.wy = turn * side;
    cue.state = 'moving';
    this.events = [];
    this.time = 0;
  }

  /** Runs until everything stops. Returns the simulated time. */
  settle(limit = 25): number {
    const start = this.time;
    while (this.moving && this.time - start < limit) this.step(TIME_STEP);
    return this.time - start;
  }

  step(dt: number): void {
    this.time += dt;
    for (const ball of this.balls) {
      if (ball.state === 'moving') this.roll(ball, dt);
      else if (ball.state === 'falling') this.fall(ball, dt);
    }
    this.collideBalls(dt);
    for (const ball of this.balls) {
      if (ball.state !== 'moving') continue;
      if (this.capture(ball)) continue;
      if (Math.abs(ball.x) > HALF_LENGTH - R - 0.002 || Math.abs(ball.z) > HALF_WIDTH - R - 0.002) {
        this.collideCushions(ball, dt);
      }
    }
  }

  private roll(ball: Ball, dt: number): void {
    const ux = ball.vx + R * ball.wz;
    const uz = ball.vz - R * ball.wx;
    const slip = Math.hypot(ux, uz);
    const slideLoss = SLIDE_FRICTION * G * dt;

    if (slip > 3.5 * slideLoss) {
      const ax = (-ux / slip) * slideLoss;
      const az = (-uz / slip) * slideLoss;
      ball.vx += ax;
      ball.vz += az;
      ball.wx += (-az * 2.5) / R;
      ball.wz += (ax * 2.5) / R;
    } else {
      // The remaining slip fits in this step: move straight to a natural roll.
      ball.vx -= ux / 3.5;
      ball.vz -= uz / 3.5;
      const speed = Math.hypot(ball.vx, ball.vz);
      const loss = ROLL_FRICTION * G * dt;
      const keep = speed > loss ? (speed - loss) / speed : 0;
      ball.vx *= keep;
      ball.vz *= keep;
      ball.wx = ball.vz / R;
      ball.wz = -ball.vx / R;
    }

    const spinLoss = SIDE_SPIN_DECAY * dt;
    ball.wy = Math.abs(ball.wy) > spinLoss ? ball.wy - Math.sign(ball.wy) * spinLoss : 0;
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;

    if (ball.vx === 0 && ball.vz === 0 && ball.wx === 0 && ball.wz === 0) {
      ball.wy = 0;
      ball.state = 'still';
    }
  }

  private fall(ball: Ball, dt: number): void {
    const pocket = POCKETS[ball.pocket];
    ball.vy -= G * dt;
    ball.y += ball.vy * dt;
    ball.x += ball.vx * dt;
    ball.z += ball.vz * dt;
    const dx = ball.x - pocket.x;
    const dz = ball.z - pocket.z;
    const gap = Math.hypot(dx, dz);
    const room = pocket.radius - R;
    if (gap > room && dx * ball.vx + dz * ball.vz > 0) {
      ball.vx *= -0.25;
      ball.vz *= -0.25;
    }
    const pull = Math.min(1, dt * 14);
    ball.x -= dx * pull;
    ball.z -= dz * pull;
    if (ball.y < -0.24) {
      ball.state = 'gone';
      ball.vx = ball.vy = ball.vz = ball.wx = ball.wy = ball.wz = 0;
    }
  }

  private capture(ball: Ball): boolean {
    if (Math.abs(ball.x) > HALF_LENGTH - 0.09 || Math.abs(ball.z) > HALF_WIDTH - 0.01) {
      let target = POCKETS.find((p) => (ball.x - p.x) ** 2 + (ball.z - p.z) ** 2 < p.radius ** 2);
      if (!target && (Math.abs(ball.x) > HALF_LENGTH + 0.08 || Math.abs(ball.z) > HALF_WIDTH + 0.11)) {
        target = [...POCKETS].sort((a, b) => Math.hypot(a.x - ball.x, a.z - ball.z) - Math.hypot(b.x - ball.x, b.z - ball.z))[0];
      }
      if (target) {
        ball.pocket = target.id;
        const speed = Math.hypot(ball.vx, ball.vz);
        this.events.push({ type: 'pocket', ball: ball.id, pocket: target.id, speed, time: this.time });
        ball.state = this.animateFalls ? 'falling' : 'gone';
        ball.vy = 0;
        const calm = speed > 1.2 ? 1.2 / speed : 1;
        ball.vx *= calm;
        ball.vz *= calm;
        return true;
      }
    }
    return false;
  }

  private collideBalls(dt: number): void {
    const balls = this.balls;
    for (let i = 0; i < balls.length; i++) {
      const a = balls[i];
      if (a.state !== 'moving' && a.state !== 'still') continue;
      for (let j = i + 1; j < balls.length; j++) {
        const b = balls[j];
        if (b.state !== 'moving' && b.state !== 'still') continue;
        if (a.state === 'still' && b.state === 'still') continue;
        const dx = b.x - a.x;
        if (dx > D || dx < -D) continue;
        const dz = b.z - a.z;
        const gap2 = dx * dx + dz * dz;
        if (gap2 >= D * D) continue;
        this.bounce(a, b, Math.sqrt(gap2) || 1e-9, dx, dz, dt);
      }
    }
  }

  private bounce(a: Ball, b: Ball, gap: number, dx: number, dz: number, dt: number): void {
    let nx = dx / gap;
    let nz = dz / gap;
    const closing = (a.vx - b.vx) * nx + (a.vz - b.vz) * nz;
    if (closing <= 0) {
      const push = (D - gap) / 2 + 1e-7;
      a.x -= nx * push;
      a.z -= nz * push;
      b.x += nx * push;
      b.z += nz * push;
      return;
    }

    const back = Math.min(dt, (D - gap) / closing);
    a.x -= a.vx * back;
    a.z -= a.vz * back;
    b.x -= b.vx * back;
    b.z -= b.vz * back;
    const length = Math.hypot(b.x - a.x, b.z - a.z) || 1e-9;
    nx = (b.x - a.x) / length;
    nz = (b.z - a.z) / length;

    const rvx = a.vx - b.vx;
    const rvz = a.vz - b.vz;
    const speed = Math.max(0, rvx * nx + rvz * nz);
    const push = ((1 + BALL_RESTITUTION) * speed) / 2;
    const tx = -nz;
    const tz = nx;
    const rub = rvx * tx + rvz * tz - R * (a.wy + b.wy);
    const drag = Math.sign(rub) * Math.min(BALL_FRICTION * push, Math.abs(rub) / 7);

    a.vx += -push * nx - drag * tx;
    a.vz += -push * nz - drag * tz;
    b.vx += push * nx + drag * tx;
    b.vz += push * nz + drag * tz;
    a.wy += (2.5 * drag) / R;
    b.wy += (2.5 * drag) / R;
    a.x += a.vx * back;
    a.z += a.vz * back;
    b.x += b.vx * back;
    b.z += b.vz * back;
    a.state = b.state = 'moving';
    this.events.push({ type: 'ball', a: a.id, b: b.id, speed, time: this.time });
  }

  private collideCushions(ball: Ball, dt: number): void {
    for (const cushion of CUSHIONS) {
      const p = closestOnSegment(ball, cushion);
      const dx = ball.x - p.x;
      const dz = ball.z - p.z;
      const gap = Math.hypot(dx, dz);
      if (gap >= R || gap < 1e-9) continue;
      const nx = dx / gap;
      const nz = dz / gap;
      const vn = ball.vx * nx + ball.vz * nz;
      ball.x += nx * (R - gap);
      ball.z += nz * (R - gap);
      if (vn >= 0) continue;

      const speed = -vn;
      const bounce = Math.max(0.55, 0.84 - 0.035 * speed);
      const push = (1 + bounce) * speed;
      const tx = -nz;
      const tz = nx;
      const rub = ball.vx * tx + ball.vz * tz + R * ball.wy;
      const drag = -Math.sign(rub) * Math.min(CUSHION_FRICTION * push, Math.abs(rub) / 3.5);
      ball.vx += push * nx + drag * tx;
      ball.vz += push * nz + drag * tz;
      ball.wy += (2.5 * drag) / R;

      // The nose touches above the centre, which kills most of the roll into the rail.
      const rollN = -R * ball.wz * nx + R * ball.wx * nz;
      const lose = rollN * 0.7;
      ball.wz += (lose * nx) / R;
      ball.wx -= (lose * nz) / R;
      if (speed > 0.03) this.events.push({ type: 'cushion', ball: ball.id, speed, time: this.time });
    }
  }
}

/** Reads one ball position without exposing the whole object. */
export const at = (ball: Ball): Vec => ({ x: ball.x, z: ball.z });
