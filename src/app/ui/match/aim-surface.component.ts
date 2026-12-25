import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from '@angular/core';
import { traceAim } from '../../engine/aim';
import { BALL_RADIUS } from '../../engine/constants';
import { GameService } from '../../services/game.service';
import { StageService } from '../../services/stage.service';
import { TableService } from '../../services/table.service';

type Drag = { kind: 'aim' | 'ball' | 'look'; x: number; y: number; moved: number; bearing: number };

/** Full-screen input layer: aim, place the cue ball, look around, zoom, and shoot from the keyboard. */
@Component({
  selector: 'app-aim-surface',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
  host: {
    '(pointerdown)': 'down($event)',
    '(pointermove)': 'move($event)',
    '(pointerup)': 'up($event)',
    '(pointercancel)': 'up($event)',
    '(wheel)': 'wheel($event)',
    '(contextmenu)': '$event.preventDefault()',
    '[class.grab]': 'overBall()',
  },
  styles: `
    :host { position: absolute; inset: 0; touch-action: none; cursor: crosshair; }
    :host(.grab) { cursor: grab; }
  `,
})
export class AimSurfaceComponent {
  private readonly game = inject(GameService);
  private readonly stage = inject(StageService);
  private readonly table = inject(TableService);
  protected readonly overBall = signal(false);
  private drag: Drag | null = null;
  private readonly fingers = new Map<number, { x: number; y: number }>();
  private pinch = 0;
  private charge = 0;

  constructor() {
    const press = (event: KeyboardEvent) => this.key(event);
    const release = (event: KeyboardEvent) => this.release(event);
    addEventListener('keydown', press);
    addEventListener('keyup', release);
    inject(DestroyRef).onDestroy(() => {
      cancelAnimationFrame(this.charge);
      removeEventListener('keydown', press);
      removeEventListener('keyup', release);
    });
  }

