import { Injectable, OnDestroy, effect, inject } from '@angular/core';
import { DoubleSide, MeshBasicMaterial, MeshLambertMaterial, MeshPhysicalMaterial, MeshStandardMaterial } from 'three';
import { SettingsService } from '../services/settings.service';
import { ballTexture, clothTexture, falloffTexture, woodTexture } from './factories/textures';

/**
 * Materials shared by the scene components, so that a finish changes everywhere at once.
 * Large surfaces use the cheap Lambert model and only the balls and the cue pay for clearcoat.
 */
@Injectable({ providedIn: 'root' })
export class MaterialsService implements OnDestroy {
  private readonly settings = inject(SettingsService);

  readonly falloff = falloffTexture();
  readonly balls = Array.from(
    { length: 16 },
    (_, id) => new MeshPhysicalMaterial({ map: ballTexture(id), roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1 }),
  );
  readonly cloth = new MeshLambertMaterial({ map: clothTexture() });
  readonly cushion = new MeshLambertMaterial({ side: DoubleSide });
  readonly frame = new MeshStandardMaterial({ map: woodTexture(), roughness: 0.82, envMapIntensity: 0.22 });
  readonly metal = new MeshStandardMaterial({ color: '#6f7789', metalness: 0.85, roughness: 0.62, envMapIntensity: 0.32 });
  readonly copper = new MeshStandardMaterial({ color: '#e0a06a', metalness: 0.9, roughness: 0.28 });
  readonly brass = new MeshStandardMaterial({ color: '#d2a04a', metalness: 0.95, roughness: 0.3 });
  readonly hole = new MeshBasicMaterial({ color: '#040508', side: DoubleSide });
  readonly shade = new MeshStandardMaterial({ color: '#0e2a74', roughness: 0.32, side: DoubleSide });
  readonly bulb = new MeshBasicMaterial({ color: '#fff1d2', toneMapped: false });
  readonly sight = new MeshStandardMaterial({ color: '#f2efe6', roughness: 0.3 });
  readonly butt = new MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 1 });

  constructor() {
    effect(() => {
      this.cloth.color.set(this.settings.cloth().color).multiplyScalar(0.8);
      this.cushion.color.set(this.settings.cloth().color).multiplyScalar(0.62);
      this.frame.color.set(this.settings.frame().color);
      this.butt.color.set(this.settings.cue().color);
    });
  }

  ngOnDestroy(): void {
    for (const value of Object.values(this)) {
      for (const material of Array.isArray(value) ? value : [value]) {
        if (material instanceof MeshStandardMaterial || material instanceof MeshBasicMaterial || material instanceof MeshLambertMaterial) {
          material.map?.dispose();
          material.dispose();
        }
      }
    }
  }
}
