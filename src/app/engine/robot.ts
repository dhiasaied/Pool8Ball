import { BALL_DIAMETER as D, HEAD_X } from './constants';
import { POCKETS, Vec, distance } from './geometry';
import { canPlace, traceAim } from './aim';
import { Ball, Shot, Simulation, speedToPower } from './physics';
import { seeded } from './rack';
import { MatchState, groupOf, judge, legalTargets, readShot } from './rules';

export type RobotLevel = 'rookie' | 'regular' | 'shark';

interface Skill {
  /** Standard deviation of the aiming error, in radians. */
  wobble: number;
  /** Relative error on power. */
  touch: number;
  /** How many shots it tries in its head. */
  lookahead: number;
  /** How much the next shot matters. */
  position: number;
}

export const SKILLS: Record<RobotLevel, Skill> = {
  rookie: { wobble: 0.02, touch: 0.16, lookahead: 10, position: 0 },
  regular: { wobble: 0.0065, touch: 0.08, lookahead: 36, position: 0.5 },
  shark: { wobble: 0.0014, touch: 0.03, lookahead: 90, position: 1 },
};

export interface RobotRequest {
  balls: Ball[];
  state: MatchState;
  level: RobotLevel;
  ballInHand: boolean;
  seed: number;
}

export interface RobotPlan {
  shot: Shot;
  place: Vec | null;
}

interface Idea {
  from: Vec;
  angle: number;
  cut: number;
  ease: number;
  run: number;
}

const objectIds = (balls: readonly Ball[]) => balls.filter((b) => b.id !== 0 && b.state !== 'gone' && b.state !== 'falling').map((b) => b.id);

function blocked(balls: readonly Ball[], a: Vec, b: Vec, skip: number[]): boolean {
  const length = distance(a, b);
  const dx = (b.x - a.x) / length;
  const dz = (b.z - a.z) / length;
  return balls.some((ball) => {
    if (skip.includes(ball.id) || ball.state === 'gone' || ball.state === 'falling') return false;
    const along = (ball.x - a.x) * dx + (ball.z - a.z) * dz;
    if (along < 0 || along > length + D * 0.5) return false;
    return Math.abs((ball.x - a.x) * dz - (ball.z - a.z) * dx) < D * 0.985;
  });
}

/** Direct pots from one cue-ball position, easiest first. */
export function findPots(balls: readonly Ball[], from: Vec, targets: readonly number[]): Idea[] {
  const ideas: Idea[] = [];
  for (const id of targets) {
    const ball = balls.find((b) => b.id === id)!;
    for (const pocket of POCKETS) {
      const run = distance(ball, pocket.mouth);
      const px = (pocket.mouth.x - ball.x) / run;
      const pz = (pocket.mouth.z - ball.z) / run;
      if (pocket.side && Math.abs(pz) < 0.55) continue;
      const ghost = { x: ball.x - px * D, z: ball.z - pz * D };
      const reach = distance(from, ghost);
      if (reach < 1e-4) continue;
      const cut = ((ghost.x - from.x) * px + (ghost.z - from.z) * pz) / reach;
      if (cut < 0.22) continue;
      if (blocked(balls, ball, pocket.mouth, [0, id]) || blocked(balls, from, ghost, [0, id])) continue;
      const ease = (cut * cut) / ((0.35 + run) * (0.6 + reach * 0.5)) * (pocket.side ? 0.8 : 1);
      ideas.push({ from, angle: Math.atan2(ghost.z - from.z, ghost.x - from.x), cut, ease, run: run / cut + reach * 0.4 });
    }
  }
  return ideas.sort((a, b) => b.ease - a.ease);
}

function handSpots(balls: readonly Ball[], targets: readonly number[]): Vec[] {
  const spots: Vec[] = [];
  for (const id of targets) {
    const ball = balls.find((b) => b.id === id)!;
    for (const pocket of POCKETS) {
      const run = distance(ball, pocket.mouth);
      const px = (pocket.mouth.x - ball.x) / run;
      const pz = (pocket.mouth.z - ball.z) / run;
      for (const back of [0.22, 0.38]) {
        for (const tilt of [-0.35, 0, 0.35]) {
          const c = Math.cos(tilt);
          const s = Math.sin(tilt);
          const p = { x: ball.x - (px * c - pz * s) * (D + back), z: ball.z - (px * s + pz * c) * (D + back) };
          if (canPlace(balls, p)) spots.push(p);
        }
      }
    }
  }
  return spots;
}

