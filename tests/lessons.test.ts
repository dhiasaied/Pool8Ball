import { expect, it } from 'vitest';
import { Lesson, lessonSetup } from '../src/app/engine/lessons';
import { Simulation } from '../src/app/engine/physics';

function play(lesson: Lesson) {
  const { balls, shot } = lessonSetup(lesson);
  const sim = new Simulation();
  sim.animateFalls = false;
  sim.set(balls);
  sim.strike(shot);
  let contact: { x: number; z: number } | null = null;
  while (sim.moving) {
    sim.step(0.001);
    if (!contact && sim.events.some((event) => event.type === 'ball')) contact = { x: sim.ball(0)!.x, z: sim.ball(0)!.z };
  }
  const cue = sim.ball(0)!;
  const along = contact ? (cue.x - contact.x) * Math.cos(shot.angle) + (cue.z - contact.z) * Math.sin(shot.angle) : 0;
  return { cue, along, object: sim.ball(3) };
}

it.each<Lesson>(['stop', 'follow', 'draw'])('%s pots the object ball and keeps the cue ball', (lesson) => {
  const { cue, object } = play(lesson);
  expect(object!.state).toBe('gone');
  expect(cue.state).toBe('still');
});

it('each contact point moves the cue ball as the page says', () => {
  expect(Math.abs(play('stop').along)).toBeLessThan(0.03);
  expect(play('follow').along).toBeGreaterThan(0.4);
  expect(play('draw').along).toBeLessThan(-0.4);
  expect(play('left').cue.x).toBeLessThan(0);
  expect(play('right').cue.x).toBeGreaterThan(0.7);
});
