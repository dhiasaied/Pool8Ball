import { describe, expect, it } from 'vitest';
import { BALL_DIAMETER, BALL_FRICTION, BALL_RADIUS, HALF_LENGTH, HALF_WIDTH } from '../src/app/engine/constants';
import { POCKETS } from '../src/app/engine/geometry';
import { Simulation, createBall, powerToSpeed, speedToPower } from '../src/app/engine/physics';
import { rack } from '../src/app/engine/rack';
import { traceAim } from '../src/app/engine/aim';

const table = (...balls: [number, number, number][]) => {
  const sim = new Simulation();
  sim.set(balls.map(([id, x, z]) => createBall(id, x, z)));
  sim.animateFalls = false;
  return sim;
};
const shot = (angle: number, power: number, x = 0, y = 0) => ({ angle, power, spin: { x, y } });

describe('ball motion', () => {
  it('ends in a natural roll at 5/7 of a sliding start speed', () => {
    const sim = table([0, -1, 0]);
    sim.strike(shot(0, 0.3));
    const start = powerToSpeed(0.3);
    const cue = sim.ball(0)!;
    while (Math.abs(cue.vx + BALL_RADIUS * cue.wz) > 1e-9) sim.step(0.001);
    expect(cue.vx / start).toBeCloseTo(5 / 7, 1);
  });

  it('maps power to speed and back', () => {
    for (const p of [0, 0.25, 0.7, 1]) expect(speedToPower(powerToSpeed(p))).toBeCloseTo(p, 6);
  });

  it('never gains energy and always comes to rest', () => {
    const sim = table();
    sim.set(rack('eight', 7));
    sim.strike(shot(0.01, 1));
    const energy = () => sim.balls.reduce((s, b) => s + b.vx ** 2 + b.vz ** 2 + 0.4 * BALL_RADIUS ** 2 * (b.wx ** 2 + b.wy ** 2 + b.wz ** 2), 0);
    let last = energy();
    while (sim.moving && sim.time < 40) {
      sim.step(0.001);
      const now = energy();
      expect(now).toBeLessThanOrEqual(last + 1e-6);
      last = now;
    }
    expect(sim.moving).toBe(false);
  });
});

describe('spin', () => {
  const afterHit = (y: number) => {
    const sim = table([0, -0.4, 0], [1, 0, 0]);
    sim.strike(shot(0, 0.45, 0, y));
    while (sim.moving && !sim.events.some((e) => e.type === 'cushion')) sim.step(0.001);
    return sim.ball(0)!.x;
  };
  it('follow goes forward, draw comes back, stun stays near the contact', () => {
    const contact = -BALL_DIAMETER;
    expect(afterHit(1)).toBeGreaterThan(contact + 0.15);
    expect(afterHit(-1)).toBeLessThan(contact - 0.1);
  });
  it('side spin changes the angle off a cushion', () => {
    const off = (x: number) => {
      const sim = table([0, 0.6, 0]);
      sim.strike(shot(0, 0.4, x));
      sim.settle();
      return sim.ball(0)!.z;
    };
    expect(Math.abs(off(0))).toBeLessThan(1e-6);
    expect(off(1)).toBeCloseTo(-off(-1), 5);
    expect(Math.abs(off(1))).toBeGreaterThan(0.05);
  });
});

describe('pockets and cushions', () => {
  it('drops a ball sent at any of the six pockets', () => {
    for (const pocket of POCKETS) {
      const sim = table([0, 0, 0]);
      sim.strike(shot(Math.atan2(pocket.mouth.z, pocket.mouth.x), 0.4));
      sim.settle();
      expect(sim.events.at(-1)).toMatchObject({ type: 'pocket', pocket: pocket.id });
    }
  });
  it('keeps every ball on the table or in a pocket after full-power breaks', () => {
    for (let seed = 0; seed < 25; seed++) {
      const sim = table();
      sim.set(rack(seed % 2 ? 'nine' : 'eight', seed));
      sim.animateFalls = false;
      sim.strike(shot((seed - 12) * 0.002, 1, (seed % 5) / 2 - 1, (seed % 3) - 1));
      sim.settle();
      for (const ball of sim.balls) {
        if (ball.state === 'gone') continue;
        expect(Math.abs(ball.x)).toBeLessThan(HALF_LENGTH + 0.03);
        expect(Math.abs(ball.z)).toBeLessThan(HALF_WIDTH + 0.05);
      }
      const live = sim.balls.filter((b) => b.state !== 'gone');
      live.forEach((a, i) => live.slice(i + 1).forEach((b) => expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeGreaterThan(BALL_DIAMETER * 0.995)));
    }
  });
  it('spreads the rack on a break', () => {
    let railed = 0;
    for (let seed = 0; seed < 10; seed++) {
      const sim = table();
      sim.set(rack('eight', seed));
      sim.strike(shot(0.004, 0.95));
      sim.settle();
      railed += new Set(sim.events.filter((e) => e.type === 'cushion').map((e) => (e as { ball: number }).ball)).size;
    }
    expect(railed / 10).toBeGreaterThan(6);
  });
});

describe('aim line', () => {
  it('predicts the ball that is hit and its direction', () => {
    const sim = table([0, -0.5, 0], [3, 0.2, 0.02]);
    const line = traceAim(sim.balls, 0)!;
    expect(line.target).toBe(3);
    sim.strike(shot(0, 0.4));
    while (!sim.events.length) sim.step(0.001);
    const ball = sim.ball(3)!;
    // Friction between the balls bends the path a little, never more than its friction angle.
    const bend = Math.abs(Math.atan2(ball.vz, ball.vx) - Math.atan2(line.targetDir!.z, line.targetDir!.x));
    expect(bend).toBeLessThan(Math.atan(BALL_FRICTION) + 0.002);
  });
});
