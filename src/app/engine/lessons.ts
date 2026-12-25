import { Ball, Shot, createBall } from './physics';

export type Lesson = 'stop' | 'follow' | 'draw' | 'left' | 'right';

interface Setup {
  cue: [number, number];
  object?: [number, number];
  shot: Shot;
}

/** Five short shots that show one kind of spin each. None of them pots the cue ball. */
const SETUPS: Record<Lesson, Setup> = {
  stop: { cue: [0.328, -0.244], object: [0.663, 0.068], shot: { angle: 0.75, power: 0.4, spin: { x: 0, y: -0.35 } } },
  follow: { cue: [0.125, -0.146], object: [0.566, 0.195], shot: { angle: 0.67, power: 0.3, spin: { x: 0, y: 0.95 } } },
  draw: { cue: [0.304, 0.034], object: [0.694, 0.273], shot: { angle: 0.55, power: 0.4, spin: { x: 0, y: -1 } } },
  left: { cue: [0.35, 0.36], shot: { angle: -Math.PI / 2, power: 0.42, spin: { x: -0.95, y: 0 } } },
  right: { cue: [0.35, 0.36], shot: { angle: -Math.PI / 2, power: 0.42, spin: { x: 0.95, y: 0 } } },
};

export function lessonSetup(lesson: Lesson): { balls: Ball[]; shot: Shot } {
  const { cue, object, shot } = SETUPS[lesson];
  const balls = [createBall(0, ...cue)];
  if (object) balls.push(createBall(3, ...object));
  return { balls, shot };
}
