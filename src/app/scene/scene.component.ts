import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { NgtArgs, beforeRender, extend, injectStore } from 'angular-three';
import {
  BoxGeometry,
  BackSide,
  Color,
  HemisphereLight,
  Mesh,
  MeshBasicMaterial,
  PMREMGenerator,
  Scene,
  SpotLight,
} from 'three';
import { QualityService } from '../services/quality.service';
import { StageService } from '../services/stage.service';
import { TableService } from '../services/table.service';
import { AimGuideComponent } from './aim-guide.component';
import { BallSetComponent } from './ball-set.component';
import { CameraRigComponent } from './camera-rig.component';
import { CueStickComponent } from './cue-stick.component';
import { LampBarComponent } from './lamp-bar.component';
import { NightSkyComponent } from './night-sky.component';
import { OrbitComponent } from './orbit.component';
import { TableModelComponent } from './table-model.component';

extend({ HemisphereLight });

/** Root of the 3D scene: lights, reflections and every model. */
@Component({
  selector: 'app-scene',
  imports: [NgtArgs, TableModelComponent, BallSetComponent, CueStickComponent, AimGuideComponent, LampBarComponent, NightSkyComponent, OrbitComponent, CameraRigComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <ngt-hemisphere-light [args]="['#8fb0ff', '#0a0d18', 0.25]" />
    <ngt-primitive *args="[key]" />
    <ngt-primitive *args="[key.target]" />
    <app-camera-rig />
    <app-night-sky />
    <app-table-model />
    <app-ball-set />
    <app-cue-stick />
    <app-aim-guide />
    <app-lamp-bar />
    <app-orbit />
  `,
})
export class SceneComponent {
  protected readonly key = new SpotLight('#fff0d6', 25, 7, 0.88, 0.75, 1.7);

  constructor() {
    const stage = inject(StageService);
    const table = inject(TableService);
    const quality = inject(QualityService);
    const { gl, scene } = injectStore().snapshot;
    this.key.position.set(0, 2.35, 0);
    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1536, 1536);
    this.key.shadow.camera.near = 0.8;
    this.key.shadow.camera.far = 4;
    this.key.shadow.bias = -0.0004;
    this.key.shadow.normalBias = 0.004;
    this.key.shadow.radius = 5;
    scene.background = new Color('#05070f');
    scene.environment = this.reflections(gl);
    gl.shadowMap.autoUpdate = false;

    let frames = 0;
    let last = '';
    beforeRender(({ delta }) => {
      quality.sample(delta);
      const { cue } = table;
      const state = `${cue.angle.toFixed(4)}${cue.pull.toFixed(3)}${cue.show.toFixed(2)}`;
      if (table.dirty || state !== last || frames < 5) gl.shadowMap.needsUpdate = true;
      table.dirty = false;
      last = state;
      if (++frames === 4) stage.ready.set(true);
    });
  }

  /** A dark room with three bright lamps, which gives every ball a pool-hall highlight. */
  private reflections(gl: ConstructorParameters<typeof PMREMGenerator>[0]) {
    const room = new Scene();
    const box = new BoxGeometry(1, 1, 1);
    const panel = (color: string, level: number, size: number[], at: number[], inside = false) => {
      const material = new MeshBasicMaterial({ color: new Color(color).multiplyScalar(level) });
      if (inside) material.side = BackSide;
      const mesh = new Mesh(box, material);
      mesh.scale.set(size[0], size[1], size[2]);
      mesh.position.set(at[0], at[1], at[2]);
      room.add(mesh);
    };
    panel('#0c1328', 1, [14, 9, 14], [0, 2, 0], true);
    for (const x of [-2.1, 0, 2.1]) panel('#fff0d0', 26, [1.05, 0.05, 1.05], [x, 4.2, 0]);
    panel('#3f6dff', 3.2, [0.1, 1.6, 9], [-6.6, 1.2, 0]);
    panel('#ffb04a', 1.6, [0.1, 1, 6], [6.6, 1, 0]);
    panel('#8fb0ff', 1.3, [9, 1, 0.1], [0, 2.4, -6.6]);
    panel('#8fb0ff', 0.9, [9, 0.8, 0.1], [0, 2, 6.6]);
    const generator = new PMREMGenerator(gl);
    const { texture } = generator.fromScene(room, 0.012);
    generator.dispose();
    return texture;
  }
}
