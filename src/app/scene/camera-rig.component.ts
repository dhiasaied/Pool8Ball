import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { beforeRender, injectStore } from 'angular-three';
import { PerspectiveCamera, Plane, Raycaster, Vector2, Vector3 } from 'three';
import { HALF_LENGTH as L, HALF_WIDTH as W } from '../engine/constants';
import { SettingsService } from '../services/settings.service';
import { StageService } from '../services/stage.service';
import { TableService } from '../services/table.service';
import { RIM } from './factories/table-geometry';
import { ORBIT_Y } from './orbit.component';

interface Pose {
  at: Vector3;
  to: Vector3;
  up: Vector3;
  fov: number;
  /** Moves the picture sideways and down, as a share of the screen. */
  shift: Vector2;
}

const pose = (at: number[], to: number[], fov: number, shift = [0, 0]): Pose => ({
  at: new Vector3(...at),
  to: new Vector3(...to),
  up: new Vector3(0, 1, 0),
  fov,
  shift: new Vector2(...shift),
});

/** One pose per section of the page: hall, universe, games, spin lesson, table studio, last call. */
const WIDE = [
  pose([0, 0.86, 3.4], [0, 0.22, 0], 34, [0, 0.16]),
  pose([0, ORBIT_Y + 0.7, 7.9], [0, ORBIT_Y, 0], 34, [0.19, 0]),
  pose([-0.7, 1.2, 1.75], [0.55, -0.05, 0.02], 34, [0.2, 0.02]),
  pose([0, 3.7, 2.3], [0, -0.05, 0.02], 34, [0.2, 0.01]),
  pose([2.35, 0.95, 2.3], [0.1, -0.22, 0], 34, [-0.2, 0]),
  pose([-2.15, 0.42, 0.55], [-0.2, -0.02, 0], 34, [0, 0.16]),
];
const TALL = [
  pose([1.9, 1.15, 3.5], [0.1, 0.12, 0], 40, [0, 0.2]),
  pose([0, ORBIT_Y + 0.9, 14], [0, ORBIT_Y, 0], 38, [0, -0.2]),
  pose([-0.95, 1.2, 1.5], [0.6, -0.05, 0], 42, [0, -0.25]),
  pose([-4, 4.3, 0], [0.05, -0.05, 0], 42, [0, -0.25]),
  pose([3, 1.7, 3.3], [0, -0.2, 0], 42, [0, -0.26]),
  pose([-2.6, 0.95, 0.9], [0, -0.05, 0], 42, [0, 0.2]),
];

/** Owns the camera: follows the page on the landing screen and the shot during a match. */
@Component({
  selector: 'app-camera-rig',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: '',
})
export class CameraRigComponent {
  private readonly stage = inject(StageService);
  private readonly table = inject(TableService);
  private readonly calm = inject(SettingsService).calm;
  private readonly store = injectStore();
  private readonly now = pose([0, 0.5, 5.4], [0, 0.4, 0], 34, [0, 0.13]);
  private readonly goal = pose([0, 0, 0], [0, 0, 0], 34);
  private readonly pointer = new Vector2();
  private readonly ray = new Raycaster();
  private readonly cloth = new Plane(new Vector3(0, 1, 0), 0);
  private readonly spot = new Vector3();
  private readonly drift = new Vector2();

  constructor() {
    this.stage.pick = (x, y) => this.pick(x, y);
    this.stage.project = (x, z) => this.project(x, z);
    const move = (event: PointerEvent) =>
      this.drift.set(event.clientX / innerWidth - 0.5, event.clientY / innerHeight - 0.5);
    if (!this.calm) addEventListener('pointermove', move, { passive: true });
    beforeRender(({ camera, size, delta, clock }) => {
      const playing = this.stage.playing();
      if (playing) this.follow(size.width, size.height);
      else this.tour(size.width / size.height, clock.elapsedTime);
      const rate = this.calm ? 1 : 1 - Math.exp(-Math.min(delta, 0.1) * (playing && !this.stage.watching ? 5.5 : 3.4));
      const { now, goal } = this;
      now.at.lerp(goal.at, rate);
      now.to.lerp(goal.to, rate);
      now.up.lerp(goal.up, rate).normalize();
      now.fov += (goal.fov - now.fov) * rate;
      now.shift.lerp(goal.shift, rate);

      const lens = camera as PerspectiveCamera;
      lens.position.copy(now.at);
      lens.up.copy(now.up);
      lens.lookAt(now.to);
      lens.near = 0.03;
      lens.far = 60;
      lens.aspect = size.width / size.height;
      lens.fov = now.fov;
      lens.setViewOffset(size.width, size.height, -now.shift.x * size.width, -now.shift.y * size.height, size.width, size.height);
      lens.updateMatrixWorld();
    }, { priority: -3 });
  }

