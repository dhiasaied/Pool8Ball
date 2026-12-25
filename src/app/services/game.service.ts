import { Injectable, computed, inject, signal } from '@angular/core';
import gsap from 'gsap';
import { canPlace, freeSpot } from '../engine/aim';
import { FOOT_X, HEAD_X } from '../engine/constants';
import { Vec } from '../engine/geometry';
import { Ball, Shot } from '../engine/physics';
import { GameMode, rack } from '../engine/rack';
import { RobotLevel, RobotPlan, RobotRequest } from '../engine/robot';
import { Group, MatchState, Seat, Verdict, groupOf, judge, legalTargets, other, readShot } from '../engine/rules';
import { AudioService } from './audio.service';
import { DirectorService } from './director.service';
import { SettingsService } from './settings.service';
import { StageService } from './stage.service';
import { TableService } from './table.service';

export type Rival = 'robot' | 'friend';
export type Phase = 'setup' | 'aim' | 'thinking' | 'rolling' | 'over';

export interface MatchSetup {
  mode: GameMode;
  rival: Rival;
  level: RobotLevel;
}

export interface Player {
  name: string;
  robot: RobotLevel | null;
}

export interface Notice {
  title: string;
  detail: string;
  tone: 'good' | 'bad' | 'plain';
}

export const MODE_NAMES: Record<GameMode, string> = { eight: 'Eight-ball', nine: 'Nine-ball', speed: 'Speed run', practice: 'Practice' };
export const LEVEL_NAMES: Record<RobotLevel, string> = { rookie: 'Rookie', regular: 'Regular', shark: 'Shark' };
export const SHOT_CLOCK = 45;
const FOUL_PENALTY = 10;

/** Runs a match from the rack to the result. The interface only reads signals from here. */
@Injectable({ providedIn: 'root' })
export class GameService {
  private readonly table = inject(TableService);
  private readonly stage = inject(StageService);
  private readonly settings = inject(SettingsService);
  private readonly audio = inject(AudioService);
  private readonly director = inject(DirectorService);

  readonly setup = signal<MatchSetup>({ mode: 'eight', rival: 'robot', level: 'regular' });
  readonly phase = signal<Phase>('setup');
  readonly players = signal<[Player, Player]>([
    { name: 'You', robot: null },
    { name: 'Robot', robot: 'regular' },
  ]);
  readonly turn = signal<Seat>(0);
  readonly groups = signal<[Group | null, Group | null]>([null, null]);
  readonly broken = signal(false);
  readonly ballInHand = signal(false);
  /** Object balls still on the table. */
  readonly onTable = signal<number[]>([]);
  readonly clock = signal(SHOT_CLOCK);
  readonly elapsed = signal(0);
  readonly shots = signal(0);
  readonly fouls = signal(0);
  readonly notice = signal<Notice | null>(null);
  readonly winner = signal<Seat | null>(null);
  readonly result = signal('');
  readonly record = signal(false);
  readonly paused = signal(false);
  readonly power = signal(0);
  readonly spin = signal({ x: 0, y: 0 });
  readonly canUndo = signal(false);

  readonly solo = computed(() => this.setup().mode === 'speed' || this.setup().mode === 'practice');
  readonly robotTurn = computed(() => this.players()[this.turn()].robot !== null);
  readonly canAim = computed(() => this.stage.playing() && this.phase() === 'aim' && !this.paused());
  readonly targets = computed(() => legalTargets(this.state(), this.onTable()));

  private readonly state = computed<MatchState>(() => ({
    mode: this.setup().mode,
    turn: this.turn(),
    broken: this.broken(),
    groups: this.groups(),
  }));
  private worker?: Worker;
  private ticket = 0;
  private timer: ReturnType<typeof setInterval> | undefined;
  private noticeTimer: ReturnType<typeof setTimeout> | undefined;
  private lastTick = 0;
  private left = SHOT_CLOCK;
  private spent = 0;
  private snapshot: Ball[] | null = null;
  private aimTween: gsap.core.Tween | null = null;

