import { Injectable, signal } from '@angular/core';

export type CameraView = 'cue' | 'overhead' | 'broadcast';

/** What the camera and the set should show. Written by the page and the match, read by the scene every frame. */
@Injectable({ providedIn: 'root' })
export class StageService {
  readonly playing = signal(false);
  readonly view = signal<CameraView>('overhead');
  readonly ready = signal(false);
  readonly unsupported = signal(false);

  /** Position on the landing page: 0 is the first section, 1 the second, and so on. */
  progress = 0;
  /** Position between the steps of the universe section, 0 to 3. */
  orbitStep = 0;
  /** True while the balls roll, so the camera can step back. */
  watching = false;
  zoom = 1;
  height = 0;
  /** Free orbit of the broadcast view, in radians. */
  look = Math.PI / 2;
  /** Space taken by the match panels, in CSS pixels. */
  readonly insets = { top: 0, right: 0, bottom: 0, left: 0 };

  /** Turns a screen point into a point on the cloth. Set by the camera rig. */
  pick: (x: number, y: number) => { x: number; z: number } | null = () => null;
  /** Turns a point on the cloth into screen pixels. Set by the camera rig. */
  project: (x: number, z: number) => { x: number; y: number } = () => ({ x: 0, y: 0 });
}
