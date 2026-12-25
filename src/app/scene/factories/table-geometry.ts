import {
  BufferGeometry,
  CatmullRomCurve3,
  ExtrudeGeometry,
  Float32BufferAttribute,
  LatheGeometry,
  Path,
  Shape,
  ShapeGeometry,
  TubeGeometry,
  Vector2,
  Vector3,
} from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { BALL_RADIUS as R, HALF_LENGTH as L, HALF_WIDTH as W } from '../../engine/constants';
import { POCKETS, RAILS } from '../../engine/geometry';

/** Heights are measured from the centre of a resting ball, as in the simulation. */
export const CLOTH_Y = -R;
export const RAIL_TOP = 0.019;
export const FLOOR_Y = -0.82;
export const RIM = 0.17;
/** The cloth runs under the frame, far enough to hold the whole pocket openings. */
export const BED_MARGIN = 0.13;
const NOSE_TOP = 0.0095;
const INNER = 0.042;
const CORNER_R = 0.0585;
const SIDE_R = 0.056;
const CORNER_C = 0.022;
const SIDE_C = 0.058;

/** Shapes are drawn on XY, so this lays them flat. The table is symmetric, which makes the flip harmless. */
const lay = <T extends BufferGeometry>(geometry: T, y: number): T => {
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(0, y, 0);
  return geometry;
};

const cornerReach = Math.sqrt(CORNER_R ** 2 - (INNER - CORNER_C) ** 2) - CORNER_C;
const sideReach = Math.sqrt(SIDE_R ** 2 - (SIDE_C - INNER) ** 2);
/** Half of the angle that a corner pocket cuts out of the frame, and the extra dip of a side pocket. */
const cornerHalf = Math.PI * 0.75 - Math.asin((INNER - CORNER_C) / CORNER_R);
const sideDip = Math.atan2(SIDE_C - INNER, sideReach);

function outerRect(target: Shape, x: number, y: number, r: number): Shape {
  target.moveTo(-x + r, -y);
  target.lineTo(x - r, -y);
  target.absarc(x - r, -y + r, r, -Math.PI / 2, 0, false);
  target.lineTo(x, y - r);
  target.absarc(x - r, y - r, r, 0, Math.PI / 2, false);
  target.lineTo(-x + r, y);
  target.absarc(-x + r, y - r, r, Math.PI / 2, Math.PI, false);
  target.lineTo(-x, -y + r);
  target.absarc(-x + r, -y + r, r, Math.PI, Math.PI * 1.5, false);
  return target;
}

/** The opening of the frame: a rectangle that swells around each pocket. */
function opening(): Path {
  const path = new Path();
  const x = L + INNER;
  const y = W + INNER;
  const corner = (sx: number, sy: number) => {
    const middle = Math.atan2(sy, sx);
    path.absarc(sx * (L + CORNER_C), sy * (W + CORNER_C), CORNER_R, middle - cornerHalf, middle + cornerHalf, false);
  };
  path.moveTo(-L + cornerReach, -y);
  path.lineTo(-sideReach, -y);
  path.absarc(0, -(W + SIDE_C), SIDE_R, Math.PI - sideDip, Math.PI * 2 + sideDip, false);
  path.lineTo(L - cornerReach, -y);
  corner(1, -1);
  path.lineTo(x, W - cornerReach);
  corner(1, 1);
  path.lineTo(sideReach, y);
  path.absarc(0, W + SIDE_C, SIDE_R, -sideDip, Math.PI + sideDip, false);
  path.lineTo(-L + cornerReach, y);
  corner(-1, 1);
  path.lineTo(-x, -W + cornerReach);
  corner(-1, -1);
  return path;
}

export function bedGeometry(): BufferGeometry {
  const x = L + BED_MARGIN;
  const y = W + BED_MARGIN;
  const shape = new Shape();
  shape.moveTo(-x, -y).lineTo(x, -y).lineTo(x, y).lineTo(-x, y).closePath();
  for (const p of POCKETS) shape.holes.push(new Path().absarc(p.x, p.z, p.side ? SIDE_R : CORNER_R, 0, Math.PI * 2, true) as Path);
  const geometry = new ShapeGeometry(shape, 40);
  const position = geometry.attributes['position'];
  const uv: number[] = [];
  for (let i = 0; i < position.count; i++) uv.push((position.getX(i) + x) / (2 * x), (position.getY(i) + y) / (2 * y));
  geometry.setAttribute('uv', new Float32BufferAttribute(uv, 2));
  return lay(geometry, CLOTH_Y);
}

