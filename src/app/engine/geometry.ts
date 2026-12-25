import { BALL_RADIUS, CORNER_CUT, HALF_LENGTH as L, HALF_WIDTH as W, JAW_LENGTH, SIDE_CUT } from './constants';

export interface Vec {
  x: number;
  z: number;
}

export interface Segment {
  a: Vec;
  b: Vec;
}

export interface Pocket extends Vec {
  id: number;
  radius: number;
  /** Where a player aims: the middle of the pocket mouth. */
  mouth: Vec;
  side: boolean;
}

const rad = (degrees: number) => (degrees * Math.PI) / 180;

/** One rail, drawn from jaw to jaw. The four points are: jaw tip, nose start, nose end, jaw tip. */
export type RailLine = [Vec, Vec, Vec, Vec];

function buildRails(): RailLine[] {
  const corner = { along: Math.cos(rad(38)) * JAW_LENGTH, out: Math.sin(rad(38)) * JAW_LENGTH };
  const side = { along: Math.cos(rad(76)) * JAW_LENGTH, out: Math.sin(rad(76)) * JAW_LENGTH };
  const rails: RailLine[] = [];
  for (const sz of [1, -1]) {
    for (const sx of [1, -1]) {
      rails.push([
        { x: sx * (SIDE_CUT - side.along), z: sz * (W + side.out) },
        { x: sx * SIDE_CUT, z: sz * W },
        { x: sx * (L - CORNER_CUT), z: sz * W },
        { x: sx * (L - CORNER_CUT + corner.along), z: sz * (W + corner.out) },
      ]);
    }
  }
  for (const sx of [1, -1]) {
    rails.push([
      { x: sx * (L + corner.out), z: -(W - CORNER_CUT + corner.along) },
      { x: sx * L, z: -(W - CORNER_CUT) },
      { x: sx * L, z: W - CORNER_CUT },
      { x: sx * (L + corner.out), z: W - CORNER_CUT + corner.along },
    ]);
  }
  return rails;
}

export const RAILS: readonly RailLine[] = buildRails();

export const CUSHIONS: readonly Segment[] = RAILS.flatMap(([a, b, c, d]) => [
  { a, b },
  { a: b, b: c },
  { a: c, b: d },
]);

const CORNER_OFFSET = 0.022;
const SIDE_OFFSET = 0.058;

export const POCKETS: readonly Pocket[] = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 1],
  [0, 1],
  [1, 1],
].map(([sx, sz], id) => {
  const side = sx === 0;
  return side
    ? { id, side, x: 0, z: sz * (W + SIDE_OFFSET), radius: 0.055, mouth: { x: 0, z: sz * (W + 0.012) } }
    : {
        id,
        side,
        x: sx * (L + CORNER_OFFSET),
        z: sz * (W + CORNER_OFFSET),
        radius: 0.058,
        mouth: { x: sx * (L - 0.022), z: sz * (W - 0.022) },
      };
});

export const distance = (a: Vec, b: Vec) => Math.hypot(a.x - b.x, a.z - b.z);

export function closestOnSegment(p: Vec, s: Segment): Vec {
  const dx = s.b.x - s.a.x;
  const dz = s.b.z - s.a.z;
  const t = Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.z - s.a.z) * dz) / (dx * dx + dz * dz)));
  return { x: s.a.x + dx * t, z: s.a.z + dz * t };
}

/** Distance along a unit ray to a circle, or Infinity when the ray misses it. */
export function rayCircle(from: Vec, dir: Vec, centre: Vec, radius: number): number {
  const ox = centre.x - from.x;
  const oz = centre.z - from.z;
  const along = ox * dir.x + oz * dir.z;
  if (along <= 0) return Infinity;
  const gap = ox * ox + oz * oz - along * along;
  if (gap >= radius * radius) return Infinity;
  const hit = along - Math.sqrt(radius * radius - gap);
  return hit > 1e-6 ? hit : Infinity;
}

/** Distance a ball centre can travel along a unit ray before it touches a cushion. */
export function rayCushions(from: Vec, dir: Vec): number {
  let best = Infinity;
  for (const s of CUSHIONS) {
    const ex = s.b.x - s.a.x;
    const ez = s.b.z - s.a.z;
    const len = Math.hypot(ex, ez);
    let nx = -ez / len;
    let nz = ex / len;
    const dist = (from.x - s.a.x) * nx + (from.z - s.a.z) * nz;
    if (dist < 0) {
      nx = -nx;
      nz = -nz;
    }
    const speed = dir.x * nx + dir.z * nz;
    if (speed < -1e-9) {
      const t = (Math.abs(dist) - BALL_RADIUS) / -speed;
      const px = from.x + dir.x * t - s.a.x;
      const pz = from.z + dir.z * t - s.a.z;
      const u = (px * ex + pz * ez) / (len * len);
      if (t > -1e-4 && u >= 0 && u <= 1) best = Math.min(best, Math.max(0, t));
    }
    best = Math.min(best, rayCircle(from, dir, s.a, BALL_RADIUS), rayCircle(from, dir, s.b, BALL_RADIUS));
  }
  return best;
}

/** True when a ball centre at `p` rests on the cloth without touching a cushion. */
export function insideTable(p: Vec): boolean {
  return Math.abs(p.x) <= L - BALL_RADIUS && Math.abs(p.z) <= W - BALL_RADIUS;
}