  async start(setup: MatchSetup): Promise<void> {
    this.director.stop();
    const ticket = this.reset();
    this.setup.set(setup);
    const solo = setup.mode === 'speed' || setup.mode === 'practice';
    this.players.set(
      solo || setup.rival === 'robot'
        ? [{ name: 'You', robot: null }, { name: 'Robot', robot: solo ? null : setup.level }]
        : [{ name: 'Player 1', robot: null }, { name: 'Player 2', robot: null }],
    );
    this.stage.playing.set(true);
    this.table.audible = true;
    this.table.trail.on = false;
    this.audio.unlock();
    this.table.cue.angle = 0;
    await this.table.arrange(rack(setup.mode), this.settings.calm ? 0.05 : 1);
    if (ticket !== this.ticket) return;
    this.refresh();
    this.lastTick = performance.now();
    this.timer = setInterval(() => this.beat(), 200);
    const foe = this.players()[1].robot;
    this.say(MODE_NAMES[setup.mode], foe ? `Against the ${LEVEL_NAMES[foe].toLowerCase()} robot. You break.` : solo ? 'Clear the table your way.' : 'Player 1 breaks.', 'plain');
    this.beginTurn(true);
  }

  leave(): void {
    this.reset();
    this.stage.playing.set(false);
    this.table.audible = false;
    this.table.cue.show = 0;
  }

  /** Called by the power slider and the keyboard. */
  shoot(power: number): void {
    if (!this.canAim() || power < 0.02) return;
    this.audio.unlock();
    this.play({ angle: this.table.cue.angle, power, spin: this.spin() });
  }

  setPower(power: number): void {
    this.power.set(power);
    if (this.canAim()) {
      this.table.cue.pull = 0.03 + power * 0.29;
    }
  }

  setSpin(x: number, y: number): void {
    const reach = Math.max(1, Math.hypot(x, y));
    const spin = { x: x / reach, y: y / reach };
    this.spin.set(spin);
    this.table.cue.spin = spin;
  }

  aimAt(angle: number): void {
    if (this.canAim()) this.table.cue.angle = angle;
  }

  /** Moves the cue ball while the player has ball in hand. */
  place(spot: Vec): boolean {
    if (!this.canAim() || !this.ballInHand()) return false;
    if (!canPlace(this.table.sim.balls, spot, this.broken() ? Infinity : HEAD_X)) return false;
    this.table.put(0, spot);
    return true;
  }

  isLegalTarget(id: number): boolean {
    return this.targets().includes(id);
  }

  undo(): void {
    if (!this.snapshot || !this.canAim()) return;
    const balls = this.snapshot;
    this.snapshot = null;
    this.canUndo.set(false);
    this.phase.set('setup');
    const ticket = this.ticket;
    void this.table.arrange(balls, 0.5).then(() => {
      if (ticket !== this.ticket) return;
      this.refresh();
      this.beginTurn(false);
    });
  }

  private reset(): number {
    clearInterval(this.timer);
    clearTimeout(this.noticeTimer);
    this.aimTween?.kill();
    this.table.halt();
    this.table.cue.show = 0;
    this.phase.set('setup');
    this.turn.set(0);
    this.groups.set([null, null]);
    this.broken.set(false);
    this.ballInHand.set(false);
    this.notice.set(null);
    this.winner.set(null);
    this.record.set(false);
    this.paused.set(false);
    this.shots.set(0);
    this.fouls.set(0);
    this.elapsed.set(0);
    this.canUndo.set(false);
    this.power.set(0);
    this.snapshot = null;
    this.spent = 0;
    this.stage.watching = false;
    this.stage.zoom = 1;
    this.stage.height = 0;
    return ++this.ticket;
  }

  private refresh(): void {
    this.onTable.set(this.table.sim.balls.filter((ball) => ball.id && ball.state !== 'gone' && ball.state !== 'falling').map((ball) => ball.id));
  }

