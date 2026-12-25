import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgtArgs, extend } from 'angular-three';
import { CircleGeometry, CylinderGeometry, Group, InstancedMesh, Matrix4, Mesh, MeshBasicMaterial, PlaneGeometry, TorusGeometry } from 'three';
import { HALF_LENGTH as L, HALF_WIDTH as W } from '../engine/constants';
import { POCKETS } from '../engine/geometry';
import {
  CLOTH_Y,
  FLOOR_Y,
  RAIL_TOP,
  apronGeometry,
  bedGeometry,
  castingGeometry,
  cushionGeometry,
  frameGeometry,
  legGeometry,
  lipGeometry,
} from './factories/table-geometry';
import { MaterialsService } from './materials.service';

extend({ Group, Mesh });

/** The table: cloth, cushions, frame, castings, pockets, sights and legs. */
@Component({
  selector: 'app-table-model',
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ngt-group>
      <ngt-mesh [geometry]="bed" [material]="m.cloth" [receiveShadow]="true" />
      <ngt-mesh [geometry]="cushions" [material]="m.cushion" [castShadow]="true" [receiveShadow]="true" />
      <ngt-mesh [geometry]="frame" [material]="m.frame" [castShadow]="true" [receiveShadow]="true" />
      <ngt-mesh [geometry]="apron" [material]="m.frame" [castShadow]="true" />
      <ngt-mesh [geometry]="castings" [material]="m.metal" [receiveShadow]="true" />
      <ngt-mesh [geometry]="lips" [material]="m.copper" />
      @for (pocket of pockets; track pocket.id) {
        <ngt-mesh [geometry]="well" [material]="m.hole" [position]="[pocket.x, wellY, pocket.z]" />
        <ngt-mesh [geometry]="wellFloor" [material]="m.hole" [position]="[pocket.x, wellY - 0.07, pocket.z]" [rotation]="[-1.5708, 0, 0]" />
      }
      @for (leg of legs; track $index) {
        <ngt-mesh [geometry]="legShape" [material]="m.frame" [position]="leg" [castShadow]="true" />
        <ngt-mesh [geometry]="collar" [material]="m.brass" [position]="[leg[0], leg[1] + 0.045, leg[2]]" [rotation]="[1.5708, 0, 0]" />
      }
      <ngt-primitive *args="[sights]" />
      <ngt-mesh [geometry]="strip" [material]="glow" [position]="[0, -0.283, 0]" />
    </ngt-group>
  `,
})
export class TableModelComponent {
  protected readonly m = inject(MaterialsService);
  protected readonly pockets = POCKETS;
  protected readonly bed = bedGeometry();
  protected readonly cushions = cushionGeometry();
  protected readonly frame = frameGeometry();
  protected readonly apron = apronGeometry();
  protected readonly castings = castingGeometry();
  protected readonly lips = lipGeometry();
  protected readonly well = new CylinderGeometry(0.06, 0.052, 0.14, 28, 1, true);
  protected readonly wellFloor = new CircleGeometry(0.056, 28);
  protected readonly wellY = CLOTH_Y - 0.068;
  protected readonly legShape = legGeometry();
  protected readonly collar = new TorusGeometry(0.052, 0.006, 8, 28);
  protected readonly legs: [number, number, number][] = [
    [-L + 0.12, FLOOR_Y, -W + 0.06],
    [L - 0.12, FLOOR_Y, -W + 0.06],
    [-L + 0.12, FLOOR_Y, W - 0.06],
    [L - 0.12, FLOOR_Y, W - 0.06],
  ];
  protected readonly strip = new PlaneGeometry(2 * L + 0.12, 2 * W + 0.12).rotateX(Math.PI / 2);
  protected readonly glow = new MeshBasicMaterial({ color: '#2a5fe0' });
  protected readonly sights = this.buildSights();

  private buildSights(): InstancedMesh {
    const spots: [number, number][] = [];
    for (const k of [-3, -2, -1, 1, 2, 3]) for (const s of [-1, 1]) spots.push([(L * k) / 4, s * (W + 0.107)]);
    for (const k of [-1, 0, 1]) for (const s of [-1, 1]) spots.push([s * (L + 0.107), (W * k) / 2]);
    const mesh = new InstancedMesh(new CircleGeometry(0.0068, 20).rotateX(-Math.PI / 2), this.m.sight, spots.length);
    const place = new Matrix4();
    spots.forEach(([x, z], i) => mesh.setMatrixAt(i, place.makeTranslation(x, RAIL_TOP + 0.0007, z)));
    return mesh;
  }
}
