import { describe, expect, it } from 'vitest';
import { MatchState, ShotReport, judge, legalTargets } from '../src/app/engine/rules';
import { rack } from '../src/app/engine/rack';

const all = Array.from({ length: 15 }, (_, i) => i + 1);
const eight = (over: Partial<MatchState> = {}): MatchState => ({ mode: 'eight', turn: 0, broken: true, groups: [null, null], ...over });
const shot = (over: Partial<ShotReport> = {}): ShotReport => ({ firstHit: 1, potted: [], scratch: false, railAfterContact: true, railed: 5, ...over });

describe('eight-ball', () => {
  it('racks the 8 in the middle with mixed back corners', () => {
    for (let seed = 0; seed < 20; seed++) {
      const balls = rack('eight', seed).filter((b) => b.id);
      expect(balls).toHaveLength(15);
      const back = balls.filter((b) => b.x > 0.82).sort((a, b) => a.z - b.z);
      expect(back[0].id < 8).not.toBe(back.at(-1)!.id < 8);
      expect(Math.abs(balls.find((b) => b.id === 8)!.z)).toBeLessThan(0.001);
    }
  });
  it('gives groups on the first legal pot after the break', () => {
    const v = judge(eight(), shot({ firstHit: 10, potted: [10] }), all);
    expect(v.groups).toEqual(['stripes', 'solids']);
    expect(v.keepTurn).toBe(true);
  });
  it('leaves the table open after a pot on the break', () => {
    expect(judge(eight({ broken: false }), shot({ potted: [3] }), all).groups).toEqual([null, null]);
  });
  it('calls the common fouls', () => {
    const mine = eight({ groups: ['solids', 'stripes'] });
    expect(judge(mine, shot({ firstHit: 9 }), all).foul).toMatch(/Wrong ball/);
    expect(judge(mine, shot({ firstHit: null }), all).foul).toBe('No ball hit');
    expect(judge(mine, shot({ scratch: true }), all).foul).toBe('Cue ball potted');
    expect(judge(mine, shot({ railAfterContact: false }), all).foul).toMatch(/cushion/);
    expect(judge(eight({ broken: false }), shot({ railed: 2 }), all).foul).toMatch(/Weak break/);
  });
  it('wins and loses on the 8', () => {
    const mine = eight({ groups: ['solids', 'stripes'] });
    expect(judge(mine, shot({ firstHit: 8, potted: [8] }), [8, 9]).winner).toBe(0);
    expect(judge(mine, shot({ firstHit: 8, potted: [8], scratch: true }), [8, 9]).winner).toBe(1);
    expect(judge(mine, shot({ firstHit: 1, potted: [8] }), [1, 8]).winner).toBe(1);
    expect(judge(mine, shot({ firstHit: 1, potted: [1, 8] }), [1, 8]).winner).toBe(1);
  });
  it('puts the 8 back when it falls on the break', () => {
    const v = judge(eight({ broken: false }), shot({ potted: [8] }), all);
    expect(v.respot).toEqual([8]);
    expect(v.winner).toBeNull();
  });
  it('only allows the 8 once a group is cleared', () => {
    expect(legalTargets(eight({ groups: ['solids', 'stripes'] }), [8, 9, 10])).toEqual([8]);
    expect(legalTargets(eight(), [1, 8, 9])).toEqual([1, 9]);
  });
});

describe('nine-ball', () => {
  const nine: MatchState = { mode: 'nine', turn: 1, broken: true, groups: [null, null] };
  it('asks for the lowest ball first', () => {
    expect(legalTargets(nine, [4, 2, 9])).toEqual([2]);
    expect(judge(nine, shot({ firstHit: 4 }), [2, 4, 9]).foul).toMatch(/The 2/);
  });
  it('is won by any legal 9, and a foul brings it back', () => {
    expect(judge(nine, shot({ firstHit: 2, potted: [9] }), [2, 9]).winner).toBe(1);
    expect(judge(nine, shot({ firstHit: 2, potted: [9], scratch: true }), [2, 9]).respot).toEqual([9]);
  });
});

it('speed run ends when the table is clear', () => {
  const run: MatchState = { mode: 'speed', turn: 0, broken: true, groups: [null, null] };
  expect(judge(run, shot({ potted: [4] }), [4]).winner).toBe(0);
  expect(judge(run, shot({ potted: [4], scratch: true }), [4]).winner).toBeNull();
});
