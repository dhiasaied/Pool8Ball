import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgtArgs, beforeRender } from 'angular-three';
import { Group, Mesh, MeshBasicMaterial, PlaneGeometry, RingGeometry } from 'three';
import { traceAim } from '../engine/aim';
import { BALL_RADIUS as R } from '../engine/constants';
import { Vec } from '../engine/geometry';
import { GameService } from '../services/game.service';
import { SettingsService } from '../services/settings.service';
import { TableService } from '../services/table.service';
import { CLOTH_Y } from './factories/table-geometry';

/** Shows where the cue ball meets its first ball, and where both go from there. */
@Component({
  selector: 'app-aim-guide',
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ngt-primitive *args="[group]" />`,
})
export class AimGuideComponent {
  private readonly game = inject(GameService);
  private readonly table = inject(TableService);
  private readonly settings = inject(SettingsService);
  protected readonly group = new Group();

  private readonly bright = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.85, depthWrite: false });
  private readonly amber = new MeshBasicMaterial({ color: '#ffbe3d', transparent: true, opacity: 0.95, depthWrite: false });
  private readonly wrong = new MeshBasicMaterial({ color: '#ff5a5f', transparent: true, opacity: 0.95, depthWrite: false });
  private readonly dim = new MeshBasicMaterial({ color: '#ffffff', transparent: true, opacity: 0.45, depthWrite: false });
  private readonly path = this.bar(this.bright);
  private readonly target = this.bar(this.amber);
  private readonly after = this.bar(this.dim);
  private readonly ghost = this.ring(R * 0.9, R, this.bright);
  private readonly hand = this.ring(R * 1.35, R * 1.55, this.amber);

  constructor() {
    this.group.renderOrder = 2;
    this.group.position.y = CLOTH_Y + 0.0016;
    beforeRender(({ clock }) => this.sync(clock.elapsedTime), { priority: -1 });
  }

  private bar(material: MeshBasicMaterial): Mesh {
    const mesh = new Mesh(new PlaneGeometry(1, 0.0042).translate(0.5, 0, 0).rotateX(-Math.PI / 2), material);
    this.group.add(mesh);
    return mesh;
  }

  private ring(inner: number, outer: number, material: MeshBasicMaterial): Mesh {
    const mesh = new Mesh(new RingGeometry(inner, outer, 40).rotateX(-Math.PI / 2), material);
    this.group.add(mesh);
    return mesh;
  }

  private draw(mesh: Mesh, from: Vec, dir: Vec, length: number): void {
    mesh.visible = length > 0.004;
    mesh.position.set(from.x, 0, from.z);
    mesh.scale.x = length;
    mesh.rotation.y = -Math.atan2(dir.z, dir.x);
  }

  private sync(time: number): void {
    const aiming = this.game.canAim();
    const cue = this.table.sim.ball(0);
    this.group.visible = aiming && !!cue;
    if (!aiming || !cue) return;

    this.hand.visible = this.game.ballInHand();
    if (this.hand.visible) {
      this.hand.position.set(cue.x, 0, cue.z);
      this.hand.scale.setScalar(1 + Math.sin(time * 4) * 0.08);
    }

    const angle = this.table.cue.angle;
    const dir = { x: Math.cos(angle), z: Math.sin(angle) };
    const line = this.settings.guide() ? traceAim(this.table.sim.balls, angle) : null;
    if (!line) {
      this.draw(this.path, { x: cue.x + dir.x * R * 1.3, z: cue.z + dir.z * R * 1.3 }, dir, 0.16);
      this.target.visible = this.after.visible = this.ghost.visible = false;
      return;
    }
    const length = Math.hypot(line.end.x - cue.x, line.end.z - cue.z);
    this.draw(this.path, { x: cue.x + dir.x * R * 1.2, z: cue.z + dir.z * R * 1.2 }, dir, Math.max(0, length - R * 2.2));
    this.ghost.visible = true;
    this.ghost.position.set(line.end.x, 0, line.end.z);
    this.target.visible = this.after.visible = false;
    if (line.target === null || !line.targetDir || !line.cueDir) {
      this.ghost.material = this.bright;
      return;
    }
    const legal = this.game.isLegalTarget(line.target);
    this.ghost.material = legal ? this.bright : this.wrong;
    this.target.material = legal ? this.amber : this.wrong;
    const ball = this.table.sim.ball(line.target)!;
    const share = line.targetDir.x * dir.x + line.targetDir.z * dir.z;
    this.draw(this.target, { x: ball.x + line.targetDir.x * R * 1.1, z: ball.z + line.targetDir.z * R * 1.1 }, line.targetDir, 0.05 + share * 0.2);
    const rest = Math.hypot(line.cueDir.x, line.cueDir.z);
    const away = { x: line.cueDir.x / (rest || 1), z: line.cueDir.z / (rest || 1) };
    this.draw(this.after, { x: line.end.x + away.x * R, z: line.end.z + away.z * R }, away, rest * 0.17);
  }
}