export function frameGeometry(): BufferGeometry {
  const shape = outerRect(new Shape(), L + RIM, W + RIM, 0.075);
  shape.holes.push(opening());
  const depth = 0.075;
  const geometry = new ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelSize: 0.004, bevelThickness: 0.005, bevelSegments: 3, bevelOffset: -0.004, curveSegments: 20 });
  return lay(geometry, RAIL_TOP - depth - 0.005);
}

export function apronGeometry(): BufferGeometry {
  const shape = outerRect(new Shape(), L + RIM - 0.035, W + RIM - 0.035, 0.06);
  // Hollow, so that the pocket wells stay open.
  const x = L + 0.1;
  const y = W + 0.116;
  shape.holes.push(new Path().moveTo(-x, -y).lineTo(-x, y).lineTo(x, y).lineTo(x, -y).closePath() as Path);
  const geometry = new ExtrudeGeometry(shape, { depth: 0.205, bevelEnabled: true, bevelSize: 0.008, bevelThickness: 0.008, bevelSegments: 2, curveSegments: 10 });
  return lay(geometry, -0.27);
}

/** Cushion cross-section: a nose that overhangs the cloth, a slightly raised top and an undercut. */
export function cushionGeometry(): BufferGeometry {
  const parts = RAILS.map((rail) => {
    const middle = { x: (rail[1].x + rail[2].x) / 2, z: (rail[1].z + rail[2].z) / 2 };
    const along = Math.abs(rail[1].x - rail[2].x) > 0.01;
    const out = along ? { x: 0, z: Math.sign(middle.z) } : { x: Math.sign(middle.x), z: 0 };
    // Stretch the jaw ends so that they disappear below the frame.
    const reach = (tip: typeof middle, nose: typeof middle) => {
      const depth = Math.abs((tip.x - nose.x) * out.x + (tip.z - nose.z) * out.z);
      const k = 0.0445 / depth;
      return { x: nose.x + (tip.x - nose.x) * k, z: nose.z + (tip.z - nose.z) * k };
    };
    const line = [reach(rail[0], rail[1]), rail[1], rail[2], reach(rail[3], rail[2])];
    const rise = [0.0125, NOSE_TOP, NOSE_TOP, 0.0125];
    const vertices: number[] = [];
    // Rails mirror each other, so half of them need the opposite winding to face outwards.
    const e1 = { x: line[1].x - line[0].x, z: line[1].z - line[0].z };
    const e2 = { x: line[2].x - line[0].x, z: line[2].z - line[0].z };
    const flip = e1.z * e2.x - e1.x * e2.z < 0;
    const tri = (...points: [number, number, number][]) => (flip ? points.reverse() : points).forEach((p) => vertices.push(...p));
    const top = line.map((p, i): [number, number, number] => [p.x, rise[i], p.z]);
    const under = line.map((p, i): [number, number, number] => {
      const tuck = i === 1 || i === 2 ? 0.017 : 0;
      return [p.x + out.x * tuck, CLOTH_Y, p.z + out.z * tuck];
    });
    const lip = line.map((p, i): [number, number, number] => [p.x, rise[i] - 0.009, p.z]);
    tri(top[0], top[1], top[2]);
    tri(top[0], top[2], top[3]);
    for (let i = 0; i < 3; i++) {
      tri(top[i], lip[i], top[i + 1]);
      tri(top[i + 1], lip[i], lip[i + 1]);
      tri(lip[i], under[i], lip[i + 1]);
      tri(lip[i + 1], under[i], under[i + 1]);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    return geometry;
  });
  return mergeGeometries(parts);
}

function pocketArc(id: number): { x: number; z: number; r: number; from: number; to: number } {
  const p = POCKETS[id];
  if (p.side) {
    const from = p.z > 0 ? -sideDip : Math.PI - sideDip;
    return { x: p.x, z: p.z, r: SIDE_R, from, to: from + Math.PI + 2 * sideDip };
  }
  const middle = Math.atan2(Math.sign(p.z), Math.sign(p.x));
  return { x: p.x, z: p.z, r: CORNER_R, from: middle - cornerHalf, to: middle + cornerHalf };
}

/** Metal castings around the pockets. */
export function castingGeometry(): BufferGeometry {
  const parts: BufferGeometry[] = [];
  for (const p of POCKETS) {
    const shape = new Shape();
    const arc = pocketArc(p.id);
    const start = { x: arc.x + Math.cos(arc.from) * arc.r, y: arc.z + Math.sin(arc.from) * arc.r };
    shape.absarc(arc.x, arc.z, arc.r + 0.001, arc.to, arc.from, true);
    if (p.side) {
      const s = Math.sign(p.z);
      const near = Math.sign(start.x);
      shape.lineTo(near * 0.088, s * (W + INNER + 0.003));
      shape.lineTo(near * 0.088, s * (W + RIM - 0.004));
      shape.lineTo(-near * 0.088, s * (W + RIM - 0.004));
      shape.lineTo(-near * 0.088, s * (W + INNER + 0.003));
    } else {
      const sx = Math.sign(p.x);
      const sy = Math.sign(p.z);
      const a: [number, number][] = [
        [sx * (L + INNER + 0.003), sy * (W - 0.062)],
        [sx * (L + RIM - 0.004), sy * (W - 0.115)],
        [sx * (L + RIM - 0.004), sy * (W + RIM - 0.075)],
      ];
      const b: [number, number][] = [
        [sx * (L + RIM - 0.075), sy * (W + RIM - 0.004)],
        [sx * (L - 0.115), sy * (W + RIM - 0.004)],
        [sx * (L - 0.062), sy * (W + INNER + 0.003)],
      ];
      const bend: [number, number][] = Array.from({ length: 7 }, (_, i) => {
        const t = ((i + 1) / 8) * (Math.PI / 2);
        return [sx * (L + RIM - 0.075 + Math.cos(t) * 0.071), sy * (W + RIM - 0.075 + Math.sin(t) * 0.071)];
      });
      let points = [...a, ...bend, ...b];
      if (Math.abs(start.x) < L + INNER - 0.002) points = points.reverse();
      points.forEach(([x, y]) => shape.lineTo(x, y));
    }
    shape.closePath();
    const plate = new ExtrudeGeometry(shape, { depth: 0.0035, bevelEnabled: true, bevelSize: 0.0012, bevelThickness: 0.0012, bevelSegments: 2, bevelOffset: -0.0012, curveSegments: 24 });
    parts.push(lay(plate, RAIL_TOP - 0.0005));
  }
  return mergeGeometries(parts);
}

/** Copper lip that follows the edge of each pocket. */
export function lipGeometry(): BufferGeometry {
  return mergeGeometries(
    POCKETS.map((p) => {
      const arc = pocketArc(p.id);
      const points = Array.from({ length: 21 }, (_, i) => {
        const t = arc.from + ((arc.to - arc.from) * i) / 20;
        return new Vector3(arc.x + Math.cos(t) * arc.r, RAIL_TOP + 0.002, arc.z + Math.sin(t) * arc.r);
      });
      return new TubeGeometry(new CatmullRomCurve3(points), 32, 0.0046, 8, false);
    }),
  );
}

export function legGeometry(): BufferGeometry {
  const points = [
    [0, 0],
    [0.058, 0],
    [0.06, 0.012],
    [0.05, 0.03],
    [0.052, 0.045],
    [0.085, 0.42],
    [0.095, 0.5],
    [0.095, 0.56],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(points, 28);
}

export function shadeGeometry(): BufferGeometry {
  const points = [
    [0.03, 0.17],
    [0.052, 0.168],
    [0.058, 0.13],
    [0.09, 0.105],
    [0.172, 0.012],
    [0.178, 0],
    [0.172, 0.002],
    [0.088, 0.095],
    [0.03, 0.12],
  ].map(([x, y]) => new Vector2(x, y));
  return new LatheGeometry(points, 48);
}
