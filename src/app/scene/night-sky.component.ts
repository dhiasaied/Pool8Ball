import { CUSTOM_ELEMENTS_SCHEMA, ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { NgtArgs, beforeRender, injectStore } from 'angular-three';
import {
  BackSide,
  BufferGeometry,
  CircleGeometry,
  Float32BufferAttribute,
  Group,
  LinearFilter,
  Mesh,
  MeshBasicMaterial,
  MeshLambertMaterial,
  OrthographicCamera,
  PlaneGeometry,
  Points,
  PointsMaterial,
  RepeatWrapping,
  SRGBColorSpace,
  Scene,
  ShaderMaterial,
  SphereGeometry,
  WebGLRenderTarget,
  WebGLRenderer,
} from 'three';
import { seeded } from '../engine/rack';
import { StageService } from '../services/stage.service';
import { FLOOR_Y } from './factories/table-geometry';
import { MaterialsService } from './materials.service';

const NEBULA = /* glsl */ `
  varying vec2 vUv;
  float hash(vec3 p) { p = fract(p * .3183099 + .1); p *= 17.; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
  float noise(vec3 x) {
    vec3 i = floor(x), f = fract(x); f = f * f * (3. - 2. * f);
    return mix(mix(mix(hash(i), hash(i + vec3(1,0,0)), f.x), mix(hash(i + vec3(0,1,0)), hash(i + vec3(1,1,0)), f.x), f.y),
               mix(mix(hash(i + vec3(0,0,1)), hash(i + vec3(1,0,1)), f.x), mix(hash(i + vec3(0,1,1)), hash(i + vec3(1,1,1)), f.x), f.y), f.z);
  }
  float fbm(vec3 p) { float v = 0., a = .5; for (int i = 0; i < 6; i++) { v += a * noise(p); p = p * 2.03 + 7.1; a *= .5; } return v; }
  void main() {
    float lon = vUv.x * 6.2831853, lat = (vUv.y - .5) * 3.1415926;
    vec3 d = vec3(cos(lat) * cos(lon), sin(lat), cos(lat) * sin(lon));
    float warp = fbm(d * 2.2 + 3.);
    float cloud = smoothstep(.42, .86, fbm(d * 2.6 + warp * 1.8));
    float veil = smoothstep(.4, .9, fbm(d * 4.1 - warp * 1.4 + 11.));
    vec3 color = vec3(.004, .007, .02);
    color += vec3(.05, .12, .5) * cloud * 1.1;
    color += vec3(.42, .08, .36) * veil * cloud * 1.7;
    color += vec3(.05, .34, .4) * smoothstep(.55, .95, fbm(d * 3. + 23.)) * .5;
    gl_FragColor = vec4(color, 1.);
  }
`;

/** Dark hall around the table. Its walls are a night sky that lights up as the camera flies up. */
@Component({
  selector: 'app-night-sky',
  imports: [NgtArgs],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<ngt-primitive *args="[group]" />`,
})
export class NightSkyComponent implements OnDestroy {
  private readonly stage = inject(StageService);
  private readonly m = inject(MaterialsService);
  protected readonly group = new Group();
  private readonly target = new WebGLRenderTarget(1536, 768, { minFilter: LinearFilter, depthBuffer: false });
  private readonly sky = new MeshBasicMaterial({ side: BackSide, depthWrite: false, toneMapped: false });
  private readonly stars = new PointsMaterial({ size: 0.055, map: this.m.falloff, alphaMap: this.m.falloff, transparent: true, depthWrite: false, color: '#cfe0ff' });

  constructor() {
    this.bake(injectStore().snapshot.gl);
    const dome = new Mesh(new SphereGeometry(30, 48, 32), this.sky);
    // Drawn after the table, so that hidden sky costs nothing.
    dome.renderOrder = 5;
    this.group.add(dome, this.buildStars(), ...this.buildFloor());
    beforeRender(({ clock, delta }) => {
      const universe = this.stage.playing() ? 0.12 : Math.max(0, 1 - Math.abs(this.stage.progress - 1));
      const level = this.sky.color.r + (0.035 + universe * 0.5 - this.sky.color.r) * Math.min(1, delta * 3);
      this.sky.color.setScalar(level);
      this.stars.opacity = Math.min(1, 0.3 + level);
      dome.rotation.y = 0.6 + clock.elapsedTime * 0.004;
    });
  }

  /** The clouds are expensive to compute, so they are drawn once into a texture. */
  private bake(gl: WebGLRenderer): void {
    const scene = new Scene();
    const material = new ShaderMaterial({
      vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0., 1.); }',
      fragmentShader: NEBULA,
      depthTest: false,
    });
    const quad = new Mesh(new PlaneGeometry(2, 2), material);
    quad.frustumCulled = false;
    scene.add(quad);
    this.target.texture.wrapS = RepeatWrapping;
    this.target.texture.colorSpace = SRGBColorSpace;
    const previous = gl.getRenderTarget();
    gl.setRenderTarget(this.target);
    gl.render(scene, new OrthographicCamera());
    gl.setRenderTarget(previous);
    this.sky.map = this.target.texture;
    this.sky.color.setScalar(0.035);
    quad.geometry.dispose();
    material.dispose();
  }

  private buildStars(): Points {
    const random = seeded(50);
    const points: number[] = [];
    for (let i = 0; i < 1100; i++) {
      const lon = random() * Math.PI * 2;
      const y = random() * 1.5 - 0.5;
      const flat = Math.sqrt(Math.max(0, 1 - y * y));
      const reach = 12 + random() * 14;
      points.push(Math.cos(lon) * flat * reach, y * reach, Math.sin(lon) * flat * reach);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute('position', new Float32BufferAttribute(points, 3));
    return new Points(geometry, this.stars);
  }

  private buildFloor(): Mesh[] {
    const flat = () => new CircleGeometry(4.6, 64).rotateX(-Math.PI / 2);
    const floor = new Mesh(flat(), new MeshLambertMaterial({ color: '#141b30', alphaMap: this.m.falloff, transparent: true }));
    floor.position.y = FLOOR_Y;
    floor.receiveShadow = true;
    const pool = new Mesh(
      new PlaneGeometry(4.4, 3.2).rotateX(-Math.PI / 2),
      new MeshBasicMaterial({ map: this.m.falloff, alphaMap: this.m.falloff, color: '#1c49c4', transparent: true, opacity: 0.55, depthWrite: false }),
    );
    pool.position.y = FLOOR_Y + 0.004;
    return [floor, pool];
  }

  ngOnDestroy(): void {
    this.target.dispose();
  }
}