  protected down(event: PointerEvent): void {
    (event.target as HTMLElement).setPointerCapture(event.pointerId);
    this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.fingers.size === 2) {
      this.pinch = this.spread();
      this.drag = null;
      return;
    }
    const look = event.button === 2 || !this.game.canAim();
    const kind = look ? 'look' : this.game.ballInHand() && this.nearCue(event) ? 'ball' : 'aim';
    if (kind === 'aim') this.game.holdAim();
    this.drag = { kind, x: event.clientX, y: event.clientY, moved: 0, bearing: this.bearing(event) };
  }

  protected move(event: PointerEvent): void {
    if (!this.drag && !this.fingers.size) {
      this.overBall.set(this.game.canAim() && this.game.ballInHand() && this.nearCue(event));
      return;
    }
    if (this.fingers.has(event.pointerId)) this.fingers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.fingers.size === 2) {
      const now = this.spread();
      this.zoom(now / (this.pinch || now));
      this.pinch = now;
      return;
    }
    const drag = this.drag;
    if (!drag) return;
    const dx = event.clientX - drag.x;
    const dy = event.clientY - drag.y;
    drag.x = event.clientX;
    drag.y = event.clientY;
    drag.moved += Math.abs(dx) + Math.abs(dy);
    if (drag.kind === 'ball') {
      const spot = this.stage.pick(event.clientX, event.clientY);
      if (spot) this.game.place(spot);
      return;
    }
    if (drag.kind === 'look') {
      this.stage.look += dx * 0.005;
      this.raise(dy);
      return;
    }
    if (drag.moved < 5) return;
    const fine = event.shiftKey ? 0.15 : 1;
    if (this.stage.view() === 'cue') {
      this.game.aimAt(this.table.cue.angle + dx * 0.0022 * fine);
      this.raise(dy);
      return;
    }
    const bearing = this.bearing(event);
    const turn = Math.atan2(Math.sin(bearing - drag.bearing), Math.cos(bearing - drag.bearing));
    drag.bearing = bearing;
    this.game.aimAt(this.table.cue.angle + turn * fine);
  }

  protected up(event: PointerEvent): void {
    this.fingers.delete(event.pointerId);
    const drag = this.drag;
    this.drag = null;
    if (drag?.kind === 'aim' && drag.moved < 5 && event.type === 'pointerup') this.tap(event);
  }

  protected wheel(event: WheelEvent): void {
    event.preventDefault();
    this.zoom(Math.exp(-event.deltaY * 0.001));
  }

  /** A tap points the cue at that place, or at the middle of a ball that was tapped. */
  private tap(event: PointerEvent): void {
    const cue = this.table.sim.ball(0);
    let spot = this.stage.pick(event.clientX, event.clientY);
    if (!cue || !spot) return;
    const near = this.table.sim.balls
      .filter((ball) => ball.id && ball.state === 'still')
      .map((ball) => ({ ball, gap: Math.hypot(ball.x - spot!.x, ball.z - spot!.z) }))
      .sort((a, b) => a.gap - b.gap)[0];
    if (near && near.gap < BALL_RADIUS * 1.5) spot = near.ball;
    this.game.aimAt(Math.atan2(spot.z - cue.z, spot.x - cue.x));
  }

  private bearing(event: PointerEvent): number {
    const cue = this.table.sim.ball(0);
    const spot = this.stage.pick(event.clientX, event.clientY);
    return cue && spot ? Math.atan2(spot.z - cue.z, spot.x - cue.x) : 0;
  }

  private nearCue(event: PointerEvent): boolean {
    const cue = this.table.sim.ball(0);
    if (!cue) return false;
    const p = this.stage.project(cue.x, cue.z);
    const edge = this.stage.project(cue.x, cue.z + BALL_RADIUS);
    const size = Math.max(event.pointerType === 'mouse' ? 14 : 26, Math.hypot(edge.x - p.x, edge.y - p.y) * 1.3);
    return Math.hypot(event.clientX - p.x, event.clientY - p.y) < size;
  }

  private spread(): number {
    const [a, b] = [...this.fingers.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  }

  private zoom(factor: number): void {
    this.stage.zoom = Math.max(this.stage.view() === 'cue' ? 0.6 : 1, Math.min(2.4, this.stage.zoom * factor));
  }

  private raise(dy: number): void {
    this.stage.height = Math.max(-0.15, Math.min(1, this.stage.height + dy * 0.003));
  }

  private key(event: KeyboardEvent): void {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    if ((event.target as HTMLElement).closest?.('[role="slider"], dialog')) return;
    const turn = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (turn && this.game.canAim()) {
      event.preventDefault();
      this.game.holdAim();
      this.game.aimAt(this.table.cue.angle + turn * (event.shiftKey ? 0.0008 : 0.008));
    } else if (event.key === '1' || event.key === '2' || event.key === '3') {
      this.stage.view.set((['overhead', 'cue', 'broadcast'] as const)[Number(event.key) - 1]);
    } else if (event.key.toLowerCase() === 'g') {
      this.aimAtNext();
    } else if (event.code === 'Space' && !(event.target as HTMLElement).closest?.('button')) {
      event.preventDefault();
      if (!event.repeat && this.game.canAim()) this.hold();
    }
  }

  /** Cycles the aim through the balls that may be hit first and are in plain sight. */
  private aimAtNext(): void {
    const cue = this.table.sim.ball(0);
    if (!cue || !this.game.canAim()) return;
    const now = this.table.cue.angle;
    const options = this.game
      .targets()
      .map((id) => ({ id, ball: this.table.sim.ball(id)! }))
      .map(({ id, ball }) => ({ id, angle: Math.atan2(ball.z - cue.z, ball.x - cue.x) }))
      .filter(({ id, angle }) => traceAim(this.table.sim.balls, angle)?.target === id)
      .map(({ angle }) => ({ angle, gap: (((angle - now) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2) }))
      .filter(({ gap }) => gap > 0.002 && gap < Math.PI * 2 - 0.002)
      .sort((a, b) => a.gap - b.gap);
    if (options[0]) {
      this.game.holdAim();
      this.game.aimAt(options[0].angle);
    }
  }

  private hold(): void {
    const start = performance.now();
    cancelAnimationFrame(this.charge);
    const grow = (now: number) => {
      if (!this.game.canAim()) return;
      const t = ((now - start) / 1500) % 2;
      this.game.setPower(t > 1 ? 2 - t : t);
      this.charge = requestAnimationFrame(grow);
    };
    this.charge = requestAnimationFrame(grow);
  }

  private release(event: KeyboardEvent): void {
    if (event.code !== 'Space' || !this.charge) return;
    cancelAnimationFrame(this.charge);
    this.charge = 0;
    this.game.shoot(this.game.power());
  }
}
