import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgtArgs, beforeRender } from 'angular-three';
import { AdditiveBlending, Euler, Group, Mesh, MeshBasicMaterial, MeshStandardMaterial, PlaneGeometry, Quaternion, SphereGeometry, TorusGeometry, Vector3 } from 'three';
import { StageService } from '../services/stage.service';
import { MaterialsService } from './materials.service';

export const ORBIT_Y = 7;
const RINGS = [1.05, 1.55, 2.05];
const MOVERS = [1, 2, 3, 4, 5, 6, 7, 9, 10, 11, 12, 13, 14, 15];

/** An 8-ball planet with the other balls as moons. Each step of the page gives the moons another formation. */
@Component({
  selector: 'app-orbit',
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ngt-primitive *args="[group]" />`,
})
export class OrbitComponent {
  private readonly stage = inject(StageService);
  private readonly m = inject(MaterialsService);
  protected readonly group = new Group();
  private readonly planet = new Mesh(new SphereGeometry(0.5, 64, 48), this.m.balls[8]);
  private readonly belt = new Mesh(new TorusGeometry(0.72, 0.022, 16, 120), new MeshStandardMaterial({ color: '#4c86ff', metalness: 0.7, roughness: 0.25 }));
  private readonly tracks = RINGS.map(
    (radius, i) => new Mesh(new TorusGeometry(radius, 0.0045, 6, 160), new MeshBasicMaterial({ color: ['#a06bff', '#4c86ff', '#3ee0c5'][i], transparent: true, opacity: 0.75 })),
  );
  private readonly moons = MOVERS.map((id) => new Mesh(new SphereGeometry(0.125, 32, 24), this.m.balls[id]));
  private step = 0;
  private readonly from = new Vector3();
  private readonly to = new Vector3();
  private readonly tilt = new Quaternion();

  constructor() {
    this.group.position.y = ORBIT_Y;
    this.group.rotation.x = 0.32;
    this.planet.rotation.set(0.05, -Math.PI / 2 + 0.25, 0.12);
    this.belt.rotation.set(Math.PI / 2 - 0.35, 0.25, 0);
    this.belt.scale.y = 1;
    const glow = new Mesh(
      new PlaneGeometry(4.4, 4.4),
      new MeshBasicMaterial({ map: this.m.falloff, color: '#3d6dff', transparent: true, opacity: 0.4, blending: AdditiveBlending, depthWrite: false }),
    );
    glow.position.z = -0.7;
    this.tracks.forEach((track) => (track.rotation.x = Math.PI / 2));
    this.group.add(glow, this.planet, this.belt, ...this.tracks, ...this.moons);
    beforeRender(({ clock, delta }) => {
      this.group.visible = !this.stage.playing() && this.stage.progress > 0.12 && this.stage.progress < 1.95;
      if (this.group.visible) this.sync(clock.elapsedTime, Math.min(delta, 0.05));
    });
  }

  private sync(time: number, delta: number): void {
    this.step += (this.stage.orbitStep - this.step) * Math.min(1, delta * 4);
    const base = Math.min(2, Math.floor(this.step));
    const raw = this.step - base;
    const mix = raw * raw * (3 - 2 * raw);
    this.moons.forEach((moon, i) => {
      this.place(base, i, time, this.from);
      this.place(base + 1, i, time, this.to);
      moon.position.lerpVectors(this.from, this.to, mix);
      moon.rotation.set(time * 0.5 + i, time * 0.8 + i * 2, 0);
    });
    const gyro = Math.max(0, 1 - Math.abs(this.step - 1));
    const rack = Math.max(0, this.step - 2);
    const pairs = Math.max(0, 1 - Math.abs(this.step - 2));
    this.tracks.forEach((track, i) => {
      track.rotation.x = Math.PI / 2 + gyro * (i - 1) * 0.75;
      track.rotation.y = gyro * (i - 1) * 0.6;
      (track.material as MeshBasicMaterial).opacity = 0.75 * (1 - Math.max(rack, pairs));
      track.visible = Math.max(rack, pairs) < 0.98;
    });
    this.planet.rotation.y = -Math.PI / 2 + 0.25 + Math.sin(time * 0.5) * 0.18;
    this.belt.rotation.z = time * 0.3;
    this.planet.scale.setScalar(1 - rack * 0.68);
    this.belt.scale.setScalar(Math.max(0.001, 1 - rack));
    this.planet.position.set(0, rack * 0.2, rack * 0.1);
  }

  private place(step: number, i: number, time: number, out: Vector3): void {
    const ring = i % 3;
    const slot = Math.floor(i / 3);
    if (step <= 1) {
      const angle = (slot / 5) * Math.PI * 2 + ring * 0.9 + (time * 0.32) / (1 + ring * 0.35);
      out.set(Math.cos(angle) * RINGS[ring], 0, Math.sin(angle) * RINGS[ring]);
      if (step === 1) out.applyQuaternion(this.tilt.setFromEuler(new Euler((ring - 1) * 0.75, (ring - 1) * 0.6, 0)));
      return;
    }
    if (step === 2) {
      // Two players: solids gather on the left and stripes on the right.
      const left = i < 7;
      const angle = ((i % 7) / 7) * Math.PI * 2 + time * (left ? 0.6 : -0.6);
      out.set((left ? -1.45 : 1.45) + Math.cos(angle) * 0.56, Math.sin(angle) * 0.56, Math.sin(angle * 2) * 0.12);
      return;
    }
    // A rack that faces the camera. The middle place belongs to the 8.
    const seat = i < 4 ? i : i + 1;
    let row = 0;
    let start = 0;
    while (start + row + 1 <= seat) start += ++row;
    out.set((seat - start - row / 2) * 0.33, 0.77 - row * 0.285, 0.1);
  }
}
