import { FOOT_X } from '../src/app/engine/constants';
import { freeSpot } from '../src/app/engine/aim';
import { Simulation } from '../src/app/engine/physics';
import { GameMode, rack } from '../src/app/engine/rack';
import { RobotLevel, planShot } from '../src/app/engine/robot';
import { MatchState, judge, other, readShot } from '../src/app/engine/rules';

/** Plays a whole match with the real rules and returns the winner. */
export function play(mode: GameMode, levels: [RobotLevel, RobotLevel], seed: number) {
  const sim = new Simulation();
  sim.set(rack(mode, seed));
  let state: MatchState = { mode, turn: (seed % 2) as 0 | 1, broken: false, groups: [null, null] };
  let hand = true;
  for (let turns = 1; turns < 160; turns++) {
    const plan = planShot({ balls: sim.balls.map((b) => ({ ...b })), state, level: levels[state.turn], ballInHand: hand, seed: seed * 1000 + turns });
    const cue = sim.ball(0)!;
    if (plan.place) Object.assign(cue, plan.place, { y: 0, state: 'still', pocket: -1 });
    const before = sim.balls.filter((b) => b.id && b.state !== 'gone').map((b) => b.id);
    sim.animateFalls = false;
    sim.strike(plan.shot);
    sim.settle();
    const verdict = judge(state, readShot(sim.events), before);
    if (verdict.winner !== null) return { winner: verdict.winner, turns };
    for (const id of verdict.respot) Object.assign(sim.ball(id)!, freeSpot(sim.balls, { x: FOOT_X, z: 0 }, id), { y: 0, state: 'still' });
    hand = !!verdict.foul;
    state = { ...state, broken: true, groups: verdict.groups, turn: verdict.keepTurn ? state.turn : other(state.turn) };
  }
  return { winner: null, turns: 160 };
}