  private beginTurn(hand: boolean): void {
    this.stage.watching = false;
    this.ballInHand.set(hand);
    this.setSpin(0, 0);
    this.power.set(0);
    this.left = SHOT_CLOCK;
    this.clock.set(SHOT_CLOCK);
    const cue = this.table.sim.ball(0)!;
    if (hand && (cue.state === 'gone' || cue.state === 'falling')) {
      this.table.put(0, freeSpot(this.table.sim.balls, { x: HEAD_X, z: 0 }, 0));
    }
    gsap.to(this.table.cue, { show: 1, duration: 0.4, overwrite: 'auto' });
    if (this.robotTurn()) {
      this.phase.set('thinking');
      void this.think();
      return;
    }
    this.phase.set('aim');
    const ball = this.nearestTarget(cue);
    if (ball) this.swing(Math.atan2(ball.z - cue.z, ball.x - cue.x));
  }

  private nearestTarget(cue: Ball): Ball | undefined {
    const list = this.targets().map((id) => this.table.sim.ball(id)!);
    return list.sort((a, b) => Math.hypot(a.x - cue.x, a.z - cue.z) - Math.hypot(b.x - cue.x, b.z - cue.z))[0];
  }

  /** Turns the cue the short way round. */
  private swing(angle: number, duration = 0.5): gsap.core.Tween {
    const cue = this.table.cue;
    const gap = Math.atan2(Math.sin(angle - cue.angle), Math.cos(angle - cue.angle));
    this.aimTween?.kill();
    return (this.aimTween = gsap.to(cue, { angle: cue.angle + gap, duration: this.settings.calm ? 0.05 : duration, ease: 'power2.inOut' }));
  }

  /** A player who grabs the aim takes over from the automatic turn. */
  holdAim(): void {
    this.aimTween?.kill();
  }

  private async think(): Promise<void> {
    const ticket = this.ticket;
    const request: RobotRequest = {
      balls: this.table.sim.balls.map((ball) => ({ ...ball })),
      state: this.state(),
      level: this.players()[this.turn()].robot!,
      ballInHand: this.ballInHand(),
      seed: Math.floor(Math.random() * 1e9),
    };
    const [plan] = await Promise.all([this.ask(request), new Promise((done) => setTimeout(done, 700))]);
    await this.resumed();
    if (ticket !== this.ticket) return;
    if (plan.place) this.table.put(0, plan.place);
    await this.swing(plan.shot.angle, 0.9);
    await this.resumed();
    if (ticket !== this.ticket) return;
    this.play(plan.shot);
  }

  private resumed(): Promise<void> {
    return new Promise((resolve) => {
      const check = () => (this.paused() ? setTimeout(check, 120) : resolve());
      check();
    });
  }

  private ask(request: RobotRequest): Promise<RobotPlan> {
    this.worker ??= new Worker(new URL('../engine/robot.worker.ts', import.meta.url), { type: 'module' });
    const worker = this.worker;
    const id = Math.random();
    return new Promise((resolve) => {
      const listen = ({ data }: MessageEvent<{ id: number; plan: RobotPlan }>) => {
        if (data.id !== id) return;
        worker.removeEventListener('message', listen);
        resolve(data.plan);
      };
      worker.addEventListener('message', listen);
      worker.postMessage({ id, request });
    });
  }

  private play(shot: Shot): void {
    const ticket = this.ticket;
    this.aimTween?.kill();
    this.snapshot = this.table.sim.balls.map((ball) => ({ ...ball }));
    this.phase.set('rolling');
    this.shots.update((n) => n + 1);
    const before = this.onTable();
    this.table.strike(
      shot,
      () => {
        if (ticket === this.ticket) this.finish(before);
      },
      () => {
        this.stage.watching = true;
        this.power.set(0);
      },
    );
  }

  private finish(before: number[]): void {
    const report = readShot(this.table.sim.events);
    const verdict = judge(this.state(), report, before);
    for (const id of verdict.respot) this.table.put(id, freeSpot(this.table.sim.balls, { x: FOOT_X, z: 0 }, id));
    this.refresh();
    if (verdict.foul) this.fouls.update((n) => n + 1);
    this.groups.set(verdict.groups);

    if (this.setup().mode === 'speed' && verdict.foul) {
      this.spent += FOUL_PENALTY;
      this.elapsed.set(Math.floor(this.spent));
    }
    if (verdict.winner !== null) return this.end(verdict.winner, verdict.note);

    const wasBroken = this.broken();
    this.broken.set(true);
    if (this.setup().mode === 'practice') {
      this.canUndo.set(true);
      if (!this.onTable().length) {
        this.say('Table clear', 'Here is a fresh rack.', 'good');
        void this.rerack();
        return;
      }
    }
    // The last ball fell together with the cue ball: bring one back to finish on a clean shot.
    if (this.setup().mode === 'speed' && !this.onTable().length) {
      const id = report.potted.at(-1)!;
      this.table.put(id, freeSpot(this.table.sim.balls, { x: FOOT_X, z: 0 }, id));
      this.refresh();
    }
    if (!verdict.keepTurn) this.turn.update(other);
    this.announce(verdict, report.potted, wasBroken);
    this.beginTurn(!!verdict.foul && (report.scratch || !this.solo()));
  }

