import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, ElementRef, inject, viewChild } from '@angular/core';
import { beforeRender, extend } from 'angular-three';
import { CircleGeometry, CylinderGeometry, Group, Mesh, MeshBasicMaterial, AdditiveBlending, PlaneGeometry } from 'three';
import { StageService } from '../services/stage.service';
import { shadeGeometry } from './factories/table-geometry';
import { MaterialsService } from './materials.service';

extend({ Group, Mesh });

const HANG = 1.16;

/** Three enamel shades on a brass bar. The whole bar lifts out of the way of the overhead camera. */
@Component({
  selector: 'app-lamp-bar',
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ngt-group #bar [position]="[0, 1.16, 0]">
      <ngt-mesh [geometry]="rail" [material]="m.brass" [position]="[0, 0.22, 0]" [rotation]="[0, 0, 1.5708]" />
      @for (x of [-0.5, 0.5]; track x) {
        <ngt-mesh [geometry]="cable" [material]="m.brass" [position]="[x, 1.72, 0]" />
      }
      @for (x of [-0.78, 0, 0.78]; track x) {
        <ngt-group [position]="[x, 0, 0]">
          <ngt-mesh [geometry]="shade" [material]="m.shade" />
          <ngt-mesh [geometry]="cap" [material]="m.brass" [position]="[0, 0.19, 0]" />
          <ngt-mesh [geometry]="hem" [material]="m.brass" [position]="[0, 0.001, 0]" />
          <ngt-mesh [geometry]="disc" [material]="m.bulb" [position]="[0, 0.035, 0]" [rotation]="[1.5708, 0, 0]" />
          <ngt-mesh [geometry]="halo" [material]="haloSkin" [position]="[0, -0.01, 0]" [rotation]="[1.5708, 0, 0]" />
        </ngt-group>
      }
    </ngt-group>
  `,
})
export class LampBarComponent {
  protected readonly m = inject(MaterialsService);
  private readonly stage = inject(StageService);
  private readonly bar = viewChild.required<ElementRef<Group>>('bar');
  private height = HANG;

  protected readonly rail = new CylinderGeometry(0.012, 0.012, 1.95, 16);
  protected readonly cable = new CylinderGeometry(0.003, 0.003, 3, 6);
  protected readonly cap = new CylinderGeometry(0.02, 0.034, 0.05, 20);
  protected readonly hem = new CylinderGeometry(0.1785, 0.1785, 0.006, 48, 1, true);
  protected readonly shade = shadeGeometry();
  protected readonly disc = new CircleGeometry(0.128, 32);
  protected readonly halo = new PlaneGeometry(0.62, 0.62);
  protected readonly haloSkin = new MeshBasicMaterial({ map: this.m.falloff, color: '#ffdf9e', transparent: true, opacity: 0.28, blending: AdditiveBlending, depthWrite: false });

  constructor() {
    beforeRender(({ clock, delta, size }) => {
      // Out of the way for matches, for the views from above, and for the headline on narrow screens.
      const { progress } = this.stage;
      const narrow = size.width < size.height;
      const away = this.stage.playing() || Math.abs(progress - 3) < 0.75 || Math.abs(progress - 1) < 0.5 || (narrow && progress < 1);
      this.height += ((away ? 4.8 : HANG) - this.height) * (1 - Math.exp(-Math.min(delta, 0.1) * 3.2));
      const bar = this.bar().nativeElement;
      bar.position.y = this.height;
      bar.visible = this.height < 4.6;
      bar.rotation.x = Math.sin(clock.elapsedTime * 0.7) * 0.008;
    });
  }
}
