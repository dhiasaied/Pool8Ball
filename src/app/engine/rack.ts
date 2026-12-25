import { BALL_DIAMETER as D, FOOT_X, HEAD_X } from './constants';
import { Vec } from './geometry';
import { Ball, createBall } from './physics';

export type GameMode = 'eight' | 'nine' | 'speed' | 'practice';

/** Small seeded generator (mulberry32), so a rack can be repeated in tests. */
export function seeded(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffle<T>(items: T[], random: () => number): T[] {
  const list = [...items];
  for (let i = list.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [list[i], list[j]] = [list[j], list[i]];
  }
  return list;
}

/** Row and column of every rack place, apex first. */
export function rackSpots(rows: number[]): Vec[] {
  const pitch = D + 0.0003;
  return rows.flatMap((count, row) =>
    Array.from({ length: count }, (_, i) => ({
      x: FOOT_X + row * pitch * Math.sin(Math.PI / 3),
      z: (i - (count - 1) / 2) * pitch,
    })),
  );
}

function eightOrder(random: () => number): number[] {
  const solids = shuffle([1, 2, 3, 4, 5, 6, 7], random);
  const stripes = shuffle([9, 10, 11, 12, 13, 14, 15], random);
  // One solid and one stripe sit in the back corners and the 8 sits in the middle.
  const cornerA = solids.pop()!;
  const cornerB = stripes.pop()!;
  const rest = shuffle([...solids, ...stripes], random);
  const order: number[] = [];
  for (let i = 0; i < 15; i++) {
    if (i === 4) order.push(8);
    else if (i === 10) order.push(cornerA);
    else if (i === 14) order.push(cornerB);
    else order.push(rest.pop()!);
  }
  return order;
}

function nineOrder(random: () => number): number[] {
  const rest = shuffle([2, 3, 4, 5, 6, 7, 8], random);
  return Array.from({ length: 9 }, (_, i) => (i === 0 ? 1 : i === 4 ? 9 : rest.pop()!));
}

export function rack(mode: GameMode, seed = Date.now()): Ball[] {
  const random = seeded(seed);
  const nine = mode === 'nine';
  const spots = rackSpots(nine ? [1, 2, 3, 2, 1] : [1, 2, 3, 4, 5]);
  const order = nine ? nineOrder(random) : eightOrder(random);
  const jitter = () => (random() - 0.5) * 0.00024;
  const balls = spots.map((spot, i) => createBall(order[i], spot.x + jitter(), spot.z + jitter()));
  return [createBall(0, HEAD_X, 0), ...balls].sort((a, b) => a.id - b.id);
}