  private tour(aspect: number, time: number): void {
    const wide = Math.max(0, Math.min(1, (aspect - 0.8) / 0.45));
    const last = WIDE.length - 1;
    const p = Math.max(0, Math.min(last, this.stage.progress));
    const i = Math.min(last - 1, Math.floor(p));
    const t = p - i;
    const k = t * t * (3 - 2 * t);
    const mix = (list: Pose[], out: Pose, weight: number) => {
      out.at.addScaledVector(list[i].at, (1 - k) * weight).addScaledVector(list[i + 1].at, k * weight);
      out.to.addScaledVector(list[i].to, (1 - k) * weight).addScaledVector(list[i + 1].to, k * weight);
      out.shift.addScaledVector(list[i].shift, (1 - k) * weight).addScaledVector(list[i + 1].shift, k * weight);
      out.fov += (list[i].fov * (1 - k) + list[i + 1].fov * k) * weight;
    };
    const goal = this.goal;
    goal.at.set(0, 0, 0);
    goal.to.set(0, 0, 0);
    goal.shift.set(0, 0);
    goal.up.set(0, 1, 0);
    goal.fov = 0;
    mix(WIDE, goal, wide);
    mix(TALL, goal, 1 - wide);
    if (this.calm) return;
    goal.at.x += this.drift.x * 0.35 + Math.sin(time * 0.22) * 0.05;
    goal.at.y -= this.drift.y * 0.16;
  }

  private follow(width: number, height: number): void {
    const { stage, goal } = this;
    const view = stage.view();
    const { insets } = stage;
    const freeW = Math.max(120, width - insets.left - insets.right);
    const freeH = Math.max(120, height - insets.top - insets.bottom);
    const tall = freeH > freeW * 1.05;
    goal.shift.set((insets.left - insets.right) / 2 / width, (insets.top - insets.bottom) / 2 / height);
    goal.up.set(0, 1, 0);

    const fit = (across: number, down: number, fov: number) => {
      const half = Math.tan((fov * Math.PI) / 360);
      return Math.max(down / ((half * freeH) / height), across / ((half * width) / height / (width / freeW)));
    };

    if (view === 'overhead') {
      goal.fov = 26;
      const reach = fit(tall ? W + RIM + 0.03 : L + RIM + 0.03, tall ? L + RIM + 0.03 : W + RIM + 0.03, goal.fov);
      goal.at.set(0, reach / stage.zoom, 0);
      goal.to.set(0, 0, 0);
      if (stage.zoom > 1.01) {
        const cue = this.table.sim.ball(0);
        const pan = Math.min(1, (stage.zoom - 1) * 1.4);
        if (cue && cue.state !== 'gone' && !stage.watching) this.spot.set(cue.x * 0.7 * pan, 0, cue.z * 0.7 * pan);
        goal.at.x = goal.to.x = this.spot.x;
        goal.at.z = goal.to.z = this.spot.z;
      }
      if (tall) goal.up.set(1, 0, 0);
      else goal.up.set(0, 0, -1);
      return;
    }

    if (view === 'broadcast') {
      goal.fov = 32;
      // A tall screen looks down the length of the table, a wide one across it.
      const look = stage.look + (tall ? Math.PI / 2 : 0);
      const reach = (tall ? fit(W + 0.3, L * 0.8, goal.fov) : fit(L + 0.05, W + 0.02, goal.fov) * 1.06) / stage.zoom;
      const rise = (tall ? 0.72 : 0.62) + stage.height * 0.5;
      goal.at.set(Math.cos(look) * Math.cos(rise) * reach, Math.sin(rise) * reach, Math.sin(look) * Math.cos(rise) * reach);
      goal.to.set(Math.cos(look) * 0.16, -0.04, Math.sin(look) * 0.16);
      return;
    }

    const cue = this.table.sim.ball(0);
    if (!cue) return;
    if (stage.watching) {
      // Step back from where the shot was played and keep the whole table in sight.
      const angle = this.table.cue.angle;
      goal.at.set(this.spot.x - Math.cos(angle) * 1.05, 1.25, this.spot.z - Math.sin(angle) * 1.05);
      goal.to.set(Math.cos(angle) * 0.25, -0.05, Math.sin(angle) * 0.15);
      goal.fov = tall ? 58 : 44;
      return;
    }
    const angle = this.table.cue.angle;
    const back = (tall ? 1.05 : 0.88) / stage.zoom;
    this.spot.set(cue.x, 0, cue.z);
    goal.at.set(cue.x - Math.cos(angle) * back, 0.36 + stage.height * 0.6, cue.z - Math.sin(angle) * back);
    goal.to.set(cue.x + Math.cos(angle) * 0.55, -0.02, cue.z + Math.sin(angle) * 0.55);
    goal.fov = tall ? 52 : 40;
  }

  private pick(x: number, y: number): { x: number; z: number } | null {
    const { size, camera } = this.store.snapshot;
    this.pointer.set((x / size.width) * 2 - 1, -(y / size.height) * 2 + 1);
    this.ray.setFromCamera(this.pointer, camera);
    const hit = this.ray.ray.intersectPlane(this.cloth, new Vector3());
    return hit ? { x: hit.x, z: hit.z } : null;
  }

  private project(x: number, z: number): { x: number; y: number } {
    const { size, camera } = this.store.snapshot;
    const p = new Vector3(x, 0, z).project(camera);
    return { x: ((p.x + 1) / 2) * size.width, y: ((1 - p.y) / 2) * size.height };
  }
}
