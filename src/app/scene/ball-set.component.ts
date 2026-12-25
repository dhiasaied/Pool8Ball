import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgtArgs, beforeRender } from 'angular-three';
import { Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, SphereGeometry } from 'three';
import { BALL_RADIUS } from '../engine/constants';
import { TableService } from '../services/table.service';
import { CLOTH_Y } from './factories/table-geometry';
import { MaterialsService } from './materials.service';

const TRAIL = 260;

/** Draws the simulated balls, the soft contact shadow below each one and the chalk trail of the spin lesson. */
@Component({
  selector: 'app-ball-set',
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ngt-primitive *args="[group]" />`,
})
export class BallSetComponent {
  private readonly table = inject(TableService);
  private readonly m = inject(MaterialsService);
  protected readonly group = new Group();
  private readonly balls = this.m.balls.map((material) => {
    const mesh = new Mesh(BallSetComponent.sphere, material);
    mesh.castShadow = true;
    mesh.visible = false;
    return mesh;
  });
  private readonly blobs = new InstancedMesh(
    new PlaneGeometry(1, 1).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: this.m.falloff, alphaMap: this.m.falloff, color: '#000000', transparent: true, opacity: 0.62, depthWrite: false }),
    16,
  );
  private readonly dots = new InstancedMesh(
    new PlaneGeometry(0.03, 0.03).rotateX(-Math.PI / 2),
    new MeshBasicMaterial({ map: this.m.falloff, alphaMap: this.m.falloff, color: '#ffd277', transparent: true, depthWrite: false }),
    TRAIL,
  );
  private readonly matrix = new Matrix4();

  private static readonly sphere = new SphereGeometry(BALL_RADIUS, 40, 28);

  constructor() {
    this.blobs.frustumCulled = this.dots.frustumCulled = false;
    this.dots.scale.setScalar(1);
    this.group.add(...this.balls, this.blobs, this.dots);
    beforeRender(({ delta }) => {
      this.table.tick(delta);
      this.sync();
    }, { priority: -2 });
  }

  private sync(): void {
    const { sim, offsets, spins, trail } = this.table;
    let count = 0;
    for (const mesh of this.balls) mesh.visible = false;
    for (const ball of sim.balls) {
      if (ball.state === 'gone') continue;
      const mesh = this.balls[ball.id];
      const offset = offsets[ball.id];
      mesh.visible = true;
      mesh.position.set(ball.x + offset.x, ball.y + offset.y, ball.z + offset.z);
      mesh.quaternion.copy(spins[ball.id]);
      const height = Math.max(0, mesh.position.y);
      if (ball.state !== 'falling' && height < 0.12) {
        const size = 0.082 + height * 0.3;
        this.matrix.makeScale(size, 1, size).setPosition(mesh.position.x, CLOTH_Y + 0.0006, mesh.position.z);
        this.blobs.setMatrixAt(count++, this.matrix);
      }
    }
    this.blobs.count = count;
    this.blobs.instanceMatrix.needsUpdate = true;

    const shown = trail.on ? Math.min(TRAIL, trail.points.length) : 0;
    if (shown !== this.dots.count) {
      for (let i = 0; i < shown; i++) {
        this.dots.setMatrixAt(i, this.matrix.makeTranslation(trail.points[i].x, CLOTH_Y + 0.0012, trail.points[i].z));
      }
      this.dots.count = shown;
      this.dots.instanceMatrix.needsUpdate = true;
    }
  }
}