/** Plays a shot in a copy of the table and gives it a score. */
function rate(request: RobotRequest, shot: Shot, from: Vec, position: number): number {
  const sim = new Simulation();
  sim.animateFalls = false;
  sim.balls = request.balls.map((ball) => ({ ...ball }));
  const cue = sim.ball(0)!;
  Object.assign(cue, { x: from.x, z: from.z, y: 0, state: 'still' });
  const before = objectIds(sim.balls);
  sim.strike(shot);
  sim.settle(14);
  const verdict = judge(request.state, readShot(sim.events), before);
  if (verdict.winner !== null) return verdict.winner === request.state.turn ? 1000 : -1000;
  if (verdict.foul) return -60;
  const after: MatchState = { ...request.state, groups: verdict.groups, broken: true };
  const left = objectIds(sim.balls);
  if (!verdict.keepTurn) {
    if (!position) return 0;
    const reply: MatchState = { ...after, turn: after.turn === 0 ? 1 : 0 };
    const chance = findPots(sim.balls, sim.ball(0)!, legalTargets(reply, left))[0]?.ease ?? 0;
    return 8 - Math.min(8, chance * 8) * position;
  }
  const next = findPots(sim.balls, sim.ball(0)!, legalTargets(after, left))[0]?.ease ?? 0;
  const own = request.state.groups[request.state.turn];
  const count = readShot(sim.events).potted.filter((id) => !own || groupOf(id) === own).length;
  return 60 + count * 4 + Math.min(1.6, next) * 24 * position;
}

export function planShot(request: RobotRequest): RobotPlan {
  const { balls, state, ballInHand } = request;
  const skill = SKILLS[request.level];
  const random = seeded(request.seed);
  const gauss = () => Math.sqrt(-2 * Math.log(1 - random())) * Math.cos(2 * Math.PI * random());
  const humanise = (shot: Shot): Shot => ({
    angle: shot.angle + gauss() * skill.wobble,
    power: Math.max(0.05, Math.min(1, shot.power * (1 + gauss() * skill.touch))),
    spin: shot.spin,
  });

  if (!state.broken) {
    const place = { x: HEAD_X, z: (random() - 0.5) * 0.3 };
    const apex = state.mode === 'nine' ? balls.find((b) => b.id === 1)! : balls.filter((b) => b.id).sort((a, b) => a.x - b.x)[0];
    const angle = Math.atan2(apex.z - place.z, apex.x - place.x);
    return { place, shot: humanise({ angle, power: 0.96, spin: { x: 0, y: 0.05 } }) };
  }

  const targets = legalTargets(state, objectIds(balls));
  const cue = balls.find((b) => b.id === 0)!;
  const starts = ballInHand ? handSpots(balls, targets) : [{ x: cue.x, z: cue.z }];
  const ideas = starts.flatMap((from) => findPots(balls, from, targets)).sort((a, b) => b.ease - a.ease);

  let best: { score: number; shot: Shot; from: Vec } | null = null;
  const consider = (shot: Shot, from: Vec, bonus = 0) => {
    const score = rate(request, shot, from, skill.position) + bonus;
    if (!best || score > best.score) best = { score, shot, from };
  };

  const spins = skill.position ? [0, -0.6, 0.6] : [0];
  const paces = skill.position ? [1, 1.45, 2.1] : [1.35];
  const perIdea = spins.length * paces.length;
  for (const idea of ideas.slice(0, Math.max(2, Math.ceil(skill.lookahead / perIdea)))) {
    for (const pace of paces) {
      for (const y of spins) {
        const speed = Math.min(6.5, (1 + idea.run * 0.95) * pace);
        consider({ angle: idea.angle, power: speedToPower(speed), spin: { x: 0, y } }, idea.from, idea.ease * 10);
      }
    }
  }

  // No pot works: look for any legal contact, kicks off the cushions included.
  if (!best || (best as { score: number }).score < 20) {
    const from = starts[0] ?? { x: cue.x, z: cue.z };
    const start = canPlace(balls, from) || !ballInHand ? from : freeHand(balls, random);
    const tries = Math.max(24, Math.ceil(skill.lookahead * 0.7));
    const direct = targets
      .map((id) => balls.find((b) => b.id === id)!)
      .map((ball) => Math.atan2(ball.z - start.z, ball.x - start.x))
      .filter((angle) => {
        const table = balls.map((b) => (b.id === 0 ? { ...b, ...start, state: 'still' as const } : b));
        const hit = traceAim(table, angle)?.target;
        return hit !== null && hit !== undefined && targets.includes(hit);
      });
    for (const angle of direct.slice(0, 6)) consider({ angle, power: 0.42, spin: { x: 0, y: 0 } }, start);
    const offset = random() * Math.PI;
    for (let i = 0; i < tries; i++) {
      consider({ angle: offset + (i / tries) * Math.PI * 2, power: 0.5, spin: { x: 0, y: 0 } }, start);
    }
  }

  const choice = best!;
  return { place: ballInHand ? (choice as { from: Vec }).from : null, shot: humanise((choice as { shot: Shot }).shot) };
}

function freeHand(balls: readonly Ball[], random: () => number): Vec {
  for (let i = 0; i < 200; i++) {
    const p = { x: (random() - 0.5) * 2.2, z: (random() - 0.5) * 1.1 };
    if (canPlace(balls, p)) return p;
  }
  return { x: HEAD_X, z: 0 };
}