  private async rerack(): Promise<void> {
    const ticket = this.ticket;
    this.canUndo.set(false);
    this.broken.set(false);
    await this.table.arrange(rack('practice'), 1);
    if (ticket !== this.ticket) return;
    this.refresh();
    this.beginTurn(true);
  }

  private announce(verdict: Verdict, potted: number[], wasBroken: boolean): void {
    const next = this.players()[this.turn()];
    if (verdict.foul) {
      const detail =
        this.setup().mode === 'speed' ? `${FOUL_PENALTY} seconds added` : this.solo() ? 'Place the cue ball anywhere' : `${this.has(next)} ball in hand`;
      this.say(verdict.foul, detail, 'bad');
    } else if (verdict.note === 'Solids' || verdict.note === 'Stripes') {
      this.say(verdict.note, `${this.has(next)} the ${verdict.note.toLowerCase()}`, 'good');
    } else if (verdict.note) {
      this.say(verdict.note, verdict.keepTurn ? `${this.shoots(next)} again` : this.shoots(next), 'plain');
    } else if (potted.length > 1 && verdict.keepTurn) {
      this.say(`${potted.length} balls down`, wasBroken ? 'In one shot' : 'On the break', 'good');
    } else if (!verdict.keepTurn) {
      this.say(next.name === 'You' ? 'Your turn' : this.shoots(next), '', 'plain');
    }
  }

  private name = (player: Player) => (player.robot ? 'The robot' : player.name);
  private shoots = (player: Player) => `${this.name(player)} ${player.name === 'You' ? 'shoot' : 'shoots'}`;
  private has = (player: Player) => `${this.name(player)} ${player.name === 'You' ? 'have' : 'has'}`;

  private end(winner: Seat, note: string): void {
    clearInterval(this.timer);
    this.stage.watching = false;
    this.winner.set(winner);
    this.result.set(note);
    if (this.setup().mode === 'speed') {
      const best = this.settings.best();
      const time = Math.round(this.spent * 10) / 10;
      this.elapsed.set(time);
      if (best === null || time < best) {
        this.settings.best.set(time);
        this.record.set(true);
      }
    }
    this.phase.set('over');
    if (!this.players()[winner].robot) this.audio.win();
  }

  private say(title: string, detail: string, tone: Notice['tone']): void {
    clearTimeout(this.noticeTimer);
    this.notice.set({ title, detail, tone });
    this.noticeTimer = setTimeout(() => this.notice.set(null), 2600);
  }

  private beat(): void {
    const now = performance.now();
    const passed = Math.min(1, (now - this.lastTick) / 1000);
    this.lastTick = now;
    if (this.paused() || document.hidden) return;
    const phase = this.phase();
    if (this.setup().mode === 'speed') {
      if (this.shots() > 0 && phase !== 'setup') {
        this.spent += passed;
        this.elapsed.set(Math.floor(this.spent));
      }
      return;
    }
    if (this.solo() || phase !== 'aim') return;
    this.left -= passed;
    this.clock.set(Math.max(0, Math.ceil(this.left)));
    if (this.left > 0) return;
    this.fouls.update((n) => n + 1);
    this.turn.update(other);
    this.say('Out of time', `${this.has(this.players()[this.turn()])} ball in hand`, 'bad');
    this.beginTurn(true);
  }

  groupLeft(seat: Seat): number[] {
    const group = this.groups()[seat];
    return group ? this.onTable().filter((id) => groupOf(id) === group) : [];
  }
}
