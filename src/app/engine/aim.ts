import { BALL_DIAMETER as D, BALL_RADIUS as R } from './constants';
import { Vec, insideTable, rayCircle, rayCushions } from './geometry';
import { Ball } from './physics';

export interface AimLine {
  /** Cue-ball centre at the moment of contact. */
  end: Vec;
  /** The object ball that is hit first, if any. */
  target: number | null;
  /** Where the object ball will go. */
  targetDir: Vec | null;
  /** Where a stunned cue ball will go. */
  cueDir: Vec | null;
}

const onCloth = (ball: Ball) => ball.state === 'still' || ball.state === 'moving';

/** Follows the cue ball in a straight line up to its first contact. */
export function traceAim(balls: readonly Ball[], angle: number): AimLine | null {
  const cue = balls.find((ball) => ball.id === 0);
  if (!cue || !onCloth(cue)) return null;
  const dir = { x: Math.cos(angle), z: Math.sin(angle) };
  let reach = rayCushions(cue, dir);
  let hit: Ball | null = null;
  for (const ball of balls) {
    if (ball.id === 0 || !onCloth(ball)) continue;
    const t = rayCircle(cue, dir, ball, D);
    if (t < reach) {
      reach = t;
      hit = ball;
    }
  }
  if (!Number.isFinite(reach)) reach = 2.6;
  const end = { x: cue.x + dir.x * reach, z: cue.z + dir.z * reach };
  if (!hit) return { end, target: null, targetDir: null, cueDir: null };
  const targetDir = { x: (hit.x - end.x) / D, z: (hit.z - end.z) / D };
  const along = dir.x * targetDir.x + dir.z * targetDir.z;
  const cueDir = { x: dir.x - targetDir.x * along, z: dir.z - targetDir.z * along };
  return { end, target: hit.id, targetDir, cueDir };
}

/** True when the cue ball can be put down at `p`. */
export function canPlace(balls: readonly Ball[], p: Vec, maxX = Infinity): boolean {
  if (!insideTable(p) || p.x > maxX) return false;
  return balls.every((ball) => ball.id === 0 || !onCloth(ball) || Math.hypot(ball.x - p.x, ball.z - p.z) > D + 0.0005);
}

/** Finds the free place closest to a spot, moving back along the table's centre line. */
export function freeSpot(balls: readonly Ball[], spot: Vec, ignore: number): Vec {
  const others = balls.filter((ball) => ball.id !== ignore && onCloth(ball));
  for (let i = 0; i < 160; i++) {
    const step = Math.ceil(i / 2) * (R / 4) * (i % 2 ? 1 : -1);
    const p = { x: spot.x + step, z: spot.z };
    if (insideTable(p) && others.every((ball) => Math.hypot(ball.x - p.x, ball.z - p.z) > D + 0.0005)) return p;
  }
  return spot;
}
