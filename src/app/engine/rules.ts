import { TableEvent } from './physics';
import { GameMode } from './rack';

export type Seat = 0 | 1;
export type Group = 'solids' | 'stripes';

export interface MatchState {
  mode: GameMode;
  turn: Seat;
  /** False until the first legal break has been played. */
  broken: boolean;
  groups: [Group | null, Group | null];
}

export interface ShotReport {
  firstHit: number | null;
  potted: number[];
  scratch: boolean;
  /** A ball reached a cushion, or a pocket, after the first contact. */
  railAfterContact: boolean;
  /** Number of different object balls that reached a cushion. */
  railed: number;
}

export interface Verdict {
  foul: string | null;
  keepTurn: boolean;
  /** Balls that go back on the foot spot. */
  respot: number[];
  groups: [Group | null, Group | null];
  winner: Seat | null;
  note: string;
}

export const groupOf = (id: number): Group | null => (id >= 1 && id <= 7 ? 'solids' : id >= 9 && id <= 15 ? 'stripes' : null);
export const other = (seat: Seat): Seat => (seat === 0 ? 1 : 0);

export function readShot(events: readonly TableEvent[]): ShotReport {
  const report: ShotReport = { firstHit: null, potted: [], scratch: false, railAfterContact: false, railed: 0 };
  const railed = new Set<number>();
  for (const event of events) {
    if (event.type === 'ball') {
      if (report.firstHit === null && (event.a === 0 || event.b === 0)) report.firstHit = event.a === 0 ? event.b : event.a;
    } else if (event.type === 'cushion') {
      if (report.firstHit !== null) report.railAfterContact = true;
      if (event.ball !== 0) railed.add(event.ball);
    } else {
      if (report.firstHit !== null) report.railAfterContact = true;
      if (event.ball === 0) report.scratch = true;
      else report.potted.push(event.ball);
    }
  }
  report.railed = railed.size;
  return report;
}

/** Balls the player at the table may hit first. `onTable` lists object balls before the shot. */
export function legalTargets(state: MatchState, onTable: readonly number[]): number[] {
  if (state.mode === 'nine') return onTable.length ? [Math.min(...onTable)] : [];
  if (state.mode !== 'eight') return [...onTable];
  const group = state.groups[state.turn];
  if (!group) return state.broken ? onTable.filter((id) => id !== 8) : [...onTable];
  const own = onTable.filter((id) => groupOf(id) === group);
  return own.length ? own : onTable.filter((id) => id === 8);
}

function basicFoul(state: MatchState, shot: ShotReport, onTable: readonly number[]): string | null {
  if (shot.scratch) return 'Cue ball potted';
  if (shot.firstHit === null) return 'No ball hit';
  if (state.mode === 'practice' || state.mode === 'speed') return null;
  const targets = legalTargets(state, onTable);
  if (!targets.includes(shot.firstHit)) {
    return state.mode === 'nine' ? `The ${targets[0]} had to be hit first` : `Wrong ball first: the ${shot.firstHit}`;
  }
  if (!state.broken) {
    if (!shot.potted.length && shot.railed < 4) return 'Weak break: four balls must reach a cushion';
  } else if (!shot.railAfterContact) {
    return 'No cushion after contact';
  }
  return null;
}

export function judge(state: MatchState, shot: ShotReport, onTable: readonly number[]): Verdict {
  const foul = basicFoul(state, shot, onTable);
  const base: Verdict = { foul, keepTurn: false, respot: [], groups: [...state.groups], winner: null, note: '' };
  const left = onTable.filter((id) => !shot.potted.includes(id));

  if (state.mode === 'practice' || state.mode === 'speed') {
    return { ...base, keepTurn: true, winner: state.mode === 'speed' && !left.length && !foul ? state.turn : null };
  }

  if (state.mode === 'nine') {
    if (shot.potted.includes(9)) {
      if (foul) return { ...base, respot: [9], note: 'The 9 goes back on its spot' };
      return { ...base, winner: state.turn, note: state.broken ? 'The 9 is down' : 'The 9 on the break' };
    }
    return { ...base, keepTurn: !foul && shot.potted.length > 0 };
  }

  if (shot.potted.includes(8)) {
    if (!state.broken) return { ...base, respot: [8], keepTurn: !foul, note: 'The 8 goes back on its spot' };
    const group = state.groups[state.turn];
    const cleared = group !== null && !onTable.some((id) => groupOf(id) === group);
    if (cleared && !foul) return { ...base, winner: state.turn, note: 'The 8 is down' };
    return { ...base, winner: other(state.turn), note: foul ? 'Foul on the 8' : 'The 8 went down too early' };
  }

  if (foul) return base;
  if (!state.broken) return { ...base, keepTurn: shot.potted.length > 0, note: shot.potted.length ? 'Open table' : '' };

  const own = state.groups[state.turn];
  if (!own) {
    const first = shot.potted.map(groupOf).find((group) => group !== null);
    if (!first) return base;
    const rest: Group = first === 'solids' ? 'stripes' : 'solids';
    const groups: Verdict['groups'] = state.turn === 0 ? [first, rest] : [rest, first];
    return { ...base, groups, keepTurn: true, note: first === 'solids' ? 'Solids' : 'Stripes' };
  }
  return { ...base, keepTurn: shot.potted.some((id) => groupOf(id) === own) };
}
