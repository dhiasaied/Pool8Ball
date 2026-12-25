import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgtArgs, beforeRender } from 'angular-three';
import { Group, LatheGeometry, Material, Mesh, MeshPhysicalMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { BALL_RADIUS as R, HALF_LENGTH as L, HALF_WIDTH as W, MAX_TIP_OFFSET } from '../engine/constants';
import { TableService } from '../services/table.service';
import { MaterialsService } from './materials.service';

/** Cue parts from tip to butt: distance from the tip and radius. */
const PARTS: { points: [number, number][]; skin: 'tip' | 'ferrule' | 'shaft' | 'brass' | 'butt' | 'wrap' }[] = [
  { skin: 'tip', points: [[0, 0], [0.001, 0.0045], [0.008, 0.0062]] },
  { skin: 'ferrule', points: [[0.008, 0.0063], [0.03, 0.0065]] },
  { skin: 'shaft', points: [[0.03, 0.0065], [0.72, 0.0102]] },
  { skin: 'brass', points: [[0.72, 0.0107], [0.738, 0.0108]] },
  { skin: 'butt', points: [[0.738, 0.0106], [0.98, 0.0122]] },
  { skin: 'wrap', points: [[0.98, 0.0126], [1.24, 0.0139]] },
  { skin: 'butt', points: [[1.24, 0.0137], [1.43, 0.0148]] },
  { skin: 'brass', points: [[1.43, 0.0149], [1.445, 0.0149]] },
  { skin: 'wrap', points: [[1.445, 0.0146], [1.462, 0.0135], [1.464, 0]] },
];

@Component({
  selector: 'app-cue-stick',
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ngt-primitive *args="[cue]" />`,
})
export class CueStickComponent {
  private readonly table = inject(TableService);
  private readonly m = inject(MaterialsService);
  protected readonly cue = new Group();

  constructor() {
    const skins: Record<string, Material> = {
      tip: new MeshStandardMaterial({ color: '#3f8fd8', roughness: 1 }),
      ferrule: new MeshStandardMaterial({ color: '#f5f1e6', roughness: 0.4 }),
      shaft: new MeshPhysicalMaterial({ color: '#dcb37c', roughness: 0.35, clearcoat: 0.7 }),
      wrap: new MeshStandardMaterial({ color: '#16181f', roughness: 0.75 }),
      brass: this.m.brass,
      butt: this.m.butt,
    };
    const stick = new Group();
    for (const part of PARTS) {
      const mesh = new Mesh(new LatheGeometry(part.points.map(([y, x]) => new Vector2(x, y)), 24), skins[part.skin]);
      mesh.castShadow = part.skin !== 'tip';
      stick.add(mesh);
    }
    // The stick is modelled upwards from its tip. Lay it along -x so that the group can point at the shot.
    stick.rotation.z = Math.PI / 2;
    this.cue.add(stick);
    this.cue.rotation.order = 'YZX';
    beforeRender(() => this.sync(), { priority: -1 });
  }

  private sync(): void {
    const { cue, sim, offsets } = this.table;
    const ball = sim.ball(0);
    this.cue.visible = cue.show > 0.02 && !!ball;
    if (!this.cue.visible || !ball) return;
    const dx = Math.cos(cue.angle);
    const dz = Math.sin(cue.angle);
    const side = cue.spin.x * MAX_TIP_OFFSET * R;
    const rise = cue.spin.y * MAX_TIP_OFFSET * R;
    const gap = Math.sqrt(R * R - side * side - rise * rise) + cue.pull + (1 - cue.show) * 0.15;
    const x = ball.x + offsets[0].x;
    const z = ball.z + offsets[0].z;
    // Lift the butt enough to clear the rail behind the ball.
    const toRail = Math.min(dx ? (dx > 0 ? x + L : x - L) / dx : 9, dz ? (dz > 0 ? z + W : z - W) / dz : 9);
    const tilt = Math.max(0.075, Math.min(0.75, Math.atan2(0.036 - rise, Math.max(0.03, toRail - gap))));
    this.cue.position.set(x - dx * gap - dz * side, rise + cue.lift + (gap - R) * Math.tan(tilt) * 0.9, z - dz * gap + dx * side);
    this.cue.rotation.set(0, -cue.angle, -tilt);
  }
}
